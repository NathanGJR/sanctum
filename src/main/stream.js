// Live-stream overlay for vMix (Web Browser input) and OBS (Browser Source).
// A small web server on the church network: the stream computer opens
//   http://<this computer>:<port>/overlay  — transparent lower thirds and a picture-in-picture corner
//   http://<this computer>:<port>/overlay?shape=portrait — the same laid out upright (1080×1920), for phone streams
//   http://<this computer>:<port>/full     — an exact copy of the projector
//   http://<this computer>:<port>/remote  — the phone remote for preachers (needs the PIN from Settings)
//   http://<this computer>:<port>/stage   — the stage display: the words now and next, for the band and the preacher
//   http://<this computer>:<port>/team/…  — a second computer running Sanctum (same PIN as the phone remote): it sends
//                                            its slide shows and their pictures here, and puts up names and slides
// Changes are pushed the moment they happen (Server-Sent Events), so the stream never lags the projector.
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const APP_ROOT = path.join(__dirname, '..', '..');
const VERSION = (() => {
  try {
    return require(path.join(APP_ROOT, 'package.json')).version;
  } catch {
    return '';
  }
})();
const PUBLIC = ['/src/renderer/', '/src/shared/', '/node_modules/@fontsource/'];
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
};

let server = null;
let port = 0;
let lastError = '';
let dataRoot = '';
let payload = null; // the latest { state, settings }
const clients = new Set();
let onStatus = () => {};

// Phone remote: its own connections, the console's summary (playlist, slides), and a PIN.
const remotes = new Set();
let remoteInfo = null;
let remote = { pin: () => null, onCmd: () => {}, onAsk: async () => null };
const fails = new Map(); // address → { n, until }: five wrong PINs lock that phone out for a minute

// Stage display: phones and tablets that only look (no PIN), and the console's summary for them.
const stages = new Set();
let stageInfo = null;
let stage = { enabled: () => false };

function init({ root, status, remote: r, stage: st }) {
  dataRoot = root;
  onStatus = status || onStatus;
  if (r) remote = r;
  if (st) stage = st;
}

function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  }
  return out;
}
/** This computer's name on the network. Unlike the number address, it stays the same when the router restarts. */
function computerName() {
  const h = String(os.hostname() || '').trim();
  if (!h || h === 'localhost') return '';
  if (process.platform === 'win32') return h; // Windows computers find each other by name
  return /\.local$/i.test(h) ? h : h.replace(/\..*$/, '') + '.local'; // Macs: Bonjour
}
function status() {
  const hosts = server ? lanAddresses() : [];
  return {
    running: !!server,
    port,
    clients: [...clients].filter((c) => !c.team).length, // vMix and OBS; not a second computer's picture of this screen
    remotes: remotes.size,
    stages: stageScreens().length,
    stageScreens: stageScreens(),
    error: lastError,
    hosts,
    host: hosts[0] || 'localhost',
    name: server ? computerName() : '',
  };
}
const notify = () => onStatus(status());

function inside(base, rel) {
  const full = path.normalize(path.join(base, rel));
  return full === base || full.startsWith(base + path.sep) ? full : null;
}

function sendFile(req, res, file, cache) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404);
      return res.end('not found');
    }
    const headers = {
      'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Accept-Ranges': 'bytes',
      'Cache-Control': cache ? 'max-age=3600' : 'no-cache',
      'Access-Control-Allow-Origin': '*',
    };
    let start = 0;
    let end = st.size - 1;
    let code = 200;
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m && (m[1] || m[2])) {
      if (m[1]) {
        start = +m[1];
        if (m[2]) end = Math.min(+m[2], st.size - 1);
      } else start = Math.max(0, st.size - +m[2]);
      if (start > end || start >= st.size) {
        res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
        return res.end();
      }
      code = 206;
      headers['Content-Range'] = `bytes ${start}-${end}/${st.size}`;
    }
    headers['Content-Length'] = end - start + 1;
    res.writeHead(code, headers);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file, { start, end }).pipe(res);
  });
}

/** null when the PIN is right; otherwise the reason (and the caller answers 401/403/429). */
function pinProblem(req, given) {
  const pin = remote.pin();
  if (!pin) return [403, 'The phone remote is switched off in Sanctum (Settings → Phone remote).'];
  const ip = req.socket.remoteAddress || '';
  const f = fails.get(ip);
  if (f && f.until > Date.now()) return [429, 'Too many wrong PINs. Wait a minute and try again.'];
  if (String(given || '').trim() === pin) {
    fails.delete(ip);
    return null;
  }
  const n = (f && f.until <= Date.now() && f.n >= 5 ? 0 : f?.n || 0) + 1;
  fails.set(ip, { n, until: n >= 5 ? Date.now() + 60000 : 0 });
  return [401, 'That PIN is not right. It is shown in Sanctum → Settings → Phone remote.'];
}
const json = (res, code, obj) => {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
};

function handleRemote(req, res, p, url) {
  if (p === '/remote' || p === '/remote/') {
    res.writeHead(302, { Location: '/src/renderer/remote.html' });
    return res.end();
  }
  if (p === '/remote/events') {
    const bad = pinProblem(req, url.searchParams.get('pin'));
    if (bad) return json(res, bad[0], { error: bad[1] });
    req.socket.setNoDelay(true);
    req.socket.setTimeout(0);
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write('retry: 1500\n\n');
    if (payload) res.write(`event: live\ndata: ${JSON.stringify(payload)}\n\n`);
    if (remoteInfo) res.write(`event: remote\ndata: ${JSON.stringify(remoteInfo)}\n\n`);
    remotes.add(res);
    notify();
    req.on('close', () => {
      remotes.delete(res);
      notify();
    });
    return;
  }
  // A question from the phone (search, the Bible's books and verses, the library lists): the console answers.
  if (p === '/remote/ask' && req.method === 'POST') {
    let body = '';
    req.on('data', (c) => {
      body += c;
      if (body.length > 4096) req.destroy();
    });
    req.on('end', async () => {
      const bad = pinProblem(req, req.headers['x-pin']);
      if (bad) return json(res, bad[0], { error: bad[1] });
      let msg;
      try {
        msg = JSON.parse(body || '{}');
      } catch {
        return json(res, 400, { error: 'bad request' });
      }
      const answer = await remote.onAsk(msg);
      if (answer == null) return json(res, 503, { error: 'Sanctum is busy. Try again.' });
      json(res, 200, answer);
    });
    return;
  }
  if (p === '/remote/cmd' && req.method === 'POST') {
    let body = '';
    req.on('data', (c) => {
      body += c;
      if (body.length > 4096) req.destroy();
    });
    req.on('end', () => {
      const bad = pinProblem(req, req.headers['x-pin']);
      if (bad) return json(res, bad[0], { error: bad[1] });
      let msg;
      try {
        msg = JSON.parse(body || '{}');
      } catch {
        return json(res, 400, { error: 'bad request' });
      }
      if (msg.cmd !== 'hello') remote.onCmd(msg);
      json(res, 200, { ok: true });
    });
    return;
  }
  res.writeHead(404);
  res.end('not found');
}

// ---------------------------------------------------------------- a second computer (Sanctum as a helper)
const TEAM_FILE = /^(media|slides)\/[A-Za-z0-9_\-./]+$/;
/** A file a second computer may add: in the library's media or slides folders, never outside them. */
function teamPath(rel) {
  rel = String(rel || '');
  if (!TEAM_FILE.test(rel) || rel.includes('..')) return null;
  return inside(dataRoot, rel);
}
function readJson(req, max, cb) {
  let body = '';
  let big = false;
  req.on('data', (c) => {
    body += c;
    if (body.length > max) {
      big = true;
      req.destroy();
    }
  });
  req.on('end', () => {
    if (big) return;
    let msg;
    try {
      msg = JSON.parse(body || '{}');
    } catch {
      msg = null;
    }
    cb(msg);
  });
}
function handleTeam(req, res, p, url) {
  // "Is Sanctum here?" — asked while a second computer looks for this one, so it needs no PIN (and a wrong one is not counted)
  if (p === '/team/ping') return json(res, 200, { sanctum: true, name: os.hostname().replace(/\.local$/i, ''), remote: !!remote.pin(), portrait: true }); // portrait: /overlay?shape=portrait works
  const bad = pinProblem(req, req.headers['x-pin']);
  if (bad) {
    req.resume();
    return json(res, bad[0], { error: bad[1] });
  }
  if (p === '/team/hello') return json(res, 200, { ok: true, name: os.hostname().replace(/\.local$/i, ''), version: VERSION });
  // Which of these files the main computer does not have yet
  if (p === '/team/has' && req.method === 'POST')
    return readJson(req, 512 * 1024, (msg) => {
      const paths = Array.isArray(msg?.paths) ? msg.paths.slice(0, 5000) : [];
      json(res, 200, { missing: paths.filter((rel) => teamPath(rel) && !fs.existsSync(teamPath(rel))) });
    });
  // One file (a picture, a video, a slide): written once, never over a file that is already there
  if (p === '/team/file' && req.method === 'PUT') {
    const full = teamPath(url.searchParams.get('path'));
    if (!full) {
      req.resume();
      return json(res, 400, { error: 'bad path' });
    }
    if (fs.existsSync(full)) {
      req.resume();
      return json(res, 200, { ok: true, had: true });
    }
    fs.mkdirSync(path.dirname(full), { recursive: true });
    const tmp = full + '.part-' + process.pid + '-' + Date.now();
    const out = fs.createWriteStream(tmp);
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 4 * 1024 ** 3) req.destroy(); // 4 GB is enough for any video
    });
    req.pipe(out);
    out.on('finish', () => {
      fs.rename(tmp, full, (err) => (err ? json(res, 500, { error: err.message }) : json(res, 200, { ok: true })));
    });
    req.on('aborted', () => fs.rm(tmp, { force: true }, () => {}));
    out.on('error', (e) => json(res, 500, { error: e.message }));
    return;
  }
  // A slide show (or a photo or video) for the library, and a name for the captions: the console answers
  if ((p === '/team/pres' || p === '/team/media' || p === '/team/person') && req.method === 'POST')
    return readJson(req, 16 * 1024 * 1024, async (msg) => {
      if (!msg) return json(res, 400, { error: 'bad request' });
      const answer = await remote.onAsk({ ...msg, q: { '/team/pres': 'teamPres', '/team/media': 'teamMedia', '/team/person': 'teamPerson' }[p] });
      if (answer == null) return json(res, 503, { error: 'Sanctum is busy. Try again.' });
      json(res, 200, answer);
    });
  res.writeHead(404);
  res.end('not found');
}

const STAGE_OFF = 'The stage display is switched off in Sanctum (Settings → Stage display).';
/** Which stage screen this is: an id it keeps on the device, and the name it was given behind its gear. */
function stageScreenOf(url) {
  const q = url.searchParams;
  const id = /^[a-z0-9]{6,32}$/i.test(q.get('id') || '') ? q.get('id') : '';
  const name = String(q.get('name') || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 40);
  return { id, name: name || 'Stage screen', named: q.get('named') === '1' };
}
/** The stage screens connected now, one entry per device (a device with the page open twice counts once). */
function stageScreens() {
  const seen = new Map();
  for (const c of stages) {
    const s = c.stageScreen || { id: '', name: 'Stage screen', named: false };
    seen.set(s.id || Symbol(), s);
  }
  return [...seen.values()];
}
function handleStage(req, res, p, url) {
  if (p === '/stage' || p === '/stage/') {
    res.writeHead(302, { Location: '/src/renderer/stage-display.html' });
    return res.end();
  }
  // Is the stage display on? (An event stream can't say why it was refused.)
  if (p === '/stage/hello') return stage.enabled() ? json(res, 200, { ok: true }) : json(res, 403, { error: STAGE_OFF });
  if (p === '/stage/events') {
    if (!stage.enabled()) return json(res, 403, { error: STAGE_OFF });
    req.socket.setNoDelay(true);
    req.socket.setTimeout(0);
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write('retry: 1500\n\n');
    if (payload) res.write(`event: live\ndata: ${JSON.stringify(payload)}\n\n`);
    if (stageInfo) res.write(`event: stage\ndata: ${JSON.stringify(stageInfo)}\n\n`);
    res.stageScreen = stageScreenOf(url);
    stages.add(res);
    notify();
    req.on('close', () => {
      stages.delete(res);
      notify();
    });
    return;
  }
  res.writeHead(404);
  res.end('not found');
}

function handle(req, res) {
  let url;
  try {
    url = new URL(req.url, 'http://x');
  } catch {
    res.writeHead(400);
    return res.end();
  }
  const p = decodeURIComponent(url.pathname);
  if (p === '/remote' || p.startsWith('/remote/')) return handleRemote(req, res, p, url);
  if (p === '/stage' || p.startsWith('/stage/')) return handleStage(req, res, p, url);
  if (p.startsWith('/team/')) return handleTeam(req, res, p, url);
  if (p === '/' || p === '/overlay' || p === '/full') {
    const mode = p === '/full' ? 'full' : 'overlay';
    res.writeHead(302, { Location: `/src/renderer/stream.html?mode=${mode}${url.search ? '&' + url.search.slice(1) : ''}` });
    return res.end();
  }
  if (p === '/events') {
    req.socket.setNoDelay(true);
    req.socket.setTimeout(0);
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'Access-Control-Allow-Origin': '*' });
    res.write('retry: 1000\n\n');
    // The overlay reloads itself when Sanctum has been updated, so vMix always runs the new version's page.
    res.write(`event: hello\ndata: ${JSON.stringify({ v: VERSION })}\n\n`);
    if (payload) res.write(`data: ${JSON.stringify(payload)}\n\n`);
    res.team = url.searchParams.get('team') === '1';
    clients.add(res);
    notify();
    req.on('close', () => {
      clients.delete(res);
      notify();
    });
    return;
  }
  if (p.startsWith('/data/')) {
    const rel = p.slice(6);
    if (!/^(media|slides)\//.test(rel)) {
      res.writeHead(403);
      return res.end();
    }
    const full = inside(dataRoot, rel);
    if (!full) {
      res.writeHead(403);
      return res.end();
    }
    return sendFile(req, res, full, true);
  }
  if (PUBLIC.some((pre) => p.startsWith(pre))) {
    const full = inside(APP_ROOT, p.slice(1));
    if (!full) {
      res.writeHead(403);
      return res.end();
    }
    return sendFile(req, res, full, false);
  }
  res.writeHead(404);
  res.end('not found');
}

function start(wantPort) {
  stop(false);
  lastError = '';
  return new Promise((resolve) => {
    const s = http.createServer(handle);
    s.keepAliveTimeout = 30000;
    s.on('error', (e) => {
      lastError = e.code === 'EADDRINUSE' ? `Port ${wantPort} is already in use — pick another port` : e.message;
      server = null;
      notify();
      resolve(status());
    });
    s.listen(wantPort, '0.0.0.0', () => {
      server = s;
      port = wantPort;
      notify();
      resolve(status());
    });
  });
}

function stop(tell = true) {
  if (server) {
    for (const c of [...clients, ...remotes, ...stages]) c.end();
    clients.clear();
    remotes.clear();
    stages.clear();
    server.close();
    server = null;
  }
  if (tell) notify();
  return status();
}

function broadcast(next) {
  payload = next;
  if (clients.size) {
    const msg = `data: ${JSON.stringify(next)}\n\n`;
    for (const c of clients) c.write(msg);
  }
  if (remotes.size || stages.size) {
    const msg = `event: live\ndata: ${JSON.stringify(next)}\n\n`;
    for (const c of [...remotes, ...stages]) c.write(msg);
  }
}
/** The console's summary for phones: playlist, the live item's slides, toggles, names. */
function remoteState(info) {
  remoteInfo = info;
  if (!remotes.size) return;
  const msg = `event: remote\ndata: ${JSON.stringify(info)}\n\n`;
  for (const c of remotes) c.write(msg);
}
/** The PIN changed or the remote was switched off: phones must sign in again. */
function dropRemotes() {
  for (const c of remotes) c.end();
  remotes.clear();
  notify();
}
/** The console's summary for the stage display: the words now and next, the booth's message. */
function stageState(info) {
  stageInfo = info;
  if (!stages.size) return;
  const msg = `event: stage\ndata: ${JSON.stringify(info)}\n\n`;
  for (const c of stages) c.write(msg);
}
/** The stage display was switched off: its screens say so. */
function dropStages() {
  for (const c of stages) c.end();
  stages.clear();
  notify();
}
function sendTime(info) {
  if (!clients.size) return;
  const msg = `event: time\ndata: ${JSON.stringify(info)}\n\n`;
  for (const c of clients) c.write(msg);
}
// Keeps the connection alive through routers and proxies that drop idle connections.
// The overlay listens for this one, and connects again if it stops coming (a laptop that slept, Wi-Fi that dropped).
setInterval(() => {
  for (const c of clients) c.write('event: ping\ndata: 1\n\n');
  for (const c of [...remotes, ...stages]) c.write(': ping\n\n');
}, 15000).unref();

module.exports = { init, start, stop, status, broadcast, sendTime, remoteState, dropRemotes, stageState, dropStages };
