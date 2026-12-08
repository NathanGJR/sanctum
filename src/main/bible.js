// Bible translations: download from getbible.net (100+ translations, many languages),
// import Zefania XML / OSIS XML / JSON files, and serve compact data to the UI.
const fs = require('fs');
const path = require('path');
const { OSIS_TO_NR, BOOKS } = require('../shared/books');

const CATALOG_URL = 'https://api.getbible.net/v2/translations.json';
let dir = null;
const cache = new Map();

function init(bibleDir) {
  dir = bibleDir;
}

const indexFile = () => path.join(dir, 'index.json');
function readIndex() {
  try {
    return JSON.parse(fs.readFileSync(indexFile(), 'utf8'));
  } catch {
    return {};
  }
}
function writeIndex(idx) {
  fs.writeFileSync(indexFile(), JSON.stringify(idx, null, 2));
}

async function catalog() {
  const cacheFile = path.join(dir, 'catalog.json');
  try {
    const res = await fetch(CATALOG_URL);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const list = Object.values(data).map((t) => ({
      abbr: t.abbreviation,
      name: t.translation,
      language: t.language,
      direction: t.direction,
      license: t.distribution_license,
      url: t.url,
    }));
    list.sort((a, b) => (a.language === 'English' ? -1 : 0) - (b.language === 'English' ? -1 : 0) || a.language.localeCompare(b.language) || a.name.localeCompare(b.name));
    fs.writeFileSync(cacheFile, JSON.stringify(list));
    return list;
  } catch (err) {
    if (fs.existsSync(cacheFile)) return JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    throw new Error('Could not reach the Bible catalog (are you online?) — ' + err.message);
  }
}

function installed() {
  return Object.values(readIndex());
}

function save(compact, meta) {
  fs.writeFileSync(path.join(dir, compact.abbr + '.json'), JSON.stringify(compact));
  const idx = readIndex();
  idx[compact.abbr] = { abbr: compact.abbr, name: compact.name, language: compact.language, direction: compact.direction, ...meta };
  writeIndex(idx);
  cache.set(compact.abbr, compact);
  return idx[compact.abbr];
}

async function download(abbr, onProgress) {
  const url = `https://api.getbible.net/v2/${encodeURIComponent(abbr)}.json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Download failed: HTTP ' + res.status);
  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body.getReader();
  const chunks = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    onProgress(total ? Math.round((got / total) * 100) : -1);
  }
  const raw = JSON.parse(Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8'));
  const compact = {
    abbr: raw.abbreviation || abbr,
    name: raw.translation,
    language: raw.language,
    direction: raw.direction || 'LTR',
    books: raw.books.map((b) => {
      const chapters = [];
      for (const c of b.chapters) {
        const verses = [];
        for (const v of c.verses) verses[v.verse - 1] = cleanText(v.text);
        chapters[c.chapter - 1] = fillHoles(verses);
      }
      return { nr: b.nr, name: b.name, chapters: fillHoles(chapters, []) };
    }),
  };
  return save(compact, { source: 'getbible.net', license: raw.distribution_license });
}

function fillHoles(arr, filler = '') {
  for (let i = 0; i < arr.length; i++) if (arr[i] === undefined) arr[i] = filler;
  return arr;
}
function cleanText(t) {
  return String(t || '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
function decodeEntities(s) {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&');
}

function get(abbr) {
  if (cache.has(abbr)) return cache.get(abbr);
  const file = path.join(dir, abbr + '.json');
  if (!fs.existsSync(file)) return null;
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  cache.set(abbr, data);
  return data;
}

function remove(abbr) {
  const idx = readIndex();
  delete idx[abbr];
  writeIndex(idx);
  cache.delete(abbr);
  fs.rmSync(path.join(dir, abbr + '.json'), { force: true });
  return true;
}

// ---------- Importers ----------
function importFile(file) {
  const text = fs.readFileSync(file, 'utf8');
  const base = path.basename(file, path.extname(file));
  let compact;
  if (/^\s*[\[{]/.test(text)) compact = fromJson(JSON.parse(text), base);
  else if (/<XMLBIBLE/i.test(text)) compact = fromZefania(text, base);
  else if (/<osis/i.test(text)) compact = fromOsis(text, base);
  else throw new Error('Unrecognised Bible file. Supported: Zefania XML, OSIS XML, getbible JSON, or Sanctum JSON.');
  if (!compact.books.length) throw new Error('No books found in that file.');
  return save(compact, { source: 'imported: ' + path.basename(file) });
}

function makeAbbr(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 12) || 'bible' + Date.now();
}

function fromJson(raw, base) {
  // getbible v2 format, or Sanctum compact format
  if (raw.books && raw.books[0] && Array.isArray(raw.books[0].chapters) && Array.isArray(raw.books[0].chapters[0])) {
    return { ...raw, abbr: makeAbbr(raw.abbr || base) };
  }
  if (raw.books && raw.books[0]?.chapters?.[0]?.verses) {
    return {
      abbr: makeAbbr(raw.abbreviation || base),
      name: raw.translation || base,
      language: raw.language || '',
      direction: raw.direction || 'LTR',
      books: raw.books.map((b) => ({
        nr: b.nr,
        name: b.name,
        chapters: b.chapters.map((c) => fillHoles(c.verses.reduce((a, v) => ((a[v.verse - 1] = cleanText(v.text)), a), []))),
      })),
    };
  }
  throw new Error('Unsupported JSON Bible layout.');
}

function fromZefania(xml, base) {
  const name = (/<title>([^<]*)<\/title>/i.exec(xml) || [])[1] || (/biblename="([^"]*)"/i.exec(xml) || [])[1] || base;
  const lang = (/<language>([^<]*)<\/language>/i.exec(xml) || [])[1] || '';
  const books = [];
  const bookRe = /<BIBLEBOOK([^>]*)>([\s\S]*?)<\/BIBLEBOOK>/gi;
  let bm;
  while ((bm = bookRe.exec(xml))) {
    const nr = +((/bnumber="(\d+)"/i.exec(bm[1]) || [])[1] || books.length + 1);
    const bname = decodeEntities((/bname="([^"]*)"/i.exec(bm[1]) || [])[1] || (BOOKS[nr - 1] || [''])[0]);
    const chapters = [];
    const chRe = /<CHAPTER([^>]*)>([\s\S]*?)<\/CHAPTER>/gi;
    let cm;
    while ((cm = chRe.exec(bm[2]))) {
      const cn = +((/cnumber="(\d+)"/i.exec(cm[1]) || [])[1] || chapters.length + 1);
      const verses = [];
      const vRe = /<VERS([^>]*)>([\s\S]*?)<\/VERS>/gi;
      let vm;
      while ((vm = vRe.exec(cm[2]))) {
        const vn = +((/vnumber="(\d+)"/i.exec(vm[1]) || [])[1] || verses.length + 1);
        verses[vn - 1] = decodeEntities(cleanText(vm[2].replace(/<NOTE[\s\S]*?<\/NOTE>/gi, '')));
      }
      chapters[cn - 1] = fillHoles(verses);
    }
    if (nr >= 1 && nr <= 66) books.push({ nr, name: bname, chapters: fillHoles(chapters, []) });
  }
  return { abbr: makeAbbr(base), name, language: lang, direction: 'LTR', books };
}

function fromOsis(xml, base) {
  const name = (/<title>([^<]*)<\/title>/i.exec(xml) || [])[1] || base;
  const byBook = new Map();
  // Handles both container <verse osisID="Gen.1.1">text</verse> and milestone <verse sID=.../> ... <verse eID=.../>
  const re = /<verse\b[^>]*\bosisID="([^".]+)\.(\d+)\.(\d+)[^"]*"[^>]*>/gi;
  let m;
  const marks = [];
  while ((m = re.exec(xml))) marks.push({ book: m[1], c: +m[2], v: +m[3], start: re.lastIndex });
  for (let i = 0; i < marks.length; i++) {
    const mk = marks[i];
    const nr = OSIS_TO_NR[mk.book.toLowerCase()];
    if (!nr) continue;
    let end = xml.indexOf('<verse', mk.start);
    const close = xml.indexOf('</verse>', mk.start);
    if (close !== -1 && (end === -1 || close < end)) end = close;
    if (end === -1) end = i + 1 < marks.length ? marks[i + 1].start : xml.length;
    const text = decodeEntities(cleanText(xml.slice(mk.start, end).replace(/<note[\s\S]*?<\/note>/gi, '')));
    if (!byBook.has(nr)) byBook.set(nr, []);
    const chs = byBook.get(nr);
    chs[mk.c - 1] = chs[mk.c - 1] || [];
    chs[mk.c - 1][mk.v - 1] = text;
  }
  const books = [...byBook.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([nr, chs]) => ({ nr, name: BOOKS[nr - 1][0], chapters: fillHoles(chs, []).map((c) => fillHoles(c)) }));
  return { abbr: makeAbbr(base), name, language: '', direction: 'LTR', books };
}

module.exports = { init, catalog, installed, download, get, remove, importFile };
