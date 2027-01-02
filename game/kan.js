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
 *
 * The Scrap Tiki is one of these too (K.scraps knows which): the same giant in steel plates. He doesn't scream for more of them; he beats his fists together and has those that are there walk behind him
 * (horde.orders), where his own bulk stops the bullets. Shot at from in front he has both arms up at once (guard) and hardly feels it: go round him, wait until he strikes, or get close, since steel bends under a blow.
 *
 * BASZÓ TIKI (K.bosses knows which) is the third: the last one, after the last day. Everything the Kan does, harder, and his own: fire falling where you stand (rain), rings of fire with gaps in them (ring), a breath of fire that follows you (breath),
 * round and round with his arms out while the air drags you in (whirl), and stone tikis he wakes (wake): as long as one of them stands nothing hurts him, and when the last one falls he's on his knees. From a third of his life on he burns, and so does the ground where he walks.
 * He comes up out of the ground (rise), goes to pieces and comes back worse (shift, when a third of his life is gone), breaks through walls (smash, and whatever else he does against one), makes stone tusks shoot up in rows (spikes), claps (clap: the air throws you back), throws a small sun (sun), and turns while fire flies off him on all sides (spiral).
 * Three of them in one: of stone (the first third: heavy, slow, no fire; everything comes out of the ground), burning (fast: he charges three times in a row, breath, rings, rain), and when the fire goes out, something else: cold light. He doesn't walk any more then, he floats;
 * beams go round him (rays: a wall between you and him keeps them off), stars come down in rows with gaps, and he's suddenly somewhere else (blink).
 * K.falls, K.rings, K.spikes, K.suns, K.waves, K.orbs: what is on its way just now; bossview.js draws them.
 */
(function (global) {
  'use strict';
  const TAU = Math.PI * 2, R = Math.random, rnd = (a, b) => a + R() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = a => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };
  const HP = 2600, BOSSHP = 23000, MORE = 0.5, BODY = 17, REACH = 440, FAR = 1400;
  /** T: how long it takes; fr: from when on which picture; hit: when it lands. cd: seconds before he does it again */
  const ACT = {
    roar: {T: 2.95, a: 'roar', fr: [0, 0, 0.2, 1, 0.42, 2, 0.5, 3, 0.58, 4, 0.66, 5, 0.74, 2, 0.82, 3, 0.9, 4, 0.98, 5, 1.06, 2, 1.14, 3, 1.22, 4, 1.3, 5, 1.38, 2, 1.46, 3, 1.54, 4, 1.62, 5, 1.7, 2, 1.78, 3, 1.86, 4, 1.94, 5, 2.02, 2, 2.1, 3, 2.18, 4, 2.3, 6, 2.62, 7], on: 0.42, off: 2.25, cd: 24},
    point: {T: 1.05, a: 'point', fr: [0, 0, 0.16, 1, 0.34, 2, 0.62, 1, 0.88, 3], cd: 13},
    punch: {T: 1.02, a: 'punch', fr: [0, 0, 0.12, 1, 0.34, 2, 0.5, 3, 0.6, 4, 0.74, 5, 0.9, 6], hit: 0.5, cd: 1.1},
    slam: {T: 2, a: 'slam', fr: [0, 0, 0.16, 1, 0.36, 2, 0.62, 3, 1.0, 4, 1.07, 5, 1.3, 6, 1.6, 7, 1.82, 8], hit: 1.07, cd: 15},
    leap: {T: 2.05, a: 'slam', fr: [0, 8, 0.12, 7, 0.26, 6, 0.6, 1, 0.68, 2, 0.8, 3, 1.1, 4, 1.22, 5, 1.48, 6, 1.7, 7, 1.88, 8], wind: 0.62, hit: 1.22, cd: 13},
    charge: {T: 4.2, wind: 0.8, cd: 10},
    grab: {T: 1.15, a: 'grab', fr: [0, 0, 0.14, 1, 0.5, 2, 0.6, 3, 0.8, 4, 1, 5], hit: 0.5, cd: 8},
    pick: {T: 0.82, a: 'pick', fr: [0, 0, 0.2, 1, 0.5, 2, 0.68, 3], hit: 0.42, cd: 0},
    hold: {T: 1.1, a: 'hold'},
    toss: {T: 0.95, a: 'throw', fr: [0, 0, 0.12, 1, 0.34, 2, 0.4, 3, 0.58, 4, 0.78, 5], hit: 0.36, cd: 7},
    hurt: {T: 1.55, a: 'hurt', fr: [0, 0, 0.14, 1, 0.55, 2, 1.1, 3]},
    dazed: {T: 2.6, a: 'hurt', fr: [0, 0, 0.16, 1, 0.5, 2, 0.95, 3, 1.3, 2, 1.65, 3, 2.0, 2, 2.35, 3]},          // (he ran into a wall)
    parried: {T: 3.5, a: 'hurt', fr: [0, 0, 0.1, 1, 0.4, 2, 1.0, 3, 1.35, 2, 1.8, 3, 2.2, 2, 2.65, 3, 3.1, 1, 3.32, 0]},          // (somebody turned his own weight against him: that's what he can't deal with)
    feed: {T: 60, a: 'eat', fr: [0, 0]}, guard: {T: 90, a: 'guard'}, order: {T: 2.05, a: 'order', fr: [0, 0, 0.3, 1, 0.44, 2, 0.66, 3, 0.86, 4, 1.12, 5, 1.6, 6], cd: 11},          // (the Scrap Tiki's own)
    die: {T: 3.6, a: 'die', fr: [0, 0, 0.3, 1, 1.0, 2, 1.2, 3, 1.45, 4, 1.95, 5, 2.55, 6, 2.68, 7, 2.86, 8]},
  };
  const LICK = (a, b, x, y, from, to) => { const L = []; for (let t = from, k = 0; t < to; t += 0.13, k++) L.push(Math.round(t * 100) / 100, k % 2 ? a : b); return L; };          // (two pictures by turns)
  Object.assign(ACT, {
    up: {T: 1, a: 'slam', fr: [0, 8, 0.12, 7, 0.24, 6, 0.46, 2, 0.6, 3], wind: 0.46, cd: 0},
    land: {T: 2.5, a: 'slam', fr: [0, 3, 0.86, 4, 0.94, 5, 1.3, 6, 1.7, 7, 2.1, 8], hit: 0.94}, rain: {T: 2.7, a: 'wake', fr: [0, 0, 0.18, 1, 0.4, 2, ...LICK(2, 3, 0, 0, 0.53, 1.9), 2.0, 1, 2.4, 0], on: 0.5, cd: 12},
    ring: {T: 2.6, a: 'slam', fr: [0, 0, 0.2, 1, 0.46, 2, 0.84, 3, 1.24, 4, 1.31, 5, 1.7, 6, 2.1, 7, 2.4, 8], hit: 1.31, cd: 11}, breath: {T: 3.8, a: 'breath', fr: [0, 0, 0.35, 1, 1.0, 2, ...LICK(2, 3, 0, 0, 1.13, 3.1), 3.2, 4], on: 1.0, off: 3.1, cd: 11},
    whirl: {T: 4.9, a: 'whirl', wind: 0.75, off: 4.3, cd: 14}, wake: {T: 3.6, a: 'wake', fr: [0, 0, 0.5, 1, 1.0, 2, ...LICK(2, 3, 0, 0, 1.13, 2.8), 2.9, 1, 3.3, 0], on: 1.0, cd: 0},
    rise: {T: 7.2, a: 'slam', fr: [0, 6, 4.3, 7, 4.72, 6, 5.1, 7, 5.3, 2, 5.5, 3, 5.86, 4, 5.92, 5, 6.3, 6, 6.7, 7, 7.0, 8], hit: 5.92, cd: 0}, shift: {T: 4.8, a: 'hurt', fr: [0, 1], hit: 2.4, cd: 0},
    smash: {T: 1.25, a: 'slam', fr: [0, 1, 0.12, 2, 0.24, 3, 0.52, 4, 0.58, 5, 0.8, 6, 1.0, 7, 1.14, 8], hit: 0.58, cd: 0}, spikes: {T: 2.25, a: 'slam', fr: [0, 0, 0.16, 1, 0.34, 2, 0.58, 3, 0.9, 4, 0.96, 5, 1.4, 6, 1.75, 7, 2.05, 8], hit: 0.96, cd: 10},
    clap: {T: 1.75, a: 'grab', fr: [0, 0, 0.16, 1, 0.74, 2, 0.8, 3, 1.2, 4, 1.5, 5], hit: 0.78, cd: 11}, sun: {T: 3.9, a: 'throw', fr: [0, 1], aim: 2.1, hit: 2.9, cd: 17}, spiral: {T: 5.6, a: 'whirl', wind: 0.9, off: 4.9, cd: 17},
  });
  Object.assign(ACT, {
    rays: {T: 6.6, a: 'wake', fr: [0, 0, 0.3, 1, 0.8, 2, ...LICK(2, 3, 0, 0, 0.93, 5.9), 6.0, 1, 6.4, 0], wind: 1.5, off: 5.9, cd: 15}, blink: {T: 1.75, a: 'slam', fr: [0, 1, 0.2, 2, 0.84, 3, 0.96, 4, 1.02, 5, 1.26, 6, 1.46, 7, 1.62, 8], gone: 0.34, back: 0.84, hit: 1.02, cd: 7},
  });
  /** that long before a blow lands he lights up: a moment to see it, and a parry begun then is still on when it comes */
  const CUE = 0.3, MIGHT = 1.4;
  const REEL = new Set(['hurt', 'dazed', 'parried']);
  const frameAt = (fr, t) => { let f = 0; for (let k = 0; k < fr.length; k += 2) if (t >= fr[k]) f = fr[k + 1]; return f; };

  class Kans {
    constructor(C) { this.C = C; this.scraps = new Set(); this.bosses = new Set(); this.falls = []; this.rings = []; this.spikes = []; this.suns = []; this.waves = []; this.orbs = []; this.late = []; this.hardK = 1; /* everything he does hits harder */ const W = this.W = Object.create(C); W.hurt = (v, o) => C.hurt(v, {...o, dmg: o.dmg * MIGHT, frac: (o.frac || 0) * 1.25}); W.fell = (v, x, y, p) => C.fell(v, x, y, p * 1.2); const B = this.B = Object.create(C); B.hurt = (v, o) => C.hurt(v, {...o, dmg: o.dmg * (v.w ? 0.6 * (0.5 + 0.5 * this.hardK) : 1), frac: (o.frac || 0) * 0.45}); B.fire = (...q) => { if (!this.cold) C.fire(...q); }; W.shakeAt = (x, y, k, r) => C.shakeAt(x, y, k * 1.25, r * 1.15); this.by = new Map(); this.air = []; this.dead = []; this.kinds = new Map(); if (this._start) this._start(); }
    clear() { for (const k of this.by.values()) { this._letGo(k); this.C.glow(k.uid); } this.by.clear(); this.air.length = 0; this.dead.length = 0; this.kinds.clear(); this.scraps.clear(); this.bosses.clear(); for (const L of [this.falls, this.rings, this.spikes, this.suns, this.waves, this.orbs, this.late]) L.length = 0; if (this._wipe) this._wipe(); if (this.C.horde.orders) this.C.horde.orders.clear(); }
    /** that zombie is one now */
    make(i, players = 1, scrap = false, boss = false) {
      const H = this.C.horde, uid = H.uid[i]; if (scrap) this.scraps.add(uid); if (boss) this.bosses.add(uid); this.kinds.set(uid, 1); H.kind[i] = 1; H.arm[i] = 0; H.miss[i] = 0; if (H.own[i] && !this.by.has(uid)) H.hp[i] = H.maxHp; this._grow(i, players); H.sprinter[i] = 0; return this.of(i);
    }
    /** the more of you there are, the more he takes. Told to everybody: each computer works out what its own shots do to him */
    _grow(i, players) { const H = this.C.horde, v = (this.bosses.has(H.uid[i]) ? BOSSHP * this.hardK * (global.Mods ? global.Mods.v.boss : 1) : HP) / H.maxHp * (1 + MORE * Math.max(0, players - 1)); if (H.toughBy.get(H.uid[i]) >= v - 0.01) { H.tough[i] = H.toughBy.get(H.uid[i]); return; } H.toughBy.set(H.uid[i], v); H.tough[i] = v; this.C.tell([H.uid[i], 'tough', v]); }
    of(i) {
      const H = this.C.horde, uid = H.uid[i]; let k = this.by.get(uid);
      if (!k) { k = {uid, i, act: '', t: 0, a: 0, face: 0, cd: {slam: 4, leap: 6, charge: 3, grab: 2, toss: 3, roar: 0, point: 6, punch: 0}, gap: 0.6, poise: 0, poiseT: 0, hurtCd: 0, stage: 0, seen: false, got: null, step: 0, hx: 1, hy: 0, ph: 0, x: H.x[i], y: H.y[i], flash: 0, growlT: rnd(1, 4), hp: H.hp[i], said: 0}; this.by.set(uid, k); }
      k.i = i; k.scrap = this.scraps.has(uid); k.boss = this.bosses.has(uid); return k;
    }
    /** the last one, if he's here: his number in the horde, or -1 */
    bossAt() { const H = this.C.horde; for (const u of this.bosses) { const i = this.C.index(u); if (i >= 0 && H.alive[i]) return i; } return -1; }
    /** how far off the ground he is */
    zOf(i) { const k = this.by.get(this.C.horde.uid[i]); return k ? (k.z || 0) + (k.hov || 0) : 0; }
    /** the beams that go round him: where each of them points just now, and how strong it is (0..1; below 1 it only shows where it will be) */
    rayAt(k) { const A = ACT.rays; if (k.act !== 'rays' || k.t < 0.35 || k.t > A.off + 0.25) return null; const on = Math.max(0, Math.min(k.t, A.off) - A.wind), dir = (k.e & 1) ? 1 : -1, a = (k.e < 0 ? 0 : k.e) * 0.37 + dir * (on * 0.34 + on * on * 0.045); return {a: [0, 1, 2].map(q => a + q * TAU / 3), on: k.t >= A.wind && k.t < A.off ? 1 : 0, u: k.t < A.wind ? (k.t - 0.35) / (A.wind - 0.35) : Math.max(0, 1 - (k.t - A.off) * 4), dir}; }
    stageOf(i) { const h = this.C.horde.hp[i]; return h > 66 ? 0 : h > 33 ? 1 : 2; }
    /** how near it is to the moment somebody at (x, y) has to parry his blow: 0 not at all, 1 right now. Only for blows that would reach him */
    warn(i, x, y) {
      const H = this.C.horde, k = this.of(i), A = ACT[k.act], X = H.x[i], Y = H.y[i], d = Math.hypot(x - X, (y - Y) / 0.8); if (!A || d > 210) return 0; let left = -1;
      if (k.act === 'punch' || k.act === 'grab') { if (d < 72 && Math.cos(Math.atan2(y - Y, x - X) - k.a) > 0.1) left = A.hit - k.t; }
      else if (k.act === 'slam') { if (d < 60) left = A.hit - k.t; } else if (k.act === 'leap') { if (Math.min(d, Math.hypot(x - k.tx, (y - k.ty) / 0.8)) < 56) left = A.hit - k.t; }
      else if (k.act === 'charge' && k.t > A.wind) { const c = Math.cos(k.a), s = Math.sin(k.a), u = (x - X) * c + (y - Y) * s; if (u > 6 && Math.abs((y - Y) * c - (x - X) * s) < 28) left = Math.max(0, u - 26) / Math.max(150, k.v || 0); }
      return left < -0.02 || left > CUE ? 0 : 1 - 0.45 * Math.max(0, left) / CUE;
    }
    look(i) {
      const H = this.C.horde, k = this.of(i), f = H.face[i], view = f === 0 ? 'd' : f === 3 ? 'u' : 's', q = {hurt: this.stageOf(i), view, flip: f === 1, anim: 'idle', f: 0, tint: k.flash > 0 ? 1.7 : 1, scrap: k.scrap, boss: k.boss};
      if (k.act === 'finale' && this._moreLook) return this._moreLook(k, q);
      if (k.act === 'rise') { q.view = 'd'; q.flip = false; q.sink = this.sinkOf(k.t); q.anim = k.t < 4.25 ? 'idle' : 'slam'; q.f = k.t < 4.25 ? Math.floor(k.t * 5) % 6 : frameAt(ACT.rise.fr, k.t); if (k.t > 2.5 && k.t < 5.3) q.tint = 1 + 0.5 * Math.max(0, Math.sin(k.t * 9)); return q; }
      if (k.act === 'shift') { q.view = 'd'; q.flip = false; if (k.boss && k.t < ACT.shift.hit) q.hurt = Math.max(0, q.hurt - 1); if (k.t < 1.5) { q.anim = 'hurt'; q.f = k.t < 0.16 ? 1 : k.t < 0.6 ? 2 : 2 + Math.floor(k.t * 9) % 2; } else { q.anim = 'wake'; q.f = k.t < 1.9 ? 1 : k.t > 4.4 ? 1 : 2 + Math.floor(k.t * 8) % 2; } q.tint = k.t < 2.4 ? 1 + 1.1 * Math.pow(k.t / 2.4, 2) * (0.6 + 0.4 * Math.sin(k.t * k.t * 9)) : 1 + Math.max(0, 1.6 - (k.t - 2.4) * 2.4); return q; }
      if (k.act === 'blink') { const A = ACT.blink; q.anim = 'slam'; q.f = frameAt(A.fr, k.t); q.sink = k.t > A.gone && k.t < A.back ? 400 : 0; q.tint = k.t < A.gone ? 1 + 3 * k.t / A.gone : k.t > A.back ? 1 + Math.max(0, 2.4 - (k.t - A.back) * 6) : 1; return q; }
      if (k.act === 'rays') { q.view = 'd'; q.flip = false; q.anim = 'wake'; q.f = frameAt(ACT.rays.fr, k.t); q.tint = 1.1 + 0.25 * Math.sin(k.t * 11); return q; }
      if (k.act === 'sun') { const A = ACT.sun; if (k.t < A.hit - 0.1) { q.anim = 'hold'; q.f = Math.floor(k.t * 7) % 8; } else { q.anim = 'throw'; q.f = k.t < A.hit ? 2 : k.t < A.hit + 0.2 ? 3 : k.t < A.hit + 0.5 ? 4 : 5; } q.tint = 1.15; return q; }
      if (k.act === 'spiral' && k.t > ACT.spiral.wind && k.t < ACT.spiral.off) { const v = Math.floor(k.t * 10) % 4; q.anim = 'whirl'; q.view = 'dsus'[v]; q.flip = v === 1; q.f = Math.floor(k.t * 7) % 2; q.tint = 1.25; return q; }
      if (k.act === 'whirl' && k.t > ACT.whirl.wind && k.t < ACT.whirl.off) { const v = Math.floor(k.t * 13) % 4; q.anim = 'whirl'; q.view = 'dsus'[v]; q.flip = v === 1; q.f = Math.floor(k.t * 7) % 2; return q; }
      if (k.act === 'feed') { q.anim = 'eat'; const u = k.t % 2.7; q.f = u < 1.2 ? Math.floor(u / 0.3) % 2 : u < 1.45 ? 2 : u < 1.7 ? 3 : 4 + Math.floor((u - 1.7) / 0.2) % 2; return q; }
      if (k.act === 'guard') { q.anim = 'guard'; q.f = k.t < 0.07 ? 0 : k.jarT > 0 ? 7 : k.v > 6 ? 1 + Math.floor(k.ph * 8) % 6 : 1; return q; }
      const A = ACT[k.act]; if (A && A.fr) { q.anim = A.a; q.f = frameAt(A.fr, k.t); return q; }
      if (k.act === 'charge') { q.anim = 'charge'; q.f = k.t < A.wind ? (Math.floor(k.t * 5) % 2) * 3 : Math.floor(k.ph * 6) % 6; return q; }
      if (k.act === 'hold') { q.anim = 'hold'; q.f = Math.floor(k.t * 7) % 8; return q; }
      if (k.v > 9) { q.anim = 'walk'; q.f = Math.floor(k.ph * 8) % 8; } else q.f = Math.floor((k.idle = (k.idle || 0)) * 5) % 6;
      return q;
    }

    /** how much of him is still in the ground while he comes up */
    sinkOf(t) { const e = (a, b, p, q) => { const u = clamp((t - a) / (b - a), 0, 1), v = u * u * (3 - 2 * u); return p + (q - p) * v; }; return t < 2.5 ? 130 : t < 4.2 ? e(2.5, 3.4, 110, 29) : t < 4.95 ? e(4.2, 4.5, 26, 16) : e(4.95, 5.3, 16, 0); }
    /** does nothing get to him just now? */
    safe(k) { return k.boss && (k.ward && k.ward.length || k.act === 'up' || k.act === 'land' || k.act === 'wake' || k.act === 'shift' || k.act === 'rise' || k.act === 'finale' || k.act === 'comet' && k.t > ACT.comet.wind && k.t < ACT.comet.hit || k.act === 'blink' && k.t > ACT.blink.gone && k.t < ACT.blink.back); }
    /** (only where he's run) the walls round there come down, and everybody is told. -> how many */
    _break(k, i, x, y, r, dx = 0, dy = 0) { const C = this.C; if (!k.boss || !C.horde.own[i] || !C.wallsNear) return 0; const L = C.wallsNear(x, y, r); if (!L.length) return 0; dx = Math.round(dx * 100) / 100; dy = Math.round(dy * 100) / 100; C.wallsDown(L, dx, dy); C.tell([k.uid, 'walls', L, dx, dy]); return L.length; }
    // ------------------------------------------------------------ what's happening to him
    hurt(i, d) {
      const C = this.C, H = C.horde, k = this.of(i); if (k.boss) this.lastHit = this.safe(k) ? null : [k.uid, d]; if (this.safe(k)) { if (H.own[i]) H.hp[i] = Math.min(H.maxHp, H.hp[i] + d); if (!((k.pingT || 0) > H.time)) { k.pingT = H.time + 0.12; C.snd('clank', {x: H.x[i], y: H.y[i], vol: 0.6, rate: 1.5}); } return; } if (d > 0.15) k.flash = 0.06; if (k.act === 'die' || !H.own[i]) return; if (k.act === 'dazed') H.hp[i] = Math.max(1, H.hp[i] - d * 0.5); else if (k.act === 'parried') H.hp[i] = Math.max(1, H.hp[i] - d * (k.scrap ? 1 : 1.5));          // (that's when you have him)
      k.poise += d * (k.act === 'hold' ? 1.8 : 1); k.poiseT = 2.4; k.woke = true;
      if (H.hp[i] <= 1) { H.hp[i] = 1; this.start(i, k.boss && ACT.finale && !k.fin ? 'finale' : 'die'); k.fin = true; return; }
      if (k.poise > (k.boss ? 11 : 8) && k.hurtCd <= 0 && k.act !== 'roar' && !REEL.has(k.act) && !(k.z > 0)) { k.poise = 0; k.hurtCd = k.boss ? 22 : 10; this.start(i, 'hurt'); }
    }
    /** would his arms stop something that comes from over there (the way back to whoever fired)? They're up in no time, unless they're busy */
    blocks(i, from) {
      const H = this.C.horde, k = this.of(i); if (!k.scrap || k.z > 0) return false; if (k.act === 'guard') return Math.abs(wrap(from - k.a)) < 1.3; if (k.act) return false;
      const f = H.face[i], a = f === 0 ? 1.571 : f === 3 ? -1.571 : f === 1 ? Math.PI : 0; return Math.abs(wrap(from - a)) < 1.75;
    }
    /** somebody shoots at him, from over there: up go his arms, and he turns that way. True: this one didn't get through */
    shot(i, from, hit) {
      const C = this.C, H = C.horde, k = this.of(i); if (!k.scrap) return false; const stop = this.blocks(i, from); if (hit && stop) k.jarT = 0.09;
      if (k.act && k.act !== 'guard' || H.team[i] === undefined) return stop; if (H.own[i]) { k.quiet = 0; k.shotA = from; if (!k.act) this.start(i, 'guard', {a: from}); } else { const t = H.time; if (!(t - (k.toldT || -9) < 0.15)) { k.toldT = t; C.tell([k.uid, 'shot', Math.round(from * 1000) / 1000]); } if (!k.act) this._begin(k, [k.uid, 'guard', 0, 0, from, 0, 0, 0, 0, -1], null); }
      return stop;
    }
    /** (only where he's run) it begins, for everybody */
    start(i, act, o = {}) {
      const C = this.C, H = C.horde, k = this.of(i), a = o.a === undefined ? k.a : o.a, m = [k.uid, act, Math.round(H.x[i] * 10) / 10, Math.round(H.y[i] * 10) / 10, Math.round(a * 1000) / 1000, o.x === undefined ? 0 : Math.round(o.x), o.y === undefined ? 0 : Math.round(o.y), o.w ? o.w.nid || 0 : 0, o.z || 0, o.e === undefined ? -1 : o.e];
      k.msg = m; this._begin(k, m, o.w); C.tell(m);
    }
    /** something a modifier does, for everybody (mods.js) */
    fx(k, x, y) { x = Math.round(x); y = Math.round(y); this.C.modFx(k, x, y); this.C.tell([0, 'fx', k, x, y]); }
    hear(m) {
      if (m[1] === 'fx') { this.C.modFx(m[2], m[3], m[4]); return; }
      if (this._more && this._more(m)) return; const C = this.C; if (m[1] === 'shot') { const j = C.index(m[0]); if (j >= 0 && C.horde.own[j] && this.scraps.has(m[0])) this.shot(j, +m[2] || 0); return; } if (m[1] === 'tough') { const j = C.index(m[0]); C.horde.toughBy.set(m[0], m[2]); if (j >= 0) C.horde.tough[j] = m[2]; return; } if (m[1] === 'got') { this._got(m); return; } if (m[1] === 'fall') { this._falls(m[2]); return; } if (m[1] === 'walls') { C.wallsDown(m[2], m[3], m[4]); return; } if (m[1] === 'tusks') { this._tusks(m[2]); return; } if (m[1] === 'ball') { this._sun(m); return; } if (m[1] === 'ward') { const j = C.index(m[0]); if (j < 0) { if (this.bosses.has(m[0])) this.late.push([m, C.horde.time]); } else this._wards(this.of(j), m[2], C.horde.x[j], C.horde.y[j]); return; } if (m[1] === 'turned') { const j = C.index(m[0]); if (j >= 0 && C.horde.own[j] && this.by.has(m[0])) this._turned(this.of(j), j, C.folk.find(w => w.nid === m[2])); return; } const i = C.index(m[0]); if (i < 0) { if (this.bosses.has(m[0])) this.late.push([m, C.horde.time]); return; } if (!this.by.has(m[0])) this.make(i); const k = this.of(i); if (m[1] === 'cover') { const w = C.folk.find(q => q.nid === m[2]); if (w && !(k.cover > 0)) { k.told = w; k.coverT = 0; } if (w) k.cover = Math.max(k.cover || 0, Math.min(m[3], 2.5)); return; } if (m[1] === 'aim') { if (k.act) { k.a = m[2]; this._face(k, k.a); } return; } if (m[1] === 'end') { if (k.act !== 'die') this._stop(k); return; } if (m[1] === 'wall') { this._wall(m); return; } if (!ACT[m[1]]) return; if (m[1] === 'guard' && k.act === 'guard') { k.a = m[4]; this._face(k, k.a); return; } if (m[10] !== undefined && k.act === m[1] && Math.abs(k.t - m[10]) < 1) return; this._begin(k, m, m[7] ? C.folk.find(w => w.nid === m[7]) || null : null); if (m[10] !== undefined) k.t = m[10];          // (he was in the middle of it already)
    }
    _wall(m) { const c = Math.cos(m[4]), s = Math.sin(m[4]); this.C.crashWall(m[2] + c * 16, m[3] + s * 12, m[2], m[3], c, s); }
    _begin(k, m, w) {
      const [, act, , , a, x, y, , z, e] = m, C = this.C, H = C.horde, keep = act === 'toss' || act === 'hold'; if (!keep && k.got) this._letGo(k, REEL.has(act) || act === 'die');
      k.act = act; k.t = 0; k.w0 = null; k.a = a; k.tx = x; k.ty = y; k.e = e; k.done = 0; k.ran = 0; k.pace = 0; k.aimed = false; k.jx = undefined; k.rift = 0; k.bit = new Set(); if (act !== 'die' && !REEL.has(act)) this._face(k, a); const at = {x: H.x[k.i], y: H.y[k.i]};
      if (act === 'roar' || act === 'point' || act === 'order' || act === 'feed') k.told = w || null; if (act === 'feed') k.feed0 = H.hp[k.i]; if (act === 'guard') { k.quiet = 0; k.shotA = a; C.snd('clankbig', {...at, vol: 1.1, rate: 0.8}); C.snd('heavyswing', {...at, vol: 0.8, rate: 0.9}); } if (act === 'pick') k.want = z ? {uid: z} : {e}; if (act === 'hold' && w) { k.got = {w}; k.want = null; } if (ACT[act].cd) k.cd[act] = ACT[act].cd * rnd(0.85, 1.15) * (1 - 0.14 * this.stageOf(k.i));
      const say = (rate, vol, delay = 0) => C.snd('zombieidle', {...at, vol, rate: rate * rnd(0.95, 1.05), delay}); if (act === 'rise') this._face(k, 1.571); if (act === 'shift') { this._face(k, 1.571); this.falls.length = this.rings.length = this.orbs.length = 0; if (this._wipe) this._wipe(); say(0.9, 3); say(0.7, 2.6, 0.35); say(0.5, 2.4, 0.9); } if (act === 'smash') say(0.62, 2.6); if (act === 'clap') say(0.58, 2.2); if (act === 'spikes') say(0.5, 2.6); if (act === 'sun') { say(0.4, 2.8); say(0.36, 2.4, 1.1); } if (act === 'spiral') { say(0.44, 3); say(0.52, 2.4, 0.5); } if (act === 'rays') { say(0.3, 3); say(0.33, 3, 0.7); } if (act === 'blink') say(1.1, 2);
      if (act === 'feed') say(0.5, 1.6); else if (act === 'guard') { if (R() < 0.5) say(0.6, 1.3); } else if (act === 'order') say(0.46, 1.6); else if (act === 'roar') { say(0.42, 1.4); } else if (act === 'leap') { say(0.58, 1.8, 0.1); } else if (act === 'slam') { say(0.55, 2); } else if (act === 'charge') { say(0.6, 2.2); say(0.5, 1.6, 0.35); } else if (act === 'punch') say(0.72, 1.4); else if (act === 'grab') say(0.66, 1.7); else if (act === 'pick') say(0.6, 1.3); else if (act === 'point') { say(0.5, 1.9, 0.14); say(0.46, 1.6, 0.4); } else if (act === 'hurt') { say(0.85, 2.2); } else if (act === 'parried') { say(1, 2.6, 0.05); say(0.8, 2.2, 0.5); say(0.62, 1.6, 1.5); } else if (act === 'dazed') { say(0.62, 2.4, 0.12); say(0.7, 1.6, 0.9); } else if (act === 'die') { say(0.5, 2.6); say(0.4, 2.6, 0.45); say(0.34, 2.2, 1.0); }
    }
    _face(k, a) { this.C.horde.face[k.i] = global.MOVE.dirOf(Math.cos(a), Math.sin(a)); }

    // ------------------------------------------------------------ whoever runs him: where to, and what next
    think(i, dt, players) {
      const C = this.C, H = C.horde, k = this.of(i), x = H.x, y = H.y, st = this.stageOf(i); for (const q in k.cd) if (k.cd[q] > 0) k.cd[q] -= dt; if (k.hurtCd > 0) k.hurtCd -= dt; if (k.poiseT > 0 && (k.poiseT -= dt) <= 0) k.poise = 0; if (H.mireT[i] > 0) H.mireT[i] -= dt * 2;
      let P = null, best = 1e9; for (const Q of players) { if (Q.team === H.team[i] || Q.off && Q.off() || Q.over && Q.over()) continue; const d = Math.hypot(Q.x - x[i], Q.y - y[i]) * (Q === k.foe ? 0.75 : 1); if (d < best) { best = d; P = Q; } } k.foe = P;
      if ((k.cntT = (k.cntT || 0) - dt) <= 0) { k.cntT = 2; let n = 0; for (const w of C.folk) if (w.team !== H.team[i] && !w.brain && !w.hid && w.vit.hp > 0 && Math.hypot(w.x - x[i], w.y - y[i]) < 900) n++; if (n > 1) this._grow(i, n); }          // (somebody else has come to help)
      if (st > k.stage && k.act !== 'die' && k.act !== 'hold' && k.act !== 'toss') { k.stage = st; k.cd.roar = 0; if (k.boss) { k.cd.charge = k.cd.ring = k.cd.rays = k.cd.blink = 0; k.last = ''; this.start(i, 'shift', {w: P}); return; } if (!k.scrap) { this.start(i, 'roar', {w: P}); return; } k.cd.order = 0; C.shed(x[i], y[i]); if (P) { this.start(i, 'order', {a: Math.atan2(P.y - y[i], P.x - x[i]), w: P}); return; } }          // (a plate comes off; he doesn't scream about it)
      if (k.boss && !k.twice && !k.act && H.hp[i] < 45) { k.twice = true; this.start(i, 'wake', {w: P}); return; } if (k.boss && !k.mad && !k.act && !k.ward && ACT.nova && st > 1 && H.hp[i] < 15) { k.mad = true; this.start(i, 'nova', {a: 1.571, w: P, e: R() * 1000 | 0}); return; } if (k.boss && !k.ward && k.owed) { k.owed = false; this.start(i, 'parried'); return; }
      // (something in his way he can't get round, or you're far off: up, over the roofs, and down where you are)
      if (k.boss && P && !k.act && H.attacks && H.active) { if (Math.hypot(x[i] - (k.sx || 0), y[i] - (k.sy || 0)) > 16) { k.sx = x[i]; k.sy = y[i]; k.sT = 0; } else k.sT = (k.sT || 0) + dt; const near = Math.hypot(P.x - x[i], P.y - y[i]), see = H._sees(x[i], y[i], P.x, P.y); if (near < 620 && (!see || k.sT > 0.35)) { const c = (P.x - x[i]) / near, s = (P.y - y[i]) / near, a = Math.atan2(s, c); for (const o of [0, 0.5, -0.5]) if (C.wallAhead(x[i], y[i], Math.cos(a + o), Math.sin(a + o), 34) < 33 && (!C.wallsNear || C.wallsNear(x[i] + Math.cos(a + o) * 30, y[i] + Math.sin(a + o) * 26, 34).length)) { k.sT = k.blindT = 0; this.start(i, 'smash', {a}); return; } } k.blindT = see && near < 380 ? 0 : (k.blindT || 0) + dt; if (k.sT > 2.2 && !see || k.blindT > 6) { k.sT = k.blindT = 0; this.start(i, 'up', {x: P.x, y: P.y}); return; } }
      if (k.act) { this._moving(k, i, dt, P); return; } if (k.full > 0) k.full -= dt * 0.15;
      if (H.active && H.attacks && !k.boss && !(k.full > 6)) {          // somebody lies dead there, and nobody alive is near enough to matter more: he sees to that first
        let B = null, bd = 260; for (const w of C.folk) { if (w.team === H.team[i] || !(w.down && w.down.dead) || w.down.feast > 11 || w.lugged || w.hid) continue; const e = Math.hypot(w.x - x[i], w.y - y[i]); if (e < bd && H._clear(x[i], y[i], w.x, w.y)) { bd = e; B = w; } }
        if (B && (!P || best > Math.max(150, bd * 1.6))) { const a = Math.atan2(B.y - y[i], B.x - x[i]); if (bd < 27) { this.start(i, 'feed', {a, w: B}); return; } this._go(k, i, Math.cos(a), Math.sin(a), dt, 50); return; }
      }
      if (!H.active || !P) { this._go(k, i, 0, 0, dt); return; }
      const dx = P.x - x[i], dy = P.y - y[i], d = Math.hypot(dx, dy) || 1, sees = H._sees(x[i], y[i], P.gx === undefined ? P.x : P.gx, P.gy === undefined ? P.y : P.gy), a = Math.atan2(dy, dx); k.gap -= dt;
      if (sees && d < (k.scrap ? 480 : 360) && !k.seen && (k.age = (k.age || 0) + dt) > 0.5) { k.seen = true; this.start(i, k.scrap ? 'order' : 'roar', {a, w: P}); return; }
      if (k.gap <= 0 && H.attacks && sees) { const c = this._choose(k, i, P, d, a, st, players); if (c) { k.gap = k.boss ? rnd(0.5, 1) * [1.05, 0.6, 0.65][st] * (k.mad ? 0.5 : 1) : rnd(0.5, 1) * (1 - 0.22 * st); this.start(i, c[0], c[1]); return; } }
      // walking: straight at him in plain sight, otherwise the way round that everybody takes
      let ix = dx / d, iy = dy / d; const bold = k.boss && !sees && d < 620 && H.attacks; if (d < 30 && sees) { this._go(k, i, 0, 0, dt); k.a = a; this._face(k, a); return; }
      if (!bold && (!sees || !H._clear(x[i], y[i], P.x, P.y))) { const f = [0, 0], F = H.F[H.fieldOf && H.fieldOf[players.indexOf(P)] || 0]; H.flowAt(F, x[i], y[i], f); if (f[0] || f[1]) { ix = f[0]; iy = f[1]; } }
      this._through(k, i, ix, iy, 0); this._go(k, i, ix, iy, dt, k.boss ? [68, 98, 76][st] : (k.scrap ? 44 : 50) + 9 * st);
    }
    /** what to do about somebody that near */
    _choose(k, i, P, d, a, st, players) {
      const C = this.C, H = C.horde, x = H.x[i], y = H.y[i], L = [], add = (w, act, o) => { if (w > 0 && !(k.cd[act] > 0) && act !== k.last) L.push([w, act, o]); }; let close = 0; for (const Q of players) if (Q.team !== 1 && !(Q.off && Q.off()) && Math.hypot(Q.x - x, Q.y - y) < 86) close++;
      const clear = H._clear(x, y, P.x, P.y); if (d < 80) add(d < 56 ? 5 : 3, 'punch', {a}); if (d < 100) add(2 + 2 * close, 'slam', {a}); else if (d < 240 && clear) add(2.2, 'slam', {a}); if (d < 122 && !P.down) add(3, 'grab', {a});          // (the ground splits in front of him: a slam reaches a good way that way)
      if (d > 115 && d < 300 && clear) add(3.4, 'leap', {a, x: P.x + (P.vx || 0) * 0.45, y: P.y + (P.vy || 0) * 0.45});
      if (d > 105 && d < 450 && clear) add(4, 'charge', {a, x: P.x, y: P.y});
      if (d > 96 && d < 470 && !(k.cd.toss > 0)) { const z = k.scrap ? 0 : this._zombieNear(i, 54); if (z) add(3.4, 'pick', {a, z}); const e = C.lumpNear(x, y, 46); if (e) add(3, 'pick', {a, e: e.n}); else if (!z && d > 150) add(3, 'pick', {a, e: -2}); }          // (-2: nothing to hand, so he tears a lump out of the ground)
      if (k.boss) {          // (each of the three fights in his own way: what the others do, he doesn't)
        const e = R() * 1000 | 0, not = s => { for (let n = L.length - 1; n >= 0; n--) if (s.includes(L[n][1])) L.splice(n, 1); };
        if (st === 0) { not(['charge', 'punch', 'roar']); if (d < 80) add(3.5, 'punch', {a}); if (d > 180 && d < 450 && clear) add(1.4, 'charge', {a, x: P.x, y: P.y}); if (d > 30 && d < 360) add(6, 'spikes', {a, w: P, e}); if (d < 185) add(4.5, 'clap', {a, w: P}); if (d > 90) add(1.4, 'roar', {a, w: P}); }
        else if (st === 1) { not(['pick', 'slam', 'point', 'roar']); if (d > 70 && d < 470 && clear) add(5, 'charge', {a, x: P.x, y: P.y}); if (d < 70) add(1.5, 'slam', {a}); if (d < 340) add(4, 'ring', {a, e}); if (d < 215) add(6, 'breath', {a, w: P}); if (d < 260) add(5, 'whirl', {a, w: P}); if (d < 460) add(3.6, 'rain', {a, w: P}); if (d > 120) add(1.2, 'roar', {a, w: P}); }
        else { not(['pick', 'slam', 'leap', 'charge', 'grab', 'point', 'roar']); if (d < 380) add(7, 'rays', {a: 1.571, w: P, e}); if (d > 60 && d < 520) add(6, 'blink', {a, x: P.x + (P.vx || 0) * 0.3, y: P.y + (P.vy || 0) * 0.3, w: P}); if (d > 70 && d < 480) add(4.6, 'sun', {a, w: P}); if (d < 340) add(5, 'spiral', {a, w: P, e}); if (d < 470) add(5, 'rain', {a, w: P}); if (d < 150) add(2.5, 'ring', {a, e}); }
        if (this._moreChoose) this._moreChoose(add, st, d, a, P, k);
      }
      if (k.scrap) { if (d > 110 && !(k.cover > 0) && this._pack(i, 340) >= 2) add(6, 'order', {a, w: P}); } else if (d > 70) { const n = this._pack(i, REACH); add(n < 14 ? 2.8 : 1.6, 'roar', {a, w: P}); if (n >= 3) add(1.8, 'point', {a, x: P.x, y: P.y, w: P}); }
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
      const C = this.C, H = C.horde, A = ACT[k.act], c = Math.cos(k.a), s = Math.sin(k.a), aim = {punch: 0.35, grab: 0.41, charge: A.wind}[k.act]; if (aim && !k.aimed && k.t >= aim) { k.aimed = true; C.tell([k.uid, 'aim', Math.round(k.a * 1000) / 1000]); }
      if (k.act === 'punch') { if (k.t < 0.34 && P) { k.a += clamp(wrap(Math.atan2(P.y - H.y[i], P.x - H.x[i]) - k.a), -2.4 * dt, 2.4 * dt); } this._go(k, i, c, s, dt, k.t > 0.36 && k.t < 0.64 && !(P && Math.hypot(P.x - H.x[i], P.y - H.y[i]) < 30) ? 235 : 0); }
      else if (k.act === 'grab') { if (k.t < 0.4 && P) k.a += clamp(wrap(Math.atan2(P.y - H.y[i], P.x - H.x[i]) - k.a), -3 * dt, 3 * dt); this._go(k, i, c, s, dt, k.t > 0.36 && k.t < 0.68 && !(P && Math.hypot(P.x - H.x[i], P.y - H.y[i]) < 26) ? 330 : 0); }
      else if (k.act === 'leap') {
        if (k.t >= A.wind && k.t < A.hit) { if (k.jx === undefined) { const x = H.x[i], y = H.y[i], dx = k.tx - x, dy = k.ty - y, d = Math.hypot(dx, dy) || 1, l = Math.max(0, Math.min(d, 320, C.wallAhead(x, y, dx / d, dy / d, 344) - 24)); k.jx = x; k.jy = y; k.lx = x + dx / d * l; k.ly = y + dy / d * l; } const u = (k.t - A.wind) / (A.hit - A.wind); H.x[i] = k.jx + (k.lx - k.jx) * u; H.y[i] = k.jy + (k.ly - k.jy) * u; H.vx[i] = H.vy[i] = 0; H.anim[i] = 0; }
        else this._go(k, i, 0, 0, dt);
      }
      else if (k.act === 'charge') {
        if (k.t < A.wind) { if (P) { k.a += clamp(wrap(Math.atan2(P.y - H.y[i], P.x - H.x[i]) - k.a), -3 * dt, 3 * dt); } this._go(k, i, -c, -s, dt, k.t > 0.3 ? 14 : 0); this._face(k, k.a); return; }
        if (P && k.t < A.wind + 0.9) k.a += clamp(wrap(Math.atan2(P.y - H.y[i], P.x - H.x[i]) - k.a), -0.55 * dt, 0.55 * dt); const x0 = H.x[i], y0 = H.y[i], v0 = Math.hypot(H.vx[i], H.vy[i]); this._through(k, i, c, s, 1); this._go(k, i, c, s, dt, 262 + 20 * this.stageOf(i)); k.ran += Math.hypot(H.x[i] - x0, H.y[i] - y0);
        const got = ((H.x[i] - x0) * c + (H.y[i] - y0) * s) / dt; k.pace = Math.max(k.pace || 0, v0); if (k.boss && k.pace > 90 && got < k.pace * 0.6 && (k.through = (k.through || 0)) < 3 && this._break(k, i, H.x[i] + c * 26, H.y[i] + s * 22, 30, c, s)) { k.through++; k.pace = 0; H.vx[i] = c * 170; H.vy[i] = s * 170; return; } if (k.pace > 110 && got < k.pace * 0.5) { const m = [k.uid, 'wall', Math.round(H.x[i]), Math.round(H.y[i]), Math.round(k.a * 1000) / 1000]; this._wall(m); C.tell(m); k.hurtCd = 6; H.vx[i] = -c * 90; H.vy[i] = -s * 70; H.hp[i] = Math.max(2, H.hp[i] - 1.5); k.runs = 0; this.start(i, 'dazed'); return; }          // (into a wall, with all he weighs)
        const past = P && (P.x - H.x[i]) * c + (P.y - H.y[i]) * s < -190; if (k.ran > 640 || past) { k.t = A.T; }          // (he can't pull up right behind you: he goes on for a good stretch, and whatever is there stops him)
      }
      else if (k.act === 'blink' || k.act === 'comet') { if (k.t > (k.act === 'comet' ? A.gone : 0.6) && k.jx === undefined) { k.jx = H.x[i]; for (let n = 0; n < 60; n++) { const a1 = R() * TAU, r = n * 2.2, X = k.tx + Math.cos(a1) * r, Y = k.ty + Math.sin(a1) * r * 0.8; if (H.canStand(X, Y)) { H.x[i] = X; H.y[i] = Y; break; } } H.vx[i] = H.vy[i] = 0; } this._go(k, i, 0, 0, dt); }
      else if (k.act === 'breath') { if (P && k.t < A.off) { k.a += clamp(wrap(Math.atan2(P.y - H.y[i], P.x - H.x[i]) - k.a), -(k.t < A.on ? 3 : 0.62) * dt, (k.t < A.on ? 3 : 0.62) * dt); this._face(k, k.a); if ((k.sayT = (k.sayT || 0) - dt) <= 0) { k.sayT = 0.1; C.tell([k.uid, 'aim', Math.round(k.a * 1000) / 1000]); } } this._go(k, i, 0, 0, dt); }
      else if (k.act === 'smash') { if (k.t < 0.3) { const a = P ? Math.atan2(P.y - H.y[i], P.x - H.x[i]) : k.a; k.a += clamp(wrap(a - k.a), -3 * dt, 3 * dt); this._face(k, k.a); } this._go(k, i, c, s, dt, k.t > A.hit - 0.06 && k.t < A.hit + 0.32 ? 150 : 0); }
      else if (k.act === 'clap') { if (k.t < 0.6 && P) { k.a += clamp(wrap(Math.atan2(P.y - H.y[i], P.x - H.x[i]) - k.a), -2.6 * dt, 2.6 * dt); this._face(k, k.a); } else if (!k.aimed) { k.aimed = true; C.tell([k.uid, 'aim', Math.round(k.a * 1000) / 1000]); } this._go(k, i, 0, 0, dt); }
      else if (k.act === 'whirl') { const on = k.t > A.wind && k.t < A.off; let ix = c, iy = s; if (P) { const dx = P.x - H.x[i], dy = P.y - H.y[i], d = Math.hypot(dx, dy) || 1; ix = dx / d; iy = dy / d; if (d < 12) ix = iy = 0; } if (on) this._through(k, i, ix, iy, 1); this._go(k, i, ix, iy, dt, on ? 84 + 14 * this.stageOf(i) : 0); }
      else if (k.act === 'feed') { const b = k.told, e = b ? Math.hypot(b.x - H.x[i], b.y - H.y[i]) : 99, near = P && Math.hypot(P.x - H.x[i], P.y - H.y[i]) < 130 && H._sees(H.x[i], H.y[i], P.x, P.y); k.full = (k.full || 0) + dt; this._go(k, i, c, s, dt, e > 20 ? 30 : 0); if (!H.active || !b || !(b.down && b.down.dead) || b.lugged || !C.folk.includes(b) || near || e > 44 || k.full > 12 || H.hp[i] < k.feed0 - 1) { if (k.full <= 12) k.full = Math.max(0, k.full - 1); this._stop(k); C.tell([k.uid, 'end']); } return; }
      else if (k.act === 'guard') {          // behind his arms he comes on, slowly, turned to whoever fires at him; a while after the last shot they come down. Kept under fire he has had enough at some point and strikes out, and that's when he's open
        k.quiet += dt; k.a += clamp(wrap((k.shotA || 0) - k.a), -5.5 * dt, 5.5 * dt); this._face(k, k.a); if ((k.sayT = (k.sayT || 0) - dt) <= 0 && Math.abs(wrap(k.a - (k.saidA || 9))) > 0.12) { k.sayT = 0.12; k.saidA = k.a; C.tell([k.uid, 'aim', Math.round(k.a * 1000) / 1000]); }
        const d = P ? Math.hypot(P.x - H.x[i], P.y - H.y[i]) : 1e9, sees = P && H._sees(H.x[i], H.y[i], P.x, P.y); let ix = 0, iy = 0; if (P && d > 40) { ix = (P.x - H.x[i]) / d; iy = (P.y - H.y[i]) / d; if (!sees || !H._clear(H.x[i], H.y[i], P.x, P.y)) { const f = [0, 0]; H.flowAt(H.F[0], H.x[i], H.y[i], f); if (f[0] || f[1]) { ix = f[0]; iy = f[1]; } } } this._through(k, i, ix, iy, 0); this._go(k, i, ix, iy, dt, H.active ? 34 : 0);
        if (H.attacks && H.active && sees && k.t > (d < 90 ? 0.75 : 2.8)) { const s1 = this._choose(k, i, P, d, Math.atan2(P.y - H.y[i], P.x - H.x[i]), this.stageOf(i), [P]); if (s1 && s1[0] !== 'order' && s1[0] !== 'pick') { k.gap = rnd(0.4, 0.8); this.start(i, s1[0], s1[1]); return; } }
        if (k.quiet > 0.95) { this._stop(k); C.tell([k.uid, 'end']); } return;
      }
      else if (k.act === 'hold') { const Q = this._mark(k, i, P); if (Q) { const a = Math.atan2(Q[1] - H.y[i], Q[0] - H.x[i]); this._go(k, i, Math.cos(a), Math.sin(a), dt, 26); this._face(k, a); if (k.t > 0.95) { this.start(i, 'toss', {a, x: Q[0], y: Q[1]}); return; } } else this._go(k, i, 0, 0, dt); }
      else this._go(k, i, 0, 0, dt);
      if (k.t < A.T) return; const was = k.act;
      if (was === 'die') { this.kinds.delete(k.uid); this.by.delete(k.uid); C.dies(i, k.scrap); this.scraps.delete(k.uid); if (k.boss) { this.bosses.delete(k.uid); this.fell = true; } return; }
      if (was === 'finale') { this.start(i, 'die'); return; } if (was === 'comet' && k.e < 2 && P && Math.hypot(P.x - H.x[i], P.y - H.y[i]) < 620) { const q = P; this.start(i, 'comet', {a: Math.atan2(q.y - H.y[i], q.x - H.x[i]), x: q.x + (q.vx || 0) * 0.55, y: q.y + (q.vy || 0) * 0.55, e: k.e + 1}); return; }
      if (was === 'up') { let q = null; for (let n = 0; n < 220 && !q; n++) { const a = R() * TAU, r = 10 + n * (n < 40 ? 3 : 1.9), x = (P ? P.x : k.tx) + Math.cos(a) * r, y = (P ? P.y : k.ty) + Math.sin(a) * r * 0.8; if (H.canStand(x, y)) q = [x, y]; } if (q) { H.x[i] = q[0]; H.y[i] = q[1]; H.vx[i] = H.vy[i] = 0; } this.start(i, 'land'); return; }
      if (was === 'rise') { this._stop(k); k.seen = true; k.came = true; this.start(i, 'roar', {a: 1.571, w: P}); return; }
      if (was === 'shift') { this._stop(k); C.tell([k.uid, 'end']); k.gap = 0.3; if (this.stageOf(i) > 1) this.start(i, 'rays', {a: 1.571, w: P, e: R() * 1000 | 0}); return; }
      if (was === 'charge') { k.through = 0; if (k.boss && this.stageOf(i) === 1 && P && (k.runs = (k.runs || 0) + 1) < 3 && Math.hypot(P.x - H.x[i], P.y - H.y[i]) < 620) { this.start(i, 'charge', {a: Math.atan2(P.y - H.y[i], P.x - H.x[i]), x: P.x, y: P.y}); return; } k.runs = 0; }          // (and again, and again)
      if (was === 'land') { this._stop(k); k.seen = true; if (!k.came) { k.came = true; this.start(i, 'roar', {w: P}); return; } C.tell([k.uid, 'end']); k.gap = 0.5; return; }
      if (was === 'pick') { if (k.got && P) { const Q = this._mark(k, i, P) || [P.x, P.y]; this.start(i, 'toss', {a: Math.atan2(Q[1] - H.y[i], Q[0] - H.x[i]), x: Q[0], y: Q[1]}); return; } }
      if (was === 'grab' && k.got) { this.start(i, 'hold', {w: k.got.w}); return; }
      if (was === 'punch' && P && this.stageOf(i) > 0 && (k.boss ? (k.row = k.second ? k.row || 1 : 0) < [0, 1, 3][this.stageOf(i)] : !k.second) && Math.hypot(P.x - H.x[i], P.y - H.y[i]) < (k.boss ? 92 : 74)) { k.second = true; k.row = (k.row || 0) + 1; this.start(i, R() < 0.35 && !(k.cd.slam > 0) ? 'slam' : 'punch', {a: Math.atan2(P.y - H.y[i], P.x - H.x[i])}); return; }
      if (was !== 'punch' || k.second) k.second = false; this._stop(k); C.tell([k.uid, 'end']);
    }
    /** whom, or what, to throw it at: somebody else first, then the nearest wall, then just away */
    _mark(k, i, P) {
      const C = this.C, H = C.horde, x = H.x[i], y = H.y[i], me = k.got && k.got.w; if (!me) return P ? [P.x + (P.vx || 0) * 0.35, P.y + (P.vy || 0) * 0.35] : null;
      let b = null, bd = 400; for (const w of C.folk) { if (w === me || w.team === H.team[i] || w.vit.hp <= 0 || w.down || w.safeT > 0) continue; const d = Math.hypot(w.x - x, w.y - y); if (d < bd && d > 40 && C.open(x, y, w.x, w.y)) { bd = d; b = [w.x, w.y]; } } if (b) return b; if (k.away) return k.away;
      let w = null, wd = 999; for (let q = 0; q < 16; q++) { const a = q / 16 * TAU, l = C.wallAhead(x, y, Math.cos(a), Math.sin(a), 230); if (l > 50 && l < wd) { wd = l; w = a; } } if (w === null) w = R() * TAU; const l = Math.min(wd, 260); return k.away = [x + Math.cos(w) * l, y + Math.sin(w) * l];
    }
    _stop(k) { if (k.got) this._letGo(k); k.act = ''; k.t = 0; k.away = null; }

    // ------------------------------------------------------------ every computer: the scene itself
    update(dt) {
      const C = this.C, H = C.horde; if (this.late.length) { const L = this.late.splice(0); for (const [m, t] of L) { if (C.index(m[0]) < 0) { if (H.time - t < 8) this.late.push([m, t]); continue; } if (m[1] === 'ward') this.hear(m); else { const q = m.slice(); q[10] = (m[10] || 0) + H.time - t; if (ACT[m[1]] && q[10] < ACT[m[1]].T) this.hear(q); } } } this._ways(dt); if (!this.by.size && !this.air.length) return;
      for (const [uid, k] of [...this.by]) {
        const i = C.index(uid, k.i); if (i < 0 || !H.alive[i]) { if (k.got) this._letGo(k); if (k.act === 'die') this._lies(k); C.glow(uid); this.by.delete(uid); continue; } k.i = i; if (H.kind[i] !== 1) this.make(i);
        const x = H.x[i], y = H.y[i], moved = Math.hypot(x - k.x, y - k.y); k.v = dt > 0 ? (k.v || 0) + (moved / dt - (k.v || 0)) * Math.min(1, dt * 12) : 0; k.x = x; k.y = y; k.flash -= dt; k.idle = (k.idle || 0) + dt;
        const run = k.act === 'charge' && k.t > ACT.charge.wind, p0 = k.ph; k.ph += Math.min(moved, 20) / (run ? 92 : 62); if (!k.act || run || k.act === 'hold') { const n = run ? 3 : 2; if (Math.floor(k.ph * n) !== Math.floor(p0 * n) && moved > 0 && !(k.hov > 5)) this._step(k, x, y, run); }
        if (!k.act && (k.growlT -= dt) <= 0) { k.growlT = rnd(2.4, 5.5); C.snd('zombieidle', {x, y, vol: 1.9, rate: rnd(0.36, 0.5)}); }
        { const L = ACT.leap, u = k.act === 'leap' ? clamp((k.t - L.wind) / (L.hit - L.wind), 0, 1) : 0; k.z = u > 0 && u < 1 ? Math.sin(u * Math.PI) * (k.boss ? 90 : 66) : k.act === 'comet' ? (A => k.t < A.wind || k.t > A.hit ? 0 : k.t < A.gone ? 620 * Math.pow((k.t - A.wind) / (A.gone - A.wind), 2) : k.t < A.back ? 620 : 620 * (1 - Math.pow((k.t - A.back) / (A.hit - A.back), 2)))(ACT.comet) : k.act === 'up' && k.t > ACT.up.wind ? 620 * Math.pow((k.t - ACT.up.wind) / 0.54, 2) : k.act === 'rise' && k.t > 5.3 && k.t < ACT.rise.hit ? 26 * Math.sin((k.t - 5.3) / 0.62 * Math.PI) : k.act === 'land' && k.t < ACT.land.hit ? 520 * (1 - Math.pow(k.t / ACT.land.hit, 2)) : 0; }
        if (k.boss) { this._own(k, i, x, y, dt); const st = this.stageOf(i); this.cold = st > 1 && !(k.act === 'shift' && k.t < ACT.shift.hit); const up = this.cold && !REEL.has(k.act) && !['punch', 'ring', 'clap', 'die', 'up', 'land', 'smash', 'blink', 'finale'].includes(k.act) ? 13 + 3 * Math.sin(k.idle * 2.1) : 0; k.hov = (k.hov || 0) + (up - (k.hov || 0)) * Math.min(1, dt * 5); }
        { const f = H.face[i], hot = k.boss ? 0.5 + 0.35 * this.stageOf(i) + (k.act === 'sun' && k.t < 2.9 ? 1.5 * k.t / 2.9 : k.act === 'shift' ? k.t < 2.4 ? 1.4 * k.t / 2.4 : Math.max(0, 3 - (k.t - 2.4) * 2) : k.act === 'rise' ? 1.3 : k.act === 'spiral' || k.act === 'breath' || k.act === 'rays' ? 0.8 : 0) : k.act === 'roar' ? 1 : k.act === 'charge' || k.act === 'leap' || k.act === 'slam' ? 0.55 : 0; if (k.act === 'die' && k.t > 2.4) C.glow(uid); else C.glow(uid, x + (f === 1 ? -18 : f === 2 ? 18 : 0), y + (f === 0 ? 10 : f === 3 ? -20 : 0), (f === 3 && !this.cold ? 34 : 50) + (k.boss ? this.cold ? 50 : 84 : 0) + (this.cold ? 120 : 70) * hot, (f === 3 && !k.boss ? 0.35 : k.boss && !this.cold ? 1.25 : 0.75) + 0.6 * hot, k.boss ? this.cold ? [0.42, 0.66, 1] : this.stageOf(i) ? [1, 0.36, 0.1] : [1, 0.72, 0.36] : undefined); }          // (what burns behind that mask: you see it coming in the dark)
        if (k.hunt > 0) this._hunt(k, i, dt); if (k.jarT > 0) k.jarT -= dt; if (k.cover > 0) this._cover(k, i, dt);
        if (k.act) { const t0 = k.t; let d2 = dt; if (!H.own[i] && global.performance) { const now = performance.now(); if (k.w0 === null || k.w0 === undefined) k.w0 = now - k.t * 1000; const lag = (now - k.w0) / 1000 - k.t - dt; if (lag > 0.12) d2 += Math.min(lag, 0.25); }          // (a slow computer hurries after the others, or its beams would point somewhere else)
          k.t += d2; this._scene(k, i, t0, k.t, dt); if (!H.own[i] && ACT[k.act] && k.t > ACT[k.act].T + 0.5 && k.act !== 'die') this._stop(k); } if (k.got) this._carry(k, i, dt);
      }
      for (let q = this.air.length - 1; q >= 0; q--) { const f = this.air[q]; f.t += dt; if (this._fly(f)) this.air.splice(q, 1); }
    }
    /** him over there: every one of the dead for a long way round, whether you can see it or not, goes after that one and stays after him */
    _send(k, i, secs) { k.prey = k.told; k.hunt = k.prey ? secs : 0; k.huntT = 0; }
    _hunt(k, i, dt) {
      const C = this.C, H = C.horde, w = k.prey; if (!w || (k.hunt -= dt) <= 0 || !C.folk.includes(w) || w.vit.hp <= 0) { k.prey = null; k.hunt = 0; return; } if ((k.huntT -= dt) > 0) return; k.huntT = 0.35;
      const c = H.calls.get(k) || {}; c.x = w.x; c.y = w.y; c.till = H.time + 1; H.calls.set(k, c); for (let j = 0; j < H.count; j++) if (H.alive[j] && H.own[j] && !H.kind[j] && H.team[j] === H.team[i] && Math.abs(H.x[j] - w.x) < FAR && Math.abs(H.y[j] - w.y) < FAR && Math.hypot(H.x[j] - w.x, H.y[j] - w.y) > 44) H.callT[j] = Math.max(H.callT[j], 1);
    }
    /** those near him keep behind him, in rows no broader than he is, as seen from the one he's after; near enough, and he lets them go. Worked out the same way on every computer, each for its own */
    _cover(k, i, dt) {
      const C = this.C, H = C.horde, w = k.told, x = H.x[i], y = H.y[i]; k.cover -= dt; if (!w || !C.folk.includes(w) || w.vit.hp <= 0) k.cover = 0; const d = w ? Math.hypot(w.x - x, w.y - y) : 0; if (k.cover > 0 && d < 78) { k.cover = 0; k.rush = true; }
      if (k.cover <= 0) { const L = k.squad || []; k.squad = null; k.cd.order = Math.max(k.cd.order || 0, 7); for (const u of L) { H.orders.delete(u); const j = C.index(u); if (k.rush && j >= 0 && H.alive[j]) H.rageT[j] = Math.max(H.rageT[j], 6); } if (k.rush && L.length) C.snd('zombieidle', {x, y, vol: 2.2, rate: 0.62}); k.rush = false; return; }          // (now)
      if ((k.coverT = (k.coverT || 0) - dt) > 0) return; k.coverT = 0.18; if (H.own[i] && (k.coverN = (k.coverN || 0) + 1) % 6 === 1) C.tell([k.uid, 'cover', w.nid || 0, Math.round(k.cover)]); const a = k.act === 'guard' ? k.a : Math.atan2(w.y - y, w.x - x), c = Math.cos(a), s = Math.sin(a), L = []; for (let j = 0; j < H.count; j++) if (j !== i && H.alive[j] && !H.kind[j] && !H.down[j] && H.team[j] === H.team[i] && Math.abs(H.x[j] - x) < 330 && Math.abs(H.y[j] - y) < 330) L.push(H.uid[j]);
      L.sort((p, q) => p - q); if (L.length > 15) L.length = 15; for (const u of k.squad || []) if (!L.includes(u)) H.orders.delete(u); k.squad = L;
      L.forEach((u, n) => { const row = Math.floor(n / 3), col = [0, -1, 1][n % 3], back = 31 + row * 17, side = col * 16; let X = x - c * back - s * side, Y = y - (s * back - c * side) * 0.85; if (!C.free(X, Y) || !C.open(x, y, X, Y)) { X = x - c * (22 + row * 9); Y = y - s * (20 + row * 8); if (!C.free(X, Y)) { X = x; Y = y; } } const o = H.orders.get(u) || {}; o.x = X; o.y = Y; o.till = H.time + 0.7; H.orders.set(u, o); });
    }
    /** a foot comes down: you hear it, you feel it, and the ground jumps */
    _step(k, x, y, run) {
      const C = this.C, c = run ? 0.8 : 1, side = (k.foot = -(k.foot || 1)) * 8, up = this.C.horde.face[k.i] === 1 || this.C.horde.face[k.i] === 2; C.thump(x, y, run ? 1.15 : 1);
      C.snd('boomsub', {x, y, vol: 1.7 * c, rate: rnd(0.78, 0.88), merge: 0.05}); C.snd('blockbreak', {x, y, vol: 0.55 * c, rate: rnd(0.42, 0.5)}); C.snd('thud', {x, y, vol: 1.5 * c, rate: rnd(0.42, 0.5)}); C.snd('explosionsmall', {x, y, vol: 0.3 * c, rate: rnd(0.36, 0.42)}); if (R() < 0.4) C.snd('boomdirt', {x, y, vol: 0.4 * c, rate: 1.2, delay: 0.08});
      const X = x + (up ? 0 : side), Y = y + (up ? side * 0.4 : 0) + 1; C.dust(X, Y, run ? 16 : 13); C.dust(X, Y, 6); C.hop(x, y, run ? 90 : 120, run ? 3 : 4); for (let q = 0; q < 7; q++) { const a = q / 7 * TAU, r = rnd(18, 44); C.grit(X + Math.cos(a) * r, Y + Math.sin(a) * r * 0.65); }
    }
    _scene(k, i, t0, t, dt) {
      const C = k.boss ? this.B : k.scrap ? this.W : this.C, H = C.horde, A = ACT[k.act], x = H.x[i], y = H.y[i], c = Math.cos(k.a), s = Math.sin(k.a), at = q => t0 < q && t >= q; if (k.boss && this._moreScene && this._moreScene(k, i, t0, t, dt)) return;
      if (k.act === 'feed') {          // both hands in it, a pull, and up to the jaw
        const w = k.told, u0 = t0 % 2.7, u = t % 2.7, h = q => u0 < q && u >= q; if (!w || !w.down) return; for (const q of [0.3, 0.9, 1.3]) if (h(q)) { if (H.own[i]) C.bite(i); C.shakeAt(x, y, q > 1 ? 0.22 : 0.12, 150); C.snd('meleecrush', {x: w.x, y: w.y, vol: 0.9, rate: 0.62}); C.dust(w.x, w.y, 4); if (k.scrap) C.snd('clank', {x, y, vol: 0.5, rate: 0.7}); }
        if (h(1.3)) { C.snd('gore', {x: w.x, y: w.y, vol: 1.2, rate: 0.6}); C.gush(w.x, w.y); } if (h(1.8) || h(2.2)) { C.snd('meleecrush', {x, y, vol: 0.6, rate: 0.8}); C.bleed({x: x + c * 14, y: y + s * 10, uid: -1}, 0.3); }
        return;
      }
      if (k.act === 'roar') {
        if (at(A.on)) { for (const [r, v, d] of [[0.36, 3.4, 0], [0.46, 3, 0.06], [0.3, 3, 0.3], [0.4, 2.6, 0.6], [0.33, 2.8, 0.85], [0.27, 2.4, 1.25]]) C.snd('zombieidle', {x, y, vol: v, rate: r, delay: d}); C.snd('explosionretro', {x, y, vol: 0.9, rate: 0.4}); C.snd('boomsub', {x, y, vol: 2, rate: 0.6}); C.shiver(x, y, 420, A.off - A.on); C.dust(x, y, 26); C.fear(k, x, y, 480); }
        if (t > A.on && t < A.off) {          // (all the while: the picture won't hold still, the air comes at you in waves and everything loose jumps)
          C.quake(x, y, 0.86 * (1 - 0.35 * (t - A.on) / (A.off - A.on)), 560); const m = q => Math.floor(t * q) !== Math.floor(t0 * q);
          if (m(9)) C.spit(x + (H.face[i] === 1 ? -13 : H.face[i] === 2 ? 13 : 0), y + (H.face[i] === 0 ? 4 : 0), k.a, 30); if (m(4.5)) { C.ring(x, y - 13, 150, 0.5); C.hop(x, y, 240, 5); C.snd('boomsub', {x, y, vol: 0.9, rate: 1.1}); } if (m(16)) for (let q = 0; q < 4; q++) { const a = R() * TAU, r = rnd(30, 130); C.gust(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.7, a); }
        }
        if (at(0.7)) for (let j = 0; j < H.count; j++) if (H.alive[j] && !H.kind[j] && H.team[j] === H.team[i] && Math.hypot(H.x[j] - x, H.y[j] - y) < REACH) H.rageT[j] = 11 + R() * 3;          // (they get up on their toes: faster, and nobody gives up)
        if (at(0.7)) this._send(k, i, 16);
        if (at(1.1)) { C.answer(k.told); if (H.own[i]) C.summon(k.told, 5 + 2 * this.stageOf(i), H.team[i]); }          // (and from where you can't see, more of them come)
      } else if (k.act === 'rise') {          // the ground gives, something burns down there, and then he climbs out of it
        const m = q => Math.floor(t * q) !== Math.floor(t0 * q); k.cameUp = true;
        for (const [q, r, v] of [[0.5, 26, 0.5], [1.1, 46, 0.7], [1.75, 72, 0.9]]) if (at(q)) { if (q < 1) C.crash(x, y, r, 0.35 * v); else { C.snd('explosionsmall', {x, y, vol: 0.8 + 0.6 * v, rate: 0.55}); C.snd('blockbreak', {x, y, vol: 1 + v, rate: 0.5}); C.dust(x, y, 24); C.ring(x, y - 10, r * 1.6, 0.5); } C.hop(x, y, 160 + r, 5 + 6 * v); C.shiver(x, y, 420, 0.6); C.snd('boomsub', {x, y, vol: 2 * v, rate: 0.5}); C.boomp(x, y, 1.2 * v); } if (t < 2.5) C.quake(x, y, 0.1 + 0.16 * t, 900); for (const [q, r] of [[1.1, 14], [1.45, 24], [1.75, 34], [2.1, 43], [2.5, 50]]) if (at(q)) C.pool(x, y + 3, r, 0); if (at(7.0)) C.pool(x, y + 3, 50, 1);
        if (at(2.5)) { C.snd('explosionretro', {x, y, vol: 1.2, rate: 0.34}); C.snd('explosionfire', {x, y, vol: 1.2, rate: 0.5}); } if (t > 2.3 && t < 5.4 && m(9)) { C.blaze(x + rnd(-34, 34), y + rnd(-6, 10)); C.grit(x + rnd(-52, 52), y + rnd(-18, 22)); } if (at(3.35)) { C.snd('zombieidle', {x, y, vol: 3, rate: 0.26}); C.snd('choke', {x, y, vol: 1.4, rate: 0.3}); }
        for (const q of [4.2, 4.95]) if (at(q)) { C.snd('zombieidle', {x, y, vol: 3, rate: 0.36}); C.snd('blockbreak', {x, y, vol: 2, rate: 0.42}); C.snd('boomsub', {x, y, vol: 2, rate: 0.6}); C.quake(x, y, 0.7, 1000); C.dust(x, y, 26); C.hop(x, y, 260, 9); C.boomp(x, y, 2); if (H.own[i]) C.rattle(x, y, 200); } if (t > 2.5 && t < 5.3) C.quake(x, y, 0.24, 900);
        if (at(5.4)) C.snd('heavyswing', {x, y, vol: 2, rate: 0.4});
        if (at(A.hit)) { C.crash(x, y, 150, 1.5); C.boomp(x, y, 3.4); C.shiver(x, y, 900, 1.8); C.hop(x, y, 340, 15); C.quake(x, y, 1, 1400); C.ring(x, y - 10, 280, 0.9); C.snd('explosion', {x, y, vol: 1.4, rate: 0.5}); this.waves.push({x, y, a: 0, w: 9, t: 0, T: 0.7, r: 300}); if (H.own[i]) { this._break(k, i, x, y, 150); C.smashAhead(x, y, 120, 2000); C.rattle(x, y, 320); for (let q = 0; q < 10; q++) { const a = q / 10 * TAU; C.fire(x + Math.cos(a) * 84, y + Math.sin(a) * 62, 10, 7); } } }
      } else if (k.act === 'shift') {          // he goes to pieces, the fire runs together in him, and what stands there after the bang is worse
        const m = q => Math.floor(t * q) !== Math.floor(t0 * q); if (at(0.05)) { C.snd('woodbreak', {x, y, vol: 2, rate: 0.55}); C.snd('glassbreak', {x, y, vol: 1.2, rate: 0.5}); C.shakeAt(x, y, 0.8, 600); C.dust(x, y, 20); C.maskBits(x, y); } if (at(0.5)) { C.snd('boomsub', {x, y, vol: 2, rate: 0.7}); C.crash(x, y, 34, 0.4); }
        if (t > 0.6 && t < A.hit) { C.quake(x, y, 0.12 + 0.5 * Math.pow(t / A.hit, 2), 700); if (m(5 + t * 4)) { C.snd('boomsub', {x, y, vol: 0.7 + t * 0.5, rate: 0.6 + t * 0.35}); C.hop(x, y, 200, 2 + 3 * t); } if (m(14)) { const a = R() * TAU, r = rnd(70, 200); C.gust(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.7, a + Math.PI); } }
        if (at(1.5)) C.snd('zombieidle', {x, y, vol: 3.2, rate: 0.3}); if (at(A.hit - 0.25)) C.snd('heavyswing', {x, y, vol: 1.8, rate: 0.35});
        if (at(A.hit)) { const two = this.stageOf(i) > 1; C.snd('explosion', {x, y, vol: 1.7, rate: 0.5}); C.snd('explosionfire', {x, y, vol: 1.6, rate: 0.5}); for (const [r, v, d] of [[0.34, 3.4, 0], [0.44, 3, 0.05], [0.28, 3, 0.35], [0.38, 2.6, 0.8]]) C.snd('zombieidle', {x, y, vol: v, rate: r, delay: d}); C.crash(x, y, 130, 1.3); C.boomp(x, y, 3.2); C.quake(x, y, 1, 1200); C.shiver(x, y, 800, 2); C.hop(x, y, 320, 14); this.waves.push({x, y, a: 0, w: 9, t: 0, T: 0.8, r: 340}); k.boomT = H.time;
          for (const w of C.folk) if (w.team !== H.team[i] && C.mine({w}) && w.vit.hp > 0 && !w.down && !(w.safeT > 0)) { const dx = w.x - x, dy = w.y - y, d = Math.hypot(dx, dy) || 1; if (d < 260) { const v = {w, x: w.x, y: w.y}; if (d < 130) C.fell(v, dx / d, dy / d, 2.6); else C.shoved(v, dx / d, dy / d, 330 * (1 - d / 340)); C.jar(v, 0.35, Math.atan2(dy, dx)); } }
          if (H.own[i]) { this._break(k, i, x, y, two ? 150 : 124); C.smashAhead(x, y, 100, 2000); C.rattle(x, y, 340); if (!two) for (let q = 0; q < 12; q++) { const a = q / 12 * TAU; C.fire(x + Math.cos(a) * 96, y + Math.sin(a) * 72, 9, 5); } if (!two) { k.ward = C.statues(x, y, 2 + Math.min(3, k.pl || 1), H.team[i]); k.owed = k.ward.length > 0; this.C.tell([k.uid, 'ward', k.ward]); } } }
        if (t > A.hit && t < A.hit + 1.3) C.quake(x, y, 0.6 * (1 - (t - A.hit) / 1.5), 700);
      } else if (k.act === 'smash') {
        if (at(0.3)) C.snd('heavyswing', {x, y, vol: 1.6, rate: 0.5}); if (at(A.hit)) { const X = x + c * 26, Y = y + s * 22; C.crash(X, Y, 44, 0.7); C.boomp(x, y, 1.7); C.shiver(x, y, 260, 0.6); C.hop(x, y, 180, 8); C.swipe(X, Y - 6, k.a, 34); this._hits(k, i, x + c * 40, y + s * 32, 46, v => { const l = Math.hypot(v.x - x, v.y - y) || 1, nx = (v.x - x) / l, ny = (v.y - y) / l; C.hurt(v, {dmg: v.w ? 30 : 160, part: 'torso', frac: 0.35, dx: nx, dy: ny, cause: 'kan'}); C.fell(v, nx, ny, 2); }, true); if (H.own[i]) { this._break(k, i, x + c * 32, y + s * 27, 44, c, s); C.smashAhead(X, Y, 40, 900); C.rattle(X, Y, 120); } }
      } else if (k.act === 'spikes') {
        if (t < A.hit && t > 0.36 && Math.floor(t * 26) !== Math.floor(t0 * 26)) { const l = rnd(20, 220), a = k.a + rnd(-0.5, 0.5); C.grit(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.85); C.shakeAt(x, y, 0.06, 300); }
        if (at(A.hit)) { C.crash(x + c * 16, y + s * 13, 62, 0.8); C.boomp(x, y, 1.9); C.hop(x, y, 200, 9); C.shiver(x, y, 260, 0.5); if (H.own[i]) { const L = this._rows(k, i); this._tusks(L); this.C.tell([k.uid, 'tusks', L]); this._break(k, i, x + c * 20, y + s * 16, 46, c, s); } }
      } else if (k.act === 'clap') {
        if (at(0.5)) C.snd('heavyswing', {x, y, vol: 2, rate: 0.45}); if (at(0.2)) C.gust(x, y, k.a + Math.PI);
        if (at(A.hit)) { const X = x + c * 24, Y = y + s * 18; C.snd('boomcrack', {x: X, y: Y, vol: 1.8, rate: 0.8}); C.snd('explosionretro', {x: X, y: Y, vol: 1.3, rate: 0.75}); C.snd('wallslam', {x: X, y: Y, vol: 2, rate: 0.8}); C.snd('boomsub', {x: X, y: Y, vol: 2, rate: 0.9}); C.boomp(x, y, 2); C.shakeAt(x, y, 0.7, 420); C.shiver(x, y, 300, 0.7); for (const q of [0, 0.09, 0.18]) this.waves.push({x: X, y: Y, a: k.a, w: 0.62, t: -q, T: 0.5, r: 250}); for (let q = 0; q < 22; q++) { const a = k.a + rnd(-0.6, 0.6), r = rnd(20, 200); C.gust(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8, a); }
          for (const w of C.folk) if (w.team !== H.team[i] && C.mine({w}) && w.vit.hp > 0 && !w.down && !(w.safeT > 0)) { const dx = w.x - x, dy = w.y - y, d = Math.hypot(dx, dy) || 1; if (d > 250 || d > 30 && Math.abs(wrap(Math.atan2(dy, dx) - k.a)) > 0.68 || !C.open(x, y, w.x, w.y)) continue; const v = {w, x: w.x, y: w.y}, f = 1 - d / 290; C.hurt(v, {dmg: 20 * f, part: 'head', dx: dx / d, dy: dy / d, cause: 'kan'}); C.jar(v, 0.55 * f, k.a); if (d < 90) C.fell(v, dx / d, dy / d, 3); else C.shoved(v, dx / d, dy / d, 420 * f); }
          if (H.own[i]) { C.rattle(X + c * 70, Y + s * 60, 170); this._break(k, i, x + c * 34, y + s * 28, 30, c, s); } }
      } else if (k.act === 'sun') {
        const m = q => Math.floor(t * q) !== Math.floor(t0 * q); if (at(0.15)) C.snd('ignite', {x, y, vol: 1.6, rate: 0.45}); if (t < A.hit) { C.quake(x, y, 0.08 + 0.14 * t / A.hit, 420); if (m(3)) C.snd('ignite', {x, y, vol: 0.9, rate: 0.4 + t * 0.15}); if (m(8)) { const a = R() * TAU, r = rnd(50, 150); C.gust(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.7, a + Math.PI); } }
        if (at(A.aim) && H.own[i]) { let w = null, bd = 1e9; for (const q of C.folk) if (q.team !== H.team[i] && !q.hid && q.vit.hp > 0 && !(q.down && q.down.dead)) { const d = Math.hypot(q.x - x, q.y - y); if (d < bd && d < 700) { bd = d; w = q; } } const X = w ? w.x + (w.vx || 0) * 0.35 : x + c * 180, Y = w ? w.y + (w.vy || 0) * 0.35 : y + s * 150, M = [k.uid, 'ball', Math.round(X), Math.round(Y), Math.round(x), Math.round(y)]; this._sun(M); this.C.tell(M); }
        if (at(A.hit)) { C.snd('throwit', {x, y, vol: 2, rate: 0.45}); C.snd('heavyswing', {x, y, vol: 2, rate: 0.4}); C.snd('explosionfire', {x, y, vol: 1, rate: 0.9}); C.shakeAt(x, y, 0.3, 300); }
      } else if (k.act === 'rays') {          // three beams that go round him, faster and faster. They end at the first wall
        const m = q => Math.floor(t * q) !== Math.floor(t0 * q); if (at(0.3)) { C.snd('boomsub', {x, y, vol: 2, rate: 0.5}); C.snd('ignite', {x, y, vol: 1.6, rate: 0.35}); } if (t < A.wind && m(6)) C.snd('ignite', {x, y, vol: 0.7, rate: 0.5 + t * 0.6}); if (at(A.wind)) { C.snd('explosion', {x, y, vol: 1.3, rate: 0.8}); C.snd('boomcrack', {x, y, vol: 1.6, rate: 0.6}); C.boomp(x, y, 2); C.shiver(x, y, 420, 1); C.hop(x, y, 260, 8); this.waves.push({x, y, a: 0, w: 9, t: 0, T: 0.5, r: 180}); }
        const Q = this.rayAt(k); if (Q) k.rl = Q.a.map(a => C.wallAhead(x, y, Math.cos(a), Math.sin(a) * 0.86, 430)); if (Q && Q.on) { C.quake(x, y, 0.3, 460); if (m(7)) C.snd('explosionfire', {x, y, vol: 0.8, rate: 1.5 + R() * 0.3, merge: 0.05}); if (m(3)) C.snd('boomsub', {x, y, vol: 1.1, rate: 0.75}); Q.a.forEach((a, n) => { const l = k.rl[n], ex = Math.cos(a), ey = Math.sin(a) * 0.86; if (l < 428 && m(12)) { C.blaze(x + ex * l, y + ey * l); C.grit(x + ex * l, y + ey * l); } else if (m(9)) { const u = R() * l; C.grit(x + ex * u, y + ey * u); }
          for (const w of C.folk) { if (w.team === H.team[i] || !C.mine({w}) || !(w.vit.hp > 0) || w.safeT > 0 || w.hid || w.aloft || w._rayT > H.time || w.down && w.down.dead) continue; const dx = w.x - x, dy = w.y - y, u = dx * ex + dy * ey, o = Math.abs(dy * ex - dx * ey); if (u < 14 || u > l + 6 || o > 9) continue; w._rayT = H.time + 0.32; const v = {w, x: w.x, y: w.y}, p = Q.dir * (Math.sign(dy * ex - dx * ey) || 1); void p; C.hurt(v, {dmg: 23, part: R() < 0.6 ? 'torso' : 'head', burn: 0.35, dx: -ey * Q.dir, dy: ex * Q.dir, cause: 'fire'}); C.shoved(v, -ey * Q.dir, ex * Q.dir, 120); C.burn(v); } }); }
        if (at(A.off)) { C.snd('explosionretro', {x, y, vol: 0.9, rate: 0.5}); C.dust(x, y, 16); }
      } else if (k.act === 'blink') {
        if (at(0.05)) C.snd('ignite', {x, y, vol: 1.6, rate: 0.9}); if (at(A.gone)) { C.snd('boomcrack', {x, y, vol: 1.4, rate: 1.1}); C.snd('heavyswing', {x, y, vol: 1.6, rate: 0.9}); this.waves.push({x, y, a: 0, w: 9, t: 0, T: 0.3, r: 70}); } if (at(0.55)) C.snd('ignite', {x: k.tx, y: k.ty, vol: 1.8, rate: 0.5}); if (t > A.gone && t < A.hit && Math.floor(t * 30) !== Math.floor(t0 * 30)) { const a = R() * TAU, q = 74 * (0.94 + 0.12 * R()); C.grit(k.tx + Math.cos(a) * q, k.ty + Math.sin(a) * q * 0.72); }
        if (at(A.hit)) { C.crash(x, y, 90, 1.1); C.boomp(x, y, 2.4); C.hop(x, y, 240, 11); C.shiver(x, y, 300, 0.9); C.snd('explosion', {x, y, vol: 1.2, rate: 0.7}); C.blaze(x, y); this.waves.push({x, y, a: 0, w: 9, t: 0, T: 0.45, r: 150}); this._hits(k, i, x, y, 74, (v, d) => { const f = 1 - clamp((d - 22) / 76, 0, 0.7), l = Math.hypot(v.x - x, v.y - y) || 1, nx = (v.x - x) / l, ny = (v.y - y) / l; C.hurt(v, {dmg: (v.w ? 56 : 140) * f, part: R() < 0.6 ? 'torso' : 'legL', frac: 0.5 * f, dx: nx, dy: ny, cause: 'kan'}); C.fell(v, nx, ny, 1 + 2 * f); C.jar(v, 0.4 * f, Math.atan2(ny, nx)); }, true); if (H.own[i]) { this._break(k, i, x, y, 62); C.smashAhead(x, y, 44, 500); C.rattle(x, y, 120); } }
      } else if (k.act === 'spiral') {
        const q = 0.155, n = Math.floor((t - A.wind) / q), n0 = Math.floor((t0 - A.wind) / q), st = this.stageOf(i), arms = 2 + st, dir = (k.e & 1) ? 1 : -1; if (at(0.3)) C.snd('explosionfire', {x, y, vol: 1.3, rate: 0.5}); if (t > 0.3 && t < A.off) C.quake(x, y, 0.22, 420);
        if (t > A.wind && t < A.off && n !== n0) { const turn = (k.e < 0 ? 0 : k.e) * 0.37 + dir * (n * 0.17 + 0.5 * Math.sin(n * 0.21)); for (let j = 0; j < arms; j++) { const a = turn + j * TAU / arms; this.orbs.push({x: x + Math.cos(a) * 22, y: y + Math.sin(a) * 17, vx: Math.cos(a) * (96 + 8 * st), vy: Math.sin(a) * (96 + 8 * st) * 0.85, t: 0, n: n * 7 + j, team: H.team[i]}); } if (n % 2 === 0) C.snd('ignite', {x, y, vol: 0.9, rate: 0.7 + (n % 6) * 0.06}); if (n % 5 === 0) C.snd('heavyswing', {x, y, vol: 1.1, rate: 0.55}); }
      } else if (k.act === 'up') {
        if (at(0.1)) { C.snd('scuff', {x, y, vol: 1.6, rate: 0.5}); C.dust(x, y, 14); } if (at(A.wind)) { C.snd('zombieidle', {x, y, vol: 3, rate: 0.44}); C.snd('heavyswing', {x, y, vol: 1.8, rate: 0.4}); C.dust(x, y, 30); C.ring(x, y - 13, 70); C.boomp(x, y, 1.6); C.hop(x, y, 200, 9); C.shakeAt(x, y, 0.5, 400); }
      } else if (k.act === 'land') {          // out of the sky, and the whole town feels it
        const m = Math.floor(t * 20) !== Math.floor(t0 * 20); if (t < A.hit && m) for (let q = 0; q < 3; q++) { const a = R() * TAU, r = 110 * (0.9 + 0.2 * R()); C.grit(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.72); }
        if (at(0.05)) { C.snd('explosionretro', {x, y, vol: 1.4, rate: 0.35}); C.snd('boomsub', {x, y, vol: 2, rate: 0.5}); }
        if (at(A.hit)) { C.crash(x, y, 130, 1.4); C.boomp(x, y, 3); C.shiver(x, y, 900, 1.6); C.hop(x, y, 300, 14); C.quake(x, y, 0.95, 1400); C.ring(x, y - 10, 240, 0.8); this._hits(k, i, x, y, 92, (v, d) => { const f = 1 - clamp((d - 26) / 90, 0, 0.7), l = Math.hypot(v.x - x, v.y - y) || 1, nx = (v.x - x) / l, ny = (v.y - y) / l; C.hurt(v, {dmg: (v.w ? 40 : 400) * f, part: 'torso', frac: 0.3, dx: nx, dy: ny, cause: 'kan'}); C.fell(v, nx, ny, 2.4); }, true); if (H.own[i]) { this._break(k, i, x, y, 104); C.smashAhead(x, y, 70, 900); C.rattle(x, y, 260); for (let q = 0; q < 8; q++) { const a = q / 8 * TAU; C.fire(x + Math.cos(a) * 70, y + Math.sin(a) * 52, 10, 6); } } }
      } else if (k.act === 'rain') {
        if (at(A.on)) { C.snd('zombieidle', {x, y, vol: 3, rate: 0.4}); C.snd('explosionfire', {x, y, vol: 0.8, rate: 0.6}); C.ring(x, y - 20, 130, 0.5); C.shiver(x, y, 300, 0.8); if (H.own[i]) { const L = this._where(k, i); this._falls(L); this.C.tell([k.uid, 'fall', L]); } } if (t > A.on && t < 1.9) C.quake(x, y, 0.28, 420);
      } else if (k.act === 'ring') {
        if (t < A.hit && t > 0.4 && Math.floor(t * 24) !== Math.floor(t0 * 24)) { const a = R() * TAU, q = 60 * (0.94 + 0.12 * R()); C.grit(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.72); C.shakeAt(x, y, 0.06, 300); }
        if (at(A.hit)) { C.crash(x, y, 80, 0.9); C.boomp(x, y, 1.9); C.hop(x, y, 220, 10); C.snd('explosionfire', {x, y, vol: 1.3, rate: 0.7}); const n = 1 + this.stageOf(i), g = ((k.e < 0 ? 0 : k.e) % 1000) / 1000 * TAU; for (let q = 0; q < n; q++) this.rings.push({x, y, r: 26 - q * 92, v: 138 + 14 * this.stageOf(i), max: 430, team: H.team[i], gaps: [0, 1, 2].map(z => g + q * 1.05 + z * TAU / 3), w: 0.36, hit: new Set()}); if (H.own[i]) { C.smashAhead(x, y, 40, 420); this._break(k, i, x, y, 52); } }
      } else if (k.act === 'breath') {
        if (at(0.3)) { C.snd('zombieidle', {x, y, vol: 2.4, rate: 0.34}); C.snd('choke', {x, y, vol: 1.6, rate: 0.35}); } if (at(A.on)) { C.snd('explosionfire', {x, y, vol: 1.6, rate: 0.55}); C.snd('zombieidle', {x, y, vol: 3, rate: 0.5}); }
        if (t > A.on && t < A.off) { C.quake(x, y, 0.3, 360); const X = x + c * 20, Y = y + s * 14 - 4, far = k.far = Math.min(205, (t - A.on) * 480), m = q => Math.floor(t * q) !== Math.floor(t0 * q); if (m(5)) C.snd('ignite', {x: X + c * 60, y: Y + s * 50, vol: 1.3, rate: 0.55 + R() * 0.2});
          if (m(4)) { k.bit = new Set(); this._hits(k, i, X + c * far * 0.5, Y + s * far * 0.5, far * 0.5 + 24, v => { const l = Math.hypot(v.x - X, v.y - Y), d = Math.abs(wrap(Math.atan2(v.y - Y, v.x - X) - k.a)); if (l > far + 8 || d > 0.34 && l > 26) return; C.hurt(v, {dmg: v.w ? 9 : 60, part: R() < 0.5 ? 'torso' : 'armL', burn: 0.3, dx: c, dy: s, cause: 'fire'}); C.shoved(v, c, s, 60); C.burn(v); }); }
          if (H.own[i] && m(3)) { const l = 50 + R() * Math.max(10, far - 60); if (C.wallAhead(X, Y, c, s, l) >= l) C.fire(X + c * l, Y + s * l, 9, 3.5); } } else k.far = 0;
      } else if (k.act === 'whirl') {
        if (at(0.1)) C.snd('zombieidle', {x, y, vol: 2.8, rate: 0.42}); if (t > A.wind && t < A.off) { const m = q => Math.floor(t * q) !== Math.floor(t0 * q); C.quake(x, y, 0.34, 420); if (m(3.3)) { C.snd('heavyswing', {x, y, vol: 1.7, rate: 0.5}); C.dust(x, y, 10); } if (m(10)) { const a = R() * TAU, r = rnd(60, 190); C.gust(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.7, a + Math.PI); }
          if (m(8)) for (const w of C.folk) if (w.team !== H.team[i] && C.mine({w}) && w.vit.hp > 0 && !w.down && !(w.safeT > 0)) { const dx = x - w.x, dy = y - w.y, d = Math.hypot(dx, dy) || 1; if (d < 240 && d > 26 && C.open(x, y, w.x, w.y)) C.drag(w, dx / d, dy / d, 34 * (1 - d / 300)); }
          if (m(6) && H.own[i]) this._break(k, i, x, y, 36, c, s); if (m(1.4)) k.bit = new Set(); this._hits(k, i, x, y, 42, v => { const l = Math.hypot(v.x - x, v.y - y) || 1, nx = (v.x - x) / l, ny = (v.y - y) / l, p = v.w ? this._guard(k, i, v) : ''; if (p === 'parry') return; C.hurt(v, {dmg: (v.w ? 24 : 120) * (p === 'block' ? 0.5 : 1), part: 'torso', frac: 0.25, dx: nx, dy: ny, cause: 'kan'}); C.fell(v, nx, ny, 3); C.snd('meleecrush', {x: v.x, y: v.y, vol: 1.4, rate: 0.6}); }, true); }
        if (at(A.off)) { C.dust(x, y, 24); C.snd('scuff', {x, y, vol: 1.6, rate: 0.5}); }
      } else if (k.act === 'wake') {
        if (at(A.on)) { for (const [r, v, d] of [[0.34, 3.2, 0], [0.42, 2.8, 0.2], [0.3, 2.6, 0.7]]) C.snd('zombieidle', {x, y, vol: v, rate: r, delay: d}); C.snd('explosionretro', {x, y, vol: 1, rate: 0.35}); C.ring(x, y - 16, 200, 0.7); C.shiver(x, y, 500, 1.4); if (H.own[i]) { k.ward = C.statues(x, y, 2 + Math.min(3, k.pl || 1) + (this.stageOf(i) > 0 && k.twice ? 1 : 0), H.team[i]); k.owed = k.ward.length > 0; this.C.tell([k.uid, 'ward', k.ward]); } } if (t > A.on && t < 2.8) { C.quake(x, y, 0.5, 600); if (Math.floor(t * 5) !== Math.floor(t0 * 5)) C.hop(x, y, 260, 6); }
      } else if (k.act === 'order') {
        for (const q of [0.31, 0.67]) if (at(q)) { C.clash(x + (H.face[i] === 1 ? -20 : H.face[i] === 2 ? 20 : 0), y + (H.face[i] === 0 ? 10 : H.face[i] === 3 ? -8 : 2), q > 0.5); C.boomp(x, y, 0.7); C.hop(x, y, 130, 4); }
        if (at(0.9)) { C.snd('zombieidle', {x, y, vol: 2.4, rate: 0.52}); C.snd('zombieidle', {x, y, vol: 1.8, rate: 0.44, delay: 0.3}); k.cover = 26; k.coverT = 0; }
      } else if (k.act === 'point') { if (at(0.34)) { this._send(k, i, 9); for (let j = 0; j < H.count; j++) if (H.alive[j] && !H.kind[j] && H.team[j] === H.team[i] && Math.hypot(H.x[j] - x, H.y[j] - y) < REACH) H.rageT[j] = Math.max(H.rageT[j], 5); } }
      else if (k.act === 'punch') {
        if (at(0.42)) C.snd('heavyswing', {x, y, vol: 1.2, rate: 0.7}); if (at(A.hit)) C.swipe(x + c * 20, y - 6 + s * 14, k.a, 30);
        if (t >= A.hit && t0 < A.hit + 0.14) this._hits(k, i, x + c * 28, y + s * 21, 32, (v, d) => { const p = this._guard(k, i, v); if (p === 'parry') return; C.hurt(v, {dmg: (v.w ? 33 : 70) * (p === 'block' ? 0.5 : p ? 0.85 : 1), part: R() < 0.55 ? 'torso' : R() < 0.5 ? 'head' : 'armL', frac: p ? 0 : 0.4, dx: c, dy: s, cause: 'kan'}); if (p !== 'block') C.fell(v, c, s, 2.7); else C.shoved(v, c, s, 210); C.punched(v, c, s, p === 'block'); if (p !== 'block') { C.bleed(v, 0.8); const l = C.wallAhead(v.x, v.y, c, s, 84); /* and if there's a wall behind you, you meet that too */ if (l < 80) C.after(l / 330, () => { C.crashInto(v.x + c * l, v.y + s * l, c, s); C.hurt(v, {dmg: v.w ? 14 : 40, part: 'torso', frac: 0.35, dx: c, dy: s, cause: 'kan'}); }); } }); if (at(A.hit)) { C.dust(x + c * 30, y + s * 22, 10); C.shakeAt(x, y, 0.3, 200); } if (at(A.hit + 0.04) && H.own[i]) C.smashAhead(x + c * 28, y + s * 21, 20, 260);
      } else if (k.act === 'slam') {
        if (t < A.hit && t > 0.36 && Math.floor(t * 26) !== Math.floor(t0 * 26)) { const a = R() * TAU, q = 78 * (0.94 + 0.12 * R()); C.grit(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.72); C.shakeAt(x, y, 0.05, 260); const l = rnd(90, 235); C.grit(x + c * l, y + s * l); }          // (grit jumps where it'll reach: all round him, and in a line in front)
        if (at(A.hit - 0.12)) C.snd('heavyswing', {x, y, vol: 1.4, rate: 0.55});
        if (at(A.hit)) { const X = x + c * 16, Y = y + s * 13; C.crash(X, Y, 100, 1); C.boomp(X, Y, 1.7); C.shiver(X, Y, 200, 0.5); C.hop(X, Y, 200, 9); this._hits(k, i, X, Y, 96, (v, d) => { if (d < 40 && this._guard(k, i, v) === 'parry') return; const f = 1 - clamp((d - 26) / 74, 0, 0.72), l = Math.hypot(v.x - X, v.y - Y) || 1, nx = (v.x - X) / l, ny = (v.y - Y) / l; C.hurt(v, {dmg: (v.w ? 58 : 150) * f, part: R() < 0.5 ? 'torso' : R() < 0.5 ? 'legL' : 'legR', frac: 0.6 * f, dx: nx, dy: ny, cause: 'kan'}); C.fell(v, nx, ny, 0.9 + 2.1 * f); C.jar(v, 0.5 * f, Math.atan2(ny, nx)); }, true); if (H.own[i]) { C.smashAhead(X, Y, 50, 420); C.rattle(X, Y, 120); this._break(k, i, X, Y, 58, c, s); } }
        if (k.act === 'slam') this._rift(k, i, x + c * 16, y + s * 13, c, s, t - A.hit);
      } else if (k.act === 'leap') {
        const X = k.tx, Y = k.ty; if (t < A.hit && Math.floor(t * 30) !== Math.floor(t0 * 30)) { const a = R() * TAU, q = 80 * (0.92 + 0.14 * R()); C.grit(X + Math.cos(a) * q, Y + Math.sin(a) * q * 0.72); if (t > A.wind) C.grit(X + rnd(-30, 30), Y + rnd(-20, 20)); }          // (where he'll come down)
        if (at(0.24)) { C.snd('scuff', {x, y, vol: 1.6, rate: 0.6}); C.dust(x, y, 12); C.thump(x, y, 0.6); }
        if (at(A.wind)) { C.snd('zombieidle', {x, y, vol: 3, rate: 0.46}); C.snd('heavyswing', {x, y, vol: 1.6, rate: 0.45}); C.snd('boomsub', {x, y, vol: 1.6, rate: 1}); C.dust(x, y, 26); C.ring(x, y - 13, 46); C.boomp(x, y, 0.9); }
        if (at(A.hit)) { C.crash(x, y, 96, 0.95); C.boomp(x, y, 1.9); C.shiver(x, y, 200, 0.6); C.hop(x, y, 200, 10); this._hits(k, i, x, y, 78, (v, d) => { if (d < 40 && this._guard(k, i, v) === 'parry') return; const f = 1 - clamp((d - 20) / 80, 0, 0.7), l = Math.hypot(v.x - x, v.y - y) || 1, nx = (v.x - x) / l, ny = (v.y - y) / l; C.hurt(v, {dmg: (v.w ? 52 : 140) * f, part: R() < 0.6 ? 'torso' : 'legL', frac: 0.55 * f, dx: nx, dy: ny, cause: 'kan'}); C.fell(v, nx, ny, 0.9 + 2 * f); C.jar(v, 0.45 * f, Math.atan2(ny, nx)); }, true); if (H.own[i]) { this._break(k, i, x, y, 66, c, s); H._walls(i); C.smashAhead(x, y, 42, 500); C.rattle(x, y, 130); } }
      } else if (k.act === 'charge') {
        if (t < A.wind) { if (Math.floor(t * 5) !== Math.floor(t0 * 5)) { C.dust(x - c * 12, y - s * 6, 9); C.snd('scuff', {x, y, vol: 1.4, rate: 0.7}); C.shakeAt(x, y, 0.1, 240); } }
        else { if (at(A.wind)) C.snd('zombieidle', {x, y, vol: 2.6, rate: 0.5}); this._hits(k, i, x + c * 10, y + s * 8, 21, v => { if (k.bit.has(v.id)) return; k.bit.add(v.id); const p = this._guard(k, i, v); if (p === 'parry') { C.crash(x, y, 60, 0.7); return; } const o = (v.x - x) * -s + (v.y - y) * c > 0 ? 1 : -1, nx = c * 0.8 - s * 0.5 * o, ny = s * 0.8 + c * 0.5 * o; C.hurt(v, {dmg: (v.w ? 36 : 60) * (p === 'block' ? 0.65 : 1), part: 'torso', frac: 0.45, dx: nx, dy: ny, cause: 'kan'}); C.fell(v, nx, ny, 2.8); C.snd('meleecrush', {x: v.x, y: v.y, vol: 1.6, rate: 0.6}); C.snd('boomsub', {x: v.x, y: v.y, vol: 1.6, rate: 0.9}); C.jar(v, 0.4, k.a); C.shakeAt(v.x, v.y, 0.8, 240); }); }
      } else if (k.act === 'grab') {
        if (at(0.42)) C.snd('heavyswing', {x, y, vol: 1, rate: 0.85});
        if (!k.got && t >= A.hit && t0 < 0.68) { const X = x + c * 21, Y = y + s * 16; for (const w of C.folk) if (w.team !== H.team[i] && C.mine({w}) && w.vit.hp > 0 && !w.down && !(w.safeT > 0) && !w.aloft && Math.hypot(w.x - X, (w.y - Y) / 0.8) < 26) { const p = this._guard(k, i, {w}); if (p === 'parry') break; if (!C.open(x, y, w.x, w.y)) continue; const m = [k.uid, 'got', w.nid || 0]; this._got(m, w); C.tell(m); break; } }
      } else if (k.act === 'pick') { if (at(A.hit) && k.want) { const q = k.want; k.want = null; if (q.uid) { const j = C.index(q.uid); if (j >= 0 && H.alive[j] && !H.down[j] && Math.hypot(H.x[j] - x, H.y[j] - y) < 90) { k.got = {uid: q.uid}; if (H.atk[j]) H._dropAttack(j); C.snd('shovehit', {x, y, vol: 1}); } } else if (q.e >= 0) { const e = C.lift(q.e); if (e) k.got = {k: e}; } else if (q.e === -2) { k.got = {k: C.chunk(x + c * 14, y + s * 10)}; } } }
      else if (k.act === 'toss') { if (at(A.hit)) { C.snd('throwit', {x, y, vol: 1.6, rate: 0.6}); C.snd('zombieidle', {x, y, vol: 1.8, rate: 0.62}); const g = k.got; k.got = null; if (g) this._throw(k, i, g); } }
      else if (k.act === 'hurt') { if (at(0.05)) { C.shakeAt(x, y, 0.2, 200); C.dust(x, y, 10); } }
      else if (k.act === 'die') { if (at(1.45)) { C.crash(x, y, 40, 0.35); } if (at(2.62)) { C.crash(x + (H.face[i] === 1 ? -14 : H.face[i] === 2 ? 14 : 0), y + (H.face[i] === 0 ? 8 : 0), 60, 0.8); C.gush(x, y); } if (at(A.T - 0.05)) this._lies(k); }
    }
    // ------------------------------------------------------------ only BASZÓ TIKI
    /** every moment of him: who still stands for him, and the ground that burns behind him */
    _own(k, i, x, y, dt) {
      const C = this.C, H = C.horde; if (H.own[i] && k.ward && k.ward.length) { const n = k.ward.length, at = k.wardAt || (k.wardAt = new Map()); for (const u of k.ward) { const j = C.index(u); if (j >= 0 && H.alive[j]) at.set(u, [H.x[j], H.y[j]]); else if (H.own[i] && at.has(u)) C.gift(...at.get(u)); } const L = k.ward.filter(u => { const j = C.index(u); return j >= 0 && H.alive[j]; }); if (L.length < n) { this._wards(k, L, x, y); C.tell([k.uid, 'ward', L]); } } if (k.ward) { k.wardT = (k.wardT || 0) + dt; if (k.wardT > 75 && H.own[i]) { k.ward = []; C.tell([k.uid, 'ward', []]); } } if (H.own[i] && k.ward && !k.ward.length) { k.ward = null; k.wardT = 0; }
      if (!H.own[i]) return; let n = 0; for (const w of C.folk) if (w.team !== H.team[i] && !w.brain && !w.hid && w.vit.hp > 0) n++; k.pl = n; if (this.stageOf(i) === 1 && k.v > 20 && (k.trT = (k.trT || 0) - dt) <= 0) { k.trT = 0.55; C.fire(x, y + 3, 8, 4); }
    }
    /** who still stands for him: one less, and something breaks */
    _wards(k, L, x, y) { const C = this.C, n = k.ward ? k.ward.length : 0; k.ward = L; if (L.length >= n) return; C.snd('glassbreak', {x, y, vol: 1.2, rate: 0.5}); C.ring(x, y - 16, 90, 0.4); if (!L.length) { C.snd('explosionretro', {x, y, vol: 1.1, rate: 0.6}); C.shakeAt(x, y, 0.6, 500); C.ring(x, y - 16, 220, 0.7); } }
    /** for somebody who has only just heard of him: what he's in the middle of */
    news(i) { const H = this.C.horde, k = this.by.get(H.uid[i]), L = []; if (!k || !k.boss) return L; if (k.ward) L.push([k.uid, 'ward', k.ward]); if (k.act && k.msg) L.push([...k.msg, Math.round(k.t * 100) / 100]); return L; }
    /** where it will fall: on everybody, where they're going, and round about */
    _where(k, i) {
      const C = this.C, H = C.horde, st = this.stageOf(i), L = [], P = C.folk.filter(w => w.team !== H.team[i] && !w.brain && !w.hid && w.vit.hp > 0 && !(w.down && w.down.dead)), put = (x, y, t) => L.push([Math.round(x), Math.round(y), Math.round(t * 100) / 100]);
      if (st > 1) {          // stars, in rows that go across: each row has a gap, and the next one's is somewhere near it
        const w = P[R() * P.length | 0]; if (w) { const a = R() * TAU, c = Math.cos(a), s = Math.sin(a), X = w.x + (w.vx || 0) * 0.5, Y = w.y + (w.vy || 0) * 0.5; let gap = (R() * 5 | 0) - 2; for (let n = 0; n < 6; n++) { for (let q = -4; q <= 4; q++) { if (Math.abs(q - gap) < 1) continue; const u = (n - 2.5) * 62, v = (q + (n % 2 ? 0.5 : 0)) * 58; put(X + c * u - s * v, Y + (s * u + c * v) * 0.85, 1.25 + n * 0.5); } gap = Math.max(-3, Math.min(3, gap + (R() < 0.5 ? -1 : 1))); } return L.slice(0, 54); }
      }
      for (const w of P) { const n = 4 + 2 * st; for (let q = 0; q < n; q++) { const t = 1.15 + q * (0.34 - 0.05 * st), lead = q % 2 ? 0.8 : 0.1; put(w.x + (w.vx || 0) * lead + (q ? rnd(-46, 46) : 0), w.y + (w.vy || 0) * lead + (q ? rnd(-36, 36) : 0), t); } } for (let q = 0; q < 5 + 3 * st; q++) { const a = R() * TAU, r = rnd(70, 260); put(H.x[i] + Math.cos(a) * r, H.y[i] + Math.sin(a) * r * 0.8, 1.2 + R() * 1.6); } return L.slice(0, 46);
    }
    /** rows of tusks: from him to each of them, and when he's angry more of them side by side */
    _rows(k, i) {
      const C = this.C, H = C.horde, st = this.stageOf(i), x = H.x[i], y = H.y[i], L = [], P = C.folk.filter(w => w.team !== H.team[i] && !w.hid && w.vit.hp > 0 && !(w.down && w.down.dead) && Math.hypot(w.x - x, w.y - y) < 420).slice(0, 3), A = P.length ? P.map(w => Math.atan2(w.y + (w.vy || 0) * 0.4 - y, w.x + (w.vx || 0) * 0.4 - x)) : [k.a];
      if (st < 1 && k.e & 1 && P.length) {          // or a fence of them round everybody, open on one side, and then it closes in
        for (const w of P) { const X0 = w.x + (w.vx || 0) * 0.3, Y0 = w.y + (w.vy || 0) * 0.3, g = R() * TAU; for (const [r, n, t] of [[78, 20, 0.5], [44, 12, 1.55], [8, 1, 2.1]]) for (let q = 0; q < n; q++) { const a = q / n * TAU; if (r > 20 && Math.abs(wrap(a - g)) < (r > 60 ? 0.5 : 0.62)) continue; const X = X0 + Math.cos(a) * r, Y = Y0 + Math.sin(a) * r * 0.82; if (C.wallsNear && !C.free(X, Y)) continue; L.push([Math.round(X), Math.round(Y), Math.round((t + (q % 3) * 0.05) * 100) / 100]); } } return L.slice(0, 120);
      }
      for (const a0 of A) for (const o of st > 1 ? [0, 0.36, -0.36, 0.72, -0.72] : st ? [0, 0.42, -0.42] : [0, 0.5, -0.5].slice(0, A.length > 1 ? 1 : 3)) for (let r = 34, n = 0; r < 330; r += 21, n++) { const a = a0 + o + Math.sin(n * 0.9 + a0 * 7) * 0.05, X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r * 0.9; if (C.wallsNear && !C.free(X, Y)) continue; L.push([Math.round(X), Math.round(Y), Math.round((0.34 + n * 0.062) * 100) / 100]); } return L.slice(0, 120);
    }
    _tusks(L) { for (const [x, y, t] of L) this.spikes.push({x, y, t, T: t, up: 0, v: (x * 7 + y * 3) % 3, done: false}); }
    _sun(m) { const A = ACT.sun; this.suns.push({uid: m[0], x1: m[2], y1: m[3], x0: m[4], y0: m[5], w: A.hit - A.aim, t: 0, T: 0.72, r: 92}); }
    _falls(L) { for (const [x, y, t] of L) this.falls.push({x, y, t, T: t, r: 31}); }
    /** fire from above, and the rings going out: every computer looks after its own people in them */
    _ways(dt) {
      if (this._moreWays) this._moreWays(dt);
      const C = this.B, own = (w, t) => w.team !== t && w.vit.hp > 0 && !(w.safeT > 0) && !w.hid && C.mine({w}); let b = null; for (const k of this.by.values()) if (k.boss) b = k; const host = b && C.horde.own[b.i], team = b ? C.horde.team[b.i] : 1;
      for (let q = this.falls.length - 1; q >= 0; q--) { const f = this.falls[q]; if ((f.t -= dt) > 0) continue; this.falls.splice(q, 1); C.snd('explosionfire', {x: f.x, y: f.y, vol: 1, rate: rnd(0.8, 1.1), merge: 0.05}); C.boomp(f.x, f.y, 0.7); C.dust(f.x, f.y, 10); C.blaze(f.x, f.y); C.shakeAt(f.x, f.y, 0.3, 190); if (host && !this.cold) C.fire(f.x, f.y, 11, 3 + R() * 2); for (const w of C.folk.slice()) { if (!own(w, team) || w.down && w.down.dead) continue; const dx = w.x - f.x, dy = (w.y - f.y) / 0.8, d = Math.hypot(dx, dy); if (d > f.r + 4) continue; const v = {w, x: w.x, y: w.y}; C.hurt(v, {dmg: 26 * (1 - 0.5 * d / f.r), part: R() < 0.5 ? 'torso' : 'head', burn: 0.35, dx: dx / (d || 1), dy: dy / (d || 1), cause: 'fire'}); C.fell(v, dx / (d || 1), dy / (d || 1), 1.6); C.burn(v); } }
      for (let q = this.waves.length - 1; q >= 0; q--) { const g = this.waves[q]; if ((g.t += dt) > g.T) this.waves.splice(q, 1); }
      for (let q = this.spikes.length - 1; q >= 0; q--) { const f = this.spikes[q]; f.t -= dt; if (f.t > 0) { if (f.t < 0.3 && R() < dt * 14) C.grit(f.x + rnd(-6, 6), f.y + rnd(-3, 3)); continue; } f.up = f.t > -0.07 ? -f.t / 0.07 : f.t > -1.25 ? 1 : Math.max(0, 1 - (-1.25 - f.t) / 0.35); if (f.t < -1.6) { this.spikes.splice(q, 1); continue; } if (f.done) continue; f.done = true; C.snd('blockbreak', {x: f.x, y: f.y, vol: 0.9, rate: rnd(0.8, 1.05), merge: 0.05}); C.split(f.x, f.y, true); C.shakeAt(f.x, f.y, 0.12, 170); if (host && q % 3 === 0) C.smashAhead(f.x, f.y, 10, 300);
        for (const w of C.folk.slice()) { if (!own(w, team) || w.aloft || w.down && w.down.dead) continue; const dx = w.x - f.x, dy = (w.y - f.y) / 0.75, d = Math.hypot(dx, dy); if (d > 15 || w._tuskT > C.horde.time) continue; w._tuskT = C.horde.time + 0.9; const v = {w, x: w.x, y: w.y}; C.hurt(v, {dmg: 34, part: R() < 0.5 ? 'legL' : 'legR', frac: 0.5, bleed: 0.3, dx: dx / (d || 1), dy: dy / (d || 1), cause: 'kan'}); C.fell(v, dx / (d || 1), dy / (d || 1), 2.2); C.bleed(v, 0.7); } }
      for (let q = this.suns.length - 1; q >= 0; q--) { const f = this.suns[q]; f.t += dt; if (f.t < f.w + f.T) { const k = this.by.get(f.uid); if (f.t < f.w && (!k || k.act !== 'sun')) this.suns.splice(q, 1); continue; } this.suns.splice(q, 1); const x = f.x1, y = f.y1; C.snd('explosion', {x, y, vol: 1.8, rate: 0.55}); C.snd('explosionfire', {x, y, vol: 1.8, rate: 0.5}); C.snd('boomsub', {x, y, vol: 2, rate: 0.6}); C.crash(x, y, 110, 1.3); C.boomp(x, y, 3); C.quake(x, y, 0.95, 800); C.shiver(x, y, 420, 1); C.hop(x, y, 260, 12); this.waves.push({x, y, a: 0, w: 9, t: 0, T: 0.5, r: 190}); for (let n = 0; n < 9; n++) C.blaze(x + rnd(-60, 60), y + rnd(-44, 44));
        for (const w of C.folk.slice()) { if (!own(w, team) || w.down && w.down.dead) continue; const dx = w.x - x, dy = (w.y - y) / 0.8, d = Math.hypot(dx, dy); if (d > f.r + 8) continue; const v = {w, x: w.x, y: w.y}, l = d || 1; C.hurt(v, {dmg: 74 * (1 - 0.6 * d / f.r), part: R() < 0.6 ? 'torso' : 'head', burn: 0.6, frac: 0.3, dx: dx / l, dy: dy / l, cause: 'fire'}); C.fell(v, dx / l, dy / l, 3); C.burn(v); C.jar(v, 0.5, Math.atan2(dy, dx)); }
        if (host) { this._break(b, b.i, x, y, 96); C.smashAhead(x, y, 70, 2000); C.rattle(x, y, 240); for (let n = 0; n < 14; n++) { const a = n / 14 * TAU, r = n % 2 ? 66 : 34; C.fire(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.78, 11, 5 + R() * 3); } } }
      for (let q = this.orbs.length - 1; q >= 0; q--) { const f = this.orbs[q]; f.t += dt; const x = f.x, y = f.y; f.x += f.vx * dt; f.y += f.vy * dt; if (f.t > 4.2 || !C.open(x, y, f.x, f.y)) { if (f.t <= 4.2) C.blaze(x, y); this.orbs.splice(q, 1); continue; } for (const w of C.folk.slice()) { if (!own(w, f.team) || w.aloft || w.down || w._orbT > C.horde.time) continue; const dx = w.x - f.x, dy = w.y - f.y; if (Math.abs(dx) > 9 || Math.abs(dy) > 8) continue; w._orbT = C.horde.time + 0.5; const v = {w, x: w.x, y: w.y}, l = Math.hypot(f.vx, f.vy); C.hurt(v, {dmg: 17, part: R() < 0.6 ? 'torso' : 'armR', burn: 0.35, dx: f.vx / l, dy: f.vy / l, cause: 'fire'}); C.shoved(v, f.vx / l, f.vy / l, 130); C.burn(v); C.blaze(f.x, f.y); C.snd('explosionfire', {x, y, vol: 0.8, rate: 1.2}); this.orbs.splice(q, 1); break; } }
      for (let q = this.rings.length - 1; q >= 0; q--) { const g = this.rings[q]; g.r += g.v * dt; if (g.r > g.max) { this.rings.splice(q, 1); continue; } if (g.r < 20) continue; for (const w of C.folk.slice()) { if (!own(w, g.team) || g.hit.has(w) || w.aloft) continue; const dx = w.x - g.x, dy = (w.y - g.y) / 0.8, d = Math.hypot(dx, dy); if (Math.abs(d - g.r) > 9) continue; const a = Math.atan2(dy, dx); if (g.gaps.some(z => Math.abs(wrap(a - z)) < g.w) || !C.open(g.x, g.y, w.x, w.y)) continue; g.hit.add(w); const v = {w, x: w.x, y: w.y}; C.hurt(v, {dmg: 22, part: R() < 0.5 ? 'legL' : 'legR', burn: 0.3, dx: dx / d, dy: dy / d, cause: 'fire'}); C.fell(v, dx / d, dy / d, 1.5); C.burn(v); } }
    }
    /** the ground splits in front of him and the crack runs on until there's a wall: whoever stands in its way goes over */
    _rift(k, i, X, Y, c, s, t) {
      if (t < 0 || t > 0.6 || k.rift < 0) return; const C = k.scrap ? this.W : this.C; if (!k.rift) { k.rift = 34; const l = C.wallAhead(X, Y, c, s, 250); if (l > 40) C.rift(X + c * 20, Y + s * 20, k.a, Math.min(250, l) - 20, 520); } const far = Math.min(250, 34 + t * 520);
      while (k.rift < far) {
        k.rift += 17; const x = X + c * k.rift, y = Y + s * k.rift; if (!C.open(X, Y, x, y)) { C.hitWall(x, y); k.rift = -1; return; } C.split(x, y, k.rift % 51 < 17); C.shakeAt(x, y, 0.2, 200);
        this._hits(k, i, x, y, 15, v => { C.hurt(v, {dmg: v.w ? 32 : 70, part: R() < 0.5 ? 'legL' : 'legR', frac: 0.35, dx: c, dy: s, cause: 'kan'}); C.fell(v, c, s, 1.5); C.jar(v, 0.3, k.a); }, true);
      }
    }
    /** does that one turn it aside? A block: '' is no, 'block' takes the worst of it. A parry breaks him: he reels, wide open, and everything counts two and a half times */
    _guard(k, i, v) {
      const C = this.C, H = C.horde; if (!v.w) return ''; const g = C.guards(v.w, H.x[i], H.y[i]); if (g !== 'parry') return g; C.turned(v.w, H.x[i], H.y[i]);
      if (H.own[i]) this._turned(k, i, v.w); else { C.tell([k.uid, 'turned', v.w.nid || 0]); } return g;
    }
    _turned(k, i, w) { const H = this.C.horde; if (!k.act || REEL.has(k.act) || k.act === 'die') return; const a = w ? Math.atan2(H.y[i] - w.y, H.x[i] - w.x) : k.a + Math.PI; k.poise = 0; k.hurtCd = 6; k.z = 0; H.vx[i] = Math.cos(a) * 150; H.vy[i] = Math.sin(a) * 120; k.gap = 0.8; this.start(i, 'parried'); this.C.heart(k, 0.16); }
    /** everybody of ours (and, where the dead are run, they too) with their feet inside that circle: cb(v, how far from its middle). Nobody twice in one scene */
    _hits(k, i, X, Y, r, cb, own) {
      const C = this.C, H = C.horde, team = H.team[i], act = k.act; for (const w of C.folk.slice()) { if (k.act !== act) return; if (w.team === team || w.vit.hp <= 0 || w.safeT > 0 || w.aloft || !C.mine({w})) continue; const d = Math.hypot(w.x - X, (w.y - Y) / 0.8); if (d > r + 6 || k.bit.has(w) || !C.open(H.x[i], H.y[i], w.x, w.y)) continue; k.bit.add(w); cb({w, x: w.x, y: w.y, id: 'p' + (w.id || w.nid)}, d); }
      const n = H.query(X - r - 6, Y - r - 6, X + r + 6, Y + r + 6, this._h || (this._h = new Int32Array(200))), U = []; for (let q = 0; q < n; q++) { const j = this._h[q]; if (j !== i && H.alive[j] && !H.kind[j] && !H.down[j] && !H.aloft[j] && !(k.scrap && H.team[j] === team)) U.push(H.uid[j]); }          // (the Scrap Tiki minds where his own are)
      for (const u of U) { if (k.act !== act) return; const j = C.index(u); if (j < 0 || !H.alive[j] || k.bit.has(u) || !C.mine({uid: u, i: j})) continue; const d = Math.hypot(H.x[j] - X, (H.y[j] - Y) / 0.8); if (d > r + 6) continue; k.bit.add(u); if (!own && H.team[j] === team && k.act === 'punch') { cbShove(C, j, H, X, Y); continue; } cb({uid: u, i: j, x: H.x[j], y: H.y[j], id: u}, d); }          // (his own are in the way like anybody else)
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
      const C = this.C, H = C.horde, x0 = H.x[i], y0 = H.y[i]; let dx = k.tx - x0, dy = k.ty - y0, d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d; const far = Math.min(d, 470), w = C.wallAhead(x0, y0, dx, dy, far + 8), far1 = Math.max(0, Math.min(far, w - 9)); let l = far1; while (l > 0 && !(C.free(x0 + dx * l, y0 + dy * l) && C.open(x0, y0, x0 + dx * l, y0 + dy * l))) l -= 3; l = Math.max(0, l);          // (from where he stands, never from inside a wall his arms reach into; and it comes down where there's room to lie)
      this.air.push({...g, x0, y0, x1: x0 + dx * l, y1: y0 + dy * l, dx, dy, wall: w < far + 7 && l > w - 26, t: 0, T: clamp(l / 450, 0.16, 1), z0: 50, z: 50, x: x0, y: y0, team: H.team[i], by: k.uid, scrap: k.scrap});
    }
    /** something in the air. True when it's down: whoever stands there takes it nearly as badly as from a grenade */
    _fly(f) {
      const C = f.scrap ? this.W : this.C, H = C.horde, u = Math.min(1, f.t / f.T); f.x = f.x0 + (f.x1 - f.x0) * u; f.y = f.y0 + (f.y1 - f.y0) * u; f.z = f.z0 * (1 - u) * (1 - u * 0.3) + Math.sin(u * Math.PI) * (10 + 46 * f.T) + (f.wall ? 12 * u : 0); const j = f.uid ? C.index(f.uid) : -1;
      if (f.w) { f.w.aloft = Math.max(1, f.z); if (C.mine(f)) { f.w.x = f.x; f.w.y = f.y; f.w.vx = f.w.vy = 0; f.w.caught = 0.2; } } else if (f.uid) { if (j < 0) return true; H.aloft[j] = Math.max(1, f.z); H.stunT[j] = 0.3; if (H.own[j]) { H.x[j] = f.x; H.y[j] = f.y; H.vx[j] = H.vy[j] = 0; } }
      if (u < 1) return false; const x = f.x1, y = f.y1, r = f.k ? 48 : 52; C.crash(x, y, r, f.k ? 0.6 : 0.7); C.boomp(x, y, 0.8); C.hop(x, y, 110, 6); if (f.wall) C.hitWall(x + f.dx * 8, y + f.dy * 8);
      if (f.w) { f.w.aloft = 0; if (C.mine(f)) { f.w.caught = 0; C.hurt({w: f.w, x, y}, {dmg: f.wall ? 34 : 25, part: R() < 0.7 ? 'torso' : 'head', frac: 0.6, dx: f.dx, dy: f.dy, cause: 'kan'}); C.fell({w: f.w, x, y}, f.dx, f.dy, f.wall ? 0.7 : 2); } } else if (f.uid && j >= 0) { H.aloft[j] = 0; if (C.mine({uid: f.uid, i: j})) { const v = {uid: f.uid, i: j, x, y}; C.hurt(v, {dmg: 85, part: 'torso', dx: f.dx, dy: f.dy}); if (!v.gone) C.fell(v, f.dx, f.dy, 1.8); } } else if (f.k) C.crumble(f.k, x, y);
      const hit = (v, ex, ey) => { const l = Math.hypot(ex, ey) || 1, q = 1 - clamp((l - 12) / r, 0, 0.75); C.hurt(v, {dmg: (v.w ? 46 : 95) * q, part: R() < 0.6 ? 'torso' : 'legL', frac: 0.35 * q, dx: ex / l, dy: ey / l, cause: 'kan'}); C.fell(v, ex / l, ey / l, 0.8 + 1.5 * q); C.jar(v, 0.3 * q, Math.atan2(ey, ex)); };
      for (const w of C.folk.slice()) if (w !== f.w && w.team !== f.team && w.vit.hp > 0 && !(w.safeT > 0) && !w.aloft && C.mine({w})) { const ex = w.x - x, ey = w.y - y; if (Math.hypot(ex, ey / 0.8) < r && C.open(x, y, w.x, w.y)) hit({w, x: w.x, y: w.y}, ex, ey); }
      const n = H.query(x - r, y - r, x + r, y + r, this._h || (this._h = new Int32Array(200))), U = []; for (let q = 0; q < n; q++) { const i = this._h[q]; if (H.alive[i] && !H.kind[i] && !H.down[i] && H.uid[i] !== f.uid && !(f.scrap && H.team[i] === f.team)) U.push(H.uid[i]); } for (const uid of U) { const i = C.index(uid); if (i >= 0 && H.alive[i] && C.mine({uid, i})) hit({uid, i, x: H.x[i], y: H.y[i]}, H.x[i] - x, H.y[i] - y); }
      return true;
    }
    /** what's left of him */
    _lies(k) { if (k.lies) return; k.lies = true; const H = this.C.horde, f = H.face[k.i]; this.dead.push({x: k.x, y: k.y, view: f === 0 ? 'd' : f === 3 ? 'u' : 's', flip: f === 1, scrap: k.scrap, boss: k.boss}); if (this.dead.length > 5) this.dead.shift(); }
  }
  function cbShove(C, j, H, X, Y) { const ex = H.x[j] - X, ey = H.y[j] - Y, l = Math.hypot(ex, ey) || 1; H.shove(j, ex / l * 160, ey / l * 130); }
  Kans.ACT = ACT; Kans.BODY = BODY; Kans.HP = HP; global.Kans = Kans;
})(typeof window !== 'undefined' ? window : globalThis);
