// A stand-in for a Supabase project, for tests: hub/setup.sql in a real Postgres (PGlite), with its rules, behind
// the few auth, database and storage calls the hub page and Sanctum make. Every database call runs as the
// signed-in person (role and claims set as Supabase does), so the rules are the real ones.
// It also serves dist/hub at /hub/, so the page and the "project" share an address.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { PGlite } = require('@electric-sql/pglite');

// Supabase's own schemas, as much as hub/setup.sql uses
const SUPABASE_STUB = `
create role anon nologin; create role authenticated nologin;
grant usage on schema public to anon, authenticated;
-- (Supabase can also grant new tables to the API by itself; setup.sql grants what the hub needs, so it is left out here)
alter default privileges in schema public grant all on functions to anon, authenticated;
create schema auth;
create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, is_anonymous boolean not null default false);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
grant usage on schema auth to anon, authenticated;
grant execute on all functions in schema auth to anon, authenticated;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant usage on schema storage to anon, authenticated;
grant all on storage.objects to anon, authenticated;
grant execute on all functions in schema storage to anon, authenticated;
`;
const TABLES = new Set(['hub_items', 'hub_people', 'hub_team', 'hub_settings']);
const FUNCS = new Set(['hub_me', 'hub_join', 'hub_claim', 'hub_church', 'hub_new_team_code']);
const COL = /^[a-z_]+$/;

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

async function startHubServer({ port = 0, key = 'test-anon-key', anonymous = true, root = path.join(__dirname, '..', 'dist', 'hub') } = {}) {
  const db = new PGlite({ parsers: { 1082: (v) => v } }); // dates as 2026-12-13, as Supabase sends them
  await db.exec(SUPABASE_STUB);
  await db.exec(fs.readFileSync(path.join(__dirname, '..', 'hub', 'setup.sql'), 'utf8'));
  const passwords = new Map(); // email → { id, password }
  const access = new Map(); // access token → user
  const refresh = new Map(); // refresh token → user
  const files = new Map(); // object name → { type, body }
  const signed = new Map(); // signing token → object name
  const log = [];

  async function addUser(email, password, { confirmed = true } = {}) {
    const id = crypto.randomUUID();
    await db.query('insert into auth.users (id, email, email_confirmed_at) values ($1, $2, $3)', [id, email.toLowerCase(), confirmed ? new Date() : null]);
    passwords.set(email.toLowerCase(), { id, password });
    return id;
  }
  async function userById(id) {
    return (await db.query('select id, email, is_anonymous from auth.users where id = $1', [id])).rows[0];
  }
  function session(u) {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const claims = { sub: u.id, role: 'authenticated', aud: 'authenticated', email: u.email || '', is_anonymous: !!u.is_anonymous, exp };
    const at = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(claims)}.${crypto.randomBytes(16).toString('base64url')}`;
    const rt = crypto.randomBytes(16).toString('hex');
    const user = { id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email || '', is_anonymous: !!u.is_anonymous, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
    access.set(at, { ...user, claims });
    refresh.set(rt, u);
    return { access_token: at, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: rt, user };
  }
  const who = (req) => {
    const t = (req.headers.authorization || '').replace(/^Bearer /i, '');
    return access.get(t) || null;
  };

  /** Run SQL as the person making the request, as Supabase does. */
  async function as(user, fn) {
    return db.transaction(async (tx) => {
      const claims = user ? user.claims : { role: 'anon' };
      await tx.query(`select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)`, [JSON.stringify(claims), user ? user.id : '']);
      await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
      return fn(tx);
    });
  }

  const send = (res, code, body, headers = {}) => {
    res.writeHead(code, { 'Content-Type': 'application/json', ...headers });
    res.end(body === undefined ? '' : JSON.stringify(body));
  };
  const pgError = (res, e) => {
    const code = e.code || '';
    const status = code === '42501' ? 403 : code === '23505' ? 409 : code === 'P0001' ? 400 : 400;
    send(res, status, { code, message: e.message, details: null, hint: null });
  };
  const body = (req) =>
    new Promise((resolve) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => resolve(Buffer.concat(chunks)));
    });
  const json = async (req) => {
    const b = await body(req);
    return b.length ? JSON.parse(b.toString()) : {};
  };

  // ---- PostgREST, as far as the hub uses it: select/eq/order/limit, insert, update, delete, rpc
  function where(q, params) {
    const out = [];
    for (const [k, v] of q) {
      if (['select', 'order', 'limit', 'columns'].includes(k)) continue;
      if (!COL.test(k)) throw Object.assign(new Error('bad column ' + k), { code: '42703' });
      const m = /^(eq|neq)\.(.*)$/.exec(v);
      if (!m) throw Object.assign(new Error('unsupported filter ' + v), { code: 'PGRST' });
      params.push(m[2]);
      out.push(`${k} ${m[1] === 'eq' ? '=' : '<>'} $${params.length}`);
    }
    return out.length ? ' where ' + out.join(' and ') : '';
  }
  async function rest(req, res, table, q) {
    const user = who(req);
    const params = [];
    const single = /vnd\.pgrst\.object/.test(req.headers.accept || '');
    const wantRows = /return=representation/.test(req.headers.prefer || '');
    const cols = (q.get('select') || '*').split(',').map((c) => c.trim());
    if (!cols.every((c) => c === '*' || COL.test(c))) return send(res, 400, { message: 'bad select' });
    let sql;
    if (req.method === 'GET') {
      sql = `select ${cols.join(', ')} from public.${table}${where(q, params)}`;
      const order = q.get('order');
      if (order) {
        const parts = order.split(',').map((o) => {
          const [c, dir, nulls] = o.split('.');
          if (!COL.test(c)) throw new Error('bad order');
          return `${c} ${dir === 'desc' ? 'desc' : 'asc'}${nulls === 'nullslast' ? ' nulls last' : nulls === 'nullsfirst' ? ' nulls first' : ''}`;
        });
        sql += ' order by ' + parts.join(', ');
      }
      if (q.get('limit')) sql += ' limit ' + Math.min(1000, +q.get('limit') || 0);
    } else if (req.method === 'POST') {
      const rows = [].concat(await json(req));
      const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))];
      if (!keys.every((c) => COL.test(c))) return send(res, 400, { message: 'bad column' });
      const values = rows.map((r) => '(' + keys.map((k) => (params.push(r[k] === undefined ? null : r[k]), `$${params.length}`)).join(', ') + ')');
      sql = `insert into public.${table} (${keys.join(', ')}) values ${values.join(', ')} returning ${cols.join(', ')}`;
    } else if (req.method === 'PATCH') {
      const patch = await json(req);
      const keys = Object.keys(patch);
      if (!keys.every((c) => COL.test(c))) return send(res, 400, { message: 'bad column' });
      const set = keys.map((k) => (params.push(patch[k]), `${k} = $${params.length}`)).join(', ');
      sql = `update public.${table} set ${set}${where(q, params)} returning ${cols.join(', ')}`;
    } else if (req.method === 'DELETE') {
      sql = `delete from public.${table}${where(q, params)} returning ${cols.join(', ')}`;
    } else return send(res, 405, { message: 'method' });
    let rows;
    try {
      rows = await as(user, async (tx) => (await tx.query(sql, params)).rows);
    } catch (e) {
      return pgError(res, e);
    }
    if (req.method !== 'GET' && !wantRows && !single) return send(res, req.method === 'POST' ? 201 : 204);
    if (single) {
      if (rows.length !== 1) return send(res, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' });
      return send(res, 200, rows[0]);
    }
    send(res, 200, rows);
  }
  async function rpc(req, res, fn) {
    const args = await json(req);
    const names = Object.keys(args);
    if (!names.every((c) => COL.test(c))) return send(res, 400, { message: 'bad argument' });
    const params = names.map((n) => args[n]);
    const sql = `select public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(', ')}) as r`;
    try {
      const r = await as(who(req), async (tx) => (await tx.query(sql, params)).rows[0].r);
      send(res, 200, r);
    } catch (e) {
      pgError(res, e);
    }
  }

  // ---- storage: the "hub" bucket, its rules checked against storage.objects as the person
  async function storage(req, res, p, q) {
    const user = who(req);
    let m;
    if ((m = /^\/object\/(?:authenticated\/)?hub\/(.+)$/.exec(p)) && req.method === 'POST') {
      const name = decodeURIComponent(m[1]);
      const data = await body(req);
      if (data.length > 52428800) return send(res, 413, { statusCode: '413', error: 'Payload too large', message: 'The object exceeded the maximum allowed size' });
      try {
        await as(user, (tx) => tx.query(`insert into storage.objects (bucket_id, name) values ('hub', $1)`, [name]));
      } catch (e) {
        return send(res, 400, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' });
      }
      files.set(name, { type: req.headers['content-type'] || 'application/octet-stream', body: data });
      return send(res, 200, { Key: 'hub/' + name, Id: crypto.randomUUID() });
    }
    if ((m = /^\/object\/authenticated\/hub\/(.+)$/.exec(p)) && req.method === 'GET') {
      const name = decodeURIComponent(m[1]);
      const ok = await as(user, async (tx) => (await tx.query(`select 1 from storage.objects where bucket_id = 'hub' and name = $1`, [name])).rows.length);
      const f = files.get(name);
      if (!ok || !f) return send(res, 400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
      res.writeHead(200, { 'Content-Type': f.type, 'Content-Length': f.body.length });
      return res.end(f.body);
    }
    if (p === '/object/hub' && req.method === 'DELETE') {
      const { prefixes = [] } = await json(req);
      const gone = [];
      for (const name of prefixes) {
        const r = await as(user, async (tx) => (await tx.query(`delete from storage.objects where bucket_id = 'hub' and name = $1 returning name`, [name])).rows);
        if (r.length) {
          files.delete(name);
          gone.push({ name, bucket_id: 'hub' });
        }
      }
      return send(res, 200, gone);
    }
    const sign = async (name) => {
      const ok = await as(user, async (tx) => (await tx.query(`select 1 from storage.objects where bucket_id = 'hub' and name = $1`, [name])).rows.length);
      if (!ok) return null;
      const t = crypto.randomBytes(12).toString('hex');
      signed.set(t, name);
      return `/object/sign/hub/${name.split('/').map(encodeURIComponent).join('/')}?token=${t}`;
    };
    if (p === '/object/sign/hub' && req.method === 'POST') {
      const { paths = [] } = await json(req);
      const out = [];
      for (const name of paths) {
        const s = await sign(name);
        out.push({ error: s ? null : 'Either the object does not exist or you do not have access to it', path: name, signedURL: s });
      }
      return send(res, 200, out);
    }
    if ((m = /^\/object\/sign\/hub\/(.+)$/.exec(p)) && req.method === 'POST') {
      const s = await sign(decodeURIComponent(m[1]));
      return s ? send(res, 200, { signedURL: s }) : send(res, 400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
    }
    if ((m = /^\/object\/sign\/hub\/(.+)$/.exec(p)) && req.method === 'GET') {
      const name = signed.get(q.get('token'));
      const f = name && name === decodeURIComponent(m[1]) && files.get(name);
      if (!f) return send(res, 400, { message: 'invalid signature' });
      const dl = q.get('download');
      res.writeHead(200, { 'Content-Type': f.type, 'Content-Length': f.body.length, ...(dl != null ? { 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(dl || name.split('/').pop())}` } : {}) });
      return res.end(f.body);
    }
    send(res, 404, { message: 'not found: ' + p });
  }

  // ---- auth
  async function auth(req, res, p, q) {
    if (p === '/signup' && req.method === 'POST') {
      const b = await json(req);
      if (b.email) return send(res, 422, { msg: 'Signups not allowed in this stand-in' });
      if (!anonymous) return send(res, 422, { code: 422, error_code: 'anonymous_provider_disabled', msg: 'Anonymous sign-ins are disabled' });
      const id = crypto.randomUUID();
      await db.query('insert into auth.users (id, is_anonymous) values ($1, true)', [id]);
      return send(res, 200, session({ id, email: null, is_anonymous: true }));
    }
    if (p === '/token' && req.method === 'POST') {
      const b = await json(req);
      if (q.get('grant_type') === 'password') {
        const u = passwords.get(String(b.email || '').toLowerCase());
        if (!u || u.password !== b.password) return send(res, 400, { error: 'invalid_grant', error_description: 'Invalid login credentials', code: 400, msg: 'Invalid login credentials' });
        return send(res, 200, session(await userById(u.id)));
      }
      if (q.get('grant_type') === 'refresh_token') {
        const u = refresh.get(b.refresh_token);
        if (!u) return send(res, 400, { error: 'invalid_grant', error_description: 'Invalid Refresh Token', msg: 'Invalid Refresh Token: Refresh Token Not Found' });
        refresh.delete(b.refresh_token);
        return send(res, 200, session(await userById(u.id)));
      }
    }
    if (p === '/logout') {
      access.delete((req.headers.authorization || '').replace(/^Bearer /i, ''));
      return send(res, 204);
    }
    if (p === '/user' && req.method === 'GET') {
      const u = who(req);
      return u ? send(res, 200, u) : send(res, 401, { msg: 'invalid JWT' });
    }
    send(res, 404, { msg: 'not found: ' + p });
  }

  const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' };
  const server = http.createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') return send(res, 204);
    const u = new URL(req.url, 'http://x');
    const p = decodeURIComponent(u.pathname);
    log.push(`${req.method} ${p}`);
    try {
      if (p.startsWith('/hub/') || p === '/hub') {
        const rel = p === '/hub' || p === '/hub/' ? 'index.html' : p.slice(5);
        const full = path.normalize(path.join(root, rel));
        if (!full.startsWith(root) || !fs.existsSync(full)) return send(res, 404, { message: 'not found' });
        res.writeHead(200, { 'Content-Type': TYPES[path.extname(full)] || 'application/octet-stream' });
        return res.end(fs.readFileSync(full));
      }
      if (req.headers.apikey !== key && !p.startsWith('/storage/v1/object/sign/')) return send(res, 401, { message: 'No API key found in request' });
      if (p.startsWith('/auth/v1')) return await auth(req, res, p.slice(8), u.searchParams);
      if (p.startsWith('/rest/v1/rpc/')) {
        const fn = p.slice(13);
        return FUNCS.has(fn) ? await rpc(req, res, fn) : send(res, 404, { message: 'no function' });
      }
      if (p.startsWith('/rest/v1/')) {
        const t = p.slice(9);
        return TABLES.has(t) ? await rest(req, res, t, u.searchParams) : send(res, 404, { message: 'no table' });
      }
      if (p.startsWith('/storage/v1')) return await storage(req, res, p.slice(11), u.searchParams);
      send(res, 404, { message: 'not found' });
    } catch (e) {
      send(res, 500, { message: e.message });
    }
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}`;
  return { url, key, db, files, log, addUser, close: () => new Promise((r) => server.close(r)) };
}

module.exports = { startHubServer, SUPABASE_STUB };

// `node test/hub-server.js`: run one to try the hub page by hand (a team account: team@example.org / hub-test-1)
if (require.main === module) {
  (async () => {
    const s = await startHubServer({ port: +process.env.PORT || 54321 });
    await s.addUser('team@example.org', 'hub-test-1');
    console.log(`Stand-in Supabase at ${s.url} (key ${s.key}); the hub page: ${s.url}/hub/`);
  })();
}
