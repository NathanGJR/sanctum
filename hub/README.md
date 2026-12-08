# Sanctum Hub

A web page where pastors, worship leaders and presenters send song lyrics, slides, flyers and videos to the media
team from their phone or computer. The page makes them name every file properly
(`2026-12-13 Slides - Advent week 3 (Grace Owusu).pptx`), and the media team sees it all in one place: on the page
itself and in Sanctum under **Hub** in the toolbar. From Sanctum, each thing goes into Songs, Slides or a Media
folder with one click, or into a folder on the computer, and comes out of the hub.

- **People who send things** don't need an account. They open the invite link, type their name, and the church's
  code fills itself in. The media team can change the code at any time and remove people.
- **The media team** signs in with an email and password, on the page and in Sanctum (Settings → Hub).
- Everything is kept in the church's own free [Supabase](https://supabase.com) project. Files are private: only the
  person who sent something and the media team can see it.

## Setting it up (about 15 minutes, once)

1. **Make a Supabase project.** Sign up at supabase.com (free) and make a new project: any name, a strong database
   password, and the region nearest the church.
2. **Set up the hub in it.** In the project, open **SQL Editor**, paste all of [setup.sql](setup.sql) and press
   **Run**. It answers with the church's first team code. (Running it again later is safe: it keeps what's there.)
3. **Let people send without an account.** **Authentication → Sign In / Providers**: turn on **Allow anonymous
   sign-ins**. (Supabase's own email service only sends to the project's members, so the hub doesn't use email
   sign-in for senders.)
4. **Make the media team's accounts.** **Authentication → Users → Add user → Create new user**, with **Auto Confirm
   User** ticked. The first person to sign in on the hub page (or in Sanctum) becomes the media team, and can add
   the others' emails on the page's **Team** tab. Each of them needs a user made here too.
5. **Make the page.** In **Project Settings → API Keys**, copy the **publishable** key (`sb_publishable_…`, or the
   legacy `anon` key), and the project URL (`https://abcdefgh.supabase.co`). Put them in `hub/config.json`:

   ```json
   { "url": "https://abcdefgh.supabase.co", "key": "sb_publishable_…" }
   ```

   then run:

   ```bash
   npm run hub
   ```

   The page is in `dist/hub`. Never use the **secret** (`sb_secret_…`) or `service_role` key: `npm run hub` refuses
   them, because the page is public and anyone could read the key from it. The publishable key is meant to be
   public, so `hub/config.json` is safe to commit.
6. **Put it on the web.** Any static host works for the `dist/hub` folder: GitHub Pages, Netlify, Cloudflare Pages,
   or the church website. Open it, sign in with a media-team account, and the **Team** tab has the invite link to
   send to everyone.
7. **Connect Sanctum.** In Sanctum, **Settings → Hub**: paste the page's address, and sign in with a media-team
   account. Sanctum keeps the sign-in (never the password) beside its library, not in it, so backups don't carry it
   to another computer.

## How it keeps things tidy

- Every file must have a name that says what it is. Camera and default names (`IMG_2034`, `Presentation1`,
  `Screenshot 2`, `Untitled`…) are refused, with a suggestion when the original name was a good one.
- Each thing is for a service date (the coming Sunday unless they pick another) and goes under that Sunday in the
  inbox; flyers and videos go into a Media folder named for that Sunday unless you choose another folder.
- In Sanctum, **Take things out of the hub once they're in Sanctum or saved** is on by default, so the free storage
  (1 GB) doesn't fill up. Turned off, things stay in the hub, marked done.
- Files can be up to 50 MB each. For a bigger video, people can put a link in the note.
- Five wrong codes in a row from the same person locks them out for 15 minutes.

## Trying it on your own computer

```bash
node test/hub-server.js
```

starts a stand-in Supabase with the hub page on http://127.0.0.1:54321/hub/ (build it first with
`SANCTUM_HUB_URL=http://127.0.0.1:54321 SANCTUM_HUB_KEY=test-anon-key npm run hub`). The media-team test account is
`team@example.org`, password `hub-test-1`. `npm run test:hub` checks the database rules in `setup.sql`.
