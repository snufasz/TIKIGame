/*
 * modes.js — what there is to play, and the vote on it when a server has nothing going on: first the mode, then how it's to be (the city, how big, how hard).
 *   V = new Modes.Vote(rnd)      V.vote(key, what, value)  // what: 'mode', a setting, or 'ready'      V.step(dt, [keys of who's here]) -> 'go' once it's decided      V.state() V.result()
 */
(function (global) {
  'use strict';
  const LIST = [
    ['standard', 'Standard', 'Six days until the gas is everywhere. Hold out, take the middle.', true], ['warfield', 'Warfield'], ['hide', 'Hide and Seek'], ['mastermind', 'Mastermind'], ['endless', 'Endless'], ['cqbpvp', 'CQB PvP'], ['cqbpve', 'CQB PvE'], ['hatred', 'HATRED'], ['tutorial', 'Tutorial'],
  ].map(([k, name, what, on]) => ({k, name, what: what || '', on: !!on}));
  const SETS = {standard: [
    {k: 'place', t: 'City', of: [['any', 'Any'], ['harbour', 'Harbour'], ['river', 'River'], ['open', 'Open country'], ['oldtown', 'Old town'], ['valley', 'Valley'], ['island', 'Island']]}, {k: 'size', t: 'Size', of: [['small', 'Small'], ['medium', 'Medium'], ['big', 'Big'], ['huge', 'Huge']]},
    {k: 'hard', t: 'Difficulty', of: [['0', 'Easy'], ['1', 'Normal'], ['2', 'Hard'], ['3', 'Brutal']], d: '1'}]};
  /** only alone: everything there is to try out, set as you like */
  const SOLO = {k: 'sandbox', name: 'Sandbox', what: '', on: true};
  const WAIT = {mode: 30, set: 45};
  class Vote {
    constructor(rnd = Math.random) { this.rnd = rnd; this.stage = 'mode'; this.left = WAIT.mode; this.by = new Map(); this.here = []; this.mode = ''; this.ran = false; }
    of(k) { let q = this.by.get(k); if (!q) this.by.set(k, q = {mode: '', sets: {}, ready: false}); return q; }
    vote(key, what, v) {
      const q = this.of(key); v = String(v); if (this.stage === 'mode') { const m = LIST.find(o => o.k === v); if (what !== 'mode' || !m || !m.on) return false; q.mode = q.mode === v ? '' : v; return true; } if (this.stage !== 'set') return false; if (what === 'ready') { q.ready = !q.ready; return true; }
      const S = SETS[this.mode].find(s => s.k === what); if (!S || !S.of.some(o => o[0] === v)) return false; q.sets[what] = q.sets[what] === v ? undefined : v; return true;
    }
    /** the clock only runs once somebody has chosen something; when everybody has, it doesn't wait */
    step(dt, here) {
      this.here = here; for (const k of [...this.by.keys()]) if (!here.includes(k)) this.by.delete(k); if (!here.length) { if (this.stage !== 'mode' || this.ran) { this.stage = 'mode'; this.left = WAIT.mode; this.ran = false; } return ''; }
      const L = here.map(k => this.of(k)); if (this.stage === 'mode') { if (!L.some(q => q.mode)) { this.left = WAIT.mode; this.ran = false; return ''; } this.ran = true; this.left -= dt; if (this.left <= 0 || L.every(q => q.mode)) { this.mode = this.most(L.map(q => q.mode)); this.stage = 'set'; this.left = WAIT.set; for (const q of L) q.ready = false; return 'set'; } return ''; }
      if (this.stage === 'set') { if (!L.some(q => q.ready || Object.values(q.sets).some(Boolean))) { this.left = WAIT.set; return ''; } this.left -= dt; if (this.left <= 0 || L.every(q => q.ready)) { this.stage = 'go'; return 'go'; } } return '';
    }
    /** what most of them want; if it's a draw, one of those */
    most(L, d) { const n = {}; let b = 0; for (const v of L) if (v) b = Math.max(b, n[v] = (n[v] || 0) + 1); const T = Object.keys(n).filter(k => n[k] === b); return T.length ? T[(this.rnd() * T.length) | 0] : d; }
    result() { const o = {mode: this.mode}, L = this.here.map(k => this.of(k)); for (const S of SETS[this.mode] || []) o[S.k] = this.most(L.map(q => q.sets[S.k]), S.d || S.of[0][0]); return o; }
    /** for everybody: name(key) -> {id, name, honor} */
    state(name) { const L = this.here.map(k => ({...name(k), ...this.of(k)})), n = {}; if (this.stage === 'mode') { for (const q of L) if (q.mode) n[q.mode] = (n[q.mode] || 0) + 1; } else for (const q of L) for (const k in q.sets) if (q.sets[k]) { const w = k + ':' + q.sets[k]; n[w] = (n[w] || 0) + 1; } return {stage: this.stage, mode: this.mode, left: Math.ceil(this.left), run: this.stage === 'mode' ? this.ran : this.left < WAIT.set, n, who: L.map(q => ({id: q.id, name: q.name, honor: q.honor, ready: this.stage === 'mode' ? !!q.mode : !!q.ready, mode: q.mode, sets: q.sets}))}; }
  }
  global.Modes = {LIST, SOLO, SETS, Vote};
})(typeof window !== 'undefined' ? window : globalThis);
