// Quick announcements from the booth: "please move your car", "a child needs a parent". They show on the projector for
// the people in the room and never on the live stream, whatever the stream is showing (see announce-view.js, and
// sendAnnounce in main.js). A second computer sends them to the main computer's projector (/remote/ask, with its PIN).
// Uses the console's helpers (S, api, $, $$, toast, openPop, segHtml…) and team-link.js (TEAM, teamOn).

S.announce = null; // { id, text, place, secs, until } while one is up; until 0 = until it is taken down
S.annRecent = []; // the last few, to show again; forgotten when Sanctum closes, so no one's number plate stays behind
let annTimer = null;
let annDraw = null; // redraws the open box
const annCfg = () => ({ place: 'top', secs: 30, ...(S.settings.announce || {}) });
// A chip that ends in a colon waits for its details; the others are ready to show.
const ANN_QUICK = [
  ['car', 'Move a car', 'Please move your car: ', 'Type the car, its colour and plate, then Enter'],
  ['lights', 'Lights on', 'Your car lights are on: ', 'Type the car, its colour and plate, then Enter'],
  ['parent', 'Parent needed', 'Parent needed in the children’s room: ', 'Type the child’s name or number, then Enter'],
  ['found', 'Found item', 'Found, please collect at the welcome desk: ', 'Type what was found, then Enter'],
  ['phones', 'Silence phones', 'Please silence your phones', ''],
];
const ANN_PLACES = [['top', 'Top'], ['bottom', 'Bottom'], ['full', 'Full screen']];
const ANN_SECS = [[15, '15 s'], [30, '30 s'], [60, '1 min'], [0, 'Until I stop it']];
const ANN_OFF = 'The projector is off. Turn it on first, then show the announcement.';

/** Put one up on this computer's projector. Returns { ok } or { error }. */
function showAnnounce(text, { place, secs } = {}) {
  text = AnnounceView.clean(text);
  if (!text) return { error: 'Type the announcement first.' };
  if (!S.outputOpen) return { error: ANN_OFF };
  const cfg = annCfg();
  place = AnnounceView.PLACES.includes(place) ? place : cfg.place;
  secs = Number.isFinite(+secs) && secs != null ? clamp(+secs, 0, 600) : +cfg.secs;
  clearTimeout(annTimer);
  S.announce = { id: uid(), text, place, secs, until: secs ? Date.now() + secs * 1000 : 0 };
  if (secs) annTimer = setTimeout(hideAnnounce, secs * 1000);
  api.announce.set({ id: S.announce.id, text, place });
  annChanged();
  return { ok: true };
}
function hideAnnounce() {
  clearTimeout(annTimer);
  if (!S.announce) return;
  S.announce = null;
  api.announce.set(null);
  annChanged();
}

// ---------------------------------------------------------------- whose projector: this computer's, or the main one's
/** A second computer announces on the main computer's projector, unless it has a projector of its own on and is on another tab. */
const annFar = () => teamOn() && (S.mode === 'main' || !S.outputOpen);
const annFarName = () => TEAM.status.name || teamCfg().host || 'the main computer';
/** What is up now, on the projector this computer announces to. */
function annNow() {
  if (!annFar()) return S.announce;
  const a = TEAM.remote?.announce;
  return a?.text ? a : null;
}
/** The main computer said what its screen shows: its clock may differ, so it sends the seconds left. */
self.annRemote = (R) => {
  const a = R?.announce;
  if (a?.text) a.until = a.left ? Date.now() + a.left : 0;
  annChanged(false);
};
/** For phones and a second computer, which sign in with the PIN: what is up, and for how long. */
self.annState = () => (S.announce ? { id: S.announce.id, text: S.announce.text, place: S.announce.place, left: S.announce.until ? Math.max(1, S.announce.until - Date.now()) : 0 } : null);
/** A second computer's announcement for this projector. */
self.annAnswer = (m) => {
  if (m.hide) return hideAnnounce(), { ok: true };
  const r = showAnnounce(m.text, { place: m.place, secs: m.secs });
  if (r.ok) toast(`Announcement from ${remoteWho(m) || 'the second computer'}: ${S.announce.text}`);
  else if (r.error === ANN_OFF) return { error: 'The main computer’s projector is off. Turn it on there first.' };
  return r;
};
async function annSend(text) {
  const { place, secs } = annCfg();
  if (!annFar()) return showAnnounce(text, { place, secs });
  if (!TEAM.remote || !('announce' in TEAM.remote)) return { error: `Update Sanctum on ${annFarName()} to announce on its projector from here.` };
  try {
    return await api.team.ask({ q: 'announce', text: AnnounceView.clean(text), place, secs });
  } catch (e) {
    return { error: cleanErr(e) };
  }
}
async function annStop() {
  if (!annFar()) return hideAnnounce();
  try {
    await api.team.ask({ q: 'announce', hide: true });
  } catch (e) {
    toast(cleanErr(e), true);
  }
}

// ---------------------------------------------------------------- the console: its previews, the row, the button
const annPv = new AnnounceView(Object.assign(document.createElement('div'), { className: 'pv-ann' }), { moves: [$('#livePreview'), livePvNames.host] });
$('#livePreview').appendChild(annPv.host);
livePvNames.host.classList.add('ann-moves');
let annFarPv = null; // over the picture of the main computer's projector, in the Main tab

const annLeft = (a) => {
  if (!a?.until) return 'until you stop it';
  const s = Math.max(0, Math.ceil((a.until - Date.now()) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
let annTick = null;
function annChanged(tell = true) {
  annPv.update(S.announce);
  const mirror = $('#mvMirror');
  if (mirror && !annFarPv) annFarPv = new AnnounceView(mirror.appendChild(Object.assign(document.createElement('div'), { className: 'pv-ann' })));
  annFarPv?.update(teamOn() && MV.pv === 'proj' ? TEAM.remote?.announce : null);
  annMarks();
  annDraw?.();
  const up = S.announce || TEAM.remote?.announce;
  if (up && !annTick) annTick = setInterval(annMarks, 500);
  else if (!up) {
    clearInterval(annTick);
    annTick = null;
  }
  if (tell) self.remoteSync?.();
}
/** The countdowns, and what is lit while one is up. */
function annMarks() {
  const a = S.announce;
  $('#annRow').classList.toggle('hidden', !a);
  if (a) {
    $('#annWhat').textContent = a.text;
    $('#annWhat').title = a.text;
    $('#annLeft').textContent = a.until ? annLeft(a) : '';
  }
  const far = teamOn() ? TEAM.remote?.announce : null;
  const row = $('#mvAnn');
  if (row) {
    row.classList.toggle('hidden', !far?.text);
    if (far?.text) {
      $('#mvAnnWhat').textContent = far.text;
      $('#mvAnnWhat').title = far.text;
      $('#mvAnnLeft').textContent = far.until ? annLeft(far) : '';
    }
  }
  const now = annNow();
  const b = $('#btnAnnounce');
  b.classList.toggle('on', !!now);
  b.title = now ? `On the projector now: “${now.text}”. Click to change it or take it down (Ctrl+Shift+A)` : 'Quick announcement on the projector, never on the live stream: move a car, call a parent… (Ctrl+Shift+A)';
  const left = $('#annPopLeft');
  if (left && now) left.textContent = annLeft(now);
}
$('#annStop').onclick = () => hideAnnounce();

// ---------------------------------------------------------------- the box
function openAnnounce() {
  if ($('.ann-pop')) return closePop();
  const el = document.createElement('div');
  el.className = 'popover ann-pop';
  const far = annFar();
  const where = far ? `${esc(annFarName())}’s projector` : 'the projector';
  el.innerHTML = `<div class="pop-head"><div><div class="pop-title">Quick announcement</div><div class="pop-sub">${far ? `On ${where} only` : 'For the room: on the projector only'}. It never goes to the live stream.</div></div></div>
    <div id="apNow"></div>
    <div class="stage-quick">${ANN_QUICK.map(([k, label]) => `<button class="chip" data-k="${k}">${esc(label)}</button>`).join('')}</div>
    <div class="stage-own"><input id="apText" maxlength="${AnnounceView.MAX}" placeholder="Type the announcement…" spellcheck="true" autocomplete="off"><button class="btn primary" id="apGo">${icon('cast')}Show</button></div>
    <div class="ann-hint" id="apHint"></div>
    <div class="ann-set">
      <div class="preview ann-try" id="apTry"><span>Preview</span></div>
      <div class="ann-opts"><div><span class="k">Where</span>${segHtml('apPlace', ANN_PLACES)}</div><div><span class="k">Stays up</span>${segHtml('apSecs', ANN_SECS)}</div></div>
    </div>
    <div class="ann-again hidden" id="apAgain"><span class="k">Again</span><div class="stage-quick"></div></div>`;
  const inp = $('#apText', el);
  const hint = $('#apHint', el);
  const pv = new AnnounceView(Object.assign(document.createElement('div'), { className: 'pv-ann' }));
  $('#apTry', el).appendChild(pv.host);
  // A chip's opening words with nothing after them yet: "Please move your car:"
  const waiting = () => ANN_QUICK.find(([, , t, h]) => h && AnnounceView.clean(t) === AnnounceView.clean(inp.value));
  const typed = () => {
    const cfg = annCfg();
    const w = waiting();
    const text = AnnounceView.clean(inp.value);
    pv.update(text ? { id: 'try', text: w ? `${text} …` : text, place: cfg.place } : null, { still: true });
    $('#apTry', el).classList.toggle('has', !!text);
    hint.textContent = w ? w[3] : '';
    hint.classList.remove('err');
    $$('[data-k]', el).forEach((b) => b.classList.toggle('on', inp.value.startsWith(ANN_QUICK.find(([k]) => k === b.dataset.k)[2])));
  };
  const put = (text) => {
    inp.value = text;
    typed();
    inp.focus();
    inp.setSelectionRange(text.length, text.length);
  };
  const say = (text) => {
    hint.textContent = text;
    hint.classList.add('err');
    inp.focus();
  };
  const show = async () => {
    const text = AnnounceView.clean(inp.value);
    if (!text) return say('Type the announcement first.');
    if (waiting()) return say(waiting()[3]);
    const r = await annSend(text);
    if (r.error || !r.ok) {
      const why = r.error || 'The main computer did not show it. Try again.';
      return el.isConnected ? say(why) : toast(why, true, 6000);
    }
    S.annRecent = [text, ...S.annRecent.filter((t) => t !== text)].slice(0, 4);
    inp.value = '';
    typed();
    draw();
  };
  const draw = () => {
    if (!el.isConnected && annDraw) return (annDraw = null);
    const a = annNow();
    const now = $('#apNow', el);
    const key = a ? a.id + a.text : '';
    if (now.dataset.key !== key) {
      now.dataset.key = key;
      now.innerHTML = a ? `<div class="stage-now ann-now"><div class="w"><div class="t">${esc(a.text)}</div><div class="to">On ${where} now · <span id="annPopLeft">${annLeft(a)}</span></div></div><button class="btn" id="apStop">${icon('x')}Take down</button></div>` : '';
      if (a) $('#apStop', now).onclick = annStop;
    }
    const again = $('#apAgain', el);
    again.classList.toggle('hidden', !S.annRecent.length);
    $('.stage-quick', again).innerHTML = S.annRecent.map((t, i) => `<button class="chip" data-r="${i}" title="${esc(t)}">${esc(t)}</button>`).join('');
    $$('[data-r]', again).forEach((b) => (b.onclick = () => put(S.annRecent[+b.dataset.r])));
  };
  $$('[data-k]', el).forEach((b) => (b.onclick = () => put(ANN_QUICK.find(([k]) => k === b.dataset.k)[2])));
  $('#apGo', el).onclick = show;
  inp.oninput = typed;
  inp.onkeydown = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    show();
  };
  const seg = (id, key, get) => {
    const box = $('#' + id, el);
    const mark = () => $$('button', box).forEach((b) => b.classList.toggle('active', b.dataset.v === String(annCfg()[key])));
    $$('button', box).forEach(
      (b) =>
        (b.onclick = () => {
          setSetting({ announce: { ...annCfg(), [key]: get(b.dataset.v) } });
          mark();
          typed();
          inp.focus();
        })
    );
    mark();
  };
  seg('apPlace', 'place', String);
  seg('apSecs', 'secs', Number);
  draw();
  el.style.width = '550px';
  openPop(el, { rect: $('#btnAnnounce').getBoundingClientRect(), onClose: () => (annDraw = null) });
  annDraw = draw;
  setTimeout(() => inp.focus(), 30);
}
$('#btnAnnounce').onclick = openAnnounce;
api.output.onStatus((open) => !open && hideAnnounce()); // the projector went off: nothing is left waiting to come back later
annMarks();
