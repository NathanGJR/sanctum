// Two people, two computers. The main computer runs the projector (songs and the Bible); a second computer, also
// running Sanctum, makes slide shows and puts up names on it. They talk over the church network with the phone
// remote's address and PIN (src/main/team.js on the helper, the /team/ part of src/main/stream.js on the main one).
// Uses the console's helpers (S, api, $, $$, modal, toast, people, showStrap, goLive…) from operator.js and remote-link.js.

// ---------------------------------------------------------------- on the main computer: what a helper sends
const teamWho = (m) => String(m.from || '').trim().slice(0, 60) || 'the second computer';
const teamMediaOk = (x) => x && typeof x === 'object' && typeof x.id === 'string' && x.id && typeof x.file === 'string' && /^media\//.test(x.file);
/** Put a helper's slide show (or photo or video) up now, or in the playlist, without moving the operator's own view. */
async function teamThen(item, m) {
  if (m.then === 'add') addToService(item, true);
  else if (m.then === 'show') await goLive(item, Number.isInteger(m.index) ? m.index : 0);
}
self.teamAnswer = async (m) => {
  const from = teamWho(m);
  if (m.q === 'teamPres') {
    const p = m.pres;
    if (!p || typeof p !== 'object' || typeof p.id !== 'string' || !p.id || !Array.isArray(p.slides)) return { error: 'That is not a slide show.' };
    let added = 0;
    for (const x of Array.isArray(m.media) ? m.media : [])
      if (teamMediaOk(x) && !mediaById(x.id)) {
        S.lib.media.push({ ...x, folder: '' });
        added++;
      }
    const pres = { ...p, name: String(p.name || 'Slides').slice(0, 200), teamFrom: from };
    const i = S.lib.presentations.findIndex((x) => x.id === p.id);
    if (i >= 0) S.lib.presentations[i] = pres;
    else S.lib.presentations.push(pres);
    saveLib();
    renderPres();
    if (added) renderMedia();
    const item = { type: 'presentation', refId: pres.id };
    if (i >= 0 && (S.view.pres?.item.refId === pres.id || S.live?.item.refId === pres.id)) refreshAfterSettings();
    await teamThen(item, m);
    toast(`${m.then === 'show' ? 'On the screen' : m.then === 'add' ? 'In the playlist' : i >= 0 ? 'Updated' : 'New slides'} from ${from}: ${pres.name}`);
    return { ok: true, updated: i >= 0 };
  }
  if (m.q === 'teamMedia') {
    const x = m.media;
    if (!teamMediaOk(x)) return { error: 'That is not a photo or a video.' };
    if (!mediaById(x.id)) {
      S.lib.media.push({ ...x, name: String(x.name || 'Untitled').slice(0, 200), folder: '' });
      saveLib();
      renderMedia();
    }
    await teamThen({ type: 'media', refId: x.id }, m);
    toast(`${m.then === 'show' ? 'On the screen' : m.then === 'add' ? 'In the playlist' : 'New'} from ${from}: ${x.name || 'a picture'}`);
    return { ok: true };
  }
  if (m.q === 'teamPerson') {
    const name = String(m.name || '').trim().slice(0, 80);
    const role = String(m.role || '').trim().slice(0, 80);
    if (!name) return { error: 'Type a name first.' };
    let p = people().find((x) => normTxt(x.name || '') === normTxt(name));
    if (!p) {
      p = { id: uid(), name, role, auto: '' };
      setSetting({ people: [...people(), p] });
    } else if (role && role !== p.role) {
      p.role = role;
      setSetting({ people: [...people()] });
    }
    if (m.show) showStrap(p, { quiet: true });
    remoteSync();
    return { ok: true, id: p.id, works: namesWork() };
  }
  return {};
};

// ---------------------------------------------------------------- on the helper: the connection
const TEAM = { status: { connected: false, error: '', name: '' }, remote: null, busy: '' };
const teamCfg = () => S.settings.team || {};
const teamOn = () => !!(api.team && TEAM.status.connected);
function teamChanged() {
  const b = $('#btnTeam');
  if (b) {
    const c = teamCfg();
    b.classList.toggle('hidden', !api.team || teamTabOn() || !(c.host && (c.connect || TEAM.status.connected || TEAM.status.error)));
    b.classList.toggle('on', TEAM.status.connected);
    b.classList.toggle('err', !TEAM.status.connected && !!TEAM.status.error);
    $('.tb-txt', b).textContent = TEAM.status.connected ? `Main: ${TEAM.status.name || c.host}` : 'Main computer';
    b.title = TEAM.status.connected ? `Helping ${TEAM.status.name || c.host}: slides and names go to its screen` : TEAM.status.error || 'Not connected to the main computer';
  }
  // The Main computer tab is there while this computer is (or should be) connected to a main one
  const tab = $('#tabMain');
  if (tab) {
    tab.classList.toggle('hidden', !teamTabOn());
    tab.classList.toggle('on', TEAM.status.connected);
    tab.classList.toggle('err', !TEAM.status.connected && !!TEAM.status.error);
    tab.title = TEAM.status.connected ? `The main computer, ${TEAM.status.name || teamCfg().host}: open its songs, verses and slides on its screen (Ctrl+5)` : TEAM.status.error || 'Connecting to the main computer…';
  }
  if (S.mode === 'main') teamTabOn() ? drawMain() : setMode('songs');
  teamPanelDraw?.();
  settingsRefresh?.();
}
if (api.team) {
  api.team.onStatus((st) => {
    const was = TEAM.status.connected;
    TEAM.status = st;
    if (!st.connected) TEAM.remote = null;
    self.annRemote?.(TEAM.remote);
    // Connected: the main computer's songs, Bible, playlist and screen open on this one (the Main computer tab)
    if (st.connected && !was) {
      MV.lists = {};
      MV.books = null;
      MV.verses = null;
      MV.liveKey = MV.plKey = '';
      if (!MV.opened) {
        MV.opened = true;
        teamChanged();
        return setMode('main');
      }
    }
    teamChanged();
  });
  api.team.onEvent(({ event, data }) => {
    if (event === 'remote') {
      TEAM.remote = data;
      self.annRemote?.(data);
      teamPanelDraw?.();
      if (S.mode === 'main') mvLive();
    }
  });
}
async function teamConnect(c = teamCfg(), { quiet = false } = {}) {
  try {
    await api.team.connect({ host: c.host, port: c.port || 7780, pin: c.pin });
    if (!quiet) toast(`Connected to ${TEAM.status.name || c.host}`);
    return true;
  } catch (e) {
    if (!quiet) toast(cleanErr(e), true, 6000);
    return false;
  } finally {
    teamChanged();
  }
}
// Connect by itself when Sanctum starts, if it was connected last time.
setTimeout(() => {
  const c = teamCfg();
  if (api.team && c.connect && c.host && c.pin) teamConnect(c, { quiet: true });
  teamChanged();
}, 2500);

const teamMediaMap = () => Object.fromEntries(S.lib.media.map((m) => [m.id, m]));
/** A slide show to the main computer: then shown now ('show'), added to its playlist ('add'), or only kept there. */
async function teamSendPres(p, then, index) {
  if (!teamOn()) return toast('Not connected to the main computer. Settings → Second computer.', true);
  TEAM.busy = p.id;
  teamPanelDraw?.();
  const t = setTimeout(() => toast(`Sending “${p.name}” to the main computer…`), 600);
  try {
    await api.team.sendPres(JSON.parse(JSON.stringify(p)), teamMediaMap(), { then, index });
    clearTimeout(t);
    toast(then === 'show' ? `On the main screen: ${p.name}` : then === 'add' ? `In the main computer’s playlist: ${p.name}` : `Sent to the main computer: ${p.name}`);
  } catch (e) {
    clearTimeout(t);
    toast(cleanErr(e), true, 6000);
  }
  TEAM.busy = '';
  teamPanelDraw?.();
}
async function teamSendMedia(m, then) {
  if (!teamOn()) return toast('Not connected to the main computer. Settings → Second computer.', true);
  const t = setTimeout(() => toast(`Sending “${m.name}” to the main computer…`), 600);
  try {
    await api.team.sendMedia(JSON.parse(JSON.stringify(m)), { then });
    clearTimeout(t);
    toast(then === 'show' ? `On the main screen: ${m.name}` : `In the main computer’s playlist: ${m.name}`);
  } catch (e) {
    clearTimeout(t);
    toast(cleanErr(e), true, 6000);
  }
}
const teamCmd = (msg) => api.team.cmd(msg).catch((e) => toast(cleanErr(e), true));
/** Extra lines for the slide show and photo menus while this computer helps a main one. */
function teamMenu(item) {
  if (!teamOn()) return [];
  if (item.type === 'presentation') {
    const p = presById(item.refId);
    return p ? ['-', { label: 'Show on the main computer', icon: 'cast', onClick: () => teamSendPres(p, 'show') }, { label: 'Add to the main computer’s playlist', icon: 'plus', onClick: () => teamSendPres(p, 'add') }] : [];
  }
  if (item.type === 'media') {
    const m = mediaById(item.refId);
    return m ? ['-', { label: 'Show on the main computer', icon: 'cast', onClick: () => teamSendMedia(m, 'show') }, { label: 'Add to the main computer’s playlist', icon: 'plus', onClick: () => teamSendMedia(m, 'add') }] : [];
  }
  return [];
}

// ---------------------------------------------------------------- on the helper: the "Main computer" panel
let teamPanelDraw = null;
function openTeamPanel(anchor) {
  const el = document.createElement('div');
  el.className = 'popover team-pop';
  el.innerHTML = `<div class="pop-head"><div><div class="pop-title" id="tpTitle">Main computer</div><div class="pop-sub" id="tpSub"></div></div><button class="mini" id="tpSet">${icon('sliders')}Settings</button></div>
    <div id="tpBody"></div>
    <div class="tp-sec" id="tpNameSec"><div class="tp-h">Names</div><div class="names-list" id="tpNames"></div>
      <div class="tp-add"><input id="tpName" placeholder="Name, e.g. Pastor James Mensah" spellcheck="false"><input id="tpRole" placeholder="Role" spellcheck="false"><button class="btn primary" id="tpNameGo">${icon('cast')}Show</button></div></div>
    <div class="tp-sec" id="tpShowSec"><div class="tp-h">Slides from this computer</div><div class="tp-shows" id="tpShows"></div></div>`;
  $('#tpSet', el).onclick = () => (closePop(), openSettings('team'));
  const addName = async () => {
    const name = $('#tpName', el).value.trim();
    if (!name) return $('#tpName', el).focus();
    try {
      const r = await api.team.person({ name, role: $('#tpRole', el).value.trim(), show: true });
      if (r.error) throw new Error(r.error);
      toast(r.works === false ? `Added ${name}, but the main computer shows names on its stream only, and its stream is off` : `On the main screen: ${name}`, r.works === false);
      $('#tpName', el).value = '';
      $('#tpRole', el).value = '';
    } catch (e) {
      toast(cleanErr(e), true);
    }
  };
  $('#tpNameGo', el).onclick = addName;
  $('#tpName', el).onkeydown = $('#tpRole', el).onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addName();
    }
  };
  const draw = (first = false) => {
    if (!first && !el.isConnected) return (teamPanelDraw = null);
    const st = TEAM.status;
    const R = TEAM.remote;
    $('#tpTitle', el).textContent = st.connected ? `Main computer · ${st.name || teamCfg().host}` : 'Main computer';
    $('#tpSub', el).textContent = st.connected ? 'Your slides and names go to its screen' : st.error || 'Not connected';
    $('#tpNameSec', el).classList.toggle('hidden', !st.connected);
    $('#tpShowSec', el).classList.toggle('hidden', !st.connected);
    const body = $('#tpBody', el);
    if (!st.connected) {
      body.innerHTML = `<div class="bgp-empty">${esc(st.error || 'This computer is not connected to the main one.')}<div class="row-btns" style="justify-content:center;margin-top:10px">${teamCfg().host ? `<button class="btn primary" id="tpGo">${icon('link')}Connect again</button>` : ''}<button class="btn" id="tpSetup">${icon('sliders')}Set up</button></div></div>`;
      $('#tpGo', body) && ($('#tpGo', body).onclick = () => teamConnect());
      $('#tpSetup', body).onclick = () => (closePop(), openSettings('team'));
      return;
    }
    // What is on the main screen, and (for slides, photos and quick slides) Back, Next and its slides
    const L = R?.live;
    const mine = L && ['presentation', 'media', 'text'].includes(L.type);
    body.innerHTML = `<div class="tp-now"><div class="tp-h">On its screen now</div>
      <div class="tp-live"><b>${L ? esc(L.title) : 'Nothing'}</b>${L ? `<span>${L.slides.length > 1 ? `slide ${L.index + 1} of ${L.slides.length}` : ''}${R.black ? ' · black screen' : R.clear ? ' · words hidden' : ''}</span>` : ''}</div>
      ${mine && L.slides.length > 1 ? `<div class="row-btns"><button class="btn" id="tpPrev">‹ Back</button><button class="btn" id="tpNext">Next ›</button></div><div class="tp-slides">${L.slides.map((s, i) => `<button class="tp-slide${i === L.index ? ' on' : ''}" data-i="${i}"><span class="n">${i + 1}</span><span class="t">${esc(s.text || s.label || 'Slide')}</span></button>`).join('')}</div>` : ''}</div>`;
    if (mine && L.slides.length > 1) {
      $('#tpPrev', body).onclick = () => teamCmd({ cmd: 'prev' });
      $('#tpNext', body).onclick = () => teamCmd({ cmd: 'next' });
      $$('.tp-slide', body).forEach((b) => (b.onclick = () => teamCmd({ cmd: 'slide', index: +b.dataset.i })));
    }
    // Names on the main computer
    const list = R?.people || [];
    $('#tpNames', el).innerHTML = list.length
      ? list.map((p) => `<button class="name-row${R.strap === p.id ? ' on' : ''}" data-id="${esc(p.id)}"><span class="nm"><b>${esc(p.name)}</b><span>${esc(p.role || '')}</span></span><span class="go">${R.strap === p.id ? 'Hide' : 'Show'}</span></button>`).join('')
      : `<div class="bgp-empty">No names on the main computer yet. Type one below.</div>`;
    $$('.name-row', $('#tpNames', el)).forEach((b) => (b.onclick = () => teamCmd({ cmd: 'strap', id: b.dataset.id })));
    // This computer's slide shows
    const shows = S.lib.presentations;
    $('#tpShows', el).innerHTML = shows.length
      ? shows
          .map((p) => {
            const live = L?.type === 'presentation' && L.title === p.name;
            return `<div class="tp-show${live ? ' live' : ''}" data-id="${esc(p.id)}"><span class="nm"><b>${esc(p.name)}</b><span>${plural(p.slides.length, 'slide')}${live ? ' · on the screen' : ''}</span></span>${TEAM.busy === p.id ? '<span class="muted">Sending…</span>' : `<button class="mini" data-a="add" title="Add to the main computer’s playlist">${icon('plus')}Playlist</button><button class="mini primary" data-a="show">${icon('cast')}Show</button>`}</div>`;
          })
          .join('')
      : `<div class="bgp-empty">No slides on this computer yet. Make some in the Slides tab, then show them from here.</div>`;
    $$('.tp-show', $('#tpShows', el)).forEach((row) =>
      $$('[data-a]', row).forEach((b) => {
        b.onclick = () => {
          const p = presById(row.dataset.id);
          if (p) teamSendPres(p, b.dataset.a);
        };
      })
    );
  };
  draw(true);
  teamPanelDraw = draw;
  el.style.width = '440px';
  openPop(el, { rect: anchor.getBoundingClientRect(), onClose: () => (teamPanelDraw = null) });
}
$('#btnTeam') && ($('#btnTeam').onclick = (e) => (teamOn() ? setMode('main') : openTeamPanel(e.currentTarget)));

// ---------------------------------------------------------------- on the helper: the Main computer tab
// Everything on the main computer, on this screen: its songs, Bible, slides and photos (double-click shows one on
// its screen, + adds it to its playlist), what it shows now with Back and Next, a live picture of its projector or
// stream, Wallpaper, Hide text, Black and End, the stream's Auto, Full and Hide, its playlist and its names.
const MV = { tab: 'songs', q: '', results: null, sid: 0, lists: {}, books: null, book: 0, chapter: 0, verses: null, rows: [], sel: -1, pv: 'proj', frame: '', opened: false, liveKey: '', liveIndex: -1, plKey: '', seq: 0, err: '' };
const teamTabOn = () => !!api.team && (TEAM.status.connected || !!(teamCfg().connect && teamCfg().host));
self.teamTabOn = teamTabOn;
const mvBase = () => (TEAM.status.connected && TEAM.status.host ? `http://${TEAM.status.host}:${TEAM.status.port || 7780}` : '');
const MV_TABS = [['songs', 'Songs'], ['bible', 'Bible'], ['pres', 'Slides'], ['media', 'Photos & videos']];

function buildMain() {
  const root = $('#mode-main');
  if (root.dataset.built) return root;
  root.dataset.built = '1';
  root.innerHTML = `<div class="mv-off hidden" id="mvOff"></div>
    <div class="cols mv-cols">
      <div class="pane lib-pane mv-lib">
        <div class="pane-head"><div class="seg small" id="mvTabs">${MV_TABS.map(([k, l]) => `<button data-t="${k}">${l}</button>`).join('')}</div><span class="spacer"></span><button class="mini" id="mvReload" title="Read the main computer’s lists again">${icon('rotateCcw')}</button></div>
        <div class="mv-search"><div class="searchbox inline">${icon('search')}<input id="mvSearch" placeholder="Search it: a song, a line, a verse (rom 8 28)" spellcheck="false"></div></div>
        <div class="mv-crumb hidden" id="mvCrumb"></div>
        <ul class="list" id="mvList"></ul>
        <div class="pane-foot muted small"><span>Double-click or Enter shows it on the main screen. <b>+</b> adds it to the main playlist.</span></div>
      </div>
      <div class="pane grow mv-now">
        <div class="pane-head"><div class="mv-now-h"><span class="k">On the main screen</span><b id="mvNowT">Nothing</b></div><span class="muted small" id="mvNowS"></span><span class="spacer"></span>
          <button class="btn" id="mvPrev" title="Back (←)">‹ Back</button><button class="btn primary" id="mvNext" title="Next (→ or Space)">Next ›</button></div>
        <div class="cards mv-slides" id="mvSlides"></div>
        <div class="pane-foot muted small"><span>Double-click a slide to show it. ← → and Space move through it, as on the main computer.</span></div>
      </div>
      <div class="mv-side">
        <div class="pane mv-out">
          <div class="pane-head"><div class="pv-tabs" id="mvPv"><button data-pv="proj" class="active" title="What its projector shows">Projector</button><button data-pv="stream" title="What people watching online see over the camera">Stream</button></div><span class="spacer"></span><span class="muted small mv-who" id="mvWho"></span></div>
          <div class="preview mv-mirror" id="mvMirror"><iframe id="mvFrame" title="The main computer’s screen" tabindex="-1"></iframe></div>
          <div class="fkeys" id="mvKeys"><button data-c="wallpaper" title="Wallpaper on the main screen (F8)"><kbd>F8</kbd>Wallpaper</button><button data-c="hideText" title="Hide or show the words (F9)"><kbd>F9</kbd>Hide text</button><button data-c="black" title="Black screen (F10)"><kbd>F10</kbd>Black</button><button data-c="end" title="Clear the main screen (Esc)"><kbd>Esc</kbd>End</button></div>
          <div class="mv-stream"><span class="k">Stream</span><div class="seg small" id="mvStream"><button data-m="auto" title="Follow the main computer’s Settings → Live stream">Auto</button><button data-m="full" title="Full screen on the stream">Full</button><button data-m="off" title="Nothing from Sanctum on the stream: only the camera">Hide</button></div><span class="muted small mv-note" id="mvStreamNote"></span></div>
          <div class="mv-stream mv-ann hidden" id="mvAnn"><span class="k">Notice</span><span class="v" id="mvAnnWhat"></span><span class="ann-left" id="mvAnnLeft"></span><button class="mini" id="mvAnnStop" title="Take the announcement off the main computer’s projector">${icon('x')}Take down</button></div>
        </div>
        <div class="pane mv-pl"><div class="pane-head"><span class="ttl">Playlist</span><span class="spacer"></span><span class="muted small mv-svc" id="mvSvc"></span></div><ol class="list" id="mvPlaylist"></ol></div>
        <div class="pane mv-more"><div class="scroll">
          <div class="tp-h">Names</div><div class="names-list" id="mvNames"></div>
          <div class="tp-add"><input id="mvPerson" placeholder="Name, e.g. Pastor James Mensah" spellcheck="false"><input id="mvRole" placeholder="Role" spellcheck="false"><button class="btn primary" id="mvPersonGo">${icon('cast')}Show</button></div>
          <div class="tp-h" style="margin-top:14px">Slides from this computer</div><div class="tp-shows" id="mvShows"></div>
        </div></div>
      </div>
    </div>`;
  $$('#mvTabs button', root).forEach((b) => (b.onclick = () => mvTab(b.dataset.t)));
  $('#mvReload', root).onclick = () => ((MV.lists = {}), (MV.books = null), (MV.verses = null), mvSearch($('#mvSearch').value, true), mvLoad(true));
  const inp = $('#mvSearch', root);
  inp.oninput = () => mvSearch(inp.value);
  inp.onkeydown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      mvMove(e.key === 'ArrowDown' ? 1 : -1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const r = MV.rows[MV.sel] || MV.rows.find((x) => x.send || x.nav);
      if (r?.send) mvSend(r, e.ctrlKey || e.metaKey);
      else r?.nav?.();
    } else if (e.key === 'Escape' && inp.value) {
      e.preventDefault();
      e.stopPropagation();
      inp.value = '';
      mvSearch('');
    }
  };
  const ul = $('#mvList', root);
  ul.onclick = (e) => {
    const li = e.target.closest('li[data-i]');
    const r = li && MV.rows[+li.dataset.i];
    if (!r) return;
    if (e.target.closest('.mv-add')) return mvSend(r, true);
    if (e.target.closest('.mv-go')) return mvSend(r, false);
    if (r.nav) return r.nav();
    mvSelect(+li.dataset.i);
  };
  ul.ondblclick = (e) => {
    const li = e.target.closest('li[data-i]');
    const r = li && MV.rows[+li.dataset.i];
    if (r?.send && !e.target.closest('button')) mvSend(r, false);
  };
  $('#mvCrumb', root).onclick = (e) => {
    const b = e.target.closest('[data-to]');
    if (!b) return;
    if (b.dataset.to === 'books') MV.book = 0;
    MV.chapter = 0;
    MV.verses = null;
    MV.sel = -1;
    mvDrawList();
  };
  $('#mvPrev', root).onclick = () => teamCmd({ cmd: 'prev' });
  $('#mvNext', root).onclick = () => teamCmd({ cmd: 'next' });
  $('#mvSlides', root).ondblclick = (e) => {
    const b = e.target.closest('.mv-slide');
    if (b) teamCmd({ cmd: 'slide', index: +b.dataset.i });
  };
  $$('#mvPv button', root).forEach((b) => (b.onclick = () => ((MV.pv = b.dataset.pv), mvFrame())));
  $$('#mvKeys button', root).forEach((b) => (b.onclick = () => teamCmd({ cmd: b.dataset.c })));
  $$('#mvStream button', root).forEach((b) => (b.onclick = () => mvStreamMode(b.dataset.m)));
  $('#mvAnnStop', root).onclick = () => annStop();
  const pl = $('#mvPlaylist', root);
  pl.onclick = (e) => {
    const li = e.target.closest('li[data-i]');
    if (!li) return;
    if (e.target.closest('.mv-go')) return teamCmd({ cmd: 'item', i: +li.dataset.i });
    $$('li', pl).forEach((x) => x.classList.toggle('selected', x === li));
  };
  pl.ondblclick = (e) => {
    const li = e.target.closest('li[data-i]');
    if (li && !e.target.closest('button')) teamCmd({ cmd: 'item', i: +li.dataset.i });
  };
  $('#mvNames', root).onclick = (e) => {
    const b = e.target.closest('.name-row');
    if (b) teamCmd({ cmd: 'strap', id: b.dataset.id });
  };
  const addPerson = async () => {
    const name = $('#mvPerson').value.trim();
    if (!name) return $('#mvPerson').focus();
    try {
      const r = await api.team.person({ name, role: $('#mvRole').value.trim(), show: true });
      if (r.error) throw new Error(r.error);
      toast(r.works === false ? `Added ${name}, but the main computer shows names on its stream only, and its stream is off` : `On the main screen: ${name}`, r.works === false);
      $('#mvPerson').value = $('#mvRole').value = '';
    } catch (e) {
      toast(cleanErr(e), true);
    }
  };
  $('#mvPersonGo', root).onclick = addPerson;
  $('#mvPerson', root).onkeydown = $('#mvRole', root).onkeydown = (e) => e.key === 'Enter' && (e.preventDefault(), addPerson());
  $('#mvShows', root).onclick = (e) => {
    const b = e.target.closest('[data-a]');
    const p = b && presById(b.closest('[data-id]').dataset.id);
    if (p) teamSendPres(p, b.dataset.a);
  };
  return root;
}

/** The whole tab: called when it opens, and when the connection changes. */
function drawMain() {
  if (!api.team) return;
  buildMain();
  const st = TEAM.status;
  const off = $('#mvOff');
  off.classList.toggle('hidden', st.connected);
  if (!st.connected) {
    off.innerHTML = `${icon('link')}<span>${esc(st.error || 'Connecting to the main computer…')}</span><span class="spacer"></span><button class="btn primary" id="mvAgain">Connect again</button><button class="btn" id="mvSetup">${icon('sliders')}Settings</button>`;
    $('#mvAgain', off).onclick = () => teamConnect();
    $('#mvSetup', off).onclick = () => openSettings('team');
  }
  $('#mvWho').textContent = st.connected ? st.name || teamCfg().host : '';
  $$('#mvTabs button').forEach((b) => b.classList.toggle('active', b.dataset.t === MV.tab));
  mvFrame();
  mvLive();
  mvDrawList();
  if (st.connected) mvLoad();
}
self.drawMain = drawMain;

/** A picture of the main computer's projector (or its stream), straight from its own web page: it keeps itself up to date. */
function mvFrame() {
  const f = $('#mvFrame');
  if (!f) return;
  const base = mvBase();
  const src = base ? `${base}/${MV.pv === 'stream' ? 'overlay' : 'full'}?team=1` : 'about:blank';
  if (MV.frame !== src) {
    MV.frame = src;
    f.src = src;
  }
  $('#mvMirror').classList.toggle('stream', MV.pv === 'stream');
  $$('#mvPv button').forEach((b) => b.classList.toggle('active', b.dataset.pv === MV.pv));
  self.annChanged?.(false); // a quick announcement shows over its projector's picture, not over its stream's
}

/** What the main computer shows now, its buttons, stream, playlist and names: after every change there. */
function mvLive() {
  if (!$('#mvSlides')) return;
  const R = TEAM.remote;
  const L = R?.live;
  $('#mvNowT').textContent = L ? L.title : 'Nothing';
  const bits = [];
  if (L && L.slides.length > 1) bits.push(`slide ${L.index + 1} of ${L.slides.length}`);
  if (R?.black) bits.push('black screen');
  else if (R?.clear) bits.push('words hidden');
  if (R?.wall) bits.push('wallpaper');
  $('#mvNowS').textContent = bits.join(' · ');
  $('#mvPrev').disabled = $('#mvNext').disabled = !L;
  // The slides of what is on its screen; only drawn again when it is something else
  const box = $('#mvSlides');
  const key = L ? JSON.stringify([L.title, L.type, L.slides]) : R ? 'none' : '';
  if (key !== MV.liveKey) {
    MV.liveKey = key;
    MV.liveIndex = -1;
    box.innerHTML = L
      ? L.slides.map((s, i) => `<button class="card mv-slide" data-i="${i}" style="--i:${i}"><div class="c-head"><span class="tag">${esc(s.label || 'Slide ' + (i + 1))}</span><span class="n">${i + 1}</span></div><div class="c-body">${esc(s.text || '')}</div></button>`).join('')
      : `<div class="empty">${R ? 'Nothing on the main screen right now. Double-click a song, a verse or slides on the left to show it.' : TEAM.status.connected ? 'Waiting for the main computer…' : 'Not connected to the main computer.'}</div>`;
  }
  if (L && MV.liveIndex !== L.index) {
    MV.liveIndex = L.index;
    $$('.mv-slide', box).forEach((b, i) => b.classList.toggle('live', i === L.index));
    $$('.mv-slide', box)[L.index]?.scrollIntoView({ block: 'nearest' });
  }
  // Wallpaper, Hide text and Black light up while they are on there
  const on = { wallpaper: R?.wall, hideText: R?.clear, black: R?.black };
  $$('#mvKeys button').forEach((b) => {
    b.classList.toggle('on', !!on[b.dataset.c]);
    b.disabled = !R;
  });
  // The stream: Sanctum 1.0.7 or later on the main computer says what its stream shows, and takes Auto, Full and Hide
  const can = !!R && 'streamMode' in R;
  $$('#mvStream button').forEach((b) => {
    b.classList.toggle('active', can && R.streamMode === b.dataset.m);
    b.disabled = !can;
  });
  $('#mvStreamNote').textContent = !R ? '' : !can ? 'Update the main computer to Sanctum 1.0.7 to switch its stream from here.' : !R.streamOn ? 'Its live stream is switched off.' : R.streamMode === 'off' ? 'Only the camera' : '';
  // Its playlist
  $('#mvSvc').textContent = R?.service || '';
  const items = R?.items || [];
  const plKey = JSON.stringify([items, R?.liveItem]);
  if (plKey !== MV.plKey) {
    MV.plKey = plKey;
    $('#mvPlaylist').innerHTML = items.length
      ? items.map((it) => `<li data-i="${it.i}" class="${it.i === R.liveItem ? 'live' : ''}"><span class="n">${it.i + 1}</span><div class="meta"><div class="name">${esc(it.title)}</div>${it.sub ? `<div class="sub">${esc(plainText(it.sub))}</div>` : ''}</div><button class="mini primary mv-go" title="Show it on the main screen">Show</button></li>`).join('')
      : `<li class="empty muted small">${R ? 'The main computer’s playlist is empty.' : ''}</li>`;
  }
  // Its names, and this computer's own slide shows
  const list = R?.people || [];
  $('#mvNames').innerHTML = list.length
    ? list.map((p) => `<button class="name-row${R.strap === p.id ? ' on' : ''}" data-id="${esc(p.id)}"><span class="nm"><b>${esc(p.name)}</b><span>${esc(p.role || '')}</span></span><span class="go">${R.strap === p.id ? 'Hide' : 'Show'}</span></button>`).join('')
    : `<div class="bgp-empty">No names on the main computer yet. Type one below.</div>`;
  const shows = S.lib.presentations;
  $('#mvShows').innerHTML = shows.length
    ? shows
        .map((p) => {
          const live = L?.type === 'presentation' && L.title === p.name;
          return `<div class="tp-show${live ? ' live' : ''}" data-id="${esc(p.id)}"><span class="nm"><b>${esc(p.name)}</b><span>${plural(p.slides.length, 'slide')}${live ? ' · on the screen' : ''}</span></span>${TEAM.busy === p.id ? '<span class="muted">Sending…</span>' : `<button class="mini" data-a="add" title="Add to the main computer’s playlist">${icon('plus')}Playlist</button><button class="mini primary" data-a="show">${icon('cast')}Show</button>`}</div>`;
        })
        .join('')
    : `<div class="bgp-empty">No slides on this computer yet. Make some in the Slides tab, then show them from here.</div>`;
}

function mvStreamMode(m) {
  teamCmd({ cmd: 'stream', mode: m });
  toast(m === 'auto' ? 'Main stream: automatic' : m === 'full' ? 'Main stream: full screen' : 'Main stream: hidden, only the camera');
}

// ---- the main computer's library: its lists, its Bible, and searching it
function mvTab(t) {
  MV.tab = t;
  MV.sel = -1;
  if ($('#mvSearch').value) {
    $('#mvSearch').value = '';
    MV.q = '';
    MV.results = null;
  }
  $$('#mvTabs button').forEach((b) => b.classList.toggle('active', b.dataset.t === t));
  mvDrawList();
  mvLoad(true);
}
async function mvLoad(fresh = false) {
  if (!teamOn()) return;
  const tab = MV.tab;
  try {
    if (tab === 'bible') {
      if (fresh || !MV.books) {
        const r = await api.team.ask({ q: 'books' });
        MV.books = r.books || [];
        MV.bibleNote = r.error || '';
        MV.trans = r.trans || '';
      }
      if (MV.book && MV.chapter && (fresh || !MV.verses)) MV.verses = (await api.team.ask({ q: 'chapter', book: MV.book, chapter: MV.chapter })).verses || [];
    } else if (fresh || !MV.lists[tab]) MV.lists[tab] = (await api.team.ask({ q: 'list', what: tab })).items || [];
    MV.err = '';
  } catch (e) {
    MV.err = cleanErr(e);
  }
  if (MV.tab === tab && !MV.q) mvDrawList();
}
let mvSearchTimer = 0;
function mvSearch(text, again = false) {
  const q = String(text || '').trim();
  if (q === MV.q && !again) return;
  if (!q || !MV.q) MV.results = null;
  MV.q = q;
  MV.sel = q ? 0 : -1;
  clearTimeout(mvSearchTimer);
  const seq = ++MV.seq;
  if (!q) return mvDrawList();
  if (!MV.results) mvDrawList();
  mvSearchTimer = setTimeout(async () => {
    try {
      const r = await api.team.ask({ q: 'search', text: q });
      if (seq !== MV.seq) return;
      MV.results = (r.results || []).map((x) => ({ ...x, sid: r.sid }));
      MV.err = '';
    } catch (e) {
      if (seq !== MV.seq) return;
      MV.results = [];
      MV.err = cleanErr(e);
    }
    MV.sel = 0;
    mvDrawList();
  }, 160);
}
const bookOf = (nr) => MV.books?.find((b) => b.nr === nr);
function mvRows() {
  if (MV.q) {
    if (!MV.results) return [{ empty: 'Searching the main computer…' }];
    if (!MV.results.length) return [{ empty: MV.err || `Nothing on the main computer matches “${MV.q}”.` }];
    return MV.results.map((r) => ({ label: r.label, sub: r.sub, tag: r.kind, send: (add) => teamCmd({ cmd: 'open', sid: r.sid, i: r.i, add }) }));
  }
  if (MV.tab === 'bible') {
    if (!MV.books) return [{ empty: MV.err || 'Reading the main computer’s Bible…' }];
    if (!MV.books.length) return [{ empty: MV.bibleNote || 'No Bible version is installed on the main computer.' }];
    const b = bookOf(MV.book);
    if (!b) return MV.books.map((x) => ({ label: x.name, sub: plural(x.chapters, 'chapter'), nav: () => mvBook(x.nr) }));
    if (!MV.chapter) return Array.from({ length: b.chapters }, (_, i) => ({ label: String(i + 1), num: true, nav: () => mvChapter(i + 1) }));
    if (!MV.verses) return [{ empty: MV.err || 'Reading…' }];
    return MV.verses.map((v) => ({ label: `${b.name} ${MV.chapter}:${v.v}`, html: `<b class="vn">${v.v}</b>${esc(v.text)}`, verse: true, send: (add) => teamCmd({ cmd: 'verse', book: MV.book, chapter: MV.chapter, verse: v.v, add }) }));
  }
  const list = MV.lists[MV.tab];
  if (!list) return [{ empty: MV.err || 'Reading the main computer’s list…' }];
  if (!list.length) return [{ empty: `${{ songs: 'No songs', pres: 'No slides', media: 'No photos or videos' }[MV.tab]} on the main computer yet.` }];
  return list.map((x) => ({ label: x.label, sub: x.sub, send: (add) => teamCmd({ cmd: 'openItem', type: x.type, refId: x.refId, add }) }));
}
function mvBook(nr) {
  MV.book = nr;
  MV.chapter = 0;
  MV.verses = null;
  MV.sel = -1;
  mvDrawList();
}
function mvChapter(c) {
  MV.chapter = c;
  MV.verses = null;
  MV.sel = -1;
  mvDrawList();
  mvLoad();
}
function mvDrawList() {
  const ul = $('#mvList');
  if (!ul) return;
  MV.rows = mvRows();
  const b = !MV.q && MV.tab === 'bible' && bookOf(MV.book);
  const crumb = $('#mvCrumb');
  crumb.classList.toggle('hidden', !b);
  if (b) crumb.innerHTML = `<button class="link" data-to="books">Books</button> › ${MV.chapter ? `<button class="link" data-to="chapters">${esc(b.name)}</button> › Chapter ${MV.chapter}` : esc(b.name)}${MV.trans ? ` <span class="muted">(${esc(MV.trans)})</span>` : ''}`;
  ul.classList.toggle('nums', !!b && !MV.chapter);
  ul.innerHTML = MV.rows
    .map((r, i) =>
      r.empty
        ? `<li class="empty muted small">${esc(r.empty)}</li>`
        : r.num
          ? `<li data-i="${i}" class="num">${esc(r.label)}</li>`
          : `<li data-i="${i}" class="${r.verse ? 'verse' : ''}${i === MV.sel ? ' selected' : ''}"><div class="meta"><div class="name">${r.html || esc(r.label)}</div>${r.sub ? `<div class="sub">${r.tag ? `<span class="mv-tag">${esc(r.tag)}</span>` : ''}${esc(plainText(r.sub))}</div>` : r.tag ? `<div class="sub"><span class="mv-tag">${esc(r.tag)}</span></div>` : ''}</div>${r.send ? `<button class="mini mv-add" title="Add to the main computer’s playlist (${MODK}Enter)">${icon('plus')}</button><button class="mini primary mv-go" title="Show it on the main screen (Enter)">Show</button>` : r.nav ? icon('chevron', 'mv-nav') : ''}</li>`
    )
    .join('');
}
function mvSelect(i) {
  MV.sel = i;
  $$('#mvList li[data-i]').forEach((li) => li.classList.toggle('selected', +li.dataset.i === i));
  $(`#mvList li[data-i="${i}"]`)?.scrollIntoView({ block: 'nearest' });
}
function mvMove(d) {
  const ok = MV.rows.map((r, i) => (r.send || r.nav ? i : -1)).filter((i) => i >= 0);
  if (!ok.length) return;
  const at = ok.indexOf(MV.sel);
  mvSelect(ok[at < 0 ? (d > 0 ? 0 : ok.length - 1) : clamp(at + d, 0, ok.length - 1)]);
}
function mvSend(r, add) {
  r.send(add);
  toast(add ? `In the main computer’s playlist: ${r.label}` : `On the main screen: ${r.label}`);
}

// ---- keys on the Main computer tab work the main screen, as they would on the main computer itself
const MV_CMDS = { next: 'next', prev: 'prev', black: 'black', hideText: 'hideText', wallpaper: 'wallpaper', end: 'end', back: 'back' };
self.teamTakes = (name) => {
  if (!teamOn()) return false;
  if (name === 'endWallpaper') {
    teamCmd({ cmd: 'end' }).then(() => teamCmd({ cmd: 'wallpaper' }));
    return true;
  }
  if (/^stream:(auto|full|off)$/.test(name)) {
    mvStreamMode(name.slice(7));
    return true;
  }
  if (!MV_CMDS[name]) return false;
  teamCmd({ cmd: MV_CMDS[name] });
  return true;
};
self.teamKey = (e) => {
  if (!teamOn()) return;
  const k = e.key;
  if (k === 'Enter') {
    e.preventDefault();
    const r = MV.rows[MV.sel];
    if (r?.send) mvSend(r, e.ctrlKey || e.metaKey);
    else r?.nav?.();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const cmd = { ArrowRight: 'next', ' ': 'next', PageDown: 'next', ArrowLeft: 'prev', PageUp: 'prev', '.': 'black', Escape: 'end', '`': 'back', '~': 'back' }[k];
  if (cmd) {
    e.preventDefault();
    return teamCmd({ cmd });
  }
  if (k === 'ArrowDown' || k === 'ArrowUp') {
    e.preventDefault();
    return mvMove(k === 'ArrowDown' ? 1 : -1);
  }
  // Typing searches the main computer
  if (k.length === 1 && /[\p{L}\p{N}]/u.test(k)) {
    e.preventDefault();
    const inp = $('#mvSearch');
    inp.focus();
    inp.value += k;
    mvSearch(inp.value);
  }
};

// ---------------------------------------------------------------- Settings → Second computer
function paneTeam(p) {
  const draw = () => {
    const typed = $('#tmHost', p) && { host: $('#tmHost', p).value, pin: $('#tmPin', p).value, port: $('#tmPort', p).value }; // kept across a redraw
    const c = teamCfg();
    const st = TEAM.status;
    const r = S.settings.remote || {};
    const sst = S.stream || {};
    const ip = (sst.hosts && sst.hosts[0]) || '';
    const host = sst.name || ip || 'this-computer';
    p.innerHTML = `
      <p class="lead">Two people, two computers, both running Sanctum. The <b>main computer</b> runs the projector: songs and the Bible. A <b>second computer</b> makes slide shows and puts up names on the main screen at the same time. Both must be on the same network.</p>
      <fieldset><legend>This is the main computer (the one with the projector)</legend>
        ${
          r.enabled
            ? `<p style="margin:0 0 8px">On the second computer, open Sanctum → Settings → <b>Second computer</b>, click <b>Find</b> (or type the address) and type the PIN:</p>
               <div class="team-addr"><div><span class="k">Address</span><code>${esc(host)}</code></div>${ip && ip !== host ? `<div><span class="k">or</span><code>${esc(ip)}</code></div>` : ''}<div><span class="k">PIN</span><code>${esc(r.pin || '')}</code></div>${(sst.port || 7780) !== 7780 ? `<div><span class="k">Port</span><code>${esc(sst.port)}</code></div>` : ''}</div>
               <p class="small muted" style="margin:8px 0 0">It is the phone remote’s PIN. A new PIN (Settings → Phone remote) signs the second computer out too.</p>`
            : `<p style="margin:0 0 8px">The second computer uses the phone remote’s address and PIN, so switch that on first.</p><button class="btn primary" id="tmRemoteOn">${icon('check')}Switch on the phone remote</button>`
        }
      </fieldset>
      <fieldset><legend>This computer helps the main one</legend>
        <div class="form-grid three">
          <div class="field"><label>Main computer’s address</label><input id="tmHost" value="${esc(c.host || '')}" placeholder="e.g. CHURCH-PC or 192.168.1.20" spellcheck="false"></div>
          <div class="field"><label>PIN</label><input id="tmPin" value="${esc(c.pin || '')}" placeholder="from the main computer" spellcheck="false" inputmode="numeric"></div>
          <div class="field"><label>Port</label><input id="tmPort" type="number" value="${esc(c.port || 7780)}"></div>
        </div>
        <div class="si-actions">
          ${st.connected ? `<button class="btn" id="tmOff">${icon('x')}Disconnect</button>` : `<button class="btn primary" id="tmGo">${icon('link')}Connect</button>`}
          <button class="btn" id="tmFind">${icon('search')}Find the main computer</button>
          <div class="stream-status${st.connected ? ' on' : st.error ? ' err' : ''}"><span class="led"></span><span class="t">${esc(st.connected ? `Connected to ${st.name || c.host}` : st.error || 'Not connected')}</span></div>
        </div>
        <ul class="tips">
          <li>Once connected, the <b>Main</b> tab opens: the main computer’s songs, Bible, slides and photos (double-click one to show it on its screen), what it shows now with Back and Next, a live picture of its projector and stream, Wallpaper, Hide text, Black and End, the stream’s Auto, Full and Hide, its playlist and its names.</li>
          <li><b>Announce</b> in the toolbar puts a quick announcement (“please move your car”) on the main computer’s projector, never on its live stream.</li>
          <li>Right-click a slide show or a photo here for <b>Show on the main computer</b>. Its pictures and videos go across by themselves; edit it here and show it again to update it there.</li>
          <li>The main computer keeps its own songs and Bible: this one shows them and works its screen, with the same keys (← → Space, F8, F9, F10, Esc) while the Main tab is open.</li>
        </ul>
      </fieldset>`;
    if (typed) {
      $('#tmHost', p).value = typed.host;
      $('#tmPin', p).value = typed.pin;
      $('#tmPort', p).value = typed.port;
    }
    const form = () => ({ host: $('#tmHost', p).value.trim(), pin: $('#tmPin', p).value.trim(), port: +$('#tmPort', p).value || 7780 });
    $('#tmRemoteOn', p) && ($('#tmRemoteOn', p).onclick = () => setSetting({ remote: { ...(S.settings.remote || {}), enabled: true } }));
    $('#tmGo', p) &&
      ($('#tmGo', p).onclick = async (e) => {
        const f = form();
        if (!f.host) return toast('Type the main computer’s address, or click Find', true);
        if (!f.pin) return toast('Type the PIN shown on the main computer', true);
        e.currentTarget.disabled = true;
        const ok = await teamConnect(f);
        setSetting({ team: { ...f, connect: ok } });
        teamChanged();
      });
    $('#tmOff', p) &&
      ($('#tmOff', p).onclick = async () => {
        await api.team.disconnect();
        MV.opened = false;
        setSetting({ team: { ...teamCfg(), connect: false } });
        teamChanged();
      });
    $('#tmFind', p).onclick = async (e) => {
      const b = e.currentTarget;
      const label = b.innerHTML;
      b.disabled = true;
      b.textContent = 'Looking on the network…';
      const hit = await api.team.find(+$('#tmPort', p).value || 7780).catch(() => null);
      b.disabled = false;
      b.innerHTML = label;
      if (!hit) return toast('No Sanctum found on this network. On the main computer, switch on the phone remote, and make sure both are on the same Wi-Fi.', true, 7000);
      $('#tmHost', p).value = hit.host;
      toast(hit.remote ? `Found Sanctum on ${hit.name}. Type its PIN and click Connect.` : `Found Sanctum on ${hit.name}, but its phone remote is switched off. Switch it on there first.`, !hit.remote, 6000);
      $('#tmPin', p).focus();
    };
  };
  settingsRefresh = draw;
  draw();
}
