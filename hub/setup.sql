-- Sanctum Hub: where pastors, worship leaders and presenters send song lyrics, slides and flyers to the media team.
--
-- Run this once in your Supabase project: SQL Editor → New query → paste all of this → Run.
-- It makes the tables, the rules for who may see and change what, and the private storage for the files.
-- Running it again is safe: it keeps everything already there and brings the rules up to date.
--
-- Who is who:
--   • People who send things open the hub page, type their name and the church's team code once, and the device
--     remembers them (a Supabase "anonymous" sign-in: no email, no password). They see only what they sent.
--   • The media team signs in with an email and a password (made in Supabase: Authentication → Users → Add user).
--     The first one to sign in becomes the team; the team can add others by email. The team sees everything,
--     marks things as done, and deletes them. Sanctum on the church computer signs in as a team member.

-- ---------------------------------------------------------------- settings: the church's name and the team code
create or replace function public.hub_new_code() returns text
language plpgsql volatile set search_path = public as $$
declare
  abc constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; -- no 0/O, 1/I/L
  b bytea := substring(uuid_send(gen_random_uuid()) from 1 for 4) || substring(uuid_send(gen_random_uuid()) from 1 for 4);
  code text := '';
begin
  for i in 0..7 loop
    code := code || substr(abc, 1 + get_byte(b, i) % 31, 1);
    if i = 3 then code := code || '-'; end if;
  end loop;
  return code;
end $$;

create table if not exists public.hub_settings (
  id int primary key default 1 check (id = 1),
  church text not null default 'Our church' check (char_length(btrim(church)) between 1 and 80),
  team_code text not null check (char_length(team_code) between 6 and 40),
  updated_at timestamptz not null default now()
);
insert into public.hub_settings (id, team_code) values (1, public.hub_new_code()) on conflict (id) do nothing;

-- ---------------------------------------------------------------- the media team (by email) and the people who send
create table if not exists public.hub_team (
  email text primary key check (email = lower(btrim(email)) and email like '%_@_%'),
  added_at timestamptz not null default now()
);

create table if not exists public.hub_people (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 60),
  joined_at timestamptz not null default now()
);

-- wrong team codes, per device: five in a row wait fifteen minutes
create table if not exists public.hub_tries (
  user_id uuid primary key references auth.users (id) on delete cascade,
  n int not null default 0,
  at timestamptz not null default now()
);

-- ---------------------------------------------------------------- what people send: one row per file (or pasted lyrics)
create table if not exists public.hub_items (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid references auth.users (id) on delete set null,
  sender text not null check (char_length(sender) between 1 and 80),
  kind text not null check (kind in ('lyrics', 'presentation', 'flyer', 'video', 'other')),
  service_date date,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  file_name text check (char_length(file_name) <= 220), -- the name it is saved as: "2026-12-13 Slides - Walking in Faith (Pastor John).pptx"
  file_path text unique check (char_length(file_path) <= 300), -- where the file is in storage: <user id>/<item id>.<ext>
  file_size bigint check (file_size >= 0),
  file_type text check (char_length(file_type) <= 120),
  lyrics text check (char_length(lyrics) <= 20000),
  author text check (char_length(author) <= 120),
  ccli text check (char_length(ccli) <= 20),
  note text check (char_length(note) <= 1000),
  status text not null default 'new' check (status in ('new', 'done')),
  done_at timestamptz,
  done_by text check (char_length(done_by) <= 200),
  check (file_path is not null or lyrics is not null)
);
create index if not exists hub_items_created_at on public.hub_items (created_at desc);
create index if not exists hub_items_user_id on public.hub_items (user_id);

-- ---------------------------------------------------------------- who is who
create or replace function public.hub_is_team() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from auth.users u join public.hub_team t on t.email = lower(u.email)
    where u.id = auth.uid() and u.email_confirmed_at is not null and coalesce(u.is_anonymous, false) = false
  );
$$;

create or replace function public.hub_is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.hub_people where user_id = auth.uid()) or public.hub_is_team();
$$;

-- the church's name, for the welcome page before anyone signs in
create or replace function public.hub_church() returns text
language sql stable security definer set search_path = public as $$
  select church from public.hub_settings where id = 1;
$$;

-- who am I here?
create or replace function public.hub_me() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'church', (select church from public.hub_settings where id = 1),
    'name', (select name from public.hub_people where user_id = auth.uid()),
    'team', public.hub_is_team(),
    'member', public.hub_is_member()
  );
$$;

-- joining with the team code (or changing your name once you're in); answers { ok } or { error }
create or replace function public.hub_join(code text, your_name text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  nm text := btrim(regexp_replace(coalesce(your_name, ''), '\s+', ' ', 'g'));
  given text := upper(regexp_replace(coalesce(code, ''), '[^A-Za-z0-9]', '', 'g'));
  real text := (select upper(regexp_replace(team_code, '[^A-Za-z0-9]', '', 'g')) from public.hub_settings where id = 1);
  t public.hub_tries;
begin
  if auth.uid() is null then
    return json_build_object('error', 'Not signed in.');
  end if;
  if char_length(nm) < 2 or char_length(nm) > 60 then
    return json_build_object('error', 'Type your name, as the media team knows you.');
  end if;
  if exists (select 1 from public.hub_people where user_id = auth.uid()) then
    update public.hub_people set name = nm where user_id = auth.uid();
    return json_build_object('ok', true);
  end if;
  select * into t from public.hub_tries where user_id = auth.uid();
  if t.n >= 5 and t.at > now() - interval '15 minutes' then
    return json_build_object('error', 'Too many wrong codes. Wait 15 minutes and try again.');
  end if;
  if given = '' or given is distinct from real then
    insert into public.hub_tries as x (user_id, n, at) values (auth.uid(), 1, now())
    on conflict (user_id) do update set n = case when x.at < now() - interval '15 minutes' then 1 else x.n + 1 end, at = now();
    return json_build_object('error', 'That team code isn’t right. Ask the media team for it.');
  end if;
  delete from public.hub_tries where user_id = auth.uid();
  insert into public.hub_people (user_id, name) values (auth.uid(), nm);
  return json_build_object('ok', true);
end $$;

-- the first media-team member: whoever signs in with an email first, while the team is empty
create or replace function public.hub_claim() returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare
  em text;
begin
  select lower(email) into em from auth.users
  where id = auth.uid() and email_confirmed_at is not null and coalesce(is_anonymous, false) = false;
  if em is null then
    return false;
  end if;
  lock table public.hub_team in exclusive mode;
  if not exists (select 1 from public.hub_team) then
    insert into public.hub_team (email) values (em);
  end if;
  return public.hub_is_team();
end $$;

-- a new team code (the media team); people already in stay in
create or replace function public.hub_new_team_code() returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  c text := public.hub_new_code();
begin
  if not public.hub_is_team() then
    raise exception 'Only the media team can do that.';
  end if;
  update public.hub_settings set team_code = c, updated_at = now() where id = 1;
  return c;
end $$;

-- a new item is always the sender's own, new, and named by the hub (not by what the page says)
create or replace function public.hub_items_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.user_id := auth.uid();
  new.sender := coalesce(
    (select name from public.hub_people where user_id = auth.uid()),
    nullif(split_part((select email from auth.users where id = auth.uid()), '@', 1), ''),
    'Someone'
  );
  new.created_at := now();
  new.status := 'new';
  new.done_at := null;
  new.done_by := null;
  if new.file_path is not null and new.file_path not like auth.uid()::text || '/%' then
    raise exception 'That file is not yours.';
  end if;
  return new;
end $$;
drop trigger if exists hub_items_before_insert on public.hub_items;
create trigger hub_items_before_insert before insert on public.hub_items
  for each row execute function public.hub_items_before_insert();

-- ---------------------------------------------------------------- the rules (row-level security)
alter table public.hub_settings enable row level security;
alter table public.hub_team enable row level security;
alter table public.hub_people enable row level security;
alter table public.hub_tries enable row level security; -- no rules: only hub_join touches it
alter table public.hub_items enable row level security;

drop policy if exists "team reads settings" on public.hub_settings;
create policy "team reads settings" on public.hub_settings for select to authenticated using (public.hub_is_team());
drop policy if exists "team changes settings" on public.hub_settings;
create policy "team changes settings" on public.hub_settings for update to authenticated using (public.hub_is_team()) with check (public.hub_is_team());

drop policy if exists "team reads team" on public.hub_team;
create policy "team reads team" on public.hub_team for select to authenticated using (public.hub_is_team());
drop policy if exists "team adds team" on public.hub_team;
create policy "team adds team" on public.hub_team for insert to authenticated with check (public.hub_is_team());
drop policy if exists "team removes others" on public.hub_team;
create policy "team removes others" on public.hub_team for delete to authenticated
  using (public.hub_is_team() and email <> lower(coalesce(auth.jwt() ->> 'email', '')));

drop policy if exists "you see yourself, the team sees everyone" on public.hub_people;
create policy "you see yourself, the team sees everyone" on public.hub_people for select to authenticated
  using (user_id = auth.uid() or public.hub_is_team());
drop policy if exists "team removes people" on public.hub_people;
create policy "team removes people" on public.hub_people for delete to authenticated using (public.hub_is_team());

drop policy if exists "you see what you sent, the team sees everything" on public.hub_items;
create policy "you see what you sent, the team sees everything" on public.hub_items for select to authenticated
  using (user_id = auth.uid() or public.hub_is_team());
drop policy if exists "members send" on public.hub_items;
create policy "members send" on public.hub_items for insert to authenticated with check (public.hub_is_member());
drop policy if exists "team marks done" on public.hub_items;
create policy "team marks done" on public.hub_items for update to authenticated using (public.hub_is_team()) with check (public.hub_is_team());
drop policy if exists "team deletes, or you while it waits" on public.hub_items;
create policy "team deletes, or you while it waits" on public.hub_items for delete to authenticated
  using (public.hub_is_team() or (user_id = auth.uid() and status = 'new'));

-- what signed-in people may touch at all (the rules above narrow it), whether or not the project grants new tables
-- to the API by itself
grant select, insert, delete on public.hub_items to authenticated;
grant select on public.hub_settings to authenticated;
grant select, insert, delete on public.hub_team to authenticated;
grant select, delete on public.hub_people to authenticated;
-- only these columns change after sending (marking done)
revoke update on public.hub_items from anon, authenticated;
grant update (status, done_at, done_by) on public.hub_items to authenticated;
revoke update on public.hub_settings from anon, authenticated;
grant update (church) on public.hub_settings to authenticated;
-- people are added and renamed by hub_join only
revoke insert, update on public.hub_people from anon, authenticated;
revoke all on public.hub_tries from anon, authenticated;
revoke all on public.hub_settings, public.hub_team, public.hub_people, public.hub_items from anon;

revoke execute on function public.hub_new_code() from public, anon, authenticated;
revoke execute on function public.hub_is_team(), public.hub_is_member(), public.hub_me(), public.hub_join(text, text),
  public.hub_claim(), public.hub_new_team_code() from public, anon;
grant execute on function public.hub_is_team(), public.hub_is_member(), public.hub_me(), public.hub_join(text, text),
  public.hub_claim(), public.hub_new_team_code() to authenticated;
grant execute on function public.hub_church() to anon, authenticated;

-- ---------------------------------------------------------------- the files: a private bucket, 50 MB each
insert into storage.buckets (id, name, public, file_size_limit)
values ('hub', 'hub', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

drop policy if exists "hub: members upload into their own folder" on storage.objects;
create policy "hub: members upload into their own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'hub' and (storage.foldername(name))[1] = auth.uid()::text and public.hub_is_member());
drop policy if exists "hub: you see your own files, the team sees all" on storage.objects;
create policy "hub: you see your own files, the team sees all" on storage.objects for select to authenticated
  using (bucket_id = 'hub' and ((storage.foldername(name))[1] = auth.uid()::text or public.hub_is_team()));
drop policy if exists "hub: the team deletes, or you your own" on storage.objects;
create policy "hub: the team deletes, or you your own" on storage.objects for delete to authenticated
  using (bucket_id = 'hub' and ((storage.foldername(name))[1] = auth.uid()::text or public.hub_is_team()));

-- Done. The team code is in the hub_settings table; the hub page shows it to the media team.
select 'Sanctum Hub is ready. Team code: ' || team_code as result from public.hub_settings where id = 1;
