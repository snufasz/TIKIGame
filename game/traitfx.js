/*
 * traitfx.js: what CHARACTERISTICS (traits.js) do in the game. game.js asks it for numbers (cv) and special things (cf) at the spots where they count; what takes time, happens now and then or concerns others is done here.
 *   const X = TraitFx.create(G)      G: what it needs from game.js      X.step(dt) every frame      X.cv(w) -> numbers of somebody, X.cf(w, 'thing') -> has he got that
 *   X.chips() -> [[item picture, how much of it is left 0..1], ...] what is running on you right now (shown beside your hand)
 * w.ch: somebody's build (traits.js). It comes over the network, so what he gives the others and how well he hides is worked out everywhere alike.
 */
(function (global) {
  'use strict';
  const T = global.Traits, NEAR = 130, ORDER = 96, TIME = {kill: 5, saved: 10, dosed: 15, reload: 4, swap: 4, hit: 4, fallen: 10};
  const NONE = {...T.BASE}, NOF = {};
  function create(G) {
    const ME = G.ME, t = {}, big = {}, X = {orders: [], ways: []}; let scan = 0, safe = 9, kills = 0, hpWas = 100, still = 0, heat = 0, heatT = 0, shield = 30, dodge = 0, stormT = 0, rageT = 0, combo = 0, comboT = 0, angryT = 0, goneT = 0, recent = [], hands = [], live = false, down = new Set(), fell = null, bonus = 0;
    const cv = X.cv = w => w && w.cvs || NONE, cf = X.cf = (w, k) => !!(w && (w.cfs || NOF)[k]), mates = w => G.folk().filter(q => q !== w && !q.brain && !q.hid && !(q.down && q.down.dead) && q.team === w.team);
    const close = (a, b, r) => Math.abs(a.x - b.x) < r && Math.hypot(a.x - b.x, a.y - b.y) < r, secs = () => performance.now() / 1000;
    /** how full the magazine in somebody's hand is */
    const full = w => { const it = w.inv.hand, K = it && G.gunOf(it); if (!K) return -1; if (it.mag) { const d = G.def(it.mag); return it.mag.rounds / Math.max(1, d && d.mag ? d.mag.size : 30); } return K.cap ? (it.rounds || 0) / K.cap : -1; };
    const has = (w, c) => { switch (c) {
      case 'kill': case 'saved': case 'dosed': case 'reload': case 'swap': case 'hit': return w === ME && t[c] > 0;
      case 'fallen': return t.fallen > 0 && !!fell && close(w, fell, 420); case 'built': return G.works().some(p => !p.stuff && !p.map && !p.D.prop && close(w, p, 72)); case 'still': return w === ME ? still > 1.1 : Math.hypot(w.vx || 0, w.vy || 0) < 5;
      case 'fullmag': return full(w) > 0.66; case 'lastmag': { const f = full(w); return f >= 0 && f <= 0.26; } case 'low': return w.vit.hp < 34; case 'full': return w.vit.hp >= 90; case 'night': return G.dark(); case 'day': return !G.dark(); case 'inside': return G.under(w); case 'light': return w.inv.armour() < 12; case 'heavy': return w.inv.armour() >= 30; case 'drunk': return w.booze > 0.05; case 'hidden': return !!w.shade; case 'running': return !!w.wasSprint;
      case 'fire': return w.fire > 0 || G.fireNear(w.x, w.y, 86); case 'safe': return safe > 8; case 'crowd': return G.around(w.x, w.y, 84) >= 4; case 'fed': return w.vit.food > 65 && w.vit.water > 65; case 'alone': return !mates(w).some(q => close(w, q, 260)); case 'mates': return mates(w).some(q => close(w, q, NEAR)); } return false; };
    /** what the others close to him give him: their paths, and orders that stand near him */
    function near(w) {
      const L = []; for (const q of G.folk()) if (q !== w && q.ch && !q.brain && q.team === w.team && !q.down && close(w, q, NEAR)) { const S = T.stats(q.ch, c => has(q, c)); for (const g of S.aura) L.push(g); }
      for (const o of X.orders) if (Math.hypot(o.x - w.x, o.y - w.y) < ORDER) { const q = G.byId(o.by); if (q && q.team !== w.team) continue; if (o.go) L.push({v: {speed: ['*', 1.12]}, f: []}); if (o.hold) L.push({v: {hurt: ['*', 0.85]}, f: []}); if (o.aim) L.push({v: {dmg: ['*', 1.15], blade: ['*', 1.15]}, f: []}); } return L;
    }
    function work() { for (const w of G.folk()) { if (w.brain) { w.cvs = w.cfs = null; continue; } const L = near(w); if (!w.ch && !L.length) { w.cvs = w.cfs = null; w.shade = false; continue; } const S = T.stats(w.ch || null, c => has(w, c), L); w.cvs = S.v; w.cfs = S.f; } ME.inv.load = cv(ME).carry; }
    // ------------------------------------------------------------ hiding
    X.reveal = w => { if (goneT > 0 && w === ME) return; w.shT = 0; w.shade = false; };
    function hide(w, dt) { if (!cf(w, 'hide') || w.down) { if (w.shade) w.shade = false; w.shT = 0; return; } if (w === ME && goneT > 0) { w.shade = true; w.shT = 9; return; } const loud = Math.hypot(w.vx || 0, w.vy || 0) > 92 || w.noiseT > performance.now() && !(cf(w, 'hideshot') && w.quietT > performance.now()) || w.talking || w === ME && t.hit > 3; if (loud) { w.shT = 0; w.shade = false; return; } w.shT = (w.shT || 0) + dt; w.shade = w.shT > (cf(w, 'hidefast') ? 1.4 : 2.8); }
    // ------------------------------------------------------------ every frame
    X.clear = () => { for (const k in t) delete t[k]; for (const k in big) delete big[k]; X.orders.length = X.ways.length = 0; shield = 30; heat = stormT = rageT = combo = angryT = goneT = 0; recent = []; hands = []; kills = ME.life.kills; hpWas = ME.vit.hp; down.clear(); fell = null; for (const w of G.folk()) { w.cvs = w.cfs = null; w.shade = false; } };
    X.step = dt => {
      const on = G.live(); if (on !== live) { live = on; X.clear(); if (!on) ME.inv.load = 1; } if (!on) return; for (const k in t) if ((t[k] -= dt) <= 0) delete t[k]; for (const k in big) if ((big[k] -= dt) <= 0) delete big[k]; still = Math.hypot(ME.vx, ME.vy) < 5 ? still + dt : 0; for (const k of ['stormT', 'rageT', 'goneT', 'comboT', 'dodge', 'heatT']) void k;
      stormT = Math.max(0, stormT - dt); rageT = Math.max(0, rageT - dt); goneT = Math.max(0, goneT - dt); dodge = Math.max(0, dodge - dt); if ((comboT -= dt) <= 0) combo = 0; heatT = Math.max(0, heatT - dt); if (heatT <= 0) heat = Math.max(0, heat - dt * 2);
      const gone = ME.down && ME.down.dead, hp = ME.vit.hp; if (hp < hpWas - 0.45 && !gone) { t.hit = TIME.hit; safe = 0; if (hp < 34 && cf(ME, 'vanish') && !big.vanish) { big.vanish = 90; goneT = 5; G.snd('sporedrift', {vol: 0.7, rate: 1.4}); G.puff(ME.x, ME.y); } } else if (ME.drain > 0) safe = 0; else safe += dt; hpWas = hp;
      if (ME.life.kills < kills) kills = ME.life.kills; while (kills < ME.life.kills) { kills++; killed(); }
      for (const w of G.folk()) { if (w.brain) continue; const d = !!w.down && !!w.down.dead; if (d && !down.has(w)) { down.add(w); if (w !== ME && w.team === ME.team) { t.fallen = TIME.fallen; fell = {x: w.x, y: w.y}; } } else if (!d) down.delete(w); hide(w, dt); }
      for (let i = X.orders.length - 1; i >= 0; i--) if ((X.orders[i].left -= dt) <= 0) X.orders.splice(i, 1); if ((scan -= dt) <= 0) { scan = 0.12; work(); }
      if (gone) return; const v = cv(ME); if (v.mend > 0 && hp < 100 && hp > 0) ME.vit.hp = hpWas = Math.min(100, hp + v.mend * dt); if (cf(ME, 'shield') && shield < 30 && safe > 12) { shield = 30; G.snd('guardup', {vol: 0.5, rate: 0.8}); }
      if (angryT > 0) { ME.vit.hp = hpWas = Math.max(1, ME.vit.hp); if ((angryT -= dt) <= 0) { angryT = 0; ME.vit.hp = hpWas = 0; } } if (cf(ME, 'stowload')) stow(dt); if (cf(ME, 'mendbuilt') || cf(ME, 'refill')) tend(dt);
    };
    // ------------------------------------------------------------ what happens when
    X.did = k => { if (live) t[k] = TIME[k]; }; X.on = k => t[k] > 0;
    /** something you killed: how it went is what the last blow said (X.by) */
    let by = {}; X.by = o => { by = {...o, at: secs()}; };
    function killed() {
      const b = secs() - (by.at || 0) < 0.4 ? by : {}, n = secs(); t.kill = TIME.kill; recent.push(n); recent = recent.filter(q => n - q < 6); if (cf(ME, 'storm') && recent.length >= 4 && !(stormT > 0)) { stormT = 5; recent = []; G.snd('guardup', {vol: 0.8, rate: 1.5}); } if (angryT > 0) { angryT = 0; ME.vit.hp = hpWas = 25; G.snd('dfgood', {vol: 0.5, rate: 0.7}); }
      if (b.hand) { hands.push(n); hands = hands.filter(q => n - q < 8); if (cf(ME, 'rampage') && hands.length >= 5 && !(rageT > 0)) { rageT = 8; hands = []; G.snd('guardup', {vol: 0.9, rate: 0.7}); } if (cf(ME, 'killheal')) heal(3); if (cf(ME, 'reaper')) { G.breath(); ME.shT = 9; ME.shade = true; } } if (b.knife && cf(ME, 'knifeheal')) heal(5); if (b.head && cf(ME, 'headback')) feed(3);
      if (cf(ME, 'ammofind') && Math.random() < 0.09) { const K = ME.inv.hand && G.gunOf(ME.inv.hand); if (K && K.ammo) G.gift(K.ammo, 8 + (Math.random() * 10 | 0)); }
      if (cf(ME, 'scav') && Math.random() < 0.06) { const good = cf(ME, 'lucky') && Math.random() < 0.5, L = good ? ['medkit', 'grenade', 'morphine', 'antibiotics', 'mag', 'repairkit', 'flashbang'] : ['bandage', 'energybar', 'bottle', 'battery', 'scrap', 'cloth', 'ammo', 'beans', 'nails']; let k = L[(Math.random() * L.length) | 0]; const K = ME.inv.hand && G.gunOf(ME.inv.hand); if (k === 'mag') k = K && K.mag || 'medkit'; if (k === 'ammo') k = K && K.ammo || 'ammo9'; G.gift(k, k.startsWith('ammo') || k === 'shells12' ? 10 : k === 'nails' ? 12 : 1); }
    }
    const heal = n => { if (ME.vit.hp > 0) { ME.vit.hp = hpWas = Math.min(100, ME.vit.hp + n); G.fx('heal', ME.x, ME.y, {z: 12}); } }; X.heal = heal;
    /** rounds back into the gun in your hand */
    function feed(n) { const it = ME.inv.hand; if (!it) return; if (it.mag) { const d = G.def(it.mag); it.mag.rounds = Math.min(d.mag ? d.mag.size : 30, it.mag.rounds + n); } else if (it.rounds !== undefined) it.rounds = Math.min((G.gunOf(it) || {}).cap || 6, it.rounds + n); ME.inv.ver++; }
    /** the guns put away load themselves */
    let stowT = 0; function stow(dt) { if ((stowT += dt) < 1) return; stowT = 0; for (const it of ME.inv.second) { const K = it && G.gunOf(it); if (!K) { if (it) it.stowT = 0; continue; } it.stowT = (it.stowT || 0) + 1; if (it.stowT < 5) continue; it.stowT = 0; if (K.mag) { const m = ME.inv.mags(K.mag).filter(q => q.it.rounds > (it.mag ? it.mag.rounds : 0))[0]; if (m) { const was = it.mag || null; it.mag = ME.inv.get(m.p); ME.inv._put(m.p, was); ME.inv.ver++; G.snd('uiplace', {vol: 0.5}); } } else if (K.cap && (it.rounds || 0) < K.cap && ME.inv.count(K.ammo) > 0) { const n = Math.min(K.cap - (it.rounds || 0), ME.inv.count(K.ammo)); ME.inv.spend(K.ammo, n); it.rounds = (it.rounds || 0) + n; ME.inv.ver++; G.snd('shotgunshellin', {vol: 0.5}); } } }
    /** what you built looks after itself */
    let tendT = 0; function tend(dt) { if ((tendT += dt) < 4) return; tendT = 0; for (const p of G.works()) if (p.mine && !p.dead) { const a = p.hp, b = p.left, c = p.st; if (cf(ME, 'mendbuilt') && p.hp < p.max && p.hp < 9000) p.hp = Math.min(p.max, p.hp + p.max * 0.03); if (cf(ME, 'refill') && p.D.left) { const was = p.left; p.left = Math.min(p.D.left * (p.big || 1), (p.left || 0) + Math.max(1, p.D.left * 0.06)); if (p.st === 'flat' || p.st === 'empty') p.st = 'set'; if (Math.ceil(was) === Math.ceil(p.left)) void 0; } if (a !== p.hp || b !== p.left || c !== p.st) G.workTold(p); } }
    // ------------------------------------------------------------ numbers for game.js
    /** a gun as it shoots now: more in it if he is good at it. Called once for every shot of yours */
    X.gun = (w, G0, it) => { const v = cv(w); if (w !== ME) return v.dmg === 1 && v.head === 1 ? G0 : {...G0, damage: G0.damage * v.dmg, head: G0.head * v.head}; let d = v.dmg; if (cf(w, 'own') && it && it.made) d *= 1.2; if (cf(w, 'heat')) { heat = Math.min(5, heat + Math.min(0.5, 60 / (G0.rpm || 300) * 1.4)); heatT = 0.7; d *= 1 + 0.35 * heat / 5; } return {...G0, damage: G0.damage * d, head: G0.head * v.head, pierce: G0.pierce + (cf(w, 'pierce') ? 1 : 0)}; };
    /** after a shot: does it cost a round */ X.free = () => stormT > 0;
    X.pointBlank = d => d < 74 && cf(ME, 'close') ? 1.25 : d > 190 && cf(ME, 'farshot') ? 1.2 : 1;
    /** by hand */ X.might = w => { let k = cv(w).blade; if (w !== ME) return k; if (cf(w, 'combo')) k *= 1 + 0.06 * Math.min(5, combo); return k; }; X.handHit = () => { if (live) { combo++; comboT = 3; } };
    X.swing = w => cv(w).swing * (w === ME && rageT > 0 ? 1.35 : 1); X.breath = w => w === ME && rageT > 0 ? 0 : 1 / cv(w).stam;
    /** a blow or a bullet is about to land on you: true if it does nothing */
    X.slips = () => { if (!live || !cf(ME, 'dodge') || dodge > 0) return false; dodge = 12; G.snd('throwit', {vol: 0.8, rate: 1.5}); G.fx('skid', ME.x, ME.y, {count: [4, 7], dir: Math.random() * 6.28}); return true; };
    /** health lost in this frame (d) by you: how much of it counts */
    X.take = (w, d) => { let k = cv(w).hurt; if (w === ME && cf(w, 'shield') && shield > 0 && d * k > 0.4) { const s = Math.min(shield, d * k); shield -= s; k = Math.max(0, (d * k - s) / d); if (shield <= 0) G.snd('blockhit', {vol: 0.8, rate: 0.7}); } return k; };
    /** he would die now: true if he doesn't (ME only) */
    X.notYet = () => {
      if (!live) return false; const up = (hp, k, secs1) => { ME.vit.hp = hpWas = hp; big[k] = secs1; G.close(ME); G.snd('dfbeat', {vol: 1}); G.fx('heal', ME.x, ME.y, {z: 12}); ME.safeT = Math.max(ME.safeT || 0, 1.5); return true; };
      if (angryT > 0) { ME.vit.hp = hpWas = 1; return true; } if (cf(ME, 'angry') && !big.angry) { angryT = 6; big.angry = 180; ME.vit.hp = hpWas = 1; G.snd('dfcharge', {vol: 0.8, rate: 0.7}); return true; }
      if (cf(ME, 'lifeline') && !big.lifeline) return up(12, 'lifeline', 240); if (cf(ME, 'second') && !big.second) { G.jolt(); return up(40, 'second', 360); } return false;
    };
    /** medicine in these hands, for that person: the same thing with other numbers */
    X.med = (d, who) => { const v = cv(ME), me = who === ME, k = me ? v.heal : v.healO; if (!live || !d || !/^(Medical)$/.test(d.cat || '') && !d.mix && !d.revive) return d; const q = {...d, eff: {...d.eff}}; if (k !== 1) { for (const n of ['hp', 'regen']) if (q.eff[n] > 0) q.eff[n] = Math.round(q.eff[n] * k); if (d.fix && d.fix.parts) q.fix = {...d.fix, parts: d.fix.parts * k}; } if (d.revive && cf(ME, 'goodback')) q.back = Math.max(70, d.back || 30); return q; };
    /** it has been used: what that sets off. true: it isn't used up */
    X.used = (d, who) => { if (!live || !d || d.cat !== 'Medical') return false; if (d.revive) return false; if (who === ME) t.dosed = TIME.dosed; else if (cf(ME, 'shared') && d.eff) heal(((d.eff.hp || 0) + (d.eff.regen || 0) + (d.fix && d.fix.bleed ? 8 : 0)) * 0.5); return cf(ME, 'thrift') && Math.random() < 1 / 3; };
    /** steps and sight: how far away they notice somebody */
    X.noise = w => cv(w).noise; X.seen = (w, r) => w.shade ? Math.min(30, r * 0.3) : r * cv(w).seen;
    // ------------------------------------------------------------ orders and waypoints of a commander
    X.KINDS = {go: ['GO HERE', '#ffffff'], hold: ['HOLD THIS', '#6ab0ff'], attack: ['ATTACK', '#ff5a3c'], danger: ['DANGER', '#ffd24a'], supply: ['SUPPLIES', '#7ad8b0'], mortar: ['MORTAR', '#ff7a1e']};
    X.canOrder = () => live && cf(ME, 'order') && !ME.down; X.orderKinds = () => ['go', 'hold', 'attack', 'danger', ...(cf(ME, 'supply') ? ['supply'] : []), ...(cf(ME, 'mortar') ? ['mortar'] : [])]; X.wait = k => big[k] || 0;
    X.order = (k, x, y) => { if (!X.canOrder() || !X.KINDS[k]) return false; if ((k === 'supply' || k === 'mortar') && big[k] > 0) { G.snd('uideny'); return false; } const two = cf(ME, 'orders2'), o = {k, x: Math.round(x), y: Math.round(y), by: G.id(), n: ME.name || '', left: two ? 90 : 45, hold: cf(ME, 'ohold') ? 1 : 0, aim: cf(ME, 'oaim') ? 1 : 0, go: cf(ME, 'ogo') ? 1 : 0, two: two ? 1 : 0}; X.heard(o); G.tell('od', o); if (k === 'supply') { big.supply = 360; G.supplies(o.x, o.y); } if (k === 'mortar') { big.mortar = 300; G.mortar(o.x, o.y); } return true; };
    X.heard = o => { if (!o || !X.KINDS[o.k] || !Number.isFinite(o.x) || !Number.isFinite(o.y)) return; const L = X.orders.filter(q => q.by === o.by), most = o.two ? 2 : 1; while (L.length >= most) { const q = L.shift(); X.orders.splice(X.orders.indexOf(q), 1); } X.orders.push({...o, left: Math.min(90, +o.left || 45), at: secs()}); G.snd('guardup', {vol: 0.7, rate: o.k === 'danger' || o.k === 'attack' ? 1.25 : 1}); };
    /** the waypoints he put on his own map, for everybody else. said: what was sent last */
    let said = '[]', wayT = 0; X.share = (ways, dt) => { if ((wayT -= dt) > 0) return; wayT = 1; if ((X.again = (X.again || 0) + 1) > 20) { X.again = 0; said = '-'; } const L = live && cf(ME, 'mates') ? ways.slice(-12).map(w => [Math.round(w.x * 10) / 10, Math.round(w.y * 10) / 10, w.k, String(w.name || '').slice(0, 24), w.c]) : [], s = JSON.stringify(L); if (s === said || s === '[]' && said === '-') { if (said === '-') said = s; return; } said = s; G.tell('cw', G.id(), L); };
    X.waysFrom = (id, L) => { X.ways = X.ways.filter(w => w.by !== id); const q = G.byId(id); for (const w of Array.isArray(L) ? L.slice(0, 12) : []) if (Number.isFinite(w[0]) && Number.isFinite(w[1])) X.ways.push({x: w[0], y: w[1], k: String(w[2]), name: String(w[3] || '').slice(0, 24), c: /^#[0-9a-f]{6}$/i.test(w[4]) ? w[4] : '#1f5fa8', by: id, from: q ? q.name : '', follow: true, guest: true}); };
    /** who and what you can see on the map: [x, y, colour, name, size] */
    X.onMap = () => { if (!live) return []; const L = []; if (cf(ME, 'mates')) for (const w of mates(ME)) if (cf(ME, 'farmap') || close(w, ME, 3200)) L.push([w.x, w.y, '#1c6a9c', w.name || '', 6]); if (cf(ME, 'spot')) for (const q of G.special(1600)) L.push([q[0], q[1], '#b3261e', '', 4]); if (cf(ME, 'ears')) for (const w of G.folk()) if (w.brain || w.net && w.net.foe) if (close(w, ME, 1280)) L.push([w.x, w.y, '#c06a00', '', 4]); return L; };
    /** hurt teammates: [who, how much health] */
    X.vitals = () => live && cf(ME, 'vitals') ? mates(ME).concat(G.folk().filter(w => w !== ME && !w.brain && w.team === ME.team && w.down && w.down.dead)) : []; X.far = () => cf(ME, 'farvitals');
    // ------------------------------------------------------------ things you start with, points for playing
    X.gear = inv => { const give = (k, n) => G.put(inv, k, n); if (cf(ME, 'pistol') || ME.ch && ME.ch.a === 'militant') { give('g17', 1); give('g17mag', 1); } if (ME.ch && ME.ch.a === 'engineer') { give('kit_bench', 1); give('buildhammer', 1); } };
    const ICON = {kill: null, saved: null, dosed: null, reload: null, swap: null, hit: null, fallen: null}; void ICON;
    X.colour = () => ME.ch ? T.BY[ME.ch.a].c : '#f2b33d';
    X.chips = () => { if (!live || !ME.ch) return []; const L = [], n = T.all(ME.ch); if (ME.shade) L.push(['ghost.clock', goneT > 0 ? goneT / 5 : 1]); const ids = ME.ch.n.map(id => T.NODE[id]); for (const q of ids) { const g = q.fx.find(z => z.when && TIME[z.when]); if (g && t[g.when] > 0) L.push([q.icon, t[g.when] / TIME[g.when]]); } if (stormT > 0) L.push(['gun.bolt', stormT / 5]); if (rageT > 0) L.push(['rage.star', rageT / 8]); if (angryT > 0) L.push(['heart.bolt', angryT / 6]); if (cf(ME, 'shield') && shield > 0) L.push(['shield.plus', shield / 30]); if (combo > 1 && cf(ME, 'combo')) L.push(['fist.clock', comboT / 3]); if (heat > 1.2 && cf(ME, 'heat')) L.push(['gun.flame', heat / 5]); const N = ME.nade; if (N && N.ready && cf(ME, 'cook') && !N.K.lit && N.K.fuse > 0) L.unshift([N.it.key, Math.max(0, N.fuse / N.K.fuse)]); void n; return L.slice(0, 8); };
    X.state = () => ({t, big, shield, heat, stormT, rageT, combo, angryT, goneT, safe, still}); X.live = () => live; void bonus; return X;
  }
  global.TraitFx = {create, NEAR, ORDER, TIME};
})(typeof window !== 'undefined' ? window : globalThis);
