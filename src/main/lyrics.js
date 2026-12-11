// Finding a song's words online, by its name, its artist, or a line of its words ("you call me out upon the
// waters" finds Oceans). Three free libraries that need no account or key; only what was typed is sent:
//   LRCLIB (lrclib.net)    — song words, by title and artist
//   Deezer (deezer.com)    — its search also knows the words of songs, so a line names the song; LRCLIB has the words
//   Hymnary.org            — hymns: searched through their full text; the words of hymns that are free to use
// SANCTUM_LYRICS_URL points the smoke test at a stand-in for LRCLIB (and then the other two are only asked when
// SANCTUM_DEEZER_URL or SANCTUM_HYMNARY_URL say where).

const norm = (t) =>
  String(t || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’'`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const words = (q) => norm(q).split(' ').filter(Boolean);
/** "Oceans (Where Feet May Fail) (Live)" → "Oceans"; "Break Every Chain feat. X" → "Break Every Chain". */
const baseTitle = (t) =>
  String(t || '')
    .replace(/\s*[([].*$/, '')
    .replace(/\s+(feat\.?|ft\.?|featuring)\s.*$/i, '')
    .replace(/\s+-\s+.*$/, '')
    .trim() || String(t || '').trim();
const decode = (s) =>
  String(s || '')
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&amp;/g, '&');

function makeSearch({ fetch, userAgent, env = process.env }) {
  const testing = !!env.SANCTUM_LYRICS_URL;
  const LRCLIB = env.SANCTUM_LYRICS_URL || 'https://lrclib.net';
  const DEEZER = env.SANCTUM_DEEZER_URL || (testing ? '' : 'https://api.deezer.com');
  const HYMNARY = env.SANCTUM_HYMNARY_URL || (testing ? '' : 'https://hymnary.org');
  const get = async (url, as = 'json') => {
    const res = await fetch(url, { headers: { 'User-Agent': userAgent }, signal: AbortSignal.timeout(12000) });
    if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
    return as === 'json' ? res.json() : res.text();
  };
  const fromLrclib = (x, how) => ({
    id: 'lrclib:' + x.id,
    title: String(x.trackName || ''),
    artist: String(x.artistName || ''),
    album: String(x.albumName || ''),
    duration: +x.duration || 0,
    lyrics: x.plainLyrics,
    source: 'LRCLIB',
    how,
  });
  const usable = (list) => (Array.isArray(list) ? list : []).filter((x) => !x.instrumental && typeof x.plainLyrics === 'string' && x.plainLyrics.trim());

  /** LRCLIB: the title, the artist or the album. */
  async function lrclib(q) {
    return usable(await get(`${LRCLIB}/api/search?q=${encodeURIComponent(q)}`)).map((x) => fromLrclib(x, 'name'));
  }
  /** Deezer names the songs (by title, artist or a line of the words); LRCLIB gives each one's words. */
  async function deezer(q) {
    if (!DEEZER) return [];
    const data = await get(`${DEEZER}/search?q=${encodeURIComponent(q)}&limit=15`);
    const seen = new Set();
    const songs = [];
    for (const t of data?.data || []) {
      const title = baseTitle(t.title);
      const artist = String(t.artist?.name || '');
      const k = norm(title) + '|' + norm(artist);
      if (!title || seen.has(k)) continue;
      seen.add(k);
      songs.push({ title, artist, album: String(t.album?.title || ''), duration: +t.duration || 0 });
      if (songs.length >= 6) break;
    }
    const found = await Promise.all(
      songs.map(async (s) => {
        try {
          const list = usable(await get(`${LRCLIB}/api/search?track_name=${encodeURIComponent(s.title)}&artist_name=${encodeURIComponent(s.artist)}`));
          const x = list.find((y) => norm(baseTitle(y.trackName)) === norm(s.title)) || list[0];
          return x ? fromLrclib(x, 'words') : null;
        } catch {
          return null;
        }
      })
    );
    return found.filter(Boolean);
  }
  /** Hymnary.org: hymns whose words contain what was typed, with the words of those free to use. */
  async function hymnary(q) {
    if (!HYMNARY) return [];
    const csv = await get(`${HYMNARY}/search?qu=${encodeURIComponent(`fulltext:"${q.replace(/"/g, '')}" in:texts`)}&export=csv`, 'text');
    const rows = parseCsv(csv);
    const head = rows.shift() || [];
    const col = (n) => head.indexOf(n);
    const hits = rows
      .filter((r) => r[col('textAuthNumber')])
      .slice(0, 3)
      .map((r) => ({ slug: r[col('textAuthNumber')], title: r[col('displayTitle')] || r[col('textTitle')] || r[col('firstLine')], author: r[col('authors')] || '' }));
    const found = await Promise.all(
      hits.map(async (h) => {
        try {
          const html = await get(`${HYMNARY}/text/${encodeURIComponent(h.slug)}`, 'text');
          const lyrics = hymnWords(html);
          return lyrics ? { id: 'hymnary:' + h.slug, title: h.title, artist: h.author, album: 'Hymn', duration: 0, lyrics, source: 'Hymnary.org', how: 'hymn' } : null;
        } catch {
          return null;
        }
      })
    );
    return found.filter(Boolean);
  }

  return async function search(q) {
    q = String(q || '').trim().slice(0, 160);
    if (!q) return [];
    const asked = [lrclib(q), deezer(q), hymnary(q)];
    const settled = await Promise.allSettled(asked);
    if (settled[0].status === 'rejected' && settled.slice(1).every((s) => s.status === 'rejected' || !s.value.length)) {
      const e = settled[0].reason;
      throw new Error(e?.status ? `The lyrics library did not answer (${e.status}). Try again in a moment.` : 'Could not reach the lyrics libraries. Is this computer online?');
    }
    const all = settled.flatMap((s) => (s.status === 'fulfilled' ? s.value : []));
    // the same recording is often listed more than once, and two libraries can find the same song
    const seen = new Set();
    const list = all.filter((x) => {
      const k = [norm(baseTitle(x.title)), norm(x.artist), Math.round(x.lyrics.length / 40)].join('|');
      if (seen.has(x.id) || seen.has(k)) return false;
      seen.add(x.id);
      seen.add(k);
      return true;
    });
    // What was typed is a line of the song: those first. Then the titles that match.
    const qw = words(q);
    const qn = norm(q);
    const score = (x) => {
      const ly = ' ' + norm(x.lyrics) + ' ';
      const name = ' ' + norm(x.title + ' ' + x.artist) + ' ';
      let s = 0;
      if (qw.length >= 3 && ly.includes(' ' + qn + ' ')) s += 6; // the line, word for word
      else if (qw.length >= 3 && qw.every((w) => ly.includes(' ' + w))) s += 2;
      if (qw.every((w) => name.includes(' ' + w))) s += 4;
      return s;
    };
    return list
      .map((x, i) => ({ x, i, s: score(x) }))
      .sort((a, b) => b.s - a.s || a.i - b.i)
      .slice(0, 40)
      .map(({ x, s }) => ({ ...x, byWords: s >= 6 || (s >= 2 && s < 4) }));
  };
}

/** A small CSV reader (quoted fields, commas and line breaks inside quotes). */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let f = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') {
        f += '"';
        i++;
      } else if (c === '"') q = false;
      else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      row.push(f);
      f = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(f);
      rows.push(row);
      row = [];
      f = '';
    } else f += c;
  }
  if (f || row.length) {
    row.push(f);
    rows.push(row);
  }
  return rows.filter((r) => r.some((x) => x.trim()));
}

/**
 * The words on a Hymnary.org text page (its "Representative Text", given for hymns that are free to use).
 * Verses lose their numbers; a refrain printed once is sung after every verse, so Sanctum finds the chorus.
 */
function hymnWords(html) {
  const at = html.indexOf("property='text'") >= 0 ? html.indexOf("property='text'") : html.indexOf('property="text"');
  if (at < 0) return '';
  const start = html.indexOf('>', at) + 1;
  // the text ends where its block ends: the first </div></div> after it
  const end = html.indexOf('</div></div>', start);
  const block = html.slice(start, end > 0 ? end : start + 20000);
  const paras = [...block.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) =>
      decode(m[1].replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''))
        .split('\n')
        .map((l) => l.replace(/\s+/g, ' ').trim())
        .filter(Boolean)
    )
    .filter((p) => p.length);
  if (!paras.length) return '';
  let refrain = null;
  const verses = [];
  for (const p of paras) {
    if (/^(refrain|chorus)\b/i.test(p[0])) {
      const lines = p[0].replace(/^(refrain|chorus)\b[^:]*:?\s*/i, '') ? [p[0].replace(/^(refrain|chorus)\b[^:]*:?\s*/i, ''), ...p.slice(1)] : p.slice(1);
      refrain = lines.filter(Boolean);
      continue;
    }
    const lines = [...p];
    lines[0] = lines[0].replace(/^\d+\s*[.)]?\s+/, '');
    lines[lines.length - 1] = lines[lines.length - 1].replace(/\s*\[?(refrain|chorus)\]?\.?$/i, ''); // "…for my soul. Refrain"
    verses.push(lines.filter(Boolean));
  }
  if (!verses.length && refrain) return refrain.join('\n');
  const out = [];
  for (const v of verses) {
    out.push(v.join('\n'));
    if (refrain && refrain.length) out.push(refrain.join('\n'));
  }
  return out.join('\n\n');
}

module.exports = { makeSearch, hymnWords, parseCsv, baseTitle };
