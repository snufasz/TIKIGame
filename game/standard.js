/*
 * standard.js — the Standard mode, worked out where the world is run (alone, or on the server): days, the gas, the game director, strays, the people in the middle, Total War, the last stand.
 * No picture here (that's stdview.js) and nothing of the game itself: everything goes through W, so it can be played through without a browser (tests/standard.js).
 *   const S = new Standard(W, {hard: 0..3})   S.step(dt)   S.state() -> what everybody has to know: {on, day, t, len, gas, stage, war, wave, left, seed}
 *   W: {mw, mh (px), core: [x0, y0, x1, y1] px, rnd(), players() -> [{x, y, hp, hid}] alive, light(k), natural(n, avoid), zeds() -> how many, pack(x, y, n, kind) knowing ones, spot(x, y, r0, r1, o) -> [x, y] | null out of everybody's sight,
 *       squad({x, y, n, team, way, post, loot, hunt, peace}) -> handle {alive(), x, y, gone(), send away()}, sweep(), changed(), note(text)}
 * THE NUMBERS that make it hard or easy are at the top.
 */
(function (global) {
  'use strict';
  const cap = (v, a, b) => v < a ? a : v > b ? b : v; const LEN = 720;          // a day: twelve minutes
  const HARD = [{name: 'Easy', n: 0.6, foe: 0, rest: 1.5, gas: 0.8, sp: 0.5}, {name: 'Normal', n: 1, foe: 1, rest: 1, gas: 1, sp: 1}, {name: 'Hard', n: 1.4, foe: 2, rest: 0.75, gas: 1.15, sp: 1.5}, {name: 'Brutal', n: 1.9, foe: 2, rest: 0.55, gas: 1.3, sp: 2.2}];
  /** the light through a day: seconds, what it is from then on. It starts early in the morning */
  const CLOCK = [[0, 330], [50, 420], [345, 1080], [400, 1260], [470, 1410], [600, 1620], [690, 1740], [LEN, 1770]];          // the light and the hands of a clock agree: half past five at the start, dark at nine
  /** what a clock says at t seconds into a day, in steps of five minutes: '14:35' */
  const clockAt = t => { t = cap(t, 0, LEN); let k = 1; while (CLOCK[k][0] < t) k++; const [a, p] = CLOCK[k - 1], [b, q] = CLOCK[k], m = Math.floor((p + (q - p) * (t - a) / (b - a)) / 5) * 5 % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
  const LIGHT = [[0, 'dusk'], [50, 'day'], [345, 'dusk'], [400, 'night'], [470, 'midnight'], [600, 'night'], [690, 'dusk']], lightAt = t => { let k = 'dusk'; for (const [s, q] of LIGHT) if (t >= s) k = q; return k; };
  /** how far the gas has come by the end of each day: 1 at the far corners of the map, 0 at the walls of the building in the middle. Day 6 it gets there */
  const GAS = [1.04, 0.82, 0.64, 0.49, 0.35, 0.2, 0.0], LASTDAY = 6;
  // who comes for you: from which day, how often against the others, what it costs of the director's purse
  const KINDS = [['fungal', 1, 3, 2], ['half', 2, 2, 3], ['rusher', 1, 3, 3], ['mimic', 1, 1.6, 2], ['cursed', 2, 4.5, 3], ['ghost', 2, 2.6, 3], ['shaman', 3, 2.2, 4]], GIANTS = [['kan', 4, 1, 16], ['scraptiki', 5, 0.8, 20]];
  class Standard {
    constructor(W, o = {}) {
      this.W = W; this.hard = Math.max(0, Math.min(3, o.hard === undefined ? 1 : o.hard | 0)); this.H = HARD[this.hard]; this.day = 1; this.t = 24; this.time = 0; this.war = 0; this.warDay = o.warDay || (W.rnd() < 0.5 ? 3 : 4); { const M = global.Mods; this.run = M && o.mod && M.BY[o.mod] && !o.master ? new M.Run(o.mod, W, this) : null; if (M) M.set(this.run ? o.mod : ''); } this.stage = 'city'; this.wave = 0; this.left = 0; this.light = ''; this.on = true;
      this.phase = 'calm'; this.phaseT = 95 * this.H.rest; this.stress = 0; this.lastHp = new Map(); this.squads = []; this.strayT = 50; this.huntT = 200; this.guard = {left: 0, L: [], met: false, awayT: 0}; this.quietT = 0; this.sweepT = 0; this.team = 20; this.giantDay = 0; this.log = []; this.tellT = 0; this.master = !!o.master; if (this.master) this.warDay = 99; this.z = Standard.ZEDS[o.zeds === undefined || o.zeds === '' ? 1 : cap(+o.zeds || 0, 0, 3)];
      const [x0, y0, x1, y1] = W.core; this.cx = (x0 + x1) / 2; this.cy = (y0 + y1) / 2; this.hw = (x1 - x0) / 2; this.hh = (y1 - y0) / 2; this.far = Math.max(...[[0, 0], [W.mw, 0], [0, W.mh], [W.mw, W.mh]].map(([x, y]) => this.dist(x, y))); this.guard.left = Math.round((8 + 4 * this.hard) * (W.big || 1));
    }
    say(t) { this.log.push([Math.round(this.time), t]); if (this.log.length > 300) this.log.shift(); if (this.W.note) this.W.note(t); }
    /** how far from the walls of the building in the middle (inside: 0) */
    dist(x, y) { return Math.hypot(Math.max(0, Math.abs(x - this.cx) - this.hw), Math.max(0, Math.abs(y - this.cy) - this.hh)); }
    inside(x, y, m = 0) { return Math.abs(x - this.cx) < this.hw + m && Math.abs(y - this.cy) < this.hh + m; }
    /** where the edge of the gas is now, and where it will be by the evening of a day */
    gasEnd(day) { if (this.run && this.run.k === 'fastgas' && day > 0) day++; if (this.master) return Math.max(200, [1.04, 0.95, 0.87, 0.79, 0.72, 0.65][Math.min(5, day)] * this.far); return Math.max(day >= LASTDAY ? 26 : 60, GAS[Math.min(GAS.length - 1, day)] * this.far); }
    get gas() { return Standard.gasOf({ga: this.ga, a: this.gasEnd(this.day - 1), b: this.gasEnd(this.day), t: this.t, day: this.day}); }
    /** what it does to somebody standing there, a second */
    burn(x, y) { return Standard.burnOf(this.dist(x, y) - this.gas, this.day, this.hard); }
    state() { return {on: this.on, ...(this.run ? this.run.state() : 0), mm: this.master ? 1 : 0, day: this.day, t: Math.round(this.t * 10) / 10, len: LEN, a: Math.round(this.gasEnd(this.day - 1)), b: Math.round(this.gasEnd(this.day)), last: LASTDAY, stage: this.stage, ...(this.ga ? {ga: this.ga, hk: [0.65, 1, 1.35, 1.7][this.hard]} : 0), ...(this.bossHp !== undefined ? {boss: this.bossHp} : 0), war: this.war, wave: this.wave, left: Math.max(0, Math.round(this.left)), hard: this.hard, core: this.W.core.map(Math.round), held: this.stage === 'city' && this.guard.left > 0 && !this.master ? 1 : 0, alarm: this.alarm ? [this.alarm.x, this.alarm.y] : 0}; }
    changed() { this.tellT = 6; this.W.changed(this.state()); }
    /** how much there is of everything that day */
    get much() { const n = this.W.players().length || 1, night = /night/.test(this.light) ? 1.35 : 1; return this.H.n * this.z * (0.72 + 0.28 * n) * (0.75 + 0.25 * Math.min(12, this.day)) * night * (this.run ? this.run.many() : 1); }
    begin() { const W = this.W; this.light = this.run ? this.run.light(lightAt(this.t)) : lightAt(this.t); W.light(this.light, true); if (this.run) this.run.begin(); W.natural(Math.round((34 + 10 * this.day) * this.H.n * this.z * (W.big || 1) * (this.run ? this.run.many() : 1))); this.say(`Day 1. Total War comes on day ${this.warDay}`); this.changed(); }
    step(dt) {
      if (!this.on) return; this.time += dt; this.t += dt; if (this.t >= LEN) this.nextDay(); const k = this.sky || (this.run ? this.run.light(lightAt(this.t)) : lightAt(this.t)); if (k !== this.light) { this.light = k; this.W.light(k); } if ((this.tellT -= dt) <= 0) this.changed();
      const P = this.W.players(); if (!P.length) return; this.feel(P, dt); if ((this.sweepT -= dt) <= 0) { this.sweepT = 4; this.people(P); }
      if (this.run && !/omen|boss|won/.test(this.stage)) this.run.step(dt, P); if (this.war) this.battle(P, dt); this.middle(P, dt); if (this.stage === 'siege') this.siege(P, dt); else if (this.stage === 'city') { this.direct(P, dt); this.strays(P, dt); this.lurk(P, dt); }
    }
    nextDay() {
      this.day++; this.t -= LEN; const was = this.war; this.war = this.day === this.warDay ? 1 : 0; if (this.war) { this.warT = 72; this.say('Total War'); } else if (was) this.say('The war is over'); this.say('Day ' + this.day);
      if (this.master) { this.changed(); return; } if (this.day === LASTDAY && this.stage === 'city') this.say('The gas goes all the way to the middle'); if (this.day > LASTDAY && !this.bossed) this.omen(); this.changed();
    }
    // ---------------------------------------------------------------- after the last day: BASZÓ TIKI. He breathes the gas in, and what he leaves of it is a ring round the place where you meet him
    ring(r, secs) { const now = this.gas; this.ga = [Math.round(now), r, Math.round((this.day * LEN + this.t) * 10) / 10, secs]; this.changed(); }
    omen() { this.bossed = true; this.stage = 'omen'; this.left = 24; this.sky = 'night'; this.bossHp = 1000; this.ring(440, 15); this.say('After the last day'); for (const q of this.squads) if (!(q.s.hired && q.s.hired())) { q.life = 0; if (q.s.gone) q.s.gone(); } this.squads = this.squads.filter(q => q.s.hired && q.s.hired()); if (this.W.sky) this.W.sky('weather ash 45'); if (this.W.rout) this.W.rout(); this.changed(); }
    drop() { const W = this.W, p = this.one; if (!p) return false; let q = null; for (let k = 0; k < 14 && !q; k++) { const e = W.spot(p.x, p.y, 90 + k * 4, 230 + k * 8, {any: true}); if (e && this.dist(e[0], e[1]) < this.gas - 60 && (k > 8 || !W.roofed || !W.roofed(e[0], e[1]))) q = e; } if (!q) q = W.spot(p.x, p.y, 40, 300, {any: true}) || [p.x + 60, p.y]; W.boss(q[0], q[1], [0.65, 1, 1.35, 1.7][this.hard], this.bossHp / 1000); this.goneT = 0; return true; }
    /** the town round him: dust in the evening, embers in the night, and then the cold light */
    look(n) { this.sky = ['dusk', 'night', 'night'][n]; if (this.W.sky) this.W.sky('weather ' + ['ash 45', 'embers 100', 'starfire 90'][n]); }
    bossStep(P, dt) {
      const W = this.W, R = W.rnd; if (this.stage === 'omen') { if ((this.left -= dt) <= 0 && this.drop()) { this.stage = 'boss'; this.bossSt = 0; this.look(0); this.foeT = 22; this.say('BASZÓ TIKI'); this.changed(); } return; }
      if (this.stage === 'won') { if ((this.left -= dt) <= 0 && !this.ended) { this.ended = true; W.win(); } return; }
      this.fightT = (this.fightT || 0) + dt; const b = W.bossIs(); if (!b) { if (W.bossFell()) { this.stage = 'won'; this.left = 3.4; this.sky = 'day'; this.bossHp = 0; if (W.sky) W.sky('weather off'); W.rout(); this.ring(3000, 8); this.say('He is dead'); this.changed(); } else if ((this.goneT += dt) > 4) this.drop(); return; }
      this.goneT = 0; const hp = Math.max(1, Math.round(b.hp * 1000)); if (b.stage > this.bossSt) { this.bossSt = b.stage; this.ring([460, 420, 400][b.stage], 22); this.look(b.stage); } if (Math.abs(hp - this.bossHp) >= 1) { this.bossHp = hp; if ((this.hpT = (this.hpT || 0) - dt) <= 0) { this.hpT = 0.5; this.changed(); } }
      if ((this.foeT -= dt) <= 0) { this.foeT = (24 + R() * 14) * this.H.rest; if (W.zeds() < 8 + 5 * P.length) { const p = this.one, q = W.spot(p.x, p.y, 240, 420, {any: true}); if (q) W.pack(q[0], q[1], Math.round((4 + 2 * P.length) * this.H.n * Math.min(2, this.z)), ''); } }
    }
    /** how hard a time they're having: rises with what they lose, sinks by itself */
    feel(P, dt) { let hurt = 0; for (const p of P) { const w = this.lastHp.get(p.id); if (w !== undefined && p.hp < w) hurt += w - p.hp; this.lastHp.set(p.id, p.hp); } this.stress = Math.max(0, Math.min(100, this.stress + hurt * 1.6 / P.length + (this.W.near ? Math.min(6, this.W.near(P)) * dt * 0.9 : 0) - dt * 2.2)); this.quietT = this.stress > 18 ? 0 : this.quietT + dt; }
    get one() { const P = this.W.players(); return P[this.W.rnd() * P.length | 0]; }
    // ---------------------------------------------------------------- the director: calm, it builds, a peak, calm again. Never the same twice
    /** about that many of the special ones, here and there in the town, on their own */
    odd(n) { const W = this.W, R = W.rnd, L = KINDS.filter(q => this.day >= q[1] && q[0] !== 'mimic'), p = this.one; if (!p || !L.length) return; for (let k = Math.floor(n + R()); k > 0; k--) { const q = W.spot(p.x, p.y, 320, 900, {any: true}); if (q && !this.inside(q[0], q[1], 60)) W.pack(q[0], q[1], 1, this.pick(L)[0]); } }
    /** mimics that seem to have been there all along, a crate, a chair, a fridge, till somebody comes close: more of them every day */
    lurk(P, dt) {
      const W = this.W; if (!W.kindCount || this.master || (this.lurkT = (this.lurkT || 0) - dt) > 0) return; this.lurkT = 4; const want = Math.round((6 + 2 * Math.min(6, this.day)) * Math.min(1.5, this.H.sp) * (W.big || 1)); if (W.kindCount('mimic') >= want) return;
      const p = this.one, q = W.spot(p.x, p.y, 340, 1500, {any: true}); if (!q || P.some(w => Math.hypot(w.x - q[0], w.y - q[1]) < 320) || this.inside(q[0], q[1], 60) || this.dist(q[0], q[1]) > this.gas - 40) return; W.pack(q[0], q[1], 1, 'mimic');
    }
    direct(P, dt) {
      const W = this.W, H = this.H, R = W.rnd; this.phaseT -= dt; if (this.phase === 'build') { if ((this.dripT = (this.dripT || 0) - dt) <= 0) { this.dripT = 13 + R() * 16; const p = this.one, n = Math.max(1, Math.round((1 + R() * 2.4) * this.much * (W.town ? 0.5 : 0.8))); const q = W.spot(p.x, p.y, 300, 520, {}); if (q) { W.pack(q[0], q[1], n, ''); /* now and then one of the special ones with them */ const S = KINDS.filter(z => this.day >= z[1] && z[0] !== 'mimic'); if (S.length && R() < (0.1 + 0.045 * this.day) * this.H.sp) W.pack(q[0], q[1], 1, this.pick(S)[0]); } } if (this.stress > 62) this.phaseT = 0; }
      if (this.phaseT > 0) return;
      if (this.phase === 'calm') { this.phase = 'build'; this.phaseT = 34 + R() * 50; const want = Math.min(Math.round(230 * Math.min(2, Math.max(0.7, this.z))), Math.round((38 + 17 * this.day) * this.much / (0.72 + 0.28 * P.length) * (W.big || 1))), have = W.zeds(); if (have < want) { const n = Math.min(Math.round(40 * Math.max(1, this.z)), want - have); W.natural(n); this.odd(n / 13 * this.H.sp); } }
      else if (this.phase === 'build') { this.phase = 'peak'; this.phaseT = 26 + R() * 22; this.peak(P); } else { this.phase = 'calm'; this.phaseT = (62 + R() * 80 + this.stress * 0.7) * H.rest * (this.war ? 1.6 : 1); }          // (time to build, to eat, to sort your bags)
    }
    /** something comes: out of the gas if it's near, or from somewhere you aren't looking */
    peak(P) {
      const W = this.W, R = W.rnd, p = this.one; let purse = (3.4 + 2.5 * this.day) * this.much / (0.75 + 0.25 * Math.min(12, this.day)) * (this.stress > 45 ? 0.6 : 1); const at = this.fromGas(p) || W.spot(p.x, p.y, 330, 600, {}); if (!at) return; const what = [];
      if (this.day >= 4 && this.day > this.giantDay && (this.t > 380 && this.stress < 70 || R() < 0.34 * this.H.sp && this.stress < 45)) {          /* (from the fourth day on one of them every day) */ const G = GIANTS.filter(q => this.day >= q[1]), g = this.pick(G); this.giantDay = this.day; W.pack(at[0], at[1], 1, g[0]); this.say('A giant: ' + g[0]); this.changed(); return; }
      const L = KINDS.filter(q => this.day >= q[1] || this.run && this.run.k === 'radio'); for (let k = 0; k < 6 && L.length && purse > 3; k++) if (R() < (0.36 + 0.1 * this.day) * this.H.sp) { const g = this.pick(L); if (g[3] <= purse) { purse -= g[3]; what.push(g[0]); W.pack(at[0], at[1], 1, g[0]); } }
      const n = Math.max(2, Math.round(purse * (1 + 0.5 * R()))); W.pack(at[0], at[1], Math.min(Math.round(46 * Math.max(1, this.z * 0.8)), n), ''); this.say(`${n} at them${what.length ? ', and ' + what.join(', ') : ''}`);
    }
    pick(L) { let s = L.reduce((a, q) => a + q[2], 0) * this.W.rnd(); for (const q of L) if ((s -= q[2]) <= 0) return q; return L[0]; }
    /** on the edge of the gas, if that isn't far */
    fromGas(p) { const d = this.gas - this.dist(p.x, p.y); if (d > 520 || d < 40) return null; const a = Math.atan2(p.y - this.cy, p.x - this.cx) + (this.W.rnd() - 0.5) * 0.5; for (let r = 40; r < 700; r += 16) { const x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r; if (this.dist(x, y) > this.gas + 14) return this.W.spot(x, y, 0, 90, {any: true}); } return null; }
    // ---------------------------------------------------------------- people who belong to nobody: here and there, off again; some of them will talk
    strays(P, dt) {
      if ((this.strayT -= dt) > 0) return; const W = this.W, R = W.rnd, n = this.squads.filter(q => q.k === 'stray').length; this.strayT = (55 + R() * 70) * (this.war ? 2 : 1); if (n >= 2 + Math.min(2, this.day >> 1)) return; const p = this.one, q = W.spot(p.x, p.y, 480, 860, {}); if (!q || this.dist(q[0], q[1]) > this.gas) return;
      const md = this.run ? this.run.k : '', peace = md === 'scrap' ? false : md === 'cease' || md === 'market' ? true : R() < 0.42, m = peace ? 1 + (R() * 2 | 0) : 1 + (R() * 3 | 0); this.add('stray', {x: q[0], y: q[1], n: m, peace, way: peace ? 'mixed' : this.pick([['mixed', 0, 2], ['attack', 0, 1], ['defend', 0, 1]])[0]}, 260 + R() * 200); this.say(`${m} ${peace ? 'who would talk' : 'strays'}`);
      if (R() < 0.3 + 0.05 * this.day) { const o = W.spot(q[0], q[1], 170, 300, {}); if (o) this.add('stray', {x: o[0], y: o[1], n: 1 + (R() * 3 | 0), way: 'attack', at: q}, 200); }          // (and two lots of them who don't like each other)
    }
    add(k, o, life) { if (this.run && this.run.k === 'cease' && k === 'war') o.peace = true; const s = this.W.squad({team: o.peace ? 0 : 0, ...o, hard: this.H.foe}); if (s) this.squads.push({k, s, life, ...(o.hunt ? {hunt: 1} : {})}); return s; }
    /** who has been here long enough, is far away or dead, goes */
    people(P) { this.W.sweep(); for (const q of this.squads) if (q.k === 'hunt' && !q.back && q.s.home && (q.life <= 0 || q.s.hurt())) { q.back = true; q.life = 100; q.s.home(this.cx, this.cy + this.hh * 0.5); this.say(q.s.hurt() ? 'They have had enough and go home' : 'They found nothing and go home'); } this.squads = this.squads.filter(q => { q.life -= 4; if (!q.s.alive()) return false; const d = Math.min(...P.map(p => Math.hypot(p.x - q.s.x, p.y - q.s.y))); if (q.s.hired && q.s.hired()) return true; if (d > 1250 || q.life <= 0 && d > 420 || q.life < -240 && d > 330) { q.s.gone(); return false; } return true; }); }
    // ---------------------------------------------------------------- the building in the middle: held by people with good guns. Some of them come looking for you if you sit still too long
    shuffled(L) { return L.map(q => [this.W.rnd(), q]).sort((a, b) => a[0] - b[0]).map(q => q[1]); }
    /** every door of it is wired: whoever comes in sets it off, the nearest of them come running, and so does everything dead in the neighbourhood. After a while it's quiet and set again */
    alarmStep(P, dt) {
      const W = this.W, G = this.guard; if (!W.within) return; if (this.alarm) { this.alarm.t -= dt; if (this.alarm.t > 0) return; for (const s of G.L || []) if (s.was) { if (s.S) s.S.post = s.was; s.was = null; } this.alarm = null; this.armT = 60; this.changed(); return; }
      if ((this.armT = (this.armT || 0) - dt) > 0 || this.stage !== 'city' || !G.met || !(G.left > 0)) return; const p = P.find(q => W.within(q.x, q.y)); if (!p) return;
      const g = W.gates().reduce((m, e) => { const d = Math.hypot(e.x - p.x, e.y - p.y); return !m || d < m[0] ? [d, e] : m; }, null), x = Math.round(g && g[0] < 220 ? g[1].x : p.x), y = Math.round(g && g[0] < 220 ? g[1].y : p.y); this.alarm = {x, y, t: 40}; if (W.call) W.call(p.x, p.y, 30); this.say('Alarm'); this.changed();
      for (const s of (G.L || []).filter(s => s.alive()).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)).slice(0, 4)) if (s.S && Math.hypot(s.x - p.x, s.y - p.y) > 70) { s.was = s.S.post || {x: s.x, y: s.y, here: 1}; s.S.post = {x: p.x, y: p.y, here: 1}; }
    }
    middle(P, dt) {
      this.alarmStep(P, dt);
      const W = this.W, R = W.rnd, G = this.guard, near = Math.min(...P.map(p => this.dist(p.x, p.y))); if (this.stage !== 'city') return;
      if (!G.met && near < 640 && G.left > 0) { G.met = true; G.L = []; const gates = W.gates ? W.gates() : [], each = gates.length > 11 ? 1 : 2; let inside = G.left; if (gates.length) { inside = Math.max(G.first ? 0 : 3, Math.round(G.left * 0.35)); const at = G.first ? this.shuffled(gates).slice(0, Math.ceil((G.left - inside) / each)) : gates; for (const g of at) { const s = W.squad({x: g.ix, y: g.iy, n: each, gate: 1, way: 'defend', post: {x: g.ix, y: g.iy, here: 1}, hard: Math.min(2, this.H.foe + 1), loot: 'rich', ally: 1}); if (s) { s.gate = g; G.L.push(s); } } G.first = true; } const teams = inside > 0 ? Math.max(1, Math.min(3, Math.round(inside / 5))) : 0; for (let k = 0; k < teams; k++) { const n = Math.round(inside / teams), a = (k + 0.5) / teams * 6.283, x = this.cx + Math.cos(a) * this.hw * 0.55, y = this.cy + Math.sin(a) * this.hh * 0.55, q = W.spot(x, y, 0, 170, {any: true, core: true}); if (!q) continue; const s = W.squad({x: q[0], y: q[1], n, team: 3 + k, way: 'defend', post: {x: q[0], y: q[1], here: 1}, hard: Math.min(2, this.H.foe + 1), loot: 'rich', ally: 1}); if (s) G.L.push(s); } G.left = G.L.reduce((a, s) => a + s.count(), 0); this.say(`${G.left} in the middle, ${gates.length} ways in`); }
      else if (G.met) { const n = G.L.reduce((a, s) => a + s.count(), 0); G.left = n; if (near > 1100) { if ((G.awayT += dt) > 40) { G.met = false; G.awayT = 0; for (const s of G.L) s.gone(); G.L = []; } } else G.awayT = 0; if (!n && near < 30 && !this.master && P.some(p => this.inside(p.x, p.y))) { this.lastStand(150); return; } }
      if ((this.huntT -= dt) <= 0) { this.huntT = 150 + R() * 130; const idle = this.quietT > 100, chance = idle ? 0.8 : 0.3; if (G.left > 2 && this.day >= 2 && near > 420 && R() < chance && !this.squads.some(q => q.hunt)) { const p = this.one, a = Math.atan2(this.cy - p.y, this.cx - p.x), q = W.spot(p.x + Math.cos(a) * 560, p.y + Math.sin(a) * 560, 0, 260, {}); if (q) { const n = 2 + (R() * 2 | 0) + (this.hard > 1 ? 1 : 0); this.add('hunt', {x: q[0], y: q[1], n, team: 7, way: 'attack', at: idle ? [p.x, p.y] : null, hunt: 1, ally: 1}, idle ? 170 : 130); this.say(idle ? 'They come for whoever sits still' : 'A group from the middle is out looking for things'); } } }
    }
    /** the building is theirs, or there's nowhere else left: a breather, time to get ready, and then they come for good */
    lastStand(rest) { if (this.stage !== 'city') return; this.stage = 'rest'; this.left = rest; this.say('The building is taken'); for (const q of this.squads) if (q.k !== 'stray') q.life = 0; this.changed(); this.stage2 = () => { this.stage = 'ready'; this.left = this.day >= LASTDAY ? 150 : 210; this.changed(); }; this.stageTick(); }
    stageTick() { /* (counted in siege() and below) */ }
    siege(P, dt) {
      const W = this.W, R = W.rnd; this.left -= dt; if (this.left > 0) return; this.wave++; const n = this.wave, much = (9 + 5.5 * n) * this.H.n * this.z * (0.65 + 0.35 * P.length) * (n % 5 === 0 ? 1.5 : 1); this.left = Math.max(20, 58 - 2.2 * n) + (n % 5 === 0 ? 25 : 0); const doors = 1 + Math.min(3, n / 3 | 0); let sent = 0;
      for (let k = 0; k < doors; k++) { const a = R() * 6.283, q = W.spot(this.cx + Math.cos(a) * (this.hw + 130), this.cy + Math.sin(a) * (this.hh + 130), 0, 150, {any: true}); if (!q) continue; const m = Math.min(Math.round(60 * Math.max(1, this.z * 0.7)), Math.round(much / doors)); sent += W.pack(q[0], q[1], m, '') || 0; for (const g of KINDS) if (R() < Math.min(0.5, 0.05 * n * this.H.sp * (g[2] / 3)) / doors) W.pack(q[0], q[1], 1, g[0]); if (k === 0 && n >= 4 && n % 4 === 0) W.pack(q[0], q[1], 1, this.pick(GIANTS)[0]); }
      this.say(`Wave ${n}: ${sent}`); this.changed();
    }
    // ---------------------------------------------------------------- Total War: a whole day of everybody against everybody. At first there's only the noise of it
    battle(P, dt) {
      const W = this.W, R = W.rnd; if (this.t > 560) { if (this.war === 1) { this.war = 2; this.say('It dies down'); this.changed(); } return; } if ((this.warT -= dt) > 0) return; const late = this.t > 430; this.warT = (late ? 52 : 24) + R() * (late ? 40 : 22); if (this.squads.filter(q => q.k === 'war').length >= 4) return;
      const p = this.one, q = W.spot(p.x, p.y, 330, 620, {}); if (!q) { this.warT = 1.5; return; } const mine = R() < 0.36, n = 2 + (R() * 3 | 0); this.add('war', {x: q[0], y: q[1], n, way: mine ? 'attack' : 'mixed', at: mine ? [p.x, p.y] : null, loot: 'poor'}, 120);
      if (!mine || R() < 0.4) { const o = W.spot(q[0], q[1], 130, 260, {}); if (o) this.add('war', {x: o[0], y: o[1], n: 2 + (R() * 3 | 0), way: 'attack', at: q, loot: 'poor'}, 120); } if (R() < 0.6) { const o = W.spot(q[0], q[1], 60, 220, {}); if (o) W.pack(o[0], o[1], 3 + Math.round(R() * 5 * this.H.n), ''); } this.say(mine ? 'Some of them come for you' : 'Two lots of them at each other');
    }
  }
  // the breather and the time to get ready run down by themselves
  const step0 = Standard.prototype.step; Standard.prototype.step = function (dt) { step0.call(this, dt); if (!this.on || !this.W.players().length) return; if (/omen|boss|won/.test(this.stage)) { this.bossStep(this.W.players(), dt); return; } if (this.stage === 'rest') { if ((this.left -= dt) <= 0) this.stage2(); } else if (this.stage === 'ready') { if ((this.left -= dt) <= 0) { this.stage = 'siege'; this.left = 0; this.changed(); } } };
  /** the same worked out from what everybody is told (state()), so that each computer sees and feels it by itself */
  Standard.gasOf = q => q.ga ? q.ga[0] + (q.ga[1] - q.ga[0]) * Math.max(0, Math.min(1, (q.day * LEN + q.t - q.ga[2]) / q.ga[3])) : q.a + (q.b - q.a) * Math.min(1, q.t / (q.day >= LASTDAY ? LEN * 0.62 : LEN * 0.96));
  /** how many zombies there are, as the players chose: few, normal, many, a horde */
  Standard.ZEDS = [0.5, 1, 1.8, 3];
  Standard.distOf = (q, x, y) => { const [x0, y0, x1, y1] = q.core; return Math.hypot(Math.max(0, x0 - x, x - x1), Math.max(0, y0 - y, y - y1)); };
  Standard.burnOf = (d, day, hard) => d <= 0 ? 0 : (0.9 + 0.45 * Math.min(8, day)) * HARD[hard].gas * Math.min(1, 0.35 + d / 160);
  Object.assign(Standard, {clockAt, LEN, HARD, LIGHT, lightAt, GAS, KINDS, GIANTS, LASTDAY}); global.Standard = Standard;
})(typeof window !== 'undefined' ? window : globalThis);
