/*
 * kanmore.js: what else BASZÓ TIKI does (67). Three for each of his three fights, how he falls, and how he is when there's hardly anything left of him. kan.js runs all of it; bossview.js draws it.
 *   of stone:  stomp   he stamps three times: near him, away from him, near him and far off (or the other way round): in and out with it
 *              wedge   the ground goes up in slices round him, every other one, and then the ones between
 *              roll    three boulders, through whatever is in the way
 *   burning:   snakes  fires that run along the ground after you, and go up when they've run out
 *              comet   up, out of sight, and down where you are; three times
 *              cross   lines of fire through him, turning with each beat
 *   cold:      nova    everything goes white, but for a few places: be in one of them
 *              lances  lines of light through where you stand, one after the other
 *              wells   holes in the air that pull you in, and then close
 *   K.zones {x, y, r0, r1, a, w, t, T, kind, safe}, K.snakes, K.lances, K.wells: what is on its way. Everybody has the same ones, and looks after his own people in them
 */
(function (global) {
  'use strict';
  const K = global.Kans; if (!K) return; const P = K.prototype, ACT = K.ACT, TAU = Math.PI * 2, R = Math.random, rnd = (a, b) => a + R() * (b - a), N = Math.round, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lick = (a, b, from, to, d = 0.13) => { const L = []; for (let t = from, k = 0; t < to; t += d, k++) L.push(N(t * 100) / 100, k % 2 ? a : b); return L; }, BEATS = [0.95, 1.85, 2.75], stamp = b => [b - 0.55, 1, b - 0.4, 2, b - 0.24, 3, b - 0.06, 4, b, 5, b + 0.14, 6];
  Object.assign(ACT, {
    stomp: {T: 3.5, a: 'slam', fr: [0, 0, ...stamp(BEATS[0]), ...stamp(BEATS[1]), ...stamp(BEATS[2]), 3.1, 7, 3.3, 8], beats: BEATS, cd: 14},
    wedge: {T: 3.6, a: 'slam', fr: [0, 0, 0.2, 1, 0.4, 2, 0.66, 3, 0.92, 4, 1, 5, 1.3, 6, 1.5, 5, 1.95, 5, 2.1, 6, 2.5, 5, 2.9, 6, 3.1, 7, 3.4, 8], hit: 1, beats: [1.35, 2.15, 2.95], cd: 15},
    roll: {T: 2, a: 'throw', fr: [0, 0, 0.3, 1, 0.8, 2, 0.94, 3, 1.15, 4, 1.5, 5], hit: 0.94, cd: 12},
    snakes: {T: 2.7, a: 'wake', fr: [0, 0, 0.25, 1, 0.6, 2, ...lick(2, 3, 0.73, 2), 2.1, 1, 2.45, 0], on: 0.75, cd: 15},
    comet: {T: 1.85, a: 'slam', fr: [0, 8, 0.1, 7, 0.2, 6, 0.3, 2, 1.1, 3, 1.28, 4, 1.34, 5, 1.52, 6, 1.68, 7, 1.78, 8], wind: 0.28, gone: 0.62, back: 1.06, hit: 1.34, cd: 14},
    cross: {T: 3.7, a: 'slam', fr: [0, 0, 0.2, 1, 0.5, 2, ...stamp(1.15), ...stamp(1.95), ...stamp(2.75), 3.2, 7, 3.45, 8], beats: [1.15, 1.95, 2.75], cd: 13},
    nova: {T: 5.4, a: 'wake', fr: [0, 0, 0.35, 1, 0.9, 2, ...lick(2, 3, 1.03, 3.9), 4, 1, 4.9, 0], hit: 3.95, cd: 26},
    lances: {T: 4.7, a: 'wake', fr: [0, 0, 0.25, 1, 0.5, 2, ...lick(2, 3, 0.63, 4.1), 4.2, 1, 4.5, 0], beats: [0.5, 1.05, 1.6, 2.15, 2.7, 3.25], cd: 15},
    wells: {T: 2.6, a: 'wake', fr: [0, 0, 0.3, 1, 0.7, 2, ...lick(2, 3, 0.83, 2), 2.1, 1, 2.4, 0], on: 0.8, cd: 14},
    finale: {T: 6.2, a: 'hurt', fr: [0, 0], cd: 0},
  });
  P._start = function () { this.zones = []; this.snakes = []; this.lances = []; this.wells = []; };
  P._wipe = function () { for (const L of [this.zones, this.snakes, this.lances, this.wells]) L.length = 0; };
  const people = (k, t) => k.C.folk.filter(w => w.team !== t && !w.brain && !w.hid && w.vit.hp > 0 && !(w.down && w.down.dead));
  /** what he may do now, in which of the three */
  P._moreChoose = function (add, st, d, a, p, k) {
    const e = R() * 1000 | 0; if (st === 0) { if (d < 330) add(5, 'stomp', {a, w: p, e}); if (d < 300) add(4.5, 'wedge', {a, w: p, e}); if (d > 70 && d < 470) add(4.5, 'roll', {a, w: p, e}); }
    else if (st === 1) { if (d < 480) add(5.5, 'snakes', {a, w: p, e}); if (d < 480) add(5, 'comet', {a, x: p.x + (p.vx || 0) * 0.5, y: p.y + (p.vy || 0) * 0.5, w: p, e: 0}); if (d < 360) add(5, 'cross', {a, w: p, e}); }
    else { if (d < 430) add(k.mad ? 9 : 5, 'nova', {a: 1.571, w: p, e}); if (d < 480) add(6, 'lances', {a, w: p, e}); if (d < 440) add(5.5, 'wells', {a, w: p, e}); }
  };
  /** the picture he is in while he falls */
  P._moreLook = function (k, q) {
    if (k.act !== 'finale') return null; const t = k.t; q.view = 'd'; q.flip = false; q.tint = 1 + 0.5 * Math.max(0, Math.sin(t * t * 3)) + (t > 4.6 ? (t - 4.6) * 1.2 : 0);
    if (t < 1.5) { q.anim = 'hurt'; q.f = t < 0.14 ? 0 : t < 0.5 ? 1 : t < 1.05 ? 2 : 3; } else if (t < 2.7) { q.anim = 'grab'; q.f = t < 1.7 ? 0 : t < 1.95 ? 1 : t < 2.1 ? 2 : 3; } else if (t < 3.5) { q.anim = 'hurt'; q.f = 2 + (Math.floor(t * 8) & 1); } else { q.anim = 'roar'; q.f = t < 3.62 ? 1 : 2 + Math.floor(t * 12) % 4; } return q;
  };
  const snakeAim = (k, n, team) => { const L = people(k, team).sort((a, b) => (a.nid || 0) - (b.nid || 0)); return L.length ? L[n % L.length] : null; };
  /** the scene itself. True: it was one of these */
  P._moreScene = function (k, i, t0, t, dt) {
    const A = ACT[k.act]; if (!['stomp', 'wedge', 'roll', 'snakes', 'comet', 'cross', 'nova', 'lances', 'wells', 'finale'].includes(k.act)) return false;
    const C = this.B, H = C.horde, x = H.x[i], y = H.y[i], c = Math.cos(k.a), s = Math.sin(k.a), at = q => t0 < q && t >= q, m = q => Math.floor(t * q) !== Math.floor(t0 * q), host = H.own[i], team = H.team[i], e = k.e < 0 ? 0 : k.e, say = (r, v, d = 0) => C.snd('zombieidle', {x, y, vol: v, rate: r, delay: d}), lance = (X, Y, a, T, o = {}) => this.lances.push({x: X, y: Y, a, t: T, T, L: 460, wd: 9, kind: 'fire', uid: k.uid, team, ...o}), zone = o => this.zones.push({x, y, r0: 0, r1: 60, a: 0, w: 9, kind: 'stone', uid: k.uid, team, dmg: 44, safe: null, ...o, T: Math.min(o.t, 0.95)});
    const beat = (v = 1) => { C.crash(x, y, 60 + 24 * v, 0.9 * v); C.boomp(x, y, 1.8 * v); C.hop(x, y, 260, 10); C.shiver(x, y, 340, 0.6); C.quake(x, y, 0.5 * v, 700); C.snd('boomsub', {x, y, vol: 2, rate: 0.55}); if (host) { C.smashAhead(x, y, 40, 420); C.rattle(x, y, 150); this._break(k, i, x, y, 48); } };
    if (k.act === 'stomp') {
      if (at(0.02)) { say(0.5, 2.4); const near = [0, 112], mid = [112, 232], far = [232, 356], O = e & 1 ? [[mid], [near, far], [mid]] : [[near], [mid], [near, far]]; O.forEach((L, n) => { for (const [r0, r1] of L) zone({r0, r1, t: A.beats[n], dmg: 40}); }); }
      for (const b of A.beats) { if (at(b - 0.24)) C.snd('heavyswing', {x, y, vol: 1.6, rate: 0.5}); if (at(b)) beat(1); }
    } else if (k.act === 'wedge') {
      if (at(0.02)) { say(0.44, 2.6); const a0 = e * 0.37; A.beats.forEach((b, n) => { for (let q = 0; q < 4; q++) zone({r0: 24, r1: 330, a: a0 + q * TAU / 4 + (n % 2) * TAU / 8 + (n > 1 ? TAU / 16 : 0), w: TAU / 17, t: b, dmg: 40}); }); }
      if (at(A.hit - 0.12)) C.snd('heavyswing', {x, y, vol: 1.8, rate: 0.45}); if (at(A.hit)) beat(0.9); for (const b of A.beats) if (at(b)) { C.quake(x, y, 0.5, 800); C.snd('explosionsmall', {x, y, vol: 1.6, rate: 0.5}); }
    } else if (k.act === 'roll') {
      if (at(0.1)) { say(0.56, 2); C.snd('blockbreak', {x, y, vol: 2, rate: 0.5}); C.dust(x, y, 20); } if (t < A.hit && m(12)) C.grit(x + rnd(-30, 30), y + rnd(-14, 14)); if (at(0.45)) C.split(x + c * 16, y + s * 12, true);
      if (at(A.hit)) { C.snd('throwit', {x, y, vol: 2, rate: 0.45}); C.snd('heavyswing', {x, y, vol: 2, rate: 0.45}); C.boomp(x, y, 1.4); for (const o of [0, 0.36, -0.36]) this.snakes.push({x: x + Math.cos(k.a + o) * 30, y: y + Math.sin(k.a + o) * 24, a: k.a + o, v: 228, turn: 0, t: 0, T: 2.7, kind: 'rock', r: 17, uid: k.uid, team, hit: new Set(), walls: 0, ph: R() * 6}); }
    } else if (k.act === 'snakes') {
      if (at(0.1)) say(0.42, 2.6); if (t < A.on) C.quake(x, y, 0.2, 400); if (at(A.on)) { C.crash(x, y, 50, 0.6); C.snd('explosionfire', {x, y, vol: 1.6, rate: 0.5}); C.boomp(x, y, 1.6); const n = 3 + Math.min(3, people(this, team).length); for (let q = 0; q < n; q++) { const a = e * 0.37 + q * TAU / n; this.snakes.push({x: x + Math.cos(a) * 24, y: y + Math.sin(a) * 18, a, v: 146 + 9 * (q % 3), turn: 1.5, t: 0, T: 4.4 + 0.25 * q, kind: 'fire', r: 11, uid: k.uid, team, n: q, hit: new Set(), ph: q, tail: []}); } }
    } else if (k.act === 'comet') {
      if (at(0.05)) { C.snd('scuff', {x, y, vol: 1.6, rate: 0.5}); this.zones.push({x: k.tx, y: k.ty, r0: 0, r1: 84, a: 0, w: 9, t: A.hit, T: A.hit, kind: 'fire', uid: k.uid, team, dmg: 0, safe: null}); } if (at(A.wind)) { say(0.5, 2.8); C.snd('heavyswing', {x, y, vol: 1.8, rate: 0.42}); C.snd('explosionfire', {x, y, vol: 1.2, rate: 0.8}); C.dust(x, y, 26); C.boomp(x, y, 1.4); this.waves.push({x, y, a: 0, w: 9, t: 0, T: 0.35, r: 90}); } if (at(A.back)) C.snd('explosionretro', {x: k.tx, y: k.ty, vol: 1.2, rate: 0.6});
      if (t > A.gone && t < A.hit && m(30)) { const a = R() * TAU, q = 84 * (0.94 + 0.12 * R()); C.grit(k.tx + Math.cos(a) * q, k.ty + Math.sin(a) * q * 0.8); }
      if (at(A.hit)) { const last = e > 1; C.crash(x, y, 104, 1.2); C.boomp(x, y, 2.6); C.hop(x, y, 280, 12); C.shiver(x, y, 420, 1); C.quake(x, y, 0.8, 900); C.snd('explosion', {x, y, vol: 1.5, rate: 0.6}); C.snd('explosionfire', {x, y, vol: 1.6, rate: 0.6}); this.waves.push({x, y, a: 0, w: 9, t: 0, T: 0.5, r: last ? 230 : 160});
        this._hits(k, i, x, y, 84, (v, d) => { const f = 1 - clamp((d - 26) / 86, 0, 0.7), l = Math.hypot(v.x - x, v.y - y) || 1, nx = (v.x - x) / l, ny = (v.y - y) / l; C.hurt(v, {dmg: (v.w ? 58 : 150) * f, part: R() < 0.6 ? 'torso' : 'legL', burn: 0.3, frac: 0.5 * f, dx: nx, dy: ny, cause: 'kan'}); C.fell(v, nx, ny, 1 + 2 * f); C.burn(v); C.jar(v, 0.4 * f, Math.atan2(ny, nx)); }, true);
        if (host) { this._break(k, i, x, y, 76); C.smashAhead(x, y, 56, 700); C.rattle(x, y, 170); for (let q = 0; q < (last ? 10 : 5); q++) { const a = q / (last ? 10 : 5) * TAU + e; C.fire(x + Math.cos(a) * 62, y + Math.sin(a) * 46, 10, 4); } } if (last) this.rings.push({x, y, r: 26, v: 165, max: 430, team, gaps: [0, 1, 2].map(z => k.a + z * TAU / 3), w: 0.36, hit: new Set()}); }
    } else if (k.act === 'cross') {
      if (at(0.05)) { say(0.4, 2.8); C.snd('ignite', {x, y, vol: 1.8, rate: 0.4}); A.beats.forEach((b, n) => { for (let q = 0; q < 4; q++) lance(x, y, e * 0.37 + q * TAU / 8 + n * TAU / 24, b, {wd: 11, L: 400, dmg: 30, show: 0.85}); }); } for (const b of A.beats) if (at(b)) { beat(0.8); C.snd('explosionfire', {x, y, vol: 1.8, rate: 0.7}); }
    } else if (k.act === 'nova') {
      if (at(0.3)) { for (const [r, v, d] of [[0.3, 3, 0], [0.24, 2.8, 0.5]]) say(r, v, d); C.snd('boomsub', {x, y, vol: 2, rate: 0.4}); if (host) { const L = [], put = (X, Y) => { for (let n = 0; n < 40; n++) { const a = R() * TAU, r = n * 3, q = X + Math.cos(a) * r, w = Y + Math.sin(a) * r * 0.8; if (H.canStand(q, w) && L.every(p => Math.hypot(p[0] - q, p[1] - w) > 70)) { L.push([N(q), N(w)]); return; } } }; for (const w of people(this, team).slice(0, 8)) { const a = R() * TAU, r = rnd(70, 135); put(w.x + Math.cos(a) * r, w.y + Math.sin(a) * r * 0.85); } for (let n = 0; n < 2; n++) { const a = R() * TAU, r = rnd(80, 210); put(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.85); } const M = [k.uid, 'havens', L]; this._more(M); this.C.tell(M); } }
      if (t < A.hit) { C.quake(x, y, 0.06 + 0.4 * Math.pow(t / A.hit, 2), 800); if (m(2 + t * 2)) { C.snd('boomsub', {x, y, vol: 0.8 + t * 0.3, rate: 0.5 + t * 0.2}); C.hop(x, y, 300, 2 + 2 * t); } if (m(14)) { const a = R() * TAU, r = rnd(90, 320); C.gust(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.7, a + Math.PI); } } if (at(A.hit - 0.9)) C.snd('zombieidle', {x, y, vol: 3.4, rate: 0.36}); if (at(A.hit - 0.3)) C.snd('heavyswing', {x, y, vol: 2, rate: 0.3});
      if (at(A.hit)) { C.snd('explosion', {x, y, vol: 1.9, rate: 0.42}); C.snd('glassbreak', {x, y, vol: 1.6, rate: 0.4}); C.snd('boomcrack', {x, y, vol: 1.8, rate: 0.5}); C.boomp(x, y, 3.4); C.quake(x, y, 1, 1400); C.shiver(x, y, 900, 1.6); C.hop(x, y, 420, 14); this.white = 1; for (const q of [0, 0.12, 0.24]) this.waves.push({x, y, a: 0, w: 9, t: -q, T: 0.8, r: 480}); if (host) { this._break(k, i, x, y, 120); C.rattle(x, y, 420); } }
    } else if (k.act === 'lances') {
      if (at(0.1)) { say(0.5, 2.2); C.snd('ignite', {x, y, vol: 1.6, rate: 0.5}); } A.beats.forEach((b, n) => { if (!at(b) || !host) return; const L = []; for (const w of people(this, team).slice(0, 6)) { const X = w.x + (w.vx || 0) * (n % 2 ? 0.55 : 0.1), Y = w.y + (w.vy || 0) * (n % 2 ? 0.55 : 0.1), a = R() * Math.PI; L.push([N(X), N(Y), N(a * 100) / 100]); if (n % 2) L.push([N(X), N(Y), N((a + 1.571) * 100) / 100]); } const M = [k.uid, 'lance', L]; this._more(M); this.C.tell(M); });
    } else if (k.act === 'wells') {
      if (at(0.2)) say(0.34, 2.6); if (at(A.on)) { C.snd('explosionretro', {x, y, vol: 1.3, rate: 0.35}); if (host) { const L = people(this, team).slice(0, 5).map(w => [N(w.x + (w.vx || 0) * 0.5), N(w.y + (w.vy || 0) * 0.5)]); for (let n = 0; n < 2; n++) { const a = R() * TAU, r = rnd(110, 220); L.push([N(x + Math.cos(a) * r), N(y + Math.sin(a) * r * 0.8)]); } const M = [k.uid, 'hole', L]; this._more(M); this.C.tell(M); } }
    } else if (k.act === 'finale') {          // what held him together goes: light out of every crack, he reaches for you once more, and then it all comes out of him
      if (at(0.02)) { this._wipe(); this.falls.length = this.rings.length = this.orbs.length = this.suns.length = this.spikes.length = 0; C.snd('woodbreak', {x, y, vol: 2, rate: 0.5}); C.snd('glassbreak', {x, y, vol: 1.6, rate: 0.45}); C.maskBits(x, y); C.shakeAt(x, y, 0.8, 900); say(0.6, 3); say(0.45, 3, 0.35); }
      if (at(1.05)) { C.crash(x, y, 44, 0.6); C.snd('boomsub', {x, y, vol: 2, rate: 0.6}); } if (at(1.95)) { C.snd('heavyswing', {x, y, vol: 1.8, rate: 0.4}); say(0.36, 3); } if (at(2.1)) { C.crash(x, y + 16, 52, 0.7); C.boomp(x, y, 1.6); }
      for (const q of [0.5, 1.3, 2.3, 2.9, 3.4]) if (at(q)) { C.snd('glassbreak', {x, y, vol: 1.1, rate: 0.6 + q * 0.12}); C.snd('boomcrack', {x, y, vol: 0.9, rate: 0.7}); C.shakeAt(x, y, 0.3, 600); }
      if (at(3.55)) for (const [r, v, d] of [[0.34, 3.6, 0], [0.44, 3.2, 0.06], [0.27, 3.2, 0.4], [0.38, 3, 0.9], [0.24, 3, 1.3]]) say(r, v, d); if (t > 3.5) C.quake(x, y, 0.35 + 0.25 * (t - 3.5), 1200); if (t > 3 && m(4 + t)) { C.snd('boomsub', {x, y, vol: 1 + t * 0.2, rate: 0.5 + t * 0.12}); C.hop(x, y, 340, 4 + t); }
      if (at(A.T - 0.12)) { C.snd('explosion', {x, y, vol: 2, rate: 0.4}); C.snd('explosionretro', {x, y, vol: 1.8, rate: 0.4}); C.boomp(x, y, 3.6); C.quake(x, y, 1, 2000); C.shiver(x, y, 1400, 2.4); this.white = 1; for (const q of [0, 0.15, 0.3]) this.waves.push({x, y, a: 0, w: 9, t: -q, T: 1.1, r: 620}); if (host) this._break(k, i, x, y, 130); }
    }
    return true;
  };
  /** told by whoever runs him */
  P._more = function (m) {
    const t = m[1], j = this.C.index(m[0]), team = j >= 0 ? this.C.horde.team[j] : 1, k = this.by.get(m[0]);
    if (t === 'havens') { const A = ACT.nova, x = j >= 0 ? this.C.horde.x[j] : 0, y = j >= 0 ? this.C.horde.y[j] : 0, T = Math.max(0.5, A.hit - (k && k.act === 'nova' ? k.t : 0.3)); this.zones.push({x, y, r0: 0, r1: 640, a: 0, w: 9, t: T, T, kind: 'cold', uid: m[0], team, dmg: 96, safe: m[2]}); for (const [X, Y] of m[2]) this.C.snd('ignite', {x: X, y: Y, vol: 0.8, rate: 1.3}); return true; }
    if (t === 'lance') { for (const [X, Y, a] of m[2]) { this.lances.push({x: X, y: Y, a, t: 0.85, T: 0.85, L: 420, wd: 9, kind: 'cold', uid: m[0], team, dmg: 36}); this.C.snd('ignite', {x: X, y: Y, vol: 0.9, rate: 1.1, merge: 0.05}); } return true; }
    if (t === 'hole') { for (const [X, Y] of m[2]) { this.wells.push({x: X, y: Y, t: 0, T: 3, r: 128, uid: m[0], team}); this.C.snd('choke', {x: X, y: Y, vol: 1, rate: 0.35}); } return true; }
    return false;
  };
  /** every frame, everywhere: what is on its way */
  P._moreWays = function (dt) {
    { let k = null; for (const q of this.by.values()) if (q.boss) k = q; if (k) { const C0 = this.C, x = k.x, y = k.y;          // lamps don't last near him, and you hear your own heart
      if (C0.popLamps) { if (k.act === 'rise') { const r = [[0.5, 90], [1.1, 170], [1.75, 270], [2.5, 400], [5.9, 560]], o = k.lampAt || 0; for (const [q, R1] of r) if (o < q && k.t >= q) C0.popLamps(x, y, R1); k.lampAt = k.t; } else if (k.act !== 'up' && k.act !== 'comet' && (k.lampT = (k.lampT || 0) - dt) <= 0) { k.lampT = 0.5; C0.popLamps(x, y, k.act === 'shift' ? 300 : 62); } }
      const m = C0.me && C0.me(); if (m && m.vit.hp > 0 && !REELED.has(k.act) && (this.beatT = (this.beatT || 0) - dt) <= 0) { const d = Math.hypot(m.x - x, m.y - y); if (d < 300) { this.beatT = 0.52 + 0.55 * d / 300; C0.snd('heartbeat', {vol: 1.5 * (1 - d / 340), rate: 0.75}); } else this.beatT = 0.3; } } }
    const C = this.B, H = C.horde; let b = null; for (const k of this.by.values()) if (k.boss) b = k; const host = b && H.own[b.i], own = (w, t) => w.team !== t && w.vit.hp > 0 && !(w.safeT > 0) && !w.hid && !w.aloft && !(w.down && w.down.dead) && C.mine({w}); this.white = Math.max(0, (this.white || 0) - dt * 0.8);
    for (let q = this.zones.length - 1; q >= 0; q--) {
      const z = this.zones[q]; if ((z.t -= dt) > 0) { if (!b || REELED.has(b.act)) this.zones.splice(q, 1); continue; } this.zones.splice(q, 1); if (!z.dmg) continue;
      if (!z.safe) for (let n = 0; n < (z.w > 3 ? 26 : 12); n++) { const a = z.w > 3 ? R() * TAU : z.a + rnd(-z.w, z.w), r = Math.sqrt(rnd(z.r0 * z.r0, z.r1 * z.r1)), X = z.x + Math.cos(a) * r, Y = z.y + Math.sin(a) * r * 0.8; if (!C.free(X, Y)) continue; if (n % 3 === 0) C.split(X, Y, true); else C.dust(X, Y, 5); this.spikes.push({x: N(X), y: N(Y), t: 0, T: 0.01, up: 0, v: n % 3, done: true}); }
      if (!z.safe) { C.snd('blockbreak', {x: z.x, y: z.y, vol: 1.6, rate: 0.6, merge: 0.05}); C.snd('explosionsmall', {x: z.x, y: z.y, vol: 1.2, rate: 0.6, merge: 0.05}); }
      for (const w of C.folk.slice()) { if (!own(w, z.team)) continue; const dx = w.x - z.x, dy = (w.y - z.y) / 0.8, d = Math.hypot(dx, dy), l = d || 1; if (d < z.r0 || d > z.r1 + 3 || z.w < 3 && Math.abs(wrap(Math.atan2(dy, dx) - z.a)) > z.w) continue; if (z.safe && z.safe.some(p => Math.hypot(w.x - p[0], (w.y - p[1]) / 0.8) < 36)) continue; if (z.safe && !C.open(z.x, z.y, w.x, w.y)) continue; const v = {w, x: w.x, y: w.y}; C.hurt(v, {dmg: z.dmg, part: R() < 0.5 ? 'torso' : 'legR', frac: 0.3, dx: dx / l, dy: dy / l, cause: 'kan'}); if (z.safe) { C.fell(v, dx / l, dy / l, 2.6); C.jar(v, 0.7, Math.atan2(dy, dx)); } else C.fell(v, dx / l, dy / l, 1.4); }
    }
    for (let q = this.lances.length - 1; q >= 0; q--) {
      const f = this.lances[q], was = f.t; f.t -= dt; if (f.t > 0 && (!b || REELED.has(b.act))) { this.lances.splice(q, 1); continue; } if (f.t < -0.32) { this.lances.splice(q, 1); continue; } if (was <= 0 || f.t > 0) continue; const c = Math.cos(f.a), s = Math.sin(f.a); C.snd(f.kind === 'cold' ? 'boomcrack' : 'explosionfire', {x: f.x, y: f.y, vol: 1.2, rate: f.kind === 'cold' ? 1.3 : 0.9, merge: 0.05}); C.shakeAt(f.x, f.y, 0.35, 400);
      for (let u = -f.L; u <= f.L; u += 46) { const X = f.x + c * u, Y = f.y + s * u; if (!C.free(X, Y)) continue; C.grit(X, Y); if (f.kind === 'fire') { C.blaze(X, Y); if (host && R() < 0.35) C.fire(X, Y, 8, 2.6); } else C.dust(X, Y, 3); }
      for (const w of C.folk.slice()) { if (!own(w, f.team)) continue; const dx = w.x - f.x, dy = w.y - f.y, u = dx * c + dy * s, o = dx * -s + dy * c; if (Math.abs(u) > f.L || Math.abs(o) > f.wd + 3) continue; const g = Math.sign(o) || 1, v = {w, x: w.x, y: w.y}; if (w._lanceT > H.time) continue; w._lanceT = H.time + 0.25; C.hurt(v, {dmg: f.dmg, part: R() < 0.6 ? 'torso' : 'armL', burn: 0.3, dx: -s * g, dy: c * g, cause: 'fire'}); C.fell(v, -s * g, c * g, 1.5); if (f.kind === 'fire') C.burn(v); }
    }
    for (let q = this.snakes.length - 1; q >= 0; q--) {
      const f = this.snakes[q], x0 = f.x, y0 = f.y; f.t += dt; if (f.turn) { const w = snakeAim(this, f.n, f.team); if (w && f.t < f.T - 0.5) f.a += clamp(wrap(Math.atan2(w.y - f.y, w.x - f.x) - f.a), -f.turn * dt, f.turn * dt); } const c = Math.cos(f.a), s = Math.sin(f.a), sp = f.v * (f.turn ? Math.min(1, 0.45 + f.t) : 1); f.x += c * sp * dt; f.y += s * sp * dt * 0.9; f.ph += dt * 9; let over = f.t > f.T || !b;
      if (f.kind === 'rock') {
        if (Math.floor(f.t * 9) !== Math.floor((f.t - dt) * 9)) { C.dust(f.x - c * 10, f.y - s * 8, 5); C.shakeAt(f.x, f.y, 0.1, 200); C.snd('blockbreak', {x: f.x, y: f.y, vol: 0.5, rate: 0.5, merge: 0.05}); }
        if (!C.open(x0, y0, f.x + c * 12, f.y + s * 10)) { f.walls++; C.crash(f.x, f.y, 40, 0.5); if (host) { this._break(b, b.i, f.x + c * 18, f.y + s * 15, 26, c, s); C.smashAhead(f.x, f.y, 24, 900); } if (f.walls > 2) over = true; }
      } else { f.tail.unshift([f.x, f.y]); if (f.tail.length > 42) f.tail.length = 42; if (Math.floor(f.t * 5) !== Math.floor((f.t - dt) * 5)) { C.snd('ignite', {x: f.x, y: f.y, vol: 0.6, rate: 0.7, merge: 0.05}); if (host && Math.floor(f.t * 5) % 3 === 0) C.fire(f.x, f.y, 7, 2.4); } if (!C.open(x0, y0, f.x, f.y)) over = true; }
      for (const w of C.folk.slice()) { if (!own(w, f.team) || f.hit.has(w)) continue; const dx = w.x - f.x, dy = (w.y - f.y) / 0.8, d = Math.hypot(dx, dy); if (d > f.r + 6) continue; f.hit.add(w); const v = {w, x: w.x, y: w.y}, o = (dx * -s + dy * c > 0 ? 1 : -1); if (f.kind === 'rock') { C.hurt(v, {dmg: 48, part: 'torso', frac: 0.5, dx: c, dy: s, cause: 'kan'}); C.fell(v, c * 0.8 - s * 0.5 * o, s * 0.8 + c * 0.5 * o, 2.8); C.snd('meleecrush', {x: w.x, y: w.y, vol: 1.6, rate: 0.6}); C.jar(v, 0.4, f.a); } else over = true; }
      if (!over) continue; this.snakes.splice(q, 1); const x = f.x, y = f.y; if (f.kind === 'rock') { C.crash(x, y, 46, 0.6); C.dust(x, y, 20); continue; } C.snd('explosionfire', {x, y, vol: 1.5, rate: 0.8}); C.snd('explosionsmall', {x, y, vol: 1, rate: 0.8}); C.boomp(x, y, 1.2); C.blaze(x, y); C.dust(x, y, 12); C.shakeAt(x, y, 0.4, 260); this.waves.push({x, y, a: 0, w: 9, t: 0, T: 0.3, r: 56}); if (host) { C.fire(x, y, 11, 4); C.smashAhead(x, y, 22, 300); } for (const w of C.folk.slice()) { if (!own(w, f.team)) continue; const dx = w.x - x, dy = (w.y - y) / 0.8, d = Math.hypot(dx, dy), l = d || 1; if (d > 42) continue; const v = {w, x: w.x, y: w.y}; C.hurt(v, {dmg: 36 * (1 - 0.5 * d / 42), part: R() < 0.5 ? 'torso' : 'legL', burn: 0.5, dx: dx / l, dy: dy / l, cause: 'fire'}); C.fell(v, dx / l, dy / l, 1.8); C.burn(v); }
    }
    for (let q = this.wells.length - 1; q >= 0; q--) {
      const f = this.wells[q]; f.t += dt; const u = f.t / f.T, m = z => Math.floor(f.t * z) !== Math.floor((f.t - dt) * z); if (!b) { this.wells.splice(q, 1); continue; } if (f.t < f.T) { if (m(4)) C.snd('heavyswing', {x: f.x, y: f.y, vol: 0.7, rate: 0.4 + u * 0.4, merge: 0.05}); if (m(12)) { const a = R() * TAU, r = rnd(40, f.r); C.gust(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r * 0.8, a + Math.PI); } if (m(8)) for (const w of C.folk) { if (!own(w, f.team) || w.down) continue; const dx = f.x - w.x, dy = f.y - w.y, d = Math.hypot(dx, dy) || 1; if (d < f.r && d > 4) C.drag(w, dx / d, dy / d, (17 + 15 * u) * (1 - 0.55 * d / f.r)); } continue; }
      this.wells.splice(q, 1); const x = f.x, y = f.y; C.snd('explosion', {x, y, vol: 1.3, rate: 0.7}); C.snd('glassbreak', {x, y, vol: 1, rate: 0.6}); C.boomp(x, y, 1.8); C.hop(x, y, 160, 8); C.shakeAt(x, y, 0.6, 420); C.dust(x, y, 20); this.waves.push({x, y, a: 0, w: 9, t: 0, T: 0.4, r: 110}); if (host) { this._break(b, b.i, x, y, 40); C.smashAhead(x, y, 34, 600); } for (const w of C.folk.slice()) { if (!own(w, f.team)) continue; const dx = w.x - x, dy = (w.y - y) / 0.8, d = Math.hypot(dx, dy), l = d || 1; if (d > 64) continue; const v = {w, x: w.x, y: w.y}; C.hurt(v, {dmg: 62 * (1 - 0.5 * d / 64), part: 'torso', frac: 0.3, dx: dx / l, dy: dy / l, cause: 'kan'}); C.fell(v, dx / l, dy / l, 2.8); C.jar(v, 0.4, Math.atan2(dy, dx)); }
    }
  };
  /** what would still come down is off when he's hurt badly enough */
  const REELED = new Set(['parried', 'shift', 'finale', 'die']);
})(typeof window !== 'undefined' ? window : globalThis);
