/*
 * gore.js — blood and gore effects that live in the world: droplets that arc and splat where they land, chunks,
 * mist, pools that spread under a body, and gibs (cut-off limbs and heads) that tumble, bounce off walls, bleed
 * while they move and leave a puddle when they stop. Painting onto the characters themselves (wounds, missing
 * parts) goes through stains.js; game.js decides who gets hurt and calls both.
 *
 *   const gore = new Gore({tile, isSolid, ground: (x, y, type, power) => ..., wall: (x, y, z, power) => ...});
 *   gore.spray(x, y, z, dir, power);       // arterial spurt: a fan of droplets along dir (radians on the ground)
 *   gore.mist(x, y, z, power);  gore.chunks(x, y, z, power);  gore.pool(x, y, size);  gore.drip(x, y, z);
 *   gore.freshAt(x, y)                     // 0..1: how wet the blood is underfoot (for bloody footprints)
 *   gore.setWorld(mw, mh, solid, tile)     // the map, for the blood on the ground (call on every map change)
 *   gore.drawBlood(ctx, camX, camY, w, h)  // the blood on the ground, drawn over the ground picture
 *
 * The blood on the ground is one shared liquid layer, not separate pools (the way games that do lots of blood keep
 * it in one surface): every pixel holds a depth. A body bleeds into it for a few seconds; where it's deeper than a
 * thin film it runs to lower neighbours (the ground has small bumps, so edges come out ragged), it can't go through
 * walls, and two pools that meet simply become one. Thin edges are darker, deep middles redder with a wet shine on
 * the side toward the light; it dries from the edges in, getting darker and matte and stopping flowing.
 *   gore.gib({x, y, z, vx, vy, vz, src, variant, part});        // src 0 = zombie parts sheet, 1 = the player's
 *   gore.update(dt);  gore.draw(ctx, camX, camY);                // droplets on the 2D ground layer; gibs are drawn
 *                                                                // by the game from gore.gibs (atlas cells)
 */
(function (global) {
  'use strict';
  const GRAV = 380, DROP_MAX = 900;
  const RED = ['#8e1420', '#a81a28', '#6e0c16', '#c02634'], DARK = ['#5a0810', '#74101a'];
  const FLESH = ['#c4545a', '#a83a44', '#d8787a', '#8e2a34'];


  // ---------------------------------------------------------------- the blood on the ground
  // stored in 32 x 32 px chunks made as blood reaches them: depth (D), wetness (Wt, 255 fresh .. 0 dry), the ground's
  // bumps (Tn) and walls; flowing chunks are stepped 30 times a second, the rest only dry
  const CS = 32, CN = CS * CS, FILM = 0.7, FLOW_K = 0.22, BUMP = 1, STEP = 1 / 30, SEEN = 0.12;
  // colours: thin smear, rim, body, deep, core, shine — fresh, and dried
  const WET = {thin: [88, 10, 18, 0.72], rim: [70, 8, 14, 0.92], body: [100, 12, 22, 0.95], deep: [112, 14, 25, 0.96], core: [124, 16, 29, 0.97], shine: [168, 52, 62, 0.98]};
  const DRY = {thin: [54, 8, 11, 0.6], rim: [42, 6, 9, 0.9], body: [60, 8, 12, 0.94], deep: [65, 9, 13, 0.95], core: [70, 10, 15, 0.96], shine: [70, 10, 15, 0.96]};
  // limits, so blood that keeps coming in one place (being eaten, a pile of kills) can't grow for ever: a stretch of
  // ground this full takes no more, this many chunks flow at a time, this many places bleed at once, this many
  // chunks are repainted a frame
  const FULL = [0.75, 1.5], FLOW_MAX = 18, POUR_MAX = 40, PAINT_MAX = 4;
  const hash2 = (x, y, s = 0) => { let h = (x * 73856093) ^ (y * 19349663) ^ s; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return ((h >>> 8) & 1023) / 1023; };
  const vnoise = (x, y, sc, seed) => {
    const fx = x / sc, fy = y / sc, x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0;
    const sx = ax * ax * (3 - 2 * ax), sy = ay * ay * (3 - 2 * ay);
    const a = hash2(x0, y0, seed), b = hash2(x0 + 1, y0, seed), c = hash2(x0, y0 + 1, seed), d = hash2(x0 + 1, y0 + 1, seed);
    return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
  };
  /** the ground's height under the blood: a gentle slope over tens of pixels (pools run downhill and come out long),
   *  bumps a few pixels across (ragged lobes and fingers), and grit */
  function bumps(x, y) { return 4.2 * vnoise(x, y, 40, 9) + 1.3 * vnoise(x, y, 9, 7) + 0.5 * vnoise(x, y, 3.5, 5) + 0.12 * hash2(x, y, 3); }
  class BloodField {
    constructor(o = {}) { this.T = o.tile || 16; this.onDrip = o.onDrip || null; this.emitters = []; this.count = 0; this.clear(); }
    setWorld(mw, mh, solid, T) { this.mw = mw; this.mh = mh; this.solid = solid; this.T = T; this.W = mw * T; this.H = mh * T; this.clear(); }
    clear() {
      this.cw = Math.ceil((this.W || 0) / CS); this.chh = Math.ceil((this.H || 0) / CS);
      this.chunks = new Map(); this.flowing = new Set(); this.emitters.length = 0; this.acc = 0; this.dryAcc = 0; this.count = 0;
    }
    _wallPx(x, y) { return x < 0 || y < 0 || x >= this.W || y >= this.H || !this.solid || this.solid[Math.floor(y / this.T) * this.mw + Math.floor(x / this.T)] === 1; }
    /** the chunk holding pixel (x, y) (made if asked) */
    _chunk(cx, cy, make) {
      if (cx < 0 || cy < 0 || cx >= this.cw || cy >= this.chh) return null;
      const id = cy * this.cw + cx;
      let c = this.chunks.get(id);
      if (!c && make) {
        c = {id, cx, cy, D: new Float32Array(CN), F: new Float32Array(CN), Wt: new Uint8Array(CN), Tn: new Float32Array(CN), wall: new Uint8Array(CN),
          dirty: true, calm: 0, sum: 0, canvas: null, img: null, redrawT: 0, wetLeft: true};
        for (let ly = 0; ly < CS; ly++) for (let lx = 0; lx < CS; lx++) {
          const x = cx * CS + lx, y = cy * CS + ly, k = ly * CS + lx;
          c.Tn[k] = bumps(x, y) * BUMP; c.wall[k] = this._wallPx(x, y) ? 1 : 0;
        }
        this.chunks.set(id, c); this.count = this.chunks.size;
      }
      return c || null;
    }
    _wake(c) { c.calm = 0; this.flowing.add(c); }
    /** put blood at a pixel (spread over a few pixels when there's a lot) */
    add(x, y, vol) {
      if (!this.solid || vol <= 0) return;
      const n = vol > 2 ? 5 : 1, part = vol / n;
      for (let k = 0; k < n; k++) {
        const px = Math.floor(x) + (k === 1 ? 1 : k === 2 ? -1 : 0), py = Math.floor(y) + (k === 3 ? 1 : k === 4 ? -1 : 0);
        if (this._wallPx(px, py)) continue;
        const c = this._chunk(Math.floor(px / CS), Math.floor(py / CS), true), i = (py - c.cy * CS) * CS + px - c.cx * CS;
        const room = Math.min(1, (FULL[1] - c.sum / CN) / (FULL[1] - FULL[0]));      // soaked already: it takes less and less
        if (room <= 0) continue;
        c.D[i] += part * room; c.sum += part * room; c.Wt[i] = 255; c.dirty = true; c.wetLeft = true; this._wake(c);
      }
    }
    /** take blood up from around (x, y) (boots walking through it): returns how much */
    take(x, y, r, amount) {
      let got = 0;
      for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) {
        const px = Math.floor(x) + ox, py = Math.floor(y) + oy, c = this._chunk(Math.floor(px / CS), Math.floor(py / CS), false);
        if (!c) continue;
        const i = (py - c.cy * CS) * CS + px - c.cx * CS;
        if (c.Wt[i] < 60 || c.D[i] < 0.3) continue;
        const t = Math.min(c.D[i] * 0.5, amount / ((2 * r + 1) ** 2));
        c.D[i] -= t; got += t; c.dirty = true; this._wake(c);
      }
      return got;
    }
    depthAt(x, y) { const px = Math.floor(x), py = Math.floor(y), c = this._chunk(Math.floor(px / CS), Math.floor(py / CS), false); return c ? c.D[(py - c.cy * CS) * CS + px - c.cx * CS] : 0; }
    freshAt(x, y) {
      let best = 0;
      for (const [ox, oy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const px = Math.floor(x) + ox, py = Math.floor(y) + oy, c = this._chunk(Math.floor(px / CS), Math.floor(py / CS), false);
        if (!c) continue;
        const i = (py - c.cy * CS) * CS + px - c.cx * CS;
        if (c.D[i] >= 0.5) best = Math.max(best, c.Wt[i] / 255);
      }
      return best;
    }
    /** blood running out at (x, y): rate per second for t seconds, starting after delay */
    emit(x, y, rate, t, delay = 0) {
      // bleeding out where something already is: that one runs on a little longer instead of a second one on top
      for (const E of this.emitters) if (Math.abs(E.x - x) + Math.abs(E.y - y) < 9) { E.t = Math.min(7, E.t + t * 0.5); E.rate = Math.max(E.rate, rate); return; }
      if (this.emitters.length >= POUR_MAX) this.emitters.shift();
      this.emitters.push({x, y, rate, t, delay, drip: 0.2 + Math.random() * 0.4});
    }
    update(dt) {
      if (!this.solid) return;
      this.acc = Math.min(this.acc + dt, STEP * 2);
      while (this.acc >= STEP) { this.acc -= STEP; this._step(); }
      this.dryAcc += dt;
      if (this.dryAcc >= 0.25) { this._dry(this.dryAcc); this.dryAcc = 0; }
    }
    _step() {
      for (let e = this.emitters.length - 1; e >= 0; e--) {
        const E = this.emitters[e];
        if (E.delay > 0) { E.delay -= STEP; continue; }
        this.add(E.x + (Math.random() - 0.5) * 2, E.y + (Math.random() - 0.5) * 1.4, E.rate * STEP);
        E.drip -= STEP; if (E.drip <= 0) { E.drip = 0.5 + Math.random() * 0.9; if (this.onDrip) this.onDrip(E.x, E.y); }
        if ((E.t -= STEP) <= 0) this.emitters.splice(e, 1);
      }
      let list = [...this.flowing];
      const touched = new Set();
      if (list.length > FLOW_MAX) { const k = this.turn = ((this.turn || 0) + FLOW_MAX) % list.length; list = list.slice(k, k + FLOW_MAX).concat(list.slice(0, Math.max(0, k + FLOW_MAX - list.length))); }   // take turns
      // each pixel deeper than the film sends some of what's above the film to neighbours whose surface is lower
      for (const c of list) {
        const D = c.D, Tn = c.Tn, W = c.Wt;
        for (let ly = 0; ly < CS; ly++) for (let lx = 0; lx < CS; lx++) {
          const k = ly * CS + lx, d = D[k];
          if (d <= FILM || W[k] < 150) continue;
          const h = d + Tn[k];
          let sum = 0, n = 0;
          const nb = this._nb || (this._nb = [[null, 0, 0], [null, 0, 0], [null, 0, 0], [null, 0, 0]]);
          for (let q = 0; q < 4; q++) {
            const ox = q === 0 ? 1 : q === 1 ? -1 : 0, oy = q === 2 ? 1 : q === 3 ? -1 : 0;
            let nc = c, nx = lx + ox, ny = ly + oy;
            if (nx < 0 || ny < 0 || nx >= CS || ny >= CS) {
              nc = this._chunk(c.cx + (nx < 0 ? -1 : nx >= CS ? 1 : 0), c.cy + (ny < 0 ? -1 : ny >= CS ? 1 : 0), true);
              if (!nc) continue;
              nx = (nx + CS) % CS; ny = (ny + CS) % CS;
            }
            const j = ny * CS + nx;
            if (nc.wall[j]) continue;
            const diff = h - (nc.D[j] + nc.Tn[j]);
            if (diff <= 0) continue;
            nb[n][0] = nc; nb[n][1] = j; nb[n][2] = diff; n++; sum += diff;
          }
          if (!n) continue;
          const visc = (W[k] - 150) / 105, out = Math.min(d - FILM, sum * FLOW_K * visc);
          if (out <= 1e-4) continue;
          c.F[k] -= out; touched.add(c);
          for (let q = 0; q < n; q++) { const [nc, j, diff] = nb[q]; nc.F[j] += out * diff / sum; touched.add(nc); }
        }
      }
      for (const c of touched) {
        let moved = 0, sum = 0;
        for (let k = 0; k < CN; k++) {
          const f = c.F[k]; if (!f) { sum += c.D[k]; continue; }
          sum += c.D[k] += f; c.F[k] = 0; moved += Math.abs(f);
          if (f > 0.02) { c.Wt[k] = Math.max(c.Wt[k], 240); c.wetLeft = true; }
        }
        c.sum = sum;
        if (moved > 0.002) { c.dirty = true; c.calm = 0; this.flowing.add(c); }
      }
      for (const c of list) {
        if (touched.has(c)) continue;
        if ((c.calm += STEP) > 0.6) this.flowing.delete(c);
      }
      for (const E of this.emitters) { const c = this._chunk(Math.floor(E.x / CS), Math.floor(E.y / CS), false); if (c) this._wake(c); }
    }
    /** blood dries from the thin edges in: darker, then it stops running */
    _dry(dt) {
      for (const c of this.chunks.values()) {
        if (!c.wetLeft) continue;
        let left = false;
        for (let k = 0; k < CN; k++) {
          const w = c.Wt[k]; if (!w) continue;
          const d = c.D[k];
          if (d < 0.05) { c.Wt[k] = 0; continue; }
          const nw = Math.max(0, w - dt * 255 / (20 + 12 * Math.min(d, 3)));
          c.Wt[k] = nw; if (nw > 0) left = true;
        }
        c.wetLeft = left;
        if ((c.redrawT -= dt) <= 0) { c.redrawT = 0.5; c.dirty = true; }
      }
    }
    /** the colour of one pixel of blood */
    _pix(c, k, x, y, o) {
      const d = c.D[k];
      if (d < SEEN) { o[3] = 0; return; }
      const w = Math.round(c.Wt[k] / 255 * 4) / 4;          // drying shows in a few steps, like pixel art shading
      const lx0 = k % CS, ly0 = (k / CS) | 0, inside = lx0 >= 3 && ly0 >= 3 && lx0 < CS - 1 && ly0 < CS - 1;
      const at = inside ? (ox, oy) => c.D[k + oy * CS + ox] : (ox, oy) => { let nx = (k % CS) + ox, ny = ((k / CS) | 0) + oy, nc = c; if (nx < 0 || ny < 0 || nx >= CS || ny >= CS) { nc = this._chunk(c.cx + (nx < 0 ? -1 : nx >= CS ? 1 : 0), c.cy + (ny < 0 ? -1 : ny >= CS ? 1 : 0), false); if (!nc) return 0; nx = (nx + CS) % CS; ny = (ny + CS) % CS; } return nc.D[ny * CS + nx]; };
      const edge = at(1, 0) < SEEN || at(-1, 0) < SEEN || at(0, 1) < SEEN || at(0, -1) < SEEN;
      let kind = d < 0.5 ? 'thin' : edge ? 'rim' : d < 1.1 ? 'body' : d < 1.8 ? 'deep' : 'core';
      // the wet shine: a few pixels just inside the edge on the side toward the light, only while it's fresh
      if (w >= 0.9 && d >= 0.9 && !edge && (at(-2, -2) < SEEN || at(-3, -1) < SEEN || at(-1, -3) < SEEN) && hash2(x, y, 11) < 0.75) kind = 'shine';
      const A = WET[kind], B = DRY[kind], n = (hash2(x, y, 5) - 0.5) * 10;
      o[0] = Math.max(0, B[0] + (A[0] - B[0]) * w + n); o[1] = Math.max(0, B[1] + (A[1] - B[1]) * w + n * 0.2); o[2] = Math.max(0, B[2] + (A[2] - B[2]) * w + n * 0.3);
      o[3] = (B[3] + (A[3] - B[3]) * w) * 255;
    }
    _redraw(c) {
      if (typeof document === 'undefined') { c.dirty = false; return; }
      if (!c.canvas) { c.canvas = document.createElement('canvas'); c.canvas.width = c.canvas.height = CS; }
      const g = c.canvas.getContext('2d'); if (!g) { c.dirty = false; return; }
      if (!c.img) c.img = g.createImageData(CS, CS);
      const px = c.img.data, o = [0, 0, 0, 0];
      for (let k = 0; k < CN; k++) {
        this._pix(c, k, c.cx * CS + (k % CS), c.cy * CS + ((k / CS) | 0), o);
        px[k * 4] = o[0]; px[k * 4 + 1] = o[1]; px[k * 4 + 2] = o[2]; px[k * 4 + 3] = o[3];
      }
      g.putImageData(c.img, 0, 0); c.dirty = false;
    }
    /** the blood in view, over the ground */
    draw(g, camX, camY, w, h) {
      const x0 = Math.floor(camX / CS) - 1, y0 = Math.floor(camY / CS) - 1, x1 = Math.floor((camX + w) / CS) + 1, y1 = Math.floor((camY + h) / CS) + 1;
      let paint = PAINT_MAX;
      const nx = x1 - x0 + 1, n = nx * (y1 - y0 + 1), s0 = this.paintAt = ((this.paintAt || 0) + 1) % n;      // (starts somewhere else each frame, so all get a turn)
      for (let q = 0; q < n; q++) {
        const at = (s0 + q * 1) % n, cx = x0 + at % nx, cy = y0 + (at / nx | 0);
        const c = this._chunk(cx, cy, false); if (!c) continue;
        if (c.dirty && (paint > 0 || !c.canvas)) { this._redraw(c); paint--; if (paint === 0) this.paintAt = at; }
        if (c.canvas) g.drawImage(c.canvas, Math.round(cx * CS - camX), Math.round(cy * CS - camY));
      }
    }
  }

  class Gore {
    constructor(o = {}) {
      this.much = 1;                    // flying drops: 1, less, 0 (what runs out on the ground stays)
      this.tile = o.tile || 16;
      this.isSolid = o.isSolid || (() => false);
      this.ground = o.ground || null;          // (x, y, type, power): paint a splat on the ground
      this.paint = o.paint || null;            // (x, y, r, g, b, a): one pixel into the ground (pools)
      this.wall = o.wall || null;              // (x, y, z, power): paint a splat on the wall at (x, y)
      this.angles = o.angles || 16;
      this.maxGibs = o.maxGibs || 160;
      this.drops = []; this.gibs = [];
      this.field = new BloodField({tile: this.tile, onDrip: o.onDrip});
      this.stats = {drops: 0, gibs: 0, pools: 0};
    }
    clear() { this.drops.length = 0; this.gibs.length = 0; this.field.clear(); }
    _solid(x, y) { return this.isSolid(Math.floor(x / this.tile), Math.floor(y / this.tile)); }

    // ---------------------------------------------------------------- droplets
    /** one droplet (or chunk when flesh): ground position, height, velocity, size in px */
    drop(x, y, z, vx, vy, vz, size = 1, flesh = false) {
      if (this.drops.length >= DROP_MAX) this.drops.shift();
      const cols = flesh ? FLESH : size > 1 ? DARK : RED;
      this.drops.push({x, y, z, vx, vy, vz, s: size, c: cols[(Math.random() * cols.length) | 0], f: flesh, life: 3});
    }
    /** an arterial spurt along dir (radians on the ground) */
    spray(x, y, z, dir, power = 1, spread = 0.45) {
      const n = Math.round((6 + 10 * power) * this.much);
      for (let k = 0; k < n; k++) {
        const a = dir + (Math.random() - 0.5) * spread, sp = (30 + Math.random() * 70) * power;
        this.drop(x, y, z, Math.cos(a) * sp, Math.sin(a) * sp * 0.8, 30 + Math.random() * 60 * power, Math.random() < 0.25 ? 2 : 1);
      }
    }
    /** a fine cloud in every direction (a hit, a blast) */
    mist(x, y, z, power = 1) {
      const n = Math.round((8 + 14 * power) * this.much);
      for (let k = 0; k < n; k++) {
        const a = Math.random() * Math.PI * 2, sp = (15 + Math.random() * 60) * power;
        this.drop(x, y, z + (Math.random() - 0.5) * 6, Math.cos(a) * sp, Math.sin(a) * sp * 0.8, 10 + Math.random() * 70 * power, 1);
      }
    }
    /** bits of flesh that bounce and stain where they stop */
    chunks(x, y, z, power = 1, n = 0) {
      n = Math.round((n || 4 + 8 * power) * this.much);
      for (let k = 0; k < n; k++) {
        const a = Math.random() * Math.PI * 2, sp = (30 + Math.random() * 90) * power;
        this.drop(x, y, z, Math.cos(a) * sp, Math.sin(a) * sp * 0.8, 50 + Math.random() * 90 * power, 2, true);
      }
    }
    /** a single drip falling from a wound */
    drip(x, y, z) { this.drop(x + (Math.random() - 0.5) * 3, y + (Math.random() - 0.5) * 2, z, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 4, 0, 1); }
    /** a body bleeding out at (x, y): blood runs out into the ground layer over a few seconds (size 1 = a body) */
    pool(x, y, size = 1, delay = 0) {
      const T = 3 + 3.5 * size, vol = 420 * size * (0.85 + Math.random() * 0.3);
      this.field.emit(x, y, vol / T, T, delay);
    }
    /** how wet the blood is at (x, y): 1 fresh, fading as it dries, 0 where there's none */
    freshAt(x, y) { return this.field.freshAt(x, y); }
    setWorld(mw, mh, solid, tile) { this.field.setWorld(mw, mh, solid, tile || this.tile); }
    drawBlood(g, camX, camY, w, h) { this.field.draw(g, camX, camY, w, h); }

    // ---------------------------------------------------------------- gibs
    gib(o) {
      if (this.gibs.length >= this.maxGibs) this.gibs.shift();
      this.gibs.push(Object.assign({z: 6, vx: 0, vy: 0, vz: 60, a: Math.random() * this.angles, va: (Math.random() - 0.5) * 30,
        src: 0, variant: 0, part: 0, rest: false, bleed: 2.2, still: 0}, o));
    }

    // ---------------------------------------------------------------- step
    update(dt) {
      const D = this.drops;
      for (let k = D.length - 1; k >= 0; k--) {
        const d = D[k];
        d.vz -= GRAV * dt; d.z += d.vz * dt;
        const nx = d.x + d.vx * dt, ny = d.y + d.vy * dt;
        if (this._solid(nx, ny)) {                     // hit a wall: splat on it (low hits only reach the face)
          if (this.wall) this.wall(nx, ny, d.z, d.s * 0.35);
          D.splice(k, 1); continue;
        }
        d.x = nx; d.y = ny;
        if (d.z <= 0) {
          if (d.f && d.vz < -70) { d.z = 0; d.vz *= -0.35; d.vx *= 0.5; d.vy *= 0.5; continue; }      // chunks bounce once
          if (this.ground) this.ground(d.x, d.y, d.f ? 'flesh' : 'blood', d.f ? 0.25 : 0.05 + d.s * 0.08);
          if (!d.f) this.field.add(d.x, d.y, 0.22 * d.s);        // drops that keep landing in one place gather into a puddle
          D.splice(k, 1); continue;
        }
        if ((d.life -= dt) <= 0) D.splice(k, 1);
      }
      for (let k = this.gibs.length - 1; k >= 0; k--) {
        const g = this.gibs[k];
        if (g.rest) continue;
        const nx = g.x + g.vx * dt, ny = g.y + g.vy * dt, sp = Math.hypot(g.vx, g.vy);
        if (this._solid(nx, g.y - 1)) { g.vx *= -0.45; g.va *= -0.6; if (sp > 60 && this.wall) this.wall(nx, g.y, g.z + 6, 0.6); } else g.x = nx;
        if (this._solid(g.x, ny - 1)) { g.vy *= -0.45; g.va *= -0.6; if (sp > 60 && this.wall) this.wall(g.x, ny, g.z + 6, 0.6); } else g.y = ny;
        g.a = ((g.a + g.va * dt) % this.angles + this.angles) % this.angles;
        if (g.z > 0 || g.vz > 0) {
          g.vz -= GRAV * dt; g.z += g.vz * dt;
          if (g.z <= 0) {
            g.z = 0;
            if (-g.vz > 50) { g.vz = -g.vz * 0.3; g.vx *= 0.6; g.vy *= 0.6; g.va *= 0.6; if (this.ground) this.ground(g.x, g.y, 'blood', 0.5); }
            else g.vz = 0;
          }
        } else {
          const f = Math.max(0, 1 - 6 * dt); g.vx *= f; g.vy *= f; g.va *= f;
          if (sp < 4) { g.still += dt; if (g.still > 0.25) { g.rest = true; this.pool(g.x, g.y, 0.5); } }
        }
        // it bleeds while it tumbles
        if (g.bleed > 0) { g.bleed -= dt; if (Math.random() < dt * 14) this.drip(g.x, g.y, g.z + 3); }
      }
      this.field.update(dt);
      this.stats.drops = D.length; this.stats.gibs = this.gibs.length; this.stats.pools = this.field.emitters.length; this.stats.blood = this.field.count;
    }

    /** droplets in flight, on the 2D layer: a pixel (or 2) at their height, stretched into a short streak when fast */
    draw(g, camX, camY) {
      const D = global.Dots.of().at(g);
      for (const d of this.drops) {
        const x = Math.round(d.x - camX), y = Math.round(d.y - d.z - camY); if (x < -4 || y < -4 || x > D.vw + 4 || y > D.vh + 4) continue; D.rect(x, y, d.s, d.s, d.c);
        const sx = d.vx, sy = d.vy - d.vz, sp = Math.hypot(sx, sy); if (!d.f && sp > 70) D.rect(Math.round(x - sx / sp * d.s), Math.round(y - sy / sp * d.s), d.s, d.s, d.c, 0.55);
      }
      D.done();
    }
  }
  global.Gore = Gore;
})(typeof window !== 'undefined' ? window : globalThis);
