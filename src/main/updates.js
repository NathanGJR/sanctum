// Updates from GitHub Releases (github.com/NathanGJR/sanctum), downloaded and installed inside Sanctum.
// Nothing installs or restarts on its own during a service: the operator says when to download, and the new
// version goes in when Sanctum closes (or straight away with "Restart and install now").
// - Windows: electron-updater downloads the installer and runs it quietly.
// - Mac: Sanctum downloads the .dmg itself and checks it against the checksum GitHub publishes. When Sanctum
//   closes, a small script copies the new app over the old one, and opens it again after "Restart now".
//   A copy that cannot replace itself (run from the disk image, from a folder it may not write to, or moved by
//   macOS's App Translocation) opens the downloaded installer instead, to drag into Applications.
const { app, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const REPO = 'NathanGJR/sanctum';
const PAGE = `https://github.com/${REPO}/releases/latest`;
const SMOKE = !!process.env.SANCTUM_SMOKE;
const API = SMOKE && process.env.SANCTUM_UPDATE_URL ? process.env.SANCTUM_UPDATE_URL : `https://api.github.com/repos/${REPO}/releases/latest`;
const TEST_BUNDLE = SMOKE ? process.env.SANCTUM_UPDATE_TEST_BUNDLE || null : null; // the smoke test's stand-in Sanctum.app
const UA = () => `Sanctum/${state.current}`;

let send = () => {};
let updater = null; // electron-updater, on an installed Windows copy
const state = { status: 'idle', current: require('../../package.json').version, latest: null, notes: '', progress: 0, error: '', canInstall: false, manual: false, page: PAGE };
const emit = () => send({ ...state });
const set = (patch) => (Object.assign(state, patch), emit());

/** 1.10.0 > 1.9.2; anything after a dash (1.2.0-beta) counts as older than the plain number. */
function newer(a, b) {
  const p = (v) => String(v || '').replace(/^v/, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const [x, y] = [p(a), p(b)];
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

// ---------------------------------------------------------------- Mac
const mac = { asset: null, file: null, started: false };
/** The Sanctum.app this copy runs from (on an installed Mac copy). */
function macBundle() {
  if (TEST_BUNDLE) return TEST_BUNDLE;
  if (process.platform !== 'darwin' || !app.isPackaged) return null;
  return path.resolve(app.getPath('exe'), '../../..'); // …/Sanctum.app/Contents/MacOS/Sanctum
}
/** Can this copy be replaced where it is? */
function macReplaceable(bundle) {
  if (!bundle || /\/AppTranslocation\//.test(bundle) || bundle.startsWith('/Volumes/')) return false;
  try {
    fs.accessSync(path.dirname(bundle), fs.constants.W_OK);
    fs.accessSync(bundle, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}
const MAC_SCRIPT = `#!/bin/bash
# Sanctum's Mac updater: waits for Sanctum to close, copies the new version over the old one, and opens it
# again when asked. If anything goes wrong the old version stays, and the downloaded installer opens.
PID="$1"; DMG="$2"; TARGET="$3"; REOPEN="$4"; LOG="$5"
exec >>"$LOG" 2>&1
echo "== $(date): $DMG -> $TARGET"
for i in $(seq 1 240); do kill -0 "$PID" 2>/dev/null || break; sleep 0.25; done
MNT="$(mktemp -d "\${TMPDIR:-/tmp}/sanctum-update.XXXXXX")" || exit 1
OK=1
# (Sanctum has already checked the download against GitHub's checksum, so no second check here.)
if hdiutil attach -nobrowse -readonly -noautoopen -noverify -mountpoint "$MNT" "$DMG" || diskutil image attach --mountOptions nobrowse --readOnly --mountPoint "$MNT" "$DMG"; then
  SRC="$(find "$MNT" -maxdepth 1 -name '*.app' -type d | head -n 1)"
  DIR="$(dirname "$TARGET")"
  NEW="$DIR/.sanctum-update-new.app"
  OLD="$DIR/.sanctum-update-old.app"
  rm -rf "$NEW" "$OLD"
  if [ -n "$SRC" ] && ditto "$SRC" "$NEW"; then
    if mv "$TARGET" "$OLD"; then
      if mv "$NEW" "$TARGET"; then
        OK=0
        # the old version goes; if macOS will not let it be deleted, it goes to the Trash
        rm -rf "$OLD" 2>/dev/null || mv "$OLD" "$HOME/.Trash/Sanctum (old version) $(date +%Y%m%d-%H%M%S).app"
      else
        mv "$OLD" "$TARGET"
      fi
    fi
  fi
  rm -rf "$NEW"
  hdiutil detach "$MNT" -quiet || hdiutil detach "$MNT" -force -quiet || diskutil unmount force "$MNT"
fi
rmdir "$MNT" 2>/dev/null
if [ $OK -eq 0 ]; then
  xattr -dr com.apple.quarantine "$TARGET" 2>/dev/null
  rm -f "$DMG"
  echo "installed"
else
  echo "could not install; the old version stays"
  [ -z "$SANCTUM_UPDATE_NO_OPEN" ] && open "$DMG"
fi
[ "$REOPEN" = "1" ] && open "$TARGET"
exit $OK
`;
/** Is this file the release's .dmg, whole and unchanged? */
async function macVerified(file, a) {
  try {
    if (!a.digest || (a.size && fs.statSync(file).size !== a.size)) return false;
    const hash = crypto.createHash('sha256');
    for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
    return a.digest === 'sha256:' + hash.digest('hex');
  } catch {
    return false;
  }
}
/** Download the .dmg, checking its size and GitHub's sha256 as it comes in. */
function macDownload() {
  const a = mac.asset;
  const dir = path.join(app.getPath('temp'), 'sanctum-update');
  const file = path.join(dir, a.name);
  set({ status: 'downloading', progress: 0, error: '' });
  (async () => {
    const ctl = new AbortController();
    let stall = null;
    const alive = () => (clearTimeout(stall), (stall = setTimeout(() => ctl.abort(new Error('ETIMEDOUT')), 60000))); // no data for a minute
    try {
      fs.mkdirSync(dir, { recursive: true });
      if (await macVerified(file, a)) {
        // downloaded before, and Sanctum closed without installing it
        mac.file = file;
        return set({ status: 'ready', progress: 100 });
      }
      alive();
      const res = await fetch(a.url, { headers: { 'User-Agent': UA(), Accept: 'application/octet-stream' }, signal: ctl.signal });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const total = +res.headers.get('content-length') || a.size || 0;
      const hash = crypto.createHash('sha256');
      const out = fs.createWriteStream(file + '.part');
      let got = 0;
      let pct = -1;
      for await (const chunk of res.body) {
        alive();
        hash.update(chunk);
        got += chunk.length;
        if (!out.write(chunk)) await new Promise((r) => out.once('drain', r));
        const p = total ? Math.min(99, Math.floor((got * 100) / total)) : 0;
        if (p !== pct) set({ progress: (pct = p) });
      }
      await new Promise((resolve, reject) => out.end((e) => (e ? reject(e) : resolve())));
      if ((a.digest && a.digest !== 'sha256:' + hash.digest('hex')) || (a.size && got !== a.size)) throw Object.assign(new Error('damaged'), { damaged: true });
      fs.renameSync(file + '.part', file);
      mac.file = file;
      set({ status: 'ready', progress: 100 });
    } catch (e) {
      fs.rmSync(file + '.part', { force: true });
      set({ status: 'error', error: e.damaged ? 'The download was damaged. Try again.' : friendly(e.cause || e) });
    } finally {
      clearTimeout(stall);
    }
  })();
  return { ...state };
}
/** Start the script that swaps the app in once Sanctum has closed. pid: what it waits for (the smoke test's own). */
function macInstall(reopen, pid = process.pid) {
  if (mac.started || !mac.file) return null;
  mac.started = true;
  const bundle = macBundle();
  if (!macReplaceable(bundle)) {
    shell.openPath(mac.file); // Finder opens the installer: drag Sanctum into Applications
    return 'opened';
  }
  const script = path.join(path.dirname(mac.file), 'install.sh');
  fs.writeFileSync(script, MAC_SCRIPT, { mode: 0o755 });
  spawn('/bin/bash', [script, String(pid), mac.file, bundle, reopen ? '1' : '0', path.join(path.dirname(mac.file), 'install.log')], { detached: true, stdio: 'ignore' }).unref();
  return 'installing';
}

// ---------------------------------------------------------------- both
function init(onState) {
  send = onState;
  if (process.platform === 'darwin' && (app.isPackaged || TEST_BUNDLE)) {
    state.canInstall = true;
    state.manual = !macReplaceable(macBundle());
    // A downloaded update goes in when Sanctum closes.
    app.on('will-quit', () => state.status === 'ready' && !state.manual && macInstall(false));
    return;
  }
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
    const res = await fetch(API, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': UA() }, signal: AbortSignal.timeout(15000) });
    if (res.status === 404) {
      set({ status: 'none', latest: state.current }); // nothing released yet
      return { ...state };
    }
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const rel = await res.json();
    const latest = String(rel.tag_name || rel.name || '').replace(/^v/, '');
    const notes = String(rel.body || '').slice(0, 4000);
    const dmg = (rel.assets || []).find((x) => /-mac\.dmg$/i.test(x.name || ''));
    mac.asset = dmg ? { name: dmg.name, url: dmg.browser_download_url, size: +dmg.size || 0, digest: String(dmg.digest || '') } : null;
    if (!latest || !newer(latest, state.current)) set({ status: 'none', latest: latest || state.current, notes });
    else set({ status: 'available', latest, notes, page: rel.html_url || PAGE });
    if (state.status === 'available' && updater) await updater.checkForUpdates().catch(() => {}); // let it read latest.yml
  } catch (e) {
    set({ status: quiet ? 'idle' : 'error', error: friendly(e) });
  }
  return { ...state };
}

/** Fetch the new version in the background (a copy that cannot install opens the download page). */
async function download() {
  if (process.platform === 'darwin' || TEST_BUNDLE) {
    if (state.canInstall && mac.asset) return macDownload();
  } else if (updater) {
    set({ status: 'downloading', progress: 0 });
    updater.downloadUpdate().catch((e) => set({ status: 'error', error: friendly(e) }));
    return { ...state };
  }
  shell.openExternal(state.page || PAGE);
  return { ...state, opened: true };
}

/** After a download: close, install, and open the new version. A Mac copy that cannot replace itself opens the
 *  installer instead and stays open. test: { pid, reopen } runs the Mac script for the smoke test, which
 *  stays open. */
function installNow(test = null) {
  if (state.status !== 'ready') return null;
  if (updater) return setImmediate(() => updater.quitAndInstall(true, true)), 'installing';
  if (!mac.file) return null;
  if (state.manual) return shell.openPath(mac.file), 'opened';
  const t = SMOKE && test;
  const how = t ? macInstall(!!t.reopen, t.pid) : macInstall(true);
  if (how === 'installing' && !t) setImmediate(() => app.quit());
  return how;
}

const openPage = () => shell.openExternal(state.page || PAGE);

module.exports = { init, check, download, installNow, openPage, getState: () => ({ ...state }), newer, PAGE };
