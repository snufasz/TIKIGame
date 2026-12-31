/*
 * climate.js — the weather makes itself: a town has a climate, a climate its fronts, and one front comes after another with clear spells between. Which town has which climate: where it lies (its kind) and its number.
 *   Climate.of(MAP) -> 'coast' | 'tropic' | 'mountain' | 'dry' | 'wet' | 'cold'      Climate.ALL[k].name
 *   const C = new Climate.Maker(sky, () => MAP, () => how dark it is 0..1);  C.on = true;  C.step(dt)          sky: weather.js. Only where the world is run (alone, or on the server)
 * A front: steps of [kind, how strong, seconds], one growing out of the other. w: how often. night: only in the dark. odd: hardly ever
 */
(function (global) {
  'use strict';
  const F = {
    shower: {w: 5, s: [['drizzle', 0.4, 40], ['rain', 0.55, 90], ['drizzle', 0.3, 40]]}, steady: {w: 4, s: [['drizzle', 0.5, 60], ['rain', 0.5, 170], ['rain', 0.35, 60]]}, thunder: {w: 3, s: [['rain', 0.5, 45], ['storm', 0.8, 130], ['rain', 0.5, 50], ['drizzle', 0.3, 40]]}, squall: {w: 3, s: [['storm', 0.9, 80], ['rain', 0.6, 40]]},
    mist: {w: 3, s: [['fog', 0.45, 70], ['fog', 0.7, 130], ['fog', 0.35, 60]]}, seafog: {w: 4, s: [['fog', 0.6, 60], ['fog', 0.9, 150], ['drizzle', 0.4, 60]]}, windy: {w: 4, s: [['leaves', 0.6, 120]]}, hail: {w: 1.4, s: [['rain', 0.5, 35], ['hail', 0.7, 50], ['rain', 0.5, 50]]},
    flurry: {w: 4, s: [['snow', 0.35, 60], ['snow', 0.6, 120], ['snow', 0.3, 50]]}, snowfall: {w: 5, s: [['snow', 0.6, 60], ['snow', 0.9, 200], ['snow', 0.4, 60]]}, blizzard: {w: 2.2, s: [['snow', 0.7, 50], ['blizzard', 0.8, 130], ['snow', 0.6, 70]]}, sleet: {w: 2, s: [['rain', 0.4, 60], ['snow', 0.5, 110]]},
    sandstorm: {w: 3.4, s: [['leaves', 0.4, 30], ['sand', 0.5, 40], ['sand', 0.85, 110], ['sand', 0.4, 40]]}, dust: {w: 3, s: [['sand', 0.3, 110]]}, ashfall: {w: 0.35, odd: 1, s: [['ash', 0.6, 150]]}, spores: {w: 0.35, odd: 1, s: [['spores', 0.5, 130]]}, blood: {w: 0.3, odd: 1, night: 1, s: [['blood', 0.7, 110]]}, sporerain: {w: 0.25, odd: 1, s: [['drizzle', 0.4, 30], ['sporerain', 0.6, 90]]},
  };
  // the clear spells between them: seconds, from and to. odd: how much of the strange kind there is
  const ALL = {
    coast: {name: 'Coast', clear: [110, 300], f: ['shower', 'steady', 'thunder', 'seafog', 'windy', 'squall']}, tropic: {name: 'Tropics', clear: [150, 330], f: ['squall', 'squall', 'thunder', 'thunder', 'shower', 'mist']}, wet: {name: 'Rain country', clear: [70, 200], f: ['shower', 'steady', 'steady', 'thunder', 'mist', 'hail']},
    mountain: {name: 'Mountains', clear: [90, 240], f: ['flurry', 'snowfall', 'blizzard', 'mist', 'mist', 'sleet', 'windy']}, dry: {name: 'Dry country', clear: [170, 380], f: ['dust', 'sandstorm', 'windy', 'thunder', 'hail']}, cold: {name: 'The north', clear: [80, 220], f: ['snowfall', 'snowfall', 'blizzard', 'flurry', 'sleet', 'mist']},
  };
  const WHERE = {harbour: ['coast', 'coast', 'cold'], island: ['tropic', 'tropic', 'coast'], river: ['wet', 'wet', 'coast'], open: ['dry', 'dry', 'wet'], oldtown: ['cold', 'wet', 'coast'], valley: ['mountain', 'mountain', 'cold'], town: ['wet', 'mountain'], village: ['wet', 'mountain', 'cold'], suburbs: ['wet', 'dry'], industrial: ['wet', 'cold'], base: ['dry', 'cold'], resort: ['tropic', 'mountain']}, ODD = ['ashfall', 'spores', 'blood', 'sporerain'];
  const of = M => { const L = M && WHERE[M.style] || ['wet', 'coast', 'dry']; return L[Math.abs((M && M.seed | 0) * 7 + 3) % L.length]; }, rnd = (a, b) => a + Math.random() * (b - a);
  class Maker {
    constructor(sky, map, dark) { this.sky = sky; this.map = map; this.dark = dark; this.on = false; this.reset(); }
    /** a new place: it starts clear, and something comes before long */
    reset() { this.left = rnd(50, 150); this.front = null; this.k = 0; this.last = ''; this.calm = false; }
    get climate() { return of(this.map()); }
    pick() {
      const C = ALL[this.climate], night = this.dark ? this.dark() > 0.5 : false, L = [...C.f, ...ODD].filter(k => (!F[k].night || night) && k !== this.last); let s = L.reduce((a, k) => a + F[k].w, 0) * Math.random(); for (const k of L) if ((s -= F[k].w) <= 0) return k; return L[0];
    }
    /** the next thing that happens, at once (key: that front) */
    next(key) {
      if (this.front && !key) { this.k++; if (this.k < this.front.s.length) return this.now(); this.front = null; this.sky.stop(); const c = ALL[this.climate].clear; this.left = rnd(c[0], c[1]) * (this.calm ? 1.8 : 1); return ''; }
      const k = F[key] ? key : this.pick(); this.last = k; this.front = {key: k, hard: rnd(0.8, 1.15), long: rnd(0.75, 1.4), s: F[k].s}; this.k = 0; return this.now();
    }
    now() { const [k, a, t] = this.front.s[this.k]; this.sky.start(k, Math.max(0.15, Math.min(1, a * this.front.hard))); this.left = t * this.front.long; return k; }
    step(dt) { if (!this.on) return; if ((this.left -= dt) <= 0) this.next(); }
  }
  global.Climate = {ALL, F, WHERE, of, Maker};
})(typeof window !== 'undefined' ? window : globalThis);
