/* Cat Block: screens, input, drawing and saving. Rules live in engine.js. */
(function () {
  const { Game, N, SHAPES, target, goalOf, planOf, formOf, hpOf, rc, at } = window.CatRules;
  const Vil = window.CatVillage;
  const VILLAGE = false; // the cat village is built but hidden for now: set to true to bring it back
  const Art = window.CatArt, Snd = window.CatAudio;
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const stage = $('#stage'), play = $('#play'), home = $('#home'), village = $('#village'), modal = $('#modal');
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

  // ---------- content ----------
  const POWERS = {
    shuffle: { name: 'Shuffle', price: 100, text: 'Swaps your blocks for 3 new ones' },
    bomb: { name: 'Bomb', price: 100, text: 'Clears a 3×3 area', aim: 'Pick the centre of the blast' },
    bolt: { name: 'Lightning', price: 100, text: 'Clears a whole column', aim: 'Pick a column to strike' },
    water: { name: 'Water', price: 100, text: 'Flows along a row, puts out fire', aim: 'Pick a row to flood' },
  };
  const MONSTERS = {
    ice: { name: 'Ice Monster', gift: 'bolt', good: ['bomb', 'bolt'], bad: 'water', at: 10, text: 'Its row and column are frozen. Clear the lines next to them to crack it.' },
    fire: { name: 'Fire Monster', gift: 'water', good: ['water'], bad: 'bomb', at: 20, text: 'You cannot place blocks on the burning cells next to it. Each level burns one more side.' },
    plant: { name: 'Plant Monster', gift: 'bomb', good: ['bomb', 'bolt'], bad: 'water', at: 30, text: 'It shoots vines along the diagonals, and nothing can be placed on them.' },
  };
  const MAXLIFE = 5, REGEN = 30 * 60 * 1000;

  // ---------- saving: this browser first, then the viewer's private record ----------
  const KEY = 'catblock.v1';
  const fresh = () => ({ level: 1, coins: 0, lives: MAXLIFE, lifeAt: 0, pw: { shuffle: 0, bomb: 0, bolt: 0, water: 0 }, village: {}, tier: 0, rescued: 0, music: true, sound: true, seen: {}, fails: null, run: null, ts: 0 });
  let S = fresh(), cloud = null, cloudTimer = 0;
  try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && o.level) S = Object.assign(fresh(), o); } catch (e) {}
  function save() {
    S.ts = Date.now();
    if (G && !G.over) { S.run = G.save(); S.run.mons.forEach((m) => { delete m.born; delete m.punch; delete m.shown; }); }
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
    if (cloud) { clearTimeout(cloudTimer); cloudTimer = setTimeout(pushCloud, 2500); }
  }
  const bootTs = S.ts;
  let pushing = false, adopt = null;
  async function pushCloud() {
    if (pushing) { cloudTimer = setTimeout(pushCloud, 1500); return; }
    pushing = true;
    try { await cloud.set({ json: JSON.stringify(S) }); } catch (e) {}
    pushing = false;
  }
  (async () => {
    try {
      const [db, user] = await Promise.all([window.claude?.use?.('db'), window.claude?.use?.('user')]);
      const id = db && user && (await user.id());
      if (!id) return;
      const doc = db.doc('data/users/' + id + '/save');
      const snap = await doc.get();
      if (snap.metadata && snap.metadata.fromCache && !snap.exists) return;
      if (snap.exists) {
        const o = JSON.parse(snap.data().json);
        if (o.ts > bootTs) { // played further on another device: take it over the next time the home screen is up
          adopt = () => { adopt = null; if (S.ts === bootTs || o.level > S.level) { S = Object.assign(fresh(), o); G = null; applySound(); syncHud(); } cloud = doc; };
          if (!home.hidden && modal.hidden) adopt();
          return;
        }
      }
      cloud = doc;
    } catch (e) {}
  })();

  function lives() { // 4.5: one life back every 30 minutes
    if (S.lives >= MAXLIFE) { S.lifeAt = 0; return S.lives; }
    if (!S.lifeAt) S.lifeAt = Date.now();
    const n = Math.floor((Date.now() - S.lifeAt) / REGEN);
    if (n > 0) { S.lives = Math.min(MAXLIFE, S.lives + n); S.lifeAt = S.lives >= MAXLIFE ? 0 : S.lifeAt + n * REGEN; save(); }
    return S.lives;
  }
  function loseLife() { lives(); if (S.lives >= MAXLIFE) S.lifeAt = Date.now(); S.lives = Math.max(0, S.lives - 1); }
  function clock() { const s = Math.max(0, Math.ceil((S.lifeAt + REGEN - Date.now()) / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }

  // ---------- layout: a 390 wide stage, 660 to 844 tall, scaled to fit ----------
  let scale = 1, H = 844, L = {}, dpr = 1, tiles = [], cellImg, frameImg;
  const board = $('#board'), bx = board.getContext('2d'), fx = $('#fx'), fxc = fx.getContext('2d');
  const PITCH = 43.5, X0 = 22, CELL = Art.CELL;
  function layout() {
    const w = innerWidth, h = innerHeight, framed = w > 500 || w / h > 0.8;
    // On a big screen the game runs inside a phone with a 393 x 852 screen. On a phone it fills the screen.
    const FULL = (852 * 390) / 393;
    let demo = 1;
    if (framed) { demo = Math.min(1, (h - 20) / 892, (w - 28) / 440); H = FULL; scale = (demo * 393) / 390; }
    else { H = Math.max(660, Math.min(FULL, (390 * h) / w)); scale = Math.min(w / 390, h / H) * 1.004; }
    document.body.classList.toggle('demo', framed);
    $('#rim').style.transform = $('#device').style.transform = `translate(-50%,-50%) scale(${demo})`;
    stage.style.height = H + 'px';
    stage.style.transform = `translate(${(-390 * scale) / 2}px,${(-H * scale) / 2}px) scale(${scale})`;
    const t = (H - 660) / 184, mix = (a, b) => a + (b - a) * t;
    L = { hud: mix(34, 74), goal: mix(74, 146), board: mix(133, 236), tray: mix(549, 672), pow: mix(12, 36), dock: mix(39, 64) };
    const v = (k, x) => stage.style.setProperty('--' + k, x + 'px');
    v('hud', L.hud - 22); v('goal', L.goal); v('pow', L.pow); v('homehud', mix(18, 58)); v('hint', (L.goal + 25));
    v('combo', L.board + 179); v('logo', mix(66, 132.5)); v('go', mix(424, 574));
    $('.ears').style.top = L.hud - 74 + 'px';
    $('.leaves').style.bottom = L.dock + 'px';
    $('.dock').style.height = L.dock + 'px';
    dpr = Math.min(3, (devicePixelRatio || 1) * scale); dpr = Math.max(1.25, dpr);
    for (const c of [board, fx]) { c.width = Math.round(390 * dpr); c.height = Math.round(H * dpr); }
    bx.setTransform(dpr, 0, 0, dpr, 0, 0); fxc.setTransform(dpr, 0, 0, dpr, 0, 0);
    tiles = Art.TILE.map((t, i) => (i ? Art.tile(i, dpr * 1.1) : null));
    makeFrame();
  }
  function makeFrame() {
    frameImg = document.createElement('canvas'); frameImg.width = 362 * dpr; frameImg.height = 362 * dpr;
    const x = frameImg.getContext('2d'); x.scale(dpr, dpr);
    x.fillStyle = '#ffffdf'; x.beginPath(); x.roundRect(2, 2, 358, 358, 18); x.fill();
    x.fillStyle = '#3d2864'; x.beginPath(); x.roundRect(6, 6, 350, 350, 14); x.fill();
    x.fillStyle = '#503d73';
    for (let i = 0; i < 64; i++) { const [r, c] = rc(i); x.beginPath(); x.roundRect(8 + c * PITCH, 8 + r * PITCH, CELL, CELL, 10); x.fill(); }
  }
  const cx = (c) => X0 + c * PITCH, cy = (r) => L.board + 6 + r * PITCH;
  const mid = (i) => { const [r, c] = rc(i); return [cx(c) + CELL / 2, cy(r) + CELL / 2]; };
  const slotX = (s) => 70 + s * 125;
  const pt = (e) => { const b = stage.getBoundingClientRect(); return [(e.clientX - b.left) / scale, (e.clientY - b.top) / scale]; };

  // ---------- game state on screen ----------
  let G = null, busy = false, aim = null, aimAt = -1, tut = null, drag = null, sel = null, cur = null, idle = 0, token = 0;
  const P = new Art.Particles(), Q = new Art.Particles();
  let pops = [], floats = [], sweeps = [], effects = [], land = new Map(), trayIn = [0, 0, 0], shake = 0, flash = null, shown = 0;
  const img = {};
  const face = (k, lv) => `img/${k}${lv > 1 ? '-' + lv : ''}.webp`; // each monster has one picture per level
  for (const k of ['ice', 'fire', 'plant']) for (const lv of [1, 2, 3]) { img[k + lv] = new Image(); img[k + lv].src = face(k, lv); }
  const svgImg = (s) => { const i = new Image(); i.src = 'data:image/svg+xml,' + encodeURIComponent(s.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="140" ')); return i; };
  for (const k in POWERS) { img['i' + k] = new Image(); img['i' + k].src = `img/i-${k}.webp`; } for (const k of ['coin', 'gift']) { img[k] = new Image(); img[k].src = `img/${k}.webp`; }
  img.kitten = new Image(); img.kitten.src = 'img/kitten.webp'; img.happy = [0, 1, 2, 3, 4].map((i) => svgImg(Vil.kitten(i)));
  for (const n of ['frame', 'cry', 'rank', 'rank-gold', 'coin', ...['coin', 'shuffle', 'bomb', 'bolt', 'water'].map((k) => 't-' + k), ...Object.keys(POWERS).map((k) => 'i-' + k)]) new Image().src = `img/${n}.webp`;
  const later = (ms, f) => { const t = token; setTimeout(() => t === token && f(), ms); };
  const now = () => performance.now() / 1000;
  const buzz = (n) => { try { navigator.vibrate && navigator.vibrate(n); } catch (e) {} };
  const say = (t) => { $('#say').textContent = t; };

  function show(which) {
    token++; busy = false; aim = null; drag = null; sel = null; pops = []; floats = []; sweeps = []; effects = []; P.a = []; land.clear(); flash = null; shake = 0;
    if (which === 'play') Q.a = [];
    home.hidden = which !== 'home'; play.hidden = which !== 'play'; village.hidden = which !== 'village';
    $('#combo').innerHTML = ''; $('#banner').innerHTML = ''; hint(); syncHud(); danger = 0; Snd.tense(0);
  }
  function goHome() { if (tut) { tut = null; coach(); } if (G && !G.over) save(); closeModal(); show('home'); if (adopt) adopt(); Snd.mood('home'); $('#go').focus({ preventScroll: true }); }

  function syncHud() {
    const n = lives();
    $$('[data-lives]').forEach((e) => (e.textContent = n));
    $$('[data-timer]').forEach((e) => { e.hidden = n >= MAXLIFE; e.textContent = clock(); });
    $$('[data-coins]').forEach((e) => (e.textContent = S.coins));
    $('[data-level]').textContent = 'Level ' + S.level;
    $('#vilnew').hidden = !Vil.LIST.some((l) => (S.village[l.id] || 0) < 3 && S.coins >= l.cost[S.village[l.id] || 0]);
    if (!village.hidden) drawVillage();
    $('#powers').innerHTML === '' && ($('#powers').innerHTML = Object.keys(POWERS).map((k) => `<button class="pw" data-pw="${k}">${Art.pic('b-' + k)}<i></i></button>`).join(''));
    for (const b of $$('.pw')) {
      const k = b.dataset.pw, n = S.pw[k], i = $('i', b);
      i.textContent = n || '+'; i.className = n ? '' : 'none';
      b.setAttribute('aria-label', `${POWERS[k].name}, ${n} left`);
      b.classList.toggle('on', aim === k); b.classList.toggle('nudge', !!lesson() && lesson().power === k && !aim);
    }
    if (G) {
      $('#rank').innerHTML = Art.pic('rank-gold') + `<b>${G.level}</b>`;
      setScore(shown);
    }
  }
  function setScore(v) {
    shown = v;
    const g = G.goal, u = Math.min(1, v / g.need), src = g.type === 'rescue' ? 'img/kitten.webp' : g.type === 'hunt' ? face((G.mons[0] || { t: G.level === 20 ? 'fire' : G.level === 30 ? 'plant' : 'ice' }).t, 1) : 'img/gift.webp';
    if ($('#gift').getAttribute('src') !== src) $('#gift').src = src;
    $('#fill').style.transform = `scaleX(${u})`;
    $('#score').textContent = `${v} / ${g.need}`;
    $('#gift').classList.toggle('near', u > 0.8 && u < 1);
  }
  let scoreTimer = 0;
  function countTo(v, delay = 0) {
    const run = () => {
      clearInterval(scoreTimer);
      const from = shown, t0 = now(), g = G;
      scoreTimer = setInterval(() => { if (g !== G) return clearInterval(scoreTimer); const u = Math.min(1, (now() - t0) / 0.5); setScore(Math.round(from + (v - from) * u)); if (u === 1) clearInterval(scoreTimer); }, 33);
    };
    delay ? later(delay, run) : run();
  }
  function hint(text, btn, act) {
    const h = $('#hint');
    h.hidden = !text; h.innerHTML = '';
    if (!text) return;
    const s = document.createElement('span'); s.textContent = text; h.append(s);
    if (btn) { const b = document.createElement('button'); b.textContent = btn; b.onclick = act; h.append(b); }
  }
  let toastT;
  function toast(t) { const e = $('#toast'); e.hidden = true; void e.offsetWidth; e.textContent = t; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (e.hidden = true), 2100); }

  // ---------- starting a level ----------
  function start(force) {
    if (!force && S.run && S.run.level === S.level && !S.run.over) {
      G = Game.load(S.run); G.mons.forEach((m) => { delete m.born; delete m.punch; delete m.shown; }); enter(); return;
    }
    if (lives() < 1) return livesModal();
    G = new Game(S.level); const k = guideFor(G);
    if (k !== null) { setGuide(k); return runGuide(true); }
    save(); enter(true);
  }
  function enter(isNew) {
    if (G.guide) return runGuide();
    closeModal(); show('play'); shown = G.progress(); syncHud();
    trayIn = [0, 1, 2].map((i) => now() + 0.25 + i * 0.1);
    if (isNew) { Snd.play('shuffle'); G.mons.forEach((m, i) => { m.born = now() + 0.5 + i * 0.3; later(500 + i * 300, () => { Snd.play(m.t); burstAt(m.i, m.t); }); }); }
    Snd.mood(G.mons.length ? 'monster' : 'play');
    say(`Level ${G.level}. ${goalText()}.`);
    if (isNew) banner();
    idle = now(); gauge();
    later(isNew ? 2300 : 1500, mixTip);
    if (stronger() || timed()) { busy = true; later(isNew ? 1300 : 400, () => { busy = false; strongerModal(); }); }
    else later(1300, checkStuck);
  }

  const goalText = (g = G.goal) => (g.type === 'rescue' ? `Free ${g.need} kittens` : g.type === 'hunt' ? `Tame ${g.need} monsters` : `Reach ${g.need} points`);
  const goalPic = () => (G.goal.type === 'rescue' ? 'img/kitten.webp' : G.goal.type === 'hunt' ? face(G.mons[0].t, G.mons[0].lv) : 'img/gift.webp');
  const MOODS = { rest: 'Take it easy', mix: 'A monster holds 2 of them!', timer: 'They grow if you wait', twist: 'Two at once!', finale: 'Chapter finale!' };
  function banner() { $('#banner').innerHTML = `<div><img src="${goalPic()}" alt=""><b>${goalText()}${MOODS[G.tag] ? `<small>${MOODS[G.tag]}</small>` : ''}</b></div>`; later(2000, () => ($('#banner').innerHTML = '')); }
  // Fire next to another monster: explained once, the first time it happens
  function mixTip() {
    if (S.seen.mix || !G || G.over || tut) return;
    if (!modal.hidden || !$('#coach').hidden) return later(900, mixTip);
    const f = G.mons.find((m) => m.t === 'fire'), o = f && G.mons.find((m) => m !== f && Math.max(...rc(m.i).map((v, k) => Math.abs(v - rc(f.i)[k]))) < 3);
    if (!o) return;
    S.seen.mix = 1; save(); bye(o.t === 'ice' ? 'Fire is next to Ice! Clear a line beside the fire: it flares up and melts the ice.' : 'Fire is next to a Plant! Clear a line beside the fire: it flares up and burns the plant.', 5600);
  }
  function bye(t, ms = 3800) { const c = $('#coach'); c.className = 'coach bye'; c.style.animationDuration = ms + 'ms'; c.innerHTML = ''; c.textContent = t; c.hidden = false; say(t); later(ms, coach); }

  // ---------- input ----------
  play.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button') || !modal.hidden || busy || !G || G.over || drag || !e.isPrimary) return;
    const [x, y] = pt(e); idle = now(); cur = null;
    const cell = cellAt(x, y);
    if (lesson() && lesson().tap) { if (cell === at(...lesson().goal)) tapMonster(); return; }
    if (aim) { aimAt = cell; if (cell < 0 && !tut) { aim = null; hint(); syncHud(); } capture(e); return; }
    if (y > L.tray - 58 && y < L.tray + 52) {
      const s = Math.max(0, Math.min(2, Math.round((x - 70) / 125)));
      if (G.tray[s]) { drag = { s, x, y, sx: x, sy: y, lift: e.pointerType === 'mouse' ? 0 : 62, t0: now(), moved: false }; sel = null; Snd.play('pick'); buzz(8); capture(e); }
      return;
    }
    if (cell >= 0) {
      if (sel !== null && G.tray[sel]) { const spot = snap(G.tray[sel], ...mid(cell), 1.6); if (spot) return drop(sel, ...spot); Snd.play('back'); return; }
      const m = G.mon(cell); if (m && !tut) monsterModal(m.t, m.lv, m.hold);
    }
  });
  function capture(e) { try { play.setPointerCapture(e.pointerId); } catch (_) {} }
  play.addEventListener('pointermove', (e) => {
    if (!e.isPrimary) return;
    const [x, y] = pt(e);
    if (aim) { if (e.buttons || e.pointerType === 'mouse') aimAt = cellAt(x, y); return; }
    if (!drag) return;
    drag.x = x; drag.y = y;
    if (Math.hypot(x - drag.sx, y - drag.sy) > 7) drag.moved = true;
    const z = target_(); const key = z ? z.join() : '';
    if (key !== drag.key) { drag.key = key; if (z) buzz(4); }
  });
  function finish(e) {
    if (!e.isPrimary) return;
    if (aim) { if (aimAt >= 0 && e.type === 'pointerup') fire(aimAt); return; }
    if (!drag) return;
    const d = drag, spot = e.type === 'pointerup' ? target_() : null; drag = null;
    if (!d.moved) { sel = d.s; hint('Now tap a cell on the grid, or drag the block', null); later(2600, () => { if (sel !== null && !aim) hint(); }); return; }
    if (spot) return drop(d.s, ...spot);
    Snd.play('back'); trayIn[d.s] = now() - 0.12;
  }
  play.addEventListener('pointerup', finish); play.addEventListener('pointercancel', finish);
  function cellAt(x, y) { const c = Math.floor((x - X0 + 1) / PITCH), r = Math.floor((y - L.board - 5) / PITCH); return at(r, c); }
  const size = (p) => { const s = SHAPES[p.s]; return [Math.max(...s.map((a) => a[0])) + 1, Math.max(...s.map((a) => a[1])) + 1]; };
  // Nearest valid spot for a block whose middle is at x, y
  function snap(p, x, y, reach = 0.95) {
    const les = lesson(); if (les) { const [h, w] = size(p), [r, c] = les.goal; return les.piece && Math.hypot(x - cx(c) - (w * PITCH) / 2, y - cy(r) - (h * PITCH) / 2) < 75 ? [r, c] : null; }
    const [h, w] = size(p), z = G.zones();
    const fr = (y - (h * PITCH) / 2 - L.board - 6) / PITCH, fc = (x - (w * PITCH) / 2 - X0) / PITCH;
    let best = null, bd = reach;
    for (let r = Math.floor(fr) - 1; r < fr + 2; r++) for (let c = Math.floor(fc) - 1; c < fc + 2; c++) { const d = Math.hypot(r - fr, c - fc); if (d < bd && G.fits(p, r, c, z)) { bd = d; best = [r, c]; } }
    return best;
  }
  function target_() { return drag && drag.moved ? snap(G.tray[drag.s], drag.x, drag.y - drag.lift - liftH(drag)) : null; }
  const liftH = (d) => (d.lift ? (size(G.tray[d.s])[0] * PITCH) / 2 - 20 : 0);

  document.addEventListener('keydown', (e) => {
    document.body.classList.add('kbd');
    if (e.key === 'Escape') { if (!$('#ad').hidden) return; if (!modal.hidden) { const x = $('.x', modal); if (x) x.click(); return; } if (aim) { aim = null; hint(); syncHud(); } cur = null; return; }
    if (!modal.hidden) { if (e.key === 'Tab') trap(e); return; }
    if (play.hidden || busy || !G || G.over) return;
    if (lesson() && lesson().power === 'shuffle') return;
    if ('123'.includes(e.key) && G.tray[e.key - 1]) { cur = { s: e.key - 1, r: 3, c: 3 }; aim = null; Snd.unlock(); Snd.play('pick'); e.preventDefault(); return; }
    const mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if (lesson() && lesson().tap && (e.key === 'Enter' || e.key === ' ') && !e.target.closest('button')) { e.preventDefault(); return tapMonster(); }
    if (aim) {
      if (aimAt < 0) aimAt = 27;
      if (mv) { const [r, c] = rc(aimAt), k = at(r + mv[0], c + mv[1]); if (k >= 0) aimAt = k; e.preventDefault(); }
      else if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); fire(aimAt); }
      return;
    }
    if (!cur) return;
    const p = G.tray[cur.s]; if (!p) { cur = null; return; }
    const [h, w] = size(p);
    if (mv) { cur.r = Math.max(0, Math.min(N - h, cur.r + mv[0])); cur.c = Math.max(0, Math.min(N - w, cur.c + mv[1])); e.preventDefault(); }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); const g = lesson() && lesson().goal; if (G.fits(p, cur.r, cur.c) && (!g || (g[0] === cur.r && g[1] === cur.c))) { const c = cur; cur = null; drop(c.s, c.r, c.c); } else Snd.play('back'); }
  });
  document.addEventListener('pointerdown', () => { document.body.classList.remove('kbd'); Snd.unlock(); }, true);
  document.addEventListener('click', () => Snd.unlock(), true);

  // ---------- turns ----------
  function drop(s, r, c) {
    sel = null; hint();
    const color = G.tray[s].c, ev = G.place(s, r, c);
    if (!ev) return;
    const t = now();
    ev.cells.forEach((k, i) => land.set(k, t + i * 0.012));
    Snd.play('drop', ev.placed); buzz(12);
    for (const k of ev.cells) { const [x, y] = mid(k); P.burst(calm.matches ? 0 : 2, (_, a) => ({ x, y: y + 14, vx: Math.cos(a) * 60, vy: -30 - Math.random() * 40, g: 200, s: 4, life: 0.45, k: 'chip', c: Art.TILE[color].top })); }
    const [mx, my] = mid(ev.cells[Math.floor(ev.cells.length / 2)]);
    if (!ev.pts) floats.push({ x: mx, y: my - 10, t0: t, text: '+' + ev.placed, s: 22, c: '#ffffdf' });
    say(ev.pts ? `Cleared for ${ev.pts} points${ev.chain > 1 ? `, combo ${ev.chain}` : ''}. Score ${G.score}.` : `Placed. Score ${G.score}.`);
    if (ev.cleared.length) clearFx(ev, r, c); else if (G.goal.type === 'score') countTo(G.score);
    aftermath(ev, ev.cleared.length ? 0.22 : 0); gauge(); if (ev.chain === 2) later(1700, comboTip);
    if (tut) { if (lesson().frozen) { const m = G.mons[0], [x, y] = mid(m.i); later(260, () => { m.punch = now(); Snd.play('immune'); burstAt(m.i, 'ice'); floats.push({ x: x - 70, y: y - 24, t0: now(), text: 'Frozen!', s: 30, c: '#c9f6ff', life: 1.2 }); }); }
      ev.evolved.length = 0; G.clearTray(); return stepDone(1400); }
    if (ev.dealt) { trayIn = [0, 1, 2].map((i) => t + 0.2 + i * 0.09); later(200, () => Snd.play('shuffle')); }
    ev.evolved.forEach((m) => (m.shown = m.lv - 1));
    ev.evolved.forEach((m, i) => later(420 + i * 350, () => evolveFx(m)));
    save();
    if (ev.win) return win();
    later(ev.cleared.length ? 800 : 380, checkStuck);
  }

  // The rim of the board glows red and a heartbeat joins the music as places run out
  let danger = 0;
  function gauge() { danger = tut || !G || G.over ? 0 : G.danger(); Snd.tense(danger); }
  function comboTip() {
    if (S.seen.combo || !G || G.over || tut || !$('#coach').hidden) return;
    S.seen.combo = 1; save(); bye('Combo! Clear again within 2 blocks to keep it going. A combo hits monsters harder, and X3 frees a kitten.', 5600);
  }

  const edge = (x) => Math.max(98, Math.min(292, x));
  const callout = (i, text, c, s = 27, d = 0) => floats.push({ x: edge(mid(i)[0]), y: Math.max(L.board + 34, mid(i)[1] - 20), t0: now() + d, text, s, c, life: 1.25 });
  // Everything a turn or an item did to kittens and monsters
  function aftermath(ev, d) {
    const t = now();
    ev.freed.forEach((i, n) => {
      const [x, y] = mid(i), at0 = t + d + n * 0.12;
      effects.push({ k: 'cat', x, y, im: img.happy[Math.floor(Math.random() * 5)], t0: at0, life: 1.15 }, { k: 'ring', x, y, c: '#ffe38a', t0: at0, life: 0.5, R: 60 });
      later((d + n * 0.12) * 1000, () => { Snd.play('free'); if (ev.freed[n - 1] !== i) callout(i, (ev.lured || []).includes(i) ? 'Combo rescue!' : 'Free!', '#ffd95e'); P.burst(calm.matches ? 0 : 10, (_, a, r) => ({ x, y, vx: Math.cos(a) * (50 + r * 110), vy: Math.sin(a) * (50 + r * 110), drag: 0.94, s: 5 + r * 4, life: 0.8, k: 'paw', c: '#ffe38a' })); });
    });
    (ev.opened || []).forEach((i) => {
      const [x, y] = mid(i), item = Math.random() < 0.4 ? Object.keys(POWERS)[Math.floor(Math.random() * 4)] : null, c = 30;
      if (item) S.pw[item]++; else S.coins += c;
      effects.push({ k: 'gift', x, y, item, t0: t + d, life: 1.7 }); later(d * 1000 + 250, () => { Snd.play('coin'); Snd.play('poof'); burstAt(i, 'plant', 18); callout(i, item ? `${POWERS[item].name}!` : `+${c} coins`, '#ffd95e', 28, 0.1); syncHud(); });
    });
    (ev.hurt || []).forEach((m) => later(d * 1000 + 160, () => { m.punch = now(); Snd.play('immune'); burstAt(m.i, m.t, 16); callout(m.i, ev.combo ? 'Combo hit!' : m.hp === 1 ? 'One more!' : 'Hit!', ev.combo ? '#ffd95e' : '#ffffdf', ev.combo ? 28 : 25); }));
    (ev.tamed || []).forEach((m) => { effects.push({ k: 'hold', m, t0: t, life: d + 0.2 }); later(d * 1000 + 200, () => { goneFx(m, 'Tamed!'); effects.push({ k: 'ring', x: mid(m.i)[0], y: mid(m.i)[1], c: '#ffe6a0', t0: now(), life: 0.6, R: 120 }); shake = calm.matches ? 0 : 12; }); });
    (ev.boom || []).forEach((x) => pops.push({ i: x.i, c: x.c, t0: t + d + 0.24, hit: false }));
    ev.burned.forEach(({ m, by, gone }, n) => {
      if (gone) effects.push({ k: 'hold', m: { ...m, shown: m.lv }, t0: t, life: d + 0.55 }); else m.shown = m.lv + 1;
      later(d * 1000 + 520 + n * 200, () => {
        const [x, y] = mid(by.i), [a, b] = mid(m.i); Snd.play('fire'); burstAt(by.i, 'fire', 30); effects.push({ k: 'ring', x, y, c: '#ff9a3d', t0: now(), life: 0.7, R: 120 });
        P.burst(calm.matches ? 0 : 16, () => ({ k: 'spark', c: '#ffb347', s: 4, x, y, mx: (x + a) / 2 + (Math.random() - 0.5) * 60, my: Math.min(y, b) - 30, to: [a, b], life: 0.35 + Math.random() * 0.2 }));
        if (gone) goneFx(m, m.t === 'ice' ? 'Melted!' : 'Burned!'); else { delete m.shown; m.punch = now(); Snd.play('ice'); burstAt(m.i, 'ice', 24); callout(m.i, 'Melting!', '#c9f6ff'); }
      });
    });
    ev.came.forEach((m, n) => { m.born = t + d + 1.1 + n * 0.35; later((d + 1.1 + n * 0.35) * 1000, () => { Snd.play(m.t); burstAt(m.i, m.t, 30); callout(m.i, G.tag === 'ambush' ? 'Ambush!' : 'Another one!', '#ffb3a0', G.tag === 'ambush' ? 32 : 24, 0.15); if (G.tag === 'ambush') shake = calm.matches ? 0 : 12; syncHud(); }); });
    if (ev.freed.length || G.goal.type === 'hunt') countTo(G.progress(), d * 1000 + 900);
    if (ev.came.length || (ev.tamed || []).length) later(400, () => Snd.mood(G.mons.length ? 'monster' : 'play'));
  }
  function goneFx(m, word) { burstAt(m.i, m.t, 40); effects.push({ k: 'gone', m: { ...m, shown: m.shown || m.lv }, t0: now(), life: 0.7 }); Snd.play(m.t); later(150, () => Snd.play('poof')); callout(m.i, word, '#ffd95e', 30, 0.1); }

  function clearFx(ev, r0, c0) {
    const t = now(), n = ev.lines.rows.length + ev.lines.cols.length;
    Snd.play('clear', n, ev.chain); buzz(n > 1 ? [20, 30, 30] : 22);
    for (const x of ev.cleared) {
      const [r, c] = rc(x.i), d = (Math.abs(r - r0) + Math.abs(c - c0)) * 0.028;
      pops.push({ i: x.i, c: x.c, t0: t + d, hit: false });
    }
    ev.lines.rows.forEach((r) => sweeps.push({ row: r, t0: t })); ev.lines.cols.forEach((c) => sweeps.push({ col: c, t0: t }));
    shake = calm.matches ? 0 : Math.min(11, 2 + n * 2 + ev.chain);
    const [fxx, fyy] = mid(at(r0, c0));
    floats.push({ x: Math.max(70, Math.min(320, fxx)), y: Math.max(L.board + 50, fyy), t0: t + 0.12, text: '+' + ev.pts, s: 30 + Math.min(20, n * 4 + ev.chain * 2), c: '#ffd95e', life: 1.1 });
    // Points fly to the progress bar
    const gx = 60 + 280 * Math.min(1, G.score / G.goal.need), m = calm.matches || G.goal.type !== 'score' ? 0 : Math.min(16, ev.cleared.length);
    for (let i = 0; i < m; i++) { const [x, y] = mid(ev.cleared[i].i); P.add({ k: 'spark', c: '#ffdf7a', s: 3.4, x, y, mx: x + (Math.random() - 0.5) * 200, my: y - 60, to: [gx, L.goal + 25], life: 0.55 + i * 0.03, t: -0.15 - i * 0.02, done: () => i % 2 || Snd.play('orb', i / 2) }); }
    if (G.goal.type === 'score') later(520, () => { const k = $('.track'); k.classList.add('hot'); later(180, () => k.classList.remove('hot')); });
    if (G.goal.type === 'score') countTo(G.score, 480);
    if (ev.chain > 1 || n > 1) comboText(ev.chain > 1 ? ['COMBO', 'X' + ev.chain] : ['COMBO', n + ' LINES']);
  }
  function comboText(lines) {
    const e = $('#combo'); let k = 0;
    e.innerHTML = '<div class="soft">' + lines.map((l) => '<div>' + [...l].map((ch) => `<span style="animation-delay:${k++ * 28}ms">${ch === ' ' ? '&nbsp;' : ch}</span>`).join('') + '</div>').join('') + '</div>';
    const id = (comboText.id = (comboText.id || 0) + 1);
    later(1650, () => { if (id === comboText.id) e.innerHTML = ''; });
  }
  const KIT = {
    ice: () => ({ k: Math.random() < 0.7 ? 'shard' : 'star', c: ['#dffbff', '#a5e8f7', '#6bbbe0'][Math.floor(Math.random() * 3)] }),
    fire: () => ({ k: 'spark', c: ['#ffd36b', '#ff9a3d', '#f0642f'][Math.floor(Math.random() * 3)], g: -120 }),
    plant: () => ({ k: Math.random() < 0.75 ? 'leaf' : 'petal', c: ['#b9db74', '#6fa35f', '#f5a7ad'][Math.floor(Math.random() * 3)] }),
  };
  function burstAt(i, kind, n = 26) { if (calm.matches) n = 6; const [x, y] = mid(i); P.burst(n, (_, a, r) => Object.assign({ x, y, vx: Math.cos(a) * (60 + r * 170), vy: Math.sin(a) * (60 + r * 170), drag: 0.94, s: 4 + r * 6, life: 0.5 + r * 0.6 }, KIT[kind]())); }
  function evolveFx(m) {
    if (!m.shown) m.shown = m.lv - 1;
    later(230, () => { delete m.shown; m.punch = now(); burstAt(m.i, m.t, 20); }); // swells in its old shape, then bursts into the new one
    m.punch = now(); Snd.play('evolve'); Snd.play(m.t); burstAt(m.i, m.t, 34); buzz([30, 40, 30]);
    const [x, y] = mid(m.i);
    effects.push({ k: 'ring', x, y, c: { ice: '#bdf3ff', fire: '#ffb04d', plant: '#c9ec7c' }[m.t], t0: now(), life: 0.7, R: 110 });
    floats.push({ x: Math.max(75, Math.min(315, x)), y: y - 26, t0: now(), text: m.lv === 3 ? 'Level 3!' : 'Level up!', s: 26, c: '#ff8d7a', life: 1.3 });
    say(`${MONSTERS[m.t].name} grew to level ${m.lv}.`);
    if (m.lv === 3 && !S.seen.lv3) { S.seen.lv3 = 1; later(900, () => toast('Level 3: items no longer work. Only lines hurt it!')); }
  }

  // 4.4 None of the blocks fits any more: the round is lost, power-ups or not
  function checkStuck() {
    if (tut || !G || G.over || busy || play.hidden || !modal.hidden) return;
    if (!G.canMove()) lose();
  }

  // ---------- power-ups ----------
  $('#powers').addEventListener('click', (e) => {
    const b = e.target.closest('.pw'); if (!b || busy || !G || G.over) return;
    const k = b.dataset.pw; Snd.play('tap'); idle = now();
    if (tut) { if (!lesson() || lesson().power !== k) return; if (k !== 'shuffle') { aim = aim ? null : k; aimAt = -1; return syncHud(); } }
    if (aim === k) { aim = null; hint(); syncHud(); checkStuck(); return; }
    if (!S.pw[k]) return shopModal();
    if (k === 'shuffle') {
      G.use('shuffle'); S.pw.shuffle--; trayIn = [0, 1, 2].map((i) => now() + i * 0.09); hint(); Snd.play('shuffle'); gauge();
      for (let s = 0; s < 3; s++) P.burst(calm.matches ? 0 : 8, (_, a, r) => ({ x: slotX(s), y: L.tray, vx: Math.cos(a) * 130, vy: Math.sin(a) * 130, drag: 0.92, s: 5, life: 0.5, k: 'star', c: '#ffe38a' }));
      save(); if (tut) stepDone(700); else later(400, checkStuck); syncHud(); return;
    }
    if (k === 'water' && !G.mons.length) return toast('Water only affects monsters, and there are none here. Save it for the Fire Monster.');
    aim = k; aimAt = -1; sel = null; cur = null; hint(POWERS[k].aim, 'Cancel', () => { aim = null; hint(); syncHud(); checkStuck(); }); syncHud();
  });
  function fire(i) {
    if (tut) { const g = lesson() && lesson().goal; if (!g || !Game.area(aim, i).includes(at(...g))) { aimAt = -1; return Snd.play('back'); } i = at(...g); tut.hot = true; G.guide.n = tut.n + 1; }
    const k = aim, area = Game.area(k, i);
    const z = G.zones();
    const useful = k === 'water' ? area.some((c) => G.mon(c) || z.get(c) === 'vine') : area.some((c) => G.grid[c] || (G.mon(c) && (k === 'bomb' || G.mon(c).t !== 'fire')) || G.vines.includes(c));
    if (!useful) { aimAt = -1; Snd.play('back'); return toast(k === 'water' ? 'No monster in that row' : 'Nothing to clear there'); }
    aim = null; aimAt = -1; hint(); busy = true;
    S.pw[k]--; $$('.pw').forEach((b) => b.classList.remove('nudge')); syncHud();
    const [x, y] = mid(i), t = now(); let wait = 120;
    Snd.play(k === 'bolt' ? 'bolt' : k);
    if (k === 'bomb') { effects.push({ k: 'ring', x, y, c: '#ffe6a0', t0: t, life: 0.6, R: 150 }, { k: 'ball', x, y, t0: t, life: 0.35 }); shake = calm.matches ? 0 : 16; buzz([40, 30, 60]); P.burst(calm.matches ? 6 : 34, (_, a, r) => ({ x, y, vx: Math.cos(a) * (60 + r * 260), vy: Math.sin(a) * (60 + r * 260), drag: 0.92, s: 5 + r * 9, life: 0.6 + r * 0.5, k: r > 0.55 ? 'smoke' : 'spark', c: r > 0.55 ? '#6b4f78' : '#ffb347' })); }
    if (k === 'bolt') { effects.push({ k: 'bolt', x, t0: t, life: 0.5 }); flash = { t0: t, c: '#fff8c9' }; shake = calm.matches ? 0 : 12; buzz([20, 20, 50]); }
    if (k === 'water') { effects.push({ k: 'water', y, t0: t, life: 1.05 }); wait = 480; }
    later(wait, () => {
      const before = G.mons.slice(), ev = G.use(k, i);
      ev.cleared.forEach((c) => pops.push({ i: c.i, c: c.c, t0: now() + Math.random() * 0.08, hit: false }));
      ev.gone.forEach((m) => goneFx(m, 'Tamed!'));
      aftermath(ev, 0);
      ev.hit.forEach((m) => { m.punch = now(); Snd.play('ice'); burstAt(m.i, 'ice'); floats.push({ x: Math.max(80, Math.min(310, mid(m.i)[0])), y: mid(m.i)[1] - 20, t0: now(), text: 'Ice cracked!', s: 25, c: '#c9f6ff', life: 1.2 }); });
      ev.evolved.forEach((m) => evolveFx(m));
      ev.immune.forEach((m) => { m.punch = now(); Snd.play('immune'); floats.push({ x: Math.max(80, Math.min(310, mid(m.i)[0])), y: mid(m.i)[1] - 20, t0: now(), text: 'Immune!', s: 25, c: '#ffffdf', life: 1.1 }); });
      ev.healed.forEach((m) => { m.punch = now(); Snd.play('evolve'); burstAt(m.i, m.t, 20); callout(m.i, 'Healed!', '#ff9f9f', 26); });
      if (ev.spread && ev.spread.length) { Snd.play('plant'); ev.spread.forEach((c) => land.set(c, now())); toast('Water made the vines spread!'); }
      Snd.mood(G.mons.length ? 'monster' : 'play'); gauge();
      save();
      if (!tut && G.won()) { G.over = true; return win(); }
      later(tut ? 1100 : 650, () => { busy = false; tut ? showStep() : checkStuck(); });
    });
  }

  // ---------- win and lose ----------
  function win() {
    busy = true; hint(); gauge(); S.fails = null;
    const lv = G.level, mile = lv % 10 === 0, coins = mile ? 150 : 100;           // 5.3
    const next = Object.values(MONSTERS).find((m) => m.at === lv + 1);              // a new kind is next: hand over what beats it
    const gift = lv === 1 ? 'shuffle' : next ? next.gift : mile ? Object.keys(POWERS)[Math.floor(Math.random() * 4)] : null;
    S.coins += coins; if (gift) S.pw[gift]++;
    const kits = G.goal.type === 'rescue' ? G.goal.got : 0; S.rescued += kits;
    S.level = lv + 1; S.run = null; save();
    later(kits || G.goal.type === 'hunt' ? 1500 : 900, () => {
      $('#gift').classList.remove('near'); $('#gift').classList.add('pop'); later(600, () => $('#gift').classList.remove('pop'));
      const t = now();
      G.grid.forEach((c, i) => { if (c) { pops.push({ i, c, t0: t + (7 - rc(i)[0]) * 0.06 + rc(i)[1] * 0.015, hit: false }); G.grid[i] = 0; } });
      G.mons.forEach((m) => effects.push({ k: 'gone', m, t0: t, life: 0.7 })); G.mons = []; G.vines = []; G.tray = [null, null, null];
      Snd.play('win'); buzz([30, 40, 30, 40, 80]); confetti();
    });
    later(kits || G.goal.type === 'hunt' ? 2600 : 1900, () => completeModal(lv, coins, gift, next, kits));
  }
  function confetti() {
    if (calm.matches) return;
    const cs = ['#e0a846', '#b888b8', '#ff9fbf', '#4ccfff', '#ffffdf', '#ddd036'];
    for (const sx of [20, 370]) Q.burst(55, (i, a, r) => ({ x: sx, y: H * 0.62, vx: (sx < 200 ? 1 : -1) * (60 + r * 330), vy: -330 - Math.random() * 420, g: 520, drag: 0.985, s: 5 + r * 5, life: 1.8 + r * 1.4, k: ['petal', 'paw', 'star', 'chip'][i % 4], c: cs[i % 6] }));
  }
  let aid = null;
  function lose() {
    if (!G || G.over) return;
    G.over = true; busy = true; loseLife(); S.run = null; gauge();
    // Three losses on the same level: hand over the item that helps most here
    S.fails = { lv: G.level, n: S.fails && S.fails.lv === G.level ? S.fails.n + 1 : 1 }; aid = null;
    if (S.fails.n >= 3) { const m = G.mons.find((q) => q.lv < 3); aid = m ? MONSTERS[m.t].gift : G.mons.length ? 'shuffle' : 'bomb'; S.pw[aid]++; S.fails = null; }
    save();
    $$('.pw').forEach((b) => b.classList.remove('nudge'));
    Snd.play('lose'); shake = calm.matches ? 0 : 6;
    later(650, loseModal);
  }

  // ---------- dialogs ----------
  let lastFocus = null;
  // The supplied cat frame, with only its straight middle stretched to the height a dialog needs
  const frameArt = new Image(); frameArt.src = 'img/frame.webp';
  function furry(h) {
    const c = document.createElement('canvas'), HH = Math.round(h * 2), top = 510, low = 340; c.className = 'fur'; c.width = 704; c.height = HH;
    const paint = () => { const x = c.getContext('2d'); x.drawImage(frameArt, 0, 0, 704, top, 0, 0, 704, top); x.drawImage(frameArt, 0, top, 704, 1180 - top - low, 0, top, 704, HH - top - low); x.drawImage(frameArt, 0, 1180 - low, 704, low, 0, HH - low, 704, low); };
    frameArt.complete ? paint() : (frameArt.onload = paint);
    return c;
  }
  function fitModal() { const c = $('.cat', modal); if (!c) return; c.style.zoom = 1; const f = Math.min(1, (H - (document.body.classList.contains('demo') ? 110 : 30)) / c.offsetHeight); c.style.zoom = f < 1 ? f : ''; }
  function openModal(html, close, opt = {}) {
    if (modal.hidden) lastFocus = document.activeElement;
    aim = null; drag = null; if (play.hidden) Q.a = []; $('#toast').hidden = true;
    modal.hidden = false; stage.classList.add('dim');
    modal.innerHTML = `<div class="cat" role="dialog" aria-modal="true" ${opt.soft ? 'data-soft' : ''}>${close ? `<button class="x" aria-label="${opt.label || 'Close'}">${Art.pic('close')}</button>` : ''}${html}</div>`;
    const cat = $('.cat', modal);
    if (opt.tall) cat.style.minHeight = '590px';
    if (opt.cls) cat.classList.add(opt.cls);
    cat.prepend(furry(cat.offsetHeight));
    fitModal();
    const t = $('h2', cat); if (t) { t.id = 'mt'; cat.setAttribute('aria-labelledby', 'mt'); }
    if (close) $('.x', cat).onclick = () => { Snd.play('tap'); close(); };
    const f = $('.btn', cat) || $('button', cat); if (f) f.focus({ preventScroll: true });
    home.inert = play.inert = village.inert = true;
  }
  function closeModal() { modal.hidden = true; stage.classList.remove('dim'); modal.innerHTML = ''; home.inert = play.inert = village.inert = false; if (lastFocus && lastFocus.isConnected) lastFocus.focus({ preventScroll: true }); lastFocus = null; idle = now(); }
  function trap(e) { const f = $$('button:not(:disabled)', modal); if (!f.length) return; const i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { f[f.length - 1].focus(); e.preventDefault(); } else if (!e.shiftKey && i === f.length - 1) { f[0].focus(); e.preventDefault(); } }
  const on = (sel, f) => { const b = $(sel, modal); if (b) b.onclick = (e) => { Snd.play('tap'); f(e, b); }; };
  const dismiss = () => { closeModal(); syncHud(); if (!play.hidden) checkStuck(); };

  // A line about the next level, to look forward to it. Ambushes stay secret.
  function HOOK(n) {
    if (n < 10) return '';
    const p = planOf(n, () => 0), m = p.mons[0];
    return { debut: m && m[1] > 1 ? `Something stronger is waiting on level ${n}...` : '', twist: 'Next: two monsters at once!', finale: 'Next: the chapter finale!', mix: 'Next: a monster holds kittens!', timer: 'Next: beat the clock!' }[p.tag] || '';
  }
  function completeModal(lv, coins, gift, next, kits) {
    const tip = next ? `${POWERS[gift].name} beats the ${next.name} on the next level!` : lv === 1 ? 'Your first Shuffle! Try it on the next level.' : HOOK(lv + 1) || (kits ? `You freed ${kits} kittens!` : '') ? HOOK(lv + 1) || `You freed ${kits} kittens!` : VILLAGE && lv === 2 ? 'Spend your coins in the Cat Village on the home screen.' : '';
    openModal(`<h2>Complete</h2><div class="badge"><i class="burst"></i>${Art.pic('rank', 'fl')}<b>${lv}</b></div><h3>Rewards</h3>
      <div class="prize"><div style="animation-delay:.45s">${Art.reward('coin')}<b id="won">${coins}</b></div>${gift ? `<div style="animation-delay:.6s">${Art.reward(gift)}<b>x1</b></div>` : ''}</div>${tip ? `<p class="tip">${tip}</p>` : ''}
      <button class="btn" id="next">Continue ${Art.ui.next}</button><button class="btn lime" id="dbl">x2 Coin ${Art.ui.ad}</button>`, goHome, { label: 'Home', tall: 1 });
    later(450, () => Snd.play('coin')); syncHud();
    on('#next', () => start());
    on('#dbl', (e, b) => ad(() => { S.coins += coins; save(); syncHud(); b.disabled = true; $('#won').textContent = coins * 2; Snd.play('coin'); confetti(); $('#next').disabled = true; later(1300, () => start()); }));
  }
  function loseModal() {
    openModal(`<h2>Game Over</h2><img class="cry" src="img/cry.webp" alt="A crying cat"><p class="big">Oh! You failed!</p>${aid ? `<div class="aid">${Art.icon(aid)}<span>Tough level! Here is a free ${POWERS[aid].name}.</span></div>` : ''}
      <button class="btn" id="again">Play again ${Art.ui.next}</button><button class="btn lime" id="free">Free ${Art.ui.ad}</button><p class="note" style="margin-top:14px">Watch an ad to keep your life and your progress.</p>`, goHome, { label: 'Home', tall: 1 });
    syncHud();
    on('#again', () => start(true));
    on('#free', () => ad(() => {
      S.lives = Math.min(MAXLIFE, S.lives + 1); if (S.lives >= MAXLIFE) S.lifeAt = 0;
      const ev = G.revive(); closeModal(); busy = false;
      ev.cleared.forEach((c, i) => pops.push({ i: c.i, c: c.c, t0: now() + i * 0.02, hit: false }));
      trayIn = [0, 1, 2].map((i) => now() + 0.3 + i * 0.1); Snd.play('poof'); save(); syncHud(); gauge(); toast('Second chance! The middle is clear.');
      aftermath({ freed: ev.freed, opened: ev.opened, burned: [], came: [] }, 0.1); if (G.won()) { G.over = true; win(); }
    }));
  }
  // The first time a level opens with a stronger form of a monster, say so
  const FORMS = {
    ice2: ['Now with two layers of ice. An item cracks one layer at a time.', 2], ice3: ['The frost giant. Items bounce off, but it is so big that lines two cells away hit it too.'],
    fire2: ['It now burns the cell above it too.', 1], fire3: ['It burns all four sides and items bounce off. Hit it with lines two cells away!'],
    plant2: ['Its vines now reach two cells along each diagonal.', 1], plant3: ['Its vines reach three cells and items bounce off. Clear lines right through it!'],
  };
  const stronger = () => G && G.mons.find((m) => m.lv > 1 && !S.seen[m.t + m.lv]);
  function strongerModal() {
    const m = stronger(); if (!m) return timed() ? timerModal() : checkStuck();
    const k = m.t, lv = m.lv, M = MONSTERS[k], done = () => { closeModal(); syncHud(); stronger() || timed() ? later(250, strongerModal) : checkStuck(); };
    S.seen[k + lv] = 1; save();
    openModal(`<h2 style="font-size:31px">${M.name}</h2><h3 style="margin-top:8px;font-size:19px">grew to level ${lv}!</h3><div class="evo"><img src="${face(k, lv - 1)}" alt=""><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h14M12 5l7 7-7 7" fill="none" stroke="#432b52" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg><img class="mon" src="${face(k, lv)}" alt=""></div>
      <p>${FORMS[k + lv][0]}</p>${tips(k, lv)}<button class="btn" id="ok" style="margin-top:22px">Got it</button>`, done);
    Snd.play('evolve'); Snd.play(k); on('#ok', done);
  }
  // Monsters get a timer five levels after their next form was met. Explained once.
  const timed = () => G && !S.seen.timer && G.mons.find((m) => G.ticks(m));
  function timerModal() {
    const m = timed(), done = () => { closeModal(); syncHud(); checkStuck(); };
    S.seen.timer = 1; save();
    openModal(`<h2 style="font-size:33px">Beat the clock!</h2><div class="clock"><img class="mon" src="${face(m.t, m.lv)}" alt=""><i>${m.left}</i></div><p>From now on monsters can grow. Every block you place takes 1 off this number.</p><p style="margin-top:8px">At 0 the ${MONSTERS[m.t].name} grows to level ${m.lv + 1}.</p><button class="btn" id="ok" style="margin-top:20px">Got it</button>`, done);
    Snd.play('warn'); on('#ok', done);
  }
  const tips = (k, lv) => `<div class="fix"><span class="line">Clear ${hpOf(k, lv)} lines ${k === 'plant' ? 'through' : lv === 3 ? 'near' : 'beside'} it</span></div>` + (lv === 3 ? '<div class="fix" style="margin-top:6px"><span class="bad">Immune to items</span></div>'
    : `<div class="fix" style="margin-top:6px">${MONSTERS[k].good.map((g) => `<span>${Art.icon(g)}${k === 'ice' && lv === 2 ? 'Hit twice' : 'Tames it'}</span>`).join('')}</div>`);
  function monsterModal(k, lv = 1, held = 0) {
    const m = MONSTERS[k];
    openModal(`<h2 style="font-size:32px">${m.name}</h2><img class="mon" src="${face(k, lv)}" alt=""><p>${held ? `It holds ${held} kitten${held > 1 ? 's' : ''}. Tame it to free ${held > 1 ? 'them' : 'it'}!` : m.text}</p>
      ${tips(k, lv)}${lv === 3 && k !== 'plant' ? '' : `<div class="fix" style="margin-top:6px"><span class="bad">${Art.icon(m.bad)}${k === 'plant' ? 'Spreads vines' : formOf(k, G ? G.level : S.level) > lv ? 'Makes it grow' : 'Heals it'}</span></div>`}
      <div class="grow">${[1, 2, 3].map((n) => `<span class="${n === lv ? 'on' : ''}${n > formOf(k, G ? G.level : S.level) ? 'dark' : ''}"><img src="${face(k, n)}" alt="">${n > formOf(k, G ? G.level : S.level) ? '???' : `Level ${n}`}</span>`).join('')}</div>
      <p class="note">${lv === 3 ? 'Only lines can tame it now. Lines two cells away count too.' : G && G.mons.some((q) => q.t === k && q.lv === lv && G.ticks(q)) ? 'Its number counts your blocks. At 0 it grows.' : 'Hit it with lines, or use the right item.'}</p><button class="btn" id="ok">Got it</button>`, dismiss, { soft: 1 });
    Snd.play(k); on('#ok', dismiss);
  }
  function applySound() { Snd.set('music', S.music); Snd.set('sound', S.sound); }
  const VERSION = '1.2.5';
  // Two versions: from home it holds the app pages, during a round it holds the way out
  function settingsModal() {
    const inGame = !play.hidden, sw = (k, t) => `<button class="sw" role="switch" aria-checked="${S[k]}" id="s-${k}">${t}<i></i></button>`;
    openModal(`<h2>Settings</h2><div class="sws">${sw('music', 'Music')}${sw('sound', 'Sound')}</div><div class="wide">${inGame
      ? '<button class="btn" id="hm">Home</button><button class="btn lime" id="re">Restart</button>'
      : '<div class="two"><button class="btn" data-page="contact">Contact us</button><button class="btn" data-page="about">About us</button></div><button class="btn lime" data-page="terms">Terms of service</button><button class="btn lime" data-page="privacy">Privacy policy</button>'}</div>
      <button class="ver" id="ver" tabindex="-1">Version ${VERSION}</button>`, dismiss, { tall: 1, cls: 'set' });
    for (const k of ['music', 'sound']) on('#s-' + k, (e, b) => { S[k] = !S[k]; b.setAttribute('aria-checked', S[k]); applySound(); save(); Snd.play('tap'); });
    on('#hm', goHome);
    on('#re', () => { G.over = true; S.run = null; loseLife(); save(); start(true); });
    $$('[data-page]', modal).forEach((b) => (b.onclick = () => { Snd.play('tap'); pageModal(b.dataset.page); }));
    let taps = 0; $('#ver').onclick = () => { if (++taps === 5) testModal(); };
  }
  const PAGES = {
    contact: ['Contact us', '<p>Questions, ideas or a bug to report? We would love to hear from you.</p><p class="blank">Contact email: not added yet</p>'],
    about: ['About us', '<p>Cat Block is a block puzzle about a magical flower forest and the hidden village of cats at the end of the path.</p><p>Game and design by Tran Ngoc Phuong Nhi, 2026.</p>'],
    terms: ['Terms', '<p>Cat Block is free to play and made for your own enjoyment.</p><p>Coins and power-ups only work inside the game. They have no cash value.</p><p>Ads and coin packs in this version are samples. You are never charged.</p><p class="blank">Draft, not reviewed by a lawyer</p>'],
    privacy: ['Privacy', '<p>The game saves your level, coins, lives, power-ups and sound settings, so you can pick up where you left off.</p><p>They are kept in this browser and, when you are signed in, in a private save that only you can open.</p><p>This version shows no real ads.</p><p class="blank">Draft, not reviewed by a lawyer</p>'],
  };
  function pageModal(k) {
    openModal(`<h2 style="font-size:33px">${PAGES[k][0]}</h2><div class="page">${PAGES[k][1]}</div><button class="btn" id="ok">Back</button>`, settingsModal, { tall: 1, label: 'Back to settings' });
    on('#ok', settingsModal);
  }
  // Go straight to any level, from whatever is on screen
  function jump(n) {
    $('#ad').hidden = true; $('#ad').innerHTML = ''; modal.inert = false; toastT && ($('#toast').hidden = true);
    tut = null; coach(); clearInterval(scoreTimer);
    S.level = n; S.run = null; G = null; if (lives() < 1) S.lives = 1; save(); start(true);
  }
  function newPlayer() { G = null; const { music, sound } = S; S = Object.assign(fresh(), { music, sound }); save(); goHome(); }

  // For testers: tap the version number five times
  function testModal() {
    openModal(`<h2>Test mode</h2>${[['Free kittens', [3, 6, 14, 22]], ['Monster holds kittens', [12, 17, 24, 49, 79]], ['New monster or form', [10, 20, 30, 40, 80]], ['Timer, pairs, ambush', [45, 48, 25, 18, 23]]].map(([t, l]) => `<h3 style="margin-top:14px">${t}</h3><div class="chips">${l.map((n) => `<button class="mini" data-lv="${n}" aria-label="Level ${n}">${n}</button>`).join('')}</div>`).join('')}<form class="jump" id="jf"><input id="jn" type="number" inputmode="numeric" min="1" max="999" placeholder="Any level" aria-label="Level number"><button class="mini lime">Go</button></form><button class="btn" id="tu" style="margin-top:14px">New player</button>`, dismiss, { soft: 1 });
    on('#tu', newPlayer);
    $('#jf').onsubmit = (e) => { e.preventDefault(); const n = Math.floor(+$('#jn').value); if (n > 0) { $('#jn').blur(); jump(Math.min(999, n)); } };
    $$('[data-lv]', modal).forEach((b) => (b.onclick = () => { Snd.play('tap'); jump(+b.dataset.lv); }));
  }

  // ---------- first round: three things to do, no text to study ----------
  const LESSONS = [
    { text: 'Drag the block into the glowing cells to fill the row.', rows: { 0: '....5...', 1: '....5...', 2: '....2...', 3: '....2...', 4: '....3...', 5: '..3.3...', 6: '.33.....', 7: '44122...' }, piece: { s: 'h3', c: 1 }, goal: [7, 5] },
    { text: 'Nice! Now fill the column right away for a combo.', piece: { s: 'v2', c: 4 }, goal: [6, 4] },
  ];
  // The level where a monster first appears opens with a set board: meet it, see what it does, tame it, play on
  const MEET = {
    ice: { mon: [6, 6], end: 'Two more are coming! Clear lines beside a monster to tame it without items.', steps: [
      { text: 'An Ice Monster! Tap it.', rows: { 4: '......1.', 5: '.5....1.', 6: '112....3', 7: '44.2..52' }, tap: 1, goal: [6, 6] },
      { text: 'It freezes its row and column. Try to fill this row.', piece: { s: 'h3', c: 4 }, goal: [6, 3], frozen: 1 },
      { text: 'Full, but still frozen! Tap Lightning, then its column.', power: 'bolt', goal: [6, 6] },
      { text: 'Tamed! Now fill the gap to clear the row.', piece: { s: 'single', c: 2 }, goal: [6, 6] }] },
    fire: { mon: [5, 4], end: 'Two more are coming! Clear lines beside a monster to tame it without items.', steps: [
      { text: 'A Fire Monster! Tap it.', rows: { 4: '.3......', 5: '112...43', 6: '.1..2.44', 7: '55..22.4' }, tap: 1, goal: [5, 4] },
      { text: 'No block fits on the burning cells. Tap Water, then its row.', power: 'water', goal: [5, 4] },
      { text: 'The fire is out! Now fill the row.', piece: { s: 'h3', c: 1 }, goal: [5, 3] }] },
    plant: { mon: [5, 3], end: 'One more is coming! Clear lines through a plant to tame it without items.', steps: [
      { text: 'A Plant Monster! Tap it.', rows: { 4: '4.....1.', 5: '44...11.', 6: '33...155', 7: '3..22..5' }, tap: 1, goal: [5, 3] },
      { text: 'Its vines block the diagonals. Tap the Bomb, then the monster.', power: 'bomb', goal: [5, 3] },
      { text: 'The vines are gone! Now fill the row.', piece: { s: 'h3', c: 3 }, goal: [6, 2] }] },
  };
  const SWAP = { end: 'Use it early! Once none of your blocks fit, the round is over.', steps: [
    { text: 'You won a Shuffle! Big blocks are hard to place. Tap it to get 3 new ones.', rows: { 2: '..3..2..', 5: '1.3.....', 6: '11..4...', 7: '1..444.5' }, tray: [{ s: 'sq3', c: 1 }, { s: 'sq3', c: 4 }, { s: 'sq3', c: 3 }], power: 'shuffle' }] };
  const SAVE = { cat: [7, 2], end: 'More kittens are hiding in the blocks. Free them all to pass!', steps: [
    { text: 'A kitten is stuck in a block! Fill its row to set it free.', rows: { 5: '.....4..', 6: '2....44.', 7: '24511...' }, piece: { s: 'h3', c: 3 }, goal: [7, 5] }] };
  const bookOf = (k) => (k === 'shuffle' ? SWAP : k === 'cat' ? SAVE : MEET[k]);
  const stepsOf = (k) => (k ? bookOf(k).steps : LESSONS);
  // Which guide a new round needs, if any: null for none, '' for the basics, or a monster
  function guideFor(g) {
    if (g.level === 1) return S.seen.guide ? null : '';
    if (g.level === 2) return S.seen.shuffle ? null : 'shuffle';
    if (g.level === 3) return S.seen.cat ? null : 'cat';
    const m = g.mons.find((x) => MONSTERS[x.t].at === g.level && !S.seen[x.t]);
    return m ? m.t : null;
  }
  // Points, chains and items used in a guide are the player's own. G.guide keeps the place in the save.
  function setGuide(k) {
    const first = stepsOf(k)[0], item = (stepsOf(k).find((l) => l.power) || {}).power;
    G.grid.fill(0); for (const r in first.rows) [...first.rows[r]].forEach((ch, c) => { if (ch !== '.') G.grid[at(+r, c)] = +ch; });
    G.vines = []; if (MEET[k]) Object.assign(G.mons.find((m) => m.t === k), { i: at(...MEET[k].mon) });
    if (k === 'cat') { G.clearTray(); G.cats = [at(...SAVE.cat)]; G.queue = G.goal.need - 1; }
    if (item && !S.pw[item]) S.pw[item] = 1; // normally won on the level before
    G.guide = { k, n: 0 }; save();
  }
  function runGuide(isNew) {
    const { k, n } = G.guide; closeModal(); clearInterval(scoreTimer); tut = { n, k, list: stepsOf(k) }; show('play'); shown = G.progress(); syncHud();
    Snd.mood(MEET[k] ? 'monster' : 'play');
    if (isNew) { G.grid.forEach((c, i) => c && land.set(i, now() + (i % N) * 0.02)); if (MEET[k]) { G.mons[0].born = now() + 0.4; later(400, () => { Snd.play(k); burstAt(at(...MEET[k].mon), k); }); } }
    showStep();
  }
  function stepDone(wait) { tut.hot = true; G.guide.n = tut.n + 1; save(); later(wait, showStep); }
  function showStep() {
    if (!tut) return;
    tut.n = G.guide.n; const l = tut.list[tut.n], k = tut.k; busy = false; aim = null; hint(); idle = now(); tut.hot = false;
    if (!l) return endGuide(k ? bookOf(k).end : `Great! ${goalText()} to pass the level.`);
    G.clearTray(); G.tray = l.tray ? l.tray.map((x) => ({ ...x })) : [null, l.piece ? { ...l.piece } : null, null]; trayIn = [now() + 0.2, now() + 0.3, now() + 0.4];
    coach(l.text, 'Skip', () => endGuide(), k ? `<img class="who" src="${MEET[k] ? face(k, 1) : k === 'cat' ? 'img/kitten.webp' : 'img/b-shuffle.webp'}" alt="">` : ''); syncHud(); say(l.text);
  }
  function endGuide(word) { // the bubble goes and the same round carries on
    const k = tut.k; tut = null; busy = false; aim = null; delete G.guide; S.seen[k || 'guide'] = 1;
    if (!word || !G.tray.some(Boolean)) { G.deal(); trayIn = [0, 1, 2].map((i) => now() + 0.1 + i * 0.09); Snd.play('shuffle'); } Snd.mood(G.mons.length ? 'monster' : 'play'); coach(); syncHud(); idle = now();
    const came = G.refill(); if (came.length) aftermath({ freed: [], burned: [], came }, 0.6); save();
    if (word) bye(word);
    later(600, checkStuck);
  }
  function tapMonster() { // the monster answers with its attack
    const m = G.mons[0], [x, y] = mid(m.i); m.punch = now(); Snd.play(m.t); Snd.play('meow'); burstAt(m.i, m.t, 34); buzz([20, 30, 20]);
    effects.push({ k: 'ring', x, y, c: { ice: '#bdf3ff', fire: '#ffb04d', plant: '#c9ec7c' }[m.t], t0: now(), life: 0.7, R: 130 }); stepDone(850);
  }
  function coach(text, btn, act, art = '') {
    const c = $('#coach'); c.style.animationDuration = ''; c.hidden = !text; c.innerHTML = art; c.className = art ? 'coach pic' : 'coach'; if (!text) return;
    const p = document.createElement('p'), f = document.createElement('div'), b = document.createElement('button');
    f.className = 'foot'; p.textContent = text; b.textContent = btn; b.onclick = () => { Snd.play('tap'); act(); };
    f.innerHTML = '<span>' + tut.list.map((_, i) => `<i class="${i < tut.n ? 'done' : i === tut.n ? 'now' : ''}"></i>`).join('') + '</span>'; f.append(b); c.append(p, f);
  }
  const lesson = () => tut && !tut.hot && tut.list[tut.n];

  function livesModal() {
    const n = lives();
    openModal(`<h2>${n ? 'Lives' : 'Out of lives'}</h2><div style="width:88px;margin:22px auto 10px;position:relative"><img src="img/heart.webp" class="heart" alt="" style="position:static;width:88px;height:88px"><b style="position:absolute;inset:0 0 6px;display:grid;place-items:center;font-size:34px;-webkit-text-stroke:6px var(--ink);paint-order:stroke fill">${n}</b></div>
      <p>${n < MAXLIFE ? 'Next life in <b data-clock>' + clock() + '</b>' : 'Your lives are full. Failing a level costs one.'}</p>
      ${n < MAXLIFE ? `<button class="btn lime" id="life" style="margin-top:20px">+1 life ${Art.ui.ad}</button>` : '<button class="btn" id="ok" style="margin-top:20px">Got it</button>'}`, () => { closeModal(); if (!play.hidden) goHome(); });
    on('#ok', closeModal);
    on('#life', () => ad(() => { S.lives = Math.min(MAXLIFE, S.lives + 1); if (S.lives >= MAXLIFE) S.lifeAt = 0; save(); syncHud(); Snd.play('poof'); if (!play.hidden) goHome(); else closeModal(); }));
  }
  function shopModal() {
    openModal(`<h2>Shop</h2><div class="list">${Object.keys(POWERS).map((k) => `<div class="row"><span class="pic">${Art.icon(k)}</span><button class="btn" data-buy="${k}" aria-label="Buy ${POWERS[k].name} for ${POWERS[k].price} coins">${Art.coin()}${POWERS[k].price}</button><button class="btn lime" data-ad="${k}" aria-label="Watch an ad for one ${POWERS[k].name}">${Art.ui.ad}Ads</button></div>`).join('')}</div>`, dismiss, { tall: 1, cls: 'shop' });
    // The coin counter stays lit above the dimmed screen
    modal.insertAdjacentHTML('beforeend', `<div class="pill lit ${home.hidden ? 'at-play' : 'at-home'}" aria-hidden="true"><i class="coin">${Art.pic('coin-plus')}</i><b data-coins>${S.coins}</b></div>`);
    const got = (k, b) => {
      S.pw[k]++; save(); syncHud(); say(`${POWERS[k].name} added. You have ${S.pw[k]}.`);
      const p = $('.pic', b.closest('.row')), f = document.createElement('em'); f.textContent = '+1'; p.append(f); setTimeout(() => f.remove(), 900);
      p.classList.remove('pop'); void p.offsetWidth; p.classList.add('pop');
    };
    $$('[data-buy]', modal).forEach((b) => (b.onclick = () => {
      const k = b.dataset.buy, lit = $('.lit', modal);
      if (S.coins < POWERS[k].price) { Snd.play('back'); lit.classList.remove('no'); void lit.offsetWidth; lit.classList.add('no'); return toast('Not enough coins. Watch an ad to get one free.'); }
      S.coins -= POWERS[k].price; Snd.play('coin'); got(k, b);
    }));
    $$('[data-ad]', modal).forEach((b) => (b.onclick = () => { Snd.play('tap'); ad(() => { Snd.play('poof'); got(b.dataset.ad, b); }); }));
  }
  // ---------- the village: coins become buildings, rescued kittens move in ----------
  let plot = 'house', drawn = '';
  function openVillage() {
    show('village'); Snd.mood('home'); drawn = '';
    const next = Vil.LIST.find((l) => !(S.village[l.id] || 0)) || Vil.LIST.find((l) => S.village[l.id] < 3); if (next) plot = next.id;
    drawVillage();
  }
  const cost = (l) => l.cost[S.village[l.id] || 0];
  function drawVillage() {
    const key = JSON.stringify([S.village, S.coins, S.rescued, plot]); if (key === drawn) return; drawn = key;
    const n = Math.min(Vil.SPOTS.length, S.rescued), tier = Math.min(3, S.tier + 1), done = Vil.LIST.filter((l) => (S.village[l.id] || 0) >= tier).length;
    $('#scene').innerHTML = Vil.scene + '<div class="plots">' + Vil.LIST.map((l) => { const v = S.village[l.id] || 0; return `<button class="plot${l.id === plot ? ' on' : ''}" data-plot="${l.id}" style="left:${l.x}px;top:${l.y}px" aria-label="${l.name}, ${v ? 'level ' + v : 'not built'}">${v ? Vil.draw(l, v) : Vil.ghost}</button>`; }).join('')
      + Vil.SPOTS.slice(0, n).map(([x, y], i) => `<button class="kit" data-kit style="left:${x}px;top:${y}px;animation-delay:${-i * 0.37}s" aria-label="Pet a kitten">${Vil.kitten(i)}</button>`).join('') + '</div>';
    $('#vs').textContent = S.rescued ? `${S.rescued} kitten${S.rescued === 1 ? '' : 's'} rescued` : 'Rescue kittens and they will live here';
    const l = Vil.LIST.find((q) => q.id === plot), v = S.village[plot] || 0;
    $('#vcard').innerHTML = `<div><b>${l.name}</b><span class="lv">${[0, 1, 2].map((q) => `<i class="${q < v ? 'on' : ''}"></i>`).join('')}</span><small>${S.tier >= 3 ? 'The whole village is finished!' : `All 6 at level ${tier}: ${done} / 6. Prize: one of each item`}</small></div>${v < 3 ? `<button class="btn${S.coins >= cost(l) ? ' lime' : ''}" id="build">${Art.coin()}${cost(l)}</button>` : '<em>Done</em>'}`;
    const b = $('#build'); if (b) { b.setAttribute('aria-label', `${v ? 'Upgrade' : 'Build'} ${l.name} for ${cost(l)} coins`); b.onclick = () => build(l); }
  }
  function build(l) {
    if (S.coins < cost(l)) { Snd.play('back'); return toast(`You need ${cost(l) - S.coins} more coins. Win levels to earn them.`); }
    S.coins -= cost(l); S.village[l.id] = (S.village[l.id] || 0) + 1;
    const full = S.tier < 3 && Vil.LIST.every((q) => (S.village[q.id] || 0) > S.tier);
    if (full) { S.tier++; for (const k in POWERS) S.pw[k]++; }
    save(); syncHud(); Snd.play('build'); buzz([20, 40, 20]); say(`${l.name} is now level ${S.village[l.id]}.`);
    const p = $(`[data-plot=${l.id}]`); p.classList.add('new');
    const y = H - 620 + l.y - 40;
    Q.burst(calm.matches ? 0 : 34, (i, a, r) => ({ x: l.x, y, vx: Math.cos(a) * (50 + r * 170), vy: Math.sin(a) * (50 + r * 170) - 60, g: 260, drag: 0.96, s: 5 + r * 5, life: 0.9 + r * 0.6, k: ['petal', 'paw', 'star'][i % 3], c: ['#ffe38a', '#f5a7ad', '#ffffdf', '#4ccfff'][i % 4] }));
    if (full) later(1300, () => {
      openModal(`<h2 style="font-size:32px">Village level ${S.tier}!</h2><div class="trio kits">${Vil.kitten(0)}${Vil.kitten(1)}${Vil.kitten(2)}</div><p>${S.tier === 3 ? 'Every building is finished. The kittens love it here!' : 'The kittens thank you with a gift.'}</p><div class="fix wrap">${Object.keys(POWERS).map((k) => `<span>${Art.icon(k)}+1</span>`).join('')}</div><button class="btn" id="ok" style="margin-top:22px">Thank you!</button>`, dismiss);
      Snd.play('win'); confetti(); on('#ok', dismiss);
    });
  }
  village.addEventListener('click', (e) => {
    const p = e.target.closest('[data-plot]'), k = e.target.closest('[data-kit]');
    if (p) { plot = p.dataset.plot; Snd.play('tap'); drawVillage(); $(`[data-plot=${plot}]`).focus({ preventScroll: true }); }
    if (k) { Snd.play('meow'); k.classList.remove('pet'); void k.offsetWidth; k.classList.add('pet'); const [x, y] = pt(e); Q.burst(calm.matches ? 0 : 6, (_, a, r) => ({ x, y, vx: Math.cos(a) * 60, vy: -60 - r * 60, g: 60, s: 5 + r * 3, life: 0.9, k: 'petal', c: '#ff9fbf' })); }
  });

  // A stand-in for a rewarded ad network
  function ad(done) {
    const e = $('#ad'); let n = 4; const t = token;
    e.hidden = false; modal.inert = true;
    e.innerHTML = `<h2>Sample ad</h2><div class="trio"><img src="img/ice.webp" alt=""><img src="img/plant.webp" alt=""><img src="img/fire.webp" alt=""></div><p>A real rewarded video would play here.</p><button class="btn lime" disabled>Reward in ${n}</button>`;
    const b = $('.btn', e);
    const iv = setInterval(() => { n--; b.textContent = n > 0 ? 'Reward in ' + n : 'Get reward'; if (n <= 0) { clearInterval(iv); b.disabled = false; b.focus(); } }, 1000);
    b.onclick = () => { e.hidden = true; e.innerHTML = ''; modal.inert = false; if (t === token) done(); };
  }

  stage.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b || busy && b.dataset.act !== 'play') return;
    Snd.play('tap');
    ({ play: () => { Snd.play('meow'); start(); }, shop: () => shopModal(), lives: livesModal, village: openVillage, home: goHome, settings: settingsModal })[b.dataset.act]();
  });

  // ---------- drawing ----------
  const ease = (u) => 1 - Math.pow(1 - u, 3), back = (u) => 1 + 2.7 * Math.pow(u - 1, 3) + 1.7 * Math.pow(u - 1, 2), clamp = (u) => Math.max(0, Math.min(1, u));
  function tileAt(x, c, px, py, s = CELL, sx = 1, sy = 1) { x.drawImage(tiles[c], px + (s - s * sx) / 2, py + s - s * sy, s * sx, s * sy); }
  // A kitten stuck in a tile of size s
  function drawKitten(x, px, py, s, t) {
    if (!img.kitten.naturalWidth) return;
    const w = s * 0.98, h = w * 0.706, k = t ? Math.sin(t * 5 + px) : 0;
    x.fillStyle = '#432b5266'; x.beginPath(); x.roundRect(px - s * 0.42, py - s * 0.42, s * 0.84, s * 0.84, s * 0.2); x.fill();
    x.save(); x.translate(px, py + h * 0.5); x.rotate(k * 0.05); x.drawImage(img.kitten, -w / 2, -h * (1 + k * 0.03), w, h * (1 + k * 0.03)); x.restore();
  }
  function drawGift(x, px, py, s, t) { if (!img.gift.naturalWidth) return; const w = s * 0.86, k = Math.sin(t * 6) * 0.09; x.save(); x.translate(px, py); x.rotate(k); x.drawImage(img.gift, -w / 2, -w / 2, w, w); x.restore(); }
  function drawPiece(x, p, mx, my, pitch, a = 1) {
    const [h, w] = size(p), s = (CELL / PITCH) * pitch; x.globalAlpha = a;
    for (const [r, c] of SHAPES[p.s]) x.drawImage(tiles[p.c], mx - (w * pitch) / 2 + c * pitch + (pitch - s) / 2, my - (h * pitch) / 2 + r * pitch + (pitch - s) / 2, s, s);
    if (p.gift >= 0) { const [r, c] = SHAPES[p.s][p.gift]; drawGift(x, mx - (w * pitch) / 2 + (c + 0.5) * pitch, my - (h * pitch) / 2 + (r + 0.5) * pitch, s, 0); }
    if (p.cat >= 0) { const [r, c] = SHAPES[p.s][p.cat]; drawKitten(x, mx - (w * pitch) / 2 + (c + 0.5) * pitch, my - (h * pitch) / 2 + (r + 0.5) * pitch, s, 0); }
    x.globalAlpha = 1;
  }
  function text(x, t, px, py, s, c) {
    x.font = `400 ${s}px Cherry Bomb One, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    x.lineWidth = s * 0.3; x.strokeStyle = '#3d2763'; x.strokeText(t, px, py + 2); x.strokeText(t, px, py); x.fillStyle = c; x.fillText(t, px, py);
  }
  function drawVine(x, x1, y1, x2, y2, grow, t, seed) {
    const n = 14, a = Math.atan2(y2 - y1, x2 - x1), len = Math.hypot(x2 - x1, y2 - y1) * grow; if (len < 2) return;
    x.save(); x.translate(x1, y1); x.rotate(a); x.lineCap = 'round';
    for (const [w, c] of [[9, '#3b2a45'], [5.5, '#6fa04f'], [2, '#b9db74']]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); for (let i = 0; i <= n; i++) { const u = (i / n) * len, y = Math.sin(u / 9 + t * 1.6 + seed) * 4; i ? x.lineTo(u, y) : x.moveTo(u, y); } x.stroke(); }
    for (let u = 16; u < len; u += 17) { const y = Math.sin(u / 9 + t * 1.6 + seed) * 4, k = Math.round(u / 17) % 2 ? 1 : -1; x.save(); x.translate(u, y); x.rotate(k * (1 + Math.sin(t * 2 + u) * 0.12)); x.fillStyle = '#3b2a45'; x.beginPath(); x.ellipse(8, 0, 9, 5.5, 0, 0, 7); x.fill(); x.fillStyle = '#9ccb5f'; x.beginPath(); x.ellipse(8, 0, 7, 3.6, 0, 0, 7); x.fill(); x.restore(); }
    x.restore();
  }
  function drawBoard(x, t, dt) {
    x.drawImage(frameImg, 14, L.board - 2, 362, 362);
    const z = G.zones();
    // frozen lines
    for (const m of G.mons) if (m.t === 'ice') {
      const [r, c] = rc(m.i); x.fillStyle = `rgba(150,232,255,${0.19 + Math.sin(t * 2) * 0.04})`;
      for (let k = 0; k < N; k++) for (const [a, b] of [[r, k], [k, c]]) { x.beginPath(); x.roundRect(cx(b), cy(a), CELL, CELL, 10); x.fill(); }
    }
    // burning and overgrown cells
    for (const [i, k] of z) {
      if (G.grid[i] || G.mon(i)) continue;
      const [r, c] = rc(i), px = cx(c), py = cy(r);
      if (k === 'fire') {
        const g = x.createLinearGradient(0, py, 0, py + CELL); g.addColorStop(0, '#7a3148'); g.addColorStop(1, '#f07a33'); x.fillStyle = g; x.globalAlpha = 0.85; x.beginPath(); x.roundRect(px, py, CELL, CELL, 10); x.fill(); x.globalAlpha = 1;
        x.save(); x.beginPath(); x.roundRect(px, py, CELL, CELL, 10); x.clip();
        for (const [ox, w, h, col] of [[9, 9, 24, '#ff9a3d'], [22, 11, 31, '#ff9a3d'], [34, 8, 21, '#ff9a3d'], [14, 6, 14, '#ffd96b'], [27, 7, 18, '#ffd96b']]) { const hh = h * (0.82 + 0.22 * Math.sin(t * 9 + ox + i)); x.fillStyle = col; x.beginPath(); x.moveTo(px + ox - w, py + CELL + 2); x.quadraticCurveTo(px + ox - w * 0.7, py + CELL - hh * 0.6, px + ox + Math.sin(t * 7 + ox) * 3, py + CELL - hh); x.quadraticCurveTo(px + ox + w * 0.8, py + CELL - hh * 0.5, px + ox + w, py + CELL + 2); x.fill(); }
        x.restore();
      } else {
        x.fillStyle = '#58763f'; x.globalAlpha = 0.8; x.beginPath(); x.roundRect(px, py, CELL, CELL, 10); x.fill(); x.globalAlpha = 1;
      }
    }
    // hovering preview
    let pv = null;
    if (drag) { const s = target_(); if (s) pv = { p: G.tray[drag.s], r: s[0], c: s[1], ok: true }; }
    else if (cur && G.tray[cur.s]) pv = { p: G.tray[cur.s], r: cur.r, c: cur.c, ok: G.fits(G.tray[cur.s], cur.r, cur.c, z) };
    let glow = null; aimed = new Map();
    if (pv && pv.ok) { const l = G.lines(G.cells(pv.p, pv.r, pv.c)); if (l.rows.length + l.cols.length) { glow = new Set(Game.cellsOf(l)); aimed = G.foresee(l); } }
    if (pv) for (const k of G.cells(pv.p, pv.r, pv.c)) { const [r, c] = rc(k); x.globalAlpha = pv.ok ? 0.5 : 0.3; tileAt(x, pv.p.c, cx(c), cy(r)); x.globalAlpha = 1; if (!pv.ok) { x.strokeStyle = '#ff6b6b'; x.lineWidth = 3; x.beginPath(); x.roundRect(cx(c) + 1, cy(r) + 1, CELL - 2, CELL - 2, 10); x.stroke(); } }
    // blocks
    for (let i = 0; i < 64; i++) {
      const v = G.grid[i]; if (!v) continue;
      const [r, c] = rc(i); let sx = 1, sy = 1; const l = land.get(i);
      if (l !== undefined) { const u = clamp((t - l) / 0.3); if (u >= 1) land.delete(i); const w = Math.sin(u * Math.PI * 2.2) * (1 - u) * 0.24; sx = 1 + w; sy = 1 - w; }
      const lit = glow && glow.has(i), k = lit ? 1 + Math.sin(t * 9) * 0.04 : 1;
      tileAt(x, lit ? pv.p.c : v, cx(c), cy(r), CELL, sx * k, sy * k);
      if (G.cats.includes(i)) drawKitten(x, cx(c) + CELL / 2, cy(r) + CELL / 2, CELL * k, t);
      if (G.gifts.includes(i)) drawGift(x, cx(c) + CELL / 2, cy(r) + CELL / 2, CELL * k, t);
      if (lit) { x.globalAlpha = 0.28 + Math.sin(t * 9) * 0.12; x.fillStyle = '#fff'; x.beginPath(); x.roundRect(cx(c), cy(r), CELL, CELL, 10); x.fill(); x.globalAlpha = 1; }
    }
    if (danger && !calm.matches || danger === 2) { // running out of places
      const beat = Math.pow(Math.max(0, Math.sin(t * (danger === 2 ? 5.6 : 3.4))), 3); x.save(); x.beginPath(); x.roundRect(20, L.board + 4, 350, 350, 14); x.clip();
      x.strokeStyle = `rgba(255,52,72,${(danger === 2 ? 0.75 : 0.45) + beat * 0.25})`; x.shadowColor = '#ff2a48'; x.shadowBlur = (danger === 2 ? 34 : 20) * dpr; x.lineWidth = danger === 2 ? 13 : 8; x.beginPath(); x.roundRect(20, L.board + 4, 350, 350, 14); x.stroke(); x.restore();
    }
    const les = lesson();
    if (les && (les.piece || les.tap || aim)) for (const k of les.piece ? G.cells(les.piece, ...les.goal) : [at(...les.goal)]) { const [r, c] = rc(k), p = 0.55 + Math.sin(t * 5) * 0.3; x.fillStyle = `rgba(255,243,160,${p * 0.45})`; x.strokeStyle = `rgba(255,255,223,${p + 0.15})`; x.lineWidth = 3; x.beginPath(); x.roundRect(cx(c) + 1, cy(r) + 1, CELL - 2, CELL - 2, 10); x.fill(); x.stroke(); }
    // tiles being cleared
    pops = pops.filter((p) => {
      const [r, c] = rc(p.i), u = (t - p.t0) / 0.34;
      if (u < 0) { tileAt(x, p.c, cx(c), cy(r)); return true; }
      if (!p.hit) {
        p.hit = true; const [px, py] = mid(p.i), col = Art.TILE[p.c];
        P.burst(calm.matches ? 1 : 6, (n, a, q) => ({ x: px, y: py, vx: Math.cos(a) * (40 + q * 150), vy: Math.sin(a) * (40 + q * 150) - 60, g: 260, drag: 0.96, s: n === 0 ? 8 : 4 + q * 5, life: 0.6 + q * 0.6, k: n === 0 ? 'paw' : n < 4 ? 'petal' : 'spark', ...(n > 3 ? { s: 2 + q * 1.6 } : {}), c: n < 4 ? (n % 2 ? col.top : col.base) : '#ffcf66' }));
      }
      if (u >= 1) return false;
      const s = u < 0.3 ? 1 + u * 0.7 : 1.21 * (1 - ease((u - 0.3) / 0.7));
      x.save(); x.translate(cx(c) + CELL / 2, cy(r) + CELL / 2); x.rotate(u * 0.5 * (p.i % 2 ? 1 : -1)); x.scale(s, s); x.drawImage(tiles[p.c], -CELL / 2, -CELL / 2, CELL, CELL);
      x.globalAlpha = 0.85 * (1 - Math.abs(u - 0.25) / 0.75); x.fillStyle = '#fff'; x.beginPath(); x.roundRect(-CELL / 2, -CELL / 2, CELL, CELL, 10); x.fill(); x.restore();
      return true;
    });
    // vines, then monsters
    for (const m of G.mons) if (m.t === 'plant' && !(m.born > t)) {
      const [r, c] = rc(m.i), [ax, ay] = mid(m.i); let j = 0;
      for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) { let n = 0; while (n < m.lv && at(r + a * (n + 1), c + b * (n + 1)) >= 0) n++; if (n) { const g = m.born ? clamp((t - m.born - 0.3) / 0.6) : 1; drawVine(x, ax, ay, ax + b * PITCH * (n + 0.28), ay + a * PITCH * (n + 0.28), ease(g), t, j++); } }
    }
    for (const v of G.vines) { const [vx, vy] = mid(v); drawVine(x, vx - 19, vy + 8, vx + 19, vy - 8, clamp(land.has(v) ? (t - land.get(v)) / 0.5 : 1), t, v); }
    for (const m of G.mons) drawMonster(x, m, t);
    // line sweep
    x.save(); x.globalCompositeOperation = 'lighter';
    sweeps = sweeps.filter((s) => {
      const u = (t - s.t0) / 0.5; if (u >= 1) return false;
      const w = 44 * (1 - u), g = (a, b, c2, d) => { const q = x.createLinearGradient(a, b, c2, d); q.addColorStop(0, '#ffe08a00'); q.addColorStop(0.5, '#fff6c8'); q.addColorStop(1, '#ffe08a00'); return q; };
      x.globalAlpha = 1 - u;
      if (s.row !== undefined) { const y = cy(s.row) + CELL / 2; x.fillStyle = g(0, y - w / 2, 0, y + w / 2); x.fillRect(16, y - w / 2, 358, w); }
      else { const y = cx(s.col) + CELL / 2; x.fillStyle = g(y - w / 2, 0, y + w / 2, 0); x.fillRect(y - w / 2, L.board, w, 358); }
      return true;
    });
    x.restore();
    // aiming
    if (aim) {
      const a = aimAt >= 0 ? new Set(Game.area(aim, aimAt)) : null, p = 0.5 + Math.sin(t * 6) * 0.2;
      for (let i = 0; i < 64; i++) { const [r, c] = rc(i), hit = a && a.has(i); if (!hit) { if (a) { x.fillStyle = '#1b0f3366'; x.beginPath(); x.roundRect(cx(c), cy(r), CELL, CELL, 10); x.fill(); } continue; } x.fillStyle = { bomb: `rgba(255,150,70,${p})`, bolt: `rgba(255,240,130,${p})`, water: `rgba(90,200,255,${p})` }[aim]; x.beginPath(); x.roundRect(cx(c), cy(r), CELL, CELL, 10); x.fill(); x.strokeStyle = '#ffffdf'; x.lineWidth = 2.5; x.stroke(); }
      if (!a) { x.strokeStyle = `rgba(255,243,160,${p + 0.2})`; x.lineWidth = 6; x.beginPath(); x.roundRect(17, L.board + 1, 356, 356, 17); x.stroke(); }
    }
  }
  let aimed = new Map(); // monsters the hovering block would hit, with the damage
  function drawMonster(x, m, t, k = 1, spin = 0) {
    if (m.born > t) return;
    const [px, py] = mid(m.i), im = img[m.t + (m.shown || m.lv)]; if (!im.complete || !im.naturalWidth) return;
    const inn = m.born ? back(clamp((t - m.born) / 0.5)) : 1, pu = m.punch ? clamp((t - m.punch) / 0.5) : 1, punch = Math.sin(pu * Math.PI) * 0.4;
    const br = Math.sin(t * 3 + m.i) * 0.035, base = [46, 52, 58][(m.shown || m.lv) - 1], s = base * inn * k * (1 + punch), hit = aimed.get(m) || 0, dead = hit >= m.hp;
    if (hit) { const R = 25 + Math.sin(t * 10) * 2; x.lineWidth = 6; x.strokeStyle = '#3d2763'; x.beginPath(); x.arc(px, py, R, 0, 7); x.stroke(); x.lineWidth = 3.2; x.strokeStyle = dead ? '#ffd95e' : '#ffffff'; x.stroke(); }
    x.save(); x.translate(px, py + 21); x.rotate(spin + (pu < 1 || hit ? Math.sin(t * 45) * 0.12 : Math.sin(t * 1.3 + m.i) * 0.03));
if ((m.shown || m.lv) === 3) { const R = 40 + Math.sin(t * 4) * 3, c = { ice: '140,225,255', fire: '255,140,50', plant: '190,235,110' }[m.t], g = x.createRadialGradient(0, -24, 8, 0, -24, R); g.addColorStop(0, `rgba(${c},.65)`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.beginPath(); x.arc(0, -24, R, 0, 7); x.fill(); }
    x.drawImage(im, (-s * (1 + br)) / 2, -s * (1 - br), s * (1 + br), s * (1 - br));
    x.restore();
    if (k !== 1) return;
    if (!calm.matches && Math.random() < 0.05 * m.lv) P.add(Object.assign({ x: px + (Math.random() - 0.5) * 30, y: py, vx: 0, vy: -22, s: 2 + Math.random() * 2.5, life: 1.1, soft: 1 }, KIT[m.t](), { g: 0 }));
    if (m.hold && img.kitten.naturalWidth) for (let q = 0; q < m.hold; q++) { // kittens it holds on to
      const kx = px + (q ? 17 : -17), ky = py - 15 + Math.sin(t * 4 + q * 2) * 1.5; x.fillStyle = '#ffffdf'; x.strokeStyle = '#432b52'; x.lineWidth = 2; x.beginPath(); x.arc(kx, ky, 11, 0, 7); x.fill(); x.stroke(); x.drawImage(img.kitten, kx - 10, ky - 7, 20, 14);
    }
    if (m.hp) { // lines still needed
      const n = hpOf(m.t, m.lv), w = 26 / n; x.fillStyle = '#2c1a40'; x.beginPath(); x.roundRect(px - 22, py + 14, 28, 7, 3.5); x.fill();
      for (let q = 0; q < n; q++) { x.fillStyle = q >= m.hp ? '#5a4568' : q >= m.hp - hit && Math.sin(t * 12) > -0.2 ? '#ffffff' : '#ff5d5d'; x.beginPath(); x.roundRect(px - 21 + q * w + 0.6, py + 15.2, w - 1.2, 4.6, 2); x.fill(); }
    }
    if (!G.ticks(m)) return; // the number only appears once this kind has a form it can grow into
    const ticks = true, hot = m.left <= 3, bs = hot ? 9.5 + Math.sin(t * 8) : 9; // countdown to the next level
    x.fillStyle = !ticks ? '#432b52' : hot ? '#f5141c' : '#503685'; x.strokeStyle = '#ffffdf'; x.lineWidth = 1.8; x.beginPath(); x.arc(px + 17, py + 17, bs, 0, 7); x.fill(); x.stroke();
    x.font = '700 12.5px Averia Libre, sans-serif'; x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ticks ? m.left : '∞', px + 17, py + 18);
  }
  function drawEffects(x, t) {
    effects = effects.filter((e) => {
      const u = (t - e.t0) / e.life; if (u >= 1) return false; if (u < 0) return true;
      x.save();
      if (e.k === 'hold') drawMonster(x, { ...e.m, born: 0, hp: 0, left: e.m.left }, t);
      if (e.k === 'gift') {
        const s = 46 * back(clamp(u / 0.25)) * (u > 0.8 ? (1 - u) / 0.2 : 1), im = e.item ? img['i' + e.item] : img.coin; if (s > 0 && im.naturalWidth) { const r = im.naturalWidth / im.naturalHeight, w = r > 1 ? s : s * r; x.drawImage(im, e.x - w / 2, e.y - 34 * ease(u) - w / r / 2, w, w / r); }
      }
      if (e.k === 'cat') { // the freed kitten hops up to the counter
        const v = clamp((u - 0.3) / 0.7), q = v * v * (3 - 2 * v), y0 = e.y - Math.sin(Math.min(1, u / 0.3) * Math.PI) * 26, bx1 = 332, by1 = L.goal + 24;
        const X = (1 - q) * (1 - q) * e.x + 2 * q * (1 - q) * (e.x + 30) + q * q * bx1, Y = (1 - q) * (1 - q) * y0 + 2 * q * (1 - q) * (Math.min(e.y, by1) - 60) + q * q * by1, s = 50 * (u < 0.15 ? u / 0.15 : 1 - q * 0.45);
        x.translate(X, Y); x.rotate(Math.sin(u * 18) * 0.15); if (e.im.naturalWidth) x.drawImage(e.im, -s / 2, -s * 0.55, s, s * 1.09);
      }
      if (e.k === 'ring') { x.globalAlpha = 1 - u; x.strokeStyle = e.c; x.lineWidth = 14 * (1 - u) + 1; x.beginPath(); x.arc(e.x, e.y, e.R * ease(u), 0, 7); x.stroke(); }
      if (e.k === 'ball') { x.globalAlpha = 1 - u; const R = 80 * ease(u) + 6, g = x.createRadialGradient(e.x, e.y, 0, e.x, e.y, R); g.addColorStop(0, '#fffbe0'); g.addColorStop(0.5, '#ffb347'); g.addColorStop(1, '#ff6a2a00'); x.fillStyle = g; x.beginPath(); x.arc(e.x, e.y, R, 0, 7); x.fill(); }
      if (e.k === 'gone') { drawMonster(x, Object.assign({}, e.m, { born: 0, punch: 0 }), t, (1 + Math.sin(u * 3) * 0.35) * (1 - u * u), u * 6); }
      if (e.k === 'bolt') {
        x.lineJoin = 'round'; x.globalAlpha = u < 0.55 || Math.floor(u * 22) % 2 ? 1 : 0.2;
        if (e.n !== Math.floor(u * 9)) { e.n = Math.floor(u * 9); e.p = []; for (let y = -10; y <= L.board + 356; y += 26) e.p.push([e.x + (Math.random() - 0.5) * 26, y]); }
        for (const [w, c] of [[22, '#ffd84a55'], [11, '#ffe781'], [4.5, '#fff']]) { x.strokeStyle = c; x.lineWidth = w * (1 - u * 0.5); x.beginPath(); e.p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); }
      }
      if (e.k === 'water') {
        const head = 16 + 420 * Math.min(1, u * 1.6), tail = 16 + 420 * Math.max(0, u * 1.9 - 0.9);
        x.beginPath(); x.rect(16, 0, 358, H); x.clip();
        for (const [h, c, o] of [[21, '#3a9fd8dd', 0], [15, '#6fd0f5dd', 1.4], [6, '#e2faffdd', 2.4]]) { x.fillStyle = c; x.beginPath(); for (let a = tail; a <= head; a += 6) x.lineTo(a, e.y - h + Math.sin(a / 13 - t * 16 + o) * 4); for (let a = head; a >= tail; a -= 6) x.lineTo(a, e.y + h + Math.sin(a / 11 - t * 14 + o) * 4); x.fill(); }
        if (!calm.matches && head < 380) P.burst(3, (_, a, r) => ({ x: head - 6, y: e.y, vx: 60 + r * 120, vy: (Math.random() - 0.6) * 240, g: 500, s: 2 + r * 4, life: 0.5, k: 'drop', c: '#a9ebff' }));
      }
      x.restore(); return true;
    });
    floats = floats.filter((f) => {
      const u = (t - f.t0) / (f.life || 0.8); if (u >= 1) return false; if (u < 0) return true;
      const s = u < 0.2 ? back(u / 0.2) : 1; x.globalAlpha = u > 0.7 ? (1 - u) / 0.3 : 1; text(x, f.text, f.x, f.y - 40 * ease(u), Math.max(1, f.s * s), f.c); x.globalAlpha = 1; return true;
    });
  }
  // While a combo is alive: what the next clear is worth, and one last chance after a miss
  function drawChain(x, t) {
    if (!G.chain || tut || G.over) return;
    const last = G.miss, s = `${last ? 'Clear now for' : 'Next clear'} X${G.chain + 1}`, y = L.board + 365, k = last ? 1 + Math.sin(t * 9) * 0.04 : 1;
    x.save(); x.translate(195, y); x.scale(k, k); x.font = '700 14px Averia Libre, sans-serif'; const w = x.measureText(s).width + 26;
    x.fillStyle = last ? '#e2364a' : '#503685'; x.strokeStyle = '#ffffdf'; x.lineWidth = 2.5; x.beginPath(); x.roundRect(-w / 2, -13, w, 26, 13); x.fill(); x.stroke();
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, 0, 1); x.restore();
  }
  function drawTray(x, t) {
    const z = G.zones(); drawChain(x, t);
    G.tray.forEach((p, s) => {
      if (!p || (drag && drag.s === s && drag.moved)) return;
      const u = clamp((t - trayIn[s]) / 0.38); if (u <= 0) return;
      const chosen = sel === s || (cur && cur.s === s) || (drag && drag.s === s);
      drawPiece(x, p, slotX(s), L.tray + (1 - ease(u)) * 40 + (chosen ? -5 + Math.sin(t * 6) * 2 : 0), 26 * Math.max(0.01, back(u)) * (chosen ? 1.12 : 1), busy || G.fitsAny(p, z) ? 1 : 0.42);
    });
    if (drag && drag.moved) { const u = clamp((t - drag.t0) / 0.14); drawPiece(x, G.tray[drag.s], drag.x, drag.y - (drag.lift + liftH(drag)) * ease(u), 26 + (PITCH - 26) * ease(u), 0.96); }
    const l = lesson(); // the paw shows the move until the player makes it
    if (!l || !modal.hidden || drag || cur || sel !== null || busy || t - idle < 0.7) return;
    const v = ((t - idle - 0.7) % 2.3) / 2.3, a = calm.matches ? 1 : v < 0.1 ? v * 10 : v > 0.85 ? (1 - v) / 0.15 : 1;
    if (l.piece) {
      const e = calm.matches ? 1 : ease(clamp((v - 0.15) / 0.55)), [h, w] = size(l.piece), px = slotX(1) + (cx(l.goal[1]) + (w * PITCH) / 2 - slotX(1)) * e, py = L.tray + (cy(l.goal[0]) + (h * PITCH) / 2 - L.tray) * e;
      drawPiece(x, l.piece, px, py, 26 + (PITCH - 26) * e, a * 0.75); drawPaw(x, px + 14, py + 24, a, 1);
    } else {
      const press = calm.matches ? 1 : 1 - 0.18 * Math.max(0, Math.sin(v * Math.PI * 4)), [px, py] = aim || l.tap ? mid(at(...l.goal)) : [55 + 93.33 * Object.keys(POWERS).indexOf(l.power), H - L.pow - 27];
      topPaw = [px + 12, py + 20, 1, press]; // drawn above the buttons
    }
  }
  let topPaw = null;
  function drawPaw(x, px, py, a, s) {
    x.globalAlpha = a; x.save(); x.translate(px, py); x.scale(s, s); x.strokeStyle = '#432b52'; x.lineWidth = 5;
    for (const pass of [0, 1]) for (const [ox, oy, r] of [[0, 9, 12], [-12, -4, 5.5], [-4.5, -10, 6], [5, -10, 6], [12.5, -4, 5.5]]) { x.beginPath(); x.arc(ox, oy, r, 0, 7); if (pass) { x.fillStyle = '#fff6e4'; x.fill(); } else x.stroke(); }
    x.restore(); x.globalAlpha = 1;
  }

  let last = 0, ambient = 0;
  function loop(ms) {
    requestAnimationFrame(loop);
    const t = ms / 1000, dt = Math.min(0.05, t - last || 0.016); last = t;
    if (!play.hidden && G) {
      const x = bx; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, 390, H);
      shake *= Math.pow(0.002, dt); if (shake < 0.3) shake = 0;
      const sx = Math.sin(t * 71) * shake, sy = Math.cos(t * 87) * shake;
      x.save(); x.translate(sx, sy); drawBoard(x, t, dt); x.restore();
      drawTray(x, t); P.step(dt, x); drawEffects(x, t);
      if (flash) { const u = (t - flash.t0) / 0.3; if (u >= 1) flash = null; else if (!calm.matches) { x.globalAlpha = 0.45 * (1 - u); x.fillStyle = flash.c; x.fillRect(0, 0, 390, H); x.globalAlpha = 1; } }
    }
    fxc.clearRect(0, 0, 390, H);
    if ((!home.hidden || !village.hidden) && modal.hidden && !calm.matches && (ambient -= dt) < 0) { // drifting petals and fireflies
      ambient = 0.3;
      Q.add({ x: Math.random() * 460 - 30, y: -12, vx: -14, vy: 34 + Math.random() * 26, sway: 26, drag: 1, vr: 1.4, s: 5 + Math.random() * 5, life: H / 42, k: 'petal', c: ['#d9a3e0', '#f6bfe0', '#b98be0'][Math.floor(Math.random() * 3)], al: 0.9 });
      Q.add({ x: Math.random() * 390, y: H * (0.45 + Math.random() * 0.5), vx: 6, vy: -9, sway: 14, drag: 1, s: 1.6 + Math.random() * 1.6, life: 3.5, soft: 1, k: 'spark', c: '#ffe9a0' });
    }
    Q.step(dt, fxc);
    if (topPaw) { drawPaw(fxc, ...topPaw); topPaw = null; }
  }

  // ---------- boot ----------
  $('.tovil').hidden = !VILLAGE;
  $('#vilpic').innerHTML = Vil.draw(Vil.LIST[0], 1);
  $$('.coin').forEach((e) => (e.innerHTML = Art.pic('coin-plus')));
  Art.tilesReady.then(layout);
  applySound(); layout(); syncHud();
  addEventListener('resize', () => { layout(); fitModal(); });
  setInterval(() => { if (play.hidden) syncHud(); const c = $('[data-clock]'); if (c) c.textContent = clock(); }, 1000);
  document.fonts && Promise.all([document.fonts.load('400 30px "Cherry Bomb One"'), document.fonts.load('700 12px "Averia Libre"')]).catch(() => {});
  requestAnimationFrame(loop);
  if (location.hostname === '127.0.0.1') window.__cat = { get G() { return G; }, set G(v) { G = v; }, get S() { return S; }, start, drop, lose, comboText, evolveFx, get L() { return L; }, enter };
})();
