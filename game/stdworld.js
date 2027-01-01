/*
 * stdworld.js — Standard mode in the real world: gives standard.js (the director) its hands and eyes. Run by whoever runs the world (alone, or the server).
 *   D = StdWorld.create(G)   G: the world (game.js: WORLD) and {squads, squadOf, bring, giant(kind, x, y), light(k), map(), wet(x, y), outdoors(x, y), roofed(x, y), near(x, y, r), changed(state), log(text), die(cause), masked(w), view: [w, h]}
 *   D.want = {hard}  // the next map that's laid out is for Standard      D.lay()  // just laid out: where everybody starts      D.begin()      D.step(dt)      D.on  D.S
 *   D.save() D.load(q)      D.calm() -> the ones who'd talk: [[person, what he wants for coming along], ...]      D.deal(...)
 */
(function (global) {
  'use strict';
  const T = 16, R = Math.random, pick = L => L[(R() * L.length) | 0], cl = (v, a, b) => v < a ? a : v > b ? b : v;
  /** what somebody has on him on an ordinary day */
  const DAY = {wear: ['hoodie', 'leather', 'lumber', 'tourist'], back: ['daypack', 'daypack', 'slingbag', 'drawbag', 'basket'], hand: ['bat', 'knife', 'hammer', 'pipe', 'crowbar', 'fryingpan', 'pan', 'cleaver', 'wrench'], eat: ['beans', 'soup', 'tuna', 'bread', 'chips', 'cookies', 'noodles', 'apple', 'banana', 'energybar'], drink: ['bottle', 'soda', 'juice'], odd: ['matches', 'tape', 'rope', 'cloth', 'scrap', 'nails', 'battery', 'pills', 'syringe', 'antiseptic', 'battery']};
  function kit(I) {
    const inv = new I.Inventory(), put = (k, n = 1) => { const d = I.DEFS[k]; if (d) inv.add(I.make(k, Math.min(n, d.stack || 1))); }, w = pick(DAY.wear); for (const p of ['head', 'torso', 'legs']) if (I.DEFS[w + '_' + p] && (p !== 'head' || R() < 0.5)) inv.wear[p] = I.make(w + '_' + p);
    inv.wear.back = I.make(pick(DAY.back)); const H = DAY.hand.filter(k => I.DEFS[k]); if (H.length) inv.hand = I.make(pick(H)); put('bandage', 2); { const l = I.make('flashlight'), b = I.make('battery'); b.charge = 0.45 + R() * 0.15; l.cell = b; l.lit = false; inv.add(l); } put('walkie'); for (let k = 0; k < 2; k++) put(pick(DAY.eat)); put(pick(DAY.drink)); put(pick(DAY.odd), 3); if (R() < 0.5) put(pick(DAY.odd), 2); inv.ver++; return inv;
  }
  // ---------------------------------------------------------------- what things are worth to somebody you trade with
  const WORTH = {gun: 60, mag: 9, ammo: 0.5, blade: 14, torso: 26, head: 14, legs: 14, back: 12, face: 8, bomb: 14, food: 6, drink: 6, bandage: 5, medkit: 26, syringe: 9, morphine: 14, bloodbag: 16, defib: 60, aed: 40, antibiotics: 18, antifungal: 14, walkie: 18, comms: 45, nightvision: 40, heatvision: 60, flashlight: 7, battery: 4, scrap: 1.5, other: 3};
  function worth(I, it, GN) {
    if (!it) return 0; const k = it.key, d = I.DEFS[k] || {}, n = it.n || 1; let v = WORTH[k]; if (v === undefined) { const g = GN && GN[k]; v = g ? (g.kind === 'sniper' || g.kind === 'lmg' ? 95 : /pistol|revolver/.test(g.kind || '') ? 34 : WORTH.gun) : /_torso$/.test(k) ? WORTH.torso : /_head$/.test(k) ? WORTH.head : /_legs$/.test(k) ? WORTH.legs : d.wear === 'back' || /pack$|bag$|duffel|basket|expedition/.test(k) ? WORTH.back : d.wear === 'face' ? WORTH.face : d.mag || /mag$|drum$|clip$/.test(k) ? WORTH.mag : /^ammo|^shell/.test(k) ? WORTH.ammo * (/^shell(he|stun|smoke|cluster|shrap|high|flare)/.test(k) ? 14 : 1) : d.melee || d.dmg ? WORTH.blade : d.nade || /grenade|smoke|flashbang|dynamite|molotov|incendiary|sporebomb|impact/.test(k) ? WORTH.bomb : d.food ? WORTH.food : d.water ? WORTH.drink : WORTH.other; }
    if (it.slots) for (const q of it.slots) if (q) v += worth(I, q, GN) / n; return v * n;
  }
  function create(G) {
    const I = G.Inv, D = {want: null, on: false, S: null, quads: [], calmNow: []}; let seq = 20, stepT = 0, gasT = 0, sweepT = 0;
    const alive = w => w && !(w.down && w.down.dead), people = () => D.eyes ? D.eyes() : G.folk.filter(w => !w.brain && !w.undead && !w.hid && alive(w) && (G.NET.role === 'server' ? w.nid && w !== G.ME : w === G.ME)), M = () => G.map(), PP = () => people().map(w => ({w, id: w.nid || w.id, x: w.x, y: w.y, hp: w.vit ? w.vit.hp : 100, hid: !!w.hid}));
    D.people = people; const inCore = (x, y, m = 0) => { const c = M().core; return !!c && x > c.x * T - m && y > c.y * T - m && x < (c.x + c.w) * T + m && y < (c.y + c.h) * T + m; }; D.inCore = inCore;
    /** may somebody turn up there without anybody seeing it? */
    const unseen = (x, y, far) => { for (const w of people()) { const dx = Math.abs(w.x - x), dy = Math.abs(w.y - y); if (dx < G.view[0] / 2 + 34 && dy < G.view[1] / 2 + 34) { if (far || dx + dy < 190 || G.openTo(w.x, w.y, x, y)) return false; } } return true; };
    function spot(x, y, r0, r1, o = {}) {
      const S = D.S, m = M(); for (let k = 0; k < 90; k++) { const a = R() * 6.283, r = r0 + (r1 - r0) * Math.sqrt(R()), px = x + Math.cos(a) * r, py = y + Math.sin(a) * r * 0.9, tx = Math.floor(px / T), ty = Math.floor(py / T); if (tx < 3 || ty < 3 || tx >= m.mw - 3 || ty >= m.mh - 3 || G.solidAt(tx, ty) || G.solidAt(tx + 1, ty) || G.solidAt(tx, ty + 1) || G.wet(px, py)) continue; if (o.core ? !inCore(px, py) || k < 50 && !G.roofed(px, py) : k < 60 && !G.outdoors(px, py)) continue; if (!o.any && (inCore(px, py, 30) || S && S.burn(px, py) > 0)) continue; if (!unseen(px, py, !o.any && k < 45)) continue; return [tx * T + 8, ty * T + 8]; }
      return null;
    }
    D.map = () => M(); D.spot = spot; D.unseen = unseen; D.tinker = (x, y) => { if (G.tinker) G.tinker(x, y); };
    let pop = null, popFor = null; const camp = global.Camp && global.Cine ? global.Camp.create(D, G, (...q) => squad(...q)) : null; D.camp = camp;
    /** the town's own dead (pop.js), made anew for every town */
    D.pop = () => { if (!global.Pop || !D.on || !D.S) return null; if (popFor !== M()) { popFor = M(); pop = global.Pop.create(D, G); } return pop; }; D.loud = (x, y, r) => { if (pop && D.on && popFor === M()) pop.loud(x, y, r); };
    /** nobody dead comes in there as long as it's held: [x0, y0, x1, y1] or null */
    D.held = () => D.on && D.S && D.S.stage === 'city' && D.S.guard.left > 0 && !D.S.master;
    /** every way into the building in the middle: [{x, y the doorway, ix, iy a place a few steps inside it, dx, dy the way in}]. Double doors are one, and so are the big gates */
    let gateFor = null, gateL = []; D.gates = () => {
      const m = M(), c = m.core; if (!c) return []; if (gateFor === m) return gateL; gateFor = m; const S = (x, y) => m.solid[y * m.mw + x], X0 = c.x - 3, Y0 = c.y - 3, W0 = c.w + 6, H0 = c.h + 6, far = new Uint8Array(W0 * H0), Q = [], go = (x, y) => { const i = x - X0, j = y - Y0; if (i < 0 || j < 0 || i >= W0 || j >= H0 || far[j * W0 + i] || S(x, y) || !G.outdoors(x * T + 8, y * T + 8)) return; far[j * W0 + i] = 1; Q.push(x, y); }, out = (x, y) => far[(y - Y0) * W0 + x - X0] === 1, inn = (x, y) => !S(x, y) && G.roofed(x * T + 8, y * T + 8), L = [];
      for (let i = 0; i < W0; i++) { go(X0 + i, Y0); go(X0 + i, Y0 + H0 - 1); } for (let j = 0; j < H0; j++) { go(X0, Y0 + j); go(X0 + W0 - 1, Y0 + j); } while (Q.length) { const y = Q.pop(), x = Q.pop(); go(x + 1, y); go(x - 1, y); go(x, y + 1); go(x, y - 1); }
      for (let y = c.y - 1; y <= c.y + c.h; y++) for (let x = c.x - 1; x <= c.x + c.w; x++) { const v = S(x, y); if (v === 1 || v === 2) continue; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (!out(x - dx, y - dy) || !inn(x + dx, y + dy) || v !== 3 && !inn(x, y)) continue; const q = L.find(g => g.dx === dx && g.dy === dy && Math.abs(g.tx - x) + Math.abs(g.ty - y) < 9 + g.n && (dx ? g.tx - x : g.ty - y) === 0); if (q) { q.n++; q.sx += x; q.sy += y; } else L.push({tx: x, ty: y, sx: x, sy: y, dx, dy, n: 1}); break; } }
      return gateL = L.map(g => { const x = Math.round(g.sx / g.n), y = Math.round(g.sy / g.n); let k = 1; while (k < 5 && !S(x + g.dx * (k + 1), y + g.dy * (k + 1))) k++; return {tx: x, ty: y, x: x * T + 8, y: y * T + 8, dx: g.dx, dy: g.dy, n: g.n, ix: (x + g.dx * k) * T + 8, iy: (y + g.dy * k) * T + 8}; });
    };
    D.within = (x, y) => inCore(x, y) && G.roofed(x, y); D.inWall = (x, y) => { const tx = Math.floor(x / T), ty = Math.floor(y / T), m = M(); return tx < 1 || ty < 1 || tx >= m.mw - 1 || ty >= m.mh - 1 || G.solidAt(tx, ty); };
    /** a free place close to (x, y) */
    D.around = (x, y, r) => { const L = G.placesAt(x, y, Math.max(4, r * r / 180)).filter(q => Math.hypot(q[0] - x, q[1] - y) < r); return L.length ? pick(L) : [x, y]; };
    // ------------------------------------------------------------ groups of people
    function squad(o) {
      let t = 0; for (let k = 0; k < 200; k++) { seq = seq >= 219 ? 20 : seq + 1; const q = G.squads.get(seq); if (!q || !q.men.length) { t = seq; break; } } if (!t || G.folk.filter(w => w.brain && alive(w)).length > (o.job ? 64 : o.gate ? 48 : 36) + (camp ? Math.min(20, camp.count()) : 0) * (o.job ? 0 : 1)) return null; const S = G.squadOf(t); S.clear(); S.own.fair = true; S.own.side = o.ally ? 'middle' : ''; S.own.peace = !!o.peace; S.level = o.hard || 0; S.way = o.way || 'mixed';
      const L = S.spawn(o.n, o.roles || null, [o.x, o.y], {x: o.x, y: o.y}); if (!L.length) return null; if (!o.gate && !o.ally && o.loot !== 'rich') { /* guns are rare: about half of a group out there has only something to hit with, and a few rounds to sell */ let gun = 0; for (const b of L) { const w = b.w, g = w.inv.hand && G.GN[w.inv.hand.key]; if (!g) continue; if (!gun && L.length > 1 || R() < 0.3) { gun++; continue; } const hit = pick(DAY.hand.concat('machete', 'spikedbat').filter(k => I.DEFS[k])); for (const c of w.inv.containers()) c.slots.forEach((it, i) => { if (it && (G.GN[it.key] || /mag$|drum$|clip$/.test(it.key))) c.slots[i] = null; }); w.inv.hand = I.make(hit); if (I.AMMO[g.cal]) w.inv.add(I.make(I.AMMO[g.cal], 8 + (R() * 14 | 0))); w.inv.ver++; } } for (const b of L) { b.w.poor = o.loot === 'poor'; if (o.gate && b.w.inv.hand && b.w.inv.hand.c !== undefined) { const k = pick(['ak47', 'm16', 'fal', 'bren2', 'aug', 'mp5']), g = G.GN[k], h = I.make(k); if (h.mag === null || h.mag === undefined) h.mag = I.make(g.mag); h.chamber = true; b.w.inv.hand = h; for (let q = 0; q < 4; q++) b.w.inv.add(I.make(g.mag)); if (I.AMMO[g.cal]) b.w.inv.add(I.make(I.AMMO[g.cal], 30)); b.w.inv.ver++; } if (o.loot === 'rich') { for (const p of ['head', 'torso', 'legs']) { const k = pick(['swat', 'heavy', 'gunner', 'riot', 'soft']) + '_' + p; if (I.DEFS[k] && R() < 0.75) { const was = b.w.inv.wear[p], n = I.make(k); if (was && was.slots && n.slots) was.slots.forEach((q, i) => { if (q && i < n.slots.length) n.slots[i] = q; else if (q) b.w.inv.add(q); }); b.w.inv.wear[p] = n; } } b.w.inv.ver++; } }
      if (o.post) S.post = o.post; else if (o.at) S.goto(o.at[0], o.at[1]); if (o.peace) for (const b of L) { b.w.price = Math.round((34 + R() * 44 + 20 * b.skill) / 5) * 5; b.w.name = 'Stranger'; }
      const L0 = L.length, up = () => S.men.filter(b => alive(b.w)), h = {S, team: t, get x() { const L = up(); return L.length ? L.reduce((a, b) => a + b.w.x, 0) / L.length : o.x; }, get y() { const L = up(); return L.length ? L.reduce((a, b) => a + b.w.y, 0) / L.length : o.y; }, count: () => up().length, alive: () => S.own.boss || S.men.length ? up().length > 0 : false, hired: () => !!S.own.boss, /** half of them gone, or all of them in a bad way */ hurt: () => { const L = up(); return L.length < L0 * 0.55 || L.length > 0 && L.reduce((a, b) => a + b.w.vit.hp, 0) / L.length < 48; }, home(x, y) { S.way = 'mixed'; S.know.clear(); S.goto(x, y); }, gone() { for (const b of S.men) if (!alive(b.w)) b.w.left = performance.now(); const dead = S.men.filter(b => !alive(b.w)); for (const b of dead) S.gone(b.w); S.clear(); }}; D.quads.push(h); return h;
    }
    const guardDepos = global.Depos ? global.Depos.create(D, G, squad, spot) : null; D.depoList = () => guardDepos ? guardDepos.list : []; D.depoStep = (dt, o) => { if (guardDepos) guardDepos(dt, {...o, P: people()}); };
    const W = {
      get mw() { return M().mw * T; }, get mh() { return M().mh * T; }, get core() { const c = M().core || {x: M().mw / 2 - 20, y: M().mh / 2 - 16, w: 40, h: 32}; return [c.x * T, c.y * T, (c.x + c.w) * T, (c.y + c.h) * T]; }, get big() { return cl(M().mw * M().mh / 134400, 0.6, 2.2); }, rnd: R, gates: () => D.gates(), within: (x, y) => D.within(x, y), call: (x, y, secs) => G.horde.calls.set('alarm', {x, y, till: G.horde.time + secs}), players: PP, light: (k, now) => G.light(k, now), natural: n => global.Pop ? 0 : G.natural(n), get town() { return !!global.Pop; }, zeds: () => { let n = 0; const H = G.horde; for (let i = 0; i < H.count; i++) if (H.alive[i] && H.team[i] === 1) n++; return n; },
      pack(x, y, n, k) { const H = G.horde; const top = D.S && D.S.z > 2 ? 620 : 480; if (H.count > top - 20) return 0; if (!k) return G.bring(Math.min(n, top - H.count), 1, [x, y], false); G.giant(k, x, y); return 1; }, spot, squad, near: P => { let n = 0; for (const p of P) n = Math.max(n, G.near(p.x, p.y, 150)); return n; },
      sweep, changed: q => G.changed(q), note: t => G.log && G.log(t),
    };
    D.W = W; D.sweepNow = () => sweep();
    /** who lies about for long, and the dead ones of a day of war: gone when nobody looks */
    function sweep() {
      const t = performance.now(), P = people(), far = w => P.every(p => Math.abs(p.x - w.x) > G.view[0] / 2 + 60 || Math.abs(p.y - w.y) > G.view[1] / 2 + 60);
      for (const w of G.folk.slice()) { if (!w.brain && !w.left || alive(w) || w.undead) continue; if (!w.left) w.left = t; if (w.poor && !w.bare) { w.bare = true; const b = w.brain; if (R() < 0.7) { if (b) b.gone = true; w.inv.clear ? w.inv.clear() : strip(w.inv); w.inv.ver++; } } const age = (t - w.left) / 1000; if (!w.lugged && age > (w.poor ? 45 : 260) && far(w)) G.removePerson(w); }
      D.quads = D.quads.filter(h => h.S.men.length); for (const h of D.quads) { const x = h.x, y = h.y; h.S.asleep = h.S.still || !P.some(p => Math.hypot(p.x - x, p.y - y) < 1150); }
    }
    function strip(inv) { inv.hand = null; inv.stow = null; for (let i = 0; i < inv.pockets.length; i++) inv.pockets[i] = null; if (inv.second) inv.second[0] = null; for (const p in inv.wear) { const it = inv.wear[p]; if (it && it.slots) for (let i = 0; i < it.slots.length; i++) it.slots[i] = null; } }
    // ------------------------------------------------------------ the start: a house somewhere, not too near the middle, all of you together in it
    /** a house to start in, about that far from the middle (0 the middle, 0.5 the edge) */
    D.home = f => { pickHome(f); const m = M(); return [m.spawn[0] * T + 8, m.spawn[1] * T + 8]; }; D.homeSpot = () => { const F = M().homeAt; if (!F || !F.length) return null; const f = pick(F); return [f[0] * T + 8, f[1] * T + 8]; };
    D.lay = () => {
      D.on = false; if (camp) camp.stop(); pop = popFor = null; D.S = null; D.quads = []; if (!D.want || M().kind !== 'city') { D.want = null; return false; } pickHome(0.33); if (G.NET.role === 'server') D.begin(); return true;          // (at once: everybody is told about it together with the new map)
    };
    function pickHome(far) {      const m = M(), c = m.core || {x: m.mw / 2, y: m.mh / 2, w: 0, h: 0}, cx = c.x + c.w / 2, cy = c.y + c.h / 2, L = [];
      for (const p of m.places || []) if (/^(house|apartments|cabin|cottage|shed)$/.test(p.key) && p.w * p.h > 60) { const d = Math.hypot(p.x + p.w / 2 - cx, p.y + p.h / 2 - cy) / Math.hypot(m.mw, m.mh); const F = []; for (let y = p.y + 1; y < p.y + p.h; y++) for (let x = p.x + 1; x < p.x + p.w - 1; x++) if (m.inner && m.inner[y * m.mw + x] && !G.solidAt(x, y)) F.push([x, y]); if (F.length > 14) L.push([Math.abs(d - far) + R() * 0.1, p, F]); }
      L.sort((a, b) => a[0] - b[0]); const q = L[(R() * Math.min(8, L.length)) | 0]; if (q) { const F = q[2], a = F[(R() * F.length) | 0]; m.spawn = [a[0], a[1]]; m.home = q[1]; m.homeAt = F.sort((u, v) => Math.hypot(u[0] - a[0], u[1] - a[1]) - Math.hypot(v[0] - a[0], v[1] - a[1])).slice(0, 26); }
    }
    /** where somebody comes in: at the start in the house, later near whoever is still alive */
    D.entry = () => { const m = M(), P = people(), S = D.S; if (S && (S.day > 1 || S.t > 240) && P.length) { const p = pick(P), q = spot(p.x, p.y, 40, 260, {any: true}); return q || [p.x, p.y]; } const F = m.homeAt; if (F && F.length) { const f = pick(F); return [f[0] * T + 8, f[1] * T + 8]; } return null; };
    D.begin = () => { const o = D.want || {}; D.want = null; D.S = new global.Standard(W, o); D.on = true; D.S.begin(); /* (the first of them ever takes a while: better now than in the middle of something) */ const c = M().spawn, h = squad({x: c[0] * T + 8, y: c[1] * T + 8, n: 3, way: 'mixed', loot: 'rich'}); if (h) { h.S.goto(c[0] * T + 200, c[1] * T); h.S.update(0.016); h.gone(); } return D.S; };
    D.stop = () => { D.on = false; if (camp) camp.stop(); pop = popFor = null; D.S = null; for (const h of D.quads) h.gone(); D.quads = []; G.changed(null); };
    D.step = dt => {
      if (!D.on) return; D.S.step(dt); { const q = D.pop(); if (q) q.step(dt, {day: D.S.day, n: D.S.H.n * D.S.z}); } if (camp) { const P = people(); if (P.length) camp(dt, {on: D.held(), near: Math.min(...P.map(p => D.S.dist(p.x, p.y))), alarm: D.S.alarm}); } if (D.S.stage === 'city') D.depoStep(dt, {hard: D.S.hard, day: D.S.day}); if ((stepT -= dt) <= 0) { stepT = 0.5; for (const [w] of D.calm()) { let g = null, d0 = 74; for (const p of people()) { const d = Math.hypot(p.x - w.x, p.y - w.y); if (d < d0) { d0 = d; g = p; } } w.brain.guest = g; } const C = D.calm().concat(D.mates()).map(q => q[0].nid === undefined ? q[0].id : q[0].nid), s = C.join(); if (s !== D.calmS) { D.calmS = s; D.S.changed(); } }
    };
    // ------------------------------------------------------------ strangers who'd rather talk
    D.calm = () => { const L = []; for (const h of D.quads) if (h.S.own.peace && !h.S.own.boss && !h.S.lead) for (const b of h.S.men) if (alive(b.w) && !b.w.down) L.push([b.w, b.w.price, h]); return L; };
    /** ... and the ones who go with somebody (price 0) */
    D.mates = () => { const L = []; for (const h of D.quads) if (h.S.own.boss) for (const b of h.S.men) if (alive(b.w)) L.push([b.w, 0, h]); return L; };
    D.goods = w => [...w.inv.all()].filter(it => it !== w.inv.wear.head && it !== w.inv.wear.torso && it !== w.inv.wear.legs && it !== w.inv.wear.back && !(it.slots && it.slots.some(Boolean)));
    D.worth = it => Math.max(1, Math.round(worth(I, it, G.GN)));
    /** he gives `want` (ids), you give things worth `paid`: true if he agrees, and it's done as far as he's concerned. hire: he comes along too */
    D.deal = (who, w, want, given, hire) => {
      const q = D.calm().find(c => c[0] === w); if (!q || Math.hypot(who.x - w.x, who.y - w.y) > 90) return null; const L = D.goods(w), get = want.map(id => L.find(it => it.id === id)); if (get.some(it => !it)) return null; const cost = get.reduce((a, it) => a + D.worth(it) * 1.25, 0) + (hire ? w.price : 0), pay = given.reduce((a, it) => a + D.worth(it), 0); if (pay + 0.5 < cost || !get.length && !hire) return null;
      for (const it of get) w.inv.lose(it); for (const it of given) w.inv.add(it); w.inv.ver++; if (hire) { const O = q[2].S.own; O.boss = who; O.peace = false; for (const b of q[2].S.men) { b.w.calm = false; b.w.side = 'hired'; } O.side = 'hired'; q[2].S.way = 'mixed'; } return get;
    };
    // ------------------------------------------------------------ kept with the world
    D.save = () => D.on ? {day: D.S.day, t: D.S.t, time: D.S.time, warDay: D.S.warDay, war: D.S.war, stage: D.S.stage, left: D.S.left, wave: D.S.wave, hard: D.S.hard, guard: D.S.guard.left, home: M().spawn} : null;
    D.load = q => { if (!q || M().kind !== 'city') return false; const S = D.S = new global.Standard(W, {hard: q.hard, warDay: q.warDay}); for (const k of ['day', 't', 'time', 'war', 'stage', 'left', 'wave']) S[k] = q[k]; S.guard.left = q.guard; if (S.stage === 'rest') S.stage2 = () => { S.stage = 'ready'; S.left = 150; S.changed(); }; if (q.home) M().spawn = q.home; S.light = global.Standard.lightAt(S.t); D.on = true; G.light(S.light, true); S.changed(); return true; };
    return D;
  }
  global.StdWorld = {create, kit, worth, DAY};
})(typeof window !== 'undefined' ? window : globalThis);
