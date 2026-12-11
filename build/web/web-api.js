// Sanctum in a web browser: a stand-in for the desktop app's main process (the `api` that src/main/preload.js
// gives the console and the projector page). The console and projector are the desktop app's own pages; only
// what needs the computer is done here: the library is kept in this browser, the projector opens inside the
// page (or in a second tab at #projector), two Bibles come with the page, and what a browser cannot do (the
// stream server, the phone remote, voice, PowerPoint, the internet) says it needs the desktop app.
// Loaded first by both pages; window.SANCTUM_WEB (version, defaults) comes from web-defaults.js.
(function () {
  const WEB = window.SANCTUM_WEB;
  const ROLE = window.SANCTUM_ROLE || 'console'; // 'console' | 'output'
  const EMBEDDED = window.name === 'sanctum-projector'; // the projector inside the console page
  const ua = navigator.userAgentData?.platform || navigator.platform || navigator.userAgent;
  const platform = /mac|iphone|ipad/i.test(ua) ? 'darwin' : /win/i.test(ua) ? 'win32' : 'linux';
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const listeners = {};
  const on = (ch) => (cb) => {
    (listeners[ch] ||= []).push(cb);
    return () => (listeners[ch] = listeners[ch].filter((f) => f !== cb));
  };
  const emit = (ch, data) => (listeners[ch] || []).forEach((cb) => cb(data));
  const toast = (msg, err) => (window.toast ? window.toast(msg, err) : console.warn(msg));
  const desktopOnly = (what) => `${what} needs the Sanctum app on a computer. This browser preview can't do it.`;
  const declined = (what) => {
    toast(desktopOnly(what), true);
    return null;
  };

  // ---------------------------------------------------------------- the console and the projector talk
  // Inside the page: the projector frame and the console post messages to each other. In a second tab
  // (#projector): a BroadcastChannel between the two tabs of this browser.
  let bc = null;
  try {
    bc = new BroadcastChannel('sanctum-web');
  } catch {}
  let frame = null; // the projector frame inside the console
  function post(msg) {
    if (ROLE === 'console') {
      frame?.contentWindow?.postMessage(msg, '*');
      bc?.postMessage(msg);
    } else if (EMBEDDED) window.parent.postMessage(msg, '*');
    else bc?.postMessage(msg);
  }
  function receive(fn) {
    // the console hears both; a projector hears only the way it was opened, so nothing arrives twice
    // (and only from the other half of Sanctum: the projector frame in this page, or the page around the projector)
    const mine = (e) => (ROLE === 'console' ? !!frame && e.source === frame.contentWindow : e.source === window.parent);
    if (ROLE === 'console' || EMBEDDED) window.addEventListener('message', (e) => e.data && e.data.sanctum && mine(e) && fn(e.data));
    if (bc && (ROLE === 'console' || !EMBEDDED)) bc.onmessage = (e) => e.data && e.data.sanctum && fn(e.data);
  }

  // ---------------------------------------------------------------- photos and videos: kept in IndexedDB
  const files = new Map(); // 'media/<id>.jpg' -> blob: or data: URL, for this page
  const raw = new Map(); // the same files themselves (console): the projector makes its own links from them
  window.SANCTUM_MEDIA_URL = (file) => files.get(file) || '';
  let db = null;
  const dbReady = new Promise((resolve) => {
    if (ROLE !== 'console') return resolve(null);
    try {
      const req = indexedDB.open('sanctum-web', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('files');
      req.onsuccess = () => resolve((db = req.result));
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  const store = (mode) => db.transaction('files', mode).objectStore('files');
  const idb = (req) => new Promise((res, rej) => ((req.onsuccess = () => res(req.result)), (req.onerror = () => rej(req.error))));
  async function loadFiles() {
    if (!(await dbReady)) return;
    try {
      const keys = await idb(store('readonly').getAllKeys());
      for (const k of keys) {
        const v = await idb(store('readonly').get(k));
        raw.set(k, v);
        files.set(k, typeof v === 'string' ? v : URL.createObjectURL(v));
      }
    } catch {}
  }
  async function keepFile(key, blobOrData) {
    raw.set(key, blobOrData);
    files.set(key, typeof blobOrData === 'string' ? blobOrData : URL.createObjectURL(blobOrData));
    try {
      if (await dbReady) await idb(store('readwrite').put(blobOrData, key));
    } catch {
      toast('This browser could not keep that file; it stays until the page is closed.', true);
    }
    sendMedia();
  }
  async function dropFile(key) {
    if (/^blob:/.test(files.get(key) || '')) URL.revokeObjectURL(files.get(key));
    files.delete(key);
    raw.delete(key);
    try {
      if (await dbReady) await idb(store('readwrite').delete(key));
    } catch {}
    return true;
  }
  // The files go across, not the console's blob: links, which a projector in another tab or a sandboxed frame can't open.
  const sendMedia = () => post({ sanctum: 'media', files: [...raw] });

  const VIDEO = /\.(mp4|mov|m4v|webm|mkv)$/i;
  const uid = () => Math.random().toString(16).slice(2, 14);
  async function importFile(f) {
    const ext = (/\.[^.]+$/.exec(f.name) || [''])[0].toLowerCase();
    const id = uid();
    const file = 'media/' + id + ext;
    await keepFile(file, f);
    return { id, name: f.name.replace(/\.[^.]+$/, ''), type: VIDEO.test(ext) || /^video\//.test(f.type) ? 'video' : 'image', file };
  }
  /** A file picker, opened from the click that asked for it. Resolves with the chosen files ([] if cancelled). */
  function pick(accept, multiple = true) {
    return new Promise((resolve) => {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = accept;
      inp.multiple = multiple;
      inp.style.display = 'none';
      document.body.appendChild(inp);
      const done = (list) => (inp.remove(), resolve(list));
      inp.onchange = () => done([...inp.files]);
      inp.oncancel = () => done([]);
      inp.click();
    });
  }
  const dropped = new Map(); // a file dragged in from the computer, by the "path" pathForFile gave it
  let dropSeq = 0;
  const readText = (f) =>
    f.arrayBuffer().then((buf) => {
      const b = new Uint8Array(buf);
      if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b.slice(2));
      if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b.slice(2));
      return new TextDecoder('utf-8').decode(b).replace(/^﻿/, '');
    });
  const songFile = async (f) => ({ name: f.name.replace(/\.[^.]+$/, ''), ext: ((/\.[^.]+$/.exec(f.name) || [''])[0] || '').toLowerCase(), text: await readText(f) });

  // ---------------------------------------------------------------- the library and settings: this browser
  const ls = {
    get(k, fallback) {
      try {
        const v = localStorage.getItem(k);
        return v ? JSON.parse(v) : fallback;
      } catch {
        return fallback;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, JSON.stringify(v));
      } catch {
        if (!ls.warned) toast('This browser has no room to keep more. Changes stay until the page is closed.', true);
        ls.warned = true;
      }
    },
  };
  const mergeSettings = (s) => ({ ...WEB.settings, ...s, stream: { ...WEB.settings.stream, ...(s.stream || {}) } });
  let settings = mergeSettings(ls.get('sanctum.settings', {}));
  let library = ls.get('sanctum.library', null) || clone(WEB.library);
  let liveState = null;
  let strap = null;

  function sendOutput() {
    if (ROLE !== 'console' || !liveState) return;
    const cfg = { ...(window.StreamLayout?.DEFAULTS || {}), ...(settings.stream || {}) };
    post({ sanctum: 'live', data: { state: liveState, settings, strap: cfg.strapOn !== 'stream' ? strap : null } });
  }

  // ---------------------------------------------------------------- Bibles that come with the page
  const BIBLES = WEB.bibles; // [{ abbr, name, language, direction, license }]
  let bibleList = ls.get('sanctum.bibles', BIBLES.filter((b) => b.preinstalled).map((b) => b.abbr));
  const bibleCache = new Map();
  async function bibleGet(abbr) {
    if (!bibleCache.has(abbr))
      bibleCache.set(
        abbr,
        fetch(`bibles/${abbr}.json`).then((r) => {
          if (!r.ok) throw new Error('Could not load that Bible');
          return r.json();
        })
      );
    return bibleCache.get(abbr);
  }

  // ---------------------------------------------------------------- the projector inside the page
  let panel = null;
  function openProjector() {
    if (panel) return true;
    panel = document.createElement('div');
    panel.id = 'webProjector';
    panel.innerHTML = `<div class="wp-head"><b>Projector</b><span>What the congregation sees</span><button class="wp-btn" data-full title="Fill the screen with the projector picture (Esc comes back)">Full screen</button><button class="wp-btn" data-close title="Turn the projector off">✕</button></div><div class="wp-body"><iframe name="sanctum-projector" src="output.html" title="Projector" allow="autoplay; fullscreen"></iframe><button class="wp-btn wp-exit" data-exit title="Back to the console (Esc)">Exit full screen</button></div>`;
    document.body.appendChild(panel);
    frame = panel.querySelector('iframe');
    frame.onload = () => (sendMedia(), sendOutput());
    panel.querySelector('[data-close]').onclick = () => closeProjector();
    // Full screen; where the page isn't allowed to (some embedded pages), the picture fills the browser window instead
    panel.querySelector('[data-full]').onclick = () => {
      const body = panel.querySelector('.wp-body');
      const t = setTimeout(() => !document.fullscreenElement && fillWindow(true), 700);
      Promise.resolve()
        .then(() => body.requestFullscreen())
        .catch(() => (clearTimeout(t), fillWindow(true)));
    };
    panel.querySelector('[data-exit]').onclick = () => fillWindow(false);
    // drag the panel by its title bar
    const head = panel.querySelector('.wp-head');
    head.onpointerdown = (e) => {
      if (e.target.closest('button')) return;
      const r = panel.getBoundingClientRect();
      const dx = e.clientX - r.left;
      const dy = e.clientY - r.top;
      head.setPointerCapture(e.pointerId);
      head.onpointermove = (m) => {
        panel.style.left = Math.max(0, Math.min(innerWidth - 80, m.clientX - dx)) + 'px';
        panel.style.top = Math.max(0, Math.min(innerHeight - 40, m.clientY - dy)) + 'px';
        panel.style.right = panel.style.bottom = 'auto';
      };
      head.onpointerup = () => (head.onpointermove = null);
    };
    emit('output:status', true);
    return true;
  }
  /** The projector picture over the whole browser window (Esc or the corner button comes back). */
  function fillWindow(on) {
    if (!panel || panel.classList.contains('wp-fill') === on) return;
    panel.classList.toggle('wp-fill', on);
    if (on) toast('Esc comes back. For the whole screen, also use the browser’s own full screen.');
  }
  addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' || !panel?.classList.contains('wp-fill')) return;
      e.preventDefault();
      e.stopImmediatePropagation(); // Esc leaves the full picture; it doesn't also end the presentation
      fillWindow(false);
    },
    true
  );
  function closeProjector() {
    panel?.remove();
    panel = frame = null;
    emit('output:status', false);
  }

  // ---------------------------------------------------------------- the menu's keyboard shortcuts
  const ACCEL = [
    ['Mod+N', 'newSong'],
    ['Mod+Shift+S', 'findSongOnline'],
    ['Mod+Shift+N', 'newText'],
    ['Mod+Alt+N', 'newSlides'],
    ['Mod+I', 'importMedia'],
    ['Mod+,', 'settings'],
    ['Mod+Z', 'undo'],
    [platform === 'darwin' ? 'Mod+Shift+Z' : 'Mod+Y', 'redo'],
    ['Mod+F', 'find'],
    ['Mod+K', 'palette'],
    ['F5', 'start'],
    ['Shift+F5', 'startFirst'],
    ['F8', 'wallpaper'],
    ['Shift+F8', 'endWallpaper'],
    ['F9', 'hideText'],
    ['F10', 'black'],
    ['Mod+Shift+O', 'output'],
    ['Mod+Alt+1', 'stream:auto'],
    ['Mod+Alt+2', 'stream:full'],
    ['Mod+Alt+3', 'stream:off'],
    ['Mod+1', 'mode:songs'],
    ['Mod+2', 'mode:bible'],
    ['Mod+3', 'mode:media'],
    ['Mod+4', 'mode:pres'],
    ['Mod+Shift+F', 'findBible'],
    ['Mod+L', 'listen'],
    ['Mod+T', 'themes'],
    ['Mod+Shift+L', 'look:toggle'],
    ['F1', 'shortcuts'],
  ];
  function accelOf(e) {
    const mod = platform === 'darwin' ? e.metaKey : e.ctrlKey;
    let k = e.code.startsWith('Digit') ? e.code.slice(5) : e.code.startsWith('Key') ? e.code.slice(3) : e.key === ',' ? ',' : e.key;
    if (/^F\d+$/.test(e.key)) k = e.key;
    return [mod && 'Mod', e.altKey && 'Alt', e.shiftKey && 'Shift', k.length === 1 ? k.toUpperCase() : k].filter(Boolean).join('+');
  }
  function watchKeys(cb) {
    window.addEventListener(
      'keydown',
      (e) => {
        const hit = ACCEL.find(([a]) => a === accelOf(e));
        if (!hit) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        cb(hit[1]);
      },
      true
    );
  }

  // ---------------------------------------------------------------- the console's size: scale it like the app
  const BASE = { w: 1480, h: 880 };
  function fit() {
    if (ROLE !== 'console') return;
    const z = settings.uiScale === 'fixed' ? 1 : Math.max(0.6, Math.min(1.2, innerWidth / BASE.w, innerHeight / BASE.h));
    document.documentElement.style.zoom = String(Math.round(z * 100) / 100);
  }

  // ---------------------------------------------------------------- light and dark
  const realDark = matchMedia('(prefers-color-scheme: dark)');
  let look = settings.look; // the console says which look before it saves the settings
  const lookIsLight = () => (look === 'light' ? true : look === 'system' ? !realDark.matches : false);
  function applyLook() {
    document.documentElement.classList.toggle('light', lookIsLight());
  }
  const mm = window.matchMedia.bind(window);
  window.matchMedia = (q) => {
    if (!/prefers-color-scheme/.test(q)) return mm(q);
    const dark = /dark/.test(q);
    return { matches: dark ? !lookIsLight() : lookIsLight(), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} };
  };
  realDark.addEventListener?.('change', applyLook);

  // ---------------------------------------------------------------- the api
  const resolved = (v) => Promise.resolve(v);
  window.api = {
    platform,
    web: true,
    lib: {
      get: async () => {
        await loadFiles();
        return library;
      },
      save: async (lib) => {
        library = lib;
        ls.set('sanctum.library', lib);
        return true;
      },
    },
    lyrics: {
      search: async () => {
        throw new Error(desktopOnly('Finding songs online'));
      },
    },
    settings: {
      get: async () => settings,
      save: async (s) => {
        const before = settings;
        settings = mergeSettings(s);
        ls.set('sanctum.settings', settings);
        if (settings.look !== look) (look = settings.look), applyLook();
        sendOutput();
        if (before.uiScale !== settings.uiScale) fit();
        return true;
      },
    },
    live: {
      set: async (state) => {
        liveState = state;
        sendOutput();
        return true;
      },
      onUpdate: on('live:update'),
    },
    video: {
      control: async (cmd) => post({ sanctum: 'video', cmd }),
      onControl: on('video:control'),
      reportTime: (info) => post({ sanctum: 'time', info }),
      onTime: on('video:time'),
    },
    screens: {
      list: async () => [{ id: 'page', label: 'In this page', detail: 'The projector picture opens inside this page; Full screen fills the screen', primary: true }],
      onChanged: on('screens:changed'),
    },
    output: { open: async () => openProjector(), close: async () => closeProjector(), isOpen: async () => !!panel, onStatus: on('output:status') },
    media: {
      import: async () => Promise.all((await pick('image/*,video/*')).map(importFile)),
      importPaths: async (paths) => Promise.all(paths.map((p) => dropped.get(p)).filter(Boolean).map(importFile)),
      delete: async (rel) => dropFile(rel),
      saveThumb: async (id, dataUrl) => {
        const key = 'media/thumbs/' + String(id).replace(/[^a-z0-9_-]/gi, '') + '.jpg';
        await keepFile(key, dataUrl);
        return key;
      },
    },
    pres: {
      pick: async () => declined('Importing PowerPoint, Keynote or PDF'),
      toPdf: async () => null,
      readFile: async () => null,
      saveSlides: async () => null,
      deleteDir: async () => true,
      converters: async () => [],
      pptx: async () => null,
    },
    bible: {
      catalog: async () => BIBLES.map(({ preinstalled, ...b }) => b),
      installed: async () => BIBLES.filter((b) => bibleList.includes(b.abbr)).map(({ preinstalled, ...b }) => b),
      download: async (abbr) => {
        const b = BIBLES.find((x) => x.abbr === abbr);
        if (!b) throw new Error('This browser preview has the KJV and the WEB. The Sanctum app downloads 100+ versions.');
        await bibleGet(abbr);
        if (!bibleList.includes(abbr)) bibleList.push(abbr);
        ls.set('sanctum.bibles', bibleList);
        emit('bible:progress', { abbr, pct: 100 });
        return b;
      },
      get: (abbr) => bibleGet(abbr),
      remove: async (abbr) => {
        bibleList = bibleList.filter((a) => a !== abbr);
        ls.set('sanctum.bibles', bibleList);
        return true;
      },
      import: async () => declined('Importing a Bible file'),
      onProgress: on('bible:progress'),
    },
    songs: {
      importText: async () => null,
      pickFiles: async () => Promise.all((await pick('.txt,.xml,text/plain,application/xml')).map(songFile)),
      readPaths: async (paths) => Promise.all(paths.map((p) => dropped.get(p)).filter(Boolean).map(songFile)),
      holyrics: async () => {
        throw new Error(desktopOnly('Bringing songs over from Holyrics'));
      },
      holyricsFind: async () => {
        throw new Error(desktopOnly('Bringing songs over from Holyrics'));
      },
      holyricsBibles: async () => {
        throw new Error(desktopOnly('Bringing songs over from Holyrics'));
      },
    },
    backup: {
      export: async () => declined('Saving a backup'),
      full: async () => declined('Saving a full backup'),
      restore: async () => declined('Restoring a backup'),
    },
    look: async (l) => {
      if (l) look = l;
      applyLook();
      return true;
    },
    uninstall: { info: async () => ({ can: false, how: 'none' }), run: async () => null },
    updates: {
      get: async () => ({ status: 'none', current: WEB.version, latest: WEB.version, notes: '', progress: 0, error: '', canInstall: false, page: WEB.download }),
      check: async () => ({ status: 'none', current: WEB.version, latest: WEB.version, notes: '', progress: 0, error: '', canInstall: false, page: WEB.download }),
      download: async () => null,
      install: async () => null,
      page: async () => null,
      onState: on('update:state'),
    },
    stream: {
      status: async () => ({ running: false, port: settings.stream?.port || 7780, clients: 0, remotes: 0, stages: 0, error: '', hosts: [] }),
      onStatus: on('stream:status'),
      testVmix: async () => ({ ok: false, error: desktopOnly('Talking to vMix') }),
      onVmix: on('vmix:status'),
      strap: async (next) => {
        strap = next && next.name ? { name: String(next.name), role: String(next.role || '') } : null;
        sendOutput();
        return true;
      },
    },
    remote: {
      state: () => {},
      onCmd: on('remote:cmd'),
      onAsk: () => {},
      newPin: async () => String(Math.floor(1000 + Math.random() * 9000)),
      qr: async () => '<div class="qr-off">Phones connect to the Sanctum app on a computer</div>',
    },
    stage: { state: () => {} },
    hub: (() => {
      const no = async () => {
        throw new Error('The hub connects in the Sanctum app on a computer.');
      };
      return { status: async () => ({ connected: false, page: '', email: '' }), signIn: no, signOut: async () => ({ connected: false }), list: async () => [], download: no, forget: async () => {}, remove: no, done: no, saveAs: no, open: async () => {} };
    })(),
    voice: {
      status: async () => ({ installed: false, url: '' }),
      download: async () => {
        throw new Error(desktopOnly('Saying a verse'));
      },
      askMic: async () => false,
      onProgress: on('voice:progress'),
    },
    revealData: async () => declined('Opening the data folder'),
    onCommand: (cb) => watchKeys(cb),
    pathForFile: (f) => {
      const p = `dropped-${++dropSeq}/${f.name}`;
      dropped.set(p, f);
      return p;
    },
  };

  // ---------------------------------------------------------------- the first visit: what this is
  function welcome() {
    if (ls.get('sanctum.welcomed', false)) return;
    const w = document.createElement('div');
    w.id = 'webWelcome';
    w.innerHTML = `<div class="ww-card" role="dialog" aria-labelledby="wwTitle">
        <h2 id="wwTitle">Sanctum, in your browser</h2>
        <p>This is Sanctum, the church presentation app, running right in this page with nothing to install. Try the songs, well-known Bible chapters (KJV and WEB), photos and videos, quick slides and themes.</p>
        <ol>
          <li>Click <b>Projector off</b> at the top right. The projector picture opens in this page.</li>
          <li>Click a slide or a verse to preview it, and double-click it (or press ${platform === 'darwin' ? 'Return' : 'Enter'}) to show it.</li>
          <li>Press → and ← to move through it, ${platform === 'darwin' ? '⌘K' : 'Ctrl+K'} to search everything.</li>
        </ol>
        <p class="ww-note">Only the app on a computer does the vMix or OBS live stream, the phone remote, saying a verse, PowerPoint and PDF, finding songs online, and whole Bibles in 100+ versions. What you make here stays in this browser.</p>
        <div class="ww-btns"><a class="ww-link" href="${WEB.download}" target="_blank" rel="noopener">Download the app</a><button class="ww-go" autofocus>Start</button></div>
      </div>`;
    document.body.appendChild(w);
    const close = () => (w.remove(), ls.set('sanctum.welcomed', true));
    w.querySelector('.ww-go').onclick = close;
    w.addEventListener('keydown', (e) => e.key === 'Escape' && close());
    w.querySelector('.ww-go').focus();
  }

  // ---------------------------------------------------------------- wiring
  if (ROLE === 'console') {
    receive((m) => {
      if (m.sanctum === 'time') emit('video:time', m.info);
      if (m.sanctum === 'hello') sendMedia(), sendOutput(); // a projector tab opened: give it the picture
      // a key pressed with the projector picture in front (after clicking it) works as it does in the console
      if (m.sanctum === 'key') document.dispatchEvent(new KeyboardEvent('keydown', { ...m.key, bubbles: true, cancelable: true }));
    });
    applyLook();
    fit();
    addEventListener('resize', fit);
    addEventListener('DOMContentLoaded', welcome);
  } else {
    // the projector: photos and videos come from the console (same browser, same page origin)
    receive((m) => {
      if (m.sanctum === 'media') m.files.forEach(([k, v]) => !files.has(k) && files.set(k, typeof v === 'string' ? v : URL.createObjectURL(v)));
      if (m.sanctum === 'live') emit('live:update', m.data);
      if (m.sanctum === 'video') emit('video:control', m.cmd);
    });
    post({ sanctum: 'hello' });
    if (EMBEDDED)
      addEventListener('keydown', (e) => {
        e.preventDefault();
        const { key, code, shiftKey, altKey, ctrlKey, metaKey, repeat } = e;
        post({ sanctum: 'key', key: { key, code, shiftKey, altKey, ctrlKey, metaKey, repeat } });
      });
  }
})();
