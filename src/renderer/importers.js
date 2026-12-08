// Song import: straight from Holyrics (its API Server), or from files (.txt, OpenLyrics .xml).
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
      <ol class="steps">
        <li>On the computer with Holyrics, open <b>File → Settings → API Server</b> and switch it on.</li>
        <li>Under <b>manage permissions</b>, add a token and allow it to read songs. Copy the token and the port shown there.</li>
        <li>Holyrics on this computer? Leave the address as <code>localhost</code>. Otherwise type that computer's IP address.</li>
      </ol>
      <div class="form-grid three" style="margin-top:12px">
        <div class="field"><label>Address</label><input id="hHost" value="${esc(saved.host || 'localhost')}" spellcheck="false"></div>
        <div class="field"><label>Port</label><input id="hPort" type="number" value="${esc(saved.port || '')}" placeholder="from Holyrics"></div>
        <div class="field"><label>Token</label><input id="hToken" type="password" spellcheck="false" placeholder="paste the token"></div>
      </div>
      <div class="si-actions"><button class="btn primary" id="hGo">${icon('download')}Get songs from Holyrics</button><span class="muted" id="hMsg"></span></div>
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

  $('#hGo', body).onclick = async () => {
    const conn = { host: $('#hHost', body).value.trim(), port: $('#hPort', body).value.trim(), token: $('#hToken', body).value };
    S.settings.holyrics = { host: conn.host, port: conn.port };
    saveSettings();
    const msg = $('#hMsg', body);
    msg.textContent = 'Connecting to Holyrics…';
    msg.classList.remove('err');
    $('#hGo', body).disabled = true;
    try {
      const raw = await api.songs.holyrics(conn);
      const songs = (raw || []).filter((h) => h && !h.archived).map(holyricsToSong).filter((s) => s.lyrics.trim());
      msg.textContent = songs.length ? `Found ${plural(songs.length, 'song')} in Holyrics.` : 'Holyrics answered, but has no songs with words.';
      review(songs);
    } catch (e) {
      msg.textContent = cleanErr(e);
      msg.classList.add('err');
    }
    $('#hGo', body).disabled = false;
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
      if (f.st.kind === 'update' && update) {
        Object.assign(f.st.song, rest, holyricsId ? { holyricsId } : {});
        updated++;
      } else {
        S.lib.songs.push({ id: uid(), ...rest, ...(holyricsId ? { holyricsId } : {}), ...(copyright ? { copyright } : {}) });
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
