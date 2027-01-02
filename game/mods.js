/*
 * mods.js: the modifiers of Standard. One of them, for a whole run: a hard side, a good side, and more Honor for it. Picked before it starts (modsui.js: three cards out of all of them, or none; everybody votes).
 *   Mods.LIST -> [{k, n: name, b: the hard side, g: the good side, h: how much more Honor (0.25 is a quarter), c: its colour}]      Mods.BY[k]
 *   Mods.set(k or '')     everywhere, as told by whoever runs the world (standard.js: state().mod)          Mods.on('hot') -> is that one on?   Mods.key
 *   Mods.v                numbers that the rest of the game multiplies with, all 1 (or 0) when nothing is on: see BASE
 *   new Mods.Run(key, W, S)     only where the world is run: what happens by itself (step(dt)). W: stdworld.js's eyes and hands, S: standard.js
 */
(function (global) {
  'use strict';
  const L = (k, n, b, g, h, c) => ({k, n, b, g, h, c});
  const LIST = [
    L('winter', 'Winter Wasteland', 'It never stops snowing, and the cold outside can kill you', 'The dead are slower. Fires and warm clothes protect you', 0.3, '#bfe4ff'), L('chaos', 'Chaos', 'More of everything that wants you dead, and fights all over the city', 'Everyone you beat carries more', 0.35, '#ff5a3c'),
    L('scarce', 'Scarce', 'Enemies hardly ever drop anything', 'Depots and crates hold much better things', 0.25, '#b0a890'), L('hot', 'Hot', 'You get thirsty twice as fast, and it hardly ever rains', 'Food lasts twice as long, and the dead burn easily', 0.2, '#ffb03a'),
    L('radio', 'Radioactive', 'Every kind of special tiki, from the first day on', 'They drop rare things', 0.35, '#9cff4a'), L('power', 'Powerdowns', 'The power keeps going out', 'While it is out the alarms are dead and the guards can hardly see', 0.2, '#ffe45a'),
    L('hordes', 'Horde Nights', 'A huge horde comes for you every night', 'The days are almost empty', 0.35, '#8a5ad8'), L('sprint', 'Sprinters', 'All of the dead can run', 'They have half the health', 0.35, '#ff8a4a'),
    L('jugger', 'Juggernauts', 'The dead can take three times as much', 'They are slow, and carry more', 0.3, '#9a8a7a'), L('undying', 'Undying', 'The dead get up once more', 'Headshots and fire finish them, and headshots hit twice as hard', 0.3, '#7adc9a'),
    L('light', 'Light Sleepers', 'The dead hear you from twice as far', 'They are almost blind', 0.2, '#c0c8ff'), L('blood', 'Bloodhounds', 'The dead smell you when you bleed', 'Bandages also heal you', 0.2, '#e0303a'),
    L('giants', 'Land of Giants', 'A giant every day, from the first day on', 'Each of them leaves a crate', 0.4, '#d8a24a'), L('volatile', 'Volatile', 'Dead tikis blow up', 'That kills the ones around them too', 0.3, '#ff7a1e'),
    L('nocturnal', 'Nocturnal', 'Twice as many of them at night, and faster', 'They sleep through the day', 0.3, '#5a6ad8'), L('ghost', 'Ghost Town', 'Every tiki is a special one', 'There are very few of them', 0.3, '#a8b4c8'),
    L('eternal', 'Eternal Night', 'The sun never comes up', 'Batteries never run out', 0.35, '#3a4a9a'), L('fog', 'Thick Fog', 'You can not see far', 'Neither can anyone else', 0.2, '#c8d0d4'),
    L('acid', 'Acid Rain', 'The rain burns you', 'It burns the dead and your enemies too', 0.3, '#b7e34a'), L('moon', 'Blood Moon', 'Every third night the dead go wild', 'Kills in that night count twice for Honor', 0.3, '#d0202a'),
    L('fastgas', 'Fast Gas', 'The gas closes in much quicker', 'BASZÓ TIKI has a third less health', 0.3, '#c8c03a'), L('pockets', 'Gas Pockets', 'Clouds of gas drift through the streets', 'Gas masks are everywhere, and there is good loot inside the clouds', 0.25, '#a0b84a'),
    L('storms', 'Storm Season', 'It storms all the time, and lightning strikes', 'Nobody hears your shots', 0.25, '#7ab0ff'), L('quakes', 'Earthquakes', 'Earthquakes bring walls down', 'The walls of the depots too', 0.2, '#b08a5a'),
    L('over', 'Overgrown', 'Plants grow everywhere, and the dead hide in them', 'So can you, and food grows all over the city', 0.2, '#5cb04a'), L('looted', 'Looted City', 'The houses are empty', 'A big supply drop comes every day', 0.25, '#c0a070'),
    L('flood', 'Flooded', 'The streets are under water and slow you down', 'The dead too, and there is water everywhere', 0.25, '#4aa0d8'), L('martial', 'Martial Law', 'Soldiers patrol the whole city', 'They carry the best guns', 0.35, '#7a8a5a'),
    L('cease', 'Ceasefire', 'Nobody sells you a gun', 'Strangers never shoot first', 0.1, '#f0f0e8'), L('bounty', 'Bounty', 'Hunters come for you every day', 'They wear great gear', 0.35, '#e0b04a'),
    L('civil', 'Civil War', 'Everybody fights everybody, from the first day on', 'There are weapons lying about everywhere', 0.35, '#c85a4a'), L('market', 'Black Market', 'You find very little yourself', 'Traders everywhere, and they are cheap', 0.2, '#d8b0ff'),
    L('turn', 'Turncoats', 'People you kill get up again as the dead', 'People carry rare medicine', 0.25, '#8ab06a'), L('glass', 'Glass Cannon', 'Everything hurts you twice as much', 'You hurt everything twice as much', 0.3, '#a8f0ff'),
    L('one', 'One Life', 'Nobody can be brought back', 'Three times the Honor', 2, '#ffffff'), L('blades', 'Blades Only', 'There are almost no guns', 'Blades hit much harder and never break', 0.35, '#c8d4e0'),
    L('bullets', 'Bullet Rain', 'Guns wear out and jam quickly', 'Ammo everywhere', 0.2, '#ffd24a'), L('light2', 'Light Pockets', 'You can only carry half as much', 'You move faster', 0.2, '#e8d0a0'),
    L('starving', 'Starving', 'You get hungry twice as fast', 'Eating heals you', 0.2, '#d88a5a'), L('berserk', 'Berserk', 'You slowly lose health', 'Every kill gives some back', 0.35, '#ff2a2a'),
    L('badmed', 'Bad Medicine', 'There are hardly any medkits', 'Your wounds slowly close by themselves', 0.2, '#7ad8b0'), L('home', 'Homemade', 'You find no finished guns or ammo', 'Crafting costs half, and guns you make hit harder', 0.35, '#c87a3a'),
    L('scrap', 'Scrapyard', 'There are no traders', 'Taking things apart gives three times as much', 0.15, '#8a98a4'), L('work', 'Workshop', 'Guns you find break quickly', 'You can craft anything anywhere, without a workbench', 0.2, '#e89a4a'),
    L('mad', 'Mad Inventor', 'Anything you craft can blow up in your hands', 'You get two of everything you make', 0.2, '#ff6ad0'),
  ];
  const BY = {}; for (const m of LIST) BY[m.k] = m;
  /** zHurt: what a zombie feels of a blow; zPace: how fast they are; hear, see: how far; you, foe: how much it hurts you, or other people; food, water: how fast they go; carry, run; wear, jam: guns; cost, yields, apart: crafting; price: what traders ask; cell: how fast batteries run down; enemySee */
  const BASE = {zHurt: 1, zPace: 1, zRun: 0, hear: 1, see: 1, you: 1, foe: 1, head: 1, food: 1, water: 1, carry: 1, run: 1, wear: 1, jam: 1, blade: 1, bladeWear: 1, cost: 1, out: 1, apart: 1, price: 1, cell: 1, foeSee: 1, shots: 1, cold: 1, burn: 1, drops: 1, boss: 1, gas: 0};
  const SETS = {winter: {zPace: 0.78, cold: 2.2}, chaos: {drops: 3}, hot: {water: 2, food: 0.5, burn: 2.5}, sprint: {zRun: 1, zHurt: 2}, jugger: {zHurt: 1 / 3, zPace: 0.72, drops: 3}, undying: {head: 2}, light: {hear: 2, see: 0.3}, eternal: {cell: 0}, fog: {see: 0.45, foeSee: 0.45}, fastgas: {gas: 1, boss: 0.67}, storms: {shots: 0}, glass: {you: 2, zHurt: 2, foe: 2}, blades: {blade: 1.8, bladeWear: 0}, bullets: {wear: 3, jam: 2.5}, light2: {carry: 0.5, run: 1.14}, starving: {food: 2}, home: {cost: 0.5}, scrap: {apart: 3}, mad: {out: 2}, market: {price: 0.5}};
  const Mods = {LIST, BY, key: '', v: {...BASE}, on: k => Mods.key === k, set(k) { k = BY[k] ? k : ''; if (k === Mods.key) return; Mods.key = k; Mods.v = {...BASE, ...(SETS[k] || {})}; Mods.night = Mods.out = Mods.red = false; }, /** some depend on the time of day, and on what just happens: told with the state (fl) */ flags(f = 0) { Mods.night = !!(f & 1); Mods.out = !!(f & 2); Mods.red = !!(f & 4); const v = Mods.v; if (Mods.key === 'nocturnal') v.zPace = Mods.night ? 1.3 : 0.9; if (Mods.key === 'moon') { v.zPace = Mods.red ? 1.35 : 1; v.zRun = Mods.red ? 1 : 0; } if (Mods.key === 'power') v.foeSee = Mods.out ? 0.3 : 1; },
    /** three of them to choose from */ three: (rnd = Math.random) => { const S = LIST.slice(), o = []; while (o.length < 3) o.push(S.splice((rnd() * S.length) | 0, 1)[0].k); return o; }, pay: k => BY[k] ? 1 + BY[k].h : 1};
  // ------------------------------------------------------------ what lies about, and what people carry
  const has = (D, L) => L.filter(k => D[k]), one = L => L[(Math.random() * L.length) | 0], GUNLIKE = /^ammo|^shells?\d|mag$|drum$|clip$|belt$/, MED = /^(medkit|syringe|morphine|bloodbag|antibiotics|antifungal|burnkit|splint|bonegrow|defib|aed)$/;
  const RARE = ['morphine', 'bloodbag', 'antibiotics', 'medkit', 'nightvision', 'defib', 'aedmodule', 'grenade', 'impact', 'comms', 'steelplate', 'electronics', 'lens', 'swat_torso', 'carrier_torso', 'heavy_torso'], MATS = ['scrap', 'nails', 'tape', 'wire', 'planks', 'cloth', 'screws', 'brass', 'powder', 'spring', 'sheet'], FOOD = ['banana', 'coconut', 'apple', 'pineapple'], BLADE = ['machete', 'knife', 'cleaver', 'fireaxe', 'katana', 'spikedbat', 'crowbar', 'hatchet'];
  /** one thing of a house or a depot (hoard). -> [k, n, true if it's settled], or null: nothing there */
  Mods.loot = (k, n, hoard, r, D, G) => {
    const q = [k, n, false], gun = !!(G && G[k]), am = GUNLIKE.test(k), swap = (L, m = 1) => { const H = has(D, L); return H.length ? [one(H), Math.min(m, D[H[0]] && D[H[0]].stack || 1), true] : q; }; switch (Mods.key) {
      case 'scarce': return hoard ? r() < 0.22 ? swap(RARE) : [k, Math.ceil(n * 1.6), gun] : q; case 'looted': return hoard || r() > 0.9 ? q : null; case 'market': return hoard || r() > 0.72 ? q : null; case 'home': return gun || am ? swap(MATS, 4) : q; case 'blades': return gun ? swap(BLADE) : am && r() < 0.85 ? swap(BLADE.concat(MATS)) : q;
      case 'bullets': return am ? [k, Math.ceil(n * 2.2), false] : r() < 0.16 ? swap(['ammo9', 'ammo45', 'ammo556', 'ammo762', 'shells12'], 20) : q; case 'badmed': return MED.test(k) && r() < 0.88 ? null : q; case 'over': return r() < 0.2 ? swap(FOOD) : q; case 'civil': return r() < 0.1 && G ? [one(Object.keys(G).filter(g => D[g] && !/^pipe|flare|nail/.test(g))), 1, true] : q; case 'pockets': return r() < 0.07 ? swap(['gasmask']) : q; case 'flood': return r() < 0.14 ? swap(['bottle']) : q; }
    return q;
  };
  const give = (I, inv, k, n = 1) => { const d = I.DEFS[k]; if (d) { inv.add(I.make(k, Math.min(n, d.stack || 1))); inv.ver++; } };
  // ------------------------------------------------------------ what happens by itself
  const SPECIAL = ['fungal', 'half', 'rusher', 'mimic', 'cursed', 'ghost', 'shaman'], SKY = {winter: 'weather snow 85', hot: 'weather off', fog: 'weather fog 95', flood: 'weather rain 45', storms: 'weather storm 85', over: ''};
  class Run {
    constructor(key, W, S) { this.k = key; this.W = W; this.S = S; this.t = 0; this.skyT = 0; this.a = 20; this.b = 30; this.night = false; this.fl = 0; this.pk = []; this.drop = null; this.giants = new Map(); this.dayDone = 0; if (key === 'one') S.noBack = true; }
    get r() { return this.W.rnd(); }
    /** how many of them, against an ordinary run */
    many() { const k = this.k, n = this.night; return k === 'chaos' ? 1.35 : k === 'hordes' ? n ? 1.3 : 0.3 : k === 'nocturnal' ? n ? 1.9 : 0.6 : k === 'ghost' ? 0.3 : k === 'moon' && this.red ? 1.7 : 1; }
    light(l) { return this.k === 'eternal' ? l === 'day' ? 'night' : 'midnight' : l; }
    sky(t) { if (t && t !== this.skyNow) { this.skyNow = t; if (this.W.sky) this.W.sky(t); } }
    flags() { const f = (this.night ? 1 : 0) | (this.out ? 2 : 0) | (this.red ? 4 : 0); if (f !== this.fl) { this.fl = f; Mods.flags(f); this.S.changed(); } }
    state() { const q = {mod: this.k, fl: this.fl}; if (this.S.noBack) q.nb = 1; if (this.pk.length) q.pk = this.pk.map(c => [Math.round(c.x), Math.round(c.y), c.r, Math.round(c.vx * 10) / 10, Math.round(c.vy * 10) / 10]); if (this.drop) q.drop = this.drop; return q; }
    begin() { Mods.set(this.k); this.sky(SKY[this.k]); }
    near(a, b, o = {}) { const p = this.S.one; return p ? this.W.spot(p.x, p.y, a, b, o) : null; }
    step(dt, P) {
      const k = this.k, W = this.W, S = this.S, was = this.night; this.t += dt; this.night = /night/.test(S.light); if (!P.length) return; const dusk = this.night && !was, every = (q, lo, hi) => { if ((this[q] -= dt) > 0) return false; this[q] = lo + this.r * (hi - lo); return true; };
      switch (k) {
        case 'winter': if (every('skyT', 70, 130)) this.sky(this.r < 0.3 ? 'weather blizzard 80' : this.r < 0.5 ? 'weather snow 100' : 'weather snow 80'); break;
        case 'acid': if (every('skyT', 70, 110)) { this.wet = !this.wet; this.sky(this.wet ? 'weather acid 75' : 'weather off'); } break;
        case 'hot': if (every('skyT', 200, 300)) this.sky(this.r < 0.25 ? 'weather sand 35' : 'weather off'); break;
        case 'storms': if (every('a', 9, 22)) { const q = this.near(30, 260, {any: true}); if (q && W.fx) W.fx('strike', q[0], q[1]); } break;
        case 'chaos': case 'civil': if (every('a', k === 'civil' ? 45 : 55, 95)) this.fight(); break;
        case 'power': if (every('b', this.out ? 80 : 45, this.out ? 150 : 80)) this.out = !this.out; if (this.out) { S.armT = Math.max(S.armT || 0, 4); if (S.alarm) S.alarm.t = Math.min(S.alarm.t, 0.1); if (W.depots) for (const d of W.depots()) { d.armT = Math.max(d.armT || 0, 4); if (d.alarm > 0) d.alarm = 0.1; } } break;
        case 'hordes': if (dusk || this.night && every('a', 70, 100)) for (let n = 0; n < 2; n++) { const q = this.near(330, 560); if (q) W.pack(q[0], q[1], Math.round((10 + 6 * S.day) * S.H.n * S.z * (0.7 + 0.3 * P.length)), ''); } break;
        case 'giants': if (this.dayDone < S.day && S.t > 120) { const q = this.near(330, 560); if (q) { this.dayDone = S.day; S.giantDay = S.day; W.pack(q[0], q[1], 1, this.r < 0.5 ? 'kan' : 'scraptiki'); } } break;
        case 'radio': if (every('a', 50, 90)) { const q = this.near(300, 520); if (q) for (let n = 1 + (this.r * 2 | 0); n > 0; n--) W.pack(q[0], q[1], 1, SPECIAL[(this.r * 7) | 0]); } break;
        case 'ghost': if (every('a', 24, 44)) { const q = this.near(300, 540); if (q) for (let n = 1 + (this.r * (1.2 + 0.3 * S.day) | 0); n > 0; n--) W.pack(q[0], q[1], 1, SPECIAL[(this.r * 7) | 0]); } break;
        case 'moon': { const red = this.night && S.day % 3 === 0; if (red !== !!this.red) { this.red = red; this.sky(red ? 'weather blood 55' : 'weather auto'); } break; }
        case 'quakes': if (every('a', 75, 130)) this.quake(P); break;
        case 'pockets': this.clouds(dt, P); break;
        case 'over': if (every('a', 22, 42)) { const p = S.one, q = W.plants && W.plants(p.x, p.y, 120, 250); if (q) { W.pack(q[0], q[1], 2 + (this.r * 3 | 0), ''); if (W.fx) W.fx('rustle', q[0], q[1]); } } break;
        case 'looted': if (this.dayDone < S.day && S.t > 70) { const q = this.near(380, 720); if (q) { this.dayDone = S.day; this.drop = q; W.crate(q[0], q[1], 'drop'); S.say('A supply drop'); S.changed(); } } if (this.drop && P.some(p => Math.hypot(p.x - this.drop[0], p.y - this.drop[1]) < 44)) { this.drop = null; S.changed(); } break;
        case 'martial': if (every('a', 40, 70) && S.squads.filter(q => q.k === 'soldier').length < 3) { const q = this.near(430, 780); if (q) S.add('soldier', {x: q[0], y: q[1], n: 2 + (this.r * 2 | 0), team: 6, way: 'mixed', loot: 'rich', ally: 1, army: 1}, 320); } break;
        case 'bounty': if (this.dayDone < S.day && S.t > 130) { const p = S.one, q = W.spot(p.x, p.y, 420, 640, {}); if (q) { this.dayDone = S.day; S.add('hunt', {x: q[0], y: q[1], n: 2 + Math.min(2, S.day >> 1), team: 7, way: 'attack', at: [p.x, p.y], hunt: 1, loot: 'rich', ally: 1, army: 2}, 260); S.say('Hunters'); } } break;
        case 'turn': if (every('a', 1, 1) && W.fallen) W.fallen(); break;
        case 'market': if (every('a', 30, 55) && S.squads.filter(q => q.k === 'stray').length < 4) { const q = this.near(260, 520); if (q) S.add('stray', {x: q[0], y: q[1], n: 1, peace: true, way: 'mixed', shop: 1}, 420); } break;
      }
      if (k === 'giants' && W.giantsNow) { const now = W.giantsNow(); for (const [u, q] of this.giants) if (!now.has(u)) { this.giants.delete(u); W.crate(q[0], q[1], 'giant'); } for (const [u, q] of now) this.giants.set(u, q); }
      this.flags();
    }
    /** two lots of people at each other, somewhere near */
    fight() { const S = this.S, W = this.W, q = this.near(330, 620); if (!q || S.squads.length > 7) return; const n = () => 1 + (this.r * 3 | 0); S.add('war', {x: q[0], y: q[1], n: n(), way: this.r < 0.3 ? 'attack' : 'mixed', loot: 'poor'}, 120); const o = W.spot(q[0], q[1], 130, 260, {}); if (o) S.add('war', {x: o[0], y: o[1], n: n(), way: 'attack', at: q, loot: 'poor'}, 120); }
    quake(P) { const W = this.W; if (!W.quake) return; for (const p of P) { W.fx('quake', p.x, p.y); for (let n = 0; n < 5; n++) for (let q = 0; q < 16; q++) { const a = this.r * 6.283, d = 60 + this.r * 320; if (W.quake(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 22 + this.r * 26)) break; } } if (W.depots) for (const q of W.depots()) { const d = q.d; W.quake((d.x + this.r * d.w) * 16, (d.y + (this.r < 0.5 ? 0 : d.h)) * 16, 30); } }
    /** clouds of it that cross the streets, and something good left where they came up */
    clouds(dt, P) {
      const W = this.W, S = this.S; for (const c of this.pk) { c.x += c.vx * dt; c.y += c.vy * dt; c.left -= dt; } const n = this.pk.length; this.pk = this.pk.filter(c => c.left > 0); let ch = n !== this.pk.length;
      if ((this.b -= dt) <= 0 && this.pk.length < 3 + Math.min(3, P.length)) { this.b = 16 + this.r * 22; const q = this.near(200, 480); if (q) { const a = this.r * 6.283, v = 5 + this.r * 8; this.pk.push({x: q[0], y: q[1], r: 80 + Math.round(this.r * 70), vx: Math.cos(a) * v, vy: Math.sin(a) * v, left: 80 + this.r * 70}); if (W.crate) W.crate(q[0], q[1], 'cloud'); ch = true; } }
      if (ch || (this.sayT = (this.sayT || 0) - dt) <= 0) { this.sayT = 3; S.changed(); }
    }
    /** somebody new: what this modifier has him carry. o: as stdworld.js's squad() was asked */
    dress(w, o, I, G) {
      const inv = w.inv, k = this.k, r = () => this.r, guns = () => Object.keys(G).filter(g => I.DEFS[g]); if (!inv) return; const strip = f => { for (const c of inv.containers()) c.slots.forEach((it, i) => { if (it && f(it)) c.slots[i] = null; }); if (inv.hand && f(inv.hand)) inv.hand = null; inv.ver++; }, isGun = it => !!G[it.key];
      if (k === 'chaos') for (let n = 0; n < 3; n++) give(I, inv, one(['ammo9', 'ammo556', 'bandage', 'grenade', 'beans', 'bottle', 'medkit', 'battery', 'shells12', 'scrap']), 12);
      if (k === 'scarce' && r() < 0.85) { const hand = inv.hand; strip(it => it !== hand); w.bareDrop = true; }
      if (k === 'turn') give(I, inv, one(['morphine', 'antibiotics', 'bloodbag', 'medkit', 'syringe', 'antifungal']));
      if (k === 'blades' && r() < 0.92) { strip(it => isGun(it) || GUNLIKE.test(it.key)); if (!inv.hand) inv.hand = I.make(one(has(I.DEFS, BLADE))); }
      if (k === 'home') strip(it => GUNLIKE.test(it.key) && it !== inv.hand && !(it.slots)); if (k === 'badmed') strip(it => MED.test(it.key)); if (k === 'bullets') { give(I, inv, one(['ammo9', 'ammo556', 'ammo762']), 30); give(I, inv, 'shells12', 10); } if (k === 'pockets' && r() < 0.5) give(I, inv, 'gasmask'); if (k === 'market' && o.peace) for (let n = 0; n < 5; n++) give(I, inv, one(['medkit', 'bandage', 'beans', 'bottle', 'ammo9', 'ammo556', 'shells12', 'battery', 'grenade', 'pills', 'antibiotics', 'tape', 'scrap', 'g17', 'mossberg', 'mp5']), 14);
      if (o.army) { const s = one(has(I.DEFS, ['swat_torso', 'carrier_torso', 'rig_torso', 'heavy_torso']).map(q => q.slice(0, -6))); for (const p of ['head', 'torso', 'legs']) if (I.DEFS[s + '_' + p]) inv.wear[p] = I.make(s + '_' + p); give(I, inv, 'medkit'); give(I, inv, 'grenade', 2); if (o.army > 1) give(I, inv, one(has(I.DEFS, RARE))); } inv.ver++; void guns;
    }
  }
  Mods.Run = Run; Mods.RARE = RARE; Mods.SPECIAL = SPECIAL;
  global.Mods = Mods;
})(typeof window !== 'undefined' ? window : globalThis);
