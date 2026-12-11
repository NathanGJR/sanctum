// End-to-end smoke test: `npm run smoke` (uses a throwaway data folder).
// Launches the real app, drives the operator window, checks behaviour and saves screenshots to test/out.
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

const OUT = path.join(__dirname, 'out');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'sanctum-smoke-'));
app.setPath('userData', TMP);
process.env.SANCTUM_SMOKE = '1'; // windows open without stealing keyboard focus

// "Say a verse": feed synthesized speech in as the microphone (macOS has the `say` command).
const VOICE_WAV = path.join(TMP, 'say.wav');
const CAN_SPEAK = process.platform === 'darwin';
if (CAN_SPEAK) {
  require('child_process').execFileSync('say', ['-o', VOICE_WAV, '--file-format=WAVE', '--data-format=LEI16@16000', '-r', '150', 'Romans chapter eight, verse twenty eight.']);
  app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
  app.commandLine.appendSwitch('use-fake-device-for-media-stream');
  app.commandLine.appendSwitch('use-file-for-fake-audio-capture', VOICE_WAV);
  app.commandLine.appendSwitch('disable-features', 'AudioServiceSandbox'); // lets the fake microphone read the file
}
const CACHE = path.join(__dirname, '.cache');
const { makePptx, fakeHolyrics, fakeVmix, OPENLYRICS } = require('./fixtures');

// A stand-in for GitHub's "latest release" answer, so the update notice is checked without the internet. On a
// Mac it also offers a small .dmg holding a stand-in Sanctum.app, to check the download and the swap.
const UPDATE_PORT = 7796;
const UPD = { dmg: null, size: 0, digest: '', corrupt: false, target: null };
if (process.platform === 'darwin') {
  const fakeApp = (dir, ver) => {
    fs.mkdirSync(path.join(dir, 'Contents/Resources'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'Contents/Resources/version.txt'), ver);
  };
  fakeApp(path.join(TMP, 'upd-src/Sanctum.app'), '9.9.0');
  UPD.dmg = path.join(TMP, 'Sanctum-9.9.0-mac.dmg');
  require('child_process').execFileSync('hdiutil', ['create', '-quiet', '-srcfolder', path.join(TMP, 'upd-src'), '-volname', 'Sanctum 9.9.0', '-format', 'UDZO', '-ov', UPD.dmg]);
  const bytes = fs.readFileSync(UPD.dmg);
  UPD.size = bytes.length;
  UPD.digest = 'sha256:' + require('crypto').createHash('sha256').update(bytes).digest('hex');
  UPD.target = path.join(TMP, 'Applications/Sanctum.app'); // the copy that gets updated
  fakeApp(UPD.target, '1.0.1');
  process.env.SANCTUM_UPDATE_TEST_BUNDLE = UPD.target;
  process.env.SANCTUM_UPDATE_NO_OPEN = '1'; // a failed swap would open the installer in Finder
}
require('http')
  .createServer((req, res) => {
    if (UPD.dmg && req.url.endsWith('.dmg')) {
      const bytes = fs.readFileSync(UPD.dmg);
      if (UPD.corrupt) bytes[bytes.length >> 1] ^= 0xff;
      res.setHeader('Content-Length', bytes.length);
      return res.end(bytes);
    }
    res.setHeader('Content-Type', 'application/json');
    const assets = UPD.dmg ? [{ name: 'Sanctum-9.9.0-mac.dmg', browser_download_url: `http://127.0.0.1:${UPDATE_PORT}/Sanctum-9.9.0-mac.dmg`, size: UPD.size, digest: UPD.digest }] : [];
    res.end(JSON.stringify({ tag_name: 'v9.9.0', html_url: 'https://github.com/NathanGJR/sanctum/releases/tag/v9.9.0', body: '- Faster lyrics\n- A test release', assets }));
  })
  .listen(UPDATE_PORT, '127.0.0.1');
process.env.SANCTUM_UPDATE_URL = `http://127.0.0.1:${UPDATE_PORT}/latest`;

// A stand-in for LRCLIB (Find a song online), with a made-up song: verse, chorus, verse, chorus, bridge, chorus.
const LYRICS_PORT = 7797;
const TEST_SONG = [
  'Morning light upon the hills\nEvery valley hears Your name\nEvery heart that You have filled\nSings Your mercy, sings Your fame',
  'Hallelujah, You are near\nHallelujah, cast out fear\nYou are faithful, You are here\nHallelujah',
  'When the evening shadows fall\nStill Your promise holds me fast\nYou have answered when I call\nYou will keep me to the last',
  'Hallelujah, You are near\nHallelujah, cast out fear\nYou are faithful, You are here\nHallelujah',
  'Nothing can separate\nNothing can take Your place\nNothing can separate\nMe from Your love and grace\nLifted by mercy\nHeld by grace',
  'Hallelujah, You are near\nHallelujah, cast out fear\nYou are faithful, You are here\nHallelujah',
].join('\n\n');
require('http')
  .createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    const q = new URL(req.url, 'http://x').searchParams.get('q') || '';
    res.end(JSON.stringify(/morning/i.test(q) ? [{ id: 1, trackName: 'Morning Light (Test Song)', artistName: 'Sanctum Test Choir', albumName: 'Tests', duration: 201, instrumental: false, plainLyrics: TEST_SONG }, { id: 2, trackName: 'Morning Light (Instrumental)', artistName: 'Sanctum Test Choir', instrumental: true, plainLyrics: null }] : []));
  })
  .listen(LYRICS_PORT, '127.0.0.1');
process.env.SANCTUM_LYRICS_URL = `http://127.0.0.1:${LYRICS_PORT}`;

require('../src/main/main.js');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok });
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`);
}
async function shot(win, name) {
  const img = await win.webContents.capturePage();
  fs.writeFileSync(path.join(OUT, name + '.png'), img.toPNG());
  console.log('📸', name);
}
const watchConsole = (win, label) =>
  win.webContents.on('console-message', (e) => {
    const { level, message } = e;
    if (level === 'error' || level === 3) errors.push(`[${label}] ${message}`);
  });

// A "photo" drawn on a canvas, and a short moving video recorded with MediaRecorder (no ffmpeg needed).
function drawPhoto() {
  const c = document.createElement('canvas');
  c.width = 1600;
  c.height = 900;
  const x = c.getContext('2d');
  const sky = x.createLinearGradient(0, 0, 0, 900);
  [[0, '#16213e'], [0.45, '#5b3f74'], [0.72, '#e07a5f'], [1, '#f6bd60']].forEach(([o, col]) => sky.addColorStop(o, col));
  x.fillStyle = sky;
  x.fillRect(0, 0, 1600, 900);
  const sun = x.createRadialGradient(800, 560, 0, 800, 560, 280);
  sun.addColorStop(0, 'rgba(255,246,216,1)');
  sun.addColorStop(0.35, 'rgba(255,210,122,.9)');
  sun.addColorStop(1, 'rgba(255,200,120,0)');
  x.fillStyle = sun;
  x.fillRect(0, 0, 1600, 900);
  const hills = (col, pts) => {
    x.fillStyle = col;
    x.beginPath();
    x.moveTo(0, 900);
    pts.forEach(([a, b]) => x.lineTo(a, b));
    x.lineTo(1600, 900);
    x.fill();
  };
  hills('#2a2140', [[0, 600], [200, 470], [380, 610], [580, 420], [800, 640], [1020, 480], [1220, 620], [1400, 500], [1600, 580]]);
  hills('#151024', [[0, 740], [260, 640], [480, 760], [700, 660], [950, 790], [1200, 680], [1420, 770], [1600, 700]]);
  return c.toDataURL('image/jpeg', 0.9).split(',')[1];
}
async function recordVideo() {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 360;
  const x = c.getContext('2d');
  const rec = new MediaRecorder(c.captureStream(30), { mimeType: 'video/webm;codecs=vp8' });
  const chunks = [];
  rec.ondataavailable = (e) => chunks.push(e.data);
  rec.start(250);
  const t0 = performance.now();
  await new Promise((done) => {
    const timer = setInterval(() => {
      const t = (performance.now() - t0) / 1000;
      const g = x.createLinearGradient(0, 0, 640, 360);
      g.addColorStop(0, `hsl(${190 + t * 30}, 70%, 28%)`);
      g.addColorStop(1, `hsl(${250 + t * 30}, 65%, 16%)`);
      x.fillStyle = g;
      x.fillRect(0, 0, 640, 360);
      for (let i = 0; i < 14; i++) {
        x.beginPath();
        x.fillStyle = 'rgba(255,255,255,.12)';
        x.arc((i * 60 + t * 50) % 700, 180 + Math.sin(t * 1.5 + i) * 120, 24 + (i % 4) * 8, 0, 7);
        x.fill();
      }
      if (t > 3) {
        clearInterval(timer);
        done();
      }
    }, 33);
  });
  await new Promise((r) => {
    rec.onstop = r;
    rec.stop();
  });
  const bytes = new Uint8Array(await new Blob(chunks, { type: 'video/webm' }).arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
async function makeTestMedia(photo, video) {
  const w = new BrowserWindow({ show: false, webPreferences: { backgroundThrottling: false } });
  await w.loadURL('about:blank');
  fs.writeFileSync(photo, Buffer.from(await w.webContents.executeJavaScript(`(${drawPhoto})()`), 'base64'));
  fs.writeFileSync(video, Buffer.from(await w.webContents.executeJavaScript(`(${recordVideo})()`), 'base64'));
  w.destroy();
}

app.whenReady().then(async () => {
  await wait(2500);
  const [op] = BrowserWindow.getAllWindows();
  op.setFocusable(false);
  op.showInactive();
  op.setSize(1440, 900);
  watchConsole(op, 'operator');
  const js = (code) => op.webContents.executeJavaScript(code);
  const key = async (keyCode, modifiers = []) => {
    op.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers });
    op.webContents.sendInputEvent({ type: 'char', keyCode, modifiers });
    op.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers });
    await wait(450);
  };
  // Real keystrokes into a box (setting .value would miss a handler that swallows keys)
  const typeInto = async (sel, text) => {
    await js(`$(${JSON.stringify(sel)}).focus()`);
    for (const ch of text) {
      op.webContents.sendInputEvent({ type: 'keyDown', keyCode: ch });
      op.webContents.sendInputEvent({ type: 'char', keyCode: ch });
      op.webContents.sendInputEvent({ type: 'keyUp', keyCode: ch });
      await wait(40);
    }
    await wait(250);
    return js(`$(${JSON.stringify(sel)}).value`);
  };
  // Go to a verse: the pop-up, with real keys ("jn 3 16"), then Enter shows it
  const typeKeys = async (text) => {
    for (const ch of text) {
      op.webContents.sendInputEvent({ type: 'keyDown', keyCode: ch });
      op.webContents.sendInputEvent({ type: 'char', keyCode: ch });
      op.webContents.sendInputEvent({ type: 'keyUp', keyCode: ch });
      await wait(40);
    }
    await wait(200);
  };
  const gotoVerse = async (text) => {
    await js(`openVersePop()`);
    await wait(200);
    await typeKeys(text);
    await key('Return');
  };
  const cmd = async (name, ms = 700) => {
    await js(`runCommand(${JSON.stringify(name)})`);
    await wait(ms);
  };
  const liveFooter = () => js(`S.live ? S.live.slides[S.live.index].content.footer : null`);
  // A real mouse click (or double-click) in the middle of the element.
  const mouse = async (sel, clicks = 1) => {
    const z = op.webContents.getZoomFactor(); // the console scales with its window
    const c = await js(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); el.scrollIntoView({ block: "center" }); const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
    const r = { x: Math.round(c.x * z), y: Math.round(c.y * z) };
    op.webContents.sendInputEvent({ type: 'mouseMove', ...r });
    for (let n = 1; n <= clicks; n++) {
      op.webContents.sendInputEvent({ type: 'mouseDown', ...r, button: 'left', clickCount: n });
      op.webContents.sendInputEvent({ type: 'mouseUp', ...r, button: 'left', clickCount: n });
      await wait(60);
    }
    await wait(450);
  };
  try {
    await shot(op, '01-first-run');
    check('themes created on first run', (await js(`S.lib.themes.length`)) >= 5);

    console.log('Downloading KJV + WEB…');
    await js(`api.bible.download('kjv')`);
    await js(`api.bible.download('web')`);
    await js(`reloadInstalled().then(() => setTranslation('kjv'))`);
    await wait(500);

    await js(`api.output.open($('#displaySel').value)`);
    await wait(1800);
    const output = BrowserWindow.getAllWindows().find((w) => w !== op);
    watchConsole(output, 'output');
    const outJs = (code) => output.webContents.executeJavaScript(code);

    // ---- Bible tab: type a reference Holyrics-style, Enter projects, → goes on verse by verse
    await cmd('mode:bible');
    await shot(op, '02-bible-tab');
    await key('j'); // a letter in the Bible tab opens the Go to a verse pop-up
    check('a letter opens the Go to a verse pop-up', (await js(`[!!$('#versePopBack'), $('#vpIn').value].join()`)) === 'true,j');
    await typeKeys('n 3 16');
    await key('Return');
    await wait(1200);
    let f = await liveFooter();
    check('typing "jn 3 16" + Enter projects John 3:16', f === 'John 3:16 (KJV)', f);
    check('…and the pop-up closes', (await js(`!$('#versePopBack')`)) === true);
    // "lu" is Luke; "3" is a whole chapter number for Luke (24 chapters), so it asks for the verse straight away
    await js(`openVersePop()`);
    await typeKeys('lu');
    let vp = await js(`[VP.stage, bookName(VP.book)].join()`);
    check('"lu" picks Luke and asks for the chapter', vp === 'chapter,Luke', vp);
    await typeKeys('3');
    vp = await js(`[VP.stage, VP.chap].join()`);
    check('"3" picks chapter 3 and asks for the verse', vp === 'verse,3', vp);
    // Escape closes it and nothing changes: the screen and the Bible tab stay as they were
    const vpBefore = await js(`[S.live ? S.live.slides[S.live.index].content.footer : '', BV.book, BV.chapter].join('|')`);
    await typeKeys('5');
    await key('Escape');
    const vpAfter = await js(`[S.live ? S.live.slides[S.live.index].content.footer : '', BV.book, BV.chapter].join('|')`);
    check('Escape closes the pop-up and changes nothing', vpBefore === vpAfter && (await js(`!$('#versePopBack')`)) === true, `${vpBefore} → ${vpAfter}`);
    // Real keys, with no pause before Enter: only the typed verse goes up
    await gotoVerse('rom 8 28');
    await wait(900);
    f = await liveFooter();
    check('Enter straight after typing shows that verse', f === 'Romans 8:28 (KJV)', f);
    f = await js(`bibleHistory().slice(0, 2).map(histRef).join(' / ')`);
    check('the passages shown are in the history, newest first', f === 'Romans 8:28 / John 3:16', f);
    f = await liveFooter();
    check('…and Escape in the box leaves the screen alone', f === 'Romans 8:28 (KJV)', f);
    await js(`navBibleTo('jn 3 16'); projectVerse(16)`);
    await wait(900);
    await key('Right');
    await wait(700);
    f = await liveFooter();
    check('→ goes to the next verse', f === 'John 3:17 (KJV)', f);
    await key('Space');
    f = await liveFooter();
    check('Space goes on to 3:18', f === 'John 3:18 (KJV)', f);
    await key('Left');
    f = await liveFooter();
    check('← goes back a verse', f === 'John 3:17 (KJV)', f);
    check('Bible tab highlights the live verse', (await js(`$('#bVerses .vrow.live')?.dataset.v`)) === '17');
    await shot(op, '03-bible-live');
    await shot(output, '04-output-scripture');

    // end of chapter → next chapter
    await js(`goLive(S.live.item, S.live.slides.length - 1)`);
    await wait(600);
    await key('Right');
    await wait(500);
    f = await liveFooter();
    check('→ after the last verse opens the next chapter', f === 'John 4:1 (KJV)', f);
    check('Bible tab follows into chapter 4', (await js(`BV.chapter`)) === 4);
    await key('Left');
    await wait(500);
    f = await liveFooter();
    check('← from 4:1 goes back to the end of chapter 3', f === 'John 3:36 (KJV)', f);

    // a click on a verse only previews it; a double-click or Enter shows it
    await mouse('#bVerses .vrow[data-v="5"]');
    f = await liveFooter();
    check('one click on a verse only previews it (the projector stays put)', f === 'John 3:36 (KJV)', f);
    f = await js(`$('#cueLabel').textContent + ' | ' + $('#cuePreview').textContent`);
    check('the Preview strip shows the clicked verse', f.startsWith('John 3:5 | ') && /born of water/i.test(f), f);
    await shot(op, '04b-verse-preview');
    await mouse('#bVerses .vrow[data-v="5"]', 2);
    f = await liveFooter();
    check('double-clicking a verse shows it', f === 'John 3:5 (KJV)', f);
    await mouse('#bVerses .vrow[data-v="7"]');
    await key('Down');
    f = await liveFooter();
    check('↓ moves the preview, not the projector', f === 'John 3:5 (KJV)' && (await js(`$('#cueLabel').textContent`)) === 'John 3:8', f);
    await key('Return');
    await wait(300);
    f = await liveFooter();
    check('Enter shows the previewed verse', f === 'John 3:8 (KJV)', f);
    check('the Preview marks it as on screen', await js(`$('#cue').classList.contains('on-screen')`));

    // B cycles version, same verse
    await key('b');
    await wait(900);
    f = await liveFooter();
    check('B switches version, same verse', f === 'John 3:8 (WEB)', f);
    await key('b');
    await wait(700);

    // select range + add to playlist
    await js(`$('#bVerses .vrow[data-v="16"]').click()`);
    await wait(700);
    await js(`$('#bVerses .vrow[data-v="18"]').dispatchEvent(new MouseEvent('click', {shiftKey:true, bubbles:true}))`);
    await wait(400);
    await js(`addBibleSelection()`);
    await wait(500);
    f = await js(`activeService().items.at(-1).ref`);
    check('Shift-click range adds "John 3:16-18" to the playlist', f === 'John 3:16-18', f);

    // ---- Songs tab + function keys
    await cmd('mode:songs');
    await js(`$('#songList li').click()`);
    await wait(900);
    await shot(op, '05-songs-tab');
    await cmd('start', 1200);
    f = await js(`S.live.slides[S.live.index].label`);
    check('F5 starts the song on its title slide', f === 'Title', f);
    await cmd('startFirst', 1200);
    f = await js(`S.live.index`);
    check('Shift+F5 starts on the first lyric', f === 1, String(f));
    await key('Right');
    f = await js(`S.live.index`);
    check('→ moves to the next slide', f === 2, String(f));
    await mouse('#songCards .card:nth-child(4)');
    f = await js(`[S.live.index, S.cue.index].join(' ')`);
    check('clicking a lyric card while live only previews it', f === '2 3', f);
    await mouse('#songCards .card:nth-child(4)', 2);
    f = await js(`S.live.index`);
    check('double-clicking a lyric card shows it', f === 3, String(f));
    await js(`goLive(S.live.item, 2)`);
    await wait(400);
    await shot(output, '06-output-lyrics');
    await cmd('hideText');
    check('F9 hides the words', (await js(`S.clearText`)) === true && (await outJs(`document.querySelector('.stage-content .layer').children.length === 0 || getComputedStyle(document.querySelector('.stage-content .layer').lastElementChild).opacity === '0' || document.querySelector('.stage-content .layer').lastElementChild.classList.contains('hidden')`)) !== null);
    await cmd('hideText');
    await cmd('black');
    check('F10 blacks the screen', (await outJs(`!document.querySelector('.layer-black').classList.contains('hidden')`)) === true);
    await cmd('black');
    await cmd('wallpaper');
    check('F8 shows the wallpaper', (await outJs(`!document.querySelector('.layer-wall').classList.contains('hidden')`)) === true);
    await cmd('wallpaper');
    await wait(300); // let the F8 wallpaper toggle settle before the next key
    await key('`');
    await wait(500);
    f = await js(`S.live.item.type`);
    check('` goes back to the scripture', f === 'bible', f);
    await key('`');
    await wait(500);
    await key('Escape');
    check('Esc ends the presentation', (await js(`S.live`)) === null);

    // ---- Theme editing changes the output
    await js(`goLive(S.view.songs.item, 1)`);
    await wait(900);
    await js(`openThemeEditor(defaultTheme('song'))`);
    await wait(900);
    await js(`$$('[data-place]').find(b => b.dataset.place === 'lower').click(); const c=$('#teColor'); c.value='#ffe08a'; c.dispatchEvent(new Event('input'))`);
    await wait(1400);
    await shot(op, '07-theme-editor');
    f = await outJs(`(() => { const t = document.querySelector('.stage-content .text-box'); const cs = getComputedStyle(t); return cs.justifyContent + ' ' + cs.color; })()`);
    check('theme placement + colour reach the output', /flex-end rgb\(255, 224, 138\)/.test(f), f);
    await shot(output, '08-output-lower-third');
    await js(`$('#modalRoot .btn.primary').click()`);
    await wait(300);
    await js(`(() => { const t = defaultTheme('song'); Object.assign(t.style, { valign:'middle', padTop:110, padBottom:110, padLeft:120, padRight:120, color:'#ffffff' }); themeChanged(t, true); })()`);
    await wait(800);

    // theme strip: apply "Classic" to this song
    await js(`[...$$('#songThemes .theme-tile')].find(b => b.textContent.includes('Classic')).click()`);
    await wait(1000);
    f = await js(`themeFor(S.view.songs.item).name + ' / default ' + defaultTheme('song').name`);
    check('theme strip applies a theme to this song only', f === 'Classic / default Songs', f);
    await shot(output, '09-output-classic');

    // ---- Photo & video backgrounds
    const photo = path.join(TMP, 'Sunset hills.jpg');
    const video = path.join(TMP, 'Soft waves.webm');
    await makeTestMedia(photo, video);
    await js(`api.media.importPaths(${JSON.stringify([photo, video])}).then((m) => addMedia(m))`);
    await wait(1000);
    await js(`setItemBg(S.view.songs.item, 'media:' + S.lib.media[0].id)`);
    await wait(1600);
    f = await js(`songById(S.view.songs.item.refId).bg === 'media:' + S.lib.media[0].id && S.live.slides[S.live.index].background?.type === 'image'`);
    check('a song can have its own photo background', f === true);
    await shot(output, '10-output-lyrics-photo');
    await cmd('mode:media');
    await js(`mediaMenu(S.lib.media[1], { x: 500, y: 300 })`);
    await wait(500);
    await shot(op, '11-media-menu');
    await js(`[...document.querySelectorAll('.ctx button')].find((b) => b.textContent.includes('scripture theme')).click()`);
    await wait(800);
    await js(`navBibleTo('ps 23:1'); setMode('bible')`);
    await wait(500);
    await js(`projectVerse(1)`);
    await wait(3000);
    const vstate = () => outJs(`(() => { const v = document.querySelector('.stage-bg video'); return v && { rs: v.readyState, paused: v.paused, t: +v.currentTime.toFixed(2), loop: v.loop, muted: v.muted }; })()`);
    const v1 = await vstate();
    await wait(1200);
    const v2 = await vstate();
    check('video background plays on the output (muted, looping)', !!(v1 && v2 && v2.rs >= 2 && !v2.paused && v2.t !== v1.t && v2.loop && v2.muted), JSON.stringify([v1, v2]));
    f = await outJs(`(() => {
      const bg = document.querySelector('.stage-bg').getBoundingClientRect();
      const tx = document.querySelector('.stage-content').getBoundingClientRect();
      return [bg.left <= 0.5 && bg.top <= 0.5 && bg.right >= innerWidth - 0.5 && bg.bottom >= innerHeight - 0.5,
              tx.left >= -0.5 && tx.top >= -0.5 && tx.right <= innerWidth + 0.5 && tx.bottom <= innerHeight + 0.5].join(',');
    })()`);
    check('background fills the output, words stay 16:9 inside it', f === 'true,true', f);
    await shot(output, '12-output-scripture-video');
    await shot(op, '13-operator-bible-video');

    // ---- Settings & song editor
    await cmd('settings', 1000);
    await shot(op, '14-settings-general');
    await js(`$$('.settings nav button')[2].click()`);
    await wait(500);
    await shot(op, '15-settings-keys');
    await js(`closeModal()`);
    await js(`openSongEditor(songById(S.lib.songs[0].id))`);
    await wait(1200);
    await shot(op, '16-song-editor');
    await js(`closeModal()`);

    // ---- Playlist undo
    const n0 = await js(`activeService().items.length`);
    await js(`removeFromService(activeService().items[0])`);
    await cmd('undo', 400);
    check('Ctrl+Z restores a removed playlist item', (await js(`activeService().items.length`)) === n0);

    // ---- PDF deck
    const pdfWin = new BrowserWindow({ show: false, width: 1280, height: 720 });
    await pdfWin.loadURL('data:text/html,' + encodeURIComponent('<h1 style="font:80px sans-serif;text-align:center;margin-top:200px">Welcome! Slide 1</h1><div style="page-break-before:always;font:70px sans-serif;text-align:center;margin-top:200px">Slide 2: Announcements</div>'));
    const pdf = await pdfWin.webContents.printToPDF({ landscape: true, pageSize: 'A4' });
    const pdfPath = path.join(TMP, 'deck.pdf');
    fs.writeFileSync(pdfPath, pdf);
    pdfWin.close();
    await js(`importPresentation(${JSON.stringify(pdfPath)})`);
    await wait(2000);
    f = await js(`S.lib.presentations.map(p => p.name + ':' + p.slides.length).join(', ')`);
    check('PDF imports as slides', f === 'deck:2', f);
    await js(`goLive(S.view.pres.item, 1)`);
    await wait(1300);
    await shot(op, '17-operator-pres');
    await shot(output, '18-output-pdf-slide');

    // ---- Speed: key press → new words on the projector
    await js(`navBibleTo('jn 3:16'); setMode('bible'); projectVerse(16)`);
    await wait(900);
    await outJs(`window.__mut = 0; new MutationObserver((ms) => ms.some((m) => m.addedNodes.length) && (window.__mut = Date.now())).observe(document.querySelector('.stage-content .layer'), { childList: true })`);
    const lat = [];
    for (let i = 0; i < 5; i++) {
      const t0 = await js(`(() => { const t = Date.now(); runCommand('next'); return t; })()`);
      await wait(250);
      lat.push((await outJs(`window.__mut`)) - t0);
    }
    lat.sort((a, b) => a - b);
    check('→ reaches the projector fast (median under 50 ms)', lat[2] >= 0 && lat[2] < 50, lat.join(', ') + ' ms');

    // ---- Live stream overlay (a window standing in for vMix)
    await js(`setSetting({ stream: { ...streamCfg(), enabled: true, port: 7791 } })`);
    await wait(900);
    f = await js(`JSON.stringify(S.stream)`);
    check('stream server starts', /"running":true/.test(f), f);
    const vmix = new BrowserWindow({ width: 960, height: 540, show: false, backgroundColor: '#5b6f80', webPreferences: { backgroundThrottling: false } });
    watchConsole(vmix, 'stream');
    await vmix.loadURL('http://127.0.0.1:7791/overlay');
    vmix.showInactive();
    await wait(1500);
    const vJs = (code) => vmix.webContents.executeJavaScript(code);
    check('vMix shows as connected', (await js(`S.stream.clients`)) === 1);
    f = await vJs(`document.querySelector('.sv-lower .verse-body')?.textContent || ''`);
    check('scripture appears as a lower third on the stream', f.length > 20, f.slice(0, 60));
    await shot(vmix, '20-stream-scripture-lower-third');
    const t1 = await js(`(() => { const t = Date.now(); runCommand('next'); return t; })()`);
    await wait(400);
    const st1 = await vJs(`window.__applied`);
    check('the stream follows within 100 ms', st1 - t1 < 100, st1 - t1 + ' ms');
    await js(`setPreviewTab('stream')`);
    await wait(400);
    await shot(op, '21-operator-stream-preview');
    await js(`select({ type: 'media', refId: S.lib.media[0].id }, 'library', { show: false }).then(() => goLive(S.view.media.item, 0))`);
    await wait(1200);
    f = await vJs(`!!document.querySelector('.sv-pip img') && getComputedStyle(document.querySelector('.sv-pip')).right`);
    check('a photo shows as a corner picture on the stream', !!f && f !== 'auto', String(f));
    await shot(vmix, '22-stream-photo-corner');
    await js(`setStreamMode('full')`);
    await wait(900);
    check('Stream: Full screen shows the whole slide', (await vJs(`!document.querySelector('.sv-full').classList.contains('sv-off')`)) === true);
    await js(`setStreamMode('off')`);
    await wait(700);
    check('Stream: Hide clears the stream', (await vJs(`document.querySelector('.sv-full').classList.contains('sv-off') && !document.querySelector('.sv-pip')`)) === true);
    // the layout for each kind of thing, changed from the Stream row without opening Settings
    await js(`$('#streamWhat').click()`);
    await wait(400);
    f = await js(`[!!$('.stream-pop'), $('.stream-pop .sl-note')?.textContent.includes('Back to Auto'), $('.stream-pop .sl-row.now .k')?.textContent, $('.stream-pop [data-k=media] .active')?.textContent].join(' | ')`);
    check('the Stream row opens the layouts right there, marking what is on now', f === 'true | true | Photos & videosOn now | Corner', f);
    await js(`$('#slAuto').click()`);
    await wait(500);
    await js(`$$('.stream-pop [data-k=media] button').find((b) => b.textContent === 'Side by side').click()`);
    await wait(1000);
    f = [await js(`S.settings.stream.media + ' | ' + $('#streamWhat').textContent + ' | ' + $('.stream-pop [data-k=media] .active').textContent`), await vJs(`!!document.querySelector('.sv-side:not(.out)')`)].join(' | ');
    check('…and changing one goes to the stream straight away', f === 'side | Side by side for photos & videos | Side by side | true', f);
    await shot(op, '22b-stream-layout-switcher');
    await js(`$$('.stream-pop [data-k=media] button').find((b) => b.textContent === 'Corner').click()`);
    await wait(1000);
    check('…and back again', (await js(`S.settings.stream.media`)) === 'pip' && (await vJs(`!!document.querySelector('.sv-pip img')`)) === true);
    await js(`closePop()`);
    await js(`setStreamMode('auto'); setPreviewTab('proj')`);
    const mfile = await js(`S.lib.media[1].file`);
    f = await vJs(`fetch('/data/${mfile}', { headers: { Range: 'bytes=0-99' } }).then(r => r.status + ' ' + r.headers.get('content-range'))`);
    check('stream videos can seek (range requests)', /^206 bytes 0-99\//.test(f), f);
    f = await vJs(`fetch('/data/%2e%2e/settings.json').then(r => r.status)`);
    check('the stream server only shares media', f === 404 || f === 403, String(f));
    await js(`openSettings('stream')`);
    await wait(900);
    await shot(op, '23-settings-stream');
    await js(`closeModal()`);

    // ---- Quick slide during the service
    const nItems = await js(`activeService().items.length`);
    await js(`setMode('bible')`);
    await js(`openTextEditor(null)`);
    await wait(500);
    await js(`(() => { const t = $('#tText'); t.value = 'Welcome to our guests!\\n\\nLunch is in the hall'; t.dispatchEvent(new Event('input')); })()`);
    await wait(400);
    await shot(op, '24-quick-slide');
    await js(`$('#tText').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }))`);
    await wait(900);
    f = await js(`S.live?.item.type + ' | ' + S.live?.slides[S.live.index].content.text + ' | in playlist: ' + activeService().items.includes(S.live?.item)`);
    check('quick slide: Ctrl+Enter shows it now and keeps it in the playlist', f === 'text | Welcome to our guests! | in playlist: true', f);
    f = await js(`activeService().items.length`);
    check('quick slide adds exactly one playlist item', f === nItems + 1, `${nItems} → ${f}`);

    // ---- Lines per slide
    await cmd('mode:songs');
    await js(`$$('#songList li')[0].click()`);
    await wait(600);
    await js(`goLive(S.view.songs.item, 2)`);
    await wait(500);
    const before = await js(`[S.view.songs.slides.length, S.live.slides[S.live.index].content.text.split('\\n')[0]]`);
    await js(`$$('#ihLines button').find(b => b.dataset.v === '2').click()`);
    await wait(900);
    const after = await js(`[S.view.songs.slides.length, S.live.slides[S.live.index].content.text.split('\\n')[0], Math.max(...S.view.songs.slides.filter(s => !s.title).map(s => s.content.text.split('\\n').length))]`);
    check('Lines: 2 splits the song into 2-line slides and keeps the place', after[0] > before[0] && after[1] === before[1] && after[2] === 2, JSON.stringify(before) + ' → ' + JSON.stringify(after));
    await shot(op, '25-song-two-lines');
    await js(`$$('#ihLines button').find(b => b.dataset.v === '').click()`);
    await wait(500);

    // ---- Search: words from a verse, a line of lyrics
    await cmd('palette', 300);
    await js(`$('#palIn').value='god so loved world'; $('#palIn').dispatchEvent(new Event('input'))`);
    await wait(300);
    f = await js(`[...$$('#palList li')].find(li => li.querySelector('.k')?.textContent === 'Verse')?.querySelector('.t').textContent`);
    check('search finds a verse from its words', f === 'John 3:16', f);
    await shot(op, '26-search-verse');
    await js(`$('#palIn').value='wretch like'; $('#palIn').dispatchEvent(new Event('input'))`);
    await wait(300);
    await shot(op, '27-search-lyrics');
    await js(`$('#palIn').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))`);
    await wait(900);
    f = await js(`S.live.slides[S.live.index].content.text`);
    check('a lyric result goes straight to that slide', /wretch like me/.test(f), f.split('\n')[1]);

    // ---- Say a verse
    if (CAN_SPEAK) {
      const model = path.join(CACHE, 'vosk-model-small-en-us-0.15.tar.gz');
      const dest = path.join(TMP, 'SanctumData', 'voice', path.basename(model));
      if (fs.existsSync(model)) {
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.copyFileSync(model, dest);
      } else {
        console.log('Downloading the speech model (one time)…');
        await js(`api.voice.download()`);
        fs.mkdirSync(CACHE, { recursive: true });
        fs.copyFileSync(dest, model);
      }
      await js(`navBibleTo('jn 1:1'); setMode('bible')`);
      const tv = Date.now();
      await js(`startListening()`);
      console.log('   listening:', await js(`VOICE.on`), 'after', ((Date.now() - tv) / 1000).toFixed(1), 's');
      let heard = null;
      for (let i = 0; i < 60 && heard !== 'Romans 8:28'; i++) {
        await wait(500);
        heard = await js(`VOICE.pending`);
      }
      const at = await js(`[BV.book, BV.chapter, BV.cursor]`);
      check('saying “Romans chapter eight verse twenty eight” opens Romans 8:28', heard === 'Romans 8:28' && at.join() === '45,8,28', `${heard} ${at} after ${((Date.now() - tv) / 1000).toFixed(1)} s (includes loading the model)`);
      await shot(op, '28-voice-heard');
      await js(`$('#vbShow').click()`);
      await wait(700);
      f = await liveFooter();
      check('Show puts the heard verse on screen', /^Romans 8:28/.test(f || ''), f);
      await js(`stopListening()`);
    }

    // ---- Side by side: lyrics take half of the stream; vMix slides the camera into the other half
    const vm = await fakeVmix();
    await js(`setSetting({ stream: { ...streamCfg(), lyrics: 'side', side: 'right', sideSize: 50, vmixMove: true, vmixHost: '127.0.0.1', vmixPort: ${vm.port}, vmixInputs: 'Camera 1' } })`);
    await cmd('mode:songs');
    await js(`$$('#songList li')[0].click()`);
    await wait(500);
    await js(`goLive(S.view.songs.item, 1)`);
    await wait(1400);
    const sideBox = () =>
      vJs(`(() => { const s = document.querySelector('.sv-side:not(.out)'); if (!s) return null; const r = s.getBoundingClientRect(); const p = s.parentElement.getBoundingClientRect(); return Math.round(r.width / p.width * 100) + '% wide at ' + Math.round((r.left - p.left) / p.width * 100) + '% | ' + (s.textContent || '').trim().slice(0, 30); })()`);
    f = await sideBox();
    check('lyrics go side by side on the stream (words in the right half)', /^50% wide at 50% \| \S/.test(f || ''), f);
    await shot(vmix, '29-stream-lyrics-side-by-side');
    const lastV = (fn) => [...vm.calls].reverse().find((c) => c.fn === fn)?.value;
    check('vMix moves the camera into the left half', lastV('SetCrop') === '0.2500,0,0.7500,1' && lastV('SetPanX') === '-0.5000' && vm.calls.every((c) => c.input === 'Camera 1'), `${lastV('SetCrop')} / ${lastV('SetPanX')} in ${vm.calls.length} calls`);
    await js(`setPreviewTab('stream')`);
    await wait(500);
    await shot(op, '30-operator-stream-side-preview');
    await js(`setPreviewTab('proj')`);
    await js(`setSetting({ stream: { ...streamCfg(), side: 'left', sideSize: 40 } })`);
    await wait(900);
    f = await sideBox();
    check('words can take the left side at 40%', /^40% wide at 0% \|/.test(f || ''), f);
    check('…and the camera follows to the right', lastV('SetCrop') === '0.2000,0,0.8000,1' && lastV('SetPanX') === '0.4000', `${lastV('SetCrop')} / ${lastV('SetPanX')}`);
    await shot(vmix, '31-stream-lyrics-left');
    await js(`setMode('bible')`);
    await gotoVerse('ps 23 1');
    await wait(1400);
    f = await vJs(`[!!document.querySelector('.sv-lower .verse-body'), !document.querySelector('.sv-side:not(.out)')].join()`);
    check('scripture goes back to a lower third over the full camera', f === 'true,true' && lastV('SetCrop') === '0.0000,0,1.0000,1' && lastV('SetPanX') === '0.0000', `${f} — ${lastV('SetCrop')} / ${lastV('SetPanX')}`);
    await js(`setSetting({ stream: { ...streamCfg(), side: 'right', sideSize: 50, vmixMove: false } })`);
    vm.server.close();

    // ---- Media folders
    await cmd('mode:media');
    await js(`openFolder(''); newFolder()`);
    await wait(400);
    await js(`$('#pIn').value = 'Sunday backgrounds'; $('#pIn').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))`);
    await wait(500);
    const fid = await js(`S.folder`);
    await js(`newFolder()`);
    await wait(400);
    await js(`$('#pIn').value = 'Christmas'; $('#pIn').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))`);
    await wait(500);
    await js(`moveMedia([S.lib.media[0].id], S.folder); openFolder(${JSON.stringify(fid)})`);
    await js(`moveMedia([S.lib.media[1].id], ${JSON.stringify(fid)})`);
    await wait(500);
    f = await js(`[folderPath(S.lib.media[0].folder).map(x => x.name).join(' / '), mediaInScope(${JSON.stringify(fid)}).length, mediaInScope(${JSON.stringify(fid)}, true).length, $$('#mediaGrid .folder-card').length, $$('#mediaGrid .media-card').length, $$('#folderTree .frow').length].join(' | ')`);
    check('folders hold media, and folders go inside folders', /^Sunday backgrounds \/ Christmas \| 1 \| 2 \| 1 \| 1 \| \d+$/.test(f), f);
    await shot(op, '32-media-folders');
    await js(`openFolder('')`);
    await wait(400);
    check('“All” still shows every photo and video', (await js(`$$('#mediaGrid .media-card').length`)) === 2);

    // ---- Songs from Holyrics (a stand-in for its API Server) and from OpenLyrics files
    const hol = await fakeHolyrics('s3cret');
    await cmd('mode:songs');
    await js(`openSongImport('holyrics')`);
    await wait(500);
    await js(`$('#hHost').value = '127.0.0.1'; $('#hPort').value = '${hol.port}'; $('#hToken').value = 'wrong'; $('#hGo').click()`);
    await wait(800);
    f = await js(`$('#hMsg').className + ' | ' + $('#hMsg').textContent`);
    check('a wrong Holyrics token says so plainly', /err/.test(f) && /token/i.test(f), f);
    await js(`$('#hToken').value = 's3cret'; $('#hGo').click()`);
    await wait(1200);
    f = await js(`$$('#siList li').map(li => li.textContent.replace(/\\s+/g, ' ').trim()).join(' || ')`);
    check('Holyrics songs are listed for review (archived ones left out, missing words fetched)', /Great Is Thy Faithfulness/.test(f) && /Doxology/.test(f) && !/Old song/.test(f), f);
    check('Holyrics is asked the documented way (POST, JSON, token in the address)', hol.calls.some((c) => c.method === 'POST' && c.action === 'GetSongs' && /json/.test(c.type)) && hol.calls.some((c) => c.action === 'GetLyrics' && c.body === '{"id":103}'), JSON.stringify(hol.calls.map((c) => c.action + ':' + c.body)));
    await shot(op, '33-holyrics-import');
    await js(`[...$$('.modal footer button')].find(b => /import/i.test(b.textContent)).click()`);
    await wait(700);
    f = await js(`(() => { const s = S.lib.songs.find(s => s.title === 'Great Is Thy Faithfulness'); return s && [s.author, s.arrangement, s.lyrics.split('\\n')[0], s.holyricsId, s.copyright].join(' | '); })()`);
    check('a Holyrics song keeps its sections, order and credits', f === 'Thomas Chisholm / William Runyan | V1 C V2 C | [Verse 1] | 101 | Public domain', f);
    const nSongs = await js(`S.lib.songs.length`);
    await js(`openSongImport('holyrics')`);
    await wait(400);
    await js(`$('#hPort').value = '${hol.port}'; $('#hToken').value = 's3cret'; $('#hGo').click()`);
    await wait(1200);
    f = await js(`$$('#siList .si-tag').map(t => t.textContent).join(', ')`);
    await js(`[...$$('.modal footer button')].find(b => /import/i.test(b.textContent)).click()`);
    await wait(600);
    check('importing again updates songs instead of doubling them', (await js(`S.lib.songs.length`)) === nSongs, `${f}; ${nSongs} → ${await js(`S.lib.songs.length`)}`);
    hol.server.close();
    f = await js(`(() => { const s = openLyricsToSong(${JSON.stringify(OPENLYRICS)}); return [s.title, s.author, s.arrangement, s.lyrics.split('\\n\\n').length].join(' | '); })()`);
    check('OpenLyrics files read title, authors, order and verses', f === 'Be Thou My Vision | Mary Byrne / Eleanor Hull | V1 C V2 C | 3', f);

    // ---- Slide maker
    await js(`newSlidePresentation()`);
    await wait(400);
    await js(`$('#pIn').value = 'Announcements'; $('#pIn').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))`);
    await wait(1500);
    check('New slides opens the slide maker', (await js(`!!$('#smCanvas') && SM.active === true`)) === true);
    await shot(op, '34-slide-maker');
    await js(`$('#smAdd').click()`);
    await wait(500);
    await shot(op, '35-slide-templates');
    await js(`$$('.sm-tpl')[3].click()`);
    await wait(600);
    await js(`$('#smText').click()`);
    await wait(500);
    f = await js(`(() => { const p = S.lib.presentations.find(p => p.name === 'Announcements'); return p.slides.length + ' slides, ' + p.slides[1].els.length + ' things on slide 2'; })()`);
    check('templates and text boxes add to the slides', /^2 slides, [3-9] things on slide 2$/.test(f), f);
    await shot(op, '36-slide-maker-editing');
    await js(`[...$$('.modal footer button')].find(b => /^done$/i.test(b.textContent.trim())).click()`);
    await wait(700);
    await js(`goLive(S.view.pres.item, 1)`);
    await wait(1500);
    f = await outJs(`(() => { const d = [...document.querySelectorAll('.design')].pop(); return d ? d.querySelectorAll('.d-el').length + ' things, ' + (d.textContent || '').trim().slice(0, 30) : null; })()`);
    check('a made slide goes on the projector', /^[3-9] things, \S/.test(f || ''), f);
    await shot(output, '37-output-made-slide');

    // ---- PowerPoint import (.pptx becomes editable slides; no PowerPoint needed)
    const pptxPath = path.join(TMP, 'Sunday welcome.pptx');
    fs.writeFileSync(pptxPath, makePptx(fs.readFileSync(photo)));
    await js(`importPresentation(${JSON.stringify(pptxPath)})`);
    await wait(2500);
    f = await js(`(() => { const p = S.lib.presentations.find(p => p.name === 'Sunday welcome'); if (!p) return 'not imported'; const s = p.slides[0]; return [p.kind, p.slides.length, s.bg.color.toLowerCase(), s.els.map(e => e.type).join('+'), s.name, p.slides[1].name, p.slides[1].bg.gradient ? 'gradient' : 'flat'].join(' | '); })()`);
    check('PowerPoint imports as editable slides (hidden slide and table left out, master background kept)', f === 'design | 2 | #1e3a5f | image+shape+text+text | Welcome Home | Let us pray | gradient', f);
    f = await js(`(() => { const p = S.lib.presentations.find(p => p.name === 'Sunday welcome'); const img = p.slides[0].els.find(e => e.type === 'image'); return img.file; })()`);
    check('pictures inside the PowerPoint are copied into the library', fs.existsSync(path.join(TMP, 'SanctumData', f || 'x')), f);
    await js(`goLive(S.view.pres.item, 0)`);
    await wait(1600);
    f = await outJs(`(() => { const d = [...document.querySelectorAll('.design')].pop(); if (!d) return null; const img = d.querySelector('img'); return [d.textContent.includes('Welcome Home'), d.textContent.includes('Coffee & tea'), !!img && img.complete && img.naturalWidth > 0].join(); })()`);
    check('the imported slide shows its words and picture', f === 'true,true,true', f);
    await shot(op, '38-operator-pptx');
    await shot(output, '39-output-pptx-slide');
    await js(`goLive(S.view.pres.item, 1)`);
    await wait(1400);
    await shot(output, '40-output-pptx-master');
    await js(`openSlideMaker(S.lib.presentations.find(p => p.name === 'Sunday welcome'), 0)`);
    await wait(1400);
    await shot(op, '41-slide-maker-pptx');
    await js(`closeModal()`);

    // ---- Using little of the computer
    for (let i = 0; i < 30 && !(await js(`S.lib.media.every((m) => m.thumb)`)); i++) await wait(300);
    f = await js(`S.lib.media.map((m) => m.type + ':' + !!m.thumb).join(',')`);
    const thumbs = await js(`S.lib.media.map((m) => m.thumb).filter(Boolean)`);
    check('photos and videos get a small picture for lists, made once', /image:true/.test(f) && /video:true/.test(f) && !/false/.test(f) && thumbs.every((t) => fs.existsSync(path.join(TMP, 'SanctumData', t))), f);
    await js(`setMode('media')`);
    await wait(600);
    f = await js(`$$('#mediaGrid video').length + ' video players, ' + $$('#mediaGrid .media-card img').length + ' pictures'`);
    check('the media grid shows those pictures instead of opening every video', /^0 video players, [1-9]/.test(f), f);
    await cmd('mode:songs');
    await js(`$$('#songList li')[0].click()`);
    await wait(400);
    await js(`goLive(S.view.songs.item, 1); setItemBg(S.view.songs.item, 'builtin:bokeh')`);
    await wait(1600);
    f = (await js(`!!$('#livePreview .stage-bg .bg-builtin.still')`)) + ' | ' + (await outJs(`!!document.querySelector('.stage-bg .bg-builtin:not(.still)')`));
    check('a moving background holds still in the console preview, and moves on the projector', f === 'true | true', f);
    check('the stream preview is not drawn while its tab is closed', (await js(`S.pv !== 'stream' && !$('#streamPreview .sv-node, #streamPreview .sv-side, #streamPreview .sv-strap')`)) === true);
    await cmd('black', 1000);
    f = await outJs(`(() => { const bg = document.querySelector('.stage-bg'); const b = bg.querySelector('.blob, .dot, .beam, .rays, .wave, .spark'); return bg.classList.contains('paused') + ' | ' + (b ? getComputedStyle(b).animationPlayState : 'none'); })()`);
    check('behind a black screen the moving background stops', f === 'true | paused', f);
    await cmd('black', 500);
    check('…and moves again when the screen comes back', (await outJs(`!document.querySelector('.stage-bg').classList.contains('paused')`)) === true);
    await cmd('wallpaper', 900);
    await cmd('wallpaper', 1000);
    f = await outJs(`document.querySelector('.layer-wall').children.length`);
    check('a wallpaper that is taken down stops playing', f === 0, String(f));
    await js(`setItemBg(S.view.songs.item, '')`);
    await wait(400);

    // ---- Lower thirds for lyrics and verses: two lines on a see-through bar
    await js(`setSetting({ stream: { ...streamCfg(), scripture: 'lower', lyrics: 'lower', lyricLines: 2, barColor: '#1f2a44', barOpacity: 60 } })`);
    await cmd('mode:songs');
    await js(`$$('#songList li')[0].click()`);
    await wait(500);
    await js(`goLive(S.view.songs.item, 1)`);
    await wait(1300);
    const lowerBar = `[...document.querySelectorAll('.sv-lower .tb-inner')].pop()`;
    f = await vJs(`(() => { const b = ${lowerBar}; if (!b) return null; return b.querySelector('.lyric-body').textContent.split('\\n').length + ' lines | ' + getComputedStyle(b).backgroundColor; })()`);
    check('lyrics show as a two-line lower third on a see-through bar', f === '2 lines | rgba(31, 42, 68, 0.6)', f);
    await shot(vmix, '43-stream-lyrics-lower-third');

    // ---- Name captions (preacher, worship leader)
    await js(`setSetting({ people: [{ id: 'p1', name: 'Pastor James Mensah', role: 'Preaching', auto: '' }, { id: 'p2', name: 'Grace Owusu', role: 'Worship leader', auto: 'songs' }] })`);
    await js(`toggleStrap('p1')`);
    await wait(1100);
    f = await vJs(`(() => { const s = document.querySelector('.sv-strap:not(.out)'); const b = ${lowerBar}; if (!s || !b) return null; return s.textContent + ' | above the bar: ' + (s.getBoundingClientRect().bottom <= b.getBoundingClientRect().top + 1); })()`);
    check('a name caption shows on the stream, just above the lower third', f === 'Pastor James MensahPreaching | above the bar: true', f);
    check('…and on the projector (Show names on: Projector and stream)', (await outJs(`document.querySelector('#names .sv-strap:not(.out)')?.textContent`)) === 'Pastor James MensahPreaching');
    await shot(vmix, '44-stream-name-caption');
    await js(`openNamesPop($('#btnNames'))`);
    await wait(400);
    await shot(op, '45-names-popover');
    await js(`closePop(); toggleStrap('p1')`);
    await wait(900);
    check('the caption goes away again', (await vJs(`!document.querySelector('.sv-strap:not(.out)')`)) === true);
    await js(`setMode('bible')`);
    await gotoVerse('jn 3 16');
    await wait(1300);
    await shot(vmix, '46-stream-verse-lower-third');

    // ---- Presentation clicker: "." blacks the screen
    await js(`document.dispatchEvent(new KeyboardEvent('keydown', { key: '.', bubbles: true }))`);
    await wait(300);
    f = await js(`S.black`);
    await js(`document.dispatchEvent(new KeyboardEvent('keydown', { key: '.', bubbles: true }))`);
    await wait(300);
    check('a clicker’s “.” key blacks the screen and brings it back', f === true && (await js(`S.black`)) === false);

    // ---- Phone remote
    await js(`setSetting({ remote: { ...S.settings.remote, enabled: true } })`);
    await wait(900);
    const pin = await js(`S.settings.remote.pin`);
    check('the phone remote has a 4-digit PIN', /^\d{4}$/.test(pin), pin);
    await js(`openSettings('remote')`);
    await wait(1200);
    await shot(op, '47-settings-remote');
    await js(`closeModal()`);
    const phone = new BrowserWindow({ width: 390, height: 844, show: false, webPreferences: { backgroundThrottling: false } });
    watchConsole(phone, 'phone');
    await phone.loadURL('http://127.0.0.1:7791/remote');
    await wait(900);
    const pJs = (code) => phone.webContents.executeJavaScript(code);
    const typePin = (p) => pJs(`[...${JSON.stringify(p)}].forEach((k) => document.querySelector('[data-k="' + k + '"]').click())`);
    await shot(phone, '48-remote-pin');
    await typePin(pin === '1111' ? '2222' : '1111');
    await wait(800);
    f = await pJs(`document.querySelector('#pinMsg').textContent`);
    check('a wrong PIN is refused', /not right/.test(f), f);
    await typePin(pin);
    await wait(1800);
    f = await pJs(`[!document.querySelector('#app').classList.contains('hidden'), document.querySelector('#nowTitle').textContent, document.querySelectorAll('#list .row').length].join(' | ')`);
    check('the right PIN opens the remote, showing what is on screen and its slides', /^true \| John 3 \(KJV\)/.test(f) && +f.split(' | ')[2] > 10, f);
    await pJs(`document.querySelector('#bNext').click()`);
    await wait(800);
    f = await liveFooter();
    check('Next on the phone moves the projector on', f === 'John 3:17 (KJV)', f);
    await wait(600);
    await shot(phone, '49-remote');
    await pJs(`document.querySelector('[data-t=playlist]').click()`);
    await wait(300);
    await pJs(`document.querySelector('[data-go="item:0"]').click()`);
    await wait(2000);
    f = await js(`itemTitle(S.live.item) + ' | ' + (S.strap && S.strap.name)`);
    check('tapping a playlist item on the phone shows it (and the worship leader’s name comes up by itself)', f === (await js(`itemTitle(activeService().items[0])`)) + ' | Grace Owusu', f);
    await shot(phone, '50-remote-playlist');
    await shot(vmix, '51-stream-worship-leader');
    await pJs(`document.querySelector('[data-t=names]').click()`);
    await wait(300);
    await pJs(`document.querySelector('[data-go="name:p1"]').click()`);
    await wait(700);
    check('the phone can show the preacher’s name on the stream', (await js(`S.strap && S.strap.id`)) === 'p1');
    await shot(phone, '52-remote-names');
    await wait(500);
    f = await outJs(`(() => { const s = document.querySelector('#names .sv-strap:not(.out)'); return s ? s.textContent : null; })()`);
    check('the name caption shows on the projector too', f === 'Pastor James MensahPreaching', f);
    f = await js(`$('#livePreview .pv-names .sv-strap:not(.out)')?.textContent || null`);
    check('…and on the projector preview in the console', f === 'Pastor James MensahPreaching', f);
    await shot(output, '52a-output-name-caption');
    await js(`setSetting({ stream: { ...streamCfg(), strapOn: 'stream' } })`);
    await wait(900);
    f = await outJs(`!document.querySelector('#names .sv-strap:not(.out)')`);
    check('“Show names on: Stream” keeps them off the projector', f === true && (await vJs(`!!document.querySelector('.sv-strap:not(.out)')`)) === true);
    await js(`setSetting({ stream: { ...streamCfg(), strapOn: 'both' } })`);
    await wait(400);
    await js(`hideStrap()`);
    await pJs(`document.querySelector('#bBlack').click()`);
    await wait(600);
    f = await js(`S.black`);
    await pJs(`document.querySelector('#bBlack').click()`);
    await wait(500);
    check('Black on the phone blacks the projector, and again brings it back', f === true && (await js(`S.black`)) === false);
    // The Open tab: the preacher finds a verse, a song or slides and shows it himself.
    await pJs(`document.querySelector('[data-t=open]').click()`);
    await wait(1000);
    await shot(phone, '52b-remote-open-bible');
    await pJs(`[...document.querySelectorAll('#openList [data-open^="b:"]')].find((b) => b.textContent === 'Romans').click()`);
    await wait(800);
    await pJs(`document.querySelector('#openList [data-open="c:8"]').click()`);
    await wait(1000);
    await shot(phone, '52c-remote-open-chapter');
    await pJs(`document.querySelector('#openList [data-open="v:45:8:28"]').click()`);
    await wait(1500);
    f = await liveFooter();
    check('the phone opens a verse from its Bible picker', f === 'Romans 8:28 (KJV)', f);
    check('…and then shows its slides, for Back and Next', (await pJs(`document.querySelector('[data-t=slides]').classList.contains('active') && !document.querySelector('#list').classList.contains('hidden')`)) === true);
    await pJs(`{ document.querySelector('[data-t=open]').click(); const q = document.querySelector('#q'); q.value = 'amazing'; q.dispatchEvent(new Event('input')); }`);
    await wait(1300);
    f = await pJs(`[...document.querySelectorAll('#openList .row')].map((r) => r.querySelector('b')?.textContent + '/' + r.querySelector('.kind')?.textContent).join(', ')`);
    check('searching on the phone finds songs', /Amazing Grace\/(Song|In playlist)/.test(f), f);
    await shot(phone, '52d-remote-open-search');
    await pJs(`document.querySelector('#openList .row').click()`);
    await wait(1600);
    f = await js(`itemTitle(S.live.item)`);
    check('tapping a search result on the phone shows it', f === 'Amazing Grace', f);
    f = await js(`activeService().items.length`);
    await pJs(`{ document.querySelector('[data-t=open]').click(); const q = document.querySelector('#q'); q.value = 'jn 3 16'; q.dispatchEvent(new Event('input')); }`);
    await wait(1300);
    await pJs(`document.querySelector('#openList .row .add').click()`);
    await wait(900);
    f = await js(`(activeService().items.length - ${f}) + ' | ' + activeService().items.at(-1).ref`);
    check('+ on the phone adds it to the playlist instead', /^1 \| jn 3:16$/i.test(f), f);
    await js(`svcEdit((svc) => svc.items.pop())`);
    await pJs(`document.querySelector('#q').value = ''; document.querySelector('[data-w=songs]').click()`);
    await wait(900);
    f = await pJs(`document.querySelectorAll('#openList .row').length`);
    check('the phone lists the songs', f === (await js(`S.lib.songs.length`)), String(f));
    f = await vJs(`fetch('/remote/ask', { method: 'POST', headers: { 'X-Pin': '${pin === '9999' ? '8888' : '9999'}' }, body: '{"q":"books"}' }).then((r) => r.status)`);
    check('questions without the right PIN are refused', f === 401, String(f));
    f = await vJs(`fetch('/remote/cmd', { method: 'POST', headers: { 'X-Pin': '${pin === '9999' ? '8888' : '9999'}' }, body: '{"cmd":"next"}' }).then((r) => r.status)`);
    check('commands without the right PIN are refused', f === 401, String(f));
    await js(`setSetting({ remote: { ...S.settings.remote, enabled: false } })`);
    await wait(2500);
    check('switching the remote off signs phones out', (await pJs(`!document.querySelector('#pinScreen').classList.contains('hidden')`)) === true);
    phone.destroy();

    // ---- Stage display: the words now and next on a tablet or phone, separate from the projector, no PIN
    await js(`setSetting({ stage: { enabled: true } })`);
    await wait(900);
    await js(`openSettings('stage')`);
    await wait(1200);
    f = await js(`$('#stUrl').textContent + ' | ' + !!$('#stQr svg')`);
    check('the stage display has its own address and code', /^http:\/\/.+:7791\/stage \| true$/.test(f), f);
    await shot(op, '52e-settings-stage');
    await js(`closeModal()`);
    await js(`window.__stageItem = S.live.item; goLive(S.live.item, 0)`);
    await wait(700);
    const tablet = new BrowserWindow({ width: 1024, height: 768, show: false, webPreferences: { backgroundThrottling: false } });
    watchConsole(tablet, 'stage');
    await tablet.loadURL('http://127.0.0.1:7791/stage');
    await wait(1800);
    const tJs = (code) => tablet.webContents.executeJavaScript(code);
    const sNow = () => tJs(`document.querySelector('#nowWords .fit').textContent`);
    const sNext = () => tJs(`document.querySelector('#nextWords .fit').textContent`);
    f = await tJs(`[document.querySelector('#title').textContent, document.querySelector('#pill').textContent, document.querySelector('#pos').textContent].join(' | ')`);
    check('the stage display shows what is on the projector', /^Amazing Grace \| LIVE \| 1 \/ \d+$/.test(f), f);
    f = [await sNow(), await sNext()];
    const want = await js(`[slideSummary(S.live.slides[0], 2000).text, slideSummary(S.live.slides[1], 2000).text]`);
    check('…its words, and the slide after it', f[0] === want[0] && f[1] === want[1] && f[0].length > 10, f.join(' / '));
    f = await tJs(`[parseFloat(getComputedStyle(document.querySelector('#nowWords .fit')).fontSize), document.querySelector('#nowWords .fit').offsetHeight <= document.querySelector('#nowWords').clientHeight]`);
    check('…in words as big as fit the screen', f[0] >= 36 && f[1] === true, f.join(' | '));
    await shot(tablet, '52f-stage-display');
    await cmd('next', 900);
    f = await sNow();
    check('Next on the console moves the stage display on', f === want[1], f);
    await js(`openStagePop($('#btnStageMsg'))`);
    await wait(500);
    f = await typeInto('#spText', 'thanks');
    check('the stage message box takes typing', f.length > 0, f);
    await js(`$('#spText').value = ''`);
    await shot(op, '52g-stage-message');
    await js(`document.querySelector('.stage-quick [data-q="Please wrap up"]').click()`);
    await wait(800);
    f = await tJs(`[!document.querySelector('#msg').classList.contains('hidden'), document.querySelector('#msg').textContent].join(' | ')`);
    check('a message from the booth shows on the stage display', f === 'true | Please wrap up', f);
    check('…and under the projection preview', (await js(`$('#stageWhat').textContent`)) === '“Please wrap up”');
    await wait(2200);
    await shot(tablet, '52h-stage-message');
    await js(`clearStageMsg(); closePop()`);
    await wait(700);
    check('…until it is cleared', (await tJs(`document.querySelector('#msg').classList.contains('hidden')`)) === true);
    // which screen a message goes to: each screen has its own name, given behind its gear
    const band = new BrowserWindow({ width: 800, height: 600, show: false, webPreferences: { backgroundThrottling: false, partition: 'stage-band' } });
    watchConsole(band, 'stage 2');
    await band.loadURL('http://127.0.0.1:7791/stage');
    await wait(1500);
    const bJs = (code) => band.webContents.executeJavaScript(code);
    await bJs(`document.querySelector('#bOpts').click(); document.querySelector('#oName').value = 'Band'; document.querySelector('#oName').dispatchEvent(new Event('change')); document.querySelector('#oDone').click()`);
    await wait(1500);
    f = await js(`stageScreens().map((s) => s.label + (s.named ? '*' : '')).sort().join(', ')`);
    check('the booth sees each stage screen by the name given on it', /^Band\*, (Mac|Windows computer|Stage screen)$/.test(f), f);
    check('Stage message is in the toolbar while the stage display is on', (await js(`!$('#btnStage').classList.contains('hidden') && !!$('#btnStage').offsetParent`)) === true);
    await js(`runCommand('stageMsg')`);
    await wait(500);
    f = await js(`[...document.querySelectorAll('.stage-pop .stage-to .chip')].map((b) => b.textContent + (b.classList.contains('on') ? '*' : '')).join(', ')`);
    check('…and ⌘/Ctrl+Shift+M opens the message box, sending to every screen until some are picked', /^Every screen\*, /.test(f) && f.includes('Band') && !f.includes('Band*'), f);
    await js(`[...document.querySelectorAll('.stage-pop [data-s]')].find((b) => b.textContent === 'Band').click()`);
    await wait(200);
    await js(`document.querySelector('.stage-pop .stage-quick [data-q="Repeat the chorus"]').click()`);
    await wait(1000);
    f = [await bJs(`document.querySelector('#msg').classList.contains('hidden') ? '' : document.querySelector('#msg').textContent`), await tJs(`document.querySelector('#msg').classList.contains('hidden')`), await js(`$('#stageWhat').textContent`)].join(' | ');
    check('a message sent to one screen shows only on that screen', f === 'Repeat the chorus | true | “Repeat the chorus” → Band', f);
    await shot(op, '52h2-stage-message-to-one');
    await js(`clearStageMsg(); S.stageTo = []; closePop()`);
    band.destroy();
    await wait(700);
    await cmd('black', 700);
    f = await tJs(`document.querySelector('#pill').textContent + ' | ' + document.querySelector('#nowWords .fit').textContent.length`);
    await cmd('black', 500);
    check('a black projector says BLACK on the stage, which keeps the words', /^BLACK \| [1-9]\d*$/.test(f), f);
    tablet.setSize(390, 844);
    await wait(900);
    f = await tJs(`[document.documentElement.scrollWidth <= innerWidth, parseFloat(getComputedStyle(document.querySelector('#nowWords .fit')).fontSize)]`);
    check('it fits a phone too', f[0] === true && f[1] >= 18, f.join(' | '));
    await shot(tablet, '52i-stage-phone');
    await tJs(`document.querySelector('#bOpts').click()`);
    await wait(300);
    await shot(tablet, '52j-stage-options');
    await tJs(`document.querySelector('#oNext').click(); document.querySelector('#oDone').click()`);
    await wait(500);
    f = await tJs(`[getComputedStyle(document.querySelector('#next')).display, JSON.parse(localStorage.getItem('sanctum-stage')).next]`);
    check('each screen can hide what comes next, and remembers it', f[0] === 'none' && f[1] === false, f.join(' | '));
    await tJs(`document.querySelector('#bOpts').click(); document.querySelector('#oNext').click(); document.querySelector('#oDone').click()`);
    await cmd('end', 900);
    f = await tJs(`[!document.querySelector('#idle').classList.contains('hidden'), document.querySelector('#idleSub').textContent, document.querySelector('#pill').textContent].join(' | ')`);
    check('with nothing on the projector it shows the clock and what is up next', /^true \| (Up next: .+|Nothing on the screen) \| NOT LIVE$/.test(f), f);
    await shot(tablet, '52k-stage-idle');
    await js(`setSetting({ stage: { enabled: false } })`);
    await wait(2500);
    f = await tJs(`!document.querySelector('#off').classList.contains('hidden') && document.querySelector('#offTitle').textContent`);
    check('switching the stage display off says so on its screens', f === 'The stage display is off', String(f));
    f = await vJs(`fetch('/stage/events').then((r) => r.status)`);
    check('…and it sends nothing while off', f === 403, String(f));
    tablet.destroy();
    await js(`goLive(window.__stageItem, 0)`);
    await wait(500);

    // ---- The church's hub: what pastors and worship leaders sent from their phones, brought into Sanctum
    {
      const { startHubServer } = require('./hub-server');
      const hubRoot = path.join(TMP, 'hub-page');
      fs.mkdirSync(hubRoot, { recursive: true });
      const hs = await startHubServer({ root: hubRoot });
      fs.writeFileSync(path.join(hubRoot, 'config.json'), JSON.stringify({ url: hs.url, key: hs.key }));
      await hs.addUser('media@example.org', 'team-pass-1');
      await hs.addUser('someone@example.org', 'other-pass-1');
      const page = hs.url + '/hub/';
      f = await js(`$('#hubCount').textContent + '|' + $('#btnHub').title.slice(0, 7)`);
      check('the Hub button is there before the hub is set up, and says what it is', f === '|The hub', f);
      await js(`$('#btnHub').click()`);
      await wait(900);
      f = await js(`!!$('#hPage') && $('.settings nav button.active')?.textContent`);
      check('…and opens Settings → Hub until Sanctum is signed in', f === 'Hub', String(f));
      f = [await typeInto('#hEmail', 'abc'), await typeInto('#hPass', 'abc')].map((v) => v.length);
      check('the Hub email and password boxes take typing', f[0] > 0 && f[1] > 0, f.join(' / '));
      await js(`$('#hPage').value = ${JSON.stringify(page)}; $('#hEmail').value = 'media@example.org'; $('#hPass').value = 'not-it'; $('#hGo').click()`);
      await wait(1500);
      f = await js(`$('#hErr').textContent`);
      check('a wrong password is told plainly', f === 'That email and password don’t match.', f);
      await js(`$('#hPass').value = 'team-pass-1'; $('#hGo').click()`);
      await wait(1800);
      f = await js(`$('.hub-conn .who') ? $('.hub-conn .who').textContent.replace(/\\s+/g, ' ').trim() : $('#hErr').textContent`);
      check('Sanctum signs in to the church’s hub as the media team', f === `Connected to ${page}as media@example.org`, f);
      const sess = fs.readFileSync(path.join(TMP, 'hub-session.json'), 'utf8');
      check('…and keeps the sign-in beside the library (not in backups), never the password', !sess.includes('team-pass-1') && JSON.parse(sess).refresh && !fs.readdirSync(path.join(TMP, 'SanctumData')).includes('hub-session.json'));
      await shot(op, '60a-settings-hub');
      await js(`closeModal()`);

      // a pastor joins with the church's code and sends things, as the hub page does
      const code = (await hs.db.query('select team_code from hub_settings where id = 1')).rows[0].team_code;
      const H = { apikey: hs.key, 'Content-Type': 'application/json' };
      const anon = await (await fetch(hs.url + '/auth/v1/signup', { method: 'POST', headers: H, body: '{}' })).json();
      const AH = { ...H, Authorization: 'Bearer ' + anon.access_token };
      const joined = await (await fetch(hs.url + '/rest/v1/rpc/hub_join', { method: 'POST', headers: AH, body: JSON.stringify({ code, your_name: 'Pastor John' }) })).json();
      check('a pastor joins the hub with the church’s code', joined?.ok === true, JSON.stringify(joined));
      const sunday = new Date(Date.now() + ((7 - new Date().getDay()) % 7 || 7) * 864e5).toISOString().slice(0, 10);
      const sendIt = async (row, file) => {
        row.id = require('crypto').randomUUID();
        if (file) {
          const body = fs.readFileSync(file);
          row.file_path = `${anon.user.id}/${row.id}${path.extname(file).toLowerCase()}`;
          row.file_size = body.length;
          const up = await fetch(`${hs.url}/storage/v1/object/hub/${row.file_path}`, { method: 'POST', headers: { apikey: hs.key, Authorization: 'Bearer ' + anon.access_token }, body });
          if (!up.ok) throw new Error('upload: ' + (await up.text()));
        }
        const r = await fetch(hs.url + '/rest/v1/hub_items', { method: 'POST', headers: AH, body: JSON.stringify({ service_date: sunday, ...row }) });
        if (!r.ok) throw new Error('send: ' + (await r.text()));
        return row;
      };
      const flyer = await sendIt({ kind: 'flyer', title: 'Youth picnic flyer', file_name: `${sunday} Flyer - Youth picnic flyer (Pastor John).jpg`, note: 'Before the sermon, please.' }, path.join(TMP, 'Sunset hills.jpg'));
      const deck = await sendIt({ kind: 'presentation', title: 'Advent week 3', file_name: `${sunday} Slides - Advent week 3 (Pastor John).pdf` }, path.join(TMP, 'deck.pdf'));
      const song = await sendIt({ kind: 'lyrics', title: 'Hub Test Hymn', author: 'A. Writer', ccli: '1234567', lyrics: 'Verse 1\nWords that came from the hub\nSent from a phone\n\nChorus\nSing it out' });
      fs.writeFileSync(path.join(TMP, 'order.docx'), 'not really a word file');
      const other = await sendIt({ kind: 'other', title: 'Order of service', file_name: `${sunday} File - Order of service (Pastor John).docx` }, path.join(TMP, 'order.docx'));
      await js(`hubRefresh()`);
      await wait(1200);
      f = await js(`$('#hubCount').textContent`);
      check('the Hub button counts what’s waiting', f === '4', f);
      await js(`$('#btnHub').click()`);
      await wait(1600);
      f = await js(`$$('.hub-row').map((r) => r.querySelector('.nm').textContent + ' [' + $$('.hub-acts .btn', r).map((b) => b.textContent.trim()).join(', ') + ']').join(' | ')`);
      check(
        'the inbox shows what was sent, each with where it goes in Sanctum',
        ['Flyer - Youth picnic flyer (Pastor John).jpg [Add to Media, Save…]', 'Slides - Advent week 3 (Pastor John).pdf [Add to Slides, Save…]', 'Hub Test Hymn [Add to Songs]', 'File - Order of service (Pastor John).docx [Save…]'].every((x) => f.includes(x)),
        f
      );
      f = await js(`$('.hub-group').textContent + ' | ' + $('#hbFolder').value + ' | ' + $('#hbTake').checked + ' | ' + ($('.hub-note')?.textContent || '')`);
      check('…under its Sunday, with the note; photos go to a folder for that Sunday and things leave the hub once added', f === `${await js(`hubDay('${sunday}')`)} | +date | true | Before the sermon, please.`, f);
      await shot(op, '60b-hub-inbox');
      const row = (t) => `$$('.hub-row').find((r) => r.textContent.includes(${JSON.stringify(t)}))`;
      const inHub = async (id) => (await hs.db.query('select status from hub_items where id = $1', [id])).rows[0]?.status || 'gone';

      await js(`${row('Youth picnic')}.querySelector('[data-a=add]').click()`);
      await wait(2500);
      f = await js(`(() => { const m = S.lib.media.find((x) => x.name.includes('Youth picnic flyer')); return m ? folderById(m.folder)?.name + ' | ' + m.name : 'none'; })()`);
      check('Add to Media: the flyer goes into a Media folder named for its Sunday', f === `${await js(`hubDay('${sunday}')`)} | ${sunday} Flyer - Youth picnic flyer (Pastor John)`, f);
      check('…and is taken out of the hub, file and all', (await inHub(flyer.id)) === 'gone' && !hs.files.has(flyer.file_path) && !fs.readdirSync(path.join(TMP, 'SanctumData', 'hub')).some((n) => n.includes('Youth')));

      await js(`${row('Advent week 3')}.querySelector('[data-a=add]').click()`);
      await wait(3500);
      f = await js(`(() => { const p = S.lib.presentations.find((x) => x.name.includes('Advent week 3')); return p ? p.slides.length + ' | ' + String(p.source).includes('/hub/') : 'none'; })()`);
      check('Add to Slides: the PDF comes in as slides, its file kept in the library', f === '2 | true', f);
      check('…and is taken out of the hub', (await inHub(deck.id)) === 'gone');

      await js(`$('#hbTake').click()`);
      await wait(300);
      await js(`${row('Hub Test Hymn')}.querySelector('[data-a=add]').click()`);
      await wait(1500);
      f = await js(`(() => { const s = S.lib.songs.find((x) => x.title === 'Hub Test Hymn'); return s ? [s.author, s.ccli, s.lyrics.split('\\n')[1]].join(' | ') : 'none'; })()`);
      check('Add to Songs: pasted lyrics become a song, with its author and CCLI number', f === 'A. Writer | 1234567 | Words that came from the hub', f);
      check('…and with “take things out” off, it stays in the hub, marked done', (await inHub(song.id)) === 'done');

      const saveDir = path.join(TMP, 'saved-from-hub');
      fs.mkdirSync(saveDir);
      await js(`self.__hubSaveTo = ${JSON.stringify(saveDir)}; ${row('Order of service')}.querySelector('[data-a=save]').click()`);
      await wait(1500);
      f = fs.readdirSync(saveDir).join(', ');
      check('Save… puts a file that isn’t for Songs, Slides or Media in a folder, under its proper name', f === `${sunday} File - Order of service (Pastor John).docx` && fs.readFileSync(path.join(saveDir, f), 'utf8') === 'not really a word file', f);
      f = await js(`$('#hubCount').textContent + ' | ' + $$('.hub-row').length`);
      check('…and the inbox empties as things are dealt with', f === ' | 0', f);
      await js(`$('#hbFilter [data-f=done]').click()`);
      await wait(300);
      await js(`${row('Hub Test Hymn')}.querySelector('[data-a=del]').click()`);
      await wait(400);
      await js(`$$('.confirm-back footer .btn').find((b) => b.textContent.trim() === 'Delete').click()`);
      await wait(1200);
      check('Delete takes things out of the hub for good', (await inHub(song.id)) === 'gone' && (await inHub(other.id)) === 'done');
      await js(`$('#hbTake').click(); closeModal()`);

      await js(`openSettings('hub')`);
      await wait(800);
      await js(`$('#hOut').click()`);
      await wait(800);
      check('signing out forgets the sign-in', !fs.existsSync(path.join(TMP, 'hub-session.json')) && (await js(`!!$('#hPage')`)));
      await js(`$('#hPage').value = ${JSON.stringify(page)}; $('#hEmail').value = 'someone@example.org'; $('#hPass').value = 'other-pass-1'; $('#hGo').click()`);
      await wait(1500);
      f = await js(`$('#hErr').textContent`);
      check('an account that isn’t on the media team can’t bring things in', /isn’t on the media team/.test(f) && !fs.existsSync(path.join(TMP, 'hub-session.json')), f);
      await js(`closeModal()`);
      await hs.close();
    }
    // ---- The name caption's design
    await js(`setSetting({ stream: { ...streamCfg(), strapLook: 'duo', strapPlace: 'br', strapSize: 'l', strapAccent: '#38bdf8', strapFont: fontCss('Oswald') } }); showStrap(personById('p1'))`);
    await wait(1400);
    f = await vJs(`(() => { const s = document.querySelector('.sv-strap:not(.out)'); if (!s) return null; const r = s.getBoundingClientRect(); return [s.classList.contains('look-duo'), r.left > innerWidth / 2, getComputedStyle(s.querySelector('.sv-strap-role')).backgroundColor, getComputedStyle(s).fontFamily.split(',')[0].replace(/["']/g, '')].join(' | '); })()`);
    check('the name caption’s design can be changed (two-tone, lower right, own accent and font)', f === 'true | true | rgb(56, 189, 248) | Oswald', f);
    await shot(vmix, '54-stream-caption-design');
    await js(`openSettings('names')`);
    await wait(900);
    await js(`$('#nWithBar').click()`);
    await wait(900);
    await shot(op, '53-settings-names');
    await js(`closeModal(); hideStrap()`);

    // ---- Settings → General: how slides come in
    await js(`openSettings('general')`);
    await wait(700);
    await js(`$$('#sTx .tx-card').find(b => b.dataset.v === 'rise').click()`);
    await wait(500);
    check('the slide animation can be changed', (await js(`S.settings.transition`)) === 'rise');
    await shot(op, '42-settings-animation');
    await js(`$$('#sLook button').find((b) => b.dataset.v === 'light').click()`);
    await wait(800);
    f = await js(`matchMedia('(prefers-color-scheme: light)').matches + ' | ' + getComputedStyle(document.body).color + ' | ' + S.settings.look`);
    check('the console has a light look', f === 'true | rgb(21, 26, 35) | light', f);
    await shot(op, '55-settings-light');
    await js(`closeModal()`);
    await wait(400);
    await js(`setMode('bible')`);
    await wait(500);
    await shot(op, '56-console-light-bible');
    await cmd('mode:songs', 500);
    await shot(op, '57-console-light-songs');
    await js(`setLook('dark')`);
    await wait(600);
    check('…and back to dark', (await js(`matchMedia('(prefers-color-scheme: dark)').matches && S.settings.look === 'dark'`)) === true);

    await cmd('palette', 400);
    await js(`$('#palIn').value='grace'; $('#palIn').dispatchEvent(new Event('input'))`);
    await wait(500);
    await shot(op, '19-palette');
    await js(`$('#paletteRoot').innerHTML=''`);
    vmix.destroy();

    // ---- Updates: a newer version on GitHub shows as a notice (the stand-in says 9.9.0)
    f = await js(`S.update.status + ' ' + S.update.latest + ' | ' + !$('#btnUpdate').classList.contains('hidden') + ' | ' + $('#btnUpdate').textContent.trim()`);
    check('a newer version on GitHub shows in the toolbar', f === 'available 9.9.0 | true | Update 9.9.0', f);
    await js(`openSettings('updates')`);
    await wait(600);
    f = await js(`$('#uStatus').textContent.trim() + ' | ' + ($('#uGo')?.textContent.trim() || '') + ' | ' + ($('.upd-notes')?.textContent.includes('Faster lyrics') || false)`);
    const getIt = UPD.dmg ? 'Download — installs when you close Sanctum' : 'Open the download page';
    check('Settings → Updates says what is new and how to get it', new RegExp(`^Sanctum 9\\.9\\.0 is available\\. You have \\d+\\.\\d+\\.\\d+\\. \\| ${getIt} \\| true$`).test(f), f);
    await shot(op, '58-settings-updates');
    if (UPD.dmg) {
      // On a Mac, Sanctum downloads the new version itself (no trip to GitHub) and checks it before installing.
      const until = async (expr, ms = 20000) => {
        for (const t = Date.now(); Date.now() - t < ms; await wait(200)) if (await js(expr)) return true;
        return false;
      };
      const updDir = path.join(app.getPath('temp'), 'sanctum-update');
      fs.rmSync(updDir, { recursive: true, force: true });
      UPD.corrupt = true;
      await js(`$('#uGo').click()`);
      await until(`S.update.status === 'error'`);
      f = await js(`S.update.status + ' | ' + S.update.error`);
      check('a damaged update download is caught by its checksum', f === 'error | The download was damaged. Try again.', f);
      UPD.corrupt = false;
      await js(`api.updates.check()`);
      await until(`S.update.status === 'available' && !!$('#uGo')`);
      await js(`$('#uGo').click()`);
      await until(`S.update.status === 'ready'`);
      f = await js(`S.update.status + ' | ' + $('#btnUpdate').textContent.trim() + ' | ' + ($('#uNow')?.textContent.trim() || '') + ' | ' + $('#uStatus').textContent.trim()`);
      check('Download gets the new version inside Sanctum', f === 'ready | Update ready | Restart and install now | Sanctum 9.9.0 is ready. It installs when you close Sanctum, or now if you restart.', f);
      await shot(op, '58a-settings-update-ready');
      // The swap, as it runs once Sanctum has closed: here for the stand-in Sanctum.app, after a process that has ended.
      const ended = require('child_process').spawnSync('true').pid;
      const how = require('../src/main/updates').installNow({ pid: ended, reopen: false });
      const log = path.join(updDir, 'install.log');
      for (const t = Date.now(); Date.now() - t < 30000 && !/installed|could not/.test(fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : ''); ) await wait(250);
      const ver = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : 'none');
      f = [how, ver(path.join(UPD.target, 'Contents/Resources/version.txt')), fs.readdirSync(path.dirname(UPD.target)).join(','), fs.existsSync(path.join(updDir, 'Sanctum-9.9.0-mac.dmg'))].join(' | ');
      const swapped = f === 'installing | 9.9.0 | Sanctum.app | false';
      check('…and puts it in place of the old Sanctum.app when Sanctum closes', swapped, swapped ? f : f + '\n' + ver(log));
    }
    await js(`closeModal()`);

    // ---- Removing Sanctum from this computer
    await js(`openSettings('data')`);
    await wait(700);
    f = await js(`$('#btnUninstall').disabled + ' | ' + $('#unText').textContent`);
    check('a copy that is not installed can’t uninstall itself, and says so', /^true \| Only an installed copy/.test(f), f);
    await js(`$('#btnUninstall').scrollIntoView()`);
    await wait(200);
    await shot(op, '59-settings-uninstall');
    await js(`closeModal()`);
    const fakeApp = path.join(TMP, 'Sanctum.app');
    fs.mkdirSync(fakeApp);
    const plans = await js(`Promise.all([false, true].map((removeLibrary) => api.uninstall.run({ dryRun: true, removeLibrary, testBundle: ${JSON.stringify(fakeApp)} })))`);
    f = plans.map((r) => r.how + ': ' + (r.trash || []).map((x) => (x === fakeApp ? 'app' : x === TMP ? 'library' : x)).join(' + ')).join(' | ');
    check('on a Mac, uninstalling moves the app to the Trash, and the library only when asked', f === 'trash: app | trash: app + library', f);
    f = await js(`(async () => {
      const p = confirmDialog({ title: 'Uninstall Sanctum?', message: 'm', check: 'Also delete my library', ok: 'Move to the Trash', danger: true, enterOk: false });
      await new Promise((r) => setTimeout(r, 60));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await new Promise((r) => setTimeout(r, 60));
      const open = !!$('.confirm-back');
      $('#confirmCheck').click();
      $$('.confirm-back footer .btn')[1].click();
      return open + ' | ' + JSON.stringify(await p);
    })()`);
    check('the uninstall question has its own tick box, and Enter alone doesn’t confirm it', f === 'true | {"checked":true}', f);

    // ---- Find a song online: search by name or artist, and the song builds itself
    await js(`openSongFinder('morning light')`);
    await wait(1400);
    f = await js(`[$$('.sf-row').length, $$('.sf-order kbd').map((k) => k.textContent).join(' '), $$('.sf-part .tag').map((t) => t.textContent).join(', ')].join(' | ')`);
    check('Find a song online lists songs with words, and splits one into verses, chorus and bridge', f === '1 | V1 C V2 C B C | Verse 1, Chorus, Verse 2, Bridge', f);
    await shot(op, '58b-find-song-online');
    await js(`[...$$('.modal footer .btn')].find((b) => /Add to my songs/.test(b.textContent)).click()`);
    await wait(1000);
    f = await js(`(() => { const s = S.lib.songs.find((x) => x.title === 'Morning Light (Test Song)'); return s ? [s.author, s.arrangement, S.view.songs.item.refId === s.id, S.view.songs.slides.filter((x) => !x.title).map((x) => x.label).join(',')].join(' | ') : null; })()`);
    check('…and adds it to the songs, ready to show', f === 'Sanctum Test Choir | V1 C V2 C B C | true | Verse 1,Chorus,Verse 2,Chorus,Bridge,Chorus', f);
    await js(`openSongFinder('nothing like this')`);
    await wait(1000);
    f = await js(`$('.sf-results').textContent`);
    check('…and says so when nothing is found', /No songs with words found/.test(f), f);
    await js(`closeModal()`);

    // ---- The Mac way on a Mac; the console scales with its window
    if (process.platform === 'darwin') {
      f = await js(`[$('[data-mode="songs"]').title, $('#btnQuick').title, $('#cueGo').title].join(' | ')`);
      check('shortcuts read the Mac way on a Mac', f === 'Songs (⌘1) | Make a slide right now (⇧⌘N) | Show it on the projector (Return)', f);
    }
    const opSize = op.getSize();
    op.setContentSize(1000, 600);
    await wait(700);
    const zSmall = op.webContents.getZoomFactor();
    const fitsWhy = await js(`[document.documentElement.scrollWidth, innerWidth, document.documentElement.scrollHeight, innerHeight].join(',') + ' ' + [...document.querySelectorAll('body *')].filter((el) => { const b = el.getBoundingClientRect(); return b.width && b.right > innerWidth + 1 && !el.closest('.hidden') && !/blob/.test(el.className); }).slice(0, 6).map((el) => (el.id || String(el.className) || el.tagName).slice(0, 30) + '@' + Math.round(el.getBoundingClientRect().right)).join(' ')`);
    const [sw, iw, sh, ih] = fitsWhy.split(',').map(Number);
    const fits = sw <= iw + 1 && sh <= ih + 1;
    op.setSize(opSize[0], opSize[1]);
    await wait(700);
    f = `${zSmall} → ${op.webContents.getZoomFactor()} (page ${fitsWhy})`;
    check('a smaller window shows all of the console, smaller, and grows back', zSmall < 0.75 && fits === true && op.webContents.getZoomFactor() > 0.9, f);

    // ---- Moving to another computer: a full backup, and restoring it (last: the app would restart here)
    const usb = path.join(TMP, 'usb');
    fs.mkdirSync(usb);
    const bk = await js(`api.backup.full(${JSON.stringify(usb)})`);
    const has = (rel) => !!bk && fs.existsSync(path.join(bk, rel));
    const nMedia = has('media') ? fs.readdirSync(path.join(bk, 'media')).length : 0;
    const nBibles = has('bibles') ? fs.readdirSync(path.join(bk, 'bibles')).length : 0;
    check('a full backup holds the library, settings, photos, videos, their pictures and the Bibles', has('library.json') && has('settings.json') && has('sanctum-backup.json') && has('media/thumbs') && nMedia >= 3 && nBibles >= 2, `${bk && path.basename(bk)}: ${nMedia} in media, ${nBibles} in bibles`);
    f = await js(`api.backup.restore(${JSON.stringify(usb)})`);
    check('a folder that is not a backup is refused', /not a Sanctum backup/.test(f && f.error), JSON.stringify(f));
    await js(`S.lib.songs.push({ id: 'after-backup', title: 'Added after the backup', lyrics: 'x' }); api.lib.save(S.lib)`);
    await wait(300);
    f = await js(`api.backup.restore(${JSON.stringify(bk)})`);
    const lib = (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'library.json'), 'utf8'));
    const nowLib = lib(path.join(TMP, 'SanctumData'));
    check('restoring brings the backup back, and keeps what was there in a folder beside it', !!(f && f.ok) && !nowLib.songs.some((x) => x.id === 'after-backup') && lib(f.kept).songs.some((x) => x.id === 'after-backup') && fs.existsSync(path.join(TMP, 'SanctumData', 'media', 'thumbs')), JSON.stringify(f));
  } catch (e) {
    console.error('SMOKE FAILED', e);
    errors.push(String(e));
  }
  const failed = checks.filter((c) => !c.ok);
  console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`);
  console.log(errors.length ? 'Console errors:\n' + errors.join('\n') : 'No console errors');
  app.exit(errors.length || failed.length ? 1 : 0);
});
