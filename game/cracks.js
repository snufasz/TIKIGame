/*
 * cracks.js — the ground breaking where something very heavy comes down on it. Painted on the ground itself, under blood, bodies and everybody who stands there.
 *
 *   const cracks = new Cracks({open: (x, y, a, b) => bool, wall: (x, y) => bool, dust: (x, y) => [colours] | null});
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
  const TAU = Math.PI * 2, R = Math.random, rnd = (a, b) => a + R() * (b - a), SQ = 0.62, MAX = 36, LIFE = 55, FADE = 9;
  const DARK = [22, 15, 11, 232], WALLC = [74, 55, 40, 226], LIP = [255, 243, 212, 92], SHADE = [24, 16, 8, 54];

  class Cracks {
    constructor(C) { this.C = C; this.list = []; }
    clear() { this.list.length = 0; }
    /** one of them: walks from (x, y), writes down where it has been as [x, y, how wide, how far] */
    _walk(P, x, y, a, power, wide, far0, twist, keep) {
      let left = power, a1 = a, run = rnd(3, 8), far = far0;
      while (left > 0) {
        x += Math.cos(a1); y += Math.sin(a1) * SQ; far++; left -= 1; const k = left / power; P.push([x, y, Math.max(0.45, wide * Math.pow(k, 0.8) * Math.min(1, 0.4 + (far - far0 + (far0 > 2 ? 9 : 0)) / 26)), far]);
        if (--run <= 0) { run = rnd(3, 10); const b = a + rnd(-twist, twist); if (keep > 0 && left > 9 && R() < keep) { const s = b > a ? -1 : 1; this._walk(P, x, y, a + s * rnd(0.45, 1), left * rnd(0.35, 0.65), wide * k * 0.6, far, twist, keep * 0.5); } a1 = b; }
      }
    }
    burst(x, y, r) {
      const P = [], n = Math.round(5.5 + r / 34 + R() * 1.5), t0 = R() * TAU, A = []; for (let k = 0; k < n; k++) A.push(t0 + (k + rnd(-0.28, 0.28)) / n * TAU);
      const wide = 0.8 + r / 52; for (const a of A) this._walk(P, x + Math.cos(a) * 2, y + Math.sin(a) * 1.5, a, r * rnd(0.62, 1), wide, 2, 0.55, 0.4);
      // the rings that join them up: jagged, and the outer one not all the way round
      for (const [f, gap] of r > 40 ? [[0.27, 0], [0.52, 0.2]] : [[0.36, 0.1]]) { const m = Math.max(7, Math.round(r * f / 5)), V = []; for (let k = 0; k < m; k++) V.push(r * f * rnd(0.82, 1.2)); for (let k = 0; k < m; k++) { if (R() < gap) continue; const a = t0 + k / m * TAU, b = t0 + (k + 1) / m * TAU, p = V[k], q = V[(k + 1) % m], x0 = Math.cos(a) * p, y0 = Math.sin(a) * p * SQ, x1 = Math.cos(b) * q, y1 = Math.sin(b) * q * SQ, l = Math.ceil(Math.hypot(x1 - x0, y1 - y0)); for (let u = 0; u <= l; u++) P.push([x + x0 + (x1 - x0) * u / l, y + y0 + (y1 - y0) * u / l, 0.45 + wide * 0.16, r * f + 4]); } }
      return this._make(x, y, P, r * 0.5, Math.max(420, r * 9), r);
    }
    rift(x, y, a, len, speed) {
      const P = []; let X = x, Y = y, a1 = a, run = 6; const c = Math.cos(a), s = Math.sin(a);
      for (let q = 0; q < len; q++) { X += Math.cos(a1); Y += Math.sin(a1); const k = q / len; P.push([X, Y, 0.8 + 3.4 * Math.pow(1 - k, 0.7) * (0.75 + 0.25 * Math.sin(q * 0.31)), q]); if (--run <= 0) { run = rnd(4, 11); const off = (X - x) * -s + (Y - y) * c; a1 = a + rnd(-0.75, 0.75) - off * 0.05; if (R() < 0.62) { const e = R() < 0.5 ? -1 : 1; this._walk(P, X, Y, a + e * rnd(0.5, 1.15), rnd(12, 34) * (1.1 - k * 0.7), 1.7 * (1 - k * 0.6), q, 0.6, 0.3); } } }
      return this._make(x, y, P, 0, speed, 0);
    }
    /** from where the cracks run to the picture: every pixel its colour and when it comes */
    _make(x, y, P, slabs, speed, r) {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } x0 = Math.floor(x0) - 7; y0 = Math.floor(y0) - 6; const w = Math.ceil(x1) + 7 - x0, h = Math.ceil(y1) + 7 - y0, N = w * h;
      const cut = new Uint8Array(N), when = new Float32Array(N).fill(1e9), px = new Uint8ClampedArray(N * 4), C = this.C, seen = new Map();
      const free = (X, Y) => { const tx = X >> 4, ty = Y >> 4, k = tx * 65536 + ty; let v = seen.get(k); if (v === undefined) { v = !C.wall(X, Y) && C.open(x, y, tx * 16 + 8, ty * 16 + 8); seen.set(k, v); } return v; };
      for (const [X, Y, W, f] of P) { const m = Math.ceil(W); for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) { if (i * i / (W * W + 0.1) + j * j / (W * W * 0.55 + 0.1) > 1 && (i || j)) continue; const u = Math.round(X - x0) + i, v = Math.round(Y - y0) + j; if (u < 1 || v < 1 || u >= w - 1 || v >= h - 1) continue; const q = v * w + u; cut[q] = 1; if (f < when[q]) when[q] = f; } }
      const put = (q, c, f) => { px[q * 4] = c[0]; px[q * 4 + 1] = c[1]; px[q * 4 + 2] = c[2]; px[q * 4 + 3] = c[3]; if (f < when[q]) when[q] = f; };
      // the slabs: whatever the cracks close in tips one way or the other, the more the nearer the middle
      if (slabs > 0) { const id = new Int32Array(N), st = []; let n = 0; for (let q0 = 0; q0 < N; q0++) { if (cut[q0] || id[q0]) continue; n++; const L = []; let edge = false; st.push(q0); id[q0] = n; while (st.length) { const q = st.pop(), u = q % w; L.push(q); if (u === 0 || u === w - 1 || q < w || q >= N - w) edge = true; for (const e of [q - 1, q + 1, q - w, q + w]) if (e >= 0 && e < N && !cut[e] && !id[e]) { id[e] = n; st.push(e); } } if (edge || L.length < 5) continue; const t = rnd(-1, 1), a = R() * TAU, ca = Math.cos(a) * 0.05, sa = Math.sin(a) * 0.07; let mx = 0, my = 0; for (const q of L) { mx += q % w; my += (q / w) | 0; } mx /= L.length; my /= L.length; for (const q of L) { const u = q % w, v = (q / w) | 0, k = t * 0.6 + (u - mx) * ca + (v - my) * sa, d = Math.hypot(u + x0 - x, (v + y0 - y) / SQ), al = Math.min(1, Math.abs(k)) * 104 * Math.max(0.25, 1 - d / (slabs * 1.7)); put(q, k > 0 ? [255, 240, 208, al * 0.8] : [26, 16, 8, al * 1.15], d + 3); } } }
      for (let v = 1; v < h - 1; v++) for (let u = 1; u < w - 1; u++) { const q = v * w + u; if (cut[q]) { put(q, cut[q - w] ? DARK : WALLC, when[q]); continue; } if (cut[q - w]) put(q, LIP, when[q - w] + 1); else if (cut[q + w] || cut[q - 1]) { if (!px[q * 4 + 3]) put(q, SHADE, when[cut[q + w] ? q + w : q - 1] + 1); } }
      // lumps that broke out of it, lying about: lit from above, dark underneath
      const cols = (C.dust(x, y) || ['#e8d5a0', '#cdb37a', '#a98e58']).map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))), m = Math.min(46, Math.round(P.length / 9)); for (let k = 0; k < m; k++) { const p = P[(R() * P.length) | 0], u = Math.round(p[0] - x0 + rnd(-6, 6)), v = Math.round(p[1] - y0 + rnd(-5, 4)), c = cols[(R() * cols.length) | 0], big = R() < 0.35 ? 3 : 2; if (u < 2 || v < 2 || u > w - 6 || v > h - 5) continue; for (let i = 0; i < big; i++) { put(v * w + u + i, [c[0], c[1], c[2], 255], p[3] + 3); put((v + 1) * w + u + i, [c[0] * 0.62, c[1] * 0.6, c[2] * 0.6, 255], p[3] + 3); put((v + 2) * w + u + i, [20, 14, 10, 96], p[3] + 3); } }
      const order = []; for (let q = 0; q < N; q++) if (px[q * 4 + 3] && free(x0 + q % w, y0 + ((q / w) | 0))) order.push(q); order.sort((a, b) => when[a] - when[b]);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'), e = {x: x0, y: y0, w, h, cv, g, id: g.createImageData(w, h), px, when, order, n: 0, t: 0, speed}; this.list.push(e); if (this.list.length > MAX) this.list.shift(); void r; return e;
    }
    update(dt) {
      for (let k = this.list.length - 1; k >= 0; k--) {
        const e = this.list[k]; e.t += dt; if (e.t > LIFE + FADE) { this.list.splice(k, 1); continue; } if (e.n >= e.order.length) continue;
        const f = e.t * e.speed, O = e.order, D = e.id.data; let n = e.n; while (n < O.length && e.when[O[n]] <= f) { const q = O[n++] * 4; D[q] = e.px[q]; D[q + 1] = e.px[q + 1]; D[q + 2] = e.px[q + 2]; D[q + 3] = e.px[q + 3]; }
        if (n !== e.n) { e.n = n; e.g.putImageData(e.id, 0, 0); } if (n >= O.length) e.px = e.when = e.id = null;
      }
    }
    draw(g, camX, camY, w, h) { for (const e of this.list) { if (e.x > camX + w || e.x + e.w < camX || e.y > camY + h || e.y + e.h < camY) continue; if (e.t > LIFE) g.globalAlpha = Math.max(0, 1 - (e.t - LIFE) / FADE); g.drawImage(e.cv, e.x - camX, e.y - camY); g.globalAlpha = 1; } }
  }
  global.Cracks = Cracks;
})(typeof window !== 'undefined' ? window : globalThis);
