/* Sanctum operator console */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = () => crypto.randomUUID().replace(/-/g, '').slice(0, 12);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const isMac = api.platform === 'darwin';
const MODK = isMac ? '⌘' : 'Ctrl+';
const VMARK = '⁣'; // invisible separator used to mark verse numbers
const MEDIA_RE = /\.(jpe?g|png|gif|webp|bmp|mp4|mov|m4v|webm|mkv)$/i;
const cleanErr = (e) => String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
const plural = (n, w, many) => `${n} ${n === 1 ? w : many || w + 's'}`;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------------------------------------------------------------- the Mac way and the Windows way
// Shortcut labels are written once, the Windows way ("Ctrl+Shift+N", "Enter"). On a Mac they read the Mac way
// (⇧⌘N, ⌥1, ⌘↩, Return) and Ctrl-click reads ⌘-click. Dialogs follow each system too: the Mac puts the main
// button last (Cancel, OK), Windows puts it first (OK, Cancel).
const isWin = api.platform === 'win32';
function keyText(s) {
  if (!s || !/Ctrl|Alt\+|Shift\+|Enter|⌘/.test(s)) return s;
  if (!isMac) return s.replace(/⌘\/Ctrl\+?/g, 'Ctrl+').replace(/⌘/g, 'Ctrl+');
  if (s === 'Enter') return 'Return';
  return s
    .replace(/⌘\/Ctrl\+?/g, '⌘')
    .replace(/((?:Ctrl\+|Alt\+|Shift\+|[⌘⌥⇧])+)(Enter|F\d{1,2}|↵|[A-Z0-9,.`])/g, (_, mods, key) => {
      const has = (re) => re.test(mods);
      if (key === 'Y' && has(/Ctrl|⌘/) && !has(/Alt|⌥|Shift|⇧/)) return '⇧⌘Z'; // redo
      return (has(/Alt|⌥/) ? '⌥' : '') + (has(/Shift|⇧/) ? '⇧' : '') + (has(/Ctrl|⌘/) ? '⌘' : '') + (key === 'Enter' || key === '↵' ? '↩' : key);
    })
    .replace(/\bCtrl\b/g, '⌘')
    .replace(/(\(|\bor |\bthen |\bpress |, )Enter\b/g, '$1Return')
    .replace(/\bEnter(?= shows| or |\))/g, 'Return');
}
const KEY_ATTRS = ['title', 'placeholder', 'aria-label'];
// never touch words people wrote: lyrics, titles, verses, names
const KEY_SKIP = '.stage, .preview, .host, .c-body, .card, .vrow, .sres, #songList, #serviceList, #palList, .media-card, #cueLabel, #liveInfo, textarea, [contenteditable]';
function keyAttrs(el) {
  for (const a of KEY_ATTRS) {
    const v = el.getAttribute?.(a);
    const n = v && keyText(v);
    if (n && n !== v) el.setAttribute(a, n);
  }
}
function platformize(node) {
  if (node.nodeType === 3) {
    if (!node.parentElement?.closest(KEY_SKIP)) {
      const n = keyText(node.data);
      if (n !== node.data) node.data = n;
    }
    return;
  }
  if (node.nodeType !== 1) return;
  keyAttrs(node);
  node.querySelectorAll('[title], [placeholder], [aria-label]').forEach(keyAttrs);
  if (node.closest(KEY_SKIP)) return;
  const walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, {
    acceptNode: (t) => (/Ctrl|Alt\+|Shift\+|Enter|⌘/.test(t.data) && !t.parentElement.closest(KEY_SKIP) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });
  const list = [];
  for (let t; (t = walk.nextNode()); ) list.push(t);
  list.forEach(platformize);
}
function watchPlatform() {
  platformize(document.body);
  new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === 'attributes') keyAttrs(m.target);
      else m.addedNodes.forEach(platformize);
    }
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: KEY_ATTRS });
}
/** Windows: the main button comes first. Only the buttons after the last spacer move. */
function orderFooter(foot) {
  if (!isWin || !foot) return;
  const kids = [...foot.children];
  const cut = kids.map((k) => k.classList.contains('spacer')).lastIndexOf(true);
  kids.slice(cut + 1).reverse().forEach((k) => foot.appendChild(k));
}

// ---------------------------------------------------------------- icons (stroke icons on a 24×24 grid)
const ICONS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9M12 3C9.5 5.6 8.2 8.6 8.2 12s1.3 6.4 3.8 9"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a7 7 0 0 0 10.7 10.7z"/>',
  computer: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/>',
  message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  megaphone: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  sliders: '<path d="M21 4h-7"/><path d="M10 4H3"/><path d="M21 12h-9"/><path d="M8 12H3"/><path d="M21 20h-5"/><path d="M12 20H3"/><path d="M14 2v4"/><path d="M8 10v4"/><path d="M16 18v4"/>',
  plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
  more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  type: '<path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  film: '<rect x="2" y="2" width="20" height="20" rx="2.2"/><path d="M7 2v20"/><path d="M17 2v20"/><path d="M2 12h20"/><path d="M2 7h5"/><path d="M2 17h5"/><path d="M17 17h5"/><path d="M17 7h5"/>',
  presentation: '<path d="M2 3h20"/><path d="M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3"/><path d="m7 21 5-5 5 5"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  play: '<path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5Z"/>',
  pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  rotateCcw: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  edit: '<path d="M21.17 6.81a1 1 0 0 0-3.99-3.99L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z"/><path d="m15 5 4 4"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  smartphone: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  copy: '<rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  palette: '<path d="M12 22a10 10 0 1 1 10-10c0 2.2-1.8 3.5-4 3.5h-2.3a1.7 1.7 0 0 0-1.2 2.9 1.7 1.7 0 0 1-1.2 2.9Z"/><circle cx="13.5" cy="6.5" r="1.2"/><circle cx="17.5" cy="10.5" r="1.2"/><circle cx="7.5" cy="8" r="1.2"/><circle cx="6.5" cy="13" r="1.2"/>',
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9l-.8-1.2A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  keyboard: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M6 8h.01"/><path d="M10 8h.01"/><path d="M14 8h.01"/><path d="M18 8h.01"/><path d="M8 12h.01"/><path d="M12 12h.01"/><path d="M16 12h.01"/><path d="M7 16h10"/>',
  cast: '<path d="M2 8V6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6"/><path d="M2 12a9 9 0 0 1 8 8"/><path d="M2 16a5 5 0 0 1 4 4"/><path d="M2 20h.01"/>',
  wallpaper: '<circle cx="8" cy="9" r="2"/><path d="m9 17 6.1-6.1a2 2 0 0 1 2.8 0L22 15V5a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h4"/><path d="M8 21h8"/><path d="M12 17v4"/>',
  ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
  dot: '<circle cx="12" cy="12" r="1.5"/>',
  mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/>',
  folderPlus: '<path d="M12 10v6"/><path d="M9 13h6"/><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9l-.8-1.2A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>',
  layers: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  square: '<rect x="3" y="3" width="18" height="18" rx="2"/>',
  circle: '<circle cx="12" cy="12" r="9"/>',
  minus: '<path d="M5 12h14"/>',
  front: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M4 16V5a1 1 0 0 1 1-1h11"/>',
  back: '<rect x="3" y="3" width="13" height="13" rx="2"/><path d="M20 8v11a1 1 0 0 1-1 1H8"/>',
  sparkles: '<path d="M9.94 14.06 8 20l-1.94-5.94L0 12l6.06-1.94L8 4l1.94 6.06L16 12Z" transform="translate(2 -1) scale(.9)"/><path d="M19 3v4"/><path d="M21 5h-4"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  stream: '<circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49"/><path d="M7.76 16.24a6 6 0 0 1 0-8.49"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/><path d="M4.93 19.07a10 10 0 0 1 0-14.14"/>',
};
const icon = (name, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;
function hydrateIcons(root = document) {
  $$('i[data-icon]', root).forEach((i) => {
    const t = document.createElement('template');
    t.innerHTML = icon(i.dataset.icon, i.className);
    i.replaceWith(t.content.firstChild);
  });
}
const TYPE_ICON = { song: 'music', bible: 'book', media: 'image', presentation: 'presentation', text: 'type' };
const typeIconFor = (item) => (item.type === 'media' && mediaById(item.refId)?.type === 'video' ? 'film' : TYPE_ICON[item.type] || 'type');

// ---------------------------------------------------------------- state
const S = {
  lib: null,
  settings: null,
  installed: [], // installed bible meta
  bibles: new Map(), // abbr -> data
  trans: null, // active translation abbr
  mode: 'songs', // songs | bible | media | pres
  view: { songs: null, pres: null, media: null }, // per tab: { item, slides, cursor, from }
  live: null, // { item, slides, index }
  prevLive: null,
  black: false, // F10
  clearText: false, // F9
  wall: false, // F8
  outputOpen: false,
  streamMode: 'auto', // the live stream right now: auto (follows settings) | full | off
  stream: null, // overlay server status
  pv: 'proj', // which preview the projection pane shows
  folder: '', // Media tab: '' = everything, '-' = not in a folder, or a folder id
  mediaSel: new Set(), // selected media ids (Ctrl/Shift-click for several)
};
// Bible tab position
const BV = { book: 43, chapter: 3, cursor: 16, sel: new Set([16]), anchor: 16, searching: false };

// ---------------------------------------------------------------- utilities
let toastTimer;
function toast(msg, err = false, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.toggle('err', err);
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}
let saveTimer;
function saveLib() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => api.lib.save(S.lib), 250);
}
async function saveSettings() {
  await api.settings.save(S.settings);
}
/** Change settings: saved, and the slides and the projection follow. */
let settingsTimer;
let settingsRefresh = null;
function setSetting(patch) {
  Object.assign(S.settings, patch);
  clearTimeout(settingsTimer);
  settingsTimer = setTimeout(async () => {
    await saveSettings();
    await refreshAfterSettings();
  }, 140);
  settingsRefresh && settingsRefresh();
}
/** Dark, light, or following the computer. The window's colour scheme changes, and the CSS follows it. */
function setLook(look) {
  setSetting({ look });
  api.look(look);
}
const activeService = () => S.lib.services.find((s) => s.id === S.lib.activeServiceId) || S.lib.services[0];
const songById = (id) => S.lib.songs.find((s) => s.id === id);
const mediaById = (id) => S.lib.media.find((m) => m.id === id);
const presById = (id) => S.lib.presentations.find((p) => p.id === id);
const stripId = ({ id, ...rest }) => rest;
const isTextBox = (el) => /^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName) && !/^(range|checkbox|color|radio)$/.test(el.type);
const isTyping = () => isTextBox(document.activeElement);

async function getBible(abbr) {
  if (!abbr) return null;
  if (S.bibles.has(abbr)) return S.bibles.get(abbr);
  const data = await api.bible.get(abbr);
  if (data) S.bibles.set(abbr, data);
  return data;
}
const localNames = (b) => (b ? b.books.map((x) => [x.nr, x.name]) : null);
/** References may be typed Holyrics-style with spaces: "jn 3 16" = "jn 3:16". */
function parseRef(text, bible = S.bibles.get(S.trans)) {
  const t = String(text || '').trim().replace(/(\d)\s+(\d)/, '$1:$2');
  return t ? Books.parseReference(t, localNames(bible)) : null;
}
const bookName = (nr, bible = S.bibles.get(S.trans)) => bible?.books.find((b) => b.nr === nr)?.name || Books.bookName(nr);

// ---------------------------------------------------------------- backgrounds
// A background reference is 'none', 'builtin:<name>' or 'media:<id>'; '' means "use the theme's".
function normBgRef(ref) {
  if (!ref) return '';
  if (ref === 'none' || ref.startsWith('builtin:') || ref.startsWith('media:')) return ref;
  return 'media:' + ref; // first version stored a bare media id
}
function bgObj(ref) {
  ref = normBgRef(ref);
  if (!ref || ref === 'none') return null;
  if (ref.startsWith('builtin:')) {
    const name = ref.slice(8);
    return Render.BUILTINS[name] ? { type: 'builtin', name } : null;
  }
  const m = mediaById(ref.slice(6));
  return m ? { type: m.type, file: m.file, thumb: m.thumb } : null;
}
function bgName(ref) {
  ref = normBgRef(ref);
  if (!ref) return 'From the theme';
  if (ref === 'none') return 'No background';
  if (ref.startsWith('builtin:')) return Render.BUILTINS[ref.slice(8)]?.name || 'Built-in';
  return mediaById(ref.slice(6))?.name || 'Missing file';
}
const canHaveBg = (item) => !!item && (item.type === 'song' || item.type === 'bible' || item.type === 'text');
/** The background the item chose itself ('' when it uses its theme's). Songs keep theirs on the song. */
function ownBgRef(item) {
  if (!item) return '';
  const ref = normBgRef(item.type === 'song' ? songById(item.refId)?.bg : item.bg);
  if (ref && ref !== 'none' && !bgObj(ref)) return ''; // its file was deleted
  return ref;
}
function resolveBg(item) {
  const own = ownBgRef(item);
  if (own) return { ref: own, own: true };
  return { ref: normBgRef(themeFor(item).bg) || 'none', own: false };
}
const whatIs = (item) => (item.type === 'song' ? 'this song' : item.type === 'bible' ? 'this passage' : 'these slides');
async function setItemBg(item, ref) {
  ref = normBgRef(ref);
  if (item.type === 'song') {
    const s = songById(item.refId);
    if (!s) return;
    s.bg = ref;
  } else item.bg = ref;
  saveLib();
  await refreshAfterSettings();
}
function paintMini(el, ref) {
  if (el) Render.renderStatic(el, { background: bgObj(ref) }, S.settings, { noDim: true });
}

// ---------------------------------------------------------------- fonts & themes
const FONTS = [
  { name: 'Montserrat', css: "'Montserrat', 'Helvetica Neue', Arial, sans-serif", w: [400, 600, 700, 800] },
  { name: 'Inter', css: "'Inter', 'Helvetica Neue', Arial, sans-serif", w: [400, 500, 600, 700, 800] },
  { name: 'Poppins', css: "'Poppins', 'Helvetica Neue', Arial, sans-serif", w: [400, 600, 700, 800] },
  { name: 'Nunito', css: "'Nunito', 'Helvetica Neue', Arial, sans-serif", w: [400, 700, 800] },
  { name: 'Oswald', css: "'Oswald', 'Arial Narrow', Arial, sans-serif", w: [400, 500, 600] },
  { name: 'Lora', css: "'Lora', Georgia, serif", w: [400, 500, 600] },
  { name: 'Merriweather', css: "'Merriweather', Georgia, serif", w: [400, 700] },
  { name: 'Playfair Display', css: "'Playfair Display', Georgia, serif", w: [400, 600, 700] },
  { name: 'Arial', css: 'Arial, Helvetica, sans-serif', w: [400, 700] },
  { name: 'Georgia', css: 'Georgia, serif', w: [400, 700] },
];
const WEIGHT_NAMES = { 400: 'Regular', 500: 'Medium', 600: 'Semibold', 700: 'Bold', 800: 'Heavy' };
const fontCss = (name) => FONTS.find((f) => f.name === name).css;
const fontOf = (css) => FONTS.find((f) => f.name === String(css || '').split(',')[0].replace(/['"]/g, '').trim()) || null;
const nearestWeight = (font, w) => font.w.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a), font.w[0]);

const makeTheme = (name, bg, style) => ({ id: uid(), name, bg, style: { ...Render.DEFAULT_STYLE, ...style } });
/** First run of this version: turn the old text settings into themes, plus a few ready-made ones. */
function migrateThemes() {
  if (Array.isArray(S.lib.themes) && S.lib.themes.length) return false;
  const st = S.settings;
  const songs = makeTheme('Songs', normBgRef(st.bgLyrics) || 'builtin:aurora', {
    fontFamily: st.fontFamily || fontCss('Montserrat'),
    fontWeight: st.fontWeight || 700,
    fontSize: st.fontSize || 92,
    align: st.textAlign === 'left' ? 'left' : 'center',
    uppercase: !!st.uppercaseLyrics,
    color: st.textColor || '#ffffff',
    accent: st.accentColor || '#f5c26b',
    shadow: st.textShadow !== false,
    dim: st.dimBackground ?? 0.35,
  });
  const bible = makeTheme('Scripture', normBgRef(st.bgBible) || 'builtin:midnight', {
    fontFamily: st.bibleFontFamily || fontCss('Lora'),
    fontWeight: st.bibleFontWeight || 500,
    fontSize: st.bibleFontSize || 74,
    align: st.bibleAlignCenter === false ? 'left' : 'center',
    lineHeight: 1.36,
    padTop: 100,
    padBottom: 100,
    color: st.textColor || '#ffffff',
    accent: st.accentColor || '#f5c26b',
    shadow: st.textShadow !== false,
    dim: st.dimBackground ?? 0.35,
    refPosition: st.showReference === false ? 'none' : 'below',
  });
  S.lib.themes = [
    songs,
    bible,
    makeTheme('Lower third', 'none', { fontFamily: fontCss('Inter'), fontWeight: 700, fontSize: 64, valign: 'bottom', padTop: 620, padBottom: 60, padLeft: 160, padRight: 160, box: 0.6, shadow: false, lineHeight: 1.25, refSize: 28 }),
    makeTheme('Classic', 'builtin:royal', { fontFamily: fontCss('Playfair Display'), fontWeight: 600, color: '#fff8ec', accent: '#e9c46a', lineHeight: 1.3 }),
    makeTheme('Bold', 'builtin:rays', { fontFamily: fontCss('Oswald'), fontWeight: 600, uppercase: true, fontSize: 104, accent: '#38bdf8' }),
    makeTheme('Plain black', 'none', { fontFamily: fontCss('Arial'), fontWeight: 700, fontSize: 88, shadow: false }),
  ];
  S.settings.themeSong = songs.id;
  S.settings.themeBible = bible.id;
  return true;
}
const themeById = (id) => S.lib.themes.find((t) => t.id === id);
const defaultTheme = (kind) => themeById(kind === 'bible' ? S.settings.themeBible : S.settings.themeSong) || S.lib.themes[0];
const themeKind = (item) => (item?.type === 'bible' ? 'bible' : 'song');
function ownThemeId(item) {
  if (!item || item.type === 'bible') return '';
  const id = item.type === 'song' ? songById(item.refId)?.themeId : item.themeId;
  return themeById(id) ? id : '';
}
const themeFor = (item) => themeById(ownThemeId(item)) || defaultTheme(themeKind(item));
async function setItemTheme(item, id) {
  if (item.type === 'song') {
    const s = songById(item.refId);
    if (s) s.themeId = id;
  } else item.themeId = id;
  saveLib();
  await refreshAfterSettings();
}

// ---------------------------------------------------------------- slide building
/** Turn song lyrics into [{label, blocks}] sections → slides. */
function songSections(lyrics) {
  const sections = [];
  let cur = null;
  for (const raw of String(lyrics || '').replace(/\r/g, '').split('\n')) {
    const line = raw.trimEnd();
    const head = /^\s*\[(.+?)\]\s*$/.exec(line) || /^\s*(verse\s*\d*|chorus\s*\d*|pre-?chorus\s*\d*|bridge\s*\d*|tag|intro|outro|ending|refrain)\s*:?\s*$/i.exec(line);
    if (head) {
      cur = { label: head[1].trim(), blocks: [[]] };
      sections.push(cur);
      continue;
    }
    if (!cur) {
      cur = { label: '', blocks: [[]] };
      sections.push(cur);
    }
    if (!line.trim()) {
      if (cur.blocks[cur.blocks.length - 1].length) cur.blocks.push([]);
    } else cur.blocks[cur.blocks.length - 1].push(line.trim());
  }
  sections.forEach((s) => (s.blocks = s.blocks.filter((b) => b.length)));
  // Several songs in one (a medley): a header with no words of its own straight before another header names the song
  // that follows ([Way Maker], then [Verse 1]…), and its slides are grouped under that name. In a medley, a song can
  // also have no parts ([Amazing Grace], then its words): any header that is not a part's name starts a song.
  let song = '';
  const out = sections.filter((s, i) => {
    const named = s.label && !PART_RE.test(s.label);
    if (!s.blocks.length) {
      if (named && sections[i + 1]) song = s.label;
      return false;
    }
    if (song && named) song = s.label;
    if (song) s.song = song;
    return true;
  });
  if (out.some((s) => s.song)) out.forEach((s) => !s.song && s.label && !PART_RE.test(s.label) && (s.song = s.label)); // the first song, before any other name
  return out;
}
/** A song part's name (Verse 1, Final Chorus, Chorus x2, Bridge - Men, V1, C…), as opposed to a song's name in a
 * medley: a part word only counts when nothing but a number or a note follows it, so [Break Every Chain] is a song. */
const PART_RE = new RegExp(
  '^((final|last|first|double|repeat|extended|soft|big)\\s+)?' +
    '(verse|chorus|pre-?chorus|bridge|tag|intro|outro|ending|refrain|interlude|vamp|hook|coda|instrumental|turnaround|break|spontaneous|ad[ -]?lib|key\\s*change|modulation|response|call)' +
    '(\\s*\\d+[a-z]?\\b.*|\\s*[x×]\\s*\\d+.*|\\s*[-–—:(/].*|\\s+(men|women|ladies|all|choir|solo|leader|again|twice|repeat)\\b.*)?$' +
    '|^(men|women|ladies|all|choir|solo|leader|everyone)$|^[a-z]{1,2}\\d*$',
  'i'
);
function abbrevLabel(label) {
  const words = label.replace(/[^\w\s-]/g, '').split(/[\s-]+/).filter(Boolean);
  return words.map((w) => (/^\d+$/.test(w) ? w : w[0])).join('').toUpperCase();
}
function songSlides(song, background, style, { title = false } = {}) {
  let sections = songSections(song.lyrics);
  // A part order (V1 C V2 C) can't tell one song's chorus from the next in a medley: a medley goes in the order written.
  if (song.arrangement && song.arrangement.trim() && !sections.some((s) => s.song)) {
    const byKey = new Map();
    sections.forEach((s) => {
      byKey.set(s.label.toUpperCase(), s);
      byKey.set(abbrevLabel(s.label), s);
    });
    const arranged = song.arrangement
      .split(/[\s,]+/)
      .map((t) => byKey.get(t.toUpperCase()))
      .filter(Boolean);
    if (arranged.length) sections = arranged;
  }
  const n = (song.lines != null && song.lines !== '' ? song.lines : S.settings.linesPerSlide) | 0;
  const slides = [];
  sections.forEach((sec) => {
    sec.blocks.forEach((block) => {
      const chunks = [];
      if (n > 0) for (let i = 0; i < block.length; i += n) chunks.push(block.slice(i, i + n));
      else chunks.push(block);
      chunks.forEach((ch) => slides.push({ label: sec.label, ...(sec.song ? { song: sec.song } : {}), content: { kind: 'text', style: 'lyrics', text: ch.join('\n') }, background, style }));
    });
  });
  if (slides.length && song.showCredit) {
    slides[0].content.footer = [song.title, song.author, song.ccli ? 'CCLI #' + song.ccli : ''].filter(Boolean).join(' · ');
  }
  // F5 starts on the title; Shift+F5 skips it (Holyrics).
  if (title && song.title && slides.length) {
    slides.unshift({ label: 'Title', title: true, content: { kind: 'text', style: 'lyrics', text: song.title, footer: song.author || '' }, background, style });
  }
  return slides;
}
const firstLyric = (text) =>
  String(text || '')
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l && !/^\[.*\]$/.test(l)) || '';

/**
 * Scripture always goes up a whole chapter at a time, starting at the verse asked for,
 * so → keeps moving through the following verses (and on into the next chapter).
 */
async function bibleSlides(item, background, style) {
  const abbr = item.translation || S.trans;
  const bible = await getBible(abbr);
  if (!bible) return [{ label: 'No Bible', content: { kind: 'text', style: 'lyrics', text: 'Download a Bible version in Settings → Bible translations' }, background, style }];
  const ref = parseRef(item.ref, bible);
  if (!ref) return [];
  const book = bible.books.find((b) => b.nr === ref.book);
  const ch = book?.chapters[ref.chapter - 1];
  if (!ch) return [];
  const first = clamp(ref.ranges ? ref.ranges[0][0] : 1, 1, ch.length);
  const per = Math.max(1, +(S.settings.versesPerSlide || 1));
  const groups = [];
  for (let z = first - 1; z >= 1; z -= per) groups.unshift([Math.max(1, z - per + 1), z]);
  for (let a = first; a <= ch.length; a += per) groups.push([a, Math.min(ch.length, a + per - 1)]);
  const second = S.settings.secondaryTranslation && S.settings.secondaryTranslation !== abbr ? await getBible(S.settings.secondaryTranslation) : null;
  const sCh = second?.books.find((b) => b.nr === ref.book)?.chapters[ref.chapter - 1];
  const textOf = (vs) => vs.map((v) => (vs.length > 1 ? VMARK + v.v + VMARK : '') + v.text).join(' ');
  const slides = [];
  for (const [a, z] of groups) {
    const vs = [];
    for (let v = a; v <= z; v++) if (ch[v - 1]) vs.push({ v, text: ch[v - 1] });
    if (!vs.length) continue;
    const span = vs.length > 1 ? `${ref.chapter}:${vs[0].v}–${vs[vs.length - 1].v}` : `${ref.chapter}:${vs[0].v}`;
    const refText = `${book.name} ${span}`;
    const content = { kind: 'text', style: 'bible', text: textOf(vs), footer: `${refText} (${bible.abbr.toUpperCase()})`, dir: bible.direction };
    if (second) {
      const sv = vs.map((x) => ({ v: x.v, text: sCh?.[x.v - 1] || '' }));
      content.columns = [
        { text: textOf(vs), label: bible.abbr.toUpperCase(), dir: bible.direction },
        { text: textOf(sv), label: second.abbr.toUpperCase(), dir: second.direction },
      ];
      content.footer = refText;
    }
    slides.push({ label: span, verseKey: `${ref.chapter}:${vs[0].v}`, book: ref.book, chapter: ref.chapter, verses: vs.map((x) => x.v), content, background, style });
  }
  return slides;
}
/** Where an item starts: scripture at its first verse, everything else at the top. */
function startIndex(item, slides) {
  if (item.type !== 'bible') return 0;
  const ref = parseRef(item.ref, S.bibles.get(item.translation || S.trans));
  const v = ref?.ranges ? ref.ranges[0][0] : 1;
  return Math.max(0, slides.findIndex((s) => s.verses?.includes(v)));
}
/** The verses a playlist passage names ("jn 3:16-18" → 16, 17, 18). */
function refVerses(ref) {
  const out = new Set();
  if (!ref?.ranges) return out;
  for (const [a, z] of ref.ranges) for (let v = a; v <= (z || a + 200); v++) out.add(v);
  return out;
}

async function buildSlides(item) {
  const th = canHaveBg(item) ? themeFor(item) : null;
  const bg = th ? bgObj(resolveBg(item).ref) : null;
  const style = th?.style;
  switch (item.type) {
    case 'song': {
      const song = songById(item.refId);
      return song ? songSlides(song, bg, style, { title: !!S.settings.titleSlide }) : [];
    }
    case 'bible':
      return bibleSlides(item, bg, style);
    case 'media': {
      const m = mediaById(item.refId);
      if (!m) return [];
      return [{ label: m.type === 'video' ? 'Video' : 'Photo', content: { kind: m.type, file: m.file, thumb: m.thumb, loop: videoLoops(item) } }];
    }
    case 'presentation': {
      const p = presById(item.refId);
      if (!p) return [];
      if (p.kind === 'design') return p.slides.map((d, i) => ({ label: 'Slide ' + (i + 1), content: designContent(d) }));
      return p.slides.map((f, i) => ({ label: 'Slide ' + (i + 1), content: { kind: 'slide', file: f } }));
    }
    case 'text':
      return songSlides({ lyrics: item.text, title: item.title }, bg, style);
  }
  return [];
}

function prettyRef(text) {
  const bible = S.bibles.get(S.trans);
  const r = parseRef(text, bible);
  if (!r) return text;
  const name = bookName(r.book, bible);
  const t = String(text).trim().replace(/(\d)\s+(\d)/, '$1:$2');
  const rest = t.replace(/^\s*((?:[1-3]|i{1,3})?\s?[^\d:]+?)\s*(?=\d|$)/i, '');
  return (name + ' ' + rest).trim();
}
function itemTitle(item) {
  switch (item.type) {
    case 'song':
      return songById(item.refId)?.title || '(missing song)';
    case 'bible':
      return prettyRef(item.ref);
    case 'media':
      return mediaById(item.refId)?.name || '(missing media)';
    case 'presentation':
      return presById(item.refId)?.name || '(missing presentation)';
    case 'text':
      return item.title || 'Text';
  }
  return '?';
}
/** One-line description under an item's name in the playlist. */
function itemSub(item) {
  switch (item.type) {
    case 'song':
      return songById(item.refId)?.author || 'Song';
    case 'bible':
      return 'Scripture · ' + (item.translation || S.trans || '').toUpperCase();
    case 'media': {
      const m = mediaById(item.refId);
      return m?.type === 'video' ? (videoLoops(item) ? 'Video · loops' : 'Video') : 'Photo';
    }
    case 'presentation': {
      const p = presById(item.refId);
      return p ? plural(p.slides.length, 'slide') : '';
    }
    case 'text':
      return firstLyric(item.text) || 'Text';
  }
  return '';
}
function itemDetail(item, n) {
  switch (item.type) {
    case 'song':
      return [songById(item.refId)?.author, plural(n, 'slide')].filter(Boolean).join(' · ');
    case 'media':
      return mediaById(item.refId)?.type === 'video' ? (videoLoops(item) ? 'Video · loops' : 'Video · plays once') : 'Photo';
    default:
      return plural(n, 'slide');
  }
}
/** Colour for a slide's section (verse, chorus, bridge…). */
function groupColor(label, type) {
  if (type === 'presentation') return '#9b8cff';
  if (type === 'media') return '#5cc8a8';
  const l = (label || '').toLowerCase();
  if (l === 'title') return '#8d8d92';
  if (/pre-?chorus/.test(l)) return '#2bb3a3';
  if (/chorus|refrain/.test(l)) return '#d9659b';
  if (/bridge/.test(l)) return '#d98a3d';
  if (/verse/.test(l)) return '#4f8fdc';
  if (/tag|ending|outro|intro|interlude|vamp/.test(l)) return '#9a7fd6';
  return '#8d8d92';
}

// ---------------------------------------------------------------- tabs
const modeFor = (item) => (item.type === 'bible' ? 'bible' : item.type === 'media' ? 'media' : item.type === 'presentation' ? 'pres' : 'songs');
function setMode(m) {
  if (!['songs', 'bible', 'media', 'pres', 'main'].includes(m)) return;
  if (m === 'main' && !self.teamTabOn?.()) return; // only while this computer helps a main one
  S.mode = m;
  $('#work').classList.toggle('main-on', m === 'main');
  if (m === 'main') self.drawMain?.();
  $$('#modeTabs button').forEach((b) => b.classList.toggle('active', b.dataset.mode === m));
  $$('.mode').forEach((x) => x.classList.toggle('active', x.id === 'mode-' + m));
  placeTabMarker();
  if (m === 'bible') renderBible();
  requestAnimationFrame(() => Render.rescaleAll($('#mode-' + m)));
  renderService();
}
$$('#modeTabs button').forEach((b) => (b.onclick = () => setMode(b.dataset.mode)));
// The highlight behind the active tab slides across when the tab changes.
function placeTabMarker() {
  const nav = $('#modeTabs');
  const b = $('#modeTabs button.active');
  if (!nav || !b) return;
  nav.style.setProperty('--x', b.offsetLeft + 'px');
  nav.style.setProperty('--w', b.offsetWidth + 'px');
}
new ResizeObserver(placeTabMarker).observe($('#modeTabs'));
document.fonts?.ready.then(placeTabMarker);
const curView = () => (S.mode === 'bible' ? null : S.view[S.mode]);

// ---------------------------------------------------------------- selection & projection
async function select(item, from = 'library', { show = true } = {}) {
  const m = modeFor(item);
  if (m === 'bible') {
    S.bibleItem = item;
    navBibleTo(item.ref);
    if (show) setMode('bible');
    else renderService();
    buildSlides(item).then((slides) => cue(item, null, slides));
    return;
  }
  const slides = await buildSlides(item);
  S.view[m] = { item, slides, cursor: S.live?.item === item ? S.live.index : 0, from };
  renderView(m);
  if (show && S.mode !== m) setMode(m);
  else renderService();
  cue(item, S.view[m].cursor, slides);
}

// ---------------------------------------------------------------- preview
// A click only shows a slide or verse in the Preview strip. Double-click, Enter or Show puts it on the
// projector and the stream, so nothing reaches the screen by accident.
S.cue = null;
function cue(item, index, slides, extra = {}) {
  S.cue = item && slides?.length ? { item, slides, index: clamp(index ?? startIndex(item, slides), 0, slides.length - 1), ...extra } : null;
  renderCue();
}
function renderCue() {
  const c = S.cue;
  const box = $('#cue');
  box.classList.toggle('empty', !c);
  $('#cueGo').disabled = !c;
  if (!c) {
    $('#cuePreview').innerHTML = '';
    $('#cueLabel').textContent = 'Click a slide or verse';
    return markCue();
  }
  const s = c.slides[c.index];
  Render.renderStatic($('#cuePreview'), { content: s.content, background: s.background || null, style: s.style || null }, S.settings);
  $('#cueLabel').textContent = c.item.type === 'bible' ? c.item.ref : `${itemTitle(c.item)} · ${c.slides.length > 1 ? `${s.label || 'Slide'} (${c.index + 1} of ${c.slides.length})` : itemSub(c.item) || ''}`.replace(/ · $/, '');
  markCue();
}
function markCue() {
  const c = S.cue;
  let on = !!(c && S.live && S.live.item === c.item && S.live.index === c.index);
  if (c && !on && c.item.type === 'bible') {
    // the same verse can be on screen from another passage (the chapter, a playlist reading)
    const ls = liveBibleSlide();
    const cs = c.slides[c.index];
    on = !!(ls && cs?.verses && ls.book === cs.book && ls.chapter === cs.chapter && cs.verses.some((v) => ls.verses.includes(v)));
  }
  $('#cue').classList.toggle('on-screen', on);
}
async function showCue() {
  const c = S.cue;
  if (!c) return;
  if (c.verse) return projectVerse(c.verse); // one verse: carries on verse by verse from there
  return goLive(c.item, c.index, c.slides);
}
/** The verse (or the selected verses) under the cursor in the Bible tab, in the Preview strip. */
async function cueVerse() {
  if (!bibleNow()) return;
  const several = BV.sel.size > 1;
  const ref = several ? bibleSelRef().replace(/^.+?(?= \d+:)/, Books.bookName(BV.book)) : `${Books.bookName(BV.book)} ${BV.chapter}:${BV.cursor}`;
  const item = { type: 'bible', ref };
  const slides = await buildSlides(item);
  cue(item, null, slides, several ? {} : { verse: BV.cursor });
}
$('#cueGo').onclick = showCue;
$('#cue').ondblclick = (e) => !e.target.closest('button') && showCue();

function stateFor(slide) {
  const th = defaultTheme('song');
  return {
    content: slide ? slide.content : null,
    // With nothing projected the screen rests on the songs theme background.
    background: slide ? slide.background || null : bgObj(th.bg),
    style: slide ? slide.style || null : th.style,
    black: S.black,
    clearText: S.clearText,
    wallpaper: S.wall ? { bg: bgObj(S.settings.wallpaper) || bgObj(th.bg), fit: S.settings.wallpaperFit || 'cover' } : null,
    streamMode: S.streamMode,
  };
}

let lastState = null;
async function pushLive() {
  const slide = S.live ? S.live.slides[S.live.index] : null;
  const state = stateFor(slide);
  lastState = state;
  const sent = api.live.set(state); // the projector and the stream first…
  liveStage.still = !S.settings.previewMotion; // …then this window's previews
  liveStage.update(state, S.settings);
  updateStreamPv();
  renderLiveInfo();
  self.remoteSync?.();
  await sent;
}

async function goLive(item, index = null, slides = null) {
  if (!slides) {
    const v = Object.values(S.view).find((x) => x?.item === item);
    slides = v ? v.slides : await buildSlides(item);
  }
  if (!slides.length) return false;
  if (index == null) index = startIndex(item, slides);
  // Moving verse to verse or chapter to chapter does not count as "the previous item".
  if (S.live && S.live.item !== item && !(S.live.item.type === 'bible' && item.type === 'bible')) S.prevLive = { item: S.live.item, index: S.live.index };
  const newItem = S.live?.item !== item;
  S.live = { item, slides, index: clamp(index, 0, slides.length - 1) };
  S.clearText = false;
  S.black = false;
  S.wall = false;
  const v = S.view[modeFor(item)];
  if (v && v.item === item) v.cursor = S.live.index;
  await pushLive();
  if (item.type === 'bible') followBible();
  renderMarks();
  renderService();
  updateToggles();
  if (newItem) self.autoStrap?.(item);
  return true;
}

async function step(delta) {
  if (!S.live) {
    if (S.mode === 'bible') return projectVerse(BV.cursor);
    const v = curView();
    if (v) await goLive(v.item, v.cursor, v.slides);
    return;
  }
  const L = S.live;
  const n = L.index + delta;
  if (n >= 0 && n < L.slides.length) {
    L.index = n;
    S.clearText = false;
    S.wall = false;
    const v = S.view[modeFor(L.item)];
    if (v && v.item === L.item) v.cursor = n;
    await pushLive();
    if (L.item.type === 'bible') followBible();
    renderMarks();
    updateToggles();
    return;
  }
  if (L.item.type === 'bible') return stepChapter(delta);
  // past the end of a song or deck: carry on into the next/previous playlist item
  const svc = activeService();
  const idx = svc.items.indexOf(L.item);
  if (idx === -1) return;
  const nextItem = svc.items[idx + (delta > 0 ? 1 : -1)];
  if (!nextItem) return;
  await select(nextItem, 'service', { show: S.mode !== 'bible' || nextItem.type === 'bible' });
  const slides = await buildSlides(nextItem);
  await goLive(nextItem, delta > 0 ? 0 : slides.length - 1, slides);
}
/** → past the last verse of a chapter opens the next chapter (and the next book). */
async function stepChapter(delta) {
  const L = S.live;
  const s = L.slides[L.index];
  const bible = await getBible(L.item.translation || S.trans);
  if (!bible || !s?.book) return;
  const bi = bible.books.findIndex((b) => b.nr === s.book);
  let book = bible.books[bi];
  let ch = s.chapter + delta;
  if (ch < 1) {
    book = bible.books[bi - 1];
    if (!book) return toast('Start of the Bible');
    ch = book.chapters.length;
  } else if (ch > book.chapters.length) {
    book = bible.books[bi + 1];
    if (!book) return toast('End of the Bible');
    ch = 1;
  }
  const item = { type: 'bible', ref: `${Books.bookName(book.nr)} ${ch}`, translation: L.item.translation };
  const slides = await buildSlides(item);
  await goLive(item, delta > 0 ? 0 : slides.length - 1, slides);
}

async function backToPrevious() {
  if (!S.prevLive) return toast('Nothing to go back to yet');
  const { item, index } = S.prevLive;
  await select(item, 'service', { show: false });
  await goLive(item, index);
}
/** Esc / Shift+F8: end the presentation; the wallpaper shows if one is set. */
async function endPresentation(showWall = true) {
  if (S.live) S.prevLive = { item: S.live.item, index: S.live.index };
  S.live = null;
  S.black = false;
  S.clearText = false;
  S.wall = showWall && !!bgObj(S.settings.wallpaper);
  await pushLive();
  renderMarks();
  renderService();
  updateToggles();
}
async function toggle(flag) {
  S[flag] = !S[flag];
  if (flag === 'black' && S.black) self.hideAnnounce?.(); // black means nothing at all on the projector
  await pushLive();
  updateToggles();
}
function updateToggles() {
  $('#btnBlack').classList.toggle('on', S.black);
  $('#btnClear').classList.toggle('on', S.clearText);
  $('#btnWall').classList.toggle('on', S.wall);
}
async function startPresentation(skipTitle) {
  if (S.mode === 'bible') return projectVerse(BV.cursor);
  const v = curView();
  if (!v) return toast('Select something to present first');
  const i = skipTitle ? Math.max(0, v.slides.findIndex((s) => !s.title)) : 0;
  await goLive(v.item, i, v.slides);
}

// ---------------------------------------------------------------- translations
async function setTranslation(abbr) {
  if (!abbr || !S.installed.find((b) => b.abbr === abbr)) return;
  if (S.settings.secondaryTranslation === abbr) S.settings.secondaryTranslation = null;
  S.trans = abbr;
  S.settings.defaultTranslation = abbr;
  await saveSettings();
  await getBible(abbr);
  if (S.live && S.live.item.type === 'bible') {
    // same verse, new version
    const key = S.live.slides[S.live.index]?.verses?.[0];
    const slides = await buildSlides(S.live.item);
    const idx = Math.max(0, slides.findIndex((s) => s.verses?.includes(key)));
    S.live = { ...S.live, slides, index: idx };
    await pushLive();
  }
  renderBible();
  renderService();
  if (S.cue?.item.type === 'bible' && !S.cue.item.translation) cue(S.cue.item, S.cue.index, await buildSlides(S.cue.item), S.cue.verse ? { verse: S.cue.verse } : {});
  toast('Bible version: ' + abbr.toUpperCase());
}
function cycleVersion() {
  if (S.installed.length < 2) return toast(S.installed.length ? 'Only one Bible version is installed' : 'No Bible version installed');
  const i = S.installed.findIndex((b) => b.abbr === S.trans);
  setTranslation(S.installed[(i + 1) % S.installed.length].abbr);
}
async function setSecondary(abbr) {
  S.settings.secondaryTranslation = abbr && abbr !== S.trans ? abbr : null;
  await saveSettings();
  if (S.settings.secondaryTranslation) await getBible(S.settings.secondaryTranslation);
  await refreshAfterSettings();
  toast(S.settings.secondaryTranslation ? 'Side by side with ' + abbr.toUpperCase() : 'Side by side off');
}

// ---------------------------------------------------------------- playlist (service order) with undo
const UNDO = [];
const REDO = [];
const snapshot = () => ({ svcId: activeService().id, items: JSON.parse(JSON.stringify(activeService().items)) });
function svcEdit(fn) {
  UNDO.push(snapshot());
  if (UNDO.length > 100) UNDO.shift();
  REDO.length = 0;
  fn(activeService());
  saveLib();
  renderService();
}
function restoreSnap(snap) {
  const svc = S.lib.services.find((s) => s.id === snap.svcId);
  if (!svc) return false;
  svc.items = snap.items;
  S.lib.activeServiceId = svc.id;
  // keep the projection and the open views pointing at the restored items
  const byId = new Map(svc.items.map((i) => [i.id, i]));
  if (S.live?.item.id && byId.has(S.live.item.id)) S.live.item = byId.get(S.live.item.id);
  for (const k of Object.keys(S.view)) if (S.view[k]?.item.id && byId.has(S.view[k].item.id)) S.view[k].item = byId.get(S.view[k].item.id);
  saveLib();
  renderServiceSel();
  renderService();
  return true;
}
function playlistUndo(redo = false) {
  const from = redo ? REDO : UNDO;
  const to = redo ? UNDO : REDO;
  const snap = from.pop();
  if (!snap) return toast(redo ? 'Nothing to redo' : 'Nothing to undo');
  to.push(snapshot());
  restoreSnap(snap);
  toast(redo ? 'Redone' : 'Undone');
}
/** Ctrl+Z / Ctrl+Y: text boxes undo their typing; everywhere else the playlist is undone. */
function editCmd(name) {
  if (isTyping() || document.activeElement?.isContentEditable) return document.execCommand(name);
  if (SM.active) return SM[name]();
  playlistUndo(name === 'redo');
}

function renderServiceSel() {
  const sel = $('#serviceSel');
  sel.innerHTML = S.lib.services.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
  sel.value = activeService().id;
}
let dragFrom = null;
function playlistSelected(item) {
  if (item.type === 'bible') return S.mode === 'bible' && S.bibleItem === item;
  const v = S.view[modeFor(item)];
  return S.mode === modeFor(item) && v?.item === item;
}
function renderService() {
  self.remoteSync?.();
  const svc = activeService();
  const ol = $('#serviceList');
  ol.innerHTML = '';
  if (!svc.items.length) {
    ol.innerHTML = `<li class="empty"><b>The playlist is empty</b>Drag songs, Bible passages, media and presentations here, or right-click them and choose Add to playlist.</li>`;
  }
  svc.items.forEach((item, i) => {
    const li = document.createElement('li');
    li.className = 'svc-item';
    li.draggable = true;
    if (playlistSelected(item)) li.classList.add('selected');
    if (S.live?.item === item) li.classList.add('live');
    li.innerHTML =
      `<span class="num">${i + 1}</span><span class="ico">${icon(typeIconFor(item))}</span><div class="meta"><div class="name">${esc(itemTitle(item))}</div><div class="sub">${esc(itemSub(item))}</div></div>` +
      `<button class="mini x" title="Remove from the playlist">${icon('x')}</button>`;
    li.onclick = (e) => {
      if (e.target.closest('.x')) return removeFromService(item);
      select(item, 'service');
    };
    li.ondblclick = (e) => {
      if (!e.target.closest('.x')) select(item, 'service').then(() => goLive(item)); // Holyrics: double-click presents
    };
    li.oncontextmenu = (e) => {
      e.preventDefault();
      ctxMenu(
        [
          { title: itemTitle(item) },
          { label: 'Present', icon: 'cast', onClick: () => select(item, 'service').then(() => goLive(item)) },
          canHaveBg(item) && { label: 'Background…', icon: 'wallpaper', onClick: () => openItemBgPicker(item, li) },
          item.type === 'song' && { label: 'Edit song', icon: 'edit', onClick: () => openSongEditor(songById(item.refId)) },
          item.type === 'text' && { label: 'Edit text', icon: 'edit', onClick: () => openTextEditor(item) },
          item.type === 'media' && mediaById(item.refId)?.type === 'video' && { label: 'Loop this video', icon: 'repeat', tick: videoLoops(item), onClick: () => toggleLoop(item) },
          '-',
          { label: 'Remove from playlist', icon: 'trash', danger: true, onClick: () => removeFromService(item) },
        ],
        { x: e.clientX, y: e.clientY }
      );
    };
    li.ondragstart = (e) => {
      dragFrom = i;
      e.dataTransfer.setData('text/x-svc', String(i));
      e.dataTransfer.effectAllowed = 'move';
    };
    li.ondragover = (e) => {
      if (!e.dataTransfer.types.includes('text/x-svc') && !e.dataTransfer.types.includes('text/x-lib')) return;
      e.preventDefault();
      $$('#serviceList .svc-item').forEach((x) => x.classList.remove('drop-before'));
      li.classList.add('drop-before');
    };
    li.ondragleave = () => li.classList.remove('drop-before');
    li.ondrop = (e) => {
      e.preventDefault();
      e.stopPropagation();
      li.classList.remove('drop-before');
      handleServiceDrop(e, i);
    };
    ol.appendChild(li);
  });
}
function removeFromService(item) {
  svcEdit((svc) => (svc.items = svc.items.filter((x) => x !== item)));
}
/** A video loops when its playlist item says so, otherwise when the video itself does (Media tab → right-click). */
function videoLoops(item) {
  if (item?.type !== 'media') return false;
  return !!(item.loop ?? mediaById(item.refId)?.loop);
}
async function toggleLoop(item) {
  item.loop = !videoLoops(item);
  saveLib();
  await refreshAfterSettings();
}
/** Media tab: this video loops wherever it is shown (a playlist item can still say otherwise). */
async function toggleMediaLoop(m) {
  m.loop = !m.loop;
  saveLib();
  toast(m.loop ? `“${m.name}” loops` : `“${m.name}” plays once`);
  await refreshAfterSettings();
}
/** The Loop button by the video controls: the video on screen starts looping (or stops) without starting again. */
async function toggleLiveLoop() {
  const item = S.live?.item;
  if (item?.type !== 'media') return;
  if (activeService().items.includes(item)) await toggleLoop(item);
  else {
    const m = mediaById(item.refId);
    if (m) await toggleMediaLoop(m);
  }
  renderLiveInfo();
}
function handleServiceDrop(e, targetIdx) {
  const lib = e.dataTransfer.getData('text/x-lib');
  if (lib) {
    const it = JSON.parse(lib);
    svcEdit((svc) => svc.items.splice(targetIdx, 0, { id: uid(), ...it }));
  } else if (dragFrom !== null) {
    const from = dragFrom;
    svcEdit((svc) => {
      const [moved] = svc.items.splice(from, 1);
      svc.items.splice(targetIdx > from ? targetIdx - 1 : targetIdx, 0, moved);
    });
  }
  dragFrom = null;
}
{
  const box = $('#serviceScroll');
  box.ondragover = (e) => {
    if (!e.dataTransfer.types.includes('text/x-svc') && !e.dataTransfer.types.includes('text/x-lib')) return;
    e.preventDefault();
    $('#serviceList').classList.add('drop-end');
  };
  box.ondragleave = (e) => {
    if (!box.contains(e.relatedTarget)) $('#serviceList').classList.remove('drop-end');
  };
  box.ondrop = (e) => {
    e.preventDefault();
    $('#serviceList').classList.remove('drop-end');
    handleServiceDrop(e, activeService().items.length);
  };
}
function addToService(it, quiet = false) {
  const item = { id: uid(), ...stripId(it) };
  svcEdit((svc) => svc.items.push(item));
  if (!quiet) toast(`Added “${itemTitle(item)}” to the playlist`);
  return item;
}
const libDrag = (el, it, extra) => {
  el.draggable = true;
  el.ondragstart = (e) => {
    dragFrom = null;
    e.dataTransfer.setData('text/x-lib', JSON.stringify(it));
    if (extra) for (const [k, v] of Object.entries(extra)) e.dataTransfer.setData(k, v);
    e.dataTransfer.effectAllowed = 'copy';
  };
};
$('#btnUndo').onclick = () => playlistUndo(false);
$('#btnRedo').onclick = () => playlistUndo(true);

// services
$('#serviceSel').onchange = (e) => {
  S.lib.activeServiceId = e.target.value;
  saveLib();
  renderService();
};
$('#btnSvcNew').onclick = () =>
  prompt2(
    'New service',
    new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }),
    (name) => {
      const s = { id: uid(), name, items: [] };
      S.lib.services.push(s);
      S.lib.activeServiceId = s.id;
      saveLib();
      renderServiceSel();
      renderService();
    },
    'Create'
  );
$('#btnSvcMenu').onclick = (e) =>
  ctxMenu(
    [
      { title: activeService().name },
      { label: 'Rename…', icon: 'edit', onClick: renameService },
      { label: 'Duplicate', icon: 'copy', onClick: duplicateService },
      '-',
      { label: 'Delete service', icon: 'trash', danger: true, disabled: S.lib.services.length < 2, onClick: deleteService },
    ],
    { anchor: e.currentTarget }
  );
function renameService() {
  prompt2('Rename service', activeService().name, (name) => {
    activeService().name = name;
    saveLib();
    renderServiceSel();
  });
}
function duplicateService() {
  const s = activeService();
  const copy = { id: uid(), name: s.name + ' (copy)', items: s.items.map((it) => ({ ...it, id: uid() })) };
  S.lib.services.push(copy);
  S.lib.activeServiceId = copy.id;
  saveLib();
  renderServiceSel();
  renderService();
}
async function deleteService() {
  if (S.lib.services.length < 2) return;
  const s = activeService();
  if (!(await confirmDialog({ title: `Delete “${s.name}”?`, message: 'Only the playlist is deleted. Songs, media and presentations stay in your library.', ok: 'Delete', danger: true }))) return;
  S.lib.services = S.lib.services.filter((x) => x !== s);
  S.lib.activeServiceId = S.lib.services[0].id;
  saveLib();
  renderServiceSel();
  renderService();
}
$('#btnAddText').onclick = () => openTextEditor(null);
$('#btnQuick').onclick = () => openTextEditor(null);

// ---------------------------------------------------------------- slide cards (songs & presentations)
function renderView(m) {
  if (m === 'songs') {
    renderSongHead();
    renderCards($('#songCards'), S.view.songs, S.settings.cardMode === 'pics', 'Select a song on the left, or a song in the playlist.');
    renderJump();
    renderThemeStrip('song');
    renderSongs();
  } else if (m === 'pres') {
    renderPresHead();
    renderCards($('#presCards'), S.view.pres, true, 'Select a presentation on the left.');
    renderPres();
  } else if (m === 'media') renderMedia();
}
function renderCards(box, v, pics, emptyText) {
  box.innerHTML = '';
  box.classList.toggle('pics', !!pics);
  if (!v) {
    box.innerHTML = `<div class="empty">${esc(emptyText)}</div>`;
    return;
  }
  if (!v.slides.length) {
    box.innerHTML = `<div class="empty"><b>No slides</b>Check the lyrics or the file.</div>`;
    return;
  }
  // A medley: each song's slides start under its name, which stays at the top while its slides scroll past.
  const medley = v.slides.some((s) => s.song);
  box.classList.toggle('medley', medley);
  let songNow = null;
  v.slides.forEach((slide, i) => {
    if (medley && !slide.title && (slide.song || '') !== songNow) {
      songNow = slide.song || '';
      const n = v.slides.filter((s) => (s.song || '') === songNow && !s.title).length;
      const d = document.createElement('div');
      d.className = 'song-div';
      d.innerHTML = `<b>${esc(songNow || itemTitle(v.item))}</b><span>${plural(n, 'slide')}</span>`;
      d.onclick = () => jumpTo(box, v, i);
      box.appendChild(d);
    }
    const c = document.createElement('div');
    c.className = 'card';
    let body;
    if (pics) body = '<div class="host"></div>';
    else if (slide.title) body = `<div class="c-body title-slide">${esc(slide.content.text)}${slide.content.footer ? `<span>${esc(slide.content.footer)}</span>` : ''}</div>`;
    else body = `<div class="c-body">${esc(slide.content.text)}</div>`;
    c.innerHTML = `<div class="c-head"><span class="tag" style="--g:${groupColor(slide.label, v.item.type)}">${esc(slide.label || 'Slide')}</span><span class="n">${i + 1}</span></div>${body}`;
    // A click previews the slide; a double-click (or Enter) shows it.
    c.onclick = () => {
      v.cursor = i;
      markCards(box, v);
      cue(v.item, i, v.slides);
    };
    c.ondblclick = () => goLive(v.item, i, v.slides);
    const pres = v.item.type === 'presentation' ? presById(v.item.refId) : null;
    if (pres?.kind === 'design')
      c.oncontextmenu = (e) => {
        e.preventDefault();
        ctxMenu(
          [
            { title: 'Slide ' + (i + 1) },
            { label: 'Show', icon: 'cast', onClick: () => goLive(v.item, i, v.slides) },
            { label: 'Edit this slide', icon: 'edit', onClick: () => openSlideMaker(pres, i) },
          ],
          { x: e.clientX, y: e.clientY }
        );
      };
    c.style.setProperty('--i', Math.min(i, 30));
    box.appendChild(c);
    if (pics) Render.renderStatic($('.host', c), { content: slide.content, background: slide.background, style: slide.style }, S.settings);
  });
  markCards(box, v);
}
function markCards(box, v, block = 'nearest', target = null) {
  if (!v) return;
  const cards = $$('.card', box);
  const liveHere = S.live?.item === v.item;
  cards.forEach((c, i) => {
    const live = liveHere && S.live.index === i;
    c.classList.toggle('live', live);
    c.classList.toggle('cursor', !live && v.cursor === i);
  });
  cards[target ?? (liveHere ? S.live.index : v.cursor)]?.scrollIntoView({ block });
  if (box.id === 'songCards') markJump(v);
}
/** Go to a slide from the jump bar or a song's name: it moves to the top of the list and shows in the Preview. */
function jumpTo(box, v, i) {
  v.cursor = i;
  markCards(box, v, 'start', i);
  cue(v.item, i, v.slides);
}

// ---------------------------------------------------------------- song jump bar and "find a line"
// Long songs and medleys: a bar above the slides with every part (grouped under each song's name in a medley), and a
// box to find a line by typing a few of its words.
/** The parts of a song in order: [{ i (first slide), end (last slide), label, song }]. */
function songStops(slides) {
  const stops = [];
  slides.forEach((s, i) => {
    if (s.title) return;
    const last = stops[stops.length - 1];
    if (last && last.end === i - 1 && last.label === s.label && last.song === (s.song || '')) last.end = i;
    else stops.push({ i, end: i, label: s.label || '', song: s.song || '' });
  });
  return stops;
}
const firstWords = (text, n = 3) => {
  const w = String(text || '').split(/\s+/).filter(Boolean);
  return w.slice(0, n).join(' ') + (w.length > n ? '…' : '');
};
function renderJump() {
  const bar = $('#songJump');
  const v = S.view.songs;
  const parts = $('.jb-parts', bar);
  closeSongFind(false);
  if (!v || v.slides.length < 2) {
    bar.classList.add('hidden');
    return;
  }
  bar.classList.remove('hidden');
  const stops = songStops(v.slides);
  const named = stops.some((s) => s.label || s.song);
  let html = '';
  let song = null;
  if (named && stops.length > 1)
    stops.forEach((st) => {
      if (st.song !== song) {
        song = st.song;
        if (song) html += `<button class="jb-song" data-i="${st.i}" title="Go to ${esc(song)}">${esc(song)}</button>`;
      }
      const name = st.label && st.label !== st.song ? st.label : firstWords(v.slides[st.i].content.text); // a song with no parts: its first words
      const short = st.label && PART_RE.test(st.label) ? abbrevLabel(st.label) : name;
      html += `<button class="jb-part${short.length > 4 ? ' long' : ''}" data-i="${st.i}" data-end="${st.end}" style="--g:${groupColor(st.label, 'song')}" title="${esc(name)}: ${esc(firstWords(v.slides[st.i].content.text, 8))}">${esc(short)}</button>`;
    });
  parts.innerHTML = html || `<span class="jb-none">Type a few words of a line to find it in this song.</span>`;
  $$('button', parts).forEach((b) => {
    b.onclick = () => jumpTo($('#songCards'), v, +b.dataset.i);
    b.ondblclick = () => goLive(v.item, +b.dataset.i, v.slides);
  });
  markJump(v);
}
function markJump(v) {
  const bar = $('#songJump');
  if (!bar || S.view.songs !== v) return;
  const live = S.live?.item === v.item ? S.live.index : -1;
  $$('.jb-part', bar).forEach((b) => {
    const a = +b.dataset.i;
    const z = +b.dataset.end;
    const on = live >= a && live <= z;
    b.classList.toggle('live', on);
    b.classList.toggle('cursor', !on && v.cursor >= a && v.cursor <= z);
  });
  // Keep the part on screen in view when the bar has more parts than fit.
  const parts = $('.jb-parts', bar);
  const b = $('.jb-part.live', parts) || $('.jb-part.cursor', parts);
  if (b && parts.scrollHeight > parts.clientHeight + 2) {
    const top = b.offsetTop - parts.offsetTop;
    if (top < parts.scrollTop || top + b.offsetHeight > parts.scrollTop + parts.clientHeight) parts.scrollTop = top - 4;
  }
}
/** Find a line: the slides with all the typed words light up; the next one after the slide on screen is picked. */
const SF = { saved: null, hits: [], at: -1 };
function songFindRun() {
  const v = S.view.songs;
  const inp = $('#songFindIn');
  const box = $('#songCards');
  const words = queryWords(inp.value);
  const cards = $$('.card', box);
  SF.hits = v && words.length ? v.slides.map((s, i) => (hasAll(normTxt(s.content.text), words) ? i : -1)).filter((i) => i >= 0) : [];
  cards.forEach((c, i) => c.classList.toggle('found', SF.hits.includes(i)));
  $('#songJump').classList.toggle('none', !!words.length && !SF.hits.length);
  if (!SF.hits.length) {
    SF.at = -1;
    $('#songFindN').textContent = words.length ? 'No match' : '';
    cards.forEach((c) => c.classList.remove('found-now'));
    return;
  }
  // Start from the slide on screen: the choir is more likely to be heading for what comes next.
  const from = S.live?.item === v.item ? S.live.index : SF.saved?.cursor ?? 0;
  const k = SF.hits.findIndex((i) => i >= from);
  songFindPick(k < 0 ? 0 : k);
}
function songFindPick(k) {
  const v = S.view.songs;
  if (!v || !SF.hits.length) return;
  SF.at = (k + SF.hits.length) % SF.hits.length;
  const i = SF.hits[SF.at];
  $$('.card', $('#songCards')).forEach((c, j) => c.classList.toggle('found-now', j === i));
  $('#songFindN').textContent = SF.hits.length > 1 ? `${SF.at + 1} of ${SF.hits.length}` : '1 match';
  v.cursor = i;
  markCards($('#songCards'), v, 'center', i);
  cue(v.item, i, v.slides);
}
/** Where things were before the search, for Esc. Kept as soon as the search starts, not only when the box gets the focus. */
function saveSongFind() {
  const v = S.view.songs;
  if (v && !SF.saved) SF.saved = { item: v.item, cursor: v.cursor, cue: S.cue };
}
function openSongFind(first = '') {
  const inp = $('#songFindIn');
  if (!S.view.songs || $('#songJump').classList.contains('hidden')) return;
  saveSongFind();
  inp.focus();
  if (first) {
    inp.value = first;
    songFindRun();
  }
}
/** restore: Esc puts the Preview and the highlighted slide back as they were. */
function closeSongFind(restore) {
  const inp = $('#songFindIn');
  if (!inp) return;
  const v = S.view.songs;
  if (restore && SF.saved && v && SF.saved.item === v.item) {
    v.cursor = SF.saved.cursor;
    S.cue = SF.saved.cue;
    renderCue();
    markCards($('#songCards'), v);
  }
  SF.saved = null;
  SF.hits = [];
  SF.at = -1;
  inp.value = '';
  $('#songFindN').textContent = '';
  $('#songJump').classList.remove('none');
  $$('#songCards .card').forEach((c) => c.classList.remove('found', 'found-now'));
  if (document.activeElement === inp) inp.blur();
}
{
  const inp = $('#songFindIn');
  inp.onfocus = saveSongFind;
  inp.oninput = () => {
    saveSongFind();
    songFindRun();
  };
  inp.onkeydown = (e) => {
    const v = S.view.songs;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || (e.key === 'Tab' && SF.hits.length)) {
      e.preventDefault();
      songFindPick(SF.at + (e.key === 'ArrowUp' || (e.key === 'Tab' && e.shiftKey) ? -1 : 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      const i = SF.hits[SF.at];
      SF.saved = null;
      closeSongFind(false);
      if (v && i != null) goLive(v.item, i, v.slides);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeSongFind(true);
    }
  };
  // Clicking elsewhere (a slide, say) ends the search and keeps what was picked.
  inp.onblur = () => setTimeout(() => document.activeElement !== inp && inp.value && closeSongFind(false), 150);
}
function renderMarks() {
  markCue();
  markCards($('#songCards'), S.view.songs);
  markCards($('#presCards'), S.view.pres);
  markBible();
  $$('#mediaGrid .media-card').forEach((c) => c.classList.toggle('live', S.live?.item.type === 'media' && S.live.item.refId === c.dataset.id));
}
new ResizeObserver(() => Render.rescaleAll($('#songCards'))).observe($('#songCards'));
new ResizeObserver(() => Render.rescaleAll($('#presCards'))).observe($('#presCards'));
window.addEventListener('resize', () => Render.rescaleAll());

function renderSongHead() {
  const head = $('#songHead');
  const v = S.view.songs;
  if (!v) {
    head.innerHTML = `<div class="ih-title"><b>No song selected</b></div>`;
    return;
  }
  const { item, slides } = v;
  const inService = activeService().items.includes(item);
  const own = ownThemeId(item);
  const def = defaultTheme('song');
  head.innerHTML =
    `<div class="ih-title"><b>${esc(itemTitle(item))}</b><span>${esc(itemDetail(item, slides.length))}</span></div>` +
    `<div class="ih-actions">` +
    `<span class="lbl">Theme</span><select id="ihTheme" title="Theme for this song"><option value="">Default — ${esc(def.name)}</option>${S.lib.themes.map((t) => `<option value="${t.id}" ${t.id === own ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>` +
    `<button class="btn" id="ihBg" title="Background for this song. You can also drag a photo or video onto the slides."><span class="bg-mini"></span>Background</button>` +
    (item.type === 'song'
      ? `<span class="lbl" title="Lines of lyrics on each slide">Lines</span><div class="seg" id="ihLines" title="Lines of lyrics on each slide. Auto = ${+S.settings.linesPerSlide ? 'up to ' + S.settings.linesPerSlide : 'as written'} (Settings)">${[['', 'Auto'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']].map(([v, l]) => `<button data-v="${v}">${l}</button>`).join('')}</div>`
      : '') +
    `<button class="btn" id="ihEdit">${icon('edit')}Edit</button>` +
    (inService ? '' : `<button class="btn" id="ihAdd" title="Add to the playlist">${icon('plus')}Playlist</button>`) +
    `<label class="chk" title="Show pictures of the slides instead of the words"><input type="checkbox" id="ihPics" ${S.settings.cardMode === 'pics' ? 'checked' : ''}>Pictures</label>` +
    `</div>`;
  $('#ihTheme', head).onchange = (e) => setItemTheme(item, e.target.value);
  const song = item.type === 'song' ? songById(item.refId) : null;
  if (song) {
    const cur = song.lines != null && song.lines !== '' ? String(song.lines) : '';
    $$('#ihLines button', head).forEach((b) => {
      b.classList.toggle('active', b.dataset.v === cur);
      b.onclick = async () => {
        song.lines = b.dataset.v === '' ? null : +b.dataset.v;
        saveLib();
        await refreshAfterSettings();
      };
    });
  }
  paintMini($('.bg-mini', head), resolveBg(item).ref);
  $('#ihBg', head).onclick = (e) => openItemBgPicker(item, e.currentTarget);
  $('#ihEdit', head).onclick = () => (item.type === 'song' ? openSongEditor(songById(item.refId)) : openTextEditor(item));
  if ($('#ihAdd', head)) $('#ihAdd', head).onclick = () => (S.view.songs.item = addToService(item)) && renderSongHead();
  $('#ihPics', head).onchange = (e) => {
    S.settings.cardMode = e.target.checked ? 'pics' : 'text';
    saveSettings();
    renderCards($('#songCards'), S.view.songs, e.target.checked, '');
  };
}
// Drag a photo or video (from the Media tab or the computer) onto a song's slides to make it its background.
{
  const grid = $('#songCards');
  const accepts = (e) => canHaveBg(S.view.songs?.item) && (e.dataTransfer.types.includes('text/x-media') || e.dataTransfer.types.includes('Files'));
  grid.ondragover = (e) => {
    if (!accepts(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    grid.classList.add('drop-bg');
  };
  grid.ondragleave = (e) => {
    if (!grid.contains(e.relatedTarget)) grid.classList.remove('drop-bg');
  };
  grid.ondrop = async (e) => {
    grid.classList.remove('drop-bg');
    const item = S.view.songs?.item;
    if (!accepts(e)) return;
    e.preventDefault();
    let id = e.dataTransfer.getData('text/x-media');
    if (!id) {
      const paths = [...e.dataTransfer.files].map((f) => api.pathForFile(f)).filter((p) => p && MEDIA_RE.test(p));
      if (!paths.length) return toast('Drop a photo or video to use it as the background', true);
      const items = await api.media.importPaths(paths.slice(0, 1));
      addMedia(items, true);
      id = items[0]?.id;
    }
    if (!id) return;
    await setItemBg(item, 'media:' + id);
    toast(`Background for “${itemTitle(item)}”: ${bgName('media:' + id)}`);
  };
}

// ---------------------------------------------------------------- songs library
function renderSongs() {
  const q = $('#songSearch').value.trim();
  const words = queryWords(q);
  const list = $('#songList');
  const songs = S.lib.songs
    .filter((s) => {
      if (!words.length) return true;
      const ix = songIndex(s);
      return hasAll(ix.title + ' ' + ix.author + ' ' + ix.all, words);
    })
    .sort((a, b) => {
      // title matches first, then lyric matches, each alphabetical
      const ta = words.length && hasAll(songIndex(a).title, words) ? 0 : 1;
      const tb = words.length && hasAll(songIndex(b).title, words) ? 0 : 1;
      return ta - tb || a.title.localeCompare(b.title);
    });
  $('#songCount').textContent = S.lib.songs.length;
  list.innerHTML = songs.length
    ? ''
    : `<li class="empty">${q ? `No songs match “${esc(q)}”.` : 'No songs yet. Click New to type one in, or find one online.'}<button class="btn sf-find" id="songFindOnline">${icon('globe')}Find ${q ? `“${esc(q)}”` : 'a song'} online</button></li>`;
  if (!songs.length) $('#songFindOnline').onclick = () => openSongFinder(q);
  const cur = S.view.songs?.item;
  songs.forEach((song) => {
    const li = document.createElement('li');
    const item = { type: 'song', refId: song.id };
    if (cur?.type === 'song' && cur.refId === song.id) li.classList.add('selected');
    const hit = words.length && !hasAll(songIndex(song).title, words) ? songIndex(song).lines.find((l) => hasAll(l.n, words)) || songIndex(song).lines.find((l) => hasAll(l.n, words.slice(0, 1))) : null;
    li.innerHTML = `<div class="meta"><div class="name">${esc(song.title)}</div><div class="sub">${hit ? markWords(hit.raw, words) : esc(song.author || firstLyric(song.lyrics))}</div></div>`;
    li.onclick = () => select(item, 'library');
    li.ondblclick = () => addToService(item);
    li.oncontextmenu = (e) => {
      e.preventDefault();
      ctxMenu(
        [
          { title: song.title },
          { label: 'Present', icon: 'cast', onClick: () => select(item).then(() => goLive(S.view.songs.item, 0)) },
          { label: 'Add to playlist', icon: 'plus', onClick: () => addToService(item) },
          { label: 'Edit song', icon: 'edit', onClick: () => openSongEditor(song) },
          '-',
          { label: 'Delete song', icon: 'trash', danger: true, onClick: () => deleteSong(song) },
        ],
        { x: e.clientX, y: e.clientY }
      );
    };
    libDrag(li, item);
    list.appendChild(li);
  });
}
async function deleteSong(song) {
  const ok = await confirmDialog({ title: `Delete “${song.title}”?`, message: 'The song is removed from the library and from every playlist. This cannot be undone.', ok: 'Delete song', danger: true });
  if (!ok) return false;
  S.lib.songs = S.lib.songs.filter((x) => x.id !== song.id);
  S.lib.services.forEach((sv) => (sv.items = sv.items.filter((it) => !(it.type === 'song' && it.refId === song.id))));
  if (S.view.songs?.item.type === 'song' && S.view.songs.item.refId === song.id) S.view.songs = null;
  saveLib();
  renderAll();
  return true;
}
$('#songSearch').oninput = renderSongs;
$('#songSearch').onkeydown = (e) => {
  if (e.key === 'Enter') {
    const first = $('#songList li:not(.empty)');
    if (first) first.click();
    e.target.blur();
  }
};
$('#btnNewSong').onclick = () => openSongEditor(null);
$('#btnFindSong').onclick = () => openSongFinder($('#songSearch').value.trim());
$('#btnImportSongs').onclick = importSongs;
function importSongs() {
  openSongImport('holyrics');
}
setupDrop($('#songLib'), (paths) => {
  const ok = paths.filter((p) => /\.(txt|xml)$/i.test(p));
  if (!ok.length) return toast('Drop .txt or OpenLyrics .xml song files', true);
  importSongFiles(ok);
});

// ---------------------------------------------------------------- editors
const themeOptions = (cur, kind = 'song') =>
  `<option value="">Default — ${esc(defaultTheme(kind).name)}</option>` + S.lib.themes.map((t) => `<option value="${t.id}" ${t.id === cur ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
const bgBtnHtml = (id) => `<button class="btn" id="${id}" style="justify-content:flex-start"><span class="bg-mini"></span><span class="bg-lbl"></span></button>`;
/** draft: the start of a new song (from Find a song online). */
function openSongEditor(song, draft = null) {
  const isNew = !song;
  const s = song ? { ...song } : { id: uid(), title: '', author: '', ccli: '', arrangement: '', lyrics: '[Verse 1]\n\n\n[Chorus]\n', bg: '', themeId: '', ...(draft || {}) };
  s.bg = normBgRef(s.bg);
  const body = document.createElement('div');
  body.innerHTML = `
    <div class="form-grid three">
      <div class="field"><label>Title</label><input id="fTitle" value="${esc(s.title)}" placeholder="Song title"></div>
      <div class="field"><label>Author / artist</label><input id="fAuthor" value="${esc(s.author)}"></div>
      <div class="field"><label>CCLI # <span class="val">optional</span></label><input id="fCcli" value="${esc(s.ccli)}"></div>
    </div>
    <div class="form-grid three" style="margin-top:10px">
      <div class="field"><label>Order <span class="val">optional — e.g. V1 C V2 C B C</span></label><input id="fArr" value="${esc(s.arrangement || '')}" placeholder="Leave empty to use the order written below"></div>
      <div class="field"><label>Theme</label><select id="fTheme">${themeOptions(s.themeId)}</select></div>
      <div class="field"><label>Background</label>${bgBtnHtml('fBg')}</div>
    </div>
    <label class="check-row"><input type="checkbox" id="fCredit" ${s.showCredit ? 'checked' : ''}>Show title, author and CCLI number on the first slide</label>
    <div class="editor-cols">
      <div class="field"><label>Lyrics <span class="val">[Verse 1], [Chorus], [Bridge]… · a blank line starts a new slide</span></label><textarea id="lyricsInput" spellcheck="false">${esc(s.lyrics)}</textarea></div>
      <div class="field"><label>Slides <span class="val" id="spCount"></span></label><div class="split-preview" id="splitPrev"></div></div>
    </div>`;
  const theme = () => themeById($('#fTheme', body).value) || defaultTheme('song');
  const bgRef = () => s.bg || normBgRef(theme().bg) || 'none';
  let previewTimer;
  const preview = () => {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      const slides = songSlides({ lyrics: $('#lyricsInput', body).value, arrangement: $('#fArr', body).value }, bgObj(bgRef()), theme().style);
      $('#spCount', body).textContent = slides.length ? plural(slides.length, 'slide') : '';
      const box = $('#splitPrev', body);
      box.innerHTML = slides.length ? '' : '<div class="empty">Slides appear here as you type.</div>';
      slides.forEach((sl, i) => {
        const row = document.createElement('div');
        row.className = 'sp';
        row.innerHTML = `<div class="host"></div><div><b>${i + 1}. ${esc(sl.label || 'Slide')}</b><div class="t">${esc(sl.content.text)}</div></div>`;
        box.appendChild(row);
        Render.renderStatic($('.host', row), { content: sl.content, background: sl.background, style: sl.style }, S.settings);
      });
    }, 120);
  };
  const paintBg = () => {
    const b = $('#fBg', body);
    paintMini($('.bg-mini', b), bgRef());
    $('.bg-lbl', b).textContent = s.bg ? bgName(s.bg) : `From theme — ${bgName(normBgRef(theme().bg) || 'none')}`;
  };
  const footer = [
    ...(!isNew ? [btn('Delete song', 'danger', async () => (await deleteSong(song)) && close(), 'trash'), spacer()] : []),
    btn('Cancel', '', () => close()),
    btn(isNew ? 'Create song' : 'Save', 'primary', async () => {
      s.title = $('#fTitle', body).value.trim() || 'Untitled song';
      s.author = $('#fAuthor', body).value.trim();
      s.ccli = $('#fCcli', body).value.trim();
      s.arrangement = $('#fArr', body).value.trim();
      s.lyrics = $('#lyricsInput', body).value;
      s.showCredit = $('#fCredit', body).checked;
      s.themeId = $('#fTheme', body).value;
      if (isNew) S.lib.songs.push(s);
      else Object.assign(song, s);
      saveLib();
      close();
      renderSongs();
      renderService();
      if (isNew) await select({ type: 'song', refId: s.id });
      else await refreshAfterSettings();
      toast(isNew ? 'Song created' : 'Song saved');
    }),
  ];
  const { close } = modal({ title: isNew ? 'New song' : 'Edit song', body, footer, size: 'wide' });
  $('#lyricsInput', body).oninput = preview;
  $('#fArr', body).oninput = preview;
  $('#fTheme', body).onchange = () => {
    paintBg();
    preview();
  };
  $('#fBg', body).onclick = (e) =>
    openBgPicker({
      anchor: e.currentTarget,
      title: 'Background for this song',
      sub: 'Leave it on “From the theme” to use the theme’s background',
      value: s.bg,
      inherit: { name: bgName(normBgRef(theme().bg) || 'none') },
      onPick: (ref) => {
        s.bg = ref;
        paintBg();
        preview();
      },
    });
  paintBg();
  preview();
  $('#fTitle', body).focus();
}

/**
 * Quick slide: type, and ⌘/Ctrl+Enter puts it on screen straight away (it is kept in the playlist too).
 * Also edits text items already in the playlist.
 */
function openTextEditor(item) {
  const isNew = !item;
  const it = item || { type: 'text', title: '', text: '', bg: '', themeId: S.settings.quickTheme || '' };
  let bg = normBgRef(it.bg);
  const body = document.createElement('div');
  body.className = 'quick';
  body.innerHTML = `
    <div>
      <div class="field"><label>Words <span class="val">a blank line starts the next slide · ${MODK}Enter shows it now</span></label><textarea id="tText" spellcheck="true" placeholder="Welcome!&#10;&#10;Tea and coffee in the hall after the service">${esc(it.text)}</textarea></div>
      <div class="form-grid three" style="margin-top:10px">
        <div class="field"><label>Name in the playlist <span class="val">optional</span></label><input id="tTitle" value="${esc(it.title)}" placeholder="From the first line"></div>
        <div class="field"><label>Theme</label><select id="tTheme">${themeOptions(it.themeId)}</select></div>
        <div class="field"><label>Background</label>${bgBtnHtml('tBg')}</div>
      </div>
    </div>
    <div class="qp"><div class="preview" id="tPv"></div><div class="cap" id="tPvCap"></div></div>`;
  const theme = () => themeById($('#tTheme', body).value) || defaultTheme('song');
  const paintBg = () => {
    const b = $('#tBg', body);
    paintMini($('.bg-mini', b), bg || normBgRef(theme().bg) || 'none');
    $('.bg-lbl', b).textContent = bg ? bgName(bg) : `From theme — ${bgName(normBgRef(theme().bg) || 'none')}`;
  };
  // The preview follows the slide the cursor is in.
  let pvTimer;
  const preview = () => {
    clearTimeout(pvTimer);
    pvTimer = setTimeout(() => {
      const ta = $('#tText', body);
      const slides = songSlides({ lyrics: ta.value }, bgObj(bg || normBgRef(theme().bg) || 'none'), theme().style);
      const before = ta.value.slice(0, ta.selectionStart);
      const idx = clamp(songSlides({ lyrics: before + 'x' }, null, null).length - 1, 0, Math.max(0, slides.length - 1));
      const sl = slides[idx];
      Render.renderStatic($('#tPv', body), sl ? { content: sl.content, background: sl.background, style: sl.style } : { background: bgObj(bg || normBgRef(theme().bg) || 'none') }, S.settings);
      $('#tPvCap', body).textContent = slides.length ? `Slide ${idx + 1} of ${slides.length}` : 'Type to see the slide';
    }, 60);
  };
  const collect = () => {
    it.text = $('#tText', body).value;
    it.title = $('#tTitle', body).value.trim() || firstLyric(it.text).slice(0, 48) || 'Text';
    it.bg = bg;
    it.themeId = $('#tTheme', body).value;
    S.settings.quickTheme = it.themeId;
    saveSettings();
  };
  const save = async (show) => {
    if (!$('#tText', body).value.trim()) return toast('Type the words first', true);
    collect();
    close();
    let target = it;
    if (isNew) target = addToService(it, true);
    else saveLib();
    if (isNew || show) await select(target, 'service', { show: false });
    else await refreshAfterSettings();
    if (show) await goLive(target, 0);
    toast(show ? 'On screen — also saved in the playlist' : isNew ? 'Added to the playlist' : 'Saved');
  };
  const { close } = modal({
    title: isNew ? 'Quick slide' : 'Edit text slide',
    body,
    size: 'wide',
    footer: [btn('Cancel', '', () => close()), spacer(), btn(isNew ? 'Add to playlist' : 'Save', '', () => save(false)), btn('Show now', 'primary', () => save(true), 'cast')],
  });
  const ta = $('#tText', body);
  ta.oninput = preview;
  ta.onkeyup = preview;
  ta.onclick = preview;
  ta.onkeydown = (e) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      e.stopPropagation(); // not also "add verses to the playlist"
      save(true);
    }
  };
  $('#tTheme', body).onchange = () => (paintBg(), preview());
  $('#tBg', body).onclick = (e) =>
    openBgPicker({
      anchor: e.currentTarget,
      title: 'Background for these slides',
      value: bg,
      inherit: { name: bgName(normBgRef(theme().bg) || 'none') },
      onPick: (ref) => {
        bg = ref;
        paintBg();
        preview();
      },
    });
  paintBg();
  requestAnimationFrame(preview);
  ta.focus();
}

// ---------------------------------------------------------------- bible tab
function bibleNow() {
  return S.bibles.get(S.trans);
}
function saveBibleView() {
  S.settings.bibleView = { book: BV.book, chapter: BV.chapter };
  clearTimeout(saveBibleView.t);
  saveBibleView.t = setTimeout(saveSettings, 600);
}
/** Open a reference in the Bible tab without projecting it. */
function navBibleTo(ref) {
  const r = typeof ref === 'string' ? parseRef(ref) : ref;
  if (!r) return false;
  const bible = bibleNow();
  const book = bible?.books.find((b) => b.nr === r.book);
  if (bible && (!book || !book.chapters[r.chapter - 1])) return false;
  BV.book = r.book;
  BV.chapter = r.chapter;
  const vs = refVerses(r);
  BV.cursor = r.ranges ? r.ranges[0][0] : 1;
  BV.sel = vs.size ? vs : new Set([BV.cursor]);
  BV.anchor = BV.cursor;
  saveBibleView();
  if (S.mode === 'bible') renderBible();
  return true;
}
function renderBible() {
  renderVersions();
  const bible = bibleNow();
  if (!bible) {
    $('#bBooks').innerHTML = '';
    $('#bChapters').innerHTML = '';
    $('#bVerseTitle').textContent = 'No Bible installed';
    $('#bVerses').innerHTML = `<div class="empty"><b>Download a Bible version</b>Free versions download once and then work without internet.
      <div class="row"><button class="btn primary" data-q="kjv">${icon('download')}KJV</button><button class="btn primary" data-q="web">${icon('download')}WEB</button><button class="btn primary" data-q="asv">${icon('download')}ASV</button><button class="btn" data-more>More versions…</button></div></div>`;
    $$('[data-q]', $('#bVerses')).forEach((b) => (b.onclick = () => quickDownload(b.dataset.q, b)));
    $('[data-more]', $('#bVerses')).onclick = () => openSettings('bible');
    return;
  }
  if (!bible.books.find((b) => b.nr === BV.book)) BV.book = bible.books[0].nr;
  renderBooks();
  renderChapters();
  renderVerses();
}
function renderVersions() {
  const box = $('#bVersions');
  box.innerHTML = S.installed
    .map((b, i) => `<button data-a="${esc(b.abbr)}" class="${b.abbr === S.trans ? 'active' : ''}${b.abbr === S.settings.secondaryTranslation ? ' second' : ''}" title="${esc(b.name)}${i < 9 ? ` (Alt+${i + 1})` : ''} — B changes version">${esc(b.abbr.toUpperCase())}</button>`)
    .join('') + `<button class="get" data-get title="Download more versions">+ Get…</button>`;
  $$('[data-a]', box).forEach((b) => (b.onclick = () => setTranslation(b.dataset.a)));
  $('[data-get]', box).onclick = () => openSettings('bible');
  const sec = $('#bSecond');
  sec.innerHTML = `<option value="">Off</option>` + S.installed.filter((b) => b.abbr !== S.trans).map((b) => `<option value="${esc(b.abbr)}">${esc(b.abbr.toUpperCase())}</option>`).join('');
  sec.value = S.settings.secondaryTranslation && S.settings.secondaryTranslation !== S.trans ? S.settings.secondaryTranslation : '';
  $('#bPer').value = String(S.settings.versesPerSlide || 1);
}
const liveBibleSlide = () => (S.live?.item.type === 'bible' ? S.live.slides[S.live.index] : null);
function renderBooks() {
  const bible = bibleNow();
  const box = $('#bBooks');
  const lb = liveBibleSlide()?.book;
  box.innerHTML = '';
  [
    ['Old Testament', bible.books.filter((b) => b.nr < 40)],
    ['New Testament', bible.books.filter((b) => b.nr >= 40 && b.nr <= 66)],
    ['Other books', bible.books.filter((b) => b.nr > 66)],
  ].forEach(([title, books]) => {
    if (!books.length) return;
    box.insertAdjacentHTML('beforeend', `<div class="book-sec">${title}</div><div class="book-grid"></div>`);
    const grid = box.lastElementChild;
    books.forEach((b) => {
      const x = document.createElement('button');
      x.textContent = b.name;
      x.title = b.name;
      x.className = (b.nr === BV.book ? 'active' : '') + (b.nr === lb ? ' has-live' : '');
      x.onclick = () => {
        BV.book = b.nr;
        BV.chapter = 1;
        BV.cursor = 1;
        BV.sel = new Set([1]);
        BV.anchor = 1;
        closeBibleSearch(false);
        saveBibleView();
        renderBooks();
        renderChapters();
        renderVerses();
      };
      grid.appendChild(x);
    });
  });
  $('#bBooks .active')?.scrollIntoView({ block: 'nearest' });
}
function renderChapters() {
  const bible = bibleNow();
  const book = bible.books.find((b) => b.nr === BV.book);
  const ls = liveBibleSlide();
  $('#bChapTitle').textContent = book.name;
  const box = $('#bChapters');
  box.innerHTML = '<div class="chap-grid"></div>';
  const grid = box.firstChild;
  book.chapters.forEach((_, i) => {
    const x = document.createElement('button');
    x.textContent = i + 1;
    x.className = (i + 1 === BV.chapter ? 'active' : '') + (ls && ls.book === BV.book && ls.chapter === i + 1 ? ' has-live' : '');
    x.onclick = () => {
      BV.chapter = i + 1;
      BV.cursor = 1;
      BV.sel = new Set([1]);
      BV.anchor = 1;
      closeBibleSearch(false);
      saveBibleView();
      renderChapters();
      renderVerses();
      $('#bVerses').scrollTop = 0;
    };
    grid.appendChild(x);
  });
  $('#bChapters .active')?.scrollIntoView({ block: 'nearest' });
}
function renderVerses() {
  if (BV.searching) return runBibleSearch();
  const bible = bibleNow();
  const book = bible.books.find((b) => b.nr === BV.book);
  const ch = book.chapters[BV.chapter - 1] || [];
  const second = S.settings.secondaryTranslation ? S.bibles.get(S.settings.secondaryTranslation) : null;
  const sCh = second?.books.find((b) => b.nr === BV.book)?.chapters[BV.chapter - 1];
  BV.cursor = clamp(BV.cursor, 1, Math.max(1, ch.length));
  $('#bVerseTitle').textContent = `${book.name} ${BV.chapter}  ·  ${S.trans.toUpperCase()}${second ? ' + ' + second.abbr.toUpperCase() : ''}`;
  const box = $('#bVerses');
  box.innerHTML = ch
    .map((t, i) => (t ? `<div class="vrow" data-v="${i + 1}"><span class="vn">${i + 1}</span><span class="vt">${esc(t)}${sCh?.[i] ? `<span class="alt">${esc(sCh[i])}</span>` : ''}</span></div>` : ''))
    .join('');
  $$('.vrow', box).forEach((row) => {
    row.onclick = (e) => {
      const v = +row.dataset.v;
      if (e.shiftKey && BV.anchor) {
        BV.sel = new Set();
        for (let x = Math.min(BV.anchor, v); x <= Math.max(BV.anchor, v); x++) BV.sel.add(x);
        BV.cursor = v;
        markBible();
        return cueVerse();
      }
      if (e.metaKey || e.ctrlKey) {
        BV.sel.has(v) ? BV.sel.delete(v) : BV.sel.add(v);
        BV.anchor = v;
        BV.cursor = v;
        markBible();
        return cueVerse();
      }
      BV.anchor = v;
      BV.cursor = v;
      BV.sel = new Set([v]);
      markBible();
      cueVerse(); // a click previews; a double-click or Enter shows it
    };
    row.ondblclick = (e) => {
      if (e.shiftKey || e.metaKey || e.ctrlKey) return;
      projectVerse(+row.dataset.v);
    };
    row.oncontextmenu = (e) => {
      e.preventDefault();
      const v = +row.dataset.v;
      if (!BV.sel.has(v)) {
        BV.sel = new Set([v]);
        BV.cursor = v;
        BV.anchor = v;
        markBible();
      }
      ctxMenu(
        [
          { title: bibleSelRef() },
          { label: 'Present', icon: 'cast', onClick: () => projectVerse(Math.min(...BV.sel)) },
          { label: 'Add to playlist', icon: 'plus', onClick: addBibleSelection },
          { label: 'Copy text', icon: 'copy', onClick: () => copyVerses() },
        ],
        { x: e.clientX, y: e.clientY }
      );
    };
    libDrag(row, { type: 'bible', ref: `${Books.bookName(BV.book)} ${BV.chapter}:${row.dataset.v}` });
    row.ondragstart = (e) => {
      dragFrom = null;
      const ref = BV.sel.has(+row.dataset.v) ? bibleSelRef() : `${Books.bookName(BV.book)} ${BV.chapter}:${row.dataset.v}`;
      e.dataTransfer.setData('text/x-lib', JSON.stringify({ type: 'bible', ref }));
    };
  });
  markBible();
}
function markBible() {
  if (S.mode !== 'bible' && !$('#bVerses .vrow')) return;
  const ls = liveBibleSlide();
  const liveHere = ls && ls.book === BV.book && ls.chapter === BV.chapter;
  $$('#bVerses .vrow').forEach((row) => {
    const v = +row.dataset.v;
    row.classList.toggle('live', !!(liveHere && ls.verses.includes(v)));
    row.classList.toggle('cursor', v === BV.cursor && !(liveHere && ls.verses.includes(v)));
    row.classList.toggle('sel', BV.sel.has(v) && BV.sel.size > 1);
  });
  $(`#bVerses .vrow[data-v="${BV.cursor}"]`)?.scrollIntoView({ block: 'nearest' });
}
/** Keep the Bible tab on the verse being projected. */
function followBible() {
  const s = liveBibleSlide();
  if (!s) return;
  self.recordBibleHistory?.(s, S.live.item.translation || S.trans); // Bible tab → History
  const moved = s.book !== BV.book || s.chapter !== BV.chapter;
  BV.book = s.book;
  BV.chapter = s.chapter;
  BV.cursor = s.verses[0];
  BV.sel = new Set(s.verses);
  BV.anchor = s.verses[0];
  if (moved) {
    closeBibleSearch(false);
    saveBibleView();
    if (bibleNow()) {
      renderBooks();
      renderChapters();
      renderVerses();
    }
  } else markBible();
}
async function projectVerse(v) {
  if (!bibleNow()) return toast('Download a Bible version first', true);
  const L = S.live;
  const ls = liveBibleSlide();
  if (ls && ls.book === BV.book && ls.chapter === BV.chapter && (L.item.translation || S.trans) === S.trans) {
    const i = L.slides.findIndex((s) => s.verses.includes(v));
    if (i >= 0) return goLive(L.item, i, L.slides);
  }
  // A playlist passage in the same chapter keeps its place in the playlist.
  const pi = S.bibleItem;
  const pr = pi && activeService().items.includes(pi) ? parseRef(pi.ref) : null;
  if (pr && pr.book === BV.book && pr.chapter === BV.chapter) {
    const slides = await buildSlides(pi);
    return goLive(pi, Math.max(0, slides.findIndex((s) => s.verses.includes(v))), slides);
  }
  await goLive({ type: 'bible', ref: `${Books.bookName(BV.book)} ${BV.chapter}:${v}` });
}
function bibleSelRef() {
  const vs = [...(BV.sel.size ? BV.sel : [BV.cursor])].sort((a, b) => a - b);
  const parts = [];
  let a = vs[0];
  let p = vs[0];
  for (const v of vs.slice(1)) {
    if (v === p + 1) {
      p = v;
      continue;
    }
    parts.push(a === p ? `${a}` : `${a}-${p}`);
    a = p = v;
  }
  parts.push(a === p ? `${a}` : `${a}-${p}`);
  return `${bookName(BV.book)} ${BV.chapter}:${parts.join(',')}`;
}
function addBibleSelection() {
  if (!bibleNow()) return;
  const ref = bibleSelRef().replace(/^.+?(?= \d+:)/, Books.bookName(BV.book));
  S.bibleItem = addToService({ type: 'bible', ref });
  renderService();
}
function copyVerses() {
  const book = bibleNow()?.books.find((b) => b.nr === BV.book);
  const ch = book?.chapters[BV.chapter - 1] || [];
  const vs = [...BV.sel].sort((a, b) => a - b);
  navigator.clipboard.writeText(vs.map((v) => `${v} ${ch[v - 1] || ''}`).join(' ') + `\n${bibleSelRef()} (${S.trans.toUpperCase()})`);
  toast('Copied');
}
// the reference box opens the Go to a verse pop-up
$('#bRef').onmousedown = (e) => {
  e.preventDefault();
  openVersePop();
};
$('#bRef').onfocus = () => {
  $('#bRef').blur();
  openVersePop();
};
$('#bAdd').onclick = addBibleSelection;
$('#bPer').onchange = (e) => setSetting({ versesPerSlide: +e.target.value });
$('#bSecond').onchange = (e) => setSecondary(e.target.value || null);

// Ctrl+Shift+F: find words in this book (or the whole Bible)
function openBibleSearch() {
  setMode('bible');
  if (!bibleNow()) return;
  BV.searching = true;
  $('#bSearch').classList.remove('hidden');
  $('#bSearchIn').placeholder = `Find words in ${bookName(BV.book)}`;
  $('#bSearchIn').focus();
  $('#bSearchIn').select();
  runBibleSearch();
}
function closeBibleSearch(render = true) {
  if (!BV.searching) return;
  BV.searching = false;
  $('#bSearch').classList.add('hidden');
  if (render) renderVerses();
}
function runBibleSearch() {
  const bible = bibleNow();
  const q = $('#bSearchIn').value.trim().toLowerCase();
  const box = $('#bVerses');
  const all = $('#bSearchAll').checked;
  $('#bVerseTitle').textContent = `Search · ${all ? 'whole Bible' : bookName(BV.book)}`;
  if (q.length < 2) {
    box.innerHTML = `<div class="sres-head">Type at least two letters.</div>`;
    return;
  }
  const out = searchVerses(q, { book: all ? null : BV.book, limit: 300 }).map((r) => ({ b: bible.books.find((x) => x.nr === r.b), c: r.c, v: r.v, t: r.raw }));
  const hi = (t) => markWords(t, queryWords(q));
  box.innerHTML = `<div class="sres-head">${out.length >= 300 ? 'First 300 matches' : out.length === 1 ? '1 match' : out.length + ' matches'}</div>` + out.map((r, i) => `<div class="sres" data-i="${i}"><b>${esc(r.b.name)} ${r.c}:${r.v}</b>${hi(r.t)}</div>`).join('');
  $$('.sres', box).forEach((row) => {
    const r = out[+row.dataset.i];
    const go = () => {
      BV.book = r.b.nr;
      BV.chapter = r.c;
      BV.cursor = r.v;
      BV.sel = new Set([r.v]);
      BV.anchor = r.v;
      closeBibleSearch(false);
      saveBibleView();
      renderBooks();
      renderChapters();
      renderVerses();
      cueVerse();
    };
    row.onclick = go;
    row.ondblclick = () => {
      go();
      projectVerse(r.v);
    };
  });
}
{
  let t;
  $('#bSearchIn').oninput = () => {
    clearTimeout(t);
    t = setTimeout(runBibleSearch, 200);
  };
  $('#bSearchIn').onkeydown = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      closeBibleSearch();
      e.target.blur();
    } else if (e.key === 'Enter') $('#bVerses .sres')?.click();
  };
  $('#bSearchAll').onchange = runBibleSearch;
  $('#bSearchClose').onclick = () => closeBibleSearch();
  $('#bSearchBtn').onclick = openBibleSearch;
}

async function quickDownload(abbr, button) {
  if (button) {
    button.disabled = true;
    button.textContent = 'Downloading…';
  }
  try {
    await api.bible.download(abbr);
    await reloadInstalled();
    if (!S.trans || S.installed.length === 1) await setTranslation(abbr);
    toast(abbr.toUpperCase() + ' installed');
  } catch (e) {
    toast(cleanErr(e), true, 5000);
  }
  renderBible();
}
async function reloadInstalled() {
  S.installed = await api.bible.installed();
  if (S.trans && !S.installed.find((b) => b.abbr === S.trans)) S.trans = null;
  if (!S.trans && S.installed.length) S.trans = S.installed[0].abbr;
  if (S.trans) await getBible(S.trans);
  if (S.settings.secondaryTranslation && !S.installed.find((b) => b.abbr === S.settings.secondaryTranslation)) S.settings.secondaryTranslation = null;
  if (S.settings.secondaryTranslation) await getBible(S.settings.secondaryTranslation);
  renderBible();
  renderInstalled();
}

// ---------------------------------------------------------------- themes strip & editor
const SAMPLE_LYRIC = { kind: 'text', style: 'lyrics', text: 'Amazing grace, how sweet the sound\nThat saved a wretch like me' };
function sampleBible() {
  const b = bibleNow();
  const john = b?.books.find((x) => x.nr === 43);
  const text = john?.chapters[2]?.[15] || 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.';
  return { kind: 'text', style: 'bible', text, footer: `${john?.name || 'John'} 3:16 (${(b?.abbr || 'kjv').toUpperCase()})`, dir: b?.direction };
}
function renderThemeStrip(kind) {
  const box = $(kind === 'bible' ? '#bibleThemes' : '#songThemes');
  const target = kind === 'song' && canHaveBg(S.view.songs?.item) ? S.view.songs.item : null;
  const curId = kind === 'bible' ? defaultTheme('bible').id : target ? themeFor(target).id : defaultTheme('song').id;
  const defId = defaultTheme(kind).id;
  box.innerHTML = `<div class="ts-label"><b>Themes</b><span>${kind === 'bible' ? 'Click: use for scripture' : target ? 'Click: use for this song' : 'Click: default for songs'}<br>Double-click: edit</span></div>`;
  const content = kind === 'bible' ? sampleBible() : SAMPLE_LYRIC;
  S.lib.themes.forEach((t) => {
    const b = document.createElement('button');
    b.className = 'theme-tile' + (t.id === curId ? ' sel' : '');
    b.title = `${t.name} — double-click to edit, right-click for more`;
    b.innerHTML = `<div class="host"></div><div class="nm"><span>${esc(t.name)}</span>${t.id === defId ? '<span class="def">default</span>' : ''}</div>`;
    b.onclick = () => applyTheme(kind, t);
    b.ondblclick = () => openThemeEditor(t);
    b.oncontextmenu = (e) => {
      e.preventDefault();
      themeMenu(t, { x: e.clientX, y: e.clientY });
    };
    box.appendChild(b);
    Render.renderStatic($('.host', b), { content, background: bgObj(t.bg), style: t.style }, S.settings);
  });
  const add = document.createElement('button');
  add.className = 'theme-tile new';
  add.innerHTML = `${icon('plus')}<span>New theme</span>`;
  add.onclick = () => newTheme(kind);
  box.appendChild(add);
}
function renderThemeStrips() {
  renderThemeStrip('song');
  renderThemeStrip('bible');
}
async function applyTheme(kind, t) {
  if (kind === 'bible') {
    setSetting({ themeBible: t.id });
    renderThemeStrip('bible');
    return toast(`Scripture theme: ${t.name}`);
  }
  const target = canHaveBg(S.view.songs?.item) ? S.view.songs.item : null;
  if (!target) {
    setSetting({ themeSong: t.id });
    renderThemeStrip('song');
    return toast(`Default song theme: ${t.name}`);
  }
  await setItemTheme(target, t.id === defaultTheme('song').id ? '' : t.id);
  toast(`“${itemTitle(target)}” uses ${t.name}`);
}
function themeMenu(t, at) {
  ctxMenu(
    [
      { title: t.name },
      { label: 'Edit…', icon: 'edit', onClick: () => openThemeEditor(t) },
      { label: 'Duplicate', icon: 'copy', onClick: () => duplicateTheme(t) },
      { label: 'Rename…', icon: 'type', onClick: () => prompt2('Rename theme', t.name, (n) => ((t.name = n), themeChanged(t, true))) },
      '-',
      { label: 'Default for songs', icon: 'music', tick: defaultTheme('song').id === t.id, onClick: () => setSetting({ themeSong: t.id }) },
      { label: 'Default for scripture', icon: 'book', tick: defaultTheme('bible').id === t.id, onClick: () => setSetting({ themeBible: t.id }) },
      '-',
      { label: 'Delete theme', icon: 'trash', danger: true, disabled: S.lib.themes.length < 2, onClick: () => deleteTheme(t) },
    ],
    at
  );
}
function duplicateTheme(t, open = true) {
  const copy = { ...JSON.parse(JSON.stringify(t)), id: uid(), name: t.name + ' copy' };
  S.lib.themes.push(copy);
  saveLib();
  renderThemeStrips();
  if (open) openThemeEditor(copy);
  return copy;
}
function newTheme(kind) {
  const t = duplicateTheme(defaultTheme(kind), false);
  t.name = 'New theme';
  openThemeEditor(t);
}
async function deleteTheme(t) {
  if (S.lib.themes.length < 2) return;
  if (!(await confirmDialog({ title: `Delete the theme “${t.name}”?`, message: 'Songs using it go back to the default theme.', ok: 'Delete', danger: true }))) return;
  S.lib.themes = S.lib.themes.filter((x) => x !== t);
  S.lib.songs.forEach((s) => s.themeId === t.id && (s.themeId = ''));
  S.lib.services.forEach((sv) => sv.items.forEach((it) => it.themeId === t.id && (it.themeId = '')));
  const patch = {};
  if (S.settings.themeSong === t.id) patch.themeSong = S.lib.themes[0].id;
  if (S.settings.themeBible === t.id) patch.themeBible = S.lib.themes[0].id;
  saveLib();
  if (Object.keys(patch).length) setSetting(patch);
  else await refreshAfterSettings();
}
let themeTimer;
/** A theme changed: save it, and the slides, strips and projection follow shortly after. */
function themeChanged(t, now = false) {
  saveLib();
  clearTimeout(themeTimer);
  themeTimer = setTimeout(refreshAfterSettings, now ? 0 : 160);
}
const PLACEMENTS = {
  full: { label: 'Full screen', s: { valign: 'middle', padTop: 110, padBottom: 110, padLeft: 120, padRight: 120 } },
  lower: { label: 'Lower third', s: { valign: 'bottom', padTop: 620, padBottom: 60, padLeft: 160, padRight: 160 } },
  top: { label: 'Top', s: { valign: 'top', padTop: 70, padBottom: 560, padLeft: 160, padRight: 160 } },
  left: { label: 'Left side', s: { valign: 'middle', align: 'left', padTop: 140, padBottom: 140, padLeft: 120, padRight: 900 } },
};
function openThemeEditor(t = null) {
  t = t || (S.mode === 'bible' ? defaultTheme('bible') : canHaveBg(S.view.songs?.item) && S.mode === 'songs' ? themeFor(S.view.songs.item) : defaultTheme('song'));
  const original = JSON.parse(JSON.stringify(t));
  const st = t.style;
  const body = document.createElement('div');
  body.className = 'theme-ed';
  const sl = (id, label, min, max, stepv, val, fmt) =>
    `<div class="slider-row"><span>${label}</span><input type="range" id="${id}" min="${min}" max="${max}" step="${stepv}" value="${val}"><span class="v" id="${id}V">${fmt(val)}</span></div>`;
  const font = fontOf(st.fontFamily) || FONTS[0];
  body.innerHTML = `<div class="controls">
      <div class="ctl-row"><span>Theme</span><div><select id="teWhich">${S.lib.themes.map((x) => `<option value="${x.id}" ${x.id === t.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div></div>
      <div class="ctl-row"><span>Name</span><div><input id="teName" value="${esc(t.name)}" style="flex:1"></div></div>
      <fieldset><legend>Background</legend>
        <div class="ctl-row"><span>Picture</span><div>${bgBtnHtml('teBg')}</div></div>
        ${sl('teDim', 'Darken', 0, 85, 1, Math.round((st.dim ?? 0.35) * 100), (v) => v + '%')}
      </fieldset>
      <fieldset><legend>Text</legend>
        <div class="ctl-row"><span>Font</span><div><select id="teFont">${FONTS.map((f) => `<option ${f.name === font.name ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select><select id="teWeight"></select></div></div>
        ${sl('teSize', 'Largest size', 30, 200, 1, st.fontSize, (v) => v + ' px')}
        ${sl('teLine', 'Line spacing', 90, 180, 1, Math.round((st.lineHeight || 1.2) * 100), (v) => (v / 100).toFixed(2))}
        <div class="ctl-row"><span>Colour</span><div><input type="color" id="teColor" value="${esc(st.color)}"><label class="chk"><input type="checkbox" id="teItalic" ${st.italic ? 'checked' : ''}>Italic</label><label class="chk"><input type="checkbox" id="teCaps" ${st.uppercase ? 'checked' : ''}>ALL CAPS</label></div></div>
      </fieldset>
      <fieldset><legend>Position</legend>
        <div class="presets">${Object.entries(PLACEMENTS).map(([k, p]) => `<button class="mini" data-place="${k}">${p.label}</button>`).join('')}</div>
        <div class="ctl-row"><span>Vertical</span><div><div class="seg" id="teV"><button data-v="top">Top</button><button data-v="middle">Middle</button><button data-v="bottom">Bottom</button></div></div></div>
        <div class="ctl-row"><span>Horizontal</span><div><div class="seg" id="teH"><button data-v="left">Left</button><button data-v="center">Centre</button><button data-v="right">Right</button></div></div></div>
        ${sl('tePT', 'Top margin', 0, 900, 5, st.padTop, (v) => v + ' px')}
        ${sl('tePB', 'Bottom margin', 0, 900, 5, st.padBottom, (v) => v + ' px')}
        ${sl('tePL', 'Left margin', 0, 1300, 5, st.padLeft, (v) => v + ' px')}
        ${sl('tePR', 'Right margin', 0, 1300, 5, st.padRight, (v) => v + ' px')}
      </fieldset>
      <fieldset><legend>Readability</legend>
        <div class="ctl-row"><span>Shadow</span><div><label class="chk"><input type="checkbox" id="teShadow" ${st.shadow ? 'checked' : ''}>Soft shadow behind the words</label></div></div>
        ${sl('teOutline', 'Outline', 0, 8, 1, st.outline || 0, (v) => (v ? v + ' px' : 'none'))}
        ${sl('teBox', 'Box behind', 0, 90, 1, Math.round((st.box || 0) * 100), (v) => (v ? v + '%' : 'none'))}
      </fieldset>
      <fieldset><legend>Scripture</legend>
        <div class="ctl-row"><span>Reference</span><div><div class="seg" id="teRef"><button data-v="below">Below</button><button data-v="above">Above</button><button data-v="none">Hidden</button></div></div></div>
        ${sl('teRefSize', 'Reference size', 18, 72, 1, st.refSize || 36, (v) => v + ' px')}
        <div class="ctl-row"><span>Accent</span><div><input type="color" id="teAccent" value="${esc(st.accent || '#f5c26b')}"><label class="chk"><input type="checkbox" id="teNums" ${st.verseNumbers !== false ? 'checked' : ''}>Verse numbers</label></div></div>
      </fieldset>
    </div>
    <div class="previews">
      <div class="pv" id="tePvSong"></div><div class="pv-cap">Song</div>
      <div class="pv" id="tePvBible"></div><div class="pv-cap">Scripture</div>
    </div>`;
  const { close } = modal({
    title: 'Edit theme',
    body,
    size: 'xwide',
    flush: true,
    footer: [
      btn('Revert changes', '', () => {
        Object.assign(t, JSON.parse(JSON.stringify(original)));
        close();
        themeChanged(t, true);
        openThemeEditor(t);
      }),
      spacer(),
      btn('Done', 'primary', () => close()),
    ],
    onClose: () => themeChanged(t, true),
  });
  const preview = () => {
    Render.renderStatic($('#tePvSong', body), { content: SAMPLE_LYRIC, background: bgObj(t.bg), style: t.style }, S.settings);
    Render.renderStatic($('#tePvBible', body), { content: sampleBible(), background: bgObj(t.bg), style: t.style }, S.settings);
  };
  const set = (patch) => {
    Object.assign(t.style, patch);
    preview();
    themeChanged(t);
  };
  const bind = (id, key, conv = (v) => v) => {
    const i = $('#' + id, body);
    const out = $('#' + id + 'V', body);
    const fmtFn = out ? out.textContent : null;
    i.oninput = () => {
      const v = +i.value;
      if (out) out.textContent = { teDim: v + '%', teSize: v + ' px', teLine: (v / 100).toFixed(2), teOutline: v ? v + ' px' : 'none', teBox: v ? v + '%' : 'none', teRefSize: v + ' px' }[id] || v + ' px';
      set({ [key]: conv(v) });
    };
    return fmtFn;
  };
  bind('teDim', 'dim', (v) => v / 100);
  bind('teSize', 'fontSize');
  bind('teLine', 'lineHeight', (v) => v / 100);
  bind('tePT', 'padTop');
  bind('tePB', 'padBottom');
  bind('tePL', 'padLeft');
  bind('tePR', 'padRight');
  bind('teOutline', 'outline');
  bind('teBox', 'box', (v) => v / 100);
  bind('teRefSize', 'refSize');
  const weights = () => {
    const f = fontOf(t.style.fontFamily) || FONTS[0];
    const w = nearestWeight(f, +t.style.fontWeight || 700);
    $('#teWeight', body).innerHTML = f.w.map((x) => `<option value="${x}" ${x === w ? 'selected' : ''}>${WEIGHT_NAMES[x]}</option>`).join('');
    return w;
  };
  weights();
  $('#teFont', body).onchange = (e) => {
    const f = FONTS.find((x) => x.name === e.target.value);
    set({ fontFamily: f.css, fontWeight: nearestWeight(f, +t.style.fontWeight || 700) });
    weights();
  };
  $('#teWeight', body).onchange = (e) => set({ fontWeight: +e.target.value });
  $('#teColor', body).oninput = (e) => set({ color: e.target.value });
  $('#teAccent', body).oninput = (e) => set({ accent: e.target.value });
  $('#teItalic', body).onchange = (e) => set({ italic: e.target.checked });
  $('#teCaps', body).onchange = (e) => set({ uppercase: e.target.checked });
  $('#teShadow', body).onchange = (e) => set({ shadow: e.target.checked });
  $('#teNums', body).onchange = (e) => set({ verseNumbers: e.target.checked });
  const seg = (id, key) => {
    const box = $('#' + id, body);
    const mark = () => $$('button', box).forEach((b) => b.classList.toggle('active', b.dataset.v === String(t.style[key])));
    $$('button', box).forEach((b) => (b.onclick = () => (set({ [key]: b.dataset.v }), mark())));
    mark();
    return mark;
  };
  const marks = [seg('teV', 'valign'), seg('teH', 'align'), seg('teRef', 'refPosition')];
  $$('[data-place]', body).forEach(
    (b) =>
      (b.onclick = () => {
        const p = PLACEMENTS[b.dataset.place].s;
        set(p);
        marks.forEach((m) => m());
        for (const [id, key] of [['tePT', 'padTop'], ['tePB', 'padBottom'], ['tePL', 'padLeft'], ['tePR', 'padRight']]) {
          $('#' + id, body).value = t.style[key];
          $('#' + id + 'V', body).textContent = t.style[key] + ' px';
        }
      })
  );
  $('#teName', body).oninput = (e) => {
    t.name = e.target.value.trim() || 'Theme';
    themeChanged(t);
  };
  $('#teWhich', body).onchange = (e) => {
    close();
    openThemeEditor(themeById(e.target.value));
  };
  const paintBg = () => {
    const b = $('#teBg', body);
    paintMini($('.bg-mini', b), normBgRef(t.bg) || 'none');
    $('.bg-lbl', b).textContent = bgName(normBgRef(t.bg) || 'none');
  };
  $('#teBg', body).onclick = (e) =>
    openBgPicker({
      anchor: e.currentTarget,
      title: `Background for the theme “${t.name}”`,
      value: normBgRef(t.bg) || 'none',
      onPick: (ref) => {
        t.bg = ref;
        paintBg();
        preview();
        themeChanged(t);
      },
    });
  paintBg();
  requestAnimationFrame(preview);
}
$('#btnThemes').onclick = () => openThemeEditor();

// ---------------------------------------------------------------- projection pane
// The projection preview. Moving backgrounds hold still here unless Settings → General asks for motion:
// the projector shows the movement, and the console is not drawing it a second time.
const liveStage = new Render.LiveStage($('#livePreview'), { audio: false, still: true });
// the name caption, as the projector shows it (Settings > Names > Show names on)
const livePvNames = new StreamView(Object.assign(document.createElement('div'), { className: 'pv-names' }));
$('#livePreview').appendChild(livePvNames.host);
function updateLivePvNames() {
  const cfg = streamCfg();
  livePvNames.updateStrap(cfg.strapOn !== 'stream' ? S.strap : null, cfg, 'off', 400, lastState?.style?.accent);
  livePvNames.host.classList.toggle('off', !!S.black);
}
function renderLiveInfo() {
  const l = S.live;
  const lab = $('#liveLabel');
  lab.classList.toggle('on', !!l);
  const ls = l?.slides[l.index];
  lab.textContent = !l ? (S.wall ? 'Wallpaper' : 'Nothing projected') : ls?.book ? `${bookName(ls.book)} ${ls.label}` : `${itemTitle(l.item)} · ${ls?.label || l.index + 1}`;
  $('#livePreview').classList.toggle('on', !!l);
  let next = '—';
  if (l) {
    if (l.index + 1 < l.slides.length) next = (l.slides[l.index + 1].book ? bookName(l.slides[l.index + 1].book) + ' ' : '') + (l.slides[l.index + 1].label || 'Slide ' + (l.index + 2));
    else if (l.item.type === 'bible') next = 'Next chapter';
    else {
      const svc = activeService();
      const ni = svc.items[svc.items.indexOf(l.item) + 1];
      next = ni ? itemTitle(ni) + ' (next item)' : 'End of the playlist';
    }
  }
  $('#nextLabel').textContent = next;
  const bgItem = l?.item || null;
  $('#liveBgName').textContent = bgItem && !canHaveBg(bgItem) ? 'Full-screen media' : bgName(bgItem ? resolveBg(bgItem).ref : normBgRef(defaultTheme('song').bg) || 'none');
  $('#liveBgChange').disabled = !!bgItem && !canHaveBg(bgItem);
  const isVideo = l && l.slides[l.index]?.content.kind === 'video';
  $('#videoCtrls').classList.toggle('hidden', !isVideo);
  if (isVideo) {
    const on = !!l.slides[l.index].content.loop;
    $('#vidLoop').classList.toggle('on', on);
    $('#vidLoop').title = on ? 'Looping — click to play it once' : 'Loop this video';
  }
  renderStreamRow();
}
// ---------------------------------------------------------------- live stream (vMix / OBS)
const streamPv = new StreamView($('#streamPreview'), { still: true });
/** The stream preview is only drawn while its tab is open, so no hidden copy plays videos or moving backgrounds. */
function updateStreamPv() {
  updateLivePvNames();
  if (S.pv !== 'stream' || !lastState) return;
  streamPv.setStill(!S.settings.previewMotion);
  streamPv.update({ state: lastState, settings: S.settings, strap: streamCfg().strapOn !== 'projector' ? S.strap : null });
}
const STREAM_WHAT = { lower: 'lower third', small: 'small box', side: 'side by side', pip: 'corner', full: 'full screen', off: 'nothing' };
// How each kind of thing shows on the stream, changed right from the Stream row (the same as Settings → Live stream)
const STREAM_TEXT = [['lower', 'Lower third'], ['small', 'Small box'], ['side', 'Side by side'], ['full', 'Full screen'], ['off', 'Hide']];
const STREAM_PICS = [['pip', 'Corner'], ['side', 'Side by side'], ['full', 'Full screen'], ['off', 'Hide']];
const STREAM_KINDS = [['scripture', 'Scripture', STREAM_TEXT], ['lyrics', 'Lyrics', STREAM_TEXT], ['media', 'Photos & videos', STREAM_PICS], ['slides', 'Slides', STREAM_PICS]];
const STREAM_SAY = Object.fromEntries([...STREAM_TEXT, ...STREAM_PICS].map(([v, l]) => [v, l.toLowerCase()]));
function renderStreamRow() {
  const on = !!S.settings.stream?.enabled;
  $('#streamRow').classList.toggle('hidden', !on);
  $('#streamLayoutRow').classList.toggle('hidden', !on);
  $$('#streamMode button').forEach((b) => b.classList.toggle('active', b.dataset.m === S.streamMode));
  const b = $('#streamWhat');
  const what = lastState ? STREAM_WHAT[StreamView.decide(lastState, { ...StreamView.DEFAULTS, ...S.settings.stream })] : '';
  const kind = lastState?.content ? STREAM_KINDS.find((k) => k[0] === StreamLayout.kindOf(lastState.content)) : null;
  const label = !what ? 'Choose' : what === 'nothing' ? 'Nothing on the stream' : what[0].toUpperCase() + what.slice(1);
  b.innerHTML = `<span>${esc(label)}${kind && what && what !== 'nothing' ? `<em> for ${esc(kind[1].toLowerCase())}</em>` : ''}</span>${icon('chevron')}`;
  b.title = (what ? 'The stream is showing: ' + what + '. ' : '') + 'Click to change how scripture, lyrics, photos and slides show on the stream';
}
function openStreamLayoutPop(anchor) {
  const el = document.createElement('div');
  el.className = 'popover stream-pop';
  const draw = () => {
    const cfg = streamCfg();
    const now = lastState?.content ? StreamLayout.kindOf(lastState.content) : null;
    const cur = (k) => (k === 'scripture' || k === 'lyrics' ? (cfg[k] === 'pip' ? 'lower' : cfg[k]) : cfg[k] === 'lower' || cfg[k] === 'small' ? 'pip' : cfg[k]);
    el.innerHTML = `<div class="pop-head"><div><div class="pop-title">How the stream shows things</div><div class="pop-sub">Changes reach the stream straight away</div></div><button class="mini" id="slMore">${icon('sliders')}More settings</button></div>
      ${S.streamMode !== 'auto' ? `<div class="sl-note">The stream is on <b>${S.streamMode === 'full' ? 'Full' : 'Hide'}</b> for now, so these apply when it goes back to Auto. <button class="link" id="slAuto">Back to Auto</button></div>` : ''}
      ${STREAM_KINDS.map(
        ([k, label, opts]) =>
          `<div class="sl-row${k === now ? ' now' : ''}" data-row="${k}"><span class="k">${esc(label)}${k === now ? '<span class="tag">On now</span>' : ''}</span><div class="seg small" data-k="${k}">${opts.map(([v, l]) => `<button data-v="${v}"${cur(k) === v ? ' class="active"' : ''}>${l}</button>`).join('')}</div></div>`
      ).join('')}
      <div class="sl-row side"><span class="k">Side by side</span><div class="seg small" data-k="side">${[['left', 'Words on the left'], ['right', 'Words on the right']].map(([v, l]) => `<button data-v="${v}"${cfg.side === v ? ' class="active"' : ''}>${l}</button>`).join('')}</div></div>`;
    $$('.seg[data-k] button', el).forEach(
      (b) =>
        (b.onclick = () => {
          const k = b.parentElement.dataset.k;
          setSetting({ stream: { ...streamCfg(), [k]: b.dataset.v } });
          const kind = STREAM_KINDS.find((x) => x[0] === k);
          toast(kind ? `${kind[1]} on the stream: ${STREAM_SAY[b.dataset.v]}` : `Side by side: words on the ${b.dataset.v}`);
          draw();
          renderStreamRow();
        })
    );
    $('#slMore', el).onclick = () => (closePop(), openSettings('stream'));
    if ($('#slAuto', el)) $('#slAuto', el).onclick = () => (setStreamMode('auto'), draw());
  };
  draw();
  el.style.width = '580px';
  openPop(el, { rect: anchor.getBoundingClientRect() });
}
$('#streamWhat').onclick = (e) => openStreamLayoutPop(e.currentTarget);
function setStreamMode(m) {
  S.streamMode = m;
  pushLive();
  renderStreamRow();
  toast(m === 'auto' ? 'Stream: automatic' : m === 'full' ? 'Stream: full screen' : 'Stream: hidden');
}
$$('#streamMode button').forEach((b) => (b.onclick = () => setStreamMode(b.dataset.m)));
$('#btnNames').onclick = (e) => openNamesPop(e.currentTarget);
function setPreviewTab(which) {
  S.pv = which;
  $$('.pv-tabs button').forEach((b) => b.classList.toggle('active', b.dataset.pv === which));
  $('#livePreview').classList.toggle('hidden', which !== 'proj');
  $('#streamPreview').classList.toggle('hidden', which !== 'stream');
  if (which === 'stream') updateStreamPv();
  else streamPv.update({ state: null, settings: S.settings }); // let go of its videos while hidden
}
$$('.pv-tabs button').forEach((b) => (b.onclick = () => setPreviewTab(b.dataset.pv)));
function renderStreamBtn() {
  // The same little server also carries the phone remote: the button is about the stream only.
  const st = S.settings.stream?.enabled ? S.stream || {} : { ...(S.stream || {}), running: false, clients: 0 };
  const b = $('#btnStream');
  b.classList.toggle('on', !!st.running && st.clients > 0);
  b.classList.toggle('wait', !!st.running && !st.clients);
  b.classList.toggle('err', !!st.error);
  $('.lbl', b).textContent = st.error ? 'Stream: error' : !st.running ? 'Stream off' : st.clients ? 'Stream connected' : 'Stream waiting';
  b.title = st.error || (!st.running ? 'Live stream overlay for vMix / OBS — click to set up' : st.clients ? `vMix is connected (${st.clients})` : `Waiting for vMix to open http://${st.host}:${st.port}/overlay`);
  renderStreamStatus();
}
api.stream.onStatus((st) => {
  S.stream = st;
  renderStreamBtn();
  watchStreamAddress(st);
  if ($('#rState')) settingsRefresh?.();
});
$('#btnStream').onclick = () => openSettings('stream');
/** The number address vMix uses changed (the router gave this computer a new one): say so, once. */
function watchStreamAddress(st) {
  if (!st?.running || !S.settings.stream?.enabled || !st.hosts?.length) return;
  const was = S.settings.streamHost;
  if (was === st.hosts[0]) return;
  S.settings.streamHost = st.hosts[0];
  saveSettings();
  if (was && !st.hosts.includes(was) && !st.clients)
    toast(`This computer's network address changed to ${st.hosts[0]}. Update the overlay address in vMix, or use the address by name in Settings → Live stream: it never changes.`, true, 12000);
}
$('#liveBgChange').onclick = (e) => {
  const item = S.live?.item;
  if (item && canHaveBg(item)) return openItemBgPicker(item, e.currentTarget);
  const t = defaultTheme('song');
  openBgPicker({ anchor: e.currentTarget, title: `Background for the theme “${t.name}”`, value: normBgRef(t.bg) || 'none', onPick: (ref) => ((t.bg = ref), themeChanged(t)) });
};
const fmtT = (s) => (isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');
let seeking = false;
let lastDuration = 0;
let lastPaused = null;
api.video.onTime(({ t, d, paused }) => {
  lastDuration = d;
  $('#videoTime').textContent = `${fmtT(t)} / ${fmtT(d)}`;
  if (!seeking && d) $('#vidSeek').value = Math.round((t / d) * 1000);
  if (paused !== lastPaused) {
    lastPaused = paused;
    $('#vidToggle').innerHTML = icon(paused ? 'play' : 'pause');
  }
  if (liveStage.video && Math.abs(liveStage.video.currentTime - t) > 0.6) liveStage.video.currentTime = t;
  if (liveStage.video) paused ? liveStage.video.pause() : liveStage.video.play().catch(() => {});
});
$('#vidToggle').onclick = () => api.video.control({ action: 'toggle' });
$('#vidRestart').onclick = () => api.video.control({ action: 'restart' });
$('#vidLoop').onclick = toggleLiveLoop;
$('#vidSeek').oninput = () => (seeking = true);
$('#vidSeek').onchange = (e) => {
  seeking = false;
  api.video.control({ action: 'seek', t: (e.target.value / 1000) * lastDuration });
};
$('#btnWall').onclick = (e) => (e.shiftKey ? endPresentation(true) : toggleWall());
$('#btnClear').onclick = () => toggle('clearText');
$('#btnBlack').onclick = () => toggle('black');
$('#btnEnd').onclick = () => endPresentation(true);
async function toggleWall() {
  S.wall = !S.wall;
  await pushLive();
  updateToggles();
}

// ---------------------------------------------------------------- dialogs, popovers & menus
function btn(label, cls, fn, ic) {
  const b = document.createElement('button');
  b.className = 'btn ' + (cls || '');
  b.innerHTML = (ic ? icon(ic) : '') + `<span>${esc(label)}</span>`;
  b.onclick = fn;
  return b;
}
const spacer = () => Object.assign(document.createElement('div'), { className: 'spacer' });

let modalCloser = null;
function modal({ title, body, footer, size = '', flush = false, onClose }) {
  closeModal();
  const root = $('#modalRoot');
  root.innerHTML = `<div id="modalBack"><div class="modal ${size}"><header><h2>${esc(title)}</h2><button class="x" data-close title="Close (Esc)">${icon('x')}</button></header><div class="body${flush ? ' flush' : ''}"></div><footer></footer></div></div>`;
  const back = $('#modalBack', root);
  const m = $('.modal', root);
  if (typeof body === 'string') $('.body', m).innerHTML = body;
  else $('.body', m).appendChild(body);
  const foot = $('footer', m);
  if (footer && footer.length) {
    footer.forEach((f) => foot.appendChild(f));
    orderFooter(foot);
  } else foot.remove();
  const close = () => {
    if (!back.isConnected) return;
    closePop();
    back.remove();
    if (modalCloser === close) modalCloser = null;
    onClose && onClose();
  };
  modalCloser = close;
  $('[data-close]', m).onclick = close;
  back.onmousedown = (e) => {
    if (e.target === back) close(); // a block body: returning false here would cancel every press inside the dialog
  };
  hydrateIcons(m);
  return { m, close };
}
const modalOpen = () => !!$('#modalBack');
const closeModal = () => modalCloser && modalCloser();

/** Resolves true / false, or with `check` (a checkbox label) false / { checked }. enterOk: false makes Enter do
 *  nothing, for things that are hard to undo. */
function confirmDialog({ title, message, ok = 'OK', danger = false, check = '', enterOk = true }) {
  return new Promise((resolve) => {
    const back = document.createElement('div');
    back.className = 'confirm-back';
    back.innerHTML = `<div class="modal narrow"><header><h2>${esc(title)}</h2></header><div class="body"><p class="confirm-msg">${esc(message)}</p>${check ? `<label class="check-row confirm-check"><input type="checkbox" id="confirmCheck">${esc(check)}</label>` : ''}</div><footer></footer></div>`;
    const done = (v) => {
      const checked = !!$('#confirmCheck', back)?.checked;
      back.remove();
      document.removeEventListener('keydown', onKey, true);
      resolve(v && check ? { checked } : v);
    };
    const onKey = (e) => {
      e.stopImmediatePropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        done(false);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (enterOk) done(true);
      }
    };
    const okB = btn(ok, danger ? 'danger-solid' : 'primary', () => done(true));
    $('footer', back).append(btn('Cancel', '', () => done(false)), okB);
    orderFooter($('footer', back));
    back.onmousedown = (e) => {
      if (e.target === back) done(false);
    };
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(back);
    okB.focus();
  });
}
// window.prompt is not available in Electron, so use a small dialog.
function prompt2(title, value, cb, okLabel = 'Save') {
  const body = document.createElement('div');
  body.innerHTML = `<input id="pIn" style="width:100%" value="${esc(value)}">`;
  const ok = () => {
    const v = $('#pIn', body).value.trim();
    close();
    if (v) cb(v);
  };
  const { close } = modal({ title, body, size: 'narrow', footer: [btn('Cancel', '', () => close()), btn(okLabel, 'primary', ok)] });
  const inp = $('#pIn', body);
  inp.focus();
  inp.select();
  inp.onkeydown = (e) => {
    if (e.key === 'Enter') ok(); // a block body: returning false would swallow every other key
  };
}

let popCleanup = null;
const popOpen = () => !!$('#popRoot').firstChild;
function closePop() {
  const root = $('#popRoot');
  if (!root.firstChild) return;
  root.innerHTML = '';
  const fn = popCleanup;
  popCleanup = null;
  fn && fn();
}
function openPop(el, { rect, x, y, align = 'center', onClose } = {}) {
  closePop();
  const back = document.createElement('div');
  back.className = 'pop-back';
  back.onmousedown = (e) => {
    e.preventDefault();
    closePop();
  };
  back.oncontextmenu = (e) => {
    e.preventDefault();
    closePop();
  };
  $('#popRoot').append(back, el);
  popCleanup = onClose || null;
  placePop(el, { rect, x, y, align });
  return el;
}
function placePop(el, { rect, x, y, align }) {
  const pw = el.offsetWidth;
  const ph = el.offsetHeight;
  let left;
  let top;
  if (rect) {
    left = align === 'start' ? rect.left : rect.left + rect.width / 2 - pw / 2;
    top = rect.bottom + 4;
    if (top + ph > innerHeight - 8) top = rect.top - ph - 4 >= 8 ? rect.top - ph - 4 : Math.max(8, innerHeight - ph - 8);
  } else {
    left = x;
    top = y + ph > innerHeight - 8 ? Math.max(8, y - ph) : y;
  }
  el.style.left = Math.max(8, Math.min(left, innerWidth - pw - 8)) + 'px';
  el.style.top = top + 'px';
}
/** items: { label, icon, onClick, danger, disabled, tick } | { title } | '-' | falsy (skipped) */
function ctxMenu(items, at) {
  const list = items.filter(Boolean).filter((it, i, a) => it !== '-' || (i > 0 && a[i - 1] !== '-' && i < a.length - 1));
  const el = document.createElement('div');
  el.className = 'ctx';
  list.forEach((it) => {
    if (it === '-') return el.appendChild(document.createElement('hr'));
    if (it.title) {
      const t = document.createElement('div');
      t.className = 'ctx-title';
      t.textContent = it.title;
      return el.appendChild(t);
    }
    const b = document.createElement('button');
    if (it.danger) b.className = 'danger';
    b.disabled = !!it.disabled;
    b.innerHTML = icon(it.icon || 'dot') + `<span>${esc(it.label)}</span>` + (it.tick ? icon('check', 'tick') : '');
    b.onclick = () => {
      closePop();
      it.onClick && it.onClick();
    };
    el.appendChild(b);
  });
  if (at.anchor) openPop(el, { rect: at.anchor.getBoundingClientRect(), align: 'start' });
  else openPop(el, at);
}

// ---------------------------------------------------------------- background picker
/**
 * value: the current reference ('' = from the theme). inherit: { name } adds a "from the theme" choice.
 * Picking applies straight away; the picker stays open so other choices can be tried on screen.
 */
function openBgPicker({ anchor, title, sub, value, inherit, onPick }) {
  const pop = document.createElement('div');
  pop.className = 'popover bg-picker';
  const rect = anchor.getBoundingClientRect();
  let cur = normBgRef(value) || (inherit ? '' : 'none');
  let pickFolder = S.bgPickFolder || '';
  const B = Render.BUILTINS;
  const tile = (ref, name, motion) =>
    `<button class="bg-tile${cur === ref ? ' sel' : ''}" data-ref="${esc(ref)}" title="${esc(name)}"><div class="host"></div><span class="nm">${esc(name)}</span>${motion ? '<span class="mo">moving</span>' : ''}</button>`;
  const draw = () => {
    const motion = Object.keys(B).filter((k) => B[k].motion);
    const still = Object.keys(B).filter((k) => !B[k].motion);
    pop.innerHTML =
      `<div class="pop-head"><div><div class="pop-title">${esc(title)}</div>${sub ? `<div class="pop-sub">${esc(sub)}</div>` : ''}</div><button class="mini" data-close title="Close">${icon('x')}</button></div>` +
      `<div class="opt-row">${inherit ? `<button class="opt${cur === '' ? ' sel' : ''}" data-ref="">From the theme <em>· ${esc(inherit.name)}</em></button>` : ''}<button class="opt${cur === 'none' ? ' sel' : ''}" data-ref="none">No background <em>· plain colour</em></button></div>` +
      `<div class="bgp-title"><span>Moving</span></div><div class="bg-grid">${motion.map((k) => tile('builtin:' + k, B[k].name, true)).join('')}</div>` +
      `<div class="bgp-title"><span>Colours</span></div><div class="bg-grid">${still.map((k) => tile('builtin:' + k, B[k].name, false)).join('')}</div>` +
      `<div class="bgp-title"><span>Your photos & videos</span>${folders().length ? `<select class="bgp-folder" data-folder><option value="">All folders</option>${folders().map((f) => `<option value="${f.id}" ${pickFolder === f.id ? 'selected' : ''}>${esc(folderPath(f.id).map((x) => x.name).join(' / '))}</option>`).join('')}</select>` : ''}<button class="link" data-import>Import…</button></div>` +
      `<div class="bg-grid">${(folderById(pickFolder) ? mediaInScope(pickFolder, true) : S.lib.media).map((m) => tile('media:' + m.id, m.name, m.type === 'video')).join('') || '<div class="bgp-empty">Import a photo or video to use it here.</div>'}</div>`;
    $$('.bg-tile', pop).forEach((t) => {
      const host = $('.host', t);
      const bg = bgObj(t.dataset.ref);
      const paint = (animate) => Render.renderStatic(host, { background: bg }, S.settings, { noDim: true, animate });
      paint(false);
      t.onmouseenter = () => paint(true);
      t.onmouseleave = () => paint(false);
      t.onclick = () => pick(t.dataset.ref);
    });
    $$('.opt', pop).forEach((o) => (o.onclick = () => pick(o.dataset.ref)));
    $('[data-close]', pop).onclick = closePop;
    if ($('[data-folder]', pop))
      $('[data-folder]', pop).onchange = (e) => {
        pickFolder = S.bgPickFolder = e.target.value;
        draw();
      };
    $('[data-import]', pop).onclick = async () => {
      const items = await api.media.import();
      if (!items.length) return;
      addMedia(items, true);
      cur = 'media:' + items[0].id;
      draw();
      placePop(pop, { rect });
      onPick(cur);
    };
  };
  const pick = (ref) => {
    cur = ref;
    $$('[data-ref]', pop).forEach((x) => x.classList.toggle('sel', x.dataset.ref === cur));
    onPick(ref);
  };
  draw();
  openPop(pop, { rect });
}
function openItemBgPicker(item, anchor) {
  openBgPicker({
    anchor,
    title: `Background for ${whatIs(item)}`,
    sub: item.type === 'song' ? `Used wherever “${itemTitle(item)}” is shown` : itemTitle(item),
    value: ownBgRef(item),
    inherit: { name: bgName(normBgRef(themeFor(item).bg) || 'none') },
    onPick: (ref) => setItemBg(item, ref),
  });
}

// ---------------------------------------------------------------- media tab (with folders)
const folders = () => (S.lib.mediaFolders ||= []);
const folderById = (id) => folders().find((f) => f.id === id);
const subFolders = (parent) => folders().filter((f) => (f.parent || '') === (parent || '')).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
/** A folder and every folder inside it. */
function folderTreeIds(id) {
  const out = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of folders()) if (f.parent && out.has(f.parent) && !out.has(f.id)) out.add(f.id), (grew = true);
  }
  return out;
}
const folderPath = (id) => {
  const path = [];
  for (let f = folderById(id); f && path.length < 50; f = folderById(f.parent)) path.unshift(f);
  return path;
};
function mediaInScope(scope = S.folder, deep = false) {
  if (!scope) return S.lib.media;
  if (scope === '-') return S.lib.media.filter((m) => !m.folder || !folderById(m.folder));
  const ids = deep ? folderTreeIds(scope) : new Set([scope]);
  return S.lib.media.filter((m) => ids.has(m.folder));
}
function openFolder(id) {
  S.folder = id;
  S.mediaSel.clear();
  $('#mediaSearch').value = '';
  renderMedia();
}
function newFolder(parent = S.folder && S.folder !== '-' ? S.folder : '') {
  prompt2(
    parent ? `New folder in “${folderById(parent)?.name}”` : 'New folder',
    'New folder',
    (name) => {
      const f = { id: uid(), name, parent: parent || '' };
      folders().push(f);
      saveLib();
      openFolder(f.id);
    },
    'Create'
  );
}
function renameFolder(f) {
  prompt2('Rename folder', f.name, (name) => {
    f.name = name;
    saveLib();
    renderMedia();
  });
}
async function deleteFolder(f) {
  const n = mediaInScope(f.id, true).length;
  const parent = folderById(f.parent);
  const where = parent ? `“${parent.name}”` : 'All photos & videos (no folder)';
  const ok = await confirmDialog({ title: `Delete the folder “${f.name}”?`, message: n ? `Only the folder goes. The ${n === 1 ? 'photo or video' : n + ' photos and videos'} in it move to ${where}; nothing is deleted from the library.` : 'The folder is empty.', ok: 'Delete folder', danger: true });
  if (!ok) return;
  const ids = folderTreeIds(f.id);
  S.lib.media.forEach((m) => ids.has(m.folder) && (m.folder = f.parent || ''));
  S.lib.mediaFolders = folders().filter((x) => !ids.has(x.id));
  if (ids.has(S.folder)) S.folder = f.parent || '';
  saveLib();
  renderMedia();
}
/** Move media (ids) into a folder ('' = no folder). */
function moveMedia(ids, folderId) {
  let n = 0;
  for (const id of ids) {
    const m = mediaById(id);
    if (m && (m.folder || '') !== (folderId || '')) (m.folder = folderId || ''), n++;
  }
  if (!n) return;
  S.mediaSel.clear();
  saveLib();
  renderMedia();
  toast(`Moved ${plural(n, 'item')} to ${folderId ? '“' + folderById(folderId).name + '”' : 'no folder'}`);
}
function moveFolder(id, parent) {
  if (id === parent || folderTreeIds(id).has(parent)) return toast('A folder cannot go inside itself', true);
  const f = folderById(id);
  if (!f || (f.parent || '') === (parent || '')) return;
  f.parent = parent || '';
  saveLib();
  renderMedia();
}
function folderMenu(f, at) {
  ctxMenu(
    [
      { title: f.name },
      { label: 'Open', icon: 'folder', onClick: () => openFolder(f.id) },
      { label: 'New folder inside', icon: 'folderPlus', onClick: () => newFolder(f.id) },
      { label: 'Rename…', icon: 'edit', onClick: () => renameFolder(f) },
      '-',
      { label: 'Delete folder', icon: 'trash', danger: true, onClick: () => deleteFolder(f) },
    ],
    at
  );
}
/** Folders accept media cards, other folders and files from the computer. */
function folderDrop(el, folderId) {
  const accepts = (e) => ['text/x-media-ids', 'text/x-folder', 'Files'].some((t) => e.dataTransfer.types.includes(t));
  el.addEventListener('dragover', (e) => {
    if (!accepts(e)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = e.dataTransfer.types.includes('Files') ? 'copy' : 'move';
    el.classList.add('drop');
  });
  el.addEventListener('dragleave', (e) => !el.contains(e.relatedTarget) && el.classList.remove('drop'));
  el.addEventListener('drop', async (e) => {
    el.classList.remove('drop');
    if (!accepts(e)) return;
    e.preventDefault();
    e.stopPropagation();
    const ids = e.dataTransfer.getData('text/x-media-ids');
    const fid = e.dataTransfer.getData('text/x-folder');
    if (ids) return moveMedia(JSON.parse(ids), folderId === '-' ? '' : folderId);
    if (fid) return moveFolder(fid, folderId === '-' ? '' : folderId);
    const paths = [...e.dataTransfer.files].map((f) => api.pathForFile(f)).filter((p) => p && MEDIA_RE.test(p));
    if (!paths.length) return toast('Those files are not photos or videos', true);
    addMedia(await api.media.importPaths(paths), false, folderId === '-' ? '' : folderId);
  });
}
function renderFolderTree() {
  const box = $('#folderTree');
  box.innerHTML = '';
  const row = (id, name, ic, depth, count, f) => {
    const r = document.createElement('div');
    r.className = 'frow' + (S.folder === id ? ' sel' : '');
    r.style.setProperty('--d', depth);
    const kids = f ? subFolders(f.id).length : 0;
    r.innerHTML = `${kids ? `<span class="tw${f.open === false ? '' : ' open'}">${icon('chevron')}</span>` : '<span class="tw none"></span>'}${icon(ic)}<span class="nm">${esc(name)}</span><span class="ct">${count}</span>`;
    r.onclick = (e) => {
      if (e.target.closest('.tw') && f && kids) {
        f.open = f.open === false;
        saveLib();
        return renderFolderTree();
      }
      openFolder(id);
    };
    if (f) {
      r.ondblclick = () => renameFolder(f);
      r.oncontextmenu = (e) => (e.preventDefault(), folderMenu(f, { x: e.clientX, y: e.clientY }));
      r.draggable = true;
      r.ondragstart = (e) => {
        e.dataTransfer.setData('text/x-folder', f.id);
        e.dataTransfer.effectAllowed = 'move';
      };
    }
    folderDrop(r, id || '-');
    box.appendChild(r);
  };
  row('', 'All photos & videos', 'layers', 0, S.lib.media.length);
  const loose = mediaInScope('-').length;
  if (folders().length) row('-', 'Not in a folder', 'image', 0, loose);
  const walk = (parent, depth) =>
    subFolders(parent).forEach((f) => {
      row(f.id, f.name, 'folder', depth, mediaInScope(f.id, true).length, f);
      if (f.open !== false) walk(f.id, depth + 1);
    });
  walk('', 0);
  if (!folders().length) {
    const hint = document.createElement('div');
    hint.className = 'folder-empty';
    hint.innerHTML = `Make folders for sermon series, announcements, backgrounds…<button class="btn" data-new>${icon('folderPlus')}New folder</button>`;
    $('[data-new]', hint).onclick = () => newFolder('');
    box.appendChild(hint);
  }
}
function renderCrumbs() {
  const c = $('#mediaCrumbs');
  const parts = [['', 'All photos & videos']];
  if (S.folder === '-') parts.push(['-', 'Not in a folder']);
  else if (S.folder) folderPath(S.folder).forEach((f) => parts.push([f.id, f.name]));
  c.innerHTML = parts.map(([id, name], i) => (i ? icon('chevron', 'sep') : '') + `<button class="crumb${i === parts.length - 1 ? ' cur' : ''}" data-id="${esc(id)}">${esc(name)}</button>`).join('');
  $$('.crumb', c).forEach((b) => {
    b.onclick = () => openFolder(b.dataset.id);
    folderDrop(b, b.dataset.id || '-');
  });
}
// ---------------------------------------------------------------- thumbnails
// Lists and pickers show a small JPEG of each photo and video (made once, in the background), instead of
// opening every video file or holding every full-size photo in memory.
function mediaThumb(m) {
  if (m.thumb) return `<img src="${Render.mediaUrl(m.thumb)}" loading="lazy" decoding="async">`;
  return m.type === 'video' ? `<video src="${Render.mediaUrl(m.file)}#t=1" preload="metadata" muted></video>` : `<img src="${Render.mediaUrl(m.file)}" loading="lazy" decoding="async">`;
}
const thumbQueue = [];
const thumbFailed = new Set();
let thumbBusy = false;
function queueThumbs() {
  S.lib.media.forEach((m) => !m.thumb && !thumbFailed.has(m.id) && !thumbQueue.includes(m) && thumbQueue.push(m));
  if (!thumbBusy && thumbQueue.length) (window.requestIdleCallback || setTimeout)(runThumbs);
}
async function runThumbs() {
  if (thumbBusy) return;
  thumbBusy = true;
  let made = 0;
  while (thumbQueue.length) {
    const m = thumbQueue.shift();
    if (!S.lib.media.includes(m) || m.thumb) continue;
    try {
      const rel = await api.media.saveThumb(m.id, await drawThumb(m));
      if (!rel) throw new Error('not saved');
      m.thumb = rel;
      made++;
    } catch (err) {
      console.warn("No thumbnail for", m.name, err && err.message);
      thumbFailed.add(m.id); // shown from the file itself, as before
    }
  }
  thumbBusy = false;
  if (made) {
    saveLib();
    if (S.mode === 'media') renderMedia();
  }
}
/** A 640-wide JPEG: enough to fill any preview in the console, small enough to cost nothing. */
async function drawThumb(m) {
  const url = Render.mediaUrl(m.file);
  let src;
  let w;
  let h;
  let done = () => {};
  if (m.type === 'video') {
    const v = document.createElement('video');
    v.crossOrigin = 'anonymous'; // the canvas can be read back (the media protocol allows it)
    v.muted = true;
    v.preload = 'auto';
    v.src = url;
    const once = (ev) => new Promise((ok, no) => {
      const t = setTimeout(() => no(new Error('timeout')), 15000);
      v.addEventListener(ev, () => (clearTimeout(t), ok()), { once: true });
      v.addEventListener('error', () => (clearTimeout(t), no(new Error('video'))), { once: true });
    });
    await once('loadeddata');
    v.currentTime = Math.min(1, (v.duration || 2) / 3);
    await once('seeked');
    [src, w, h] = [v, v.videoWidth, v.videoHeight];
    done = () => (v.removeAttribute('src'), v.load());
  } else {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    await img.decode();
    [src, w, h] = [img, img.naturalWidth, img.naturalHeight];
  }
  if (!w || !h) throw new Error('empty');
  const k = Math.min(1, Math.max(640 / w, 360 / h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  done();
  return c.toDataURL('image/jpeg', 0.82);
}

function renderMedia() {
  if (S.folder && S.folder !== '-' && !folderById(S.folder)) S.folder = '';
  renderFolderTree();
  renderCrumbs();
  const q = $('#mediaSearch').value.trim();
  const words = queryWords(q);
  const grid = $('#mediaGrid');
  grid.innerHTML = '';
  const scope = mediaInScope(S.folder, !!words.length);
  const items = scope.filter((m) => !words.length || hasAll(normTxt(m.name + ' ' + (folderById(m.folder)?.name || '')), words));
  const subs = !words.length && S.folder && S.folder !== '-' ? subFolders(S.folder) : [];
  $('#mediaCount').textContent = items.length;
  subs.forEach((f) => {
    const t = document.createElement('div');
    t.className = 'folder-card';
    const inside = mediaInScope(f.id, true);
    const pics = inside.slice(0, 3);
    t.innerHTML = `<div class="fc-icon">${icon('folder')}<div class="fc-peek">${pics.map(mediaThumb).join('')}</div></div><div class="cap"><span>${esc(f.name)}</span><span class="kind">${inside.length}</span></div>`;
    t.ondblclick = () => openFolder(f.id);
    t.onclick = () => openFolder(f.id);
    t.oncontextmenu = (e) => (e.preventDefault(), folderMenu(f, { x: e.clientX, y: e.clientY }));
    t.draggable = true;
    t.ondragstart = (e) => {
      e.dataTransfer.setData('text/x-folder', f.id);
      e.dataTransfer.effectAllowed = 'move';
    };
    folderDrop(t, f.id);
    grid.appendChild(t);
  });
  if (!items.length && !subs.length) {
    grid.innerHTML = `<div class="empty">${q ? 'Nothing matches that.' : S.folder && S.folder !== '-' ? '<b>This folder is empty</b>Drag photos and videos onto it, or click Import… to add new ones here.' : 'No photos or videos yet. Click Import… or drop files here.'}</div>`;
  }
  const songT = defaultTheme('song');
  const bibleT = defaultTheme('bible');
  const showFolder = !S.folder || !!words.length;
  items.forEach((m, idx) => {
    const ref = 'media:' + m.id;
    const card = document.createElement('div');
    card.className = 'media-card';
    card.dataset.id = m.id;
    card.style.setProperty('--i', Math.min(idx, 24));
    if (S.mediaSel.has(m.id)) card.classList.add('selected');
    if (S.live?.item.type === 'media' && S.live.item.refId === m.id) card.classList.add('live');
    const uses = [normBgRef(songT.bg) === ref && 'Songs theme', normBgRef(bibleT.bg) === ref && 'Scripture theme', normBgRef(S.settings.wallpaper) === ref && 'Wallpaper'].filter(Boolean);
    const fname = showFolder && m.folder && folderById(m.folder) ? folderById(m.folder).name : '';
    card.innerHTML =
      `<div class="thumb">${mediaThumb(m)}${m.type === 'video' ? `<span class="vbadge${m.loop ? ' loops' : ''}" title="${m.loop ? 'Loops' : 'Video'}">${icon(m.loop ? 'repeat' : 'play')}</span>` : ''}<div class="uses">${uses.map((u) => `<span>${u}</span>`).join('')}</div></div>` +
      `<div class="cap"><span>${esc(m.name)}</span>${fname ? `<span class="kind fold">${icon('folder')}${esc(fname)}</span>` : `<span class="kind">${m.type === 'video' ? 'video' : 'photo'}</span>`}</div>`;
    card.onclick = (e) => {
      if (e.metaKey || e.ctrlKey) {
        S.mediaSel.has(m.id) ? S.mediaSel.delete(m.id) : S.mediaSel.add(m.id);
      } else if (e.shiftKey && S.mediaAnchor) {
        const ids = items.map((x) => x.id);
        const a = ids.indexOf(S.mediaAnchor);
        const b = ids.indexOf(m.id);
        if (a >= 0) ids.slice(Math.min(a, b), Math.max(a, b) + 1).forEach((id) => S.mediaSel.add(id));
      } else {
        S.mediaSel = new Set([m.id]);
      }
      if (!e.shiftKey) S.mediaAnchor = m.id;
      S.view.media = { item: { type: 'media', refId: m.id }, slides: [], cursor: 0, from: 'library' };
      const mv = S.view.media;
      buildSlides(mv.item).then((s) => {
        mv.slides = s;
        if (S.mediaSel.size === 1) cue(mv.item, 0, s);
      });
      $$('#mediaGrid .media-card').forEach((c) => c.classList.toggle('selected', S.mediaSel.has(c.dataset.id)));
    };
    card.ondblclick = () => select({ type: 'media', refId: m.id }, 'library', { show: false }).then(() => goLive(S.view.media.item, 0));
    card.oncontextmenu = (e) => {
      e.preventDefault();
      if (!S.mediaSel.has(m.id)) {
        S.mediaSel = new Set([m.id]);
        $$('#mediaGrid .media-card').forEach((c) => c.classList.toggle('selected', S.mediaSel.has(c.dataset.id)));
      }
      mediaMenu(m, { x: e.clientX, y: e.clientY });
    };
    libDrag(card, { type: 'media', refId: m.id }, { 'text/x-media': m.id });
    const start = card.ondragstart;
    card.ondragstart = (e) => {
      start(e);
      const ids = S.mediaSel.has(m.id) ? [...S.mediaSel] : [m.id];
      e.dataTransfer.setData('text/x-media-ids', JSON.stringify(ids));
      e.dataTransfer.effectAllowed = 'copyMove';
      if (ids.length > 1) {
        const ghost = document.createElement('div');
        ghost.className = 'drag-ghost';
        ghost.textContent = plural(ids.length, 'item');
        document.body.appendChild(ghost);
        e.dataTransfer.setDragImage(ghost, 20, 14);
        setTimeout(() => ghost.remove());
      }
    };
    grid.appendChild(card);
  });
}
/** Choose a folder for the selected media. */
function moveToFolderMenu(ids, at) {
  const list = [];
  const walk = (parent, depth) =>
    subFolders(parent).forEach((f) => {
      list.push({ label: ' '.repeat(depth) + f.name, icon: 'folder', onClick: () => moveMedia(ids, f.id) });
      walk(f.id, depth + 1);
    });
  walk('', 0);
  ctxMenu(
    [
      { title: `Move ${plural(ids.length, 'item')} to…` },
      ...list,
      list.length && '-',
      { label: 'No folder', icon: 'image', onClick: () => moveMedia(ids, '') },
      {
        label: 'New folder…',
        icon: 'folderPlus',
        onClick: () =>
          prompt2(
            'New folder',
            'New folder',
            (name) => {
              const f = { id: uid(), name, parent: S.folder && S.folder !== '-' ? S.folder : '' };
              folders().push(f);
              moveMedia(ids, f.id);
            },
            'Create and move'
          ),
      },
    ],
    at
  );
}
function mediaMenu(m, at) {
  const ref = 'media:' + m.id;
  const songT = defaultTheme('song');
  const bibleT = defaultTheme('bible');
  const target = canHaveBg(S.view.songs?.item) ? S.view.songs.item : null;
  const wall = normBgRef(S.settings.wallpaper) === ref;
  const setThemeBg = (t, on) => {
    t.bg = on ? (t === songT ? 'builtin:aurora' : 'builtin:midnight') : ref;
    themeChanged(t, true);
    renderMedia();
  };
  const ids = S.mediaSel.has(m.id) ? [...S.mediaSel] : [m.id];
  if (ids.length > 1)
    return ctxMenu(
      [
        { title: plural(ids.length, 'item') + ' selected' },
        { label: 'Move to folder…', icon: 'folder', onClick: () => moveToFolderMenu(ids, at) },
        { label: 'Add to playlist', icon: 'plus', onClick: () => ids.forEach((id, i) => addToService({ type: 'media', refId: id }, i < ids.length - 1)) },
        '-',
        { label: `Delete ${plural(ids.length, 'item')} from library`, icon: 'trash', danger: true, onClick: () => deleteMediaMany(ids) },
      ],
      at
    );
  ctxMenu(
    [
      { title: m.name },
      { label: 'Present', icon: 'cast', onClick: () => select({ type: 'media', refId: m.id }, 'library', { show: false }).then(() => goLive(S.view.media.item, 0)) },
      { label: 'Add to playlist', icon: 'plus', onClick: () => addToService({ type: 'media', refId: m.id }) },
      { label: 'Move to folder…', icon: 'folder', onClick: () => moveToFolderMenu([m.id], at) },
      { label: 'Rename…', icon: 'edit', onClick: () => prompt2('Rename', m.name, (name) => ((m.name = name), saveLib(), renderMedia(), renderService())) },
      m.type === 'video' && { label: 'Loop this video', icon: 'repeat', tick: !!m.loop, onClick: () => toggleMediaLoop(m) },
      ...teamMenu({ type: 'media', refId: m.id }),
      '-',
      target && { label: `Background for “${itemTitle(target)}”`, icon: 'wallpaper', tick: ownBgRef(target) === ref, onClick: () => setItemBg(target, ownBgRef(target) === ref ? '' : ref) },
      { label: `Background of the songs theme (${songT.name})`, icon: 'music', tick: normBgRef(songT.bg) === ref, onClick: () => setThemeBg(songT, normBgRef(songT.bg) === ref) },
      { label: `Background of the scripture theme (${bibleT.name})`, icon: 'book', tick: normBgRef(bibleT.bg) === ref, onClick: () => setThemeBg(bibleT, normBgRef(bibleT.bg) === ref) },
      { label: 'Wallpaper (F8)', icon: 'wallpaper', tick: wall, onClick: () => (setSetting({ wallpaper: wall ? '' : ref }), renderMedia()) },
      '-',
      { label: 'Delete from library', icon: 'trash', danger: true, onClick: () => deleteMedia(m) },
    ],
    at
  );
}
async function deleteMediaMany(ids) {
  const list = ids.map(mediaById).filter(Boolean);
  const ok = await confirmDialog({ title: `Delete ${plural(list.length, 'item')}?`, message: 'They are removed from the library, from every playlist, and from anything using them as a background. This cannot be undone.', ok: 'Delete', danger: true });
  if (!ok) return;
  for (const m of list) await deleteMedia(m, true);
  S.mediaSel.clear();
  renderAll();
  await refreshAfterSettings();
}
async function deleteMedia(m, quiet = false) {
  const ok = quiet || (await confirmDialog({ title: `Delete “${m.name}”?`, message: 'It is removed from the library, from every playlist, and from anything using it as a background.', ok: 'Delete', danger: true }));
  if (!ok) return;
  await api.media.delete(m.file);
  if (m.thumb) api.media.delete(m.thumb);
  const ref = 'media:' + m.id;
  S.lib.media = S.lib.media.filter((x) => x !== m);
  S.lib.services.forEach((sv) => {
    sv.items = sv.items.filter((it) => !(it.type === 'media' && it.refId === m.id));
    sv.items.forEach((it) => normBgRef(it.bg) === ref && (it.bg = ''));
  });
  S.lib.songs.forEach((s) => normBgRef(s.bg) === ref && (s.bg = ''));
  S.lib.themes.forEach((t) => normBgRef(t.bg) === ref && (t.bg = 'none'));
  if (S.view.media?.item.refId === m.id) S.view.media = null;
  if (S.live?.item.type === 'media' && S.live.item.refId === m.id) S.live = null;
  saveLib();
  if (normBgRef(S.settings.wallpaper) === ref) setSetting({ wallpaper: '' });
  if (quiet) return;
  renderAll();
  await refreshAfterSettings();
}
$('#mediaSearch').oninput = renderMedia;
$('#btnImportMedia').onclick = importMediaDialog;
async function importMediaDialog() {
  addMedia(await api.media.import());
}
/** New media goes into the folder that is open in the Media tab (or the one given). */
function addMedia(items, quiet = false, folder = S.folder && S.folder !== '-' ? S.folder : '') {
  if (!items || !items.length) return;
  items.forEach((m) => (m.folder = folder || ''));
  S.lib.media.push(...items);
  saveLib();
  renderMedia();
  queueThumbs();
  if (!quiet) toast(`Imported ${plural(items.length, 'file')}${folder ? ` into “${folderById(folder)?.name}”` : ''}`);
}
$('#btnNewFolder').onclick = () => newFolder();
/** Accept files dropped from the computer onto `zone`, highlighting `hl`. */
function setupDrop(zone, onFiles, hl = zone) {
  const isFiles = (e) => e.dataTransfer.types.includes('Files');
  zone.ondragover = (e) => {
    if (!isFiles(e)) return;
    e.preventDefault();
    hl.classList.add('over');
  };
  zone.ondragleave = (e) => {
    if (!zone.contains(e.relatedTarget)) hl.classList.remove('over');
  };
  zone.ondrop = (e) => {
    hl.classList.remove('over');
    if (!isFiles(e)) return;
    e.preventDefault();
    const paths = [...e.dataTransfer.files].map((f) => api.pathForFile(f)).filter(Boolean);
    if (paths.length) onFiles(paths);
  };
}
setupDrop($('#mediaScroll'), async (paths) => {
  const ok = paths.filter((p) => MEDIA_RE.test(p));
  if (!ok.length) return toast('Those files are not photos or videos', true);
  addMedia(await api.media.importPaths(ok));
});

// ---------------------------------------------------------------- presentations tab
function renderPres() {
  const list = $('#presList');
  list.innerHTML = S.lib.presentations.length ? '' : `<li class="empty"><b>No slides yet</b>Click <b>New</b> to make slides, or <b>Import</b> a PowerPoint, Keynote or PDF file.</li>`;
  const cur = S.view.pres?.item;
  S.lib.presentations.forEach((p) => {
    const li = document.createElement('li');
    const item = { type: 'presentation', refId: p.id };
    const design = p.kind === 'design';
    if (cur?.refId === p.id) li.classList.add('selected');
    li.innerHTML = `<div class="pres-thumb">${!design && p.slides[0] ? `<img src="${Render.mediaUrl(p.slides[0])}" loading="lazy">` : ''}</div><div class="meta"><div class="name">${esc(p.name)}</div><div class="sub">${plural(p.slides.length, 'slide')}${design ? ' · editable' : ''}</div></div>`;
    if (design && p.slides[0]) Render.renderStatic($('.pres-thumb', li), { content: designContent(p.slides[0]) }, { bgColor: '#000' });
    li.onclick = () => select(item, 'library');
    li.ondblclick = () => (design ? select(item, 'library').then(() => openSlideMaker(p, 0)) : addToService(item));
    li.oncontextmenu = (e) => {
      e.preventDefault();
      ctxMenu(
        [
          { title: p.name },
          { label: 'Present', icon: 'cast', onClick: () => select(item).then(() => goLive(S.view.pres.item, 0)) },
          { label: 'Add to playlist', icon: 'plus', onClick: () => addToService(item) },
          design && { label: 'Edit slides', icon: 'edit', onClick: () => select(item, 'library').then(() => openSlideMaker(p, 0)) },
          { label: 'Rename…', icon: 'edit', onClick: () => prompt2('Rename', p.name, (n) => ((p.name = n), saveLib(), renderPres(), renderPresHead(), renderService())) },
          design && { label: 'Duplicate', icon: 'copy', onClick: () => duplicatePres(p) },
          ...teamMenu(item),
          p.source && /\.(pptx|ppsx|potx)$/i.test(p.source) && { label: 'Import again as pictures (exact look)', icon: 'image', onClick: () => importPresentation(p.source, { pictures: true }) },
          '-',
          { label: 'Delete', icon: 'trash', danger: true, onClick: () => deletePres(p) },
        ],
        { x: e.clientX, y: e.clientY }
      );
    };
    libDrag(li, item);
    list.appendChild(li);
  });
}
function duplicatePres(p) {
  const copy = JSON.parse(JSON.stringify(p));
  copy.id = uid();
  copy.name = p.name + ' (copy)';
  delete copy.dir; // the pictures stay in the original's folder, which the copy only borrows
  copy.borrows = p.dir || p.borrows || undefined;
  S.lib.presentations.push(copy);
  saveLib();
  renderPres();
}
function renderPresHead() {
  const head = $('#presHead');
  const v = S.view.pres;
  if (!v) {
    head.innerHTML = `<div class="ih-title"><b>No presentation selected</b></div>`;
    return;
  }
  const inService = activeService().items.includes(v.item);
  const p = presById(v.item.refId);
  const design = p?.kind === 'design';
  head.innerHTML = `<div class="ih-title"><b>${esc(itemTitle(v.item))}</b><span>${esc(itemDetail(v.item, v.slides.length))}${design ? ' · double-click a slide to show it' : ''}</span></div><div class="ih-actions">${design ? `<button class="btn" id="phEdit">${icon('edit')}Edit slides</button>` : ''}${inService ? '' : `<button class="btn" id="phAdd">${icon('plus')}Playlist</button>`}</div>`;
  if ($('#phAdd', head)) $('#phAdd', head).onclick = () => (S.view.pres.item = addToService(v.item)) && renderPresHead();
  if ($('#phEdit', head)) $('#phEdit', head).onclick = () => openSlideMaker(p, S.view.pres.cursor || 0);
}
async function deletePres(p) {
  if (!(await confirmDialog({ title: `Delete “${p.name}”?`, message: 'The slides are removed from the library and from every playlist.', ok: 'Delete', danger: true }))) return;
  // Pictures are kept while a copy still uses them.
  if (p.dir && !S.lib.presentations.some((x) => x !== p && x.borrows === p.dir)) await api.pres.deleteDir(p.dir);
  S.lib.presentations = S.lib.presentations.filter((x) => x !== p);
  S.lib.services.forEach((sv) => (sv.items = sv.items.filter((it) => !(it.type === 'presentation' && it.refId === p.id))));
  if (S.view.pres?.item.refId === p.id) S.view.pres = null;
  saveLib();
  renderAll();
}
let pdfjs = null;
async function importPresentation(file, { pictures = false } = {}) {
  if (!file) return;
  setMode('pres');
  const hint = $('#presHint');
  const name = file.split(/[\\/]/).pop().replace(/\.[^.]+$/, '');
  // PowerPoint files come in as editable slides, with no other software needed.
  if (!pictures && /\.(pptx|ppsx|potx)$/i.test(file)) {
    try {
      hint.textContent = 'Reading the PowerPoint…';
      const X = await api.pres.pptx(file);
      const r = PptxImport.convert(X);
      if (!r.slides.length) throw new Error('No slides found in that file.');
      const pres = { id: uid(), name, kind: 'design', slides: r.slides, dir: X.dir, source: file };
      S.lib.presentations.push(pres);
      saveLib();
      hint.textContent = '';
      toast(`Imported “${name}” — ${plural(r.slides.length, 'slide')}, ready to edit${r.skipped ? ` (${plural(r.skipped, 'chart or table', 'charts or tables')} left out)` : ''}`, false, r.skipped ? 7000 : 3200);
      await select({ type: 'presentation', refId: pres.id }, 'library');
    } catch (e) {
      hint.textContent = '';
      toast(cleanErr(e), true, 9000);
    }
    return;
  }
  try {
    hint.textContent = /\.pdf$/i.test(file) ? 'Reading PDF…' : 'Converting the presentation — this can take a moment…';
    const pdfPath = await api.pres.toPdf(file);
    const bytes = await api.pres.readFile(pdfPath);
    if (!pdfjs) {
      pdfjs = await import('../../node_modules/pdfjs-dist/build/pdf.mjs');
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('../../node_modules/pdfjs-dist/build/pdf.worker.mjs', location.href).toString();
    }
    const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise;
    const images = [];
    for (let i = 1; i <= doc.numPages; i++) {
      hint.textContent = `Rendering slide ${i} of ${doc.numPages}…`;
      const page = await doc.getPage(i);
      const v1 = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: Math.max(Math.min(1920 / v1.width, 1080 / v1.height), 1) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(vp.width);
      canvas.height = Math.round(vp.height);
      await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
      images.push(canvas.toDataURL('image/jpeg', 0.92));
    }
    const pres = await api.pres.saveSlides({ name, images });
    pres.source = file;
    S.lib.presentations.push(pres);
    saveLib();
    hint.textContent = '';
    toast(`Imported “${name}” — ${plural(images.length, 'slide')}`);
    await select({ type: 'presentation', refId: pres.id }, 'library');
  } catch (e) {
    hint.textContent = '';
    toast(cleanErr(e), true, 9000);
  }
}
const importPresDialog = async () => importPresentation(await api.pres.pick());
$('#btnImportPres').onclick = importPresDialog;
$('#btnNewSlides').onclick = () => newSlidePresentation();
setupDrop($('#presLib'), (paths) => importPresentation(paths.find((p) => /\.(pptx?|ppsx?|potx|key|odp|pdf)$/i.test(p))), $('#presDrop'));

// ---------------------------------------------------------------- output / displays
async function renderDisplays() {
  const list = await api.screens.list();
  const sel = $('#displaySel');
  sel.innerHTML = list.map((d) => `<option value="${d.id}" data-detail="${esc(d.detail)}">${esc(d.label)}</option>`).join('');
  const pref = S.settings.outputDisplayId && list.find((d) => d.id === S.settings.outputDisplayId) ? S.settings.outputDisplayId : (list.find((d) => !d.primary) || list[0]).id;
  sel.value = pref;
  sel.title = 'Projection screen: ' + (sel.selectedOptions[0]?.dataset.detail || '—');
}
function renderOutputBtn() {
  const b = $('#btnOutput');
  b.classList.toggle('on', S.outputOpen);
  $('.lbl', b).textContent = S.outputOpen ? 'Projector on' : 'Projector off';
}
$('#displaySel').onchange = async (e) => {
  e.target.title = 'Projection screen: ' + (e.target.selectedOptions[0]?.dataset.detail || '—');
  S.settings.outputDisplayId = e.target.value;
  await saveSettings();
  if (S.outputOpen) api.output.open(e.target.value);
};
async function toggleOutput() {
  if (S.outputOpen) api.output.close();
  else {
    await api.output.open($('#displaySel').value);
    pushLive();
  }
}
$('#btnOutput').onclick = toggleOutput;
api.output.onStatus((open) => {
  S.outputOpen = open;
  renderOutputBtn();
});
api.screens.onChanged(renderDisplays);

// ---------------------------------------------------------------- settings
let catalogCache = null;
let settingsTab = 'general';
function openSettings(tab = settingsTab) {
  if (!['general', 'stream', 'names', 'remote', ...(api.team ? ['team'] : []), 'stage', 'hub', 'voice', 'bible', 'keys', 'data', 'updates'].includes(tab)) tab = 'general';
  const body = document.createElement('div');
  body.className = 'settings';
  body.innerHTML = `<nav>
      <button data-t="general">${icon('sliders')}General</button>
      <button data-t="stream">${icon('stream')}Live stream (vMix)</button>
      <button data-t="names">${icon('user')}Names</button>
      <button data-t="remote">${icon('smartphone')}Phone remote</button>
      ${api.team ? `<button data-t="team">${icon('computer')}Second computer</button>` : ''}
      <button data-t="stage">${icon('monitor')}Stage display</button>
      <button data-t="hub">${icon('inbox')}Hub</button>
      <button data-t="voice">${icon('mic')}Voice</button>
      <button data-t="bible">${icon('book')}Bible translations</button>
      <button data-t="keys">${icon('keyboard')}Keyboard shortcuts</button>
      <button data-t="data">${icon('folder')}Backup &amp; help</button>
      <button data-t="updates">${icon('download')}Updates</button>
    </nav><div class="pane-s"></div>`;
  const { close } = modal({ title: 'Settings', body, size: 'xwide', flush: true, footer: [btn('Close', 'primary', () => close())], onClose: () => (settingsRefresh = null) });
  const pane = $('.pane-s', body);
  const nav = (t) => {
    settingsTab = t;
    settingsRefresh = null;
    $$('[data-t]', body).forEach((b) => b.classList.toggle('active', b.dataset.t === t));
    pane.scrollTop = 0;
    ({ general: paneGeneral, stream: paneStream, names: paneNames, remote: paneRemote, team: paneTeam, stage: paneStage, hub: paneHub, voice: paneVoice, bible: paneBible, keys: paneKeys, data: paneData, updates: paneUpdates })[t](pane);
  };
  $$('[data-t]', body).forEach((b) => (b.onclick = () => nav(b.dataset.t)));
  nav(tab);
}
function paneGeneral(p) {
  const st = S.settings;
  p.innerHTML = `
    <fieldset><legend>This window</legend>
      <div class="ctl-row"><span>Look</span><div><div class="seg look-seg" id="sLook"><button data-v="dark">${icon('moon')}Dark</button><button data-v="light">${icon('sun')}Light</button><button data-v="system">${icon('computer')}Match this computer</button></div></div></div>
      <div class="ctl-row"><span>Size</span><div><div class="seg" id="sScale"><button data-v="window">Scale with the window</button><button data-v="fixed">Always 100%</button></div><div class="muted small" style="margin-top:4px">Scaling keeps everything in view on a small laptop screen, and makes it bigger on a big one.</div></div></div>
      <label class="check-row"><input type="checkbox" id="sMotion" ${st.previewMotion ? 'checked' : ''}>Moving backgrounds also move in the previews here <span class="muted">— off saves the computer’s power; the projector and the stream always move</span></label>
    </fieldset>
    <fieldset><legend>Projection</legend>
      <div class="field" style="margin-bottom:12px"><span class="lbl">How slides come in — hover to preview</span>
        <div class="tx-grid" id="sTx">${[['fade', 'Fade'], ['rise', 'Rise'], ['zoom', 'Zoom'], ['blur', 'Soft focus'], ['push', 'Slide']]
          .map(([v, n]) => `<button class="tx-card${(st.transition || 'fade') === v ? ' active' : ''}" data-v="${v}" style="--demo:tx-${v}"><span class="tx-demo"><span>Amazing grace</span></span>${n}</button>`)
          .join('')}</div></div>
      <div class="slider-row"><span>Speed</span><input type="range" id="sTr" min="0" max="1200" step="50" value="${st.transitionMs}"><span class="v" id="sTrV"></span></div>
      <div class="ctl-row"><span>Plain colour</span><div class="color-row"><input type="color" id="sBg" value="${esc(st.bgColor)}">shown when a theme has no background</div></div>
    </fieldset>
    <fieldset><legend>Fit the projector</legend>
      <p class="lead" style="margin:0 0 8px">If the picture spills off the screen or wall, bring its sides in until it fits. Turn the projector on first. When nothing is live, a yellow frame shows the edges there while you adjust. Only the projector changes, never the live stream.</p>
      ${[['all', 'All sides'], ['l', 'Left'], ['r', 'Right'], ['t', 'Top'], ['b', 'Bottom']].map(([k, n]) => `<div class="slider-row"><span>${n}</span><input type="range" data-fit="${k}" min="0" max="40" step="0.5"><span class="v" data-fitv="${k}"></span></div>`).join('')}
      <button class="btn" id="sFitReset">Use the whole screen</button>
    </fieldset>
    <fieldset><legend>Wallpaper (F8)</legend>
      <p class="lead" style="margin:0 0 8px">Shown with <kbd>F8</kbd>, and after <kbd>Esc</kbd> or <kbd>Shift</kbd>+<kbd>F8</kbd> end the presentation. Your church logo works well here.</p>
      <div class="ctl-row"><span>Picture</span><div>${bgBtnHtml('sWall')}</div></div>
      <div class="ctl-row"><span>Fit</span><div><div class="seg" id="sWallFit"><button data-v="cover">Fill the screen</button><button data-v="contain">Fit inside (logos)</button></div></div></div>
    </fieldset>
    <fieldset><legend>Songs</legend>
      <label class="check-row"><input type="checkbox" id="sTitle" ${st.titleSlide ? 'checked' : ''}>Start songs on a title slide (<kbd>F5</kbd>). <kbd>Shift</kbd>+<kbd>F5</kbd> starts on the first verse.</label>
      <div class="slider-row"><span>Lines per slide</span><input type="range" id="sLines" min="0" max="8" value="${st.linesPerSlide | 0}"><span class="v" id="sLinesV"></span></div>
      <label class="check-row"><input type="checkbox" id="sPics" ${st.cardMode === 'pics' ? 'checked' : ''}>Show pictures of the slides instead of the words</label>
    </fieldset>
    <fieldset><legend>Text, position and backgrounds</legend>
      <p class="lead" style="margin:0 0 8px">Fonts, sizes, colours, where the words sit, and backgrounds are set in themes. Pick a theme along the bottom of the Songs and Bible tabs; double-click one to edit it.</p>
      <button class="btn" id="sThemes">${icon('palette')}Edit themes…</button>
    </fieldset>`;
  const look = $('#sLook', p);
  const markLook = () => $$('button', look).forEach((b) => b.classList.toggle('active', b.dataset.v === (S.settings.look || 'dark')));
  $$('button', look).forEach((b) => (b.onclick = () => (setLook(b.dataset.v), markLook())));
  markLook();
  const scale = $('#sScale', p);
  const markScale = () => $$('button', scale).forEach((b) => b.classList.toggle('active', b.dataset.v === (S.settings.uiScale === 'fixed' ? 'fixed' : 'window')));
  $$('button', scale).forEach((b) => (b.onclick = () => (setSetting({ uiScale: b.dataset.v }), markScale())));
  markScale();
  $('#sMotion', p).onchange = (e) => (setSetting({ previewMotion: e.target.checked }), pushLive());
  const tr = $('#sTr', p);
  const showTr = () => ($('#sTrV', p).textContent = +tr.value ? tr.value + ' ms' : 'cut');
  showTr();
  tr.oninput = () => (showTr(), setSetting({ transitionMs: +tr.value }));
  p.querySelectorAll('#sTx .tx-card').forEach((b) =>
    (b.onclick = () => {
      p.querySelectorAll('#sTx .tx-card').forEach((x) => x.classList.toggle('active', x === b));
      setSetting({ transition: b.dataset.v });
    })
  );
  $('#sBg', p).oninput = (e) => setSetting({ bgColor: e.target.value });
  // Fit the projector: how far each side comes in, in % of the screen (output.html applies it)
  const sides = ['l', 'r', 't', 'b'];
  const fitNow = () => Object.fromEntries(sides.map((k) => [k, +(S.settings.screenFit || {})[k] || 0]));
  // on its own channel, not setSetting: that would build the live slide again and send it to the projector and the stream
  let fitTimer;
  const setFit = (f) => {
    S.settings.screenFit = f;
    clearTimeout(fitTimer);
    fitTimer = setTimeout(() => api.fit.set(f), 60);
    showFit();
  };
  const showFit = () => {
    const f = fitNow();
    const at = { ...f, all: Math.min(...sides.map((k) => f[k])) };
    $$('[data-fit]', p).forEach((r) => (r.value = at[r.dataset.fit]));
    $$('[data-fitv]', p).forEach((v) => (v.textContent = at[v.dataset.fitv] + '%'));
  };
  $$('[data-fit]', p).forEach((r) => (r.oninput = () => {
    const v = +r.value;
    setFit(r.dataset.fit === 'all' ? { l: v, r: v, t: v, b: v } : { ...fitNow(), [r.dataset.fit]: v });
  }));
  $('#sFitReset', p).onclick = () => setFit({ l: 0, r: 0, t: 0, b: 0 });
  showFit();
  const ln = $('#sLines', p);
  const showLn = () => ($('#sLinesV', p).textContent = +ln.value ? 'up to ' + ln.value : 'as written');
  showLn();
  ln.oninput = () => (showLn(), setSetting({ linesPerSlide: +ln.value }));
  $('#sTitle', p).onchange = (e) => setSetting({ titleSlide: e.target.checked });
  $('#sPics', p).onchange = (e) => setSetting({ cardMode: e.target.checked ? 'pics' : 'text' });
  const paintWall = () => {
    const b = $('#sWall', p);
    const ref = normBgRef(S.settings.wallpaper);
    paintMini($('.bg-mini', b), ref || normBgRef(defaultTheme('song').bg) || 'none');
    $('.bg-lbl', b).textContent = ref ? bgName(ref) : 'None — the songs theme background';
  };
  paintWall();
  $('#sWall', p).onclick = (e) =>
    openBgPicker({
      anchor: e.currentTarget,
      title: 'Wallpaper (F8)',
      sub: 'A logo or a calm picture for before and after the service',
      value: normBgRef(S.settings.wallpaper) || 'none',
      onPick: (ref) => {
        setSetting({ wallpaper: ref === 'none' ? '' : ref });
        paintWall();
      },
    });
  const fit = $('#sWallFit', p);
  const markFit = () => $$('button', fit).forEach((b) => b.classList.toggle('active', b.dataset.v === (S.settings.wallpaperFit || 'cover')));
  $$('button', fit).forEach((b) => (b.onclick = () => (setSetting({ wallpaperFit: b.dataset.v }), markFit())));
  markFit();
  $('#sThemes', p).onclick = () => openThemeEditor();
}
const streamCfg = () => ({ ...StreamLayout.DEFAULTS, ...(S.settings.stream || {}) });
function paneStream(p) {
  const seg = (id, opts) => `<div class="seg" id="${id}">${opts.map(([v, l]) => `<button data-v="${v}">${l}</button>`).join('')}</div>`;
  const TEXT = STREAM_TEXT;
  const PICS = STREAM_PICS;
  p.innerHTML = `
    <p class="lead">Put scripture, lyrics, photos and slides on the live stream. vMix (or OBS) on the stream computer opens a page from this computer and lays it over the camera. Whatever goes on the projector reaches the stream at the same moment.</p>
    <fieldset><legend>Connection</legend>
      <label class="check-row"><input type="checkbox" id="stOn">Send to the stream computer</label>
      <div class="ctl-row"><span>Port</span><div><input id="stPort" type="number" min="1024" max="65535" style="width:90px"><span class="stream-status" id="stStatus"><span class="led"></span><span class="t"></span></span></div></div>
      <div id="stUrls"></div>
      <ol class="steps">
        <li>In vMix: <b>Add Input → Web Browser</b>. Paste the <b>Overlay</b> address and set the size to 1920 × 1080.</li>
        <li>Put that input on an <b>Overlay</b> channel (1–4) above the camera and switch it on. Its background is see-through.</li>
        <li>For a copy of the projector (sermon slides, notices), add a second Web Browser input with the <b>Projector copy</b> address.</li>
        <li>Quick announcements (<b>Announce</b> in the toolbar) are for the room only: neither address ever shows them.</li>
        <li>Both computers must be on the same network. If the firewall asks, allow Sanctum.</li>
      </ol>
    </fieldset>
    <fieldset><legend>What the stream shows</legend>
      <div class="ctl-row"><span>Scripture</span><div>${seg('stScripture', TEXT)}</div></div>
      <div class="ctl-row"><span>Lyrics</span><div>${seg('stLyrics', TEXT)}</div></div>
      <div class="ctl-row"><span>Photos &amp; videos</span><div>${seg('stMedia', PICS)}</div></div>
      <div class="ctl-row"><span>Slides</span><div>${seg('stSlides', PICS)}</div></div>
      <div class="ctl-row"><span>Quick setup</span><div><button class="btn" id="stAllLower">${icon('stream')}Lower thirds for lyrics and verses</button><button class="btn" id="stAllSmall">Small boxes for lyrics and verses</button><button class="btn" id="stLyrSide">Lyrics side by side</button></div></div>
      <p class="lead" style="margin:6px 0 0">To change it for a moment, use <b>Stream</b> under the projection preview: Automatic, Full screen or Hide (${MODK}Alt+1, 2, 3).</p>
    </fieldset>
    <fieldset><legend>Side by side</legend>
      <p class="lead" style="margin:0 0 8px">The slide takes one side of the picture and the camera keeps the other — lyrics use this unless you change it above.</p>
      <div class="ctl-row"><span>Words go</span><div>${seg('stSide', [['right', 'On the right'], ['left', 'On the left']])}</div></div>
      <div class="slider-row"><span>Width</span><input type="range" id="stSideW" min="35" max="60" step="1"><span class="v" id="stSideWV"></span></div>
      <label class="check-row"><input type="checkbox" id="stVmix">Move the camera into the other half in vMix</label>
      <div id="stVmixBox">
        <div class="ctl-row"><span>vMix computer</span><div><input id="stVmixHost" placeholder="IP address, e.g. 192.168.1.20" style="width:210px" spellcheck="false"><span class="muted">port</span><input id="stVmixPort" type="number" min="1" max="65535" style="width:76px"></div></div>
        <div class="ctl-row"><span>Camera inputs</span><div><input id="stVmixIn" placeholder="1  or  Camera 1, Camera 2" style="width:210px" spellcheck="false"><button class="btn" id="stVmixTest">${icon('play')}Test</button><span class="stream-status" id="stVmixState"><span class="led"></span><span class="t"></span></span></div></div>
        <p class="lead" style="margin:4px 0 0">In vMix, turn on <b>Settings → Web Controller</b> (port 8088). Use the input numbers or names of your cameras, separated by commas. Sanctum trims the edges of the camera picture and slides it over, then puts it back when the words go away. Start with the cameras' own zoom, pan and crop at their defaults.</p>
      </div>
    </fieldset>
    <fieldset><legend>Lower third</legend>
      <div class="ctl-row"><span>Style</span><div>${seg('stLook', [['bar', 'Full-width bar'], ['box', 'Box']])}</div></div>
      <div class="ctl-row"><span>Text size</span><div>${seg('stSize', [['s', 'Small'], ['m', 'Medium'], ['l', 'Large']])}</div></div>
      <div class="ctl-row"><span>Position</span><div>${seg('stPlace', [['bottom', 'Bottom'], ['top', 'Top']])}</div></div>
      <div class="ctl-row"><span>Lyrics</span><div>${seg('stLines', [['2', 'Two lines'], ['0', 'As on the projector']])}<span class="muted">long verses and lyrics shrink to fit</span></div></div>
      <div class="ctl-row"><span>Bar colour</span><div class="color-row"><input type="color" id="stBarC"><span class="presets" id="stBarPre">${['#0b1222', '#000000', '#1f2a44', '#3b1f4a', '#123b33', '#5a1e1e']
        .map((c) => `<button class="swatch" data-c="${c}" style="background:${c}" title="${c}"></button>`)
        .join('')}</span></div></div>
      <div class="slider-row"><span>See-through</span><input type="range" id="stBarA" min="20" max="100" step="2"><span class="v" id="stBarAV"></span></div>
    </fieldset>
    <fieldset><legend>Small box</legend>
      <p class="lead" style="margin:0 0 8px">Lyrics or a verse in a box in one corner, so most of the camera picture stays clear. It uses the lower third's colour and see-through. Long ones shrink to fit.</p>
      <div class="ctl-row"><span>Corner</span><div><div class="corner-grid" id="stSmallCorner"><button data-v="tl" title="Top left"></button><button data-v="tr" title="Top right"></button><button data-v="bl" title="Bottom left"></button><button data-v="br" title="Bottom right"></button></div></div></div>
      <div class="slider-row"><span>Width</span><input type="range" id="stSmallW" min="22" max="50" step="1"><span class="v" id="stSmallWV"></span></div>
      <div class="ctl-row"><span>Text size</span><div>${seg('stSmallText', [['s', 'Small'], ['m', 'Medium'], ['l', 'Large']])}</div></div>
    </fieldset>
    <fieldset><legend>Corner picture</legend>
      <div class="ctl-row"><span>Corner</span><div><div class="corner-grid" id="stCorner"><button data-v="tl" title="Top left"></button><button data-v="tr" title="Top right"></button><button data-v="bl" title="Bottom left"></button><button data-v="br" title="Bottom right"></button></div></div></div>
      <div class="slider-row"><span>Size</span><input type="range" id="stPip" min="20" max="60" step="1"><span class="v" id="stPipV"></span></div>
    </fieldset>
    <fieldset><legend>Preview</legend><div class="stream-previews">
      <div><div class="preview stream-pv" id="stPv1"></div><div class="cap">Scripture</div></div>
      <div><div class="preview stream-pv" id="stPv3"></div><div class="cap">Lyrics</div></div>
      <div><div class="preview stream-pv" id="stPv2"></div><div class="cap" id="stPv2Cap"></div></div>
    </div></fieldset>`;
  const pv1 = new StreamView($('#stPv1', p));
  const pv2 = new StreamView($('#stPv2', p));
  const pv3 = new StreamView($('#stPv3', p));
  const set = (patch) => setSetting({ stream: { ...streamCfg(), ...patch } });
  const segs = { stScripture: 'scripture', stLyrics: 'lyrics', stMedia: 'media', stSlides: 'slides', stLook: 'look', stSize: 'size', stPlace: 'place', stCorner: 'corner', stSide: 'side', stSmallCorner: 'smallCorner', stSmallText: 'smallText' };
  for (const [id, key] of Object.entries(segs)) $$(`#${id} button`, p).forEach((b) => (b.onclick = () => set({ [key]: b.dataset.v })));
  $('#stOn', p).onchange = (e) => set({ enabled: e.target.checked });
  $('#stPort', p).onchange = (e) => {
    const v = Math.round(+e.target.value);
    if (v >= 1024 && v <= 65535) set({ port: v });
    else e.target.value = streamCfg().port;
  };
  $('#stPip', p).oninput = (e) => set({ pipSize: +e.target.value });
  $$('#stLines button', p).forEach((b) => (b.onclick = () => set({ lyricLines: +b.dataset.v })));
  $('#stBarC', p).oninput = (e) => set({ barColor: e.target.value });
  $$('#stBarPre .swatch', p).forEach((b) => (b.onclick = () => set({ barColor: b.dataset.c })));
  $('#stBarA', p).oninput = (e) => set({ barOpacity: +e.target.value });
  $('#stAllLower', p).onclick = () => (set({ scripture: 'lower', lyrics: 'lower', lyricLines: 2 }), toast('Lyrics and verses now show as lower thirds on the stream'));
  $('#stAllSmall', p).onclick = () => (set({ scripture: 'small', lyrics: 'small' }), toast('Lyrics and verses now show in a small box on the stream'));
  $('#stSmallW', p).oninput = (e) => set({ smallWidth: +e.target.value });
  $('#stLyrSide', p).onclick = () => (set({ lyrics: 'side' }), toast('Lyrics now go side by side with the camera'));
  $('#stSideW', p).oninput = (e) => set({ sideSize: +e.target.value });
  $('#stVmix', p).onchange = (e) => set({ vmixMove: e.target.checked });
  $('#stVmixHost', p).onchange = (e) => set({ vmixHost: e.target.value.trim() });
  $('#stVmixPort', p).onchange = (e) => set({ vmixPort: clamp(Math.round(+e.target.value) || 8088, 1, 65535) });
  $('#stVmixIn', p).onchange = (e) => set({ vmixInputs: e.target.value.trim() });
  $('#stVmixTest', p).onclick = async () => {
    // Save what was just typed before testing.
    set({ vmixHost: $('#stVmixHost', p).value.trim(), vmixInputs: $('#stVmixIn', p).value.trim(), vmixPort: clamp(Math.round(+$('#stVmixPort', p).value) || 8088, 1, 65535) });
    await saveSettings();
    vmixState = { ok: null, text: 'Moving the camera over and back…' };
    renderVmixState();
    const r = await api.stream.testVmix();
    vmixState = r.ok ? { ok: true, text: 'vMix answered — the camera moved over and back' } : { ok: false, text: r.error };
    renderVmixState();
  };
  const draw = () => {
    const c = streamCfg();
    $('#stOn', p).checked = !!c.enabled;
    if (document.activeElement !== $('#stPort', p)) $('#stPort', p).value = c.port;
    for (const [id, key] of Object.entries(segs)) $$(`#${id} button`, p).forEach((b) => b.classList.toggle('active', b.dataset.v === String(c[key])));
    $('#stPip', p).value = c.pipSize;
    $$('#stLines button', p).forEach((b) => b.classList.toggle('active', +b.dataset.v === +c.lyricLines));
    if (document.activeElement !== $('#stBarC', p)) $('#stBarC', p).value = c.barColor;
    $$('#stBarPre .swatch', p).forEach((b) => b.classList.toggle('active', b.dataset.c === c.barColor));
    $('#stBarA', p).value = c.barOpacity;
    $('#stBarAV', p).textContent = c.barOpacity >= 100 ? 'solid' : 100 - c.barOpacity + '% see-through';
    $('#stPipV', p).textContent = c.pipSize + '%';
    $('#stSmallW', p).value = c.smallWidth;
    $('#stSmallWV', p).textContent = c.smallWidth + '%';
    $('#stSideW', p).value = c.sideSize;
    $('#stSideWV', p).textContent = c.sideSize + '%';
    $('#stVmix', p).checked = !!c.vmixMove;
    $('#stVmixBox', p).classList.toggle('dim', !c.vmixMove);
    for (const [id, key] of [['stVmixHost', 'vmixHost'], ['stVmixPort', 'vmixPort'], ['stVmixIn', 'vmixInputs']]) if (document.activeElement !== $('#' + id, p)) $('#' + id, p).value = c[key] ?? '';
    renderVmixState();
    pv3.update({ state: { content: { ...SAMPLE_LYRIC }, background: bgObj(defaultTheme('song').bg), style: defaultTheme('song').style, streamMode: 'auto' }, settings: S.settings });
    const settings = S.settings;
    const bible = defaultTheme('bible');
    pv1.update({ state: { content: sampleBible(), style: bible.style }, settings });
    const pic = S.lib.media.find((m) => m.type === 'image') || null;
    const slide = S.lib.presentations[0]?.slides[0];
    if (pic || slide) {
      $('#stPv2Cap', p).textContent = pic ? 'Photo' : 'Slide';
      pv2.update({ state: { content: pic ? { kind: 'image', file: pic.file } : { kind: 'slide', file: slide } }, settings });
    } else {
      $('#stPv2Cap', p).textContent = 'Lyrics';
      pv2.update({ state: { content: SAMPLE_LYRIC, style: defaultTheme('song').style }, settings });
    }
    renderStreamStatus();
  };
  settingsRefresh = draw;
  draw();
}
let vmixState = { ok: null, text: '' };
function renderVmixState() {
  const box = $('#stVmixState');
  if (!box) return;
  box.className = 'stream-status' + (vmixState.ok === true ? ' on' : vmixState.ok === false ? ' err' : '');
  $('.t', box).textContent = vmixState.text;
}
api.stream.onVmix((st) => {
  vmixState = st.ok ? { ok: true, text: 'vMix is answering' } : { ok: false, text: st.error };
  renderVmixState();
  if (!st.ok) toast('Side by side: ' + st.error, true, 6000);
});
function renderStreamStatus() {
  const box = $('#stStatus');
  if (!box) return;
  const st = S.stream || {};
  const c = streamCfg();
  box.className = 'stream-status' + (st.running ? ' on' : '') + (st.error ? ' err' : '');
  $('.t', box).textContent = st.error ? st.error : st.running ? (st.clients ? `On — vMix connected (${st.clients})` : 'On — waiting for vMix') : c.enabled ? 'Starting…' : 'Off';
  const urls = $('#stUrls');
  if (!st.running) {
    urls.innerHTML = '';
    return;
  }
  const hosts = st.hosts.length ? st.hosts : ['localhost'];
  const rows = [...hosts.slice(0, 3).map((h) => ['Overlay' + (hosts.length > 1 ? ` (${h})` : ''), `http://${h}:${st.port}/overlay`]), ['Projector copy', `http://${hosts[0]}:${st.port}/full`]];
  if (st.name) rows.push(['Overlay, by name', `http://${st.name}:${st.port}/overlay`], ['Projector copy, by name', `http://${st.name}:${st.port}/full`]);
  rows.push(['Portrait, for phones', `http://${st.name || hosts[0]}:${st.port}/overlay?shape=portrait`]);
  urls.innerHTML =
    rows.map(([what, url]) => `<div class="url-row"><span class="what">${esc(what)}</span><code>${esc(url)}</code><button class="btn" data-copy="${esc(url)}">${icon('copy')}Copy</button></div>`).join('') +
    (st.name ? `<p class="lead" style="margin:6px 0 0">The number address can change when the router restarts, and then vMix goes blank. The <b>by name</b> address stays the same, so once it works in vMix you never need to change it again. Always start it with <b>http://</b>, not https://.</p>` : '');
  $$('[data-copy]', urls).forEach(
    (b) =>
      (b.onclick = () => {
        navigator.clipboard.writeText(b.dataset.copy);
        toast('Address copied — paste it into vMix');
      })
  );
}

function paneVoice(p) {
  p.innerHTML = `
    <p class="lead">Say a Bible reference and Sanctum opens it in the Bible tab, ready to show. It understands English and runs on this computer, so nothing is sent over the internet.</p>
    <fieldset><legend>Speech model</legend>
      <div class="ctl-row"><span>Status</span><div><span id="vStatus">Checking…</span><button class="btn primary hidden" id="vGet">${icon('download')}Download (about 40 MB)</button></div></div>
      <div class="progress hidden" id="vProg"><div></div></div>
    </fieldset>
    <fieldset><legend>Listening</legend>
      <div class="ctl-row"><span>Microphone</span><div><select id="vMic" style="min-width:260px"></select></div></div>
      <label class="check-row"><input type="checkbox" id="vAuto" ${S.settings.voiceAuto ? 'checked' : ''}>Put a verse on screen as soon as it is heard. Otherwise it opens in the Bible tab, and <kbd>Enter</kbd> or <b>Show</b> puts it up.</label>
      <button class="btn" id="vStart">${icon('mic')}<span>${VOICE.on ? 'Stop listening' : 'Start listening'}</span></button> <span class="muted">Shortcut: ${MODK}L</span>
    </fieldset>
    <fieldset><legend>What to say</legend>
      <ul class="tips">
        <li>“John three sixteen”, “Psalm twenty-three”, “Romans eight twenty-eight”</li>
        <li>“First Corinthians thirteen, four to seven”</li>
        <li>“Romans chapter eight verse twenty-eight”</li>
        <li>“Verse seventeen” — another verse in the same chapter</li>
        <li>“Next verse”, “Previous verse”</li>
      </ul>
    </fieldset>`;
  const refresh = async () => {
    const st = await api.voice.status();
    $('#vStatus', p).textContent = st.installed ? 'Installed' : 'Not downloaded yet';
    $('#vGet', p).classList.toggle('hidden', st.installed);
  };
  $('#vGet', p).onclick = async (e) => {
    e.currentTarget.disabled = true;
    $('#vProg', p).classList.remove('hidden');
    const off = api.voice.onProgress((pct) => {
      const bar = $('#vProg div', p);
      if (bar) bar.style.width = (pct < 0 ? 50 : pct) + '%';
    });
    try {
      await api.voice.download();
      toast('Speech model installed');
    } catch (err) {
      toast(cleanErr(err), true, 6000);
    }
    off();
    $('#vProg', p).classList.add('hidden');
    e.currentTarget.disabled = false;
    refresh();
  };
  $('#vAuto', p).onchange = (e) => setSetting({ voiceAuto: e.target.checked });
  $('#vStart', p).onclick = () => (closeModal(), toggleListening());
  const mic = $('#vMic', p);
  navigator.mediaDevices
    .enumerateDevices()
    .then((list) => {
      const mics = list.filter((d) => d.kind === 'audioinput' && d.deviceId !== 'default');
      mic.innerHTML = `<option value="">System default</option>` + mics.map((d, i) => `<option value="${esc(d.deviceId)}">${esc(d.label || 'Microphone ' + (i + 1))}</option>`).join('');
      mic.value = mics.some((d) => d.deviceId === S.settings.voiceMic) ? S.settings.voiceMic : '';
    })
    .catch(() => {});
  mic.onchange = () => {
    setSetting({ voiceMic: mic.value });
    if (VOICE.on) stopListening().then(startListening);
  };
  refresh();
}

function paneBible(p) {
  p.innerHTML = `
    <p class="lead">Free versions download once and then work without internet. For licensed versions (NIV, ESV, NKJV…) import a Zefania or OSIS XML file you are licensed to use.</p>
    <div class="ctl-row" style="grid-template-columns:auto 1fr"><b>On this computer</b><div></div></div>
    <div class="catalog" id="instList" style="margin:4px 0 16px"></div>
    <div style="display:flex;gap:8px;align-items:center;margin-bottom:8px"><b>Download</b><span class="spacer"></span><input id="catFilter" placeholder="Find a version or language" style="width:260px"><button class="btn" id="btnImportBible">${icon('upload')}Import file…</button></div>
    <div class="catalog" id="catList"><div class="empty">Loading the list…</div></div>`;
  $('#btnImportBible', p).onclick = async () => {
    const b = $('#btnImportBible', p);
    try {
      b.disabled = true;
      const r = await api.bible.import();
      if (!r) return;
      const { imported = [], failed = [] } = r;
      if (imported.length) await reloadInstalled();
      const ok = imported.length === 1 ? `Imported ${imported[0].name}` : imported.length ? `Imported ${imported.length} Bibles` : '';
      const bad = failed.length ? `Couldn't import ${failed.map((f) => f.file).join(', ')}: ${failed[0].error}` : '';
      if (bad) toast(ok ? `${ok}. ${bad}` : bad, true, 9000);
      else toast(ok);
    } catch (e) {
      toast(cleanErr(e), true, 7000);
    } finally {
      b.disabled = false;
    }
  };
  $('#catFilter', p).oninput = renderCatalog;
  renderInstalled();
  loadCatalog();
}
function renderInstalled() {
  const box = $('#instList');
  if (!box) return;
  box.innerHTML = S.installed.length ? '' : `<div class="empty"><b>No versions yet</b>Download one below — it takes a few seconds.</div>`;
  S.installed.forEach((b, i) => {
    const row = document.createElement('div');
    row.className = 'row';
    const active = b.abbr === S.trans;
    row.innerHTML = `<span class="abbr">${esc(b.abbr)}</span><div class="n"><b>${esc(b.name)}</b><div class="lic">${esc(b.language || '')}${i < 9 ? ` · Alt+${i + 1}` : ''}</div></div>`;
    row.appendChild(btn(active ? 'In use' : 'Use', active ? 'on' : '', () => setTranslation(b.abbr).then(renderInstalled)));
    const rm = btn('Remove', 'danger', async () => {
      if (!(await confirmDialog({ title: `Remove ${b.name}?`, message: 'It is deleted from this computer. You can download it again any time.', ok: 'Remove', danger: true }))) return;
      await api.bible.remove(b.abbr);
      S.bibles.delete(b.abbr);
      await reloadInstalled();
      renderCatalog();
    });
    row.appendChild(rm);
    box.appendChild(row);
  });
}
async function loadCatalog() {
  if (!catalogCache) {
    try {
      catalogCache = await api.bible.catalog();
    } catch (e) {
      const box = $('#catList');
      if (box) box.innerHTML = `<div class="empty">${esc(cleanErr(e))}</div>`;
      return;
    }
  }
  renderCatalog();
}
const downloading = new Set();
function renderCatalog() {
  const box = $('#catList');
  if (!box || !catalogCache) return;
  const q = ($('#catFilter')?.value || '').trim().toLowerCase();
  const list = catalogCache.filter((t) => !q || t.name.toLowerCase().includes(q) || t.language.toLowerCase().includes(q) || t.abbr.includes(q));
  box.innerHTML = list.length ? '' : '<div class="empty">No version matches that.</div>';
  list.forEach((t) => {
    const row = document.createElement('div');
    row.className = 'row';
    row.dataset.abbr = t.abbr;
    const have = S.installed.some((b) => b.abbr === t.abbr);
    const busy = downloading.has(t.abbr);
    row.innerHTML = `<span class="abbr">${esc(t.abbr)}</span><div class="n"><b>${esc(t.name)}</b><div class="lic">${esc(t.language)}${t.license ? ' · ' + esc(t.license) : ''}</div></div><div class="progress${busy ? '' : ' hidden'}"><div></div></div>`;
    const b = btn(have ? 'Installed' : busy ? 'Downloading…' : 'Download', have ? '' : 'primary', async () => {
      downloading.add(t.abbr);
      renderCatalog();
      try {
        await api.bible.download(t.abbr);
        await reloadInstalled();
        if (S.installed.length === 1) await setTranslation(t.abbr);
        toast(`${t.name} installed`);
      } catch (e) {
        toast(cleanErr(e), true, 6000);
      }
      downloading.delete(t.abbr);
      renderCatalog();
    });
    b.disabled = have || busy;
    row.appendChild(b);
    box.appendChild(row);
  });
}
api.bible.onProgress(({ abbr, pct }) => {
  const bar = $(`#catList .row[data-abbr="${CSS.escape(abbr)}"] .progress div`);
  if (bar) bar.style.width = (pct < 0 ? 50 : pct) + '%';
});

const SHORTCUTS = [
  ['Presenting (as in Holyrics)', null],
  ['F5', 'Start presenting the selected song, verse or presentation'],
  ['Shift+F5', 'Start from the first paragraph (skips the title slide)'],
  ['Click a slide or verse', 'Preview it. Nothing changes on the projector yet.'],
  ['Double-click  Enter', 'Show the slide or verse on the projector'],
  ['→  Space  PageDown', 'Next slide — in the Bible, the next verse, then the next chapter'],
  ['←  PageUp', 'Previous slide / verse'],
  ['F8', 'Show the wallpaper'],
  ['Shift+F8', 'End the presentation and show the wallpaper'],
  ['F9', 'Hide / show the words (the background stays)'],
  ['F10', 'Black screen'],
  ['Esc', 'End the presentation'],
  ['Searching', null],
  [`${MODK}F`, 'Find a song (in the Bible tab: the reference box)'],
  [`${MODK}Shift+F`, 'Find words in the Bible (this book or the whole Bible)'],
  [`${MODK}K`, 'Search everything: songs, a line of lyrics, verse references or words from a verse'],
  [`${MODK}L`, 'Listen: say a verse (“John three sixteen”) and it opens'],
  [`${MODK}Shift+N`, 'Quick slide: type, then ⌘/Ctrl+Enter shows it'],
  ['Bible tab', null],
  ['Type a book name', 'A pop-up opens: lu picks Luke, then it asks for the chapter and the verse. Enter shows it, Esc closes it and nothing changes'],
  [`${MODK}G`, 'Go to a verse (the same pop-up, from any tab)'],
  ['B', 'Change the Bible version'],
  ['Shift / Ctrl + click', 'Select several verses'],
  [`${MODK}Enter`, 'Add the selected verses to the playlist'],
  ['↑ ↓  Enter', 'Preview the next or previous verse, then show it'],
  ['Playlist', null],
  ['↑ ↓  Enter', 'Pick a playlist item, present it'],
  [`${MODK}Z  /  ${isMac ? '⌘Shift+Z' : 'Ctrl+Y'}`, 'Undo / redo playlist changes'],
  ['Extras', null],
  ['`', 'Back to the previous item (lyrics ⇄ scripture)'],
  ['Alt+1…9', 'Switch Bible version while the verse stays on screen'],
  ['1…9', 'Jump to slide 1…9 of the selected song'],
  [`${MODK}1 … ${MODK}4`, 'Songs, Bible, Media, Presentations tabs'],
  [`${MODK}T`, 'Edit themes'],
  [`${MODK}Shift+O`, 'Projector on / off'],
  [`${MODK}Shift+A`, 'Quick announcement on the projector (never on the live stream)'],
  [`${MODK}Shift+M`, 'Message to the stage display'],
  ['Live stream', null],
  [`${MODK}Alt+1`, 'Stream follows the settings (lower third / corner)'],
  [`${MODK}Alt+2`, 'Stream shows the full screen'],
  [`${MODK}Alt+3`, 'Hide everything on the stream'],
  [`${MODK}Shift+L`, 'Light or dark look for this window'],
];
const keysTable = () =>
  `<table class="keys-table">${SHORTCUTS.map(([k, d]) => (d ? `<tr><td>${k.split(/\s{2,}/).map((x) => `<kbd>${esc(x)}</kbd>`).join(' ')}</td><td>${esc(d)}</td></tr>` : `<tr><th colspan="2">${esc(k)}</th></tr>`)).join('')}</table>`;
function paneKeys(p) {
  p.innerHTML = `<p class="lead">The function keys work like Holyrics. They also appear in the Presentation menu.${isMac ? ' On a MacBook, hold <kbd>fn</kbd> with F5 to F10, or turn on “Use F1, F2, etc. keys as standard function keys” in System Settings → Keyboard.' : ''}</p>${keysTable()}`;
}
function openShortcuts() {
  modal({ title: 'Keyboard shortcuts', body: `<p class="lead" style="margin-top:0;color:var(--text-2)">The function keys work like Holyrics. They also appear in the Presentation menu.</p>${keysTable()}`, size: '' });
}
// ---------------------------------------------------------------- updates (GitHub Releases)
S.update = { status: 'idle' };
const UPDATE_TEXT = {
  idle: () => 'Sanctum looks for a new version a little after it starts.',
  checking: () => 'Looking for a new version…',
  none: () => `You have the newest version (${S.update.current}).`,
  available: () => `Sanctum ${S.update.latest} is available. You have ${S.update.current}.`,
  downloading: () => `Downloading Sanctum ${S.update.latest}… ${S.update.progress || 0}%`,
  ready: () => (S.update.manual ? `Sanctum ${S.update.latest} is downloaded. Open it, then drag Sanctum into Applications.` : `Sanctum ${S.update.latest} is ready. It installs when you close Sanctum, or now if you restart.`),
  error: () => 'Could not check for updates. ' + (S.update.error || ''),
};
function renderUpdatePill() {
  const u = S.update;
  const b = $('#btnUpdate');
  const show = ['available', 'downloading', 'ready'].includes(u.status);
  b.classList.toggle('hidden', !show);
  b.classList.toggle('ready', u.status === 'ready');
  $('.lbl', b).textContent = u.status === 'ready' ? 'Update ready' : u.status === 'downloading' ? `Updating ${u.progress || 0}%` : `Update ${u.latest}`;
  b.title = UPDATE_TEXT[u.status]?.() || '';
}
api.updates.onState((st) => {
  const was = S.update;
  S.update = st;
  renderUpdatePill();
  if (st.status === 'available' && was.latest !== st.latest) toast(`Sanctum ${st.latest} is available — Settings → Updates`);
  if (st.status === 'ready' && was.status !== 'ready') toast(st.manual ? `Sanctum ${st.latest} is downloaded — Settings → Updates` : `Sanctum ${st.latest} will install when you close Sanctum`);
  if ($('#uStatus')) settingsRefresh?.();
});
api.updates.get().then((st) => ((S.update = st), renderUpdatePill()));
$('#btnUpdate').onclick = () => openSettings('updates');
function paneUpdates(p) {
  const draw = () => {
    const u = S.update;
    const can = !!u.canInstall; // this copy downloads (and on its own, installs) the new version
    const auto = can && !u.manual;
    const go =
      u.status === 'available'
        ? `<button class="btn primary" id="uGo">${icon('download')}${auto ? 'Download — installs when you close Sanctum' : can ? 'Download the new version' : 'Open the download page'}</button>`
        : u.status === 'ready'
          ? `<button class="btn primary" id="uNow">${icon(auto ? 'redo' : 'folder')}${auto ? 'Restart and install now' : 'Open the installer'}</button>`
          : '';
    const how = auto
      ? 'a downloaded update goes in when you close Sanctum.'
      : can
        ? 'Sanctum downloads the new version, then you drag it into Applications. (This copy is not in a folder it can update itself; in Applications it can.)'
        : 'on this computer you download the new version yourself and install it over the old one.';
    p.innerHTML = `
      <fieldset><legend>Sanctum ${esc(u.current || '')}</legend>
        <div class="upd-status ${esc(u.status)}" id="uStatus"><span class="dot"></span>${esc(UPDATE_TEXT[u.status]?.() || '')}</div>
        ${u.status === 'downloading' ? `<div class="progress upd-bar"><div style="width:${u.progress || 0}%"></div></div>` : ''}
        <div class="row-btns"><button class="btn" id="uCheck" ${u.status === 'checking' || u.status === 'downloading' ? 'disabled' : ''}>${icon('search')}Check now</button>${go}</div>
        ${u.notes && ['available', 'downloading', 'ready'].includes(u.status) ? `<div class="upd-notes"><b>What's new in ${esc(u.latest)}</b>\n${esc(u.notes)}</div>` : ''}
        <label class="check-row" style="margin-top:12px"><input type="checkbox" id="uAuto" ${S.settings.updateCheck !== false ? 'checked' : ''}>Look for a new version when Sanctum starts</label>
        <p class="small muted" style="margin:6px 0 0">Nothing installs or restarts during a service: ${how} Your library stays. Every version is at <button class="link" id="uPage">github.com/NathanGJR/sanctum/releases</button>.</p>
      </fieldset>`;
    $('#uCheck', p).onclick = () => api.updates.check();
    $('#uGo', p) && ($('#uGo', p).onclick = () => api.updates.download());
    $('#uNow', p) && ($('#uNow', p).onclick = async () => (!auto || (await confirmDialog({ title: 'Restart Sanctum now?', message: 'Sanctum closes, installs the new version and opens again. The projector goes dark for a few seconds.', ok: 'Restart and install' }))) && api.updates.install());
    $('#uPage', p).onclick = () => api.updates.page();
    $('#uAuto', p).onchange = (e) => setSetting({ updateCheck: e.target.checked });
  };
  draw();
  settingsRefresh = draw;
}

function paneData(p) {
  p.innerHTML = `
    <fieldset><legend>Backup and moving to another computer</legend>
      <p class="lead">A full backup is one folder with everything: songs, playlists, themes, photos, videos, slides, Bibles and settings. Save it to a USB stick or a shared drive, then restore it on the church computer and Sanctum opens exactly as it is here.</p>
      <div class="row-btns"><button class="btn primary" id="btnFull">${icon('download')}Save a full backup…</button><button class="btn" id="btnRestore">${icon('upload')}Restore a backup…</button></div>
      <p class="small muted" id="bkMsg" style="margin:8px 0 0">Restoring replaces what is in Sanctum on this computer. What was here is kept in a folder beside it, so nothing is lost.</p>
      <div class="row-btns" style="margin-top:10px"><button class="btn" id="btnExport">${icon('download')}Export the song library only (.json)</button><button class="btn" id="btnReveal">${icon('folder')}Open the data folder</button></div>
    </fieldset>
    <fieldset><legend>PowerPoint &amp; Keynote</legend>
      <p class="lead" style="margin:0">Converters found on this computer: <b id="convList">checking…</b>. If none is listed, install the free LibreOffice, or save the presentation as a PDF and import that.</p>
    </fieldset>
    <fieldset><legend>Writing lyrics</legend>
      <ul class="tips"><li>Start each part with a header: <code>[Verse 1]</code>, <code>[Chorus]</code>, <code>[Bridge]</code>.</li><li>A blank line starts a new slide.</li><li>An order like <code>V1 C V2 C B C</code> repeats parts without typing them again.</li><li>Several songs in one (a medley): put each song's name in brackets before its parts, like <code>[Way Maker]</code> then <code>[Verse 1]</code>. The slides are grouped under each name, and the bar above them jumps to any song or part.</li></ul>
    </fieldset>
    <fieldset><legend>Remove Sanctum from this computer</legend>
      <p class="lead" id="unText">Checking…</p>
      <div class="row-btns"><button class="btn danger" id="btnUninstall" disabled>${icon('trash')}Uninstall Sanctum…</button></div>
      <p class="small muted hidden" id="unMsg" style="margin:8px 0 0"></p>
    </fieldset>`;
  $('#btnExport', p).onclick = async () => (await api.backup.export()) && toast('Backup saved');
  const msg = $('#bkMsg', p);
  const restoreNote = msg.textContent;
  $('#btnFull', p).onclick = async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    msg.textContent = 'Saving… big videos can take a minute. You can keep working.';
    try {
      const dest = await api.backup.full();
      msg.textContent = dest ? `Saved to ${dest}` : restoreNote;
      if (dest) toast('Full backup saved');
    } catch (err) {
      msg.textContent = 'The backup could not be saved: ' + err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
    }
    b.disabled = false;
  };
  $('#btnRestore', p).onclick = async () => {
    const ok = await confirmDialog({ title: 'Restore a backup?', message: 'Choose the backup folder next. Sanctum then restarts with the songs, playlists, themes, media and settings from the backup. What is in Sanctum now is kept in a folder beside it.', ok: 'Choose the backup…' });
    if (!ok) return;
    msg.textContent = 'Restoring…';
    const r = await api.backup.restore();
    if (!r) msg.textContent = 'Nothing was restored.';
    else if (r.error) msg.textContent = r.error;
    else msg.textContent = 'Restored. Sanctum is restarting…';
  };
  $('#btnReveal', p).onclick = () => api.revealData();
  bindUninstall(p);
  api.pres.converters().then((c) => {
    const el = $('#convList', p);
    if (el) el.textContent = c.length ? c.join(', ') : 'none';
  });
}

// Windows has a real uninstaller, which asks about the library itself. A Mac has none, so Sanctum moves
// itself (and the library, if asked) to the Trash. A copy that is not installed can't remove itself.
const UNINSTALL_TEXT = {
  uninstaller: 'Closes Sanctum and opens its uninstaller. The uninstaller asks whether to delete your library as well (it is kept unless you tick that box), and removes nothing until you click Uninstall.',
  trash: 'Closes Sanctum and moves it to the Trash. Your library stays unless you choose to delete it too, so it is all still there if you install Sanctum again.',
  none: 'Only an installed copy of Sanctum can remove itself. This one is running straight from its code.',
};
async function bindUninstall(p) {
  const info = await api.uninstall.info();
  const b = $('#btnUninstall', p);
  const msg = $('#unMsg', p);
  if (!b) return;
  $('#unText', p).textContent = UNINSTALL_TEXT[info.how || 'none'];
  b.disabled = !info.can;
  b.onclick = async () => {
    let removeLibrary = false;
    if (info.how === 'trash') {
      const r = await confirmDialog({ title: 'Uninstall Sanctum?', message: 'Sanctum closes and moves to the Trash. Anything in the Trash can be put back until it is emptied. To keep a copy of the library somewhere else, save a full backup first.', check: 'Also delete my library: songs, playlists, themes, photos, videos, slides, Bibles, names and settings', ok: 'Move to the Trash', danger: true, enterOk: false });
      if (!r) return;
      removeLibrary = r.checked;
    } else if (!(await confirmDialog({ title: 'Uninstall Sanctum?', message: 'Sanctum closes and its uninstaller opens. It asks whether to delete your library as well.', ok: 'Close and uninstall', danger: true, enterOk: false }))) return;
    const r = await api.uninstall.run({ removeLibrary });
    msg.classList.remove('hidden');
    msg.textContent = r.error || 'Closing Sanctum…';
  };
}

/** After lyrics are re-split, find the slide that now holds the line that was on screen. */
function remapSlide(old, slides, fallback) {
  if (old.title) return Math.max(0, slides.findIndex((s) => s.title));
  const first = String(old.content.text || '').split('\n')[0];
  let best = -1;
  slides.forEach((s, i) => {
    if (s.title || !String(s.content?.text || '').split('\n').includes(first)) return;
    if (best < 0 || Math.abs(i - fallback) < Math.abs(best - fallback)) best = i;
  });
  return best >= 0 ? best : fallback;
}
async function refreshAfterSettings() {
  for (const k of Object.keys(S.view)) {
    const v = S.view[k];
    if (!v) continue;
    const oldSlide = v.slides[v.cursor];
    v.slides = await buildSlides(v.item);
    v.cursor = oldSlide?.content?.kind === 'text' ? remapSlide(oldSlide, v.slides, v.cursor) : v.cursor;
    v.cursor = clamp(v.cursor, 0, Math.max(0, v.slides.length - 1));
  }
  if (S.live) {
    const old = S.live.slides[S.live.index];
    const shared = Object.values(S.view).find((x) => x?.item === S.live.item);
    const slides = shared ? shared.slides : await buildSlides(S.live.item);
    let idx = S.live.index;
    if (old?.verses) {
      const i = slides.findIndex((s) => s.verses?.includes(old.verses[0]));
      if (i >= 0) idx = i;
    } else if (old?.content?.kind === 'text') idx = remapSlide(old, slides, idx);
    if (slides.length) S.live = { ...S.live, slides, index: clamp(idx, 0, slides.length - 1) };
    else S.live = null;
  }
  renderView('songs');
  renderView('pres');
  renderMedia();
  renderThemeStrip('bible');
  if (S.mode === 'bible') renderBible();
  renderService();
  await pushLive();
}
$('#btnSettings').onclick = () => openSettings();

// ---------------------------------------------------------------- search (lyrics, verses, everything)
/** Lower case, no accents or punctuation: "Amazing grace! How" → "amazing grace how". */
const normTxt = (t) =>
  String(t || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’'`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const queryWords = (q) => normTxt(q).split(' ').filter(Boolean);
// Each typed word must start a word in the text: "so" finds "so" and "soul", not "also".
const hasAll = (n, words) => words.every((w) => (' ' + n).includes(' ' + w));
/** Highlight the typed words: whole words where they appear, otherwise the start of a word. */
function markWords(raw, words) {
  raw = String(raw || '');
  if (!words.length) return esc(raw);
  const ranges = [];
  const escRe = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const w of words) {
    const find = (whole) => {
      const re = new RegExp('(^|[^\\p{L}\\p{N}])(' + escRe(w) + ')' + (whole ? '(?![\\p{L}\\p{N}])' : ''), 'giu');
      let m;
      let found = false;
      while ((m = re.exec(raw))) {
        const at = m.index + m[1].length;
        ranges.push([at, at + m[2].length]);
        found = true;
        if (re.lastIndex === m.index) re.lastIndex++;
      }
      return found;
    };
    if (!find(true)) find(false);
  }
  ranges.sort((x, y) => x[0] - y[0]);
  let out = '';
  let pos = 0;
  for (const [a, z] of ranges) {
    if (a < pos) continue;
    out += esc(raw.slice(pos, a)) + '<mark>' + esc(raw.slice(a, z)) + '</mark>';
    pos = z;
  }
  return out + esc(raw.slice(pos));
}
const songIdx = new Map(); // song.id -> { key, title, lines: [{ raw, n }] }
function songIndex(song) {
  const key = song.title + '\u0000' + song.lyrics + '\u0000' + (song.author || '');
  let e = songIdx.get(song.id);
  if (e && e.key === key) return e;
  const lines = String(song.lyrics || '')
    .split('\n')
    .map((raw) => raw.trim())
    .filter((raw) => raw && !/^\[.*\]$/.test(raw))
    .map((raw) => ({ raw, n: normTxt(raw) }));
  e = { key, title: normTxt(song.title), author: normTxt(song.author), all: lines.map((l) => l.n).join(' '), lines };
  songIdx.set(song.id, e);
  return e;
}
const bibleIdx = new Map(); // abbr -> [{ b, c, v, raw, n }]
function bibleIndex(bible) {
  if (!bible) return [];
  let idx = bibleIdx.get(bible.abbr);
  if (idx) return idx;
  idx = [];
  for (const b of bible.books) b.chapters.forEach((ch, ci) => ch.forEach((raw, vi) => raw && idx.push({ b: b.nr, book: b.name, c: ci + 1, v: vi + 1, raw, n: normTxt(raw) })));
  bibleIdx.set(bible.abbr, idx);
  return idx;
}
/** Verses containing all the words; the exact phrase first. */
function searchVerses(q, { book = null, limit = 300 } = {}) {
  const words = queryWords(q);
  if (!words.length) return [];
  const phrase = words.join(' ');
  const exact = [];
  const rest = [];
  for (const r of bibleIndex(bibleNow())) {
    if (book && r.b !== book) continue;
    if (!hasAll(r.n, words)) continue;
    ((' ' + r.n + ' ').includes(' ' + phrase + ' ') ? exact : rest).push(r);
    if (exact.length >= limit) break;
  }
  return exact.concat(rest).slice(0, limit);
}

/** Everything matching what was typed: a verse reference, the playlist, songs (title, then lyrics), photos and
 *  videos, presentations, and verses containing the words. Used by ⌘K and by the phone remote. */
function searchAll(q, limit = 60) {
  const words = queryWords(q);
  const results = [];
  if (!words.length) return results;
  const bible = bibleNow();
  const ref = bible && /\d/.test(q) ? parseRef(q, bible) : null;
  if (ref && Books.resolve(ref, bible).length)
    results.push({ kind: 'Scripture', label: `${prettyRef(q)} (${S.trans.toUpperCase()})`, item: { type: 'bible', ref: q.replace(/(\d)\s+(\d)/, '$1:$2') } });
  activeService().items.forEach((it) => hasAll(normTxt(itemTitle(it)), words) && results.push({ kind: 'In playlist', label: itemTitle(it), item: it, inService: true }));
  const titled = [];
  const lyric = [];
  S.lib.songs.forEach((song) => {
    const ix = songIndex(song);
    const item = { type: 'song', refId: song.id };
    if (hasAll(ix.title + ' ' + ix.author, words)) titled.push({ kind: 'Song', label: song.title, sub: esc(song.author || firstLyric(song.lyrics)), item });
    else if (hasAll(ix.all, words)) {
      const hit = ix.lines.find((l) => hasAll(l.n, words)) || ix.lines.find((l) => hasAll(l.n, words.slice(0, 1)));
      lyric.push({ kind: 'Lyrics', label: song.title, sub: hit ? markWords(hit.raw, words) : '', line: hit?.raw, item });
    }
  });
  results.push(...titled, ...lyric);
  S.lib.media.forEach((m) => hasAll(normTxt(m.name), words) && results.push({ kind: m.type === 'video' ? 'Video' : 'Photo', label: m.name, item: { type: 'media', refId: m.id } }));
  S.lib.presentations.forEach((p) => hasAll(normTxt(p.name), words) && results.push({ kind: 'Presentation', label: p.name, item: { type: 'presentation', refId: p.id } }));
  if (bible && normTxt(q).length >= 3 && !(ref && words.length <= 3 && /\d/.test(q))) {
    searchVerses(q, { limit: 12 }).forEach((r) =>
      results.push({ kind: 'Verse', label: `${r.book} ${r.c}:${r.v}`, sub: markWords(r.raw, words), verse: r, item: { type: 'bible' } })
    );
  }
  return results.slice(0, limit);
}
/** Show a search result now (or only add it to the playlist). */
async function openResult(r, addOnly) {
  if (!r) return;
  if (r.verse) {
    const ref = `${Books.bookName(r.verse.b)} ${r.verse.c}:${r.verse.v}`;
    if (addOnly) return (S.bibleItem = addToService({ type: 'bible', ref }));
    navBibleTo(ref);
    setMode('bible');
    return projectVerse(r.verse.v);
  }
  if (addOnly) {
    const added = r.inService ? r.item : addToService(r.item);
    return select(added, 'service');
  }
  if (r.item.type === 'bible') {
    navBibleTo(r.item.ref);
    setMode('bible');
    return projectVerse(BV.cursor);
  }
  await select(r.item, r.inService ? 'service' : 'library');
  const v = curView();
  const item = r.inService ? r.item : v?.item || r.item;
  let idx = null;
  if (r.line && v?.item === item) {
    // straight to the slide with that line
    const i = v.slides.findIndex((sl) => !sl.title && String(sl.content?.text || '').split('\n').some((l) => l.trim() === r.line));
    if (i >= 0) idx = i;
  }
  await goLive(item, idx ?? (item.type === 'song' ? 0 : null));
}

function openPalette(initial = '') {
  closePop();
  const root = $('#paletteRoot');
  root.innerHTML = `<div id="paletteBack"><div class="palette"><div class="pal-in">${icon('search')}<input id="palIn" placeholder="Song, a line of lyrics, a verse (rom 8 28) or words from one, photo…" spellcheck="false"><kbd>Esc</kbd></div><ul id="palList"></ul><div class="foot"><span><kbd>↵</kbd> show now</span><span><kbd>${MODK}↵</kbd> add to playlist</span><span><kbd>↑</kbd><kbd>↓</kbd> choose</span></div></div></div>`;
  const inp = $('#palIn');
  inp.value = initial;
  let results = [];
  let sel = 0;
  const close = () => (root.innerHTML = '');
  $('#paletteBack').onmousedown = (e) => {
    if (e.target.id === 'paletteBack') close();
  };
  const run = (r, addOnly) => {
    close();
    if (r?.online != null) return openSongFinder(r.online);
    return openResult(r, addOnly);
  };
  const update = () => {
    const q = inp.value.trim();
    results = queryWords(q).length ? searchAll(q) : activeService().items.map((it) => ({ kind: 'In playlist', label: itemTitle(it), item: it, inService: true }));
    if (queryWords(q).length && !/\d/.test(q)) results.push({ kind: 'Online', label: `Find the song “${q}” online`, online: q, item: { type: 'song' } });
    sel = Math.min(sel, Math.max(0, results.length - 1));
    $('#palList').innerHTML =
      results
        .map(
          (r, i) =>
            `<li class="${i === sel ? 'sel' : ''}" data-i="${i}">${icon(r.online != null ? 'globe' : r.verse ? 'book' : typeIconFor(r.item))}<div class="tw"><div class="t">${esc(r.label)}</div>${r.sub ? `<div class="s">${r.sub}</div>` : ''}</div><span class="k">${esc(r.kind)}</span></li>`
        )
        .join('') || `<li class="none">${q ? 'No matches.' : 'The playlist is empty. Type to search.'}</li>`;
    $$('#palList li[data-i]').forEach((li) => {
      li.onclick = (e) => run(results[+li.dataset.i], e.metaKey || e.ctrlKey);
      li.onmousemove = () => {
        if (sel === +li.dataset.i) return;
        sel = +li.dataset.i;
        $$('#palList li').forEach((x) => x.classList.toggle('sel', x === li));
      };
    });
    $('#palList li.sel')?.scrollIntoView({ block: 'nearest' });
  };
  inp.oninput = () => {
    sel = 0;
    update();
  };
  inp.onkeydown = (e) => {
    if (e.key === 'ArrowDown') {
      sel = Math.min(sel + 1, results.length - 1);
      update();
      e.preventDefault();
    } else if (e.key === 'ArrowUp') {
      sel = Math.max(sel - 1, 0);
      update();
      e.preventDefault();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run(results[sel], e.metaKey || e.ctrlKey);
    } else if (e.key === 'Escape') close();
  };
  update();
  inp.focus();
}
$('#topSearch').onclick = () => openPalette();

// ---------------------------------------------------------------- voice: say a verse and it opens
const NUMS = { zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const ORDINALS = { first: 1, second: 2, third: 3, '1st': 1, '2nd': 2, '3rd': 3 };
const RANGE_WORDS = new Set(['to', 'through', 'thru', 'till', 'until']);
const FILLER = new Set(['chapter', 'chapters', 'verse', 'verses', 'and', 'the', 'at', 'in', 'from']);
const isNumWord = (w) => w != null && (NUMS[w] != null || TENS[w] != null || w === 'hundred' || /^\d+$/.test(w));
/** Reads "one hundred and nineteen", "twenty three", "16"… starting at t[i]. */
function readNumber(t, i) {
  let val = 0;
  let j = i;
  let any = false;
  if (t[j] === 'a' && t[j + 1] === 'hundred') (val = 100), (j += 2), (any = true);
  else if (NUMS[t[j]] > 0 && NUMS[t[j]] < 10 && t[j + 1] === 'hundred') (val = NUMS[t[j]] * 100), (j += 2), (any = true);
  else if (t[j] === 'hundred') (val = 100), j++, (any = true);
  if (any && t[j] === 'and' && isNumWord(t[j + 1]) && t[j + 1] !== 'hundred') j++;
  if (TENS[t[j]] != null) {
    val += TENS[t[j++]];
    any = true;
    if (NUMS[t[j]] > 0 && NUMS[t[j]] < 10) val += NUMS[t[j++]];
  } else if (NUMS[t[j]] != null) {
    val += NUMS[t[j++]];
    any = true;
  } else if (/^\d+$/.test(t[j] || '')) {
    val += +t[j++];
    any = true;
  }
  return any ? { val, next: j } : null;
}
let spokenBooks = null;
function getSpokenBooks() {
  if (spokenBooks) return spokenBooks;
  const list = [];
  const add = (words, nr) => list.push({ w: words.split(' '), nr });
  Books.BOOKS.forEach(([name], i) => add(name.toLowerCase(), i + 1));
  [['psalm', 19], ['song of songs', 22], ['songs of solomon', 22], ['revelations', 66], ['acts of the apostles', 44], ['the revelation', 66]].forEach(([w, nr]) => add(w, nr));
  list.sort((a, b) => b.w.length - a.w.length); // "1 john" before "john"
  return (spokenBooks = list);
}
/** Words the recogniser listens for (anything else is heard as "[unk]"). */
function voiceGrammar() {
  const words = new Set(['[unk]', 'chapter', 'verse', 'verses', 'and', 'to', 'through', 'a', 'hundred', 'first', 'second', 'third', 'next', 'previous', 'back']);
  getSpokenBooks().forEach((b) => b.w.forEach((w) => !/^\d+$/.test(w) && words.add(w)));
  Object.keys(NUMS).forEach((w) => words.add(w));
  Object.keys(TENS).forEach((w) => words.add(w));
  return [...words];
}
/**
 * "first corinthians thirteen four to seven" → { book: 46, chapter: 13, verse: 4, end: 7 }.
 * The last reference in the sentence wins. Also { cmd: 'next' | 'prev' } and { verse } (same chapter).
 * Only full book names count — never "is" (Isaiah) or "am" (Amos) from everyday speech.
 */
function spokenRef(text) {
  const raw = String(text || '').toLowerCase().replace(/-/g, ' ').replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).filter(Boolean);
  const t = [];
  for (let i = 0; i < raw.length; ) {
    const w = raw[i];
    if (ORDINALS[w] && raw[i + 1] && !isNumWord(raw[i + 1])) {
      t.push(String(ORDINALS[w]));
      i++;
      continue;
    }
    const n = readNumber(raw, i);
    if (n) {
      t.push(String(n.val));
      i = n.next;
      continue;
    }
    t.push(RANGE_WORDS.has(w) ? '-' : w);
    i++;
  }
  const num = (x) => /^\d+$/.test(x || '');
  let best = null;
  for (let i = 0; i < t.length; i++) {
    for (const b of getSpokenBooks()) {
      if (!b.w.every((w, k) => t[i + k] === w)) continue;
      let j = i + b.w.length;
      const skip = () => {
        while (j < t.length && FILLER.has(t[j])) j++;
      };
      skip();
      if (!num(t[j])) break;
      const r = { book: b.nr, chapter: +t[j++], at: i };
      skip();
      if (num(t[j])) {
        r.verse = +t[j++];
        if (t[j] === '-') {
          j++;
          skip();
          if (num(t[j])) r.end = +t[j++];
        }
      }
      best = r;
      i = j - 1;
      break;
    }
  }
  if (best) return best;
  const s = t.join(' ');
  if (/\bnext verse\b|^next$/.test(s)) return { cmd: 'next' };
  if (/\b(previous|back) verse\b|\bgo back\b/.test(s)) return { cmd: 'prev' };
  const m = /\bverses? (\d+)(?: - (\d+))?/.exec(s);
  if (m) return { verse: +m[1], end: m[2] ? +m[2] : undefined };
  return null;
}
const refText = (r) => `${Books.bookName(r.book)} ${r.chapter}${r.verse ? ':' + r.verse + (r.end && r.end > r.verse ? '-' + r.end : '') : ''}`;

const VOICE = { on: false, loading: false, model: null, rec: null, ctx: null, stream: null, node: null, pending: null, lastKey: '', heard: '' };
function renderVoice() {
  const bar = $('#voiceBar');
  bar.classList.toggle('hidden', !VOICE.on && !VOICE.loading);
  bar.classList.toggle('loading', VOICE.loading);
  $('#vbState').textContent = VOICE.loading ? 'Loading speech…' : 'Listening';
  $('#btnListen').classList.toggle('on', VOICE.on || VOICE.loading);
  $('.lbl', $('#btnListen')).textContent = VOICE.on ? 'Listening' : 'Listen';
  $('#vbAuto').checked = !!S.settings.voiceAuto;
  $('#vbShow').disabled = !VOICE.pending;
}
function setHeard(text, ref) {
  const box = $('#vbHeard');
  if (ref) box.innerHTML = `Heard <q>${esc(text)}</q> → <b>${esc(ref)}</b>${S.settings.voiceAuto ? '' : ' — press <kbd>Enter</kbd> in the Bible tab or <b>Show</b>'}`;
  else box.innerHTML = `Heard <q>${esc(text)}</q>`;
}
async function voiceHeard(text, final) {
  text = String(text || '').replace(/\[unk\]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return;
  const r = spokenRef(text);
  if (!r) {
    if (final) setHeard(text, null);
    return;
  }
  if (r.cmd) {
    if (!final) return;
    setHeard(text, r.cmd === 'next' ? 'next verse' : 'previous verse');
    const live = liveBibleSlide();
    if (live && S.settings.voiceAuto) return step(r.cmd === 'next' ? 1 : -1);
    const ch = bibleNow()?.books.find((b) => b.nr === BV.book)?.chapters[BV.chapter - 1] || [];
    BV.cursor = clamp(BV.cursor + (r.cmd === 'next' ? 1 : -1), 1, ch.length);
    BV.sel = new Set([BV.cursor]);
    VOICE.pending = `${Books.bookName(BV.book)} ${BV.chapter}:${BV.cursor}`;
    markBible();
    return renderVoice();
  }
  const ref = r.book ? refText(r) : `${Books.bookName(BV.book)} ${BV.chapter}:${r.verse}${r.end ? '-' + r.end : ''}`;
  if (ref !== VOICE.lastKey) {
    if (!navBibleTo(ref)) return final && setHeard(text, null);
    VOICE.lastKey = ref;
    VOICE.pending = ref;
    setHeard(text, prettyRef(ref));
    renderVoice();
  }
  if (final) {
    VOICE.lastKey = '';
    if (S.settings.voiceAuto && r.verse) {
      navBibleTo(VOICE.pending);
      await projectVerse(BV.cursor);
    }
  }
}
function loadScript(src) {
  return new Promise((ok, fail) => {
    const sc = document.createElement('script');
    sc.src = src;
    sc.onload = ok;
    sc.onerror = () => fail(new Error('Could not load ' + src));
    document.head.appendChild(sc);
  });
}
async function startListening() {
  if (VOICE.on || VOICE.loading) return;
  const st = await api.voice.status();
  if (!st.installed) {
    openSettings('voice');
    return toast('Download the speech model first — one time, about 40 MB', false, 4000);
  }
  if (!bibleNow()) return toast('Download a Bible version first', true);
  VOICE.loading = true;
  VOICE.pending = null;
  $('#vbHeard').textContent = 'Say a verse, like “John three sixteen” or “Romans chapter eight verse twenty-eight”.';
  renderVoice();
  try {
    await api.voice.askMic();
    if (!window.Vosk) await loadScript('../../node_modules/vosk-browser/dist/vosk.js');
    if (!VOICE.model) VOICE.model = await Vosk.createModel(st.url, -1);
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { deviceId: S.settings.voiceMic ? { exact: S.settings.voiceMic } : undefined, echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    });
    const ctx = new AudioContext({ sampleRate: 16000 });
    const rec = new VOICE.model.KaldiRecognizer(ctx.sampleRate, JSON.stringify(voiceGrammar()));
    rec.on('result', (m) => voiceHeard(m.result.text, true));
    rec.on('partialresult', (m) => voiceHeard(m.result.partial, false));
    const src = ctx.createMediaStreamSource(stream);
    const node = ctx.createScriptProcessor(2048, 1, 1);
    const level = $('#vbLevel');
    node.onaudioprocess = (e) => {
      try {
        rec.acceptWaveform(e.inputBuffer);
      } catch {}
      const d = e.inputBuffer.getChannelData(0);
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += d[i] * d[i];
      level.style.width = Math.min(100, Math.sqrt(sum / (d.length / 4)) * 400) + '%';
    };
    src.connect(node);
    node.connect(ctx.destination); // silent; needed for the processor to run
    Object.assign(VOICE, { on: true, ctx, stream, rec, node });
  } catch (e) {
    toast('Could not start listening: ' + cleanErr(e), true, 6000);
    await stopListening();
  }
  VOICE.loading = false;
  renderVoice();
}
async function stopListening() {
  const { ctx, stream, rec, node } = VOICE;
  Object.assign(VOICE, { on: false, ctx: null, stream: null, rec: null, node: null, pending: null, lastKey: '' });
  try {
    node && node.disconnect();
    stream && stream.getTracks().forEach((t) => t.stop());
    rec && rec.remove();
    ctx && (await ctx.close());
  } catch {}
  renderVoice();
}
const toggleListening = () => (VOICE.on || VOICE.loading ? stopListening() : startListening());
$('#btnListen').onclick = toggleListening;
$('#vbStop').onclick = stopListening;
$('#vbAuto').onchange = (e) => {
  setSetting({ voiceAuto: e.target.checked });
  renderVoice();
};
$('#vbShow').onclick = async () => {
  if (!VOICE.pending) return;
  navBibleTo(VOICE.pending);
  await projectVerse(BV.cursor);
};

// ---------------------------------------------------------------- menu commands & keyboard
function findSong() {
  closeModal();
  if (S.mode === 'bible') return openVersePop();
  setMode('songs');
  $('#songSearch').focus();
  $('#songSearch').select();
}
// Function keys come from the menu (so they work wherever the focus is); see main.js.
const COMMANDS = {
  findSongOnline: () => openSongFinder(),
  gotoVerse: () => (setMode('bible'), openVersePop()),
  start: () => startPresentation(false),
  startFirst: () => startPresentation(true),
  wallpaper: toggleWall,
  endWallpaper: () => endPresentation(true),
  hideText: () => toggle('clearText'),
  black: () => toggle('black'),
  next: () => step(1),
  prev: () => step(-1),
  back: backToPrevious,
  end: () => endPresentation(true),
  output: toggleOutput,
  newSong: () => openSongEditor(null),
  newText: () => openTextEditor(null),
  importSongs,
  importMedia: importMediaDialog,
  importPres: importPresDialog,
  newSlides: () => newSlidePresentation(),
  exportBackup: async () => (await api.backup.export()) && toast('Backup saved'),
  settings: () => openSettings(),
  'settings:bible': () => openSettings('bible'),
  shortcuts: openShortcuts,
  themes: () => openThemeEditor(),
  undo: () => editCmd('undo'),
  redo: () => editCmd('redo'),
  find: findSong,
  findBible: () => (closeModal(), openBibleSearch()),
  palette: () => ($('#paletteBack') ? ($('#paletteRoot').innerHTML = '') : openPalette()),
  cycleVersion,
  listen: toggleListening,
  'settings:stream': () => openSettings('stream'),
  'stream:auto': () => setStreamMode('auto'),
  'stream:full': () => setStreamMode('full'),
  'stream:off': () => setStreamMode('off'),
  announce: () => openAnnounce(),
  stageMsg: () => openStageMsg(),
  'strap:hide': () => hideStrap(),
  'settings:remote': () => openSettings('remote'),
  'look:toggle': () => {
    const dark = matchMedia('(prefers-color-scheme: dark)').matches;
    setLook(dark ? 'light' : 'dark');
    toast(dark ? 'Light look' : 'Dark look');
  },
  'backup:full': () => openSettings('data'),
  'backup:restore': () => openSettings('data'),
};
function runCommand(name) {
  if (name.startsWith('mode:')) return setMode(name.slice(5));
  if (S.mode === 'main' && self.teamTakes?.(name)) return; // the Main computer tab: keys work the main screen
  return COMMANDS[name]?.();
}
api.onCommand(runCommand);

document.addEventListener('keydown', async (e) => {
  if ($('#paletteBack') || $('#versePopBack')) return;
  if (popOpen()) {
    if (e.key === 'Escape') {
      e.preventDefault();
      closePop();
    }
    return;
  }
  const ae = document.activeElement;
  if (modalOpen()) {
    if (e.key === 'Escape') ae?.tagName === 'TEXTAREA' ? ae.blur() : closeModal();
    return;
  }
  // A key pressed in a box belongs to it, even if the box has just let go of the focus (Enter in the reference box
  // shows the verse itself; the console's Enter would also show the Preview, an older verse).
  const typing = isTyping() || isTextBox(e.target);
  if (ae?.tagName === 'BUTTON' || (ae?.tagName === 'INPUT' && !typing)) ae.blur(); // shortcuts never re-press a clicked button
  if (typing) {
    if (e.key === 'Escape') ae.blur();
    return;
  }
  // Alt+1..9 → Bible version
  if (e.altKey && /^Digit[1-9]$/.test(e.code)) {
    e.preventDefault();
    const b = S.installed[+e.code.slice(5) - 1];
    if (b) setTranslation(b.abbr);
    return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey) {
    if (S.mode === 'main' && e.key === 'Enter' && !e.altKey) self.teamKey?.(e); // add to the main computer's playlist
    if (S.mode === 'bible' && e.key === 'Enter') addBibleSelection();
    return;
  }
  if (/^F\d+$/.test(e.key)) return; // handled by the menu
  if (S.mode === 'main') return self.teamKey?.(e); // the Main computer tab (team-link.js)
  switch (e.key) {
    case 'ArrowRight':
    case ' ':
    case 'PageDown':
      e.preventDefault();
      return step(1);
    case 'ArrowLeft':
    case 'PageUp':
      e.preventDefault();
      return step(-1);
    case 'ArrowDown':
    case 'ArrowUp': {
      e.preventDefault();
      const d = e.key === 'ArrowDown' ? 1 : -1;
      if (S.mode === 'bible' && bibleNow()) {
        const ch = bibleNow().books.find((b) => b.nr === BV.book)?.chapters[BV.chapter - 1] || [];
        BV.cursor = clamp(BV.cursor + d, 1, ch.length);
        BV.sel = new Set([BV.cursor]);
        BV.anchor = BV.cursor;
        markBible();
        return cueVerse();
      }
      const svc = activeService();
      if (!svc.items.length) return;
      let i = svc.items.findIndex((it) => playlistSelected(it));
      i = clamp(i + d, 0, svc.items.length - 1);
      await select(svc.items[i], 'service');
      $$('#serviceList .svc-item')[i]?.scrollIntoView({ block: 'nearest' });
      return;
    }
    case 'Enter': {
      e.preventDefault();
      if (S.cue && modeFor(S.cue.item) === S.mode) return showCue(); // what the Preview shows
      if (S.mode === 'bible') return projectVerse(BV.sel.size > 1 ? Math.min(...BV.sel) : BV.cursor);
      const v = curView();
      if (v) goLive(v.item, v.cursor, v.slides);
      return;
    }
    case 'Escape':
      if (S.mode === 'bible' && BV.searching) return closeBibleSearch();
      return endPresentation(true);
    case '`':
    case '~':
      return backToPrevious();
    case '.': // presentation clickers send "." for a black screen
      e.preventDefault();
      return runCommand('black');
  }
  if (S.mode === 'bible') {
    // Holyrics: B changes the version; typing a book name jumps to it.
    if (e.key === 'b' || e.key === 'B') return cycleVersion();
    if (e.key.length === 1 && /[\p{L}\p{N}]/u.test(e.key)) {
      e.preventDefault();
      openVersePop(e.key); // a pop-up asks for the book, then the chapter, then the verse
    }
    return;
  }
  // Songs: typing finds a line in the open song (a medley, or a choir that goes back to an earlier part).
  if (S.mode === 'songs' && S.view.songs && e.key.length === 1 && /\p{L}/u.test(e.key)) {
    e.preventDefault();
    return openSongFind(e.key);
  }
  if (/^[1-9]$/.test(e.key)) {
    const v = curView();
    const idx = +e.key - 1;
    if (v && idx < v.slides.length) goLive(v.item, idx, v.slides);
  }
});
// Files dropped anywhere else must never replace the console with the file itself.
document.addEventListener('dragover', (e) => {
  if (e.defaultPrevented) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'none';
});
document.addEventListener('drop', (e) => e.preventDefault());
window.addEventListener('blur', () => $('.ctx') && closePop());

// ---------------------------------------------------------------- boot
function renderAll() {
  renderServiceSel();
  renderService();
  renderView('songs');
  renderView('pres');
  renderMedia();
  renderThemeStrip('bible');
  if (S.mode === 'bible') renderBible();
  renderLiveInfo();
}

(async function boot() {
  document.body.classList.add(isMac ? 'mac' : api.platform === 'win32' ? 'win' : 'linux');
  hydrateIcons();
  watchPlatform();
  $('#kbdFind').textContent = MODK + 'F';
  $('#kbdSearch').textContent = MODK + 'K';
  S.lib = await api.lib.get();
  S.settings = await api.settings.get();
  if (migrateThemes()) {
    await api.lib.save(S.lib);
    await saveSettings();
  }
  if (!themeById(S.settings.themeSong)) S.settings.themeSong = S.lib.themes[0].id;
  if (!themeById(S.settings.themeBible)) S.settings.themeBible = S.lib.themes[0].id;
  S.installed = await api.bible.installed();
  S.trans = S.settings.defaultTranslation && S.installed.find((b) => b.abbr === S.settings.defaultTranslation) ? S.settings.defaultTranslation : S.installed[0]?.abbr || null;
  if (S.trans) await getBible(S.trans);
  if (S.settings.secondaryTranslation) await getBible(S.settings.secondaryTranslation);
  if (S.settings.bibleView) {
    BV.book = S.settings.bibleView.book || 43;
    BV.chapter = S.settings.bibleView.chapter || 1;
    BV.cursor = 1;
    BV.sel = new Set([1]);
    BV.anchor = 1;
  }
  S.outputOpen = await api.output.isOpen();
  S.stream = await api.stream.status();
  renderStreamBtn();
  setTimeout(() => watchStreamAddress(S.stream), 4000);
  renderVoice();
  renderOutputBtn();
  await renderDisplays();
  // Slide fonts first, so the first slides never re-flow.
  await Promise.race([Render.preloadFonts(S.lib.themes.map((t) => t.style)), new Promise((r) => setTimeout(r, 800))]);
  renderAll();
  updateToggles();
  pushLive();
  // Build the verse search index while nothing else is happening, so the first search is instant.
  (window.requestIdleCallback || setTimeout)(() => bibleIndex(bibleNow()));
  setTimeout(queueThumbs, 4000); // pictures for photos and videos that do not have one yet
})();
