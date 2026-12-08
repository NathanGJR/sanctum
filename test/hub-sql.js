// Checks hub/setup.sql's rules in a real Postgres (PGlite), with stand-ins for Supabase's auth and storage schemas:
// who can join, send, see, change and delete what. `node test/hub-sql.js`
const fs = require('fs');
const path = require('path');
const { PGlite } = require('@electric-sql/pglite');

const { SUPABASE_STUB: SUPABASE } = require('./hub-server');

let pass = 0;
let fail = 0;
function check(name, ok, detail) {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? '✓' : '✗'} ${name}${!ok && detail !== undefined ? ' — ' + detail : ''}`);
}

(async () => {
  const db = new PGlite();
  await db.exec(SUPABASE);
  const sql = fs.readFileSync(path.join(__dirname, '..', 'hub', 'setup.sql'), 'utf8');
  await db.exec(sql);
  await db.exec(sql);
  check('setup.sql runs, and runs again without harm', true);

  const id = () => crypto.randomUUID();
  const users = {
    alice: { id: id(), anon: true }, // a pastor, anonymous sign-in
    bob: { id: id(), anon: true }, // a worship leader
    eve: { id: id(), anon: true }, // someone without the code
    tina: { id: id(), email: 'tina@church.org', confirmed: true }, // media team
    uma: { id: id(), email: 'uma@church.org', confirmed: true }, // added to the team later
    zed: { id: id(), email: 'zed@elsewhere.org', confirmed: false }, // signed up, never confirmed
  };
  for (const u of Object.values(users))
    await db.query('insert into auth.users (id, email, email_confirmed_at, is_anonymous) values ($1, $2, $3, $4)', [u.id, u.email || null, u.confirmed ? new Date() : null, !!u.anon]);

  // run as a signed-in person (role authenticated), or as nobody (anon)
  async function as(who, fn) {
    const u = who && users[who];
    const claims = u ? { sub: u.id, role: 'authenticated', email: u.email || '', is_anonymous: !!u.anon } : { role: 'anon' };
    await db.query(`select set_config('request.jwt.claims', $1, false), set_config('request.jwt.claim.sub', $2, false)`, [JSON.stringify(claims), u ? u.id : '']);
    await db.exec(`set role ${u ? 'authenticated' : 'anon'}`);
    try {
      return await fn();
    } catch (e) {
      return { error: e.message };
    } finally {
      await db.exec('reset role');
    }
  }
  const q = async (who, text, params) => {
    const r = await as(who, () => db.query(text, params));
    return r.error ? r : r.rows;
  };
  const one = async (who, text, params) => {
    const r = await q(who, text, params);
    return r.error ? r : r[0];
  };
  const code = (await db.query('select team_code from public.hub_settings')).rows[0].team_code;
  check('a team code is made, like ABCD-EF23', /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(code), code);

  // ---- before anyone signs in
  check('the welcome page can read the church name', (await one(null, 'select public.hub_church() c')).c === 'Our church');
  let r = await q(null, 'select * from public.hub_items');
  check('…but nobody signed out reads what was sent', !!r.error, JSON.stringify(r));
  r = await q(null, 'select * from public.hub_settings');
  check('…or the team code', !!r.error, JSON.stringify(r));

  // ---- joining
  r = await one('eve', 'select public.hub_me() m');
  check('a new device is not a member yet', r.m.member === false && r.m.team === false, JSON.stringify(r));
  r = await q('eve', `insert into public.hub_items (sender, kind, title, lyrics) values ('x', 'lyrics', 'Amazing Grace', 'words')`);
  check('…and can’t send anything', !!r.error, JSON.stringify(r));
  r = await q('eve', 'select * from public.hub_settings');
  check('…or read the team code', Array.isArray(r) && r.length === 0, JSON.stringify(r));
  for (let i = 0; i < 5; i++) r = await one('eve', `select public.hub_join('WRONG-CODE', 'Eve') j`);
  check('a wrong code is refused', /isn’t right/.test(r.j.error), JSON.stringify(r));
  r = await one('eve', `select public.hub_join($1, 'Eve') j`, [code]);
  check('five wrong codes, and even the right one waits 15 minutes', /Too many/.test(r.j.error), JSON.stringify(r));
  r = await one('alice', `select public.hub_join($1, ' ') j`, [code]);
  check('a name is needed', /Type your name/.test(r.j.error), JSON.stringify(r));
  r = await one('alice', `select public.hub_join($1, '  Pastor   John ') j`, [code.toLowerCase().replace('-', ' ')]);
  check('the right code joins (any case, spaces or dash)', r.j.ok === true, JSON.stringify(r));
  r = await one('bob', `select public.hub_join($1, 'Grace Owusu') j`, [code]);
  r = await one('alice', 'select public.hub_me() m');
  check('…and the hub knows the name', r.m.member === true && r.m.name === 'Pastor John' && r.m.team === false, JSON.stringify(r));
  r = await q('alice', `insert into public.hub_people (user_id, name) values ($1, 'Someone else')`, [users.bob.id]);
  check('people can’t add or rename others directly', !!r.error, JSON.stringify(r));

  // ---- sending
  const A = users.alice.id;
  r = await one('alice', `insert into public.hub_items (user_id, sender, kind, title, file_name, file_path, status) values ($1, 'The Boss', 'presentation', 'Walking in Faith', 'x.pptx', $2, 'done') returning user_id, sender, status`, [users.bob.id, `${A}/1.pptx`]);
  check('a sent item is always the sender’s own, under the name they joined with, and new', r.user_id === A && r.sender === 'Pastor John' && r.status === 'new', JSON.stringify(r));
  r = await q('alice', `insert into public.hub_items (sender, kind, title, file_name, file_path) values ('x', 'flyer', 'Picnic', 'p.jpg', $1)`, [`${users.bob.id}/2.jpg`]);
  check('…and can’t point at someone else’s file', !!r.error, JSON.stringify(r));
  await q('bob', `insert into public.hub_items (sender, kind, title, lyrics) values ('x', 'lyrics', 'Way Maker', 'You are here…')`);
  r = await q('alice', 'select title from public.hub_items');
  check('people see only what they sent', r.length === 1 && r[0].title === 'Walking in Faith', JSON.stringify(r));
  r = await q('alice', `update public.hub_items set status = 'done'`);
  r = await q('alice', `select status from public.hub_items`);
  check('…and can’t mark it done', r[0].status === 'new', JSON.stringify(r));

  // ---- storage
  r = await q('alice', `insert into storage.objects (bucket_id, name) values ('hub', $1)`, [`${A}/1.pptx`]);
  check('a member uploads into their own folder', !r.error, JSON.stringify(r));
  r = await q('alice', `insert into storage.objects (bucket_id, name) values ('hub', $1)`, [`${users.bob.id}/9.pptx`]);
  check('…not into anyone else’s', !!r.error, JSON.stringify(r));
  r = await q('eve', `insert into storage.objects (bucket_id, name) values ('hub', $1)`, [`${users.eve.id}/1.jpg`]);
  check('someone without the code can’t upload at all', !!r.error, JSON.stringify(r));
  await q('bob', `insert into storage.objects (bucket_id, name) values ('hub', $1)`, [`${users.bob.id}/3.jpg`]);
  r = await q('alice', `select name from storage.objects`);
  check('people see only their own files', r.length === 1 && r[0].name === `${A}/1.pptx`, JSON.stringify(r));

  // ---- the media team
  r = await one('zed', 'select public.hub_claim() c');
  check('an unconfirmed email can’t become the team', r.c === false, JSON.stringify(r));
  r = await one('alice', 'select public.hub_claim() c');
  check('an anonymous device can’t become the team', r.c === false, JSON.stringify(r));
  r = await one('tina', 'select public.hub_claim() c');
  check('the first confirmed email to sign in becomes the team', r.c === true, JSON.stringify(r));
  r = await one('uma', 'select public.hub_claim() c');
  check('…and only the first', r.c === false, JSON.stringify(r));
  r = await q('tina', 'select title, sender from public.hub_items order by title');
  check('the team sees everything that was sent', r.length === 2 && r.map((x) => x.sender).join() === 'Pastor John,Grace Owusu', JSON.stringify(r));
  r = await q('tina', 'select name from storage.objects order by name');
  check('…and every file', r.length === 2, JSON.stringify(r));
  r = await q('tina', 'select team_code from public.hub_settings');
  check('…and the team code', r[0]?.team_code === code, JSON.stringify(r));
  r = await q('tina', `update public.hub_items set status = 'done', done_at = now(), done_by = 'tina@church.org' where title = 'Way Maker' returning status`);
  check('the team marks things done', r[0]?.status === 'done', JSON.stringify(r));
  r = await q('tina', `update public.hub_items set title = 'Changed' where title = 'Way Maker'`);
  check('…but doesn’t change what was sent', !!r.error, JSON.stringify(r));
  r = await q('bob', `delete from public.hub_items where title = 'Way Maker' returning id`);
  check('once it’s done, the sender can’t take it back', Array.isArray(r) && r.length === 0, JSON.stringify(r));
  r = await one('tina', 'select public.hub_new_team_code() c');
  check('the team can make a new code', /^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(r.c) && r.c !== code, JSON.stringify(r));
  r = await one('alice', 'select public.hub_new_team_code() c');
  check('…nobody else can', !!r.error, JSON.stringify(r));
  r = await one('alice', 'select public.hub_me() m');
  check('people already in stay in after a new code', r.m.member === true, JSON.stringify(r));
  r = await q('uma', `insert into public.hub_team (email) values ('uma@church.org')`);
  check('someone not on the team can’t add themselves', !!r.error, JSON.stringify(r));
  await q('tina', `insert into public.hub_team (email) values ('uma@church.org')`);
  r = await one('uma', 'select public.hub_me() m');
  check('the team adds a member by email', r.m.team === true, JSON.stringify(r));
  r = await q('tina', `delete from public.hub_team where email = 'tina@church.org' returning email`);
  check('a team member can’t remove themselves (the team never ends up empty by accident)', Array.isArray(r) && r.length === 0, JSON.stringify(r));
  r = await q('tina', `delete from storage.objects where name = $1 returning name`, [`${users.bob.id}/3.jpg`]);
  check('the team deletes files', r.length === 1, JSON.stringify(r));
  r = await q('tina', `delete from public.hub_items where title = 'Way Maker' returning id`);
  check('…and items', r.length === 1, JSON.stringify(r));
  r = await q('alice', `delete from public.hub_items where title = 'Walking in Faith' returning id`);
  check('a sender can take back what is still waiting', r.length === 1, JSON.stringify(r));
  r = await q('tina', `delete from public.hub_people where user_id = $1 returning user_id`, [users.bob.id]);
  r = await one('bob', 'select public.hub_me() m');
  check('the team can remove a person, who then can’t send', r.m.member === false, JSON.stringify(r));

  console.log(`\n${pass}/${pass + fail} checks passed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
