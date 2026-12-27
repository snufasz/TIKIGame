/*
 * boom.js — what throwables are (numbers) and what their blasts look like. No rules here: game.js decides who gets hurt.
 *
 *   Boom.K[kind]                     the numbers, see below
 *   const B = new Boom.Effects({solid(x, y), lightAt(x, y) -> [r, g, b] 0..1, dust(x, y) -> colours, fx});
 *   B.explode(x, y, power, kind)     fireball, shock ring, smoke column, dust wave, flying clods with smoke trails
 *   B.flash(x, y)                    a flashbang's burst
 *   const c = B.cloud(x, y, r, secs) a smoke bomb's cloud: fills up, hangs, thins out. B.hidden(x, y): is that point in smoke?
 *   B.update(dt); B.drawLow(g, camX, camY); B.draw(g, camX, camY)
 *
 * Smoke works like the grids other games use: it floods outwards over open tiles and stops at walls (flood, region), all the puffs are
 * drawn as one body in a few flat tones (_mass), and a noise eats it away at the end. Fire is the same with hotter colours.
 */
(function (global) {
  'use strict';
  // R: how far it reaches (px, 16 = 1 m), core: full force inside this. dmg at the core. stun: seconds at the core. frags: splinters
  // that fly like bullets. breach: what a door takes at the centre. fuse: seconds (impact: none, it goes on touch). prime: seconds
  // to pull the pin or light it. power: how big it looks and how far it throws you
  const K = {
    grenade:   {name: 'Grenade', R: 108, core: 30, dmg: 185, stun: 2.8, frags: 16, breach: 1700, fuse: 3.2, prime: 0.3, power: 1, bounce: 0.36, reach: 235, bang: 'explosion', card: {fuse: '3.2 s', stun: 'Long'}},
    impact:    {name: 'Impact grenade', R: 88, core: 24, dmg: 150, stun: 2.2, frags: 10, breach: 1300, fuse: 0, arm: 0.12, prime: 0.3, power: 0.8, bounce: 0.3, reach: 220, bang: 'explosion', card: {fuse: 'On impact', stun: 'Mid'}},
    smoke:     {name: 'Smoke bomb', R: 76, core: 0, dmg: 0, stun: 0, frags: 0, breach: 0, fuse: 1.2, prime: 0.3, power: 0, bounce: 0.34, reach: 230, secs: 15, card: {fuse: '1.2 s', stun: 'None'}},
    flashbang: {name: 'Flashbang', R: 170, core: 60, dmg: 4, stun: 5.5, frags: 0, breach: 0, fuse: 1.7, prime: 0.3, power: 0.3, bounce: 0.38, reach: 235, card: {fuse: '1.7 s', stun: 'Very long'}},
    dynamite:  {name: 'Dynamite', R: 158, core: 52, dmg: 360, stun: 3.6, frags: 0, breach: 4200, fuse: 4.6, lit: true, prime: 0.45, power: 1.75, bounce: 0.2, reach: 185, bang: 'explosion', card: {fuse: '4.6 s, burning', stun: 'Long'}},
  };
  // fire: burns this wide for so long (hot: hotter, wider in the end, eats doors). spore: the cloud. In shells: fired from the launcher, they go off on what they hit
  Object.assign(K, {
    molotov:   {name: 'Molotov', R: 44, core: 14, dmg: 0, stun: 0, frags: 0, breach: 0, fuse: 0, arm: 0.12, prime: 0.35, power: 0, bounce: 0.1, reach: 215, fire: 11, burn: 6, lit: false, rag: true, card: {}},
    incendiary: {name: 'Incendiary grenade', R: 58, core: 16, dmg: 95, stun: 1.6, frags: 0, breach: 700, fuse: 2, prime: 0.3, power: 0.72, bounce: 0.3, bang: 'explosionsmall', spit: 7, reach: 230, fire: 17, burn: 11, hot: true, card: {}},
    sporebomb: {name: 'Spore bomb', R: 60, core: 0, dmg: 0, stun: 0, frags: 0, breach: 0, fuse: 1.4, prime: 0.3, power: 0, bounce: 0.34, reach: 230, spore: 14, card: {}},
    shellhe:   {name: 'Explosive shell', R: 92, core: 24, dmg: 165, stun: 2.4, frags: 10, breach: 1500, fuse: 0, arm: 0.07, power: 0.85, bounce: 0.1, reach: 430, bang: 'explosionsmall'},
    shellstun: {name: 'Stun shell', R: 150, core: 60, dmg: 3, stun: 7, frags: 0, breach: 0, fuse: 0, arm: 0.07, power: 0.3, bounce: 0.1, reach: 430, flash: true, bang: 'explosionelectric'},
    shellsmoke: {name: 'Smoke shell', R: 76, core: 0, dmg: 0, stun: 0, frags: 0, breach: 0, fuse: 0, arm: 0.07, power: 0, bounce: 0.1, reach: 430, secs: 15},
    shellcluster: {name: 'Cluster shell', R: 50, core: 14, dmg: 105, stun: 1.2, frags: 0, breach: 500, fuse: 0, arm: 0.07, power: 0.45, bounce: 0.1, reach: 400, bang: 'explosionsmall', kids: 7},
    shellshrap: {name: 'Shrapnel shell', R: 70, core: 12, dmg: 45, stun: 1, frags: 54, breach: 300, fuse: 0, arm: 0.07, power: 0.5, bounce: 0.1, reach: 430, bang: 'explosionretro'},
    shellhigh: {name: 'High explosive shell', R: 150, core: 46, dmg: 340, stun: 3.4, frags: 0, breach: 4200, fuse: 0, arm: 0.07, power: 1.6, bounce: 0.1, reach: 400, bang: 'explosionhe'},
    shellflare: {name: 'Flare shell', R: 14, core: 6, dmg: 0, stun: 0, frags: 0, breach: 0, fuse: 0, arm: 0.07, power: 0, bounce: 0.1, reach: 460, flare: 30, fire: 30, burn: 5},
    bomblet:   {name: 'Bomblet', R: 50, core: 16, dmg: 135, stun: 1.4, frags: 3, breach: 400, fuse: 0.8, power: 0.42, bounce: 0.5, reach: 60, bang: 'explosionsmall', hidden: true},
  });
  const ORDER = ['grenade', 'impact', 'smoke', 'flashbang', 'dynamite', 'molotov', 'incendiary', 'sporebomb'], SHELLS = ['shellhe', 'shellstun', 'shellsmoke', 'shellcluster', 'shellshrap', 'shellhigh', 'shellflare'];

  // ---------------------------------------------------------------- colours, light to dark
  const FIRE = ['#fffef4', '#fff6c4', '#ffe27a', '#ffc040', '#fb9426', '#ec6418', '#c23d12', '#84240f', '#4a1910', '#2b1613'];
  const RAMPS = {
    soot: ['#75665a', '#54473f', '#3b322e', '#292322', '#1a1617'], grey: ['#aaa298', '#87807a', '#69645f', '#4f4b49', '#393636'], pale: ['#d3cec4', '#b4aea5', '#959089', '#77726e', '#5b5856'],
    cloud: ['#f6f5ee', '#e2e3dd', '#c8cccb', '#a9b0b4', '#8a929a'], cloud2: ['#e9e8e1', '#d3d5d0', '#b8bdbd', '#9aa1a6', '#7d858d'],
    gas: ['#e6b4c9', '#c47a9c', '#97527c', '#6b375c', '#472440'], gas2: ['#c3cf8e', '#98a864', '#748448', '#566236', '#3c4526'],          // (what a fungal tiki goes up in)
    spore: ['#d8c6ea', '#b79cd2', '#9279b4', '#6d5a8e', '#4d4068'], spore2: ['#c9d4a4', '#a5b67e', '#82945f', '#627046', '#474f36']};
  const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  for (const k in RAMPS) RAMPS[k] = RAMPS[k].map(rgb); const FIRE_RGB = FIRE.map(rgb), FN = FIRE.length, TONES = 5;
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16 - 0.5);
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  /** billows: round lumps of three sizes (cells of a Worley noise), 128 x 128, repeats without a seam. 0..1 */
  const NOISE = (() => {
    const N = 128, out = new Float32Array(N * N); let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (const [cells, w] of [[8, 0.5], [16, 0.32], [32, 0.18]]) {
      const c = N / cells, P = new Float32Array(cells * cells * 2); for (let k = 0; k < P.length; k++) P[k] = rnd();
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const cx = x / c | 0, cy = y / c | 0; let m = 9;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = (((cy + j + cells) % cells) * cells + (cx + i + cells) % cells) * 2, dx = (cx + i + P[q]) * c - x, dy = (cy + j + P[q + 1]) * c - y, d = (dx * dx + dy * dy) / (c * c); if (d < m) m = d; }
        out[y * N + x] += w * (1 - Math.min(1, Math.sqrt(m)));
      }
    }
    let lo = 9, hi = -9; for (const v of out) { lo = Math.min(lo, v); hi = Math.max(hi, v); } return out.map(v => (v - lo) / (hi - lo));
  })();

  // the flames: four sizes, three kinds each, every one a loop of n frames side by side. A tongue of fire is a drop shape with billows running up
  // through it: near the top they eat it into licks that come loose. Flat bands of colour from the hot middle out, a dark red rim round each, so
  // one flame stands out from the one behind it
  let FLAMES = null; const BAND = [[0.86, '#fff3b8'], [0.62, '#ffd85e'], [0.42, '#ffae34'], [0.25, '#f77c1e'], [0.1, '#dd4a12'], [0, '#8e2410']].map(([a, c]) => [a, rgb(c)]);
  function makeFlames() {
    const n = 20, sets = [];
    // each: tongues of [how far to the side, how tall, how wide], joined at the foot
    const SHAPES = [[[0, 1, 1]], [[0.1, 1, 0.8], [-0.5, 0.62, 0.6], [0.62, 0.5, 0.5]], [[-0.12, 1, 0.66], [0.5, 0.74, 0.5], [-0.66, 0.55, 0.45], [0.86, 0.36, 0.34]], [[0.08, 1, 0.56], [-0.46, 0.8, 0.46], [0.6, 0.66, 0.42], [-0.86, 0.45, 0.34], [0.94, 0.36, 0.3]]];
    for (const [w, h, hw, sy, K] of [[11, 12, 3.6, 3, 0], [21, 20, 7, 2.2, 1], [31, 30, 10.5, 1.7, 2], [41, 42, 14, 1.35, 3]]) for (let v = 0; v < 3; v++) {
      const cv = mk(w * n, h), g = cv.getContext('2d'), I = g.createImageData(w * n, h), ph = v * 2.1 + h, mir = v === 1 ? -1 : 1, no = v * 43;
      for (let f = 0; f < n; f++) { const T = f / n * 6.2832; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const q0 = (h - 1 - y) / (h - 1), ny = Math.round(y * sy + f * 128 / n) & 127, nz = NOISE[ny << 7 | Math.round(x * sy * 0.8 + no) & 127]; let z = -9, qq = 0;
        SHAPES[K].forEach(([ox, tall, wd], m) => {
          const beat = 1 + 0.14 * Math.sin(T * (m % 2 ? 2 : 1) + ph + m * 2), q = q0 / (tall * beat * 0.97); if (q > 1) return; const lean = (Math.sin(T - q * 3 + ph + m * 1.7) * 0.34 + Math.sin(T * 2 - q * 4.6 + ph * 2 + m) * 0.16) * q * hw * wd * 1.5;
          const u = Math.abs(x - (w - 1) / 2 - (ox * hw * (1 - q * 0.25) + lean) * mir) / Math.max(0.7, hw * wd * Math.pow(1 - q, 0.72) * 1.06), e = (1 - u) * (1.12 - 0.5 * q) + (nz - 0.52) * (0.3 + 0.95 * q) - Math.max(0, 0.07 - q) * 5 * u; if (e > z) { z = e; qq = q; }
        });
        z += BAYER[(y & 3) << 2 | x & 3] * 0.05; if (z < 0.03) continue; const heat = z - qq * 0.1 - Math.max(0, 0.16 - q0) * 2.2, c = BAND.find(b => heat >= b[0]) || BAND[BAND.length - 1], C = q0 < 0.12 && c === BAND[BAND.length - 1] ? BAND[4] : c, o = (y * w * n + f * w + x) * 4; for (let k = 0; k < 3; k++) I.data[o + k] = C[1][k]; I.data[o + 3] = 255;
      } }
      g.putImageData(I, 0, 0); (sets[sets.length - (v ? 1 : 0)] || (sets.push({w, h, cv: []}), sets[sets.length - 1])).cv.push(cv);
    }
    return (FLAMES = {n, sets});
  }
  const EMBER = ['#ffe07a', '#ff9d2c', '#e2551a', '#9c2c12', '#54190e'].map(rgb), wave = k => { const q = Math.sin(k * 127.1) * 43758.5453; return q - Math.floor(q); };
  const GLOW = [255, 118, 34];
  const KEY = (i, j) => (j + 512) * 65536 + i + 512;                       // a tile as one number
  class Effects {
    /** o: {fx, solid(x, y), wall(tx, ty): something as tall as a wall stands there, open(tx, ty, windows): smoke gets through (windows: out of broken ones too), ver(): changes when a
     *  door or window does, lightAt(x, y): [r, g, b] 0..1, dust(x, y): ground colours, me(): [x, y] of whoever is looking, or null} */
    constructor(o) { if (typeof window !== 'undefined' && window.requestIdleCallback) window.requestIdleCallback(() => this._lumps(), {timeout: 20000}); this.o = o; this.puffs = []; this.clods = []; this.rings = []; this.bursts = []; this.clouds = []; this.fires = []; this.glows = []; this.t = 0; this.blind = 0; this.wind = [7, -2.5]; }
    clear() { for (const L of [this.puffs, this.clods, this.rings, this.bursts, this.clouds, this.fires, this.glows]) L.length = 0; this.blind = 0; }
    _puff(p) { if (this.puffs.length > 520) { const k = this.puffs.findIndex(q => q.kind !== 'bank'); this.puffs.splice(Math.max(0, k), 1); } p.t = -(p.delay || 0); p.nx = Math.random() * 128 | 0; p.ny = Math.random() * 128 | 0; p.vx = p.vx || 0; p.vy = p.vy || 0; p.vz = p.vz || 0; p.z = p.z || 0; this.puffs.push(p); return p; }

    // ------------------------------------------------ where it can go
    /** walk outwards from a point over open tiles: [[tx, ty, how far (px)], ...], nearest first */
    flood(x, y, far, windows = false) {
      const T = 16, x0 = Math.floor(x / T), y0 = Math.floor(y / T), n = Math.ceil(far / T) + 1, w = n * 2 + 1, D = new Float32Array(w * w).fill(1e9), out = [], open = (i, j) => this.o.open(x0 + i, y0 + j, windows), B = [];
      const push = (i, j, d) => { const b = d / 6 | 0; (B[b] || (B[b] = [])).push(i, j, d); }; D[n * w + n] = 0; push(0, 0, 0);
      for (let b = 0; b < B.length; b++) for (let k = 0; B[b] && k < B[b].length; k += 3) {
        const i = B[b][k], j = B[b][k + 1], d = B[b][k + 2]; if (d > D[(j + n) * w + i + n]) continue; out.push([x0 + i, y0 + j, d]);
        for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
          if (!u && !v) continue; const a = i + u, c = j + v, e = d + (u && v ? 23 : v ? 18 : 16); if (Math.abs(a) > n || Math.abs(c) > n || e > far || e >= D[(c + n) * w + a + n]) continue;
          if (!open(a, c) || (u && v && (!open(a, j) || !open(i, c)))) continue; D[(c + n) * w + a + n] = e; push(a, c, e);
        }
      }
      return out;
    }
    /** which pixels of the picture this blast or cloud may touch: the open ground it reaches, the faces of the walls behind it, a ragged
     *  bit over their tops. Never the other side, and nothing that a wall in front of it covers. 0..255 per pixel, in world pixels */
    region(x, y, far, windows = false) {
      const T = 16, WH = 18, n = Math.ceil(far / T) + 2, tx0 = Math.floor(x / T) - n, ty0 = Math.floor(y / T) - n, tw = n * 2 + 1, W = tw * T, m = new Uint8Array(W * W), D = new Float32Array(tw * tw).fill(-1), wall = this.o.wall;
      for (const [i, j, d] of this.flood(x, y, far, windows)) D[(j - ty0) * tw + i - tx0] = Math.min(1, 0.15 + (far - d) / 40);
      const at = (i, j) => i < 0 || j < 0 || i >= tw || j >= tw ? 0 : Math.max(0, D[j * tw + i]);
      const row = (px, py, v) => { if (py >= 0 && py < W) m.fill(v, py * W + px, py * W + px + T); };
      for (let j = 0; j < tw; j++) for (let i = 0; i < tw; i++) {
        const px = i * T, py = j * T; if (!wall(tx0 + i, ty0 + j)) { const v = at(i, j) * 255; if (v) for (let k = 0; k < T; k++) row(px, py + k, v); continue; }
        const hole = at(i, j), s = Math.max(hole, wall(tx0 + i, ty0 + j + 1) ? 0 : at(i, j + 1)), q = wall(tx0 + i, ty0 + j - 1) ? 0 : at(i, j - 1), w = wall(tx0 + i - 1, ty0 + j) ? 0 : at(i - 1, j), e = wall(tx0 + i + 1, ty0 + j) ? 0 : at(i + 1, j);
        for (let k = 0; k < WH; k++) row(px, py + T - WH + k, s * 255);
        for (let k = 0; k < T; k++) {
          const yy = py - WH + k; if (yy < 0 || yy >= W) continue; const up = s && q ? Math.min(s, q) : s * Math.max(0, 1 - (T - k) / 11);
          for (let l = 0; l < T; l++) m[yy * W + px + l] = 255 * Math.max(up, w * Math.max(0, 1 - (l + 1) / 6), e * Math.max(0, 1 - (T - l) / 6));
        }
      }
      return {x: tx0 * T, y: ty0 * T, w: W, m, cv: null};
    }
    /** may this blast show (or mark) anything at this pixel? */
    inside(R, x, y) { const i = Math.floor(x) - R.x, j = Math.floor(y) - R.y; return i >= 0 && j >= 0 && i < R.w && j < R.w && R.m[j * R.w + i] > 40; }

    /** three hex tones of the ground here, light to dark */
    _dust(x, y) { const L = (this.o.dust(x, y) || []).filter(c => /^#[0-9a-f]{6}$/i.test(c)); return L.length ? [L[0], L[Math.min(1, L.length - 1)], L[L.length - 1]] : ['#d8c48e', '#b79f6c', '#8f7a50']; }
    explode(x, y, p = 1, kind = 'grenade') {
      const R = Math.random, q = Math.sqrt(p), dust = this._dust(x, y), reg = this.region(x, y, 165 * q), [d0, , d2] = dust.map(rgb), tint = [1.12, 1, 0.86, 0.72, 0.58].map((k, i) => d0.map((c, j) => Math.min(255, (c * (1 - i / 4) + d2[j] * i / 4) * k)));
      this.bursts.push({x, y, reg, t: 0, life: 0.13 + 0.05 * p, r: 30 * q, rays: Array.from({length: 9 + (p * 4 | 0)}, () => [R() * 6.283, 0.7 + R() * 0.9]), p});
      this.rings.push({x, y, reg, t: 0, life: 0.26 + 0.06 * p, r: 92 * q, w: 3}, {x, y, reg, t: -0.05, life: 0.4, r: 64 * q, w: 1}); this.glows.push({x, y, t: 0, life: 1.5 * q, r: 62 * q});
      // the ball of fire: fast at first, then it hangs and climbs. What burns out goes on as smoke
      for (let k = 0; k < 17 * p + 7; k++) { const a = R() * 6.283, v = (30 + R() * 112) * q; this._puff({kind: 'fire', reg, x: x + Math.cos(a) * 3, y: y + Math.sin(a) * 2, z: 4 + R() * 8, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.62, vz: (16 + R() * 80) * q, drag: 0.012, r0: (5 + R() * 4) * q, r1: (11 + R() * 8) * q, life: 0.45 + R() * 0.45 * q, delay: R() * 0.04}); }
      for (let k = 0; k < 7 * p + 3; k++) this._puff({kind: 'fire', reg, x: x + (R() - 0.5) * 12 * q, y: y + (R() - 0.5) * 7 * q, z: 8 + R() * 10, vx: (R() - 0.5) * 26, vy: (R() - 0.5) * 14, vz: (50 + R() * 52) * q, drag: 0.2, r0: 6 * q, r1: (13 + R() * 7) * q, life: 0.85 + R() * 0.75, delay: 0.04 + R() * 0.12, hot: 0.3});
      // smoke: black and boiling at first, paler and wider as it drifts off
      for (let k = 0; k < 15 * p + 8; k++) { const a = R() * 6.283, v = R() * 38 * q, late = R(); this._puff({kind: 'smoke', reg, age0: late * 0.35, x: x + Math.cos(a) * 12 * q * R(), y: y + Math.sin(a) * 7 * q * R(), z: 5 + R() * 24 * q, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, vz: (9 + R() * 27) * q, drag: 0.22, r0: (5 + R() * 4) * q, r1: (13 + R() * 11) * q, life: 2 + R() * 3 * q, delay: 0.09 + late * 0.45, wind: 1}); }
      // dust thrown out along the ground
      for (let k = 0, n = 22 * q + 6 | 0; k < n; k++) { const a = k / n * 6.283 + R() * 0.25, v = (140 + R() * 80) * q; this._puff({kind: 'dust', reg, tint, x: x + Math.cos(a) * 8, y: y + Math.sin(a) * 5, z: 1, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.62, vz: 3 + R() * 7, drag: 0.018, r0: 4 * q, r1: (7 + R() * 7) * q, life: 0.8 + R() * 1.1}); }
      // clods and splinters, each dragging a thread of smoke
      for (let k = 0, n = 12 + 8 * p | 0; k < n; k++) { const a = R() * 6.283, v = (50 + R() * 165) * q; this.clods.push({reg, x, y, z: 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.65, vz: (80 + R() * 170) * q, s: 1 + (R() * 3 | 0), c: R() < 0.55 ? dust[(R() * 3) | 0] : ['#3a332c', '#57493a', '#241f1b'][(R() * 3) | 0], t: 0, tr: 0, hot: R() < 0.45, life: 3.5 + R() * 3}); }
      if (this.clods.length > 160) this.clods.splice(0, this.clods.length - 160);
      const fx = this.o.fx; fx.emit('boomsparks', x, y, {z: 8, count: [26 * p + 8 | 0, 40 * p + 8 | 0], speed: [60 * q, 330 * q]}); fx.emit('boomember', x, y, {z: 12, count: [10 * p + 4 | 0, 18 * p + 6 | 0]});
      if (kind === 'dynamite') for (let k = 0; k < 14; k++) fx.emit('paperbits', x, y, {z: 14});
      this._blow(x, y, 120 * q, 190 * q); return reg;
    }
    flash(x, y) {
      const R = Math.random, reg = this.region(x, y, 120); this.bursts.push({x, y, reg, t: 0, life: 0.2, r: 46, white: true, rays: Array.from({length: 16}, () => [R() * 6.283, 0.8 + R() * 1.3]), p: 1}); this.rings.push({x, y, reg, t: 0, life: 0.24, r: 74, w: 2});
      for (let k = 0; k < 13; k++) { const a = R() * 6.283, v = 20 + R() * 60; this._puff({kind: 'smoke', reg, age0: 0.62, x, y, z: 3 + R() * 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, vz: 6 + R() * 18, drag: 0.06, r0: 3, r1: 9 + R() * 7, life: 1.2 + R() * 1.4, wind: 1, delay: R() * 0.06}); }
      this.o.fx.emit('flashsparks', x, y, {z: 8}); return reg;
    }
    /** a smoke bomb: always the same amount of smoke. It runs outwards over open ground and round corners, so a small room fills to
     *  the walls and what's left goes out of the door */
    cloud(x, y, r, secs, kind = 'smoke') { const c = {x, y, r, secs, kind, ramps: kind === 'spore' ? ['spore', 'spore2'] : kind === 'gas' ? ['gas', 'gas2'] : ['cloud', 'cloud2'], t: 0, em: 0, n: Math.round(Math.PI * r * r * 0.8 / 256), cells: new Map(), ver: -1, reg: null}; this.clouds.push(c); this._fill(c); return c; }
    _fill(c) {
      c.ver = this.o.ver(); const L = this.flood(c.x, c.y, c.r * 4, true), last = c.cells.size ? c.t : 0; let far = 0;
      for (const [i, j, d] of L) { if (c.cells.size >= c.n) break; const k = KEY(i, j); if (c.cells.has(k)) continue; c.cells.set(k, {x: i * 16 + 8, y: j * 16 + 8, d, at: Math.max(last + 0.1, (c.kind === 'spore' ? 9 : c.kind === 'gas' ? 1.1 : 2.6) * Math.pow(d / (c.r * 1.15), 1.7)), on: false}); }
      for (const q of c.cells.values()) far = Math.max(far, q.d); c.reg = this.region(c.x, c.y, far + 56, true); c.far = far; for (const p of this.puffs) if (p.cloud === c) p.reg = c.reg;
    }
    /** 0..1: how thick the smoke is at a point */
    thick(x, y, kind, not) { let m = 0; for (const c of this.clouds) { if (kind && c.kind !== kind || not && not(c)) continue; if (Math.abs(x - c.x) > c.far + 20 || Math.abs(y - c.y) > c.far + 20) continue; const q = c.cells.get(KEY(Math.floor(x / 16), Math.floor(y / 16))); if (q && q.on) m = Math.max(m, Math.min(1, (c.t - q.at) / 0.6) * Math.min(1, Math.max(0, (c.secs - 0.8 - c.t) / 2.2))); } return m; }
    hidden(x, y) { return this.thick(x, y) > 0.5; }
    /** set the ground alight: it runs outwards from the middle, burns, and dies back from the edges. Not through walls or shut doors */
    light(x, y, r, secs, o = {}) {
      if (o.small) { x = Math.floor(x / 16) * 16 + 8; y = Math.floor(y / 16) * 16 + 8; }
      const f = Object.assign({x, y, r, secs, t: 0, burn: 6, hot: false, cells: new Map()}, o), n = Math.max(1, Math.round(Math.PI * r * r * 0.75 / 256)); let far = 1;
      for (const [i, j, d] of this.flood(x, y, r * 1.7)) { if (f.cells.size >= n) break; const u = Math.min(1, d / r); far = Math.max(far, d); f.cells.set(KEY(i, j), {x: i * 16 + 8, y: j * 16 + 8, i, j, on: d / r * (f.hot ? 0.75 : 0.42), off: secs * (1 - 0.45 * u * Math.random()) , em: Math.random(), u, done: false}); }
      f.reg = this.region(x, y, far + 46); f.after = f.flare ? 0.6 : 5; f.sm = 0; this.fires.push(f); return f;
    }
    /** how far out each pixel of a burning tile is, 0 in the middle .. 1 at the rim: round, no matter that the fire is kept in tiles, but flush against walls */
    _rim(f, c) {
      if (c.rim) return c.rim; const M = c.rim = new Float32Array(256), has = (i, j) => f.cells.has(KEY(i, j)) || this.o.wall(i, j) ? 1 : 0, N = []; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) N.push(has(c.i + i, c.j + j));
      for (let q = 0; q < 256; q++) {
        const x = c.i * 16 + (q & 15), y = c.j * 16 + (q >> 4), wx = (NOISE[(y & 127) << 7 | x + 60 & 127] - 0.5) * 19, wy = (NOISE[(y + 37 & 127) << 7 | x & 127] - 0.5) * 19;             // (the edge wanders in and out)
        const u = Math.max(0, Math.min(1.999, ((q & 15) + 0.5 + wx) / 16 + 0.5)), v = Math.max(0, Math.min(1.999, ((q >> 4) + 0.5 + wy) / 16 + 0.5)), i0 = u | 0, j0 = v | 0, a = u - i0, b = v - j0, m = (N[j0 * 3 + i0] * (1 - a) + N[j0 * 3 + i0 + 1] * a) * (1 - b) + (N[j0 * 3 + 3 + i0] * (1 - a) + N[j0 * 3 + 4 + i0] * a) * b;
        M[q] = f.cells.size < 3 ? Math.min(1, Math.hypot(x + wx * 0.25 - f.x, y + wy * 0.25 - f.y) / 8) : Math.min(1, Math.max(0.6 * Math.min(1, Math.hypot(x - f.x, (y - f.y) * 1.08) / f.r), (1 - m) * 2));
      }
      return M;
    }
    /** petrol or thermite going up: a wave of fire running out over the ground, a ball of it climbing, black smoke after it */
    splash(x, y, r, hot) {
      const R = Math.random, reg = this.region(x, y, r * 2.2), q = Math.sqrt(r / 50); this.glows.push({x, y, t: 0, life: 1, r: r * 1.1}); if (!hot) this.rings.push({x, y, reg, t: 0, life: 0.22, r: r * 1.15, w: 2});
      for (let k = 0, n = hot ? 22 : 16; k < n; k++) { const a = k / n * 6.283 + R() * 0.3, v = r * (3.4 + R() * 2.2); this._puff({kind: 'fire', reg, x: x + Math.cos(a) * 4, y: y + Math.sin(a) * 3, z: 3 + R() * 3, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, vz: 8 + R() * 18, drag: 0.008, r0: 4 * q, r1: (6 + R() * 4) * q, life: 0.3 + R() * 0.3, calm: R() < 0.6}); }
      for (let k = 0; k < (hot ? 5 : 8); k++) this._puff({kind: 'fire', reg, x: x + (R() - 0.5) * 14, y: y + (R() - 0.5) * 8, z: 5 + R() * 8, vx: (R() - 0.5) * 30, vy: (R() - 0.5) * 16, vz: 46 + R() * 44, drag: 0.2, r0: 5 * q, r1: (10 + R() * 5) * q, life: 0.5 + R() * 0.45, delay: R() * 0.07, hot: 0.2});
      this.o.fx.emit('boomsparks', x, y, {z: 5, count: [16, 24], speed: [40, 210]}); this._blow(x, y, r * 1.6, 90);
    }
    /** a little dark smoke off somebody who is burning */
    fume(x, y, z) { const R = Math.random; if (this.puffs.length < 420) this._puff({kind: 'smoke', reg: this.region(x, y, 40), age0: 0.2, x: x + (R() - 0.5) * 6, y, z: z + R() * 5, vx: (R() - 0.5) * 6, vy: 0, vz: 24 + R() * 16, drag: 0.6, r0: 1.5, r1: 3.5 + R() * 2.5, life: 0.8 + R() * 0.7, wind: 1.2}); }
    /** burning bits thrown out: each lights a little fire of its own where it comes down */
    spit(x, y, reg, n, far) { const R = Math.random; for (let k = 0; k < n; k++) { const a = (k + R() * 0.8) / n * 6.283, up = 120 + R() * 90, v = far * (0.55 + R() * 0.5) / (up / 210); this.clods.push({reg, x, y, z: 8, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.75, vz: up, s: 3, c: '#ffd45c', t: 0, tr: 0, hot: true, glob: true, life: 6}); } }
    /** is this spot burning? the fire, or null */
    burning(x, y) { const k = KEY(Math.floor(x / 16), Math.floor(y / 16)); for (const f of this.fires) { const c = f.cells.get(k); if (c && f.t > c.on && f.t < c.off) return f; } return null; }
    /** is it burning, or about to (the fire is still on its way there)? */
    willBurn(x, y) { const k = KEY(Math.floor(x / 16), Math.floor(y / 16)); for (const f of this.fires) { const c = f.cells.get(k); if (c && f.t < c.off + 0.4) return f; } return null; }
    /** spores there, or on their way there */
    willChoke(x, y, g = 0) { for (const c of this.clouds) if ((c.kind === 'spore' || c.kind === 'gas') && c.t < c.secs - 0.8) for (const [i, j] of [[0, 0], [g, 0], [-g, 0], [0, g], [0, -g]]) { if (c.cells.has(KEY(Math.floor((x + i) / 16), Math.floor((y + j) / 16)))) return true; if (!g) break; } return false; }
    /** fire or spores within g of there, now or soon? Asked thousands of times while somebody looks for a way: a list of the bad tiles, made anew every tenth of a second */
    bad(x, y, g = 0) {
      let B = this.badT; if (!B || this.t - B.at > 0.1 || B.n !== this.fires.length * 100 + this.clouds.length) {
        B = this.badT = {at: this.t, n: this.fires.length * 100 + this.clouds.length, S: new Set(), x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9}; const put = (k, c) => { B.S.add(k); if (c.x < B.x0) B.x0 = c.x; if (c.x > B.x1) B.x1 = c.x; if (c.y < B.y0) B.y0 = c.y; if (c.y > B.y1) B.y1 = c.y; };
        for (const f of this.fires) for (const [k, c] of f.cells) if (f.t < c.off + 0.4) put(k, c); for (const c of this.clouds) if ((c.kind === 'spore' || c.kind === 'gas') && c.t < c.secs - 0.8) for (const [k, q] of c.cells) put(k, q);
      }
      if (x < B.x0 - 8 - g || x > B.x1 + 8 + g || y < B.y0 - 8 - g || y > B.y1 + 8 + g) return false; const S = B.S, X = Math.floor(x / 16), Y = Math.floor(y / 16); if (S.has(KEY(X, Y))) return true; if (!g) return false;
      const a = Math.floor((x - g) / 16), b = Math.floor((x + g) / 16), c = Math.floor((y - g) / 16), d = Math.floor((y + g) / 16); return a !== X && S.has(KEY(a, Y)) || b !== X && S.has(KEY(b, Y)) || c !== Y && S.has(KEY(X, c)) || d !== Y && S.has(KEY(X, d));
    }
    /** a blast pushes smoke about; a smoke bomb's cloud closes up again after */
    _blow(x, y, r, f) { for (const p of this.puffs) { if (p.kind === 'fire' || p.kind === 'dust' || p.t < 0.05) continue; const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1; if (d < r) { p.vx += dx / d * f * (1 - d / r); p.vy += dy / d * f * 0.7 * (1 - d / r); } } }

    update(dt) {
      this.t += dt; const solid = this.o.solid, R = Math.random, ease = u => 1 - Math.pow(1 - Math.min(1, u), 3);
      for (let i = this.clouds.length - 1; i >= 0; i--) {
        const c = this.clouds[i]; c.t += dt; const left = c.secs - c.t; if (left <= 0) { this.clouds.splice(i, 1); continue; } if (c.ver !== this.o.ver()) this._fill(c);
        for (const q of c.cells.values()) if (!q.on && c.t >= q.at) {
          q.on = true; const back = Math.min(1, 14 / Math.max(14, q.d)), sx = q.x + (c.x - q.x) * back, sy = q.y + (c.y - q.y) * back, rim = q.d / Math.max(1, c.far);
          for (let k = 0; k < 2; k++) { const ax = q.x + (R() - 0.5) * 13, ay = q.y + (R() - 0.5) * 13; this._puff({kind: 'bank', cloud: c, reg: c.reg, ramp: R() < 0.55 ? c.ramps[0] : c.ramps[1], sx, sy, ax, ay, x: sx, y: sy, ox: 0, oy: 0, z: 2, az: (k ? 9 + R() * 9 : 3 + R() * 5) * (1 - rim * 0.45), r0: 4, r1: (14.5 + R() * 5.5) * (1 - rim * 0.22), life: Math.max(1, c.secs - c.t - rim * 1.3 - R() * 0.7), ph: R() * 6.283, sp: 0.5 + R() * 0.5}); }
        }
        // the can itself keeps pouring
        c.em += (left > 4 ? 9 : 0) * dt; while (c.em >= 1) { c.em--; const a = R() * 6.283, v = 10 + R() * 26; this._puff({kind: 'smoke', ramp: c.ramps[0], reg: c.reg, x: c.x, y: c.y, z: 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.72, vz: 12 + R() * 16, drag: 0.35, r0: 3, r1: 9 + R() * 5, life: 1.3 + R() * 0.8, wind: 0.3}); }
      }
      // flames: every burning spot throws up tongues of fire, fewer when a lot is burning at once
      { let all = 0; for (const f of this.fires) all += f.cells.size; const thin = Math.min(1, 46 / Math.max(1, all));
        for (let i = this.fires.length - 1; i >= 0; i--) {
          const f = this.fires[i]; f.t += dt; if (f.t > f.secs + f.after) { this.fires.splice(i, 1); continue; } let live = 0;
          for (const c of f.cells.values()) {
            if (f.t < c.on) continue; if (!c.done) { c.done = true; if (this.o.char && !f.flare) this.o.char(f, c); } if (f.t > c.off) continue; live++; f.any = c;
            if (R() < dt * (f.hot ? 2 : 1.3) * thin) this.o.fx.emit('fireember', c.x + (R() - 0.5) * 14, c.y + (R() - 0.5) * 8, {z: 6 + R() * 12, count: [1, 1]});
          }
          if (f.flare) continue;
          // the smoke of it: dark, off the tips of the flames. When the flames are gone a few thin threads are left
          const small = f.cells.size < 3, L = live ? Math.min(f.hot ? 17 : 10, 0.6 + live * 0.55) * (small ? 2 : 1) : small ? 0 : 4 * Math.max(0, 1 - (f.t - f.secs) / f.after); f.sm += L * dt * Math.max(0.35, thin);
          while (f.sm >= 1) {
            f.sm--; const C = [...f.cells.values()].filter(c => live ? f.t > c.on && f.t < c.off : c.u < 0.8); if (!C.length) break; const P = small ? 1 : f.hot ? 3 : 2, w = f.pl = ((f.pl || 0) + 1) % P, c = C[Math.max(0, Math.min(C.length - 1, Math.floor(C.length * (0.05 + w * 0.17 + 0.08 * Math.sin(f.t * 0.7 + w * 2)))))], k = live ? 1 - c.u * 0.4 : 0.4;
            this._puff({kind: 'smoke', reg: f.reg, age0: live ? 0.12 + R() * 0.2 : 0.75, x: c.x + (R() - 0.5) * 7, y: c.y, z: live ? (small ? 9 : 20 + R() * 8 * k) : 1, vx: (R() - 0.5) * 8, vy: (R() - 0.5) * 4, vz: live ? 36 + R() * 9 : 15 + R() * 4, wisp: 1, drag: 0.62, r0: live ? (small ? 1.5 : 3) : 1, r1: live ? (small ? 4 : (6.5 + R() * 5.5) * (0.6 + 0.4 * k)) : 2.6 + R() * 1.6, life: live ? 1.2 + R() * 1.3 : 1.4 + R(), wind: 1.3});
          }
        }
      }
      { const m = this.o.me && this.o.me(), mask = this.o.mask ? this.o.mask() : 0, k = m ? Math.min(1, Math.max(0, this.thick(m[0], m[1]) - 0.25) / 0.45) * (1 - 0.74 * mask) : 0; this.thin = 1 - 0.56 * mask; this.blind += (k - this.blind) * (1 - Math.exp(-dt * 7)); if (this.blind < 0.004) this.blind = 0; }
      let n = 0; const L = this.puffs, turned = [];
      for (const p of L) {
        p.t += dt; if (p.t < 0) { L[n++] = p; continue; }
        if (p.t >= p.life) { if (p.kind === 'fire' && !p.calm && R() < 0.6) turned.push(p); continue; }
        const k = Math.pow(p.drag === undefined ? 0.1 : p.drag, dt); p.vx *= k; p.vy *= k; L[n++] = p;
        if (p.kind === 'bank') {
          p.ox = (p.ox + p.vx * dt) * Math.exp(-dt * 0.5); p.oy = (p.oy + p.vy * dt) * Math.exp(-dt * 0.5); const e = ease(p.t / 1.1), w = this.t * p.sp + p.ph;
          const nx = p.sx + (p.ax - p.sx) * e + p.ox + Math.sin(w) * 2.6 * e, ny = p.sy + (p.ay - p.sy) * e + p.oy + Math.cos(w * 0.8) * 1.6 * e; if (!solid(nx, p.y)) p.x = nx; else p.vx = 0; if (!solid(p.x, ny)) p.y = ny; else p.vy = 0; p.z = 2 + (p.az - 2) * e; continue;
        }
        p.vz *= p.kind === 'fire' ? Math.pow(0.16, dt) : k; const w = p.wind ? p.wind * Math.min(1, p.t) : 0, nx = p.x + (p.vx + this.wind[0] * w) * dt, ny = p.y + (p.vy + this.wind[1] * w) * dt;
        if (solid(nx, p.y)) p.vx *= -0.25; else p.x = nx; if (solid(p.x, ny)) p.vy *= -0.25; else p.y = ny; p.z = Math.max(0, p.z + p.vz * dt);
      }
      L.length = n;
      for (const p of turned) this._puff({kind: 'smoke', reg: p.reg, age0: 0.02, x: p.x, y: p.y, z: p.z, vx: p.vx, vy: p.vy, vz: 8 + R() * 14, drag: 0.3, r0: p.r1, r1: p.r1 * (1.15 + R() * 0.3), life: 1.1 + R() * 1.8, wind: 1, born: 1});
      n = 0;
      for (const c of this.clods) {
        c.t += dt; if (c.t > c.life) continue; this.clods[n++] = c; if (c.rest) continue;
        const nx = c.x + c.vx * dt, ny = c.y + c.vy * dt; if (solid(nx, c.y)) c.vx *= -0.3; else c.x = nx; if (solid(c.x, ny)) c.vy *= -0.3; else c.y = ny;
        c.vz -= 420 * dt; c.z += c.vz * dt; if (c.z <= 0) { c.z = 0; if (c.glob) { c.t = c.life; if (this.o.glob) this.o.glob(c.x, c.y); } else if (c.vz < -60) { c.vz *= -0.3; c.vx *= 0.5; c.vy *= 0.5; } else c.rest = true; }
        if (c.glob && R() < dt * 40) this.o.fx.emit('fireember', c.x, c.y, {z: c.z, count: [1, 1]}); if (c.hot && (c.t < 0.9 || c.glob) && (c.tr -= dt) <= 0) { c.tr = 0.05; this._puff({kind: 'smoke', reg: c.reg, age0: c.t < 0.25 ? 0 : 0.3, x: c.x, y: c.y, z: c.z, vz: 5, drag: 0.4, r0: 2.4, r1: 4, life: 0.4 + R() * 0.45}); }
      }
      this.clods.length = n;
      for (const Q of [this.rings, this.bursts, this.glows]) for (let i = Q.length - 1; i >= 0; i--) if ((Q[i].t += dt) > Q[i].life) Q.splice(i, 1);
    }

    /** under everybody: clods lying about */
    drawLow(g, camX, camY) {
      for (const f of this.fires) if (!f.flare) this._bed(g, f, camX, camY);
      for (const c of this.clods) { if (!c.rest) continue; g.globalAlpha = Math.min(1, (c.life - c.t) / 1); g.fillStyle = c.c; g.fillRect(Math.round(c.x - camX), Math.round(c.y - camY), c.s, Math.max(1, c.s - 1)); } g.globalAlpha = 1;
    }
    /** the ground a fire stands on: a carpet of embers that crawls, bright where the fire has just got to. It goes on glowing in the cracks for a while after */
    _bed(g, f, camX, camY) {
      const G = f.reg; if (f.x + f.r * 2 < camX || f.x - f.r * 2 > camX + 482 || f.y + f.r * 2 < camY || f.y - f.r * 2 > camY + 272) return;
      if (!f.bed) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const c of f.cells.values()) { x0 = Math.min(x0, c.i); y0 = Math.min(y0, c.j); x1 = Math.max(x1, c.i + 1); y1 = Math.max(y1, c.j + 1); } f.bed = {x: x0 * 16, y: y0 * 16, cv: mk((x1 - x0) * 16, (y1 - y0) * 16), t: -1}; f.bed.g = f.bed.cv.getContext('2d'); f.bed.I = f.bed.g.createImageData(f.bed.cv.width, f.bed.cv.height); }
      const B = f.bed, W = B.cv.width;
      if (f.t - B.t > 0.075) {
        B.t = f.t; const D = B.I.data, s1 = Math.round(this.t * 9), s2 = Math.round(this.t * 5), gone = Math.max(0, f.t - f.secs * 0.86) / (f.secs * 0.14 + f.after); D.fill(0);
        for (const c of f.cells.values()) { if (f.t < c.on) continue; const fresh = Math.max(0, 1 - (f.t - c.on) * 2.6), dead = Math.max(0, f.t - c.off) / (f.after * 0.9), rim = this._rim(f, c);
          for (let q = 0; q < 256; q++) {
            const x = c.i * 16 + (q & 15), y = c.j * 16 + (q >> 4), d = rim[q], a = NOISE[(y + s1 & 127) << 7 | x + s2 & 127], b = NOISE[(y * 2 - s2 & 127) << 7 | x * 2 + 40 & 127];
            const h = 0.7 - d * d * 0.78 + (a - 0.55) * 0.95 + (b - 0.5) * 0.5 + fresh * 0.7 * (1 - d * d) - Math.max(dead, gone * 0.9) * 0.95 + BAYER[(y & 3) << 2 | x & 3] * 0.1; if (h < 0.24) continue;
            const k = h > 1 ? 0 : h > 0.78 ? 1 : h > 0.56 ? 2 : h > 0.38 ? 3 : 4, C = EMBER[k], o = ((y - B.y) * W + x - B.x) * 4; D[o] = C[0]; D[o + 1] = C[1]; D[o + 2] = C[2]; D[o + 3] = k < 3 ? 235 : k === 3 ? 190 : 120;
          } }
        B.g.putImageData(B.I, 0, 0);
      }
      g.globalAlpha = 1; g.drawImage(B.cv, Math.round(B.x - camX), Math.round(B.y - camY));
    }
    /** five (fire: ten) colours for a puff as it is now, packed for the picture */
    _tones(p, u, T, o) {
      if (p.kind === 'fire') { for (let k = 0; k < FN; k++) { const c = FIRE_RGB[k]; T[o + k] = c[2] << 16 | c[1] << 8 | c[0]; } return; }
      const li = this.o.lightAt(p.x, p.y); let g = 0; for (const q of this.glows) { const d = Math.hypot(p.x - q.x, p.y - q.y) / q.r; if (d < 1) g = Math.max(g, (1 - d * d) * Math.exp(-q.t * 3.2)); }
      let A = p.tint || (p.ramp && RAMPS[p.ramp]), B = A, m = 0; if (!A) { const v = Math.min(1, (p.age0 || 0) + p.t / 3.6) * 2; A = v < 1 ? RAMPS.soot : RAMPS.grey; B = v < 1 ? RAMPS.grey : RAMPS.pale; m = v < 1 ? v : v - 1; }
      for (let k = 0; k < TONES; k++) { const a = A[k], b = B[k], w = g * (0.25 + 0.17 * k); let r = 0; for (let j = 0; j < 3; j++) { const c = (a[j] + (b[j] - a[j]) * m) * (0.06 + 0.94 * li[j]) + GLOW[j] * w; r |= Math.min(255, c | 0) << (8 * j); } T[o + k] = r; }
    }
    /** over everybody. All the puffs are one body: each pixel belongs to the lump that sticks out most, is shaded by that lump's
     *  shape and the billows on it, and old smoke is eaten away from the thin places in, instead of going see-through */
    draw(g, camX, camY, W = 482, H = 272) {
      if (this.fires.length) this._flames(g, camX, camY, W, H);
      if (this.o.burners) this._alight(g, camX, camY);
      if (!this.puffs.length && !this.clods.length && !this.rings.length && !this.bursts.length) return;
      if (this.rings.length || this.bursts.length) this._glare(g, camX, camY, W, H, true);
      if (this.puffs.length) this._mass(g, camX, camY, W, H);
      for (const c of this.clods) if (!c.rest && this.blind < 0.5 && this.inside(c.reg, c.x, c.y - c.z)) { g.fillStyle = c.hot && c.t < 0.22 ? '#ffb347' : c.c; g.fillRect(Math.round(c.x - camX), Math.round(c.y - c.z - camY), c.s, c.s); }
      if (this.bursts.length) this._glare(g, camX, camY, W, H, false);
    }
    /** the flames: tongues of fire all over the burning ground, back to front. Each one flares up, leans, sinks back and comes up again a little
     *  further on, big in the middle and small at the rim; at the end they shrink before they go out. Whoever stands in it has flames behind them
     *  and flames in front: their shape is cut out of what has been drawn so far, then the nearer flames go on top */
    _flames(g, camX, camY, W, H) {
      const L = FLAMES || makeFlames(), t = this.t, n = L.n; if (!this.fcv || this.fcv.width !== W || this.fcv.height !== H) { this.fcv = mk(W, H); this.fg = this.fcv.getContext('2d'); }
      let all = 0; for (const f of this.fires) all += f.cells.size; const sparse = all > 90 ? 90 / all : 1;
      for (const f of this.fires) {
        const G = f.reg; if (f.t > f.secs + 0.1 || f.x + f.r * 2 < camX || f.x - f.r * 2 > camX + W || f.y + f.r * 2 + 40 < camY || f.y - f.r * 2 > camY + H) continue;
        if (!f.list) {
          f.list = []; let k = f.x * 3 + f.y; for (const c of f.cells.values()) { if (f.r < 20) { f.list.push({c, sd: k++, s: f.flare ? 1.2 : 1.5, per: 1.1, w: 3}); continue; } const m = c.u < 0.5 ? 3 : 2; for (let q = 0; q < m; q++) f.list.push({c, sd: k += 1.7, s: (f.hot ? 3.5 : 3) * (1 - c.u * 0.62) - q * 0.7, per: 0.9 + wave(k) * 1.1, w: 16}); }
        }
        const S = [], B = this.o.bodies ? this.o.bodies(f.x - f.r * 1.8, f.y - f.r * 1.8, f.x + f.r * 1.8, f.y + f.r * 1.8 + 10) : []; for (const e of f.list) {
          const c = e.c; if (f.t < c.on || f.t > c.off || sparse < 1 && wave(e.sd) > sparse) continue; const cy = t / e.per + wave(e.sd) * 9, k = Math.floor(cy), u = cy - k, a = wave(e.sd + k * 3.7), b = wave(e.sd * 1.3 + k * 5.1), lift = f.flare ? 1 : u < 0.1 ? 0.35 : u < 0.22 ? 0.7 : u > 0.92 ? 0.3 : u > 0.8 ? 0.65 : 1;
          const s = Math.round(e.s * lift * Math.min(1, 0.4 + (f.t - c.on) * 3, Math.max(0.12, (c.off - f.t) / 2.4)) + (f.t - c.on < 0.25 ? 0.6 : 0)) - 1; if (s < 0) continue;
          const X = c.x + (a - 0.5) * e.w, Y = c.y + (b - 0.5) * e.w * 0.9 + 3; let top = 3; for (const q of B) { const dy = Y - q.y; if (dy > -1 && dy < 34 && Math.abs(q.px + q.w / 2 - X) < 17) top = Math.min(top, dy < 15 ? 0 : 1); }          // (low in front of somebody: you have to see who's in there)
          S.push({x: X, y: Y, z: L.sets[Math.min(top, s)], v: (e.sd + k) * 7 % 3 | 0, fr: Math.floor(t * 15 + e.sd * 5) % n});
        }
        if (!S.length) continue; if (f.r < 20 && !B.length) { g.globalAlpha = 1; for (const e of S.sort((p, q) => p.y - q.y)) g.drawImage(e.z.cv[e.v], e.fr * e.z.w, 0, e.z.w, e.z.h, Math.round(e.x - e.z.w / 2 - camX), Math.round(e.y - e.z.h + 2 - camY), e.z.w, e.z.h); continue; }          // (a little flame: nothing to cut out)
        for (const b of B) S.push(b); S.sort((p, q) => p.y - q.y);
        let bx = 1e9, by = 1e9, ex = -1e9, ey = -1e9; for (const e of S) if (!e.im) { bx = Math.min(bx, e.x - e.z.w / 2); ex = Math.max(ex, e.x + e.z.w / 2); by = Math.min(by, e.y - e.z.h); ey = Math.max(ey, e.y + 3); } bx = Math.max(0, Math.floor(bx - camX) - 1); by = Math.max(0, Math.floor(by - camY) - 1); ex = Math.min(W, Math.ceil(ex - camX) + 1); ey = Math.min(H, Math.ceil(ey - camY) + 1); const bw = ex - bx, bh = ey - by; if (bw < 1 || bh < 1) continue;
        const q = this.fg; q.globalCompositeOperation = 'source-over'; q.clearRect(bx, by, bw, bh); let cut = false;
        for (const e of S) {
          if (e.im) { if (!cut) { cut = true; q.globalCompositeOperation = 'destination-out'; } q.drawImage(e.im, e.sx, e.sy, e.w, e.h, Math.round(e.px - camX), Math.round(e.py - camY), e.w, e.h); continue; }
          if (cut) { cut = false; q.globalCompositeOperation = 'source-over'; } q.drawImage(e.z.cv[e.v], e.fr * e.z.w, 0, e.z.w, e.z.h, Math.round(e.x - e.z.w / 2 - camX), Math.round(e.y - e.z.h + 2 - camY), e.z.w, e.z.h);
        }
        q.globalCompositeOperation = 'destination-in'; { const M = this._mask(G), mx = bx - (G.x - Math.round(camX)), my = by - (G.y - Math.round(camY)); q.save(); q.beginPath(); q.rect(bx, by, bw, bh); q.clip(); q.drawImage(M, bx - mx, by - my); q.restore(); } g.globalAlpha = 1; g.drawImage(this.fcv, bx, by, bw, bh, bx, by, bw, bh);
      }
    }
    /** somebody on fire: flames clinging to them, licking up */
    _alight(g, camX, camY) {
      const L = FLAMES || makeFlames(), t = this.t;
      for (const b of this.o.burners()) for (let k = 0; k < (b.low ? 3 : 4); k++) {
        const sd = b.id * 3.1 + k * 1.9, cy = t * (1.5 + wave(sd) * 0.8) + wave(sd) * 7, q = Math.floor(cy), u = cy - q, a = wave(sd + q * 2.3), z = L.sets[u < 0.16 || u > 0.82 ? 0 : k === 0 ? 2 : 1], up = b.low ? 2 : [1, 9, 15, 22][k];
        g.drawImage(z.cv[(sd * 7 + q) % 3 | 0], (Math.floor(t * 16 + sd * 4) % L.n) * z.w, 0, z.w, z.h, Math.round(b.x + (a - 0.5) * (b.low ? 20 : 11) - z.w / 2 - camX), Math.round(b.y - up + 2 - z.h - camY), z.w, z.h);
      }
    }
    _mask(reg) { if (!reg.cv) { reg.cv = mk(reg.w, reg.w); const q = reg.cv.getContext('2d'), I = q.createImageData(reg.w, reg.w); for (let i = 0; i < reg.m.length; i++) I.data[i * 4 + 3] = reg.m[i] > 60 ? 255 : 0; q.putImageData(I, 0, 0); } return reg.cv; }
    _mass(g, camX, camY, W, H) {
      const Q = this.kept; if (Q && this.puffs.length > 20 && (this.half = ((this.half | 0) + 1) % (this.puffs.length > 170 ? 3 : 2)) !== 0 && this.W === W && Math.abs(Q[4] - camX) < 14 && Math.abs(Q[5] - camY) < 14) { g.globalAlpha = this.thin || 1; if (Q[2] > 0) g.drawImage(this.cv, Q[0], Q[1], Q[2], Q[3], Q[0] + Math.round(Q[4] - camX), Q[1] + Math.round(Q[5] - camY), Q[2], Q[3]); g.globalAlpha = 1; return; }
      this.kept = [0, 0, 0, 0, camX, camY];
      if (!this.top || this.W !== W || this.H !== H) { this.W = W; this.H = H; const n = W * H; this.top = new Float32Array(n); this.sh = new Float32Array(n); this.den = new Float32Array(n); this.own = new Uint16Array(n); this.cv = mk(W, H); this.cg = this.cv.getContext('2d'); this.img = this.cg.createImageData(W, H); this.px = new Uint32Array(this.img.data.buffer); this.tab = new Uint32Array(700 * FN); this.fire = new Uint8Array(700); }
      const top = this.top, sh = this.sh, den = this.den, own = this.own, px = this.px; let X0 = W, Y0 = H, X1 = 0, Y1 = 0, id = 0;
      // the ones that stick out most first: what they cover needs no work any more
      const list = this.list || (this.list = []); list.length = 0; for (const p of this.puffs) if (p.t >= 0) { p.key = (p.y + p.z) * 0.42 + p.r1 * 0.5; list.push(p); } list.sort((a, b) => b.key - a.key);
      for (const p of list) {
        if (id >= 699) continue; const u = p.t / p.life, grow = p.kind === 'bank' ? 1 - Math.pow(1 - Math.min(1, p.t / 1.3), 2.5) : p.born ? Math.min(1, u * 2) : 1 - Math.pow(1 - Math.min(1, u * 1.2), 2.4), r = p.r0 + (p.r1 - p.r0) * grow;
        const cx = p.x - camX, cy = p.y - p.z - camY, e = r * 1.12, x0 = Math.max(0, Math.ceil(cx - e)), x1 = Math.min(W - 1, Math.floor(cx + e)), y0 = Math.max(0, Math.ceil(cy - e)), y1 = Math.min(H - 1, Math.floor(cy + e)); if (x0 > x1 || y0 > y1) continue;
        const me = id++, fire = p.kind === 'fire', bank = p.kind === 'bank', G = p.reg, gx = Math.round(camX) - G.x, gy = Math.round(camY) - G.y; this.fire[me] = fire ? 1 : 0; this._tones(p, u, this.tab, me * FN);
        // eaten: how far the holes have got. Fire: how hot it still is
        const late = bank ? Math.max(0, (p.t - p.life + 2.4) / 2.4) : Math.max(0, (u - (fire ? 0.6 : p.kind === 'dust' ? 0.2 : 0.38)) / (fire ? 0.4 : p.kind === 'dust' ? 0.8 : 0.62)), eat = (fire ? 0.6 : 1.25) * late * (bank ? 1 : 0.55 + 0.45 * late), heat = fire ? Math.pow(1 - u, 0.85) * (1 + (p.hot || 0)) : 0;
        const base = (p.y + p.z) * 0.42 + (fire ? 5 * (1 - u) : 0), rr = 1 / (r * r), ir = 1 / r, ox = p.nx + (bank ? this.t * 3 * p.sp : p.t * 5) + 256 - Math.round(cx), oy = p.ny + p.t * (fire ? 16 : 3) + 256 - Math.round(cy), ruf = p.wisp ? 1.25 : Math.min(1.05, 0.35 + r * 0.05), lid = base + r * 0.9 + 1;
        if (x0 < X0) X0 = x0; if (y0 < Y0) Y0 = y0; if (x1 > X1) X1 = x1; if (y1 > Y1) Y1 = y1;
        for (let y = y0; y <= y1; y++) {
          const dy = y - cy, my = y + gy; if (my < 0 || my >= G.w) continue; const nr = ((y + oy) & 127) << 7;
          for (let x = x0; x <= x1; x++) {
            const mx = x + gx; if (mx < 0 || mx >= G.w) continue; const M = G.m[my * G.w + mx]; if (!M) continue;
            const i = y * W + x; if (den[i] > 0.7 && top[i] > lid) continue; const dx = x - cx, q2 = (dx * dx + dy * dy) * rr; if (q2 > 1.38) continue; const nz = NOISE[nr | ((x + ox) & 127)]; let f = 1 - q2 + (nz - 0.62) * ruf - eat * (1.1 - nz * 0.5) - (1 - M / 255) * 1.3; if (f <= 0) continue;
            const h = base + r * Math.sqrt(f < 1 ? f : 1) * 0.9 + 1; den[i] += f;
            if (h > top[i]) { top[i] = h; own[i] = me; sh[i] = fire ? heat * (0.55 + 0.6 * f) + (nz - 0.5) * 0.42 : (dx * 0.42 + dy * 0.78) * ir * 0.78 - (nz - 0.5) * 0.95; }
          }
        }
      }
      if (X0 > X1) return;
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
        const i = y * W + x, d = den[i]; if (d <= 0) { px[i] = 0; continue; }
        const k = own[i], b = BAYER[(y & 3) << 2 | x & 3]; let c, a = d > 0.2 + b * 0.12 ? 246 : d > 0.07 ? 150 : 70;
        if (this.fire[k]) { let q = ((1 - sh[i]) * (FN - 2) + b * 0.7) | 0; q = q < 0 ? 0 : q >= FN ? FN - 1 : q; c = this.tab[k * FN + q]; }
        else { let q = (2.05 + sh[i] * 2.35 + b * 0.4) | 0; q = q < 0 ? 0 : q >= TONES ? TONES - 1 : q; c = this.tab[k * FN + q]; }
        px[i] = (a << 24 | c) >>> 0; den[i] = 0; top[i] = 0;
      }
      this.kept = [X0, Y0, X1 - X0 + 1, Y1 - Y0 + 1, camX, camY]; this.cg.putImageData(this.img, 0, 0, X0, Y0, X1 - X0 + 1, Y1 - Y0 + 1); g.globalAlpha = this.thin || 1; g.drawImage(this.cv, X0, Y0, X1 - X0 + 1, Y1 - Y0 + 1, X0, Y0, X1 - X0 + 1, Y1 - Y0 + 1); g.globalAlpha = 1;      // (through a gas mask you see more)
    }
    /** the lumps of that smoke: some 3 ms of work, done when there's nothing else to do */
    _lumps() {
      const N = 256; if (this.vs) return;
      const top = new Float32Array(N * N).fill(-1), S = this.vs = new Uint8Array(N * N); let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let k = 0; k < 230; k++) { const cx = rnd() * N, cy = rnd() * N, r = 17 + rnd() * 13, lift = rnd() * 9, ox = rnd() * 128 | 0, oy = rnd() * 128 | 0; for (let y = -r | 0; y <= r; y++) for (let x = -r | 0; x <= r; x++) { const f = 1 - (x * x + y * y) / (r * r) + (NOISE[((y + oy + 128) & 127) << 7 | (x + ox + 128) & 127] - 0.62) * 0.8; if (f <= 0) continue; const X = (cx + x + N) & 255, Y = (cy + y + N) & 255, i = Y * N + X, h = lift + r * Math.sqrt(Math.min(1, f)); if (h <= top[i]) continue; top[i] = h; const v = 2.05 + ((x * 0.42 + y * 0.78) / r * 0.78 - (NOISE[((y + oy + 128) & 127) << 7 | (x + ox + 128) & 127] - 0.5) * 0.95) * 2 + BAYER[(Y & 3) << 2 | X & 3] * 0.4; S[i] = Math.max(0, Math.min(TONES - 1, v | 0)); } }
    }
    /** in the middle of it: smoke from edge to edge, you see nothing. The same lumps as the cloud, on a tile that repeats without a seam */
    veil(g, camX, camY, W, H) {
      if (this.blind < 0.01) return; const N = 256, me = this.o.me(), li = me ? this.o.lightAt(me[0], me[1]).map(v => Math.round(v * 8) / 8) : [1, 1, 1], ramp = me && this.thick(me[0], me[1], 'spore') > 0.3 ? 'spore' : 'cloud2', T = this.veils || (this.veils = new Map()); let c = T.get(ramp);
      if (!this.vs) this._lumps();
      // the tile itself is worked out once; how light it is there (every shot fired in the middle of it changes that) is only a tint over it
      if (!c) { c = mk(N, N); const q = c.getContext('2d'), I = q.createImageData(N, N); for (let i = 0; i < N * N; i++) { const a = RAMPS[ramp][this.vs[i]]; for (let k = 0; k < 3; k++) I.data[i * 4 + k] = a[k]; I.data[i * 4 + 3] = 255; } q.putImageData(I, 0, 0); T.set(ramp, c); }
      if (li[0] !== 1 || li[1] !== 1 || li[2] !== 1) { const D = this.lit || (this.lit = mk(N, N)), key = ramp + li.join(); if (this.litKey !== key) { this.litKey = key; const q = this.litG || (this.litG = D.getContext('2d')); q.globalCompositeOperation = 'source-over'; q.drawImage(c, 0, 0); q.globalCompositeOperation = 'multiply'; q.fillStyle = `rgb(${li.map(v => Math.round(255 * Math.min(1, 0.06 + 0.94 * v))).join()})`; q.fillRect(0, 0, N, N); } c = D; }
      const lay = (dx, dy, a) => { g.globalAlpha = a; const x0 = -(((Math.round(camX + dx) % N) + N) % N), y0 = -(((Math.round(camY + dy) % N) + N) % N); for (let y = y0; y < H; y += N) for (let x = x0; x < W; x += N) g.drawImage(c, x, y); };
      lay(this.t * 6, this.t * 2, Math.min(1, this.blind * 1.02)); lay(131 - this.t * 7, 90 + this.t * 3, this.blind * 0.35); g.globalAlpha = 1;
    }
    /** the flash and the ring running over the ground, cut off where the blast doesn't reach */
    _glare(out, camX, camY, W, H, low) {
      if (!this.tmp || this.tmp.width !== W || this.tmp.height !== H) { this.tmp = mk(W, H); this.tg = this.tmp.getContext('2d'); } const g = this.tg, regs = new Set((low ? this.rings : this.bursts).map(b => b.reg));
      for (const reg of regs) {
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, W, H);
        if (low) for (const r of this.rings) if (r.t >= 0 && r.reg === reg) {
          const u = r.t / r.life, e = 1 - Math.pow(1 - u, 2.2), a = r.r * e, b = a * 0.62; g.globalAlpha = (1 - u) * 0.75; g.fillStyle = '#fff4d8';
          const n = Math.max(24, a * 3 | 0), w = Math.max(1, Math.round(r.w * (1 - u))); for (let k = 0; k < n; k++) { const q = k / n * 6.283; if ((k * 7 + (r.t * 90 | 0)) % 5 === 0) continue; g.fillRect(Math.round(r.x + Math.cos(q) * a - camX), Math.round(r.y + Math.sin(q) * b - camY), w, w); }
        }
        if (!low) for (const b of this.bursts) if (b.reg === reg) {
          const u = b.t / b.life, x = Math.round(b.x - camX), y = Math.round(b.y - 9 - camY), r = b.r * (0.55 + 0.6 * Math.sqrt(u)); if (u > 0.8) continue;
          const disc = (rr, c, a) => { g.globalAlpha = a; g.fillStyle = c; for (let q = -rr | 0; q <= rr; q++) { const w = Math.sqrt(Math.max(0, rr * rr - q * q)) | 0; g.fillRect(x - w, y + Math.round(q * 0.86), w * 2, 1); } };
          disc(r * 1.25, b.white ? '#cfe6ff' : '#ff9a2e', 0.4 * (1 - u)); disc(r, b.white ? '#ffffff' : '#ffe08a', 0.8 * (1 - u)); disc(r * 0.62 * (1 - u * 0.5), '#ffffff', 1 - u * 0.6);
          g.fillStyle = b.white ? '#ffffff' : '#fff0b8'; for (const [a, l] of b.rays) { const L = r * (1 + l * (0.6 + u)); g.globalAlpha = 0.9 * (1 - u); for (let q = r * 0.6; q < L; q += 1) { const w = q < L * 0.7 ? 2 : 1; g.fillRect(Math.round(x + Math.cos(a) * q), Math.round(y + Math.sin(a) * q * 0.8), w, w); } }
        }
        if (!reg.cv) { reg.cv = mk(reg.w, reg.w); const q = reg.cv.getContext('2d'), I = q.createImageData(reg.w, reg.w); for (let i = 0; i < reg.m.length; i++) I.data[i * 4 + 3] = reg.m[i]; q.putImageData(I, 0, 0); }
        g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; g.drawImage(reg.cv, reg.x - Math.round(camX), reg.y - Math.round(camY)); out.drawImage(this.tmp, 0, 0);
      }
    }
    get busy() { return this.puffs.length + this.clods.length; }
  }
  global.Boom = {K, ORDER, SHELLS, Effects, noise: (x, y) => NOISE[(y & 127) << 7 | x & 127]};
})(typeof window !== 'undefined' ? window : globalThis);
