// Slide maker: designed slides (text, pictures, shapes, backgrounds, entrance animations) that can be
// made during the service, and PowerPoint files imported as editable slides.
// Uses the console's helpers (modal, btn, S, saveLib, openBgPicker…) from operator.js.

const sid = () => 'e' + Math.random().toString(36).slice(2, 10);
const F = {
  serif: "'Playfair Display', Georgia, serif",
  lora: "'Lora', Georgia, serif",
  sans: "'Montserrat', 'Helvetica Neue', Arial, sans-serif",
  inter: "'Inter', 'Helvetica Neue', Arial, sans-serif",
  poppins: "'Poppins', 'Helvetica Neue', Arial, sans-serif",
  oswald: "'Oswald', 'Arial Narrow', Arial, sans-serif",
};
const T = (o) => ({ id: sid(), type: 'text', weight: 400, color: '#ffffff', align: 'center', valign: 'middle', lh: 1.2, fit: true, ...o });
const SH = (o) => ({ id: sid(), type: 'shape', shape: 'rect', fill: '#ffffff', ...o });
const IMG = (o) => ({ id: sid(), type: 'image', file: '', fit: 'cover', ...o });

/** Ready-made layouts for new slides. */
const SLIDE_TEMPLATES = [
  {
    id: 'title',
    name: 'Title',
    make: () => ({
      bg: { gradient: true, color: '#0f172a', color2: '#312e81', angle: 135 },
      els: [
        T({ x: 160, y: 300, w: 1600, h: 190, html: 'Sunday Service', font: F.serif, size: 130, weight: 600, anim: 'rise' }),
        SH({ x: 900, y: 512, w: 120, h: 6, fill: '#f5c26b', radius: 3, anim: 'wipe', delay: 250 }),
        T({ x: 160, y: 550, w: 1600, h: 80, html: 'Welcome home', font: F.sans, size: 40, weight: 600, ls: 0.22, upper: true, color: '#cbd5e1', anim: 'fade', delay: 400 }),
      ],
    }),
  },
  {
    id: 'points',
    name: 'Title & points',
    make: () => ({
      bg: { color: '#0f172a' },
      els: [
        T({ x: 140, y: 110, w: 1640, h: 140, html: 'Sermon title', font: F.sans, size: 84, weight: 800, align: 'left', valign: 'bottom', anim: 'left' }),
        SH({ x: 140, y: 276, w: 96, h: 8, fill: '#f5c26b', radius: 4, anim: 'wipe', delay: 200 }),
        T({ x: 140, y: 330, w: 1640, h: 620, html: '<div>• First point</div><div>• Second point</div><div>• Third point</div>', font: F.inter, size: 56, weight: 500, align: 'left', valign: 'top', lh: 1.55, color: '#e2e8f0', anim: 'rise', delay: 350 }),
      ],
    }),
  },
  {
    id: 'big',
    name: 'Big words',
    make: () => ({
      bg: { ref: 'builtin:sunrise', color: '#1a0b2e', dim: 0.1 },
      els: [T({ x: 140, y: 280, w: 1640, h: 520, html: 'He is risen', font: F.oswald, size: 190, weight: 600, upper: true, ls: 0.03, shadow: true, anim: 'zoom' })],
    }),
  },
  {
    id: 'announce',
    name: 'Announcement',
    make: () => ({
      bg: { color: '#111827' },
      els: [
        IMG({ x: 0, y: 0, w: 860, h: 1080, anim: 'fade' }),
        T({ x: 960, y: 300, w: 840, h: 50, html: 'Announcement', font: F.sans, size: 28, weight: 700, ls: 0.3, upper: true, color: '#f59e0b', align: 'left', anim: 'right' }),
        T({ x: 960, y: 360, w: 840, h: 250, html: 'Youth night this Friday', font: F.poppins, size: 84, weight: 700, align: 'left', valign: 'top', lh: 1.1, anim: 'right', delay: 120 }),
        T({ x: 960, y: 640, w: 820, h: 200, html: '7 pm in the main hall<br>Food, games and worship', font: F.inter, size: 40, color: '#cbd5e1', align: 'left', valign: 'top', lh: 1.45, anim: 'fade', delay: 320 }),
      ],
    }),
  },
  {
    id: 'verse',
    name: 'Verse',
    make: () => ({
      bg: { ref: 'builtin:midnight', color: '#0a1126' },
      els: [
        T({ x: 150, y: 90, w: 300, h: 300, html: '“', font: F.serif, size: 360, color: '#f5c26b', opacity: 0.35, align: 'left', valign: 'top', fit: false }),
        T({ x: 220, y: 230, w: 1480, h: 520, html: 'For God so loved the world, that he gave his only begotten Son.', font: F.lora, size: 72, italic: true, lh: 1.35, anim: 'fade' }),
        T({ x: 220, y: 790, w: 1480, h: 70, html: 'John 3:16', font: F.sans, size: 34, weight: 600, ls: 0.2, upper: true, color: '#f5c26b', anim: 'rise', delay: 300 }),
      ],
    }),
  },
  {
    id: 'welcome',
    name: 'Welcome',
    make: () => ({
      bg: { ref: 'builtin:aurora', color: '#04050d', dim: 0.15 },
      els: [
        T({ x: 160, y: 330, w: 1600, h: 230, html: 'Welcome', font: F.serif, size: 170, italic: true, shadow: true, anim: 'blur' }),
        T({ x: 160, y: 590, w: 1600, h: 80, html: 'We’re so glad you’re here', font: F.sans, size: 44, weight: 600, color: '#e0e7ff', anim: 'rise', delay: 350 }),
      ],
    }),
  },
  {
    id: 'picture',
    name: 'Picture & caption',
    make: () => ({
      bg: { color: '#000000' },
      els: [
        IMG({ x: 0, y: 0, w: 1920, h: 1080, anim: 'fade' }),
        SH({ x: 0, y: 640, w: 1920, h: 440, fill: 'rgba(0,0,0,0)', fill2: 'rgba(0,0,0,0.78)', angle: 180 }),
        T({ x: 140, y: 850, w: 1640, h: 130, html: 'Caption', font: F.sans, size: 64, weight: 700, align: 'left', valign: 'bottom', anim: 'rise', delay: 200 }),
      ],
    }),
  },
  { id: 'blank', name: 'Blank', make: () => ({ bg: { color: '#000000' }, els: [] }) },
];
const newSlide = (tid = 'title') => ({ id: sid(), ...(SLIDE_TEMPLATES.find((t) => t.id === tid) || SLIDE_TEMPLATES[0]).make() });
/** The slide as the renderer wants it (library backgrounds resolved). */
const designContent = (doc) => ({ kind: 'design', doc, bgMedia: doc.bg?.ref ? bgObj(doc.bg.ref) : null });

const ANIMS = [
  ['none', 'None'],
  ['fade', 'Fade in'],
  ['rise', 'Rise'],
  ['drop', 'Drop'],
  ['left', 'From the left'],
  ['right', 'From the right'],
  ['zoom', 'Zoom'],
  ['pop', 'Pop'],
  ['blur', 'Soft focus'],
  ['wipe', 'Wipe'],
];

/** Pick a photo or video from the library (with folders), or import one. */
function openMediaPicker({ anchor, title = 'Choose a picture', onPick }) {
  const pop = document.createElement('div');
  pop.className = 'popover bg-picker';
  const rect = anchor.getBoundingClientRect();
  let folder = S.bgPickFolder || '';
  const draw = () => {
    const list = folderById(folder) ? mediaInScope(folder, true) : S.lib.media;
    pop.innerHTML =
      `<div class="pop-head"><div class="pop-title">${esc(title)}</div><button class="mini" data-close>${icon('x')}</button></div>` +
      `<div class="bgp-title"><span>Your photos & videos</span>${folders().length ? `<select class="bgp-folder" data-folder><option value="">All folders</option>${folders().map((f) => `<option value="${f.id}" ${folder === f.id ? 'selected' : ''}>${esc(folderPath(f.id).map((x) => x.name).join(' / '))}</option>`).join('')}</select>` : ''}<button class="link" data-import>Import…</button></div>` +
      `<div class="bg-grid">${list.map((m) => `<button class="bg-tile" data-id="${m.id}" title="${esc(m.name)}">${mediaThumb(m)}<span class="nm">${esc(m.name)}</span></button>`).join('') || '<div class="bgp-empty">Import a photo or video to use it here.</div>'}</div>`;
    $('[data-close]', pop).onclick = closePop;
    $$('.bg-tile', pop).forEach((t) => (t.onclick = () => (closePop(), onPick(mediaById(t.dataset.id)))));
    if ($('[data-folder]', pop)) $('[data-folder]', pop).onchange = (e) => ((folder = S.bgPickFolder = e.target.value), draw());
    $('[data-import]', pop).onclick = async () => {
      const items = await api.media.import();
      if (!items.length) return;
      addMedia(items, true, folderById(folder) ? folder : '');
      closePop();
      onPick(items[0]);
    };
  };
  draw();
  openPop(pop, { rect });
}

// ------------------------------------------------------------------ the editor
const SM = { active: false };

async function newSlidePresentation() {
  prompt2(
    'New slides',
    'New slides',
    async (name) => {
      const p = { id: uid(), name, kind: 'design', slides: [newSlide('title')] };
      S.lib.presentations.push(p);
      saveLib();
      setMode('pres');
      await select({ type: 'presentation', refId: p.id }, 'library');
      openSlideMaker(p, 0);
    },
    'Create'
  );
}

function openSlideMaker(pres, start = 0) {
  if (!pres.slides.length) pres.slides.push(newSlide('title'));
  let cur = clamp(start, 0, pres.slides.length - 1);
  let selId = null;
  let editing = null; // the text element being typed into
  let scale = 0.5;
  const undo = [];
  const redo = [];
  let lastSnap = JSON.stringify(pres.slides);
  const slide = () => pres.slides[cur];
  const selEl = () => slide().els.find((e) => e.id === selId) || null;

  const body = document.createElement('div');
  body.className = 'sm';
  body.innerHTML = `
    <aside class="sm-side">
      <div class="sm-list" id="smList"></div>
      <button class="btn sm-add" id="smAdd">${icon('plus')}New slide</button>
    </aside>
    <section class="sm-main">
      <div class="sm-bar">
        <button class="btn" id="smText" title="Add text (T)">${icon('type')}Text</button>
        <button class="btn" id="smPic" title="Add a picture or video">${icon('image')}Picture</button>
        <button class="btn" id="smShape" title="Add a shape">${icon('square')}Shape</button>
        <span class="tb-sep"></span>
        <button class="mini" id="smFront" title="Bring forward">${icon('front')}</button>
        <button class="mini" id="smBack" title="Send backward">${icon('back')}</button>
        <button class="mini" id="smDup" title="Duplicate (${MODK}D)">${icon('copy')}</button>
        <button class="mini" id="smDel" title="Delete (Delete)">${icon('trash')}</button>
        <span class="spacer"></span>
        <button class="mini" id="smUndo" title="Undo (${MODK}Z)">${icon('undo')}</button>
        <button class="mini" id="smRedo" title="Redo (Ctrl+Y)">${icon('redo')}</button>
        <button class="btn" id="smPlay" title="Play this slide's animations">${icon('play')}Preview</button>
      </div>
      <div class="sm-canvas-wrap" id="smWrap"><div class="sm-canvas" id="smCanvas"><div class="sm-stage" id="smStage"></div><div class="sm-over" id="smOver"></div></div></div>
      <div class="sm-hint" id="smHint">Double-click text to type · drag to move · ${MODK}D duplicates · arrows nudge</div>
    </section>
    <aside class="sm-insp" id="smInsp"></aside>`;
  const showBtn = btn('Show this slide', 'primary', () => showNow(), 'cast');
  const { m, close } = modal({
    title: pres.name,
    body,
    size: 'xwide sm-modal',
    flush: true,
    footer: [btn('Rename…', '', () => prompt2('Rename', pres.name, (n) => ((pres.name = n), saveLib(), ($('header h2', m).textContent = n), renderPres(), renderPresHead()))), spacer(), btn('Done', '', () => close()), showBtn],
    onClose: () => {
      SM.active = false;
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('paste', onPaste);
      finishEdit();
      saveLib();
      refreshPres();
    },
  });
  SM.active = true;
  SM.undo = () => doUndo(false);
  SM.redo = () => doUndo(true);
  const stageEl = $('#smStage', body);
  const over = $('#smOver', body);
  const canvas = $('#smCanvas', body);

  // ---------- changes, undo, live refresh
  let liveTimer;
  function refreshPres() {
    clearTimeout(liveTimer);
    liveTimer = setTimeout(async () => {
      const item = S.view.pres?.item;
      if (item?.refId === pres.id) {
        S.view.pres.slides = await buildSlides(item);
        renderView('pres');
      }
      if (S.live?.item.type === 'presentation' && S.live.item.refId === pres.id) {
        S.live.slides = await buildSlides(S.live.item);
        S.live.index = clamp(S.live.index, 0, S.live.slides.length - 1);
        pushLive();
      }
    }, 250);
  }
  function commit({ thumbs = true } = {}) {
    const snap = JSON.stringify(pres.slides);
    if (snap !== lastSnap) {
      undo.push(lastSnap);
      if (undo.length > 80) undo.shift();
      redo.length = 0;
      lastSnap = snap;
    }
    saveLib();
    draw();
    if (thumbs) drawList();
    refreshPres();
  }
  function doUndo(isRedo) {
    finishEdit(false);
    const from = isRedo ? redo : undo;
    const to = isRedo ? undo : redo;
    if (!from.length) return;
    to.push(JSON.stringify(pres.slides));
    lastSnap = from.pop();
    pres.slides.splice(0, pres.slides.length, ...JSON.parse(lastSnap));
    cur = clamp(cur, 0, pres.slides.length - 1);
    if (!selEl()) selId = null;
    saveLib();
    draw();
    drawList();
    refreshPres();
  }

  // ---------- slide list
  function drawList() {
    const list = $('#smList', body);
    list.innerHTML = '';
    pres.slides.forEach((d, i) => {
      const t = document.createElement('div');
      t.className = 'sm-thumb' + (i === cur ? ' sel' : '');
      t.draggable = true;
      t.innerHTML = `<span class="n">${i + 1}</span><div class="host"></div>`;
      t.onclick = () => go(i);
      t.oncontextmenu = (e) => {
        e.preventDefault();
        ctxMenu(
          [
            { title: 'Slide ' + (i + 1) },
            { label: 'Duplicate slide', icon: 'copy', onClick: () => dupSlide(i) },
            { label: 'Delete slide', icon: 'trash', danger: true, disabled: pres.slides.length < 2, onClick: () => delSlide(i) },
          ],
          { x: e.clientX, y: e.clientY }
        );
      };
      t.ondragstart = (e) => {
        e.dataTransfer.setData('text/x-slide', String(i));
        e.dataTransfer.effectAllowed = 'move';
      };
      t.ondragover = (e) => {
        if (!e.dataTransfer.types.includes('text/x-slide')) return;
        e.preventDefault();
        t.classList.add('drop');
      };
      t.ondragleave = () => t.classList.remove('drop');
      t.ondrop = (e) => {
        e.preventDefault();
        t.classList.remove('drop');
        const from = +e.dataTransfer.getData('text/x-slide');
        if (from === i) return;
        const [moved] = pres.slides.splice(from, 1);
        pres.slides.splice(i, 0, moved);
        cur = i;
        commit();
      };
      list.appendChild(t);
      Render.renderStatic($('.host', t), { content: designContent(d) }, { bgColor: '#000' });
    });
    $('.sm-thumb.sel', list)?.scrollIntoView({ block: 'nearest' });
  }
  function go(i) {
    finishEdit();
    cur = clamp(i, 0, pres.slides.length - 1);
    selId = null;
    draw();
    drawList();
  }
  function dupSlide(i) {
    const copy = JSON.parse(JSON.stringify(pres.slides[i]));
    copy.id = sid();
    copy.els.forEach((e) => (e.id = sid()));
    pres.slides.splice(i + 1, 0, copy);
    cur = i + 1;
    commit();
  }
  async function delSlide(i) {
    if (pres.slides.length < 2) return;
    pres.slides.splice(i, 1);
    cur = clamp(cur > i ? cur - 1 : cur, 0, pres.slides.length - 1);
    selId = null;
    commit();
  }
  $('#smAdd', body).onclick = (e) => {
    const pop = document.createElement('div');
    pop.className = 'popover sm-templates';
    pop.innerHTML = `<div class="pop-head"><div class="pop-title">New slide</div></div><div class="sm-tgrid">${SLIDE_TEMPLATES.map((t) => `<button class="sm-tpl" data-t="${t.id}"><div class="host"></div><span>${esc(t.name)}</span></button>`).join('')}</div>`;
    openPop(pop, { rect: e.currentTarget.getBoundingClientRect(), align: 'start' });
    $$('.sm-tpl', pop).forEach((b) => {
      Render.renderStatic($('.host', b), { content: designContent(newSlide(b.dataset.t)) }, { bgColor: '#000' }, { editing: true });
      b.onclick = () => {
        closePop();
        pres.slides.splice(cur + 1, 0, newSlide(b.dataset.t));
        cur++;
        selId = null;
        commit();
      };
    });
  };

  // ---------- canvas
  function fitCanvas() {
    const wrap = $('#smWrap', body);
    if (!wrap.clientWidth) return;
    scale = Math.min((wrap.clientWidth - 40) / 1920, (wrap.clientHeight - 40) / 1080);
    canvas.style.width = 1920 * scale + 'px';
    canvas.style.height = 1080 * scale + 'px';
    stageEl.style.transform = over.style.transform = `scale(${scale})`;
    over.style.setProperty('--inv', 1 / scale);
  }
  new ResizeObserver(fitCanvas).observe($('#smWrap', body));
  function draw() {
    if (editing) return;
    stageEl.innerHTML = '';
    const d = Render.buildDesign(slide(), { bgMedia: slide().bg?.ref ? bgObj(slide().bg.ref) : null, editing: true });
    stageEl.appendChild(d.node);
    d.fit();
    drawSel();
    drawInsp();
    $('#smUndo', body).disabled = !undo.length;
    $('#smRedo', body).disabled = !redo.length;
  }
  const nodeOf = (id) => stageEl.querySelector(`.d-el[data-id="${id}"]`);
  function drawSel() {
    over.innerHTML = '';
    const e = selEl();
    if (!e) return;
    const box = document.createElement('div');
    box.className = 'sm-selbox' + (editing ? ' editing' : '');
    Object.assign(box.style, { left: e.x + 'px', top: e.y + 'px', width: e.w + 'px', height: e.h + 'px', transform: e.rot ? `rotate(${e.rot}deg)` : '' });
    if (!editing) for (const h of ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']) box.insertAdjacentHTML('beforeend', `<span class="sm-h ${h}" data-h="${h}"></span>`);
    over.appendChild(box);
  }
  const toStage = (ev) => {
    const r = canvas.getBoundingClientRect();
    return { x: (ev.clientX - r.left) / scale, y: (ev.clientY - r.top) / scale };
  };

  // Snap to the slide's middle and edges, and to the other elements.
  function snapLines(skip) {
    const xs = [0, 960, 1920];
    const ys = [0, 540, 1080];
    for (const o of slide().els) {
      if (o.id === skip) continue;
      xs.push(o.x, o.x + o.w / 2, o.x + o.w);
      ys.push(o.y, o.y + o.h / 2, o.y + o.h);
    }
    return { xs, ys };
  }
  function snap(vals, lines, tol) {
    let best = null;
    for (const v of vals) for (const l of lines) if (Math.abs(l - v.at) <= tol && (!best || Math.abs(l - v.at) < Math.abs(best.d))) best = { d: l - v.at, line: l };
    return best;
  }
  function guides(gx, gy) {
    over.querySelectorAll('.sm-guide').forEach((g) => g.remove());
    if (gx != null) over.insertAdjacentHTML('beforeend', `<div class="sm-guide v" style="left:${gx}px"></div>`);
    if (gy != null) over.insertAdjacentHTML('beforeend', `<div class="sm-guide h" style="top:${gy}px"></div>`);
  }

  canvas.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    if (editing && ev.target.closest('[contenteditable="true"]')) return; // typing: let the caret move
    const handle = ev.target.dataset.h;
    const node = ev.target.closest('.d-el');
    if (!handle) {
      finishEdit();
      selId = node ? node.dataset.id : null;
      drawSel();
      drawInsp();
    }
    const e = selEl();
    if (!e) return;
    ev.preventDefault();
    canvas.setPointerCapture(ev.pointerId);
    const p0 = toStage(ev);
    const start = { x: e.x, y: e.y, w: e.w, h: e.h };
    const { xs, ys } = snapLines(e.id);
    const tol = 7 / scale;
    let moved = false;
    const onMove = (mv) => {
      const p = toStage(mv);
      let dx = p.x - p0.x;
      let dy = p.y - p0.y;
      if (!moved && Math.hypot(dx, dy) * scale < 3) return;
      moved = true;
      let gx = null;
      let gy = null;
      if (!handle) {
        let nx = start.x + dx;
        let ny = start.y + dy;
        if (mv.shiftKey) Math.abs(dx) > Math.abs(dy) ? (ny = start.y) : (nx = start.x);
        if (!mv.altKey) {
          const sx = snap([{ at: nx }, { at: nx + e.w / 2 }, { at: nx + e.w }], xs, tol);
          const sy = snap([{ at: ny }, { at: ny + e.h / 2 }, { at: ny + e.h }], ys, tol);
          if (sx) (nx += sx.d), (gx = sx.line);
          if (sy) (ny += sy.d), (gy = sy.line);
        }
        e.x = Math.round(nx);
        e.y = Math.round(ny);
      } else {
        let { x, y, w, h } = start;
        if (handle.includes('e')) w = start.w + dx;
        if (handle.includes('s')) h = start.h + dy;
        if (handle.includes('w')) (x = start.x + dx), (w = start.w - dx);
        if (handle.includes('n')) (y = start.y + dy), (h = start.h - dy);
        if (mv.shiftKey && handle.length === 2) {
          const r = start.w / start.h;
          if (w / h > r) w = h * r;
          else h = w / r;
          if (handle.includes('w')) x = start.x + start.w - w;
          if (handle.includes('n')) y = start.y + start.h - h;
        }
        if (!mv.altKey) {
          if (handle.includes('e')) {
            const s = snap([{ at: x + w }], xs, tol);
            if (s) (w += s.d), (gx = s.line);
          }
          if (handle.includes('w')) {
            const s = snap([{ at: x }], xs, tol);
            if (s) (x += s.d), (w -= s.d), (gx = s.line);
          }
          if (handle.includes('s')) {
            const s = snap([{ at: y + h }], ys, tol);
            if (s) (h += s.d), (gy = s.line);
          }
          if (handle.includes('n')) {
            const s = snap([{ at: y }], ys, tol);
            if (s) (y += s.d), (h -= s.d), (gy = s.line);
          }
        }
        const min = e.type === 'shape' && e.shape === 'line' ? 2 : 20;
        e.x = Math.round(w < min ? (handle.includes('w') ? start.x + start.w - min : x) : x);
        e.y = Math.round(h < min ? (handle.includes('n') ? start.y + start.h - min : y) : y);
        e.w = Math.round(Math.max(min, w));
        e.h = Math.round(Math.max(min, h));
      }
      const n = nodeOf(e.id);
      if (n) Object.assign(n.style, { left: e.x + 'px', top: e.y + 'px', width: e.w + 'px', height: e.h + 'px' });
      const sb = $('.sm-selbox', over);
      if (sb) Object.assign(sb.style, { left: e.x + 'px', top: e.y + 'px', width: e.w + 'px', height: e.h + 'px' });
      guides(gx, gy);
    };
    const onUp = () => {
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      guides(null, null);
      if (moved) commit();
    };
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
  });
  canvas.addEventListener('dblclick', (ev) => {
    const node = ev.target.closest('.d-el');
    const e = node && slide().els.find((x) => x.id === node.dataset.id);
    if (!e) return;
    if (e.type === 'text') startEdit(e);
    else if (e.type === 'image') pickPicture(e, node);
  });

  // ---------- typing into text
  function startEdit(e) {
    finishEdit();
    selId = e.id;
    const node = nodeOf(e.id);
    const tc = node && $('.d-tc', node);
    if (!tc) return;
    editing = { e, tc };
    node.classList.add('sm-editing');
    tc.contentEditable = 'true';
    tc.spellcheck = true;
    document.execCommand('styleWithCSS', false, true);
    tc.focus();
    const r = document.createRange();
    r.selectNodeContents(tc);
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
    drawSel();
    drawInsp();
    $('#smHint', body).textContent = `Typing — ${MODK}B bold · ${MODK}I italic · Esc when done`;
  }
  function finishEdit(save = true) {
    if (!editing) return;
    const { e, tc } = editing;
    editing = null;
    tc.contentEditable = 'false';
    const html = Render.cleanHtml(tc.innerHTML)
      .replace(/^(<br>)+|(<br>)+$/g, '')
      .trim();
    $('#smHint', body).textContent = `Double-click text to type · drag to move · ${MODK}D duplicates · arrows nudge`;
    if (save && html !== (e.html ?? '')) {
      e.html = html;
      delete e.text;
      if (!html.replace(/<[^>]+>/g, '').trim()) slide().els = slide().els.filter((x) => x !== e); // empty text goes away
      commit();
    } else draw();
  }

  // ---------- adding things
  function add(e) {
    slide().els.push(e);
    selId = e.id;
    commit();
  }
  $('#smText', body).onclick = () => {
    const e = T({ x: 360, y: 440, w: 1200, h: 200, html: 'Your words', font: F.sans, size: 80, weight: 700, anim: 'rise' });
    add(e);
    startEdit(e);
  };
  $('#smPic', body).onclick = (ev) =>
    openMediaPicker({
      anchor: ev.currentTarget,
      title: 'Add a picture or video',
      onPick: (mm) => {
        if (!mm) return;
        add(IMG({ x: 460, y: 240, w: 1000, h: 600, file: mm.file, fit: 'cover', radius: 16, shadow: true, anim: 'zoom' }));
      },
    });
  $('#smShape', body).onclick = (ev) =>
    ctxMenu(
      [
        { label: 'Rectangle', icon: 'square', onClick: () => add(SH({ x: 660, y: 390, w: 600, h: 300, fill: '#f5c26b', radius: 0 })) },
        { label: 'Rounded box', icon: 'square', onClick: () => add(SH({ x: 560, y: 340, w: 800, h: 400, fill: 'rgba(0,0,0,0.55)', radius: 28 })) },
        { label: 'Circle', icon: 'circle', onClick: () => add(SH({ x: 810, y: 390, w: 300, h: 300, shape: 'ellipse', fill: '#38bdf8' })) },
        { label: 'Line', icon: 'minus', onClick: () => add(SH({ x: 760, y: 538, w: 400, h: 6, shape: 'line', fill: '#ffffff', strokeW: 6 })) },
      ],
      { anchor: ev.currentTarget }
    );
  function pickPicture(e, anchor) {
    openMediaPicker({
      anchor: anchor || $('#smInsp', body),
      onPick: (mm) => {
        if (!mm) return;
        e.file = mm.file;
        commit();
      },
    });
  }
  function arrange(d) {
    const els = slide().els;
    const i = els.findIndex((x) => x.id === selId);
    const j = clamp(i + d, 0, els.length - 1);
    if (i < 0 || i === j) return;
    [els[i], els[j]] = [els[j], els[i]];
    commit();
  }
  function dupEl() {
    const e = selEl();
    if (!e) return;
    const c = { ...JSON.parse(JSON.stringify(e)), id: sid(), x: e.x + 30, y: e.y + 30 };
    add(c);
  }
  function delEl() {
    if (!selId) return;
    slide().els = slide().els.filter((x) => x.id !== selId);
    selId = null;
    commit();
  }
  $('#smFront', body).onclick = () => arrange(1);
  $('#smBack', body).onclick = () => arrange(-1);
  $('#smDup', body).onclick = dupEl;
  $('#smDel', body).onclick = delEl;
  $('#smUndo', body).onclick = () => doUndo(false);
  $('#smRedo', body).onclick = () => doUndo(true);
  $('#smPlay', body).onclick = () => {
    finishEdit();
    stageEl.innerHTML = '';
    const d = Render.buildDesign(slide(), { animate: true, play: true, bgMedia: slide().bg?.ref ? bgObj(slide().bg.ref) : null });
    stageEl.appendChild(d.node);
    d.fit();
    over.innerHTML = '';
    clearTimeout(SM.playTimer);
    SM.playTimer = setTimeout(draw, 2600);
  };
  async function showNow() {
    finishEdit();
    saveLib();
    const item = S.view.pres?.item?.refId === pres.id ? S.view.pres.item : { type: 'presentation', refId: pres.id };
    await select(item, 'library', { show: false });
    await goLive(S.view.pres.item, cur);
    toast('On screen: slide ' + (cur + 1));
  }

  // ---------- keyboard and clipboard
  let clip = null;
  const CLIP_MARK = '⁣sanctum-slide-element';
  function onCopy(ev) {
    if (!SM.active || editing || isTyping() || !selEl()) return;
    clip = JSON.parse(JSON.stringify(selEl()));
    ev.clipboardData.setData('text/plain', CLIP_MARK);
    ev.preventDefault();
  }
  function onPaste(ev) {
    if (!SM.active || editing || isTyping()) return;
    const text = ev.clipboardData.getData('text/plain');
    ev.preventDefault();
    if (clip && text === CLIP_MARK) return add({ ...JSON.parse(JSON.stringify(clip)), id: sid(), x: clip.x + 30, y: clip.y + 30 });
    if (text && text.trim()) add(T({ x: 260, y: 340, w: 1400, h: 400, html: Render.cleanHtml(esc(text.trim()).replace(/\n/g, '<br>')), font: F.sans, size: 64, weight: 600 }));
  }
  document.addEventListener('copy', onCopy);
  document.addEventListener('paste', onPaste);
  body.addEventListener('keydown', (ev) => {
    if (editing) {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        finishEdit();
      }
      return;
    }
    if (isTyping()) return;
    const e = selEl();
    const mod = ev.metaKey || ev.ctrlKey;
    if (ev.key === 'Escape' && e) {
      ev.stopPropagation();
      selId = null;
      return draw();
    }
    if (mod && ev.key.toLowerCase() === 'd') {
      ev.preventDefault();
      return dupEl();
    }
    if (!e) {
      if (ev.key === 'ArrowDown' || ev.key === 'PageDown') return ev.preventDefault(), go(cur + 1);
      if (ev.key === 'ArrowUp' || ev.key === 'PageUp') return ev.preventDefault(), go(cur - 1);
      if (ev.key === 't' && !mod) return ev.preventDefault(), $('#smText', body).click();
      return;
    }
    if (ev.key === 'Delete' || ev.key === 'Backspace') return ev.preventDefault(), delEl();
    if (ev.key === 'Enter' && e.type === 'text') return ev.preventDefault(), startEdit(e);
    const step = ev.shiftKey ? 10 : 1;
    const mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[ev.key];
    if (mv) {
      ev.preventDefault();
      e.x += mv[0];
      e.y += mv[1];
      commit({ thumbs: false });
      clearTimeout(SM.thumbTimer);
      SM.thumbTimer = setTimeout(drawList, 400);
    }
  });
  body.tabIndex = -1;

  // ---------- inspector
  function drawInsp() {
    const insp = $('#smInsp', body);
    const e = selEl();
    const d = slide();
    const row = (label, html) => `<div class="ctl-row"><span>${label}</span><div>${html}</div></div>`;
    const seg = (key, opts, val) => `<div class="seg" data-seg="${key}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(val) === String(v) ? 'active' : ''}">${l}</button>`).join('')}</div>`;
    const colorVal = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : /^rgba?\(/.test(c || '') ? rgbToHex(c) : '#ffffff');
    const slider = (key, min, max, stepV, val, fmt) => `<div class="slider-row"><span>${fmt[0]}</span><input type="range" data-k="${key}" min="${min}" max="${max}" step="${stepV}" value="${val}"><span class="v">${fmt[1](val)}</span></div>`;
    const animRow = (el) => row('Animation', `<select data-k="anim">${ANIMS.map(([v, l]) => `<option value="${v}" ${(el.anim || 'none') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`) + (el.anim && el.anim !== 'none' ? slider('delay', 0, 2000, 50, el.delay || 0, ['Delay', (v) => (+v ? (v / 1000).toFixed(2) + ' s' : 'none')]) : '');
    const posRows = (el) => `<div class="sm-pos">${['x', 'y', 'w', 'h'].map((k) => `<label><span>${k.toUpperCase()}</span><input type="number" data-k="${k}" value="${Math.round(el[k])}"></label>`).join('')}<label><span>↻</span><input type="number" data-k="rot" value="${el.rot || 0}"></label></div>`;
    if (!e) {
      const bg = d.bg || (d.bg = { color: '#000000' });
      const kind = bg.ref ? 'ref' : bg.image ? 'image' : bg.gradient ? 'gradient' : 'color';
      insp.innerHTML =
        `<div class="sm-sec"><div class="sm-sec-t">Slide ${cur + 1} background</div>` +
        `<div class="seg sm-bgkind" data-bgkind>${[['color', 'Colour'], ['gradient', 'Gradient'], ['ref', 'Picture / moving']].map(([v, l]) => `<button data-v="${v}" class="${kind === v || (kind === 'image' && v === 'ref') ? 'active' : ''}">${l}</button>`).join('')}</div>` +
        (kind === 'color' ? row('Colour', `<input type="color" data-bg="color" value="${colorVal(bg.color)}">`) : '') +
        (kind === 'gradient' ? row('Colours', `<input type="color" data-bg="color" value="${colorVal(bg.color)}"><input type="color" data-bg="color2" value="${colorVal(bg.color2)}">`) + slider('bg-angle', 0, 360, 5, bg.angle ?? 135, ['Angle', (v) => v + '°']) : '') +
        (kind === 'ref' || kind === 'image' ? row('Picture', `<button class="btn" data-bgpick style="justify-content:flex-start"><span class="bg-mini"></span><span>${esc(bg.ref ? bgName(bg.ref) : 'From PowerPoint')}</span></button>`) + slider('bg-dim', 0, 0.9, 0.05, bg.dim || 0, ['Darken', (v) => Math.round(v * 100) + '%']) : '') +
        `</div><div class="sm-sec"><div class="sm-sec-t">Add</div><div class="sm-quick">` +
        `<button class="btn" data-q="text">${icon('type')}Text</button><button class="btn" data-q="pic">${icon('image')}Picture</button><button class="btn" data-q="shape">${icon('square')}Shape</button></div>` +
        `<p class="muted small" style="margin:10px 0 0;line-height:1.5">Click something on the slide to change it. New slides start from a layout — click <b>New slide</b>.</p></div>`;
      if ($('[data-bgpick] .bg-mini', insp)) paintMini($('[data-bgpick] .bg-mini', insp), bg.ref || 'none');
      $$('[data-bgkind] button', insp).forEach(
        (b) =>
          (b.onclick = () => {
            const v = b.dataset.v;
            if (v === 'color') Object.assign(bg, { gradient: false, ref: '', image: bg.image && kind === 'image' ? '' : bg.image });
            if (v === 'gradient') Object.assign(bg, { gradient: true, ref: '', image: '', color2: bg.color2 || '#312e81' });
            if (v === 'ref') return pickBg();
            if (v !== 'ref') delete bg.image;
            commit();
          })
      );
      const pickBg = () =>
        openBgPicker({
          anchor: $('[data-bgkind]', insp),
          title: 'Slide background',
          value: bg.ref || 'none',
          onPick: (ref) => {
            bg.ref = ref === 'none' ? '' : ref;
            if (bg.ref) delete bg.image;
            commit();
          },
        });
      if ($('[data-bgpick]', insp)) $('[data-bgpick]', insp).onclick = pickBg;
      $$('[data-bg]', insp).forEach((i) => (i.oninput = () => ((bg[i.dataset.bg] = i.value), commit({ thumbs: false }))));
      $$('[data-bg]', insp).forEach((i) => (i.onchange = () => drawList()));
      $$('[data-q]', insp).forEach((b) => (b.onclick = (ev) => $({ text: '#smText', pic: '#smPic', shape: '#smShape' }[b.dataset.q], body).dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: ev.clientX, clientY: ev.clientY }))));
      bindSliders(insp, (k, v) => {
        if (k === 'bg-angle') bg.angle = +v;
        if (k === 'bg-dim') bg.dim = +v;
      });
      return;
    }
    let html = '';
    if (e.type === 'text') {
      const f = fontOf(e.font);
      const weights = (f ? f.w : [400, 700]).map((w) => `<option value="${w}" ${+e.weight === w ? 'selected' : ''}>${WEIGHT_NAMES[w] || w}</option>`).join('');
      html =
        `<div class="sm-sec"><div class="sm-sec-t">Text</div>` +
        row('Font', `<select data-k="font">${f ? '' : `<option value="${esc(e.font)}" selected>${esc(String(e.font || '').split(',')[0].replace(/'/g, ''))} (from file)</option>`}${FONTS.map((x) => `<option value="${esc(x.css)}" ${f && f.name === x.name ? 'selected' : ''}>${x.name}</option>`).join('')}</select>`) +
        row('Weight', `<select data-k="weight">${weights}</select><button class="mini${e.italic ? ' on' : ''}" data-toggle="italic" title="Italic"><i>I</i></button><button class="mini${e.upper ? ' on' : ''}" data-toggle="upper" title="Capitals">AA</button>`) +
        row('Size', `<input type="number" data-k="size" value="${Math.round(e.size || 60)}" min="8" max="600" style="width:74px"><label class="chk" title="Make long text smaller so it fits the box"><input type="checkbox" data-check="fit" ${e.fit !== false ? 'checked' : ''}>Shrink to fit</label>`) +
        row('Colour', `<input type="color" data-k="color" value="${colorVal(e.color)}"><label class="chk"><input type="checkbox" data-check="shadow" ${e.shadow ? 'checked' : ''}>Shadow</label>`) +
        row('Align', seg('align', [['left', 'Left'], ['center', 'Centre'], ['right', 'Right']], e.align || 'left')) +
        row('Vertical', seg('valign', [['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']], e.valign || 'middle')) +
        slider('lh', 0.8, 2.2, 0.05, e.lh || 1.2, ['Line height', (v) => (+v).toFixed(2)]) +
        slider('ls', -0.05, 0.4, 0.01, e.ls || 0, ['Spacing', (v) => (+v).toFixed(2)]) +
        row('Box', `<label class="chk"><input type="checkbox" data-check="boxOn" ${e.box ? 'checked' : ''}>Behind text</label>${e.box ? `<input type="color" data-k="box" value="${colorVal(e.box)}">` : ''}`) +
        (e.box ? slider('boxA', 0.1, 1, 0.05, e.boxA ?? 0.6, ['Box opacity', (v) => Math.round(v * 100) + '%']) + slider('pad', 0, 120, 2, typeof e.pad === 'number' ? e.pad : 24, ['Padding', (v) => v + ' px']) : '') +
        `</div>`;
    } else if (e.type === 'image') {
      html =
        `<div class="sm-sec"><div class="sm-sec-t">Picture</div>` +
        row('File', `<button class="btn" data-pick>${icon('image')}${e.file ? 'Replace…' : 'Choose…'}</button>`) +
        row('Fit', seg('fit', [['cover', 'Fill box'], ['contain', 'Whole picture'], ['fill', 'Stretch']], e.fit || 'cover')) +
        slider('radius', 0, 200, 2, e.radius || 0, ['Corners', (v) => v + ' px']) +
        row('', `<label class="chk"><input type="checkbox" data-check="shadow" ${e.shadow ? 'checked' : ''}>Shadow</label>`) +
        `</div>`;
    } else if (e.type === 'shape') {
      html =
        `<div class="sm-sec"><div class="sm-sec-t">Shape</div>` +
        row('Kind', seg('shape', [['rect', 'Box'], ['ellipse', 'Circle'], ['line', 'Line']], e.shape || 'rect')) +
        row('Colour', `<input type="color" data-k="fill" value="${colorVal(e.fill)}">${e.shape !== 'line' ? `<label class="chk"><input type="checkbox" data-check="gradOn" ${e.fill2 ? 'checked' : ''}>Fade to</label>${e.fill2 ? `<input type="color" data-k="fill2" value="${colorVal(e.fill2)}">` : ''}` : ''}`) +
        (e.shape === 'line' ? slider('strokeW', 1, 40, 1, e.strokeW || 6, ['Thickness', (v) => v + ' px']) : '') +
        (e.shape === 'rect' || !e.shape ? slider('radius', 0, 300, 2, e.radius || 0, ['Corners', (v) => v + ' px']) : '') +
        (e.shape !== 'line' ? row('Outline', `<input type="number" data-k="strokeW" value="${e.strokeW || 0}" min="0" max="60" style="width:64px"><input type="color" data-k="stroke" value="${colorVal(e.stroke)}">`) : '') +
        `</div>`;
    }
    html +=
      `<div class="sm-sec"><div class="sm-sec-t">Position</div>${posRows(e)}` +
      slider('opacity', 0.05, 1, 0.05, e.opacity ?? 1, ['Opacity', (v) => Math.round(v * 100) + '%']) +
      `</div><div class="sm-sec"><div class="sm-sec-t">Entrance</div>${animRow(e)}</div>` +
      `<div class="sm-sec sm-actions"><button class="btn" data-a="dup">${icon('copy')}Duplicate</button><button class="btn danger" data-a="del">${icon('trash')}Delete</button></div>`;
    insp.innerHTML = html;
    const set = (k, v, opts) => {
      e[k] = v;
      commit(opts);
    };
    $$('[data-k]', insp).forEach((i) => {
      if (i.type === 'range') return;
      const num = i.type === 'number' || i.dataset.k === 'weight';
      const apply = () => {
        const v = num ? +i.value : i.value;
        if (num && !isFinite(v)) return;
        if (i.dataset.k === 'font') {
          const fnt = fontOf(v);
          if (fnt) e.weight = nearestWeight(fnt, +e.weight || 400);
        }
        set(i.dataset.k, v, { thumbs: false });
      };
      i.oninput = i.type === 'color' ? apply : null;
      i.onchange = () => (apply(), drawList(), i.type !== 'color' && drawInsp());
    });
    $$('[data-seg]', insp).forEach((sg) => $$('button', sg).forEach((b) => (b.onclick = () => set(sg.dataset.seg, b.dataset.v))));
    $$('[data-toggle]', insp).forEach((b) => (b.onclick = () => set(b.dataset.toggle, !e[b.dataset.toggle])));
    $$('[data-check]', insp).forEach(
      (c) =>
        (c.onchange = () => {
          const k = c.dataset.check;
          if (k === 'boxOn') e.box = c.checked ? '#000000' : '';
          else if (k === 'gradOn') e.fill2 = c.checked ? '#000000' : '';
          else if (k === 'fit') e.fit = c.checked;
          else e[k] = c.checked;
          commit();
        })
    );
    bindSliders(insp, (k, v) => (e[k] = +v));
    if ($('[data-pick]', insp)) $('[data-pick]', insp).onclick = (ev) => pickPicture(e, ev.currentTarget);
    if ($('select[data-k="anim"]', insp))
      $('select[data-k="anim"]', insp).onchange = (ev) => {
        e.anim = ev.target.value;
        commit();
        $('#smPlay', body).click();
      };
    $('[data-a="dup"]', insp).onclick = dupEl;
    $('[data-a="del"]', insp).onclick = delEl;
  }
  function bindSliders(root, apply) {
    $$('input[type=range][data-k]', root).forEach((r) => {
      r.oninput = () => {
        apply(r.dataset.k, r.value);
        const v = r.parentElement.querySelector('.v');
        const fmt = {
          lh: (x) => (+x).toFixed(2),
          ls: (x) => (+x).toFixed(2),
          opacity: (x) => Math.round(x * 100) + '%',
          boxA: (x) => Math.round(x * 100) + '%',
          'bg-dim': (x) => Math.round(x * 100) + '%',
          'bg-angle': (x) => x + '°',
          delay: (x) => (+x ? (x / 1000).toFixed(2) + ' s' : 'none'),
        }[r.dataset.k];
        if (v) v.textContent = fmt ? fmt(r.value) : r.value + ' px';
        const n = $('#smStage', body);
        n.innerHTML = '';
        const dd = Render.buildDesign(slide(), { bgMedia: slide().bg?.ref ? bgObj(slide().bg.ref) : null, editing: true });
        n.appendChild(dd.node);
        dd.fit();
      };
      r.onchange = () => commit();
    });
  }

  draw();
  drawList();
  requestAnimationFrame(fitCanvas);
  body.focus();
}

function rgbToHex(c) {
  const m = /rgba?\(([^)]+)\)/.exec(c);
  if (!m) return '#ffffff';
  const [r, g, b] = m[1].split(',').map((x) => parseFloat(x));
  return '#' + [r, g, b].map((v) => Math.round(v || 0).toString(16).padStart(2, '0')).join('');
}
