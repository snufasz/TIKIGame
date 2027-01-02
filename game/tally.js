/*
 * tally.js — what everybody did in a run, what it's worth, and when a run is over. No picture here (that's endscreen.js), nothing that needs a browser.
 *   Tally.fresh()                 an empty sheet: kills, heads, tough (special tikis), giants, shots, hits, hurt, back (brought back), healed, friendly, deaths, t (seconds alive)
 *   Tally.pack(r) / unpack(L)     for sending
 *   Tally.grade(r, players)       {score 0..100, letter, parts: [[name, letter or '', score], ...]}
 *   Tally.honor(r, letter)        {n, lines: [[why, how much], ...]}
 *   new Tally.Run({wait, stay})   run.step(dt, people) -> 'over' the moment it is (everybody dead for WAIT seconds), 'again' when it starts anew. people: [{key, id, name, dead, got: sheet, honor}]
 * Everybody keeps his own sheet on his own computer (game.js: tallyStep), the server adds them up and says what came out.
 * THE NUMBERS for grades and Honor are all in this file.
 */
(function (global) {
  'use strict';
  const KEYS = ['kills', 'heads', 'tough', 'giants', 'shots', 'hits', 'hurt', 'back', 'healed', 'friendly', 'deaths', 't', 'red', 'boss'], LIKE = 10;
  const fresh = () => { const r = {}; for (const k of KEYS) r[k] = 0; return r; }, add = (a, b) => { const r = {}; for (const k of KEYS) r[k] = (a[k] || 0) + (b[k] || 0); return r; };
  const pack = r => KEYS.map(k => Math.round(r[k] || 0)), unpack = L => { const r = fresh(); if (Array.isArray(L)) KEYS.forEach((k, i) => { const v = +L[i]; r[k] = v > 0 && v < 1e6 ? Math.round(v) : 0; }); return r; };
  const soft = (v, much) => 100 * (1 - Math.exp(-v / much)), cl = v => Math.max(0, Math.min(100, v));          // (soft: a little gets you far, a lot gets you nearly all the way)
  const letter = s => s >= 88 ? 'S' : s >= 72 ? 'A' : s >= 55 ? 'B' : s >= 38 ? 'C' : s >= 20 ? 'D' : 'F';
  /** night (HATRED): how far they got, 0 to 100, counts there instead of how many they killed */
  function grade(r, players = 1, night) {
    const P = night === undefined ? [['Fighting', 4, soft(r.kills + 3 * r.tough + 25 * r.giants, 55)], ['Survival', 3, soft(r.t, 480)]] : [['The night', 6, cl(night)], ['Survival', 2, soft(r.t, 240)]];
    P.push(['Aim', 1.5, r.shots >= 12 ? cl(75 * Math.min(1, r.hits / r.shots / 0.7) + 25 * Math.min(1, r.heads / Math.max(1, r.kills) / 0.4)) : -1]);          // (hardly fired: not counted)
    if (players > 1) P.push(['Teamwork', 2, cl(30 + 70 * (1 - Math.exp(-(3 * r.back + r.healed) / 4)) - 8 * r.friendly)]);
    let s = 0, w = 0; for (const [, k, v] of P) if (v >= 0) { s += k * v; w += k; } s /= w; return {score: Math.round(s), letter: letter(s), parts: P.map(([n, , v]) => [n, v < 0 ? '' : letter(v), Math.round(v)])};
  }
  const WORTH = {S: 30, A: 20, B: 12, C: 6, D: 2, F: 0};
  function honor(r, L) {
    const lines = [['Kills', Math.floor(r.kills / 4)], ['Special tikis', r.tough * 2], ['Giants', r.giants * 15], ['Brought back', r.back * 8], ['Patched up', Math.min(20, r.healed * 2)], ['Time alive', Math.min(60, Math.floor(r.t / 30))], ['Grade ' + L, WORTH[L] || 0], ['Blood Moon', Math.floor((r.red || 0) / 4)], ['BASZÓ TIKI', Math.min(40, Math.round((r.boss || 0) / 20))], ['Friendly fire', -Math.min(10, r.friendly * 2)]].filter(q => q[1]); let n = Math.max(0, lines.reduce((a, q) => a + q[1], 0)); const M = global.Mods, m = M && M.BY[M.key]; if (m && n > 0) { const e = Math.max(1, Math.round(n * m.h)); lines.push([m.n, e]); n += e; }
    return {n, lines};
  }
  /** one thing somebody was best at, a different one for everybody who has one */
  function titles(L) {
    if (L.length < 2) return; const best = (f, min, t, low) => { let b = null, tie = false; for (const q of L) { const v = f(q.r); if (v < min) continue; if (!b || (low ? v < f(b.r) : v > f(b.r))) { b = q; tie = false; } else if (v === f(b.r)) tie = true; } if (b && !tie && !b.title) b.title = t; };
    best(r => r.back, 1, 'Lifesaver'); best(r => r.giants, 1, 'Giant slayer'); best(r => r.kills, 5, 'Most kills'); best(r => r.shots >= 12 ? r.hits / r.shots : 0, 0.3, 'Best shot'); best(r => r.t, 1, 'Last one standing'); best(r => r.healed, 2, 'Medic'); best(r => r.friendly, 1, 'Shoots friends'); best(r => r.hurt, 60, 'Took the most'); best(r => r.t, 0, 'First to fall', true);
  }
  /** everybody's results, the best first */
  function result(people, time, night) {
    const L = people.map(p => { const g = grade(p.r, people.length, night), h = honor(p.r, g.letter); return {id: p.id, key: p.key, name: p.name, r: p.r, title: '', score: g.score, grade: g.letter, parts: g.parts, honor: h.n, lines: h.lines, had: p.honor || 0}; }); titles(L); L.sort((a, b) => b.score - a.score || b.r.kills - a.r.kills);
    return {time: Math.round(time), rows: L.map(q => ({...q, r: pack(q.r)}))};
  }
  class Run {
    constructor({wait = 4.5, stay = 60} = {}) { this.wait = wait; this.stay = stay; this.reset(); }
    reset() { this.sheets = new Map(); this.time = 0; this.deadT = 0; this.over = null; this.left = 0; this.likes = new Map(); this.ready = new Set(); this.force = null; }
    /** a mode is over by its own rules: f(key) says who won. words: what stands over it all */
    finish(q) { if (!this.over) this.force = q; }
    /** what he did here in all: since he came in, and before the line broke or he went away for a while */
    of(p) { let s = this.sheets.get(p.key); if (!s) this.sheets.set(p.key, s = {id: p.id, base: fresh(), now: fresh()}); if (s.id !== p.id) { s.base = add(s.base, s.now); s.now = fresh(); s.id = p.id; } if (p.got) s.now = p.got; return add(s.base, s.now); }
    step(dt, people) {
      if (this.over) { this.left -= dt; const here = new Set(people.map(p => p.key)); for (const k of this.ready) if (!here.has(k)) this.ready.delete(k); return !people.length || this.left <= 0 || this.ready.size >= people.length || !this.over.words && !people.some(p => p.dead) ? 'again' : ''; }
      if (this.force && people.length) { const q = this.force; this.over = result(people.map(p => ({...p, r: this.of(p)})), this.time, q.night); this.over.words = q.words; this.over.note = q.note || ''; if (q.win) { this.over.win = 1; this.over.facts = [...(q.facts || []), ['Tikis killed', String(this.over.rows.reduce((a, p) => a + unpack(p.r).kills, 0))]]; } for (const r of this.over.rows) { r.won = !!(q.won && q.won(r.key)); if (r.won) r.honor += q.extra || 25; } this.left = this.stay; return 'over'; }
      const sheets = people.map(p => this.of(p)); if (!people.length) { this.deadT = 0; return ''; } if (people.some(p => !p.dead)) { this.time += dt; this.deadT = 0; return ''; }
      if ((this.deadT += dt) < this.wait) return ''; this.over = result(people.map((p, i) => ({...p, r: sheets[i]})), this.time); this.left = this.stay; return 'over';
    }
    /** one like for one other person. True if it counts */
    like(key, id) { const q = this.over && this.over.rows.find(p => p.id === id); if (!q || q.key === key || this.likes.has(key) || !this.over.rows.some(p => p.key === key)) return null; this.likes.set(key, id); return q; }
    counts() { const c = {}; for (const id of this.likes.values()) c[id] = (c[id] || 0) + 1; return c; }
  }
  /** a list of best runs, the best first: one more in it, at most n long */
  const intoBest = (L, q, n = 10) => [...(Array.isArray(L) ? L : []), q].sort((a, b) => b.score - a.score || b.kills - a.kills).slice(0, n);
  global.Tally = {KEYS, LIKE, fresh, add, pack, unpack, letter, grade, honor, result, Run, intoBest, clock: s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; }};
})(typeof window !== 'undefined' ? window : globalThis);
