/*
 * lighting.js — smooth 2D lighting with shadows from wall tiles.
 *
 * A light map is drawn every frame at half the game's resolution (soft gradients, scaled up smooth): the ambient
 * colour, plus every light's glow with the shadows of nearby walls cut out of it. The ground is multiplied by it
 * (a canvas layer with mix-blend-mode: multiply); sprites, walls and items ask for the light at their feet
 * (sample) and are tinted with it, so a character standing in a beam is lit whole and one behind a wall is dark.
 *
 *   const L = new Lighting({tile: 16, isSolid: (tx, ty) => ..., res: 0.5});
 *   const id = L.add({x, y, radius: 110, color: [1, .7, .4], power: 1, flicker: .15});        // point light
 *   L.add({x, y, radius: 190, color: [1, .97, .85], cone: {dir: 0, width: .6}});                 // cone (flashlight)
 *   L.set(id, {x, y, cone: {dir}});    // move / turn it;   L.remove(id)
 *   L.ambient = [.12, .14, .22];
 *   L.render(camX, camY, w, h, time);  // fills L.canvas; then L.sample(wx, wy) -> [r, g, b] 0..1
 *
 * Lights that don't move ({static: true}) keep their shadowed glow cached; moving ones are redrawn each frame.
 *
 * L.far(camX, camY, w, h, time) does the same on another processor core (this file again, as a worker) and is one picture behind: what comes back is in .pic (bytes for
 * the graphics card) and .data (sample). false: there is no other core to be had, use render.
 */
(function (global) {
  'use strict';
  const mk = (w, h) => { if (typeof document === 'undefined') return new OffscreenCanvas(Math.max(1, w), Math.max(1, h)); const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; }, ME = typeof document !== 'undefined' && document.currentScript && document.currentScript.src || '';

  class Lighting {
    constructor(o = {}) {
      this.tile = o.tile || 16;
      this.isSolid = o.isSolid || (() => false);
      this.stands = o.stands || null;      // stands(tx, ty): [how high its top is, how high its front, where that front ends] for tiles that stand up but aren't plain walls (doorways, window sills), or null
      this.panels = o.panels || null;      // panels(x, y, R, seg): calls seg(x0, y0, x1, y1) for each thin thing that throws a shadow (doors)
      this.res = o.res || 0.5;
      this.ambient = [1, 1, 1];
      this.lights = new Map(); this.nextId = 1;
      this.canvas = mk(1, 1);
      this.g = this.canvas.getContext('2d', {willReadFrequently: true});
      this.data = null; this.cw = 0; this.ch = 0; this.ox = 0; this.oy = 0;
      this.out = new Float32Array(3);
      this.stats = {lights: 0, drawn: 0, shadowQuads: 0, ms: 0};
    }
    /** walls changed (new map): forget cached glows */
    reset() { for (const L of this.lights.values()) { L.cache = null; L.sent = false; } }
    /** something near (x, y) moved: standing lights that reach it are drawn again */
    touch(x, y, r = 12) { for (const L of this.lights.values()) if (L.static && (L.cache || L.sent) && Math.abs(L.x - x) < L.radius + r && Math.abs(L.y - y) < L.radius + r) { L.stale = true; L.sent = false; } }
    clear() { this.lights.clear(); if (this._w) this._w.postMessage({clear: true}); this.data = this.pic = null; }
    add(o) {
      const id = this.nextId++;
      this.lights.set(id, Object.assign({id, x: 0, y: 0, radius: 100, color: [1, 1, 1], power: 1, flicker: 0, cone: null, static: false, on: true, cache: null, seed: Math.random() * 100}, o));
      return id;
    }
    set(id, o) { const L = this.lights.get(id); if (L) { Object.assign(L, o); if (!L.static) L.cache = null; } }
    remove(id) { this.lights.delete(id); }

    // ---------------------------------------------------------------- one light: glow minus wall shadows
    _draw(L, t) {
      const R = L.radius, s = this.res, size = Math.ceil(R * 2 * s) + 2;
      const c = L.cache && L.cache.width === size ? L.cache : mk(size, size);
      const g = c.getContext('2d', {willReadFrequently: true});      // (drawn into the light map, which is read every frame: keep it off the graphics card)
      g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, size, size);
      const cx = size / 2, cy = size / 2, col = L.color, p = L.power;
      const rgb = k => `rgba(${Math.round(col[0] * 255 * k)},${Math.round(col[1] * 255 * k)},${Math.round(col[2] * 255 * k)},1)`;
      const grd = g.createRadialGradient(cx, cy, 0, cx, cy, R * s);
      grd.addColorStop(0, rgb(Math.min(1, p)));
      grd.addColorStop(0.35, rgb(Math.min(1, p) * 0.62));
      grd.addColorStop(0.7, rgb(Math.min(1, p) * 0.22));
      grd.addColorStop(1, 'rgba(0,0,0,1)');
      g.fillStyle = L.flat ? '#fff' : grd; g.fillRect(0, 0, size, size);          // (flat: no glow, just what can be seen from there)
      // cone: keep only a soft-edged wedge around the beam direction
      if (L.cone) {
        g.globalCompositeOperation = 'destination-in';
        const w = L.cone.width, dir = L.cone.dir;
        if (g.createConicGradient) {
          const cg = g.createConicGradient(dir - Math.PI, cx, cy), a = w / (2 * Math.PI), soft = Math.min(0.06, a * 0.6);
          cg.addColorStop(0, 'rgba(0,0,0,0)');
          cg.addColorStop(Math.max(0, 0.5 - a - soft), 'rgba(0,0,0,0)');
          cg.addColorStop(0.5 - a + soft, 'rgba(0,0,0,1)');
          cg.addColorStop(0.5 + a - soft, 'rgba(0,0,0,1)');
          cg.addColorStop(Math.min(1, 0.5 + a + soft), 'rgba(0,0,0,0)');
          cg.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = cg;
        } else {
          g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R * s, dir - w, dir + w); g.closePath(); g.fillStyle = '#000';
        }
        g.fillRect(0, 0, size, size);
        // a little spill right around the source, so the holder isn't in the dark
        g.globalCompositeOperation = 'lighter';
        const sp = g.createRadialGradient(cx, cy, 0, cx, cy, 26 * s);
        sp.addColorStop(0, rgb(0.35)); sp.addColorStop(1, 'rgba(0,0,0,1)');
        g.fillStyle = sp; g.fillRect(0, 0, size, size);
      }
      // walls: every edge between a wall tile and open ground throws a shadow away from the light
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
      const T = this.tile, x0 = Math.floor((L.x - R) / T), x1 = Math.floor((L.x + R) / T), y0 = Math.floor((L.y - R) / T), y1 = Math.floor((L.y + R) / T);
      const toC = (wx, wy) => [(wx - L.x) * s + cx, (wy - L.y) * s + cy];
      const [Lx, Ly] = this._origin(L.x, L.y);              // where the shadows are cast from: never inside a wall
      const far = R * 3;
      let quads = 0;
      g.beginPath();
      const edge = (ax, ay, bx, by) => {
        // only edges facing the light cast the shadow (the far ones are inside it anyway). A light right on the
        // edge's line still casts: up close the shadow is almost the whole half-plane behind the wall.
        const ex = bx - ax, ey = by - ay, el = Math.hypot(ex, ey), nx = -ey / el, ny = ex / el;   // unit normal, out of the wall
        if ((Lx - ax) * nx + (Ly - ay) * ny < -0.01) return;
        const dax = ax - Lx, day = ay - Ly, dbx = bx - Lx, dby = by - Ly;
        const la = Math.hypot(dax, day), lb = Math.hypot(dbx, dby);
        if (la < 1e-4 || lb < 1e-4) return;
        const ua = [dax / la, day / la], ub = [dbx / lb, dby / lb];
        const [p0x, p0y] = toC(ax, ay), [p1x, p1y] = toC(bx, by);
        // far ends of the two rays, measured from the light so they are always outside its reach
        const [p2x, p2y] = toC(Lx + ub[0] * far, Ly + ub[1] * far), [p3x, p3y] = toC(Lx + ua[0] * far, Ly + ua[1] * far);
        g.moveTo(p0x, p0y); g.lineTo(p1x, p1y); g.lineTo(p2x, p2y);
        // the wider the edge looks from the light (up to half the sky when you stand against it), the more the
        // straight line between the far ends would cut into the shadow: add a far point in the middle
        const mx = ua[0] + ub[0], my = ua[1] + ub[1], ml = Math.hypot(mx, my);
        if (ml < 1.6) {
          const [bx2, by2] = ml > 1e-3 ? [mx / ml, my / ml] : [-nx, -ny];
          const [pmx, pmy] = toC(Lx + bx2 * far * 1.5, Ly + by2 * far * 1.5);
          g.lineTo(pmx, pmy);
        }
        g.lineTo(p3x, p3y); g.closePath();
        quads++;
      };
      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
        if (!this.isSolid(tx, ty)) continue;
        const X = tx * T, Y = ty * T;
        // edges wound so their normal points out of the wall
        if (!this.isSolid(tx, ty - 1)) edge(X + T, Y, X, Y);
        if (!this.isSolid(tx, ty + 1)) edge(X, Y + T, X + T, Y + T);
        if (!this.isSolid(tx - 1, ty)) edge(X, Y, X, Y + T);
        if (!this.isSolid(tx + 1, ty)) edge(X + T, Y + T, X + T, Y);
      }
      if (this.panels) this.panels(L.x, L.y, R, (ax, ay, bx, by) => { edge(ax, ay, bx, by); edge(bx, by, ax, ay); });      // (seen from either side)
      g.fill();
      this.stats.shadowQuads += quads;
      g.globalCompositeOperation = 'source-over';
      L.cache = c; L.stale = false; L.cacheKey = L.static ? 'static' : null;
      return c;
    }

    /** How dark each spot of the picture is, as the alpha of .dark (same size as the light map): 1 where no light
     *  reaches, fading to 0 by .darkT (brightest channel). Used to put film grain where it is dark. */
    _darkness(src, cw, ch) {
      const D = this.dark || (this.dark = mk(cw, ch));
      if (D.width !== cw || D.height !== ch) { D.width = cw; D.height = ch; this._mi = null; }
      const dg = this._dg || (this._dg = D.getContext('2d'));
      const mi = this._mi || (this._mi = dg.createImageData(cw, ch)), m = mi.data, T = (this.darkT || 0.45) * 255;
      for (let k = 3; k < src.length; k += 4) {
        const l = Math.max(src[k - 3], src[k - 2], src[k - 1]);
        m[k] = l >= T ? 0 : (T - l) / T * 255;
      }
      dg.putImageData(mi, 0, 0);
    }
    /** a light's shadow origin: a lamp pushed into a wall casts from just outside the nearest open face, and one
     *  sitting exactly on a tile corner or edge line is moved a hair into the open, so the walls around it count */
    _origin(x, y) {
      const T = this.tile, open = (px, py) => !this.isSolid(Math.floor(px / T), Math.floor(py / T)), e = 0.06;
      let tx = Math.floor(x / T), ty = Math.floor(y / T);
      if (this.isSolid(tx, ty)) {
        const c = [[x - tx * T, tx * T - e, y, tx - 1, ty], [(tx + 1) * T - x, (tx + 1) * T + e, y, tx + 1, ty],
          [y - ty * T, x, ty * T - e, tx, ty - 1], [(ty + 1) * T - y, x, (ty + 1) * T + e, tx, ty + 1]]
          .filter(k => !this.isSolid(k[3], k[4])).sort((p, q) => p[0] - q[0])[0];
        if (c) { x = c[1]; y = c[2]; }                   // [distance to that face, new x, new y, ...]
      }
      const fx = x / T - Math.round(x / T), fy = y / T - Math.round(y / T);
      if (Math.abs(fx) * T < 0.03 || Math.abs(fy) * T < 0.03) {
        for (const [dx, dy] of [[e, e], [-e, e], [e, -e], [-e, -e]]) if (open(x + dx, y + dy)) return [x + dx, y + dy];
      }
      return [x, y];
    }

    // ---------------------------------------------------------------- the same, on another processor core
    /** the light under roofs: v (0..255) for every tile, or null. By day it's drawn elsewhere; after dark it holds back what there is outside */
    setRoof(v, w, h) { this.roof = v ? {v: v.slice(), w, h} : null; if (this._w) this._w.postMessage({roof: this.roof}); }
    _start() {
      if (this._w !== undefined) return this._w; this._w = null; if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || !ME || !global.OffscreenCanvas.prototype.getContext) return null;
      try {
        const w = new Worker(ME); w.onerror = e => { if (e && e.preventDefault) e.preventDefault(); this._w = null; this._on = false; for (const L of this.lights.values()) L.sent = false; };
        w.onmessage = e => { const q = e.data; if (q.ready) { this._on = true; return; } this._busy = false; if (q.gen !== this._gen) return; this.ox = q.ox; this.oy = q.oy; this.cw = q.cw; this.ch = q.ch; this.data = new Uint8ClampedArray(q.data); this.pic = {bytes: new Uint8Array(q.img), width: q.cw, height: q.ch, ver: this.ver = (this.ver || 0) + 1}; this.stats.drawn = q.drawn; this.stats.ms = q.ms; };
        w.postMessage({tile: this.tile, res: this.res}); if (this.roof) w.postMessage({roof: this.roof}); this._w = w;
      } catch (e) { this._w = null; } return this._w;
    }
    far(camX, camY, w, h, t = 0, gen = 0) {
      if (!this._start() || !this._on) return false; if (gen !== this._gen) { this._gen = gen; this.data = this.pic = null; } if (!this.data) this.render(camX, camY, w, h, t); if (this._busy) return true;
      const T = this.tile, S = []; let x0 = camX, y0 = camY - 2 * T, x1 = camX + w, y1 = camY + h + (this.wallH || 0) + T; this.frame = (this.frame || 0) + 1;
      for (const L of this.lights.values()) {
        const R = L.radius; if (!L.on || L.x + R < camX || L.x - R > camX + w || L.y + R < camY || L.y - R > camY + h) { if (L.sent && this.frame - L.seen > 900) { L.sent = false; this._w.postMessage({drop: L.id}); } continue; } L.seen = this.frame;
        const old = L.static && L.sent; if (!old) { x0 = Math.min(x0, L.x - R - T); x1 = Math.max(x1, L.x + R + T); y0 = Math.min(y0, L.y - R - T); y1 = Math.max(y1, L.y + R + T); }
        S.push({id: L.id, x: L.x, y: L.y, radius: R, color: L.color, power: L.power, flicker: L.flicker, cone: L.cone, static: L.static, dim: L.dim, seed: L.seed, flat: L.flat, stale: !old, on: true}); if (L.static) L.sent = true; L.stale = false; L.cache = null;
      }
      const X = Math.floor(x0 / T) - 1, Y = Math.floor(y0 / T) - 1, gw = Math.floor(x1 / T) + 2 - X, gh = Math.floor(y1 / T) + 2 - Y, C = new Uint8Array(gw * gh), kinds = [], vx0 = Math.floor(camX / T) - 3, vx1 = Math.floor((camX + w) / T) + 3, vy0 = Math.floor(camY / T) - 3, vy1 = Math.floor((camY + h + (this.wallH || 0)) / T) + 3;
      for (let y = 0, k = 0; y < gh; y++) for (let x = 0; x < gw; x++, k++) { const tx = X + x, ty = Y + y; if (this.isSolid(tx, ty)) C[k] = 1; else if (this.stands && tx >= vx0 && tx <= vx1 && ty >= vy0 && ty <= vy1) { const q = this.stands(tx, ty); if (q) { let i = kinds.indexOf(q); if (i < 0) i = kinds.push(q) - 1; C[k] = i + 2; } } }
      const P = []; if (this.panels) this.panels((x0 + x1) / 2, (y0 + y1) / 2, Math.max(x1 - x0, y1 - y0) / 2, (a, b, c, d) => { P.push(a, b, c, d); });
      this._busy = true; this._w.postMessage({gen, camX, camY, w, h, t, a: this.ambient, wallH: this.wallH, S, X, Y, gw, C, kinds, P}, [C.buffer]); return true;
    }
    /** is any light burning that reaches into that piece of the world? */
    near(x, y, w, h) { for (const L of this.lights.values()) if (L.on && L.x + L.radius >= x && L.x - L.radius <= x + w && L.y + L.radius >= y && L.y - L.radius <= y + h) return true; return false; }
    // ---------------------------------------------------------------- the light map for this view
    /** Fills .canvas with the light over the world rect (camX, camY, w, h). The map's pixels are locked to the world
     *  (its origin .ox / .oy is camX / camY rounded down to a whole map pixel), so as the camera moves light and
     *  shadow edges stay put instead of hopping between map pixels; the map is one pixel bigger to cover the view. */
    render(camX, camY, w, h, t = 0) {
      const t0 = performance.now(), s = this.res;
      const ox = Math.floor(camX * s) / s, oy = Math.floor(camY * s) / s;
      const cw = Math.ceil(w * s) + 1, ch = Math.ceil(h * s) + 1;
      if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; }
      const g = this.g, a = this.ambient;
      this.ox = ox; this.oy = oy; this.cw = cw; this.ch = ch;
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      g.fillStyle = `rgb(${Math.round(a[0] * 255)},${Math.round(a[1] * 255)},${Math.round(a[2] * 255)})`;
      g.fillRect(0, 0, cw, ch); if (this.shade && a[0] + a[1] + a[2] > 0) this.shade(g, ox, oy, s, cw, ch);
      g.globalCompositeOperation = 'lighter';
      let drawn = 0, kept = 0; this.stats.shadowQuads = 0; this.frame = (this.frame || 0) + 1;
      for (const L of this.lights.values()) {
        if (L.cache) kept++; if (!L.on) continue;
        if (L.x + L.radius < camX || L.x - L.radius > camX + w || L.y + L.radius < camY || L.y - L.radius > camY + h) continue;
        L.seen = this.frame; const c = L.static && L.cache && !L.stale ? L.cache : this._draw(L, t);
        // flicker: a slow wobble plus a little noise, applied as brightness
        g.globalAlpha = L.flicker ? Math.max(0, 1 - L.flicker * (0.5 + 0.5 * Math.sin(t * 7.3 + L.seed) * Math.sin(t * 3.1 + L.seed * 2)) - Math.random() * L.flicker * 0.25) : 1; if (L.dim !== undefined) g.globalAlpha *= L.dim;          // (dim: 0..1, fades one that stands still without drawing it anew)
        // exactly where it is (no rounding to a map pixel: that made lights and their shadows jitter as you moved)
        g.drawImage(c, (L.x - ox) * s - c.width / 2, (L.y - oy) * s - c.height / 2);
        drawn++;
      }
      // (a town has thousands of lamps: the ones you've left behind let go of their pictures)
      if (kept > 220 && this.frame % 60 === 0) for (const L of this.lights.values()) if (L.cache && this.frame - L.seen > 900) L.cache = null;
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      const img = g.getImageData(0, 0, cw, ch);
      this.data = img.data;
      if (this.wallH) {
        // the picture gets walls standing up (faces lit from the ground in front of them); sampling for sprites keeps
        // the light on the ground, so someone behind a wall isn't lit by the wall's top
        this.data = img.data.slice();
        this._faces(ox, oy, cw / s, ch / s, img.data, this.data); if (!this.bare) g.putImageData(img, 0, 0);
      }
      this.pic = {bytes: new Uint8Array(img.data.buffer), width: cw, height: ch, ver: this.ver = (this.ver || 0) + 1};
      if (this.darkMask) this._darkness(img.data, cw, ch);
      this.stats.lights = this.lights.size; this.stats.drawn = drawn; this.stats.ms = performance.now() - t0;
    }
    /** When the light map is laid straight over the picture (no per-sprite tint), walls stand up out of their tile:
     *  a wall's front face takes the light of the ground in front of it, its top the brighter of the ground in front
     *  and behind. Set .wallH to the wall height to turn this on. */
    _faces(camX, camY, w, h, d, src) {
      const T = this.tile, WH = this.wallH, up = (x, y) => { if (this.isSolid(x, y)) return WH; const q = this.stands && this.stands(x, y); return q ? q[0] : 0; }, s = this.res, W = this.cw, CH = this.ch;
      const tx0 = Math.floor(camX / T) - 1, tx1 = Math.floor((camX + w) / T) + 1, ty0 = Math.floor(camY / T) - 1, ty1 = Math.floor((camY + h + WH) / T) + 1;
      const row = wy => Math.max(0, Math.min(CH - 1, Math.round((wy - camY) * s)));
      for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
        const own = this.isSolid(tx, ty) ? null : this.stands && this.stands(tx, ty); if (!own && !this.isSolid(tx, ty)) continue;
        const H = own ? own[0] : WH, F = own ? own[1] : WH, front = up(tx, ty + 1) < H, back = up(tx, ty - 1) < H, left = up(tx - 1, ty) < H, right = up(tx + 1, ty) < H;
        const ym = row(ty * T + T / 2), col = wx => Math.max(0, Math.min(W - 1, Math.round((wx - camX) * s)));
        const li = (ym * W + col(tx * T - 3)) * 4, ri = (ym * W + col((tx + 1) * T + 3)) * 4;
        const x0 = Math.max(0, Math.round((tx * T - camX) * s)), x1 = Math.min(W, Math.round(((tx + 1) * T - camX) * s));
        if (x1 <= x0) continue;
        // a corner: the ground in the angle of the two walls counts as well
        let cr = 0, cg = 0, cb = 0;
        for (let sy = -1; sy <= 1; sy += 2) for (let sx = -1; sx <= 1; sx += 2) {
          if ((sx < 0 ? left : right) || (sy < 0 ? back : front) || up(tx + sx, ty + sy) >= H) continue;
          const i = (row(sy < 0 ? ty * T - 3 : (ty + 1) * T + 3) * W + col(sx < 0 ? tx * T - 3 : (tx + 1) * T + 3)) * 4; if (src[i] + src[i + 1] + src[i + 2] > cr + cg + cb) { cr = src[i]; cg = src[i + 1]; cb = src[i + 2]; }
        }
        const yIn = row((ty + 1) * T + 2), yBack = row(ty * T - 3);
        const fy0 = row((ty + 1) * T - H), fyF = row((ty + 1) * T - F), fy1 = row((ty + 1) * T - (own && own[2] || 0));
        const ty0p = row(ty * T - H);
        // a doorway's top is one piece of wall: lit evenly, whatever shadow the door itself throws under it
        if (own && own[0] === WH) for (let x = x0; x < x1; x++) for (const [ok, yy] of [[front, yIn], [back, yBack]]) { const i = (yy * W + x) * 4; if (ok && src[i] + src[i + 1] + src[i + 2] > cr + cg + cb) { cr = src[i]; cg = src[i + 1]; cb = src[i + 2]; } }
        for (let x = x0; x < x1; x++) {
          const fi = (yIn * W + x) * 4, bi = (yBack * W + x) * 4;
          // top: brighter of the ground in front (if open) and behind (if open)
          let r = cr, gg = cg, b = cb;
          if (front && src[fi] + src[fi + 1] + src[fi + 2] > r + gg + b) { r = src[fi]; gg = src[fi + 1]; b = src[fi + 2]; }
          for (const [ok, i] of [[back, bi], [left, li], [right, ri]]) if (ok && src[i] + src[i + 1] + src[i + 2] > r + gg + b) { r = src[i]; gg = src[i + 1]; b = src[i + 2]; }
          if (!front && !back && !left && !right && !(cr + cg + cb)) continue;
          for (let y = ty0p; y < fy0; y++) { const k = (y * W + x) * 4; d[k] = r; d[k + 1] = gg; d[k + 2] = b; }
          if (front) for (let y = fyF; y < fy1; y++) { const k = (y * W + x) * 4; d[k] = src[fi]; d[k + 1] = src[fi + 1]; d[k + 2] = src[fi + 2]; }
        }
      }
    }
    /** light (0..1 per channel) at a world point, smoothly interpolated; reuses one small array */
    sample(wx, wy) {
      const d = this.data, o = this.out;
      if (!d) { o[0] = o[1] = o[2] = 1; return o; }
      const fx = Math.max(0, Math.min(this.cw - 1.001, (wx - this.ox) * this.res - 0.5)), fy = Math.max(0, Math.min(this.ch - 1.001, (wy - this.oy) * this.res - 0.5));
      const x = fx | 0, y = fy | 0, ax = fx - x, ay = fy - y, W = this.cw;
      const i00 = (y * W + x) * 4, i10 = i00 + 4, i01 = i00 + W * 4, i11 = i01 + 4;
      for (let k = 0; k < 3; k++) {
        const top = d[i00 + k] + (d[i10 + k] - d[i00 + k]) * ax, bot = d[i01 + k] + (d[i11 + k] - d[i01 + k]) * ax;
        o[k] = (top + (bot - top) * ay) / 255;
      }
      return o;
    }
    /** the brightest of a few points (a wall top is lit if any of its sides is) */
    sampleMax(pts) {
      let r = 0, gg = 0, b = 0;
      for (let k = 0; k < pts.length; k += 2) { const s = this.sample(pts[k], pts[k + 1]); if (s[0] + s[1] + s[2] > r + gg + b) { r = s[0]; gg = s[1]; b = s[2]; } }
      const o = this.out; o[0] = r; o[1] = gg; o[2] = b; return o;
    }
  }
  global.Lighting = Lighting;
  if (typeof document === 'undefined' && typeof global.postMessage === 'function' && typeof OffscreenCanvas !== 'undefined') {                    // (here we are the worker)
    let W = null, roofC = null; const K = new Map(); let q = null;
    global.onmessage = e => {
      const m = e.data; if (m.tile) {
        W = new Lighting({tile: m.tile, res: m.res, isSolid: (x, y) => { x -= q.X; y -= q.Y; return x >= 0 && y >= 0 && x < q.gw && q.C[y * q.gw + x] === 1; }, stands: (x, y) => { x -= q.X; y -= q.Y; const v = x >= 0 && y >= 0 && x < q.gw ? q.C[y * q.gw + x] : 0; return v > 1 ? q.kinds[v - 2] : null; },
          panels: (x, y, R, seg) => { const P = q.P; for (let k = 0; k < P.length; k += 4) if (Math.min(P[k], P[k + 2]) < x + R + 16 && Math.max(P[k], P[k + 2]) > x - R - 16 && Math.min(P[k + 1], P[k + 3]) < y + R + 16 && Math.max(P[k + 1], P[k + 3]) > y - R - 16) seg(P[k], P[k + 1], P[k + 2], P[k + 3]); }});
        W.bare = true; W.shade = (g, ox, oy, s, cw, ch) => { if (!roofC) return; g.save(); g.globalCompositeOperation = 'multiply'; g.imageSmoothingEnabled = true; g.drawImage(roofC, ox / m.tile, oy / m.tile, cw / s / m.tile, ch / s / m.tile, 0, 0, cw, ch); g.restore(); }; global.postMessage({ready: true}); return;
      }
      if (m.clear) { K.clear(); return; } if (m.drop) { K.delete(m.drop); return; }
      if (m.roof !== undefined) { if (!m.roof) { roofC = null; return; } const {v, w, h} = m.roof; roofC = new OffscreenCanvas(w, h); const g = roofC.getContext('2d', {willReadFrequently: true}), I = g.createImageData(w, h); for (let c = 0; c < w * h; c++) { I.data[c * 4] = I.data[c * 4 + 1] = v[c]; I.data[c * 4 + 2] = Math.min(255, v[c] + 8); I.data[c * 4 + 3] = 255; } g.putImageData(I, 0, 0); return; }
      q = m; W.lights.clear(); for (const L of m.S) { let o = K.get(L.id); if (!o) K.set(L.id, o = {cache: null}); Object.assign(o, L); W.lights.set(L.id, o); } W.ambient = m.a; W.wallH = m.wallH; W.render(m.camX, m.camY, m.w, m.h, m.t);
      const d = W.data.buffer, i = W.pic.bytes.buffer, b = d === i ? d.slice(0) : d; global.postMessage({gen: m.gen, ox: W.ox, oy: W.oy, cw: W.cw, ch: W.ch, data: b, img: i, drawn: W.stats.drawn, ms: W.stats.ms}, [b, i]);
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
