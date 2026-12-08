// Persistent storage: library (songs, media, presentations, services) + settings.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const StreamLayout = require('../shared/streamlayout');

const dirs = {};
let library = null;
let settings = null;

const DEFAULT_SETTINGS = {
  outputDisplayId: null,
  // Lyrics text
  fontFamily: "'Montserrat', 'Helvetica Neue', Arial, sans-serif",
  fontSize: 92, // max size in px at 1920x1080; text auto-shrinks to fit
  fontWeight: 700,
  textAlign: 'center',
  uppercaseLyrics: false,
  // Scripture text
  bibleFontFamily: "'Lora', Georgia, serif",
  bibleFontWeight: 500,
  bibleFontSize: 74,
  bibleAlignCenter: true,
  // Shared
  textColor: '#ffffff',
  accentColor: '#f5c26b',
  textShadow: true,
  bgColor: '#000000',
  // Default backgrounds: 'none', 'builtin:<name>' or 'media:<id>'. Songs and service items can override.
  bgLyrics: 'builtin:aurora',
  bgBible: 'builtin:midnight',
  dimBackground: 0.35,
  versesPerSlide: 1,
  showReference: true,
  defaultTranslation: null,
  secondaryTranslation: null,
  logo: null, // { file } (first versions; replaced by the wallpaper)
  transitionMs: 150,
  transition: 'fade', // how new words arrive: fade | rise | zoom | blur | push (a theme can choose its own)
  // Live-stream overlay (vMix / OBS). Modes: lower | side | full | off for text; pip | side | full | off for pictures.
  stream: { enabled: false, port: 7780, ...StreamLayout.DEFAULTS },
  remote: { enabled: false, pin: '' },
  people: [], // names for the stream's name caption: { id, name, role, auto: '' | 'songs' | 'bible' }
  voiceAuto: false, // true = a verse that is heard goes straight on screen
  voiceMic: '',
  linesPerSlide: 0, // 0 = split lyrics by blank lines only; N = also split long stanzas into N-line slides
  // Themes live in the library; these pick the default for songs/text and for scripture.
  themeSong: null,
  themeBible: null,
  wallpaper: '', // F8: 'builtin:<name>' | 'media:<id>' | '' = the songs theme background
  wallpaperFit: 'cover', // cover | contain
  titleSlide: true, // F5 starts a song on a title slide; Shift+F5 starts on the first lyrics
  cardMode: 'text', // slide list shows text or pictures
  updateCheck: true, // look for a new version on GitHub when Sanctum starts (it never installs by itself)
  look: 'dark', // the console: 'dark' | 'light' | 'system' (follows the computer)
  previewMotion: false, // moving backgrounds also move in the console's previews (the projector always moves)
  bibleView: null, // { book, chapter } last opened in the Bible tab
};

const SAMPLE_SONG = {
  id: 'song-amazing-grace',
  title: 'Amazing Grace',
  author: 'John Newton (public domain)',
  ccli: '',
  lyrics: `[Verse 1]
Amazing grace! How sweet the sound
That saved a wretch like me!
I once was lost, but now am found;
Was blind, but now I see.

[Verse 2]
'Twas grace that taught my heart to fear,
And grace my fears relieved;
How precious did that grace appear
The hour I first believed.

[Verse 3]
Through many dangers, toils and snares,
I have already come;
'Tis grace hath brought me safe thus far,
And grace will lead me home.

[Verse 4]
When we've been there ten thousand years,
Bright shining as the sun,
We've no less days to sing God's praise
Than when we'd first begun.`,
};

function init(userData) {
  dirs.root = path.join(userData, 'SanctumData');
  dirs.media = path.join(dirs.root, 'media');
  dirs.slides = path.join(dirs.root, 'slides');
  dirs.bibles = path.join(dirs.root, 'bibles');
  dirs.tmp = path.join(dirs.root, 'tmp');
  for (const d of Object.values(dirs)) fs.mkdirSync(d, { recursive: true });
  library = readJson('library.json', null);
  if (!library) {
    library = {
      songs: [SAMPLE_SONG],
      media: [],
      presentations: [],
      services: [{ id: uid(), name: 'Sunday Service', items: [{ id: uid(), type: 'song', refId: SAMPLE_SONG.id }] }],
      activeServiceId: null,
    };
    library.activeServiceId = library.services[0].id;
    writeJson('library.json', library);
  }
  const saved = readJson('settings.json', {});
  // Settings saved by the first version: one shared background and a system font.
  if (saved.bgMedia) {
    const m = library.media.find((x) => x.file === saved.bgMedia.file);
    if (m) saved.bgLyrics = saved.bgBible = 'media:' + m.id;
    delete saved.bgMedia;
  }
  if (saved.fontFamily === '"Helvetica Neue", Helvetica, Arial, sans-serif') delete saved.fontFamily;
  if (saved.logo && !saved.wallpaper) {
    const m = library.media.find((x) => x.file === saved.logo.file);
    if (m) {
      saved.wallpaper = 'media:' + m.id;
      saved.wallpaperFit = 'contain';
    }
  }
  // The old default fade (350 ms) felt slow next to an instant cut; quicker is the new default.
  if (!saved.fade2) {
    if (saved.transitionMs === 350) saved.transitionMs = 150;
    saved.fade2 = true;
  }
  // Lyrics on the stream now go side by side with the camera by default.
  if (!saved.side1) {
    if (saved.stream && saved.stream.lyrics === 'lower') saved.stream.lyrics = 'side';
    saved.side1 = true;
  }
  settings = { ...DEFAULT_SETTINGS, ...saved, stream: { ...DEFAULT_SETTINGS.stream, ...(saved.stream || {}) } };
}

function readJson(name, fallback) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dirs.root, name), 'utf8'));
  } catch {
    return fallback;
  }
}
let frozen = false; // a backup is being restored: nothing may overwrite it before the app restarts
const freeze = (on = true) => (frozen = on);
function writeJson(name, data) {
  if (frozen) return;
  const file = path.join(dirs.root, name);
  fs.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2));
  fs.renameSync(file + '.tmp', file);
}
function uid() {
  return crypto.randomBytes(6).toString('hex');
}

function getLibrary() {
  return library;
}
function saveLibrary(lib) {
  library = lib;
  writeJson('library.json', library);
  return true;
}
function getSettings() {
  return settings;
}
function saveSettings(s) {
  settings = { ...DEFAULT_SETTINGS, ...s, stream: { ...DEFAULT_SETTINGS.stream, ...(s.stream || {}) } };
  writeJson('settings.json', settings);
}

const VIDEO_EXT = ['.mp4', '.mov', '.m4v', '.webm', '.mkv'];

/** Copies a photo or video into the library. Async, so a big video never holds up the projector. */
async function importMedia(src) {
  const ext = path.extname(src).toLowerCase();
  const id = uid();
  const fileName = id + ext;
  await fs.promises.copyFile(src, path.join(dirs.media, fileName));
  return {
    id,
    name: path.basename(src, ext),
    type: VIDEO_EXT.includes(ext) ? 'video' : 'image',
    file: 'media/' + fileName,
  };
}

/** A small JPEG of a photo or video (drawn in the console), used in lists, pickers and slide pictures. */
function saveThumb(id, dataUrl) {
  const m = /^data:image\/jpeg;base64,(.+)$/.exec(String(dataUrl || ''));
  if (!m) return null;
  const dir = path.join(dirs.media, 'thumbs');
  fs.mkdirSync(dir, { recursive: true });
  const name = String(id).replace(/[^a-z0-9_-]/gi, '') + '.jpg';
  fs.writeFileSync(path.join(dir, name), Buffer.from(m[1], 'base64'));
  return 'media/thumbs/' + name;
}

function saveSlides(name, images) {
  const id = uid();
  const dir = path.join(dirs.slides, id);
  fs.mkdirSync(dir, { recursive: true });
  const files = images.map((dataUrl, i) => {
    const m = /^data:image\/(png|jpeg);base64,(.*)$/.exec(dataUrl);
    const ext = m[1] === 'jpeg' ? 'jpg' : 'png';
    const f = `${String(i + 1).padStart(3, '0')}.${ext}`;
    fs.writeFileSync(path.join(dir, f), Buffer.from(m[2], 'base64'));
    return `slides/${id}/${f}`;
  });
  return { id, name, dir: `slides/${id}`, slides: files };
}

function deleteFile(rel) {
  const full = path.normalize(path.join(dirs.root, rel));
  if (!full.startsWith(dirs.root) || full === dirs.root) return false;
  fs.rmSync(full, { recursive: true, force: true });
  return true;
}

module.exports = { init, freeze, dirs, getLibrary, saveLibrary, getSettings, saveSettings, importMedia, saveThumb, saveSlides, deleteFile };
