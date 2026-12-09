// The church's Sanctum Hub in the console (see hub/): what pastors, worship leaders and presenters sent from their
// phones and computers, brought into the library with a click — lyrics into Songs, slides into Slides, flyers and
// videos into a Media folder — or saved to a folder on this computer, then taken out of the hub.
// Uses the console's helpers (S, api, $, $$, modal, toast, textToSong, importPresentation, addMedia…).

S.hub = { connected: false, page: '', email: '', items: [], err: '' };
const HUB_KIND = { lyrics: 'Song lyrics', presentation: 'Slides', flyer: 'Flyer', video: 'Video', other: 'File' };
const HUB_ICON = { lyrics: 'music', presentation: 'presentation', flyer: 'image', video: 'film', other: 'folder' };
const HUB_PRES = /\.(pptx|ppsx|potx|ppt|pps|key|odp|pdf)$/i;
const HUB_SONG = /\.(txt|pro|cho|chordpro|xml)$/i;
const HUB_ADD = { songs: 'Add to Songs', slides: 'Add to Slides', media: 'Add to Media' };
let hubDraw = null;
let hubFilter = 'new';

/** Where an item goes in Sanctum: songs, slides, media, or nowhere (it can still be saved to a folder). */
function hubTarget(x) {
  const n = x.file_name || '';
  if (x.kind === 'lyrics') return x.lyrics || HUB_SONG.test(n) ? 'songs' : null;
  if (!x.file_path) return null;
  if (MEDIA_RE.test(n)) return 'media';
  if (HUB_PRES.test(n)) return 'slides';
  return null;
}
const hubDay = (d) => new Date(String(d).slice(0, 10) + 'T12:00').toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
const hubAgo = (t) => {
  const s = (Date.now() - new Date(t).getTime()) / 1000;
  return s < 60 ? 'just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short' });
};
const hubSize = (b) => (!b ? '' : b >= 1e6 ? (b / 1e6).toFixed(b >= 1e7 ? 0 : 1) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB');

async function hubRefresh(quiet = true) {
  const st = await api.hub.status();
  Object.assign(S.hub, { connected: st.connected, page: st.page, email: st.email });
  if (!st.connected) S.hub.items = [];
  else
    try {
      S.hub.items = (await api.hub.list()) || [];
      S.hub.err = '';
    } catch (e) {
      S.hub.err = cleanErr(e);
      if (!quiet) toast(S.hub.err, true);
    }
  renderHubBtn();
  hubDraw?.();
}
function renderHubBtn() {
  const b = $('#btnHub');
  if (!b) return;
  const n = S.hub.items.filter((x) => x.status === 'new').length;
  $('#hubCount').textContent = n ? String(n) : '';
  b.classList.toggle('has', n > 0);
  b.title = !S.hub.connected ? 'The hub: pastors, worship leaders and presenters send lyrics, slides and flyers from their phones. Click to set it up.' : n ? `${plural(n, 'thing')} waiting in the hub` : 'Nothing waiting in the hub';
}
$('#btnHub').onclick = () => (S.hub.connected ? openHub() : openSettings('hub'));

// ---------------------------------------------------------------- the inbox
function openHub() {
  const body = document.createElement('div');
  body.className = 'hub-inbox';
  const { close } = modal({ title: 'Hub', body, size: 'wide', footer: [btn('Open the hub page', '', () => api.hub.open(), 'globe'), spacer(), btn('Close', 'primary', () => close())], onClose: () => (hubDraw = null) });
  const folderOpts = () => {
    const depth = (f, d = 0) => (f.parent && folderById(f.parent) && d < 8 ? depth(folderById(f.parent), d + 1) : d);
    const cur = S.settings.hubFolder ?? '+date';
    return [['', 'Media (no folder)'], ['+date', 'A folder for each Sunday'], ...folders().map((f) => [f.id, ' '.repeat(depth(f)) + f.name])]
      .map(([v, l]) => `<option value="${esc(v)}" ${cur === v ? 'selected' : ''}>${esc(l)}</option>`)
      .join('');
  };
  const draw = () => {
    const all = S.hub.items;
    const waiting = all.filter((x) => x.status === 'new').length;
    const list = all.filter((x) => hubFilter === 'all' || x.status === hubFilter);
    const today = new Date().toISOString().slice(0, 10);
    const key = (x) => (!x.service_date ? 'z' : x.service_date >= today ? 'a' + x.service_date : 'b' + (99999999 - +String(x.service_date).slice(0, 10).replace(/-/g, '')));
    const groups = new Map();
    for (const x of [...list].sort((a, b) => key(a).localeCompare(key(b)))) {
      const g = !x.service_date ? 'No date' : (String(x.service_date).slice(0, 10) < today ? 'Earlier · ' : '') + hubDay(x.service_date);
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(x);
    }
    body.innerHTML = `
      <div class="hub-top">
        <div class="seg small" id="hbFilter"><button data-f="new">Waiting${waiting ? ` (${waiting})` : ''}</button><button data-f="done">Done</button><button data-f="all">All</button></div>
        <button class="mini" id="hbRefresh" title="Look for new things">${icon('rotateCcw')}Refresh</button>
        <span class="spacer"></span>
        <label class="hub-folder">Photos and videos go to <select id="hbFolder">${folderOpts()}</select></label>
      </div>
      <label class="check-row small hub-take"><input type="checkbox" id="hbTake" ${S.settings.hubTake !== false ? 'checked' : ''}>Take things out of the hub once they’re in Sanctum or saved <span class="muted">— otherwise they stay there, marked done</span></label>
      ${S.hub.err ? `<div class="hub-err">${esc(S.hub.err)}</div>` : ''}
      <div class="hub-list">${
        list.length
          ? [...groups]
              .map(
                ([g, xs]) =>
                  `<div class="hub-group">${esc(g)}</div>` +
                  xs
                    .map((x) => {
                      const t = hubTarget(x);
                      const lines = x.lyrics ? String(x.lyrics).split('\n').filter((l) => l.trim()).slice(0, 2).join(' / ') : '';
                      return `<div class="hub-row${x.status === 'done' ? ' done' : ''}" data-id="${esc(x.id)}">
                        <span class="hub-ic">${icon(HUB_ICON[x.kind] || 'folder')}</span>
                        <div class="hub-main">
                          <b class="nm">${esc(x.file_name || x.title)}</b>
                          <span class="sub">${esc([HUB_KIND[x.kind], 'from ' + x.sender, hubAgo(x.created_at), hubSize(x.file_size), x.author ? 'by ' + x.author : '', x.ccli ? 'CCLI ' + x.ccli : ''].filter(Boolean).join(' · '))}</span>
                          ${lines ? `<span class="hub-lyr">${esc(lines)}…</span>` : ''}
                          ${x.note ? `<span class="hub-note">${esc(x.note)}</span>` : ''}
                        </div>
                        <div class="hub-acts">
                          ${t ? `<button class="btn primary" data-a="add">${HUB_ADD[t]}</button>` : ''}
                          ${x.file_path ? `<button class="btn" data-a="save" title="Save the file to a folder on this computer">${icon('download')}Save…</button>` : ''}
                          <button class="mini" data-a="del" title="Delete it from the hub">${icon('trash')}</button>
                        </div>
                      </div>`;
                    })
                    .join('')
              )
              .join('')
          : `<div class="empty"><b>${hubFilter === 'new' ? 'Nothing waiting' : 'Nothing here'}</b>What people send on the hub page shows up here.</div>`
      }</div>`;
    $$('#hbFilter button', body).forEach((b) => {
      b.classList.toggle('active', b.dataset.f === hubFilter);
      b.onclick = () => ((hubFilter = b.dataset.f), draw());
    });
    $('#hbRefresh', body).onclick = () => hubRefresh(false);
    $('#hbFolder', body).onchange = (e) => setSetting({ hubFolder: e.target.value });
    $('#hbTake', body).onchange = (e) => setSetting({ hubTake: e.target.checked });
    $$('.hub-row', body).forEach((row) => {
      const x = S.hub.items.find((i) => i.id === row.dataset.id);
      $$('[data-a]', row).forEach((b) => (b.onclick = () => hubAct(x, b.dataset.a, row)));
    });
    hydrateIcons(body);
  };
  hubDraw = draw;
  draw();
  hubRefresh(false);
  return { close };
}

/** The Media folder for an item: the one chosen, or one named for its Sunday (made when needed). */
function hubFolderFor(x) {
  const choice = S.settings.hubFolder ?? '+date';
  if (choice !== '+date') return folderById(choice) ? choice : '';
  if (!x.service_date) return '';
  const name = hubDay(x.service_date);
  let f = folders().find((y) => !y.parent && y.name === name);
  if (!f) {
    f = { id: uid(), name, parent: '' };
    folders().push(f);
  }
  return f.id;
}
/** After it's in Sanctum (or saved): out of the hub, or marked done there. */
const hubFinish = (x) => (S.settings.hubTake !== false ? api.hub.remove(x) : api.hub.done(x, true));

async function hubAct(x, a, row) {
  if (!x) return;
  if (a === 'del') {
    const ok = await confirmDialog({ title: `Delete “${x.file_name || x.title}” from the hub?`, message: 'It is deleted from the hub for everyone. Anything already brought into Sanctum stays. This cannot be undone.', ok: 'Delete', danger: true });
    if (!ok) return;
  }
  const btns = $$('button', row);
  btns.forEach((b) => (b.disabled = true));
  row.classList.add('busy');
  try {
    if (a === 'del') {
      await api.hub.remove(x);
      toast('Deleted from the hub');
    } else if (a === 'save') {
      const p = await api.hub.saveAs(x, self.__hubSaveTo);
      if (!p) return;
      await hubFinish(x);
      toast(`Saved to ${p}`, false, 5000);
    } else if (a === 'add') {
      const t = hubTarget(x);
      if (t === 'songs') {
        if (x.lyrics) {
          const s = textToSong(x.title, x.lyrics);
          S.lib.songs.push({ id: uid(), bg: '', themeId: '', ...s, title: x.title, author: x.author || s.author || '', ccli: x.ccli || '' });
          songIdx.clear();
          saveLib();
          renderSongs();
        } else {
          const n = S.lib.songs.length;
          const p = await api.hub.download(x);
          await importSongFiles([p]);
          api.hub.forget(p);
          if (S.lib.songs.length === n) throw new Error('No song words were found in that file. Save it to a folder instead.');
        }
        toast(`“${x.title}” is in Songs`);
      } else if (t === 'slides') {
        const n = S.lib.presentations.length;
        const p = await api.hub.download(x);
        await importPresentation(p);
        if (S.lib.presentations.length === n) api.hub.forget(p);
        if (S.lib.presentations.length === n) throw new Error('Sanctum couldn’t open those slides. Save the file to a folder instead.');
      } else if (t === 'media') {
        const p = await api.hub.download(x);
        const folder = hubFolderFor(x);
        addMedia(await api.media.importPaths([p]), true, folder);
        api.hub.forget(p);
        toast(`“${x.title}” is in Media${folder ? ` → ${folderById(folder)?.name}` : ''}`);
      } else return;
      await hubFinish(x);
    }
  } catch (e) {
    toast(cleanErr(e), true, 7000);
  } finally {
    btns.forEach((b) => (b.disabled = false));
    row.classList.remove('busy');
    hubRefresh(true);
  }
}

// ---------------------------------------------------------------- Settings → Hub
function paneHub(p) {
  const draw = async () => {
    const st = await api.hub.status();
    p.innerHTML = `
      <p class="lead">Pastors, worship leaders and presenters send song lyrics, slides and flyers to the church’s hub page from their phone or computer, each one properly named. Here in Sanctum they show up under <b>Hub</b> in the toolbar, ready to bring into Songs, Slides or a Media folder with one click.</p>
      <fieldset><legend>The church’s hub</legend>${
        st.connected
          ? `<div class="hub-conn"><span class="led on"></span><div class="who"><span><b>Connected</b> to <span class="url">${esc(st.page)}</span></span><span class="muted small">as ${esc(st.email)}</span></div>
              <div class="row-btns"><button class="btn" id="hOpen">${icon('globe')}Open the hub page</button><button class="btn" id="hOut">Sign out</button></div></div>
             <label class="check-row"><input type="checkbox" id="hTake" ${S.settings.hubTake !== false ? 'checked' : ''}>Take things out of the hub once they’re in Sanctum or saved <span class="muted">— otherwise they stay there, marked done</span></label>`
          : `<div class="hub-form">
              <label class="field"><span class="lbl">The hub page’s address</span><input id="hPage" placeholder="https://…/hub/" spellcheck="false" value="${esc(S.hub.page || '')}"></label>
              <label class="field"><span class="lbl">Your media-team email</span><input id="hEmail" type="email" autocomplete="username" spellcheck="false"></label>
              <label class="field"><span class="lbl">Password</span><input id="hPass" type="password" autocomplete="current-password"></label>
              <div class="row-btns"><button class="btn primary" id="hGo">Connect</button><span class="hub-err-inline" id="hErr"></span></div>
            </div>`
      }</fieldset>
      <ul class="tips">
        <li>A hub for your church takes a free Supabase account and about fifteen minutes to set up once. <button class="link" id="hGuide">The steps</button></li>
        <li>On the hub page, the media team finds the invite link to send to everyone, and can look at, download and delete what was sent.</li>
        <li>Sanctum keeps the sign-in, never the password, and leaves it out of backups.</li>
      </ul>`;
    hydrateIcons(p);
    $('#hGuide', p).onclick = () => hubSteps();
    if (st.connected) {
      $('#hOpen', p).onclick = () => api.hub.open();
      $('#hOut', p).onclick = async () => {
        await api.hub.signOut();
        await hubRefresh();
        draw();
      };
      $('#hTake', p).onchange = (e) => setSetting({ hubTake: e.target.checked });
      return;
    }
    const go = async () => {
      const b = $('#hGo', p);
      $('#hErr', p).textContent = '';
      b.disabled = true;
      b.textContent = 'Connecting…';
      try {
        await api.hub.signIn($('#hPage', p).value, $('#hEmail', p).value, $('#hPass', p).value);
        await hubRefresh();
        toast('Connected to the hub');
        draw();
      } catch (e) {
        $('#hErr', p).textContent = cleanErr(e);
        b.disabled = false;
        b.textContent = 'Connect';
      }
    };
    $('#hGo', p).onclick = go;
    $('#hPass', p).onkeydown = (e) => {
      if (e.key === 'Enter') go(); // braces: a handler that returns false would swallow every other key
    };
  };
  settingsRefresh = null;
  draw();
}

/** Setting up a hub, once, for whoever looks after Sanctum at the church (hub/README.md has the details). */
function hubSteps() {
  const steps = [
    ['Make a free Supabase project', 'At supabase.com, sign up and make a new project (any name, a strong database password, the region nearest you).'],
    ['Set up the hub in it', 'In the project’s SQL Editor, paste everything in <code>hub/setup.sql</code> (in Sanctum’s source) and press Run.'],
    ['Let people send without an account', 'Authentication → Sign In / Providers → turn on <b>Allow anonymous sign-ins</b>. People join with their name and the church’s code instead.'],
    ['Make the media team’s accounts', 'Authentication → Users → Add user → Create new user, with <b>Auto Confirm User</b> ticked. The first one to sign in makes the media team, and can add the others.'],
    ['Make the page', 'Put the project’s URL and publishable key (Project Settings → API Keys, never the secret key) in <code>hub/config.json</code> and run <code>npm run hub</code>.'],
    ['Put it on the web', 'Any web host works for the <code>dist/hub</code> folder, such as GitHub Pages or Netlify. Then paste its address here and sign in.'],
  ];
  modal({
    title: 'Setting up the church’s hub',
    body: `<ol class="hub-steps">${steps.map(([t, d]) => `<li><b>${esc(t)}</b><span>${d}</span></li>`).join('')}</ol>`,
    footer: [btn('Close', 'primary', () => closeModal())],
  });
}

// new things show up: shortly after start, every few minutes, and when Sanctum comes back to the front
setTimeout(() => hubRefresh(), 2500);
setInterval(() => S.hub.connected && hubRefresh(), 3 * 60 * 1000);
window.addEventListener('focus', () => S.hub.connected && hubRefresh());
