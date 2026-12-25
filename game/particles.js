/*
 * particles.js — small pooled pixel-particle system for 2D canvas games.
 *
 * Quick use:
 *   const fx = new Particles({max: 3000});
 *   fx.emit('dust', x, y);                                  // a preset at a world position
 *   fx.emit('dust', x, y, {dir: Math.PI, colors: SAND});    // override any preset field per call
 *   fx.update(dt);                                          // dt in seconds
 *   fx.draw(ctx, camX, camY, 'low');                        // layers: 'decal', 'low', 'high'
 *
 * Add your own effects without touching this file:
 *   Particles.define('blood', {count: [4, 7], life: [.3, .6], speed: [30, 80], spread: .8,
 *                              vz: [10, 30], gravity: 120, size: [2, 1], colors: ['#c22', '#811']});
 *
 * Coordinates: world pixels, y grows downward, z is height above the ground (drawn at y - z).
 * Every particle is a crisp square snapped to the pixel grid, so it matches pixel-art sprites.
 *
 * Preset fields (all optional, ranges are [min, max]):
 *   count   [n, n]      how many particles one emit() spawns
 *   life    [s, s]      lifetime in seconds
 *   speed   [px/s,..]   ground-plane speed
 *   dir     radians     main direction (0 = right, PI/2 = down)
 *   spread  radians     total cone width around dir (2*PI = all directions)
 *   jitter  px          random spawn offset radius
 *   vz      [px/s,..]   initial upward speed
 *   gravity px/s²       pulls z down (negative values make particles rise, e.g. flames)
 *   drag    0..1        fraction of speed kept per second (0.05 = stops fast, 1 = no drag)
 *   size    [start,end] square size in pixels over the lifetime
 *   colors  [...]       colour ramp from birth to death (any CSS colour, stepped, no blending)
 *   bounce  0..1        when z hits the ground, vz *= -bounce (0 = stick)
 *   layer   'decal' | 'low' | 'high'   which draw() pass draws it
 *   blend   'source-over' | 'lighter'  'lighter' makes glowing fire and sparks
 *   shape   'square' | 'blob'  blob = a round pixel puff (for smoke), square otherwise
 *   streak  s           draw as a line stretched back along the motion over this many seconds (sparks); fades to the tail
 *   z       px          spawn height
 */
(function (global) {
  'use strict';

  const PRESETS = {
    // footstep while walking: one or two soft puffs
    dust: {count: [1, 2], life: [.25, .4], speed: [6, 18], spread: Math.PI * 2, jitter: 2, vz: [6, 14], gravity: 40,
           drag: .04, size: [2, 1], colors: ['#d8ccA4', '#bfb187', '#9a8e68'], layer: 'low'},
    // footstep while sprinting: bigger kick thrown backwards
    rundust: {count: [3, 5], life: [.3, .5], speed: [18, 46], spread: 1.4, jitter: 2, vz: [10, 26], gravity: 70,
              drag: .03, size: [3, 1], colors: ['#ddd1a8', '#c4b68c', '#a1946d', '#857a58'], layer: 'low'},
    // small dirt bits that hop and bounce
    debris: {count: [1, 3], life: [.35, .6], speed: [20, 50], spread: 1.6, vz: [30, 55], gravity: 260, bounce: .35,
             drag: .2, size: [1, 1], colors: ['#6b5a3c', '#55472f'], layer: 'low'},
    // continuous spray in front of the feet while braking
    skid: {count: [1, 2], life: [.25, .45], speed: [25, 70], spread: .9, jitter: 2, vz: [8, 26], gravity: 90,
           drag: .03, size: [3, 1], colors: ['#e2d7b0', '#c9bb90', '#a89a72'], layer: 'low'},
    // scuff marks left on the ground while braking
    skidmark: {count: [1, 1], life: [2.2, 2.8], speed: [0, 0], size: [2, 2],
               colors: ['rgba(60,45,25,.45)', 'rgba(60,45,25,.35)', 'rgba(60,45,25,.22)', 'rgba(60,45,25,.1)'], layer: 'decal'},
    // burst behind the feet when pushing off into a new direction or starting a sprint
    pushoff: {count: [7, 11], life: [.3, .55], speed: [30, 85], spread: 1.3, jitter: 3, vz: [8, 30], gravity: 80,
              drag: .02, size: [3, 1], colors: ['#e6dbb4', '#cbbd92', '#a99b73', '#877c5a'], layer: 'low'},
    // ring of dust when stopping from a sprint
    stop: {count: [6, 9], life: [.25, .45], speed: [16, 38], spread: Math.PI * 2, jitter: 3, vz: [4, 14], gravity: 50,
           drag: .03, size: [2, 1], colors: ['#d8cca4', '#b9ab82', '#968a64'], layer: 'low'},
    // stone chips when running into a wall
    bump: {count: [6, 10], life: [.3, .55], speed: [30, 70], spread: 1.6, vz: [20, 50], gravity: 200, bounce: .3,
           drag: .1, size: [2, 1], colors: ['#c9c2b4', '#9d968a', '#6f6a61'], layer: 'high'},
    // torch fire: rises and burns out
    flame: {count: [1, 1], life: [.3, .55], speed: [0, 6], spread: Math.PI * 2, jitter: 1.5, vz: [16, 28], gravity: -18,
            drag: .2, size: [3, 1], colors: ['#fff6c8', '#ffd84d', '#ff9a26', '#e0521d', '#7a2b16'], layer: 'high', blend: 'lighter'},
    // sparks that float up from fires
    // spores drifting off somebody who has them growing on them
    sporepuff: {count: [1, 3], life: [.8, 1.8], speed: [2, 9], spread: Math.PI * 2, jitter: 6, vz: [3, 12], gravity: -3, drag: .3, size: [1, 1], colors: ['#b79ad8', '#8f72b8', '#9db07a', '#d9c8f0']},
    ember: {count: [1, 1], life: [.7, 1.3], speed: [4, 14], spread: Math.PI * 2, vz: [22, 40], gravity: -6,
            drag: .3, size: [1, 1], colors: ['#ffe27a', '#ff9a26', '#b8401a'], layer: 'high', blend: 'lighter'},
    // faint grey smoke
    smoke: {count: [1, 1], life: [.8, 1.4], speed: [2, 8], spread: Math.PI * 2, jitter: 2, vz: [10, 18], gravity: -4,
            drag: .4, size: [2, 4], colors: ['rgba(70,70,70,.35)', 'rgba(80,80,80,.25)', 'rgba(90,90,90,.12)'], layer: 'high'}
  };

  // round puffs: how far in each row of an s-pixel disc starts
  const SPANS = [];
  const spans = s => SPANS[s] || (SPANS[s] = Array.from({length: s}, (_, r) => {
    const dy = r + 0.5 - s / 2, hw = Math.sqrt(Math.max(0, (s / 2) * (s / 2) - dy * dy));
    return Math.max(0, Math.min((s >> 1) - 1, Math.round(s / 2 - hw)));
  }));
  const rnd = (r) => Array.isArray(r) ? r[0] + Math.random() * (r[1] - r[0]) : (r || 0);
  const LAYERS = {decal: 0, low: 1, high: 2};

  class Particles {
    constructor(opts = {}) {
      const n = this.max = opts.max || 3000;
      this.x = new Float32Array(n); this.y = new Float32Array(n); this.z = new Float32Array(n);
      this.vx = new Float32Array(n); this.vy = new Float32Array(n); this.vz = new Float32Array(n);
      this.age = new Float32Array(n); this.life = new Float32Array(n);
      this.s0 = new Float32Array(n); this.s1 = new Float32Array(n);
      this.grav = new Float32Array(n); this.drag = new Float32Array(n); this.bounce = new Float32Array(n);
      this.layer = new Uint8Array(n); this.add = new Uint8Array(n); this.blob = new Uint8Array(n); this.streak = new Float32Array(n); this.wall = new Uint8Array(n);
      this.solid = this.covered = this.veiled = null;      // solid(x, y): walls, for presets with walls: 1. covered(x, y, z): a wall stands in front of it
      this.cols = new Array(n);
      this.much = 1;                    // how many of them the player wants: 1, less, or 0. What tells you something (fire, spores) always shows
      this.count = 0;                   // live particles are packed in [0, count)
    }

    /** Spawn a preset at (x, y). `o` overrides any preset field for this call only. Returns how many spawned. */
    emit(name, x, y, o) {
      const p = o ? Object.assign({}, PRESETS[name], o) : PRESETS[name];
      if (!p) return 0;
      let n = Math.round(rnd(p.count || [1, 1])); if (this.less && n > 2) n = Math.ceil(n * 0.55);          // (light graphics)
      if (this.much < 1 && name !== 'flame' && name !== 'sporepuff') { n = Math.floor(n * this.much + Math.random() * (this.much > 0 ? 1 : 0)); if (!n) return 0; }
      const spread = p.spread === undefined ? Math.PI * 2 : p.spread, dir = p.dir || 0;
      const layer = LAYERS[p.layer || 'low'], add = p.blend === 'lighter' ? 1 : 0, blob = p.shape === 'blob' ? 1 : 0;
      const size = p.size || [1, 1], cols = p.colors || ['#fff'];
      let spawned = 0;
      while (n-- > 0 && this.count < this.max) {
        const i = this.count++;
        const a = dir + (Math.random() - .5) * spread, sp = rnd(p.speed), j = (p.jitter || 0) * Math.sqrt(Math.random()), ja = Math.random() * 6.283;
        this.x[i] = x + Math.cos(ja) * j; this.y[i] = y + Math.sin(ja) * j * .6; this.z[i] = p.z || 0;
        this.vx[i] = Math.cos(a) * sp; this.vy[i] = Math.sin(a) * sp * .6; this.vz[i] = rnd(p.vz);
        this.age[i] = 0; this.life[i] = Math.max(.01, rnd(p.life || [.5, .5]));
        this.s0[i] = size[0]; this.s1[i] = size[1] === undefined ? size[0] : size[1];
        this.grav[i] = p.gravity || 0; this.drag[i] = p.drag === undefined ? 1 : p.drag; this.bounce[i] = p.bounce || 0;
        this.layer[i] = layer; this.add[i] = add; this.cols[i] = cols; this.blob[i] = blob; this.streak[i] = p.streak || 0; this.wall[i] = p.walls ? 1 : 0;
        spawned++;
      }
      return spawned;
    }

    update(dt) {
      for (let i = 0; i < this.count; i++) {
        this.age[i] += dt;
        if (this.age[i] >= this.life[i]) { this._kill(i); i--; continue; }
        const k = Math.pow(this.drag[i], dt);
        this.vx[i] *= k; this.vy[i] *= k;
        const nx = this.x[i] + this.vx[i] * dt, ny = this.y[i] + this.vy[i] * dt;
        if (this.wall[i] && this.solid) { if (this.solid(nx, this.y[i])) this.vx[i] *= -.35; else this.x[i] = nx; if (this.solid(this.x[i], ny)) this.vy[i] *= -.35; else this.y[i] = ny; }
        else { this.x[i] = nx; this.y[i] = ny; }
        if (this.grav[i] !== 0 || this.vz[i] !== 0) {
          this.vz[i] -= this.grav[i] * dt;
          this.z[i] += this.vz[i] * dt;
          if (this.z[i] < 0 && this.grav[i] > 0) {
            this.z[i] = 0;
            this.vz[i] = -this.vz[i] * this.bounce[i];
            this.vx[i] *= .6; this.vy[i] *= .6;
          }
        }
      }
    }

    /** Draw one layer. Call with the same integer camera you use for sprites. glow: true = only the glowing
     *  ('lighter') particles, false = only the rest, left out = all (so in the dark, fire can sit above the
     *  light while dust and chips stay under it) */
    draw(ctx, camX, camY, layerName = 'low', glow) {
      const L = LAYERS[layerName];
      let blend = 0;
      for (let i = 0; i < this.count; i++) {
        if (this.layer[i] !== L) continue;
        if (glow !== undefined && !!this.add[i] !== glow) continue;
        if (this.add[i] !== blend) { blend = this.add[i]; ctx.globalCompositeOperation = blend ? 'lighter' : 'source-over'; }
        if (!this.wall[i] && L === 2 && this.veiled && this.veiled(this.x[i], this.y[i])) continue;
        if (this.wall[i] && this.covered && this.covered(this.x[i], this.y[i], this.z[i])) continue;
        const t = this.age[i] / this.life[i];
        const s = Math.max(1, Math.round(this.s0[i] + (this.s1[i] - this.s0[i]) * t));
        const cols = this.cols[i];
        ctx.fillStyle = cols[Math.min(cols.length - 1, (t * cols.length) | 0)];
        const sx = Math.round(this.x[i] - camX) - (s >> 1), sy = Math.round(this.y[i] - this.z[i] - camY) - (s >> 1);
        if (this.streak[i] > 0) {
          const k = this.streak[i], ex = this.vx[i] * k, ey = (this.vy[i] - this.vz[i]) * k, n = Math.min(14, Math.round(Math.max(Math.abs(ex), Math.abs(ey))));
          const a0 = ctx.globalAlpha;
          for (let q = n; q >= 1; q--) { ctx.globalAlpha = a0 * (1 - q / (n + 1)) * 0.9; ctx.fillRect(Math.round(this.x[i] - camX - ex * q / n), Math.round(this.y[i] - this.z[i] - camY - ey * q / n), 1, 1); }
          ctx.globalAlpha = a0; ctx.fillRect(sx, sy, s, s);
          continue;
        }
        if (this.blob[i] && s >= 3) { const sp = spans(s); for (let r = 0; r < s; r++) ctx.fillRect(sx + sp[r], sy + r, s - 2 * sp[r], 1); }
        else ctx.fillRect(sx, sy, s, s);
      }
      if (blend) ctx.globalCompositeOperation = 'source-over';
    }

    clear() { this.count = 0; }

    _kill(i) {               // swap-remove keeps live particles packed
      const j = --this.count;
      if (i === j) return;
      this.x[i] = this.x[j]; this.y[i] = this.y[j]; this.z[i] = this.z[j];
      this.vx[i] = this.vx[j]; this.vy[i] = this.vy[j]; this.vz[i] = this.vz[j];
      this.age[i] = this.age[j]; this.life[i] = this.life[j]; this.s0[i] = this.s0[j]; this.s1[i] = this.s1[j];
      this.grav[i] = this.grav[j]; this.drag[i] = this.drag[j]; this.bounce[i] = this.bounce[j];
      this.layer[i] = this.layer[j]; this.add[i] = this.add[j]; this.cols[i] = this.cols[j]; this.blob[i] = this.blob[j]; this.streak[i] = this.streak[j]; this.wall[i] = this.wall[j];
    }

    static define(name, preset) { PRESETS[name] = preset; }
    static get PRESETS() { return PRESETS; }
  }

  global.Particles = Particles;
})(typeof window !== 'undefined' ? window : globalThis);
