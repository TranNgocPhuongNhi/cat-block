/* Cat Block rules. Pure logic, no drawing or sound, so it can be tested on its own.
   Section numbers refer to the Game Design Document v1.0. */
(function (root) {
  const N = 8;
  const EMPTY = 0;

  // 4.2 Block types. Each shape is a list of [row, col].
  const SHAPES = {
    single: [[0, 0]],
    h2: [[0, 0], [0, 1]],
    v2: [[0, 0], [1, 0]],
    h3: [[0, 0], [0, 1], [0, 2]],
    v3: [[0, 0], [1, 0], [2, 0]],
    sq2: [[0, 0], [0, 1], [1, 0], [1, 1]],
    sq3: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]],
    lv: [[0, 0], [1, 0], [2, 0], [2, 1]],
    lvm: [[0, 1], [1, 1], [2, 1], [2, 0]],
    lh: [[0, 0], [0, 1], [0, 2], [1, 0]],
    lhm: [[0, 0], [0, 1], [0, 2], [1, 2]],
    th: [[0, 0], [0, 1], [0, 2], [1, 1]],
    thm: [[1, 0], [1, 1], [1, 2], [0, 1]],
    tv: [[0, 0], [1, 0], [2, 0], [1, 1]],
    tvm: [[0, 1], [1, 1], [2, 1], [1, 0]],
  };
  // How often each type is drawn. L and T types share their weight between mirrored forms.
  const WEIGHT = { single: 6, h2: 9, v2: 9, h3: 11, v3: 11, sq2: 12, sq3: 6, lv: 5, lvm: 5, lh: 5, lhm: 5, th: 4, thm: 4, tv: 4, tvm: 4 };
  const COLORS = 5;

  // ---------------------------------------------------------------- level plan
  // A chapter is 10 levels. Chapter c brings one new thing: kind (c-1)%3 at form floor((c-1)/3)+1.
  //   debut(kind i, form f) = 10 * (i + 1 + 3 * (f - 1))    ice 10 40 70, fire 20 50 80, plant 30 60 90
  //   timer(kind i, form f) = debut + 5                     only a form the player has met can be grown into
  const KINDS = ['ice', 'fire', 'plant'];
  const debut = (t, f) => 10 * (KINDS.indexOf(t) + 1 + 3 * (f - 1));
  const formOf = (t, lv) => [3, 2, 1].find((f) => lv >= debut(t, f)) || 0;           // strongest form met so far
  const growTo = (t, lv) => [3, 2].find((f) => lv >= debut(t, f) + 5) || 0;           // form the timer can reach, 0 = no timer
  // Placements on a timer follow how hard the monster is to tame: its health times a factor for its kind
  const PACE = { ice: 9, fire: 11, plant: 15 };
  const fuse = (t, lv) => hpOf(t, lv) * PACE[t];
  // Order of the levels inside a chapter. Three patterns take turns, so that no two chapters in a row feel alike.
  // x0 brings something new, x5 is the twist and x9 the finale in all of them.
  const PATTERNS = [
    ['practice', 'mix', 'guard', 'kits', 'calm', 'mix', 'ambush'],
    ['practice', 'kits', 'ambush', 'mix', 'calm', 'guard', 'mix'],
    ['mix', 'practice', 'calm', 'ambush', 'kits', 'mix', 'guard'],
  ];
  const roleOf = (lv) => {
    const d = lv % 10, ch = Math.floor(lv / 10);
    if (ch < 1) return '';
    if (lv === 45) return 'timer';              // the timer is new: one monster at a time
    if (lv === 48) return 'twist';              // now two at once, both on a timer
    if (d === 5) return ch >= 8 ? 'hard' : 'twist';
    return d === 0 ? 'debut' : d === 9 ? 'finale' : PATTERNS[(ch - 1) % 3][d < 5 ? d - 1 : d - 2];
  };

  // 6.3 Target score = 100 * level ^ 1.2, flattened so that a round stays at 40 to 80 turns
  const target = (lv) => Math.min(Math.floor(100 * Math.pow(lv, 1.2)), 800 + 2 * Math.min(100, lv));

  function planOf(lv, rnd = Math.random) {
    const d = lv % 10, ch = Math.floor(lv / 10), any = (l) => l[Math.floor(rnd() * l.length)];
    const score = (k = 1) => ({ type: 'score', need: Math.round(target(lv) * k), got: 0 });
    const kits = (n) => ({ type: 'rescue', need: n, got: 0 }), hunt = (n) => ({ type: 'hunt', need: n, got: 0 });
    if (lv < 10) return { goal: d % 3 ? score() : kits(d === 3 ? 3 : 7), mons: [], wave: [], most: 1 };
    const met = KINDS.filter((t) => formOf(t, lv)), star = ch < 10 ? KINDS[(ch - 1) % 3] : any(KINDS), f = formOf(star, lv);
    const soft = (t) => Math.max(1, formOf(t, lv) - 1);
    const one = () => { const t = any(met); return [t, rnd() < 0.5 ? soft(t) : Math.min(2, formOf(t, lv))]; };
    const n = Math.min(14, 10 + Math.floor(ch / 2));
    switch (roleOf(lv)) {
      case 'debut': { const k = f > 1 || star === 'plant' ? 2 : 3; return { goal: hunt(k), mons: [[star, f]], wave: [[star, star === 'plant' ? 1 : soft(star)], [star, f === 3 ? 2 : f]].slice(0, k - 1), most: 1, tag: 'debut' }; } // something new
      case 'practice': return { goal: score(0.9), mons: [[star, Math.min(2, f)]], wave: [], most: 1 };                                      // practise it
      case 'mix': return { goal: kits(n), mons: [d < 5 ? [star, soft(star)] : one()], wave: [], most: 1, hold: 2, tag: 'mix' };             // a monster holds two of the kittens
      case 'guard': return { goal: score(), mons: [one()], wave: [], most: 1 };
      case 'kits': return { goal: kits(n + 2), mons: [], wave: [], most: 1, tag: 'rest' };                                                  // breather
      case 'calm': return { goal: score(0.75), mons: [], wave: [], most: 1, tag: 'rest' };
      case 'ambush': return { goal: score(), mons: [], wave: [], most: 1, ambush: one(), tag: 'ambush' };                                   // looks calm, is not
      case 'timer': return { goal: hunt(3), mons: [[star, 1]], wave: [[star, 1], [star, 1]], most: 1, tag: 'timer' };
      case 'hard': return { goal: hunt(2), mons: [[star, 2]], wave: [[star === 'fire' ? 'ice' : 'fire', 2]], most: 1, tag: 'hard' };
      case 'twist': {
        const other = star === 'fire' ? 'ice' : 'fire', pair = lv > 20;
        const list = pair ? [[star, soft(star)], [other, soft(other)], [star, soft(star)]] : [[star, 1], [star, 1], [star, 1]];
        if (pair) list.push([other, 1]);
        return { goal: hunt(list.length), mons: list.slice(0, 2), wave: list.slice(2), most: 2, tag: 'twist' };
      }
      default: {                                                                                                                            // chapter finale
        const a = one(), rest = met.filter((t) => t !== a[0]);
        return { goal: kits(n), mons: rest.length ? [a, [any(rest), 1]] : [a], wave: [], most: 2, hold: 1, tag: 'finale' };
      }
    }
  }
  // How kind the block dealer is: the share of blocks drawn from those that could finish a line.
  // It swings inside a chapter (rest easy, finale tense) and tightens slowly from chapter to chapter.
  const MOOD = { rest: 0.5, debut: 0.42, timer: 0.42, hard: 0.42, mix: 0.4, twist: 0.36, ambush: 0.36, finale: 0.34 };
  const luckOf = (lv) => (lv < 10 ? 0.35 : (MOOD[planOf(lv, () => 0).tag] ?? 0.44) - 0.006 * Math.min(10, Math.floor(lv / 10)));
  const goalOf = (lv) => planOf(lv, () => 0).goal;
  const MOST = 72; // combo points that carry over at most
  // Lines needed to tame a monster, by kind and level. Few lines can reach a plant, so it needs fewer.
  const HP = { ice: [2, 3, 4], fire: [2, 3, 4], plant: [2, 2, 3] };
  const hpOf = (t, lv) => HP[t][lv - 1];


  const rc = (i) => [Math.floor(i / N), i % N];
  const at = (r, c) => (r < 0 || c < 0 || r >= N || c >= N ? -1 : r * N + c);

  function pick(rnd, list) { return list[Math.floor(rnd() * list.length)]; }

  function draw(rnd) {
    let t = 0;
    for (const k in WEIGHT) t += WEIGHT[k];
    let x = rnd() * t;
    for (const k in WEIGHT) { x -= WEIGHT[k]; if (x < 0) return { s: k, c: 1 + Math.floor(rnd() * COLORS) }; }
    return { s: 'single', c: 1 };
  }

  class Game {
    constructor(level, rnd = Math.random) {
      this.rnd = rnd;
      this.level = level;
      this.target = target(level);
      this.score = 0;
      this.chain = 0;      // clearing turns in a row, one miss in between is allowed
      this.miss = 0;
      this.prev = 0;       // points of the previous combo
      this.grid = Array(N * N).fill(EMPTY);
      this.mons = [];
      this.vines = [];     // cells overgrown because of water
      this.tray = [null, null, null];
      this.over = false;
      const plan = planOf(level, rnd);
      this.goal = plan.goal;
      this.cats = [];      // cells whose block holds a kitten
      this.gifts = [];     // cells whose block holds a present
      this.queue = 0;      // kittens still to arrive inside blocks
      this.wave = plan.wave; // monsters still to appear, as [kind, form]
      this.most = plan.most;
      this.tag = plan.tag || '';
      this.ambush = plan.ambush || null;
      // A surprise: about one round in four hides a present in a block, somewhere in the first dozen hands
      this.present = level > 3 && rnd() < 0.25 ? 2 + Math.floor(rnd() * 9) : 0;
      for (const [t, f] of plan.mons) { const m = this.spawn(t, f); if (plan.hold) m.hold = plan.hold; }
      if (this.goal.type === 'rescue') this.trap(2);
      // Tense levels open on a messier board
      const mess = { twist: 3, ambush: 6, finale: 9 }[this.tag], z = this.zones();
      for (let k = 0; k < mess + level / 10; k++) { const i = Math.floor(rnd() * N * N); if (!this.grid[i] && !this.mon(i) && !z.has(i)) this.grid[i] = 1 + Math.floor(rnd() * COLORS); }
      this.deal();
    }
    // Kittens stuck in blocks, each with a few blocks beside it so there is a row to work on
    trap(n) {
      const z = this.zones(), rows = [];
      this.queue = this.goal.need - n - this.held();
      for (let t = 0; t < 200 && n > 0; t++) {
        const r = 2 + Math.floor(this.rnd() * (N - 2)), c = Math.floor(this.rnd() * N), i = at(r, c);
        if (rows.some((x) => Math.abs(x - r) < 2) || this.mon(i) || z.has(i) || this.mons.some((m) => m.t === 'ice' && rc(m.i).some((v, k) => v === [r, c][k]))) continue;
        rows.push(r); n--; this.cats.push(i); this.grid[i] = 1 + Math.floor(this.rnd() * COLORS);
        for (let k = 0, left = 3; k < N && left; k++) { const j = at(r, (c + 1 + k * 3) % N); if (!this.grid[j] && !this.mon(j) && !z.has(j)) { this.grid[j] = 1 + Math.floor(this.rnd() * COLORS); left--; } }
      }
      this.queue += n;
    }
    free(cells) { const out = this.cats.filter((c) => cells.includes(c)); this.cats = this.cats.filter((c) => !cells.includes(c)); if (this.goal.type === 'rescue') this.goal.got += out.length; return out; }
    held() { return this.mons.reduce((a, m) => a + (m.hold || 0), 0); }
    // Kittens let go by monsters that just left, one cell for each
    drain() { const o = this.loose || []; this.loose = []; return o; }
    // A third clear in a combo sets one more kitten free, wherever it is
    lure(cell) {
      if (this.goal.type !== 'rescue' || this.won()) return [];
      const p = this.tray.find((x) => x && x.cat >= 0);
      if (this.cats.length) return this.free([this.cats[Math.floor(this.rnd() * this.cats.length)]]);
      if (this.queue > 0) this.queue--; else if (p) delete p.cat; else return [];
      this.goal.got++; return [cell];
    }
    progress() { return this.goal.type === 'score' ? this.score : this.goal.got; }
    won() { return this.progress() >= this.goal.need; }
    // The next monster steps in when there is room for it, or when an ambush is due
    refill() {
      if (this.guide || this.won()) return [];
      const out = [];
      while (this.wave.length && this.mons.length < this.most) out.push(this.spawn(...this.wave.shift()));
      if (this.ambush && this.progress() >= this.goal.need * 0.35) { out.push(this.spawn(...this.ambush)); this.ambush = null; }
      return out;
    }
    ticks(m) { return m.lv < growTo(m.t, this.level); } // does this monster have a timer?
    opened(cells) { const out = this.gifts.filter((c) => cells.includes(c)); this.gifts = this.gifts.filter((c) => !cells.includes(c)); return out; }
    static load(o, rnd = Math.random) {
      const g = Object.create(Game.prototype);
      Object.assign(g, { cats: [], gifts: [], queue: 0, miss: 0, present: 0, wave: [], most: 1, ambush: null, goal: { type: 'score', need: target(o.level), got: 0 } }, JSON.parse(JSON.stringify(o)), { rnd });
      if (!Array.isArray(g.wave)) g.wave = Array(g.wave).fill([o.mons[0] ? o.mons[0].t : 'ice', 1]);
      for (const m of g.mons) if (!m.hp) m.hp = hpOf(m.t, m.lv);
      return g;
    }
    save() { const { rnd, ...o } = this; return JSON.parse(JSON.stringify(o)); }

    spawn(t, lv) {
      let free = [];
      // From level 40 fire settles near its neighbour, so that they affect each other
      const mate = this.mons.find((m) => m.t !== t && (m.t === 'fire' || t === 'fire'));
      if (mate) {
        const [a, b] = rc(mate.i);
        for (let i = 0; i < N * N; i++) { const [r, c] = rc(i); if (Math.max(Math.abs(a - r), Math.abs(b - c)) === 2 && r > 0 && c > 0 && r < N - 1 && c < N - 1 && !this.mon(i)) free.push(i); }
      }
      const near = free.length > 0;
      for (let i = 0; i < N * N && !near; i++) {
        const [r, c] = rc(i);
        if (this.mons.some((m) => { const [a, b] = rc(m.i); return Math.abs(a - r) < 3 && Math.abs(b - c) < 3; })) continue;
        // Ice locks a row and a column, so it stays near the rim where it hurts least
        if (t === 'ice' && r > 1 && r < N - 2 && c > 1 && c < N - 2) continue;
        if (t === 'fire' && (r < 1 || c < 1 || r > N - 2 || c > N - 2)) continue;
        // Vines run along diagonals: close to a corner most of them fall outside the grid
        if (t === 'plant' && (Math.min(r, N - 1 - r) > 1 || Math.min(c, N - 1 - c) > 1)) continue;
        free.push(i);
      }
      // A monster arriving mid round prefers an empty cell, and pushes a block out if it must
      if (!free.length) for (let i = 0; i < N * N; i++) if (!this.mon(i)) free.push(i);
      const empty = free.filter((i) => !this.grid[i]), calm = free.filter((i) => !this.cats.includes(i));
      const m = { t, lv, hp: hpOf(t, lv), i: pick(this.rnd, empty.length ? empty : calm.length ? calm : free), left: fuse(t, lv) };
      this.grid[m.i] = EMPTY; this.free([m.i]); this.opened([m.i]);
      this.mons.push(m);
      return m;
    }
    mon(i) { return this.mons.find((m) => m.i === i); }

    // Cells where no block may be placed: Map(cell -> 'fire' | 'vine')
    zones() {
      const z = new Map();
      for (const m of this.mons) {
        const [r, c] = rc(m.i);
        if (m.t === 'fire') {
          const d = [[0, -1], [0, 1]];
          if (m.lv > 1) d.push([-1, 0]);
          if (m.lv > 2) d.push([1, 0]);
          for (const [a, b] of d) { const k = at(r + a, c + b); if (k >= 0) z.set(k, 'fire'); }
        }
        if (m.t === 'plant') {
          for (let n = 1; n <= m.lv; n++)
            for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) { const k = at(r + a * n, c + b * n); if (k >= 0) z.set(k, 'vine'); }
        }
      }
      for (const v of this.vines) z.set(v, 'vine');
      return z;
    }
    cells(piece, r, c) { return SHAPES[piece.s].map(([a, b]) => at(r + a, c + b)); }
    fits(piece, r, c, z = this.zones()) {
      return this.cells(piece, r, c).every((k) => k >= 0 && !this.grid[k] && !this.mon(k) && !z.has(k));
    }
    fitsAny(piece, z = this.zones()) {
      for (let i = 0; i < N * N; i++) if (this.fits(piece, ...rc(i), z)) return true;
      return false;
    }
    canMove() { const z = this.zones(); return this.tray.some((p) => p && this.fitsAny(p, z)); }

    // How close the round is to being lost: 0 fine, 1 getting tight, 2 nearly out of places. Counts places per block left.
    danger() {
      const z = this.zones(), left = this.tray.filter(Boolean); let n = 0;
      for (const p of left) for (let i = 0; i < N * N; i++) if (this.fits(p, ...rc(i), z)) n++;
      const k = left.length ? n / left.length : 99;
      return k <= 3 ? 2 : k <= 6 ? 1 : 0;
    }
    // Blocks that could finish a line right now
    helpers(z) {
      const out = [];
      for (const s in SHAPES) {
        const p = { s, c: 1 };
        for (let i = 0; i < N * N; i++) {
          const [r, c] = rc(i);
          if (!this.fits(p, r, c, z)) continue;
          const l = this.lines(this.cells(p, r, c));
          if (l.rows.length + l.cols.length) { out.push(s); break; }
        }
      }
      return out;
    }
    clearTray() { for (const p of this.tray) { if (p && p.cat >= 0) this.queue++; if (p && p.gift >= 0) this.present = 1; } this.tray = [null, null, null]; }
    deal() {
      // Three random blocks. A share of them is drawn from the blocks that could finish a line,
      // which keeps chain combos alive. A hand in which some block has no home is redrawn.
      const z = this.zones();
      const help = this.helpers(z);
      const luck = luckOf(this.level), tries = ['twist', 'ambush', 'finale'].includes(this.tag) ? 3 : 12;
      for (const p of this.tray) { if (p && p.cat >= 0) this.queue++; if (p && p.gift >= 0) this.present = 2; } // whatever a swapped block held comes back later
      let hand, best = -1;
      for (let n = 0; n < tries && best < 3; n++) {
        const h = [0, 1, 2].map(() => {
          const p = draw(this.rnd);
          if (help.length && this.rnd() < luck) p.s = pick(this.rnd, help);
          return p;
        });
        const ok = h.filter((p) => this.fitsAny(p, z)).length;
        if (ok > best) { best = ok; hand = h; }
      }
      if (this.queue > 0 && this.cats.length < 3) { const p = pick(this.rnd, hand); p.cat = Math.floor(this.rnd() * SHAPES[p.s].length); this.queue--; }
      if (this.present > 0 && --this.present === 0) { const p = hand.find((q) => !(q.cat >= 0)); if (p) p.gift = Math.floor(this.rnd() * SHAPES[p.s].length); }
      this.tray = hand;
    }

    // Damage these lines would do: 1 for each line beside a monster or through it, and 1 more in a combo
    foresee({ rows, cols }, combo = this.chain > 0) {
      const out = new Map();
      for (const m of this.mons) {
        const [r, c] = rc(m.i), far = m.lv === 3 ? 2 : 1, n = rows.filter((k) => Math.abs(k - r) <= far).length + cols.filter((k) => Math.abs(k - c) <= far).length; // a giant is hit from two cells away
        // (a level 3 fire burns every line right beside it, so without this nothing could reach it)
        if (n) out.set(m, n + (combo ? 1 : 0));
      }
      return out;
    }
    strike(lines) {
      const hurt = [], tamed = [], burned = [];
      for (const [m, n] of this.foresee(lines)) { m.hp -= n; (m.hp <= 0 ? tamed : hurt).push(m); }
      // A tamed monster leaves with a bang that frees the space around it
      const boom = [];
      for (const m of tamed) for (const k of Game.area('bomb', m.i)) if (this.grid[k]) { boom.push({ i: k, c: this.grid[k] }); this.grid[k] = EMPTY; }
      this.remove(tamed);
      // A fire that is hit lashes out at its neighbours, which the player can use
      for (const m of [...hurt, ...tamed]) if (m.t === 'fire') burned.push(...this.flare(m));
      return { combo: this.chain > 0, hurt: hurt.filter((m) => !burned.some((b) => b.m === m)), tamed: tamed, boom, burned };
    }
    // A fire that flares melts ice and burns plants within two cells. A plant feeds it back to full health.
    flare(f) {
      const out = [], [a, b] = rc(f.i);
      for (const m of this.mons.slice()) {
        const [r, c] = rc(m.i);
        if (m === f || m.t === 'fire' || Math.max(Math.abs(a - r), Math.abs(b - c)) > 2) continue;
        if (m.t === 'ice' && m.lv > 1) { m.lv--; m.hp = hpOf(m.t, m.lv); m.left = fuse(m.t, m.lv); out.push({ m, by: f }); }
        else { this.remove([m]); out.push({ m, by: f, gone: true }); if (m.t === 'plant' && this.mons.includes(f)) f.hp = hpOf(f.t, f.lv); }
      }
      return out;
    }

    // 4.3 Full rows and columns. Ice locks its own row and column. Fire and plant count as filled but stay.
    lines(extra = []) {
      const full = (i) => this.grid[i] || extra.includes(i);
      const rows = [], cols = [];
      for (let k = 0; k < N; k++) {
        for (const [out, idx] of [[rows, (j) => k * N + j], [cols, (j) => j * N + k]]) {
          let ok = true, blocks = 0;
          for (let j = 0; j < N && ok; j++) {
            const i = idx(j), m = this.mon(i);
            if (m) { if (m.t === 'ice') ok = false; }
            else if (full(i)) blocks++;
            else ok = false;
          }
          if (ok && blocks) out.push(k);
        }
      }
      return { rows, cols };
    }
    static cellsOf({ rows, cols }) {
      const s = new Set();
      for (const r of rows) for (let c = 0; c < N; c++) s.add(r * N + c);
      for (const c of cols) for (let r = 0; r < N; r++) s.add(r * N + c);
      return [...s];
    }

    place(slot, r, c) {
      const p = this.tray[slot];
      if (!p || !this.fits(p, r, c)) return null;
      const cells = this.cells(p, r, c);
      for (const k of cells) this.grid[k] = p.c;
      this.tray[slot] = null;
      const ev = { cells, placed: cells.length, lines: this.lines(), cleared: [], pts: 0, chain: 0, evolved: [], burned: [], hurt: [], tamed: [], boom: [], freed: [], opened: [], came: [], dealt: false };
      if (p.gift >= 0) this.gifts.push(cells[p.gift]);
      if (p.cat >= 0) this.cats.push(cells[p.cat]);
      this.score += cells.length;                       // 5.1 +1 per cell
      const n = ev.lines.rows.length + ev.lines.cols.length;
      if (n) {
        ev.cleared = Game.cellsOf(ev.lines).filter((k) => this.grid[k]).map((k) => ({ i: k, c: this.grid[k] }));
        for (const x of ev.cleared) this.grid[x.i] = EMPTY;
        ev.freed = this.free(ev.cleared.map((x) => x.i));
        Object.assign(ev, this.strike(ev.lines));
        ev.freed.push(...this.free(ev.boom.map((x) => x.i)));
        ev.opened = this.opened([...ev.cleared, ...ev.boom].map((x) => x.i));
        ev.freed.push(...this.drain());
        this.chain++; this.miss = 0;
        this.prev = 18 * n + Math.min(MOST, this.prev); // 5.2 previous combo points are added, up to a limit
        ev.pts = this.prev;
        this.score += ev.pts;
        if (this.chain % 3 === 0) { ev.lured = this.lure(cells[0]); ev.freed.push(...ev.lured); }
      } else if (this.chain && !this.miss) this.miss = 1; // one miss is forgiven
      else { this.chain = 0; this.prev = 0; this.miss = 0; }
      ev.chain = this.chain;
      ev.win = this.won();
      if (!ev.win) {
        for (const m of this.mons.slice()) {
          if (!this.mons.includes(m) || !this.ticks(m) || --m.left > 0) continue;
          m.lv++; m.hp = hpOf(m.t, m.lv); ev.evolved.push(m);
          m.left = fuse(m.t, m.lv);
          if (m.t === 'fire') ev.burned.push(...this.flare(m));
        }
        ev.freed.push(...this.drain());
        ev.win = this.won();
        if (!ev.win) ev.came = this.refill();
        if (this.tray.every((x) => !x)) { this.deal(); ev.dealt = true; }
      }
      this.over = ev.win;
      return ev;
    }

    // 4.6 and 6.2 Power-ups
    evolve(m) { m.hp = hpOf(m.t, m.lv); if (m.lv < formOf(m.t, this.level)) { m.lv++; m.hp = hpOf(m.t, m.lv); m.left = fuse(m.t, m.lv); return true; } return false; }
    blast(area, kind) {
      const ev = { cleared: [], hit: [], gone: [], evolved: [], immune: [], burned: [], freed: this.free(area), opened: this.opened(area), healed: [], came: [] };
      for (const k of area) {
        if (this.grid[k]) { ev.cleared.push({ i: k, c: this.grid[k] }); this.grid[k] = EMPTY; }
        const m = this.mon(k);
        if (!m) continue;
        if (m.t === 'fire') { if (kind === 'bomb') { (this.evolve(m) ? ev.evolved : ev.healed).push(m); ev.burned.push(...this.flare(m)); } else ev.immune.push(m); }
        else if (m.lv === 3) ev.immune.push(m);
        else if (m.t === 'ice' && m.lv > 1) { m.lv--; m.hp = hpOf(m.t, m.lv); m.left = fuse(m.t, m.lv); ev.hit.push(m); }  // one ice layer per hit
        else ev.gone.push(m);
      }
      this.vines = this.vines.filter((v) => !area.includes(v));
      this.remove(ev.gone.filter((m) => this.mons.includes(m)));
      ev.freed.push(...this.drain());
      ev.gone = ev.gone.filter((m) => !ev.burned.some((b) => b.m === m));
      ev.came = this.refill();
      return ev;
    }
    remove(list) {
      if (this.goal.type === 'hunt') this.goal.got += list.length;
      for (const m of list) for (let k = 0; k < (m.hold || 0); k++) { this.goal.got++; (this.loose = this.loose || []).push(m.i); }
      this.mons = this.mons.filter((m) => !list.includes(m));
      if (!this.mons.some((m) => m.t === 'plant')) this.vines = [];
    }
    static area(kind, i) {
      const [r, c] = rc(i), out = [];
      if (kind === 'bomb') { for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const k = at(r + a, c + b); if (k >= 0) out.push(k); } }
      if (kind === 'bolt') for (let a = 0; a < N; a++) out.push(at(a, c));
      if (kind === 'water') for (let b = 0; b < N; b++) out.push(at(r, b));
      return out;
    }
    use(kind, i) {
      if (kind === 'shuffle') { this.deal(); return { dealt: true }; }
      const area = Game.area(kind, i);
      if (kind !== 'water') return this.blast(area, kind);
      const ev = { cleared: [], hit: [], gone: [], evolved: [], immune: [], spread: [], burned: [], freed: [], opened: [], healed: [], came: [] };
      const z = this.zones();
      for (const k of area) {
        const m = this.mon(k);
        if (!m) continue;
        if (m.t === 'fire') (m.lv < 3 ? ev.gone : ev.immune).push(m);
        if (m.t === 'ice') (this.evolve(m) ? ev.evolved : ev.healed).push(m);
      }
      if (area.some((k) => z.get(k) === 'vine' || (this.mon(k) || {}).t === 'plant'))
        for (const k of area) if (!this.grid[k] && !this.mon(k) && !this.vines.includes(k)) { this.vines.push(k); ev.spread.push(k); }
      this.remove(ev.gone);
      ev.freed.push(...this.drain());
      ev.came = this.refill();
      return ev;
    }

    // 4.4 Reward for watching an ad after losing: make room and carry on
    revive() {
      const area = [];
      for (let r = 2; r < 6; r++) for (let c = 1; c < 7; c++) area.push(at(r, c));
      const cleared = [];
      for (const k of area) if (this.grid[k]) { cleared.push({ i: k, c: this.grid[k] }); this.grid[k] = EMPTY; }
      const freed = this.free(cleared.map((x) => x.i));
      for (let n = 0; n < 40; n++) { this.deal(); if (this.canMove()) break; }
      if (!this.canMove()) this.tray[0] = { s: 'single', c: 2 };
      this.over = false;
      return { cleared, freed, opened: this.opened(cleared.map((x) => x.i)) };
    }
  }

  root.CatRules = { N, SHAPES, hpOf, Game, target, fuse, roleOf, planOf, goalOf, debut, formOf, growTo, KINDS, rc, at };
  if (typeof module !== 'undefined') module.exports = root.CatRules;
})(typeof window !== 'undefined' ? window : globalThis);
