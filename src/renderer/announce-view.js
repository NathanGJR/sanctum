// Quick announcements as the projector shows them: a bar at the top or bottom, or the whole screen, over anything
// (songs, verses, slides, the wallpaper, a black screen). Used by the projector page and the console's previews.
//
// Announcements are for the people in the room, never for the live stream. They reach the projector window on a channel
// of their own (announce:set → announce:update in main.js) and are never part of what stream.broadcast() sends, and
// the stream page doesn't load this file. Keep it that way: test/announce.js checks it.
(function () {
  const MAX = 160;
  const PLACES = ['top', 'bottom', 'full'];
  const clean = (t) => String(t ?? '').replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim().slice(0, MAX);
  /** "Please move your car: grey Honda" → a heading and the words that matter. Times (10:30) are left alone. */
  function parts(text) {
    const t = clean(text);
    const m = /^(.{3,48}?):\s+(\S.*)$/.exec(t);
    return m ? { head: m[1], body: m[2] } : { head: '', body: t };
  }
  const ICON = '<svg viewBox="0 0 24 24"><path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>';
  const div = (cls, parent) => {
    const n = document.createElement('div');
    n.className = cls;
    parent.appendChild(n);
    return n;
  };

  class AnnounceView {
    /** moves: the elements that make room for a bar (a LiveStage's host, the name captions). */
    constructor(host, { moves = [] } = {}) {
      this.host = host;
      this.moves = moves;
      this.key = null;
      this.node = null;
      host.classList.add('ann-host');
      this.canvas = div('ann-canvas', host);
      new ResizeObserver(() => this.rescale()).observe(host);
      this.rescale();
    }
    /** Drawn at 1920×1080 and scaled; on a screen of another shape the bar still reaches its edges. */
    rescale() {
      const w = this.host.clientWidth;
      const h = this.host.clientHeight;
      if (!w || !h) return;
      this.scale = Math.min(w / 1920, h / 1080);
      Object.assign(this.canvas.style, { transform: `scale(${this.scale})`, width: w / this.scale + 'px', height: h / this.scale + 'px' });
      if (this.node) this.fit();
    }
    /** a = { id, text, place } or null. The same one again changes nothing. */
    update(a, { still = false } = {}) {
      const text = a ? clean(a.text) : '';
      const place = a && PLACES.includes(a.place) ? a.place : 'top';
      const key = text ? JSON.stringify([a.id || '', text, place]) : null;
      if (key === this.key) return;
      this.key = key;
      const old = this.node;
      this.node = null;
      if (old) {
        old.classList.add('out');
        setTimeout(() => old.remove(), still ? 0 : 560);
      }
      if (!text) return this.room(null, 0);
      const p = parts(text);
      const n = (this.node = div(`ann ${place}${still ? '' : ' out'}`, this.canvas));
      div('ann-ic', n).innerHTML = ICON;
      const w = div('ann-w', n);
      if (p.head) div('ann-h', w).textContent = p.head;
      const b = div('ann-b', w);
      b.textContent = p.body;
      this.words = b;
      this.place = place;
      this.fit();
      document.fonts?.load?.("700 60px 'Montserrat'").then(() => n === this.node && this.fit(), () => {});
      // two frames, so it slides in from outside the picture
      if (!still) requestAnimationFrame(() => requestAnimationFrame(() => n.classList.remove('out')));
    }
    /** The biggest words that take two lines in a bar (three for a long one), or fill the screen without running off it. */
    fit() {
      const b = this.words;
      const full = this.place === 'full';
      let size = full ? 132 : 76;
      for (; size > (full ? 60 : 40); size -= 4) {
        b.style.fontSize = size + 'px';
        const lines = full ? 5 : size >= 52 ? 2 : 3;
        if (b.offsetHeight <= size * 1.16 * lines + 4 && b.scrollWidth <= b.clientWidth + 1) break;
      }
      b.style.fontSize = size + 'px';
      this.room(full ? null : this.place, full ? 0 : this.node.offsetHeight * this.scale);
    }
    /** Move everything else out of a bar's way: bar = its height on this screen, in pixels. */
    room(place, bar) {
      const H = this.host.clientHeight;
      const pic = Math.min(H, (this.host.clientWidth * 9) / 16); // the 16:9 picture the words sit on, with a border above and below on a squarer screen
      const words = 1 - Math.max(0, bar - (H - pic) / 2) / (pic || 1);
      for (const m of this.moves) {
        m.classList.toggle('ann-room', !!place);
        if (!place) continue; // which way it moved stays, so it goes back the way it came
        m.classList.toggle('ann-top', place === 'top');
        m.classList.toggle('ann-bottom', place === 'bottom');
        m.style.setProperty('--ann-k', words.toFixed(4));
        m.style.setProperty('--ann-m', (1 - bar / (H || 1)).toFixed(4)); // photos, videos and slides fill the whole screen
      }
    }
  }
  self.AnnounceView = Object.assign(AnnounceView, { clean, parts, MAX, PLACES });
})();
