// Find a song's words online by its name or the artist (LRCLIB, a free lyrics library with no account), and
// build the Sanctum song from them: the verses, the chorus, a pre-chorus or bridge, and the order they are
// sung in, all worked out from the words themselves.
// Uses the console's helpers (S, api, $, $$, modal, btn, spacer, toast, esc, uid, normTxt, abbrevLabel…).

/** Lines → stanzas of about four lines (for words with no blank lines, or one very long stanza). */
function chunkLines(lines, n = 4) {
  const out = [];
  for (let i = 0; i < lines.length; i += n) out.push(lines.slice(i, i + n));
  if (out.length > 1 && out[out.length - 1].length === 1) out[out.length - 2].push(...out.pop()); // no one-line slide at the end
  return out;
}
/** Words with no blank lines at all: cut them where a run of lines comes back (the chorus), then into fours. */
function splitByRepeats(lines) {
  const n = lines.map(normTxt);
  let best = null;
  for (let len = 3; len <= Math.min(8, Math.floor(n.length / 2)); len++) {
    const seen = new Map();
    for (let i = 0; i + len <= n.length; i++) {
      const k = n.slice(i, i + len).join('\n');
      const at = seen.get(k) || [];
      if (!at.length || i >= at[at.length - 1] + len) at.push(i);
      seen.set(k, at);
    }
    for (const at of seen.values()) if (at.length > 1 && (!best || len * at.length >= best.len * best.at.length)) best = { len, at };
  }
  if (!best) return chunkLines(lines);
  const out = [];
  let pos = 0;
  for (const a of best.at) {
    if (a > pos) out.push(...chunkLines(lines.slice(pos, a)));
    out.push(lines.slice(a, a + best.len));
    pos = a + best.len;
  }
  if (pos < lines.length) out.push(...chunkLines(lines.slice(pos)));
  return out;
}

/**
 * Plain song words (a blank line between stanzas) → { lyrics, arrangement, parts, order }.
 * A stanza sung more than once (the same words, or nearly: 70% of its lines) is the chorus; another repeated
 * one sung just before the chorus is the pre-chorus. Stanzas sung once in a row between choruses make one
 * verse of several slides. A part late in the song, after the second chorus and clearly longer or shorter
 * than the first verse, is the bridge. Songs without a chorus (most hymns) are verse after verse.
 */
function buildSongFromLyrics(text) {
  let stanzas = String(text || '')
    .replace(/\r/g, '')
    .split(/\n\s*\n/)
    .map((s) =>
      s
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && !/^\[.*\]$/.test(l) && !/^\(?\s*(instrumental|interlude|solo|music)\s*\)?$/i.test(l))
    )
    .filter((s) => s.length);
  if (stanzas.length === 1 && stanzas[0].length > 8) stanzas = splitByRepeats(stanzas[0]);
  const lineSet = (s) => new Set(s.map(normTxt).filter(Boolean));
  const same = (a, b) => {
    const A = lineSet(a);
    const B = lineSet(b);
    let n = 0;
    A.forEach((x) => B.has(x) && n++);
    return n / Math.max(A.size, B.size, 1) >= 0.7; // a chorus sung with one line changed is still the chorus
  };
  const groups = []; // in the order first sung: { lines, at: [stanza numbers], label }
  const groupOf = stanzas.map((s, i) => {
    let g = groups.find((x) => same(x.lines, s));
    if (!g) groups.push((g = { lines: s, at: [], label: '' }));
    g.at.push(i);
    return g;
  });
  const repeated = groups.filter((g) => g.at.length > 1).sort((a, b) => b.at.length - a.at.length || a.at[0] - b.at[0]);
  const chorus = repeated[0] || null;
  if (chorus) chorus.label = 'Chorus';
  repeated.slice(1).forEach((g) => (g.label = g.at.every((i) => groupOf[i + 1] === chorus) ? 'Pre-Chorus' : 'Refrain'));
  // the parts: each repeated group once, and each run of stanzas sung once
  const parts = [];
  const partOf = [];
  let run = null;
  stanzas.forEach((s, i) => {
    const g = groupOf[i];
    if (g.at.length > 1) {
      if (!g.part) parts.push((g.part = { label: g.label, blocks: [g.lines] }));
      partOf[i] = g.part;
      run = null;
      return;
    }
    if (run) run.blocks.push(s);
    else parts.push((run = { label: '', blocks: [s], at: i, run: true }));
    partOf[i] = run;
    if (!chorus) run = null; // no chorus: every stanza is a verse of its own
  });
  const size = (p) => p.blocks.reduce((n, b) => n + b.length, 0);
  const chorusesBefore = (i) => (chorus ? chorus.at.filter((c) => c < i).length : 0);
  let verses = 0;
  let verseLen = 0;
  for (const p of parts) {
    if (p.label) continue;
    if (chorus && verseLen && chorusesBefore(p.at) >= 2 && Math.abs(size(p) - verseLen) >= 2 && !parts.some((x) => x.label === 'Bridge')) p.label = 'Bridge';
    else {
      p.label = 'Verse ' + ++verses;
      verseLen ||= size(p);
    }
  }
  for (const name of ['Pre-Chorus', 'Refrain']) {
    const list = parts.filter((p) => p.label === name);
    if (list.length > 1) list.forEach((p, i) => (p.label = `${name} ${i + 1}`)); // two that differ: number them
  }
  // a long stanza becomes two or more slides (a blank line inside a part starts a new slide)
  const slidesOf = (p) => p.blocks.flatMap((b) => (b.length > 6 ? chunkLines(b) : [b]));
  const lyrics = parts.map((p) => `[${p.label}]\n` + slidesOf(p).map((b) => b.join('\n')).join('\n\n')).join('\n\n');
  const order = partOf.filter((p, i) => !(p.run && partOf[i - 1] === p)).map((p) => p.label);
  const arrangement = repeated.length ? order.map(abbrevLabel).join(' ') : '';
  return { lyrics, arrangement, parts: parts.map((p) => ({ label: p.label, blocks: slidesOf(p) })), order };
}

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

/** File → Find a Song Online, the Songs tab's Online button, and "Find … online" in Search. */
function openSongFinder(initial = '') {
  const body = document.createElement('div');
  body.className = 'song-finder';
  body.innerHTML = `
    <div class="sf-bar"><div class="sf-in">${icon('search')}<input id="sfQ" placeholder="Song name, artist, or a line of the words you remember" spellcheck="false" value="${esc(initial)}"></div><button class="btn primary" id="sfGo">${icon('globe')}Search online</button></div>
    <div class="sf-cols">
      <div class="sf-results" id="sfList"><div class="sf-empty">Type a song name, an artist, or a line you remember from the song (“you call me out upon the waters”), then press Enter.</div></div>
      <div class="sf-preview" id="sfPv"><div class="sf-empty">Pick a song to see its words, split into verses and choruses.</div></div>
    </div>
    <p class="sf-note">${icon('globe')}<span>The words come from free libraries on the internet: LRCLIB, Deezer (which also finds a song from a line of its words) and Hymnary.org for hymns. Check them before the service. Showing song words in church needs a licence, such as CCLI.</span></p>`;
  const list = $('#sfList', body);
  const pv = $('#sfPv', body);
  let results = [];
  let pick = null;
  let built = null;
  let seq = 0;
  const editB = btn('Edit first…', '', () => edit(), 'edit');
  const addB = btn('Add to my songs', 'primary', () => add(false), 'plus');
  const addPlB = btn('Add to songs and playlist', '', () => add(true), 'plus');
  const { close } = modal({ title: 'Find a song online', body, footer: [btn('Close', '', () => close()), spacer(), editB, addPlB, addB], size: 'wide' });
  const enable = (on) => [editB, addB, addPlB].forEach((b) => (b.disabled = !on));
  enable(false);
  const choose = (i) => {
    pick = results[i];
    built = buildSongFromLyrics(pick.lyrics);
    $$('.sf-row', list).forEach((r) => r.classList.toggle('active', +r.dataset.i === i));
    const have = S.lib.songs.find((s) => normTxt(s.title) === normTxt(pick.title) && normTxt(s.author) === normTxt(pick.artist));
    pv.innerHTML =
      `<div class="sf-head"><div><b>${esc(pick.title)}</b><span>${esc(pick.artist)}${pick.album ? ' · ' + esc(pick.album) : ''}</span></div>${have ? '<span class="sf-have">Already in your songs</span>' : ''}</div>` +
      (built.arrangement ? `<div class="sf-order"><span>Sung as</span>${built.arrangement.split(' ').map((a) => `<kbd>${esc(a)}</kbd>`).join('')}</div>` : '') +
      built.parts.map((p) => `<div class="sf-part"><span class="tag" style="--g:${groupColor(p.label, 'song')}">${esc(p.label)}</span><div class="sf-lines">${p.blocks.map((b) => `<p>${esc(b.join('\n'))}</p>`).join('')}</div></div>`).join('');
    pv.scrollTop = 0;
    addB.querySelector('span').textContent = have ? 'Add it again' : 'Add to my songs';
    enable(true);
  };
  const search = async () => {
    const q = $('#sfQ', body).value.trim();
    if (!q) return $('#sfQ', body).focus();
    const n = ++seq;
    list.innerHTML = '<div class="sf-empty">Searching…</div>';
    enable(false);
    let found;
    try {
      found = await api.lyrics.search(q);
    } catch (e) {
      if (n === seq) list.innerHTML = `<div class="sf-empty err">${esc(cleanErr(e))}</div>`;
      return;
    }
    if (n !== seq) return;
    results = found;
    if (!results.length) {
      list.innerHTML = `<div class="sf-empty">No songs with words found for “${esc(q)}”. Try the title and the artist together, or a different line of the words.</div>`;
      pv.innerHTML = '';
      return;
    }
    list.innerHTML = results
      .map(
        (r, i) =>
          `<button class="sf-row" data-i="${i}"><b>${esc(r.title)}</b><span>${esc(r.artist)}${r.duration ? ' · ' + mmss(r.duration) : ''}</span><span class="sf-src">${r.byWords ? `<em>has your words</em> · ` : ''}${esc(r.source || 'LRCLIB')}</span></button>`
      )
      .join('');
    $$('.sf-row', list).forEach((r) => (r.onclick = () => choose(+r.dataset.i)));
    choose(0);
  };
  const draft = () => ({ title: pick.title, author: pick.artist, lyrics: built.lyrics, arrangement: built.arrangement });
  async function add(toPlaylist) {
    if (!pick) return;
    const song = { id: uid(), ccli: '', bg: '', themeId: '', ...draft() };
    S.lib.songs.push(song);
    saveLib();
    close();
    renderSongs();
    const item = { type: 'song', refId: song.id };
    await select(toPlaylist ? addToService(item) : item, toPlaylist ? 'service' : 'library');
    toast(`Added “${song.title}”${toPlaylist ? ' to your songs and the playlist' : ' to your songs'}`);
  }
  function edit() {
    if (!pick) return;
    const d = draft();
    close();
    openSongEditor(null, d);
  }
  $('#sfGo', body).onclick = search;
  $('#sfQ', body).onkeydown = (e) => {
    if (e.key === 'Enter') search(); // a block body: returning false would swallow the typing
  };
  $('#sfQ', body).focus();
  if (initial) search();
}
self.buildSongFromLyrics = buildSongFromLyrics;
self.openSongFinder = openSongFinder;
