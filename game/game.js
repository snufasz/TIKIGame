/* game.js — movement test + horde stress test. Uses movement.js (shared rules), maps.js, horde.js, particles.js, sprites.js. */
(function () {
  'use strict';
  const S = window.SPRITES, M = window.MOVE;
  // several computers, one world (sync.js). Alone, all of these say yes and do nothing
  const NET = window.Sync ? window.Sync.create() : {role: '', replay: false, on: () => false, may: () => true, mayZ: () => true, owned: () => true, who: () => null, by: (w, f) => f(), world: f => f(), zed: f => f(), hit: (w, tag, f) => f(), clawed: () => false, spot: () => null, push() {}, paint() {}, follow() {}, did() {}, tell() {}, hurt() {}, wound() {}, sever() {}, fell() {}, took() {}, step() {}, bind() {}};
  const TRT = window.Traits || null, CV0 = TRT ? TRT.BASE : new Proxy({}, {get: (_, k) => k === 'mend' ? 0 : 1});
  /** characteristics (traits.js, traitfx.js): numbers and special things of whoever it is. Without them: nothing changes */
  let CH = {cv: () => CV0, cf: () => false, step() {}, clear() {}, did() {}, by() {}, on: () => false, gun: (w, g) => g, free: () => false, pointBlank: () => 1, might: () => 1, handHit() {}, swing: () => 1, breath: () => 1, slips: () => false, take: () => 1, notYet: () => false, med: d => d, used: () => false, noise: () => 1, seen: (w, r) => r, reveal() {}, live: () => false, chips: () => [], gear() {}, canOrder: () => false, onMap: () => [], vitals: () => [], far: () => false, orders: [], ways: [], heard() {}, share() {}, waysFrom() {}, state: () => ({})};
  const cv = w => CH.cv(w), cf = (w, k) => CH.cf(w, k);
  const MOD = window.Mods, hpOff = (i, d) => { horde.lastD = d; if (MOD.key && (horde.kind[i] !== 1 || MOD.key === 'glass')) d *= MOD.v.zHurt; if (horde.kind[i] === 1) { d /= horde.tough[i]; if (NET.role) { if (!NET.hp(i, d)) return false; } else horde.hp[i] -= d; horde.hp[i] = Math.max(1, horde.hp[i]); kans.hurt(i, d); return true; } if (horde.kind[i]) d /= horde.tough[i]; if (NET.role) return NET.hp(i, d); horde.hp[i] -= d; return true; };
  let VW = 480, VH = 270; const VIEW = [VW, VH];                  // how much of the world is in the picture: 480x270 at 4x is exactly 1920x1080, layout() makes it as much as fills the window
  const TILE = 16, WALL_H = 18;
  const rng = window.MAPS.rng;

  // ---------------------------------------------------------------- world (rebuilt on map change)
  let MAP, MW, MH, WW, WH, solid, sand, torches;
  const at = (tx, ty) => tx < 0 || ty < 0 || tx >= MW || ty >= MH ? 1 : solid[ty * MW + tx];
  // tiles: 1 wall, 2 window, 3 a shut door (doors.js). `at` is any of them; these are only some of them
  const wallAt = (tx, ty) => tx < 0 || ty < 0 || tx >= MW || ty >= MH || solid[ty * MW + tx] === 1;
  const fixedAt = (tx, ty) => tx < 0 || ty < 0 || tx >= MW || ty >= MH || solid[ty * MW + tx] === 1 || solid[ty * MW + tx] === 2;
  function sandAt(px, py) {
    const fx = px / TILE - 0.5, fy = py / TILE - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0;
    const g = (x, y) => (x < 0 || y < 0 || x >= MW || y >= MH) ? 0 : sand[y * MW + x];
    return (g(x0, y0) * (1 - ax) + g(x0 + 1, y0) * ax) * (1 - ay) + (g(x0, y0 + 1) * (1 - ax) + g(x0 + 1, y0 + 1) * ax) * ay;
  }

  // ---------------------------------------------------------------- art generated in code
  function hex(c) { const n = parseInt(c.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  const FLOOR_ART = [null, ['#8b8e8c', '#828583', '#979a97', '#6c6f6e'], ['#96683a', '#8a5d33', '#a47443', '#5e3d20'], ['#8c2f38', '#7f2932', '#c08a4a', '#5a1c24'],
    ['#7d8891', '#727d86', '#aab4bb', '#525b63'], ['#5b4029', '#523924', '#674a30', '#7a5a3b']].map(p => p && p.map(hex));
  const floorAt = (x, y) => MAP.floor ? MAP.floor[Math.floor(y / TILE) * MW + Math.floor(x / TILE)] || 0 : 0;
  const FLOOR_STEP = [null, 'concretestep', 'woodstep', 'carpetstep', 'metalstep', 'mudstep'], CT = window.City;
  const FLOOR_DUST = [null, ['#a9aca9', '#8b8e8c'], ['#b98a56', '#8a5d33'], ['#a3545c', '#8c2f38'], ['#c2cbd1', '#8d98a0'], ['#5b4029', '#46301e']];
  // the city's floors (city.js): the drawn ones in props.js, then road, pavement, path and car park
  if (CT && window.PROPS) { const D1 = {wood: 2, concrete: 1, plastic: 1, metal: 4, carpet: 3, grass: 5, mud: 5}; window.PROPS.floors.list.forEach((f, i) => { FLOOR_STEP[CT.FLOOR0 + i] = f.snd === 'grass' ? 'grassstep' : FLOOR_STEP[D1[f.snd] || 1]; FLOOR_DUST[CT.FLOOR0 + i] = FLOOR_DUST[D1[f.snd] || 1]; }); FLOOR_STEP[CT.WATER] = 'mudstep'; FLOOR_DUST[CT.WATER] = ['#c9e2e2', '#7fb4c6', '#4d93a8']; FLOOR_STEP[CT.SAND] = FLOOR_STEP[5]; FLOOR_DUST[CT.SAND] = ['#d9c28c', '#c5a971']; for (const f of [CT.ROAD, CT.WALK, CT.PATH, CT.LOT, CT.BRIDGE]) { FLOOR_STEP[f] = 'concretestep'; FLOOR_DUST[f] = FLOOR_DUST[1]; } }
  /** in water there? It slows down whatever is in it: people, zombies, things, bodies */
  const WADE = 0.45, wetAt = (x, y) => !!MAP.field && floorAt(x, y) === CT.WATER;
  /** how far somebody standing there is in it, in pixels up his legs (0: dry) */
  const wetDeep = (x, y) => { if (!wetAt(x, y)) return 0; const a = MAP.field.A[Math.floor(y / TILE) * MW + Math.floor(x / TILE)]; return a < 0.8 ? 3 : a < 1.8 ? 5 : 7; };
  const skinAt = (tx, ty) => MAP.skin && tx >= 0 && ty >= 0 && tx < MW && ty < MH ? MAP.skin[ty * MW + tx] : 0, skinFAt = (tx, ty) => MAP.skin && tx >= 0 && ty >= 0 && tx < MW && ty < MH ? MAP.skinF[ty * MW + tx] : 0;
  function makeGround() {
    const c = document.createElement('canvas'); c.width = WW; c.height = WH;
    const g = c.getContext('2d'), img = g.createImageData(WW, WH), d = img.data, r = rng(99);
    const GR = ['#4a7a39', '#527f3e', '#45712f', '#5e8c45'].map(hex), SA = ['#c8ae6c', '#bda265', '#d2b977', '#b0955a'].map(hex);
    const noise = new Float32Array(MW * MH).map(() => r());
    for (let y = 0; y < WH; y++) for (let x = 0; x < WW; x++) {
      const s = sandAt(x, y) + (noise[((y >> 3) % MH) * MW + ((x >> 3) % MW)] - 0.5) * 0.3 - 0.08;
      const v = r(), pal = s > 0.5 ? SA : GR, c3 = pal[v < 0.62 ? 0 : v < 0.8 ? 1 : v < 0.94 ? 2 : 3];
      const i = (y * WW + x) * 4; d[i] = c3[0]; d[i + 1] = c3[1]; d[i + 2] = c3[2]; d[i + 3] = 255;
    }
    // laid floors
    for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) {
      const f = MAP.floor ? MAP.floor[ty * MW + tx] : 0; if (!f) continue;
      const same = (x, y) => MAP.floor[y * MW + x] === f, P = FLOOR_ART[f];
      for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
        const X = tx * TILE + x, Y = ty * TILE + y, edge = (x === 0 && !same(tx - 1, ty)) || (x === 15 && !same(tx + 1, ty)) || (y === 0 && !same(tx, ty - 1)) || (y === 15 && !same(tx, ty + 1)), v = r();
        let k = v < 0.7 ? 0 : v < 0.88 ? 1 : 2;
        if (f === 1) { if (x === 15 || y === 15) k = 3; }                                                       // slabs
        else if (f === 2) { const row = Y >> 2; k = Y % 4 === 3 || (X + row * 13) % 24 === 0 ? 3 : (row * 7 % 3 === 0 ? 1 : 0) + (v > 0.93 ? 1 : 0); }     // planks
        else if (f === 3) { k = (x + y) % 8 === 0 || (x - y + 16) % 8 === 0 ? 2 : (X + Y) & 1 ? 0 : 1; }         // woven diamonds
        else if (f === 4) { const a = X % 8, b = Y % 8; k = x === 15 || y === 15 ? 3 : (a > 0 && a < 4 && b === 4 - a) || (a > 4 && b === a) ? 2 : v > 0.95 ? 1 : 0; }  // tread plate
        else if (v > 0.965) k = 3;                                                                                // mud
        if (edge && f !== 5) k = 3; if (edge && f === 5 && v < 0.5) continue;
        const c3 = P[k], i = (Y * WW + X) * 4; d[i] = c3[0]; d[i + 1] = c3[1]; d[i + 2] = c3[2];
      }
    }
    wallShadows(d);
    g.putImageData(img, 0, 0);
    const laid = (x, y) => MAP.floor && MAP.floor[Math.floor(y / TILE) * MW + Math.floor(x / TILE)];
    for (let i = 0; i < WW * WH / 300; i++) {
      const x = Math.floor(r() * WW), y = Math.floor(r() * WH);
      if (solid[Math.floor(y / TILE) * MW + Math.floor(x / TILE)] || laid(x, y)) continue;
      if (sandAt(x, y) > 0.5) { g.fillStyle = r() < 0.5 ? '#9c8150' : '#e0cb92'; g.fillRect(x, y, r() < 0.3 ? 2 : 1, 1); continue; }
      g.fillStyle = '#6fa152'; g.fillRect(x, y, 1, 2); g.fillRect(x + 2, y, 1, 2); g.fillStyle = '#3e6a2e'; g.fillRect(x + 1, y + 1, 1, 2);
    }
    for (let i = 0; i < WW * WH / 2600; i++) {
      const x = Math.floor(r() * WW), y = Math.floor(r() * WH);
      if (solid[Math.floor(y / TILE) * MW + Math.floor(x / TILE)] || laid(x, y) || sandAt(x, y) > 0.5) continue;
      g.fillStyle = ['#e8507e', '#f2c440', '#ffffff', '#ff8a3a'][Math.floor(r() * 4)];
      g.fillRect(x - 1, y, 3, 1); g.fillRect(x, y - 1, 1, 3); g.fillStyle = '#f7e27a'; g.fillRect(x, y, 1, 1);
    }
    for (let i = 0; i < 160; i++) {
      const x = Math.floor(r() * WW), y = Math.floor(r() * WH);
      if (solid[Math.floor(y / TILE) * MW + Math.floor(x / TILE)] || laid(x, y - 6) || laid(x, y) || sandAt(x, y) > 0.4) continue;
      for (let k = 0; k < 7; k++) {
        const a = -Math.PI / 2 + (k - 3) * 0.45, len = 5 + Math.floor(r() * 4);
        for (let j = 0; j < len; j++) { g.fillStyle = j < len - 2 ? '#2f6b34' : '#4f9a45'; g.fillRect(Math.round(x + Math.cos(a) * j), Math.round(y + Math.sin(a) * j * 0.8), 1, 1); }
      }
    }
    return c;
  }
  /** A picture as big as the map, kept in pieces of 512 x 512 that are painted when they're first looked at and thrown away again when there are too many: those
   *  furthest away first. What has been spilt on one since is written down and comes back with it. paint(g, cx, cy): draw that piece; g is already moved, so you draw at the map's own coordinates */
  const PC5 = 512;
  class BigPic {
    constructor(paint, max = 110) { this.paint = paint; this.max = max; this.L = new Map(); this.n = 0; this.last = null; this.lastK = ''; this.at = [0, 0]; this.spare = []; this.marks = new Map(); this.cols = []; this.colN = new Map(); this.made = 0; this.wait = new Map(); this.waits = false; this.dx = this.dy = -1; this.dk = ''; }
    /** an empty piece: one that isn't needed any more, or a new one */
    _blank(cx, cy) { let q = this.spare.pop(); if (!q) { q = {c: document.createElement('canvas')}; q.c.width = q.c.height = PC5; q.g = q.c.getContext('2d'); } else { q.g.setTransform(1, 0, 0, 1, 0, 0); if (!this.paint) q.g.clearRect(0, 0, PC5, PC5); } q.cx = cx; q.cy = cy; q.own = false; q.g.globalAlpha = 1; q.g.globalCompositeOperation = 'source-over'; q.g.imageSmoothingEnabled = false; q.g.setTransform(1, 0, 0, 1, -cx * PC5, -cy * PC5); return q; }
    /** the ground of a piece, and then everything that has been spilt on it */
    *_all(q, k) {
      q.g.save(); const it = this.paint(q.g, q.cx, q.cy); if (it && it.next) while (!it.next().done) yield; q.g.restore(); this.made++; const M = this.marks.get(k); if (!M) return; const g = q.g, x0 = q.cx * PC5, y0 = q.cy * PC5; let col = -1; for (let i = 0; i < M.n; i++) { const v = M.a[i], c = v >>> 18; if (c !== col) { col = c; g.fillStyle = this.cols[c]; } g.fillRect(x0 + (v & 511), y0 + (v >> 9 & 511), 1, 1); if (i % 250 === 249) yield; }
    }
    get(cx, cy, make = true) {
      const k = cx + ',' + cy; if (k === this.lastK && this.last) return this.last; let q = this.L.get(k); if (!q) { if (!make || cx < 0 || cy < 0 || cx * PC5 >= WW || cy * PC5 >= WH) return null; const J = this.job; if (J && J.k === k) { this.job = null; q = J.q; while (!J.it.next().done); } else { q = this._blank(cx, cy); if (this.paint) for (const it = this._all(q, k); !it.next().done;); } this._keep(k, q); }
      this.last = q; this.lastK = k; return q;
    }
    /** one more. Too many: whatever is furthest from where you look goes, never what is near. (Those with blood on them used to stay whatever happened: after a long fight there was no room left for the ones in sight, and they were painted anew in every picture) */
    _keep(k, q) {
      this.L.set(k, q); while (this.L.size > this.max) { let b = '', bd = 0; for (const [n, p] of this.L) { const d = Math.max(Math.abs((p.cx + 0.5) * PC5 - this.at[0]), Math.abs((p.cy + 0.5) * PC5 - this.at[1]) * 1.2); if (n !== k && d > bd) { bd = d; b = n; } } if (bd < 1100) return; const p = this.L.get(b); this.L.delete(b); if (this.lastK === b) { this.last = null; this.lastK = ''; } if (this.spare.length < 4) this.spare.push(p); else p.c.width = p.c.height = 0; }
    }
    draw(g, sx, sy, sw, sh, dx, dy) {
      if (this.waits) this.spill(); this.at[0] = sx + sw / 2; this.at[1] = sy + sh / 2; for (let cy = Math.floor(sy / PC5); cy * PC5 < sy + sh; cy++) for (let cx = Math.floor(sx / PC5); cx * PC5 < sx + sw; cx++) { const q = this.get(cx, cy, !!this.paint); if (!q) continue; const x0 = Math.max(sx, cx * PC5), y0 = Math.max(sy, cy * PC5), w = Math.min(sx + sw, (cx + 1) * PC5) - x0, h = Math.min(sy + sh, (cy + 1) * PC5) - y0; if (w > 0 && h > 0) g.drawImage(q.c, x0 - cx * PC5, y0 - cy * PC5, w, h, dx + x0 - sx, dy + y0 - sy, w, h); }
    }
    /** one dot spilt on the ground. Written down as well, so that the piece can go and come back with it; where no piece is just now it's only written down */
    dot(x, y, col) {
      if (x < 0 || y < 0 || x >= WW || y >= WH) return; const cx = x >> 9, cy = y >> 9, lost = this.max < 1e8; if (cx !== this.dx || cy !== this.dy) { this.dx = cx; this.dy = cy; this.dk = cx + ',' + cy; } const k = this.dk;
      if (lost) { let c = this.colN.get(col); if (c === undefined) { c = Math.min(16383, this.cols.length); this.cols[c] = col; this.colN.set(col, c); } let M = this.marks.get(k); if (!M) this.marks.set(k, M = {a: new Uint32Array(256), n: 0}); if (M.n >= M.a.length) this._room(M); M.a[M.n++] = (c << 18 | (y & 511) << 9 | x & 511) >>> 0; if (k !== this.lastK && !this.L.has(k)) return; }
      const W = this.wait; let L = W.get(k); if (!L) { W.set(k, L = {cx, cy, at: [], col: [], n: 0}); } L.at[L.n] = (y & 511) << 9 | x & 511; L.col[L.n++] = col; this.waits = true;
    }
    /** the dots spilt since the last picture go in, all of a piece's at once */
    spill() {
      this.waits = false; const D = window.Dots.ground(); for (const [k, L] of this.wait) { if (!L.n) { this.wait.delete(k); continue; } const n = L.n; L.n = 0; if (this.max < 1e8 && !this.L.has(k)) continue; const q = this.get(L.cx, L.cy, !!this.paint); if (!q) continue; q.own = true; D.at(q.g, PC5, PC5, L.cx * PC5, L.cy * PC5); for (let i = 0; i < n; i++) D.rect(L.cx * PC5 + (L.at[i] & 511), L.cy * PC5 + (L.at[i] >> 9), 1, 1, L.col[i]); D.flush(); }
    }
    /** more room for a list of dots; when it's very long, only the last three on each spot stay: nobody sees more than those */
    _room(M) { if (M.a.length >= 32768) { const seen = new Uint8Array(PC5 * PC5); let w = M.n; for (let i = M.n - 1; i >= 0; i--) { const p = M.a[i] & 262143; if (seen[p] < 3) { seen[p]++; M.a[--w] = M.a[i]; } } M.a.copyWithin(0, w, M.n); M.n -= w; if (M.n < M.a.length * 0.7) return; } const a = new Uint32Array(M.a.length * 2); a.set(M.a); M.a = a; }
    /** f(g) for every piece that something within r of there can touch */
    on(x, y, r, f) { if (this.waits) this.spill(); for (let cy = Math.floor((y - r) / PC5); cy <= Math.floor((y + r) / PC5); cy++) for (let cx = Math.floor((x - r) / PC5); cx <= Math.floor((x + r) / PC5); cx++) { const q = this.get(cx, cy); if (q) { q.own = true; f(q.g); } } }
    /** one piece that will soon be in sight, if there's any missing: so that walking never has to wait for one */
    ahead(x, y, vx, vy) { if (!this.paint) return; const X = x + vx * 1.6, Y = y + vy * 1.6, W = this.job; if (W && Math.abs((W.q.cx + 0.5) * PC5 - x) < 1000 && Math.abs((W.q.cy + 0.5) * PC5 - y) < 800) { this._work(W); return; } for (let cy = Math.floor((Y - 330) / PC5); cy <= Math.floor((Y + 330) / PC5); cy++) for (let cx = Math.floor((X - 430) / PC5); cx <= Math.floor((X + 430) / PC5); cx++) if (cx >= 0 && cy >= 0 && cx * PC5 < WW && cy * PC5 < WH && !this.L.has(cx + ',' + cy)) {
      // a slice of it at a time: a piece is some 20 ms of painting, far too much for one picture
      const k = cx + ',' + cy; let J = this.job; if (!J || J.k !== k) { if (J) J.q.c.width = J.q.c.height = 0; const q = this._blank(cx, cy); J = this.job = {k, q, it: this._all(q, k)}; }
      this._work(J); return; } }
    _work(J) { const t0 = performance.now(); do if (J.it.next().done) { this.job = null; this._keep(J.k, J.q); return; } while (performance.now() - t0 < 1.3); }
  }
  /** a picture that's there already, cut up */
  const cutUp = c => new BigPic((g, cx, cy) => g.drawImage(c, cx * PC5, cy * PC5, PC5, PC5, cx * PC5, cy * PC5, PC5, PC5), 1e9);
  /** what lies in which piece of the ground: paint, flat things, shadows, tracks. Worked out once a map */
  function groundIndex() {
    const M = new Map(), put = (x0, y0, x1, y1, k, v) => { for (let cy = Math.floor(y0 / PC5); cy <= Math.floor(y1 / PC5); cy++) for (let cx = Math.floor(x0 / PC5); cx <= Math.floor(x1 / PC5); cx++) { const id = cx + ',' + cy; let q = M.get(id); if (!q) M.set(id, q = {marks: [], flat: [], B: [], ways: [], line: []}); q[k].push(v); } }, P = PROPK();
    MAP.marks.forEach((m, i) => { m.i = i; if (m.t === 'line') put(Math.min(m.x0, m.x1) - 2, Math.min(m.y0, m.y1) - 2, Math.max(m.x0, m.x1) + 2, Math.max(m.y0, m.y1) + 2, 'marks', m); else { const R = m.w !== undefined ? 0 : 46; put(m.x - R, m.y - R, m.x + (m.w || 0) + R, m.y + (m.h || 0) + R, 'marks', m); } });
    for (const f of MAP.flat) { const p = picOf(P, f); if (p) put(f.x - p.w / 2, f.y - p.h, f.x + p.w / 2, f.y, 'flat', f); } for (const e of MAP.decor) if (e.B) put(e.B[0] - 2, e.y - 5, e.B[2] + 2, e.y + 1, 'B', e);
    for (const w of MAP.ways || []) { let run = 0; for (let k = 0; k < w.pts.length - 1; k++) { const [ax, ay] = w.pts[k], [bx, by] = w.pts[k + 1], R = (w.half + 1.5) * TILE; put(Math.min(ax, bx) * TILE - R, Math.min(ay, by) * TILE - R, Math.max(ax, bx) * TILE + R, Math.max(ay, by) * TILE + R, 'ways', [w, k, run]); run += Math.hypot(bx - ax, by - ay) * TILE; } }
    for (const B of bandsOf()) { let run = 0; const p = B.pts; for (let k = 0; k < p.length - 1; k++) { const [ax, ay] = p[k], [bx, by] = p[k + 1]; put(Math.min(ax, bx) * TILE - 3, Math.min(ay, by) * TILE - 3, Math.max(ax, bx) * TILE + 3, Math.max(ay, by) * TILE + 3, 'line', [ax, ay, bx, by, run]); run += Math.hypot(bx - ax, by - ay) * TILE; } } for (const [ax, ay, bx, by] of MAP.lines || []) { const h = Math.abs(bx - ax) >= Math.abs(by - ay), back = h ? bx < ax : by < ay, q = back ? [bx, by, ax, ay] : [ax, ay, bx, by]; put(Math.min(ax, bx) * TILE - 3, Math.min(ay, by) * TILE - 3, Math.max(ax, bx) * TILE + 3, Math.max(ay, by) * TILE + 3, 'line', [...q, Math.round((h ? q[0] : q[1]) * TILE)]); } return M;
  }
  /** the ring roads of the map: one for a city on its own, one for each town of a bigger map */
  const bandsOf = () => MAP.bands || (MAP.band ? [MAP.band] : []), underAt = c => MAP.under ? MAP.under[c] : MAP.band ? MAP.band.under[c] : 255;
  const NOTHING = {marks: [], flat: [], B: [], ways: [], line: []};
  /** the ground of a town. Its pieces are painted on another processor core (floorart.js: GroundArt) while they're still out of sight, nearest first; what comes back is a finished
   *  picture, and at most one of them is put in place in each picture of the game */
  class TownPic extends BigPic {
    constructor(max) {
      super(() => {}, max); this.gen = ++TownPic.gens; this.out = new Map(); this.in = []; this.known = new Set(); this.pics = new Map(); this.sent = 0; this.ms = []; const w = TownPic.core(); if (w) { w.postMessage({forget: true}); TownPic.now = this; } else GRA.forget();
    }
    static core() {
      if (TownPic.w !== undefined) return TownPic.w; TownPic.w = null; GRA.names(FLK, CTN); if (typeof Worker === 'undefined' || !GRA.src) return null;
      try { const w = new Worker(GRA.src); w.onmessage = e => { const m = e.data, G = TownPic.now; TownPic.up = true; if (!G || m.gen !== G.gen || !G.out.delete(m.k)) return; if (G.again.delete(m.k)) { const [x, y] = m.k.split(','); G._ask(+x, +y); return; } if (G.ms.length < 400) G.ms.push(m.ms); if (!G.L.has(m.k) || G.redo.has(m.k)) G.in.push([m.k, new Uint32Array(m.d)]); }; w.onerror = e => { if (e && e.preventDefault) e.preventDefault(); TownPic.w = null; if (TownPic.now) TownPic.now.out.clear(); }; w.postMessage({names: FLK, ct: CTN}); TownPic.w = w; } catch (e) { TownPic.w = null; }
      return TownPic.w;
    }
    /** the finished picture of a piece, in its place, with everything that has been spilt on it */
    _set(k, d) {
      const c = k.indexOf(','), cx = +k.slice(0, c), cy = +k.slice(c + 1), M = this.marks.get(k), q = this._blank(cx, cy); q.col = q.was = null;
      if (M) for (let i = 0; i < M.n; i++) { const v = M.a[i], p = (v >> 9 & 511) * PC5 + (v & 511), [r, g, b, a] = this.inks[v >>> 18] || (this.inks[v >>> 18] = inkIn(this.cols[v >>> 18])), o = d[p], n = 1 - a; d[p] = (255 << 24 | ((o >> 16 & 255) * n + b * a + 0.5) << 16 | ((o >> 8 & 255) * n + g * a + 0.5) << 8 | ((o & 255) * n + r * a + 0.5)) >>> 0; }
      const I = q.g.createImageData(PC5, PC5); I.data.set(new Uint8ClampedArray(d.buffer)); q.g.putImageData(I, 0, 0); this.made++; this._keep(k, q); this.last = q; this.lastK = k; return q;
    }
    inks = []; again = new Set(); redo = new Set();
    /** something about the map has changed there (a wall is gone): these pieces again. What's there stays in sight until the new ones are ready */
    renew(K) { this.in = this.in.filter(e => !K.has(e[0])); for (const k of K) { const [x, y] = k.split(',').map(Number); if (this.out.has(k)) this.again.add(k); if (!this.L.has(k)) continue; if (TownPic.w && TownPic.up) { this.redo.add(k); if (!this.out.has(k)) this._ask(x, y); } else { this.L.delete(k); if (this.lastK === k) { this.last = null; this.lastK = ''; } } } if (this.job && K.has(this.job.k)) this.job = null; }
    get(cx, cy, make = true) {
      const k = cx + ',' + cy; if (k === this.lastK && this.last) return this.last; let q = this.L.get(k);
      if (!q) { if (!make || cx < 0 || cy < 0 || cx * PC5 >= WW || cy * PC5 >= WH) return null; const i = this.in.findIndex(e => e[0] === k); if (i >= 0) return this._set(k, this.in.splice(i, 1)[0][1]); this.out.delete(k); this.job = null; return this._set(k, GRA.paint(cutOf(cx, cy, this, false), this.pad && this.pad.d)); }
      this.last = q; this.lastK = k; return q;
    }
    draw(g, sx, sy, sw, sh, dx, dy) {
      const x0 = Math.floor(sx / PC5), y0 = Math.floor(sy / PC5), x1 = Math.floor((sx + sw - 1) / PC5), y1 = Math.floor((sy + sh - 1) / PC5); let have = 0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (this.L.has(x + ',' + y) || this.in.some(e => e[0] === x + ',' + y)) have++;
      if (have === (x1 - x0 + 1) * (y1 - y0 + 1) || !have || !TownPic.w || !TownPic.up) return super.draw(g, sx, sy, sw, sh, dx, dy);          // (somewhere else altogether: painted on the spot)
      // faster than they can be painted (flying about with the free camera): plain colours until it's there
      this.at[0] = sx + sw / 2; this.at[1] = sy + sh / 2; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = x + ',' + y, X0 = Math.max(sx, x * PC5), Y0 = Math.max(sy, y * PC5), w = Math.min(sx + sw, (x + 1) * PC5) - X0, h = Math.min(sy + sh, (y + 1) * PC5) - Y0; if (this.L.has(k) || this.in.some(e => e[0] === k)) { const q = this.get(x, y); g.drawImage(q.c, X0 - x * PC5, Y0 - y * PC5, w, h, dx + X0 - sx, dy + Y0 - sy, w, h); continue; }
        this._ask(x, y); this.plain = (this.plain || 0) + 1; for (let ty = Y0 >> 4; ty <= Y0 + h - 1 >> 4; ty++) for (let tx = X0 >> 4, run = tx, f = -1; tx <= (X0 + w - 1 >> 4) + 1; tx++) { const e = tx > X0 + w - 1 >> 4 ? -2 : groundKind(tx, ty); if (e === f) continue; if (f >= 0) { const a = Math.max(X0, run * 16), b = Math.max(Y0, ty * 16); g.fillStyle = plainOf(f); g.fillRect(dx + a - sx, dy + b - sy, Math.min(X0 + w, tx * 16) - a, Math.min(Y0 + h, ty * 16 + 16) - b); } f = e; run = tx; } }
    }
    _ask(cx, cy) { const k = cx + ',' + cy; if (this.out.has(k)) return; this.out.set(k, 1); this.sent++; TownPic.w.postMessage({k, gen: this.gen, D: cutOf(cx, cy, this, true)}); }
    /** the pieces that will soon be in sight, nearest first: so that walking and looking about never has to wait for one */
    ahead(x, y, vx, vy) {
      if (this.in.length) { const [k, d] = this.in.shift(); if (!this.L.has(k) || this.redo.delete(k)) { const a = this.last, b = this.lastK; this._set(k, d); this.last = a; this.lastK = b; } return; }
      const X = x + vx * 1.6, Y = y + vy * 1.6, w = TownPic.w; if (w ? this.out.size >= 2 : this.job) { if (!w) this._bite(); return; } let best = null, bd = 1e9;
      for (let cy = Math.floor((Math.min(y, Y) - 370) / PC5); cy <= Math.floor((Math.max(y, Y) + 370) / PC5); cy++) for (let cx = Math.floor((Math.min(x, X) - 480) / PC5); cx <= Math.floor((Math.max(x, X) + 480) / PC5); cx++) { if (cx < 0 || cy < 0 || cx * PC5 >= WW || cy * PC5 >= WH) continue; const k = cx + ',' + cy; if (this.L.has(k) || this.out.has(k)) continue; const ex = Math.max(0, Math.abs((cx + 0.5) * PC5 - x) - 256 - 240), ey = Math.max(0, Math.abs((cy + 0.5) * PC5 - y) - 256 - 135), d = Math.hypot(ex, ey) + Math.hypot((cx + 0.5) * PC5 - X, (cy + 0.5) * PC5 - Y) * 0.2; if (d < bd) { bd = d; best = [cx, cy, k]; } }
      if (!best) return; if (w) this._ask(best[0], best[1]); else { this.pad = this.pad || new GRA.Pad(); const p = new GRA.Pad(this.pad.d); this.job = {k: best[2], p, it: GRA.steps(cutOf(best[0], best[1], this, false), p)}; }
    }
    /** without another core: a small bite in every picture */
    _bite() { const J = this.job, t0 = performance.now(); do if (J.it.next().done) { this.job = null; if (!this.L.has(J.k)) { const a = this.last, b = this.lastK; this._set(J.k, J.p.d); this.last = a; this.lastK = b; } return; } while (performance.now() - t0 < 1.3); }
  }
  TownPic.gens = 0; const GRA = window.GroundArt, plainOf = f => f === 0 || f === CT.PATH ? MAP.sandy ? '#d9c28c' : '#4a7a39' : f === CT.ROAD ? '#474950' : f === CT.WALK ? '#96938a' : f === CT.LOT ? '#54565b' : f === CT.DIRT ? '#7a6242' : f === CT.WATER ? '#2d6a89' : f === CT.SAND ? '#d9c28c' : '#6f6a62', CTN = CT ? {ROAD: CT.ROAD, WALK: CT.WALK, LOT: CT.LOT, DIRT: CT.DIRT, PATH: CT.PATH, WATER: CT.WATER, SAND: CT.SAND, BRIDGE: CT.BRIDGE, FLOOR0: CT.FLOOR0} : null, groundKind = (tx, ty) => { const c = ty * MW + tx, u = underAt(c); return u !== 255 ? u : MAP.floor[c]; };
  /** 'rgba(1,2,3,0.5)' or '#rrggbb' as numbers */
  const inkIn = s => { const m = /rgba?\(([^)]*)\)/.exec(s); if (m) { const v = m[1].split(',').map(Number); return [v[0], v[1], v[2], v[3] === undefined ? 1 : v[3]]; } const n = parseInt(s.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255, 1]; };
  /** the dots of the things that lie flat (rugs, papers, manholes), read once per map: asking the big picture again and again is slow */
  let flatC = null; function flatDots(p) { if (!PROPG || !PROPG.complete) return null; try { if (!flatC) { flatC = document.createElement('canvas'); flatC.width = flatC.height = 256; flatC.q = flatC.getContext('2d', {willReadFrequently: true}); } if (p.w > flatC.width || p.h > flatC.height) { flatC.width = Math.max(flatC.width, p.w); flatC.height = Math.max(flatC.height, p.h); } const g = flatC.q; g.clearRect(0, 0, p.w, p.h); g.drawImage(PROPG, p.x, p.y, p.w, p.h, 0, 0, p.w, p.h); const I = g.getImageData(0, 0, p.w, p.h); return I && I.data && I.data.buffer ? {w: p.w, h: p.h, d: new Uint32Array(I.data.buffer.slice(0))} : null; } catch (e) { return null; } }
  /** everything about one piece of the ground, cut out of the map: enough to paint it anywhere (GroundArt.steps) */
  function cutOf(cx, cy, G, away) {
    const E = GRA.E, n = PC5 / TILE, X0 = cx * n, Y0 = cy * n, X1 = Math.min(MW, X0 + n), Y1 = Math.min(MH, Y0 + n), F = new Int16Array(E * E).fill(-1), U = new Uint8Array(E * E).fill(255), S = new Uint8Array(E * E).fill(1), I = new Uint8Array(E * E), near = MAP.hways ? new Uint8Array(E * E) : null, Q = MAP.gix.get(cx + ',' + cy) || NOTHING, P = PROPK(); let bent = false, far = false;
    for (let y = -1; y <= n; y++) for (let x = -1; x <= n; x++) { const tx = X0 + x, ty = Y0 + y; if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) continue; const c = ty * MW + tx, k = (y + 1) * E + x + 1; F[k] = MAP.floor[c]; U[k] = underAt(c); if (U[k] !== 255) bent = true; S[k] = solid[c]; if (MAP.inner) I[k] = MAP.inner[c]; if (near && MAP.hways.near[c]) { near[k] = 1; far = true; } }
    let RF = null, AF = null; if (MAP.field) { RF = new Float32Array(E * E).fill(-9); AF = new Float32Array(E * E).fill(-9); for (let y = -1; y <= n; y++) for (let x = -1; x <= n; x++) { const c = Math.max(0, Math.min(MH - 1, Y0 + y)) * MW + Math.max(0, Math.min(MW - 1, X0 + x)), k = (y + 1) * E + x + 1; RF[k] = MAP.field.R[c]; AF[k] = MAP.field.A[c]; } }
    let roads = null; if (far) { roads = []; const x0 = X0 - 6, y0 = Y0 - 6, x1 = X1 + 6, y1 = Y1 + 6; for (const w of MAP.hways.list) { let run = 0; for (let k = 0; k < w.pts.length - 1; k++) { const [ax, ay] = w.pts[k], [bx, by] = w.pts[k + 1], l = Math.hypot(bx - ax, by - ay) || 1e-6; if (Math.max(ax, bx) > x0 && Math.min(ax, bx) < x1 && Math.max(ay, by) > y0 && Math.min(ay, by) < y1) roads.push([ax * TILE, ay * TILE, (bx - ax) / l, (by - ay) / l, l * TILE, run, k === 0, k === w.pts.length - 2, (w.half || 3.5) * TILE]); run += l * TILE; } } }
    const bands = []; if (bent) for (const B of bandsOf()) { const b = B.box || [0, 0, MW, MH]; if (b[0] >= X1 || b[2] <= X0 || b[1] >= Y1 || b[3] <= Y0) continue; const s = new Float32Array(33 * 33); for (let y = 0; y < 33; y++) for (let x = 0; x < 33; x++) s[y * 33 + x] = B.S(X0 + x, Y0 + y); bands.push({half: B.half, walk: B.walk, box: b, S: s}); }
    const flat = [], fresh = []; for (const f of Q.flat) { const p = picOf(P, f), k = p.x + '|' + p.y; let o = G.pics.get(k); if (o === undefined) G.pics.set(k, o = flatDots(p)); if (!o) continue; if (!G.known.has(k)) { G.known.add(k); if (away) fresh.push([k, o]); GRA.pic(k, o); } else if (away && !G.known.has('w' + k)) fresh.push([k, o]); if (away) G.known.add('w' + k); flat.push([k, Math.round(f.x - p.w / 2), Math.round(f.y - p.h)]); }
    if (fresh.length) TownPic.w.postMessage({pics: fresh});
    return {R: RF, A: AF, wet: !!MAP.flooded, walk: MAP.field ? MAP.field.walk : 0, pier: MAP.field ? MAP.field.pier : -1, F, U, S, I, near, X0, Y0, X1, Y1, MW, MH, dry: !!MAP.sandy, map: MAP.seed, seed: (MAP.seed + 5 ^ cx * 73856093 ^ cy * 19349663) >>> 0, roads, bands, marks: Q.marks, line: Q.line, flat, B: Q.B.map(e => [e.B[0], e.B[2], e.y]), ways: Q.ways.map(([w, k, run]) => [w.kind, w.half, w.pts[k][0], w.pts[k][1], w.pts[k + 1][0], w.pts[k + 1][1], run])};
  }
  const FLK = window.PROPS ? window.PROPS.floors.list.map(q => q.k) : [];
  let propK = null; const PROPK = () => { if (propK) return propK; const V = window.PROPS.vars || {}; propK = Object.fromEntries(window.PROPS.list.map(p => [p.k, p])); for (const k in V) { const b = propK[k]; if (b) V[k].forEach((q, i) => { propK[k + '~' + (i + 1)] = {...b, x: q[0], y: q[1], w: q[2], h: q[3]}; }); } return propK; };
  /** the picture of a thing in the town: its kind, the way it's turned (r), and which of its looks (v) */
  const picOf = (P, e) => { const k = e.r ? e.k + '@' + e.r : e.k; return e.v && P[k + '~' + e.v] || P[k] || P[e.k]; };
  function makeDebugGround() {               // slate checkerboard: 1 tile squares, bright line every 8 tiles
    const c = document.createElement('canvas'); c.width = WW; c.height = WH;
    const g = c.getContext('2d'), img = g.createImageData(WW, WH), d = img.data;
    const A = hex('#2c3742'), B = hex('#313d49'), L = hex('#283039'), MAJ = hex('#3d4b59');
    for (let y = 0; y < WH; y++) for (let x = 0; x < WW; x++) {
      const tx = (x / TILE) | 0, ty = (y / TILE) | 0;
      let col = (tx + ty) & 1 ? A : B;
      if (x % TILE === 0 || y % TILE === 0) col = L;
      if (x % (TILE * 8) === 0 || y % (TILE * 8) === 0) col = MAJ;
      const i = (y * WW + x) * 4; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
    }
    wallShadows(d);
    g.putImageData(img, 0, 0);
    g.font = 'bold 10px monospace'; g.fillStyle = 'rgba(255,220,120,.55)';
    for (const [txt, tx, ty] of MAP.labels || []) g.fillText(txt.toUpperCase(), tx * TILE, ty * TILE);
    return c;
  }
  function wallShadows(d) {
    for (let ty = 0; ty < MH - 1; ty++) for (let tx = 0; tx < MW; tx++) {
      if (!fixedAt(tx, ty) || fixedAt(tx, ty + 1)) continue;
      for (let y = 0; y < 6; y++) for (let x = 0; x < TILE; x++) {
        const k = 0.55 + y * 0.075, i = (((ty + 1) * TILE + y) * WW + tx * TILE + x) * 4;
        d[i] *= k; d[i + 1] *= k; d[i + 2] *= k;
      }
    }
  }
  function makeWallArt() {
    const r = rng(7), top = [], front = [];
    for (let v = 0; v < 4; v++) {
      const c = document.createElement('canvas'); c.width = TILE; c.height = TILE; const g = c.getContext('2d');
      for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) { const n = r(); g.fillStyle = n < .55 ? '#8d8777' : n < .8 ? '#978f7d' : n < .93 ? '#7f796a' : '#a39b88'; g.fillRect(x, y, 1, 1); }
      g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 15, 16, 1);
      for (let k = 0; k < 6; k++) { g.fillStyle = r() < .5 ? '#5f8a43' : '#4c7637'; g.fillRect(Math.floor(r() * 14), Math.floor(r() * 14), 2 + Math.floor(r() * 3), 1 + Math.floor(r() * 2)); }
      if (v % 2) { g.fillStyle = '#6a6458'; for (let k = 0; k < 5; k++) g.fillRect(3 + k, 5 + (k % 2), 1, 1); }
      top.push(c);
      const f = document.createElement('canvas'); f.width = TILE; f.height = WALL_H; const h = f.getContext('2d');
      h.fillStyle = '#6e685b'; h.fillRect(0, 0, TILE, WALL_H);
      for (let row = 0; row < 5; row++) {
        const y = row * 4, off = (row + v) % 2 ? 0 : 4;
        h.fillStyle = '#4f4a40'; h.fillRect(0, y, TILE, 1);
        for (let x = off; x < TILE; x += 8) h.fillRect(x, y, 1, 4);
        h.fillStyle = 'rgba(255,255,255,.07)'; h.fillRect(0, y + 1, TILE, 1);
      }
      h.fillStyle = '#4a7a39'; for (let k = 0; k < 3; k++) h.fillRect(Math.floor(r() * 15), Math.floor(r() * 6), 2, 1);
      h.fillStyle = 'rgba(0,0,0,.28)'; h.fillRect(0, WALL_H - 3, TILE, 3);
      h.fillStyle = '#a69e8a'; h.fillRect(0, 0, TILE, 1);
      front.push(f);
    }
    // the city's walls: [top, its lighter specks, front, lines, how the front is laid]
    const SK = [['#a65a48', '#b46a56', '#8f4636', '#6e3228', 'brick'], ['#d8d4c8', '#e4e0d5', '#c9c4b6', '#b3ae9f', 'plaster'], ['#9b9c99', '#a7a8a5', '#85868a', '#707175', 'slab'], ['#c6d0d4', '#d6dfe2', '#aebbc2', '#8a99a2', 'boards'], ['#d9bd80', '#e5cb92', '#c4a566', '#a88b50', 'plaster'], ['#75463e', '#83524a', '#5e352f', '#452522', 'brick'], ['#7c8b97', '#8a99a5', '#687682', '#4f5b66', 'metal'],
      ['#d9c9a4', '#e4d6b4', '#cbb88e', '#b5a077', 'paper'], ['#b9d3bf', '#c8dfcd', '#a5c3ad', '#8dac96', 'tiled'], ['#d5dfe0', '#e4ecec', '#c2cfd1', '#9fb0b4', 'tiled'], ['#a6a8ac', '#b3b5b8', '#94979c', '#7f8288', 'plaster'], ['#7f5638', '#8d6343', '#6e4729', '#51331d', 'panels'], ['#bf948f', '#cca49f', '#ac7f7b', '#946864', 'paper'], ['#b8b09c', '#c5beab', '#a39a85', '#7e7664', 'blocks'], ['#72906c', '#80a07a', '#5f7d5a', '#48644a', 'boards'], ['#76726b', '#827e76', '#625e58', '#45423e', 'cliff']];
    for (const [T0, T1, F0, F1, how] of CT ? SK : []) for (let v = 0; v < 4; v++) {
      const c = document.createElement('canvas'); c.width = TILE; c.height = TILE; const g = c.getContext('2d'); for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) { g.fillStyle = r() < 0.86 ? T0 : T1; g.fillRect(x, y, 1, 1); } if (how === 'cliff') { for (let k = 0; k < 5; k++) { g.fillStyle = r() < 0.5 ? '#6a665f' : '#858179'; g.fillRect(Math.floor(r() * 14), Math.floor(r() * 14), 1 + Math.floor(r() * 4), 1 + Math.floor(r() * 2)); } } else { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 15, 16, 1); } if (v === 1 && how !== 'cliff') { g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(4, 5, 5, 1); g.fillRect(8, 6, 3, 1); } top.push(c);
      const f = document.createElement('canvas'); f.width = TILE; f.height = WALL_H; const h = f.getContext('2d'), R1 = (x, y, w, k, col) => { h.fillStyle = col; h.fillRect(x, y, w, k); }; R1(0, 0, TILE, WALL_H, F0);
      if (how === 'brick') for (let y = 0; y < WALL_H; y += 3) { R1(0, y, 16, 1, F1); for (let x = ((y / 3) % 2 ? 0 : 4) - 8 + 8; x < 16; x += 8) R1(x, y, 1, 3, F1); if (r() < 0.6) R1(Math.floor(r() * 12), y + 1, 4, 2, T0); }
      else if (how === 'boards') for (let y = 0; y < WALL_H; y += 4) { R1(0, y + 3, 16, 1, F1); R1(0, y, 16, 1, T0); if (v === (y >> 2) % 4) R1(7, y, 1, 3, F1); }
      else if (how === 'metal') for (let x = 0; x < 16; x += 4) { R1(x, 0, 1, WALL_H, F1); R1(x + 1, 0, 1, WALL_H, T0); }
      else if (how === 'slab') { R1(v % 2 ? 0 : 15, 0, 1, WALL_H, F1); R1(0, 9, 16, 1, F1); R1(3, 4, 1, 1, F1); R1(12, 4, 1, 1, F1); }
      else if (how === 'tiled') { for (let y = 1; y < WALL_H; y += 5) R1(0, y, 16, 1, F1); for (let x = 3; x < 16; x += 5) R1(x, 0, 1, WALL_H, F1); R1(1, 2, 2, 1, T1); R1(6, 7, 3, 1, T1); }
      else if (how === 'cliff') { for (let y = 0; y < WALL_H; y++) for (let x = 0; x < 16; x++) if (r() < 0.2) R1(x, y, 1, 1, r() < 0.5 ? T0 : F1); for (let k = 0; k < 4; k++) { let x = Math.floor(r() * 16), y = Math.floor(r() * 5); while (y < WALL_H) { R1(x, y, 1, 2, F1); y += 2; x = Math.max(0, Math.min(15, x + Math.floor(r() * 3) - 1)); } } for (let k = 0; k < 3; k++) R1(Math.floor(r() * 12), 3 + Math.floor(r() * 12), 3 + Math.floor(r() * 3), 1, T1); }
      else if (how === 'panels') { for (const x of [0, 8]) { R1(x, 0, 1, WALL_H, F1); R1(x + 2, 3, 5, 10, T0); R1(x + 2, 3, 5, 1, F1); R1(x + 2, 3, 1, 10, F1); } }
      else if (how === 'blocks') for (let y = 0; y < WALL_H; y += 6) { R1(0, y, 16, 1, F1); R1(((y / 6 + v) % 2) * 8, y, 1, 6, F1); R1(((y / 6 + v) % 2) * 8 + 1, y + 1, 6, 1, T0); }
      else if (how === 'paper') { for (let x = 1; x < 16; x += 5) R1(x, 0, 2, 13, T0); R1(0, 13, 16, 1, F1); R1(0, 14, 16, 3, '#e8e2d2'); }
      else { for (let k = 0; k < 7; k++) R1(Math.floor(r() * 15), Math.floor(r() * 16), 2, 1, r() < 0.5 ? T0 : F1); }
      R1(0, WALL_H - 3, TILE, 3, 'rgba(0,0,0,.22)'); R1(0, 0, TILE, 1, T1); front.push(f);
    }
    return {top, front};
  }
  function makeTorch() {
    const c = document.createElement('canvas'); c.width = 9; c.height = 30; const g = c.getContext('2d');
    const px = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
    for (let y = 8; y < 30; y++) { px(3, y, '#8a6a34'); px(4, y, '#b38b45'); px(5, y, '#6e5228'); }
    for (const y of [12, 19, 26]) for (let x = 3; x < 6; x++) px(x, y, '#5a4220');
    for (let x = 1; x < 8; x++) { px(x, 6, '#5c3b1e'); px(x, 7, '#7a4f26'); px(x, 5, '#3a2412'); }
    px(0, 5, '#5c3b1e'); px(8, 5, '#5c3b1e');
    return c;
  }
  function makeGlow() {
    const w = 96, h = 64, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), r = rng(3);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = Math.hypot((x - w / 2) / (w / 2), (y - h / 2) / (h / 2)); if (d > 1) continue;
      const a = (1 - d) * (1 - d);
      if (r() < a * 1.6) { g.fillStyle = `rgba(255,${150 + Math.floor(60 * (1 - d))},60,${0.18 + a * 0.3})`; g.fillRect(x, y, 1, 1); }
    }
    return c;
  }
  function shadowSprite(w, h, a) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = `rgba(12,20,8,${a})`;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (((x + .5 - w / 2) / (w / 2)) ** 2 + ((y + .5 - h / 2) / (h / 2)) ** 2 <= 1) g.fillRect(x, y, 1, 1);
    return c;
  }
  // heat palette for the flow-field overlay: near = warm, far = cold
  const HEAT = Array.from({length: 32}, (_, i) => { const t = i / 31; const h = 50 - t * 230; return `hsla(${h},85%,55%,.32)`; });

  // ---------------------------------------------------------------- sprites
  const img = (src) => { const i = new Image(); i.src = src; return i; };
  const CF = window.Craft, SURV = img(S.survivor), PCS = S.pieces.map(p => ({head: img(p.head), torso: img(p.torso), legs: img(p.legs)})), ITEMG = img(S.items.ground), PACKI = Object.fromEntries(Object.entries(S.packs).map(([k, v]) => [k, {behind: img(v.behind), front: img(v.front)}])), ZOMB = S.zombies.map(img), PARTS = img(S.parts.img), RING = img(S.ring.img), BAR = img(S.bar.img), SUV = img(S.suv), ZUV = img(S.zuv);
  const PC = S.parts.cell, NPARTS = 7;
  // the seven special tikis (tikiart.js): every picture of them, and the pieces they fall apart into. A body or a piece with a variant from 100 on is one of theirs
  const TKA = window.TIKIART, TKIMG = img(TKA.img), TKPARTS = img(TKA.parts), vOf = i => horde.kind[i] > 1 ? 100 + horde.kind[i] : horde.variant[i], partIm = v => v >= 100 ? TKPARTS : PARTS, partRow = v => (v >= 100 ? v - 102 : v) * NPARTS * PC;
  /** where the pieces of that variant start in the atlas */
  const partAt = v => v >= 100 ? [PC * S.parts.angles * (1 + (v - 102) % 3), AT.partsY + Math.floor((v - 102) / 3) * NPARTS * PC] : [0, AT.partsY + v * NPARTS * PC];
  // tight boxes around each frame's pixels (sprites.js): the GPU only shades what's actually there
  const gb0 = S.items.gbox, BB = S.bbox, SET_INDEX = Object.fromEntries(S.pieces.map((p, i) => [p.id, i])), ITEM_ROW = Object.fromEntries([...S.items.keys.map((k, i) => [k, i]), ['mixsyringe', S.items.keys.indexOf('bonegrow')]]), GC = S.items.cell, GA = S.items.angles, S_COLS = Math.max(...Object.values(S.seq).map(a => a[0] + a[1])), Z_COLS = Math.max(...Object.values(S.zseq).map(a => a[0] + a[1]));
  function drawFrame(g, im, col, row, x, y) { if (im && (im.getContext || (im.complete && im.naturalWidth))) g.drawImage(im, col * S.w, row * S.h, S.w, S.h, x, y, S.w, S.h); }

  // ---------------------------------------------------------------- state
  const keys = new Set();
  const mouse = {x: VW / 2, y: VH / 2, inside: false};
  let touchVec = null;
  const fx = new window.Particles({max: 5000});
  /** one person: you, another player, an enemy. The same fields and the same code for all (see "everybody" below) */
  const newPerson = () => ({x: 0, y: 0, vx: 0, vy: 0, face: 0, state: 'idle', stateT: 0, phase: 0, lastCol: -1, idleT: 0, blinkT: 2.5, blinkOn: 0,
    skidT: 0, emitT: 0, markT: 0, wasSprint: false, skidReverse: false, inv: new window.Inv.Inventory(), speedMul: 1, throwT: -1, use: null, r: 6, team: 0, id: 'you', shove: null, shoveCd: 0, safeT: 0, hitGrace: 0, downCd: 0, stagger: 0, life: {t: 0, kills: 0}, limpY: 0, hudT: 0, anim: 'idle', frame: 0, ax: 0, ay: 1, moveMode: 0,
    ring: {a: 0, ang: 0, ref: 0, steady: 9}, tbar: {a: 0, fill: 0, hold: 0, full: 72, last: 0}, skidV0: 1, ko: 0, koCd: 0, dazed: 0, drive: null});
  let pl = newPerson(); const ME = pl; let climate = null, STD = null, stdV = null; const TLY = window.Tally || null; ME.run = TLY ? TLY.fresh() : {};          // (what you did in this run)
  let shotHit = 0, killsWas = 0, hpWas = 100, toughFell = 0, solo = TLY ? new TLY.Run() : null, ends = null, runSaid = '', runT = 0; const hurtGiant = new Map();
                              // pl: whoever the code is working for right now (you, unless as() says otherwise)
  const HP = window.Health;
  HP.fresh(pl, 78, 72);
  let body = HP.effects(pl);                                       // what your injuries do to you right now (refreshed every frame)
  function asPrey(w) {
    w.off = () => !!w.down || w.safeT > 0;                                 // nothing can hit you: down on the ground, or just respawned
    w.over = () => !!w.down && !!w.down.dead;                              // dead: they feed for a while, then lose interest
    w.prey = () => !!w.down && w.down.t > 0.3 && !(w.down.dead && w.down.feast > 11);      // lying there: food
    return w;
  }
  asPrey(pl);
  const cam = {x: 0, y: 0, left: 0, top: 0, trauma: 0, lookX: 0, lookY: 0, thump: 0, thumpT: 9};
  const horde = new window.Horde({max: 30000, tile: TILE, variants: S.zombies.length});
  const view = {heat: true, arrows: false, mini: true, debug: false, roles: false, teams: false, coords: false};
  const DOTS = window.Dots.of();
  const opts = {ragdolls: true, click: 'kill'};
  let ui = null;                  // invui.js: the inventory panel and the HUD around the hand slot
  let menu = null, senses = null; // healthui.js: the wheel, health and death screens; senses.js: the shade over your sight
  const hb = new window.Hitboxes({horde, tile: TILE, isSolid: fixedAt, between: (x0, y0, x1, y1) => doors.blocks(x0, y0, x1, y1)});
  hb.register(pl);
  // ---- stains: blood now, moss and dirt for the demo (stains.js)
  const stains = new window.Stains();
  const stainOwner = new Int32Array(stains.eMax).fill(-1);       // zombie index holding each entity slot
  let plStain = -1, stCanvas = null, stDirtyAll = true;
  const SIL = {surv: null, zomb: null};                           // body masks (32x40 per view) to aim paint at
  const stBuf = [0, 0, 0, 0], stBuf2 = [0, 0, 0, 0];
  // ground stains are painted straight into the ground picture
  const groundCols = new Map();
  function groundPut(x, y, r, g, b, a) {
    if (!GROUND) return;
    const key = ((r >> 2) << 18) | ((g >> 2) << 12) | ((b >> 2) << 6) | Math.round(a * 31);
    let c = groundCols.get(key);
    if (!c) { c = `rgba(${(r >> 2) << 2},${(g >> 2) << 2},${(b >> 2) << 2},${(Math.round(a * 31) / 31).toFixed(3)})`; groundCols.set(key, c); }
    GROUND.dot(x | 0, y | 0, c);
  }
  /** a stain map for somebody (not you: yours is kept) */
  function newStain(w) { const q = stains.allocEntity(() => { if (w === pl) plStain = -1; else w._.plStain = -1; }); if (q >= 0) { stainOwner[q] = -2; stains.fadeEntity(q, {blood: [12, 40], other: [20, 50], max: 340}); } return q; }      // (it wears off them like it does off you)
  const stainOf = w => w === pl ? plStain : w._.plStain;
  // ---- with others in the world: a wound, a splash, a burn, a bandage on somebody is painted by his own computer, which says so; the rest paint the very same dots (the same dice)
  /** the dice that decide what a hit does to somebody: while a hit is worked out with others in the world, the same ones on every computer (NET.hit) */
  let rnd = () => Math.random(); const rolled = (n, fn) => { const was = rnd; rnd = diceOf(n); try { return fn(); } finally { rnd = was; } };
  let painting = false; const withDice = (n, fn) => { const was = Math.random; Math.random = diceOf(n); try { return fn(); } finally { Math.random = was; } }, PAINT = {};
  { const r2 = v => typeof v === 'number' ? Math.round(v * 100) / 100 : v;
    const HOW = {   // what is sent of each, and how it's put together again
      splatEntity: [a => a.slice(0, 5), a => [...a, SIL.surv && SIL.surv[a[0]]]], woundEntity: [a => a.slice(0, 4), a => [...a, SIL.surv && SIL.surv[a[0]]]], smearEntity: [a => [a[0], a[2] || {}], a => [a[0], SIL.surv, a[1]]],
      bandageEntity: [a => [Object.keys(CUT_CODES).find(k => CUT_CODES[k] === a[1]), a[2], a[3], a[4] ? 1 : 0], a => [REF.surv, CUT_CODES[a[0]], a[1], a[2], !!a[3]]], wash: [() => [], () => []], rinse: [a => [a[0]], a => a]};
    for (const k in HOW) { const f = stains[k].bind(stains); stains[k] = (s, ...a) => {
      if (!NET.role || painting || s < 0) return f(s, ...a); let w = null; for (const q of folk) if (stainOf(q) === s) w = q; if (!w) return f(s, ...a); if (!NET.owned(w)) return undefined;
      const n = 1 + (rnd() * 1e9 | 0); NET.paint(w, [k, n, ...HOW[k][0](a).map(r2)]); return withDice(n, () => f(s, ...a)); };
      PAINT[k] = (s, q) => withDice(q[1], () => f(s, ...HOW[k][1](q.slice(2)))); }
  }
  /** told by his computer. A splash of a bad cloud also shows as a puff of it */
  function paintOn(w, q) { painting = true; try { if (q[0] === 'new') cleanSkin(w); else { const s = stainOf(w); if (s >= 0 && PAINT[q[0]]) PAINT[q[0]](s, q); if (q[0] === 'smearEntity' && q[2] === 'spore' && w !== ME) fx.emit('sporepuff', w.x, w.y, {z: 14, count: [1, 3]}); } } finally { painting = false; } }
  /** nothing on him any more: a new body */
  function cleanSkin(w) {
    const s = stainOf(w); if (s >= 0) stains.freeEntity(s); let q; if (w === ME) { q = stains.allocEntity(); stains.pin(q); } else q = stains.allocEntity(() => { if (w === pl) plStain = -1; else w._.plStain = -1; }); if (q >= 0) { if (w !== ME) stainOwner[q] = -2; stains.fadeEntity(q); } if (w === pl) plStain = q; else w._.plStain = q; stDirtyAll = true;
  }
  function resetStains() {
    stains.clear(); stainOwner.fill(-1); for (const w of folk) if (w !== ME) w._.plStain = newStain(w);
    for (let i = 0; i < horde.count; i++) horde.stain[i] = -1;
    plStain = stains.allocEntity(); stains.pin(plStain); stains.fadeEntity(plStain); stDirtyAll = true;   // splatter on you wears off
  }
  function zombieStain(i) {
    if (horde.stain[i] >= 0) return horde.stain[i];
    const s = stains.allocEntity(slot => { const j = stainOwner[slot]; if (j >= 0 && horde.stain[j] === slot) horde.stain[j] = -1; stainOwner[slot] = -1; });
    if (s >= 0) { horde.stain[i] = s; stainOwner[s] = i; }
    return s;
  }
  function silhouettes(img, col) {
    const c = document.createElement('canvas'); c.width = S.w; c.height = S.h * 4;
    const g = c.getContext('2d'); g.drawImage(img, col * S.w, 0, S.w, S.h * 4, 0, 0, S.w, S.h * 4);
    const d = g.getImageData(0, 0, S.w, S.h * 4).data, out = [];
    for (let v = 0; v < 4; v++) { const m = new Uint8Array(S.w * S.h); for (let k = 0; k < S.w * S.h; k++) m[k] = d[(v * S.w * S.h + k) * 4 + 3] > 128 ? 1 : 0; out.push(m); }
    return out;
  }
  /** a blood splat on a character, on the side that faces (fx, fy) — that's the view in which it faces that way */
  function bloodOn(slot, sil, ex, ey, fx0, fy0, power) {
    if (slot < 0) return;
    const view = M.dirOf(fx0 - ex, fy0 - ey), m = sil && sil[view];
    const pts = [];
    if (m) { for (let k = 0; k < m.length; k++) if (m[k] && k / S.w > 8 && k / S.w < 33) pts.push(k); }
    else for (let y = 12; y < 32; y++) for (let x = 11; x < 21; x++) pts.push(y * S.w + x);   // no pixel access: torso area
    const n = 1 + Math.floor(Math.random() * (1 + power * 2));
    for (let k = 0; k < n && pts.length; k++) { const p = pts[Math.floor(Math.random() * pts.length)]; stains.splatEntity(slot, view, p % S.w, Math.floor(p / S.w), 'blood', power * (0.6 + Math.random() * 0.6), m); }
    // a little on the views either side as well (the blood wraps around the body)
    if (Math.random() < 0.6) {
      const side = view === 0 || view === 3 ? (Math.random() < .5 ? 1 : 2) : (Math.random() < .5 ? 0 : 3), ms = sil && sil[side];
      const sp = []; if (ms) for (let k = 0; k < ms.length; k++) if (ms[k] && k / S.w > 10 && k / S.w < 33) sp.push(k);
      if (sp.length) { const p = sp[Math.floor(Math.random() * sp.length)]; stains.splatEntity(slot, side, p % S.w, Math.floor(p / S.w), 'blood', power * 0.5, ms); }
    }
  }
  /** a kill at (x, y), hit from (hx, hy): blood sprays away from the hit onto walls, zombies and you */
  function bloodSpray(x, y, hx, hy, power) {
    let dx = x - hx, dy = y - hy; const l = Math.hypot(dx, dy);
    const base = l > 0.5 ? Math.atan2(dy, dx) : Math.random() * Math.PI * 2;
    // walls: rays from chest height; the face a ray enters through gets the splat
    const rays = 7 + Math.floor(power * 5);
    for (let k = 0; k < rays; k++) {
      const a = base + (Math.random() - 0.5) * (k < rays - 2 ? 1.9 : Math.PI * 2), len = 16 + Math.random() * 44 * power;
      let px = x, py = y, z = 4 + Math.random() * 13, ptx = Math.floor(px / TILE), pty = Math.floor(py / TILE);
      const sx = Math.cos(a) * 2, sy = Math.sin(a) * 2, fall = 0.25 + Math.random() * 0.5;
      for (let d = 0; d < len; d += 2) {
        px += sx; py += sy; z -= 2 * fall * (0.3 + d / len);
        if (z <= 0 || d + 2 >= len) {                       // landed: a splat on the ground
          if (Math.random() < 0.8) stains.splatGround(px, py, 'blood', power * (0.5 + Math.random() * 0.6), groundPut);
          break;
        }
        const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
        if (!wallAt(tx, ty)) { ptx = tx; pty = ty; continue; }
        const slot = stains.wallSlot(tx, ty); if (slot < 0) break;
        const pw = power * (1 - d / len * 0.6);
        // came from the south (straight or at an angle): the visible front face, anywhere down to the floor
        if (pty > ty && !wallAt(tx, ty + 1) && z < WALL_H) {
          stains.splatWall(slot, 'front', px - tx * TILE, WALL_H - 1 - z, 'blood', pw);
          if (pw > 0.5) Snd.play('blooddrip', {x: px, y: py, vol: 0.85, merge: 0.6, delay: 0.4 + Math.random() * 0.6});
          if (Math.random() < 0.6) stains.splatGround(px + (Math.random() - 0.5) * 6, ty * TILE + TILE + 2 + Math.random() * 3, 'blood', pw * 0.5, groundPut);   // runs off onto the floor
        }
        else {
          // came in over another edge: the blood lands on the top, near that edge
          const lx = ptx < tx ? 1 : ptx > tx ? TILE - 2 : px - tx * TILE, ly = pty < ty ? 1 : pty > ty ? TILE - 2 : py - ty * TILE;
          stains.splatWall(slot, 'top', lx, ly, 'blood', pw * 0.8);
        }
        break;
      }
    }
    stains.splatGround(x + (Math.random() - 0.5) * 6, y + (Math.random() - 0.5) * 4, 'blood', power * 1.2, groundPut);
    // only you catch spray from nearby kills; zombies get blood only where they are hit themselves
    const pd2 = (pl.x - x) ** 2 + (pl.y - y) ** 2, r2 = 34 * 34;
    if (pd2 < r2) { bloodOn(plStain, SIL.surv, pl.x, pl.y, x, y, power * (1 - Math.sqrt(pd2) / 34) + 0.3); muddy(0.07 * power * (1 - Math.sqrt(pd2) / 40)); }
  }
  function stainDemo(kind) {
    if (kind === 'clear') { newGround(); resetStains(); gore.field.clear(); return; }
    if (kind === 'mud') {
      stains.smearEntity(plStain, 'dirt', SIL.surv, {legs: true, count: 11}); muddy(0.6);
      for (let k = 0; k < 5; k++) stains.patchGround(pl.x + (Math.random() - 0.5) * 34, pl.y + (Math.random() - 0.5) * 20, 'dirt', 3 + Math.random() * 3, groundPut);
      return;
    }
    // moss on the walls around you
    const tx0 = Math.floor((cam.x - VW / 2) / TILE) - 1, tx1 = Math.floor((cam.x + VW / 2) / TILE) + 1;
    const ty0 = Math.floor((cam.y - VH / 2) / TILE) - 1, ty1 = Math.floor((cam.y + VH / 2) / TILE) + 2;
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      if (!wallAt(tx, ty) || tx < 0 || ty < 0 || tx >= MW || ty >= MH || Math.random() < 0.35) continue;
      stains.patchWall(stains.wallSlot(tx, ty), 'moss', 0.8 + Math.random() * 1.2);
      // and over the ground along the wall's foot
      if (!wallAt(tx, ty + 1) && Math.random() < 0.7) stains.patchGround(tx * TILE + Math.random() * TILE, ty * TILE + TILE + 1 + Math.random() * 3, 'moss', 2 + Math.random() * 4, groundPut);
    }
  }
  horde.onStainFree = slot => { stains.freeEntity(slot); stainOwner[slot] = -1; };
  horde.onStainMove = (slot, i) => { stainOwner[slot] = i; };
  const rag = new window.Ragdolls({tile: TILE, isWet: (x, y) => wetAt(x, y), top: 270, isSolid: (tx, ty) => !!at(tx, ty), onBake: bakeRagdoll});
  const partBuf = Array.from({length: NPARTS}, () => [0, 0, 0, 0]);
  /** a body that has lain still long enough is painted into the ground canvas: free to draw from then on */
  function bakeRagdoll(r, i) {
    if (!BODIES || !PARTS.complete) return;
    const P = r.parts(i, partBuf);
    for (const p of window.Ragdolls.ORDER) {
      const e = P[p]; if (r.miss[i] & (1 << p)) continue;
      BODIES.on(e[0], e[1], PC, g => g.drawImage(partIm(r.variant[i]), e[2] * PC, partRow(r.variant[i]) + p * PC, PC, PC, Math.round(e[0] - PC / 2), Math.round(e[1] - PC / 2), PC, PC));
    }
  }
  let mode = 'arena', NAV = null;                    // NAV: the ways through the whole map (nav.js)
  let BODIES = null;                                 // bodies that lie still for good: their own layer, so blood is always under them
  function newGround() {
    if (MAP.kind === 'city') MAP.gix = groundIndex(); GROUND = MAP.kind === 'city' ? new TownPic((navigator.deviceMemory || 8) <= 4 ? 32 : 48) : cutUp(mode === 'horde' ? makeDebugGround() : makeGround()); BODIES = new BigPic(null, 60);
  }
  let GROUND, WALLS, TORCH, GLOW, SH_P, SH_I;
  window.Particles.define('blood', {count: [6, 10], life: [.3, .6], speed: [20, 70], spread: Math.PI * 2, jitter: 3, vz: [20, 50], gravity: 220,
    bounce: .2, drag: .1, size: [2, 1], colors: ['#c8283a', '#9a1c2c', '#6e1420'], layer: 'low'});
  window.Particles.define('splinter', {count: [3, 5], life: [.3, .5], speed: [25, 60], spread: Math.PI * 2, vz: [30, 60], gravity: 260,
    bounce: .3, size: [1, 1], colors: ['#c07a3a', '#8a4a22', '#3f8f3e'], layer: 'high'});

  const DECOR_OF = [[100, 'All of it'], [50, 'Half'], [20, 'A little'], [0, 'None']]; let mapAsk = ['arena'], decorAmount = 100;          // (how much furniture and the like: part of what a map is, so everybody has the same)
  function loadMap(kind, size, seed, style) {
    if (CT) CT.amount = decorAmount;
    newRun(); if (climate) climate.reset(); if (NET.role === 'server') NET.mapBefore(); mapAsk = [kind, size, style, decorAmount];
    MAP = kind === 'debug' ? window.MAPS.debug() : kind === 'city' && CT ? CT.make(size, seed, style) : window.MAPS.arena(); indexDecor();
    mode = kind === 'debug' ? 'horde' : 'arena';
    MW = MAP.mw; MH = MAP.mh; WW = MW * TILE; WH = MH * TILE; solid = MAP.solid; sand = MAP.sand; torches = MAP.torches;
    works.clear(); plan = null; doors.setMap(MAP); hush = Uint8Array.from(solid, v => v && v !== 5 ? 1 : 0); for (const w of doors.windows) hush[w.ty * MW + w.tx] = w.glass ? 1 : 0;
    window.Snd.setMap({mw: MW, mh: MH, solid: hush, tile: TILE});
    gore.setWorld(MW, MH, solid, TILE);
    newGround();
    pl.x = MAP.spawn[0] * TILE + 8; pl.y = MAP.spawn[1] * TILE + 8; pl.vx = pl.vy = 0; pl.state = 'idle';
    cam.x = pl.x; cam.y = pl.y - 16;
    fx.clear(); rag.clear(); kans.clear(); tikis.clear(); cracks.clear(); horde.clear(); resetStains();
    horde.wet = MAP.field ? Uint8Array.from(MAP.floor, f => f === CT.WATER ? 1 : 0) : null; horde.doors = doors; horde.setMap(solid, MW, MH);
    horde.prime([ME]);
    if (mode === 'horde') horde.spawn(1000, pl.x, pl.y, 260);
    if (MAP.kind === 'city') { items.length = 0; for (const q of MAP.loot) if (window.Inv.DEFS[q.k]) { const q2 = MOD.loot(q.k, q.n, !!depoAt(q.x, q.y), Math.random, window.Inv.DEFS, GN.DEFS); if (!q2) continue; const [k, n] = MOD.key && q2[2] ? q2 : rarer(q2[0], q2[1], !!depoAt(q.x, q.y)); if (!window.Inv.DEFS[k]) continue; spawnItem(window.Inv.make(k, Math.min(n, window.Inv.DEFS[k].stack || 1)), q.x, q.y); } } else scatterLoot();
    NAV = window.Nav ? window.Nav.build({mw: MW, mh: MH, nb: horde.nb, solid}) : null; makeRoof(); if (brains && brains.houses) brains.houses(); sky.moved(); lightsForMap(); gore.clear(); prag.clear(); if (menu && menu.dead) reborn(); pl.down = null; hb.clear(); pl.shove = null; ghosts.length = 0; slashes.length = 0; bullets.clear(); casings.clear(); fireOut(); boom.clear(); lives.length = 0; pl.nade = null; clearFolk(); gunLights.length = 0; tracerLights.length = 0; laterQ.length = 0;
    miniBase = null; if (atlas) { MAP.doorSet = new Set((MAP.doors || []).map(d => d.y * MW + d.x)); if (ui) ui.map = atlas; atlas.setMap(MAP); }
    setTraps(); if (STD) STD.lay(); if (NET.role === 'server') NET.mapAfter();
  }
  let atlas = null;

  // ---------------------------------------------------------------- what stands about in a city: furniture, cars, trees (city.js puts it there)
  let decorBy = new Map(); const DC = 160;
  function indexDecor() { decorBy = new Map(); const put = e => { const k = Math.floor(e.x / DC) + ',' + Math.floor(e.y / DC); let L = decorBy.get(k); if (!L) decorBy.set(k, L = []); L.push(e); }; const P = window.PROPS ? PROPK() : {}; let nth = 0; for (const e of MAP.decor || []) { e.n = nth++; if (e.gone) continue; e.p = picOf(P, e); if (e.sort === undefined) e.sort = e.d > 1 ? e.y - (e.d - 1) * TILE : e.y; e.stop = !e.B ? 0 : COVER.test(e.k) ? 0.7 : /tree/.test(e.k) ? 0.35 : 0; put(e); } for (const e of MAP.signs || []) { e.sort = e.y + 0.3; e.sign = true; put(e); } }
  const COVER = /wardrobe|fridge|locker|shelving|bookcase|vending|container|cabinet|safe|crate|rack|boiler|concrete-barrier|sandbags|skip|statue|icebox|washing-machine|dryer|oven|gas-range|arcade|jukebox|cash-machine|server|big-old|altar|electricity|well|stack-of-bricks|cement-bags|engine/;
  const decorAt = (tx, ty) => { const k = MAP.thing ? MAP.thing[ty * MW + tx] : -1; return k >= 0 ? MAP.decor[k] : null; };
  /** cb(piece) for everything near the picture */
  function seenDecor(camX, camY, cb) { if (!decorBy.size) return; for (let j = Math.floor((camY - 10) / DC); j <= Math.floor((camY + VH + 90) / DC); j++) for (let i = Math.floor((camX - 45) / DC); i <= Math.floor((camX + VW + 45) / DC); i++) for (const e of decorBy.get(i + ',' + j) || []) { const w = e.sign ? 40 : e.p.w / 2; if (e.x + w > camX - 1 && e.x - w < camX + VW + 3 && e.y > camY && e.y - (e.up || 0) - (e.sign ? 12 : e.p.h) < camY + VH + 3) cb(e); } }
  /** the first big solid thing a shot meets */
  function decorRay(x, y, dx, dy, len, b) { if (!MAP.thing) return null; const W = GN.castWall(x, y, dx, dy, len, TILE, (tx, ty) => { if (tx < 0 || ty < 0 || tx >= MW || ty >= MH || solid[ty * MW + tx] !== 5) return false; const e = decorAt(tx, ty); return !!e && e.stop > 0 && shotPast[b] !== e; }); if (!W) return null; const e = decorAt(W.tx, W.ty); return e ? {t: W.t, nx: W.nx, ny: W.ny, e} : null; }
  const shotPast = [];
  // ---- lamps can be shot out: aim at one, or put a bullet into the wall it hangs on, or let something go off beside it. Its light goes with it, for everybody
  const LAMPS = /^(floor|arc|table|desk|banker|lava|oil|ceiling|street)-lamp|^strip-light|^wall-(sconce|lantern)|^neon-sign|^string-lights|^exit-sign|^camping-lantern|^bedside-table-with-a-lamp/, lampOut = new Set(), isLampy = e => !e.sign && (e.lampy === undefined ? e.lampy = LAMPS.test(e.k) : e.lampy);
  const lampAtOf = e => { const p = e.p, street = e.k.startsWith('street'); return [e.x, street ? e.y - p.h + 5 : e.y - (e.up || 0) - (/^(floor|arc)/.test(e.k) ? p.h * 0.8 : p.h * 0.55), street ? 12 : Math.max(5, Math.min(p.w, p.h) / 2 + 3)]; };
  function decorNear(x, y, r, cb) { if (!decorBy.size) return; for (let j = Math.floor((y - r) / DC); j <= Math.floor((y + r) / DC); j++) for (let i = Math.floor((x - r) / DC); i <= Math.floor((x + r) / DC); i++) for (const e of decorBy.get(i + ',' + j) || []) if (!e.sign && Math.abs(e.x - x) < r && Math.abs(e.y - y) < r) cb(e); }
  /** the lights that belong to this lamp: what shines from it, and in a big room its share of the light that has no lamp of its own */
  function lightsOf(e) {
    const own = [], T = TILE; let M = null; for (const m of MAP.rooms || []) if (e.x >= m.x0 * T && e.x < (m.x1 + 1) * T && e.y + 6 >= m.y0 * T && e.y + 6 < (m.y1 + 1) * T) { M = m; break; }
    const mates = []; if (M && e.up !== undefined) decorNear((M.x0 + M.x1 + 1) * T / 2, (M.y0 + M.y1 + 1) * T / 2, Math.max(M.x1 - M.x0, M.y1 - M.y0) * T / 2 + 30, q => { if (q !== e && isLampy(q) && q.up !== undefined && q.x >= M.x0 * T && q.x < (M.x1 + 1) * T && q.y + 6 >= M.y0 * T && q.y + 6 < (M.y1 + 1) * T) mates.push(q); });
    for (const L of light.lights.values()) { if (!L.static || L.dead) continue; const d = Math.hypot(L.x - e.x, L.y - e.y); if (d < 16) { own.push(L); continue; } if (!M || !L.room || L.x < M.x0 * T || L.x >= (M.x1 + 1) * T || L.y < M.y0 * T || L.y >= (M.y1 + 1) * T || !mates.length && e.up === undefined) continue; if (!mates.some(q => Math.hypot(q.x - L.x, q.y - L.y) < d)) own.push(L); }
    return own;
  }
  /** is this one lit at all? (worked out the first time somebody wants to know) */
  function lampLit(e) { if (e.out) return false; if (!e.glows) { e.glows = []; for (const L of light.lampsIn(e.x - 1, e.y - 1, e.x + 1, e.y + 1)) if (Math.hypot(L.x - e.x, L.y - e.y) < 16) e.glows.push(L); if (e.glows.some(L => L.flicker > 0.2)) e.sick = true; } return e.glows.some(L => L.on && !L.dead); }
  /** k: its place in MAP.decor. quiet: it was broken before you came */
  function lampDown(k, quiet) {
    const e = MAP.decor && MAP.decor[k]; if (!e || e.out || !isLampy(e) || !e.p) return false; const was = lampLit(e); e.out = true; lampOut.add(k); for (const L of lightsOf(e)) { L.dead = true; L.on = false; } if (quiet) return true; const [x, y] = lampAtOf(e), fy = e.y + 3; if (was && talk && NET.role !== 'client') talk.saw('lampout', e.x, fy);
    Snd.play('glassbreak', {x: e.x, y: fy, vol: 0.7, rate: 1.35 + Math.random() * 0.25}); if (was) { Snd.play('zap', {x: e.x, y: fy, vol: 0.4, rate: 1.4}); flashLight(e.x, fy, 90, 1.6, [0.85, 0.93, 1], 0.07); fx.emit('flashsparks', e.x, fy, {z: Math.max(2, fy - y), count: [9, 14], speed: [15, 70]}); } fx.emit('chips', e.x, fy, {z: Math.max(2, fy - y), dir: Math.PI / 2, colors: ['#e8f4f8', '#b9d4de', '#8fb0bd'], count: [6, 10]}); return true;
  }
  /** whoever's shot it was tells the others */
  function shootLamp(e) { const k = MAP.decor.indexOf(e); if (k < 0 || !lampDown(k)) return; if (NET.role) NET.tell('lx', k); }
  const lampRules = () => !NET.role || NET.role === 'server';
  /** the lamp at the crosshair, if there's one there and nothing in the way */
  function lampAimed(ax, ay) { let b = null, bd = 1e9; decorNear(ax, ay + 20, 70, e => { if (e.out || !isLampy(e) || !e.p) return; const [x, y, r] = lampAtOf(e), d = Math.hypot(x - ax, y - ay); if (d < r + 3 && d < bd) { bd = d; b = e; } }); if (!b) return null; const tx = b.x, ty = b.y + (b.up !== undefined ? 5 : 2), d = Math.hypot(tx - pl.x, ty - pl.y) || 1, k = b.up !== undefined ? 1 : Math.max(0, d - 14) / d; return open2(pl.x, pl.y, pl.x + (tx - pl.x) * k, pl.y + (ty - pl.y) * k) ? b : null; }          /* (a lamp that stands on the ground is in its own way) */
  /** a bullet went into the wall here: the lamp that hangs there */
  function lampOnWall(x, y) { if (!lampRules()) return; decorNear(x, y, 26, e => { if (e.up !== undefined && !e.out && isLampy(e) && e.p && Math.abs(e.x - x) < e.p.w / 2 + 1.5 && Math.abs(e.y - y) < 7) shootLamp(e); }); }
  function lampsBlast(x, y, r) { if (!lampRules() || !(r > 8)) return; decorNear(x, y, r, e => { if (!e.out && isLampy(e) && Math.hypot(e.x - x, e.y - y) < r && (e.up === undefined || open2(x, y, e.x, e.y + 5))) shootLamp(e); }); }
  // ---- furniture can be taken apart for what it's made of, and smashed for less (craft.js knows what's in it). Gone is gone, for everybody
  const goneDecor = new Set(), handy = it => !!it && (hammerIn(it) || /^(hammer|sledgehammer|fireaxe|sawaxe|brickmaul)$/.test(it.key)), madeOf = e => e && !e.sign && e.p && !e.gone ? CF.furniture(e.p) : null;
  /** k: its place in MAP.decor. how: 'apart', 'hands', 'smash', 'fall'. quiet: it went before you came */
  function decorDown(k, how, quiet) {
    const e = MAP.decor && MAP.decor[k]; if (!e || e.gone || !e.p) return false; const f = CF.furniture(e.p), host = NET.role !== 'client', fy = e.y + 2, drop = (it, v = 30) => { const a = Math.random() * 6.283; spawnItem(it, e.x + (Math.random() - 0.5) * 8, e.y + 3, {z: 7, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, vz: 50 + Math.random() * 40, va: (Math.random() - 0.5) * 8}); };
    if (!quiet && host) { if (e.box) for (const it of stuffBox(e).slots || []) if (it) drop(it); if (how === 'smash') for (const [i, n] of CF.salvage(e.p, 'smash').sort(() => Math.random() - 0.5).slice(0, 2)) { const max = window.Inv.DEFS[i].stack || 1; for (let m = n; m > 0; m -= max) drop(window.Inv.make(i, Math.min(m, max)), 46); } }
    if (isLampy(e) && !e.out) lampDown(k, true); e.gone = true; goneDecor.add(k); if (e.C) e.C.dead = true; for (const L of light.lights.values()) if (L.static && !L.dead && Math.hypot(L.x - e.x, L.y - e.y) < 14) { L.dead = true; L.on = false; }
    const B = decorBy.get(Math.floor(e.x / DC) + ',' + Math.floor(e.y / DC)), i = B ? B.indexOf(e) : -1; if (i >= 0) B.splice(i, 1);
    if (e.B && MAP.thing) { const S = []; for (let j = 0; j < (e.d || 1); j++) for (let q = 0; q < (e.w || 1); q++) { const c = (e.ty - j) * MW + e.tx + q; if (MAP.thing[c] !== k) continue; MAP.thing[c] = -1; if (solid[c] === 5) { solid[c] = 0; S.push(c); if (NAV) NAV.open(c); if (miniBase) miniBase[c] = 0xff2f2620; } } horde.opened(S); }
    if (e.B) { const T = []; decorNear(e.x, e.y - 4, 34, q => { if (q !== e && q.up > 0 && !q.B && q.p && !q.p.wall && !q.p.hang && q.x > e.B[0] - 1 && q.x < e.B[2] + 1 && q.y > e.B[1] - 8 && q.y < e.B[3] + 6) T.push(q.n); }); for (const q of T) decorDown(q, 'fall', quiet); }          // (what stood on it)
    if (quiet) return true; const wood = !f || !f.metal, glass = f && f.parts[0][0] === 'glassbits', big = e.p.w * e.p.h > 500, col = wood ? ['#8a5a30', '#b98348', '#5e3a1c'] : ['#8f989e', '#5d666c', '#c3ccd1'];
    if (how === 'fall') { Snd.play('glassbreak', {x: e.x, y: fy, vol: 0.35, rate: 1.5}); return true; } if (how === 'smash') { Snd.play(glass ? 'glassbreak' : wood ? 'woodbreak' : 'clankbig', {x: e.x, y: fy, vol: 1, rate: big ? 0.85 : 1.05}); if (near01(e.x, e.y, 120)) shake(0.12 * near01(e.x, e.y, 120)); fx.emit('impactdust', e.x, fy, {z: 6, dir: Math.random() * 6.28, count: [8, 12]}); }
    fx.emit('chips', e.x, fy, {z: 8, dir: Math.random() * 6.283, colors: col, count: how === 'smash' ? [12, 18] : [5, 8]}); return true;
  }
  // ---- walls: only the last of the giants goes through them (kan.js). A wall that's gone is floor, for everybody and for good
  const goneWalls = new Set(), wallCols = new Map(); let roofT = 0, houses = null;
  /** the walls, windows and doors with their middle in that circle which can go: there's ground behind them, not rock, and it isn't the edge of the map */
  function wallsNear(x, y, r, thick = 2) {
    const L = [], free = (a, b) => a > 1 && b > 1 && a < MW - 2 && b < MH - 2 && !(solid[b * MW + a] >= 1 && solid[b * MW + a] <= 3), sides = (a, b, i, j) => { let p = false, q = false; for (let n = 1; n <= thick; n++) { p = p || free(a + i * n, b + j * n); q = q || free(a - i * n, b - j * n); } return p && q; };
    for (let b = Math.max(3, Math.floor((y - r) / TILE)); b <= Math.min(MH - 4, Math.floor((y + r) / TILE)); b++) for (let a = Math.max(3, Math.floor((x - r) / TILE)); a <= Math.min(MW - 4, Math.floor((x + r) / TILE)); a++) { const v = solid[b * MW + a]; if (!(v >= 1 && v <= 3) && !doors.at(a, b) || Math.hypot(Math.max(0, Math.abs(a * TILE + 8 - x) - 6), Math.max(0, Math.abs(b * TILE + 8 - y) - 6)) > r) continue; if (v === 1 && !sides(a, b, 1, 0) && !sides(a, b, 0, 1)) continue; L.push(b * MW + a); }
    return L;
  }
  /** what such a wall is made of, as colours */
  function wallInks(f) { let C = wallCols.get(f); if (C) return C; C = []; const c = WALLS && WALLS.front[4 * f]; if (c) { const d = c.getContext('2d').getImageData(0, 2, TILE, WALL_H - 5).data; for (let q = 0; q < 7; q++) { const i = ((q * 37 + 5) % (d.length / 4)) * 4; C.push([d[i], d[i + 1], d[i + 2]]); } } else C.push([150, 142, 124]); wallCols.set(f, C); return C; }
  /** they come down. (dx, dy): which way it flies. quiet: it was so before you came */
  function wallsDown(L, dx, dy, quiet) {
    const S = [], K = new Set(), N4 = [1, -1, MW, -MW], N8 = [...N4, MW + 1, MW - 1, -MW + 1, -MW - 1], key = (a, b) => K.add(Math.floor(a * TILE / PC5) + ',' + Math.floor(b * TILE / PC5)); let X = 0, Y = 0, sound = 0;
    for (const c of L) {
      const tx = c % MW, ty = (c / MW) | 0, v = solid[c], D = doors.at(tx, ty); if (!(v >= 1 && v <= 3) && !D || goneWalls.has(c)) continue;
      if (D && D.glass !== undefined) { if (D.glass && !quiet) Snd.play('glassbreak', {x: tx * TILE + 8, y: ty * TILE + 8, vol: 1, rate: 0.8, merge: 0.05}); doors.unpane(D); } else if (D) { if (D.planks) { const p = D.planks; D.planks = null; works.wreck(p, {}); } doors.remove(D); }
      const of = skinFAt(tx, ty); solid[c] = 0; hush[c] = 0; goneWalls.add(c); S.push(c); X += tx * TILE + 8; Y += ty * TILE + 8; if (v === 1 || D && D.glass !== undefined) sound++;
      if (MAP.floor) { let f = -1, inn = 0, out = 0; for (const q of N8) { const e = c + q; if (solid[e] >= 1 && solid[e] <= 3 && solid[e] !== 3) continue; const i = MAP.inner ? MAP.inner[e] : 0; if (i) inn++; else out++; if (f < 0 || i && !(MAP.inner && MAP.inner[f])) f = e; } if (f >= 0) MAP.floor[c] = MAP.floor[f]; if (MAP.inner) MAP.inner[c] = inn && !out ? 1 : 0; }
      for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) key(tx + a, ty + b); if (miniBase) miniBase[c] = 0xff2f2620; if (MAP.thing && MAP.thing[c] >= 0) MAP.thing[c] = -1;
      S[S.length - 1] = [c, of];
    }
    if (!S.length) return 0; const C = S.map(q => q[0]); X /= S.length; Y /= S.length; horde.opened(C); if (NAV) { for (const c of C) NAV.open(c); for (const c of C) NAV.open(c); for (const c of C) NAV.join(c); } if (GROUND && GROUND.renew) GROUND.renew(K); clearTimeout(roofT); roofT = setTimeout(makeRoof, quiet ? 0 : 260);
    // what hung there comes down with it, and no sign stays in the air
    for (const [c] of S) { const x = c % MW * TILE + 8, y = ((c / MW) | 0) * TILE + 8, F = []; light.touch(x, y); for (const B of [decorBy.get(Math.floor(x / DC) + ',' + Math.floor(y / DC))]) if (B) for (let q = B.length - 1; q >= 0; q--) if (B[q].sign && Math.abs(B[q].x - x) < 20 && Math.abs(B[q].y - y - 6) < 14) B.splice(q, 1); decorNear(x, y + 6, 20, e => { if (!e.gone && e.p && (e.p.wall || e.p.hang || e.up !== undefined && !e.B) && Math.abs(e.x - x) < 13 && e.y - y > -6 && e.y - y < 16) F.push(e.n); }); for (const k of F) decorDown(k, quiet ? '' : 'fall', true); }
    // lumps of it on the ground: the same ones on every computer
    for (const [c, f] of S) { const r = diceOf(c + 1), tx = c % MW, ty = (c / MW) | 0, I = wallInks(f); for (let n = 0; n < 11; n++) { const u = n < 4 ? 0.2 : r(), x0 = Math.round(tx * TILE + r() * 16 + dx * u * 34 + (r() - 0.5) * 14 * u), y0 = Math.round(ty * TILE + 3 + r() * 12 + dy * u * 26 + (r() - 0.5) * 10 * u); if (wallAt(x0 >> 4, y0 >> 4)) continue; const w = 1 + Math.floor(r() * (n < 5 ? 5 : 3)), h = 1 + Math.floor(r() * (n < 5 ? 3 : 2)), q = I[Math.floor(r() * I.length)]; for (let j = 0; j <= h; j++) for (let i = 0; i < w; i++) { const k = j === h ? -1 : j === 0 ? 1.18 : 0.94; if (k < 0) groundPut(x0 + i, y0 + j, 12, 10, 8, 0.42); else groundPut(x0 + i, y0 + j, Math.min(255, q[0] * k), Math.min(255, q[1] * k), Math.min(255, q[2] * k), 1); } } for (let n = 0; n < 9; n++) { const q = I[Math.floor(r() * I.length)]; groundPut(Math.round(tx * TILE + r() * 24 - 4 + dx * r() * 30), Math.round(ty * TILE + r() * 22 - 3 + dy * r() * 24), q[0], q[1], q[2], 0.55); } }
    if (quiet) return S.length; const a = Math.atan2(dy, dx), n = Math.min(1, S.length / 6), nr = near01(X, Y, 620); cam.trauma = Math.min(1, cam.trauma + (0.35 + 0.4 * n) * nr); if (nr > 0.03) { cam.thump = Math.max(cam.thump || 0, 7 * nr * (0.5 + n)); cam.thumpAt = performance.now(); } noiseAt('crash', X, Y, 420, 11);
    if (sound) { Snd.play('wallslam', {x: X, y: Y, vol: 1.6 + n, rate: 0.58}); Snd.play('blockbreak', {x: X, y: Y, vol: 1.5 + n, rate: 0.5}); Snd.play('explosionsmall', {x: X, y: Y, vol: 1 + 0.5 * n, rate: 0.5}); Snd.play('boomdirt', {x: X, y: Y, vol: 1.2, rate: 0.9, delay: 0.14}); Snd.play('blockbreak', {x: X, y: Y, vol: 0.8, rate: 0.75, delay: 0.32}); }
    const step = Math.max(1, Math.ceil(S.length / 14)); S.forEach(([c, f], i) => { if (i % step) return; const x = c % MW * TILE + 8, y = ((c / MW) | 0) * TILE + 12, col = wallInks(f).map(q => '#' + q.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')); for (const z of [4, 14, 26]) fx.emit('chips', x, y, {z, dir: a + (Math.random() - 0.5) * 1.3, spread: 1.6, speed: [50, 190], colors: col, count: [5, 9]}); for (const z of [2, 12, 24]) fx.emit('impactdust', x, y, {z, dir: a + (Math.random() - 0.5) * 2, count: [7, 11], colors: ['#d8d0bc', '#b5ad97', '#8c8674', col[0]]}); if (i % (2 * step) === 0) fx.emit('debris', x, y, {count: [8, 13]}); });
    return S.length;
  }
  /** it goes, and the others are told */
  function furnGone(e, how) { if (e.gone || NET.role && !NET.may()) return; const k = e.n; if (NET.role === 'client') NET.tell('fg', k, how); if (decorDown(k, how) && NET.role === 'server') NET.tell('fg', k, how); }
  /** something hit it hard. Whoever runs the world keeps count */
  function hurtDecor(e, dmg) { const f = madeOf(e); if (!f || !(dmg > 0)) return; if (NET.role === 'client') { NET.tell('fh', e.n, Math.round(dmg)); return; } e.hp = (e.hp === undefined ? f.hp : e.hp) - dmg; if (e.hp <= 0) furnGone(e, 'smash'); }
  function decorBlast(x, y, r, dmg) { if (NET.role === 'client' || !(r > 8)) return; const L = []; decorNear(x, y, r, e => { const d = Math.hypot(e.x - x, e.y - 4 - y); if (d < r && madeOf(e) && (d < 20 || open2(x, y, e.x, e.y + 5))) L.push([e, d]); }); for (const [e, d] of L.slice(0, 40)) if (!e.gone) hurtDecor(e, dmg * (1 - 0.7 * d / r)); }
  /** your hands (and a tool, if you've got one in them) on a piece of furniture */
  function salvageWork(e) {
    const f = madeOf(e); if (!f) { Snd.play('uideny'); return; } const tool = handy(pl.inv.hand); handWork(e.x, e.y - 3, f.t * (tool ? 1 : 1.9), f.soft ? 'wrap' : f.metal ? 'scrape' : tool ? 'hammer' : 'woodcrack', () => { if (e.gone) { Snd.play('uideny'); return; } const how = tool ? 'apart' : 'hands', L = CF.salvage(e.p, how), x = e.x, y = e.y; furnGone(e, how); for (const [k, n] of L) works.C.give(k, Math.ceil(n * MOD.v.apart * cv(pl).apart - 0.01), x, y + 3, pl); pl.inv.ver++; });
  }
  function bulletHitsDecor(b, q, x, y) {
    const e = q.e, z = bullets.z[b], dx = bullets.dx[b], dy = bullets.dy[b], metal = /fridge|locker|safe|metal|vending|container|machine|barrel|boiler|skip|cabinet/.test(e.k), back = Math.atan2(-dy, -dx); shotPast[b] = e; if (Math.random() > e.stop) return 0.85; if (NET.role !== 'client') hurtDecor(e, bullets.dmg[b] * 0.3);
    fx.emit('impactpop', x, y, {z}); fx.emit('chips', x, y, {z, dir: back, count: [3, 6], colors: metal ? ['#8f989e', '#5d666c', '#c3ccd1'] : ['#8a5a30', '#b98348', '#5e3a1c']}); if (metal) fx.emit('bsparks', x, y, {z, dir: back, count: [6, 10]}); Snd.play(metal ? 'bullethitmetal' : 'woodcrack', {x, y, vol: 0.7, rate: 0.95 + Math.random() * 0.15, merge: 0.03}); return 'stop';
  }
  /** a cupboard, a fridge, a crate: something with room in it, as a thing you can open */
  function stuffBox(e) { return e.C || (e.C = {stuff: true, e, plain: !e.box, x: e.x, y: e.y - 3, cx: e.x, cy: e.y - 3, shut: undefined, D: {n: e.p.n}, get slots() { return e.box ? e.slots || stock(e) : null; }}); }
  /** the depo that spot is in, if any */
  const depoAt = (x, y) => { const L = MAP.depos; if (L) for (const d of L) if (x > d.x * TILE && x < (d.x + d.w) * TILE && y > d.y * TILE && y < (d.y + d.h) * TILE) return d; return null; };
  /** the traps that come with the map (the depos). Whoever runs the world sets them out; everybody else hears of them */
  function setTraps() { if (NET.role === 'client' || !MAP.traps || !MAP.traps.length) return; WK.hush(() => { for (const q of MAP.traps) { if (!BD.DEFS[q.k]) continue; const s = works.can(q.k, q.x, q.y, !!q.up, {x: q.x, y: q.y}, true, q.a || 0); if (s.no) continue; const p = works.place(q.k, {...s, a: q.a || 0, map: true, veil: q.veil}, null); if (q.bomb) { p.bomb = window.Inv.make(q.bomb); p.st = 'set'; } } }); }
  /** guns are rare, what goes into them isn't: most guns that would lie somewhere are a few magazines' worth of their ammo instead, and there's more of all ammo.
   *  Gives [key, how many]. hoard: in a depot (more of them stay guns) */
  const GUNSTAY = {loose: 0.2, hoard: 0.4}, STRAY = ['ammo9', 'ammo9', 'ammo9', 'shells12', 'shells12', 'ammo556', 'ammo762x39', 'ammo45', 'ammo308'];
  function rarer(k, n, hoard, most = 99) {
    const g = GN.DEFS[k], D = window.Inv.DEFS, am = g && window.Inv.AMMO[g.cal], top = q => Math.min(most, D[q].stack || 1);
    if (am && D[am]) { if (Math.random() < (hoard ? GUNSTAY.hoard : GUNSTAY.loose)) return [k, 1]; const c = Math.max(6, Math.min(40, g.cap || 8)); return [am, Math.min(top(am), Math.round(c * (0.8 + Math.random() * 1.2)))]; }
    if (/^ammo|^shells/.test(k) && D[k]) return [k, Math.min(top(k), Math.ceil(n * (1.5 + Math.random() * 0.7)))];
    if (!hoard && Math.random() < 0.07) { const q = STRAY[(Math.random() * STRAY.length) | 0]; if (D[q]) return [q, 5 + (Math.random() * (q === 'ammo9' ? 20 : 11) | 0)]; }
    return [k, n];
  }
  function stock(e) { const I = window.Inv, L = (CT.LOOT[e.box.kind] || CT.LOOT.any).slice(), n = Math.max(4, Math.min(18, e.box.n)), S = e.slots = Array(n).fill(null); if (NET.role === 'client') return S; const hoard = depoAt(e.x, e.y); let k = hoard ? Math.ceil(n * (0.45 + Math.random() * 0.4)) : Math.random() < 0.09 ? 0 : 1 + (Math.random() * Math.min(6, n / 2.2) | 0); if (hoard) L.splice(0, L.length, ...CT.LOOT['depo_' + hoard.kind]); while (k-- > 0 && L.length) { const [key, m] = L.splice(Math.random() * L.length | 0, 1)[0].split(' '), D = I.DEFS[key]; if (!D) continue; const [k2, n2] = rarer(key, m ? Math.max(1, Math.round(m * (0.4 + Math.random() * 0.6))) : 1, !!hoard); S[Math.random() * n | 0] = I.make(k2, Math.min(I.DEFS[k2].stack || 1, n2)); } return S; }

  // ---------------------------------------------------------------- collision (box at the feet)
  const HW = 5, HH = 3;
  function blocked(x, y) {
    const x0 = Math.floor((x - HW) / TILE), x1 = Math.floor((x + HW - .01) / TILE), y0 = Math.floor((y - HH) / TILE), y1 = Math.floor((y + HH - .01) / TILE);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (works.low.size) { const p = works.lowAt(tx, ty); if (p && x + HW > p.B[0] && x - HW < p.B[2] && y + HH > p.B[1] && y - HH < p.B[3]) return true; }
      const v = at(tx, ty); if (!v) continue; if (v === 5) { const e = decorAt(tx, ty); if (e && e.B && !(x + HW > e.B[0] && x - HW < e.B[2] && y + HH > e.B[1] && y - HH < e.B[3])) continue; return true; } if (v !== 3) return true;
      const B = doors.box(doors.at(tx, ty)); if (x + HW > B[0] && x - HW < B[2] && y + HH > B[1] && y - HH < B[3]) return true;      // a shut door: just the panel, so you can stand in the doorway
    }
    for (const p of works.solids) if (x + HW > p.B[0] && x - HW < p.B[2] && y + HH > p.B[1] && y - HH < p.B[3]) return true;          // (chests and posts)
    return false;
  }
  function move(e, dx, dy) {
    let hitX = false, hitY = false;
    if (dx) { if (!blocked(e.x + dx, e.y)) e.x += dx; else { hitX = true; const s = Math.sign(dx); let k = 0; while (k < Math.abs(dx) && !blocked(e.x + s * .25, e.y)) { e.x += s * .25; k += .25; } } }
    if (dy) { if (!blocked(e.x, e.y + dy)) e.y += dy; else { hitY = true; const s = Math.sign(dy); let k = 0; while (k < Math.abs(dy) && !blocked(e.x, e.y + s * .25)) { e.y += s * .25; k += .25; } } }
    return {hitX, hitY};
  }

  // ---------------------------------------------------------------- helpers
  const groundDust = (x, y) => mode === 'horde' ? ['#7d8894', '#66717c', '#535c66'] : floorAt(x, y) ? FLOOR_DUST[floorAt(x, y)] : sandAt(x, y) > 0.5 ? null : ['#c9cf98', '#a9b77a', '#86985c'];
  function feet(x, y, f, which) {
    if (f === 0 || f === 3) return [x + (which ? 3 : -3), y];
    return [x + (f === 2 ? 1 : -1) * (which ? 3 : -2), y];
  }
  const feel = {shake: 1, fx: 1, marks: true, hints: true, fps: true};
  /** a heavy step near you: the picture drops and settles, on top of the shaking */
  const thumpNow = () => { const t = cam.thumpT = (performance.now() - (cam.thumpAt || -9e9)) / 1000; return t > 0.5 ? 0 : cam.thump * Math.exp(-9 * t) * Math.cos(t * 42) * feel.shake; };
  function shake(a) { if (pl === ME) cam.trauma = Math.min(1, cam.trauma + a); }
  const deadBuf = [];
  /** kill zombies within r of (x, y): they become ragdolls thrown away from the hit (or play the old death animation) */
  function killAt(x, y, r, power) {
    deadBuf.length = 0;
    const n = horde.kill(x, y, r, deadBuf, opts.ragdolls);
    for (const d of deadBuf) {
      if (opts.ragdolls) rag.spawn(d.x, d.y, d.vx, d.vy, d.face, d.variant, x, y + 8, power, d.miss);
      bloodSpray(d.x, d.y, x, y + 8, power);
    }
    return n;
  }

  // ---------------------------------------------------------------- gore
  // Wounds and cut-off parts are painted into the body's stain map (stains.js), so they stay on that spot of the
  // body through every frame; droplets, chunks, gibs and pools are world things (gore.js).
  const REF = S.refParts, PBIT = window.Ragdolls.PART;
  // parts named as the front view tags them ('armL' = the arm on the screen-left when facing you), with the
  // part's code in each view's reference pose (down, left, right, up)
  const CUT_CODES = {head: ['h', 'h', 'h', 'h'], armL: ['a', 'f', 'n', 'b'], armR: ['b', 'n', 'f', 'a'], legL: ['l', 'F', 'N', 'r'], legR: ['r', 'N', 'F', 'l'], torso: ['t', 't', 't', 't']};
  const gore = new window.Gore({tile: TILE, isSolid: (tx, ty) => at(tx, ty), angles: S.parts.angles,
    ground: (x, y, type, p) => stains.splatGround(x, y, type, p, groundPut), wall: wallSplat,
    onDrip: (x, y) => window.Snd.play('blooddrip', {x, y, vol: 0.9, merge: 0.3})});
  function wallSplat(x, y, z, power) {
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE); if (!wallAt(tx, ty) || tx < 0 || ty < 0 || tx >= MW || ty >= MH) return;
    const slot = stains.wallSlot(tx, ty); if (slot < 0) return;
    const ly = y - ty * TILE;
    if (ly > TILE - 5 && !wallAt(tx, ty + 1) && z < WALL_H) stains.splatWall(slot, 'front', x - tx * TILE, Math.max(0, WALL_H - 1 - z), 'blood', power);
    else stains.splatWall(slot, 'top', x - tx * TILE, Math.max(1, Math.min(TILE - 2, ly)), 'blood', power * 0.8);
  }
  /** a body pixel of `part` in view v of a reference pose (for aiming a wound) */
  function partPixel(ref, part, v) {
    const code = CUT_CODES[part][v], m = ref[v], pts = [];
    for (let k = 0; k < m.length; k++) if (m[k] === code) pts.push(k);
    if (!pts.length) for (let k = 0; k < m.length; k++) if (m[k] !== '.' && k / S.w > 10 && k / S.w < 30) pts.push(k);
    const p = pts[(rnd() * pts.length) | 0] || 20 * S.w + 16;
    return [p % S.w, Math.floor(p / S.w)];
  }
  function nearestZombie(x, y, r) {
    let best = -1, bd = r * r;
    const n = horde.query(x - r, y - r, x + r, y + r + 16, zbuf);
    for (let k = 0; k < n; k++) { const i = zbuf[k]; if (!horde.alive[i]) continue; const d = (horde.x[i] - x) ** 2 + (horde.y[i] - 10 - y) ** 2; if (d < bd) { bd = d; best = i; } }
    return best;
  }
  /** a wound where it was hit: a hole in the sprite with raw flesh, blood down the body, and it keeps bleeding */
  function woundZombie(i, hx, hy, power = 1, part = null) {
    if (horde.kind[i]) return;
    if (NET.role && !NET.replay) { if (!NET.mayZ(i)) return; NET.wound(i, hx, hy, power, part); }
    const slot = zombieStain(i); if (slot < 0) return;
    const view = M.dirOf(hx - horde.x[i], hy - horde.y[i]), m = SIL.zomb && SIL.zomb[view];
    const parts = ['torso', 'head', 'armL', 'armR'], [px, py] = partPixel(REF.zomb, part || parts[(Math.random() * parts.length) | 0], view);
    stains.woundEntity(slot, view, px, py, power, m);
    if (Math.random() < 0.5) { const side = view === 0 || view === 3 ? 1 + (Math.random() < .5 ? 0 : 1) : (Math.random() < .5 ? 0 : 3), [qx, qy] = partPixel(REF.zomb, 'torso', side); stains.woundEntity(slot, side, qx, qy, power * 0.6, SIL.zomb && SIL.zomb[side]); }
    horde.bleed[i] = Math.min(3, horde.bleed[i] + 0.9 * power);
    const away = Math.atan2(horde.y[i] - hy, horde.x[i] - hx);
    gore.spray(horde.x[i], horde.y[i], 15, away, 0.7 * power); gore.mist(horde.x[i], horde.y[i], 15, 0.4 * power);
    if (!NET.replay) horde.hit(i, Math.cos(away) * 60, Math.sin(away) * 60);
  }
  /** cut a part off: gone from the sprite in every frame, flies away as a gib, the stump pumps blood */
  function severZombie(i, part, hx, hy) {
    const odd = horde.kind[i]; if (odd === 1 || odd && horde.hp[i] > 0 && !NET.replay) return false;          // (the special ones only lose anything as they fall)
    const bit = 1 << PBIT[part];
    if (horde.miss[i] & bit || !NET.replay && !NET.mayZ(i)) return false;
    const slot = odd ? 0 : zombieStain(i); if (slot < 0) return false; if (NET.role && !NET.replay) NET.sever(i, PBIT[part]);
    if (!odd) stains.cutEntity(slot, REF.zomb, CUT_CODES[part]);
    horde.miss[i] |= bit;
    const x = horde.x[i], y = horde.y[i], away = Math.atan2(y - hy, x - hx), sp = 70 + Math.random() * 60;
    const z = part === 'head' ? 26 : part.startsWith('arm') ? 17 : 7;
    gore.gib({x, y, z, vx: Math.cos(away) * sp, vy: Math.sin(away) * sp * 0.8, vz: 80 + Math.random() * 70, src: 0, variant: vOf(i), part: PBIT[part], va: (Math.random() - 0.5) * 36});
    gore.spray(x, y, z, away, 1.3); gore.mist(x, y, z, 0.7); gore.chunks(x, y, z, 0.5, 3);
    Snd.play('gore', {x, y, vol: 0.8, merge: 0.15});
    horde.bleed[i] = 3; horde.spurt[i] = 3.5;
    shake(0.1);
    if (part === 'head' || part.startsWith('leg')) {                 // no head or no leg: it goes down
      deadBuf.length = 0; horde.killOne(i, deadBuf, opts.ragdolls);
      for (const d of deadBuf) { if (opts.ragdolls) rag.spawn(d.x, d.y, d.vx, d.vy, d.face, d.variant, hx, hy, 0.8, d.miss); gore.pool(d.x, d.y, 1.2, 0.35); }
    }
    return true;
  }
  /** blown apart: every part flies, chunks and mist everywhere, the walls around get painted */
  function blastAt(x, y, r = 28) {
    deadBuf.length = 0;
    Snd.play('gore', {x, y, vol: 1}); Snd.play('gore', {x, y, vol: 0.7, delay: 0.08});
    horde.kill(x, y, r, deadBuf, true);
    for (const d of deadBuf) {
      const away = Math.atan2(d.y - y, d.x - x);
      for (let p = 0; p < NPARTS; p++) {
        if (d.miss & (1 << p)) continue;
        const a = away + (Math.random() - 0.5) * 2.4, sp = 80 + Math.random() * 140;
        gore.gib({x: d.x, y: d.y, z: 6 + Math.random() * 18, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.8, vz: 90 + Math.random() * 120, src: 0, variant: d.variant, part: p, va: (Math.random() - 0.5) * 50});
      }
      gore.chunks(d.x, d.y, 12, 1.4); gore.mist(d.x, d.y, 14, 1.5); gore.pool(d.x, d.y, 1.4, 0.2);
      bloodSpray(d.x, d.y, x, y, 1.8);
    }
    rag.impulse(x, y, r * 2.5, 320);
    fx.emit('bump', x, y, {count: [10, 16]}); fx.emit('debris', x, y, {count: [6, 10]});
    shake(0.4);
    return deadBuf.length;
  }
  /** you get hurt: a wound on that part of your body (and on the sprite), it bleeds until bandaged */
  function woundPlayer(part, power = 1, hurt = 12 * power) {
    const B = pl.body[part]; if (!B) return;
    const view = pl.face, [px, py] = partPixel(REF.surv, part, view);
    if (plStain >= 0) stains.woundEntity(plStain, view, px, py, power, SIL.surv && SIL.surv[view]);
    // where along the part it is (0 top .. 1 bottom), so a bandage goes on that spot later
    { const code = CUT_CODES[part][view], m = REF.surv[view]; let y0 = S.h, y1 = -1;
      for (let k = 0; k < m.length; k++) if (m[k] === code) { const y = (k / S.w) | 0; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      B.woundRel = y1 > y0 ? (py - y0) / (y1 - y0) : 0.5; }
    B.hp = Math.max(0, B.hp - 28 * power); cutPart(part, 0.6 * power, 0.1 * power); if (power > 0.5 && rnd() < 0.16 * power) breakBone(part, 0.4 + 0.3 * power);
    pl.vit.hp = Math.max(0, pl.vit.hp - hurt); pl.cause = 'shot';
    if (part === 'head') HP.concuss(pl, 0.3 * power);
    if (senses) senses.hurt(0.3 + 0.25 * power, Math.random() * Math.PI * 2);
    gore.spray(pl.x, pl.y, part === 'head' ? 26 : 15, Math.random() * Math.PI * 2, 0.8); gore.mist(pl.x, pl.y, 16, 0.5);
    shake(0.18); pokeHud();
  }
  /** bleeding zombies drip as they walk; fresh stumps pump */
  function updateBleeding(dt) {
    for (let i = 0; i < horde.count; i++) {
      if (!horde.alive[i] || horde.bleed[i] <= 0) continue;
      const b = horde.bleed[i];
      horde.bleed[i] = Math.max(0, b - dt * 0.12);
      if (Math.random() < dt * b * 5) gore.drip(horde.x[i], horde.y[i], 8 + Math.random() * 10);
      if (horde.spurt[i] > 0) {
        horde.spurt[i] -= dt;
        if (Math.random() < dt * 2.4) gore.spray(horde.x[i], horde.y[i], 18, Math.random() * Math.PI * 2, 0.45 + horde.spurt[i] * 0.12, 0.8);
      }
    }
  }

  /** horde test clicks: what happens to the zombie under the cursor */
  function goreClick(wx, wy) {
    if (opts.click === 'blast') { blastAt(wx, wy + 6); return; }
    const i = nearestZombie(wx, wy, 16);
    if (i < 0) { fx.emit('bump', wx, wy + 6, {count: [3, 5]}); return; }
    if (opts.click === 'wound') woundZombie(i, pl.x, pl.y - 8, 1);
    else if (opts.click === 'behead') severZombie(i, 'head', pl.x, pl.y);
    else if (opts.click === 'cut') {
      const left = ['armL', 'armR'].filter(p => !(horde.miss[i] & (1 << PBIT[p])));
      if (left.length) severZombie(i, left[(Math.random() * left.length) | 0], pl.x, pl.y); else severZombie(i, Math.random() < .5 ? 'legL' : 'legR', pl.x, pl.y);
    }
  }

  // ---------------------------------------------------------------- lighting
  const STAND_WIN = [8, 8], STAND_SHUT = [WALL_H, WALL_H], STAND_OPEN = [WALL_H, WALL_H, WALL_H - 3], STAND_SIDE = [WALL_H, 0];
  const light = new window.Lighting({tile: TILE, res: 0.5, isSolid: (tx, ty) => wallAt(tx, ty) || doors.boarded > 0 && at(tx, ty) === 2 && !!doors.at(tx, ty).boards, stands: (tx, ty) => {
    const q = tx < 0 || ty < 0 || tx >= MW || ty >= MH ? null : doors.at(tx, ty); if (!q) return null; if (q.glass !== undefined) return STAND_WIN; return q.across ? q.shut || Math.abs(q.a) < 0.45 ? STAND_SHUT : STAND_OPEN : q.shut || Math.abs(q.a) < 0.3 ? STAND_SIDE : null;      // (a shut one in an up-down wall is lit like the top of that wall)
  }, panels: (x, y, R, seg) => {
    const P = [0, 0, 0, 0];
    for (const d of doors.around(x - R - 16, y - R - 16, x + R + 16, y + R + 16)) {
      if (Math.abs(d.cx - x) > R + 16 || Math.abs(d.cy - y) > R + 16) continue;
      if (d.shut) { const B = doors.box(d); if (d.across) seg(B[0], d.cy, B[2], d.cy); else seg(d.cx, B[1], d.cx, B[3]); } else {
        // nearly shut, it still fills its frame: no slivers of light past the hinge or the edge
        doors.panel(d, P); const ux = (P[2] - P[0]) / window.Doors.LEN, uy = (P[3] - P[1]) / window.Doors.LEN, more = Math.abs(d.a) < 0.45 ? 2 : 0; seg(P[0] - ux * 1.5, P[1] - uy * 1.5, P[2] + ux * more, P[3] + uy * more);
      }
    }
  }});
  // ---- what you can't see from where you stand is black, and nobody shows there (console: sight). Worked out like a light that shines from you, with walls and shut doors in its way
  let sightOn = false, hideOn = false, eyeL = null, eyeAt = '', eyeT = 0, maskC = null, maskVer = '', maskImg = null; const sight = new window.Lighting({tile: TILE, res: 0.5, isSolid: light.isSolid, stands: light.stands, panels: light.panels}); sight.ambient = [0, 0, 0]; sight.wallH = WALL_H;
  function lookOut(camX, camY, time) {
    const w = sightOn && !fly && !sceneCam ? watching() || ME : null; hideOn = !!w; if (!w) return; const LM = 24, X = camX - LM, Y = camY - LM, W = VW + 2 + LM * 2, H = VH + 2 + LM * 2 + WALL_H, x = w.x, y = w.y - 1, far = Math.ceil((Math.hypot(Math.max(Math.abs(x - X), Math.abs(X + W - x)), Math.max(Math.abs(y - Y), Math.abs(Y + H - y))) + 12) / 48) * 48, now = performance.now(), key = [Math.round(x * 2), Math.round(y * 2), X >> 2, Y >> 2, VW, MAP.seed].join();
    if (eyeL === null) eyeL = sight.add({flat: true}); sight.set(eyeL, {x, y, radius: far}); if (now - eyeT < (key === eyeAt ? 90 : eco ? 30 : 0) && sight.data) return; if (sight._busy && sight._on && sight.data) return; eyeAt = key; eyeT = now; if (!sight.far(X, Y, W, H, time, MAP.seed + '|' + MW + '|' + MAP.style)) sight.render(X, Y, W, H, time);
  }
  const seeAt = (x, y) => sight.data ? sight.sample(x, y)[0] : 1, seeSoft = v => Math.max(0, Math.min(1, (v - 0.12) * 2));
  /** how well somebody standing there can be seen, 0..1 (always 1 while walls hide nothing) */
  const seeK = (x, y, w = 5) => hideOn ? seeSoft(Math.max(seeAt(x, y - 1), seeAt(x - w, y - 1), seeAt(x + w, y - 1))) : 1;
  /** a thing that takes up room: seen if any of the ground round it is */
  function seeThing(e) { if (e.eyeV === sight.ver) return e.eyeK; const w = (e.p ? e.p.w : 16) / 2 + 3, b = e.B ? e.B[1] : e.y - 4, y = e.y + 3; let v = Math.max(seeAt(e.x, y), seeAt(e.x - w + 4, y), seeAt(e.x + w - 4, y)); if (v < 0.6 && e.B) v = Math.max(v, seeAt(e.x - w, (b + e.y) / 2), seeAt(e.x + w, (b + e.y) / 2), seeAt(e.x, b - 3), seeAt(e.x - w + 4, b - 3), seeAt(e.x + w - 4, b - 3)); e.eyeV = sight.ver; return e.eyeK = seeSoft(v); }
  const shaded = (l, k) => k > 0.99 ? l : l ? [l[0] * k, l[1] * k, l[2] * k] : [k, k, k];
  /** the same as a picture: as clear as what can be seen (whole: keeps only that of what's drawn there), or black where nothing can */
  function maskTop(tg, camX, camY, black) {
    const P = sight.pic; if (!P) return; const ver = P.ver + (black ? 'b' : ''); if (ver !== maskVer) { maskVer = ver; if (!maskC) maskC = document.createElement('canvas'); if (maskC.width !== P.width || maskC.height !== P.height || !maskImg) { maskC.width = P.width; maskC.height = P.height; maskImg = maskC.getContext('2d').createImageData(P.width, P.height); } const d = maskImg.data, s = P.bytes; for (let k = 0; k < s.length; k += 4) d[k + 3] = black ? 255 - s[k] : s[k]; maskC.getContext('2d').putImageData(maskImg, 0, 0); }
    tg.globalAlpha = 1; tg.globalCompositeOperation = black ? 'source-over' : 'destination-in'; const was = tg.imageSmoothingEnabled; tg.imageSmoothingEnabled = true; tg.drawImage(maskC, sight.ox - camX, sight.oy - camY, P.width / sight.res, P.height / sight.res); tg.imageSmoothingEnabled = was; tg.globalCompositeOperation = 'source-over';
  }
  // ambient light per time of day; at midnight there is none: only lamps, torches and fire show anything
  const LIGHT_MODES = {day: null, dusk: [0.6, 0.48, 0.52], night: [0.1, 0.12, 0.2], midnight: [0, 0, 0]};
  // Your eyes get used to the dark: stand away from any light and after a few seconds you make out a little (a dim,
  // cold grey), but the darker it is the grainier everything gets. Step into light and it's gone in a moment.
  const EYES = {day: 0, dusk: 0, night: 0.02, midnight: 0.007}, EYE_TINT = [0.86, 0.94, 1.1];
  let eyes = 0;
  // From one time of day to the next the light goes slowly. `lightMode` is what the picture is drawn as, `lightTo` where it's going (into the day it stays "dusk" until the last of the dark is gone)
  const DAWN = 52, LIT = [1, 1, 1]; let lightTo = 'day', baseNow = null, fadeA = null, fadeT = 0, fadeLen = 0;
  const baseLight = () => fadeA && baseNow || LIGHT_MODES[lightMode];
  function fadeLight(m, secs) {
    if (m === lightTo) return; const from = baseLight() || LIT; if (!secs) { setLightMode(m); return; } fadeA = from.slice(); baseNow = from.slice(); fadeT = 0; fadeLen = secs; const to = m; if (m === 'day' ? lightMode === 'day' : lightMode !== m) { const A = fadeA, B = baseNow; setLightMode(m === 'day' ? 'dusk' : m); fadeA = A; baseNow = B; light.ambient = B; } lightTo = to;
  }
  function stepLight(dt) {
    if (!fadeA) return; fadeT += dt; const k = Math.min(1, fadeT / fadeLen), e = k * k * (3 - 2 * k), B = LIGHT_MODES[lightTo] || LIT; if (k >= 1) { const m = lightTo; fadeA = null; if (lightMode !== m) setLightMode(m); else baseNow = null; return; }
    baseNow = B.map((v, i) => Math.round((fadeA[i] + (v - fadeA[i]) * e) * 250) / 250);
  }
  function updateEyes(dt) {
    stepLight(dt); const base = baseLight();
    if (!base) { eyes = 0; return; }
    // how much light from lamps and fire reaches you (what the map has above its ambient)
    const s = light.sample(pl.x, pl.y - 6), a = light.ambient;
    const lamp = Math.max(s[0] - a[0], s[1] - a[1], s[2] - a[2]);
    const want = lamp < 0.08 ? 1 : lamp < 0.2 ? (0.2 - lamp) / 0.12 : 0;
    eyes += (want - eyes) * (1 - Math.exp(-dt * (want > eyes ? 0.45 : 4)));   // ~4 s to adjust, ~0.5 s to lose it
    const k = EYES[lightMode] * eyes * (fadeA ? Math.max(0, 1 - Math.max(...base) * 3) : 1);
    const fl = sky.flash * 0.75; light.ambient = [base[0] + k * EYE_TINT[0] + fl * 0.8, base[1] + k * EYE_TINT[1] + fl * 0.88, base[2] + k * EYE_TINT[2] + fl];
  }
  // film grain in the dark: pre-made noise tiles, laid over the screen through the light map's darkness mask
  let grainCanvas = null, gctx = null, grainTiles = null, grainT = -1, grainOff = [0, 0, 0];
  const GRAIN_TILE = 160;
  function makeGrainTiles() {
    grainTiles = [];
    for (let n = 0; n < 4; n++) {
      const c = document.createElement('canvas'); c.width = c.height = GRAIN_TILE;
      const g = c.getContext('2d'), im = g.createImageData(GRAIN_TILE, GRAIN_TILE), d = im.data;
      for (let k = 0; k < d.length; k += 4) {
        const v = 6 + Math.random() * 38 | 0, r = Math.random();
        d[k] = v; d[k + 1] = v; d[k + 2] = v + 4; d[k + 3] = r * r * 255;      // dark specks, mostly very faint
      }
      g.putImageData(im, 0, 0); grainTiles.push(c);
    }
  }
  const reduceMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function drawGrain(time, w, h, camX, camY) {
    if (!grainCanvas || !light.dark) return;
    if (!grainTiles) makeGrainTiles();
    const rate = reduceMotion && reduceMotion.matches ? 4 : 30;            // new grain 30 times a second
    if (time - grainT >= 1 / rate || time < grainT) { grainT = time; grainOff = [Math.random() * GRAIN_TILE | 0, Math.random() * GRAIN_TILE | 0, Math.random() * 4 | 0]; }
    const g = gctx, T = grainTiles[grainOff[2]];
    if (grainCanvas.width !== w || grainCanvas.height !== h) { grainCanvas.width = w; grainCanvas.height = h; }
    g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h);
    g.globalAlpha = (lightMode === 'dusk' ? 0.15 : 0.3) + 0.25 * eyes;     // barely there; a touch more once your eyes adjust
    for (let y = -grainOff[1]; y < h; y += GRAIN_TILE) for (let x = -grainOff[0]; x < w; x += GRAIN_TILE) g.drawImage(T, x, y);
    g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in';
    g.imageSmoothingEnabled = true;
    g.drawImage(light.dark, light.ox - camX, light.oy - camY, light.dark.width / light.res, light.dark.height / light.res);
    g.imageSmoothingEnabled = false; g.globalCompositeOperation = 'source-over';
  }
  let lightMode = 'day', heldLight = 0;
  function setLightMode(m) {
    lightMode = lightTo = m; fadeA = null;
    // by day the light map holds only what lamps, torches and flashes add (no ambient), laid over everything with a
    // screen blend so it brightens; after dark it is the full light and multiplies the ground under the sprites
    light.ambient = LIGHT_MODES[m] || [0, 0, 0];
    for (const L of light.lights.values()) if (L.night) L.on = m !== 'day' && !L.dead && !MOD.out;      // (street lamps)
    light.canvas.hidden = false;
    light.canvas.classList.toggle('day', m === 'day');
    orderLayers();
    if (grainCanvas) grainCanvas.hidden = m === 'day';
    if (!LIGHT_MODES[m]) eyes = 0;
    if (topCanvas) topCanvas.hidden = renderer !== 'webgl' && m === 'day';
    const b = document.getElementById('lightBtn'); if (b) b.textContent = 'Light: ' + m[0].toUpperCase() + m.slice(1);
  }
  // Between walls there's a roof over your head, even though you look in from above: the daylight in there is what comes through windows and doors
  let roofIn = null, roofD = null, ROOF = null, roofCanvas = null, roofAt = '', roofAny = false, roofN = 0;
  function makeRoof() {
    ROOF = roofIn = roofD = null; roofAt = ''; light.setRoof(null); if (mode === 'horde') return; const n = MW * MH, D = new Uint8Array(n).fill(255), Q = [], out = c => c < 0 || c >= n || outdoors(c % MW * TILE + 8, (c / MW | 0) * TILE + 8), wall = c => solid[c] === 1 || solid[c] === 2 || solid[c] === 3 || !!doors.at(c % MW, c / MW | 0);
    let any = false; const inn = new Uint8Array(n); for (let c = 0; c < n; c++) if (!wall(c) && !out(c)) { inn[c] = 1; any = true; } if (!any) return;
    for (const w of doors.windows.concat(doors.doors)) { const c = w.ty * MW + w.tx, S = [c - 1, c + 1, c - MW, c + MW]; if (!S.some(q => q >= 0 && q < n && !inn[q] && !wall(q))) continue; const k = w.glass !== undefined ? 0 : 1; for (const q of S) if (inn[q] && D[q] > k) { D[q] = k; Q.push(q); } }      // (only the ones to the outside)
    for (let c = 0; c < n; c++) if (inn[c]) for (const q of [c - 1, c + 1, c - MW, c + MW]) if (!inn[q] && !wall(q) && D[c] > 0) { D[c] = 0; Q.push(c); }          // (a gate with nothing in it)
    for (let h = 0; h < Q.length; h++) { const c = Q[h]; if (D[c] > 11) continue; for (const q of [c - 1, c + 1, c - MW, c + MW]) if (inn[q] && D[q] > D[c] + 1) { D[q] = D[c] + 1; Q.push(q); } }
    roofD = D; roofIn = inn.slice(); for (let y = 1; y < MH - 1; y++) for (let x = 1; x < MW - 1; x++) { const c = y * MW + x; if (inn[c] || !wall(c)) continue; let open = false, some = false; for (const q of [c - 1, c + 1, c - MW, c + MW, c - MW - 1, c - MW + 1, c + MW - 1, c + MW + 1]) if (inn[q]) some = true; else if (!wall(q)) open = true; if (some && !open) roofIn[c] = 1; }          // (walls between rooms are under it too)
    ROOF = document.createElement('canvas'); ROOF.width = MW; ROOF.height = MH; const g = ROOF.getContext('2d', {willReadFrequently: true}),          /* (it's drawn into the light map: from the graphics card it would have to be fetched back for every picture, and everything waits for that) */
      I = g.createImageData(MW, MH), lv = [0.95, 0.89, 0.83, 0.78, 0.74, 0.71];
    for (let c = 0; c < n; c++) { let v = 1; if (inn[c]) v = D[c] > 5 ? 0.68 : lv[D[c]]; else if (wall(c) && [c - 1, c + 1, c - MW, c + MW].some(q => inn[q])) v = 0.86; I.data[c * 4] = I.data[c * 4 + 1] = Math.round(255 * v); I.data[c * 4 + 2] = Math.round(255 * Math.min(1, v + 0.03)); I.data[c * 4 + 3] = 255; } g.putImageData(I, 0, 0); roofN++; { const v = new Uint8Array(n); for (let c = 0; c < n; c++) v[c] = I.data[c * 4]; light.setRoof(v, MW, MH); }
  }
  /** after dark: less of what light there is outside gets in */
  light.shade = (g, ox, oy, s, cw, ch) => { if (!ROOF) return; g.save(); g.globalCompositeOperation = 'multiply'; g.imageSmoothingEnabled = true; g.drawImage(ROOF, ox / TILE, oy / TILE, cw / s / TILE, ch / s / TILE, 0, 0, cw, ch); g.restore(); };
  /** by day: a layer of its own over the picture, one dot a tile, smoothed by the browser */
  function drawRoof(camX, camY, tf0) {
    if (wholeNow()) return;
    if (!roofCanvas) return; const on = !!ROOF && lightMode === 'day'; if (roofCanvas.hidden === on) roofCanvas.hidden = !on; if (!on) return; const tx = Math.floor(camX / TILE) - 1, ty = Math.floor(camY / TILE) - 1, w = Math.ceil(VW / TILE) + 4, h = Math.ceil(VH / TILE) + 4, key = tx + ',' + ty + ',' + MW + ',' + MAP.seed;
    if (key !== roofAt) { roofAt = key; if (roofCanvas.width !== w) { roofCanvas.width = w; roofCanvas.height = h; } const g = roofCanvas.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.imageSmoothingEnabled = false; g.drawImage(ROOF, -tx, -ty); }
    const W = w * TILE * scale + 'px', H = h * TILE * scale + 'px'; if (roofCanvas.style.width !== W) { roofCanvas.style.width = W; roofCanvas.style.height = H; } roofCanvas.style.transform = tf0(tx * TILE, ty * TILE);
  }
  /** stack the screen's layers for the light mode. After dark: ground, the light map (multiplies the ground), the GPU's
   *  sprites and walls (lit by the same map), then the dark grain over all of it (so nothing is left clean and readable
   *  in the dark), then fire and the HUD bits. By day: ground, sprites, then the lamps' light added over both. */
  function orderLayers() {
    if (!canvas || !topCanvas) return;
    const seq = lightMode === 'day' ? [canvas, glCanvas, grainCanvas, roofCanvas, light.canvas, skyCanvas, topCanvas] : [canvas, light.canvas, glCanvas, grainCanvas, skyCanvas, topCanvas];
    let prev = null;
    for (const el of seq) { if (!el) continue; if (prev && prev.nextElementSibling !== el) prev.after(el); prev = el; }
  }
  function lightsForMap() {
    light.clear(); light.reset(); lampOut.clear(); goneDecor.clear(); goneWalls.clear(); if (ambient) ambient.clear();
    for (const [tx, ty] of torches) light.add({x: tx * TILE + 8, y: ty * TILE + 13, radius: 140, color: [1, 0.64, 0.34], power: 1.25, flicker: 0.16, static: true});
    for (const q of MAP.lights || []) light.add(Object.assign({}, q, {on: !q.night || lightMode !== 'day'}));
    heldLight = light.add({radius: 210, color: [1, 0.96, 0.84], power: 1.15, on: false});
  }
  /** what you hold may be a light: a flashlight throws a cone where you aim, a torch glows around you */
  /** from (x0, y0) toward (x1, y1), the last point that is still out in the open, kept a bit off any wall */
  function openPoint(x0, y0, x1, y1, gap = 1.5) {
    const d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d * 2));
    const free = (x, y) => !at(Math.floor((x - gap) / TILE), Math.floor((y - gap) / TILE)) && !at(Math.floor((x + gap) / TILE), Math.floor((y - gap) / TILE))
      && !at(Math.floor((x - gap) / TILE), Math.floor((y + gap) / TILE)) && !at(Math.floor((x + gap) / TILE), Math.floor((y + gap) / TILE));
    let bx = x0, by = y0;
    for (let k = 1; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n; if (!free(x, y)) break; bx = x; by = y; }
    return [bx, by];
  }
  // the lamp is in your hand, a little ahead of you, but never inside the wall you are leaning on
  const lampAt = (ax = pl.ax, ay = pl.ay) => openPoint(pl.x, pl.y - 1, pl.x + ax * 5, pl.y + ay * 3 + 1);
  const isLamp = it => !!it && (it.key === 'flashlight' || it.key === 'torch');
  /** a walkie talkie on or off: off, it neither sends nor plays anything. It stays that way in your bags and on the ground */
  function switchRadio(it) { it.lit = it.lit === false; Snd.play('lampclick', {vol: 0.9, rate: it.lit ? 1.15 : 0.85}); pl.inv.ver++; pokeHud(); }
  /** left click with a light in your hand switches it on or off (each lamp remembers; they start on) */
  const BATTERY_SECS = 360;                           // one battery lights a flashlight for about six minutes
  function toggleLamp() {
    const it = pl.inv.hand; if (it && RADIO[it.key]) { switchRadio(it); return true; } if (!isLamp(it)) return false;
    if (it.key === 'flashlight' && !(it.cell && it.cell.charge > 0)) {
      it.lit = false; Snd.play('lampclick', {vol: 0.8, rate: 0.85});
      ui.toast(it.cell ? 'The battery is dead: drag a new one onto it' : 'No battery: drag one onto the flashlight');
      return true;
    }
    it.lit = it.lit === false;
    if (it.key === 'torch') { if (it.lit) Snd.play('ignite', {vol: 1}); else Snd.play('jab', {vol: 0.7, rate: 0.7}); } else Snd.play('lampclick', {vol: 1});
    return true;
  }
  let flameT = 0;
  /** H: the laser or the light on the gun, on or off */
  function toggleRail() { const it = pl.inv.hand, G = gunOf(it); if (!G || !(G.laser || G.lamp) || pl.down) return false; it.on = it.on === false; Snd.play('lampclick', {vol: 0.8, rate: 1.15}); pl.inv.ver++; pokeHud(); return true; }
  const railOn = (it, what) => { const G = it && it.att && it.on !== false && gunOf(it); return !!(G && G[what]); };
  /** where the light on somebody's gun is right now, as you see it: [x, y, which way it points], or null with the gun away. The beam starts there, and swings and
   *  kicks with the gun. (The light map lies on the ground, so it's put where the lamp shows on the screen, just clear of any wall) */
  function railLamp(it) {
    const G = gunOf(it), L = lastGunScreen; if (!G || !G.rail || !L || pl.use || pl.shove) return null; const [px, py] = gunPoint(G, G.rail, L[2], L[0], L[1]), [x, y] = openPoint(pl.x, pl.y - 2, px, py + 2, 0.5); return [x, y, L[2]];
  }
  /** the light on your gun, where the gun has just been drawn: the beam must never be a picture behind it */
  function gunLampNow() { if (pl !== ME || !heldLight) return; const it = pl.inv.hand, L = light.lights.get(heldLight); if (!L || !L.on || !light.now.includes(L) || !railOn(it, 'lamp')) return; const q = railLamp(it); if (!q) return; L.x = q[0]; L.y = q[1]; L.cone = {dir: q[2], width: 0.34}; light._rays(L); }
  /** is this person holding something that shines? */
  const lampOn = w => w.stow ? false : w.net ? !!w.netLamp && !!w.inv.hand : !w.down && (isLamp(w.inv.hand) ? w.inv.hand.lit !== false : railOn(w.inv.hand, 'lamp'));
  /** other people's lamps, for the ones near enough to see (after dark) */
  function updateFolkLights() {
    if (folk.length < 2) return; const cx = camLeft() + VW / 2, cy = camTop() + VH / 2;
    for (const w of folk) {
      if (w === ME) continue; const on = lightMode !== 'day' && lampOn(w) && Math.abs(w.x - cx) < VW / 2 + 190 && Math.abs(w.y - cy) < VH / 2 + 190; if (!on) { if (w.lampId) { light.remove(w.lampId); w.lampId = 0; } continue; }
      if (!w.lampId || !light.lights.has(w.lampId)) w.lampId = light.add({}); const torch = w.inv.hand.key === 'torch', q = isLamp(w.inv.hand) ? null : as(w, () => railLamp(w.inv.hand)), [x, y] = q || openPoint(w.x, w.y - 1, w.x + w.ax * 5, w.y + w.ay * 3 + 1);
      light.set(w.lampId, torch ? {on: true, x, y, radius: 105, color: [1, 0.62, 0.3], power: 1, flicker: 0.2, cone: null} : {on: true, x, y, radius: 185, color: [1, 0.97, 0.9], power: 1.1, flicker: 0, cone: {dir: q ? q[2] : Math.atan2(w.ay, w.ax), width: 0.34}});
    }
  }
  function updateHeldLight(dt = 0) {
    const it = pl.inv.hand, key = it && it.key;
    let on = isLamp(it) && it.lit !== false && !pl.down && !pl.stow;
    const [x, y] = lampAt();
    if (on && key === 'flashlight') {
      const c = it.cell;
      if (!c || c.charge <= 0) { on = false; if (c && it.lit !== false) { it.lit = false; Snd.play('lampclick', {vol: 0.7, rate: 0.7}); } }
      else {
        c.charge = Math.max(0, c.charge - dt * MOD.v.cell * cv(pl).cell / BATTERY_SECS);
        // a flat-ish battery: dimmer, yellower, and it flickers
        const low = c.charge < 0.15 ? 1 - c.charge / 0.15 : 0, flick = low && Math.random() < 0.08 + 0.25 * low ? 0.25 + Math.random() * 0.4 : 1;
        light.set(heldLight, {on: true, x, y, radius: 215 - 70 * low, color: [1, 0.96 - 0.12 * low, 0.84 - 0.3 * low], power: 1.2 * (1 - 0.45 * low) * flick, flicker: 0, cone: {dir: Math.atan2(pl.ay, pl.ax), width: 0.42}});
      }
    }
    if (!on && railOn(it, 'lamp') && !pl.down) { const q = railLamp(it); light.set(heldLight, {on: true, x: q ? q[0] : x, y: q ? q[1] : y, radius: 195, color: [1, 0.97, 0.9], power: 1.15, flicker: 0, cone: {dir: q ? q[2] : Math.atan2(pl.ay, pl.ax), width: 0.34}}); return; }
    if (!on && key === 'flashlight') light.set(heldLight, {on: false});
    else if (on && key === 'flashlight') { /* set above */ }
    else if (on && key === 'torch') {
      light.set(heldLight, {on: true, x, y, radius: 105, color: [1, 0.62, 0.3], power: 1, flicker: 0.2, cone: null});
      if ((flameT -= dt) <= 0) {                     // the flame on top of the torch
        flameT = 0.045;
        fx.emit('flame', x + pl.ax * 2, y + 1, {z: 20});
        if (Math.random() < 0.08) fx.emit('ember', x, y + 1, {z: 23});
      }
    }
    else light.set(heldLight, {on: false});
  }

  // ---------------------------------------------------------------- bloody footprints
  // Walk through a fresh pool and your boots carry it: a print every step, fainter each time, for a dozen steps.
  let bloodySteps = 0;
  // footsteps: yours on every stride, by what you walk on (grass, the sandy paths, the stone floor of the test map,
  // a squelch in fresh blood); zombies near you shuffle, one step at a time from a random one, faster the more there are
  let stepT = 9, zTok = 0;
  const zFoot = new Int32Array(4096), zFootU = new Int32Array(4096).fill(-1), zNear = [];
  const stepBuf = new Int32Array(512);
  const groundSound = (x, y) => mode === 'horde' ? ['concretestep', 1] : floorAt(x, y) ? [FLOOR_STEP[floorAt(x, y)], 1] : sandAt(x, y) > 0.45 ? ['concretestep', 0.78] : ['grassstep', 1];
  /** what falls from the sky (weather.js), and what it does to those who stand in it */
  /* The weather's own picture is made 30 times a second, however fast the game runs, a little bigger than the view; in between it only goes along with the ground */
  let skyPad = 0, skyVer = 0, skyWhen = -1, skyFor = ''; const skyXY = [0, 0], SKYPAD = 16;
  function drawSky(t) {
    if (!sky.on.length) { skyFor = ''; return; } const whole = wholeNow(), P = whole ? SKYPAD : 0, W = VW + 2 + P * 2, Hh = VH + 2 + P * 2, cx = Math.floor(camSeen[0]), cy = Math.floor(camSeen[1]);
    if (skyCanvas.width !== W || skyCanvas.height !== Hh) { skyCanvas.width = W; skyCanvas.height = Hh; skyG.imageSmoothingEnabled = false; skyFor = ''; } skyPad = P; const id = lightMode + MAP.seed, off = Math.max(Math.abs(cx - skyXY[0]), Math.abs(cy - skyXY[1]));
    if (!whole || id !== skyFor || off > P - 2 || t < skyWhen || t - skyWhen > 0.0325) { skyFor = id; skyWhen = t - skyWhen > 0.066 || t < skyWhen ? t : skyWhen + 0.0333; skyXY[0] = cx; skyXY[1] = cy; skyVer++; sky.draw(skyG, cx - P, cy - P, W, Hh, whole); } if (whole) sky.glass(tctx, VW + 2, VH + 2);
  }
  let skyCanvas = null, skyG = null, skyLeft = false; const wetT = new Map();
  const sky = new window.Weather({view: VIEW, tile: TILE, wallH: WALL_H, get snd() { return window.Snd; }, dark: () => lightMode !== 'day', covered: (x, y) => { if (!roofIn) return false; const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE); return tx >= 0 && ty >= 0 && tx < MW && ty < MH && roofIn[ty * MW + tx] === 1; },
    wall: (x, y) => { const s = at(Math.floor(x / TILE), Math.floor(y / TILE)); return s >= 1 && s <= 3; }, hard: (x, y) => { if (mode === 'horde') return 0.9; const f = floorAt(x, y); return !f || f === 5 || /grass|mud/.test(FLOOR_STEP[f] || '') ? 0.4 : 1; }, light: (x, y) => { const s = light.sample(x, y); return Math.min(1, Math.max(s[0], s[1], s[2]) * 1.1); },
    folk: cb => { for (const w of folk) if (!(w.down && w.down.dead)) cb(w.x, w.y); if (!horde.count) return; const n = Math.min(40, horde.query(camSeen[0], camSeen[1], camSeen[0] + VW, camSeen[1] + VH, stepBuf)); for (let k = 0; k < n; k++) if (horde.alive[stepBuf[k]] && !horde.down[stepBuf[k]]) cb(horde.x[stepBuf[k]], horde.y[stepBuf[k]]); },
    exposure: () => earsOut(), exposure0: () => fly ? [cam.x, cam.y] : [ME.x, ME.y], tick: (w, dt) => skyDoes(w, dt), stains, brick: (tx, ty) => tx >= 0 && ty >= 0 && tx < MW && ty < MH && solid[ty * MW + tx] === 1, chill: () => fly || ME.down && ME.down.dead ? 0 : ME.chill || 0,
    viewer: K => { if (fly) return [cam.x, cam.y, 2]; const F = faceOf(ME), on = F && faceOn(ME); return [ME.x, ME.y - 10, on && F.view === 'heat' ? 2.4 : K.grit && shielded(ME) ? 1.55 : K.spores && on && F.view === 'gas' ? 1.4 : 1]; }});
  const roofed = (x, y) => { if (!roofIn) return false; const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE); return tx >= 0 && ty >= 0 && tx < MW && ty < MH && roofIn[ty * MW + tx] === 1; };
  /** is there glass over the eyes? */
  const shielded = w => { const F = faceOf(w); return !!F && !!(F.clean || F.view) && faceOn(w); };
  /** px a second the wind shoves at a spot: nothing under a roof, little in the lee of a wall */
  let gale = 0;
  function windAt(x, y) { if (!gale || roofed(x, y)) return 0; const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE), d = gale > 0 ? -1 : 1; return gale * (wallAt(tx + d, ty) ? 0.15 : wallAt(tx + 2 * d, ty) ? 0.4 : 1); }
  /** once a frame: the wind takes light things and smoke along */
  let looseT = 0;
  function windStep(dt) {
    gale = sky.on.length ? sky.shove : 0; horde.wind = gale; horde.roofMap = roofIn; if (!gale) return; const k = Math.abs(gale);
    for (const c of boom.clouds) if (!roofed(c.x, c.y)) c.t += dt * k / 22;
    if ((looseT -= dt) > 0 || k < 13) return; looseT = 0.16; for (const e of items) { if (!e.rest || e.live || e.x < camSeen[0] - 60 || e.x > camSeen[0] + VW + 60 || e.y < camSeen[1] - 60 || e.y > camSeen[1] + VH + 60) continue; const w = window.Inv.itemWeight(e.it); if (w > 0.6 || Math.random() > 0.3 * (1 - w)) continue; const v = windAt(e.x, e.y); if (Math.abs(v) < 12) continue; e.rest = false; e.landed = true; e.hit = null; e.vx += v * (1.5 - w) * (0.6 + Math.random() * 0.6); e.vy += (Math.random() - 0.5) * 12; e.vz = 14 + Math.random() * 26; e.z = Math.max(e.z || 0, 0.5); e.va = Math.sign(v) * (4 + Math.random() * 8); }
  }
  /** cold and wet: how far through you are (0..1), and what that does. Clothes help, a roof helps more, a fire most */
  function skyBody(dt) {
    let cold = 0, wet = 0, snow = 0; const out = !roofed(pl.x, pl.y); if (out) for (const w of sky.on) { const a = w.amt * sky.at(w, pl.x, pl.y), K = w.K; if (a > 0.02) { cold += K.cold * a; if (K.stain === 'wet') wet = Math.max(wet, a * Math.min(1.4, K.stainRate / 3)); } snow = Math.max(snow, K.cover === 'pile' ? w.cover : 0); }
    if (MOD.on('winter') && out) cold = Math.max(cold, 0.62) * MOD.v.cold; cold *= cv(pl).cold; if (!(cold || wet || snow || pl.chill > 0 || pl.soak > 0)) return; const W = pl.inv.wear, ins = (W.torso ? 0.32 : 0) + (W.legs ? 0.2 : 0) + (W.head ? 0.1 : 0) + (W.face ? 0.05 : 0) + (perkOf(pl) === 'warm' ? 0.3 : 0) + (pl.warm > 0 ? 0.45 : 0); let fire = pl.fire > 0; if (!fire && (pl.chill > 0.05 || pl.soak > 0.05)) for (const F of boom.fires) if (Math.hypot(F.x - pl.x, F.y - pl.y) < 70) { fire = true; break; }
    pl.soak = clampN((pl.soak || 0) + dt * (wet ? wet / 32 : -1 / (fire ? 12 : out ? 90 : 50)), 0, 1); const to = fire ? 0 : clampN(cold * (1 + 0.5 * pl.soak) * (1 - 0.6 * ins) + (out ? 0 : 0.1 * pl.soak), 0, 1), was = pl.chill || 0; pl.chill = to > was ? Math.min(to, was + dt / 45) : Math.max(to, was - dt / (fire ? 7 : out ? 50 : 22));
    const c = pl.chill, k = (1 - 0.3 * c) * (1 - 0.24 * snow); body.speed *= k; body.sprint *= k; body.shake += 0.05 * Math.max(0, c - 0.15); if (c > 0.82 && !(pl.safeT > 0)) { pl.vit.hp = Math.max(0, pl.vit.hp - dt * 0.7 * (MOD.on('winter') ? 1.7 : 1) * (c - 0.82) / 0.18); pl.cause = 'cold'; }
  }
  /** how much of the outside you hear where you stand: all of it out there; indoors by how far the nearest way out is, and whether it's open */
  function earsOut() {
    const x = pl.x, y = pl.y, tx = Math.floor(x / TILE), ty = Math.floor(y / TILE), out = {open: 1, side: 0, under: 1, at: [x, y]}; if (!roofIn || !roofIn[ty * MW + tx]) return out; let best = 0, side = 0;
    const hear = (cx, cy, k) => { const d = Math.hypot(cx - x, cy - y) / TILE; if (d > 13) return; const v = k * Math.exp(-d * 0.24); if (v > best) { best = v; side = clampN((cx - x) / 90, -1, 1); } }, border = (X, Y) => { for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = X + i, b = Y + j; if (a >= 0 && b >= 0 && a < MW && b < MH && !roofIn[b * MW + a] && !at(a, b)) return true; } return false; };
    for (const d of doors.around(x - 220, y - 220, x + 220, y + 220)) if (Math.abs(d.tx - tx) < 13 && Math.abs(d.ty - ty) < 13 && border(d.tx, d.ty)) hear(d.tx * TILE + 8, d.ty * TILE + 8, d.broken || !d.shut ? 0.85 : 0.3); for (const w of doors.panes(x - 220, y - 220, x + 220, y + 220)) if (Math.abs(w.tx - tx) < 13 && Math.abs(w.ty - ty) < 13 && border(w.tx, w.ty)) hear(w.tx * TILE + 8, w.ty * TILE + 8, w.glass ? 0.34 : 0.8);
    if (roofD[ty * MW + tx] < 13) for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) { const a = tx + i, b = ty + j; if (a > 0 && b > 0 && a < MW - 1 && b < MH - 1 && roofIn[b * MW + a] && !at(a, b) && !doors.at(a, b) && border(a, b)) hear(a * TILE + 8, b * TILE + 8, 0.9); }
    out.open = Math.max(0.05, best); out.side = side; return out;
  }
  const clampN = (v, a, b) => v < a ? a : v > b ? b : v;
  function skyDoes(w, dt) {
    const K = w.K, a = w.amt, inIt = (x, y) => (!roofIn || !roofIn[Math.floor(y / TILE) * MW + Math.floor(x / TILE)]) && sky.at(w, x, y) > Math.random() * 0.99;
    if (K.douse) for (const F of boom.fires) if (inIt(F.x, F.y)) F.t = Math.min(Math.max(F.t, F.secs - 2), F.t + dt * K.douse * a * 1.6);
    for (const p of folk) { if (p.down && p.down.dead || !inIt(p.x, p.y)) continue; if (K.douse && p.fire > 0) p.fire = Math.max(0.01, p.fire - dt * K.douse * a * 2.5);
      if (K.wash) { const T = (wetT.get(p) || 0) + dt * K.wash * a; wetT.set(p, T); for (const q of HP.PARTS) { const b = p.body[q]; if (b.dirt > 0) b.dirt = Math.max(0, b.dirt - dt * 0.012 * a); } if (T > 2) { wetT.set(p, 0); stains.rinse(stainOf(p), 0.09 * T); } }
      if (K.stain) { const s = stainOf(p), n = K.stainRate * a * dt * 2 * (0.6 + Math.random() * 0.8); if (s >= 0 && n > Math.random()) stains.smearEntity(s, K.stain, SIL.surv, {count: Math.max(1, Math.round(n)), up: K.cover === 'pile' && Math.random() < 0.7}); }
      if (K.blood) for (const q of HP.PARTS) { const b = p.body[q]; if (b.open > 0 && !b.bandaged) b.dirt = Math.min(1, b.dirt + dt * 0.02 * a); }
      if (p.safeT > 0) continue; if (K.dirty && Math.random() < 0.12 * a) as(p, () => muddy(0.03 * K.dirty, [HP.PARTS[Math.random() * HP.PARTS.length | 0]])); if (K.spores && !(p.anti > 0)) as(p, () => sporeIn('torso', dt * 0.02 * K.spores * a));
      if (K.grit && !shielded(p)) as(p, () => { if (Math.random() < dt * 0.16 * K.grit * a) { senses.blink(0.35); gun.flinch = Math.max(gun.flinch, 0.2); } pl.gritT = 1.2; if (K.grit >= 1) { pl.vit.hp = Math.max(0, pl.vit.hp - dt * 0.35 * a); pl.cause = 'weather'; } });
      if (K.pelt && Math.random() < 0.5 * a) as(p, () => { const q = pieceOn(pl, 'head') ? HP.PARTS[Math.random() * HP.PARTS.length | 0] : 'head'; if (pieceOn(pl, q)) return; pl.vit.hp = Math.max(0, pl.vit.hp - 0.6 * K.pelt); pl.body[q].hp = Math.max(1, pl.body[q].hp - 0.8 * K.pelt); pl.cause = 'weather'; gun.flinch = Math.max(gun.flinch, 0.12); senses.hurt(0.1, -1.57); });
      if (K.hurt > 1 && Math.random() < 0.3 * a) as(p, () => scorch(HP.PARTS[Math.random() * HP.PARTS.length | 0], 0.05));
      if (K.hurt) as(p, () => { const q = HP.PARTS[Math.random() * HP.PARTS.length | 0], g = 1 - 0.85 * guardOn(q, 'burn'); pl.vit.hp = Math.max(0, pl.vit.hp - dt * 1.1 * K.hurt * a * g); pl.cause = 'weather'; if (Math.random() < 0.3 * g) senses.hurt(0.12, Math.random() * 6.283); }); }
    if ((K.hurt || K.spores) && horde.count) for (let i = 0; i < horde.count; i++) if (horde.alive[i] && Math.random() < 0.12 && inIt(horde.x[i], horde.y[i])) { if (K.spores && !(horde.madT[i] > 0) && horde.madCd[i] <= 0 && Math.random() < 0.04 * a * K.spores) horde.infect(i, 5, 0.6); if (K.hurt > 0.4) hurtZombie(i, dt * 14 * K.hurt * a, 0, 0, 0); }
    // it sticks to them too: a few at a time of those you can see
    if (K.stain && K.stain !== 'wet' && horde.count) { const n = horde.query(camSeen[0], camSeen[1], camSeen[0] + VW, camSeen[1] + VH, stepBuf); for (let q = 0; q < Math.min(n, 3 + K.stainRate * a); q++) { const i = stepBuf[Math.random() * n | 0]; if (!horde.alive[i] || horde.down[i] || roofed(horde.x[i], horde.y[i])) continue; const s = horde.stain[i] >= 0 ? horde.stain[i] : stains.stats.entities < stains.eMax - 50 ? zombieStain(i) : -1; if (s >= 0) stains.smearEntity(s, K.stain, SIL.zomb, {count: 1 + Math.random() * 2 | 0, up: K.cover === 'pile'}); } }
  }
  /** your own feet */
  function mySteps(dt) {
    if (!pl.down) {
      const sp = Math.hypot(pl.vx, pl.vy), run = sp > (M.walk + M.run) / 2;
      if (sp > 8) {
        stepT += sp * dt;
        if (stepT >= (run ? 30 : 21)) {
          stepT = 0;
          const [key, rate] = groundSound(pl.x, pl.y), vol = run ? 0.95 : 0.6;
          Snd.play(key, {rate, vol, cls: 'step'}); skyLeft = !skyLeft; if (sky.on.length && sky.step(pl.x, pl.y, skyLeft)) Snd.play('mudstep', {rate: 1.35, vol: vol * 0.55, cls: 'step'});
          if (gore.freshAt(pl.x, pl.y) > 0.05 || bloodySteps > 6) Snd.play('mudstep', {vol: vol * 0.6, cls: 'step'});
        }
      } else stepT = 9;
    }
  }
  function updateSteps(dt) {
    mySteps(dt);
    // zombies: a step each time a foot comes down in their walk, on the ground they're on. The nearest ones are always heard;
    // the rest of a crowd only so many a second, so it's a shuffle and not a roar
    if (!horde.count) return;
    zTok = Math.min(2, zTok + dt * 7); const n = horde.query(pl.x - 240, pl.y - 240, pl.x + 240, pl.y + 240, stepBuf), ZA = window.Horde.ANIM; zNear.length = 0; const ds = [];
    for (let k = 0; k < n; k++) {
      const i = stepBuf[k], a = horde.anim[i]; if (!horde.alive[i] || horde.down[i] || (a !== ZA.WALK && a !== ZA.RUN) || i >= 4096) continue;
      const f = Math.floor(horde.phase[i] * 2), d = Math.hypot(horde.x[i] - pl.x, horde.y[i] - pl.y); ds.push(d);
      if (zFootU[i] !== horde.uid[i]) { zFootU[i] = horde.uid[i]; zFoot[i] = f; continue; }
      if (f !== zFoot[i]) { zFoot[i] = f; if (Math.abs(horde.vx[i]) + Math.abs(horde.vy[i]) > 5) zNear.push([d, i, a === ZA.RUN]); }
    }
    if (!zNear.length) return; ds.sort((a, b) => a - b); const cut = ds[Math.min(ds.length - 1, 3)]; zNear.sort((a, b) => a[0] - b[0]);
    for (const [d, i, run] of zNear) {
      if (d > cut) { if (zTok < 1) break; zTok--; }
      const [key, rate] = groundSound(horde.x[i], horde.y[i]); Snd.play(key, {x: horde.x[i], y: horde.y[i], vol: (run ? 1 : 0.75) * (d > cut ? 0.6 : 1), rate: rate * 0.84, cls: 'zstep'});
    }
  }
  // ---------------------------------------------------------------- zombie idles (zombieidle1..55): any zombie near you, whenever, whatever it is doing.
  // It comes from the zombie and goes along with it; killed or thrown to the ground, it stops at once
  /** somebody far off holds a walkie talkie: the zombies round him are heard through it, though you'd never hear them from here */
  let overT = 0; function overRadio(now) { if (now < overT || NET.role) return; overT = now + 0.7 + Math.random() * 1.3; for (const w of voice.senders) { if (w === ME || Math.hypot(w.x - ME.x, w.y - ME.y) < 380) continue; const n = horde.query(w.x - 170, w.y - 170, w.x + 170, w.y + 170, overBuf); if (!n) continue; const i = overBuf[Math.random() * Math.min(n, overBuf.length) | 0]; if (horde.alive[i] && !horde.down[i]) SND.play('zombieidle', {x: horde.x[i], y: horde.y[i], vol: 0.9, cls: 'groan'}); } }
  const overBuf = new Int32Array(64); const groans = [], groanAt = new Map(); let groanT = 1.5, groanBag = [], groanMove = 0;
  /** one of them has just noticed somebody: you hear it */
  function noticed(i) {
    const now = performance.now() / 1000, uid = horde.uid[i], L = Snd.sets.zombieidle || []; if (!L.length || groans.length >= 9 || now - noticedT < 0.35 || Math.hypot(horde.x[i] - pl.x, horde.y[i] - pl.y) > 330) return; noticedT = now;
    const key = L[Math.random() * L.length | 0], v = Snd.play(key, {x: horde.x[i], y: horde.y[i], vol: 1.15, rate: 1.12 + ((uid * 37) % 17) / 100, cls: 'groan', follow: true}); if (v) { groanAt.set(uid, now + Snd.duration(key) + 3); groans.push({v, uid, i}); }
  } let noticedT = 0;
  function updateGroans(dt) {
    for (let k = groans.length - 1; k >= 0; k--) {
      const g = groans[k], i = g.i = hb._index(g.uid, g.i); if (!Snd.playing(g.v)) { groans.splice(k, 1); continue; }
      if (i < 0 || !horde.alive[i] || horde.down[i]) { Snd.stop(g.v, 0.05); groans.splice(k, 1); }
    }
    if ((groanMove -= dt) <= 0) { groanMove = 0.15; for (const g of groans) Snd.move(g.v, horde.x[g.i], horde.y[g.i]); }
    if ((groanT -= dt) > 0 || !horde.count) return; groanT = 0.3; if (groans.length >= 6) return;
    const n = horde.query(pl.x - 300, pl.y - 300, pl.x + 300, pl.y + 300, stepBuf), now = performance.now() / 1000, L = []; let near = 0;
    for (let k = 0; k < n; k++) { const i = stepBuf[k]; if (!horde.alive[i] || horde.down[i]) continue; near++; if ((groanAt.get(horde.uid[i]) || 0) < now) L.push(i); }
    if (voice && voice.senders.length) overRadio(now); if (!near) return; groanT = (0.5 + Math.random()) * Math.max(0.9, 6 / Math.pow(near, 0.6)); if (!L.length) return;
    // any of them, the closer the likelier
    let best = -1, bw = -1; for (const i of L) { const w = Math.pow(Math.random(), 1 + Math.hypot(horde.x[i] - pl.x, horde.y[i] - pl.y) / 90); if (w > bw) { bw = w; best = i; } }
    if (!groanBag.length) { groanBag = (Snd.sets.zombieidle || []).slice(); for (let k = groanBag.length - 1; k > 0; k--) { const j = Math.random() * (k + 1) | 0; [groanBag[k], groanBag[j]] = [groanBag[j], groanBag[k]]; } }
    const uid = horde.uid[best], key = groanBag.pop(); if (!key) return; const v = Snd.play(key, {x: horde.x[best], y: horde.y[best], vol: 0.85 + Math.random() * 0.15, rate: 0.92 + ((uid * 37) % 17) / 100, cls: 'groan', follow: true}); if (!v) return;      // (each has its own voice)
    if (groanAt.size > 400) for (const [u, t] of groanAt) if (t < now) groanAt.delete(u); groanAt.set(uid, now + Snd.duration(key) + 3 + Math.random() * 6); groans.push({v, uid, i: best});
  }
  function updateFootprints(dt) {
    if (pl.down) return;
    const wet = gore.freshAt(pl.x, pl.y);
    if (wet > 0.05) bloodySteps = Math.max(bloodySteps, Math.round(6 + 8 * wet));
    const sp = Math.hypot(pl.vx, pl.vy);
    if (!bloodySteps || sp < 6) return;
    pl.stepAcc = (pl.stepAcc || 0) + sp * dt;
    if (pl.stepAcc < 8) return;
    pl.stepAcc = 0; const stepSide = pl.stepSide = -(pl.stepSide || 1);
    // a boot print: heel and sole along the way you walk, the left and right feet either side of your path
    const ux = pl.vx / sp, uy = pl.vy / sp, sx = -uy * stepSide, sy = ux * stepSide;
    const fx = pl.x + sx * 2, fy = pl.y + sy * 1.4 + 0.5, a = Math.min(0.85, 0.2 + bloodySteps * 0.055);
    gore.field.take(fx, fy, 1, 0.8);                    // the boot takes some up (and smears the pool)
    const dot = (along, side, k) => groundPut(Math.round(fx + ux * along + sx * side), Math.round(fy + uy * along + sy * side * 0.7), 88, 10, 17, a * k);
    dot(-1, 0, 0.9); dot(1, 0, 1); dot(2, 0, 0.9);              // heel, ball, toe
    if (bloodySteps > 6) { dot(1, 1, 0.7); dot(2, 1, 0.55); }    // still soaked: the whole sole prints
    bloodySteps--;
  }

  // ---------------------------------------------------------------- player ragdoll
  // Your current look (armour, pack) is cut into the 7 ragdoll parts by the front view's part map and turned at
  // 16 angles (RotSprite on the pixels), then runs on the same ragdoll engine as the zombies.
  const newRag = () => new window.Ragdolls({tile: TILE, isWet: (x, y) => wetAt(x, y), max: 2, frozenLife: 1e9, maxFrozen: 4, isSolid: (tx, ty) => !!at(tx, ty)});
  let prag = newRag();
  let pPartsCanvas = null, pPartsVer = -1, pBoxes = [];
  const PART_OF = {h: 0, t: 1, a: 3, b: 4, l: 5, r: 6};
  let refFront = null;                   // front-view part codes, grown outwards so armour pixels belong to a part
  function frontPartMap() {
    if (refFront) return refFront;
    const W = S.w, H = S.h, m = REF.surv[0], out = new Int8Array(W * H).fill(-1);
    for (let k = 0; k < W * H; k++) { const c = m[k]; if (c in PART_OF) out[k] = PART_OF[c]; }
    for (let y = 28; y < 31; y++) for (let x = 0; x < W; x++) if (out[y * W + x] === 1) out[y * W + x] = 2;   // belt and hips: the pelvis part
    for (let pass = 0; pass < 6; pass++) {
      const nx = out.slice();
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (out[y * W + x] >= 0) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H && out[yy * W + xx] >= 0) { nx[y * W + x] = out[yy * W + xx]; break; } }
      }
      out.set(nx);
    }
    return (refFront = out);
  }
  function scale2x(px, w, h) {
    const o = new Uint32Array(w * h * 4), W2 = w * 2;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const P = px[y * w + x], A = y > 0 ? px[(y - 1) * w + x] : P, B = x < w - 1 ? px[y * w + x + 1] : P, C = x > 0 ? px[y * w + x - 1] : P, D = y < h - 1 ? px[(y + 1) * w + x] : P;
      o[2 * y * W2 + 2 * x] = C === A && C !== D && A !== B ? A : P;
      o[2 * y * W2 + 2 * x + 1] = A === B && A !== C && B !== D ? B : P;
      o[(2 * y + 1) * W2 + 2 * x] = D === C && D !== B && C !== A ? C : P;
      o[(2 * y + 1) * W2 + 2 * x + 1] = B === D && B !== A && D !== C ? D : P;
    }
    return o;
  }
  /** your look -> 7 parts x 16 angles, in a canvas laid out like the zombie parts sheet (one row per part) */
  /** All the paint on you (blood, wounds, mud), gathered into the front view's stain cell for the ragdoll: the front
   *  as it is, then whatever is on your back and sides where the front is clean, mapped part by part (an arm's stain
   *  lands on that arm, at the same place along it; the back is mirrored). 32x40 RGBA. */
  let stainBoxes = null;
  function playerStainsFront() {
    const W = S.w, H = S.h, B = stains.buf, SW = stains.W, sx = stains.ex(plStain), sy = stains.ey(plStain);
    const out = new Uint8ClampedArray(W * H * 4), at4 = (v, x, y) => ((sy + v * H + y) * SW + sx + x) * 4;
    const NAMES = ['head', 'torso', 'armL', 'armR', 'legL', 'legR'];
    const boxes = stainBoxes || (stainBoxes = [0, 1, 2, 3].map(v => {
      const m = REF.surv[v], bx = {};
      for (let k = 0; k < W * H; k++) {
        const name = NAMES.find(n => CUT_CODES[n][v] === m[k]); if (!name) continue;
        const x = k % W, y = (k / W) | 0, b = bx[name] || (bx[name] = [x, y, x + 1, y + 1]);
        b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x + 1); b[3] = Math.max(b[3], y + 1);
      }
      return bx;
    }));
    const m0 = REF.surv[0];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4; let i = at4(0, x, y);
      if (B[i + 3] <= 1) {                                             // clean here (or not painted): look round the body
        const name = NAMES.find(n => CUT_CODES[n][0] === m0[y * W + x]), f = name && boxes[0][name];
        i = -1;
        if (f) for (const v of [3, 1, 2]) {
          const b = boxes[v][name]; if (!b) continue;
          let u = (x + 0.5 - f[0]) / (f[2] - f[0]); const t = (y + 0.5 - f[1]) / (f[3] - f[1]);
          if (v === 3) u = 1 - u;
          const j = at4(v, Math.min(b[2] - 1, Math.floor(b[0] + u * (b[2] - b[0]))), Math.min(b[3] - 1, Math.floor(b[1] + t * (b[3] - b[1]))));
          if (B[j + 3] > 1) { i = j; break; }
        }
        if (i < 0) continue;
      }
      out[o] = B[i]; out[o + 1] = B[i + 1]; out[o + 2] = B[i + 2]; out[o + 3] = B[i + 3];
    }
    return out;
  }
  function buildPlayerParts() {
    if (!plSheet) return null;
    const key = plSheetN + ':' + (plStain >= 0 ? stains.eVer[plStain] : -1);
    if (pPartsCanvas && pPartsVer === key) return pPartsCanvas;
    const W = S.w, H = S.h, pm = frontPartMap();
    let src;
    try {
      const d = plFront ? plFront.slice() : plSheet.getContext('2d').getImageData(0, 0, W, H).data;
      // your stains go onto the ragdoll too: through the sprite's UV map, as they are drawn on you standing
      const uv = plStain >= 0 && pixelsOf(SUV);
      if (uv) {
        const T = playerStainsFront();
        for (let k = 0; k < W * H; k++) {
          const di = k * 4, si = ((k / W | 0) * uv.w + k % W) * 4;     // frame 0, facing down
          if (!d[di + 3] || uv.data[si + 3] < 128) continue;
          const ti = (uv.data[si + 1] * W + uv.data[si]) * 4, a = T[ti + 3] / 255;
          if (a > 0.006) { d[di] += (T[ti] - d[di]) * a; d[di + 1] += (T[ti + 1] - d[di + 1]) * a; d[di + 2] += (T[ti + 2] - d[di + 2]) * a; }
        }
      }
      src = new Uint32Array(d.buffer);
    } catch (e) { return null; }
    const c = pPartsCanvas || document.createElement('canvas'); makeParts(src, c);
    pPartsCanvas = c; pPartsVer = key;
    if (pl === ME && glr && AT.ppY !== undefined) glr.updateAtlas(0, AT.ppY, c);
    return c;
  }
  /** cut a standing figure (its front picture) into ragdoll parts, each turned every way; the parts' boxes go into pBoxes */
  function makeParts(src, c) {
    const W = S.w, H = S.h, pm = frontPartMap();
    c.width = PC * S.parts.angles; c.height = PC * NPARTS;
    const g = c.getContext('2d'), out = g.createImageData(c.width, c.height), o32 = new Uint32Array(out.data.buffer);
    pBoxes = [];
    for (let p = 0; p < NPARTS; p++) {
      let x0 = W, y0 = H, x1 = -1, y1 = -1;
      for (let k = 0; k < W * H; k++) if (pm[k] === p && (src[k] >>> 24) > 0) { const x = k % W, y = (k / W) | 0; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
      if (x1 < 0) continue;
      pBoxes[p] = [x0, y0, x1 + 1, y1 + 1];                  // edges, for building the skeleton to match
      const w = x1 - x0 + 1, h = y1 - y0 + 1;
      let part = new Uint32Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (y0 + y) * W + x0 + x; if (pm[k] === p) part[y * w + x] = src[k]; }
      let pw = w, ph = h;
      for (let s = 0; s < 3; s++) { part = scale2x(part, pw, ph); pw *= 2; ph *= 2; }
      for (let a = 0; a < S.parts.angles; a++) {
        const th = a * Math.PI * 2 / S.parts.angles, ca = Math.cos(th), sa = Math.sin(th);
        for (let py = 0; py < PC; py++) for (let px = 0; px < PC; px++) {
          const dx = px + 0.5 - PC / 2, dy = py + 0.5 - PC / 2;
          const sx = dx * ca + dy * sa + w / 2, sy = -dx * sa + dy * ca + h / 2;
          const X = Math.floor(sx * 8), Y = Math.floor(sy * 8);
          if (X >= 0 && Y >= 0 && X < pw && Y < ph) { const v = part[Y * pw + X]; if (v >>> 24) o32[(p * PC + py) * c.width + a * PC + px] = v; }
        }
      }
    }
    g.putImageData(out, 0, 0);
  }
  /** The ragdoll's standing pose taken from your sprite, so every bone is exactly as long as the part drawn on it
   *  (with the zombie's skeleton your shorter legs and neck left gaps between the parts). */
  function playerPose() {
    const F = S.foot, cx = S.w / 2, B = pBoxes;
    const box = (p, d) => B[p] || d;
    const head = box(0, [10, 8, 22, 20]), torso = box(1, [11, 20, 21, 28]), belt = B[2], aL = box(3, [8, 20, 11, 30]), aR = box(4, [21, 20, 24, 30]);
    const lL = box(5, [11, 30, 15, 37]), lR = box(6, [17, 30, 21, 37]);
    const mid = b => (b[0] + b[2]) / 2, side = b => -(mid(b) - cx);
    const pelY = belt ? (belt[1] + belt[3]) / 2 : torso[3];
    const pose = [
      [side(head), 0.5, F - (head[1] + head[3]) / 2],
      [side(aL), 0, F - aL[1]], [side(aR), 0, F - aR[1]],
      [0, 0, F - pelY],
      [side(aL), 1.5, Math.max(0, F - aL[3])], [side(aR), 1.5, Math.max(0, F - aR[3])],
      [side(lL), 0, Math.max(0, F - lL[3])], [side(lR), 0, Math.max(0, F - lR[3])],
    ];
    const shW = pose[1][0] - pose[2][0], hipK = shW > 1 ? (pose[6][0] - pose[7][0]) / 2 / shW : 0.25;
    return [pose, hipK, 0];
  }
  /** fall over as a ragdoll, thrown away from (hx, hy); you get back up once you have lain still a moment */
  function ragdollPlayer(hx, hy, power = 1, up = 0) {
    /* an enemy only ever lies down when he is dead: what would throw anybody else off his feet makes him stumble */
    if (foeish(pl) && pl.vit.hp > 0 && !NET.replay) { if (!NET.owned(pl)) return false; const dx = pl.x - hx, dy = pl.y - hy, l = Math.hypot(dx, dy) || 1, v = Math.min(170, 55 + 60 * power); if (!pl.down) { pl.vx = pl.vx * 0.3 + dx / l * v; pl.vy = pl.vy * 0.3 + dy / l * v * 0.8; pl.stagger = Math.max(pl.stagger, Math.min(1.1, 0.3 + 0.35 * power)); if (gun.trig) gun.trig = false; } return false; }
    if (!NET.replay && pl.vit.hp > 0 && cf(pl, 'stand')) { const dx = pl.x - hx, dy = pl.y - hy, l = Math.hypot(dx, dy) || 1, v = Math.min(120, 40 + 40 * power); pl.vx = pl.vx * 0.3 + dx / l * v; pl.vy = pl.vy * 0.3 + dy / l * v * 0.8; pl.stagger = Math.max(pl.stagger, 0.3); return false; }
    if (!NET.owned(pl) && !NET.replay) return false; if (pl.down || !(pPartsCanvas && String(pPartsVer).startsWith(plSheetN + ':') ? pPartsCanvas : buildPlayerParts())) return false;      // (the newest stains follow in a moment)
    prag.clear(); prag.setPose(...playerPose());
    const r = prag.spawn(pl.x, pl.y, pl.vx, pl.vy, pl.face, 0, hx, hy, power);
    if (up) for (let k = 0; k < 8; k++) prag.pz[r * 8 + k] -= up * (0.6 + Math.random() * 0.8) / 90;
    pl.down = {t: 0, still: 0, pow: power + up / 260}; pl.vx = pl.vy = 0; pl.throwT = -1; pl.shove = null; cancelUse(); if (NET.role) NET.did('dn', [Math.round((pl.x - hx) * 10), Math.round((pl.y - hy) * 10), Math.round(power * 10), Math.round(up)]);
    shake(0.25);
    return true;
  }
  /** keep the pieces of you ready for a fall: made in the browser's spare time, so being knocked down doesn't cost a frame */
  let partsT = 0;
  function readyParts(dt) {
    if (pl.down || (partsT -= dt) > 0 || !plSheet) return;
    const key = plSheetN + ':' + (plStain >= 0 ? stains.eVer[plStain] : -1); if (pPartsCanvas && pPartsVer === key) { partsT = 0.5; return; }
    partsT = 1.5; if (window.requestIdleCallback) requestIdleCallback((w => () => as(w, () => { if (!pl.down) buildPlayerParts(); }))(pl), {timeout: 1000}); else buildPlayerParts();
  }
  function updatePlayerRagdoll(dt) {
    readyParts(dt);
    if (!pl.down) return;
    prag.update(dt);
    const D = pl.down; D.t += dt; if (D.dead) D.feast += dt;
    // new blood on you while you lie there shows on the ragdoll (rebuilt at most a few times a second)
    D.stT = (D.stT || 0) - dt; 
    if (D.stT <= 0 && plStain >= 0 && pPartsVer !== plSheetN + ':' + stains.eVer[plStain]) { D.stT = 0.4; buildPlayerParts(); }
    if (prag.count) { pl.x = prag.x[3]; pl.y = prag.y[3]; } pl.vx = pl.vy = 0;
    if (!D.thud && D.t > 0.16 && (!prag.count || prag.height(0) < 4)) { D.thud = true; landHard(D); }
    D.still = prag.state[0] === 2 ? D.still + dt : 0;
    if (D.ko && !D.dead) { pl.ko -= dt; if (pl.ko <= 0 && !pl.net) { D.ko = false; D.quick = true; D.t = 1.3; D.stay = 0; if (pl !== ME) pl.dazed = 3; } }
    if (!pl.net && !D.dead && !D.ko && (D.quick ? D.t > 1.7 + (D.stay || 0) : D.still > 1.8 && D.t > 2.5 || D.t > 8)) {      // lie there a moment, then get up (dead, you stay down: respawn)
      pl.down = null; prag.clear();
      fx.emit('stop', pl.x, pl.y, {count: [5, 8], colors: groundDust(pl.x, pl.y) || undefined});
      Snd.play('scuff', {vol: 0.8}); Snd.play('uigrab', {vol: 1.2});
      pl.state = 'idle'; pl.idleT = 0; pl.hitGrace = 0.9;
      for (let i = 0; i < horde.count; i++) if (horde.atk[i] === 3 && Math.hypot(horde.x[i] - pl.x, horde.y[i] - pl.y) < 46) { const ex = horde.x[i] - pl.x, ey = horde.y[i] - pl.y, l = Math.hypot(ex, ey) || 1; horde.shove(i, ex / l * 120, ey / l * 120); }   // you throw off whoever is on you
    }
  }
  /** you hit the ground: a thud, and a hard enough fall sprains something or rattles your head */
  function landHard(D) {
    Snd.play('bodyfall', {vol: Math.min(1, 0.6 + D.pow * 0.25)}); shake(0.12);
    if (D.dead || !NET.owned(pl)) return;
    const p = Math.min(0.75, (D.pow - 0.4) * 0.34);
    if (Math.random() < p * (1 - soakOn('legL') * 0.7)) { const q = ['legL', 'legR', 'legL', 'legR', 'armL', 'armR'][(Math.random() * 6) | 0], v = Math.random(); if (v < 0.1 + 0.05 * D.pow) breakBone(q, 0.5); else if (v < 0.28 + 0.06 * D.pow) popJoint(q); else sprainPlayer(q, 0.35 + Math.random() * 0.3 + D.pow * 0.12); }
    if (/dirt|mud|sand|grass/.test(groundSound(pl.x, pl.y)[0])) { muddy(0.16); if (plStain >= 0) stains.smearEntity(plStain, 'dirt', SIL.surv, {count: 2 + Math.random() * 3 | 0}); }
    if (Math.random() < p * 0.7 * (1 - soakOn('head'))) headKnock((0.15 + D.pow * 0.14) * (1 - soakOn('head') * 0.5));
  }
  const camLeft = () => cam.x - VW / 2, camTop = () => cam.y - VH / 2;

  // ---------------------------------------------------------------- the player's look: base body + worn pieces
  // composited into one sheet whenever what you wear changes (one sprite to draw, stains map onto all of it)
  const HALFIM = window.HALFART ? img(window.HALFART) : null, isHalf = w => !!(HALFIM && w && w.look && w.look.skin === 'half');          // (the half infected: a body and movements of their own, halfart.js)
  let plSheet = null, plFront = null, plBB = null, plVer = -1, plSheetN = 0, plWear = null;
  /** somebody's sprite sheet as they're dressed: {c: the sheet, bb: each frame's box, front: pixels of the first frame}, or false while pictures load */
  function composeLook(inv, look) {
    const piece = p => inv.wear[p] && PCS[SET_INDEX[window.Inv.def(inv.wear[p]).set]][p];
    const pack = inv.wear.back && PACKI[inv.wear.back.key];
    const L = window.Looks ? window.Looks.fair(look) : null, uv = L && !window.Looks.plain(L) ? pixelsOf(SUV) : null, bodyIm = uv ? window.Looks.body(SURV, uv, REF.surv, S.w, S.h, L.skin) : SURV, faceIm = uv ? window.Looks.face(L, uv, S.w, S.h, REF.surv) : [];
    const face = inv.wear.face && window.Optics && window.Optics.overlay(inv.wear.face.key, pixelsOf(SUV), S.w, S.h, REF.surv), Z = uv && window.Looks.worn ? window.Looks.worn(L, uv, S.w, S.h, REF.surv, pixelsOf(SURV)) : {}, shut = !!inv.wear.head && !!window.Inv.def(inv.wear.head).covers;          // (hats go away under a helmet, glasses under a mask)
    const order = L && L.skin === 'half' && HALFIM ? [HALFIM] : [pack && pack.behind, bodyIm, ...faceIm, !shut && Z.ears, !shut && !face && Z.specs, piece('legs'), piece('torso'), Z.neck, Z.arms, pack && pack.front, face, piece('head') || Z.hat].filter(Boolean);
    if (!order.every(im => im.getContext || im.complete && im.naturalWidth)) return false;
    const c = document.createElement('canvas'); c.width = SURV.naturalWidth; c.height = SURV.naturalHeight;
    const g = c.getContext('2d', {willReadFrequently: true}); for (const im of order) g.drawImage(im, 0, 0);
    // tight box of each frame cell (the GPU only shades what is there)
    const bb = new Int16Array(S_COLS * 4 * 4);
    let d = null; try { d = g.getImageData(0, 0, c.width, c.height).data; } catch (e) { d = null; }
    for (let r = 0; r < 4; r++) for (let col = 0; col < S_COLS; col++) {
      const o = (r * S_COLS + col) * 4;
      if (!d) { const so = BB.survivor; bb[o] = Math.max(0, so[o] - 3); bb[o + 1] = Math.max(0, so[o + 1] - 4); bb[o + 2] = Math.min(S.w, so[o + 2] + 3); bb[o + 3] = so[o + 3]; continue; }
      let x0 = S.w, y0 = S.h, x1 = 0, y1 = 0;
      for (let y = 0; y < S.h; y++) for (let x = 0; x < S.w; x++) if (d[((r * S.h + y) * c.width + col * S.w + x) * 4 + 3]) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x >= x1) x1 = x + 1; if (y >= y1) y1 = y + 1; }
      if (x1 > x0) { bb[o] = x0; bb[o + 1] = y0; bb[o + 2] = x1; bb[o + 3] = y1; }
    }
    const front = d ? (() => { const W = S.w, H = S.h, o = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) o.set(d.subarray(y * c.width * 4, (y * c.width + W) * 4), y * W * 4); return o; })() : null;      // (kept for the ragdoll: reading it back from the picture stalls the graphics card)
    return {c, bb, front};
  }
  const LOOKS = new Map(); let lookN = 0, lookT = 0;
  /** the first standing picture of each side alone, for the small pictures in the menu's lists: 1 of 127 frames, so it costs next to nothing */
  let still1 = null; const stillC = document.createElement('canvas');
  function stillOf(look) {
    if (!still1) { const u = pixelsOf(SUV), b = pixelsOf(SURV); if (!u || !b) return null; const at = S.seq.idle[0] * S.w, cut = q => { const o = new Uint8ClampedArray(S.w * S.h * 16); for (let y = 0; y < S.h * 4; y++) o.set(q.data.subarray((y * q.w + at) * 4, (y * q.w + at + S.w) * 4), y * S.w * 4); return {w: S.w, data: o}; }, body = cut(b), im = document.createElement('canvas'); im.width = S.w; im.height = S.h * 4; im.getContext('2d').putImageData(new ImageData(body.data, S.w, S.h * 4), 0, 0); still1 = {uv: cut(u), body, im}; stillC.width = S.w; stillC.height = S.h * 4; }
    const L = window.Looks.fair(look), {uv, im, body} = still1, Z = window.Looks.worn(L, uv, S.w, S.h, REF.surv, body), g = stillC.getContext('2d'); g.clearRect(0, 0, S.w, S.h * 4); for (const q of [window.Looks.body(im, uv, REF.surv, S.w, S.h, L.skin), ...window.Looks.face(L, uv, S.w, S.h, REF.surv), Z.ears, Z.specs, Z.neck, Z.arms, Z.hat]) if (q) g.drawImage(q, 0, 0); return stillC;
  }
  /** with nothing on, for the health screen (null: the plain one) */
  let bareL = null, bareK = ''; const bareLook = w => { const q = w.look; if (!q || window.Looks.plain(q)) return null; const k = window.Looks.sig(q); if (k !== bareK) { const L = composeLook({wear: {}}, q); if (!L) return null; bareL = L; bareK = k; } return bareL; };
  const wearKey = (inv, look) => ['head', 'torso', 'legs', 'back', 'face'].map(p => inv.wear[p] ? inv.wear[p].key : '-').join() + (look ? '|' + window.Looks.sig(look) : '');
  function composePlayer() {
    const k = wearKey(pl.inv, pl.look); let L = LOOKS.get(k); if (L) LOOKS.delete(k); else { if (pl !== ME && performance.now() < lookT) { const any = !plSheet && LOOKS.size && [...LOOKS.values()][0]; if (any) { plSheet = any.c; plFront = any.front; plBB = any.bb; plSheetN = any.n; } return false; } L = composeLook(pl.inv, pl.look); if (!L) return false; if (pl !== ME) lookT = performance.now() + 90;          /* (a whole squad comes in at once: one after the other, or the picture stops for a moment) */ L.n = ++lookN; if (LOOKS.size > 22) LOOKS.delete(LOOKS.keys().next().value); } LOOKS.set(k, L);
    plSheet = L.c; plFront = L.front; plBB = L.bb; plSheetN = L.n;
    if (pl === ME && glr && AT.plY !== undefined) glr.updateAtlas(0, AT.plY, plSheet);
    return true;
  }
  /** new clothes on? then a new picture */
  function dress() {
    if (pl.inv.ver === plVer) return;
    const ws = wearKey(pl.inv, pl.look); if (ws === plWear || composePlayer()) { plWear = ws; plVer = pl.inv.ver; pl.speedMul = pl.inv.speedMul(); }
  }

  // ---------------------------------------------------------------- items lying in the world
  // {it, x, y, z, vx, vy, vz, a: angle (0..GA), va: spin, rest, hit: zombies already struck this flight}
  const items = [];
  /** what lies and stands about where you look: a big town has thousands of things on the ground, and going through them all for every picture made mountains of rubbish */
  const hereN = {x: 1e9, y: 1e9, px: 1e9, py: 1e9, t: 0, n: -1, last: null, wn: -1, wv: -1, items: [], works: []};
  function hereNow() {
    const N = hereN, now = performance.now(), L = works.list, n = items.length; if (now < N.t && n === N.n && (n ? items[n - 1] : null) === N.last && L.length === N.wn && works.ver === N.wv && Math.abs(cam.x - N.x) < 40 && Math.abs(cam.y - N.y) < 40 && Math.abs(pl.x - N.px) < 40 && Math.abs(pl.y - N.py) < 40) return N;
    N.t = now + 200; N.n = n; N.last = n ? items[n - 1] : null; N.wn = L.length; N.wv = works.ver; N.x = cam.x; N.y = cam.y; N.px = pl.x; N.py = pl.y; const w = VW / 2 + 130, h = VH / 2 + 150, I = [], K = [];
    for (let k = 0; k < n; k++) { const e = items[k]; if (e.x > cam.x - w && e.x < cam.x + w && e.y > cam.y - h && e.y < cam.y + h || e.x > pl.x - 110 && e.x < pl.x + 110 && e.y > pl.y - 110 && e.y < pl.y + 110) I.push(e); }
    for (let k = 0; k < L.length; k++) { const p = L[k]; if (p.x > cam.x - w && p.x < cam.x + w && p.y > cam.y - h && p.y < cam.y + h || p.x > pl.x - 110 && p.x < pl.x + 110 && p.y > pl.y - 110 && p.y < pl.y + 110) K.push(p); }
    N.items = I; N.works = K; return N;
  }
  const GRAV = 420, PICK_R = 26, NEAR_R = 30;
  let target = null;           // the item you can pick up right now
  function spawnItem(it, x, y, o = {}) {
    const e = {it, x, y, z: o.z || 0, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, a: o.a !== undefined ? o.a : Math.floor(Math.random() * GA),
      va: o.va || 0, rest: !(o.vx || o.vy || o.vz || o.z), hit: null, by: o.by || null};
    if (e.rest) settle(e);
    items.push(e); return e;
  }
  // a resting item is turned to one of the angles where it reads well (lying roughly flat, never upside down)
  // long things can lie at any angle; clothes, bags and boxes end up close to upright so they stay readable
  const LIES_ANY = {knife: 1, switchblade: 1, machete: 1, katana: 1, hammer: 1, bat: 1, spikedbat: 1, fireaxe: 1, sledgehammer: 1, spear: 1, swatter: 1, flashlight: 1, torch: 1, pistol: 1, bottle: 1};
  function settle(e) {
    let a = ((Math.round(e.a) % GA) + GA) % GA;
    if (a > GA / 4 && a < GA * 3 / 4) a = (a + GA / 2) % GA;
    if (!LIES_ANY[e.it.key]) a = a <= GA / 4 ? Math.min(a, 1) : Math.max(a, GA - 1);
    e.a = a; e.rest = true; e.vx = e.vy = e.vz = e.va = 0; e.z = 0;
  }
  const solidAt = (x, y) => at(Math.floor(x / TILE), Math.floor(y / TILE));
  const zbuf = new Int32Array(64);
  function updateItems(dt) { for (let k = 0; k < items.length; k++) if (!items[k].rest) moveItem(items[k], dt); findTarget(); }
  function moveItem(e, dt) {
    {
      const sp = Math.hypot(e.vx, e.vy);
      // walls: bounce off whichever side was hit
      const nx = e.x + e.vx * dt, ny = e.y + e.vy * dt;
      const pane = throughWindow(e, nx, ny, sp);
      if (pane) { e.x = nx; e.y = ny; if (pane === 'glass') { e.vx *= 0.6; e.vy *= 0.6; } } else if (solidAt(nx, e.y - 1)) { e.vx *= -0.4; e.va *= -0.6; if (sp > 60) { fx.emit('bump', e.x, e.y, {count: [2, 3]}); thud(e, Math.min(1, sp / 160)); } } else e.x = nx;
      if (pane) { /* on its way through */ } else if (solidAt(e.x, ny - 1)) { e.vy *= -0.4; e.va *= -0.6; if (sp > 60) { fx.emit('bump', e.x, e.y, {count: [2, 3]}); thud(e, Math.min(1, sp / 160)); } } else e.y = ny;
      e.a = (e.a + e.va * dt + GA) % GA;
      if (e.z > 0 || e.vz > 0) {
        e.vz -= GRAV * dt; e.z += e.vz * dt;
        if (e.z <= 0) {
          e.z = 0; if (wetAt(e.x, e.y)) { if (!e.landed) { fx.emit('stop', e.x, e.y, {count: [6, 10], colors: FLOOR_DUST[CT.WATER]}); Snd.play('mudstep', {x: e.x, y: e.y, vol: 0.7, rate: 1.25}); } e.vz = 0; e.vx *= 0.25; e.vy *= 0.25; e.va *= 0.2; e.landed = true; } else
          if (-e.vz > 45) {                        // bounce
            thud(e, Math.min(1, -e.vz / 130)); e.vz = -e.vz * 0.3; e.vx *= 0.55; e.vy *= 0.55; e.va *= 0.5;
            fx.emit('stop', e.x, e.y, {count: [2, 4], colors: groundDust(e.x, e.y) || undefined});
          } else { if (!e.landed) thud(e, 0.5); e.vz = 0; }
          e.landed = true;
        }
        // thrown things knock zombies back
        if (horde.count && sp > 80 && e.z < 22 && !e.far) {
          const n = horde.query(e.x - 10, e.y - 10, e.x + 10, e.y + 14, zbuf);
          for (let k = 0; k < n; k++) {
            const i = zbuf[k]; if (!horde.alive[i] || (e.hit && e.hit.has(i))) continue;
            const dx = horde.x[i] - e.x, dy = horde.y[i] - e.y;
            if (dx * dx + dy * dy > 81) continue;
            const m = Math.min(2, 0.5 + window.Inv.def(e.it).w);
            horde.hit(i, e.vx * 0.45 * m, e.vy * 0.45 * m);
            (e.hit || (e.hit = new Set())).add(i);
            e.vx *= -0.25; e.vy *= -0.25; e.va = -e.va;
            fx.emit('bump', e.x, e.y - e.z, {count: [3, 5]}); shake(0.04);
            thud(e, 0.9); Snd.play('shovehit', {x: e.x, y: e.y, vol: 0.45, rate: 1.2});
            break;
          }
        }
      } else {                                     // sliding to a stop
        const f = Math.max(0, 1 - 7 * dt); e.vx *= f; e.vy *= f; e.va *= f;
        if (Math.hypot(e.vx, e.vy) < 3) settle(e);
      }
    }
  }
  /** what you can pick up: of the things within reach, the one closest to the cursor (or to your feet) */
  function findTarget() {
    const prev = target; target = null; let best = Infinity;
    const aim = mouse.inside && !(ui && ui.open), mx = camLeft() + mouse.x, my = camTop() + mouse.y;
    const near = pl.down || sceneCam ? null : hereNow().items; if (near) for (let k = 0; k < near.length; k++) {             // nothing to pick up while you lie on the ground
      const e = near[k]; if (!e.rest || e.live) continue;
      const dx = e.x - pl.x, dy = (e.y - pl.y) * 1.3;
      if (dx * dx + dy * dy > PICK_R * PICK_R) continue;
      const d = aim ? (e.x - mx) ** 2 + (e.y - 3 - my) ** 2 : dx * dx + dy * dy;
      if (d < best) { best = d; target = e; }
    }
    if (target && target !== prev) pokeHud();
  }
  // what things are made of, for the sound they make: dropped, picked up, put away
  const STUFF = {riotshield: 'hard', knife: 'metal', switchblade: 'metal', machete: 'metal', katana: 'metal', hammer: 'metal', fireaxe: 'metal', sledgehammer: 'metal', beans: 'metal', soda: 'metal', walkie: 'metal', soup: 'metal', peaches: 'metal', tuna: 'metal', energydrink: 'metal', beer: 'glass', peanutbutter: 'glass', chips: 'rattle', cookies: 'rattle', noodles: 'rattle', scrap: 'metal', flashlight: 'metal', bottle: 'glass', syringe: 'glass', pills: 'rattle', matches: 'rattle',
    coconut: 'hard', torch: 'hard', battery: 'hard', tape: 'hard', bandage: 'soft', rope: 'soft', energybar: 'soft', hikingpack: 'soft', daypack: 'soft', slingbag: 'soft', drawbag: 'soft', medbag: 'soft', basket: 'hard', assaultpack: 'soft', duffel: 'soft', rucksack: 'soft', expedition: 'soft'};
  const HARD_SETS = {bamboo: 'hard', scrap: 'metal', riot: 'hard', jugg: 'metal'}, SOFT_HATS = {recon_head: 1, ghillie_head: 1, hazmat_head: 1, desert_head: 1, hoodie_head: 1, lumber_head: 1, tourist_head: 1};
  function stuffOf(it) {
    if (!it) return 'soft';
    const d = window.Inv.def(it); if (STUFF[it.key]) return STUFF[it.key];
    if (d.gun || d.mag) return 'metal';
    if (d.cat === 'Ammo') return 'rattle';
    if (d.set) return HARD_SETS[d.set] || (d.slot === 'head' && !SOFT_HATS[it.key] ? 'hard' : 'soft');
    return 'soft';
  }
  function thud(e, k) { if (GM && GM.on && GM.M && GM.M.noise && NET.role !== 'client') GM.M.noise(e.x, e.y, 110 + 260 * Math.min(1, k), e.id || 'thing'); Snd.play('drop' + stuffOf(e.it), {x: e.x, y: e.y, vol: 0.35 + 0.75 * k, rate: 1.06 - Math.min(0.2, window.Inv.itemWeight(e.it) * 0.035), merge: 0.05}); }
  function grabSound(it) { const m = stuffOf(it); Snd.play(m === 'metal' || m === 'glass' ? 'pickmetal' : 'pickup', {vol: 1, rate: m === 'glass' ? 1.25 : 1}); if (m === 'rattle') Snd.play('droprattle', {vol: 0.4, rate: 1.2, delay: 0.03}); }
  /** menu sounds (the inventory and the health panel call this) */
  function uiSound(k, it) {
    if (k === 'wear') Snd.play('wear', {vol: 1});
    else if (k === 'rounds') { for (let n = 0; n < 3; n++) Snd.play('shotgunshellin', {vol: 0.4, rate: 1.7 + n * 0.07, delay: n * 0.09}); }
    else if ((k === 'uigrab' || k === 'uiplace') && it) { Snd.play(k, {vol: 1}); const m = stuffOf(it); if (m !== 'soft') Snd.play('drop' + m, {vol: k === 'uigrab' ? 0.14 : 0.24, rate: 1.3}); }
    else Snd.play(k, {vol: 1});
  }
  function nearbyItems() { return items.filter(e => e.rest && Math.hypot(e.x - pl.x, (e.y - pl.y) * 1.3) < NEAR_R); }
  function removeItem(e, told) { const k = items.indexOf(e); if (k >= 0) { items.splice(k, 1); if (NET.role && !told && !e.live) NET.took(e, 0); } if (target === e) target = null; }
  /** pick up one item from the ground: into the first free place, or a given place (dragged in the inventory) */
  function pickUp(e, place) {
    if (e && e.who) return takeFrom(e, place);
    if (!e || items.indexOf(e) < 0) return false;
    const inv = pl.inv;
    if (place) {
      if (inv.get(place)) return false;
      if (inv.why(e.it, place)) return false;
      inv._put(place, e.it); inv.ver++; removeItem(e);
    } else {
      const left = inv.add(e.it);
      if (left === e.it.n && !inv.hasRoom(e.it)) { Snd.play('uideny'); remark('full'); return false; }
      if (left) { e.it.n = left; if (NET.role) NET.took(e, left); } else removeItem(e);
    }
    fx.emit('pushoff', e.x, e.y, {count: [2, 3], colors: groundDust(e.x, e.y) || undefined});
    grabSound(e.it); pokeHud();
    return true;
  }
  /** put an item down at your feet (tap T, or dragged out of the inventory) */
  function dropItem(it) {
    pokeHud();
    const a = Math.atan2(pl.ay, pl.ax);
    return spawnItem(it, pl.x + Math.cos(a) * 6, pl.y + Math.sin(a) * 4 + 1, {z: 10, vx: Math.cos(a) * 26, vy: Math.sin(a) * 18, vz: 30, va: (Math.random() - .5) * 8, a: Math.random() * GA});
  }
  /** throw speed for a charge 0..1 (how long T was held) */
  function throwVel(charge, w) {
    // light things fly far, heavy things barely leave your hands (w = the stack's weight in kg)
    const k = Math.max(0.3, Math.min(1, 1.1 - 0.35 * (w || 0.5)));
    const sp = (55 + 165 * charge) * k;
    return [pl.ax * sp, pl.ay * sp * 0.85, (60 + 70 * charge) * (0.55 + 0.45 * k)];
  }
  function throwItem(it, charge) { if (pl === ME) threwAt = performance.now();
    const [vx, vy, vz] = throwVel(charge, window.Inv.itemWeight(it)), sgn = pl.ax >= 0 ? 1 : -1;
    const e = spawnItem(it, pl.x + pl.ax * 6, pl.y + pl.ay * 3 + 1, {z: 14, vx, vy, vz, va: sgn * (5 + 11 * charge), a: pl.ax >= 0 ? 0 : GA / 2});
    Snd.play('throwit', {vol: 0.5 + 0.6 * charge, rate: 1.15 - 0.2 * Math.min(1, window.Inv.itemWeight(it) / 3)});
    fx.emit('pushoff', pl.x, pl.y, {count: [2, 3], dir: Math.atan2(-vy, -vx), colors: groundDust(pl.x, pl.y) || undefined});
    return e;
  }
  /** where a throw with this charge would go: points (x, y - z) every step, and where it first lands */
  const arcPts = [];
  const throwArc = charge => arcFrom(pl.lug ? bodyVel(charge, pl.lug) : throwVel(charge, pl.inv.hand ? window.Inv.itemWeight(pl.inv.hand) : 0.5));
  function arcFrom(v) {
    arcPts.length = 0;
    let [vx, vy, vz] = v, x = pl.x + pl.ax * 6, y = pl.y + pl.ay * 3 + 1, z = 14;
    const dt = 1 / 60;
    for (let k = 0; k < 240; k++) {
      const nx = x + vx * dt, ny = y + vy * dt;
      if (at(Math.floor(nx / TILE), Math.floor((ny - 1) / TILE)) === 2 && (at(Math.floor(x / TILE), Math.floor((y - 1) / TILE)) === 2 || z > 8)) { x = nx; y = ny; if (z < 9) { z = 9; vz = Math.max(0, vz); } }
      else { if (solidAt(nx, y - 1)) vx *= -0.4; else x = nx; if (solidAt(x, ny - 1)) vy *= -0.4; else y = ny; }
      vz -= GRAV * dt; z += vz * dt;
      if (z <= 0) { arcPts.push(x, y, 0); return [x, y]; }
      arcPts.push(x, y, z);
    }
    return [x, y];
  }
  const THROW_TAP = 0.18, THROW_FULL = 0.9;
  const throwCharge = () => pl.throwT < THROW_TAP ? 0 : Math.min(1, (pl.throwT - THROW_TAP) / THROW_FULL);
  function startThrow() {
    if (pl.down) return false;                          // flat on the ground
    if (pl.use) { cancelUse(); return; }
    if (pl.throwT < 0 && (pl.inv.hand || pl.lug)) { pl.throwT = 0; pokeHud(); }
  }
  function releaseThrow() {
    if (pl.throwT < 0) return;
    const held = pl.throwT, charge = throwCharge(); pl.throwT = -1;
    if (pl.lug) { if (held < THROW_TAP) putDownBody(); else putDownBody(false, charge); return; }
    if (!pl.inv.hand) return;
    if (held < THROW_TAP) dropItem(pl.inv.take({k: 'hand'}));
    else throwItem(pl.inv.take({k: 'hand'}), charge);
    pokeHud();
  }
  /** drop a whole set of armour in front of you (debug buttons and number keys) */
  function spawnSet(id) {
    const a = Math.atan2(pl.ay, pl.ax);
    ['head', 'torso', 'legs'].forEach((p, k) => {
      const b = a + (k - 1) * 0.5;
      spawnItem(window.Inv.make(id + '_' + p), pl.x + Math.cos(b) * 18, pl.y + Math.sin(b) * 14, {z: 12, vx: Math.cos(b) * 20, vy: Math.sin(b) * 14, vz: 40, va: 4});
    });
  }
  // ---------------------------------------------------------------- the item in your hand
  const HSTEP = 360 / GA;
  function heldInfo() {
    if (pl.use) return pl.use.it ? {it: pl.use.it, ang: pl.use.U.hold} : null;
    const it = pl.inv.hand; if (!it) return null;
    const h = window.Inv.HOLD[it.key];
    return {it, ang: h ? h.a : [0, 0, 0]};
  }
  /** which pixel of a throwable burns before it goes: the rag, the end of the fuse */
  const WICK = {molotov: [2.5, 0.5], dynamite: [12.5, 3.5]};
  /** where that is on the one in pl's hand, as drawn this frame: [x, height above the ground] */
  function wickInHand(key) {
    const q = WICK[key], c = S.seq[pl.anim], h = q && c && heldPose(c[0] + (pl.frame || 0)); if (!h) return [pl.x + pl.ax * 6, 22]; const row = h.row, w = S.items.gsize[row * 2], hgt = S.items.gsize[row * 2 + 1], cell = h.u / GC, th = (cell % GA) * HSTEP * Math.PI / 180, dx = q[0] - w / 2, dy = q[1] - hgt / 2;
    let gx = dx * Math.cos(th) - dy * Math.sin(th); const gy = dx * Math.sin(th) + dy * Math.cos(th); if (cell >= GA) gx = -gx; return [pl.x - S.w / 2 + h.x + GC / 2 + gx, S.foot - (h.y + GC / 2 + gy)];
  }
  /** and on one flying or lying there: [x, height] */
  function wickOn(e, key) { const q = WICK[key]; if (!q) return [e.x, e.z + 5]; const row = ITEM_ROW[key], th = Math.round(e.a) * HSTEP * Math.PI / 180, dx = q[0] - S.items.gsize[row * 2] / 2, dy = q[1] - S.items.gsize[row * 2 + 1] / 2; return [e.x + dx * Math.cos(th) - dy * Math.sin(th), e.z + 1 - (dx * Math.sin(th) + dy * Math.cos(th))]; }
  /** the little light a burning rag gives, wherever the bottle is */
  function ragLight(N, x, y) { const o = {x, y, radius: 66, color: [1, 0.62, 0.3], power: 0.95, flicker: 0.25}; if (!N.lightId || !light.lights.has(N.lightId)) N.lightId = light.add(o); else light.set(N.lightId, o); N.lightAt = performance.now(); ragLit.add(N); }
  const ragLit = new Set(), ragLights = () => { for (const N of ragLit) if (performance.now() - N.lightAt > 90) { light.remove(N.lightId); N.lightId = 0; ragLit.delete(N); } };
  /** where to draw the held item for this frame: offset from the player sprite's corner, atlas cell, in front or behind */
  function heldPose(col, face = pl.face, doll = false) {
    const hi = heldInfo(); if (!hi || pl.lug && !doll) return null;
    if (!pl.use && !doll && (gunOf(hi.it) || meleeOf(hi.it))) return null;                  // a gun is drawn turned to the aim (gun code)
    const key = hi.it.key, row = ITEM_ROW[key]; if (row === undefined) return null;
    const hb = (face * S_COLS + col) * 3, hx = S.hands[hb] + 0.5, hy = S.hands[hb + 1] + 0.5;
    const deg = face === 0 ? hi.ang[1] : face === 3 ? hi.ang[2] : hi.ang[0];
    const a = ((Math.round(deg / HSTEP) % GA) + GA) % GA, th = a * HSTEP * Math.PI / 180;
    const w = S.items.gsize[row * 2], hgt = S.items.gsize[row * 2 + 1];
    const H = window.Inv.HOLD[key], grip = H && H.grip ? H.grip : [w / 2 - 0.5, hgt / 2 - 0.5];
    const dx = grip[0] + 0.5 - w / 2, dy = grip[1] + 0.5 - hgt / 2;
    let gx = GC / 2 + dx * Math.cos(th) - dy * Math.sin(th);
    const gy = GC / 2 + dx * Math.sin(th) + dy * Math.cos(th);
    const mir = face === 1;
    if (mir) gx = GC - gx;
    const cell = (mir ? GA : 0) + a;
    return {x: Math.round(hx - gx), y: Math.round(hy - gy), u: cell * GC, row, bo: (row * GA * 2 + cell) * 4, behind: !!S.hands[hb + 2]};
  }

  // ---------------------------------------------------------------- guns
  // The gun is drawn turned to exactly where you aim (a sheet of 64 angles), held in the 'aim' pose's hands; bullets
  // are fast projectiles swept against walls and bodies each step (guns.js). Aiming can't reach past the first wall.
  const GN = window.Guns, SND = window.Snd, QUIET = /^(ui|youdied|respawn|heartbeat|earring)/;
  // sounds: what you do is heard at your ears; what somebody else does comes from where they are, and what only they would hear isn't played
  // (small things your hands do that nothing else tells the others about: they hear them too)
  const NEARBY = new Set(['lampclick', 'ignite', 'jab', 'throwit', 'wear', 'goggles', 'fireselect', 'dryfire', 'uigrab', 'pickmetal', 'picksoft', 'pickhard', 'dfbatt', 'dfon', 'dfbeat', 'dfcharge', 'dfready', 'dfgood', 'dfbad', 'dfshock']);
  const Snd = new Proxy({}, {
    get(_, k) {
      if (k === 'play') return (key, o = {}) => { if (pl === ME) { if (NET.role === 'client' && NEARBY.has(key) && o.x === undefined) NET.did('bs', [key, o.vol || 1, o.rate || 1]); return SND.play(key, o); } if (QUIET.test(key)) return null; if (o.attach || o.x === undefined) { o = Object.assign({}, o, {x: pl.x, y: pl.y}); delete o.attach; if (o.cls === 'step') o.cls = 'zstep'; } return SND.play(key, o); };
      if (pl !== ME && (k === 'deafen' || k === 'hearAgain' || k === 'duck' || k === 'synth')) return () => {};
      const v = SND[k]; return typeof v === 'function' ? v.bind(SND) : v;
    },
    set(_, k, v) { SND[k] = v; return true; },
  });
  let sndUserMuted = false, setVolume = () => {}, showVol = () => {};
  try { sndUserMuted = localStorage.getItem('tikiSound') === 'off'; } catch (e) { /* storage may be off */ }
  const GUN_Z = 13;                                  // bullets fly at chest height
  const AC = window.Attach, gunOf = it => AC.of(it);                     // (the gun with everything that's on it counted in: attach.js)
  const meleeOf = it => { const d = it && window.Inv.DEFS[it.key]; return d && d.melee ? window.Melee.W[d.melee] : null; };
  const gunMods = {pierce: false, wall: false};      // test toggles
  const newGun = () => ({cd: 0, bloom: 0, kick: 0, climb: 0, punch: 0, flashT: 0, flashSeed: 1, flashA: 0, slideT: 0, ads: false, adsK: 0,
    act: null, rDown: false, rT: 0, raise: 0, aim: [0, 0], blocked: false, aimDist: 60, hit: 0, hitKill: false, hitHead: false,
    enemy: false, emptyT: 0, noSprint: 0, camKick: [0, 0], lastId: -1, sup: 0, flinch: 0, trig: false, magUI: false, handCol: null, handVer: -1,
    fDown: false, heat: 0, wispT: 0, recV: 0, recH: 0, moveK: 0, sway: 0, swayT: 0,
    // what is drawn of the shot (kick, climb, slide, flash) only changes on a slow retro clock, ANIM_STEP apart
    vis: {kick: 0, climb: 0, lift: 0, slide: false, flash: -1}, visN: 99, visT: 0});
  let gun = newGun();
  const ANIM_STEP = 1 / 15;
  // the muzzle flash is on its own, much quicker clock: a blink of about three frames (big, then small), light with it
  const FLASH_T = 0.05;
  const KICK_FRAMES = [1, 0.55, 0.22, 0], FLIP_FRAMES = [1, 0.5, 0.18, 0];
  const upSign = a => Math.cos(a) >= 0 ? -1 : 1;
  /** the chance that a piece of armour stops a bullet outright: better plates, weaker rounds */
  const armourStops = (ar, dmg) => Math.min(0.88, (perkOf(pl) === 'plates' ? 1.25 : 1) * ar * 0.03 * Math.pow(50 / Math.max(8, dmg), 0.7));
  /** how far recoil has jolted the aim off target (radians, either side) */
  const recoilAng = () => gun.recH + gun.sway;
  function applyGunVis() {
    const v = gun.vis, n = gun.visN, G = gunOf(pl.inv.hand), a = Math.atan2(pl.ay, pl.ax);
    const f = n < FLIP_FRAMES.length && G ? FLIP_FRAMES[n] : 0;
    v.kick = n < KICK_FRAMES.length && G ? KICK_FRAMES[n] * G.recoil.kick : 0;
    const hold = G ? 1 - (1 - G.ads.recoil) * gun.adsK : 1;
    v.climb = recoilAng() + (G ? upSign(a) * f * G.recoil.flip * hold * Math.abs(Math.cos(a)) : 0);   // side on: the muzzle tips up
    v.lift = G ? f * G.recoil.lift * hold * Math.abs(Math.sin(a)) : 0;                                 // front or back: the gun rises
    v.slide = n === 0 || gun.slideT > 0; v.flash = n <= 1 ? n : -1;
  }
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  /** the gun as fired: its data with the test toggles applied */
  const firedGun = G => Object.assign({}, G, {damage: G.damage * CF.punch(pl.inv.hand) * (1 + 0.45 * (pl.inv.hand && pl.inv.hand.up || 0)), pierce: gunMods.pierce ? Math.max(2, G.pierce) : G.pierce, wallPierce: gunMods.wall ? Math.max(1, G.wallPierce) : G.wallPierce});
  /** how wide the next shot can go (radians, half-cone) */
  function gunSpread(G) {
    const sp = G.spread, mv = gun.moveK;
    return (sp.hip + (sp.ads - sp.hip) * gun.adsK + (sp.move + (sp.adsMove - sp.move) * gun.adsK) * mv + gun.bloom + (gale ? Math.abs(windAt(pl.x, pl.y)) * 0.0011 : 0)) * (gun.adsK > 0 && perkOf(pl) === 'aim' ? 1 - 0.3 * gun.adsK : 1) * CF.spread(pl.inv.hand) * (body.aim || 1) * cv(pl).spread;
  }
  /** angle the gun is drawn at: the aim, plus recoil climb, tilted up while reloading / checking, lowered while running */
  /** 0..1: how far into a reload or a magazine check the gun has been brought up (eases in and out) */
  function actK() {
    const A = gun.act; if (!A) return 0;
    const e = Math.min(0.3, A.dur * 0.15), k = A.kind === 'check' ? Math.min(1, A.t / 0.18) : Math.max(0, Math.min(1, A.t / e, (A.dur - A.t) / e));
    return k * k * (3 - 2 * k);
  }
  function gunDrawAngle() {
    const a = Math.atan2(pl.ay, pl.ax) + gun.vis.climb, up = Math.cos(a) >= 0 ? -1 : 1;
    let d = a;
    if (gun.act) {
      const A = gun.act, t = A.t / A.dur;
      // the magazine going in shoves the gun up a touch; racking the slide snaps it back down
      const ti = A.kind === 'reload' ? A.ev.in : -1;    // (the moment the magazine goes in)
      const shove = ti > 0 && t > ti - 0.02 && t < ti + 0.08 ? Math.sin((t - ti + 0.02) / 0.1 * Math.PI) * 0.18 : 0;
      d = a + up * ((A.kind === 'check' ? 0.5 : 0.62) * actK() + shove);
    }
    const ph = pumpPhase(pl.inv.hand, gunOf(pl.inv.hand));
    if (ph > 0) d += up * 0.07 * ph;                 // pumping: the muzzle rocks up as the fore-end comes back
    if (pl.shove) return Math.atan2(pl.ay, pl.ax) + up * (pl.shove.go ? 1.25 : 0.8);   // shoving with the gun held across you
    if (gun.raise < 1) {                             // lowered: pointing down in front of you
      const low = pl.face === 3 ? -Math.PI / 2 : pl.face === 0 ? Math.PI / 2 : (pl.face === 2 ? 1.0 : Math.PI - 1.0);
      const r = gun.raise * gun.raise * (3 - 2 * gun.raise);
      d = low + wrapA(d - low) * r;
    }
    return d;
  }
  // ---- nothing you hold goes through a wall, a shut door or a pane of glass: first it's pulled in to the body, and when that isn't enough it's turned aside
  const noseAt = (tx, ty) => { const v = at(tx, ty); if (v === 2) { const w = doors.paneAt(tx, ty); return !w || !!(w.glass || w.boards); } return v === 1; };
  /** how much room there is from the middle of the body in that direction (px along the ground), up to `most` */
  function room(a, most) { const c = Math.cos(a), s = Math.sin(a); let m = most; for (const k of [0, -2.2, 2.2]) { const x = pl.x - s * k, y = pl.y + c * k; if (k && noseAt(Math.floor(x / TILE), Math.floor(y / TILE))) continue; const W = GN.castWall(x, y, c, s, m, TILE, noseAt), Q = doors.ray(x, y, c, s, W ? W.t : m); if (W || Q) m = Math.max(0, Math.min(m, (Q || W).t)); } return m; }
  /** something that reaches `reach` px from the body at angle a: [how far to pull it in, how far to turn it] */
  function fitIn(a, reach, most) {
    const free = room(a, reach + 1) - 1.5; if (free >= reach) return [0, 0]; const pull = Math.min(most, reach - free), left = reach - pull; if (left <= free + 0.01) return [pull, 0];
    const up = Math.cos(a) >= 0 ? -1 : 1; let best = null, bs = -1e9; for (const q of [up, -up]) for (let t = 0.15; t <= 1.9; t += 0.15) { const f = room(a + q * t, left + 1) - 1.5, v = Math.min(0, f - left) * 3 - t - (q === up ? 0 : 0.25); if (v > bs) { bs = v; best = q * t; } if (f >= left) break; } return [pull + Math.max(0, Math.min(left - 4, left - (room(a + (best || 0), left + 1) - 1.5))), best || 0];          /* (a tight corner: as close to the chest as it goes) */
  }
  /** a blade or a club where it would be drawn (P: hand, angle; bx, by: the body on the screen): moved so that its tip stays on this side */
  function fitBlade(P, bx, by, len) {
    const tx = P.px + Math.cos(P.a) * len - bx, ty = P.py + Math.sin(P.a) * len - by, reach = Math.hypot(tx, ty); if (reach < 7) return P; const a = Math.atan2(ty, tx), [pull, turn] = fitIn(a, reach, Math.min(13, len * 0.6)); if (!pull && !turn) return P; const c = Math.cos(turn), s = Math.sin(turn), hx = P.px - bx, hy = P.py - by; return Object.assign({}, P, {a: P.a + turn, px: bx + hx * c - hy * s - Math.cos(a + turn) * pull, py: by + hx * s + hy * c - Math.sin(a + turn) * pull});
  }
  /** (tests) where the muzzle is over the ground */
  const gunTip = () => { const G = gunOf(pl.inv.hand), L = lastGunScreen; if (!G || !L) return null; const [x, y] = gunPoint(G, G.muzzle, L[2], L[0], L[1]); return [x, y + GUN_Z]; };
  /** where the gun is: hand position on screen (relative to the sprite's corner) for this frame, and in front or behind */
  function gunHand(col, face) {
    const hb = (face * S_COLS + col) * 3;
    let hx = S.hands[hb] + 0.5, hy = S.hands[hb + 1] + 0.5;
    const aiming = pl.anim === 'aim' || pl.anim === 'aimw';
    if (face === 3 && aiming) hy -= 13;              // aiming away from the camera: held out ahead, up past your head
    return [hx, hy, face === 3];
  }
  /** world position of a point of the gun (ground x, screen y) — from the hand, at angle a, with recoil kick */
  function gunPoint(G, p, a, sx, sy) {
    const [px, py] = GN.point(G, p, a), back = gun.vis.kick * (1 - (1 - G.ads.recoil) * gun.adsK) - gun.adsK * G.ads.push;
    return [sx + px - Math.cos(a) * back, sy + py - Math.sin(a) * back - gun.vis.lift + 1.5 * (1 - gun.adsK) - 1.5 * gun.adsK * Math.abs(Math.cos(a))];
  }
  /** a bipod: standing still and aiming, it takes most of the kick */
  const steady = G => (G.rest && gun.adsK > 0.8 && gun.moveK < 0.12 ? G.rest : 1) * (perkOf(pl) === 'grip' ? 0.65 : 1) * cv(pl).kick;
  let lastGunScreen = null;                          // [handX, handY, angle] in world px (screen y), from the last frame drawn
  function aimRay() {
    // the point under the cursor at gun height, but never past the first wall on the way there
    const Dr = pl.drive, mx = Dr ? Dr.tx - pl.x : camLeft() + mouse.x - pl.x, my = Dr ? Dr.ty - pl.y : camTop() + mouse.y + GUN_Z - pl.y, r = recoilAng();
    // recoil jolts the aim off to one side (the crosshair jumps with it and comes back)
    const dx = mx * Math.cos(r) - my * Math.sin(r), dy = mx * Math.sin(r) + my * Math.cos(r), tx = pl.x + dx, ty = pl.y + dy, d = Math.hypot(dx, dy);
    if (d < 1) { gun.aim = [tx, ty]; gun.blocked = false; gun.aimDist = 1; return; }
    const W = GN.castWall(pl.x, pl.y, dx / d, dy / d, d, TILE, wallAt), Q = doors.ray(pl.x, pl.y, dx / d, dy / d, W ? W.t : d);
    if (W || Q) { const t = Math.max(0, (Q || W).t - 1); gun.aim = [pl.x + dx / d * t, pl.y + dy / d * t]; gun.blocked = true; gun.aimDist = t; }
    else { gun.aim = [tx, ty]; gun.blocked = false; gun.aimDist = d; }
  }
  // a shot's smoke: a quick cone of blast, then a puff that rolls forward, slows, swells and drifts up
  window.Particles.define('gunblast', {count: [4, 6], life: [.08, .2], speed: [60, 140], spread: .5, vz: [-4, 6], gravity: 0, drag: .002, size: [2, 3], colors: ['rgba(255,244,214,.75)', 'rgba(226,220,204,.55)', 'rgba(200,196,186,.3)'], layer: 'high', shape: 'blob'});
  window.Particles.define('gunsmoke', {count: [7, 10], life: [.8, 1.8], speed: [14, 56], spread: .8, jitter: 1, vz: [2, 9], gravity: -12, drag: .05, size: [2, 7], colors: ['rgba(240,236,226,.7)', 'rgba(222,218,208,.55)', 'rgba(204,200,192,.4)', 'rgba(184,182,176,.25)', 'rgba(164,162,158,.11)'], layer: 'high', shape: 'blob'});
  window.Particles.define('portsmoke', {count: [2, 3], life: [.5, 1], speed: [3, 10], spread: Math.PI * 2, jitter: 1, vz: [6, 12], gravity: -10, drag: .2, size: [1, 4], colors: ['rgba(226,222,212,.45)', 'rgba(200,197,190,.28)', 'rgba(170,168,162,.12)'], layer: 'high', shape: 'blob'});
  window.Particles.define('barrelwisp', {count: [1, 1], life: [.9, 1.7], speed: [0, 4], spread: Math.PI * 2, vz: [9, 17], gravity: -5, drag: .4, size: [1, 3], colors: ['rgba(220,218,212,.32)', 'rgba(200,198,192,.22)', 'rgba(180,178,174,.1)'], layer: 'high', shape: 'blob'});
  // dust and smoke kicked out of a wall by a hit
  window.Particles.define('impactsmoke', {count: [9, 13], life: [.9, 2], speed: [10, 50], spread: 1.5, jitter: 1.5, vz: [2, 12], gravity: -7, drag: .05, size: [2, 9], colors: ['rgba(214,206,184,.62)', 'rgba(198,190,170,.46)', 'rgba(178,172,156,.3)', 'rgba(160,155,142,.16)', 'rgba(150,146,136,.07)'], layer: 'high', shape: 'blob'});
  // sparks are drawn as streaks along their motion and cool as they fly (white, yellow, orange, dull red)
  // the muzzle: burning powder thrown out in a tight cone, fast and short; sometimes a bigger, slower spray
  window.Particles.define('mzsparks', {count: [4, 8], life: [.04, .12], speed: [170, 380], spread: .45, vz: [-6, 10], gravity: 0, drag: .02, size: [1, 1], colors: ['#fffbe0', '#ffd25a', '#ff9a30', '#c4521c'], layer: 'high', blend: 'lighter', streak: .018});
  window.Particles.define('mzsparks2', {count: [6, 11], life: [.1, .28], speed: [70, 200], spread: .9, vz: [0, 30], gravity: 120, drag: .06, size: [1, 1], colors: ['#ffe9a0', '#ffb347', '#ff7a26', '#a8381a'], layer: 'high', blend: 'lighter', streak: .016});
  // a hit: a white pop, a fast burst of sparks, then (a moment later) a few slower, heavier ones that fall and bounce
  window.Particles.define('impactpop', {count: [1, 1], life: [.05, .07], speed: [0, 0], size: [4, 1], colors: ['#ffffff', '#fff0c0', '#ffd27a'], layer: 'high', blend: 'lighter', shape: 'blob'});
  window.Particles.define('bsparks', {count: [8, 13], life: [.05, .15], speed: [120, 300], spread: 1.6, vz: [0, 45], gravity: 220, drag: .04, size: [1, 1], colors: ['#ffffff', '#fff0a0', '#ffc24a', '#ff8a30'], layer: 'high', blend: 'lighter', streak: .02});
  window.Particles.define('bsparks2', {count: [3, 6], life: [.3, .65], speed: [30, 95], spread: 2.2, vz: [25, 75], gravity: 330, bounce: .45, drag: .3, size: [1, 1], colors: ['#ffe9a0', '#ffb347', '#ff7a26', '#b8401a', '#6e2410'], layer: 'high', blend: 'lighter', streak: .014});
  window.Particles.define('chips', {count: [4, 7], life: [.3, .6], speed: [30, 90], spread: 1.6, vz: [20, 60], gravity: 320, bounce: .3, drag: .3, size: [1, 1], colors: ['#c9bd9a', '#a89b78', '#7d7258'], layer: 'high'});
  window.Particles.define('impactdust', {count: [4, 7], life: [.35, .8], speed: [8, 30], spread: 1.8, jitter: 1, vz: [2, 14], gravity: -6, drag: .1, size: [1, 3], colors: ['rgba(222,212,184,.7)', 'rgba(200,190,164,.45)', 'rgba(180,170,148,.22)'], layer: 'high'});
  window.Particles.define('fleshbits', {count: [2, 4], life: [.25, .5], speed: [40, 110], spread: .7, vz: [10, 40], gravity: 300, size: [1, 1], colors: ['#8a1622', '#b02533', '#5a0b12'], layer: 'high'});

  const PID2 = 1 << 21; let monsters = [];          // Henry and his like (hatredview.js): as many as there are just now
  function hitMonster(o, x, y, dx, dy, dmg) { if (!o || !gv) return; gv.shot(o.id, dmg); const a = Math.atan2(dy, dx), z = o.k === 'hatred' ? 16 + Math.random() * 44 : 12 + Math.random() * 28; gore.spray(x, y, z, a, 0.8, 0.6); fx.emit('fleshbits', x, y, {z, dir: a}); Snd.play('bullethitbody', {x, y, vol: 1, rate: 0.62, merge: 0.02}); const g = stateOf(ME).gun; g.hit = 1; g.hitHead = g.hitKill = false; }
  const PID = 1 << 20;                               // 'zombie index' that means you, for the bullets
  const bullets = new GN.Bullets({tile: TILE, isSolid: wallAt, hooks: {
    panel: (x, y, dx, dy, len, b) => { const q = doors.ray(x, y, dx, dy, len, true); const w = works.list.length && works.ray(x, y, dx, dy, q ? q.t : len) || q; return MAP.thing && decorRay(x, y, dx, dy, w ? w.t : len, b) || w; },
    panelHit: (b, p, x, y) => NET.role ? NET.by(bullets.by[b], () => panelHit(b, p, x, y)) : panelHit(b, p, x, y),
    query: (x0, y0, x1, y1, out, b) => {
      const wide = kans.by.size ? 20 : 0; let n = horde.count ? horde.query(x0 - wide, y0 - wide, x1 + wide, y1 + wide, out) : 0;
      if (b !== undefined) for (let k = 0; k < folk.length && n < out.length; k++) { const w = folk[k]; if (w.x > x0 - 6 && w.x < x1 + 6 && w.y > y0 - 6 && w.y < y1 + 6 && shotCanHit(b, w)) out[n++] = PID + k; } if (monsters.length && bullets.owner[b] === 0) for (let k = 0; k < monsters.length && n < out.length; k++) { const o = monsters[k]; if (!o.hide && !o.tint && !o.thing && !(o.z > 24) && o.x > x0 - 22 && o.x < x1 + 22 && o.y > y0 - 22 && o.y < y1 + 22) out[n++] = PID2 + k; }
      return n;
    },
    body: (i, b) => i >= PID2 ? monsters[i - PID2] ? [monsters[i - PID2].x, monsters[i - PID2].y - 6, monsters[i - PID2].k === 'hatred' ? 18 : 8] : null : i >= PID ? (b !== undefined && folk[i - PID] && shotCanHit(b, folk[i - PID]) ? (w => w.down ? [w.x, w.y, 7] : [w.x, w.y - 2, 5])(folk[i - PID]) : null) : horde.alive[i] ? horde.aloft[i] > 0 || b !== undefined && bullets.owner[b] !== 0 && bullets.by[b] && bullets.by[b].team === 1 && horde.team[i] === 1 ? null : horde.kind[i] === 1 ? [horde.x[i], horde.y[i] - 5, kans.of(i).act === 'guard' ? 22 : 16] : [horde.x[i], horde.y[i], 6.5] : null,
    hit: (b, i, x, y, dx, dy, dmg) => NET.role ? NET.by(bullets.by[b], () => bulletHit(b, i, x, y, dx, dy, dmg)) : bulletHit(b, i, x, y, dx, dy, dmg),
    wall: (b, x, y, nx, ny, kind) => bulletHitsWall(b, x, y, nx, ny, kind),
    listener: () => pl.down ? null : [pl.x, pl.y],
    whiz: (b, x, y, d, side) => nearMiss(x, y, d, side, b),
    pass: (b, i, d, x, y, dmg) => bulletPassesZombie(b, i, d, dmg),
  }});
  const bulletHit = (b, i, x, y, dx, dy, dmg) => i >= PID2 ? hitMonster(monsters[i - PID2], x, y, dx, dy, dmg * (1 + 0.45 * (ME.inv.hand && ME.inv.hand.up || 0))) : i >= PID ? bulletHitsPerson(b, folk[i - PID], x, y, dx, dy, dmg) : bulletHitsZombie(b, i, x, y, dx, dy, dmg), panelHit = (b, p, x, y) => p.e ? bulletHitsDecor(b, p, x, y) : p.p ? bulletHitsWork(b, p, x, y) : bulletHitsPanel(b, p, x, y);
  /** a person is hit: your own hits show on the crosshair like they do on zombies (small: armour or a shield took it) */
  function bulletHitsPerson(b, w, x, y, dx, dy, dmg) {
    if (!pvpOn && peace(bullets.by[b] || (bullets.owner[b] === 0 ? ME : null), w)) return 'past';
    const all = NET.role && !bullets.by[b] && NET.who() && NET.who().world; if (NET.role && !(NET.owned(w) && (all || NET.may()))) {                              // he's run somewhere else: the hit goes there. Or it's somebody else's shot: he'll tell
      const alive = !(w.down && w.down.dead) && w.vit.hp > 0 && !(w.safeT > 0), sure = !all && NET.may(), puff = () => { gore.spray(x, y, 16, Math.atan2(dy, dx), 0.7, 0.5); Snd.play('bullethitbody', {x, y, vol: 0.8, merge: 0.02}); }; if (!alive) return 'stop'; if (bullets.owner[b] === 0) oops(w);
      if (!sure) { if (all || foeish(w) && foeish(bullets.by[b])) puff(); return 'stop'; }          // (somebody else's shot: whoever fired it says whom it hit, and then it shows. Splinters, and what the enemies do to each other: as it looks from here)
      shotAt = ''; const g = gun, seen = NET.hurt(w, 'b', [bullets.gun[b].key, bullets.by[b] ? bullets.by[b].nid || 0 : 0, Math.round(x), Math.round(y), Math.round(dx * 1000), Math.round(dy * 1000), Math.round(dmg * 10) / 10]); if (!seen) puff();
      if (bullets.owner[b] === 0) { g.hit = seen && !shotAt ? Math.max(g.hit, 0.6) : 1; g.hitKill = seen === 2; g.hitHead = !!seen && shotAt === 'head'; } return 'stop';
    }
    hitBy(w, bullets.by[b] || (bullets.owner[b] === 0 ? ME : null), bullets.gun[b] && bullets.gun[b].key); const own = bullets.owner[b] === 0 && w !== ME, alive = !(w.down && w.down.dead) && w.vit.hp > 0 && !(w.safeT > 0); shotAt = ''; if (own && alive) oops(w); const out = as(w, () => bulletHitsPlayer(b, x, y, dx, dy, dmg)); if (!own || !alive) return out;
    const g = stateOf(ME).gun; if (!shotAt) { g.hit = Math.max(g.hit, 0.6); g.hitKill = g.hitHead = false; } else { g.hit = 1; g.hitKill = w.vit.hp <= 0; g.hitHead = shotAt === 'head'; struck(-1); if (g.hitKill) ME.life.kills++; } return out;
  }
  /** who hurt somebody last, and with what (games.js tells everybody who got whom) */
  const hitBy = (w, by, k) => { if (w && by && by !== w) w.hitBy = {n: by.nid || 0, w: by, k: k || '', t: performance.now()}; };
  /** you hit somebody on your own side: it says so, once every few seconds for each of them */
  const oopsT = new WeakMap(); function oops(w) { if (w === ME || w.team !== ME.team || !friendK || !pvpOn || foeish(w) || ME.down && ME.down.dead || w.down && w.down.dead || w.safeT > 0 || NET.guess) return; const t = performance.now(); if (t - (oopsT.get(w) || -1e9) < 4000) return; oopsT.set(w, t); ME.run.friendly++; ui.toast('Friendly fire: ' + (w.name || 'he') + ' is on your side', true); }
  let friendK = 0.25;                                 // what's left of a hit by somebody on your side
  /** pvp off (console): nothing one player does hurts another, whichever side they're on: bullets go past, blades, bombs, fire and spores do nothing. Enemies and zombies as always */
  let pvpOn = true; const peace = (by, w) => !pvpOn && !!by && by !== w && !foeish(by) && !foeish(w) && folk.includes(by);
  let shotAt = '';                                    // the part a bullet went into just now ('': it was stopped)
  /** can bullet b hit this person? Not whoever fired it (a ricochet: anybody). Someone lying down only when they were aimed at */
  const shotCanHit = (b, w) => { const by = bullets.by[b], own = bullets.owner[b]; if (own !== 2 && (by === w || own === 0 && w === ME)) return false; return !w.down || !w.down.dead && bullets.low[b] === w; };
  const casings = new GN.Casings({tile: TILE, isSolid: (tx, ty) => at(tx, ty), onLand: (x, y, n, kind) => {
    // brass rings on the ground, a plastic shell just clatters; each bounce quieter
    if (kind === 1) Snd.play('carpetstep', {x, y, rate: 1.7, vol: 0.32 / n, cls: 'tink', merge: 0.04});
    else Snd.play('bullethitmetal', {x, y, rate: kind === 2 ? 1.9 : 2.5, vol: 0.13 / n, cls: 'tink', merge: 0.04});
  }});
  const gunLights = [];                               // short flashes: {id, t}
  const tracerLights = [];                            // a small pool of lights that ride along with bullets at night
  function flashLight(x, y, radius, power, color, t, what = 'spark') {
    gunLights.push({id: light.add({x, y, radius, power, color, flicker: 0, flash: what}), t});
  }
  // ---------------------------------------------------------------- shooting, by fire mode and by how the gun is fed
  /** the gun's fire mode now (semi, auto, burst2/3, pump, bolt, single, both) */
  const modeOf = (it, G) => G.modes[Math.min(G.modes.length - 1, it.mode || 0)];
  const manualMode = m => m === 'pump' || m === 'bolt';
  /** a sound of the gun in your hands (played at your ears, through the room you're in) */
  const handSnd = (key, vol, rate = 1) => { if (!key) return; gunSnd(key, {vol, rate}); if (NET.role) NET.did('bs', [key, vol, rate]); };
  function gunSnd(key, o = {}) { return key ? Snd.play(key, Object.assign({attach: true}, o)) : null; }
  /** a round ready to go off? (open-bolt guns fire straight from the magazine; revolvers and double barrels from
   *  their chambers) */
  function roundReady(it, G) {
    if (G.feed === 'shells') return !!it.tubes[it.at];
    if (G.feed === 'cylinder' || G.feed === 'break') return it.rounds > 0;
    if (G.open) return !!(it.mag && it.mag.rounds > 0);
    return !!it.chamber;
  }
  /** a makeshift gun and the shot it just fired: a little more worn, and now and then stuck */
  function wornShot(it, G, shots) { shots *= (MOD.on('work') ? it.made ? 1 : 4 : MOD.v.wear) * cv(pl).wear; if (CF.wear(it, shots * (it.att && it.att.muzzle ? 1.1 : 1))) { pl.inv.ver++; Snd.play('clankbig', {vol: 0.7, rate: 1.3}); remark('broken'); return; } if (Math.random() < CF.odds(it) * shots * MOD.v.jam * cv(pl).jam) { it.jam = 1; pl.inv.ver++; } }
  /** Bullet Rain, Workshop (mods.js): ordinary guns give out too */
  function tiredGun(it, G, shots) { const k = MOD.on('bullets') ? 1 : MOD.on('work') ? 1.6 : 0; if (!k || CF.isWorn(it) || it.made || it.c <= 0) return; it.tired = (it.tired || 0) + shots * k * cv(pl).wear; const life = 70 + 10 * Math.min(40, G.cap || 8); if (it.tired > life) { it.c = 0; pl.inv.ver++; Snd.play('clankbig', {vol: 0.7, rate: 1.3}); remark('broken'); } else if (Math.random() < 0.05 * k * Math.pow(it.tired / life, 1.5) * shots) { it.jam = 1; pl.inv.ver++; } }
  /** the stuck round comes out, and the next one goes up */
  function clearJam(it, G) { delete it.jam; pl.inv.ver++; if (G.feed === 'cylinder' || G.feed === 'break') return; if (it.chamber || G.open) ejectCase(G, G.casing); if (G.open) { if (it.mag && it.mag.rounds > 0) it.mag.rounds--; } else { it.chamber = false; it.needPump = false; feedNext(it, G); } }
  /** the action brings the next round up into the chamber */
  function feedNext(it, G) {
    if (G.feed === 'mag' || G.feed === 'clip') { if (it.mag && it.mag.rounds > 0) { it.mag.rounds--; it.chamber = true; } }
    else if (G.feed === 'tube' || G.feed === 'internal') { if (it.rounds > 0) { it.rounds--; it.chamber = true; } }
  }
  const roundsWord = G => window.Inv.DEFS[G.ammo].name;
  /** where a case comes out of the gun, and out it goes (kind: brass | shell | big) */
  function ejectCase(G, kind, k = 1) {
    const L = lastGunScreen; if (!L) return;
    const a = L[2], [ex, ey] = gunPoint(G, G.port, a, L[0], L[1]), side = Math.cos(a) >= 0 ? 1 : -1;
    for (let n = 0; n < k; n++) {
      const ej = a + Math.PI / 2 * side * (pl.face === 3 ? -1 : 1) + (Math.random() - 0.5) * 0.6, es = 50 + Math.random() * 40;
      casings.spawn(ex, ey + GUN_Z, GUN_Z + 1, Math.cos(ej) * es - Math.cos(a) * 14, Math.sin(ej) * es * 0.6 - Math.sin(a) * 10, 70 + Math.random() * 50, kind);
    }
  }
  /** pull the trigger (one pull; bursts and automatic fire keep calling fireGun from updateGun) */
  function pullTrigger() {
    const it = pl.inv.hand, G = gunOf(it); if (!G) return;
    const m = modeOf(it, G);
    if (gun.act && gun.act.kind === 'load') { gun.act.stop = true; return; }     // a click stops loading shells
    // a pump gun: the click after a shot works the pump (the spent shell out, the next one in); the one after fires
    if (it.needPump || (m === 'pump' && !it.chamber && it.rounds > 0)) { pumpAction(it, G); return; }
    if (fireGun() && (m === 'burst2' || m === 'burst3')) gun.burst = (m === 'burst2' ? 2 : 3) - 1;
  }
  function fireGun() {
    const it = pl.inv.hand, G = gunOf(it);
    if (!G || pl.down || pl.use || pl.shove || (ui && ui.open)) return false;
    if (gun.act) { if (gun.act.kind === 'check') endCheck(); else return false; }
    if (gun.cd > 0 || gun.cycleT > 0) return false;
    if (gun.raise < 0.75) { gun.noSprint = 0.35; return false; }       // still coming up from a sprint
    const fm = modeOf(it, G), mine = it.c !== undefined && !pl.brain && !NET.show && !NET.replay;
    if (mine && (it.c <= 0 || it.jam)) { gun.cd = 0.3; gun.emptyT = 0.6; gun.burst = 0; gun.trig = false; gunSnd(it.jam ? 'dryfire' : 'clank', {vol: 0.8, rate: 0.85}); remark(it.jam ? 'jam' : 'broken'); return false; }
    if (!roundReady(it, G)) {
      gun.cd = 0.25; gun.emptyT = 0.6; gun.burst = 0; gunSnd('dryfire', {vol: 0.85});
      return false;
    }
    if (G.feed === 'shells') return lobShell(it, G);
    // the round (or both barrels) goes
    let shots = 1;
    if (G.feed === 'break') { shots = fm === 'both' ? it.rounds : 1; it.rounds -= shots; it.spent += shots; }
    else if (G.feed === 'cylinder') { it.rounds--; it.spent++; }
    else if (G.open) it.mag.rounds--;
    else { it.chamber = false; if (!manualMode(fm)) feedNext(it, G); }
    if (mine) { wornShot(it, G, shots); if (MOD.key) tiredGun(it, G, shots); } gun.cd = 60 / G.rpm; gun.noSprint = 0.35; pokeHud(); if (pl === ME && CH.free() && !NET.show) { if (it.mag) it.mag.rounds++; else if (it.rounds !== undefined) { it.rounds += shots; if (it.spent) it.spent = Math.max(0, it.spent - shots); } } if (pl === ME && gv && gv.q) gv.fired(); if (NET.role) NET.did('sh', [it.mode || 0, Math.round(Math.atan2(pl.ay, pl.ax) * 1000), gun.adsK > 0.5 ? 1 : 0, Math.round(gun.aim[0] - pl.x), Math.round(gun.aim[1] - pl.y)]);
    const aFace = Math.atan2(pl.ay, pl.ax), a0 = aFace + recoilAng();
    const L = lastGunScreen || [pl.x, pl.y - GUN_Z, a0];
    const [mx, my] = gunPoint(G, G.muzzle, a0, L[0], L[1]);
    // the bullet starts at the muzzle (kept out of walls) and goes to the crosshair, give or take the spread
    let [gx, gy] = openPoint(pl.x, pl.y, mx, my + GUN_Z, 0.5);
    const toAim = Math.atan2(gun.aim[1] - gy, gun.aim[0] - gx), near = Math.hypot(gun.aim[0] - gx, gun.aim[1] - gy) < 14;
    const FG = CH.gun(pl, firedGun(G), it); if (!G.quiet) CH.reveal(pl); else pl.quietT = performance.now() + 9000;
    // a zombie right up against you, inside the barrel's reach where you're aiming: the shot goes from your body
    // toward the crosshair, so it can't slip past it
    let body = folk.some(w => { if (w === pl || w.down) return false; const ex = w.x - pl.x, ey = w.y - pl.y, el = Math.hypot(ex, ey), ax = gun.aim[0] - pl.x, ay = gun.aim[1] - pl.y; return el > 0.5 && el < Math.hypot(gx - pl.x, gy - pl.y) + 8 && (ex * ax + ey * ay) / (el * (Math.hypot(ax, ay) || 1)) > 0.8; });
    if (horde.count) {
      const reach = Math.hypot(gx - pl.x, gy - pl.y) + 8, ax = gun.aim[0] - pl.x, ay = gun.aim[1] - pl.y, al = Math.hypot(ax, ay) || 1;
      const n = horde.query(pl.x - reach, pl.y - reach, pl.x + reach, pl.y + reach, zbuf);
      for (let k = 0; k < n && !body; k++) {
        const j = zbuf[k]; if (!horde.alive[j]) continue;
        const ex = horde.x[j] - pl.x, ey = horde.y[j] - pl.y, el = Math.hypot(ex, ey);
        if (el < reach && el > 0.5 && (ex * ax + ey * ay) / (el * al) > 0.8) body = true;
      }
    }
    const bodyDir = Math.atan2(gun.aim[1] - pl.y, gun.aim[0] - pl.x); let low = null; for (const w of folk) if (w !== pl && w.down && Math.hypot(w.x - gun.aim[0], w.y - gun.aim[1]) < 13) low = w;      // (aimed at somebody on the ground)
    if (pl === ME && !(NET.role && (NET.show || NET.replay))) ME.run.shots++; if (onShot) onShot(pl, gx, gy, toAim, G); let bulb = !body && !low && !(NET.role && (NET.show || NET.replay || !NET.may())) ? lampAimed(gun.aim[0], gun.aim[1]) : null;
    for (let s = 0; s < shots; s++) {
      const dir = (body ? bodyDir : near ? a0 : toAim) + gauss() * gunSpread(G);
      for (let p = 0; p < (G.pellets || 1); p++) {
        const d = dir + (G.pellets ? gauss() * G.pelletSpread : 0), cx = Math.cos(d), cy = Math.sin(d);
        if (body) { bullets.fire({x: gx, y: gy, z: GUN_Z, dir: d, owner: pl === ME ? 0 : 1, by: pl, low, gun: FG, origin: [pl.x, pl.y]}); continue; }
        if (bulb) { const [lx, ly, lr] = lampAtOf(bulb), t = (lx - gx) * cx + (ly - gy) * cy; if (t > 0 && t < 700 && Math.abs((lx - gx) * cy - (ly - gy) * cx) < lr + 1) { const e = bulb; bulb = null; later(0.02 + t / 9000, () => shootLamp(e)); } }
        // from level with your body: a zombie right up against you (inside the barrel's length) is hit too
        let back = Math.max(0, (gx - pl.x) * cx + (gy - pl.y) * cy);
        if (back > 0 && wallAt(Math.floor((gx - cx * back) / TILE), Math.floor((gy - cy * back) / TILE))) back = 0;
        bullets.fire({x: gx, y: gy, z: GUN_Z, dir: d, owner: pl === ME ? 0 : 1, by: pl, low, gun: FG, back});
      }
    }
    // the look of it: flash, light, smoke, sparks
    const still = G.cal === 'xbolt' || G.cal === 'nail'; if (!still) {          // (a crossbow doesn't flash)
    gun.flashSeed = (Math.random() * 1e9) | 0; gun.flashA = a0; gun.flashT = FLASH_T;
    if (lightMode !== 'day') flashLight(gx, gy, G.flash.light * 1.4 * (shots > 1 ? 1.3 : 1), G.quiet ? 0.7 : 2.8, [1, 0.86, 0.58], FLASH_T, G.quiet ? 'spark' : 'gun');
    fx.emit('gunsmoke', mx, my + GUN_Z, {z: GUN_Z, dir: a0, count: shots > 1 ? [12, 16] : undefined});
    fx.emit('gunblast', mx, my + GUN_Z, {z: GUN_Z, dir: a0});
    fx.emit('mzsparks', mx, my + GUN_Z, {z: GUN_Z, dir: a0});
    if (Math.random() < 0.3) fx.emit('mzsparks2', mx, my + GUN_Z, {z: GUN_Z, dir: a0});   // now and then a bigger spray of burning powder
    gun.heat = Math.min(2.5, gun.heat + 0.45 * shots); gun.wispT = 0.25;
    const [ex, ey] = gunPoint(G, G.port, a0, L[0], L[1]);
    fx.emit('portsmoke', ex, ey + GUN_Z, {z: GUN_Z + 1}); }
    // the case: thrown out now by a self-loading gun; by the pump or the bolt in a moment; a revolver and a double
    // barrel keep theirs until they're opened
    if (fm === 'pump') it.needPump = true;           // the spent shell stays in until you pump it (next click)
    else if (manualMode(fm)) {                       // a bolt gun: worked straight after the shot
      gun.cycleT = G.cycle + 0.12; gun.cycleMax = gun.cycleT; gun.cycleLead = 0.12;
      later(0.12, () => { if (held(it)) gunSnd(fm === 'pump' ? G.snd.pump : G.snd.bolt, {vol: 0.9}); });
      later(0.12 + G.cycle * 0.4, () => { if (held(it)) ejectCase(G, G.casing); });
    } else if (G.feed !== 'cylinder' && G.feed !== 'break') ejectCase(G, G.casing);
    // the Garand: the last round gone, the empty clip flies out with its ping and the bolt stays open
    if (G.feed === 'clip' && it.mag && it.mag.rounds === 0 && !it.chamber) later(0.05, () => ejectClip(it, G));
    // and the feel of it: the gun kicks back and climbs, the camera kicks, the crosshair blooms
    const R = G.recoil, both = shots > 1 ? 1.6 : 1;
    const hold = (1 - (1 - G.ads.recoil) * gun.adsK) * steady(G);  // a steadier grip aiming down the sights
    gun.kick = R.kick * both; gun.visN = 0; gun.visT = 0;
    gun.recH = Math.max(-R.max * both, Math.min(R.max * both, gun.recH + (Math.random() < 0.5 ? -1 : 1) * R.jump * both * (0.5 + Math.random() * 0.5) * hold));
    gun.bloom = Math.min(G.spread.max, gun.bloom + (G.spread.shot + (G.spread.adsShot - G.spread.shot) * gun.adsK) * both * steady(G));
    gun.punch = R.punch * hold * both; gun.camKick[0] -= Math.cos(a0) * R.cam * hold * both; gun.camKick[1] -= Math.sin(a0) * R.cam * hold * both;
    knockback(G, a0, both, hold);
    // the shot shakes the screen by its calibre (topped up, not piled on, so automatics don't run away)
    const calShake = (GN.CAL_SHAKE[G.caliber] || 0.3) * (shots > 1 ? 1.25 : 1) * (1 - 0.35 * gun.adsK) * (reduceMotion && reduceMotion.matches ? 0.35 : 1);
    if (pl === ME) cam.trauma = Math.min(1, Math.max(cam.trauma, calShake)); applyGunVis();
    // the sound: every gunshot sits at the same level; both barrels at once is two shots on top of each other
    if (G.quiet) gunSnd(G.quiet.key, {rate: G.quiet.rate, vol: G.quiet.vol}); else gunSnd(G.snd.fire, {rate: G.snd.fireRate || 1});
    if (shots > 1) gunSnd(G.snd.fire, {rate: (G.snd.fireRate || 1) * 0.96, delay: 0.012, vol: 0.8});
    return true;
  }
  /** the kick of a big gun goes into you as well: a short step back, less when you're braced or aiming. px/s, gone in a moment (about a ninth of it in px) */
  const KNOCK = {'12ga': 44, '.338 LM': 74, '7.62x54R': 40, '7.62x51': 46, '.30-06': 40, '.50 AE': 26, '.44 Mag': 24, '40mm': 50};
  function knockback(G, a, both, hold) {
    let v = (KNOCK[G.cal] || 0) * (G.auto ? 0.5 : 1) * both * (0.55 + 0.45 * hold); if (!v || pl.down) return; const p = melee.m.push, l = Math.hypot(p[0], p[1]); v = Math.max(0, Math.min(v, 95 - l)); p[0] -= Math.cos(a) * v; p[1] -= Math.sin(a) * v * 0.85;
    if (v > 38) fx.emit('skid', pl.x, pl.y, {count: [1, 3], dir: a + Math.PI, colors: groundDust(pl.x, pl.y) || undefined});
  }
  // ---- the grenade launcher: six chambers, each with whatever shell you put in it by hand (inventory). It lobs the one that's up and turns to the next
  /** turn the cylinder to the next loaded chamber after the one that's up (or leave it) */
  function turnTubes(it) { const n = it.tubes.length; for (let k = 1; k <= n; k++) { const q = (it.at + k) % n; if (it.tubes[q]) { it.at = q; return true; } } return false; }
  function lobShell(it, G) {
    const S1 = it.tubes[it.at], kind = window.Inv.def(S1).shell, K = BM.K[kind]; it.tubes[it.at] = null; turnTubes(it); pl.inv.ver++;
    gun.cd = 60 / G.rpm; gun.noSprint = 0.35; pokeHud(); const a0 = Math.atan2(pl.ay, pl.ax) + recoilAng(), L = lastGunScreen || [pl.x, pl.y - GUN_Z, a0], [mx, my] = gunPoint(G, G.muzzle, a0, L[0], L[1]);
    const [gx, gy] = openPoint(pl.x, pl.y, mx, my + GUN_Z, 3), D0 = Math.hypot(gun.aim[0] - gx, gun.aim[1] - gy), near = D0 < 14, a = (near ? a0 : Math.atan2(gun.aim[1] - gy, gun.aim[0] - gx)) + gauss() * gunSpread(G) * 0.5, d = Math.max(26, Math.min(K.reach, near ? 60 : D0)), T = Math.max(0.1, d / 390), vz = (0.5 * GRAV * T * T - 14) / T;
    const e = spawnItem(S1, gx, gy, {z: 14, vx: Math.cos(a) * d / T, vy: Math.sin(a) * d / T, vz, va: 0, a: ((Math.round(a / (Math.PI * 2) * GA) % GA) + GA) % GA}); e.live = {kind, K, t: 0, fuse: 0, by: pl, pvx: e.vx, pvy: e.vy, snd: 0, trail: true}; lives.push(e); if (NET.role) NET.did('sl', [S1.key, kind, Math.round(gx), Math.round(gy), Math.round(e.vx), Math.round(e.vy), Math.round(vz), Math.round(a0 * 1000)]);
    if (onShot) onShot(pl, gx, gy, a, G);
    gun.flashSeed = (Math.random() * 1e9) | 0; gun.flashA = a0; gun.flashT = FLASH_T; if (lightMode !== 'day') flashLight(gx, gy, G.flash.light * 1.4, 2, [1, 0.86, 0.58], FLASH_T, 'gun');
    fx.emit('gunsmoke', mx, my + GUN_Z, {z: GUN_Z, dir: a0, count: [10, 14]}); gun.heat = Math.min(2.5, gun.heat + 0.6); gun.wispT = 0.25;
    const R = G.recoil, hold = 1 - (1 - G.ads.recoil) * gun.adsK; gun.kick = R.kick; gun.visN = 0; gun.visT = 0; gun.recH = Math.max(-R.max, Math.min(R.max, gun.recH + (Math.random() < 0.5 ? -1 : 1) * R.jump * hold * 0.7)); gun.bloom = Math.min(G.spread.max, gun.bloom + G.spread.shot); gun.punch = R.punch * hold; gun.camKick[0] -= Math.cos(a0) * R.cam * hold; gun.camKick[1] -= Math.sin(a0) * R.cam * hold;
    knockback(G, a0, 1, hold); if (pl === ME) cam.trauma = Math.min(1, Math.max(cam.trauma, 0.3)); applyGunVis(); gunSnd(G.snd.fire); later(0.16, () => { if (held(it)) gunSnd('fireselect', {vol: 0.7, rate: 0.7}); });
    return true;
  }
  window.Inv.onCell = () => Snd.play('dfbatt', {vol: 0.9});
  window.Inv.onShell = () => { Snd.play('glreload', {vol: 0.9, dur: 0.42}); Snd.play('shotgunshellin', {vol: 0.7, rate: 0.62, delay: 0.1}); gun.cd = Math.max(gun.cd, 0.4); };
  /** rack the pump: back (the spent shell flies out), forward (the next shell from the tube goes in) */
  function pumpAction(it, G) {
    if (gun.cycleT > 0 || gun.act || pl.down || gun.raise < 0.75) return;
    if (NET.role) NET.did('pm'); gun.cycleT = G.cycle; gun.cycleMax = G.cycle; gun.cycleLead = 0;
    gunSnd(G.snd.pump || 'remingtonpump', {vol: 0.95});
    const spent = it.needPump; it.needPump = false;
    if (spent) later(G.cycle * 0.35, () => { if (held(it)) ejectCase(G, G.casing); });
    pl.inv.ver++; pokeHud();
  }
  /** the Garand's empty clip: out with a ping, onto the floor beside you */
  function ejectClip(it, G) {
    if (!it.mag) return;
    const clip = it.mag; it.mag = null;
    handSnd(G.snd.ping, 0.9);
    const L = lastGunScreen, side = L && Math.cos(L[2]) < 0 ? -1 : 1;
    let [x, y] = openPoint(pl.x, pl.y, pl.x + side * (10 + Math.random() * 8), pl.y + 4 + Math.random() * 6, 1);
    spawnItem(clip, x, y);
    fx.emit('portsmoke', pl.x, pl.y, {z: GUN_Z + 2});
  }
  /** V: next fire mode (if the gun has more than one) */
  function switchMode() {
    const it = pl.inv.hand, G = gunOf(it); if (!G || pl.down) return;
    if (G.feed === 'shells') { const was = it.at; if (turnTubes(it) && it.at !== was) { gunSnd('fireselect', {vol: 0.9, rate: 0.75}); pl.inv.ver++; pokeHud(); } else Snd.play('uideny'); return; }
    if (G.modes.length < 2) { Snd.play('uideny'); return; }
    it.mode = ((it.mode || 0) + 1) % G.modes.length; gun.burst = 0;
    gunSnd('fireselect', {vol: 0.9}); pl.inv.ver++; pokeHud();
  }
  /** mouse buttons with a gun in hand, from the buttons held right now: left = trigger (one shot per press), right = sights */
  function gunButtons(e) {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    const L = !!(e.buttons & 1), R = !!(e.buttons & 2), G = gunOf(pl.inv.hand);
    if (!e.buttons) gun.screenPress = false;
    if (!G || (ui && ui.open) || !gun.screenPress) { gun.trig = false; gun.ads = false; return; }   // (a click on the page's buttons isn't a shot)
    if (L && !gun.trig) { gun.trig = true; pullTrigger(); } else if (!L) gun.trig = false;
    gun.ads = R;
  }

  let meleePress = false, mL = false, mR = false;
  function meleeButtons(e) {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    const L = !!(e.buttons & 1), R = !!(e.buttons & 2);
    if (!e.buttons) meleePress = false;
    if (!meleeOf(pl.inv.hand) || (ui && ui.open) || !meleePress) { if (mL) melee.release(); if (mR) melee.unguard(); mL = mR = false; return; }
    if (L && !mL) melee.press(); else if (!L && mL) melee.release();
    if (R && !mR) melee.parry(); else if (!R && mR) melee.unguard();
    mL = L; mR = R;
  }

  // ---------------------------------------------------------------- reloading, the way each gun really does it
  /** when the magazine comes out, goes in, and the slide / bolt goes home, from the clicks in the gun's reload sound
   *  (seconds); without the sound, the usual fractions of dur */
  function reloadTimes(G, dur) {
    const M = Snd.marks(G.snd.reload) || [];
    const strong = M.filter(m => m[1] >= 0.35 && m[0] < dur);
    const outM = strong.find(m => m[0] <= dur * 0.45);
    const mid = M.filter(m => m[0] >= dur * 0.3 && m[0] <= dur * 0.85).sort((a, b) => b[1] - a[1])[0];
    const tOut = outM ? Math.max(0.12, outM[0]) : dur * 0.16, tIn = mid ? mid[0] : dur * 0.62;
    const after = strong.filter(m => m[0] > tIn + 0.15);
    const tRack = after.length ? after[after.length - 1][0] : Math.min(dur - 0.08, tIn + dur * 0.2);
    return {out: Math.min(tOut, tIn - 0.2), in: tIn, rack: Math.max(tIn + 0.1, tRack)};
  }
  /** R: reload in the way this gun is fed */
  function startReload() {
    const it = pl.inv.hand, G = gunOf(it); if (!G || gun.act || pl.down || gun.cycleT > 0) return; if (NET.role && G.feed !== 'shells') { if (pl === ME && NET.invNow) NET.invNow(); NET.did('rl'); }
    if (it.jam) { gun.act = {kind: 'rack', clear: true, t: 0, dur: 1, fed: false}; gun.trig = false; gunSnd(G.snd.bolt || G.snd.pump || 'pistolmagout', {vol: 0.9, rate: 0.85}); later(0.45, () => { if (held(it)) gunSnd('clank', {vol: 0.35, rate: 1.5}); }); return; }
    if (G.feed === 'shells') { if (pl === ME && ui) { ui.openPanel(); ui._state.sel = 'h'; } return; }       // by hand: the inventory, with the launcher up
    if (G.feed === 'mag' || G.feed === 'clip') return startMagReload(it, G);
    if (G.feed === 'tube' || G.feed === 'internal') return startLoad(it, G);
    if (G.feed === 'cylinder') return startCylinder(it, G);
    if (G.feed === 'break') return startBreak(it, G);
  }
  /** work the action by hand (a round in the magazine or tube but none in the chamber) */
  function startRack(it, G) {
    const pump = G.feed === 'tube' && G.snd.pump, bolt = G.snd.bolt;
    gun.act = {kind: 'rack', t: 0, dur: pump || bolt ? 0.55 : 0.4, fed: false};
    if (it.needPump) { it.needPump = false; later(0.2, () => { if (held(it)) ejectCase(G, G.casing); }); }
    if (pump) gunSnd(G.snd.pump); else if (bolt) gunSnd(bolt);
    else { const T = reloadTimes(G, Snd.duration(G.snd.reload) || 2); gunSnd(G.snd.reload, {offset: Math.max(0, T.rack - 0.06), dur: 0.5}); }
  }
  function startMagReload(it, G) {
    const I = pl.inv, mags = I.mags(G.mag).filter(m => m.it.rounds > 0), cur = it.mag ? it.mag.rounds : -1, best = mags[0];
    // a round in the magazine but none in the chamber, and nothing fuller to put in: just rack it
    if (!G.open && !it.chamber && it.mag && it.mag.rounds > 0 && (!best || best.it.rounds <= it.mag.rounds)) { startRack(it, G); return; }
    if (!best || best.it.rounds <= Math.max(0, cur) && it.mag) {
      if (it.mag && it.mag.rounds >= window.Inv.def(it.mag).mag.size && (it.chamber || G.open)) Snd.play('uideny');
      else ui.toast(best ? 'No fuller ' + (G.feed === 'clip' ? 'clip' : 'magazine') + ' on you' : G.feed === 'clip' ? 'No loaded clips: fill one from loose rounds' : 'No magazines: load rounds into one in the inventory');
      gun.emptyT = 0.4; return;
    }
    const empty = !G.open && !it.chamber, sdur = Snd.duration(G.snd.reload) || (empty ? 2.4 : 2), T = reloadTimes(G, sdur);
    // the Garand: a part-used clip comes out (with the round in the chamber) before a full one goes in
    const clipOut = G.feed === 'clip' && it.mag;
    const tactical = !empty && !G.open && G.feed !== 'clip';
    const dur = tactical ? Math.min(sdur, T.in + 0.35) : sdur;
    gun.act = {kind: 'reload', t: 0, dur, ev: {out: T.out / dur, swap: (T.out + T.in) / 2 / dur, in: T.in / dur, rack: T.rack / dur},
      from: best.p, out: false, in: false, rack: tactical || G.open ? null : false, empty, clipOut}; if (!empty && cur > 0 && cf(pl, 'quickmag')) gun.act.quick = 2.3;
    gun.act.voice = gunSnd(G.snd.reload, {rate: (perkOf(pl) === 'hands' ? 1.3 : 1) * Math.min(1.8, cv(pl).reload * (gun.act.quick || 1))});
    if (tactical) gun.act.cut = T.in + 0.3;           // no slide to drop: the sound stops after the magazine goes in
    gun.ads = false;
  }
  function updateReload(A, it, G) {
    const t = A.t / A.dur, I = pl.inv, E = A.ev;
    if (A.cut && A.t >= A.cut && A.voice) { Snd.stop(A.voice, 0.08); A.voice = null; }
    if (!A.out && t >= E.out) {                       // the old magazine comes out, into your other hand
      A.out = true;
      if (A.clipOut && it.chamber) {                  // (Garand) the chambered round comes out with the clip
        it.chamber = false; const loose = window.Inv.make(G.ammo, 1); if (I.add(loose)) dropItem(loose);
      }
      A.old = it.mag; it.mag = null;
    }
    if (!A.swap && t >= E.swap) {                     // at the pouch: the old one goes in, the fresh one comes out
      A.swap = true;
      const fresh = I.get(A.from);
      if (window.Inv.magIs(fresh, G.mag)) { I._put(A.from, A.old || null); A.fresh = fresh; A.old = null; }
      I.ver++;
    }
    if (!A.in && t >= E.in) {                         // the new one goes in (or the old one back, if the fresh one went missing)
      A.in = true;
      const m = A.fresh || A.old; A.fresh = A.old = null;
      if (m) it.mag = m;
      if (G.feed === 'clip' && it.mag && !it.chamber) { feedNext(it, G); A.rack = true; }   // the Garand's bolt slams home on its own
    }
    if (A.rack === false && t >= E.rack) {            // empty gun: the slide / bolt goes home and chambers a round
      A.rack = true; gun.slideT = 0.09;
      if (it.mag && it.mag.rounds > 0) { it.mag.rounds--; it.chamber = true; }
    }
    if (t >= 1) {
      for (const m of [A.fresh, A.old]) if (m && I.add(m)) dropItem(m);   // never lose a magazine
      gun.act = null;
    }
  }
  /** shells into a tube, rounds into a bolt rifle, or rounds into a revolver by hand: one at a time, and a click of
   *  the trigger stops it after the one in your fingers */
  function startLoad(it, G, cyl = false) {
    const I = pl.inv, have = I.rounds(G.cal), room = G.cap - (it.rounds || 0);
    if (!cyl && (room <= 0 || !have)) {
      if ((!it.chamber || it.needPump) && it.rounds > 0) { startRack(it, G); return; }
      Snd.play('uideny'); if (room > 0) ui.toast('No ' + roundsWord(G).toLowerCase() + ' on you'); gun.emptyT = 0.4; return;
    }
    const internal = G.feed === 'internal';
    const n = cyl ? Math.min(G.cap, have + it.rounds) : Math.min(room, have);
    const t0 = cyl ? 0.8 : internal ? 0.5 : 0.3, per = cyl ? 0.36 : internal ? 0.42 : 0.5;
    const close = cyl ? 0.6 : internal || !it.chamber || it.needPump ? 0.55 : 0.15;
    gun.act = {kind: 'load', t: 0, dur: t0 + n * per + close, t0, per, close, n, done: 0, stop: false, closing: false, cyl, internal, open: internal};
    if (cyl) gunSnd(G.snd.reload, {dur: 0.78});
    else if (internal) {                                      // bolt open: a round in the chamber comes out
      gunSnd(G.snd.bolt, {dur: 0.32});
      if (it.chamber) { it.chamber = false; it.rounds++; gun.act.n = Math.min(G.cap - it.rounds, have); gun.act.dur = t0 + gun.act.n * per + close; }
    }
    gun.ads = false;
  }
  function updateLoad(A, it, G) {
    const I = pl.inv;
    if (A.cyl && !A.dumped && A.t >= 0.18) {                  // the cylinder swings out and everything in it comes out
      A.dumped = true; dumpCylinder(it, G);
    }
    while (!A.closing && !A.stop && A.done < A.n && A.t >= A.t0 + (A.done + 0.65) * A.per) {
      if (!I.takeRounds(G.cal, 1)) { A.stop = true; break; }
      it.rounds++; A.done++;
      gunSnd(G.snd.shell || 'shotgunshellin', {rate: A.cyl ? 1.55 : A.internal ? 1.25 : 1, vol: A.cyl ? 0.6 : 0.85});
    }
    if (!A.closing && (A.stop || A.done >= A.n) && A.t >= A.t0 + A.done * A.per) {   // all in (or stopped): close it up
      A.closing = true; A.dur = A.t + A.close;
      if (A.cyl) gunSnd(G.snd.reload, {offset: Math.max(0, (Snd.duration(G.snd.reload) || 2.4) - 0.62)});
      else if (A.internal || !it.chamber || it.needPump) { gunSnd(A.internal ? G.snd.bolt : G.snd.pump, {offset: A.internal ? 0.3 : 0}); A.pumpClose = !A.internal; }
    }
    if (A.closing && !A.fed && A.t >= A.dur - A.close * 0.4) {
      A.fed = true; A.open = false;
      if (it.needPump) { it.needPump = false; ejectCase(G, G.casing); }
      if (!A.cyl && !it.chamber) feedNext(it, G);
    }
    if (A.t >= A.dur) { gun.act = null; pl.inv.ver++; }
  }
  /** a revolver opened: the fired cases fall to the floor, live rounds go back in your pockets */
  function dumpCylinder(it, G) {
    const I = pl.inv;
    if (it.rounds > 0) { const loose = window.Inv.make(G.ammo, 1); loose.n = it.rounds; const rest = I.add(loose); if (rest) dropItem(loose); }
    for (let k = 0; k < it.spent; k++) later(k * 0.03, () => { const L = lastGunScreen; if (L) casings.spawn(L[0] + (Math.random() - 0.5) * 3, L[1] + GUN_Z, GUN_Z, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 20, 20 + Math.random() * 30, 'big'); });
    it.rounds = 0; it.spent = 0; I.ver++;
  }
  /** the revolver: with a loaded speedloader the whole cylinder goes in at once; without one, a round at a time */
  function startCylinder(it, G) {
    const I = pl.inv, loader = I.mags(G.speedloader).filter(m => m.it.rounds > 0)[0], have = I.rounds(G.cal);
    if (it.rounds >= G.cap) { Snd.play('uideny'); gun.emptyT = 0.4; return; }
    if (!loader && !have) { ui.toast('No ' + roundsWord(G).toLowerCase() + ' or loaded speedloader on you'); gun.emptyT = 0.4; return; }
    if (!loader) { startLoad(it, G, true); return; }
    const dur = Snd.duration(G.snd.reload) || 2.4, T = reloadTimes(G, dur);
    gun.act = {kind: 'cyl', t: 0, dur, tDump: 0.18, tIn: Math.max(0.7, T.in), from: loader.p, dumped: false, in: false};
    gun.act.voice = gunSnd(G.snd.reload, {rate: (perkOf(pl) === 'hands' ? 1.3 : 1) * Math.min(1.6, cv(pl).reload)}); gun.ads = false;
  }
  function updateCylinder(A, it, G) {
    if (!A.dumped && A.t >= A.tDump) { A.dumped = true; dumpCylinder(it, G); }
    if (!A.in && A.t >= A.tIn) {
      A.in = true;
      const L = pl.inv.get(A.from);
      if (L && L.key === G.speedloader) { const k = Math.min(G.cap, L.rounds); it.rounds = k; L.rounds -= k; pl.inv.ver++; }
    }
    if (A.t >= A.dur) { gun.act = null; }
  }
  /** the double barrel: break it open (fired shells fly out), a shell into each empty barrel, snap it shut */
  function startBreak(it, G) {
    const have = pl.inv.rounds(G.cal);
    if (it.rounds >= G.cap) { Snd.play('uideny'); gun.emptyT = 0.4; return; }
    if (!have) { ui.toast('No ' + roundsWord(G).toLowerCase() + ' on you'); gun.emptyT = 0.4; return; }
    const dur = Snd.duration(G.snd.reload) || 2.6, M = (Snd.marks(G.snd.reload) || []).filter(m => m[0] > dur * 0.35 && m[0] < dur * 0.85).map(m => m[0]);
    gun.act = {kind: 'brk', t: 0, dur, tOpen: 0.12, tIns: M.length >= 2 ? [M[0], M[M.length - 1]] : [dur * 0.5, dur * 0.7], opened: false, ins: 0};
    gun.act.voice = gunSnd(G.snd.reload, {rate: 1 / (G.loadMul || 1)}); gun.ads = false;
  }
  function updateBreak(A, it, G) {
    if (!A.opened && A.t >= A.tOpen) {
      A.opened = true;
      later(0.25, () => { if (held(it)) { ejectCase(G, 'shell', it.spent); it.spent = 0; } });
    }
    while (A.ins < 2 && A.t >= A.tIns[A.ins]) {
      A.ins++;
      if (it.rounds < G.cap && pl.inv.takeRounds(G.cal, 1)) it.rounds++;
    }
    if (A.t >= A.dur) { gun.act = null; pl.inv.ver++; }
  }
  /** hold R or F: look at what's left (the magazine out, the tube or cylinder checked) */
  function startCheck() {
    const it = pl.inv.hand, G = gunOf(it); if (!G || gun.act || pl.down || gun.cycleT > 0) return;
    gun.act = {kind: 'check', t: 0, dur: 1e9}; gun.ads = false; handSnd(G.snd.out, 0.7);
  }
  function endCheck() {
    if (gun.act && gun.act.kind === 'check') { const G = gunOf(pl.inv.hand); gun.act = null; if (G) handSnd(G.snd.out, 0.55, 0.9); }
    if (ui) ui.magCheck(null); gun.magUI = false;
  }
  function cancelGunAct() {
    const A = gun.act; if (!A) return;
    if (A.voice) { Snd.stop(A.voice, 0.06); A.voice = null; }
    if (A.kind === 'reload') {
      const it = pl.inv.hand, ok = it && gunOf(it);
      for (const m of [A.fresh, A.old]) if (m) { if (ok && !it.mag) it.mag = m; else if (pl.inv.add(m)) dropItem(m); }
      A.fresh = A.old = null;
    }
    gun.act = null; if (ui) ui.magCheck(null); gun.magUI = false;
  }
  /** what the magazine check shows: rounds left (or -1: no magazine), the size, a round chambered, spare magazines */
  function checkInfo(it, G) {
    if (G.feed === 'mag' || G.feed === 'clip') return {rounds: it.mag ? it.mag.rounds : -1, size: G.magSize, chamber: !!it.chamber, spares: pl.inv.mags(G.mag).map(m => m.it.rounds / window.Inv.def(m.it).mag.size * G.magSize)};
    if (G.feed === 'shells') return {rounds: it.tubes.filter(Boolean).length, size: G.cap, chamber: !!it.tubes[it.at], spares: [], none: 'EMPTY'};
    if (G.feed === 'cylinder') return {rounds: it.rounds, size: G.cap, chamber: false, spares: pl.inv.mags(G.speedloader).map(m => m.it.rounds)};
    return {rounds: it.rounds, size: G.cap, chamber: G.feed === 'break' ? false : !!it.chamber, spares: []};
  }
  const RELOADING = {reload: 1, load: 1, cyl: 1, brk: 1, rack: 1};
  /** is the action open right now (draw the gun's 'back' look): the slide back on a shot or locked on an empty
   *  magazine, the pump or bolt being worked, the bolt held open while loading */
  /** a pump stroke: how far back the fore-end is (0 forward .. 1 all the way back) at time t of a stroke lasting T:
   *  snapped back, a beat there while the shell flies out, pushed home; sampled on the retro animation clock */
  function strokeAt(t, T) {
    const f = Math.floor(t / ANIM_STEP) * ANIM_STEP / T;
    return f < 0.04 ? 0 : f < 0.28 ? (f - 0.04) / 0.24 : f < 0.42 ? 1 : f < 0.74 ? 1 - (f - 0.42) / 0.32 : 0;
  }
  /** is a pump being worked right now (after a shot, on R, or to close a reload)? how far back (0..1), or -1 if not */
  function pumpPhase(it, G) {
    if (!G || G.feed !== 'tube') return -1;
    if (gun.cycleT > 0 && !gun.cycleLead) return strokeAt(gun.cycleMax - gun.cycleT, gun.cycleMax);
    const A = gun.act;
    if (A && A.kind === 'rack') return strokeAt(A.t, A.dur);
    if (A && A.kind === 'load' && A.closing && A.pumpClose) return strokeAt(A.t - (A.dur - A.close), A.close);
    return -1;
  }
  /** which look of the gun to draw: 0 normal, 1 action open, 2 halfway (a pump's fore-end on its way) */
  function actionState(it, G) {
    const ph = pumpPhase(it, G);
    if (ph >= 0) return ph >= 0.75 ? 1 : ph >= 0.2 ? 2 : 0;
    return actionOpen(it, G) ? 1 : 0;
  }
  function actionOpen(it, G) {
    const A = gun.act, m = modeOf(it, G);
    if (G.feed === 'cylinder' || G.feed === 'break' || G.feed === 'shells') return false;
    if (gun.cycleT > 0) return gun.cycleMax - gun.cycleT > (gun.cycleLead || 0) && gun.cycleT > 0.06;
    if (A && A.kind === 'load' && A.open) return true;
    if (A && A.kind === 'rack') return A.t > A.dur * 0.15 && A.t < A.dur * 0.6;
    if (manualMode(m) || G.feed === 'tube') return gun.slideT > 0;
    if (gun.vis.slide) return true;
    if (G.open) return false;
    return !it.chamber && !(A && A.kind === 'reload' && A.in && A.rack !== false);
  }
  function updateGun(dt) {
    const it = pl.inv.hand, G = gunOf(it);
    gun.hit = Math.max(0, gun.hit - dt * 3.2); gun.emptyT = Math.max(0, gun.emptyT - dt);
    gun.sup = Math.max(0, gun.sup - dt * 0.9); if (pl.fearT > 0) { pl.fearT -= dt; gun.sup = Math.max(gun.sup, 0.6 * Math.min(1, pl.fearT / 3)); } gun.flinch = Math.max(0, gun.flinch - dt);
    // sprained wrists, a ringing head, being badly hurt: the aim wanders (slowly, with a tremor in it)
    gun.swayT += dt;
    { const T = gun.swayT, k = (body.shake + (pl.fearT > 0 ? 0.07 * Math.min(1, pl.fearT / 3) : 0)) * (1 - 0.35 * gun.adsK) * (pl.rush > 0 ? 0.7 : 1) * (G ? steady(G) : 1);
      gun.sway = k ? k * (Math.sin(T * 1.7) + 0.55 * Math.sin(T * 3.1 + 1.3) + 0.3 * Math.sin(T * 7.3 + 0.4) + 0.14 * Math.sin(T * 23)) / 1.35 : 0; }
    gun.camKick[0] *= Math.exp(-dt * 14); gun.camKick[1] *= Math.exp(-dt * 14);
    if (!G) { if (gun.act) cancelGunAct(); gun.raise = 0; gun.ads = false; gun.adsK = 0; gun.lastId = -1; gun.recH = 0; gun.cycleT = 0; gun.burst = 0; return; }
    if (it.id !== gun.lastId) {                     // a gun comes into your hands
      gun.lastId = it.id; gun.raise = 0; gun.bloom = 0; gun.burst = 0; gun.cycleT = 0; gun.cd = 0; if (gun.act) cancelGunAct();
      gunSnd(G.snd.equip, {vol: 0.85});
    }
    aimRay();
    gun.cd = Math.max(0, gun.cd - dt); gun.noSprint = Math.max(0, gun.noSprint - dt);
    gun.flashT = Math.max(0, gun.flashT - dt); gun.slideT = Math.max(0, gun.slideT - dt);
    if (gun.cycleT > 0) {                           // working the pump / bolt: the next round goes in at the end
      gun.cycleT -= dt;
      if (gun.cycleT <= 0) { gun.cycleT = 0; if (!it.chamber) feedNext(it, G); }
    }
    gun.kick *= Math.exp(-dt * 26); gun.punch *= Math.exp(-dt * 12);
    gun.recH *= Math.exp(-dt * G.recoil.back);
    gun.visT += dt;
    if (gun.visT >= ANIM_STEP) { gun.visT %= ANIM_STEP; gun.visN = Math.min(99, gun.visN + 1); applyGunVis(); }
    gun.heat = Math.max(0, gun.heat - dt * 0.5);
    // how much you're moving, for aim: builds as you walk, takes a moment to settle once you stop
    const mvNow = Math.min(1.3, Math.hypot(pl.vx, pl.vy) / M.walk);
    gun.moveK += (mvNow - gun.moveK) * (1 - Math.exp(-dt * (mvNow > gun.moveK ? 7 : 3.5)));
    if (gun.heat > 0.35 && lastGunScreen && !gun.act) {           // a hot barrel smokes for a while after shooting
      gun.wispT -= dt;
      if (gun.wispT <= 0) {
        gun.wispT = 0.07 + 0.12 / Math.min(1.5, gun.heat);
        const [wx, wy] = gunPoint(G, G.muzzle, lastGunScreen[2], lastGunScreen[0], lastGunScreen[1]);
        fx.emit('barrelwisp', wx, wy + GUN_Z, {z: GUN_Z});
      }
    }
    gun.bloom = Math.max(0, gun.bloom - dt * G.spread.recover * Math.max(0.03, gun.bloom));
    const sprinting = pl.state === 'move' && Math.hypot(pl.vx, pl.vy) > (M.walk + M.run) / 2;
    const up = !sprinting && !pl.use && !pl.down && pl.throwT < 0;
    gun.raise = Math.max(0, Math.min(1, gun.raise + (up ? cf(pl, 'ready') ? 14 : 5 : -6) * dt));
    const adsWant = gun.ads && up && !gun.act;
    gun.adsK = Math.max(0, Math.min(1, gun.adsK + (adsWant ? G.ads.speed : -G.ads.speed * 1.4) * dt));
    // R: tap to reload, hold to check the magazine
    if (gun.rDown) { gun.rT += dt; if (gun.rT >= G.checkHold && !gun.act) startCheck(); }
    if (gun.fDown && !gun.act) startCheck();
    if (gun.act) {
      const A = gun.act;
      const act0 = A.kind; A.t += (G.loadMul && (A.kind === 'load' || A.kind === 'brk') ? dt / G.loadMul : dt) * (A.kind !== 'check' && perkOf(pl) === 'hands' ? 1.3 : 1) * (A.kind !== 'check' ? cv(pl).reload * (A.quick || 1) : 1);
      if (A.kind === 'reload') updateReload(A, it, G);
      else if (A.kind === 'load') updateLoad(A, it, G);
      else if (A.kind === 'cyl') updateCylinder(A, it, G);
      else if (A.kind === 'brk') updateBreak(A, it, G);
      else if (A.kind === 'rack') { if (!A.fed && A.t >= A.dur * 0.6) { A.fed = true; gun.slideT = 0.09; if (A.clear) clearJam(it, G); else feedNext(it, G); } if (A.t >= A.dur) gun.act = null; }
      else if (A.t > 0.22 && !gun.magUI) { gun.magUI = true; ui.magCheck(checkInfo(it, G)); }
      if (!gun.act && pl === ME && act0 !== 'check' && act0 !== 'rack') CH.did('reload');
    }
    // bursts finish themselves; automatic fire keeps going while the trigger is held
    const fm = modeOf(it, G);
    if (gun.burst > 0 && gun.cd <= 0) { if (fireGun()) gun.burst--; else gun.burst = 0; }
    else if (fm === 'auto' && gun.trig) fireGun();
    // is the aim on someone? (the crosshair warms up)
    gun.enemy = false;
    if (horde.count) {
      const n = horde.query(gun.aim[0] - 8, gun.aim[1] - 8, gun.aim[0] + 8, gun.aim[1] + 8, zbuf);
      for (let k = 0; k < n; k++) if (horde.alive[zbuf[k]] && horde.team[zbuf[k]] !== pl.team && seeK(horde.x[zbuf[k]], horde.y[zbuf[k]]) && Math.hypot(horde.x[zbuf[k]] - gun.aim[0], horde.y[zbuf[k]] - gun.aim[1]) < 9) { gun.enemy = true; break; }
    }
    if (pl === ME) for (const w of folk) if (rival(w) && !(w.down && w.down.dead) && seeK(w.x, w.y) && Math.hypot(w.x - gun.aim[0], w.y - gun.aim[1]) < 9) gun.enemy = true;
  }
  /** a shot goes into the Kan Tiki: his mask turns some of them, the rest is only flesh, and there's a lot of it */
  function bulletHitsKan(b, i, x, y, dx, dy, dmg) {
    const G = bullets.gun[b], own = bullets.owner[b] === 0, a = Math.atan2(dy, dx), head = Math.random() < 0.2 + (own ? gun.adsK * 0.12 : 0), front = kans.look(i).view !== 'u', scrap = kans.of(i).scrap;
    if (scrap) {          // steel: with his arms up nothing gets through from in front, and even so a good part of him is plated
      const may = NET.mayZ(i), stop = may ? kans.shot(i, a + Math.PI, true) : kans.blocks(i, a + Math.PI), plate = stop || Math.random() < 0.35;
      if (plate) { const X = x - dx * 3, Y = y - dy * 3, z = 22 + Math.random() * 26, out = a + Math.PI + (Math.random() - 0.5) * 1.5; fx.emit('bsparks', X, Y, {z, dir: out, count: stop ? [7, 11] : [4, 7]}); if (stop) { fx.emit('bsparks2', X, Y, {z, dir: out, count: [2, 4]}); fx.emit('impactpop', X, Y, {z}); } Snd.play('bullethitmetal', {x, y, vol: stop ? 1.25 : 0.9, rate: 0.72 + Math.random() * 0.3, merge: 0.04}); if (stop && dmg > 45) { Snd.play('clankbig', {x, y, vol: 0.9, rate: 0.8, merge: 0.05}); cam.trauma = Math.min(0.9, cam.trauma + 0.12 * near01(x, y, 200)); } }
      if (stop) { if (may) hpOff(i, dmg * 0.04); if (own) { gun.hit = Math.max(gun.hit, 0.45); gun.hitHead = gun.hitKill = false; } return 'stop'; } if (plate) { if (may) hpOff(i, dmg * 0.55); if (own) { gun.hit = Math.max(gun.hit, 0.7); gun.hitHead = gun.hitKill = false; } return; }
    }
    if (!NET.mayZ(i)) return;
    if (head && front && Math.random() < 0.4) { fx.emit('chips', x, y, {z: 38, dir: a + 3.14, colors: ['#8c4a26', '#5a2c1c', '#e4d9b8'], count: [5, 9]}); Snd.play('woodcrack', {x, y, vol: 0.9, rate: 0.9, merge: 0.03}); hpOff(i, dmg * 0.7); }
    else { hpOff(i, dmg * (head ? Math.min(2.2, G.head) : 1)); gore.spray(horde.x[i], horde.y[i], head ? 40 : 14 + Math.random() * 18, a, 0.8 + Math.min(1.2, dmg / 40), 0.6); fx.emit('fleshbits', horde.x[i], horde.y[i], {z: 24, dir: a}); if (dmg > 50) gore.mist(horde.x[i], horde.y[i], 24, 0.3); Snd.play('bullethitbody', {x, y, vol: 1.1, rate: 0.8, merge: 0.02}); }
    if (own) { gun.hit = 1; gun.hitHead = head; gun.hitKill = false; struck(i); }
  }
  /** what the shot did to a zombie: where it hit, how much, knockback, wounds, death */
  function bulletHitsZombie(b, i, x, y, dx, dy, dmg) {
    if (!horde.alive[i]) return; if (horde.kind[i] === 1) return bulletHitsKan(b, i, x, y, dx, dy, dmg); if (!NET.mayZ(i)) { const a = Math.atan2(dy, dx); gore.spray(horde.x[i], horde.y[i], 16, a, 0.8, 0.55); fx.emit('fleshbits', horde.x[i], horde.y[i], {z: 16, dir: a}); if (dmg > 50) gore.mist(horde.x[i], horde.y[i], 16, 0.3); Snd.play('bullethitbody', {x, y, merge: 0.02}); if (dmg > 60) Snd.play('gore', {x, y, vol: 0.6, merge: 0.1}); return; }          // (somebody else's: what it does is for him to say)
    const G = bullets.gun[b], own = bullets.owner[b] === 0, knock = bullets.knock[b]; if (own) dmg *= CH.pointBlank(Math.hypot(x - bullets.sx[b], y - bullets.sy[b]));
    const r = Math.random(), headP = 0.13 + (own ? gun.adsK * 0.1 : 0);
    let part = r < headP ? 'head' : r < headP + 0.52 ? 'torso' : r < headP + 0.74 ? (Math.random() < 0.5 ? 'armL' : 'armR') : (Math.random() < 0.5 ? 'legL' : 'legR');
    if (horde.miss[i] & (1 << PBIT[part])) part = 'torso';
    horde.sure = part === 'head'; const mult = (part === 'head' ? G.head * MOD.v.head : part === 'torso' ? 1 : G.limb) * (MOD.key && gun && held && pl.inv.hand && pl.inv.hand.made && MOD.on('home') ? 1.35 : 1), ar = horde.arm[i] ? tikiSoak(i, part) : 0;
    if (ar > 0) {
      const K = tikiArmour(i), p = partSlot(part), m = tikiStuff(K, p); tikiWear(i, p, dmg);
      if (Math.random() < armourStops(ar, dmg)) {                                  // it holds: a jolt, and that's all
        const z = part === 'head' ? 27 : part === 'torso' ? 17 : 8; Snd.play(m === 'soft' ? 'bullethitbody' : 'bullethitmetal', {x, y, vol: 0.9, rate: 0.85 + Math.random() * 0.25, merge: 0.02});
        fx.emit('impactpop', x, y, {z}); fx.emit(m === 'soft' ? 'fibres' : 'bsparks', x, y, {z, dir: Math.atan2(-dy, -dx)}); hpOff(i, Math.min(horde.hp[i] - 1, dmg * 0.12)); horde.hit(i, dx * knock * 0.7, dy * knock * 0.7);
        if (own) { gun.hit = Math.max(gun.hit, 0.6); gun.hitKill = gun.hitHead = false; struck(i); } return;
      }
    }
    const dealt = dmg * mult * (1 - ar * 0.012); if (own) { CH.by({head: part === 'head'}); if (cf(ME, 'hotshot') && Math.random() < 1 / 12) flaming.set(horde.uid[i], {t: 3, burn: 7}); }
    hpOff(i, dealt);
    if (own) closeSplatter(i, dealt);
    stunSplash(i, G, dmg);                             // (before a kill moves the zombie list around)
    const z = part === 'head' ? 27 : part === 'torso' ? 17 : part.startsWith('arm') ? 16 : 7, a = Math.atan2(dy, dx);
    woundZombie(i, x - dx * 30, y - dy * 30, Math.min(1.6, dealt / 30), part);
    gore.spray(horde.x[i], horde.y[i], z, a, 0.7 + Math.min(1.2, dealt / 40), 0.55);     // out the back
    if (part === 'head' || dealt > 50) gore.mist(horde.x[i], horde.y[i], z, 0.3);
    fx.emit('fleshbits', horde.x[i], horde.y[i], {z, dir: a});
    Snd.play('bullethitbody', {x, y, merge: 0.02});
    if (dealt > 60 || horde.hp[i] <= 0) Snd.play('gore', {x, y, vol: horde.hp[i] <= 0 ? 1 : 0.6, merge: 0.1});
    if (horde.hp[i] <= 0) {
      if (part === 'head' && Math.random() < G.headPop * (horde.kind[i] ? 0.6 : 1)) severZombie(i, 'head', x - dx * 30, y - dy * 30);
      else {
        deadBuf.length = 0; horde.killOne(i, deadBuf, opts.ragdolls);
        for (const d of deadBuf) { if (opts.ragdolls) rag.spawn(d.x, d.y, dx * knock * 0.6, dy * knock * 0.6, d.face, d.variant, d.x - dx * 12, d.y - dy * 12, 0.55 + knock / 140, d.miss); gore.pool(d.x + dx * Math.min(10, knock / 12), d.y + dy * Math.min(10, knock / 12), 0.9, 0.35); }
      }
      if (own) { gun.hit = 1; gun.hitKill = true; gun.hitHead = part === 'head'; pl.life.kills++; struck(-1); if (part === 'head') ME.run.heads++; }
    } else {
      horde.hit(i, dx * knock, dy * knock);
      stunRoll(i, G, dmg, part);
      if (own) { gun.hit = 1; gun.hitKill = false; gun.hitHead = part === 'head'; struck(i); }
    }
  }
  /** a hit it survives may stun it: shotguns (each pellet rolls) and sniper rifles mostly, other guns rarely.
   *  Weaker at range (the pellets slow down), more likely to the head, a bit more to the legs. */
  function stunRoll(i, G, dmg, part, share = 1, durMul = 1) {
    const S0 = G && G.stun; if (!S0 || !(S0.chance > 0) || !(share > 0)) return false;
    const fall = Math.max(0.35, Math.min(1, dmg / G.damage)), pm = part === 'head' ? 1.5 : part.startsWith('leg') ? 1.25 : 1;
    if (Math.random() >= S0.chance * fall * pm * share) return false;
    const t = S0.dur * durMul * (0.85 + Math.random() * 0.3) * (part === 'head' ? 1.2 : 1) * (0.6 + 0.4 * fall);
    if (!horde.stun(i, t)) return false;
    Snd.play('bullethitbody', {x: horde.x[i], y: horde.y[i], rate: 0.55, vol: 0.7, merge: 0.05});   // a dull thump as it reels
    return true;
  }
  /** a shotgun pellet that only whizzes past a zombie can still stun it (less often the further it passes) */
  function bulletPassesZombie(b, i, d, dmg) {
    const G = bullets.gun[b]; if (horde.kind[i] === 1 && horde.alive[i] && kans.of(i).scrap && NET.mayZ(i)) kans.shot(i, Math.atan2(-bullets.dy[b], -bullets.dx[b]));
    if (!horde.alive[i] || !G || !G.stun || !G.stun.near) return;
    stunRoll(i, G, dmg, 'torso', G.stun.near * (1 - d / bullets.passR), 0.7);
  }
  /** a shotgun pellet hitting one zombie can stun the ones standing next to it (the blast, the gore, the shove);
   *  the ones it stuns stagger away from it */
  function stunSplash(i, G, dmg) {
    const S0 = G.stun; if (!S0 || !S0.splash) return;
    const R = 30, x = horde.x[i], y = horde.y[i], n = horde.query(x - R, y - R, x + R, y + R, splashBuf);
    for (let k = 0; k < n; k++) {
      const j = splashBuf[k]; if (j === i || !horde.alive[j]) continue;
      const ex = horde.x[j] - x, ey = horde.y[j] - y, d = Math.hypot(ex, ey);
      if (d >= R || d < 0.01) continue;
      if (stunRoll(j, G, dmg, 'torso', S0.splash * (1 - d / R), 0.75)) { horde.vx[j] += ex / d * 30; horde.vy[j] += ey / d * 30; NET.push(j, horde.vx[j], horde.vy[j]); }
    }
  }
  const splashBuf = new Int32Array(64);
  /** blood flying at you from (x, y): a zombie shot up close (and, later, a hit in melee). It lands on the side of you
   *  that faces it, more the harder (power 0-2); a few drops fly your way too. It wears off after a while. */
  function splatterPlayer(x, y, power, z = 15) {
    if (plStain < 0 || !(power > 0)) return;
    power = Math.min(2, power);
    bloodOn(plStain, SIL.surv, pl.x, pl.y, x, y, power);
    gore.spray(x, y, z, Math.atan2(pl.y - y, pl.x - x), 0.2 + Math.min(1, power) * 0.35, 0.7);
  }
  const SPLAT_R = 56;                                 // closer than this (3.5 m), a shot zombie can splash you
  let splatBudget = 3;                               // splashes a frame (a point-blank shotgun blast is nine hits)
  function closeSplatter(i, dealt) {
    const d = Math.hypot(horde.x[i] - pl.x, horde.y[i] - pl.y); if (d >= SPLAT_R || splatBudget <= 0 || pl.down) return;
    const k = 1 - d / SPLAT_R;
    if (Math.random() >= 0.25 + 0.75 * k) return;
    splatBudget--;
    splatterPlayer(horde.x[i], horde.y[i], k * (0.5 + Math.min(1.2, dealt / 40)));
  }
  // ---------------------------------------------------------------- shoving (Q) and close fights, through hitboxes (hitbox.js)
  // Q: a short wind-up, then you throw yourself forward and slow down again; a wedge-shaped hitbox rides in front of
  // you while you do, and every zombie it catches is thrown back (horde.shove): its own speed is gone, it slides, digs
  // its heels in and brakes. Into a wall it's slammed: a hurt and a long stun.
  const SHOVE = {cd: 1.25, wind: 0.055, time: 0.44, dash: 225, slow: 5.4, reach: 27, half: 0.95, live: 0.2, push: 205, dmg: 4};
  // ---- zombies knocked off their feet: a ragdoll has them for a second or two (rag, tagged with their uid), they can be
  //      hit all the while, then they scramble up. Killed on the ground, the body just stays as it lies
  const downed = new Map();
  { const spawn0 = rag.spawn.bind(rag);
    rag.spawn = (x, y, vx, vy, face, variant, hx, hy, power, miss) => {
      for (let r = 0; r < rag.count; r++) if (rag.tag[r] && Math.abs(rag.x[r * 8 + 3] - x) < 1.5 && Math.abs(rag.y[r * 8 + 3] - y) < 1.5 && hb._index(rag.tag[r]) < 0) {
        downed.delete(rag.tag[r]); rag.tag[r] = 0; rag.miss[r] = miss || 0; rag.frozenT[r] = 0; jerk(r, x - hx, y - hy, 70 * (power || 1)); return r;
      }
      return spawn0(x, y, vx, vy, face, variant, hx, hy, power, miss);
    }; }
  /** a zombie just struck shudders for a few frames: only how it is drawn (no slowed or stopped time: the game will be multiplayer) */
  const jolt = i => horde.jolt[i] > 0 ? (Math.floor(horde.jolt[i] * 50) % 2 ? 1 : -1) * Math.min(3, 1 + horde.jolt[i] * 12) : 0;
  function jerk(r, dx, dy, f) {
    const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    for (let k = 0; k < 8; k++) { const j = r * 8 + k, w = (0.5 + Math.random() * 0.8) * f / 90; rag.px[j] -= dx * w; rag.py[j] -= dy * w; rag.pz[j] -= w * 0.7; }
    rag.state[r] = 1; rag.rest[r] = 0; rag.age[r] = Math.min(rag.age[r], 3);
  }
  /** knock zombie i down, thrown along (dx, dy). bowl = how many others it can take with it. False if it can't fall now */
  function fellZombie(i, dx, dy, power = 1, bowl = 0) {
    if (i < 0 || !NET.replay && !NET.mayZ(i) || horde.kind[i] === 1 || horde.aloft[i] > 0) return false; if (!horde.alive[i] || horde.down[i] || horde.downCd[i] > 0 && !NET.replay || !opts.ragdolls || downed.size >= (NET.replay ? 400 : 60)) return false;
    if (horde.arm[i]) { if (!NET.replay && tikiSoak(i, 'torso') && Math.random() < 0.5) return false; tikiStrip(i); }        // plates keep it on its feet, half the time
    const x = horde.x[i], y = horde.y[i], uid = horde.uid[i];
    horde._dropAttack(i); horde.shv[i] = 0; horde.slamT[i] = 0; horde.down[i] = 1;
    if (NET.role && !NET.replay) NET.fell(i, dx, dy, power, bowl); NET.felling = true;
    const r = rag.spawn(x, y, dx * 60 * power, dy * 60 * power, horde.face[i], vOf(i), x - dx * 12, y - dy * 12, 0.75 + power * 0.7, horde.miss[i]);
    NET.felling = false; rag.tag[r] = uid; downed.set(uid, {t: 0, dur: 1.2 + 0.4 * power + Math.random() * 0.6, bowl, hit: new Set([uid]), thud: false});
    return true;
  }
  horde.onDownHit = (i, vx, vy) => { const uid = horde.uid[i]; for (let r = 0; r < rag.count; r++) if (rag.tag[r] === uid) { jerk(r, vx, vy, Math.min(150, 45 + Math.hypot(vx, vy) * 0.45)); break; } };
  let lostT = 0; const tagged = new Set();
  /** nobody lies there without a body: whoever's body was cleared away is on its feet again (somebody else's server puts it down again by itself) */
  function lostBodies(dt) { if ((lostT -= dt) > 0 || !horde.count) return; lostT = 0.5; tagged.clear(); for (let r = 0; r < rag.count; r++) if (rag.tag[r]) tagged.add(rag.tag[r]); for (let i = 0; i < horde.count; i++) if (horde.down[i] && !tagged.has(horde.uid[i])) { downed.delete(horde.uid[i]); horde.down[i] = 0; horde.anim[i] = window.Horde.ANIM.IDLE; horde.animT[i] = 0; } for (const u of downed.keys()) if (!tagged.has(u)) downed.delete(u); }
  function updateDowned(dt) {
    lostBodies(dt);
    for (let r = rag.count - 1; r >= 0; r--) {
      const uid = rag.tag[r]; if (!uid) continue;
      const i = hb._index(uid), D = downed.get(uid); if (i < 0 || !D) { rag.tag[r] = 0; downed.delete(uid); continue; }       // dead (or cleared): the body stays
      const p = r * 8 + 3, x = rag.x[p], y = rag.y[p], v = Math.hypot(x - rag.px[p], y - rag.py[p]) * 90;
      horde.x[i] = x; horde.y[i] = y; horde.vx[i] = horde.vy[i] = 0; rag.miss[r] = horde.miss[i]; D.t += dt;
      if (!D.thud && D.t > 0.15 && rag.z[p] < 5) { D.thud = true; Snd.play('bodyfall', {x, y, vol: 0.8, merge: 0.05}); fx.emit('stop', x, y, {count: [4, 7], colors: groundDust(x, y) || undefined}); }
      if (D.bowl > 0 && v > 70 && horde.own[i]) NET.zed(() => {                                                 // it takes the ones behind it along
        const n = horde.query(x - 14, y - 12, x + 14, y + 12, stepBuf);
        for (let k = 0; k < n && D.bowl > 0; k++) { const j = stepBuf[k]; if (!horde.alive[j] || horde.down[j] || D.hit.has(horde.uid[j])) continue; D.hit.add(horde.uid[j]); D.bowl--;
          const ux = (x - rag.px[p]) * 90 / v, uy = (y - rag.py[p]) * 90 / v; Snd.play('shovehit', {x, y, vol: 1, merge: 0.04}); Snd.play('meleepunch', {x, y, vol: 0.7, merge: 0.04}); shake(0.15);
          if (!fellZombie(j, ux, uy, 1.1, 0)) horde.shove(j, ux * 150, uy * 150); hurtZombie(hb._index(horde.uid[j]), 10, ux, uy); break; }
      });
      if (horde.own[i] && (D.t > D.dur && (rag.state[r] === 2 || v < 12) || D.t > 4.5)) {           // up again
        rag.remove(r); downed.delete(uid); horde.down[i] = 0; horde.downCd[i] = 1.8; horde._walls(i);
        horde.atkCd[i] = Math.max(horde.atkCd[i], 0.6); horde.anim[i] = window.Horde.ANIM.SHOVED; horde.animT[i] = 0; horde.shv[i] = 3; horde.shvT[i] = 0;      // (finds its feet the way it does after a shove)
        fx.emit('stop', horde.x[i], horde.y[i], {count: [3, 5], colors: groundDust(horde.x[i], horde.y[i]) || undefined}); Snd.play('scuff', {x: horde.x[i], y: horde.y[i], vol: 0.6});
      }
    }
  }
  const slashes = [];                                // the streaks a swipe or a shove leaves in the air: {kind, x, y, a, t, life}
  slashes.push = (...L) => { for (const q of L) if (q.own) q.who = pl; return Array.prototype.push.apply(slashes, L); };      // (marks that go along with whoever made them)
  function startShove() {
    if (pl.down || pl.shove || pl.shoveCd > 0 || (ui && ui.open)) { if (pl.shoveCd > 0.15 && !pl.shove && !pl.down) pokeHud(); return false; }
    if (!melee.can(melee.ST.shove)) return false;
    melee.spend(melee.ST.shove); melee.cancel();
    if (pl.use) cancelUse();
    if (gun.act && gun.act.kind !== 'load') { if (gun.act.kind === 'check') endCheck(); else cancelGunAct(); }
    gun.trig = false; gun.burst = 0; pl.throwT = -1;
    pl.shove = {t: 0, a: Math.atan2(pl.ay, pl.ax), go: false, hits: 0}; if (NET.role) NET.did('sv');
    pl.shoveCd = SHOVE.cd * (perkOf(pl) === 'quick' ? 0.65 : 1) / cv(pl).shove; if (cf(pl, 'knife')) pl.shove.knife = true; CH.reveal(pl); pokeHud();
    return true;
  }
  function stepShove(dt) {
    const Q = pl.shove; Q.t += dt; pl.state = 'move'; pl.idleT = 0;
    const cx = Math.cos(Q.a), cy = Math.sin(Q.a);
    if (Q.kick) { stepKick(Q, dt); return; }
    if (Q.t < SHOVE.wind) { const k = Math.exp(-dt * 9); pl.vx *= k; pl.vy *= k; return; }
    if (!Q.go) {
      Q.go = true;
      const run = Math.max(0, pl.vx * cx + pl.vy * cy), v = Math.min(275, SHOVE.dash * (0.7 + 0.3 * body.speed) + run * 0.4);
      Q.power = body.shove * cv(pl).push * (perkOf(pl) === 'push' ? 1.4 : 1) * (1 + Math.min(0.3, run / 420));                 // a run-up shoves harder, a bad wrist less
      pl.vx = cx * v; pl.vy = cy * v;
      Snd.play('shove', {vol: 1});
      { const q = doors.ray(pl.x, pl.y, cx, cy, 30, true); if (q && q.w) breakGlass(q.w, pl.x + cx * q.t, pl.y + cy * q.t, cx, cy, 0.7); else if (q) doors.strike(q.d, {by: 'shove', dmg: (q.d.locked ? 8 : 30) * Q.power, dx: cx, dy: cy, x: pl.x + cx * q.t, y: pl.y + cy * q.t, s: q.s, power: 0.8}); }
      const col = groundDust(pl.x, pl.y) || undefined;
      fx.emit('pushoff', pl.x - cx * 5, pl.y - cy * 3, {dir: Math.atan2(-cy, -cx), colors: col, count: [6, 9]});
      // one push, shared: count who is in the way (with the dash ahead) and split it between them
      Q.n = 0;
      { const R = SHOVE.reach + 24, n = horde.query(pl.x - R, pl.y - R, pl.x + R, pl.y + R, stepBuf);
        for (let j = 0; j < n; j++) { const i = stepBuf[j], ex = horde.x[i] - pl.x, ey = horde.y[i] - pl.y, d = Math.hypot(ex, ey); if (horde.alive[i] && d < R && (ex * cx + ey * cy) / (d || 1) > 0.5) Q.n++; } }
      if (Q.knife) { Snd.play('knifeswing', {vol: 1, rate: 1.1}); slashes.push({kind: 'knife', own: true, a: Q.a, t: 0, life: 0.3, x: pl.x, y: pl.y}); } slashes.push({kind: 'shove', own: true, a: Q.a, t: 0, life: 0.2, x: pl.x, y: pl.y});
      hb.spawn({tag: 'shove', owner: {char: pl}, shape: 'arc', r: SHOVE.reach, half: SHOVE.half, dir: Q.a, life: SHOVE.live, onHit: shoveHits});
    }
    const k = Math.exp(-dt * SHOVE.slow); pl.vx *= k; pl.vy *= k;            // the dash dies down as you go
    if (Math.random() < dt * 40) fx.emit('skid', pl.x, pl.y, {count: [1, 2], dir: Q.a, colors: groundDust(pl.x, pl.y) || undefined});
    if (Q.t >= SHOVE.time) { pl.shove = null; pl.state = Math.hypot(pl.vx, pl.vy) > 3 ? 'move' : 'idle'; }
  }
  const slamBy = new Map();          // (who was shoved by somebody who makes walls hurt: when)
  /** a body in the shove's hitbox */
  function shoveHits(h) {
    const Q = pl.shove, a = h.box.a, power = Q ? Q.power : 1, HG = gunOf(pl.inv.hand), blade = HG && HG.bayonet;
    if (blade && Q && !Q.hits) Snd.play('meleestab', {x: h.x, y: h.y, vol: 0.9});
    // mostly the way you shove, partly straight away from you; the closer it was, the harder it goes
    let dx = Math.cos(a) * 0.62 + h.dx * 0.5, dy = Math.sin(a) * 0.62 + h.dy * 0.5; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const share = Q ? Math.min(1, 1.4 / Math.max(1, Q.n, Q.hits + 1)) : 1;      // one: all of it; two: 70% each; five: 28% each
    const v = Math.max(40, SHOVE.push * power * (0.82 + 0.3 * h.k) * share), kn = Q && Q.knife, wide = kn && cf(pl, 'knifewide') ? 1 : share, bare = !pl.inv.hand && cf(pl, 'fists') ? 9 : 1;
    if (kn && h.kind === 'agent') {
      const i = h.i, u = horde.uid[i]; horde.shove(i, dx * v * 0.8, dy * v * 0.8); pl.hitGrace = Math.max(pl.hitGrace, melee.ST.shoveGrace); let d = 34 * power * wide * (cf(pl, 'knife2') ? 1.5 : 1); if (cf(pl, 'execute') && !horde.kind[i] && horde.hp[i] < 67) d = horde.hp[i] + 1; if (pl === ME) CH.by({knife: true, hand: true});
      cutOpen(i, h.x, h.y - 15, 0.9); if (!Q.hits) Snd.play('meleestab', {x: h.x, y: h.y, vol: 1}); byHand(i, d, dx, dy); const j = hb._index(u); if (cf(pl, 'knifefall') && j >= 0 && horde.alive[j] && !horde.kind[j]) fellZombie(j, dx, dy, 1);
    } else if (h.kind === 'agent') {
      if (pl === ME) CH.by({hand: true});
      horde.shove(h.i, dx * v, dy * v); pl.hitGrace = Math.max(pl.hitGrace, melee.ST.shoveGrace);      // (breaks off its attack, and buys you a moment)
      if (blade && (!Q || Q.hits < 2)) { cutOpen(h.i, h.x, h.y - 15, 0.8); byHand(h.i, blade.dmg, dx, dy); } else { const u = horde.uid[h.i]; if (cf(pl, 'slam')) slamBy.set(u, performance.now()); byHand(h.i, SHOVE.dmg * power * share * bare, dx, dy); if (bare > 1) Snd.play('wallslam', {x: h.x, y: h.y, vol: 0.5, rate: 1.3, merge: 0.03}); const j = hb._index(u); if (cf(pl, 'ko') && j >= 0 && horde.alive[j] && !horde.kind[j]) fellZombie(j, dx, dy, 1.1); }
    } else if (h.ent) { if (NET.role && !NET.owned(h.ent)) { if (NET.may()) NET.hurt(h.ent, 'p', [Math.round(dx * v * 0.8), Math.round(dy * v * 0.8)]); } else { h.ent.vx += dx * v * 0.8; h.ent.vy += dy * v * 0.8; } if (blade && Q && !Q.hits) personHit(h.ent, h, {d: blade.dmg, heavy: false, cut: true, dx, dy, push: 60, fell: 0, fellP: 0}); }   // (another player: pushed, not hurt)
    if (Q && Q.hits++ === 0) { pl.vx *= 0.72; pl.vy *= 0.72; shake(0.16); }      // you feel the first one
    fx.emit('bump', h.x - dx * 5, h.y - 13 - dy * 3, {count: [4, 7], dir: a});
    Snd.play('shovehit', {x: h.x, y: h.y, vol: 1, merge: 0.03}); Snd.play('bullethitbody', {x: h.x, y: h.y, vol: 0.6, rate: 0.75, merge: 0.05});
  }
  /** hurt a zombie by hand (no wound): it dies like any other when its health runs out */
  /** by hand, with whatever is in it: it breaks off what a special one was winding up for, and the Kan Tiki feels steel far more than bullets */
  function byHand(i, dmg, dx, dy, knock) { if (i >= 0 && horde.alive[i]) { if (horde.kind[i] === 1) { if (pl === ME) hurtGiant.set(horde.uid[i], performance.now()); const s1 = kans.of(i).scrap; dmg *= s1 ? 4.2 : 2.5; if (s1) KC.dent(horde.x[i], horde.y[i], dx, dy); } else if (horde.kind[i]) tikis.struck(i); } return hurtZombie(i, dmg, dx, dy, knock); }
  function hurtZombie(i, dmg, dx, dy, knock = 90) {
    if (i < 0 || !horde.alive[i]) return false;
    if (horde.arm[i]) { const p = Math.random() < 0.25 ? 'head' : 'torso', ar = tikiSoak(i, p); if (ar) { tikiWear(i, p, dmg * 1.2); dmg *= 1 - Math.min(0.55, ar * 0.022); } }
    if (!hpOff(i, dmg) || horde.hp[i] > 0) return false;
    deadBuf.length = 0; horde.killOne(i, deadBuf, opts.ragdolls); pl.life.kills++;
    for (const d of deadBuf) { if (opts.ragdolls) rag.spawn(d.x, d.y, dx * knock, dy * knock, d.face, d.variant, d.x - dx * 12, d.y - dy * 12, 0.9, d.miss); gore.pool(d.x, d.y, 0.8, 0.35); }
    Snd.play('gore', {x: horde.x[i], y: horde.y[i], vol: 0.6, merge: 0.1});
    return true;
  }
  /** bodies that hit a wall this frame: the harder, the more it hurts and the longer they're out */
  /** what the zombies' feet do to the ground: dug in heels, skids, pushing off (horde.events) */
  function zombieDust() {
      const ev = horde.events, cl = cam.x - VW / 2 - 30, cr = cam.x + VW / 2 + 30, ct = cam.y - VH / 2 - 30, cb = cam.y + VH / 2 + 50;
      for (let k = 0; k < ev.length; k++) {
        const [type, ex, ey, dx, dy] = ev[k];
        if (ex < cl || ex > cr || ey < ct || ey > cb) continue;
        const col = groundDust(ex, ey) || undefined;
        if (type === 'slide' || type === 'heels') {                        // shoved, heels dug in: dust thrown up ahead, two dark lines behind
          fx.emit('skid', ex + dx * 4, ey, {count: type === 'heels' ? [5, 8] : [1, 3], dir: Math.atan2(dy, dx), colors: col});
          for (const w of [-2.5, 2.5]) fx.emit('skidmark', ex + w - dx * 2, ey - dy);
          if (type === 'heels') Snd.play('scuff', {x: ex, y: ey, vol: 1, merge: 0.05});
        }
        else if (type === 'knock') { fx.emit('bump', ex, ey - 12, {count: [2, 4]}); Snd.play('shovehit', {x: ex, y: ey, vol: 0.55, rate: 1.15, merge: 0.04}); }
        else if (type === 'brake') fx.emit('skid', ex, ey, {count: [3, 5], dir: Math.atan2(dy, dx), colors: col});
        else fx.emit('pushoff', ex, ey, {count: [3, 5], dir: Math.atan2(-dy, -dx), colors: col});
      }
      ev.length = 0;
  }
  /** looks: only what you see and hear of it (somebody else's computer does the rest) */
  function settleSlams(looks) {
    const L = horde.slams; if (!L.length) return;
    for (const [uid, into, nx, ny, how] of L) {
      const i = hb._index(uid); if (i < 0 || !horde.alive[i]) continue;
      const x = horde.x[i], y = horde.y[i], k = Math.min(1, (into - 60) / 160), wx = x - nx * 8, wy = y - ny * 6;
      Snd.play('wallslam', {x, y, vol: 0.6 + 0.5 * k, merge: 0.03}); Snd.play('gore', {x, y, vol: 0.5 + 0.4 * k, merge: 0.05});
      fx.emit('bump', wx, wy - 12, {count: [7, 11], dir: Math.atan2(ny, nx)}); fx.emit('impactdust', wx, wy, {z: 14, dir: Math.atan2(ny, nx), count: [6, 10]});
      fx.emit('chips', wx, wy, {z: 15, dir: Math.atan2(ny, nx), count: [3, 6]}); if (k > 0.35) fx.emit('splinter', x, y - 20);
      if (k > 0.4) { bloodSpray(x, y, x + nx * 14, y + ny * 14, 0.25 + k * 0.35); gore.mist(x, y, 20, 0.25); }
      if (!looks) { const d = doors.near(wx, wy, 15), w = doors.paneAt(Math.floor((x - nx * 14) / TILE), Math.floor((y - ny * 12) / TILE)); if (d) doors.strike(d, {by: 'shove', dmg: 14 + 26 * k, dx: -nx, dy: -ny, x: wx, y: wy, power: 0.5 + 0.5 * k}); if (w && w.glass) breakGlass(w, wx, wy, -nx, -ny, 1); }
      const near = Math.hypot(x - pl.x, y - pl.y); if (near < 200) shake((0.1 + 0.16 * k) * (1 - near / 260));
      if (!looks) hurtZombie(i, ((how === 'ram' ? 6 : 10) + 16 * k) * (performance.now() - (slamBy.get(uid) || -1e9) < 900 ? 3 : 1), -nx, -ny, 30); if (slamBy.size > 90) slamBy.clear();
    }
    L.length = 0;
  }

  let woundN = 0, woundF = 0;                         // (woundF: a number for this frame)
  function cutOpen(i, hx, hy, p) { const away = Math.atan2(horde.y[i] - pl.y, horde.x[i] - pl.x); woundZombie(i, hx, hy, Math.min(1.2, p)); if (p > 0.6) bloodSpray(horde.x[i], horde.y[i], pl.x, pl.y, 0.3 + p * 0.45); gore.spray(horde.x[i], horde.y[i], 15, away, 0.5 + p * 0.5, 0.9); }

  // ---------------------------------------------------------------- doors and windows (doors.js): what they sound, look and feel like
  let hush = new Uint8Array(0);                       // what muffles sound: walls, shut doors, whole panes
  let doorUI = {on: false, prompt() {}, close() {}, aim() {}, choose() {}, st: {}}, doorBy = null, eHold = null;
  const DOOR_ART = window.Doors.art((w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }), SILL = 8, doorCells = [];
  const KICK = {wind: 0.14, time: 0.5, cd: 0.22};
  const near01 = (x, y, r) => Math.max(0, 1 - Math.hypot(x - ME.x, y - ME.y) / r);
  window.Particles.define('glassbits', {count: [22, 30], life: [.5, 1.1], speed: [20, 130], spread: 1.1, jitter: 6, vz: [10, 70], gravity: 260, drag: .2, bounce: .25, size: [1, 2], colors: ['#dff3f7', '#a9d3dd', '#ffffff', '#7fb1bf'], layer: 'high'});
  window.Particles.define('glassback', {count: [8, 12], life: [.4, .9], speed: [10, 50], spread: 1.4, jitter: 6, vz: [5, 40], gravity: 260, drag: .2, bounce: .25, size: [1, 1], colors: ['#dff3f7', '#a9d3dd', '#ffffff'], layer: 'high'});
  function doorSound(d, pair, vol, rate = 1) { for (let k = 0; k < pair.length; k += 2) Snd.play(pair[k], {x: d.cx, y: d.cy, vol: vol * (k ? 0.7 : 1), rate: pair[k + 1] * rate * (0.94 + Math.random() * 0.12), merge: 0.03}); }
  const doors = new window.Doors({tile: TILE, hooks: {
    say: (d, what, vol, rate) => {
      if (what === 'creak') doorSound(d, d.m.snd.creak, vol, rate); else if (what === 'open') doorSound(d, d.m.snd.open, vol, rate); else if (what === 'shut') doorSound(d, d.m.snd.shut, vol, rate);
      else if (what === 'lock') Snd.play('doorlock', {x: d.cx, y: d.cy, vol}); else if (what === 'unlock') Snd.play('doorunlock', {x: d.cx, y: d.cy, vol});
      else { Snd.play('doorlock', {x: d.cx, y: d.cy, vol: vol * 0.6, rate: 1.5}); Snd.play('doorlock', {x: d.cx, y: d.cy, vol: vol * 0.5, rate: 1.35, delay: 0.11}); }
    },
    /** a tile changed (a door opened, shut or was locked; a pane broke): sound, light, paths and the little map hear about it */
    changed: q => {
      if (NET.role === 'server' && q.glass === undefined && !q.D) NET.doorDirty(q);
      if (!q.shut || !q.locked) q.kickNext = false;
      const c = q.ty * MW + q.tx; hush[c] = q.glass !== undefined ? (q.glass || q.boards ? 1 : 0) : q.shut ? 1 : 0;
      if (Snd.A && Snd.A.rooms) { Snd.A.rooms.clear(); Snd.A.fieldAt = -1; } miniBase = null;
      if (q.glass !== undefined) { doors.boarded = doors.windows.reduce((n, w) => n + (w.boards ? 1 : 0), 0); light.touch(q.tx * TILE + 8, q.ty * TILE + 8); return; }
      light.touch(q.cx, q.cy); horde.doorCost(q);
      if (q.shut) for (const pl of folk) if (!pl.down) {                       // shut right up against you: you're beside it, never in it
        const B = doors.box(q), s = doors.side(q, pl.x, pl.y);
        if (pl.x + HW > B[0] && pl.x - HW < B[2] && pl.y + HH > B[1] && pl.y - HH < B[3]) { if (q.across) pl.y = q.cy + s * q.py * (window.Doors.THICK + HH + 0.05); else pl.x = q.cx + s * q.px * (window.Doors.THICK + HW + 0.05); }
      }
    },
    added: d => horde.link(d, true), removed: d => { horde.link(d, false); hush[d.ty * MW + d.tx] = 0; if (Snd.A && Snd.A.rooms) { Snd.A.rooms.clear(); Snd.A.fieldAt = -1; } miniBase = null; light.touch(d.cx, d.cy); if (doorBy === d) doorBy = null; if (d.planks) works.wreck(d.planks, {}); },
    ahead: (x, y, dx, dy, len) => { const h = works.low.size || works.solids.length ? works.ray(x, y, dx, dy, len) : null; return h ? h.p : null; }, built: (p, o) => workStruck(p, o), bared: (d, o) => { for (const p of works.list.slice()) if (p.door === d) { d.planks = null; works.wreck(p, o); } },
    heard: (d, what) => { if (GM && GM.on && GM.M && GM.M.noise && NET.role !== 'client') GM.M.noise(d.cx, d.cy, what === 'open' ? 130 : what === 'shut' || what === 'slam' ? 170 : 110, 'door'); },
    wrecked: (d, o) => { noiseAt('door', d.cx, d.cy, 260, 11); Snd.play('woodbreak', {x: d.cx, y: d.cy, vol: 1}); Snd.play('thud', {x: d.cx, y: d.cy, vol: 0.6}); fx.emit('chips', d.cx, d.cy, {z: 11, dir: Math.atan2(o.dy || 0, o.dx || 0.01), colors: d.m.chips, count: [18, 26]}); fx.emit('impactdust', d.cx, d.cy, {z: 9, dir: Math.random() * 6.28, count: [8, 13]}); },
    /** it took a blow and is still there (or just about to go) */
    struck: (d, way, o, locked, gone) => {
      const m = d.m, x = o.x === undefined ? d.cx : o.x, y = o.y === undefined ? d.cy : o.y, P = o.power || 0.5, back = Math.atan2(-o.dy, -o.dx), k = near01(x, y, 220);
      if (o.by !== 'bullet') {
        doorSound(d, m.snd.bang, 0.55 + 0.6 * P, locked ? 1 : 1.06); if (P > 0.7) doorSound(d, m.snd.hard, 0.5 + 0.4 * P);
        fx.emit('impactdust', x, y, {z: 12, dir: back, count: [2, 5]}); fx.emit('chips', x, y, {z: 13, dir: back, colors: m.chips, count: P > 0.7 ? [4, 8] : [1, 4]});
        if (Math.random() < 0.35 + P * 0.6) fx.emit('impactdust', d.cx + (Math.random() - 0.5) * (d.across ? 14 : 4), d.cy, {z: 17, dir: Math.PI / 2, count: [2, 4]});
        if (m.sparks && P > 0.7) fx.emit('bsparks', x, y, {z: 13, dir: back, count: [3, 6]});
        if (k) shake((0.05 + 0.13 * P) * k);
        // you, with your back (or your shoulder) to it: every blow shifts you
        if (o.brace && !gone) as(o.brace, () => { const v = o.kind === 2 ? 92 : 50; melee.m.push[0] += way * d.px * v; melee.m.push[1] += way * d.py * v; gun.camKick[0] += way * d.px * 3; gun.camKick[1] += way * d.py * 3; gun.flinch = 0.08; shake(0.1); fx.emit('skid', pl.x, pl.y, {count: [2, 4], dir: Math.atan2(way * d.py, way * d.px), colors: groundDust(pl.x, pl.y) || undefined}); });
      }
    },
    /** open it flies: pushed (it wasn't locked), forced (kicked or shot past the lock) or broken (the lock torn out) */
    flung: (d, way, why, o) => {
      const m = d.m, x = d.cx, y = d.cy, dir = Math.atan2(way * d.py, way * d.px), k = near01(x, y, 260);
      d.why = why; d.by = o.by; Snd.play('doorkick', {x, y, vol: why === 'pushed' ? 0.8 : 1.15, rate: m.snd.hard[1]}); doorSound(d, m.snd.open, 0.6, 1.5);
      if (why !== 'pushed') {
        Snd.play(m.snd.break, {x, y, vol: 1.1, rate: m.snd.breakRate || 1}); if (why === 'broken') Snd.play('doorlock', {x, y, vol: 0.9, rate: 0.7});
        fx.emit('chips', x, y, {z: 12, dir, colors: m.chips, count: why === 'broken' ? [16, 24] : [8, 13]}); fx.emit('impactdust', x, y, {z: 12, dir, count: [8, 13]}); if (m.sparks) fx.emit('bsparks', x, y, {z: 13, dir, count: [8, 14]});
      } else fx.emit('impactdust', x, y, {z: 8, dir, count: [3, 6]});
      if (k) shake((why === 'pushed' ? 0.14 : 0.34) * k);
      // broken down with you behind it: it takes you with it
      for (const w of folk) as(w, () => { const off = (pl.x - x) * d.px * way + (pl.y - y) * d.py * way, along = Math.abs((pl.x - x) * d.py - (pl.y - y) * d.px);
      if (why === 'broken' && !pl.down && pl.vit.hp > 0 && off > 0 && off < (!d.across ? 24 : way * d.py < 0 ? 34 : 21) && along < 13) doorOnPlayer(d, way * d.px, way * d.py, 1); });
    },
    stop: (d, v) => { const k = Math.min(1, v / 14); doorSound(d, d.m.snd.bang.slice(0, 2), 0.35 + 0.6 * k, 0.9); if (k > 0.5) { doorSound(d, d.m.snd.hard, 0.35 * k); shake(0.12 * k * near01(d.cx, d.cy, 200)); fx.emit('impactdust', d.hx + Math.cos(d.a0 + d.a) * 13, d.hy + Math.sin(d.a0 + d.a) * 13, {z: 10, dir: Math.random() * 6.28, count: [2, 4]}); } },
  }});
  /** knocked flat by a door */
  function doorOnPlayer(d, nx, ny, power) {
    pl.downCd = 0; const armour = 1 - soakOn('torso') * 0.6; pl.vit.hp = Math.max(1, pl.vit.hp - 5 * armour); pl.body.torso.hp = Math.max(1, pl.body.torso.hp - 9 * armour);
    if (ragdollPlayer(pl.x - nx * 11, pl.y - ny * 11 - 6, 1.4 * power, 30)) { pl.down.quick = true; pl.down.stay = 1.1; pl.downCd = 5; }
    Snd.play('shovehit', {vol: 1}); Snd.play('bullethitbody', {vol: 0.9, rate: 0.7}); senses.hurt(0.5, Math.atan2(ny, nx) + Math.PI); shake(0.5); gun.camKick[0] += nx * 12; gun.camKick[1] += ny * 9; pokeHud();
  }
  /** the glass goes: everything of it, at once */
  function breakGlass(w, x, y, dx, dy, power = 1) {
    if (!w || !w.glass || w.boards && power < 1) return; if (NET.role && !NET.replay) { if (!NET.may()) return; NET.tell('gl', w.tx, w.ty, Math.round(x), Math.round(y), Math.round(dx * 100), Math.round(dy * 100), power); }
    noiseAt('glass', x, y, 240, 11); const cx = w.tx * TILE + 8, cy = w.ty * TILE + 8, a = Math.atan2(dy, dx); w.out = w.across ? Math.sign(dy) || 1 : Math.sign(dx) || 1; doors.shatter(w);
    fx.emit('glassbits', cx, cy, {z: 14, dir: a}); fx.emit('glassback', cx, cy, {z: 14, dir: a + Math.PI});
    Snd.play('glassbreak', {x: cx, y: cy, vol: 1, rate: 0.95 + Math.random() * 0.12, merge: 0.05}); shake(0.1 * near01(cx, cy, 160) * power);
    // panes side by side are one window: the crack runs on into the next
    for (const [ox, oy] of w.across ? [[1, 0], [-1, 0]] : [[0, 1], [0, -1]]) { const q = doors.paneAt(w.tx + ox, w.ty + oy); if (q && q.glass) later(0.03 + Math.random() * 0.04, () => breakGlass(q, q.tx * TILE + 8, q.ty * TILE + 8, dx, dy, power * 0.6)); }
  }
  /** a bullet meets a door or a pane. Returns how much of it goes on, 'stop' or 'glance' */
  function bulletHitsPanel(b, p, x, y) {
    const dx = bullets.dx[b], dy = bullets.dy[b], z = bullets.z[b];
    if (p.w && p.w.boards) { const B = p.w.boards; works.hurt(B, bullets.dmg[b] * 0.7, {x, y, dx, dy, by: 'bullet'}); breakGlass(p.w, x, y, dx, dy, 1); return Math.random() < 0.35 ? 'stop' : 0.5; }
    if (p.w) { breakGlass(p.w, x, y, dx, dy, 1); return 0.95; }
    const d = p.d, m = d.m, back = Math.atan2(p.ny, p.nx), lock = p.s > 0.6;
    fx.emit('impactpop', x, y, {z}); fx.emit('chips', x, y, {z, dir: back, colors: m.chips, count: [4, 8]}); fx.emit('impactdust', x, y, {z, dir: back, count: [2, 5]}); if (m.sparks) fx.emit('bsparks', x, y, {z, dir: back, count: [7, 12]});
    flashLight(x + p.nx * 2, y + p.ny * 2, 40, 0.8, [1, 0.85, 0.6], 0.045);
    Snd.play(m.snd.shot, {x, y, vol: 0.75, rate: (m.snd.shotRate || 1) * (0.95 + Math.random() * 0.15), merge: 0.03}); if (m.sparks) Snd.play('clank', {x, y, vol: 0.4, rate: 0.7, merge: 0.05});
    if (d.holes.length > 15) d.holes.shift(); d.holes.push([Math.floor(p.s * 14), Math.max(2, Math.min(15, Math.round(z - 2 + Math.random() * 4)))]);
    // the lock is what holds it: shoot near that and it gives a lot sooner
    const r = doors.strike(d, {by: 'bullet', dmg: bullets.dmg[b] * m.bullet * (d.locked ? (lock ? 2.6 : 1) : 0.35), dx, dy, x, y, s: p.s, power: 0.22});
    if (r === 'open') return 0.5;
    if (m.pass) { fx.emit('chips', x + dx * 4, y + dy * 4, {z, dir: Math.atan2(dy, dx), colors: m.chips, count: [2, 5]}); return m.pass; }
    if (bullets.wall[b] > 0 && !m.stops) { bullets.wall[b]--; return 0.55; }
    return Math.abs(dx * p.nx + dy * p.ny) < 0.5 && Math.random() < 0.6 ? 'glance' : 'stop';
  }
  /** something thrown at a window: through the glass (which breaks), or through the hole. Low ones hit the wall under it */
  function throughWindow(e, nx, ny, sp) {
    const w = doors.paneAt(Math.floor(nx / TILE), Math.floor((ny - 1) / TILE)); if (!w || w.boards) return null;
    const was = doors.paneAt(Math.floor(e.x / TILE), Math.floor((e.y - 1) / TILE)); if (!was && (e.z < SILL || sp < 25)) return null;
    let hit = null; if (w.glass) { if (sp < 60) return null; breakGlass(w, nx, ny, e.vx / sp, e.vy / sp, 0.8); hit = 'glass'; }
    if (e.z < SILL + 1) { e.z = SILL + 1; e.vz = Math.max(0, e.vz); } if (sp < 45) { const k = 45 / (sp || 1); e.vx = (e.vx || 1) * k; e.vy = (e.vy || 1) * k; }       // (over the sill, never left lying in it)
    return hit || 'hole';
  }

  // ---- hands and feet on doors
  const leans = (w, d, way) => { if (w.down || w.vit.hp <= 0 || !d.shut) return false; const off = ((w.x - d.cx) * d.px + (w.y - d.cy) * d.py) * way > 0 ? doors.off(d, w.x, w.y) : -1, along = Math.abs((w.x - d.cx) * d.py - (w.y - d.cy) * d.px); return off > 0 && off < (d.across ? 11 : 13) && along < 10; };
  /** somebody with a shoulder to it on the side it would fly to: who, or null */
  const bracing = (d, way) => { if (!d.shut) return null; for (const w of folk) if (Math.abs(w.x - d.cx) < 20 && Math.abs(w.y - d.cy) < 20 && leans(w, d, way)) return w; return null; };
  /** now and then something of a dead one is worth picking up: a bone, a piece of its mask */
  horde.onDeath = (x, y) => { if (MOD.key) modDeath(x, y, horde.dying); if (NET.role === 'client' || items.length > 300 + (MAP.loot ? MAP.loot.length : 0) || Math.random() > 0.09) return; const a = Math.random() * 6.283; NET.world(() => spawnItem(window.Inv.make(Math.random() < 0.55 ? 'bones' : 'maskshard', 1 + (Math.random() < 0.3 ? 1 : 0)), x, y, {z: 12, vx: Math.cos(a) * 45, vy: Math.sin(a) * 30, vz: 70, va: (Math.random() - 0.5) * 9})); };
  horde.onDoorHit = (i, d, kind, dx, dy) => {
    if (d.D) { if (kind === 1) slashes.push({kind: 'claw', x: horde.x[i], y: horde.y[i], a: Math.atan2(dy, dx), t: 0, life: 0.2, flip: horde.face[i] === 1 ? -1 : 1}); const uid = horde.uid[i]; doors.strike(d, {by: 'zombie', kind, dmg: kind === 2 ? 26 : 10, dx, dy, x: Math.max(d.B[0], Math.min(d.B[2], horde.x[i])), y: Math.max(d.B[1], Math.min(d.B[3], horde.y[i])), power: 0.4}); if (d.k === 'stakes') { const j = hb._index(uid); if (j >= 0) { woundZombie(j, d.cx, d.cy, 0.5); hurtZombie(j, kind === 2 ? 22 : 7, -dx, -dy, 40); } } return; }
    const s = doors.side(d, horde.x[i], horde.y[i]), way = -s, x = d.cx + (d.across ? Math.max(-6, Math.min(6, horde.x[i] - d.cx)) : s * d.px * 2), y = d.cy + (d.across ? s * d.py * 2 : Math.max(-6, Math.min(6, horde.y[i] - d.cy)));
    if (kind === 1) slashes.push({kind: 'claw', x: horde.x[i], y: horde.y[i], a: Math.atan2(dy, dx), t: 0, life: 0.2, flip: horde.face[i] === 1 ? -1 : 1});
    doors.strike(d, {by: 'zombie', kind, dmg: kind === 2 ? 26 : 10, dx, dy, x, y, power: kind === 2 ? 1 : 0.4, brace: bracing(d, way)});
  };
  /** the door you could do something with: close by, and not on the far side of a wall */
  function doorInReach() {
    let best = null, bd = 25;
    for (const d of doors.around(pl.x - 48, pl.y - 48, pl.x + 48, pl.y + 48)) {
      if (d.cx - pl.x > 48 || pl.x - d.cx > 48 || d.cy - pl.y > 48 || pl.y - d.cy > 48) continue;
      const mx = d.hx + Math.cos(d.a0 + d.a) * 9, my = d.hy + Math.sin(d.a0 + d.a) * 9, e = Math.min(d.shut ? Math.max(0, doors.off(d, pl.x, pl.y)) + 0.6 * Math.max(0, Math.abs((pl.x - d.cx) * d.py - (pl.y - d.cy) * d.px)) + 4 : Math.hypot(d.cx - pl.x, d.cy - pl.y), d.shut ? 99 : Math.hypot(mx - pl.x, my - pl.y) + 3); if (e >= bd) continue;
      const l = Math.hypot(d.cx - pl.x, d.cy - pl.y) || 1; if (GN.castWall(pl.x, pl.y, (d.cx - pl.x) / l, (d.cy - pl.y) / l, l, TILE, wallAt)) continue;
      bd = e; best = d;
    }
    // and what you've built: a little nearer than a door, since it's smaller
    const inside = hammerIn(pl.inv.hand); for (const p of hereNow().works) {
      if (p.D.liquid && p.k !== 'pit' && !p.D.feed || (p.k === 'pit' || p.k === 'looseboards') && p.st === 'set' || p.veil && !p.spotted || !inside && (p.low || p.on || p.D.lit && !p.D.kit)) continue; const e = (p.B ? Math.hypot(Math.max(p.B[0] - pl.x, 0, pl.x - p.B[2]), Math.max(p.B[1] - pl.y, 0, pl.y - p.B[3])) + 5 : Math.hypot(p.x - pl.x, p.y - pl.y)) - (p.low ? 0 : 3), aimed = p.D.kit && p.B && camLeft() + mouse.x > p.B[0] - 2 && camLeft() + mouse.x < p.B[2] + 2 && camTop() + mouse.y > p.B[1] - 26 && camTop() + mouse.y < p.B[3] + 3; if (e >= 24 || e - (aimed ? 18 : 0) >= bd) continue;
      bd = e - (aimed ? 18 : 0); best = p;          // (a station you point at comes before the door beside it)
    }
    const dry = pl === ME && pl.inv.count('emptybottle') > 0; if (MAP.thing) { const tool = handy(pl.inv.hand), tx = Math.floor(pl.x / TILE), ty = Math.floor(pl.y / TILE), seen = new Set(); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const e = tx + i >= 0 && ty + j >= 0 && tx + i < MW && ty + j < MH && decorAt(tx + i, ty + j); if (!e || seen.has(e) || !e.box && !(tool && madeOf(e)) && !(dry && tapOf(e))) continue; seen.add(e); const far = Math.hypot(Math.max(e.B[0] - pl.x, 0, pl.x - e.B[2]), Math.max(e.B[1] - pl.y, 0, pl.y - e.B[3])) + 6, d = far - (Math.abs(camLeft() + mouse.x - e.x) < e.p.w / 2 + 1 && camTop() + mouse.y < e.B[3] + 2 && camTop() + mouse.y > e.y - e.p.h ? 16 : 0); if (far >= 22 || d >= bd) continue;          /* (with a tool in your hand: what you point at first) */ const l = Math.hypot(e.x - pl.x, e.y - 6 - pl.y) || 1; if (GN.castWall(pl.x, pl.y, (e.x - pl.x) / l, (e.y - 6 - pl.y) / l, l, TILE, wallAt)) continue; bd = d; best = stuffBox(e); } }
    if (!best && dry && MAP.field) for (const [a, b] of [[0, 2], [0, 15], [0, -13], [14, 2], [-14, 2]]) if (wetAt(pl.x + a, pl.y + b)) { const x = pl.x + a, y = pl.y + b; best = {stuff: true, plain: true, tap: true, e: {sign: true, x, y}, x, y, cx: x, cy: y, D: {n: 'Water'}, slots: null}; break; }
    return best;
  }
  /** where water comes from, in a house or out of it */
  const TAP = /^(bathtub|clawfoot-tub|filled-bathtub|shower|toilet|toilet-lid-down|urinal|washbasin|double-washbasin|kitchen-sink|sink-full-of-dishes|fountain|birdbath|well|fire-hydrant)$/, tapOf = e => !!(e && e.p && !e.gone && TAP.test(e.p.k));
  function fillBottle(p) {
    handWork(p.x, p.y, 1.5, 'splash', () => { const I = pl.inv; for (const q of I.placesOf('emptybottle')) { const it = I.take(q, 1); if (!it) continue; const b = window.Inv.make('bottle'); if (I.why(b, q) || I.get(q)) { if (I.add(b)) dropItem(b); } else I._put(q, b); I.ver++; break; } Snd.play('splash', {x: p.x, y: p.y, vol: 0.9, rate: 1.3}); fx.emit('pushoff', p.x, p.y, {count: [5, 8], colors: ['#bfe3f3', '#7cc4ea', '#e8f6fc']}); pokeHud(); });
  }
  function doorOptions(d) {
    if (d.stuff) return [...((d.tap || tapOf(d.e)) && pl.inv.count('emptybottle') > 0 ? [{id: 'fill', name: 'FILL BOTTLE'}] : []), ...(d.plain ? [] : [{id: 'open', name: 'OPEN'}]), ...(madeOf(d.e) ? [{id: 'apart', name: 'TAKE APART'}] : [])]; if (d.D) return works.options(d, pl);
    if (d.planks) return [{id: 'open', name: 'OPEN', off: true}, {id: 'kick', name: 'KICK'}, {id: 'unplank', name: 'PLANKS OFF'}];
    const lockable = doors.isInside(d, pl.x, pl.y) && !d.broken;
    if (!d.shut) return [{id: 'close', name: 'CLOSE'}, {id: 'kick', name: 'KICK'}];
    const o = [{id: 'open', name: 'OPEN', off: d.locked}, {id: 'kick', name: 'KICK'}]; if (lockable) o.push(d.locked ? {id: 'unlock', name: 'UNLOCK'} : {id: 'lock', name: 'LOCK'}); if (d.built) o.push({id: 'apart', name: 'TAKE APART'});
    return o;
  }
  function doorDo(id, d) {
    if (!d || pl.down || pl.shove && id === 'kick') return; if (d.D) { workDo(id, d); return; } if (id === 'unplank') { workDo('apart', d.planks); return; } if (id === 'apart') { handWork(d.cx, d.cy, 1.9, 'saw', () => { if (d.gone) return; const k = d.hp / d.m.hp; if (NET.role) NET.tell('wx', doorKey(d)); doors.remove(d); works.refund('door', k, d.cx, d.cy, pl); fx.emit('chips', d.cx, d.cy, {z: 8, dir: 1, colors: d.m.chips, count: [4, 7]}); }); return; }
    const s = doors.side(d, pl.x, pl.y); if (id === 'kick') { startKick(d); return; }
    if (NET.role && !NET.replay) { if (!NET.may()) return; NET.tell('dd', doorKey(d), id, s); } doorAct(d, id, s);
  }
  const doorKey = d => d.ty * MW + d.tx, doorById = k => { const d = doors.byTile.get(k); return d && d.glass === undefined ? d : null; };
  function doorAct(d, id, s) { if (id === 'open') { if (d.seal && !NET.replay) remark('storm'); else if (d.locked && !d.planks && !NET.replay) remark('locked'); doors.open(d, s); } else if (id === 'close') doors.close(d); else if (id === 'lock') doors.lock(d); else if (id === 'unlock') doors.unlock(d); }
  { const strike = doors.strike.bind(doors); doors.strike = (d, o) => { if (NET.role && !NET.replay && !d.D && d.id !== undefined) { if (!NET.may()) return d.shut ? 'hit' : 'open'; const q = Object.assign({}, o); delete q.brace; for (const k in q) if (typeof q[k] === 'number') q[k] = Math.round(q[k] * 100) / 100; NET.tell('ds', doorKey(d), q); } return strike(d, o); }; }
  /** a tap on the key: open it, or close it (a locked one just rattles) */
  function doorKeyUp() {
    if (doorUI.on) { doorUI.choose(); eHold = null; return; }
    const E = eHold; eHold = null; if (!E) return;
    if (E.d.kickNext && E.d.shut && E.d.locked && !pl.down) { startKick(E.d); return; }
    if (E.item && items.indexOf(E.item) >= 0 && !(E.d.D && E.d.D.kit && !E.d.dead && Math.hypot(E.item.x - camLeft() - mouse.x, E.item.y - camTop() - mouse.y) > 11)) { pickUp(E.item); return; }          // (at a station, only what you point at)
    if (pl.down) return; if (E.d.D) { const o = doorOptions(E.d).find(q => !q.off); if (o) workDo(o.id, E.d); return; } if (E.d.shut) doorDo('open', E.d); else doorDo('close', E.d);
  }
  function startKick(d) {
    if (pl.down || pl.shove || (ui && ui.open) || !melee.can(melee.ST.shove)) return false;
    melee.spend(melee.ST.shove); melee.cancel(); if (pl.use) cancelUse(); if (gun.act && gun.act.kind !== 'load') { if (gun.act.kind === 'check') endCheck(); else cancelGunAct(); }
    gun.trig = false; gun.burst = 0; pl.throwT = -1;
    let tx = d.cx, ty = d.cy; if (!d.shut) { tx = d.hx + Math.cos(d.a0 + d.a) * 9; ty = d.hy + Math.sin(d.a0 + d.a) * 9; }
    let a = Math.atan2(ty - pl.y, tx - pl.x); if (d.shut) { const s = doors.side(d, pl.x, pl.y), b = Math.atan2(-s * d.py, -s * d.px); a = Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 1 ? b : a; }
    pl.shove = {t: 0, a, go: false, hits: 0, kick: d}; if (NET.role) NET.did('kk', doorKey(d)); pokeHud(); return true;
  }
  /** a kick shakes everyone at that door: whoever is right behind it goes down when it flies open, the rest stand there dazed */
  function kickShock(d, cx, cy, opened) {
    const m = horde.count ? horde.query(d.cx - 48, d.cy - 48, d.cx + 48, d.cy + 48, doorBuf) : 0, ids = []; for (let k = 0; k < m; k++) if (horde.alive[doorBuf[k]] && !horde.down[doorBuf[k]]) ids.push(horde.uid[doorBuf[k]]);
    const way = Math.sign(cx * d.px + cy * d.py) || 1;
    for (const uid of ids) {
      const i = hb._index(uid); if (i < 0) continue; const x = horde.x[i], y = horde.y[i], along = Math.abs((x - d.cx) * d.py - (y - d.cy) * d.px), off = doors.off(d, x, y), behind = ((x - d.cx) * d.px + (y - d.cy) * d.py) * way > 0;
      if (along > 26 || off > 28) continue; const nx = way * d.px * (behind ? 1 : -1), ny = way * d.py * (behind ? 1 : -1);
      if (behind && opened && along < 16 && fellZombie(i, nx, ny, 1.1)) continue;
      if (horde.stunT[i] <= 0) horde.stunCd[i] = 0; horde.stun(i, behind ? 1.8 : 1.2); horde.vx[i] = nx * (behind ? 95 : 40); horde.vy[i] = ny * (behind ? 80 : 35); NET.push(i, horde.vx[i], horde.vy[i]);
    }
  }
  /** one press, one kick. A locked door you've kicked is one you want down: from then on a tap on the key kicks it again, till it's open */
  function stepKick(Q, dt) {
    const d = Q.kick, cx = Math.cos(Q.a), cy = Math.sin(Q.a), k = Math.exp(-dt * 11); pl.vx *= k; pl.vy *= k;
    if (!Q.go && d.shut) { const off = doors.off(d, pl.x, pl.y), g = 1 - Math.exp(-dt * 20), v = (off - (d.across ? pl.y < d.cy ? 5 : 11 : 6.5)) * 13; pl.vx += (cx * v - pl.vx) * g; pl.vy += (cy * v - pl.vy) * g; }      // a leg's length away
    if (!Q.go && Q.t >= KICK.wind) {
      Q.go = true; const l = d.shut ? doors.off(d, pl.x, pl.y) + 6 : Math.hypot(d.cx - pl.x, d.cy - pl.y); pl.vx += cx * 40; pl.vy += cy * 40; Snd.play('shove', {vol: 0.7, rate: 1.1});
      if (l < 32) {
        const q = doors.ray(pl.x, pl.y, cx, cy, 36), t = q && q.d === d ? q.t : 14, was = d.locked, r = doors.strike(d, {by: 'kick', dmg: 1, brace: bracing(d, Math.sign(cx * d.px + cy * d.py) || 1), dx: cx, dy: cy, x: pl.x + cx * t, y: pl.y + cy * t, power: 1});
        if (r === 'held') { pl.vx = -cx * 55; pl.vy = -cy * 55; } gun.camKick[0] += cx * 7; gun.camKick[1] += cy * 6; shake(0.2);
        if (d.shut || r !== 'held') kickShock(d, cx, cy, r !== 'held');
        d.kickNext = r === 'held' && was; fx.emit('skid', pl.x - cx * 5, pl.y, {count: [3, 6], dir: Q.a + Math.PI, colors: groundDust(pl.x, pl.y) || undefined});
      }
    }
    if (Q.t < KICK.time) return;
    pl.shove = null; pl.state = 'idle'; pl.shoveCd = Math.max(pl.shoveCd, KICK.cd * (perkOf(pl) === 'quick' ? 0.65 : 1));
    if (Q.again && d.kickNext && doors.off(d, pl.x, pl.y) < 22) startKick(d);              // (pressed while the last one was still landing)
  }

  const doorBodies = [], doorBuf = new Int32Array(96);
  function unwedge(dt) {
    if (pl.doorCd > 0) pl.doorCd -= dt;
    // never wedged: if you ended up inside a shut door (you got up in the doorway), it's just its panel again until you're out; anything else, the nearest free spot
    if (!pl.down && blocked(pl.x, pl.y)) {
      for (const d of doors.around(pl.x - 32, pl.y - 32, pl.x + 32, pl.y + 32)) if (d.shut && !d.thin && Math.abs(pl.x - d.cx) < 16 && Math.abs(pl.y - d.ty * TILE - 8) < 16) { d.thin = true; doors.live.add(d); }
      if (blocked(pl.x, pl.y)) search: for (let q = 1; q < 28; q++) for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, x = pl.x + Math.cos(a) * q, y = pl.y + Math.sin(a) * q; if (!blocked(x, y) && !GN.castWall(pl.x, pl.y, Math.cos(a), Math.sin(a), q, TILE, wallAt)) { pl.x = x; pl.y = y; break search; } }
    }
  }
  /** whoever a door can swing into. They're kept and used again, all of one make: made anew in every picture, the engine never got done with compiling this and threw away what it had, eight times a second, for as long as you played */
  class DoorBody {
    constructor() { this.who = null; this.uid = -1; this.i = 0; this.x = 0.5; this.y = 0.5; this.vx = 0.5; this.vy = 0.5; this.rx = 6.5; this.ry = 3.6; this.mass = 1.1; this.slammed = false; }
    push(dx, dy) { const w = this.who; if (w) { move(w, dx, dy); this.x = w.x; this.y = w.y; return; } const j = hb._index(this.uid, this.i); if (j < 0) return; horde.x[j] += dx; horde.y[j] += dy; horde._walls(j); this.x = horde.x[j]; this.y = horde.y[j]; }
    slam(v, nx, ny, q) {
      if (this.who) { as(this.who, () => doorSlam(v, nx, ny, q)); return; } const j = hb._index(this.uid, this.i); if (j < 0 || horde.shv[j]) return; const p = Math.min(1.5, v / 170); Snd.play('shovehit', {x: this.x, y: this.y, vol: Math.min(1, 0.7 * p), merge: 0.04}); fx.emit('bump', this.x, this.y - 13, {count: [3, 6], dir: Math.atan2(ny, nx)});
      if (hurtZombie(j, 12 * p, nx, ny, 90)) return; if (p < 0.75 || !fellZombie(j, nx, ny, p)) horde.shove(j, nx * 120 * p, ny * 100 * p);
    }
  }
  const doorPool = []; let doorN = 0, doorSeen = new Int32Array(1024), doorTick = 0;
  function doorSlam(v, nx, ny, q) {
    if (pl.doorCd > 0 || pl.down) return; pl.doorCd = 0.7; const k = Math.min(1, v / 230);
    if (q.why === 'broken' && q.flung > 0 && v > 150) { doorOnPlayer(q, nx, ny, 0.9); return; }
    pl.vx = nx * 190 * k; pl.vy = ny * 190 * k; pl.stagger = 0.4; Snd.play('shovehit', {vol: 0.9 * k}); shake(0.3 * k); gun.camKick[0] += nx * 6 * k; gun.camKick[1] += ny * 5 * k; if (pl.use) cancelUse();
  }
  function doorBody(who, i) {
    const b = doorPool[doorN] || (doorPool[doorN] = new DoorBody()); doorN++; b.slammed = false; b.who = who; b.i = i;
    if (who) { b.uid = -1; b.x = who.x; b.y = who.y; b.vx = who.vx; b.vy = who.vy; b.rx = HW; b.ry = HH; b.mass = 1.7; } else { b.uid = horde.uid[i]; b.x = horde.x[i]; b.y = horde.y[i]; b.vx = horde.vx[i]; b.vy = horde.vy[i]; b.rx = 6; b.ry = 3.6; b.mass = 1.1; }
    doorBodies.push(b);
  }
  function doorCrowd(d) { const m = horde.query(d.hx - 24, d.hy - 24, d.hx + 24, d.hy + 24, doorBuf); for (let k = 0; k < m; k++) { const i = doorBuf[k]; if (!horde.alive[i] || horde.down[i] || doorSeen[i] === doorTick) continue; doorSeen[i] = doorTick; doorBody(null, i); } }
  function doorsAbout(dt) {
    doorBodies.length = 0; doorN = 0; doorTick++; if (doorSeen.length < horde.count) doorSeen = new Int32Array(horde.count * 2); const L = doors.opened(folk, dt); let any = false; for (let k = 0; k < L.length; k++) if (!L[k].shut) { any = true; if (!horde.count) break; doorCrowd(L[k]); } if (any) for (let k = 0; k < folk.length; k++) if (!folk[k].down) doorBody(folk[k], 0);
  }
  /** someone is still in the doorway of a door that just shut: it's only as thick as its panel until they're out */
  function doorThin(d) {
    const X = d.tx * TILE, Y = d.ty * TILE, over = (x, y, rx, ry) => x + rx > X && x - rx < X + TILE && y + ry > Y && y - ry < Y + TILE;
    let any = folk.some(w => over(w.x, w.y, HW, HH)); const m = horde.count && !any ? horde.query(X - 8, Y - 8, X + TILE + 8, Y + TILE + 8, doorBuf) : 0;
    for (let k = 0; k < m && !any; k++) { const q = doorBuf[k]; any = !!horde.alive[q] && over(horde.x[q], horde.y[q], 6.5, 4); }
    if (!any) d.thin = false;
  }
  function doorsAfter() { for (const d of doors.live) { if (d.shut) { if (d.thin) doorThin(d); } else if (Math.abs(d.a - (d.lightA || 0)) > 0.035) { d.lightA = d.a; light.touch(d.cx, d.cy); } } }
  function unwedgeAll(dt) { for (let k = 0; k < folk.length; k++) as(folk[k], () => unwedge(dt)); }
  function updateDoors(dt) { unwedgeAll(dt); doorsAbout(dt); doors.update(dt, doorBodies); doorsAfter(); doorHands(dt); }
  function doorHands(dt) {
    // the key on the door, and the circle
    const busy = pl.down || pl.stow || (ui && ui.open) || !!pl.shove || !!pl.use && pl.use.d.use === 'build'; doorBy = busy && !doorUI.on ? null : doorInReach();
    if (doorUI.on) {
      const d = doorUI.st.door; if (busy || d.dead || d.gone || Math.hypot(d.cx - pl.x, d.cy - pl.y) > 42 || (doorUI.st.shut !== d.shut)) { doorUI.close(); eHold = null; }
      else { doorUI.place(doorSpot(d)); doorUI.aim(mouse.x * 4, mouse.y * 4); }
    } else if (eHold && !busy && (eHold.t += dt) > 0.2) { const d = eHold.d; if (doorBy !== d) eHold = null; else { doorUI.st.door = d; doorUI.st.shut = d.shut; eHold = null; doorUI.open(doorOptions(d), doorSpot(d), mouse.x * 4, mouse.y * 4); } }
    doorUI.prompt(doorBy && !doorUI.on ? doorSpot(doorBy) : null, doorBy && !doorUI.on ? boxWord(doorBy) : ''); pileStep();
  }
  /** an ammo box says whether there's anything in it; any other once you've seen for yourself that there isn't; and where there's water, for an empty bottle */
  function boxWord(d) {
    if (!d.stuff) return ''; if (d.tap || tapOf(d.e) && pl.inv.count('emptybottle') > 0 && d.plain) return 'FILL BOTTLE'; if (d.plain || !d.e || !d.e.p) return ''; const ammo = d.e.p.k === 'ammo-crate'; if (!ammo && !d.seen) return ''; let n;
    if (NET.role === 'client') { const t = performance.now(); if (!(t - (d.askedAt || -1e9) < 1500)) { d.askedAt = t; NET.peekBox(boxKey(d)); } if (d.holds === undefined) return ''; n = d.holds; } else n = d.slots ? d.slots.filter(Boolean).length : 0; return n ? ammo ? 'HAS AMMO' : '' : 'EMPTY';
  }
  const doorSpot = d => { const c = d.D ? [d.x, d.y + (d.low ? 2 : 4)] : d.shut ? [d.cx, d.cy] : [d.hx + Math.cos(d.a0 + d.a) * 8, d.hy + Math.sin(d.a0 + d.a) * 8]; return [(c[0] - camLeft()) * VW4 - UX, (c[1] - 9 - camTop()) * VW4 - UY]; }; let VW4 = 4, UX = 0, UY = 0, UK = 1;          // (from the picture to where the menus and labels are laid out, 1920x1080: layout())

  // ---------------------------------------------------------------- building (build.js): the hammer, the plan that follows your mouse, and what traps do to people and to the dead
  const BD = window.Build; let lastBuilt = null; const hammerIn = it => !!it && !!window.Inv.def(it).build; let plan = null;      // plan: {key, up, a, turned}: what you're about to put down
  const SENTRY = {snd: GN.DEFS.mp5.snd.fire, gun: Object.assign({}, GN.DEFS.mp5, {key: 'sentry', name: 'Sentry gun', damage: 24, pierce: 0, range: 300, knock: 40, tracer: GN.DEFS.mp5.tracer})}, uid2i = uid => hb._index(uid), DART = Object.assign({}, GN.DEFS.nailgun, {key: 'dart', name: 'Dart', damage: 13, range: 130, falloff: [90, 0.7], loud: 60, quiet: true});
  /** the Kan Tiki (kan.js): what he needs from the world */
  const KC = KANW(), kans = new window.Kans(KC); KC.modFx = (k, x, y) => modFx(k, x, y); KC.me = () => HOSTING ? null : ME; horde.kindBy = kans.kinds; horde.giant = (i, dt, players) => kans.think(i, dt, players);
  const works = new BD.Works({
    at, doors, get folk() { return folk; }, open: open2, get me() { return pl; }, get mw() { return MW; }, get horde() { return horde; }, light: {add: o => light.add(o), remove: id => light.remove(id)}, index: uid2i, make: k => window.Inv.make(k), hammer: w => w.brain || hammerIn(w.inv.hand),
    changed: q => doors.hooks.changed(q), snd: (k, o) => Snd.play(k, o), fx: (n, x, y, o) => fx.emit(n, x, y, o), burning: (x, y) => boom.fires.length > 0 && !!boom.burning(x, y),
    linked: (p, on) => { p.cost = p.free ? undefined : Math.min(16, 2 + p.hp / 45); const S = []; if (p.free) for (let ty = Math.floor(p.B[1] / TILE); ty <= Math.floor(p.B[3] / TILE); ty++) for (let tx = Math.floor(p.B[0] / TILE); tx <= Math.floor(p.B[2] / TILE); tx++) S.push(ty * MW + tx); horde.link(p, on, S.length ? S : null); },
    guest: () => NET.role === 'client', mine: v => !NET.role || (v.w ? NET.owned(v.w) : !!horde.own[hb._index(v.uid, v.i)]), blast: (x, y, k) => later(0, () => NET.world(() => blast(x, y, BM.K[k], k))), shake: (x, y, k) => shake(k * near01(x, y, 220)), flash: (x, y, c) => flashLight(x, y, 70, 1.1, c, 0.07),
    slash: (x, y, a) => slashes.push({kind: 'ring', x, y: y + 2, t: 0, life: 0.25, r: 26, flat: true, col: '#e9e2cf'}),
    drop: (it, x, y) => { if (NET.role === 'client') return; const a = Math.random() * 6.283; spawnItem(it, x, y, {z: 6, vx: Math.cos(a) * 34, vy: Math.sin(a) * 24, vz: 60, va: (Math.random() - 0.5) * 8}); },
    give: (k, n, x, y, who) => { const max = window.Inv.DEFS[k].stack || 1; while (n > 0) { const it = window.Inv.make(k, Math.min(n, max)); n -= it.n; const left = who ? who.inv.add(it) : it.n; if (left) { it.n = left; spawnItem(it, x + (Math.random() - 0.5) * 8, y + 3 + Math.random() * 4, {z: 5, vz: 40}); } } },
    /** the pin is out: a live one, right there */
    pin: (it, x, y, by) => { const K = BM.K[it.key], e = spawnItem(it, x, y, {z: 3, vx: (Math.random() - 0.5) * 12, vy: 4, vz: 30, va: 4}); e.live = {kind: it.key, K, t: 0, fuse: K.fuse > 0 ? Math.min(K.fuse, 1.5) : 0, by, pvx: 0, pvy: 0, snd: 0}; lives.push(e); Snd.play('pinpull', {x, y, vol: 1}); Snd.play('lever', {x, y, vol: 0.7, delay: 0.05}); },
    shell: (x, y, dir, by) => { const G = GN.DEFS.mossberg; Snd.play('mossbergfire', {x, y, vol: 1}); for (let k = 0; k < G.pellets; k++) bullets.fire({x, y, z: 7 + Math.random() * 4, dir: dir + (Math.random() - 0.5) * 0.24, owner: 1, gun: G}); flashLight(x, y, 120, 1.6, [1, 0.82, 0.5], 0.05); fx.emit('gunblast', x, y, {z: 9, dir}); fx.emit('gunsmoke', x, y, {z: 9, dir}); fx.emit('mzsparks', x, y, {z: 9, dir}); shake(0.2 * near01(x, y, 160)); if (by) by.noiseT = performance.now() + 4000; },
    hurt: (v, o) => {
      if (!works.C.mine(v) || v.w && cf(v.w, 'trapsafe')) return; if (works.now && works.now.ch && works.now.ch.includes('t')) o = {...o, dmg: o.dmg * 1.5}; if (!v.w) { const i = uid2i(v.uid); if (i < 0) return; if (o.dmg > 12) woundZombie(i, v.x - (o.dx || 0) * 4, v.y + 3, Math.min(1, o.dmg / 60), o.part && o.part.startsWith('leg') && Math.random() < 0.8 ? o.part : null); if (hurtZombie(i, o.dmg, o.dx || 0, o.dy || 0, 80)) v.gone = true; return; }
      as(v.w, () => {
        if (pl.vit.hp <= 0) return; const p = o.part || 'torso', k = 1 - soakOn(p) * 0.6, B = pl.body[p]; pl.vit.hp = Math.max(0, pl.vit.hp - o.dmg * k); B.hp = Math.max(0, B.hp - o.dmg * 1.5 * k); pl.cause = o.cause || 'trap';
        if (o.bleed) cutPart(p, o.bleed * k, o.artery || 0); if (o.frac && Math.random() < o.frac * k) breakBone(p, 0.7); if (o.burn) scorch(p, o.burn * k); if (o.dirt) muddy(o.dirt, [p]); if (o.dmg > 6 && pl.use) cancelUse();
        senses.hurt(Math.min(0.9, 0.12 + o.dmg / 45), Math.atan2(o.dy || 1, o.dx || 0)); if (pl === ME) shake(Math.min(0.5, 0.05 + o.dmg / 90)); pokeHud();
      });
    },
    bleed: (v, k) => { gore.spray(v.x, v.y, 5, Math.random() * 6.283, 0.3 + 0.6 * k, 1.2); gore.pool(v.x, v.y, 0.18 + 0.4 * k, 0.4); if (!v.w) { const i = uid2i(v.uid); if (i >= 0) bloodOn(zombieStain(i), SIL.zomb, horde.x[i], horde.y[i], v.x + (Math.random() - 0.5) * 8, v.y + 6, 0.3 + 0.4 * k); } },
    slow: (v, t, k) => { if (!works.C.mine(v) || v.w && cf(v.w, 'trapsafe')) return; if (v.w) { const w = v.w; if (!(w.mireT > t) || w.mireK > k) { w.mireT = Math.max(w.mireT || 0, t); w.mireK = k; } } else { const i = uid2i(v.uid); if (i >= 0) { horde.mireT[i] = Math.max(horde.mireT[i], t); horde.mireK[i] = k; } } },
    fell: (v, dx, dy, p) => { if (!works.C.mine(v) || v.w && cf(v.w, 'trapsafe')) return; if (v.w) as(v.w, () => { pl.downCd = 0; knockDown(dx, dy, p); }); else { const i = uid2i(v.uid); if (i >= 0) { horde.downCd[i] = 0; if (!fellZombie(i, dx, dy, p)) { horde.stunCd[i] = 0; horde.stun(i, 1.4); } } } },
    stun: (v, t) => { if (!works.C.mine(v) || v.w && cf(v.w, 'trapsafe')) return; if (v.w) as(v.w, () => { pl.stagger = Math.max(pl.stagger, t); pl.downCd = 0; knockDown(0, 1, 0.5); if (gun.trig) gun.trig = false; }); else { const i = uid2i(v.uid); if (i >= 0) { horde.stunCd[i] = 0; horde.stun(i, t); horde.vx[i] = horde.vy[i] = 0; } } },
    /** a noise out there: the dead come and look */
    noise: (p, x, y, r) => { if (horde.count) horde.call(p, x, y, r); },
    /** a sentry fires: one bullet, or two. It never hits its own people */
    sentry: (p, v) => { const a = Math.atan2(v.y - p.y, v.x - p.x), c = Math.cos(a), s = Math.sin(a), n = p.ch && p.ch.includes('w') ? 2 : 1, x = p.x + c * 13, y = p.y + s * 9; Snd.play(SENTRY.snd, {x, y, vol: 0.55, rate: 1.25, merge: 0.03}); for (let k = 0; k < n; k++) bullets.fire({x: x - s * (n > 1 ? k * 4 - 2 : 0), y: y + c * (n > 1 ? k * 3 - 1.5 : 0), z: 13, dir: a + (Math.random() - 0.5) * 0.07, owner: 1, by: p.owner || null, gun: SENTRY.gun}); flashLight(x, y, 74, 1.3, [1, 0.82, 0.5], 0.05); fx.emit('mzsparks', x, y, {z: 13, dir: a}); noiseAt(p, p.x, p.y, 260, 8); if (p.ch && p.ch.includes('h') && v.uid && Math.random() < 0.18 && works.C.mine(v)) flaming.set(v.uid, {t: 3, burn: 7}); },
    friend: w => !w.brain && !(w.net && w.net.foe) && !(GM && GM.on && /^(hide|cqbpvp)$/.test(GM.kind)),
    /** darts: quiet, and they don't go far */
    dart: (x, y, dir, n, by) => { for (let k = 0; k < n; k++) bullets.fire({x, y, z: 6 + Math.random() * 5, dir: dir + (Math.random() - 0.5) * 0.1, owner: 1, gun: DART}); fx.emit('impactdust', x, y, {z: 7, dir, count: [2, 4]}); void by; },
    /** the floor burns there, a little */
    fire: (x, y, r, secs) => { if (at(Math.floor(x / TILE), Math.floor(y / TILE))) return; later(0, () => NET.world(() => { const F = boom.light(x, y, r, secs, {burn: 5}); if (F) fireStart(F); })); },
    /** an alarm went off: whoever put it there looks that way */
    rang: (p, v) => { if (brains && brains.rang) brains.rang(p, v); },
  });
  const solidPx = (x, y) => wallAt(Math.floor(x / TILE), Math.floor(y / TILE)), cracks = new window.Cracks({open: (x, y, a, b) => open2(x, y, a, b), wall: solidPx, dust: (x, y) => groundDust(x, y), sound: (x, y, r, run) => crackSnd(x, y, r, run)});
  /** the ground giving way, by what the ground is made of, and bits of it trickling down afterwards. run: a crack running along, heard again every few steps */
  function crackSnd(x, y, r, run) {
    if (near01(x, y, 620) <= 0) return; const key = groundSound(x, y)[0], k = Math.min(1, r / 90), v = run ? 0.8 : 0.75 + 0.75 * k, o = (vol, rate) => ({x, y, vol, rate: rate * (0.94 + Math.random() * 0.12), merge: 0.04}), say = (key, q, at) => { if (at) later(at, () => Snd.play(key, q)); else Snd.play(key, q); };          /* (what trickles down later is only got ready then: seven sounds at once is a lot for one picture) */
    if (/wood|carpet/.test(key)) { say('woodcrack', o(v * (key === 'carpetstep' ? 0.7 : 1), 1.05 - 0.4 * k)); if (r > 24) say('woodbreak', o(v * 0.8, 1 - 0.35 * k), 0.03); for (let q = 0; q < 2; q++) say('woodcrack', o(0.3, 1.5 + 0.3 * q), 0.22 + 0.24 * q); }
    else if (/metal/.test(key)) { say('clankbig', o(v * 0.9, 0.7 - 0.2 * k)); say('blockbreak', o(v * 0.5, 0.8)); }
    else if (/concrete/.test(key) && groundSound(x, y)[1] === 1) { say('blockbreak', o(v, 1.05 - 0.45 * k)); say('blockhit', o(v * 0.7, 0.8), 0.05); for (let q = 0; q < 3; q++) say('blockhit', o(0.32 - 0.07 * q, 1.35 + 0.25 * q), 0.2 + 0.17 * q); }
    else { say('boomdirt', o(v, 1.15 - 0.4 * k)); say('blockbreak', o(v * 0.45, 0.62)); say('mudstep', o(0.5, 0.7), 0.16); say('grassstep', o(0.45, 0.8), 0.32); }
    if (r > 50) say('boomsub', o(1.1 * k, 0.9));
  }
  const shivers = new Map(), kanGlow = new Map(); let shivT = 0;
  /** lamps that falter (somebody screamed, or something hit the ground): on and off a few times a second, then as they were */
  function lampShiver() { if (!shivers.size) return; const now = performance.now(); if (now < shivT) return; shivT = now + 70; for (const [L, q] of shivers) { if (now > q.till || !light.lights.has(L.id)) { if (q.was === undefined) delete L.dim; else L.dim = q.was; shivers.delete(L); } else L.dim = (q.was === undefined ? 1 : q.was) * (Math.random() < 0.3 ? 0.12 : 0.45 + 0.55 * Math.random()); } }
  const hopZ = e => { const t = (performance.now() - e.hopAt) / 1000; if (t < 0) return 0; const T = 0.11 + e.hopH * 0.022; if (t > T) { e.hopAt = 0; return 0; } const u = t / T; return 4 * e.hopH * u * (1 - u); };
  function KANW() {
    const KW = {slow: (v, t, k) => works.C.slow(v, t, k)}, GODLY = w => w.safeT > 1e6;
    const V = () => works.C, grit = (x, y) => groundDust(x, y) || ['#e8d5a0', '#cdb37a', '#a98e58', '#8c7446'], wood = p => { const f = CF.furniture(p); return !f || !f.metal; }, who = v => v.w ? v : v;
    const near = (x, y, r) => { const L = []; for (const p of works.list) if (!p.D.flat && (p.low || p.B) && Math.abs(p.cx - x) < r + 12 && Math.abs(p.cy - y) < r + 10) L.push(p); return L; };
    return {
      horde, doors, get folk() { return folk; }, index: (uid, h) => hb._index(uid, h), open: (x, y, a, b) => open2(x, y, a, b), mine: v => works.C.mine(v),
      hurt: (v, o) => V().hurt(who(v), o), fell: (v, dx, dy, p) => V().fell(v, dx, dy, p), bleed: (v, k) => V().bleed(v, k), snd: (k, o) => Snd.play(k, o),
      tell: m => { if (NET.role === 'server' || NET.role === 'client' && (m[1] === 'got' || m[1] === 'turned' || m[1] === 'shot')) NET.tell('kn', m); },
      guards: (w, x, y) => { if (w._ === undefined && w !== ME && NET.role === 'client') return ''; let g = ''; as(w, () => { if (pl.down) return; const dx = pl.x - x, dy = pl.y - y, l = Math.hypot(dx, dy) || 1; const G0 = melee.guard({dx: dx / l, dy: dy / l, x: pl.x, y: pl.y, kind: 'char', ent: pl, box: {owner: {}}}, true); g = G0 ? G0.kind : ''; }); return g; },
      held: w => as(w, () => { cancelUse(); if (gun.act) cancelGunAct(); gun.trig = false; pl.vx = pl.vy = 0; }),
      wallsNear: (x, y, r) => wallsNear(x, y, r), wallsDown: (L, dx, dy) => { wallsDown(L, dx, dy); },
      wallAhead: (x, y, dx, dy, len) => { const W = GN.castWall(x, y, dx, dy, len, TILE, wallAt); return W ? W.t : len; },
      lumpNear: (x, y, r) => { let b = null, bd = r; decorNear(x, y, r + 10, e => { if (e.gone || !e.B || !e.p || e.p.wall || e.p.hang || e.p.small || e.p.w > 40 || e.p.h > 46 || e.p.w < 11 || !madeOf(e)) return; const d = Math.hypot(e.x - x, e.y - y); if (d < bd) { bd = d; b = e; } }); return b; },
      lift: n => { const e = MAP.decor && MAP.decor[n]; if (!e || !e.p) return null; if (NET.role !== 'client') furnGone(e, 'lift'); Snd.play(wood(e.p) ? 'woodcrack' : 'clankbig', {x: e.x, y: e.y, vol: 1.1, rate: 0.8}); return e.p; },
      crumble: (p, x, y) => { if (/rubble/.test(p.k)) { Snd.play('blockbreak', {x, y, vol: 1.7, rate: 0.7}); for (let k = 0; k < 4; k++) fx.emit('chips', x, y, {z: 10, dir: Math.random() * 6.283, colors: ['#8c8674', '#6e685a', '#b5ad97', '#4d4639'], count: [10, 16]}); return; } const w = wood(p); Snd.play(w ? 'woodbreak' : 'clankbig', {x, y, vol: 1.3, rate: 0.85}); for (let k = 0; k < 3; k++) fx.emit('chips', x, y, {z: 10, dir: Math.random() * 6.283, colors: w ? ['#8a5a30', '#b98348', '#5e3a1c'] : ['#8f989e', '#5d666c', '#c3ccd1'], count: [10, 16]}); },
      smashDoor: (d, x, y, dx, dy) => { if (d.D) { works.hurt(d, 500, {x: d.cx, y: d.cy, dx, dy, by: 'zombie'}); return; } doors.strike(d, {by: 'zombie', kind: 2, dmg: 1e4, dx, dy, x: d.cx, y: d.cy, power: 1.6}); if (d.shut) doors.strike(d, {by: 'zombie', kind: 2, dmg: 1e4, dx, dy, x: d.cx, y: d.cy, power: 1.6}); },
      smashAhead: (x, y, r, dmg) => { let n = 0; for (const p of near(x, y, r)) { works.hurt(p, dmg * 1.4, {x: p.cx, y: p.cy, dx: p.cx - x, dy: p.cy - y, by: 'zombie'}); n++; } const L = []; decorNear(x, y, r + 24, e => { if (e.gone || !e.B) return; const ex = Math.max(e.B[0] - x, 0, x - e.B[2]), ey = Math.max(e.B[1] - y, 0, y - e.B[3]); if (Math.hypot(ex, ey) < r) L.push(e); }); for (const e of L) if (madeOf(e)) { hurtDecor(e, dmg); n++; } return n; },
      rattle: (x, y, r) => { for (const w of doors.windows) if (w.glass) { const wx = w.tx * TILE + 8, wy = w.ty * TILE + 8, e = Math.hypot(wx - x, wy - y); if (e < r) later(e / 900, () => breakGlass(w, wx, wy, (wx - x) / e, (wy - y) / e)); } },
      /** out of everybody's sight, not too far from him, with a way to him: that many more of them, already on their way */
      summon: (w, n, team) => {
        if (!w || NET.role === 'client') return; const P = folk.filter(q => !q.brain && q.vit.hp > 0), hx = Math.max(250, VW / 2 + 26), hy = Math.max(165, VH / 2 + 44); let near = 0; for (let j = 0; j < horde.count; j++) if (horde.alive[j] && !horde.kind[j] && Math.hypot(horde.x[j] - w.x, horde.y[j] - w.y) < 800) near++; n = Math.min(n + 2 * Math.max(0, P.length - 1), 34 - near); const F = horde.F[horde.fieldOf && horde.fieldOf[P.indexOf(w)] || 0];
        for (let q = 0, tries = 0; q < n && tries < 400; tries++) { const a = Math.random() * 6.283, r = 1 + Math.random() * 0.7, x = w.x + Math.cos(a) * hx * 1.25 * r, y = w.y + Math.sin(a) * hy * 1.35 * r; if (!horde.canStand(x, y) || P.some(p => Math.abs(p.x - x) < hx && Math.abs(p.y - y) < hy)) continue; const d = horde.distAt(F, Math.floor(x / TILE), Math.floor(y / TILE)); if (!(d < 85)) continue; later(0.09 * q++, () => { horde.newTeam = team; const i = horde.spawnAt(x, y); horde.newTeam = 1; if (i >= 0) { horde.rageT[i] = 9; horde.callT[i] = 6; } }); }
      },
      /** they answer him, from all round and out of sight */
      answer: w => { if (!w) return; for (let q = 0; q < 6; q++) { const a = Math.random() * 6.283; Snd.play('zombieidle', {x: w.x + Math.cos(a) * 230, y: w.y + Math.sin(a) * 190, vol: 1.3, rate: 0.8 + 0.35 * Math.random(), delay: 0.12 + 0.24 * q + 0.15 * Math.random()}); } },
      call: (id, x, y, r) => { const c = horde.calls.get(id) || {}; c.x = x; c.y = y; c.till = horde.time + 7; horde.calls.set(id, c); const i = hb._index(id.uid); if (i < 0) return; for (let j = 0; j < horde.count; j++) if (horde.alive[j] && !horde.kind[j] && horde.team[j] === horde.team[i] && Math.hypot(horde.x[j] - horde.x[i], horde.y[j] - horde.y[i]) < r) horde.callT[j] = 6; },
      shakeAt: (x, y, k, r) => { const n = near01(x, y, r); if (n > 0) cam.trauma = Math.min(0.92, cam.trauma + k * n); },
      /** it goes on shaking, as hard as this, for as long as it's asked */
      quake: (x, y, k, r) => { const n = near01(x, y, r); if (n > 0) cam.trauma = Math.max(cam.trauma, k * Math.pow(n, 0.45)); },
      boomp: (x, y, k) => { const n = near01(x, y, 440); if (n > 0.03) { cam.thump = 5.6 * k * n; cam.thumpAt = performance.now(); } },
      /** loose things jump off the ground a little (only to look at: they stay where they are) */
      hop: (x, y, r, h) => { const now = performance.now(); if (near01(x, y, r + 500)) for (const e of items) { const d = Math.abs(e.x - x) < r && Math.abs(e.y - y) < r ? Math.hypot(e.x - x, e.y - y) : r; if (d < r && e.rest) { e.hopH = h * (1 - 0.7 * d / r) * (0.6 + 0.6 * Math.random()); e.hopAt = now + d * 0.7; } } },
      /** the lamps round there falter */
      shiver: (x, y, r, secs) => { if (HOSTING) return; const till = performance.now() + secs * 1000; for (const L of light.lights.values()) if (L.static && L.on !== false && Math.hypot(L.x - x, L.y - y) < r) { const q = shivers.get(L); shivers.set(L, {till, was: q ? q.was : L.dim}); } },
      /** the fire behind his mask, seen in the dark. Without a place: out */
      glow: (id, x, y, r, p, col) => { if (HOSTING) return; let L = kanGlow.get(id); if (x === undefined) { if (L) { light.remove(L); kanGlow.delete(id); } return; } const o = {x, y, radius: r, color: col || [1, 0.42, 0.14], power: p, flicker: 0.3, on: true}; if (!L || !light.lights.has(L)) kanGlow.set(id, light.add(o)); else light.set(L, o); },
      gust: (x, y, a) => fx.emit('impactdust', x, y, {z: 1, dir: a, count: [2, 4], colors: grit(x, y)}),
      jar: (v, k, a) => { if (v.w !== ME || k < 0.05) return; senses.shock(k, a); Snd.deafen(Math.min(0.6, k), 0.7 + 1.6 * k); },
      heart: (k, v) => { if (NET.role === 'client') return; const i = hb._index(k.uid), x = horde.x[i], y = horde.y[i]; for (const [T1, q] of squads) if (T1 !== horde.team[i] && q.men.some(b => Math.hypot(b.w.x - x, b.w.y - y) < 480)) q.ev.jolt += v; },
      /** his blow turned aside: a bang, bits off his mask, and the ground gives where he stumbles */
      turned: (w, x, y) => { const a = Math.atan2(y - w.y, x - w.x), n = near01(x, y, 320), X = (w.x + x) / 2, Y = (w.y + y) / 2; Snd.play('parry', {x: X, y: Y, vol: 1.8, rate: 0.72}); Snd.play('clankbig', {x: X, y: Y, vol: 1.6, rate: 0.7}); Snd.play('boomsub', {x: X, y: Y, vol: 1.8, rate: 1}); for (let k = 0; k < 4; k++) { fx.emit('bsparks', X, Y, {z: 16 + 5 * k, dir: a + (Math.random() - 0.5) * 1.6, count: [8, 13]}); fx.emit('chips', x, y, {z: 34, dir: a + (Math.random() - 0.5) * 2, colors: ['#8c4a26', '#5a2c1c', '#e9e2cf', '#ffb347'], count: [5, 8]}); } slashes.push({kind: 'star', x: X, y: Y - 14, t: 0, life: 0.26, r: 44, n: 14, col: '#ffe9a8', seed: Math.random() * 6.28}, {kind: 'ring', x: X, y: Y, t: 0, life: 0.3, r: 70, flat: true, col: '#ffe9a8'}); cracks.burst(x, y, 34); cam.trauma = Math.min(1, cam.trauma + 0.7 * n); cam.thump = 7 * n; cam.thumpAt = performance.now(); },
      shoved: (v, dx, dy, k) => { if (!v.w || !works.C.mine(v)) return; as(v.w, () => { pl.vx += dx * k; pl.vy += dy * k; pl.stagger = Math.max(pl.stagger || 0, 0.35); melee.m.push = [dx * k, dy * k]; }); },
      after: (t, f) => later(t, f), rift: (x, y, a, len, sp) => cracks.rift(x, y, a, len, sp),
      /** room for somebody to stand there, with a little to spare */
      free: (x, y) => { for (const [a, b] of [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]]) if (blocked(x + a, y + b)) return false; return true; },
      /** a fist the size of your chest: everybody sees where it landed, and whoever took it feels it. p: it was blocked */
      punched: (v, dx, dy, p) => {
        const x = v.x, y = v.y, a = Math.atan2(dy, dx), n = near01(x, y, 260), k = p ? 0.45 : 1;
        slashes.push({kind: 'star', x: x - dx * 4, y: y - 14, t: 0, life: 0.2, r: 30 * k + 8, n: 12, col: '#ffcf7a', seed: Math.random() * 6.28}, {kind: 'ring', x, y: y - 6, t: 0, life: 0.26, r: 46 * k, flat: true, col: '#ffffff'}, {kind: 'ring', x, y: y + 2, t: -0.05, life: 0.3, r: 62 * k, flat: true, col: '#e9e2cf'});
        for (let q = 0; q < 3; q++) fx.emit('bsparks', x, y, {z: 12 + q * 4, dir: a + (Math.random() - 0.5) * 0.9}); fx.emit('impactpop', x, y, {z: 14}); if (!p) for (let q = 0; q < 2; q++) fx.emit('fleshbits', x, y, {z: 16, dir: a + (Math.random() - 0.5) * 0.5}); fx.emit('debris', x, y, {count: [5, 9]});
        Snd.play('meleecrush', {x, y, vol: 1.8 * k, rate: 0.62}); Snd.play('meleepunch', {x, y, vol: 1.8, rate: 0.55}); Snd.play('boomsub', {x, y, vol: 2 * k, rate: 0.95}); Snd.play('shovehit', {x, y, vol: 1.2, rate: 0.6}); cam.trauma = Math.min(1, cam.trauma + 0.8 * k * n); cam.thump = 6 * k * n; cam.thumpAt = performance.now();
        if (!p) { const w = v.w, t0 = performance.now(); let lx = x, ly = y; const trail = () => { const i = w ? -1 : hb._index(v.uid), D = w && w.down && w.down.rag, X = D ? D.x[3] : w ? w.x : i >= 0 ? horde.x[i] : lx, Y = D ? D.groundY ? D.groundY(3) : w.y : w ? w.y : i >= 0 ? horde.y[i] : ly; if (Math.hypot(X - lx, Y - ly) > 7) { fx.emit('skid', X, Y, {dir: a + 3.14, count: [3, 6], colors: grit(X, Y)}); fx.emit('impactdust', X, Y, {z: 1, dir: a + 3.14, count: [2, 4], colors: grit(X, Y)}); lx = X; ly = Y; } if (performance.now() - t0 < 650) later(0.035, trail); }; later(0.03, trail); }          // (what he drags up on the way)
        if (v.w !== ME) return; const g = stateOf(ME).gun; g.camKick[0] += dx * 26 * k; g.camKick[1] += dy * 22 * k; senses.hurt(0.9 * k, Math.atan2(dy, dx)); senses.flash(p ? 0.04 : 0.1, 0.5 - dx * 0.4, 0.5 - dy * 0.4); if (p) { senses.shock(0.15, a); return; } senses.shock(0.6, a + 3.14); senses.blink(0.55); Snd.deafen(0.55, 2.6); Snd.play('earring', {vol: 0.7});
      },
      /** a bite out of whoever lies there dead, the same for everybody (like the ordinary ones do it) */
      bite: i => horde.onAttack(i, 3, 'bite', 0),
      /** fists of steel against each other */
      clash: (x, y, big) => { const n = near01(x, y, 380), k = big ? 1 : 0.75; slashes.push({kind: 'star', x, y: y - 26, t: 0, life: 0.18, r: 30 * k + 6, n: 12, col: '#ffe9a8', seed: Math.random() * 6.28}, {kind: 'ring', x, y, t: 0, life: 0.32, r: 74 * k, flat: true, col: '#ffffff'}); for (let q = 0; q < 4; q++) { fx.emit('bsparks', x, y, {z: 26, dir: q * 1.571 + Math.random(), count: [6, 9]}); fx.emit('bsparks2', x, y, {z: 26, dir: q * 1.571 + Math.random()}); } flashLight(x, y, 150, 1.6, [1, 0.85, 0.55], 0.09); Snd.play('clankbig', {x, y, vol: 2.2 * k, rate: 0.5}); Snd.play('parry', {x, y, vol: 1.3 * k, rate: 0.55}); Snd.play('boomsub', {x, y, vol: 1.8 * k, rate: 0.9}); cam.trauma = Math.min(1, cam.trauma + 0.6 * k * n); KC.shiver(x, y, 200, 0.4); },
      /** a blow by hand on his plates: they give */
      dent: (x, y, dx, dy) => { const X = x - (dx || 0) * 12, Y = y - (dy || 0) * 9; for (let q = 0; q < 2; q++) fx.emit('bsparks2', X, Y, {z: 18 + q * 10, dir: Math.atan2(-(dy || 0), -(dx || 1)) + (Math.random() - 0.5)}); fx.emit('chips', X, Y, {z: 24, dir: Math.random() * 6.283, colors: ['#8d969c', '#525b62', '#a25a30'], count: [3, 6]}); Snd.play('clankbig', {x, y, vol: 1, rate: 1 + Math.random() * 0.2, merge: 0.05}); },
      /** one of his plates comes off */
      shed: (x, y) => { for (let q = 0; q < 5; q++) fx.emit('chips', x, y, {z: 20 + q * 7, dir: Math.random() * 6.283, spread: 6.283, speed: [50, 170], colors: ['#8d969c', '#525b62', '#a25a30', '#d0a02c'], count: [6, 10]}); fx.emit('bsparks2', x, y, {z: 30, dir: -1.57, count: [8, 12]}); Snd.play('clankbig', {x, y, vol: 1.8, rate: 0.62}); Snd.play('clank', {x, y, vol: 1.2, rate: 0.7, delay: 0.25}); cam.trauma = Math.min(0.9, cam.trauma + 0.35 * near01(x, y, 260)); },
      crashInto: (x, y, dx, dy) => { Snd.play('wallslam', {x, y, vol: 1.9, rate: 0.8}); Snd.play('blockbreak', {x, y, vol: 1.4, rate: 0.75}); cracks.burst(x - dx * 10, y - dy * 10 + 2, 26); for (let k = 0; k < 5; k++) fx.emit('impactdust', x + (Math.random() - 0.5) * 18, y, {z: 6 + k * 6, dir: Math.atan2(-dy, -dx) + (Math.random() - 0.5) * 1.4, count: [5, 9], colors: ['#d8d0bc', '#b5ad97', '#8c8674']}); fx.emit('debris', x, y, {count: [9, 15]}); cam.trauma = Math.min(1, cam.trauma + 0.6 * near01(x, y, 280)); },
      split: (x, y, loud) => { fx.emit('impactdust', x, y, {z: 2, dir: -1.57, count: [7, 11], colors: grit(x, y)}); fx.emit('debris', x, y, {count: [3, 6]}); void loud; },
      chunk: (x, y) => { cracks.burst(x, y, 26); fx.emit('impactdust', x, y, {z: 2, dir: -1.57, count: [16, 24], colors: grit(x, y)}); fx.emit('debris', x, y, {count: [14, 20]}); Snd.play('blockbreak', {x, y, vol: 1.8, rate: 0.55}); Snd.play('boomdirt', {x, y, vol: 1}); cam.trauma = Math.min(0.92, cam.trauma + 0.4 * near01(x, y, 260)); return PROPK()['pile-of-rubble']; },
      /** he screams at you: hands shake for a while, your ears go and your legs with them. A squad's heart sinks */
      fear: (k, x, y, r) => {
        const i = hb._index(k.uid), team = i < 0 ? 1 : horde.team[i]; if (NET.role !== 'client') for (const [T1, q] of squads) { if (T1 === team || !q.men.length) continue; const n = q.men.filter(b => b.w.vit.hp > 0 && Math.hypot(b.w.x - x, b.w.y - y) < r).length; if (n) q.ev.jolt -= 0.34 * (0.5 + 0.5 * n / q.men.length) * (q.LEVELS[q.level].thin || 1); }
        for (const w of folk) { if (w.team === team || w.vit.hp <= 0 || w.safeT > 0 && w === ME && GODLY(w) || !works.C.mine({w})) continue; const d = Math.hypot(w.x - x, w.y - y); if (d > r) continue; const n = 1 - d / r; as(w, () => { let c = 1; const F = faceOf(pl); if (F && F.calm) c -= F.calm; if (perkOf(pl) === 'calm') c *= 0.5; pl.fearT = Math.max(pl.fearT || 0, (4 + 5 * n) * c); gun.sup = Math.min(1, gun.sup + 0.9 * c); gun.flinch = 0.25; }); if (d < 280) KW.slow({w}, 1.3, 0.55); if (w === ME) { senses.shock(0.21 * (0.4 + n), 0); Snd.deafen(0.5 * n, 2.2); } }
      },
      thump: (x, y, k) => { const n = near01(x, y, 380); if (n < 0.03) return; const v = 5.2 * k * Math.pow(n, 0.8); if (v > Math.abs(thumpNow())) { cam.thump = v; cam.thumpAt = performance.now(); } cam.trauma = Math.min(0.92, Math.max(cam.trauma, 0.46 * k * Math.sqrt(n))); },
      /** a quarter of a ton runs into a wall: cracks, dust off it from top to bottom, windows near by go, what hangs there comes down */
      crashWall: (x, y, fx0, fy0, dx, dy) => {
        const n = near01(x, y, 520); cam.thump = 9 * n; cam.thumpAt = performance.now(); cam.trauma = Math.min(1, cam.trauma + 0.95 * n); Snd.play('wallslam', {x, y, vol: 2.4, rate: 0.55}); Snd.play('blockbreak', {x, y, vol: 2, rate: 0.55}); Snd.play('explosionsmall', {x, y, vol: 1.2, rate: 0.5}); Snd.play('boomsub', {x, y, vol: 2, rate: 0.75}); Snd.play('boomdirt', {x, y, vol: 1.2, delay: 0.16});
        cracks.burst(x - dx * 9, y - dy * 9 + 2, 58); slashes.push({kind: 'ring', x, y, t: 0, life: 0.3, r: 58, flat: true, col: '#e9e2cf'}); for (let k = 0; k < 9; k++) fx.emit('impactdust', x + (Math.random() - 0.5) * 34, y - 2, {z: k * 5, dir: Math.atan2(-dy, -dx) + (Math.random() - 0.5) * 1.4, count: [7, 12], colors: ['#d8d0bc', '#b5ad97', '#8c8674', '#6e685a']}); for (let k = 0; k < 3; k++) fx.emit('debris', x, y, {count: [12, 18]});
        for (const w of doors.windows) if (w.glass) { const wx = w.tx * TILE + 8, wy = w.ty * TILE + 8, e = Math.hypot(wx - x, wy - y) || 1; if (e < 90) later(e / 900, () => breakGlass(w, wx, wy, (wx - x) / e, (wy - y) / e)); }
        if (NET.role !== 'client') { const L = []; decorNear(x, y, 60, e => { if (!e.gone && e.p && (e.p.wall || e.p.hang) && Math.hypot(e.x - x, e.y - y) < 52) L.push(e); }); for (const e of L) furnGone(e, 'fall'); }
      },
      dust: (x, y, n) => fx.emit('impactdust', x, y, {z: 2, dir: Math.random() * 6.283, count: [n, n + 4], colors: grit(x, y)}), grit: (x, y) => fx.emit('skid', x, y, {z: 1, count: [1, 3], dir: -1.57, colors: grit(x, y)}),
      ring: (x, y, r, life = 0.34) => slashes.push({kind: 'ring', x, y: y + 13, t: 0, life, r, flat: true, col: '#e9e2cf'}), spit: (x, y, a, z) => { fx.emit('ember', x, y, {z, count: [1, 3]}); fx.emit('fleshbits', x, y, {z, dir: a}); }, swipe: (x, y, a) => slashes.push({kind: 'claw', x, y, a, t: 0, life: 0.2, flip: 1}),
      crash: (x, y, r, p) => {
        cracks.burst(x, y, Math.max(18, r * 0.92)); slashes.push({kind: 'ring', x, y, t: 0, life: 0.32, r, flat: true, col: '#e9e2cf'}); const n = Math.round(12 + 24 * p), col = grit(x, y);
        for (let k = 0; k < n; k++) { const a = k / n * 6.283, q = r * (0.3 + 0.35 * Math.random()); fx.emit('impactdust', x + Math.cos(a) * q, y + Math.sin(a) * q * 0.7, {z: 2, dir: a, count: [5, 9], colors: col}); fx.emit('skid', x + Math.cos(a) * q * 0.6, y + Math.sin(a) * q * 0.45, {count: [2, 4], dir: a, colors: col}); } fx.emit('debris', x, y, {count: [Math.round(8 + 12 * p), Math.round(12 + 18 * p)]});
        Snd.play('explosionsmall', {x, y, vol: 0.7 + 0.8 * p, rate: 0.62}); Snd.play('blockbreak', {x, y, vol: 1 + 0.6 * p, rate: 0.6}); Snd.play('boomsub', {x, y, vol: 0.9 + p, rate: 0.9}); Snd.play('boomdirt', {x, y, vol: 0.8, delay: 0.18}); const near = near01(x, y, 420); cam.trauma = Math.min(1, cam.trauma + (0.35 + 0.65 * p) * near);
      },
      hitWall: (x, y) => { Snd.play('wallslam', {x, y, vol: 1.6, rate: 0.7}); Snd.play('blockbreak', {x, y, vol: 1.4, rate: 0.75}); for (let k = 0; k < 4; k++) fx.emit('impactdust', x + (Math.random() - 0.5) * 16, y, {z: 6 + k * 6, dir: Math.random() * 6.283, count: [5, 9]}); fx.emit('debris', x, y, {count: [8, 14]}); cam.trauma = Math.min(1, cam.trauma + 0.6 * near01(x, y, 300)); },
      gush: (x, y) => { gore.pool(x, y, 2.2, 1.4); for (let k = 0; k < 5; k++) gore.spray(x + (Math.random() - 0.5) * 20, y, 10, Math.random() * 6.283, 1, 1.4); },
      /** (only where he's run) that was him: what he had on him is left lying there */
      fire: (x, y, r, secs) => V().fire(x, y, r, secs), burn: v => { if (v.w) as(v.w, () => { pl.fire = Math.max(pl.fire || 0, 1.1); }); }, blaze: (x, y) => { const cold = kans && kans.cold; for (let q = 0; q < 3; q++) fx.emit('ember', x, y, {z: 4 + q * 6, count: [7, 12], colors: cold ? ['#f4fbff', '#a8dcff', '#5a9cff', '#3a3ac8'] : ['#fff2b0', '#ffb347', '#ff6a2a', '#8a1c10']}); flashLight(x, y, 130, 1.5, cold ? [0.45, 0.7, 1] : [1, 0.55, 0.2], 0.2); },
      /** what one of his stone ones leaves: rounds for what each of you has, and something for the wounds */
      gift: (x, y) => { if (NET.role === 'client') return; NET.world(() => { const put = it => { const a = Math.random() * 6.283; spawnItem(it, x, y, {z: 10, vx: Math.cos(a) * 46, vy: Math.sin(a) * 34, vz: 90, va: 8}); }, I = window.Inv; for (const w of folk) { if (w.brain || w.team === 1 || w.vit.hp <= 0) continue; const G = [...w.inv.all()].map(i => GN.DEFS[i.key]).find(Boolean), k = G && (G.mag || G.speedloader || G.ammo); if (k && I.DEFS[k]) for (let q = 0; q < 3; q++) put(I.make(k, I.DEFS[k].stack || 1)); put(I.make('bandage')); } if (Math.random() < 0.4) put(I.make('medkit')); }); },
      /** a pool of fire in the ground, r wide. cold: it has gone hard, with a crack that glows here and there */
      pool: (x, y, r, cold) => { if (HOSTING) return; x = Math.round(x); y = Math.round(y); const n2 = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); }, blob = (a, b) => { const A = a / 6, B = b / 4, i = Math.floor(A), j = Math.floor(B), u = A - i, v = B - j; return (n2(i, j) * (1 - u) + n2(i + 1, j) * u) * (1 - v) + (n2(i, j + 1) * (1 - u) + n2(i + 1, j + 1) * u) * v; }; for (let j = -Math.ceil(r * 0.46); j <= r * 0.46; j++) for (let i = -r - 3; i <= r + 3; i++) { const d = Math.hypot(i / r, j / (r * 0.44)) + (n2(i >> 1, j >> 1) - 0.5) * 0.12; if (d > 1.04) continue; const v = blob(x + i, y + j), c = cold ? Math.abs(v - 0.5) < 0.035 && d < 0.85 ? [226, 84, 24] : v > 0.62 ? [58, 40, 38] : v > 0.4 ? [44, 29, 29] : [32, 20, 22] : d > 0.93 ? [34, 14, 12] : d > 0.84 ? [150, 34, 18] : v < 0.3 ? [122, 28, 16] : v < 0.42 ? [255, 90, 30] : v < 0.62 ? [255, 154, 42] : [255, 210, 74]; if (j < -r * 0.3 && d > 0.84 && !cold) { groundPut(x + i, y + j, 20, 8, 8, 1); continue; } groundPut(x + i, y + j, c[0], c[1], c[2], 1); } },
      /** pieces of his mask */
      /** the lamps round there burst */
      popLamps: (x, y, r) => { const L = []; decorNear(x, y, r, e => { if (!e.gone && !e.out && e.p && isLampy(e) && Math.hypot(e.x - x, e.y - y) < r) L.push(e.n === undefined ? MAP.decor.indexOf(e) : e.n); }); for (const k of L) lampDown(k); for (const q of light.lampsIn(x - r, y - r, x + r, y + r)) if (q.static && q.room && !q.dead && Math.hypot(q.x - x, q.y - y) < r) { q.dead = true; q.on = false; } return L.length; },
      maskBits: (x, y) => { for (let q = 0; q < 5; q++) fx.emit('chips', x, y, {z: 34 + q * 7, dir: Math.random() * 6.283, spread: 6.283, speed: [50, 180], colors: ['#ffc23a', '#c8862a', '#8a5a1e', '#3a1a16', '#ff7a2a'], count: [7, 11]}); fx.emit('bsparks2', x, y, {z: 46, dir: -1.57, count: [6, 9]}); },
      /** the air takes hold of you */
      drag: (w, dx, dy, k) => as(w, () => { pl.vx += dx * k; pl.vy += dy * k; }),
      /** stone ones round him, that many. -> who they are */
      statues: (x, y, n, team) => { const L = []; if (NET.role === 'client') return L; for (let q = 0, t = Math.random() * 6.283; q < n * 90 && L.length < n; q++) { const lo = q < n * 14, a = lo ? t + (L.length + (q % 14) * 0.07) * 6.283 / n : Math.random() * 6.283, r = lo ? 74 + (q % 14) * 7 : 40 + Math.random() * 190, X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r * 0.8; if (!horde.canStand(X, Y) || q < n * 60 && !open2(x, y, X, Y)) continue; horde.newTeam = team; const i = horde.spawnAt(X, Y); horde.newTeam = 1; if (i < 0) continue; tikis.make(i, window.Tikis.NUM.mimic); horde.tough[i] *= 2; tikis.up.add(horde.uid[i]); tikis.shapes.set(horde.uid[i], ''); horde.nat[i] = 0; L.push(horde.uid[i]); fx.emit('impactdust', X, Y, {count: [8, 14]}); } return L; },
      dies: (i, scrap) => { const x = horde.x[i], y = horde.y[i], had = horde.onDeath; horde.onDeath = null; const L = []; try { horde.killOne(i, L, true); } finally { horde.onDeath = had; } if (NET.role !== 'client') NET.world(() => { for (const [k, n] of [...(scrap ? [['steelplate', 2], ['steelplate', 2], ['scrap', 10], ['scrap', 8], ['sheet', 4], ['screws', 20]] : []), ['maskshard', 12], ['maskshard', 8], ['bones', 10], ['leather', 4], ['steelplate', 1], ['morphine', 1], ['ammo556', 40], ['shells12', 12], ['grenade', 2]]) if (window.Inv.DEFS[k]) { const a = Math.random() * 6.283; spawnItem(window.Inv.make(k, Math.min(n, window.Inv.DEFS[k].stack || 1)), x, y, {z: 12, vx: Math.cos(a) * 60, vy: Math.sin(a) * 44, vz: 110, va: 8}); } }); },
    };
  }
  // ---- the five other special ones (tikis.js): their world is the Kan Tiki's, and a few things more
  window.Particles.define('hexwisp', {count: [1, 2], life: [.5, 1.1], speed: [2, 10], spread: Math.PI * 2, jitter: 1, vz: [6, 18], gravity: -10, drag: .4, size: [2, 1], colors: ['#b45cff', '#7a2fc0', '#dca6ff', '#4a1a78'], layer: 'high'});
  window.Particles.define('frost', {count: [2, 4], life: [.4, .9], speed: [40, 110], spread: .6, jitter: 2, vz: [-4, 10], gravity: 10, drag: .06, size: [2, 1], colors: ['#c4f4ff', '#7ddcf5', '#ffffff', '#9ccad8'], layer: 'high'});
  window.Particles.define('bile', {count: [4, 7], life: [.35, .7], speed: [80, 190], spread: .35, jitter: 2, vz: [-6, 26], gravity: 130, bounce: .1, drag: .2, size: [2, 1], colors: ['#b7c86a', '#8ea04a', '#b79cd2', '#d8e08c', '#6d5a8e'], layer: 'high'});
  window.Particles.define('soul', {count: [1, 2], life: [.4, .9], speed: [2, 9], spread: Math.PI * 2, jitter: 1, vz: [10, 26], gravity: -14, drag: .4, size: [2, 1], colors: ['#3fe08f', '#1f9a63', '#9affc8', '#effff6'], layer: 'high'});
  window.Particles.define('soulfire', {count: [2, 4], life: [.35, .75], speed: [2, 10], spread: Math.PI * 2, jitter: 2, vz: [22, 52], gravity: -20, drag: .3, size: [3, 1], colors: ['#effff6', '#9affc8', '#3fe08f', '#1f9a63', '#0d5f40'], layer: 'high'});
  window.Particles.define('hexflame', {count: [2, 3], life: [.35, .75], speed: [2, 12], spread: Math.PI * 2, jitter: 2, vz: [22, 56], gravity: -20, drag: .3, size: [3, 1], colors: ['#f6e6ff', '#dca6ff', '#b45cff', '#7a2fc0', '#3a1460'], layer: 'high'});
  window.Particles.define('soulspark', {count: [8, 12], life: [.15, .5], speed: [70, 260], spread: 1.6, vz: [10, 110], gravity: 260, drag: .12, size: [1, 1], colors: ['#ffffff', '#c8ffe2', '#5ff0a8', '#1f9a63'], layer: 'high', blend: 'lighter', streak: .02});
  window.Particles.define('drool', {count: [1, 2], life: [.3, .6], speed: [4, 22], spread: 1.4, jitter: 1, vz: [-4, 10], gravity: 170, drag: .3, size: [1, 1], colors: ['#e6c6d4', '#c0a0c8', '#8a5a9a'], layer: 'high'});
  // what stays on the ground after them for a while: slime, and small mushrooms
  const GOO = (() => { const P = [], put = (c, f) => { const v = document.createElement('canvas'); [v.width, v.height] = c; f(v.getContext('2d')); P.push(v); }; let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let n = 0; n < 5; n++) put([30, 18], g => { const B = []; for (let k = 0; k < 6; k++) B.push([9 + r() * 12, 6 + r() * 6, 2 + r() * 4]); for (const [o, c] of [[1.2, 'rgba(58,62,24,.55)'], [0, 'rgba(142,160,74,.8)'], [-1.6, 'rgba(183,200,106,.85)']]) { g.fillStyle = c; for (let y = 0; y < 18; y++) for (let x = 0; x < 30; x++) if (B.some(b => Math.hypot(x - b[0], (y - b[1]) * 1.6) < b[2] + o)) g.fillRect(x, y, 1, 1); } g.fillStyle = 'rgba(183,156,210,.9)'; for (let k = 0; k < 4; k++) { const b = B[k]; g.fillRect(Math.round(b[0] + r() * 2), Math.round(b[1]), 1, 1); } g.fillStyle = 'rgba(240,246,190,.9)'; g.fillRect(Math.round(B[0][0]) - 1, Math.round(B[0][1]) - 1, 2, 1); });
    for (let n = 0; n < 4; n++) put([12, 11], g => { const m = 2 + (n & 1); for (let k = 0; k < m; k++) { const x = 1 + k * 4 + (n === 2 ? 1 : 0), h = 3 + ((k * 5 + n * 3) % 4), y = 10 - h; g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x, 10, 4, 1); g.fillStyle = '#cfc6d8'; g.fillRect(x + 1, y + 1, 1, h - 1); g.fillStyle = '#8f86a0'; g.fillRect(x + 2, y + 1, 1, h - 1); g.fillStyle = '#5a3f80'; g.fillRect(x - 1 + (x < 1), y, 5, 1); g.fillStyle = '#7d5ea6'; g.fillRect(x, y - 1, 4, 1); g.fillStyle = '#a98bd0'; g.fillRect(x + 1, y - 1, 1, 1); } }); return P; })();
  function drawGoo(g, camX, camY, CW, CH) { for (const o of tikis.goo) { const c = GOO[o.shroom ? 5 + o.v % 4 : o.v % 5], x = Math.round(o.x - camX - c.width / 2), y = Math.round(o.y - camY - (o.shroom ? 10 : 9)); if (x < -30 || y < -20 || x > CW || y > CH) continue; const u = Math.min(1, o.t * 5), a = Math.min(1, (o.T - o.t) / 4); g.globalAlpha = Math.max(0, a); if (u < 1) { const w = Math.round(c.width * (o.shroom ? 1 : u)), h = Math.max(1, Math.round(c.height * u)); g.drawImage(c, 0, 0, c.width, c.height, x + ((c.width - w) >> 1), o.shroom ? y + c.height - h : y + ((c.height - h) >> 1), w, h); } else g.drawImage(c, x, y); } g.globalAlpha = 1; }
  /** the shaman's sign on the ground: a ring of marks that turns, and a star in it */
  function drawSigils(g, camX, camY, CW, CH) { for (const h of tikis.sigils) { const u = Math.min(1, h.t / 0.3), x = h.x - camX, y = h.y - camY, R0 = h.r * u; if (x < -h.r || y < -h.r || x > CW + h.r || y > CH + h.r) continue; g.globalAlpha = 0.8 * Math.max(0, Math.min(1, (h.T - h.t) * 2.5)); const n = Math.round(h.r * 3.4); for (let k = 0; k < n; k++) { const a = k / n * 6.283 + h.t * 0.9, m = k % 11; g.fillStyle = m === 0 ? '#effff6' : '#3fe08f'; if (m < 8) g.fillRect(Math.round(x + Math.cos(a) * R0), Math.round(y + Math.sin(a) * R0 * 0.62), 1, 1); if (m === 3 || m === 4) g.fillRect(Math.round(x + Math.cos(a) * R0 * 0.8), Math.round(y + Math.sin(a) * R0 * 0.5), 1, 1); } if (h.r > 20) { g.fillStyle = '#1f9a63'; for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283 - h.t * 0.7, b = (k + 2) / 6 * 6.283 - h.t * 0.7, m = Math.ceil(R0 * 1.1); for (let e = 0; e < m; e++) { const v = e / m; g.fillRect(Math.round(x + (Math.cos(a) * (1 - v) + Math.cos(b) * v) * R0 * 0.76), Math.round(y + (Math.sin(a) * (1 - v) + Math.sin(b) * v) * R0 * 0.47), 1, 1); } } } } g.globalAlpha = 1; }
  const SAY = {zombiehit: 'meleepunch', swing: 'knifeswing', meleeslash: 'meleemachete', acid: 'smokehiss', steam: 'smokehiss', slide: 'mudstep', grassrun: 'grassstep', choke: 'wrap'}, HEADBIT = 1 << PBIT.head; let dimT = 0;
  const grit0 = (x, y) => groundDust(x, y) || ['#e8d5a0', '#cdb37a', '#a98e58'];
  function TIKIW() {
    const someone = (w, f) => { if (w && works.C.mine({w})) as(w, f); };
    return Object.assign(Object.create(KC), {
      HEAD: HEADBIT, bodies: () => opts.ragdolls, warm: () => cracks.warm(), host: () => NET.role !== 'client', snd: (k, o) => Snd.play(SAY[k] || k, o), known: () => {},
      say: m => { if (NET.role === 'server' || NET.role === 'client' && ['got', 'caught', 'struck', 'turned', 'free'].includes(m[1])) NET.tell('t5', m); },
      spores: (w, k) => someone(w, () => sporeIn(LIMBS[(Math.random() * 4) | 0], k)), scald: w => { someone(w, () => scorch('torso', 0.12)); later(0.05, () => { const f = () => someone(w, () => scorch(LIMBS[(Math.random() * 4) | 0], 0.18)); if (NET.role === 'client') NET.zed(f); else f(); }); },
      fear1: (w, t) => someone(w, () => { pl.fearT = Math.max(pl.fearT || 0, t); gun.sup = Math.min(1, gun.sup + 0.4); }), dim: (w, t) => { if (w === ME) { dimT = Math.max(dimT, t); senses.blink(0.7); senses.shock(0.2, 0); } },
      slow: (v, t, k) => works.C.slow(v, t, k), drag: (w, dx, dy) => someone(w, () => {          // (off his feet he's dragged as he lies, limbs and all)
        if (!pl.down || !prag.count) { move(pl, dx, dy); return; } if (pl.down.dead) return; const x = prag.x[3], y = prag.y[3]; let bx = dx, by = dy; if (!KC.free(x + dx, y + dy)) { if (KC.free(x + dx, y)) by = 0; else if (KC.free(x, y + dy)) bx = 0; else return; }
        const D = pl.down; D.still = 0; D.t = Math.min(D.t, 0.7); prag.state[0] = 1; prag.rest[0] = prag.age[0] = 0; for (let q = 0; q < 8; q++) { const k = q < 3 ? 1.12 : 0.95; prag.x[q] += bx * k; prag.y[q] += by * k; if (q > 3 && Math.random() < 0.05) { prag.px[q] = prag.x[q] - (Math.random() - 0.5) * 1.6; prag.pz[q] = prag.z[q] - Math.random() * 1.1; } else { prag.px[q] += bx * k; prag.py[q] += by * k; } } pl.x = prag.x[3]; pl.y = prag.y[3]; if (Math.random() < 0.18) { fx.emit('skid', pl.x, pl.y, {count: [2, 4], dir: Math.atan2(-dy, -dx), colors: grit0(pl.x, pl.y)}); if (Math.random() < 0.3) Snd.play(groundSound(pl.x, pl.y)[0], {x: pl.x, y: pl.y, vol: 0.6, rate: 0.6}); } }),
      /** pulled off his feet, toward (x, y); and let go: up again as soon as he can */
      tumble: (w, x, y) => someone(w, () => { if (pl.down || foeish(pl)) return; const dx = x - pl.x, dy = y - pl.y, l = Math.hypot(dx, dy) || 1; pl.downCd = 0; ragdollPlayer(pl.x - dx / l * 12, pl.y - dy / l * 12, 0.4); }), rise: w => someone(w, () => { const D = pl.down; if (D && !D.dead && !D.ko) { D.quick = true; D.stay = 0; D.t = Math.max(D.t, 0.95); } }),
      /** something hits somebody: a crack of light, bits in the colour of whoever did it */
      struckFx: (x, y, a, look, big) => { const L = {bile: ['#b7c86a', 'sporepuff'], hex: ['#dca6ff', 'hexflame'], frost: ['#c4f4ff', 'frost'], soul: ['#9affc8', 'soulspark'], wood: ['#ffe0a0', 0], steel: ['#ffe9a8', 'bsparks2'], claw: ['#ffd9b0', 'fleshbits']}[look] || ['#ffffff', 0]; slashes.push({kind: 'star', x, y: y - 14, t: 0, life: 0.17, r: big ? 26 : 15, n: big ? 11 : 8, col: L[0], seed: Math.random() * 6.28}); if (big) slashes.push({kind: 'ring', x, y: y - 2, t: 0, life: 0.24, r: 34, flat: true, col: L[0]}); if (L[1]) for (let q = 0; q < (big ? 3 : 1); q++) fx.emit(L[1], x, y, {z: 11 + q * 5, dir: a + (Math.random() - 0.5) * 0.9}); if (look === 'wood') fx.emit('chips', x, y, {z: 14, dir: a, colors: ['#a8743c', '#7a5028', '#d29a58'], count: [4, 7]}); fx.emit('impactpop', x, y, {z: 14}); if (big) flashLight(x, y, 70, 0.8, [1, 0.9, 0.7], 0.06); },
      flare: (x, y, z) => fx.emit('hexflame', x, y, {z}), lick: (x, y, a) => fx.emit('drool', x, y, {z: 15, dir: a}), rime: (x, y) => fx.emit('frost', x, y, {z: 1, dir: Math.random() * 6.283, count: [1, 1], speed: [2, 8]}), spark: (x, y, a) => fx.emit('bsparks', x, y, {z: 1, dir: a}), scuff: (x, y, a) => fx.emit('impactdust', x, y, {z: 1, dir: a, count: [2, 3], colors: grit0(x, y)}), crackle: (x, y, r) => cracks.burst(x, y, r),
      flashAt: (x, y, r, p, c, t) => { if (near01(x, y, 420)) flashLight(x, y, r, p, c, t); },
      /** a light of its own on one of them. Only by night, only where you can see it, and none at all on a weak computer */
      shine: (id, x, y, r, p, c) => { if (HOSTING) return; const L = kanGlow.get(id), off = x === undefined || eco || lightMode === 'day' || Math.abs(x - cam.x) > VW / 2 + r || Math.abs(y - cam.y) > VH / 2 + r; if (off) { if (L) { light.remove(L); kanGlow.delete(id); } return; } const o = {x: Math.round(x / 3) * 3, y: Math.round(y / 3) * 3, radius: r, color: c, power: p, flicker: 0, on: true}; if (!L || !light.lights.has(L)) kanGlow.set(id, light.add(o)); else if (L.x !== o.x || L.y !== o.y) light.set(L, o); },
      /** the shaman's fire goes off */
      orb: (x, y) => { const n = near01(x, y, 330); slashes.push({kind: 'ring', x, y, t: 0, life: 0.34, r: 52, flat: true, col: '#effff6'}, {kind: 'ring', x, y, t: -0.05, life: 0.38, r: 40, flat: true, col: '#3fe08f'}, {kind: 'star', x, y: y - 8, t: 0, life: 0.16, r: 34, n: 14, col: '#effff6', seed: Math.random() * 6.28}); for (let k = 0; k < 18; k++) { const a = k / 18 * 6.283; fx.emit('soulfire', x + Math.cos(a) * (4 + Math.random() * 16), y + Math.sin(a) * (3 + Math.random() * 10), {z: 2}); } fx.emit('soulspark', x, y, {z: 8, count: [26, 36], spread: 6.283}); for (let k = 0; k < 6; k++) fx.emit('impactdust', x, y, {z: 2, dir: k * 1.05, count: [3, 5], speed: [30, 80], colors: grit0(x, y)}); fx.emit('debris', x, y, {count: [8, 12]}); cracks.burst(x, y, 32); flashLight(x, y, 190, 2.4, [0.35, 1, 0.65], 0.32); Snd.play('explosionsmall', {x, y, vol: 1.5, rate: 1.2}); Snd.play('explosionenergy', {x, y, vol: 1, rate: 1.05}); Snd.play('explosionfire', {x, y, vol: 0.7, rate: 1.2, dur: 1.2}); if (n > 0) { cam.trauma = Math.min(1, cam.trauma + 0.8 * n); cam.thump = Math.max(cam.thump || 0, 5 * n); cam.thumpAt = performance.now(); } KC.hop(x, y, 60, 6); KC.shiver(x, y, 170, 0.7); },
      /** they go out with a bang */
      bang: (x, y, look) => { const H = {frost: ['#c4f4ff', '#7ddcf5', [0.6, 0.9, 1]], hex: ['#dca6ff', '#7a2fc0', [0.75, 0.4, 1]], soul: ['#9affc8', '#3fe08f', [0.35, 1, 0.65]], wood: ['#e9d3a4', '#a8743c', null], bile: ['#d8e08c', '#7d5ea6', null]}[look]; slashes.push({kind: 'ring', x, y, t: 0, life: 0.4, r: 44, flat: true, col: H[0]}, {kind: 'ring', x, y, t: -0.07, life: 0.4, r: 30, flat: true, col: H[1]}); if (H[2]) flashLight(x, y, 150, 1.5, H[2], 0.3); cam.trauma = Math.min(0.92, cam.trauma + 0.35 * near01(x, y, 220)); if (look === 'hex') for (let k = 0; k < 16; k++) fx.emit('hexflame', x + (Math.random() - 0.5) * 22, y + (Math.random() - 0.5) * 12, {z: 2 + Math.random() * 12}); if (look === 'soul') { for (let k = 0; k < 12; k++) fx.emit('soulfire', x + (Math.random() - 0.5) * 22, y + (Math.random() - 0.5) * 12, {z: 2}); fx.emit('soulspark', x, y, {z: 12, count: [14, 20], spread: 6.283}); } if (look === 'frost') { for (let k = 0; k < 3; k++) fx.emit('glassbits', x, y, {z: 10 + k * 8, dir: k * 2.1, count: [7, 10]}); Snd.play('glassbreak', {x, y, vol: 0.55, rate: 1.6}); } if (look === 'bile') { fx.emit('chips', x, y, {z: 26, dir: -1.57, spread: 6.283, speed: [40, 150], colors: ['#7d5ea6', '#a98bd0', '#cfc6d8', '#a9713c'], count: [18, 26]}); for (let k = 0; k < 6; k++) fx.emit('bile', x, y, {z: 14, dir: k * 1.05}); } },
      spotNear: (x, y, r0, r1) => { for (let q = 0; q < 24; q++) { const a = Math.random() * 6.283, r = r0 + Math.random() * (r1 - r0), X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r * 0.85; if (KC.free(X, Y) && open2(x, y, X, Y)) return [X, Y]; } return null; },
      /** something standing near there that he could be one more of: {key: its very picture, x, y: where he'd stand, in line with it}. go: he may walk over and stand beside it */
      shapeNear: (x, y, go, me) => {
        const L = [], room = (X, Y, p) => { const w = p.w / 2 - 3; for (const k of tikis.by.values()) if (k.uid !== me && k.still && tikis.shapes.get(k.uid) && Math.abs(horde.x[k.i] - X) < p.w / 2 + 14 && Math.abs(horde.y[k.i] - Y) < 28) return false; let clash = false; decorNear(X, Y - p.h / 2, 60, e => { if (!e.gone && e.B && e.B[0] < X + p.w / 2 - 2 && e.B[2] > X - p.w / 2 + 2 && e.y > Y - p.h * 0.7 && e.y - e.p.h * 0.7 < Y) clash = true; }); if (clash) return false; for (let q = -w; q <= w; q += Math.max(4, w)) if (!KC.free(X + q, Y - 3)) return false; const tx = Math.floor(X / TILE), ty = Math.floor((Y - 3) / TILE); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (doors.at(tx + i, ty + j)) return false; return true; };
        for (const r of [130, 260]) { decorNear(x, y, r, e => { const p = e.p; if (e.gone || e.out || !e.B || !p || e.up > 0 || p.wall || p.hang || p.small || p.flat || p.light || /fence|hedge|rail|gate|barrier|wire|wall|post|pole|sign|tape/.test(e.k) || p.w > 46 || p.w < 10 || p.h > 66 || p.h < 14 || !open2(x, y, e.x, e.B[3] + 5)) return; L.push(e); }); if (L.length) break; }
        L.sort(() => Math.random() - 0.5); if (!go) L.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y) + (Math.random() - 0.5) * 50);
        const foot = e => '|' + Math.round(e.B[0] - e.x) + '|' + Math.round(e.B[2] - e.x), picKey = e => { const P = PROPK(), k = e.r ? e.k + '@' + e.r : e.k; return e.v && P[k + '~' + e.v] ? k + '~' + e.v : P[k] ? k : e.k; };
        if (go) for (const e of L) { const st = Math.max(TILE, Math.ceil((e.B[2] - e.B[0]) / TILE) * TILE), T = []; for (const n of [1, -1, 2, -2]) T.push([e.x + n * st, e.y]); { const v = Math.ceil(e.p.h * 0.75 / TILE + 0.5) * TILE; T.push([e.x, e.y + v], [e.x, e.y - v]); } for (const [X, Y] of T) if (room(X, Y, e.p) && open2(x, y, X, Y - 3) && !folk.some(w => w.vit.hp > 0 && Math.hypot(w.x - X, w.y - Y) < 70)) return {key: picKey(e) + foot(e), x: X, y: Y}; }
        for (const e of L) { const X = e.x + Math.round((x - e.x) / TILE) * TILE, Y = e.y + Math.round((y - e.y) / TILE) * TILE; for (const [a, b] of [[0, 0], [TILE, 0], [-TILE, 0], [0, TILE], [0, -TILE]]) if (Math.hypot(X + a - x, Y + b - y) < 22 && room(X + a, Y + b, e.p) && open2(x, y, X + a, Y + b - 3)) return {key: picKey(e) + foot(e), x: X + a, y: Y + b}; }
        // no gap beside any of them: anywhere near with room for it
        for (let q = 0; L.length && q < 140; q++) { const e = L[q % L.length], a = Math.random() * 6.283, r = (go ? 30 + q * 2.4 : 4 + q * 0.4), X = Math.round((x + Math.cos(a) * r - 8) / TILE) * TILE + 8, Y = Math.round((y + Math.sin(a) * r) / TILE) * TILE - 1; if ((go || Math.hypot(X - x, Y - y) < 30) && room(X, Y, e.p) && (open2(x, y, X, Y - 3) || go && horde.canStand(X, Y))) return {key: picKey(e) + foot(e), x: X, y: Y}; }
        return L.length ? {key: picKey(L[L.length - 1]) + foot(L[L.length - 1]), x, y} : null;
      },
      standUp: (x, y) => { let X = x, Y = y; for (let q = 0; q < 20 && !KC.free(X, Y); q++) { const a = q * 2.4, r = 4 + q * 1.6; X = x + Math.cos(a) * r; Y = y + Math.sin(a) * r * 0.8; } if (!KC.free(X, Y)) return -1; const i = horde.spawnAt(X, Y); if (i >= 0) { horde.x[i] = X; horde.y[i] = Y; } return i; },
      /** the body that lay there is the one that got up */
      noBody: (x, y) => { let b = -1, bd = 60; for (let r = 0; r < rag.count; r++) { if (downed.has(rag.tag[r]) || rag.variant[r] >= 100) continue; const d = Math.hypot(rag.x[r * 8 + 3] - x, rag.groundY(r) - y); if (d < bd) { bd = d; b = r; } } if (b >= 0) rag.remove(b); },
      markFor: (w, x, y, team) => { let b = null, bd = 180; for (let j = 0; j < horde.count; j++) if (horde.alive[j] && !horde.kind[j] && horde.team[j] === team) { const d = Math.hypot(horde.x[j] - x, horde.y[j] - y); if (d > 44 && d < bd && open2(x, y, horde.x[j], horde.y[j])) { bd = d; b = [horde.x[j], horde.y[j]]; } } if (b && Math.random() < 0.6) return b; let wd = 1e9, wa = Math.random() * 6.283; for (let q = 0; q < 16; q++) { const a = q / 16 * 6.283, l = KC.wallAhead(x, y, Math.cos(a), Math.sin(a), 190); if (l > 34 && l < wd) { wd = l; wa = a; } } return [x + Math.cos(wa) * Math.min(180, wd), y + Math.sin(wa) * Math.min(180, wd)]; },
      spew: (x, y, a) => fx.emit('bile', x, y, {z: 24, dir: a}), puff: (x, y, z, n) => fx.emit('sporepuff', x, y, {z, count: [n, n + (n >> 1)], ...(n > 4 ? {speed: [10, 60]} : 0)}), wisp: (x, y, z) => fx.emit('hexwisp', x, y, {z}), frost: (x, y, a) => fx.emit('frost', x, y, {z: 22, dir: a}), frostPuff: (x, y) => { for (let k = 0; k < 8; k++) fx.emit('frost', x, y, {z: 6 + k * 4, dir: k / 8 * 6.283, speed: [10, 44]}); },
      sprout: (x, y) => { fx.emit('impactdust', x, y, {z: 1, dir: -1.57, count: [2, 4], colors: grit0(x, y)}); fx.emit('chips', x, y, {z: 2, dir: -1.57, colors: ['#7d5ea6', '#a98bd0', '#cfc6d8', '#a9713c'], count: [2, 4]}); }, lamp: (x, y) => { if (HOSTING || lightMode === 'day') return false; const s = light.sample(x, y); return s && s[0] + s[1] + s[2] > 2.1; },
      splinters: (x, y, n) => fx.emit('chips', x, y, {z: 16, dir: Math.random() * 6.283, spread: 6.283, colors: ['#a8743c', '#7a5028', '#56341f', '#d29a58'], count: [n, n + (n >> 1)], ...(n > 6 ? {speed: [50, 190]} : 0)}), soul: (x, y, z) => fx.emit('soul', x, y, {z}), flame: (x, y) => fx.emit('soulfire', x, y, {z: 1}), halo: (x, y, r) => { slashes.push({kind: 'ring', x, y, t: 0, life: 0.6, r, flat: true, col: '#9affc8'}, {kind: 'ring', x, y, t: -0.1, life: 0.6, r: r * 0.7, flat: true, col: '#3fe08f'}); flashLight(x, y, 170, 1.4, [0.35, 1, 0.65], 0.4); }, blaze: (x, y) => { Snd.play('explosionfire', {x, y, vol: 0.7, rate: 1.3, dur: 1.2}); for (let k = 0; k < 12; k++) fx.emit('soulfire', x + (Math.random() - 0.5) * 20, y + (Math.random() - 0.5) * 12, {z: 3}); slashes.push({kind: 'ring', x, y, t: 0, life: 0.25, r: 24, flat: true, col: '#9affc8'}); flashLight(x, y, 130, 1.6, [0.35, 1, 0.65], 0.35); cam.trauma = Math.min(0.9, cam.trauma + 0.2 * near01(x, y, 140)); },
      broke: (x, y) => { slashes.push({kind: 'star', x, y: y - 16, t: 0, life: 0.2, r: 16, n: 8, col: '#ffe9a8', seed: Math.random() * 6.28}); Snd.play('meleecrush', {x, y, vol: 0.8, rate: 1.2, merge: 0.05}); },
      hexed: (x, y) => { slashes.push({kind: 'ring', x, y, t: 0, life: 0.35, r: 34, flat: true, col: '#dca6ff'}, {kind: 'ring', x, y, t: -0.06, life: 0.35, r: 24, flat: true, col: '#7a2fc0'}); for (let k = 0; k < 26; k++) fx.emit('hexwisp', x + (Math.random() - 0.5) * 48, y + (Math.random() - 0.5) * 30, {z: Math.random() * 10, vz: [30, 90]}); for (let k = 0; k < 20; k++) { const a = k / 20 * 6.283, q = 6 + Math.random() * 22; fx.emit('hexflame', x + Math.cos(a) * q, y + Math.sin(a) * q * 0.7, {z: 1}); } flashLight(x, y, 150, 1.8, [0.72, 0.4, 1], 0.3); Snd.play('explosionenergy', {x, y, vol: 0.9, rate: 0.7}); Snd.play('explosionsmall', {x, y, vol: 0.7, rate: 0.9}); cracks.burst(x, y, 32); cam.trauma = Math.min(0.92, cam.trauma + 0.6 * near01(x, y, 240)); },
      gas: (x, y) => { boom.cloud(x, y, 34, 7, 'gas'); Snd.play('smokehiss', {x, y, vol: 0.8, rate: 0.8}); }, pod: (x, y) => { boom.cloud(x, y, 26, 5.5, 'gas'); Snd.play('smokehiss', {x, y, vol: 0.6}); },
    });
  }
  const tikis = new window.Tikis(TIKIW(), kans.kinds); horde.beast = (i, dt, P, d) => tikis.think(i, dt, P, d); horde.onKind = (i, k) => k === 1 ? kans.make(i) : tikis.make(i, k); horde.onNotice = i => noticed(i); horde.onFall = (i, whole) => { fell(i); return tikis.falls(i, whole); };
  // ---- how they're drawn: like the Kan Tiki, one picture at a time into the atlas. How much there is to see of one: that share of its pixels
  const seeStep = q => q.see >= 0.88 ? 8 : q.see > 0.62 ? 6 : q.see > 0.37 ? 4 : q.see > 0.18 ? 2 : 1;
  /** a mimic that hasn't moved yet: nothing shows it up, no sight and no goggles */
  const posing = i => horde.kind[i] === 7 && tikis.of(i).still;
  const shapePic = s => PROPK()[String(s || '').split('|')[0]] || PROPK()['tiki-statue'];
  /** the same shade at its foot as everything has that stands on the ground (floorart.js) */
  function shapeShade(g, camX, camY) { for (const k of tikis.by.values()) { if (k.kind !== 7 || !k.still) continue; const s = String(tikis.shapes.get(k.uid) || '').split('|'); if (s.length < 3) continue; const x0 = Math.round(k.x + +s[1]) - camX, w = +s[2] - +s[1], y = Math.round(k.y) - camY; g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x0 + 1, y - 4, w - 1, 5); g.fillRect(x0 - 1, y - 3, w + 3, 3); } }
  /** its picture, and for a ghost the one with only so many of its dots */
  const tikiPic = q => { const n = q.kind === 'ghost' ? seeStep(q) : 8, F = TKA.at[n < 8 ? 'ghost' + n : q.kind][q.view][q.anim]; return F[Math.min(F.length - 1, q.f)]; };
  /** what the half infected one has in its hand: which way it points for what it's doing */
  function halfArm(q) { const t = q.t, side = q.flip ? -1 : 1; let th = q.view === 'd' ? 1.9 : q.view === 'u' ? -1.2 : 0.9; const wind = {swing: 0.66, chop: 1, thrust: 0.7}[q.act]; if (wind) { const b = {d: 1.57, s: 0.1, u: -1.57}[q.view]; th = t < wind - 0.06 ? (q.act === 'thrust' ? b : b - 2.3 * Math.min(1, t / 0.25)) : t < wind + 0.1 ? (q.act === 'thrust' ? b : b + 0.6) : t < wind + 0.45 ? b + (q.act === 'thrust' ? 0 : 1) : th; } return side > 0 ? th : Math.PI - th; }
  function drawTikiGL(r, q, x, y, cxf, cyf, d, L) {
    if (q.still && AT.props) { const p = shapePic(q.shape); r.sprite(Math.round(x - p.w / 2) - cxf, Math.round(y) - p.h + 1 - cyf, p.w, p.h, AT.props[0] + p.x, AT.props[1] + p.y, d, null, L); return; }
    if (!AT.tikiY) return; const a = tikiPic(q), k = q.tint || 1, z = q.z || 0, M = k === 1 ? L : (L || [1, 1, 1]).map(v => v * k);
    r[q.flip ? 'mirror' : 'sprite'](x + (q.flip ? -a[4] - a[2] : a[4]) - cxf, y - z + a[5] - cyf, a[2], a[3], a[0], AT.tikiY + a[1], d, q.flip ? M : null, M); if (!q.arm || a[6] === undefined || q.anim === 'die') return;
    const row = ITEM_ROW[q.arm]; if (row === undefined) return; const th = halfArm(q), ai = ((Math.round(th / 6.283 * GA) % GA) + GA) % GA, o = (row * GA * 2 + ai) * 4, gb = S.items.gbox, reach = S.items.gsize[row * 2] * 0.32, hx = x + (q.flip ? -a[6] : a[6]) + Math.cos(th) * reach, hy = y - z + a[7] + Math.sin(th) * reach; if (gb[o + 2] > gb[o]) r.sprite(hx - cxf - GC / 2 + gb[o], hy - cyf - GC / 2 + gb[o + 1], gb[o + 2] - gb[o], gb[o + 3] - gb[o + 1], ai * GC + gb[o] + itemU(row), itemV(row) + gb[o + 1], d + (a[8] && q.view !== 'u' ? 0.0006 : -0.0006), null, M);
  }
  function drawTikiCell(g, q, x, y, camX, camY) { if (q.still && PROPG) { const p = shapePic(q.shape); g.drawImage(PROPG, p.x, p.y, p.w, p.h, Math.round(x - p.w / 2 - camX), Math.round(y) - p.h + 1 - camY, p.w, p.h); return; } if (!TKIMG.complete) return; const a = tikiPic(q), X = Math.round(x + (q.flip ? -a[4] - a[2] : a[4]) - camX), Y = Math.round(y - (q.z || 0) + a[5] - camY); if (q.flip) { g.save(); g.translate(X + a[2], Y); g.scale(-1, 1); g.drawImage(TKIMG, a[0], a[1], a[2], a[3], 0, 0, a[2], a[3]); g.restore(); } else g.drawImage(TKIMG, a[0], a[1], a[2], a[3], X, Y, a[2], a[3]); }
  const FAKE = f => ({kind: 'ghost', view: Math.abs(Math.cos(f.a)) > 0.7 ? 's' : Math.sin(f.a) > 0 ? 'd' : 'u', flip: Math.cos(f.a) < -0.7, anim: 'idle', f: Math.floor(f.ph) % 4, tint: 1, see: Math.min(0.9, f.t * 2), z: 0});
  /** what lies on the ground: the marks of a hex about to go off */
  function drawHexes(g, camX, camY) { for (const h of tikis.hexes) { const u = Math.min(1, h.t / h.T), x = h.x - camX, y = h.y - camY; if (h.off) continue; g.globalAlpha = 0.25 + 0.6 * u; for (const [R0, n, c] of [[30, 90, '#b45cff'], [30 * u, 60, '#dca6ff']]) { g.fillStyle = c; for (let k = 0; k < n; k++) { const a = k / n * 6.283 + h.t * (R0 === 30 ? 1.5 : -3); if (R0 === 30 && k % 9 > 5) continue; g.fillRect(Math.round(x + Math.cos(a) * R0), Math.round(y + Math.sin(a) * R0 * 0.7), 1, 1); } } g.fillStyle = '#7a2fc0'; for (let k = 0; k < 5; k++) for (let e = 0; e < 26; e++) { const a = k / 5 * 6.283 + h.t, b = (k + 2) / 5 * 6.283 + h.t, v = e / 26; g.fillRect(Math.round(x + (Math.cos(a) * (1 - v) + Math.cos(b) * v) * 24), Math.round(y + (Math.sin(a) * (1 - v) + Math.sin(b) * v) * 17), 1, 1); } g.globalAlpha = 1; } }
  const ABC = Object.fromEntries('A25755 B65656 C34443 D65556 E74647 F74644 G34553 H55755 I72227 J11152 K55655 L44447 M57755 N65555 O25552 P65644 Q25563 R65655 S34216 T72222 U55557 V55552 W55775 X55255 Y55222 Z71247'.split(' ').map(s => [s[0], [...s.slice(1)].map(Number)]));
  /** tongues, and what's in the air; and the bar over whoever is being choked: he can pull himself free */
  function drawTongues(g, camX, camY) {
    for (const k of tikis.by.values()) {
      if (k.kind !== 5 || !(k.tip > 3) || k.act !== 'tongue' && k.act !== 'choke' && k.act !== 'lash') continue; const i = k.i, a = k.act === 'lash' ? k.a + (k.sweep || 0) : k.a, f = horde.face[i], x0 = k.x + (f === 1 ? -11 : f === 2 ? 11 : 0) - camX, y0 = k.y - (f === 0 ? 14 : f === 3 ? 22 : 17) - camY, w = k.act === 'choke' ? k.got || k.who : null, x1 = w ? w.x - camX : k.x + Math.cos(a) * k.tip - camX, y1 = w ? w.y - (w.down ? 5 : 16) - camY : k.y + Math.sin(a) * k.tip - 14 - camY, l = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(l), nx = -(y1 - y0) / (l || 1), ny = (x1 - x0) / (l || 1);
      for (const [o, c, wd] of [[0, '#4a0f22', 4], [0, '#8a2440', 3], [-0.6, '#e0748a', 1]]) { g.fillStyle = c; for (let q = 0; q <= n; q++) { const u = q / n, s = Math.sin(u * 9 + k.t * (w ? 16 : 24)) * (w ? 1.6 : 3) * Math.sin(u * Math.PI), W = Math.max(1, Math.round(wd * (1 - 0.35 * u))); g.fillRect(Math.round(x0 + (x1 - x0) * u + nx * (s + o)) - (W >> 1), Math.round(y0 + (y1 - y0) * u + ny * (s + o)) - (W >> 1), W, W); } }
      if (w) { g.fillStyle = '#4a0f22'; g.fillRect(Math.round(x1) - 5, Math.round(y1) - 1, 11, 5); g.fillStyle = '#c0405c'; g.fillRect(Math.round(x1) - 4, Math.round(y1), 9, 1); g.fillRect(Math.round(x1) - 4, Math.round(y1) + 2, 9, 1); }
    }
    for (const f of tikis.air) if (f.bolt && f.x !== undefined) { const x = Math.round(f.x - camX), y = Math.round(f.y - f.z - camY); for (let q = 5; q > 0; q--) { const X = Math.round(f.x - f.dx * q * 5 - camX + Math.sin(f.t * 30 + q * 1.7) * q * 0.5), Y = Math.round(f.y - f.dy * q * 5 - f.z - camY), r = 5 - q * 0.8; g.fillStyle = q > 3 ? '#0d5f40' : q > 1 ? '#1f9a63' : '#3fe08f'; for (let j = -Math.round(r); j <= r; j++) { const w = Math.round(Math.sqrt(Math.max(0, r * r - j * j))); g.fillRect(X - w, Y + j, w * 2 + 1, 1); } } for (const [c, r] of [['#0d5f40', 7 + Math.round(Math.sin(f.t * 40))], ['#1f9a63', 6], ['#3fe08f', 5], ['#effff6', 3]]) { g.fillStyle = c; for (let j = -r; j <= r; j++) { const w = Math.round(Math.sqrt(r * r - j * j)); g.fillRect(x - w, y + j, w * 2 + 1, 1); } } }
    for (const f of tikis.air) if (f.pod && f.x !== undefined) { const x = Math.round(f.x - camX), y = Math.round(f.y - f.z - camY); for (const [c, r] of [['#2f2440', 5], ['#7d5ea6', 4], ['#a98bd0', 2]]) { g.fillStyle = c; for (let j = -r; j <= r; j++) { const w = Math.round(Math.sqrt(r * r - j * j)); g.fillRect(x - w - (r === 2 ? 1 : 0), y + j - (r === 2 ? 1 : 0), w * 2 + 1, 1); } } }
    const Q = ME.choke; if (Q && Q.k.got === ME) { const p = Q.show > 0 ? 1 : 0, x = Math.round(ME.x - camX), y = Math.round(ME.y - camY) - 50, w = 30; g.fillStyle = '#000'; g.fillRect(x - w / 2 - 1, y - 1, w + 2, 5); g.fillStyle = Q.n > 0.7 ? '#9be07a' : '#ffffff'; g.fillRect(x - w / 2, y, Math.round(w * Math.min(1, Q.n)), 3); g.fillStyle = '#000'; g.fillRect(x - 5, y - 13 + p, 11, 11); g.fillStyle = p ? '#ffd45c' : '#f2b33d'; g.fillRect(x - 4, y - 12 + p, 9, 9); const L = ABC[String(window.Keys && window.Keys.label('e') || 'E')[0].toUpperCase()] || ABC.E; g.fillStyle = '#04141c'; for (let j = 0; j < 5; j++) for (let b = 0; b < 3; b++) if (L[j] >> (2 - b) & 1) g.fillRect(x - 1 + b, y - 10 + j + p, 1, 1); }
  }
  /** a special one, as told by the server */
  const kindIn = (uid, kind, tough) => { if (kind === 9) { kans.scraps.add(uid); kind = 1; } if (kind === 10) { kans.bosses.add(uid); kind = 1; bossArt(); } if (tough) horde.toughBy.set(uid, tough); kans.kinds.set(uid, kind); const i = hb._index(uid); if (i >= 0 && !horde.kind[i]) { horde.kind[i] = kind; if (kind === 1) kans.make(i); else tikis.make(i, kind); if (tough) horde.tough[i] = tough; } };
  // ---- how he's drawn: his pictures go into the atlas one by one, when they're first needed
  const KANA = window.KANART, KANIMG = KANA ? (() => { const i = new Image(); i.src = KANA.img; return i; })() : null; let kanCv = null;
  /** the Scrap Tiki has pictures of his own, fetched when the first of them turns up */
  const SCRA = window.SCRAPART; let SCRIMG = null, BOSIMG = null; /** BASZÓ TIKI's are in a file of their own, fetched when it gets serious */
  const bossArt = () => { if (HOSTING || BOSIMG) return; BOSIMG = new Image(); if (window.BOSSART) { BOSIMG.src = window.BOSSART.img; return; } const e = document.createElement('script'); e.src = 'bossart.js'; e.onload = () => { BOSIMG.src = window.BOSSART.img; }; document.head.append(e); };
  /** the same pictures as he is at first (of stone, nothing on him burns) and at last (the fire gone cold): made out of the burning ones, once */
  let BOSLOOK = null; const bossLook = n => {
    if (!BOSLOOK) { const w = BOSIMG.naturalWidth, h = BOSIMG.naturalHeight, mk = f => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(BOSIMG, 0, 0); const D = g.getImageData(0, 0, w, h), d = D.data, seen = new Map(); for (let q = 0; q < d.length; q += 4) { if (!d[q + 3]) continue; const k = d[q] << 16 | d[q + 1] << 8 | d[q + 2]; let v = seen.get(k); if (v === undefined) { const o = f(d[q], d[q + 1], d[q + 2]).map(z => Math.max(0, Math.min(255, Math.round(z)))); v = o[0] << 16 | o[1] << 8 | o[2]; seen.set(k, v); } d[q] = v >> 16; d[q + 1] = v >> 8 & 255; d[q + 2] = v & 255; } g.putImageData(D, 0, 0); c.complete = true; c.naturalWidth = w; return c; };
      const lum = (r, g, b) => 0.35 * r + 0.5 * g + 0.15 * b, warm = (r, g, b) => r - b > 70 && r > 120;
      BOSLOOK = [mk((r, g, b) => { const l = lum(r, g, b); if (warm(r, g, b) && g / r > 0.66) return [r * 0.86, g * 0.84, b * 0.9 + 14]; if (warm(r, g, b)) return [l * 0.72 + 8, l * 0.78 + 12, l * 0.62 + 6]; return [l * 1.3 + 4, l * 1.28 + 4, l * 1.12 + 2]; }), BOSIMG, mk((r, g, b) => { if (warm(r, g, b)) { const u = g / r; return [255 * Math.max(0, u - 0.42) * 1.35, 70 + 255 * Math.max(0, u - 0.1) * 0.85, 200 + 55 * u]; } const l = lum(r, g, b); return [l * 0.62, l * 0.66, l * 1.25 + 8]; })]; }
    return BOSLOOK[n]; };
  const kanArt = q => { if (q.boss) { bossArt(); return window.BOSSART && BOSIMG.complete && BOSIMG.naturalWidth ? window.BOSSART : KANA; } if (!q.scrap || !SCRA) return KANA; if (!SCRIMG) { SCRIMG = new Image(); SCRIMG.src = SCRA.img; } return SCRA; }, kanImg = q => q.boss && kanArt(q) !== KANA ? bossLook(q.hurt) : q.scrap && SCRA ? (kanArt(q), SCRIMG) : KANIMG;
  function kanSlot(key, a, im) {
    let q = AT.kan.by.get(key); if (!q) { const S1 = AT.kan; q = S1.L.find(e => !e.key); if (!q) { q = S1.L.reduce((m, e) => e.used < m.used ? e : m); S1.by.delete(q.key); } q.key = key; S1.by.set(key, q); kanCv = kanCv || document.createElement('canvas'); kanCv.width = S1.w; kanCv.height = S1.h; const g = kanCv.getContext('2d'); g.drawImage(im, a[0], a[1], a[2], a[3], 0, 0, a[2], a[3]); glr.updateAtlas(q.x, q.y, kanCv); }
    q.used = ++slotT; return q;
  }
  const kanPic = q => { const A = kanArt(q).at[q.hurt + q.view], F = A[q.anim] || A[q.anim === 'whirl' ? 'punch' : 'roar'] || A.idle; return F[Math.min(F.length - 1, q.f)]; };
  /** his picture at (x, y): put(u or image, ...) */
  function drawKanGL(r, q, x, y, cxf, cyf, d, L) { const im = kanImg(q); if (!im || !im.complete || !im.naturalWidth || !AT.kan) return; const a = kanPic(q); if (q.sink > 0 && Math.min(a[3], 5 - q.sink - a[5]) < 2) return; if (q.sink > 0 || a[2] > AT.kan.w || a[3] > AT.kan.h) { bigGL(r, q, a, im, x - cxf, y - cyf, d, L); return; } const s = kanSlot((q.boss && kanArt(q) !== KANA ? 'b' : '') + (q.scrap ? 's' : '') + q.hurt + q.view + q.anim + q.f, a, im), k = q.tint || 1, W = q.warn || 0, M = W ? (L || [1, 1, 1]).map((v, n) => Math.max(v, 0.85) * (1 + [2.6, 2.3, 1.5][n] * W)) : k === 1 ? L : (L || [1, 1, 1]).map(v => v * k); r[q.flip ? 'mirror' : 'sprite'](x + (q.flip ? -a[4] - a[2] : a[4]) - cxf, y + a[5] - cyf, a[2], a[3], s.x, s.y, d, q.flip ? M : null, M); }
  /** bigger than a slot of the atlas: cut into as many as it takes */
  function bigGL(r, q, a, im, x, y, d, L) { const W1 = AT.kan.w, H1 = AT.kan.h, k = q.tint || 1, W = q.warn || 0, B = (L || [1, 1, 1]).map(v => q.boss ? Math.max(v, q.hurt > 1 ? 0.85 : 0.42) : v), M = W ? B.map((v, n) => Math.max(v, 0.85) * (1 + [2.6, 2.3, 1.5][n] * W)) : B.map(v => v * k); const sk = q.sink || 0, cut = sk ? Math.min(a[3], 5 - sk - a[5]) : a[3]; for (let j = 0; j < a[3] && j < cut; j += H1) for (let i = 0; i < a[2]; i += W1) { const w = Math.min(W1, a[2] - i), h = Math.min(H1, a[3] - j), s = kanSlot('B' + (q.boss ? q.hurt : '') + a[0] + ',' + a[1] + ',' + i + ',' + j, [a[0] + i, a[1] + j, w, h], im), X = q.flip ? -a[4] - i - w : a[4] + i; r[q.flip ? 'mirror' : 'sprite'](x + X, y + a[5] + j + sk, w, Math.min(h, cut - j), s.x, s.y, d, q.flip ? M : null, M); } }
  /** one of hatredview.js's: bigger than a slot of the atlas, he's cut into as many as it takes. What burns on him burns in the dark too */
  function drawMonsterGL(r, o, cxf, cyf, d, L) {
    const V = gv && gv.art; if (!V || !V.glow.ok || !AT.kan) return; const A = V.art.at[o.k === 'hatred' ? 'h' + (V.art.at['h' + o.v] && V.art.at['h' + o.v][o.a] ? o.v : 'd') : o.skin + (V.art.at[o.skin + o.v] && V.art.at[o.skin + o.v][o.a] ? o.v : 'd')]?.[o.a]; if (!A) return; const a = A[Math.min(A.length - 1, o.f)], big = o.k === 'hatred', W1 = AT.kan.w, H1 = AT.kan.h, x = o.x - cxf, y = o.y - (o.z || 0) - cyf, one = [1, 1, 1];
    for (const pass of big ? [0] : [0, 1]) for (let j = 0; j < a[3]; j += H1) for (let i = 0; i < a[2]; i += W1) { const w = Math.min(W1, a[2] - i), h = Math.min(H1, a[3] - j), s = kanSlot('m' + pass + a[0] + ',' + a[1] + ',' + i + ',' + j, [a[0] + i, a[1] + j, w, h], pass ? V.glow : V.img), X = o.flip ? -a[4] - i - w : a[4] + i, M = o.tint || (pass ? one : big ? L ? L.map(q => Math.max(q, 0.5)) : one : L || one); r[o.flip ? 'mirror' : 'sprite'](x + X, y + a[5] + j, w, h, s.x, s.y, d - pass * 0.0004, o.flip ? M : null, M); }
  }
  function drawMonsterCell(g, o, camX, camY) { const V = gv && gv.art; if (!V || !V.glow.ok) return; const A = V.art.at[o.k === 'hatred' ? 'hd' : o.skin + o.v][o.a] || V.art.at[o.k === 'hatred' ? 'hd' : o.skin + 'd'][o.a]; if (!A) return; const a = A[Math.min(A.length - 1, o.f)]; g.save(); g.translate(Math.round(o.x - camX), Math.round(o.y - (o.z || 0) - camY)); if (o.flip) g.scale(-1, 1); g.drawImage(V.img, a[0], a[1], a[2], a[3], a[4], a[5], a[2], a[3]); g.restore(); }
  function drawKanCell(g, q, x, y, camX, camY) { const KANIMG = kanImg(q); if (!KANIMG || !KANIMG.complete) return; const a = kanPic(q), X = Math.round(x + (q.flip ? -a[4] - a[2] : a[4]) - camX), Y = Math.round(y + a[5] - camY); if (q.flip) { g.save(); g.translate(X + a[2], Y); g.scale(-1, 1); g.drawImage(KANIMG, a[0], a[1], a[2], a[3], 0, 0, a[2], a[3]); g.restore(); } else g.drawImage(KANIMG, a[0], a[1], a[2], a[3], X, Y, a[2], a[3]); if (q.warn && !q.flip) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.7 * q.warn; g.drawImage(KANIMG, a[0], a[1], a[2], a[3], X, Y, a[2], a[3]); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; } }
  /** how he looks just now, and lit up when it's time for you to parry him */
  const kanLook = i => { const q = kans.look(i); if (!(ME.down) && ME.vit.hp > 0 && horde.team[i] !== ME.team) q.warn = kans.warn(i, ME.x, ME.y); return q; };
  const kanCorpse = c => ({scrap: c.scrap, boss: c.boss, hurt: 2, view: c.view, flip: c.flip, anim: 'die', f: 8});
  /** furniture he holds up or has thrown: cb(picture, x, y (its middle), foot) */
  function kanThings(cb) { for (const k of kans.by.values()) if (k.got && k.got.k) cb(k.got.k, k.x, k.y - 8 - (k.got.z || 0) - k.got.k.h / 3, k.y + 1); for (const f of kans.air) if (f.k) { const T = [f.k, picTurned(f.k, 1), f.k, picTurned(f.k, 3)]; cb(T[Math.floor(f.t * 11) & 3] || f.k, f.x, f.y - f.z, f.y + 1); } }
  const picTurned = (p, r) => { const k = p.k.split('@')[0]; return PROPK()[k + '@' + r] || p; };
  // ---- with others in the world: whoever puts something up, breaks it or steps into it does so at once, and the others are told the same (sync.js). What it holds comes out on the server
  const workState = p => ({h: Math.round(p.hp * 10) / 10, s: p.st, f: p.left, b: p.bomb || 0, e: p.bombEnd || 0, z: p.wait > 0 ? Math.round(p.wait * 10) / 10 : 0, q: p.lit > 0 ? p.lit : 0, ...(p.veil !== undefined ? {v: p.veil} : 0), ...(p.st === 'on' && p.howl ? {o: Math.round(p.howl)} : 0)}), workOut = p => ({i: p.id, k: p.k, x: p.x, y: p.y, u: p.up ? 1 : 0, tx: p.tx, ty: p.ty, a: p.a, l: p.lift, w: p.win ? [p.win.tx, p.win.ty] : 0, d: p.door ? doorKey(p.door) : 0, sd: p.side || 0, ...(p.map ? {m: 1} : 0), ...(p.max !== p.D.hp ? {mx: p.max} : 0), ...(p.ch ? {c: p.ch} : 0), ...workState(p)});
  function workSet(p, q) { p.hp = q.h; p.st = q.s; if (q.f !== undefined) p.left = q.f; p.bomb = q.b || null; if (q.v !== undefined) p.veil = q.v; if (q.o) p.howl = q.o; p.bombEnd = q.e; p.wait = q.z; if (q.q && !(p.lit > 0)) works._boomNow(p, q.q); if (q.s === 'set') works.letGo(p); works.ver++; }
  /** what you build is better than what others build: how much it holds, what its traps and guns can do (p.ch: letters, everybody is told) */
  function workMine(p) { p.mine = true; if (p.k === 'sentry') { const L = works.list.filter(q => q.k === 'sentry' && q.mine && q !== p && !q.dead); if (L.length >= (cf(ME, 'stwin') ? 3 : 2)) works.done(L[0], 'apart', ME); } if (p.D.prop || p.D.liquid) return; const b = cv(ME).built * (p.k === 'sentry' && cf(ME, 'sshell') ? 2 : 1); if (b !== 1) { p.max = Math.round(p.max * b); p.hp = p.max; } p.ch = ['traps', 'sbox', 'sfar', 'sfast', 'shot', 'stwin'].map((q, i) => cf(ME, q) ? 'tbrfhw'[i] : '').join(''); if (p.ch.includes('b') && p.D.left && p.k === 'sentry') { p.big = 2; p.left = p.D.left * 2; } }
  const WK = {quiet: false}; { const W0 = {}; for (const k of ['place', 'hurt', 'trip', 'done', 'undo', '_ignite']) W0[k] = works[k].bind(works); const alone = () => !NET.role || NET.replay || WK.quiet, r2 = v => Math.round(v * 100) / 100;
    const hush = f => { const was = WK.quiet; WK.quiet = true; try { return f(); } finally { WK.quiet = was; } }; WK.hush = hush;
    works.place = (k, s, by) => { const p = W0.place(k, s, by); if (by === ME && !NET.replay && !s.map && !p.isDoor && p.D) workMine(p); if (BD.DEFS[k].isDoor) p.mk = {k, u: s.up ? 1 : 0, tx: s.tx, ty: s.ty, x: s.x, y: s.y, bx: by ? r2(by.x) : s.x, by: by ? r2(by.y) : s.y + 9}; if (!alone() && NET.may()) { if (p.mk) NET.tell('wb', p.mk); else { if (NET.role === 'client') p.nets = true; NET.tell('w+', workOut(p)); } } return p; };
    works.hurt = (p, dmg, o = {}) => { if (alone()) return W0.hurt(p, dmg, o); if (!NET.may()) return false; if (!p || p.dead || !(dmg > 0) || p.D.liquid) return false; const n = 1 + Math.floor(Math.random() * 2e9), q = {}; for (const c of ['x', 'y', 'dx', 'dy']) if (o[c] !== undefined) q[c] = r2(o[c]); if (o.by) q.by = o.by; if (o.quiet) q.quiet = 1; NET.tell('wh', p.id, r2(dmg), q, n); return hush(() => BD.seeded(n, () => W0.hurt(p, dmg, o))); };
    works.trip = (p, v) => { if (alone()) return W0.trip(p, v); const n = 1 + Math.floor(Math.random() * 2e9); NET.tell('wt', p.id, n, v ? [v.w ? v.w.nid || 0 : 0, v.uid || 0, r2(v.x), r2(v.y), r2(v.v || 0), v.w && v.w.fire > 0 ? 1 : 0] : 0); hush(() => BD.seeded(n, () => W0.trip(p, v))); };
    works.done = (p, id, who) => { if (alone()) return W0.done(p, id, who); if (!NET.may() || p.dead) return; if (id === 'apart') NET.tell('wa', p.id, 1); hush(() => W0.done(p, id, who)); if (id !== 'apart' && !p.dead) NET.tell('ws', p.id, workState(p)); };
    works.undo = p => { if (!alone() && NET.may()) NET.tell('wa', p.id, 0); W0.undo(p); }; works._ignite = p => { if (!alone()) { if (NET.role === 'client') return; NET.tell('wi', p.id); } W0._ignite(p); };
    /** the same, told by somebody else */
    Object.assign(WK, {
      'w+': q => { if (works.byId(q.i)) return; const s = {x: q.x, y: q.y, tx: q.tx, ty: q.ty, up: !!q.u, a: q.a, lift: q.l, map: !!q.m}; if (q.w) { s.win = doors.paneAt(q.w[0], q.w[1]); if (!s.win) return; } if (q.d) { s.door = doorById(q.d); if (!s.door) return; } const was = works.seq; works.seq = q.i - 1; const p = W0.place(q.k.startsWith('prop:') ? BD.propDef(q.k.slice(5)).k : q.k, s, null); works.seq = Math.max(was, 1000); if (q.sd) p.side = q.sd; if (q.mx) p.max = q.mx; if (q.c) { p.ch = String(q.c).slice(0, 8); if (p.k === 'sentry' && p.ch.includes('b')) p.big = 2; } workSet(p, q); p.joltT = 0; p.jolt = 1; Snd.play('thud', {x: p.x, y: p.y, vol: 0.5, rate: 1.2}); return p; },
      wb: q => { if (doors.at(q.tx, q.ty)) return; const d = W0.place(q.k, {tx: q.tx, ty: q.ty, up: !!q.u, x: q.x, y: q.y}, {x: q.bx, y: q.by}); d.mk = q; Snd.play('thud', {x: q.x, y: q.y, vol: 0.5, rate: 1.2}); }, wx: k => { const d = doorById(k); if (d && d.built) { doors.remove(d); fx.emit('chips', d.cx, d.cy, {z: 8, dir: 1, colors: d.m.chips, count: [4, 7]}); } },
      wh: (id, dmg, o, n) => { const p = works.byId(id); if (p) hush(() => BD.seeded(n, () => W0.hurt(p, dmg, o))); }, ws: (id, q) => { const p = works.byId(id); if (p) workSet(p, q); }, wi: id => { const p = works.byId(id); if (p) W0._ignite(p); },
      wa: (id, spill) => { const p = works.byId(id); if (!p) return; if (spill && NET.role === 'server') works._spill(p); works._gone(p); fx.emit('chips', p.x, p.y, {z: 6, dir: Math.random() * 6.283, colors: p.D.mat.chips, count: [4, 7]}); },
      wt: (id, n, v) => { const p = works.byId(id); if (!p) return; let q = null; if (v) { const w = v[0] ? folk.find(f => f.nid === v[0]) : null, i = v[1] ? hb._index(v[1]) : -1; q = {x: v[2], y: v[3], v: v[4], fire: !!v[5], id: v[0] ? 'p' + v[0] : v[1]}; if (w) q.w = w; if (v[1]) { q.uid = v[1]; q.i = i; } } hush(() => BD.seeded(n, () => W0.trip(p, q))); },
      wc: () => clearBuilt(), out: () => ({w: works.list.map(workOut), b: doors.doors.filter(d => d.built && d.mk).map(d => d.mk)}), into(q) { for (const m of q.b || []) WK.wb(m); for (const m of q.w || []) WK['w+'](m); },
    }); }
  // ---- what's in a box: the server knows. You get it when you open one, and what you take or put in goes back to it
  const boxKey = p => p.stuff ? 's' + Math.round(p.x) + ',' + Math.round(p.y) : 'w' + p.id;
  function boxFind(k) { if (k[0] === 'w') return works.byId(+k.slice(1)); const [x, y] = k.slice(1).split(',').map(Number); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const e of decorBy.get((Math.floor(x / DC) + i) + ',' + (Math.floor(y / DC) + j)) || []) if (e.box && Math.round(e.x) === x && Math.round(e.y - 3) === y) return stuffBox(e); return null; }
  const boxesOut = () => { const L = []; for (const b of decorBy.values()) for (const e of b) if (e.box && e.slots) L.push([boxKey(stuffBox(e)), e.slots]); for (const p of works.list) if (p.slots && p.slots.some(Boolean)) L.push([boxKey(p), p.slots]); return L; };
  // (which of them are at which tile, worked out again when there's one more or one less: whoever looks for a way asks thousands of times)
  let solidBy = null, solidOf = null, solidN = -1; const solidGrid = () => { solidBy = new Map(); solidOf = works.solids; solidN = works.solids.length * 1e6 + works.ver % 1e6; for (const p of works.solids) for (let j = Math.floor((p.B[1] - 7) / TILE) - 1; j <= Math.floor((p.B[3] + 7) / TILE) + 1; j++) for (let i = Math.floor((p.B[0] - 9) / TILE) - 1; i <= Math.floor((p.B[2] + 9) / TILE) + 1; i++) { const x = i * TILE + 8, y = j * TILE + 8, c = j * MW + i; if (p.B[0] < x + 9 && p.B[2] > x - 9 && p.B[1] < y + 7 && p.B[3] > y - 7 && !solidBy.has(c)) solidBy.set(c, p); } };
  works.chestAt = (tx, ty) => { if (works.solids.length > 6) { if (solidOf !== works.solids || solidN !== works.solids.length * 1e6 + works.ver % 1e6) solidGrid(); return solidBy.get(ty * MW + tx) || null; } const x = tx * TILE + 8, y = ty * TILE + 8; for (const p of works.solids) if (p.B[0] < x + 9 && p.B[2] > x - 9 && p.B[1] < y + 7 && p.B[3] > y - 7) return p; return null; };
  horde.lowAt = (tx, ty) => works.lowAt(tx, ty); horde.pieceOf = id => works.byId(id);
  /** blows on what somebody built: hands, feet, weapons, claws */
  function workStruck(p, o) { const by = o.by, dmg = by === 'kick' ? p.max / 3.4 + 1 : by === 'zombie' ? o.dmg * 1.7 : by === 'shove' ? o.dmg * 0.5 : o.dmg; if (near01(p.x, p.y, 120)) shake(0.05 * near01(p.x, p.y, 120)); return works.hurt(p, dmg, o) ? 'open' : 'held'; }
  /** a bullet meets a fence or a chest: most go over a fence, sandbags stop nearly all. Never the one you're crouched behind */
  function bulletHitsWork(b, q, x, y) {
    const p = q.p, D = p.D, dx = bullets.dx[b], dy = bullets.dy[b]; if (Math.hypot(x - bullets.sx[b], y - bullets.sy[b]) < 25) return 1; const c = D.cover !== undefined ? D.cover : D.lit ? 0.1 : 0.45; if (Math.random() > c) return 1;
    const back = Math.atan2(q.ny, q.nx), m = D.mat; fx.emit('impactpop', x, y, {z: 8}); fx.emit('impactdust', x, y, {z: 8, dir: back, count: [3, 6]}); if (m.sparks) fx.emit('bsparks', x, y, {z: 8, dir: back, count: [6, 10]}); works.hurt(p, bullets.dmg[b] * (D.half ? 0.35 : 0.7), {x, y, dx, dy, by: 'bullet'}); return 'stop';
  }
  // ---------------------------------------------------------------- making things (craft.js has the rules, craftui.js the window and the tasks)
  let craftSlow = null, craftNear = [], craftNearT = 0, ICONG = null;
  /** the stations within reach of your hands: two standing close together both work */
  const offBox = p => Math.hypot(Math.max(p.B[0] - ME.x, 0, ME.x - p.B[2]), Math.max(p.B[1] - ME.y, 0, ME.y - p.B[3]));
  const stationsNear = () => { const t = performance.now(); if (t > craftNearT) { craftNearT = t + 120; craftNear = works.list.filter(p => p.D.kit && p.B && p.k !== 'st_map' && offBox(p) < 34).sort((a, b) => offBox(a) - offBox(b)); } return craftNear; };
  let craftFree = false; const craftBox = () => ME.inv.box && ME.inv.box.p.D.kit ? ME.inv.box.slots : null, craftHave = k => { if (craftFree) return 999; let n = ME.inv.count(k); const S = craftBox(); if (S) for (const it of S) if (it && it.key === k) n += it.n; return n; };
  /** out of the station's own storage first, then out of your bags */
  function craftSpend(k, n) { if (craftFree) return; const S = craftBox(); if (S) for (let i = 0; i < S.length && n > 0; i++) { const it = S[i]; if (!it || it.key !== k) continue; const m = Math.min(n, it.n); it.n -= m; n -= m; if (!it.n) S[i] = null; } if (n > 0) ME.inv.spend(k, n); ME.inv.ver++; }
  /** into your bags; if they're full, into the station; if that's full too, at your feet */
  function craftGive(it) { const left = ME.inv.add(it); if (!left) return; it.n = left; const S = craftBox(), i = S ? S.indexOf(null) : -1; if (i >= 0) { S[i] = it; ME.inv.ver++; } else spawnItem(it, ME.x + (Math.random() - 0.5) * 10, ME.y + 4, {z: 5, vz: 40}); }
  function openCraft(p) {
    if (!menu || !menu.craft || pl !== ME || ME.down || ME.nade || ME.lug) return; craftNearT = 0; const q = p || stationsNear()[0] || null; keys.clear(); if (ME.use) cancelUse(); if (gun.act) { if (gun.act.kind === 'check') endCheck(); else cancelGunAct(); } gun.trig = gun.ads = false; lmbDown = rmbDown = false;
    menu.openCraft(q ? CF.station(q.k) : 'hand'); if (q && q.slots) { ME.inv.box = {p: q, name: q.D.n, slots: q.slots}; ME.inv.ver++; if (NET.role === 'client') NET.openBox(boxKey(q)); } pokeHud();
  }
  const LASTS = it => { const d = window.Inv.def(it); return d.gun ? 'About ' + Math.round(CF.lifeOf(it) / 10) * 10 + ' shots' : d.melee ? 'About ' + Math.round(CF.lifeOf(it) / 5) * 5 + ' hits' : 'Ready to wear'; };
  /** n goes of a recipe, done this well (null: slowly). Says what came of it */
  function craftMake(r, n, score) {
    const I = window.Inv, d = I.DEFS[r.k]; if (CF.lacks(r, craftHave, n).length) { Snd.play('uideny'); return {t: 'Not enough material'}; } for (const [k, m] of Object.entries(r.cost)) craftSpend(k, m * n); let made = 0, t = ''; if (MOD.on('mad')) { if (Math.random() < 1 / 12) { ME.inv.ver++; pokeHud(); if (menu) menu.close(true); later(0.15, () => madBang(ME)); return {t: 'It blew up'}; } n *= MOD.v.out; }
    if (!((d.stack || 1) > 1)) for (let i = 0; i < n * r.n; i++) { const it = CF.finish(I.make(r.k), score); if (d.gun) it.made = 1; if (!i) t = CF.lasts(r.k) ? LASTS(it) : ''; craftGive(it); made++; } else { made = CF.yield(r, score) * n; for (let q = made; q > 0;) { const it = I.make(r.k, Math.min(q, d.stack)); q -= it.n; craftGive(it); } }
    if (cf(ME, 'extra') && Math.random() < 0.25) { craftGive(!((d.stack || 1) > 1) ? CF.finish(I.make(r.k), score) : I.make(r.k, 1)); made++; } const s = CF.spare(r, score); if (s) { craftGive(I.make(s, 1)); if (!t) t = 'One ' + I.DEFS[s].name + ' left over'; } if (!t) t = made + ' made' + (made > r.n * n ? ', ' + (made - r.n * n) + ' extra' : ''); ME.inv.ver++; pokeHud(); Snd.play('uiplace', {vol: 0.8}); return {t};
  }
  function craftFix(it, score) { const C = CF.fixCost(it); for (const [k, n] of Object.entries(C)) if (craftHave(k) < n) { Snd.play('uideny'); return; } for (const [k, n] of Object.entries(C)) craftSpend(k, n); CF.fix(it, score); ME.inv.ver++; pokeHud(); }
  const WORKSND = {hand: ['wrap', 0.6], bench: ['hammer', 0], forge: ['clank', 0.9], gun: ['scrape', 0.7], press: ['lever', 0.8], stove: ['slip', 0.7], sew: ['wrap', 0.5], lab: ['blooddrip', 0.6]}, craftAt = s => { const p = works.list.find(q => q.D.kit && CF.station(q.k) === s && offBox(q) < 40); return p ? [p.x, p.y - 4] : [ME.x, ME.y]; };
  /** hands busy with a task: you stand there and work, and anything that hurts you stops it */
  function craftWorking(on, s) { if (!on) { if (ME.use && ME.use.craft) { ME.use = null; pokeHud(); } return; } if (ME.use) cancelUse(); begin({it: null, place: null, d: {use: 'build', eff: {}, time: 1e9}, part: null, who: null, held: false, at: craftAt(s), snd: 'wrap', keep: true, craft: true}); ME.use.dur = 1e9; ME.use.sndT = 1e9; }
  function craftSlowly(secs, s, done, gone) { if (ME.use) cancelUse(); const w = WORKSND[s] || WORKSND.hand; begin({it: null, place: null, d: {use: 'build', eff: {}, time: secs}, part: null, who: null, held: false, at: craftAt(s), snd: w[0], every: w[1], keep: true, craft: true, done: () => { craftSlow = null; done(); }}); ME.use.dur = secs = secs / cv(ME).craftT; craftSlow = {u: ME.use, gone}; }
  function stopSlow() { const c = craftSlow; craftSlow = null; if (!c) return; if (ME.use === c.u) cancelUse(); c.gone(); }
  // ---- the map table: what everybody at it has explored, marked and drawn, on one sheet (sheet.js, mapui.js). In a world of your own the sheet is here, else it lies on the server
  const sheetOf = p => p && p.k === 'st_map' ? p.sheet || (p.sheet = window.Sheet.make(MW * MH)) : null, mapsOut = () => works.list.filter(p => p.sheet).map(p => [p.id, window.Sheet.out(p.sheet)]), mapsIn = L => { for (const [id, q] of L) { const p = works.byId(id); if (p && p.k === 'st_map') p.sheet = window.Sheet.into(q, MW * MH); } }; let tableP = null;
  function openTable(p) {
    if (!atlas || pl !== ME || ME.down || ME.nade || ME.lug) return; if (ui.open) ui.close(); if (menu && menu.open) menu.close(true); keys.clear(); tableP = p; atlas.meName = ME.name && ME.name !== 'You' ? ME.name : pref.name.trim() || 'You'; const mine = atlas.mine();
    if (NET.role === 'client') { NET.table(p.id, ['o', mine]); return; } const S = sheetOf(p); window.Sheet.merge(S, mine); sitDown(p, window.Sheet.out(S));
  }
  function sitDown(p, sheet) {
    const far = NET.role === 'client'; if (pl.throwT >= 0) pl.throwT = -1; atlas.sit({id: p.id, name: p.D.n, me: atlas.meName, sheet, send: m => { if (far) NET.table(p.id, m); else window.Sheet.apply(sheetOf(p), m); }, left: () => { if (far) NET.table(p.id, ['c']); tableP = null; }});
  }
  /** (from the server) the sheet itself, or a change somebody else made to it */
  function tableSays(id, m) { if (m[0] === 'o') { const p = works.byId(id); if (p && tableP === p && !ME.down && offBox(p) < 60) sitDown(p, m[1]); else NET.table(id, ['c']); return; } if (atlas && atlas.table && atlas.table.id === id) atlas.hear(m); }
  function updateTable() { if (!atlas || !atlas.table) return; const p = tableP; if (!p || p.dead || ME.down || offBox(p) > 40) atlas.close(); }
  /** every frame while the window is open */
  function updateCraft() { updateTable(); if (craftSlow && ME.use !== craftSlow.u) { const c = craftSlow; craftSlow = null; c.gone(); } if (!menu || menu.mode !== 'craft') return; if (ME.down) { menu.close(); return; } const J = menu.craft._state.job; if (J && !J.res && !(ME.use && ME.use.craft)) menu.craft.broken(); }
  const craftApi = () => ({snd: (k, o) => Snd.play(k, o || {vol: 1}), have: craftHave, here: s => craftFree || MOD.on('work') || s === 'bench' && cf(ME, 'bench') || stationsNear().some(p => CF.station(p.k) === s), near: () => stationsNear().map(p => p.id).join(), ver: () => ME.inv.ver, make: craftMake, fix: craftFix, worn: () => [...ME.inv.all()].filter(CF.isWorn), working: craftWorking, slow: craftSlowly, stopSlow, closed: () => { if (craftSlow) stopSlow(); craftWorking(false); }, pic: (g, k, x, y, s) => { const row = ITEM_ROW[k]; if (!ICONG) ICONG = img(S.items.icons); if (row === undefined || !ICONG.complete) return; g.imageSmoothingEnabled = false; const n = S.items.icon, c = S.items.cols; g.drawImage(ICONG, (row % c) * n, Math.floor(row / c) * n, n, n, x, y, s, s); }});
  /** a thing pulled apart for what's in it */
  function takeApart(it) {
    const L0 = CF.parts(it); if (!L0 || pl.down) return false; const n = CF.partsOf(it), soft = /cloth|strips|leather|paper|webbing/.test(L0[0][0]);
    return handWork(pl.x, pl.y, Math.min(4.5, 1.2 + L0.length * 0.6), soft ? 'wrap' : 'scrape', () => {
      const p = findPlace(it); let L = CF.parts(it); if (!p || !L) return; { const ap = MOD.v.apart * cv(pl).apart; if (ap !== 1) L = L.map(([k, n]) => [k, Math.ceil(n * ap - 0.01)]); } const I = window.Inv, out = []; if (it.mag) out.push(it.mag); if (it.cell) out.push(it.cell); if (it.mod) out.push(it.mod); if (it.att) out.push(...Object.values(it.att)); if (it.tubes) out.push(...it.tubes.filter(Boolean)); const G = I.def(it).gun && GN.DEFS[I.def(it).gun], loose = (G && !it.mag && it.rounds || 0) + (it.chamber ? 1 : 0) || (I.def(it).mag ? it.rounds || 0 : 0), cal = G ? G.cal : I.def(it).mag && I.def(it).mag.cal; if (loose > 0 && cal && I.AMMO[cal]) out.push(I.make(I.AMMO[cal], loose));
      pl.inv.take(p, it.n > n ? n : 0); for (const q of out) { const left = pl.inv.add(q); if (left) { q.n = left; dropItem(q); } } for (const [k, m] of L) works.C.give(k, m, pl.x, pl.y, pl); pl.inv.ver++;
    });
  }
  /** a repair kit on something you carry */
  function kitMend(it) {
    const kit = () => [...pl.inv.all()].find(q => q.key === 'repairkit'); if (!kit() || !CF.isWorn(it) || it.c >= (it.cx || 1) - 0.01) return false;
    return handWork(pl.x, pl.y, 3.2, 'scrape', () => { const k = kit(); if (!k || !findPlace(it)) return; CF.patch(it, window.Inv.DEFS.repairkit.fixes); if (--k.left <= 0) pl.inv.lose(k); pl.inv.ver++; });
  }
  // ---- the plan
  /** what stands under the mouse with a top to put things on: {y: its foot} */
  works.C.table = (x, y) => { const on = (B, h) => B && x > B[0] && x < B[2] && y < B[3] && y > B[1] - h; for (const p of works.solids) if (on(p.B, 12)) return {y: p.y}; const e = MAP.thing && (decorAt(Math.floor(x / TILE), Math.floor(y / TILE)) || decorAt(Math.floor(x / TILE), Math.floor(y / TILE) + 1)); return e && on(e.B, 12) ? {y: e.y} : null; };
  const planSpot = () => { if (!plan) return null; const s = works.can(plan.key, camLeft() + mouse.x, camTop() + mouse.y, plan.up, pl, plan.turned, plan.a); if (s.a === undefined) s.a = plan.a; return s; };
  function hammerButton(b) { if (ui && ui.open || pl.down) return; if (b === 2 || !plan) { if (pl.use) cancelUse(); menu.openBuild(); pokeHud(); } else if (b === 0) buildNow(); }
  function turnPlan() { const D = BD.DEFS[plan.key]; if (D.two) plan.a = plan.a ? 0 : 1; else if (D.faces || D.spin) { const o = plan.up ? (plan.a ? 3 : 1) : plan.a ? 2 : 0, n = (o + 1) % 4; plan.up = n % 2 === 1; plan.a = n > 1 ? 1 : 0; } else { const s = planSpot(); plan.up = !(plan.turned ? plan.up : s && s.up); } plan.turned = true; Snd.play('uitick', {vol: 0.8}); }
  function buildNow() {
    if (plan && BD.DEFS[plan.key].prop) { const s = planSpot(); if (!s || s.no) { Snd.play('uideny'); return false; } const p = works.place(plan.key, s, pl); Snd.play('thud', {x: s.x, y: s.y, vol: 0.4, rate: 1.2}); p.joltT = 9; return true; }
    if (!plan || pl.use && pl.use.d.use === 'build') return false; const key = plan.key, D = BD.DEFS[key], s = planSpot(), have = () => Object.entries(D.cost).every(([k, n]) => pl.inv.count(k) >= n) && pl.vit.food >= eats, eats = cf(pl, 'nofood') ? 0 : D.food;
    if (!s || s.no || !have()) { Snd.play('uideny'); return false; } const P = {up: s.up, a: plan.a};
    return handWork(s.x, s.y, D.t / cv(pl).buildT, D.snd || 'hammer', () => {
      const q = works.can(key, s.x, s.y, P.up, pl, true, P.a); if (q.no || !have()) { Snd.play('uideny'); return; } for (const [k, n] of Object.entries(D.cost)) pl.inv.spend(k, n); pl.vit.food = Math.max(0, pl.vit.food - eats);
      q.a = P.a; const p = works.place(key, q, pl); fx.emit('impactdust', s.x, s.y, {z: 3, dir: Math.random() * 6.28, count: [5, 8]}); Snd.play('thud', {x: s.x, y: s.y, vol: 0.5, rate: 1.2}); if (p.D) { p.joltT = 0; p.jolt = 1; } if (p.D && p.D.trap && pl === ME) p.wait = 1.6;
    });
  }
  /** test buttons: a hammer with plenty to build from, a ring of fence, one of every trap, a chest */
  function buildKit() {
    const I = window.Inv, L = [['planks', 20], ['planks', 20], ['nails', 100], ['scrap', 10], ['scrap', 10], ['cloth', 20], ['wire', 12], ['rope', 3], ['rope', 3], ['battery'], ['dynamite', 2], ['molotov'], ['sporebomb'], ['grenade', 2], ['shells12', 8]];
    const h = pl.inv.hand; if (!hammerIn(h)) { const had = [...pl.inv.all()].find(q => hammerIn(q)); if (had) holdItem(had); else { pl.inv.hand = I.make('buildhammer'); if (h && pl.inv.add(h)) dropItem(h); } }
    for (const [k, n] of L) { const it = I.make(k, n || 1), left = pl.inv.add(it); if (left) { it.n = left; spawnItem(it, pl.x + (Math.random() - 0.5) * 40, pl.y + 14 + Math.random() * 14); } } pl.vit.food = Math.max(pl.vit.food, 90); pl.inv.ver++; pokeHud();
  }
  function fenceIn() {
    const tx = Math.floor(pl.x / TILE), ty = Math.floor(pl.y / TILE), kinds = ['plankfence', 'polefence', 'wirefence', 'stakes', 'sandbags', 'scrapwall']; let k = 0, gate = null;
    for (let j = -3; j <= 3; j++) for (let i = -4; i <= 4; i++) { const h = Math.abs(j) === 3, v = Math.abs(i) === 4; if (!h && !v) continue; const s = works.can('plankfence', (tx + i) * TILE + 8, (ty + j) * TILE + 8, v && !h, {x: (tx + i) * TILE + 8, y: (ty + j) * TILE + 8}, true); if (s.no) continue; if (j === 3 && i === 0) { gate = s; continue; } works.place(kinds[(k++ / 5 | 0) % 6], s, pl); }
    if (gate) { const d = works.can('door', gate.x, gate.y, false, gate, true); if (!d.no) works.place('door', d, pl); }
  }
  /** what somebody hid under a tarp or some leaves: stand still beside it for a moment and you see that it's no ordinary heap */
  let noticeT = 0; function notice(dt) {
    if ((noticeT -= dt) > 0) return; noticeT = 0.1; const slow = !ME.down && Math.hypot(ME.vx, ME.vy) < 8;
    for (const p of works.list) if (p.veil && !p.spotted) { const d = Math.abs(p.x - ME.x) + Math.abs(p.y - ME.y); if (!slow || d > 84 || !open2(ME.x, ME.y, p.x, p.y)) { if (p.spotT) p.spotT = Math.max(0, p.spotT - 0.05); continue; } if ((p.spotT = (p.spotT || 0) + 0.1) >= 0.7) p.spotted = true; }
  }
  function everyTrap() { const L = Object.keys(BD.DEFS).filter(k => BD.DEFS[k].trap); L.forEach((k, n) => { for (let q = 0; q < 24; q++) { const x = pl.x - 110 + (n % 6) * 46 + q * 3, y = pl.y + 40 + ((n / 6) | 0) * 40 + (q % 3) * 4, s = works.can(k, x, y, false, {x, y}, true); if (s.no) continue; const p = works.place(k, s, pl); if (p.D.bomb) { p.bomb = window.Inv.make('grenade'); p.st = 'set'; } break; } }); }
  function putChest() { const L = ['chest', 'shelf', 'cache', 'rack', 'box', 'net', 'stash'], k = L[works.list.filter(p => p.slots).length % L.length]; for (let q = 0; q < 40; q++) { const a = Math.atan2(pl.ay, pl.ax) + q * 0.6, x = pl.x + Math.cos(a) * 30, y = pl.y + Math.sin(a) * 26, s = works.can(k, x, y, false, {x, y}, true); if (s.no) continue; const p = works.place(k, s, pl); for (const [i, n] of [['planks', 6], ['nails', 30], ['beans', 1]]) p.slots[p.slots.indexOf(null)] = window.Inv.make(i, n); return p; } return null; }
  const kitIn = it => it && window.Inv.def(it).kit || null;
  function updatePlan() { const kit = kitIn(ME.inv.hand); if (kit) { if ((!plan || plan.key !== kit) && !ME.down) plan = {key: kit, up: false, a: 0, turned: false}; } else if (plan && (BD.DEFS[plan.key].kit || !hammerIn(ME.inv.hand) && !BD.DEFS[plan.key].prop)) plan = null; if (ME.inv.box && (!ui.open || ME.inv.box.p.dead || Math.hypot(ME.inv.box.p.x - ME.x, ME.inv.box.p.y - ME.y) > (ME.inv.box.p.D.kit ? 66 : 44))) { ME.inv.box = null; ME.inv.ver++; } }
  /** what you pick on something built */
  function workDo(id, p) {
    if (!p || p.dead || pl.down) return; if (p.stuff && id === 'fill') { fillBottle(p); return; } if (p.stuff && id === 'apart') { salvageWork(p.e); return; } if (id === 'craft') { openCraft(p); return; } if (id === 'maps') { openTable(p); return; } const W = BD.WORK[id] || [1, 'hammer'];
    if (id === 'open') { p.seen = true; pl.inv.box = {p, name: p.D.n, slots: p.slots}; pl.inv.ver++; if (NET.role === 'client') NET.openBox(boxKey(p)); ui.openPanel('box'); return; }
    if (id === 'mend') { const [k, n] = Object.entries(p.D.cost)[0]; if (pl.inv.count(k) < Math.max(1, Math.round(n * 0.34))) { Snd.play('uideny'); return; } }
    handWork(p.x, p.y, id === 'apart' && p.k === 'slick' ? 0.5 : W[0], id === 'apart' && p.D.mat === BD.METAL ? 'scrape' : W[1], () => works.done(p, id, pl)); if (!W[0]) Snd.play(W[1], {x: p.x, y: p.y, vol: 0.8});
  }
  // ---- drawing them
  let PROPG = null, WART = null; const PROPS1 = window.PROPS;
  const workArt = () => WART || (PROPG && PROPG.complete && PROPG.naturalWidth ? WART = BD.sheet((w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, PROPG, PROPS1) : null);
  const workWear = p => p.D.liquid || p.D.wire ? '' : p.hp < p.max * 0.36 ? '#2' : p.hp < p.max * 0.7 ? '#1' : '';
  /** cb(key, left, top, depth line (0: lies on the ground), flip) for each picture a thing is made of */
  function workParts(p, cb) {
    const D = p.D, A = workArt().at, J = p.joltT < 0.35 ? Math.round(p.jolt * Math.exp(-9 * p.joltT) * Math.cos(p.joltT * 70)) : 0;
    const one = (k, x, y, foot, mid) => { const w = k + (workWear(p)), q = A[w] ? w : k, a = A[q]; if (a) cb(q, Math.round(x - a[2] / 2) + J, Math.round(mid ? y - a[3] / 2 : y - a[3]), foot, D.faces && !p.up && p.a === 1); };
    if (D.wire) { const [x0, y0, x1, y1] = p.ends; one('tripwire-stake', x0, y0 + 1, y0); one('tripwire-stake', x1, y1 + 1, y1); if (p.bomb) cb('*' + p.bomb.key, x0 + (p.up ? 3 : 2), y0 - 7, y0 + 0.5, false); return; }
    if (p.veil) { const q = PROPK()[p.veil]; if (q) cb('&' + p.veil, Math.round(p.x - q.w / 2), Math.round(p.y - q.h / 2), 0, false); if (!p.spotted) return; }
    if (p.on) { if (p.win) one(p.up ? 'window-boards-side' : 'window-boards', p.up ? p.x + p.side * 2 : p.x, p.up ? p.y + 8 : p.y + 2, p.up ? p.y + 8.2 : p.y + 8.4); else if (p.up) one('window-boards-side', p.x + p.side * 3, p.y + 8, p.y + 8.4); else one('door-planks', p.x, p.y + 0.5, p.ty * TILE + TILE + 0.3); return; }      // (as far forward as the door itself: whoever stands in front of it is in front of the boards)
    if (p.k === 'sentry') { const a = ((Math.round((p.dir0 === undefined ? 0 : p.dir0) / 6.28319 * 16) % 16) + 16) % 16, b = p.kickT > 0 ? 1 : 0, d = p.dir0 || 0; one('sentry-foot', p.x, p.y + 3, p.y + 0.5); one((p.ch && p.ch.includes('w') ? 'sentry2-' : 'sentry-') + a, p.x - Math.round(Math.cos(d) * b), p.y + 3 - Math.round(Math.sin(d) * b), p.y + 0.6); return; }
    const k = BD.keyOf(p); if (D.prop) { const q = PROPK()[k.slice(1)], deep = p.B ? p.B[3] - p.B[1] : 0; cb(k, Math.round(p.x - q.w / 2) + J, Math.round(D.flat && !D.stands ? p.y - q.h / 2 : p.y - (p.lift || 0) - q.h + 2), D.flat && !D.stands ? 0 : deep > 16 ? p.B[1] + 13 : p.y + 0.5, false); return; } if (D.flat) { one(k, p.x, p.y, 0, true); return; }
    // (running up and down it's thin, and whoever stands beside it is never behind it: sorted by its far end, and where it goes on further up, by a tile more)
    if (p.low) { const nb = p.up && works.lowAt(p.tx, p.ty - 1); one(k, p.x, p.up ? p.ty * TILE + TILE : p.ty * TILE + 15, p.up ? Math.max(1, p.ty * TILE - (nb && nb.up ? 15 : 0)) : p.B[3]); return; }
    one(k, p.x, p.y + 2, p.B && p.B[3] - p.B[1] > 16 ? p.B[1] + 13 : p.y + 0.5);
  }
  /** the chain, from the winch to whoever it's in */
  function chainPixels(p, cb) { const h = p.reel, x0 = p.x + Math.cos(p.dir) * 14, y0 = p.y - 6 + Math.sin(p.dir) * 12, x1 = h.x, y1 = h.y - 7, n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2)); for (let k = 0; k <= n; k++) cb(Math.round(x0 + (x1 - x0) * k / n), Math.round(y0 + (y1 - y0) * k / n), k % 2); }
  const workSeen = (p, camX, camY) => p.x > camX - 50 && p.x < camX + VW + 52 && p.y > camY - 40 && p.y < camY + VH + 60;
  /** the wire itself: a pixel line, sagging a little: cb(x, y) */
  function wirePixels(p, cb) { const [x0, y0, x1, y1] = p.ends, n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let k = 1; k < n; k++) { const t = k / n; cb(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t - 5 + (p.up ? 0 : Math.sin(t * Math.PI) * 1.6)), k); } }
  function drawWorksGL(r, cxf, cyf, dep, LT, camX, camY, shA) {
    if (!works.list.length || !workArt() || !AT.work) return; const A = WART.at;
    for (const p of hereNow().works) {
      if (!workSeen(p, camX, camY)) continue; const L = LT(p.x, p.y + (p.on && !p.up ? 10 : 2)); if (p.B && !p.low) r.shadow(p.x - cxf - (p.B[2] - p.B[0]) / 2 - 1, p.y - cyf - 3, p.B[2] - p.B[0] + 2, 6, AT.shadow, AT.extraY, shA(p.x, p.y));
      workParts(p, (k, x, y, foot, flip) => {
        const d = foot ? dep(foot - cyf) - (p.on ? 0.0012 : 0) : 0.9975; if (k[0] === '*') { const row = ITEM_ROW[k.slice(1)]; r.sprite(x - cxf - GC / 2, y - cyf - GC / 2, GC, GC, itemU(row), itemV(row), d, null, L); return; } if (k[0] === '&') { const q = PROPK()[k.slice(1)]; if (AT.props) r.sprite(x - cxf, y - cyf, q.w, q.h, AT.props[0] + q.x, AT.props[1] + q.y, d, null, L); return; }
        const a = A[k]; if (flip && AT.workFlip[k]) { const f = AT.workFlip[k]; r.sprite(x - cxf, y - cyf, a[2], a[3], f[0], f[1], d, null, L); } else r.sprite(x - cxf, y - cyf, a[2], a[3], AT.work[0] + a[0], AT.work[1] + a[1], d, null, L);
      });
      if (p.D.wire) { const c = p.D.bomb ? [168, 172, 176] : [196, 176, 126], l = L || [1, 1, 1], q = [c[0] * l[0], c[1] * l[1], c[2] * l[2]]; wirePixels(p, (x, y) => r.rect(x - cxf, y - cyf, 1, 1, dep(p.up ? y + 5 - cyf : p.y - cyf), q)); }
      if (p.reel) { const l = L || [1, 1, 1]; chainPixels(p, (x, y, o) => { const c = o ? 120 : 196; r.rect(x - cxf, y - cyf, o ? 1 : 2, 1, dep(Math.max(p.y, p.reel.y) + 1 - cyf), [c * l[0], c * l[1], (c + 8) * l[2]]); }); }
    }
  }
  function drawWorkCell(g, p, camX, camY) {
    const W = workArt(); if (!W) return; workParts(p, (k, x, y, foot, flip) => {
      if (k[0] === '*') { const row = ITEM_ROW[k.slice(1)]; if (ITEMG.complete) g.drawImage(ITEMG, 0, row * GC, GC, GC, Math.round(x - camX - GC / 2), Math.round(y - camY - GC / 2), GC, GC); return; } if (k[0] === '&') { const q = PROPK()[k.slice(1)]; g.drawImage(PROPG, q.x, q.y, q.w, q.h, x - camX, y - camY, q.w, q.h); return; }
      const a = W.at[k], X = x - camX, Y = y - camY; if (flip) { g.save(); g.translate(X + a[2], Y); g.scale(-1, 1); g.drawImage(W.canvas, a[0], a[1], a[2], a[3], 0, 0, a[2], a[3]); g.restore(); } else g.drawImage(W.canvas, a[0], a[1], a[2], a[3], X, Y, a[2], a[3]);
    }); if (p.D.wire) { g.fillStyle = p.D.bomb ? '#a8acb0' : '#c4b07e'; wirePixels(p, (x, y) => g.fillRect(x - camX, y - camY, 1, 1)); }
    if (p.reel) chainPixels(p, (x, y, o) => { g.fillStyle = o ? '#787880' : '#c4c4cc'; g.fillRect(x - camX, y - camY, o ? 1 : 2, 1); });
  }
  // ---------------------------------------------------------------- looking through what's on your face (optics.js)
  let optic = null, fogUp = 0, amb0 = null; const FACE_SECS = 480;
  /** (test buttons) that on your face, whatever was there into your bags */
  function wearFace(key) {
    const I = window.Inv, W = ME.inv.wear; if (W.face) { const it = W.face; W.face = null; for (const c of ME.inv.containers()) { const i = c.slots.indexOf(null); if (i >= 0) { c.slots[i] = it; break; } } }
    if (key) { if (W.head && I.def(W.head).covers) { const h = W.head; W.head = null; dropItem(h); } W.face = I.make(key); W.face.lit = true; Snd.play('wear', {vol: 1}); } ME.inv.ver++; pokeHud();
  }
  /** X: on and off, up and down */
  function toggleFace() {
    const it = pl.inv.wear.face, d = it && window.Inv.def(it); if (!d || !d.toggle || pl.down) return false;
    if (d.cell) { if (!(it.cell && it.cell.charge > 0)) { it.lit = false; Snd.play('lampclick', {vol: 0.8, rate: 0.85}); ui.toast(it.cell ? 'The battery is dead: drag a new one onto it' : 'No battery: drag one onto it'); return false; } it.lit = it.lit !== true; Snd.play(it.lit ? 'goggles' : 'lampclick', {vol: 0.9}); }
    else { it.lit = it.lit === false; Snd.play('wear', {vol: 0.7, rate: 1.2}); } pl.inv.ver++; pokeHud(); return true;
  }
  /** the batteries run down; the glass fogs; night vision turns the light up for your eyes only */
  function wearEyes(dt) {
    for (const w of folk) { const it = w.inv.wear.face, d = it && window.Inv.def(it); if (d && d.cell && it.lit && it.cell) { it.cell.charge = Math.max(0, it.cell.charge - dt * MOD.v.cell / FACE_SECS); if (it.cell.charge <= 0) { it.lit = false; w.inv.ver++; if (w === ME) Snd.play('lampclick', {vol: 0.8, rate: 0.7}); } } }
    const F = faceOf(ME), on = F && F.view && faceOn(ME) && !(ME.down && ME.down.dead), mode = on ? F.view : ''; if (optic) optic.want = mode; senses.clean = !!(F && F.clean && faceOn(ME));
    const run = Math.hypot(ME.vx, ME.vy) > M.walk + 12 ? 1 : 0; fogUp += ((run ? 1 : 0.12) - fogUp) * (1 - Math.exp(-dt * (run ? 0.22 : 0.3)));
    const nv = mode === 'night' && lightMode !== 'day' && optic, am = nv ? true : lightMode !== 'day' && bossOn() ? 'mind' : lightMode !== 'day' && HP.on(ME, 'nightdrops') && !(ME.down && ME.down.dead) ? 'drops' : false; if (am || amb0) { amb0 = am; light.ambient = nv ? [0.6, 0.6, 0.6] : am === 'mind' ? [0.5, 0.45, 0.62] : am ? [0.4, 0.42, 0.47] : baseLight() || [0, 0, 0]; } if (grainCanvas) { const h = lightMode === 'day' || !!nv || mode === 'heat'; if (grainCanvas.hidden !== h) grainCanvas.hidden = h; }
  }
  /** the finished frame, every layer of it, on one small canvas (for the goggles, and for a feverish head) */
  function wholePicture(g, bits) {
    if (wholeNow()) { g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.imageSmoothingEnabled = false; g.drawImage(glCanvas, 0, 0, glCanvas.width, glCanvas.height, 0, 0, VW + 2, VH + 2); return; }
    if (bits && useGLnow() && glCanvas) { g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.imageSmoothingEnabled = false; g.clearRect(0, 0, VW + 2, VH + 2); g.drawImage(glCanvas, 0, 0, glCanvas.width, glCanvas.height, 0, 0, VW + 2, VH + 2); return; }
    const dark = lightMode !== 'day', cw = VW + 2, ch = VH + 2, camX = Math.floor(camSeen[0]), camY = Math.floor(camSeen[1]); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.imageSmoothingEnabled = false; g.drawImage(canvas, 0, 0);
    const lamp = () => { g.imageSmoothingEnabled = true; g.globalCompositeOperation = dark ? 'multiply' : 'screen'; g.globalAlpha = dark ? 1 : 0.5; if (!light.canvas.hidden) g.drawImage(light.canvas, light.ox - camX, light.oy - camY, light.cw / light.res, light.ch / light.res); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.imageSmoothingEnabled = false; };
    if (dark) lamp(); if (useGLnow() && glCanvas) g.drawImage(glCanvas, 0, 0, glCanvas.width, glCanvas.height, 0, 0, cw, ch); if (!dark) lamp(); if (skyCanvas && !skyCanvas.hidden) g.drawImage(skyCanvas, skyXY[0] - skyPad - Math.floor(camSeen[0]), skyXY[1] - skyPad - Math.floor(camSeen[1])); g.drawImage(topCanvas, 0, 0);
  }
  function drawEyes(t) {
    if (!optic) return; const mode = optic.want || '', dark = lightMode !== 'day'; if (!mode && !optic.mode) return; optic.el.style.transform = canvas.style.transform;
    optic.frame(mode, {t, fog: fogUp, gain: mode === 'night' ? (dark ? 1.25 : 2.3) : mode === 'digital' ? (dark ? 2 : 1.15) : 1}, (g, m) => { wholePicture(g); if (m) markWarm(m, Math.floor(camSeen[0]), Math.floor(camSeen[1]), mode); });
  }
  const camSeen = [0, 0];
  /** small numbers, 3 x 5 pixels each */
  const TINY = {0: [7, 5, 5, 5, 7], 1: [2, 6, 2, 2, 7], 2: [7, 1, 7, 4, 7], 3: [7, 1, 3, 1, 7], 4: [5, 5, 7, 1, 1], 5: [7, 4, 7, 1, 7], 6: [7, 4, 7, 5, 7], 7: [7, 1, 2, 2, 2], 8: [7, 5, 7, 5, 7], 9: [7, 5, 7, 1, 7], m: [0, 0, 7, 7, 5]};
  function tiny(g, s, x, y, col) { for (const [ox, c] of [[1, '#04141c'], [0, col]]) { g.fillStyle = c; let X = x; for (const ch of String(s)) { const R = TINY[ch]; if (R) for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (R[j] & (4 >> i)) g.fillRect(X + i + ox, y + j + ox, 1, 1); X += 4; } } }
  /** everybody who shows up in heat or movement */
  function markWarm(g, camX, camY, mode) {
    const heat = mode === 'heat', put = (q, x, y, down, c, v, who) => {
      x = Math.round(x - camX); y = Math.round(y - camY); if (heat) { if (down) { const w = warmDown(who); if (w) g.drawImage(w.c, w.x - camX, w.y - camY); } else if (c) g.drawImage(c, x - Math.round(S.w / 2), y - S.foot); return; }
      if (v < 9) return; const col = q === 2 ? '#ff7a4a' : '#ffd24a', d = Math.round(Math.hypot(x + camX - pl.x, y + camY - pl.y) / TILE); bracket(g, x - 11, y - (down ? 12 : 35), x + 10, y + 3, col); if (d > 2) tiny(g, d + 'm', x + 13, y - (down ? 12 : 35), col);
    };
    if (horde.count) { const n = horde.query(camX - 16, camY - 6, camX + VW + 18, camY + VH + 42, zbuf2); for (let k = 0, m = 0; k < n; k++) { const i = zbuf2[k]; if (!horde.alive[i] || horde.kind[i] === 1 && heat || posing(i)) continue; const down = !!horde.down[i]; if (!heat && ++m > 40) break; put(1, horde.x[i], horde.y[i], down, heat && !down ? shapeOf('heat', 'z' + horde.variant[i], ZOMB[horde.variant[i]], agentCol(i, performance.now() / 1000), horde.face[i]) : null, Math.hypot(horde.vx[i], horde.vy[i]), i); } }
    for (const w of folk) { if (w.x < camX - 20 || w.x > camX + VW + 20 || w.y < camY - 10 || w.y > camY + VH + 44 || w.down && w.down.dead && w.down.t > 60) continue; if (!heat && w === ME) continue; let c = null; if (heat && !w.down) as(w, () => { c = shapeOf('heat', 'p' + plSheetN, plSheet || SURV, S.seq[pl.anim][0] + pl.frame, pl.face); }); put(2, w.x, w.y, !!w.down, c, Math.hypot(w.vx, w.vy), w); }
    if (heat) for (const f of boom.fires) { g.fillStyle = 'rgba(255,170,60,.5)'; g.beginPath(); g.ellipse(f.x - camX, f.y - camY - 3, 26, 16, 0, 0, 7); g.fill(); }
  }
  const zbuf2 = new Int32Array(900);
  /** the thing you're about to put down, where it would go: white corners if it can, red if it can't */
  function drawPlan(g, camX, camY) {
    if (!plan || pl !== ME || ui && ui.open || pl.down || !workArt()) return; const D = BD.DEFS[plan.key], busy = pl.use && pl.use.d.use === 'build', s = busy ? null : planSpot(); if (busy) { drawWorkBar(g, camX, camY); return; } if (!s) return;
    const ok = !s.no && Object.entries(D.cost).every(([k, n]) => pl.inv.count(k) >= n) && pl.vit.food >= D.food; g.globalAlpha = ok ? 0.75 : 0.4; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    if (D.isDoor) { const im = DOOR_ART.makeshift[0], X = Math.round(s.x - 8 - camX), Y = Math.round(s.y + 8 - 17 - camY); if (s.up) { g.fillStyle = '#8a5a34'; g.fillRect(X + 6, Y - 14, 3, 31); } else g.drawImage(im, X, Y); x0 = X; x1 = X + 16; y0 = Y; y1 = Y + 17; }
    else { const p = {D, k: plan.key, x: s.x, y: s.y, up: s.up, a: s.a, lift: s.lift || D.lift || 0, tx: s.tx, ty: s.ty, st: D.bomb ? 'bare' : 'set', hp: 1, max: 1, joltT: 9, low: D.snap === 'tile', on: !!(s.win || s.door), win: s.win, door: s.door, side: 1}; if (D.snap && !p.on && !p.low) { g.globalAlpha = 1; return; } if ((D.snap === 'window' || D.snap === 'door') && !p.on) { const X = Math.round(s.x - camX), Y = Math.round(s.y - camY); g.globalAlpha = 1; bracket(g, X - 9, Y - 9, X + 8, Y + 8, '#ff6a52'); return; }
      if (p.low) p.B = works._box(p); if (D.wire) p.ends = p.up ? [p.x, p.y - D.wire / 2, p.x, p.y + D.wire / 2] : [p.x - D.wire / 2, p.y, p.x + D.wire / 2, p.y]; drawWorkCell(g, p, camX, camY); workParts(p, (k, x, y) => { const q = k[0] === '&' && PROPK()[k.slice(1)], a = q ? [0, 0, q.w, q.h] : WART.at[k]; if (!a) return; x0 = Math.min(x0, x - camX); y0 = Math.min(y0, y - camY); x1 = Math.max(x1, x + a[2] - camX); y1 = Math.max(y1, y + a[3] - camY); }); }
    g.globalAlpha = 1; if (x1 > x0) bracket(g, Math.round(x0) - 2, Math.round(y0) - 2, Math.round(x1) + 1, Math.round(y1) + 1, ok ? '#ffffff' : '#ff6a52');
    if (D.faces && ok) { const a = plan.up ? (plan.a ? -Math.PI / 2 : Math.PI / 2) : plan.a ? Math.PI : 0; for (let q = 20; q < (plan.key === 'shelltrap' ? 78 : D.look || 40); q += 5) { g.fillStyle = '#fff'; g.fillRect(Math.round(s.x + Math.cos(a) * q - camX), Math.round(s.y - 3 + Math.sin(a) * q - camY), 2, 1); } }
  }
  /** distance goggles: how far away the mouse is */
  function drawRange(g) { if (!optic || optic.mode !== 'far' || !mouse.inside || pl.down || ui && ui.open || doorUI.on) return; const d = Math.round(Math.hypot(camLeft() + mouse.x - pl.x, camTop() + mouse.y - pl.y) / TILE); tiny(g, d + 'm', Math.round(mouse.x) + 8, Math.round(mouse.y) + 7, '#ffffff'); }
  /** how far along the work is */
  function drawWorkBar(g, camX, camY) { const u = pl.use; if (!u || !u.at || !(u.dur > 0.3)) return; const x = Math.round(u.at[0] - camX), y = Math.round(u.at[1] - camY) - 24, w = 22, k = Math.min(1, u.t / u.dur); g.fillStyle = '#000'; g.fillRect(x - w / 2 - 1, y - 1, w + 2, 4); g.fillStyle = '#fff'; g.fillRect(x - w / 2, y, Math.round(w * k), 2); }

  // ---- drawing them. A door is a row of upright strips, a window a low wall with a pane standing on it
  const doorStage = d => d.wear < 0.2 ? 0 : d.wear < 0.5 ? 1 : d.wear < 0.85 ? 2 : 3, PANE = [176, 220, 232], FRAME = [74, 56, 38], FRAME2 = [112, 86, 58], ONE = [1, 1, 1];
  /** bits of glass on the floor either side: cb(x, y, bright) */
  function shards(w, cb) { let s = w.seed + 3; const r = () => (s = (s * 16807 + 11) % 2147483647) / 2147483647; for (let k = 0; k < 15; k++) { const o = (k < 10 ? w.out || 1 : -(w.out || 1)) * (8 + r() * (k < 10 ? 13 : 5)), a = (r() - 0.5) * 18, b = r() < 0.35; cb(Math.round(w.tx * TILE + 8 + (w.across ? a : o)), Math.round(w.ty * TILE + 8 + (w.across ? o : a)), b); } }
  /** the opening a door hangs in. In a wall that runs left to right the wall carries on over it on a beam; in one that runs
   *  up and down there's a frame on either side of the panel. box(colour, x, y, w, h, alpha), top(x, y, which wall art) */
  function doorway(d, box, top) {
    const x = d.tx * TILE, y = d.ty * TILE, B = window.Doors.BEAM;
    if (d.gate) { if (top) for (const [px, py] of d.across ? [[0, 14], [13, 14]] : [[6, 1], [6, 15]]) { box(FRAME2, x + px, y + py - 20, 3, 20, 1); box(FRAME, x + px + 2, y + py - 20, 1, 20, 1); box([181, 150, 108], x + px, y + py - 20, 3, 1, 1); } return; }
    if (d.across) {
      if (!top) { if (d.shut) { if (d.joltT < 0.5) box([12, 10, 8], x, y + TILE - WALL_H + B, TILE, WALL_H - B, 0.9); } else { box([0, 0, 0], x, y + TILE - WALL_H + B, TILE, 5, 0.42); box([0, 0, 0], x, y + TILE - WALL_H + B + 5, TILE, 5, 0.22); } return; }      // (the shade under it, on the floor)
      top(x, y - WALL_H, (d.tx * 7 + d.ty * 13) & 3); if (!wallAt(d.tx, d.ty - 1)) box([181, 173, 151], x, y - WALL_H, TILE, 1, 1);
      box(FRAME2, x, y + TILE - WALL_H, TILE, 1, 1); box(FRAME, x, y + TILE - WALL_H + 1, TILE, B - 1, 1);
      return;
    }
    if (top) return;
    // (the face of the wall above it is what shows here: posts on it)
    for (const o of [3, 11]) box(FRAME, x + o, y - WALL_H, 2, WALL_H, 1); box(FRAME2, x + 3, y - WALL_H, 10, 1, 1);
  }
  function drawDoorsGL(r, cxf, cyf, dep, lit, WL, LT, camX, camY) {
    const D = window.Doors, H = D.HEIGHT, AY = AT.extraY, E = 0.0002, on = (x, y) => x > camX - 30 && x < camX + VW + 32 && y > camY - 30 && y < camY + VH + 50;
    for (const w of doors.panes(camX - 48, camY - 48, camX + VW + 48, camY + VH + 66)) {
      const wx = w.tx * TILE, wy = w.ty * TILE; if (!on(wx + 8, wy + 8)) continue;
      const x = wx - cxf, y = wy - cyf, d = dep(y + TILE), h = (w.tx * 7 + w.ty * 13) & 3, below = fixedAt(w.tx, w.ty + 1);
      if (!below) { r.sprite(x, y + TILE - SILL, TILE, SILL, AT.front + h * TILE, wallV(skinFAt(w.tx, w.ty)) + WALL_H - SILL, d, null, WL); r.rect(x, y + TILE - SILL, TILE, 1, d - E, EC_TOP, lit); }
      r.sprite(x, y - SILL, TILE, TILE, AT.top + h * TILE, wallV(skinAt(w.tx, w.ty)), d, null, WL);
      const L = LT(wx + 8, wy + (w.across ? 20 : 8)) || ONE, l = [L[0], L[1], L[2]], col = (c, k = 1) => [c[0] * l[0] * k, c[1] * l[1] * k, c[2] * l[2] * k];
      if (w.across) {
        const f = y + 9, dp = d - 2 * E, top = f - H - 1, bot = f - SILL, end = !doors.paneAt(w.tx + 1, w.ty), start = !doors.paneAt(w.tx - 1, w.ty);
        r.rect(x, top, TILE, 2, dp, col(FRAME2)); r.rect(x, top + 2, TILE, 1, dp, col(FRAME)); r.rect(x, bot - 1, TILE, 1, dp, col(FRAME)); r.rect(x, bot, TILE, 1, dp, col(FRAME2));
        if (start) r.rect(x, top, 1, bot - top, dp - E, col(FRAME)); r.rect(end ? x + TILE - 1 : x + TILE - 1, top, 1, bot - top, dp - E, col(FRAME));
        if (w.glass) { r.glass(x, top + 3, TILE, bot - top - 4, dp - E, col(PANE), 0.34); for (let k = 0; k < 5; k++) { r.glass(x + 4 + k, bot - 3 - k, 1, 2, dp - 2 * E, col([255, 255, 255]), 0.4); r.glass(x + 8 + k, bot - 2 - k, 1, 1, dp - 2 * E, col([255, 255, 255]), 0.3); } }
        else for (let k = 0; k < 7; k++) { const q = (w.seed * (k + 3) * 7) % 15, t = 1 + (w.seed * (k + 1)) % 3; r.glass(x + q, k % 3 ? bot - 1 - t : top + 3, 1, t, dp - E, col(PANE), 0.75); }
      } else {
        const dp = dep(y + TILE) - E, cx = x + 7, y0 = y - H, end = !doors.paneAt(w.tx, w.ty + 1);
        r.rect(cx, y0, 2, TILE, dp - E, col(FRAME2)); r.rect(cx, y0 + TILE - 1, 2, end ? H - SILL : 1, dp - E, col(FRAME));
        r.rect(cx - 1, y - SILL, 4, TILE, dp + E * 0.5, col(FRAME, 0.9));
        if (w.glass) { r.glass(cx - 1, y0, 4, TILE + 6, dp - 1.5 * E, col(PANE), 0.32); r.glass(cx + 2, y0 + 3, 1, 8, dp - 2 * E, col([255, 255, 255]), 0.5); }
      }
      if (!w.glass && w.out) shards(w, (sx, sy, b) => r.rect(sx - cxf, sy - cyf, 1, 1, 0.9985, b ? [240, 252, 255] : [150, 190, 200], lit));
    }
    for (const d of doors.around(camX - 48, camY - 48, camX + VW + 48, camY + VH + 66)) {
      if (!on(d.cx, d.cy)) continue;
      // lit by the ground in front of the face you see; edge on, by the brighter side. Shut in its wall, it's shaded with the wall, pixel by pixel
      const a = d.a0 + d.a, mx = d.hx + Math.cos(a) * 7, my = d.hy + Math.sin(a) * 7, flush = d.across && (d.shut || Math.abs(d.a) < 0.45), FL = flush && lit, nx = -Math.sin(a), ny = Math.cos(a);
     
      let L = ONE; if (lit) { const n = flush ? [[0, 6]] : d.shut || Math.abs(d.a) < 0.3 ? [[-11, 0], [11, 0]] : [[nx * 6, ny * 6], [-nx * 6, -ny * 6]], q = [0, 0, 0]; for (const [ox, oy] of n) { const t = LT(mx + ox, my + oy); if (t[0] + t[1] + t[2] > q[0] + q[1] + q[2]) { q[0] = t[0]; q[1] = t[1]; q[2] = t[2]; } } L = q; }
      const dim = Math.min(1, (L[0] + L[1] + L[2]) * 0.8), sh = 0.82 + 0.18 * Math.abs(Math.cos(a)), l = [L[0] * sh, L[1] * sh, L[2] * sh], T = D.TOPC[d.mat], N = D.ENDC[d.mat], u0 = AT.door[d.mat] + doorStage(d) * 17;
      const top = [T[0] * L[0], T[1] * L[1], T[2] * L[2]], end = [N[0] * L[0], N[1] * L[1], N[2] * L[2]];
      doorway(d, (c, x, y, W, K, a) => { if (a < 1) r.glass(x - cxf, y - cyf, W, K, 0.998, c, a * dim); else r.rect(x - cxf, y - cyf, W, K, dep(d.ty * TILE + 0.5 - cyf) - E, c, lit); }, null);
      // the wall over the doorway hides whoever is under it, like any wall
      { const rd = dep(d.ty * TILE + TILE - cyf); doorway(d, (c, x, y, W, K) => r.rect(x - cxf, y - cyf, W, K, rd - E, c, lit), (x, y, h) => r.sprite(x - cxf, y - cyf, TILE, TILE, AT.top + h * TILE, wallV(skinAt(d.tx, d.ty)), rd, null, WL)); }
      doors.strips(d, (x, ty, deep, foot, u, side, face) => {
        const X = x - cxf, dp = dep(foot - cyf);
        if (deep > 0) r.rect(X, ty - cyf, 1, deep, dp, FL ? T : top, FL); const K = foot - face; if (K <= 0) return;
        if (side) r.rect(X, face - cyf, 1, K, dp, FL ? N : end, FL); else r.sprite(X, face - cyf, 1, K, u0 + Math.floor(u * 16), AT.doorY + H - K, dp, null, FL ? WL : l);
        if (!side) for (const q of d.holes) if (q[0] === Math.floor(u * 14)) r.rect(X, foot - q[1] - cyf, 1, 1, dp - E, [16, 12, 9]);
      });
    }
  }
  const rgbS = c => `rgb(${c[0]},${c[1]},${c[2]})`;
  function drawDoorCell(g, q, camX, camY) {
    const [d, x, ty, deep, foot, u, side, face] = q, D = window.Doors, H = D.HEIGHT, X = x - camX, K = foot - face;
    if (q.length < 3) {
      const roof = q.length === 2;
      doorway(d, (c, a, b, W, k, al) => { g.globalAlpha = al; g.fillStyle = rgbS(c); g.fillRect(a - camX, b - camY, W, k); g.globalAlpha = 1; }, roof ? (a, b, h) => g.drawImage(WALLS.top[h + 4 * skinAt(d.tx, d.ty)], a - camX, b - camY) : null); return;
    }
    if (deep > 0) { g.fillStyle = rgbS(D.TOPC[d.mat]); g.fillRect(X, ty - camY, 1, deep); } if (K <= 0) return;
    if (side) { g.fillStyle = rgbS(D.ENDC[d.mat]); g.fillRect(X, face - camY, 1, K); return; }
    g.drawImage(DOOR_ART[d.mat][doorStage(d)], Math.floor(u * 16), H - K, 1, K, X, face - camY, 1, K);
    for (const h of d.holes) if (h[0] === Math.floor(u * 14)) { g.fillStyle = '#100c09'; g.fillRect(X, foot - h[1] - camY, 1, 1); }
  }
  function drawWindowCanvas(g, w, x, y, h) {
    const H = window.Doors.HEIGHT, R = (c, a, b, W, K, al = 1) => { g.globalAlpha = al; g.fillStyle = rgbS(c); g.fillRect(a, b, W, K); g.globalAlpha = 1; };
    if (!w.glass && w.out) shards(w, (sx, sy, b) => R(b ? [240, 252, 255] : [150, 190, 200], sx - w.tx * TILE + x, sy - w.ty * TILE + y, 1, 1));
    if (!fixedAt(w.tx, w.ty + 1)) { g.drawImage(WALLS.front[h + 4 * skinFAt(w.tx, w.ty)], 0, WALL_H - SILL, TILE, SILL, x, y + TILE - SILL, TILE, SILL); R([181, 173, 151], x, y + TILE - SILL, TILE, 1); }
    g.drawImage(WALLS.top[h + 4 * skinAt(w.tx, w.ty)], x, y - SILL);
    if (w.across) {
      const f = y + 9, top = f - H - 1, bot = f - SILL, start = !doors.paneAt(w.tx - 1, w.ty);
      R(FRAME2, x, top, TILE, 2); R(FRAME, x, top + 2, TILE, 1); R(FRAME, x, bot - 1, TILE, 1); R(FRAME2, x, bot, TILE, 1); if (start) R(FRAME, x, top, 1, bot - top); R(FRAME, x + TILE - 1, top, 1, bot - top);
      if (w.glass) { R(PANE, x, top + 3, TILE, bot - top - 4, 0.34); for (let k = 0; k < 5; k++) { R([255, 255, 255], x + 4 + k, bot - 3 - k, 1, 2, 0.4); R([255, 255, 255], x + 8 + k, bot - 2 - k, 1, 1, 0.3); } }
      else for (let k = 0; k < 7; k++) { const q = (w.seed * (k + 3) * 7) % 15, t = 1 + (w.seed * (k + 1)) % 3; R(PANE, x + q, k % 3 ? bot - 1 - t : top + 3, 1, t, 0.75); }
    } else {
      const cx = x + 7, y0 = y - H, end = !doors.paneAt(w.tx, w.ty + 1); R(FRAME, cx - 1, y - SILL, 4, TILE); R(FRAME2, cx, y0, 2, TILE); R(FRAME, cx, y0 + TILE - 1, 2, end ? H - SILL : 1);
      if (w.glass) { R(PANE, cx - 1, y0, 4, TILE + 6, 0.32); R([255, 255, 255], cx + 2, y0 + 3, 1, 8, 0.5); }
    }
  }


  // ---------------------------------------------------------------- throwables (boom.js has their numbers and how they look)
  window.Particles.define('boomsparks', {walls: 1, count: [30, 40], life: [.25, .8], speed: [60, 330], spread: Math.PI * 2, vz: [10, 190], gravity: 330, drag: .22, bounce: .3, size: [1, 1], streak: .035, colors: ['#fffbe0', '#ffd45c', '#ff8a24', '#b8330f'], layer: 'high', blend: 'lighter'});
  window.Particles.define('boomember', {walls: 1, count: [10, 18], life: [.9, 2.4], speed: [6, 60], spread: Math.PI * 2, jitter: 9, vz: [20, 110], gravity: 18, drag: .28, size: [1, 1], colors: ['#ffd45c', '#ff8a24', '#d6430f', '#6e1c0e'], layer: 'high', blend: 'lighter'});
  window.Particles.define('fireember', {walls: 1, count: [1, 1], life: [.7, 1.9], speed: [3, 22], spread: Math.PI * 2, jitter: 4, vz: [26, 70], gravity: -10, drag: .45, size: [1, 1], colors: ['#fff0a8', '#ffc24a', '#ff8a24', '#d6430f', '#6e1c0e'], layer: 'high', blend: 'lighter'});
  window.Particles.define('flashsparks', {walls: 1, count: [34, 46], life: [.12, .5], speed: [90, 380], spread: Math.PI * 2, vz: [10, 160], gravity: 240, drag: .1, size: [1, 1], streak: .03, colors: ['#ffffff', '#e8f4ff', '#b9d8ff'], layer: 'high', blend: 'lighter'});
  window.Particles.define('paperbits', {walls: 1, count: [1, 2], life: [1, 2.2], speed: [20, 110], spread: Math.PI * 2, vz: [60, 170], gravity: 90, drag: .1, size: [2, 1], colors: ['#c0382c', '#8a241b', '#d8b48a'], layer: 'high'});
  window.Particles.define('fusespark', {count: [1, 3], life: [.08, .28], speed: [10, 60], spread: Math.PI * 2, vz: [10, 60], gravity: 120, size: [1, 1], colors: ['#ffffff', '#ffe27a', '#ff9a2e'], layer: 'high', blend: 'lighter'});
  window.Particles.define('spoon', {count: [1, 1], life: [1.1, 1.5], speed: [25, 45], spread: 1, vz: [70, 100], gravity: 330, bounce: .4, drag: .5, size: [2, 2], colors: ['#c2c7cc', '#9aa1a9'], layer: 'high'});
  const BM = window.Boom, lives = [];                 // lives: the ones in the air or on the floor with their fuse running
  fx.solid = (x, y) => { const v = solidAt(x, y); return v && v !== 5; }; fx.veiled = (x, y) => boom.clouds.length > 0 && boom.thick(x, y) > 0.5; fx.covered = (x, y, z) => { const tx = Math.floor(x / TILE), ty = Math.floor((y - z + WALL_H) / TILE); const v = at(tx, ty), w = v && v !== 5; return ty * TILE > y && !!w || z > 0 && ty * TILE <= y - TILE && !!w && y - z < ty * TILE - WALL_H + 6; };      // (behind a wall, or up over the far edge of one)
  const smokeOpen = (tx, ty, windows) => { const v = at(tx, ty); if (!v || v === 5) return true; if (v !== 2 || !windows) return false; const w = doors.paneAt(tx, ty); return !!w && !w.glass && !w.boards; };      // a smoke bomb gets out through a broken window too; a blast's fire doesn't go round through one
  /** a gas mask, or the hazmat hood: smoke and spores are much less in the way */
  const filtered = w => { const h = w.inv.wear.head; return !!w.inv.wear.face && w.inv.wear.face.key === 'gasmask' || !!h && h.key === 'hazmat_head'; };
  /** everybody standing round there, as pictures: flames behind them are cut out where they stand (boom.js) */
  function bodiesIn(x0, y0, x1, y1) {
    const L = [], put = (im, col, face, x, y) => { if (im) L.push({y, im, sx: col * S.w, sy: face * S.h, w: S.w, h: S.h, px: x - S.w / 2, py: y - S.foot}); };
    if (horde.count) { const n = horde.query(x0, y0, x1, y1, fireBuf); for (let k = 0; k < n && L.length < 60; k++) { const i = fireBuf[k]; if (horde.alive[i] && !horde.down[i] && horde.lastCol[i] >= 0) put(ZOMB[horde.variant[i]], horde.lastCol[i], horde.face[i], horde.x[i], horde.y[i]); } }
    for (const w of folk) if (!w.down && w.x > x0 && w.x < x1 && w.y > y0 && w.y < y1) as(w, () => put(plSheet || SURV, S.seq[pl.anim][0] + pl.frame, pl.face, pl.x, pl.y + (pl.limpY || 0)));
    return L;
  }
  const fireBuf = new Int32Array(300), alightL = [];
  /** whoever is on fire and on the screen */
  function burners() {
    alightL.length = 0; for (const w of folk) if (w.fire > 0 && !(w.down && w.down.dead)) alightL.push({x: w.x, y: w.y, id: w === ME ? 1 : 2 + folk.indexOf(w), low: !!w.down});
    for (const u of flaming.keys()) { if (alightL.length > 40) break; const i = hb._index(u); if (i >= 0 && horde.alive[i] && Math.abs(horde.x[i] - cam.x) < VW * 0.56 && Math.abs(horde.y[i] - cam.y) < VH * 0.65) alightL.push({x: horde.x[i], y: horde.y[i], id: u % 97, low: !!horde.down[i]}); }
    return alightL;
  }
  /** a bit of ground catches: burnt black in the middle, brown and patchy at the rim */
  function charGround(f, c) {
    const rim = boom._rim(f, c); for (let q = 0; q < 256; q++) { const x = c.i * 16 + (q & 15), y = c.j * 16 + (q >> 4), d = rim[q], n = BM.noise(x, y), a = 0.82 * (1 - d * d * 1.1) + (n - 0.55) * 0.75 + (BM.noise(x * 3, y * 3 + 40) - 0.5) * 0.3; if (a < 0.14) continue; const k = a > 0.5 ? 0 : 1; groundPut(x, y, k ? 52 : 26, k ? 38 : 21, k ? 27 : 18, Math.min(0.86, a)); }
  }
  const boom = new BM.Effects({char: charGround, bodies: bodiesIn, burners, glob: (x, y) => { if (boom.fires.length < 26 && !at(Math.floor(x / TILE), Math.floor(y / TILE))) { boom.light(x, y, 9, 3.5 + Math.random() * 4, {burn: 6, hot: true, small: true}); Snd.play('ignite', {x, y, vol: 0.35, rate: 1.3, merge: 0.08}); } }, mask: () => filtered(ME) ? 1 : 0, fx, solid: (x, y) => solidAt(x, y), wall: (tx, ty) => !!at(tx, ty), open: smokeOpen, ver: () => doors.ver, me: () => pl.down && pl.down.dead ? null : [pl.x, pl.y], lightAt: (x, y) => { if (lightMode === 'day') return [1, 1, 1]; const s = light.sample(x, y); return [Math.min(1, s[0] * 0.72), Math.min(1, s[1] * 0.72), Math.min(1, s[2] * 0.72)]; }, dust: (x, y) => groundDust(x, y) || ['#d8c48e', '#b79f6c', '#8f7a50']});
  const boomOf = it => it && window.Inv.def(it).boom ? BM.K[window.Inv.def(it).boom] : null;
  let bombPress = false;
  function boomButtons(e) {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    const L = !!(e.buttons & 1), R = !!(e.buttons & 2); if (!e.buttons) bombPress = false;
    if (R && pl.nade) { putBack(); return; }
    if (L && !pl.nade && bombPress && boomOf(pl.inv.hand) && !(ui && ui.open)) armNade(); else if (!L && pl.nade) pl.nade.go = true;
  }
  /** the pin comes out (or the fuse is lit); it stays in your hand until you let go */
  function armNade() {
    const it = pl.inv.hand, K = boomOf(it); if (!K || pl.down || pl.shove || pl.nade || pl.toss > 0) return false;
    if (pl.use) cancelUse(); pl.throwT = -1; pl.nade = {kind: window.Inv.def(it).boom, K, it, t: 0, ready: false, go: false, fuse: K.fuse}; Snd.play(K.lit || K.rag ? 'strike' : 'pinpull', {vol: 1}); pokeHud(); if (NET.role) { if (pl === ME && NET.invNow) NET.invNow(); NET.did('ar'); } return true;
  }
  /** changed your mind: the pin goes back in, the fuse is pinched out */
  function putBack() { const N = pl.nade; if (!N) return; pl.nade = null; if (NET.role) NET.did('pb'); Snd.play(N.K.lit ? 'strike' : 'pickmetal', {vol: 0.7, rate: N.K.lit ? 0.6 : 1.3}); pokeHud(); }
  /** the throw that lands (almost) where you point: [vx, vy, vz], as far as an arm can throw it */
  function nadeVel(K) {
    const ox = pl.x + pl.ax * 6, oy = pl.y + pl.ay * 3 + 1; let dx = pl.ax * 130, dy = pl.ay * 130;
    if (pl.drive) { dx = pl.drive.tx - ox; dy = pl.drive.ty - oy; } else if (mouse.inside && !touchVec) { dx = camLeft() + mouse.x - ox; dy = camTop() + mouse.y - oy; }
    const D = Math.hypot(dx, dy) || 1, d = Math.max(14, Math.min(K.reach * (0.7 + 0.3 * body.shove) * cv(pl).reach, D)) * (K.fuse === 0 ? 1 : 0.86), T = 0.34 + d / 430; return [dx / D * d / T, dy / D * d / T, (0.5 * GRAV * T * T - 14) / T];
  }
  function tossNade(v) {
    const N = pl.nade, K = N.K, it = pl.inv.take({k: 'hand'}, 1); pl.nade = null; if (!it) return null; if (NET.role) NET.did('nt', [Math.round(v[0]), Math.round(v[1]), Math.round(v[2]), Math.round(N.fuse * 1000) / 1000]);
    const e = spawnItem(it, pl.x + pl.ax * 6, pl.y + pl.ay * 3 + 1, {z: 14, vx: v[0], vy: v[1], vz: v[2], va: (pl.ax >= 0 ? 1 : -1) * (12 + Math.random() * 8)});
    if (pl === ME && cf(pl, 'nadeback') && Math.random() < 0.25) { const q = window.Inv.make(it.key, 1); if (!pl.inv.hand) pl.inv.hand = q; else pl.inv.add(q); pl.inv.ver++; } e.live = {kind: N.kind, K, t: 0, fuse: N.fuse, by: pl, pvx: v[0], pvy: v[1], snd: 0}; lives.push(e); pl.toss = 0.26;
    Snd.play('grenadethrow', {vol: 0.9}); if (!K.lit && !K.rag) { Snd.play('lever', {vol: 0.7}); fx.emit('spoon', pl.x, pl.y, {z: 17, dir: Math.atan2(pl.ay, pl.ax) + 1.6}); }
    pokeHud(); return e;
  }
  /** the one in your hand */
  function holdNade(dt) {
    if (pl.toss > 0) pl.toss -= dt;
    const N = pl.nade;
    if (N) {
      if (pl.inv.hand !== N.it || (ui && ui.open)) { if (N.ready && pl.inv.hand === N.it) putBack(); else pl.nade = null; }
      else {
        N.t += dt; if (!N.ready && N.t >= N.K.prime * (cf(pl, 'pin') ? 0.5 : 1)) { N.ready = true; if (N.K.lit) N.lit = true; }
        if (N.K.rag && N.ready) { const [x, z] = wickInHand(N.it.key); if (Math.random() < dt * 34) fx.emit('flame', x, pl.y + 1, {z, count: [1, 1]}); const q = openPoint(pl.x, pl.y - 1, x, pl.y); ragLight(N, q[0], q[1]); }
        if (!N.lit && N.ready && N.K.fuse > 0 && !N.K.rag && pl === ME && cf(pl, 'cook')) { const was = N.fuse; N.fuse -= dt; if (Math.ceil(was * 2) !== Math.ceil(N.fuse * 2)) Snd.play('beep', {vol: 0.35, rate: 1 + 0.5 * (1 - N.fuse / N.K.fuse)}); if (N.fuse <= 0) { const it = pl.inv.take({k: 'hand'}, 1); pl.nade = null; if (it) { const x = pl.x + pl.ax * 5, y = pl.y + pl.ay * 4; if (NET.role) NET.did('bl', [N.kind, Math.round(x), Math.round(y)]); NET.world(() => blast(x, y, N.K, N.kind)); } return; } }
        if (N.lit) { N.fuse -= dt; const [x, z] = wickInHand(N.it.key); fuseAt(N, x, pl.y + 1, z, dt); }
        if (pl.down) { if (N.ready) { const v = [pl.ax * 14, pl.ay * 10, 20]; tossNade(v); } else pl.nade = null; }      // knocked over with the pin out: it's on the floor beside you
        else if (N.lit && N.fuse <= 0) { const it = pl.inv.take({k: 'hand'}, 1); pl.nade = null; if (it) { const x = pl.x + pl.ax * 5, y = pl.y + pl.ay * 4; if (NET.role) NET.did('bl', [N.kind, Math.round(x), Math.round(y)]); NET.world(() => blast(x, y, N.K, N.kind)); } }
        else if (N.go && N.ready) tossNade(nadeVel(N.K));
      }
    }
  }
  /** the ones in the air and on the floor */
  function updateNades(dt) {
    holdNade(dt);
    for (let k = lives.length - 1; k >= 0; k--) {
      const e = lives[k], L = e.live; L.t += dt; let go = false; if (!at(Math.floor(e.x / TILE), Math.floor(e.y / TILE))) L.free = [e.x, e.y];
      if (L.K.rag) { const [x, z] = wickOn(e, e.it.key); if (Math.random() < dt * 44) fx.emit('flame', x, e.y, {z: Math.max(0, z), count: [1, 1]}); ragLight(L, e.x, e.y); } if (L.trail && Math.random() < dt * 60) fx.emit('impactsmoke', e.x, e.y, {z: e.z, count: [1, 1]});
      if (L.K.lit) { const [x, z] = wickOn(e, e.it.key); fuseAt(L, x, e.y, Math.max(0, z), dt); L.fuse -= dt; go = L.fuse <= 0; }
      else if (L.K.fuse > 0) { L.fuse -= dt; go = L.fuse <= 0; }
      else {
        const turned = e.vx * L.pvx < 0 || e.vy * L.pvy < 0; go = L.t > L.K.arm && (e.landed || turned || !!e.hit || e.rest) || L.t > 5;
        if (!go && L.t > L.K.arm && e.z < 28) { const n = horde.query(e.x - 8, e.y - 8, e.x + 8, e.y + 10, zbuf); for (let q = 0; q < n && !go; q++) go = !!horde.alive[zbuf[q]] && Math.hypot(horde.x[zbuf[q]] - e.x, horde.y[zbuf[q]] - e.y) < 9; for (const w of folk) if (w !== L.by && !w.down && Math.hypot(w.x - e.x, w.y - e.y) < 9) go = true; }
      }
      L.pvx = e.vx; L.pvy = e.vy; if (!go) continue;
      if (NET.role && L.by && L.by !== pl && folk.includes(L.by) && !NET.owned(L.by) && (L.wait = (L.wait || 0) + dt) < 0.8) { e.vx = e.vy = 0; continue; }          // (somebody else's: his word for where)
      lives.splice(k, 1); removeItem(e); const w = at(Math.floor(e.x / TILE), Math.floor(e.y / TILE)) && L.free, bx = Math.round(w ? L.free[0] : e.x), by = Math.round(w ? L.free[1] : e.y); if (NET.role && L.by && folk.includes(L.by) && NET.owned(L.by)) as(L.by, () => NET.did('bo', [L.kind, bx, by])); blast(bx, by, L.K, L.kind, L.by);          // (against a wall: on the side it came from)
    }
    ragLights(); boom.update(dt); updateFires(dt);
  }
  function fuseAt(N, x, y, z, dt) {
    fx.emit('fusespark', x, y, {z}); if ((N.snd = (N.snd || 0) - dt) <= 0) { N.snd = 0.95; Snd.play('fuse', {x, y, vol: 1}); }
    if (Math.random() < dt * 22) flashLight(x, y, 60, 0.7, [1, 0.72, 0.35], 0.06);
  }

  // ---- what a blast does
  const SPLINTER = Object.assign({}, GN.DEFS.ak47, {key: 'splinter', name: 'Splinter', damage: 17, speed: 8200, range: 128, falloff: [70, 0.4], pierce: 0, wallPierce: 0, ricochet: 0.12, knock: 45, stun: {chance: 0, dur: 0, near: 0, splash: 0}, tracer: {len: 22, head: '#fffbe6', mid: '#ffc24a', tail: '#b8480f'}});
  /** can the blast get from (x, y) to there? walls and shut doors stop it, windows don't */
  function open2(x, y, tx, ty) { const d = Math.hypot(tx - x, ty - y); return d < 2 || !GN.castWall(x, y, (tx - x) / d, (ty - y) / d, d, TILE, wallAt) && !doors.blocks(x, y, tx, ty); }
  const force = (K, d) => d <= K.core ? 1 : d >= K.R ? 0 : Math.pow(1 - (d - K.core) / (K.R - K.core), 1.35);
  function blast(x, y, K, kind, who) { if (who && K.dmg && cv(who).boomDmg !== 1) K = {...K, dmg: K.dmg * cv(who).boomDmg}; if (who && K.fire && cf(who, 'longfire')) K = {...K, fire: K.fire * 1.5}; bombBy = who || null; try { as(ME, () => blastNow(x, y, K, kind)); } finally { bombBy = null; } if (who === ME && K.dmg && !K.secs && !K.spore && !K.flare) for (const w of folk) if (force(K, Math.hypot(w.x - x, w.y - y)) > 0.02 && open2(x, y, w.x, w.y)) oops(w); }
  function blastNow(x, y, K, kind) {
    if (K.dmg) noiseAt('blast', x, y, 950, 22);
    if (kind === 'molotov') { ignite(x, y, K, kind); return; }
    if (K.spore) { boom.cloud(x, y, K.R, K.spore * (outdoors(x, y) ? 1 : 1.4), 'spore'); if (boom.clouds.length) boom.clouds[boom.clouds.length - 1].by = bombBy;       // (under a roof it hangs about longer)
      Snd.play('sporeburst', {x, y, vol: 1.1, rate: 0.95 + Math.random() * 0.1}); Snd.play('sporedrift', {x, y, vol: 0.9, delay: 0.12}); fx.emit('sporepuff', x, y, {z: 6, count: [24, 34], speed: [20, 90]}); return; }
    if (K.flare) { const F = boom.light(x, y, 9, K.flare, {burn: K.burn, flare: true}); F.by = bombBy; fireStart(F); Snd.play('ignite', {x, y, vol: 1}); fx.emit('flashsparks', x, y, {z: 4, count: [10, 14], speed: [20, 90]}); return; }
    if (K.secs) { boom.cloud(x, y, K.R, K.secs * (outdoors(x, y) ? 1 : 1.4)); Snd.play('smokehiss', {x, y, vol: 1}); fx.emit('boomember', x, y, {z: 3, count: [3, 5]}); return; }
    if (kind === 'flashbang' || K.flash) { flashbang(x, y, K); if (K.bang) { Snd.play(K.bang, {x, y, vol: 1.2}); Snd.play('explosionenergy', {x, y, vol: 0.6, rate: 1.2}); for (let q = 0; q < 26; q++) later(q * 0.03, () => { const a = Math.random() * 6.283, d = Math.random() * 60; fx.emit('flashsparks', x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, {z: 4 + Math.random() * 20, count: [2, 4], speed: [10, 60]}); }); } return; }
    const P = K.power, big = kind === 'dynamite' || kind === 'shellhigh', BANG = K.bang || 'explosion', lil = P < 0.5;
{ const V = big ? 1.25 : 1, m = big ? 0.8 : kind === 'impact' ? 1.12 : 1; Snd.duck(Math.max(0, 1 - Math.hypot(pl.x - x, pl.y - y) / 420)); Snd.play('boomcrack', {x, y, vol: (lil ? 0.7 : 1.1) * V, rate: m}); Snd.play(BANG, {x, y, vol: (lil ? 0.9 : 1.5) * V, rate: lil ? 1.15 + Math.random() * 0.25 : m}); Snd.play('boomsub', {x, y, vol: (lil ? 0.8 : 1.5) * V, rate: big ? 0.85 : 1}); if (big) Snd.play('explosion', {x, y, vol: 1.3, rate: 0.62, delay: 0.03}); }
    const fly = NET.role ? diceOf(1 + Math.abs(Math.round(x) * 7919 + Math.round(y) * 104729) % 1e9) : Math.random;          // (what it throws about flies the same way on every computer)
    if (!K.kids && kind === 'grenade' && bombBy && cf(bombBy, 'cluster')) K = {...K, kids: 3}; if (bombBy && cf(bombBy, 'bstun')) { const n = horde.count ? horde.query(x - K.R * 1.6, y - K.R * 1.6, x + K.R * 1.6, y + K.R * 1.6, boomBuf) : 0; for (let q = 0; q < n; q++) { const i = boomBuf[q]; if (horde.alive[i] && NET.mayZ(i) && Math.hypot(horde.x[i] - x, horde.y[i] - y) < K.R * 1.6) { horde.stunCd[i] = 0; horde.stun(i, 2.2); } } }
    if (K.kids) for (let q = 0; q < K.kids; q++) { const a = (q + fly() * 0.7) / K.kids * 6.283, v = 26 + fly() * 52, e = spawnItem(window.Inv.make('shellhe'), x + Math.cos(a) * 3, y + Math.sin(a) * 2, {z: 8, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.8, vz: 110 + fly() * 70, va: 18}); e.live = {kind: 'bomblet', K: BM.K.bomblet, t: 0, fuse: 0.5 + q * 0.13 + fly() * 0.12, by: kind === 'grenade' ? bombBy : null, pvx: 0, pvy: 0, snd: 0}; lives.push(e); }
    if (K.frags) Snd.play('shrapnelburst', {x, y, vol: 0.5, rate: 1.1}); Snd.play('boomdirt', {x, y, vol: big ? 1.1 : 0.9, delay: 0.55});
    flashLight(x, y, 300 * Math.sqrt(P), 3, [1, 0.88, 0.66], 0.07); later(0.06, () => flashLight(x, y, 230 * Math.sqrt(P), 2, [1, 0.62, 0.28], 0.12)); later(0.17, () => flashLight(x, y, 150 * Math.sqrt(P), 1.1, [1, 0.45, 0.16], 0.25)); later(0.41, () => flashLight(x, y, 90 * Math.sqrt(P), 0.6, [1, 0.36, 0.1], 0.35));
    // doors first: what was behind one is in the open now
    for (const d of doors.around(x - K.R, y - K.R, x + K.R, y + K.R)) {
      const e = Math.hypot(d.cx - x, d.cy - y), reach = K.R * 0.68; if (e > reach) continue; const ux = (d.cx - x) / (e || 1), uy = (d.cy - y) / (e || 1), W = GN.castWall(x, y, ux, uy, Math.max(0, e - 9), TILE, wallAt); if (W) continue;
      doors.strike(d, {by: 'blast', dmg: K.breach * Math.pow(1 - e / reach * 0.85, 1.2), dx: ux, dy: uy, x: d.cx, y: d.cy, power: 1});
    }
    lampsBlast(x, y, K.R * 0.75); decorBlast(x, y, K.R * 0.75, K.dmg * 0.6); for (const p of works.list.slice()) { const e = Math.hypot(p.x - x, p.y - y), far = K.R * 0.75; if (e > far || p.dead || p.door || e > 14 && !p.win && !open2(x, y, p.x, p.y)) continue; const l = e || 1; works.hurt(p, K.breach * 1.1 * Math.pow(1 - e / far * 0.85, 1.2), {by: 'blast', dx: (p.x - x) / l, dy: (p.y - y) / l, x: p.x, y: p.y}); }
    const reach = boom.explode(x, y, P, kind); if (K.spit) boom.spit(x, y, reach, K.spit, 78); const marks = (px, py, r, g, b, a) => { if (boom.inside(reach, px, py)) groundPut(px, py, r, g, b, a); };      // (nothing of it shows on the far side of a wall)
    // the ground: scorched in the middle, soot thrown out in streaks
    { const r = 17 * Math.sqrt(P), a0 = Math.random() * 6.283, a1 = Math.random() * 6.283; for (let j = -r | 0; j <= r; j++) for (let i = -r * 1.4 | 0; i <= r * 1.4; i++) { const a = Math.atan2(j, i), q = Math.hypot(i / 1.35, j) / (r * (1 + 0.13 * Math.sin(a * 3 + a0) + 0.09 * Math.sin(a * 7 + a1))); if (q > 1) continue; const v = Math.random(), k = 0.82 * Math.pow(1 - q, 0.62) * (0.72 + 0.4 * v); if (k < 0.08) continue; const c = q < 0.3 ? 20 : 30; marks(Math.floor(x + i), Math.floor(y + j), c + 6 * v, c * 0.86 + 5 * v, c * 0.74 + 4 * v, Math.min(0.9, k)); } }
    for (let k = 0; k < 13 + 6 * P; k++) { const a = Math.random() * 6.283, d0 = 12 + Math.random() * 8, len = (10 + Math.random() * 24) * Math.sqrt(P); for (let q = 0; q < len; q += 3) stains.patchGround(x + Math.cos(a) * (d0 + q), y + Math.sin(a) * (d0 + q) * 0.68, 'scorch', 1.4 * (1 - q / len), marks); }
    for (let k = 0; k < 18; k++) { const a = k / 18 * 6.283, W = GN.castWall(x, y, Math.cos(a), Math.sin(a), 44 * Math.sqrt(P), TILE, wallAt); if (W) { const wx = x + Math.cos(a) * (W.t + 2), wy = y + Math.sin(a) * (W.t + 2), s = stains.wallSlot(Math.floor(wx / TILE), Math.floor(wy / TILE)); if (s >= 0) stains.splatWall(s, W.ny > 0.5 ? 'front' : 'top', wx - Math.floor(wx / TILE) * TILE, W.ny > 0.5 ? 4 + Math.random() * 10 : W.ny < -0.5 ? 2 : 8, 'scorch', 1.6); fx.emit('chips', wx - Math.cos(a) * 3, wy - Math.sin(a) * 3, {z: 10, dir: a + Math.PI, count: [2, 5]}); } }
    for (const w of doors.windows) if (w.glass) { const wx = w.tx * TILE + 8, wy = w.ty * TILE + 8, e = Math.hypot(wx - x, wy - y); if (e < K.R * 1.2) { const W = GN.castWall(x, y, (wx - x) / e, (wy - y) / e, Math.max(0, e - 9), TILE, wallAt); if (!W) later(e / 5500, () => breakGlass(w, wx, wy, (wx - x) / e, (wy - y) / e, 1)); } }
    blastHorde(x, y, K, P);
    for (let r = 0; r < rag.count; r++) if (!rag.tag[r]) { const p = r * 8 + 3, dx = rag.x[p] - x, dy = rag.y[p] - y, d = Math.hypot(dx, dy); if (d < K.R && open2(x, y, rag.x[p], rag.y[p])) { jerk(r, dx, dy, 260 * P * force(K, d) + 30); liftRag(rag, r, 150 * P * force(K, d)); } }
    for (const e of items) { const dx = e.x - x, dy = e.y - y, d = Math.hypot(dx, dy) || 1, f = force(K, d); if (f < 0.05 || !open2(x, y, e.x, e.y)) continue; const w = Math.max(0.35, Math.min(1.2, 0.8 / (0.4 + window.Inv.itemWeight(e.it)))); e.rest = false; e.landed = false; e.hit = null; e.vx += dx / d * 230 * f * w; e.vy += dy / d * 190 * f * w; e.vz = 90 + 110 * f * w; e.z = Math.max(e.z, 1); e.va = (Math.random() - 0.5) * 26; }
    for (const G of gore.gibs) { const dx = G.x - x, dy = G.y - y, d = Math.hypot(dx, dy) || 1, f = force(K, d); if (f > 0.05) { G.vx += dx / d * 200 * f; G.vy += dy / d * 160 * f; G.vz = (G.vz || 0) + 130 * f; G.rest = false; } }
    for (const w of folk.slice()) NET.hit(w, ['b', Math.round(x), Math.round(y)], () => as(w, () => blastPlayer(x, y, K, P)));
    if (K.frags) for (let k = 0; k < K.frags; k++) { const a = (k + fly() * 0.8) / K.frags * 6.283; bullets.fire({x: x + Math.cos(a) * 3, y: y + Math.sin(a) * 2, z: 7 + Math.random() * 9, dir: a, owner: 1, gun: SPLINTER}); }
    const d = Math.hypot(pl.x - x, pl.y - y); shake(Math.max(0, Math.min(1, (0.55 + 0.5 * P) * (1 - d / (430 * Math.sqrt(P)))))); if (d < 420) { const k = 1 - d / 420, l = d || 1; gun.camKick[0] += (pl.x - x) / l * 26 * k * P; gun.camKick[1] += (pl.y - y) / l * 20 * k * P; later(0.14, () => shake(0.35 * k * P)); }
    if (K.fire) ignite(x, y, K, kind);
  }
  // ---- fire: on the ground (boom.fire), on people (w.fire: seconds left) and on zombies (torches by uid)
  const flaming = new Map(), WOODY = {wood: 1, plank: 1}; let fireTick = 0;
  /** the middle of what is burning, on open ground: a bottle that breaks on a wall burns in front of it, and that's where the light is, not in the wall */
  function fireMiddle(F) { let x = 0, y = 0, n = 0; for (const c of F.cells.values()) { x += c.x; y += c.y; n++; } if (!n) return [F.x, F.y]; x /= n; y /= n; let b = null, bd = 1e9; for (const c of F.cells.values()) { const d = Math.hypot(c.x - x, c.y - y); if (d < bd) { bd = d; b = c; } } return bd < 9 ? [x, y] : [b.x, b.y]; }
  function fireLight(F) { if (!F.mid) F.mid = fireMiddle(F); let lit = 0, by = false; for (const q of boom.fires) if (q !== F && q.lightId) { lit++; if (!F.flare && Math.hypot(q.mid[0] - F.mid[0], q.mid[1] - F.mid[1]) < (F.r < 20 ? 90 : 26)) by = true; }          // (one light for what burns close together: each one casts shadows)
    if (!by && lit < 9) F.lightId = light.add({static: true, dim: 0.05, x: F.mid[0], y: F.mid[1], radius: F.flare ? 235 : 70 + F.r * 1.9, color: F.flare ? [1, 0.42, 0.3] : [1, 0.58, 0.26], power: F.flare ? 1.5 : 1.25, flicker: 0.22}); }
  function fireStart(F) { fireLight(F); if (!F.small) F.snd = Snd.play('fireloop', {x: F.x, y: F.y, loop: true, follow: true, vol: F.flare ? 0.5 : F.hot ? 1.3 : 1}); }
  function ignite(x, y, K, kind) {
    if (at(Math.floor(x / TILE), Math.floor(y / TILE))) { const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE); let b = null, bd = 1e9; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { if (at(tx + i, ty + j)) continue; const X = clampN(x, (tx + i) * TILE + 1, (tx + i) * TILE + 15), Y = clampN(y, (ty + j) * TILE + 1, (ty + j) * TILE + 15), d = Math.hypot(X - x, Y - y) + Math.hypot(X - pl.x, Y - pl.y) * 0.02; if (d < bd) { bd = d; b = [X, Y]; } } if (b) [x, y] = b; }
    if (kind === 'molotov') { Snd.play('glassbreak', {x, y, vol: 1}); fx.emit('glassbits', x, y, {z: 4, count: [10, 16]}); }
    Snd.play('explosionfire', {x, y, vol: K.hot ? 1 : 0.75, rate: K.hot ? 0.9 : 1.1, dur: 2.6}); if (K.hot) Snd.play('boomcrack', {x, y, vol: 0.5}); flashLight(x, y, 170, 1.8, [1, 0.62, 0.28], 0.14);
    const F = boom.light(x, y, K.R, K.fire, {hot: !!K.hot, burn: K.burn}); F.by = bombBy; fireStart(F); boom.splash(x, y, K.R, !!K.hot);
    fx.emit('boomember', x, y, {z: 6, count: [14, 22]}); shake(0.25 * Math.max(0, 1 - Math.hypot(pl.x - x, pl.y - y) / 200));
  }
  /** everything out at once (a new map, a clean start) */
  function fireOut() { for (const F of boom.fires) { if (F.lightId) light.remove(F.lightId); if (F.snd) Snd.stop(F.snd, 0.1); } flaming.clear(); for (const w of folk) w.fire = 0; }
  function updateFires(dt) {
    for (const F of boom.fires) {
      const u = Math.min(1, F.t * 4, Math.max(0, (F.secs - F.t) / 2)); if (F.lightId) light.set(F.lightId, {dim: Math.max(0.05, u)}); else if (F.secs - F.t > 1 && (F.lookT = (F.lookT || 0.4) - dt) <= 0) { F.lookT = 0.4; fireLight(F); }        // (the one beside it has gone out: now this one gives the light)
      if (F.t >= F.secs - 0.1 && F.lightId) { light.remove(F.lightId); F.lightId = 0; if (F.snd) { Snd.stop(F.snd, 0.5); F.snd = null; } }
      if (F.hot && F.t > 2) for (const d of doors.around(F.x - F.r * 2 - 30, F.y - F.r * 2 - 30, F.x + F.r * 2 + 30, F.y + F.r * 2 + 30)) if (Math.abs(d.cx - F.x) < F.r * 2 + 30 && Math.abs(d.cy - F.y) < F.r * 2 + 30 && d.m && d.m.name === 'Wood' && !d.broken && !(d.charred > 2.5) && (boom.burning(d.cx, d.cy) || boom.burning(d.cx + 14, d.cy) || boom.burning(d.cx - 14, d.cy) || boom.burning(d.cx, d.cy + 14) || boom.burning(d.cx, d.cy - 14)) === F) { d.charred = (d.charred || 0) + dt; if (Math.random() < dt * 9) fx.emit('flame', d.cx + (Math.random() - 0.5) * 12, d.cy, {z: Math.random() * 18}); if (d.charred > 2.5) { const e = Math.hypot(d.cx - F.x, d.cy - F.y) || 1; doors.strike(d, {by: 'blast', dmg: 9e3, dx: (d.cx - F.x) / e, dy: (d.cy - F.y) / e, x: d.cx, y: d.cy, power: 0.5}); } }
    }
    // people: they catch fire standing in it, and burn on for a few seconds after. Rolling on the ground or a bottle of water puts it out sooner
    for (const w of folk) {
      if (w.down && w.down.dead) { w.fire = 0; continue; } if (!NET.owned(w)) { if (w.net && boom.fires.length && !(w.safeT > 0) && boom.burning(w.x, w.y) && !peace(boom.burning(w.x, w.y).by, w)) { w.net.hot = performance.now() + 500; w.fire = Math.max(w.fire || 0, 0.1); } if (w.fire > 0) { if (Math.random() < dt * 7) fx.emit('fireember', w.x + (Math.random() - 0.5) * 8, w.y + 1, {z: Math.random() * (w.down ? 6 : 24), count: [1, 1]}); if (Math.random() < dt * 5) boom.fume(w.x, w.y, w.down ? 6 : 26); } continue; } const F = boom.fires.length ? boom.burning(w.x, w.y) : null; if (F && !(w.safeT > 0) && !peace(F.by, w)) w.fire = Math.max(w.fire || 0, F.flare ? 1 : 3);
      if (w.fire > 0) as(w, () => {
        w.fire -= dt * (pl.down ? 3 : 1); const k = 1 - 0.8 * guardOn('torso', 'burn'), hot = F ? F.burn : 5; pl.vit.hp = Math.max(0, pl.vit.hp - hot * k * cv(pl).fireHurt * dt); pl.cause = 'fire';
        if (Math.random() < dt * 7) fx.emit('fireember', pl.x + (Math.random() - 0.5) * 8, pl.y + 1, {z: Math.random() * (pl.down ? 6 : 24), count: [1, 1]}); if (Math.random() < dt * 5) boom.fume(pl.x, pl.y, pl.down ? 6 : 26);
        if ((pl.fireT = (pl.fireT || 0) - dt) <= 0) { pl.fireT = 0.35; scorch(F && Math.random() < 0.65 ? (Math.random() < 0.5 ? 'legL' : 'legR') : HP.PARTS[(Math.random() * 6) | 0], 0.09); senses.hurt(0.3, Math.random() * 6.283); pokeHud(); if (!pl.fsnd) pl.fsnd = Snd.play('fireloop', {x: pl.x, y: pl.y, loop: true, follow: true, vol: 0.7}); if (Math.random() < 0.7) flashLight(pl.x, pl.y - 6, 70, 0.8, [1, 0.6, 0.28], 0.3); if (pl.use && pl.use.d.use !== 'wash') cancelUse(); }
        if (pl.fsnd) SND.move(pl.fsnd, pl.x, pl.y); if (w.fire <= 0 && pl.fsnd) { SND.stop(pl.fsnd, 0.3); pl.fsnd = null; }
      }); else if (w.fsnd) { SND.stop(w.fsnd, 0.3); w.fsnd = null; }
    }
    // zombies, a few times a second
    if ((fireTick -= dt) <= 0) {
      fireTick += 0.2; for (const F of boom.fires) { const n = horde.count ? horde.query(F.x - F.r * 1.8, F.y - F.r * 1.8, F.x + F.r * 1.8, F.y + F.r * 1.8, boomBuf) : 0; for (let k = 0; k < n; k++) { const i = boomBuf[k]; if (horde.alive[i] && boom.burning(horde.x[i], horde.y[i]) === F) flaming.set(horde.uid[i], {t: F.flare ? 0.8 : 3.4, burn: F.burn}); } }
      let puffs = 0; for (const [u, q] of flaming) { const i = hb._index(u); q.t -= 0.2; if (i < 0 || !horde.alive[i] || q.t <= 0) { flaming.delete(u); continue; } const x = horde.x[i], y = horde.y[i]; if (puffs < 46 && Math.abs(x - cam.x) < VW * 0.6 && Math.abs(y - cam.y) < VH * 0.7) { puffs++; fx.emit('fireember', x + (Math.random() - 0.5) * 9, y + 1, {z: 6 + Math.random() * 20, count: [1, 1]}); if (puffs < 12) boom.fume(x, y, horde.down[i] ? 5 : 27); } if (hurtZombie(i, q.burn * 0.9 + 1.5, 0, 0, 10)) flaming.delete(u); }
      sporeTick();
    }
  }
  /** in the cloud: people breathe it in. Tikis choke on it, stunned, and then don't know friend from foe any more: they go for whatever is nearest. The more
   *  of it they got, the longer. Whoever a spored one claws catches a smaller dose, so it runs through a crowd for a while and dies out */
  const MAD = 250, madFor = g => Math.min(20, 3.5 + g * 2.4);
  horde.onMad = (i, on) => { const x = horde.x[i], y = horde.y[i]; if (Math.abs(x - cam.x) < VW && Math.abs(y - cam.y) < VH) fx.emit('sporepuff', x, y, {z: 16, count: on ? [7, 11] : [3, 5], speed: [6, on ? 34 : 14]}); if (on) Snd.play('sporeburst', {x, y, vol: 0.35, rate: 1.35 + Math.random() * 0.25, merge: 0.2}); };
  /** the colour of one that has it: the light on it, pulled towards violet; it fades as it wears off */
  const sickly = [1, 1, 1], madTint = (i, L) => { const m = horde.madT[i]; if (!(m > 0)) return L; const k = Math.min(1, m / 2.5), l = L || [1, 1, 1]; sickly[0] = l[0] * (1 - 0.2 * k); sickly[1] = l[1] * (1 - 0.42 * k); sickly[2] = l[2] * (1 + 0.12 * k); if (L && L.length > 3) sickly[3] = L[3]; else sickly.length = 3; return sickly; };
  function sporeTick() {
    if (boom.clouds.some(c => c.kind === 'gas')) for (const w of folk) if (NET.owned(w) && !(w.down && w.down.dead) && !(w.safeT > 0) && boom.thick(w.x, w.y, 'gas') > 0.3) as(w, () => sporeIn(LIMBS[(Math.random() * 4) | 0], 0.012));
    if (horde.odd) { let n = 0; for (let i = (Math.random() * 3) | 0; i < horde.count && n < 24; i += 3) if (horde.madT[i] > 0 && horde.alive[i] && Math.abs(horde.x[i] - cam.x) < VW * 0.6 && Math.abs(horde.y[i] - cam.y) < VH * 0.7) { n++; fx.emit('sporepuff', horde.x[i], horde.y[i], {z: 10 + Math.random() * 16, count: [1, 1]}); } }
    const C = boom.clouds.filter(c => c.kind === 'spore'); if (!C.length) return;
    for (const w of folk) if (NET.owned(w) && !(w.down && w.down.dead) && !(w.safeT > 0) && boom.thick(w.x, w.y, 'spore', c => peace(c.by, w)) > 0.3) as(w, () => sporeIn(LIMBS[(Math.random() * 4) | 0], 0.006));
    for (const c of C) { const R = c.far + 14, n = horde.count ? horde.query(c.x - R, c.y - R, c.x + R, c.y + R, boomBuf) : 0, L = []; for (let k = 0; k < n; k++) if (horde.alive[boomBuf[k]]) L.push(horde.uid[boomBuf[k]]); for (const u of L) { const i = hb._index(u); if (i < 0 || boom.thick(horde.x[i], horde.y[i], 'spore') < 0.3) continue; const x = horde.x[i], y = horde.y[i]; const first = horde.gasT[i] <= 0; horde.gasT[i] = Math.min(8, horde.gasT[i] + 0.12 * boom.thick(x, y, 'spore')); horde.infect(i, madFor(horde.gasT[i]), first ? 1.1 + Math.random() * 0.9 : 0); if (hurtZombie(i, 0.5, 0, 0, 10)) fx.emit('sporepuff', x, y, {z: 14, count: [8, 12], speed: [10, 60]}); } }
  }
  const liftRag = (R, r, up) => { for (let k = 0; k < 8; k++) R.pz[r * 8 + k] -= up * (0.6 + Math.random() * 0.8) / 90; };
  /** zombies: torn apart close in, thrown further out, dazed at the edge */
  function blastHorde(x, y, K, P) {
    const n = horde.count ? horde.query(x - K.R, y - K.R, x + K.R, y + K.R, boomBuf) : 0, L = [];
    for (let k = 0; k < n; k++) { const i = boomBuf[k]; if (!horde.alive[i] || !NET.mayZ(i)) continue; const d = Math.hypot(horde.x[i] - x, horde.y[i] - y); if (d < K.R && open2(x, y, horde.x[i], horde.y[i])) L.push([d, horde.uid[i]]); }
    L.sort((a, b) => a[0] - b[0]); let torn = 0, bits = 0, fell = 0;
    for (const [d, uid] of L) {
      const i = hb._index(uid); if (i < 0 || !horde.alive[i]) continue; const f = force(K, d), zx = horde.x[i], zy = horde.y[i], a = d > 1 ? Math.atan2(zy - y, zx - x) : Math.random() * 6.283, nx = Math.cos(a), ny = Math.sin(a), soak = horde.arm[i] ? tikiSoak(i, 'torso') * 0.018 : 0, dmg = K.dmg * f * (0.85 + Math.random() * 0.3) * (1 - soak); if (soak) tikiStrip(i);
      if (horde.kind[i] === 1) { hpOff(i, dmg * 1.15); gore.spray(zx, zy, 20, a, 1, 1); continue; }
      if (horde.hp[i] - (horde.kind[i] ? dmg / horde.tough[i] : dmg) <= 0) { if (horde.kind[i]) horde.hp[i] = 0;
        if (opts.ragdolls && f > 0.93 && torn < 4) { torn++; tearApart(i, x, y, P); continue; }
        // an arm, a leg or two go flying; the rest follows
        if (f > 0.5 && bits < 12) for (const p of ['armL', 'armR'].filter(() => Math.random() < 0.3 + f * 0.45)) { bits++; severZombie(i, p, x, y); }
        deadBuf.length = 0; horde.killOne(i, deadBuf, opts.ragdolls); pl.life.kills++;
        for (const q of deadBuf) { if (opts.ragdolls) { let miss = q.miss; if (f > 0.6 && bits < 14 && Math.random() < 0.55) { const leg = Math.random() < 0.5 ? 'legL' : 'legR'; miss |= 1 << PBIT[leg]; bits++; gore.gib({x: zx, y: zy, z: 7, vx: nx * 130 * P, vy: ny * 100 * P, vz: 150 + Math.random() * 90, src: 0, variant: q.variant, part: PBIT[leg], va: (Math.random() - 0.5) * 36}); } const r = rag.spawn(q.x, q.y, nx * (110 + 190 * f) * P, ny * (90 + 150 * f) * P, q.face, q.variant, q.x - nx * 12, q.y - ny * 12 + 5, 1 + 1.1 * f * P, miss); if (r >= 0) liftRag(rag, r, (90 + 170 * f) * P); } if (bits < 14) { gore.pool(q.x, q.y, 1.1, 0.35); bloodSpray(zx, zy, x, y, 0.8 + f); gore.mist(zx, zy, 14, 0.8); } }
        continue;
      }
      hpOff(i, dmg); if (f > 0.3 && Math.random() < 0.7 && bits < 16) { bits++; woundZombie(i, x, y, 0.5 + f); }
      if (f > 0.16 && fell < 24 && fellZombie(i, nx, ny, 0.8 + 1.5 * f * P)) { fell++; for (let r = rag.count - 1; r >= 0; r--) if (rag.tag[r] === uid) { liftRag(rag, r, (40 + 150 * f) * P); break; } const D = downed.get(uid); if (D) D.dur += K.stun * (0.4 + f); }
      else { horde.stunCd[i] = 0; horde.stun(i, K.stun * (0.35 + 0.65 * f)); horde.vx[i] = nx * (50 + 170 * f); horde.vy[i] = ny * (40 + 140 * f); }
    }
  }
  const boomBuf = new Int32Array(1400);
  function tearApart(i, x, y, P) {
    if (horde.kind[i] === 1) return;
    horde.torn = true; deadBuf.length = 0; horde.killOne(i, deadBuf, true); horde.torn = false; pl.life.kills++; if (NET.role) for (const d of deadBuf) NET.tell('ta', Math.round(d.x), Math.round(d.y), d.variant, d.miss, Math.round(x), Math.round(y), P); inPieces(deadBuf, x, y, P);
  }
  function inPieces(L, x, y, P) {
    for (const d of L) {
      const away = Math.atan2(d.y - y, d.x - x); for (let p = 0; p < NPARTS; p++) { if (d.miss & (1 << p)) continue; const a = away + (Math.random() - 0.5) * 2.6, sp = (90 + Math.random() * 190) * Math.sqrt(P); gore.gib({x: d.x, y: d.y, z: 6 + Math.random() * 18, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.8, vz: 120 + Math.random() * 170, src: 0, variant: d.variant, part: p, va: (Math.random() - 0.5) * 40}); }
      gore.chunks(d.x, d.y, 12, 1.4); gore.mist(d.x, d.y, 14, 1.4); gore.pool(d.x, d.y, 1.4, 0.2); bloodSpray(d.x, d.y, x, y, 1.8);
    }
    Snd.play('gore', {x, y, vol: 1, merge: 0.08});
  }
  /** wounds from a blast, on whoever it is. Returns how much it took */
  function blastBody(who, f, K, soak) {
    const pk = perkOf(who), dmg = K.dmg * 0.8 * f * (1 - soak * 0.65) * (pk === 'bomb' ? 0.35 : pk === 'flak' ? 0.65 : 1) * cv(who).boomHurt; who.vit.hp = Math.max(0, who.vit.hp - dmg); who.cause = 'blast';
    const parts = HP.PARTS.map(p => [rnd(), p, 1 + (rnd() * 1e9 | 0)]).sort((a, b) => a[0] - b[0]).slice(0, 2 + (f * 3 | 0));          // (each part with dice of its own: a step nearer or further, and the rest comes out the same)
    for (const [, p, own] of parts) { const B = who.body[p]; rolled(own, () => { B.hp = Math.max(0, B.hp - dmg * (0.45 + rnd() * 0.4)); const cut = rnd(), shrap = rnd(), burn = rnd(), bone = rnd(); if (cut < 0.25 + f * 0.55) cutPart(p, (0.4 + f * 1.1) * (1 - soak * 0.5), 0.12 * f); if (K.frags && shrap < 0.3 + 0.4 * f) splinters(p, 1); if (burn < 0.3 * f) scorch(p, 0.25 + 0.4 * f); if (bone < 0.3 * f) breakBone(p, 0.6); }); }
    HP.concuss(who, 0.55 * f * (1 - guardOn('head', 'conc'))); return dmg;
  }
  function blastPlayer(x, y, K, P) {
    if (peace(bombBy, pl)) return;
    const d = Math.hypot(pl.x - x, pl.y - y), clear = open2(x, y, pl.x, pl.y), near = Math.max(0, 1 - d / (K.R * 2.6)), k = Math.pow(near, 0.75) * (clear ? 1 : 0.42), ang = Math.atan2(y - pl.y, x - pl.x);
    if (pl.down && pl.down.dead) return;
    if (k > 0.05) { if (pl === ME && perkOf(pl) !== 'bomb' && !cf(pl, 'noring')) Snd.deafen(Math.min(1, k * 1.2), 2 + 9 * k); senses.shock(k, clear ? ang : undefined); if (clear && k > 0.2) senses.flash(0.06 + 0.2 * k, (x - camLeft()) / VW, (y - 8 - camTop()) / VH); if (k > 0.3) { gun.sup = Math.min(1, gun.sup + k); gun.flinch = 0.3; if (pl.use) cancelUse(); } }
    const f = clear ? force(K, d) : 0; if (f <= 0.02 || pl.safeT > 0) return;
    const nx = d > 1 ? (pl.x - x) / d : Math.cos(pl.face), ny = d > 1 ? (pl.y - y) / d : -1, soak = soakOn('torso'); blastBody(pl, f * foeHalf(bombBy), K, soak); senses.hurt(0.4 + 0.5 * f, ang); pokeHud();
    if (plStain >= 0) { const own = 1 + (rnd() * 1e9 | 0); rolled(own, () => { for (let q = 0; q < 2 + f * 3; q++) { const parts = ['torso', 'armL', 'armR', 'legL', 'legR', 'head'], [px, py] = partPixel(REF.surv, parts[(rnd() * 6) | 0], pl.face); stains.woundEntity(plStain, pl.face, px, py, 0.4 + f, SIL.surv && SIL.surv[pl.face]); } }); }
    if (f > 0.15) { gore.spray(pl.x, pl.y, 14, Math.atan2(ny, nx), 0.3 + 0.7 * f, 0.9); gore.mist(pl.x, pl.y, 15, 0.3 + 0.5 * f); }
    { const own = 1 + (rnd() * 1e9 | 0); rolled(own, () => { if (rnd() < f * 0.8) { const q = ['armL', 'armR', 'legL', 'legR'][(rnd() * 4) | 0]; if (rnd() < 0.3 * f) popJoint(q); else sprainPlayer(q, 0.3 + 0.4 * f); } }); }
    if (pl.down) { prag.impulse(x, y, K.R, 300 * P * f); return; }
    if (f > (NET.guess ? 0.2 : 0.13)) { pl.downCd = 0; if (ragdollPlayer(pl.x - nx * 12, pl.y - ny * 12, 0.9 + 2 * f * P, (50 + 170 * f) * P)) { pl.down.quick = f < 0.55; pl.down.stay = 0.4 + 1.6 * f; pl.downCd = 3; prag.px.forEach((v, q) => { if (q < 8) { prag.px[q] -= nx * 230 * f * P / 90; prag.py[q] -= ny * 190 * f * P / 90; } }); } }
    else { pl.vx += nx * 160; pl.vy += ny * 130; pl.stagger = 0.5; }
    if (f > 0.5) knockCold(f * (1 - soakOn('head') * 0.4));
  }
  function flashbang(x, y, K) {
    boom.flash(x, y); Snd.duck(Math.max(0, 1 - Math.hypot(pl.x - x, pl.y - y) / 380)); Snd.play('boomcrack', {x, y, vol: 1.2, rate: 1.25}); Snd.play('flashbangexplode', {x, y, vol: 1.6}); flashLight(x, y, 420, 4, [0.95, 0.98, 1], 0.09); later(0.08, () => flashLight(x, y, 260, 1.8, [0.85, 0.92, 1], 0.12)); stains.patchGround(x, y, 'scorch', 5, groundPut);
    for (const w of doors.windows) if (w.glass) { const wx = w.tx * TILE + 8, wy = w.ty * TILE + 8; if (Math.hypot(wx - x, wy - y) < 40) breakGlass(w, wx, wy, wx - x, wy - y, 0.7); }
    const n = horde.count ? horde.query(x - K.R, y - K.R, x + K.R, y + K.R, boomBuf) : 0;
    for (let k = 0; k < n; k++) { const i = boomBuf[k]; if (!horde.alive[i] || !NET.mayZ(i)) continue; const d = Math.hypot(horde.x[i] - x, horde.y[i] - y); if (d > K.R || !open2(x, y, horde.x[i], horde.y[i])) continue; const f = d < K.core ? 1 : 1 - (d - K.core) / (K.R - K.core); horde.stunCd[i] = 0; horde.stunT[i] = 0; horde.stun(i, K.stun * (0.35 + 0.65 * f)); }
    shake(0.5 * Math.max(0, 1 - Math.hypot(pl.x - x, pl.y - y) / 260)); for (const w of folk) if (NET.owned(w)) as(w, () => flashed(x, y, K));
  }
  function flashed(x, y, K) {
    const d = Math.hypot(pl.x - x, pl.y - y); if (!(pl.down && pl.down.dead) && d < K.R * 1.25) {
      const clear = open2(x, y, pl.x, pl.y), k0 = 1 - d / (K.R * 1.25), look = d < 10 ? 1 : (pl.ax * (x - pl.x) + pl.ay * (y - pl.y)) / d, F = faceOf(pl), eyes = Math.max(0.12, Math.min(1, 0.4 + 0.75 * look)) * (F && F.flash !== undefined && (faceOn(pl) || F.flash < 1 && !F.toggle) ? F.flash : 1);       // looking away saves most of your sight, not your ears
      Snd.deafen(Math.pow(k0, 0.6) * (clear ? 1 : 0.4), 2 + 6 * k0); senses.shock((clear ? 0.55 : 0.15) * k0);
      if (clear) { senses.flash(Math.min(1, Math.pow(k0, 0.45) * eyes * 1.1), (x - camLeft()) / VW, (y - 8 - camTop()) / VH); pl.stagger = 0.8 * k0; gun.sup = Math.min(1, gun.sup + k0); pl.blindT = Math.max(pl.blindT || 0, 4.5 * Math.pow(k0, 0.45) * eyes); if (pl !== ME) pl.dazed = Math.max(pl.dazed, 2.6 * k0 * eyes); }
    }
  }
  /** who the zombies are after: you, or, while you're in smoke and none of them is on top of you, the spot they last saw you */
  const near26 = (x, y, r = 26) => { const n = horde.query(x - r, y - r, x + r, y + r, zbuf); for (let k = 0; k < n; k++) { const i = zbuf[k]; if (horde.alive[i] && !horde.down[i] && Math.hypot(horde.x[i] - x, horde.y[i] - y) < r - 1) return true; } return false; };
  const preyL = [];
  function chased() {
    preyL.length = 0;
    for (const w of folk) {
      if (w.hid || w.lugged || w !== ME && w.down && w.down.dead && w.down.feast > 11) continue;
      const D = w.decoy || (w.decoy = {x: 0, y: 0, vx: 0, vy: 0, off: () => true, over: () => false, prey: () => false}); D.team = w.team; w.dull = D.dull = (w === ME ? 1 : w.team === ME.team ? 1.05 : 1.2) * (cf(w, 'taunt') ? 0.5 : 1);      // (enemies: as good as you, if you're not quite as near)
      const kin = !w.brain && (perkOf(w) === 'kin' && !(w.noiseT > performance.now()) && !near26(w.x, w.y, 90) || w.shade && !near26(w.x, w.y, 34));                  // (dressed like one of them, and quiet: they lose interest from a distance)
      if (!kin && (!boom.clouds.length || w.brain || w.talking || !boom.hidden(w.x, w.y) || near26(w.x, w.y))) { D.x = w.x; D.y = w.y; preyL.push(w); } else preyL.push(D);
    }
    for (const p of works.list) if (p.k === 'decoy' && p.st === 'on') preyL.push(p.lure || (p.lure = {x: p.x, y: p.y, vx: 0, vy: 0, dull: 0.12, off: () => true, over: () => false, prey: () => false}));      // (a radio that is on: worth going three times as far for)
    return preyL;
  }

  // ---------------------------------------------------------------- tikis in armour
  // Now and then one is wearing some of a dead survivor's kit: one set, often with pieces missing. It stops bullets and
  // softens blows like yours does, until it breaks (it's ruined then: nothing to pick up). Drawn by laying the survivor's
  // pieces over the zombie's own sprite sheet through its UV map, so it bends with it in every pose.
  const TIKI_SETS = ['carrier', 'rig', 'rig', 'soft', 'soft', 'heavy', 'flak', 'flak', 'riot', 'riot', 'eod', 'scrap', 'scrap', 'sports', 'sports', 'swat', 'medic', 'gunner', 'desert', 'hoodie', 'hoodie', 'leather', 'lumber', 'lumber', 'tourist', 'tourist'], WORN = ['head', 'torso', 'legs'], tikiKit = new Map(), tikiLooks = new Map();
  const setArmour = (set, p) => window.Inv.DEFS[set + '_' + p].armour || 0;
  function tikiArmour(i) {
    if (!horde.arm[i]) return null; const uid = horde.uid[i]; let K = tikiKit.get(uid); if (K) { if (!K.key) tikiKey(K, i); return K; }
    if (tikiKit.size > 600) { const live = new Set(); for (let k = 0; k < horde.count; k++) if (horde.arm[k]) live.add(horde.uid[k]); for (const u of tikiKit.keys()) if (!live.has(u)) tikiKit.delete(u); }
    K = {set: TIKI_SETS[(Math.random() * TIKI_SETS.length) | 0], hp: {}, key: ''}; for (const p of WORN) if (Math.random() < 0.62) K.hp[p] = 1; if (!Object.keys(K.hp).length) K.hp[Math.random() < 0.5 ? 'torso' : 'head'] = 1;
    for (const p in K.hp) K.hp[p] = 40 + setArmour(K.set, p) * 14; tikiKey(K, i); tikiKit.set(uid, K); return K;
  }
  const tikiKey = (K, i) => { K.key = K.set + '|' + WORN.filter(p => K.hp[p]).map(p => p[0]).join('') + '|' + horde.variant[i]; };
  const partSlot = part => part === 'head' ? 'head' : part.startsWith('leg') ? 'legs' : 'torso';
  /** the armour on that part of a zombie, 0 if none */
  const tikiSoak = (i, part) => { const K = tikiArmour(i), p = partSlot(part); return K && K.hp[p] ? setArmour(K.set, p) * (part.startsWith('arm') ? 0.5 : 1) : 0; };
  const tikiStuff = (K, p) => stuffOf({key: K.set + '_' + p});
  /** a piece takes a blow; it comes apart when it's had enough */
  function tikiWear(i, p, dmg) {
    const K = tikiArmour(i); if (!K || !K.hp[p]) return; K.hp[p] -= dmg; if (K.hp[p] > 0) return;
    delete K.hp[p]; if (NET.role && !NET.replay && NET.mayZ(i)) NET.tell('ak', horde.uid[i], [K.set, K.hp]); tikiDrop(i, K, p);
    if (!WORN.some(q => K.hp[q])) { horde.arm[i] = 0; tikiKit.delete(horde.uid[i]); } else tikiKey(K, i);
  }
  function tikiDrop(i, K, p) {
    const x = horde.x[i], y = horde.y[i], soft = tikiStuff(K, p) === 'soft', z = p === 'head' ? 27 : p === 'torso' ? 17 : 7;
    fx.emit(soft ? 'fibres' : 'chips', x, y, {z, count: [10, 16], colors: tikiCols(K, p)}); fx.emit(soft ? 'fibres' : 'chips', x, y, {z, count: [5, 8], colors: tikiCols(K, p), speed: [20, 60]}); Snd.play(soft ? 'dropsoft' : 'drophard', {x, y, vol: 1, rate: 0.9, merge: 0.05});
  }
  /** knocked flat: whatever it still had on comes off */
  function tikiStrip(i) { const K = tikiArmour(i); if (K) for (const p of WORN) if (K.hp[p]) tikiWear(i, p, 1e6); }
  const tikiColC = {};
  function tikiCols(K, p) {
    const k = K.set + p; if (tikiColC[k]) return tikiColC[k]; const P = standing(PCS[SET_INDEX[K.set]][p]); if (!P) return undefined; const n = new Map();
    for (let y = 0; y < S.h; y++) for (let x = 0; x < S.w; x++) { const o = (y * P.w + x) * 4; if (P.data[o + 3] > 200) { const c = `rgb(${P.data[o]},${P.data[o + 1]},${P.data[o + 2]})`; n.set(c, (n.get(c) || 0) + 1); } }
    return tikiColC[k] = [...n].sort((a, b) => b[1] - a[1]).slice(0, 4).map(q => q[0]);
  }
  const boxOf = f => { let x0 = 99, y0 = 99, x1 = -1, y1 = -1; for (let y = 0; y < S.h; y++) for (let x = 0; x < S.w; x++) if (f(y * S.w + x)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1); } return x1 < 0 ? null : [x0, y0, x1, y1]; };
  /** just the standing pose (first column) of a sheet, all four ways: {w: 32, data} */
  const standC = new Map();
  function standing(im) {
    if (standC.has(im)) return standC.get(im); let d = null;
    try { const c = document.createElement('canvas'); c.width = S.w; c.height = S.h * 4; const g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(im, 0, 0); const id = g.getImageData(0, 0, S.w, S.h * 4); d = id && id.data ? {w: S.w, data: id.data} : null; } catch (e) { d = null; }
    standC.set(im, d); return d;
  }
  /** all of them, worked out on another processor core (unpack.js), so that the first zombie in armour doesn't cost a frame and the big pictures needn't be unpacked here */
  function standAll(L) {
    if (!window.Worker || !window.OffscreenCanvas || !window.createImageBitmap) return; try { const w = new Worker('unpack.js'); w.onerror = e => { if (e.preventDefault) e.preventDefault(); }; w.onmessage = e => { const [k, d] = e.data; if (d && !standC.has(L[k])) standC.set(L[k], {w: S.w, data: new Uint8ClampedArray(d)}); }; w.postMessage({w: S.w, h: S.h * 4, L: L.map(im => im.src)}); } catch (e) { /* (then each when it's needed) */ }
  }
  // how far the head has moved from where it is standing still, in every cell of the zombie sheet (the same for all of them)
  let headOff = null;
  const tikiJobs = [];
  /** the zombie's whole sheet with the armour on. Made a few frames' worth at a time (tikiWork) as one comes near; until it's done: null */
  function tikiSheet(K, i) {
    const done = tikiLooks.get(K.key); if (done) return done; if (tikiJobs.length > 5 || tikiJobs.some(j => j.key === K.key)) return null;
    const Zp = pixelsOf(ZOMB[horde.variant[i]]), UV = pixelsOf(ZUV), W = S.w, H = S.h; if (!Zp || !UV || Zp.w < W * Z_COLS || UV.w < W * Z_COLS) return null;
    const c = document.createElement('canvas'); c.width = Zp.w; c.height = H * 4; const g = c.getContext('2d'), out = g.createImageData(Zp.w, H * 4), D = new Uint32Array(out.data.buffer); D.set(new Uint32Array(Zp.data.buffer, Zp.data.byteOffset, Zp.w * H * 4));
    const luts = [0, 1, 2, 3].map(v => {
      const lut = new Uint32Array(W * H), rs = REF.surv[v], rz = REF.zomb[v], px = {}; for (const p of WORN) if (K.hp[p]) px[p] = standing(PCS[SET_INDEX[K.set]][p]);
      const at1 = (P, x, y) => { const o = ((v * H + y) * P.w + x) * 4; return P.data[o + 3] > 127 ? (255 << 24 | P.data[o + 2] << 16 | P.data[o + 1] << 8 | P.data[o]) >>> 0 : 0; };
      for (const [part, p] of [['torso', 'torso'], ['armL', 'torso'], ['armR', 'torso'], ['legL', 'legs'], ['legR', 'legs'], ['torso', 'legs']]) {
        const P = px[p]; if (!P) continue; const code = CUT_CODES[part][v], bz = boxOf(k => rz[k] === code), bs = boxOf(k => rs[k] === code); if (!bz || !bs) continue;
        for (let y = bz[1]; y < bz[3]; y++) for (let x = bz[0]; x < bz[2]; x++) { if (rz[y * W + x] !== code) continue; const q = at1(P, Math.floor(bs[0] + (x - bz[0] + 0.5) / (bz[2] - bz[0]) * (bs[2] - bs[0])), Math.floor(bs[1] + (y - bz[1] + 0.5) / (bz[3] - bz[1]) * (bs[3] - bs[1]))); if (q) lut[y * W + x] = q; }
      }
      const hP = px.head, bz = boxOf(k => rz[k] === 'h'), bs = boxOf(k => rs[k] === 'h'), hb0 = hP && boxOf(k => at1(hP, k % W, (k / W) | 0)), hat = [];
      if (hb0 && bz && bs) for (let y = hb0[1]; y < hb0[3] && y - hb0[1] <= (hb0[3] - hb0[1]) * 0.62; y++) for (let x = hb0[0]; x < hb0[2]; x++) { const q = at1(hP, x, y); if (q) hat.push(x + Math.round((bz[0] + bz[2] - bs[0] - bs[2]) / 2), y + bz[1] - hb0[1] - 2, q); }      // on top of the mask
      return {lut, hat, worn: lut.some(q => q)};
    });
    tikiJobs.push({key: K.key, c, g, out, D, luts, w: Zp.w, n: 0}); return null;
  }
  function tikiWork() {
    const J = tikiJobs[0]; if (!J) return; const UV = pixelsOf(ZUV).data, UW = pixelsOf(ZUV).w, W = S.w, H = S.h, all = Z_COLS * 4; if (!headOff) headOff = new Int16Array(all * 2).fill(999);
    for (let m = 0; m < 26 && J.n < all; m++, J.n++) {
      const v = (J.n / Z_COLS) | 0, col = J.n % Z_COLS, L = J.luts[v], rz = REF.zomb[v], o = J.n * 2, find = headOff[o] === 999; let nx = null, ny = null; if (find) { nx = new Int32Array(80); ny = new Int32Array(96); }
      if (L.worn || find) for (let y = 0; y < H; y++) { let k = (v * H + y) * J.w + col * W, u = ((v * H + y) * UW + col * W) * 4; for (let x = 0; x < W; x++, k++, u += 4) { if (UV[u + 3] < 128 || !(J.D[k] >>> 24)) continue; const q = UV[u + 1] * W + UV[u]; if (L.lut[q]) J.D[k] = L.lut[q]; if (find && rz[q] === 'h') { nx[x - UV[u] + 40]++; ny[y - UV[u + 1] + 48]++; } } }
      if (find) { let bx = -1, by = -1; for (let q = 0; q < 80; q++) if (nx[q] && (bx < 0 || nx[q] > nx[bx])) bx = q; for (let q = 0; q < 96; q++) if (ny[q] && (by < 0 || ny[q] > ny[by])) by = q; headOff[o] = bx < 0 ? 500 : bx - 40; headOff[o + 1] = by < 0 ? 0 : by - 48; }
      if (headOff[o] < 500) for (let q = 0; q < L.hat.length; q += 3) { const X = L.hat[q] + headOff[o], Y = L.hat[q + 1] + headOff[o + 1]; if (X >= 0 && X < W && Y >= 0 && Y < H) J.D[(v * H + Y) * J.w + col * W + X] = L.hat[q + 2]; }
    }
    if (J.n < all) return; J.g.putImageData(J.out, 0, 0); J.c.k = J.key; tikiJobs.shift(); if (tikiLooks.size > 24) { const [k, old] = tikiLooks.entries().next().value; tikiLooks.delete(k); pixCache.delete(old); } tikiLooks.set(J.key, J.c);
  }
  /** get the pictures ready of the ones coming your way */
  let tikiT = 0;
  function tikiSoon(dt) { tikiWork(); if ((tikiT -= dt) > 0) return; tikiT = 0.3; for (let i = 0; i < horde.count; i++) if (horde.arm[i] && horde.alive[i] && Math.abs(horde.x[i] - cam.x) < 420 && Math.abs(horde.y[i] - cam.y) < 320) tikiSheet(tikiArmour(i), i); }
  /** the atlas row an armoured zombie is drawn from (-1: as a plain one) */
  function tikiSlot(i) {
    const K = tikiArmour(i), c = K && tikiSheet(K, i); if (!c || !AT.tikis.length) return -1; let q = AT.tikis.find(e => e.ver === K.key); if (!q) { q = oldest(AT.tikis); if (q.f === woundF) return -1; q.ver = K.key; glr.updateAtlas(AT.tikiX, q.y, c); } q.f = woundF; q.used = ++slotT; return q.y;
  }

  // ---------------------------------------------------------------- everybody: you, other players, enemy survivors
  // One set of code runs every person. All of a person's own things (pl, gun, melee, body, their look, their ragdoll) are
  // the variables below; as(who, fn) puts that person's in place while fn runs, then puts back whoever was there. So an
  // enemy walks, aims, recoils, reloads, tires, bleeds and parries by exactly the code you do. What only you should
  // notice (shake, screen effects, HUD, your ears) checks pl === ME, or is a stand-in that does nothing.
  // Who steers: you by keys and mouse; anybody else by pl.drive {x, y, sprint, tx, ty (the spot aimed at)} plus the same
  // calls your buttons make (pullTrigger, startReload, melee.press ...).
  const folk = [ME], NOBODY = () => {}, NO_UI = {open: false, toast: NOBODY, magCheck: NOBODY, close: NOBODY, openPanel: NOBODY}, NO_SENSES = new Proxy({}, {get: () => NOBODY});
  hb.run = (who, fn) => NET.role ? NET.by(who, () => as(who, fn)) : as(who, fn);
  function keep(w) {
    const _ = w._ || (w._ = {});
    _.gun = gun; _.melee = melee; _.body = body; _.lgs = lastGunScreen; _.plStain = plStain; _.plSheet = plSheet; _.plFront = plFront; _.plBB = plBB; _.plVer = plVer; _.plSheetN = plSheetN; _.plWear = plWear;
    _.rag = prag; _.pc = pPartsCanvas; _.pv = pPartsVer; _.pb = pBoxes; _.pt = partsT; _.target = target; _.bs = bloodySteps; _.st = stepT; _.ui = ui; _.senses = senses;
  }
  function wear(w) {
    const _ = w._; pl = w;
    gun = _.gun; melee = _.melee; body = _.body; lastGunScreen = _.lgs; plStain = _.plStain; plSheet = _.plSheet; plFront = _.plFront; plBB = _.plBB; plVer = _.plVer; plSheetN = _.plSheetN; plWear = _.plWear;
    prag = _.rag; pPartsCanvas = _.pc; pPartsVer = _.pv; pBoxes = _.pb; partsT = _.pt; target = _.target; bloodySteps = _.bs; stepT = _.st; ui = _.ui; senses = _.senses;
  }
  function as(who, fn) {
    if (!who || who === pl) return fn();
    if (!who._) return;                                                       // (somebody who has been taken away)
    const was = pl; keep(was); wear(who); try { return fn(); } finally { keep(who); wear(was); }
  }
  /** somebody new. o: {name, team, id, inv} */
  function addPerson(x, y, o) {
    const w = asPrey(newPerson()); Object.assign(w, {x, y, brain: null}, o); w.drive = {x: 0, y: 0, sprint: false, tx: x, ty: y + 20};
    HP.fresh(w, 80, 80); w._ = {gun: newGun(), melee: newMelee(w), body: HP.effects(w), lgs: null, plStain: -1, plSheet: null, plFront: null, plBB: null, plVer: -1, plSheetN: 0, plWear: null, rag: newRag(), pc: null, pv: -1, pb: [], pt: Math.random(), target: null, bs: 0, st: 9, ui: NO_UI, senses: NO_SENSES};
    w.phase = Math.random(); w._.plStain = newStain(w); as(w, dress); if (!w._.plSheet) { if (w._.plStain >= 0) stains.freeEntity(w._.plStain); return null; }
    folk.push(w); hb.register(w); return w;
  }
  function removePerson(w) {
    const k = folk.indexOf(w); if (k < 1) return; folk.splice(k, 1); hb.unregister(w); if (w.lampId) { light.remove(w.lampId); w.lampId = 0; } if (w._.plStain >= 0) stains.freeEntity(w._.plStain); if (lootWho === w) lootWho = lootC = null;
    if (w.lugged) { w.lugged.lug = null; w.lugged = null; } if (w.lug) { w.lug.lugged = null; w.lug = null; } if (w === mate) mate = null; for (const q of squads.values()) q.gone(w);
  }
  function clearFolk() { for (const w of folk.slice()) if (w !== ME) removePerson(w); }
  /** what's left of whoever this is, painted onto the ground */
  function leaveBody() { if (BODIES && pPartsCanvas && prag.count) { const P = prag.parts(0, partBuf); for (const p of window.Ragdolls.ORDER) { const e = P[p]; if (prag.miss[0] & (1 << p)) continue; BODIES.on(e[0], e[1], PC, g => g.drawImage(pPartsCanvas, e[2] * PC, p * PC, PC, PC, Math.round(e[0] - PC / 2), Math.round(e[1] - PC / 2), PC, PC)); } } }
  /** a dead body for good: painted onto the ground (only when there are very many) */
  function layToRest(w) {
    as(w, leaveBody); if (NET.role === 'server') w.laid = true; removePerson(w);
  }
  const DEAD_MAX = 24;
  let brains = null, onShot = null;                                          // the enemies' heads (squad.js), and what they hear
  let aiOff = false, hordeWas = true;                                         // (console: pause)
  /** nobody but you does anything: they stand where they are, finger off the trigger */
  function freeze() { for (const w of folk) if (w !== ME) as(w, () => { const D = pl.drive; if (D) { D.x = D.y = 0; D.sprint = false; } gun.trig = gun.ads = false; gun.burst = 0; if (pl.throwT >= 0) pl.throwT = -1; }); }
  function pauseAI(on) { if (on === aiOff) return; aiOff = on; if (on) { hordeWas = horde.active; horde.active = false; } else horde.active = hordeWas; syncToggles(); }
  /** a frame of everybody who isn't you: what they decide, then the same steps your own frame has */
  function updateOthers(dt) {
    for (const w of folk) if (w.down && w.down.dead) w.down.deadT = (w.down.deadT || 0) + dt; aedStep();
    if (folk.length === 1) return;
    dtNow = dt; if (aiOff) freeze(); else { if (mate) driveMate(mate, dt); const hid = []; for (const k of tikis.by.values()) if (k.still && horde.uid[k.i] === k.uid) hid.push([k.i, horde.team[k.i], k.uid]); for (const [T1, q] of squads) { for (const h of hid) if (horde.uid[h[0]] === h[2]) horde.team[h[0]] = T1; if (!q.asleep) q.update(dt); } for (const h of hid) { const i = horde.uid[h[0]] === h[2] ? h[0] : hb._index(h[2]); if (i >= 0) horde.team[i] = h[1]; } }          /* (they take a mimic for a piece of furniture, like you do) */
    let dead = 0, oldest = null;
    for (const w of folk.slice(1)) {
      if (w.net) { NET.puppet(w, dt); continue; }
      if (w.down && w.down.dead) { dead++; if (!oldest || w.down.t > oldest.down.t) oldest = w; }
      as(w, () => {
        const D = pl.drive; if (pl.dazed > 0) { pl.dazed -= dt; D.x *= 0.3; D.y *= 0.3; D.sprint = false; } pl.blindT = Math.max(0, (pl.blindT || 0) - dt);
        if (!pl.down && !(pl.brain && D.hold)) for (let t = dt; t > 0;) { const h = Math.min(t, 1 / 60); updatePlayer(h); t -= h; if (pl.down) break; }
        if (horde.count) { const m = melee.m.act, [bx, by] = m && m.ghost && m.t < m.live + 0.05 ? [0, 0] : horde.collideBody(pl, 6); if (bx || by) move(pl, bx, by); }
        if (pl.throwT >= 0) { if (pl.inv.hand || pl.lug) pl.throwT += dt; else pl.throwT = -1; }
        if (pl.holdT > 0 && (pl.holdT -= dt) <= 0) melee.release();
        updateUse(dt); updateVitals(dt); updatePlayerRagdoll(dt); mySteps(dt); holdNade(dt); updateGun(dt); dress();
        if (!pl.brain) gun.sup = Math.max(0, gun.sup - dt * 0.5);
      });
    }
    if (dead > DEAD_MAX) layToRest(oldest);
    // nobody stands inside anybody
    for (let a = 0; a < folk.length; a++) for (let b = a + 1; b < folk.length; b++) {
      const p = folk[a], q = folk[b]; if (p.down || q.down) continue; const dx = q.x - p.x, dy = (q.y - p.y) / 0.6, d = Math.hypot(dx, dy); if (d > 12 || d < 0.1) continue;
      const o = (12 - d) * 0.5; if (NET.owned(q)) move(q, dx / d * o, dy / d * o * 0.6); if (NET.owned(p)) move(p, -dx / d * o, -dy / d * o * 0.6);
    }
  }

  // ---- what people do to each other
  const helpless = who => !!who && !!who.down && !!(who.down.dead || who.down.ko);
  /** somebody you're up against: another side, and in close quarters everybody but you */
  const rival = w => w.team !== ME.team;
  // ---- several things in one place: E always shows them all, and you take what you want (nothing is picked up by guessing which one you meant)
  let pile = null; const pileHere = () => items.filter(e => e.rest && !e.live && Math.hypot(e.x - pl.x, (e.y - pl.y) * 1.3) < PICK_R + 10).sort((a, b) => Math.hypot(a.x - pl.x, a.y - pl.y) - Math.hypot(b.x - pl.x, b.y - pl.y)).slice(0, 14);
  function closePile() { if (!pile) return; pile.el.remove(); pile = null; if (document.activeElement !== screenEl) screenEl.focus(); }
  function openPile() {
    const L = pileHere(); if (L.length < 2 || pl.down || ui.open) return; closePile(); const el = document.createElement('div'); el.className = 'iv-pop pile'; el.setAttribute('role', 'menu'); el.setAttribute('aria-label', 'Things on the ground'); pile = {el, x: pl.x, y: pl.y, sig: ''}; ui.space.append(el); Snd.play('uiopen'); drawPile();
    el.addEventListener('contextmenu', e => e.preventDefault()); el.addEventListener('pointerdown', e => e.stopPropagation()); el.addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (!b || !pile) return; const all = b.dataset.n === 'all'; let took = false; for (const q of all ? pileHere() : pile.L.filter(q => q.it.id === +b.dataset.n || String(q.it.id) === b.dataset.n)) if (items.includes(q)) took = as(ME, () => pickUp(q)) || took; if (all && took) closePile(); else if (pile) { pile.sig = ''; drawPile(); } screenEl.focus(); });
  }
  function drawPile() {
    const L = pileHere(), sig = L.map(e => e.it.id + 'x' + e.it.n).join(); if (!L.length) { closePile(); return; } if (sig !== pile.sig) { pile.sig = sig; pile.L = L; const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); pile.el.innerHTML = '<span class="t"><span>ON THE GROUND</span></span>' + L.map(e => { const n = e.it.left !== undefined ? e.it.left : e.it.n; return `<button type="button" data-n="${e.it.id}"><i>${ui.icon(e.it.key, 28)}</i><span>${esc(window.Inv.def(e.it).name.toUpperCase())}</span><span>${n > 1 ? '\u00d7' + n : ''}</span></button>`; }).join('') + (L.length > 1 ? '<button type="button" data-n="all" class="all"><span>TAKE ALL</span></button>' : ''); }
    const x = (pile.x - camLeft()) * VW4 - UX + 60, h = 44 + (L.length + 1) * 38, y = (pile.y - camTop()) * VW4 - UY - h / 2; pile.el.style.left = Math.max(10, Math.min(1920 - 330, x)).toFixed(0) + 'px'; pile.el.style.top = Math.max(10, Math.min(1070 - h, y)).toFixed(0) + 'px';
  }
  function pileStep() { if (!pile) return; if (pl.down || ui.open || pl.lug || Math.hypot(pl.x - pile.x, pl.y - pile.y) > 26) { closePile(); return; } drawPile(); }
  const REACH = 40, reachOf = (who, r = REACH) => !!who && who !== pl && folk.includes(who) && !pl.down && Math.hypot(who.x - pl.x, who.y - pl.y) < r && open2(pl.x, pl.y, who.x, who.y);
  /** a person under your mouse, if they're close enough to touch and you can see them: a friend, or anybody who can't stop you */
  function hovered() {
    if (!mouse.inside || (ui && ui.open) || boom.blind > 0.4) return null; let best = null, bd = 1e9;
    for (const w of folk) {
      if (w === ME || (rival(w) && !helpless(w) && !strange(w)) || !reachOf(w)) continue; const x = camLeft() + mouse.x - w.x, y = camTop() + mouse.y - w.y;
      const d = w.down ? Math.hypot(x, y + 4) : Math.abs(x) + Math.abs(y + 15) * 0.4; if ((w.down ? d < 17 : Math.abs(x) < 11 && y > -36 && y < 5) && d < bd) { bd = d; best = w; }
    }
    return best;
  }
  /** what somebody carries, in one list: hand, worn, then what's in the pockets and bags */
  function carried(who) {
    const I = who.inv, out = [], put = (it, from) => { if (it) out.push({it, from, who}); }; put(I.hand, {k: 'hand'}); for (const p of window.Inv.SLOTS) put(I.wear[p], {k: 'wear', s: p}); for (const c of I.containers()) c.slots.forEach((it, i) => put(it, {k: 'c', c: c.id, i})); return out;
  }
  let lootWho = null, lootC = null;
  function lootList() { if (!lootWho || !helpless(lootWho) || !reachOf(lootWho, REACH + 8)) { lootWho = lootC = null; return null; } if (!lootC || lootC.ver !== lootWho.inv.ver) lootC = {name: lootWho.name, ver: lootWho.inv.ver, list: carried(lootWho)}; return lootC; }
  function searchBody(who) { if (!helpless(who) || !reachOf(who)) return; lootWho = who; lootC = null; ui.openPanel('them'); }
  /** out of their inventory, into yours: into a given place, or wherever it fits */
  function takeFrom(e, place) {
    const his = e.who.inv, inv = pl.inv, it = e.it; if (!helpless(e.who) || !reachOf(e.who, REACH + 8) || his.get(e.from) !== it) return false;
    let left = 0; if (place) { if (inv.get(place) || inv.why(it, place)) return false; his._put(e.from, null); inv._put(place, it); inv.ver++; }
    else { const n = it.n; left = inv.add(it); if (left && left === n) { Snd.play('uideny'); return false; } if (!left) his._put(e.from, null); }
    if (NET.role && !NET.owned(e.who)) NET.tell('tk', e.who.nid, it.id, left);
    his.ver++; grabSound(it); pokeHud(); return true;
  }
  // ---- carrying somebody who can't walk (out cold, or dead): over your shoulders, both hands full, slower. pl.lug: who; w.lugged: by whom
  function pickUpBody(w, told) {
    if (!told && (!helpless(w) || !reachOf(w)) || w.lugged || pl.lug || !stateOf(w).rag || !stateOf(w).rag.count) return false; if (pl.use) cancelUse(); if (gun.act) cancelGunAct(); gun.trig = gun.ads = false; if (pl.nade) putBack(); if (melee.m.L || melee.m.R) { melee.release(); melee.unguard(); }
    pl.lug = w; w.lugged = pl; pl.lugT = 0; if (NET.role) NET.did('lg', w.nid); Snd.play('uigrab', {x: w.x, y: w.y, vol: 1.2}); Snd.play('scuff', {x: w.x, y: w.y, vol: 1}); pokeHud(); return true;
  }
  /** how hard somebody's body can be thrown: not far, and less with everything they've got on them */
  const bodyVel = (charge, w) => { const k = 72 / (72 + Math.min(45, w.inv.weight())), sp = (45 + 120 * charge) * k; return [pl.ax * sp, pl.ay * sp * 0.85, (24 + 62 * charge) * k]; };
  /** off your shoulders: put down in front of you (a tap of T, or E), or thrown (T held) */
  function putDownBody(gently = true, charge = -1) {
    const w = pl.lug; if (!w) return; if (charge >= 0) return throwBody(w, charge); if (NET.role) NET.did('ld', gently ? 1 : 0); pl.lug = null; w.lugged = null; const by = pl; pokeHud(); if (!folk.includes(w) || !w.down) return;
    const [tx, ty] = openPoint(pl.x, pl.y, pl.x + pl.ax * 13, pl.y + pl.ay * 11, 4);
    as(w, () => { if (!prag.count) return; const dx = tx - by.x, dy = ty - by.y; for (let q = 0; q < 8; q++) { prag.x[q] += dx; prag.y[q] += dy; if (gently) prag.z[q] *= 0.45; prag.px[q] = prag.x[q] - dx * 0.02; prag.py[q] = prag.y[q] - dy * 0.02; prag.pz[q] = prag.z[q]; } prag.state[0] = 1; prag.rest[0] = 0; pl.x = prag.x[3]; pl.y = prag.y[3]; pl.down.thud = gently; });
    Snd.play('bodyfall', {x: tx, y: ty, vol: gently ? 0.45 : 0.9});
  }
  function throwBody(w, charge, vel) {
    const by = pl, [vx, vy, vz] = vel || bodyVel(charge, w); if (NET.role) NET.did('lt', [Math.round(vx), Math.round(vy), Math.round(vz), charge]); pl.lug = null; w.lugged = null; pokeHud(); if (!folk.includes(w) || !w.down) return; const [tx, ty] = openPoint(pl.x, pl.y, pl.x + pl.ax * 9, pl.y + pl.ay * 7, 4);
    as(w, () => { if (!prag.count) return; const dx = tx - by.x, dy = ty - by.y, dt = 1 / 60; for (let q = 0; q < 8; q++) { prag.x[q] += dx; prag.y[q] += dy; const j = 1 + (Math.random() - 0.5) * 0.25; prag.px[q] = prag.x[q] - vx * dt * j; prag.py[q] = prag.y[q] - vy * dt * j; prag.pz[q] = prag.z[q] - vz * dt * j; } prag.state[0] = 1; prag.rest[0] = prag.age[0] = 0; pl.x = prag.x[3]; pl.y = prag.y[3]; pl.vx = pl.vy = 0; pl.down.thud = false; pl.down.still = 0; });
    if (melee.m.st !== undefined) { melee.m.st = Math.max(0, melee.m.st - 14 - 16 * charge); melee.m.stT = 0.8; } pl.vx -= pl.ax * 22 * charge; pl.vy -= pl.ay * 18 * charge;
    Snd.play('throwit', {vol: 0.8 + 0.4 * charge, rate: 0.72}); fx.emit('pushoff', pl.x, pl.y, {count: [3, 5], dir: Math.atan2(-vy, -vx), colors: groundDust(pl.x, pl.y) || undefined});
  }
  /** the body hangs across the carrier's shoulders: chest one side, hips the other, arms, legs and head dangling. Facing sideways it's over one shoulder */
  function holdBodies(dt) {
    for (const c of folk) { const w = c.lug; if (!w) continue; if (c.down || !folk.includes(w) || !helpless(w) || !w.down) { as(c, () => putDownBody(false)); continue; } c.lugT = Math.min(1, c.lugT + dt * 4);
      const f = c.face, side = f === 1 || f === 2, d = f === 1 || f === 3 ? -1 : 1, z = (f === 0 ? 17 : 24.5) + Math.sin(c.phase * 6.283) * (Math.hypot(c.vx, c.vy) > 5 ? 0.6 : 0), yy = f === 0 ? 4 : 1.8, k = c.lugT < 1 ? 0.35 : 1, x = c.x, y = c.y + (c.limpY || 0);
      as(w, () => { if (!prag.count) return; prag.state[0] = 1; prag.rest[0] = prag.age[0] = 0; const pin = (q, X, Y, Z) => { prag.x[q] += (X - prag.x[q]) * k; prag.y[q] += (Y - prag.y[q]) * k; prag.z[q] += (Z - prag.z[q]) * k; prag.px[q] = prag.x[q]; prag.py[q] = prag.y[q]; prag.pz[q] = prag.z[q]; };
        if (side) { pin(3, x + 3 * d, y + yy, z); pin(1, x - 6 * d, y + yy - 1.5, z - 1); pin(2, x - 6 * d, y + yy + 1.5, z - 1); } else { pin(3, x - 6 * d, y + yy, z - 0.5); pin(1, x + 5 * d, y + yy - 1.5, z + 0.5); pin(2, x + 5 * d, y + yy + 1.5, z + 0.5); }
        pl.x = x; pl.y = y + yy; pl.down.thud = true; pl.down.still = 0; });
    }
  }
  /** a hit with a weapon from another person. Runs as whoever swung; v takes it. False: parried or blocked */
  const personHit = (v, h, o, sure) => {
    if (peace(pl, v)) return true; if (pl === ME && !sure) oops(v);
    hitBy(v, pl, pl.inv.hand && pl.inv.hand.key); if (NET.role && !sure) { if (!NET.owned(v)) { if (NET.may()) NET.hurt(v, 'm', [pl.nid || 0, h.dx, h.dy, Math.round(h.x), Math.round(h.y), o]); return true; } if (!NET.may()) return true; }
    const by = pl;
    return as(v, () => {
      if (pl.safeT > 0 || pl.hitGrace > 0 && !pl.down) return true;
      const low = !!pl.down, G0 = low ? null : melee.guard(h, o.heavy), dir = Math.atan2(h.dy, h.dx), r = rnd();
      const part = low ? (r < 0.5 ? 'torso' : r < 0.75 ? 'head' : 'armL') : o.chop ? (r < 0.4 ? 'head' : r < 0.75 ? 'torso' : r < 0.88 ? 'armL' : 'armR') : r < 0.13 ? 'head' : r < 0.55 ? 'torso' : r < 0.72 ? 'armL' : r < 0.88 ? 'armR' : r < 0.94 ? 'legL' : 'legR';
      const soak = soakOn(part) * (o.cut ? 1 : 0.7), k = (1 - soak) * (G0 ? G0.k : 1), z = part === 'head' ? 27 : part.startsWith('leg') ? 7 : 16, B = pl.body[part], dmg = Math.min(80, o.d * 0.5) * foeHalf(by) * cv(pl).clawHurt * k * (part === 'head' ? 1.35 : part === 'torso' ? 1 : 0.75);
      pl.hitGrace = G0 ? G0.grace : 0.16; pl.foe = by; pokeHud(); if (!G0) dentArmour(part, o.d * 0.5);
      if (G0) { pl.vit.hp = Math.max(0, pl.vit.hp - dmg * 0.6); B.hp = Math.max(0, B.hp - dmg * 0.6); pl.cause = 'blade'; pl.vx += h.dx * 45; pl.vy += h.dy * 45; senses.hurt(G0.kind === 'break' ? 0.6 : 0.1, dir + Math.PI); return false; }
      melee.struck(h); if (pl.use && !cf(pl, 'sure')) cancelUse(); if (low) pl.spared = 0;          // (somebody standing over you with a blade means it)
      if (soak > 0.25) { const m = stuffOf(pl.inv.wear[part === 'head' ? 'head' : part.startsWith('leg') ? 'legs' : 'torso']); if (m === 'soft') Snd.play('dropsoft', {vol: 1}); else Snd.play('bullethitmetal', {vol: 0.6, rate: 0.75}); fx.emit(m === 'soft' ? 'fibres' : 'chips', pl.x - h.dx * 4, pl.y, {z, count: [3, 5]}); }
      pl.cause = 'blade'; pl.vit.hp = Math.max(0, pl.vit.hp - dmg); B.hp = Math.max(0, B.hp - dmg * 1.6);
      if (!low) { pl.vx = pl.vx * 0.4 + o.dx * o.push * 0.9; pl.vy = pl.vy * 0.4 + o.dy * o.push * 0.75; pl.stagger = (o.heavy ? 0.9 : 0.4) * (perkOf(pl) === 'solid' ? 0.5 : 1); }
      gun.flinch = 0.25; shake(o.heavy ? 0.4 : 0.22); senses.hurt(0.35 + dmg / 60, dir + Math.PI); gun.camKick[0] += h.dx * 5; gun.camKick[1] += h.dy * 4; Snd.play('bullethitbody', {vol: 0.7});
      if (o.cut && rnd() < 0.35 + k * 0.5) {
        const f = pl.face, [px, py] = partPixel(REF.surv, part, f); if (plStain >= 0) stains.woundEntity(plStain, f, px, py, 0.4 + Math.min(0.8, dmg / 40), SIL.surv && SIL.surv[f]);
        cutPart(part, 0.25 * foeHalf(by) + dmg / 45, o.heavy ? 0.2 : 0.07); B.woundRel = B.woundRel ?? 0.5; gore.spray(pl.x, pl.y, z, dir, 0.4 + dmg / 45, 0.8); gore.mist(pl.x, pl.y, z, 0.4);
      } else if (!o.cut && part !== 'torso' && part !== 'head') { const v = rnd(); if (v < dmg / 150) breakBone(part, 0.4 + dmg / 80); else if (v < dmg / 150 + 0.06 + dmg / 260) popJoint(part); else if (v < 0.2 + dmg / 70) sprainPlayer(part, 0.3 + dmg / 90); }
      if (part === 'head' && !o.cut) { headKnock(Math.min(0.7, dmg / 45)); knockCold(dmg / 45 * (1 - soakOn('head') * 0.6)); } else if (part === 'head') headKnock(0.1);
      if (!pl.down && pl.vit.hp > 0 && rnd() < o.fell * 0.8) knockDown(o.dx, o.dy, 0.7 * o.fellP);
      return true;
    });
  };
  /** their swing met a raised weapon: thrown back, and for a moment theirs is off its line */
  const bounceOff = (who, a, v, parried) => NET.guess ? undefined : NET.role && !NET.owned(who) ? NET.may() && NET.hurt(who, 'c', [a, v, parried]) : as(who, () => { pl.vx += Math.cos(a) * v; pl.vy += Math.sin(a) * v * 0.8; pl.stagger = Math.max(pl.stagger, parried ? 0.8 : 0.3); if (parried) { melee.cancel(); melee.m.raise = 0; melee.m.L = false; gun.camKick[0] += Math.cos(a) * 8; gun.camKick[1] += Math.sin(a) * 6; shake(0.4); } });
  /** a really hard blow to the head, or a big blast close by, can put you out for a few seconds. Rare on purpose: never twice within a
   *  minute and a half, never when it already nearly killed you, and while you're out nearly everything does far less to you */
  const COLD = {cd: 90, secs: 4.5};
  function knockCold(k) {
    if (!(k > 0.45) || pl.koCd > 0 || pl.safeT > 0 || pl.vit.hp < 12 || (pl.down && pl.down.dead) || rnd() > Math.min(0.4, (k - 0.35) * 0.45)) return false;
    return goCold(COLD.secs * (0.8 + rnd() * 0.4));
  }
  function goCold(secs) {
    if (!NET.owned(pl)) return false;
    if (!pl.down) { pl.downCd = 0; if (!ragdollPlayer(pl.x - pl.ax * 10, pl.y - pl.ay * 10, 0.7)) return false; }
    pl.down.ko = true; pl.ko = secs; pl.koCd = COLD.cd; if (gun.act) cancelGunAct(); if (ui && ui.open) ui.close(); if (menu && menu.open && pl === ME) menu.close(); if (pl === ME) Snd.deafen(1, secs + 3); senses.cold(secs); return true;
  }

  // ---------------------------------------------------------------- the fake player: stands in for another player until there is networking
  // A person like any other (own body, inventory, look, name); he can stand, follow you or walk about.
  let mate = null, rmbDown = false, mateMode = 'stand';
  function mateKit() {
    const I = window.Inv, inv = new I.Inventory(); for (const p of ['head', 'torso', 'legs']) inv.wear[p] = I.make('soft_' + p); inv.wear.back = I.make('daypack'); inv.hand = I.make('mp5');
    for (const [k, n] of [['mp5mag'], ['mp5mag'], ['ammo9', 40], ['bandage', 3], ['medkit'], ['walkie'], ['beans', 2], ['soda', 2], ['grenade', 2], ['flashlight'], ['machete'], ['coconut', 2], ['scrap', 4]]) if (I.DEFS[k]) inv.add(I.make(k, n || 1)); inv.ver++; return inv;
  }
  function addMate(fresh) {
    if (fresh && mate) dropMate(); if (mate) return true;
    let bx = pl.x + 26, by = pl.y; for (let k = 0; k < 24; k++) { const a = k * 0.8, r = 26 + k * 2, x = pl.x + Math.cos(a) * r, y = pl.y + Math.sin(a) * r * 0.8; if (!blocked(x, y) && open2(pl.x, pl.y, x, y)) { bx = x; by = y; break; } }
    mate = addPerson(bx, by, {id: 'mate', name: 'Player 2', team: 0, inv: mateKit()}); if (mate) { mate.goalT = 0; mate.goal = null; mate.map = null; } return !!mate;
  }
  /** out cold: lies there, can be treated and searched, wakes up by himself (or to smelling salts) */
  function knockOut(secs = 45) { if (!addMate() || (mate.down && mate.down.dead)) return; as(mate, () => { goCold(secs); HP.concuss(pl, 0.5); Snd.play('thud', {vol: 0.6}); }); }
  function hurtMate() {
    if (!addMate(mate && mate.down && mate.down.dead)) return; as(mate, () => {
      const B = pl.body, parts = ['torso', 'armL', 'armR', 'legL', 'legR'].sort(() => Math.random() - 0.5); pl.vit.hp = 28 + Math.random() * 14;
      for (const p of parts.slice(0, 3)) { B[p].hp = 25 + Math.random() * 35; B[p].bleed = 0.25 + Math.random() * 0.4; B[p].bandaged = false; const [px, py] = partPixel(REF.surv, p, pl.face); if (plStain >= 0) stains.woundEntity(plStain, pl.face, px, py, 1, SIL.surv && SIL.surv[pl.face]); } B[parts[3]].sprain = 0.7; B.head.hp = 60; pl.conc = 0.5;
      Snd.play('bullethitbody', {vol: 0.8}); gore.mist(pl.x, pl.y, 16, 0.5);
    });
  }
  function killMate() { if (mate) as(mate, () => die('bled')); }
  function dropMate() { if (mate) removePerson(mate); }
  /** what you can do with somebody, over their head: under the mouse, their health (and their things, if they can't stop you); with
   *  something medical in your hand, the right mouse button treats a friend instead of you. And the names of the other players */
  const tagEls = new Map();
  function updateTip() {
    const h = pl.lug ? null : hovered(), p = pl.lug ? null : otherInReach(), M2 = h || p, open = ui && ui.open, rows = [];
    if (h && !helpless(h) && (strange(h) || [0, 0])[1]) rows.push(['E', 'TRADE']); else if (h) { rows.push(['E', 'HEALTH']); if (helpless(h)) { rows.push(['F', 'SEARCH']); if (!pl.lug) rows.push(['C', 'CARRY']); } } if (h && waterIn(pl.inv.hand) && h.team === pl.team) rows.push(['RMB', 'POUR WATER']); if (p) rows.push([window.Inv.def(pl.inv.hand).revive ? 'LMB' : 'HOLD RMB', window.Inv.USES[window.Inv.def(pl.inv.hand).use].verb.toUpperCase()]);
    const tip = rows.length && !open && !pl.use && boom.blind < 0.4; if (doorUI.tip) doorUI.tip(tip ? [(M2.x - camLeft()) * VW4 - UX, (M2.y - camTop()) * VW4 - UY - (M2.down ? 20 : 46) * VW4 - 24] : null, tip ? rows : []);
    for (const [w, el] of tagEls) if (!folk.includes(w)) { el.remove(); tagEls.delete(w); }
    for (const w of folk) {
      const named = w !== ME && (!rival(w) || !!strange(w)); let el = tagEls.get(w); const icn = !!(w.talking || w === ME && w.muted); if (!named && !icn) { if (el && !el.hidden) el.hidden = true; continue; }
      if (!el) { el = document.createElement('div'); el.className = 'nm-tag'; el.append(document.createElement('span'), document.createElement('i')); if (voice) el.lastChild.style.backgroundImage = voice.ICON; ui.space.prepend(el); tagEls.set(w, el); }
      if (el.lastChild.hidden === icn) el.lastChild.hidden = !icn; const no = !w.talking && icn; if (voice && el.no !== no) { el.no = no; el.lastChild.style.backgroundImage = no ? voice.NOICON : voice.ICON; } if (!!el.solo === named) { el.solo = !named; el.classList.toggle('solo', !named); }
      const sx = (w.x - camLeft()) * VW4 - UX, sy = (w.y - camTop()) * VW4 - UY, show = !w.lugged && (w === ME || seeK(w.x, w.y) > 0) && !(boom.hidden(w.x, w.y - 6) || boom.blind > 0.3) && sx > -80 - UX && sx < 2000 + UX && sy > -20 - UY && sy < 1240 + UY; if (el.hidden === show) el.hidden = !show;      // not through smoke
      if (show) { const name = named ? w.name : ''; if (el.firstChild.textContent !== name) el.firstChild.textContent = name; const at = `translate(${sx.toFixed(1)}px,${(sy - (w.down ? 16 : medical(pl.inv.hand) ? 44 : 38) * VW4).toFixed(1)}px) translate(-50%,-100%)`; if (el.at !== at) el.style.transform = el.at = at;          /* (moved, not laid out anew) */ }
    }
  }
  /** names and what people say go where the picture just drawn has them: with the kick of a gun and the shaking of a blast in it */
  function overHeads() {
    const dx = (camLeft() - cam.left) * VW4, dy = (camTop() - cam.top) * VW4; if (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2) for (const el of tagEls.values()) if (!el.hidden && el.at) { const m = /translate\((-?[\d.]+)px,(-?[\d.]+)px\)/.exec(el.at); if (m) el.style.transform = el.at = `translate(${(+m[1] + dx).toFixed(1)}px,${(+m[2] + dy).toFixed(1)}px) translate(-50%,-100%)`; }
    if (talk) talk.follow();
  }
  /** stand and look at you, follow you, or walk about. He finds his way by flooding outwards from where he wants to be */
  function driveMate(w, dt) {
    const D = w.drive, d = Math.hypot(ME.x - w.x, ME.y - w.y), busy = (ME.use && ME.use.who === w) || (menu && menu._state.who === w); let gx = 0, gy = 0, fast = false; w.goalT -= dt;
    if (!w.down && w.dazed <= 0 && !busy && mateMode !== 'stand') {
      if (mateMode === 'follow') { if (d > (w.goal ? 34 : 52)) { if (!w.goal || w.goalT <= 0) { w.goal = [ME.x, ME.y]; w.goalT = 0.35; w.map = null; } fast = d > 120; } else w.goal = null; }
      else if (as(ME, hovered) === w) w.goal = null;
      else if (!w.goal && w.goalT <= 0) { const L = boom.flood(w.x, w.y, 200).filter(q => q[2] > 50); if (L.length) { const q = L[Math.random() * L.length | 0]; w.goal = [q[0] * TILE + 8, q[1] * TILE + 8]; w.map = null; w.goalT = 7; } }
      else if (w.goal && (w.goalT <= 0 || Math.hypot(w.goal[0] - w.x, w.goal[1] - w.y) < 8)) { w.goal = null; w.goalT = 1 + Math.random() * 3; }
      if (w.goal) {
        if (!w.map) { w.map = new Map(); for (const [i, j, k] of boom.flood(w.goal[0], w.goal[1], 620)) w.map.set(j * MW + i, k); }
        const tx = Math.floor(w.x / TILE), ty = Math.floor(w.y / TILE), at0 = w.map.get(ty * MW + tx); let best = at0 === undefined ? 1e9 : at0, bx = w.goal[0], by = w.goal[1];
        if (best > 20) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const v = w.map.get((ty + j) * MW + tx + i); if (v === undefined || v >= best || (i && j && (at(tx + i, ty) || at(tx, ty + j)))) continue; best = v; bx = (tx + i) * TILE + 8; by = (ty + j) * TILE + 9; }
        const l = Math.hypot(bx - w.x, by - w.y) || 1; gx = (bx - w.x) / l; gy = (by - w.y) / l; if (at0 === undefined && !open2(w.x, w.y, bx, by)) { gx = gy = 0; }
      }
    } else w.goal = null;
    D.x = gx; D.y = gy; D.sprint = fast; if (gx || gy) { D.tx = w.x + gx * 60; D.ty = w.y + gy * 60; } else if (d < 90 || mateMode !== 'wander') { D.tx = ME.x; D.ty = ME.y; }
  }
  // ---------------------------------------------------------------- what people say, typed out over their heads (talk.js)
  let foeTongue = '';                                 // what enemies speak: '' some this, some that
  let ambient = null, talk = null, playersT = 0, playersL = []; const EMPTY = [];
  function makeTalk() {
    if (!window.Talk || !window.LINES) return; const box = ui.space, plays = () => { const t = performance.now(); if (t - playersT > 150) { playersT = t; playersL = folk.filter(w => !w.brain && !(w.net && w.net.foe) && !(w === ME && (HOSTING || NET.role === 'server'))); } return playersL; };
    talk = window.Talk.create({tongue: () => foeTongue, snd: SND, space: () => box, me: () => ME, folk: () => folk, players: plays, state: w => stateOf(w), horde, gunOf, meleeOf, squads: () => squads.values(), runs: () => NET.role !== 'client', send: (w, q) => { if (NET.role && NET.say) NET.say(w, q); }, style: myStyle, fine: () => UK * (window.devicePixelRatio || 1), hatOf: w => { const h = w.look && w.look.hat, H = window.Acc && window.Acc.LISTS.hat[h]; return H && H[2] && !(w.inv.wear.head && window.Inv.def(w.inv.wear.head).covers) ? H[0].toLowerCase().replace(/,.*/, '') : ''; }, gunName: w => gunOf(w.inv.hand) ? window.Inv.def(w.inv.hand).name : '',
      on: () => pref.talk && !HOSTING && !fly && !(mm && mm.on), dark: () => lightMode !== 'day', rain: w => sky.on.some(q => /rain/.test(q.k) && q.want > 0.1) && outdoors(w.x, w.y), bombs: () => { let L = null; for (const e of items) if (e.live) (L || (L = [])).push(e); return L || EMPTY; },
      zeds: (x, y, r) => { const q = horde.count ? horde.query(x - r, y - r, x + r, y + r, zbuf) : 0; let n = 0; for (let k = 0; k < q; k++) if (horde.alive[zbuf[k]]) n++; return n; },
      sees: w => !HOSTING && !w.lugged && (w === ME || seeK(w.x, w.y) > 0) && !(boom.hidden(w.x, w.y - 6) || boom.blind > 0.4) && Math.abs(w.x - cam.x) < VW / 2 + 30 && Math.abs(w.y - cam.y) < VH / 2 + 50,
      view: () => [-UX, -UY, 1920 + UX, 1080 + UY], place: w => [((w === pl ? Math.round(w.x * 4) / 4 : w.x) - cam.left) * VW4 - UX, (w.y + (w.limpY || 0) - cam.top) * VW4 - UY - (w.down ? 18 : rival(w) ? 40 : medical(pl.inv.hand) && w !== ME ? 52 : 46) * VW4],          // (always as high over the head, whatever he does and wherever you look)
      loaded: (it, G) => it.tubes ? it.tubes.filter(Boolean).length : (it.mag ? it.mag.rounds : 0) + (it.rounds || 0) + (it.chamber ? 1 : 0), stamina: () => stateOf(ME).melee.m.st / melee.ST.max,
      spare: (w, it, G) => { let n = 0; if (G.mag && !it.tubes) for (const m of w.inv.mags(G.mag)) n += m.it.rounds; for (const q of w.inv.all()) if (q !== it && (it.tubes ? window.Inv.def(q).shell : q.key === G.ammo)) n += it.tubes ? 1 : q.n; return n; }});
  }
  /** how what you say looks and sounds, as it goes over the line */
  const myStyle = () => [pref.typing, pref.pitch, pref.font, pref.ink].join('.');
  // ---- what players write to each other (chat.js)
  let chat = null; const CHATS = {near: 0, radio: 1, dead: 2}, WAYS = ['near', 'radio', 'dead', 'near', 'server'], farOf = m => window.Chat.REACH[m] || 520;
  function makeChat() {
    if (!window.Chat || !window.Speech || HOSTING) return;
    chat = window.Chat.create({space: ui.space, opened: letGo, closed: () => screenEl.focus(), ways: () => { const D = ME.down; if (D && D.dead) return [['dead', 'Dead']]; if (D && D.ko) return []; return radioHeld(ME.inv) ? [['radio', 'Radio'], ['near', 'Nearby']] : radioIn(ME.inv) ? [['near', 'Nearby'], ['radio', 'Radio']] : [['near', 'Nearby']]; },
      send(text, way) { const st = myStyle(), mood = window.Speech.moodOf(text); chatLine(ME, text, way, st); if (NET.role === 'client') NET.chat(text, CHATS[way] || 0, st); if (way === 'dead') return; if (talk) talk.typed(ME, text, st, mood); if (NET.role !== 'client') spoken(ME, text, mood); }});
  }
  function chatLine(w, text, way, st) { if (!chat) return; const q = window.Speech.style(st); chat.line({name: w ? w.name && w !== ME ? w.name : pref.name.trim() || 'You' : '', text, way, colour: window.Speech.colour(q.colour)}); if (way === 'radio' && w !== ME && window.Snd.has('radioon')) Snd.play('radioon', {vol: 0.3}); }
  /** somebody else wrote: k 0 near, 1 over the radio from far off, 2 the dead, 3 over the radio but right here, 4 the server */
  function chatIn(w, text, k, st) { if (!w && k !== 4) return; chatLine(w, String(text), k === 3 ? 'radio' : WAYS[k] || 'near', st); if (talk && (k === 0 || k === 3)) talk.typed(w, String(text), st, window.Speech.moodOf(String(text))); }
  /** what's said out loud is heard: by the dead things, and by enemies, who may have an answer */
  function spoken(w, text, mood) { const far = farOf(mood); if (w.hid || w.lugged) return; const r = Math.min(420, far * 0.32); if (w.team !== 1 && horde.count) horde.call(w, w.x, w.y, r); for (const q of squads.values()) if (q.men.length) q.voice(w, w.x, w.y, r); if (talk) talk.heardText(w, text, Math.min(520, far)); }
  /** your own character has something to say about that */
  const remark = (topic, gap) => { if (talk && pl === ME) talk.mine(topic, gap); };
  // ---------------------------------------------------------------- voice chat (voice.js)
  const RADIO = {walkie: 1, comms: 1};          // (comms: worn, so it's always at your mouth, and it only passes on voices)
  let voiceBox = null; const radioWorks = it => !!it && !!RADIO[it.key] && it.lit !== false, comms = inv => { if (inv) for (const it of inv.all()) if (it.key === 'comms' && it.lit !== false) return true; return false; }, radioHeld = inv => !!inv && (radioWorks(inv.hand) || comms(inv)), radioIn = inv => { if (inv) for (const it of inv.all()) if (radioWorks(it)) return true; return false; }, onGround = []; let groundT = 0;
  const voice = window.Voice ? window.Voice.create({Snd: SND, me: () => ME, echo: () => mate, folk: () => folk, has: w => radioIn(w.inv), holds: w => radioHeld(w.inv), chan: w => gv && gv.q ? w.team | 0 : 0, clean: w => !radioWorks(w.inv.hand) || w.inv.hand.key === 'comms', out: w => !!w.down && !!(w.down.dead || w.down.ko), away: () => false, ghost: w => NET.role === 'client' && !!w.down && !!w.down.dead, linked: () => NET.role === 'client', send: (b, s, l) => NET.voice(b, s, l), sendRaw: b => NET.voiceRaw(b), voiced: n => NET.voiced(n), oops: e => { NET.lastError = 'voice: ' + e; }, lineSrc: 'voiceline.js', person: id => folk.find(w => w.nid === id && w !== ME), idOf: w => w.nid, sendAir: b => NET.air(b),
    items: () => { if (performance.now() > groundT) { groundT = performance.now() + 250; onGround.length = 0; for (const e of items) if (radioWorks(e.it) && onGround.length < 4 && Math.hypot(e.x - ME.x, e.y - ME.y) < 900) onGround.push(e); } return onGround; },
    noise: (w, x, y, r, radio, who) => {                            // zombies and enemies hear it: less far out of a house
      if (w.hid || w.lugged) return; if (roofIn && roofIn[Math.floor(y / TILE) * MW + Math.floor(x / TILE)]) r *= 0.65; if (!radio) w.noiseT = Math.max(w.noiseT || 0, performance.now() + 2500);
      if (w.team !== 1 && horde.count) horde.call(who || w, x, y, r); for (const q of squads.values()) if (q.men.length) q.voice(w, x, y, r);
    }}) : null;
  if (voice && window.Net) window.Net.opt.voice = ch => voice.line(ch);          // (a line for voice alone, which a thread of its own looks after)
  /** something loud came out of every other walkie there is: whatever is near one of them hears that */
  function airNoise(w) { const at = (o, r) => { if (horde.count) horde.call(o, o.x, o.y, r); for (const q of squads.values()) if (q.men.length) q.voice(w, o.x, o.y, r); }; for (const o of folk) if (o !== w && !o.hid && !o.lugged && radioIn(o.inv)) at(o, radioHeld(o.inv) ? 110 : 40); let n = 0; for (const e of items) if (radioWorks(e.it) && n++ < 8) at(e, 110); }
  const TEAM_COL = ['#ffffff', '#8be06a', '#ff6a5a', '#5ab4ff', '#ffd84d', '#e07aff', '#4de0c8', '#ff9a3c'], teamColour = n => TEAM_COL[n] || `hsl(${n * 67 % 360},80%,65%)`;
  const medical = it => !!it && window.Inv.def(it).cat === 'Medical' && usable(it);
  /** the other player you could treat with what's in your hand */
  function otherInReach() {
    if (pl.down || pl.nade || !medical(pl.inv.hand)) return null; const back = !!window.Inv.def(pl.inv.hand).revive; let best = null, bd = back ? 38 : 30;          // (the dead have no side)
    for (const w of folk) { if (w === pl || w.team !== pl.team && !back) continue; const d = Math.hypot(w.x - pl.x, w.y - pl.y); if (d < bd && back === !!(w.down && w.down.dead) && open2(pl.x, pl.y, w.x, w.y)) { bd = d; best = w; } }
    return best;
  }
  /** a bottle of water in your hand: right mouse pours it over whoever is under the mouse, else over yourself */
  const waterIn = it => !!it && it.key === 'bottle';
  function pourOver() { const w = hovered(); if (startWash({k: 'hand'}, w && w.team === pl.team ? w : null)) pokeHud(); }
  /** boosters, drink, and hot food */
  function homeMade(who, d) { if (d.boost) HP.take(who, d.boost[0], d.boost[1], d.boost[2]); if (d.booze) who.booze = Math.min(1.4, (who.booze || 0) + d.booze); if (d.warm) who.warm = Math.max(who.warm || 0, d.warm); }
  /** what a medical item does, to whoever it's used on */
  function treat(who, d, part) {
    if (pl === ME && who !== ME && who.team === ME.team && !who.brain && !NET.guess) { if (!d.revive) ME.run.healed++; else if (who.down && who.down.dead) { ME.run.back++; CH.did('saved'); } }
    if (NET.role && !NET.owned(who)) { if (!part && d.part) part = aimPart(who, d); if (NET.may()) NET.hurt(who, 't', [{use: d.use, eff: d.eff || {}, fix: d.fix, revive: d.revive, back: d.back, part: d.part, boost: d.boost, booze: d.booze, warm: d.warm}, part || null]); return; }
    if (MOD.on('blood') && d.use === 'bandage' && who.vit.hp > 0) { who.vit.hp = Math.min(100, who.vit.hp + 14); } const V = who.vit, B = who.body, you = who === pl, slot = you ? plStain : stainOf(who), F = d.fix || {}, wrap = (p, dirty) => { if (slot >= 0) stains.bandageEntity(slot, REF.surv, CUT_CODES[p], p === 'head' ? 0.4 : B[p].woundRel ?? 0.5, p === 'head' ? 2 : 3, dirty); };
    if (d.revive) { if (who.down && who.down.dead) { who.down = Object.assign(who.down, {dead: false, ko: false, t: 0, stay: 0.4}); V.hp = d.back || 30; for (const p of HP.PARTS) { B[p].bleed = 0; B[p].art = 0; B[p].inf = Math.min(B[p].inf, 0.3); B[p].hp = Math.max(30, B[p].hp); } who.cause = ''; who.dazed = 3; } return; }
    for (const [k, val] of Object.entries(d.eff)) { if (k in VIT_NAME) V[k] = Math.max(0, Math.min(100, V[k] + val)); else if (k === 'regen') who.regen = Math.max(who.regen, val); else if (k === 'rush') who.rush = val; else if (k === 'pain') who.pain = Math.max(who.pain, val); else if (k === 'anti' || k === 'fung' || k === 'regrow') who[k] = Math.max(who[k], val); } homeMade(who, d);
    if (d.use === 'bandage') { const b = B[part || aimPart(who, d) || 'torso'], p = part || aimPart(who, d) || 'torso', dirty = b.bleed > 1.2; if (HP.bandage(b)) wrap(p, dirty); }
    if (F.bleed === 'all') for (const p of HP.PARTS) { const b = B[p]; b.germ = 0; b.dirt = Math.min(b.dirt, 0.2); if (!HP.canWrap(b)) continue; if (b.bleed > 0 || b.open > 0 || b.hp < 70) { wrap(p, b.bleed > 1.2); b.bandaged = true; } b.bleed = 0; if (HP.heals(b)) b.hp = Math.min(HP.cap(b), b.hp + F.parts); }
    if (!part && d.part) part = aimPart(who, d); const P = part && B[part];
    if (P) {
      if (F.bleed === 'limb') { if (P.bleed > 0 || P.art > 0) wrap(part, P.art > 0); HP.tourniquet(P); }
      if (F.frac && P.frac > 0) { wrap(part, false); P.splinted = true; } if (F.sprain && P.sprain > 0.02) { wrap(part, false); P.sprain *= F.sprain; P.strapped = true; }
      if (F.antiseptic) HP.antiseptic(P); if (F.burn) { P.burn = 0; wrap(part, false); } if (F.shrap) { HP.pluck(P, F.shrap === 'hand'); Snd.play('tweeze', {x: who.x, y: who.y, vol: 0.9, rate: 1.2}); if (F.shrap === 'hand') gore.spray(who.x, who.y, 14, Math.random() * 6.283, 0.4, 0.6); }
      if (F.disl) HP.reset(P, F.disl === 'hard');
    }
    if (F.wash) { for (const p of HP.PARTS) HP.wash(B[p]); if (slot >= 0) stains.wash(slot); if (who.fire > 0) { who.fire = 0; Snd.play('douse', {x: who.x, y: who.y, vol: 1}); } fx.emit('drips', who.x, who.y, {z: 24, count: [14, 20], colors: ['#bfe3f3', '#7cc4ea', '#ffffff']}); }
    if (F.head) { who.conc = Math.max(0, who.conc - F.head); who.dazed = 0; if (who.down && who.down.ko) who.ko = Math.min(who.ko, 0.6); if (you) { Snd.hearAgain(); senses.clearHead(); gun.sup = 0; } }
  }
  /** somebody somewhere else did that to you */
  function treated(d, part) { treat(pl, d, part); if (d.revive) { if (prag.count) { liftRag(prag, 0, 70); prag.state[0] = 1; } Snd.play('zap', {vol: 1.1}); } else if (d.use === 'reset' || d.use === 'knock') { senses.hurt(0.6, Math.random() * 6.283); shake(0.25); } pokeHud(); }
  // ---- melee weapons (melee.js): it decides, these are its hands in the world
  for (const k of Object.keys(window.MELEE_ART)) GN.ART[k] = window.MELEE_ART[k];
  const HANDS = {swung: (a, reach, w, heavy) => { if (pl.shade && !(pl === ME && cf(pl, 'reaper'))) later(0.25, () => CH.reveal(ME)); if (!monsters.length || pl !== ME) return; for (const o of monsters) { if (o.hide || o.tint || o.thing || o.z > 24) continue; const dx = o.x - ME.x, dy = o.y - ME.y, d = Math.hypot(dx, dy); if (d < reach + (o.k === 'hatred' ? 22 : 10) && Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - a), Math.cos(Math.atan2(dy, dx) - a))) < 1.1) later(0.07, () => hitMonster(o, o.x - dx / (d || 1) * 6, o.y - dy / (d || 1) * 6, dx / (d || 1), dy / (d || 1), (w.dmg || 25) * (heavy ? 2 : 1))); } }, person: (v, h, o) => personHit(v, h, o), bounced: (...a) => bounceOff(...a), horde, hb, body: () => body, def: k => window.Inv.DEFS[k], uiOpen: () => !!(ui && ui.open), pokeHud, shake: k => shake(k), hurt: (i, d, dx, dy, k) => { const own = pl === ME && !NET.show, u = i >= 0 ? horde.uid[i] : 0; if (own) CH.by({hand: true}); const r = byHand(i, d, dx, dy, k); if (own && d > 6) { CH.handHit(); if (cf(ME, 'bleedhit')) for (let q = 1; q < 5; q++) later(q * 0.6, () => { const j = hb._index(u); if (j >= 0 && horde.alive[j]) { horde.bleed[j] = Math.max(horde.bleed[j], 1.6); hurtZombie(j, 5, 0, 0, 10); } }); if (cf(ME, 'hothands') && Math.random() < 0.18 && hb._index(u) >= 0) flaming.set(u, {t: 3, burn: 7}); } return r; }, fell: fellZombie,
    kick: (x, y) => { gun.camKick[0] += x; gun.camKick[1] += y; }, later: (t, f) => later(t, f),
    mark: (kind, x, y, o) => slashes.push(Object.assign({kind, x, y, t: -(o.delay || 0), life: kind === 'ring' ? 0.2 : 0.14, col: '#ffffff', seed: Math.random() * 6.28}, o)),
    thrift: () => (perkOf(pl) === 'light' ? 0.75 : 1) * CH.breath(pl), swing: () => CH.swing(pl), wind: () => cv(pl).stamR, might: () => CH.might(pl) * (pl.brain ? 1 : MOD.v.blade) * (perkOf(pl) === 'strong' ? 1.2 : 1) * CF.edge(pl.inv.hand) * (body.arm || 1),
    /** a hit (or a wall) takes its share out of something makeshift */
    used: k => { const it = pl.inv.hand; if (!MOD.v.bladeWear || !CF.isWorn(it) || pl.brain || NET.replay || NET.show) return; if (CF.wear(it, k)) { pl.inv.ver++; Snd.play('woodbreak', {vol: 0.9, rate: 1.2}); fx.emit('chips', pl.x + pl.ax * 14, pl.y + pl.ay * 10, {z: 14, dir: Math.random() * 6.28, count: [6, 9]}); remark('broken'); } },
    /** bad wrists, 0 (fine) .. 1.5: a one-handed weapon is mostly the right one, a two-handed one needs both */
    wrist: two => { const R = HP.hurts(pl, 'armR') + (pl.body.armR.hp < 40 ? 0.25 : 0), L = HP.hurts(pl, 'armL') + (pl.body.armL.hp < 40 ? 0.25 : 0); return two ? (R + L) * 0.75 : R + L * 0.15; },
    strain: (two, k) => { for (const p of two ? ['armR', 'armL'] : ['armR']) { const B = pl.body[p]; if (B.sprain > 0.1) { B.sprain = Math.min(1, B.sprain + k * (B.strapped ? 0.4 : 1)); pl.pinch = 0.15; } } },
    sprain: two => sprainPlayer(two && Math.random() < 0.5 ? 'armL' : 'armR', 0.35),
    /** split in two: what's left of it goes everywhere */
    split: (x, y, dx, dy) => { gore.chunks(x, y, 18, 1.3, 10); gore.mist(x, y, 20, 1.2); bloodSpray(x, y, x - dx * 12, y - dy * 12, 1.5); Snd.play('gore', {x, y, vol: 1}); },
    /** steel (or wood, or plastic) meets claws */
    clash: (x, y, a, w) => {
      const hard = !/bat|swatter|spear|shield/.test(w.key);
      Snd.play('parry', {vol: 1.15}); Snd.play(w.key === 'swatter' ? 'swat' : hard ? 'clank' : 'thud', {vol: hard ? 0.5 : 0.7, rate: hard ? 1.25 : 1.1}); Snd.play('shovehit', {vol: 0.7, rate: 0.8});
      shake(0.5); gun.camKick[0] -= Math.cos(a) * 9; gun.camKick[1] -= Math.sin(a) * 7;
      flashLight(x, y, 110, 1.6, hard ? [1, 0.85, 0.55] : [0.9, 0.95, 1], 0.09);
      if (hard) for (let k = -1; k <= 1; k++) fx.emit('bsparks', x, y, {z: 16, dir: a + k * 0.7, count: [6, 10]}); else fx.emit(w.flat ? 'chips' : 'splinter', x, y - 16);
      fx.emit('impactpop', x, y, {z: 16}); fx.emit('impactsmoke', x, y, {z: 14, dir: a, count: [2, 4]}); fx.emit('skid', pl.x, pl.y, {count: [4, 7], dir: a + Math.PI, colors: groundDust(pl.x, pl.y) || undefined});
      slashes.push({kind: 'clash', x, y, a, t: 0, life: 0.3, hard}, {kind: 'parry', own: true, x: pl.x, y: pl.y, a, t: 0, life: 0.22});
    },
    /** a blow broke your swing: the wind-up arc in front of you snaps into red pieces, the weapon is knocked off its line */
    broken: (a, k) => {
      slashes.push({kind: 'snap', own: true, x: pl.x, y: pl.y, a, k, t: 0, life: 0.42, seed: Math.random() * 6});
      Snd.play('guardup', {vol: 1, rate: 0.6}); Snd.play('clank', {vol: 0.35, rate: 0.75}); gun.camKick[0] -= Math.cos(a) * 3; gun.camKick[1] -= Math.sin(a) * 3;
    },
    /** stopped on a raised weapon */
    blocked: (x, y, a, w, ram, left) => {
      const hard = !/bat|swatter|spear|shield/.test(w.key), v = ram ? 1 : 0.75;
      Snd.play('blockhit', {x, y, vol: ram ? 1.15 : 0.95, rate: (ram ? 0.88 : 1) * (0.85 + 0.17 * left) * (0.97 + Math.random() * 0.06)});      // (it sounds duller the less you have left)
      Snd.play(w.key === 'swatter' ? 'swat' : hard ? 'clank' : 'thud', {x, y, vol: v * (w.flat ? 0.6 : 0.3)});
      shake(ram ? 0.4 : 0.2); gun.camKick[0] -= Math.cos(a) * (ram ? 8 : 4); gun.camKick[1] -= Math.sin(a) * (ram ? 6 : 3);
      if (hard) fx.emit('bsparks', x, y, {z: 15, dir: a, count: [4, 7]}); else fx.emit(w.flat ? 'chips' : 'splinter', x, y - 15);
      fx.emit('skid', pl.x, pl.y, {count: ram ? [5, 8] : [2, 4], dir: a + Math.PI, colors: groundDust(pl.x, pl.y) || undefined});
      slashes.push({kind: 'star', x, y, t: 0, life: 0.1, n: 5, r: ram ? 10 : 7, col: '#cfdbe4', seed: Math.random() * 6});
    },
    /** nothing left to hold it with: flat on your back, and the weapon goes flying */
    blockBreak: (x, y, a, w) => {
      Snd.play('blockbreak', {x, y, vol: 1.25});
      shake(0.8); gun.camKick[0] -= Math.cos(a) * 13; gun.camKick[1] -= Math.sin(a) * 10; flashLight(x, y, 90, 1.3, [1, 0.9, 0.7], 0.08);
      fx.emit('bsparks', x, y, {z: 16, dir: a, count: [10, 16]}); fx.emit('debris', x, y, {z: 14, count: [4, 7]});
      slashes.push({kind: 'star', x, y, t: 0, life: 0.2, n: 9, r: 18, col: '#f2b33d', seed: Math.random() * 6}, {kind: 'ring', x, y, t: 0, life: 0.25, r: 26, col: '#ffffff'});
      const it = pl.inv.hand;
      if (it) {                                                                   // up and over your shoulder, off to one side
        const b = a + Math.PI + (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.8), v = 95 + Math.random() * 45;
        pl.inv.hand = null; pl.inv.ver++; spawnItem(it, pl.x, pl.y + 1, {z: 20, vx: Math.cos(b) * v, vy: Math.sin(b) * v * 0.8, vz: 125, va: (Math.random() < 0.5 ? -1 : 1) * 20, a: Math.random() * GA});
        Snd.play('throwit', {vol: 0.9, rate: 0.9});
      }
      if (ragdollPlayer(pl.x + Math.cos(a) * 12, pl.y + Math.sin(a) * 12, 1.5)) { pl.down.quick = true; pl.downCd = 7; }
      void w;
    },
    /** 'a+b': both at once, for things that are made of sounds we already have */
    snd: (k, o) => { const ks = k.split('+'); for (const q of ks) Snd.play(q, ks.length > 1 ? Object.assign({}, o, {vol: (o && o.vol || 1) * 0.8}) : o); }, slash: L => slashes.push(L),
    fx: (n, x, y, o) => fx.emit(n === 'sparks' ? 'bsparks' : n === 'ricochet' ? 'impactpop' : n, x, y, o),
    dust: a => fx.emit('pushoff', pl.x - Math.cos(a) * 5, pl.y - Math.sin(a) * 3, {dir: a + Math.PI, colors: groundDust(pl.x, pl.y) || undefined, count: [5, 8]}),
    splatter: (x, y, p) => { if (Math.hypot(x - pl.x, y - pl.y) < 60) splatterPlayer(x, y, p); },
    /** a cut: blood on it, blood off it (its attack is broken off, or not, by the melee code) */
    wound: (i, hx, hy, p) => {
      // several bodies cut by one swing: two bleed at once, the rest over the next few frames (painting them all in one frame is a hitch)
      if (woundN++ >= 2) { const uid = horde.uid[i], ox = hx - horde.x[i], oy = hy - horde.y[i]; later((woundN - 2) * 0.02, () => { const j = hb._index(uid); if (j >= 0 && horde.alive[j]) cutOpen(j, horde.x[j] + ox, horde.y[j] + oy, p); }); return; }
      cutOpen(i, hx, hy, p);
    },
    bruise: (i, x, y, dx, dy, p) => { fx.emit('bump', x - dx * 5, y - 14, {count: [3, 6], dir: Math.atan2(dy, dx)}); if (p > 0.35) { gore.mist(x, y, 18, 0.25 + p * 0.3); if (Math.random() < 0.5) fx.emit('splinter', x, y - 20); } bloodOn(zombieStain(i), SIL.zomb, x, y, pl.x, pl.y, 0.3 + p * 0.5); },
    sever: (i, part) => severZombie(i, part, pl.x, pl.y),
    slam: (x, y) => {
      Snd.play('thud', {x, y, vol: 1.1}); Snd.play('meleecrush', {x, y, vol: 0.6, rate: 0.75}); shake(0.5); if (MAP.thing) { const w = meleeOf(pl.inv.hand), S = new Set(); for (const [i, j] of [[0, 0], [-6, 0], [6, 0], [0, -6], [0, 6]]) { const e = decorAt(Math.floor((x + i) / TILE), Math.floor((y + j) / TILE)); if (e && madeOf(e)) S.add(e); } for (const e of S) { fx.emit('chips', x, y, {z: 6, dir: Math.random() * 6.28, count: [5, 8]}); hurtDecor(e, (w ? w.d : 50) * 1.4 * (body.arm || 1) * CF.edge(pl.inv.hand)); } }
      const col = groundDust(x, y) || undefined;
      for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; fx.emit('pushoff', x + Math.cos(a) * 9, y + Math.sin(a) * 6, {dir: a, colors: col, count: [2, 4]}); }
      fx.emit('debris', x, y, {count: [8, 12]}); horde.stagger(x, y, 58, 110);
      cracks.burst(x, y + 13, 30); slashes.push({kind: 'ring', x, y: y + 13, t: 0, life: 0.3, r: 40, flat: true, col: '#e9e2cf'}, {kind: 'ring', x, y: y + 13, t: -0.06, life: 0.3, r: 30, flat: true, col: '#ffffff'});
      gun.camKick[1] += 12;
    },
    /** the wall the weapon would meet: [x, y] or null */
    wall: (x, y, a, r) => {
      const w0 = works.list.length && !(melee.m.act && melee.m.act.hits > 0) ? works.ray(x, y, Math.cos(a), Math.sin(a), r - 2) : null;
      const c = Math.cos(a), s = Math.sin(a), W = GN.castWall(x, y, c, s, r - 4, TILE, wallAt), q = doors.ray(x, y, c, s, W ? W.t : r - 1, true); if (q && !(w0 && w0.t < q.t)) return [x + c * q.t, y + s * q.t, q]; if (w0 && !(W && W.t < w0.t)) return [x + c * w0.t, y + s * w0.t, w0];
      const h = GN.castWall(x, y, c, s, r - 4, TILE, fixedAt), n = MAP.thing && !(melee.m.act && melee.m.act.hits > 0) ? GN.castWall(x, y, c, s, r - 2, TILE, (tx, ty) => { const e = tx >= 0 && ty >= 0 && tx < MW && ty < MH && solid[ty * MW + tx] === 5 && decorAt(tx, ty); return !!e && !!madeOf(e); }) : null; if (n && !n.inside && !(h && !h.inside && h.t < n.t)) return [x + c * n.t, y + s * n.t, {e: decorAt(n.tx, n.ty)}]; return h && !h.inside ? [x + c * h.t, y + s * h.t] : null;
    },
    /** a swing that meets a door or a pane. Returns true if that already made the noise */
    thing: (q, A, p) => {
      const c = Math.cos(A.a), s = Math.sin(A.a), w = A.w; if (q.e) { const f = madeOf(q.e), d = (A.heavy ? w.heavy.d : w.d) * (w.type === 'blunt' || /axe|shovel/.test(w.key) ? 1.3 : 0.7) * (body.arm || 1) * CF.edge(pl.inv.hand); if (f) { Snd.play(f.metal ? 'clank' : f.soft ? 'thud' : 'woodcrack', {x: p[0], y: p[1], vol: 0.9}); fx.emit('chips', p[0], p[1], {z: 9, dir: A.a + Math.PI, count: [4, 7], colors: f.metal ? ['#8f989e', '#5d666c'] : f.soft ? ['#cfc6ae', '#a99f86'] : ['#8a5a30', '#b98348', '#5e3a1c']}); hurtDecor(q.e, d); } return true; } if (q.p) { doors.strike(q.p, {by: 'melee', dmg: (A.heavy ? w.heavy.d : w.d) * 0.9, dx: c, dy: s, x: p[0], y: p[1], power: A.heavy ? 0.8 : 0.4}); return true; }
      if (q.w && q.w.boards) { works.hurt(q.w.boards, (A.heavy ? w.heavy.d : w.d) * 0.9, {x: p[0], y: p[1], dx: c, dy: s}); return true; } if (q.w) { breakGlass(q.w, p[0], p[1], c, s, 0.8); return true; }
      doors.strike(q.d, {by: 'melee', dmg: (A.heavy ? w.heavy.d : w.d) * q.d.m.melee * (q.d.locked ? 1 : 0.5), dx: c, dy: s, x: p[0], y: p[1], s: q.s, power: A.heavy ? 0.8 : 0.4}); return false;
    }};
  const newMelee = w => { const m = window.Melee.create(Object.assign({}, HANDS, {pl: w})); if (window.Sync) for (const [k, v, when] of [['press', 'mp'], ['release', 'mr', () => m.m.L], ['parry', 'pa'], ['unguard', 'un', () => m.m.R]]) { const f = m[k]; m[k] = (...a) => { if (NET.role && pl === w && (!when || when())) NET.did(v); return f(...a); }; } return m; };
  let melee = newMelee(ME);

  // ---------------------------------------------------------------- enemy survivors: what squad.js needs from the world
  // Everything it calls runs as the person who is thinking (as()), so these are the same things your keys and mouse do.
  const stateOf = w => w === pl ? {gun, melee} : w._;
  let roomMap = null, roomOf = null, dtNow = 1 / 60;
  /** how light it is at a spot anywhere on the map, 0..1 (the light map itself only covers your screen): the time of day, plus every
   *  lamp, fire and flash that reaches it past the walls */
  const FALL = [[0, 1], [0.35, 0.62], [0.7, 0.22], [1, 0]];
  function litAt(x, y, own) {                          // (own: the flash of a gun counts only if it goes off in that person's own hands)
    if (lightMode === 'day') return 1; let v = Math.max(...(baseLight() || [1]));
    const LS = light.lampsIn(x, y, x, y), LM2 = light._mob; for (let q = 0; q < LS.length; q++) if ((v += litBy(LS[q], x, y, own)) >= 1) return 1; for (const m of LM2) if ((v += litBy(m, x, y, own)) >= 1) return 1;
    return v;
  }
  function litBy(L, x, y, own) {
      if (!L.on || L.eye || own && L.flash && !(L.flash === 'gun' && Math.hypot(x - L.x, y - L.y) < 34)) return 0; const dx = x - L.x, dy = y - L.y, d = Math.sqrt(dx * dx + dy * dy); if (d >= L.radius) return 0; const t = d / L.radius; let k = 0; for (let q = 1; q < 4; q++) if (t <= FALL[q][0]) { const [a, va] = FALL[q - 1], [b, vb] = FALL[q]; k = va + (vb - va) * (t - a) / (b - a); break; }
      if (L.cone) { const off = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - L.cone.dir), Math.cos(Math.atan2(dy, dx) - L.cone.dir))); k = Math.max(k * Math.max(0, Math.min(1, (L.cone.width + 0.15 - off) / 0.3)), 0.35 * Math.max(0, 1 - d / 26)); }
      k *= Math.min(1, L.power) * Math.max(...L.color); return k < 0.02 || d > 14 && !open2(L.x, L.y, x, y) ? 0 : k;
  }
  /** out of doors? (rooms: the smaller spaces you get when every door and window counts as wall) */
  function outdoors(x, y) {
    if (roomOf !== solid) {
      roomOf = solid; if (MAP.inner) { roomMap = MAP.inner; return !roomMap[Math.floor(y / TILE) * MW + Math.floor(x / TILE)]; } roomMap = new Uint8Array(MW * MH); const id = new Int32Array(MW * MH), wall = c => solid[c] === 1 || solid[c] === 2 || solid[c] === 3 || !!doors.at(c % MW, (c / MW) | 0); let n = 0;
      for (let c = 0; c < id.length; c++) { if (id[c] || wall(c)) continue; n++; const Q = [c]; id[c] = n; for (let k = 0; k < Q.length; k++) { const q = Q[k], qx = q % MW; for (const e of [qx ? q - 1 : -1, qx < MW - 1 ? q + 1 : -1, q - MW, q + MW]) if (e >= 0 && e < id.length && !id[e] && !wall(e)) { id[e] = n; Q.push(e); } } if (Q.length < 420) for (const q of Q) roomMap[q] = 1; }
    }
    return !roomMap[Math.floor(y / TILE) * MW + Math.floor(x / TILE)];
  }
  /** what this person should do about themself next: something to use, or {hands: what, part}; null: nothing they can */
  function remedy(w) {
    const L = [...w.inv.all()].filter(it => medical(it) && !window.Inv.def(it).revive), of = k => L.find(it => it.key === k), B = w.body, v = w.vit, any = f => HP.PARTS.some(p => f(B[p]));
    if (any(b => b.art > 0) && of('tourniquet')) return of('tourniquet');
    if (any(b => b.shrap > 0)) return of('tweezers') || {hands: 'pull', part: null};
    if (w.bleeding > 0.05) { const it = v.hp < 60 && of('medkit') || of('bandage') || of('medkit') || of('tourniquet'); if (it) return it; }
    if (any(b => b.disl)) return {hands: 'reset', part: null};
    if (w.spored > 0.05 && !(w.fung > 0) && (of('antifungal') || !(w.anti > 0) && of('antibiotics'))) return of('antifungal') || of('antibiotics');
    { const [i] = HP.worst(w); if (i > 0 && i <= HP.SEVERE && of('antiseptic')) return of('antiseptic'); if (i > HP.SEVERE && !(w.anti > 0) && of('antibiotics')) return of('antibiotics'); }
    if (v.hp < 62) { const it = of('medkit') || of('bloodbag') || of('syringe') || of('bandage') || (w.regen > 0 ? null : of('pills')); if (it) return it; }
    if (any(b => b.frac > 0 && !b.splinted)) { const it = !(w.regrow > 0) && of('bonegrow') || of('splint'); if (it) return it; }
    if (any(b => b.burn > 0.1) && of('burnkit')) return of('burnkit'); if (any(b => b.sprain > 0.5 && !b.strapped) && of('splint')) return of('splint');
    if (any(b => b.open > 0 && !b.bandaged) && of('bandage')) return of('bandage');
    return null;
  }
  function holdItem(it) { const p = findPlace(it); if (!p) return false; if (p.k === 'hand') return true; if (gun.act) cancelGunAct(); gun.trig = false; const why = pl.inv.move(p, {k: 'hand'}); if (!why || pl === ME) return !why;
    // (what's in the hand doesn't go where the other one was: into any free place, or on the ground)
    const h = pl.inv.hand; pl.inv.hand = null; if (pl.inv.move(p, {k: 'hand'})) { pl.inv.hand = h; return false; } if (h && pl.inv.add(h)) dropItem(h); return true; }
  const SQ = {
    tile: TILE, get mw() { return MW; }, get mh() { return MH; }, at, blocked, open: open2, outdoors, folk, items, lives, horde, doors, Inv: window.Inv, GN: GN.DEFS, K: BM.K, as, add: addPerson, halfLook: R => window.Looks && window.Looks.infected ? window.Looks.infected(R) : null, looks: (R, wear) => window.Looks && window.Looks.chance ? window.Looks.chance(R, wear) : null, remove: removePerson, gunOf, meleeOf, boomOf,
    Attach: AC, you: () => ME, dt: () => dtNow, clouds: () => boom.clouds, hidden: (x, y) => boom.clouds.length > 0 && boom.hidden(x, y), dark: () => lightMode !== 'day', lit: litAt, litOn: w => lampOn(w) ? Math.max(0.75, litAt(w.x, w.y, true)) : litAt(w.x, w.y, true),
    doorAt: (tx, ty) => doors.at(tx, ty), map: () => solid, shutDoor: d => { doorDo('close', d); if (talk && Math.random() < 0.5) talk.cue(pl, 'shut'); }, braced: (w, d) => leans(w, d, doors.side(d, w.x, w.y)), lockDoor: d => { if (d.shut && !d.locked) doorDo('lock', d); }, openDoor: d => doorDo('open', d), kick: d => startKick(d), mode: modeOf, gun: () => gun, melee: () => melee,
    busy: w => !!(stateOf(w).gun.act || w.use), sup: w => stateOf(w).gun.sup, press: (w, k) => { const g = stateOf(w).gun; g.sup = Math.min(1, g.sup + k); g.flinch = Math.max(g.flinch, 0.08); },
    reach: (x0, y0, x1, y1) => { const d = Math.hypot(x1 - x0, y1 - y0) || 1, W = GN.castWall(x0, y0, (x1 - x0) / d, (y1 - y0) / d, d, TILE, wallAt), Q = doors.ray(x0, y0, (x1 - x0) / d, (y1 - y0) / d, W ? W.t : d); return Q ? Q.t : W ? W.t : d; },
    haze: (x0, y0, x1, y1) => sky.on.length && !(roofed(x0, y0) && roofed(x1, y1)) ? sky.haze : 1e9, hideOf: (f, dim) => { const F = dim && faceOf(f); return (F && F.hide || 1) * (f.shade ? 0.3 : cv(f).seen) * (perkOf(f) === 'ghost' && !(f.noiseT > performance.now()) ? Math.hypot(f.vx || 0, f.vy || 0) < 12 ? 0.35 : 0.5 : 1); }, dread: w => { const F = w && w.inv && faceOf(w); return F && F.dread || 1; }, nightEyes: w => { const F = faceOf(w); return !!F && F.view === 'night' && w.inv.wear.face.lit === true; },
    throwable(x0, y0, x1, y1) { const d = Math.hypot(x1 - x0, y1 - y0); return this.reach(x0, y0, x1, y1) > d - 40; },
    filtered, zeds(x, y, r, n) { const q = horde.count ? horde.query(x - r, y - r, x + r, y + r, zbuf) : 0; let m = 0; for (let k = 0; k < q; k++) if (horde.alive[zbuf[k]] && horde.team[zbuf[k]] !== this.team && Math.hypot(horde.x[zbuf[k]] - x, horde.y[zbuf[k]] - y) < r && ++m >= n) return true; return false; },
    /** the thickest knot of zombies round there with at least n of them: [x, y, how many] */
    pack(x, y, r, n) { const q = horde.count > n ? horde.query(x - r, y - r, x + r, y + r, zbuf) : 0; if (q < n) return null; let best = null; for (let t = 0; t < 7; t++) { const i = zbuf[(Math.random() * q) | 0]; if (!horde.alive[i] || horde.team[i] === this.team) continue; let m = 0, sx = 0, sy = 0; for (let k = 0; k < q; k++) { const j = zbuf[k]; if (horde.alive[j] && Math.hypot(horde.x[j] - horde.x[i], horde.y[j] - horde.y[i]) < 46) { m++; sx += horde.x[j]; sy += horde.y[j]; } } if (m >= n && (!best || m > best[2])) best = [sx / m, sy / m, m]; } return best; },
    nearZed(x, y, r, was) {
      const q = horde.count ? horde.query(x - r, y - r, x + r, y + r, zbuf) : 0; let b = -1, bd = r; for (let k = 0; k < q; k++) { const i = zbuf[k]; if (!horde.alive[i] || horde.team[i] === this.team) continue; let d = Math.hypot(horde.x[i] - x, horde.y[i] - y) + (horde.down[i] ? 40 : 0) - (i === was ? 6 : 0); if (lightMode !== 'day' && d > 45 && litAt(horde.x[i], horde.y[i]) < 0.07) continue; if (d < bd && (d < 26 || open2(x, y, horde.x[i], horde.y[i]))) { bd = d; b = i; } } return b;
    },
    trigger: on => { if (on && !gun.trig) { gun.trig = true; pullTrigger(); } else if (!on) gun.trig = false; }, reload: () => startReload(), cancelUse, shove: () => startShove(),
    letGo: () => { if (melee.m.L || melee.m.R) { melee.release(); melee.unguard(); } pl.holdT = 0; }, release: () => { pl.holdT = 0; melee.release(); }, swing: () => { melee.press(); pl.holdT = 0.04; }, heavy: t => { melee.press(); pl.holdT = t + 0.2; }, guard: on => { if (on) { if (!melee.m.R) melee.parry(); } else if (melee.m.R) melee.unguard(); },
    swinging: () => { const A = melee.m.act; return !!A && (A.kind === 'swing' || A.kind === 'wind'); }, meleeAct: w => meleeOf(w.inv.hand) ? stateOf(w).melee.m.act : null, meleeM: w => meleeOf(w.inv.hand) ? stateOf(w).melee.m : null, ATK: window.Horde.ATTACKS, guarding: w => { const A = stateOf(w).melee.m.act; return !!A && (A.kind === 'block' || A.kind === 'parry'); },
    /** somebody in a cardboard box who isn't moving or making a noise: it's a box */
    boxed: w => perkOf(w) === 'boxed' && Math.hypot(w.vx, w.vy) < 5 && !(w.noiseT > performance.now()) && !w.down,
    nav: () => NAV, arm: () => armNade(), putBack: () => putBack(), hold: holdItem, has: (w, k) => [...w.inv.all()].find(it => it.key === k) || null, works, low: (tx, ty) => works.list.length ? works.lowAt(tx, ty) || works.chestAt(tx, ty) : null, handWork, remedy, ill: w => HP.PARTS.some(p => { const b = w.body[p]; return b.art > 0 || b.shrap > 0 || b.disl || b.inf > 0 || b.frac > 0 && !b.splinted || b.burn > 0.1; }) || w.spored > 0.05, art: w => HP.PARTS.some(p => w.body[p].art > 0),
    /** burning ground or spores there (or right beside it)? */
    fouled: () => boom.fires.length > 0 || boom.clouds.some(c => c.kind === 'spore'), foul: (x, y, g) => boom.bad(x, y, g),
    feedShell: () => { const it = pl.inv.hand, k = it && it.tubes ? pl.inv.nextTube(it) : -1, S1 = [...pl.inv.all()].find(q => window.Inv.def(q).shell); if (!(k >= 0) || !S1) return false; return !pl.inv.move(findPlace(S1), {k: 'hand'}); },
    use: it => it.hands ? startHands(it.hands, it.part) : startUse(findPlace(it)), useOn: (it, who) => startUse(findPlace(it), false, null, who),
    grab: e => pickUp(e), takeOff: (who, it) => { const e = carried(who).find(q => q.it === it); return !!e && takeFrom(e); },
    /** dragging somebody along the ground by the collar */
    drag: (v, by, dt) => as(v, () => { if (!prag.count || v.lugged) return; const dx = by.x - pl.x, dy = by.y - pl.y, d = Math.hypot(dx, dy); if (d < 13) return; const k = Math.min(d - 13, 70 * dt) / d; for (let q = 0; q < 8; q++) { prag.x[q] += dx * k; prag.px[q] += dx * k; prag.y[q] += dy * k; prag.py[q] += dy * k; } pl.x = prag.x[3]; pl.y = prag.y[3]; if (Math.random() < dt * 8) fx.emit('skid', pl.x, pl.y, {count: [1, 2], dir: Math.atan2(-dy, -dx), colors: groundDust(pl.x, pl.y) || undefined}); }),
  };
  let foeWay = ''; const squads = new Map();                                                    // team -> the brain its survivors share
  function squadOf(team) {
    let q = squads.get(team); if (q) return q; const C = Object.create(SQ); C.team = team; q = window.Squad.create(C); if (brains) q.level = brains.level; if (foeWay) q.way = foeWay; squads.set(team, q); return q;
  }
  brains = squadOf(2);
  onShot = (by, x, y, a, G) => { if (by.team !== 1) noiseAt(by, by.x, by.y, G.quiet ? 130 : Math.min(720, G.loud || 620), G.quiet ? 9 : 18); if (!G.quiet) by.noiseT = performance.now() + 9000; if (MOD.v.shots) for (const q of squads.values()) if (q.men.length) q.heard(by, x, y, a, G.range, G.loud || 620); };

  // ---- their side of it. The horde decides who attacks and when (horde.js); the blow itself is a hitbox
  horde.onAttack = (i, kind, phase, ang) => {
    const x = horde.x[i], y = horde.y[i], uid = horde.uid[i], own = !!horde.own[i];
    if (phase === 'cancel') { hb.cancelAgent(uid); return; }
    if (phase === 'bite') { let w = null, bd = 34; for (const q of folk) if (q.down && !q.lugged) { const d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; w = q; } } if (w) { const seed = 1 + (Math.random() * 1e9 | 0); if (NET.role) NET.tell('zb', uid, w.nid, seed); as(w, () => eatPlayer(i, seed)); } return; }
    if (phase === 'wind') return;
    const a = own ? Math.atan2(horde.atkY[i], horde.atkX[i]) : ang, mine = {agents: own}, hits = (k, h) => h.ent ? !NET.owned(h.ent) ? NET.clawed(h.ent, uid, k, h) : NET.by(h.ent, () => as(h.ent, () => { const q = zombieHitsPlayer(k, h); if (q && k === 'swipe' && isMad(uid) && NET.owned(pl)) sporeIn(LIMBS[(Math.random() * 4) | 0], 0.05); return q; })) : zombieHitsZombie(k, h, uid);
    if (kind === 1) {
      Snd.play('clawmiss', {x, y, vol: 0.9});
      slashes.push({kind: 'claw', x, y, a, t: 0, life: 0.2, flip: horde.face[i] === 1 ? -1 : 1});
      hb.spawn({tag: 'swipe', owner: {agent: uid, i, team: horde.team[i] === MAD ? -1 : horde.team[i]}, shape: 'arc', r: 26, half: 0.95, dir: a, life: ATKS[1].live, max: 1, ...mine, onHit: h => hits('swipe', h)});
    } else {
      Snd.play('shove', {x, y, vol: 0.8, rate: 0.8});
      hb.spawn({tag: 'ram', owner: {agent: uid, i, team: horde.team[i] === MAD ? -1 : horde.team[i]}, shape: 'capsule', r: 6, len: 9, fwd: 3, dir: a, life: ATKS[2].live, max: 1, ...mine, onHit: h => hits('ram', h)});
    }
  };
  /** zombies of different teams tear into each other */
  const isMad = uid => { const j = hb._index(uid); return j >= 0 && horde.madT[j] > 0; };
  function zombieHitsZombie(kind, h, by) {
    const i = h.i, ram = kind === 'ram', x = horde.x[i], y = horde.y[i], k0 = pl.life.kills; if (i < 0 || !horde.alive[i]) return false;
    { const j = by === undefined ? -1 : hb._index(by), dose = j >= 0 && horde.madT[j] > 0 ? horde.mad0[j] * 0.3 : 0; if (dose >= 1.6 && !(horde.madT[i] > 0) && horde.madCd[i] <= 0) horde.infect(i, dose, 0.35); 
      if (j >= 0 && horde.madT[i] > 0 && !(horde.madT[j] > 0) && horde.madCd[j] <= 0 && horde.mad0[i] * 0.3 >= 1.6 && Math.random() < 0.12) horde.infect(j, horde.mad0[i] * 0.3, 0.35); }          // (or it catches it off the one it's clawing at)
    Snd.play('bullethitbody', {x, y, vol: 0.8, merge: 0.03}); if (ram) Snd.play('maskbonk', {x, y, vol: 0.8, merge: 0.05}); woundZombie(i, x - h.dx * 20, y - h.dy * 20, ram ? 0.4 : 0.8, ram ? 'head' : 'torso'); gore.spray(x, y, 15, Math.atan2(h.dy, h.dx), 0.5, 0.6);
    if (!hurtZombie(i, ram ? 24 : 16 + Math.random() * 10, h.dx, h.dy, 60)) horde.hit(i, h.dx * (ram ? 90 : 35), h.dy * (ram ? 90 : 35)); pl.life.kills = k0; return true;
  }
  /** knocked off your feet: a short ragdoll, then you scramble up. Not again for a few seconds */
  function knockDown(dx, dy, power) {
    if (pl.down || pl.downCd > 0 || pl.vit.hp <= 0) return false; if (perkOf(pl) === 'wall' || cf(pl, 'stand')) { pl.stagger = Math.max(pl.stagger, 0.25); return false; } if (perkOf(pl) === 'steady' && rnd() < 0.6) { pl.stagger = Math.max(pl.stagger, 0.4); return false; }
    if (!ragdollPlayer(pl.x - dx * 10, pl.y - dy * 10, power)) return false;
    pl.down.quick = true; pl.downCd = 7;
    return true;
  }
  const HIT_PARTS = {swipe: [['torso', 0.36], ['armL', 0.2], ['armR', 0.2], ['head', 0.12], ['legL', 0.06], ['legR', 0.06]], ram: [['head', 0.36], ['torso', 0.36], ['armL', 0.07], ['armR', 0.07], ['legL', 0.07], ['legR', 0.07]]};
  /** the same dice on every computer */
  const diceOf = s => () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  /** one zombie tearing a piece out of you while you're on the ground. Armour helps, but not much: they get under it */
  function eatPlayer(i, seed = 1) {
    if (!pl.down) return; const roll = diceOf(seed);
    const x = horde.x[i], y = horde.y[i], dx = pl.x - x, dy = pl.y - y, d = Math.hypot(dx, dy) || 1, dead = !!pl.down.dead, a = Math.atan2(-dy, -dx);
    const part = ['torso', 'torso', 'armL', 'armR', 'legL', 'legR', 'head'][(roll() * 7) | 0], B = pl.body[part], k = (1 - soakOn(part) * 0.5) * (perkOf(pl) === 'hide' ? 0.7 : 1) * cv(pl).clawHurt;
    const juice = dead ? Math.max(0.15, 1 - pl.down.feast / 9) : 1;           // a body runs dry
    Snd.play('gore', {x: pl.x, y: pl.y, vol: dead ? 0.6 : 1, rate: 0.95 + Math.random() * 0.2, merge: 0.12}); Snd.play('bullethitbody', {x: pl.x, y: pl.y, vol: 0.7, rate: 0.8, merge: 0.08});
    gore.spray(pl.x, pl.y, 5, a + (Math.random() - 0.5) * 1.6, dead ? 0.7 * juice : 1.2, 0.8); gore.mist(pl.x, pl.y, 6, dead ? 0.3 * juice : 0.6);
    if (Math.random() < 0.5 * juice) gore.chunks(pl.x, pl.y, 6, 0.6, 2);
    if (Math.random() < 0.4 * juice) gore.pool(pl.x + (Math.random() - 0.5) * 8, pl.y + (Math.random() - 0.5) * 5, 0.5, 0.1);
    { const z = zombieStain(i); if (z >= 0) bloodOn(z, SIL.zomb, x, y, pl.x, pl.y, 0.8); }
    prag.impulse(pl.x + dx / d * 4, pl.y + dy / d * 4, 26, 55);                // the body jerks
    if (dead) {
      // nobody left to stop them: arms and legs come off
      const left = ['armL', 'armR', 'legL', 'legR'].filter(p => !(prag.miss[0] & (1 << PBIT[p])));
      if (prag.count && left.length && roll() < 0.07) {
        const p = left[(roll() * left.length) | 0], th = Math.random() * Math.PI * 2; prag.miss[0] |= 1 << PBIT[p];
        gore.gib({x: pl.x, y: pl.y, z: 6, vx: Math.cos(th) * 60, vy: Math.sin(th) * 45, vz: 90, src: 1, variant: 0, part: PBIT[p], va: (Math.random() - 0.5) * 30}); gore.spray(pl.x, pl.y, 6, th, 1.4);
      }
      return;
    }
    if (NET.role && !NET.owned(pl)) return;          // (seen and heard by everybody, felt by one)
    pl.cause = 'eaten'; pl.vit.hp = Math.max(0, pl.vit.hp - 5.2 * k); B.hp = Math.max(0, B.hp - 16 * k); cutPart(part, 0.3 * k, 0.05); B.dirt = Math.min(1, B.dirt + 0.12);
    if (plStain >= 0) { const v = (Math.random() * 4) | 0, [px, py] = partPixel(REF.surv, part, v); stains.woundEntity(plStain, v, px, py, 0.8, SIL.surv && SIL.surv[v]); }
    shake(0.2); senses.hurt(0.8, a); pokeHud();
  }
  /** 0..0.8: how much the armour over that part takes. Arms are only half covered by a vest */
  const pieceAt = part => pl.inv.wear[part === 'head' ? 'head' : part.startsWith('leg') ? 'legs' : 'torso'], soakOn = part => Math.min(0.8, (armourOn(part) + (pl.half ? 6 : 0)) * 0.055) * (part.startsWith('arm') ? 0.5 : 1);
  /** makeshift armour gives a bit with every blow: k is what the blow was worth */
  function dentArmour(part, k) { if (cf(pl, 'armour')) k *= 0.5; const p = pieceAt(part); if (!CF.isWorn(p) || pl.brain || NET.guess) return; if (CF.wear(p, k)) { pl.inv.ver++; Snd.play('clankbig', {vol: 0.6, rate: 0.9}); remark('broken'); } }
  const armourOn = part => { const p = pieceAt(part); return (p ? (window.Inv.def(p).armour || 0) * CF.soak(p) : 0) + (part === 'head' && pl.inv.wear.face ? window.Inv.def(pl.inv.wear.face).armour || 0 : 0); };
  /** a zombie's blow lands on you. Returns false if it doesn't count (you were hit a blink ago) */
  function zombieHitsPlayer(kind, h) {
    if (h.ent !== pl || pl.off() || pl.hitGrace > 0) return false; if (NET.role && !NET.owned(pl)) return false;          // (his own computer sees it land, or miss)
    if (pl === ME && CH.slips()) { pl.hitGrace = 0.5; return false; }
    let r = Math.random(), part = 'torso'; for (const [p, w] of HIT_PARTS[kind]) if ((r -= w) <= 0) { part = p; break; }
    const ram = kind === 'ram', G0 = melee.guard(h, ram), cut = G0 ? G0.k : 1, soak = soakOn(part), k = (1 - soak) * cut * (perkOf(pl) === 'hide' ? 0.7 : 1) * cv(pl).clawHurt, stopped = !ram && Math.random() < soak, B = pl.body[part];
    const dir = Math.atan2(h.dy, h.dx), z = part === 'head' ? 27 : part.startsWith('leg') ? 7 : 16;
    pl.hitGrace = 0.26; pokeHud(); if (!G0) dentArmour(part, ram ? 14 : 9); NET.did('ow', [ram ? 1 : 0, Math.round(dir * 100), z, G0 ? 1 : stopped ? 2 : 0]);
    if (G0) {                                                                    // parried or blocked: a share of it gets through, and nothing else hits you for a moment
      pl.hitGrace = G0.grace; if (stopped && G0.kind !== 'break') return true;
      pl.cause = kind; pl.vit.hp = Math.max(0, pl.vit.hp - (ram ? 12 : 8) * k); B.hp = Math.max(0, B.hp - (ram ? 20 : 14) * k);
      pl.vx += h.dx * (ram ? 80 : 35); pl.vy += h.dy * (ram ? 80 : 35); senses.hurt(G0.kind === 'break' ? 0.6 : G0.kind === 'block' ? 0.08 : 0.2, dir + Math.PI);
      return true;
    }
    const sure = melee.sure(); melee.struck(h);
    if (stopped) {                                                              // the claws scrape off the armour
      const m = stuffOf(pl.inv.wear[part === 'head' ? 'head' : part.startsWith('leg') ? 'legs' : 'torso']);
      if (m === 'soft') Snd.play('dropsoft', {vol: 1}); else Snd.play('bullethitmetal', {vol: m === 'metal' ? 0.8 : 0.4, rate: m === 'metal' ? 0.8 : 0.6});
      fx.emit(m === 'soft' ? 'fibres' : 'chips', pl.x - h.dx * 4, pl.y, {z, count: [3, 5]});
      pl.vx += h.dx * 45; pl.vy += h.dy * 45; gun.flinch = 0.12; shake(0.08);
      return true;
    }
    pl.cause = kind;
    pl.vit.hp = Math.max(0, pl.vit.hp - (ram ? 12 : 8) * k); B.hp = Math.max(0, B.hp - (ram ? 20 : 14) * k);
    { const kb = (ram ? 185 : 60) * cv(pl).knock; pl.vx = pl.vx * 0.35 + h.dx * kb; pl.vy = pl.vy * 0.35 + h.dy * kb; } pl.stagger = (perkOf(pl) === 'solid' ? 0.28 : 0.55) * Math.min(1, cv(pl).knock); if (pl.use && !cf(pl, 'sure')) cancelUse(); if (!ram && cf(pl, 'firethorn') && h.i >= 0) flaming.set(horde.uid[h.i], {t: 3, burn: 7}); if (!ram && (perkOf(pl) === 'thorns' || cf(pl, 'thorns')) && h.i >= 0) { hurtZombie(h.i, 16, -h.dx, -h.dy, 40); Snd.play('bullethitmetal', {vol: 0.4, rate: 1.3}); }
    gun.flinch = 0.25; shake(ram ? 0.34 : 0.2); senses.hurt((ram ? 0.75 : 0.5) * (0.6 + 0.4 * k), dir + Math.PI);
    gun.camKick[0] += h.dx * (ram ? 9 : 4); gun.camKick[1] += h.dy * (ram ? 7 : 3);
    Snd.play('bullethitbody', {vol: 1}); Snd.play('gore', {vol: ram ? 0.8 : 0.55, dur: 0.9});
    if (ram) {
      Snd.play('maskbonk', {vol: 1}); fx.emit('splinter', pl.x, pl.y - 18); fx.emit('bump', pl.x - h.dx * 5, pl.y - 16, {count: [5, 8]});
      if (h.i >= 0) { const i = h.i; horde.vx[i] = -h.dx * 40; horde.vy[i] = -h.dy * 30; horde.atkT[i] = ATKS[2].wind + ATKS[2].live; }     // it bounces off you
      if (part === 'head') { headKnock(0.5 * k); knockCold(0.65 * k); }
      else if (part !== 'torso') { if (Math.random() < 0.75 * k) { const v = Math.random(); if (v < 0.16) breakBone(part, 0.6); else if (v < 0.36) popJoint(part); else sprainPlayer(part, 0.45 + Math.random() * 0.4); } }
      else if (Math.random() < 0.3 * k) sprainPlayer(Math.random() < 0.5 ? 'legL' : 'legR', 0.35 + Math.random() * 0.3);          // knocked off balance
    } else {
      if (Math.random() < 0.7 * k) {                                             // the claws went in
        const v = pl.face, [px, py] = partPixel(REF.surv, part, v);
        if (plStain >= 0) stains.woundEntity(plStain, v, px, py, 0.6, SIL.surv && SIL.surv[v]);
        cutPart(part, 0.35 + Math.random() * 0.4, 0.05); B.dirt = Math.min(1, B.dirt + 0.18); B.woundRel = B.woundRel ?? 0.5;
        gore.spray(pl.x, pl.y, z, dir, 0.5, 0.7);
      } else fx.emit('fibres', pl.x, pl.y, {z, count: [3, 5]});
      if (part === 'head') headKnock(0.1 * k);
      else if (part !== 'torso' && Math.random() < 0.07 * k) sprainPlayer(part, 0.35);
    }
    // the ram often takes you off your feet, and so does a leg that gives out
    if (ram ? Math.random() < 0.35 + 0.45 * k : part.startsWith('leg') && B.hp < 30) if (!sure) knockDown(h.dx, h.dy, ram ? 1 : 0.5);
    return true;
  }
  // ---- injuries, on whoever this is running for. Armour keeps its own kinds off (items.js, GUARD)
  const LIMBS = ['armL', 'armR', 'legL', 'legR'], pieceOn = (w, part) => w.inv.wear[part === 'head' ? 'head' : part.startsWith('leg') ? 'legs' : 'torso'];
  /** 0..1: the share of that kind of injury the armour over that part keeps off (below 0: makes it worse) */
  const guardOn = (part, what, w = pl) => { const p = pieceOn(w, part), g = p && window.Inv.def(p).guard; const F = part === 'head' && what !== 'spore' && faceOf(w), f = F && F.keeps && F.keeps[what] || 0, a = g && g[what] ? g[what] * (part.startsWith('arm') && g[what] > 0 ? 0.75 : 1) : 0; return a || f ? Math.min(0.95, Math.max(a, f)) : 0; };
  const faceOf = w => { const p = w.inv.wear.face; return p ? window.Inv.def(p) : null; }, faceOn = w => { const p = w.inv.wear.face, d = p && window.Inv.def(p); return !!d && (!d.toggle || (d.cell ? p.lit === true && !!p.cell && p.cell.charge > 0 : p.lit !== false)); };      // (what's on the face, and is it down over the eyes and working)
  const perkOf = w => { const p = w.inv.wear.torso; return p ? window.Inv.def(p).perk || '' : ''; };
  /** a cut that bleeds; deep enough on an arm or a leg, and unlucky, it gets the artery */
  function cutPart(part, amount, artery = 0) {
    const B = pl.body[part]; HP.cut(B, amount * (1 - guardOn(part, 'bleed')));
    if (artery && LIMBS.includes(part) && !B.art && rnd() < artery * (1 - guardOn(part, 'artery'))) { B.art = 0.6 + rnd() * 0.4; bodySnd('gore', 0.9, 1.15); gore.spray(pl.x, pl.y, part.startsWith('leg') ? 7 : 15, Math.random() * 6.283, 1.5, 0.9); pokeHud(); return true; } return false;
  }
  /** a sound his body makes: whoever is near hears it too */
  function bodySnd(key, vol, rate = 1) { Snd.play(key, {vol, rate}); if (NET.role) NET.did('bs', [key, vol, rate]); }
  function breakBone(part, k) {
    if (!LIMBS.includes(part) || pl.body[part].frac > 0.7 || rnd() < guardOn(part, 'frac')) return false; const B = pl.body[part];
    B.frac = Math.min(1, Math.max(B.frac, 0.5) + 0.4 * k); B.splinted = false; bodySnd('bonebreak', 1); senses.hurt(0.5, Math.random() * 6.283); shake(0.2); pokeHud(); return true;
  }
  function popJoint(part) {
    if (!LIMBS.includes(part) || pl.body[part].disl || rnd() < guardOn(part, 'joint')) return false; const B = pl.body[part];
    B.disl = 1; B.strapped = false; bodySnd('bonebreak', 0.75, 1.35); pokeHud(); return true;
  }
  function splinters(part, n = 1) { if (rnd() < guardOn(part, 'shrap')) return false; const B = pl.body[part]; B.shrap = Math.min(3, B.shrap + n); B.bandaged = false; B.open = Math.max(B.open, 0.35); pokeHud(); return true; }
  function scorch(part, k) { k *= 1 - guardOn(part, 'burn'); if (k < 0.02) return; HP.burnt(pl.body[part], k); if (plStain >= 0 && rnd() < 0.6) { const [px, py] = partPixel(REF.surv, part, pl.face); stains.splatEntity(plStain, pl.face, px, py, 'scorch', 0.4 + k, SIL.surv && SIL.surv[pl.face]); } }
  function sporeIn(part, k) { if (perkOf(pl) === 'sealed' || pl.half) return; const F = faceOf(pl); k *= (1 - guardOn(part, 'spore')) * (1 - (F && F.keeps && F.keeps.spore || 0));         // (it gets in through your mouth, wherever it shows)
    if (k > 0) HP.spores(pl, part, k); }
  /** blood and mud on the skin: harmless, until there's a wound */
  function muddy(k, parts = HP.PARTS) { for (const p of parts) { const B = pl.body[p]; B.dirt = Math.min(1, B.dirt + k * (0.5 + Math.random())); } }
  /** what it looks and sounds like, and what it does to you beyond the numbers */
  function updateSick(dt) {
    const B = pl.body, dead = pl.down && pl.down.dead; let art = 0; for (const p of LIMBS) art = Math.max(art, B[p].art);
    if (art > 0 && (pl.artT = (pl.artT || 0) - dt) <= 0) { pl.artT = 60 / heartRate(pl) * 2; const p = LIMBS.find(q => B[q].art === art); gore.spray(pl.x, pl.y, p.startsWith('leg') ? 6 : 14, Math.random() * 6.283, 0.55 + 0.4 * art, 0.7); }       // in time with the heart
    if (pl.spored > 0.08 && (pl.spT = (pl.spT || 0) - dt) <= 0) { pl.spT = 5; if (plStain >= 0) stains.smearEntity(plStain, 'spore', SIL.surv, {count: 1 + (pl.spored * 5 | 0)}); fx.emit('sporepuff', pl.x, pl.y, {z: 14, count: [1, 2 + pl.spored * 4 | 0]}); }
    if (pl.regrow > 0 && LIMBS.some(p => B[p].frac > 0) && (pl.rgT = (pl.rgT || 0) - dt) <= 0) { pl.rgT = 0.9 + Math.random() * 1.1; bodySnd('bonebreak', 0.35, 1.7 + Math.round(Math.random() * 4) / 10); }
    if (B.head.inf > 0.6 && !dead) { pl.spared = 0; if (!pl.down && (pl.faintT = (pl.faintT || 0) - dt) <= 0) { pl.faintT = 5; goCold(9 + 12 * B.head.inf); } }                     // the fever has your head: out cold, and it doesn't stop there
  }
  function sprainPlayer(part, sev) {
    if (rnd() < guardOn(part, 'joint') || !HP.sprain(pl, part, sev)) return false;
    bodySnd('sprain', 1); pokeHud();
    return true;
  }
  /** a blow to the head: your ears ring, your sight goes, and for a while you can't trust either */
  function headKnock(k) {
    k *= 1 - guardOn('head', 'conc'); if (!(k > 0.02)) return; HP.concuss(pl, k); pokeHud();
    if (k > 0.12 && pl === ME) { Snd.play('earring', {vol: Math.min(1, 0.4 + k)}); senses.blink(0.5 + k * 0.6); }
  }

  // ---- streaks in the air (the swing you see), on the pixel grid
  function updateSlashes(dt) { lampShiver(); cracks.update(dt); for (let k = slashes.length - 1; k >= 0; k--) if ((slashes[k].t += dt) > slashes[k].life) slashes.splice(k, 1); }
  /** where the server has you just now (Settings, Video): a faint shape of you, only while that isn't where you are. It trails after you by as much as your line is slow */
  let spotA = 0, spotCv = null;
  function drawSpot(g, camX, camY) {
    const s = NET.spot(), d = s ? Math.hypot(s[0] - ME.x, s[1] - ME.y) : 0; spotA += (Math.max(0, Math.min(1, (d - 4) / 14)) - spotA) * 0.14; if (!s || spotA < 0.04) return;
    const x = Math.round(s[0] - camX), y = Math.round(s[1] - camY); g.save(); g.globalAlpha = 0.34 * spotA; g.fillStyle = '#cfe6ff'; for (const [dx, dy, w] of [[-3, -2, 7], [-3, 3, 7], [-5, -1, 2], [4, -1, 2], [-5, 2, 2], [4, 2, 2], [-6, 0, 1], [6, 0, 1], [-6, 1, 1], [6, 1, 1]]) g.fillRect(x + dx, y + dy, w, 1);          // (a ring where the feet are)
    if (!ME.down) as(ME, () => {
      if (!plSheet) return; if (!spotCv) { spotCv = document.createElement('canvas'); spotCv.width = S.w; spotCv.height = S.h; } const c = spotCv.getContext('2d'), q = S.seq[pl.anim]; c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, S.w, S.h); c.drawImage(plSheet, (q[0] + pl.frame) * S.w, pl.face * S.h, S.w, S.h, 0, 0, S.w, S.h); c.globalCompositeOperation = 'source-in'; c.fillStyle = '#cfe6ff'; c.fillRect(0, 0, S.w, S.h);
      g.globalAlpha = 0.15 * spotA; g.drawImage(spotCv, x - S.w / 2, y - S.foot);
    }); g.restore();
  }
  /** round you, only while they matter: weapon stamina under your feet; a block as a thick arc as wide as the stamina left
   *  (red and blinking = about to break); the parry as an arc in front of you (bright and
   *  shrinking = it's up, broken grey = missed it, filling = coming back, a flash = ready); a heavy winding up, further out */
  let stamA = 0;
  function drawMeleeHints(g, camX, camY) {
    const m = melee.m, W0 = meleeOf(pl.inv.hand), k = m.st / melee.ST.max, open = ui && ui.open;
    const want = !pl.down && !open && (k < 0.995 || m.denyT > 0) ? 1 : 0; stamA += (want - stamA) * (want ? 0.35 : 0.07);
    const x = Math.round(plDraw.x - camX), y = Math.round(plDraw.y - camY);
    if (stamA > 0.04 && !pl.down) {
      const w = 26, x0 = x - w / 2, y0 = y + 8, deny = m.denyT > 0 && Math.floor(m.denyT * 20) % 2 === 0;
      g.globalAlpha = stamA; g.fillStyle = deny ? '#ffffff' : '#15180f'; g.fillRect(x0 - 1, y0 - 1, w + 2, 4);
      g.fillStyle = '#3a3d38'; g.fillRect(x0, y0, w, 2); g.fillStyle = k < 0.2 ? '#b9b9b0' : '#ffffff'; g.fillRect(x0, y0, Math.round(w * k), 2);
      if (W0) { g.fillStyle = '#15180f'; g.fillRect(x0 + Math.round(w * W0.heavy.cost / melee.ST.max), y0, 1, 2); }      // the notch: enough for one more swing
      g.globalAlpha = 1;
    }
    if (!W0 || pl.down || open) return;
    const a0 = Math.atan2(pl.ay, pl.ax), cy = y - 13;
    const arc = (R, half, c, al, thick = 1, gap = 0) => { g.globalAlpha = al; g.fillStyle = c; const n = Math.ceil(half * R / 0.8); for (let q = -n; q <= n; q++) { if (gap && ((q + 400) % gap) < gap / 2) continue; const a = a0 + q / n * half; for (let r = 0; r < thick; r++) g.fillRect(Math.round(x + Math.cos(a) * (R + r)), Math.round(cy + Math.sin(a) * (R + r)), 1, 1); } g.globalAlpha = 1; };
    const [s, v] = melee.parryState(), H = 0.95;
    if (s === 'active') { arc(18, H, '#15180f', 0.35, 3); arc(18, Math.max(0.08, H * v), '#ffffff', 1, 3); }
    else if (s === 'block') { const q = Math.exp(-(m.act.hitT || 0) * 13), R = 18 - Math.round(q * 3), low = v < 0.3 && Math.floor(m.act.t * 7) % 2; arc(R, H, '#15180f', 0.5, 3); arc(R, Math.max(0.06, H * v), low ? '#e0525e' : q > 0.4 ? '#ffffff' : '#cfdbe4', 1, 3); }      // as wide as the stamina left: gone = broken
    else if (s === 'cd') { arc(18, H, '#15180f', 0.4, 2); if (v < 0.25) arc(18, H, '#8d8f88', 0.9, 2, 8); else arc(18, H * v, '#a9aba4', 0.75, 1); }
    else if (s === 'ready' && v > 0) arc(18, H, '#ffffff', v, 2);
    if (melee.m.riposte > 0 && !(melee.m.act && melee.m.act.kind === 'charge')) { const k = melee.m.riposte / 0.9; arc(18, H * k, '#f2b33d', 1, 2); }      // straight off a parry: swing now, it hits much harder
    const c = melee.charge();
    if (c >= 0) { arc(23, 0.8, '#15180f', 0.35, 2); if (c < 1) arc(23, Math.max(0.05, 0.8 * c), '#e9e2cf', 0.85, 2); else arc(23, 0.8, Math.floor(m.act.t * 9) % 2 ? '#ffffff' : '#f2b33d', 1, 2); }
  }
  /** what a hit leaves in the air for a blink, crisp pixels: (g, L, x, y, u) with u 0..1 through its life */
  const px1 = (g, x, y, s = 1) => g.fillRect(Math.round(x), Math.round(y), s, s);
  const MARKS = {
    gust: (g, L, x, y, u) => {                                                     // air shoved ahead of the shield: a flat front that spreads
      const n = L.rush ? 2 : 3; for (let q = 0; q < n; q++) { const R = L.rush ? 19 + q * 4 + (u * 40 % 3) : 13 + u * 15 - q * 4, H = L.rush ? 0.62 : 0.8; g.globalAlpha = Math.max(0, (1 - u * 0.9) * (0.95 - q * 0.33)); g.fillStyle = q ? '#cfdbe4' : '#ffffff'; for (let a = -H; a <= H; a += 0.75 / R) px1(g, x + Math.cos(L.a + a) * R, y + Math.sin(L.a + a) * R, q ? 1 : 2); }
      if (L.rush) for (let k = 0; k < 7; k++) { const off = (k - 3) * 4, r0 = -8 - ((k * 37 + u * 260) % 16); g.globalAlpha = 0.6 * (1 - u); g.fillStyle = '#ffffff'; for (let r = 0; r < 8; r++) px1(g, x + Math.cos(L.a) * (r0 - r) - Math.sin(L.a) * off, y + Math.sin(L.a) * (r0 - r) + Math.cos(L.a) * off); }
    },
    cut: (g, L, x, y, u) => { const c = Math.cos(L.a), s = Math.sin(L.a), n = L.len, hd = -1 + 2 * Math.min(1, u * 3.2), tl = -1 + 2 * Math.max(0, u * 1.6 - 0.6); for (let q = tl; q < hd; q += 0.8 / n) { const w = Math.max(1, Math.round(L.w * 1.6 * (1 - q * q))); g.globalAlpha = 0.45; g.fillStyle = '#c02634'; px1(g, x + c * q * n + s, y + s * q * n - c + 1, w); g.globalAlpha = 1; g.fillStyle = '#ffffff'; px1(g, x + c * q * n, y + s * q * n, w); } },
    star: (g, L, x, y, u) => { g.globalAlpha = 1 - u * u; for (let k = 0; k < L.n; k++) { const a = L.seed + k / L.n * 6.283, R = L.r * (k % 2 ? 0.7 : 1), r0 = R * Math.max(0.15, u * 1.1 - 0.1), r1 = R * Math.min(1, 0.45 + u * 2); g.fillStyle = k % 2 ? L.col : '#ffffff'; for (let r = r0; r < r1; r += 0.8) px1(g, x + Math.cos(a) * r, y + Math.sin(a) * r, r < R * 0.6 ? 2 : 1); } if (u < 0.35) { g.fillStyle = '#ffffff'; px1(g, x - 2, y - 2, 5); } },
    ring: (g, L, x, y, u) => { const R = L.r * (0.35 + 0.65 * (1 - (1 - u) * (1 - u))), n = Math.ceil(R * 7); g.globalAlpha = (1 - u) * 0.95; g.fillStyle = L.col; for (let k = 0; k < n; k++) { const a = k / n * 6.283; if (u > 0.5 && (k * 7 + 3) % 5 < 2) continue; px1(g, x + Math.cos(a) * R, y + Math.sin(a) * R * (L.flat ? 0.6 : 0.9), u < 0.4 ? 2 : 1); } },
    slap: (g, L, x, y, u) => { const r = Math.round(L.r * (1 + u * 0.5)); g.globalAlpha = 1 - u; g.fillStyle = '#c9f0b8'; for (let i = -r; i <= r; i += 2) for (let j = -r; j <= r; j += 2) px1(g, x + i, y + j); g.fillStyle = '#ffffff'; for (const [a, b] of [[-r - 3, -r - 2], [r + 3, -r - 2], [-r - 3, r + 2], [r + 3, r + 2]]) px1(g, x + a * (1 + u * 0.6), y + b * (1 + u * 0.6), 2); },
    crack: (g, L, x, y, u) => { g.globalAlpha = Math.min(1, (1 - u) * 2) * 0.85; g.fillStyle = '#1d1712'; for (let k = 0; k < 9; k++) { let a = L.seed + k / 9 * 6.283, r = 3; const R = (14 + (k * 37 % 11) * 1.6) * Math.min(1, u * 9); let cx = x, cy = y; for (; r < R; r += 1) { a += Math.sin(k * 5 + r * 1.7) * 0.16; cx += Math.cos(a); cy += Math.sin(a) * 0.6; px1(g, cx, cy, r < R * 0.4 ? 2 : 1); } } },
    snap: (g, L, x, y, u) => {                                                     // pieces of the wind-up arc, thrown apart and dropping
      const H = 0.35 + 0.6 * L.k; g.globalAlpha = u < 0.55 ? 1 : 1 - (u - 0.55) / 0.45;
      for (let q = 0; q < 6; q++) {
        const s = q - 2.5, a = L.a + s / 3 * H, R = 22 + u * (9 + (q * 7 % 5) * 3), tw = Math.sin(L.seed + q * 2.1) * u * 2.2, cx = x + Math.cos(a) * R, cy = y + Math.sin(a) * R + u * u * 12;
        for (let r = -3; r <= 3; r++) { const b = a + Math.PI / 2 + tw; g.fillStyle = '#15180f'; px1(g, cx + Math.cos(b) * r - 1, cy + Math.sin(b) * r, 3); }
        for (let r = -3; r <= 3; r++) { const b = a + Math.PI / 2 + tw; g.fillStyle = u < 0.12 ? '#ffffff' : '#e0525e'; px1(g, cx + Math.cos(b) * r, cy + Math.sin(b) * r, 2); }
      }
    },
    clash: (g, L, x, y, u) => {                                                    // a parry: a four-pointed flare, a ring, and rays thrown off along the block
      const f = 1 - u, big = 15 * (u < 0.25 ? 0.5 + u * 2 : 1 - (u - 0.25) * 1.3); g.fillStyle = L.hard ? '#ffe9a8' : '#e6f0ff';
      for (const [a, k] of [[0, 1], [Math.PI / 2, 1], [Math.PI / 4, 0.5], [-Math.PI / 4, 0.5]]) for (let r = -big * k; r <= big * k; r += 0.8) { g.globalAlpha = f; px1(g, x + Math.cos(a) * r, y + Math.sin(a) * r, Math.abs(r) < big * k * 0.45 ? 3 : Math.abs(r) < big * k * 0.75 ? 2 : 1); }
      g.fillStyle = '#ffffff'; if (u < 0.45) { g.globalAlpha = 1; px1(g, x - 3, y - 3, 7); }
      MARKS.ring(g, {r: 26, col: '#ffffff'}, x, y, u);
      g.globalAlpha = f; g.fillStyle = L.hard ? '#f2b33d' : '#ffffff'; for (let k = 0; k < 9; k++) { const a = L.a + Math.PI / 2 * (k % 2 ? 1 : -1) + Math.sin(k * 7.3) * 0.7, R = 10 + u * (26 + k * 3); for (let r = 0; r < 5 * f; r++) px1(g, x + Math.cos(a) * (R - r), y + Math.sin(a) * (R - r) * 0.85); } },
  };
  /** the streak a weapon leaves: a band between where it was a moment ago and where it is, brightest at the tip */
  function drawBlade(g, L, x, y) {
    const dot = (px, py, al, c, s = 1) => { g.globalAlpha = al; g.fillStyle = c; g.fillRect(Math.round(px), Math.round(py), s, s); };
    if (L.kind === 'parry') { const u = L.t / L.life; for (let k = 0; k < 14; k++) { const a = L.a + (k / 13 - 0.5) * 2.4, R = 11 + u * 9; dot(x + Math.cos(a) * R, y + Math.sin(a) * R * 0.9, (1 - u) * 0.95, k % 3 ? '#ffffff' : '#ffe9a8', k % 4 === 0 ? 2 : 1); } return; }
    const M = L.M, p = Math.min(1, L.t / L.live), q = Math.max(0, Math.min(1, (L.t - 0.075) / L.live)), fade = L.t > L.live ? Math.max(0, 1 - (L.t - L.live) / 0.09) : 1;
    const edge = L.type === 'blunt' ? '#e9e2cf' : L.swat ? '#c9f0b8' : '#ffffff', inner = L.type === 'blunt' ? '#b9ae93' : L.swat ? '#7fd06a' : '#cfdbe4';
    if (M.stab) {
      const c = Math.cos(L.a), s = Math.sin(L.a), hd = 8 + (L.r1 + 2) * Math.min(1, p * 1.6), tl = 8 + (L.r1 + 2) * Math.max(0, q * 1.3 - 0.1);
      for (let r = tl; r < hd; r += 1) { const k = (r - tl) / Math.max(1, hd - tl); dot(x + c * r - s * 2, y + s * r + c * 2, fade * k * 0.45, inner); dot(x + c * r + s * 2, y + s * r - c * 2, fade * k * 0.45, inner); if (L.heavy) dot(x + c * r + s * 4, y + s * r - c * 4, fade * k * 0.3, inner); }
      return;
    }
    const [f, t] = L.chop || [M.from * L.s, M.to * L.s], e = k => M.chop ? k * k : 1 - (1 - k) * (1 - k), h0 = f + (t - f) * e(p), h1 = f + (t - f) * e(q), n = Math.max(1, Math.ceil(Math.abs(h0 - h1) * L.r1 / 0.9));
    for (let j = 0; j <= n; j++) {
      const u = j / n, a = L.a + h1 + (h0 - h1) * u, c = Math.cos(a), s = Math.sin(a);
      for (let r = L.r0; r <= L.r1; r += 1) { const k = (r - L.r0) / (L.r1 - L.r0), al = fade * u * (L.type === 'blunt' ? 0.12 + 0.4 * k : 0.08 + 0.62 * k * k) * (L.heavy ? 1.15 : 0.9) * (u > 0.9 ? 0.45 : 1); if (al > 0.05) dot(x + c * r, y + s * r, Math.min(0.9, al), k > 0.82 ? edge : inner); }
    }
  }
  function drawSlashes(g, camX, camY) {
    for (const L of slashes) {
      const u = L.t / L.life, O = L.own ? L.who || pl : L, x = O.x - camX, y = O.y - camY - 13, dot = (a, r, c, al) => { g.globalAlpha = al; g.fillStyle = c; g.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r * 0.86), 1, 1); };
      if (L.t < 0) continue;
      if (MARKS[L.kind]) { MARKS[L.kind](g, L, x, y, u); g.globalAlpha = 1; continue; }
      if (L.kind === 'knife') { const q = Math.sin(Math.min(1, u * 1.25) * Math.PI), R = 7 + 15 * q, kx = Math.round(x + Math.cos(L.a) * R), ky = Math.round(y + Math.sin(L.a) * R * 0.86); g.globalAlpha = Math.min(1, 4 * (1 - u)); for (let k = -4; k < 9; k++) { g.fillStyle = k < 0 ? '#3a2a1c' : k === 8 ? '#ffffff' : k % 3 ? '#c9d2d8' : '#8f9aa2'; const px = Math.round(kx + Math.cos(L.a) * k), py = Math.round(ky + Math.sin(L.a) * k * 0.86); g.fillRect(px, py, 2, 2); } g.globalAlpha = (1 - u) * 0.7; g.fillStyle = '#ffffff'; for (let k = 0; k < 9; k++) g.fillRect(Math.round(kx - Math.cos(L.a) * (5 + k * 2)), Math.round(ky - Math.sin(L.a) * (5 + k * 2) * 0.86 + (k % 2)), 1, 1); continue; }
      if (L.kind === 'blade' || L.kind === 'parry') { drawBlade(g, L, x, y); continue; }
      if (L.kind === 'claw') {
        for (let c = 0; c < 3; c++) { const R = 13 + c * 3.4, head = -0.95 + 2.1 * Math.min(1, u * 1.9), tail = -0.95 + 2.1 * Math.max(0, u * 1.5 - 0.45); for (let a = tail; a < head; a += 0.8 / R) { const k = (a - tail) / Math.max(0.01, head - tail); dot(L.a + a * L.flip, R, k > 0.7 ? '#fff6dc' : '#d9c8a0', (0.25 + 0.75 * k) * (1 - u * 0.5)); } }
      } else {
        for (let c = 0; c < 3; c++) { const R = 9 + c * 5 + u * 16, w = 0.75 - c * 0.12; for (let a = -w; a < w; a += 0.9 / R) if (((a * R + 40) | 0) % 5 < 4 - c) dot(L.a + a, R, c === 2 ? '#ffffff' : '#e6ecd8', (1 - u) * (0.35 + c * 0.25) * (1 - Math.abs(a) / w * 0.6)); }
      }
    }
    g.globalAlpha = 1;
  }
  // ---------------------------------------------------------------- what a bad head makes up
  // People and zombies who aren't there, and sounds nobody made. Nothing here touches the game: you can walk through
  // them, shoot them, and they're gone when you look straight at them or they reach you.
  const ghosts = [];
  let ghostT = 30, hearT = 15;
  function spawnGhost(kind, dist = 0) {
    for (let t = 0; t < 40; t++) {
      const a = Math.random() * Math.PI * 2, d = dist || (kind === 'man' ? 85 + Math.random() * 75 : 150 + Math.random() * 60);
      const x = pl.x + Math.cos(a) * d, y = pl.y + Math.sin(a) * d * 0.72;
      if (solidAt(x, y) || solidAt(x - 7, y) || solidAt(x + 7, y) || solidAt(x, y - 8) || hb.wallBetween(pl.x, pl.y, x, y)) continue;
      ghosts.push({kind, x, y, v: (Math.random() * S.zombies.length) | 0, t: 0, life: kind === 'man' ? 3.5 + Math.random() * 4 : 4, face: 0, phase: 0, look: 0, out: 0, shots: 0, run: Math.random() < 0.3}); return true;
    }
    return false;
  }
  const ghostShown = G => G.real ? !(G.out > 0 && Math.random() < 0.55) : (G.t > 0.1 || Math.random() < 0.5) && !(G.out > 0 && Math.random() < 0.55) && Math.random() > 0.025;
  function ghostCell(G) {
    if (G.kind === 'man' && G.real) return [S.seq.aim[0], G.face];
    if (G.kind === 'man') { const q = G.moving ? S.seq.run : S.seq.idle; return [q[0] + (Math.floor(G.moving ? G.phase * 6 : G.t * 2.2) % q[1]), G.face]; }
    return [S.zseq.run[0] + Math.floor(G.phase * 6) % 6, G.face];
  }
  // With enough fungus in you they stop looking like ghosts: tikis with their own footsteps and voices that really reach you and claw you,
  // people who aim and shoot, and none of it leaves a mark. You can't tell until they've gone.
  let trueT = 14;
  function vision() {
    const r = Math.random(), k = Math.max(0, body.spored - 0.4);
    if (r < 0.5) { const n = 1 + (Math.random() * (1.5 + 3 * k) | 0); for (let q = 0; q < n; q++) spawnGhost('tiki', 150 + Math.random() * 70); }
    else if (r < 0.85) spawnGhost('man', 110 + Math.random() * 80); else { hearThings(); return; }
    for (const G of ghosts) if (G.t === 0) { G.real = true; G.life = G.kind === 'tiki' ? 9 : 5 + Math.random() * 3; G.gun = G.kind === 'man'; G.shotT = 0.9 + Math.random() * 0.8; G.stepT = 0; }
  }
  function updateGhosts(dt) {
    const c = pl.down ? 0 : body.conc, sp = pl.down ? 0 : body.spored || 0;
    if (c > 0.35) {                                   // rare: a bad knock gives you a couple before it clears
      if ((ghostT -= dt) <= 0) { ghostT = (40 + Math.random() * 50) / (0.5 + c); if (!ghosts.length) spawnGhost(Math.random() < 0.62 ? 'man' : 'tiki'); }
      if ((hearT -= dt) <= 0) { hearT = (24 + Math.random() * 36) / (0.5 + c); hearThings(); }
    }
    if (sp > 0.42 && (trueT -= dt) <= 0) { trueT = (16 + Math.random() * 26) / (0.6 + sp); if (ghosts.length < 5) vision(); }
    for (let k = ghosts.length - 1; k >= 0; k--) {
      const G = ghosts[k], dx = pl.x - G.x, dy = pl.y - G.y, d = Math.hypot(dx, dy) || 1; G.t += dt;
      let vx = 0, vy = 0;
      if (G.kind === 'tiki') { const v = G.real ? 96 : 118; vx = dx / d * v; vy = dy / d * v; if (d < 24 && !G.out) { G.out = 0.001; if (G.real) { Snd.play('bullethitbody', {vol: 1}); Snd.play('gore', {vol: 0.55, dur: 0.9}); senses.hurt(0.8, Math.atan2(-dy, -dx)); pl.vx += dx / d * 60; pl.vy += dy / d * 60; } else { Snd.play('clawmiss', {vol: 1}); senses.blink(0.7); } gun.flinch = 0.2; shake(0.2); } }
      else if (G.gun) { if ((G.shotT -= dt) <= 0 && !G.out) { G.shotT = 0.13 + Math.random() * 0.1; if (++G.shots > 3) { G.shots = 0; G.shotT = 0.9 + Math.random(); } const Q = GN.DEFS.ak47; Snd.play(Q.snd.fire, {x: G.x, y: G.y}); flashLight(G.x, G.y - 8, 110, 1.4, [1, 0.86, 0.58], 0.05); fx.emit('gunblast', G.x + dx / d * 16, G.y + dy / d * 12, {z: 14, dir: Math.atan2(dy, dx)}); if (Math.random() < 0.5) Snd.play('bullethitwall', {x: pl.x + (Math.random() - 0.5) * 60, y: pl.y + (Math.random() - 0.5) * 50, vol: 0.7}); gun.sup = Math.min(1, gun.sup + 0.12); } }
      else if (G.run && G.t > 1.3) { vx = -dy / d * 122; vy = dx / d * 122; }           // it bolts across your sight
      G.moving = !!(vx || vy); G.phase += Math.hypot(vx, vy) * dt / 44;
      if (G.real && G.moving && (G.stepT -= dt) <= 0) { G.stepT = 0.3; const [key, rate] = groundSound(G.x, G.y); Snd.play(key, {x: G.x, y: G.y, rate: rate * 0.85, vol: 0.9, cls: 'zstep'}); if (!G.said && Math.random() < 0.3) { G.said = true; Snd.play('zombieidle', {x: G.x, y: G.y}); } }
      if (!solidAt(G.x + vx * dt, G.y)) G.x += vx * dt; if (!solidAt(G.x, G.y + vy * dt)) G.y += vy * dt;
      G.face = G.moving ? M.dirOf(vx, vy) : M.dirOf(dx, dy);
      // look right at someone standing there, or walk up to them, and there's nobody
      if (G.kind === 'man') { if (!G.real && -(dx * pl.ax + dy * pl.ay) / d > 0.975) G.look += dt; if (!G.out && (G.look > 0.45 || d < 46)) G.out = 0.001; }
      if (!G.out && (G.t > G.life || (G.real ? sp < 0.2 : c < 0.15))) G.out = 0.001;
      if (G.out) { G.out += dt; if (G.out > 0.3) { fx.emit('impactsmoke', G.x, G.y, {z: 14, count: [5, 8]}); ghosts.splice(k, 1); } }
    }
  }
  /** a sound that never happened, somewhere behind or beside you */
  function hearThings() {
    const a = Math.atan2(pl.ay, pl.ax) + Math.PI + (Math.random() - 0.5) * 2.6, at2 = d => ({x: pl.x + Math.cos(a) * d, y: pl.y + Math.sin(a) * d}), r = Math.random();
    if (r < 0.5) { const [key, rate] = groundSound(pl.x, pl.y); for (let k = 0; k < 4; k++) later(k * 0.3, () => Snd.play(key, Object.assign(at2(70 - k * 11), {rate: rate * 0.8, vol: 1, cls: 'step'}))); }
    else if (r < 0.8) { const G = Object.values(GN.DEFS)[(Math.random() * Object.keys(GN.DEFS).length) | 0]; const n = 1 + (Math.random() * 3 | 0); for (let k = 0; k < n; k++) later(k * (0.25 + Math.random() * 0.2), () => Snd.play(G.snd.fire, Object.assign(at2(560), {vol: 0.7}))); }
    else Snd.play(GN.DEFS.ak47.snd.reload, Object.assign(at2(80), {vol: 1}));
  }

  // ---------------------------------------------------------------- how it feels, dying, and coming back
  const heartRate = (w = pl) => 66 + (100 - w.vit.hp) * 0.75 + (w.rush > 0 ? 45 : 0) + Math.min(22, Math.hypot(w.vx, w.vy) * 0.17) - (w.down && w.down.ko ? 14 : 0);
  let numb = false;
  function updateSenses(dt) {
    const on = !!(fly || watching()) && gone(); { const n = !on && !!pl.down && !!(pl.down.dead || pl.down.ko); if (n !== numb) { numb = n; if (SND.numb) SND.numb(n); } }
    const dead = pl.down && pl.down.dead, c = on ? 0 : body.conc;
    senses.update(dt, {low: on ? 0 : dead ? 0.6 : Math.pow(body.low, 0.8), hungry: on ? 0 : body.hungry, dry: on ? 0 : body.dry, conc: dead ? 0 : c, fever: dead ? 0 : body.fever || 0, spored: dead ? 0 : body.spored || 0, dead: dead && !on ? 1 : 0, beat: heartRate()}, optic && optic.want ? null : wholePicture, canvas);
    if (!dead && body.low > 0.3 && senses.thumped) Snd.play('heartbeat', {vol: Math.min(1, body.low * 1.1)});
    if (c > 0.1 && !dead) { const t = performance.now() / 1000; gun.camKick[0] += Math.sin(t * 0.9) * c * dt * 26; gun.camKick[1] += Math.cos(t * 0.7) * c * dt * 18; }   // the ground tilts a little
  }
  function die(cause) {
    if (pl.down && pl.down.dead || !NET.owned(pl)) return; if (pl === ME) ME.run.deaths++;
    pl.vit.hp = 0; pl.cause = cause; if (ui.open && (pl === ME || !atlas.on)) ui.close();
    if (!pl.down) { const a = Math.atan2(pl.vy, pl.vx) + (Math.random() - 0.5); if (!ragdollPlayer(pl.x - Math.cos(a) * 6, pl.y - Math.sin(a) * 6 - 5, cause === 'ram' ? 1.1 : 0.5)) { cancelUse(); pl.down = {t: 0, still: 0, pow: 0}; } }
    pl.down.dead = true; pl.down.feast = 0; pl.down.deadT = 0; pl.shove = null; gun.trig = gun.ads = false; if (gun.act) cancelGunAct();
    gore.pool(pl.x, pl.y, cause === 'thirst' || cause === 'hunger' ? 0 : 1.1, 0.5); if (pl !== ME) return; Snd.play('youdied', {cls: 'over'}); ghosts.length = 0;
    menu.died();
  }
  /** a new body: healthy, clean, nothing hunting you for a moment. You keep what you were carrying */
  function reborn() {
    HP.fresh(pl, 80, 80); body = HP.effects(pl); pl.cause = ''; pl.life = {t: 0, kills: 0}; pl.safeT = 3; pl.koCd = 20; pl.ko = 0; pl.hitGrace = 0; pl.shoveCd = 0; pl.shove = null; melee.reset();
    pl.vx = pl.vy = 0; pl.state = 'idle'; pl.idleT = 0; bloodySteps = 0; pl.nade = null; Snd.hearAgain(); gun.sup = 0; pl.fearT = 0; gun.flinch = 0; gun.sway = 0; ghosts.length = 0;
    if (senses) senses.reset(); if (menu) menu.alive();
  }
  function respawn(spot) {
    if (!(pl.down && pl.down.dead)) return; if (fly) setFly(false); watch = null;
    // your old body stays where it fell
    leaveBody();
    pl.down = null; prag.clear();
    // the start, or the nearest quiet spot to it
    const sx = MAP.spawn[0] * TILE + 8, sy = MAP.spawn[1] * TILE + 8; let best = [sx, sy], bs = -1;
    for (let k = 0; k < 90; k++) {
      const r = k * 7, a = k * 2.399, x = sx + Math.cos(a) * r, y = sy + Math.sin(a) * r; if (blocked(x, y) || blocked(x, y - 6) || solidAt(x, y)) continue;
      let near = 1e9; for (let i = 0; i < horde.count; i++) if (horde.alive[i]) { const d = (horde.x[i] - x) ** 2 + (horde.y[i] - y) ** 2; if (d < near) near = d; }
      const s = Math.min(230, Math.sqrt(near)) - r * 0.12; if (s > bs) { bs = s; best = [x, y]; } if (near > 230 * 230) break;
    }
    if (MAP.starts && !spot) spot = farStart(); [pl.x, pl.y] = spot || best;
    reborn(); if (MAP.starts) randomLoadout();
    cleanSkin(pl); if (NET.role) NET.paint(pl, ['new']);
    cam.x = pl.x; cam.y = pl.y - 16; cam.trauma = 0; Snd.play('respawn'); pokeHud(); screenEl.focus();
  }
  /** the test buttons under the game */
  function bodyTest(k) {
    if (pl.down && pl.down.dead) { if (k === 'heal') respawn(); return; }
    const v = pl.vit;
    if (k === 'ankle') { const p = pl.body.legL.sprain > 0.4 ? 'legR' : 'legL'; if (!sprainPlayer(p, 0.7)) pl.body[p].sprain = 0.9; }
    else if (k === 'wrist') { const p = pl.body.armL.sprain > 0.4 ? 'armR' : 'armL'; if (!sprainPlayer(p, 0.7)) pl.body[p].sprain = 0.9; }
    else if (k === 'head') { Snd.play('maskbonk'); shake(0.3); headKnock(0.55); ghostT = Math.min(ghostT, 2.5); hearT = Math.min(hearT, 1.5); }
    else if (k === 'meds') { const I = window.Inv; for (const [q, n] of [['bandage', 5], ['tourniquet', 3], ['splint', 2], ['tweezers'], ['antiseptic'], ['antibiotics'], ['antifungal'], ['burnkit'], ['bonegrow', 2], ['bottle'], ['medkit']]) { const it = I.make(q, n || 1); if (pl.inv.add(it)) dropItem(it); } }
    else if (['artery', 'break', 'joint', 'shrap', 'burn', 'infect', 'severe'].includes(k)) {
      const limbs = LIMBS.slice().sort(() => Math.random() - 0.5), L = ['shrap', 'burn', 'infect', 'severe'].includes(k) ? ['torso', ...limbs].sort(() => Math.random() - 0.5) : limbs, has = {artery: b => b.art, break: b => b.frac, joint: b => b.disl, shrap: b => b.shrap, burn: b => b.burn, infect: b => b.inf, severe: b => b.inf > 0.5}[k], p = L.find(q => !has(pl.body[q])) || L[0], B = pl.body[p];
      if (k === 'artery') { HP.cut(B, 0.3); B.art = 0.8; gore.spray(pl.x, pl.y, 12, Math.random() * 6.283, 1.4, 0.9); Snd.play('gore', {vol: 0.9}); } else if (k === 'break') { B.frac = 0.8; B.splinted = false; Snd.play('bonebreak', {vol: 1}); } else if (k === 'joint') { B.disl = 1; Snd.play('bonebreak', {vol: 0.75, rate: 1.35}); }
      else if (k === 'shrap') { B.shrap = 2; HP.cut(B, 0.3); } else if (k === 'burn') HP.burnt(B, 0.6); else if (k === 'infect') B.inf = Math.max(B.inf, 0.12); else B.inf = Math.max(B.inf, 0.7);
    }
    else if (k === 'dirt') stainDemo('mud'); else if (k === 'spores') HP.spores(pl, LIMBS[(Math.random() * 4) | 0], 0.35);
    else if (k === 'low') { v.hp = Math.min(v.hp, 18); senses.hurt(0.7, Math.random() * 6.28); }
    else if (k === 'hungry') v.food = Math.min(v.food, 6);
    else if (k === 'thirsty') v.water = Math.min(v.water, 5);
    else if (k === 'heal') { const f = v.food, w = v.water; HP.fresh(pl, Math.max(80, f), Math.max(80, w)); pl.cause = ''; }
    else if (k === 'die') die('test');
    pokeHud();
  }

  /** C / the Summon zombie button: one zombie on a free spot you can walk to, 9-16 m away (pick it out of sight if
   *  there is one) */
  function summonZombie() {
    let best = null;
    for (let t = 0; t < 160; t++) {
      const a = Math.random() * Math.PI * 2, d = 145 + Math.random() * 110;
      const x = pl.x + Math.cos(a) * d, y = pl.y + Math.sin(a) * d * 0.75;
      if (!horde.canStand(x, y)) continue;
      const vx = x - pl.x, vy = y - pl.y, vd = Math.hypot(vx, vy), seen = !GN.castWall(pl.x, pl.y, vx / vd, vy / vd, vd, TILE, (tx, ty) => at(tx, ty));
      if (!best || (best.seen && !seen)) best = {x, y, seen};
      if (!seen) break;
    }
    if (!best) { Snd.play('uideny'); return false; }
    horde.spawnAt(best.x, best.y);
    return true;
  }
  /** a bullet hits you: armour on that part stops it if it's strong enough for the round (a clang, sparks, a shove),
   *  otherwise you're wounded there */
  /** enemy survivors do half to players (bullets, blades, bombs). Among themselves and to zombies all of it */
  /** how much of a hit counts, by who it comes from (pl: whoever is hit): half from an enemy, a quarter from another player on your side (friendly, in the console) */
  const FOE_DOES = 0.5, foeish = w => !!w && !!(w.brain || w.net && w.net.foe), foeHalf = by => !by || by === pl || foeish(pl) ? 1 : foeish(by) ? FOE_DOES : peace(by, pl) ? 0 : by.team === pl.team ? friendK : 1; let bombBy = null;
  function bulletHitsPlayer(b, x, y, dx, dy, dmg) {
    if (pl.down && pl.down.dead) return 'stop';
    if (!pl.down && melee.stops(dx, dy, pl.x - dx * 9, pl.y - dy * 7)) {                      // on the riot shield
      const qx = pl.x - dx * 9, qy = pl.y - dy * 7; Snd.play('bullethitmetal', {x: qx, y: qy, vol: 0.8, rate: 0.7 + Math.random() * 0.2}); Snd.play('blockhit', {x: qx, y: qy, vol: 0.5, rate: 1.3, merge: 0.03});
      fx.emit('impactpop', qx, qy, {z: 15}); fx.emit('chips', qx, qy, {z: 15, dir: Math.atan2(-dy, -dx), count: [2, 4]}); shake(0.12); gun.camKick[0] += dx * 3; gun.camKick[1] += dy * 2;
      return 'stop';
    }
    const r = rnd(), part = r < 0.14 ? 'head' : r < 0.62 ? 'torso' : r < 0.8 ? (rnd() < 0.5 ? 'armL' : 'armR') : (rnd() < 0.5 ? 'legL' : 'legR');
    const slot = part === 'head' ? 'head' : part.startsWith('leg') ? 'legs' : 'torso', piece = pl.inv.wear[slot];
    if (pl === ME && !pl.down && CH.slips()) return 'stop'; dmg *= cv(pl).gunHurt; dentArmour(part, dmg * 0.7); const ar = (piece ? (window.Inv.def(piece).armour || 0) * CF.soak(piece) : 0) * (part.startsWith('arm') ? 0.5 : 1), G = bullets.gun[b], low = !!pl.down;
    pl.foe = bullets.by[b] || pl.foe; if (pl.safeT > 0) return 'stop';
    const hx = pl.x - dx * 4, hy = pl.y - dy * 4, z = part === 'head' ? 27 : part === 'torso' ? 17 : part.startsWith('arm') ? 16 : 7;
    const stopped = ar > 0 && !low && rnd() < armourStops(ar, dmg); dmg *= foeHalf(bullets.by[b]);          // (what gets through armour stays what it is)
    if (stopped) {
      Snd.play('bullethitmetal', {x: hx, y: hy, vol: 1, rate: 0.85 + Math.random() * 0.25});
      fx.emit('impactpop', hx, hy, {z}); fx.emit('bsparks', hx, hy, {z, dir: Math.atan2(-dy, -dx)});
      gun.flinch = 0.22; shake(0.14); gun.sup = Math.min(1, gun.sup + 0.45);
      { const v = Math.min(50, dmg * 0.7) * Math.max(0, 1 - Math.hypot(pl.vx, pl.vy) / 170); pl.vx += dx * v; pl.vy += dy * v; } pl.vit.hp = Math.max(0, pl.vit.hp - dmg * 0.035); if (part === 'head') { headKnock(Math.min(0.3, dmg / 300)); knockCold(dmg / 110); }
      return 'stop';
    }
    shotAt = part; Snd.play('bullethitbody', {x: hx, y: hy});
    if (ar > 0) Snd.play('bullethitmetal', {x: hx, y: hy, vol: 0.45, rate: 0.8});        // straight through the armour
    woundPlayer(part, Math.min(2, dmg / 45), Math.min(80, dmg * 0.3 * (G && G.kind === 'sniper' ? 1.5 : G && G.pellets ? 0.65 : 1) * (part === 'head' ? 2.1 : part === 'torso' ? 1 : 0.65) * (1 - ar * 0.012) * (low ? 1.6 : 1)));
    gun.flinch = 0.25; if (low) { if (bullets.by[b]) pl.spared = 0; return 'stop'; } { const v = Math.min(70, dmg * 0.9) * Math.max(0, 1 - Math.hypot(pl.vx, pl.vy) / 190); pl.vx += dx * v; pl.vy += dy * v; }
    if (pl.vit.hp > 0 && (part.startsWith('leg') ? rnd() < 0.5 : dmg > 60 && rnd() < 0.5)) knockDown(dx, dy, 0.8);
    return 'stop';
  }
  /** test: someone off screen shoots three rounds straight at you */
  function shootAtMe() {
    const a = Math.random() * Math.PI * 2, R = 210;
    const [ox, oy] = openPoint(pl.x, pl.y, pl.x + Math.cos(a) * R, pl.y + Math.sin(a) * R * 0.8, 1);
    for (let k = 0; k < 3; k++) later(k * 0.2, () => {
      const dir = Math.atan2(pl.y - 2 - oy, pl.x - ox) + (Math.random() - 0.5) * 0.008;
      bullets.fire({x: ox, y: oy, z: GUN_Z, dir, owner: 1, gun: GN.DEFS.ak47});
      Snd.play(GN.DEFS.ak47.snd.fire, {x: ox, y: oy}); flashLight(ox, oy, 120, 1.4, [1, 0.8, 0.5], 0.05);
    });
  }
  /** a bullet meets a wall: sparks, chips, dust, a hole in it, and a fright if it was close to you */
  /** how many walls were hit just now (dies away in a quarter of a second): a rifle through three walls hits six times with every bullet, and nobody can take in fifty bursts of smoke, sparks and light a second */
  let hitN = 0, hitAt = 0, hitLit = 0;
  function bulletHitsWall(b, x, y, nx, ny, kind) {
    const now = performance.now(); hitN = hitN * Math.exp((hitAt - now) / 250) + 1; hitAt = now; const seen = Math.abs(x - cam.x) < VW / 2 + 24 && Math.abs(y - cam.y) < VH / 2 + 40, few = hitN < 4, thin = few ? 1 : 0.55, N = (a, b) => [Math.max(1, Math.round(a * thin)), Math.max(1, Math.round(b * thin))];
    const z = bullets.z[b], dx = bullets.dx[b], dy = bullets.dy[b];
    const out = kind === 'exit' ? Math.atan2(dy, dx) : Math.atan2(ny, nx);
    const wallCols = ['#cfc3a0', '#a99c79', '#7f7458', '#e2d8bc'];
    if (seen && kind !== 'exit') {
      fx.emit('impactpop', x, y, {z});
      fx.emit('bsparks', x, y, {z, dir: out, count: kind === 'glance' ? N(12, 18) : N(8, 13)});
      if (few || kind === 'glance') later(0.03, () => fx.emit('bsparks2', x, y, {z, dir: out, count: kind === 'glance' ? [5, 8] : [3, 6]}));
    }
    if (seen) { fx.emit('chips', x, y, {z, dir: out, colors: wallCols, count: N(4, 7)}); fx.emit('impactdust', x, y, {z, dir: out, count: N(4, 7)}); if (few || kind !== 'exit') fx.emit('impactsmoke', x + Math.cos(out) * 2, y + Math.sin(out) * 2, {z, dir: out, count: few ? [9, 13] : [4, 6]}); }
    lampOnWall(x, y); if (kind !== 'glance') bulletHole(x - nx * 0.5, y - ny * 0.5, nx, ny, z, kind === 'exit');
    if (seen && kind !== 'exit' && !eco && now - hitLit > 90) { hitLit = now; flashLight(x + nx * 2, y + ny * 2, 46, 0.9, [1, 0.85, 0.6], 0.045); }
    // the hit: stone and grit, now and then with a metal ring mixed in; a glancing one whines off like metal
    const hx = x + nx * 3, hy = y + ny * 3;
    if (kind === 'glance') Snd.play('bullethitmetal', {x: hx, y: hy, rate: 1.25 + Math.random() * 0.2, vol: 0.85, merge: 0.03});
    else {
      if (few || kind !== 'exit') Snd.play('bullethitwall', {x: hx, y: hy, vol: kind === 'exit' ? 0.6 : 1, merge: 0.045});
      if (Math.random() < 0.35) Snd.play('bullethitmetal', {x: hx, y: hy, vol: 0.45, rate: 0.85 + Math.random() * 0.35, merge: 0.03});
    }
    const d = Math.hypot(x - pl.x, y - pl.y);
    if (d < 46 && !pl.down) nearImpact(x, y, z, d);
  }
  /** a bullet hole: on the wall face you can see (front), or on its top edge */
  function bulletHole(x, y, nx, ny, z, exit) {
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if (!wallAt(tx, ty)) return;
    const slot = stains.wallSlot(tx, ty); if (slot < 0) return;
    const lx = Math.max(1, Math.min(TILE - 2, Math.round(x - tx * TILE)));
    if (ny > 0 && !wallAt(tx, ty + 1)) { stains.holeWall(slot, 'front', lx, Math.max(1, Math.min(WALL_H - 2, WALL_H - 1 - Math.round(z))), exit); return; }
    // a side we can't see: put the hole where that spot shows on screen (a point at height z sits WALL_H - z under the top face's row)
    const vy = Math.round(y - ty * TILE + WALL_H - z);
    if (vy < TILE - 1) stains.holeWall(slot, 'top', lx, Math.max(1, vy), exit);
    else if (!wallAt(tx, ty + 1)) stains.holeWall(slot, 'front', lx, Math.max(1, Math.min(WALL_H - 2, vy - TILE)), exit);
    else stains.holeWall(slot, 'top', lx, TILE - 2, exit);
  }
  /** something hit close to you: grit flies at you and sticks, you flinch */
  function nearImpact(x, y, z, d) {
    let k = 1 - d / 46;
    fx.emit('chips', x, y, {z, dir: Math.atan2(pl.y - y, pl.x - x), spread: 0.8, count: [3, 6]});
    if (plStain >= 0 && Math.random() < 0.4 + k * 0.5) {
      const view = pl.face, [px, py] = partPixel(REF.surv, Math.random() < 0.5 ? 'torso' : Math.random() < 0.5 ? 'head' : 'armL', view);
      stains.splatEntity(plStain, view, px, py, 'dirt', 0.15 + k * 0.35, SIL.surv && SIL.surv[view]);
    }
    { const F = faceOf(pl); if (F && F.calm) k *= 1 - F.calm; if (perkOf(pl) === 'calm') k *= 0.5; k *= cv(pl).sup; } gun.sup = Math.min(1, gun.sup + k * 0.45); gun.flinch = 0.18; shake(0.05 + k * 0.12);
  }
  /** a bullet went past you */
  function nearMiss(x, y, d, side, b) {
    let k = 1 - d / bullets.whizR;
    // faster than sound: a sharp crack; slower: a whiz
    Snd.synth(b !== undefined && bullets.speed[b] > 343 * TILE ? 'crack' : 'whiz', {vol: 0.5 + k * 0.6, pan: side * 0.6});
    { const F = faceOf(pl); if (F && F.calm) k *= 1 - F.calm; if (perkOf(pl) === 'calm') k *= 0.5; k *= cv(pl).sup; } gun.sup = Math.min(1, gun.sup + 0.15 * cv(pl).sup + k * 0.4); gun.flinch = 0.16;
    gun.camKick[0] += (Math.random() - 0.5) * 3 * k; gun.camKick[1] += (Math.random() - 0.5) * 2 * k;
  }
  /** test: someone off screen shoots past you a few times (owner 1, so you hear the whiz) */
  // things to do a moment from now, on the game's clock (so they wait while the game is away or paused)
  const laterQ = [];
  /** still in his hand? (somebody else's things come anew over the network: the number is what counts) */
  const held = it => !!pl.inv.hand && (pl.inv.hand === it || pl.inv.hand.id === it.id);
  function later(t, fn) { laterQ.push([t, fn, pl]); }
  function runLater(dt) {
    for (let i = laterQ.length - 1; i >= 0; i--) { laterQ[i][0] -= dt; if (laterQ[i][0] <= 0) { const f = laterQ[i][1], w = laterQ[i][2]; laterQ.splice(i, 1); as(w, f); } }
  }
  function shotsNearMe() {
    const a = Math.random() * Math.PI * 2, R = 230, sx = pl.x + Math.cos(a) * R, sy = pl.y + Math.sin(a) * R * 0.8;
    let [ox, oy] = openPoint(pl.x, pl.y, sx, sy, 1);
    for (let k = 0; k < 6; k++) {
      later(k * 0.14 + Math.random() * 0.06, () => {
        const side = (k % 2 ? 1 : -1) * (7 + Math.random() * 20), dir = Math.atan2(pl.y - oy, pl.x - ox);
        const tx = pl.x - Math.sin(dir) * side, ty = pl.y + Math.cos(dir) * side;
        bullets.fire({x: ox, y: oy, z: GUN_Z, dir: Math.atan2(ty - oy, tx - ox), owner: 1, gun: GN.DEFS.ak47});
        Snd.play(GN.DEFS.ak47.snd.fire, {x: ox, y: oy}); flashLight(ox, oy, 120, 1.4, [1, 0.8, 0.5], 0.05);
      });
    }
  }
  /** the riot shield: upright, seen face on (you face the camera or away) or from its edge (sideways), out in front of you */
  const SHIELD_SIDE = {key: 'riotshield', art: 'riotshieldside', grip: window.MELEE_ART.riotshieldside.grip};
  function shieldPose(sx, sy, dt) {
    const P = melee.shield(dt); if (P.raise <= 0) return null;
    const f = pl.face, a = Math.atan2(pl.ay, pl.ax), c = Math.cos(a), s = Math.sin(a), R = pl.shove ? 1 : P.up, e = pl.shove ? 7 * Math.min(1, pl.shove.t * 14) : P.e, low = (1 - P.raise) * 7 + (1 - R) * 2, cx = sx + S.w / 2, cy = sy + S.foot - 13;
    let G = P.w, ang = 0, px, py;
    if (f === 1 || f === 2) { G = SHIELD_SIDE; const d = f === 2 ? 1 : -1; ang = (f === 2 ? 0 : Math.PI) + d * Math.max(-0.3, Math.min(0.3, Math.asin(s) * 0.5)) * R; px = cx + d * (6 + R * 3) + c * e; py = cy + low + s * 5 * R + s * e * 0.7; }
    else if (f === 0) { px = cx - (1 - R) * 6 + c * 5 * R; py = cy + 2 + low + e * 0.55; }
    else { px = cx + (1 - R) * 7 + c * 5 * R; py = cy - 1 - R * 4 + low - e * 0.55; }
    const [u, v] = GN.cellOf(G, ang, P.look); return {G, a: ang, px, py, u, v, behind: f === 3, hands: []};
  }
  /** the melee weapon in your hand on screen, in the same shape gunPose gives */
  let meleeDrawT = 0;
  function meleePose(col, sx, sy) {
    const hb3 = (pl.face * S_COLS + col) * 3, now = performance.now() / 1000, dt = Math.min(0.05, Math.max(0, now - meleeDrawT)); meleeDrawT = now;
    let hx = sx + S.hands[hb3] + 0.5, hy = sy + S.hands[hb3 + 1] + 0.5;
    if (meleeOf(pl.inv.hand).flat) return shieldPose(sx, sy, dt);
    if (pl.shove) { const a = Math.atan2(pl.ay, pl.ax) + (Math.cos(pl.shove.a) >= 0 ? -1.25 : 1.25), W0 = meleeOf(pl.inv.hand), [u, v] = GN.cellOf(W0, a, (pl.inv.hand.blood || 0) > 0.3 ? 1 : 0); return {G: W0, a, px: hx, py: hy, u, v, behind: pl.face === 3, hands: [[hx, hy, 0]]}; }
    let P = melee.pose(hx, hy, dt); if (!P) return null; P = fitBlade(P, sx + S.w / 2, sy + S.foot - 13, (P.G.len || 16) - (P.G.grip ? P.G.grip[0] : 2));
    const [u, v] = GN.cellOf(P.G, P.a, P.look), hands = [[P.px, P.py, 0]];
    if (P.two && pl.anim !== 'run') { const s = GN.point(P.G, [P.G.grip[0] + P.G.support[0], P.G.grip[1] + P.G.support[1]], P.a); hands.push([P.px + s[0], P.py + s[1], 0]); }
    return {G: P.G, a: P.a, px: P.px, py: P.py, u, v, behind: P.behind, hands};
  }
  /** this frame's gun on screen: sheet cell, where it is (view px), hands; sx/sy = the sprite's corner, ox/oy = the view origin */
  /** held out over a window sill: how far down the picture that window reaches (0: no window there). Whatever is in your hands is held
   *  higher than a sill, so it is drawn on top of the window, not under it. In a wall that runs across, only once it is through the opening */
  function overSill() {
    if (pl.down || !pl.inv.hand || !doors.windows.length) return 0; const G = gunOf(pl.inv.hand) || meleeOf(pl.inv.hand), L = G ? Math.hypot(G.muzzle ? G.muzzle[0] - G.grip[0] : G.len, 0) + 9 : 10; let y = 0;
    for (let t = 4; t <= L + 3; t += 3) {
      const gx = pl.x + pl.ax * t, gy = pl.y + pl.ay * t, tx = Math.floor(gx / TILE), ty = Math.floor(gy / TILE), w = at(tx, ty) === 2 && doors.paneAt(tx, ty); if (!w) continue;
      if (w.across && (pl.y > ty * TILE + 8 || pl.y + pl.ay * L < ty * TILE + 8)) continue;
      y = Math.max(y, (ty + 1) * TILE); if (!w.across && gy - ty * TILE > 8 && doors.paneAt(tx, ty + 1)) y = Math.max(y, (ty + 2) * TILE);
    }
    return y > pl.y ? y : 0;
  }
  function gunPose(col, sx, sy, ox, oy) {
    const it = pl.inv.hand, G = gunOf(it);
    if (meleeOf(it) && !pl.use && !pl.down && !pl.lug) return meleePose(col, sx, sy);
    if (!G || pl.use || pl.down || pl.lug) { lastGunScreen = null; return null; }
    const [hx, hy, behind] = gunHand(col, pl.face); let a = gunDrawAngle();
    const fl = gun.flinch > 0 ? [(Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.2] : [0, 0];
    let handX = sx + hx + fl[0], handY = sy + hy + fl[1];
    const ak = actK();
    if (ak > 0 && !behind) { handX += (sx + S.w / 2 - handX) * 0.18 * ak; handY -= ak; }   // reloading or checking: brought in close
    // (against a wall: pulled in and turned aside, smoothly)
    { const now = performance.now() / 1000, dt = Math.min(0.05, Math.max(0, now - (gun.noseT || 0))); gun.noseT = now; const N = gun.nose || (gun.nose = [0, 0, 0]); let w = [0, 0, 0]; if (!pl.shove) { const P = fitBlade({px: handX, py: handY, a}, sx + S.w / 2, sy + S.foot - GUN_Z, G.muzzle[0] - G.grip[0] + gun.adsK * G.ads.push); w = [P.px - handX, P.py - handY, P.a - a]; } const more = Math.abs(w[0]) + Math.abs(w[1]) + Math.abs(w[2]) * 9 > Math.abs(N[0]) + Math.abs(N[1]) + Math.abs(N[2]) * 9, k = 1 - Math.exp(-Math.max(dt, 1 / 120) * (more ? 42 : 13)); for (let q = 0; q < 3; q++) { N[q] += (w[q] - N[q]) * k; if (Math.abs(N[q]) < 0.01 && !w[q]) N[q] = 0; } handX += N[0]; handY += N[1]; a += N[2]; }
    lastGunScreen = [handX + ox, handY + oy, a];
    const kb = gun.vis.kick * (1 - (1 - G.ads.recoil) * gun.adsK) - gun.adsK * G.ads.push;
    const ph = pumpPhase(it, G), pb = Math.max(0, ph);      // (pumping: the whole gun is tugged back a pixel)
    const px = handX - Math.cos(a) * (kb + pb), py = handY - Math.sin(a) * (kb + pb) - gun.vis.lift + 1.5 * (1 - gun.adsK) - 1.5 * gun.adsK * Math.abs(Math.cos(a));
    const A = gun.act;
    const st = actionState(it, G);
    const [u, v] = GN.cellOf(G, a, st);
    // hands: the grip hand, and the support hand wrapped round it (it goes to your belt for a magazine or a shell);
    // working a pump it rides the fore-end back and forward with the art (halfway look 2 px back, open 3 px)
    const slide = ph >= 0 ? (st === 2 ? 2 : st === 1 ? 3 : 0) : 0;
    const sp = GN.point(G, [G.grip[0] + G.support[0] - slide, G.grip[1] + G.support[1]], a);
    let s2 = [px + sp[0], py + sp[1], 0];
    const belt = [sx + S.w / 2 + (pl.face === 1 ? -3 : 3), sy + S.foot - 9], mw = GN.point(G, G.magwell, a), port = [px + mw[0], py + mw[1]];
    const ease = k => k * k * (3 - 2 * k);
    if (ph >= 0) { /* the hand stays on the fore-end, set above */ }
    else if (A && A.kind === 'reload') {
      const t = A.t / A.dur, E = A.ev, back2 = E.swap + (E.in - E.swap) * 0.3;
      const away = t < E.out ? 0 : t < E.swap ? (t - E.out) / Math.max(0.01, E.swap - E.out) : t < back2 ? 1 : t < E.in ? 1 - (t - back2) / Math.max(0.01, E.in - back2) : 0;
      const e = ease(Math.max(0, Math.min(1, away)));
      const held = t < E.out ? null : t < E.swap ? A.old : t < E.in ? A.fresh : null;
      s2 = [s2[0] + (belt[0] - s2[0]) * e, s2[1] + (belt[1] - s2[1]) * e, held ? (held.rounds > 0 ? 2 : 1) : 0];
      if (t >= back2 && t < E.in) { s2[0] += (port[0] - s2[0]) * (1 - e); s2[1] += (port[1] - s2[1]) * (1 - e); }
    } else if (A && (A.kind === 'load' || A.kind === 'brk' || A.kind === 'cyl')) {
      // to the belt and back to the loading port: once a round (shells, rounds), or once for the speedloader
      let away = 0, held = 0;
      if (A.kind === 'load' && A.t > A.t0 && !A.closing) { const f = ((A.t - A.t0) / A.per) % 1; away = f < 0.45 ? f / 0.45 : f < 0.65 ? 1 : 1 - (f - 0.65) / 0.35; held = f > 0.4 ? 2 : 0; }
      else if (A.kind === 'brk') { for (const ti of A.tIns) { const d = (ti - A.t) / 0.45; if (d > 0 && d < 1) { away = Math.max(away, d < 0.5 ? 1 : 2 - d * 2); held = 2; } } }
      else if (A.kind === 'cyl') { const d = (A.tIn - A.t) / 0.7; if (d > 0 && d < 1) { away = d < 0.6 ? 1 : (1 - d) / 0.4; held = 2; } }
      const e = ease(Math.max(0, Math.min(1, away)));
      s2 = [port[0] + (belt[0] - port[0]) * e, port[1] + (belt[1] - port[1]) * e, held];
    } else if (A && A.kind === 'rack') {
      const k = Math.sin(Math.min(1, A.t / A.dur) * Math.PI);
      s2 = [s2[0] - Math.cos(a) * 3 * k, s2[1] - Math.sin(a) * 3 * k, 0];
    } else if (A && A.kind === 'check') {
      const r = checkInfo(it, G).rounds;
      s2 = [port[0], port[1] + 1, G.feed === 'mag' || G.feed === 'clip' ? (r > 0 ? 2 : 1) : 0];   // the magazine pulled half out, in your other hand
    }
    return {G, a, px, py, u, v, behind, hands: [[px, py, 0], s2]};
  }
  /** colour of your hands (from your current look's sprite), for the little hands drawn on the grip */
  function gunHandColor() {
    if (isHalf(pl)) return [132, 112, 74];
    if (gun.handVer === plSheetN && gun.handCol) return gun.handCol;
    gun.handVer = plSheetN; gun.handCol = [143, 145, 154];
    try {
      const col = S.seq.aim[0], hb = (2 * S_COLS + col) * 3, x = col * S.w + S.hands[hb], y = 2 * S.h + S.hands[hb + 1];
      const src = plSheet || SURV, cv = src.getContext ? src : null;
      if (cv) { const d = cv.getContext('2d').getImageData(x, y, 1, 1).data; if (d[3] > 200) gun.handCol = [d[0], d[1], d[2]]; }
    } catch (e) { /* keep the default */ }
    return gun.handCol;
  }
  /** the red lines of the lasers on people's guns: from the barrel to the first thing in the way */
  function drawLasers(tg, camX, camY) {
    const beam = () => {
      const it = pl.inv.hand; if (!railOn(it, 'laser') || pl.down || pl.use || pl.shove || !lastGunScreen || gun.raise < 0.7 || gun.act) return; const G = gunOf(it), a = lastGunScreen[2], [mx, my] = gunPoint(G, G.muzzle, a, lastGunScreen[0], lastGunScreen[1]);
      const c = Math.cos(a), s = Math.sin(a), gy = my + GUN_Z, R = 330; let d = 0, hit = false; if (!open2(pl.x, pl.y, mx, gy)) return;
      for (d = 4; d < R; d += 4) { const x = mx + c * d, y = gy + s * d; if (solidAt(x, y)) { hit = true; break; } if (!(d % 8) && horde.count) { const n = horde.query(x - 6, y - 6, x + 6, y + 6, zbuf); let z = false; for (let k = 0; k < n && !z; k++) z = !!horde.alive[zbuf[k]] && Math.hypot(horde.x[zbuf[k]] - x, horde.y[zbuf[k]] - y) < 7; if (z) { hit = true; break; } } if (folk.some(w => w !== pl && !w.down && Math.hypot(w.x - x, w.y - y) < 7)) { hit = true; break; } }
      const x0 = mx - camX, y0 = my - camY, day = lightMode === 'day'; tg.fillStyle = '#ff2a1e';
      for (let k = 2; k < d; k += 2) { tg.globalAlpha = (day ? 0.3 : 0.42) * (1 - 0.65 * k / R); tg.fillRect(Math.round(x0 + c * k), Math.round(y0 + s * k), 1, 1); }
      if (hit) { const x = Math.round(x0 + c * d), y = Math.round(y0 + s * d); tg.globalAlpha = 0.35; tg.fillRect(x - 1, y - 1, 3, 3); tg.globalAlpha = 1; tg.fillStyle = '#ff8a7a'; tg.fillRect(x, y, 1, 1); }
      tg.globalAlpha = 1;
    };
    for (const w of folk) if (w.inv.hand && w.inv.hand.att && (w === ME || w.x > camX - 340 && w.x < camX + VW + 340 && w.y > camY - 340 && w.y < camY + VH + 340)) { if (w === ME) beam(); else as(w, beam); }
  }
  // what the holographic and the thermal sight show you (G.mark): who's in front of the gun, no further round than its cone, with nothing solid in between
  const marked = {t: 0, L: []}, SHAPES = new Map(), shapeC = document.createElement('canvas'); let shapeG = null;
  const WARMTH = [[58, 26, 110], [138, 31, 126], [214, 58, 74], [255, 122, 42], [255, 194, 58], [255, 242, 176]];
  /** one frame of a sprite as an outline ('edge') or as heat: warm in the middle, cooler at the hands and feet */
  function shapeOf(kind, name, im, col, face) {
    const key = kind + name + '|' + col + '|' + face; let c = SHAPES.get(key); if (c) return c; if (!shapeG) { shapeC.width = S.w; shapeC.height = S.h; shapeG = shapeC.getContext('2d', {willReadFrequently: true}); }
    shapeG.clearRect(0, 0, S.w, S.h); drawFrame(shapeG, im, col, face, 0, 0); let d; try { d = shapeG.getImageData(0, 0, S.w, S.h); } catch (e) { return null; }
    const W = S.w, H = S.h, on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && d.data[(y * W + x) * 4 + 3] > 90, o = shapeG.createImageData(W, H), dist = new Uint8Array(W * H); let y0 = H, y1 = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (on(x, y)) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); let r = 1; while (r < 7 && on(x - r, y) && on(x + r, y) && on(x, y - r) && on(x, y + r)) r++; dist[y * W + x] = r; }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = (y * W + x) * 4;
      if (kind === 'edge') { if (!on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) { o.data[k] = 255; o.data[k + 1] = 92; o.data[k + 2] = 58; o.data[k + 3] = 255; } continue; }
      const r = dist[y * W + x]; if (!r) continue; const v = (y - y0) / Math.max(1, y1 - y0), warm = v < 0.42 ? 1 : v < 0.72 ? 0.9 : 0.62, q = WARMTH[Math.max(0, Math.min(5, Math.round((r - 1) * 1.05 * warm + (v < 0.42 ? 1 : 0.4))))]; o.data[k] = q[0]; o.data[k + 1] = q[1]; o.data[k + 2] = q[2]; o.data[k + 3] = 255;
    }
    c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').putImageData(o, 0, 0); if (SHAPES.size > 900) SHAPES.clear(); SHAPES.set(key, c); return c;
  }
  // somebody lying there and still alive: the same picture put together from the parts of his body, warm where the body is thick. A little canvas, worked out again a few times a second
  const HOT = 64, lieC = document.createElement('canvas'), lieHeat = new Map(); let lieG = null;
  /** draw(put): put(part picture, sx, sy, x, y) for every part, in the order they lie. id: whose. Gives {c, x, y}: a canvas and where its corner is in the world */
  function warmBody(id, x, y, draw) {
    const now = performance.now(); let q = lieHeat.get(id); if (q && now - q.t < 70) { q.used = now; return q; } if (!lieG) { lieC.width = lieC.height = HOT; lieG = lieC.getContext('2d', {willReadFrequently: true}); }
    if (!q) { if (lieHeat.size > 70) for (const [k, o] of lieHeat) if (now - o.used > 2000) lieHeat.delete(k); q = {c: document.createElement('canvas'), t: 0, x: 0, y: 0, used: now}; q.c.width = q.c.height = HOT; q.g = q.c.getContext('2d'); lieHeat.set(id, q); }
    q.t = now + Math.random() * 20; q.used = now; q.x = Math.round(x) - HOT / 2; q.y = Math.round(y) - HOT / 2 - 6; lieG.clearRect(0, 0, HOT, HOT); draw((im, sx, sy, X, Y) => lieG.drawImage(im, sx, sy, PC, PC, Math.round(X - PC / 2) - q.x, Math.round(Y - PC / 2) - q.y, PC, PC)); let d; try { d = lieG.getImageData(0, 0, HOT, HOT); } catch (e) { return null; }
    const a = d.data, W = HOT, on = (i, j) => i >= 0 && j >= 0 && i < W && j < W && a[(j * W + i) * 4 + 3] > 90, o = q.g.createImageData(W, W); for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { if (!on(i, j)) continue; let r = 1; while (r < 6 && on(i - r, j) && on(i + r, j) && on(i, j - r) && on(i, j + r)) r++; const v = WARMTH[Math.min(5, r)], k = (j * W + i) * 4; o.data[k] = v[0]; o.data[k + 1] = v[1]; o.data[k + 2] = v[2]; o.data[k + 3] = 255; }
    q.g.putImageData(o, 0, 0); return q;
  }
  const ragOf = new Map(); let ragOfT = -1;
  /** a zombie (its index) or a person who is down, as warmth, or null */
  function warmDown(q) {
    if (typeof q === 'number') { const uid = horde.uid[q]; if (ragOfT !== woundF) { ragOfT = woundF; ragOf.clear(); for (let r = 0; r < rag.count; r++) if (rag.tag[r]) ragOf.set(rag.tag[r], r); } const r = ragOf.get(uid); if (r === undefined || r >= rag.count || !PARTS.complete) return null; return warmBody(uid, rag.x[r * 8 + 3], rag.y[r * 8 + 3], put => { const P = rag.parts(r, partBuf), row = rag.variant[r] * NPARTS * PC; for (const p of window.Ragdolls.ORDER) if (!(rag.miss[r] & (1 << p))) put(PARTS, P[p][2] * PC, row + p * PC, P[p][0], P[p][1]); }); }
    return as(q, () => !prag.count || !pPartsCanvas ? null : warmBody(q, prag.x[3], prag.y[3], put => { const P = prag.parts(0, partBuf); for (const p of window.Ragdolls.ORDER) if (!(prag.miss[0] & (1 << p))) put(pPartsCanvas, P[p][2] * PC, p * PC, P[p][0], P[p][1]); }));
  }
  function drawMarked(tg, camX, camY) {
    const it = pl.inv.hand, G = it && it.att && gunOf(it), M = G && G.mark; if (!M || pl.down || pl.use || gun.act || gun.adsK < 0.35 || boom.blind > 0.3 || (ui && ui.open)) { marked.L.length = 0; marked.t = 0; return; }
    const now = performance.now(), heat = M.kind === 'heat';
    if (now > marked.t) {
      marked.t = now + 90; marked.L.length = 0; const a = Math.atan2(gun.aim[1] - pl.y, gun.aim[0] - pl.x), c = Math.cos(a), s = Math.sin(a), cc = Math.cos(M.cone);
      const sees = (x, y) => { const dx = x - pl.x, dy = y - pl.y, d = Math.hypot(dx, dy); return d < M.R && d > 4 && (dx * c + dy * s) / d > cc && open2(pl.x, pl.y, x, y) && (heat || !(boom.clouds.length && boom.hidden(x, y - 6)) && (lightMode === 'day' || litAt(x, y) > 0.16)); };
      if (horde.count) { const n = horde.query(camX - 10, camY - 4, camX + VW + 12, camY + VH + 40, zbuf); for (let k = 0; k < n && marked.L.length < 70; k++) { const i = zbuf[k]; if (horde.alive[i] && horde.kind[i] !== 1 && !posing(i) && sees(horde.x[i], horde.y[i])) marked.L.push(i); } }
      for (const w of folk) if (w !== pl && !(w.down && w.down.dead) && (heat || rival(w)) && sees(w.x, w.y)) marked.L.push(w);
    }
    if (!marked.L.length) return; const K = Math.min(1, (gun.adsK - 0.35) / 0.5);
    for (const q of marked.L) {
      let c = null, x, y, down = false;
      if (typeof q === 'number') { if (!horde.alive[q]) continue; x = horde.x[q]; y = horde.y[q]; down = !!horde.down[q]; if (!down) c = shapeOf(M.kind, 'z' + horde.variant[q], ZOMB[horde.variant[q]], horde.lastCol[q], horde.face[q]); }
      else { x = q.x; y = q.y; down = !!q.down; if (!down) as(q, () => { y += pl.limpY; c = shapeOf(M.kind, 'p' + plSheetN, plSheet || SURV, S.seq[pl.anim][0] + pl.frame, pl.face); }); }
      x = Math.round(x - camX); y = Math.round(y - camY);
      if (down) { const w = heat && warmDown(q); if (w) { tg.globalAlpha = 0.88 * K; tg.drawImage(w.c, w.x - camX, w.y - camY); } continue; }
      if (c) { tg.globalAlpha = (heat ? 0.88 : 0.75) * K; tg.drawImage(c, x - Math.round(S.w / 2), y - S.foot); }
    }
    tg.globalAlpha = 1;
  }
  /** the 10x scope: where to put the cross so a shot meets somebody who is running (the one nearest to it) */
  function leadFor(G, camX, camY) {
    const ax = gun.aim[0], ay = gun.aim[1]; let best = 44, L = null; const see = (x, y, vx, vy) => { const d = Math.hypot(x - ax, y - ay); if (d > best || Math.hypot(vx, vy) < 18) return; best = d; const t = Math.hypot(x - pl.x, y - pl.y) / G.speed; L = [x + vx * t - camX, y + vy * t - GUN_Z - camY]; };
    if (horde.count) { const n = horde.query(ax - 40, ay - 40, ax + 40, ay + 40, zbuf); for (let k = 0; k < n; k++) { const i = zbuf[k]; if (horde.alive[i] && !horde.down[i]) see(horde.x[i], horde.y[i], horde.vx[i], horde.vy[i]); } }
    for (const w of folk) if (w !== pl && !w.down && w.team !== pl.team) see(w.x, w.y, w.vx || 0, w.vy || 0); return L;
  }
  /** top layer (crisp, above the light): tracers, muzzle flash, the aim line and the reactive crosshair */
  function drawShots(tg, camX, camY) {
    const tr = [0, 0, 0, 0], dark = lightMode !== 'day';
    tg.globalCompositeOperation = 'source-over'; drawLasers(tg, camX, camY);
    tg.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    for (let i = 0; i < bullets.count; i++) {
      if (bullets.trail(i, tr) < 0.5) continue;
      const z = bullets.z[i];
      GN.drawTracer(tg, tr[0] - camX, tr[1] - z - camY, tr[2] - camX, tr[3] - z - camY, bullets.gun[i].tracer, bullets.state[i] ? 0.8 : 1, dark);
    }
    tg.globalCompositeOperation = 'source-over';
  }
  function drawGunTop(tg, camX, camY) {
    if (!hideOn) drawShots(tg, camX, camY);
    const it = pl.inv.hand, G = gunOf(it);
    tg.globalCompositeOperation = 'source-over';
    if (G && gun.flashT > 0 && lastGunScreen) {
      const a = lastGunScreen[2], [mx, my] = gunPoint(G, G.muzzle, a, lastGunScreen[0], lastGunScreen[1]);
      GN.drawFlash(tg, mx - camX + Math.cos(a), my - camY + Math.sin(a), a, gun.flashT > FLASH_T * 0.45 ? 0 : 1, G.flash, gun.flashSeed);
    }
    tg.globalCompositeOperation = 'source-over';
    if (!G || pl.down || !mouse.inside || (ui && ui.open)) return false;
    const cx = gun.aim[0] - camX, cy = gun.aim[1] - GUN_Z - camY;
    // aiming down the sights: a faint dotted line from the muzzle to where the aim stops
    if (gun.adsK > 0.05 && lastGunScreen && !gun.act) {
      const [mx, my] = gunPoint(G, G.muzzle, lastGunScreen[2], lastGunScreen[0], lastGunScreen[1]);
      const x0 = mx - camX, y0 = my - camY, n = Math.max(1, Math.round(Math.hypot(cx - x0, cy - y0)));
      tg.fillStyle = gun.enemy ? 'rgba(255,150,130,1)' : 'rgba(255,255,255,1)';
      for (let k = 4; k < n - 4; k += 3) { tg.globalAlpha = 0.22 * gun.adsK * (1 - k / n * 0.5); tg.fillRect(Math.round(x0 + (cx - x0) * k / n), Math.round(y0 + (cy - y0) * k / n), 1, 1); }
      tg.globalAlpha = 1;
    }
    const gap = Math.max(2, Math.min(42, Math.tan(gunSpread(G)) * Math.max(24, gun.aimDist)));
    const A = gun.act;
    GN.drawCrosshair(tg, cx, cy, {gap, punch: gun.punch, hit: feel.marks ? gun.hit : 0, kill: gun.hitKill, head: gun.hitHead,
      reload: A && RELOADING[A.kind] ? A.t / A.dur : -1, blocked: gun.blocked, empty: gun.emptyT > 0, t: performance.now() / 1000,
      adsK: gun.adsK, enemy: gun.enemy, style: G.crosshair, sight: G.reticle, range: G.reticle === 'combat' || G.reticle === 'mil' ? Math.round(gun.aimDist / TILE) + 'm' : 0, lead: G.reticle === 'mil' && gun.adsK > 0.5 ? leadFor(G, camX, camY) : null,
      cone: G.pellets ? Math.tan(gunSpread(G) + G.pelletSpread * 1.6) * Math.max(24, gun.aimDist) : 0});
    if (it.needPump && gun.cycleT <= 0 && !A) drawPumpCue(tg, cx, cy + Math.min(gap, 22) + 8, performance.now() / 1000);
    return true;
  }
  /** under the crosshair when a pump is due: a little shotgun whose fore-end strokes back and forth, and PUMP,
   *  blinking — pixel letters with a dark outline so they read on any ground */
  const CUE_GLYPH = {P: ['111', '101', '111', '100', '100'], U: ['101', '101', '101', '101', '111'], M: ['101', '111', '111', '101', '101']};
  function drawPumpCue(g, x, y, t) {
    const lit = [], word = 'PUMP', iconW = 9, w = iconW + 2 + word.length * 4 - 1, x0 = Math.round(x - w / 2), y0 = Math.round(y);
    const step = Math.floor(t * 7.5) % 4, slid = [0, 1, 2, 1][step];          // the stroke, on a slow pixel clock
    for (let k = 0; k < iconW; k++) lit.push([x0 + k, y0 + 1, 1]);              // barrel
    for (let k = 0; k < 3; k++) { lit.push([x0 + 4 - slid + k, y0 + 2, 2]); lit.push([x0 + 4 - slid + k, y0 + 3, 2]); }   // fore-end
    lit.push([x0, y0 + 2, 1]); lit.push([x0, y0 + 3, 1]);                       // receiver end
    let tx = x0 + iconW + 2;
    for (const ch of word) { CUE_GLYPH[ch].forEach((row, j) => { for (let i = 0; i < 3; i++) if (row[i] === '1') lit.push([tx + i, y0 + j, 0]); }); tx += 4; }
    const on = Math.sin(t * 7) > -0.35;
    g.globalAlpha = on ? 1 : 0.55;
    g.fillStyle = '#1b1206';
    for (const [px, py] of lit) { g.fillRect(px - 1, py, 1, 1); g.fillRect(px + 1, py, 1, 1); g.fillRect(px, py - 1, 1, 1); g.fillRect(px, py + 1, 1, 1); }
    for (const [px, py, c] of lit) { g.fillStyle = c === 0 ? '#ffd27a' : c === 2 ? '#e8a04a' : '#c9ced4'; g.fillRect(px, py, 1, 1); }
    g.globalAlpha = 1;
  }
  // suppression: when bullets come close, the edges of the screen close in for a moment
  let supEl = null; const rims = [0, 0, 0];          // (how dark the edges of the picture are: blast, being shot at, aiming)
  let adsEl = null;
  function updateSuppression() {
    if (adsEl) { const k = gunOf(pl.inv.hand) ? gun.adsK : 0; rims[2] = k < 0.01 ? 0 : k * 0.9 * feel.fx; if (senses.whole) { if (!adsEl.hidden) adsEl.hidden = true; } else { adsEl.style.opacity = (k * 0.9).toFixed(3); adsEl.hidden = k < 0.01; } }
    if (!supEl) return;
    const v = Math.min(1, gun.sup);
    rims[1] = v < 0.01 ? 0 : v * feel.fx; if (senses.whole) { if (!supEl.hidden) supEl.hidden = true; return; } supEl.style.opacity = v.toFixed(3);
    supEl.hidden = v < 0.01;
  }
  function updateBullets(dt) {
    bullets.update(dt); casings.update(dt);
    for (let k = gunLights.length - 1; k >= 0; k--) { const L = gunLights[k]; L.t -= dt; if (L.t <= 0) { light.remove(L.id); gunLights.splice(k, 1); } }
    // a few lights ride on bullets in flight at night (the first few; tracers glow)
    let used = 0;
    for (let i = 0; i < bullets.count && used < 6; i++) {
      if (bullets.state[i]) continue;
      if (!tracerLights[used]) tracerLights[used] = light.add({radius: 42, power: 0.6, color: [1, 0.82, 0.55], flicker: 0});
      light.set(tracerLights[used], {on: true, x: bullets.x[i], y: bullets.y[i]}); used++;
    }
    for (let k = used; k < tracerLights.length; k++) light.set(tracerLights[k], {on: false});
  }
  // ---------------------------------------------------------------- vitals and using things
  // eat / drink / bandage / inject: the kind of use (Inv.USES) picks the arm pose, timing, angle and particles,
  // so a new food or medicine only says which kind it is and what it does
  window.Particles.define('crumbs', {count: [1, 2], life: [.35, .6], speed: [8, 22], spread: Math.PI * 2, vz: [8, 22], gravity: 160, size: [1, 1], colors: ['#c9a46a'], layer: 'high'});
  window.Particles.define('drips', {count: [1, 2], life: [.35, .6], speed: [2, 10], spread: Math.PI * 2, vz: [0, 8], gravity: 140, size: [1, 1], colors: ['#bfe3f3'], layer: 'high'});
  window.Particles.define('fibres', {count: [1, 2], life: [.5, .8], speed: [6, 16], spread: Math.PI * 2, vz: [6, 16], gravity: 50, size: [1, 1], colors: ['#ece6d6'], layer: 'high'});
  window.Particles.define('spark', {count: [5, 8], life: [.18, .35], speed: [18, 40], spread: Math.PI * 2, vz: [6, 20], gravity: 30, size: [1, 1], colors: ['#ffffff', '#ffe58a'], layer: 'high', blend: 'lighter'});
  window.Particles.define('heal', {count: [6, 9], life: [.6, 1], speed: [3, 10], spread: Math.PI * 2, jitter: 5, vz: [14, 24], gravity: -8, size: [1, 1], colors: ['#c9ffb0', '#7fd65a'], layer: 'high', blend: 'lighter'});
  const usable = it => !!(it && window.Inv.def(it).use);
  function findPlace(it) {
    const inv = pl.inv;
    if (inv.hand === it) return {k: 'hand'};
    for (const c of inv.containers()) { const i = c.slots.indexOf(it); if (i >= 0) return {k: 'c', c: c.id, i}; }
    return null;
  }
  /** where a treatment goes: the part asked for, or the one that needs it most; null: nothing there it could help */
  function aimPart(who, d, part = null) {
    const B = who.body, F = d.fix || {}, best = f => { let b = null, m = 0; for (const p of part ? [part] : HP.PARTS) { const v = f(B[p], p); if (v > m) { m = v; b = p; } } return b; }, limb = p => LIMBS.includes(p);
    if (d.use === 'bandage') return best((b, p) => !HP.canWrap(b) ? 0 : b.bleed * 100 + (b.open > 0 && !b.bandaged ? 40 : 0) + (b.strapped ? 0 : b.sprain * 30) + (100 - b.hp) * 0.3 + 0.01);
    if (F.bleed === 'limb') return best((b, p) => limb(p) ? b.art * 10 + b.bleed : 0); if (F.antiseptic) return best(b => b.inf > 0 && b.inf <= HP.SEVERE ? 5 + b.inf : b.germ + b.open * 0.5 + b.dirt * 0.2 + b.inf * 0.1);
    if (F.burn) return best(b => b.burn); if (F.shrap) return best(b => b.shrap); if (F.frac) return best((b, p) => limb(p) ? (b.splinted ? 0 : b.frac * 10) + (b.strapped ? 0 : b.sprain) : 0); if (F.disl) return best(b => b.disl); return part || 'torso';
  }
  /** what your hands can do on their own: [what, part]. Joints go back in faster with something blunt to knock them with */
  const HANDY = {pull: {use: 'pull', eff: {}, fix: {shrap: 'hand'}}, reset: {use: 'reset', eff: {}, fix: {disl: true}}, knock: {use: 'knock', eff: {}, fix: {disl: 'hard'}}};
  const bluntOn = () => [...pl.inv.all()].some(it => { const m = meleeOf(it); return m && m.type === 'blunt'; });
  function startHands(what, part, who = null) {
    if (pl.down) return false; if (what === 'reset' && bluntOn()) what = 'knock'; const d = HANDY[what], at = aimPart(who || pl, d, part); if (!at) return false; if (pl.use) cancelUse();
    begin({it: null, place: null, d, part: at, who, held: false}); return true;
  }
  /** pour a bottle of water over somebody: blood and mud off, fires out */
  function startWash(place, who = null) { const it = pl.inv.get(place); if (pl.down || !it || it.key !== 'bottle') return false; if (pl.use) cancelUse(); begin({it, place, d: Object.assign({}, window.Inv.def(it), {use: 'wash', eff: {}, fix: {wash: true}, time: (who || pl).fire > 0 ? 0.9 : 0}), part: null, who, held: false}); return true; }
  function begin(u) {
    const U = window.Inv.USES[u.d.use]; pl.use = Object.assign({U, sndT: 0.05, t: 0, dur: (u.d.time || U.time) * (u.d.use === 'drip' && u.who ? 0.5 : 1) * (perkOf(pl) === 'hands' && window.Inv.USES[u.d.use].pose === 'wrap' ? 0.7 : perkOf(pl) === 'aid' && (!u.it || !u.it.key || medical(u.it)) ? 0.6 : 1) / (u.it && u.it.key && medical(u.it) ? cv(pl).healT : 1), fxT: 0.15, fxDone: false}, u);
    if (NET.role && u.it) { if (pl === ME && NET.invNow) NET.invNow(); NET.did('us', u.it.id); }
    pl.throwT = -1; pokeHud(); if (ui && ui.open && !u.keep) ui.close();          // using something closes the inventory so you can watch it happen
  }
  // ---- bringing somebody back. A battery goes into the thing itself, like into a flashlight; if there's none in it, the fullest one out of your bags
  const cellFor = (inv, n) => [...inv.all()].filter(q => window.Inv.def(q).battery && q.charge >= n - 0.001).sort((a, b) => b.charge - a.charge)[0] || null;
  const cellIn = (it, n) => !!it && !!it.cell && it.cell.charge >= n - 0.001;
  /** makes sure there's one in it with that much left. The old one goes into your bags, or away if it's empty */
  function feedCell(it, inv, n) { if (cellIn(it, n)) return true; const b = cellFor(inv, n); if (!b) return false; inv.lose(b); const old = it.cell; it.cell = b; if (old && old.charge > 0.03 && inv.add(old)) dropItem(old); inv.ver++; return true; }
  /** why it can't be done now: null if it can, '' if that's plain to see */
  function reviveNot(who, d, it) { if (!who || !(who.down && who.down.dead)) return ''; if (who.down.deadT > d.late * (cf(pl, 'late') ? 2 : 1)) return 'Too late for this one'; if (d.needs && pl.inv.count(d.needs) < 1) return 'Needs a ' + window.Inv.DEFS[d.needs].name.toLowerCase(); const n = d.cell2 > 0.9 ? 0.5 : d.cell2; return cellIn(it, n) || cellFor(pl.inv, n) ? null : 'Needs a battery: drag one onto it'; }
  /** the jolt, whoever feels it */
  function joltOf(who, strong) { const x = who.x, y = who.y; Snd.play('zap', {x, y, vol: 1.1}); flashLight(x, y, 80, 1.4, [0.7, 0.85, 1], 0.08); fx.emit('flashsparks', x, y, {z: 5, count: [10, 14], speed: [20, 90]}); if (who !== pl) as(who, () => { if (prag.count) { liftRag(prag, 0, strong ? 70 : 45); prag.state[0] = 1; } }); shake(0.15); }
  /** the emergency defib you have on you, wherever: with a module and a battery in it. It counts on its own while you lie there, and then it goes off */
  const selfAid = inv => [...inv.all()].find(it => { const d = window.Inv.def(it); return d.self && it.mod && it.mod.good > 0 && cellIn(it, 0.5); }) || null, noBack = () => !!(STD && STD.on && STD.S && STD.S.noBack) || !!(stdV && stdV.q && stdV.q.nb);
  let aedT = -1; function aedStep() {
    const D = ME.down; if (!D || !D.dead || ME.undead || ME.hid) { aedT = -1; return; } if (D.deadT < 0.35) aedT = 0; if (aedT < 0 || noBack()) return; const it = selfAid(ME.inv); if (!it) { aedT = -1; return; } const at = q => aedT < q && D.deadT >= q, T1 = window.Inv.def(it).self, snd = (k, v, r) => Snd.play(k, {x: ME.x, y: ME.y, vol: v, rate: r, cls: 'over'});
    if (at(0.5)) { snd('dfon', 0.8, 1); flashLight(ME.x, ME.y, 60, 0.9, [0.4, 1, 0.6], 0.2); } for (const q of [1.05, 1.4, 1.75]) if (at(q)) { snd('dfbeat', 0.8, 1); flashLight(ME.x, ME.y, 46, 0.7, [0.4, 1, 0.6], 0.1); } if (at(1.95)) snd('dfcharge', 0.9, 1.5);
    if (at(T1)) { aedT = -1; it.cell.charge = 0; it.cell = null; if (--it.mod.good <= 0) { it.mod = null; Snd.play('glassbreak', {x: ME.x, y: ME.y, vol: 0.4, rate: 1.7}); } ME.inv.ver++; as(ME, () => { joltOf(ME, true); if (prag.count) { liftRag(prag, 0, 70); prag.state[0] = 1; } treat(ME, {revive: true, back: 34, eff: {}}, null); ME.safeT = Math.max(ME.safeT, 1.6); }); if (NET.role) NET.did('jo', NET.id); pokeHud(); return; } aedT = D.deadT;
  }
  let defibUI = null; function openDefib(who, d, it, place) {
    if (!defibUI) defibUI = window.Defib.create(screenEl, {snd: (k, o) => Snd.play(k, o), closed: () => { if (ME.use && ME.use.panel) ME.use = null; screenEl.focus(); }}); if (pl.use) cancelUse(); letGo(); begin({it, place, d: Object.assign({}, d, {time: 1e9}), part: null, who, held: false, panel: true}); pl.use.dur = 1e9;
    const n = d.cell2, its = () => pl === ME && it && [...ME.inv.all()].includes(it) ? it : [...ME.inv.all()].find(q => q.id === it.id);
    defibUI.open({easy: cf(pl, 'defib'), long: cf(pl, 'late'), name: who.name, time: () => who.down && who.down.deadT || 0, shots: () => { const q = its(); return q && q.cell ? Math.floor((q.cell.charge + 0.001) / n) : 0; }, spare: () => !!cellFor(ME.inv, n), put: () => { const q = its(); return !!q && as(ME, () => feedCell(q, ME.inv, n)); }, still: () => !!(ME.use && ME.use.panel) && !ME.down && folk.includes(who) && !!who.down && who.down.dead,
      fire: (ok, q) => { const u = its(); if (u && u.cell) { u.cell.charge -= n; if (u.cell.charge < 0.03) u.cell = null; ME.inv.ver++; } joltOf(who, ok); if (NET.role) NET.did('jo', who.nid); if (ok) as(ME, () => { const e = CH.med(Object.assign({}, d, {back: Math.round(30 + 34 * q)}), who); CH.used(d, who); treat(who, e, null); }); pokeHud(); }});
  }
  function startUse(place, held = false, part = null, who = null) {
    if (!who && pl === ME) { const q = pl.inv.get(place); if (q && window.Inv.def(q).revive) who = otherInReach(); }
    if (pl.down) return false;                          // flat on the ground
    const it = pl.inv.get(place);
    if (!usable(it)) return false;
    if (pl.use && pl.use.it === it) return false;
    const d = window.Inv.def(it);
    if (d.revive) { const no = pl.brain && who && who.down && who.down.dead && !(who.down.deadT > d.late) ? null : reviveNot(who, d, it); if (no !== null) { Snd.play('uideny'); if (no) ui.toast(no); return false; } if (d.panel && pl === ME) { openDefib(who, d, it, place); return true; } }
    if (d.auto) held = false;                          // (one click: it works by itself as long as you stay)
    if (d.part) { part = aimPart(who || pl, d, part); if (!part) { Snd.play('uideny'); return false; } }      // nothing there it could help (or splinters in the way)
    if (pl.use) cancelUse();
    begin({it, place, d, part, who, held}); return true;
  }
  function cancelUse() { if (!pl.use) return; if (NET.role) NET.did('uc'); pl.use = null; pokeHud(); }
  /** something done with your hands to a thing at (x, y): `done` when the time is up; walk off and it isn't done */
  function handWork(x, y, time, snd, done) {
    if (pl.down || pl.caught > 0 && time > 0 && Math.hypot(x - pl.x, y - pl.y) > 12) return false; if (!(time > 0)) { done(); return true; } if (pl.use) cancelUse(); if (gun.act) cancelGunAct();
    begin({it: null, place: null, d: {use: 'build', eff: {}, time}, part: null, who: null, held: false, at: [x, y], snd, done}); return true;
  }
  // where the effect comes from: the mouth, the hands at the chest, or the thigh
  function usePoint(U) {
    const f = pl.face, side = f === 2 ? 1 : f === 1 ? -1 : 0;
    if (U.pose === 'mouth') return [pl.x + side * 5, pl.y + (f === 3 ? -1 : 1), 20];
    if (U.pose === 'wrap') return [pl.x + side * 4, pl.y + 1, 13];
    return [pl.x + side * 3 - (f === 0 ? 3 : 0), pl.y + 1, 7];
  }
  function emitUse(U, d) {
    const [x, y, z] = usePoint(U);
    fx.emit(U.fx, x, y, {z, colors: d.fx || U.colors});
  }
  function updateUse(dt) {
    const u = pl.use; if (!u) return;
    if (u.held && !(u.who ? rmbDown : lmbDown)) { cancelUse(); return; }
    if (u.who) { const w = u.who, dx = w.x - pl.x, dy = w.y - pl.y, l = Math.hypot(dx, dy); if (!folk.includes(w) || l > REACH + 6) { cancelUse(); return; } pl.ax = dx / (l || 1); pl.ay = dy / (l || 1); }                          // let go of the mouse button
    if (u.it && pl.inv.get(u.place) !== u.it) { u.place = findPlace(u.it); if (!u.place) { pl.use = null; return; } }
    if (u.at) { const dx = u.at[0] - pl.x, dy = u.at[1] - pl.y, l = Math.hypot(dx, dy); if (l > window.Build.REACH + 10) { cancelUse(); return; } if (l > 3) { pl.ax = dx / l; pl.ay = dy / l; } }
    u.t += dt;
    useSounds(u, dt); if (u.t >= u.dur) finishUse();
  }
  /** what it looks and sounds like while somebody does it */
  function useSounds(u, dt) {
    const U = u.U, t = u.t / u.dur;
    if (U.fx) {
      if (U.fxAt !== undefined) { if (!u.fxDone && t >= U.fxAt) { u.fxDone = true; emitUse(U, u.d); } }
      else if ((u.fxT -= dt) <= 0) { u.fxT = U.every; emitUse(U, u.d); }
    }
    // what it sounds like while you do it
    if ((u.sndT -= dt) <= 0 && t < 0.96) {
      const k = u.d.use;
      if (k === 'build') { const h = u.snd === 'hammer'; if (!cf(pl, 'quietbuild')) noiseAt(pl, pl.x, pl.y, h ? 230 : 120, 10); Snd.play(u.snd, {x: u.at[0], y: u.at[1], vol: 0.9, rate: 0.95 + Math.random() * 0.1}); u.sndT = h ? 0.3 + Math.random() * 0.16 : u.snd === 'saw' ? 0.66 : u.snd === 'dig' ? 0.62 : u.every || 9; if (h || u.snd === 'saw' || u.snd === 'dig') fx.emit('chips', u.at[0], u.at[1], {z: 6, dir: Math.random() * 6.28, count: [1, 3], colors: u.snd === 'dig' ? ['#6b4a2c', '#8a6a44'] : ['#c9a064', '#8a5a34']}); }
      else if (k === 'eat') { Snd.play('eat', {vol: 1}); u.sndT = 0.3 + Math.random() * 0.12; }
      else if (k === 'drink') { Snd.play('drink', {vol: 1}); u.sndT = 0.42 + Math.random() * 0.1; }
      else if (k === 'bandage' || k === 'patch' || k === 'splint') { Snd.play('wrap', {vol: 1}); u.sndT = 0.5 + Math.random() * 0.1; }
      else if (k === 'tourniquet') { Snd.play('wrap', {vol: 1, rate: 0.8}); u.sndT = 0.3; }
      else if (k === 'dab' || k === 'dress') { Snd.play('dab', {vol: 1}); u.sndT = 0.4 + Math.random() * 0.15; }
      else if (k === 'pluck') { Snd.play('tweeze', {vol: 1}); u.sndT = 0.5 + Math.random() * 0.2; }
      else if (k === 'pull') { Snd.play('gore', {vol: 0.35, rate: 1.3, dur: 0.4}); Snd.play('tweeze', {vol: 0.5, rate: 0.8}); u.sndT = 1.1 + Math.random() * 0.5; senses.hurt(0.18, Math.random() * 6.283); }
      else if (k === 'reset' || k === 'knock') { Snd.play('scrape', {vol: 0.8, rate: 0.8}); u.sndT = 0.9; }
      else if (k === 'wash') { Snd.play('scrub', {vol: 1}); u.sndT = 0.42; }
      else if (k === 'drip') { Snd.play(u.t < 0.5 ? 'jab' : 'uitick', {vol: 0.7}); u.sndT = 0.9; }
      else if (k === 'sniff') { Snd.play('pickup', {vol: 0.7, rate: 1.6}); u.sndT = 9; }
      else if (k === 'aed') { if (!u.on) { u.on = true; Snd.play('dfon', {x: pl.x, y: pl.y, vol: 0.9}); u.sndT = 1.1; } else if (t < 0.6) { Snd.play('dfbeat', {x: pl.x, y: pl.y, vol: 0.8}); u.sndT = 0.5; } else { Snd.play('dfcharge', {x: pl.x, y: pl.y, vol: 1}); u.sndT = 9; } }
      else if (k === 'shock' && u.panel) u.sndT = 9; else if (k === 'shock') { if (!u.on) { u.on = true; Snd.play('dfon', {vol: 0.9}); u.sndT = 0.9; } else { Snd.play('dfcharge', {vol: 1}); u.sndT = 9; } }
      else if (k === 'swallow') { Snd.play('swallow', {vol: 1}); u.sndT = 9; }
      else if (k === 'inject') { if (t < 0.5) u.sndT = u.dur * 0.55 - u.t; else { Snd.play('jab', {vol: 1}); u.sndT = 9; } }
    }
  }
  /** a bottle that has been drunk or poured out is still a bottle */
  function emptied(u) { if (!u.it || u.it.key !== 'bottle') return; const b = window.Inv.make('emptybottle'), I = pl.inv; if (!I.get(u.place) && !I.why(b, u.place) && !I.count('emptybottle')) { I._put(u.place, b); I.ver++; } else if (I.add(b)) dropItem(b); }
  const VIT_NAME = {food: 'hunger', water: 'thirst', hp: 'health'};
  function finishUse() {
    const u = pl.use; pl.use = null; if (u.done) { u.done(); pokeHud(); return; }
    const d = pl === ME ? CH.med(u.d, u.who || pl) : u.d, v = pl.vit, out = [], kept = pl === ME && !!u.it && CH.used(u.d, u.who || pl), spend = () => { if (kept) { pl.inv.ver++; return; } if (u.it.left !== undefined) { u.it.left--; if (u.it.left <= 0) pl.inv.take(u.place); else pl.inv.ver++; } else { pl.inv.take(u.place, 1); emptied(u); } };
    if (u.who || d.fix || d.revive || d.use === 'drip' || d.use === 'bandage') {             // things that work on anybody
      const who = u.who || pl, hx = who.x, hy = who.y;
      if (d.revive && !d.odds) { joltOf(who, true); treat(who, d, null); pokeHud(); return; }          // (an enemy medic: he knows his machine)
      if (d.odds) { if (reviveNot(who, d, u.it) !== null) { Snd.play('uideny'); return; } feedCell(u.it, pl.inv, 0.5); u.it.cell = null; pl.inv.ver++; const ok = Math.random() < d.odds; joltOf(who, ok); if (NET.role) NET.did('jo', who.nid); Snd.play(ok ? 'dfgood' : 'dfbad', {vol: 0.9, delay: 0.35}); if (ok) treat(who, d, null); pokeHud(); return; }
      treat(who, d, u.part); if (u.it && !d.keep) spend(); else if (u.it) pl.inv.ver++;
      if (d.use === 'reset' || d.use === 'knock') { Snd.play('bonebreak', {x: hx, y: hy, vol: 1, rate: 1.2}); as(who, () => { senses.hurt(0.6, Math.random() * 6.283); shake(0.25); }); }
      else if (d.use !== 'pull' && d.use !== 'wash') fx.emit('heal', hx, hy, {z: 12});
      pokeHud(); return;
    }
    for (const [k, val] of Object.entries(d.eff)) {
      if (k in VIT_NAME) { const b = v[k]; v[k] = Math.max(0, Math.min(100, v[k] + val)); out.push(VIT_NAME[k] + ' +' + Math.round(v[k] - b)); }
      else if (k === 'regen') { pl.regen = Math.max(pl.regen, val); out.push('healing for ' + val + 's'); }
      else if (k === 'rush') { pl.rush = val; out.push('rush ' + val + 's'); }
      else if (k === 'pain') { pl.pain = Math.max(pl.pain, val); out.push('pain dulled'); }
      else if (k === 'anti' || k === 'fung' || k === 'regrow') pl[k] = Math.max(pl[k], val);
    } homeMade(pl, d); if ((MOD.on('starving') || cf(pl, 'eatheal')) && d.eff.food > 0) { pl.vit.hp = Math.min(100, pl.vit.hp + d.eff.food * 0.5); for (const p of HP.PARTS) pl.body[p].hp = Math.min(100, pl.body[p].hp + d.eff.food * 0.4); }
    spend();
    if (d.eff.hp || d.eff.regen) { const [x, y] = usePoint(u.U); fx.emit('heal', x, y, {z: 12}); }
    if (d.use === 'drink' || d.use === 'eat') Snd.play('drink', {vol: 0.8, rate: 0.85});
    pokeHud();
  }
  /** what a modifier does to somebody by himself (mods.js) */
  function modBody(dt) {
    const k = MOD.key, v = pl.vit; if (pl.brain || pl.safeT > 0) return;
    if (k === 'berserk' || k === 'moon') { const n = pl.life.kills, d = pl.modK === undefined ? 0 : n - pl.modK; pl.modK = n; if (k === 'berserk') { v.hp = Math.max(0, v.hp - dt * 0.38); if (v.hp <= 0) pl.cause = 'berserk'; if (d > 0) { v.hp = Math.min(100, v.hp + 7 * d); if (pl === ME) fx.emit('heal', pl.x, pl.y, {z: 12}); } } else if (d > 0 && MOD.red && pl === ME) ME.run.red = (ME.run.red || 0) + d; }
    if (k === 'badmed') { let open = 0; for (const p of HP.PARTS) { const b = pl.body[p]; if (b.bleed > 0) { b.bleed = Math.max(0, b.bleed - dt * 0.035); open = 1; } if (b.art > 0) { b.art = Math.max(0, b.art - dt * 0.012); open = 1; } if (b.hp < 100) b.hp = Math.min(100, b.hp + dt * 0.5); if (b.inf > 0) b.inf = Math.max(0, b.inf - dt * 0.004); } if (!open && v.hp > 0) v.hp = Math.min(100, v.hp + dt * 0.22); }
  }
  function updateVitals(dt) {
    if (pl.down && pl.down.dead) return;
    // out cold: whatever gets at you meanwhile does a fraction of what it would (unless somebody is finishing you off)
    if (pl.koCd > 0) pl.koCd -= dt; if (pl.down && pl.down.ko && !pl.brain) { if (pl.spared && pl.vit.hp < pl.spared) pl.vit.hp += (pl.spared - pl.vit.hp) * 0.8; pl.spared = pl.vit.hp; } else pl.spared = 0;
    pl.life.t += dt; pl.safeT = Math.max(0, pl.safeT - dt); pl.hitGrace = Math.max(0, pl.hitGrace - dt); if (!pl.down) pl.downCd = Math.max(0, pl.downCd - dt);
    // sprinting on a badly sprained ankle: sooner or later it folds
    if (pl.wasSprint && !pl.down && Math.max(HP.hurts(pl, 'legL'), HP.hurts(pl, 'legR')) > 0.55 && Math.random() < dt * 0.3) { const v = Math.hypot(pl.vx, pl.vy) || 1; knockDown(pl.vx / v, pl.vy / v, 0.6); }
    updateSick(dt); if (pl.down && pl.down.dead) return; const me = pl, tk = HP.tough(pl) * (MOD.key ? pl.brain ? MOD.v.foe : MOD.v.you : 1); if (MOD.key) modBody(dt); if (pl.hpWas !== undefined) { const d = pl.hpWas - pl.vit.hp; if (d > 0.4) { const tc = tk * CH.take(pl, d * tk); if (tc !== 1) pl.vit.hp = Math.max(0, Math.min(100, pl.vit.hp + d * (1 - tc))); } } if (HP.on(pl, 'lastwind')) pl.vit.hp = Math.max(1, pl.vit.hp);
    const cause = HP.update(pl, dt, {needs: pl === ME, slow: perkOf(pl) === 'easy' ? 0.6 : 1, bleed: cv(pl).bleed, food: cv(pl).food, water: cv(pl).water, clean: p => 1 - guardOn(p, 'dirt', me), sprinting: pl.wasSprint && Math.hypot(pl.vx, pl.vy) > M.walk * 0.7});
    if (pl.bleeding > 0 && Math.random() < dt * pl.bleeding * 4) gore.drip(pl.x, pl.y, 6 + Math.random() * 14);
    body = HP.effects(pl); if (cf(pl, 'nolimp')) { body.limp = 0; body.speed = Math.max(body.speed, 0.96); body.sprint = Math.max(body.sprint, 0.96); } if (MOD.v.run !== 1 && !pl.brain) { body.speed *= MOD.v.run; } if (sky.on.length || MOD.key === 'winter' || pl.chill > 0 || pl.soak > 0) skyBody(dt); if (pl.gritT > 0) { pl.gritT -= dt; body.shake += 0.02; }
    if (pl.vit.hp <= 0 && HP.on(pl, 'lastwind')) pl.vit.hp = 1; pl.hpWas = pl.vit.hp; if (pl.vit.hp <= 0 && !(pl === ME && CH.notYet())) die(cause || pl.cause || 'bled');
  }
  /** the hand slot and its hints fade away when nothing happens for a while; anything you do brings them back */
  /** what you hold and what's in the second slot change places */
  function swapHands() {
    if (pl.down || pl.lug || pl.nade || pl.shove || !pl.inv.hand && !pl.inv.second[0]) return false; if (pl.use) cancelUse(); if (gun.act) cancelGunAct(); gun.trig = gun.ads = false; if (melee.m.L || melee.m.R) { melee.release(); melee.unguard(); } pl.throwT = -1;
    pl.inv.swap(pl === ME && cf(pl, 'third')); if (pl === ME) CH.did('swap'); Snd.play('uiplace', {vol: 0.9}); const h = pl.inv.hand; if (h) grabSound(h); pokeHud(); return true;
  }
  function pokeHud() { pl.hudT = performance.now() / 1000; }

  function startingLoadout() {
    const inv = pl.inv = new window.Inv.Inventory(), I = window.Inv;
    for (const p of ['head', 'torso', 'legs']) inv.wear[p] = I.make('carrier_' + p);
    inv.wear.back = I.make('hikingpack');
    inv.hand = I.make('g17');
    inv.pockets[0] = I.make('bandage', 2); inv.pockets[1] = I.make('matches'); inv.pockets[2] = I.make('flashlight');
    const pack = inv.wear.back.slots;
    pack[0] = I.make('coconut', 3); pack[1] = I.make('beans', 2); pack[2] = I.make('bottle'); pack[3] = I.make('tape');
    pack[4] = I.make('scrap', 6); pack[5] = I.make('rope'); pack[6] = I.make('energybar', 3); pack[7] = I.make('soda', 2);
    pack[8] = I.make('syringe', 2); pack[9] = I.make('pills'); pack[10] = I.make('battery'); pack[11] = I.make('battery');
    pack[11].charge = 0.12;                           // one nearly flat, to see the flicker
    const vest = inv.wear.torso.slots, m3 = I.make('g17mag'); m3.rounds = 8;
    vest[0] = I.make('ammo9', 34); vest[1] = I.make('g17mag'); vest[2] = I.make('g17mag'); vest[3] = m3;
    inv.ver++;
  }
  // ---- close quarters: a map with starting places of its own (MAP.starts). Everybody gets something else to fight with every time, and starts as far from the others as there's room
  const LOADS = {guns: [['mp5', 'uzi', 'vector', 'mac10', 'thompson'], ['m16', 'ak47', 'bren2', 'aug', 'fal', 'garand'], ['mossberg', 'benelli', 'remington', 'aa12', 'doublebarrel']], side: ['g17', 'beretta', 'colt', 'deagle', 'magnum'], blade: ['knife', 'knife', 'machete', 'hammer', 'bat', 'fireaxe', 'katana'], wear: ['carrier', 'swat', 'rig', 'soft', 'flak', 'riot', 'recon', 'desert', 'gunner', 'heavy', 'medic'], back: ['daypack', 'assaultpack', 'slingbag', 'drawbag'], bag: ['grenade', 'flashbang', 'smoke', 'impact', 'molotov']};
  function randomLoadout() {
    const I = window.Inv, old = pl.inv, inv = new I.Inventory(), R = Math.random, pick = L => L[(R() * L.length) | 0], put = (k, n = 1) => { const d = I.DEFS[k]; if (d) inv.add(I.make(k, Math.min(n, d.stack || 1))); }, feed = (k, n) => { const G = GN.DEFS[k]; if (G.mag) for (let i = 0; i < n; i++) put(G.mag); if (G.speedloader) for (let i = 0; i < n; i++) put(G.speedloader); if (!G.mag && !G.speedloader) for (let i = 0; i < 2; i++) put(G.ammo, 99); };
    if (gun.act) cancelGunAct(); pl.nade = null; const set = pick(LOADS.wear); for (const p of ['head', 'torso', 'legs']) if (I.DEFS[set + '_' + p]) inv.wear[p] = I.make(set + '_' + p); inv.wear.back = I.make(pick(LOADS.back)); if (R() < 0.3 && !(inv.wear.head && I.DEFS[inv.wear.head.key].covers)) inv.wear.face = I.make(pick(['bandana', 'balaclava', 'skullmask', 'sunglasses']));
    let g = ''; for (let q = 0; q < 9 && (!g || old && old.kitGun === g); q++) g = pick(pick(LOADS.guns)); inv.kitGun = g; const s = pick(LOADS.side), r = R(); inv.hand = I.make(g); AC.dress(inv.hand, r < 0.25 ? 0 : r < 0.6 ? 1 : r < 0.88 ? 2 : 3, R, ['thermal']); feed(g, GN.DEFS[g].feed === 'clip' ? 5 : 3); const b = pick(LOADS.bag); put(b, 2); put(pick(LOADS.bag.filter(q => q !== b))); put('bandage', 3); put('tourniquet'); put('syringe');
    put(s); feed(s, 1); put(pick(LOADS.blade)); if (R() < 0.4) put('splint'); if (R() < 0.4) put('salts');
    inv.ver = (old && old.ver || 0) + 1; pl.inv = inv; pokeHud();
  }
  /** a new world, or you came into one for the first time: nothing of what was before comes along. Well, clean, and with what everybody starts with (in close quarters: something else every time) */
  function roundStart() {
    if (gv && gv.q && GM && !GM.on && NET.role !== 'client') gv.state(null); lifeAgain();
    as(ME, () => { const v = pl.inv ? pl.inv.ver : 0; if (gun.act) cancelGunAct(); if (pl.use) cancelUse(); if (pl.lug) pl.lug = null; reborn(); if (MAP.starts) randomLoadout(); else if (stdV && stdV.q || STD && (STD.on || STD.want || MAP.homeAt)) pl.inv = window.StdWorld.kit(window.Inv); else startingLoadout(); pl.inv.ver = Math.max(pl.inv.ver, v) + 1; cleanSkin(pl); if (NET.role) NET.paint(pl, ['new']); }); chKit = true; chT = 0; CH.clear();
  }
  /** of a map's own starting places the one furthest from everybody who's alive, and not beside a zombie */
  function farStart() {
    const L = folk.filter(w => w !== ME && !(w.down && w.down.dead)); let best = null, bs = -1e9; for (const [tx, ty] of MAP.starts) { const x = tx * TILE + 8, y = ty * TILE + 8; let d = L.length ? 1e9 : 0; for (const w of L) d = Math.min(d, Math.hypot(w.x - x, w.y - y)); for (let i = 0; i < horde.count; i++) if (horde.alive[i] && Math.abs(horde.x[i] - x) + Math.abs(horde.y[i] - y) < 130) { d -= 150; break; } d += Math.random() * 50; if (d > bs) { bs = d; best = [x, y]; } } return best;
  }
  /** test: swap the gun in your hand for another, with what it's fed from: three spare magazines (four clips for
   *  the Garand, two speedloaders for the revolver) and loose rounds (two boxes for the guns loaded a round at a
   *  time). The gun you held goes away with its spares (and its rounds, unless the new gun shares them). */
  function giveGun(key) {
    const I = window.Inv, inv = pl.inv, d = I.DEFS[key], G = GN.DEFS[key];
    if (!d) return;
    // an attachment (or a bigger magazine): onto the gun in your hand if it goes there, otherwise into your bag
    if (d.att || d.shell || d.mag && d.mag.for) {
      const it = I.make(key, d.shell ? d.stack : 1), h = inv.hand, hd = h && I.DEFS[h.key]; let old = it;
      if (hd && hd.gun && d.att && !AC.why(h, key)) { old = AC.fit(h, it); Snd.play('uiplace', {vol: 1}); } else if (hd && hd.gun && d.mag && I.magIs(it, hd.magKey) && !gun.act) { old = h.mag; h.mag = it; Snd.play('uiplace', {vol: 1}); }
      if (old && inv.add(old)) dropItem(old); inv.ver++; pokeHud(); return;
    }
    if (!G && !d.melee) { if (gun.act) cancelGunAct(); pl.nade = null; const was = inv.hand; inv.hand = null; if (was && was.key !== key && inv.add(was)) dropItem(was); inv.hand = I.make(key, d.stack || 1); inv.ver++; pokeHud(); return; }
    const old = inv.hand, OG = old && gunOf(old);
    if (OG) {
      for (const c of inv.containers()) c.slots.forEach((it, i) => {
        if (it && (I.magIs(it, OG.mag, true) || it.key === OG.speedloader || ((!G || OG.cal !== G.cal) && it.key === OG.ammo))) c.slots[i] = null;
      });
      inv.hand = null;
    } else if (meleeOf(old)) inv.hand = null;
    if (gun.act) cancelGunAct();
    const prev = inv.hand; inv.hand = I.make(key);
    if (prev && inv.add(prev)) dropItem(prev);
    if (!G) { inv.ver++; pokeHud(); return; }
    let dropped = 0, what = '';
    const put = it => { if (inv.add(it)) { dropItem(it); dropped++; } };
    if (G.mag) {
      const n = G.feed === 'clip' ? 4 : 3;
      for (let k = 0; k < n; k++) put(I.make(G.mag));
      what = n + (G.feed === 'clip' ? ' clips' : G.mag.includes('drum') ? ' spare drums' : ' spare mags');
    }
    if (G.speedloader) { for (let k = 0; k < 2; k++) put(I.make(G.speedloader)); what = '2 speedloaders'; }
    if (G.feed === 'shells') { for (const k of BM.SHELLS) put(I.make(k, k === 'shellhe' ? 6 : 3)); inv.ver++; pokeHud(); return; }
    const stack = I.DEFS[G.ammo].stack;
    put(I.make(G.ammo, stack));
    if (!G.mag) put(I.make(G.ammo, stack));
    inv.ver++; pokeHud();
  }
  /** loot scattered around the start so there is something to pick up */
  function scatterLoot() {
    items.length = 0;
    const I = window.Inv, list = [['machete'], ['beretta'], ['torch'], ['coconut', 2], ['daypack'], ['ammo9', 16], ['remington'], ['shells12', 12], ['beans'], ['bandage', 3], ['bottle'], ['energybar', 2], ['battery'], ['suppistol'], ['reddot'], ['light'], ['choke'], ['holo'], ['antiseptic'], ['tweezers'], ['antibiotics'], ['tourniquet'], ['molotov', 2],
      ...['riot', 'bamboo', 'sports'].flatMap(id => ['head', 'torso', 'legs'].map(p => [id + '_' + p]))];
    list.push(['buildhammer'], ['planks', 12], ['planks', 12], ['nails', 60], ['scrap', 8], ['wire', 5], ['rope', 2], ['cloth', 10]); let k = 0;
    for (const [key, n] of list) {
      for (let tries = 0; tries < 40; tries++) {
        const a = k * 2.399 + tries * 0.7, r = 34 + (k % 5) * 11 + tries * 2;
        const x = pl.x + Math.cos(a) * r, y = pl.y + Math.sin(a) * r * 0.75;
        if (solidAt(x, y) || solidAt(x - 6, y) || solidAt(x + 6, y) || solidAt(x, y - 6)) continue;
        spawnItem(I.make(key, n || 1), x, y); break;
      }
      k++;
    }
  }

  // ---------------------------------------------------------------- player
  function updatePlayer(dt) {
    let ix = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    let iy = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
    const Dr = pl.drive; if (fly && !Dr) ix = iy = 0; if (Dr) { ix = Dr.x; iy = Dr.y; } else if (touchVec) { ix = touchVec[0]; iy = touchVec[1]; }
    const il = Math.hypot(ix, iy);
    if (il > 0) { ix /= il; iy /= il; }
    const has = il > 0 && !(pl.caught > 0);
    // aim: always toward the mouse (touch: toward where you walk)
    if (Dr) { const dx = Dr.tx - pl.x, dy = Dr.ty - pl.y, l = Math.hypot(dx, dy); if (l > 2) { pl.ax = dx / l; pl.ay = dy / l; } }
    else if (mouse.inside && !touchVec) {
      const wx = camLeft() + mouse.x, wy = camTop() + mouse.y, dx = wx - pl.x, dy = wy - (pl.y - 14), l = Math.hypot(dx, dy);
      if (l > 2) { pl.ax = dx / l; pl.ay = dy / l; }
    } else if (has) { pl.ax = ix; pl.ay = iy; }
    const mm = has ? M.mode(ix, iy, pl.ax, pl.ay) : 0;
    pl.moveMode = mm;
    if (pl.shove) { pl.ax = Math.cos(pl.shove.a); pl.ay = Math.sin(pl.shove.a); }
    else if (melee.m.act && melee.m.act.kind === 'swing' && melee.m.act.t < melee.m.act.live) { pl.ax = Math.cos(melee.m.act.a); pl.ay = Math.sin(melee.m.act.a); }
    melee.step(dt);
    if (pl.mireT > 0) pl.mireT -= cf(pl, 'slip') ? dt * 2.5 : dt; if (!pl.aloft && wetAt(pl.x, pl.y)) { if (!(pl.mireT > 0.1) || pl.mireK > WADE) pl.mireK = WADE; pl.mireT = Math.max(pl.mireT || 0, 0.1); if (pl.fire) pl.fire = 0; bloodySteps = 0; }
    pl.stagger = Math.max(0, pl.stagger - dt);                // just been hit: no sprinting off
    let sprint = has && mm === 0 && pl.stagger <= 0 && !pl.lug && !(pl.mireT > 0) && (Dr ? Dr.sprint : keys.has('shift') || (touchVec && touchVec[2])) && !(gunOf(pl.inv.hand) && (gun.ads || gun.noSprint > 0 || gun.trig));
    if (melee.busy()) sprint = false;
    if (sprint && pl.use) cancelUse();
    pl.shoveCd = Math.max(0, pl.shoveCd - dt);
    let speed = Math.hypot(pl.vx, pl.vy);
    const ux = speed ? pl.vx / speed : 0, uy = speed ? pl.vy / speed : 0;

    if (pl.shove) { sprint = false; stepShove(dt); }
    else if (pl.state === 'skid') {
      pl.skidT += dt;
      if (has && ix * ux + iy * uy > 0.3) { pl.state = 'move'; }
      else {
        const ns = Math.max(0, speed - M.skidDecel * dt);
        if (ns < 14) {
          pl.vx = pl.vy = 0;
          if (has) { pl.state = 'turn'; pl.stateT = M.turnTime; }
          else { pl.state = 'idle'; pl.idleT = 0; fx.emit('stop', pl.x, pl.y, {count: [4, 6], colors: groundDust(pl.x, pl.y) || undefined}); }
        } else { pl.vx = ux * ns; pl.vy = uy * ns; }
        pl.emitT -= dt; pl.markT -= dt;
        if (pl.emitT <= 0) {
          pl.emitT = 0.028;
          const [fx0, fy0] = feet(pl.x, pl.y, pl.face, Math.random() < .5 ? 0 : 1);
          fx.emit('skid', fx0 + ux * 5, fy0, {dir: Math.atan2(uy, ux), colors: groundDust(fx0, fy0) || undefined});
        }
        if (pl.markT <= 0) { pl.markT = 0.022; for (const w of [0, 1]) { const [mx, my] = feet(pl.x, pl.y, pl.face, w); fx.emit('skidmark', mx, my); } }
      }
    } else if (pl.state === 'turn') {
      pl.stateT -= dt;
      if (pl.stateT <= 0) {
        if (has) {
          const kick = M.pushSpeed * M.speedMult(mm);
          pl.vx = ix * kick; pl.vy = iy * kick; pl.state = 'move';
          fx.emit('pushoff', pl.x - ix * 4, pl.y - iy * 2, {dir: Math.atan2(-iy, -ix), colors: groundDust(pl.x, pl.y) || undefined});
          fx.emit('debris', pl.x - ix * 4, pl.y, {dir: Math.atan2(-iy, -ix)});
          shake(0.1);
        } else { pl.state = 'idle'; pl.idleT = 0; }
      }
    } else if (has) {
      if (speed > M.skidMin && ix * ux + iy * uy < M.skidDot) {
        pl.state = 'skid'; pl.skidT = 0; pl.emitT = 0; pl.markT = 0; pl.skidReverse = true; pl.skidV0 = speed; Snd.play('scuff', {vol: 0.9});
        fx.emit('stop', pl.x + ux * 6, pl.y, {count: [3, 5], colors: groundDust(pl.x, pl.y) || undefined});
        shake(0.14);
      } else {
        if (sprint && !pl.wasSprint && speed < M.walk + 12) {
          fx.emit('pushoff', pl.x - ix * 4, pl.y - iy * 2, {count: [5, 8], dir: Math.atan2(-iy, -ix), colors: groundDust(pl.x, pl.y) || undefined});
          shake(0.05);
        }
        const G0 = gunOf(pl.inv.hand), adsMul = G0 ? 1 - (1 - G0.ads.move) * gun.adsK : 1;
        // a bad leg: slower, and slower still on the step that lands on it
        const limp = body.limp > 0.04 ? 1 - body.limp * 0.5 * Math.max(0, body.side * Math.sin(pl.phase * Math.PI * 2)) : 1;
        const target = (sprint ? M.run * body.sprint * (perkOf(pl) === 'runner' ? 1.08 : 1) * cv(pl).run : M.walk * M.speedMult(mm)) * cv(pl).speed * body.speed * limp * pl.speedMul * (pl.lug && !cf(pl, 'carry') ? 0.66 : 1) * (pl.mireT > 0 ? pl.mireK : 1) * (pl.use && !(cf(pl, 'walkheal') && pl.use.U.pose !== undefined && pl.use.d.use !== 'build') ? 0.6 : 1) * (pl.rush > 0 ? 1.15 : 1) * adsMul * melee.speed();
        const accel = (sprint || speed > M.walk + 6) ? M.accelRun : M.accelWalk;
        let dvx = ix * target - pl.vx, dvy = iy * target - pl.vy;
        const dl = Math.hypot(dvx, dvy), mx = accel * dt;
        if (dl > mx) { dvx *= mx / dl; dvy *= mx / dl; }
        pl.vx += dvx; pl.vy += dvy; pl.state = 'move';
      }
    } else {
      if (pl.state === 'move' && speed > M.skidMin) {
        pl.state = 'skid'; pl.skidT = 0; pl.emitT = 0; pl.markT = 0; pl.skidReverse = false; shake(0.06); Snd.play('scuff', {vol: 0.6});
      } else if (speed > 0) {
        const ns = Math.max(0, speed - (speed > M.walk + 8 ? M.runFriction : M.friction) * dt);
        pl.vx = ux * ns; pl.vy = uy * ns;
        if (ns === 0) { pl.state = 'idle'; pl.idleT = 0; }
      } else if (pl.state !== 'idle') { pl.state = 'idle'; pl.idleT = 0; }
    }
    pl.wasSprint = sprint;

    speed = Math.hypot(pl.vx, pl.vy);
    { const v = gale ? windAt(pl.x, pl.y) : 0, to = speed < 8 ? Math.sign(v) * Math.max(0, Math.abs(v) - 15) : v; pl.blown = Math.abs(to - (pl.blown || 0)) < 0.05 ? to : (pl.blown || 0) + (to - (pl.blown || 0)) * (1 - Math.exp(-dt * 5)); }      // (standing still you hold out against all but the gusts)
    const hit = move(pl, (pl.vx + melee.m.push[0] + pl.blown) * dt, (pl.vy + melee.m.push[1]) * dt);
    pl.bumpCd = Math.max(0, (pl.bumpCd || 0) - dt);
    if (hit.hitX || hit.hitY) {
      // a bump needs a real impact: fast *into* the wall (not sliding along it), not already touching it, and
      // not again right away. Holding a key against a wall does nothing.
      const into = Math.max(hit.hitX ? Math.abs(pl.vx) : 0, hit.hitY ? Math.abs(pl.vy) : 0);
      const fresh = (hit.hitX && !pl.touchX) || (hit.hitY && !pl.touchY);
      if (into > 95 && fresh && pl.bumpCd <= 0) {
        const nx = hit.hitX ? -Math.sign(pl.vx) : 0, ny = hit.hitY ? -Math.sign(pl.vy) : 0;
        fx.emit('bump', pl.x - nx * 6, pl.y - 10 - ny * 2, {dir: Math.atan2(ny, nx)});
        shake(0.22); pl.bumpCd = 0.35; Snd.play('shovehit', {vol: 0.6, rate: 0.9});
        if (!pl.shove && into > 118 && Math.random() < 0.12) sprainPlayer(Math.random() < 0.5 ? 'armL' : 'armR', 0.35);
      }
      if (hit.hitX) pl.vx = 0;
      if (hit.hitY) pl.vy = 0;
    }
    pl.touchX = !!hit.hitX; pl.touchY = !!hit.hitY;

    // facing = where you aim; animation from movement
    pl.face = M.dirOf(pl.ax, pl.ay);
    speed = Math.hypot(pl.vx, pl.vy);
    let anim = 'idle', frame = 0;
    if (pl.state === 'skid') { anim = 'skid'; frame = Math.floor(pl.skidT * 18) % 2; }
    else if (pl.state === 'turn') { anim = 'skid'; frame = 1; }
    else if (pl.state === 'move' && speed > 3) {
      const vm = M.mode(pl.vx / speed, pl.vy / speed, pl.ax, pl.ay);
      const running = speed > (M.walk + M.run) / 2;
      anim = running ? 'run' : vm === 2 ? 'back' : 'walk';
      pl.phase += speed * dt * (melee.charge() >= 0 ? 1.5 : 1) / (running ? M.strideRun : anim === 'back' ? M.strideBack : M.strideWalk);
      const n = S.seq[anim][1];
      frame = Math.floor(pl.phase * n) % n;
      const contact = running ? (frame === 0 || frame === 3) : (frame === 0 || frame === 4);
      const col = S.seq[anim][0] + frame;
      if (contact && col !== pl.lastCol) {
        const [x, y] = feet(pl.x, pl.y, pl.face, frame === 0 ? 0 : 1);
        const cols = groundDust(x, y) || undefined;
        if (running) { fx.emit('rundust', x, y, {dir: Math.atan2(-pl.vy, -pl.vx), colors: cols}); if (Math.random() < .5) fx.emit('debris', x, y, {dir: Math.atan2(-pl.vy, -pl.vx)}); }
        else fx.emit('dust', x, y, {colors: cols});
      }
      pl.lastCol = col; pl.idleT = 0;
    } else {
      pl.idleT += dt;
      frame = Math.floor(pl.idleT * 2.2) % 4;
      pl.blinkT -= dt;
      if (pl.blinkT <= 0) { pl.blinkOn = 0.13; pl.blinkT = 2 + Math.random() * 3.5; }
      if (pl.blinkOn > 0) { pl.blinkOn -= dt; anim = 'blink'; frame = 0; } if (Math.abs(pl.blown) > 7) { anim = 'skid'; frame = 1; }      // feet dug in
    }
    if (pl.use) {
      const U = pl.use.U, kind = U.pose, t = pl.use.t / pl.use.dur;
      const uf = U.at !== undefined ? (t < U.at ? 0 : 1) : Math.floor(pl.use.t * U.rate) % 2;
      if (anim === 'walk' || anim === 'back') { anim = kind + 'w'; frame = anim === 'back' ? (8 - frame) % 8 : frame; if (U.at !== undefined) frame = (frame & ~2) | (uf << 1); }
      else { anim = kind; frame = uf; }
    }
    if (!pl.use && !pl.shove && gunOf(pl.inv.hand)) {
      // with a gun: arms out holding it (aim), or working at the chest while reloading / checking the magazine
      const walking = anim === 'walk' || anim === 'back', back = anim === 'back';
      if (gun.act && anim !== 'run') { anim = walking ? 'wrapw' : 'wrap'; frame = walking ? (back ? (8 - frame) % 8 : frame) : 0; }
      else if (gun.raise > 0.5 && !pl.lug && anim !== 'run' && anim !== 'skid') { anim = walking ? 'aimw' : 'aim'; frame = walking ? (back ? (8 - frame) % 8 : frame) : 0; }
    }
    if (!pl.use && !pl.shove) { const A = melee.anim(anim, frame); if (A) { anim = A[0]; frame = A[1]; } }
    if (!pl.shove && pl.nade) { const w = anim === 'walk' || anim === 'back' || anim === 'run'; anim = w ? 'c1w' : 'c1'; frame = w ? frame % 8 : 0; }
    else if (!pl.shove && pl.toss > 0) { anim = 'm1'; frame = pl.toss > 0.18 ? 1 : pl.toss > 0.08 ? 2 : 3; }
    if (pl.shove && pl.shove.kick) { const t = pl.shove.t; anim = 'kick'; frame = t < KICK.wind ? 0 : t < 0.24 ? 1 : t < 0.36 ? 2 : 3; }
    else if (pl.shove) { const t = pl.shove.t; anim = 'shove'; frame = t < SHOVE.wind ? 0 : t < 0.2 ? 1 : t < 0.33 ? 2 : 3; }
    pl.limpY = body.limp > 0.12 && pl.state === 'move' && body.side * Math.sin(pl.phase * Math.PI * 2) > 0.35 ? 1 : 0;
    pl.anim = anim; pl.frame = frame;
    updateIndicators(dt, speed);
  }

  let worldFrame = () => {};
  // ---------------------------------------------------------------- a run: what you did in it (tally.js), and its end, when nobody is left (endscreen.js). On a server the server says when (host.js)
  const BEST = 'tikiBest';
  /** one of your bullets found somebody: at most once for every shot */
  function struck(i) { const r = ME.run; if (shotHit !== r.shots && r.hits < r.shots) { shotHit = r.shots; r.hits++; } if (i >= 0 && horde.kind[i] === 1) hurtGiant.set(horde.uid[i], performance.now()); if (i >= 0 && kans.lastHit && kans.lastHit[0] === horde.uid[i]) { r.boss = (r.boss || 0) + kans.lastHit[1] * 10; kans.lastHit = null; } }
  function fell(i) { const k = horde.kind[i]; if (k === 1) { const t = hurtGiant.get(horde.uid[i]); if (t && performance.now() - t < 60000) ME.run.giants++; hurtGiant.delete(horde.uid[i]); } else if (k > 1) toughFell++; }
  /** Points come in while you play: for what the run is worth so far. What the end adds to that comes at the end */
  let chPaid = 0, chPayT = 0; function chPay(dt) { if (!TRT || (chPayT -= dt) > 0) return; chPayT = 4; if (!TRT.MODES[chMode()] || HOSTING || ends && ends.on) return; const n = TLY.honor(ME.run, '').n / TRT.Purse.PER; if (n > chPaid) { TRT.Purse.add((n - chPaid) * (cf(ME, 'learn') ? 1.25 : 1)); chPaid = n; } }
  function newRun() { chPaid = 0; if (!TLY) return; ME.run = TLY.fresh(); shotHit = 0; killsWas = ME.life.kills; toughFell = 0; hurtGiant.clear(); runSaid = ''; runT = 0; solo.reset(); if (ends) ends.close(); }
  const UL = window.Unlocks || {all: () => 0, left: () => 0, earn() {}, has: () => true}, honorNow = () => UL.all(), honorUp = n => UL.earn(n), bestOwn = () => { try { const L = JSON.parse(localStorage.getItem(BEST) || '[]'); return Array.isArray(L) ? L : []; } catch (e) { return []; } };
  const placeNow = () => MAP.kind !== 'city' ? 'Practice field' : MAP.name || 'City';
  function tallyStep(dt) {
    if (ME.undead) { killsWas = ME.life.kills; if (!ends || !ends.on) return; ends.update(dt, !!(mm && mm.on)); return; }
    if (!TLY || mm && mm.covers && mm.first) return; chPay(dt); const r = ME.run, k = ME.life.kills; if (k > killsWas) { r.kills += k - killsWas; r.tough += Math.min(k - killsWas, toughFell); } killsWas = k; toughFell = 0; const hp = ME.vit.hp; if (hp < hpWas) r.hurt += hpWas - hp; hpWas = hp; if (!gone()) r.t += dt;
    if (NET.role === 'client') { if ((runT -= dt) <= 0) { runT = gone() ? 0.7 : gv && gv.q ? 1.2 : 5; const L = TLY.pack(r), s = L.join() + ' ' + honorNow(); if (s !== runSaid) { runSaid = s; NET.toServer(['ty', L, honorNow()]); } } }
    else if (!NET.role) {
      const what = solo.step(dt, [{key: 'me', id: ME.id, name: pref.name.trim() || 'You', dead: GM && GM.on ? GM.isOut(ME) : gone(), got: r, honor: honorNow()}, ...living().filter(w => w.team === ME.team).map(w => ({key: w.id, id: w.id, name: w.name || 'Player', dead: false, got: null}))]);
      if (what === 'over') { solo.left = 1e9; const q = solo.over.rows.find(p => p.id === ME.id), s = TLY.unpack(q.r); if (s.kills || s.t >= 30) try { localStorage.setItem(BEST, JSON.stringify(TLY.intoBest(bestOwn(), {score: q.score, grade: q.grade, kills: s.kills, t: s.t, place: placeNow(), at: Date.now()}))); } catch (e) { /* storage may be off */ } runEnds(solo.over); } else if (what === 'again') newRun();
    }
    if (ends && ends.on) ends.update(dt, !!(mm && mm.on));
  }
  let bestHere = null, likedMe = 0;
  /** it's over: the Honor is yours at once, whatever you do next */
  function runEnds(q, best) {
    const id = NET.role ? NET.id : ME.id, mine = q.rows.find(p => p.id === id); bestHere = best || null; likedMe = 0; if (mine) { const base = mine.honor; if (cf(ME, 'honor')) mine.honor = Math.round(base * 1.15); honorUp(mine.honor); if (TRT && TRT.MODES[chMode()]) { const n = Math.max(0, base / TRT.Purse.PER - chPaid), k = cf(ME, 'learn') ? 1.25 : 1; TRT.Purse.add(n * k); mine.points = Math.round((chPaid + n) * k * 10) / 10; } chPaid = 0; } if (!window.EndScreen) return; if (fly) setFly(false);
    if (!ends) ends = window.EndScreen.create(screenEl, {sheet: id => { const w = id === (NET.role ? NET.id : ME.id) ? ME : folk.find(p => p.nid === id); if (!w) return null; const L = composeLook({wear: w.inv && w.inv.wear || {}}, w.look || {}); return L ? L.c : null; }, snd: k => { const q = {wallslam: ['wallslam', 0.9, 0.8], woodcrack: ['woodcrack', 0.8, 0.7], laugh: [(Snd.sets.zombieidle || ['wallslam'])[2] || 'wallslam', 1.2, 0.5], slide: ['throwit', 0.8, 0.7], mark: ['uipick', 0.7, 1], tick: ['uitick', 0.7, 1], sum: ['uiopen', 0.8, 1.2], dig: ['boomdirt', 0.4, 1.1]}[k] || [k, 0.7, 1]; Snd.play(q[0], {vol: q[1], rate: q[2], cls: 'over'}); }, music: window.Music || null, view: () => [VW, VH, scale], sprites: S, zombies: ZOMB, props: window.PROPS, propImg: img(window.PROPS.img), place: placeNow, total: () => UL.left(), alone: () => !NET.role,
      figure(c, i) { const w = i === (NET.role ? NET.id : ME.id) ? null : folk.find(p => p.nid === i), s = stillOf(w && w.look ? {...pref, ...w.look} : pref); if (s) c.getContext('2d').drawImage(s, 4, 1, 24, 34, 0, 0, 24, 34); },
      best: () => bestHere ? {t: 'Best here', cols: ['Name', 'Kills', 'Alive', 'Grade'], rows: bestHere.map(p => ({...p, me: p.name === NET.name, note: ''}))} : {t: 'Your best runs', cols: ['Place', 'Kills', 'Alive', 'Grade'], rows: bestOwn().map(p => ({...p, name: String(p.place || ''), note: p.at ? new Date(p.at).toLocaleDateString() : ''}))},
      like: i => NET.toServer(['yo', i]), ready: () => { if (NET.role) NET.toServer(['rdy']); else if (GM && GM.on) { ends.close(); GM.stop(); newGame(); } else if (STD && STD.on) { ends.close(); if (!soloChoose(() => ends.open(q, id))) newGame(); } else { newRun(); respawn(); } }, leave: () => { ends.close(); if (mm) mm.leave(); }});
    ends.open(q, id);
  }
  NET.onEnd = m => { if (m[0] === 'yl') { const n = m[1].likes[NET.id] || 0; if (n > likedMe) { honorUp((n - likedMe) * TLY.LIKE); likedMe = n; } if (ends) ends.news(m[1]); } else if (m[1]) runEnds(m[1], m[2]); else newRun(); };
  // ---------------------------------------------------------------- after you die: nothing to do with your body until somebody brings you back (the command: respawn). Until then you
  // look on: over the shoulder of whoever is left (click: the next, right click: the one before), or from anywhere (F)
  let watch = null;
  const gone = () => !!(ME.down && ME.down.dead), living = () => folk.filter(w => w !== ME && !w.brain && !(w.down && w.down.dead)), watching = () => gone() && !fly && watch && folk.includes(watch) && !(watch.down && watch.down.dead) ? watch : null;
  function watchNext(way) { const L = living(); if (fly) setFly(false); if (!L.length) { watch = null; return; } const k = L.indexOf(watch); watch = L[(k + way + L.length) % L.length]; cam.x = watch.x; cam.y = watch.y - 16; }
  let wasGone = false;          // (back to life, by whatever way: the camera comes home, whether it was flying about or looking over somebody's shoulder)
  function watchStep() { if (!gone()) { if (wasGone) { wasGone = false; if (fly) setFly(false); if (!sceneCam) ME.drive = null; if (ui && ui.open) ui.close(); cam.x = ME.x; cam.y = ME.y - 16; screenEl.focus(); } watch = null; if (menu && menu.dead) menu.alive(); if (ends && ends.on && !ME.undead && !(ends.result && ends.result.words)) ends.close(); return; } wasGone = true; if (menu && menu.covered) menu.covered(!!(ends && ends.on)); if (ends && ends.on) return; if (menu && menu.deadFor && menu.deadFor() > 3 && !watching() && !fly && living().length) watchNext(1); if (menu && menu.lookingOn) menu.lookingOn(fly ? '' : watching() ? watch.name || '' : null, !!fly, living().length, canRise() ? 'E: COME BACK AS A ZOMBIE' : ''); }

  // ---------------------------------------------------------------- direction ring + turn bar
  const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
  function updateIndicators(dt, speed) {
    // ring: where you are actually moving. Shows up when you start moving or change direction (more when running),
    // stays while braking, and fades out once you've held a direction for a while or stopped.
    const R = pl.ring;
    let target = 0;
    if (speed > 10) {
      const a = Math.atan2(pl.vy, pl.vx);
      if (R.steady > 8 || Math.abs(wrapA(a - R.ref)) > 0.35) { R.ref = a; R.steady = 0; if (R.a < 0.02) R.ang = a; }
      else R.steady += dt;
      R.ang += wrapA(a - R.ang) * (1 - Math.exp(-16 * dt));
      const run = Math.max(0, Math.min(1, (speed - M.walk * 0.6) / (M.run - M.walk * 0.6)));
      target = R.steady < 1.3 ? 0.28 + 0.4 * run + (R.steady < 0.35 ? 0.15 : 0) : 0;
      if (pl.state === 'skid') target = 0.85;
    } else R.steady = 9;
    R.a += (target - R.a) * (1 - Math.exp(-(target > R.a ? 10 : 2.2) * dt));
    // momentum bar: how close you are to full speed. Shows while your speed is changing (starting, braking,
    // turning) or below full, stays a while after, and is hidden when you stand still or cruise at full speed.
    const B = pl.tbar;
    if (pl.state === 'move') B.full = (pl.wasSprint ? M.run : M.walk * M.speedMult(pl.moveMode || 0)) * pl.speedMul;
    const frac = Math.max(0, Math.min(1, speed / Math.max(1, B.full || M.walk)));
    const accel = Math.abs(speed - (B.last || 0)) / Math.max(dt, 1e-4); B.last = speed;
    const idle = pl.state === 'idle' || speed < 3;
    if (idle) B.hold = 0;
    else if (accel > 30 || frac < 0.96 || pl.state === 'skid' || pl.state === 'turn') B.hold = 1.5;
    else B.hold = Math.max(0, B.hold - dt);
    const show = !idle && B.hold > 0;
    B.fill += (frac - B.fill) * (1 - Math.exp(-20 * dt));
    B.a += ((show ? 0.45 : 0) - B.a) * (1 - Math.exp(-(show ? 8 : 2.5) * dt));
  }
  function ringCell() {
    const n = S.ring.dirs, k = ((Math.round(pl.ring.ang / (Math.PI * 2) * n) % n) + n) % n;
    return [(k % S.ring.cols) * S.ring.w, Math.floor(k / S.ring.cols) * S.ring.h];
  }
  function drawDirRing(r, cx, cy) {
    if (pl.ring.a < 0.02) return;
    const [u, v] = ringCell();
    r.shadow(plDraw.x - cx - S.ring.w / 2, plDraw.y - cy - S.ring.h / 2, S.ring.w, S.ring.h, AT.ringX + u, AT.ringY + v, pl.ring.a);
  }
  function drawTurnBar(r, x, y) {
    const B = pl.tbar; if (B.a < 0.02 || sceneCam) return;
    const bx = x + S.w / 2 - S.bar.w / 2, by = y + 2, fw = Math.round(S.bar.w * Math.min(1, Math.max(0, B.fill)));
    r.overlay(bx, by, S.bar.w, S.bar.h, AT.barX, AT.barY, B.a);
    if (fw > 0) r.overlay(bx, by, fw, S.bar.fillH, AT.barX, AT.barY + S.bar.fillY, B.a);
  }

  // ---------------------------------------------------------------- camera
  /** the item you can pick up gets amber corner brackets; while T is held, the throw arc and where it lands */
  function bracket(g, x0, y0, x1, y1, col) {
    const L = 3;
    for (const [sx, sy, cx, cy] of [[1, 1, x0, y0], [-1, 1, x1, y0], [1, -1, x0, y1], [-1, -1, x1, y1]]) {
      g.fillStyle = 'rgba(21,24,15,.75)'; g.fillRect(cx + (sx < 0 ? -L + 1 : 0) + 1, cy + 1, L, 1); g.fillRect(cx + 1, cy + (sy < 0 ? -L + 1 : 0) + 1, 1, L);
      g.fillStyle = col; g.fillRect(cx + (sx < 0 ? -L + 1 : 0), cy, L, 1); g.fillRect(cx, cy + (sy < 0 ? -L + 1 : 0), 1, L);
    }
  }
  function drawItemOverlays(g, camX, camY) {
    // where it's going: the arc, and how far it reaches from where it lands
    if (pl.nade && pl.nade.ready && !(ui && ui.open)) {
      const K = pl.nade.K, [lx, ly] = arcFrom(nadeVel(K)), t = performance.now() / 1000, col = '#ffffff';
      for (let k = 6; k < arcPts.length - 3; k += 6) { const x = Math.round(arcPts[k] - camX), y = Math.round(arcPts[k + 1] - arcPts[k + 2] - camY); g.fillStyle = 'rgba(0,0,0,.75)'; g.fillRect(x - 1, y - 1, 4, 4); g.fillStyle = col; g.fillRect(x, y, 2, 2); }
      const R = K.R * (K.core ? 0.6 : 1), n = 40; for (let k = 0; k < n; k++) { if ((k + (t * 6 | 0)) % 4 === 0) continue; const a = k / n * 6.283, x = Math.round(lx + Math.cos(a) * R - camX), y = Math.round(ly + Math.sin(a) * R * 0.72 - camY); g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(x, y + 1, 1, 1); g.fillStyle = col; g.fillRect(x, y, 1, 1); }
      const x = Math.round(lx - camX), y = Math.round(ly - camY); g.fillStyle = col; g.fillRect(x - 2, y, 5, 1); g.fillRect(x, y - 2, 1, 5);
      if (pl.nade.lit) { const w = Math.round(18 * Math.max(0, pl.nade.fuse / K.fuse)), bx = Math.round(pl.x - camX) - 9, by = Math.round(pl.y - camY) - 42; g.fillStyle = '#000'; g.fillRect(bx - 1, by - 1, 20, 4); g.fillStyle = pl.nade.fuse < 1.4 && (t * 8 | 0) % 2 ? '#ff5a3c' : '#fff'; g.fillRect(bx, by, w, 2); }
    }
    // how the other player is doing, while you're holding something that could help
    if (medical(pl.inv.hand)) for (const mate of folk) if (mate !== pl && mate.team === pl.team && !boom.hidden(mate.x, mate.y - 6) && boom.blind < 0.3 && Math.hypot(mate.x - pl.x, mate.y - pl.y) < 90) { const bx = Math.round(mate.x - camX) - 9, by = Math.round(mate.y - camY) - (mate.down ? 12 : 42), v = mate.vit.hp / 100; g.fillStyle = '#000'; g.fillRect(bx - 1, by - 1, 20, 4); g.fillStyle = '#4a4a4a'; g.fillRect(bx, by, 18, 2); g.fillStyle = '#fff'; g.fillRect(bx, by, Math.round(18 * v), 2); if (mate.bleeding > 0.02 && (performance.now() / 300 | 0) % 2) { g.fillStyle = '#d4382f'; g.fillRect(bx + 20, by, 2, 2); } }
    if (target && !(ui && ui.open) && pl.throwT < THROW_TAP) {
      const row = ITEM_ROW[target.it.key], ai = ((Math.round(target.a) % GA) + GA) % GA, o = (row * GA * 2 + ai) * 4, gb = S.items.gbox;
      const ox = Math.round(target.x - camX - GC / 2), oy = Math.round(target.y - camY - GC / 2 - 1);
      const t = (performance.now() / 1000) % 1, p = t < .5 ? 0 : 1;
      bracket(g, ox + gb[o] - 2 - p, oy + gb[o + 1] - 2 - p, ox + gb[o + 2] + 1 + p, oy + gb[o + 3] + 1 + p, '#f2b33d');
    }
    if (pl.throwT >= THROW_TAP && (pl.inv.hand || pl.lug)) {
      const [lx, ly] = throwArc(throwCharge());
      for (let k = 6; k < arcPts.length - 3; k += 9) {
        const x = Math.round(arcPts[k] - camX), y = Math.round(arcPts[k + 1] - arcPts[k + 2] - camY);
        g.fillStyle = 'rgba(21,24,15,.7)'; g.fillRect(x, y + 1, 2, 1); g.fillStyle = '#f2b33d'; g.fillRect(x, y, 2, 1);
      }
      const x = Math.round(lx - camX), y = Math.round(ly - camY);
      bracket(g, x - 6, y - 4, x + 6, y + 4, '#f2b33d');
      g.fillStyle = '#f2b33d'; g.fillRect(x, y, 1, 1);
    }
  }
  let fly = null;                                      // the console's free camera: where it is
  function setFly(on) { if (!!fly === on) return; fly = on ? {vx: 0, vy: 0} : null; keys.clear(); mouse.inside = false; if (gun) { gun.trig = gun.ads = false; } }
  function flyCamera(dt) {
    const K = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0), x = K('d', 'arrowright') - K('a', 'arrowleft'), y = K('s', 'arrowdown') - K('w', 'arrowup'), l = Math.hypot(x, y) || 1, v = keys.has('shift') ? 900 : 320, k = 1 - Math.exp(-10 * dt);
    fly.vx += (x / l * v - fly.vx) * k; fly.vy += (y / l * v - fly.vy) * k; cam.x = Math.max(VW / 2, Math.min(WW - VW / 2, cam.x + fly.vx * dt)); cam.y = Math.max(VH / 2 - WALL_H, Math.min(WH - VH / 2, cam.y + fly.vy * dt)); cam.trauma = 0; cam.swayA = 0;
  }
  /** a scene has the camera (cine.js): {x, y}, and how near it is */
  let sceneCam = null, sceneZoom = 1; const lean = {x: 0, y: 0, k: 0, X: 0, Y: 0};          // (something big wants to be seen: the view goes that way a little, bossview.js)
  const bossOn = () => !!(gv && gv.boss), seeW = w => gv && gv.boss ? gv.sees(w) : seeK(w.x, w.y);
  function updateCamera(dt) {
    if (sceneCam) { cam.x = Math.max(VW / 2, Math.min(WW - VW / 2, sceneCam.x)); cam.y = Math.max(VH / 2 - WALL_H, Math.min(WH - VH / 2, sceneCam.y)); cam.trauma = Math.max(0, cam.trauma - dt * 1.8); return; }
    if (fly) { flyCamera(dt); return; } { const w = watching(); if (w) { const k = 1 - Math.exp(-9 * dt); cam.x += (w.x + (w.vx || 0) * 0.14 - cam.x) * k; cam.y += (w.y - 16 + (w.vy || 0) * 0.14 - cam.y) * k; cam.x = Math.max(VW / 2, Math.min(WW - VW / 2, cam.x)); cam.y = Math.max(VH / 2 - WALL_H, Math.min(WH - VH / 2, cam.y)); cam.trauma = 0; return; } }
    let tx = pl.x + pl.vx * 0.14, ty = pl.y - 16 + pl.vy * 0.14;
    if (pl.down) ty += 16 - prag.z[3] * 0.7;            // a ragdoll: follow the body up when it is thrown high
    const G = gunOf(pl.inv.hand); let wx = 0, wy = 0;          // (how far you look ahead: it slides, so the line of sight jumping from one wall to the next doesn't)
    if (mouse.inside && G && !pl.down) {
      // looking along the gun: to where the aim stops (never past a wall), and further while aiming down the sights
      // through the sights the view slides out toward the crosshair as far as the gun's reach (a sniper's scope: 40-55 m),
      // reached with the crosshair at the edge of the screen
      const ax = gun.aim[0] - camLeft(), ay = gun.aim[1] - GUN_Z - camTop(), R = G.ads.reach || 140;
      const fr = optic && optic.mode === 'far' ? 1 : 0, k = 0.3 + (Math.max(0.56, R / (VW / 2)) - 0.3) * gun.adsK + fr * 0.85 * (1 - gun.adsK), lx = Math.max(90 + 200 * fr, R * 1.05), ly = Math.max(55 + 110 * fr, R * 1.05 * VH / VW);
      wx = Math.max(-lx, Math.min(lx, (ax - VW / 2) * k)); wy = Math.max(-ly, Math.min(ly, (ay - VH / 2) * k));
    } else if (mouse.inside && !pl.down && optic && optic.mode === 'far') {
      wx = (mouse.x - VW / 2) * 2.3; wy = (mouse.y - VH / 2) * 2.3;                       // distance goggles: 34 metres to the side, 19 up and down
    } else if (mouse.inside) {
      wx = Math.max(-90, Math.min(90, (mouse.x - VW / 2) * 0.3)); wy = Math.max(-55, Math.min(55, (mouse.y - VH / 2) * 0.3));
    }
    { const q = 1 - Math.exp(-11 * dt); cam.lookX += (wx - cam.lookX) * q; cam.lookY += (wy - cam.lookY) * q; tx += cam.lookX; ty += cam.lookY; }
    { const a = lean.k * (pl.down ? 0.6 : 1 - 0.8 * (gun.adsK || 0)), q = 1 - Math.exp(-3.2 * dt), lx = a ? Math.max(-VW * 0.3, Math.min(VW * 0.3, (lean.x - pl.x) * a)) : 0, ly = a ? Math.max(-VH * 0.3, Math.min(VH * 0.3, (lean.y - pl.y) * a)) : 0; lean.X += (lx - lean.X) * q; lean.Y += (ly - lean.Y) * q; tx += lean.X; ty += lean.Y; }
    const k = 1 - Math.exp(-6.5 * dt);
    cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
    cam.x = Math.max(VW / 2, Math.min(WW - VW / 2, cam.x));
    cam.y = Math.max(VH / 2 - WALL_H, Math.min(WH - VH / 2, cam.y));
    cam.trauma = Math.max(0, cam.trauma - dt * 1.8);
  }

  // ---------------------------------------------------------------- render
  // sprite detail: the GPU layer is drawn at full screen resolution, or at half (2x2 screen pixels per step) when
  // the frame rate drops under a big crowd. 'auto' switches by itself, 'full' / 'half' are fixed.
  /** light graphics, for weak computers: sharpness halved, half the drops and sparks, no grain, the light worked out every other picture. Settings, Video; by itself if it stays slow */
  /** least: the whole picture drawn at the game's own pixels and enlarged once, a ninth or a sixteenth of the work. Only what's turned (guns, bodies lying about) looks coarser */
  let least = false, eco = false, ecoT = 0, lightN = false; const setEco = v => { if (eco === v) return; eco = v; fx.less = v; sky.spare(v); if (grainCanvas) grainCanvas.style.display = v ? 'none' : ''; };
  let glMode = 'auto', glRes = 1, lowT = 0, highT = 0, dropAt = 0;
  let canvas, ctx, screenEl, scale = 1, pxScale = 1, glCanvas = null, topCanvas, tctx, glr = null, renderer = 'canvas', glInfo = '';
  const CAP = 70000;
  const keyBuf = new Float64Array(CAP), qBuf = new Int32Array(30000);
  const EC_TOP = [181, 173, 151], EC_LEFT = [168, 161, 144], EC_RIGHT = [86, 82, 72];   // wall edge highlights
  const ID_WALL = 40000, ID_RAG = 1 << 19, ID_PLAYER = 1 << 20, ID_TORCH = ID_PLAYER + 1, ID_ITEM = ID_PLAYER + 2048, ID_GIB = ID_PLAYER + 8192, ID_DOOR = ID_PLAYER + (1 << 19), ID_MATE = ID_DOOR - 400, SHIFT = 2097152;
  let torchT = 0, dustBudget = 0, visibleAgents = 0;
  const stats = {renderMs: 0};
  // atlas layout (filled by buildAtlas)
  const AT = {extraY: 0, top: 0, front: 64, torch: 128, shadow: 140, white: 160};

  // heatmap: one tiny canvas (1 px per tile), redrawn only when the flow field changes
  let heatCanvas = null, heatVer = -1;
  function updateHeat() {
    if (!heatCanvas) heatCanvas = document.createElement('canvas');
    if (heatVer === horde.stats.fieldBuilds && heatCanvas.width === MW) return;
    heatVer = horde.stats.fieldBuilds;
    heatCanvas.width = MW; heatCanvas.height = MH;
    const hc = heatCanvas.getContext('2d'), im = hc.createImageData(MW, MH), d = im.data;
    let maxD = 1; for (const v of horde.dist) { if (v !== Infinity && v > maxD) maxD = v; }
    const stops = [[255, 226, 90], [240, 120, 50], [205, 50, 90], [110, 60, 190], [40, 70, 160]];
    for (let c = 0; c < MW * MH; c++) {
      const o = c * 4;
      if (solid[c]) { d[o + 3] = 0; continue; }
      const v = horde.distAt(horde.F[0], c % MW, (c / MW) | 0);
      if (v === Infinity) { d[o] = 0; d[o + 1] = 0; d[o + 2] = 0; d[o + 3] = 110; continue; }
      const t = Math.min(1, v / Math.min(maxD, 90)) * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(t)), f = t - k;
      for (let j = 0; j < 3; j++) d[o + j] = stops[k][j] + (stops[k + 1][j] - stops[k][j]) * f;
      d[o + 3] = 84;
    }
    hc.putImageData(im, 0, 0);
  }

  const ZA = window.Horde.ANIM, ATKS = window.Horde.ATTACKS, ROLE_COL = ['#ffffff', '#3fe0ff', '#ff4fd8', '#ffe14a', '#ff5a3c'];
  function agentCol(i, time) {
    const z = S.zseq, a = horde.anim[i];
    let col, f, step = false;
    if (a === ZA.IDLE) col = z.idle[0] + (Math.floor((time + i * 0.37) * 3) % 4);
    else if (a === ZA.WALK) { f = Math.floor(horde.phase[i] * 8) % 8; col = z.walk[0] + f; step = f === 0 || f === 4; }
    else if (a === ZA.RUN) { f = Math.floor(horde.phase[i] * 6) % 6; col = z.run[0] + f; step = f === 0 || f === 3; }
    else if (a === ZA.ATTACK) col = z.attack[0] + (Math.floor(horde.animT[i] * 9) % 4);
    else if (a === ZA.HIT) col = z.hit[0] + Math.min(1, Math.floor(horde.animT[i] * 8));
    else if (a === ZA.STUN) col = z.stun[0] + (Math.floor(horde.animT[i] * 7 + i * 0.37) % 6);   // dazed sway, stars circling
    else if (a === ZA.SHOVED) { const st = horde.shv[i], t = horde.shvT[i]; col = z.shoved[0] + (st === 1 ? (t < 0.06 ? 0 : 1) : st === 2 ? 2 + (Math.floor(t * 11) & 1) : t < 0.17 ? 4 : 5); }
    else if (a === ZA.EAT) col = z.eat[0] + (Math.floor(horde.atkT[i] * 9 + i * 1.7) & 3);
    else if (a === ZA.SLAM) col = z.slam[0] + (horde.slamT[i] > 0.12 ? 0 : 1);
    else if (a === ZA.SWIPE) { const t = horde.atkT[i], K = ATKS[1]; col = z.swipe[0] + (t < K.wind * 0.45 ? 0 : t < K.wind ? 1 : t < K.wind + K.live * 0.55 ? 2 : t < K.wind + K.live + 0.14 ? 3 : t < K.wind + K.live + K.rec * 0.7 ? 4 : 5); }
    else if (a === ZA.RAM) { const t = horde.atkT[i], K = ATKS[2]; col = z.ram[0] + (t < K.wind * 0.35 ? 0 : t < K.wind ? 1 : t < K.wind + K.live ? 2 + (Math.floor(t * 12) & 1) : t < K.wind + K.live + K.rec * 0.6 ? 4 : 5); }
    else if (a === ZA.BRAKE) {
      col = z.brake[0] + (Math.floor(horde.animT[i] * 14) % 2);
      if (dustBudget > 0 && Math.random() < 0.5) {
        dustBudget--; const [dx, dy] = feet(horde.x[i], horde.y[i], horde.face[i], Math.random() < .5 ? 0 : 1);
        fx.emit('skid', dx, dy, {count: [1, 2], dir: Math.atan2(horde.vy[i], horde.vx[i]), colors: groundDust(dx, dy) || undefined});
      }
    }
    else col = z.death[0] + Math.min(5, Math.floor(horde.animT[i] * 10));
    if (step && horde.lastCol[i] !== col && dustBudget > 0) {
      dustBudget--; const [dx, dy] = feet(horde.x[i], horde.y[i], horde.face[i], f === 0 ? 0 : 1);
      fx.emit(a === ZA.RUN ? 'rundust' : 'dust', dx, dy, {count: [1, a === ZA.RUN ? 3 : 1], dir: Math.atan2(-horde.vy[i], -horde.vx[i]), colors: groundDust(dx, dy) || undefined});
    }
    horde.lastCol[i] = col;
    return col;
  }

  /** somebody in the water: it comes up his legs, with a ring round them that moves. put(x, y, w, h, colour) */
  const WADES = [[45, 106, 137], [48, 111, 143], [58, 124, 153], [201, 226, 226]];
  function wading(x, y, deep, t, put) {
    const X = Math.round(x), Y = Math.round(y), k = Math.floor(t * 3 + X * 0.13) % 3; put(X - 8, Y - deep + 1, 16, deep + 1, WADES[1]); put(X - 10, Y - deep + 2, 20, Math.max(1, deep - 2), WADES[0]); put(X - 6 + k, Y - deep, 5, 1, WADES[3]); put(X + 2 - k, Y - deep, 4, 1, WADES[3]); put(X - 9 - k, Y - deep + 2, 2, 1, WADES[2]); put(X + 8 + k, Y - deep + 2, 2, 1, WADES[2]); put(X - 4, Y + 1, 9, 4, WADES[0]); put(X - 5 - k, Y + 2, 4, 1, WADES[2]); put(X + 2 + k, Y + 2, 4, 1, WADES[2]);
  }
  const plDraw = {x: 0, y: 0};
  const useGLnow = () => renderer === 'webgl' && !!glr, wholeNow = () => useGLnow() && glr.whole, over = {ready: false}; let glShift = '';
  function render(time) {
    const t0 = performance.now();
    const s2 = cam.trauma * cam.trauma * feel.shake;
    // camera snapped to whole *screen* pixels (1/4 px at 4x): the 2D layers shift by an exact number of screen
    // pixels, and the GPU layer draws every sprite at full resolution from the same camera, so nothing is resampled
    const PX = optic && optic.webgl && window.Optics.WHOLE[optic.want] ? 1 : renderer === 'webgl' && glr ? least ? 1 : Math.max(1, Math.round(pxScale * Math.min(glRes, eco ? 0.5 : 1))) : pxScale;      // (through goggles the picture is made of game pixels anyway: everything lines up, and it's far less to draw)
    // the camera is the player's own (snapped) position plus a snapped offset: while you move at a steady speed the
    // offset stops changing, so you stand perfectly still on screen and only the world scrolls (no shimmer)
    // everything moves in steps of one real screen pixel (FX), also while the sprites are drawn at half detail (PX): their picture is then shifted by what's left over
    const FX = PX === 1 && optic && optic.webgl && window.Optics.WHOLE[optic.want] ? 1 : pxScale, RP = useGLnow() ? FX : 1;
    const prx = Math.round(pl.x * RP) / RP, pry = Math.round(pl.y * RP) / RP;
    const left = prx + Math.round((cam.x - VW / 2 - pl.x + gun.camKick[0] * (0.25 + 0.75 * feel.shake) + (Math.random() * 2 - 1) * s2 * 6) * FX) / FX;
    cam.left = left; const top = cam.top = pry + Math.round((cam.y - VH / 2 - pl.y + thumpNow() + gun.camKick[1] * (0.25 + 0.75 * feel.shake) + (Math.random() * 2 - 1) * s2 * 5) * FX) / FX;
    plDraw.x = prx; plDraw.y = pry + pl.limpY - (pl.aloft || 0);
    const seen = !(pl.safeT > 0 && pl.safeT < 60 && Math.floor(pl.safeT * 11) % 3 === 0);     // just respawned: blinking, nothing can touch you yet
    const ox = Math.floor(left), oy = Math.floor(top), camX = ox - 1, camY = oy - 1; camSeen[0] = camX; camSeen[1] = camY;
    const gleft = Math.floor(left * PX + 1e-6) / PX, gtop = Math.floor(top * PX + 1e-6) / PX, cxf = gleft - 1, cyf = gtop - 1;
    const useGL = renderer === 'webgl' && glr;
    // also cancel any fraction of a screen pixel in where the page put the game, so no layer is ever resampled
    const dpr = window.devicePixelRatio || 1, rb = screenRect();
    const snapX = (Math.round(rb.left * dpr) - rb.left * dpr) / dpr, snapY = (Math.round(rb.top * dpr) - rb.top * dpr) / dpr;
    const tf = `translate(${snapX - (left - ox) * scale}px,${snapY - (top - oy) * scale}px)`;
    senses.scale = scale; senses.lite = eco; senses.whole = wholeNow() && !(optic && optic.webgl && window.Optics.WHOLE[optic.want]);          /* (through goggles that redraw everything, what your head does comes after them) */ if (wholeNow()) { const t = `translate(${snapX - (left - gleft) * scale}px,${snapY - (top - gtop) * scale}px)`; if (t !== glShift) glCanvas.style.transform = glShift = t; } else { glShift = ''; canvas.style.transform = tf; topCanvas.style.transform = tf; if (glCanvas) glCanvas.style.transform = useGL ? `translate(${snapX - (left - gleft) * scale}px,${snapY - (top - gtop) * scale}px)` : tf;
    if (grainCanvas) grainCanvas.style.transform = tf; if (skyCanvas) { skyCanvas.style.transform = tf; const on = sky.on.length > 0; if (skyCanvas.hidden === on) skyCanvas.hidden = !on; } }
    const lit = lightMode !== 'day';
    light.wallH = WALL_H;                             // walls stand up in the light map: faces lit from the ground in front
    {
      // a margin round the view (more below, where walls stand up into it) so light at the screen border is complete:
      // lights just off screen, the ground in front of walls whose base is below the screen, sprites at the edge
      const LM = wholeNow() ? 40 : 24;
      // by day there's nothing to work out unless something burns near you. With light graphics every other picture does with the last one: it's a bit bigger than the view
      const LW = VW + 2 + LM * 2, LH = VH + 2 + LM * 2 + WALL_H, glow = lit || light.near(camX - LM, camY - LM, LW, LH); if (light.canvas.hidden === glow) light.canvas.hidden = !glow; light.live = wholeNow() && glr.lamps;
      if (!glow) { light.data = null; light.now.length = 0; }
      else if (wholeNow()) {           // (lamps that stand still come from another core whenever something about them changes; whatever moves is worked out for this very picture)
        light.lazy = eco ? 60 : 30; if (!light.far(camX - LM, camY - LM, LW, LH, time, MAP.seed + '|' + MW + '|' + lightMode) && (!light.data || light.litFor !== lightMode || light._due(light._by(camX - LM, camY - LM, LW, LH), camX - LM, camY - LM, LW, LH))) light.render(camX - LM, camY - LM, LW, LH, time); light.litFor = lightMode; if (light.live) light.moving(camX - LM, camY - LM, LW, LH, time); else light.now.length = 0;
      } else { light.now.length = 0; if (!(eco && (lightN = !lightN) && light.data && light.litFor === lightMode && Math.abs(camX - LM - light.ox) < 9 && Math.abs(camY - LM - light.oy) < 9)) { light.render(camX - LM, camY - LM, LW, LH, time); light.litFor = lightMode; } } over.glow = glow; if (lit && !eco && !wholeNow()) drawGrain(time, VW + 2, VH + 2, camX, camY);
      // the light map sits on its own world-locked grid: size it to its pixels, and shift it from the ground's origin
      const lw = light.cw / light.res * scale + 'px', lh = light.ch / light.res * scale + 'px';
      if (light.canvas.style.width !== lw) { light.canvas.style.width = lw; light.canvas.style.height = lh; }
      if (!wholeNow()) light.canvas.style.transform = `translate(${snapX - (left - ox) * scale + (light.ox - camX) * scale}px,${snapY - (top - oy) * scale + (light.oy - camY) * scale}px)`;
    }
    drawRoof(camX, camY, (x, y) => `translate(${snapX - (left - ox) * scale + (x - camX) * scale}px,${snapY - (top - oy) * scale + (y - camY) * scale}px)`);
    // the GPU lights walls per pixel from the same map as the ground (GL view origin is cxf, cyf; the map's is camX, camY)
    if (useGL) { if (glr.whole) glr.setLight(over.glow ? light.pic : null, (cxf - light.ox) * light.res, (cyf - light.oy) * light.res, light.res, lit); else glr.setLight(lit ? light.canvas : null, (cxf - light.ox) * light.res, (cyf - light.oy) * light.res, light.res); }
    lookOut(camX, camY, time); if (useGL && glr.setSee) glr.setSee(hideOn ? sight.pic : null, (cxf - sight.ox) * sight.res, (cyf - sight.oy) * sight.res, sight.res);
    const WL = lit || hideOn ? 'map' : null;
    // light at a world point for tinting a sprite (null in daylight = untinted)
    const LT0 = lit ? (x, y) => light.sample(x, y) : () => null, LT = hideOn ? (x, y) => shaded(LT0(x, y), seeK(x, y + 1)) : LT0, LTd = hideOn ? (x, y) => shaded(LT0(x, y), seeSoft(Math.max(seeAt(x, y), seeAt(x, y - 15), seeAt(x, y + 15), seeAt(x - 15, y), seeAt(x + 15, y)))) || ONE : LT0;
    const g = ctx, CW = VW + 2, CH = VH + 2;
    // ---- bottom layer: ground + overlays + ground particles
    g.fillStyle = '#1a2420'; g.fillRect(0, 0, CW, CH);
    const sx0 = Math.max(0, camX), sy0 = Math.max(0, camY), sw = Math.min(CW, WW - sx0), sh = Math.min(CH, WH - sy0);
    if (sw > 0 && sh > 0) GROUND.draw(g, sx0, sy0, sw, sh, sx0 - camX, sy0 - camY); GROUND.ahead(cam.x, cam.y, pl.vx, pl.vy);
    cracks.draw(g, camX, camY, CW, CH); if (tikis.by.size) shapeShade(g, camX, camY); if (tikis.goo.length) drawGoo(g, camX, camY, CW, CH); if (tikis.sigils.length) drawSigils(g, camX, camY, CW, CH); if (tikis.hexes.length) drawHexes(g, camX, camY); sky.ground(g, camX, camY, CW, CH); gore.drawBlood(g, camX, camY, CW, CH);
    if (sw > 0 && sh > 0) BODIES.draw(g, sx0, sy0, sw, sh, sx0 - camX, sy0 - camY);
    const tx0 = Math.max(0, Math.floor(camX / TILE) - 1), tx1 = Math.min(MW - 1, Math.floor((camX + CW) / TILE) + 1);
    const ty0 = Math.max(0, Math.floor(camY / TILE) - 1), ty1 = Math.min(MH - 1, Math.floor((camY + CH + WALL_H) / TILE) + 1);
    if (mode === 'horde' && view.heat) { updateHeat(); g.drawImage(heatCanvas, -camX, -camY, MW * TILE, MH * TILE); }
    if (mode === 'horde' && view.arrows) {
      g.fillStyle = 'rgba(255,255,255,.75)';
      for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
        const c = ty * MW + tx; if (solid[c] || horde.distAt(horde.F[0], tx, ty) === Infinity) continue; const c1 = horde._in(horde.F[0], tx, ty);
        const fxv = horde.fx[c1], fyv = horde.fy[c1], cx = tx * TILE - camX + 8, cy = ty * TILE - camY + 8;
        for (let k = 0; k < 5; k++) g.fillRect(Math.round(cx + fxv * (k - 2)), Math.round(cy + fyv * (k - 2)), 1, 1);
      }
      g.fillStyle = '#ffe27a';
      for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
        const c = ty * MW + tx; if (solid[c] || horde.distAt(horde.F[0], tx, ty) === Infinity) continue; const c1 = horde._in(horde.F[0], tx, ty);
        g.fillRect(Math.round(tx * TILE - camX + 8 + horde.fx[c1] * 3), Math.round(ty * TILE - camY + 8 + horde.fy[c1] * 3), 1, 1);
      }
    }
    DOTS.hold = true; fx.draw(g, camX, camY, 'decal'); gore.draw(g, camX, camY); casings.draw(g, camX, camY); DOTS.hold = false; DOTS.flush();
    let nAg = 0;
    if (horde.count) { const q = horde.query(camX - 24, camY - 8, camX + CW + 24, camY + CH + 44, qBuf); for (let k = 0; k < q; k++) if (!horde.down[qBuf[k]] && (!hideOn || seeK(horde.x[qBuf[k]], horde.y[qBuf[k]]) > 0)) qBuf[nAg++] = qBuf[k]; }      // (a zombie on the ground is drawn as its ragdoll)
    visibleAgents = nAg;
    dustBudget = 12;
    const seq = S.seq;

    // stain atlas -> GPU texture (or the canvas copy used by the fallback renderer)
    {
      const rects = stains.takeDirty();
      if (rects.length > 32) stains.dirty.push(...rects.splice(32));      // a burst of kills: spread the uploads over a few frames
      if (useGL) {
        if (stDirtyAll) { glr.setStains(stains.W, stains.H, stains.buf); stDirtyAll = false; }
        else glr.updateStains(rects, (x, y, w, h) => stains.region(x, y, w, h));
      } else {
        if (!stCanvas) { stCanvas = document.createElement('canvas'); stCanvas.width = stains.W; stCanvas.height = stains.H; stDirtyAll = true; }
        const sc = stCanvas.getContext('2d');
        const put = (bytes, x, y, w, h) => { const id = sc.createImageData(w, h); id.data.set(bytes); sc.putImageData(id, x, y); };
        if (stDirtyAll) { put(stains.buf, 0, 0, stains.W, stains.H); stDirtyAll = false; }
        else for (const q of rects) put(stains.region(q.x, q.y, q.w, q.h), q.x, q.y, q.w, q.h);
      }
    }
    if (useGL) {
      boom.drawLow(g, camX, camY); DOTS.hold = true; fx.draw(g, camX, camY, 'low'); if (lit) fx.draw(g, camX, camY, 'high', false); DOTS.hold = false; DOTS.flush();
      // GPU layer: positions are exact (sub-pixel) and get snapped to screen pixels in the shader
      const r = glr, dep = y => 1 - Math.min(0.999, Math.max(0.001, (y + 120) / (CH + 360))), E = 0.0002;
      const AY = AT.extraY;
      r.begin(CW, CH, PX); if (r.whole) { r.look = senses.whole ? senses.look : null; r.ground(canvas, camX - cxf, camY - cyf, lit); r.day = lit ? null : {roof: ROOF ? [ROOF, roofN, -cxf, -cyf, MW * TILE, MH * TILE] : null, lamps: over.glow}; over.ready = true; over.x = camX - cxf; over.y = camY - cyf; over.lx = left - gleft + 1; over.ly = top - gtop + 1; }
      // in the dark a shadow fades with the light it would be cast by
      const shA = (x, y) => { if (!lit) return 1; const s = light.sample(x, y); return Math.min(1, (s[0] + s[1] + s[2]) * 0.4); };
      if (!pl.down) { r.shadow(plDraw.x - cxf - 9, plDraw.y - cyf - 3, 18, 6, AT.shadow, AY, shA(pl.x, pl.y)); drawDirRing(r, cxf, cyf); }
      for (let k = 0; k < nAg; k++) { const i = qBuf[k]; if (horde.alive[i]) { if (horde.kind[i] === 1) r.shadow(horde.x[i] - cxf - 23, horde.y[i] - cyf - 8, 46, 15, AT.shadow, AY, shA(horde.x[i], horde.y[i])); else if (!posing(i)) r.shadow(horde.x[i] - cxf - 9, horde.y[i] - cyf - 3, 18, 6, AT.shadow, AY, shA(horde.x[i], horde.y[i]) * (horde.kind[i] === 6 ? 0.5 * tikis.of(i).see : 1)); } }
      for (const c of tikis.dead) if (c.x > camX - 40 && c.x < camX + CW + 40 && c.y > camY - 40 && c.y < camY + CH + 40 && seeK(c.x, c.y)) { const q = tikis.corpse(c); if (q.see > 0.05) drawTikiGL(r, q, c.x, c.y, cxf, cyf, dep(c.y - 4 - cyf), LT(c.x, c.y - 2)); }
      for (const f of tikis.fakes) if (seeK(f.x, f.y)) drawTikiGL(r, FAKE(f), f.x, f.y, cxf, cyf, dep(f.y - cyf), LT(f.x, f.y - 2)); for (const f of tikis.air) if (f.x !== undefined) r.shadow(f.x - cxf - 7, f.y - cyf - 3, 14, 6, AT.shadow, AY, 0.8);
      for (const c of kans.dead) if (c.x > camX - 60 && c.x < camX + CW + 60 && c.y > camY - 60 && c.y < camY + CH + 60 && seeK(c.x, c.y)) drawKanGL(r, kanCorpse(c), c.x, c.y, cxf, cyf, dep(c.y - 6 - cyf), LT(c.x, c.y - 2));
      if (AT.props) { kanThings((p, x, y, foot) => r.sprite(Math.round(x - p.w / 2) - cxf, Math.round(y - p.h / 2) - cyf, p.w, p.h, AT.props[0] + p.x, AT.props[1] + p.y, dep(foot - cyf), null, LT(x, foot))); for (const f of kans.air) r.shadow(f.x - cxf - 11, f.y - cyf - 4, 22, 8, AT.shadow, AY, 0.8); }
      drawDoorsGL(r, cxf, cyf, dep, lit || hideOn, WL, LTd, camX, camY); drawWorksGL(r, cxf, cyf, dep, LTd, camX, camY, shA);
      if (AT.props) seenDecor(camX, camY, e => { const sk = hideOn ? seeThing(e) : 1; if (!sk) return; const L = hideOn ? shaded(LT0(e.x, e.y + 3), sk) : LT(e.x, e.y + 3), d = dep(e.sort - cyf); if (e.sign) { const q = SIGNS.at[e.t]; r.sprite(Math.round(e.x - q[2] / 2) - cxf, e.y - e.up - q[3] - cyf, q[2], q[3], AT.signs[0] + q[0], AT.signs[1] + q[1], d, null, L); return; } const p = e.p; r.sprite(Math.round(e.x - p.w / 2) - cxf, Math.round(e.y - e.up) - p.h + 1 - cyf, p.w, p.h, AT.props[0] + p.x, AT.props[1] + p.y, d, null, e.out ? shaded(L, 0.5) : L); });
      for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
        if (!wallAt(tx, ty)) continue;
        const h = (tx * 7 + ty * 13) & 3, x = tx * TILE - cxf, y = ty * TILE - cyf, d = dep(y + TILE);
        const ws = stains.wallSlot(tx, ty, false);
        let stT = null, stF = null;
        if (ws >= 0) { const [ox, oy] = stains.wallOrigin(ws); stT = stBuf; stT[0] = ox; stT[1] = oy; stT[2] = 0; stT[3] = TILE; stF = stBuf2; stF[0] = ox; stF[1] = oy + TILE; stF[2] = 0; stF[3] = WALL_H; }
        // walls are lit per pixel from the light map (front faces from the ground in front, tops from their open sides)
        if (!wallAt(tx, ty + 1)) r.sprite(x, y + TILE - WALL_H, TILE, WALL_H, AT.front + h * TILE, wallV(skinFAt(tx, ty)), d, stF, WL);
        r.sprite(x, y - WALL_H, TILE, TILE, AT.top + h * TILE, wallV(skinAt(tx, ty)), d, stT, WL);
        if (!wallAt(tx, ty - 1)) r.rect(x, y - WALL_H, TILE, 1, d - E, EC_TOP, !!WL);
        if (!wallAt(tx - 1, ty)) r.rect(x, y - WALL_H, 1, TILE, d - E, EC_LEFT, !!WL);
        if (!wallAt(tx + 1, ty)) r.rect(x + TILE - 1, y - WALL_H, 1, TILE + WALL_H, d - E, EC_RIGHT, !!WL);
      }
      for (const [tx, ty] of torches) {
        const bx = tx * TILE + 8 - cxf, by = ty * TILE + 12 - cyf;
        if (bx < -20 || bx > CW + 20 || by < -10 || by > CH + 40) continue;
        r.sprite(bx - 4, by - 29, 9, 30, AT.torch, AY, dep(by), null, LT(bx + cxf, by + cyf + 2));
      }
      const person = () => {
      const mine = pl === ME; if (!mine) { plDraw.x = pl.x; plDraw.y = pl.y + pl.limpY - (pl.aloft || 0); if (!pl.down) r.shadow(pl.x - cxf - 9, pl.y - cyf - 3, 18, 6, AT.shadow, AY, shA(pl.x, pl.y)); }
      if (!pl.down && (seen || !mine)) {
        const LY = mine ? AT.plY : lookCell(seq[pl.anim][0] + pl.frame); if (LY === -1) return;
        const col = seq[pl.anim][0] + pl.frame, x = plDraw.x - cxf - S.w / 2, y = plDraw.y - cyf - S.foot, d = dep(pl.y - cyf);
        const pL = LT(pl.x, pl.y - 2), plt = pL && [pL[0], pL[1], pL[2]];
        let st = null;
        if (plStain >= 0) { st = stBuf; st[0] = stains.ex(plStain); st[1] = stains.ey(plStain) + pl.face * S.h; st[2] = AT.suvY - LY; st[3] = -1; }
        const bo = (pl.face * S_COLS + col) * 4, sb = plBB || BB.survivor;
        if (sb[bo + 2] > sb[bo]) r.sprite(x + sb[bo], y + sb[bo + 1], sb[bo + 2] - sb[bo], sb[bo + 3] - sb[bo + 1], col * S.w + sb[bo], LY + pl.face * S.h + sb[bo + 1], d, st, plt);
        { const wd = pl.aloft ? 0 : wetDeep(pl.x, pl.y); if (wd) wading(plDraw.x - cxf, plDraw.y - cyf, wd, time, (X, Y, w, h, c) => r.rect(X, Y, w, h, d - 8 * E, c, lit)); }
        if (mine) drawTurnBar(r, x, y);
        const sill = overSill(), gd = sill ? Math.min(d, dep(sill - cyf) - 5 * E) : d;      // (in front of the window it's held over)
        const h = heldPose(col);
        if (h) { const o = h.bo; if (gb0[o + 2] > gb0[o]) r.sprite(x + h.x + gb0[o], y + h.y + gb0[o + 1], gb0[o + 2] - gb0[o], gb0[o + 3] - gb0[o + 1], h.u + gb0[o] + itemU(h.row), itemV(h.row) + gb0[o + 1], h.behind ? d + 3 * E : gd - 3 * E, null, plt); }
        const gp = gunPose(col, x, y, cxf, cyf);
        if (gp) {
          const A = mine ? gunInSlot(gp.G, gp.u, gp.v) : gunCell(gp.G, gp.u, gp.v), C = A.cell;
          r.sprite(gp.px - C / 2, gp.py - C / 2, C, C, mine ? AT.gunSlot.x + gp.u : A.x, mine ? AT.gunSlot.y + gp.v : A.y, gp.behind ? d + 4 * E : gd - 4 * E, null, plt);
          if (!gp.behind) for (const hd of gp.hands) {
            const c = gunHandColor(), lt = plt || [1, 1, 1], sh = (k, m) => [c[0] * m * lt[0], c[1] * m * lt[1], c[2] * m * lt[2]];
            r.rect(Math.round(hd[0]) - 1, Math.round(hd[1]) - 1, 2, 2, gd - 5 * E, sh(0, 1));
            r.rect(Math.round(hd[0]), Math.round(hd[1]), 1, 1, gd - 5.5 * E, sh(0, 0.72));
            if (hd[2]) {                               // a magazine in the hand (brass showing on top when it has rounds)
              r.rect(Math.round(hd[0]) - 1, Math.round(hd[1]) + 1, 2, 4, gd - 6 * E, [62 * lt[0], 66 * lt[1], 76 * lt[2]]);
              r.rect(Math.round(hd[0]) - 1, Math.round(hd[1]) + 4, 2, 1, gd - 6.2 * E, [40 * lt[0], 42 * lt[1], 48 * lt[2]]);
              r.rect(Math.round(hd[0]) - 1, Math.round(hd[1]) + 1, 1, 1, gd - 6.4 * E, hd[2] === 2 ? [226 * lt[0], 176 * lt[1], 70 * lt[2]] : [110 * lt[0], 114 * lt[1], 122 * lt[2]]);
            }
          }
        }
      } else if (pl.down && pPartsCanvas) {
        if (!prag.count) prag.spawn(pl.x, pl.y, 0, 0, pl.face, 0, pl.x - 1, pl.y, 0.15);          // (never a shadow or a name with nobody under it)
        // you, as a ragdoll: your own parts sheet, one cell per part and angle
        const [bx, by] = isHalf(pl) ? partAt(103) : mine ? [0, AT.ppY] : partsSlot(); if (by < 0) return;
        const P = prag.parts(0, partBuf);
        if (prag.height(0) > 2) r.shadow(prag.x[3] - cxf - 9, prag.groundY(0) - cyf - 3, 18, 6, AT.shadow, AY, shA(prag.x[3], prag.groundY(0)));
        for (let o = 0; o < NPARTS; o++) {
          const p = window.Ragdolls.ORDER[o], e = P[p]; if (prag.miss[0] & (1 << p)) continue;
          r.sprite(e[0] - cxf - PC / 2, e[1] - cyf - PC / 2, PC, PC, bx + e[2] * PC, by + p * PC, dep(e[3] - cyf) + 0.003 - o * 3 * E, null, LT(e[0], e[3]));
        }
      }
      };
      if (!bossOn() && !ME.stow) person(); for (const w of folk) if (w !== ME) { if (!w.stow && w.x > camX - 40 && w.x < camX + CW + 40 && w.y > camY - 20 && w.y < camY + CH + 60 && seeW(w) > 0) try { as(w, person); } catch (e) { NET.lastError = 'drawing ' + w.name + ': ' + (e && e.stack || e); } else w._.lgs = null; }
      for (const o of monsters) if (!o.hide && o.x > camX - 130 && o.x < camX + CW + 130 && o.y > camY - 30 && o.y < camY + CH + 240 && seeK(o.x, o.sy || o.y) > 0) drawMonsterGL(r, o, cxf, cyf, dep(o.y - cyf), LT(o.x, (o.sy || o.y) - 2));
      plDraw.x = prx; plDraw.y = pry + pl.limpY - (pl.aloft || 0);
      const gb = S.items.gbox;
      for (const e of hereNow().items) {
        if (e.x < camX - 24 || e.x > camX + CW + 24 || e.y < camY - 24 || e.y > camY + CH + 48 || !seeK(e.x, e.y, 3)) continue;
        const row = ITEM_ROW[e.it.key], ai = ((Math.round(e.a) % GA) + GA) % GA, o = (row * GA * 2 + ai) * 4;
        r.shadow(e.x - cxf - 5, e.y - cyf - 2, 10, 4, AT.ishadow, AY, Math.max(0.25, 1 - e.z / 40));
        if (gb[o + 2] > gb[o]) r.sprite(e.x - cxf - GC / 2 + gb[o], e.y - e.z - (e.hopAt ? hopZ(e) : 0) - cyf - GC / 2 - 1 + gb[o + 1], gb[o + 2] - gb[o], gb[o + 3] - gb[o + 1], ai * GC + gb[o] + itemU(row), itemV(row) + gb[o + 1], dep(e.y - cyf) + 0.0005, null, LT(e.x, e.y));
      }
      for (let k = 0; k < nAg; k++) {
        const i = qBuf[k]; if (horde.kind[i] === 1) { drawKanGL(r, kanLook(i), horde.x[i], horde.y[i] - kans.zOf(i), cxf, cyf, dep(horde.y[i] - cyf), LT(horde.x[i], horde.y[i] - 2)); continue; } if (horde.kind[i]) { drawTikiGL(r, tikis.look(i), horde.x[i], horde.y[i], cxf, cyf, dep(horde.y[i] - cyf), LT(horde.x[i], horde.y[i] + (posing(i) ? 3 : -2))); continue; }
        const col = agentCol(i, time), f = horde.face[i];
        const x = horde.x[i] - cxf - S.w / 2 + jolt(i), y = horde.y[i] - cyf - S.foot - horde.aloft[i];
        const d = dep(horde.y[i] - cyf) + (horde.alive[i] ? 0 : 0.012);
        let st = null; const zs = horde.stain[i];
        const ty = horde.arm[i] ? tikiSlot(i) : -1, zy = ty >= 0 ? ty : AT.zombieY[horde.variant[i]];
        if (zs >= 0) { st = stBuf; st[0] = stains.ex(zs); st[1] = stains.ey(zs) + f * S.h; st[2] = AT.zuvY - zy; st[3] = -1; }
        if (horde.wet && !(horde.aloft[i] > 0)) { const wd = horde.wet[Math.floor(horde.y[i] / TILE) * MW + Math.floor(horde.x[i] / TILE)] ? wetDeep(horde.x[i], horde.y[i]) : 0; if (wd) wading(horde.x[i] - cxf + jolt(i), horde.y[i] - cyf, wd, time, (X, Y, w, h, c) => r.rect(X, Y, w, h, d - 2 * E, c, lit)); }
        if (ty >= 0) { r.sprite(x, y, S.w, S.h, AT.tikiX + col * S.w, zy + f * S.h, d, st, madTint(i, LT(horde.x[i], horde.y[i] - 2))); continue; }
        const zb = BB.zombie, bo = (f * Z_COLS + col) * 4;
        if (zb[bo + 2] > zb[bo]) r.sprite(x + zb[bo], y + zb[bo + 1], zb[bo + 2] - zb[bo], zb[bo + 3] - zb[bo + 1], col * S.w + zb[bo], AT.zombieY[horde.variant[i]] + f * S.h + zb[bo + 1], d, st, madTint(i, LT(horde.x[i], horde.y[i] - 2)));
      }
      // things that aren't there (a head injury): drawn like anyone else, a little too dark, gone in a flicker
      for (const G of ghosts) {
        if (!ghostShown(G)) continue;
        const c = ghostCell(G), x = G.x - cxf - S.w / 2, y = G.y - cyf - S.foot, L = LT(G.x, G.y - 2) || [1, 1, 1], k = G.real ? 1 : G.kind === 'man' ? 0.2 : 0.62;
        r.shadow(G.x - cxf - 9, G.y - cyf - 3, 18, 6, AT.shadow, AY, 0.7);
        r.sprite(x, y, S.w, S.h, c[0] * S.w, (G.kind === 'man' ? 0 : AT.zombieY[G.v]) + c[1] * S.h, dep(G.y - cyf), null, [L[0] * k, L[1] * k, L[2] * k * (G.real ? 1 : 1.15)]);
        if (G.gun && G.real) { const Q = GN.DEFS.ak47, a = Math.atan2(pl.y - G.y, pl.x - G.x), [u, v] = GN.cellOf(Q, a, 0), A = gunCell(Q, u, v), hb = (G.face * S_COLS + c[0]) * 3, hx = x + S.hands[hb] + 0.5, hy = y + S.hands[hb + 1] + 0.5 - (G.face === 3 ? 13 : 0); r.sprite(hx - A.cell / 2, hy - A.cell / 2, A.cell, A.cell, A.x, A.y, dep(G.y - cyf) + (G.face === 3 ? 0.0004 : -0.0004), null, L); }
      }
      for (let i = 0; i < rag.count; i++) {
        const gy = rag.groundY(i), gx = rag.x[i * 8 + 3];
        if (gx < camX - 40 || gx > camX + CW + 40 || gy < camY - 40 || gy > camY + CH + 60 || !seeK(gx, gy)) continue;
        if (rag.height(i) > 2) r.shadow(gx - cxf - 9, gy - cyf - 3, 18, 6, AT.shadow, AY);
        // every part sorts by where it lies on the ground: walls hide the parts behind them, cover nothing in front
        const P = rag.parts(i, partBuf), [ucol, vrow] = partAt(rag.variant[i]), other = rag.variant[i] >= 100;
        for (let o = 0; o < NPARTS; o++) {
          const p = window.Ragdolls.ORDER[o], e = P[p];
          if (rag.miss[i] & (1 << p)) continue;                          // cut off before it died
          const pb = BB.parts, po = (p * S.parts.angles + e[2]) * 4;
          if (other) { r.sprite(e[0] - cxf - PC / 2, e[1] - cyf - PC / 2, PC, PC, ucol + e[2] * PC, vrow + p * PC, dep(e[3] - cyf) + 0.003 - o * 3 * E, null, LT(e[0], e[3])); continue; }
          if (pb[po + 2] > pb[po]) r.sprite(e[0] - cxf - PC / 2 + pb[po], e[1] - cyf - PC / 2 + pb[po + 1], pb[po + 2] - pb[po], pb[po + 3] - pb[po + 1], e[2] * PC + pb[po], vrow + p * PC + pb[po + 1], dep(e[3] - cyf) + 0.003 - o * 3 * E, null, LT(e[0], e[3]));
        }
      }
      // gibs: cut-off parts tumbling or lying around (zombie parts sheet, or yours)
      for (const gbt of gore.gibs) {
        if (gbt.x < camX - 30 || gbt.x > camX + CW + 30 || gbt.y < camY - 30 || gbt.y > camY + CH + 50 || !seeK(gbt.x, gbt.y, 3)) continue;
        const ai = Math.floor(gbt.a) % S.parts.angles;
        if (gbt.z > 2) r.shadow(gbt.x - cxf - 5, gbt.y - cyf - 2, 10, 4, AT.ishadow, AY, shA(gbt.x, gbt.y) * 0.8);
        const [u0, v0] = gbt.src === 1 ? [0, AT.ppY] : partAt(gbt.variant), v = v0 + gbt.part * PC;
        r.sprite(gbt.x - cxf - PC / 2, gbt.y - gbt.z - cyf - PC / 2, PC, PC, u0 + ai * PC, v, dep(gbt.y - cyf) + 0.002, null, LT(gbt.x, gbt.y));
      }
      if (light.live && over.glow) { gunLampNow(); r.moving(light.now, light.ox, light.oy, light.res, light.now.length ? light.standing(light.ox, light.oy, light.cw / light.res, light.ch / light.res) : null); }
      r.end();
    } else {
      if (!pl.down) g.drawImage(SH_P, Math.round(plDraw.x - camX - 9), Math.round(plDraw.y - camY - 3));
      if (pl.ring.a >= 0.02 && !pl.down) {
        const [u, v] = ringCell(); g.globalAlpha = pl.ring.a;
        g.drawImage(RING, u, v, S.ring.w, S.ring.h, Math.round(pl.x - camX - S.ring.w / 2), Math.round(pl.y - camY - S.ring.h / 2), S.ring.w, S.ring.h);
        g.globalAlpha = 1;
      }
      for (let k = 0; k < nAg; k++) { const i = qBuf[k]; if (horde.alive[i]) { if (horde.kind[i] === 1) g.drawImage(SH_P, Math.round(horde.x[i] - camX - 23), Math.round(horde.y[i] - camY - 8), 46, 15); else if (!posing(i)) g.drawImage(SH_P, Math.round(horde.x[i] - camX - 9), Math.round(horde.y[i] - camY - 3)); } }
      for (const c of tikis.dead) drawTikiCell(g, tikis.corpse(c), c.x, c.y, camX, camY); for (const f of tikis.fakes) drawTikiCell(g, FAKE(f), f.x, f.y, camX, camY);
      for (const c of kans.dead) drawKanCell(g, kanCorpse(c), c.x, c.y, camX, camY); for (const o of monsters) if (!o.hide) drawMonsterCell(g, o, camX, camY);
      boom.drawLow(g, camX, camY); DOTS.hold = true; fx.draw(g, camX, camY, 'low'); if (lit) fx.draw(g, camX, camY, 'high', false); DOTS.hold = false; DOTS.flush();
      let n = 0;
      for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) if (fixedAt(tx, ty)) keyBuf[n++] = Math.floor((ty + 1) * TILE * 8) * SHIFT + ID_WALL + ty * MW + tx;
      for (let k = 0; k < torches.length; k++) {
        const [tx, ty] = torches[k], bx = tx * TILE + 8, by = ty * TILE + 12;
        if (bx > camX - 20 && bx < camX + CW + 20 && by > camY - 10 && by < camY + CH + 40) keyBuf[n++] = Math.floor(by * 8) * SHIFT + ID_TORCH + k;
      }
      keyBuf[n++] = Math.floor(Math.max(0, pl.down ? prag.groundY(0) : pl.y) * 8) * SHIFT + ID_PLAYER;
      for (let k = 0; k < gore.gibs.length && n < CAP; k++) { const gb1 = gore.gibs[k]; if (gb1.x > camX - 30 && gb1.x < camX + CW + 30 && gb1.y > camY - 30 && gb1.y < camY + CH + 50 && seeK(gb1.x, gb1.y, 3)) keyBuf[n++] = Math.floor(Math.max(0, gb1.y) * 8) * SHIFT + ID_GIB + k; }
      const nearI = hereNow().items; for (let k = 0; k < nearI.length && n < CAP; k++) { const e = nearI[k]; if (e.x > camX - 24 && e.x < camX + CW + 24 && e.y > camY - 24 && e.y < camY + CH + 48 && seeK(e.x, e.y, 3)) keyBuf[n++] = Math.floor(Math.max(0, e.y) * 8 - 1) * SHIFT + ID_ITEM + k; }
      for (let i = 0; i < rag.count && n < CAP; i++) {
        const gy = rag.groundY(i), gx = rag.x[i * 8 + 3];
        if (gx < camX - 40 || gx > camX + CW + 40 || gy < camY - 40 || gy > camY + CH + 60 || !seeK(gx, gy)) continue;
        keyBuf[n++] = Math.floor(Math.max(0, gy) * 8) * SHIFT + ID_RAG + i;
      }
      for (let k = 0; k < nAg && n < CAP; k++) { const i = qBuf[k]; keyBuf[n++] = Math.floor(Math.max(0, horde.y[i]) * 8) * SHIFT + i; }
      const personCanvas = () => {
        if (pl.down) {
          if (pPartsCanvas) { const P = prag.parts(0, partBuf); for (const p of window.Ragdolls.ORDER) { const e = P[p]; if (prag.miss[0] & (1 << p)) continue; g.drawImage(pPartsCanvas, e[2] * PC, p * PC, PC, PC, Math.round(e[0] - camX - PC / 2), Math.round(e[1] - camY - PC / 2), PC, PC); } }
        } else {
          const col = seq[pl.anim][0] + pl.frame, x = Math.round(plDraw.x - camX - S.w / 2), y = Math.round(plDraw.y - camY - S.foot);
          const look = plSheet || SURV, h = heldPose(col);
          const held = () => { if (h && ITEMG.complete) g.drawImage(ITEMG, h.u, h.row * GC, GC, GC, x + h.x, y + h.y, GC, GC); };
          const gp = gunPose(col, x, y, camX, camY), GSh = gp && GN.sheet(gp.G), C = GSh ? GSh.cell : 0, GS = GSh && GSh.canvas;
          const gunDraw = () => {
            GSh.image(gp.u, gp.v); g.drawImage(GS, gp.u, gp.v, C, C, Math.round(gp.px - C / 2), Math.round(gp.py - C / 2), C, C);
            if (!gp.behind) for (const hd of gp.hands) {
              const c = gunHandColor();
              g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`; g.fillRect(Math.round(hd[0]) - 1, Math.round(hd[1]) - 1, 2, 2);
              g.fillStyle = `rgb(${c[0] * 0.72 | 0},${c[1] * 0.72 | 0},${c[2] * 0.72 | 0})`; g.fillRect(Math.round(hd[0]), Math.round(hd[1]), 1, 1);
              if (hd[2]) {
                g.fillStyle = '#3e424c'; g.fillRect(Math.round(hd[0]) - 1, Math.round(hd[1]) + 1, 2, 4);
                g.fillStyle = '#282a30'; g.fillRect(Math.round(hd[0]) - 1, Math.round(hd[1]) + 4, 2, 1);
                g.fillStyle = hd[2] === 2 ? '#e2b046' : '#6e727a'; g.fillRect(Math.round(hd[0]) - 1, Math.round(hd[1]) + 1, 1, 1);
              }
            }
          };
          if (h && h.behind) held();
          if (gp && gp.behind) gunDraw();
          if (plStain >= 0 && stains.stats.paints) drawStained(g, [look], SUV, col, pl.face, x, y, plStain);
          else drawFrame(g, look, col, pl.face, x, y);
          { const wd = pl.aloft ? 0 : wetDeep(pl.x, pl.y); if (wd) wading(plDraw.x - camX, plDraw.y - camY, wd, time, (X, Y, w, h, c) => { g.fillStyle = `rgb(${c})`; g.fillRect(X, Y, w, h); }); }
          const front = () => { if (h && !h.behind) held(); if (gp && !gp.behind) gunDraw(); };
          if (pl.lateGun) pl.lateGun = front; else front();
        }
      };
      for (let k = 0; k < folk.length && k < 400; k++) { const w = folk[k]; if (w === ME) continue; if (w.x > camX - 40 && w.x < camX + CW + 40 && w.y > camY - 20 && w.y < camY + CH + 60 && seeK(w.x, w.y)) keyBuf[n++] = Math.floor(Math.max(0, w.down ? w._.rag.groundY(0) : w.y) * 8) * SHIFT + ID_MATE + k; else w._.lgs = null; }
      doorCells.length = 0; if (works.list.length && workArt()) for (const p of hereNow().works) if (workSeen(p, camX, camY) && n < CAP) { if (p.D.flat && !p.D.wire && !p.D.stands) { drawWorkCell(g, p, camX, camY); continue; } let foot = p.y; workParts(p, (k, x, y, f) => { foot = f; }); keyBuf[n++] = Math.floor(Math.max(0, foot + (p.on ? 0.4 : 0)) * 8) * SHIFT + ID_DOOR + doorCells.length; doorCells.push([p, 'work']); }
      for (const d of doors.around(camX - 48, camY - 48, camX + CW + 48, camY + CH + 66)) if (d.cx > camX - 30 && d.cx < camX + CW + 30 && d.cy > camY - 30 && d.cy < camY + CH + 50) { if (n < CAP) { keyBuf[n++] = Math.floor((d.ty * TILE + (d.across ? 0.5 : 1)) * 8) * SHIFT + ID_DOOR + doorCells.length; doorCells.push([d]); } if (d.across && n < CAP) { keyBuf[n++] = Math.floor((d.ty + 1) * TILE * 8) * SHIFT + ID_DOOR + doorCells.length; doorCells.push([d, 'roof']); } doors.strips(d, (...q) => { if (n < CAP) { keyBuf[n++] = Math.floor(q[3] * 8) * SHIFT + ID_DOOR + doorCells.length; doorCells.push([d, ...q]); } }); }
      for (const w of folk) { w.lateGun = null; if (n >= CAP || w.x < camX - 40 || w.x > camX + CW + 40 || w.y < camY - 20 || w.y > camY + CH + 60 || (w !== ME ? !seeW(w) : bossOn())) continue; const y = as(w, overSill); if (y) { w.lateGun = true; keyBuf[n++] = Math.floor(y * 8) * SHIFT + ID_DOOR + doorCells.length; doorCells.push([w, 'gun']); } }
      if (MAP.decor && PROPG && PROPG.complete) seenDecor(camX, camY, e => { if (n < CAP && (!hideOn || seeThing(e) > 0)) { keyBuf[n++] = Math.floor(Math.max(0, e.sort) * 8 + (e.B ? 0 : 1)) * SHIFT + ID_DOOR + doorCells.length; doorCells.push([e, 'decor']); } });
      const list = keyBuf.subarray(0, n); list.sort();
      for (let k = 0; k < n; k++) {
        const id = list[k] % SHIFT;
        if (id >= ID_DOOR) { const q = doorCells[id - ID_DOOR]; if (q[1] === 'gun') { if (typeof q[0].lateGun === 'function') q[0].lateGun(); } else if (q[1] === 'work') drawWorkCell(g, q[0], camX, camY); else if (q[1] === 'decor') { const e = q[0], p = e.p; if (e.sign) { if (!SIGNS) SIGNS = CT.signSheet((w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }); const a = SIGNS.at[e.t]; g.drawImage(SIGNS.canvas, a[0], a[1], a[2], a[3], Math.round(e.x - a[2] / 2 - camX), Math.round(e.y - e.up - a[3] - camY), a[2], a[3]); } else g.drawImage(PROPG, p.x, p.y, p.w, p.h, Math.round(e.x - p.w / 2) - camX, Math.round(e.y - e.up) - p.h + 1 - camY, p.w, p.h); } else drawDoorCell(g, q, camX, camY); }
        else if (id >= ID_MATE) { as(folk[id - ID_MATE], () => { plDraw.x = pl.x; plDraw.y = pl.y + pl.limpY - (pl.aloft || 0); if (!pl.down) g.drawImage(SH_P, Math.round(pl.x - camX - 9), Math.round(pl.y - camY - 3)); personCanvas(); }); plDraw.x = prx; plDraw.y = pry + pl.limpY - (pl.aloft || 0);
        } else if (id >= ID_GIB) {
          const gbt = gore.gibs[id - ID_GIB], ai = Math.floor(gbt.a) % S.parts.angles;
          const src = gbt.src === 1 ? pPartsCanvas : partIm(gbt.variant), v = (gbt.src === 1 ? 0 : partRow(gbt.variant)) + gbt.part * PC;
          if (src) g.drawImage(src, ai * PC, v, PC, PC, Math.round(gbt.x - camX - PC / 2), Math.round(gbt.y - gbt.z - camY - PC / 2), PC, PC);
        } else if (id >= ID_ITEM) {
          const e = nearI[id - ID_ITEM], row = ITEM_ROW[e.it.key], ai = ((Math.round(e.a) % GA) + GA) % GA;
          g.globalAlpha = Math.max(0.25, 1 - e.z / 40); g.drawImage(SH_I, Math.round(e.x - camX - 5), Math.round(e.y - camY - 2)); g.globalAlpha = 1;
          if (ITEMG.complete) g.drawImage(ITEMG, ai * GC, row * GC, GC, GC, Math.round(e.x - camX - GC / 2), Math.round(e.y - e.z - (e.hopAt ? hopZ(e) : 0) - camY - GC / 2 - 1), GC, GC);
        } else if (id >= ID_TORCH) {
          const [tx, ty] = torches[id - ID_TORCH];
          g.drawImage(TORCH, Math.round(tx * TILE + 4 - camX), Math.round(ty * TILE - 17 - camY));
        } else if (id === ID_PLAYER) { if ((pl.down || seen) && !bossOn()) personCanvas();
        } else if (id >= ID_RAG) {
          const i = id - ID_RAG, P = rag.parts(i, partBuf), vrow = partRow(rag.variant[i]);
          if (rag.height(i) > 2) g.drawImage(SH_P, Math.round(rag.x[i * 8 + 3] - camX - 9), Math.round(rag.groundY(i) - camY - 3));
          for (const p of window.Ragdolls.ORDER) {
            const e = P[p]; if (rag.miss[i] & (1 << p)) continue;
            g.drawImage(partIm(rag.variant[i]), e[2] * PC, vrow + p * PC, PC, PC, Math.round(e[0] - camX - PC / 2), Math.round(e[1] - camY - PC / 2), PC, PC);
          }
        } else if (id >= ID_WALL) {
          const c = id - ID_WALL, tx = c % MW, ty = (c / MW) | 0, h = (tx * 7 + ty * 13) & 3, x = tx * TILE - camX, y = ty * TILE - camY;
          if (solid[c] === 2) { drawWindowCanvas(g, doors.at(tx, ty), x, y, h); continue; }
          if (!wallAt(tx, ty + 1)) g.drawImage(WALLS.front[h + 4 * skinFAt(tx, ty)], x, y + TILE - WALL_H);
          g.drawImage(WALLS.top[h + 4 * skinAt(tx, ty)], x, y - WALL_H);
          const ws = stains.wallSlot(tx, ty, false);
          if (ws >= 0 && stCanvas) {
            const [ox, oy] = stains.wallOrigin(ws);
            g.drawImage(stCanvas, ox, oy, TILE, TILE, x, y - WALL_H, TILE, TILE);
            if (!wallAt(tx, ty + 1)) g.drawImage(stCanvas, ox, oy + TILE, TILE, WALL_H, x, y + TILE - WALL_H, TILE, WALL_H);
          }
          if (!wallAt(tx, ty - 1)) { g.fillStyle = '#b5ad97'; g.fillRect(x, y - WALL_H, TILE, 1); }
          if (!wallAt(tx - 1, ty)) { g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x, y - WALL_H, 1, TILE); }
          if (!wallAt(tx + 1, ty)) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + TILE - 1, y - WALL_H, 1, TILE + WALL_H); }
        } else {
          const i = id; if (horde.kind[i] === 1) { drawKanCell(g, kanLook(i), horde.x[i], horde.y[i] - kans.zOf(i), camX, camY); continue; } if (horde.kind[i]) { drawTikiCell(g, tikis.look(i), horde.x[i], horde.y[i], camX, camY); continue; } const col = agentCol(i, time);
          const x = Math.round(horde.x[i] - camX - S.w / 2 + jolt(i)), y = Math.round(horde.y[i] - camY - S.foot - horde.aloft[i]);
          const zk = horde.arm[i] ? tikiArmour(i) : null, zim = zk && tikiSheet(zk, i) || ZOMB[horde.variant[i]];
          if (horde.stain[i] >= 0) drawStained(g, [zim], ZUV, col, horde.face[i], x, y, horde.stain[i]);
          else drawFrame(g, zim, col, horde.face[i], x, y);
        }
      }
    }

    if (!useGL) for (const G of ghosts) {
      if (!ghostShown(G)) continue;
      const c = ghostCell(G); g.globalAlpha = 0.75; if (G.real) g.globalAlpha = 1; else if ('filter' in g) g.filter = G.kind === 'man' ? 'brightness(.22)' : 'brightness(.6)';
      drawFrame(g, G.kind === 'man' ? SURV : ZOMB[G.v], c[0], c[1], Math.round(G.x - camX - S.w / 2), Math.round(G.y - camY - S.foot)); g.globalAlpha = 1; if ('filter' in g) g.filter = 'none';
    }
    // ---- top layer: fire, sparks, light, reticle, debug
    const topSep = useGL || lit || hideOn; if (topCanvas.hidden === topSep) topCanvas.hidden = !topSep;                     // in the dark, fire and sparks sit above the light layer
    const tg = topSep ? tctx : g;
    tctx.clearRect(0, 0, CW, CH);
    if (torches.length) {
      tg.globalCompositeOperation = topSep ? 'source-over' : 'lighter';
      for (const [tx, ty] of torches) {
        const bx = tx * TILE + 8 - camX, by = ty * TILE + 12 - 26 - camY;
        if (bx < -64 || bx > CW + 64 || by < -64 || by > CH + 64) continue;
        tg.globalAlpha = (topSep ? 0.42 : 0.55) + Math.sin(time * 9 + tx) * 0.08 + Math.sin(time * 23 + ty) * 0.05;
        tg.drawImage(GLOW, Math.round(bx - GLOW.width / 2), Math.round(by - GLOW.height / 2 + 10));
      }
      tg.globalAlpha = 1; tg.globalCompositeOperation = 'source-over';
      torchT -= 1 / 60;
      if (torchT <= 0) {
        torchT = 0.035;
        for (const [tx, ty] of torches) {
          const bx = tx * TILE + 8, by = ty * TILE + 12;
          if (Math.abs(bx - cam.x) > VW / 2 + 60 || Math.abs(by - cam.y) > VH / 2 + 80) continue;
          fx.emit('flame', bx, by, {z: 24});
          if (Math.random() < .12) fx.emit('ember', bx, by, {z: 28});
          if (Math.random() < .05) fx.emit('smoke', bx, by, {z: 34});
        }
      }
    }
    if (NET.wantSpot) drawSpot(tg, camX, camY);
    boom.draw(tg, camX, camY, CW, CH);               // (smoke hides the torches too)
    fx.draw(tg, camX, camY, 'high', topSep && lit ? true : undefined);   // in the dark only fire and sparks glow on top
    if (hideOn) { drawShots(tg, camX, camY); maskTop(tctx, camX, camY, !wholeNow()); if (!wholeNow() && sky.on.length && skyG) maskTop(skyG, camX, camY, false); }          // (what flies and burns where you can't see it doesn't show either)
    if (view.debug) {                                  // whose side the ones against you are on: a box in their team's colour
      const box = (n, x, y) => { const X = Math.round(x - camX), Y = Math.round(y - camY); tg.fillStyle = '#000'; tg.fillRect(X - 5, Y - 9, 11, 9); tg.fillStyle = teamColour(n); tg.fillRect(X - 4, Y - 8, 9, 7); };
      for (const w of folk) if (w !== ME && w.team !== ME.team && !(w.down && w.down.dead) && Math.abs(w.x - cam.x) < VW / 2 + 20 && Math.abs(w.y - cam.y) < VH / 2 + 50) box(w.team, w.x, w.y - (view.teams ? 51 : 40)); if (horde.odd || ME.team === 1) for (let k = 0; k < nAg; k++) { const i = qBuf[k]; if (horde.alive[i] && horde.team[i] !== ME.team && horde.team[i] !== 1) box(horde.team[i], horde.x[i], horde.y[i] - (view.teams ? 51 : 40)); }
    }
    if (view.teams) {
      tg.font = '8px "Pixelify Sans",Rubik,sans-serif'; tg.textAlign = 'center'; const tag = (n, x, y) => { const X = Math.round(x - camX), Y = Math.round(y - camY); tg.fillStyle = 'rgba(0,0,0,.75)'; tg.fillRect(X - 4, Y - 8, 9, 10); tg.fillStyle = teamColour(n); tg.fillText(String(n), X + 0.5, Y); };
      for (let k = 0; k < nAg; k++) { const i = qBuf[k]; if (horde.alive[i]) tag(horde.team[i], horde.x[i], horde.y[i] - 42); } for (const w of folk) if (!(w.down && w.down.dead) && Math.abs(w.x - cam.x) < VW / 2 + 20 && Math.abs(w.y - cam.y) < VH / 2 + 50) tag(w.team, w.x, w.y - 42); tg.textAlign = 'left';
    }
    if (mode === 'horde' && view.roles) {
      for (let k = 0; k < nAg; k++) {
        const i = qBuf[k]; if (!horde.alive[i]) continue;
        const mx = Math.round(horde.x[i] - camX), my = Math.round(horde.y[i] - camY) - 44;
        tg.fillStyle = ROLE_COL[horde.role[i]];
        tg.fillRect(mx - 1, my, 3, 3);
        if (horde.reroute[i] > 0) { tg.fillStyle = '#7dff6a'; tg.fillRect(mx - 3, my + 1, 1, 1); tg.fillRect(mx + 3, my + 1, 1, 1); tg.fillRect(mx, my - 2, 1, 1); }
        if (horde.sprinter[i] && horde.sprinters) {
          tg.fillStyle = 'rgba(0,0,0,.6)'; tg.fillRect(mx - 4, my + 4, 9, 2);
          tg.fillStyle = horde.sprinting[i] ? '#ffb020' : '#58c8ff'; tg.fillRect(mx - 4, my + 4, Math.round(9 * horde.stamina[i]), 2);
        }
      }
      const mark = (t, col) => { if (!t) return; const x = t[0] * TILE + 8 - camX, y = t[1] * TILE + 8 - camY; tg.strokeStyle = col; tg.strokeRect(x - 5.5, y - 5.5, 11, 11); tg.strokeRect(x - 2.5, y - 2.5, 5, 5); };
      horde.flankTargets.forEach((t, k) => mark(t, k % 2 ? ROLE_COL[1] : ROLE_COL[1]));
      mark(horde.predTarget, ROLE_COL[3]);
    }
    if (!useGL && pl.tbar.a >= 0.02) {
      const B = pl.tbar, bx = Math.round(pl.x - camX - S.bar.w / 2), by = Math.round(pl.y - camY - S.foot) + 2;
      const fw = Math.round(S.bar.w * Math.min(1, Math.max(0, B.fill)));
      tg.globalAlpha = B.a; tg.drawImage(BAR, 0, 0, S.bar.w, S.bar.h, bx, by, S.bar.w, S.bar.h);
      if (fw > 0) tg.drawImage(BAR, 0, S.bar.fillY, fw, S.bar.fillH, bx, by, fw, S.bar.fillH);
      tg.globalAlpha = 1;
    }
    if (chView) chView.draw(tg, camX, camY); drawSlashes(tg, camX, camY); if (bolts.length) drawBolts(tg, 1 / 60, camX, camY); if (tikis.by.size || tikis.air.length) drawTongues(tg, camX, camY); boom.veil(tg, camX, camY, CW, CH); drawMarked(tg, camX, camY); drawMeleeHints(tg, camX, camY);
    drawItemOverlays(tg, camX, camY); drawPlan(tg, camX, camY); drawRange(tg); if (!plan && pl.use && pl.use.at) drawWorkBar(tg, camX, camY);
    if (!drawGunTop(tg, camX, camY) && (mouse.inside || fly) && !(ui && ui.open) && !doorUI.on) {
      const rx = Math.round(mouse.x) + 1, ry = Math.round(mouse.y) + 1;
      tg.fillStyle = 'rgba(0,0,0,.5)'; tg.fillRect(rx - 4, ry, 9, 1); tg.fillRect(rx, ry - 4, 1, 9);
      tg.fillStyle = '#fff'; tg.fillRect(rx - 4, ry - 1, 3, 1); tg.fillRect(rx + 2, ry - 1, 3, 1); tg.fillRect(rx - 1, ry - 4, 1, 3); tg.fillRect(rx - 1, ry + 2, 1, 3);
    }
    hb.debug = view.debug;
    if (view.debug) {
      hb.draw(tg, camX, camY, CW, CH);
      tg.strokeStyle = '#00ffd0'; tg.beginPath(); tg.moveTo(pl.x - camX, pl.y - camY); tg.lineTo(pl.x - camX + pl.vx * .4, pl.y - camY + pl.vy * .4); tg.stroke();
      tg.strokeStyle = '#ffe27a'; tg.beginPath(); tg.moveTo(pl.x - camX, pl.y - 14 - camY); tg.lineTo(pl.x - camX + pl.ax * 24, pl.y - 14 - camY + pl.ay * 24); tg.stroke();
      tg.strokeStyle = '#ff3b6b'; tg.strokeRect(Math.round(pl.x - HW - camX) + .5, Math.round(pl.y - HH - camY) + .5, HW * 2, HH * 2);
    }
    stats.renderMs = performance.now() - t0;
  }

  /** what lies over the picture, drawn into it as well: grain, weather, fire and marks, and what a hurt head sees */
  const overO = {top: null}; let grainPos = [0, 0, 0];
  function finishPicture(time) {
    if (!over.ready || !wholeNow()) return; over.ready = false; const O = overO, day = lightMode === 'day'; O.top = topCanvas; O.x = over.x; O.y = over.y; O.sky = skyCanvas && sky.on.length ? skyCanvas : null; O.skyVer = skyVer; O.skyAt = [skyXY[0] - skyPad - Math.floor(camSeen[0]), skyXY[1] - skyPad - Math.floor(camSeen[1])];
    if (grainCanvas && !grainCanvas.hidden && !eco && !day && feel.fx) { const rate = reduceMotion && reduceMotion.matches ? 4 : 30; if (time - grainT >= 1 / rate || time < grainT) { grainT = time; grainPos = [Math.random() * 256 | 0, Math.random() * 256 | 0]; } O.grain = [grainPos[0], grainPos[1], ((lightMode === 'dusk' ? 0.15 : 0.3) + 0.25 * eyes) * feel.fx]; } else O.grain = null;
    O.dark = light.darkT || 0.45; O.taps = eco ? 7 : 19; O.shade = senses.whole ? senses.shade : null; O.shadeVer = senses.shadeVer; O.dirt = senses.whole ? senses.dirt : null; O.dirtK = senses.dirtK; O.inner = [over.lx, over.ly, VW, VH]; rims[0] = senses.dim || 0; O.rims = senses.whole ? rims : null; glr.finish(O);
  }

  // canvas renderer: the stained frame is built pixel by pixel (sprite layers, then each pixel's stain through the
  // UV map) into a small canvas, cached until any stain changes
  const pixCache = new Map(), stainedCache = new Map();
  function pixelsOf(im) {
    if (pixCache.has(im)) return pixCache.get(im);
    let d = null;
    try { const c = document.createElement('canvas'); c.width = im.naturalWidth || im.width; c.height = im.naturalHeight || im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); const id = g.getImageData(0, 0, c.width, c.height); d = id && id.data ? {w: c.width, data: id.data} : null; } catch (e) { d = null; }
    pixCache.set(im, d); return d;
  }
  function drawStained(g, imgs, uvImg, col, face, x, y, slot) {
    const key = slot + '|' + col + '|' + face + '|' + imgs.map(im => im ? (im === SURV ? 's' : im === plSheet ? 'p' + plSheetN : 'z' + (im.k || ZOMB.indexOf(im))) : '-').join(',');
    let e = stainedCache.get(key);
    if (!e || e.ver !== stains.eVer[slot]) {
      const layers = imgs.filter(Boolean).map(pixelsOf), uv = pixelsOf(uvImg);
      if (!uv || layers.some(l => !l)) { for (const im of imgs) if (im) drawFrame(g, im, col, face, x, y); return; }
      if (!e) { if (stainedCache.size > 3000) stainedCache.clear(); const c = document.createElement('canvas'); c.width = S.w; c.height = S.h; e = {c, ver: -1}; stainedCache.set(key, e); }
      const cg = e.c.getContext('2d'), out = cg.createImageData(S.w, S.h), o = out.data, B = stains.buf, SW = stains.W;
      const sx = stains.ex(slot), sy = stains.ey(slot);
      for (let py = 0; py < S.h; py++) for (let px = 0; px < S.w; px++) {
        const si = ((face * S.h + py) * uv.w + col * S.w + px) * 4, di = (py * S.w + px) * 4;
        for (const l of layers) if (l.data[si + 3] > 0) { o[di] = l.data[si]; o[di + 1] = l.data[si + 1]; o[di + 2] = l.data[si + 2]; o[di + 3] = l.data[si + 3]; }
        if (!o[di + 3] || uv.data[si + 3] < 128) continue;
        const ti = ((sy + face * S.h + uv.data[si + 1]) * SW + sx + uv.data[si]) * 4, a = B[ti + 3] / 255;
        if (a > 0) { o[di] += (B[ti] - o[di]) * a; o[di + 1] += (B[ti + 1] - o[di + 1]) * a; o[di + 2] += (B[ti + 2] - o[di + 2]) * a; }
      }
      cg.putImageData(out, 0, 0); e.ver = stains.eVer[slot];
    }
    g.drawImage(e.c, x, y);
  }

  // ---------------------------------------------------------------- GPU setup
  const wallV = s => s && AT.skinY ? AT.skinY + (s - 1) * (WALL_H + 1) : AT.extraY; let SIGNS = null;
  const itemU = row => Math.floor(row / AT.itemN) * GC * GA * 2, itemV = row => AT.itemY + row % AT.itemN * GC;      // where an item's row is in the atlas
  function buildAtlas() {
    const SW = S.w * S_COLS, ZW = S.w * Math.max(...Object.values(S.zseq).map(a => a[0] + a[1])), SH4 = S.h * 4;
    AT.plY = SH4;                                   // the player's composited look (redrawn when clothes change)
    const zy0 = SH4 * 2;
    const ex = AT.extraY = zy0 + SH4 * S.zombies.length;
    AT.partsY = ex + 32;
    AT.ringY = AT.partsY + PC * NPARTS * S.zombies.length; AT.ringX = 0;
    AT.barX = S.ring.w * S.ring.cols; AT.barY = AT.ringY;
    const c = document.createElement('canvas'); c.width = Math.max(SW, ZW, 192, PC * S.parts.angles, AT.barX + S.bar.w);
    AT.suvY = AT.ringY + Math.max(S.ring.h * (S.ring.dirs / S.ring.cols), S.bar.fillY + S.bar.fillH); AT.zuvY = AT.suvY + SH4;
    AT.itemY = AT.zuvY + SH4; AT.ishadow = AT.white + 4;
    c.width = Math.max(c.width, GC * GA * 2, PC * S.parts.angles); const itemCols = Math.max(1, Math.floor(c.width / (GC * GA * 2))); AT.itemN = Math.ceil(S.items.keys.length / itemCols); AT.ppY = AT.itemY + GC * AT.itemN;                // your ragdoll parts (filled when you fall)
    // every gun turned to every angle, packed in rows under the rest
    c.width = Math.max(c.width, GC * GA * 2, PC * S.parts.angles);
    // one slot for the gun in your hand (23 guns turned 64 ways would not fit in one texture): sized for the biggest,
    // and filled with the gun you're holding when it changes (gunInSlot)
    const GC_MAX = Math.max(...Object.values(GN.DEFS).map(d => GN.cellSize(d)), AC.biggest(), ...window.Melee.ORDER.map(k => GN.cellSize(window.Melee.W[k])));
    AT.gunSlot = {x: 0, y: AT.ppY + PC * NPARTS, w: GC_MAX * 32, h: GC_MAX * 12}; AT.gunArt = null;   // (pump guns have 3 looks)
    c.width = Math.max(c.width, AT.gunSlot.w);
    AT.doorY = AT.gunSlot.y + AT.gunSlot.h; // other people: rows for what they wear and pieces for when they fall, handed to whoever is on screen (lookSlot, partsSlot), and cells for the weapons in their hands
    AT.gunCell = GC_MAX; AT.cells = []; { const y0 = AT.doorY + window.Doors.HEIGHT + 1, per = Math.floor(c.width / GC_MAX); for (let k = 0; k < per * 2; k++) AT.cells.push({x: (k % per) * GC_MAX, y: y0 + Math.floor(k / per) * GC_MAX, key: '', used: 0}); AT.cellBy = new Map(); AT.bitsY = y0 + 2 * GC_MAX; }
    { const per = Math.floor(c.width / (PC * S.parts.angles)); AT.bits = []; for (let k = 0; k < per * 2; k++) AT.bits.push({x: (k % per) * PC * S.parts.angles, y: AT.bitsY + Math.floor(k / per) * PC * NPARTS, who: null, ver: '', used: 0}); AT.looksY = AT.bitsY + 2 * PC * NPARTS; }
    AT.work = null; if (workArt()) { AT.work = [0, AT.looksY]; AT.looksY += WART.canvas.height + 2; }
    AT.props = AT.signs = null; AT.skinY = 0; if (CT && PROPG && PROPG.complete && PROPG.naturalWidth) { AT.props = [140, AT.looksY]; if (!SIGNS) SIGNS = CT.signSheet((w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }); AT.skinY = AT.looksY; AT.signs = [PROPG.naturalWidth + 144, AT.looksY]; AT.looksY += Math.max(PROPG.naturalHeight, (WALL_H + 1) * 16, SIGNS.canvas.height) + 2; }
AT.lookRows = Math.max(8, Math.min(16, Math.floor(((glr && glr.maxSize || 4096) - AT.looksY - 118 - TKA.h) / S.h))); AT.cols = []; const kanY = AT.looksY + AT.lookRows * S.h; c.height = kanY + 118 + TKA.h; AT.tikiY = kanY + 118; AT.kan = {w: 98, h: 118, by: new Map(), L: Array.from({length: Math.floor(c.width / 98)}, (q, k) => ({x: k * 98, y: kanY, key: '', used: 0}))};
    // zombies in armour sit beside the plain ones, in the empty right half of their rows (with a second copy of their UV map beside the first)
    AT.tikiX = 2048; AT.tikis = c.width >= AT.tikiX + S.w * Z_COLS && S.w * Z_COLS <= AT.tikiX ? S.zombies.map((z, v) => zy0 + SH4 * v).concat([0, 1, 2].map(k => AT.partsY + k * SH4).filter(y => y + SH4 <= AT.ringY), AT.ppY).map(y => ({y, ver: '', used: 0, f: -1})) : [];
    const g = c.getContext('2d');
    { let k = 0; AT.door = {}; for (const m of Object.keys(DOOR_ART)) { AT.door[m] = k * 17; for (const a of DOOR_ART[m]) g.drawImage(a, k++ * 17, AT.doorY); } }
    if (AT.props) { g.drawImage(PROPG, ...AT.props); g.drawImage(SIGNS.canvas, ...AT.signs); for (let k = 4; k < WALLS.top.length; k++) { const y = wallV(k >> 2); g.drawImage(WALLS.top[k], (k & 3) * TILE, y); g.drawImage(WALLS.front[k], 64 + (k & 3) * TILE, y); } }
    if (AT.work) { g.drawImage(WART.canvas, ...AT.work); AT.workFlip = {}; let fx0 = WART.canvas.width + 4, fy0 = AT.work[1]; for (const [k, a] of Object.entries(WART.at)) if (/^(shell-trap|log-swing|swinging-blade|dart-tubes|flame-jet|scrap-blaster|chain-hook)/.test(k) && !/up-and-down|hanging/.test(k)) { AT.workFlip[k] = [fx0, fy0]; g.save(); g.translate(fx0 + a[2], fy0); g.scale(-1, 1); g.drawImage(WART.canvas, a[0], a[1], a[2], a[3], 0, 0, a[2], a[3]); g.restore(); fx0 += a[2] + 2; } }
    g.drawImage(SURV, 0, 0);
    g.drawImage(plSheet || SURV, 0, AT.plY);
    AT.zombieY = S.zombies.map((z, v) => { const yy = zy0 + SH4 * v; g.drawImage(ZOMB[v], 0, yy); return yy; });
    for (let k = 0; k < 4; k++) { g.drawImage(WALLS.top[k], AT.top + k * TILE, ex); g.drawImage(WALLS.front[k], AT.front + k * TILE, ex); }
    g.drawImage(TORCH, AT.torch, ex);
    g.drawImage(SH_P, AT.shadow, ex);
    g.fillStyle = '#ffffff'; g.fillRect(AT.white, ex, 2, 2);
    g.drawImage(SH_I, AT.ishadow, ex);
    { const W2 = GC * GA * 2, H2 = GC * AT.itemN; for (let k = 0; k * H2 < ITEMG.height; k++) { const h = Math.min(H2, ITEMG.height - k * H2); g.drawImage(ITEMG, 0, k * H2, W2, h, k * W2, AT.itemY, W2, h); } }      // (in as many columns as fit beside each other)
    g.drawImage(PARTS, 0, AT.partsY); for (let k = 0; k < TKA.kinds.length; k++) { const [u, v] = partAt(102 + k); g.drawImage(TKPARTS, 0, k * NPARTS * PC, PC * S.parts.angles, NPARTS * PC, u, v, PC * S.parts.angles, NPARTS * PC); } g.drawImage(TKIMG, 0, AT.tikiY);
    g.drawImage(RING, AT.ringX, AT.ringY); g.drawImage(BAR, AT.barX, AT.barY);
    g.drawImage(SUV, 0, AT.suvY); g.drawImage(ZUV, 0, AT.zuvY); if (AT.tikis.length) g.drawImage(ZUV, AT.tikiX, AT.zuvY);
    return c;
  }
  /** the gun in your hand, turned every way, in the atlas's gun slot (put there when you change guns) */
  /** the cell of the held weapon's sheet that is about to be drawn, put in the atlas the first time it's needed */
  function gunInSlot(G, u, v) {
    const sh = GN.sheet(G);
    if (AT.gunArt !== G.art) { AT.gunArt = G.art; AT.gunCells = new Set(); }
    const k = v * 8192 + u; if (glr && !AT.gunCells.has(k)) { AT.gunCells.add(k); glr.updateAtlas(AT.gunSlot.x + u, AT.gunSlot.y + v, sh.image(u, v)); }
    return sh;
  }
  let slotT = 0;
  /** the one used longest ago */
  const oldest = L => { let b = L[0]; for (const q of L) if (q.used < b.used) b = q; return b; };
  /** (for whoever is being drawn) their look, just the one picture of it that's needed now, somewhere in its own column of the atlas (the
   *  column has to match: that's how blood finds its place on it). A column holds some forty of them, whoever they belong to. Returns
   *  the row as if the whole sheet started there */
  let cellCv = null;
  function lookCell(col) {
    if (!plSheet) return -1; const L = AT.cols[col] || (AT.cols[col] = Array.from({length: AT.lookRows}, () => ({key: -1, used: 0, f: -1}))), key = plSheetN * 4 + pl.face; let q = null; for (const e of L) if (e.key === key) { q = e; break; }
    if (!q) {
      q = oldest(L); if (q.f === woundF && q.key >= 0) return -1; q.key = key; if (!cellCv) { cellCv = document.createElement('canvas'); cellCv.width = S.w; cellCv.height = S.h; cellCv.getContext('2d', {willReadFrequently: true}); }
      const g = cellCv.getContext('2d'); g.clearRect(0, 0, S.w, S.h); g.drawImage(plSheet, col * S.w, pl.face * S.h, S.w, S.h, 0, 0, S.w, S.h); glr.updateAtlas(col * S.w, AT.looksY + L.indexOf(q) * S.h, cellCv);
    }
    q.f = woundF; q.used = ++slotT; return AT.looksY + L.indexOf(q) * S.h - pl.face * S.h;
  }
  function partsSlot() {
    let q = AT.bits.find(e => e.who === pl); if (!q) { q = oldest(AT.bits); if (q.f === woundF) return [0, -1]; q.who = pl; q.ver = ''; } q.f = woundF; q.used = ++slotT;
    if (q.ver !== pPartsVer) { q.ver = pPartsVer; glr.updateAtlas(q.x, q.y, pPartsCanvas); } return [q.x, q.y];
  }
  const cellOut = {cell: 0, x: 0, y: 0};
  function gunCell(G, u, v) {
    const sh = GN.sheet(G), k = G.art + '|' + u + '|' + v; let q = AT.cellBy.get(k);
    if (!q) { q = oldest(AT.cells); if (q.key) AT.cellBy.delete(q.key); q.key = k; AT.cellBy.set(k, q); glr.updateAtlas(q.x, q.y, sh.image(u, v)); }
    q.used = ++slotT; cellOut.cell = sh.cell; cellOut.x = q.x; cellOut.y = q.y; return cellOut;
  }
  function initGL() {
    try {
      glCanvas = document.createElement('canvas');
      glCanvas.className = 'layer'; glCanvas.width = VW + 2; glCanvas.height = VH + 2;
      canvas.after(glCanvas); orderLayers();
      glr = window.SpriteGL.create(glCanvas, true);
      if (!glr) throw new Error('WebGL2 is not available');
      { const c = buildAtlas(); glr.setAtlas(c); c.width = c.height = 0; }          // (130 MB: not to be left for the garbage collector to find)
      glr.setWhite(AT.white, AT.extraY);
      glr.setStains(stains.W, stains.H, stains.buf); stDirtyAll = false; stains.takeDirty();
      glCanvas.addEventListener('webglcontextlost', e => { e.preventDefault(); glr = null; renderer = 'canvas'; glInfo = 'GPU context lost'; syncToggles(); });
      renderer = 'webgl'; glInfo = '';
    } catch (err) {
      glr = null; renderer = 'canvas'; glInfo = String(err && err.message || err);
      if (glCanvas) glCanvas.hidden = true;
    }
    stDirtyAll = true;
    layout(); syncToggles();
  }

  // ---------------------------------------------------------------- minimap (whole map, every agent)
  let miniCanvas, miniCtx, miniImg, miniBase = null, miniT = 0;
  function drawMini() {
    if (!miniCanvas || !view.mini || mode !== 'horde') return;
    if (miniCanvas.width !== MW) { miniCanvas.width = MW; miniCanvas.height = MH; miniImg = null; }
    if (!miniImg) miniImg = miniCtx.createImageData(MW, MH);
    const px = new Uint32Array(miniImg.data.buffer);
    if (!miniBase) { miniBase = new Uint32Array(MW * MH); for (let c = 0; c < MW * MH; c++) miniBase[c] = solid[c] === 2 ? 0xffd8c088 : solid[c] === 3 ? 0xff3f74a8 : solid[c] ? 0xff8c8c8c : 0xff2f2620; }
    px.set(miniBase);
    for (let i = 0; i < horde.count; i++) {
      const tx = (horde.x[i] / TILE) | 0, ty = (horde.y[i] / TILE) | 0;
      if (tx >= 0 && ty >= 0 && tx < MW && ty < MH) px[ty * MW + tx] = 0xff3a52ff;   // ABGR: red-orange
    }
    const lx = Math.floor((cam.x - VW / 2) / TILE), ly = Math.floor((cam.y - VH / 2) / TILE), lw = Math.ceil(VW / TILE), lh = Math.ceil(VH / TILE);
    for (let x = lx; x <= lx + lw; x++) for (const y of [ly, ly + lh]) if (x >= 0 && y >= 0 && x < MW && y < MH) px[y * MW + x] = 0xff7ae2ff;
    for (let y = ly; y <= ly + lh; y++) for (const x of [lx, lx + lw]) if (x >= 0 && y >= 0 && x < MW && y < MH) px[y * MW + x] = 0xff7ae2ff;
    const ptx = (pl.x / TILE) | 0, pty = (pl.y / TILE) | 0;
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const X = ptx + x, Y = pty + y; if (X >= 0 && Y >= 0 && X < MW && Y < MH) px[Y * MW + X] = 0xffffffff; }
    miniCtx.putImageData(miniImg, 0, 0);
  }

  // ---------------------------------------------------------------- HUD + stats
  const STATE_LABEL = {idle: 'Idle', move: 'Walking', skid: 'Braking', turn: 'Pivot'};
  let hud = {}, hudLast = '', statT = 0, fps = 60, frames = 0;
  /** where the picture is on the page. Asking the browser makes it redo the page's layout, so only now and then, and after a scroll or resize */
  let rectOld = null, rectN = 0;
  addEventListener('scroll', () => { rectOld = null; }, {capture: true, passive: true}); for (const ev of ['resize', 'fullscreenchange']) addEventListener(ev, () => { rectOld = null; }); let rectRO = null;
  function screenRect() { if (!rectRO && typeof ResizeObserver !== 'undefined') { rectRO = new ResizeObserver(() => { rectOld = null; }); rectRO.observe(screenEl); } if (!rectOld || ++rectN > 1500) { rectOld = screenEl.getBoundingClientRect(); rectN = 0; } return rectOld; }
  /** which part of the work made the slowest frame of the last few seconds: shown by the fps, so a hitch can be named */
  const slow = {t: 0, name: '', parts: {}, at: 0, ms: 0, what: '', age: 0};
  const lap = name => { const n = performance.now(); if (slow.name) slow.parts[slow.name] = (slow.parts[slow.name] || 0) + n - slow.t; slow.t = n; slow.name = name; };
  function lapEnd(gap) {
    lap(''); let sum = 0, top = 0, what = ''; for (const k in slow.parts) { const v = slow.parts[k]; sum += v; if (perfLog) perfLog.parts[k] = (perfLog.parts[k] || 0) + v; if (v > top) { top = v; what = k; } slow.parts[k] = 0; }
    if (perfLog) perfFrame(gap, sum); const ms = Math.max(sum, gap); if (gap > sum + 12 && sum < 14) what = 'browser / graphics card';      // we were quick: the wait was elsewhere
    if ((slow.age += gap) > 4000 || ms > slow.ms) { slow.ms = ms; slow.what = what; slow.age = 0; }
  }
  // console: perf. Ten seconds of every frame's length and what the game itself did in it, then what that says about this computer
  let perfLog = null;
  function graphicsCard() { try { const c = document.createElement('canvas').getContext('webgl'), x = c && c.getExtension('WEBGL_debug_renderer_info'); return c ? String(c.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : c.RENDERER)) : 'none'; } catch (e) { return 'unknown'; } }
  function perfStart(done, secs = 10) { perfLog = {gaps: [], work: [], parts: {}, t: performance.now(), done, secs}; }
  function perfFrame(gap, sum) {
    const L = perfLog; if (gap < 900) { L.gaps.push(gap); L.work.push(sum); } if (performance.now() - L.t < L.secs * 1000) return; perfLog = null; if (!L.gaps.length) return;
    const G = L.gaps.slice().sort((a, b) => b - a), avg = a => a.reduce((x, y) => x + y, 0) / a.length, W = L.work.slice().sort((a, b) => b - a), one = Math.max(1, Math.ceil(G.length / 100)), late = L.gaps.filter(v => v > 25).length, ours = L.gaps.filter((v, k) => v > 25 && L.work[k] > v * 0.6).length, card = graphicsCard(), soft = /swiftshader|llvmpipe|software|basic render/i.test(card), P = Object.entries(L.parts).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${(v / L.gaps.length).toFixed(1)}`).join(', ');
    L.done([`${Math.round(1000 / avg(L.gaps))} fps on average, ${Math.round(1000 / avg(G.slice(0, one)))} in the worst 1% (longest frame ${Math.round(G[0])} ms)`, `The game's own work: ${avg(L.work).toFixed(1)} ms a frame, ${W[0].toFixed(0)} at worst (${P})`, `Late frames: ${late} of ${L.gaps.length}, ${ours} because of the game's work, ${late - ours} waiting for the browser or the graphics card`,
      `Graphics card: ${card}${soft ? '   <- no real graphics card in use: turn on hardware acceleration in the browser' : ''}`, `Drawn with ${renderer === 'webgl' ? 'WebGL' : 'canvas'}, ${glMode === 'auto' ? 'auto' : glMode} detail${glRes < 1 ? ' (half now)' : ''}, picture ${Math.round(VW * scale * (window.devicePixelRatio || 1))} x ${Math.round(VH * scale * (window.devicePixelRatio || 1))}, ${navigator.hardwareConcurrency || '?'} cores`].join('\n'));
  }
  const slowText = () => ` · slowest frame ${Math.round(slow.ms)} ms${slow.ms > 20 ? ' (' + slow.what + ')' : ''}`;
  function updateHUD(dt) {
    const sp = Math.hypot(pl.vx, pl.vy);
    let label = STATE_LABEL[pl.state];
    if (pl.state === 'move') label = sp > (M.walk + M.run) / 2 ? 'Sprinting' : pl.moveMode === 2 ? 'Backpedal' : pl.moveMode === 1 ? 'Strafing' : 'Walking';
    if (pl.state === 'skid' && !pl.skidReverse) label = 'Stopping';
    const s = (view.debug ? label + '|' + Math.round(sp) : '') + '|' + pl.inv.ver;
    if (s !== hudLast) {
      hudLast = s; hud.how.hidden = !view.debug;          // (what you're doing and how fast: only while debugging)
      hud.state.textContent = label;
      hud.bar.style.width = Math.min(100, sp / M.run * 100) + '%';
      const si = pl.inv.setInfo(), ar = pl.inv.armour();
      hud.armor.textContent = (si ? S.pieces[SET_INDEX[si.id]].name + ' ' + si.n + '/3' : ar ? 'Mixed armour' : 'No armour') + (ar ? ' · armour ' + ar : '');
    }
    frames++; statT += dt;
    if (statT >= 0.4) {
      fps = Math.round(frames / statT); frames = 0; statT = 0;
      if (Snd.setEasy) Snd.setEasy(least ? 2 : eco ? 1 : 0);          // (the rooms' echoes cost a weak processor more than the picture)
      if (pref.gfx === 'auto' && !(eco && least) && !benchOn && !HOSTING && !(mm && mm.on) && !document.hidden && !(pref.cap && pref.cap < 55)) { ecoT = fps < 47 ? ecoT + 0.4 : Math.max(0, ecoT - 0.8); if (ecoT > 5) { ecoT = 0; if (eco) least = true; else setEco(true); pref.lvl = least ? 2 : 1; savePref(); } }
      // auto sprite detail: drop to half resolution when a big scene keeps the frame rate low, go back to full once
      // the scene has thinned out well below the point where it dropped
      if (glMode === 'auto' && renderer === 'webgl' && glr && pxScale >= 3) {
        const n = glr.count, was = glRes;
        if (glRes === 1) { lowT = fps < 50 && n > 300 ? lowT + 0.4 : 0; if (lowT >= 1.6) { glRes = 0.5; dropAt = n; lowT = 0; } }
        else { highT = n < dropAt * 0.6 ? highT + 0.4 : 0; if (highT >= 4) { glRes = 1; highT = 0; } }
        if (was !== glRes) syncToggles();
      }
      if (mode === 'horde') {
        const st = horde.stats; hud.stats.hidden = !feel.fps;
        hud.stats.textContent = `${horde.count.toLocaleString()} agents · ${visibleAgents} on screen · ${fps} fps · ${renderer === 'webgl' ? 'GPU' : 'canvas'}${slowText()}\n` +
          `sim ${st.simMs.toFixed(1)} ms · draw ${stats.renderMs.toFixed(1)} ms · field ${st.fieldMs.toFixed(1)} ms\n` +
          `full-sim ${st.fullSim.toLocaleString()} · separation checks ${st.sepChecks.toLocaleString()}\n` +
          `chase ${st.roles[0]} · flank ${st.roles[1]} · cut off ${st.roles[2]} · predict ${st.roles[3]} · lunge ${st.roles[4]}\n` +
          `sprinting ${st.sprinting} · braking ${st.braking} · rerouting ${st.rerouting} · ragdolls ${rag.stats.moving} moving, ${rag.stats.frozen} still, ${rag.stats.baked} baked${st.corpses ? ' · corpses ' + st.corpses : ''}\n` +
          `stains: ${stains.stats.entities} characters, ${stains.stats.walls} walls`;
      } else { const L = feel.fps ? [`${fps} fps`] : []; if (view.debug) L.push(renderer === 'webgl' ? 'GPU' : 'canvas'); if (feel.ping && NET.role === 'client') L.unshift(`ping ${Math.max(1, Math.round(NET.rtt()))} ms`); hud.stats.textContent = L.join(' · ') + (view.debug ? slowText() : ''); hud.stats.hidden = !L.length; }
    }
  }

  const uiFit = (w, h) => window.InvUI && window.InvUI.fit ? window.InvUI.fit(w, h) : {k: w / 1920, ox: 0, oy: 0};
  function layout() {
    const wrap = screenEl.parentElement, dpr = window.devicePixelRatio || 1, laid = wrap.clientWidth > 0, W = laid ? window.innerWidth : 960, H = laid ? window.innerHeight : 540;          // (not laid out: only in the tests)
    // a whole number of *screen* pixels per game pixel (also right on high-DPI / Windows display scaling), and then as much of the world as fills the window to its edges:
    // the number that comes closest to 480x270. Very wide or very tall windows see a bit more, never without end
    const s = Math.min(W * dpr / 480, H * dpr / 270) * sceneZoom, lo = Math.max(1, Math.floor(s)), ds = s / lo > (lo + 1) / s ? lo + 1 : lo, fitTo = (n, most) => Math.min(most, Math.ceil(n * dpr / ds / 2 - 1e-6) * 2), vw = fitTo(W, sceneZoom < 0.9 ? 1920 : 1040), vh = fitTo(H, sceneZoom < 0.9 ? 1080 : 480), cssW = Math.min(W, vw * ds / dpr), cssH = Math.min(H, vh * ds / dpr);
    scale = ds / dpr; pxScale = ds; screenEl.style.width = cssW + 'px'; screenEl.style.height = cssH + 'px'; rectOld = null;
    if (vw !== VW || vh !== VH || canvas && canvas.width !== vw + 2) {
      VW = VIEW[0] = vw; VH = VIEW[1] = vh; mouse.x = Math.min(mouse.x, VW); mouse.y = Math.min(mouse.y, VH);
      for (const [c, x] of [[canvas, ctx], [topCanvas, tctx], [grainCanvas, gctx], [skyCanvas, skyG]]) if (c) { c.width = VW + 2; c.height = VH + 2; if (x) x.imageSmoothingEnabled = false; }
      if (window.Optics && window.Optics.size) window.Optics.size(VW + 2, VH + 2); if (window.Senses && window.Senses.size) window.Senses.size(VW, VH);
    }
    { const f = uiFit(cssW, cssH); VW4 = scale / f.k; UX = f.ox; UY = f.oy; UK = f.k; }
    for (const c of [canvas, glCanvas, topCanvas, grainCanvas, skyCanvas, optic && optic.el]) {
      if (!c) continue;
      c.style.width = (VW + 2) * scale + 'px'; c.style.height = (VH + 2) * scale + 'px';
      c.style.left = -scale + 'px'; c.style.top = -scale + 'px';
    }
    // the light map is sized each frame from its own pixels (render); here just its corner, and force a resize
    light.canvas.style.left = -scale + 'px'; light.canvas.style.top = -scale + 'px'; light.canvas.style.width = '';
    const lab = document.getElementById('scaleLabel');
    if (lab) lab.textContent = `${VW}×${VH}, ${ds}× pixels`;
  }

  // ---------------------------------------------------------------- the window
  // The game fills whatever it's shown in: the exe's window (desktop/), a browser tab, the Claude app's. Everything there is to press is in the menu (mainmenu.js).
  const EXE = window.tiki || null; let desk = null;
  function fill() {
    const stage = screenEl.parentElement; document.body.classList.add('popped'); stage.classList.add('popout'); layout(); screenEl.focus();
    if (!EXE && window.claude && window.claude.use) window.claude.use('desktop').then(async d => { desk = d; if (!d || !d.window) return; try { await d.app.dock.setIcon(appIcon()); } catch (e) { /* keeps the plain one */ } try { await d.window.setOptions({width: 1456, height: 860, minWidth: 640, minHeight: 400, backgroundColor: '#000000'}); } catch (e) { /* keeps its size */ } }).catch(() => {});
  }
  // ---------------------------------------------------------------- the menu: what's on its pages (mainmenu.js draws it)
  const FARGUNS = ['ak47fire', 'm16fire', 'mp5fire', 'falfire', 'g17fire', 'mossbergfire', 'remingtonfire', 'm1garandfire', 'augfire', 'bren2fire', 'uzifire', 'tommygunfire']; let lobby = null; const lobbySheets = new Map(), lobbyOn = () => !!(lobby && lobby.on);
  let benchOn = false, loopN = 0, gfxWas = '', mm = null, frames2 = 0, letGo = () => {}; const PREF = 'tikiGame', pref = {place: 'city', size: 'small', time: 'day', sky: 'clear', zombies: 0, foes: 0, seed: '', decor: 100, sight: false, foeSkill: 'normal', name: '', where: '', skin: 'grey', eyes: 'none', brows: 'none', paint: 'none', scar: 'none', talk: true, typing: 'tick', pitch: 'mid', font: 'block', ink: 'white', hat: 'none', specs: 'none', ears: 'none', neck: 'none', arms: 'none', mix: {}, shake: 1, effects: 1, parts: 1, marks: true, hints: true, fps: true, ping: true, spot: false, discord: true, full: true, cap: 0, gfx: 'auto', lvl: -1, mode: 'std', hard: 1};
  let playedBefore = false; try { playedBefore = !!localStorage.getItem(PREF); } catch (e) { /* storage may be off */ }
  try { const q = JSON.parse(localStorage.getItem(PREF) || '{}'); for (const k in pref) if (typeof q[k] === typeof pref[k]) pref[k] = q[k]; } catch (e) { /* storage may be off */ }
  if (Array.isArray(pref.mix)) pref.mix = {}; for (const [k] of window.Snd && Snd.KINDS || []) if (typeof pref.mix[k] === 'number') Snd.setKind(k, pref.mix[k]);
  const savePref = () => { try { localStorage.setItem(PREF, JSON.stringify(pref)); } catch (e) { /* storage may be off */ } };
  const menuLooks = new Map(); function setLook(o) { Object.assign(pref, o); savePref(); ME.look = window.Looks ? window.Looks.fair(pref) : null; ME.inv.ver++; }
  function usePrefs() { if (pref.gfx !== 'auto') { setEco(pref.gfx === 'low' || pref.gfx === 'min'); least = pref.gfx === 'min'; } else if (gfxWas !== 'auto') { if (gfxWas || pref.lvl < 0) pref.lvl = (navigator.hardwareConcurrency || 4) <= 2 ? 2 : (navigator.deviceMemory || 8) <= 4 ? 1 : 0; setEco(pref.lvl > 0); least = pref.lvl > 1; ecoT = 0; }          /* (automatic: what this computer needed last time; at first a guess by its cores and memory) */ gfxWas = pref.gfx; feel.shake = pref.shake; feel.fx = pref.effects; fx.much = gore.much = pref.parts; if (senses) senses.much = pref.effects; if (sky.want) sky.want(pref.parts, pref.effects); feel.marks = pref.marks; feel.hints = pref.hints; feel.fps = pref.fps; feel.ping = pref.ping; NET.wantSpot = !!pref.spot; screenEl.classList.toggle('nohints', !feel.hints); if (brains) brains.level = Math.max(0, ['easy', 'normal', 'hard'].indexOf(pref.foeSkill)); }
  /** a new game as it's set on the Play page: its place, you as you start out, then whoever else is to be there */
  /** Standard: a city, one of its houses, whoever is there together in it, and the director at work */
  function standardWorld(o = {}) {
    if (!STD) return false; STD.want = {zeds: o.zeds === undefined ? 1 : +o.zeds, hard: +o.hard || 0, warDay: +o.warDay || 0, master: o.master || 0, mod: MOD.BY[o.mod] ? o.mod : ''}; MOD.set(STD.want.mod); decorAmount = o.decor === undefined ? 100 : +o.decor; MAP.homeAt = null; con.exec(`map ${o.place && o.place !== 'arena' ? o.place : 'city'} ${o.size || 'small'}` + (/^\d+$/.test(o.seed) ? ' ' + o.seed : '')); con.exec('weather auto'); if (STD.on && STD.S.run) STD.S.run.begin(); else if (climate && Math.random() < 0.7) climate.next(); /* (whatever the climate of the place comes up with, right from the start) */ if (+o.hard === 3) con.exec('sight on'); /* brutal: you see only what is in your line of sight */ if (!STD.on) STD.begin(); return true;
  }
  /** a new game, alone: the same screen with the covers that everybody on a server sees, and nobody to wait for. Sandbox: the page with all its settings */
  let alone1 = null; function soloChoose(back) {  /* back: played before, so only the modifiers, and what Back does then */
    if (!lobby || !STD || NET.role) return false; const st = {stage: 'mode', mode: '', sets: {place: pref.place === 'arena' || pref.place === 'city' ? 'any' : pref.place, size: pref.size, hard: String(pref.hard), zeds: String(pref.zeds === undefined ? 1 : pref.zeds)}}, show = () => lobby.state({stage: st.stage, mode: st.mode, mods: st.mods, solo: true, lock: (why => why ? {hatred: why} : {})(window.Modes.barred([{honor: honorNow()}])), left: 0, run: false, who: [{id: ME.id, name: pref.name.trim() || 'You', honor: honorNow(), ready: false, mode: st.mode, sets: st.sets, mod: st.sets.mod || ''}]});
    if (back) { st.mode = 'standard'; st.stage = 'mod'; st.mods = MOD.three(); st.sets.mod = ''; if (pref.place === 'city') st.sets.place = 'any'; }
    alone1 = (k, v) => {
      if (k === 'mode') { if (v === 'sandbox') { alone1 = null; pref.mode = 'free'; savePref(); lobby.state(null, true); mm.go('new', true); mm.el.focus(); return; } if (v === 'hatred' && honorNow() < window.Modes.NEED) return; st.mode = v; st.stage = 'set'; for (const S of window.Modes.SETS[v] || []) if (!S.of.some(o => o[0] === st.sets[S.k])) st.sets[S.k] = S.d || S.of[0][0]; if (!(window.Modes.SETS[v] || []).length) { alone1('ready', 1); return; } } else if (k !== 'ready') st.sets[k] = k === 'mod' && st.sets.mod === v ? '' : v; if (k !== 'ready') { show(); return; }
      if (k === 'ready' && st.mode === 'standard' && st.stage === 'set') { st.stage = 'mod'; st.mods = MOD.three(); st.sets.mod = ''; show(); return; }
      if (st.mode !== 'standard') { Object.assign(pref, {mode: st.mode, modeSet: {...st.sets, mode: st.mode}}); savePref(); alone1 = () => {}; setTimeout(() => { try { newGame(); } finally { alone1 = null; mm.first = false; mm.close(); lobby.state(null, true); screenEl.focus(); } }, 60); return; }
      Object.assign(pref, {mode: 'std', place: st.sets.place === 'any' ? 'city' : st.sets.place, size: st.sets.size, hard: +st.sets.hard, zeds: +st.sets.zeds, seed: '', mod: st.sets.mod && st.sets.mod !== 'none' ? st.sets.mod : ''}); savePref(); alone1 = () => {}; setTimeout(() => { try { newGame(); } finally { alone1 = null; mm.first = false; mm.close(); lobby.state(null, true); screenEl.focus(); } }, 60);
    };
    alone1.back = () => { if (back && st.stage === 'mod') { alone1 = null; lobby.state(null, true); back(); return true; } if (st.stage === 'mode') return false; st.stage = st.stage === 'mod' ? 'set' : 'mode'; if (st.stage === 'mode') st.mode = ''; show(); return true; };
    lobbySheets.clear(); show(); return true;
  }
  function newGame() {
    if (pref.mode === 'std' && STD) { setFly(false); if (ui.open) ui.close(); if (pl !== ME) return; con.exec('clear'); con.exec('sight ' + (pref.sight ? 'on' : 'off')); standardWorld({hard: pref.hard, zeds: pref.zeds, place: pref.place, size: pref.size, seed: pref.seed, decor: pref.decor, mod: pref.mod}); pl.down = null; prag.clear(); newRun(); [pl.x, pl.y] = STD.entry() || [pl.x, pl.y]; pl.vx = pl.vy = 0; pl.state = 'idle'; roundStart(); cam.x = pl.x; cam.y = pl.y - 16; if (con.on) con.close(); return; }
    if (GM) GM.stop(); if (pref.mode !== 'free' && GM && window.Games.KINDS[pref.mode]) { setFly(false); if (ui.open) ui.close(); ME.down = null; prag.clear(); newRun(); if (mm) mm.first = false; con.exec('sight off'); GM.start(pref.mode, pref.modeSet || {}); if (con.on) con.close(); return; }
    if (STD) STD.stop(); const run = t => con.run(t); setFly(false); if (ui.open) ui.close(); if (pl !== ME) return; decorAmount = pref.decor; if (pref.place === 'arena') run('map arena'); else run(`map ${pref.place} ${pref.size}` + (/^\d+$/.test(pref.seed) ? ' ' + pref.seed : '')); run('clear'); run('light ' + pref.time); run('sight ' + (pref.sight ? 'on' : 'off')); run(pref.sky === 'clear' || pref.sky === 'auto' ? 'weather ' + pref.sky : 'weather ' + pref.sky + ' 80');
    pl.down = null; prag.clear(); newRun(); toStart(); roundStart(); if (pref.zombies) natural(pref.zombies); if (pref.foes) run('spawn enemy ' + pref.foes); if (con.on) con.close();
  }
  // ---- the server program: this same game with nobody at it, and a window of its own (serverui.js) instead of the picture
  const HOSTING = location.hash === '#server'; let HOST = null, doorT = 0;
  async function hostWindow() {
    const cap = t => t[0].toUpperCase() + t.slice(1), info = EXE ? await EXE.info() : null; exeV = info; const mem = {}, store = EXE && EXE.load ? {load: n => EXE.load(n), save: (n, t) => EXE.save(n, t)} : {load: async n => { try { return localStorage.getItem('tikiHost.' + n); } catch (e) { return mem[n] || null; } }, save: async (n, t) => { mem[n] = t; try { localStorage.setItem('tikiHost.' + n, t); } catch (e) { /* kept in memory */ } }};
    HOST = window.Host.create({world: WORLD, NET, frame: dt => worldFrame(dt), store, version, fit: () => fit(), listen: EXE && EXE.listen ? async (port, open, note, router, moved) => { const a = await EXE.listen(port, router, sock => { const ws = {bufferedAmount: 0, send: d => sock.send(typeof d === 'string' ? d : new Uint8Array(d)), close: () => sock.close(), onmessage: null, onclose: null}; sock.listen(d => { if (ws.onmessage) ws.onmessage({data: typeof d === 'string' ? d : d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength)}); }, () => { if (ws.onclose) ws.onclose(); }); open(window.Net.overSocket(ws)); }); if (!a || !a.ok) throw new Error(a && a.why || 'port ' + port + ' is taken'); for (const t of a.notes || []) note(t);
      // (looked at again every few minutes: the provider may give the router another address, and a router that started again has forgotten that it opened the port)
      let mapped = !!router && !!a.ip, inner = a.ip || ''; const look = async () => { const shared = /^(10|127|0)\.|^192\.168\.|^169\.254\.|^172\.(1[6-9]|2\d|3[01])\.|^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(inner), ip = shared ? '' : mapped && inner || await window.Net.myAddress(); return {direct: ip ? ip + ':' + port : '', door: !router ? 'off' : !mapped ? 'refused' : shared ? 'shared' : 'open'}; };
      if (EXE.onDoor) EXE.onDoor(q => { mapped = !!q.ok; inner = q.ip || ''; look().then(moved, () => {}); }); clearInterval(doorT); doorT = setInterval(() => look().then(moved, () => {}), 240000); return look(); } : null, unlisten: () => { clearInterval(doorT); if (EXE && EXE.unlisten) EXE.unlisten(); }});
    await HOST.load(); const U = window.ServerUI.create(document.body, {H: HOST, con, name: info ? info.name : 'Tiki Invasion Server', exe: EXE ? {onUpdate: f => EXE.onReady(f), restart: () => EXE.restart()} : null, choices: {place: [['city', 'City'], ...(CT ? Object.keys(CT.PLACES).map(k => [k, CT.PLACES[k].name]) : []), ['arena', 'Practice field']], size: [['small', 'Small'], ['medium', 'Medium'], ['big', 'Big'], ['huge', 'Huge']], decor: DECOR_OF, time: [['day', 'Day'], ['dusk', 'Dusk'], ['night', 'Night'], ['midnight', 'Midnight']], sky: [...(climate ? [['auto', 'Changes by itself']] : []), ['clear', 'Clear'], ...Object.keys(sky.kinds).filter(k => window.Weather.KINDS[k]).map(k => [k, sky.kinds[k].name || cap(k)])]}});
    if (EXE && EXE.onStop) EXE.onStop(async () => { try { await HOST.stop(true); } finally { EXE.quit(); } }); window.HostUI = U; if (HOST.conf.running && HOST.has) U.start(false);
  }

  // ---- going to a server (net.js finds it, sync.js comes in): the Join page of the menu
  // what you're doing, on your Discord profile (presence.js, desktop/discord.js). DISCORD: the game's number there, no secret
  const DISCORD = '1586403660114432205', profile = EXE && EXE.presence && window.Presence ? window.Presence.create({id: () => window.DISCORD_TEST === undefined ? DISCORD : window.DISCORD_TEST, on: () => pref.discord !== false, tell: q => EXE.presence(q), now: whatNow}) : null;
  function whatNow() {
    if (mm && mm.covers && mm.first) return {menu: mm.on && mm.page === 'character' ? 'Getting dressed' : true}; const W = ME, D = W.down, sk = sky.on.filter(w => !w.ending && w.want > 0.1).pop(), hot = {day: '', dusk: 'dusk', night: 'night', midnight: 'midnight'}; let foes = 0, near = 0;
    if (!D) { for (const f of folk) if (f !== W && (f.brain || f.net && f.net.foe) && f.team !== W.team && !f.down && Math.abs(f.x - W.x) < 330 && Math.abs(f.y - W.y) < 230 && open2(W.x, W.y, f.x, f.y)) foes++; for (let i = 0; i < horde.count; i++) if (horde.alive[i] && !horde.down[i] && Math.abs(horde.x[i] - W.x) < 170 && Math.abs(horde.y[i] - W.y) < 130) near++; }
    const place = MAP.name || 'City', size = MAP.kind === 'city' && !/^CQB/.test(place) && {medium: '', small: 'small', big: 'big', huge: 'huge'}[mapAsk[1]] || '', named = MAP.kind !== 'city' ? 'Practice field' : size ? size[0].toUpperCase() + size.slice(1) + ' ' + place.toLowerCase() : place, u = W.use;
    return {map: named, time: hot[lightMode], sky: sk ? sk.k : '', dead: !!(D && D.dead), out: !!D && !D.dead, hp: W.vit.hp, kills: W.life.kills, t: W.life.t, zombies: near, foes, craft: !!(menu && menu.mode === 'craft'), carry: !!pl.lug, build: !!plan, busy: !!u && !u.at && !/eat|drink/.test(u.d && u.d.use || ''), inside: MAP.kind === 'city' && !outdoors(W.x, W.y), players: NET.role ? folk.filter(w => w === W || w.nid && !w.brain && !(w.net && w.net.foe)).length : 0};
  }
  let exeV = null; const KNOWN = 'tikiServers', servers = () => { try { const L = JSON.parse(localStorage.getItem(KNOWN) || '[]'); return Array.isArray(L) ? L.filter(q => q && q.where).slice(0, 5) : []; } catch (e) { return []; } }, version = () => exeV ? exeV.channel + exeV.version : 'web0';
  /** a mark of everything that has to be the same on both sides to play together: how towns are built, what the messages mean, the numbers of sounds, things and furniture. Any other change of the game doesn't keep anybody out.
   *  (If what a message means changes in game.js: FORMAT one up) */
  const FORMAT = 1; let fitMark = ''; const fit = () => { if (fitMark) return fitMark; const L = [FORMAT, window.City && window.City.make, window.Cities && window.Cities.lay, window.Sync && window.Sync.create, window.Net && window.Net.Conn, window.Snd && window.Snd.names, Object.keys(window.Inv.DEFS || {}), window.PROPS && window.PROPS.list.map(p => p.k), Object.keys(BD.DEFS)]; let a = 5381, b = 52711; for (const q of L) { const s = String(q); for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = a * 33 ^ c; b = b * 31 ^ c; } } return fitMark = (a >>> 0).toString(36) + (b >>> 0).toString(36); };
  /** who you are to a server: the same every time there, and different on every other one */
  async function myKey(id) { let k = ''; try { k = localStorage.getItem('tikiKey') || ''; if (!/^[0-9a-f]{32}$/.test(k)) { k = [...crypto.getRandomValues(new Uint8Array(16))].map(v => v.toString(16).padStart(2, '0')).join(''); localStorage.setItem('tikiKey', k); } } catch (e) { k = k || Math.random().toString(36).slice(2); } const b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(k + '|' + id))); return [...b.slice(0, 16)].map(v => v.toString(16).padStart(2, '0')).join(''); }
  const WHY = {'sent away': 'You were sent away from the server.', 'sent away for good': 'You are not let in there any more.', 'the server stopped': 'The server was stopped.', 'came back': 'You joined that server from somewhere else.'};
  async function joinServer(where, say) {
    if (pl !== ME) throw new Error('Not now.'); const conn = await window.Net.join(where, {info: {v: version(), f: fit()}, status: say}); if (NET.role) NET.leave('left'); setFly(false); if (ui.open) ui.close(); if (con && con.on) con.close();
    say('Loading'); con.exec('clear'); con.exec('remove built'); con.exec('weather clear'); ME.down = null; prag.clear(); reborn(); startingLoadout(); HP.fresh(ME, 80, 80); setLook({}); await new Promise(r => setTimeout(r, 30));
    const q = await Promise.race([NET.enter(conn, {weak: eco || (navigator.hardwareConcurrency || 4) <= 2, v: version(), f: fit(), name: pref.name.trim() || 'Player', key: myKey, look: ME.look, inv: NET.invOut(ME.inv)}), new Promise((_, no) => setTimeout(() => { if (NET.role) return; conn.close('closed'); no(new Error('The server was found but did not answer after that. It may be starting or very busy: try again.')); }, 40000))]); const L = servers().filter(s => s.where !== where); L.unshift({name: q.server || where, where}); try { localStorage.setItem(KNOWN, JSON.stringify(L.slice(0, 5))); } catch (e) { /* storage may be off */ } atlas.setMap(MAP); if (q.old && q.old.dead) ME.vit.hp = 0; return q;
  }
  NET.onLost = why => { joinPage.said = WHY[why] || 'The connection to the server was lost.'; if (!WHY[why]) joinPage.till = Date.now() + 600000;          // (back in by itself, for up to ten minutes: a router that starts again needs one or two, a power cut more)
    setFly(false); if (ui.open) ui.close(); if (con && con.on) con.close(); ME.down = null; prag.clear(); if (mm) { mm.leave(); mm.go('play'); } }; window.addEventListener('beforeunload', () => { if (NET.role === 'client') NET.leave('left'); });
  const joinPage = {said: '', go: joinServer, name: () => pref.name, setName: v => { pref.name = v; savePref(); }, where: () => pref.where, setWhere: v => { pref.where = v; savePref(); }, known: servers};
  function mainMenu() {
    if (!window.MainMenu || !con) return; if (voice && typeof pref.mix.voice === 'number') { voice.change('vol', voice.set.vol * pref.mix.voice / 100); delete pref.mix.voice; Snd.setKind('voice', 100); savePref(); }          // (it had two sliders once)
    const set = (k, f) => ({get: () => pref[k], set: v => { pref[k] = v; savePref(); usePrefs(); if (f) f(v); }}), ONOFF = [[true, 'On'], [false, 'Off']], full = () => EXE ? exeFull : !!document.fullscreenElement; let exeFull = false; if (EXE) { exeFull = pref.full; EXE.info().then(i => { if (!i) return; exeV = i; if (mm) { mm.sign(); if (mm.first && mm.on && !mm.page) mm.go(''); } if (pref.full && !i.full) EXE.full(true); }); let t = 0; setTimeout(() => addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => EXE.info().then(i => { if (!i) return; const was = exeV && exeV.size, other = i.full !== exeFull, sized = !i.full && was && i.size && (was[0] !== i.size[0] || was[1] !== i.size[1]); exeV = i; if (other) { exeFull = pref.full = i.full; savePref(); } if ((other || sized) && mm && mm.on && mm.page === 'video') mm.go('video'); }), 500); }), 3000); }          // the whole screen, unless you've switched it off (here, F11 or Alt+Enter)
    /** the sizes that fit on this screen, and the one it has now if you pulled it to one of your own */
    const winSizes = () => { const [aw, ah] = exeV.area || [1920, 1080], L = [[960, 540], [1280, 720], [1366, 768], [1600, 900], [1920, 1080], [2560, 1440], [3200, 1800], [3840, 2160]].filter(([a, b]) => a < aw && b < ah), now = exeV.size; if (!L.some(q => q[0] === now[0] && q[1] === now[1])) L.push(now); return L.sort((p, q) => p[0] - q[0] || p[1] - q[1]).map(q => [q.join(' x '), q.join(' x ')]); };
    /** how a sound has to be played now to be as loud as it will be once the slider counts */
    const louder = (v, now) => Math.min(6, Math.pow(v / Math.max(4, now), 1.7));
    const cards = [...document.querySelectorAll('#arenaTips > div, #hordeTips > div')], cap = t => t[0].toUpperCase() + t.slice(1);
    /** somebody in those clothes with that in his hand, for a picture of it */
    const traitFigure = (set, hand) => { const I = window.Inv, W2 = {}; for (const p of ['head', 'torso', 'legs']) if (I.DEFS[set + '_' + p]) W2[p] = I.make(set + '_' + p); const L = composeLook({wear: W2}, pref); if (!L || !L.c) return null; void hand; const A = S.seq.idle, W3 = S.seq.walk, c = document.createElement('canvas'); c.width = (A[1] + W3[1]) * S.w; c.height = S.h; const cg = c.getContext('2d'); cg.drawImage(L.c, A[0] * S.w, 0, A[1] * S.w, S.h, 0, 0, A[1] * S.w, S.h); cg.drawImage(L.c, W3[0] * S.w, 0, W3[1] * S.w, S.h, A[1] * S.w, 0, W3[1] * S.w, S.h);          // (only the pictures it needs: the whole sheet is big)
      return {draw(g, x, y, s, t, on) { const f = on ? A[1] + Math.floor(t * 9) % W3[1] : Math.floor(t * 2.2) % A[1]; g.drawImage(c, f * S.w, 0, S.w, S.h, Math.round(x - S.w * s / 2), Math.round(y - S.h * s + 4), S.w * s, S.h * s); }}; };
    let traitUI = null, traitDone = null; const traitOpen = back => { if (!TRT || !window.TraitUI) return; const O = mm.outfits; if (!traitUI) window.TRAITUI = traitUI = window.TraitUI.create(screenEl, {snd: (k, o) => Snd.play(k, Object.assign({vol: 0.7}, o)), closed: () => { chT = 0; const f = traitDone; traitDone = null; if (f) f(); else screenEl.focus(); }, icon: (g, k, x, y, s) => craftApi().pic(g, k, x, y, s), figure: traitFigure, honor: () => UL.left(), unlocks: UL,
      outfits: () => { const L = traitO ? traitO.list() : [], now = TRT.Purse.slot(), o = []; L.forEach((q, i) => { if (!q && i !== now) return; const c = document.createElement('canvas'); c.width = 24; c.height = 34; const s = stillOf(q ? {...pref, ...q.q} : pref); if (s) c.getContext('2d').drawImage(s, 4, 1, 24, 34, 0, 0, 24, 34); o.push([i, q && q.n || 'Outfit ' + (i + 1), c]); }); return o; }, pick: i => { const q = traitO && traitO.list()[i]; if (q) traitO.wear(q.q, i); },
      state: () => CH.live() && ME.ch && TRT.pack(ME.ch) !== TRT.pack(TRT.Purse.now()) && !(TRT.Purse.now() && TRT.Purse.now().a === ME.ch.a) ? 'Another archetype counts from your next run on' : 'They count in Standard, Endless and Warfield. Every outfit has its own, and all of your Points'}); void O; traitDone = back || null; traitUI.open(); }; let traitO = null;
    mm = window.MainMenu.create(screenEl, {
      traits: TRT && window.TraitUI ? {seen: () => TRT.Purse.seen(), open: back => traitOpen(back), now: () => { const b = TRT.Purse.now(); return b ? [TRT.BY[b.a].n, TRT.BY[b.a].c] : null; }} : null,
      snd: k => Snd.play({tick: 'uitick', click: 'uipick', open: 'uiopen', close: 'uiclose', deny: 'uideny'}[k] || k, {vol: 0.7}), busy: () => !!(con && con.on) || lobbyOn() || !!(traitUI && traitUI.on), choose: () => soloChoose(), opened: () => { letGo(); if (ui.open) ui.close(); if (menu && menu.open) menu.close(); }, left: () => { if (voiceBox && voiceBox.home) voiceBox.home(); }, closed: () => { keys.clear(); if (voiceBox && voiceBox.home) voiceBox.home(); screenEl.focus(); },
      art: window.Title ? window.Title.create({sprites: S, props: window.PROPS, zombies: ZOMB, propImg: img(window.PROPS.img), you: () => plSheet || SURV}) : null, view: () => [VW, VH, scale],
      /** back to the first screen: whatever was going on is over */
      unlocks: window.Unlocks || null, join: joinPage, linked: () => NET.role === 'client', admin: () => NET.role === 'client' && !!NET.admin, roster: () => NET.roster || [], command: t => con.run(t), alone: () => !EXE || !!exeV && exeV.channel === 'test', online: () => !!EXE || !window.claude,
      leave() { lifeAgain(); if (NET.role) NET.leave('left'); if (GM) GM.stop(); if (gv) gv.state(null); ME.team = 0; ME.hid = false; if (STD) STD.stop(); stdIn(null); if (lobby) lobby.state(null); con.exec('clear'); pl.down = null; prag.clear(); reborn(); con.exec('remove built'); con.exec('weather clear'); con.exec('light day'); sightOn = false; },
      quit: EXE ? () => EXE.quit() : null, foot: () => (exeV ? `${exeV.name}, version ${exeV.version}` : '') + (honorNow() ? (exeV ? '   ' : '') + 'Honor ' + UL.left() : ''), start: newGame,
      play: () => { const free = pref.mode !== 'std' || !window.Standard; return [...(lobby ? [] : [{t: 'Mode', ...set('mode', () => { if (mm && mm.on && mm.page === 'new') mm.go('new'); }), of: [['std', 'Standard'], ['free', 'Sandbox']]}]), ...(!free && window.Standard ? [{t: 'Difficulty', ...set('hard'), of: window.Standard.HARD.map((q, i) => [i, q.name])}] : []),
        {t: 'Place', ...set('place'), of: [['city', 'Any city'], ...(CT ? Object.keys(CT.PLACES).filter(k => !CT.PLACES[k].hidden).map(k => [k, CT.PLACES[k].name]) : []), ['arena', 'Practice field']]}, {t: 'Size', ...set('size'), of: [['small', 'Small'], ['medium', 'Medium'], ['big', 'Big'], ['huge', 'Huge']]}, ...(!free ? [] : [{t: 'Time', ...set('time'), of: [['day', 'Day'], ['dusk', 'Dusk'], ['night', 'Night'], ['midnight', 'Midnight']]}]),
        {t: 'Weather', ...set('sky'), of: [...(climate ? [['auto', 'Changes by itself']] : []), ['clear', 'Clear'], ...Object.keys(sky.kinds).filter(k => window.Weather.KINDS[k]).map(k => [k, sky.kinds[k].name || cap(k)])]}, ...(!free ? [] : [{t: 'Zombies', ...set('zombies'), of: [[0, 'None'], [10, '10'], [40, '40'], [120, '120'], [300, '300'], [600, '600']]}, {t: 'Enemy survivors', ...set('foes'), of: [[0, 'None'], [1, '1'], [3, '3'], [5, '5'], [8, '8']]}]),
        {t: 'See behind walls', ...set('sight'), of: [[false, 'Yes'], [true, 'No']]}, {t: 'Furniture', ...set('decor'), of: DECOR_OF}, {t: 'Map number', type: 'Random', max: 6, get: () => pref.seed, set: v => { pref.seed = v.replace(/\D/g, ''); savePref(); }}]; },
      skins: window.Looks ? window.Looks.SKINS : [], parts: window.Looks ? window.Looks.PARTS : [], news: window.CHANGES ? since => { const L = window.CHANGES; return since ? L.filter(q => q.v > since) : L; } : null, newsDue: () => { const L = window.CHANGES; if (!L || !L.length) return 0; let had = 0; try { had = +(localStorage.getItem('tikiSeen') || 0); if (!had && playedBefore) had = L[0].v - 1; localStorage.setItem('tikiSeen', L[0].v); } catch (e) { return 0; } return had && had < L[0].v ? had : 0; },          /* (somebody new isn't told what used to be different) */
      wornParts: window.Looks ? window.Looks.WORN : [], talk: window.Talk ? () => [{t: 'Speech', ...set('talk'), of: ONOFF}, {t: 'Typing sound', get: () => pref.typing, set: v => { pref.typing = v; savePref(); }, of: window.Speech.SOUNDS, say: 'sound'}, {t: 'Voice pitch', get: () => pref.pitch, set: v => { pref.pitch = v; savePref(); }, of: window.Speech.PITCHES, say: 'pitch'}, {t: 'Letters', get: () => pref.font, set: v => { pref.font = v; savePref(); }, of: window.Speech.FONTS, say: 'font'}, {t: 'Text colour', get: () => pref.ink, set: v => { pref.ink = v; savePref(); }, of: window.Speech.COLOURS, say: 'colour'}] : null, sample: (text, over, mood, o) => talk && talk.sample(text, {...window.Speech.style(myStyle()), ...over}, mood, UK * (window.devicePixelRatio || 1), o), family: k => window.Speech.family(k), ink: k => window.Speech.COLOURS.find(q => q[0] === k)[2], look: () => window.Looks.fair(pref), setLook,
      /** what a choice looks like on you: part k as v, everything else as it is. 20 x 20 of your head or of your body, or 15 x 15 of your face */
      portrait(c, k, v) { const q = stillOf({...pref, [k]: v}); if (!q) return false; const n = /^(eyes|brows|scar|paint|specs)$/.test(k) ? 15 : 20, [x, y] = n === 15 ? [8, 6] : k === 'arms' ? [6, 16] : k === 'neck' ? [6, 13] : k === 'hat' ? [6, 0] : [6, 2]; c.width = c.height = n; c.getContext('2d').drawImage(q, x, y, n, n, 0, 0, n, n); return true; },
      /** a small picture of somebody dressed like that: the upper part of him */
      figure(c, look) { const q = stillOf({...pref, ...look}); if (!q) return false; c.width = 24; c.height = 34; c.getContext('2d').drawImage(q, 4, 1, 24, 34, 0, 0, 24, 34); return true; },
      /** outfits: everything about how you look, in places of its own. dice: something at random */
      outfits: window.Looks ? traitO = {N: 10, list: () => { let L = []; try { L = JSON.parse(localStorage.getItem('tikiOutfits') || '[]'); } catch (e) { /* storage may be off */ } return Array.from({length: 10}, (_, i) => { const q = Array.isArray(L) && L[i]; return q && q.q ? {n: String(q.n || '').slice(0, 14), q: window.Looks.fair(q.q)} : null; }); },
        put(i, o) { if (TRT && o && !this.list()[i]) { const b = TRT.Purse.now(); if (b && !TRT.Purse.build(i)) TRT.Purse.keep(i, b); } const L = this.list(); L[i] = o; try { localStorage.setItem('tikiOutfits', JSON.stringify(L)); } catch (e) { /* storage may be off */ } }, now: () => window.Looks.fair(pref), wear: (q, i) => { if (TRT && i !== undefined) TRT.Purse.wear(i); setLook(window.Looks.fair(window.Unlocks ? window.Unlocks.own(q) : q)); }, dice: () => window.Looks.dice(Math.random)} : null,
      drawLook(g, dir, t, bare, over) { const inv = bare ? {wear: {}} : ME.inv, as = over ? {...pref, ...over} : pref, k = wearKey(inv, window.Looks && window.Looks.fair(as)); let L = menuLooks.get(k); if (!L) { L = composeLook(inv, as); if (L) { menuLooks.set(k, L); if (menuLooks.size > 4) menuLooks.delete(menuLooks.keys().next().value); } } g.clearRect(0, 0, 40, 50); if (!L) return; const q = S.seq[Math.floor(t / 4) % 2 ? 'walk' : 'idle'], f = Math.floor(t * (q[1] > 4 ? 9 : 2.2)) % q[1]; g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(12, 41, 16, 3); g.fillRect(14, 40, 12, 5); g.drawImage(L.c, (q[0] + f) * S.w, dir * S.h, S.w, S.h, 4, 5, S.w, S.h); },
      tabs: {
        game: () => [{t: 'Enemy survivors', ...set('foeSkill'), of: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']]}, {t: 'Hit marks', ...set('marks'), of: ONOFF}, {t: 'Calmer flashes', ...set('calm'), of: ONOFF}, {t: 'Henry can use my voice', get: () => pref.takeVoice !== false, set: v => { pref.takeVoice = v; savePref(); }, of: ONOFF}, {t: 'Keys along the bottom', ...set('hints'), of: ONOFF}, ...(profile && DISCORD ? [{t: 'Show on Discord', ...set('discord'), of: ONOFF}] : [])],
        video: () => [{t: 'Display', get: full, set: v => { if (EXE) { exeFull = pref.full = v; savePref(); EXE.full(v); setTimeout(() => { if (mm.on && mm.page === 'video') EXE.info().then(i => { exeV = i || exeV; mm.go('video'); }); }, 350); } else try { if (v) screenEl.parentElement.requestFullscreen().catch(() => {}); else document.exitFullscreen(); } catch (e) { /* not allowed here */ } }, of: [[true, 'Fullscreen'], [false, 'Window']]},
          ...(EXE && EXE.size && !exeFull && exeV && exeV.size ? [{t: 'Window size', get: () => exeV.size.join(' x '), set: v => { const s = v.split(' x ').map(Number); exeV.size = s; EXE.size(...s); }, of: winSizes()}] : []),
        ...(glr ? [EXE && EXE.graphics && exeV && exeV.way !== undefined ? {t: 'Drawn by', get: () => renderer === 'canvas' ? 'canvas' : exeV.way, set: v => { renderer = v === 'canvas' ? v : 'webgl'; if (v !== 'canvas' && v !== exeV.way) { exeV.way = v; exeV.wayBad = ''; EXE.graphics(v); } syncToggles(); }, of: [['', exeV.wayNow ? 'Direct3D, after a restart' : 'Direct3D 11'], ['vulkan', exeV.wayNow ? 'Vulkan' : exeV.wayBad ? 'Vulkan (did not work)' : 'Vulkan, after a restart'], ['canvas', 'Processor']]} : {t: 'Drawn by', get: () => renderer, set: v => { renderer = v; syncToggles(); }, of: [['webgl', 'Graphics card'], ['canvas', 'Processor']]}, {t: 'Sprite detail', get: () => glMode, set: setDetail, of: [['auto', 'Automatic'], ['full', 'Full'], ['half', 'Half']]}] : []), {t: 'Graphics', ...set('gfx'), of: [['auto', 'Automatic'], ['full', 'Full'], ['low', 'Light'], ['min', 'Lightest']]}, {t: 'Fps limit', ...set('cap'), of: [[0, 'Off'], ...[30, 45, 60, 75, 90, 120, 144, 165, 240].map(n => [n, String(n)])]}, {t: 'Screen effects', ...set('effects'), of: [[1, 'Full'], [0.5, 'Less'], [0, 'Off']]}, {t: 'Particles', ...set('parts'), of: [[1, 'Full'], [0.4, 'Less'], [0, 'Off']]}, {t: 'Screen shake', ...set('shake'), of: [[1, 'Full'], [0.5, 'Half'], [0, 'Off']]}, {t: 'Fps in the corner', ...set('fps'), of: ONOFF}, {t: 'Ping in the corner', ...set('ping'), of: ONOFF}, {t: 'Where the server sees you', ...set('spot'), of: ONOFF}],
        sound: () => [{t: 'Sound', get: () => !sndUserMuted, set: v => { if (v === sndUserMuted) $('soundBtn').click(); }, of: ONOFF}, {t: 'Volume', get: () => SND.level, set: v => { Snd.unlock(); setVolume(v); if (sndUserMuted && v > 0) $('soundBtn').click(); }, bar: [0, 100, 5], try: v => Snd.play('uitick', {vol: 0.7 * louder(v, SND.level)})},
          ...(Snd.KINDS || []).map(([k, t, key, o]) => k === 'voice' && voice ? {t, id: 'voice:vol', get: () => voice.set.vol, set: v => { Snd.unlock(); voice.change('vol', v); }, bar: [0, voice.MOST, 10]} : ({t, get: () => Snd.kind(k), set: v => { Snd.unlock(); Snd.setKind(k, v); pref.mix[k] = Snd.kind(k); savePref(); }, bar: [0, 100, 5], try: key ? v => Snd.play(key, {merge: 0.12, ...o, vol: (o && o.vol || 0.8) * louder(v, Snd.kind(k))}) : null}))],
      }, music: window.Music || null, intro: window.Title && window.Title.intro ? window.Title.intro : null,
      voice: voice ? (b, desk) => { voiceBox.desk = desk; voiceBox.home = () => { voiceBox.desk = null; screenEl.append(voiceBox.el); voiceBox.toggle(false); voiceBox.home = null; }; b.append(voiceBox.el); voiceBox.toggle(true); } : null,
      keys: window.Keys, fixed: () => [['Mouse', 'Aim and look ahead'], ['Esc', 'Menu, close'], ['F2', 'Console too'], ...(EXE ? [['F11', 'Fullscreen or window'], ['F5', 'Start again with the newest version']] : [])],
      guide: () => [['Console', () => { const d = $('conHelp').cloneNode(true); d.className = ''; d.removeAttribute('id'); const h = d.querySelector('h2'); if (h) h.remove(); return d; }], ...cards.map(c => [c.querySelector('h2').textContent, () => { const d = document.createElement('div'); for (const p of c.querySelectorAll('p')) d.append(p.cloneNode(true)); return d; }]), ...(window.PropView && $('propShelf') ? [['All furniture', () => { const p = $('propShelf'); p.open = true; return p; }]] : [])],
    });
    usePrefs(); setLook({}); if (!navigator.webdriver) { mm.open(); mm.startIntro(); } else mm.first = false;          // (a browser run by a test goes straight into the game)
  }
  /** the program is told what draws the picture: if that's no graphics card at all, a choice like Vulkan is taken back */
  if (window.tiki && window.tiki.drawn) setTimeout(() => { const card = graphicsCard(); window.tiki.drawn({ok: !!glr && !/swiftshader|llvmpipe|basic render|unknown|^none/i.test(card), card}); }, 5000);
  /** the app's icon: a tiki mask off the sprite sheet */
  function appIcon() {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    g.fillStyle = '#0f2218'; g.fillRect(0, 0, 256, 256); g.drawImage(ZOMB[0], 5, 1, 22, 22, 18, 18, 220, 220); return c.toDataURL('image/png');
  }

  // ---------------------------------------------------------------- UI wiring
  const $ = id => document.getElementById(id);
  function snapshot() { return {mode, view: Object.assign({}, view)}; }
  function syncToggles() {
    document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', !!view[b.dataset.view]));
    $('sepBtn').setAttribute('aria-pressed', horde.separation);
    $('walkBtn').setAttribute('aria-pressed', horde.active);
    $('behBtn').setAttribute('aria-pressed', horde.behaviours);
    $('avoidBtn').setAttribute('aria-pressed', horde.avoidance);
    $('sprintBtn').setAttribute('aria-pressed', horde.sprinters);
    $('ragBtn').setAttribute('aria-pressed', opts.ragdolls); $('atkBtn').setAttribute('aria-pressed', horde.attacks);
    $('liveBtn').setAttribute('aria-pressed', horde.lively);
    document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode));
    $('hordePanel').hidden = mode !== 'horde';
    const rb = $('rendBtn');
    if (rb) { rb.textContent = renderer === 'webgl' ? 'Renderer: GPU (WebGL)' : 'Renderer: Canvas'; rb.disabled = !glr && renderer === 'canvas' && !!glInfo; rb.title = glInfo; }
    const db = $('detailBtn');
    if (db) { db.textContent = `Sprite detail: ${glMode === 'auto' ? 'Auto' : glMode === 'full' ? 'Full' : 'Half'}${glMode === 'auto' ? (glRes < 1 ? ' (half now)' : ' (full now)') : ''}`; db.hidden = renderer !== 'webgl'; }
    if (glCanvas) glCanvas.hidden = renderer !== 'webgl'; { screenEl.classList.toggle('whole', wholeNow()); }
    if (topCanvas) topCanvas.hidden = renderer !== 'webgl' && lightMode === 'day';
    $('arenaTips').hidden = mode === 'horde';
    $('mini').hidden = !(view.mini && mode === 'horde');
  }

  function goCity(size, seed, style) { loadMap('city', size, seed, style); if (NET.role !== 'server') { if (MAP.starts) { [ME.x, ME.y] = farStart(); cam.x = ME.x; cam.y = ME.y - 16; } roundStart(); } if (brains && brains.houses) brains.houses(); syncToggles(); }
  function setMode(m) { loadMap(m === 'horde' ? 'debug' : 'arena'); if (NET.role !== 'server') roundStart(); syncToggles(); }


  // ---------------------------------------------------------------- the world as something to send (sync.js)
  const r1 = v => Math.round(v * 10) / 10, itemOut = e => e.rest ? {it: e.it, x: r1(e.x), y: r1(e.y), a: e.a, n: e.nid} : {it: e.it, x: r1(e.x), y: r1(e.y), a: r1(e.a), n: e.nid, f: [r1(e.z), r1(e.vx), r1(e.vy), r1(e.vz), r1(e.va)]};
  function itemIn(q) { const f = q.f, e = {it: q.it, x: q.x, y: q.y, z: f ? f[0] : 0, vx: f ? f[1] : 0, vy: f ? f[2] : 0, vz: f ? f[3] : 0, a: q.a, va: f ? f[4] : 0, rest: !f, hit: null, by: null, far: true, nid: q.n}; items.push(e); return e; }
  /** anything new on the ground here is news for the others */
  function newThings() { for (let k = items.length - 1; k >= 0; k--) { const e = items[k]; if (e.nid === undefined && !e.live && !e.told) { e.told = true; NET.dropped(e); } } }
  const doorOut = d => [doorKey(d), d.shut ? 1 : 0, d.locked ? 1 : 0, d.broken ? 1 : 0, r1(d.hp), Math.round(d.a * 100) / 100, Math.round(d.rest * 100) / 100, Math.round((d.wear || 0) * 100) / 100];
  function doorIn(q) { const d = doorById(q[0]); if (!d) return; const was = d.shut; d.shut = !!q[1]; d.locked = !!q[2]; d.broken = !!q[3]; d.hp = q[4]; d.wear = q[7]; if (was !== d.shut) { if (d.shut) { d.a = d.v = 0; d.rest = 0; } else if (Math.abs(d.a) < 0.1) { d.a = q[5]; d.rest = q[6]; d.v = 0; d.settled = true; } doors._tile(d, false); } }
  const doorsOut = () => ({d: doors.doors.filter(d => !d.D && !d.free).map(doorOut), g: doors.windows.filter(w => !w.glass).map(w => [w.tx, w.ty]), l: [...lampOut], f: [...goneDecor], w: [...goneWalls]}), doorsIn = q => { const was = NET.replay; NET.replay = true; if (q.w && q.w.length) wallsDown(q.w, 0, 0, true); for (const k of q.f || []) decorDown(k, '', true); for (const d of q.d) doorIn(d); for (const [x, y] of q.g) { const w = doors.paneAt(x, y); if (w && w.glass) doors.shatter(w); } for (const k of q.l || []) lampDown(k, true); NET.replay = was; };
  // the weather that makes itself (climate.js): run by whoever runs the world
  // Standard mode (standard.js, stdworld.js): run by whoever runs the world, seen by everybody (stdview.js)
  const stdTold = () => { const S = STD && STD.on ? STD.S.state() : null; if (S) S.calm = STD.calm().concat(STD.mates()).map(([w, p]) => [w.nid === undefined ? w.id : w.nid, p]); return S; }, stdIn = q => { if (q && q.hk) kans.hardK = q.hk; modIn(q); if (stdV) stdV.state(q || null); horde.ban = q && q.held ? [q.core[0] - 100, q.core[1] - 100, q.core[2] + 100, q.core[3] + 100] : null; };
  // ---- the dead of Standard mode: when nobody can save them any more they may come back as one of the others: on the zombies' side, with their voice gone deep. Their run is over all the same
  const RISE = 60, canRise = () => NET.role === 'client' && !!(stdV && stdV.q) && gone() && !(ends && ends.on) && ME.down.deadT > (ME.undead ? 10 : RISE) && living().some(w => w.team !== 1);
  const riseAgain = w => {
    if (!STD || !STD.on || !w.down || !w.down.dead) return null; const I = window.Inv; if (!w.undead) { const old = w.inv; as(w, () => { for (const it of [old.hand, ...(old.second || []), ...old.pockets, ...['back', 'torso', 'head', 'legs', 'face'].map(p => old.wear[p])]) if (it) dropItem(JSON.parse(JSON.stringify(it))); }); }
    const P = STD.people(), p = P[(Math.random() * P.length) | 0] || w, at = STD.spot(p.x, p.y, 300, 560, {any: true}) || [w.x, w.y], inv = new I.Inventory(), L = window.Squad.HALF; inv.hand = I.make(L[(Math.random() * L.length) | 0]); return {x: at[0], y: at[1], inv: {h: inv.hand, w: {}, p: [], s: null}, look: window.Looks.infected(Math.random)};
  };
  const risen = (q, into) => { as(ME, () => leaveBody()); if (fly) setFly(false); watch = null; ME.down = null; as(ME, () => prag.clear()); ME.inv = new window.Inv.Inventory(); into(ME.inv, q.inv); ME.team = 1; ME.undead = ME.half = true; ME.look = q.look; as(ME, () => { reborn(); cleanSkin(pl); }); ME.x = q.x; ME.y = q.y; ME.vit.hp = 100; ME.safeT = 1; cam.x = ME.x; cam.y = ME.y - 16; if (voice && voice.deep) voice.deep(true); pokeHud(); };
  const lifeAgain = () => { if (!ME.undead) return; ME.undead = ME.half = false; ME.team = 0; ME.anti = 0; ME.look = window.Looks ? window.Looks.fair(pref) : null; if (voice && voice.deep) voice.deep(false); };
  /** cover art (covers.js): the figures on it are dressed like anybody else */
  let covers = null; const COVERWEAR = {swat: ['swat', 'assaultpack'], gunner: ['gunner'], recon: ['recon', 'daypack'], heavy: ['heavy', 'assaultpack'], lumber: ['lumber', 'hikingpack'], hoodie: ['hoodie'], coat: ['leather']}, coverArt = () => covers || (covers = window.Covers ? window.Covers.create({sprites: S, zombies: ZOMB, props: window.PROPS, propImg: img(window.PROPS.img), sheet: n => { const [set, back] = COVERWEAR[n] || [], wear = {}; for (const p of ['head', 'torso', 'legs']) if (window.Inv.DEFS[set + '_' + p] && !(p === 'head' && n === 'coat')) wear[p] = {key: set + '_' + p}; if (back) wear.back = {key: back}; const L = composeLook({wear}, {}); return L ? L.c : null; }}) : null);
  // ---------------------------------------------------------------- the other modes (games.js, hatred.js, tutorial.js): run by whoever runs the world, seen through gameview.js
  let bossV = null; let GM = null, gv = null; const WORDS_WON = [['THE', 1, 0], ['TIKIS', 2, 1], ['LOST', 2, 2]], WORDS_LOST = [['THE', 1, 0], ['TIKIS', 2, 1], ['WON', 2, 2]], WORDS_EVEN = [['THAT', 1, 0], ['WAS', 2, 1], ['IT', 2, 2]];
  /** something is done to you: put somewhere, healed, given things. into: how a bag travels (sync.js) */
  const putIn = (q, into) => {
    if (q.team !== undefined) ME.team = q.team; if (q.hid !== undefined) { ME.hid = !!q.hid; if (!q.hid) ME.safeT = 1; } if (q.fresh) { lifeAgainBody(q); } if (q.inv) { if (gun.act) cancelGunAct(); const v0 = ME.inv.ver; ME.inv = new window.Inv.Inventory(); into(ME.inv, q.inv); ME.inv.ver = Math.max(v0, ME.inv.ver) + 1; if (q.fresh) { chKit = true; chT = 0; } }
    for (const i of q.take || []) { const it = [...ME.inv.all()].find(e => e.id === i); if (it) ME.inv.lose(it); } if (q.add) as(ME, () => { for (const it of q.add) { const p = q.wear && (/_(head|torso|legs)$/.exec(it.key) || [])[1]; if (p) { const was = ME.inv.wear[p]; ME.inv.wear[p] = it; if (was && was.slots) for (const e of was.slots) if (e && ME.inv.add(e)) dropItem(e); } else if (ME.inv.add(it)) dropItem(it); } }); if (q.up) { const it = [...ME.inv.all()].find(e => e.id === q.up[0]); if (it) { it.up = q.up[1]; if (q.up[3]) it.big = q.up[3]; if (q.up[2] && !window.Attach.why(it, q.up[2])) { const was = window.Attach.fit(it, window.Inv.make(q.up[2])); if (was) as(ME, () => { if (ME.inv.add(was)) dropItem(was); }); } ME.inv.ver++; } }
    if (q.hand) { const it = [...ME.inv.all()].find(e => e.id === q.hand), h = ME.inv.hand; if (it && it !== h) { ME.inv.lose(it); ME.inv.hand = it; if (h && ME.inv.add(h)) as(ME, () => dropItem(h)); } } if (q.at) { ME.x = q.at[0]; ME.y = q.at[1]; ME.vx = ME.vy = 0; ME.shove = null; cam.x = ME.x; cam.y = ME.y - 16; if (gv) gv.placed(); } if (q.look !== undefined) ME.look = q.look; ME.inv.ver++; pokeHud();
  };
  const lifeAgainBody = q => { if (fly && !q.hid) setFly(false); watch = null; if (ME.down) as(ME, () => { leaveBody(); ME.down = null; prag.clear(); }); as(ME, () => { reborn(); cleanSkin(ME); }); ME.vit.hp = 100; ME.vit.food = Math.max(ME.vit.food, 80); ME.vit.water = Math.max(ME.vit.water, 80); ME.safeT = 1.5; if (NET.role) NET.paint(ME, ['new']); };
  const packQ = q => q.inv ? {...q, inv: NET.invOut(q.inv)} : q, gameTell = (w, s) => { if (NET.role === 'server') { const P = w.net && w.net.P; if (P) NET.toOne(P, ['gm', s]); } else gameIn(s); }, gameIn = q => { if (gv) gv.state(q); if (q && q.teams && NET.role === 'client') for (const w of folk) if (w !== ME && w.nid !== undefined && q.teams[w.nid] !== undefined) w.team = q.teams[w.nid]; };
  const gamePut = (w, q) => { if (NET.role === 'server') { const P = w.net && w.net.P; if (q.team !== undefined) w.team = q.team; if (q.hid !== undefined) w.hid = !!q.hid; if (q.at) { w.x = q.at[0]; w.y = q.at[1]; if (w.net.buf) w.net.buf.length = 0; } if (P) NET.toOne(P, ['gp', packQ(q)]); if (q.inv) NET.invIn(w.inv, JSON.parse(JSON.stringify(NET.invOut(q.inv)))); } else putIn(JSON.parse(JSON.stringify(packQ(q))), NET.invIn); };
  const gameCue = (...q) => { if (gv) gv.cue(...q); }, cueAll = (...q) => { if (NET.role === 'server') NET.toAll(['gx', ...q]); else gameCue(...q); }, cueOne = (w, ...q) => { if (NET.role === 'server') { const P = w.net && w.net.P; if (P) NET.toOne(P, ['gx', ...q]); } else gameCue(...q); };
  const gameEnd = (won, title, text, words, more) => { const q = {won: k => { const w = NET.role === 'server' ? folk.find(p => p.net && p.net.P && p.net.P.key === k) : ME; return !!w && won(w); }, note: [title, text].filter(Boolean).join('.  '), extra: 25, ...(GM.M && GM.M.night !== undefined ? {night: GM.M.night} : 0), ...(more || 0)}; const any = GM.all(), all = any.length && any.every(won), none = !any.some(won); q.words = words || (all ? WORDS_WON : none ? WORDS_LOST : WORDS_EVEN); if (NET.role === 'server') { if (WORLD.onEndRun) WORLD.onEndRun(q); } else solo.finish(q); };
  const gamesStart = () => { if (window.Games && STD) GM = window.Games.create(Object.assign(Object.create(WORLD), {NET, hands: STD, rules: v => { if (v) [pvpOn, friendK] = v; return [pvpOn, friendK]; }, unbar: (tx, ty) => { const d = doors.at(tx, ty); if (!d) return; NET.zed(() => { doors.unlock(d); doors.open(d, doors.side(d, d.cx, d.cy + 8)); if (NET.role) { NET.tell('dd', doorKey(d), 'unlock', 0); NET.tell('dd', doorKey(d), 'open', doors.side(d, d.cx, d.cy + 8)); } }); },
    /** thrown over by a blast */
    fell: (w, uid, dx, dy, p = 1.2) => { const i = hb._index(uid); if (i >= 0 && folk.includes(w)) as(w, () => { horde.downCd[i] = 0; horde.arm[i] = 0; fellZombie(i, dx, dy, p); Snd.play('shovehit', {x: w.x, y: w.y, vol: 1}); }); }, slay: (w, uid, dx, dy) => { const i = hb._index(uid); if (i >= 0 && folk.includes(w)) NET.zed(() => as(w, () => { horde.arm[i] = 0; hurtZombie(i, 999, dx, dy, 110); })); }, knock: (w, x, y, p) => { if (folk.includes(w)) as(w, () => { pl.downCd = 0; const b = pl.brain; pl.brain = null; try { if (ragdollPlayer(x, y, p, 90) && pl.down) { pl.down.quick = false; pl.down.stay = 2.4; } } finally { pl.brain = b; } }); },
    /** the sergeant shows how it's done */
    demo: (w, what, x, y) => { if (!folk.includes(w)) return; if (what === 'die') { w.hid = false; as(w, () => { w.vit.hp = 0; }); return; } as(w, () => { const l = Math.hypot(x - pl.x, y - pl.y) || 1; pl.ax = (x - pl.x) / l; pl.ay = (y - pl.y) / l; gun.aim[0] = x; gun.aim[1] = y; pl.shoveCd = 0; if (what === 'shove') startShove(); else { melee.press(); later(0.12, () => as(w, () => melee.release())); } }); }, litAt: (x, y, own) => litAt(x, y, own), lampOn, openFor: (tx, ty, smash, dx, dy) => { const d = doors.at(tx, ty); if (!d || !d.shut) return; NET.zed(() => { if (smash || d.planks || d.D) KC.smashDoor(d, d.cx, d.cy, dx / (Math.hypot(dx, dy) || 1), dy / (Math.hypot(dx, dy) || 1)); else { if (d.locked) doors.unlock(d); doors.open(d, doors.side(d, d.cx - dx, d.cy - dy)); if (NET.role) { NET.tell('dd', doorKey(d), 'unlock', 0); NET.tell('dd', doorKey(d), 'open', doors.side(d, d.cx - dx, d.cy - dy)); } } }); }, smashAt: (x, y, r) => NET.zed(() => { KC.smashAhead(x, y, r, 400); const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const d = doors.at(tx + i, ty + j); if (d && d.shut) KC.smashDoor(d, d.cx, d.cy, i, j); } }), squads, squadOf, GN: GN.DEFS, map: () => MAP, wet: wetAt, roofed, outdoors, view: VIEW, items, run: t => con.exec(t), lampsIn: (...q) => LAMPSIN(...q), doorAt: (tx, ty) => doors.at(tx, ty), lightNow: () => lightTo, light: k => { if (k !== lightTo) { setLightMode(k); NET.envChanged && NET.envChanged(); } }, near: (x, y, r) => { const n = horde.count ? horde.query(x - r, y - r, x + r, y + r, zbuf) : 0; let m = 0; for (let k = 0; k < n; k++) if (horde.alive[zbuf[k]] && Math.hypot(horde.x[zbuf[k]] - x, horde.y[zbuf[k]] - y) < r) m++; return m; }, put: gamePut, tell: gameTell, end: gameEnd, cueAll, cueOne, dropAt: (it, x, y) => spawnItem(it, x, y), standardWorld, blast: (x, y) => { blast(x, y, BM.K.dynamite || BM.K.grenade, 'dynamite'); }, fresh: () => { const keep = ME.hid; clearAll(); ME.hid = keep; if (NET.role === 'server') NET.itemsAgain(true); }, clearPeople: () => { for (const q of squads.values()) q.clear(); }, noiseThere: (x, y) => { cueAll('sound', pick1(['woodcrack', 'clank', 'glassbreak', 'thud', 'droprattle']), x, y); }})); };
  /** words on the ground, in blood, for good */
  function writeBlood(t, x, y) { if (!BODIES) return; const c = document.createElement('canvas'), n = t.length * 9 + 12; c.width = n; c.height = 26; const g = c.getContext('2d', {willReadFrequently: true}); g.font = '10px Silkscreen'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(t, n / 2, 13); const d = g.getImageData(0, 0, n, 26), p = d.data; g.clearRect(0, 0, n, 26); for (let j = 0; j < 26; j++) for (let i = 0; i < n; i++) if (p[(j * n + i) * 4 + 3] > 120) { g.fillStyle = Math.random() < 0.3 ? '#7e1416' : '#560b10'; const w = Math.round(Math.sin(i * 0.21) * 1.4); g.fillRect(i, j + w, 1, 1); if (Math.random() < 0.05) { g.fillStyle = '#560b10'; g.fillRect(i, j + w, 1, 2 + Math.random() * 7 | 0); } if (Math.random() < 0.06) g.fillRect(i + (Math.random() * 7 | 0) - 3, j + w + (Math.random() * 5 | 0) - 2, 1, 1); } BODIES.on(x, y, n / 2 + 4, q => q.drawImage(c, Math.round(x - n / 2), Math.round(y - 12))); }
  /** cracks running over the front of a wall, r px out from x. A bit further every time it's asked */
  function crackWall(x, ty, r) { let seed = 7; const rn = () => (seed = seed * 16807 % 2147483647) / 2147483647; for (let k = 0; k < 7; k++) { let a = k / 7 * 6.283 + rn() * 0.7, px = x, py = 9; for (let i = 0; i < r; i++) { if (rn() < 0.22) a += (rn() - 0.5) * 1.7; px += Math.cos(a); py += Math.sin(a) * 0.62; if (py < 0) { py = 0; a = -a; } if (py > 17) { py = 17; a = -a; } const tx = Math.floor(px / TILE), s = stains.wallSlot(tx, ty); if (s >= 0) stains.crackAt(s, Math.floor(px) - tx * TILE, Math.floor(py), i < r * 0.4 && k % 2 ? 2 : 1); } } }
  let pictureCss = '', threwAt = 0; const sarge = {}; 
  /** every lamp in a part of the map, on or off */
  const LAMPSIN = (x0, y0, x1, y1, on) => { for (const [k, L] of light.lights) if (L.static && L.x >= x0 && L.x <= x1 && L.y >= y0 && L.y <= y1) light.set(k, {on}); };
  const KINDART = {}; const gameHooks = () => ({bench: (x, y) => { [0, 0.16, 0.34].forEach((t, i) => later(t, () => { Snd.play('hammer', {x, y, vol: 1.3, rate: 1 + i * 0.12}); fx.emit('bsparks', x, y + 4, {z: 16, dir: -1.57, count: [9, 14]}); })); later(0.5, () => { Snd.play('uiplace', {x, y, vol: 1.3, rate: 0.9}); Snd.play('clankbig', {x, y, vol: 0.8, rate: 1.3}); fx.emit('bsparks2', x, y + 4, {z: 18, dir: -1.57, count: [5, 8]}); flashLight(x, y, 90, 1.2, [0.6, 0.85, 1], 0.14); }); }, camera: q => { sceneCam = q; }, zoom: k => { if (k !== sceneZoom) { sceneZoom = k; layout(); } }, steer: D => { ME.drive = D; if (D) { gun.trig = gun.ads = false; keys.clear(); } }, shut: () => { if (ui.open) ui.close(); if (atlas && atlas.on) atlas.close(); if (menu && menu.open) menu.close(); }, shake: v => shake(v), safe: on => { ME.safeT = on ? 90 : Math.min(ME.safeT || 0, 1.2); }          /* (from 60 up nobody blinks) */, cracks: (x, y, r) => cracks.burst(x, y, r), emit: (...q) => fx.emit(...q), later: (t, f) => later(t, f), ringing: (k, s) => { if (Snd.deafen) Snd.deafen(k, s); },
    id: () => NET.role ? NET.id : ME.id, crackWall: (x, ty, r) => crackWall(x, ty, r), write: (t, x, y) => writeBlood(t, x, y), lampsIn: (...q) => LAMPSIN(...q), map: () => MAP, aimed: () => target ? Math.hypot(target.x - ME.x, target.y - ME.y) + 0.1 : 0, doorNear: () => doorBy, busy: () => !!(pl.down || ui && ui.open || pl.use || pl.shove), outdoors: (x, y) => outdoors(x, y),
    /** lying on the floor until it's over; up: getting up the way you do after a fall */
    lie: (on, dx = 0, dy = 1) => as(ME, () => { if (on) { if (!pl.down && ragdollPlayer(pl.x - dx * 8, pl.y - dy * 8, 0.35)) { pl.down.ko = true; pl.ko = 999; } } else if (pl.down && !pl.down.dead) pl.ko = 0; }), throwMe: (x, y, p) => as(ME, () => { if (!pl.down && ragdollPlayer(x, y, p, 60)) { pl.down.quick = false; pl.down.stay = 1.2; } }),
    view: () => [VW, VH, scale], cam: () => camSeen, me: () => ME, snd: (k, vol = 0.8, rate = 1, x, y) => Snd.play(k, x === undefined ? {vol, rate} : {vol, rate, x, y}), send: gameAct, last: (k, vol = 1, rate = 1) => Snd.play(k, {vol, rate, cls: 'over'}), tinker: (x, y) => { if (Math.abs(x - ME.x) > 420 || Math.abs(y - ME.y) > 320) return; Snd.play(Math.random() < 0.5 ? 'hammer' : 'clank', {x, y, vol: 0.3, rate: 0.95 + Math.random() * 0.35}); if (Math.random() < 0.6) fx.emit('flashsparks', x, y, {z: 6, count: [2, 5], speed: [15, 60]}); }, horn: (gx, gy, x, y) => { Snd.play('alarmbell', {x: gx, y: gy, vol: 0.8}); for (const [a, b] of [[gx, gy], [x, y]]) if (Math.abs(a - ME.x) < VW && Math.abs(b - ME.y) < VH) flashLight(a, b - 6, 160, 1.9, [1, 0.12, 0.08], 0.35); }, flash: (x, y) => flashLight(x, y, 130, 1.4, [1, 0.85, 0.55], 0.07), zeds: r => near26(ME.x, ME.y, r), sergeant: () => { const w = folk.find(p => p.name === 'Mini Moca'), c = sarge.c || (sarge.c = document.createElement('canvas')); if (w || !sarge.done) { const q = stillOf({skin: 'grey', hat: 'beret', specs: 'aviators', brows: 'angry'}); if (!q) return null; c.width = 32; c.height = 48 * 4; const g = c.getContext('2d'); for (let v = 0; v < 4; v++) { g.drawImage(q, 0, v * S.h, S.w, S.h, 0, v * 48 + 48 - S.h, S.w, S.h); for (const p of ['legs', 'torso']) { const im = PCS[SET_INDEX.recon][p]; if (im && (im.width || im.naturalWidth)) g.drawImage(im, S.seq.idle[0] * S.w, v * S.h, S.w, S.h, 0, v * 48 + 48 - S.h, S.w, S.h); } } sarge.done = true; } return c; },
    self: () => ({lamp: lampOn(ME), run: Math.hypot(ME.vx, ME.vy) > 95, worn: !!(ME.inv.wear.torso && /carrier/.test(ME.inv.wear.torso.key)), loaded: !!gunOf(ME.inv.hand) && as(ME, () => roundReady(ME.inv.hand, gunOf(ME.inv.hand))), check: !!(stateOf(ME).gun.act && stateOf(ME).gun.act.kind === 'check'), bleed: HP.PARTS.some(p => ME.body[p] && ME.body[p].bleed > 0), shove: !!ME.shove, threw: threwAt && performance.now() - threwAt < 1500}), bleedMe: () => as(ME, () => { cutPart('armL', 0.7, 0); }), folk: () => folk, alive: () => !gone(), calm: () => !!pref.calm, mayUse: () => pref.takeVoice !== false, mayHear: () => !!voice, voiced: () => !!voice && (voice.state === 'on' || folk.some(w => w !== ME && !w.brain)), grab: (w, s, cb) => voice && voice.grab ? voice.grab(w, s, cb) : null, fx: KC, hud: on => { gv.root.style.zIndex = on ? '' : 88; if (!on) { letGo(); if (ui.open) ui.close(); } }, picture: css => { if (pictureCss !== css) { pictureCss = css; for (const e of screenEl.querySelectorAll(':scope > canvas')) if (e.width >= VW) e.style.transform = css; } },
    lamp: (id, o) => { if (!o) { light.remove(id); return 0; } if (!id || !light.lights.has(id)) return light.add(o); light.set(id, o); return id; }, shiver: (r, secs) => KC.shiver(ME.x, ME.y, r, secs), strike: (x, y) => { if (sky.on.length) sky.lightning(1); flashLight(x, y, 260, pref.calm ? 1 : 2.4, [0.85, 0.92, 1], 0.12, 'bolt'); later(0.05, () => flashLight(x, y, 160, 1.6, [1, 0.5, 0.35], 0.2)); fx.emit('bsparks2', x, y, {z: 2, count: [8, 14]}); },
    /** a blow from something that isn't anybody: armour helps a little, being thrown about doesn't */
    hurtMe: (n, dx, dy, kn, kind, sure) => { if (gone() || ME.vit.hp <= 0 || (ME.safeT > 0 || ME.hid) && !sure) return; as(ME, () => { const part = LIMBS && Math.random() < 0.55 ? LIMBS[(Math.random() * LIMBS.length) | 0] : Math.random() < 0.3 ? 'head' : 'torso', dmg = n * (1 - 0.4 * Math.min(1, soakOn(part))); woundPlayer(part, Math.max(0.35, Math.min(1.6, dmg / 32)), dmg); pl.cause = kind === 'dark' ? 'dark' : 'shot'; if (kn >= 2 && !pl.down && pl.vit.hp > 0 && ragdollPlayer(pl.x - dx * 12, pl.y - dy * 12, 0.9 + 0.3 * kn, 70 * kn)) { pl.down.quick = false; pl.down.stay = 0.7; } else if (kn) { pl.vx += dx * 190 * kn; pl.vy += dy * 150 * kn; pl.stagger = 0.45; } }); shake(0.3 + n / 130); pokeHud(); }, icon: (...q) => ui.icon(...q), name: it => window.Inv.def(it).name + (it.n > 1 ? ' x' + it.n : ''), mine: () => [...ME.inv.all()].filter(it => !Object.values(ME.inv.wear).includes(it) && !(it.slots && it.slots.some(Boolean))), worth: it => Math.max(1, Math.round(window.StdWorld.worth(window.Inv, it, GN.DEFS))), DEFS: window.Inv.DEFS, gun: gunOf,
    /** endless: two more of whatever the gun in your hand is fed with, always */
    zedAt: uid => { const i = hb._index(uid); return i >= 0 && horde.alive[i] ? [horde.x[i], horde.y[i]] : null; }, sawBy: (x, y, r) => { const n = horde.count ? horde.query(x - r, y - r, x + r, y + r, zbuf) : 0; for (let k = 0; k < n; k++) { const i = zbuf[k]; if (horde.alive[i] && horde.team[i] === 1 && Math.hypot(horde.x[i] - x, horde.y[i] - y) < r && open2(horde.x[i], horde.y[i], x, y)) return true; } return false; }, world: () => [WW, WH, WALL_H],
    weak: () => { for (let i = 0; i < horde.count; i++) if (horde.alive[i] && !horde.kind[i] && horde.own[i] && horde.team[i] === 1 && horde.hp[i] > 1) { horde.hp[i] = 1; horde.arm[i] = 0; } },
    feed: () => { const h = ME.inv.hand, G = h && GN.DEFS[h.key]; if (!G) return; const m = h.big || G.mag || G.speedloader, L = [...ME.inv.all()]; if (m) { const full = L.filter(i => i.key === m && i !== h.mag); let n = 0; for (const i of full) if (i.rounds !== undefined) { const f = window.Inv.make(m); if (i.rounds < f.rounds) { i.rounds = f.rounds; n++; } } if (full.length < 2) ME.inv.add(window.Inv.make(m)); if (n) ME.inv.ver++; } else if (G.ammo) { const d = window.Inv.DEFS[G.ammo], have = L.filter(i => i.key === G.ammo).reduce((a, i) => a + (i.n || 1), 0); if (have < 12) ME.inv.add(window.Inv.make(G.ammo, Math.min(d.stack || 1, 40))); } },
    dropGuns: () => { for (const it of [...ME.inv.all()]) if (GN.DEFS[it.key]) { ME.inv.lose(it); as(ME, () => dropItem(it)); } }, get std() { return stdV; }, full: () => atlas.full(), covered: () => !!(mm && mm.on || ends && ends.on || lobbyOn()), letGo: () => letGo(), focus: () => screenEl.focus(), music: window.Music || null, pic: (g, k, x, y, s) => { const r = ITEM_ROW[k]; if (r === undefined || !ICONG || !ICONG.complete) { if (!ICONG) ICONG = img(S.items.icons); return; } const n = S.items.icon, c = S.items.cols; g.drawImage(ICONG, (r % c) * n, Math.floor(r / c) * n, n, n, Math.round(x), Math.round(y), s, s); },
    zombie: (g, k, x, y, t, dir) => { const im = k === 'kan' || k === 1 || k === 'scraptiki' ? ZOMB[2] : k === 'half' ? ZOMB[1] : ZOMB[typeof k === 'number' ? k % 3 : ({zombie: 0, armoured: 1, rusher: 2, fungal: 0, mimic: 1, cursed: 2, ghost: 1, shaman: 0}[k] || 0)]; if (!im.complete || !im.naturalWidth) return; const q = S.zseq.walk, tint = {rusher: '#ff6a3a', fungal: '#b46ae0', mimic: '#c0a070', cursed: '#ff4a6a', ghost: '#cfe8ff', shaman: '#6ae0a0', armoured: '#8a909a', kan: '#e8b040', scraptiki: '#7f8a94'}[k]; let src = im; if (tint) { const key = k + im.src.length; src = KINDART[key]; if (!src) { src = KINDART[key] = document.createElement('canvas'); src.width = im.naturalWidth; src.height = S.h * 4; const e = src.getContext('2d'); e.drawImage(im, 0, 0); e.globalCompositeOperation = 'source-atop'; e.globalAlpha = 0.38; e.fillStyle = tint; e.fillRect(0, 0, src.width, src.height); } } g.imageSmoothingEnabled = false; const big = k === 'kan' || k === 'scraptiki' || k === 1 ? 1.35 : 1; g.drawImage(src, (q[0] + Math.floor(t * 6) % q[1]) * S.w, 0, S.w, S.h, Math.round(x - S.w * big / 2), Math.round(y - 37 * big), S.w * big, S.h * big); }});
  const pick1 = L => L[(Math.random() * L.length) | 0], gameAct = (...q) => { if (NET.role === 'client') NET.toServer(['ga', ...q]); else if (GM && GM.on) GM.act(ME, ...q); };
  const strange = w => { const L = stdV && stdV.q && stdV.q.calm; if (!L || !L.length || !w.brain && w.nid === undefined) return null; const id = w.nid === undefined ? w.id : w.nid; return L.find(q => q[0] === id) || null; };
  // ---- trading with one of them: worked out by whoever runs the world
  let trade = null, tradeWith = null; const tradeSays = (who, w) => { const c = STD && STD.on ? STD.calm().find(q => q[0] === w) : null; return c && Math.hypot(who.x - w.x, who.y - w.y) < 90 ? {id: w.nid === undefined ? w.id : w.nid, name: w.name, price: c[1], goods: STD.goods(w).map(it => [it, Math.max(1, Math.round(STD.worth(it) * MOD.v.price * cv(who).price))])} : null; };
  const tradeDeal = (who, w, want, give, hire) => { const mine = give.map(id => [...who.inv.all()].find(it => it.id === id)); if (mine.some(it => !it)) return null; return STD.deal(who, w, want, JSON.parse(JSON.stringify(mine)), hire); };
  const tradeOpen = w => { tradeWith = w; if (NET.role === 'client') NET.toServer(['tr', w.nid]); else { const q = tradeSays(ME, w); if (q) trade.open(q); } };
  /** what you gave goes, what you got comes: into your bags, or at your feet */
  const tradeDone = (got, give) => { if (got) { for (const id of give) { const it = [...ME.inv.all()].find(q => q.id === id); if (it) ME.inv.lose(it); } as(ME, () => { for (const it of got) if (ME.inv.add(it)) dropItem(it); }); ME.inv.ver++; pokeHud(); } trade.said(!!got); };
  const tradeStart = () => { if (!window.TradeUI || !ui) return; trade = window.TradeUI.create(screenEl, {icon: ui.icon, name: it => window.Inv.def(it).name + (it.n > 1 ? ' x' + it.n : ''), mine: () => [...ME.inv.all()].filter(it => !Object.values(ME.inv.wear).includes(it) && !(it.slots && it.slots.some(Boolean))), worth: it => Math.max(1, Math.round(window.StdWorld.worth(window.Inv, it, GN.DEFS))), far: () => !tradeWith || !folk.includes(tradeWith) || gone() || !strange(tradeWith) || Math.hypot(tradeWith.x - ME.x, tradeWith.y - ME.y) > 80, snd: k => Snd.play(k, {vol: 0.7}), closed: () => screenEl.focus(),
    deal: (want, give, hire) => { if (NET.role === 'client') { tradeGive = give; NET.toServer(['tg', tradeWith.nid, want, give, hire ? 1 : 0]); } else { const got = tradeDeal(ME, tradeWith, want, give, hire); tradeDone(got, give); const q = tradeSays(ME, tradeWith); if (q) trade.news(q); } }}); }; let tradeGive = [];
  // ------------------------------------------------------------ the modifiers (mods.js): what needs this file's hands
  const twice = new Set(); let greenFor = null, greens = [], boomN = 0;
  const modIn = q => {
    if (!q || !q.on) { if (!(STD && STD.want && STD.want.mod)) { if (MOD.key) modCosts(1); MOD.set(''); } return; } const was = MOD.key; MOD.set(q.mod || ''); MOD.flags(q.fl || 0); if (was !== MOD.key || MOD.v.cost !== modCosts.now) modCosts(MOD.v.cost); if (!!modPower.out !== !!MOD.out || MOD.out && modPower.map !== MAP) modPower(); if (MOD.key === 'flood') flood(); if (MOD.key === 'over') grow();
  };
  function modCosts(k0) { modCosts.now = k0; const mine = k0 * cv(ME).cost, cheap = cf(ME, 'medcheap') ? 0.5 : 1; for (const r of CF.LIST) { if (!r.cost0) r.cost0 = r.cost; const k = mine * (cheap < 1 && /Medical/.test(window.Inv.DEFS[r.k].cat) ? cheap : 1); r.cost = k === 1 ? r.cost0 : Object.fromEntries(Object.entries(r.cost0).map(([q, n]) => [q, Math.max(1, Math.ceil(n * k))])); } }
  /** the lamps of the whole town, and what you hear of it */
  function modPower() { const out = MOD.out; modPower.out = out; modPower.map = MAP; for (const L of light.lights.values()) if (L.static && !L.dead && (L.room || L.night)) L.on = out ? false : L.night ? lightMode !== 'day' : true; Snd.play('lampclick', {vol: 1, rate: out ? 0.5 : 0.8}); Snd.play('boomsub', {vol: 0.5, rate: out ? 0.6 : 1.1}); }
  /** the streets under water: everybody works it out alike */
  function flood() {
    if (MAP.flooded || MAP.kind !== 'city' || !MAP.floor || !window.Cities || !window.Cities.field) return; MAP.flooded = true; const N = MW * MH, wet = new Uint8Array(N), old = MAP.field ? MAP.field.A : null, R0 = CT.ROAD; let n = 0; for (let c = 0; c < N; c++) { if (MAP.floor[c] === R0 && !(MAP.inner && MAP.inner[c])) { MAP.floor[c] = CT.WATER; n++; } if (MAP.floor[c] === CT.WATER) wet[c] = 1; }
    if (!n) return; const A = window.Cities.field(wet, MW, MH); for (let c = 0; c < N; c++) if (!old || old[c] < 0.3) A[c] = Math.min(A[c], 1.7); else A[c] = Math.max(A[c], old[c]); if (MAP.field) MAP.field.A = A; else MAP.field = {R: new Float32Array(N).fill(-9), A, walk: 0, pier: -1}; newGround();
  }
  /** plants wherever there's room for one, the same for everybody: none of them is in anybody's way, all of them hide you */
  function grow() {
    if (MAP.grown || MAP.kind !== 'city' || !MAP.decor) return; MAP.grown = true; let a = (MAP.seed * 2654435761) >>> 0; const r = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, K = ['tall-grass', 'tall-grass', 'bush', 'tall-grass', 'berry-bush', 'bush', 'banana-plant'].filter(k => window.PROPS && PROPK()[k]); if (!K.length) return;
    for (let y = 2; y < MH - 2; y++) for (let x = 2; x < MW - 2; x++) { const c = y * MW + x, v = r(); if (MAP.solid[c] || MAP.inner && MAP.inner[c] || MAP.floor && MAP.floor[c] === CT.WATER) continue; const soft = !MAP.floor || MAP.floor[c] === 0, road = MAP.floor && MAP.floor[c] === CT.ROAD; if (v > (soft ? 0.2 : road ? 0.06 : 0.11)) continue; MAP.decor.push({k: K[(r() * K.length) | 0], x: x * TILE + 3 + Math.round(r() * 10), y: y * TILE + 8 + Math.round(r() * 7), up: 0, grown: 1}); } indexDecor(); greenFor = null;
  }
  const greenList = () => { if (greenFor !== MAP) { greenFor = MAP; greens = new Map(); for (const e of MAP.decor || []) if (!e.gone && /grass|bush|fern|monstera|hedge|banana|plant$/.test(e.k) && e.up !== undefined && !(MAP.inner && MAP.inner[Math.floor(e.y / TILE) * MW + Math.floor(e.x / TILE)])) { const k = Math.floor(e.x / 32) + ',' + Math.floor(e.y / 32); if (!greens.has(k)) greens.set(k, []); greens.get(k).push(e); } } return greens; };
  /** right in among the leaves, and not running */
  const inGreen = w => { if (Math.hypot(w.vx || 0, w.vy || 0) > 60) return false; const G0 = greenList(), i = Math.floor(w.x / 32), j = Math.floor(w.y / 32); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) for (const e of G0.get((i + a) + ',' + (j + b)) || []) if (Math.abs(e.x - w.x) < 13 && Math.abs(e.y - w.y) < 12) return true; return false; };
  const modPlants = (x, y, a, b) => { const L = []; for (const Q of greenList().values()) { const e = Q[0], d = Math.hypot(e.x - x, e.y - y); if (d > a && d < b) L.push(e); } const e = L[(Math.random() * L.length) | 0]; return e ? [e.x, e.y] : null; };
  /** things left at a place: what a giant had, what fell from the sky, what a cloud hides */
  const modCrate = (x, y, k) => { if (NET.role === 'client') return; const I = window.Inv, R0 = MOD.RARE, one = L => L[(Math.random() * L.length) | 0], guns = ['ak47', 'm4', 'mp5', 'mossberg', 'fal', 'remington', 'p90', 'aug'].filter(q => I.DEFS[q]), L = k === 'cloud' ? [[one(R0), 1], [one(R0), 1], ['gasmask', 1], ['ammo556', 24]] : [['medkit', 1], ['bandage', 4], ['ammo556', 60], ['ammo9', 50], ['shells12', 20], ['beans', 2], ['bottle', 2], ['grenade', 2], [one(R0), 1], [one(R0), 1], ...(guns.length && !MOD.on('home') ? [[one(guns), 1]] : [])]; NET.world(() => { for (const [q, n] of L) if (I.DEFS[q]) { const a = Math.random() * 6.283; spawnItem(I.make(q, Math.min(n, I.DEFS[q].stack || 1)), x, y, {z: 12, vx: Math.cos(a) * 50, vy: Math.sin(a) * 36, vz: 100, va: 8}); } }); kans.fx(k === 'cloud' ? 'rustle' : 'crate', x, y); };
  const modQuake = (x, y, r) => { const L = wallsNear(x, y, r); if (L.length) { kans.C.wallsDown(L, 0, 0); kans.C.tell([0, 'walls', L, 0, 0]); } return L.length; };
  /** the people lying dead get up again as the other kind, and leave what they had */
  const modFallen = D => { for (const w of folk.slice()) { if (w === ME || !(w.brain || w.left) || w.undead || !(w.down && w.down.dead) || w.turned || w.lugged) continue; if ((w.fallT = (w.fallT || 0) + 1) < 5) continue; w.turned = true; const x = w.x, y = w.y; NET.world(() => { for (const it of [...w.inv.all()]) if (!Object.values(w.inv.wear).includes(it) || !(it.slots && it.slots.some(Boolean))) { const q = JSON.parse(JSON.stringify(it)); q.id = window.Inv.make(it.key).id; if (!q.slots) spawnItem(q, x + (Math.random() - 0.5) * 20, y + (Math.random() - 0.5) * 12); } }); removePerson(w); bringZombies(1, 1, [x, y], false); } void D; };
  /** Undying: once more, unless it was its head, or fire */
  horde.again = i => { if (!MOD.on('undying') || !horde.own[i]) return false; const u = horde.uid[i], sure = horde.sure || (horde.lastD || 0) < 4; horde.sure = false; if (sure || twice.has(u)) return false; if (twice.size > 4000) twice.clear(); twice.add(u); horde.hp[i] = 55; horde.stunT[i] = 1.5; fx.emit('spores', horde.x[i], horde.y[i], {z: 10, count: [5, 9]}); slashes.push({kind: 'ring', x: horde.x[i], y: horde.y[i], t: 0, life: 0.3, r: 18, flat: true, col: '#7adc9a'}); return true; };
  /** one of the dead is done for: what that does */
  function modDeath(x, y, i) {
    const k = MOD.key, kind = i >= 0 ? horde.kind[i] : 0; if (k === 'volatile') { if (boomN < 14) { boomN++; later(0.1 + Math.random() * 0.14, () => { boomN--; modFx('boom', x, y); }); } return; } if (NET.role === 'client') return; const drop = (L, n) => NET.world(() => { const q = L[(Math.random() * L.length) | 0]; if (window.Inv.DEFS[q]) spawnItem(window.Inv.make(q, Math.min(n, window.Inv.DEFS[q].stack || 1)), x, y, {z: 12, vx: (Math.random() - 0.5) * 50, vy: (Math.random() - 0.5) * 36, vz: 80, va: 8}); });
    if (k === 'radio' && kind > 1) drop(MOD.RARE, 1); if ((k === 'jugger' || k === 'chaos') && Math.random() < 0.14) drop(['ammo9', 'ammo556', 'shells12', 'bandage', 'beans', 'bottle', 'scrap', 'battery', 'medkit'], 10); if (k === 'ghost' && kind > 1 && Math.random() < 0.3) drop(MOD.RARE, 1);
  }
  const mineHere = (x, y, r, f) => { for (const w of folk.slice()) if (w.vit.hp > 0 && !w.hid && !(w.safeT > 0) && (!NET.role || NET.owned(w)) && !(w.down && w.down.dead)) { const d = Math.hypot(w.x - x, (w.y - y) / 0.8); if (d < r) as(w, () => f(w, d)); } }, deadHere = (x, y, r, dmg) => { for (let i = horde.count - 1; i >= 0; i--) if (horde.alive[i] && horde.own[i] !== 0 && !horde.kind[i]) { const dx = horde.x[i] - x, dy = (horde.y[i] - y) / 0.8, d = Math.hypot(dx, dy); if (d < r) hurtZombie(i, dmg * (1 - 0.5 * d / r), dx / (d || 1), dy / (d || 1), 120); } };
  function modFx(k, x, y) {
    if (k === 'quake') { kans.C.quake(x, y, 1, 1100); kans.C.hop(x, y, 340, 9); for (const [r, v, t] of [[0.3, 1.5, 0], [0.42, 1.2, 0.5], [0.34, 1, 1.1]]) Snd.play('explosionretro', {x, y, vol: v, rate: r, delay: t}); for (let n = 0; n < 4; n++) later(0.3 * n, () => kans.C.quake(x, y, 0.8 - 0.15 * n, 1100)); return; }
    if (k === 'strike') {          // (it crackles first: a moment to get away from there)
      for (let n = 0; n < 9; n++) later(n * 0.1, () => { const a = Math.random() * 6.283; fx.emit('mzsparks', x + Math.cos(a) * 26, y + Math.sin(a) * 20, {z: 3}); flashLight(x, y, 50 + n * 8, 0.5 + n * 0.08, [0.6, 0.8, 1], 0.1); }); Snd.play('ignite', {x, y, vol: 1.2, rate: 2}); later(0.95, () => { flashLight(x, y, 420, 3.4, [0.75, 0.88, 1], 0.3); bolts.push({x, y, t: 0, s: Math.random() * 1e6 | 0}); Snd.play('boomcrack', {x, y, vol: 1.8, rate: 1.1}); Snd.play('explosion', {x, y, vol: 1.2, rate: 0.7}); Snd.play('explosionretro', {x, y, vol: 1.2, rate: 0.5, delay: 0.15}); shake(0.5 * Math.max(0, 1 - Math.hypot(x - ME.x, y - ME.y) / 500)); slashes.push({kind: 'ring', x, y, t: 0, life: 0.3, r: 34, flat: true, col: '#cfe6ff'}); mineHere(x, y, 32, (w, d) => { pl.vit.hp = Math.max(0, pl.vit.hp - 46 * (1 - 0.5 * d / 32)); pl.cause = 'lightning'; pl.fire = Math.max(pl.fire || 0, 0.8); if (pl === ME) senses.hurt(0.7, 0); }); deadHere(x, y, 44, 220); if (NET.role !== 'client') kans.C.fire(x, y, 9, 4); }); return; }
    if (k === 'boom') { Snd.play('explosionsmall', {x, y, vol: 0.9, rate: 0.9 + Math.random() * 0.2, merge: 0.05}); kans.C.blaze(x, y); flashLight(x, y, 110, 1.6, [1, 0.6, 0.25], 0.18); slashes.push({kind: 'ring', x, y, t: 0, life: 0.22, r: 30, flat: true, col: '#ffcf8a'}); gore.spray(x, y, 18, Math.random() * 6.283, 1); shake(0.16 * Math.max(0, 1 - Math.hypot(x - ME.x, y - ME.y) / 260)); mineHere(x, y, 32, (w, d) => { pl.vit.hp = Math.max(0, pl.vit.hp - 17 * (1 - 0.5 * d / 32)); pl.cause = 'blast'; if (pl === ME) senses.hurt(0.35, 0); }); deadHere(x, y, 40, 95); return; }
    if (k === 'mad') { Snd.play('explosion', {x, y, vol: 1.1, rate: 1.1}); kans.C.blaze(x, y); flashLight(x, y, 160, 2, [1, 0.6, 0.25], 0.22); slashes.push({kind: 'ring', x, y, t: 0, life: 0.3, r: 32, flat: true, col: '#ff9ade'}); shake(0.4 * Math.max(0, 1 - Math.hypot(x - ME.x, y - ME.y) / 260)); mineHere(x, y, 26, () => { pl.vit.hp = Math.max(0, pl.vit.hp - 28); pl.cause = 'blast'; pl.body.armL.hp = Math.max(0, pl.body.armL.hp - 25); pl.body.armR.hp = Math.max(0, pl.body.armR.hp - 25); if (pl === ME) senses.hurt(0.6, 0); }); deadHere(x, y, 34, 60); return; }
    if (k === 'crate') { Snd.play('thud', {x, y, vol: 1.6, rate: 0.6}); kans.C.dust(x, y, 20); flashLight(x, y, 150, 1.6, [1, 0.35, 0.25], 1.2); for (let n = 0; n < 24; n++) later(n * 1.4, () => { fx.emit('portsmoke', x, y, {z: 8, colors: ['#e0483a', '#b8302a', '#f07a62']}); flashLight(x, y, 70, 0.8, [1, 0.3, 0.2], 0.9); }); return; }
    if (k === 'rustle') { Snd.play('slip', {x, y, vol: 1.1, rate: 0.7}); for (let n = 0; n < 5; n++) fx.emit('fibres', x + (Math.random() - 0.5) * 18, y, {z: 6 + n * 2, count: [3, 5], colors: ['#4a8a3a', '#6aa04c', '#2f6a2a']}); }
  }
  const bolts = [], madBang = w => kans.fx('mad', w.x, w.y);
  /** lightning, from the top of the picture down */
  function drawBolts(g, dt, L, T0) { for (let n = bolts.length - 1; n >= 0; n--) { const b = bolts[n]; if ((b.t += dt) > 0.34) { bolts.splice(n, 1); continue; } const x0 = b.x - L, y0 = b.y - T0, rnd = q => { const v = Math.sin((q + b.s) * 127.1) * 43758.5453; return v - Math.floor(v); }; if (b.t > 0.07 && b.t < 0.11 || b.t > 0.19 && b.t < 0.22) continue; for (const [w, c] of [[7, 'rgba(120,170,255,.25)'], [3, '#a8d0ff'], [1, '#ffffff']]) { g.fillStyle = c; let x = x0; for (let y = y0, q = 0; y > -20; y -= 7, q++) { const nx = x + (rnd(q) - 0.5) * 13; g.fillRect(Math.round(Math.min(x, nx) - w / 2), Math.round(y - 7), Math.round(Math.abs(nx - x) + w), 8); x = nx; if (rnd(q + 90) < 0.13) { let bx = x; for (let z = 0; z < 5; z++) { const k1 = bx + (rnd(q * 7 + z) - 0.5) * 16; g.fillRect(Math.round(Math.min(bx, k1)), Math.round(y + z * 6), Math.round(Math.abs(k1 - bx) + Math.max(1, w / 2)), 6); bx = k1; } } } } } }
  const stdStart = () => { if (window.StdWorld) STD = window.StdWorld.create(Object.assign(Object.create(WORLD), {works, horn: (...q) => cueAll('horn', ...q), tinker: (...q) => cueAll('tinker', ...q), NET, squads, squadOf, bring: bringZombies, kans, sky: t => con.exec(t), modFx: (k, x, y) => kans.fx(k, x, y), modCrate, modQuake, modPlants, modFallen, won: () => { const S0 = STD && STD.S, m = MOD && MOD.BY[MOD.key], f = S0 ? Math.round(S0.fightT || 0) : 0; gameEnd(() => true, 'BASZÓ TIKI is dead', 'The gas is gone', [['YOU', 2, 0], ['SURVIVED', 2, 1]], {win: 1, extra: 60, facts: [['Difficulty', ['Easy', 'Normal', 'Hard', 'Brutal'][S0 ? S0.hard : 1]], ['Days', String(S0 ? Math.min(S0.day, 6) : 6)], ...(m ? [['Modifier', m.n]] : []), ['The last fight', `${Math.floor(f / 60)}:${String(f % 60).padStart(2, '0')}`]]}); }, rout: () => { const L = []; for (let i = 0; i < horde.count; i++) if (horde.alive[i] && horde.team[i] === 1) L.push(horde.uid[i]); for (const u of L) later(0.3 + Math.random() * 3.2, () => { const i = hb._index(u); if (i >= 0 && horde.alive[i]) { const had = horde.onDeath; horde.onDeath = null; try { horde.killOne(i, [], true); } finally { horde.onDeath = had; } } }); }, giant: (k, x, y) => con.exec(`spawn ${k} 1 at ${Math.floor(x / TILE)} ${Math.floor(y / TILE)}`), light: (k, now) => { if (k !== lightTo) { fadeLight(k, now ? 0 : DAWN); NET.envChanged && NET.envChanged(); } }, map: () => MAP, wet: wetAt, outdoors, roofed, view: VIEW, GN: GN.DEFS, near: (x, y, r) => { const n = horde.count ? horde.query(x - r, y - r, x + r, y + r, zbuf) : 0; let m = 0; for (let k = 0; k < n; k++) if (horde.alive[zbuf[k]] && !horde.nat[zbuf[k]]) m++; return m; }, changed: () => { const q = stdTold(); stdIn(q); if (NET.role === 'server') NET.toAll(['std', q]); }, log: t => { stdLog.push(t); if (stdLog.length > 60) stdLog.shift(); if (WORLD.stdNote) WORLD.stdNote(t); }})); }; const stdLog = [];
  climate = window.Climate ? new window.Climate.Maker(sky, () => MAP, () => lightMode === 'day' ? 0 : lightMode === 'dusk' ? 0.4 : 1) : null;
  const skyState = () => sky.on.filter(w => !w.ending).map(w => [w.k, Math.round(w.want * 100) / 100, w.over && w.over.area ? w.over.area : 0]);
  function setEnv(q) { const going = !!(q.lf && stdV && stdV.q); if (q.std !== undefined) stdIn(q.std); if (q.z) [horde.active, horde.attacks, horde.behaviours, horde.avoidance, horde.sprinters, horde.lively, horde.separation, opts.ragdolls, horde.unwise] = [...q.z, ...(q.z.length < 9 ? [1] : [])].map(Boolean); if (q.light !== lightTo) fadeLight(q.light, going ? DAWN : 0); else if (fadeA && !q.lf) setLightMode(q.light); if (q.see !== undefined) sightOn = !!q.see; if (q.ff !== undefined) { pvpOn = !(q.ff > 0 && q.ff < 1e-5); friendK = pvpOn ? q.ff : q.ff * 1e7 - 1; }          /* (pvp off travels as next to nothing: also for a version that doesn't know it) */ const keep = new Set(q.sky.map(w => w[0])); for (const w of sky.on) if (!keep.has(w.k)) { w.want = 0; w.ending = true; } for (const [k, v, area] of q.sky) if (sky.kinds[k]) sky.add(k, v, area ? {area} : {}); syncToggles(); }
  const spawnSpot = () => { if (MAP.starts) return farStart(); const e = STD && (STD.on || MAP.homeAt) && STD.entry(); if (e) return e; const L = placesAt(MAP.spawn[0] * TILE + 8, MAP.spawn[1] * TILE + 8, 24).slice(0, 14); return L.length ? L[(Math.random() * L.length) | 0] : [MAP.spawn[0] * TILE + 8, MAP.spawn[1] * TILE + 8]; };
  /** a shot, a blow somebody else gave whoever this is (pl): the ordinary code, with a bullet made up for it */
  function shotBy(q) { const b = bullets.max - 1, G = GN.DEFS[q[0]] || SPLINTER; bullets.gun[b] = G; bullets.by[b] = folk.find(w => w.nid === q[1]) || null; bullets.owner[b] = 1; bullets.dmg[b] = q[6]; bullets.z[b] = GUN_Z; bullets.dx[b] = q[4] / 1000; bullets.dy[b] = q[5] / 1000; bullets.knock[b] = G.knock || 60; bullets.low[b] = null; bulletHitsPlayer(b, q[2], q[3], q[4] / 1000, q[5] / 1000, q[6]); }
  function struckBy(q, by) { const v = pl, h = {kind: 'ent', ent: v, dx: q[1], dy: q[2], x: q[3], y: q[4], i: -1, box: {owner: {char: by || null}}}; as(by && by._ ? by : ME, () => personHit(v, h, q[5], true)); }
  let WORLD = null; const syncAll = () => NET.bind(WORLD = {orders: (k, a, b) => { if (k === 'od') CH.heard(a); else CH.waysFrom(a, b); }, ME, folk, horde, rag, items, get pl() { return pl; }, get gun() { return gun; }, get melee() { return melee; }, get prag() { return prag; }, M, Inv: window.Inv, seq: S.seq, as, addPerson, removePerson, gunOf, dress, mySteps, updateGun, aimRay, fireGun, roundReady, startReload, startShove, stepShove, startKick, startUse, findPlace, cancelUse, cancelGunAct, armNade, putBack, tossNade, doorById, doorAct, breakGlass, lampOn, removeItem: e => removeItem(e, true), updateRag: updatePlayerRagdoll,
    ragdoll: ragdollPlayer, indexOf: uid => hb._index(uid), pane: (x, y) => doors.paneAt(x, y), strikeDoor(d, o) { if (o.by === 'zombie' && o.kind === 1) { const l = Math.hypot(o.dx, o.dy) || 1; slashes.push({kind: 'claw', x: o.x - o.dx / l * 13, y: o.y - o.dy / l * 11, a: Math.atan2(o.dy, o.dx), t: 0, life: 0.2, flip: o.dx < 0 ? -1 : 1}); } if (o.by === 'zombie' || o.by === 'kick') o.brace = bracing(d, Math.sign(o.dx * d.px + o.dy * d.py) || 1); return doors.strike(d, o); }, doorState: doorIn, useLooks: dt => { if (pl.use) useSounds(pl.use, dt); },
    /** dust, skids and bloody footprints of somebody run elsewhere */
    moveLooks(dt, player) {
      const sp = Math.hypot(pl.vx, pl.vy), ux = sp ? pl.vx / sp : 0, uy = sp ? pl.vy / sp : 0, dust = (x, y) => groundDust(x, y) || undefined; if (pl.state === 'skid') {
        if (!pl.skids) { pl.skids = true; pl.emitT = pl.markT = 0; Snd.play('scuff', {vol: 0.8}); } if ((pl.emitT -= dt) <= 0) { pl.emitT = 0.028; const [x, y] = feet(pl.x, pl.y, pl.face, Math.random() < .5 ? 0 : 1); fx.emit('skid', x + ux * 5, y, {dir: Math.atan2(uy, ux), colors: dust(x, y)}); }
        if ((pl.markT -= dt) <= 0) { pl.markT = 0.022; for (const w of [0, 1]) { const [x, y] = feet(pl.x, pl.y, pl.face, w); fx.emit('skidmark', x, y); } }
      } else {
        if (pl.skids) { pl.skids = false; if (sp < 12) fx.emit('stop', pl.x, pl.y, {count: [4, 6], colors: dust(pl.x, pl.y)}); } const run = pl.anim === 'run';
        if (sp > 3 && (run || pl.anim.startsWith('walk') || pl.anim === 'back')) { const col = pl.anim + pl.frame; if (col !== pl.lastCol && (pl.frame === 0 || pl.frame === (run ? 3 : 4))) { const [x, y] = feet(pl.x, pl.y, pl.face, pl.frame ? 1 : 0); fx.emit(run ? 'rundust' : 'dust', x, y, run ? {dir: Math.atan2(-pl.vy, -pl.vx), colors: dust(x, y)} : {colors: dust(x, y)}); if (run && Math.random() < .5) fx.emit('debris', x, y, {dir: Math.atan2(-pl.vy, -pl.vx)}); } pl.lastCol = col; }
      }
      if (player) updateFootprints(dt);
    },
    pump() { const it = pl.inv.hand, G = gunOf(it); if (!it || !G || G.feed !== 'tube') return; gun.raise = 1; gun.cycleT = 0; if (gun.act) cancelGunAct(); it.needPump = true; pumpAction(it, G); },
    goOff(k, x, y) { const n = lives.findIndex(e => e.live.by === pl && e.live.kind === k); if (n >= 0) { const e = lives[n]; lives.splice(n, 1); removeItem(e, true); } const who = pl; later(0, () => NET.world(() => blast(x, y, BM.K[k], k, who))); },
    lob(q) { const K = BM.K[q[1]], e = spawnItem(window.Inv.make(q[0]), q[2], q[3], {z: 14, vx: q[4], vy: q[5], vz: q[6]}); e.live = {kind: q[1], K, t: 0, fuse: 0, by: pl, pvx: e.vx, pvy: e.vy, snd: 0, trail: true}; lives.push(e); const G = gunOf(pl.inv.hand); gun.flashSeed = (Math.random() * 1e9) | 0; gun.flashA = q[7] / 1000; gun.flashT = FLASH_T; gun.kick = 3; if (G) gunSnd(G.snd.fire); },
    said: (w, b, s, l) => { if (voice) voice.said(w, b, s, l); }, noise(w, loud) { const r = 70 + 620 * loud * loud; if (w.hid || w.lugged) return; const call = (x, y, k) => { if (horde.count) horde.call(w, x, y, k); for (const q of squads.values()) if (q.men.length) q.voice(w, x, y, k); }; call(w.x, w.y, roofIn && roofIn[Math.floor(w.y / TILE) * MW + Math.floor(w.x / TILE)] ? r * 0.65 : r); w.noiseT = performance.now() + 2500; if (w.inv.hand && w.inv.hand.key === 'walkie') airNoise(w); }, airNoise: w => airNoise(w), air: (w, b) => voice ? voice.air(w, b) : 0, workIds: n => { works.seq = n; }, worksOut: WK.out, worksIn: q => WK.into(q), work: (k, a) => { if (WK[k]) WK[k](...a); }, boxFind, boxesOut, boxesIn: L => { for (const [k, S] of L) { const p = boxFind(k); if (!p || !p.slots) continue; for (let i = 0; i < p.slots.length; i++) p.slots[i] = S[i] || null; } }, treated: (d, part) => treated(d, part), lug: w => pickUpBody(w, true), putDown: g => putDownBody(g), throwOff: (v, c) => { if (pl.lug) throwBody(pl.lug, c, v); }, viewAt: () => [cam.x, cam.y, VW / 2, VH / 2], eyeAt: () => fly || bossOn() || watching() ? [cam.x, cam.y] : null, jolt: id => { const w = folk.find(q => q.nid === id); if (w) joltOf(w, true); }, blastSoon: (k, x, y) => later(0, () => NET.world(() => blast(x, y, BM.K[k], k))),
    kans, tikis, kindIn, quiet() { SND.muted = true; fx.emit = () => {}; for (const k of ['spray', 'mist', 'chunks', 'drip', 'pool', 'gib', 'drop']) gore[k] = () => {}; casings.spawn = () => {}; }, sporeIn: () => sporeIn(LIMBS[(Math.random() * 4) | 0], 0.05), shotBy, struckBy, bounce: q => bounceOff(pl, q[0], q[1], q[2]), fell: (i, dx, dy, p, b) => fellZombie(i, dx, dy, p, b),
    woundLooks(i, hx, hy, p, part) { NET.replay = true; try { woundZombie(i, hx, hy, p, part || null); } finally { NET.replay = false; } }, severLooks(i, k) { const p = Object.keys(PBIT).find(q => PBIT[q] === k); if (p) { NET.replay = true; try { severZombie(i, p, horde.x[i], horde.y[i] - 4); } finally { NET.replay = false; } } }, deathLooks(a) { gore.pool(a[0], a[1], 0.8, 0.35); Snd.play('gore', {x: a[0], y: a[1], vol: 0.7, merge: 0.1}); },
    fellLooks: (i, dx, dy, p, b) => fellZombie(i, dx, dy, p, b || 0), lieAt(uid, x, y, dt) { for (let r = 0; r < rag.count; r++) if (rag.tag[r] === uid) { const p = r * 8, dx = x - rag.x[p + 3], dy = y - rag.y[p + 3], d = Math.hypot(dx, dy); if (d < 1.5) return; const k = d > 160 ? 1 : 1 - Math.exp(-dt * 7); for (let q = p; q < p + 8; q++) { rag.x[q] += dx * k; rag.px[q] += dx * k; rag.y[q] += dy * k; rag.py[q] += dy * k; } return; } }, riseLooks(i) { const uid = horde.uid[i]; for (let r = rag.count - 1; r >= 0; r--) if (rag.tag[r] === uid) rag.remove(r); downed.delete(uid); horde.down[i] = 0; const x = horde.x[i], y = horde.y[i]; fx.emit('stop', x, y, {count: [3, 5], colors: groundDust(x, y) || undefined}); Snd.play('scuff', {x, y, vol: 0.6}); }, lie(uid) { for (let r = rag.count - 1; r >= 0; r--) if (rag.tag[r] === uid) rag.remove(r); downed.delete(uid); }, apart: (d, x, y, P) => inPieces([d], x, y, P),
    attackLooks(i, k, ang) { horde.atkX[i] = Math.cos(ang); horde.atkY[i] = Math.sin(ang); horde.onAttack(i, k, 'live', ang); }, bite: (uid, w, seed) => { const i = hb._index(uid); if (i >= 0 && w.down) as(w, () => eatPlayer(i, seed)); },
    /** the wounds one already had when it came into view */
    scarred(i, L) { const slot = zombieStain(i); if (slot < 0) return; for (const [dx, dy, p, part] of L) { const v = M.dirOf(dx, dy), [px, py] = partPixel(REF.zomb, part || 'torso', v); stains.woundEntity(slot, v, px, py, p, SIL.zomb && SIL.zomb[v]); } },
    viewW: () => VW, solidAt: (tx, ty) => !!at(tx, ty), openTo: (a, b, c, d) => open2(a, b, c, d), litAt: (x, y) => litAt(x, y, true), lampPos: k => { const e = MAP.decor && MAP.decor[k]; return e ? [e.x, e.y] : null; }, byWork: id => works.byId(id), sheetOf, tableSays, mapsOut, mapsIn, decorDown: (k, how) => decorDown(k, how), decorHurt: (k, d) => { const e = MAP.decor && MAP.decor[k]; if (e) hurtDecor(e, d); }, lampDown: (k, quiet) => lampDown(k, quiet), lampAimed: (x, y) => as(ME, () => lampAimed(x, y)), lampAtOf, lampLit, get lampOut() { return lampOut; }, get ambient() { return ambient; }, decorNear, lookOf: (inv, look) => composeLook(inv, look), seeing: () => sightOn ? 1 : 0, friendly: () => pvpOn ? friendK : 1e-7 * (1 + friendK), radioHeld: inv => radioHeld(inv), radioIn: inv => radioIn(inv), tidy: s => window.Chat.tidy(s), moodOf: s => window.Speech.moodOf(s), reachOf: m => farOf(m), styled: s => window.Speech.pack(window.Speech.style(s)), spoken: (w, t, m) => spoken(w, t, m), chatIn: (w, t, k, s) => chatIn(w, t, k, s), talked: (w, q) => { if (talk) talk.got(w, q); }, seenAt: (x, y) => seeK(x, y), zedRules: () => [horde.active, horde.attacks, horde.behaviours, horde.avoidance, horde.sprinters, horde.lively, horde.separation, opts.ragdolls, horde.unwise].map(v => v ? 1 : 0), slamLooks(i, nx, ny, into) { horde.slams.push([horde.uid[i], into, nx, ny, 'shove']); settleSlams(true); },
    paint: paintOn, cleanSkin, leaveBody, dice: rolled, diceOf,
    /** how somebody is, all of it, and back to that: what a hit shown before it was certain did to the numbers is forgotten, only what it looks like stays (sync.js) */
    bodyKeep(w) { const q = {vit: {...w.vit}, body: {}, at: {}}; for (const p in w.body) q.body[p] = {...w.body[p]}; for (const k of ['conc', 'bleeding', 'koCd', 'ko', 'spared', 'cause', 'spored', 'downCd', 'dazed', 'foe']) q.at[k] = w[k]; return q; },
    bodyBack(w, q) { Object.assign(w.vit, q.vit); for (const p in q.body) Object.assign(w.body[p], q.body[p]); Object.assign(w, q.at); },
    stainKeep: w => { const s = stainOf(w); return s >= 0 ? stains.keepEntity(s) : null; }, stainBack: q => { stains.bringBack(q); },
    near: w => Math.abs(w.x - cam.x) < VW / 2 + 240 && Math.abs(w.y - cam.y) < VH / 2 + 200, bleedPuff: w => { gore.spray(w.x, w.y, 14, Math.random() * 6.283, 0.6, 0.8); gore.mist(w.x, w.y, 15, 0.5); }, getUp() { fx.emit('stop', pl.x, pl.y, {count: [5, 8], colors: groundDust(pl.x, pl.y) || undefined}); Snd.play('scuff', {vol: 0.8}); }, bodySnd: ([k, vol, rate]) => Snd.play(k, {vol, rate}),
    /** how somebody else bleeds and limps */
    bodyLooks(dt, bl, art, limp) { pl.limpY = limp ? 1 : 0; const dead = pl.down && pl.down.dead; if (bl > 0 && !dead && Math.random() < dt * bl * 4) gore.drip(pl.x, pl.y, 6 + Math.random() * 14); if (art > 0 && (pl.artT = (pl.artT || 0) - dt) <= 0) { pl.artT = 60 / heartRate(pl) * 2; gore.spray(pl.x, pl.y, 6 + Math.random() * 8, Math.random() * 6.283, 0.55 + 0.4 * art, 0.7); } }, artOf: w => Math.max(...LIMBS.map(p => w.body[p].art || 0)), missOf: w => as(w, () => prag.count ? prag.miss[0] : 0), missIn(w, m) { as(w, () => { if (prag.count) prag.miss[0] |= m; }); },
    /** somebody else is hit by a zombie: what you see and hear of it */
    owLooks([ram, dir, z, how]) { dir /= 100; const x = pl.x, y = pl.y; if (how === 1) return; if (how === 2) { Snd.play('dropsoft', {vol: 1}); fx.emit('fibres', x - Math.cos(dir) * 4, y, {z, count: [3, 5]}); return; } Snd.play('bullethitbody', {vol: 1}); Snd.play('gore', {vol: ram ? 0.8 : 0.55, dur: 0.9}); if (ram) { Snd.play('maskbonk', {vol: 1}); fx.emit('splinter', x, y - 18); fx.emit('bump', x - Math.cos(dir) * 5, y - 16, {count: [5, 8]}); } gore.spray(x, y, z, dir, 0.5, 0.7); },
    kitOf: i => { const K = tikiArmour(i); return K && [K.set, K.hp]; }, kitIn(uid, q) { const was = tikiKit.get(uid), i = hb._index(uid), K = {set: q[0], hp: q[1], key: ''}; if (was && i >= 0) for (const p of WORN) if (was.hp[p] && !K.hp[p]) tikiDrop(i, was, p); if (WORN.some(p => K.hp[p])) tikiKit.set(uid, K); else { tikiKit.delete(uid); if (i >= 0) horde.arm[i] = 0; } }, itemOut, itemIn, itemsOut: () => items.filter(e => !e.live).map(e => { if (e.nid === undefined) { e.nid = NET.itemId(); e.told = true; } return itemOut(e); }), itemsIn: L => { items.length = 0; for (const q of L) itemIn(q); }, doorOut, doorsOut, doorsIn, stdTold: () => stdTold(), stdIn: q => stdIn(q), get std() { return STD; }, get stdV() { return stdV; }, stdLog, get games() { return GM; }, get gv() { return gv; }, putIn, gameIn, gameCue, gameAct, get fx() { return fx; }, standardWorld, lobbyIn: q => { if (lobby) lobby.state(q); }, get lobby() { return lobby; }, get trade() { return trade; }, coverArt, riseAgain, risen, canRise, tradeTo: id => tradeOpen(folk.find(q => q.nid === id)), tradeSays: (who, id) => { const w = folk.find(q => q.nid === id); return w ? tradeSays(who, w) : null; }, tradeDeal: (who, id, want, give, hire) => { const w = folk.find(q => q.nid === id); return w && STD && STD.on ? tradeDeal(who, w, want, give, hire) : null; }, tradeIn: q => { if (trade && q) { if (trade.on) trade.news(q); else trade.open(q); } }, tradeDone: got => { if (trade) tradeDone(got, tradeGive); }, light: () => lightTo, fading: () => fadeA ? 1 : 0, skyState, setEnv, paused: () => aiOff,
    mapNow: () => ({kind: mapAsk[0], size: mapAsk[1], style: mapAsk[2], decor: mapAsk[3], seed: MAP.seed}), decor: n => { decorAmount = Number.isFinite(n) ? n : 100; }, goMap(q) { decorAmount = Number.isFinite(q.decor) ? q.decor : 100; loadMap(q.kind, q.size, q.seed, q.style); syncToggles(); }, spawnPoint: spawnSpot, roundStart, lookAtMe() { cam.x = ME.x; cam.y = ME.y - 16; ME.vx = ME.vy = 0; pokeHud(); }, healTo(o) { ME.vit.hp = o.hp || 100; ME.vit.food = o.food; ME.vit.water = o.water; }, gunAim: () => gunOf(ME.inv.hand) ? gun.aim : mouse.inside ? [camLeft() + mouse.x, camTop() + mouse.y + 14] : [ME.x + ME.ax * 60, ME.y + ME.ay * 60],
    respawn(at) { if (gone()) as(ME, () => respawn(at)); }, conSay: t => { if (con && t) con.say(t); }, runHere: t => con.exec(t), aimed, isAbout: n => ABOUT.has(n), runFor: t => { const m = /^\s*(\S+)/.exec(t); return m && ABOUT.has(m[1].toLowerCase()) ? as(ME, () => con.exec(t)) : ''; }, get con() { return con; }, lightFar: () => !!(light._on && light.pic && light.frame > 3), placesAt, home: () => { setFly(false); if (mm) mm.open(); }, zedsOut: () => { const L = []; for (let i = 0; i < horde.count; i++) if (horde.alive[i]) L.push([Math.round(horde.x[i]), Math.round(horde.y[i]), horde.variant[i], horde.arm[i] ? 1 : 0, horde.team[i], horde.kind[i], horde.kind[i] ? Math.round(horde.hp[i]) : 0, horde.nat[i], horde.pack[i]]); return L; }, natural, zedsIn: L => { for (const q of L) { horde.newTeam = q[4] || 1; const i = horde.spawnAt(q[0], q[1]); if (i >= 0) { horde.variant[i] = q[2]; horde.arm[i] = q[3]; if (q[7]) { horde.nat[i] = 1; horde.pack[i] = q[8] || 0; } if (q[5] === 1) { kans.make(i, folk.length); if (q[6]) horde.hp[i] = q[6]; } } } horde.newTeam = 1; }, anywhere, clearAll, toWorld: (x, y) => [x * TILE + 8, y * TILE + 8], dropFromInv(id) { const p = [...ME.inv.all()].find(q => q.id === id); if (p) { const at = as(ME, () => findPlace(p)); if (at) { ME.inv._put(at, null); ME.inv.ver++; } } }, clearLooks() { gore.clear(); fireOut(); boom.clear(); bullets.clear(); casings.clear(); hb.clear(); rag.clear(); lives.length = slashes.length = 0; }});

  // ---------------------------------------------------------------- the console's commands (console.js is the console itself)
  // Everything there is to try things out with. Keys can be bound to any of them (bind); C and N are to begin with.
  const BINDS0 = {c: 'spawn zombie 1', n: 'light'}, BINDABLE = 'bcjklnpyz0123456789'; let binds = Object.assign({}, BINDS0), con = null;
  try { const b = JSON.parse(localStorage.getItem('tikiBinds') || 'null'); if (b && typeof b === 'object') { binds = b; for (const k in b) b[k] = String(b[k]).split(';').map(q => /^\s*spawn\s+\S+\s+\d/i.test(q) ? q : q.replace(/^(\s*spawn\s+\S+)/i, '$1 1')).join(';'); } } catch (e) { /* storage may be off */ }
  const saveBinds = () => { try { localStorage.setItem('tikiBinds', JSON.stringify(binds)); } catch (e) { /* storage may be off */ } };
  function consoleCommands(C) {
    const I = window.Inv, ONOFF = [['on', ''], ['off', '']], word = {day: 'Day', dusk: 'Dusk', night: 'Night', midnight: 'Midnight'};
    /** the word meant, out of a list; what to say if there isn't one */
    const pickOf = (list, typed, what) => { const f = C.find(list, typed || ''); return f.hit !== undefined ? {hit: f.hit} : {bad: f.many ? `Which one: ${f.many.slice(0, 12).join(', ')}` : typed ? `No ${what} called ${typed}. There is: ${list.map(q => Array.isArray(q) ? q[0] : q).join(', ')}` : `Which ${what}: ${list.map(q => Array.isArray(q) ? q[0] : q).join(', ')}`}; };
    const num = (s, d, max) => { const n = Math.floor(Number(s)); return s === undefined || !Number.isFinite(n) ? d : Math.max(1, Math.min(max, n)); }, many = (n, a, b) => n === 1 ? '1 ' + a : `${n.toLocaleString('en-US')} ${b}`;
    const sw = (a, v) => a === 'on' ? true : a === 'off' ? false : !v, add = (n, g, use, help, args, run, o) => C.add(n, Object.assign({group: g, use, help, args, run}, o));
    /** a set of switches: name -> [what it does, get, set] */
    const switches = (n, g, what, help, T) => add(n, g, `<${what}> [on|off]`, help, [() => Object.keys(T).map(k => [k, T[k][0]]), ONOFF], a => { if (!a[0]) return Object.keys(T).map(k => `${k}: ${T[k][1]() ? 'on' : 'off'}  (${T[k][0]})`).join('\n'); const f = pickOf(Object.keys(T), a[0], what); if (f.bad) return f; T[f.hit][2](sw(a[1], T[f.hit][1]())); syncToggles(); return `${f.hit}: ${T[f.hit][1]() ? 'on' : 'off'}`; });
    const THINGS = () => Object.keys(I.DEFS).map(k => [k, I.DEFS[k].name]), FACES = () => Object.keys(I.DEFS).filter(k => I.DEFS[k].slot === 'face').map(k => [k, I.DEFS[k].name]).concat([['nothing', 'Bare face']]);
    // things
    add('give', 'Things', '<thing> [how many]', 'Puts it in your hand (guns come with ammo, attachments go on the gun)', [THINGS], (a, all) => {
      if (!all) return {bad: 'Give what? Start typing and pick from the list.'}; let n = 0, f = C.find(THINGS(), all); if (f.hit === undefined && a.length > 1 && /^\d+$/.test(a[a.length - 1])) { n = num(a.pop(), 1, 500); f = C.find(THINGS(), a.join(' ')); }
      if (f.hit === undefined) return {bad: f.many ? 'Which one: ' + f.many.slice(0, 14).join(', ') + (f.many.length > 14 ? '…' : '') : 'Nothing called ' + all}; const d = I.DEFS[f.hit], gunny = GN.DEFS[f.hit] || d.melee;
      if (n && !gunny) { for (let k = n; k > 0;) { const q = Math.min(k, d.stack || 1), it = I.make(f.hit, q); if (pl.inv.add(it)) dropItem(it); k -= q; } pl.inv.ver++; pokeHud(); } else giveGun(f.hit); return `${d.name}${n > 1 && !gunny ? ' x' + n : ''}`; }, {whole: true});
    // what there is, by kind, with buttons
    const KIND = {pistol: 'Pistols', smg: 'SMGs', shotgun: 'Shotguns', sniper: 'Snipers', rifle: 'Rifles', launcher: 'Launchers'}, D = I.DEFS, by = (...c) => () => [['', Object.keys(D).filter(k => c.includes(D[k].cat))]];
    const LISTS = {
      guns: ['Every gun', () => Object.keys(KIND).map(q => [KIND[q], Object.keys(GN.DEFS).filter(k => GN.DEFS[k].kind === q)])], melee: ['Melee weapons', () => [['', Object.keys(D).filter(k => D[k].melee)]]], attachments: ['For guns', by('Attachment')], mags: ['Magazines', () => [['', Object.keys(D).filter(k => D[k].cat === 'Ammo' && D[k].mag)]]], ammo: ['Loose rounds and launcher shells', () => [['Rounds', Object.keys(D).filter(k => D[k].cat === 'Ammo' && !D[k].mag)], ['Launcher shells', Object.keys(D).filter(k => D[k].shell)]]],
      throwables: ['Grenades and bombs', by('Throwable')], medical: ['Medicine', by('Medical')], food: ['Food and drink', by('Food', 'Drink')], tools: ['Lamps, hammer, matches', by('Tool')], materials: ['For building', by('Material')], face: ['What goes on your face', by('Face')], bags: ['Backpacks', by('Backpack')],
      armour: ['Every piece, set by set', () => S.pieces.map(p => [p.name, ['head', 'torso', 'legs'].map(q => p.id + '_' + q).filter(k => D[k])])], people: ['Zombies, enemies, the fake player', null]};
    add('list', 'Things', '<what>', 'Everything of one kind, with buttons to give or spawn it', [Object.keys(LISTS).map(k => [k, LISTS[k][0]])], a => {
      if (!a[0]) { C.rows(Object.keys(LISTS).map(k => ({text: k, note: LISTS[k][0], acts: [['open', 'list ' + k, true]]}))); return; } const f = pickOf(Object.keys(LISTS), a[0], 'list'); if (f.bad) return f;
      if (f.hit === 'people') { C.rows([['zombie 1', 'Zombie'], ['zombie 25', '25 zombies'], ['armoured 1', 'Tiki in armour'], ['enemy 1', 'Enemy survivor'], ['enemy 5', 'Enemy squad of 5'], ['enemy 1 team 0', 'Survivor on your side'], ['player 1', 'Fake player']].map(([c, t]) => ({text: t, acts: [['spawn', 'spawn ' + c], ['at mouse', 'spawn ' + c + ' mouse']]}))); return; }
      const R = []; for (const [h, L] of LISTS[f.hit][1]()) { if (!L.length) continue; if (h) R.push({head: h}); for (const k of L) R.push({text: D[k].name, note: k, acts: [...(D[k].slot === 'face' ? [['wear', 'face ' + k]] : []), ['give', 'give ' + k], ['spawn', 'spawn ' + k + ' 1']]}); } C.rows(R); });
    add('face', 'Things', '<thing>', 'Puts it on your face, or nothing takes it off', [FACES], (a, all) => { const f = pickOf(FACES(), all, 'face item'); if (f.bad) return f; wearFace(f.hit === 'nothing' ? '' : f.hit); return f.hit === 'nothing' ? 'Bare face' : I.DEFS[f.hit].name; }, {whole: true});
    const SETS = () => S.pieces.map(p => [p.id, p.name]);
    add('armour', 'Things', '<set>', 'Drops an armour set at your feet', [SETS], (a, all) => { const f = pickOf(SETS(), all, 'set'); if (f.bad) return f; spawnSet(f.hit); return S.pieces.find(p => p.id === f.hit).name; }, {whole: true});
    add('attach', 'Things', '<random|none>', 'Fits the gun in your hand out, or strips it', [[['random', 'Fits it out at random'], ['none', 'Takes everything off']]], a => { if (!gunOf(pl.inv.hand)) return {bad: 'You need a gun in your hand.'}; const f = pickOf(['random', 'none'], a[0] || 'random', 'way'); if (f.bad) return f; dressGun(f.hit === 'random' ? 5 : 0); });
    add('meds', 'Things', '', 'One of every medicine', [], () => { bodyTest('meds'); });
    add('craft', 'Things', '[free|normal]', 'Opens the crafting window. free: nothing is used up and no station is needed', [[['free', 'Costs nothing, needs no station'], ['normal', 'As usual']]], a => { if (a[0]) { craftFree = a[0] === 'free'; ME.inv.ver++; return craftFree ? 'Crafting is free' : 'Crafting is back to normal'; } if (con) con.close(); openCraft(null); });
    add('stations', 'Things', '', 'Puts every crafting station around you', [], () => { let n = 0; for (const k of ['st_bench', 'st_forge', 'st_gunbench', 'st_press', 'st_stove', 'st_sewing', 'st_lab', 'st_map']) for (let q = 0; q < 90; q++) { const a = n * 0.9 + q * 0.35, r = 44 + q * 1.6, x = ME.x + Math.cos(a) * r, y = ME.y + Math.sin(a) * r * 0.85, s = works.can(k, x, y, false, {x, y}, true, 0); if (s.no || !open2(ME.x, ME.y, x, y)) continue; works.place(k, s, ME); n++; break; } return n + ' stations'; });
    add('kit', 'Things', '', 'The construction hammer and plenty to build with', [], () => { buildKit(); });
    // building
    if (TRT) add('char', 'World', '<who> [path 1-4] [steps] | off | points <n>', 'Characteristics, to try them out: char doctor 1 6. Only until char off or the next start, in every mode, and what you picked yourself stays as it is', [() => [...TRT.LIST.map(a => [a.k, a.n]), ['off', ''], ['points', '']], [['1', ''], ['2', ''], ['3', ''], ['4', ''], ['all', '']]], a => {
      const k = (a[0] || '').toLowerCase(); if (k === 'points') { TRT.Purse.add(Math.max(1, +a[1] || 10)); return TRT.Purse.points() + ' Points'; } if (k === 'off') { chForce = ''; chTaken = TRT.pack(TRT.Purse.now()); chT = 0; return 'Off'; } const A = TRT.LIST.find(q => q.k.startsWith(k)); if (!k || !A) return {bad: 'Who? ' + TRT.LIST.map(q => q.k).join(', ')};
      const b = {a: A.k, n: []}, P = a[1] === 'all' ? [0, 1, 2, 3] : a[1] ? [Math.max(0, Math.min(3, (+a[1] || 1) - 1))] : []; for (const p of P) for (const q of A.paths[p].nodes.slice(0, a[2] ? +a[2] : 8)) b.n.push(q.id); chForce = chTaken = TRT.pack(b); ME.ch = TRT.fair(b); chT = 0; if (A.k === 'engineer' || A.k === 'militant') chKit = true; return A.n + ', ' + b.n.length + ' steps'; });
    add('play', 'World', '<mode> [settings]', 'Starts one of the other modes: play warfield hard, play cqbpvp', [() => window.Modes ? window.Modes.LIST.filter(m => m.k !== 'standard').map(m => [m.k, m.name]) : []], a => { if (NET.role === 'server' || !window.Games || !window.Modes || !GM) return {bad: 'Not here'}; const M = window.Modes.LIST.find(m => a[0] && m.k !== 'standard' && m.k.startsWith(a[0].toLowerCase())); if (!a[0]) return 'Which one? ' + window.Modes.LIST.filter(m => window.Games.KINDS[m.k]).map(m => m.k).join(', '); if (!M || !window.Games.KINDS[M.k]) return {bad: window.Modes.LIST.filter(m => window.Games.KINDS[m.k]).map(m => m.k).join(', ')}; const o = {mode: M.k}; for (const S of window.Modes.SETS[M.k] || []) { o[S.k] = S.d || S.of[0][0]; for (const v of a.slice(1)) { const q = S.of.find(e => e[0] === v || e[1].toLowerCase() === v.toLowerCase()); if (q) o[S.k] = q[0]; } } const was = {mode: pref.mode, modeSet: pref.modeSet}; pref.mode = M.k; pref.modeSet = o; try { newGame(); } finally { Object.assign(pref, was); } return M.name; });
    add('ahead', 'World', '[what]', 'The other modes: on to the next part. Tutorial: getaway. Warfield: horde, raid, clash, mixed, boss, last. Endless: a number, or gold, hit, boom, heal. CQB PvE: enemies, hostages, bomb, zombies', [() => ({tutorial: ['getaway'], warfield: ['horde', 'raid', 'clash', 'mixed', 'boss', 'last'], endless: ['gold', 'hit', 'boom', 'heal', '5', '10'], cqbpve: ['enemies', 'hostages', 'bomb', 'zombies']}[GM && GM.kind] || []).map(k => [k, ''])], a => { const M = GM && GM.on && GM.M; if (!M || !M.ahead) return {bad: 'Only in the other modes'}; return M.ahead((a[0] || '').toLowerCase()); });
    // Standard mode, to try things out: any day, the gas, the war, the middle
    add('standard', 'World', '[easy|normal|hard|brutal] [small|medium|big|huge] [modifier]', 'A new world in Standard mode', [[['easy', ''], ['normal', ''], ['hard', ''], ['brutal', '']], [['small', ''], ['medium', ''], ['big', ''], ['huge', '']], MOD.LIST.map(m => [m.k, m.n])], a => { if (!STD) return {bad: 'Not here'}; const md = a[2] && MOD.BY[a[2].toLowerCase()] ? a[2].toLowerCase() : ''; const k = a[0] ? ['easy', 'normal', 'hard', 'brutal'].findIndex(q => q.startsWith(a[0].toLowerCase())) : 1; if (k < 0) return {bad: 'easy, normal, hard or brutal?'}; if (NET.role === 'server') return WORLD.modeAsk ? WORLD.modeAsk('standard', {hard: k, size: a[1], mod: md}) : {bad: 'Not here'}; const was = {mode: pref.mode, hard: pref.hard, size: pref.size, mod: pref.mod || ''}; pref.mod = md; pref.mode = 'std'; pref.hard = k; if (a[1]) pref.size = a[1]; try { newGame(); } finally { Object.assign(pref, was); } return 'Day 1'; });
    const STDDO = {modifier: ['Another modifier, or none: std modifier winter', a => { const k = String(a || '').toLowerCase(); if (!k) return MOD.LIST.map(m => m.k).join(', '); if (k !== 'none' && !MOD.BY[k]) return {bad: 'There is no such modifier. std modifier lists them'}; const S = STD.S; con.exec('weather auto'); S.noBack = false; S.run = k === 'none' ? null : new MOD.Run(k, STD.W, S); MOD.set(k === 'none' ? '' : k); if (S.run) S.run.begin(); return k === 'none' ? 'None' : MOD.BY[k].n; }], day: ['Which day it is: std day 4', a => { const n = Math.max(1, Math.min(30, a | 0 || STD.S.day + 1)); STD.S.day = n - 1; STD.S.t = window.Standard.LEN; }], time: ['How far into the day, in minutes: std time 9', a => { STD.S.t = Math.max(0, Math.min(11.9, +a || 0)) * 60; }], war: ['Total War begins, now', () => { STD.S.warDay = STD.S.day + 1; STD.S.t = window.Standard.LEN; }], peak: ['Something comes for you', () => { STD.S.phase = 'build'; STD.S.phaseT = 0; }], stranger: ['Somebody who would talk, close by', () => { const q = STD.spot(pl.x, pl.y, 120, 260, {any: true}); if (!q || !STD.S.add('stray', {x: q[0], y: q[1], n: 1, peace: true, way: 'mixed'}, 600)) return {bad: 'No room for him'}; }], stray: ['Strays, close by', () => { const q = STD.spot(pl.x, pl.y, 260, 420, {any: true}); if (!q || !STD.S.add('stray', {x: q[0], y: q[1], n: 3, way: 'mixed'}, 300)) return {bad: 'No room for them'}; }], hunt: ['A group from the middle comes for you', () => { const q = STD.spot(pl.x, pl.y, 300, 520, {any: true}); if (!q || !STD.S.add('hunt', {x: q[0], y: q[1], n: 3, way: 'attack', at: [pl.x, pl.y], hunt: 1, ally: 1}, 200)) return {bad: 'No room for them'}; }], middle: ['Takes you to the building in the middle', () => { const c = MAP.core, q = STD.spot((c.x + c.w / 2) * TILE, (c.y + c.h) * TILE + 60, 0, 160, {any: true}); if (q) [pl.x, pl.y] = q; }], taken: ['The building in the middle is yours', () => { STD.S.lastStand(20); }], boss: ['After the last day: BASZÓ TIKI', () => { STD.S.day = Math.max(STD.S.day, 7); STD.S.bossed = false; STD.S.omen(); STD.S.left = 6; STDDO.middle[1](); }], phase: ['What BASZÓ TIKI is like: std phase 2, std phase 3', a => { const i = kans.bossAt(); if (i < 0) return {bad: 'He is not here. std boss brings him'}; const n = Math.max(2, Math.min(3, Math.round(+a[0]) || 2)), k = kans.of(i); if (k.ward) { k.ward = null; k.owed = false; } k.twice = true; horde.hp[i] = n === 2 ? 65 : 32; }], siege: ['They come, now', () => { if (STD.S.stage === 'city') STD.S.lastStand(1); STD.S.stage = 'siege'; STD.S.left = 0; }], state: ['How things are', () => { const S = STD.S; return `Day ${S.day}, ${Math.floor(S.t / 60)} min. ${S.stage}, ${S.phase}. War on day ${S.warDay}. Gas ${Math.round(S.gas / TILE)} m from the middle. ${S.guard.left} hold it. ${S.squads.length} groups about.\n` + stdLog.slice(-8).join('\n'); }]};
    add('std', 'World', '<what> [number]', 'Standard mode: goes to any part of it', [Object.keys(STDDO).map(k => [k, STDDO[k][0]])], a => { if (!STD || !STD.on) return {bad: 'This is not Standard mode. The command is standard.'}; const f = pickOf(Object.keys(STDDO), a[0], 'part'); if (f.bad) return f; const r = STDDO[f.hit][1](a[1]); if (r) return r; STD.S.changed(); return `Day ${STD.S.day}`; });
    add('fence', 'Building', '', 'Fences you in', [], () => { fenceIn(); }); add('traps', 'Building', '', 'Sets out one of every trap around you', [], () => { everyTrap(); });
    add('depo', 'World', '[weapons|medical|food|armour]', 'Takes you to the gate of the nearest depo, or the nearest of that kind', [[['weapons', 'Guns and ammunition'], ['medical', 'Medicine'], ['food', 'Food and supplies'], ['armour', 'Armour and gear']]], a => { const k = String(a[0] || '');
      const L = MAP.depos || []; if (!L.length) return {bad: 'There is no depo on this map'}; const kind = {weapons: 'arms', medical: 'med', food: 'food', armour: 'gear'}[Object.keys({weapons: 1, medical: 1, food: 1, armour: 1}).find(q => k && q.startsWith(k.toLowerCase()))]; if (k && !kind) return {bad: 'Weapons, medical, food or armour?'};
      const at = d => [(d.gate[0] + 0.5) * TILE, (d.gate[1] + 1) * TILE], far = d => { const [x, y] = at(d), e = Math.hypot(x - pl.x, y - pl.y); return e < 60 ? 1e9 : e; }, C = L.filter(d => !kind || d.kind === kind).sort((a, b) => far(a) - far(b)); if (!C.length) return {bad: 'There is none of that kind on this map'}; [pl.x, pl.y] = at(C[0]); pl.vx = pl.vy = 0; if (pl === ME) { cam.x = pl.x; cam.y = pl.y - 16; } return C[0].name;
    }); add('place', 'Building', '<furniture or decoration>', 'Any piece of furniture or decoration there is: R turns it, click puts it down, right click stops', [() => window.PROPS ? window.PROPS.list.filter(p => !p.side).map(p => [p.k, p.n]) : []], (a, all) => {
      const L = window.PROPS ? window.PROPS.list.filter(p => !p.side).map(p => [p.k, p.n]) : []; if (!all) return {bad: 'Place what? Start typing and pick from the list.'}; const f = C.find(L, all); if (f.hit === undefined) return {bad: f.many ? 'Which one: ' + f.many.slice(0, 14).join(', ') + (f.many.length > 14 ? '…' : '') : 'Nothing called ' + all}; const D = BD.propDef(f.hit); plan = {key: D.k, up: false, a: 0, turned: true}; return D.n + ': R turns it, click puts it down, right click stops';
    }, {whole: true}); add('chest', 'Building', '', 'Puts a chest or a shelf next to you', [], () => { putChest(); });
    // others
    const WHO = [['zombie', 'Out of sight, unless you say where'], ['armoured', 'A tiki in armour'], ['kan', 'The Kan Tiki: a giant'], ['scraptiki', 'The Scrap Tiki: the giant in steel plates, shields the others'], ['baszo', 'BASZÓ TIKI, the last one'], ['fungal', 'Fungal Tiki: spores, vomit, throws people'], ['half', 'Half Infected: thinks like a survivor, fights by hand for the tikis'], ['rusher', 'Rusher Tiki: very fast, hardly any health'], ['cursed', 'Cursed Tiki: gets you with its tongue'], ['ghost', 'Ghost Tiki: hardly to be seen'], ['mimic', 'Mimic Tiki: looks like something standing nearby, until you are close'], ['shaman', 'Shaman Tiki: gets the dead up again, throws cursed fire'], ['enemy', 'Enemy survivors'], ['player', 'A fake second player']];
    const WHERE = W => { const w = W[W.length - 2]; if (w === 'at') { const [x, y] = underMouse(); return [['mouse', 'Under the mouse'], [`${tileText(x)} ${tileText(y)}`, 'Where the mouse is now']]; } if (w === 'team') return TEAMS; return [['mouse', 'Where the mouse points'], ['at', 'At a place: at 12 8 (show coords tells you where that is)'], ['team', 'Whose side: team 0 is yours']]; };
    const TEAMS = [['0', 'You and other players'], ['1', 'Zombies'], ['2', 'Enemy survivors'], ['3', 'Against all of those']];
    const AMOUNT = W => W[2] ? [] : [['1', 'How many: any whole number'], ['5', ''], ['20', ''], ['100', '']];
    add('spawn', 'Others', '<who> <amount> [team 3] [mouse | at 12 8]', 'Zombies, survivors, a fake player or any item, anywhere', [() => WHO.concat(THINGS()), AMOUNT, WHERE, WHERE, WHERE, WHERE, WHERE], a => {
      if (!a[0]) return {bad: 'Which one: zombie, armoured, kan, scraptiki, baszo, fungal, half, rusher, cursed, ghost, mimic, shaman, enemy, player, or any item'}; let f = /^scraps?$/i.test(a[0]) ? {hit: 'scrap'} : pickOf(WHO, a[0], 'kind'); if (f.bad) { f = C.find(THINGS(), a[0]); if (f.hit === undefined) return {bad: f.many ? 'Which one: ' + f.many.slice(0, 14).join(', ') : `Nothing called ${a[0]}. There is zombie, armoured, kan, enemy, player, or any item.`}; } const k = f.hit, thing = I.DEFS[k]; let n = 1, team = window.Tikis.NUM[k] ? 1 : {zombie: 1, armoured: 1, kan: 1, scraptiki: 1, baszo: 1, enemy: 2, player: 0}[k], spot = null; if (!/^\d+$/.test(a[1] || '') || +a[1] < 1) return {bad: `How many? A whole number comes right after it, like: spawn ${k} 5`}; n = +a[1];
      for (let q = 2; q < a.length; q++) {
        const w = a[q].toLowerCase().replace(/,$/, ''); if (w === 'mouse') spot = underMouse(); else if (w === 'at') { if ((a[q + 1] || '').toLowerCase() === 'mouse') continue; const [x, y] = a.slice(q + 1, q + 3).map(v => Number(String(v).replace(/,$/, ''))); if (!Number.isFinite(x) || !Number.isFinite(y)) return {bad: 'At needs two numbers, like: at 12 8'}; if (x < 0 || y < 0 || x >= MW || y >= MH) return {bad: `This map goes from 0 0 to ${MW - 1} ${MH - 1}.`}; spot = [x * TILE + 8, y * TILE + 8]; q += 2; }
        else if (/^team\d*$/.test(w)) { const v = w.length > 4 ? w.slice(4) : a[++q]; if (!/^\d$/.test(v || '')) return {bad: 'A team is a number from 0 to 9.'}; team = +v; } else return {bad: `Not sure what ${a[q]} means there. Like: spawn enemy 3 team 0 at 12 8`};
      }
      if (thing) {                                                              // on the ground: where you say, or at your feet
        n = Math.max(1, Math.min(500, n)); const L = spot ? placesAt(spot[0], spot[1], 1).slice(0, 9) : null; for (let left = n, q = 0; left > 0; q++) { const m = Math.min(left, thing.stack || 1), it = I.make(k, m); left -= m; if (!L) dropItem(it); else if (L.length) { const p = L[q % L.length]; spawnItem(it, p[0] + (q ? (Math.random() - 0.5) * 9 : 0), p[1] + (q ? (Math.random() - 0.5) * 7 : 0)); } } return thing.name + (n > 1 ? ' x' + n : '');
      }
      const side = team === (window.Tikis.NUM[k] ? 1 : {zombie: 1, armoured: 1, kan: 1, scraptiki: 1, baszo: 1, enemy: 2, player: 0}[k]) ? '' : `, team ${team}`; n = Math.max(1, Math.min({zombie: 5000, armoured: 50, kan: 4, scraptiki: 4, baszo: 1, fungal: 30, half: 12, rusher: 30, cursed: 12, ghost: 12, mimic: 12, shaman: 8, enemy: 12, player: 1}[k], n));
      if (k === 'kan' || k === 'scraptiki' || k === 'baszo') { const at0 = spot || (() => { const L = []; for (const r of [230, 180, 140, 100, 60]) for (let q = 0; q < 24; q++) { const a = Math.random() * 6.283, x = pl.x + Math.cos(a) * r, y = pl.y + Math.sin(a) * r * 0.8; if (!at(Math.floor(x / TILE), Math.floor(y / TILE)) && !at(Math.floor(x / TILE) + 1, Math.floor(y / TILE)) && open2(pl.x, pl.y, x, y)) return [x, y]; } return L[0] || (NET.role === 'server' && pl === ME ? anywhere() : [pl.x + 30, pl.y]); })(); const L = placesAt(at0[0], at0[1], n); let m = 0; horde.newTeam = team; for (let q = 0; q < n && L.length; q++) { const i = horde.spawnAt(...L[(q * 3) % L.length]); if (i >= 0) { kans.make(i, folk.filter(w => w.team !== team && !w.brain && !w.hid && w.vit.hp > 0 && Math.hypot(w.x - at0[0], w.y - at0[1]) < 900).length || 1,          /* (players only: he isn't made for the whole town) */  k === 'scraptiki', k === 'baszo'); if (k === 'baszo') { bossArt(); if (horde.own[i]) kans.start(i, 'rise'); } m++; } } horde.newTeam = 1; return (k === 'baszo' ? 'BASZÓ TIKI' : k === 'kan' ? many(m, 'Kan Tiki', 'Kan Tikis') : many(m, 'Scrap Tiki', 'Scrap Tikis')) + side; }
      if (window.Tikis.NUM[k] && k !== 'half') { const num = window.Tikis.NUM[k], had = horde.count, m = bringZombies(n, team, spot, false); for (let i = had; i < horde.count; i++) tikis.make(i, num); return many(m, window.Tikis.KINDS[num].name, window.Tikis.KINDS[num].name + 's') + side; }
      if (k === 'zombie' || k === 'armoured') { const m = bringZombies(n, team, spot, k === 'armoured'); return (k === 'zombie' ? many(m, 'zombie', 'zombies') : many(m, 'tiki in armour', 'tikis in armour')) + side; }
      if (k === 'half') { const L = squadOf(team).spawn(n, null, spot ? placesAt(spot[0], spot[1], 1)[0] : null, NET.role !== 'server' ? null : pl !== ME ? pl : (q => q && {x: q[0], y: q[1]})(anywhere()), true); return `${many(L.length, 'Half Infected', 'Half Infected')} (${brains.levelName})${side}`; }
      if (k === 'enemy') { const L = squadOf(team).spawn(n, null, spot ? placesAt(spot[0], spot[1], 1)[0] : null, NET.role !== 'server' ? null : pl !== ME ? pl : (q => q && {x: q[0], y: q[1]})(anywhere())); return `${many(L.length, 'survivor', 'survivors')} (${brains.levelName})${side}`; }
      addMate(true); if (mate) { mate.team = team; if (spot) { const p = placesAt(spot[0], spot[1], 1)[0]; if (p) { mate.x = p[0]; mate.y = p[1]; } } } return 'Player 2' + side; });
    add('team', 'Others', '<me|player2> <number>', 'Changes sides: 0 players, 1 zombies, 2 enemies. Different numbers fight each other', [[['me', 'You'], ['player2', 'The fake player']], TEAMS], a => {
      const say = () => `You: ${ME.team}${mate ? `, Player 2: ${mate.team}` : ''}`; if (!a[0]) return say(); const f = pickOf(['me', 'player2'], a[0], 'person'); if (f.bad) return f; const w = f.hit === 'me' ? ME : mate; if (!w) return {bad: 'There is no fake player.'}; if (a[1] === undefined) return say(); if (!/^\d$/.test(a[1])) return {bad: 'A team is a number from 0 to 9.'}; w.team = +a[1]; return say(); });
    add('pause', 'Others', '[on|off]', 'Stops all AI: zombies, enemies and the fake player', [ONOFF], a => { pauseAI(sw(a[0], aiOff)); return aiOff ? 'AI paused' : 'AI running'; });
    add('hide', 'You', '[on|off]', 'No AI notices you', [ONOFF], a => { ME.hid = sw(a[0], !!ME.hid); return ME.hid ? 'Hidden from AI' : 'AI can see you'; });
    // the same walk through the same street, so that two computers or two versions can be compared
    add('bench', 'Picture and sound', '[day|night] [full|light|lightest]', 'Speed test: starts a new city, walks round in it by itself for 20 seconds with 40 zombies after you, then says how smoothly that ran. Hands off the keys meanwhile', [[['day', ''], ['night', '']], [['full', ''], ['light', ''], ['lightest', '']]], a => {
      if (NET.role) return {bad: 'Not on a server: leave it first.'}; if (benchOn) return {bad: 'It is running already.'}; const f = pickOf(['day', 'night'], a[0] || 'day', 'time'); if (f.bad) return f; let g = null; if (a[1]) { g = pickOf(['full', 'light', 'lightest'], a[1], 'graphics'); if (g.bad) return g; } benchOn = true; const was = {cap: pref.cap, eco, least}; if (g) { setEco(g.hit !== 'full'); least = g.hit === 'lightest'; }
      con.exec('map city small 4'); con.exec('weather off'); con.exec('light ' + f.hit); con.exec('clear'); con.close(); pref.cap = 0; ME.safeT = 1e9; con.exec('spawn zombie 40'); const walk = 'dsawds'.split(''), t0 = performance.now(), hold = setInterval(() => { const t = (performance.now() - t0) / 1000 - 3; if (!benchOn) { clearInterval(hold); return; } for (const k of 'wasd') keys.delete(k); if (t > 0) keys.add(walk[Math.floor(t / 3.4) % 6]); ME.safeT = 1e9; if (ME.vit.hp < 90) ME.vit.hp = 100; }, 50);
      setTimeout(() => perfStart(text => { benchOn = false; for (const k of 'wasd') keys.delete(k); pref.cap = was.cap; ME.safeT = 3; con.exec('clear'); con.open(); con.say(`Speed test, ${f.hit}, version ${window.TIKI_VERSION || 'test'}:\n` + text + (least ? '\nLightest graphics' : eco ? '\nLight graphics' : '\nFull graphics')); setEco(was.eco); least = was.least; }, 20), 3000); return 'Running...'; });
    add('freecam', 'Picture and sound', '[on|off]', 'The camera leaves you: WASD moves it, Shift is faster, Esc comes back', [ONOFF], a => { setFly(sw(a[0], !!fly)); return fly ? 'Free camera' : 'Camera on you'; });
    const GONE = {zombies: ['All zombies, bodies and blood', clearHorde], enemies: ['Survivors of every team', () => { for (const q of squads.values()) q.clear(); }], player: ['The fake player', dropMate], items: ['Everything lying on the ground', () => { items.length = lives.length = 0; }], built: ['Everything built', clearBuilt], blood: ['Stains and blood', () => stainDemo('clear')]};
    add('clear', 'Others', '', 'Everybody and everything gone: zombies, survivors, bodies, items, bombs, fire, smoke. What is built stays', [], () => { clearAll(); return 'All clear'; });
    add('explore', 'World', '<all|forget>', 'The map on M: shows all of it, or blanks it again', [[['all', 'Everything'], ['forget', 'Nothing yet']]], a => { const f = pickOf(['all', 'forget'], a[0], 'choice'); if (f.bad) return f; if (f.hit === 'all') atlas.reveal(); else atlas.forget(); return f.hit === 'all' ? 'The whole map is on M' : 'The map is blank again'; });
    const WK = () => Object.keys(sky.kinds).map(k => [k, sky.kinds[k].name || '']), WF = () => { const w = sky.on[sky.on.length - 1], K = w ? w.K : window.Weather.BASE; return Object.keys(K).filter(k => !/^(sound|area|name|like)$/.test(k)).concat(Object.keys(K.sound).map(k => 'sound.' + k)).map(k => [k, String(k.startsWith('sound.') ? K.sound[k.slice(6)] : K[k])]); }, say = w => `${w.K.name || w.k} ${Math.round(w.want * 100)}%${w.K.area ? ', only here' : ''}`;
    add('weather', 'World', '[auto|kind|add|here|set|show|save|lightning|off|clear] [...]', 'Rain and everything else that falls. auto: it changes by itself, as the climate of the place has it. weather rain 70: that and nothing else, 70% strong. add: one more on top. here <kind> [amount] [radius]: only round the mouse. set <field> <value>: change anything about the last one. show: all its fields. save <name>: keep it as a kind of its own. off: let it stop; clear: gone at once, ground and all', [() => [['auto', 'It changes by itself'], ...WK(), ['add', 'One more on top'], ['here', 'Only round the mouse'], ['set', 'Change a field of the last one'], ['show', 'Every field of the last one'], ['save', 'Keep it as a kind of its own'], ['lightning', 'One bolt, now'], ['off', 'Let it stop'], ['clear', 'Gone at once, ground too']], W => /^(add|here)$/.test(W[1]) ? WK() : W[1] === 'set' ? WF() : []], (a, line) => {
      if (!a[0]) return sky.active ? sky.on.filter(w => !w.ending).map(say).join(', ') : (climate && climate.on ? 'Clear for now. It changes by itself. There is: ' : 'Clear. There is: ') + Object.keys(sky.kinds).join(', '); const c = a[0].toLowerCase(), last = sky.on[sky.on.length - 1], pct = (v, d) => { if (v === undefined) return d; const n = parseFloat(v); return isFinite(n) ? Math.max(0, Math.min(1, n > 1 ? n / 100 : n)) : NaN; };
      if (c === 'auto') { if (!climate) return {bad: 'Not here'}; if (!climate.on) { climate.reset(); climate.on = true; } if (a[1]) { const f = pickOf(Object.keys(window.Climate.F), a[1], 'front'); if (f.bad) return f; climate.next(f.hit); } return `It changes by itself. ${window.Climate.ALL[climate.climate].name}: ` + (climate.front ? climate.front.key : 'clear for now'); } if (!/^(show|save|lightning|set)$/.test(c) && climate) climate.on = false;
      if (c === 'off') { sky.stop(); return 'It will stop'; } if (c === 'clear') { sky.clear(); return 'Clear'; } if (c === 'lightning') { if (!sky.on.length) return {bad: 'Start some weather first'}; sky.lightning(Math.random()); return 'Lightning'; }
      if (c === 'show') { if (!last) return {bad: 'No weather now'}; return WF().map(q => q[0] + ': ' + q[1]).join('\n'); }
      if (c === 'save') { if (!last) return {bad: 'No weather now'}; const k = (a[1] || '').toLowerCase().replace(/[^a-z0-9_-]/g, ''); if (!k || /^(add|here|set|show|save|lightning|off|clear)$/.test(k)) return {bad: 'Give it a name'}; sky.define(k, {...last.K, name: k[0].toUpperCase() + k.slice(1), like: undefined, area: null}); return `Saved: weather ${k}`; }
      if (c === 'set') { if (!last) return {bad: 'Start some weather first'}; const f = pickOf(WF(), a[1], 'field'); if (f.bad) return f; if (a[2] === undefined) return `${f.hit}: ${WF().find(q => q[0] === f.hit)[1]}`; const snd = f.hit.startsWith('sound.'), key = snd ? f.hit.slice(6) : f.hit, old = snd ? last.K.sound[key] : last.K[key]; let v; if (Array.isArray(old)) { v = a.slice(2).join(',').split(/[, ]+/).filter(Boolean); if (!v.every(q => /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(q))) return {bad: 'Colours look like #aabbcc, several with commas'}; v = v.map(q => q[0] === '#' ? q : '#' + q); } else if (typeof old === 'number') { v = parseFloat(a[2]); if (!isFinite(v)) return {bad: 'A number, please'}; if (key === 'count') v = Math.max(0, Math.min(3000, v)); if (key === 'depth') v = Math.max(1, Math.min(6, Math.round(v))); if (key === 'z') v = Math.max(20, Math.min(400, v)); if (key === 'length' || key === 'width') v = Math.max(1, Math.min(60, v)); if (key === 'splashes') v = Math.max(0, Math.min(4000, v)); } else if (typeof old === 'boolean') v = /^(on|yes|true|1)$/i.test(a[2]); else if (key === 'shape' || key === 'splash') { const L = key === 'shape' ? ['streak', 'dot', 'leaf'] : ['crown', 'ring', 'bounce', 'puff', 'spark', 'none']; const q = pickOf(L, a[2], key); if (q.bad) return q; v = q.hit; } else { v = a[2]; if (v && !/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) return {bad: 'A colour like #aabbcc'}; if (v[0] !== '#') v = '#' + v; }
        if (snd) last.over = {...last.over, sound: {...(last.over.sound || {}), [key]: v}}; else last.over = {...last.over, [key]: v}; sky._again(last); return `${f.hit}: ${v}`; }
      const more = c === 'add', here = c === 'here', f = pickOf(WK(), more || here ? a[1] : a[0], 'weather'); if (f.bad) return f; const v = pct(a[more || here ? 2 : 1], 0.6); if (Number.isNaN(v)) return {bad: 'How much: 0 to 100'}; if (here) { const r = Math.max(40, Math.min(2000, (parseFloat(a[3]) || 8) * TILE)); return say(sky.add(f.hit, v, {area: (([x, y]) => ({x, y, r}))(underMouse())})); } return say(more ? sky.add(f.hit, v) : sky.start(f.hit, v)); });
    add('remove', 'Others', '<what>', 'Just one kind: zombies, enemies, the fake player, items, what is built, or blood', [Object.keys(GONE).map(k => [k, GONE[k][0]])], a => { const f = pickOf(Object.keys(GONE), a[0], 'thing to remove'); if (f.bad) return f; GONE[f.hit][1](); });
    switches('zombies', 'Others', 'rule', 'Switches how zombies behave; on its own it lists them', {
      move: ['They walk', () => horde.active, v => horde.active = v], attack: ['They attack', () => horde.attacks, v => horde.attacks = v], roles: ['Flank, cut off, predict, lunge', () => horde.behaviours, v => horde.behaviours = v], spread: ['Steer around each other and jams', () => horde.avoidance, v => horde.avoidance = v],
      sprint: ['One in five can run', () => horde.sprinters, v => horde.sprinters = v], lively: ['Weave, stumble, react late', () => horde.lively, v => horde.lively = v], senses: ['Those that were here before you have to see or hear you first', () => horde.unwise, v => horde.unwise = v], push: ['They push each other apart', () => horde.separation, v => horde.separation = v], ragdolls: ['Bodies fall as ragdolls', () => opts.ragdolls, v => opts.ragdolls = v]});
    const WAYS = {attack: 'They come for you', mixed: 'Some pin you down, some come round', defend: 'They hold a spot, and take it back', any: 'Every group its own way'}; add('enemies', 'Others', '<easy|normal|hard|attack|mixed|defend|any>', 'How good enemy survivors are, and how they go about it', [[['easy', ''], ['normal', ''], ['hard', ''], ...Object.entries(WAYS)]], a => { if (!a[0]) return `Now: ${brains.levelName}, ${WAYS[brains.way].toLowerCase()}`; const w = pickOf(Object.keys(WAYS), a[0], 'way'); if (!w.bad && !/^(e|n|h)/i.test(a[0])) { foeWay = w.hit === 'any' ? '' : w.hit; for (const q of squads.values()) q.way = foeWay; return WAYS[w.hit]; } const L = ['easy', 'normal', 'hard'], f = pickOf(L, a[0], 'level'); if (f.bad) return f; for (const q of squads.values()) q.level = L.indexOf(f.hit); return brains.levelName; });
    const MATE = {hurt: ['Bleeding and low', hurtMate], out: ['Knocked out', () => { if (mate && mate.down && mate.down.dead) addMate(true); knockOut(); }], dead: ['Dead, to search', () => { if (addMate()) killMate(); }], stand: ['Stands still', () => mateDoes('stand')], follow: ['Follows you', () => mateDoes('follow')], wander: ['Walks about', () => mateDoes('wander')], radio: ['Takes his walkie talkie in his hand, or puts it away', () => mateRadio()]};
    const mateRadio = () => { const v = mate.inv, h = v.hand; if (h && h.key === 'walkie') { v.hand = v.stow || null; v.stow = null; v.add(h); if (!v.hand) for (const c of v.containers()) { const i = c.slots.findIndex(q => q && gunOf(q)); if (i >= 0) { v.hand = c.slots[i]; c.slots[i] = null; break; } } } else { v.spend('walkie', 1); v.hand = window.Inv.make('walkie'); if (h && v.add(h)) v.stow = h; } v.ver++; };
    add('player2', 'Others', '<what>', 'What happens to the fake player', [Object.keys(MATE).map(k => [k, MATE[k][0]])], a => { const f = pickOf(Object.keys(MATE), a[0], 'state'); if (f.bad) return f; if (!mate && f.hit !== 'dead') addMate(true); MATE[f.hit][1](); return MATE[f.hit][0]; });
    // you
    add('heal', 'You', '', 'Heals everything', [], () => { if (gone()) return {bad: 'Too late for that. The command is respawn.'}; bodyTest('heal'); });
    const WHOM = () => [['me', 'You'], ['all', 'Everybody who is dead'], ...(NET.role ? folk.filter(w => w.name && !w.brain && w !== ME).map(w => [w.name, w.down && w.down.dead ? 'dead' : '']) : [])];
    add('respawn', 'You', '[me|all|player]', 'Brings somebody back who died: you, one player, or everybody', [WHOM], () => { if (!gone()) return {bad: 'You are not dead.'}; respawn(); return 'Back again'; });
    add('players', 'Others', '', 'Who is on this server', [], () => { if (!NET.role) return 'Nobody but you.'; return folk.filter(w => w.nid && !w.brain).map(w => w.name + (w === ME ? ' (you)' : '')).join('\n') || 'Nobody.'; });
    for (const [n, what] of [['kick', 'Sends a player away'], ['ban', 'Sends a player away for good'], ['unban', 'Lets a player in again'], ['admin', 'Lets a player use commands'], ['unadmin', 'Takes the commands from a player']]) add(n, 'Server', '<player>', what, [WHOM], () => ({bad: 'Only on a server.'}));
    add('bring', 'Server', '<player|all>', 'Puts a player beside you', [() => mates().map(w => [w.name, '']).concat([['all', 'Everybody']])], (a, all) => { const L = /^all$/i.test(all) ? mates() : mates().filter(w => w.name.toLowerCase() === all.toLowerCase()); if (!L.length) return {bad: 'Whom?'}; for (const w of L) { w.x = pl.x + 14; w.y = pl.y; } return L.map(w => w.name).join(', '); }); add('goto', 'Server', '<player>', 'Puts you beside a player', [() => mates().map(w => [w.name, ''])], (a, all) => { const w = mates().find(q => q.name.toLowerCase() === all.toLowerCase()); if (!w) return {bad: 'To whom?'}; pl.x = w.x + 14; pl.y = w.y; WORLD.lookAtMe(); return w.name; });
    const HURT = {wound: ['A bleeding wound', () => woundPlayer(['head', 'torso', 'armL', 'armR', 'legL', 'legR'][(Math.random() * 6) | 0])], ankle: ['Sprained ankle'], wrist: ['Sprained wrist'], head: ['A knock to the head'], artery: ['A cut artery'], bone: ['A broken bone', 'break'], joint: ['A dislocated joint'], shrapnel: ['Splinters', 'shrap'], burn: ['A burn'], dirt: ['Filthy'], infection: ['The start of an infection', 'infect'], severe: ['A severe infection'], spores: ['Spores'], badly: ['Nearly dead', 'low'], hungry: ['Starving'], thirsty: ['Parched']};
    add('hurt', 'You', '<how>', 'Gives you an injury', [Object.keys(HURT).map(k => [k, HURT[k][0]])], a => { const f = pickOf(Object.keys(HURT).map(k => [k, HURT[k][0]]), a[0], 'injury'); if (f.bad) return f; const q = HURT[f.hit][1]; if (typeof q === 'function') { if (!pl.down || !pl.down.dead) q(); } else bodyTest(q || f.hit); return HURT[f.hit][0]; });
    add('fall', 'You', '', 'Knocks you down', [], () => { const a = Math.random() * 6.283; ragdollPlayer(pl.x + Math.cos(a) * 10, pl.y + Math.sin(a) * 10 - 8, 1.1); }); add('blast', 'You', '', 'Blows you off your feet', [], () => { blastMe(); });
    add('shots', 'You', '', 'Bullets close past you', [], () => { shotsNearMe(); }); add('shoot', 'You', '', 'Someone shoots you', [], () => { shootAtMe(); }); add('honor', 'You', '<amount>', 'Gives you Honor, to try things', [[['100', 'How much'], ['500', ''], ['2000', '']]], a => { const n = parseInt(a[0], 10); if (!(n > 0)) return `You have ${UL.left()}, and earned ${UL.all()} in all`; UL.earn(Math.min(100000, n)); return `You have ${UL.left()}`; }); add('end', 'You', '', 'Ends the run: everybody dies, and the end screen comes', [], () => { if (NET.role) return {bad: 'Only when you play alone.'}; for (const w of living()) as(w, () => die('command')); if (!gone()) as(ME, () => die('command')); return 'It is over'; }); add('die', 'You', '', 'Kills you', [], () => { bodyTest('die'); }); add('start', 'You', '', 'Back to where you started', [], () => { toStart(); });
    // the world
    add('light', 'World', '[day|dusk|night|midnight]', 'Time of day; on its own the next one', [Object.keys(word).map(k => [k, ''])], a => { const L = Object.keys(LIGHT_MODES); if (!a[0]) setLightMode(L[(L.indexOf(lightMode) + 1) % L.length]); else { const f = pickOf(L, a[0], 'time'); if (f.bad) return f; setLightMode(f.hit); } return word[lightMode]; });
    const MAPS = [['arena', 'Movement arena: houses, doors, every kind of ground'], ['horde', 'Horde stress test'], ['city', 'Any one of the six cities'], ...(CT ? Object.keys(CT.PLACES).map(k => [k, CT.PLACES[k].what]) : [])].filter(q => q[0] !== 'city' || CT), SIZE = [['small', 'The smallest'], ['medium', 'In between'], ['big', 'Bigger'], ['huge', 'The biggest, new version only']], STYLE = [['new', 'One of the six cities: harbour, river, open, oldtown, valley, island'], ['original', 'An even grid of streets, many small rooms']];
    add('furniture', 'World', '[all|half|little|none]', 'How much furniture and clutter the place has. The same place is made again with that much', [[['all', 'As it was'], ['half', ''], ['little', 'One in five'], ['none', 'Empty rooms']]], a => { const V = {all: 100, half: 50, little: 20, none: 0}; if (!a[0]) return 'Now: ' + (Object.keys(V).find(k => V[k] === decorAmount) || decorAmount + '%'); const f = pickOf(Object.keys(V), a[0], 'amount'); if (f.bad) return f; decorAmount = V[f.hit]; if (MAP.kind === 'city') loadMap(mapAsk[0], mapAsk[1], MAP.seed, mapAsk[2]); return 'Furniture: ' + f.hit; });
    add('map', 'World', '<place> [small|medium|big|huge] [number]', 'Which place you are in: the cities harbour, river, open, oldtown, valley and island (city: any of them), or town, village, suburbs, industrial, base and resort, each with a huge building in the middle; or cqb-house and cqb-offices, small maps to fight each other on, everybody with a random loadout. They are different every time; with its number you get the same one again. Cities come in two versions, new and original', [MAPS, W => W[1] && !/^(arena|horde)$/.test(W[1]) ? SIZE : [], W => W[1] === 'city' ? STYLE : []], a => {
      if (/^cqb$/i.test(a[0] || '')) a = [Math.random() < 0.5 ? 'cqb-house' : 'cqb-offices', ...a.slice(1)]; const f = pickOf(MAPS, a[0], 'map'); if (f.bad) return f; const own = CT && CT.PLACES[f.hit]; if (f.hit !== 'city' && !own) { setMode(f.hit); return; } let size = 'medium', style = own ? f.hit : 'new', seed = 1 + Math.floor(Math.random() * 99999); for (const q of a.slice(1)) { if (/^\d+$/.test(q)) seed = +q; else { const z = pickOf(own ? SIZE : [...SIZE, ...STYLE], q === 'large' ? 'big' : q === 'old' ? 'original' : q, 'size or version'); if (z.bad) return z; if (STYLE.some(k => k[0] === z.hit)) style = z.hit; else size = z.hit; } }
      if (style === 'original' && size === 'huge') return {bad: 'The original version goes up to big'}; goCity(size, seed, style); if (own) return `${own.name}, ${size}: ${MAP.heart ? 'open ground' : MAP.starts ? MAP.rooms.length + ' rooms' : MAP.places.length + ' buildings'}. The same one again: map ${f.hit} ${size} ${seed}`; return style === 'original' ? `${size[0].toUpperCase() + size.slice(1)} city, original, ${MAP.places.length} buildings. The same one again: map city ${size} original ${seed}` : `${MAP.name}, ${size}: ${MAP.places.length} buildings. The same one again: map ${MAP.style} ${size} ${seed}`; });
    add('pvp', 'Others', '[on|off]', 'Whether players can hurt each other at all. On a server for everybody. How much, on the same side: friendly', [[['on', 'They can'], ['off', 'Nothing a player does hurts another player']]], a => { if (a[0] !== undefined) { const f = pickOf([['on'], ['off']], a[0], 'setting'); if (f.bad) return f; pvpOn = f.hit === 'on'; } return pvpOn ? 'PvP is on: players can hurt each other' : 'PvP is off: players can\u2019t hurt each other'; });
    add('friendly', 'Others', '[0 to 100]', 'How much players on the same side hurt each other, in percent. On a server for everybody', [[['0', 'Not at all'], ['25', 'As usual'], ['100', 'As much as anybody']]], a => { if (a[0] !== undefined) { const v = parseFloat(a[0]); if (!(v >= 0 && v <= 100)) return {bad: 'A number from 0 to 100'}; friendK = v / 100; } return `Players on the same side do ${Math.round(friendK * 100)}% damage to each other`; });
    add('sight', 'World', '[on|off]', 'On: what is behind walls and shut doors is black, and nobody shows there. On a server for everybody', [ONOFF], a => { sightOn = sw(a[0], sightOn); return sightOn ? 'You only see what is in your line of sight' : 'You see behind walls'; });
    add('stain', 'World', '<moss|mud>', 'Moss on the walls or mud on you', [[['moss', 'On walls and ground'], ['mud', 'On you']]], a => { const f = pickOf(['moss', 'mud'], a[0], 'stain'); if (f.bad) return f; stainDemo(f.hit); });
    const CLICK = [['kill', ''], ['wound', ''], ['cut', 'A limb off'], ['behead', ''], ['blast', ''], ['nothing', '']]; add('click', 'World', '<what>', 'What clicking a zombie with empty hands does (horde map)', [CLICK], a => { if (!a[0]) return 'Now: ' + opts.click; const f = pickOf(CLICK, a[0], 'click'); if (f.bad) return f; opts.click = f.hit; syncToggles(); return 'Click: ' + f.hit; });
    switches('pierce', 'World', 'what', 'Bullets go through anybody, or walls', {people: ['Through anybody they hit', () => gunMods.pierce, v => gunMods.pierce = v], walls: ['Through walls', () => gunMods.wall, v => gunMods.wall = v]});
    // the picture
    switches('show', 'Picture and sound', 'view', 'Debug drawings', {debug: ['Hitboxes and numbers', () => view.debug, v => view.debug = v], heat: ['How far everything is from you (horde map)', () => view.heat, v => view.heat = v], arrows: ['Which way zombies would walk', () => view.arrows, v => view.arrows = v], minimap: ['Horde map only', () => view.mini, v => view.mini = v], roles: ['What each zombie is up to (horde map)', () => view.roles, v => view.roles = v], teams: ['Everybody\'s team number over their head', () => view.teams, v => view.teams = v], coords: ['Where the mouse is, for spawn at', () => view.coords, v => view.coords = v]});
    add('renderer', 'Picture and sound', '<gpu|canvas>', 'What draws the game', [[['gpu', 'WebGL'], ['canvas', '']]], a => { if (a[0]) { const f = pickOf(['gpu', 'canvas'], a[0], 'renderer'); if (f.bad) return f; if (f.hit === 'gpu' && !glr) return {bad: 'This browser won\'t give the game a graphics card.'}; renderer = f.hit === 'gpu' ? 'webgl' : 'canvas'; syncToggles(); } return renderer === 'webgl' ? 'Graphics card (WebGL)' : 'Canvas'; });
    add('detail', 'Picture and sound', '<auto|full|half>', 'How sharp sprites are drawn', [[['auto', 'Drops when it gets slow'], ['full', ''], ['half', '']]], a => { if (a[0]) { const f = pickOf(['auto', 'full', 'half'], a[0], 'detail'); if (f.bad) return f; setDetail(f.hit); } return `Detail: ${glMode}`; });
    add('perf', 'Picture and sound', '', 'Measures the game for ten seconds and says where the time goes', [], () => { perfStart(t => { C.say(t); if (!C.on) C.open(); }); return 'Measuring for ten seconds. Close this and play on; it comes back with the answer.'; });
    add('volume', 'Picture and sound', '<0 to 100>', 'How loud the game is', [[['100', 'Full'], ['60', ''], ['30', ''], ['0', 'Silent']]], a => { const v = parseFloat(a[0]); if (a[0] === undefined) return 'Volume: ' + SND.level; if (!isFinite(v) || v < 0 || v > 100) return {bad: '0 to 100'}; setVolume(v); return 'Volume: ' + SND.level; });
    const VOX = [['on', 'Microphone on'], ['off', 'Microphone off'], ['settings', 'Which microphone and speakers, noise suppression'], ['open', 'Always listening'], ['hold', 'Only while you hold B'], ['mute', 'Mutes you, or lets you speak again (B while always listening)']];
    add('language', 'Others', '<mixed|english|hungarian>', 'What enemies speak among themselves. Mixed: some squads this, some that', [[['mixed', 'Some of each'], ['english', ''], ['hungarian', 'Magyarul']]], a => { const f = pickOf(['mixed', 'english', 'hungarian'], a[0], 'language'); if (f.bad) return f; foeTongue = f.hit === 'mixed' ? '' : f.hit; return f.hit === 'mixed' ? 'Some squads speak English, some Hungarian' : 'Enemies speak ' + (foeTongue === 'english' ? 'English' : 'Hungarian'); });
    add('say', 'World', '<text>', 'On a server: the server says it to everybody. Otherwise you say it yourself', null, (a, all) => { const t = window.Chat ? window.Chat.tidy(all) : ''; if (!t) return {bad: 'Say what?'}; if (NET.role === 'server') { NET.tellAll(t); return 'Server: ' + t; } if (!chat) return {bad: 'Not here'}; const st = myStyle(), m = window.Speech.moodOf(t); chatLine(ME, t, 'near', st); if (talk) talk.typed(ME, t, st, m); spoken(ME, t, m); }, true);
    if (voice) add('voice', 'Picture and sound', '[on|off|settings|mute|open|hold]', 'Voice chat. The fake player says what you say', [VOX], a => { const f = pickOf(VOX, a[0] || 'settings', 'setting'); if (f.bad) return f; if (f.hit === 'on' || f.hit === 'off') { voice.turn(f.hit === 'on'); return f.hit === 'on' ? 'Microphone: starting' : 'Microphone off'; } if (f.hit === 'mute') return voice.mute() ? 'Muted' : 'Not muted'; if (f.hit === 'settings') { C.close(); voiceBox.toggle(true); return; } voice.change('mode', f.hit); return f.hit === 'open' ? 'Always listening' : 'Hold B to talk'; });
    add('sound', 'Picture and sound', '[on|off]', 'Same as U', [ONOFF], a => { const v = sw(a[0], !sndUserMuted); if (v === sndUserMuted) $('soundBtn').click(); return 'Sound: ' + (sndUserMuted ? 'off' : 'on'); });
    // keys
    const KEYS = () => [...BINDABLE].map(k => [k, binds[k] || '']);
    add('bind', 'Console', '<key> <command>', 'Puts a command on a key; on its own it lists them', [KEYS, () => C.list.map(c => [c.name, c.help])], (a, all) => {
      if (!a[0]) return Object.keys(binds).map(k => `${k.toUpperCase()}: ${binds[k]}`).join('\n') || 'No keys bound.'; const k = a[0].toLowerCase(), line = all.slice(a[0].length).trim(); if (k.length !== 1 || !BINDABLE.includes(k)) return {bad: 'The game uses that key. Free ones: ' + [...BINDABLE].join(' ')}; if (!line) return `${k.toUpperCase()}: ${binds[k] || 'nothing'}`;
      binds[k] = line; saveBinds(); return `${k.toUpperCase()}: ${line}`; });
    add('unbind', 'Console', '<key|all>', 'Takes a command off a key; all goes back to C and N', [() => Object.keys(binds).map(k => [k, binds[k]]).concat([['all', '']])], a => { const k = (a[0] || '').toLowerCase(); if (k === 'all') binds = Object.assign({}, BINDS0); else if (binds[k]) delete binds[k]; else return {bad: 'Nothing on that key.'}; saveBinds(); });
  }
  // On a server, commands that change the world go to it (its owner and the admins may); those about yourself run here, but only for them; the rest is anybody's
  /** the ones that are about somebody: you, or whoever you name at the end (give ak47 to Bob, heal Bob, hurt burn to all) */
  const ABOUT = new Set(['give', 'face', 'armour', 'attach', 'meds', 'kit', 'heal', 'hurt', 'fall', 'blast', 'shots', 'shoot', 'die', 'start', 'hide', 'fence', 'traps', 'chest']), mates = () => folk.filter(w => w !== ME && w.name && !w.brain && (w.nid || !NET.role));
  /** a line with somebody's name at its end: {line: without it, who: [people], me: you too}, or {bad}; null if nobody is named */
  function aimed(line) {
    const m = /^\s*(\S+)\s*(.*?)\s*$/.exec(line), c = m && con.get(m[1].toLowerCase()); if (!c || !ABOUT.has(c.name)) return null; const rest = m[2], needs = c.args && c.args.length && c.name !== 'hide' && c.name !== 'attach', L = mates(), low = t => t.toLowerCase(), meToo = ME.name && NET.role === 'client' ? [NET.name, 'me'] : ['me'];
    const to = /^(.*?)(?:^|\s+)(?:to|for)\s+(.+)$/i.exec(rest); let left = rest, typed = null; if (to) { left = to[1]; typed = to[2]; } else { const all = [...L.map(w => w.name), ...meToo, ...(needs ? [] : ['all', 'everybody'])].sort((a, b) => b.length - a.length), hit = all.find(n => n && (low(rest) === low(n) && !needs || low(rest).endsWith(' ' + low(n)) && rest.length > n.length + 1)); if (hit) { typed = hit; left = rest.slice(0, rest.length - hit.length).trim(); } }
    if (!typed) return null; line = (c.name + ' ' + left).trim(); if (/^(all|everybody)$/i.test(typed)) return {line, who: L, me: true, all: true}; if (meToo.some(n => n && low(n) === low(typed))) return {line, who: [], me: true};
    const one = L.find(w => low(w.name) === low(typed)), some = L.filter(w => low(w.name).startsWith(low(typed))); if (one || some.length === 1) return {line, who: [one || some[0]]}; return to ? {bad: some.length ? 'Which one: ' + some.map(w => w.name).join(', ') : `Nobody here called ${typed}.`} : null;
  }
  const ON_SERVER = new Set(['bring', 'goto', 'spawn', 'pause', 'clear', 'remove', 'weather', 'zombies', 'enemies', 'light', 'map', 'furniture', 'respawn', 'kick', 'ban', 'unban', 'admin', 'unadmin', 'pvp', 'friendly', 'sight', 'language']), FREE = new Set(['help', 'wipe', 'bind', 'unbind', 'players', 'renderer', 'detail', 'perf', 'volume', 'voice', 'sound', 'show']), NOT_HERE = new Set(['player2', 'team']);
  const near2 = line => line.replace(/\snear\s+(.+)$/i, (m, n) => { const w = folk.find(q => q.name && !q.brain && q.name.toLowerCase() === n.trim().toLowerCase()) || (/^me$/i.test(n.trim()) ? ME : null); return w ? ` at ${tileText(w.x)} ${tileText(w.y)}` : m; });
  function conGate(n, line) {
    if (HOST) return HOST.on ? HOST.run(near2(line)) || '' : {bad: 'Start the server first.'}; if (n === 'spawn' && / near /i.test(line)) { const l = near2(line); if (l === line) return {bad: 'Near whom?'}; if (NET.role !== 'client') { con.run(l); return ''; } line = l; }
    const aim = aimed(line); if (aim && aim.bad) return aim; if (NET.role !== 'client') { if (!aim) return undefined; const out = []; for (const w of [...(aim.me ? [ME] : []), ...aim.who]) { const t = as(w, () => con.exec(aim.line)); out.push((w === ME ? 'You' : w.name) + ': ' + (t || 'done')); } return out.join('\n'); } if (FREE.has(n)) return undefined; if (n === 'freecam' && gone()) return undefined; if (!NET.admin) return {bad: 'Only the owner and admins can use that.'}; if (NOT_HERE.has(n)) return {bad: 'Not on a server.'}; if (aim && !(aim.me && !aim.who.length && !aim.all)) { NET.command(line); return ''; } if (aim) { con.say(con.exec(aim.line) || 'Done'); return ''; } if (!ON_SERVER.has(n)) return undefined;
    if (n === 'respawn' && /^respawn\s*(me)?\s*$/i.test(line)) line = 'respawn ' + NET.name; if (/\bmouse\b/.test(line)) { const [x, y] = underMouse(); line = line.replace(/\bmouse\b/, `at ${tileText(x)} ${tileText(y)}`); } NET.command(line); return '';
  }
  /** the ground under the mouse, in world pixels */
  const underMouse = () => [Math.max(8, Math.min(WW - 8, camLeft() + mouse.x)), Math.max(8, Math.min(WH - 8, camTop() + mouse.y))], tileText = v => String(Math.round((v - TILE / 2) / TILE * 10) / 10);
  let posEl = null, posT = '';
  /** show coords: where the mouse is, in metres (one tile is one), as spawn wants them */
  function showCoords() { const on = view.coords; if (!on && !posEl) return; if (!posEl) { posEl = document.createElement('div'); posEl.className = 'con-pos'; screenEl.append(posEl); } posEl.hidden = !on; if (!on) return; const [x, y] = underMouse(), t = `${tileText(x)} ${tileText(y)}`; if (t !== posT) posEl.textContent = posT = t; const kx = screenEl.clientWidth / VW, right = mouse.x > VW - 60; posEl.style.transform = `translate(${Math.round(mouse.x * kx + (right ? -14 : 14))}px,${Math.round(Math.max(2, mouse.y - 12) * kx)}px)${right ? ' translateX(-100%)' : ''}`; }
  /** free places round a spot, nearest first (on a wall: round the nearest open tile) */
  function placesAt(x, y, n) {
    let tx = Math.floor(x / TILE), ty = Math.floor(y / TILE); if (at(tx, ty)) { let b = null; for (let q = 1; q < 14 && !b; q++) for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== q || tx + i < 1 || ty + j < 1 || tx + i >= MW - 1 || ty + j >= MH - 1 || at(tx + i, ty + j)) continue; const d = Math.hypot(i, j); if (!b || d < b[2]) b = [tx + i, ty + j, d]; } if (!b) return []; tx = b[0]; ty = b[1]; x = tx * TILE + 8; y = ty * TILE + 8; }
    return boom.flood(x, y, 24 + Math.sqrt(n) * 14).sort((a, b) => a[2] - b[2]).map(q => q[2] ? [q[0] * TILE + 8, q[1] * TILE + 8] : [x, y]);
  }
  /** zombies: `spot` or somewhere out of sight; how many came */
  function bringZombies(n, team, spot, arm) {
    const had = horde.count; horde.newTeam = team; const lone = NET.role === 'server' && pl === ME && !spot; if (lone && arm) spot = anywhere();          // (a server with nobody on it: there's no "near you")
    if (spot) { const L = placesAt(spot[0], spot[1], n); for (let k = 0; k < n && L.length; k++) { const p = L[k % L.length], i = horde.spawnAt(p[0], p[1]); if (i >= 0) { horde.x[i] = p[0] + (Math.random() - 0.5) * 3; horde.y[i] = p[1] + (Math.random() - 0.5) * 3; } } }
    else if (lone) for (let k = 0; k < n; k++) { const p = anywhere(); if (p) horde.spawnAt(p[0], p[1]); } else if (arm) for (let k = 0; k < n; k++) armouredTiki(); else if (n <= 20) for (let k = 0; k < n; k++) summonZombie(); else horde.spawn(n, pl.x, pl.y, 260);
    horde.newTeam = 1; if (arm) for (let i = had; i < horde.count; i++) horde.arm[i] = 1; return Math.max(0, horde.count - had);
  }
  /** somewhere on the map, out in the open or in a house, not where you start (and in Standard not in the middle: they keep out of there) */
  function anywhere() { for (let k = 0; k < 40; k++) { const tx = 2 + Math.floor(Math.random() * (MW - 4)), ty = 2 + Math.floor(Math.random() * (MH - 4)); if (!at(tx, ty) && !wetAt(tx * TILE + 8, ty * TILE + 8) && Math.hypot(tx - MAP.spawn[0], ty - MAP.spawn[1]) > 28 && !(STD && (STD.on || MAP.homeAt) && STD.inCore(tx * TILE, ty * TILE, 60))) return [tx * TILE + 8, ty * TILE + 8]; } return null; }
  /** the ones a place has by itself: in groups of one to eight, all over it, not beside anybody. They don't know that you're there (horde.js: nat) */
  function natural(n) {
    let had = horde.count, tries = 0; const left = () => n - (horde.count - had); while (left() > 0 && tries++ < n * 4 + 20) { const p = anywhere(); if (!p || tries < n * 3 && folk.some(w => !w.hid && Math.hypot(w.x - p[0], w.y - p[1]) < 330)) continue; const pack = 1 + Math.floor(Math.random() * 65000), L = placesAt(p[0], p[1], 9), m = Math.min(left(), 1 + Math.floor(Math.random() * Math.random() * 9)); for (let k = 0; k < m && L.length; k++) { const q = L[Math.min(L.length - 1, k * 2)], i = horde.spawnAt(q[0], q[1]); if (i >= 0) { horde.nat[i] = 1; horde.pack[i] = pack; } } } return horde.count - had;
  }
  /** noises they come to see about: from everybody here, whoever's computer he is on (each runs its own zombies) */
  let heardT = 0; const howLoud = r => MOD.v.shots === 0 && r > 300 ? 0 : sky.on.some(w => w.amt > 0.4 && /rain|storm|hail/i.test(w.k)) ? r * 0.7 : r, noiseAt = (id, x, y, r, secs) => { if (GM && GM.on && GM.M && GM.M.noise && NET.role !== 'client') GM.M.noise(x, y, r, id); if (r > 300 && STD && STD.on && NET.role !== 'client') STD.loud(x, y, r); if (horde.count && !NET.guess) horde.noise(id, x, y, howLoud(r), secs); };
  // ---- characteristics (traits.js): what the game gives traitfx.js, and the build you go into a run with
  const chMode = () => GM && GM.on ? GM.kind : gv && gv.q ? gv.q.k : STD && STD.on || stdV && stdV.q && stdV.q.on ? 'standard' : '', chLive = () => !!TRT && (chForce || !!TRT.MODES[chMode()]); let chForce = '', chView = null, chTaken = '', chKit = false, chT = 0, chCost = '';
  const chById = id => folk.find(w => w === ME ? id === (NET.role ? NET.id : ME.id) : (NET.role ? w.nid : w.id) === id) || null;
  const chMake = () => window.TraitFx.create({ME, folk: () => folk, live: chLive, gunOf, def: it => window.Inv.def(it), works: () => works.list, dark: () => /night/.test(lightMode), under: w => roofed(w.x, w.y), byId: chById, id: () => NET.role ? NET.id : ME.id,
    fireNear: (x, y, r) => boom.fires.some(F => Math.abs(F.x - x) < r && Math.hypot(F.x - x, F.y - y) < r), around: (x, y, r) => { const n = horde.count ? horde.query(x - r, y - r, x + r, y + r, zbuf) : 0; let m = 0; for (let k = 0; k < n; k++) if (horde.alive[zbuf[k]] && horde.team[zbuf[k]] !== ME.team) m++; return m; },
    special: r => { const L = []; for (let i = 0; i < horde.count; i++) if (horde.alive[i] && horde.kind[i] && Math.hypot(horde.x[i] - ME.x, horde.y[i] - ME.y) < r) L.push([horde.x[i], horde.y[i]]); return L; },
    snd: (k, o) => Snd.play(k, o), fx: (k, x, y, o) => fx.emit(k, x, y, o), puff: (x, y) => fx.emit('sporepuff', x, y, {z: 8, count: [14, 20], speed: [20, 70], colors: ['#6a6478', '#8a84a0', '#4a465a']}), workTold: p => { if (NET.role) NET.tell('ws', p.id, workState(p)); }, breath: () => { if (melee.m) melee.m.st = melee.ST.max; },
    close: w => { for (const p of HP.PARTS) { const b = w.body[p]; b.bleed = b.art = 0; b.hp = Math.max(25, b.hp); } w.cause = ''; }, jolt: () => joltOf(ME, true), tell: (...m) => { if (NET.role) NET.tell(...m); }, put: (inv, k, n) => { if (window.Inv.DEFS[k] && inv.add(window.Inv.make(k, n))) void 0; inv.ver++; },
    gift: (k, n) => as(ME, () => { const d = window.Inv.DEFS[k]; if (!d) return; const it = window.Inv.make(k, Math.min(n, d.stack || 1)), left = ME.inv.add(it); if (left) { it.n = left; dropItem(it); } ME.inv.ver++; Snd.play('uiplace', {vol: 0.5}); pokeHud(); }),
    supplies: (x, y) => later(2.2, () => as(ME, () => { Snd.play('explosionsmall', {x, y, vol: 0.5, rate: 0.6}); fx.emit('impactdust', x, y, {z: 3, count: [26, 34], dir: 0}); fx.emit('impactdust', x, y, {z: 3, count: [26, 34], dir: 3.1}); shake(0.25 * near01(x, y, 260)); const K = gunOf(ME.inv.hand), L = [['medkit', 1], ['bandage', 3], ['beans', 1], ['bottle', 1], ['grenade', 2], [K && K.ammo || 'ammo556', 40], ['ammo9', 40], ['shells12', 12]]; for (const [k, n] of L) { const d = window.Inv.DEFS[k]; if (!d) continue; const a = Math.random() * 6.283; spawnItem(window.Inv.make(k, Math.min(n, d.stack || 1)), x + Math.cos(a) * 6, y + Math.sin(a) * 5, {z: 8, vx: Math.cos(a) * 40, vy: Math.sin(a) * 30, vz: 70, va: 4}); } })),
    mortar: (x, y) => { const K = BM.K.shellhe || BM.K.grenade, kind = BM.K.shellhe ? 'shellhe' : 'grenade'; for (let k = 0; k < 6; k++) { const a = Math.random() * 6.283, d = k ? 20 + Math.random() * 56 : 0, bx = Math.round(x + Math.cos(a) * d), by = Math.round(y + Math.sin(a) * d); later(1.6 + k * 0.55, () => { if (!ME || at(Math.floor(bx / TILE), Math.floor(by / TILE))) return; as(ME, () => { if (NET.role) NET.did('bo', [kind, bx, by]); }); blast(bx, by, K, kind, ME); }); } }});
  /** the build you picked for the outfit you wear. In a run more of the same counts at once, anything else from the next run on */
  function chSee() {
    if (window.TraitView && ui.space) { const pt = () => [(mouse.x) * VW4 - UX, (mouse.y) * VW4 - UY, camLeft() + mouse.x, camTop() + mouse.y];
      chView = window.TraitView.create(ui.space, {X: () => CH, back: () => screenEl.focus(), me: ME, at: (x, y) => [(x - camLeft()) * VW4 - UX, (y - camTop()) * VW4 - UY], mouse: pt, icon: (k, px) => ui.icon(k, px), snd: k => Snd.play(k, {vol: 0.8}), seen: w => !w.lugged && seeK(w.x, w.y) > 0, mix: {max: () => cf(ME, 'mix3') ? 3 : 2, have: k => ME.inv.count(k), make: L => { if (ME.down) return false; const M = window.Inv.MIX, use = L.map(k => Object.entries(M[k][2]).find(([i, n]) => ME.inv.count(i) >= n)); if (use.some(q => !q)) return false; return handWork(ME.x, ME.y, 1.6 / cv(ME).craftT, 'wrap', () => { const u2 = L.map(k => Object.entries(M[k][2]).find(([i, n]) => ME.inv.count(i) >= n)); if (u2.some(q => !q)) { Snd.play('uideny'); return; } for (const [i, n] of u2) { const it = [...ME.inv.all()].find(q => q.key === i); if (it && it.left !== undefined) { if (--it.left <= 0) ME.inv.lose(it); } else ME.inv.spend(i, n); } const it = window.Inv.make('mixsyringe'); it.mix = L.slice(); const left = ME.inv.add(it); if (left) dropItem(it); ME.inv.ver++; Snd.play('jab', {vol: 0.7}); pokeHud(); }); }}, hide: () => !CH.live() || !!(mm && mm.on) || !!(ends && ends.on) || !!(atlas && atlas.on) || gone() || !!sceneCam});
      for (const n of ['pointerdown', 'pointermove', 'pointerup']) addEventListener(n, e => { if (e.button !== 1 || e.pointerType !== 'mouse') return; if (e.buttons & 4) { if (screenEl.contains(e.target) && !(mm && mm.on) && !(ui && ui.open) && !(menu && menu.open) && !(con && con.on) && chView.down()) { e.preventDefault(); if (n === 'pointerdown') e.stopPropagation(); } } else if (chView.wheel) { e.preventDefault(); chView.up(); } }, true); screenEl.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault(); }, true); }
  }
  function chStep(dt) {
    if (!chView && !HOSTING && ui && screenEl) chSee();
    if (!TRT) return; if (TRT && window.TraitFx && CH.chips.length === 0 && !CH.made) { CH = chMake(); CH.made = true; }
    for (const w of folk) { if (w === ME || w.brain) continue; const s = w.look && w.look.ch || ''; if (w.chS !== s) { w.chS = s; w.ch = TRT.unpack(s); } }
    if (!HOSTING && (chT -= dt) <= 0) {
      chT = 0.5; const b = chForce ? TRT.unpack(chForce) : TRT.Purse.now(), s = TRT.pack(b), had = TRT.unpack(chTaken), more = b && had && b.a === had.a && had.n.every(id => b.n.includes(id)); if (!CH.live() || !had || more || chKit) chTaken = s; ME.ch = ME.undead ? null : TRT.unpack(chTaken); const t = ME.ch ? TRT.pack(ME.ch) : ''; if (ME.look && (ME.look.ch || '') !== t && !ME.undead) { ME.look = {...ME.look, ch: t}; ME.chS = t; }
      if (chKit && CH.live() && !ME.undead) { chKit = false; CH.step(0); as(ME, () => CH.gear(ME.inv)); ME.inv.ver++; }
      if (cf(ME, 'clean') || cf(ME, 'nospore')) for (const p of HP.PARTS) { const b = ME.body[p]; if (cf(ME, 'clean')) { b.germ = 0; if (b.inf < 0.34) b.inf = 0; } if (cf(ME, 'nospore')) b.spore = 0; } if (cf(ME, 'third') && ME.inv.second.length < 2) { ME.inv.second.push(null); ME.inv.ver++; } const c = [MOD.v.cost, cv(ME).cost, cf(ME, 'medcheap') ? 1 : 0].join(); if (c !== chCost) { chCost = c; modCosts(MOD.v.cost); }
    }
    CH.step(dt); if (atlas && !HOSTING) CH.share(atlas.ways, dt); if (chView && !HOSTING) chView.frame(dt);
  }
  function walkNoise(dt) {
    chStep(dt);
    if (climate && NET.role !== 'client' && !(mm && mm.covers && mm.first)) climate.step(dt);
    monsters = gv && gv.q && gv.art ? [...gv.art.ents()] : []; if (GM && GM.on && NET.role !== 'client' && !(mm && mm.covers && mm.first && !NET.role)) try { GM.step(dt); } catch (e) { NET.lastError = 'mode: ' + (e && e.stack || e); if (!GM.said) { GM.said = true; console.error(NET.lastError); } } if (gv && !HOSTING) gv.frame(dt);
    if (STD && STD.on && NET.role !== 'client') try { STD.step(dt); } catch (e) { NET.lastError = 'standard: ' + (e && e.stack || e); if (!STD.said) { STD.said = true; console.error(NET.lastError); } } if (bossV) bossV.frame(dt); if (stdV) { if (NET.role === 'server') { if (stdV.q) stdV.q.t += dt; } else { stdV.frame(dt); if (trade) trade.frame(dt); if (lobby) { lobby.frame(dt); if (lobby.on && NET.role !== 'client' && !alone1) lobby.state(null); } } if (stdV.q) gasStep(dt); }
    if ((heardT -= dt) > 0) return; heardT = 0.4; if (!horde.count) return; for (const w of folk) { w.seen = seenFrom(w); if (w.hid || w.lugged || w.down || w.team === 1) continue; const v = Math.hypot(w.vx, w.vy); if (v < 20) continue; let r = v > 95 ? 135 : v > 45 ? 58 : 34; if (wetAt(w.x, w.y)) r += 40; if (roofIn && roofIn[Math.floor(w.y / TILE) * MW + Math.floor(w.x / TILE)]) r *= 0.7; noiseAt(w, w.x, w.y, r * CH.noise(w), 8); }
    for (const p of works.list) if (p.k === 'decoy' && p.st === 'on') noiseAt(p, p.x, p.y, 420, 10);
  }
  /** the gas gets everybody who stands in it, each on the computer that runs him; a mask keeps most of it out */
  let gasBit = 0; function gasStep(dt) {
    if ((gasBit += dt) < 0.5) return; const d = gasBit, q = stdV.q; gasBit = 0; for (const w of folk.slice()) { if (!NET.owned(w) || w.hid || w.safeT > 0 || w.down && w.down.dead) continue; const b = window.Standard.burnOf(stdV.gas(w.x, w.y), q.day, q.hard); w.inGas = b > 0; if (!b) continue; const k = b * d * (filtered(w) ? 0.22 : 1) * (w.brain ? 0.6 : 1) * cv(w).gasHurt; as(w, () => { w.vit.hp = Math.max(0, w.vit.hp - k); if (w === ME && (w.coughT = (w.coughT || 0) - d) <= 0) { w.coughT = 3 + Math.random() * 3; if (!filtered(w)) { pokeHud(); Snd.play('sporedrift', {vol: 0.35, rate: 0.8}); } } if (w.vit.hp <= 0) die('gas'); }); }
  }
  /** from how far off they can make him out: how light it is where he stands, his own lamp, the weather, on his feet or not */
  function seenFrom(w) {
    if (MOD.on('over') && inGreen(w)) return 34;
    let r = 70 + 190 * Math.min(1, litAt(w.x, w.y, true)); if (lightMode !== 'day' && lampOn(w)) r = Math.max(r, 235); for (const q of sky.on) { const K = window.Weather.KINDS[q.k]; if (K && K.see && q.amt > 0.3) r = Math.min(r, K.see * 1.5); } if (w.down) r *= 0.6; else if (Math.hypot(w.vx, w.vy) > 95) r *= 1.15; return CH.seen(w, r);
  }
  const clearHorde = () => { kans.clear(); tikis.clear(); cracks.clear(); horde.clear(); rag.clear(); newGround(); fx.clear(); resetStains(); gore.field.clear(); }, clearBuilt = () => { if (NET.role === 'server') NET.tell('wc'); for (const p of works.list.slice()) works._gone(p); for (const d of doors.doors.slice()) if (d.built) doors.remove(d); };
  /** everything that isn't you, the map or something built: everybody of every team, bodies, things on the ground, bombs, fire, smoke, blood */
  function clearAll() {
    as(ME, () => putDownBody(false)); for (const q of squads.values()) q.clear(); dropMate(); for (const w of folk.slice()) if (w !== ME && !(w.net && !w.net.foe)) removePerson(w);
    clearHorde(); gore.clear(); fireOut(); boom.clear(); bullets.clear(); casings.clear(); hb.clear(); items.length = lives.length = slashes.length = ghosts.length = 0; ME.fire = 0; ME.foe = null; pokeHud();
  }
  const armouredTiki = () => { const a = Math.random() * 6.283, i = horde.spawnAt(...openPoint(pl.x, pl.y, pl.x + Math.cos(a) * 90, pl.y + Math.sin(a) * 70, 8)); if (i >= 0) { horde.arm[i] = 1; horde.uid[i] && tikiKit.delete(horde.uid[i]); } return i >= 0; };
  const dressGun = n => { const h = pl.inv.hand; if (!gunOf(h)) return; for (const s of AC.SLOTS) AC.off(h, s); if (n) AC.dress(h, n); pl.inv.ver++; Snd.play('uiplace', {vol: 1}); pokeHud(); };
  const mateDoes = m => { mateMode = m; if (mate) { mate.goal = null; mate.goalT = 0; } }, setDetail = m => { glMode = m; glRes = m === 'half' ? 0.5 : 1; lowT = highT = 0; syncToggles(); };
  const blastMe = () => { ragdollPlayer(pl.x + (Math.random() - 0.5) * 6, pl.y + 6, 1.8, 260); gore.mist(pl.x, pl.y, 10, 0.6); fx.emit('bump', pl.x, pl.y, {count: [10, 14]}); };
  const toStart = () => { [pl.x, pl.y] = MAP.starts ? farStart() : [MAP.spawn[0] * TILE + 8, MAP.spawn[1] * TILE + 8]; pl.vx = pl.vy = 0; pl.state = 'idle'; pl.shove = null; };

  let booted = false, lastTab = -1e9, lmbDown = false;
  function boot() {
    if (booted) return;
    booted = true;
    WALLS = makeWallArt(); TORCH = makeTorch(); GLOW = makeGlow(); SH_P = shadowSprite(18, 6, .4); SH_I = shadowSprite(10, 4, .35);
    canvas = $('view'); canvas.classList.add('flat'); screenEl = $('screen');
    canvas.width = VW + 2; canvas.height = VH + 2; ctx = canvas.getContext('2d'); ctx.imageSmoothingEnabled = false;
    topCanvas = document.createElement('canvas'); topCanvas.className = 'layer flat'; topCanvas.width = VW + 2; topCanvas.height = VH + 2;
    canvas.after(topCanvas); tctx = topCanvas.getContext('2d'); tctx.imageSmoothingEnabled = false;
    roofCanvas = document.createElement('canvas'); roofCanvas.className = 'layer roof flat'; roofCanvas.hidden = true; canvas.after(roofCanvas);
    light.canvas.className = 'layer light flat'; light.canvas.hidden = true; canvas.after(light.canvas);   // multiplies the ground, under the sprites
    light.darkMask = true;
    grainCanvas = document.createElement('canvas'); grainCanvas.className = 'layer grain flat'; grainCanvas.hidden = true;
    grainCanvas.width = VW + 2; grainCanvas.height = VH + 2; gctx = grainCanvas.getContext('2d');
    topCanvas.before(grainCanvas);                              // over the sprites, under fire and the HUD bits
    skyCanvas = document.createElement('canvas'); skyCanvas.className = 'layer sky flat'; skyCanvas.hidden = true; skyCanvas.width = VW + 2; skyCanvas.height = VH + 2; skyG = skyCanvas.getContext('2d'); skyG.imageSmoothingEnabled = false; topCanvas.before(skyCanvas);          // weather: over everybody, under fire and the HUD bits
    supEl = document.createElement('div'); supEl.className = 'sup'; supEl.hidden = true; topCanvas.after(supEl);
    adsEl = document.createElement('div'); adsEl.className = 'adsvig'; adsEl.hidden = true; topCanvas.after(adsEl);
    miniCanvas = $('mini'); miniCtx = miniCanvas.getContext('2d');
    hud = {how: $('hudHow'), state: $('hudState'), bar: $('hudBar'), armor: $('hudArmor'), stats: $('hudStats')};
    startingLoadout();
    atlas = window.Atlas.create(screenEl, {me: () => { if (Math.hypot(ME.vx, ME.vy) > 8) ME.mapA = Math.atan2(ME.vy, ME.vx); return {x: ME.x, y: ME.y, a: ME.mapA || 0}; }, view: VIEW, more: () => CH.ways, over: (g, X, Y, z, w, h) => { const t = stdV && stdV.map(g, X, Y, z, w, h) || ''; g.font = '400 13px Silkscreen,monospace'; for (const [x, y, c, n, r] of CH.onMap()) { const px = X + x / TILE * z, py = Y + y / TILE * z; g.fillStyle = c; g.strokeStyle = '#fff8e6'; g.lineWidth = 1.5; g.beginPath(); g.arc(px, py, r, 0, 7); g.fill(); g.stroke(); if (n) { g.fillStyle = '#16324a'; g.textAlign = 'center'; g.fillText(n, px, py - 13); } } if (gv && gv.q) { for (const [x, y, r, c, n] of gv.q.marks || []) { g.fillStyle = g.strokeStyle = c; g.lineWidth = 3; g.beginPath(); g.arc(X + x / TILE * z, Y + y / TILE * z, Math.max(6, r / TILE * z), 0, 7); g.stroke(); void n; } g.font = '400 13px Silkscreen,monospace'; for (const [x, y, n] of gv.q.mates || []) { g.fillStyle = '#1c6a9c'; g.beginPath(); g.arc(X + x / TILE * z, Y + y / TILE * z, 6, 0, 7); g.fill(); g.fillText(n, X + x / TILE * z, Y + y / TILE * z - 14); } } return t; }, left: () => camLeft(), top: () => camTop(), opened: () => { mouse.inside = false; gun.trig = false; gun.ads = false; lmbDown = false; if (pl.use) cancelUse(); }, closed: () => screenEl.focus(), typing: () => keys.clear(), snd: k => Snd.play(k === 'uiclick' ? 'uitick' : k, {vol: 0.6})});
    loadMap('arena');
    layout();
    /* (clothes and packs only have to have arrived: unpacked, all of them together are 250 MB. The browser does that when one is put on) */ const sheets = [...PCS.flatMap(p => [p.head, p.torso, p.legs]), ...Object.values(PACKI).flatMap(p => [p.behind, p.front])];
    Promise.all([...sheets.map(im => im.decode && !im.complete ? new Promise(r => { im.onload = im.onerror = r; }) : null), ...[SURV, ITEMG, ...ZOMB, PARTS, TKIMG, TKPARTS, RING, BAR, SUV, ZUV, ...(PROPS1 ? [PROPG = img(PROPS1.img)] : [])].map(im => im.decode ? im.decode().catch(() => {}) : Promise.resolve())]).then(() => {
      try { SIL.surv = silhouettes(SURV, 0); SIL.zomb = silhouettes(ZOMB[0], 0); for (const im of [ZUV, SUV, ...ZOMB]) pixelsOf(im); standAll(PCS.flatMap(p => [p.head, p.torso, p.legs])); } catch (e) { /* no pixel access: paint anywhere */ }
      initGL();
    });
    new ResizeObserver(layout).observe(screenEl.parentElement);
    document.addEventListener('fullscreenchange', layout);

    $('armorPick').innerHTML = '<span style="color:var(--mute);font-size:15px;align-self:center;margin-right:4px">Drop a set at your feet:</span>' + S.pieces.map((a, i) => `<button data-set="${a.id}">${i === 9 ? 0 : i + 1} · ${a.name.replace(/[&<>"']/g, '')}</button>`).join('');
    $('armorPick').addEventListener('click', e => { const b = e.target.closest('[data-set]'); if (b) { spawnSet(b.dataset.set); screenEl.focus(); } });
    ui = window.InvUI.create({
      inv: () => pl.inv, screen: screenEl, icons: S.items, setName: id => S.pieces[SET_INDEX[id]].name, look: () => plSheet, lookVer: () => plSheetN, sw: S.w, sh: S.h,
      nearby: nearbyItems, loot: lootList, target: () => target, pickUp, drop: it => dropItem(it), throwOne: (it) => throwItem(it, 0.55),
      planning: () => !!plan, lugging: () => !!pl.lug, eyewear: () => { const F = faceOf(pl); return F && F.toggle ? (F.cell ? (faceOn(pl) ? 'SWITCH OFF' : 'SWITCH ON') : faceOn(pl) ? 'LIFT UP' : 'PUT DOWN') : ''; },
      throwCharge: () => pl.throwT >= THROW_TAP && (pl.inv.hand || pl.lug) ? throwCharge() : -1,
      radio: it => switchRadio(it), piling: () => !!pile, many: () => !pile && pileHere().length > 1, use: place => startUse(place), usingHeld: () => !!(pl.use && pl.use.held), usable, using: () => pl.use && {it: pl.use.it, t: Math.min(1, pl.use.t / pl.use.dur), ing: pl.use.U.ing},
      stamina: () => ({k: melee.m.st / melee.ST.max, held: !!meleeOf(pl.inv.hand), deny: melee.m.denyT > 0, heavy: meleeOf(pl.inv.hand) ? meleeOf(pl.inv.hand).heavy.cost / melee.ST.max : 0, parry: melee.parryState()}),
      snd: uiSound, shoveReady: () => 1 - pl.shoveCd / SHOVE.cd,
      cancelUse: () => cancelUse(), mixer: () => cf(ME, 'mix') && chView ? () => chView.mixer.open() : null, apart: it => takeApart(it), mend: it => kitMend(it), wash: place => startWash(place), vitals: () => pl.vit, body: () => pl.body, idle: () => performance.now() / 1000 - pl.hudT, poke: pokeHud,
      playerScreen: () => { const r = screenRect(); return [r.left + (plDraw.x - (cam.x - VW / 2)) * scale, r.top + (plDraw.y - 14 - (cam.y - VH / 2)) * scale]; },
      drawHeld: (g, col, face, sx, sy, k) => { const h = heldPose(col, face); if (h && ITEMG.complete) { g.drawImage(ITEMG, h.u, h.row * GC, GC, GC, sx + h.x * k, sy + h.y * k, GC * k, GC * k); return h.behind ? -1 : 1; } return 0; },
      heldPose: (col, face) => heldPose(col, face, true), itemsImg: ITEMG, cell: GC,
      toScreen: (x, y) => { const r = screenRect(); return [r.left + (x - (cam.x - VW / 2)) * scale, r.top + (y - (cam.y - VH / 2)) * scale]; },
      focusGame: () => screenEl.focus(),
    });
    menu = ui.menu = window.HealthUI.create({craft: craftApi(), ui, who: () => pl, inv: () => pl.inv, snd: uiSound, bpm: heartRate, inReach: w => reachOf(w, REACH + 8), build: {may: k => cf(ME, k), food: () => pl.vit.food, last: () => plan && !BD.DEFS[plan.key].prop && plan.key || lastBuilt, pick: k => { menu.close(true); plan = {key: k, up: false, a: 0, turned: false}; lastBuilt = k; pokeHud(); screenEl.focus(); }, pic: k => { const d = BD.DEFS[k], W = workArt(); if (d.isDoor) return DOOR_ART.makeshift[0]; if (!W) return null; const a = W.at[typeof d.art === 'string' ? d.art : d.art.set], c = document.createElement('canvas'); c.width = a[2]; c.height = a[3]; const g = c.getContext('2d'); if (d.wire) { c.width = 44; c.height = 16; for (const x of [2, 42 - a[2]]) g.drawImage(W.canvas, a[0], a[1], a[2], a[3], x, 3, a[2], a[3]); g.fillStyle = d.bomb ? '#a8acb0' : '#c4b07e'; for (let x = 6; x < 38; x++) g.fillRect(x, 7 + (Math.sin((x - 6) / 32 * Math.PI) * 2 | 0), 1, 1); return c; } g.drawImage(W.canvas, a[0], a[1], a[2], a[3], 0, 0, a[2], a[3]); return c; }}, canSearch: w => helpless(w) && reachOf(w, REACH + 8), search: searchBody, drop: it => dropItem(it), figure: {look: bareLook, img: SURV, w: S.w, h: S.h, map: REF.surv[0], codes: CUT_CODES}, respawn, focusGame: () => screenEl.focus(),
      heal: (place, part, who) => startUse(place, false, part, who || null), hands: (what, part, who) => startHands(what, part, who || null), wash: (place, who) => startWash(place, who || null), blunt: () => bluntOn()});
    makeTalk(); makeChat(); if (window.Ambience && !HOSTING) ambient = window.Ambience.create({snd: SND, near: decorNear, me: () => watching() || ME, roofed: (x, y) => !!roofIn && !!roofIn[Math.floor(y / TILE) * MW + Math.floor(x / TILE)], day: () => lightMode === 'day', wind: () => sky.on.some(q => q.want > 0.1), lit: lampLit, many: () => !least}); doorUI = window.DoorUI.create({ui, snd: uiSound, pick: id => doorDo(id, doorBy || doorUI.st.door)});
    if (window.Optics) optic = window.Optics.create(screenEl, screenEl.querySelector('.hud'));
    senses = window.Senses.create(screenEl, screenEl.querySelector('.hud'));
    horde.armBits = (1 << PBIT.armL) | (1 << PBIT.armR);
    if (window.PropView) window.PropView.create($('propShelf'));
    document.querySelectorAll('[data-face]').forEach(b => b.addEventListener('click', () => { wearFace(b.dataset.face); screenEl.focus(); }));
    for (const [id, f] of [['kitBtn', buildKit], ['fortBtn', fenceIn], ['trapsBtn', everyTrap], ['storeBtn', putChest], ['unbuildBtn', clearBuilt]]) $(id).addEventListener('click', () => { f(); screenEl.focus(); });
    $('menuBtn').addEventListener('click', () => { menu.tabDown(); menu.tabUp(); screenEl.focus(); });
    $('healthBtn').addEventListener('click', () => { if (menu.mode === 'health') menu.close(); else if (!menu.dead) menu.openHealth(); screenEl.focus(); });
    $('atkBtn').addEventListener('click', () => { horde.attacks = !horde.attacks; syncToggles(); screenEl.focus(); });
    document.querySelectorAll('[data-body]').forEach(b => b.addEventListener('click', () => { bodyTest(b.dataset.body); screenEl.focus(); }));
    document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { setMode(b.dataset.mode); screenEl.focus(); }));
    $('tikiArm').addEventListener('click', () => { armouredTiki(); screenEl.focus(); });
    document.querySelectorAll('[data-spawn]').forEach(b => b.addEventListener('click', () => { horde.spawn(+b.dataset.spawn, pl.x, pl.y, 260); }));
    $('clearBtn').addEventListener('click', clearHorde);
    document.querySelectorAll('[data-stain]').forEach(b => b.addEventListener('click', () => stainDemo(b.dataset.stain)));
    document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => { view[b.dataset.view] = !view[b.dataset.view]; syncToggles(); }));
    $('sepBtn').addEventListener('click', () => { horde.separation = !horde.separation; syncToggles(); });
    $('walkBtn').addEventListener('click', () => { horde.active = !horde.active; syncToggles(); });
    $('behBtn').addEventListener('click', () => { horde.behaviours = !horde.behaviours; syncToggles(); });
    $('avoidBtn').addEventListener('click', () => { horde.avoidance = !horde.avoidance; syncToggles(); });
    $('sprintBtn').addEventListener('click', () => { horde.sprinters = !horde.sprinters; syncToggles(); });
    $('ragBtn').addEventListener('click', () => { opts.ragdolls = !opts.ragdolls; syncToggles(); });
    $('liveBtn').addEventListener('click', () => { horde.lively = !horde.lively; syncToggles(); });
    $('rendBtn').addEventListener('click', () => { if (glr) { renderer = renderer === 'webgl' ? 'canvas' : 'webgl'; syncToggles(); } });
    $('detailBtn').addEventListener('click', () => { glMode = glMode === 'auto' ? 'full' : glMode === 'full' ? 'half' : 'auto'; glRes = glMode === 'half' ? 0.5 : 1; lowT = highT = 0; syncToggles(); });
    $('fsBtn').addEventListener('click', () => {
      const w = screenEl.parentElement;
      try { if (document.fullscreenElement) document.exitFullscreen(); else w.requestFullscreen().catch(() => {}); } catch (e) { /* not allowed here */ }
      screenEl.focus();
    });
    $('invBtn').addEventListener('click', () => { if (menu.dead) return; if (ui.invOpen) ui.close(); else ui.openPanel(); if (!ui.open) screenEl.focus(); });
    fill();
    const LM = Object.keys(LIGHT_MODES);
    $('lightBtn').addEventListener('click', () => { setLightMode(LM[(LM.indexOf(lightMode) + 1) % LM.length]); screenEl.focus(); });
    setLightMode(lightMode);                        // lamps and flashes show by day too
    const PARTS_HURT = ['head', 'torso', 'armL', 'armR', 'legL', 'legR'];
    $('woundBtn').addEventListener('click', () => { woundPlayer(PARTS_HURT[(Math.random() * PARTS_HURT.length) | 0]); screenEl.focus(); });
    $('fallBtn').addEventListener('click', () => { const a = Math.random() * Math.PI * 2; ragdollPlayer(pl.x + Math.cos(a) * 10, pl.y + Math.sin(a) * 10 - 8, 1.1); screenEl.focus(); });
    $('shotsBtn').addEventListener('click', () => { shotsNearMe(); screenEl.focus(); });
    $('shootMeBtn').addEventListener('click', () => { shootAtMe(); screenEl.focus(); });
    $('summonBtn').addEventListener('click', () => { summonZombie(); screenEl.focus(); });
    const syncSound = () => { $('soundBtn').textContent = 'Sound: ' + (sndUserMuted ? 'off' : 'on') + ' (U)'; $('soundBtn').setAttribute('aria-pressed', String(!sndUserMuted)); };
    $('soundBtn').addEventListener('click', () => {
      sndUserMuted = !sndUserMuted; Snd.unlock(); Snd.setMuted(sndUserMuted); syncSound();
      try { localStorage.setItem('tikiSound', sndUserMuted ? 'off' : 'on'); } catch (e) { /* storage may be off */ }
      screenEl.focus();
    });
    // how loud: the same slider in three places (by the Sound button, in the window of its own, and in the game while the Tab menu is open)
    const volBox = document.querySelector('.tools .vol').cloneNode(true); volBox.hidden = true; screenEl.appendChild(volBox); const vols = [...document.querySelectorAll('[data-vol]')];
    setVolume = v => { SND.setVolume(v); for (const i of vols) { i.value = SND.level; const o = i.parentNode.querySelector('output'); if (o) o.textContent = String(SND.level); } try { localStorage.setItem('tikiVolume', String(SND.level)); } catch (e) { /* storage may be off */ } };
    for (const i of vols) { i.addEventListener('input', () => { Snd.unlock(); setVolume(+i.value); if (sndUserMuted && SND.level > 0) $('soundBtn').click(); }); i.addEventListener('change', () => { Snd.play('uitick', {vol: 0.8}); if (screenEl.contains(i)) screenEl.focus(); }); for (const k of ['pointerdown', 'pointermove', 'pointerup', 'keydown', 'click', 'wheel']) if (i.parentNode === volBox) i.parentNode.addEventListener(k, e => e.stopPropagation()); }
    // voice chat: its settings are in the corner of the game, opened from the page, the window's own bar or beside the volume in the Tab menu
    const vcBtn = document.createElement('button'), vcBox = document.createElement('div'); vcBtn.type = 'button'; vcBtn.className = 'vc-open'; vcBtn.textContent = 'Voice chat'; vcBtn.hidden = true; const muBtn = document.createElement('button'); muBtn.type = 'button'; muBtn.className = 'vc-open'; muBtn.hidden = true; vcBox.className = 'vc-box'; vcBox.hidden = true; screenEl.append(vcBox, vcBtn, muBtn);
    const muShow = () => { muBtn.hidden = vcBtn.hidden || voice.state !== 'on'; muBtn.textContent = voice.set.mute ? 'Muted' : 'Mute'; muBtn.setAttribute('aria-pressed', String(!!voice.set.mute)); if (!muBtn.hidden) muBtn.style.left = vcBtn.offsetLeft + vcBtn.offsetWidth + 6 + 'px'; };
    if (voice) { voiceBox = window.Voice.panel(voice, vcBox, () => screenEl.focus()); voiceBox.also = muShow; muBtn.addEventListener('pointerdown', e => e.stopPropagation()); muBtn.addEventListener('click', e => { e.stopPropagation(); voice.mute(); screenEl.focus(); }); vcBtn.addEventListener('pointerdown', e => e.stopPropagation()); vcBtn.addEventListener('click', e => { e.stopPropagation(); voiceBox.toggle(); }); for (const id of ['vcPage']) $(id).addEventListener('click', () => { voiceBox.toggle(true); screenEl.scrollIntoView({block: 'nearest'}); }); const wake = () => voice.wake(); addEventListener('pointerdown', wake, {once: true}); addEventListener('keydown', wake, {once: true}); }
    showVol = on => { if (volBox.hidden === on) { volBox.hidden = !on; vcBtn.hidden = !on || !voice; if (on) vcBtn.style.left = volBox.offsetLeft + volBox.offsetWidth + 6 + 'px'; if (voice) muShow(); } }; { let v = 100; try { const q = localStorage.getItem('tikiVolume'); if (q !== null && isFinite(+q)) v = +q; } catch (e) { /* storage may be off */ } setVolume(v); }
    syncSound(); Snd.setMuted(sndUserMuted);
    const foeText = () => { $('foeLevel').textContent = 'Skill: ' + brains.levelName; };
    for (const [id, f] of [['foe1', () => brains.spawn(1)], ['foe2', () => brains.spawn(2)], ['foe5', () => brains.spawn(5)], ['foeGone', () => brains.clear()], ['foeLevel', () => { brains.level = (brains.level + 1) % 3; foeText(); }]]) $(id).addEventListener('click', () => { f(); screenEl.focus(); });
    for (const [id, f] of [['mateAdd', () => addMate(true)], ['mateBtn', hurtMate], ['mateKO', () => { if (mate && mate.down && mate.down.dead) addMate(true); knockOut(); }], ['mateKill', () => { if (addMate()) killMate(); }], ['mateGone', dropMate], ['mateWalk', () => { mateMode = {stand: 'follow', follow: 'wander', wander: 'stand'}[mateMode]; $('mateWalk').textContent = {stand: 'He stands still', follow: 'He follows you', wander: 'He walks about'}[mateMode]; if (mate) { mate.goal = null; mate.goalT = 0; } }]]) $(id).addEventListener('click', () => { f(); screenEl.focus(); });
    { const swap = f => { const h = pl.inv.hand; if (gunOf(h)) { for (const s of AC.SLOTS) AC.off(h, s); f(h); pl.inv.ver++; Snd.play('uiplace', {vol: 1}); pokeHud(); } screenEl.focus(); }; $('attAll').addEventListener('click', () => swap(h => AC.dress(h, 5))); $('attNone').addEventListener('click', () => swap(() => {})); }
    document.querySelectorAll('[data-gun]').forEach(b => b.addEventListener('click', () => { giveGun(b.dataset.gun); screenEl.focus(); }));
    const modBtn = (id, k) => { const b = $(id); b.setAttribute('aria-pressed', gunMods[k]); b.addEventListener('click', () => { gunMods[k] = !gunMods[k]; b.setAttribute('aria-pressed', gunMods[k]); screenEl.focus(); }); };
    modBtn('pierceBtn', 'pierce'); modBtn('wallBtn', 'wall');
    $('blastMeBtn').addEventListener('click', () => { blastMe(); screenEl.focus(); });
    document.querySelectorAll('[data-click]').forEach(b => b.addEventListener('click', () => { opts.click = b.dataset.click; document.querySelectorAll('[data-click]').forEach(x => x.setAttribute('aria-pressed', x === b)); screenEl.focus(); }));
    $('resetBtn').addEventListener('click', toStart);

    const KB = window.Keys, onKey = e => {
      const k = e.act || KB.press(e), own = e.act ? '' : KB.id(e), key0 = !k || k === own ? own : '';          // k: what the key is there for (keys.js), key0: the key itself if it has nothing to do in the game: the console's own binds
      const inGame = document.activeElement === screenEl || document.fullscreenElement || !!(menu && menu.dead) && document.activeElement === document.body;
      if (e.ctrlKey && !KB.uses('control') || e.metaKey || e.altKey && !KB.uses('alt')) return; if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !screenEl.contains(e.target)) { if (k !== 'f2') return; }
      if ((e.ctrlKey || e.altKey) && inGame && !(e.target && e.target.tagName === 'INPUT')) e.preventDefault();
      if (con && (k === 'con' || k === 'f2') && !(e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName))) { e.preventDefault(); if (!e.repeat) con.toggle(); return; }
      if (k === 'chat' && chat && (inGame || ui.open && !(e.target && /^(INPUT|BUTTON)$/.test(e.target.tagName) && ui.open && !inGame) && !(menu && menu.open))) { e.preventDefault(); if (!e.repeat) { if (ui.open) ui.close(); if (atlas.on) atlas.close(); chat.open(); } return; }
      if (k === 'e' && gone() && canRise()) { if (!e.repeat) NET.toServer(['ris']); return; }
      if (gv && (gv.q || gv.scene && gv.scene.on) && !(mm && mm.on) && !(e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) && !e.repeat && gv.key(k, true)) { e.preventDefault(); return; }
      if (alone1 && lobbyOn()) return; if (lobbyOn() && !(mm && mm.on) && !/^(b|u|escape|f11)$/.test(k)) return;
      if (k === 'tab' && fly) { e.preventDefault(); return; }
      if (k === 'tab' && (inGame || ui.open)) {
        e.preventDefault();
        const t = performance.now();
        if (e.repeat || t - lastTab < 180) return;       // holding Tab doesn't flicker the panel
        lastTab = t; if (atlas.on) atlas.close(); menu.tabDown(); pokeHud(); return;
      }
      if (fly && menu.dead && inGame && k === 'f') { if (!e.repeat) setFly(false); return; }
      if (fly && inGame) {                                 // flying about: the body stays where it is
        if (k === 'escape') { setFly(false); return; } if (/^arrow| /.test(k)) e.preventDefault(); if (['w', 'a', 's', 'd', 'shift', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) keys.add(k);
        else if (key0 && binds[key0] && BINDABLE.includes(key0) && !e.repeat) con.run(binds[key0]); else if (k === 'u' && !e.repeat) $('soundBtn').click(); return;
      }
      if (menu.dead) { if (inGame && ends && ends.on && (k === ' ' || k === 'f')) { e.preventDefault(); return; } if (inGame && k === ' ') { e.preventDefault(); if (!e.repeat) watchNext(1); return; } if (inGame && k === 'f') { if (!e.repeat) setFly(!fly); return; } if (inGame && !['escape', 'u', 'm', 'b'].includes(k)) return; }
      if (trade && trade.on && trade.key(k)) { e.preventDefault(); return; }
      if (k === 'escape' && ui.open) { ui.escape(); return; }
      if (ui.open && ui.key(ui.map && ui.map.on && !e.act ? k === 'm' ? k : own !== 'm' && /^[a-z0-9]$/.test(own) ? own : k : k === 'chat' ? own : k, e)) return;
      if (pile && k === 'escape') { closePile(); return; }
      if (doorUI.on && /^[1-4]$/.test(k)) { doorUI.number(+k); return; }
      if (doorUI.on && k === 'escape') { doorUI.close(); return; }
      if (k === 'c' && inGame && !e.repeat) { if (pl.lug) { putDownBody(); return; } const w = hovered(); if (w && helpless(w)) { pickUpBody(w); return; } }
      if (pl.lug && inGame && ['q', 'r', 'f', 'v', 'h', 'g'].includes(k)) return;
      if (k === 'e' && inGame && ME.choke && ME.choke.k.got === ME) { if (!e.repeat) { if (NET.role === 'client') NET.zed(() => tikis.mash(ME)); else tikis.mash(ME); } return; }
      if ((k === 'e' || k === 'f') && inGame && !e.repeat) { const w = hovered(); if (w && (k === 'e' || helpless(w))) { if (k === 'e') { const s = !helpless(w) && strange(w); if (s && s[1]) tradeOpen(w); else menu.openHealth(w); } else searchBody(w); pokeHud(); return; } }
      if (k === 'e' && inGame && !e.repeat) { if (pl.shove && pl.shove.kick) { pl.shove.again = true; return; } if (pile) { closePile(); return; } const many = target && !pl.down && pileHere().length > 1 && !(doorBy && Math.hypot(doorBy.cx - camLeft() - mouse.x, doorBy.cy - camTop() - mouse.y) < Math.hypot(target.x - camLeft() - mouse.x, target.y - camTop() - mouse.y)); if (many) { eHold = null; openPile(); } else if (doorBy && !pl.down) eHold = {t: 0, d: doorBy, item: target}; else if (target) pickUp(target); pokeHud(); return; }
      if (k === 'q' && inGame) { if (!e.repeat) startShove(); return; } if (k === 'z' && inGame) { if (!e.repeat) swapHands(); return; }
      if (k === 'i' && inGame && !e.repeat) { ui.openPanel(); pokeHud(); return; } if (k === 'k' && inGame && !e.repeat) { openCraft(null); return; }
      if (k === 'm' && inGame) { if (!e.repeat && !fly) { if (pl.throwT >= 0) pl.throwT = -1; atlas.open(); } return; }
      if (k === 't' && inGame) { if (!e.repeat) startThrow(); return; }
      if (inGame && con && key0 && binds[key0] && BINDABLE.includes(key0)) { if (!e.repeat) con.run(binds[key0]); return; }
      if ((k === 'lmb' || k === 'rmb') && inGame) { if (!e.repeat) { KB.hold(k, true); pointDown({pointerType: 'mouse', target: screenEl, clientX: lastPt[0], clientY: lastPt[1], button: k === 'lmb' ? 0 : 2, buttons: KB.buttons(lastBtn), preventDefault() {}}); } e.preventDefault(); return; }
      if (k === 'b' && inGame && voice && (voice.set.mode === 'hold' || voice.state === 'on')) { if (voice.set.mode === 'hold') voice.press(true); else if (!e.repeat) voice.mute(); return; }
      if (k === 'j' && inGame) { if (!e.repeat && pl === ME) { const it = [...ME.inv.all()].find(q => q.key === 'comms'); if (it) switchRadio(it); } return; }
      if (k === 'x' && inGame && faceOf(pl) && faceOf(pl).toggle) { if (!e.repeat) toggleFace(); return; }
      if (k === 'r' && inGame && plan && (hammerIn(pl.inv.hand) || BD.DEFS[plan.key].prop || BD.DEFS[plan.key].kit)) { turnPlan(); return; }
      if (k === 'escape' && plan) { plan = null; Snd.play('uiclose', {vol: 0.7}); return; }
      if (k === 'r' && inGame && gunOf(pl.inv.hand)) { if (!e.repeat) { gun.rDown = true; gun.rT = 0; } return; }
      if (k === 'f' && inGame && gunOf(pl.inv.hand)) { if (!e.repeat) gun.fDown = true; return; }
      if (k === 'h' && inGame && gunOf(pl.inv.hand)) { if (!e.repeat) toggleRail(); return; }
      if (k === 'v' && inGame && gunOf(pl.inv.hand)) { if (!e.repeat) switchMode(); return; }
      if (k === 'u' && !e.repeat) { $('soundBtn').click(); return; }
      if (k === 'g' && inGame && gunOf(pl.inv.hand)) { if (!e.repeat && !pl.down) { menu.openGun(pl.inv.hand); pokeHud(); } return; }
      if (k === 'escape' && mm && !e.repeat && !(con && con.on)) { mm.open(); return; }
      if (k.startsWith('arrow') || k === ' ') { if (!inGame && !ui.open) return; e.preventDefault(); }
      if (['w', 'a', 's', 'd', 'shift', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) keys.add(k);
    }; let lastPt = [0, 0], lastBtn = 0, pointDown = () => {}, pointUp = () => {}; addEventListener('keydown', onKey);
    const offKey = e => { if (gv && gv.q && gv.key(e.act || KB.of(e), false)) { /* let go of it */ }
      const k = e.act || KB.lift(e); keys.delete(k); if (k === 'lmb' || k === 'rmb') { KB.hold(k, false); pointUp({pointerType: 'mouse', button: k === 'lmb' ? 0 : 2, buttons: KB.buttons(lastBtn)}); } if (k === 'b' && voice) voice.press(false); if (k === 'e') doorKeyUp(); if (k === ' ' && menu && menu.craft) menu.craft.keyUp(k); if (k === 't') releaseThrow(); if (k === 'tab') menu.tabUp();
      if (k === 'f' && gun.fDown) { gun.fDown = false; if (!gun.rDown && gun.act && gun.act.kind === 'check') endCheck(); }
      if (k === 'r' && gun.rDown) {                 // R: a tap reloads, a hold checks the magazine (let go to stop)
        gun.rDown = false;
        if (gun.act && gun.act.kind === 'check') { if (!gun.fDown) endCheck(); }
        else if (gun.rT < (gunOf(pl.inv.hand) || {checkHold: 0.25}).checkHold) startReload();
      }
    }; addEventListener('keyup', offKey);
    // a mouse button that has a key's work to do
    const btnAct = e => { const a = KB.at('mouse' + e.button); return a && a !== 'lmb' && a !== 'rmb' && (e.button > 2 || screenEl.contains(e.target) && !(ui && ui.owns(e.target))) ? a : ''; }, btnKey = (e, act) => ({act, key: '', code: '', repeat: false, target: screenEl, preventDefault: () => e.preventDefault()}), btnDown = new Map();
    const btnStep = e => {          // (what changed since the last time: a second button held with the first only shows up as a move)
      if (e.pointerType !== 'mouse') return; const was = lastBtn, is = lastBtn = e.buttons; if (was === is) return;
      for (const [bit, button] of [[1, 0], [4, 1], [2, 2], [8, 3], [16, 4]]) { if (!((was ^ is) & bit)) continue; const q = {button, target: e.target, preventDefault: () => e.preventDefault()};
        if (is & bit) { const a = btnAct(q); if (!a || mm && mm.on || con && con.on || !screenEl.contains(e.target)) continue; screenEl.focus(); Snd.unlock(); btnDown.set(button, a); onKey(btnKey(q, a)); } else { const a = btnDown.get(button); if (a) { btnDown.delete(button); offKey(btnKey(q, a)); } } }
    }; for (const t of ['pointerdown', 'pointermove', 'pointerup']) addEventListener(t, btnStep, true); for (const t of ['mousedown', 'mouseup']) addEventListener(t, e => { if (e.button > 2 && screenEl.contains(e.target)) e.preventDefault(); });
    letGo = () => { keys.clear(); KB.release(); btnDown.clear(); eHold = null; doorUI.close(); pl.throwT = -1; lmbDown = false; cancelUse(); if (pl.nade) putBack(); bombPress = rmbDown = false; meleePress = mL = mR = false; melee.m.L = melee.m.R = false; gun.trig = false; gun.ads = false; gun.rDown = false; gun.fDown = false; endCheck(); };                 // nothing held down any more
    addEventListener('blur', letGo);
    // Pressing on text or a picture that happens to be selected makes the browser drag it: Windows then shows its "not here" cursor and the game gets nothing from the mouse until you let go. Nothing here is for dragging out or selecting
    const field = t => !!(t && t.closest && t.closest('input, textarea, .con-log')); document.addEventListener('dragstart', e => e.preventDefault(), true); document.addEventListener('drop', e => e.preventDefault(), true); document.addEventListener('dragover', e => e.preventDefault(), true); document.addEventListener('selectstart', e => { if (!field(e.target.nodeType === 3 ? e.target.parentElement : e.target)) e.preventDefault(); }, true);
    document.addEventListener('mousedown', e => { if (screenEl.contains(e.target) && !field(e.target) && e.target.tagName !== 'SELECT') { const s = window.getSelection && window.getSelection(); if (s && s.rangeCount && !s.isCollapsed) s.removeAllRanges(); if (e.button === 1) e.preventDefault(); } }, true);
    if (window.Console && window.Console.create) { con = window.Console.create(screenEl, {first: HOSTING ? 'Type help for the list of commands. Tab fills in.' : '', opened: letGo, closed: () => { if (HOSTING) setTimeout(() => con.open(), 0); else screenEl.focus(); }, gate: (n, line) => conGate(n, line), names: () => [...mates().map(w => [w.name, w.down && w.down.dead ? 'dead' : '']), ...(HOSTING ? [] : [['me', 'You']]), ['all', 'Everybody']], about: n => ABOUT.has(n)}); consoleCommands(con); } if (window.Sync) syncAll(); if (WORLD) { stdStart(); gamesStart(); if (window.GameView && !HOSTING) gv = window.GameView.create(screenEl, gameHooks()); if (!HOSTING) tradeStart(); if (window.ModeUI && !HOSTING) lobby = window.ModeUI.create(screenEl, {view: () => [VW, VH, scale], me: () => NET.role ? NET.id : ME.id, send: (k, v) => { if (alone1) alone1(k, v); else NET.toServer(['vot', k, v]); }, cancel: () => { if (alone1 && alone1.back && alone1.back()) return; alone1 = null; lobby.state(null, true); if (mm && mm.on) mm.el.focus(); }, snd: (k, vol = 0.7, rate = 1) => Snd.play(k, {vol: vol * 0.8, rate}), closed: () => { lobbySheets.clear(); letGo(); screenEl.focus(); }, covers: coverArt, seq: {...S.seq, w0: S.seq.idle[0] * S.w}, music: window.Music || null, talking: id => { const w = id === (NET.role ? NET.id : ME.id) ? ME : folk.find(p => p.nid === id); return !!(w && w.talking); }, sheet(id) { let c = lobbySheets.get(id); if (c) return c; const w = id === (NET.role ? NET.id : ME.id) ? ME : folk.find(p => p.nid === id); if (!w) return null; const L = composeLook({wear: {}}, w.look || {}); if (L) lobbySheets.set(id, c = L.c); return c || null; }}); if (window.StdView && !HOSTING) { bossV = HOSTING || !window.BossView ? null : window.BossView.create(screenEl, {view: () => [VW, VH, scale], cam: () => camSeen, me: () => ME, kans: () => kans, std: () => stdV && stdV.q, tune: window.Music || null, covered: () => !!(mm && mm.on || ends && ends.on || lobbyOn()), calm: () => !!pref.calm, solid: (x, y) => wallAt(Math.floor(x / TILE), Math.floor(y / TILE)), ready: () => bossArt(), scene: () => gv && gv.scene, lean: (k, x = 0, y = 0) => { lean.k = k; if (k) { lean.x = x; lean.y = y; } }, zoom: k => { if (k !== sceneZoom) { sceneZoom = k; layout(); } }}); stdV = window.StdView.create(screenEl, {horn: (x, y, core, n = 0) => { if (n % 5 === 0) Snd.play('alarmwail', {x, y, vol: n < 15 ? 0.9 : 0.5}); const L = STD && STD.gates ? STD.gates() : []; for (const q of L) if (Math.abs(q.x - ME.x) < VW * 0.75 && Math.abs(q.y - ME.y) < VH) flashLight(q.ix, q.iy - 6, 120, 1.7, [1, 0.12, 0.08], 0.3); if (Math.abs(x - ME.x) < VW && Math.abs(y - ME.y) < VH) flashLight(x, y, 170, 2, [1, 0.12, 0.08], 0.3); }, view: () => [VW, VH, scale], cam: () => camSeen, me: () => ME, tune: window.Music || null, covered: () => !!(mm && mm.on || ends && ends.on || lobbyOn()), guns: () => FARGUNS, shot: (k, vol, pan, rate) => { const near = k === 'boom' && vol > 0.4; Snd.play(k === 'boom' ? 'explosion' : k, near ? {vol: vol * 0.8, rate} : {x: ME.x + pan * 520, y: ME.y + (Math.random() < 0.5 ? -1 : 1) * Math.sqrt(1 - pan * pan) * 520, vol: vol * 2.6, rate}); }}); } else if (HOSTING) stdV = {q: null, state(q) { this.q = q && q.on ? {...q} : null; }, gas(x, y) { return this.q ? window.Standard.distOf(this.q, x, y) - window.Standard.gasOf(this.q) : -1e9; }}; } if (HOSTING && window.Host) hostWindow(); else mainMenu();
    $('conBtn').addEventListener('click', () => { if (con) con.toggle(); });
    addEventListener('keydown', () => Snd.unlock(), {capture: true});
    screenEl.addEventListener('contextmenu', e => { if (!(ui && ui.owns(e.target))) e.preventDefault(); });
    const toView = e => { const r = screenRect(); return [(e.clientX - r.left) / scale, (e.clientY - r.top) / scale]; };
    screenEl.addEventListener('pointermove', e => {
      if (ui && ui.open && ui.owns(e.target)) { mouse.inside = false; return; }
      const [x, y] = toView(e); lastPt = [e.clientX, e.clientY]; mouse.x = x; mouse.y = y; mouse.inside = e.pointerType === 'mouse' && !fly;
      if (touchVec && e.pointerType !== 'mouse') {
        const dx = x - (pl.x - camLeft()), dy = y - (pl.y - 16 - camTop()), d = Math.hypot(dx, dy);
        touchVec = d > 6 ? [dx / d, dy / d, d > 70] : [0, 0, false];
      }
    });
    screenEl.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') mouse.inside = false; });
    screenEl.addEventListener('pointerdown', e => { if (gv && gv.scene && gv.scene.on) { if (!(mm && mm.on)) { screenEl.focus(); Snd.unlock(); e.preventDefault(); } return; } pointDown(e); }); pointDown = e0 => {
      let e = e0; if (con && con.on) { con.close(); e.preventDefault(); return; } if (chat && chat.on) { chat.close(); e.preventDefault(); return; }
      const keyed = !(e0 instanceof Event); if (gone() && !(ui && ui.owns(e.target))) { if (ends && ends.on) return; screenEl.focus(); Snd.unlock(); if (!fly) watchNext(e.button === 2 ? -1 : 1); e.preventDefault(); return; }
      if (fly) { screenEl.focus(); e.preventDefault(); return; }
      if (pl.lug && !(ui && ui.owns(e.target))) { screenEl.focus(); Snd.unlock(); e.preventDefault(); return; }                 // (hands full)
      if (ui && ui.owns(e.target)) { Snd.unlock(); return; }
      screenEl.focus();
      Snd.unlock(); if (!keyed) { e = KB.ptr(e0); if (e.button < 0) { e.preventDefault(); return; } }
      if (plan && BD.DEFS[plan.key].prop && !(ui && ui.open)) { if (e.button === 0) buildNow(); else if (e.button === 2) plan = null; e.preventDefault(); return; }
      if (doorUI.on) { if (e.button === 0) doorUI.choose(); else doorUI.close(); eHold = null; e.preventDefault(); return; }
      if (e.pointerType !== 'mouse') { touchVec = [0, 0, false]; screenEl.setPointerCapture(e.pointerId); return; }
      if (gunOf(pl.inv.hand)) { gun.screenPress = true; gunButtons(e); e.preventDefault(); return; }   // left fires, right aims down the sights
      if (hammerIn(pl.inv.hand)) { hammerButton(e.button); e.preventDefault(); return; } if (kitIn(pl.inv.hand)) { if (e.button === 0 && !(ui && ui.open) && !pl.down) buildNow(); e.preventDefault(); return; }
      if (e.button === 2 && waterIn(pl.inv.hand)) { if (!(pl.use && pl.use.d.use === 'wash')) pourOver(); e.preventDefault(); return; }
      if (e.button === 2 && otherInReach()) { rmbDown = true; startUse({k: 'hand'}, true, null, otherInReach()); e.preventDefault(); return; }
      if (boomOf(pl.inv.hand)) { bombPress = true; boomButtons(e); e.preventDefault(); return; }                   // hold to pull the pin and aim, let go to throw; right puts the pin back
      if (meleeOf(pl.inv.hand)) { meleePress = true; meleeButtons(e); e.preventDefault(); return; }                 // left swings (hold: heavy), right parries (hold: block)
      if (e.button === 0 && toggleLamp()) { e.preventDefault(); return; }
      if (e.button === 0 && usable(pl.inv.hand)) { if (pl.use && pl.use.d.auto && pl.use.it === pl.inv.hand) { e.preventDefault(); return; } lmbDown = true; startUse({k: 'hand'}, true); if (pl.use && !pl.use.held) lmbDown = false; e.preventDefault(); return; }
      if (opts.click === 'nothing') return;
      if (mode === 'horde' && e.button === 0 && opts.click !== 'kill') {
        const [vx, vy] = toView(e), wx = camLeft() + vx, wy = camTop() + vy;
        goreClick(wx, wy); return;
      }
      if (mode === 'horde' && e.button === 0) {
        const [vx, vy] = toView(e), wx = camLeft() + vx, wy = camTop() + vy;
        const n = killAt(wx, wy, 13, 1);
        horde.stagger(wx, wy, 46, 170);
        for (let i = 0; i < horde.count; i++) {
          if (!horde.alive[i]) continue;
          const d = Math.hypot(horde.x[i] - wx, horde.y[i] - 8 - wy);
          if (d < 24) bloodOn(zombieStain(i), SIL.zomb, horde.x[i], horde.y[i], wx, wy + 8, 0.7 * (1 - d / 24) + 0.2);
        }
        rag.impulse(wx, wy, 40, 160);
        fx.emit(n ? 'blood' : 'bump', wx, wy + 6, {count: n ? [8, 14] : [3, 5]});
        if (n) fx.emit('splinter', wx, wy);
        shake(n ? 0.12 : 0.05);
      }
    }; addEventListener('pointerup', e => pointUp(KB.ptr(e))); pointUp = e => {
      touchVec = null; if (e.button === 0 && lmbDown) { lmbDown = false; if (pl.use) cancelUse(); }
      if (e.button === 2) rmbDown = false;
      gunButtons(e); meleeButtons(e); boomButtons(e);
    };
    // a second button pressed or let go while another is held only shows up as a pointermove (no pointerdown/up)
    addEventListener('pointermove', e0 => { const e = e0.pointerType === 'mouse' ? KB.ptr(e0) : e0; if (e.pointerType === 'mouse' && (gun.trig || gun.ads || e.buttons)) gunButtons(e); if (e.pointerType === 'mouse') { meleeButtons(e); boomButtons(e); if (!(e.buttons & 2)) rmbDown = false; } });

    const hot = window.claude && window.claude.hot;
    const apply = d => {
      if (d && d.mode === 'horde') setMode('horde');
      if (d && d.view) for (const k of Object.keys(view)) if (typeof d.view[k] === 'boolean') view[k] = d.view[k];
      syncToggles();
    };
    if (hot && hot.snapshot) hot.snapshot(snapshot);
    if (hot && hot.ready) hot.ready(apply); else apply(hot && hot.data);

    let last = performance.now(), warmT = 0, idleT = 0, dueT = 0, rafGap = 16, rafAt = 0;
    /** the server's frame: everything that happens in the world, nothing to look at or listen to */
    worldFrame = dt => {
      stepLight(dt); updateDoors(dt); sky.update(dt, camSeen[0], camSeen[1]); windStep(dt); walkNoise(dt); fx.clear(); NET.follow(dt); if (horde.count) { NET.zed(() => { horde.update(dt, chased()); settleSlams(); }); horde.events.length = 0; } else if (folk.length > 1 && (warmT -= dt) <= 0) { warmT = 0.4; horde.warm(chased()); }
      NET.zed(() => { kans.update(dt); tikis.update(dt); }); works.update(dt); hb.update(dt); slashes.length = 0; rag.update(dt); updateDowned(dt); runLater(dt); updateBullets(dt); updateItems(dt); updateNades(dt); updateOthers(dt); holdBodies(dt); if (talk) try { talk.step(dt); } catch (e) { NET.lastError = 'talk: ' + (e && e.stack || e); } newThings(); NET.step(dt);
    };
    /** whatever goes wrong in one picture, the next one still comes. What went wrong is written down (the program keeps it in log.txt), and if the same thing goes wrong again and again, what flies about is thrown away: it's nearly always one of those */
    let wrongN = 0, wrongAt = 0; const wrong = (e, what) => { wrongN += 6; NET.lastError = what + ': ' + (e && e.stack || e); if (performance.now() - wrongAt > 4000) { wrongAt = performance.now(); console.error(NET.lastError); } if (wrongN > 90) { wrongN = 0; try { bullets.clear(); slashes.length = 0; laterQ.length = 0; ghosts.length = 0; pl.shove = null; if (gun.act) cancelGunAct(); } catch (x) { /* then without */ } } };
    function loop(now) { if (HOSTING) return; requestAnimationFrame(loop); wrongN = Math.max(0, wrongN - 1); try { onePicture(now); } catch (e) { wrong(e, 'the loop'); } }
    function onePicture(now) {
      if (profile) profile.tick();
      if (HOSTING) return; if (NET.role === 'server') { last = now; return; }          // (its own clock: worldFrame)
      rafGap += (Math.min(60, now - rafAt) - rafGap) * 0.05; rafAt = now; if (pref.cap > 0) { const each = 1000 / pref.cap; if (rafGap < each * 0.96) { if (now < dueT - each * 0.3) { return; } dueT = Math.max(dueT + each, now + each * 0.4); } }          // (the limit in Settings, Video: pictures that come too soon are left out, evenly. If the screen itself is no faster than that there's nothing to leave out)
      loopN++; const gap = now - last; let dt = Math.min(0.05, gap / 1000); last = now;
      // behind the main menu nothing goes on: nobody gets hungry there (and you heard his heart in the end). A moment to let sounds and smoke of the last game run out first; joining a server needs it all again
      if (mm && mm.covers && !NET.role) { idleT += dt; if (idleT > 3) { dress(); if (voice) { voice.tick(dt); voiceBox.frame(); } if (sky.on.length) sky.update(dt, camSeen[0], camSeen[1]); mm.update(dt); if (lobby) lobby.frame(dt); return; } } else idleT = 0;
      const guest = NET.role === 'client', theirs = f => guest ? NET.world(f) : f();          // (somewhere else decides what the world does: here it's only shown)
      const frameDt = dt; try {
      woundN = 0; woundF++; lap('you');
      while (dt > 0) { const h = Math.min(dt, 1 / 120); if (!pl.down) updatePlayer(h); fx.update(h); updateCamera(h); dt -= h; }
      theirs(() => windStep(frameDt)); lap('doors'); theirs(() => updateDoors(frameDt));
      if (guest) { lap('zombies'); NET.follow(frameDt); if (horde.count) NET.zed(() => { horde.update(frameDt, chased()); settleSlams(); }); else if ((warmT -= frameDt) <= 0) { warmT = 0.4; horde.warm(chased()); } zombieDust(); const [bx, by] = horde.count && !(melee.m.act && melee.m.act.ghost && melee.m.act.t < melee.m.act.live + 0.05) ? horde.collideBody(pl, 6) : [0, 0]; if (bx || by) move(pl, bx, by); }
      else if (!horde.count && mode !== 'horde' && (warmT -= frameDt) <= 0) { warmT = 0.4; horde.warm(chased()); }          // (the first zombie to turn up knows the way already)
      if (!guest && (mode === 'horde' || horde.count)) {
        lap('zombies'); horde.update(frameDt, chased());
        zombieDust();
        settleSlams();
        const [bx, by] = melee.m.act && melee.m.act.ghost && melee.m.act.t < melee.m.act.live + 0.05 ? [0, 0] : horde.collideBody(pl, 6);
        if (bx || by) move(pl, bx, by);
      }
      lap('building'); if (dimT > 0) dimT -= frameDt; if (guest) NET.zed(() => { kans.update(frameDt); tikis.update(frameDt); }); else { kans.update(frameDt); tikis.update(frameDt); } theirs(() => works.update(frameDt)); notice(frameDt); updatePlan(); updateCraft(); horde.tellOpened(frameDt); lap('hits'); hb.update(frameDt); updateSlashes(frameDt); updateGhosts(frameDt);
      lap('ragdolls'); rag.update(frameDt); theirs(() => updateDowned(frameDt));
      if (pl.throwT >= 0) { if (pl.inv.hand || pl.lug) pl.throwT += frameDt; else pl.throwT = -1; }
      updateUse(frameDt); updateVitals(frameDt);
      updatePlayerRagdoll(frameDt); updateBleeding(frameDt); lap('blood'); gore.update(frameDt); stains.update(frameDt); updateFootprints(frameDt); updateSteps(frameDt); updateGroans(frameDt); updateHeldLight(frameDt); updateFolkLights(); updateEyes(frameDt);
      lap('sound'); if (fly || bossOn() || watching()) Snd.setListener(cam.x, cam.y); else Snd.setListener(pl.x, pl.y); if (voice) { voice.tick(frameDt); voiceBox.frame(); } lap('hits');
      splatBudget = 3; runLater(frameDt); updateGun(frameDt); updateBullets(frameDt); updateSuppression();
      updateItems(frameDt); lap('explosions'); theirs(() => updateNades(frameDt)); lap('others'); updateOthers(frameDt); holdBodies(frameDt); updateTip(); if (talk) talk.step(frameDt); if (chat) { chat.step(frameDt); if (voice) chat.ghosts(voice.ghosts.map(w => w.name)); } if (ambient && !(mm && mm.on && !NET.role)) ambient.step(frameDt); lap('hits');
      dress(); if (horde.count) tikiSoon(frameDt);
      } catch (e) { wrong(e, 'what goes on'); }
      try {
      wearEyes(frameDt); lap('drawing'); if (ui.map !== atlas) ui.map = atlas; atlas.look(ME.x, ME.y); theirs(() => sky.update(frameDt, camSeen[0], camSeen[1])); if (!(mm && mm.covers && frames2++ > 3)) { render(now / 1000); overHeads(); } drawSky(now / 1000); finishPicture(now / 1000); drawEyes(now / 1000); atlas.frame();
      lap('screen effects'); updateSenses(frameDt); lap('menus'); ui.update(frameDt); menu.update(frameDt); if (defibUI) defibUI.frame(frameDt); watchStep(); tallyStep(frameDt); walkNoise(frameDt); if (mm) mm.update(frameDt);
      } catch (e) { wrong(e, 'the picture'); }
      if ((miniT = (miniT + 1) % 4) === 0) drawMini();
      updateHUD(frameDt); showCoords(); if (NET.role) { newThings(); NET.step(frameDt); } lapEnd(gap);
    }
    requestAnimationFrame(loop);
  }

  /** (tests/foe_half.py) one hit each on you, from him or from nobody */
  const foeTest = {hurtZed: (i, d) => hurtZombie(i, d, 1, 0), throwOver: (w, how) => as(w, () => { if (how === 'blast') { pl.downCd = 0; ragdollPlayer(pl.x - 12, pl.y - 5, 2.2, 170); } else if (how === 'fall') knockDown(1, 0, 0.8); else if (how === 'cold') goCold(5); else if (how === 'leg') knockDown(0.6, 0.8, 0.8); else die('bullet'); }), fresh() { ME.down = null; prag.clear(); HP.fresh(ME, 90, 90); ME.safeT = 0; ME.hitGrace = 0; ME.koCd = 99; }, shot(by, dmg) { const b = bullets.max - 1; bullets.gun[b] = GN.DEFS.ak47; bullets.by[b] = by; bullets.owner[b] = 1; bullets.dmg[b] = dmg; bullets.knock[b] = 60; bullets.low[b] = null; as(ME, () => bulletHitsPlayer(b, ME.x, ME.y, 1, 0, dmg)); }, blade(by, d) { const h = {dx: 1, dy: 0, x: ME.x, y: ME.y}; as(by || {...ME, brain: null, net: null, team: -9}, () => personHit(ME, h, {d, heavy: false, cut: true, dx: 1, dy: 0, push: 60, fell: 0, fellP: 0}, true)); }, bomb(by) { blast(ME.x + 34, ME.y, BM.K.grenade || BM.K[Object.keys(BM.K)[0]], 'grenade', by); }};
  window.Game = {get ch() { return CH; }, get traits() { return window.TRAITUI; }, get chv() { return chView; }, page: p => { if (mm) { if (mm.on) mm.go(p); else mm.open(p); } }, get covers() { return coverArt(); }, lookFrom: (z, x, y) => { if (z !== sceneZoom) { sceneZoom = z; layout(); } sceneCam = x === undefined ? null : {x, y}; }, get kans() { return kans; }, byHand: (...q) => byHand(...q), hitKan: (i, dx, dy, dmg) => { const b = bullets.max - 1; bullets.gun[b] = GN.DEFS.ak47; bullets.by[b] = null; bullets.owner[b] = 0; bullets.dx[b] = dx; bullets.dy[b] = dy; return bulletHitsKan(b, i, horde.x[i] - dx * 14, horde.y[i], dx, dy, dmg); }, get tikis() { return tikis; }, get cracks() { return cracks; }, get ground() { return GROUND; }, get talk() { return talk; }, get chat() { return chat; }, get squads() { return squads; }, fit, capFps: n => { pref.cap = n; }, get framesDone() { return loopN; }, eco: v => { if (v !== undefined) { pref.gfx = v === 2 ? 'min' : v ? 'low' : 'full'; usePrefs(); } return least ? 2 : eco; }, foeTest, get defib() { return defibUI; }, NET, camLeft: () => camLeft(), camTop: () => camTop(), get ui() { return ui; }, get menu() { return menu; }, get world() { return WORLD; }, get host() { return HOST; }, get worldFrame() { return worldFrame; }, get watching() { return watching(); }, watchNext, voice, get solid() { return solid; }, get plStain() { return plStain; }, get body() { return body; },  get voiceBox() { return voiceBox; }, squadOf, get AT() { return AT; }, get glr() { return glr; }, gunTip, bladeTip: () => { const P = meleePose(0, 0, 0); if (!P) return null; const l = (P.G.len || 16) - (P.G.grip ? P.G.grip[0] : 2); return [pl.x + P.px + Math.cos(P.a) * l - S.w / 2, pl.y + P.py + Math.sin(P.a) * l - S.foot + 13]; }, noseAt, room, fitBlade, meleePoseNow: () => meleePose(0, 0, 0), get nav() { return NAV; }, set nav(v) { NAV = v; }, goCity, sky, camSeen, setDetail, get atlas() { return atlas; }, earsOut, get roofIn() { return roofIn; }, decorAt, stuffBox, get MAP() { return MAP; }, craft: {open: p => openCraft(p), make: craftMake, fix: craftFix, near: stationsNear, have: craftHave, wallsNear, wallsDown, goneWalls, apart: takeApart, mend: kitMend, table: openTable, sheetOf, salvage: salvageWork, smash: hurtDecor, down: decorDown, gone: goneDecor, get ui() { return menu && menu.craft; }, take: homeMade, step: updateCraft}, pickUpBody, putDownBody, get numb() { return numb; }, hideOf: SQ.hideOf, sporeIn, filtered, light, get con() { return con; }, squadOf, squads, get fly() { return fly; }, get aiOff() { return aiOff; }, underMouse, bringZombies, placesAt, get binds() { return binds; }, get mateMode() { return mateMode; }, get soundOff() { return sndUserMuted; }, get optic() { return optic; }, faceOf, faceOn, toggleFace, wearFace, flashed, sporeIn, wearEyes, works, at, ignite, get MAP() { return MAP; }, get plan() { return plan; }, set plan(v) { plan = v; }, buildNow, turnPlan, buildKit, fenceIn, everyTrap, putChest, hammerButton, handWork, workDo, planSpot, wash: it => startWash(findPlace(it)), hurt: {cutPart, breakBone, popJoint, splinters, scorch, sporeIn, muddy, guardOn, perkOf}, groans, litAt, railOn, lampOn, AT, tikiSheet, get squad() { return brains; }, outdoors, tikiArmour, tikiKey, tikiLooks, folk, as, addPerson, removePerson, knockCold, goCold, COLD, newPerson, get state() { return pl._; }, boom, blast, lives, armNade, updateNades, get mate() { return mate; }, addMate, hurtMate, killMate, dropMate, knockOut, hovered, searchBody, lootList, takeFrom, set mateMode(v) { mateMode = v; }, treat, doors, get doorUI() { return doorUI; }, doorDo, startKick, breakGlass, get doorBy() { return doorBy; }, boot, pl, hb, melee, bulletHitsPlayer, downed, fell: fellZombie, startShove, die, respawn, sprainPlayer, headKnock, ghosts, slashes, bodyTest, zombieHitsPlayer, knockDown, get bodies() { return BODIES; }, settleSlams, get body() { return body; }, get menu() { return menu; }, get senses() { return senses; }, spawnGhost, cam, fx, keys, horde, view, rag, opts, killAt, stains, bloodSpray, stainDemo, setMode, gore, light, prag, setLightMode, woundZombie, severZombie, blastAt, woundPlayer, ragdollPlayer, goreClick, get eyes() { return eyes; }, playerParts: () => buildPlayerParts(), playerPose, lampAt, get lightMode() { return lightMode; }, items, spawnItem, spawnSet, pickUp, dropItem, throwItem, startThrow, releaseThrow, get target() { return target; }, heldPose, startUse, cancelUse, get ui() { return ui; }, get plSheet() { return plSheet; }, get mode() { return mode; }, get renderer() { return renderer; }, get glInfo() { return glInfo; }, stats, mouse, solidAt, giveGun, summonZombie, stunRoll, splatterPlayer, get plStain() { return plStain; }, gunLook: () => { const it = pl.inv.hand, G = gunOf(it); return G ? {ph: pumpPhase(it, G), st: actionState(it, G), a: gunDrawAngle()} : null; }, gun, bullets, casings, fireGun, startReload, startCheck, endCheck, shotsNearMe, gunMods, get mm() { return mm; }, feel, composeLook, get bloodySteps() { return bloodySteps; }};
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
