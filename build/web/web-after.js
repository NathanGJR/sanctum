// Sanctum in a web browser, after the console has loaded: what only the desktop app can do says so where it
// is set up, instead of failing quietly. Loaded last by index.html.
(function () {
  const note = (text) => {
    const d = document.createElement('p');
    d.className = 'web-note';
    d.textContent = text;
    return d;
  };
  const withNote = (fn, text) =>
    function (p, ...rest) {
      const r = fn.call(this, p, ...rest);
      p.prepend(note(text));
      return r;
    };
  const desktop = 'This works in the Sanctum app on a computer. In this browser preview you can look at the settings, but nothing is sent.';
  if (typeof paneStream === 'function') window.paneStream = withNote(paneStream, 'The live stream to vMix or OBS needs the Sanctum app on a computer, which runs the overlay pages. ' + 'The Stream tab above the projector preview still shows how it would look.');
  if (typeof paneRemote === 'function') window.paneRemote = withNote(paneRemote, 'The phone remote needs the Sanctum app on a computer: phones connect to it over the church Wi-Fi. ' + desktop);
  if (typeof paneStage === 'function') window.paneStage = withNote(paneStage, 'The stage display needs the Sanctum app on a computer: phones and tablets on the church Wi-Fi connect to it. ' + desktop);
  if (typeof paneHub === 'function') window.paneHub = withNote(paneHub, 'Bringing in what was sent to the church’s hub needs the Sanctum app on a computer. ' + desktop);
  if (typeof paneVoice === 'function') window.paneVoice = withNote(paneVoice, 'Saying a verse needs the Sanctum app on a computer, with a microphone.');
  if (typeof paneData === 'function') window.paneData = withNote(paneData, 'Backups, restoring and uninstalling are for the Sanctum app on a computer. What you make in this preview stays in this browser.');
  if (typeof paneUpdates === 'function') window.paneUpdates = withNote(paneUpdates, 'This browser preview is always the newest version. The Sanctum app on a computer updates itself.');
  if (typeof paneBible === 'function') window.paneBible = withNote(paneBible, 'This browser preview has a set of well-known chapters from the King James Version and the World English Bible. The Sanctum app on a computer downloads whole Bibles, 100+ versions in many languages.');
  // The Bible here is a set of chapters (build/web.js): the others say so instead of looking empty.
  const has = (book, ch) => !!bibleNow()?.books.find((b) => b.nr === book)?.chapters[ch - 1]?.length;
  const chapters = () => (bibleNow()?.books || []).flatMap((b) => b.chapters.map((c, i) => (c.length ? `${b.name} ${i + 1}` : '')).filter(Boolean));
  const notHere = 'That chapter isn’t in this browser preview. Try John 3, Psalm 23 or Romans 8; the Sanctum app has the whole Bible.';
  if (typeof renderChapters === 'function') {
    const render = renderChapters;
    window.renderChapters = function () {
      const r = render.apply(this, arguments);
      $$('#bChapters .chap-grid button').forEach((x) => {
        if (has(BV.book, +x.textContent)) return;
        x.classList.add('web-missing');
        x.title = 'Not in this browser preview';
        x.onclick = () => toast(notHere);
      });
      return r;
    };
  }
  if (typeof renderVerses === 'function') {
    const render = renderVerses;
    window.renderVerses = function () {
      const r = render.apply(this, arguments);
      if (!BV.searching && bibleNow() && !has(BV.book, BV.chapter))
        $('#bVerses').innerHTML = `<div class="empty"><b>Not in this preview</b>This browser preview has ${esc(chapters().join(', '))}. The Sanctum app on a computer has every chapter.</div>`;
      return r;
    };
  }
  if (typeof navBibleTo === 'function') {
    const nav = navBibleTo;
    window.navBibleTo = function (ref) {
      const r = typeof ref === 'string' ? parseRef(ref) : ref;
      if (r && bibleNow() && !has(r.book, r.chapter)) return false; // the box turns red, as for a wrong reference
      return nav.apply(this, arguments);
    };
  }
  const refBox = $('#bRef');
  const refKey = refBox?.onkeydown;
  if (refKey)
    refBox.onkeydown = function (e) {
      const r = e.key === 'Enter' && parseRef(refBox.value);
      if (r && bibleNow() && !has(r.book, r.chapter)) {
        e.preventDefault();
        return toast(notHere, true);
      }
      return refKey.call(this, e);
    };

  // PowerPoint, Keynote and PDF are read by the desktop app (and its converters).
  if (typeof importPresentation === 'function')
    window.importPresentation = async (file) => file && toast('Importing PowerPoint, Keynote or PDF needs the Sanctum app on a computer. New slides work here.', true);
})();
