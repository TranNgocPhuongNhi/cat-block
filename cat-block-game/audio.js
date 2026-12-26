/* All music and effects are synthesised with Web Audio. No sound files. */
(function () {
  let ac, out, music, sfx, wet, noiseBuf, timer;
  const st = { music: true, sound: true, mood: 'home', step: 0, next: 0 };
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function setup(ctx) {
    ac = ctx;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 5;
    out = ac.createGain(); out.gain.value = 0.8;
    out.connect(comp).connect(ac.destination);
    music = ac.createGain(); music.gain.value = st.music ? 0.8 : 0; music.connect(out);
    sfx = ac.createGain(); sfx.gain.value = st.sound ? 2.4 : 0; sfx.connect(out);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Soft forest reverb
    const len = ac.sampleRate * 2.2, ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); for (let i = 0; i < len; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    const rv = ac.createConvolver(); rv.buffer = ir;
    wet = ac.createGain(); wet.gain.value = 0.35;
    wet.connect(rv).connect(out);
  }
  function unlock() {
    if (!ac) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      setup(new C());
      st.next = ac.currentTime + 0.15;
      timer = setInterval(schedule, 90);
    }
    if (ac.state !== 'running') ac.resume().catch(() => {});
  }

  // --- voices ---
  function tone(o) {
    const t = (o.at ?? ac.currentTime) + (o.d || 0), dur = o.t || 0.2, g = ac.createGain(), v = o.v ?? 0.2;
    const os = ac.createOscillator();
    os.type = o.w || 'sine';
    os.frequency.setValueAtTime(o.f, t);
    if (o.to) os.frequency.exponentialRampToValueAtTime(o.to, t + (o.tt || dur));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + (o.a || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let n = os;
    if (o.lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; n = n.connect(f); }
    n.connect(g); g.connect(o.bus || sfx);
    if (o.wet) { const w = ac.createGain(); w.gain.value = o.wet * ((o.bus || sfx) === music ? music.gain.value : 1); g.connect(w).connect(wet); }
    os.start(t); os.stop(t + dur + 0.05);
  }
  function noise(o) {
    const t = (o.at ?? ac.currentTime) + (o.d || 0), dur = o.t || 0.3, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; s.loop = true;
    f.type = o.type || 'bandpass'; f.Q.value = o.q ?? 1;
    f.frequency.setValueAtTime(o.f, t);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.v ?? 0.2, t + (o.a || 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(o.bus || sfx);
    if (o.wet) { const w = ac.createGain(); w.gain.value = o.wet; g.connect(w).connect(wet); }
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  const box = (m, d, v, bus, at) => { // music box / marimba
    tone({ f: hz(m), t: 0.9, v, d, at, bus, wet: 0.5 });
    tone({ f: hz(m) * 4, t: 0.16, v: v * 0.28, d, at, bus });
    tone({ f: hz(m) * 2, t: 0.4, v: v * 0.18, d, at, bus });
  };
  // A little cat: a buzzy voice sliding through two mouth shapes
  function meow(d = 0, p = 1, sad = false) {
    const t = ac.currentTime + d, dur = sad ? 0.95 : 0.42, os = ac.createOscillator(), g = ac.createGain();
    os.type = 'sawtooth';
    const c = sad ? [560, 760, 330] : [620, 980, 720];
    os.frequency.setValueAtTime(c[0] * p, t);
    os.frequency.exponentialRampToValueAtTime(c[1] * p, t + dur * 0.3);
    os.frequency.exponentialRampToValueAtTime(c[2] * p, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.2, t + 0.06);
    g.gain.setValueAtTime(0.2, t + dur * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const [a, b, q] of [[700, 1300, 5], [1900, 2500, 7]]) {
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
      f.frequency.setValueAtTime(a, t); f.frequency.linearRampToValueAtTime(b, t + dur * 0.4); f.frequency.linearRampToValueAtTime(a * 0.8, t + dur);
      os.connect(f).connect(g);
    }
    g.connect(sfx); const w = ac.createGain(); w.gain.value = 0.4; g.connect(w).connect(wet);
    os.start(t); os.stop(t + dur + 0.05);
  }

  const PENTA = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86, 88, 90, 93];
  const FX = {
    tap() { tone({ f: 520, to: 820, t: 0.09, v: 0.16 }); noise({ f: 3000, t: 0.03, v: 0.05 }); },
    pick() { tone({ f: 380, to: 640, t: 0.1, v: 0.2 }); },
    drop(n = 3) { tone({ f: 210, to: 120, t: 0.13, v: 0.42 }); tone({ f: 640 + n * 25, to: 420, t: 0.07, v: 0.13, w: 'triangle' }); noise({ f: 900, t: 0.05, v: 0.14 }); },
    back() { tone({ f: 300, to: 190, t: 0.15, v: 0.16, w: 'triangle' }); },
    clear(lines, chain) {
      const k = Math.min(7, chain - 1), n = 4 + lines * 2;
      for (let i = 0; i < n; i++) box(PENTA[Math.min(PENTA.length - 1, k + i)], i * 0.055, 0.2);
      noise({ f: 2600, to: 7000, t: 0.45, v: 0.07, q: 0.7, wet: 0.6 });
      tone({ f: 130, to: 60, t: 0.25, v: 0.3 });
      if (chain > 1) meow(0.16, Math.min(1.7, 0.95 + chain * 0.08));
    },
    orb(i = 0) { tone({ f: hz(PENTA[5 + (i % 8)]) * 2, t: 0.12, v: 0.05 }); },
    coin() { tone({ f: 988, t: 0.08, v: 0.13, w: 'square', lp: 4500 }); tone({ f: 1319, t: 0.8, v: 0.13, w: 'square', lp: 4500, d: 0.075, wet: 0.3 }); },
    shuffle() { for (let i = 0; i < 6; i++) { noise({ f: 1200 + i * 350, t: 0.07, v: 0.14, d: i * 0.05 }); tone({ f: 420 + i * 90, t: 0.07, v: 0.08, d: i * 0.05, w: 'triangle' }); } },
    bomb() { noise({ f: 1400, to: 60, t: 0.9, v: 0.75, type: 'lowpass', wet: 0.5 }); tone({ f: 130, to: 32, t: 0.7, v: 0.7 }); noise({ f: 4000, t: 0.06, v: 0.3 }); },
    bolt() { for (let i = 0; i < 5; i++) noise({ f: 5200 - i * 500, t: 0.06, v: 0.3, d: i * 0.05, q: 0.6 }); tone({ f: 1800, to: 90, t: 0.35, v: 0.2, w: 'sawtooth', lp: 3200 }); noise({ f: 300, to: 60, t: 1, v: 0.4, d: 0.12, type: 'lowpass', wet: 0.6 }); },
    water() { noise({ f: 500, to: 2400, t: 0.5, v: 0.28, a: 0.12, q: 0.8 }); noise({ f: 2400, to: 400, t: 0.6, v: 0.24, d: 0.4, q: 0.8, wet: 0.5 }); for (let i = 0; i < 7; i++) tone({ f: 500 + Math.random() * 700, to: 1500, t: 0.07, v: 0.07, d: 0.1 + i * 0.09 }); },
    fire() { noise({ f: 300, to: 1500, t: 0.55, v: 0.4, a: 0.1, q: 0.6 }); noise({ f: 1500, to: 200, t: 0.6, v: 0.25, d: 0.35, q: 0.6 }); tone({ f: 90, to: 200, t: 0.4, v: 0.25, w: 'sawtooth', lp: 500 }); },
    ice() { for (let i = 0; i < 7; i++) tone({ f: 2100 + Math.random() * 2600, t: 0.35, v: 0.06, d: i * 0.05, wet: 0.8 }); noise({ f: 6000, t: 0.25, v: 0.1, type: 'highpass' }); },
    plant() { for (let i = 0; i < 8; i++) noise({ f: 1500 + Math.random() * 2500, t: 0.06, v: 0.14, d: i * 0.055 }); tone({ f: 180, to: 460, t: 0.5, v: 0.16, w: 'triangle' }); },
    evolve() { [50, 53, 56, 59].forEach((m, i) => tone({ f: hz(m), t: 0.55, v: 0.14, d: i * 0.09, w: 'sawtooth', lp: 1100, wet: 0.5 })); },
    poof() { noise({ f: 700, to: 3500, t: 0.3, v: 0.25, wet: 0.4 }); [74, 78, 81, 86].forEach((m, i) => box(m, 0.08 + i * 0.07, 0.16)); },
    immune() { tone({ f: 1500, t: 0.3, v: 0.12, w: 'triangle', wet: 0.5 }); tone({ f: 1130, t: 0.4, v: 0.1, w: 'triangle', d: 0.03 }); },
    warn() { [66, 62].forEach((m, i) => box(m, i * 0.18, 0.2)); },
    win() { [62, 66, 69, 74, 78, 81, 86].forEach((m, i) => box(m, i * 0.09, 0.26)); [74, 78, 81, 86].forEach((m) => tone({ f: hz(m), t: 1.7, v: 0.08, w: 'triangle', d: 0.68, a: 0.03, wet: 0.7 })); noise({ f: 5000, t: 1.1, v: 0.05, d: 0.65, type: 'highpass', a: 0.2 }); meow(0.85, 1.25); meow(1.12, 1.5); },
    lose() { [69, 66, 62, 57].forEach((m, i) => tone({ f: hz(m), t: 0.5, v: 0.18, w: 'triangle', d: i * 0.24, wet: 0.5 })); meow(1.0, 0.9, true); },
    free() { meow(0.05, 1.35); [74, 78, 81, 86].forEach((m, i) => box(m, i * 0.07, 0.2)); },
    build() { [0, 0.12, 0.24].forEach((d) => { tone({ f: 240, to: 130, t: 0.1, v: 0.35, d }); noise({ f: 1800, t: 0.04, v: 0.14, d }); }); [69, 74, 78, 81, 86].forEach((m, i) => box(m, 0.4 + i * 0.07, 0.22)); meow(0.75, 1.3); },
    meow() { meow(0, 0.95 + Math.random() * 0.4); },
  };

  // --- music: 72 bpm, D major pentatonic, turning to B minor when monsters are about ---
  const BEAT = 60 / 72 / 2; // eighth notes
  const SONG = {
    calm: { ch: [[50, 57, 61, 66], [47, 54, 59, 62], [43, 50, 59, 66], [45, 52, 57, 64]],
      mel: [78, 0, 81, 0, 86, 0, 81, 78, 0, 76, 74, 0, 76, 0, 0, 0, 74, 0, 78, 0, 83, 0, 81, 0, 76, 0, 78, 76, 73, 0, 0, 0,
        81, 0, 86, 0, 88, 0, 86, 81, 0, 83, 78, 0, 81, 0, 0, 0, 83, 0, 81, 78, 0, 76, 74, 0, 76, 0, 73, 0, 74, 0, 0, 0] },
    monster: { ch: [[47, 54, 59, 62], [43, 50, 55, 62], [40, 52, 59, 67], [42, 54, 58, 64]],
      mel: [74, 0, 0, 78, 0, 0, 83, 0, 81, 0, 78, 0, 0, 0, 74, 0, 71, 0, 0, 74, 0, 0, 79, 0, 78, 0, 0, 73, 0, 0, 0, 0,
        83, 0, 86, 0, 85, 0, 78, 0, 79, 0, 0, 74, 0, 0, 71, 0, 76, 0, 79, 0, 83, 0, 79, 0, 78, 0, 76, 0, 73, 0, 0, 0] },
  };
  function schedule() {
    if (!ac || ac.state !== 'running') return;
    if (st.next < ac.currentTime) st.next = ac.currentTime + 0.05;
    while (st.next < ac.currentTime + 0.35) { if (st.music) beat(st.step, st.next); st.step = (st.step + 1) % 128; st.next += BEAT; }
  }
  function beat(s, at) {
    const song = st.mood === 'monster' ? SONG.monster : SONG.calm, bar = Math.floor(s / 8) % 4, ch = song.ch[bar], i = s % 8;
    if (i === 0) {
      for (const m of ch.slice(1)) tone({ at, f: hz(m), t: BEAT * 9, a: 0.9, v: 0.05, w: 'triangle', lp: 900, bus: music, wet: 0.5 });
      tone({ at, f: hz(ch[0] - 0), t: BEAT * 6, a: 0.03, v: 0.18, bus: music });
    }
    if (i === 5) tone({ at, f: hz(ch[0] + 12), t: 0.5, v: 0.08, bus: music });
    if (st.tense) for (const [k, v] of st.tense > 1 ? [[0, 0.5], [1, 0.32], [4, 0.5], [5, 0.32]] : [[0, 0.32], [1, 0.2]]) if (i === k) tone({ at, f: 78, to: 42, t: 0.22, v, bus: music }); // heartbeat
    const n = song.mel[s % 64];
    if (n && !(s >= 64 && Math.random() < 0.15)) box(n, 0, 0.15, music, at + Math.random() * 0.012);
    if (i % 2 === 1 && s >= 32) box(ch[1 + ((i >> 1) % 3)] + 12, 0, 0.05, music, at);
    if (st.mood !== 'home' && i % 2 === 1) noise({ at, f: 6500, t: 0.05, v: i === 3 || i === 7 ? 0.03 : 0.015, type: 'highpass', bus: music });
  }

  document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume(); });
  window.CatAudio = {
    unlock,
    play(name, ...a) { if (ac && st.sound && ac.state === 'running') FX[name](...a); },
    mood(m) { st.mood = m; },
    tense(n) { st.tense = n; },
    set(k, on) { st[k] = on; if (ac) (k === 'music' ? music : sfx).gain.setTargetAtTime(on ? (k === 'music' ? 0.8 : 2.4) : 0, ac.currentTime, 0.05); },
    test: { setup, FX, beat, BEAT, st },
  };
})();
