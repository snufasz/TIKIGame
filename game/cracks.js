/*
 * cracks.js — the ground breaking where something very heavy comes down on it. Painted on the ground itself, under blood, bodies and everybody who stands there.
 *
 *   const cracks = new Cracks({open: (x, y, a, b) => bool, wall: (x, y) => bool, dust: (x, y) => [colours] | null, sound: (x, y, r, running) => {}});
 *   cracks.warm()                     works out a few of every size ahead of time (a bit per frame), so that none has to be worked out at the moment it's needed
 *   cracks.burst(x, y, r)             something hit the ground there: cracks run out from it and the slabs between them give way
 *   cracks.rift(x, y, a, len, speed)  the ground splits along that line, that many pixels a second
 *   cracks.update(dt);  cracks.draw(ctx, camX, camY, w, h);  cracks.clear();
 *
 * How one is made: a crack is a point that walks outward with so much strength. It goes straight for a few pixels, then kinks, and loses strength as it goes: the crack gets narrower, and at a kink it may
 * split in two that share what's left. Round the middle the cracks are joined up by broken rings, so there are slabs between them; every slab tips its own way (lighter or darker). A crack has depth: you look into
 * it from the south, so the wall at its far side shows, below that it's black, and the near edge catches the light. Every pixel knows how far from the start it is, and that's the order they come in.
 */
(function (global) {
  'use strict';
  const TAU = Math.PI * 2, R = Math.random, rnd = (a, b) => a + R() * (b - a), SQ = 0.62, MAX = 36, LIFE = 55, FADE = 9, SIZES = [19, 26, 32, 44, 58, 75, 92, 112];
  const DARK = [22, 15, 11, 232], WALLC = [74, 55, 40, 226], LIP = [255, 243, 212, 92], SHADE = [24, 16, 8, 54];

  class Cracks {
    constructor(C) { this.C = C; this.list = []; this.jobs = []; this.ready = SIZES.map(() => []); this.warmed = false; }
    clear() { this.list.length = 0; this.jobs = this.jobs.filter(j => !j.e); }
    /** one of them: walks from (x, y), writes down where it has been as [x, y, how wide, how far] */
    _walk(P, x, y, a, power, wide, far0, twist, keep) {
      let left = power, a1 = a, run = rnd(3, 8), far = far0;
      while (left > 0) {
        x += Math.cos(a1); y += Math.sin(a1) * SQ; far++; left -= 1; const k = left / power; P.push([x, y, Math.max(0.45, wide * Math.pow(k, 0.8) * Math.min(1, 0.4 + (far - far0 + (far0 > 2 ? 9 : 0)) / 26)), far]);
        if (--run <= 0) { run = rnd(3, 10); const b = a + rnd(-twist, twist); if (keep > 0 && left > 9 && R() < keep) { const s = b > a ? -1 : 1; this._walk(P, x, y, a + s * rnd(0.45, 1), left * rnd(0.35, 0.65), wide * k * 0.6, far, twist, keep * 0.5); } a1 = b; }
      }
    }
    burst(x, y, r) {
      let k = 0; for (let q = 1; q < SIZES.length; q++) if (Math.abs(SIZES[q] - r) < Math.abs(SIZES[k] - r)) k = q;
      const have = this.ready[k], e = this._put(x, y, Math.max(420, r * 9)); if (this.C.sound) this.C.sound(x, y, r, false);
      if (have.length) this._use(e, have[(R() * have.length) | 0], R() < 0.5); else this.jobs.unshift({e, k, w: this._burst(SIZES[k])});
      return e;
    }
    /** everything a burst of that size needs, worked out bit by bit (with 0, 0 as its middle) */
    _burst(r) {
      const P = [], n = Math.round(5.5 + r / 34 + R() * 1.5), t0 = R() * TAU, A = []; for (let k = 0; k < n; k++) A.push(t0 + (k + rnd(-0.28, 0.28)) / n * TAU);
      const wide = 0.8 + r / 52; for (const a of A) this._walk(P, Math.cos(a) * 2, Math.sin(a) * 1.5, a, r * rnd(0.62, 1), wide, 2, 0.55, 0.4);
      // the rings that join them up: jagged, and the outer one not all the way round
      for (const [f, gap] of r > 40 ? [[0.27, 0], [0.52, 0.2]] : [[0.36, 0.1]]) { const m = Math.max(7, Math.round(r * f / 5)), V = []; for (let k = 0; k < m; k++) V.push(r * f * rnd(0.82, 1.2)); for (let k = 0; k < m; k++) { if (R() < gap) continue; const a = t0 + k / m * TAU, b = t0 + (k + 1) / m * TAU, p = V[k], q = V[(k + 1) % m], x0 = Math.cos(a) * p, y0 = Math.sin(a) * p * SQ, x1 = Math.cos(b) * q, y1 = Math.sin(b) * q * SQ, l = Math.ceil(Math.hypot(x1 - x0, y1 - y0)); for (let u = 0; u <= l; u++) P.push([x0 + (x1 - x0) * u / l, y0 + (y1 - y0) * u / l, 0.45 + wide * 0.16, r * f + 4]); } }
      return this._make(P, r * 0.5);
    }
    rift(x, y, a, len, speed) {
      const P = []; let X = 0, Y = 0, a1 = a, run = 6; const c = Math.cos(a), s = Math.sin(a);
      for (let q = 0; q < len; q++) { X += Math.cos(a1); Y += Math.sin(a1); const k = q / len; P.push([X, Y, 0.8 + 3.4 * Math.pow(1 - k, 0.7) * (0.75 + 0.25 * Math.sin(q * 0.31)), q]); if (--run <= 0) { run = rnd(4, 11); const off = X * -s + Y * c; a1 = a + rnd(-0.75, 0.75) - off * 0.05; if (R() < 0.62) { const e = R() < 0.5 ? -1 : 1; this._walk(P, X, Y, a + e * rnd(0.5, 1.15), rnd(12, 34) * (1.1 - k * 0.7), 1.7 * (1 - k * 0.6), q, 0.6, 0.3); } } }
      const e = this._put(x, y, speed); e.run = {a, len, next: 0}; this.jobs.unshift({e, k: -1, w: this._make(P, 0)}); return e;
    }
    /** a place for one on the ground; what it looks like comes in a moment */
    _put(x, y, speed) { const e = {x0: x, y0: y, x, y, w: 0, h: 0, cv: null, g: null, id: null, T: null, bad: null, n: 0, t: 0, speed, run: null}; this.list.push(e); if (this.list.length > MAX) this.list.shift(); return e; }
    /** gives it its picture: worked-out pixels, the ground's own colours for the lumps, and nothing where a wall is or behind one */
    _use(e, T, flip) {
      const C = this.C, w = T.w, h = T.h; e.w = w; e.h = h; e.x = Math.round(e.x0) + (flip ? -T.x - w : T.x); e.y = Math.round(e.y0) + T.y; e.T = T; e.flip = flip;
      e.cols = (C.dust(e.x0, e.y0) || ['#e8d5a0', '#cdb37a', '#a98e58']).map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)));
      const tx = e.x >> 4, ty = e.y >> 4, nx = ((e.x + w) >> 4) - tx + 1, ny = ((e.y + h) >> 4) - ty + 1, bad = new Uint8Array(nx * ny); let any = false;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const X = (tx + i) * 16 + 8, Y = (ty + j) * 16 + 8; if (C.wall(X, Y) || !C.open(e.x0, e.y0, X, Y)) { bad[j * nx + i] = 1; any = true; } }
      e.bad = any ? {tx, ty, nx, bad} : null; e.cv = document.createElement('canvas'); e.cv.width = w; e.cv.height = h; e.g = e.cv.getContext('2d'); e.id = e.g.createImageData(w, h);
    }
    /** from where the cracks run to the picture: every pixel its colour and when it comes. A generator: it stops for breath so that a frame never has to wait for all of it */
    * _make(P, slabs) {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } x0 = Math.floor(x0) - 7; y0 = Math.floor(y0) - 6; const w = Math.ceil(x1) + 7 - x0, h = Math.ceil(y1) + 7 - y0, N = w * h; let work = 0;
      const cut = new Uint8Array(N), when = new Float32Array(N).fill(1e9), px = new Uint8ClampedArray(N * 4), lump = new Uint8Array(N);
      for (const [X, Y, W, f] of P) { const m = Math.ceil(W); for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) { if (i * i / (W * W + 0.1) + j * j / (W * W * 0.55 + 0.1) > 1 && (i || j)) continue; const u = Math.round(X - x0) + i, v = Math.round(Y - y0) + j; if (u < 1 || v < 1 || u >= w - 1 || v >= h - 1) continue; const q = v * w + u; cut[q] = 1; if (f < when[q]) when[q] = f; } if ((work += m * m * 4 + 4) > 3000) { work = 0; yield; } }
      const put = (q, c, f, l) => { px[q * 4] = c[0]; px[q * 4 + 1] = c[1]; px[q * 4 + 2] = c[2]; px[q * 4 + 3] = c[3]; lump[q] = l || 0; if (f < when[q]) when[q] = f; };
      // the slabs: whatever the cracks close in tips one way or the other, the more the nearer the middle
      if (slabs > 0) { const id = new Uint8Array(N), st = new Int32Array(N); for (let q0 = 0; q0 < N; q0++) { if (cut[q0] || id[q0]) continue; let n = 0, top = 0, edge = false; st[top++] = q0; id[q0] = 1; while (n < top) { const q = st[n++], u = q % w; if (u === 0 || u === w - 1 || q < w || q >= N - w) edge = true; if (u > 0 && !cut[q - 1] && !id[q - 1]) { id[q - 1] = 1; st[top++] = q - 1; } if (u < w - 1 && !cut[q + 1] && !id[q + 1]) { id[q + 1] = 1; st[top++] = q + 1; } if (q >= w && !cut[q - w] && !id[q - w]) { id[q - w] = 1; st[top++] = q - w; } if (q < N - w && !cut[q + w] && !id[q + w]) { id[q + w] = 1; st[top++] = q + w; } if (++work > 3000) { work = 0; yield; } } if (edge || n < 5) continue; const t = rnd(-1, 1), a = R() * TAU, ca = Math.cos(a) * 0.05, sa = Math.sin(a) * 0.07; let mx = 0, my = 0; for (let i = 0; i < n; i++) { mx += st[i] % w; my += (st[i] / w) | 0; } mx /= n; my /= n; for (let i = 0; i < n; i++) { const q = st[i], u = q % w, v = (q / w) | 0, k = t * 0.6 + (u - mx) * ca + (v - my) * sa, d = Math.hypot(u + x0, (v + y0) / SQ), al = Math.min(1, Math.abs(k)) * 104 * Math.max(0.25, 1 - d / (slabs * 1.7)); put(q, k > 0 ? [255, 240, 208, al * 0.8] : [26, 16, 8, al * 1.15], d + 3); } work += n; } }
      for (let v = 1; v < h - 1; v++) { for (let u = 1; u < w - 1; u++) { const q = v * w + u; if (cut[q]) { put(q, cut[q - w] ? DARK : WALLC, when[q]); continue; } if (cut[q - w]) put(q, LIP, when[q - w] + 1); else if (cut[q + w] || cut[q - 1]) { if (!px[q * 4 + 3]) put(q, SHADE, when[cut[q + w] ? q + w : q - 1] + 1); } } if ((work += w) > 3000) { work = 0; yield; } }
      // lumps that broke out of it, lying about: lit from above, dark underneath (whatever colours the ground has there)
      const m = Math.min(46, Math.round(P.length / 9)); for (let k = 0; k < m; k++) { const p = P[(R() * P.length) | 0], u = Math.round(p[0] - x0 + rnd(-6, 6)), v = Math.round(p[1] - y0 + rnd(-5, 4)), c = (R() * 3) | 0, big = R() < 0.35 ? 3 : 2; if (u < 2 || v < 2 || u > w - 6 || v > h - 5) continue; for (let i = 0; i < big; i++) { put(v * w + u + i, [0, 0, 0, 255], p[3] + 3, 1 + c * 2); put((v + 1) * w + u + i, [0, 0, 0, 255], p[3] + 3, 2 + c * 2); put((v + 2) * w + u + i, [20, 14, 10, 96], p[3] + 3); } }
      // in the order they come: sorted by whole steps, which takes no comparing
      let far = 0, n = 0; for (let q = 0; q < N; q++) if (px[q * 4 + 3]) { n++; if (when[q] > far) far = when[q]; } yield;
      const B = Math.ceil(far) + 2, at = new Int32Array(B + 1), order = new Int32Array(n); for (let q = 0; q < N; q++) if (px[q * 4 + 3]) at[Math.floor(when[q]) + 1]++; for (let k = 0; k < B; k++) at[k + 1] += at[k]; for (let q = 0; q < N; q++) if (px[q * 4 + 3]) order[at[Math.floor(when[q])]++] = q;
      return {x: x0, y: y0, w, h, px, when, lump, order};
    }
    /** gets the usual sizes ready ahead of time, a little every frame */
    warm() { if (this.warmed) return; this.warmed = true; for (let v = 0; v < 2; v++) SIZES.forEach((r, k) => this.jobs.push({e: null, k, w: null})); }
    _work(ms) {
      const t0 = performance.now(); while (this.jobs.length) { const j = this.jobs[0]; if (!j.w) j.w = this._burst(SIZES[j.k]); const r = j.w.next(); if (r.done) { this.jobs.splice(this.jobs.indexOf(j), 1); if (j.k >= 0 && this.ready[j.k].length < 3) this.ready[j.k].push(r.value); if (j.e && this.list.includes(j.e)) this._use(j.e, r.value, false); } if (performance.now() - t0 > ms) return; }
    }
    update(dt) {
      if (this.jobs.length) this._work(this.jobs[0].e ? 2.5 : 0.8);
      for (let k = this.list.length - 1; k >= 0; k--) {
        const e = this.list[k]; e.t += dt; if (e.t > LIFE + FADE) { this.list.splice(k, 1); continue; }
        if (e.run && this.C.sound) { const f = Math.min(e.run.len, e.t * e.speed); if (f >= e.run.next) { this.C.sound(e.x0 + Math.cos(e.run.a) * f, e.y0 + Math.sin(e.run.a) * f, 30, true); e.run.next = f + 48; if (e.run.next >= e.run.len) e.run = null; } }
        const T = e.T; if (!T) continue;
        const f = e.t * e.speed, O = T.order, D = e.id.data, w = T.w, S = T.px, b = e.bad; let n = e.n;
        while (n < O.length && T.when[O[n]] <= f + 1) { const p = O[n++], u = p % w, v = (p / w) | 0, U = e.flip ? w - 1 - u : u; if (b && b.bad[(((e.y + v) >> 4) - b.ty) * b.nx + ((e.x + U) >> 4) - b.tx]) continue; const s = p * 4, q = (v * w + U) * 4, l = T.lump[p]; if (l) { const c = e.cols[((l - 1) >> 1) % e.cols.length], m = (l - 1) & 1 ? 0.61 : 1; D[q] = c[0] * m; D[q + 1] = c[1] * m; D[q + 2] = c[2] * m; } else { D[q] = S[s]; D[q + 1] = S[s + 1]; D[q + 2] = S[s + 2]; } D[q + 3] = S[s + 3]; }
        if (n !== e.n) { e.n = n; e.g.putImageData(e.id, 0, 0); } if (n >= O.length) { e.T = e.id = e.bad = null; }
      }
    }
    draw(g, camX, camY, w, h) { for (const e of this.list) { if (!e.cv || e.x > camX + w || e.x + e.w < camX || e.y > camY + h || e.y + e.h < camY) continue; if (e.t > LIFE) g.globalAlpha = Math.max(0, 1 - (e.t - LIFE) / FADE); g.drawImage(e.cv, e.x - camX, e.y - camY); g.globalAlpha = 1; } }
  }
  global.Cracks = Cracks;
})(typeof window !== 'undefined' ? window : globalThis);
