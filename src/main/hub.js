// The church's Sanctum Hub (see hub/): what pastors, worship leaders and presenters sent from their phones and
// computers, for the media team to bring into Sanctum. Sanctum signs in to the hub's Supabase project as a
// media-team member and keeps only the session (never the password), in a file outside the library, so a backup
// never carries it to another computer.
const fs = require('fs');
const path = require('path');

let file = ''; // where the session is kept
let dir = ''; // where downloads go (inside the library: imported slides remember their file)
let cfg = null; // { page, url, key, email, refresh }
let access = '';
let accessUntil = 0;
let refreshing = null;

function init({ sessionFile, downloads }) {
  file = sessionFile;
  dir = downloads;
  try {
    cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    cfg = null;
  }
}
function keep() {
  try {
    if (cfg) fs.writeFileSync(file, JSON.stringify(cfg), { mode: 0o600 });
    else fs.rmSync(file, { force: true });
  } catch {}
}
const status = () => ({ connected: !!cfg?.refresh, page: cfg?.page || '', email: cfg?.email || '', url: cfg?.url || '' });
const fail = (msg) => Object.assign(new Error(msg), { hub: true });

/** The hub page's address → its Supabase project (config.json beside the page). */
async function readConfig(page) {
  let u = String(page || '').trim();
  if (!u) throw fail('Type the hub page’s address.');
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  let base;
  try {
    base = new URL(u);
  } catch {
    throw fail('That doesn’t look like a web address.');
  }
  base.hash = '';
  base.search = '';
  if (/\.html?$/i.test(base.pathname)) base.pathname = base.pathname.replace(/[^/]*$/, '');
  else if (!base.pathname.endsWith('/')) base.pathname += '/';
  let r;
  try {
    r = await fetch(new URL('config.json', base), { cache: 'no-store' });
  } catch {
    throw fail(`Can’t reach ${base.host}. Check the address and the internet connection.`);
  }
  if (!r.ok) throw fail(`There’s no Sanctum Hub at ${base.href} (${r.status}).`);
  const j = await r.json().catch(() => ({}));
  if (!j.url || !j.key) throw fail('That hub isn’t connected to its Supabase project yet.');
  return { page: base.href, url: String(j.url).replace(/\/+$/, ''), key: String(j.key) };
}

async function auth(c, grant, body) {
  let r;
  try {
    r = await fetch(`${c.url}/auth/v1/token?grant_type=${grant}`, { method: 'POST', headers: { apikey: c.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw fail('Can’t reach the hub. Check the internet connection.');
  }
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, j };
}
function took(j) {
  access = j.access_token;
  accessUntil = Date.now() + Math.max(60, (+j.expires_in || 3600) - 60) * 1000;
}
async function token() {
  if (!cfg?.refresh) throw fail('Sanctum isn’t signed in to the hub. Settings → Hub.');
  if (access && Date.now() < accessUntil) return access;
  refreshing ||= (async () => {
    const { ok, status: code, j } = await auth(cfg, 'refresh_token', { refresh_token: cfg.refresh });
    if (!ok) {
      // a refused session is over (offline is not: the session stays for next time)
      if (code === 400 || code === 401) {
        cfg = { ...cfg, refresh: '' };
        keep();
      }
      throw fail('Sanctum was signed out of the hub. Sign in again in Settings → Hub.');
    }
    cfg = { ...cfg, refresh: j.refresh_token };
    keep();
    took(j);
    return access;
  })().finally(() => (refreshing = null));
  return refreshing;
}
async function call(method, p, { body, raw } = {}) {
  const t = await token();
  let r;
  try {
    r = await fetch(cfg.url + p, {
      method,
      headers: { apikey: cfg.key, Authorization: 'Bearer ' + t, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), Prefer: 'return=minimal' },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw fail('Can’t reach the hub. Check the internet connection.');
  }
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    throw fail(j.message || j.msg || `The hub said no (${r.status}).`);
  }
  if (raw) return r;
  const text = await r.text();
  return text ? JSON.parse(text) : null;
}
const rpc = (fn, args = {}) => call('POST', `/rest/v1/rpc/${fn}`, { body: args });

async function signIn(page, email, password) {
  const c = await readConfig(page);
  const { ok, j } = await auth(c, 'password', { email: String(email || '').trim(), password: String(password || '') });
  if (!ok) throw fail(/invalid/i.test(j.error_description || j.msg || '') ? 'That email and password don’t match.' : j.error_description || j.msg || 'Sign-in failed.');
  cfg = { ...c, email: j.user?.email || email, refresh: j.refresh_token };
  took(j);
  try {
    await rpc('hub_claim'); // the very first sign-in makes the media team
    const me = await rpc('hub_me');
    if (!me?.team) throw fail('That account isn’t on the media team. Someone on the team can add it on the hub page (Team).');
  } catch (e) {
    await signOut();
    throw e;
  }
  keep();
  return status();
}
async function signOut() {
  if (cfg?.refresh && access) await fetch(`${cfg.url}/auth/v1/logout`, { method: 'POST', headers: { apikey: cfg.key, Authorization: 'Bearer ' + access } }).catch(() => {});
  cfg = null;
  access = '';
  keep();
  return status();
}

const list = () => call('GET', '/rest/v1/hub_items?select=*&order=created_at.desc&limit=500');
const OBJECT = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.[a-z0-9]{1,8}$/; // <who>/<item>.<ext>, as the hub page names them
const ID = /^[0-9a-f-]{36}$/;
/** A name that is safe on Windows and Mac. */
const localName = (n, ext) =>
  (String(n || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 180) || 'From the hub') + (ext && !String(n).toLowerCase().endsWith('.' + ext) ? '.' + ext : '');

/** The name to save an item's file under. */
const fileName = (item) => localName(item?.file_name || item?.title, OBJECT.test(item?.file_path || '') ? item.file_path.split('.').pop() : '');
async function bytes(item) {
  if (!OBJECT.test(item?.file_path || '')) throw fail('That item has no file.');
  const r = await call('GET', `/storage/v1/object/authenticated/hub/${item.file_path}`, { raw: true });
  return Buffer.from(await r.arrayBuffer());
}
const free = (p) => {
  for (let i = 2; fs.existsSync(p); i++) p = p.replace(/( \(\d+\))?(\.[^./\\]+)?$/, ` (${i})$2`);
  return p;
};
/** Download an item's file into the library's hub folder; answers its path there. */
async function download(item) {
  const buf = await bytes(item);
  fs.mkdirSync(dir, { recursive: true });
  const dest = free(path.join(dir, fileName(item)));
  fs.writeFileSync(dest, buf);
  return dest;
}
/** Save an item's file where the media team chose. */
async function saveTo(item, dest) {
  const buf = await bytes(item);
  fs.writeFileSync(dest, buf);
  return dest;
}
/** A downloaded file that was copied elsewhere (photos and videos go into the media folder). */
function forget(p) {
  const full = path.resolve(String(p || ''));
  if (full.startsWith(path.resolve(dir) + path.sep)) fs.rmSync(full, { force: true });
}
async function remove(item) {
  if (!ID.test(item?.id || '')) throw fail('Not a hub item.');
  if (item.file_path) {
    if (!OBJECT.test(item.file_path)) throw fail('Not a hub file.');
    await call('DELETE', '/storage/v1/object/hub', { body: { prefixes: [item.file_path] } });
  }
  await call('DELETE', `/rest/v1/hub_items?id=eq.${item.id}`);
  return true;
}
async function done(item, on = true) {
  if (!ID.test(item?.id || '')) throw fail('Not a hub item.');
  await call('PATCH', `/rest/v1/hub_items?id=eq.${item.id}`, { body: { status: on ? 'done' : 'new', done_at: on ? new Date().toISOString() : null, done_by: on ? cfg.email || 'Sanctum' : null } });
  return true;
}

module.exports = { init, status, signIn, signOut, list, download, saveTo, fileName, forget, remove, done, localName };
