/*
 * kan.js — the Kan Tiki: a giant among the dead. He is one of the horde (horde.kind[i] === 1), so everything that sees, shoots, hits or burns a zombie does so to him;
 * but he does his own thinking, moves by his own rules, and has his own pictures (kanart.js).
 *
 * Whoever runs the world decides what he does and tells the others: 'kn', uid, what, where, which way. From then on every computer plays the same scene by itself, and each
 * looks after its own people in it: whether they were in the way, how much it hurt, where they flew. That way nobody is hit by something that he had already got away from.
 *
 *   const K = new Kans(C)          C: the world (game.js)
 *   K.think(i, dt, players)        from horde.update, only where he's run: walks, chooses, moves
 *   K.update(dt)                   every frame, everywhere: the scene that's on, whom he holds, what is in the air
 *   K.look(i) -> {hurt, view, flip, anim, f}      the picture he is in
 *   K.hurt(i, dmg)                 what he just took (for losing his footing)
 *   K.hear(m)                      told by somebody else
 */
(function (global) {
  'use strict';
  const TAU = Math.PI * 2, R = Math.random, rnd = (a, b) => a + R() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = a => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };
  const HP = 2600, BODY = 17, REACH = 440;
  /** T: how long it takes; fr: from when on which picture; hit: when it lands. cd: seconds before he does it again */
  const ACT = {
    roar: {T: 2.2, a: 'roar', fr: [0, 0, 0.2, 1, 0.42, 2, 0.52, 3, 0.62, 4, 0.72, 5, 0.82, 2, 0.92, 3, 1.02, 4, 1.12, 5, 1.22, 2, 1.32, 3, 1.42, 4, 1.52, 5, 1.7, 6, 1.95, 7], cd: 26},
    point: {T: 1.05, a: 'point', fr: [0, 0, 0.16, 1, 0.34, 2, 0.62, 1, 0.88, 3], cd: 13},
    punch: {T: 1.02, a: 'punch', fr: [0, 0, 0.12, 1, 0.34, 2, 0.5, 3, 0.6, 4, 0.74, 5, 0.9, 6], hit: 0.5, cd: 1.2},
    slam: {T: 2, a: 'slam', fr: [0, 0, 0.16, 1, 0.36, 2, 0.62, 3, 1.0, 4, 1.07, 5, 1.3, 6, 1.6, 7, 1.82, 8], hit: 1.07, cd: 15},
    charge: {T: 3.2, wind: 0.85, cd: 11},
    grab: {T: 1.15, a: 'grab', fr: [0, 0, 0.14, 1, 0.5, 2, 0.6, 3, 0.8, 4, 1, 5], hit: 0.5, cd: 8},
    pick: {T: 0.82, a: 'pick', fr: [0, 0, 0.2, 1, 0.5, 2, 0.68, 3], hit: 0.42, cd: 0},
    hold: {T: 1.1, a: 'hold'},
    toss: {T: 0.95, a: 'throw', fr: [0, 0, 0.12, 1, 0.34, 2, 0.4, 3, 0.58, 4, 0.78, 5], hit: 0.36, cd: 7},
    hurt: {T: 1.55, a: 'hurt', fr: [0, 0, 0.14, 1, 0.55, 2, 1.1, 3]},
    die: {T: 3.6, a: 'die', fr: [0, 0, 0.3, 1, 1.0, 2, 1.2, 3, 1.45, 4, 1.95, 5, 2.55, 6, 2.68, 7, 2.86, 8]},
  };
  const frameAt = (fr, t) => { let f = 0; for (let k = 0; k < fr.length; k += 2) if (t >= fr[k]) f = fr[k + 1]; return f; };

  class Kans {
    constructor(C) { this.C = C; this.by = new Map(); this.air = []; this.dead = []; this.kinds = new Map(); }
    clear() { for (const k of this.by.values()) this._letGo(k); this.by.clear(); this.air.length = 0; this.dead.length = 0; this.kinds.clear(); }
    /** that zombie is one now */
    make(i, players = 1) {
      const H = this.C.horde, uid = H.uid[i]; this.kinds.set(uid, 1); H.kind[i] = 1; H.arm[i] = 0; H.miss[i] = 0; H.hp[i] = H.maxHp; H.tough[i] = HP / H.maxHp * (1 + 0.45 * Math.max(0, players - 1)); H.sprinter[i] = 0; return this.of(i);
    }
    of(i) {
      const H = this.C.horde, uid = H.uid[i]; let k = this.by.get(uid);
      if (!k) { k = {uid, i, act: '', t: 0, a: 0, face: 0, cd: {slam: 4, charge: 3, grab: 2, toss: 3, roar: 0, point: 6, punch: 0}, gap: 0.6, poise: 0, poiseT: 0, hurtCd: 0, stage: 0, seen: false, got: null, step: 0, hx: 1, hy: 0, ph: 0, x: H.x[i], y: H.y[i], flash: 0, growlT: rnd(1, 4), hp: H.hp[i], said: 0}; this.by.set(uid, k); }
      k.i = i; return k;
    }
    stageOf(i) { const h = this.C.horde.hp[i]; return h > 66 ? 0 : h > 33 ? 1 : 2; }
    look(i) {
      const H = this.C.horde, k = this.of(i), f = H.face[i], view = f === 0 ? 'd' : f === 3 ? 'u' : 's', q = {hurt: this.stageOf(i), view, flip: f === 1, anim: 'idle', f: 0, tint: k.flash > 0 ? 1.7 : 1};
      const A = ACT[k.act]; if (A && A.fr) { q.anim = A.a; q.f = frameAt(A.fr, k.t); return q; }
      if (k.act === 'charge') { q.anim = 'charge'; q.f = k.t < A.wind ? (Math.floor(k.t * 5) % 2) * 3 : Math.floor(k.ph * 6) % 6; return q; }
      if (k.act === 'hold') { q.anim = 'hold'; q.f = Math.floor(k.t * 7) % 8; return q; }
      if (k.v > 9) { q.anim = 'walk'; q.f = Math.floor(k.ph * 8) % 8; } else q.f = Math.floor((k.idle = (k.idle || 0)) * 5) % 6;
      return q;
    }

    // ------------------------------------------------------------ what's happening to him
    hurt(i, d) {
      const C = this.C, H = C.horde, k = this.of(i); k.flash = 0.06; if (k.act === 'die' || !H.own[i]) return;
      k.poise += d * (k.act === 'hold' ? 1.8 : 1); k.poiseT = 2.4; k.woke = true;
      if (H.hp[i] <= 1) { H.hp[i] = 1; this.start(i, 'die'); return; }
      if (k.poise > 8 && k.hurtCd <= 0 && k.act !== 'roar' && k.act !== 'hurt') { k.poise = 0; k.hurtCd = 10; this.start(i, 'hurt'); }
    }
    /** (only where he's run) it begins, for everybody */
    start(i, act, o = {}) {
      const C = this.C, H = C.horde, k = this.of(i), a = o.a === undefined ? k.a : o.a, m = [k.uid, act, Math.round(H.x[i] * 10) / 10, Math.round(H.y[i] * 10) / 10, Math.round(a * 1000) / 1000, o.x === undefined ? 0 : Math.round(o.x), o.y === undefined ? 0 : Math.round(o.y), o.w ? o.w.nid || 0 : 0, o.z || 0, o.e === undefined ? -1 : o.e];
      this._begin(k, m, o.w); C.tell(m);
    }
    hear(m) {
      const C = this.C; if (m[1] === 'got') { this._got(m); return; } const i = C.index(m[0]); if (i < 0) return; if (!this.by.has(m[0])) this.make(i); const k = this.of(i); if (m[1] === 'end') { if (k.act !== 'die') this._stop(k); return; } if (m[1] === 'wall') { C.hitWall(m[2] + Math.cos(m[4]) * 16, m[3] + Math.sin(m[4]) * 12); return; } if (!ACT[m[1]]) return; this._begin(k, m, m[7] ? C.folk.find(w => w.nid === m[7]) || null : null);
    }
    _begin(k, m, w) {
      const [, act, , , a, x, y, , z, e] = m, C = this.C, H = C.horde, keep = act === 'toss' || act === 'hold'; if (!keep && k.got) this._letGo(k, act === 'hurt' || act === 'die');
      k.act = act; k.t = 0; k.a = a; k.tx = x; k.ty = y; k.done = 0; k.ran = 0; k.bit = new Set(); if (act !== 'die' && act !== 'hurt') this._face(k, a); const at = {x: H.x[k.i], y: H.y[k.i]};
      if (act === 'pick') k.want = z ? {uid: z} : {e}; if (act === 'hold' && w) { k.got = {w}; k.want = null; } if (ACT[act].cd) k.cd[act] = ACT[act].cd * rnd(0.85, 1.15) * (1 - 0.14 * this.stageOf(k.i));
      const say = (rate, vol, delay = 0) => C.snd('zombieidle', {...at, vol, rate: rate * rnd(0.95, 1.05), delay});
      if (act === 'roar') { say(0.42, 1.1); } else if (act === 'slam') { say(0.55, 2); } else if (act === 'charge') { say(0.6, 2.2); say(0.5, 1.6, 0.35); } else if (act === 'punch') say(0.72, 1.4); else if (act === 'grab') say(0.66, 1.7); else if (act === 'pick') say(0.6, 1.3); else if (act === 'point') { say(0.5, 1.9, 0.14); say(0.46, 1.6, 0.4); } else if (act === 'hurt') { say(0.85, 2.2); } else if (act === 'die') { say(0.5, 2.6); say(0.4, 2.6, 0.45); say(0.34, 2.2, 1.0); }
    }
    _face(k, a) { this.C.horde.face[k.i] = global.MOVE.dirOf(Math.cos(a), Math.sin(a)); }

    // ------------------------------------------------------------ whoever runs him: where to, and what next
    think(i, dt, players) {
      const C = this.C, H = C.horde, k = this.of(i), x = H.x, y = H.y, st = this.stageOf(i); for (const q in k.cd) if (k.cd[q] > 0) k.cd[q] -= dt; if (k.hurtCd > 0) k.hurtCd -= dt; if (k.poiseT > 0 && (k.poiseT -= dt) <= 0) k.poise = 0; if (H.mireT[i] > 0) H.mireT[i] -= dt * 2;
      let P = null, best = 1e9; for (const Q of players) { if (Q.team === H.team[i] || Q.off && Q.off() || Q.over && Q.over()) continue; const d = Math.hypot(Q.x - x[i], Q.y - y[i]) * (Q === k.foe ? 0.75 : 1); if (d < best) { best = d; P = Q; } } k.foe = P;
      if (st > k.stage && k.act !== 'die' && k.act !== 'hold' && k.act !== 'toss') { k.stage = st; k.cd.roar = 0; this.start(i, 'roar'); return; }
      if (k.act) { this._moving(k, i, dt, P); return; }
      if (!H.active || !P) { this._go(k, i, 0, 0, dt); return; }
      const dx = P.x - x[i], dy = P.y - y[i], d = Math.hypot(dx, dy) || 1, sees = H._sees(x[i], y[i], P.gx === undefined ? P.x : P.gx, P.gy === undefined ? P.y : P.gy), a = Math.atan2(dy, dx); k.gap -= dt;
      if (sees && d < 330 && !k.seen) { k.seen = true; this.start(i, 'roar', {a}); return; }
      if (k.gap <= 0 && H.attacks && sees) { const c = this._choose(k, i, P, d, a, st, players); if (c) { k.gap = rnd(0.5, 1) * (1 - 0.22 * st); this.start(i, c[0], c[1]); return; } }
      // walking: straight at him in plain sight, otherwise the way round that everybody takes
      let ix = dx / d, iy = dy / d; if (d < 30 && sees) { this._go(k, i, 0, 0, dt); k.a = a; this._face(k, a); return; }
      if (!sees || !H._clear(x[i], y[i], P.x, P.y)) { const f = [0, 0], F = H.F[H.fieldOf && H.fieldOf[players.indexOf(P)] || 0]; H.flowAt(F, x[i], y[i], f); if (f[0] || f[1]) { ix = f[0]; iy = f[1]; } }
      this._through(k, i, ix, iy, 0); this._go(k, i, ix, iy, dt, 50 + 9 * st);
    }
    /** what to do about somebody that near */
    _choose(k, i, P, d, a, st, players) {
      const C = this.C, H = C.horde, x = H.x[i], y = H.y[i], L = [], add = (w, act, o) => { if (w > 0 && !(k.cd[act] > 0) && act !== k.last) L.push([w, act, o]); }; let close = 0; for (const Q of players) if (Q.team !== 1 && !(Q.off && Q.off()) && Math.hypot(Q.x - x, Q.y - y) < 86) close++;
      if (d < 54) add(5, 'punch', {a}); if (d < 92) add(2 + 2 * close, 'slam', {a}); if (d < 84 && !P.down) add(3, 'grab', {a});
      if (d > 105 && d < 360 && H._clear(x, y, P.x, P.y)) add(4, 'charge', {a, x: P.x, y: P.y});
      if (d > 84 && d < 330 && !(k.cd.toss > 0)) { const z = this._zombieNear(i, 54); if (z) add(3.4, 'pick', {a, z}); const e = C.lumpNear(x, y, 46); if (e) add(3, 'pick', {a, e: e.n}); }
      const n = this._pack(i, REACH); if (n >= 3) { add(2.4, 'roar', {a}); add(1.6, 'point', {a, x: P.x, y: P.y}); }
      if (!L.length) return null; let q = R() * L.reduce((s, v) => s + v[0], 0); for (const v of L) if ((q -= v[0]) <= 0) { k.last = v[1] === 'punch' ? '' : v[1]; return [v[1], v[2]]; } return null;
    }
    _pack(i, r) { const H = this.C.horde; let n = 0; for (let j = 0; j < H.count; j++) if (j !== i && H.alive[j] && !H.kind[j] && H.team[j] === H.team[i] && Math.abs(H.x[j] - H.x[i]) < r && Math.abs(H.y[j] - H.y[i]) < r) n++; return n; }
    _zombieNear(i, r) { const H = this.C.horde; let b = 0, bd = r; for (let j = 0; j < H.count; j++) { if (j === i || !H.alive[j] || H.kind[j] || H.down[j] || H.aloft[j]) continue; const d = Math.hypot(H.x[j] - H.x[i], H.y[j] - H.y[i]); if (d < bd) { bd = d; b = H.uid[j]; } } return b; }
    /** gets up to speed and slows down like something that weighs a quarter of a ton */
    _go(k, i, ix, iy, dt, sp = 0) {
      const H = this.C.horde; if (H.mireT[i] > 0) sp *= 0.7; const tx = ix * sp, ty = iy * sp, dx = tx - H.vx[i], dy = ty - H.vy[i], l = Math.hypot(dx, dy), m = (sp > 120 ? 520 : 260) * dt, q = l > m ? m / l : 1; H.vx[i] += dx * q; H.vy[i] += dy * q; H.x[i] += H.vx[i] * dt; H.y[i] += H.vy[i] * dt; H._walls(i);
      const v = Math.hypot(H.vx[i], H.vy[i]); if (v > 8 && !k.act) { k.hx += (H.vx[i] / v - k.hx) * Math.min(1, dt * 6); k.hy += (H.vy[i] / v - k.hy) * Math.min(1, dt * 6); const f = global.MOVE.dirOf(k.hx, k.hy); if (f !== H.face[i] && (k.turnT = (k.turnT || 0) + dt) > 0.12) { H.face[i] = f; k.turnT = 0; } }
      H.anim[i] = v > 8 ? 1 : 0;
      // whoever stands in his way is pushed aside
      const n = H.query(H.x[i] - 24, H.y[i] - 16, H.x[i] + 24, H.y[i] + 16, this._q || (this._q = new Int32Array(64))); for (let c = 0; c < n; c++) { const j = this._q[c]; if (j === i || !H.alive[j] || H.down[j] || H.aloft[j]) continue; const ex = H.x[j] - H.x[i], ey = (H.y[j] - H.y[i]) / 0.6, e = Math.hypot(ex, ey) || 1; if (e < 23) { const p = Math.min(2.4, (23 - e) * 0.4); H.x[j] += ex / e * p; H.y[j] += ey / e * p * 0.6; H._walls(j); } }
    }
    /** doors, fences and furniture don't stop him for long. hard: running (all of it goes at once) */
    _through(k, i, ix, iy, hard) {
      const C = this.C, H = C.horde, x = H.x[i], y = H.y[i]; if (!hard && (k.bashT = (k.bashT || 0) - 0.016) > 0) return 0; let n = 0; const D = C.doors.ahead(x, y, ix, iy, hard ? 30 : 22);
      if (D) { C.smashDoor(D, x, y, ix, iy); k.bashT = 0.7; n++; } n += C.smashAhead(x + ix * (hard ? 18 : 13), y + iy * (hard ? 14 : 10), hard ? 17 : 11, hard ? 900 : 90); if (n) k.bashT = 0.7; return n;
    }
    /** the part of a scene that moves him, or that only one computer may decide */
    _moving(k, i, dt, P) {
      const C = this.C, H = C.horde, A = ACT[k.act], c = Math.cos(k.a), s = Math.sin(k.a);
      if (k.act === 'punch') { if (k.t < 0.34 && P) { k.a += clamp(wrap(Math.atan2(P.y - H.y[i], P.x - H.x[i]) - k.a), -2.4 * dt, 2.4 * dt); } this._go(k, i, c, s, dt, k.t > 0.4 && k.t < 0.62 ? 135 : 0); }
      else if (k.act === 'grab') { if (k.t < 0.4 && P) k.a += clamp(wrap(Math.atan2(P.y - H.y[i], P.x - H.x[i]) - k.a), -3 * dt, 3 * dt); this._go(k, i, c, s, dt, k.t > 0.42 && k.t < 0.66 ? 190 : 0); }
      else if (k.act === 'charge') {
        if (k.t < A.wind) { if (P) { k.a += clamp(wrap(Math.atan2(P.y - H.y[i], P.x - H.x[i]) - k.a), -3 * dt, 3 * dt); } this._go(k, i, -c, -s, dt, k.t > 0.3 ? 14 : 0); this._face(k, k.a); return; }
        if (P && k.t < A.wind + 0.9) k.a += clamp(wrap(Math.atan2(P.y - H.y[i], P.x - H.x[i]) - k.a), -0.55 * dt, 0.55 * dt); const x0 = H.x[i], y0 = H.y[i], v0 = Math.hypot(H.vx[i], H.vy[i]); this._through(k, i, c, s, 1); this._go(k, i, c, s, dt, 262 + 20 * this.stageOf(i)); k.ran += Math.hypot(H.x[i] - x0, H.y[i] - y0);
        const got = Math.hypot(H.x[i] - x0, H.y[i] - y0) / dt; if (v0 > 150 && got < v0 * 0.35) { C.hitWall(H.x[i] + c * 16, H.y[i] + s * 12); C.tell([k.uid, 'wall', H.x[i], H.y[i], k.a]); k.hurtCd = 6; H.vx[i] = -c * 60; H.vy[i] = -s * 50; this.start(i, 'hurt'); return; }          // (straight into a wall: that's when you have him)
        const past = P && (P.x - H.x[i]) * c + (P.y - H.y[i]) * s < -30; if (k.ran > 420 || past && k.ran > 60) { k.t = A.T; }
      }
      else if (k.act === 'hold') { const Q = this._mark(k, i, P); if (Q) { const a = Math.atan2(Q[1] - H.y[i], Q[0] - H.x[i]); this._go(k, i, Math.cos(a), Math.sin(a), dt, 26); this._face(k, a); if (k.t > 0.95) { this.start(i, 'toss', {a, x: Q[0], y: Q[1]}); return; } } else this._go(k, i, 0, 0, dt); }
      else this._go(k, i, 0, 0, dt);
      if (k.t < A.T) return; const was = k.act;
      if (was === 'die') { this.kinds.delete(k.uid); this.by.delete(k.uid); C.dies(i); return; }
      if (was === 'pick') { if (k.got && P) { const Q = this._mark(k, i, P) || [P.x, P.y]; this.start(i, 'toss', {a: Math.atan2(Q[1] - H.y[i], Q[0] - H.x[i]), x: Q[0], y: Q[1]}); return; } }
      if (was === 'grab' && k.got) { this.start(i, 'hold', {w: k.got.w}); return; }
      if (was === 'punch' && P && this.stageOf(i) > 0 && !k.second && Math.hypot(P.x - H.x[i], P.y - H.y[i]) < 74) { k.second = true; this.start(i, R() < 0.35 && !(k.cd.slam > 0) ? 'slam' : 'punch', {a: Math.atan2(P.y - H.y[i], P.x - H.x[i])}); return; }
      if (was !== 'punch' || k.second) k.second = false; this._stop(k); C.tell([k.uid, 'end']);
    }
    /** whom, or what, to throw it at: somebody else first, then the nearest wall, then just away */
    _mark(k, i, P) {
      const C = this.C, H = C.horde, x = H.x[i], y = H.y[i], me = k.got && k.got.w; if (!me) return P ? [P.x + (P.vx || 0) * 0.35, P.y + (P.vy || 0) * 0.35] : null;
      let b = null, bd = 260; for (const w of C.folk) { if (w === me || w.team === H.team[i] || w.vit.hp <= 0 || w.down || w.safeT > 0) continue; const d = Math.hypot(w.x - x, w.y - y); if (d < bd && d > 40 && C.open(x, y, w.x, w.y)) { bd = d; b = [w.x, w.y]; } } if (b) return b; if (k.away) return k.away;
      let w = null, wd = 999; for (let q = 0; q < 16; q++) { const a = q / 16 * TAU, l = C.wallAhead(x, y, Math.cos(a), Math.sin(a), 230); if (l > 50 && l < wd) { wd = l; w = a; } } if (w === null) w = R() * TAU; const l = Math.min(wd, 200); return k.away = [x + Math.cos(w) * l, y + Math.sin(w) * l];
    }
    _stop(k) { if (k.got) this._letGo(k); k.act = ''; k.t = 0; k.away = null; }

    // ------------------------------------------------------------ every computer: the scene itself
    update(dt) {
      const C = this.C, H = C.horde; if (!this.by.size && !this.air.length) return;
      for (const [uid, k] of [...this.by]) {
        const i = C.index(uid, k.i); if (i < 0 || !H.alive[i]) { if (k.got) this._letGo(k); if (k.act === 'die') this._lies(k); this.by.delete(uid); continue; } k.i = i; if (H.kind[i] !== 1) this.make(i);
        const x = H.x[i], y = H.y[i], moved = Math.hypot(x - k.x, y - k.y); k.v = dt > 0 ? (k.v || 0) + (moved / dt - (k.v || 0)) * Math.min(1, dt * 12) : 0; k.x = x; k.y = y; k.flash -= dt; k.idle = (k.idle || 0) + dt;
        const run = k.act === 'charge' && k.t > ACT.charge.wind, p0 = k.ph; k.ph += Math.min(moved, 20) / (run ? 84 : 46); if (!k.act || run || k.act === 'hold') { const n = run ? 3 : 2; if (Math.floor(k.ph * n) !== Math.floor(p0 * n) && moved > 0) this._step(k, x, y, run); }
        if (!k.act && (k.growlT -= dt) <= 0) { k.growlT = rnd(3, 7); C.snd('zombieidle', {x, y, vol: 1.1, rate: rnd(0.46, 0.56)}); }
        if (k.act) { const t0 = k.t; k.t += dt; this._scene(k, i, t0, k.t, dt); if (!H.own[i] && ACT[k.act] && k.t > ACT[k.act].T + 0.5 && k.act !== 'die') this._stop(k); } if (k.got) this._carry(k, i, dt);
      }
      for (let q = this.air.length - 1; q >= 0; q--) { const f = this.air[q]; f.t += dt; if (this._fly(f)) this.air.splice(q, 1); }
    }
    _step(k, x, y, run) { const C = this.C, c = run ? 1 : 0.62; C.shakeAt(x, y, (run ? 0.3 : 0.2), 330); C.snd('boomsub', {x, y, vol: 0.5 * c, rate: rnd(1.5, 1.8), merge: 0.05}); C.snd('bodyfall', {x, y, vol: 0.9 * c, rate: rnd(0.55, 0.66)}); C.dust(x + rnd(-7, 7), y + 1, run ? 10 : 6); }
    _scene(k, i, t0, t, dt) {
      const C = this.C, H = C.horde, A = ACT[k.act], x = H.x[i], y = H.y[i], c = Math.cos(k.a), s = Math.sin(k.a), at = q => t0 < q && t >= q;
      if (k.act === 'roar') {
        if (at(0.42)) { for (const [r, v, d] of [[0.36, 3, 0], [0.46, 2.6, 0.06], [0.3, 2.6, 0.3], [0.4, 2, 0.6]]) C.snd('zombieidle', {x, y, vol: v, rate: r, delay: d}); C.snd('explosionretro', {x, y, vol: 0.5, rate: 0.4}); C.ring(x, y - 20, 90); }
        if (t > 0.42 && t < 1.6) { C.shakeAt(x, y, 0.95 * dt, 460); if (Math.floor(t * 9) !== Math.floor(t0 * 9)) C.spit(x + (H.face[i] === 1 ? -13 : H.face[i] === 2 ? 13 : 0), y + (H.face[i] === 0 ? 4 : 0), k.a, 30); }
        if (at(0.7)) for (let j = 0; j < H.count; j++) if (H.alive[j] && !H.kind[j] && H.team[j] === H.team[i] && Math.hypot(H.x[j] - x, H.y[j] - y) < REACH) H.rageT[j] = 11 + R() * 3;          // (they get up on their toes: faster, and nobody gives up)
        if (at(0.7) && H.own[i]) C.call(k, k.foe ? k.foe.x : x, k.foe ? k.foe.y : y, REACH);
      } else if (k.act === 'point') { if (at(0.34)) { if (H.own[i]) C.call(k, k.tx, k.ty, REACH); for (let j = 0; j < H.count; j++) if (H.alive[j] && !H.kind[j] && H.team[j] === H.team[i] && Math.hypot(H.x[j] - x, H.y[j] - y) < REACH) H.rageT[j] = Math.max(H.rageT[j], 5); } }
      else if (k.act === 'punch') {
        if (at(0.42)) C.snd('heavyswing', {x, y, vol: 1.2, rate: 0.7}); if (at(A.hit)) C.swipe(x + c * 20, y - 6 + s * 14, k.a, 30);
        if (t >= A.hit && t0 < A.hit + 0.14) this._hits(k, i, x + c * 24, y + s * 18, 27, (v, d) => { const p = v.w && C.guards(v.w, x, y); C.hurt(v, {dmg: (v.w ? 33 : 70) * (p ? 0.3 : 1), part: R() < 0.55 ? 'torso' : R() < 0.5 ? 'head' : 'armL', frac: p ? 0 : 0.4, dx: c, dy: s, cause: 'kan'}); C.fell(v, c, s, p ? 0.6 : 2.3); C.snd('meleecrush', {x: v.x, y: v.y, vol: 1.2, rate: 0.8}); C.bleed(v, 0.5); C.shakeAt(v.x, v.y, 0.5, 200); }); if (at(A.hit + 0.04) && H.own[i]) C.smashAhead(x + c * 24, y + s * 18, 18, 260);
      } else if (k.act === 'slam') {
        if (t < A.hit && t > 0.36 && Math.floor(t * 26) !== Math.floor(t0 * 26)) { const a = R() * TAU, q = 78 * (0.94 + 0.12 * R()); C.grit(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.72); C.shakeAt(x, y, 0.03, 240); }          // (grit jumps where it'll reach)
        if (at(A.hit - 0.12)) C.snd('heavyswing', {x, y, vol: 1.4, rate: 0.55});
        if (at(A.hit)) { const X = x + c * 16, Y = y + s * 13; C.crash(X, Y, 92, 1); this._hits(k, i, X, Y, 90, (v, d) => { const f = 1 - clamp((d - 26) / 74, 0, 0.72), l = Math.hypot(v.x - X, v.y - Y) || 1, nx = (v.x - X) / l, ny = (v.y - Y) / l; C.hurt(v, {dmg: (v.w ? 58 : 150) * f, part: R() < 0.5 ? 'torso' : R() < 0.5 ? 'legL' : 'legR', frac: 0.6 * f, dx: nx, dy: ny, cause: 'kan'}); C.fell(v, nx, ny, 0.9 + 2.1 * f); }, true); if (H.own[i]) { C.smashAhead(X, Y, 50, 420); C.rattle(X, Y, 120); } }
      } else if (k.act === 'charge') {
        if (t < A.wind) { if (Math.floor(t * 5) !== Math.floor(t0 * 5)) { C.dust(x - c * 12, y - s * 6, 9); C.snd('scuff', {x, y, vol: 1.4, rate: 0.7}); C.shakeAt(x, y, 0.1, 240); } }
        else { if (at(A.wind)) C.snd('zombieidle', {x, y, vol: 2.6, rate: 0.5}); this._hits(k, i, x + c * 10, y + s * 8, 21, v => { if (k.bit.has(v.id)) return; k.bit.add(v.id); const o = (v.x - x) * -s + (v.y - y) * c > 0 ? 1 : -1, nx = c * 0.8 - s * 0.5 * o, ny = s * 0.8 + c * 0.5 * o; C.hurt(v, {dmg: v.w ? 36 : 60, part: 'torso', frac: 0.45, dx: nx, dy: ny, cause: 'kan'}); C.fell(v, nx, ny, 2.8); C.snd('meleecrush', {x: v.x, y: v.y, vol: 1.3, rate: 0.7}); C.shakeAt(v.x, v.y, 0.45, 220); }); }
      } else if (k.act === 'grab') {
        if (at(0.42)) C.snd('heavyswing', {x, y, vol: 1, rate: 0.85});
        if (!k.got && t >= A.hit && t0 < 0.68) { const X = x + c * 21, Y = y + s * 16; for (const w of C.folk) if (w.team !== H.team[i] && C.mine({w}) && w.vit.hp > 0 && !w.down && !(w.safeT > 0) && !w.aloft && Math.hypot(w.x - X, (w.y - Y) / 0.8) < 23) { if (C.guards(w, x, y) && R() < 0.5) continue; const m = [k.uid, 'got', w.nid || 0]; this._got(m, w); C.tell(m); break; } }
      } else if (k.act === 'pick') { if (at(A.hit) && k.want) { const q = k.want; k.want = null; if (q.uid) { const j = C.index(q.uid); if (j >= 0 && H.alive[j] && !H.down[j] && Math.hypot(H.x[j] - x, H.y[j] - y) < 90) { k.got = {uid: q.uid}; if (H.atk[j]) H._dropAttack(j); C.snd('shovehit', {x, y, vol: 1}); } } else if (q.e >= 0) { const e = C.lift(q.e); if (e) k.got = {k: e}; } } }
      else if (k.act === 'toss') { if (at(A.hit)) { C.snd('throwit', {x, y, vol: 1.6, rate: 0.6}); C.snd('zombieidle', {x, y, vol: 1.8, rate: 0.62}); const g = k.got; k.got = null; if (g) this._throw(k, i, g); } }
      else if (k.act === 'hurt') { if (at(0.05)) { C.shakeAt(x, y, 0.2, 200); C.dust(x, y, 10); } }
      else if (k.act === 'die') { if (at(1.45)) { C.crash(x, y, 40, 0.35); } if (at(2.62)) { C.crash(x + (H.face[i] === 1 ? -14 : H.face[i] === 2 ? 14 : 0), y + (H.face[i] === 0 ? 8 : 0), 60, 0.8); C.gush(x, y); } if (at(A.T - 0.05)) this._lies(k); }
    }
    /** everybody of ours (and, where the dead are run, they too) with their feet inside that circle: cb(v, how far from its middle). Nobody twice in one scene */
    _hits(k, i, X, Y, r, cb, own) {
      const C = this.C, H = C.horde, team = H.team[i]; for (const w of C.folk.slice()) { if (w.team === team || w.vit.hp <= 0 || w.safeT > 0 || w.aloft || !C.mine({w})) continue; const d = Math.hypot(w.x - X, (w.y - Y) / 0.8); if (d > r + 6 || k.bit.has(w) || !C.open(H.x[i], H.y[i], w.x, w.y)) continue; k.bit.add(w); cb({w, x: w.x, y: w.y, id: 'p' + (w.id || w.nid)}, d); }
      const n = H.query(X - r - 6, Y - r - 6, X + r + 6, Y + r + 6, this._h || (this._h = new Int32Array(200))), U = []; for (let q = 0; q < n; q++) { const j = this._h[q]; if (j !== i && H.alive[j] && !H.kind[j] && !H.down[j] && !H.aloft[j]) U.push(H.uid[j]); }
      for (const u of U) { const j = C.index(u); if (j < 0 || !H.alive[j] || k.bit.has(u) || !C.mine({uid: u, i: j})) continue; const d = Math.hypot(H.x[j] - X, (H.y[j] - Y) / 0.8); if (d > r + 6) continue; k.bit.add(u); if (!own && H.team[j] === team && k.act === 'punch') { cbShove(C, j, H, X, Y); continue; } cb({uid: u, i: j, x: H.x[j], y: H.y[j], id: u}, d); }          // (his own are in the way like anybody else)
    }
    _got(m, w) { const C = this.C, i = C.index(m[0]); if (i < 0) return; const k = this.of(i); w = w || C.folk.find(q => q.nid === m[2]); if (!w || k.got) return; k.got = {w}; k.away = null; C.snd('shovehit', {x: w.x, y: w.y, vol: 1.3, rate: 0.7}); C.snd('wrap', {x: w.x, y: w.y, vol: 1.3}); C.shakeAt(w.x, w.y, 0.4, 160); if (C.mine({w})) { C.hurt({w, x: w.x, y: w.y}, {dmg: 6, part: 'torso', cause: 'kan'}); C.held(w); } }
    /** what he holds up stays over his head */
    _carry(k, i, dt) {
      const C = this.C, H = C.horde, g = k.got, up = Math.min(1, (g.t = (g.t || 0) + dt) * 4), x = H.x[i], y = H.y[i] + 0.8, z = 52 * up;
      if (g.w) { const w = g.w; if (!C.folk.includes(w) || w.vit.hp <= 0 || w.down) { w.aloft = 0; k.got = null; return; } w.aloft = z; if (C.mine({w})) { w.vx = w.vy = 0; w.x += (x - w.x) * Math.min(1, dt * 14); w.y += (y - w.y) * Math.min(1, dt * 14); w.caught = 0.2; if (Math.floor(g.t * 2.2) !== Math.floor((g.t - dt) * 2.2)) C.hurt({w, x: w.x, y: w.y}, {dmg: 3.5, part: 'torso', cause: 'kan'}); } }
      else if (g.uid) { const j = C.index(g.uid); if (j < 0 || !H.alive[j]) { k.got = null; return; } H.aloft[j] = z; H.stunT[j] = 0.3; H.anim[j] = 0; if (H.own[j]) { H.x[j] = x; H.y[j] = y; H.vx[j] = H.vy[j] = 0; } }
      else g.z = z;
    }
    _letGo(k, hard) {
      const C = this.C, H = C.horde, g = k.got; k.got = null; if (!g) return; if (g.w) { g.w.aloft = 0; if (C.mine({w: g.w})) { g.w.caught = 0; C.fell({w: g.w, x: g.w.x, y: g.w.y}, R() - 0.5, R() - 0.5, hard ? 0.7 : 0.4); } } else if (g.uid) { const j = C.index(g.uid); if (j >= 0) H.aloft[j] = 0; } else if (g.k) C.crumble(g.k, k.x, k.y);
    }
    _throw(k, i, g) {
      const C = this.C, H = C.horde, x0 = H.x[i] + Math.cos(k.a) * 14, y0 = H.y[i] + Math.sin(k.a) * 10; let dx = k.tx - x0, dy = k.ty - y0, d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d; const far = Math.min(d, 330), w = C.wallAhead(x0, y0, dx, dy, far + 8), l = Math.max(6, Math.min(far, w - 7));
      this.air.push({...g, x0, y0, x1: x0 + dx * l, y1: y0 + dy * l, dx, dy, wall: w < far + 7, t: 0, T: clamp(l / 400, 0.16, 0.85), z0: 50, z: 50, x: x0, y: y0, team: H.team[i], by: k.uid});
    }
    /** something in the air. True when it's down: whoever stands there takes it nearly as badly as from a grenade */
    _fly(f) {
      const C = this.C, H = C.horde, u = Math.min(1, f.t / f.T); f.x = f.x0 + (f.x1 - f.x0) * u; f.y = f.y0 + (f.y1 - f.y0) * u; f.z = f.z0 * (1 - u) * (1 - u * 0.3) + Math.sin(u * Math.PI) * (10 + 46 * f.T) + (f.wall ? 12 * u : 0); const j = f.uid ? C.index(f.uid) : -1;
      if (f.w) { f.w.aloft = Math.max(1, f.z); if (C.mine(f)) { f.w.x = f.x; f.w.y = f.y; f.w.vx = f.w.vy = 0; f.w.caught = 0.2; } } else if (f.uid) { if (j < 0) return true; H.aloft[j] = Math.max(1, f.z); H.stunT[j] = 0.3; if (H.own[j]) { H.x[j] = f.x; H.y[j] = f.y; H.vx[j] = H.vy[j] = 0; } }
      if (u < 1) return false; const x = f.x1, y = f.y1, r = f.k ? 44 : 50; C.crash(x, y, r, f.k ? 0.5 : 0.62); if (f.wall) C.hitWall(x + f.dx * 8, y + f.dy * 8);
      if (f.w) { f.w.aloft = 0; if (C.mine(f)) { f.w.caught = 0; C.hurt({w: f.w, x, y}, {dmg: f.wall ? 34 : 25, part: R() < 0.7 ? 'torso' : 'head', frac: 0.6, dx: f.dx, dy: f.dy, cause: 'kan'}); C.fell({w: f.w, x, y}, f.dx, f.dy, f.wall ? 0.7 : 2); } } else if (f.uid && j >= 0) { H.aloft[j] = 0; if (C.mine({uid: f.uid, i: j})) { const v = {uid: f.uid, i: j, x, y}; C.hurt(v, {dmg: 85, part: 'torso', dx: f.dx, dy: f.dy}); if (!v.gone) C.fell(v, f.dx, f.dy, 1.8); } } else if (f.k) C.crumble(f.k, x, y);
      const hit = (v, ex, ey) => { const l = Math.hypot(ex, ey) || 1, q = 1 - clamp((l - 12) / r, 0, 0.75); C.hurt(v, {dmg: (v.w ? 46 : 95) * q, part: R() < 0.6 ? 'torso' : 'legL', frac: 0.35 * q, dx: ex / l, dy: ey / l, cause: 'kan'}); C.fell(v, ex / l, ey / l, 0.8 + 1.5 * q); };
      for (const w of C.folk.slice()) if (w !== f.w && w.team !== f.team && w.vit.hp > 0 && !(w.safeT > 0) && !w.aloft && C.mine({w})) { const ex = w.x - x, ey = w.y - y; if (Math.hypot(ex, ey / 0.8) < r && C.open(x, y, w.x, w.y)) hit({w, x: w.x, y: w.y}, ex, ey); }
      const n = H.query(x - r, y - r, x + r, y + r, this._h || (this._h = new Int32Array(200))), U = []; for (let q = 0; q < n; q++) { const i = this._h[q]; if (H.alive[i] && !H.kind[i] && !H.down[i] && H.uid[i] !== f.uid) U.push(H.uid[i]); } for (const uid of U) { const i = C.index(uid); if (i >= 0 && H.alive[i] && C.mine({uid, i})) hit({uid, i, x: H.x[i], y: H.y[i]}, H.x[i] - x, H.y[i] - y); }
      return true;
    }
    /** what's left of him */
    _lies(k) { if (k.lies) return; k.lies = true; const H = this.C.horde, f = H.face[k.i]; this.dead.push({x: k.x, y: k.y, view: f === 0 ? 'd' : f === 3 ? 'u' : 's', flip: f === 1}); if (this.dead.length > 5) this.dead.shift(); }
  }
  function cbShove(C, j, H, X, Y) { const ex = H.x[j] - X, ey = H.y[j] - Y, l = Math.hypot(ex, ey) || 1; H.shove(j, ex / l * 160, ey / l * 130); }
  Kans.ACT = ACT; Kans.BODY = BODY; Kans.HP = HP; global.Kans = Kans;
})(typeof window !== 'undefined' ? window : globalThis);
