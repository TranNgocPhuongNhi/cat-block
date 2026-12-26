/* Drawing helpers: supplied art, paw tiles, particles */
(function () {
  // Art supplied by the designer
  const pic = (n, c = '') => `<img src="img/${n}.webp" alt="" draggable="false" class="${c}">`;
  const icon = (k) => pic('i-' + k);
  const reward = (k) => pic('t-' + k);
  const coin = () => pic('coin');
  const ui = {
    next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4.5v15a2 2 0 0 0 3 1.7L21 13.7a2 2 0 0 0 0-3.4L8 2.8a2 2 0 0 0-3 1.7Z" fill="#fff6e4" stroke="#432b52" stroke-width="5" paint-order="stroke" stroke-linejoin="round"/></svg>',
    ad: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 1l4 5 4-5" fill="none" stroke="#2d4447" stroke-width="5" stroke-linecap="round"/><rect x="1.5" y="5.5" width="21" height="16" rx="4.5" fill="#fff6e4" stroke="#2d4447" stroke-width="5" paint-order="stroke"/><path d="M8 1l4 5 4-5" fill="none" stroke="#fff6e4" stroke-width="2" stroke-linecap="round"/><text x="12" y="17" text-anchor="middle" font-size="9.5" font-weight="700" font-family="Averia Libre,sans-serif" fill="#2d4447" stroke="none">AD</text></svg>',
  };
  // --- paw tiles ---
  const TILE = [null,
    { base: '#9d69ab', top: '#c096ca', edge: '#744a82', paw: '#bb95c6', pad: '#6f4a7d', hi: '#cfabd9' },
    { base: '#e0a546', top: '#f0c479', edge: '#a8772a', paw: '#ebc27e', pad: '#9a6c2c', hi: '#f8dca6' },
    { base: '#4ccfff', top: '#92e4ff', edge: '#2aa2d2', paw: '#86dcfa', pad: '#3590b4', hi: '#b8efff' },
    { base: '#e0a1bb', top: '#f3c6d7', edge: '#b0738b', paw: '#ecc0d0', pad: '#a26f85', hi: '#f8dbe6' },
    { base: '#c2b335', top: '#ddd165', edge: '#8c8121', paw: '#d8cb74', pad: '#867b20', hi: '#ece49c' }];
  const CELL = 41.5;
  const tileArt = [null, 1, 2, 3, 4, 5].map((n) => { if (!n) return null; const i = new Image(); i.src = `img/tile-${n}.webp`; return i; });
  const tilesReady = Promise.all(tileArt.slice(1).map((i) => i.decode().catch(() => {})));
  function tile(c, k) {
    const cv = document.createElement('canvas'); cv.width = cv.height = Math.ceil(CELL * k);
    const x = cv.getContext('2d'); x.imageSmoothingQuality = 'high';
    if (tileArt[c].naturalWidth) x.drawImage(tileArt[c], 0, 0, cv.width, cv.height);
    return cv;
  }

  // --- particles ---
  class Particles {
    constructor() { this.a = []; }
    add(o) { if (this.a.length < 420) this.a.push(Object.assign({ x: 0, y: 0, vx: 0, vy: 0, g: 0, drag: 0.99, r: Math.random() * 7, vr: (Math.random() - 0.5) * 8, s: 5, life: 1, t: 0, k: 'petal', c: '#f3b6d6' }, o)); }
    burst(n, f) { for (let i = 0; i < n; i++) this.add(f(i, Math.random() * Math.PI * 2, Math.random())); }
    step(dt, x) {
      const keep = [];
      for (const p of this.a) {
        p.t += dt;
        if (p.t < 0) { keep.push(p); continue; }
        const u = p.t / p.life;
        if (u >= 1) { if (p.done) p.done(); continue; }
        if (p.to) { // homing orb on a curve
          const e = u * u * (3 - 2 * u), q = 1 - e;
          p.px = q * q * p.x + 2 * q * e * p.mx + e * e * p.to[0]; p.py = q * q * p.y + 2 * q * e * p.my + e * e * p.to[1];
        } else {
          p.vy += p.g * dt; const f = Math.pow(p.drag, dt * 60); p.vx *= f; p.vy *= f;
          p.x += (p.vx + (p.sway ? Math.sin(p.t * 1.7 + p.r) * p.sway : 0)) * dt; p.y += p.vy * dt; p.px = p.x; p.py = p.y;
        }
        p.r += p.vr * dt;
        this.draw(x, p, u);
        keep.push(p);
      }
      this.a = keep;
      x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    }
    draw(x, p, u) {
      const fade = p.soft ? Math.sin(Math.PI * u) : u > 0.65 ? (1 - u) / 0.35 : 1;
      x.save(); x.translate(p.px, p.py); x.globalAlpha = fade * (p.al || 1); x.fillStyle = p.c;
      const s = p.s;
      if (p.k === 'spark') { x.globalCompositeOperation = 'lighter'; const r = s * (1 - u * 0.6); x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill(); x.globalAlpha *= 0.22; x.beginPath(); x.arc(0, 0, r * 2.2, 0, 7); x.fill(); }
      else if (p.k === 'smoke') { x.globalAlpha *= 0.55; x.beginPath(); x.arc(0, 0, s * (0.6 + u * 1.5), 0, 7); x.fill(); }
      else {
        x.rotate(p.r);
        if (p.k === 'petal') { x.scale(1, 0.55 + 0.45 * Math.abs(Math.cos(p.r * 1.3))); x.beginPath(); x.moveTo(0, s); x.bezierCurveTo(-s * 1.1, s * 0.2, -s * 0.8, -s, -s * 0.2, -s); x.lineTo(0, -s * 0.7); x.lineTo(s * 0.2, -s); x.bezierCurveTo(s * 0.8, -s, s * 1.1, s * 0.2, 0, s); x.fill(); }
        else if (p.k === 'leaf') { x.beginPath(); x.moveTo(0, s); x.quadraticCurveTo(-s, 0, 0, -s); x.quadraticCurveTo(s, 0, 0, s); x.fill(); }
        else if (p.k === 'shard') { x.beginPath(); x.moveTo(0, -s); x.lineTo(s * 0.6, s * 0.3); x.lineTo(-s * 0.4, s * 0.8); x.fill(); }
        else if (p.k === 'chip') { x.beginPath(); x.roundRect(-s / 2, -s / 2, s, s, s * 0.28); x.fill(); }
        else if (p.k === 'star') { x.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5, r = i % 2 ? s * 0.45 : s; x.lineTo(Math.sin(a) * r, -Math.cos(a) * r); } x.fill(); }
        else if (p.k === 'paw') { for (const [a, b, r] of [[0, 0.35, 0.6], [-0.75, -0.2, 0.28], [-0.28, -0.6, 0.3], [0.28, -0.6, 0.3], [0.75, -0.2, 0.28]]) { x.beginPath(); x.arc(a * s, b * s, r * s, 0, 7); x.fill(); } }
        else { x.beginPath(); x.arc(0, 0, s, 0, 7); x.fill(); }
      }
      x.restore();
    }
  }

  window.CatArt = { icon, reward, coin, pic, ui, tile, tilesReady, TILE, CELL, Particles };
})();
