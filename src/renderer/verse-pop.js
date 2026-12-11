// Go to a verse: a pop-up that asks for the book, then the chapter, then the verse. Typing "lu" picks Luke and asks
// for the chapter; "3" is enough (Luke has 24), so it asks for the verse; Enter shows it. Escape closes it, and
// nothing on the screen or in the Bible tab has changed.
// Also the history of the passages shown (Bible tab → History), which the pop-up lists before anything is typed.
// Uses the console's helpers (S, BV, $, $$, esc, icon, toast, bibleNow, bookName, navBibleTo, projectVerse…).

// ---------------------------------------------------------------- history of the passages shown
const HIST_MAX = 80;
const bibleHistory = () => (S.settings.bibleHistory ||= []);
const histSpan = (h) => `${h.chapter}:${h.from}${h.to > h.from ? '–' + h.to : ''}`;
const histRef = (h) => `${bookName(h.book)} ${histSpan(h)}`;
/** The same passage, as the reference parser reads it ("John 3:16-18"). */
const histParseRef = (h) => `${Books.bookName(h.book)} ${h.chapter}:${h.from}${h.to > h.from ? '-' + h.to : ''}`;
function histWhen(h) {
  const d = new Date(h.t);
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(h.t).setHours(0, 0, 0, 0)) / 864e5);
  if (days === 0) return time;
  if (days === 1) return 'Yesterday ' + time;
  return d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
}
/**
 * A verse went on screen. Going on verse by verse makes one passage (John 3:16–21); coming back to a passage
 * shown earlier moves it to the top and counts it.
 */
function recordBibleHistory(slide, trans) {
  if (!slide?.book || !slide.verses?.length) return;
  const list = bibleHistory();
  const from = Math.min(...slide.verses);
  const to = Math.max(...slide.verses);
  const now = Date.now();
  const same = (h) => h.book === slide.book && h.chapter === slide.chapter;
  const last = list[0];
  if (last && same(last) && now - last.t < 30 * 60e3 && from <= last.to + 1 && to >= last.from - 1) {
    last.from = Math.min(last.from, from);
    last.to = Math.max(last.to, to);
    last.t = now;
    last.trans = trans;
  } else {
    const i = list.findIndex((h) => same(h) && from >= h.from && to <= h.to);
    if (i >= 0) {
      const [h] = list.splice(i, 1);
      Object.assign(h, { t: now, n: (h.n || 1) + 1, trans });
      list.unshift(h);
    } else list.unshift({ book: slide.book, chapter: slide.chapter, from, to, trans, t: now, n: 1 });
  }
  list.length = Math.min(list.length, HIST_MAX);
  clearTimeout(recordBibleHistory.t);
  recordBibleHistory.t = setTimeout(saveSettings, 800);
  histDraw && histDraw();
}
self.recordBibleHistory = recordBibleHistory;
/** Open a passage from the history: in the Bible tab, previewed (show = false), or on the screen. */
async function openHistory(h, show) {
  setMode('bible');
  if (!navBibleTo(histParseRef(h))) return toast(`${histRef(h)} is not in ${S.trans?.toUpperCase() || 'this version'}`, true);
  if (show) return projectVerse(h.from);
  return cueVerse();
}
let histDraw = null;
/** Bible tab → History: every passage shown, newest first. */
function openBibleHistory(anchor) {
  const el = document.createElement('div');
  el.className = 'popover hist-pop';
  histDraw = () => {
    const list = bibleHistory();
    el.innerHTML =
      `<div class="pop-head"><div><div class="pop-title">Passages shown</div><div class="pop-sub">Newest first. Click one to open it here; Show puts it on the screen.</div></div>${list.length ? `<button class="mini" data-clear>${icon('trash')}Clear</button>` : ''}</div>` +
      (list.length
        ? `<div class="hist-list">${list
            .map(
              (h, i) =>
                `<div class="hist-row" data-i="${i}"><button class="hist-open" title="Open it in the Bible tab and preview it"><b>${esc(histRef(h))}</b><span>${esc(histWhen(h))}${h.n > 1 ? ` · shown ${h.n} times` : ''}${h.trans && h.trans !== S.trans ? ' · ' + esc(h.trans.toUpperCase()) : ''}</span></button><button class="btn hist-show" title="Show it on the screen now">${icon('cast')}Show</button></div>`
            )
            .join('')}</div>`
        : `<div class="bgp-empty">Nothing yet. Every passage you put on the screen is listed here, so you can go back to it.</div>`);
    $$('.hist-row', el).forEach((row) => {
      const h = bibleHistory()[+row.dataset.i];
      $('.hist-open', row).onclick = () => (closePop(), openHistory(h, false));
      $('.hist-show', row).onclick = () => (closePop(), openHistory(h, true));
    });
    const clear = $('[data-clear]', el);
    if (clear)
      clear.onclick = () => {
        S.settings.bibleHistory = [];
        saveSettings();
        histDraw();
      };
  };
  histDraw();
  el.style.width = '380px';
  openPop(el, { rect: anchor.getBoundingClientRect(), onClose: () => (histDraw = null) });
}
$('#bHistory').onclick = (e) => openBibleHistory(e.currentTarget);

// ---------------------------------------------------------------- the pop-up
const vpNorm = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[.\s]/g, '');
let VP = null; // while the pop-up is open: { stage, text, book, bookText, chap, sel, list }
const vpOpen = () => !!$('#versePopBack');

/** Books whose name starts with what was typed (a name or abbreviation typed in full comes first). */
function vpCandidates(text) {
  const bible = bibleNow();
  const q = vpNorm(text);
  if (!bible || !q) return [];
  const exact = [];
  const prefix = [];
  for (const b of bible.books) {
    const en = Books.BOOKS[b.nr - 1] || [];
    const names = [b.name, ...en];
    if (names.some((n) => vpNorm(n) === q)) exact.push(b);
    else if ([b.name, en[0], en[1]].some((n) => n && vpNorm(n).startsWith(q))) prefix.push(b);
  }
  return [...exact, ...prefix];
}
const vpBook = () => bibleNow()?.books.find((b) => b.nr === VP.book);
const vpChapterCount = () => vpBook()?.chapters.length || 0;
const vpVerseCount = () => (vpBook()?.chapters[+VP.chap - 1] || []).length;
/** The verses typed so far ("16", "16-18", "16,18"), each one that exists. */
function vpVerses() {
  const n = vpVerseCount();
  const out = [];
  for (const part of VP.text.split(',')) {
    const [a, z] = part.split('-').map((x) => parseInt(x, 10));
    if (!a) continue;
    for (let v = a; v <= (z && z >= a ? z : a); v++) if (v <= n) out.push(v);
  }
  return out;
}

function vpChooseBook(b) {
  VP.book = b.nr;
  VP.bookText = VP.stage === 'book' ? VP.text.trim() : VP.bookText;
  VP.sel = 0;
  if (b.chapters.length === 1) {
    VP.chap = '1';
    VP.stage = 'verse';
  } else {
    VP.chap = '';
    VP.stage = 'chapter';
  }
  VP.text = '';
}
function vpChooseChapter(n) {
  VP.chap = String(n);
  VP.stage = 'verse';
  VP.text = '';
  VP.sel = 0;
}

/** One key typed. */
function vpType(ch) {
  const letter = /[\p{L}]/u.test(ch);
  const digit = /\d/.test(ch);
  const sep = /[\s:.,;]/.test(ch);
  if (VP.stage === 'book') {
    const hasLetters = /[\p{L}]/u.test(VP.text);
    if (digit && !hasLetters) {
      if (!VP.text.trim() && /[1-3]/.test(ch)) VP.text = ch; // 1 John, 2 Kings…
      return;
    }
    if (digit || (sep && hasLetters)) {
      const best = vpCandidates(VP.text)[VP.sel] || vpCandidates(VP.text)[0];
      if (!best) return vpShake();
      vpChooseBook(best);
      if (digit) vpType(ch);
      return;
    }
    if (sep) {
      if (/^[1-3]$/.test(VP.text) && ch === ' ') VP.text += ' ';
      return;
    }
    if (!letter) return;
    VP.text += ch;
    VP.sel = 0;
    const list = vpCandidates(VP.text);
    if (list.length === 1) vpChooseBook(list[0]);
    return;
  }
  if (VP.stage === 'chapter') {
    if (letter) {
      if (VP.text) return;
      // Still spelling the book ("luk" after Luke was picked at "lu"): keep it. Another book: back to the books.
      const typed = VP.bookText + ch;
      const b = vpBook();
      if ([b.name, ...(Books.BOOKS[b.nr - 1] || []).slice(0, 2)].some((n) => vpNorm(n).startsWith(vpNorm(typed)))) {
        VP.bookText = typed;
        return;
      }
      VP.stage = 'book';
      VP.text = VP.bookText;
      VP.book = null;
      return vpType(ch);
    }
    if (digit) {
      const max = vpChapterCount();
      const n = parseInt(VP.text + ch, 10);
      if (!n || n > max) return vpShake(`${bookName(VP.book)} has ${max} chapters`);
      VP.text = String(n);
      if (n * 10 > max) vpChooseChapter(n); // no longer chapter starts with these digits
      return;
    }
    if (sep && VP.text) vpChooseChapter(+VP.text);
    return;
  }
  // verse
  if (digit) {
    const n = vpVerseCount();
    const next = VP.text + ch;
    const last = parseInt(next.split(/[-,]/).pop(), 10);
    if (!last || last > n) return vpShake(`${bookName(VP.book)} ${VP.chap} has ${n} verses`);
    VP.text = next;
    return;
  }
  if ((ch === '-' || ch === ',') && /\d$/.test(VP.text)) VP.text += ch;
}
function vpBack() {
  if (VP.text) {
    VP.text = VP.text.slice(0, -1);
    VP.sel = 0;
    return;
  }
  if (VP.stage === 'verse') {
    if (vpChapterCount() === 1) {
      VP.stage = 'book';
      VP.text = VP.bookText;
      VP.book = null;
      return;
    }
    VP.stage = 'chapter';
    VP.text = VP.chap;
    return;
  }
  if (VP.stage === 'chapter') {
    VP.stage = 'book';
    VP.text = VP.bookText;
    VP.book = null;
  }
}
function vpShake(msg) {
  const box = $('.vpop');
  if (!box) return;
  box.classList.remove('shake');
  void box.offsetWidth;
  box.classList.add('shake');
  if (msg) VP.warn = msg;
}

/** The reference as it stands ("Luke 3:16-18"), with the verse it starts at. */
function vpRef() {
  const vs = vpVerses();
  const spec = VP.text.replace(/[-,]$/, '') || '1';
  return { ref: `${Books.bookName(VP.book)} ${VP.chap}:${vs.length ? spec : '1'}`, first: vs[0] || 1 };
}
/** Enter: show it (how = 'show'), open it in the Bible tab only ('open'), or add it to the playlist ('add'). */
async function vpFinish(how) {
  if (VP.stage === 'book') {
    if (!VP.text.trim()) {
      const h = bibleHistory()[VP.sel];
      if (!h) return;
      closeVersePop();
      return openHistory(h, how === 'show');
    }
    const best = VP.list[VP.sel];
    if (!best) return vpShake();
    vpChooseBook(best);
    return vpDraw();
  }
  if (VP.stage === 'chapter') {
    if (!VP.text) return vpShake('Type the chapter');
    vpChooseChapter(+VP.text);
    return vpDraw();
  }
  const { ref, first } = vpRef();
  closeVersePop();
  setMode('bible');
  if (!navBibleTo(ref)) return toast('Could not find that reference', true);
  if (how === 'add') return addBibleSelection();
  if (how === 'open') return cueVerse();
  return projectVerse(first);
}

function vpDraw() {
  if (!VP) return;
  const inp = $('#vpIn');
  const b = vpBook();
  const bible = bibleNow();
  const warn = VP.warn;
  VP.warn = '';
  // the three steps
  const step = (key, label, value) => `<span class="vp-step${VP.stage === key ? ' on' : value ? ' done' : ''}">${value ? `<b>${esc(value)}</b>` : esc(label)}</span>`;
  $('#vpSteps').innerHTML =
    step('book', 'Book', b ? b.name : '') +
    `<span class="vp-sep">›</span>` +
    step('chapter', 'Chapter', VP.stage === 'verse' ? VP.chap : '') +
    `<span class="vp-sep">›</span>` +
    step('verse', 'Verse', '') +
    `<span class="vp-trans" title="The version it opens in. B in the Bible tab changes it.">${esc((S.trans || '').toUpperCase())}</span>`;
  inp.value = VP.text;
  inp.placeholder = { book: 'Book — type a few letters: lu → Luke', chapter: b ? `Chapter of ${b.name} (1–${b.chapters.length})` : 'Chapter', verse: b ? `Verse of ${b.name} ${VP.chap} (1–${vpVerseCount()}) — 16, or 16-18` : 'Verse' }[VP.stage];
  const body = $('#vpBody');
  if (VP.stage === 'book') {
    if (!VP.text.trim()) {
      const hist = bibleHistory().slice(0, 12);
      VP.list = [];
      VP.sel = Math.min(VP.sel, Math.max(0, hist.length - 1));
      body.innerHTML = hist.length
        ? `<div class="vp-head">Recent passages</div>` +
          hist.map((h, i) => `<div class="vp-row${i === VP.sel ? ' sel' : ''}" data-i="${i}">${icon('clock')}<span class="t">${esc(histRef(h))}</span><span class="k">${esc(histWhen(h))}${h.n > 1 ? ` · ${h.n}×` : ''}</span></div>`).join('')
        : `<div class="vp-empty">Type a book — <b>lu</b> opens Luke, <b>jn 3 16</b> goes straight to John 3:16.</div>`;
      $$('.vp-row', body).forEach((r) => (r.onclick = (e) => ((VP.sel = +r.dataset.i), vpFinish(e.metaKey || e.ctrlKey ? 'add' : e.shiftKey ? 'open' : 'show'))));
    } else {
      VP.list = vpCandidates(VP.text);
      VP.sel = Math.min(VP.sel, Math.max(0, VP.list.length - 1));
      body.innerHTML = VP.list.length
        ? VP.list.map((x, i) => `<div class="vp-row${i === VP.sel ? ' sel' : ''}" data-i="${i}">${icon('book')}<span class="t">${esc(x.name)}</span><span class="k">${x.chapters.length === 1 ? '1 chapter' : x.chapters.length + ' chapters'}</span></div>`).join('')
        : `<div class="vp-empty warn">No book in ${esc((bible?.abbr || '').toUpperCase())} starts with “${esc(VP.text.trim())}”.</div>`;
      $$('.vp-row', body).forEach((r) => (r.onclick = () => (vpChooseBook(VP.list[+r.dataset.i]), vpDraw(), inp.focus())));
    }
  } else if (VP.stage === 'chapter') {
    const n = b.chapters.length;
    const typed = VP.text;
    body.innerHTML = `<div class="vp-grid">${Array.from({ length: n }, (_, i) => `<button class="${typed && String(i + 1).startsWith(typed) ? (String(i + 1) === typed ? 'sel' : 'maybe') : ''}" data-c="${i + 1}">${i + 1}</button>`).join('')}</div>`;
    $$('[data-c]', body).forEach((x) => (x.onclick = () => (vpChooseChapter(+x.dataset.c), vpDraw(), inp.focus())));
    $('.vp-grid .sel', body)?.scrollIntoView({ block: 'nearest' });
  } else {
    const ch = b.chapters[+VP.chap - 1] || [];
    const vs = new Set(vpVerses());
    body.innerHTML = ch.map((t, i) => (t ? `<div class="vp-v${vs.has(i + 1) ? ' sel' : ''}" data-v="${i + 1}"><span class="vn">${i + 1}</span><span class="vt">${esc(t)}</span></div>` : '')).join('');
    $$('.vp-v', body).forEach((r) => (r.onclick = (e) => ((VP.text = r.dataset.v), vpFinish(e.metaKey || e.ctrlKey ? 'add' : e.shiftKey ? 'open' : 'show'))));
    (body.querySelector('.vp-v.sel') || null)?.scrollIntoView({ block: 'center' });
    if (!vs.size) body.scrollTop = 0;
  }
  $('#vpWarn').textContent = warn || '';
  $('#vpWarn').classList.toggle('hidden', !warn);
}

function openVersePop(initial = '') {
  if (!bibleNow()) {
    setMode('bible');
    return toast('Download a Bible version first', true);
  }
  closePop();
  const root = $('#paletteRoot');
  root.innerHTML = `<div id="versePopBack"><div class="palette vpop" role="dialog" aria-label="Go to a verse">
    <div class="vp-steps" id="vpSteps"></div>
    <div class="pal-in">${icon('book')}<input id="vpIn" spellcheck="false" autocomplete="off"><kbd>Esc</kbd></div>
    <div class="vp-warn hidden" id="vpWarn"></div>
    <div class="vp-body" id="vpBody"></div>
    <div class="foot"><span><kbd>↵</kbd> show now</span><span><kbd>⇧↵</kbd> open in the Bible tab</span><span><kbd>${MODK}↵</kbd> add to playlist</span><span><kbd>⌫</kbd> back</span><span><kbd>Esc</kbd> close</span></div>
  </div></div>`;
  VP = { stage: 'book', text: '', book: null, bookText: '', chap: '', sel: 0, list: [], warn: '' };
  const inp = $('#vpIn');
  $('#versePopBack').onmousedown = (e) => {
    if (e.target.id === 'versePopBack') {
      e.preventDefault();
      closeVersePop();
    }
  };
  inp.onkeydown = (e) => {
    e.stopPropagation();
    if (e.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      return closeVersePop();
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      return vpFinish(e.metaKey || e.ctrlKey ? 'add' : e.shiftKey ? 'open' : 'show');
    }
    if (e.key === 'Backspace') {
      e.preventDefault();
      vpBack();
      return vpDraw();
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      if (VP.stage === 'book' && VP.list[VP.sel]) vpChooseBook(VP.list[VP.sel]);
      else if (VP.stage === 'chapter' && VP.text) vpChooseChapter(+VP.text);
      return vpDraw();
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const d = e.key === 'ArrowDown' ? 1 : -1;
      if (VP.stage === 'verse') {
        const cur = vpVerses()[0] || 0;
        VP.text = String(clamp(cur + d, 1, vpVerseCount()));
      } else if (VP.stage === 'chapter') {
        VP.text = String(clamp((+VP.text || 0) + d, 1, vpChapterCount()));
      } else {
        const n = VP.text.trim() ? VP.list.length : Math.min(12, bibleHistory().length);
        VP.sel = clamp(VP.sel + d, 0, Math.max(0, n - 1));
      }
      return vpDraw();
    }
    if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      vpType(e.key);
      return vpDraw();
    }
  };
  // Pasted text, or letters that arrived another way (an accent key): read them one by one.
  inp.onpaste = (e) => {
    e.preventDefault();
    for (const ch of (e.clipboardData.getData('text') || '').slice(0, 60)) vpType(ch);
    vpDraw();
  };
  inp.oninput = () => {
    if (inp.value === VP.text) return;
    const extra = inp.value.startsWith(VP.text) ? inp.value.slice(VP.text.length) : inp.value;
    if (!inp.value.startsWith(VP.text)) VP.text = '';
    for (const ch of extra) vpType(ch);
    vpDraw();
  };
  for (const ch of String(initial)) vpType(ch);
  vpDraw();
  inp.focus();
}
function closeVersePop() {
  VP = null;
  if (vpOpen()) $('#paletteRoot').innerHTML = '';
}
