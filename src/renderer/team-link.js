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
    b.classList.toggle('hidden', !api.team || !(c.host && (c.connect || TEAM.status.connected || TEAM.status.error)));
    b.classList.toggle('on', TEAM.status.connected);
    b.classList.toggle('err', !TEAM.status.connected && !!TEAM.status.error);
    $('.tb-txt', b).textContent = TEAM.status.connected ? `Main: ${TEAM.status.name || c.host}` : 'Main computer';
    b.title = TEAM.status.connected ? `Helping ${TEAM.status.name || c.host}: slides and names go to its screen` : TEAM.status.error || 'Not connected to the main computer';
  }
  teamPanelDraw?.();
  settingsRefresh?.();
}
if (api.team) {
  api.team.onStatus((st) => {
    TEAM.status = st;
    if (!st.connected) TEAM.remote = null;
    teamChanged();
  });
  api.team.onEvent(({ event, data }) => {
    if (event === 'remote') {
      TEAM.remote = data;
      teamPanelDraw?.();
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
$('#btnTeam') && ($('#btnTeam').onclick = (e) => openTeamPanel(e.currentTarget));

// ---------------------------------------------------------------- Settings → Second computer
function paneTeam(p) {
  const draw = () => {
    const typed = $('#tmHost', p) && { host: $('#tmHost', p).value, pin: $('#tmPin', p).value, port: $('#tmPort', p).value }; // kept across a redraw
    const c = teamCfg();
    const st = TEAM.status;
    const r = S.settings.remote || {};
    const sst = S.stream || {};
    const host = sst.name || (sst.hosts && sst.hosts[0]) || 'this-computer';
    p.innerHTML = `
      <p class="lead">Two people, two computers, both running Sanctum. The <b>main computer</b> runs the projector: songs and the Bible. A <b>second computer</b> makes slide shows and puts up names on the main screen at the same time. Both must be on the same network.</p>
      <fieldset><legend>This is the main computer (the one with the projector)</legend>
        ${
          r.enabled
            ? `<p style="margin:0 0 8px">On the second computer, open Sanctum → Settings → <b>Second computer</b>, click <b>Find</b> (or type the address) and type the PIN:</p>
               <div class="team-addr"><div><span class="k">Address</span><code>${esc(host)}</code></div><div><span class="k">PIN</span><code>${esc(r.pin || '')}</code></div>${(sst.port || 7780) !== 7780 ? `<div><span class="k">Port</span><code>${esc(sst.port)}</code></div>` : ''}</div>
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
          <li>Once connected, the <b>Main: …</b> button at the top shows what is on the main screen. From it, put up names (or add new ones), and show your slide shows there or add them to its playlist. Back and Next move through them.</li>
          <li>Right-click a slide show or a photo here for <b>Show on the main computer</b>. Its pictures and videos go across by themselves; edit it here and show it again to update it there.</li>
          <li>The Bible and songs stay with the main computer, so the two of you never get in each other’s way.</li>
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
