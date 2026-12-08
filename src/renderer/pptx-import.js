// PowerPoint → Sanctum's designed slides, with no other software needed.
// Reads the slide XML (shapes, text, pictures, backgrounds, theme colours and fonts, master and layout
// placeholders) and builds slides that can be edited in the slide maker. Charts, tables and SmartArt
// are left out (they are counted so the operator can be told).
(function () {
  const W = 1920;
  const H = 1080;
  const parse = (t) => (t ? new DOMParser().parseFromString(t, 'application/xml') : null);
  const kids = (el, name) => (el ? [...el.children].filter((c) => c.localName === name) : []);
  const kid = (el, name) => (el ? [...el.children].find((c) => c.localName === name) || null : null);
  const path = (el, names) => names.reduce((e, n) => kid(e, n), el);
  const attr = (el, a, d = null) => (el && el.hasAttribute(a) ? el.getAttribute(a) : d);
  const num = (el, a, d = null) => (el && el.hasAttribute(a) ? +el.getAttribute(a) : d);
  const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const rid = (el, n = 'embed') => (el ? el.getAttribute('r:' + n) || el.getAttributeNS(R_NS, n) : null);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  let idn = 0;
  const nid = () => 'e' + Date.now().toString(36) + (idn++).toString(36);

  function resolve(dir, target) {
    if (target.startsWith('/')) return target.slice(1);
    const parts = (dir + target).split('/');
    const out = [];
    for (const p of parts) {
      if (p === '..') out.pop();
      else if (p !== '.' && p !== '') out.push(p);
    }
    return out.join('/');
  }
  function relsOf(X, part) {
    const dir = part.slice(0, part.lastIndexOf('/') + 1);
    const doc = parse(X.xml[dir + '_rels/' + part.slice(dir.length) + '.rels']);
    const map = {};
    if (doc) for (const r of doc.getElementsByTagName('Relationship')) if (attr(r, 'TargetMode') !== 'External') map[attr(r, 'Id')] = { target: resolve(dir, attr(r, 'Target')), type: attr(r, 'Type') || '' };
    return map;
  }
  const relOfType = (rels, t) => Object.values(rels).find((r) => r.type.endsWith('/' + t));

  // ------------------------------------------------------------------ colours
  const PRESET = { black: '000000', white: 'FFFFFF', red: 'FF0000', green: '008000', blue: '0000FF', yellow: 'FFFF00', gray: '808080', grey: '808080', orange: 'FFA500', purple: '800080' };
  function hexToRgb(h) {
    const n = parseInt(h, 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  }
  const toHex = (rgb) => '#' + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  function rgbToHsl([r, g, b]) {
    r /= 255;
    g /= 255;
    b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h = 0;
    let s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h /= 6;
    }
    return [h, s, l];
  }
  function hslToRgb([h, s, l]) {
    if (!s) return [l * 255, l * 255, l * 255];
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const f = (t) => {
      t = (t + 1) % 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
  }
  const COLOR_TAGS = ['srgbClr', 'schemeClr', 'sysClr', 'prstClr', 'scrgbClr', 'hslClr'];
  /** The colour inside a fill element: { hex, alpha } or null. */
  function colorIn(fill, ctx) {
    const c = fill && [...fill.children].find((x) => COLOR_TAGS.includes(x.localName));
    if (!c) return null;
    let hex = null;
    if (c.localName === 'srgbClr') hex = attr(c, 'val');
    else if (c.localName === 'sysClr') hex = attr(c, 'lastClr') || (attr(c, 'val') === 'window' ? 'FFFFFF' : '000000');
    else if (c.localName === 'prstClr') hex = PRESET[attr(c, 'val')] || '000000';
    else if (c.localName === 'scrgbClr') hex = toHex(['r', 'g', 'b'].map((k) => (num(c, k, 0) / 100000) * 255)).slice(1);
    else if (c.localName === 'schemeClr') {
      let v = attr(c, 'val');
      if (v === 'phClr') return ctx.phClr || { hex: '#000000', alpha: 1 };
      v = ctx.clrMap[v] || v;
      hex = (ctx.theme.colors[v] || '000000').replace('#', '');
    }
    if (!/^[0-9a-f]{6}$/i.test(hex || '')) hex = '000000';
    let rgb = hexToRgb(hex);
    let alpha = 1;
    for (const m of c.children) {
      const v = num(m, 'val', 100000) / 100000;
      if (m.localName === 'alpha') alpha = v;
      else if (m.localName === 'lumMod' || m.localName === 'lumOff') {
        const hsl = rgbToHsl(rgb);
        hsl[2] = m.localName === 'lumMod' ? hsl[2] * v : Math.min(1, hsl[2] + v);
        rgb = hslToRgb(hsl);
      } else if (m.localName === 'satMod') {
        const hsl = rgbToHsl(rgb);
        hsl[1] = Math.min(1, hsl[1] * v);
        rgb = hslToRgb(hsl);
      } else if (m.localName === 'tint') rgb = rgb.map((x) => 255 - (255 - x) * v);
      else if (m.localName === 'shade') rgb = rgb.map((x) => x * v);
    }
    return { hex: toHex(rgb), alpha };
  }
  function schemeColor(name, ctx) {
    const hex = (ctx.theme.colors[ctx.clrMap[name] || name] || '000000').replace('#', '');
    return { hex: '#' + (/^[0-9a-f]{6}$/i.test(hex) ? hex : '000000'), alpha: 1 };
  }
  const cssColor = (c) => (!c ? null : c.alpha < 1 ? `rgba(${hexToRgb(c.hex.slice(1)).join(',')},${c.alpha.toFixed(3)})` : c.hex);

  /** A shape or background fill: null (not set), { none }, { color }, { grad, angle } or { image }. */
  function fillOf(pr, ctx, rels, X) {
    if (!pr) return null;
    if (kid(pr, 'noFill')) return { none: true };
    const solid = kid(pr, 'solidFill');
    if (solid) return { color: colorIn(solid, ctx) };
    const grad = kid(pr, 'gradFill');
    if (grad) {
      const stops = kids(kid(grad, 'gsLst'), 'gs')
        .map((g) => ({ pos: num(g, 'pos', 0), c: colorIn(g, ctx) }))
        .filter((g) => g.c)
        .sort((a, b) => a.pos - b.pos);
      if (stops.length) {
        const lin = kid(grad, 'lin');
        return { grad: [stops[0].c, stops[stops.length - 1].c], angle: lin ? num(lin, 'ang', 0) / 60000 + 90 : 180 };
      }
    }
    const blip = path(pr, ['blipFill', 'blip']);
    if (blip) {
      const r = rels[rid(blip)];
      if (r && X.media[r.target]) return { image: X.media[r.target] };
    }
    return null;
  }

  // ------------------------------------------------------------------ theme
  function readTheme(doc) {
    const colors = {};
    const scheme = doc && doc.getElementsByTagNameNS('*', 'clrScheme')[0];
    if (scheme)
      for (const c of scheme.children) {
        const v = c.children[0];
        if (v) colors[c.localName] = (v.localName === 'sysClr' ? attr(v, 'lastClr') : attr(v, 'val')) || '000000';
      }
    const fonts = doc && doc.getElementsByTagNameNS('*', 'fontScheme')[0];
    const face = (n) => attr(path(kid(fonts, n), ['latin']), 'typeface') || 'Calibri';
    return { colors, major: fonts ? face('majorFont') : 'Calibri Light', minor: fonts ? face('minorFont') : 'Calibri' };
  }

  // Fonts the console has (Montserrat…) keep their stack; Office fonts fall back to look-alikes.
  const FALLBACK = {
    calibri: "'Calibri', 'Carlito', 'Segoe UI', 'Helvetica Neue', Arial, sans-serif",
    'calibri light': "'Calibri Light', 'Calibri', 'Carlito', 'Segoe UI', 'Helvetica Neue', Arial, sans-serif",
    'segoe ui': "'Segoe UI', 'Helvetica Neue', Arial, sans-serif",
    'century gothic': "'Century Gothic', 'Avenir Next', 'Montserrat', Arial, sans-serif",
    'gill sans mt': "'Gill Sans MT', 'Gill Sans', 'Helvetica Neue', Arial, sans-serif",
    'trebuchet ms': "'Trebuchet MS', 'Helvetica Neue', Arial, sans-serif",
    aptos: "'Aptos', 'Segoe UI', 'Helvetica Neue', Arial, sans-serif",
    'aptos display': "'Aptos Display', 'Aptos', 'Segoe UI', 'Helvetica Neue', Arial, sans-serif",
  };
  function fontCss(name, ctx) {
    if (!name) return null;
    if (name === '+mj-lt' || name === '+mj-ea') name = ctx.theme.major;
    else if (name === '+mn-lt' || name === '+mn-ea') name = ctx.theme.minor;
    const key = name.toLowerCase();
    if (FALLBACK[key]) return FALLBACK[key];
    const serif = /serif|times|georgia|garamond|cambria|book|baskerville|palatino|lora|merriweather|playfair/i.test(name) && !/sans/i.test(name);
    return `'${name.replace(/'/g, '')}', ${serif ? 'Georgia, serif' : "'Helvetica Neue', Arial, sans-serif"}`;
  }

  // ------------------------------------------------------------------ placeholders
  function phOf(sp) {
    const nv = kid(sp, 'nvSpPr') || kid(sp, 'nvPicPr') || kid(sp, 'nvGraphicFramePr');
    const ph = path(nv, ['nvPr', 'ph']);
    return ph ? { type: attr(ph, 'type', 'body'), idx: attr(ph, 'idx') } : null;
  }
  const MASTER_TYPE = { ctrTitle: 'title', subTitle: 'body', obj: 'body' };
  function findPh(tree, ph, master) {
    if (!tree || !ph) return null;
    const list = [...tree.children].filter((c) => c.localName === 'sp' || c.localName === 'pic').map((sp) => ({ sp, ph: phOf(sp) })).filter((x) => x.ph);
    if (!master && ph.idx != null) {
      const byIdx = list.find((x) => x.ph.idx === ph.idx);
      if (byIdx) return byIdx.sp;
    }
    const t = master ? MASTER_TYPE[ph.type] || ph.type : ph.type;
    return (list.find((x) => (master ? MASTER_TYPE[x.ph.type] || x.ph.type : x.ph.type) === t) || {}).sp || null;
  }

  // ------------------------------------------------------------------ text
  const WING = { '§': '▪', Ø: '➢', ü: '✓', q: '❑', n: '■', l: '●', v: '❖', o: '○', w: '◆', Ü: '➔', '': '•' };
  function textOf(txBody, info, ctx, kind) {
    const out = { paras: [], sizes: [], colors: {}, fonts: {} };
    const lst = kid(txBody, 'lstStyle');
    const bodyPr = kid(txBody, 'bodyPr');
    const scale = num(kid(bodyPr, 'normAutofit'), 'fontScale', 100000) / 100000;
    const lnRed = num(kid(bodyPr, 'normAutofit'), 'lnSpcReduction', 0) / 100000;
    const styleKey = !info.ph ? 'otherStyle' : ['title', 'ctrTitle'].includes(info.ph.type) ? 'titleStyle' : ['body', 'subTitle', 'obj'].includes(info.ph.type) ? 'bodyStyle' : 'otherStyle';
    const lvlEl = (root, lvl) => kid(root, `lvl${lvl}pPr`);
    let autoNum = 0;
    for (const p of kids(txBody, 'p')) {
      const pPr = kid(p, 'pPr');
      const lvl = num(pPr, 'lvl', 0) + 1;
      // Paragraph settings, nearest first: this paragraph, the shape, its layout and master placeholders,
      // the master's text styles, the presentation defaults.
      const chain = [pPr, lvlEl(lst, lvl), lvlEl(kid(info.layoutTx, 'lstStyle'), lvl), lvlEl(kid(info.masterTx, 'lstStyle'), lvl), lvlEl(ctx.txStyles[styleKey], lvl), lvlEl(ctx.defaults, lvl)].filter(Boolean);
      const pick = (fn) => {
        for (const c of chain) {
          const v = fn(c);
          if (v != null) return v;
        }
        return null;
      };
      const algn = pick((c) => attr(c, 'algn'));
      const marL = pick((c) => num(c, 'marL'));
      const indent = pick((c) => num(c, 'indent'));
      const lnPct = pick((c) => num(path(c, ['lnSpc', 'spcPct']), 'val'));
      const spcBef = pick((c) => num(path(c, ['spcBef', 'spcPts']), 'val'));
      let bullet = null;
      for (const c of chain) {
        if (kid(c, 'buNone')) break;
        const ch = kid(c, 'buChar');
        if (ch) {
          const face = attr(kid(c, 'buFont'), 'typeface') || pick((x) => attr(kid(x, 'buFont'), 'typeface')) || '';
          const char = attr(ch, 'char', '•');
          bullet = /wingdings|symbol/i.test(face) ? WING[char] || '•' : char;
          break;
        }
        if (kid(c, 'buAutoNum')) {
          bullet = ++autoNum + '.';
          break;
        }
      }
      const runStyle = (rPr) => {
        const rchain = [rPr, ...chain.map((c) => kid(c, 'defRPr'))].filter(Boolean);
        const r = (fn) => {
          for (const c of rchain) {
            const v = fn(c);
            if (v != null) return v;
          }
          return null;
        };
        const sz = (r((c) => num(c, 'sz')) || 1800) * scale;
        let color = r((c) => colorIn(kid(c, 'solidFill'), ctx));
        if (!color) color = info.fontColor || schemeColor('tx1', ctx);
        return {
          px: (sz / 100) * 12700 * ctx.k,
          bold: r((c) => (c.hasAttribute('b') ? attr(c, 'b') === '1' || attr(c, 'b') === 'true' : null)) || false,
          italic: r((c) => (c.hasAttribute('i') ? attr(c, 'i') === '1' || attr(c, 'i') === 'true' : null)) || false,
          under: r((c) => (c.hasAttribute('u') ? attr(c, 'u') !== 'none' : null)) || false,
          caps: r((c) => attr(c, 'cap')) === 'all',
          color: cssColor(color),
          font: fontCss(r((c) => attr(kid(c, 'latin'), 'typeface')) || (styleKey === 'titleStyle' ? '+mj-lt' : '+mn-lt'), ctx),
        };
      };
      const runs = [];
      for (const r of p.children) {
        if (r.localName === 'r' || r.localName === 'fld') runs.push({ t: kid(r, 't')?.textContent || '', st: runStyle(kid(r, 'rPr')) });
        else if (r.localName === 'br') runs.push({ br: true, st: runStyle(kid(r, 'rPr')) });
      }
      const endSt = runStyle(kid(p, 'endParaRPr'));
      runs.forEach((r) => {
        if (r.t && r.t.trim()) {
          out.sizes.push(r.st.px);
          out.colors[r.st.color] = (out.colors[r.st.color] || 0) + r.t.length;
          out.fonts[r.st.font] = (out.fonts[r.st.font] || 0) + r.t.length;
        }
      });
      out.paras.push({ algn, marL, indent, lnPct, spcBef, bullet: runs.some((r) => r.t && r.t.trim()) ? bullet : null, runs, endSt, lnRed });
    }
    return out;
  }
  const most = (counts) => Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  /** Paragraphs → the slide maker's text HTML, sizes relative to the element's base size. */
  function textHtml(t, base, ctx) {
    const color = most(t.colors);
    const font = most(t.fonts);
    const firstAlign = t.paras.find((p) => p.runs.some((r) => r.t))?.algn || t.paras[0]?.algn || 'l';
    const ALIGN = { l: 'left', ctr: 'center', r: 'right', just: 'justify', dist: 'justify' };
    const html = t.paras
      .map((p) => {
        const css = [];
        if ((p.algn || 'l') !== firstAlign) css.push(`text-align:${ALIGN[p.algn] || 'left'}`);
        if (p.marL) css.push(`padding-left:${Math.round(p.marL * ctx.k)}px`);
        if (p.bullet && p.indent) css.push(`text-indent:${Math.round(p.indent * ctx.k)}px`);
        if (p.lnPct && Math.abs(p.lnPct / 100000 - 1) > 0.02) css.push(`line-height:${((1.2 * p.lnPct) / 100000) * (1 - (p.lnRed || 0))}`);
        if (p.spcBef) css.push(`margin-top:${((p.spcBef / 100) * 12700 * ctx.k).toFixed(0)}px`);
        const spans = p.runs
          .map((r) => {
            if (r.br) return '<br>';
            if (!r.t) return '';
            const s = [];
            if (Math.abs(r.st.px - base) > 0.5) s.push(`font-size:${(r.st.px / base).toFixed(3)}em`);
            if (r.st.color && r.st.color !== color) s.push(`color:${r.st.color}`);
            if (r.st.font && r.st.font !== font) s.push(`font-family:${r.st.font.replace(/"/g, "'")}`);
            if (r.st.bold) s.push('font-weight:700');
            if (r.st.italic) s.push('font-style:italic');
            if (r.st.under) s.push('text-decoration:underline');
            if (r.st.caps) s.push('text-transform:uppercase');
            return s.length ? `<span style="${s.join(';')}">${esc(r.t)}</span>` : esc(r.t);
          })
          .join('');
        const bullet = p.bullet ? `${esc(p.bullet)} ` : '';
        const emptySize = Math.abs(p.endSt.px - base) > 0.5 ? ` style="font-size:${(p.endSt.px / base).toFixed(3)}em"` : '';
        return spans.replace(/<br>$/, '') ? `<div${css.length ? ` style="${css.join(';')}"` : ''}>${bullet}${spans}</div>` : `<div${emptySize}><br></div>`;
      })
      .join('');
    return { html, color, font, align: ALIGN[firstAlign] || 'left' };
  }

  // ------------------------------------------------------------------ shapes
  function xfrmOf(spPr) {
    const x = kid(spPr, 'xfrm');
    const off = kid(x, 'off');
    const ext = kid(x, 'ext');
    if (!off || !ext) return null;
    return { x: num(off, 'x', 0), y: num(off, 'y', 0), cx: num(ext, 'cx', 0), cy: num(ext, 'cy', 0), rot: num(x, 'rot', 0) / 60000 };
  }

  function convertTree(tree, ctx, rels, X, layer, tf, out) {
    for (const sp of tree ? tree.children : []) {
      const name = sp.localName;
      if (name === 'grpSp') {
        const x = kid(kid(sp, 'grpSpPr'), 'xfrm');
        const off = kid(x, 'off');
        const ext = kid(x, 'ext');
        const chOff = kid(x, 'chOff');
        const chExt = kid(x, 'chExt');
        if (off && ext && chOff && chExt) {
          const sx = num(ext, 'cx', 1) / (num(chExt, 'cx', 1) || 1);
          const sy = num(ext, 'cy', 1) / (num(chExt, 'cy', 1) || 1);
          const inner = (b) => tf({ x: num(off, 'x') + (b.x - num(chOff, 'x')) * sx, y: num(off, 'y') + (b.y - num(chOff, 'y')) * sy, cx: b.cx * sx, cy: b.cy * sy, rot: b.rot });
          convertTree(sp, ctx, rels, X, layer, inner, out);
        } else convertTree(sp, ctx, rels, X, layer, tf, out);
        continue;
      }
      if (name === 'graphicFrame') {
        if (!layer) out.skipped++;
        continue;
      }
      if (!['sp', 'pic', 'cxnSp'].includes(name)) continue;
      const ph = phOf(sp);
      if (layer && ph) continue; // layout/master placeholders are only templates
      const layoutSp = ph ? findPh(ctx.layoutTree, ph, false) : null;
      const masterSp = ph ? findPh(ctx.masterTree, ph, true) : null;
      const spPr = kid(sp, 'spPr');
      let box = xfrmOf(spPr) || xfrmOf(kid(layoutSp, 'spPr')) || xfrmOf(kid(masterSp, 'spPr'));
      if (!box) continue;
      box = tf(box);
      const geo = { x: ctx.ox + box.x * ctx.k, y: ctx.oy + box.y * ctx.k, w: Math.max(1, box.cx * ctx.k), h: Math.max(1, box.cy * ctx.k), rot: box.rot ? Math.round(box.rot * 10) / 10 : 0 };
      const round = (e) => Object.assign(e, { x: Math.round(e.x), y: Math.round(e.y), w: Math.round(e.w), h: Math.round(e.h) });

      if (name === 'pic') {
        const blip = path(sp, ['blipFill', 'blip']);
        const r = rels[rid(blip)];
        let file = r && X.media[r.target];
        // A video: PowerPoint links the movie and shows a poster picture.
        const movie = sp.getElementsByTagNameNS('*', 'media')[0];
        const vf = path(sp, ['nvPicPr', 'nvPr', 'videoFile']);
        const mv = (movie && rels[rid(movie)]) || (vf && rels[rid(vf, 'link')]);
        if (mv && X.media[mv.target]) file = X.media[mv.target];
        if (!file) {
          out.skipped++;
          continue;
        }
        const crop = path(sp, ['blipFill', 'srcRect']);
        out.els.push(round({ id: nid(), type: 'image', ...geo, file, fit: crop && [...crop.attributes].length ? 'cover' : 'fill', radius: 0 }));
        continue;
      }

      // Shape: fill and outline (explicit, or from the theme style), then its words.
      const style = kid(sp, 'style');
      let fill = fillOf(spPr, ctx, rels, X);
      if (!fill && style) {
        const ref = kid(style, 'fillRef');
        if (ref && num(ref, 'idx', 0) > 0) fill = { color: colorIn(ref, ctx) };
      }
      const ln = kid(spPr, 'ln');
      let line = null;
      if (ln && !kid(ln, 'noFill')) {
        const lc = colorIn(kid(ln, 'solidFill'), ctx);
        if (lc) line = { color: cssColor(lc), w: Math.max(1, (num(ln, 'w', 12700) || 12700) * ctx.k) };
      } else if (!ln && style && name !== 'sp') {
        const ref = kid(style, 'lnRef');
        if (ref && num(ref, 'idx', 0) > 0) line = { color: cssColor(colorIn(ref, ctx)), w: Math.max(1, 12700 * ctx.k) };
      }
      const prst = attr(kid(spPr, 'prstGeom'), 'prst') || 'rect';
      if (name === 'cxnSp' || prst === 'line' || prst.startsWith('straightConnector')) {
        if (line) out.els.push(round({ id: nid(), type: 'shape', shape: 'line', ...geo, y: geo.y + geo.h / 2 - 1, h: Math.max(2, line.w), fill: line.color, strokeW: Math.max(2, Math.round(line.w)) }));
        continue;
      }
      const visibleFill = fill && !fill.none && (fill.color || fill.grad || fill.image);
      if (visibleFill || line) {
        const e = { id: nid(), type: 'shape', shape: prst === 'ellipse' ? 'ellipse' : 'rect', ...geo };
        if (fill?.image) Object.assign(e, { type: 'image', file: fill.image, fit: 'cover' });
        else if (fill?.grad) Object.assign(e, { fill: cssColor(fill.grad[0]), fill2: cssColor(fill.grad[1]), angle: Math.round(fill.angle) });
        else if (fill?.color) e.fill = cssColor(fill.color);
        else e.fill = 'transparent';
        if (prst === 'roundRect') e.radius = Math.round(Math.min(geo.w, geo.h) * 0.1667);
        if (line) Object.assign(e, { stroke: line.color, strokeW: Math.round(line.w) });
        out.els.push(round(e));
      }
      const tx = kid(sp, 'txBody');
      if (!tx || !tx.textContent.trim()) continue;
      const info = { ph, layoutTx: kid(layoutSp, 'txBody'), masterTx: kid(masterSp, 'txBody'), fontColor: style ? colorIn(kid(style, 'fontRef'), ctx) : null };
      const t = textOf(tx, info, ctx);
      if (!t.sizes.length) continue;
      const base = Math.max(8, Math.round(t.sizes.reduce((a, b) => Math.max(a, b), 0)));
      const { html, color, font, align } = textHtml(t, base, ctx);
      const bodyPr = kid(tx, 'bodyPr');
      const anchorOf = (b) => attr(b, 'anchor');
      const anchor = anchorOf(bodyPr) || anchorOf(kid(info.layoutTx, 'bodyPr')) || anchorOf(kid(info.masterTx, 'bodyPr')) || 't';
      const ins = (a, d) => Math.round((num(bodyPr, a) ?? num(kid(info.layoutTx, 'bodyPr'), a) ?? num(kid(info.masterTx, 'bodyPr'), a) ?? d) * ctx.k);
      const lnPct = t.paras.find((p) => p.lnPct)?.lnPct;
      out.els.push(
        round({
          id: nid(),
          type: 'text',
          ...geo,
          html,
          font: font || fontCss('+mn-lt', ctx),
          size: base,
          weight: 400,
          color: color || '#000000',
          align,
          valign: { ctr: 'middle', b: 'bottom' }[anchor] || 'top',
          lh: lnPct ? +((1.2 * lnPct) / 100000).toFixed(2) : 1.2,
          pad: [ins('tIns', 45720), ins('rIns', 91440), ins('bIns', 45720), ins('lIns', 91440)],
          fit: true,
        })
      );
    }
  }

  function backgroundOf(cSld, ctx, rels, X) {
    const bg = kid(cSld, 'bg');
    if (!bg) return null;
    const pr = kid(bg, 'bgPr');
    if (pr) return fillOf(pr, ctx, rels, X);
    const ref = kid(bg, 'bgRef');
    if (ref) return { color: colorIn(ref, ctx) };
    return null;
  }

  /** X = { xml, media } from the main process → { slides: [doc], skipped, size }. */
  function convert(X) {
    const pres = parse(X.xml['ppt/presentation.xml']);
    const sz = pres.getElementsByTagNameNS('*', 'sldSz')[0];
    const cx = num(sz, 'cx', 12192000);
    const cy = num(sz, 'cy', 6858000);
    const k = Math.min(W / cx, H / cy);
    const presRels = relsOf(X, 'ppt/presentation.xml');
    const defaults = pres.getElementsByTagNameNS('*', 'defaultTextStyle')[0] || null;
    const ids = [...pres.getElementsByTagNameNS('*', 'sldId')].map((s) => rid(s, 'id'));
    const slides = [];
    let skipped = 0;
    for (const rid of ids) {
      const part = presRels[rid]?.target;
      const doc = parse(X.xml[part]);
      if (!doc) continue;
      const sld = doc.documentElement;
      if (attr(sld, 'show') === '0') continue; // hidden slide
      const rels = relsOf(X, part);
      const layoutPart = relOfType(rels, 'slideLayout')?.target;
      const layoutDoc = parse(X.xml[layoutPart]);
      const layoutRels = layoutPart ? relsOf(X, layoutPart) : {};
      const masterPart = relOfType(layoutRels, 'slideMaster')?.target;
      const masterDoc = parse(X.xml[masterPart]);
      const masterRels = masterPart ? relsOf(X, masterPart) : {};
      const themeDoc = parse(X.xml[relOfType(masterRels, 'theme')?.target]);
      const master = masterDoc?.documentElement;
      const layout = layoutDoc?.documentElement;
      const clrMap = {};
      const cm = kid(master, 'clrMap');
      if (cm) for (const a of cm.attributes) clrMap[a.name] = a.value;
      const ovr = path(sld, ['clrMapOvr', 'overrideClrMapping']);
      if (ovr) for (const a of ovr.attributes) clrMap[a.name] = a.value;
      const txStyles = {};
      for (const k2 of ['titleStyle', 'bodyStyle', 'otherStyle']) txStyles[k2] = path(master, ['txStyles', k2]);
      const ctx = {
        k,
        ox: (W - cx * k) / 2,
        oy: (H - cy * k) / 2,
        theme: readTheme(themeDoc),
        clrMap,
        txStyles,
        defaults,
        layoutTree: path(layout, ['cSld', 'spTree']),
        masterTree: path(master, ['cSld', 'spTree']),
      };
      const fill = backgroundOf(kid(sld, 'cSld'), ctx, rels, X) || backgroundOf(kid(layout, 'cSld'), ctx, layoutRels, X) || backgroundOf(kid(master, 'cSld'), ctx, masterRels, X) || { color: { hex: '#ffffff', alpha: 1 } };
      const bg = { color: '#ffffff' };
      if (fill.image) Object.assign(bg, { image: fill.image, color: '#000000' });
      else if (fill.grad) Object.assign(bg, { gradient: true, color: cssColor(fill.grad[0]), color2: cssColor(fill.grad[1]), angle: Math.round(fill.angle) });
      else if (fill.color) bg.color = fill.color.hex;
      const out = { els: [], skipped: 0 };
      const id = (b) => b;
      const showMaster = attr(sld, 'showMasterSp') !== '0';
      if (showMaster && attr(layout, 'showMasterSp') !== '0') convertTree(ctx.masterTree, ctx, masterRels, X, true, id, out);
      if (showMaster) convertTree(ctx.layoutTree, ctx, layoutRels, X, true, id, out);
      convertTree(path(sld, ['cSld', 'spTree']), ctx, rels, X, false, id, out);
      skipped += out.skipped;
      const title = out.els.find((e) => e.type === 'text');
      slides.push({ id: nid(), name: title ? title.html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim().slice(0, 60) : '', bg, els: out.els });
    }
    return { slides, skipped, wide: cx / cy > 1.5 };
  }

  window.PptxImport = { convert };
})();
