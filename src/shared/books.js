// Canonical 66-book list, shared by main and renderer.
(function (root) {
  // [English name, OSIS id, extra abbreviations...]
  const BOOKS = [
    ['Genesis', 'Gen', 'gn', 'ge'], ['Exodus', 'Exod', 'ex', 'exo'], ['Leviticus', 'Lev', 'lv', 'le'], ['Numbers', 'Num', 'nm', 'nu'],
    ['Deuteronomy', 'Deut', 'dt', 'deu'], ['Joshua', 'Josh', 'jos', 'jsh'], ['Judges', 'Judg', 'jdg', 'jg'], ['Ruth', 'Ruth', 'ru', 'rth'],
    ['1 Samuel', '1Sam', '1sa', '1sm', 'i samuel'], ['2 Samuel', '2Sam', '2sa', '2sm', 'ii samuel'], ['1 Kings', '1Kgs', '1ki', '1kg', 'i kings'],
    ['2 Kings', '2Kgs', '2ki', '2kg', 'ii kings'], ['1 Chronicles', '1Chr', '1ch', 'i chronicles'], ['2 Chronicles', '2Chr', '2ch', 'ii chronicles'],
    ['Ezra', 'Ezra', 'ezr'], ['Nehemiah', 'Neh', 'ne'], ['Esther', 'Esth', 'est', 'es'], ['Job', 'Job', 'jb'], ['Psalms', 'Ps', 'psa', 'psalm', 'pss', 'psm'],
    ['Proverbs', 'Prov', 'pr', 'prv', 'pro'], ['Ecclesiastes', 'Eccl', 'ecc', 'qoh'], ['Song of Solomon', 'Song', 'sos', 'song of songs', 'ss', 'canticles'],
    ['Isaiah', 'Isa', 'is'], ['Jeremiah', 'Jer', 'je'], ['Lamentations', 'Lam', 'la'], ['Ezekiel', 'Ezek', 'eze', 'ezk'], ['Daniel', 'Dan', 'da', 'dn'],
    ['Hosea', 'Hos', 'ho'], ['Joel', 'Joel', 'jl'], ['Amos', 'Amos', 'am'], ['Obadiah', 'Obad', 'ob'], ['Jonah', 'Jonah', 'jon'], ['Micah', 'Mic', 'mi'],
    ['Nahum', 'Nah', 'na'], ['Habakkuk', 'Hab', 'hb'], ['Zephaniah', 'Zeph', 'zep', 'zp'], ['Haggai', 'Hag', 'hg'], ['Zechariah', 'Zech', 'zec', 'zc'],
    ['Malachi', 'Mal', 'ml'], ['Matthew', 'Matt', 'mt', 'mat'], ['Mark', 'Mark', 'mk', 'mrk', 'mr'], ['Luke', 'Luke', 'lk', 'luk'], ['John', 'John', 'jn', 'jhn', 'joh'],
    ['Acts', 'Acts', 'ac'], ['Romans', 'Rom', 'ro', 'rm'], ['1 Corinthians', '1Cor', '1co', 'i corinthians'], ['2 Corinthians', '2Cor', '2co', 'ii corinthians'],
    ['Galatians', 'Gal', 'ga'], ['Ephesians', 'Eph', 'ephes'], ['Philippians', 'Phil', 'php', 'pp'], ['Colossians', 'Col', 'co'],
    ['1 Thessalonians', '1Thess', '1th', 'i thessalonians'], ['2 Thessalonians', '2Thess', '2th', 'ii thessalonians'], ['1 Timothy', '1Tim', '1ti', 'i timothy'],
    ['2 Timothy', '2Tim', '2ti', 'ii timothy'], ['Titus', 'Titus', 'ti', 'tit'], ['Philemon', 'Phlm', 'phm', 'philem'], ['Hebrews', 'Heb', 'he'],
    ['James', 'Jas', 'jm', 'jam'], ['1 Peter', '1Pet', '1pe', '1pt', 'i peter'], ['2 Peter', '2Pet', '2pe', '2pt', 'ii peter'], ['1 John', '1John', '1jn', '1jo', 'i john'],
    ['2 John', '2John', '2jn', '2jo', 'ii john'], ['3 John', '3John', '3jn', '3jo', 'iii john'], ['Jude', 'Jude', 'jud', 'jd'], ['Revelation', 'Rev', 're', 'rv', 'revelations', 'apocalypse'],
  ];

  const norm = (s) => s.toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim();
  const nospace = (s) => norm(s).replace(/ /g, '');

  const OSIS_TO_NR = {};
  BOOKS.forEach((b, i) => (OSIS_TO_NR[b[1].toLowerCase()] = i + 1));

  /** Find a book number (1-66) from user input; optionally also matches a translation's own book names. */
  function findBook(input, localNames) {
    const q = nospace(input);
    if (!q) return null;
    // exact matches first
    for (let i = 0; i < BOOKS.length; i++) {
      if (BOOKS[i].some((n) => nospace(n) === q)) return i + 1;
    }
    if (localNames) {
      for (const [nr, name] of localNames) if (nospace(name) === q) return nr;
    }
    // prefix match on full name
    for (let i = 0; i < BOOKS.length; i++) {
      if (nospace(BOOKS[i][0]).startsWith(q)) return i + 1;
    }
    if (localNames) {
      for (const [nr, name] of localNames) if (nospace(name).startsWith(q)) return nr;
    }
    return null;
  }

  /**
   * Parse references like "John 3:16", "jn 3:16-18", "1 cor 13", "ps 23:1-3,6", "Rom 8:28-9:2" (cross-chapter end).
   * Returns { book, chapter, verses: [numbers] | null (whole chapter), endChapter? }
   */
  function parseReference(text, localNames) {
    const t = text.trim().replace(/\s+/g, ' ');
    const m = /^((?:[1-3]|i{1,3})?\s?[^\d:]+?)\s*(\d+)?(?:\s*[:.]\s*([\d,\-\s:]+))?$/i.exec(t);
    if (!m) return null;
    const book = findBook(m[1], localNames);
    if (!book) return null;
    const chapter = m[2] ? parseInt(m[2], 10) : 1;
    // ranges: [[from, to]] where to = 0 means "to end of chapter"
    let ranges = null;
    let endChapter = null;
    let endVerse = null;
    if (m[3]) {
      ranges = [];
      for (const part of m[3].split(',')) {
        const p = part.trim();
        if (!p) continue;
        const cross = /^(\d+)\s*-\s*(\d+)\s*:\s*(\d+)$/.exec(p);
        if (cross) {
          ranges.push([+cross[1], 0]);
          endChapter = +cross[2];
          endVerse = +cross[3];
          continue;
        }
        const r = /^(\d+)\s*(?:-\s*(\d+)?)?$/.exec(p);
        if (!r) continue;
        const a = +r[1];
        const b = r[2] ? Math.max(a, +r[2]) : p.includes('-') ? 0 : a;
        ranges.push([a, b]);
      }
      if (!ranges.length) ranges = null;
    }
    return { book, chapter, ranges, endChapter, endVerse };
  }

  /** Resolve a parsed reference against a translation. Returns [{c, v, text}] */
  function resolve(ref, bible) {
    const b = bible.books.find((x) => x.nr === ref.book);
    if (!b) return [];
    const out = [];
    const ch = b.chapters[ref.chapter - 1];
    if (!ch) return [];
    const push = (c, v) => {
      const t = b.chapters[c - 1]?.[v - 1];
      if (t) out.push({ c, v, text: t });
    };
    if (!ref.ranges) ch.forEach((_, i) => push(ref.chapter, i + 1));
    else
      for (const [a, z] of ref.ranges) {
        const end = z || ch.length;
        for (let v = a; v <= end; v++) push(ref.chapter, v);
      }
    if (ref.endChapter && ref.endChapter > ref.chapter) {
      for (let c = ref.chapter + 1; c <= ref.endChapter; c++) {
        const cc = b.chapters[c - 1] || [];
        const end = c === ref.endChapter ? ref.endVerse : cc.length;
        for (let v = 1; v <= end; v++) push(c, v);
      }
    }
    return out;
  }

  const api = { BOOKS, OSIS_TO_NR, findBook, parseReference, resolve, bookName: (nr) => (BOOKS[nr - 1] || ['?'])[0] };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Books = api;
})(typeof window !== 'undefined' ? window : globalThis);
