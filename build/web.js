// Builds Sanctum for a web browser into dist/web: `npm run web`.
// The console and the projector are the desktop app's own pages (src/renderer); build/web/web-api.js stands in
// for the desktop side. The result is a folder of static files that any web host can serve, such as a claude.ai
// artifact or GitHub Pages: index.html is the console, output.html the projector, bibles/ the KJV and WEB.
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const OUT = path.join(ROOT, 'dist', 'web');
const CACHE = path.join(ROOT, 'dist', '.web-cache');
const pkg = require('../package.json');
const read = (p) => fs.readFileSync(p, 'utf8');
const write = (rel, text) => {
  fs.mkdirSync(path.dirname(path.join(OUT, rel)), { recursive: true });
  fs.writeFileSync(path.join(OUT, rel), text);
};
/** Replace one exact piece of the app's code; stop if it has changed, so the web build never silently breaks. */
function swap(text, from, to, where) {
  const n = text.split(from).length - 1;
  if (n !== 1) throw new Error(`${where}: expected the text once, found it ${n} times:\n${from.slice(0, 120)}`);
  return text.replace(from, () => to);
}

async function main() {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });

  // ---- what a new copy starts with: the desktop app's own defaults (a sample song, a playlist, settings)
  const store = require(path.join(SRC, 'main/store.js'));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sanctum-web-'));
  store.init(tmp);
  const settings = { ...store.getSettings(), defaultTranslation: 'kjv', updateCheck: false, bibleView: { book: 43, chapter: 3 } };
  const library = store.getLibrary();
  fs.rmSync(tmp, { recursive: true, force: true });

  // ---- two Bibles that come with the page (public domain): a set of well-known chapters, so the page stays small and
  // every verse in it can be checked by eye before it is published. The app downloads whole Bibles.
  const SAMPLE = [
    [1, 1], // Genesis 1
    [19, 23], // Psalm 23
    [19, 91], // Psalm 91
    [23, 53], // Isaiah 53
    [40, 6], // Matthew 6
    [42, 2], // Luke 2
    [43, 3], // John 3
    [43, 14], // John 14
    [45, 8], // Romans 8
    [45, 12], // Romans 12
    [46, 13], // 1 Corinthians 13
    [50, 4], // Philippians 4
  ];
  const bible = require(path.join(SRC, 'main/bible.js'));
  fs.mkdirSync(CACHE, { recursive: true });
  bible.init(CACHE);
  const bibles = [];
  for (const abbr of ['kjv', 'web']) {
    if (!fs.existsSync(path.join(CACHE, abbr + '.json'))) {
      console.log(`Downloading the ${abbr.toUpperCase()}…`);
      await bible.download(abbr, () => {});
    }
    const b = bible.get(abbr);
    // books keep their chapter numbers; a chapter that isn't in the preview is empty
    const books = b.books
      .filter((bk) => SAMPLE.some(([nr]) => nr === bk.nr))
      .map((bk) => ({ ...bk, chapters: bk.chapters.map((verses, i) => (SAMPLE.some(([nr, c]) => nr === bk.nr && c === i + 1) ? verses : [])) }));
    // two words run together in the WEB source
    const fix = (t) => t.replace('momentto', 'moment to').replace('windblows', 'wind blows');
    const fixed = books.map((bk) => ({ ...bk, chapters: bk.chapters.map((ch) => ch.map(fix)) }));
    write(`bibles/${abbr}.json`, JSON.stringify({ ...b, books: fixed }, null, 1));
    bibles.push({ abbr, name: b.name, language: b.language, direction: b.direction, license: 'Public domain', preinstalled: true });
  }

  const download = `https://github.com/${pkg.build.publish[0].owner}/${pkg.build.publish[0].repo}/releases/latest`;
  write('web-defaults.js', `window.SANCTUM_WEB = ${JSON.stringify({ version: pkg.version, download, settings, library, bibles })};\n`);
  for (const f of ['web-api.js', 'web-after.js', 'web.css']) fs.copyFileSync(path.join(__dirname, 'web', f), path.join(OUT, f));

  // ---- the app's own pages and scripts
  const R = (f) => read(path.join(SRC, 'renderer', f));
  for (const f of ['operator.js', 'importers.js', 'pptx-import.js', 'slide-editor.js', 'remote-link.js', 'stage-link.js', 'hub-link.js', 'song-finder.js', 'team-link.js', 'verse-pop.js', 'streamview.js', 'stage.css']) write(f, R(f));
  for (const f of ['books.js', 'streamlayout.js']) write('shared/' + f, read(path.join(SRC, 'shared', f)));

  // photos and videos: from this browser's storage instead of the app's sanctum:// files
  write(
    'render.js',
    swap(
      R('render.js'),
      "const mediaUrl = (file) => MEDIA_BASE + file.split('/').map(encodeURIComponent).join('/');",
      "const mediaUrl = (file) => (window.SANCTUM_MEDIA_URL ? window.SANCTUM_MEDIA_URL(file) : MEDIA_BASE + file.split('/').map(encodeURIComponent).join('/'));",
      'render.js'
    )
  );

  // the light look: the app sets the window's colour scheme; a page can't, so it's a class on <html>
  let css = R('operator.css');
  const start = css.indexOf('@media (prefers-color-scheme: light) {');
  if (start < 0) throw new Error('operator.css: the light look block has moved');
  let depth = 0;
  let end = start;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth++;
    if (css[i] === '}' && --depth === 0) {
      end = i;
      break;
    }
  }
  const inner = css.slice(css.indexOf('{', start) + 1, end).replace(/(^|\})(\s*)([^{}]+?)\s*\{/g, (m, close, ws, sel) => `${close}${ws}${sel.split(',').map((s) => (s.trim() === ':root' ? ':root.light' : ':root.light ' + s.trim())).join(', ')} {`);
  css = css.slice(0, start) + '/* light look (web) */' + inner + css.slice(end + 1);
  write('operator.css', css);

  // fonts: the same font files, from the jsDelivr copy of the npm packages
  write(
    'fonts.css',
    R('fonts.css').replace(/\.\.\/\.\.\/node_modules\/(@fontsource\/[a-z-]+)\//g, (m, name) => {
      const v = require(path.join(ROOT, 'node_modules', name, 'package.json')).version;
      return `https://cdn.jsdelivr.net/npm/${name}@${v}/`;
    })
  );

  // the console page
  let html = R('operator.html').replace(/\.\.\/shared\//g, 'shared/');
  html = swap(
    html,
    '<title>Sanctum</title>',
    `<title>Sanctum web preview</title>
<meta name="claude:search" content="Sanctum, a church presentation and worship app, running in the browser: song lyrics, Bible verses, photos, videos and slides for a projector. Click a slide or verse to preview it and double-click to show it on the projector picture, which opens inside the page and can fill the screen. A dark operator console like EasyWorship, ProPresenter or Holyrics.">
<meta name="viewport" content="width=device-width, initial-scale=1">`,
    'operator.html title'
  );
  html = swap(html, '<link rel="stylesheet" href="operator.css">', '<link rel="stylesheet" href="operator.css">\n<link rel="stylesheet" href="web.css">\n<script src="web-defaults.js"></script>\n<script src="web-api.js"></script>', 'operator.html styles');
  html = swap(html, '<script src="verse-pop.js"></script>', '<script src="verse-pop.js"></script>\n<script src="web-after.js"></script>', 'operator.html scripts');
  write('index.html', html);

  // the projector page
  let out = R('output.html').replace(/\.\.\/shared\//g, 'shared/');
  out = swap(out, '<link rel="stylesheet" href="stage.css">', '<link rel="stylesheet" href="stage.css">\n<script>window.SANCTUM_ROLE = \'output\';</script>\n<script src="web-defaults.js"></script>\n<script src="web-api.js"></script>', 'output.html');
  write('output.html', out);

  const size = (dir) => fs.readdirSync(dir, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(path.join(dir, e.name)) : fs.statSync(path.join(dir, e.name)).size), 0);
  console.log(`✓ Sanctum ${pkg.version} for the web: ${path.relative(ROOT, OUT)} (${(size(OUT) / 1e6).toFixed(1)} MB)`);
}

main().catch((e) => {
  console.error('✗ ' + (e.stack || e));
  process.exit(1);
});
