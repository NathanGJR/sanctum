/* Live-stream overlay: what online viewers see on top of the camera picture (vMix / OBS).
 * Scripture becomes a lower third, lyrics a side-by-side panel next to the camera, and photos, videos
 * and slides a picture-in-picture corner; each can also be full screen or hidden (Settings → Live stream). The background is transparent, so vMix keys it over the camera by itself.
 * Used by stream.html (on the stream computer) and by the console's "Stream" preview.
 * Portrait (/overlay?shape=portrait) lays the same things out on an upright 1080×1920 picture, for Instagram and other phone streams. */
(function () {
  const { W, H } = Render;
  const { DEFAULTS, decide, sideFraction } = StreamLayout;
  const SIZE = { s: 42, m: 52, l: 64 };
  const SMALL = { s: 30, m: 36, l: 44 };
  // Portrait: the words are bigger for the narrow picture, and keep clear of the top tenth (the account name and
  // LIVE badge on a phone) and the bottom fifth (comments and buttons).
  const PW = 1080;
  const PH = 1920;
  const SAFE_TOP = Math.round(PH * 0.1);
  const SAFE_BOTTOM = Math.round(PH * 0.2);
  const P_SIZE = { s: 54, m: 62, l: 72 };
  const P_SMALL = { s: 36, m: 42, l: 50 };
  const el = (tag, cls, parent) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  };

  /** Words in the side-by-side panel: the theme's look, laid out for a tall half of the picture. */
  function sideState(state, cfg, pw, room = { top: 110, bottom: 110 }) {
    const c = state.content;
    if (!c || c.kind !== 'text') return { ...state, wallpaper: null, black: false, streamMode: undefined };
    const st = { ...Render.DEFAULT_STYLE, ...(state.style || {}) };
    const content = { ...c };
    if (content.style !== 'bible') delete content.footer; // no song credit line in the panel
    delete content.columns; // one version only: the panel is narrow
    const pad = Math.round(pw * 0.085);
    return {
      ...state,
      content,
      wallpaper: null,
      black: false,
      streamMode: undefined,
      style: { ...st, fontSize: Math.min(+st.fontSize || 80, c.style === 'bible' ? 64 : 76), padLeft: pad, padRight: pad, padTop: room.top, padBottom: room.bottom, valign: 'middle', align: 'center', box: 0, refSize: Math.min(+st.refSize || 36, 30) },
    };
  }

  /** Lyrics in a lower third: a four-line slide is laid out as two longer lines (the text shrinks to fit). */
  function twoLines(text) {
    const lines = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length <= 2) return lines.join('\n');
    const half = Math.ceil(lines.length / 2);
    return [lines.slice(0, half).join(' '), lines.slice(half).join(' ')].join('\n');
  }
  const lyricRows = (cfg, c) => (c.style !== 'bible' && +cfg.lyricLines === 2 ? 2 : 4);

  function lowerStyle(style, cfg, c) {
    const st = { ...Render.DEFAULT_STYLE, ...(style || {}) };
    const size = SIZE[cfg.size] || SIZE.m;
    const bar = cfg.look !== 'box';
    const edge = bar ? 44 : 64;
    // Room for the lyric lines, or a few lines of scripture plus its reference.
    const maxH = Math.round(size * 1.2 * lyricRows(cfg, c) + (c.style === 'bible' ? size * 1.3 : 0) + 56);
    const top = cfg.place === 'top';
    return {
      ...st,
      fontSize: size,
      lineHeight: 1.2,
      valign: top ? 'top' : 'bottom',
      align: 'center',
      uppercase: false,
      color: '#ffffff',
      shadow: false,
      outline: 0,
      box: Math.max(0.2, Math.min(1, (+cfg.barOpacity || 72) / 100)),
      boxColor: /^#[0-9a-f]{6}$/i.test(cfg.barColor || '') ? cfg.barColor : '#0b1222',
      dim: 0,
      padTop: top ? edge : H - edge - maxH,
      padBottom: top ? H - edge - maxH : edge,
      padLeft: bar ? 0 : 160,
      padRight: bar ? 0 : 160,
      refSize: Math.round(size * 0.52),
      refPosition: st.refPosition === 'none' ? 'none' : 'below',
    };
  }

  /** Lyrics or a verse in a small box in one corner: the words take what height they need (up to nearly half the picture) and shrink past that. */
  function smallStyle(style, cfg) {
    const st = { ...Render.DEFAULT_STYLE, ...(style || {}) };
    const size = SMALL[cfg.smallText] || SMALL.m;
    const corner = ['tl', 'tr', 'bl', 'br'].includes(cfg.smallCorner) ? cfg.smallCorner : 'br';
    const top = corner[0] === 't';
    const left = corner[1] === 'l';
    const w = Math.round((W * Math.max(22, Math.min(50, +cfg.smallWidth || 34))) / 100);
    const mx = Math.round(W * 0.026); // the same margins as the corner picture
    const my = Math.round(H * 0.046);
    const maxH = Math.round(H * 0.46);
    return {
      ...st,
      fontSize: size,
      lineHeight: 1.22,
      valign: top ? 'top' : 'bottom',
      align: 'center',
      uppercase: false,
      color: '#ffffff',
      shadow: false,
      outline: 0,
      box: Math.max(0.2, Math.min(1, (+cfg.barOpacity || 72) / 100)),
      boxColor: /^#[0-9a-f]{6}$/i.test(cfg.barColor || '') ? cfg.barColor : '#0b1222',
      dim: 0,
      padTop: top ? my : H - my - maxH,
      padBottom: top ? H - my - maxH : my,
      padLeft: left ? mx : W - mx - w,
      padRight: left ? W - mx - w : mx,
      refSize: Math.round(size * 0.62),
      refPosition: st.refPosition === 'none' ? 'none' : 'below',
    };
  }

  /** Portrait: a band across the whole width, with lyrics as on the projector (the lines are already short enough). */
  function lowerStyleP(style, cfg, c) {
    const size = P_SIZE[cfg.size] || P_SIZE.m;
    const bar = cfg.look !== 'box';
    const maxH = Math.round(size * 1.2 * (c.style === 'bible' ? 5 : 4) + (c.style === 'bible' ? size * 1.3 : 0) + 60);
    const top = cfg.place === 'top';
    return {
      ...lowerStyle(style, cfg, c),
      fontSize: size,
      padTop: top ? SAFE_TOP : PH - SAFE_BOTTOM - maxH,
      padBottom: top ? PH - SAFE_TOP - maxH : SAFE_BOTTOM,
      padLeft: bar ? 0 : 48,
      padRight: bar ? 0 : 48,
      refSize: Math.round(size * 0.52),
    };
  }
  /** Portrait: the small box in its corner, wider (a third of 1080 is too narrow to read). */
  function smallStyleP(style, cfg) {
    const size = P_SMALL[cfg.smallText] || P_SMALL.m;
    const corner = ['tl', 'tr', 'bl', 'br'].includes(cfg.smallCorner) ? cfg.smallCorner : 'br';
    const top = corner[0] === 't';
    const left = corner[1] === 'l';
    const w = Math.round((PW * Math.max(50, Math.min(92, (+cfg.smallWidth || 34) * 1.8))) / 100);
    const mx = Math.round(PW * 0.045);
    const maxH = Math.round(PH * 0.34);
    return {
      ...smallStyle(style, cfg),
      fontSize: size,
      padTop: top ? SAFE_TOP : PH - SAFE_BOTTOM - maxH,
      padBottom: top ? PH - SAFE_TOP - maxH : SAFE_BOTTOM,
      padLeft: left ? mx : PW - mx - w,
      padRight: left ? PW - mx - w : mx,
      refSize: Math.round(size * 0.62),
    };
  }

  /** The name caption's look, from the stream settings (and the theme accent when it has none of its own). */
  const hex = (v, fb) => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : fb);
  const rgba = (h, a) => `rgba(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(',')},${a.toFixed(2)})`;
  function strapDesign(cfg, themeAccent) {
    const own = hex(cfg.strapBg, '');
    const a = own ? Math.max(0, Math.min(100, +cfg.strapAlpha)) / 100 : Math.min(1, Math.max(0.2, Math.min(1, (+cfg.barOpacity || 72) / 100)) + 0.1);
    const accent = hex(cfg.strapAccent, hex(themeAccent, '#f2c16b'));
    const lum = [1, 3, 5].map((i) => parseInt(accent.slice(i, i + 2), 16) / 255).reduce((t, c, i) => t + c * [0.2126, 0.7152, 0.0722][i], 0);
    return {
      look: ['edge', 'round', 'line', 'duo', 'clean'].includes(cfg.strapLook) ? cfg.strapLook : 'edge',
      place: ['bl', 'bc', 'br', 'tl', 'tr'].includes(cfg.strapPlace) ? cfg.strapPlace : 'bl',
      anim: ['wipe', 'rise', 'fade'].includes(cfg.strapAnim) ? cfg.strapAnim : 'wipe',
      k: { s: 0.82, m: 1, l: 1.22 }[cfg.strapSize] || 1,
      font: cfg.strapFont || '',
      bg: rgba(own || hex(cfg.barColor, '#0b1222'), a),
      accent,
      onAccent: lum > 0.55 ? '#1b1407' : '#ffffff',
      text: hex(cfg.strapText, '#ffffff'),
      caps: cfg.strapCaps !== false,
    };
  }

  class StreamView {
    /** still: a preview in the console (moving backgrounds hold still; the stream itself keeps the motion). */
    constructor(host, { still = false, portrait = false } = {}) {
      this.host = host;
      this.still = still;
      this.portrait = !!portrait;
      host.classList.add('sv-host');
      if (this.portrait) host.classList.add('portrait');
      this.fullLayer = el('div', 'sv-layer sv-full sv-off', host);
      this.sideLayer = el('div', 'sv-layer', host);
      this.lowerLayer = el('div', 'sv-layer', host);
      this.pipLayer = el('div', 'sv-layer', host);
      this.strapLayer = el('div', 'sv-layer sv-straps', host);
      this.strapKey = null;
      this.full = null;
      this.side = null; // { box, stage, key }
      this.lowerKey = null;
      this.pipKey = null;
      this.pipVideo = null;
      this.mode = 'off';
      new ResizeObserver(() => Render.rescaleAll(host)).observe(host);
    }
    setStill(v) {
      this.still = !!v;
      if (this.full) this.full.still = this.still;
      if (this.side) this.side.stage.still = this.still;
    }
    /** Fade a new node in and the old one out. build(node) fills the node once it is on the page. */
    swap(layer, build, ms) {
      const old = [...layer.children];
      if (build) {
        const node = el('div', 'sv-node', layer);
        node.style.opacity = 0;
        node.style.transition = `opacity ${ms}ms ease`;
        build(node);
        requestAnimationFrame(() => requestAnimationFrame(() => (node.style.opacity = 1)));
      }
      old.forEach((o) => {
        o.style.transition = `opacity ${ms}ms ease`;
        o.style.opacity = 0;
        setTimeout(() => {
          o.querySelectorAll('video').forEach((v) => {
            v.pause();
            v.removeAttribute('src');
            v.load();
          });
          o.remove();
        }, ms + 40);
      });
    }
    update(payload) {
      const { state = null, settings = {} } = payload || {};
      const cfg = { ...DEFAULTS, ...(settings.stream || {}) };
      const mode = decide(state, cfg);
      const ms = Math.min(settings.transitionMs ?? 150, 300);
      const was = this.mode;
      this.mode = mode;

      // Full screen: an exact copy of the projector (crossfades and moving backgrounds included).
      // Portrait: the words are laid out again for the upright picture, and photos and slides sit on a blurred copy of themselves.
      if (mode === 'full') {
        if (!this.full) this.full = new Render.LiveStage(this.fullLayer, { audio: false, still: this.still, ...(this.portrait ? { size: [PW, PH], blurFill: true } : {}) });
        const shown = this.portrait ? sideState(state, cfg, PW, { top: SAFE_TOP, bottom: SAFE_BOTTOM }) : state;
        this.full.update({ ...shown, wallpaper: null, streamMode: undefined }, settings);
      } else if (this.full) this.full.update({ content: null, background: null }, settings);
      this.fullLayer.classList.toggle('sv-off', mode !== 'full');

      // Side by side: the slide slides in over one side; the camera keeps the other.
      // Portrait: it rises over the bottom part instead (at least 45%), and the camera keeps the top, where the faces are.
      const f = this.portrait ? Math.max(0.45, sideFraction(cfg)) : sideFraction(cfg);
      const edge = this.portrait ? 'bottom' : cfg.side === 'left' ? 'left' : 'right';
      const sideKey = mode === 'side' ? edge + '|' + f : null;
      if (this.side && this.side.key !== sideKey) {
        const box = this.side.box;
        box.classList.add('out');
        setTimeout(() => box.remove(), 560);
        this.side = null;
      }
      if (sideKey) {
        if (!this.side) {
          const box = el('div', 'sv-side out ' + edge, this.sideLayer);
          box.style[this.portrait ? 'height' : 'width'] = (f * 100).toFixed(2) + '%';
          const [pw, ph] = this.portrait ? [PW, Math.round(PH * f)] : [Math.round(W * f), H];
          const stage = new Render.LiveStage(el('div', 'sv-side-host', box), { audio: false, size: [pw, ph], blurFill: true, still: this.still });
          this.side = { box, stage, key: sideKey, pw };
          requestAnimationFrame(() => requestAnimationFrame(() => box.classList.remove('out')));
        }
        const pad = this.portrait ? { top: 70, bottom: SAFE_BOTTOM } : undefined;
        this.side.stage.update(sideState(state, cfg, this.side.pw, pad), { ...settings, transitionMs: ms });
      }

      const c = state && state.content;
      const st = (state && state.style) || {};
      // A lower third, or the small box in a corner: both lie over the camera in the same layer.
      const words = mode === 'lower' || mode === 'small';
      const lk = words ? JSON.stringify([mode, c, st.fontFamily, st.fontWeight, st.italic, st.verseNumbers, st.accent, st.refPosition, cfg.barColor, cfg.barOpacity, ...(mode === 'small' ? [cfg.smallCorner, cfg.smallWidth, cfg.smallText] : [cfg.look, cfg.size, cfg.place, cfg.lyricLines])]) : null;
      if (lk !== this.lowerKey) {
        this.lowerKey = lk;
        const entering = was !== mode;
        const small = mode === 'small';
        const atTop = small ? (cfg.smallCorner || 'br')[0] === 't' : cfg.place === 'top';
        this.swap(
          this.lowerLayer,
          lk &&
            ((node) => {
              node.classList.add('sv-lower', small ? 'small' : cfg.look === 'box' ? 'box' : 'bar');
              if (entering) node.classList.add('sv-anim-lower', atTop ? 'top' : 'bottom');
              const content = { ...c };
              if (content.style !== 'bible') delete content.footer; // no song credit line in a lower third
              if (small || this.portrait) delete content.columns; // one version only: the box is narrow
              if (!small && !this.portrait && content.style !== 'bible' && lyricRows(cfg, content) === 2) content.text = twoLines(content.text);
              node.style.setProperty('--bar-accent', st.accent || '#f2c16b');
              const style = this.portrait ? (small ? smallStyleP(st, cfg) : lowerStyleP(st, cfg, content)) : small ? smallStyle(st, cfg) : lowerStyle(st, cfg, content);
              Render.renderStatic(node, { content, style }, { bgColor: 'transparent' }, { noDim: true, ...(this.portrait ? { size: [PW, PH] } : {}) });
            }),
          ms
        );
      }

      const pk = mode === 'pip' ? JSON.stringify([c.kind, c.file, c.kind === 'design' ? c.doc : null, cfg.corner, cfg.pipSize]) : null; // looping on or off keeps the video playing
      if (pk !== this.pipKey) {
        this.pipKey = pk;
        this.pipVideo = null;
        const entering = was !== 'pip';
        this.swap(
          this.pipLayer,
          pk &&
            ((node) => {
              const box = el('div', 'sv-pip ' + (cfg.corner || 'br'), node);
              const pct = +cfg.pipSize || 34;
              box.style.width = (this.portrait ? Math.max(40, Math.min(92, pct * 1.75)) : Math.max(15, Math.min(70, pct))) + '%'; // a third of an upright picture is too small
              if (entering) box.classList.add('sv-anim-pip');
              box.style.transformOrigin = { tl: '0 0', tr: '100% 0', bl: '0 100%', br: '100% 100%' }[cfg.corner || 'br'];
              if (c.kind === 'design') {
                const host = el('div', 'sv-pip-stage', box);
                Render.renderStatic(host, { content: c }, { bgColor: '#000' }, { animate: true });
              } else if (c.kind === 'video') {
                const v = el('video', '', box);
                v.src = Render.mediaUrl(c.file);
                v.muted = true;
                v.loop = !!c.loop;
                v.autoplay = true;
                v.playsInline = true;
                v.play().catch(() => {});
                this.pipVideo = v;
              } else {
                const img = el('img', '', box);
                img.src = Render.mediaUrl(c.file);
                img.draggable = false;
              }
            }),
          ms
        );
      }
      if (this.pipVideo && c && this.pipVideo.loop !== !!c.loop) {
        const over = this.pipVideo.ended; // (a looping video never counts as ended, so ask first)
        this.pipVideo.loop = !!c.loop;
        if (this.pipVideo.loop && over) {
          this.pipVideo.currentTime = 0;
          this.pipVideo.play().catch(() => {});
        }
      }
      this.updateStrap(payload && payload.strap, cfg, mode, ms, st.accent);
    }
    /** The name caption (preacher, worship leader): placed and styled as Settings → Names says, kept clear of a lower third. */
    updateStrap(strap, cfg, mode, ms, themeAccent) {
      const d = strapDesign(cfg, themeAccent);
      const key = strap && strap.name ? JSON.stringify([strap.name, strap.role, d]) : null;
      if (key !== this.strapKey) {
        this.strapKey = key;
        for (const old of [...this.strapLayer.children]) {
          old.classList.add('out');
          setTimeout(() => old.remove(), 600);
        }
        if (key) {
          const s = el('div', `sv-strap out look-${d.look} at-${d.place} anim-${d.anim}${d.caps ? '' : ' nocaps'}`, this.strapLayer);
          s.style.setProperty('--strap-bg', d.bg);
          s.style.setProperty('--strap-accent', d.accent);
          s.style.setProperty('--strap-on-accent', d.onAccent);
          s.style.setProperty('--strap-text', d.text);
          s.style.setProperty('--strap-k', d.k);
          if (d.font) s.style.fontFamily = d.font;
          el('div', 'sv-strap-name', s).textContent = strap.name;
          if (strap.role) el('div', 'sv-strap-role', s).textContent = strap.role;
          requestAnimationFrame(() => requestAnimationFrame(() => s.classList.remove('out')));
        }
      }
      // Sit just above (or below, at the top) a lower third on the same edge, so the two never overlap.
      const atTop = d.place[0] === 't';
      const place = () => {
        const hb = this.host.getBoundingClientRect();
        if (!hb.height) return;
        const wordsTop = mode === 'small' ? (cfg.smallCorner || 'br')[0] === 't' : cfg.place === 'top';
        const bar = (mode === 'lower' || mode === 'small') && wordsTop === atTop ? [...this.lowerLayer.querySelectorAll('.tb-inner')].pop() : null;
        const r = bar && bar.getBoundingClientRect();
        const rest = this.portrait ? (atTop ? 11 : 21) : 7.4; // portrait: clear of the phone's top line and comments
        const v = r && r.height ? (atTop ? ((r.bottom - hb.top) / hb.height) * 100 : ((hb.bottom - r.top) / hb.height) * 100) + (this.portrait ? 1.4 : 2.2) : rest;
        this.strapLayer.style.setProperty(atTop ? '--strap-top' : '--strap-bottom', v.toFixed(2) + '%');
      };
      requestAnimationFrame(place);
      setTimeout(place, ms + 60);
      setTimeout(place, 620); // again once the words have finished rising into place (.55s), which moves them
    }
    /** Keep a stream video in step with the projector's copy. */
    syncVideo({ t, paused }) {
      for (const v of [this.pipVideo, this.full && this.mode === 'full' ? this.full.video : null, this.side && this.mode === 'side' ? this.side.stage.video : null]) {
        if (!v) continue;
        if (Math.abs(v.currentTime - t) > 0.4) v.currentTime = t;
        if (paused && !v.paused) v.pause();
        else if (!paused && v.paused) v.play().catch(() => {});
      }
    }
  }

  window.StreamView = StreamView;
  window.StreamView.decide = decide;
  window.StreamView.DEFAULTS = DEFAULTS;
})();
