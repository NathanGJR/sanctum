// Shared slide renderer used by the output window, the live/next previews and thumbnails.
// Everything is laid out on a 1920×1080 canvas and scaled with CSS transforms.
(function () {
  const W = 1920;
  const H = 1080;
  // The stream page is served over the network and fetches files from /data/ instead.
  const MEDIA_BASE = window.SANCTUM_MEDIA_BASE || 'sanctum://data/';
  const mediaUrl = (file) => MEDIA_BASE + file.split('/').map(encodeURIComponent).join('/');

  function el(tag, cls, parent) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  }

  // ------------------------------------------------------------------ built-in backgrounds
  // Motion backgrounds are pure CSS (GPU-friendly transform animations), so they need no files.
  const BUILTINS = {
    aurora: {
      name: 'Aurora',
      motion: true,
      base: 'radial-gradient(ellipse at 50% 100%, #0b1033 0%, #04050d 70%)',
      blobs: [
        { c: 'rgba(45,212,191,.50)', s: 1500, x: -350, y: -450, a: 'sx-drift-a', d: 26 },
        { c: 'rgba(99,102,241,.55)', s: 1700, x: 900, y: 150, a: 'sx-drift-b', d: 32 },
        { c: 'rgba(217,70,239,.28)', s: 1200, x: 380, y: 280, a: 'sx-drift-c', d: 38 },
      ],
    },
    glow: {
      name: 'Golden Glow',
      motion: true,
      base: 'radial-gradient(ellipse at 50% 60%, #1c1007 0%, #070403 75%)',
      blobs: [
        { c: 'rgba(245,158,11,.42)', s: 1300, x: 260, y: 180, a: 'sx-breathe', d: 12 },
        { c: 'rgba(234,88,12,.34)', s: 1500, x: 950, y: -320, a: 'sx-drift-b', d: 30 },
        { c: 'rgba(253,224,71,.18)', s: 1000, x: -260, y: 480, a: 'sx-drift-a', d: 24 },
      ],
    },
    bokeh: { name: 'Bokeh', motion: true, base: 'radial-gradient(ellipse at 50% 115%, #2a1b5e 0%, #0c0a1f 55%, #05040c 100%)', dots: 24 },
    rays: { name: 'Stage Light', motion: true, base: 'radial-gradient(ellipse at 50% -10%, #1d3480 0%, #0a1030 45%, #04060f 100%)', beams: 6 },
    midnight: {
      name: 'Midnight',
      base: 'radial-gradient(ellipse at 25% 20%, rgba(59,130,246,.32) 0%, transparent 55%), radial-gradient(ellipse at 85% 85%, rgba(99,102,241,.32) 0%, transparent 55%), linear-gradient(180deg, #0a1126 0%, #050814 100%)',
    },
    dusk: { name: 'Dusk', base: 'linear-gradient(165deg, #140b2e 0%, #3a1856 42%, #7d3050 76%, #b8613a 100%)' },
    ocean: {
      name: 'Deep Ocean',
      base: 'radial-gradient(ellipse at 15% 85%, rgba(20,184,166,.42) 0%, transparent 55%), radial-gradient(ellipse at 90% 10%, rgba(37,99,235,.42) 0%, transparent 55%), #031420',
    },
    royal: {
      name: 'Royal',
      base: 'radial-gradient(ellipse at 78% 22%, rgba(234,179,8,.30) 0%, transparent 45%), linear-gradient(135deg, #1e0b4b 0%, #4c1d95 55%, #1e1b4b 100%)',
    },
    forest: {
      name: 'Forest',
      base: 'radial-gradient(ellipse at 25% 75%, rgba(22,163,74,.38) 0%, transparent 55%), radial-gradient(ellipse at 85% 15%, rgba(13,148,136,.32) 0%, transparent 50%), #04140c',
    },
    ember: { name: 'Ember', base: 'radial-gradient(ellipse at 50% 115%, #c2410c 0%, #7c2d12 28%, #2a0f07 60%, #0c0503 100%)' },
    sky: { name: 'Morning Sky', base: 'linear-gradient(180deg, #0b2545 0%, #1f5a8c 55%, #5f9ccc 100%)' },
    charcoal: { name: 'Charcoal', base: 'radial-gradient(ellipse at 50% 35%, #2a2f3a 0%, #12151b 60%, #08090c 100%)' },
    // Newer moving backgrounds
    radiance: { name: 'Radiance', motion: true, base: 'radial-gradient(ellipse at 50% 40%, #2b1d0e 0%, #120c07 55%, #060403 100%)', rays: { c: '255,214,150', a: 0.1, d: 140 }, blobs: [{ c: 'rgba(255,190,110,.35)', s: 1100, x: 410, y: -120, a: 'sx-breathe', d: 9 }] },
    waves: {
      name: 'Waves',
      motion: true,
      base: 'linear-gradient(180deg, #06142b 0%, #0b2d52 55%, #0f4c6e 100%)',
      waves: [
        { c: 'rgba(56,189,248,.16)', h: 520, y: 470, d: 46 },
        { c: 'rgba(14,165,233,.20)', h: 420, y: 600, d: 34 },
        { c: 'rgba(125,211,252,.13)', h: 330, y: 760, d: 26 },
      ],
    },
    sunrise: {
      name: 'Sunrise',
      motion: true,
      base: 'linear-gradient(160deg, #1a0b2e 0%, #3b0f3a 45%, #1c0716 100%)',
      blobs: [
        { c: 'rgba(251,113,133,.48)', s: 1500, x: -250, y: 260, a: 'sx-drift-a', d: 30 },
        { c: 'rgba(251,146,60,.42)', s: 1300, x: 820, y: 420, a: 'sx-drift-b', d: 36 },
        { c: 'rgba(168,85,247,.38)', s: 1600, x: 700, y: -560, a: 'sx-drift-c', d: 42 },
      ],
    },
    sparkle: { name: 'Sparkle', motion: true, base: 'radial-gradient(ellipse at 50% 120%, #1e2a5a 0%, #0a0f26 55%, #04060f 100%)', sparkle: 70 },
    mist: {
      name: 'Mist',
      motion: true,
      base: 'linear-gradient(180deg, #0e1726 0%, #1b2a3f 60%, #2b3d55 100%)',
      blobs: [
        { c: 'rgba(226,232,240,.20)', s: 1700, h: 700, x: -600, y: 480, a: 'sx-glide', d: 70 },
        { c: 'rgba(203,213,225,.16)', s: 1500, h: 600, x: 300, y: 220, a: 'sx-glide', d: 90 },
        { c: 'rgba(148,163,184,.22)', s: 1900, h: 800, x: -200, y: 700, a: 'sx-glide', d: 80 },
      ],
    },
    rose: { name: 'Rose Gold', base: 'radial-gradient(ellipse at 80% 15%, rgba(253,186,116,.35) 0%, transparent 50%), linear-gradient(140deg, #3b1d2a 0%, #6b2f45 50%, #2a1420 100%)' },
    slate: { name: 'Slate', base: 'radial-gradient(ellipse at 20% 0%, rgba(148,163,184,.22) 0%, transparent 55%), linear-gradient(180deg, #1e293b 0%, #0f172a 100%)' },
    teal: { name: 'Teal', base: 'radial-gradient(ellipse at 70% 30%, rgba(45,212,191,.30) 0%, transparent 55%), linear-gradient(160deg, #042f2e 0%, #0b3b3a 50%, #021716 100%)' },
  };

  // Small deterministic PRNG so every render of a background looks the same.
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * still = true draws a frozen frame with no animation and no GPU layers, for thumbnails and pickers
   * (dozens can be on screen at once). The live stage animates.
   */
  function buildBuiltin(name, still = false) {
    const def = BUILTINS[name] || BUILTINS.midnight;
    const root = el('div', 'layer-media bg-builtin' + (still ? ' still' : ''));
    root.style.background = def.base;
    (def.blobs || []).forEach((b, i) => {
      const blob = el('div', 'blob', root);
      Object.assign(blob.style, {
        width: b.s + 'px',
        height: (b.h || b.s) + 'px',
        left: b.x + 'px',
        top: b.y + 'px',
        background: `radial-gradient(circle at center, ${b.c} 0%, transparent 65%)`,
      });
      if (!still) blob.style.animation = `${b.a} ${b.d}s ease-in-out ${-(b.d * (0.3 + i * 0.21)).toFixed(1)}s infinite alternate`;
    });
    if (def.dots) {
      const r = rng(7);
      const tints = ['255,236,179', '186,230,253', '251,207,232', '255,255,255', '196,181,253'];
      for (let i = 0; i < def.dots; i++) {
        const size = 50 + r() * 230;
        const dur = 38 + r() * 46;
        const left = r() * (W + 100) - 50;
        const opacity = 0.25 + r() * 0.55;
        const phase = r(); // how far through its rise this dot starts
        const dot = el('div', 'dot', root);
        const tint = tints[i % tints.length];
        Object.assign(dot.style, {
          width: size + 'px',
          height: size + 'px',
          left: left + 'px',
          top: H + 40 + 'px',
          opacity: opacity.toFixed(2),
          background: `radial-gradient(circle at 40% 40%, rgba(${tint},.55) 0%, rgba(${tint},.18) 45%, rgba(${tint},0) 70%)`,
        });
        if (still) dot.style.transform = `translateY(${(-1400 * phase).toFixed(0)}px)`;
        else dot.style.animation = `sx-rise ${dur.toFixed(1)}s linear ${(-phase * dur).toFixed(1)}s infinite`;
      }
    }
    if (def.beams) {
      const r = rng(3);
      for (let i = 0; i < def.beams; i++) {
        const beam = el('div', 'beam', root);
        const w = 260 + r() * 220;
        const dur = 13 + r() * 10;
        const left = (W * (i + 0.5)) / def.beams - w / 2 + (r() - 0.5) * 120;
        const phase = r();
        const r0 = -14 + r() * 8;
        const r1 = 6 + r() * 8;
        Object.assign(beam.style, { width: w + 'px', left: left + 'px' });
        if (still) beam.style.transform = `rotate(${(r0 + (r1 - r0) * phase).toFixed(1)}deg)`;
        else {
          beam.style.animation = `sx-sway ${dur.toFixed(1)}s ease-in-out ${(-phase * dur).toFixed(1)}s infinite alternate`;
          beam.style.setProperty('--r0', r0.toFixed(1) + 'deg');
          beam.style.setProperty('--r1', r1.toFixed(1) + 'deg');
        }
      }
    }
    if (def.rays) {
      // Slowly turning light rays (one big conic gradient, rotated on the GPU).
      const ray = el('div', 'rays', root);
      const c = def.rays.c;
      const a = def.rays.a;
      const stops = [];
      for (let i = 0; i < 18; i++) {
        const s0 = i * 20;
        stops.push(`rgba(${c},0) ${s0}deg`, `rgba(${c},${a}) ${s0 + 5}deg`, `rgba(${c},0) ${s0 + 11}deg`);
      }
      ray.style.background = `conic-gradient(from 0deg at 50% 50%, ${stops.join(', ')})`;
      if (!still) ray.style.animation = `sx-spin ${def.rays.d}s linear infinite`;
    }
    (def.waves || []).forEach((w, i) => {
      // A strip twice the screen width, tiled with one wave, sliding sideways forever.
      const path = `M0 ${w.h * 0.35} C 480 ${w.h * 0.05}, 1440 ${w.h * 0.65}, 1920 ${w.h * 0.35} L1920 ${w.h} L0 ${w.h} Z`;
      const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='1920' height='${w.h}' viewBox='0 0 1920 ${w.h}'><path d='${path}' fill='${w.c}'/></svg>`;
      const strip = el('div', 'wave', root);
      Object.assign(strip.style, { top: w.y + 'px', height: w.h + 'px', backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(svg)}")` });
      if (still) strip.style.transform = `translate3d(${-(i * 520) % 1920}px,0,0)`;
      else strip.style.animation = `sx-wave ${w.d}s linear ${-(w.d * (0.2 + i * 0.3)).toFixed(1)}s infinite${i % 2 ? ' reverse' : ''}`;
    });
    if (def.sparkle) {
      const r = rng(11);
      for (let i = 0; i < def.sparkle; i++) {
        const size = 3 + r() * 7;
        const dot = el('div', 'spark', root);
        Object.assign(dot.style, { width: size + 'px', height: size + 'px', left: (r() * W).toFixed(0) + 'px', top: (r() * (H + 200)).toFixed(0) + 'px' });
        const dur = 3 + r() * 5;
        const rise = 50 + r() * 70;
        if (still) dot.style.opacity = (0.3 + r() * 0.6).toFixed(2);
        else dot.style.animation = `sx-twinkle ${dur.toFixed(1)}s ease-in-out ${(-r() * dur).toFixed(1)}s infinite, sx-rise ${rise.toFixed(0)}s linear ${(-r() * rise).toFixed(0)}s infinite`;
      }
    }
    return root;
  }

  // ------------------------------------------------------------------ media
  function buildMedia(media, { play, muted, loop }) {
    if (!media) return null;
    if (media.type === 'builtin') return buildBuiltin(media.name, !play);
    // Still pictures of photos and videos use the small copy made on import (no video decoder, no 4K photo in memory).
    if (!play && media.thumb) {
      const img = el('img', 'layer-media');
      img.src = mediaUrl(media.thumb);
      img.decoding = 'async';
      img.draggable = false;
      return img;
    }
    if (media.type === 'video') {
      const v = el('video', 'layer-media');
      v.src = mediaUrl(media.file) + (play ? '' : '#t=0.5');
      v.muted = muted;
      v.loop = loop;
      v.playsInline = true;
      v.preload = play ? 'auto' : 'metadata';
      if (play) v.autoplay = true;
      return v;
    }
    const img = el('img', 'layer-media');
    img.src = mediaUrl(media.file);
    img.draggable = false;
    return img;
  }
  const bgKeyOf = (bg) => (bg ? (bg.type === 'builtin' ? 'builtin:' + bg.name : bg.file) : null);

  // ------------------------------------------------------------------ themes
  /**
   * A theme's text style. Sizes and margins are in pixels on the 1920×1080 stage.
   * Every key is optional in a saved theme; missing ones fall back to these values.
   */
  const DEFAULT_STYLE = {
    fontFamily: "'Montserrat', 'Helvetica Neue', Arial, sans-serif",
    fontWeight: 700,
    fontSize: 92, // largest size; long text shrinks to fit
    italic: false,
    uppercase: false,
    color: '#ffffff',
    lineHeight: 1.2,
    align: 'center', // left | center | right
    valign: 'middle', // top | middle | bottom
    padTop: 110,
    padBottom: 110,
    padLeft: 120,
    padRight: 120,
    shadow: true,
    outline: 0, // outline thickness in px
    box: 0, // opacity of a dark box behind the words (0 = none)
    dim: 0.35, // how much the background is darkened behind words
    accent: '#f5c26b', // verse numbers and the reference line
    refPosition: 'below', // below | above | none
    refSize: 36,
    verseNumbers: true,
  };
  const fullStyle = (st) => ({ ...DEFAULT_STYLE, ...(st || {}) });

  function dimCss(bg, st) {
    const d = (+st.dim || 0) * (bg && bg.type === 'builtin' ? 0.5 : 1);
    return `radial-gradient(ellipse at center, rgba(0,0,0,${(d * 0.7).toFixed(3)}) 0%, rgba(0,0,0,${Math.min(0.94, d * 1.35).toFixed(3)}) 100%)`;
  }

  // ------------------------------------------------------------------ text
  /** Shrink font-size until the text box fits its container. */
  function fitText(box, maxSize, minSize = 20) {
    let lo = minSize;
    let hi = maxSize;
    box.style.fontSize = hi + 'px';
    // Words that sit at the bottom (a lower third) spill out of the top, which scrollHeight never counts: measure the words' block too.
    // A line kept whole can also run into a box's padding without the box itself overflowing: check each block's width.
    const inner = box.querySelector(':scope > .tb-inner');
    const parts = inner ? [...inner.children] : [];
    const fits = () => box.scrollHeight <= box.clientHeight + 1 && box.scrollWidth <= box.clientWidth + 1 && (!inner || inner.offsetHeight <= box.clientHeight + 1) && parts.every((p) => p.scrollWidth <= p.clientWidth + 1);
    if (fits()) return hi;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      box.style.fontSize = mid + 'px';
      if (fits()) lo = mid;
      else hi = mid;
    }
    box.style.fontSize = lo + 'px';
    return lo;
  }
  /** Lyrics keep each written line on one screen line when that costs at most a quarter of the size. */
  function fitLyrics(box, body, maxSize) {
    body.style.whiteSpace = 'pre';
    const size = fitText(box, maxSize);
    if (size >= maxSize * 0.75) return size;
    body.style.whiteSpace = '';
    return fitText(box, maxSize);
  }

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  }
  // Verse numbers arrive wrapped in invisible separators (⁣n⁣): render them as small accent superscripts.
  function formatVerses(text, numbers = true) {
    return escapeHtml(text).replace(/⁣(\d+)⁣/g, numbers ? '<sup class="vnum">$1</sup>' : '');
  }

  const SHADOW = '0 2px 6px rgba(0,0,0,.55), 0 10px 40px rgba(0,0,0,.45)';
  function textShadowCss(st) {
    const parts = [];
    const w = +st.outline || 0;
    if (w > 0) {
      for (let a = 0; a < 16; a++) {
        const r = (a * Math.PI) / 8;
        parts.push(`${(Math.cos(r) * w).toFixed(1)}px ${(Math.sin(r) * w).toFixed(1)}px 0 rgba(0,0,0,.9)`);
      }
    }
    if (st.shadow) parts.push(SHADOW);
    return parts.join(', ') || 'none';
  }

  function buildText(content, style) {
    const st = fullStyle(style);
    const wrap = el('div', 'layer-text');
    const isBible = content.style === 'bible';
    const rtl = content.dir === 'RTL';
    const box = el('div', 'text-box ' + (isBible ? 'is-bible' : 'is-lyrics'), wrap);
    const items = st.align === 'center' ? 'center' : st.align === 'right' ? 'flex-end' : 'flex-start';
    const credit = !isBible && content.footer;
    Object.assign(box.style, {
      left: st.padLeft + 'px',
      right: st.padRight + 'px',
      top: st.padTop + 'px',
      bottom: Math.max(st.padBottom, credit ? 130 : 0) + 'px',
      justifyContent: { top: 'flex-start', bottom: 'flex-end' }[st.valign] || 'center',
      alignItems: items,
      textAlign: st.align === 'center' ? 'center' : st.align === 'right' ? 'end' : 'start',
      direction: rtl ? 'rtl' : 'ltr',
      color: st.color,
      fontFamily: st.fontFamily,
      fontWeight: st.fontWeight,
      fontStyle: st.italic ? 'italic' : 'normal',
      lineHeight: st.lineHeight,
      textShadow: textShadowCss(st),
      textTransform: st.uppercase ? 'uppercase' : 'none',
    });
    box.style.setProperty('--accent', st.accent || DEFAULT_STYLE.accent);
    if (st.align === 'center') box.classList.add('center');
    // The words sit in an inner block so an optional box can hug them.
    const inner = el('div', 'tb-inner', box);
    inner.style.alignItems = items;
    if (+st.box > 0) {
      inner.classList.add('boxed');
      const bc = /^#([0-9a-f]{6})$/i.exec(st.boxColor || '');
      const rgb = bc ? [0, 2, 4].map((i) => parseInt(bc[1].slice(i, i + 2), 16)).join(',') : '0,0,0';
      inner.style.background = `rgba(${rgb},${(+st.box).toFixed(2)})`;
    }

    let body;
    if (isBible) {
      body = el('div', 'verse-body', inner);
      if (Array.isArray(content.columns)) {
        body.classList.add('parallel');
        content.columns.forEach((p) => {
          const col = el('div', 'col', body);
          col.style.direction = p.dir === 'RTL' ? 'rtl' : 'ltr';
          col.innerHTML = formatVerses(p.text, st.verseNumbers);
          if (p.label) el('div', 'col-label', col).textContent = p.label;
        });
      } else body.innerHTML = formatVerses(content.text, st.verseNumbers);
      if (content.footer && st.refPosition !== 'none') {
        const ref = el('div', 'verse-ref ' + (st.refPosition === 'above' ? 'above' : 'below'));
        ref.textContent = content.footer;
        ref.style.fontSize = (+st.refSize || 36) + 'px';
        if (st.refPosition === 'above') inner.insertBefore(ref, body);
        else inner.appendChild(ref);
      }
    } else {
      body = el('div', 'lyric-body', inner);
      body.textContent = content.text;
      if (credit) {
        const foot = el('div', 'lyric-credit', wrap);
        foot.textContent = content.footer;
        foot.style.fontFamily = st.fontFamily;
        foot.style.color = st.color;
      }
    }
    const max = +st.fontSize || 80;
    const fit = isBible ? () => fitText(box, max) : () => fitLyrics(box, body, max);
    return { wrap, box, max, fit, family: st.fontFamily, weight: st.fontWeight };
  }

  // Fonts load lazily: if the face is not ready yet, fit now and fit again once it arrives.
  function fitWhenFontReady(t) {
    t.fit();
    const spec = `${t.weight || 400} 40px ${t.family}`;
    try {
      if (!document.fonts.check(spec)) document.fonts.load(spec).then(() => t.box.isConnected && t.fit());
    } catch {}
  }

  /** The wallpaper (F8): a photo, video or built-in background shown over everything but black. */
  function buildWallpaper(wp, play = true) {
    const node = el('div', 'layer-wall-inner');
    if (wp && wp.bg) {
      const m = buildMedia(wp.bg, { play, muted: true, loop: true });
      if (m) {
        if (wp.fit === 'contain') m.classList.add('contain');
        node.appendChild(m);
      }
    }
    return node;
  }

  // ------------------------------------------------------------------ designed slides (slide maker & PowerPoint import)
  // Text in designed slides is a little HTML (bold, italic, colour, size). Only harmless tags and styles are kept.
  const SAFE_TAGS = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'BR', 'DIV', 'P', 'SPAN', 'UL', 'OL', 'LI', 'SUP', 'SUB']);
  const SAFE_CSS = ['padding-left', 'text-indent', 'color', 'font-size', 'font-weight', 'font-style', 'font-family', 'text-decoration', 'text-decoration-line', 'text-align', 'line-height', 'letter-spacing', 'text-transform', 'margin-left', 'padding-left'];
  function cleanHtml(html) {
    const t = document.createElement('template');
    t.innerHTML = String(html || '');
    const walk = (parent) => {
      [...parent.childNodes].forEach((n) => {
        if (n.nodeType === 3) return;
        if (n.nodeType !== 1) return n.remove();
        if (/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|LINK|META|IMG|VIDEO|AUDIO|svg|SVG|FORM|INPUT|TEXTAREA|BUTTON|SELECT)$/.test(n.tagName)) return n.remove();
        walk(n);
        if (n.tagName === 'FONT') {
          const s = document.createElement('span');
          if (n.getAttribute('color')) s.style.color = n.getAttribute('color');
          s.append(...n.childNodes);
          return n.replaceWith(s);
        }
        if (!SAFE_TAGS.has(n.tagName)) return n.replaceWith(...n.childNodes);
        const css = n.getAttribute('style');
        [...n.attributes].forEach((a) => n.removeAttribute(a.name));
        if (css) {
          const d = document.createElement('div').style;
          d.cssText = css;
          const keep = SAFE_CSS.map((k) => (d.getPropertyValue(k) && !/url\(|expression/i.test(d.getPropertyValue(k)) ? `${k}:${d.getPropertyValue(k)}` : '')).filter(Boolean).join(';');
          if (keep) n.setAttribute('style', keep);
        }
      });
    };
    walk(t.content);
    return t.innerHTML;
  }
  const textToHtml = (t) => escapeHtml(t).replace(/\n/g, '<br>');
  function rgba(hex, a) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return hex || 'transparent';
    const n = parseInt(m[1], 16);
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  }
  const VIDEO_RE = /\.(mp4|mov|m4v|webm|mkv)$/i;
  const DEFAULT_FONT = "'Montserrat', 'Helvetica Neue', Arial, sans-serif";

  /**
   * A designed slide: { bg: { color, color2, gradient, angle, image, dim }, els: [...] } on the 1920×1080 stage.
   * opts: animate (play each element's entrance), play (moving backgrounds and videos run), bgMedia (resolved
   * background from the library), editing (show empty picture boxes).
   */
  function buildDesign(doc, { animate = false, play = false, bgMedia = null, editing = false } = {}) {
    const root = el('div', 'design');
    const bg = (doc && doc.bg) || {};
    root.style.background = bg.gradient ? `linear-gradient(${bg.angle ?? 135}deg, ${bg.color || '#111'} 0%, ${bg.color2 || '#000'} 100%)` : bg.color || '#000';
    const media = bgMedia || (bg.image ? { type: VIDEO_RE.test(bg.image) ? 'video' : 'image', file: bg.image } : null);
    if (media) {
      const m = buildMedia(media, { play, muted: true, loop: true });
      if (m) root.appendChild(m);
    }
    if (+bg.dim > 0) el('div', 'd-dim', root).style.background = `rgba(0,0,0,${+bg.dim})`;
    const fits = [];
    ((doc && doc.els) || []).forEach((e) => {
      const n = el('div', 'd-el d-' + e.type, root);
      n.dataset.id = e.id || '';
      Object.assign(n.style, { left: e.x + 'px', top: e.y + 'px', width: e.w + 'px', height: e.h + 'px', opacity: e.opacity ?? 1 });
      if (e.rot) n.style.transform = `rotate(${e.rot}deg)`;
      const inner = el('div', 'd-in', n);
      if (e.type === 'text') {
        const box = el('div', 'd-text', inner);
        Object.assign(box.style, {
          fontFamily: e.font || DEFAULT_FONT,
          fontWeight: e.weight || 400,
          fontStyle: e.italic ? 'italic' : 'normal',
          fontSize: (e.size || 60) + 'px',
          color: e.color || '#ffffff',
          textAlign: e.align || 'left',
          justifyContent: { top: 'flex-start', bottom: 'flex-end' }[e.valign] || 'center',
          lineHeight: e.lh || 1.2,
          letterSpacing: (e.ls || 0) + 'em',
          textTransform: e.upper ? 'uppercase' : 'none',
          textShadow: e.shadow ? SHADOW : 'none',
          padding: Array.isArray(e.pad) ? e.pad.map((v) => (+v || 0) + 'px').join(' ') : (e.pad || 0) + 'px',
        });
        if (e.box) {
          box.style.background = rgba(e.box, e.boxA ?? 0.6);
          box.style.borderRadius = (e.radius || 0) + 'px';
        }
        const tc = el('div', 'd-tc', box);
        tc.innerHTML = e.html != null ? cleanHtml(e.html) : textToHtml(e.text || '');
        if (e.fit !== false) fits.push(() => fitText(box, e.size || 60, 8));
      } else if (e.type === 'image') {
        if (e.file) {
          const isVideo = VIDEO_RE.test(e.file);
          const m = el(isVideo ? 'video' : 'img', 'd-img', inner);
          m.src = mediaUrl(e.file);
          m.style.objectFit = e.fit || 'cover';
          m.style.borderRadius = (e.radius || 0) + 'px';
          if (e.shadow) m.style.boxShadow = '0 24px 70px rgba(0,0,0,.55)';
          if (isVideo) {
            m.muted = true;
            m.loop = true;
            m.playsInline = true;
            if (play) m.autoplay = true;
          } else m.draggable = false;
        } else if (editing) el('div', 'd-ph', inner).textContent = 'Picture — double-click to choose';
      } else if (e.type === 'shape') {
        const sh = el('div', 'd-shape ' + (e.shape || 'rect'), inner);
        if (e.shape === 'line') sh.style.borderTop = `${e.strokeW || 6}px solid ${e.fill || '#ffffff'}`;
        else {
          sh.style.background = e.fill2 ? `linear-gradient(${e.angle ?? 135}deg, ${e.fill || '#fff'}, ${e.fill2})` : e.fill || '#ffffff';
          sh.style.borderRadius = e.shape === 'ellipse' ? '50%' : (e.radius || 0) + 'px';
          if (+e.strokeW) sh.style.border = `${e.strokeW}px solid ${e.stroke || '#ffffff'}`;
        }
      }
      if (animate && e.anim && e.anim !== 'none') inner.style.animation = `d-${e.anim} ${e.animMs || 800}ms cubic-bezier(.2,.8,.2,1) ${+e.delay || 0}ms both`;
    });
    return { node: root, fit: () => fits.forEach((f) => f()) };
  }

  // ------------------------------------------------------------------ static render (thumbnails & previews)
  /** Scale every static stage inside root to its host's current width. */
  function rescaleAll(root = document) {
    root.querySelectorAll('.stage-host > .stage.static').forEach((st) => {
      const w = st.parentElement.clientWidth;
      if (w) st.style.transform = `scale(${w / (+st.dataset.w || W)})`;
    });
  }

  /** state = { content, background, style, black, clearText, wallpaper }. opts: { noDim, animate, size: [w, h] } */
  function renderStatic(host, state, settings = {}, opts = {}) {
    host.innerHTML = '';
    host.classList.add('stage-host');
    const stage = el('div', 'stage static', host);
    const sw = opts.size ? opts.size[0] : W;
    if (opts.size) {
      stage.dataset.w = sw;
      stage.style.width = sw + 'px';
      stage.style.height = opts.size[1] + 'px';
    }
    stage.style.background = settings.bgColor || '#000';
    // A host that is not laid out yet (just created, or inside a closed panel) gets scaled on the next frame.
    const scale = () => {
      if (host.clientWidth) stage.style.transform = `scale(${host.clientWidth / sw})`;
      else requestAnimationFrame(() => host.clientWidth && (stage.style.transform = `scale(${host.clientWidth / sw})`));
    };
    if (!state || state.black) {
      stage.style.background = '#000';
      scale();
      return stage;
    }
    const st = fullStyle(state.style);
    const c = state.content;
    const fullMedia = c && (c.kind === 'image' || c.kind === 'video' || c.kind === 'slide' || c.kind === 'design');
    if (!fullMedia && state.background) {
      const m = buildMedia(state.background, { play: !!opts.animate, muted: true, loop: true });
      if (m) stage.appendChild(m);
      if (!opts.noDim && c && c.kind === 'text') el('div', 'layer-dim', stage).style.background = dimCss(state.background, st);
    }
    if (c && c.kind === 'design') {
      const d = buildDesign(c.doc, { bgMedia: c.bgMedia, play: !!opts.animate, editing: !!opts.editing });
      stage.appendChild(d.node);
      if (host.isConnected) d.fit();
      else requestAnimationFrame(d.fit);
    } else if (c && fullMedia) {
      const m = buildMedia({ type: c.kind === 'video' ? 'video' : 'image', file: c.file }, { play: false, muted: true, loop: false });
      if (m) {
        m.classList.add('contain');
        stage.appendChild(m);
      }
    }
    if (c && c.kind === 'text' && !state.clearText) {
      const t = buildText(c, st);
      stage.appendChild(t.wrap);
      if (host.isConnected) fitWhenFontReady(t);
      else requestAnimationFrame(() => fitWhenFontReady(t));
    }
    if (state.wallpaper) {
      const w = el('div', 'layer-wall', stage);
      w.appendChild(buildWallpaper(state.wallpaper));
    }
    scale();
    return stage;
  }

  // ------------------------------------------------------------------ live stage
  /** How new words arrive: the old ones leave the opposite way. */
  const TRANSITIONS = {
    fade: { name: 'Fade' },
    rise: { name: 'Rise', in: 'translate3d(0,36px,0)', out: 'translate3d(0,-24px,0)' },
    zoom: { name: 'Zoom', in: 'scale(.94)', out: 'scale(1.04)' },
    blur: { name: 'Soft focus', filter: 'blur(16px)' },
    push: { name: 'Slide', in: 'translate3d(70px,0,0)', out: 'translate3d(-70px,0,0)' },
  };
  /**
   * Live stage with crossfades and persistent video playback (output window & live preview).
   * Words sit in a 16:9 area in the middle; backgrounds fill the whole screen and photos, videos
   * and slides fit the whole screen, so a 16:10 or 4:3 projector never shows bars behind lyrics.
   * size: [w, h] lays the words out on another canvas (the stream's side-by-side panel).
   * blurFill: photos that do not fill the screen sit on a blurred copy of themselves.
   */
  class LiveStage {
    constructor(host, { audio = true, report = null, size = null, blurFill = false, still = false } = {}) {
      this.host = host;
      this.still = still; // previews in the console: moving backgrounds hold still (the projector shows the motion)
      this.audio = audio;
      this.report = report;
      this.blurFill = blurFill;
      this.W = size ? size[0] : W;
      this.H = size ? size[1] : H;
      host.classList.add('stage-host');
      this.bgStage = el('div', 'stage stage-bg', host);
      this.bgLayer = el('div', 'layer', this.bgStage);
      this.dimLayer = el('div', 'layer-dim', this.bgStage);
      this.mediaLayer = el('div', 'layer-full', host);
      this.stage = el('div', 'stage stage-content', host);
      for (const s of [this.bgStage, this.stage]) Object.assign(s.style, { width: this.W + 'px', height: this.H + 'px' });
      this.contentLayer = el('div', 'layer', this.stage);
      this.wallLayer = el('div', 'layer-wall hidden', host);
      this.blackLayer = el('div', 'layer-black hidden', host);
      this.bgKey = undefined;
      this.contentKey = null;
      this.wallKey = null;
      this.video = null;
      new ResizeObserver(() => this.rescale()).observe(host);
      this.rescale();
    }
    rescale() {
      const w = this.host.clientWidth;
      const h = this.host.clientHeight || (w * this.H) / this.W;
      if (!w) return;
      const place = (node, s, nw, nh) => Object.assign(node.style, { transform: `scale(${s})`, left: (w - nw * s) / 2 + 'px', top: (h - nh * s) / 2 + 'px' });
      place(this.stage, Math.min(w / this.W, h / this.H), this.W, this.H); // contain
      place(this.bgStage, Math.max(w / this.W, h / this.H), this.W, this.H); // cover
      this.mediaLayer.querySelectorAll('.design-fit').forEach((d) => place(d, Math.min(w / W, h / H), W, H));
    }
    swap(layer, node, ms, tx = 'fade') {
      const T = TRANSITIONS[tx] || TRANSITIONS.fade;
      const move = Math.round(ms * 1.6);
      const transition = `opacity ${ms}ms ease, transform ${move}ms cubic-bezier(.2,.8,.2,1), filter ${ms}ms ease`;
      const old = [...layer.children];
      if (node) {
        node.style.opacity = 0;
        if (T.in) node.style.transform = T.in;
        if (T.filter) node.style.filter = T.filter;
        node.style.transition = transition;
        layer.appendChild(node);
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            node.style.opacity = 1;
            if (T.in) node.style.transform = '';
            if (T.filter) node.style.filter = '';
          })
        );
      }
      old.forEach((o) => {
        o.style.transition = transition;
        o.style.opacity = 0;
        if (T.out) o.style.transform = T.out;
        if (T.filter) o.style.filter = T.filter;
        setTimeout(() => {
          o.querySelectorAll?.('video').forEach((v) => v.pause());
          if (o.tagName === 'VIDEO') {
            o.pause();
            o.removeAttribute('src');
            o.load();
          }
          o.remove();
        }, (T.in || T.out ? move : ms) + 30);
      });
    }
    update(state, settings) {
      const ms = settings.transitionMs ?? 300;
      const st = fullStyle(state.style);
      const tx = st.transition || settings.transition || 'fade';
      this.bgStage.style.background = settings.bgColor || '#000';
      const c = state.content;
      const fullMedia = c && (c.kind === 'image' || c.kind === 'video' || c.kind === 'slide' || c.kind === 'design');

      // Black (F10) or the wallpaper (F8) covers the background: hold it still meanwhile, so the computer is not
      // drawing a moving picture nobody can see (a long sermon on the logo, for example).
      const wk = state.wallpaper ? JSON.stringify(state.wallpaper) + (this.still ? '|still' : '') : null;
      const covered = !!state.black || !!wk;

      // Background layer — kept running across slides that share it (no restart, no flash).
      const bg = !fullMedia ? state.background : null;
      const bgKey = bg ? bgKeyOf(bg) + (this.still ? '|still' : '') : null;
      if (bgKey !== this.bgKey) {
        this.bgKey = bgKey;
        const node = bg ? buildMedia(bg, { play: !this.still, muted: true, loop: true }) : null;
        if (node && node.tagName === 'VIDEO' && covered) node.autoplay = false;
        this.swap(this.bgLayer, node, ms);
      }
      if (covered !== !!this.covered) {
        this.covered = covered;
        // Wait for the black / wallpaper to fade in before pausing; start again straight away.
        clearTimeout(this.coverTimer);
        const apply = () => {
          this.bgStage.classList.toggle('paused', covered);
          this.bgLayer.querySelectorAll('video').forEach((v) => (covered ? v.pause() : !this.still && v.play().catch(() => {})));
        };
        if (covered) this.coverTimer = setTimeout(apply, 450);
        else apply();
      }
      const showText = c && c.kind === 'text' && !state.clearText;
      this.dimLayer.style.opacity = bg && showText ? 1 : 0;
      if (bg) this.dimLayer.style.background = dimCss(bg, st);

      // Content layer
      // A video is the same video while its file is: turning looping on or off (or its picture in the lists
      // arriving) keeps it playing; it is not started again.
      const key = c ? JSON.stringify([c.kind === 'video' ? { kind: c.kind, file: c.file } : c, state.clearText, st]) : null;
      if (key !== this.contentKey) {
        this.contentKey = key;
        let media = null;
        let words = null;
        let design = null;
        this.video = null;
        if (c && c.kind === 'design') {
          media = el('div', 'design-fit');
          design = buildDesign(c.doc, { animate: true, play: true, bgMedia: c.bgMedia });
          media.appendChild(design.node);
        } else if (c && fullMedia) {
          const kind = c.kind === 'video' ? 'video' : 'image';
          const node = buildMedia({ type: kind, file: c.file }, { play: true, muted: !this.audio, loop: !!c.loop });
          node.classList.add('contain');
          media = node;
          if (this.blurFill && kind === 'image') {
            media = el('div', 'blur-fill');
            const back = buildMedia({ type: 'image', file: c.file }, {});
            back.classList.add('bf-back');
            media.append(back, node);
          }
          if (c.kind === 'video') {
            this.video = node;
            if (this.report) {
              const send = () => this.report({ t: node.currentTime, d: node.duration || 0, paused: node.paused });
              node.addEventListener('timeupdate', send);
              node.addEventListener('pause', send);
              node.addEventListener('play', send);
            }
          }
        } else if (showText) {
          const t = buildText(c, st);
          words = el('div', 'layer');
          words.appendChild(t.wrap);
          this.contentLayer.appendChild(words); // measure in place, then hand over to the crossfade
          fitWhenFontReady(t);
          words.remove();
        }
        this.swap(this.mediaLayer, media, ms, design ? tx : 'fade');
        this.swap(this.contentLayer, words, ms, tx);
        if (design) {
          this.rescale();
          design.fit();
        }
      }
      if (this.video && c && c.kind === 'video' && this.video.loop !== !!c.loop) {
        const over = this.video.ended; // (a looping video never counts as ended, so ask first)
        this.video.loop = !!c.loop;
        if (this.video.loop && over) {
          this.video.currentTime = 0;
          this.video.play().catch(() => {});
        }
      }

      // Wallpaper (F8) & black (F10)
      if (wk && wk !== this.wallKey) {
        this.wallLayer.innerHTML = '';
        this.wallLayer.appendChild(buildWallpaper(state.wallpaper, !this.still));
      }
      if (wk) this.wallKey = wk;
      else if (this.wallKey) {
        // Taken down: empty it once it has faded out, so a moving wallpaper does not go on playing unseen.
        this.wallKey = null;
        clearTimeout(this.wallTimer);
        this.wallTimer = setTimeout(() => {
          if (this.wallKey) return;
          this.wallLayer.querySelectorAll('video').forEach((v) => {
            v.pause();
            v.removeAttribute('src');
            v.load();
          });
          this.wallLayer.innerHTML = '';
        }, 450);
      }
      this.wallLayer.classList.toggle('hidden', !wk);
      this.blackLayer.classList.toggle('hidden', !state.black);
    }
    videoControl(cmd) {
      const v = this.video;
      if (!v) return;
      if (cmd.action === 'play') v.play();
      else if (cmd.action === 'pause') v.pause();
      else if (cmd.action === 'toggle') v.paused ? v.play() : v.pause();
      else if (cmd.action === 'restart') {
        v.currentTime = 0;
        v.play();
      } else if (cmd.action === 'seek') v.currentTime = cmd.t;
    }
  }

  /** Load fonts ahead of time so the first slide never re-flows when its font arrives. */
  function preloadFonts(styles = []) {
    const specs = new Set([`700 40px 'Montserrat'`, `600 40px 'Montserrat'`]);
    styles.filter(Boolean).forEach((s) => {
      const st = fullStyle(s);
      specs.add(`${st.italic ? 'italic ' : ''}${st.fontWeight} 40px ${st.fontFamily}`);
    });
    return Promise.all([...specs].map((s) => document.fonts.load(s).catch(() => null)));
  }

  window.Render = { renderStatic, rescaleAll, LiveStage, mediaUrl, preloadFonts, buildDesign, cleanHtml, fitText, BUILTINS, DEFAULT_STYLE, TRANSITIONS, W, H };
})();
