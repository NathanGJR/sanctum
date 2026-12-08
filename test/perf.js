// How much CPU and memory Sanctum uses: `npm run perf` (uses a throwaway data folder).
// Runs the real app through a few typical moments of a service and prints the totals for each.
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'sanctum-perf-'));
app.setPath('userData', TMP);
process.env.SANCTUM_SMOKE = '1'; // windows open without stealing keyboard focus
require('../src/main/main.js');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const SECS = +process.env.PERF_SECS || 8;
const rows = [];

/** CPU is averaged over SECS seconds; memory is what the app holds at the end. */
async function sample(label) {
  await wait(2000); // let transitions finish
  app.getAppMetrics(); // starts the CPU counters
  await wait(SECS * 1000);
  const m = app.getAppMetrics();
  const by = {};
  let cpu = 0;
  let mem = 0;
  for (const p of m) {
    const t = p.type === 'Tab' ? 'Window' : p.type;
    by[t] = (by[t] || 0) + p.cpu.percentCPUUsage;
    cpu += p.cpu.percentCPUUsage;
    mem += p.memory.workingSetSize;
  }
  const row = { label, cpu: +cpu.toFixed(1), memMB: Math.round(mem / 1024), procs: m.length, by: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, +v.toFixed(1)])) };
  rows.push(row);
  console.log(`${label.padEnd(44)} CPU ${String(row.cpu).padStart(5)}%   memory ${String(row.memMB).padStart(4)} MB   ${JSON.stringify(row.by)}`);
}

app.whenReady().then(async () => {
  await wait(2500);
  const [op] = BrowserWindow.getAllWindows();
  op.setFocusable(false);
  op.showInactive();
  op.setSize(1440, 900);
  const js = (code) => op.webContents.executeJavaScript(code);
  try {
    await sample('console open, nothing on screen');
    await js(`api.output.open($('#displaySel').value)`);
    await wait(1500);
    await sample('projector open, nothing on screen');

    await js(`runCommand('mode:songs')`);
    await js(`$('#songList li').click()`);
    await wait(300);
    await js(`goLive(S.view.songs.item, 1)`);
    await js(`setItemBg(S.view.songs.item, 'builtin:charcoal')`);
    await sample('lyrics on a still background');
    await js(`setItemBg(S.view.songs.item, 'builtin:bokeh')`);
    await sample('lyrics on a moving background');
    await js(`setSetting({ stream: { ...streamCfg(), enabled: true, port: 7792 } })`);
    await sample('  … with the stream overlay on');
    op.minimize();
    await sample('  … with the console minimised');
    op.restore();
    op.showInactive();
    await js(`runCommand('black')`);
    await sample('  … screen blacked (F10)');
    await js(`runCommand('black')`);
    await js(`openSettings('general')`);
    await sample('  … with Settings open');
    await js(`closeModal?.()`);
    console.log('\n' + JSON.stringify(rows));
  } catch (e) {
    console.error(e);
  }
  app.exit(0);
});
