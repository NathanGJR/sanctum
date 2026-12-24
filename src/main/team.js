// A second computer: this Sanctum helps the main one (the one with the projector). It makes slide shows and puts
// up names while the main computer handles the Bible and the songs. It talks to the main computer's small web
// server (src/main/stream.js) with the phone remote's PIN:
//   /remote/events  — what is on the main screen, its playlist and its names (kept open, reconnects by itself)
//   /remote/cmd     — show a slide show at a slide, show or hide a name…
//   /team/has, /team/file, /team/pres, /team/media, /team/person — a slide show, with its pictures, into the library
const fs = require('fs');
const path = require('path');
const os = require('os');

let conn = null; // { host, port, pin }
let dataRoot = '';
let onEvent = () => {};
let onStatus = () => {};
let state = { connected: false, error: '', name: '' };
let stream = null; // the open /remote/events request
let retry = null;
let generation = 0;

function init({ root, event, status }) {
  dataRoot = root;
  onEvent = event || onEvent;
  onStatus = status || onStatus;
}
const base = () => `http://${conn.host}:${conn.port}`;
function setState(patch) {
  state = { ...state, ...patch };
  onStatus(state);
}
const reason = (e) =>
  e?.name === 'TimeoutError' || /fetch failed|ECONNREFUSED|EHOSTUNREACH|ENOTFOUND|ETIMEDOUT/.test(String(e?.cause?.code || e?.message))
    ? 'The main computer did not answer. Is Sanctum open there, and on the same network?'
    : e?.message || String(e);

async function call(pathname, { method = 'POST', body, headers = {}, timeout = 15000 } = {}) {
  if (!conn) throw new Error('Not connected to a main computer');
  let res;
  try {
    res = await fetch(base() + pathname, { method, headers: { 'X-Pin': conn.pin, ...headers }, body, signal: AbortSignal.timeout(timeout), duplex: body && typeof body.pipe === 'function' ? 'half' : undefined });
  } catch (e) {
    throw new Error(reason(e));
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `The main computer said ${res.status}`);
  return data;
}
const post = (p, obj, timeout) => call(p, { body: JSON.stringify(obj), headers: { 'Content-Type': 'application/json' }, timeout });

/** Is Sanctum there, with this PIN? */
async function hello(c, ms = 4000) {
  const res = await fetch(`http://${c.host}:${c.port}/team/hello`, { headers: { 'X-Pin': String(c.pin || '') }, signal: AbortSignal.timeout(ms) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `HTTP ${res.status}`), { status: res.status });
  return data;
}

const notFound = (e) => /ENOTFOUND|EAI_AGAIN|EAI_NONAME/.test(String(e?.cause?.code || e?.message));
/** Connect (and stay connected: the event stream comes back by itself after a drop). */
async function connect(c) {
  disconnect(false);
  conn = { host: String(c.host || '').trim().replace(/^https?:\/\//, '').replace(/[/:].*$/, ''), port: +c.port || 7780, pin: String(c.pin || '').trim() };
  if (!conn.host) throw new Error('Type the main computer’s address, or click Find');
  let info;
  try {
    info = await hello(conn);
  } catch (e) {
    let err = e;
    // A Mac can't look up a Windows computer by its bare name (GHCHALIFAX), but it can by GHCHALIFAX.local.
    if (!e.status && notFound(e) && /^[a-z0-9-]+$/i.test(conn.host) && !/^\d+$/.test(conn.host)) {
      const local = { ...conn, host: conn.host + '.local' };
      try {
        info = await hello(local);
        conn = local;
        err = null;
      } catch (e2) {
        if (e2.status) err = e2;
      }
    }
    if (err) {
      const msg = err.status
        ? err.message
        : notFound(err)
          ? `No computer called ${conn.host} was found on this network. Click Find, or type the number address shown on the main computer.`
          : reason(err);
      conn = null;
      setState({ connected: false, error: msg, name: '' });
      throw new Error(msg);
    }
  }
  setState({ connected: true, error: '', name: info.name || conn.host, host: conn.host, port: conn.port });
  listen(++generation);
  return state;
}
function disconnect(tell = true) {
  generation++;
  clearTimeout(retry);
  stream?.abort();
  stream = null;
  conn = null;
  if (tell) setState({ connected: false, error: '', name: '' });
}

/** The main computer's events, read as they come. */
async function listen(gen) {
  if (!conn || gen !== generation) return;
  const ac = new AbortController();
  stream = ac;
  let lastBeat = Date.now();
  const watchdog = setInterval(() => Date.now() - lastBeat > 45000 && ac.abort(), 5000);
  try {
    const res = await fetch(`${base()}/remote/events?pin=${encodeURIComponent(conn.pin)}`, { signal: ac.signal });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw Object.assign(new Error(data.error || `HTTP ${res.status}`), { status: res.status });
    }
    if (!state.connected) setState({ connected: true, error: '' });
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      lastBeat = Date.now();
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const block = buf.slice(0, i);
        buf = buf.slice(i + 2);
        let event = 'message';
        let data = '';
        for (const line of block.split('\n')) {
          if (line.startsWith('event:')) event = line.slice(6).trim();
          else if (line.startsWith('data:')) data += line.slice(5).trim();
        }
        if (!data) continue;
        try {
          onEvent({ event, data: JSON.parse(data) });
        } catch {}
      }
    }
    throw new Error('closed');
  } catch (e) {
    if (gen !== generation) return;
    // A wrong PIN or a switched-off remote is not going to fix itself; anything else is tried again.
    if (e.status === 401 || e.status === 403) {
      setState({ connected: false, error: e.message });
      conn = null;
      return;
    }
    setState({ connected: false, error: 'Lost the main computer — trying again…' });
    retry = setTimeout(() => listen(gen), 3000);
  } finally {
    clearInterval(watchdog);
  }
}

const me = () => os.hostname().replace(/\.local$/i, '');
const command = (msg) => post('/remote/cmd', { from: me(), ...msg }, 8000);
/** A question for the main computer: a search, its songs, slides and photos, the Bible's books and a chapter. */
const ask = (msg) => post('/remote/ask', { from: me(), ...msg }, 10000);

/** Every library file a slide show (or a photo or video) uses: pictures, videos, slides, and the photos and videos it names. */
function filesOf(obj, mediaById) {
  const files = new Set();
  const media = new Map();
  const walk = (v) => {
    if (typeof v === 'string') {
      if (/^(media|slides)\/[^\s]+$/.test(v)) files.add(v);
      const m = /^media:(.+)$/.exec(v);
      if (m && mediaById[m[1]] && !media.has(m[1])) {
        const e = mediaById[m[1]];
        media.set(m[1], e);
        walk(e);
      }
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(obj);
  return { files: [...files], media: [...media.values()] };
}
/** The files the main computer does not have, sent one by one. */
async function sendFiles(files, progress) {
  if (!files.length) return 0;
  const { missing } = await post('/team/has', { paths: files });
  let n = 0;
  for (const rel of missing || []) {
    const full = path.normalize(path.join(dataRoot, rel));
    if (!full.startsWith(dataRoot + path.sep) || !fs.existsSync(full)) continue;
    progress?.(`Sending ${path.basename(rel)}…`);
    const size = fs.statSync(full).size;
    await call('/team/file?path=' + encodeURIComponent(rel), { method: 'PUT', body: fs.createReadStream(full), headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(size) }, timeout: 30 * 60 * 1000 });
    n++;
  }
  return n;
}
/** A slide show for the main computer's library, with everything it shows; then: 'show' it now, or 'add' it to the playlist. */
async function sendPres(pres, mediaById, { then, index } = {}) {
  const { files, media } = filesOf(pres, mediaById || {});
  const sent = await sendFiles(files);
  const r = await post('/team/pres', { pres, media, from: me(), then, index }, 20000);
  if (r.error) throw new Error(r.error);
  return { files: sent };
}
/** A photo or video for the main computer's library. */
async function sendMedia(m, { then } = {}) {
  const sent = await sendFiles([m.file, m.thumb].filter(Boolean));
  const r = await post('/team/media', { media: m, from: me(), then }, 20000);
  if (r.error) throw new Error(r.error);
  return { files: sent };
}
const addPerson = (p) => post('/team/person', { from: me(), ...p });

/** Find the main computer: a Sanctum answering on the church network (port 7780, or the one typed). */
async function find(port = 7780) {
  const own = Object.values(os.networkInterfaces())
    .flat()
    .filter((a) => a && a.family === 'IPv4' && !a.internal)
    .map((a) => a.address);
  const hosts = [...new Set(own.map((a) => a.split('.').slice(0, 3).join('.')))].flatMap((n) => Array.from({ length: 254 }, (_, i) => `${n}.${i + 1}`)).filter((h) => !own.includes(h));
  const probe = async (host) => {
    try {
      const res = await fetch(`http://${host}:${port}/team/ping`, { signal: AbortSignal.timeout(900) });
      const data = await res.json();
      return data?.sanctum ? { host, port, name: String(data.name || host), remote: !!data.remote } : null;
    } catch {
      return null;
    }
  };
  for (let i = 0; i < hosts.length; i += 96) {
    const got = (await Promise.all(hosts.slice(i, i + 96).map(probe))).find(Boolean);
    if (got) return got;
  }
  return null;
}

const status = () => state;
module.exports = { init, connect, disconnect, status, command, ask, sendPres, sendMedia, addPerson, find, filesOf };
