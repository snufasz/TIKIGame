/*
 * audio.js — the game's sound. Short sounds from one bank (sounds.js says where each is in sounds.mp3), played
 * through a small model of how sound gets from where it happens to your ears:
 *
 *   distance   it arrives late (sound travels 343 m/s; 1 tile = 16 px = 1 m), quieter, duller (the air eats the
 *              highs), and loud far-off sounds (gunshots) get rough and boomy, with their echoes and a rolling tail
 *   walls      every wall in the straight line between you and the sound muffles it more (lower, quieter); a thick
 *              wall more than a thin one. If there's a way round (a doorway), the sound also comes round it: a
 *              little later and duller the longer the detour, and from the direction of the opening
 *   rooms      the space a sound is made in rings: a small room briefly, a big hall long; out in the open hardly at
 *              all, but loud sounds bounce off walls further away and come back as distinct echoes
 *   variety    each play is pitched a little up or down; numbered sets (hits, steps, gore) never repeat back to back
 *
 * Everything goes through a light 12-bit 'pixel' stage at the end (the sounds themselves were filtered the same
 * way when the bank was made) and a limiter, so nothing clips.
 *
 *   Snd.setMap({mw, mh, solid, tile})   the walls (solid: 1 per tile)
 *   Snd.setListener(x, y)               your ears, every frame
 *   Snd.play(key, {x, y, vol, rate, cls, attach})   attach (or no x/y): played at your ears, no travel
 *   Snd.unlock()                        on the first key or click (browsers only start sound after one)
 */
(function (global) {
  'use strict';
  const PX = 16, C_PX = 343 * PX;                       // px per metre, speed of sound in px/s

  // how each kind of sound behaves: ref = distance (m) it's at full level, max = past this it isn't played, bus,
  // vary = random pitch either way, loud = how loud the real thing is (0..1: echoes, far roughness, reverb)
  const CLASS = {
    gun:    {ref: 8, max: 400, bus: 'gun', vary: 0.035, loud: 1},
    boom:   {ref: 24, max: 700, bus: 'blast', vary: 0.05, loud: 1},
    impact: {ref: 6, max: 110, bus: 'impact', vary: 0.1, loud: 0.4},
    body:   {ref: 4, max: 60, bus: 'impact', vary: 0.08, loud: 0.25},
    gore:   {ref: 5, max: 50, bus: 'gore', vary: 0.08, loud: 0.2},
    drip:   {ref: 3, max: 30, bus: 'gore', vary: 0.15, loud: 0.05},
    step:   {ref: 1.5, max: 28, bus: 'step', vary: 0.1, loud: 0.08},
    zstep:  {ref: 2.4, max: 24, bus: 'step', vary: 0.03, loud: 0.08},      // zombies' feet
    groan:  {ref: 3.2, max: 40, bus: 'groan', vary: 0.02, loud: 0.12},
    foley:  {ref: 1.5, max: 25, bus: 'foley', vary: 0.03, loud: 0.1},
    tink:   {ref: 1, max: 15, bus: 'foley', vary: 0.15, loud: 0.05},
    // made-up sounds (sprites/sfxmake.py)
    ui:     {ref: 50, max: 1e6, bus: 'ui', vary: 0.04, loud: 0},
    item:   {ref: 2, max: 30, bus: 'item', vary: 0.07, loud: 0.1},
    mouth:  {ref: 1.5, max: 14, bus: 'item', vary: 0.07, loud: 0.04},
    act:    {ref: 3.5, max: 60, bus: 'act', vary: 0.07, loud: 0.3},
    vox:    {ref: 3, max: 45, bus: 'act', vary: 0.1, loud: 0.2},
    self:   {ref: 50, max: 1e6, bus: 'self', vary: 0, loud: 0}, over: {ref: 50, max: 1e6, bus: 'over', vary: 0, loud: 0, wet: 0},      // (over: it's over, dead or won: past every filter, however deaf or far gone you are)
    alarm:  {ref: 7, max: 260, bus: 'act', vary: 0, loud: 0.35},          // alarms: heard a long way off, never loud
    sup:    {ref: 5, max: 120, bus: 'gun', vary: 0.03, loud: 0.3},          // suppressed shots
    crack:  {ref: 2, max: 60, bus: 'gun', vary: 0.05, loud: 0.5},
    // voice chat (voice.js)
    amb:    {ref: 1.2, max: 13, bus: 'amb', vary: 0.02, loud: 0.02, wet: 0.3}, ambme: {ref: 50, max: 1e6, bus: 'amb', vary: 0, loud: 0, wet: 0},      // (ambience.js: things that tick, hum and buzz; the hum of the place itself)
    say:    {ref: 3, max: 34, bus: 'talk', vary: 0, loud: 0.03, wet: 0.15}, sayme: {ref: 50, max: 1e6, bus: 'talk', vary: 0, loud: 0, wet: 0},          // the letters of what people say (speech.js)
    voice:  {ref: 3, max: 75, bus: 'voice', vary: 0, loud: 0.2, wet: 0.2},
    radio:  {ref: 1.5, max: 30, bus: 'voice', vary: 0.03, loud: 0.08, wet: 0.2},
  };
  const GROUP_CLASS = {alarm: 'alarm', sup: 'sup', fire: 'gun', hitwall: 'impact', hitmetal: 'impact', hitbody: 'body', swing: 'act', melee: 'body', parry: 'act', door: 'body', boom: 'boom', hiss: 'act', groan: 'groan', gore: 'gore', drip: 'drip', step: 'step', reload: 'foley', equip: 'foley', foley: 'foley', ui: 'ui', item: 'item', mouth: 'mouth', act: 'act', vox: 'vox', self: 'self'};
  // levels of each bus (gunshots all sit at one level, well above everything else)
  const TUNE = 1.7;          // how loud music is against everything else
  const BUS = {over: 0.95, groan: 0.8, gun: 0.66, blast: 1.05, impact: 1, gore: 0.95, step: 0.4, foley: 0.68, synth: 0.6, ui: 0.9, item: 0.95, act: 1, self: 0.9, voice: 1, amb: 1, talk: 1};
  // the sounds you can set the level of, each some of the buses: [key, name, what to play to hear how loud that is, how]
  const KINDS = [['music', 'Music'], ['fight', 'Weapons and hits', 'g17fire', {vol: 0.5}], ['zombies', 'Zombies', 'zombieidle', {}], ['world', 'World and weather', 'concretestep', {}], ['amb', 'Surroundings'], ['talk', 'Speech'], ['voice', 'Voice chat'], ['ui', 'Menus', 'uipick', {}]];
  const KIND = {over: 'ui', gun: 'fight', synth: 'fight', foley: 'fight', blast: 'fight', impact: 'fight', gore: 'fight', act: 'fight', groan: 'zombies', step: 'world', item: 'world', self: 'world', voice: 'voice', ui: 'ui', amb: 'amb', talk: 'talk'};
  const GUN_WET = 1.7;                                  // (rooms and echo tails are fed past the bus: turned up to match the guns)
  // the reverbs: [ring time s, first reflections spread s, brightness]
  const ROOMS = [[0.42, 0.012, 0.6], [0.95, 0.03, 0.45], [1.8, 0.05, 0.35], [2.8, 0.09, 0.18]];
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // ------------------------------------------------------------------ the map's acoustics
  class Acoustics {
    constructor() { this.mw = 0; this.mh = 0; this.solid = null; this.T = 16; this.rooms = new Map(); this.field = null; this.fieldAt = -1; this.heap = null; }
    setMap(mw, mh, solid, T) {
      this.mw = mw; this.mh = mh; this.solid = solid; this.T = T || 16; this.rooms.clear();
      this.field = new Float32Array(mw * mh); this.fieldAt = -1; const n = Math.min(mw * mh * 8, 200000) + 16; this.heap = new Int32Array(n); this.hd = new Float32Array(n); this.field.fill(1e9); this.seen = []; 
    }
    at(tx, ty) { return tx < 0 || ty < 0 || tx >= this.mw || ty >= this.mh ? 1 : this.solid[ty * this.mw + tx]; }
    /** the walls a straight line goes through: how many separate walls, and how many wall tiles in all */
    walls(x0, y0, x1, y1) {
      const T = this.T, out = {walls: 0, thick: 0};
      if (!this.solid) return out;
      let tx = Math.floor(x0 / T), ty = Math.floor(y0 / T);
      const ex = Math.floor(x1 / T), ey = Math.floor(y1 / T), dx = x1 - x0, dy = y1 - y0, sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
      const tdx = dx ? Math.abs(T / dx) : Infinity, tdy = dy ? Math.abs(T / dy) : Infinity;
      let tmx = dx > 0 ? ((tx + 1) * T - x0) / dx : dx < 0 ? (tx * T - x0) / dx : Infinity;
      let tmy = dy > 0 ? ((ty + 1) * T - y0) / dy : dy < 0 ? (ty * T - y0) / dy : Infinity;
      let inside = false;
      for (let n = 0; n < 4096; n++) {
        if (Math.min(tmx, tmy) > 1) break;
        if (tmx < tmy) { tx += sx; tmx += tdx; } else { ty += sy; tmy += tdy; }
        if (tx === ex && ty === ey) break;                     // the tile the sound is in doesn't count
        if (this.at(tx, ty)) { out.thick++; if (!inside) { out.walls++; inside = true; } } else inside = false;
      }
      return out;
    }
    /** first wall along a ray within maxT: {t, x, y, nx, ny} */
    ray(x0, y0, dx, dy, maxT) {
      const T = this.T;
      let tx = Math.floor(x0 / T), ty = Math.floor(y0 / T);
      const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, tdx = dx ? Math.abs(T / dx) : Infinity, tdy = dy ? Math.abs(T / dy) : Infinity;
      let tmx = dx > 0 ? ((tx + 1) * T - x0) / dx : dx < 0 ? (tx * T - x0) / dx : Infinity;
      let tmy = dy > 0 ? ((ty + 1) * T - y0) / dy : dy < 0 ? (ty * T - y0) / dy : Infinity;
      for (let n = 0; n < 512; n++) {
        let t, nx = 0, ny = 0;
        if (tmx < tmy) { t = tmx; tx += sx; tmx += tdx; nx = -sx; } else { t = tmy; ty += sy; tmy += tdy; ny = -sy; }
        if (t > maxT) return null;
        if (this.at(tx, ty)) return {t, x: x0 + dx * t + nx * 2, y: y0 + dy * t + ny * 2, nx, ny};
      }
      return null;
    }
    /** the space around a point (cached per tile): free = mean distance to a wall (px, capped), closed = share of
     *  directions with a wall within 24 m, rays = the walls the directions meet (for echoes) */
    room(x, y) {
      const T = this.T, tx = Math.max(0, Math.min(this.mw - 1, Math.floor(x / T))), ty = Math.max(0, Math.min(this.mh - 1, Math.floor(y / T))), k = ty * this.mw + tx;
      let r = this.rooms.get(k);
      if (r) return r;
      const N = 24, CAP = 64 * T, NEAR = 24 * T, cx = (tx + 0.5) * T, cy = (ty + 0.5) * T;
      let sum = 0, near = 0; const rays = [];
      for (let i = 0; i < N; i++) {
        const a = (i + 0.37) / N * Math.PI * 2, h = this.ray(cx, cy, Math.cos(a), Math.sin(a), CAP);
        sum += h ? Math.min(h.t, NEAR) : NEAR;
        if (h) { rays.push(h); if (h.t < NEAR) near++; }
      }
      r = {free: sum / N, closed: near / N, rays};
      if (this.rooms.size > 20000) this.rooms.clear();
      this.rooms.set(k, r);
      return r;
    }
    /** shortest walking distance from the listener to every open tile (8 ways, no cutting corners), px */
    computeField(x, y) {
      if (!this.solid) return;
      const T = this.T, mw = this.mw, mh = this.mh;
      let tx = Math.max(0, Math.min(mw - 1, Math.floor(x / T))), ty = Math.max(0, Math.min(mh - 1, Math.floor(y / T)));
      const start = ty * mw + tx;
      if (start === this.fieldAt) return;
      this.fieldAt = start;
      const D = this.field, S = this.solid, H = this.heap, HD = this.hd;
      const seen = this.seen; for (const c of seen) D[c] = 1e9; seen.length = 0; seen.push(start); const room = H.length - 9;            // (only what the last one touched)
      let n = 0;
      const push = (i, d) => { let k = n++; H[k] = i; HD[k] = d; while (k > 0) { const p = (k - 1) >> 1; if (HD[p] <= HD[k]) break; const ti = H[p], td = HD[p]; H[p] = H[k]; HD[p] = HD[k]; H[k] = ti; HD[k] = td; k = p; } };
      const pop = () => { const top = H[0]; n--; H[0] = H[n]; HD[0] = HD[n]; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < n && HD[l] < HD[m]) m = l; if (r < n && HD[r] < HD[m]) m = r; if (m === k) break; const ti = H[m], td = HD[m]; H[m] = H[k]; HD[m] = HD[k]; H[k] = ti; HD[k] = td; k = m; } return top; };
      D[start] = 0; push(start, 0);
      const DG = T * Math.SQRT2, LIM = T * (mw * mh > 14000 ? 70 : 220);
      while (n > 0) {
        const d0 = HD[0], i = pop();
        if (d0 > D[i] || d0 > LIM) continue;
        const ix = i % mw, iy = (i / mw) | 0;
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
          if (!ox && !oy) continue;
          const jx = ix + ox, jy = iy + oy;
          if (jx < 0 || jy < 0 || jx >= mw || jy >= mh) continue;
          const j = jy * mw + jx;
          if (S[j]) continue;
          if (ox && oy && (S[iy * mw + jx] || S[jy * mw + ix])) continue;
          const nd = d0 + (ox && oy ? DG : T);
          if (nd < D[j] && n < room) { if (D[j] === 1e9) seen.push(j); D[j] = nd; push(j, nd); }
        }
      }
    }
    /** the way round from (x, y) to the listener: {d: path length px, vx, vy: where it seems to come from (the last
     *  point on the way that the listener can see)}, or null if there's no way round */
    around(x, y, lx, ly) {
      if (!this.field || this.fieldAt < 0) return null;
      const T = this.T, mw = this.mw, D = this.field;
      let tx = Math.floor(x / T), ty = Math.floor(y / T), i = ty * mw + tx;
      if (this.at(tx, ty)) {                                 // in a wall (a hit on its face): the open tile beside it
        let best = -1, bd = 1e9;
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) { const j = (ty + oy) * mw + tx + ox; if (!this.at(tx + ox, ty + oy) && D[j] < bd) { bd = D[j]; best = j; } }
        if (best < 0) return null; i = best; tx = i % mw; ty = (i / mw) | 0;
      }
      if (D[i] >= 1e8) return null;
      const d = D[i] + Math.hypot(x - (tx + 0.5) * T, y - (ty + 0.5) * T);
      let cx = tx, cy = ty;
      for (let s = 0; s < 400; s++) {                       // walk down the field until the listener is in sight
        const px = (cx + 0.5) * T, py = (cy + 0.5) * T;
        if (this.walls(px, py, lx, ly).walls === 0) return {d, vx: px, vy: py};
        let bx = cx, by = cy, bd = D[cy * mw + cx];
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) { const jx = cx + ox, jy = cy + oy; if (this.at(jx, jy)) continue; const v = D[jy * mw + jx]; if (v < bd) { bd = v; bx = jx; by = jy; } }
        if (bx === cx && by === cy) break;
        cx = bx; cy = by;
      }
      return {d, vx: lx, vy: ly};
    }
  }

  // ------------------------------------------------------------------ the sound
  class Sound {
    constructor() {
      this.ctx = null; this.buf = {}; this.sets = {}; this.ready = false; this.loading = false; this.muted = false; this.userMuted = false;
      this.listener = {x: 0, y: 0}; this.A = new Acoustics(); this.voices = []; this.lastPick = {}; this.recent = [];
      this.stats = {played: 0, culled: 0, voices: 0, stolen: 0, merged: 0, decoded: 0, failed: 0};
      this.packed = {}; this.idleOn = []; this.asked = {}; this.shapers = {}; this.volume = 1; this.levels = {}; this.mix = {}; for (const [k] of KINDS) { this.levels[k] = 100; this.mix[k] = 1; } this.KINDS = KINDS;
    }
    setMap(m) { this.A.setMap(m.mw, m.mh, m.solid, m.tile || 16); }
    setListener(x, y) { this.listener.x = x; this.listener.y = y; if (this.A.solid) this.A.computeField(x, y); }
    /** 0..100. Halfway sounds half as loud (ears don't hear in straight lines) */
    setVolume(v) { this.level = Math.max(0, Math.min(100, Math.round(v))); this.volume = Math.pow(this.level / 100, 1.7); if (this.out && !this.muted) for (const o of [this.out, this.tuneOut]) o.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03); }
    /** 0..100 for one kind of sound (KINDS), on top of the volume */
    /** how far the voices are turned up, in percent: over 100 they get denser too */
    vocal(v) { this.voiceVol = v; if (!this.dense) return; const t = this.ctx.currentTime, [c, i] = this.dense, up = Math.max(0, v - 100) / 400; c.ratio.setTargetAtTime(Math.max(1, Math.min(4, 2 + up * 4)), t, 0.05); i.gain.setTargetAtTime(0.24 * (1 + 3.4 * Math.pow(up, 0.6)), t, 0.05); }
    kind(k) { return this.levels[k]; }
    setKind(k, v) {
      if (!(k in this.levels)) return; this.levels[k] = Math.max(0, Math.min(100, Math.round(v))); this.mix[k] = Math.pow(this.levels[k] / 100, 1.7); if (!this.bus) return; const t = this.ctx.currentTime;
      for (const b in this.bus) if (KIND[b] === k) this.bus[b].gain.setTargetAtTime(BUS[b] * this.mix[k], t, 0.03); if (k === 'music') this.tune.gain.setTargetAtTime(TUNE * this.mix.music, t, 0.03); if (k === 'world') this.clean.gain.setTargetAtTime(this.mix[k], t, 0.03);
    }
    /** everything that isn't music, this much quieter while a song has to carry the scene */
    under(v) { if (this.master && this.underV !== v) { this.underV = v; this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.25); } }
    setMuted(on) { this.muted = !!on; if (this.out) for (const o of [this.out, this.tuneOut]) o.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03); }
    /** start the sound engine (call from a key press or click) and load the bank */
    unlock(useCtx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC && !useCtx) return;
      if (!this.ctx) {
        if (useCtx) this.ctx = useCtx;               // (tests render into an OfflineAudioContext)
        else try { this.ctx = new AC({latencyHint: 0.02}); } catch (e) { try { this.ctx = new AC(); } catch (e2) { return; } }
        this._graph();
        this._load();
      }
      if (this.ctx.state === 'suspended' && this.ctx.resume) this.ctx.resume().catch(() => {});
    }
    /** (tests) render into another context, keeping the decoded sounds */
    useContext(ctx) { this.ctx = ctx; this.voices = []; this._graph(); }
    _graph() {
      const ctx = this.ctx;
      this.master = ctx.createGain(); this.out = ctx.createGain(); this.out.gain.value = this.muted ? 0 : this.volume;
      const lim = ctx.createDynamicsCompressor();
      lim.threshold.value = -5; lim.knee.value = 4; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.15;   // a safety net, not a squash
      // the pixel stage: 12-bit steps on everything (echoes and rooms too), so it all sounds of a piece
      // (before your ears and the volume, at a quarter of the level so that nothing clips in it. What is recorded and should stay as it is, the rain,
      //  goes in after it: this.clean)
      const N = 262145, q = 2047 * 4, curve = new Float32Array(N); for (let i = 0; i < N; i++) { const x = i / (N - 1) * 2 - 1; curve[i] = Math.round(x * q) / q; }
      const pixels = (from, to) => { const a = ctx.createGain(), s = ctx.createWaveShaper(), b = ctx.createGain(); a.gain.value = 0.25; b.gain.value = 4; s.curve = curve; s.oversample = 'none'; from.connect(a); a.connect(s); s.connect(b); b.connect(to); };
      // your ears: everything but the ringing goes through these two, so a blast can close them for a while (deafen)
      this.ear = ctx.createBiquadFilter(); this.ear.type = 'lowpass'; this.ear.frequency.value = 20000; this.ear.Q.value = 0.4;
      this.earGain = ctx.createGain(); this.earGain.gain.value = 1; this.lim = lim;
      pixels(this.master, this.ear); this.clean = ctx.createGain(); this.clean.connect(this.ear); this.ear.connect(this.earGain); this.earGain.connect(this.out); this.dull = ctx.createBiquadFilter(); this.dull.type = 'lowpass'; this.dull.frequency.value = 20000; this.dull.Q.value = 0.5; this.dullGain = ctx.createGain(); this.dullGain.gain.value = 1; this.out.connect(this.dull); this.dull.connect(this.dullGain); this.dullGain.connect(lim); if (this.isNumb) this.numb(true); const end = ctx.createDynamicsCompressor(); end.threshold.value = -1.5; end.knee.value = 1; end.ratio.value = 20; end.attack.value = 0.001; end.release.value = 0.08; lim.connect(end); end.connect(ctx.destination);          /* (music has a way of its own to the end, so that a loud fight doesn't press it down) */ const ml = ctx.createDynamicsCompressor(); ml.threshold.value = -3; ml.knee.value = 3; ml.ratio.value = 10; ml.attack.value = 0.004; ml.release.value = 0.16; this.tuneOut = ctx.createGain(); this.tuneOut.gain.value = this.muted ? 0 : this.volume; this.tuneIn = ml; ml.connect(this.tuneOut); this.tuneOut.connect(end);
      this.bus = {};
      for (const k in BUS) { const g = ctx.createGain(); g.gain.value = BUS[k] * this.mix[KIND[k]]; g.connect(k === 'over' ? this.out : this.master); this.bus[k] = g; } this.clean.gain.value = this.mix.world; this.tune = ctx.createGain(); this.tune.gain.value = TUNE * this.mix.music; this.tune.connect(this.tuneIn);          // (music: straight to the volume)
      // voices: made denser, so that quiet words and people further off come through beside gunfire, the more the further they're turned up (voice.js, vocal(): up to five times), and rounded off at the top, so that somebody beside you is loud and doesn't crackle
      { const c = ctx.createDynamicsCompressor(), i = ctx.createGain(), l = ctx.createWaveShaper(), g = ctx.createGain(), f = new Float32Array(4097); for (let k = 0; k < 4097; k++) f[k] = Math.tanh((k / 2048 - 1) * 2.5); c.threshold.value = -26; c.knee.value = 10; c.ratio.value = 2; c.attack.value = 0.003; c.release.value = 0.09; l.curve = f; l.oversample = '2x'; g.gain.value = 2; this.bus.voice.disconnect(); this.bus.voice.connect(c); c.connect(i); i.connect(l); l.connect(g); g.connect(this.master); this.voiceOut = g; this.dense = [c, i]; this.vocal(this.voiceVol || 100); }
      // blasts skip your ears closing (that is what closes them) and are driven a little: full and rough, not just peaks
      { const d = ctx.createWaveShaper(), c = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 1.7; c[i] = Math.tanh(x) / Math.tanh(1.7); } d.curve = c; this.bus.blast.disconnect(); this.bus.blast.connect(d); pixels(d, this.out); }
      // rooms: made-up impulse responses (decaying noise, duller as it rings), small to huge
      this._rooms();
    }
    /** These ring all the time while zombies are about, and they were four fifths of what the whole sound costs (on a weak processor half of one of its two cores, ahead of everything else).
     *  So a tail stops where it can't be told from the 12-bit steps any more, the big rooms are the same on both ears, and with light graphics (easy) there are two of them, both short */
    _rooms() {
      const ctx = this.ctx, easy = this.easy || 0, old = this.verb || [], cut = easy ? 0.42 : 0.62, one = (k, f, ch) => { const [rt, er, bright] = ROOMS[k], c = ctx.createConvolver(); c.normalize = false; c.buffer = this._impulse(rt, er, bright, k, f, ch); c.connect(this.master); return c; };
      if (easy) { const a = one(1, cut, 1), b = easy > 1 ? a : one(2, cut, 1); this.verb = [a, a, b, b]; } else this.verb = ROOMS.map((_, k) => one(k, cut, k < 2 ? 2 : 1)); for (const c of new Set(old)) try { c.disconnect(); } catch (e) { /* gone already */ }
    }
    /** 0: as it should be, 1, 2: for weak processors */
    setEasy(n) { if (n === (this.easy || 0)) return; this.easy = n; if (this.ctx) this._rooms(); }
    _impulse(rt, er, bright, seed, cut = 1.15, chans = 2) {
      const ctx = this.ctx, sr = ctx.sampleRate, len = Math.ceil(sr * rt * cut), b = ctx.createBuffer(chans, len, sr), gone = Math.min(len, Math.ceil(sr * 0.03));
      let s = 1234 + seed * 777;
      const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff * 2 - 1; };
      for (let ch = 0; ch < chans; ch++) {
        const d = b.getChannelData(ch); let lp = 0;
        // a few distinct early reflections, then the diffuse tail
        for (let k = 0; k < 7; k++) { const t = er * (0.15 + 0.85 * Math.abs(rnd())), i = Math.floor(t * sr); if (i < len) d[i] += (0.5 + 0.3 * rnd()) * (1 - t / (er * 1.2)); }
        for (let i = 0; i < len; i++) {
          const t = i / sr, env = Math.exp(-6.9 * t / rt) * smooth(0, er * 0.6 + 0.002, t);
          const a = Math.min(0.95, bright + (1 - bright) * Math.exp(-t * 3 / rt) * 0.5);   // the highs die first
          lp += (rnd() - lp) * a;
          d[i] += lp * env * Math.min(1, (len - i) / gone);
        }
        // unit energy: the send level alone says how loud the room rings
        let e = 0; for (let i = 0; i < len; i++) e += d[i] * d[i];
        const k = 1 / Math.sqrt(e || 1); for (let i = 0; i < len; i++) d[i] *= k;
      }
      return b;
    }
    _shaper(k) {                                        // soft clipping for far, loud sounds (cached by drive)
      const key = Math.round(k * 4) / 4;
      if (this.shapers[key]) return this.shapers[key];
      const n = 1025, c = new Float32Array(n), t = Math.tanh(key);
      for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(key * x) / t; }
      return (this.shapers[key] = c);
    }
    _load() {
      const B = global.SOUNDBANK;
      if (!B || this.loading) return;
      this.loading = true;
      const url = B.file;
      fetch(url).then(r => { if (!r.ok) throw new Error('sound bank ' + r.status); return r.arrayBuffer(); }).then(all => {
        const keys = Object.keys(B.items);
        return Promise.all(keys.map(k => {
          const it = B.items[k], slice = all.slice(it.o, it.o + it.n); if (/^zombieidle\d/.test(k)) { this.packed[k] = slice; return null; }
          return new Promise(res => {
            const done = buf => { if (buf) this._add(k, it, buf); res(); };
            try {
              const p = this.ctx.decodeAudioData(slice, done, () => { this.stats.failed++; res(); });
              if (p && p.catch) p.catch(() => {});
            } catch (e) { this.stats.failed++; res(); }
          });
        }));
      }).then(() => { this.ready = true; this._idles(); }).catch(e => { this.loadError = String(e && e.message || e); });
    }
    /** the zombies' idle sounds are long and there are many: unpacked they'd take up more memory than all the others together. A handful is ready at any time, another one every
     *  now and then in place of the oldest; one that's asked for and isn't ready is unpacked then (need) */
    _idles() { const L = Object.keys(this.packed), next = () => { const k = L[Math.random() * L.length | 0]; if (k && !this.buf[k] && (this.idleOn.length < 12 || performance.now() - (this.idleAt || -1e9) < 60000)) this.need(k); setTimeout(next, this.idleOn.length < 12 ? 400 : this.easy ? 60000 : 25000); };          /* (unpacking one keeps a weak processor busy for half a second: only while they're heard at all, and seldom) */ if (L.length) next(); }
    need(k) {
      const raw = this.packed[k]; if (this.buf[k] || !raw || !this.ctx) return Promise.resolve(!!this.buf[k]); if (this.asked[k]) return this.asked[k];
      return this.asked[k] = new Promise(res => { const end = b => { delete this.asked[k]; if (b) { this._add(k, global.SOUNDBANK.items[k], b); this.idleOn.push(k); if (this.idleOn.length > 14) { const q = this.idleOn.shift(), m = /^(.*?)\d+$/.exec(q)[1]; delete this.buf[q]; this.sets[m] = this.sets[m].filter(v => v !== q); } } res(!!b); }; try { const p = this.ctx.decodeAudioData(raw.slice(0), end, () => end(null)); if (p && p.catch) p.catch(() => {}); } catch (e) { end(null); } });
    }
    _add(k, it, buf) {
      // where the sound starts (decoders may leave some silence in front): looked for when it's first played or when there's a moment, not for all of them at once
      const find = () => {
        const d = buf.getChannelData(0); let peak = 0; for (let i = 0; i < d.length; i += 3) { const a = d[i] < 0 ? -d[i] : d[i]; if (a > peak) peak = a; }
        let i0 = 0; while (i0 < d.length && Math.abs(d[i0]) < peak * 0.02) i0++; const v = Math.max(0, i0 / buf.sampleRate - 0.002); Object.defineProperty(buf, 'off', {value: v, writable: true, configurable: true}); return v;
      };
      Object.defineProperty(buf, 'off', {get: find, configurable: true}); (this.late = this.late || []).push(buf);
      if (!this.lateOn) { this.lateOn = true; const go = () => { const b = this.late.shift(); if (!b) { this.lateOn = false; return; } void b.off; setTimeout(go, 25); }; setTimeout(go, 200); }
      buf.cls = GROUP_CLASS[it.g] || 'foley'; buf.marks = it.m || null; buf.dur = it.d;
      this.buf[k] = buf; this.stats.decoded++;
      const m = /^(.*?)(\d+)$/.exec(k);                 // numbered sets: bullethitwall1..5 -> 'bullethitwall'
      if (m) (this.sets[m[1]] = this.sets[m[1]] || []).push(k);
    }
    /** a set name gives one of its sounds at random, never the same one twice running */
    pick(key) {
      const s = this.sets[key];
      if (!s) return key;
      if (s.length === 1) return s[0];
      let k;
      let n = 0; do k = s[Math.floor(Math.random() * s.length)]; while (k === this.lastPick[key] && ++n < 9);
      return (this.lastPick[key] = k);
    }
    has(key) { return !!(this.buf[key] || this.sets[key]); }
    duration(key) { const b = this.buf[key] || (this.sets[key] && this.buf[this.sets[key][0]]); return b ? b.duration - b.off : 0; }
    marks(key) { const b = this.buf[key]; return b ? b.marks : null; }

    /** how a sound at (x, y) reaches the listener: the branches it's heard along, and how much of each room's ring.
     *  Pure numbers (also used by the tests). */
    probe(x, y, cls) {
      const L = this.listener, C = CLASS[cls] || CLASS.foley, A = this.A;
      const d = Math.hypot(x - L.x, y - L.y), dm = d / PX;
      const distGain = m => m <= C.ref ? 1 : Math.pow(C.ref / m, 1.15);
      const air = m => 16000 / (1 + m / 7);              // the air takes the highs: 2 kHz left at 50 m
      const far = C.loud >= 0.5 ? smooth(18, 90, dm) : 0;
      const out = {d, dm, branches: [], verb: [0, 0, 0, 0], echoes: [], far};
      const panOf = (px, py) => { const dx = px - L.x, dd = Math.hypot(px - L.x, py - L.y); return Math.max(-0.85, Math.min(0.85, dx / Math.max(80, dd) * 0.85)); };
      const W = A.solid ? A.walls(x, y, L.x, L.y) : {walls: 0, thick: 0};
      const direct = {delay: d / C_PX, gain: distGain(dm), fc: air(dm), pan: panOf(x, y), walls: W.walls, kind: 'direct'};
      if (W.walls) {                                         // through the walls: muffled hard, per wall and by thickness
        direct.gain *= Math.pow(0.3, W.walls) * Math.pow(0.8, Math.max(0, W.thick - W.walls));
        direct.fc = Math.min(direct.fc, 1200 / Math.pow(1.9, W.walls - 1) / (1 + 0.15 * (W.thick - W.walls)));
        const R = A.around(x, y, L.x, L.y);
        if (R && R.d < d * 4 + 400) {                        // and round by the way that's open
          const det = Math.max(0, R.d - d) / PX;
          const g = distGain(R.d / PX) / (1 + det / 5);
          const fc = Math.min(air(R.d / PX), 14000 / (1 + det / 2.2));
          out.branches.push({delay: R.d / C_PX, gain: g, fc, pan: panOf(R.vx, R.vy), kind: 'around', detour: det, vx: R.vx, vy: R.vy});
        }
      }
      out.branches.unshift(direct);
      // drop a branch that's far quieter than the loudest
      const top = Math.max(...out.branches.map(b => b.gain));
      out.branches = out.branches.filter(b => b.gain > top * 0.12);
      // the rooms ring: the one the sound is made in (heard muffled like the sound), and for loud sounds the open air
      const R = A.solid ? A.room(x, y) : {free: 24 * A.T, closed: 0, rays: []};
      const fm = R.free / PX, size = fm < 4 ? 0 : fm < 9 ? (fm - 4) / 5 : fm < 16 ? 1 + (fm - 9) / 7 : 2;
      // only a space walled in nearly all round rings like a room; out in the open there's next to no ring, just the
      // odd echo off a wall
      const encl = smooth(0.55, 0.95, R.closed), i0 = Math.floor(size), f = size - i0, wet = 0.015 + 0.45 * encl * encl;
      out.verb[i0] += wet * (1 - f); if (i0 + 1 < 3) out.verb[i0 + 1] += wet * f; else out.verb[2] += wet * f;
      out.verb[3] += C.loud * (0.01 + 0.03 * (1 - encl) + 0.16 * far);         // the far-off roll
      out.room = R; out.size = size;
      // echoes: loud sounds bounce off walls further away and come back distinct (40 ms+ after the sound)
      if (C.loud >= 0.5 && A.solid) {
        const ech = [];
        for (const h of R.rays) {
          const p = Math.hypot(h.x - x, h.y - y) + Math.hypot(L.x - h.x, L.y - h.y);
          if ((p - d) / C_PX < 0.04) continue;
          if (A.walls(h.x, h.y, L.x, L.y).walls) continue;
          ech.push({delay: p / C_PX, gain: 0.22 * distGain(p / PX) * (0.7 + 0.3 * C.loud), fc: air(p / PX) * 0.5, pan: panOf(h.x, h.y), x: h.x, y: h.y});
        }
        ech.sort((a, b) => b.gain - a.gain);
        out.echoes = ech.slice(0, 3).filter(e => e.gain > 0.01);
      }
      return out;
    }

    /** play a sound. o: {x, y (world px; leave out to play it at your ears), vol, rate, cls, attach, merge (s: skip
     *  the same sound at the same spot this soon after), delay (s), offset / dur (s: play only part of it)} */
    play(key, o = {}) {
      if (!this.ctx || !this.ready || this.muted && !(this.taps && this.taps.length)) return null;
      if (key.startsWith('zombieidle')) this.idleAt = performance.now(); const name = this.pick(key), b = this.buf[name]; if (!b && this.packed[name] && !(o && o.late)) this.need(name).then(ok => { if (ok) this.play(name, Object.assign({}, o, {late: true})); });
      if (!b) return null;
      const ctx = this.ctx, cls = o.cls || b.cls, C = CLASS[cls] || CLASS.foley, L = this.listener;
      const attach = o.attach || o.x === undefined;
      const x = attach ? L.x : o.x, y = attach ? L.y : o.y;
      const now = ctx.currentTime;
      if (this.taps && this.taps.length) this._tap(b, cls, x, y, attach, o, name); if (this.muted) return null;          // (sound off here: a walkie still picks it up for the others)
      if (!attach && Math.hypot(x - L.x, y - L.y) / PX > C.max) { this.stats.culled++; return null; }
      // the same kind of sound at the same spot at the same moment (a shotgun's pellets on one wall): just one
      if (o.merge) {
        for (const r of this.recent) if (r.k === key && now - r.t < o.merge && Math.abs(r.x - x) + Math.abs(r.y - y) < 24) { this.stats.merged++; return null; }
        this.recent.push({k: key, t: now, x, y}); if (this.recent.length > 24) this.recent.shift();
      }
      const vol = o.vol === undefined ? 1 : o.vol;
      const rate = (o.rate || 1) * (1 + (Math.random() * 2 - 1) * (o.vary !== undefined ? o.vary : C.vary));
      let P;
      if (attach) {                                          // at your ears: your room rings with it (and a gunshot echoes)
        const E = this.probe(L.x + 0.01, L.y, cls), k = cls === 'over' ? 0 : C.loud >= 0.5 ? 1 : 0.25;
        P = {branches: [{delay: 0, gain: 1, fc: 20000, pan: o.pan || 0}], verb: E.verb.map(w => w * k), echoes: C.loud >= 0.5 ? E.echoes : [], far: 0};
      } else P = this.probe(x, y, cls);
      if (P.branches[0].gain * vol < 0.002 && !P.echoes.length) { this.stats.culled++; return null; }
      this._steal(key);
      const v = {key, t0: now, srcs: [], nodes: [], end: 0, keep: !!o.follow, live: o.follow ? {cls, vol, br: []} : null};
      const t0 = now + (o.delay || 0), part = {offset: o.offset || 0, dur: o.dur, loop: o.loop};
      const bus = this.bus[C.bus] || this.bus.foley;
      const room = this.mix[KIND[C.bus] || 'fight']; if (room < 1) P.verb = P.verb.map(w => w * room);          // (rooms ring past the bus)
      const shaper = P.far > 0.05 ? this._shaper(1 + P.far * 1.2) : null;
      let first = true;
      for (const br of P.branches) {
        this._voice(v, b, t0 + br.delay, rate, vol * br.gain, o.fc ? Math.min(o.fc, br.fc) : br.fc, br.pan, bus, shaper, first ? P.verb : null, Math.sqrt(br.gain / Math.max(1e-3, P.branches[0].gain)), part);
        first = false;
      }
      for (const e of P.echoes) this._voice(v, b, t0 + e.delay, rate * (1 - 0.01 * Math.random()), vol * e.gain, o.fc ? Math.min(o.fc, e.fc) : e.fc, e.pan, bus, shaper, null, 0, part);
      this.voices.push(v);
      this.stats.played++;
      return v;
    }
    _voice(v, b, when, rate, gain, fc, pan, bus, shaper, verb, verbScale, part) {
      const ctx = this.ctx, src = ctx.createBufferSource();
      src.buffer = b; src.playbackRate.value = rate; if (part && part.loop) { src.loop = true; src.loopStart = (b.off || 0) + 0.02; src.loopEnd = b.duration - 0.04; }
      let n = src; const nodes = [src];
      if (shaper) { const s = ctx.createWaveShaper(); s.curve = shaper; n.connect(s); n = s; nodes.push(s); }
      if (fc < 18000) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(120, fc); f.Q.value = 0.6; n.connect(f); n = f; nodes.push(f); }
      if (shaper) gain *= 0.75;                      // (the soft clipping makes it louder: take that back)
      const pre = n, g = ctx.createGain(); g.gain.value = gain; n.connect(g); n = g; nodes.push(g); let panner = null;
      if ((pan || v.live) && ctx.createStereoPanner) { const p = panner = ctx.createStereoPanner(); p.pan.value = pan; n.connect(p); n = p; nodes.push(p); }
      if (v.live) v.live.br.push({g, p: panner});
      n.connect(bus);
      if (verb) for (let k = 0; k < verb.length; k++) {
        if (verb[k] * verbScale < 0.004) continue;
        // the ring falls off slower than the sound itself: far sounds are mostly room, near ones mostly direct
        const s = ctx.createGain(); s.gain.value = verb[k] * Math.pow(gain, 0.65) * verbScale * (bus === this.bus.gun || bus === this.bus.blast ? GUN_WET : 1); pre.connect(s); s.connect(this.verb[k]); nodes.push(s);
      }
      src.onended = () => { for (const x of nodes) { try { x.disconnect(); } catch (e) {} } v.srcs = v.srcs.filter(s => s !== src); if (!v.srcs.length) this._drop(v); };
      const off = (b.off || 0) + (part ? part.offset : 0), len = Math.max(0.01, Math.min(b.duration - off, part && part.dur ? part.dur : 1e9));
      if (part && part.dur) {                        // a part of the sound: fade its end so it doesn't click
        const te = Math.max(ctx.currentTime, when) + len / rate;
        g.gain.setValueAtTime(gain, Math.max(ctx.currentTime, te - 0.04)); g.gain.linearRampToValueAtTime(0, te);
        src.start(Math.max(ctx.currentTime, when), off, len);
      } else src.start(Math.max(ctx.currentTime, when), off);
      v.srcs.push(src); v.nodes.push(g);
      v.end = part && part.loop ? 1e9 : Math.max(v.end, when + len / rate);
    }
    _drop(v) { const i = this.voices.indexOf(v); if (i >= 0) this.voices.splice(i, 1); }
    /** keep the number of sounds playing in check: at most 8 of one sound, 56 in all (the oldest go first, faded) */
    _steal(key) {
      let same = 0;
      for (const v of this.voices) if (v.key === key) same++;
      while (same >= 8 || this.voices.length >= 56) {
        let i = same >= 8 ? this.voices.findIndex(v => v.key === key) : this.voices.findIndex(v => !v.keep); if (i < 0 && same < 8) i = 0;
        if (i < 0) break;
        const v = this.voices[i]; if (v.key === key) same--;
        this.stop(v, 0.03); this.stats.stolen++;
      }
    }
    /** a blast too close: after the bang itself everything goes dull and far away and your ears ring. k 0..1 how bad, secs how
     *  long until you hear properly again (it comes back slowly, the highs last). A second one while deaf only makes it longer */
    deafen(k, secs) {
      k = Math.max(0, Math.min(1, k)); if (!this.ctx || !this.ear || k < 0.04) return;
      const t = this.ctx.currentTime, end = t + secs, left = Math.max(0, (this.deafEnd || 0) - t); if (left > secs && (this.deafK || 0) >= k) return;
      this.deafEnd = end; this.deafK = k; const F = this.ear.frequency, G = this.earGain.gain, f0 = 9000 * Math.pow(0.028, k), g0 = 1 - 0.78 * k, hit = t + 0.09;
      try {
        F.cancelScheduledValues(t); F.setValueAtTime(Math.min(20000, F.value), t); F.setValueAtTime(Math.min(20000, F.value), hit); F.exponentialRampToValueAtTime(f0, hit + 0.12);
        F.setValueAtTime(f0, hit + 0.12 + secs * 0.35); F.exponentialRampToValueAtTime(20000, end + 0.3);
        G.cancelScheduledValues(t); G.setValueAtTime(G.value, t); G.setValueAtTime(G.value, hit); G.linearRampToValueAtTime(g0, hit + 0.15); G.setValueAtTime(g0, hit + 0.15 + secs * 0.3); G.linearRampToValueAtTime(1, end);
      } catch (e) {}
      this._ring(k, secs, hit);
    }
    /** out cold, or dead: every single sound, blasts too, as if through water, until numb(false) */
    numb(on) {
      this.isNumb = on; if (!this.ctx || !this.dull) return; const t = this.ctx.currentTime, F = this.dull.frequency, G = this.dullGain.gain;
      try { F.cancelScheduledValues(t); G.cancelScheduledValues(t); F.setTargetAtTime(on ? 330 : 20000, t, on ? 0.22 : 0.7); G.setTargetAtTime(on ? 0.75 : 1, t, on ? 0.25 : 0.4); } catch (e) {}
    }
    /** a blast drowns out everything else for a moment. k 0..1 */
    duck(k) { if (!this.ctx || !this.master || !(k > 0.05)) return; const t = this.ctx.currentTime, G = this.master.gain; try { G.cancelScheduledValues(t); G.setValueAtTime(G.value, t); G.linearRampToValueAtTime(1 - 0.75 * k, t + 0.015); G.setValueAtTime(1 - 0.75 * k, t + 0.3 + 0.3 * k); G.linearRampToValueAtTime(this.underV || 1, t + 1.1 + 0.5 * k); } catch (e) {} }
    /** ears ringing: two thin tones beating against each other and a breath of hiss, swelling as the bang fades, then dying away */
    _ring(k, secs, t0) {
      const ctx = this.ctx; if (this.ringing) { try { this.ringing.gain.cancelScheduledValues(t0); this.ringing.gain.linearRampToValueAtTime(0, t0 + 0.1); } catch (e) {} }
      if (this.muted) return;
      const out = ctx.createGain(), top = Math.max(1e-4, (0.012 + 0.04 * k) * this.mix.world); out.gain.setValueAtTime(0.0001, t0); out.gain.linearRampToValueAtTime(top, t0 + 0.25); out.gain.setValueAtTime(top, t0 + 0.25 + secs * 0.2); out.gain.exponentialRampToValueAtTime(0.0002, t0 + secs * 1.15);
      const base = 3300 + Math.random() * 900, nodes = [out];
      for (const [f, a] of [[base, 1], [base * 1.0045, 0.7], [base * 1.51, 0.28]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f; o.frequency.linearRampToValueAtTime && o.frequency.linearRampToValueAtTime(f * 0.985, t0 + secs * 1.2); g.gain.value = a; o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + secs * 1.2); nodes.push(o, g); if (a === 1) o.onended = () => { for (const n of nodes) { try { n.disconnect(); } catch (e) {} } if (this.ringing === out) this.ringing = null; }; }
      out.connect(this.out); this.ringing = out;
    }
    /** ears back to normal at once (a new body, smelling salts) */
    hearAgain(over = 0.4) { if (!this.ctx || !this.ear) return; const t = this.ctx.currentTime; this.deafEnd = 0; try { this.ear.frequency.cancelScheduledValues(t); this.ear.frequency.setTargetAtTime(20000, t, over / 3); this.earGain.gain.cancelScheduledValues(t); this.earGain.gain.setTargetAtTime(1, t, over / 3); if (this.ringing) { this.ringing.gain.cancelScheduledValues(t); this.ringing.gain.setTargetAtTime(0, t, over / 3); } } catch (e) {} }
    /** a sound started with {follow: true} goes along with whoever makes it: call this now and then with where they are */
    move(v, x, y) {
      if (!v || !v.live || !this.ctx) return; const P = this.probe(x, y, v.live.cls), t = this.ctx.currentTime, B = v.live.br;
      for (let k = 0; k < B.length; k++) { const b = P.branches[k]; try { B[k].g.gain.setTargetAtTime(b ? v.live.vol * b.gain : 0, t, 0.12); if (b && B[k].p) B[k].p.pan.setTargetAtTime(b.pan, t, 0.12); } catch (e) {} }
    }
    /** walkie talkies that are sending: [{x, y, own: it's yours, node: where it goes, heard(loud)}]. Every sound near one goes into it too, by how
     *  far it is from there and what is in between, whether or not you could hear it from where you are */
    _tap(b, cls, x, y, attach, o, name) {
      const C = CLASS[cls] || CLASS.foley; if (cls === 'ui' || cls === 'self' || cls === 'over' || C.bus === 'voice') return;
      for (const T of this.taps) {
        const near = attach && T.own, tx = T.x, ty = T.y, d = near ? 0.4 : Math.hypot(x - tx, y - ty) / PX; if (attach && !T.own && Math.hypot(x - tx, y - ty) > 24 || d > Math.min(C.max, 45)) continue;
        const w = this.A.solid && d > 1 ? this.A.walls(x, y, tx, ty).walls : 0, g = (o.vol === undefined ? 1 : o.vol) * Math.pow(C.ref / Math.max(C.ref, d), 1.15) * Math.pow(0.3, Math.min(3, w)) * (0.35 + 0.65 * C.loud); if (g < 0.012) continue;
        const q = {name, g: Math.min(1.6, g), w, rate: o.rate || 1, delay: (o.delay || 0) + Math.min(0.2, d / 343), off: o.offset || 0, len: o.loop ? Math.min(4, o.dur || 4) : o.dur || 0, loud: g * C.loud}; if (T.send) T.send(q); if (!this.muted) this.onAir(T, q);
      }
    }
    /** a sound as a walkie picks it up (its strength there, the walls in between), into that walkie's channel. T: {node, heard(how loud), n}. The same call plays what another player's walkie picked up */
    onAir(T, q) {
      const b = this.buf[q.name], ctx = this.ctx; if (!b && this.packed[q.name]) this.need(q.name); if (!b || !ctx || (T.n || 0) > 14) return false; const n = b.duration - (b.off || 0) - q.off, len = Math.max(0.02, Math.min(q.len || 1e9, n)), s = ctx.createBufferSource(), G = ctx.createGain(); s.buffer = b; s.playbackRate.value = q.rate; G.gain.value = q.g; s.connect(G); let e = G; if (q.w) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1500 / q.w; G.connect(f); e = f; }
      e.connect(T.node); T.n = (T.n || 0) + 1; s.onended = () => { T.n--; try { s.disconnect(); G.disconnect(); e.disconnect(); } catch (x) { /* gone already */ } }; s.start(ctx.currentTime + q.delay, (b.off || 0) + q.off, len); if (T.heard) T.heard(q.loud); return true;
    }
    /** every sound in the bank by number, the same on every computer with this version */
    get names() { return this._names || (this._names = Object.keys(global.SOUNDBANK.items).sort()); }
    number(name) { if (!this._num) this._num = new Map(this.names.map((k, i) => [k, i])); const n = this._num.get(name); return n === undefined ? -1 : n; }
    /** a sound that never ends and isn't in the bank (a voice): node comes out where place() last put it, by the same rules
     *  as any other sound of its class. Straight through the walls, and round them by the way that's open, side by side */
    live(node, cls) {
      const ctx = this.ctx, C = CLASS[cls], bus = this.bus[C.bus], h = {cls, node, br: [], verb: [], nodes: [], fresh: true};
      for (let k = 0; k < 2; k++) {
        const d = ctx.createDelay(0.5), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null; f.type = 'lowpass'; f.Q.value = 0.6; f.frequency.value = 18000; g.gain.value = 0; node.connect(d); d.connect(f); f.connect(g); if (p) { g.connect(p); p.connect(bus); } else g.connect(bus);
        const v = this.verb.map(c => { const s = ctx.createGain(); s.gain.value = 0; f.connect(s); s.connect(c); return s; }); h.br.push({d, f, g, p, v}); h.nodes.push(d, f, g, ...(p ? [p] : []), ...v);
      }
      return h;
    }
    /** own: it's on you (your radio): straight into your ears. fc: muffled by something (a bag) */
    place(h, x, y, vol, own, fc) {
      if (!h || !this.ctx) return; const t = this.ctx.currentTime, C = CLASS[h.cls], L = this.listener, P = own ? null : Math.hypot(x - L.x, y - L.y) / PX > C.max ? {branches: [], verb: [0, 0, 0, 0]} : this.probe(x, y, h.cls), E = own ? this.probe(L.x + 0.01, L.y, h.cls) : P;
      const to = (p, v, s = 0.05) => { try { if (h.fresh) p.setValueAtTime(v, t); else p.setTargetAtTime(v, t, s); } catch (e) {} };
      h.br.forEach((q, k) => {
        const b = own ? (k ? null : {gain: 1, delay: 0, fc: 18000, pan: 0}) : P.branches.find(z => z.kind === (k ? 'around' : 'direct')), g = b ? b.gain * vol : 0; to(q.g.gain, g, 0.03); const top = P ? P.branches[0] : b, main = b && b === (own ? b : P.branches.reduce((m, z) => z.gain > m.gain ? z : m, top));
        if (b) { to(q.f.frequency, Math.max(120, Math.min(18000, b.fc, fc || 18000))); if (q.p) to(q.p.pan, b.pan); }          // (no delay for the way round the corner: a voice arriving twice is an echo)
        q.v.forEach((s, i) => to(s.gain, main && g > 0 ? E.verb[i] * (own ? 0.25 : 1) * (C.wet || 1) * Math.pow(Math.min(g, 1.6), 0.65) : 0));
      });
      h.at = P; h.fresh = false;
    }
    hush(h) { if (!h || h.gone) return; h.gone = true; const t = this.ctx.currentTime; for (const q of h.br) for (const g of [q.g, ...q.v]) { try { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.02); } catch (e) {} } setTimeout(() => { try { for (const q of h.br) h.node.disconnect(q.d); } catch (e) {} for (const n of h.nodes) try { n.disconnect(); } catch (e) {} }, 200); }
    /** a short sound worked out here instead of read from the bank. f(seconds, random -1..1) */
    make(key, cls, secs, f) { const ctx = this.ctx, n = Math.ceil(ctx.sampleRate * secs), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let l = 0, m = 0; const r = () => Math.random() * 2 - 1; for (let i = 0; i < n; i++) { l += (f(i / ctx.sampleRate, r) - l) * 0.3; m += (l - m) * 0.06; d[i] = l - m; } b.off = 0; b.cls = cls; b.marks = null; b.dur = secs; this.buf[key] = b; }
    playing(v) { return !!v && this.voices.includes(v); }
    /** stop a playing sound (with a short fade) */
    stop(v, fade = 0.04) {
      if (!v || !this.ctx) return;
      const t = this.ctx.currentTime;
      for (const g of v.nodes) { try { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + fade); } catch (e) {} }
      for (const s of v.srcs) { try { s.stop(t + fade + 0.01); } catch (e) {} }
      this._drop(v);
    }
    /** a made-up sound (no file for it): 'crack' = a supersonic bullet going past, 'whiz' = a slower one */
    synth(kind, o = {}) {
      if (!this.ctx || !this.ready) return;
      const ctx = this.ctx, t = ctx.currentTime, sr = ctx.sampleRate;
      const len = Math.floor(sr * (kind === 'crack' ? 0.05 : 0.22)), b = ctx.createBuffer(1, len, sr), d = b.getChannelData(0);
      if (kind === 'crack') {                                  // an N-wave: a sharp up, a ramp down, a sharp up
        const n = Math.floor(sr * 0.0012);
        for (let i = 0; i < len; i++) d[i] = i < n ? 1 - 2 * i / n : i < n + 4 ? 0.9 : (Math.random() * 2 - 1) * Math.exp(-(i - n) / (sr * 0.006)) * 0.5;
      } else {
        let lp = 0;
        for (let i = 0; i < len; i++) { const tt = i / len; lp += ((Math.random() * 2 - 1) - lp) * (0.15 + 0.5 * tt); d[i] = lp * Math.sin(Math.PI * tt) * 1.6; }
      }
      const src = ctx.createBufferSource(); src.buffer = b; src.playbackRate.value = 1 + (Math.random() - 0.5) * 0.2;
      const f = ctx.createBiquadFilter(); f.type = kind === 'crack' ? 'highpass' : 'bandpass'; f.frequency.value = kind === 'crack' ? 900 : 2400; f.Q.value = kind === 'crack' ? 0.5 : 1.3;
      const g = ctx.createGain(); g.gain.value = (o.vol === undefined ? 1 : o.vol) * (kind === 'crack' ? 0.6 : 0.5);
      const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      src.connect(f); f.connect(g);
      if (p) { p.pan.value = Math.max(-0.9, Math.min(0.9, o.pan || 0)); g.connect(p); p.connect(this.bus.synth); } else g.connect(this.bus.synth);
      src.onended = () => { for (const x of [src, f, g, p]) if (x) try { x.disconnect(); } catch (e) {} };
      src.start(t);
    }
  }

  global.Snd = new Sound();
  global.Snd.Acoustics = Acoustics;
  global.Snd.CLASS = CLASS;
})(typeof window !== 'undefined' ? window : globalThis);
