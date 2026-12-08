// Sanctum Hub in the browser. A plain script with no build step: config.js sets window.SANCTUM_HUB = { url, key }
// (the Supabase project's address and public key) and vendor/supabase.js is the Supabase client.
// Every value that comes from the database is put on the page as text, never as HTML.
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const show = (el, on = true) => el.classList.toggle('hidden', !on);
  /** h('li', { class: 'x', onclick }, 'text', child…): an element, with text as text. */
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el[k] = v;
      else if (k === 'text') el.textContent = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
    return el;
  }

  const C = window.SANCTUM_HUB || {};
  const MAX = 50 * 1024 * 1024; // the free Supabase plan's limit for one file
  const KIND = { lyrics: 'Lyrics', presentation: 'Slides', flyer: 'Flyer', video: 'Video', other: 'File' };
  const KIND_LONG = { lyrics: 'Song lyrics', presentation: 'Slides', flyer: 'Flyer', video: 'Video', other: 'File' };
  const ACCEPT = { presentation: '.pptx,.ppt,.pps,.ppsx,.key,.odp,.pdf', flyer: 'image/*,.pdf,.heic', video: 'video/*,.mp4,.mov,.m4v,.webm', other: '' };
  const DROP = {
    presentation: ['Choose the slides', 'PowerPoint, Keynote or PDF, up to 50 MB each'],
    flyer: ['Choose the flyer', 'A picture or a PDF, up to 50 MB each'],
    video: ['Choose the video', 'Up to 50 MB. Bigger? Put a link to it in the note.'],
    other: ['Choose the files', 'Up to 50 MB each'],
  };

  let sb = null;
  let session = null;
  let me = null; // { church, name, team, member }
  const send = { kind: '', date: '', files: [], lyricsFile: null, tried: false };
  let inbox = [];
  let filter = 'new';
  let settings = null;

  // ---------------------------------------------------------------- little helpers
  let toastT = 0;
  function toast(text, bad) {
    const t = $('#toast');
    t.textContent = text;
    t.className = 'toast on' + (bad ? ' bad' : '');
    clearTimeout(toastT);
    toastT = setTimeout(() => (t.className = 'toast' + (bad ? ' bad' : '')), bad ? 6000 : 3000);
  }
  function busy(btn, on, label) {
    if (on) {
      btn.dataset.label = btn.textContent;
      btn.textContent = label || 'One moment…';
    } else if (btn.dataset.label) btn.textContent = btn.dataset.label;
    btn.disabled = !!on;
  }
  function friendly(e) {
    const m = String((e && (e.message || e.error_description || e.error)) || e || '');
    if (/anonymous sign-ins are disabled/i.test(m)) return 'The hub isn’t ready for sign-ins yet. Whoever set it up needs to turn on “Allow anonymous sign-ins” in Supabase (Authentication → Sign In / Providers).';
    if (/invalid login credentials/i.test(m)) return 'That email and password don’t match.';
    if (/email not confirmed/i.test(m)) return 'That email isn’t confirmed yet. In Supabase, open Authentication → Users and confirm it.';
    if (/payload too large|maximum allowed size|exceeded the maximum/i.test(m)) return 'That file is too big for the hub (the limit is 50 MB). Put a link to it in the note instead.';
    if (/row-level security|violates|permission denied|not allowed/i.test(m)) return 'The hub didn’t accept that. Sign out and join again with the team code, or ask the media team.';
    if (/failed to fetch|network|load failed|stopped/i.test(m)) return 'Can’t reach the hub. Check the internet connection and try again.';
    if (/rate limit|too many/i.test(m)) return 'Too many tries. Wait a few minutes and try again.';
    return m || 'Something went wrong. Try again.';
  }
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const dayName = (s) => new Date(String(s).slice(0, 10) + 'T12:00').toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
  const shortDay = (d) => d.toLocaleDateString([], { day: 'numeric', month: 'short' });
  function ago(t) {
    const s = (Date.now() - new Date(t).getTime()) / 1000;
    if (s < 60) return 'just now';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago';
    return new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short' });
  }
  const size = (b) => (b >= 1e6 ? (b / 1e6).toFixed(b >= 1e7 ? 0 : 1) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB');
  const extOf = (n) => (/\.([a-z0-9]{1,8})$/i.exec(n || '') || [])[1]?.toLowerCase() || '';
  const copy = async (text, what) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(what + ' copied');
    } catch {
      toast('Couldn’t copy. Select it and copy it yourself.', true);
    }
  };

  // ---------------------------------------------------------------- naming every file properly
  const GENERIC =
    /^(img|image|dsc|dscn|dcim|pxl|mvimg|photo|pic|picture|screenshot|screen ?shot|scan|untitled|document|doc|presentation|untitled presentation|slides?|new|copy|copy of|final|draft|file|video|movie|vid|clip|whatsapp( image| video)?|signal|download|flyer|poster|lyrics|song|sermon|test|a)[\s_\-.()\d]*$/i;
  function nameProblem(t) {
    t = (t || '').trim();
    if (!t) return 'Give it a name';
    if (t.length < 3) return 'A few more letters, please';
    if (!/\p{L}/u.test(t)) return 'Use words, not only numbers';
    if (GENERIC.test(t)) return 'Too general: say what it is, like “Walking in Faith – sermon” or “Youth picnic flyer”';
    return '';
  }
  const tidy = (n) => n.replace(/\.[^.]+$/, '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
  const safe = (s) => s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, ' ').trim();
  const myName = () => (me && me.name) || (session && session.user.email ? session.user.email.split('@')[0] : '');
  /** "2026-12-13 Slides - Walking in Faith (Pastor John).pptx" */
  function finalName(title, ext) {
    const n = safe(`${send.date ? send.date + ' ' : ''}${KIND[send.kind] || 'File'} - ${title.trim()}${myName() ? ` (${myName()})` : ''}`).slice(0, 200);
    return n + (ext ? '.' + ext : '');
  }

  // ---------------------------------------------------------------- screens
  const SCREENS = ['sNotSet', 'sLoading', 'sJoin', 'sTeamIn', 'sHome'];
  const screen = (id) => SCREENS.forEach((s) => show($('#' + s), s === id));
  function setChurch(n) {
    $('#church').textContent = n || 'Media team';
    document.title = n ? `Send to the media team · ${n}` : 'Send to the media team';
  }

  if (!C.url || !C.key || !window.supabase) return screen('sNotSet');
  sb = window.supabase.createClient(C.url, C.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'sanctum-hub' } });

  async function start() {
    screen('sLoading');
    show($('#who'), false);
    const code = new URLSearchParams(location.hash.slice(1)).get('code');
    if (code) $('#jCode').value = code;
    const { data } = await sb.auth.getSession();
    session = data.session;
    if (session && (await loadMe())) return home();
    sb.rpc('hub_church').then(({ data: n }) => n && setChurch(n));
    screen('sJoin');
  }
  async function loadMe() {
    const { data, error } = await sb.rpc('hub_me');
    if (error || !data) return false;
    me = data;
    setChurch(me.church);
    return !!(me.member || me.team);
  }

  // ---- joining: a name and the team code, once per device
  $('#fJoin').onsubmit = async (e) => {
    e.preventDefault();
    const name = $('#jName').value.trim();
    const code = $('#jCode').value.trim();
    const err = $('#jErr');
    err.textContent = '';
    if (name.length < 2) return (err.textContent = 'Type your name, as the media team knows you.'), $('#jName').focus();
    if (!code) return (err.textContent = 'Type the team code.'), $('#jCode').focus();
    busy($('#jGo'), true);
    try {
      if (!session) {
        const { data, error } = await sb.auth.signInAnonymously();
        if (error) throw error;
        session = data.session;
      }
      const { data, error } = await sb.rpc('hub_join', { code, your_name: name });
      if (error) throw error;
      if (data && data.error) return (err.textContent = data.error);
      await loadMe();
      history.replaceState(null, '', location.pathname + location.search); // the code leaves the address bar
      home();
    } catch (x) {
      err.textContent = friendly(x);
    } finally {
      busy($('#jGo'), false);
    }
  };
  $('#toTeam').onclick = () => (screen('sTeamIn'), $('#tEmail').focus());
  $('#toJoin').onclick = () => screen('sJoin');

  // ---- the media team: email and password
  $('#fTeam').onsubmit = async (e) => {
    e.preventDefault();
    const err = $('#tErr');
    err.textContent = '';
    const email = $('#tEmail').value.trim();
    const password = $('#tPass').value;
    if (!email || !password) return (err.textContent = 'Type the email and the password.');
    busy($('#tGo'), true, 'Signing in…');
    try {
      if (session) await sb.auth.signOut();
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
      session = data.session;
      await sb.rpc('hub_claim'); // the very first one becomes the team
      await loadMe();
      if (!me.team) {
        await sb.auth.signOut();
        session = null;
        return (err.textContent = 'That account isn’t on the media team. Ask someone on the team to add your email (Team tab).');
      }
      $('#tPass').value = '';
      home();
    } catch (x) {
      err.textContent = friendly(x);
    } finally {
      busy($('#tGo'), false);
    }
  };

  // ---------------------------------------------------------------- signed in
  function home() {
    screen('sHome');
    show($('#who'), true);
    $('#whoName').textContent = me.name || (session.user.email || '');
    show($('#mName'), !!me.name);
    show($('#tabs'), !!me.team);
    show($('#mine'), !me.team);
    tab(me.team ? 'inbox' : 'send');
    resetSend();
    if (me.team) {
      loadInbox();
      loadTeam();
    } else loadMine();
  }
  function tab(t) {
    $$('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
    show($('#tabSend'), t === 'send');
    show($('#tabInbox'), t === 'inbox');
    show($('#tabTeam'), t === 'team');
    if (t === 'inbox') loadInbox();
  }
  $('#tabs').onclick = (e) => {
    const b = e.target.closest('button');
    if (b) tab(b.dataset.tab);
  };

  // ---- the account menu
  $('#bMenu').onclick = (e) => {
    e.stopPropagation();
    const m = $('#menu');
    const r = e.currentTarget.getBoundingClientRect();
    m.style.top = r.bottom + 6 + 'px';
    m.style.right = Math.max(10, innerWidth - r.right) + 'px';
    show(m, m.classList.contains('hidden'));
  };
  document.addEventListener('click', (e) => !e.target.closest('#menu') && show($('#menu'), false));
  $('#mName').onclick = async () => {
    show($('#menu'), false);
    const n = prompt('Your name, as the media team knows you', me.name || '');
    if (n == null || !n.trim()) return;
    const { data, error } = await sb.rpc('hub_join', { code: '', your_name: n.trim() });
    if (error || data?.error) return toast(friendly(error || data.error), true);
    await loadMe();
    $('#whoName').textContent = me.name;
    toast('Name changed');
  };
  $('#mOut').onclick = async () => {
    show($('#menu'), false);
    if (!me.team && !confirm('Sign out on this device? To send things again you’ll need the team code.')) return;
    await sb.auth.signOut();
    session = null;
    me = null;
    start();
  };

  // ---------------------------------------------------------------- sending
  function resetSend() {
    send.kind = '';
    send.date = '';
    send.files = [];
    send.lyricsFile = null;
    send.tried = false;
    $('#fSend').reset();
    $$('#kinds button').forEach((b) => (b.classList.remove('on'), b.setAttribute('aria-checked', 'false')));
    ['stepWhen', 'stepLyrics', 'stepFiles', 'stepNote'].forEach((s) => show($('#' + s), false));
    show($('#fSend'), true);
    show($('#sent'), false);
    $('#sendHi').textContent = me && me.name ? `Hi ${me.name}, what are you sending?` : 'What are you sending?';
    $('#sErr').textContent = '';
    drawDates();
    renderFiles();
    drawLyricsFile();
  }
  $('#kinds').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    send.kind = b.dataset.kind;
    $$('#kinds button').forEach((x) => (x.classList.toggle('on', x === b), x.setAttribute('aria-checked', String(x === b))));
    show($('#stepWhen'));
    show($('#stepLyrics'), send.kind === 'lyrics');
    show($('#stepFiles'), send.kind !== 'lyrics');
    show($('#stepNote'));
    if (send.kind !== 'lyrics') {
      $('#fileIn').accept = ACCEPT[send.kind];
      $('#dropTitle').textContent = DROP[send.kind][0];
      $('#dropSub').textContent = DROP[send.kind][1] + ' · or drop them here';
      $('#filesTitle').textContent = send.kind === 'flyer' ? 'The flyer' : send.kind === 'video' ? 'The video' : send.kind === 'presentation' ? 'The slides' : 'The files';
    }
    renderFiles();
    validate();
  };

  // ---- which service: this Sunday, next Sunday, or another day
  function drawDates() {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    const s1 = new Date(d);
    s1.setDate(d.getDate() + ((7 - d.getDay()) % 7));
    const s2 = new Date(s1);
    s2.setDate(s1.getDate() + 7);
    if (!send.date) send.date = iso(s1);
    const box = $('#dates');
    box.textContent = '';
    const chip = (label, sub, value) => h('button', { type: 'button', class: send.date === value && !$('#dPick').dataset.other ? 'on' : '', onclick: () => ((send.date = value), delete $('#dPick').dataset.other, show($('#dPick'), false), drawDates(), refreshNames()) }, label, h('span', { text: sub }));
    box.append(chip(s1.getTime() === d.getTime() ? 'Today' : 'This Sunday', shortDay(s1), iso(s1)), chip('Next Sunday', shortDay(s2), iso(s2)));
    const other = h('button', { type: 'button', class: $('#dPick').dataset.other ? 'on' : '' }, 'Another day');
    other.onclick = () => {
      $('#dPick').dataset.other = '1';
      show($('#dPick'), true);
      $('#dPick').value = send.date;
      drawDates();
      $('#dPick').focus();
    };
    box.append(other);
  }
  $('#dPick').onchange = (e) => {
    send.date = e.target.value || send.date;
    refreshNames();
  };

  // ---- lyrics: typed or pasted, or a file
  $('#lFileBtn').onclick = () => $('#lFile').click();
  $('#lFile').onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (f.size > MAX) return toast('That file is too big (the limit is 50 MB)', true);
    send.lyricsFile = f;
    drawLyricsFile();
    validate();
  };
  function drawLyricsFile() {
    const f = send.lyricsFile;
    show($('#lHint'), !f);
    show($('#lAttached'), !!f);
    const p = $('#lAttached');
    p.textContent = '';
    if (f) p.append('Attached: ', h('b', { text: f.name }), ` (${size(f.size)}) · `, h('button', { type: 'button', class: 'link', onclick: () => ((send.lyricsFile = null), drawLyricsFile(), validate()) }, 'Remove'));
  }
  ['lTitle', 'lWords'].forEach((id) => ($('#' + id).oninput = validate));

  // ---- files, each named properly
  function addFiles(list) {
    for (const file of list) {
      if (send.files.some((f) => f.file.name === file.name && f.file.size === file.size)) continue;
      const guess = tidy(file.name);
      send.files.push({ id: crypto.randomUUID(), file, title: '', guess: nameProblem(guess) ? '' : guess, done: false, pct: 0 });
    }
    renderFiles();
    validate();
    const first = $('#files input:not([disabled])');
    if (first && !first.value) first.focus();
  }
  $('#fileIn').onchange = (e) => {
    addFiles([...e.target.files]);
    e.target.value = '';
  };
  const drop = $('#drop');
  drop.ondragover = (e) => (e.preventDefault(), drop.classList.add('over'));
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = (e) => {
    e.preventDefault();
    drop.classList.remove('over');
    addFiles([...e.dataTransfer.files]);
  };
  function renderFiles() {
    const ul = $('#files');
    ul.textContent = '';
    for (const f of send.files) {
      const ext = extOf(f.file.name);
      const input = h('input', { value: f.title, maxlength: 100, placeholder: f.guess ? `e.g. ${f.guess}` : 'e.g. Walking in Faith – sermon slides', disabled: f.done, 'aria-label': 'Name for ' + f.file.name });
      const final = h('div', { class: 'final' });
      const problem = h('div', { class: 'problem' });
      const bar = h('div', { class: 'bar' + (f.pct ? '' : ' hidden') }, h('i', { style: `width:${Math.round(f.pct * 100)}%` }));
      const sync = () => {
        final.textContent = '';
        final.append('Saved as ', h('b', { text: finalName(f.title || '…', ext) }));
        const big = f.file.size > MAX ? `Too big (${size(f.file.size)}). The limit is 50 MB: put a link to it in the note instead.` : '';
        problem.textContent = big || (send.tried || f.touched ? nameProblem(f.title) : '');
        input.classList.toggle('bad', !!problem.textContent && !big);
      };
      input.oninput = () => {
        f.title = input.value;
        sync();
        validate();
      };
      input.onblur = () => ((f.touched = !!f.title), sync());
      const use = f.guess && !f.done ? h('div', { class: 'use' }, h('button', { type: 'button', class: 'link', onclick: () => ((f.title = f.guess), (input.value = f.guess), sync(), validate()) }, `Use “${f.guess}”`)) : null;
      sync();
      f.bar = bar;
      ul.append(
        h(
          'li',
          {},
          h('div', { class: 'f-top' }, h('span', { class: 'nm', text: f.file.name }), h('span', { text: f.done ? 'Sent ✓' : size(f.file.size) }), f.done ? null : h('button', { type: 'button', class: 'x', title: 'Remove', 'aria-label': 'Remove ' + f.file.name, onclick: () => ((send.files = send.files.filter((x) => x !== f)), renderFiles(), validate()) }, '×')),
          h('label', {}, h('span', { text: 'Name this file' }), input),
          use,
          final,
          problem,
          bar
        )
      );
    }
  }
  const refreshNames = () => send.kind && send.kind !== 'lyrics' && renderFiles();

  /** What still stops sending (or '' when ready). */
  function missing() {
    if (!send.kind) return 'Choose what you’re sending.';
    if (!send.date) return 'Choose the service it’s for.';
    if (send.kind === 'lyrics') {
      const t = $('#lTitle').value.trim();
      if (t.length < 2) return 'Type the song’s title.';
      if (!$('#lWords').value.trim() && !send.lyricsFile) return 'Paste the words, or attach a file with them.';
      return '';
    }
    const todo = send.files.filter((f) => !f.done);
    if (!todo.length) return send.files.length ? '' : 'Choose a file to send.';
    if (todo.some((f) => f.file.size > MAX)) return 'One of the files is too big. Remove it, and put a link to it in the note instead.';
    if (todo.some((f) => nameProblem(f.title))) return 'Give each file a name that says what it is.';
    return '';
  }
  function validate() {
    $('#sGo').disabled = false;
    if (send.tried) $('#sErr').textContent = missing();
    const n = send.kind && send.kind !== 'lyrics' ? send.files.filter((f) => !f.done).length : 0;
    $('#sGo').textContent = n > 1 ? `Send ${n} files` : 'Send';
  }

  async function token() {
    const { data } = await sb.auth.getSession();
    return data.session && data.session.access_token;
  }
  /** Upload with a progress bar (the Supabase client doesn't report progress). */
  async function upload(path, file, onPct) {
    const tk = await token();
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open('POST', `${C.url}/storage/v1/object/hub/${path.split('/').map(encodeURIComponent).join('/')}`);
      x.setRequestHeader('Authorization', 'Bearer ' + tk);
      x.setRequestHeader('apikey', C.key);
      x.setRequestHeader('x-upsert', 'false');
      x.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
      x.upload.onprogress = (e) => e.lengthComputable && onPct(e.loaded / e.total);
      x.onload = () => {
        if (x.status < 300) return resolve();
        let m = 'Upload failed (' + x.status + ')';
        try {
          const j = JSON.parse(x.responseText);
          m = j.message || j.error || m;
        } catch {}
        reject(new Error(x.status === 413 ? 'Payload too large' : m));
      };
      x.onerror = () => reject(new Error('The upload stopped'));
      x.send(file);
    });
  }
  async function sendOne(row, file, title, onPct) {
    if (file) {
      const ext = extOf(file.name) || 'bin';
      row.id = crypto.randomUUID();
      row.file_path = `${session.user.id}/${row.id}.${ext}`;
      row.file_name = finalName(title, ext);
      row.file_size = file.size;
      row.file_type = (file.type || '').slice(0, 120) || null;
      await upload(row.file_path, file, onPct || (() => {}));
    }
    const { error } = await sb.from('hub_items').insert({ ...row, sender: myName() || 'Someone' });
    if (error) {
      if (row.file_path) await sb.storage.from('hub').remove([row.file_path]);
      throw error;
    }
  }
  $('#fSend').onsubmit = async (e) => {
    e.preventDefault();
    send.tried = true;
    renderFiles();
    const why = missing();
    $('#sErr').textContent = why;
    if (why) return;
    const go = $('#sGo');
    busy(go, true, 'Sending…');
    const base = { kind: send.kind, service_date: send.date || null, note: $('#note').value.trim() || null };
    let count = 0;
    try {
      if (send.kind === 'lyrics') {
        const title = $('#lTitle').value.trim();
        const words = $('#lWords').value.replace(/\r\n?/g, '\n').trim();
        await sendOne({ ...base, title, author: $('#lAuthor').value.trim() || null, ccli: $('#lCcli').value.trim() || null, lyrics: words || null }, send.lyricsFile, title);
        count = 1;
      } else {
        for (const f of send.files.filter((x) => !x.done)) {
          f.bar.classList.remove('hidden');
          await sendOne({ ...base, title: f.title.trim() }, f.file, f.title, (p) => ((f.pct = p), (f.bar.firstChild.style.width = Math.round(p * 100) + '%')));
          f.done = true;
          count++;
        }
      }
      show($('#fSend'), false);
      show($('#sent'), true);
      $('#sentText').textContent = `${count > 1 ? count + ' files are' : send.kind === 'lyrics' ? 'The song is' : 'It’s'} with the media team, for ${dayName(send.date)}.`;
      scrollTo({ top: 0, behavior: 'smooth' });
      me.team ? loadInbox() : loadMine();
    } catch (x) {
      renderFiles();
      $('#sErr').textContent = (count ? `${count} sent, but the rest didn’t go: ` : '') + friendly(x);
    } finally {
      busy(go, false);
      validate();
    }
  };
  $('#sendMore').onclick = () => resetSend();

  // ---- what I sent
  async function loadMine() {
    const { data, error } = await sb.from('hub_items').select('id,title,kind,service_date,file_name,file_path,status,created_at').eq('user_id', session.user.id).order('created_at', { ascending: false }).limit(50);
    const ul = $('#mineList');
    ul.textContent = '';
    if (error) return ul.append(h('li', { class: 'empty', text: friendly(error) }));
    if (!data.length) return ul.append(h('li', { class: 'empty', text: 'Nothing yet.' }));
    for (const it of data) {
      ul.append(
        h(
          'li',
          {},
          h('i', { class: 'k-' + it.kind }),
          h(
            'div',
            { class: 'body' },
            h('div', { class: 't', text: it.file_name || it.title }),
            h('div', { class: 'm', text: `${KIND_LONG[it.kind]}${it.service_date ? ' · for ' + dayName(it.service_date) : ''} · sent ${ago(it.created_at)}` }),
            h(
              'div',
              { class: 'acts' },
              h('span', { class: 'badge ' + it.status, text: it.status === 'done' ? 'Received' : 'Waiting for the media team' }),
              it.status === 'new' ? h('button', { onclick: () => takeBack(it) }, 'Take it back') : null
            )
          )
        )
      );
    }
  }
  async function takeBack(it) {
    if (!confirm(`Take back “${it.file_name || it.title}”? The media team won’t get it.`)) return;
    if (it.file_path) await sb.storage.from('hub').remove([it.file_path]);
    const { error } = await sb.from('hub_items').delete().eq('id', it.id);
    if (error) return toast(friendly(error), true);
    toast('Taken back');
    loadMine();
  }

  // ---------------------------------------------------------------- the media team's inbox
  async function loadInbox() {
    if (!me || !me.team) return;
    const { data, error } = await sb.from('hub_items').select('*').order('created_at', { ascending: false }).limit(500);
    if (error) return toast(friendly(error), true);
    inbox = data;
    drawInbox();
  }
  $('#filter').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    filter = b.dataset.f;
    drawInbox();
  };
  async function drawInbox() {
    $$('#filter button').forEach((b) => b.classList.toggle('on', b.dataset.f === filter));
    const waiting = inbox.filter((x) => x.status === 'new').length;
    $('#inboxCount').textContent = waiting || '';
    const list = inbox.filter((x) => filter === 'all' || x.status === filter);
    const box = $('#inbox');
    box.textContent = '';
    if (!list.length) return box.append(h('p', { class: 'empty', text: filter === 'new' ? 'Nothing waiting. New things show up here.' : 'Nothing here.' }));
    // the coming services first (soonest at the top), then earlier ones, then those without a date
    const today = iso(new Date());
    const groups = new Map();
    const key = (x) => (!x.service_date ? 'z' : x.service_date >= today ? 'a' + x.service_date : 'b' + (99999999 - +x.service_date.replace(/-/g, '')));
    for (const x of [...list].sort((a, b) => key(a).localeCompare(key(b)))) {
      const g = !x.service_date ? 'No date' : (x.service_date < today ? 'Earlier · ' : '') + dayName(x.service_date);
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(x);
    }
    // pictures get a small preview
    const pics = list.filter((x) => x.file_path && /^image\//.test(x.file_type || ''));
    const urls = {};
    if (pics.length) {
      const { data } = await sb.storage.from('hub').createSignedUrls(pics.map((x) => x.file_path), 600);
      (data || []).forEach((d) => d.signedUrl && /^https?:\/\//.test(d.signedUrl) && (urls[d.path] = d.signedUrl));
    }
    for (const [g, xs] of groups) {
      box.append(h('div', { class: 'group', text: g }));
      const ul = h('ul', { class: 'items' });
      xs.forEach((x) => ul.append(inboxRow(x, urls[x.file_path])));
      box.append(ul);
    }
  }
  function inboxRow(x, thumb) {
    const lyr = x.lyrics ? h('div', { class: 'lyr', text: x.lyrics }) : null;
    return h(
      'li',
      {},
      h('i', { class: 'k-' + x.kind }),
      h(
        'div',
        { class: 'body' },
        h('div', { class: 't', text: x.file_name || x.title }),
        h('div', { class: 'm', text: [KIND_LONG[x.kind], 'from ' + x.sender, ago(x.created_at), x.file_size ? size(x.file_size) : '', x.author ? 'by ' + x.author : '', x.ccli ? 'CCLI ' + x.ccli : ''].filter(Boolean).join(' · ') }),
        x.note ? h('div', { class: 'note', text: x.note }) : null,
        thumb ? h('img', { class: 'thumb', src: thumb, alt: '', loading: 'lazy' }) : null,
        lyr,
        h(
          'div',
          { class: 'acts' },
          h('span', { class: 'badge ' + x.status, text: x.status === 'done' ? 'Done' : 'Waiting' }),
          x.file_path ? h('button', { onclick: () => download(x) }, 'Download') : null,
          lyr ? h('button', { onclick: (e) => (lyr.classList.toggle('open'), (e.target.textContent = lyr.classList.contains('open') ? 'Less' : 'All the words')) }, 'All the words') : null,
          lyr ? h('button', { onclick: () => copy(x.lyrics, 'Words') }, 'Copy the words') : null,
          h('button', { onclick: () => setDone(x, x.status !== 'done') }, x.status === 'done' ? 'Not done' : 'Mark done'),
          h('button', { class: 'danger', onclick: () => remove(x) }, 'Delete')
        )
      )
    );
  }
  async function download(x) {
    const { data, error } = await sb.storage.from('hub').createSignedUrl(x.file_path, 300, { download: x.file_name || true });
    if (error || !data || !/^https?:\/\//.test(data.signedUrl)) return toast(friendly(error), true);
    const a = h('a', { href: data.signedUrl, download: x.file_name || '' });
    document.body.append(a);
    a.click();
    a.remove();
  }
  async function setDone(x, done) {
    const { error } = await sb.from('hub_items').update({ status: done ? 'done' : 'new', done_at: done ? new Date().toISOString() : null, done_by: done ? session.user.email || null : null }).eq('id', x.id);
    if (error) return toast(friendly(error), true);
    loadInbox();
  }
  async function remove(x) {
    if (!confirm(`Delete “${x.file_name || x.title}” from the hub? This can’t be undone.`)) return;
    if (x.file_path) {
      const { error } = await sb.storage.from('hub').remove([x.file_path]);
      if (error) return toast(friendly(error), true);
    }
    const { error } = await sb.from('hub_items').delete().eq('id', x.id);
    if (error) return toast(friendly(error), true);
    toast('Deleted');
    loadInbox();
  }

  // ---------------------------------------------------------------- the media team: code, people, team
  const hubUrl = () => location.origin + location.pathname;
  async function loadTeam() {
    const [s, people, team] = await Promise.all([
      sb.from('hub_settings').select('church,team_code').eq('id', 1).single(),
      sb.from('hub_people').select('user_id,name,joined_at').order('name'),
      sb.from('hub_team').select('email,added_at').order('email'),
    ]);
    if (s.error) return toast(friendly(s.error), true);
    settings = s.data;
    $('#code').textContent = settings.team_code;
    $('#churchName').value = settings.church;
    const link = hubUrl() + '#code=' + encodeURIComponent(settings.team_code);
    $('#invite').value = `Please send your song lyrics, sermon slides and flyers for the service to the media team here:\n${link}\n\nThe first time, type your name (the team code ${settings.team_code} is already filled in). After that it remembers you.`;
    $('#hubUrl').textContent = hubUrl();
    const pl = $('#people');
    pl.textContent = '';
    if (!people.data?.length) pl.append(h('li', { class: 'empty', text: 'Nobody yet. Send them the message above.' }));
    for (const p of people.data || [])
      pl.append(h('li', {}, h('span', {}, p.name, ' ', h('small', { text: '· joined ' + ago(p.joined_at) })), h('button', { class: 'ghost danger', onclick: () => removePerson(p) }, 'Remove')));
    const tl = $('#team');
    tl.textContent = '';
    const mine = (session.user.email || '').toLowerCase();
    for (const t of team.data || []) tl.append(h('li', {}, h('span', { text: t.email + (t.email === mine ? ' (you)' : '') }), t.email === mine ? null : h('button', { class: 'ghost danger', onclick: () => removeTeam(t.email) }, 'Remove')));
  }
  $('#copyInvite').onclick = () => copy($('#invite').value, 'Message');
  $('#copyUrl').onclick = () => copy(hubUrl(), 'Address');
  $('#newCode').onclick = async () => {
    if (!confirm('Make a new team code? People who already joined stay in; new people need the new code or link.')) return;
    const { error } = await sb.rpc('hub_new_team_code');
    if (error) return toast(friendly(error), true);
    toast('New code made');
    loadTeam();
  };
  $('#fChurch').onsubmit = async (e) => {
    e.preventDefault();
    const n = $('#churchName').value.trim();
    if (!n) return;
    const { error } = await sb.from('hub_settings').update({ church: n }).eq('id', 1);
    if (error) return toast(friendly(error), true);
    setChurch(n);
    toast('Saved');
  };
  async function removePerson(p) {
    if (!confirm(`Remove ${p.name}? They won’t be able to send anything until they join again with the team code.`)) return;
    const { error } = await sb.from('hub_people').delete().eq('user_id', p.user_id);
    if (error) return toast(friendly(error), true);
    loadTeam();
  }
  $('#fTeamAdd').onsubmit = async (e) => {
    e.preventDefault();
    const email = $('#teamEmail').value.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast('Type an email address', true);
    const { error } = await sb.from('hub_team').insert({ email });
    if (error) return toast(/duplicate/i.test(error.message) ? 'That email is already on the team' : friendly(error), true);
    $('#teamEmail').value = '';
    toast('Added. They sign in with that email and their password.');
    loadTeam();
  };
  async function removeTeam(email) {
    if (!confirm(`Take ${email} off the media team?`)) return;
    const { error } = await sb.from('hub_team').delete().eq('email', email);
    if (error) return toast(friendly(error), true);
    loadTeam();
  }

  // new things show up while the page is open
  setInterval(() => document.visibilityState === 'visible' && me && me.team && !$('#tabInbox').classList.contains('hidden') && loadInbox(), 60000);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && me && (me.team ? loadInbox() : loadMine()));

  start();
})();
