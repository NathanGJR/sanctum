// Quick announcements: `npm run test:announce` (uses throwaway data folders). Four parts run side by side:
//   stream — they never reach anything the live stream can open: the overlay, the portrait overlay and the projector copy
//            are photographed before and during announcements, and all the server sends without a PIN is read and searched
//   room   — how they look and behave on the projector: the timer, black, long ones, other screen shapes, name captions
//   second — a second copy of Sanctum announces on the first one's projector, as a second computer does
//   fit    — Settings > General > Fit the projector changes the projector's picture and nothing that is live
const { spawn } = require('child_process');
if (!process.versions.electron) {
  const parts = ['stream', 'room', 'second', 'fit'].map(
    (part) =>
      new Promise((done) => {
        const child = spawn(require('electron'), [__filename], { env: { ...process.env, ANN_PART: part }, stdio: ['ignore', 'pipe', 'ignore'] });
        let out = '';
        child.stdout.on('data', (c) => (out += c));
        child.on('exit', (code) => (console.log(`\n${part}\n${out.trim()}`), done(code === 0 && /✓/.test(out))));
      })
  );
  Promise.all(parts).then((ok) => {
    console.log(ok.every(Boolean) ? '\nAll passed' : '\nSomething failed');
    process.exit(ok.every(Boolean) ? 0 : 1);
  });
  return;
}
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');

const HELPER = process.env.ANN_ROLE === 'helper';
const PART = process.env.ANN_PART;
const PORT = { stream: 7793, room: 7794, second: 7795, fit: 7796 }[PART];
const PIN = '4821';
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'sanctum-announce-')));
process.env.SANCTUM_SMOKE = '1'; // windows open without stealing keyboard focus
require('../src/main/main.js');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const check = (name, ok, detail = '') => {
  if (!ok) bad++;
  console.log(`${ok ? '✓' : '✗'} ${HELPER ? '[second computer] ' : ''}${name}${detail !== '' ? ' — ' + detail : ''}`);
};
const run = (win, code) => win.webContents.executeJavaScript(code, true);
async function shot(win, name) {
  const img = await win.webContents.capturePage();
  if (name) fs.writeFileSync(path.join(OUT, `announce-${name}.png`), img.toPNG());
  return img.toBitmap();
}
/** How much of two pictures differs (0 = the same). */
function differ(a, b) {
  if (a.length !== b.length) return 1;
  let n = 0;
  for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++;
  return n / (a.length / 4);
}
const errors = [];
const watch = (win, label) => win.webContents.on('console-message', (e) => (e.level === 'error' || e.level === 3) && errors.push(`[${label}] ${e.message}`));

/** Everything an address of the web server sends, from now on. */
function listen(pathname) {
  const log = { path: pathname, text: '' };
  http.get({ host: '127.0.0.1', port: PORT, path: pathname }, (res) => res.on('data', (c) => (log.text += c)));
  return log;
}
async function page(url, w, h) {
  const win = new BrowserWindow({ width: w, height: h, useContentSize: true, show: false, transparent: true, frame: false, webPreferences: { offscreen: false, backgroundThrottling: false } });
  watch(win, url);
  await win.loadURL(`http://127.0.0.1:${PORT}${url}`);
  return win;
}
/** Types in the announcement box as a person would, and presses Enter. */
const announce = (win, chip, words) =>
  run(
    win,
    `(async () => {
      if (!$('.ann-pop')) openAnnounce();
      await new Promise((r) => setTimeout(r, 60));
      const inp = $('#apText');
      if (${JSON.stringify(chip)}) $('.ann-pop [data-k="${chip}"]').click(); else inp.value = '';
      inp.value += ${JSON.stringify(words)};
      inp.dispatchEvent(new Event('input'));
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await new Promise((r) => setTimeout(r, 900));
      return { hint: $('#apHint').textContent, left: inp.value, up: annNow()?.text || null };
    })()`
  );

const SONG = '[Verse 1]\\nLantern on the garden wall\\nCarry colour through the hall\\nSeven windows, open wide\\nLet the morning come inside\\n\\n[Chorus]\\nRing the copper bell again\\nRing it over field and glen';

/** The main computer: the stream, the phone remote and the stage display on, and a song on the projector. Returns the projector window. */
async function setUp(op) {
  await run(op, `setSetting({ stream: { ...streamCfg(), enabled: true, port: ${PORT}, lyrics: 'lower' }, remote: { enabled: true, pin: '${PIN}' }, stage: { enabled: true } }); 1`);
  await wait(900);
  if (PART === 'room') {
    // Shown with the projector off: it says so, and nothing is kept to appear later
    const off = await announce(op, 'car', 'Test Wagon OFF 000');
    check('with the projector off it says so and keeps the words', /projector is off/i.test(off.hint) && !off.up && /OFF 000/.test(off.left), off.hint);
    await run(op, 'closePop()');
  }
  await run(op, `(async () => {
    const song = { id: uid(), title: 'Test Song', author: '', lyrics: '${SONG}', themeId: null };
    for (const t of S.lib.themes) t.bg = 'builtin:ocean'; // one that holds still, so the pictures can be compared
    S.lib.songs.push(song);
    await api.output.open($('#displaySel').value);
    await new Promise((r) => setTimeout(r, 1200));
    setMode('songs');
    await goLive({ type: 'song', refId: song.id }, 1);
  })()`);
  await wait(1200);
  const out = BrowserWindow.getAllWindows().find((w) => /output\.html/.test(w.webContents.getURL()));
  watch(out, 'projector');
  const words = await run(out, `document.querySelector('#host').innerText`);
  check('the song is on the projector', /Lantern/.test(words));
  return out;
}

async function streamPart(op) {
  const out = await setUp(op);
  // What vMix can open, and everything that is sent without a PIN
  const logs = ['/events', '/events?team=1', '/stage/events?id=abcdef12&name=Pulpit'].map(listen);
  const pages = { overlay: await page('/overlay', 1280, 720), portrait: await page('/overlay?shape=portrait', 540, 960), copy: await page('/full', 1280, 720), stage: await page('/stage', 900, 600) };
  await wait(1500);
  const seen = async (tag) => Object.fromEntries(await Promise.all(Object.entries(pages).map(async ([k, w]) => [k, await shot(w, tag && `${k}-${tag}`)])));
  const STREAM = ['overlay', 'portrait', 'copy'];
  const before = await seen('before');
  const again = await seen();
  check('(the stream pages hold still between two pictures)', STREAM.every((k) => differ(before[k], again[k]) === 0));
  const projBefore = await shot(out, 'projector-before');

  // 1. A bar at the top, while the song is live on the projector and the stream
  const half = await announce(op, 'car', '');
  check('a chip with nothing after it waits for the details', !half.up && /plate/.test(half.hint), half.hint);
  const car = await announce(op, 'car', 'Silver Test Wagon, ZZTEST 482');
  check('Enter shows it', car.up === 'Please move your car: Silver Test Wagon, ZZTEST 482' && car.left === '');
  const text = await run(out, `document.querySelector('#announce').innerText`);
  check('it is on the projector, as a heading and the car', /Please move your car/.test(text) && /ZZTEST 482/.test(text));
  const clear = await run(out, `(() => { const a = document.querySelector('.ann').getBoundingClientRect(); const w = document.querySelector('#host .lyric-body').getBoundingClientRect(); return { bar: Math.round(a.bottom), words: Math.round(w.top), inside: w.bottom <= innerHeight }; })()`);
  check('the bar does not cover the words', clear.words >= clear.bar && clear.inside, JSON.stringify(clear));
  await shot(out, 'projector-top');
  await shot(op, 'console-box');
  check('the projector picture changed', differ(projBefore, await shot(out)) > 0.05);
  let during = await seen('during');
  for (const k of STREAM) check(`stream ${k}: exactly the same picture`, differ(before[k], during[k]) === 0, `${(differ(before[k], during[k]) * 100).toFixed(3)}% changed`);
  check('the console’s Stream preview does not show it', await run(op, `(setPreviewTab('stream'), !/ZZTEST/.test($('#streamPreview').innerText))`));
  check('the console’s Projector preview shows it', await run(op, `(setPreviewTab('proj'), /ZZTEST/.test($('#livePreview').innerText))`));

  // 2. The stream shows the whole slide ("Full"), and the announcement fills the projector
  await run(op, `(setStreamMode('full'), 1)`);
  await wait(900);
  await run(op, `($('#apPlace [data-v="full"]').click(), 1)`);
  const fullBefore = await seen();
  await announce(op, '', 'ZZTEST full screen, please see an usher');
  await shot(out, 'projector-full');
  during = await seen('during-full');
  for (const k of STREAM) check(`stream on Full, ${k}: exactly the same picture`, differ(fullBefore[k], during[k]) === 0);
  // 3. The words change while one is up
  await run(op, `(async () => { closePop(); await step(1); })()`);
  await wait(900);
  for (const k of STREAM) check(`next slide during one, ${k}: no announcement`, !/ZZTEST/i.test(await run(pages[k], 'document.body.innerText')) && /copper/i.test(await run(pages[k], 'document.body.innerText')));
  // 4. A stream page opened while one is up
  const late = await page('/full', 640, 360);
  await wait(900);
  check('a stream page opened during one does not get it', !/ZZTEST/i.test(await run(late, 'document.documentElement.outerHTML')));
  late.destroy();

  // Nothing at all of any of them in what goes out without the PIN
  await run(op, `showAnnounce('ZZTEST with a name up', { place: 'bottom', secs: 0 }); showStrap({ id: 'p1', name: 'Test Person', role: 'Testing' })`);
  await wait(700);
  for (const l of logs) check(`${l.path.split('?')[0]}${/team/.test(l.path) ? ' (a second computer’s picture)' : ''} never had a word of it`, l.text.length > 200 && /Test Person|Pulpit|Test Song/.test(l.text) && !/ZZTEST|announce/i.test(l.text), `${l.text.length} characters read`);
  const html = fs.readFileSync(path.join(__dirname, '../src/renderer/stream.html'), 'utf8');
  check('the stream page has no announcement code', !/announce/i.test(html));
}

async function roomPart(op) {
  const out = await setUp(op);
  const box = (sel) => run(out, `(() => { const r = document.querySelector('${sel}').getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }; })()`);
  // A name caption, then a bar at the bottom: the caption moves up out of its way, and goes back after
  await run(op, `showStrap({ id: 'p1', name: 'Test Person', role: 'Testing' }, { quiet: true })`);
  await wait(900);
  const nameAt = await box('#names .sv-strap');
  await run(op, `showAnnounce('Please move your car: ZZTEST name', { place: 'bottom', secs: 0 }).ok`);
  await wait(900);
  const nameUp = await box('#names .sv-strap');
  const bar = await box('.ann');
  check('a bar at the bottom does not cover a name caption', nameUp.bottom <= bar.top, `${nameUp.bottom} above ${bar.top}`);
  await shot(out, 'projector-name');
  await run(op, 'hideAnnounce()');
  await wait(900);
  check('the caption goes back to its place', JSON.stringify(await box('#names .sv-strap')) === JSON.stringify(nameAt));
  await run(op, 'hideStrap()');
  // A designed slide with its title at the very top: all of it stays in view under the bar
  await run(op, `api.live.set({ kind: 'live', content: { kind: 'design', doc: { bg: '#24344f', els: [{ id: 'a', type: 'text', x: 100, y: 10, w: 1700, h: 120, html: 'Title at the top', size: 90, color: '#ffffff', align: 'left' }, { id: 'b', type: 'text', x: 100, y: 940, w: 1700, h: 120, html: 'Last line', size: 90, color: '#ffffff', align: 'left' }] } } })`);
  await run(op, `showAnnounce('Please move your car: ZZTEST slide', { place: 'top', secs: 0 }).ok`);
  await wait(1100);
  const slide = await box('.design-fit');
  const over = await box('.ann');
  check('a slide moves under the bar, all of it in view', Math.abs(slide.top - over.bottom) <= 2 && slide.bottom <= (await run(out, 'innerHeight')) + 1, `slide ${slide.top}–${slide.bottom}, bar to ${over.bottom}`);
  await shot(out, 'projector-slide');
  await run(op, 'hideAnnounce(); pushLive()');
  await wait(700);

  // Black, the timer, the projector going off
  await run(op, `showAnnounce('ZZTEST before black', { secs: 0 }).ok`);
  await run(op, `toggle('black')`);
  await wait(800);
  check('Black takes it down', await run(op, '!S.announce') && !/ZZTEST/.test(await run(out, `document.querySelector('#announce').innerText`)));
  await run(op, `showAnnounce('ZZTEST over black', { place: 'bottom', secs: 2 }).ok`);
  await wait(800);
  check('one sent on a black screen shows over it', /ZZTEST/.test(await run(out, `document.querySelector('#announce').innerText`)));
  await shot(out, 'projector-black');
  await wait(2200);
  check('it goes away by itself', await run(op, '!S.announce && $("#annRow").classList.contains("hidden")') && !(await run(out, `document.querySelector('#announce').innerText`)));
  check('the words go back to their place', (await run(out, `getComputedStyle(document.querySelector('#host .stage-content > .layer')).transform`)) === 'none');
  await run(op, `toggle('black')`);
  const long = 'ZZTEST ' + 'a longer announcement that still has to fit in the bar without running off the edge of the picture '.repeat(2);
  await run(op, `showAnnounce(${JSON.stringify(long)}, { place: 'bottom', secs: 0 }).ok`);
  await wait(900);
  const fit = await run(out, `(() => { const n = document.querySelector('.ann'); const b = n.querySelector('.ann-b'); return { lines: Math.round(b.offsetHeight / (parseFloat(b.style.fontSize) * 1.16)), over: b.scrollWidth > b.clientWidth + 1, size: b.style.fontSize }; })()`);
  check('a long one fits the bar', fit.lines <= 3 && !fit.over, JSON.stringify(fit));
  await shot(out, 'projector-long');
  // A squarer screen (4:3): the bar still sits on the screen's own edge, and the words still clear it
  out.setAspectRatio(0);
  out.setContentSize(960, 720);
  await run(op, `showAnnounce('Please move your car: ZZTEST 4 by 3', { place: 'top', secs: 0 }).ok`);
  await wait(900);
  const sq = await run(out, `(() => { const a = document.querySelector('.ann').getBoundingClientRect(); const w = document.querySelector('#host .lyric-body').getBoundingClientRect(); return { top: a.top, left: a.left, right: a.right - innerWidth, clear: Math.round(w.top - a.bottom) }; })()`);
  check('on a 4:3 screen the bar reaches the edges and clears the words', Math.abs(sq.top) < 1 && Math.abs(sq.left) < 1 && Math.abs(sq.right) < 1 && sq.clear > 0, JSON.stringify(sq));
  await shot(out, 'projector-4by3');
  await run(op, 'hideAnnounce()');

  // Projector switched off with one up
  await run(op, `showAnnounce('ZZTEST last', { secs: 0 }).ok`);
  await run(op, 'api.output.close()');
  await wait(600);
  check('switching the projector off ends it', await run(op, '!S.announce'));
}

async function fitPart(op) {
  const out = await setUp(op);
  const logs = ['/events', '/stage/events?id=abcdef13&name=Pulpit'].map(listen);
  const overlay = await page('/overlay', 1280, 720);
  await wait(1200);
  const sizes = logs.map((l) => l.text.length);
  const before = await shot(overlay);
  const drag = (side, v) => run(op, `(() => { const r = $('[data-fit="${side}"]'); r.value = ${v}; r.dispatchEvent(new Event('input')); })()`);
  const area = () => run(out, `(() => { const r = document.querySelector('#screen').getBoundingClientRect(); const pc = (v, of) => Math.round((v / of) * 1000) / 10; return [pc(r.left, innerWidth), pc(innerWidth - r.right, innerWidth), pc(r.top, innerHeight), pc(innerHeight - r.bottom, innerHeight)].join(' '); })()`);
  const framed = () => run(out, `document.querySelector('#guide').classList.contains('on')`);
  await run(op, `window.liveWas = S.live; openSettings('general')`);
  await run(out, `window.changes = 0; new MutationObserver((l) => (window.changes += l.filter((m) => m.addedNodes.length).length)).observe(document.querySelector('#host'), { childList: true, subtree: true })`);
  await drag('all', 10);
  await wait(400);
  check('All sides brings every side in', (await area()) === '10 10 10 10', await area());
  await drag('r', 20);
  await wait(500);
  check('Right brings in only the right', (await area()) === '10 20 10 10', await area());
  check('no yellow frame over a live song', !(await framed()));
  check('the live song was not built again', (await run(op, 'S.live === window.liveWas')) && (await run(out, 'window.changes')) === 0);
  check('nothing was sent to the stream or the stage display', logs.every((l, i) => l.text.length === sizes[i] && sizes[i] > 200), sizes.join(', ') + ' characters before and after');
  check('the stream picture is exactly the same', differ(before, await shot(overlay)) === 0);
  await shot(out, 'fit-projector');
  await op.webContents.executeJavaScript(`$('[data-fit="all"]').closest('fieldset').scrollIntoView({ block: 'center' })`);
  await wait(300);
  await shot(op, 'fit-settings');
  // Another setting saved afterwards, and the projector off and on again: the fit stays
  await run(op, `setSetting({ transitionMs: 200 })`);
  await wait(500);
  await run(op, 'api.output.close()');
  await wait(500);
  await run(op, `api.output.open($('#displaySel').value)`);
  await wait(1500);
  const again = BrowserWindow.getAllWindows().find((w) => /output\.html/.test(w.webContents.getURL()));
  const kept = await run(again, `document.querySelector('#screen').style.inset`);
  check('the fit is kept when the projector is switched off and on', kept === '10% 20% 10% 10%', kept);
  await run(op, `api.live.set({ content: null })`);
  await wait(200);
  await run(op, `$('#sFitReset').click()`);
  await wait(400);
  check('Use the whole screen puts it back, with the frame when nothing is live', await run(again, `parseFloat(document.querySelector('#screen').style.inset) === 0 && document.querySelector('#guide').classList.contains('on')`));
}

async function secondPart(op) {
  const out = await setUp(op);
  const open = listen('/events');
  const child = spawn(process.execPath, [__filename], { env: { ...process.env, ANN_ROLE: 'helper' }, stdio: ['ignore', 'pipe', 'inherit'] });
  let log = '';
  let peak = '';
  child.stdout.on('data', (c) => {
    log += c;
    process.stdout.write(c);
  });
  const until = Date.now() + 25000;
  while (child.exitCode === null && Date.now() < until) {
    const t = await run(out, `document.querySelector('#announce').innerText`);
    if (/HELPER/.test(t)) {
      if (!peak) await wait(700), await shot(op, 'console-from-helper');
      peak = t;
    }
    await wait(150);
  }
  if (child.exitCode === null) child.kill();
  check('the second computer’s announcement was on this projector', /HELPER 77/.test(peak));
  check('the second computer took it down', await run(op, '!S.announce'));
  bad += (log.match(/✗/g) || []).length;
  check('and its stream never had a word of it', open.text.length > 200 && !/HELPER|announce/i.test(open.text), `${open.text.length} characters read`);
}

async function helper(op) {
  await run(op, `teamConnect({ host: '127.0.0.1', port: ${PORT}, pin: '${PIN}' }, { quiet: true })`);
  await wait(1800);
  check('the Main tab is open', (await run(op, 'S.mode')) === 'main');
  const r = await announce(op, 'parent', 'HELPER 77');
  check('it announces on the main computer', /HELPER 77/.test(r.up || ''), r.hint || r.up);
  await wait(500);
  check('it shows over the picture of the main projector', await run(op, `/HELPER 77/.test($('#mvMirror').innerText) && !$('#mvAnn').classList.contains('hidden')`));
  await shot(op, 'second-computer');
  check('not over the picture of its stream', await run(op, `(closePop(), MV.pv = 'stream', mvFrame(), new Promise((r) => setTimeout(() => r(!/HELPER/.test($('#mvMirror').innerText)), 700)))`));
  await run(op, `$('#mvAnnStop').click()`);
  await wait(700);
  check('Take down works from here', await run(op, `annNow() === null && $('#mvAnn').classList.contains('hidden')`));
  // A main computer that has not been updated yet
  const old = await run(op, `(async () => { delete TEAM.remote.announce; return (await annSend('x')).error; })()`);
  check('an older main computer: it says to update it', /Update Sanctum/.test(old), old);
}

app.whenReady().then(async () => {
  try {
    await wait(2600);
    const op = BrowserWindow.getAllWindows().find((w) => /operator\.html/.test(w.webContents.getURL()));
    op.setFocusable(false);
    op.showInactive();
    watch(op, 'console');
    await (HELPER ? helper : { stream: streamPart, room: roomPart, second: secondPart, fit: fitPart }[PART])(op);
    check('no errors in the pages', !errors.length, errors.slice(0, 3).join(' | '));
  } catch (e) {
    check('ran to the end', false, e.stack);
  }
  app.exit(bad ? 1 : 0);
});
