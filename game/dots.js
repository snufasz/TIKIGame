/*
 * dots.js — a great many small rectangles painted in one go. Sparks, dust, flying blood, empty cases: in a fight that's two thousand little squares in every picture, and asking the browser for each
 * of them alone takes longer than everything else together. Here they're worked out in plain memory and put into the picture once.
 *
 *   const D = Dots.of();  D.at(ctx, w, h);  D.rect(x, y, w, h, '#rrggbb' | 'rgba(...)', alpha, glow);  D.flush();
 *   D.hold = true      whatever is drawn through it waits, so that several things that come one after the other go in together; D.hold = false; D.flush()
 *
 * Only a few of them (FEW): drawn directly, that's cheaper than a picture. glow: added to what's under it ('lighter'), all of those after the others.
 */
(function (global) {
  'use strict';
  const FEW = 50, COL = new Map();
  /** a colour as [r, g, b, a 0..1], looked up once */
  function rgba(c) {
    let v = COL.get(c); if (v) return v; let m;
    if (c[0] === '#') { const h = c.length < 6 ? c.slice(1).split('').map(q => q + q).join('') : c.slice(1); v = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length > 6 ? parseInt(h.slice(6, 8), 16) / 255 : 1]; }
    else if ((m = /^rgba?\(([^)]*)\)/.exec(c))) { const q = m[1].split(/[\s,/]+/).map(Number); v = [q[0], q[1], q[2], q[3] === undefined ? 1 : q[3]]; } else v = [255, 255, 255, 1];
    if (COL.size > 60000) COL.clear(); COL.set(c, v); return v;
  }
  class Dots {
    constructor() { this.n = 0; this.cap = 2048; this.R = new Int16Array(this.cap * 4); this.C = new Array(this.cap); this.A = new Float32Array(this.cap); this.G = new Uint8Array(this.cap); this.hold = false; this.glows = 0; this.w = this.h = 0; this.g = null; this.ox = this.oy = 0; }
    /** where the next ones go: that picture, that many pixels of it, from (ox, oy) on */
    at(g, w = g.canvas.width, h = g.canvas.height, ox = 0, oy = 0) { if (this.g && this.g !== g) this.flush(); this.g = g; this.vw = w; this.vh = h; this.ox = ox; this.oy = oy; return this; }
    rect(x, y, w, h, col, a = 1, glow = false) {
      x -= this.ox; y -= this.oy; if (x < 0) { w += x; x = 0; } if (y < 0) { h += y; y = 0; } if (x + w > this.vw) w = this.vw - x; if (y + h > this.vh) h = this.vh - y; if (w <= 0 || h <= 0 || a <= 0.004) return;
      let n = this.n; if (n >= this.cap) { this.cap *= 2; const R = new Int16Array(this.cap * 4), A = new Float32Array(this.cap), G = new Uint8Array(this.cap); R.set(this.R); A.set(this.A); G.set(this.G); this.R = R; this.A = A; this.G = G; }
      const k = n * 4; this.R[k] = x; this.R[k + 1] = y; this.R[k + 2] = w; this.R[k + 3] = h; this.C[n] = col; this.A[n] = a; this.G[n] = glow ? 1 : 0; if (glow) this.glows++; this.n++;
    }
    done() { if (!this.hold) this.flush(); }
    flush() {
      const n = this.n, g = this.g; this.n = 0; if (!n || !g) { this.glows = 0; return; } const glows = this.glows; this.glows = 0;
      const plain = n - glows; if (plain) this._some(g, n, 0, plain); if (glows) { g.globalCompositeOperation = 'lighter'; this._some(g, n, 1, glows); g.globalCompositeOperation = 'source-over'; }
    }
    _some(g, n, want, many) {
      const R = this.R, C = this.C, A = this.A, G = this.G;
      if (many < FEW || !this._room()) { const a0 = g.globalAlpha; let was = null, wa = a0; for (let i = 0; i < n; i++) { if (G[i] !== want) continue; if (C[i] !== was) g.fillStyle = was = C[i]; const a = a0 * A[i]; if (a !== wa) g.globalAlpha = wa = a; const k = i * 4; g.fillRect(R[k] + this.ox, R[k + 1] + this.oy, R[k + 2], R[k + 3]); } if (wa !== a0) g.globalAlpha = a0; return; }
      const W = this.w, px = this.px, u32 = this.u32; let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0, was = null, c = null;
      for (let i = 0; i < n; i++) {
        if (G[i] !== want) continue; const k = i * 4, x = R[k], y = R[k + 1], w = R[k + 2], h = R[k + 3]; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x + w > x1) x1 = x + w; if (y + h > y1) y1 = y + h; if (C[i] !== was) c = rgba(was = C[i]); const a = c[3] * A[i];
        if (a > 0.996 && !want) { const v = (255 << 24 | c[2] << 16 | c[1] << 8 | c[0]) >>> 0; for (let j = y; j < y + h; j++) for (let q = j * W + x, e = q + w; q < e; q++) u32[q] = v; continue; }
        for (let j = y; j < y + h; j++) for (let q = j * W + x, e = q + w; q < e; q++) {
          const p = q * 4, b = px[p + 3] / 255; if (b === 0) { px[p] = c[0]; px[p + 1] = c[1]; px[p + 2] = c[2]; px[p + 3] = a * 255; continue; }
          if (want) { const o = Math.min(1, a + b); px[p] = (c[0] * a + px[p] * b) / o; px[p + 1] = (c[1] * a + px[p + 1] * b) / o; px[p + 2] = (c[2] * a + px[p + 2] * b) / o; px[p + 3] = o * 255; continue; }
          const m = b * (1 - a), o = a + m; px[p] = (c[0] * a + px[p] * m) / o; px[p + 1] = (c[1] * a + px[p + 1] * m) / o; px[p + 2] = (c[2] * a + px[p + 2] * m) / o; px[p + 3] = o * 255;
        }
      }
      const w = x1 - x0, h = y1 - y0; this.sg.putImageData(this.img, 0, 0, x0, y0, w, h); g.drawImage(this.sc, x0, y0, w, h, x0 + this.ox, y0 + this.oy, w, h); for (let j = y0; j < y1; j++) u32.fill(0, j * W + x0, j * W + x1);
    }
    _room() {
      const w = Math.max(this.w, Math.ceil(this.vw)), h = Math.max(this.h, Math.ceil(this.vh)); if (w === this.w && h === this.h) return true; if (typeof document === 'undefined') return false;
      const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); if (!g || !g.createImageData || !g.putImageData) return false; const im = g.createImageData(w, h); if (!im || !im.data || im.data.length < w * h * 4 || !im.data.buffer) return false;
      this.sc = c; this.sg = g; this.img = im; this.px = im.data; this.u32 = new Uint32Array(im.data.buffer); this.w = w; this.h = h; return true;
    }
  }
  let one = null, two = null; Dots.of = () => one || (one = new Dots()); Dots.ground = () => two || (two = new Dots()); global.Dots = Dots;
})(typeof window !== 'undefined' ? window : globalThis);
