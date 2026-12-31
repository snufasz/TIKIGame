/* stains.js — paint that sticks to things: blood today, moss and dirt (and anything else) later.
 *
 * Everything lives in one RGBA "stain atlas" (CPU buffer, mirrored to a GPU texture / a canvas):
 *   entity slots  32 x 160  — one stain map per character, a 32x40 cell for each of its 4 views
 *                             (down, left, right, up), in the same layout as the sprite sheets
 *   wall slots    16 x 28   — one per stained wall tile: top face (16x16) above the front face (16x12)
 * A renderer draws a sprite normally, then lays the matching stain pixels over it, only where the sprite itself
 * has pixels, so stains never spill off a silhouette. Character stains are stored relative to the body (the
 * renderer shifts them by the frame's bob), so they ride along with the animation.
 * Slots are reused least-recently-painted first when the atlas is full.
 *
 *   const st = new Stains();
 *   const s = st.allocEntity(onEvict);          // onEvict(slot) is called if the slot is taken back later
 *   st.splatEntity(s, view, x, y, 'blood', power, silhouette);
 *   const w = st.wallSlot(tx, ty);  st.splatWall(w, 'front', x, y, 'blood', power, {drip: true});
 *   st.patchWall(w, 'moss');  st.smearEntity(s, 'dirt', silhouettes, {legs: true});
 *   st.splatGround(x, y, 'blood', power, put);  st.patchGround(x, y, 'moss', size, put)   // ground: put(x, y, r, g, b, a)
 *   for (const r of st.takeDirty()) upload(r.x, r.y, r.w, r.h);
 */
(function (global) {
  'use strict';
  const EW = 32, EH = 40, EVIEWS = 4, WW = 16, WTOP = 16, WFRONT = 18, WH = WTOP + WFRONT;   // WFRONT = the game's wall height

  // colours per stain type; blood dries darker at the edges, moss is mottled, dirt is dusty
  const TYPES = {
    blood: {cols: [[96, 10, 18], [122, 16, 26], [148, 26, 34], [74, 8, 14], [110, 12, 22]], alpha: [0.8, 1]},
    // the weather's: snow, sand and ash that stay lying on you, acid that eats in, and plain wet (only darker)
    snow: {cols: [[238, 243, 248], [223, 232, 241], [250, 252, 255]], alpha: [0.85, 1]},
    sand: {cols: [[216, 184, 124], [198, 162, 102], [171, 136, 80]], alpha: [0.75, 1]},
    ash: {cols: [[118, 113, 109], [92, 88, 85], [70, 67, 65]], alpha: [0.65, 0.95]},
    acid: {cols: [[150, 190, 50], [116, 150, 36], [84, 104, 30], [190, 226, 90]], alpha: [0.6, 0.95]},
    wet: {cols: [[14, 22, 36], [18, 28, 44]], alpha: [0.22, 0.36]},
    moss: {cols: [[58, 96, 40], [74, 118, 48], [92, 136, 56], [46, 78, 34], [104, 128, 52]], alpha: [0.55, 0.95]},
    scorch: {cols: [[24, 20, 17], [34, 28, 23], [16, 14, 13], [46, 37, 29], [28, 24, 22]], alpha: [0.3, 0.72]},
    dirt: {cols: [[84, 62, 40], [104, 80, 52], [70, 52, 34], [120, 94, 62]], alpha: [0.6, 0.92]},
    spore: {cols: [[126, 96, 168], [96, 124, 74], [158, 132, 196], [70, 92, 58], [182, 166, 210]], alpha: [0.7, 1]},
    // gore: the inside of a wound, and raw flesh around it / on a stump
    wound: {cols: [[52, 4, 10], [70, 8, 14], [40, 2, 6], [86, 10, 18]], alpha: [0.95, 1]},
    flesh: {cols: [[196, 84, 92], [172, 60, 70], [214, 118, 118], [150, 44, 56]], alpha: [0.9, 1]},
  };
  const CUT = 1;          // alpha 1/255 marks a pixel of the body that is gone (the shader discards it)

  class Stains {
    constructor(opts = {}) {
      this.W = opts.width || 2048; this.H = opts.height || 1024;
      this.buf = new Uint8ClampedArray(this.W * this.H * 4);
      // entity region on top, wall region below it
      this.eCols = Math.floor(this.W / EW); this.eRows = opts.entityRows || 4;
      this.eMax = this.eCols * this.eRows;
      this.wY0 = this.eRows * EH * EVIEWS;
      this.wCols = Math.floor(this.W / WW); this.wMax = this.wCols * Math.floor((this.H - this.wY0) / WH);
      this.eOwner = new Array(this.eMax).fill(null);   // evict callback per slot (null = free)
      this.eStamp = new Float64Array(this.eMax); this.ePinned = new Uint8Array(this.eMax); this.eVer = new Uint32Array(this.eMax);
      this.wTile = new Int32Array(this.wMax).fill(-1); this.wStamp = new Float64Array(this.wMax);
      this.runs = [];                                     // blood running down wall faces
      this.wallMap = new Map();                          // tile key -> wall slot
      this.dirty = []; this.clock = 0; this.version = 0;
      this.stats = {entities: 0, walls: 0, paints: 0};
      this.time = 0;                                      // seconds (update), for stains that wear off
      this.skin = new Map();                              // wall slot -> what the weather put there (its own pixels only)
      this.fade = new Map();                              // slot -> layers of a character whose splatter wears off
      this.fadeT = 0;
    }

    static get TYPES() { return TYPES; }
    static get CELL() { return {w: EW, h: EH, views: EVIEWS, wallW: WW, wallTop: WTOP, wallFront: WFRONT}; }

    clear() {
      for (let s = 0; s < this.eMax; s++) if (this.eOwner[s]) { const f = this.eOwner[s]; this.eOwner[s] = null; if (typeof f === 'function') f(s); }
      this.buf.fill(0); this.wTile.fill(-1); this.wallMap.clear(); this.runs.length = 0; this.ePinned.fill(0); for (let k = 0; k < this.eMax; k++) this.eVer[k]++;
      this.dirty.length = 0; this.dirty.push({x: 0, y: 0, w: this.W, h: this.H}); this.version++;
      this.stats.entities = 0; this.stats.walls = 0; this.fade.clear(); this.skin.clear();
    }

    // ------------------------------------------------------------------ splatter that wears off
    /** Let splatter on this character wear off over time (the player's). Its stain map is then kept as two layers:
     *  what stays (wounds, stumps, bandages) and what wears off (blood and mud splashed on: splatEntity,
     *  smearEntity). Splashed blood dries darker over `dry` seconds; each pixel of splatter lasts a random time in
     *  `blood` (or `other`) seconds and then dissolves, so a splash wears away bit by bit. */
    fadeEntity(s, o = {}) {
      if (s < 0) return;
      const n = EW * EH * EVIEWS, [ox, oy] = this.entityOrigin(s);
      const L = {s, ox, oy, perm: new Uint8ClampedArray(n * 4), film: new Uint8ClampedArray(n * 4), born: new Float32Array(n), life: new Float32Array(n),
        kind: new Uint8Array(n), live: 0, blood: o.blood || [35, 90], other: o.other || [45, 105], dry: o.dry || 25, melt: o.melt || 2.5, max: o.max || 620};
      for (let y = 0; y < EH * EVIEWS; y++) L.perm.set(this.buf.subarray(((oy + y) * this.W + ox) * 4, ((oy + y) * this.W + ox + EW) * 4), y * EW * 4);
      this.fade.set(s, L);
    }
    /** all that's on a character now, to go back to (sync.js: something shown before it was certain) */
    keepEntity(s) { const L = this.fade.get(s); return L ? {s, L, perm: L.perm.slice(), film: L.film.slice(), born: L.born.slice(), life: L.life.slice(), kind: L.kind.slice(), live: L.live} : null; }
    /** as it was then. False: the map is somebody else's by now */
    bringBack(q) { const L = q && this.fade.get(q.s); if (!L || L !== q.L) return false; L.perm = q.perm.slice(); L.film = q.film.slice(); L.born.set(q.born); L.life.set(q.life); L.kind.set(q.kind); L.live = q.live; this._compose(L); return true; }
    /** wash it all off (what's splashed on; wounds and bandages stay) */
    wash(s) { const L = this.fade.get(s); if (L) { L.film.fill(0); L.live = 0; this._compose(L); } }
    /** rain takes some of it off (k: 0..1 of what's there), all but the wet */
    rinse(s, k) { const L = this.fade.get(s); if (!L || !L.live) return; for (let p = 0; p < L.life.length; p++) if (L.film[p * 4 + 3] && L.kind[p] !== 3 && Math.random() < k) L.life[p] = Math.min(L.life[p], this.time - L.born[p] + Math.random() * L.melt); }
    /** how much splatter is on a fading character now (0 = clean) */
    splatterLeft(s) { const L = this.fade.get(s); return L ? L.live : 0; }
    _region(L, src) {             // the slot's pixels in the atlas <- src (a layer copy)
      for (let y = 0; y < EH * EVIEWS; y++) this.buf.set(src.subarray(y * EW * 4, (y + 1) * EW * 4), ((L.oy + y) * this.W + L.ox) * 4);
    }
    _grab(L) {
      const out = new Uint8ClampedArray(EW * EH * EVIEWS * 4);
      for (let y = 0; y < EH * EVIEWS; y++) out.set(this.buf.subarray(((L.oy + y) * this.W + L.ox) * 4, ((L.oy + y) * this.W + L.ox + EW) * 4), y * EW * 4);
      return out;
    }
    /** paint onto one layer: lay it out in the atlas on its own, paint, take it back, then show both again */
    _layerPaint(s, L, which, type, paint) {
      if (which === 'film') {
        const tmp = L.film.slice();
        for (let k = 3; k < tmp.length; k += 4) if (L.perm[k] === CUT) tmp[k] = CUT;     // nothing to splash on there
        this._region(L, tmp);
        paint();
        const after = this._grab(L), blood = type === 'blood' || type === undefined, span = blood ? L.blood : L.other;
        for (let p = 0, o = 0; p < after.length / 4; p++, o += 4) {
          if (after[o + 3] === CUT) { after[o + 3] = 0; continue; }
          if (after[o] === tmp[o] && after[o + 1] === tmp[o + 1] && after[o + 2] === tmp[o + 2] && after[o + 3] === tmp[o + 3]) continue;
          if (!L.film[o + 3]) L.live++;
          L.born[p] = this.time; L.life[p] = span[0] + Math.random() * (span[1] - span[0]); L.kind[p] = blood ? 1 : type === 'wet' ? 3 : 2;
        }
        L.film = after;
        // never so much of it that you can't make out who it is: over the limit, what's been there longest starts coming off
        if (L.live > L.max) { const cut = 1 - L.max / L.live; for (let p = 0; p < L.life.length; p++) if (L.film[p * 4 + 3] && Math.random() < cut * (this.time - L.born[p] > 1 ? 1.5 : 0.8)) L.life[p] = Math.min(L.life[p], this.time - L.born[p] + Math.random() * L.melt); }
      } else {
        this._region(L, L.perm);
        paint();
        const after = this._grab(L);
        for (let o = 0; o < after.length; o += 4) {
          if (after[o] === L.perm[o] && after[o + 1] === L.perm[o + 1] && after[o + 2] === L.perm[o + 2] && after[o + 3] === L.perm[o + 3]) continue;
          if (L.film[o + 3]) { L.film[o + 3] = 0; L.live--; }        // a wound or bandage covers the splatter there
        }
        L.perm = after;
      }
      this._compose(L);
    }
    /** what shows: the splatter (drying, wearing off) over what stays */
    _compose(L) {
      const P = L.perm, F = L.film, out = new Uint8ClampedArray(P.length), t = this.time;
      let live = 0;
      for (let p = 0, o = 0; o < P.length; p++, o += 4) {
        if (P[o + 3] === CUT) { out[o + 3] = CUT; continue; }
        let fa = F[o + 3] / 255, r = F[o], g = F[o + 1], b = F[o + 2];
        if (fa > 0) {
          const age = t - L.born[p], left = L.life[p] - age;
          if (left <= 0) { F[o + 3] = 0; fa = 0; }
          else {
            live++;
            if (left < L.melt) fa *= Math.ceil(left / L.melt * 3) / 3;   // dissolves in a few steps (pixel-art fade)
            if (L.kind[p] === 1) { const d = Math.min(1, age / L.dry) * 0.55; r = r * (1 - d) + 58 * d; g = g * (1 - d) + 20 * d; b = b * (1 - d) + 16 * d; }   // dries brown-dark
          }
        }
        const pa = P[o + 3] / 255, na = fa + pa * (1 - fa);
        if (na <= 0) continue;
        out[o] = (r * fa + P[o] * pa * (1 - fa)) / na; out[o + 1] = (g * fa + P[o + 1] * pa * (1 - fa)) / na; out[o + 2] = (b * fa + P[o + 2] * pa * (1 - fa)) / na;
        out[o + 3] = na * 255;
      }
      L.live = live;
      this._region(L, out); this._mark(L.ox, L.oy, EW, EH * EVIEWS); this.eVer[L.s]++;   // (cached stained frames redraw)
    }

    // ------------------------------------------------------------------ slots
    entityOrigin(s) { return [(s % this.eCols) * EW, Math.floor(s / this.eCols) * EH * EVIEWS]; }
    ex(s) { return (s % this.eCols) * EW; }                      // same, without making an array (hot paths)
    ey(s) { return Math.floor(s / this.eCols) * EH * EVIEWS; }
    wallOrigin(s) { return [(s % this.wCols) * WW, this.wY0 + Math.floor(s / this.wCols) * WH]; }

    /** a fresh entity stain map; onEvict(slot) runs if the slot is later reused for someone else */
    allocEntity(onEvict) {
      let s = this.eOwner.indexOf(null);
      if (s < 0) {   // full: take back the least recently painted one
        s = -1; for (let k = 0; k < this.eMax; k++) if (!this.ePinned[k] && (s < 0 || this.eStamp[k] < this.eStamp[s])) s = k;
        if (s < 0) return -1;
        const f = this.eOwner[s]; if (typeof f === 'function') f(s);
      } else this.stats.entities++;
      this.fade.delete(s); this.eOwner[s] = onEvict || true; this.eStamp[s] = ++this.clock; this.eVer[s]++;
      const [x, y] = this.entityOrigin(s); this._clearRect(x, y, EW, EH * EVIEWS);
      return s;
    }
    freeEntity(s) {
      if (s < 0 || !this.eOwner[s]) return;
      this.fade.delete(s); this.eOwner[s] = null; this.ePinned[s] = 0; this.stats.entities--;
    }
    /** never reuse this slot for anyone else (the player's) */
    pin(s) { if (s >= 0) this.ePinned[s] = 1; }
    /** keep the eviction callback pointing at the right owner after it moved (e.g. a swap-remove) */
    rebindEntity(s, onEvict) { if (s >= 0 && this.eOwner[s]) this.eOwner[s] = onEvict || true; }

    /** stain slot of wall tile (tx, ty), allocated on first use */
    wallSlot(tx, ty, create = true) {
      const key = ty * 65536 + tx;
      let s = this.wallMap.get(key);
      if (s !== undefined || !create) return s === undefined ? -1 : s;
      s = this.wTile.indexOf(-1);
      if (s < 0) {
        s = 0; for (let k = 1; k < this.wMax; k++) if (this.wStamp[k] < this.wStamp[s]) s = k;
        this.wallMap.delete(this.wTile[s]);
      } else this.stats.walls++;
      this.skin.delete(s); this.wTile[s] = key; this.wallMap.set(key, s); this.wStamp[s] = ++this.clock;
      const [x, y] = this.wallOrigin(s); this._clearRect(x, y, WW, WH);
      return s;
    }

    // ------------------------------------------------------------------ painting
    /** blood spatter on a character: a blob with droplets around it, in view `view` (0 down, 1 left, 2 right,
     *  3 up) at body pixel (x, y); `mask` (Uint8Array 32x40, 1 = body) keeps paint on the silhouette */
    splatEntity(s, view, x, y, type = 'blood', power = 1, mask = null) {
      if (s < 0) return;
      const [ox, oy] = this.entityOrigin(s);
      this.eStamp[s] = ++this.clock; this.eVer[s]++;
      const T = TYPES[type] || TYPES.blood, r = 0.9 + power * 1.1;
      const keep = (px, py) => px >= 0 && py >= 0 && px < EW && py < EH && (!mask || mask[py * EW + px]);
      this._blob(ox, oy + view * EH, x, y, r, T, keep);
      const drops = 1 + Math.floor(Math.random() * (2 + power * 3));
      for (let k = 0; k < drops; k++) {
        const a = Math.random() * Math.PI * 2, d = r + 1 + Math.random() * (2 + power * 3);
        this._blob(ox, oy + view * EH, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, 0.5 + Math.random() * 0.4, T, keep);
      }
      // a short run downwards on the body
      if (type === 'blood' && Math.random() < 0.5) this._drip(ox, oy + view * EH, Math.round(x), Math.round(y + r), 1 + Math.floor(Math.random() * 3), T, keep);
      this._mark(ox, oy + view * EH, EW, EH);
    }

    /** a wound: a dark hole with raw flesh around it and blood running down, in one view at body pixel (x, y) */
    woundEntity(s, view, x, y, power = 1, mask = null) {
      if (s < 0) return;
      const [ox, oy] = this.entityOrigin(s), by = oy + view * EH;
      this.eStamp[s] = ++this.clock; this.eVer[s]++;
      const keep = (px, py) => px >= 0 && py >= 0 && px < EW && py < EH && (!mask || mask[py * EW + px]);
      const r = 0.7 + power * 0.9;
      this._blob(ox, by, x, y, r + 1.2, TYPES.blood, keep);
      this._blob(ox, by, x, y, r + 0.5, TYPES.flesh, keep);
      this._blob(ox, by, x, y, r * 0.6, TYPES.wound, keep);
      for (let k = 0; k < 1 + power * 2; k++) this._drip(ox, by, Math.round(x + (Math.random() - 0.5) * r * 2), Math.round(y + r), 2 + Math.floor(Math.random() * 4), TYPES.blood, keep);
      this._mark(ox, by, EW, EH);
    }
    /** cut a part off: every pixel of it in the reference pose becomes a hole, the edge around becomes a raw stump.
     *  maps[v] = part codes per pixel (one char each, 32x40) for view v; codes[v] = the char to cut in that view */
    cutEntity(s, maps, codes) {
      if (s < 0) return;
      const [ox, oy] = this.entityOrigin(s), b = this.buf;
      this.eStamp[s] = ++this.clock; this.eVer[s]++;
      for (let v = 0; v < EVIEWS; v++) {
        const m = maps[v], code = codes[v], by = oy + v * EH;
        if (!m || !code) continue;
        const isCut = (x, y) => x >= 0 && y >= 0 && x < EW && y < EH && m[y * EW + x] === code;
        for (let y = 0; y < EH; y++) for (let x = 0; x < EW; x++) {
          const i = y * EW + x, o = ((by + y) * this.W + ox + x) * 4;
          if (m[i] === code) { b[o] = b[o + 1] = b[o + 2] = 0; b[o + 3] = CUT; continue; }
          if (m[i] === '.') continue;
          // the stump: body pixels next to the hole
          let near = 0;
          for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (isCut(x + dx, y + dy)) near = Math.max(near, 3 - Math.max(Math.abs(dx), Math.abs(dy)));
          if (near >= 2) this._put(ox + x, by + y, near === 2 ? TYPES.flesh : TYPES.wound, 0.1);
          else if (near === 1 && Math.random() < 0.7) this._put(ox + x, by + y, TYPES.blood, 0.3);
        }
        this._mark(ox, by, EW, EH);
      }
    }

    /** one spot of a crack in the front of a wall: black, its lower edge catching the light */
    crackAt(s, x, y, w = 1) {
      const [ox, oy0] = this.wallOrigin(s), oy = oy0 + WTOP, b = this.buf, put = (px, py, r, g, l, a) => { if (px < 0 || py < 0 || px >= WW || py >= WFRONT) return; const o = ((oy + py) * this.W + ox + px) * 4; if (a < 200 && b[o + 3] > 200) return; b[o] = r; b[o + 1] = g; b[o + 2] = l; b[o + 3] = a; };
      for (let j = 0; j < w; j++) put(x, y + j, 14, 13, 14, 245); put(x, y + w, 214, 208, 196, 90); this._mark(ox, oy, WW, WFRONT);
    }

    /** a bullet hole in a wall face: a dark pit with chipped, lighter stone round it (an exit hole is a bigger crater) */
    holeWall(s, face, x, y, exit = false) {
      if (s < 0) return;
      const [ox, oy0] = this.wallOrigin(s), oy = face === 'front' ? oy0 + WTOP : oy0, h = face === 'front' ? WFRONT : WTOP;
      this.wStamp[s] = ++this.clock;
      const b = this.buf, put = (px, py, c, a) => {
        if (px < 0 || py < 0 || px >= WW || py >= h) return;
        const o = ((oy + py) * this.W + ox + px) * 4, ea = b[o + 3] / 255, na = a + ea * (1 - a);
        for (let k = 0; k < 3; k++) b[o + k] = (c[k] * a + b[o + k] * ea * (1 - a)) / (na || 1);
        b[o + 3] = na * 255;
      };
      const pit = [[24, 22, 20], [38, 34, 30]], rim = [[222, 214, 192], [198, 188, 164]];
      put(x, y, pit[0], 1);
      if (exit || Math.random() < 0.5) put(x + (Math.random() < 0.5 ? 1 : -1), y, pit[1], 0.9);
      if (exit) { put(x, y + 1, pit[1], 0.9); put(x, y - 1, pit[1], 0.8); }
      const n = exit ? 6 : 3;
      for (let k = 0; k < n; k++) { const a = Math.random() * Math.PI * 2, r = exit ? 2 : 1 + Math.random(); put(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), rim[k & 1], 0.55); }
      this._mark(ox, oy, WW, h);
    }

    /** a bandage wrapped round one body part, in every view: a band of cloth across that part at height rel (0 = top
     *  of the part, 1 = bottom), drawn over whatever is there (wounds, blood). maps / codes as for cutEntity.
     *  seep: a spot of blood soaking through the middle. */
    bandageEntity(s, maps, codes, rel = 0.5, rows = 3, seep = false) {
      if (s < 0) return;
      const [ox, oy] = this.entityOrigin(s), b = this.buf;
      this.eStamp[s] = ++this.clock; this.eVer[s]++;
      const C = [[203, 194, 172], [241, 236, 223], [226, 219, 202], [192, 182, 160]];   // edge, light, mid, shade
      for (let v = 0; v < EVIEWS; v++) {
        const m = maps[v], code = codes[v], by = oy + v * EH;
        if (!m || !code) continue;
        let y0 = EH, y1 = -1;
        for (let k = 0; k < EW * EH; k++) if (m[k] === code) { const y = (k / EW) | 0; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        if (y1 < 0) continue;
        const n = Math.min(rows, y1 - y0 + 1);
        let top = Math.round(y0 + rel * (y1 - y0) - (n - 1) / 2);
        top = Math.max(y0, Math.min(y1 - n + 1, top));
        let xs = [];
        for (let r = 0; r < n; r++) {
          const y = top + r;
          for (let x = 0; x < EW; x++) {
            if (m[y * EW + x] !== code) continue;
            // cloth: lighter in the middle, darker edges, a faint diagonal wrap line
            let c = r === 0 || r === n - 1 ? C[0] : C[1];
            if (r > 0 && r < n - 1 && (x + y + r) % 3 === 0) c = C[2];
            if (n > 2 && r === n - 1) c = C[3];
            const o = ((by + y) * this.W + ox + x) * 4;
            b[o] = c[0]; b[o + 1] = c[1]; b[o + 2] = c[2]; b[o + 3] = 255;
            if (r === (n >> 1)) xs.push([x, y]);
          }
        }
        if (seep && xs.length) {                                         // blood coming through at the wound
          const [x, y] = xs[(xs.length / 2) | 0], o = ((by + y) * this.W + ox + x) * 4;
          b[o] = 168; b[o + 1] = 70; b[o + 2] = 62; b[o + 3] = 255;
          if (xs.length > 3) { const [x2, y2] = xs[((xs.length / 2) | 0) - 1], o2 = ((by + y2) * this.W + ox + x2) * 4; b[o2] = 190; b[o2 + 1] = 110; b[o2 + 2] = 98; b[o2 + 3] = 255; }
        }
        this._mark(ox, by, EW, EH);
      }
    }

    /** smudges over a character, e.g. mud: in every view, mostly low on the body when legs is set */
    smearEntity(s, type, masks, opts = {}) {
      if (s < 0) return;
      const [ox, oy] = this.entityOrigin(s), T = TYPES[type] || TYPES.dirt;
      this.eStamp[s] = ++this.clock; this.eVer[s]++;
      for (let v = 0; v < EVIEWS; v++) {
        const m = masks && masks[v], pts = [];
        if (m) for (let i = 0; i < EW * EH; i++) if (m[i] && (!opts.legs || i / EW > EH * 0.62) && (!opts.up || i < EW || !m[i - EW] || i >= EW * 2 && !m[i - EW * 2])) pts.push(i);         // (up: only what lies open to the sky, head and shoulders)
        const keep = (px, py) => px >= 0 && py >= 0 && px < EW && py < EH && (!m || m[py * EW + px]);
        const n = opts.count || 6;
        for (let k = 0; k < n && pts.length; k++) {
          const p = pts[Math.floor(Math.random() * pts.length)];
          this._blob(ox, oy + v * EH, p % EW, Math.floor(p / EW), 1 + Math.random() * 1.6, T, keep);
        }
        this._mark(ox, oy + v * EH, EW, EH);
      }
    }

    /** spatter on a wall: face 'front' (16x12, y 0 = top edge) or 'top' (16x16); drips run down the front */
    splatWall(s, face, x, y, type = 'blood', power = 1, opts = {}) {
      if (s < 0) return;
      const [ox, oy0] = this.wallOrigin(s), oy = face === 'front' ? oy0 + WTOP : oy0, h = face === 'front' ? WFRONT : WTOP;
      this.wStamp[s] = ++this.clock;
      const T = TYPES[type] || TYPES.blood, r = 0.8 + power * 1.2;
      const keep = (px, py) => px >= 0 && py >= 0 && px < WW && py < h;
      this._blob(ox, oy, x, y, r, T, keep);
      const drops = 2 + Math.floor(Math.random() * (2 + power * 4));
      for (let k = 0; k < drops; k++) {
        const a = Math.random() * Math.PI * 2, d = r + 1 + Math.random() * (2 + power * 4);
        this._blob(ox, oy, x + Math.cos(a) * d, y + Math.sin(a) * d * (face === 'front' ? 0.7 : 1), 0.4 + Math.random() * 0.5, T, keep);
      }
      if (face === 'front' && opts.drip !== false && type === 'blood') {
        // runs: blood that slides down the face over the next second or two, a pixel at a time (see update)
        const n = 1 + Math.floor(Math.random() * (1 + power * 1.5));
        for (let k = 0; k < n; k++) this.runs.push({ox, oy, x: Math.round(x + (Math.random() - 0.5) * r * 2), y: Math.round(y + r * 0.5), k: 0,
          len: 3 + Math.floor(Math.random() * (4 + power * 5)), T, keep, t: -Math.random() * 0.3, step: 0.06 + Math.random() * 0.08, s});
      }
      this._mark(ox, oy0, WW, WH);
    }

    /** the weather's layer on a wall tile, painted as a whole: f(x, y) gives [r, g, b, a 0..1] or null (x 0..15; y 0..15 the top, then the face). Blood, holes and moss stay as they are, over it */
    skinWall(s, f) {
      if (s < 0) return; const [ox, oy] = this.wallOrigin(s), b = this.buf, n = WW * WH; let M = this.skin.get(s), left = 0, own = 0; if (!M) { if (!f) return; this.skin.set(s, M = new Uint8Array(n * 4)); }
      for (let y = 0; y < WH; y++) for (let x = 0; x < WW; x++) { const o = ((oy + y) * this.W + ox + x) * 4, m = (y * WW + x) * 4; if (b[o + 3] && (b[o] !== M[m] || b[o + 1] !== M[m + 1] || b[o + 2] !== M[m + 2] || b[o + 3] !== M[m + 3])) { own++; continue; } const c = f && f(x, y); if (c) { left++; b[o] = M[m] = c[0]; b[o + 1] = M[m + 1] = c[1]; b[o + 2] = M[m + 2] = c[2]; b[o + 3] = M[m + 3] = Math.max(2, Math.min(255, Math.round(c[3] * 255))); } else b[o + 3] = M[m + 3] = 0; }
      if (!f || !left) { this.skin.delete(s); if (!own) { this.wallMap.delete(this.wTile[s]); this.wTile[s] = -1; this.stats.walls--; } } this._mark(ox, oy, WW, WH);
    }
    /** take the weather off the n walls that have had it longest */
    dropSkins(n) { for (const s of [...this.skin.keys()].sort((a, b) => this.wStamp[a] - this.wStamp[b]).slice(0, n)) this.skinWall(s, null); }
    unskin() { this.dropSkins(1e9); }

    /** growth over a wall tile: moss creeps up from the foot of the front face and along the top's edges */
    patchWall(s, type = 'moss', amount = 1) {
      if (s < 0) return;
      const [ox, oy] = this.wallOrigin(s), T = TYPES[type] || TYPES.moss;
      this.wStamp[s] = ++this.clock;
      const keepF = (px, py) => px >= 0 && py >= 0 && px < WW && py < WFRONT;
      const keepT = (px, py) => px >= 0 && py >= 0 && px < WW && py < WTOP;
      const n = Math.round(4 + amount * 6);
      for (let k = 0; k < n; k++) {
        const x = Math.random() * WW, y = WFRONT - 1 - Math.pow(Math.random(), 2) * WFRONT * 0.8;
        this._blob(ox, oy + WTOP, x, y, 0.6 + Math.random() * 1.2, T, keepF);
      }
      for (let k = 0; k < Math.round(n * 0.6); k++) {
        const edge = Math.floor(Math.random() * 4), t = Math.random() * WW, d = Math.pow(Math.random(), 2) * 4;
        const x = edge === 0 ? t : edge === 1 ? t : edge === 2 ? d : WW - 1 - d, y = edge === 0 ? d : edge === 1 ? WTOP - 1 - d : t;
        this._blob(ox, oy, x, y, 0.5 + Math.random() * 1, T, keepT);
      }
      this._mark(ox, oy, WW, WH);
    }

    // ------------------------------------------------------------------ ground
    // The ground is one big picture owned by the game, so ground stains are painted straight into it through
    // put(x, y, r, g, b, a) (a 0..1). Same materials, same shapes, just bigger and flatter.
    splatGround(x, y, type = 'blood', power = 1, put) {
      const T = TYPES[type] || TYPES.blood, r = 1.2 + power * 1.6;
      this._blobTo(x, y, r, T, put, 0.75);
      const drops = 2 + Math.floor(Math.random() * (2 + power * 4));
      for (let k = 0; k < drops; k++) {
        const a = Math.random() * Math.PI * 2, d = r + 1 + Math.random() * (3 + power * 5);
        this._blobTo(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7, 0.5 + Math.random() * 0.7, T, put, 0.75);
      }
      this.stats.paints++;
    }
    patchGround(x, y, type = 'moss', size = 6, put) {
      const T = TYPES[type] || TYPES.moss, n = Math.round(size * 1.5);
      for (let k = 0; k < n; k++) {
        const a = Math.random() * Math.PI * 2, d = Math.pow(Math.random(), 0.7) * size;
        this._blobTo(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7, 0.6 + Math.random() * 1.3, T, put, 0.85);
      }
      this.stats.paints++;
    }
    _blobTo(cx, cy, r, T, put, alphaScale) {
      const x0 = Math.floor(cx - r - 1), x1 = Math.ceil(cx + r + 1), y0 = Math.floor(cy - r - 1), y1 = Math.ceil(cy + r + 1);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x + 0.5 - cx, (y + 0.5 - cy) / 0.8) + (Math.random() - 0.5) * 0.7;
        if (d > r) continue;
        const c = T.cols[Math.floor(Math.random() * T.cols.length)], edge = d / Math.max(0.5, r), dark = 1 - edge * 0.18;
        const a = (T.alpha[0] + (T.alpha[1] - T.alpha[0]) * Math.random()) * (1 - edge * 0.35) * alphaScale;
        put(x, y, c[0] * dark, c[1] * dark, c[2] * dark, a);
      }
    }

    // ------------------------------------------------------------------ internals
    _blob(bx, by, cx, cy, r, T, keep) {
      const x0 = Math.floor(cx - r - 1), x1 = Math.ceil(cx + r + 1), y0 = Math.floor(cy - r - 1), y1 = Math.ceil(cy + r + 1);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy) + (Math.random() - 0.5) * 0.7;   // ragged edge
        if (d > r || !keep(x, y)) continue;
        this._put(bx + x, by + y, T, d / Math.max(0.5, r));
      }
    }
    _drip(bx, by, x, y, len, T, keep) {
      for (let k = 0; k < len; k++) {
        if (!keep(x, y + k)) break;
        this._put(bx + x, by + y + k, T, 0.3 + k / len * 0.6);
      }
    }
    /** move the blood runs on the walls down a pixel when it's time, and let splatter dry and wear off (call every frame) */
    update(dt) {
      this.time += dt;
      if ((this.fadeT -= dt) <= 0) { this.fadeT = 0.25; for (const L of this.fade.values()) if (L.live > 0) this._compose(L); }
      for (let i = this.runs.length - 1; i >= 0; i--) {
        const R = this.runs[i];
        R.t += dt;
        while (R.t >= R.step && R.k < R.len) {
          R.t -= R.step; R.step *= 1.12;                // it slows as it thins out
          if (!R.keep(R.x, R.y + R.k)) { R.k = R.len; break; }
          this._put(R.ox + R.x, R.oy + R.y + R.k, R.T, 0.25 + R.k / R.len * 0.6);
          R.k++; this._mark(R.ox, R.oy, WW, WFRONT); this.wStamp[R.s] = ++this.clock;
        }
        if (R.k >= R.len) this.runs.splice(i, 1);
      }
    }
    /** blend one stain pixel over what's there (edge = 0 centre ... 1 rim: rims are thinner and darker) */
    _put(px, py, T, edge) {
      if (px < 0 || py < 0 || px >= this.W || py >= this.H) return;
      const c = T.cols[Math.floor(Math.random() * T.cols.length)], o = (py * this.W + px) * 4, b = this.buf;
      if (b[o + 3] === CUT) return;                       // nothing left there to paint on
      const a = (T.alpha[0] + (T.alpha[1] - T.alpha[0]) * Math.random()) * (1 - edge * 0.35);
      const dark = 1 - edge * 0.18, ea = b[o + 3] / 255, na = a + ea * (1 - a);
      for (let k = 0; k < 3; k++) b[o + k] = (c[k] * dark * a + b[o + k] * ea * (1 - a)) / (na || 1);
      b[o + 3] = na * 255;
      this.stats.paints++;
    }
    _clearRect(x, y, w, h) {
      for (let yy = y; yy < y + h; yy++) this.buf.fill(0, (yy * this.W + x) * 4, (yy * this.W + x + w) * 4);
      this._mark(x, y, w, h);
    }
    _mark(x, y, w, h) {
      // merge with the last rect when it is the same region (several paints in one frame)
      const last = this.dirty[this.dirty.length - 1];
      if (last && last.x === x && last.y === y && last.w === w && last.h === h) return;
      this.dirty.push({x, y, w, h}); this.version++;
    }
    /** regions changed since the last call (for texture / canvas uploads) */
    takeDirty() { const d = this.dirty; this.dirty = []; return d; }
    /** a copy of one region as ImageData-ready bytes */
    region(x, y, w, h) {
      const out = new Uint8ClampedArray(w * h * 4);
      for (let yy = 0; yy < h; yy++) out.set(this.buf.subarray(((y + yy) * this.W + x) * 4, ((y + yy) * this.W + x + w) * 4), yy * w * 4);
      return out;
    }
  }

  // paints on a fading character go to the right layer: splashes wear off, wounds / stumps / bandages stay
  for (const [name, which] of [['splatEntity', 'film'], ['smearEntity', 'film'], ['woundEntity', 'perm'], ['cutEntity', 'perm'], ['bandageEntity', 'perm']]) {
    const f = Stains.prototype[name];
    Stains.prototype[name] = function (s, ...a) {
      const L = s >= 0 && this.fade.get(s);
      if (!L) return f.call(this, s, ...a);
      const type = name === 'splatEntity' ? a[3] : name === 'smearEntity' ? a[0] : undefined;
      let r; this._layerPaint(s, L, which, type, () => { r = f.call(this, s, ...a); });
      return r;
    };
  }
  global.Stains = Stains;
})(typeof window !== 'undefined' ? window : globalThis);
