/*
 * games.js — the modes that aren't Standard, worked out where the world is run (alone, or on the server): Warfield, Endless, CQB (each other, together), Hide and Seek, Mastermind. Hatred and the Tutorial are files of their own (hatred.js, tutorial.js) and join in through Games.KINDS.
 *   D = Games.create(G)      D.start(kind, o)  D.stop()  D.step(dt)  D.on  D.M (the mode at work)
 *   D.act(w, what, ...)      // somebody pressed or chose something          D.stateFor(w)  // what his screen has to know
 *   G: stdworld.js's G and {hands: its D, put(w, q), tell(w, state), end(won, title, text), run(command), fresh()}
 * put(w, q): q = {at: [x, y], fresh: healthy again and on his feet, inv: a new bag of things, add: [things], take: [ids], team, hid, look}
 */
(function (global) {
  'use strict';
  const T = 16, R = Math.random, pick = L => L[(R() * L.length) | 0], cl = (v, a, b) => v < a ? a : v > b ? b : v, mix = L => L.map(v => [R(), v]).sort((a, b) => a[0] - b[0]).map(q => q[1]);
  /** what there is to buy: [thing, price, how many]. A gun comes with what it's fed from */
  const SHOP = {
    Guns: [['g17', 200], ['colt', 300], ['deagle', 700], ['magnum', 750], ['uzi', 1050], ['mp5', 1500], ['vector', 1900], ['mossberg', 1200], ['benelli', 1900], ['aa12', 3200], ['ak47', 2700], ['m16', 2900], ['aug', 3100], ['bren2', 3000], ['fal', 3300], ['garand', 2200], ['svd', 4200], ['m24', 3600], ['awm', 4750]],
    Blades: [['knife', 100], ['bat', 150], ['machete', 350], ['fireaxe', 500], ['katana', 900]], Armour: [['soft', 400], ['carrier', 650], ['swat', 1100], ['heavy', 1800], ['riot', 1900], ['gunner', 2400], ['jugg', 5200]],
    Medicine: [['bandage', 60, 3], ['tourniquet', 80], ['medkit', 350], ['syringe', 200], ['morphine', 250], ['bloodbag', 300], ['splint', 90, 2], ['defib', 1500]], Bombs: [['smoke', 200], ['flashbang', 200], ['molotov', 400], ['grenade', 350], ['impact', 400], ['dynamite', 650], ['incendiary', 600]],
    Building: [['planks', 90, 10], ['nails', 60, 40], ['scrap', 120, 10], ['buildhammer', 150], ['rope', 60, 3], ['tape', 60, 2]], Food: [['beans', 40], ['bottle', 40], ['ration', 80], ['energydrink', 60]]};
  const KINDS = {};
  function create(G) {
    const I = G.Inv, D = {on: false, M: null, kind: '', done: false}, H = G.hands; const alive = w => w && !(w.down && w.down.dead), all = () => G.folk.filter(w => !w.brain && (G.NET.role === 'server' ? w.nid && w !== G.ME : w === G.ME)), up = () => all().filter(w => alive(w) && !w.undead && !w.hid), id = w => G.NET.role === 'server' ? w.nid : 'me', dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    Object.assign(D, {all, up, id, alive, G, H, SHOP});
    // ------------------------------------------------------------ what people get
    const make = (k, n = 1) => { const d = I.DEFS[k]; return d ? I.make(k, Math.min(n, d.stack || 1)) : null; };
    /** a gun with rounds for it: n magazines, or loose ones */
    const feed = (k, n = 3) => { const g = G.GN[k], L = []; if (!g) return L; const m = g.mag || g.speedloader; if (m) for (let i = 0; i < n; i++) L.push(make(m)); if (g.ammo) { const a = make(g.ammo, 99); if (a) { L.push(a); if (!m) L.push(make(g.ammo, 99)); } } return L.filter(Boolean); };
    /** o: {set, back, hand, guns: [...], bag: [[thing, how many], ...], mags} */
    function kit(o) { const inv = new I.Inventory(); for (const p of ['head', 'torso', 'legs']) if (o.set && I.DEFS[o.set + '_' + p]) inv.wear[p] = I.make(o.set + '_' + p); if (o.back && I.DEFS[o.back]) inv.wear.back = I.make(o.back); const L = []; for (const g of o.guns || []) if (I.DEFS[g]) { const it = I.make(g); if (!inv.hand) inv.hand = it; else L.push(it); L.push(...feed(g, o.mags || 3)); } if (o.hand && I.DEFS[o.hand]) { if (!inv.hand) inv.hand = I.make(o.hand); else L.push(I.make(o.hand)); } for (const [k, n] of o.bag || []) { const it = make(k, n || 1); if (it) L.push(it); } for (const it of L) inv.add(it); inv.ver++; return inv; }
    const LOADS = {guns: ['mp5', 'uzi', 'vector', 'thompson', 'm16', 'ak47', 'bren2', 'aug', 'fal', 'garand', 'mossberg', 'benelli', 'remington'], side: ['g17', 'beretta', 'colt', 'deagle', 'magnum'], blade: ['knife', 'machete', 'hammer', 'bat', 'fireaxe'], set: ['carrier', 'swat', 'rig', 'soft', 'flak', 'recon', 'desert', 'gunner', 'medic']}, bagOf = () => [['bandage', 3], ['tourniquet', 1], ['syringe', 1], [pick(['grenade', 'smoke', 'flashbang', 'molotov']), 2], [pick(LOADS.blade), 1], ['flashlight', 1], ['bottle', 1], ['beans', 1]];
    const random = () => kit({set: pick(LOADS.set), back: pick(['daypack', 'assaultpack', 'slingbag']), guns: [pick(LOADS.guns), pick(LOADS.side)], bag: bagOf()}); Object.assign(D, {kit, feed, make, random, LOADS});
    /** what was killed so far, by whoever's count it is */
    D.kills = w => { if (G.NET.role !== 'server') return G.ME.run.kills || 0; const P = w.net && w.net.P, q = P && P.got && global.Tally ? global.Tally.unpack(P.got) : null; return Math.max(q ? q.kills : 0, 0); };

    /** what every mode has: money, lines at the top, big words, marks on the ground */
    class Base {
      constructor(o) { this.o = o || {}; this.t = 0; this.left = 0; this.phase = ''; this.cash = new Map(); this.was = new Map(); this.big = null; this.bigN = 0; this.marks = []; this.top = ''; this.flags = {}; this.hard = +this.o.hard || 0; this.perKill = 0; this.K = [0.65, 1, 1.4, 1.9][this.hard] || 1; this.z = global.Standard ? global.Standard.ZEDS[this.o.zeds === undefined ? 1 : +this.o.zeds] || 1 : 1; }
      get n() { return Math.max(1, all().length); }
      money(w) { const k = id(w); return Math.floor(this.cash.get(k) || 0); } pay(w, n) { const k = id(w); this.cash.set(k, Math.max(0, (this.cash.get(k) || 0) + n)); }
      say(title, text = '', style = '') { this.big = [++this.bigN, title, text, style]; D.tell(); }
      /** money for what they shot since last time */
      earn() { if (!this.perKill) return; for (const w of all()) { const k = id(w), n = D.kills(w), b = this.was.get(k); if (b === undefined || n < b) { this.was.set(k, n); continue; } if (n > b) { this.pay(w, (n - b) * this.perKill); this.was.set(k, n); } } }
      kit() { return random(); } entry() { return null; } act() {} isOut(w) { return !alive(w); } state() { return {}; } come(w) { G.put(w, {at: this.entry(w), inv: this.kit(w), fresh: 1}); } gone() {}
      /** buying: D.act(w, 'buy', thing) */
      shopFor() { return null; }
      buy(w, k) { const S = this.shopFor(w); if (!S) return; for (const c in S) { const q = S[c].find(e => e[0] === k); if (!q || this.money(w) < q[1]) continue; const L = []; if (I.DEFS[k + '_torso']) { for (const p of ['head', 'torso', 'legs']) if (I.DEFS[k + '_' + p]) L.push(I.make(k + '_' + p)); } else { const it = make(k, q[2] || 1); if (!it) return; L.push(it); if (G.GN[k]) L.push(...feed(k, 3)); } this.pay(w, -q[1]); G.put(w, {add: L, wear: !!I.DEFS[k + '_torso']}); D.tell(w); return; } }
      sell(w, ids) { if (!this.shopFor(w)) return; let v = 0; const took = []; for (const i of ids.slice(0, 40)) { const it = [...w.inv.all()].find(q => q.id === i); if (it && !Object.values(w.inv.wear).includes(it)) { v += H.worth(it) * 6; took.push(i); } } if (took.length) { this.pay(w, Math.round(v)); G.put(w, {take: took}); D.tell(w); } }
    }
    D.Base = Base;
    const zeds = () => { let n = 0; const Z = G.horde; for (let i = 0; i < Z.count; i++) if (Z.alive[i] && Z.team[i] === 1) n++; return n; }; D.zeds = zeds;
    /** zombies that come to a place, and take on whoever they meet there: a lot of them, kind or '' */
    const order = (from, x, y, key, secs = 60) => { const Z = G.horde; for (let i = from; i < Z.count; i++) if (Z.alive[i] && Z.team[i] === 1 && !Z.kind[i]) { Z.nat[i] = 1; Z.know[i] = 0; Z.callT[i] = secs; } Z.calls.set(key, {x, y, till: Z.time + secs}); }; D.order = order;
    const pack = (x, y, n, k, to) => { const b = G.horde.count, m = H.W.pack(x, y, n, k); if (to && !k) order(b, to[0], to[1], 'hill', 90); return m; }; D.pack = pack;
    const group = o => H.W.squad(o); D.group = group; const light = k => { if (G.lightNow() !== k) G.light(k); }; D.light = light;
    const TOUGH = [['fungal', 2], ['half', 2], ['rusher', 1], ['mimic', 3], ['cursed', 4], ['ghost', 4], ['shaman', 5]];

    // ================================================================ WARFIELD: choose a point, get ready, hold it for three days
    KINDS.warfield = class extends Base {
      constructor(o) { super(o); this.perKill = 18; this.phase = 'prep'; this.left = 180; this.point = null; this.take = 0; this.wave = 0; this.day = 0; this.LEN = 420; this.groups = []; this.sweepT = 0; }
      map() { return `map ${this.o.place && this.o.place !== 'any' ? this.o.place : 'city'} ${this.o.size || 'small'}`; }
      laid() { const L = G.items.slice(), n = L.length, S = Math.min(10, 2600 / Math.max(1, n)); for (const e of L) for (let k = 1; k < S; k++) G.dropAt(I.make(e.it.key, e.it.n || 1), e.x + (R() - 0.5) * 26, e.y + (R() - 0.5) * 20); light('dusk'); G.run('weather auto'); this.at = H.home(0.3); for (const w of all()) this.cash.set(id(w), 400); this.say('Warfield', 'Choose the point you are going to hold. P puts it where you stand.', 'war'); }
      entry() { return H.homeSpot(); } come(w) { if (!this.cash.has(id(w))) this.cash.set(id(w), 400); super.come(w); }
      act(w, what) { if (what === 'p' && this.phase === 'prep' && !H.inWall(w.x, w.y)) { this.point = {x: w.x, y: w.y, by: w.name || 'You'}; this.note = `${w.name || 'You'} put the point here`; D.tell(); } }
      shopFor(w) { return this.point && dist(w, this.point) < 150 ? SHOP : null; }
      isOut(w) { return !alive(w); }
      step(dt) {
        this.earn(); this.left -= dt; const P = up(); if (this.phase !== 'over') H.depoStep(dt, {hard: this.hard, day: this.day + 1}); if (this.phase === 'prep') { if (this.left <= 0) this.begin(P); return; } if (this.phase === 'over') return;
        this.clock += dt; const day = Math.floor(this.clock / this.LEN); if (day !== this.day) { this.day = day; if (day >= 3) { if (!this.final) this.last(); } else this.say(`Day ${day + 1}`, '', 'war'); } const f = (this.clock % this.LEN) / this.LEN; light(this.final ? 'midnight' : f < 0.08 ? 'dusk' : f < 0.55 ? 'day' : f < 0.68 ? 'dusk' : f < 0.94 ? 'night' : 'dusk');
        this.hold(P, dt); if ((this.sweepT -= dt) <= 0) { this.sweepT = 3; H.sweepNow(); G.horde.calls.set('hill', {x: this.point.x, y: this.point.y, till: G.horde.time + 12}); for (const q of this.groups) if (q.alive() && !q.S.post && Math.hypot(q.x - this.point.x, q.y - this.point.y) < 130) q.S.post = {x: this.point.x, y: this.point.y, here: 1}; this.groups = this.groups.filter(q => q.alive()); for (const w of P) if (dist(w, this.point) < this.r) this.pay(w, 9); }
        const foes = this.groups.reduce((a, q) => a + q.count(), 0) + zeds(); if (this.phase === 'wave' && (foes <= Math.max(1, this.sent * 0.12) || this.left <= -45)) { this.phase = 'rest'; this.left = this.final ? 4 : 26; for (const w of all()) { this.pay(w, 150 + 40 * this.wave); if (!alive(w)) this.come(w); } if (this.final) { this.win(); return; } this.say('Wave ' + this.wave + ' held', `+${150 + 40 * this.wave}`, 'war'); }
        else if (this.phase === 'rest' && this.left <= 0) this.next(P);
      }
      begin(P) { if (!this.point) { const w = pick(P) || all()[0]; this.point = {x: w ? w.x : this.at[0], y: w ? w.y : this.at[1]}; } this.r = 78; this.phase = 'rest'; this.left = 9; this.clock = 40; this.say('ALL HELL BREAKS LOOSE', 'Hold the point. Three days.', 'hell'); }
      from() { for (let k = 0; k < 8; k++) { const q = H.spot(this.point.x, this.point.y, 420, 760, {any: true}); if (q) return q; } return null; }
      next() {
        this.wave++; this.phase = 'wave'; this.left = 85; const n = this.wave, boss = n % 5 === 0, K = this.K * (0.65 + 0.35 * this.n), to = [this.point.x, this.point.y]; let men = 0; this.sent = 0;
        const Z = Math.round((7 + 4.2 * n) * K * this.z); for (let k = 0, m = 1 + Math.min(3, n >> 1); k < m; k++) { const q = this.from(); if (q) this.sent += pack(q[0], q[1], Math.max(2, Math.round(Z / m)), '', to) || 0; } for (const [k, d] of TOUGH) if (n >= d * 1.5 && R() < 0.22 + 0.05 * n) { const q = this.from(); if (q) { pack(q[0], q[1], 1, k); this.sent++; } }
        if (n > 1) for (let k = 0, m = Math.min(3, 1 + Math.floor(n / 4)); k < m; k++) { const q = this.from(); if (!q) continue; const c = Math.min(4, 1 + Math.round(R() * 1.5 + n / 6)), s = group({x: q[0], y: q[1], n: c, way: pick(['attack', 'mixed']), hard: Math.min(2, Math.floor(n / 4) + (this.hard > 1 ? 1 : 0)), at: to, loot: n > 7 ? 'rich' : 'poor', ally: R() < 0.6}); if (s) { this.groups.push(s); men += c; } } this.sent += men;
        if (boss) { const q = this.from(); if (q) { pack(q[0], q[1], 1, n % 10 === 0 ? 'scraptiki' : 'kan'); this.sent += 2; } this.left = 140; } this.say(boss ? 'BOSS WAVE' : 'Wave ' + n, '', boss ? 'hell' : 'war');
      }
      last() { this.final = true; this.wave = Math.max(this.wave, 12); this.phase = 'wave'; this.left = 240; const to = [this.point.x, this.point.y], K = this.K * (0.65 + 0.35 * this.n); this.sent = 0; this.say('THE LAST WAVE', 'Everything they have left.', 'hell'); for (let k = 0; k < 5; k++) { const q = this.from(); if (!q) continue; this.sent += pack(q[0], q[1], Math.round(22 * K * this.z), '', to) || 0; if (k < 2) { pack(q[0], q[1], 1, k ? 'scraptiki' : 'kan'); this.sent++; } if (k < 4) { const s = group({x: q[0], y: q[1], n: 4, way: 'attack', hard: 2, at: to, loot: 'rich', ally: true}); if (s) { this.groups.push(s); this.sent += 4; } } for (const [kd] of TOUGH) if (R() < 0.5) { pack(q[0], q[1], 1, kd); this.sent++; } } }
      /** king of the hill: theirs when they're on it and nobody of yours is */
      hold(P, dt) {
        const p = this.point, mine = P.filter(w => dist(w, p) < this.r).length, them = G.folk.filter(w => w.brain && !w.calm && w.side !== 'hired' && alive(w) && !w.down && dist(w, p) < this.r).length + Math.min(8, G.near(p.x, p.y, this.r)) * 0.4; this.fight = mine && them ? 1 : 0;
        if (this.lost) { if (mine && !them) this.take -= dt * (4 + 2 * mine); this.lostT -= dt; if (this.take <= 0) { this.lost = false; this.take = 0; this.say('The point is yours again', '', 'war'); } else if (this.lostT <= 0) { this.phase = 'over'; D.finish(false, 'The point is lost', `Wave ${this.wave}, day ${this.day + 1}`); } return; }
        if (them && !mine) this.take += dt * Math.min(9, 2.6 + them); else if (mine && !them) this.take -= dt * 6; this.take = cl(this.take, 0, 100); if (this.take >= 100) { this.lost = true; this.lostT = 60; this.say('They have the point', 'One minute to take it back.', 'hell'); }
      }
      win() { this.phase = 'over'; D.finish(true, 'The point held', 'Three days'); }
      state(w) { const p = this.point, M = p ? [[p.x, p.y, this.r || 78, this.lost ? '#ff4a30' : this.take > 0 ? '#ffb04a' : '#a9d86a', 'Point', this.take / 100]] : []; return {t: this.phase === 'prep' ? this.left : this.lost ? this.lostT : this.phase === 'rest' ? this.left : this.final ? 0 : -1, top: this.phase === 'prep' ? (p ? 'Get ready. P moves the point' : 'P puts the point down') : this.lost ? 'Take the point back' : this.final ? 'The last wave' : `Day ${Math.min(3, this.day + 1)}   Wave ${this.wave}`, marks: M, cash: this.money(w), shop: !!this.shopFor(w)}; }
    };

    // ================================================================ ENDLESS: waves without end, a shop, a box with something in it, and a bench that makes guns better
    KINDS.endless = class extends Base {
      constructor(o) { super(o); this.perKill = 60; this.wave = 0; this.phase = 'rest'; this.left = 14; this.flags = {inf: 1}; this.toSend = 0; this.dropT = 0; }
      map() { return `map ${this.o.arena || 'cqb-house'} ${this.o.size || 'medium'}`; }
      laid() { G.items.length = 0; light('dusk'); const S = mix(G.map().starts); this.home = S[0]; const far = S.slice(1).sort((a, b) => Math.hypot(b[0] - this.home[0], b[1] - this.home[1]) - Math.hypot(a[0] - this.home[0], a[1] - this.home[1])); this.spots = far.slice(0, Math.max(4, far.length >> 1)); const at = s => [s[0] * T + 8, s[1] * T + 8], c = far[far.length - 1] || this.home, m = far[far.length >> 1] || this.home; this.shopAt = at(this.home); this.boxAt = at(m); this.benchAt = at(c); for (const w of all()) this.cash.set(id(w), 500); this.say('Endless', '', 'war'); }
      entry() { return H.around(this.shopAt[0], this.shopAt[1], 60); } come(w) { if (!this.cash.has(id(w))) this.cash.set(id(w), 500 + 200 * this.wave); super.come(w); }
      kit() { return kit({set: 'soft', back: 'daypack', guns: ['g17'], hand: 'knife', bag: [['bandage', 2]]}); }
      near(w, p, r = 46) { return Math.hypot(w.x - p[0], w.y - p[1]) < r; } shopFor(w) { return this.near(w, this.shopAt, 60) ? SHOP : null; }
      act(w, what) {
        if (what !== 'p' || !alive(w)) return; if (this.near(w, this.boxAt)) { if (this.money(w) < 950) return; this.pay(w, -950); const g = pick(['deagle', 'magnum', 'vector', 'thompson', 'aa12', 'benelli', 'ak47', 'm16', 'aug', 'fal', 'bren2', 'awm', 'svd', 'mgl', 'katana', 'garand'].filter(k => I.DEFS[k])); this.box = [++this.bigN, g, id(w)]; const it = I.make(g); setTimeout(() => { if (D.M === this) G.put(w, {add: [it, ...(G.GN[g] ? feed(g, 3) : [])], hand: it.id}); }, 2600); D.tell(); }
        else if (this.near(w, this.benchAt)) { const it = w.inv.hand; if (!it || !G.GN[it.key]) return; const l = it.up || 0, c = 2500 * (l + 1); if (l >= 5 || this.money(w) < c) return; this.pay(w, -c); G.put(w, {up: [it.id, l + 1]}); it.up = l + 1; D.tell(w); }
      }
      step(dt) {
        this.earn(); this.left -= dt; const P = up(), Z = zeds(); if ((this.swT = (this.swT || 0) - dt) <= 0) { this.swT = 4; H.sweepNow(); } if (this.phase === 'rest') { if (this.left <= 0) { this.wave++; this.phase = 'wave'; this.toSend = Math.round((6 + this.wave * 3.4 + this.wave * this.wave * 0.12) * this.K * this.z * (0.6 + 0.4 * this.n)); this.left = 0; const n = this.wave; for (const [k, d] of TOUGH) if (n >= d * 2 && R() < 0.35) this.one(k); if (n % 6 === 0) this.one(n % 12 === 0 ? 'scraptiki' : 'kan'); this.say('Wave ' + n, '', n % 6 === 0 ? 'hell' : 'war'); } return; }
        if (this.toSend > 0 && Z < Math.min(110, 18 + this.wave * 5) * Math.max(1, this.z) && (this.dropT -= dt) <= 0) { this.dropT = Math.max(0.35, 1.5 - this.wave * 0.05); const n = Math.min(this.toSend, 1 + (R() * (1 + this.wave / 4) | 0)); this.one('', n); this.toSend -= n; } if (this.toSend <= 0 && Z <= 0) { this.phase = 'rest'; this.left = 13; for (const w of all()) { this.pay(w, 200 + this.wave * 30); if (!alive(w)) this.come(w); } D.tell(); } void P;
      }
      one(k, n = 1) { const L = mix(this.spots).sort((a, b) => 0), P = up(); let s = L.find(q => P.every(w => Math.hypot(w.x - q[0] * T, w.y - q[1] * T) > 210)) || L[0]; const b = G.horde.count; H.W.pack(s[0] * T + 8, s[1] * T + 8, n, k); if (!k) for (let i = b; i < G.horde.count; i++) { G.horde.hp[i] *= 1 + this.wave * 0.09; G.horde.spd[i] *= 1 + Math.min(0.5, this.wave * 0.025); if (R() < this.wave * 0.02) G.horde.arm[i] = 1; } }
      state(w) { const g = w.inv.hand, gl = g && G.GN[g.key] ? g.up || 0 : -1, M = [[...this.shopAt, 0, '#a9d86a', 'Shop'], [...this.boxAt, 0, '#ffcf6a', '950: a random weapon'], [...this.benchAt, 0, '#7fd0ff', gl < 0 ? 'Makes guns better' : gl >= 5 ? 'As good as it gets' : `${2500 * (gl + 1)}: make this gun better`]]; return {t: this.phase === 'rest' ? this.left : -1, top: this.wave ? 'Wave ' + this.wave : 'They come soon', marks: M, cash: this.money(w), shop: !!this.shopFor(w), box: this.box, key: this.near(w, this.boxAt) || this.near(w, this.benchAt) ? 'P' : ''}; }
    };

    // ================================================================ CQB. What both have: rounds, a time to buy, a bomb, computer players
    const BOT = {set: ['carrier', 'swat', 'rig', 'soft'], g: ['mp5', 'ak47', 'm16', 'aug', 'mossberg', 'uzi']};
    class Rounds extends Base {
      constructor(o) { super(o); this.round = 0; this.phase = 'buy'; this.bots = new Map(); this.holds = new Map(); }
      map() { return `map ${this.o.arena || 'cqb-offices'} ${this.o.size || 'small'}`; }
      px(s) { return [s[0] * T + 8, s[1] * T + 8]; }
      /** the two ends of the place, and the spots between them */
      ends() { const S = G.map().starts; let a = S[0], b = S[1], d = 0; for (const p of S) for (const q of S) { const e = Math.hypot(p[0] - q[0], p[1] - q[1]); if (e > d) { d = e; a = p; b = q; } } const L = S.filter(s => s !== a && s !== b).sort((p, q) => Math.abs(Math.hypot(p[0] - a[0], p[1] - a[1]) - d * 0.6) - Math.abs(Math.hypot(q[0] - a[0], q[1] - a[1]) - d * 0.6)); return {a: this.px(a), b: this.px(b), mid: L.map(s => this.px(s))}; }
      bot(team, n, at, hard, name) { if (n <= 0) return null; const S = G.squadOf(team); S.clear(); S.level = hard; S.way = 'mixed'; const L = S.spawn(n, null, at, {x: at[0], y: at[1]}); for (const b of L) b.w.name = name || 'Bot'; this.bots.set(team, S); return S; }
      act(w, what, v) { if (what === 'hold') this.holds.set(id(w), v ? 1 : 0); }
      holding(w) { return !!this.holds.get(id(w)); }
      gone() { for (const S of this.bots.values()) S.clear(); }
    }
    KINDS.cqbpvp = class extends Rounds {
      constructor(o) { super(o); this.score = [0, 0]; this.side = new Map(); this.need = +this.o.rounds || 7; this.swap = false; this.loss = [0, 0]; this.perKill = 0; }
      laid() { G.run('pvp on'); G.run('friendly 0'); light('day'); G.items.length = 0; this.E = this.ends(); { const h = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]), L = this.E.mid.map(q => [q, h(q, this.E.a), h(q, this.E.b)]).sort((p, q) => q[1] - q[2] - p[1] + p[2]), C = L.filter(q => q[1] > 260 && q[1] > q[2] * 0.8), U = (C.length > 1 ? C : L.slice(0, 3)).map(q => q[0]); let b = -1; this.sites = U.slice(0, 2); for (const p of U) for (const q of U) { const d = Math.min(h(p, q), 420); if (d > b) { b = d; this.sites = [p, q]; } } } mix(all()).forEach((w, i) => this.side.set(id(w), i % 2)); this.start(true); }
      team(w) { let s = this.side.get(id(w)); if (s === undefined) { const n = [0, 0]; for (const v of this.side.values()) n[v]++; s = n[0] > n[1] ? 1 : 0; this.side.set(id(w), s); this.cash.set(id(w), 800); } return s; } num(s) { return s ? 9 : 8; } attack(s) { return (s === 0) !== this.swap; }
      entry(w) { const p = this.attack(this.team(w)) ? this.E.a : this.E.b; return H.around(p[0], p[1], 46); }
      kit() { return kit({set: 'rig', guns: ['g17'], hand: 'knife', bag: [['bandage', 2]]}); } come(w) { const s = this.team(w); G.put(w, {at: this.entry(w), inv: this.kit(), fresh: 1, team: this.num(s)}); }
      shopFor(w) { return this.phase === 'buy' && alive(w) ? {Guns: SHOP.Guns, Armour: SHOP.Armour.slice(0, 5), Bombs: SHOP.Bombs.slice(0, 5), Medicine: SHOP.Medicine.slice(0, 5)} : null; }
      start(first) {
        this.round++; if (this.round === this.need) { this.swap = !this.swap; for (const k of this.cash.keys()) this.cash.set(k, 800); first = true; } this.phase = 'buy'; this.left = 15; this.bomb = null; this.plant = 0; this.holds.clear(); for (const S of this.bots.values()) S.clear(); G.fresh(); if (first) for (const w of all()) this.cash.set(id(w), 800);
        const n = [0, 0]; for (const w of all()) { const s = this.team(w), keep = alive(w) && !first; n[s]++; G.put(w, {at: this.entry(w), fresh: 1, team: this.num(s), ...(keep ? {} : {inv: this.kit()})}); } const most = Math.max(3, n[0], n[1]), lv = Math.min(2, this.hard); this.b = [0, 1].map(s => this.bot(this.num(s), most - n[s], this.attack(s) ? this.E.a : this.E.b, lv, 'Bot')); for (const S of this.b) if (S) S.asleep = true; this.say(this.round === 1 ? 'CQB' : `Round ${this.round}`, `${this.score[0]} : ${this.score[1]}`, 'cqb');
      }
      live(s) { const t = this.num(s); return G.folk.filter(w => w !== (G.NET.role === 'server' ? G.ME : null) && w.team === t && alive(w) && !(w.down && w.down.ko)); }
      step(dt) {
        this.left -= dt; if (this.phase === 'buy') { if (this.left <= 0) { this.phase = 'fight'; this.left = 105; for (const S of this.b) if (S) S.asleep = false; const A = this.attack(0) ? 0 : 1, B = 1 - A; const g = pick(this.sites); this.goal = g; if (this.b[A]) this.b[A].goto(g[0], g[1]); if (this.b[B]) this.b[B].post = {x: pick(this.sites)[0], y: pick(this.sites)[1], here: 1}; D.tell(); } return; } if (this.phase === 'end') { if (this.left <= 0) { if (Math.max(...this.score) >= this.need) { const s = this.score[0] > this.score[1] ? 0 : 1; D.finish(null, `Team ${s + 1} wins`, `${this.score[0]} : ${this.score[1]}`, w => this.team(w) === s); this.phase = 'over'; } else this.start(); } return; } if (this.phase === 'over') return;
        const A = this.attack(0) ? 0 : 1, B = 1 - A, LA = this.live(A), LB = this.live(B); if (!this.bomb) { let who = null; for (const w of LA) { const s = this.sites.findIndex(q => Math.hypot(w.x - q[0], w.y - q[1]) < 52); if (s < 0 || w.down) continue; if (w.brain ? Math.hypot(w.vx, w.vy) < 40 && !w.brain.foe : this.holding(w)) { who = [w, s]; break; } } if (who) { this.plant += dt; this.doing = [id(who[0]) || 0, this.plant / 3.6, 'Planting']; if (this.plant >= 3.6) { const w = who[0]; this.bomb = {x: w.x, y: w.y, t: 40, d: 0}; this.plant = 0; this.doing = null; if (!w.brain) this.pay(w, 300); this.left = 41; if (this.b[B]) this.b[B].goto(w.x, w.y); if (this.b[A]) this.b[A].post = {x: w.x, y: w.y, here: 1}; this.say('The bomb is planted', '40 seconds', 'hell'); } } else { this.plant = 0; this.doing = null; } }
        else { this.bomb.t -= dt; const w = LB.find(q => Math.hypot(q.x - this.bomb.x, q.y - this.bomb.y) < 30 && !q.down && (q.brain ? !q.brain.foe && Math.hypot(q.vx, q.vy) < 40 : this.holding(q))); if (w) { this.bomb.d += dt; this.doing = [id(w) || 0, this.bomb.d / 6, 'Defusing']; if (this.bomb.d >= 6) { this.over(B, 'The bomb is defused'); if (!w.brain) this.pay(w, 300); return; } } else { this.bomb.d = 0; this.doing = null; } if (this.bomb.t <= 0) { G.blast(this.bomb.x, this.bomb.y); this.over(A, 'The bomb went off'); return; } }
        if (!LB.length) this.over(A, 'Everybody down'); else if (!LA.length && !this.bomb) this.over(B, 'Everybody down'); else if (this.left <= 0 && !this.bomb) this.over(B, 'Time is up');
      }
      over(s, why) { this.score[s]++; this.phase = 'end'; this.left = 6; this.doing = null; this.loss[s] = 0; this.loss[1 - s] = Math.min(4, this.loss[1 - s] + 1); for (const w of all()) { const m = this.team(w); this.pay(w, m === s ? 3250 : 1400 + 500 * (this.loss[m] - 1)); } this.say(`Team ${s + 1} wins the round`, why, 'cqb'); }
      earn() {} isOut() { return false; }
      state(w) { const s = this.team(w), a = this.attack(s); return {t: this.bomb && this.phase === 'fight' ? this.bomb.t : this.left, top: `${this.score[0]} : ${this.score[1]}   ${a ? 'Plant the bomb' : 'Defend the sites'}`, marks: this.bomb ? [[this.bomb.x, this.bomb.y, 30, '#ff4a30', 'Bomb']] : this.sites.map((q, i) => [q[0], q[1], 52, a ? '#ffb04a' : '#7fd0ff', 'AB'[i]]), cash: this.money(w), shop: !!this.shopFor(w), buy: this.phase === 'buy', freeze: this.phase === 'buy', side: s, doing: this.doing, hold: !this.bomb && a ? 'Hold P to plant' : this.bomb && !a ? 'Hold P to defuse' : ''}; }
    };
    KINDS.cqbpve = class extends Rounds {
      constructor(o) { super(o); this.perKill = 110; this.need = 8; }
      laid() { light('day'); G.items.length = 0; this.E = this.ends(); for (const w of all()) this.cash.set(id(w), 1200); this.start(); }
      entry() { return H.around(this.E.a[0], this.E.a[1], 46); } kit() { return kit({set: 'carrier', back: 'assaultpack', guns: ['mp5', 'g17'], hand: 'knife', bag: [['bandage', 3], ['flashbang', 2], ['flashlight', 1]]}); } shopFor(w) { return this.phase === 'buy' && alive(w) ? SHOP : null; }
      start() {
        this.round++; for (const S of this.bots.values()) S.clear(); this.gs = []; G.fresh(); if (this.round > 1 && this.round % 2) { G.run(this.map()); this.E = this.ends(); } for (const w of all()) G.put(w, {at: this.entry(), fresh: 1, ...(alive(w) && this.round > 1 ? {} : {inv: this.kit()})});
        const T0 = ['enemies', 'hostages', 'bomb', 'zombies']; this.job = pick(T0.filter(k => k !== this.job)); this.phase = 'buy'; this.left = this.round === 1 ? 12 : 20; this.bomb = null; this.hosts = []; light(this.job === 'zombies' ? 'night' : pick(['day', 'dusk', 'night'])); const n = Math.round((3 + this.round * 1.1) * this.K * (0.7 + 0.3 * this.n)), lv = Math.min(2, Math.floor(this.round / 3) + (this.hard > 1 ? 1 : 0)), M = mix(this.E.mid).concat([this.E.b]).filter(p => Math.hypot(p[0] - this.E.a[0], p[1] - this.E.a[1]) > 170); this.foes = 0;
        const men = m => { for (let left = m, k = 0; left > 0 && k < 6; k++) { const c = Math.min(left, 1 + (R() * 3 | 0)), p = M[k % M.length] || this.E.b, s = group({x: p[0], y: p[1], n: c, way: 'defend', post: {x: p[0], y: p[1], here: 1}, hard: lv, ally: true}); if (s) { this.gs.push(s); left -= c; } else left--; } };
        if (this.job === 'enemies') men(n); else if (this.job === 'bomb') { const p = M[0] || this.E.b; this.bomb = {x: p[0], y: p[1], t: 150 - this.round * 6, d: 0}; men(Math.round(n * 0.8)); } else if (this.job === 'hostages') { men(Math.round(n * 0.7)); for (let k = 0; k < Math.min(4, 1 + (this.round >> 1)); k++) { const p = M[(k + 1) % M.length] || this.E.b, q = H.around(p[0], p[1], 30), s = group({x: q[0], y: q[1], n: 1, peace: true, way: 'mixed'}); if (s) { for (const b of s.S.men) { b.w.name = 'Hostage'; b.w.price = 0; b.w.inv.hand = null; b.w.side = 'middle'; b.w.inv.ver++; } s.S.asleep = true; this.hosts.push(s); } } } else for (const p of M) H.W.pack(p[0], p[1], Math.max(1, Math.round(n * 2.6 / M.length)), '');
        for (const s of this.gs) s.S.asleep = true; this.say(`Mission ${this.round}`, {enemies: 'Clear the building.', hostages: 'Bring the hostages out.', bomb: 'Find the bomb and defuse it.', zombies: 'Nothing in there is alive. Clear it.'}[this.job], 'cqb');
      }
      step(dt) {
        this.earn(); this.left -= dt; if (this.phase === 'buy') { if (this.left <= 0) { this.phase = 'go'; this.left = 0; for (const s of this.gs) s.S.asleep = false; D.tell(); } return; } if (this.phase === 'end') { if (this.left <= 0) { if (this.round >= this.need) { this.phase = 'over'; D.finish(true, 'All missions done', ''); } else this.start(); } return; } if (this.phase === 'over') return; const P = up(); this.foes = this.gs.reduce((a, s) => a + s.count(), 0);
        if (this.job === 'enemies' && !this.foes) this.ok(); else if (this.job === 'zombies' && !zeds()) this.ok(); else if (this.job === 'bomb') { const b = this.bomb, w = P.find(q => dist(q, b) < 32 && this.holding(q)); b.t -= dt; if (w) { b.d += dt; this.doing = [id(w), b.d / 5, 'Defusing']; if (b.d >= 5) { this.doing = null; this.ok(); } } else { b.d = 0; this.doing = null; } if (b.t <= 0) { G.blast(b.x, b.y); this.fail('The bomb went off'); } }
        else if (this.job === 'hostages') { let out = 0, dead = 0; for (const s of this.hosts) { const b = s.S.men[0]; if (!b || !alive(b.w)) { dead++; continue; } if (s.safe) { out++; continue; } if (!s.S.own.boss) { const w = P.find(q => dist(q, b.w) < 30); if (w) { s.S.own.boss = w; s.S.own.peace = false; b.w.calm = true; s.S.asleep = false; } } if (Math.hypot(b.w.x - this.E.a[0], b.w.y - this.E.a[1]) < 70) s.safe = true; } this.out = out; if (dead) this.fail('A hostage died'); else if (out >= this.hosts.length) this.ok(); }
      }
      ok() { this.phase = 'end'; this.left = 6; for (const w of all()) this.pay(w, 1200 + this.round * 250); this.say('Done', `+${1200 + this.round * 250}`, 'cqb'); } fail(t) { this.phase = 'over'; D.finish(false, t, `Mission ${this.round} of ${this.need}`); }
      state(w) { const M = [[...this.E.a, 60, '#a9d86a', 'Start']]; if (this.job === 'bomb' && this.bomb && up().some(p => dist(p, this.bomb) < 260)) M.push([this.bomb.x, this.bomb.y, 32, '#ff4a30', 'Bomb']); if (this.job === 'hostages') for (const s of this.hosts) if (!s.safe && s.S.men[0]) M.push([s.S.men[0].w.x, s.S.men[0].w.y, 0, '#ffcf6a', 'Hostage']); return {t: this.phase === 'go' ? (this.bomb && this.job === 'bomb' ? this.bomb.t : -1) : this.left, top: `Mission ${this.round} of ${this.need}` + (this.phase === 'go' ? {enemies: `   ${this.foes} left`, zombies: `   ${zeds()} left`, hostages: `   ${this.out || 0} of ${this.hosts.length} out`, bomb: ''}[this.job] : ''), marks: M, cash: this.money(w), shop: !!this.shopFor(w), buy: this.phase === 'buy', freeze: this.phase === 'buy', doing: this.doing, hold: this.job === 'bomb' ? 'Hold P to defuse' : ''}; }
    };

    // ================================================================ HIDE AND SEEK
    KINDS.hide = class extends Base {
      constructor(o) { super(o); this.phase = 'hide'; this.left = 45; this.len = (+this.o.time || 8) * 60; this.side = new Map(); this.bots = []; }
      map() { return `map ${this.o.place && this.o.place !== 'any' ? this.o.place : 'city'} small`; }
      laid() {
        G.run('pvp on'); G.run('friendly 0'); light(R() < 0.75 ? 'night' : 'midnight'); G.run('weather auto'); const P = mix(all()), n = P.length, k = {one: 1, some: Math.max(1, Math.round(n / 4)), half: Math.max(1, n >> 1), most: Math.max(1, n - 1)}[this.o.seek || 'some']; P.forEach((w, i) => this.side.set(id(w), i < Math.min(k, Math.max(1, n - 1)) ? 1 : 0)); const c = H.home(0.22); this.c = [c[0], c[1]]; this.R0 = Math.min(H.W.mw, H.W.mh) * 0.3; for (let q = G.items.length - 1; q >= 0; q--) if (G.GN[G.items[q].it.key]) G.items.splice(q, 1);
        if (n < 2) for (let q = 0; q < 5; q++) { const p = this.den(); if (!p) continue; const s = group({x: p[0], y: p[1], n: 1, peace: true, way: 'mixed'}); if (s) { for (const b of s.S.men) { b.w.name = 'Hider'; b.w.price = 0; b.w.inv.hand = null; b.w.inv.ver++; } s.S.asleep = true; this.bots.push(s); } } this.say('Hide and Seek', '', 'hide');
      }
      /** a corner of some room */
      den() { for (let k = 0; k < 200; k++) { const a = R() * 6.283, r = Math.sqrt(R()) * this.R0 * 0.75, x = this.c[0] + Math.cos(a) * r, y = this.c[1] + Math.sin(a) * r, tx = x / T | 0, ty = y / T | 0; if (G.solidAt(tx, ty) || !G.roofed(x, y) || G.wet(x, y)) continue; let n = 0; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (G.solidAt(tx + i, ty + j)) n++; if (n >= 2) return [tx * T + 8, ty * T + 8]; } return null; }
      seeker(w) { let s = this.side.get(id(w)); if (s === undefined) this.side.set(id(w), s = this.phase === 'hide' ? 0 : 1); return s === 1; }
      entry(w) { return H.around(this.c[0], this.c[1], this.seeker(w) ? 40 : 120); }
      kit(w) { return this.seeker(w) ? kit({set: 'swat', back: 'assaultpack', guns: [pick(['mp5', 'mossberg', 'm16', 'ak47']), 'g17'], hand: 'knife', bag: [['bandage', 3], ['flashlight', 1], ['walkie', 1], ['battery', 2]]}) : kit({set: 'card', back: 'daypack', bag: [['smoke', 3], ['flashbang', 2], ['walkie', 1], ['bandage', 2], ['flashlight', 1], ['bottle', 1]]}); }
      come(w) { const late = this.phase === 'seek' && this.side.get(id(w)) === 0; G.put(w, {at: this.entry(w), inv: this.kit(w), fresh: 1, team: this.seeker(w) ? 9 : 8}); void late; }
      get zone() { const k = this.phase === 'hide' ? 0 : cl(1 - this.left / this.len, 0, 1); return this.R0 * (1 - 0.62 * k); }
      act(w, what) { if (what === 'p' && !this.seeker(w) && alive(w)) { const k = id(w), t = this.t - (this['d' + k] || -99); if (t < 45) return; this['d' + k] = this.t; const a = R() * 6.283; G.noiseThere(w.x + Math.cos(a) * 170, w.y + Math.sin(a) * 170); D.tell(w); } }
      isOut(w) { return !alive(w); }
      step(dt) {
        this.left -= dt; const P = all(), hid = P.filter(w => !this.seeker(w) && alive(w)).length + this.bots.filter(s => s.count()).length, sk = P.filter(w => this.seeker(w)); if (this.phase === 'hide') { if (this.left <= 0) { this.phase = 'seek'; this.left = this.len; this.say('Seek', '', 'hide'); } return; } if (this.phase === 'over') return;
        for (const w of sk) if (!alive(w) && !(w.backT > this.t)) { if (!w.backT || w.backT < this.t - 30) w.backT = this.t + 12; else { w.backT = 0; this.come(w); } } if (!hid) this.fin(1); else if (this.left <= 0 || !sk.length) this.fin(0);
      }
      fin(s) { this.phase = 'over'; D.finish(null, s ? 'Everybody was found' : 'Not everybody was found', s ? 'The seekers win' : 'The hiders win', w => (this.seeker(w) ? 1 : 0) === s); }
      state(w) { const s = this.seeker(w), hid = all().filter(q => !this.seeker(q) && alive(q)).length + this.bots.filter(q => q.count()).length; return {t: this.left, top: this.phase === 'hide' ? (s ? 'They are hiding' : 'Hide') : s ? `Find them: ${hid} left` : `Stay hidden: ${hid} left`, zone: [this.c[0], this.c[1], this.zone, this.R0], blind: this.phase === 'hide' && s, freeze: this.phase === 'hide' && s, nog: !s, hold: !s && this.phase === 'seek' && this.t - (this['d' + id(w)] || -99) > 45 ? 'P: a noise somewhere else' : '', mates: all().filter(q => q !== w && this.seeker(q) === s && alive(q)).map(q => [Math.round(q.x), Math.round(q.y), q.name || ''])}; }
    };

    // ================================================================ MASTERMIND: Standard, and one of you is on the other side of it
    const UNIT = {zombie: [6, 0], armoured: [14, 60], rusher: [18, 90], fungal: [22, 120], half: [24, 140], mimic: [20, 130], cursed: [30, 200], ghost: [30, 220], shaman: [45, 320], kan: [220, 700], scraptiki: [280, 900]}, MUT = [['Fast', (Z, i) => { Z.spd[i] *= 1.45; }], ['Tough', (Z, i) => { Z.hp[i] *= 2.6; }], ['Armoured', (Z, i) => { Z.arm[i] = 1; }], ['Raging', (Z, i) => { Z.rageT[i] = 240; }], ['Sharp eyed', (Z, i) => { Z.nat[i] = 0; }]];
    KINDS.mastermind = class extends Base {
      constructor(o) { super(o); this.pts = 90; this.open = new Set(['zombie']); this.mut = new Map(); this.std = true; }
      begin() { this.who = null; const L = mix(all()); if (L.length > 1 || G.NET.role !== 'server') this.boss(L[0]); if (L.length < 2) for (let k = 0; k < 2; k++) { const w = L[0] || H.home(0.3), q = H.spot(w.x, w.y, k ? 700 : 60, k ? 1300 : 300, {any: true}); const S = q && group({x: q[0], y: q[1], n: 3, way: 'mixed', hard: Math.min(2, this.hard), loot: 'rich', ally: true}); if (S) { this.men = this.men || []; this.men.push(S); for (const b of S.S.men) b.w.name = "Survivor"; } } this.say('Mastermind', this.men ? 'Six survivors. Do not let them hold out for five days.' : 'One of you is against the others. Hold out for five days.', 'mind'); }
      prey() { return this.men ? [...up(), ...this.men.flatMap(S => S.S.men.map(b => b.w).filter(alive))] : up(); } gone() { if (this.men) for (const S of this.men) S.gone(); }
      boss(w) { this.who = id(w); w.hid = true; G.put(w, {hid: 1, at: [w.x, w.y], fresh: 1}); D.tell(); }
      isBoss(w) { return this.who !== null && id(w) === this.who; }
      isOut(w) { return !alive(w) || this.isBoss(w); }
      step(dt) {
        const S = H.S; if (!S) return; this.pts = Math.min(999, this.pts + dt * (1.1 + 0.35 * S.day) * (0.8 + 0.2 * this.n) * [0.8, 1, 1.2, 1.45][this.hard]); if (this.phase === 'over') return; const P = this.prey(); if (this.who !== null && !all().some(w => this.isBoss(w))) { this.who = null; }
        if (S.day > 5) { this.phase = 'over'; D.finish(null, 'Five days', this.men ? 'They held out' : 'The players held out', w => !this.isBoss(w)); return; } if (!P.length && all().length && (this.deadT = (this.deadT || 0) + dt) > 3) { this.phase = 'over'; D.finish(null, 'Nobody is left', 'The Mastermind wins', w => this.isBoss(w)); } else if (P.length) this.deadT = 0;
        if (G.horde.calls.size && (this.kT = (this.kT || 0) - dt) <= 0) { this.kT = 5; for (const [k, c] of G.horde.calls) if (String(k).startsWith('mm') && c.till < G.horde.time + 8 && c.keep-- > 0) c.till = G.horde.time + 14; }
      }
      act(w, what, a, b, c) {
        if (!this.isBoss(w)) return; const Z = G.horde; if (what === 'unlock') { const q = UNIT[a]; if (q && !this.open.has(a) && this.pts >= q[1]) { this.pts -= q[1]; this.open.add(a); } } else if (what === 'spawn') { const q = UNIT[a], x = +b, y = +c; if (!q || !this.open.has(a) || this.pts < q[0] || !(x > 0 && y > 0)) return; if (this.prey().some(p => Math.hypot(p.x - x, p.y - y) < 330) || H.inWall(x, y)) return; const n = a === 'zombie' ? 3 : 1; if (this.pts < q[0]) return; this.pts -= q[0]; if (a === 'zombie' || a === 'armoured') { const f = Z.count; H.W.pack(x, y, n, ''); for (let i = f; i < Z.count; i++) { Z.nat[i] = 1; if (a === 'armoured') Z.arm[i] = 1; } } else H.W.pack(x, y, 1, a); }
        else if (what === 'order') { const L = new Set((a || []).slice(0, 300)), key = 'mm' + (this.ord = ((this.ord || 0) + 1) % 4); Z.calls.set(key, {x: +b, y: +c, till: Z.time + 14, keep: 9}); for (let i = 0; i < Z.count; i++) if (Z.alive[i] && L.has(Z.uid[i])) { Z.nat[i] = 1; Z.know[i] = 0; Z.callT[i] = 120; } }
        else if (what === 'mutate') { const L = new Set((a || []).slice(0, 40)); let n = 0; for (let i = 0; i < Z.count; i++) if (Z.alive[i] && L.has(Z.uid[i]) && !this.mut.has(Z.uid[i]) && this.pts >= 5) { const m = MUT[(R() * MUT.length) | 0]; m[1](Z, i); this.mut.set(Z.uid[i], m[0]); this.pts -= 5; n++; } void n; }
        else if (what === 'say') { const t = String(a || '').replace(/[<>]/g, '').trim().slice(0, 80); if (t && !(this.sayT > this.t)) { this.sayT = this.t + 12; this.say(t, '', 'voice'); } } D.tell(w);
      }
      state(w) {
        const S = H.S; if (!this.isBoss(w)) return {top: '', t: -1}; const Z = G.horde, U = [], V = [], P = this.prey(); for (let i = 0; i < Z.count; i++) if (Z.alive[i] && Z.team[i] === 1) U.push([Z.uid[i], Math.round(Z.x[i]), Math.round(Z.y[i]), Z.kind[i], this.mut.get(Z.uid[i]) ? 1 : 0]); for (const p of P) { const r = Math.min(300, (p.seen || 200) * 1.25), n = Z.query(p.x - r, p.y - r, p.x + r, p.y + r, this.buf || (this.buf = new Int32Array(4096))); for (let k = 0; k < n; k++) { const i = this.buf[k]; if (Z.alive[i] && Z.team[i] === 1 && Math.hypot(Z.x[i] - p.x, Z.y[i] - p.y) < r && G.openTo(Z.x[i], Z.y[i], p.x, p.y)) { V.push([Math.round(p.x), Math.round(p.y), p.name || 'Player']); break; } } }
        return {top: '', t: -1, rts: {pts: Math.floor(this.pts), units: U, seen: V, open: [...this.open], price: UNIT, day: S ? S.day : 1, left: P.length}};
      }
    };

    // ================================================================ running them
    let tellT = 0; D.stateFor = w => { const M = D.M; if (!M) return null; const s = M.state(w); return {k: D.kind, ph: M.phase, big: M.big, inf: M.flags.inf || 0, teams: M.side ? Object.fromEntries(all().map(q => [id(q), q.team])) : undefined, ...s}; };
    D.tell = one => { if (one) { G.tell(one, D.stateFor(one)); return; } tellT = 0.5; for (const w of all()) G.tell(w, D.stateFor(w)); };
    D.start = (kind, o = {}) => { const C = KINDS[kind]; if (!C) return false; D.stop(true); H.stop(); D.rules = G.rules(); D.kind = kind; D.M = new C(o); D.done = false; if (D.M.std) { G.standardWorld({...o, master: 1}); D.on = true; D.M.begin(); return true; } H.want = null; D.laying = true; try { G.run(D.M.map()); } finally { D.laying = false; } G.clearPeople(); G.run('sight ' + (/^(hatred|hide|cqb)/.test(kind) || +o.hard === 3 ? 'on' : 'off')); D.on = true; for (const w of all()) if (w.team) G.put(w, {team: 0}); D.M.laid(); for (const w of all()) D.M.come(w); D.tell(); return true; };
    D.stop = quiet => { if (D.M && D.M.gone) D.M.gone(); const was = D.on; if (D.rules) { G.rules(D.rules); D.rules = null; } D.on = false; D.M = null; D.kind = ''; D.done = false; if (was) for (const w of all()) { if (w.hid) w.hid = false; G.tell(w, null); if (!quiet) G.put(w, {team: 0, hid: 0}); } };
    /** it's over: won true or false, or null and a function that says it for each of them */
    D.put = (w, q) => G.put(w, q); D.finish = (won, title, text, mine) => { if (D.done) return; D.done = true; D.result = {won, title, text}; G.end(w => mine ? mine(w) : !!won, title, text, D.words); D.words = null; };
    D.step = dt => { if (!D.on) return; const M = D.M; M.t += dt; M.step(dt); if (!D.on) return; if ((tellT -= dt) <= 0) D.tell(); };
    D.act = (w, what, ...a) => { const M = D.M; if (!M || D.done) return; if (what === 'buy') M.buy(w, String(a[0])); else if (what === 'sell') M.sell(w, Array.isArray(a[0]) ? a[0] : []); else M.act(w, what, ...a); };
    D.isOut = w => D.M ? D.M.isOut(w) : !alive(w);
    D.come = w => { if (D.M) D.M.come(w); };
    D.G = G; for (const f of global.Games.MORE) f(D, KINDS, Base);
    return D;
  }
  global.Games = {create, KINDS, SHOP, MORE: []};
})(typeof window !== 'undefined' ? window : globalThis);
