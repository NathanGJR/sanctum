{
  const $ = (s) => document.querySelector(s), all = (s) => [...document.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (t) => t * t * t * (t * (t * 6 - 15) + 10), mix = (a, b, t) => a + (b - a) * t;
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const canvas = $('#room'), room = window.makeStage && makeStage(canvas);
  const at = all('.at'), [HERO, BOTH, DESK, BOOK, TALL] = [0, 1, 2, 3, 4];

  let where = 0, gone = false, asleep = true, last = 0, scale = 1, want = [2, 2], slow = 0, quick = 0, spot = [.5, .4], lit = calm ? 1 : 0, cutTime = 0;

  // ---- the photographs. Screens are: centre x, y, then the slide's width and height as they lie in the picture
  const px = 2352, py = 1568, scr = (x, y, w, dy, dx, h) => [x / px, y / py, w / px, dy / py, dx / px, h / py];
  const P = {
    leader: { src: 'leader', ratio: 1.5, text: 'wall', behind: true, ink: [1, 1, 1], glow: [.545, .5], screens: [scr(1283, 750, 1600, 0, 0, 900)] },
    wide: { src: 'wide', ratio: 1.5, ink: [1.7, 1.75, 1.8], dim: .72, glow: [.6, .3], screens: [scr(1733, 392, 520, 0, 0, 315), scr(857, 541, 462, 0, 0, 262), scr(185, 245, 580, 118, 0, 500)] },
    singer: { src: 'singer', ratio: 1.497, glow: [.35, .3], spot: .6 },
    drums: { src: 'drums', ratio: 1.778, glow: [.56, .12] },
    pulpit: { src: 'pulpit', ratio: 1.498, glow: [.5, .3], dim: .4, spot: .3 },
    crowd: { src: 'back', ratio: 1.5, soft: 2.6, glow: [.55, .27], spot: .6, screens: [scr(1270, 100, 640, 0, 0, 360)] },
  };
  const load = (p) => p.wait ||= new Promise((ok) => { const i = new Image(); i.onload = () => { p.tex = room.photo(i); ok(); wake(); }; let tries = 0; i.onerror = () => { if (++tries < 4) setTimeout(() => { i.src = `img/p/${p.src}.webp?${tries}`; }, 700 * tries); else ok(); }; i.src = `img/p/${p.src}.webp`; });
  const small = () => innerWidth / innerHeight < 1.1;
  const cams = [['Wide', P.wide, [0, 0, 1, 1]], ['Guitar', P.leader, [.3, .3, .72, 1]], ['Singer', P.singer, [.25, .1, .75, 1]], ['Drums', P.drums, [0, 0, 1, 1]], ['Pulpit', P.pulpit, [0, .1, .8, .95]], ['Crowd', P.crowd, [.05, 0, .95, 1]]].map(([name, photo, box]) => ({ name, photo, box }));
  const camera = (i, now) => ({ ...(small() && i === 1 ? hero() : cams[i]), zoom: 1 + (calm ? 0 : .07 * (1 - Math.exp(-(now - cutTime) / 9))) });

  // ---- the projector
  const sheet = () => { const v = document.createElement('canvas'); v.width = 1600; v.height = 900; return v; }, wallCv = sheet(), slideCv = sheet(); let c = wallCv.getContext('2d');
  const line = $('#line'), car = $('#car');
  let typed = line.value, passage = null, focus = false, flare = 0, shown = '';
  const wrap = (text, size, face, max) => { c.font = face.replace('$', size); const out = []; for (const para of text.split('\n')) { let l = ''; for (const w of para.split(' ')) { const t = l ? l + ' ' + w : w; if (l && c.measureText(t).width > max) { out.push(l); l = w; } else l = t; } out.push(l); } return out; };
  // fit words into a box on the sheet: middle x, top, width, height
  const set = (text, weight, lh, [x, top, w, h], biggest, blink) => {
    let size = biggest, rows; for (;; size -= 4) { rows = wrap(text, size, weight, w); const wide = Math.max(...rows.map((l) => c.measureText(l).width)); if (size < 26 || (wide <= w && rows.length * size * lh <= h)) break; }
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; const mid = top + h / 2; rows.forEach((l, i) => c.fillText(l, x, mid + (i - (rows.length - 1) / 2) * size * lh + size * .04));
    if (blink) { c.fillStyle = '#ffb21a'; c.fillRect(x + c.measureText(rows[rows.length - 1]).width / 2 + size * .07, mid + ((rows.length - 1) / 2) * size * lh - size * .4, Math.max(7, size * .07), size * .8); }
    return mid + rows.length * size * lh / 2;
  };
  const sans = '700 $px Montserrat,sans-serif', serif = '500 $px Lora,serif';
  const project = (now) => {
    const bookish = where > DESK + .5 && where < TALL - .5, gate = where > .45 && where < DESK - .45 && car.value.trim();
    const blink = focus && !bookish && (calm || now % 1.06 < .6), key = [bookish ? passage.text : typed, gate, blink, bookish, fonts].join('|'); if (key === shown || !room) return; shown = key;
    c = wallCv.getContext('2d'); c.clearRect(0, 0, 1600, 900);
    if (bookish) { const y = set(passage.text, serif, 1.28, [800, 130, 1120, 500], 104); c.font = sans.replace('$', 40); c.fillText(passage.ref + ' (KJV)', 800, y + 40); }
    else set(typed, sans, 1.08, typed.length > 26 || typed.includes('\n') ? [770, 300, 1060, 450] : [770, 430, 1060, 320], 190, blink);
    room.words('wall', wallCv);
    c = slideCv.getContext('2d'); c.clearRect(0, 0, 1600, 900);
    if (gate) { c.fillStyle = '#0b0e18'; c.fillRect(0, 0, 1600, 250); c.fillStyle = '#ffb21a'; c.fillRect(0, 250, 1600, 10); c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = sans.replace('$', 64); c.fillText('Please move your car', 70, 76); let z = 112; do c.font = sans.replace('$', z -= 3); while (c.measureText(gate).width > 1460 && z > 30); c.fillStyle = '#fff'; c.fillText(gate, 70, 172); }
    set(typed, sans, 1.12, gate ? [800, 290, 1300, 330] : [800, 130, 1300, 640], 200);
    room.words('slide', slideCv);
  };
  const echo = () => { const one = line.value.replace(/\s+/g, ' ').trim(); $('#low').textContent = $('#up').textContent = one; $('#low').hidden = $('#up').hidden = !one; };
  let auto = 0;
  line.oninput = () => { clearInterval(auto); typed = line.value; flare = 1; echo(); wake(); };
  line.onfocus = () => { clearInterval(auto); typed = line.value; focus = true; line.select(); wake(); };
  let fresh = true; line.onclick = () => { if (fresh) line.select(); fresh = false; };
  line.onblur = () => { focus = false; fresh = true; if (!typed.trim()) { typed = line.value = 'Hallelujah'; echo(); } };
  car.oninput = () => { flare = .5; wake(); };
  if (!calm && scrollY < 200) { let n = 0; typed = ''; setTimeout(() => { auto = setInterval(() => { typed = line.value.slice(0, ++n); flare = 1; if (n >= line.value.length) clearInterval(auto); }, 85); }, 700); }
  let fonts = 0; document.fonts.load('700 40px Montserrat').then(() => fonts++); document.fonts.load('500 40px Lora').then(() => fonts++);

  // ---- the line between the room and home
  const cut = $('#cut'); let split = .5;
  const setSplit = (v) => { split = clamp(v, .04, .96); cut.style.left = split * 100 + '%'; cut.setAttribute('aria-valuenow', Math.round(split * 100)); $('#here').style.clipPath = `inset(0 ${100 - split * 100}% 0 0)`; $('#there').style.clipPath = `inset(0 0 0 ${split * 100}%)`; wake(); };
  const slide = (el, set, get) => { let on = false, off = 0; el.onpointerdown = (e) => { on = true; off = get() * innerWidth - e.clientX; el.setPointerCapture(e.pointerId); }; el.onpointermove = (e) => on && set((e.clientX + off) / innerWidth); el.onpointerup = el.onpointercancel = () => { on = false; }; el.onkeydown = (e) => { const d = { ArrowRight: .04, ArrowUp: .04, ArrowLeft: -.04, ArrowDown: -.04 }[e.key]; if (d) { e.preventDefault(); set(get() + d); } }; };
  slide(cut, setSplit, () => split);

  // ---- the camera desk, and the one that runs itself
  // no 3D on this computer: use still pictures instead
  const flat = () => { if (!room) canvas.style.backgroundImage = Math.abs(where - DESK) < .5 ? `url(img/p/${cams[live].photo.src}.webp)` : `url(img/p/${where < BOOK + .5 ? 'leader' : 'back'}.webp)`; };
  const keys = $('#keys'), tbar = $('#tbar'), who = $('#who');
  let live = 0, ready = 1, fade = 0, touched = performance.now(), robot = false, cutAt = 0, turn = 0, swapped = false;
  keys.innerHTML = cams.map((k, i) => `<button style="background-image:url(img/cam-${i + 1}.webp)"><span>${i + 1} ${k.name}</span></button>`).join('');
  const lamps = () => { [...keys.children].forEach((b, i) => { b.className = i === live ? 'on' : i === ready ? 'next' : ''; b.setAttribute('aria-pressed', i === live); }); $('#tl').textContent = 'Fade to ' + cams[ready].name.toLowerCase(); };
  const take = (i) => { if (i === live) return; live = i; cutTime = performance.now() / 1000; ready = (i + 1) % cams.length; fade = 0; tbar.value = 0; lamps(); wake(); flat(); };
  [...keys.children].forEach((b, i) => { b.onclick = () => take(i); });
  tbar.oninput = () => { if (swapped) { tbar.value = 0; return; } fade = tbar.value / 100; if (fade >= .99) { take(ready); swapped = true; } wake(); };
  tbar.onchange = () => { swapped = false; if (fade > .6) take(ready); else { fade = 0; tbar.value = 0; } wake(); };
  const why = [[2, 'Close shot of the singer during worship.'], [5, "The crowd hasn't been shown for a while."], [1, 'Close shot of the guitar during worship.'], [0, 'Wide shot, to show the whole room.'], [3, "The drums haven't been shown for a while."]];
  const tell = (h, w) => { $('#deskh').textContent = h; who.innerHTML = w; };
  const yours = 'Click a camera to switch to it, or drag the bar to fade.<span>If you leave it alone for a few seconds, the Auto Director takes over.</span>';
  const human = () => { touched = performance.now(); if (robot) { robot = false; tell("Switching cameras", 'You have control again.<span>In the app, the Auto Director is off until you turn it on. It runs on your own computer and is only in the Windows version for now.</span>'); } };
  ['pointerdown', 'keydown', 'wheel', 'touchmove'].forEach((e) => addEventListener(e, human, { passive: true }));
  let mx = innerWidth / 2, my = innerHeight * .4; addEventListener('pointermove', (e) => { if (Math.hypot(e.clientX - mx, e.clientY - my) > 6) { mx = e.clientX; my = e.clientY; human(); wake(); } }, { passive: true });
  const direct = (now) => {
    if (Math.abs(where - DESK) > .2) { if (robot) robot = false; touched = Math.max(touched, now - 1500); return; }
    if (!robot && now - touched > 4500 && !fade) { robot = true; cutAt = 0; }
    if (robot && now > cutAt) { let w = why[turn++ % why.length]; if (w[0] === live) w = why[turn++ % why.length]; take(w[0]); cutAt = now + 3600; tell("Switching cameras", `<i>Auto Director</i><span>${w[1]}</span>`); }
  };
  tell("Switching cameras", yours); lamps();

  // ---- the Bible. King James, public domain
  const psalm = ['The LORD is my shepherd; I shall not want.', 'He maketh me to lie down in green pastures: he leadeth me beside the still waters.', "He restoreth my soul: he leadeth me in the paths of righteousness for his name's sake.", 'Yea, though I walk through the valley of the shadow of death, I will fear no evil: for thou art with me; thy rod and thy staff they comfort me.', 'Thou preparest a table before me in the presence of mine enemies: thou anointest my head with oil; my cup runneth over.', 'Surely goodness and mercy shall follow me all the days of my life: and I will dwell in the house of the LORD for ever.'];
  const book = [...psalm.map((t, i) => ['Psalm', 23, i + 1, t]),
    ['John', 3, 16, 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.'], ['John', 3, 17, 'For God sent not his Son into the world to condemn the world; but that the world through him might be saved.'],
    ['Isaiah', 40, 31, 'But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint.'],
    ['Philippians', 4, 13, 'I can do all things through Christ which strengtheneth me.'], ['Genesis', 1, 1, 'In the beginning God created the heaven and the earth.'], ['Genesis', 1, 2, 'And the earth was without form, and void; and darkness was upon the face of the deep. And the Spirit of God moved upon the face of the waters.'], ['Genesis', 1, 3, 'And God said, Let there be light: and there was light.']];
  const short = { ps: 'psalm', psa: 'psalm', psalms: 'psalm', jn: 'john', jhn: 'john', php: 'philippians', gn: 'genesis', is: 'isaiah' };
  const ref = $('#ref'), note = $('#miss'), hint = note.textContent; let page = 0;
  const turnTo = (i) => { page = (i + book.length) % book.length; const [b, ch, v, text] = book[page]; passage = { ref: `${b} ${ch}:${v}`, text }; if (!room) note.textContent = `${text} ${b} ${ch}:${v} (KJV)`; flare = 1; wake(); };
  ref.oninput = () => {
    const m = ref.value.trim().toLowerCase().match(/^([a-z]+)\s*(\d+)?[\s:.]*(\d+)?$/); if (room) note.textContent = hint; if (!m || m[1].length < 2) return;
    const b = short[m[1]] || m[1], i = book.findIndex(([n, ch, v]) => n.toLowerCase().startsWith(b) && (!m[2] || String(ch).startsWith(m[2])) && (!m[3] || v === +m[3]));
    if (i >= 0) turnTo(i); else if (m[2]) note.textContent = "Only a few verses are on this page. The full Bible is in the app.";
  };
  all('.try button').forEach((b) => { b.onclick = () => { ref.value = b.textContent; ref.oninput(); }; });
  $('#next').onclick = () => { turnTo(page + 1); ref.value = ''; }; $('#back').onclick = () => { turnTo(page - 1); ref.value = ''; }; turnTo(0); flare = 0;

  // ---- the upright frame
  const crop = $('#crop'); let mid = .37, held = false;
  const setCrop = (v) => { const h = crop.offsetWidth / 2 / innerWidth; mid = clamp(v, h + .01, .99 - h); crop.style.left = `calc(${mid * 100}% - ${crop.offsetWidth / 2}px)`; crop.setAttribute('aria-valuenow', Math.round(mid * 100)); };
  slide(crop, (v) => { held = true; setCrop(v); }, () => mid);

  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input,textarea,[role=tab],[role=slider]') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (Math.abs(where - DESK) < .4 && +e.key >= 1 && +e.key <= 6) take(e.key - 1);
    if (Math.abs(where - BOOK) < .4 && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); $(e.key === 'ArrowRight' ? '#next' : '#back').click(); }
  });

  // ---- one clock for everything
  const place = () => { // 0 to 4: which stop the page is at, with the walk between them
    const vh = innerHeight; let w = 0;
    for (let i = 1; i < at.length; i++) w += clamp((vh - at[i].getBoundingClientRect().top) / vh, 0, 1);
    where = w; gone = $('.solid').getBoundingClientRect().top < 56; canvas.style.visibility = gone ? 'hidden' : '';
  };
  const hero = () => small() ? { photo: P.leader, box: [.27, .3, .82, .95], at: [.5, .42], loose: true } : { photo: P.leader, box: [.19, .26, .9, .86], at: [.5, .53] };
  const hall = (clip) => small() ? { photo: P.wide, box: [.555, .1, .92, .42], at: [(clip[0] + clip[1]) / 2, .36], clip, inClip: false, loose: true } : { photo: P.wide, box: [.612, .16, .862, .34], at: [(clip[0] + clip[1]) / 2, .43], clip, inClip: true };
  const home = (clip) => ({ photo: P.singer, box: [.3, .2, .68, 1], clip, inClip: true });
  const wall = () => small() ? { photo: P.leader, box: [.27, .2, .82, .72], at: [.5, .3], loose: true } : { photo: P.leader, box: [.17, .16, .92, .82], at: [.5, .46] };
  const crowd = () => small() ? { photo: P.crowd, box: [.12, .02, .82, 1], at: [.5, .33], loose: true } : { photo: P.crowd, box: [0, 0, 1, 1] };
  // walk from one picture into the next: push in, flash of light, arrive
  const walk = (a, b, t) => t <= 0 ? [a] : t >= 1 ? [b] : [{ ...a, zoom: (a.zoom || 1) * (1 + t * .9) }, { ...b, zoom: (b.zoom || 1) * (1 + (1 - t) * .35), alpha: clamp((t - .3) / .4, 0, 1) }];
  const size = () => { const r = Math.min(devicePixelRatio || 1, 1.5) * scale, big = innerWidth * innerHeight * r * r, k = Math.min(1, Math.sqrt(2.6e6 / big)) * r; want = [canvas.clientWidth * k, canvas.clientHeight * k]; };
  const sides = (x) => { $('#here').style.clipPath = `inset(0 ${100 - x * 100}% 0 0)`; $('#there').style.clipPath = `inset(0 0 0 ${x * 100}%)`; $('#low').style.left = x * 100 + '%'; $('#low').style.fontSize = clamp((1 - x) * innerWidth * .075, 13, clamp(innerWidth * .03, 20, 52)) + 'px'; };
  const frame = (ms) => {
    asleep = false; if (gone || document.hidden) { asleep = true; last = 0; return; }
    const now = ms / 1000, dt = last ? Math.min(.1, now - last) : .016; last = now;
    direct(ms); project(now);
    if (!held && !calm && Math.abs(where - TALL) < .6) setCrop((innerWidth > 860 ? .37 : .5) + Math.sin(now * .45) * .07);
    flare *= Math.exp(-dt * 5); lit += (1 - lit) * (1 - Math.exp(-dt * 1.6));
    let views, step = 0, showCut = where > .97 && where < 1.03;
    if (where < 1) { // the next picture opens from the right, then home opens inside it
      const t = clamp(where / .62, 0, 1), x = mix(1, split, ease(clamp((where - .55) / .45, 0, 1))); step = t; views = walk(hero(), hall([0, x]), ease(t)); if (t < 1) views.forEach((v) => { if (v.photo === P.wide) { delete v.clip; v.inClip = false; if (!small()) v.box = [.4, 0, 1, .9]; } }); if (x < 1) views.push(home([x, 1]));
      sides(x);
    } else if (where < 2) { const t = where - 1, x = mix(split, 0, ease(clamp(t / .5, 0, 1))); sides(x); if (t < .5) { views = x > 0 ? [hall([0, x])] : []; views.push(home([x, 1])); } else { step = (t - .5) * 2; views = walk(home([0, 1]), camera(live, now), ease(step)); } }
    else if (where < 3) { step = where - 2; views = walk(camera(live, now), wall(), ease(step)); if (!step && fade > 0) views.push({ ...cams[ready], alpha: fade }); }
    else { step = where - 3; views = walk(wall(), crowd(), ease(step)); }
    cut.style.visibility = showCut ? '' : 'hidden';
    const k = 1 - Math.exp(-dt * 5); spot = [mix(spot[0], mx / innerWidth, k), mix(spot[1], my / innerHeight, k)];
    const sway = calm ? [0, 0] : [spot[0] - .5 + Math.sin(now * .23) * .12, (spot[1] - .5) * .6];
    for (const v of views) if (!v.photo.tex) load(v.photo);
    room.size(...want); room.draw(views, now, { move: sway, lit: flare * 1.1, on: lit, at: spot, flash: Math.sin(clamp(step, 0, 1) * Math.PI) ** 2, spot: calm ? .4 : 1, dim: mix(.25, 1, lit) });
    if (dt < .1) { if (dt > .045) { slow++; quick = 0; } else { quick++; if (quick > 30) slow = 0; } if (slow > 24 && scale > .4) { scale *= .82; slow = 0; size(); } }
    if (!calm) requestAnimationFrame(frame); else asleep = true;
  };
  function wake() { if (room && asleep) { asleep = false; requestAnimationFrame((t) => frame(t)); } }
  addEventListener('scroll', () => { place(); flat(); wake(); }, { passive: true });
  addEventListener('resize', () => { if (room) size(); setCrop(mid); place(); wake(); }); document.addEventListener('visibilitychange', wake);
  if (room) { load(P.leader).then(() => Object.values(P).forEach(load)); }
  if (room) size(); place(); setSplit(innerWidth > 600 ? .5 : .6); setCrop(mid); echo(); wake();
  if (!room) { line.style.cssText = 'color:#fff;font-size:min(9vw,130px);top:44%'; setInterval(() => direct(performance.now()), 300); }

  // The three app screens
  const tabs = all('[role=tab]');
  const pick = (i) => tabs.forEach((t, n) => { t.setAttribute('aria-selected', n === i); t.tabIndex = n === i ? 0 : -1; $('#p' + n).hidden = n !== i; });
  tabs.forEach((t, i) => { t.onclick = () => pick(i); t.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const n = (i + d + tabs.length) % tabs.length; pick(n); tabs[n].focus(); } }; });
  pick(0);
}
