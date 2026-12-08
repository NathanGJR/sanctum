// Side by side on the live stream: when the words take one side of the picture, vMix moves the
// camera into the other side. Uses vMix's Web API (vMix → Settings → Web Controller, port 8088):
//   SetCrop  Value=X1,Y1,X2,Y2 (0–1)  keeps the middle of the camera picture
//   SetPanX  Value=-2…2 (2 = one picture width to the right)  slides it across
// The camera stays full height, so nobody is shrunk; only its edges are trimmed.
const STEPS = 9; // the move is animated in small steps over about a third of a second
const STEP_MS = 38;

let shown = 0; // 0 = camera full screen, 1 = camera moved over
let target = 0;
let running = null;
let last = { side: 'right', f: 0.5 };
let onStatus = () => {};
let lastError = '';

function init({ status }) {
  onStatus = status || onStatus;
}
const inputsOf = (cfg) =>
  String(cfg.vmixInputs || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

async function call(cfg, fn, value) {
  const host = String(cfg.vmixHost || '').trim() || '127.0.0.1';
  const port = +cfg.vmixPort || 8088;
  const inputs = inputsOf(cfg);
  await Promise.all(
    inputs.map(async (input) => {
      const url = `http://${host}:${port}/api/?Function=${fn}&Input=${encodeURIComponent(input)}&Value=${encodeURIComponent(value)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
      if (!res.ok) throw new Error(`vMix said ${res.status} for input “${input}”`);
    })
  );
}

/** Camera position for t (0 = full screen, 1 = in its half). */
async function place(cfg, t, side, f) {
  const c = (f / 2) * t; // trim this much off each edge
  const pan = (side === 'left' ? f : -f) * t; // words on the right → camera moves left
  await call(cfg, 'SetCrop', `${c.toFixed(4)},0,${(1 - c).toFixed(4)},1`);
  await call(cfg, 'SetPanX', pan.toFixed(4));
}

async function run(cfg) {
  try {
    while (shown !== target) {
      shown = target > shown ? Math.min(target, shown + 1 / STEPS) : Math.max(target, shown - 1 / STEPS);
      if (Math.abs(shown - target) < 1e-6) shown = target;
      const ease = 1 - Math.pow(1 - shown, 3);
      await place(cfg, shown === 1 || shown === 0 ? shown : ease, last.side, last.f);
      if (shown !== target) await new Promise((r) => setTimeout(r, STEP_MS));
    }
    if (lastError) {
      lastError = '';
      onStatus({ ok: true });
    }
  } catch (e) {
    lastError = e.name === 'TimeoutError' || /fetch failed|ECONNREFUSED|EHOSTUNREACH/.test(String(e.cause?.code || e.message)) ? 'vMix did not answer — check its address and that Web Controller is on' : e.message;
    shown = target; // do not retry in a loop; the next change tries again
    onStatus({ ok: false, error: lastError });
  }
}

/** Move the camera over (on = true) or back to full screen. */
function move(cfg, on, side, f) {
  if (!inputsOf(cfg).length) return;
  if (on && (side !== last.side || Math.abs(f - last.f) > 1e-6) && shown > 0) {
    // The layout changed while the camera was over: jump straight to the new place.
    last = { side, f };
    shown = target = 1;
    return place(cfg, 1, side, f).catch(() => {});
  }
  if (on) last = { side, f };
  target = on ? 1 : 0;
  // Start a move only when there is somewhere to go. (The flag is cleared after the move has
  // finished, never during the call that starts it, so it cannot get stuck on.)
  if (!running && shown !== target) running = run(cfg).finally(() => (running = null));
  return running;
}

/** Settings → Test: move the camera over, then back. */
async function test(cfg, side, f) {
  last = { side, f };
  try {
    await place(cfg, 1, side, f);
    await new Promise((r) => setTimeout(r, 2500));
    await place(cfg, 0, side, f);
    shown = target = 0;
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.name === 'TimeoutError' || /fetch failed/.test(e.message) ? 'vMix did not answer — check its address and that Web Controller is on' : e.message };
  }
}
const isMoved = () => target === 1;

module.exports = { init, move, test, isMoved };
