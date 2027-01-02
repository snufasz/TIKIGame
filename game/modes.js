/*
 * modes.js — what there is to play, and the vote on it when a server has nothing going on: first the mode, then how it's to be (the city, how big, how hard).
 *   V = new Modes.Vote(rnd)      V.vote(key, what, value)  // what: 'mode', a setting, or 'ready'      V.step(dt, [keys of who's here]) -> 'go' once it's decided      V.state() V.result()
 */
(function (global) {
  'use strict';
  const LIST = [
    ['standard', 'Standard', 'Six days until the gas is everywhere. Then the last fight.'], ['warfield', 'Warfield', 'Pick a point. Hold it for three days.'], ['hide', 'Hide and Seek', 'Two teams, one night.'], ['mastermind', 'Mastermind', 'One of you commands the dead.'], ['endless', 'Endless', 'Waves without end.'], ['cqbpvp', 'CQB PvP', 'Plant it or stop it.'], ['cqbpve', 'CQB PvE', 'Eight missions, together.'], ['hatred', 'HATRED', 'You left him there.'], ['tutorial', 'Tutorial', 'Mini Moca will see you now.'],
  ].map(([k, name, what]) => ({k, name, what, on: true})), OF = k => LIST.find(m => m.k === k);
  const CITY = {k: 'place', t: 'City', of: [['any', 'Any'], ['harbour', 'Harbour'], ['river', 'River'], ['open', 'Open country'], ['oldtown', 'Old town'], ['valley', 'Valley'], ['island', 'Island']]}, HARD = {k: 'hard', t: 'Difficulty', of: [['0', 'Easy'], ['1', 'Normal'], ['2', 'Hard'], ['3', 'Brutal']], d: '1'}, SIZE = {k: 'size', t: 'Size', of: [['small', 'Small'], ['medium', 'Medium'], ['big', 'Big'], ['huge', 'Huge']]}, ARENA = {k: 'arena', t: 'Where', of: [['cqb-offices', 'Offices'], ['cqb-house', 'Shoot house']]};
  const ZEDS = {k: 'zeds', t: 'Zombies', of: [['0', 'Few'], ['1', 'Normal'], ['2', 'Many'], ['3', 'A horde']], d: '1'};
  const SETS = {standard: [CITY, SIZE, HARD, ZEDS], warfield: [CITY, HARD, ZEDS], mastermind: [CITY, {...SIZE, of: SIZE.of.slice(0, 3)}, HARD, ZEDS], endless: [{...ARENA, of: [['cqb-yard', 'The yard'], ['cqb-square', 'The square'], ['cqb-ruins', 'The ruins'], ['cqb-block', 'The block']], d: 'cqb-block'}, HARD, ZEDS], cqbpvp: [ARENA, {k: 'rounds', t: 'Rounds to win', of: [['4', '4'], ['7', '7'], ['10', '10'], ['13', '13']], d: '7'}, {...HARD, t: 'Computer players', of: HARD.of.slice(0, 3)}], cqbpve: [ARENA, HARD],
    hide: [CITY, {k: 'seek', t: 'Seekers', of: [['one', 'One'], ['some', 'A few'], ['half', 'Half'], ['most', 'All but one']], d: 'some'}, {k: 'me', t: 'If you are alone', of: [['seek', 'Seek'], ['hide', 'Hide']], d: 'seek'}, {...HARD}, {k: 'time', t: 'Minutes', of: [['5', '5'], ['8', '8'], ['12', '12'], ['16', '16']], d: '8'}], hatred: [{...HARD}], tutorial: []};
  /** only alone: everything there is to try out, set as you like */
  const SOLO = {k: 'sandbox', name: 'Sandbox', what: '', on: true};
  const WAIT = {mode: 30, set: 45, mod: 35, tell: 3.4};
  class Vote {
    constructor(rnd = Math.random) { this.rnd = rnd; this.stage = 'mode'; this.left = WAIT.mode; this.by = new Map(); this.here = []; this.mode = ''; this.ran = false; this.lock = {}; }
    of(k) { let q = this.by.get(k); if (!q) this.by.set(k, q = {mode: '', sets: {}, ready: false}); return q; }
    vote(key, what, v) {
      const q = this.of(key); v = String(v); if (this.stage === 'mode') { const m = OF(v); if (what !== 'mode' || !m || !m.on || this.lock[v]) return false; q.mode = q.mode === v ? '' : v; return true; } if (this.stage === 'mod') { if (what !== 'mod' || this.chose || !(v === 'none' || this.mods.includes(v))) return false; q.mod = q.mod === v ? '' : v; return true; } if (this.stage !== 'set') return false; if (what === 'ready') { q.ready = !q.ready; return true; }
      const S = SETS[this.mode].find(s => s.k === what); if (!S || !S.of.some(o => o[0] === v)) return false; q.sets[what] = q.sets[what] === v ? undefined : v; return true;
    }
    /** the clock only runs once somebody has chosen something; when everybody has, it doesn't wait */
    step(dt, here) {
      this.here = here; for (const k of [...this.by.keys()]) if (!here.includes(k)) this.by.delete(k); if (!here.length) { if (this.stage !== 'mode' || this.ran) { this.stage = 'mode'; this.left = WAIT.mode; this.ran = false; } return ''; }
      const L = here.map(k => this.of(k)); if (this.stage === 'mode') { if (!L.some(q => q.mode)) { this.left = WAIT.mode; this.ran = false; return ''; } this.ran = true; this.left -= dt; if (this.left <= 0 || L.every(q => q.mode)) { this.mode = this.most(L.map(q => q.mode)); this.stage = 'set'; if (!(SETS[this.mode] || []).length) { this.stage = 'go'; return 'go'; } this.left = WAIT.set; for (const q of L) q.ready = false; return 'set'; } return ''; }
      if (this.stage === 'set') { if (!L.some(q => q.ready || Object.values(q.sets).some(Boolean))) { this.left = WAIT.set; return ''; } this.left -= dt; if (this.left <= 0 || L.every(q => q.ready)) { if (this.mode === 'standard' && global.Mods) { this.stage = 'mod'; this.mods = global.Mods.three(this.rnd); this.left = WAIT.mod; this.chose = ''; for (const q of L) q.mod = ''; return 'mod'; } this.stage = 'go'; return 'go'; } }
      if (this.stage === 'mod') { this.left -= dt; if (this.chose) { if (this.left <= 0) { this.stage = 'go'; return 'go'; } return ''; } if (this.left <= 0 || L.every(q => q.mod)) { this.chose = this.most(L.map(q => q.mod)) || 'none'; this.left = WAIT.tell; return 'mod'; } }          // (they see what came out, and then it starts)
      return '';
    }
    /** what most of them want; if it's a draw, one of those */
    most(L, d) { const n = {}; let b = 0; for (const v of L) if (v) b = Math.max(b, n[v] = (n[v] || 0) + 1); const T = Object.keys(n).filter(k => n[k] === b); return T.length ? T[(this.rnd() * T.length) | 0] : d; }
    result() { const o = {mode: this.mode}, L = this.here.map(k => this.of(k)); for (const S of SETS[this.mode] || []) o[S.k] = this.most(L.map(q => q.sets[S.k]), S.d || S.of[0][0]); if (this.chose && this.chose !== 'none') o.mod = this.chose; return o; }
    /** for everybody: name(key) -> {id, name, honor} */
    state(name) { const L = this.here.map(k => ({...name(k), ...this.of(k)})), n = {}; if (this.stage === 'mode') { for (const q of L) if (q.mode) n[q.mode] = (n[q.mode] || 0) + 1; } else for (const q of L) for (const k in q.sets) if (q.sets[k]) { const w = k + ':' + q.sets[k]; n[w] = (n[w] || 0) + 1; } return {...(this.stage === 'mod' ? {mods: this.mods, chose: this.chose} : 0), stage: this.stage, lock: this.lock, mode: this.mode, left: Math.ceil(this.left), run: this.stage === 'mode' ? this.ran : this.stage === 'mod' ? !this.chose : this.left < WAIT.set, n, who: L.map(q => ({id: q.id, name: q.name, honor: q.honor, ready: this.stage === 'mode' ? !!q.mode : this.stage === 'mod' ? !!q.mod : !!q.ready, mode: q.mode, sets: q.sets, mod: q.mod || ''}))}; }
  }
  /** HATRED isn't for everybody: so much Honor earned, ever. people: [{name, honor}] -> why not, or '' */
  const NEED = 50, barred = L => { const p = L.filter(q => (q.honor || 0) < NEED); return p.length ? L.length < 2 ? `${NEED} Honor first. You have ${p[0].honor || 0}` : `${p.map(q => q.name || 'Somebody').slice(0, 2).join(', ')}${p.length > 2 ? ' ...' : ''} ${p.length > 1 ? 'need' : 'needs'} ${NEED} Honor` : ''; };
  global.Modes = {NEED, barred, LIST, SOLO, SETS, Vote};
})(typeof window !== 'undefined' ? window : globalThis);
