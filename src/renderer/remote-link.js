// Name captions (preacher, worship leader) on the projector and the stream, and the phone remote.
// Uses the console's helpers (S, api, $, $$, modal, toast, runCommand, goLive…) from operator.js.

// ---------------------------------------------------------------- name captions
const people = () => (S.settings.people ||= []);
const personById = (id) => people().find((p) => p.id === id);
S.strap = null; // { id, name, role } while a caption is up
S.strapShown = new Set(); // automatic captions show once per session
let strapTimer = null;

function showStrap(p, { quiet = false } = {}) {
  if (!p || !p.name) return;
  clearTimeout(strapTimer);
  S.strap = { id: p.id, name: p.name, role: p.role || '' };
  api.stream.strap(S.strap);
  const secs = +streamCfg().strapSecs;
  if (secs > 0) strapTimer = setTimeout(hideStrap, secs * 1000);
  strapChanged();
  if (!quiet) toast(`${strapWhere()}: ${p.name}${secs > 0 ? ` (for ${secs} seconds)` : ''}`);
}
function hideStrap() {
  clearTimeout(strapTimer);
  if (!S.strap) return;
  S.strap = null;
  api.stream.strap(null);
  strapChanged();
}
const strapWhere = () => ({ projector: 'On the projector', stream: 'On the stream' })[streamCfg().strapOn] || 'On the projector and the stream';
/** Names only have somewhere to go when the projector shows them, or the stream is on. */
const namesWork = () => streamCfg().strapOn !== 'stream' || !!S.settings.stream?.enabled;
function toggleStrap(id) {
  if (S.strap && S.strap.id === id) return hideStrap();
  showStrap(personById(id));
}
function strapChanged() {
  updateStreamPv();
  $('#btnNames')?.classList.toggle('on', !!S.strap);
  remoteSync();
}
/** “Show automatically”: the worship leader when the first song goes up, the preacher with the first scripture. */
function autoStrap(item) {
  if (!namesWork()) return;
  const kind = item.type === 'song' ? 'songs' : item.type === 'bible' ? 'bible' : '';
  if (!kind) return;
  const p = people().find((x) => x.auto === kind && x.name && !S.strapShown.has(x.id));
  if (!p) return;
  S.strapShown.add(p.id);
  setTimeout(() => showStrap(p, { quiet: true }), 1200); // once the words have settled in
}

/** The “Names” button under the projection preview. */
function openNamesPop(anchor) {
  const el = document.createElement('div');
  el.className = 'popover names-pop';
  const draw = () => {
    const list = people();
    const where = { projector: 'the projector', stream: 'the stream' }[streamCfg().strapOn] || 'the projector and the stream';
    el.innerHTML = `<div class="pop-head"><div><div class="pop-title">Name caption</div><div class="pop-sub">Shows on ${where} for ${+streamCfg().strapSecs > 0 ? streamCfg().strapSecs + ' seconds' : 'as long as you like'}</div></div><button class="mini" id="npEdit">${icon('edit')}Edit names</button></div>
      ${
        list.length
          ? `<div class="names-list">${list
              .map((p) => `<button class="name-row${S.strap?.id === p.id ? ' on' : ''}" data-id="${esc(p.id)}"><span class="nm"><b>${esc(p.name || 'Unnamed')}</b><span>${esc(p.role || '')}</span></span><span class="go">${S.strap?.id === p.id ? 'Hide' : 'Show'}</span></button>`)
              .join('')}</div>`
          : `<div class="bgp-empty">No names yet. Add the preacher and the worship leader in <b>Edit names</b>.</div>`
      }`;
    $$('.name-row', el).forEach((b) => (b.onclick = () => (toggleStrap(b.dataset.id), draw())));
    $('#npEdit', el).onclick = () => (closePop(), openSettings('names'));
  };
  draw();
  el.style.width = '360px';
  openPop(el, { rect: anchor.getBoundingClientRect() });
}

// ---------------------------------------------------------------- phone remote
function slideSummary(s, max = 160) {
  const c = s.content || {};
  let text = '';
  if (c.kind === 'text') text = String(c.text || '').replace(/[⁣]\d+[⁣]/g, '').replace(/\s*\n\s*/g, '\n').trim();
  else if (c.kind === 'design') text = (c.doc?.els || []).filter((e) => e.type === 'text').map((e) => e.html.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim()).filter(Boolean).join(' · ');
  else if (c.kind === 'image') text = 'Picture';
  else if (c.kind === 'video') text = 'Video';
  else if (c.kind === 'slide') text = 'Slide';
  return { label: s.book ? s.label : s.title ? 'Title' : s.label || '', text: text.slice(0, max) };
}
/** Scripture moves verse to verse and chapter to chapter: name the chapter that is up now. */
function liveTitle(L) {
  const s = L.slides[L.index];
  if (L.item.type === 'bible' && s?.book) return `${bookName(s.book)} ${String(s.label || '').split(':')[0]} (${(L.item.translation || S.trans || '').toUpperCase()})`;
  return itemTitle(L.item);
}
function remoteState() {
  const svc = activeService();
  const L = S.live;
  return {
    service: svc.name,
    items: svc.items.map((it, i) => ({ i, type: it.type, title: itemTitle(it), sub: itemSub(it) })),
    liveItem: L ? svc.items.indexOf(L.item) : -1,
    live: L ? { title: liveTitle(L), type: L.item.type, index: L.index, slides: L.slides.map((s) => slideSummary(s)) } : null,
    next: L ? $('#nextLabel').textContent : '',
    black: !!S.black,
    clear: !!S.clearText,
    wall: !!S.wall,
    people: namesWork() ? people().filter((p) => p.name).map((p) => ({ id: p.id, name: p.name, role: p.role || '' })) : [],
    strap: S.strap?.id || null,
    // For a second computer: what the live stream shows now (auto, full or off), and whether the stream is on.
    streamMode: S.streamMode || 'auto',
    streamOn: !!S.settings.stream?.enabled,
    // A quick announcement on this projector. Only devices with the PIN get this; the stream is sent something else (sendOutput in main.js).
    announce: self.annState?.() || null,
  };
}
let remoteQueued = false;
function remoteSync() {
  self.stageSync?.(); // the stage display follows the same changes
  if (remoteQueued || !S.settings.remote?.enabled) return;
  remoteQueued = true;
  setTimeout(() => {
    remoteQueued = false;
    api.remote.state(remoteState());
  }, 30);
}
api.remote.onCmd(async (m) => {
  switch (m.cmd) {
    case 'next':
    case 'prev':
    case 'black':
    case 'hideText':
    case 'wallpaper':
    case 'end':
    case 'back':
      return runCommand(m.cmd);
    // A second computer: what the live stream shows (Auto follows Settings → Live stream; Full; off hides it)
    case 'stream':
      if (['auto', 'full', 'off'].includes(m.mode) && m.mode !== S.streamMode) setStreamMode(m.mode);
      return;
    case 'slide':
      if (S.live && Number.isInteger(m.index)) return goLive(S.live.item, clamp(m.index, 0, S.live.slides.length - 1), S.live.slides);
      return;
    case 'item': {
      const it = activeService().items[m.i];
      if (!it) return;
      await select(it, 'service', { show: S.mode !== 'bible' || it.type === 'bible' });
      return goLive(it);
    }
    case 'strap':
      return toggleStrap(String(m.id || ''));
    // The phone opens things itself: a search result, a song, slides, a photo or video, or a verse.
    case 'open': {
      const r = remoteSearches.get(+m.sid)?.[+m.i];
      if (!r) return;
      fromPhone(r.label, m.add, remoteWho(m));
      return openResult(r, !!m.add);
    }
    case 'openItem': {
      const id = String(m.refId || '');
      const found = m.type === 'song' ? songById(id) : m.type === 'presentation' ? presById(id) : m.type === 'media' ? S.lib.media.find((x) => x.id === id) : null;
      if (!found) return;
      const item = { type: m.type, refId: id };
      fromPhone(itemTitle(item), m.add, remoteWho(m));
      return openResult({ item }, !!m.add);
    }
    case 'verse': {
      const [b, c, v] = [+m.book, +m.chapter, +m.verse];
      const ch = bibleNow()?.books.find((x) => x.nr === b)?.chapters[c - 1];
      if (!ch || !ch[v - 1]) return;
      fromPhone(`${bookName(b)} ${c}:${v}`, m.add, remoteWho(m));
      return openResult({ verse: { b, c, v } }, !!m.add);
    }
  }
});
const remoteWho = (m) => (m.from ? String(m.from).slice(0, 60) : '');
const fromPhone = (label, add, who) => toast(add ? `Added from ${who || 'the phone'}: ${label}` : `From ${who || 'the phone'}: ${label}`);

// What the phone asks to fill its Open tab: a search, the library lists, the Bible's books and a chapter.
const plainText = (html) => String(html || '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const remoteSearches = new Map(); // search number → its results, for the last few searches
let remoteSeq = 0;
const byLabel = (a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base', numeric: true });
api.remote.onAsk(async (m) => {
  switch (m.q) {
    case 'search': {
      const results = searchAll(String(m.text || '').slice(0, 200), 40);
      const sid = ++remoteSeq;
      remoteSearches.set(sid, results);
      if (remoteSearches.size > 20) remoteSearches.delete(remoteSearches.keys().next().value);
      return { sid, results: results.map((r, i) => ({ i, kind: r.kind, label: r.label, sub: plainText(r.sub).slice(0, 160) })) };
    }
    case 'list': {
      const pick = { songs: [S.lib.songs, 'song'], pres: [S.lib.presentations, 'presentation'], media: [S.lib.media, 'media'] }[m.what];
      if (!pick) return { items: [] };
      const [list, type] = pick;
      return { items: list.map((x) => ({ type, refId: x.id, label: itemTitle({ type, refId: x.id }), sub: itemSub({ type, refId: x.id }) || '' })).sort(byLabel) };
    }
    case 'books': {
      const b = bibleNow();
      if (!b) return { books: [], error: 'No Bible version is installed in Sanctum yet.' };
      return { trans: (S.trans || '').toUpperCase(), books: b.books.map((x) => ({ nr: x.nr, name: x.name, chapters: x.chapters.length })) };
    }
    case 'chapter': {
      const book = bibleNow()?.books.find((x) => x.nr === +m.book);
      const ch = book?.chapters[+m.chapter - 1];
      if (!ch) return { verses: [] };
      return { title: `${book.name} ${+m.chapter}`, trans: (S.trans || '').toUpperCase(), chapters: book.chapters.length, verses: ch.map((text, i) => ({ v: i + 1, text })).filter((x) => x.text) };
    }
  }
  if (m.q === 'announce') return self.annAnswer(m); // a second computer's quick announcement (announce-link.js)
  if (/^team/.test(m.q || '') && self.teamAnswer) return self.teamAnswer(m); // a second computer (team-link.js)
  return {};
});

// ---------------------------------------------------------------- Settings → Names on the stream
function paneNames(p) {
  const AUTO = [['', 'Only when I click'], ['songs', 'When the first song starts'], ['bible', 'With the first scripture']];
  const draw = () => {
    const list = people();
    p.innerHTML = `
      <p class="lead">A name caption — like <b>Pastor James Mensah · Preaching</b> — comes in on the projector and over the camera on the live stream, then goes away by itself. Its look is yours to choose below.</p>
      <fieldset><legend>People</legend>
        <div class="people">${
          list.length
            ? list
                .map(
                  (x, i) => `<div class="person" data-i="${i}">
                <input class="pName" placeholder="Name, e.g. Pastor James Mensah" value="${esc(x.name || '')}" spellcheck="false">
                <input class="pRole" placeholder="Role, e.g. Preaching" value="${esc(x.role || '')}" spellcheck="false">
                <select class="pAuto">${AUTO.map(([v, l]) => `<option value="${v}" ${(x.auto || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
                <button class="btn pShow">${icon('cast')}${S.strap?.id === x.id ? 'Hide' : 'Show now'}</button>
                <button class="mini pDel" title="Remove">${icon('trash')}</button></div>`
                )
                .join('')
            : '<div class="bgp-empty">No names yet.</div>'
        }</div>
        <div class="row-btns"><button class="btn" id="pAdd">${icon('plus')}Add a person</button>
          <button class="btn" id="pAddPreacher">${icon('plus')}Preacher</button><button class="btn" id="pAddLeader">${icon('plus')}Worship leader</button></div>
      </fieldset>
      <fieldset><legend>Caption design</legend>
        <div class="strap-ed">
          <div class="strap-ctl">
            <div class="ctl-row"><span>Show on</span><div>${segHtml('nOn', [['both', 'Projector and stream'], ['projector', 'Projector'], ['stream', 'Stream']])}</div></div>
            <div class="ctl-row"><span>Style</span><div>${segHtml('nLook', STRAP_LOOKS)}</div></div>
            <div class="ctl-row"><span>Where</span><div>${segHtml('nPlace', STRAP_PLACES)}</div></div>
            <div class="ctl-row"><span>Size</span><div>${segHtml('nSize', [['s', 'Small'], ['m', 'Medium'], ['l', 'Large']])}</div></div>
            <div class="ctl-row"><span>Font</span><div><select id="nFont">${FONTS.map((f) => `<option value="${esc(f.css)}">${esc(f.name)}</option>`).join('')}</select></div></div>
            <div class="ctl-row"><span>Box</span><div class="color-row"><input type="color" id="nBg"><label class="check-inline"><input type="checkbox" id="nBgSame">Same as the lower third</label></div></div>
            <div class="slider-row" id="nAlphaRow"><span>Solid</span><input type="range" id="nAlpha" min="0" max="100" step="5"><span class="v" id="nAlphaV"></span></div>
            <div class="ctl-row"><span>Accent</span><div class="color-row"><input type="color" id="nAcc"><label class="check-inline"><input type="checkbox" id="nAccSame">The theme’s accent</label></div></div>
            <div class="ctl-row"><span>Name</span><div class="color-row"><input type="color" id="nText">text colour<label class="check-inline" style="margin-left:14px"><input type="checkbox" id="nCaps">Role in capitals</label></div></div>
            <div class="ctl-row"><span>Comes in</span><div>${segHtml('nAnim', [['wipe', 'Wipe'], ['rise', 'Rise'], ['fade', 'Fade']])}</div></div>
            <div class="slider-row"><span>Stays up for</span><input type="range" id="pSecs" min="0" max="30" step="1" value="${+streamCfg().strapSecs}"><span class="v" id="pSecsV"></span></div>
          </div>
          <div class="strap-pv">
            <div class="preview stream-pv" id="pPv"></div>
            <div class="row-btns"><button class="btn" id="nReplay">${icon('play')}Play it again</button><button class="btn" id="nReset">${icon('undo')}Reset the design</button></div>
            <label class="check-row small"><input type="checkbox" id="nWithBar" ${withBar ? 'checked' : ''}>Preview with a verse in a lower third</label>
            <p class="small muted" style="margin:6px 0 0">Show it from <b>Names</b> under the projection preview, or from the phone remote.</p>
          </div>
        </div>
      </fieldset>`;
    const secsV = () => ($('#pSecsV', p).textContent = +$('#pSecs', p).value ? $('#pSecs', p).value + ' s' : 'until hidden');
    secsV();
    $('#pSecs', p).oninput = (e) => (setSetting({ stream: { ...streamCfg(), strapSecs: +e.target.value } }), secsV());
    bindDesign();
    const save = () => (setSetting({ people: [...list] }), remoteSync());
    $$('.person', p).forEach((row) => {
      const x = list[+row.dataset.i];
      $('.pName', row).onchange = (e) => ((x.name = e.target.value.trim()), save(), preview());
      $('.pRole', row).onchange = (e) => ((x.role = e.target.value.trim()), save(), preview());
      $('.pAuto', row).onchange = (e) => ((x.auto = e.target.value), save());
      $('.pShow', row).onclick = () => {
        x.name = $('.pName', row).value.trim();
        x.role = $('.pRole', row).value.trim();
        save();
        if (!x.name) return toast('Type a name first', true);
        toggleStrap(x.id);
        draw();
      };
      $('.pDel', row).onclick = () => {
        if (S.strap?.id === x.id) hideStrap();
        list.splice(+row.dataset.i, 1);
        save();
        draw();
      };
    });
    const add = (role, auto) => {
      list.push({ id: uid(), name: '', role, auto });
      save();
      draw();
      $$('.pName', p).pop()?.focus();
    };
    $('#pAdd', p).onclick = () => add('', '');
    $('#pAddPreacher', p).onclick = () => add('Preaching', '');
    $('#pAddLeader', p).onclick = () => add('Worship leader', 'songs');
    pv = new StreamView($('#pPv', p));
    preview();
  };
  // ---- the caption's design: every change shows in the preview, and on the stream when a caption is up
  let pv = null;
  let withBar = false;
  const SAMPLE_VERSE = { kind: 'text', style: 'bible', text: 'For God so loved the world, that he gave his only begotten Son.', footer: 'John 3:16 (KJV)' };
  function preview(replay) {
    if (!pv) return;
    const x = people().find((y) => y.name) || { name: 'Pastor James Mensah', role: 'Preaching' };
    const cfg = { ...streamCfg(), scripture: 'lower' };
    const state = withBar ? { content: SAMPLE_VERSE, style: defaultTheme('bible').style } : { content: null };
    const payload = { state, settings: { ...S.settings, stream: cfg }, strap: { name: x.name, role: x.role } };
    if (replay) {
      pv.update({ ...payload, strap: null });
      setTimeout(() => pv.update(payload), 650);
    } else pv.update(payload);
  }
  const setStrap = (patch) => {
    setSetting({ stream: { ...streamCfg(), ...patch } });
    preview();
    updateStreamPv();
    remoteSync();
  };
  function bindDesign() {
    const c = streamCfg();
    const seg = (id, key) => {
      const box = $('#' + id, p);
      const mark = () => $$('button', box).forEach((b) => b.classList.toggle('active', b.dataset.v === String(streamCfg()[key])));
      $$('button', box).forEach((b) => (b.onclick = () => (setStrap({ [key]: b.dataset.v }), mark())));
      mark();
    };
    seg('nOn', 'strapOn');
    seg('nLook', 'strapLook');
    seg('nPlace', 'strapPlace');
    seg('nSize', 'strapSize');
    seg('nAnim', 'strapAnim');
    const font = $('#nFont', p);
    font.value = c.strapFont || fontCss('Montserrat');
    font.onchange = () => setStrap({ strapFont: font.value });
    const bg = $('#nBg', p);
    const bgSame = $('#nBgSame', p);
    const alpha = $('#nAlpha', p);
    const showBg = () => {
      const k = streamCfg();
      bgSame.checked = !k.strapBg;
      bg.value = k.strapBg || k.barColor || '#0b1222';
      alpha.value = k.strapAlpha;
      $('#nAlphaV', p).textContent = alpha.value + '%';
      $('#nAlphaRow', p).classList.toggle('dim', !k.strapBg);
    };
    bg.oninput = () => (setStrap({ strapBg: bg.value }), showBg());
    bgSame.onchange = () => (setStrap({ strapBg: bgSame.checked ? '' : bg.value }), showBg());
    alpha.oninput = () => (setStrap({ strapBg: streamCfg().strapBg || bg.value, strapAlpha: +alpha.value }), showBg());
    showBg();
    const acc = $('#nAcc', p);
    const accSame = $('#nAccSame', p);
    const showAcc = () => {
      const k = streamCfg();
      accSame.checked = !k.strapAccent;
      acc.value = k.strapAccent || defaultTheme('bible').style.accent || '#f2c16b';
    };
    acc.oninput = () => (setStrap({ strapAccent: acc.value }), showAcc());
    accSame.onchange = () => (setStrap({ strapAccent: accSame.checked ? '' : acc.value }), showAcc());
    showAcc();
    const text = $('#nText', p);
    text.value = c.strapText || '#ffffff';
    text.oninput = () => setStrap({ strapText: text.value });
    const caps = $('#nCaps', p);
    caps.checked = c.strapCaps !== false;
    caps.onchange = () => setStrap({ strapCaps: caps.checked });
    $('#nReplay', p).onclick = () => preview(true);
    $('#nReset', p).onclick = () => {
      const D = StreamLayout.DEFAULTS;
      const reset = {};
      Object.keys(D).filter((k) => k.startsWith('strap') && k !== 'strapSecs' && k !== 'strapOn').forEach((k) => (reset[k] = D[k]));
      setStrap(reset);
      draw();
    };
    $('#nWithBar', p).onchange = (e) => ((withBar = e.target.checked), preview());
  }
  settingsRefresh = null;
  draw();
}
const segHtml = (id, opts) => `<div class="seg" id="${id}">${opts.map(([v, l]) => `<button data-v="${v}">${l}</button>`).join('')}</div>`;
const STRAP_LOOKS = [['edge', 'Accent edge'], ['round', 'Rounded'], ['line', 'Underline'], ['duo', 'Two-tone'], ['clean', 'Text only']];
const STRAP_PLACES = [['bl', 'Lower left'], ['bc', 'Lower middle'], ['br', 'Lower right'], ['tl', 'Upper left'], ['tr', 'Upper right']];

// ---------------------------------------------------------------- Settings → Phone remote
function paneRemote(p) {
  const r = () => S.settings.remote || {};
  p.innerHTML = `
    <p class="lead">Let the preacher move through slides and verses from a phone or tablet — no app to install. The phone must be on the same Wi-Fi as this computer.</p>
    <fieldset><legend>Phone remote</legend>
      <label class="check-row"><input type="checkbox" id="rOn">Allow phones to control Sanctum</label>
      <div id="rBox">
        <div class="remote-card">
          <div class="qr" id="rQr"></div>
          <div class="remote-info">
            <div class="k">1 · Open on the phone</div>
            <div class="url" id="rUrl">…</div>
            <div class="k">2 · Type the PIN</div>
            <div class="pin" id="rPin">····</div>
            <div class="row-btns"><button class="btn" id="rCopy">${icon('copy')}Copy address</button><button class="btn" id="rNew">${icon('rotateCcw')}New PIN</button></div>
            <div class="stream-status" id="rState"><span class="led"></span><span class="t"></span></div>
          </div>
        </div>
        <ul class="tips">
          <li>Point the phone's camera at the code, or type the address into its browser. On iPhone, <b>Share → Add to Home Screen</b> makes it one tap next time.</li>
          <li>The remote has big <b>Back</b> and <b>Next</b> buttons, Black, Hide words and Logo, and lists of the slides, the playlist and the names. Swipe the picture to move on.</li>
          <li>A new PIN signs every phone out. Five wrong PINs lock a phone out for a minute.</li>
          <li>A wireless presentation clicker plugged into this computer also works: Page Down / → next, Page Up / ← back, <kbd>.</kbd> black screen.</li>
        </ul>
      </div>
    </fieldset>`;
  const set = (patch) => setSetting({ remote: { ...r(), ...patch } });
  $('#rOn', p).onchange = (e) => set({ enabled: e.target.checked });
  $('#rNew', p).onclick = async () => {
    set({ pin: await api.remote.newPin() });
    toast('New PIN — phones need to type it again');
  };
  $('#rCopy', p).onclick = () => {
    navigator.clipboard.writeText($('#rUrl', p).textContent);
    toast('Address copied');
  };
  let qrFor = '';
  const draw = async () => {
    const on = !!r().enabled;
    $('#rOn', p).checked = on;
    $('#rBox', p).classList.toggle('dim', !on);
    $('#rPin', p).textContent = on ? r().pin : '····';
    const st = S.stream || {};
    const host = (st.hosts && st.hosts[0]) || 'this-computer';
    const url = `http://${host}:${st.port || streamCfg().port}/remote`;
    $('#rUrl', p).textContent = url;
    const box = $('#rState', p);
    box.className = 'stream-status' + (on && st.running ? ' on' : '') + (st.error ? ' err' : '');
    $('.t', box).textContent = st.error || (!on ? 'Off' : !st.running ? 'Starting…' : st.remotes ? `${plural(st.remotes, 'phone')} connected` : 'Ready — waiting for a phone');
    if (on && st.running && qrFor !== url) {
      qrFor = url;
      $('#rQr', p).innerHTML = await api.remote.qr(url);
    } else if (!on) {
      qrFor = '';
      $('#rQr', p).innerHTML = `<div class="qr-off">${icon('smartphone')}</div>`;
    }
    remoteSync();
  };
  settingsRefresh = draw;
  draw();
}
setTimeout(remoteSync, 1500); // the first summary for phones once the library has loaded
