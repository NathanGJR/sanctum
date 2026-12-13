// What the live stream shows for each kind of slide. Shared by the main process (which moves the
// vMix camera for side-by-side) and the renderer (stream page and the console's previews).
(function (root) {
  const DEFAULTS = {
    scripture: 'lower', // lower | small | side | full | off
    lyrics: 'side', // lower | small | side | full | off
    media: 'pip', // pip | side | full | off
    slides: 'pip', // pip | side | full | off
    corner: 'br',
    pipSize: 34,
    look: 'bar',
    size: 'm',
    place: 'bottom',
    side: 'right', // where the words go in side by side; the camera takes the other side
    sideSize: 50, // % of the picture the words take
    vmixMove: false, // also move the camera over in vMix
    vmixHost: '',
    vmixPort: 8088,
    vmixInputs: '1',
    barColor: '#0b1222', // lower-third bar: colour and how solid it is (%)
    barOpacity: 72,
    lyricLines: 2, // lyrics in a lower third: 2 = squeeze each slide into two lines; 0 = as on the projector
    smallCorner: 'br', // the small box for lyrics and verses: which corner
    smallWidth: 34, // how wide it is (% of the picture)
    smallText: 'm', // s | m | l
    strapSecs: 8, // how long a name caption stays up (0 = until hidden)
    strapOn: 'both', // where name captions show: both | projector | stream
    // Name caption design (Settings → Names on the stream)
    strapLook: 'edge', // edge | round | line | duo | clean
    strapPlace: 'bl', // bl | bc | br | tl | tr
    strapSize: 'm', // s | m | l
    strapFont: '', // CSS font family; '' = Montserrat
    strapBg: '', // box colour; '' = the lower-third colour
    strapAlpha: 85, // how solid the box is (%), when it has its own colour
    strapAccent: '', // '' = the theme's accent colour
    strapText: '#ffffff',
    strapCaps: true, // the role in capitals
    strapAnim: 'wipe', // wipe | rise | fade
  };
  const kindOf = (c) => (!c ? null : c.kind === 'text' ? (c.style === 'bible' ? 'scripture' : 'lyrics') : c.kind === 'slide' || c.kind === 'design' ? 'slides' : 'media');

  /** 'lower' | 'small' | 'side' | 'pip' | 'full' | 'off' for this state. */
  function decide(state, cfg) {
    cfg = { ...DEFAULTS, ...(cfg || {}) };
    const c = state && state.content;
    if (!c || state.black) return 'off';
    const o = state.streamMode || 'auto';
    if (o === 'off') return 'off';
    if (o === 'full') return 'full';
    let m = cfg[kindOf(c)] || 'off';
    if (c.kind === 'text' && m === 'pip') m = 'lower';
    if (c.kind !== 'text' && (m === 'lower' || m === 'small')) m = 'pip';
    if (c.kind === 'text' && state.clearText && (m === 'lower' || m === 'small' || m === 'side')) return 'off';
    return m;
  }
  const sideFraction = (cfg) => Math.max(0.3, Math.min(0.65, (+(cfg && cfg.sideSize) || 50) / 100));

  const api = { DEFAULTS, decide, kindOf, sideFraction };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.StreamLayout = api;
})(typeof window !== 'undefined' ? window : globalThis);
