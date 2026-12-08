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
function sendStageMsg(text) {
  text = String(text || '').trim().slice(0, 140);
  if (!text) return;
  S.stageMsg = { id: uid(), text };
  stageSync();
  toast(`On the stage: ${text}`);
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
    const n = S.stream?.stages || 0;
    el.innerHTML = `<div class="pop-head"><div><div class="pop-title">Message to the stage</div><div class="pop-sub">Shows big at the top of the stage display until you clear it · ${n ? plural(n, 'screen') + ' connected' : 'no screen connected yet'}</div></div><button class="mini" id="spSetup">${icon('monitor')}Set up</button></div>
      ${S.stageMsg ? `<div class="stage-now"><span class="t"></span><button class="btn" id="spClear">${icon('x')}Clear</button></div>` : ''}
      <div class="stage-quick">${STAGE_QUICK.map((q) => `<button class="chip" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
      <div class="stage-own"><input id="spText" maxlength="140" placeholder="Your own message…" spellcheck="true"><button class="btn primary" id="spSend">Send</button></div>`;
    if (S.stageMsg) $('.stage-now .t', el).textContent = S.stageMsg.text;
    $$('[data-q]', el).forEach((b) => (b.onclick = () => (sendStageMsg(b.dataset.q), draw())));
    const send = () => {
      const t = $('#spText', el).value;
      if (!t.trim()) return $('#spText', el).focus();
      sendStageMsg(t);
      draw();
    };
    $('#spSend', el).onclick = send;
    $('#spText', el).onkeydown = (e) => e.key === 'Enter' && (e.preventDefault(), send());
    if ($('#spClear', el)) $('#spClear', el).onclick = () => (clearStageMsg(), draw());
    $('#spSetup', el).onclick = () => (closePop(), openSettings('stage'));
  };
  draw();
  el.style.width = '380px';
  openPop(el, { rect: anchor.getBoundingClientRect() });
  setTimeout(() => $('#spText', el)?.focus(), 30);
}

/** "Stage" under the projection preview, while the stage display is on. */
function renderStageRow() {
  const row = $('#stageRow');
  if (!row) return;
  row.classList.toggle('hidden', !stageOn());
  const n = S.stream?.stages || 0;
  const what = $('#stageWhat');
  what.textContent = S.stageMsg ? `“${S.stageMsg.text}”` : n ? plural(n, 'screen') : 'no screen yet';
  what.classList.toggle('msg-up', !!S.stageMsg);
  $('#btnStageMsg').classList.toggle('on', !!S.stageMsg);
}
$('#btnStageMsg').onclick = (e) => openStagePop(e.currentTarget);
api.stream.onStatus(() => {
  renderStageRow();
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
        <ul class="tips">
          <li>Point the device's camera at the code, or type the address into its browser. On an iPhone or iPad, <b>Share → Add to Home Screen</b> opens it full screen, in one tap next time.</li>
          <li>Each screen has its own options behind the gear: how big the words are, whether to show what comes next, and the clock.</li>
          <li>Send a message from <b>Stage → Message</b> under the projection preview. It shows big at the top of every stage screen until you clear it.</li>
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
