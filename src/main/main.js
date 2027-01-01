// Sanctum — main process
const { app, BrowserWindow, ipcMain, dialog, screen, protocol, net, Menu, shell, session, systemPreferences, nativeTheme } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { pathToFileURL } = require('url');
const { spawn } = require('child_process');
const { Readable } = require('stream');
const store = require('./store');
const bible = require('./bible');
const team = require('./team');
const slides = require('./slides');
const pptx = require('./pptx');
const stream = require('./stream');
const hub = require('./hub');
const vmix = require('./vmix');
const updates = require('./updates');
const StreamLayout = require('../shared/streamlayout');

// The output must keep playing videos and moving backgrounds even when another window covers it
// (one-screen rehearsals, or the operator window on top of a windowed output).
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-media-suspend');

protocol.registerSchemesAsPrivileged([
  { scheme: 'sanctum', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, bypassCSP: true, corsEnabled: true } },
]);

const AV_TYPES = { '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.mkv': 'video/x-matroska', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.ogg': 'audio/ogg' };
async function avResponse(req, file, type) {
  let st;
  try {
    st = await fs.promises.stat(file);
  } catch {
    return new Response('not found', { status: 404 });
  }
  if (!st.isFile()) return new Response('not found', { status: 404 });
  const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*' };
  let start = 0;
  let end = st.size - 1;
  let status = 200;
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || '');
  if (m && (m[1] || m[2])) {
    if (m[1]) {
      start = +m[1];
      if (m[2]) end = Math.min(+m[2], st.size - 1);
    } else start = Math.max(0, st.size - +m[2]);
    if (start > end || start >= st.size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${st.size}` } });
    status = 206;
    headers['Content-Range'] = `bytes ${start}-${end}/${st.size}`;
  }
  headers['Content-Length'] = String(end - start + 1);
  if (req.method === 'HEAD' || st.size === 0) return new Response(null, { status, headers });
  return new Response(Readable.toWeb(fs.createReadStream(file, { start, end })), { status, headers });
}
let operatorWin = null;
let outputWin = null;
let liveState = { kind: 'clear' };
let strap = null; // the name caption on the stream: { name, role } or null
let announce = null; // a quick announcement on the projector: { id, text, place } or null. Never given to stream.js.

const RENDERER = path.join(__dirname, '..', 'renderer');

function createOperator() {
  operatorWin = new BrowserWindow({
    width: 1500,
    height: 920,
    minWidth: 760,
    minHeight: 480,
    title: 'Sanctum',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0e1015' : '#eceef2',
    show: !process.env.SANCTUM_SMOKE,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  operatorWin.loadFile(path.join(RENDERER, 'operator.html'));
  operatorWin.on('resize', fitOperator);
  operatorWin.webContents.on('did-finish-load', fitOperator);
  operatorWin.on('closed', () => {
    operatorWin = null;
    if (outputWin) outputWin.close();
    app.quit();
  });
}

// The console is laid out for its first window size, about 1480 x 880. It scales with the window (Settings > General >
// Size): a smaller window shows all of it, smaller, and a bigger one shows it bigger. Page zoom
// keeps clicks, drags and menus exactly where they look.
const UI_BASE = { w: 1480, h: 880 };
function fitOperator() {
  if (!operatorWin || operatorWin.isDestroyed()) return;
  const [w, h] = operatorWin.getContentSize();
  const z = store.getSettings().uiScale === 'fixed' ? 1 : Math.max(0.5, Math.min(1.35, w / UI_BASE.w, h / UI_BASE.h));
  const r = Math.round(z * 100) / 100;
  if (Math.abs(operatorWin.webContents.getZoomFactor() - r) > 0.004) operatorWin.webContents.setZoomFactor(r);
}

function pickDisplay(displayId) {
  const displays = screen.getAllDisplays();
  if (displayId) {
    const d = displays.find((x) => String(x.id) === String(displayId));
    if (d) return d;
  }
  const primary = screen.getPrimaryDisplay();
  return displays.find((d) => d.id !== primary.id) || primary;
}

function openOutput(displayId) {
  const display = pickDisplay(displayId);
  const isSeparate = display.id !== screen.getPrimaryDisplay().id;
  if (outputWin) {
    outputWin.setFullScreen(false);
    outputWin.setAspectRatio(isSeparate ? 0 : 16 / 9);
    outputWin.setBounds(isSeparate ? display.bounds : { x: display.bounds.x + 40, y: display.bounds.y + 40, width: 960, height: 540 });
    if (isSeparate) outputWin.setFullScreen(true);
    outputWin.show();
    return;
  }
  const b = display.bounds;
  outputWin = new BrowserWindow({
    x: b.x,
    y: b.y,
    width: isSeparate ? b.width : 960,
    height: isSeparate ? b.height : 540,
    frame: !isSeparate,
    fullscreen: isSeparate,
    backgroundColor: '#000000',
    title: 'Sanctum Output',
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  outputWin.loadFile(path.join(RENDERER, 'output.html'));
  // In a window (one screen only), the projector picture keeps its 16:9 shape however the window is sized.
  if (!isSeparate) outputWin.setAspectRatio(16 / 9);
  outputWin.once('ready-to-show', () => {
    if (process.env.SANCTUM_SMOKE) {
      outputWin.setFocusable(false);
      outputWin.showInactive();
    } else outputWin.show();
  });
  outputWin.webContents.on('did-finish-load', () => {
    sendFit();
    sendOutput();
    sendAnnounce();
  });
  outputWin.on('closed', () => {
    outputWin = null;
    operatorWin?.webContents.send('output:status', false);
  });
  operatorWin?.webContents.send('output:status', true);
}

/** Quick announcements ("please move your car") go to the projector window and nowhere else: people watching online never see them. */
function sendAnnounce() {
  outputWin?.webContents.send('announce:update', announce);
}
/** How the picture fits the projector's screen goes to the projector window only. What is live, and the stream, are not sent again. */
function sendFit() {
  outputWin?.webContents.send('fit:update', store.getSettings().screenFit || null);
}
function sendOutput() {
  const settings = store.getSettings();
  const cfg = { ...StreamLayout.DEFAULTS, ...(settings.stream || {}) };
  // A name caption goes to the projector, the stream, or both (Settings > Names).
  if (outputWin) outputWin.webContents.send('live:update', { state: liveState, settings, strap: cfg.strapOn !== 'stream' ? strap : null });
  // The stream overlay gets the same picture at the same moment.
  stream.broadcast({ state: liveState, strap: cfg.strapOn !== 'projector' ? strap : null, settings: { bgColor: settings.bgColor, transitionMs: settings.transitionMs, transition: settings.transition, stream: settings.stream } });
  // Side by side: vMix moves the camera into the free half (optional).
  const side = cfg.enabled && cfg.vmixMove && StreamLayout.decide(liveState, cfg) === 'side';
  if (side || vmix.isMoved()) vmix.move(cfg, side, cfg.side === 'left' ? 'left' : 'right', StreamLayout.sideFraction(cfg));
}
// One small web server does every job: the stream overlay, the phone remote and the stage display.
const serverWanted = (s) => !!(s.stream?.enabled || s.remote?.enabled || s.stage?.enabled);
function applyStreamSettings(prev) {
  const s = store.getSettings();
  const port = +(s.stream || {}).port || 7780;
  const st = stream.status();
  if (serverWanted(s) && (!st.running || st.port !== port || !prev)) return stream.start(port);
  if (!serverWanted(s) && st.running) return stream.stop();
  return st;
}
const newPin = () => String(Math.floor(1000 + Math.random() * 9000));

// Speech model for "say a verse" (Vosk, English, ~40 MB, runs offline once downloaded).
const VOICE_MODEL = 'vosk-model-small-en-us-0.15.tar.gz';
const VOICE_URL = 'https://ccoreilly.github.io/vosk-browser/models/' + VOICE_MODEL;
const voicePath = () => path.join(store.dirs.root, 'voice', VOICE_MODEL);
async function downloadVoice(onProgress) {
  const dest = voicePath();
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const res = await fetch(VOICE_URL);
  if (!res.ok) throw new Error('Download failed: HTTP ' + res.status);
  const total = Number(res.headers.get('content-length')) || 0;
  const out = fs.createWriteStream(dest + '.part');
  const reader = res.body.getReader();
  let got = 0;
  let last = -1;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!out.write(Buffer.from(value))) await new Promise((r) => out.once('drain', r));
    got += value.length;
    const pct = total ? Math.floor((got / total) * 100) : -1;
    if (pct !== last) onProgress((last = pct));
  }
  await new Promise((r, j) => out.end((e) => (e ? j(e) : r())));
  fs.renameSync(dest + '.part', dest);
  return true;
}

// Menu items send a command to the console. The function keys follow Holyrics:
// F5 start, Shift+F5 start from the first paragraph, F8 wallpaper, Shift+F8 end and show the wallpaper,
// F9 hide/show the words, F10 black screen.
const cmd = (name) => () => operatorWin?.webContents.send('cmd', name);
function buildMenu() {
  const isMac = process.platform === 'darwin';
  const item = (label, name, accelerator) => ({ label, click: cmd(name), ...(accelerator ? { accelerator } : {}) });
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    {
      label: 'File',
      submenu: [
        item('New Song', 'newSong', 'CmdOrCtrl+N'),
        item('Find a Song Online…', 'findSongOnline', 'CmdOrCtrl+Shift+S'),
        item('Quick Slide…', 'newText', 'CmdOrCtrl+Shift+N'),
        item('New Slides…', 'newSlides', 'CmdOrCtrl+Alt+N'),
        { type: 'separator' },
        item('Import Songs (Holyrics, Text, OpenLyrics)…', 'importSongs'),
        item('Import Photos && Videos…', 'importMedia', 'CmdOrCtrl+I'),
        item('Import Presentation…', 'importPres'),
        { type: 'separator' },
        item('Save a Full Backup…', 'backup:full'),
        item('Restore a Backup…', 'backup:restore'),
        ...(isMac ? [] : [{ type: 'separator' }, item('Settings…', 'settings', 'CmdOrCtrl+,')]),
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        item('Undo', 'undo', 'CmdOrCtrl+Z'),
        item('Redo', 'redo', isMac ? 'CmdOrCtrl+Shift+Z' : 'CmdOrCtrl+Y'),
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
        { type: 'separator' },
        item('Find Song', 'find', 'CmdOrCtrl+F'),
        item('Search Everything…', 'palette', 'CmdOrCtrl+K'),
        ...(isMac ? [{ type: 'separator' }, item('Settings…', 'settings', 'CmdOrCtrl+,')] : []),
      ],
    },
    {
      label: 'Presentation',
      submenu: [
        item('Start', 'start', 'F5'),
        item('Start from First Paragraph', 'startFirst', 'Shift+F5'),
        { type: 'separator' },
        item('Show Wallpaper', 'wallpaper', 'F8'),
        item('End and Show Wallpaper', 'endWallpaper', 'Shift+F8'),
        item('Hide / Show Text', 'hideText', 'F9'),
        item('Black Screen', 'black', 'F10'),
        { type: 'separator' },
        item('Next Slide   (→  Space)', 'next'),
        item('Previous Slide   (←)', 'prev'),
        item('Back to Previous Item   (`)', 'back'),
        item('End Presentation   (Esc)', 'end'),
        { type: 'separator' },
        item('Projector On / Off', 'output', 'CmdOrCtrl+Shift+O'),
        { type: 'separator' },
        item('Stream: Automatic', 'stream:auto', 'CmdOrCtrl+Alt+1'),
        item('Stream: Full Screen', 'stream:full', 'CmdOrCtrl+Alt+2'),
        item('Stream: Hide', 'stream:off', 'CmdOrCtrl+Alt+3'),
        item('Live Stream Settings…', 'settings:stream'),
        { type: 'separator' },
        item('Quick Announcement…', 'announce', 'CmdOrCtrl+Shift+A'),
        item('Message to the Stage…', 'stageMsg', 'CmdOrCtrl+Shift+M'),
      ],
    },
    {
      label: 'Bible',
      submenu: [
        item('Open Bible', 'mode:bible', 'CmdOrCtrl+2'),
        item('Go to a Verse…', 'gotoVerse', 'CmdOrCtrl+G'),
        item('Change Version   (B)', 'cycleVersion'),
        item('Search in Book…', 'findBible', 'CmdOrCtrl+Shift+F'),
        item('Listen for Verses', 'listen', 'CmdOrCtrl+L'),
        { type: 'separator' },
        item('Bible Translations…', 'settings:bible'),
      ],
    },
    {
      label: 'View',
      submenu: [
        item('Songs', 'mode:songs', 'CmdOrCtrl+1'),
        item('Bible', 'mode:bible'),
        item('Media', 'mode:media', 'CmdOrCtrl+3'),
        item('Slides', 'mode:pres', 'CmdOrCtrl+4'),
        item('Main Computer', 'mode:main', 'CmdOrCtrl+5'),
        { type: 'separator' },
        item('Edit Themes…', 'themes', 'CmdOrCtrl+T'),
        { type: 'separator' },
        item('Light / Dark Look', 'look:toggle', 'CmdOrCtrl+Shift+L'),
        { type: 'separator' },
        { role: 'togglefullscreen' },
        { role: 'toggleDevTools' },
      ],
    },
    {
      label: 'Help',
      submenu: [item('Keyboard Shortcuts', 'shortcuts', 'F1')],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
  store.init(app.getPath('userData'));
  bible.init(store.dirs.bibles);
  setLook(store.getSettings().look);

  // Serve imported media/slides: sanctum://file/<relative path inside data dir>
  protocol.handle('sanctum', (req) => {
    const url = new URL(req.url);
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
    const full = path.normalize(path.join(store.dirs.root, rel));
    if (!full.startsWith(store.dirs.root)) return new Response('forbidden', { status: 403 });
    // Videos and sound are served a piece at a time, so the player can jump about in them: the seek bar, Restart,
    // and a looping video going back to its start all need it (a file: fetch ignores the Range header).
    const type = AV_TYPES[path.extname(full).toLowerCase()];
    if (type) return avResponse(req, full, type);
    return net.fetch(pathToFileURL(full).toString(), { headers: req.headers }).then((r) => {
      // The speech engine loads its model from a worker, which needs this header.
      const headers = new Headers(r.headers);
      headers.set('Access-Control-Allow-Origin', '*');
      return new Response(r.body, { status: r.status, headers });
    });
  });

  // The microphone is only used by "Listen for verses".
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(perm === 'media' || perm === 'clipboard-sanitized-write'));
  session.defaultSession.setPermissionCheckHandler((_wc, perm) => perm === 'media' || perm === 'clipboard-sanitized-write');

  // the hub's sign-in stays beside the library, never in it, so a backup never takes it to another computer
  hub.init({ sessionFile: path.join(app.getPath('userData'), 'hub-session.json'), downloads: path.join(store.dirs.root, 'hub') });
  stream.init({
    root: store.dirs.root,
    status: (st) => operatorWin?.webContents.send('stream:status', st),
    remote: {
      pin: () => {
        const r = store.getSettings().remote || {};
        return r.enabled && r.pin ? String(r.pin) : null;
      },
      onCmd: (msg) => operatorWin?.webContents.send('remote:cmd', msg),
      onAsk: (msg) => askConsole(msg),
    },
    stage: { enabled: () => !!store.getSettings().stage?.enabled },
  });
  if (!store.getSettings().remote?.pin) store.saveSettings({ ...store.getSettings(), remote: { enabled: false, ...(store.getSettings().remote || {}), pin: newPin() } });
  vmix.init({ status: (st) => operatorWin?.webContents.send('vmix:status', st) });
  team.init({ root: store.dirs.root, event: (e) => operatorWin?.webContents.send('team:event', e), status: (st) => operatorWin?.webContents.send('team:status', st) });
  applyStreamSettings(null);

  buildMenu();
  createOperator();

  // New versions from GitHub: looked for a little after start and every six hours, never installed by themselves.
  updates.init((st) => operatorWin?.webContents.send('update:state', st));
  const autoCheck = () => store.getSettings().updateCheck !== false && (!process.env.SANCTUM_SMOKE || process.env.SANCTUM_UPDATE_URL) && updates.check(true);
  setTimeout(autoCheck, process.env.SANCTUM_SMOKE ? 3000 : 12000);
  setInterval(autoCheck, 6 * 3600 * 1000);

  screen.on('display-added', () => operatorWin?.webContents.send('screens:changed'));
  screen.on('display-removed', () => operatorWin?.webContents.send('screens:changed'));
});

app.on('window-all-closed', () => app.quit());

// ---------- IPC ----------
// Song words from free lyrics libraries (src/main/lyrics.js): by the song's name, its artist, or a line of its words.
// Only what was typed in the search box is sent.
let lyricsSearch = null;
ipcMain.handle('lyrics:search', async (_e, q) => {
  lyricsSearch ||= require('./lyrics').makeSearch({ fetch: (u, o) => net.fetch(u, o), userAgent: `Sanctum/${app.getVersion()} (church presentation app)` });
  return lyricsSearch(q);
});
ipcMain.handle('lib:get', () => store.getLibrary());
ipcMain.handle('lib:save', (_e, lib) => store.saveLibrary(lib));
ipcMain.handle('settings:get', () => store.getSettings());
ipcMain.handle('settings:save', async (_e, s) => {
  const before = store.getSettings();
  store.saveSettings(s);
  const after = store.getSettings();
  if (serverWanted(before) !== serverWanted(after) || +before.stream?.port !== +after.stream?.port) await applyStreamSettings(before);
  // A new PIN, or the remote switched off: phones that were signed in must sign in again.
  if (before.remote?.pin !== after.remote?.pin || (before.remote?.enabled && !after.remote?.enabled)) stream.dropRemotes();
  if (before.stage?.enabled && !after.stage?.enabled) stream.dropStages();
  sendOutput();
  if (before.uiScale !== after.uiScale) fitOperator();
  return true;
});
ipcMain.on('remote:state', (_e, info) => stream.remoteState(info));
ipcMain.on('stage:state', (_e, info) => stream.stageState(info));
// The church's hub (src/main/hub.js): errors go back as plain sentences.
const hubCall = (fn) => async (_e, ...a) => {
  try {
    return await fn(...a);
  } catch (e) {
    throw new Error(e.hub ? e.message : 'The hub: ' + e.message);
  }
};
ipcMain.handle('hub:status', () => hub.status());
ipcMain.handle('hub:signIn', hubCall((page, email, password) => hub.signIn(page, email, password)));
ipcMain.handle('hub:signOut', hubCall(() => hub.signOut()));
ipcMain.handle('hub:list', hubCall(() => hub.list()));
ipcMain.handle('hub:download', hubCall((item) => hub.download(item)));
ipcMain.handle('hub:forget', (_e, p) => hub.forget(p));
ipcMain.handle('hub:remove', hubCall((item) => hub.remove(item)));
ipcMain.handle('hub:done', hubCall((item, on) => hub.done(item, on)));
ipcMain.handle(
  'hub:saveAs',
  hubCall(async (item, testDir) => {
    let dest = process.env.SANCTUM_SMOKE && testDir && path.join(testDir, hub.fileName(item));
    if (!dest) {
      const r = await dialog.showSaveDialog(operatorWin, { title: 'Save the file from the hub', defaultPath: path.join(app.getPath('downloads'), hub.fileName(item)), buttonLabel: 'Save' });
      if (r.canceled || !r.filePath) return null;
      dest = r.filePath;
    }
    return hub.saveTo(item, dest);
  })
);
ipcMain.handle('hub:open', () => {
  const p = hub.status().page;
  if (/^https?:\/\//.test(p)) shell.openExternal(p);
});
// The phone asks (a search, a chapter of the Bible, the song list) and the console answers within 5 seconds.
const asks = new Map();
let askSeq = 0;
function askConsole(msg) {
  return new Promise((resolve) => {
    if (!operatorWin) return resolve(null);
    const id = ++askSeq;
    const timer = setTimeout(() => (asks.delete(id), resolve(null)), 5000);
    asks.set(id, (v) => (clearTimeout(timer), asks.delete(id), resolve(v)));
    operatorWin.webContents.send('remote:ask', { id, msg });
  });
}
ipcMain.on('remote:answer', (_e, id, value) => asks.get(id)?.(value ?? null));
ipcMain.handle('remote:newPin', () => newPin());
// A second computer: this Sanctum helps the main one (src/main/team.js)
ipcMain.handle('team:connect', (_e, c) => team.connect(c));
ipcMain.handle('team:disconnect', () => team.disconnect());
ipcMain.handle('team:status', () => team.status());
ipcMain.handle('team:cmd', (_e, msg) => team.command(msg));
ipcMain.handle('team:ask', (_e, msg) => team.ask(msg));
ipcMain.handle('team:sendPres', (_e, pres, mediaById, opts) => team.sendPres(pres, mediaById, opts));
ipcMain.handle('team:sendMedia', (_e, m, opts) => team.sendMedia(m, opts));
ipcMain.handle('team:person', (_e, p) => team.addPerson(p));
ipcMain.handle('team:find', (_e, port) => team.find(port));
// Removing Sanctum from this computer. Windows has a real uninstaller (build/installer.nsh), which asks about
// the library itself. A Mac has none, so the app, and the library if asked, go to the Trash, where they can be
// put back from. Only an installed copy can do this. (testBundle: the smoke test's stand-in for a Mac app.)
function uninstallPlan(removeLibrary, testBundle) {
  const exe = app.getPath('exe');
  if (process.platform === 'win32') {
    const run = path.join(path.dirname(exe), 'Uninstall Sanctum.exe');
    return app.isPackaged && fs.existsSync(run) ? { how: 'uninstaller', run } : null;
  }
  if (process.platform !== 'darwin') return null;
  const test = !!(process.env.SANCTUM_SMOKE && testBundle);
  const bundle = test ? testBundle : path.resolve(exe, '..', '..', '..');
  if (!(app.isPackaged || test) || !bundle.endsWith('.app')) return null;
  return { how: 'trash', trash: removeLibrary ? [bundle, app.getPath('userData')] : [bundle] };
}
ipcMain.handle('app:uninstallInfo', (_e, testBundle) => {
  const plan = uninstallPlan(false, testBundle);
  return { can: !!plan, how: plan ? plan.how : null };
});
ipcMain.handle('app:uninstall', async (_e, { removeLibrary = false, dryRun = false, testBundle } = {}) => {
  const plan = uninstallPlan(!!removeLibrary, testBundle);
  if (!plan) return { error: 'Only an installed copy of Sanctum can remove itself.' };
  if (dryRun) return { ok: true, ...plan };
  if (plan.how === 'uninstaller') {
    spawn(plan.run, [], { detached: true, stdio: 'ignore' }).unref();
    setTimeout(() => app.quit(), 400);
    return { ok: true, ...plan };
  }
  // Mac: let go of open files, then the app first. If macOS won't allow that, nothing else is touched.
  if (outputWin) outputWin.close();
  stream.stop();
  await session.defaultSession.flushStorageData();
  store.freeze();
  try {
    await shell.trashItem(plan.trash[0]);
  } catch (e) {
    store.freeze(false);
    return { error: `Sanctum could not move itself to the Trash (${e.message || e}). Drag it from Applications to the Trash instead.` };
  }
  for (const p of plan.trash.slice(1)) {
    try {
      await shell.trashItem(p);
    } catch (e) {
      dialog.showMessageBoxSync({ type: 'warning', message: 'Sanctum is in the Trash, but its library could not be moved there.', detail: `To delete the library yourself, drag this folder to the Trash:\n${p}\n\n(${e.message || e})` });
    }
  }
  setTimeout(() => app.exit(0), 200);
  return { ok: true, ...plan };
});

ipcMain.handle('update:get', () => updates.getState());
ipcMain.handle('update:check', () => updates.check(false));
ipcMain.handle('update:download', () => updates.download());
ipcMain.handle('update:install', () => updates.installNow());
ipcMain.handle('update:page', () => updates.openPage());
ipcMain.handle('remote:qr', (_e, text) => require('qrcode').toString(String(text), { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } }));
ipcMain.handle('strap:set', (_e, next) => {
  strap = next && next.name ? { name: String(next.name), role: String(next.role || '') } : null;
  sendOutput();
  return true;
});
ipcMain.handle('fit:set', (_e, screenFit) => {
  store.saveSettings({ ...store.getSettings(), screenFit });
  sendFit();
});
ipcMain.handle('announce:set', (_e, a) => {
  announce = a && a.text ? { id: String(a.id || ''), text: String(a.text).slice(0, 200), place: String(a.place || 'top') } : null;
  sendAnnounce();
  return true;
});
ipcMain.handle('stream:status', () => stream.status());
ipcMain.handle('vmix:test', () => {
  const cfg = { ...StreamLayout.DEFAULTS, ...(store.getSettings().stream || {}) };
  return vmix.test(cfg, cfg.side === 'left' ? 'left' : 'right', StreamLayout.sideFraction(cfg));
});

ipcMain.handle('voice:status', () => ({ installed: fs.existsSync(voicePath()), url: 'sanctum://data/voice/' + VOICE_MODEL }));
ipcMain.handle('voice:download', (e) => downloadVoice((pct) => e.sender.send('voice:progress', pct)));
ipcMain.handle('voice:askMic', async () => {
  if (process.platform !== 'darwin' || process.env.SANCTUM_SMOKE) return true;
  if (systemPreferences.getMediaAccessStatus('microphone') === 'granted') return true;
  return systemPreferences.askForMediaAccess('microphone');
});

ipcMain.handle('live:set', (_e, state) => {
  liveState = state;
  sendOutput();
  return true;
});
ipcMain.handle('video:control', (_e, cmd) => {
  outputWin?.webContents.send('video:control', cmd);
});
ipcMain.on('video:time', (_e, info) => {
  operatorWin?.webContents.send('video:time', info);
  stream.sendTime(info);
});

ipcMain.handle('screens:list', () => {
  const primary = screen.getPrimaryDisplay().id;
  const all = screen.getAllDisplays();
  return all.map((d, i) => {
    const name = d.label || 'Display ' + (i + 1);
    const size = `${d.size.width}×${d.size.height}`;
    // Short name in the picker; the size only when two screens share a name.
    const twin = all.some((o) => o !== d && o.label === d.label);
    return {
      id: String(d.id),
      label: twin || !d.label ? `${name} · ${size}` : name,
      detail: `${name}, ${size}${d.id === primary ? ' (main screen)' : ''}`,
      primary: d.id === primary,
    };
  });
});
ipcMain.handle('output:open', (_e, displayId) => openOutput(displayId));
ipcMain.handle('output:close', () => outputWin?.close());
ipcMain.handle('output:isOpen', () => !!outputWin);

// Media
ipcMain.handle('media:import', async () => {
  const r = await dialog.showOpenDialog(operatorWin, {
    title: 'Import photos & videos',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Images & Videos', extensions: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'mp4', 'mov', 'm4v', 'webm', 'mkv'] },
    ],
  });
  if (r.canceled) return [];
  return Promise.all(r.filePaths.map((p) => store.importMedia(p)));
});
ipcMain.handle('media:importPaths', (_e, paths) => Promise.all(paths.map((p) => store.importMedia(p))));
ipcMain.handle('media:saveThumb', (_e, id, dataUrl) => store.saveThumb(id, dataUrl));
ipcMain.handle('media:delete', (_e, rel) => store.deleteFile(rel));

// Presentations (PowerPoint / Keynote / PDF / images)
ipcMain.handle('pres:pick', async () => {
  const r = await dialog.showOpenDialog(operatorWin, {
    title: 'Import presentation',
    properties: ['openFile'],
    filters: [{ name: 'Presentations', extensions: ['pptx', 'ppsx', 'potx', 'ppt', 'pps', 'key', 'odp', 'pdf'] }],
  });
  if (r.canceled) return null;
  return r.filePaths[0];
});
ipcMain.handle('pres:toPdf', async (_e, filePath) => slides.toPdf(filePath, store.dirs.tmp));
ipcMain.handle('pres:readFile', (_e, p) => fs.readFileSync(p));
ipcMain.handle('pres:saveSlides', (_e, { name, images }) => store.saveSlides(name, images));
ipcMain.handle('pres:deleteDir', (_e, rel) => store.deleteFile(rel));
ipcMain.handle('pres:converters', () => slides.availableConverters());
ipcMain.handle('pres:pptx', (_e, file) => pptx.extract(file, store.dirs.slides));

// Bible
ipcMain.handle('bible:catalog', () => bible.catalog());
ipcMain.handle('bible:installed', () => bible.installed());
ipcMain.handle('bible:download', (e, abbr) => bible.download(abbr, (pct) => e.sender.send('bible:progress', { abbr, pct })));
ipcMain.handle('bible:get', (_e, abbr) => bible.get(abbr));
ipcMain.handle('bible:remove', (_e, abbr) => bible.remove(abbr));
ipcMain.handle('bible:import', async () => {
  const r = await dialog.showOpenDialog(operatorWin, {
    title: 'Import Bibles (Zefania XML, OSIS XML or JSON) — pick one or several',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Bible files', extensions: ['xml', 'json', 'osis'] }],
  });
  if (r.canceled || !r.filePaths.length) return null;
  const imported = [];
  const failed = [];
  for (const file of r.filePaths) {
    try {
      imported.push(bible.importFile(file));
    } catch (e) {
      failed.push({ file: path.basename(file), error: e.message });
    }
    await new Promise((res) => setImmediate(res)); // let the windows breathe between big files
  }
  return { imported, failed };
});

// Songs import/export
ipcMain.handle('songs:importText', async () => {
  const r = await dialog.showOpenDialog(operatorWin, {
    title: 'Import song lyrics (.txt)',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Text', extensions: ['txt'] }],
  });
  if (r.canceled) return [];
  return r.filePaths.map((p) => ({ title: path.basename(p, path.extname(p)), lyrics: fs.readFileSync(p, 'utf8') }));
});
// Songs from Holyrics, read through its API Server (Holyrics → File → Settings → API Server).
async function holyricsCall(conn, action, body = {}) {
  const host = String(conn.host || '').trim() || '127.0.0.1';
  const port = +conn.port;
  if (!port) throw new Error('Type the port shown in Holyrics → File → Settings → API Server');
  const url = `http://${host.replace(/^https?:\/\//, '').replace(/\/.*$/, '')}:${port}/api/${action}?token=${encodeURIComponent(String(conn.token || '').trim())}`;
  let res;
  try {
    res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  } catch (e) {
    throw new Error(`Holyrics did not answer at ${host}:${port}. Is Holyrics open with the API Server switched on?`);
  }
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Holyrics answered, but not with song data (HTTP ${res.status}). Check the port.`);
  }
  if (json.status !== 'ok') throw new Error(/token/i.test(json.error || '') ? 'Holyrics did not accept the token. Copy it again from the API Server settings, and allow it to read songs.' : 'Holyrics: ' + (json.error || 'error'));
  return json.data;
}
ipcMain.handle('holyrics:songs', async (_e, conn) => {
  const list = (await holyricsCall(conn, 'GetSongs')) || [];
  // Older Holyrics versions list songs without their words; fetch those one by one.
  const missing = list.filter((s) => s && s.id != null && !Array.isArray(s.slides));
  for (let i = 0; i < missing.length; i += 8) {
    await Promise.all(
      missing.slice(i, i + 8).map(async (s) => {
        try {
          const full = await holyricsCall(conn, 'GetLyrics', { id: s.id });
          if (full) Object.assign(s, full);
        } catch {}
      })
    );
  }
  return list;
});
// Holyrics keeps its songs in a locked file, so they are read through Holyrics itself. Sanctum finds it: first on
// this computer, then on the church network (every address on this computer's networks, on Holyrics' usual ports).
const HOLYRICS_PORTS = [8091, 8090, 8092, 8093, 8094, 8095, 8080];
function holyricsInstalled() {
  const places =
    process.platform === 'win32'
      ? ['C:\\Holyrics', path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Holyrics'), path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Holyrics'), path.join(process.env.LOCALAPPDATA || '', 'Holyrics')]
      : process.platform === 'darwin'
        ? ['/Applications/Holyrics.app', path.join(app.getPath('home'), 'Applications', 'Holyrics.app'), path.join(app.getPath('home'), 'Holyrics')]
        : [path.join(app.getPath('home'), 'Holyrics')];
  return places.find((p) => p && fs.existsSync(p)) || '';
}
async function holyricsAt(host, port, ms) {
  try {
    const res = await fetch(`http://${host}:${port}/api/GetVersion?token=`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(ms) });
    const json = await res.json();
    return json && typeof json.status === 'string' ? { host, port } : null; // Holyrics answers {status, …} even to a wrong token
  } catch {
    return null;
  }
}
async function firstFound(list, test, width = 64) {
  let found = null;
  for (let i = 0; i < list.length && !found; i += width) {
    const got = await Promise.all(list.slice(i, i + width).map(test));
    found = got.find(Boolean) || null;
  }
  return found;
}
ipcMain.handle('holyrics:find', async (_e, saved = {}) => {
  const ports = [...new Set([+saved.port, ...HOLYRICS_PORTS].filter((p) => p > 0 && p < 65536))];
  const installed = holyricsInstalled();
  const local = await firstFound(ports, (p) => holyricsAt('127.0.0.1', p, 1500));
  if (local) return { found: { host: 'localhost', port: local.port, where: 'this computer' }, installed };
  const lastHost = String(saved.host || '').trim();
  if (lastHost && !/^(localhost|127\.)/i.test(lastHost)) {
    const again = await firstFound(ports, (p) => holyricsAt(lastHost, p, 1500));
    if (again) return { found: { ...again, where: lastHost }, installed };
  }
  const own = Object.values(os.networkInterfaces())
    .flat()
    .filter((a) => a && a.family === 'IPv4' && !a.internal)
    .map((a) => a.address);
  const hosts = [...new Set(own.map((a) => a.split('.').slice(0, 3).join('.')))].flatMap((net) => Array.from({ length: 254 }, (_, i) => `${net}.${i + 1}`)).filter((h) => !own.includes(h));
  if (saved.quick) return { found: null, installed };
  for (const port of ports.slice(0, 3)) {
    const hit = await firstFound(hosts, (h) => holyricsAt(h, port, 900), 96);
    if (hit) return { found: { ...hit, where: hit.host }, installed };
  }
  return { found: null, installed };
});
// The Bible versions Holyrics has (their names only: Holyrics does not hand out the text).
ipcMain.handle('holyrics:bibles', async (_e, conn) => {
  let list;
  try {
    list = await holyricsCall(conn, 'GetBibleVersionsV2');
  } catch {
    list = await holyricsCall(conn, 'GetBibleVersions');
  }
  return (Array.isArray(list) ? list : []).map((b) => ({ key: String(b.key || ''), version: String(b.version || b.key || ''), title: String(b.title || ''), language: String(b.language?.name || b.language?.iso || '') }));
});
ipcMain.handle('songs:pickFiles', async () => {
  const r = await dialog.showOpenDialog(operatorWin, {
    title: 'Import songs',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Songs (text, OpenLyrics)', extensions: ['txt', 'xml'] }],
  });
  if (r.canceled) return [];
  return r.filePaths.map(readSongFile);
});
function readSongFile(p) {
  const buf = fs.readFileSync(p);
  let text;
  if (buf[0] === 0xff && buf[1] === 0xfe) text = buf.slice(2).toString('utf16le');
  else if (buf[0] === 0xfe && buf[1] === 0xff) text = Buffer.from(buf.slice(2)).swap16().toString('utf16le');
  else text = buf.toString('utf8').replace(/^\uFEFF/, '');
  return { name: path.basename(p, path.extname(p)), ext: path.extname(p).toLowerCase(), text };
}
ipcMain.handle('songs:readPaths', (_e, paths) => paths.map(readSongFile));
ipcMain.handle('backup:export', async () => {
  const r = await dialog.showSaveDialog(operatorWin, { defaultPath: 'sanctum-library.json' });
  if (r.canceled) return false;
  fs.writeFileSync(r.filePath, JSON.stringify(store.getLibrary(), null, 2));
  return true;
});
ipcMain.handle('data:reveal', () => shell.openPath(store.dirs.root));

// Light or dark console. The window's colour scheme follows this (title bar, scroll bars, and the CSS).
function setLook(look) {
  nativeTheme.themeSource = ['light', 'dark', 'system'].includes(look) ? look : 'dark';
}
ipcMain.handle('look:set', (_e, look) => setLook(look));

// Moving to another computer: a folder with everything (songs, playlists, themes, photos, videos, slides,
// Bibles, the voice model and settings). Restoring it on the other computer brings the same Sanctum back.
const BACKUP_MARK = 'sanctum-backup.json';
const stamp = () => new Date().toISOString().slice(0, 16).replace('T', ' ').replace(':', '.');
ipcMain.handle('backup:full', async (_e, testDir) => {
  let parent = process.env.SANCTUM_SMOKE && testDir;
  if (!parent) {
    const r = await dialog.showOpenDialog(operatorWin, { title: 'Where should the backup go? (a USB stick or shared drive works well)', properties: ['openDirectory', 'createDirectory'], buttonLabel: 'Save the backup here' });
    if (r.canceled) return null;
    parent = r.filePaths[0];
  }
  let dest = path.join(parent, `Sanctum backup ${stamp().slice(0, 10)}`);
  for (let i = 2; fs.existsSync(dest); i++) dest = path.join(parent, `Sanctum backup ${stamp().slice(0, 10)} (${i})`);
  await fs.promises.cp(store.dirs.root, dest, { recursive: true, filter: (src) => !src.startsWith(store.dirs.tmp) });
  fs.writeFileSync(path.join(dest, BACKUP_MARK), JSON.stringify({ app: 'Sanctum', version: app.getVersion(), made: new Date().toISOString(), from: process.platform }, null, 2));
  return dest;
});
ipcMain.handle('backup:restore', async (_e, testDir) => {
  let src = process.env.SANCTUM_SMOKE && testDir;
  if (!src) {
    const r = await dialog.showOpenDialog(operatorWin, { title: 'Choose a Sanctum backup folder', properties: ['openDirectory'], buttonLabel: 'Restore this backup' });
    if (r.canceled) return null;
    src = r.filePaths[0];
  }
  if (!fs.existsSync(path.join(src, 'library.json'))) return { error: 'That folder is not a Sanctum backup. Choose the folder named “Sanctum backup …”.' };
  if (path.resolve(src) === path.resolve(store.dirs.root)) return { error: 'That is the library Sanctum is using right now.' };
  // Let go of open files, then keep what was here beside it (nothing is deleted) and copy the backup in.
  if (outputWin) outputWin.close();
  stream.stop();
  store.freeze();
  const root = store.dirs.root;
  const kept = `${root} before restore ${stamp()}`;
  try {
    fs.renameSync(root, kept);
  } catch (e) {
    store.freeze(false);
    return { error: 'Sanctum could not set the current library aside (' + e.code + '). Close any program showing Sanctum’s files and try again.' };
  }
  await fs.promises.cp(src, root, { recursive: true, filter: (f) => path.basename(f) !== BACKUP_MARK });
  if (!process.env.SANCTUM_SMOKE) setTimeout(() => (app.relaunch(), app.exit(0)), 300);
  return { ok: true, kept };
});
