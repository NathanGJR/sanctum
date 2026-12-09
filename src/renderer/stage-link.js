// The stage display: what the band and the preacher see on a phone, tablet or any screen on the church Wi-Fi
// (http://<this computer>:<port>/stage): the words on the projector now and next, the clock, and the booth's
// message. It is separate from the projector and the stream, and it only looks: it can't change anything.
// Uses the console's helpers (S, api, $, $$, modal, toast, openPop…) and remote-link.js (slideSummary, liveTitle).

S.stageMsg = null; // { id, text } while a message is up on the stage
let stageLast = null; // the item that was last on screen, for "Up next" between items

const stageCfg = () => S.settings.stage || {};
const stageOn = () => !!stageCfg().enabled;
const STAGE_PICTURE = new Set(['image', 'slide', 'design']);

/** One slide as the stage shows it: its words, or that it is a picture or a video. */
function stageSlide(s) {
  const c = s.content || {};
  const sum = slideSummary(s, 2000);
  const kind = c.kind === 'video' ? 'video' : STAGE_PICTURE.has(c.kind) ? 'picture' : 'text';
  return { label: s.book ? `${bookName(s.book)} ${s.label}` : sum.label, text: sum.text, kind };
}
function stageState() {
  const svc = activeService();
  const L = S.live;
  if (L) stageLast = L.item;
  const at = stageLast ? svc.items.indexOf(stageLast) : -1;
  const after = stageLast ? (at >= 0 ? svc.items[at + 1] : null) : svc.items[0];
  const cur = L ? L.slides[L.index] : null;
  const nxt = L ? L.slides[L.index + 1] : null;
  return {
    service: svc.name,
    title: L ? liveTitle(L) : '',
    index: L ? L.index : -1,
    count: L ? L.slides.length : 0,
    now: cur ? stageSlide(cur) : null,
    next: nxt ? stageSlide(nxt) : null,
    // a picture slide coming up is drawn on the stage as it will look
    nextState: nxt && STAGE_PICTURE.has(nxt.content?.kind) ? { content: nxt.content, background: nxt.background || null, style: nxt.style || null } : null,
    nextItem: after ? itemTitle(after) : '',
    black: !!S.black,
    clear: !!S.clearText,
    wall: !!S.wall,
    message: S.stageMsg,
  };
}
let stageQueued = false;
function stageSync() {
  renderStageRow();
  if (stageQueued || !stageOn()) return;
  stageQueued = true;
  setTimeout(() => {
    stageQueued = false;
    api.stage.state(stageState());
  }, 30);
}

// ---------------------------------------------------------------- the booth's message
S.stageTo = []; // the stage screens (their ids) the next message goes to; none ticked means every screen
const andList = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
/** The stage screens connected now, each with a label to show (two unnamed iPads read "iPad" and "iPad 2"). */
function stageScreens() {
  const count = {};
  return (stageOn() ? S.stream?.stageScreens || [] : []).map((s) => {
    count[s.name] = (count[s.name] || 0) + 1;
    return { ...s, label: count[s.name] > 1 ? `${s.name} ${count[s.name]}` : s.name };
  });
}
/** Who the next message goes to: the ticked screens that are still connected, or null for every screen. */
function stageTargets() {
  const to = stageScreens().filter((s) => s.id && S.stageTo.includes(s.id));
  return to.length ? to : null;
}
function sendStageMsg(text) {
  text = String(text || '').trim().slice(0, 140);
  if (!text) return;
  const to = stageTargets();
  S.stageMsg = { id: uid(), text, to: to ? to.map((s) => s.id) : null, toNames: to ? to.map((s) => s.label) : null };
  stageSync();
  toast(`${to ? 'On ' + andList(S.stageMsg.toNames) : 'On the stage'}: ${text}`);
}
function clearStageMsg() {
  if (!S.stageMsg) return;
  S.stageMsg = null;
  stageSync();
}
const STAGE_QUICK = ['5 minutes', '2 minutes', 'Please wrap up', 'Repeat the chorus', 'Last chorus', 'Come to the booth'];
function openStagePop(anchor) {
  const el = document.createElement('div');
  el.className = 'popover stage-pop';
  const draw = () => {
    const screens = stageScreens();
    const to = stageTargets();
    const typed = $('#spText', el)?.value || '';
    el.innerHTML = `<div class="pop-head"><div><div class="pop-title">Message to the stage</div><div class="pop-sub">Shows big at the top of the stage screen until you clear it</div></div><button class="mini" id="spSetup">${icon('monitor')}Set up</button></div>
      <div class="stage-to"><span class="k">Send to</span>${
        screens.length
          ? `<button class="chip${to ? '' : ' on'}" data-all>Every screen</button>` +
            screens.map((s) => `<button class="chip${to && to.some((t) => t.id === s.id) ? ' on' : ''}" data-s="${esc(s.id)}"${s.id ? '' : ' disabled title="Reload the page on this screen to send to it alone"'}>${icon('monitor')}<span>${esc(s.label)}</span></button>`).join('')
          : `<span class="muted">No stage screen is connected yet.</span> <button class="link" id="spHow">How to connect one</button>`
      }</div>
      ${screens.some((s) => !s.named) ? `<p class="stage-hint">Give each screen a name behind the gear on it (Pulpit, Band…) to tell them apart here.</p>` : ''}
      ${S.stageMsg ? `<div class="stage-now"><div class="w"><div class="t"></div><div class="to"></div></div><button class="btn" id="spClear">${icon('x')}Clear</button></div>` : ''}
      <div class="stage-quick">${STAGE_QUICK.map((q) => `<button class="chip" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
      <div class="stage-own"><input id="spText" maxlength="140" placeholder="Your own message…" spellcheck="true"><button class="btn primary" id="spSend">Send</button></div>`;
    $('#spText', el).value = typed;
    if (S.stageMsg) {
      $('.stage-now .t', el).textContent = S.stageMsg.text;
      $('.stage-now .to', el).textContent = S.stageMsg.toNames ? 'On ' + andList(S.stageMsg.toNames) + ' only' : 'On every stage screen';
    }
    if ($('[data-all]', el)) $('[data-all]', el).onclick = () => ((S.stageTo = []), draw());
    $$('[data-s]', el).forEach(
      (b) =>
        (b.onclick = () => {
          const id = b.dataset.s;
          const now = stageTargets() ? S.stageTo.filter((x) => screens.some((s) => s.id === x)) : [];
          S.stageTo = now.includes(id) ? now.filter((x) => x !== id) : [...now, id];
          draw();
        })
    );
    $$('[data-q]', el).forEach((b) => (b.onclick = () => (sendStageMsg(b.dataset.q), draw())));
    const send = () => {
      const t = $('#spText', el).value;
      if (!t.trim()) return $('#spText', el).focus();
      sendStageMsg(t);
      $('#spText', el).value = '';
      draw();
    };
    $('#spSend', el).onclick = send;
    $('#spText', el).onkeydown = (e) => {
      if (e.key !== 'Enter') return; // returning false here would swallow every other key
      e.preventDefault();
      send();
    };
    if ($('#spClear', el)) $('#spClear', el).onclick = () => (clearStageMsg(), draw());
    if ($('#spHow', el)) $('#spHow', el).onclick = () => (closePop(), openSettings('stage'));
    $('#spSetup', el).onclick = () => (closePop(), openSettings('stage'));
  };
  draw();
  stagePopDraw = draw;
  el.style.width = '440px';
  openPop(el, { rect: anchor.getBoundingClientRect(), onClose: () => (stagePopDraw = null) });
  setTimeout(() => $('#spText', el)?.focus(), 30);
}
let stagePopDraw = null; // redraws the open message box when screens come and go
/** The Stage message box from the toolbar, the menu or ⌘/Ctrl+Shift+M. */
function openStageMsg() {
  if (!stageOn()) {
    toast('Turn on the stage display first');
    return openSettings('stage');
  }
  const tb = $('#btnStage');
  openStagePop(tb.offsetParent ? tb : $('#btnStageMsg'));
}

/** "Stage" under the projection preview and Stage message in the toolbar, while the stage display is on. */
function renderStageRow() {
  const row = $('#stageRow');
  if (!row) return;
  const on = stageOn();
  row.classList.toggle('hidden', !on);
  const screens = stageScreens();
  const m = S.stageMsg;
  const what = $('#stageWhat');
  what.textContent = m ? `“${m.text}”${m.toNames ? ' → ' + m.toNames.join(', ') : ''}` : screens.length ? screens.map((s) => s.label).join(', ') : 'no screen yet';
  what.title = m ? `On ${m.toNames ? andList(m.toNames) : 'every stage screen'}: ${m.text}` : screens.length ? `${plural(screens.length, 'stage screen')} connected` : 'No stage screen is connected yet';
  what.classList.toggle('msg-up', !!m);
  $('#btnStageMsg').classList.toggle('on', !!m);
  const tb = $('#btnStage');
  tb.classList.toggle('hidden', !on);
  tb.classList.toggle('on', !!m);
  tb.title = m ? `On the stage now: “${m.text}”. Click to change or clear it (${MODK}Shift+M)` : `Send a message to the stage display (${MODK}Shift+M)`;
}
$('#btnStageMsg').onclick = (e) => openStagePop(e.currentTarget);
$('#btnStage').onclick = () => openStageMsg();
api.stream.onStatus(() => {
  renderStageRow();
  stagePopDraw?.();
  if ($('#stState')) settingsRefresh?.();
});

// ---------------------------------------------------------------- Settings → Stage display
function paneStage(p) {
  p.innerHTML = `
    <p class="lead">A screen for the band and the preacher: the words on the projector now and what comes next, the clock, and your messages from the booth. Open it on any phone, tablet or laptop on the same Wi-Fi as this computer. There is nothing to install and no cable, and it never changes what the projector shows.</p>
    <fieldset><legend>Stage display</legend>
      <label class="check-row"><input type="checkbox" id="stOn">Show the stage display on phones and tablets</label>
      <div id="stBox">
        <div class="remote-card">
          <div class="qr" id="stQr"></div>
          <div class="remote-info">
            <div class="k">Open on the phone or tablet</div>
            <div class="url" id="stUrl">…</div>
            <div class="row-btns"><button class="btn" id="stCopy">${icon('copy')}Copy address</button></div>
            <div class="stream-status" id="stState"><span class="led"></span><span class="t"></span></div>
          </div>
        </div>
        <div class="stage-screens" id="stScreens"></div>
        <ul class="tips">
          <li>Point the device's camera at the code, or type the address into its browser. On an iPhone or iPad, <b>Share → Add to Home Screen</b> opens it full screen, in one tap next time.</li>
          <li>Each screen has its own options behind the gear: how big the words are, whether to show what comes next, and the clock.</li>
          <li>Send a message with <b>Stage message</b> in the toolbar (${MODK}Shift+M), to every stage screen or only some. It shows big at the top until you clear it.</li>
          <li>Give each screen a name behind the gear on it (Pulpit, Band, Choir) to send a message to just that one.</li>
          <li>Keep the device plugged in, and set its Auto-Lock or screen timeout to Never for the service.</li>
          <li>There's no PIN: anyone on this Wi-Fi with the address can look, but nothing can be changed from it.</li>
        </ul>
      </div>
    </fieldset>`;
  $('#stOn', p).onchange = (e) => {
    setSetting({ stage: { ...stageCfg(), enabled: e.target.checked } });
    if (!e.target.checked) clearStageMsg();
    stageSync();
    draw();
  };
  $('#stCopy', p).onclick = () => {
    navigator.clipboard.writeText($('#stUrl', p).textContent);
    toast('Address copied');
  };
  let qrFor = '';
  const draw = async () => {
    const on = stageOn();
    $('#stOn', p).checked = on;
    $('#stBox', p).classList.toggle('dim', !on);
    const st = S.stream || {};
    const host = (st.hosts && st.hosts[0]) || 'this-computer';
    const url = `http://${host}:${st.port || streamCfg().port}/stage`;
    $('#stUrl', p).textContent = url;
    const box = $('#stState', p);
    box.className = 'stream-status' + (on && st.running ? ' on' : '') + (st.error ? ' err' : '');
    $('.t', box).textContent = st.error || (!on ? 'Off' : !st.running ? 'Starting…' : st.stages ? `${plural(st.stages, 'screen')} connected` : 'Ready — waiting for a screen');
    const screens = stageScreens();
    $('#stScreens', p).innerHTML = screens.length
      ? `<span class="k">Connected</span>${screens.map((x) => `<span class="scr${x.named ? '' : ' unnamed'}" title="${x.named ? '' : 'Not named yet: tap the gear on that screen'}">${icon('monitor')}${esc(x.label)}</span>`).join('')}`
      : '';
    if (on && st.running && qrFor !== url) {
      qrFor = url;
      $('#stQr', p).innerHTML = await api.remote.qr(url);
    } else if (!on) {
      qrFor = '';
      $('#stQr', p).innerHTML = `<div class="qr-off">${icon('monitor')}</div>`;
    }
  };
  settingsRefresh = draw;
  draw();
}
setTimeout(stageSync, 1600); // the first summary for the stage once the library has loaded
