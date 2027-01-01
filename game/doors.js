/*
 * doors.js — doors on real hinges and windows with glass. State and physics only: the game gives it hands (hooks).
 *
 * Map tiles: 1 wall, 2 window (nobody walks through it; light, eyes and bullets do), 3 a door that is shut (latched).
 * A door that isn't latched leaves its tile open (0): what's in the way then is the panel itself, wherever it has swung.
 *
 *   const D = new Doors({tile, hooks});
 *   D.setMap(MAP)                       // MAP.doors: [{x, y, mat, state: 'open' | 'closed' | 'locked', hinge, inside}], MAP.windows: [{x, y, glass}]
 *   D.update(dt, bodies)                // hinges; bodies: [{x, y, vx, vy, rx, ry, mass, push(dx, dy), slam(speed, nx, ny)}]
 *   D.open(d, side) D.close(d) D.lock(d) D.unlock(d)
 *   D.strike(d, {dmg, by: 'zombie' | 'kick' | 'melee' | 'bullet', dx, dy, power, s})
 *   D.ray(x, y, dx, dy, len) -> the first door panel or pane of glass on the way, {t, d | w, nx, ny, s} or null
 *   D.blocks(x0, y0, x1, y1)            // is there a door panel between two points?
 *
 * Angles: d.a is how far it has swung from shut, + or - (doors here swing both ways), v its speed in rad/s.
 */
(function (global) {
  'use strict';
  const LEN = 15, THICK = 1.6, HEIGHT = 17, WALL = 18, BEAM = 3;   // panel length and half thickness (px), how tall the art is, how tall walls are, the beam over a doorway
  // hp: what a locked door takes; hold: what the latch takes when it isn't locked. m: how heavy it swings. drag: how soon it
  // comes to rest. bounce: off its stop. open: the push of a hand (rad/s).
  // Once it gets to where it stands open it swings back and forth there: sway (how far, rad), beat (how fast), calm (how soon it stops). kicks: to get it open when locked.
  // bullet: how much of a shot it feels, pass: how much of a bullet gets through (0 = none, unless the gun goes through walls)
  const MATS = {
    wood: {name: 'Wood', hp: 320, hold: 18, m: 1, drag: 2.5, sway: 0.2, beat: 8.5, calm: 2.4, bounce: 0.11, open: 9.5, kicks: 3, bullet: 0.85, pass: 0.62, melee: 1, chips: ['#8a5a30', '#b98348', '#5e3a1c', '#d3a066'],
      snd: {bang: ['thud', 0.85, 'woodcrack', 1], hard: ['doorkick', 1], break: 'woodbreak', open: ['dooropenwood', 1], creak: ['dooropen', 1.05], shut: ['doorclose', 1], shot: 'woodcrack'}},
    plastic: {name: 'Plastic', hp: 170, hold: 9, m: 0.6, drag: 3.4, sway: 0.3, beat: 11, calm: 2.8, bounce: 0.15, open: 12, kicks: 2, bullet: 1, pass: 0.88, melee: 1.15, chips: ['#e8e6dc', '#c9c7bb', '#a5a398', '#ffffff'],
      snd: {bang: ['thud', 1.5, 'woodcrack', 1.55], hard: ['doorkick', 1.35], break: 'woodcrack', breakRate: 1.35, open: ['dooropenlight', 1.05], creak: ['dooropen', 1.5], shut: ['doorclose', 1.3], shot: 'thud', shotRate: 1.7}},
    metal: {name: 'Metal', hp: 720, hold: 27, m: 1.8, drag: 2.1, sway: 0.16, beat: 7, calm: 2, bounce: 0.09, open: 8, kicks: 5, bullet: 0.6, pass: 0, melee: 0.45, chips: ['#8f989e', '#5d666c', '#c3ccd1'], sparks: true,
      snd: {bang: ['thud', 0.7, 'clank', 0.62], hard: ['clankbig', 0.72], break: 'clankbig', breakRate: 0.6, open: ['dooropenmetal', 1], creak: ['dooropenmetal', 1.25], shut: ['clank', 0.5], shot: 'bullethitmetal'}},
    plate: {name: 'Diamond plate', hp: 1500, hold: 40, m: 3, drag: 1.75, sway: 0.1, beat: 5.5, calm: 1.9, bounce: 0.05, open: 6, kicks: 8, bullet: 0.32, pass: 0, stops: true, melee: 0.2, chips: ['#6f777c', '#454c50', '#aab2b6'], sparks: true,
      snd: {bang: ['thud', 0.5, 'clankbig', 0.5], hard: ['clankbig', 0.5], break: 'clankbig', breakRate: 0.42, open: ['dooropenmetal', 0.76], creak: ['dooropenmetal', 0.95], shut: ['clankbig', 0.45], shot: 'bullethitmetal', shotRate: 0.75}},
  };
  // more kinds for houses to come (and the makeshift one you can build). like: the one it handles and sounds like; see: eyes and light go through it
  const kind = (key, like, o) => { const b = MATS[like]; MATS[key] = Object.assign({}, b, o, {snd: Object.assign({}, b.snd, o.snd)}); };
  kind('makeshift', 'wood', {name: 'Makeshift', hp: 240, hold: 14, m: 0.9, kicks: 2, chips: ['#b08250', '#8a5a34', '#c9a064'], snd: {bang: ['thud', 1.05, 'woodcrack', 1.15]}});
  kind('bamboo', 'wood', {name: 'Bamboo', hp: 190, hold: 11, m: 0.6, kicks: 2, pass: 0.8, chips: ['#b9a04c', '#8d7834', '#d8c274'], snd: {bang: ['thud', 1.35, 'woodcrack', 1.3]}});
  kind('barn', 'wood', {name: 'Barn', hp: 460, hold: 24, m: 1.6, kicks: 4, pass: 0.45, open: 8, chips: ['#7a2a2c', '#b0403a', '#e4e0d4']});
  kind('panelled', 'wood', {name: 'Panelled', hp: 360, hold: 20, m: 1.1, chips: ['#5b3a24', '#7a5236', '#3f2817']});
  kind('white', 'wood', {name: 'White front', hp: 340, hold: 20, m: 1.1, chips: ['#e4e0d4', '#b9b4a4', '#ffffff']});
  kind('blue', 'wood', {name: 'Blue front', hp: 380, hold: 22, m: 1.2, chips: ['#4a6fa5', '#2f4470', '#7fa0cf']});
  kind('glass', 'plastic', {name: 'Glass', hp: 90, hold: 9, m: 0.9, kicks: 1, pass: 0.95, see: true, chips: ['#cfe6ee', '#9fc6d6', '#ffffff'], snd: {bang: ['thud', 1.4, 'thud', 1.7], break: 'glassbreak', shot: 'glassbreak'}});
  kind('screen', 'plastic', {name: 'Fly screen', hp: 70, hold: 6, m: 0.4, kicks: 1, pass: 0.97, see: true, chips: ['#8b8478', '#59616a']});
  kind('bars', 'metal', {name: 'Barred', hp: 900, hold: 34, m: 2.2, kicks: 7, pass: 0.8, see: true});
  kind('security', 'plate', {name: 'Security', hp: 1300, hold: 40, m: 2.6, kicks: 8, chips: ['#59616a', '#2f3138', '#9aa3ab']});
  kind('rusty', 'metal', {name: 'Rusty', hp: 420, hold: 18, m: 1.7, kicks: 3, chips: ['#8d5233', '#5a3320', '#b56a3c'], snd: {creak: ['dooropenmetal', 0.9]}});
  kind('shoji', 'plastic', {name: 'Paper', hp: 50, hold: 4, m: 0.35, kicks: 1, pass: 1, chips: ['#f4efdf', '#d9cba6', '#8a5a34']});
  kind('hospital', 'plastic', {name: 'Hospital', hp: 260, hold: 8, m: 1, kicks: 3, chips: ['#a8cdb8', '#7fae96', '#e4f1ea']});
  kind('coldroom', 'metal', {name: 'Cold room', hp: 1000, hold: 36, m: 2.8, kicks: 7, stops: true, open: 6});
  const HINGE = {left: 0, right: Math.PI, top: Math.PI / 2, bottom: -Math.PI / 2};
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  class Doors {
    constructor(o = {}) {
      this.tile = o.tile || 16; this.hooks = o.hooks || {}; this.doors = []; this.windows = []; this.byTile = new Map(); this.ver = 0; this.live = new Set(); this._ids2 = new Map(); this._gd = null; this._slice = 0; this._open = []; this._openV = -1; this._openT = 0;
      this.solid = null; this.mw = 0; this.mh = 0;
    }
    setMap(M) {
      const T = this.tile; this.solid = M.solid; this.mw = M.mw; this.mh = M.mh; this.doors = []; this.windows = []; this.byTile.clear(); this.live = new Set(); this._ids2.clear(); this._gd = null; this._slice = 0; this._openV = -1;
      const wall = (x, y) => x < 0 || y < 0 || x >= M.mw || y >= M.mh || M.solid[y * M.mw + x] === 1 || M.solid[y * M.mw + x] === 2;
      for (const q of M.windows || []) {
        const w = {tx: q.x, ty: q.y, across: wall(q.x - 1, q.y) && wall(q.x + 1, q.y), glass: q.glass !== false, seed: (q.x * 31 + q.y * 17) & 255};      // across: in a wall that runs left to right
        M.solid[q.y * M.mw + q.x] = 2; this.windows.push(w); this.byTile.set(q.y * M.mw + q.x, w);
      }
      for (const q of M.doors || []) this._hang(q);
      this.boarded = 0; this.ver++;
    }
    get(id) { return this._ids2.get(id) || null; }
    // ---- by place: a huge town has thousands of doors, and whoever asks only wants the ones round him
    _grid() {
      const S = 128 / this.tile, w = Math.ceil(this.mw / S) + 1, h = Math.ceil(this.mh / S) + 1, G = {w, h, d: new Array(w * h).fill(null), g: new Array(w * h).fill(null)};
      const put = (L, q) => { const k = Math.floor(q.ty / S) * w + Math.floor(q.tx / S); (L[k] || (L[k] = [])).push(q); }; for (const d of this.doors) put(G.d, d); for (const q of this.windows) put(G.g, q); return this._gd = G;
    }
    _about(L, x0, y0, x1, y1) {
      const G = this._gd || this._grid(), A = L ? G.g : G.d, out = [], a = Math.max(0, Math.floor((x0 - 16) / 128)), b = Math.min(G.w - 1, Math.floor((x1 + 16) / 128)), c = Math.max(0, Math.floor((y0 - 16) / 128)), e = Math.min(G.h - 1, Math.floor((y1 + 16) / 128));
      for (let j = c; j <= e; j++) for (let i = a; i <= b; i++) { const Q = A[j * G.w + i]; if (Q) for (let k = 0; k < Q.length; k++) out.push(Q[k]); } return out;
    }
    /** the doors in this rectangle (and some just outside it: look for yourself) */
    around(x0, y0, x1, y1) { return this._about(0, x0, y0, x1, y1); }
    /** the panes in it */
    panes(x0, y0, x1, y1) { return this._about(1, x0, y0, x1, y1); }
    /** nothing about it moves, and nothing is about to by itself */
    _idle(d) { return !(d.joltT < 1) && !d.shake && !d.shakeV && !(d.holdT > 0) && (d.shut ? !d.thin : d.settled && !d.v && d.a === d.rest && !(d.closing > 0) && !(d.flung > 0) && Math.abs(d.a - (d.lightA || 0)) <= 0.035); }
    /** the open ones near anybody, looked up again now and then */
    opened(folk, dt) {
      if (this._openV === this.ver && (this._openT -= dt) > 0) return this._open; this._openV = this.ver; this._openT = 0.25; const got = new Set(); for (const w of folk) for (const d of this.around(w.x - 700, w.y - 500, w.x + 700, w.y + 500)) if (!d.shut) got.add(d); return this._open = [...got];
    }
    /** a door put up while the game runs: the same fields as in a map */
    add(q) { const d = this._hang(q); this.ver++; if (this.hooks.added) this.hooks.added(d); if (this.hooks.changed) this.hooks.changed(d); return d; }
    /** a window that isn't there any more, wall and all */
    unpane(w) { const k = this.windows.indexOf(w); if (k < 0) return false; this.windows.splice(k, 1); this._gd = null; this.byTile.delete(w.ty * this.mw + w.tx); this.solid[w.ty * this.mw + w.tx] = 0; w.gone = true; if (w.boards) this.boarded = Math.max(0, (this.boarded || 0) - 1); this.ver++; return true; }
    remove(d) { const k = this.doors.indexOf(d); if (k < 0) return false; this.doors.splice(k, 1); this._gd = null; this.live.delete(d); this._ids2.delete(d.id); this.byTile.delete(d.ty * this.mw + d.tx); this.solid[d.ty * this.mw + d.tx] = 0; d.shut = false; d.gone = true; this.ver++; if (this.hooks.removed) this.hooks.removed(d); return true; }
    _hang(q) {
        const T = this.tile, m = MATS[q.mat] || MATS.wood, a0 = HINGE[q.hinge], across = q.hinge === 'left' || q.hinge === 'right', X = q.x * T, Y = q.y * T;
        const d = {id: this._ids = (this._ids || 0) + 1, gate: q.gate, built: q.built, by: q.by, planks: null, tx: q.x, ty: q.y, mat: q.mat, m, a0, across, hx: q.hinge === 'left' ? X + 0.5 : q.hinge === 'right' ? X + T - 0.5 : X + T / 2, hy: q.hinge === 'top' ? Y + 0.5 : q.hinge === 'bottom' ? Y + T - 0.5 : Y + T - THICK,
          // in a wall that runs left to right it hangs flush with the face you see; in one that runs up and down, in the middle of it
          seal: !!q.seal, cx: X + T / 2, cy: across ? Y + T - THICK : Y + T / 2, rest: 0, settled: false, thin: false, joltT: 9, joltA: 0, joltS: 1, a: 0, v: 0, shut: q.state !== 'open', locked: q.state === 'locked', broken: false, hp: m.hp, hold: m.hold, holdT: 0, shake: 0, shakeV: 0, holes: [], wear: 0, still: 0, inside: 0, px: -Math.sin(a0), py: Math.cos(a0)};
        // which way is inside: + or - along the way the panel swings
        d.inside = Math.sign(d.px * (q.inside === 'right' ? 1 : q.inside === 'left' ? -1 : 0) + d.py * (q.inside === 'down' ? 1 : q.inside === 'up' ? -1 : 0)) || 1;
        if (!d.shut) { d.a = d.rest = this.stand(d, d.inside); d.settled = true; }
        this.doors.push(d); this._gd = null; this._ids2.set(d.id, d); this.live.add(d); this.byTile.set(q.y * this.mw + q.x, d); this._tile(d, true); return d;
    }
    at(tx, ty) { return this.byTile.get(ty * this.mw + tx) || null; }
    _tile(d, quiet) { this.solid[d.ty * this.mw + d.tx] = d.shut ? 3 : 0; if (!quiet) { this.ver++; if (this.hooks.changed) this.hooks.changed(d); } }
    /** which side of the shut door a point is on: 1 or -1 */
    side(d, x, y) { return (x - d.cx) * d.px + (y - d.cy) * d.py >= 0 ? 1 : -1; }
    isInside(d, x, y) { return this.side(d, x, y) === d.inside; }
    /** the panel: from the hinge to (tip x, tip y), written into out */
    panel(d, out) { const a = d.a0 + d.a + d.shake; out[0] = d.hx; out[1] = d.hy; out[2] = d.hx + Math.cos(a) * LEN; out[3] = d.hy + Math.sin(a) * LEN; return out; }
    /** how far a point is from the face of a shut door on its side (px): the doorway behind it counts as door */
    off(d, x, y) { if (d.free) return Math.hypot(Math.max(d.B[0] - x, 0, x - d.B[2]), Math.max(d.B[1] - y, 0, y - d.B[3])); const o = (x - d.cx) * d.px + (y - d.cy) * d.py; return Math.abs(o) - (d.thin ? 0 : !d.across ? this.tile / 2 : y < d.cy ? this.tile - THICK : 0); }
    /** a blow on a shut door: it jumps in its frame (px), back and forth, dying down */
    jolt(d, power) { this.live.add(d); d.joltA = Math.max(d.joltT < 0.4 ? d.joltA * Math.exp(-6.5 * d.joltT) : 0, (1.5 + 2 * power) / Math.pow(d.m.m, 0.25)); d.joltT = 0; d.joltS = d.joltS > 0 ? -1 : 1; }
    /** where it is right now in that */
    jumped(d) { return d.joltT < 0.5 ? d.joltS * d.joltA * Math.exp(-6.5 * d.joltT) * Math.cos(d.joltT * 80) : 0; }
    /** a shut door as a box [x0, y0, x1, y1] */
    box(d) { if (d.B) return d.B; const T = this.tile, X = d.tx * T, Y = d.ty * T; return !d.thin ? [X, Y, X + T, Y + T] : d.across ? [X, d.cy - THICK, X + T, Y + T] : [d.cx - THICK, Y, d.cx + THICK, Y + T]; }

    /** where it comes to stand when it's open that way, and where it can't go any further (into the doorway it meets the wall) */
    stand(d, way) { return way * (!d.across ? 1.5 : way * d.py > 0 ? 1.78 : 1.42); }
    stop(d, way) { return way * (!d.across ? 1.74 : way * d.py > 0 ? 2.15 : 1.53); }

    // ------------------------------------------------------------ what hands, feet and bodies do to it
    /** swing it open away from `side` (the side you stand on) */
    open(d, side) {
      this.live.add(d); if (d.seal) { this.rattle(d); return false; }
      if (!d.shut) { const way = Math.abs(d.a) < 0.05 ? -side : Math.sign(d.a); d.rest = this.stand(d, way); d.settled = false; d.v = way * d.m.open; this._say(d, 'open', 0.7); return true; }
      if (d.locked || d.planks) { this.rattle(d); return false; }
      d.shut = false; d.a = -side * 0.02; d.v = -side * d.m.open; d.rest = this.stand(d, -side); d.settled = false; d.closing = 0; this._tile(d); this._say(d, 'open', 0.9); return true;
    }
    close(d) {
      if (d.shut) return false; this.live.add(d);
      d.v = -Math.sign(d.a) * (Math.abs(d.a) * d.m.drag + d.m.open * 0.45); d.closing = 1.6; d.settled = false; this._say(d, 'creak', 0.55); return true;     // (enough of a push to get there with a little to spare)
    }
    lock(d) { if (!d.shut || d.locked || d.broken) return false; d.locked = true; d.hp = Math.max(d.hp, d.m.hp * 0.4); if (this.hooks.changed) this.hooks.changed(d); this._say(d, 'lock', 0.9); return true; }
    unlock(d) { if (!d.locked || d.seal) return false; d.locked = false; d.hold = d.m.hold; if (this.hooks.changed) this.hooks.changed(d); this._say(d, 'unlock', 0.9); return true; }
    /** trying the handle of a locked door */
    rattle(d) { this.jolt(d, 0); d.shakeV += (Math.random() < 0.5 ? -1 : 1) * 1.6 / d.m.m; this._say(d, 'rattle', 0.7); }
    /** throw it open: way = +1 / -1, speed in rad/s */
    fling(d, way, speed, why, o) {
      if (d.seal) { this.jolt(d, 1); return; }
      const was = d.shut; this.live.add(d); d.shut = false; d.locked = false; d.closing = 0; d.still = 0; d.a = was ? way * 0.03 : d.a; d.v = way * speed / Math.sqrt(d.m.m); d.rest = this.stand(d, way); d.settled = false; d.wild = 1.7; d.shake = d.shakeV = 0; d.flung = 0.5; d.hold = d.m.hold;
      if (was) this._tile(d);
      if (this.hooks.flung) this.hooks.flung(d, way, why, o || {});
    }
    /** something hits it, going (dx, dy). Returns 'open' (it went), 'held' (it took it) or 'swung' (it was open anyway) */
    strike(d, o) {
      if (d.seal) { this.live.add(d); this.jolt(d, (o.power || 1) * 0.5); this._say(d, 'rattle', 0.6); return 'held'; }
      if (d.low || d.free) return this.hooks.built(d, o); this.live.add(d);
      if (d.planks && d.shut) {                                       // boards nailed across it take it first
        const P = d.planks, dm = o.by === 'kick' ? 45 : o.by === 'blast' ? o.dmg * 2 : o.dmg; P.hp -= dm; this.jolt(d, (o.power || 1) * 0.6); if (this.hooks.struck) this.hooks.struck(d, Math.sign(o.dx * d.px + o.dy * d.py) || 1, o, true, false);
        if (P.hp > 0) return 'held'; d.planks = null; if (this.hooks.bared) this.hooks.bared(d, o); if (o.by !== 'blast') return 'held';
      }
      if (d.built) { d.hp -= o.by === 'kick' ? d.m.hp / 4 : o.by === 'blast' ? o.dmg : o.dmg * (d.shut ? 0.8 : 0.4); d.wear = Math.max(d.wear, 1 - Math.max(0, d.hp) / d.m.hp); if (d.hp <= 0) { this.remove(d); if (this.hooks.wrecked) this.hooks.wrecked(d, o); return 'open'; } }
      const m = d.m, along = o.dx * d.px + o.dy * d.py, way = d.shut ? (Math.abs(along) > 0.05 ? Math.sign(along) : -this.side(d, o.x, o.y)) : Math.sign(this._push(d, o.dx, o.dy)) || 1, P = o.power || 1;
      if (!d.shut) { d.v = clamp(d.v + way * 5 * P / m.m, -20, 20); d.closing = 0; d.flung = Math.max(d.flung || 0, 0.3); if (Math.sign(d.v) === Math.sign(d.a)) { d.rest = this.stand(d, Math.sign(d.a)); d.settled = false; } else if (Math.abs(d.v) > Math.abs(d.a) * m.drag + 0.6) d.settled = false; d.wild = 1.3; return 'swung'; }
      const locked = d.locked; let dmg = o.dmg;
      if (o.by === 'blast' && !locked) dmg = 1e9;
      if (o.by !== 'bullet') d.hitN = (d.hitN || 0) + 1;
      if (o.by === 'kick') dmg = locked ? m.hp / m.kicks + 1 : o.brace ? m.hold * 1.2 : 1e9;                  // (not locked, but somebody is leaning on it: two kicks)
      if (o.brace) dmg /= 1.5;
      this.jolt(d, P); d.shakeV += way * (1.4 + 2.6 * P) / m.m;
      if (locked) { d.hp -= dmg; d.wear = Math.max(d.wear, 1 - Math.max(0, d.hp) / m.hp); } else { d.hold -= dmg; d.holdT = 2.2; }
      const gone = locked ? d.hp <= 0 : d.hold <= 0;
      if (this.hooks.struck) this.hooks.struck(d, way, o, locked, gone);
      if (!gone) return 'held';
      if (locked && (o.by === 'zombie' || o.by === 'blast')) { d.broken = true; d.hp = 0; } else if (locked) d.hp = m.hp * 0.5;              // the dead tear the lock out; a kick or a shot only gets it past the frame
      this.fling(d, way, o.by === 'bullet' ? 9 : o.by === 'blast' ? 26 : o.by === 'kick' ? 19 : locked ? 21 : 11 + 5 * P, locked ? (o.by === 'zombie' || o.by === 'blast' ? 'broken' : 'forced') : 'pushed', o);
      return 'open';
    }
    _push(d, dx, dy) { const a = d.a0 + d.a; return dx * -Math.sin(a) + dy * Math.cos(a); }
    _say(d, what, vol, rate) { if (this.hooks.heard) this.hooks.heard(d, what); if (this.hooks.say) this.hooks.say(d, what, vol, rate || 1); }

    // ------------------------------------------------------------ hinges
    update(dt, bodies) {
      this.moving = false; const L = this.live, D = this.doors;
      for (let k = Math.ceil(D.length / 16); k > 0; k--) { if (this._slice >= D.length) { this._slice = 0; if (!D.length) break; } const d = D[this._slice++]; if (!this._idle(d)) L.add(d); }     // (whatever was changed from outside)
      for (let k = 0; k < bodies.length; k++) { const b = bodies[k], Q = this.around(b.x - 26, b.y - 26, b.x + 26, b.y + 26); for (let j = 0; j < Q.length; j++) if (!Q[j].shut) L.add(Q[j]); }
      for (const d of L) {
        if (d.gone || this._idle(d) && (d.shut || !this._touched(d, bodies))) { L.delete(d); continue; }
        if (d.joltT < 1) d.joltT += dt;
        if (d.shake || d.shakeV) {                                // rattling in its frame: a stiff little spring
          d.shakeV += (-d.shake * 2600 - d.shakeV * 26) * dt; d.shake = clamp(d.shake + d.shakeV * dt, -0.13, 0.13);
          if (Math.abs(d.shake) < 0.002 && Math.abs(d.shakeV) < 0.05) d.shake = d.shakeV = 0;
        }
        if (d.holdT > 0 && (d.holdT -= dt) <= 0) d.hold = d.m.hold;
        if (d.shut) continue;
        if (d.flung > 0) d.flung -= dt; if (d.closing > 0) d.closing -= dt;
        const m = d.m, n = Math.max(1, Math.ceil(Math.abs(d.v) * dt / 0.12)), h = dt / n;             // fast ones take small steps, so nothing slips through
        let touched = false;
        if (d.closing === undefined) d.closing = 0;
        for (let k = 0; k < n && !d.shut; k++) {
          const a1 = d.a;
          if (d.settled) { d.v += (d.rest - d.a) * m.beat * m.beat * h; d.v *= Math.exp(-m.calm * h); d.a += d.v * h; if (Math.abs(d.v) < 0.05 && Math.abs(d.a - d.rest) < 0.006) { d.v = 0; d.a = d.rest; } }
          else {
            d.a += d.v * h; d.v *= Math.exp(-m.drag * h);
            const way = Math.sign(d.a), far = Math.abs(d.a) >= Math.abs(d.rest) && way * d.rest > 0;
            if (d.closing <= 0 && far && d.v * way >= 0) {                        // got there: what's left of the swing goes into swaying back and forth
              const top = m.sway * (d.wild || 1) * m.beat; d.settled = true; if (Math.abs(d.v) > 9 && this.hooks.stop) this.hooks.stop(d, Math.abs(d.v)); d.v = way * clamp(Math.abs(d.v), top * 0.6, top); d.wild = 1;
            } else if (Math.abs(d.v) < 0.3 && !(d.closing > 0)) { d.settled = true; d.rest = d.a; }                       // ran out before that: it stays there
          }
          const lim = Math.abs(this.stop(d, Math.sign(d.a) || 1));
          if (Math.abs(d.a) > lim) {                              // the end of its swing: it bangs and comes back a little
            d.a = Math.sign(d.a) * lim; const v = Math.abs(d.v); d.v *= d.settled ? -0.55 : -m.bounce;
            if (v > 2.5 && this.hooks.stop) this.hooks.stop(d, v);
          }
          const pushed = this._bodies(d, bodies, h); touched = pushed || touched;
          if (pushed && d.closing <= 0 && Math.abs(d.a) < 0.12) { if (d.a === 0) d.a = 0.02; continue; }        // someone is walking through it: it swings past shut, either way, and never locks them in or out
          if (a1 !== 0 && a1 * d.a <= 0 || Math.abs(d.a) < 0.02 && Math.abs(d.v) < 0.6) { this._latch(d); }
        }
        if (d.v || touched) this.moving = true;
      }
    }
    _touched(d, bodies) { for (let k = 0; k < bodies.length; k++) { const b = bodies[k], x = b.x - d.hx, y = b.y - d.hy; if (x * x + y * y < 700) return true; } return false; }
    _latch(d) {
      const v = Math.abs(d.v); d.a = d.v = 0; d.shut = true; d.thin = true; if (v > 2) this.jolt(d, Math.min(0.8, v * 0.06)); d.closing = 0; d.flung = 0; d.settled = false; d.hold = d.m.hold; d.shakeV = (Math.random() < 0.5 ? -1 : 1) * Math.min(3, v * 0.3); this._tile(d);
      this._say(d, 'shut', clamp(0.45 + v * 0.07, 0.45, 1.15)); if (v > 7 && this.hooks.stop) this.hooks.stop(d, v * 0.7);
    }
    /** bodies against a swinging panel: whoever is heavier wins; what the door can't give, the body has to */
    _bodies(d, bodies, h) {
      let any = false;
      const a = d.a0 + d.a, ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux;                    // along the panel, and the way it turns when a grows
      for (const b of bodies) {
        const ex = b.x - d.hx, ey = b.y - d.hy; if (ex * ex + ey * ey > 26 * 26) continue;
        const s = ex * ux + ey * uy, off = ex * nx + ey * ny, r = Math.abs(nx) * b.rx + Math.abs(ny) * b.ry + THICK;
        if (s < -2 || s > LEN + 2 || Math.abs(off) >= r) continue;
        any = true; d.still = 0;
        const sd = off >= 0 ? 1 : -1, pen = r - Math.abs(off), arm = Math.max(3.5, Math.min(LEN, s)), vd = d.v * arm, vb = b.vx * nx + b.vy * ny;
        const share = clamp(b.mass / (b.mass + d.m.m) * (s < 5 ? Math.max(0, s) / 5 : 1), 0, 0.95);
        if ((vd - vb) * sd > 0) {                                                                      // coming together
          const hit = Math.abs(vd - vb);
          if (vd * sd > 95 && b.slam && !b.slammed) { b.slammed = true; b.slam(hit, nx * sd, ny * sd, d); d.v *= 0.45; }
          else d.v += (vb / arm - d.v) * share;
        }
        const turn = -sd * pen * share / arm, a2 = clamp(d.a + turn, this.stop(d, -1), this.stop(d, 1)), got = Math.abs(a2 - d.a) * arm;
        if (got > 0.01) { d.settled = true; d.closing = 0; d.rest = Math.abs(a2) < 0.12 ? (Math.sign(turn) || 1) * 0.12 : a2; }                                      // it stays about where it was pushed to, swaying
        if (d.closing > 0 && d.a * a2 <= 0 && d.a !== 0) d.a = Math.sign(d.a) * 0.02; else d.a = a2;
        b.push(nx * sd * (pen - got), ny * sd * (pen - got));
      }
      return any;
    }

    // ------------------------------------------------------------ in the way of things
    /** the first door panel or whole pane on a straight line; `glass`: count windows with glass too */
    ray(x, y, dx, dy, len, glass, skip) {
      if (!this.doors.length && !glass && !this.boarded) return null;
      const P = this._p || (this._p = [0, 0, 0, 0]), B = this._b || (this._b = {what: null, t: 0, nx: 0, ny: 0, s: 0}), T = this.tile, G = this._gd || this._grid(), mx = x + dx * len / 2, my = y + dy * len / 2, hx = Math.abs(dx) * len / 2, hy = Math.abs(dy) * len / 2; B.what = null; B.t = Infinity;
      const a = Math.max(0, Math.floor((mx - hx - 32) / 128)), b = Math.min(G.w - 1, Math.floor((mx + hx + 32) / 128)), c = Math.max(0, Math.floor((my - hy - 32) / 128)), e = Math.min(G.h - 1, Math.floor((my + hy + 32) / 128));
      for (let gy = c; gy <= e; gy++) for (let gx = a; gx <= b; gx++) {
        const D = G.d[gy * G.w + gx], W = glass || this.boarded ? G.g[gy * G.w + gx] : null;
        if (D) for (let k = 0; k < D.length; k++) {
          const d = D[k]; if (d === skip || Math.abs(d.cx - mx) > hx + 30 || Math.abs(d.cy - my) > hy + 30) continue;
          this.panel(d, P); if (d.shut) { const Q = this.box(d); if (d.across) { P[0] = Q[0]; P[2] = Q[2]; P[1] = P[3] = d.cy; } else { P[1] = Q[1]; P[3] = Q[3]; P[0] = P[2] = d.cx; } if (Math.cos(d.a0) < -0.5 || Math.sin(d.a0) < -0.5) { let q = P[0]; P[0] = P[2]; P[2] = q; q = P[1]; P[1] = P[3]; P[3] = q; } }
          this._seg(x, y, dx, dy, len, P[0], P[1], P[2], P[3], d);
        }
        if (W) for (let k = 0; k < W.length; k++) {
          const w = W[k]; if (!(glass && w.glass) && !w.boards || w === skip) continue; const cx = w.tx * T + T / 2, cy = w.ty * T + T / 2;
          if (Math.abs(cx - mx) > hx + 16 || Math.abs(cy - my) > hy + 16) continue;
          if (w.across) this._seg(x, y, dx, dy, len, cx - T / 2, cy, cx + T / 2, cy, w); else this._seg(x, y, dx, dy, len, cx, cy - T / 2, cx, cy + T / 2, w);
        }
      }
      const q = B.what; if (!q) return null; return q.glass !== undefined ? {w: q, t: B.t, nx: B.nx, ny: B.ny, s: B.s} : {d: q, t: B.t, nx: B.nx, ny: B.ny, s: B.s};
    }
    _seg(x, y, dx, dy, len, x0, y0, x1, y1, what) {
      const ex = x1 - x0, ey = y1 - y0, den = dx * ey - dy * ex; if (Math.abs(den) < 1e-6) return;
      const B = this._b, qx = x0 - x, qy = y0 - y, t = (qx * ey - qy * ex) / den, u = (qx * dy - qy * dx) / den; if (t < 0 || t > len || u < 0 || u > 1 || t >= B.t) return;
      const L = Math.sqrt(ex * ex + ey * ey), nx = -ey / L, ny = ex / L, k = nx * dx + ny * dy > 0 ? -1 : 1; B.t = t; B.nx = nx * k; B.ny = ny * k; B.s = u; B.what = what;
    }
    blocks(x0, y0, x1, y1) { if (!this.doors.length && !this.boarded) return false; const l = Math.hypot(x1 - x0, y1 - y0); return l > 0.01 && !!this.ray(x0, y0, (x1 - x0) / l, (y1 - y0) / l, l); }
    /** the shut door someone walking (dx, dy) is about to walk into */
    ahead(x, y, dx, dy, len) { const h = this.ray(x, y, dx, dy, len), b = this.hooks.ahead ? this.hooks.ahead(x, y, dx, dy, h ? h.t : len) : null; if (b) return b; return h && h.d && h.d.shut ? h.d : null; }
    near(x, y, r) { let b = null, bd = r; for (const d of this.around(x - r, y - r, x + r, y + r)) { const e = Math.hypot(d.cx - x, d.cy - y); if (e < bd) { bd = e; b = d; } } return b; }
    shatter(w) { if (!w.glass) return false; w.glass = false; this.ver++; if (this.hooks.changed) this.hooks.changed(w); return true; }
    /** the pane at this tile (its whole window goes together: panes side by side share the glass) */
    paneAt(tx, ty) { const w = this.at(tx, ty); return w && w.glass !== undefined ? w : null; }

    // ------------------------------------------------------------ drawing: a standing panel as upright strips, one per pixel across
    /** cb(x, y of its upper edge, how deep that edge is, foot y, u 0..1 along the panel, end on?, where its face starts) */
    strips(d, cb) {
      const J = d.shut ? Math.round(this.jumped(d)) : 0, a = d.a0 + d.a, c = Math.cos(a), s = Math.sin(a), th = THICK, T = this.tile, L = d.shut ? T - 0.5 : LEN, X0 = d.tx * T, H = d.across ? WALL - BEAM : WALL, foot0 = d.ty * T + T;
      const X = [d.hx - s * th, d.hx + s * th, d.hx + c * L + s * th, d.hx + c * L - s * th], Y = [d.hy + c * th, d.hy - c * th, d.hy + s * L - c * th, d.hy + s * L + c * th];
      let x0 = Math.round(Math.min(...X)), x1 = Math.max(x0 + 1, Math.round(Math.max(...X))); if (d.shut && d.across) { x0 = X0; x1 = X0 + T; }
      for (let x = x0; x < x1; x++) {
        const px = x + 0.5; let lo = 1e9, hi = -1e9;
        for (let k = 0; k < 4; k++) {
          const j = (k + 1) & 3, xa = X[k], xb = X[j];
          if (px < Math.min(xa, xb) - 0.5 || px > Math.max(xa, xb) + 0.5) continue;
          const t = Math.abs(xb - xa) < 1e-3 ? 0 : clamp((px - xa) / (xb - xa), 0, 1), y = Y[k] + (Y[j] - Y[k]) * t; if (y < lo) lo = y; if (y > hi) hi = y;
          if (Math.abs(xb - xa) < 1e-3) { lo = Math.min(lo, Y[k], Y[j]); hi = Math.max(hi, Y[k], Y[j]); }
        }
        if (hi < lo) continue; let y0 = Math.round(lo), y1 = Math.max(y0 + 1, Math.round(hi)); if (d.shut && !d.across) { y0 = foot0 - T; y1 = foot0; }
        let face = y1 - Math.min(H, HEIGHT), top = y0 - H;
        const inTile = d.across && x >= X0 && x < X0 + T && y1 <= foot0 + 1; if (inTile) { const cut = foot0 - H; if (top < cut) top = cut; if (face < cut) face = cut; }      // under the beam over the doorway
        const sx = x + J; if (J && d.across && (sx < X0 || sx >= X0 + T)) continue;                       // (it rattles inside its frame)
        cb(sx, top, Math.max(0, face - top), y1, clamp(((px - d.hx) * c + (y1 - d.hy) * s) / L, 0, 0.999), Math.abs(c) < 0.3, face);
      }
    }
  }
  const handle = (p, c = '#d8b25a') => { p(12, 8, 2, 2, '#2a2620'); p(12, 8, 1, 1, c); };
  const PAINT = {
    makeshift(p) { p(0, 0, 16, 17, '#3b2817'); p(0, 0, 5, 17, '#b08250'); p(1, 0, 1, 17, '#c99a62'); p(5, 1, 5, 16, '#8a5a34'); p(6, 1, 1, 16, '#a8723f'); p(10, 0, 6, 16, '#c9a064'); p(11, 0, 1, 16, '#dcb97c'); p(4, 0, 1, 17, '#6b4526'); p(9, 1, 1, 16, '#55351a'); p(0, 4, 16, 2, '#6b4526'); p(0, 12, 16, 2, '#7d5029'); for (const [x, y] of [[2, 4], [7, 5], [13, 4], [2, 12], [7, 13], [13, 12]]) p(x, y, 1, 1, '#c3ccd1'); p(12, 8, 3, 1, '#b89a62'); },
    bamboo(p) { for (let x = 0; x < 16; x += 4) { p(x, 0, 4, 17, '#b9a04c'); p(x, 0, 1, 17, '#7d6a2e'); p(x + 1, 0, 1, 17, '#dcc878'); p(x, 5 + x % 3, 4, 1, '#8d7834'); p(x, 12 - x % 3, 4, 1, '#8d7834'); } p(0, 3, 16, 1, '#6b4526'); p(0, 13, 16, 1, '#6b4526'); handle(p, '#b89a62'); },
    barn(p) { p(0, 0, 16, 17, '#8f3230'); for (const x of [4, 8, 12]) p(x, 0, 1, 17, '#5e1f20'); p(0, 0, 16, 2, '#e4e0d4'); p(0, 15, 16, 2, '#c9c4b4'); p(0, 0, 2, 17, '#e4e0d4'); p(14, 0, 2, 17, '#c9c4b4'); for (let k = 0; k < 12; k++) p(2 + k, 2 + k, 2, 1, '#e4e0d4'); p(12, 8, 1, 3, '#2a2620'); },
    panelled(p) { p(0, 0, 16, 17, '#5b3a24'); p(0, 0, 16, 1, '#7a5236'); p(0, 0, 1, 17, '#7a5236'); for (const [x, y, w, h] of [[2, 2, 5, 5], [9, 2, 5, 5], [2, 9, 5, 6], [9, 9, 5, 6]]) { p(x, y, w, h, '#4a2e1b'); p(x, y, w, 1, '#352010'); p(x, y + h - 1, w, 1, '#8a6040'); } handle(p); },
    white(p) { p(0, 0, 16, 17, '#e8e4d8'); p(15, 0, 1, 17, '#b9b4a4'); p(3, 2, 10, 4, '#7fa6b5'); p(3, 2, 10, 1, '#4f7486'); p(5, 3, 2, 2, '#d5eaf1'); p(8, 2, 1, 4, '#e8e4d8'); p(3, 9, 10, 6, '#d6d1c2'); p(3, 9, 10, 1, '#b0ab9a'); handle(p); },
    blue(p) { p(0, 0, 16, 17, '#43669a'); p(0, 0, 16, 1, '#7fa0cf'); p(15, 0, 1, 17, '#2a3f68'); p(3, 2, 4, 6, '#355280'); p(9, 2, 4, 6, '#355280'); p(3, 10, 10, 5, '#355280'); p(3, 2, 4, 1, '#263a60'); p(9, 2, 4, 1, '#263a60'); p(3, 10, 10, 1, '#263a60'); p(6, 8, 4, 1, '#d8b25a'); handle(p); },
    glass(p) { p(0, 0, 16, 17, '#9aa3ab'); p(2, 2, 12, 13, '#9fc6d6'); p(2, 2, 12, 1, '#6e98aa'); for (let k = 0; k < 7; k++) p(4 + k, 9 - k, 1, 2, '#e6f5fa'); p(0, 0, 1, 17, '#c3ccd1'); p(13, 7, 1, 4, '#2f3138'); },
    screen(p) { p(0, 0, 16, 17, '#6f5236'); for (let y = 2; y < 15; y++) for (let x = 2; x < 14; x++) p(x, y, 1, 1, (x + y) % 2 ? '#5a6068' : '#23262b'); p(2, 8, 12, 1, '#6f5236'); p(0, 0, 1, 17, '#94714c'); p(12, 8, 1, 2, '#c3ccd1'); },
    bars(p) { p(0, 0, 16, 17, '#15161b'); for (let x = 1; x < 16; x += 3) { p(x, 0, 1, 17, '#9aa3ab'); p(x + 1, 0, 1, 17, '#4a5257'); } p(0, 2, 16, 2, '#6d777d'); p(0, 8, 16, 2, '#6d777d'); p(0, 14, 16, 2, '#6d777d'); p(10, 7, 4, 4, '#33393d'); p(12, 8, 1, 2, '#0c0d10'); },
    security(p) { p(0, 0, 16, 17, '#3f454c'); p(1, 1, 14, 15, '#59616a'); p(1, 1, 14, 1, '#8b949c'); p(4, 3, 8, 3, '#9fc6d6'); p(4, 3, 8, 1, '#4f7486'); for (let x = 5; x < 12; x += 2) p(x, 3, 1, 3, '#3f454c'); p(2, 9, 12, 1, '#3f454c'); p(2, 12, 12, 1, '#3f454c'); p(11, 7, 4, 2, '#d9b13f'); p(12, 10, 2, 3, '#22262b'); },
    rusty(p, R) { p(0, 0, 16, 17, '#7d4a30'); for (let k = 0; k < 40; k++) p(R() * 16 | 0, R() * 17 | 0, 1 + (R() * 2 | 0), 1, ['#9c6038', '#5e3421', '#6d777d'][k % 3]); p(0, 5, 16, 1, '#4a2a1a'); p(0, 11, 16, 1, '#4a2a1a'); for (const y of [2, 14]) for (const x of [2, 7, 13]) p(x, y, 1, 1, '#c08a60'); p(12, 7, 2, 3, '#2b1a12'); },
    shoji(p) { p(0, 0, 16, 17, '#8a5a34'); p(1, 1, 14, 15, '#f1ead6'); for (const x of [5, 10]) p(x, 1, 1, 15, '#8a5a34'); for (const y of [4, 8, 12]) p(1, y, 14, 1, '#8a5a34'); p(1, 1, 14, 1, '#cfc4a4'); },
    hospital(p) { p(0, 0, 16, 17, '#a8cdb8'); p(0, 0, 1, 17, '#cfe6d8'); p(15, 0, 1, 17, '#7fae96'); p(10, 2, 3, 5, '#9fc6d6'); p(10, 2, 3, 1, '#4f7486'); p(0, 13, 16, 4, '#9aa3ab'); p(0, 13, 16, 1, '#c3ccd1'); p(12, 8, 2, 3, '#c3ccd1'); },
    coldroom(p) { p(0, 0, 16, 17, '#b9c2c8'); p(0, 0, 16, 1, '#e2e8eb'); p(2, 2, 12, 13, '#a4aeb5'); p(2, 2, 12, 1, '#87929a'); p(9, 7, 6, 2, '#4a5257'); p(13, 6, 2, 4, '#33393d'); for (const y of [3, 13]) p(0, y, 3, 2, '#5d666c'); },
  };
  /** the face of each door, 16 x HEIGHT, hinge on the left, for 4 stages of wear. Drawn once */
  function art(mk) {
    const out = {};
    const px = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    for (const mat of Object.keys(MATS)) out[mat] = [0, 1, 2, 3].map(stage => {
      const c = mk(16, HEIGHT), g = c.getContext('2d'); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      if (mat === 'wood') {
        px(g, 0, 0, 16, 17, '#7d5029'); for (const x of [0, 4, 8, 12]) { px(g, x, 0, 1, 17, '#55351a'); px(g, x + 1, 0, 1, 17, '#94643a'); }
        for (let k = 0; k < 14; k++) px(g, Math.floor(rnd() * 16), Math.floor(rnd() * 15), 1, 2, '#69421f');
        px(g, 0, 3, 16, 2, '#5f3b1c'); px(g, 0, 12, 16, 2, '#5f3b1c'); px(g, 0, 3, 16, 1, '#a2713f'); px(g, 0, 12, 16, 1, '#a2713f');
        px(g, 12, 8, 2, 2, '#2a2620'); px(g, 12, 8, 1, 1, '#d8b25a');
      } else if (mat === 'plastic') {
        px(g, 0, 0, 16, 17, '#d9d6ca'); px(g, 0, 0, 1, 17, '#a8a598'); px(g, 15, 0, 1, 17, '#a8a598');
        for (const y of [2, 9]) { px(g, 3, y, 8, 5, '#c3c0b3'); px(g, 3, y, 8, 1, '#a9a699'); px(g, 3, y + 4, 8, 1, '#ecebe2'); }
        px(g, 12, 8, 2, 2, '#77756c'); px(g, 12, 8, 1, 1, '#f6f5ee');
      } else if (mat === 'metal') {
        px(g, 0, 0, 16, 17, '#6d777d'); px(g, 1, 0, 1, 17, '#8b969c'); px(g, 0, 0, 1, 17, '#4a5257'); px(g, 15, 0, 1, 17, '#4a5257');
        for (const y of [2, 14]) for (const x of [2, 7, 13]) px(g, x, y, 1, 1, '#aab4b9'); px(g, 3, 5, 8, 1, '#59636a'); px(g, 3, 11, 8, 1, '#59636a'); px(g, 3, 6, 8, 1, '#7d888e');
        px(g, 12, 7, 2, 3, '#33393d'); px(g, 12, 7, 1, 1, '#d3dadd');
      } else if (PAINT[mat]) PAINT[mat]((x, y, w, h, c) => px(g, x, y, w, h, c), rnd);
      else {
        px(g, 0, 0, 16, 17, '#565e63'); for (let y = 0; y < 17; y++) for (let x = 0; x < 16; x++) { const q = (x + y * 2) % 8, r = (x - y * 2 + 64) % 8; if (y % 4 < 2 ? q === 1 || q === 2 : r === 5 || r === 6) px(g, x, y, 1, 1, '#7f898e'); }
        px(g, 0, 0, 16, 1, '#3a4044'); px(g, 0, 16, 16, 1, '#3a4044'); px(g, 0, 0, 1, 17, '#3a4044'); px(g, 15, 0, 1, 17, '#3a4044'); px(g, 0, 8, 16, 1, '#3f464a'); px(g, 0, 7, 16, 1, '#949ea3');
        for (const y of [2, 14]) for (const x of [2, 13]) px(g, x, y, 1, 1, '#c4ccd0'); px(g, 11, 6, 3, 4, '#2b3033'); px(g, 12, 7, 1, 2, '#b8932f');
      }
      // wear: cracks and holes in wood and plastic, dents in metal
      const soft = !MATS[mat].sparks, dark = {plastic: '#6d6a5f', white: '#7b766a', hospital: '#5c7a6a', shoji: '#6d5a40', glass: '#eef8fb', screen: '#1e2024'}[mat] || '#2e1b0b';
      seed = 97; for (let k = 0; k < stage * (soft ? 3 : 2); k++) {
        let x = 2 + Math.floor(rnd() * 11), y = 2 + Math.floor(rnd() * 11);
        if (soft) for (let j = 0; j < 4 + stage; j++) { px(g, x, y, 1, 1, dark); x = clamp(x + (rnd() < 0.5 ? 0 : rnd() < 0.5 ? 1 : -1), 0, 15); y = Math.min(16, y + 1); }
        else { px(g, x, y, 3, 2, 'rgba(0,0,0,.34)'); px(g, x, y + 2, 3, 1, 'rgba(255,255,255,.22)'); }
      }
      if (stage === 3 && soft) { px(g, 10, 7, 4, 4, '#16100a'); px(g, 9, 8, 1, 2, dark); }
      return c;
    });
    return out;
  }
  const TOPC = {wood: [150, 104, 62], plastic: [236, 234, 224], metal: [150, 162, 169], plate: [128, 138, 143]}, ENDC = {wood: [92, 58, 30], plastic: [176, 173, 160], metal: [84, 93, 99], plate: [66, 73, 77]};
  { const hex = c => [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16)); for (const k of Object.keys(PAINT)) { const C = MATS[k].chips; TOPC[k] = hex(C[2] || C[0]).map((v, q) => (v + hex(C[0])[q]) / 2 | 0); ENDC[k] = hex(C[1]); } }
  Object.assign(Doors, {MATS, LEN, THICK, HEIGHT, WALL, BEAM, art, TOPC, ENDC});
  global.Doors = Doors;
})(typeof window !== 'undefined' ? window : globalThis);
