/*
 * weather.js — anything that falls, drifts or blows: rain first of all, but snow, hail, ash, embers, spores, blood, leaves, sand and acid are the same machine
 * with other numbers. Every one of those numbers can be changed (weather set in the console, or W.define / W.start from code).
 *
 *   W.start('rain', 0.7)                    // the one weather; W.add('ash', 0.4) puts another on top; W.stop() lets it all fade
 *   W.start('acid', 1, {area: {x, y, r}})   // only there
 *   W.define('soup', {like: 'rain', colors: ['#c84'], speed: 90})
 *
 * How it looks real (the usual recipe for rain from above): streaks in several layers of depth, each with a spot on the ground it falls to, never over a floor with a
 * roof above it; splashes that don't belong to any drop but fill the ground evenly, as crowns, and as rings where there's a puddle; drips off the edge of roofs, that go on
 * after it stops; ground that slowly gets dark and wet, with puddles that grow and dry up (or snow that settles, with your footprints in it); mist when it pours;
 * gusts that lean on everything at once; and after dark you see drops only where there's light.
 * How it sounds: thousands of small drops mixed once into loops (a wide quiet bed, single fat drops, hail, drumming on a roof), wind, thunder. Outdoors you hear all of
 * it. Indoors it goes through the walls: dull and quiet, clearer by an open door or a broken window and from that side, with the drumming on the roof instead.
 */
(function () {
  const R = Math.random, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k;
  // amount: how much (0..1). count: drops at amount 1. speed: px/s (below 0 it rises). wind, gust: how far it leans, and how much that changes. sway, swayRate: wandering.
  // length, width: of a streak. depth: layers. near: big blurred ones close to the eye. z: how high up they appear. glow: shines by itself. shape: streak | dot | leaf
  // splash: crown | ring | bounce | puff | spark | none. splashes: a second at amount 1. drips: off roofs. mist, tint: haze and darkening. wet, settle: how fast the ground
  // see, thick: past about `see` px it closes in, up to `thick` (0..1) solid. cold: what it does to your warmth. cover: what it leaves on walls (run: streaks down them | pile: it lies on them
  // and drifts against them | ''), coverRate: how fast. stain, stainRate: what sticks to whoever stands in it. grit: gets in your eyes. pelt: hits you on the head. grime: colours of the specks on the screen
  // gets wet or covered (settleMax: how far). effect: what it does to those out in it. sound: how loud each loop is. rise, fall: seconds to come and to go
  const BASE = {count: 700, speed: 430, wind: 40, gust: 0.5, sway: 0, swayRate: 1, length: 11, width: 1, colors: ['#b9cbe0', '#9fb4cd', '#d5e2f0'], alpha: 0.62, depth: 3, near: 0.12, z: 170, glow: false, shape: 'streak',
    splash: 'crown', splashes: 800, splashColor: '', drips: 1, mist: 0.12, mistColor: '#aebccd', tint: '#1c2a42', dark: 0.2, wet: 1, wetColor: '#0e1622', puddles: 1, puddleColor: '#3c4c62', settle: 0, settleMax: 0.9, settleColors: ['#eef3f8', '#dfe8f1', '#c3d2e2'],
    see: 210, thick: 0.62, cold: 0.22, cover: 'run', coverRate: 1, stain: 'wet', stainRate: 3, grit: 0, pelt: 0, grime: null, thunder: 0, glass: 1, dropColor: '#cfe4f2', douse: 1, wash: 1, dirty: 0, spores: 0, hurt: 0, blood: 0, rise: 5, fall: 7, sound: {rain: 0.6, hail: 0, wind: 0.22, crackle: 0, tone: 9000}, area: null};
  const KINDS = {
    rain: {name: 'Rain'},
    drizzle: {name: 'Drizzle', glass: 0.4, count: 420, speed: 260, length: 5, alpha: 0.4, near: 0, splashes: 240, mist: 0.3, dark: 0.12, wet: 0.5, puddles: 0.45, wind: 20, see: 240, thick: 0.45, cold: 0.12, coverRate: 0.6, stainRate: 1.5, sound: {rain: 0.34, wind: 0.12, tone: 7000}},
    storm: {name: 'Storm', glass: 1.6, speed: 560, length: 16, wind: 210, gust: 0.8, wet: 1.8, thunder: 5, drips: 1.6, count: 1300, near: 0.26, mist: 0.6, dark: 0.46, splashes: 1900, see: 135, thick: 0.86, cold: 0.5, coverRate: 1.8, stainRate: 6, sound: {rain: 0.95, wind: 0.75, tone: 11000}},
    blackstorm: {name: 'Black storm', like: 'storm', mist: 0, dark: 0, thunder: 7},
    snow: {name: 'Snow', glass: 0.15, speed: 34, wind: 14, gust: 0.7, sway: 7, swayRate: 1.1, shape: 'dot', width: 2, colors: ['#ffffff', '#eaf1f8', '#d4e0ec'], alpha: 0.92, near: 0.05, z: 200, splash: 'none', drips: 0, mistColor: '#c2cfde', tint: '#5b6e8c', dark: 0.12, wet: 0, settle: 1, douse: 0.35, wash: 0, rise: 8, fall: 8, count: 1300, mist: 0.24, see: 180, thick: 0.72, cold: 0.6, cover: 'pile', stain: 'snow', stainRate: 2.5, grime: ['#ffffff', '#dfe9f3'], sound: {rain: 0, wind: 0.3, tone: 2600}},
    blizzard: {name: 'Blizzard', like: 'snow', mistColor: '#a9b8cb', shape: 'streak', length: 9, colors: ['#ffffff', '#f2f7fc', '#e2ecf5'], speed: 90, wind: 260, gust: 0.8, sway: 10, dark: 0.16, settle: 2.4, count: 1800, near: 0.2, mist: 0.9, see: 74, thick: 0.98, cold: 1.3, coverRate: 2.6, stainRate: 6, sound: {rain: 0, wind: 1.1, tone: 3400}},
    hail: {name: 'Hail', glass: 0.2, count: 460, speed: 620, length: 4, width: 2, colors: ['#eef5fb', '#d3e1ee', '#ffffff'], alpha: 0.85, wind: 60, splash: 'bounce', splashes: 420, splashColor: '#eef5fb', drips: 0.4, mist: 0.1, dark: 0.26, wet: 0.5, settle: 0.12, settleMax: 0.22, see: 190, thick: 0.55, cold: 0.35, cover: 'pile', coverRate: 0.25, pelt: 1, stainRate: 1.5, sound: {rain: 0.3, hail: 1, wind: 0.35, tone: 14000}},
    ash: {name: 'Ash', glass: 0, speed: 20, wind: 10, gust: 0.8, sway: 12, swayRate: 0.7, shape: 'dot', width: 2, colors: ['#8e8a86', '#6d6a67', '#b1aca6', '#4d4a48'], alpha: 0.85, near: 0.04, z: 190, splash: 'none', drips: 0, mistColor: '#7a726c', tint: '#4a3a30', dark: 0.3, wet: 0, settle: 0.5, settleMax: 0.75, settleColors: ['#8f8a85', '#7c7772', '#5f5b57'], douse: 0, wash: 0, dirty: 1, rise: 8, fall: 9, count: 800, mist: 0.6, see: 125, thick: 0.9, cold: 0, cover: 'pile', stain: 'ash', stainRate: 3, grit: 0.6, grime: ['#6d6a67', '#3c3a38', '#8e8a86'], sound: {rain: 0, wind: 0.35, tone: 1500}},
    embers: {name: 'Embers', glass: 0, count: 420, speed: -26, wind: 26, gust: 1, sway: 14, swayRate: 1.6, shape: 'dot', width: 2, colors: ['#ffd27a', '#ff9a3c', '#ff6a24', '#ffe9b0'], alpha: 1, glow: true, near: 0, z: 120, splash: 'none', drips: 0, mist: 0.22, mistColor: '#8a4a2a', tint: '#5a2410', dark: 0.18, wet: 0, douse: 0, wash: 0, see: 170, thick: 0.62, cold: -0.5, cover: '', stain: 'ash', stainRate: 0.6, hurt: 0.25, sound: {rain: 0, wind: 0.25, crackle: 0.9, tone: 6000}},
    starfire: {name: 'Cold fire', like: 'embers', count: 520, speed: -44, wind: 8, sway: 9, colors: ['#f4fbff', '#a8dcff', '#6aa8ff', '#8a7cff'], mist: 0.2, mistColor: '#22306e', tint: '#0c1446', dark: 0.26, hurt: 0, stain: '', stainRate: 0, sound: {rain: 0, wind: 0.5, crackle: 0, tone: 2600}},
    spores: {name: 'Spores', glass: 0, speed: 9, wind: 8, gust: 1, sway: 16, swayRate: 0.6, shape: 'dot', width: 2, colors: ['#c79cf0', '#9d6ad0', '#e4c8ff', '#7cc98a'], alpha: 0.9, glow: true, near: 0.05, z: 150, splash: 'none', drips: 0, mistColor: '#574270', tint: '#3a2058', dark: 0.24, wet: 0, douse: 0, wash: 0, spores: 1, count: 700, mist: 0.6, see: 140, thick: 0.84, cold: 0, cover: 'run', coverRate: 0.5, stain: 'spore', stainRate: 1.6, grime: ['#c79cf0', '#7cc98a', '#9d6ad0'], sound: {rain: 0, wind: 0.3, tone: 700}},
    blood: {name: 'Blood rain', dropColor: '#a31720', colors: ['#a31720', '#c92a2f', '#7c0f18'], alpha: 0.75, splashColor: '#c22b30', mistColor: '#521a1e', tint: '#3c0a10', dark: 0.34, wetColor: '#25060a', puddleColor: '#6d0f17', wash: 0, blood: 1, count: 900, mist: 0.4, see: 150, thick: 0.84, stain: 'blood', stainRate: 3, sound: {rain: 0.5, wind: 0.2, tone: 5200}},
    acid: {name: 'Acid rain', dropColor: '#b7e34a', colors: ['#b7e34a', '#8fc22f', '#dbff86'], alpha: 0.7, splashColor: '#cdf56a', mistColor: '#6d7c3c', tint: '#2f3a10', wetColor: '#14200a', puddleColor: '#6f8c22', count: 950, mist: 0.5, dark: 0.3, hurt: 2, see: 145, thick: 0.86, stain: 'acid', stainRate: 2.5, coverRate: 1.4, sound: {rain: 0.65, wind: 0.18, crackle: 0.35, tone: 9000}},
    sporerain: {name: 'Spore rain', dropColor: '#b98ae6', count: 1000, speed: 330, length: 9, colors: ['#b98ae6', '#8f62c4', '#8fd49a'], alpha: 0.72, wind: 60, glow: true, near: 0.14, splash: 'crown', splashColor: '#d3aef5', mist: 0.6, mistColor: '#4d416a', tint: '#2a1844', dark: 0.36, wetColor: '#170d24', puddleColor: '#6a4a94', wash: 0, spores: 1.8, douse: 0.8, see: 125, thick: 0.92, cover: 'run', coverRate: 1.3, stain: 'spore', stainRate: 3, grime: ['#c79cf0', '#7cc98a'], sound: {rain: 0.6, wind: 0.3, tone: 5000}},
    leaves: {name: 'Leaves', glass: 0, count: 170, speed: 30, wind: 60, gust: 1.2, sway: 18, swayRate: 1.3, shape: 'leaf', width: 3, colors: ['#c8762c', '#a4531f', '#d9a03a', '#7d8a35'], alpha: 1, near: 0, z: 150, splash: 'none', drips: 0, mist: 0, dark: 0, wet: 0, settle: 0.08, settleMax: 0.12, settleColors: ['#b0672a', '#8f4a1e', '#c08c34'], douse: 0, wash: 0, see: 0, thick: 0, cold: 0.05, cover: '', stain: '', sound: {rain: 0, wind: 0.5, tone: 3800}},
    sand: {name: 'Sandstorm', glass: 0, speed: 60, wind: 420, gust: 0.7, sway: 3, swayRate: 3, length: 7, colors: ['#e0c084', '#c8a264', '#f0d8a4'], alpha: 0.6, z: 90, splash: 'none', drips: 0, mist: 1, mistColor: '#a88450', tint: '#6b4a1e', dark: 0.26, wet: 0, settle: 0.35, settleMax: 0.5, settleColors: ['#d8b87c', '#c6a266', '#ab8850'], douse: 0.1, wash: 0, dirty: 1, count: 1500, near: 0.24, see: 70, thick: 0.98, cold: 0, cover: 'pile', coverRate: 1.6, stain: 'sand', stainRate: 6, grit: 1, grime: ['#d8b87c', '#ab8850', '#f0d8a4'], sound: {rain: 0, wind: 1.5, tone: 3000}},
    fog: {name: 'Fog', glass: 0.1, count: 0, mist: 1, mistColor: '#b9c3cc', dark: 0.05, splash: 'none', splashes: 0, drips: 0, wet: 0.1, puddles: 0, douse: 0, wash: 0, see: 88, thick: 0.96, cold: 0.12, cover: '', stain: '', sound: {rain: 0, wind: 0.14, tone: 900}},
  };
  const full = k => { const q = KINDS[k], up = q.like ? full(q.like) : BASE; return {...up, ...q, sound: {...up.sound, ...(q.sound || {})}}; };
  const rgb = c => { const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c || ''); if (!m) return [255, 255, 255]; const h = m[1].length === 3 ? [...m[1]].map(q => q + q).join('') : m[1], n = parseInt(h, 16); return [n >> 16, n >> 8 & 255, n & 255]; };
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  // ---- one cloud of numbers for the ground: smooth, repeats every 512 px
  let NOISE = null; const NS = 512;
  function noise() {
    if (NOISE) return NOISE; NOISE = new Uint8Array(NS * NS); const F = new Float32Array(NS * NS); let s = 99, lo = 9, hi = -9; const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    for (const [cell, amp] of [[64, 1], [32, 0.6], [16, 0.35], [8, 0.2], [2, 0.09]]) { const n = NS / cell, G = Float32Array.from({length: n * n}, rnd); for (let y = 0; y < NS; y++) { const fy = y / cell, y0 = fy | 0, ay = fy - y0, sy = ay * ay * (3 - 2 * ay), y1 = (y0 + 1) % n; for (let x = 0; x < NS; x++) { const fx = x / cell, x0 = fx | 0, ax = fx - x0, sx = ax * ax * (3 - 2 * ax), x1 = (x0 + 1) % n; F[y * NS + x] += amp * lerp(lerp(G[y0 * n + x0], G[y0 * n + x1], sx), lerp(G[y1 * n + x0], G[y1 * n + x1], sx), sy); } } }
    // (spread evenly: a tenth of the ground is below 0.1, and so on)
    for (const v of F) { if (v < lo) lo = v; if (v > hi) hi = v; } const H = new Uint32Array(1024); for (const v of F) H[Math.min(1023, (v - lo) / (hi - lo) * 1024 | 0)]++; const C = new Float32Array(1024); let sum = 0; for (let i = 0; i < 1024; i++) { sum += H[i]; C[i] = sum / F.length; } for (let i = 0; i < F.length; i++) NOISE[i] = C[Math.min(1023, (F[i] - lo) / (hi - lo) * 1024 | 0)] * 255; return NOISE;
  }

  /** 0..1: how deep the ground dips there. Longer than they're high, as seen from above at a slant */
  const pond = (x, y) => { const N = NOISE || noise(); return (N[(((y * 3) & 511) << 9) + ((x * 2 + (y >> 1)) & 511)] * 0.62 + N[(((y + 77) & 511) << 9) + ((x + 191) & 511)] * 0.38) / 255 * 1.12; };
  class Weather {
    /** H: {view: [w, h], tile, wallH, covered(x, y): a roof there, wall(x, y), hard(x, y): 0..1 how well water stands there, light(x, y) or null by day: 0..1, folk(cb), exposure(): {open 0..1, side -1..1, under} , snd, tick(K, amount, dt): what it does to those in it} */
    constructor(H) { this.H = H; this.on = []; this.wind = 0; this.gust = 0; this.t = 0; this.flash = 0; this.bolts = []; this.spl = []; this.dripL = []; this.chunks = new Map(); this.sprites = new Map(); this.canvas = null; this.nextBolt = 9; this.tickT = 0; this.muffle = 1; this.audio = null; this.wetness = 0; this.wallKey = new Map(); this.wallT = 0; }
    get kinds() { return KINDS; }
    /** add a kind of your own, or change one: fields left out are like `like` (or rain) */
    define(k, o) { KINDS[k] = {...(KINDS[k] || {name: k[0].toUpperCase() + k.slice(1), like: 'rain'}), ...o}; for (const w of this.on) if (w.k === k) this._again(w); return KINDS[k]; }
    /** half the drops, for weak computers */
    spare(v) { if (!!this.less === !!v) return; this.less = !!v; for (const w of this.on) this._again(w); }
    /** how much of it the player wants to see: drops in the air (1, less, 0: just enough to know that it rains) and on the screen */
    want(air, glass) { this.glassK = glass; const k = air >= 1 ? 1 : air > 0 ? 0.5 : 0.2; if (k === (this.airK || 1)) return; this.airK = k; for (const w of this.on) this._again(w); }
    _again(w) { w.K = {...full(w.k), ...w.over, sound: {...full(w.k).sound, ...(w.over.sound || {})}}; if (this.less) { w.K.count *= 0.5; w.K.splashes *= 0.5; } if (this.airK < 1) { w.K.count *= this.airK; w.K.splashes *= this.airK; } w.rgb = null; this.sprites.clear(); this.chunks.clear(); const n = Math.ceil(Math.min(3000, w.K.count)); if (!w.gx || w.gx.length !== n) { w.gx = new Float32Array(n); w.gy = new Float32Array(n); w.z = new Float32Array(n); w.q = new Float32Array(n); w.lay = new Uint8Array(n); w.fresh = true; } }
    add(k, amount = 0.6, over = {}) { if (!KINDS[k]) return null; let w = this.on.find(q => q.k === k && !q.over.area && !over.area); if (!w) { w = {k, amt: 0, want: amount, over: {}, wet: 0, cover: 0, wall: 0, dir: R() < 0.5 ? -1 : 1}; this.on.push(w); } w.want = clamp(amount, 0, 1); w.ending = false; w.over = {...w.over, ...over}; this._again(w); return w; }
    start(k, amount, over) { for (const w of this.on) if (w.k !== k) { w.want = 0; w.ending = true; } return this.add(k, amount, over); }
    stop(k) { for (const w of this.on) if (!k || w.k === k) { w.want = 0; w.ending = true; } }
    /** at once, ground and all */
    clear() { this.on.length = 0; this.wallKey.clear(); if (this.H.stains) this.H.stains.unskin(); this.spl.length = 0; this.dripL.length = 0; if (this.drops) this.drops.length = 0; this.bolts.length = 0; this.flash = 0; this.chunks.clear(); }
    moved() { this.chunks.clear(); this.wallKey.clear(); for (const w of this.on) w.fresh = true; this.spl.length = 0; this.dripL.length = 0; }
    get active() { return this.on.some(w => !w.ending); }
    /** how much of w falls at a place */
    at(w, x, y) { const a = w.K.area; if (!a) return 1; const d = Math.hypot(x - a.x, y - a.y) / a.r; return d > 1 ? 0 : d < 0.7 ? 1 : (1 - d) / 0.3; }

    update(dt, camX, camY) {
      if (!this.on.length) { this.flash = 0; if (this.audio) this._sound(dt); if (this.wallKey.size && (this.wallT -= dt) <= 0) { this.wallT = 0.2; this._walls(camX, camY); } return; } this.t += dt; const [VW, VH] = this.H.view, H = this.H; this.gust = 0.5 * Math.sin(this.t * 0.37) + 0.3 * Math.sin(this.t * 0.91 + 1.3) + 0.35 * Math.sin(this.t * 0.13 + 4) + 0.12 * Math.sin(this.t * 2.3);
      for (let i = this.on.length - 1; i >= 0; i--) {
        const w = this.on[i], K = w.K; w.amt += clamp(w.want - w.amt, -dt / Math.max(0.05, K.fall), dt / Math.max(0.05, K.rise));
        // the ground: slowly wet and slowly dry again; snow stays longer
        w.wet = clamp(w.wet + dt * (w.amt > 0.02 ? K.wet * w.amt / 26 * (w.wet < 0.35 + w.amt * 0.65 ? 1 : 0) : -1 / 70), 0, 1); w.cover = clamp(w.cover + dt * (w.amt > 0.02 ? K.settle * w.amt / 45 * (w.cover < K.settleMax ? 1 : 0) : w.ending ? -1 / 80 : 0), 0, 1); const wsh = this.on.some(q => q !== w && q.amt > 0.2 && q.K.wash); w.wall = clamp(w.wall + dt * (K.cover && w.amt > 0.02 ? w.wall < 0.3 + 0.7 * w.amt ? K.coverRate * w.amt / 45 : 0 : -1 / (wsh ? 10 : K.wash ? 40 : 80)), 0, 1);
        if (w.ending && w.amt <= 0 && w.wet <= 0 && w.cover <= 0 && w.wall <= 0) { this.on.splice(i, 1); continue; }
        const lean = this.lean(w), n = Math.round(w.gx.length * w.amt), X0 = camX - 60, Y0 = camY - 10, W = VW + 120, Hh = VH + K.z + 20; w.n = n;
        if (w.fresh) { w.fresh = false; for (let k = 0; k < w.gx.length; k++) { w.gx[k] = X0 + R() * W; w.gy[k] = Y0 + R() * Hh; w.z[k] = R() * K.z; w.q[k] = R(); const u = R(); w.lay[k] = u < K.near ? 9 : Math.min(K.depth - 1, R() * K.depth | 0); } }
        for (let k = 0; k < n; k++) {
          const L = w.lay[k], sp = K.speed * (L === 9 ? 1.7 : 1 - 0.18 * L) * (0.85 + 0.3 * w.q[k]); w.z[k] -= sp * dt; if (w.z[k] <= 0 || w.z[k] > K.z) { w.z[k] = K.speed < 0 ? 0.01 : K.z + (w.z[k] < -K.z ? 0 : w.z[k]); w.gx[k] = X0 + R() * W; w.gy[k] = Y0 + R() * Hh; }
          // (the box of drops goes with the camera: what leaves on one side comes in on the other)
          if (w.gx[k] < X0) w.gx[k] += W; else if (w.gx[k] > X0 + W) w.gx[k] -= W; if (w.gy[k] < Y0) w.gy[k] += Hh; else if (w.gy[k] > Y0 + Hh) w.gy[k] -= Hh; if (K.speed < 60 && K.speed > -60) w.gx[k] += lean * sp * 0 + this.push(w) * dt;
        }
        // splashes, anywhere it's open
        if (K.splash !== 'none') { w.sp = (w.sp || 0) + K.splashes * w.amt * dt; while (w.sp > 0) { w.sp--; const x = camX + R() * VW, y = camY + R() * (VH + 14); if (this.spl.length > 460 || K.area && R() > this.at(w, x, y)) continue; this.splash(w, x, y); } H.folk((x, y) => { if (R() < w.amt * dt * 9 && !H.covered(x, y)) this.spl.push({x: x + (R() - 0.5) * 9, y, h: 19 + R() * 5, t: 0, w, k: K.splash === 'bounce' ? 'bounce' : 'crown', top: true, small: true, vx: (R() - 0.5) * 30}); }); }
        // off the edge of the roofs, for a while after too
        const dr = K.drips * Math.max(w.amt, w.wet * 0.45); if (dr > 0.02) for (let q = 0; q < 7; q++) { const x = camX + R() * VW, y = camY + R() * (VH + 20), T = H.tile, tx = Math.floor(x / T), ty = Math.floor(y / T); if (R() > dr * dt * 60 * 0.3 || this.dripL.length > 90) continue; if (H.wall(tx * T + 8, ty * T + 8) && !H.wall(tx * T + 8, ty * T + T + 8) && !H.covered(tx * T + 8, ty * T + T + 8) && H.covered(tx * T + 8, ty * T - 8) && !(K.area && !this.at(w, x, y))) this.dripL.push({x: Math.floor(x / 5) * 5 + ((tx * 7) % 4), y: ty * T + T + 2, z: H.wallH, v: 0, w}); }
        // thunder
        if (K.thunder && w.amt > 0.3 && (this.nextBolt -= dt * K.thunder / 5) <= 0) { this.nextBolt = 5 + R() * 14; this.lightning(R()); }
      }
      for (let k = this.spl.length - 1; k >= 0; k--) { const s = this.spl[k]; s.t += dt; if (s.vx) s.x += s.vx * dt; if (s.t > (s.k === 'bounce' ? 0.34 : s.k === 'ring' ? 0.42 : 0.2)) { this.spl[k] = this.spl[this.spl.length - 1]; this.spl.pop(); } }
      for (let k = this.dripL.length - 1; k >= 0; k--) { const d = this.dripL[k]; d.v += 420 * dt; d.z -= d.v * dt; if (d.z <= 0) { if (this.spl.length < 460) this.splash(d.w, d.x, d.y, true); this.dripL[k] = this.dripL[this.dripL.length - 1]; this.dripL.pop(); } }
      this.flash = 0; for (let k = this.bolts.length - 1; k >= 0; k--) { const b = this.bolts[k]; b.t += dt; this.flash = Math.max(this.flash, b.k * Math.max(Math.exp(-b.t * 9), b.t > 0.13 ? 0.8 * Math.exp(-(b.t - 0.13) * 5) : 0)); if (!b.said && b.t > b.late) { b.said = true; this._thunder(b); } if (b.t > 9) this.bolts.splice(k, 1); }
      if ((this.wallT -= dt) <= 0) { this.wallT = 0.2; this._walls(camX, camY); } this.wetness = this.on.reduce((a, w) => Math.max(a, w.K.area ? 0 : w.wet), 0); if ((this.tickT -= dt) <= 0) { this.tickT = 0.5; for (const w of this.on) if (w.amt > 0.05 && H.tick) H.tick(w, 0.5); } this._sound(dt);
    }
    /** a bolt somewhere: near 0..1 (1: right overhead) */
    lightning(near = 0.5) { this.bolts.push({t: 0, k: 0.45 + 0.55 * near, near, late: 0.12 + (1 - near) * 3.4}); }
    /** px sideways for every px of height; gusts lean on everything at once */
    lean(w) { const K = w.K; return clamp(w.dir * K.wind * (1 + K.gust * this.gust) / Math.max(40, Math.abs(K.speed)), -3.2, 3.2); }
    push(w) { return w.dir * w.K.wind * (1 + w.K.gust * this.gust); }
    /** px a second it shoves somebody who stands in it, to the right (or below 0 to the left). A breeze does nothing */
    get shove() { let s = 0; for (const w of this.on) if (!w.K.area && w.amt > 0.02) { const p = this.push(w); s += Math.sign(p) * clamp((Math.abs(p) - 70) / 330, 0, 1.15) * 46 * w.amt; } return clamp(s, -54, 54); }
    /** how far anybody can see out there, in px */
    get haze() { let c = 1e9; for (const w of this.on) if (!w.K.area && w.K.thick * w.amt > 0.05) c = Math.min(c, w.K.see * lerp(4, 1.35, Math.min(1, w.K.thick * Math.sqrt(w.amt)))); return c; }
    puddle(w, x, y) { return w.K.puddles && w.wet > 0.08 && pond(x, y) > 1 - w.wet * 0.24 * w.K.puddles * this.H.hard(x, y); }
    splash(w, x, y, drip) {
      const H = this.H, T = H.tile; x = Math.floor(x); y = Math.floor(y); if (H.covered(x, y)) return; let top = false; if (H.wall(x, y)) { if ((((y % T) + T) % T) > 16 - H.wallH + T) return; y -= H.wallH; top = true; } else if (H.wall(x, y + H.wallH - 2)) return; const K = w.K, pond = !top && K.splash === 'crown' && this.puddle(w, x, y);
      this.spl.push({x, y, h: 0, t: drip ? 0 : R() * 0.05, w, k: pond ? 'ring' : K.splash, top, small: !drip && R() < 0.6, vx: K.splash === 'bounce' ? (R() - 0.5) * 46 : 0});
    }
    /** somebody puts a foot down: a print in the snow, a splash in a puddle. true: it splashed */
    step(x, y, left) {
      if (!this.on.length || this.H.covered(x, y)) return false; x = Math.floor(x); y = Math.floor(y); let wet = false; for (const w of this.on) { if (w.cover > 0.15 && this.at(w, x, y)) { const C = this.chunks.get((x >> 6) + ',' + (y >> 6)), X = (x & 63) + (left ? -3 : 2), Y = (y & 63) - 1; if (C) { C.g.clearRect(X, Y, 2, 2); C.g.fillStyle = 'rgba(40,52,74,.28)'; C.g.fillRect(X, Y - 1, 2, 1); } } if (this.puddle(w, x, y)) { wet = true; for (let q = 0; q < 3; q++) this.spl.push({x: x + (R() - 0.5) * 8, y: y + (R() - 0.5) * 3, h: 0, t: 0, w, k: q ? 'crown' : 'ring', vx: (R() - 0.5) * 20}); } } return wet;
    }

    // ---------------------------------------------------------------- walls
    /** what the weather leaves on the walls you can see, a few tiles at a time: streaks running down them, or snow, sand and ash that lies on top, clings to the windward edge and drifts against the foot */
    _walls(camX, camY) {
      const H = this.H, st = H.stains; if (!st || !H.brick) return; const T = H.tile, [VW, VH] = H.view, L = this.on.filter(w => w.wall > 0.02 && w.K.cover), dir = Math.sign(this.shove); let budget = 46; for (const w of L) w.rgb2 = w.rgb2 && w.rgb2.K === w.K ? w.rgb2 : {K: w.K, set: w.K.settleColors.map(rgb), run: [rgb(w.K.wetColor), rgb(w.K.puddleColor), rgb(w.K.splashColor || w.K.colors[0])]};
      const open = (tx, ty) => !H.brick(tx, ty) && !H.covered(tx * T + 8, ty * T + 8), y0 = Math.floor(camY / T) - 1, y1 = Math.floor((camY + VH + H.wallH) / T) + 1, x0 = Math.floor(camX / T) - 1, x1 = Math.floor((camX + VW) / T) + 1, n = (y1 - y0 + 1) * (x1 - x0 + 1);
      for (let q = 0; q < n && budget > 0; q++) {
        const c = this.wallAt = ((this.wallAt || 0) + 1) % n, tx = x0 + c % (x1 - x0 + 1), ty = y0 + (c / (x1 - x0 + 1) | 0); if (!H.brick(tx, ty)) continue; const id = ty * 65536 + tx, front = open(tx, ty + 1), E = open(tx + 1, ty), W = open(tx - 1, ty), N = open(tx, ty - 1), any = front || E || W || N; let key = ''; if (any) for (const w of L) { const a = w.wall * this.at(w, tx * T + 8, ty * T + 8); if (a > 0.02) key += w.k + Math.ceil(a * 22) + ','; }
        let s = st.wallSlot(tx, ty, false); const had = this.wallKey.get(id); if (s >= 0 ? (had || '') === key && (had || !st.skin.has(s)) : !key) continue; budget--; if (!key) { st.skinWall(s, null); this.wallKey.delete(id); continue; }
        if (s < 0) { if (st.skin.size > 700 || st.stats.walls >= st.wMax - 40) st.dropSkins(60); s = st.wallSlot(tx, ty); } const F = L.map(w => this._skin(w, tx, ty, Math.ceil(w.wall * this.at(w, tx * T + 8, ty * T + 8) * 22) / 22, dir, front, W, E)); st.skinWall(s, (x, y) => { let r = null; for (const f of F) r = f(x, y) || r; return r; }); this.wallKey.set(id, key);
      }
      if (!L.length && budget === 46) { st.unskin(); this.wallKey.clear(); }          // (it's over, and all you can see is clean: the rest goes at once)
      if (this.wallKey.size > 3000) for (const k of this.wallKey.keys()) { this.wallKey.delete(k); if (this.wallKey.size < 2000) break; }
    }
    /** colour at (x, y) of a wall tile: rows 0..15 the top, 16 and on the face. The same place always comes at the same level, so it creeps on and off again */
    _skin(w, tx, ty, lvl, dir, front, west, east) {
      const N = noise(), K = w.K, C = w.rgb2, X0 = tx * 16, Y0 = ty * 16, wind = Math.min(1, K.wind / 300), hash = (a, b) => (((a * 73856093 ^ b * 19349663) >>> 4) % 997) / 997, n = (x, y) => (N[(((y * 2) & 511) << 9) + ((x * 2) & 511)] * 0.65 + N[(((y + 91) & 511) << 9) + ((x + 47) & 511)] * 0.35) / 255; if (lvl <= 0) return () => null;
      if (K.cover === 'pile') {
        const S = C.set, bank = x => { const d = dir > 0 ? west ? x : 99 : dir < 0 ? east ? 15 - x : 99 : 99; return Math.max(0, 1 - d / 7) * (0.2 + 0.4 * wind); }, t = (x, y) => n(X0 + x, Y0 + y) * 0.76 + hash(X0 + x, Y0 + y) * 0.22 - bank(x), k = lvl * Math.min(1, K.settleMax + 0.25);
        return (x, y) => { if (y < 16) { if (t(x, y) > k) return null; const low = t(x, y + 1) > k; return [...(low ? S[S.length - 1] : n(X0 + x + 200, Y0 + y) > 0.45 ? S[0] : S[1 % S.length]), 0.96]; } if (!front) return null; const r = y - 16, v = n(X0 + x, Y0 + 300), a = Math.round(k * (1.2 + v * 3.4)), b = Math.round(k * (1 + v * 5) * (0.7 + wind)); if (r < a) return [...(r === a - 1 ? S[S.length - 1] : S[0]), 0.96]; if (17 - r < b) return [...(17 - r === b - 1 ? S[0] : S[1 % S.length]), 0.96]; return hash(X0 + x, Y0 + y * 7) < k * (0.05 + 0.3 * wind) * (0.4 + v) ? [...S[1 % S.length], 0.85] : null; };
      }
      const wet = K.wash > 0, [dk, mid, hi] = C.run, run = X => { const h = hash(X, 11 + ty); return h < lvl * (wet ? 0.6 : 0.48) ? [hash(X, 77 + ty) * 5 | 0, (3 + hash(X, 5 + ty) * 15) * Math.min(1, lvl * 1.3)] : null; };
      return (x, y) => { if (y < 16) { const v = n(X0 + x, Y0 + y) * 0.8 + hash(X0 + x, Y0 + y) * 0.2; if (v < lvl * 0.42) return [...(wet ? mid : n(X0 + x + 90, Y0 + y) > 0.5 ? mid : dk), wet ? 0.42 : 0.72]; return wet ? [...dk, 0.26 * lvl] : null; } if (!front) return null; const r = y - 16, q = run(X0 + x); if (q && r >= q[0] && r < q[0] + q[1]) { const u = (r - q[0]) / q[1]; if (r + 1 >= q[0] + q[1] && !wet) return [...hi, 0.9]; return [...(wet ? u > 0.8 ? hi : dk : mid), wet ? u > 0.8 ? 0.3 : 0.5 : 0.85 - 0.3 * u]; } if (r < lvl * 2.4 * (0.4 + n(X0 + x, Y0 + 60)) && !wet) return [...mid, 0.8]; return wet ? [...dk, 0.24 * lvl] : null; };
    }

    // ---------------------------------------------------------------- drawing
    /** the wet, the puddles, the snow, and the splashes on the ground: under everybody. g: the ground picture, from camX, camY */
    ground(g, camX, camY, w, h) {
      if (!this.on.length) return; const W = this.on.filter(q => q.wet > 0.015 || q.cover > 0.012); if (W.length) {
        const key = W.map(q => q.k + (q.K.wet ? Math.round(q.wet * 12) : 0) + '/' + Math.round(q.cover * 26)).join(); let budget = 3; for (let cy = camY >> 6; cy <= (camY + h) >> 6; cy++) for (let cx = camX >> 6; cx <= (camX + w) >> 6; cx++) { const id = cx + ',' + cy; let C = this.chunks.get(id); if (!C) { C = {c: cv(64, 64), key: ''}; C.g = C.c.getContext('2d'); this.chunks.set(id, C); this._chunk(C, cx, cy, W); C.key = key; } else if (C.key !== key && budget-- > 0) { this._chunk(C, cx, cy, W); C.key = key; } g.drawImage(C.c, cx * 64 - camX, cy * 64 - camY); }
        if (this.chunks.size > 260) { let n = 90; for (const k of this.chunks.keys()) { if (!n--) break; this.chunks.delete(k); } }
      }
      for (const s of this.spl) if (!s.top) this._splash(g, s, camX, camY, 1);
    }
    /** 64 x 64 of the ground */
    _chunk(C, cx, cy, W) {
      const N = noise(), H = this.H, I = C.g.createImageData(64, 64), d = I.data, T = H.tile;
      for (const w of W) {
        const K = w.K; if (!w.rgb) w.rgb = {wet: rgb(K.wetColor), pud: rgb(K.puddleColor), set: K.settleColors.map(rgb), hi: rgb(K.puddleColor).map(v => Math.min(255, v * 1.5 + 50))}; const C1 = w.rgb;
        for (let ty = 0; ty < 64 / T; ty++) for (let tx = 0; tx < 64 / T; tx++) {
          const X0 = cx * 64 + tx * T, Y0 = cy * 64 + ty * T, mx = X0 + T / 2, my = Y0 + T / 2; if (H.covered(mx, my) || H.wall(mx, my)) continue; const a = this.at(w, mx, my); if (a <= 0) continue; const hard = H.hard(mx, my), th = 1 - w.wet * 0.24 * K.puddles * hard * a, damp = w.wet * a * (0.2 + 0.2 * hard);
          for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
            const X = X0 + x, Y = Y0 + y, o = ((ty * T + y) * 64 + tx * T + x) * 4, n = w.wet > 0.08 ? pond(X, Y) : 0; let r = -1, gg = 0, b = 0, al = 0;
            if (w.wet > 0.015) { if (n > th && w.wet > 0.08) { const up = pond(X, Y - 1) > th, dn = pond(X, Y + 1) > th, deep = n > th + 0.05; [r, gg, b] = !up ? C1.wet : !dn ? C1.hi : C1.pud; al = !up ? 0.6 : !dn ? 0.55 : deep ? 0.66 : 0.5; if (up && dn && deep && ((X * 3 + Y * 17) % 61) < 7 && Y % 5 === 0) { [r, gg, b] = C1.hi; al = 0.5; } } else { [r, gg, b] = C1.wet; al = damp * (0.8 + 0.4 * n); } }
            if (w.cover > 0.012) { const m = (N[(((Y * 2 + 211) & 511) << 9) + ((X * 2 + 97) & 511)] * 0.6 + N[(((Y + 31) & 511) << 9) + ((X + 333) & 511)] * 0.4) / 255, fine = ((X * 73856093 ^ Y * 19349663) >>> 3) % 100 / 100, c = w.cover * a * (hard > 0.6 ? 0.88 : 1), v = m * 0.72 + fine * 0.28; if (v < c) { const q = N[(((Y * 2) & 511) << 9) + ((X * 2) & 511)], S = C1.set, edge = (N[(((Y * 2 + 213) & 511) << 9) + ((X * 2 + 97) & 511)] * 0.6 + N[(((Y + 32) & 511) << 9) + ((X + 333) & 511)] * 0.4) / 255 * 0.72 + 0.14 > c; [r, gg, b] = edge ? S[S.length - 1] : q > 120 ? S[0] : S[1 % S.length]; al = 0.95; } }
            if (r >= 0 && al > 0) { const k = d[o + 3] / 255, na = al + k * (1 - al); d[o] = (r * al + d[o] * k * (1 - al)) / na; d[o + 1] = (gg * al + d[o + 1] * k * (1 - al)) / na; d[o + 2] = (b * al + d[o + 2] * k * (1 - al)) / na; d[o + 3] = na * 255; }
          }
        }
      }
      C.g.putImageData(I, 0, 0);
    }
    _splash(g, s, camX, camY, a) {
      const K = s.w.K, c = K.splashColor || K.colors[K.colors.length - 1], x = Math.floor(s.x) - camX, y = Math.floor(s.y - s.h) - camY; g.fillStyle = c; const dot = (i, j, q) => { g.globalAlpha = a * q; g.fillRect(x + i, y + j, 1, 1); };
      if (s.k === 'ring') { const u = s.t / 0.42, r = 1 + Math.floor(u * 6), q = 0.62 * (1 - u); g.globalAlpha = a * q; const ry = Math.max(1, r >> 1); g.fillRect(x - r + 1, y - ry, r * 2 - 1, 1); g.fillRect(x - r + 1, y + ry, r * 2 - 1, 1); g.fillRect(x - r, y - ry + 1, 1, ry * 2 - 1); g.fillRect(x + r, y - ry + 1, 1, ry * 2 - 1); }
      else if (s.k === 'bounce') { const u = s.t / 0.34, z = Math.round(Math.sin(u * Math.PI) * 6); g.globalAlpha = a * (1 - u * 0.5); g.fillRect(x, y - z - 1, 2, 2); }
      else if (s.k === 'puff') { const u = s.t / 0.2; g.globalAlpha = a * 0.4 * (1 - u); g.fillRect(x - 1 - (u * 2 | 0), y - 1, 3 + (u * 4 | 0), 2); }
      else if (s.k === 'spark') { const u = s.t / 0.2; dot(Math.round(u * 3), -Math.round(u * 3), 1 - u); dot(-Math.round(u * 3), -Math.round(u * 2), 1 - u); }
      else { const f = s.t < 0.05 ? 0 : s.t < 0.11 ? 1 : 2; if (f === 0) { dot(0, 0, 0.9); dot(0, -1, 0.6); } else if (s.small) { dot(-f, -1, 0.65 / f); dot(f, -1, 0.65 / f); } else if (f === 1) { dot(-1, -2, 0.75); dot(1, -2, 0.75); dot(-2, 0, 0.5); dot(2, 0, 0.5); dot(0, 0, 0.4); } else { dot(-3, -2, 0.45); dot(3, -2, 0.45); dot(-2, 0, 0.3); dot(2, 0, 0.3); } }
      g.globalAlpha = 1;
    }
    /** one streak (or flake), drawn once for each lean, colour and strength */
    _sprite(w, ci, lay, lean, lit) {
      const id = w.k + (w.K.area ? 'a' : '') + ci + '/' + lay + '/' + lean + '/' + lit; let s = this.sprites.get(id); if (s) return s; const K = w.K, near = lay === 9, L = Math.max(1, Math.round(K.length * (near ? 2.1 : 1 - 0.2 * lay))), a = K.alpha * (near ? 0.34 : 1 - 0.22 * lay) * (0.1 + 0.9 * lit / 6), c = rgb(K.colors[ci]), wd = near ? K.width + 1 : K.width; let g;
      if (K.shape === 'streak') { const k = lean / 8, l = Math.max(1, Math.round(L / Math.hypot(1, k))), dx = Math.ceil(Math.abs(k) * l); s = {c: cv(dx + wd + 1, l + 1), ox: k > 0 ? 0 : dx, oy: l}; g = s.c.getContext('2d'); for (let j = 0; j <= l; j++) { g.fillStyle = `rgba(${c},${(a * (0.35 + 0.65 * (1 - j / (l + 1)))).toFixed(3)})`; g.fillRect(s.ox + Math.round(k * j) , l - j, wd, 1); if (Math.abs(k) > 1.2) g.fillRect(s.ox + Math.round(k * j), l - j, Math.ceil(Math.abs(k)), 1); } }
      else if (K.shape === 'leaf') { s = {c: cv(5, 5), ox: 2, oy: 2}; g = s.c.getContext('2d'); const f = lay % 3; g.fillStyle = `rgba(${c},${a.toFixed(3)})`; if (f === 0) { g.fillRect(0, 2, 4, 2); g.fillRect(1, 1, 2, 1); } else if (f === 1) { g.fillRect(1, 1, 2, 4); } else g.fillRect(0, 2, 4, 1); g.fillStyle = `rgba(${c.map(v => v * 0.62 | 0)},${a.toFixed(3)})`; g.fillRect(1, 2, 2, 1); }
      else { const z = near ? wd + 1 : lay ? Math.max(1, wd - 1) : wd; s = {c: cv(z + 2, z + 2), ox: 1, oy: 1}; g = s.c.getContext('2d'); if (K.glow) { g.fillStyle = `rgba(${c},${(a * 0.25).toFixed(3)})`; g.fillRect(0, 1, z + 2, z); g.fillRect(1, 0, z, z + 2); } g.fillStyle = `rgba(${c},${a.toFixed(3)})`; g.fillRect(1, 1, z, z); if (z > 2) { g.clearRect(1, 1, 1, 1); g.clearRect(z, z, 1, 1); } }
      // (all of them on one sheet: thousands of drops from one picture go out in one go)
      const A = this.sheet || (this.sheet = {c: cv(1024, 1024), x: 0, y: 0, h: 0}), sw = s.c.width, sh = s.c.height; if (!A.g) A.g = A.c.getContext('2d'); if (A.x + sw + 1 > 1024) { A.x = 0; A.y += A.h + 1; A.h = 0; } if (A.y + sh > 1024) { this.sprites.clear(); A.c = cv(1024, 1024); A.g = A.c.getContext('2d'); A.x = A.y = A.h = 0; }
      A.g.drawImage(s.c, A.x, A.y); s.at = A.c; s.x = A.x; s.y = A.y; s.w = sw; s.h = sh; s.c = null; A.x += sw + 1; A.h = Math.max(A.h, sh); this.sprites.set(id, s); return s;
    }
    /** what's in the air. g: a picture of its own over the sprites */
    draw(g, camX, camY, W, Hh, bare) {
      g.globalAlpha = 1; g.clearRect(0, 0, W, Hh); const H = this.H, T = H.tile, dark = H.dark(); if (!this.on.length) return false;
      // dimmer, and hazy. Indoors: only a little dimmer
      let any = false; for (const w of this.on) { const K = w.K; if (w.amt < 0.01) continue; any = true; if (K.area) { const x = K.area.x - camX, y = K.area.y - camY; if (!(K.mist || K.dark)) continue; const G = g.createRadialGradient(x, y, 0, x, y, K.area.r); G.addColorStop(0, `rgba(${rgb(K.mistColor)},${(0.3 * K.mist * w.amt).toFixed(3)})`); G.addColorStop(0.7, `rgba(${rgb(K.mistColor)},${(0.22 * K.mist * w.amt).toFixed(3)})`); G.addColorStop(1, `rgba(${rgb(K.mistColor)},0)`); g.fillStyle = G; g.fillRect(0, 0, W, Hh); continue; }
        if (K.dark) { g.globalAlpha = K.dark * w.amt * (dark ? 0.3 : 1); g.fillStyle = K.tint; g.fillRect(0, 0, W, Hh); g.globalAlpha = 1; } if (K.mist) { const M = this._mist(w), k = K.mist * w.amt * (dark ? 0.35 : 1); for (const [sp, al, off] of K.thick * w.amt > 0.5 ? [[1, 0.42, 0]] : [[1, 0.42, 0], [0.55, 0.3, 131]]) {      /* (the veil does the rest) */ const sx = (((camX - this.travel(w) * sp + off) % 256) + 256) % 256, sy = (((camY + off * 2 - this.t * 3) % 256) + 256) % 256; g.globalAlpha = k * al; for (let y = -sy; y < Hh; y += 256) for (let x = -sx; x < W; x += 256) g.drawImage(M, x, y); } g.globalAlpha = K.mist * 0.12 * w.amt * (dark ? 0.35 : 1); g.fillStyle = K.mistColor; g.fillRect(0, 0, W, Hh); g.globalAlpha = 1; } }
      if (this.flash > 0.01) { g.globalAlpha = this.flash * (dark ? 0.16 : 0.42); g.fillStyle = '#dfe9ff'; g.fillRect(0, 0, W, Hh); g.globalAlpha = 1; }
      if (any || this.flash > 0.01) { const x0 = Math.floor(camX / T), y0 = Math.floor(camY / T); g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,.72)'; for (let ty = y0; ty <= y0 + Hh / T + 1; ty++) { let run = 0; for (let tx = x0; tx <= x0 + W / T + 2; tx++) { if (tx <= x0 + W / T + 1 && H.covered(tx * T + 8, ty * T + 8)) run++; else if (run) { g.fillRect((tx - run) * T - camX, ty * T - camY, run * T, T); run = 0; } } } g.globalCompositeOperation = 'source-over'; }
      this._veil(g, camX, camY, W, Hh, dark);
      for (const w of this.on) {
        const K = w.K, lean = this.lean(w), q8 = Math.round(lean * 5) * 1.6, nc = K.colors.length, slow = Math.abs(K.speed) < 120, sw = K.sway; let ga = 1; g.globalAlpha = 1; if (w.amt < 0.004) continue;
        for (let k = 0; k < w.n; k++) {
          const z = w.z[k], q = w.q[k]; let x = w.gx[k] - lean * (slow ? 0 : z), y = w.gy[k] - z; if (sw) { x += Math.sin(this.t * K.swayRate * (0.7 + q * 0.6) + q * 40) * sw; y += Math.sin(this.t * K.swayRate * 1.7 + q * 23) * sw * 0.18; } const sx = x - camX, sy = y - camY; if (sx < -20 || sx > W + 20 || sy < -4 || sy > Hh + 24) continue; const near = w.lay[k] === 9;
          if (H.covered(x, y) || !near && !slow && H.covered(x - lean * 6, y - 8)) continue; if (K.area && q > this.at(w, w.gx[k], w.gy[k])) continue; let lit = 6; if (dark && !K.glow) lit = Math.min(6, Math.round(H.light(x, y + Math.min(z, 30) * 0.4) * 7)); if (slow) { const e = Math.min(1, z / 14, (K.z - z) / 24); lit = Math.round(lit * e); } if (K.glow && lit > 1 && Math.sin(this.t * (3 + q * 5) + q * 60) < -0.55) lit -= 2; if (lit < 1 && dark) lit = 0; if (lit <= 0 && slow) continue;
          const lay = K.shape === 'leaf' ? ((this.t * (3 + q * 4) + q * 9) | 0) % 3 : w.lay[k], s = this._sprite(w, (q * 97 | 0) % nc, lay, K.shape === 'streak' ? q8 : 0, 6); const al = 0.1 + 0.15 * lit; if (al !== ga) g.globalAlpha = ga = al; if (s.at) g.drawImage(s.at, s.x, s.y, s.w, s.h, Math.round(sx) - s.ox, Math.round(sy) - s.oy, s.w, s.h); else g.drawImage(s.c, Math.round(sx) - s.ox, Math.round(sy) - s.oy);
        }
      }
      g.globalAlpha = 1; for (const d of this.dripL) { const l = dark ? Math.min(1, 0.12 + H.light(d.x, d.y) * 1.1) : 1; g.globalAlpha = 0.8 * l; g.fillStyle = d.w.K.splashColor || d.w.K.colors[d.w.K.colors.length - 1]; g.fillRect(d.x - camX, Math.floor(d.y - d.z) - camY, 1, d.v > 90 ? 3 : 2); } g.globalAlpha = 1;
      for (const s of this.spl) if (s.top) this._splash(g, s, camX, camY, dark ? Math.min(1, 0.1 + H.light(s.x, s.y)) : 1); if (!bare) this._glass(g, W, Hh, dark); return true;
    }
    /** what lands on the glass, on its own: goes with the screen, not with the ground */
    glass(g, W, Hh) { if (this.on.length) this._glass(g, W, Hh, this.H.dark()); }
    /** past a certain distance from whoever's looking you see nothing but weather: banks of it that drift with the wind, in steps, 2 px at a time. Only outdoors: a room you look into stays clear */
    _veil(g, camX, camY, W, Hh, dark) {
      const H = this.H; let w = null, th = 0; for (const q of this.on) if (!q.K.area && q.K.thick * q.amt > th) { th = q.K.thick * q.amt; w = q; } if (!w || th < 0.03) return; const K = w.K, [ex, ey, eye] = H.viewer ? H.viewer(K) : [camX + W / 2, camY + Hh / 2, 1], N = noise(), cw = (W >> 1) + 2, ch = (Hh >> 1) + 2;
      // (slow stuff: worked out afresh every other time, in between it only goes along with the ground)
      const V0 = this.vlAt; if (this.vl && V0 && this.vl.width === cw && this.vl.height === ch && V0[2] === w.k && V0[3] === dark && (this.vlN = (this.vlN || 0) + 1) % 2 && Math.abs((camX >> 1) - V0[0]) < 7 && Math.abs((camY >> 1) - V0[1]) < 7) { g.imageSmoothingEnabled = false; g.drawImage(this.vl, V0[0] * 2 - camX, V0[1] * 2 - camY, cw * 2, ch * 2); return; } this.vlAt = [camX >> 1, camY >> 1, w.k, dark];
      if (!this.vl || this.vl.width !== cw || this.vl.height !== ch) { this.vl = cv(cw, ch); this.vl.g = this.vl.getContext('2d'); this.vl.I = this.vl.g.createImageData(cw, ch); } const I = this.vl.I.data, a = Math.sqrt(w.amt), see = K.see * eye * lerp(2.4, 1, a) * (1 - 0.12 * this.gust * Math.min(1, K.gust)), max = Math.min(0.985, K.thick * a) * 10, r0 = see * 0.42, rr = 1 / (see * 0.95), [r, gg, b] = rgb(K.mistColor).map(v => v * (dark ? 0.24 : 1)), X0 = camX >> 1, Y0 = camY >> 1, tr = this.travel(w) / 2, t1 = tr | 0, t2 = tr * 1.7 | 0, up = this.t * 3 | 0, B = [0, 0.5, 0.75, 0.25], T2 = H.tile >> 1; let o = 0;
      const roof = this.vroof || (this.vroof = new Uint8Array(64)), dx = (X0 * 2 - ex), base = X0 % T2; for (let j = 0; j < ch; j++) {
        const Y = Y0 + j, ty = Math.floor(Y / T2); if (!j || Y % T2 === 0) for (let k = 0; k <= cw / T2 + 1; k++) roof[k] = H.covered((Math.floor(X0 / T2) + k) * H.tile + 8, ty * H.tile + 8) ? 1 : 0; const y2 = (Y * 2 - ey) * 1.15, yy = y2 * y2, n1 = ((Y * 2 + up) & 511) << 9, n2 = ((Y + 200 - up) & 511) << 9;
        for (let i = 0; i < cw; i++, o += 4) { const X = X0 + i, q = dx + i * 2, v = N[n1 + ((X - t1) & 511)] * 0.0024 + N[n2 + ((X * 2 - t2) & 511)] * 0.0015; let f = (Math.sqrt(q * q + yy) + (v - 0.5) * see * 0.85 - r0) * rr; f = f < 0 ? 0 : f > 1 ? 1 : f; f = f * f * (3 - 2 * f) * max; if (roof[(base + i) / T2 | 0]) f *= 0.16; f = Math.floor(f + B[(X & 1) | ((Y & 1) << 1)] * 0.7) * 25.5; const sh = 0.8 + Math.floor(v * 7 + B[(X & 1) | ((Y & 1) << 1)] * 0.8) * 0.055; I[o] = r * sh; I[o + 1] = gg * sh; I[o + 2] = b * sh; I[o + 3] = f; }
      }
      this.vl.g.putImageData(this.vl.I, 0, 0); g.imageSmoothingEnabled = false; g.drawImage(this.vl, -(camX & 1), -(camY & 1), cw * 2, ch * 2);
    }
    /** ice creeping in from the edges when you're frozen through */
    _frost(g, W, Hh, k) {
      const n = Math.round(clamp((k - 0.25) / 0.75, 0, 1) * 12); if (!n) return; const F = this.frost || (this.frost = []); let c = F[n]; if (!c) {
        c = F[n] = cv(W >> 1, Hh >> 1); const q = c.getContext('2d'), w = W >> 1, h = Hh >> 1, I = q.createImageData(w, h), N = noise(), lv = n / 12; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const e = Math.min(x, w - 1 - x) / w * 1.5, e2 = Math.min(y, h - 1 - y) / h, d = Math.min(e, e2) + Math.min(0.2, Math.max(e, e2)) * 0.25, v = N[(((y * 5) & 511) << 9) + ((x * 5) & 511)] / 255, v2 = N[(((y * 9 + x * 4) & 511) << 9) + ((x * 9 - y * 4) & 511)] / 255, r = lv * 0.26 * (0.5 + v * 0.6 + v2 * 0.22), o = (y * w + x) * 4; if (d > r) continue; const u = 1 - d / r; I.data[o] = 214 + 34 * v2; I.data[o + 1] = 230 + 20 * v2; I.data[o + 2] = 248; I.data[o + 3] = Math.ceil(u * 5) / 5 * 185; } q.putImageData(I, 0, 0); }
      g.imageSmoothingEnabled = false; g.drawImage(c, 0, 0, W, Hh);
    }
    travel(w) { w.trav = (w.trav || 0) + this.push(w) * Math.min(0.05, Math.max(0, this.t - (w.travT || this.t))) * 0.5; w.travT = this.t; return w.trav; }
    _mist(w) {
      if (w.mist && w.mistC === w.K.mistColor) return w.mist; const N = noise(), c = w.mist = cv(256, 256), g = c.getContext('2d'), I = g.createImageData(256, 256), [r, gg, b] = rgb(w.K.mistColor); w.mistC = w.K.mistColor;
      for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const v = (N[(((y * 2) & 511) << 9) + ((x * 2) & 511)] / 255), o = (y * 256 + x) * 4, a = Math.max(0, v - 0.35) / 0.65; I.data[o] = r; I.data[o + 1] = gg; I.data[o + 2] = b; I.data[o + 3] = Math.round(a * a * (3 - 2 * a) * 6) / 6 * 255; } g.putImageData(I, 0, 0); return c;
    }

    // ---------------------------------------------------------------- drops on the screen
    /** one drop on the glass, r px round: a lens, so it's dark at the top and light at the bottom, with a rim and a glint */
    _bead(r, c) {
      const B = this.beads || (this.beads = new Map()), id = r + c; let P = B.get(id); if (P) return P; const w = r * 2 + 1, h = r < 2 ? w : r * 2 + 1 + (r >> 1), q = rgb(c); P = cv(w, h); B.set(id, P); const g = P.getContext('2d'), put = (x, y, C, a) => { g.fillStyle = `rgba(${C},${a.toFixed(3)})`; g.fillRect(x, y, 1, 1); };
      if (!r) { put(0, 0, q, 0.45); return P; } const lit = q.map(v => Math.min(255, v * 1.12 + 24 | 0)), dk = q.map(v => v * 0.16 | 0);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = (x - r) / (r + 0.35), v = (y - (h - 1) / 2) / ((h - 1) / 2 + 0.35), d = Math.hypot(u, v); if (d > 1) continue; const rim = Math.hypot((Math.abs(x - r) + 1) / (r + 0.35), v) > 1 || Math.hypot(u, (Math.abs(y - (h - 1) / 2) + 1) / ((h - 1) / 2 + 0.35)) > 1; if (rim && r > 1) put(x, y, v > 0.35 ? lit : dk, v > 0.35 ? 0.5 : v > -0.2 ? 0.26 : 0.4); else put(x, y, v > 0.1 ? lit : dk, v > 0.62 ? 0.42 : v > 0.38 ? 0.28 : v > 0.1 ? 0.14 : v > -0.4 ? 0.1 : 0.2); }
      put(Math.max(0, r - (r >> 1) - (r > 2 ? 1 : 0)), Math.max(0, (h >> 1) - (r >> 1) - (r > 2 ? 1 : 0)), [255, 255, 255], 0.95); if (r > 2) { put(r - (r >> 1), (h >> 1) - (r >> 1) - 1, [255, 255, 255], 0.8); put(r + (r >> 1), (h >> 1) + (r >> 1) + 1, [255, 255, 255], 0.55); } return P;
    }
    /** standing out in it, drops land on the picture: small ones sit there and dry, big ones run down it by fits and starts and leave a wet track. Under a roof no new ones come */
    _glass(g, W, Hh, dark) {
      const dt = Math.min(0.05, Math.max(0, this.t - (this.glassT || this.t))); this.glassT = this.t; const L = this.drops || (this.drops = []); let k = 0, K = null; const [ex, ey] = this.H.exposure0 ? this.H.exposure0() : [0, 0], out = !this.H.covered(ex, ey);
      if (out) for (const w of this.on) if (w.K.glass) { const a = w.amt * w.K.glass * this.at(w, ex, ey); if (a > k) { k = a; K = w.K; } }
      if (this.glassK !== undefined && Math.random() >= this.glassK) K = null; if (K && L.length < 70) { this.dropN = (this.dropN || 0) + dt * 20 * Math.min(1.6, k); while (this.dropN >= 1) { this.dropN--; const u = R(), s = u < 0.4 ? 1 : u < 0.72 ? 2 : u < 0.9 ? 3 : u < 0.975 ? 4 : 5; let x = R() * W, y = R() * Hh; if (Math.hypot(x / W - 0.5, y / Hh - 0.5) < 0.2) { x = R() * W; y = R() * Hh; }           // (rather round the edges than over what you're aiming at)
        L.push({x, y, s, t: 0, life: 1.4 + R() * 2.2 + s * 0.6, wait: 0.25 + R() * 1.6, v: 0, c: K.dropColor || '#cfe4f2', tr: 0, q: R()}); } }
      let gk = null, ga = 0; if (out) for (const w of this.on) if (w.K.grime && w.amt * this.at(w, ex, ey) > ga) { ga = w.amt; gk = w.K; } if (this.glassK !== undefined && Math.random() >= this.glassK) gk = null; if (gk && L.length < 110) { this.grN = (this.grN || 0) + dt * (4 + gk.stainRate * 4) * ga; while (this.grN >= 1) { this.grN--; const x = R() * W, y = R() * Hh; if (Math.hypot(x / W - 0.5, y / Hh - 0.5) < 0.24) continue; L.push({x, y, s: 0, t: 0, life: 1 + R() * 3.5, wait: 99, v: 0, c: gk.grime[R() * gk.grime.length | 0], tr: 0, q: R(), f: 1 + (R() * 5 | 0)}); } }
      const sl = this.shove * 0.35;
      for (let i = L.length - 1; i >= 0; i--) {
        const d = L[i]; d.t += dt * (out ? 1 : 1.8); if (d.s > 2 && (d.wait -= dt) < 0) { if (d.v <= 0) d.v = 26 + R() * 70; d.y += d.v * dt; d.x += Math.sin(d.y * 0.13 + d.q * 9) * dt * 5; d.v -= dt * 46; if (d.v <= 0) d.wait = 0.15 + R() * 0.7; if ((d.tr += d.v * dt) > 4) { d.tr = 0; if (L.length < 130) L.push({x: d.x + (R() - 0.5) * 2, y: d.y - d.s - 2, s: R() < 0.3 ? 1 : 0, t: 0, life: 0.7 + R() * 0.8, c: d.c, wait: 9, v: 0, q: 0}); } }
        if (d.f) d.x += sl * dt;
        if (d.t > d.life || d.y > Hh + 8 || d.x < -9 || d.x > W + 9) { L.splice(i, 1); continue; } const P = d.f ? this._speck(d.f, d.c) : this._bead(d.s, d.c); g.globalAlpha = Math.min(1, d.t * 14, (d.life - d.t) * 2.2) * (dark ? 0.6 : 1); g.drawImage(P, Math.round(d.x) - (P.width >> 1), Math.round(d.y) - (P.height >> 1));
      }
      g.globalAlpha = 1; if (this.H.chill) this._frost(g, W, Hh, this.H.chill());
    }
    /** a grain, a flake or a spore stuck to the glass */
    _speck(f, c) { const B = this.beads || (this.beads = new Map()), id = 'f' + f + c; let P = B.get(id); if (P) return P; const S = [['#'], ['##', '-#'], ['.#.', '###', '.--'], ['##.', '###', '-##'], ['.##.', '####', '-###', '.--.']][f - 1], q = rgb(c); P = cv(S[0].length, S.length); B.set(id, P); const g = P.getContext('2d'); S.forEach((r, y) => [...r].forEach((k, x) => { if (k !== '.') { g.fillStyle = `rgba(${k === '#' ? q : q.map(v => v * 0.6 | 0)},.8)`; g.fillRect(x, y, 1, 1); } })); return P; }

    // ---------------------------------------------------------------- sound
    /** the recordings (wx/, cut out of the user's by sprites/wxpipe.py), fetched when the first weather starts. The rain is only these: nothing made up is mixed in, and they skip the pixel stage, indoors too */
    _tapes(ctx) {
      if (Weather.tapes || typeof fetch !== 'function') return; const T = Weather.tapes = {thunder: []}, get = k => fetch('wx/' + k + '.mp3').then(r => { if (!r.ok) throw new Error(k); return r.arrayBuffer(); }).then(b => new Promise((y, n) => { const p = ctx.decodeAudioData(b, y, n); if (p && p.catch) p.catch(n); }));
      // a loop without a seam: the last second and a half fades into the first
      const loop = b => { const sr = b.sampleRate, a = sr * 0.15 | 0, f = sr * 1.5 | 0, n = b.length - 2 * a - f, o = ctx.createBuffer(2, n, sr); for (let c = 0; c < 2; c++) { const I = b.getChannelData(Math.min(c, b.numberOfChannels - 1)), O = o.getChannelData(c); for (let i = 0; i < n; i++) { const k = i < f ? i / f : 1; O[i] = I[a + i] * Math.sqrt(k) + (i < f ? I[a + n + i] * Math.sqrt(1 - k) : 0); } } return o; };
      for (const k of ['rain', 'pour']) get(k).then(b => { T[k] = loop(b); }).catch(() => {}); for (let k = 1; k <= 4; k++) get('thunder' + k).then(b => { T.thunder[k] = b; }).catch(() => {});
    }
    _sound(dt) {
      const S = this.H.snd; if (!S || !S.ctx || !S.master || !S.ctx.createStereoPanner) return; const ctx = S.ctx, t = ctx.currentTime; let A = this.audio; if (A && A.master !== S.master) A = this.audio = null; const live = this.on.some(w => w.amt > 0.005) || this.bolts.length; if (!A && !live) return; if (!A) { this._tapes(ctx); A = this.audio = this._graph(ctx, S.master); } const T = Weather.tapes; if (T) for (const k of ['rain', 'pour']) if (T[k] && !A.L[k]) this._play(A, k, T[k]);
      if ((this.earT = (this.earT || 0) - dt) > 0) return; this.earT = 0.12; const E = this.H.exposure(), o = this.muffle = lerp(this.muffle, E.open, 0.6), want = {hail: 0, wind: 0, crackle: 0, rain: 0, pour: 0}; let tone = 0, near = 0;
      for (const w of this.on) { let a = w.amt; const K = w.K; if (K.area) { const [ex, ey] = E.at, d = Math.hypot(ex - K.area.x, ey - K.area.y); a *= clamp(1.25 - d / K.area.r * 0.55, 0, 1); } if (a < 0.004) continue; for (const k in want) want[k] += (K.sound[k] || 0) * Math.pow(a, k === 'rain' ? 1.1 : 0.8); tone += K.sound.tone * a; near += a; }
      // the user's own two recordings and nothing else: the rain, and only when it really comes down the downpour with it
      { const r = want.rain, p = clamp((r - 0.68) / 0.3, 0, 1); want.pour = r * p * 0.75; want.rain = r * (1.2 - 0.3 * p); } const wet = want.rain > 0.02;
      tone = near ? tone / near : 6000; const set = (p, v, k = 0.18) => p.setTargetAtTime(v, t, k); for (const k in want) if (A.L[k]) set(A.L[k].gain, Math.min(1.6, want[k]) * A.lev[k] * (k === 'wind' ? 0.55 + 0.45 * Math.max(0, 0.6 + this.gust) : 1), 0.3);
      // through the walls: dull and quiet. An opening nearby lets the clear sound in, from its side
      const top = wet ? 20000 : tone * 1.6; set(A.lp.frequency, Math.min(top, 420 * Math.pow(Math.max(2, top / 420), Math.pow(o, 0.8)))); set(A.out.gain, 0.16 + 0.84 * Math.pow(o, 1.25)); set(A.pan.pan, E.side * (1 - o) * 0.75); set(A.windF.frequency, 260 + 420 * Math.max(0, this.gust + 0.5) + 200 * Math.min(1.5, want.wind)); set(A.low.gain, 9 * (1 - o)); if (!live && !this.quiet) this.quiet = t; if (live) this.quiet = 0; if (this.quiet && t - this.quiet > 4) { for (const s of A.src) try { s.stop(); } catch (e) { /* already */ } A.all.disconnect(); this.audio = null; this.quiet = 0; }
    }
    _graph(ctx, master) {
      const G = v => { const g = ctx.createGain(); g.gain.value = v; return g; }, B = this._loops(ctx), A = {master, L: {}, src: [], lev: {hail: 0.42, wind: 0.5, crackle: 0.3, rain: 1.3, pour: 0.95}, all: G(0.8), out: G(1), lp: ctx.createBiquadFilter(), low: ctx.createBiquadFilter(), pan: ctx.createStereoPanner(), windF: ctx.createBiquadFilter()};
      A.lp.type = 'lowpass'; A.lp.frequency.value = 12000; A.lp.Q.value = 0.3; A.low.type = 'lowshelf'; A.low.frequency.value = 220; A.low.gain.value = 0; A.windF.type = 'bandpass'; A.windF.frequency.value = 400; A.windF.Q.value = 0.8; A.lp.connect(A.low); A.low.connect(A.out); A.out.connect(A.pan); A.pan.connect(A.all); A.all.connect(this.H.snd.clean || master);
      for (const k of ['hail', 'wind', 'crackle']) { const g = A.L[k] = G(0), s = ctx.createBufferSource(); s.buffer = B[k]; s.loop = true; s.playbackRate.value = 0.97 + R() * 0.06; s.connect(k === 'wind' ? A.windF : g); if (k === 'wind') A.windF.connect(g); g.connect(A.lp); s.start(0, R() * 2); A.src.push(s); } return A;
    }
    _play(A, k, b) { const ctx = this.H.snd.ctx, g = A.L[k] = ctx.createGain(), s = ctx.createBufferSource(); g.gain.value = 0; s.buffer = b; s.loop = true; s.connect(g); g.connect(A.lp); s.start(0, R() * b.duration); A.src.push(s); }
    /** the loops: every one a few seconds of single small sounds mixed together, their tails running on into the start, so there's no seam */
    _loops(ctx) {
      if (Weather.loops && Weather.loops.sr === ctx.sampleRate) return Weather.loops; const sr = ctx.sampleRate, out = {sr}; const make = (secs, f) => { const n = Math.round(sr * secs), b = ctx.createBuffer(2, n, sr), L = b.getChannelData(0), Q = b.getChannelData(1); f(L, Q, n); let m = 0, s = 0; for (let i = 0; i < n; i += 3) { s += L[i] * L[i]; m++; } const k = 0.13 / Math.sqrt(s / m + 1e-9); for (let i = 0; i < n; i++) { L[i] = Math.tanh(L[i] * k * 0.9); Q[i] = Math.tanh(Q[i] * k * 0.9); } return b; };
      const grain = (L, Q, n, at, len, amp, pan, f) => { const l = Math.sqrt(1 - pan), q = Math.sqrt(pan); let i = at | 0; for (let k = 0; k < len; k++) { const v = f(k / sr, k / len) * amp; L[i] += v * l; Q[i] += v * q; if (++i >= n) i = 0; } };
      out.hail = make(6, (L, Q, n) => { for (let q = 0; q < 1500; q++) { const f = 1700 + R() * 3600, a = Math.pow(R(), 2.6), f2 = 180 + R() * 260; grain(L, Q, n, R() * n, sr * 0.03 | 0, 0.05 + 0.8 * a, 0.05 + R() * 0.9, s => (R() - 0.5) * Math.exp(-s * 1900) * 1.6 + Math.sin(6.283 * f * s) * Math.exp(-s * 420) * 0.6 + Math.sin(6.283 * f2 * s) * Math.exp(-s * 130) * 0.5); } });
      out.wind = make(9, (L, Q, n) => { for (const D of [L, Q]) { let a = 0, b = 0; const t = sr >> 1; for (let i = -t; i < n; i++) { const w = R() * 2 - 1; a = a * 0.985 + w * 0.12; b = b * 0.9 + w * 0.1; if (i >= 0) D[i] = a + b * 0.4; } for (let i = 0; i < t; i++) { const k = i / t; D[i] = D[i] * Math.sqrt(k) + D[n - t + i] * Math.sqrt(1 - k); } } });
      out.crackle = make(8, (L, Q, n) => { for (let q = 0; q < 210; q++) { const f = 900 + R() * 3800, a = Math.pow(R(), 3); grain(L, Q, n, R() * n, sr * 0.02 | 0, 0.06 + a, 0.05 + R() * 0.9, s => ((R() - 0.5) * 1.5 + Math.sin(6.283 * f * s) * 0.4) * Math.exp(-s * (300 + 700 * (1 - a)))); } });
      Weather.loops = out; return out;
    }
    /** the recorded thunder. Close: it breaks at once, with the tearing crack a recording from far away hasn't got; further off the whole long roll, duller and softer. Never twice at the same speed */
    _roll(ctx, b, tape) {
      const t = ctx.currentTime, sr = ctx.sampleRate, out = ctx.createGain(), f = ctx.createBiquadFilter(), near = b.near; out.gain.value = 0.5 + 0.85 * near; f.type = 'lowpass'; f.frequency.value = 260 + 5200 * near * near; f.connect(out); out.connect(this.audio.lp);
      const go = (k, at, v, rate) => { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = tape[k]; s.playbackRate.value = rate * (0.93 + R() * 0.14); g.gain.value = v; s.connect(g); g.connect(f); s.start(t + at); return s; }; let last;
      if (near > 0.45) { go(R() < 0.5 ? 1 : 2, 0, 1, 0.95); last = go(R() < 0.6 ? 3 : 4, 1.1 + R(), 0.6, 0.85); } else last = go(R() < 0.55 ? 3 : 4, 0, 1, 0.9);
      if (near > 0.55) { const n = sr * 1.1 | 0, B = ctx.createBuffer(2, n, sr), k = (near - 0.55) / 0.45; for (let c = 0; c < 2; c++) { const D = B.getChannelData(c), P = []; for (let q = 0; q < 14; q++) P.push([q ? Math.pow(R(), 1.6) * 0.6 : 0.005, 40 + R() * 90, q ? 0.25 + R() * 0.6 : 1]); let l = 0; for (let i = 0; i < n; i++) { const u = i / sr; let e = 0; for (const [a, d, v] of P) if (u > a) e += v * Math.exp(-(u - a) * d); const w = R() * 2 - 1; l += (w - l) * (0.55 - 0.4 * Math.min(1, u * 1.4)); D[i] = Math.tanh(l * e * 1.6) * Math.min(1, (1.1 - u) * 6); } } const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = B; g.gain.value = 0.55 * k; s.connect(g); g.connect(out); s.start(t); }
      last.onended = () => { out.disconnect(); f.disconnect(); };
    }
    /** a crack if it's close, then the long roll */
    _thunder(b) {
      const S = this.H.snd; if (!S || !S.ctx || !this.audio) return; const tape = Weather.tapes && Weather.tapes.thunder; if (tape && tape[1] && tape[2] && tape[3] && tape[4]) return this._roll(S.ctx, b, tape); const ctx = S.ctx, sr = ctx.sampleRate, n = sr * 6, B = ctx.createBuffer(2, n, sr); for (let c = 0; c < 2; c++) { const D = B.getChannelData(c); let lo = 0, mid = 0; const P = []; for (let k = 0; k < 9; k++) P.push([k ? R() * 3.6 : 0.02, 0.3 + R() * 0.9, k ? 0.25 + R() * 0.75 : 1]); for (let i = 0; i < n; i++) { const t = i / sr, w = R() * 2 - 1; let e = 0; for (const [a, l, q] of P) if (t > a) e += q * Math.exp(-(t - a) / l * 2.4) * Math.min(1, (t - a) * 30); lo = lo * 0.994 + w * 0.05; mid = mid * 0.93 + w * 0.12; D[i] = Math.tanh((lo * 1.5 + mid * 0.35 * Math.exp(-t * 1.3)) * e * 1.4 + (t < 0.5 ? w * b.near * b.near * Math.exp(-t * 16) * (R() < 0.5 ? 1 : 0.2) : 0)) * Math.min(1, (6 - t) * 1.4); } }
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = B; f.type = 'lowpass'; f.frequency.value = 500 + 7000 * b.near * b.near; g.gain.value = 0.35 + 0.6 * b.near; s.connect(f); f.connect(g); g.connect(this.audio.lp); s.start();
    }
  }
  Weather.KINDS = KINDS; Weather.BASE = BASE; Weather.full = full; window.Weather = Weather;
})();
