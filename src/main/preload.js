const { contextBridge, ipcRenderer, webUtils } = require('electron');

const invoke = (ch) => (...args) => ipcRenderer.invoke(ch, ...args);
const on = (ch) => (cb) => {
  const fn = (_e, data) => cb(data);
  ipcRenderer.on(ch, fn);
  return () => ipcRenderer.removeListener(ch, fn);
};

contextBridge.exposeInMainWorld('api', {
  platform: process.platform,
  lib: { get: invoke('lib:get'), save: invoke('lib:save') },
  lyrics: { search: invoke('lyrics:search') },
  settings: { get: invoke('settings:get'), save: invoke('settings:save') },
  live: { set: invoke('live:set'), onUpdate: on('live:update') },
  announce: { set: invoke('announce:set'), onUpdate: on('announce:update') }, // the projector only, never the stream
  fit: { set: invoke('fit:set'), onUpdate: on('fit:update') }, // the projector only: nothing live is sent again
  video: {
    control: invoke('video:control'),
    onControl: on('video:control'),
    reportTime: (info) => ipcRenderer.send('video:time', info),
    onTime: on('video:time'),
  },
  screens: { list: invoke('screens:list'), onChanged: on('screens:changed') },
  output: { open: invoke('output:open'), close: invoke('output:close'), isOpen: invoke('output:isOpen'), onStatus: on('output:status') },
  media: { import: invoke('media:import'), importPaths: invoke('media:importPaths'), delete: invoke('media:delete'), saveThumb: invoke('media:saveThumb') },
  pres: {
    pick: invoke('pres:pick'),
    toPdf: invoke('pres:toPdf'),
    readFile: invoke('pres:readFile'),
    saveSlides: invoke('pres:saveSlides'),
    deleteDir: invoke('pres:deleteDir'),
    converters: invoke('pres:converters'),
    pptx: invoke('pres:pptx'),
  },
  bible: {
    catalog: invoke('bible:catalog'),
    installed: invoke('bible:installed'),
    download: invoke('bible:download'),
    get: invoke('bible:get'),
    remove: invoke('bible:remove'),
    import: invoke('bible:import'),
    onProgress: on('bible:progress'),
  },
  songs: { importText: invoke('songs:importText'), pickFiles: invoke('songs:pickFiles'), readPaths: invoke('songs:readPaths'), holyrics: invoke('holyrics:songs'), holyricsFind: invoke('holyrics:find'), holyricsBibles: invoke('holyrics:bibles') },
  backup: { export: invoke('backup:export'), full: invoke('backup:full'), restore: invoke('backup:restore') },
  look: invoke('look:set'),
  uninstall: { info: invoke('app:uninstallInfo'), run: invoke('app:uninstall') },
  updates: { get: invoke('update:get'), check: invoke('update:check'), download: invoke('update:download'), install: invoke('update:install'), page: invoke('update:page'), onState: on('update:state') },
  stream: { status: invoke('stream:status'), onStatus: on('stream:status'), testVmix: invoke('vmix:test'), onVmix: on('vmix:status'), strap: invoke('strap:set') },
  team: {
    connect: invoke('team:connect'),
    disconnect: invoke('team:disconnect'),
    status: invoke('team:status'),
    cmd: invoke('team:cmd'),
    ask: invoke('team:ask'),
    sendPres: invoke('team:sendPres'),
    sendMedia: invoke('team:sendMedia'),
    person: invoke('team:person'),
    find: invoke('team:find'),
    onEvent: on('team:event'),
    onStatus: on('team:status'),
  },
  remote: {
    state: (info) => ipcRenderer.send('remote:state', info),
    onCmd: on('remote:cmd'),
    // cb(msg) answers a phone's question; whatever it returns (or resolves to) goes back to the phone
    onAsk: (cb) =>
      ipcRenderer.on('remote:ask', async (_e, { id, msg }) => {
        let value = null;
        try {
          value = await cb(msg);
        } catch {}
        ipcRenderer.send('remote:answer', id, value);
      }),
    newPin: invoke('remote:newPin'),
    qr: invoke('remote:qr'),
  },
  stage: { state: (info) => ipcRenderer.send('stage:state', info) },
  hub: {
    status: invoke('hub:status'),
    signIn: invoke('hub:signIn'),
    signOut: invoke('hub:signOut'),
    list: invoke('hub:list'),
    download: invoke('hub:download'),
    forget: invoke('hub:forget'),
    remove: invoke('hub:remove'),
    done: invoke('hub:done'),
    saveAs: invoke('hub:saveAs'),
    open: invoke('hub:open'),
  },
  voice: { status: invoke('voice:status'), download: invoke('voice:download'), askMic: invoke('voice:askMic'), onProgress: on('voice:progress') },
  revealData: invoke('data:reveal'),
  onCommand: on('cmd'),
  pathForFile: (file) => webUtils.getPathForFile(file),
});
