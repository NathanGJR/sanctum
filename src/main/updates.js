// Updates from GitHub Releases (github.com/NathanGJR/sanctum).
// Nothing ever restarts or installs on its own during a service:
// - Windows: when the operator says so, the new version downloads in the background and installs when
//   Sanctum is closed (or straight away with "Restart now").
// - Mac (and any copy that is not installed): the app says a new version exists and opens its download
//   page; the Mac installer is not code-signed, so macOS will not let an app replace itself.
const { app, shell } = require('electron');

const REPO = 'NathanGJR/sanctum';
const PAGE = `https://github.com/${REPO}/releases/latest`;
const API = process.env.SANCTUM_SMOKE && process.env.SANCTUM_UPDATE_URL ? process.env.SANCTUM_UPDATE_URL : `https://api.github.com/repos/${REPO}/releases/latest`;

let send = () => {};
let updater = null; // electron-updater, on an installed Windows copy only
const state = { status: 'idle', current: require('../../package.json').version, latest: null, notes: '', progress: 0, error: '', canInstall: false, page: PAGE };
const emit = () => send({ ...state });
const set = (patch) => (Object.assign(state, patch), emit());

/** 1.10.0 > 1.9.2; anything after a dash (1.2.0-beta) counts as older than the plain number. */
function newer(a, b) {
  const p = (v) => String(v || '').replace(/^v/, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const [x, y] = [p(a), p(b)];
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

function init(onState) {
  send = onState;
  if (process.platform !== 'win32' || !app.isPackaged) return;
  try {
    ({ autoUpdater: updater } = require('electron-updater'));
  } catch {
    return;
  }
  updater.autoDownload = false; // only when the operator asks
  updater.autoInstallOnAppQuit = true; // a downloaded update goes in when Sanctum closes
  updater.on('download-progress', (p) => set({ status: 'downloading', progress: Math.round(p.percent || 0) }));
  updater.on('update-downloaded', () => set({ status: 'ready', progress: 100 }));
  updater.on('error', (e) => set({ status: 'error', error: friendly(e) }));
  state.canInstall = true;
}

const friendly = (e) => (/ENOTFOUND|ETIMEDOUT|ECONNREFUSED|ENETUNREACH|EAI_AGAIN|fetch failed|net::/i.test(String(e && (e.code || e.message || e))) ? 'No internet connection.' : 'The update server did not answer as expected.');

/** Ask GitHub for the newest release. quiet: an automatic check (a failure is not worth mentioning). */
async function check(quiet = false) {
  if (state.status === 'downloading' || state.status === 'ready') return { ...state };
  set({ status: 'checking', error: '' });
  try {
    const res = await fetch(API, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': `Sanctum/${state.current}` }, signal: AbortSignal.timeout(15000) });
    if (res.status === 404) {
      set({ status: 'none', latest: state.current }); // nothing released yet
      return { ...state };
    }
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const rel = await res.json();
    const latest = String(rel.tag_name || rel.name || '').replace(/^v/, '');
    const notes = String(rel.body || '').slice(0, 4000);
    if (!latest || !newer(latest, state.current)) set({ status: 'none', latest: latest || state.current, notes });
    else set({ status: 'available', latest, notes, page: rel.html_url || PAGE });
    if (state.status === 'available' && updater) await updater.checkForUpdates().catch(() => {}); // let it read latest.yml
  } catch (e) {
    set({ status: quiet ? 'idle' : 'error', error: friendly(e) });
  }
  return { ...state };
}

/** Windows: fetch the new version in the background. Elsewhere: open the download page. */
async function download() {
  if (!updater) {
    shell.openExternal(state.page || PAGE);
    return { ...state, opened: true };
  }
  set({ status: 'downloading', progress: 0 });
  updater.downloadUpdate().catch((e) => set({ status: 'error', error: friendly(e) }));
  return { ...state };
}

/** Windows, after a download: close, install quietly, and open the new version. */
function installNow() {
  if (updater && state.status === 'ready') setImmediate(() => updater.quitAndInstall(true, true));
}

const openPage = () => shell.openExternal(state.page || PAGE);

module.exports = { init, check, download, installNow, openPage, getState: () => ({ ...state }), newer, PAGE };
