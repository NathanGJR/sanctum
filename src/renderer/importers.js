// Song import: straight from Holyrics (its API Server), or from files (.txt, OpenLyrics .xml).
// Holyrics keeps its songs in a locked file, so they come through Holyrics itself. Sanctum finds Holyrics on this
// computer or the church network, imports every song in one go, can pick up new ones each time it starts, and
// downloads the free Bible versions Holyrics has (Holyrics gives their names, not their text).
// Uses the console's helpers (modal, btn, S, saveLib…) from operator.js.

/** One Holyrics song → a Sanctum song. Slides that share a description become one section. */
function holyricsToSong(h) {
  const sections = [];
  (Array.isArray(h.slides) ? h.slides : []).forEach((sl, i) => {
    const text = String(sl.text ?? '').replace(/\r/g, '').replace(/\n{2,}/g, '\n').trim();
    if (!text) return;
    const label = String(sl.slide_description || '').trim();
    const last = sections[sections.length - 1];
    if (last && label && last.label === label && last.idx[last.idx.length - 1] === i) {
      last.blocks.push(text);
      last.idx.push(i + 1);
    } else sections.push({ label, blocks: [text], idx: [i + 1] });
  });
  // A label used twice for different words gets a number: "Chorus", "Chorus 2".
  const seen = new Map();
  sections.forEach((sec) => {
    if (!sec.label) return;
    const n = (seen.get(sec.label) || 0) + 1;
    seen.set(sec.label, n);
    if (n > 1) sec.label += ' ' + n;
  });
  const lyrics = sections.map((sec) => (sec.label ? `[${sec.label}]\n` : '') + sec.blocks.join('\n\n')).join('\n\n');
  // Holyrics keeps the sung order as slide numbers ("1,2,3,2,2"); turn it into V1 C V2 C.
  let arrangement = '';
  const abbr = sections.map((s) => (s.label ? abbrevLabel(s.label) : ''));
  if (h.order && sections.length && abbr.every(Boolean) && new Set(abbr).size === abbr.length) {
    const bySlide = new Map();
    sections.forEach((sec, k) => sec.idx.forEach((i) => bySlide.set(i, k)));
    const seq = [];
    String(h.order)
      .split(',')
      .map((x) => +x.trim())
      .forEach((i) => {
        const k = bySlide.get(i);
        if (k != null && (seq[seq.length - 1] !== k || sections[k].idx[0] === i)) seq.push(k);
      });
    const natural = seq.length === sections.length && seq.every((k, j) => k === j);
    if (seq.length && !natural) arrangement = seq.map((k) => abbr[k]).join(' ');
  }
  return {
    title: String(h.title || '').trim() || 'Untitled song',
    author: [h.artist, h.author].map((x) => String(x || '').trim()).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(' / '),
    ccli: '',
    copyright: String(h.copyright || '').trim(),
    arrangement,
    lyrics,
    holyricsId: h.id != null ? String(h.id) : undefined,
  };
}

const OPENLYRICS_NAMES = { v: 'Verse', c: 'Chorus', b: 'Bridge', p: 'Pre-Chorus', e: 'Ending', i: 'Intro', o: 'Other' };
/** OpenLyrics XML (exported by OpenLP, Holyrics and others) → a song. */
function openLyricsToSong(xml, fallbackTitle) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) return null;
  const q = (sel, root = doc) => [...root.getElementsByTagName(sel)];
  const song = q('song')[0];
  if (!song) return null;
  const title = q('title')[0]?.textContent.trim() || fallbackTitle;
  const authors = q('author').map((a) => a.textContent.trim()).filter(Boolean);
  const ccli = q('ccliNo')[0]?.textContent.trim() || '';
  const linesText = (lines) => {
    let out = '';
    lines.childNodes.forEach(function walk(n) {
      if (n.nodeType === 3) out += n.textContent;
      else if (n.nodeName === 'br') out += '\n';
      else if (n.nodeName !== 'comment') n.childNodes.forEach(walk);
    });
    return out
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .join('\n');
  };
  const labelOf = (name) => {
    const m = /^([a-z])(\d*)([a-z]?)$/i.exec(name || '');
    if (!m) return name || '';
    return [OPENLYRICS_NAMES[m[1].toLowerCase()] || name, m[2]].filter(Boolean).join(' ');
  };
  const verses = q('verse').map((v) => ({ key: v.getAttribute('name') || '', label: labelOf(v.getAttribute('name')), blocks: q('lines', v).map(linesText).filter(Boolean) }));
  const lyrics = verses
    .filter((v) => v.blocks.length)
    .map((v) => (v.label ? `[${v.label}]\n` : '') + v.blocks.join('\n\n'))
    .join('\n\n');
  const order = q('verseOrder')[0]?.textContent.trim() || '';
  const arrangement = order
    ? order
        .split(/\s+/)
        .map((k) => verses.find((v) => v.key === k))
        .filter(Boolean)
        .map((v) => abbrevLabel(v.label))
        .join(' ')
    : '';
  return { title, author: authors.join(' / '), ccli, arrangement, lyrics };
}

/** A plain text file: the file name is the title unless the first line says "Title: …". */
function textToSong(name, text) {
  let lines = String(text).replace(/\r/g, '').split('\n');
  let title = name;
  let author = '';
  while (lines.length && /^(title|author|artist|ccli)\s*:/i.test(lines[0])) {
    const [, k, v] = /^(\w+)\s*:\s*(.*)$/.exec(lines.shift());
    if (/title/i.test(k)) title = v.trim() || title;
    else if (/author|artist/i.test(k)) author = v.trim();
  }
  return { title, author, ccli: '', arrangement: '', lyrics: lines.join('\n').trim() };
}

function filesToSongs(files) {
  const out = [];
  for (const f of files) {
    if (f.ext === '.xml') {
      const s = openLyricsToSong(f.text, f.name);
      if (s) out.push(s);
    } else out.push(textToSong(f.name, f.text));
  }
  return out.filter((s) => s.lyrics.trim());
}

const songKey = (t) => normTxt(t).replace(/\s+/g, ' ');

/** The import window: pick a source, check the list, import. */
function openSongImport(start = 'holyrics') {
  const saved = S.settings.holyrics || {};
  const body = document.createElement('div');
  body.className = 'song-import';
  body.innerHTML = `
    <div class="si-tabs seg"><button data-src="holyrics">${icon('link')}From Holyrics</button><button data-src="files">${icon('upload')}From files</button></div>
    <div class="si-src" data-pane="holyrics">
      <p class="lead">Holyrics keeps its songs locked inside its own files, so Sanctum asks Holyrics for them. It finds Holyrics by itself, on this computer or on the church network. In Holyrics, once:</p>
      <ol class="steps">
        <li>Open <b>File → Settings → API Server</b> and switch it on.</li>
        <li>Under <b>manage permissions</b>, add a token and allow it to read songs and Bible versions. Paste the token here.</li>
      </ol>
      <div class="form-grid three" style="margin-top:12px">
        <div class="field"><label>Token</label><input id="hToken" type="password" spellcheck="false" placeholder="paste the token" value="${esc(saved.token || '')}"></div>
        <div class="field"><label>Address</label><input id="hHost" value="${esc(saved.host || '')}" spellcheck="false" placeholder="found by itself"></div>
        <div class="field"><label>Port</label><input id="hPort" type="number" value="${esc(saved.port || '')}" placeholder="found by itself"></div>
      </div>
      <label class="chk" style="margin-top:8px"><input type="checkbox" id="hAuto" ${saved.auto ? 'checked' : ''}>Each time Sanctum starts, get new and changed songs from Holyrics</label>
      <div class="si-actions"><button class="btn primary" id="hAll">${icon('download')}Import all songs</button><button class="btn" id="hGo">${icon('check')}Choose songs…</button><button class="btn" id="hFind">${icon('search')}Find Holyrics</button><span class="muted" id="hMsg"></span></div>
      <div class="hol-bibles hidden" id="hBibles"></div>
    </div>
    <div class="si-src" data-pane="files">
      <p class="lead">Plain text files (<code>.txt</code>, one song each — the file name becomes the title) or OpenLyrics files (<code>.xml</code>, from OpenLP, Holyrics, OpenSong and others). You can also drop files onto the song list.</p>
      <div class="si-actions"><button class="btn primary" id="fGo">${icon('upload')}Choose files…</button><span class="muted" id="fMsg"></span></div>
    </div>
    <div class="si-review hidden">
      <div class="si-review-head"><label class="chk"><input type="checkbox" id="siAll" checked><b id="siCount"></b></label><span class="spacer"></span>
        <label class="chk" title="Songs that came from Holyrics before are replaced with the new words"><input type="checkbox" id="siUpdate" checked>Update songs imported before</label></div>
      <ul class="si-list" id="siList"></ul>
    </div>`;
  let found = [];
  const goBtn = btn('Import', 'primary', () => doImport(), 'download');
  goBtn.disabled = true;
  const { close } = modal({ title: 'Import songs', body, size: 'wide', footer: [btn('Cancel', '', () => close()), spacer(), goBtn] });
  const tab = (src) => {
    $$('[data-src]', body).forEach((b) => b.classList.toggle('active', b.dataset.src === src));
    $$('.si-src', body).forEach((p) => p.classList.toggle('hidden', p.dataset.pane !== src));
  };
  $$('[data-src]', body).forEach((b) => (b.onclick = () => tab(b.dataset.src)));
  tab(start);

  const status = (s) => {
    const byHolyrics = new Map(S.lib.songs.filter((x) => x.holyricsId).map((x) => [x.holyricsId, x]));
    const byTitle = new Map(S.lib.songs.map((x) => [songKey(x.title), x]));
    if (s.holyricsId && byHolyrics.has(s.holyricsId)) return { kind: 'update', song: byHolyrics.get(s.holyricsId) };
    if (byTitle.has(songKey(s.title))) return { kind: 'have', song: byTitle.get(songKey(s.title)) };
    return { kind: 'new' };
  };
  const review = (songs) => {
    found = songs.map((s) => ({ s, st: status(s), on: true }));
    found.forEach((f) => (f.on = f.st.kind !== 'have'));
    $('.si-review', body).classList.remove('hidden');
    const list = $('#siList', body);
    list.innerHTML = '';
    found.forEach((f, i) => {
      const li = document.createElement('li');
      const tag = { new: '', update: '<span class="si-tag up">update</span>', have: '<span class="si-tag">already in library</span>' }[f.st.kind];
      li.innerHTML = `<label class="chk"><input type="checkbox" data-i="${i}" ${f.on ? 'checked' : ''}><span class="si-t"><b>${esc(f.s.title)}</b>${f.s.author ? ` <span class="muted">· ${esc(f.s.author)}</span>` : ''}<span class="si-l">${esc(firstLyric(f.s.lyrics))}</span></span></label>${tag}`;
      list.appendChild(li);
    });
    $$('input[data-i]', list).forEach((c) => (c.onchange = () => ((found[+c.dataset.i].on = c.checked), count())));
    count();
  };
  const count = () => {
    const n = found.filter((f) => f.on).length;
    $('#siCount', body).textContent = `${n} of ${plural(found.length, 'song')} selected`;
    $('#siAll', body).checked = n === found.length;
    $('#siAll', body).indeterminate = n > 0 && n < found.length;
    goBtn.disabled = !n;
    $('span', goBtn).textContent = n ? `Import ${plural(n, 'song')}` : 'Import';
  };
  $('#siAll', body).onchange = (e) => {
    found.forEach((f) => (f.on = e.target.checked));
    $$('input[data-i]', body).forEach((c) => (c.checked = e.target.checked));
    count();
  };

  const msg = (text, err = false) => {
    $('#hMsg', body).textContent = text;
    $('#hMsg', body).classList.toggle('err', err);
  };
  const busy = (on) => ['#hAll', '#hGo', '#hFind'].forEach((id) => ($(id, body).disabled = on));
  /** The songs from Holyrics: found by itself if the address is not known (or has moved). */
  const fetchHolyrics = async () => {
    const conn = await holyricsConnect({ host: $('#hHost', body).value.trim(), port: $('#hPort', body).value.trim(), token: $('#hToken', body).value.trim() }, msg);
    $('#hHost', body).value = conn.host;
    $('#hPort', body).value = conn.port;
    msg('Getting the songs from Holyrics…');
    const raw = await api.songs.holyrics(conn);
    S.settings.holyrics = { host: conn.host, port: conn.port, token: conn.token, auto: $('#hAuto', body).checked };
    saveSettings();
    showHolyricsBibles(conn, $('#hBibles', body));
    return raw;
  };
  $('#hAuto', body).onchange = (e) => {
    S.settings.holyrics = { ...(S.settings.holyrics || {}), auto: e.target.checked };
    saveSettings();
  };
  $('#hFind', body).onclick = async () => {
    busy(true);
    try {
      msg('Looking for Holyrics on this computer and the church network…');
      const r = await api.songs.holyricsFind({ host: $('#hHost', body).value.trim(), port: $('#hPort', body).value.trim() });
      if (!r.found) msg(holyricsNotFound(r), true);
      else {
        $('#hHost', body).value = r.found.host;
        $('#hPort', body).value = r.found.port;
        msg(`Found Holyrics on ${r.found.where} (port ${r.found.port}).`);
      }
    } catch (e) {
      msg(cleanErr(e), true);
    }
    busy(false);
  };
  // Every song, straight in: new ones added, ones imported before brought up to date.
  $('#hAll', body).onclick = async () => {
    busy(true);
    try {
      const raw = await fetchHolyrics();
      const r = applyHolyricsSongs(raw, { update: true, adopt: false });
      msg(r.total ? `Done: ${[r.added && `${plural(r.added, 'new song')}`, r.updated && `${plural(r.updated, 'song')} brought up to date`, r.same && `${plural(r.same, 'song')} already here`].filter(Boolean).join(', ')}.` : 'Holyrics answered, but has no songs with words.');
      if (r.added || r.updated) toast(`From Holyrics: ${[r.added && plural(r.added, 'new song'), r.updated && plural(r.updated, 'updated song')].filter(Boolean).join(', ')}`);
    } catch (e) {
      msg(cleanErr(e), true);
    }
    busy(false);
  };
  $('#hGo', body).onclick = async () => {
    busy(true);
    try {
      const raw = await fetchHolyrics();
      const songs = (raw || []).filter((h) => h && !h.archived).map(holyricsToSong).filter((s) => s.lyrics.trim());
      msg(songs.length ? `Found ${plural(songs.length, 'song')} in Holyrics.` : 'Holyrics answered, but has no songs with words.');
      review(songs);
    } catch (e) {
      msg(cleanErr(e), true);
    }
    busy(false);
  };
  $('#fGo', body).onclick = async () => {
    const files = await api.songs.pickFiles();
    if (!files.length) return;
    const songs = filesToSongs(files);
    $('#fMsg', body).textContent = `Read ${plural(songs.length, 'song')} from ${plural(files.length, 'file')}.`;
    review(songs);
  };
  const doImport = () => {
    const update = $('#siUpdate', body).checked;
    let added = 0;
    let updated = 0;
    for (const f of found.filter((x) => x.on)) {
      const { holyricsId, copyright, ...rest } = f.s;
      const from = holyricsId ? { holyricsId, holyricsSig: holyricsSig(f.s) } : {};
      if (f.st.kind === 'update' && update) {
        Object.assign(f.st.song, rest, from);
        updated++;
      } else {
        S.lib.songs.push({ id: uid(), ...rest, ...from, ...(copyright ? { copyright } : {}) });
        added++;
      }
    }
    songIdx.clear();
    saveLib();
    close();
    renderSongs();
    if (S.view.songs) refreshAfterSettings();
    toast([added && `Imported ${plural(added, 'song')}`, updated && `updated ${plural(updated, 'song')}`].filter(Boolean).join(', ') || 'Nothing imported');
  };
}

// ---------------------------------------------------------------- Holyrics: finding it, every song, Bible versions
/** What a Holyrics song said when it was imported: a changed one is updated, one edited only here is left alone. */
function holyricsSig(s) {
  const t = [s.title, s.author, s.arrangement, s.lyrics].join('\u0000');
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36) + ':' + t.length;
}
const holyricsNotFound = (r) =>
  r.installed
    ? 'Holyrics is on this computer, but it did not answer. Open Holyrics and switch on File → Settings → API Server, then try again.'
    : 'Could not find Holyrics on this computer or the church network. Open Holyrics with its API Server switched on (File → Settings → API Server), or type its address and port.';
/** Where Holyrics is: what was typed (or found before), or found now. */
async function holyricsConnect(conn, say = () => {}, { scan = true } = {}) {
  if (!conn.token) throw new Error('Paste the token from Holyrics → File → Settings → API Server (manage permissions) first.');
  if (conn.port) {
    try {
      await api.songs.holyricsBibles({ ...conn, host: conn.host || 'localhost' }).catch((e) => {
        if (/did not answer|not with song data/i.test(cleanErr(e))) throw e; // somewhere else now
      });
      return { ...conn, host: conn.host || 'localhost' };
    } catch {}
  }
  say(scan ? 'Looking for Holyrics on this computer and the church network…' : 'Looking for Holyrics…');
  const r = await api.songs.holyricsFind({ host: conn.host, port: conn.port, quick: !scan });
  if (!r.found) throw new Error(holyricsNotFound(r));
  return { ...conn, host: r.found.host, port: String(r.found.port) };
}
/**
 * Holyrics songs into the library. New ones are added; ones imported before are brought up to date when Holyrics
 * has changed them (adopt: songs imported before this was remembered are only marked, never overwritten).
 * A song with the same name that did not come from Holyrics is left alone.
 */
function applyHolyricsSongs(raw, { update = true, adopt = false } = {}) {
  const songs = (raw || []).filter((h) => h && !h.archived).map(holyricsToSong).filter((s) => s.lyrics.trim());
  const byH = new Map(S.lib.songs.filter((x) => x.holyricsId).map((x) => [x.holyricsId, x]));
  const byTitle = new Map(S.lib.songs.map((x) => [songKey(x.title), x]));
  let added = 0;
  let updated = 0;
  let same = 0;
  for (const s of songs) {
    const { holyricsId, copyright, ...rest } = s;
    const sig = holyricsSig(s);
    const mine = holyricsId && byH.get(holyricsId);
    if (mine) {
      if (mine.holyricsSig === sig || !update) same++;
      else if (adopt && !mine.holyricsSig) {
        mine.holyricsSig = sig;
        same++;
      } else {
        Object.assign(mine, rest, { holyricsSig: sig }, copyright ? { copyright } : {});
        updated++;
      }
      continue;
    }
    if (byTitle.has(songKey(s.title))) {
      same++;
      continue;
    }
    const song = { id: uid(), ...rest, ...(holyricsId ? { holyricsId, holyricsSig: sig } : {}), ...(copyright ? { copyright } : {}) };
    S.lib.songs.push(song);
    byTitle.set(songKey(song.title), song);
    added++;
  }
  if (added || updated) {
    songIdx.clear();
    saveLib();
    renderSongs();
    if (S.view.songs) refreshAfterSettings();
  }
  return { total: songs.length, added, updated, same };
}
// Holyrics names a version "en_kjv"; the free library Sanctum downloads from calls some of them differently.
const HOLYRICS_BIBLE_ALIASES = { bbe: 'basicenglish', dra: 'douayrheims', drb: 'douayrheims', dr: 'douayrheims', wbt: 'wb', webster: 'wb', tyn: 'tyndale', wyc: 'wycliffe', kja: 'kjva', ylt98: 'ylt' };
/** The Bible versions Holyrics has, and which of them Sanctum can download (the free ones). */
async function showHolyricsBibles(conn, box) {
  if (!box) return;
  let list;
  try {
    list = await api.songs.holyricsBibles(conn);
  } catch (e) {
    box.classList.remove('hidden');
    box.innerHTML = `<div class="muted">Holyrics did not list its Bible versions${/token|permission/i.test(cleanErr(e)) ? ': allow the token to read them too' : ''}.</div>`;
    return;
  }
  if (!list.length) return box.classList.add('hidden');
  let cat = [];
  try {
    cat = await api.bible.catalog();
  } catch {}
  const have = new Set(S.installed.map((b) => b.abbr.toLowerCase()));
  const rows = list.map((b) => {
    const code = (b.version || b.key).toLowerCase().replace(/^[a-z]{2,3}[_-]/, '');
    const want = HOLYRICS_BIBLE_ALIASES[code] || code;
    const hit = cat.find((c) => c.abbr.toLowerCase() === want) || cat.find((c) => normTxt(c.name) === normTxt(b.title));
    return { ...b, code, abbr: hit?.abbr || '', name: hit?.name || b.title, here: hit ? have.has(hit.abbr.toLowerCase()) : have.has(want) };
  });
  const toGet = rows.filter((r) => r.abbr && !r.here);
  box.classList.remove('hidden');
  box.innerHTML =
    `<div class="hb-head"><b>Bible versions in Holyrics</b>${toGet.length ? `<button class="btn primary" id="hbGet">${icon('download')}Download the free ones (${toGet.length})</button>` : ''}</div>` +
    `<ul class="hb-list">${rows
      .map(
        (r) =>
          `<li><span class="hb-n">${esc(r.title || r.code.toUpperCase())}</span>${r.here ? '<span class="si-tag">in Sanctum</span>' : r.abbr ? '<span class="si-tag up">free — Sanctum downloads it</span>' : '<span class="si-tag lic">licensed — import a file you are allowed to use</span>'}</li>`
      )
      .join('')}</ul>` +
    `<p class="muted" style="margin:6px 0 0">Holyrics does not hand out the words of its Bibles, so Sanctum downloads the free versions itself. Licensed ones (NIV, NKJV, ESV…) cannot be copied: import a file you are licensed to use in Settings → Bible translations.</p>`;
  const get = $('#hbGet', box);
  if (get)
    get.onclick = async () => {
      get.disabled = true;
      for (const r of toGet) {
        $('span', get).textContent = `Downloading ${r.abbr.toUpperCase()}…`;
        await quickDownload(r.abbr);
      }
      showHolyricsBibles(conn, box);
    };
}
/** Settings say so: each time Sanctum starts, new and changed songs come over from Holyrics, quietly. */
async function holyricsAutoSync() {
  const h = S.settings.holyrics;
  if (!h?.auto || !h.token) return;
  try {
    const conn = await holyricsConnect({ host: h.host || '', port: h.port || '', token: h.token }, () => {}, { scan: false });
    const raw = await api.songs.holyrics(conn);
    if (conn.host !== h.host || conn.port !== h.port) {
      S.settings.holyrics = { ...h, host: conn.host, port: conn.port };
      saveSettings();
    }
    const r = applyHolyricsSongs(raw, { update: true, adopt: true });
    if (r.added || r.updated) toast(`From Holyrics: ${[r.added && plural(r.added, 'new song'), r.updated && plural(r.updated, 'updated song')].filter(Boolean).join(', ')}`);
  } catch {} // Holyrics is not open: nothing to do
}
setTimeout(holyricsAutoSync, 8000);

/** Songs dropped on the song list from the computer. */
async function importSongFiles(paths) {
  const files = await api.songs.readPaths(paths);
  const songs = filesToSongs(files);
  if (!songs.length) return toast('No song words found in those files', true);
  songs.forEach((s) => S.lib.songs.push({ id: uid(), ...s }));
  songIdx.clear();
  saveLib();
  renderSongs();
  toast(`Imported ${plural(songs.length, 'song')}`);
}
