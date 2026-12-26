/* The cat village: original drawings, prices and the scene layout. Screens and saving are in game.js. */
(function () {
  const INK = '#432b52';
  const wrap = (b) => `<g stroke="${INK}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round" fill="none">${b}</g>`;
  const f = (d, c, x = '') => `<path d="${d}" fill="${c}" ${x}/>`;
  const o = (x, y, r, c, e = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" ${e}/>`;
  const b = (x, y, w, h, r, c, e = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}" ${e}/>`;
  const N = 'stroke="none"';
  const flower = (x, y, c) => `<g ${N}>${[0, 1, 2, 3, 4].map((i) => o((x + 3.4 * Math.sin(i * 1.257)).toFixed(1), (y - 3.4 * Math.cos(i * 1.257)).toFixed(1), 2.7, c)).join('')}${o(x, y, 2, '#ffe98f')}</g>`;
  const lamp = (x, y) => `<path d="M${x} ${y - 9}v5"/>${b(x - 5, y - 4, 10, 12, 4, '#ffe38a')}`;
  const yarn = (x, y, r, c, l) => `${o(x, y, r, c)}<g stroke="${l}" stroke-width="2.6"><path d="M${x - r * .7} ${y - r * .3}Q${x} ${y - r * .95} ${x + r * .65} ${y - r * .35}M${x - r * .8} ${y + r * .1}Q${x} ${y - r * .5} ${x + r * .8} ${y + r * .05}M${x - r * .5} ${y + r * .65}Q${x - r * .1} ${y - r * .1} ${x + r * .7} ${y + r * .4}"/></g>`;

  // Every building has three stages; each one keeps what the last one had
  const LIST = [
    { id: 'house', name: 'Cat House', cost: [100, 200, 300], x: 98, y: 196, art: (n) =>
      (n > 1 ? b(84, 26, 11, 24, 2, '#b0738b') : '')
      + b(22, 54, 76, 52, 8, '#fff1d6') + f('M12 60 20 22 44 40H76L100 22 108 60Z', n > 2 ? '#e0a846' : '#b888b8') + f('M25 34 38 43 24 50Z', '#f5a7ad', N) + f('M95 34 82 43 96 50Z', '#f5a7ad', N)
      + f('M48 106V84a12 12 0 0 1 24 0v22Z', '#85594a') + o(66, 94, 1.6, '#ffe38a', N)
      + o(35, 78, 8, n > 1 ? '#ffe38a' : '#8fd6ee') + o(85, 78, 8, n > 1 ? '#ffe38a' : '#8fd6ee') + '<path d="M35 70v16M27 78h16M85 70v16M77 78h16" stroke-width="2"/>'
      + (n > 1 ? flower(28, 100, '#ff9fbf') + flower(39, 103, '#ffffdf') + flower(82, 103, '#ffffdf') + flower(93, 100, '#ff9fbf') : '')
      + (n > 2 ? '<path d="M20 62Q60 78 100 62" stroke-width="2"/>' + [32, 46, 60, 74, 88].map((x, i) => o(x, [68, 70.5, 71.5, 70.5, 68][i], 3, ['#ff8d7a', '#ffe38a', '#8fd6ee'][i % 3], 'stroke-width="1.6"')).join('') : '') },
    { id: 'fish', name: 'Fish Stall', cost: [100, 200, 300], x: 288, y: 214, art: (n) =>
      '<path d="M22 40v64M98 40v64" stroke-width="6"/>' + b(16, 74, 88, 32, 6, '#c08a5a') + '<path d="M16 86h88" stroke-width="2.4"/>'
      + f('M12 30H108L114 52a9 9 0 0 1-18 0 9 9 0 0 1-18 0 9 9 0 0 1-18 0 9 9 0 0 1-18 0 9 9 0 0 1-18 0 9 9 0 0 1-18 0Z', '#fff6e4') + [[24, 24], [60, 60], [96, 96]].map(([x]) => f(`M${x - 6} 30h14l1 22a9 9 0 0 1-17 0Z`, n > 2 ? '#e0a846' : '#4ccfff', 'stroke-width="2"')).join('')
      + f('M34 70q10-9 20 0 5-5 8-5-2 5 0 10-4 0-8-5-10 9-20 0Z', '#8fd6ee', 'stroke-width="2.4"') + f('M68 71q8-7 16 0 4-4 7-4-2 4 0 8-3 0-7-4-8 7-16 0Z', '#f5a7ad', 'stroke-width="2.4"')
      + (n > 1 ? b(2, 90, 26, 17, 3, '#e0a546') + f('M7 90q6-9 15 0Z', '#8fd6ee', 'stroke-width="2.2"') + b(94, 92, 22, 15, 3, '#e0a546') : '')
      + (n > 2 ? lamp(34, 60) + lamp(86, 60) + o(60, 20, 12, '#ffe38a') + f('M53 20q6-6 11 0l5-3v7l-5-3q-5 6-11-1Z', '#4ccfff', 'stroke-width="1.8"') : '') },
    { id: 'yarn', name: 'Yarn Garden', cost: [150, 300, 450], x: 84, y: 338, art: (n) =>
      `<ellipse cx="60" cy="102" rx="${n > 1 ? 54 : 40}" ry="8" fill="#6fa04f"/>` + (n > 1 ? yarn(24, 84, 18, '#4ccfff', '#c6efff') : '') + (n > 2 ? yarn(97, 86, 16, '#ddd036', '#fbf7b8') : '')
      + (n > 2 ? '<path d="M38 28 82 82M84 26 40 82" stroke-width="8"/><path d="M38 28 82 82M84 26 40 82" stroke="#ffe38a" stroke-width="3.5"/>' + o(38, 27, 5, '#e0a846') + o(84, 25, 5, '#e0a846') : '')
      + yarn(60, 68, 30, '#f28fb4', '#ffd3e2') + '<path d="M84 88q14 2 12 12t12 5" stroke="#f28fb4" stroke-width="3.4"/>' + flower(20, 104, '#fff6e4') + flower(44, 106, '#ffe38a') },
    { id: 'tower', name: 'Scratch Tower', cost: [150, 300, 450], x: 300, y: 356, art: (n) =>
      b(14, 98, 92, 10, 5, '#b888b8') + b(30, 54, 13, 44, 3, '#dcb383') + '<path d="M30 64h13M30 73h13M30 82h13M30 91h13" stroke-width="2"/>' + b(16, 46, 44, 9, 4.5, '#f5a7ad')
      + b(66, 34, 13, 64, 3, '#dcb383') + '<path d="M66 60h13M66 69h13M66 78h13M66 87h13" stroke-width="2"/>' + b(56, 28, 44, 9, 4.5, '#b888b8')
      + (n > 1 ? b(82, 66, 27, 30, 8, '#9d6bab') + o(95.5, 82, 8, '#432b52') + '<path d="M24 55v14"/>' + o(24, 74, 5.5, '#ff8d7a') : '')
      + (n > 2 ? b(60, 2, 34, 27, 9, '#e0a846') + f('M62 8 64-7 76 2ZM92 8 90-7 78 2Z', '#e0a846') + o(77, 17, 6.5, '#432b52') : '') },
    { id: 'milk', name: 'Milk Fountain', cost: [200, 400, 600], x: 112, y: 486, art: (n) =>
      f('M10 84H110Q108 107 88 107H32Q12 107 10 84Z', '#b9c7e6') + '<ellipse cx="60" cy="84" rx="50" ry="10" fill="#fffdf6"/>' + f('M52 84V54h16v30Z', '#d5def2')
      + (n > 1 ? f('M30 52H90Q88 66 72 66H48Q32 66 30 52Z', '#b9c7e6') + '<ellipse cx="60" cy="52" rx="30" ry="6.5" fill="#fffdf6"/><path d="M36 60q-5 10-5 22M84 60q5 10 5 22" stroke="#fffdf6" stroke-width="4"/>' + f('M55 52V34h10v18Z', '#d5def2') : '')
      + (n > 2 ? o(60, 22, 9.5, '#e0a846') + [[47, 15], [54, 7], [66, 7], [73, 15]].map(([x, y]) => o(x, y, 4.6, '#e0a846')).join('') : (n > 1 ? '<path d="M60 34q-8-12 0-16 8 4 0 16" fill="#fffdf6"/>' : '<path d="M60 54q-11-16 0-22 11 6 0 22M54 54q-14-4-14 14M66 54q14-4 14 14" fill="none" stroke="#fffdf6" stroke-width="4"/>')) },
    { id: 'moon', name: 'Moon Shrine', cost: [200, 400, 600], x: 284, y: 500, art: (n) =>
      (n > 2 ? '<circle cx="60" cy="50" r="42" fill="#ffe38a" opacity=".35" stroke="none"/>' : '') + b(12, 98, 96, 10, 4, '#8d7fae') + (n > 1 ? b(22, 90, 76, 9, 3, '#a597c4') : '')
      + f('M26 92V46a34 34 0 0 1 68 0v46H80V48a20 20 0 0 0-40 0v44Z', '#a597c4') + '<path d="M30 60h7M83 60h7M30 76h7M83 76h7M42 24l5 7M78 24l-5 7" stroke-width="2.2"/>'
      + f('M66 40a15 15 0 1 0 8 25 13 13 0 0 1-8-25Z', n > 2 ? '#ffe38a' : '#e9e3f4')
      + (n > 1 ? lamp(16, 72) + lamp(104, 72) + '<path d="M16 80v18M104 80v18"/>' : '')
      + (n > 2 ? [[24, 14, 5], [98, 16, 6], [60, 2, 6]].map(([x, y, r]) => f(`M${x} ${y - r}l${r * .3} ${r * .7} ${r * .7} ${r * .3}-${r * .7} ${r * .3}-${r * .3} ${r * .7}-${r * .3}-${r * .7}-${r * .7}-${r * .3} ${r * .7}-${r * .3}Z`, '#fff6b8', 'stroke-width="1.8"')).join('') : '') },
  ];
  const draw = (l, n) => `<svg viewBox="-6 -12 132 124" aria-hidden="true">${wrap(l.art(n))}</svg>`;
  const ghost = `<svg viewBox="-6 -12 132 124" aria-hidden="true"><ellipse cx="60" cy="98" rx="44" ry="11" fill="#432b5244"/><path d="M34 96V70h52v26" fill="#fff6e41f" stroke="#fff6e4" stroke-width="3" stroke-dasharray="7 7" stroke-linecap="round"/><path d="M26 72 60 44 94 72" fill="none" stroke="#fff6e4" stroke-width="3" stroke-dasharray="7 7" stroke-linecap="round"/></svg>`;

  // A happy rescued kitten
  const COATS = [['#fbd277', '#e8a04a'], ['#f3efe6', '#cdbfae'], ['#b9a2c9', '#8f74a6'], ['#e9a97c', '#c97a4e'], ['#a9b4c8', '#7c88a3']];
  const kitten = (i = 0) => { const [c, s] = COATS[i % COATS.length]; return `<svg viewBox="0 0 64 70" aria-hidden="true">${wrap(`<path d="M47 60q14 0 11-15" stroke-width="8"/><path d="M47 60q14 0 11-15" stroke="${c}" stroke-width="3"/>` + f('M18 66q-3-20 14-20t14 20q-14 4-28 0Z', c) + f('M25 66q0-11 7-11t7 11Z', '#fff6e4', N) + f('M8 26 9 5 24 13Q32 11 40 13L55 5 56 26Q60 47 32 48 4 47 8 26Z', c) + f('M13 12 20 15 13 21ZM51 12 44 15 51 21Z', '#f5a7ad', N) + `<path d="M32 13v7M26 14v5M38 14v5M7 31l7 1M57 31l-7 1" stroke="${s}" stroke-width="2.6"/>` + '<path d="M17 31q4-6 8 0M39 31q4-6 8 0" stroke-width="2.8"/><path d="M28 38q2 3 4 0 2 3 4 0" stroke-width="2.2"/>' + f('M30 34.500h4l-2 2.400Z', '#e8718a', N) + `<ellipse cx="15" cy="38" rx="4" ry="2.4" fill="#f58ba5" opacity=".6" ${N}/><ellipse cx="49" cy="38" rx="4" ry="2.4" fill="#f58ba5" opacity=".6" ${N}/>`)}</svg>`; };
  const SPOTS = [[186, 268], [206, 404], [40, 246], [352, 262], [196, 446], [44, 400], [348, 420], [232, 300], [36, 316], [204, 500], [150, 300], [352, 300]];

  const bush = (x, y, k, c) => `<g transform="translate(${x} ${y}) scale(${k})" fill="${c}"><circle r="15"/><circle cx="17" cy="4" r="12"/><circle cx="-17" cy="5" r="11"/></g>`;
  const pine = (x, y, k, c) => `<path transform="translate(${x} ${y}) scale(${k})" d="M0-70 20-36H11L28-8H16L34 20H-34L-16-8H-28L-11-36H-20Z" fill="${c}"/>`;
  const scene = `<svg class="scene" viewBox="0 0 390 620" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <circle cx="195" cy="92" r="64" fill="#fff3d0" opacity=".35"/><circle cx="195" cy="92" r="42" fill="#fff6dc" opacity=".8"/>
    ${[[20, 150, 1.3], [66, 138, 1], [118, 146, .8], [270, 146, .8], [322, 138, 1.1], [372, 150, 1.3]].map(([x, y, k]) => pine(x, y, k, '#8a62ab')).join('')}
    <path d="M-10 150Q90 104 200 138T400 124V620H-10Z" fill="#7d58a0"/>${[[30, 146], [150, 134], [240, 138], [350, 130]].map(([x, y], i) => bush(x, y, .9, i % 2 ? '#b27fc0' : '#a06fb4')).join('')}
    <path d="M-10 196Q110 158 210 188T400 178V620H-10Z" fill="#a9b03f"/><path d="M-10 330Q100 292 220 322T400 312V620H-10Z" fill="#93a53c"/><path d="M-10 474Q120 440 220 468T400 456V620H-10Z" fill="#7d9438"/>
    <path d="M196 176C230 208 120 236 176 276S300 330 210 372 96 420 190 452 268 520 180 620H252C322 540 250 480 236 452 200 420 300 396 262 346 330 330 236 262 214 176Z" fill="#e9c98b"/>
    ${[[14, 214, 1], [196, 214, .5], [380, 232, 1.1], [190, 338, .6], [8, 366, 1.1], [386, 382, 1], [6, 500, 1.2], [388, 520, 1.2]].map(([x, y, k], i) => bush(x, y, k, i % 3 ? '#b27fc0' : '#d79ad0')).join('')}</svg>`;

  window.CatVillage = { LIST, draw, ghost, kitten, SPOTS, scene };
})();
