/*
 * squad.js — how enemy survivors think. Their bodies are ordinary people (game.js, "everybody"): this file only decides
 * where each one walks, where they look and which buttons they press, so they live by the rules you do.
 *
 * The squad (one side, however many there are) shares what it sees after a short delay and splits the work the way real
 * fire teams do: a base of fire pins you from cover, an assault element works round the side under that fire, and somebody
 * watches the way out. What a person is given to do depends on the weapon in their hands right now, then on their role.
 *   duty: 'base' hold cover and shoot | 'flank' round your side | 'rush' close in | 'watch' cover a door you could leave by |
 *         'fort' hold a building: a window or a door each, doors shut and locked |
 *         (b.run: too many of the dead: away from them, get their breath, patch up, load, come back)
 *         'guard' the spot that's theirs: a place each round it, looking outwards |
 *         'heal' out of sight and patch up | 'rescue' drag a fallen friend into cover, bring him round | 'finish' | 'loot' | 'search'
 * The squad has one morale between them (morale(): 0..1, 0.55 is neither here nor there). It never tells anybody how to fight, only what they're out to do: high, more of them come round your side and they come looking for you;
 *  low, they'd rather dig in, further off, and wait for you; at the bottom they pull back and hold a house, or cover well away from you, till they have found their feet again. The harder the level, the higher it is and the less bad news does to it
 * The lot of them have a WAY of their own (S.way, rolled when the first of them come; the console: enemies attack|mixed|defend|any):
 *  attack: they come for you, most of them at once, and keep coming | mixed: some hold you down while others come round
 *  defend: they've a spot (S.post) and stay about it, out of a house if there's one; pushed out they fall back, get their breath and take it again
 * Every one also has a style of their own (nerve, aggression, patience, skill, burst length ...), rolled once.
 *
 *   const S = Squad.create(C);  S.spawn(n);  S.update(dt);  S.level = 0..2 (easy, normal, hard)
 * Nobody says anything and nothing on screen gives their plans away: that is how the user wants it.
 */
(function (global) {
  'use strict';
  let HOMES = {key: null, doors: null, L: null};               // the buildings of the map: worked out once, every team gets a copy
  const R = Math.random, TAU = Math.PI * 2, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => v < a ? a : v > b ? b : v, rnd = (a, b) => a + R() * (b - a), pick = L => L[(R() * L.length) | 0];
  // how a kind of weapon wants to be fought with: distances in px (16 = 1 m), burst = rounds, pause between bursts
  const FIT = {
    shotgun: {near: 40, best: 72, far: 115, burst: [1, 2], pause: [0.25, 0.6], push: 1, sup: 0.1, ads: 999},
    smg: {near: 62, best: 108, far: 175, burst: [4, 9], pause: [0.2, 0.55], push: 0.75, sup: 0.5, ads: 95},
    pistol: {near: 62, best: 104, far: 160, burst: [1, 3], pause: [0.2, 0.5], push: 0.4, sup: 0.15, ads: 60},
    rifle: {near: 85, best: 155, far: 240, burst: [2, 5], pause: [0.25, 0.7], push: 0.4, sup: 1, ads: 70},
    sniper: {near: 110, best: 235, far: 330, burst: [1, 1], pause: [0.3, 0.9], push: 0, sup: 0.15, ads: 0},
    launcher: {near: 95, best: 170, far: 290, burst: [1, 2], pause: [1.2, 2.6], push: 0, sup: 0.4, ads: 90},
    melee: {near: 0, best: 14, far: 40, burst: [1, 1], pause: [0, 0], push: 1.2, sup: 0, ads: 999},
  };
  const ROLES = {
    point: {camp: 0.12, blade: 0.35, guns: ['benelli', 'mossberg', 'remington', 'aa12', 'vector', 'mp5', 'mac10'], side: ['g17', 'machete', 'knife'], wear: ['heavy', 'riot', 'carrier', 'swat', 'swat'], bag: ['flashbang', 'smoke', 'molotov'], aggr: 0.25},
    rifle: {camp: 0.4, blade: 0.15, guns: ['ak47', 'm16', 'aug', 'bren2', 'fal', 'garand'], side: ['beretta', 'knife', 'hammer'], wear: ['carrier', 'flak', 'soft', 'recon', 'desert', 'desert', 'hoodie'], bag: ['grenade', 'smoke'], aggr: 0},
    support: {camp: 0.6, blade: 0.08, guns: ['ak47', 'thompson', 'fal', 'bren2', 'uzi'], side: ['colt', 'machete'], wear: ['heavy', 'flak', 'gunner', 'gunner', 'gunner'], bag: ['smoke'], mags: 5, aggr: -0.15},
    marksman: {camp: 0.75, blade: 0.08, guns: ['svd', 'm24', 'dsr1', 'svd', 'garand', 'awm'], side: ['g17', 'uzi', 'knife'], wear: ['rig', 'soft', 'ghillie', 'ghillie', 'ghillie', 'recon', 'recon'], bag: ['smoke'], aggr: -0.3},
    medic: {camp: 0.5, blade: 0.08, guns: ['mp5', 'uzi', 'm16', 'benelli'], side: ['beretta', 'knife'], wear: ['soft', 'rig', 'medic', 'medic', 'medic'], bag: ['smoke', 'smoke'], med: true, aggr: -0.15},
    demo: {camp: 0.25, blade: 0.2, guns: ['uzi', 'doublebarrel', 'thompson', 'mac10', 'remington'], side: ['deagle', 'hammer'], wear: ['flak', 'scrap', 'eod', 'hazmat', 'hazmat'], bag: ['grenade', 'impact', 'dynamite', 'molotov', 'incendiary', 'sporebomb'], lob: 0.3, aggr: 0.1},
    brute: {camp: 0, blade: 1, melee: ['machete', 'katana', 'fireaxe', 'sledgehammer', 'spikedbat', 'bat', 'spear', 'riotshield', 'hammer'], side: ['colt', 'magnum', 'machete'], wear: ['riot', 'sports', 'scrap', 'bamboo', 'leather', 'leather', 'lumber', 'lumber', 'jugg'], bag: ['smoke', 'impact', 'molotov'], aggr: 0.4},
  };
  const BLADES = ['machete', 'machete', 'knife', 'hammer', 'bat', 'spikedbat', 'katana', 'fireaxe', 'spear'];      // what the others carry on their back
  const HALF = ['tikiclub', 'tikiclub', 'rebarspear', 'cleaverpole', 'sharpshovel', 'nailplank', 'pipeclub', 'chainflail', 'sawaxe', 'spear', 'machete', 'fireaxe', 'sledgehammer', 'spikedbat'];      // what the half infected fight with
  // some of them made what they carry themselves
  const HOME = {point: ['pipepump', 'slamshotgun', 'drumshotgun', 'blunderbuss', 'triplebarrel'], rifle: ['scrapcarbine', 'plankrifle', 'patchwork', 'leverrifle', 'crossbow'], support: ['patchwork', 'stovepipe', 'scrapsmg'], marksman: ['longpipe', 'plankrifle', 'giantkiller', 'piperifle'], medic: ['scrapsmg', 'stovepipe', 'tinrevolver'], demo: ['rattler', 'twinpistol', 'nailgun', 'slampistol'], brute: ['pipeclub', 'nailplank', 'scrapmachete', 'sawaxe', 'rebarspear', 'chainflail', 'brickmaul', 'tikiclub', 'sharpshovel', 'cleaverpole']}, HOMEWEAR = ['tyre', 'road', 'tins', 'bone', 'mail', 'welded', 'quilt', 'card'], HOMEBAG = [['strips', 6], ['casings', 15], ['copper', 3], ['leather', 2], ['glassbits', 3], ['spring', 2], ['powder', 1], ['herbs', 4], ['screws', 10], ['repairkit', 1], ['moonshine', 1], ['redrush', 1], ['stonejaw', 1], ['hawkeye', 1], ['poultice', 1]];
  const ORDER = ['rifle', 'point', 'support', 'medic', 'marksman', 'demo', 'brute'];
  // heart: how high their morale is to begin with, thin: how much of any bad news gets through to it
  // levels: reaction, aim error, how fast it settles, turn speed, how often they use what they know; sharp: how many at a time really aim at the same person
  const LEVELS = [{name: 'Easy', react: 1.8, err: 2, settle: 0.6, turn: 0.75, wit: 0.55, burst: 0.8, sharp: 1, heart: 0.45, thin: 1.15}, {name: 'Normal', react: 1.2, err: 1.3, settle: 1, turn: 1, wit: 0.85, burst: 1, sharp: 2, heart: 0.53, thin: 0.8}, {name: 'Hard', react: 0.7, err: 0.8, settle: 1.5, turn: 1.35, wit: 1, burst: 1.15, sharp: 3, heart: 0.62, thin: 0.5}];

  function create(C) {
    const T = C.tile, men = [], know = new Map(), ev = {contact: -99, lost: -99, cover: -99, boom: -99, plan: 0, morale: 0.55, band: '', jolt: 0, zPeak: 0, wild: 0};
    const EVEN = 0.55, far1 = () => 1 + (EVEN - ev.morale) * 0.7;          // (how far off they like to be, against what the weapon would have them do)
    const MINE = C.team === undefined ? 2 : C.team;            // whose side they're on: a number. Anybody with another number is fair game
    let bent = 'mixed', wish = '', post = null, retake = 0;          // (their way of going about it, the one asked for, the spot they hold, taking it back until)
    const WAY = {attack: {aggr: 0.24, nerve: 0.14}, mixed: {aggr: 0.05, nerve: 0}, defend: {aggr: -0.14, nerve: 0.08}}, holds = () => bent === 'defend' && post && now > retake;
    let now = 0, level = 1, planT = 0, budget = 0, spent = 0, vis = null, visN = 0, dens = null, densT = 0, seq = 0, lead = null;
    const hits = new WeakMap(), hitAt = new WeakMap(), nogo = new Map(), barred = (tx, ty) => nogo.size > 0 && nogo.get(idx(tx, ty)) > now;      // places nobody could find a way to
    const V = {x: -1, y: -1, t: -99};                          // where the sight map below was made from
    const Lv = () => LEVELS[level], dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), dead = w => !!(w.down && w.down.dead), out = w => !!w.down;
    const G = w => C.gunOf(w.inv.hand), W = w => C.meleeOf(w.inv.hand), fitOf = w => { const g = G(w); return g ? FIT[g.kind] || FIT.rifle : W(w) ? FIT.melee : FIT.pistol; };

    // ------------------------------------------------------------ the map as they see it
    const idx = (tx, ty) => ty * C.mw + tx, tileOf = v => Math.floor(v / T), mid = t => t * T + T / 2;
    const free = (tx, ty) => { const v = C.at(tx, ty); return v === 0 || v === 3; };                  // (a shut door can be opened)
    const see = (x0, y0, x1, y1, far) => C.open(x0, y0, x1, y1) && !smokeBetween(x0, y0, x1, y1, far);
    function smokeBetween(x0, y0, x1, y1, far = 26) { if (!C.clouds().length) return false; const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 14); for (let k = 0; k <= n; k++) if (C.hidden(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n)) return d > far; return false; }
    /** every tile that can be seen from (x, y), by casting shadows outwards: used to know what's cover and what's in the open */
    function look(x, y) {
      const n = C.mw * C.mh; if (!vis || vis.length !== n) { vis = new Uint32Array(n); visN = 0; } visN++; V.x = x; V.y = y; V.t = now; const ox = tileOf(x), oy = tileOf(y), RR = 24;
      const wall = (tx, ty) => { const v = C.at(tx, ty); return v === 1 || v === 3; }; vis[idx(ox, oy)] = visN;
      const cast = (row, a, b, xx, xy, yx, yy) => {
        if (a < b) return; let na = a;
        for (let i = row; i <= RR; i++) {
          let blocked = false;
          for (let dx = -i, dy = -i; dx <= 0; dx++) {
            const X = ox + dx * xx + dy * xy, Y = oy + dx * yx + dy * yy, l = (dx - 0.5) / (dy + 0.5), r = (dx + 0.5) / (dy - 0.5); if (a < r) continue; if (b > l) break;
            if (X >= 0 && Y >= 0 && X < C.mw && Y < C.mh) vis[idx(X, Y)] = visN;
            if (blocked) { if (wall(X, Y)) { na = r; continue; } blocked = false; a = na; } else if (wall(X, Y) && i < RR) { blocked = true; cast(i + 1, a, l, xx, xy, yx, yy); na = r; }
          }
          if (blocked) return;
        }
      };
      for (const m of [[1, 0, 0, 1], [0, 1, 1, 0], [0, -1, 1, 0], [-1, 0, 0, 1], [-1, 0, 0, -1], [0, -1, -1, 0], [0, 1, -1, 0], [1, 0, 0, -1]]) cast(1, 1, 0, ...m);
    }
    // ---- the dark. Under BLACK nobody can make a person out unless they're within arm's reach; above it, the lighter the further and the better they shoot
    const BLACK = 0.07, GLOOM = 0.13, KEEP = 130; let mk = null, mkT = null, mkN = 0, mkAt = -9;
    /** how far a person can be made out in that light (1 = as by day) */
    const sight = v => v < BLACK ? 0.06 : 0.1 + 0.9 * Math.pow(clamp((v - BLACK) / 0.43, 0, 1), 0.8);
    /** is who they're after somewhere they can't be seen? */
    const hiding = K => !!K && C.dark() && !dead(K.w) && C.litOn(K.w) < GLOOM;
    /** ground they won't set foot on: dark, and the one they're after is somewhere in there */
    function murk(tx, ty) {
      if (!ev.murk || !lead) return false; if (Math.hypot(mid(tx) - lead.x, mid(ty) - lead.y) > KEEP) return false;
      const n = C.mw * C.mh; if (!mk || mk.length !== n) { mk = new Uint8Array(n); mkT = new Uint32Array(n); } if (now - mkAt > 0.8) { mkAt = now; mkN++; } const q = idx(tx, ty); if (mkT[q] !== mkN) { mkT[q] = mkN; mk[q] = C.lit(mid(tx), mid(ty)) < GLOOM ? 1 : 0; } return mk[q] === 1;
    }
    const seen = (tx, ty) => vis !== null && vis[idx(tx, ty)] === visN;
    function crowd() { const n = C.mw * C.mh; if (!dens || dens.length !== n) dens = new Uint8Array(n); else dens.fill(0); const H = C.horde; for (let i = 0; i < H.count; i++) if (H.alive[i]) { const c = idx(tileOf(H.x[i]), tileOf(H.y[i])); if (c >= 0 && c < n && dens[c] < 250) dens[c]++; } }

    // ------------------------------------------------------------ finding the way (A*, over open tiles)
    let gS, from, st, stN = 0, heapK = [], heapV = [];
    const push = (k, v) => { let i = heapK.length; heapK.push(k); heapV.push(v); while (i) { const p = (i - 1) >> 1; if (heapK[p] <= k) break; heapK[i] = heapK[p]; heapV[i] = heapV[p]; i = p; } heapK[i] = k; heapV[i] = v; };
    const pop = () => { const r = heapV[0], k = heapK.pop(), v = heapV.pop(), n = heapK.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && heapK[c + 1] < heapK[c]) c++; if (heapK[c] >= k) break; heapK[i] = heapK[c]; heapV[i] = heapV[c]; i = c; } heapK[i] = k; heapV[i] = v; } return r; };
    /** o.shy: how much they mind being where they can be seen; o.max: tiles to look at before giving up. A long way goes from link to link (nav.js), the first 40 metres
     *  or so of it tile by tile; by the time they've walked those the next stretch is known. A goal inside something: the nearest place beside it */
    function route(x0, y0, x1, y1, o = {}) {
      const N = C.nav && C.nav(); if (!N) return way(x0, y0, x1, y1, o); let gx = tileOf(x1), gy = tileOf(y1), sx = tileOf(x0), sy = tileOf(y0); if (sx < 0 || sy < 0 || sx >= C.mw || sy >= C.mh) return null; if (N.area[idx(gx, gy)] === undefined || N.area[idx(gx, gy)] < 0) { const q = N.near(clamp(gx, 0, C.mw - 1), clamp(gy, 0, C.mh - 1)); if (!q) return null; [gx, gy] = q; x1 = mid(gx); y1 = mid(gy); } if (N.area[idx(sx, sy)] < 0) { const q = N.near(sx, sy); if (!q) return null; [sx, sy] = q; }
      if (!N.joined(idx(sx, sy), idx(gx, gy))) return null; const far = Math.max(Math.abs(gx - sx), Math.abs(gy - sy)); if (far <= 40) { const P = way(x0, y0, x1, y1, o); if (P) return P; }
      const L = N.via(sx, sy, gx, gy); if (!L) return null; if (!L.length) return way(x0, y0, x1, y1, {...o, max: 9000}); let k = 0; while (k < L.length - 1 && Math.hypot(L[k][0] - sx, L[k][1] - sy) < 34) k++; const P = way(x0, y0, mid(L[k][0]), mid(L[k][1]) + 1, {...o, max: Math.max(6000, o.max || 0)}) || [[x0, y0, false]]; for (let q = k + 1; q < L.length && q < k + 40; q++) P.push([mid(L[q][0]), mid(L[q][1]) + 1, false]); P.push([x1, y1, false]); P.far = true; return P;
    }
    function way(x0, y0, x1, y1, o) {
      const n = C.mw * C.mh; if (!gS || gS.length !== n) { gS = new Float32Array(n); from = new Int32Array(n); st = new Uint32Array(n); stN = 0; } stN++; heapK.length = heapV.length = 0;
      const sx = tileOf(x0), sy = tileOf(y0), gx = tileOf(x1), gy = tileOf(y1), goal = idx(gx, gy), start = idx(sx, sy), shy = o.shy || 0, h = (x, y) => { const a = Math.abs(x - gx), b = Math.abs(y - gy); return a + b - 0.59 * Math.min(a, b); };
      if (!free(gx, gy)) return null; const foul = C.fouled(); gS[start] = 0; st[start] = stN; from[start] = -1; push(h(sx, sy), start); let left = o.max || 5000, found = false;
      while (heapK.length && left-- > 0) {
        const c = pop(); if (c === goal) { found = true; break; } const cx = c % C.mw, cy = (c / C.mw) | 0;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
          if (!i && !j) continue; const X = cx + i, Y = cy + j; if (X < 0 || Y < 0 || X >= C.mw || Y >= C.mh || !free(X, Y) || i && j && (C.at(X, cy) || C.at(cx, Y))) continue; const q = idx(X, Y), F = C.low(X, Y); if (F && i && j) continue;
          let w = i && j ? 1.41 : 1; if (C.at(X, Y) === 3) { const d = C.doorAt(X, Y); w += d && d.planks ? 24 : d && d.locked ? 14 : 2.5; if (i && j) continue; } if (F) w += F.free ? 30 : 9;                    // (somebody's fence: round it if that isn't far, or through it)
          if (shy && vis && vis[q] === visN) w += shy; if (ev.murk && murk(X, Y)) w += 7; if (foul && C.foul(mid(X), mid(Y), 9)) w += 60; if (dens && dens[q]) w += Math.min(6, dens[q] * 1.6); if (!i || !j) if (C.at(X + 1, Y) === 1 || C.at(X - 1, Y) === 1) w += 0.05;
          const g = gS[c] + w; if (st[q] === stN && g >= gS[q]) continue; st[q] = stN; gS[q] = g; from[q] = c; push(g + h(X, Y), q);
        }
      }
      if (!found) return null; const P = []; for (let c = goal; c >= 0; c = from[c]) P.push([mid(c % C.mw), mid((c / C.mw) | 0) + 1, C.at(c % C.mw, (c / C.mw) | 0) === 3]); P.reverse(); P[P.length - 1][0] = x1; P[P.length - 1][1] = y1; P.cost = gS[goal]; return P;
    }
    /** can they walk straight there without brushing a wall? */
    function straight(x0, y0, x1, y1) { const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 5); for (let k = 1; k <= n; k++) if (C.blocked(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n)) return false; return true; }

    // ------------------------------------------------------------ people
    function kit(role, likes) {
      const I = C.Inv, inv = new I.Inventory(), D = ROLES[role], home = HOME[role] && R() < 0.2, set = pick(home && R() < 0.8 ? HOMEWEAR : D.wear), have = k => I.DEFS[k];
      for (const p of ['head', 'torso', 'legs']) if (R() < (p === 'torso' ? 0.9 : 0.7)) inv.wear[p] = I.make((R() < 0.8 ? set : pick(['rig', 'soft', 'flak', 'scrap', 'hoodie', 'leather', 'lumber', 'tourist', 'recon'])) + '_' + p);
      if (R() < 0.3 && !(inv.wear.head && have(inv.wear.head.key).covers)) { const f = pick(['bandana', 'bandana', 'balaclava', 'balaclava', 'skullmask', 'sunglasses', 'gasmask', 'gasmask', 'nightvision', 'surgmask']); inv.wear.face = I.make(f); if (f === 'nightvision') inv.wear.face.lit = true; }
      inv.wear.back = I.make(D.med ? 'medbag' : role === 'support' ? pick(['rucksack', 'hikingpack']) : pick(['daypack', 'daypack', 'assaultpack', 'assaultpack', 'hikingpack', 'slingbag', 'drawbag', 'duffel', 'basket', 'rucksack', 'expedition'])); const g = home ? pick(HOME[role]) : D.melee ? pick(D.melee) : D.lob && R() < D.lob ? 'mgl' : pick(D.guns); inv.hand = I.make(g); if (g === 'mgl') { const S = ['shellhe', 'shellhe', 'shellshrap', 'shellstun', 'shellcluster', 'shellsmoke']; inv.hand.tubes = inv.hand.tubes.map(() => I.make(pick(S))); for (let k = 0; k < 4; k++) inv.add(I.make(pick(S))); } const dress = (it, n) => C.Attach.dress(it, n, R, R() < 0.25 ? [] : ['thermal']); { const r = R(); dress(inv.hand, r < 0.4 ? 0 : r < 0.72 ? 1 : r < 0.92 ? 2 : 3); }
      const feed = (k, n) => { const q = C.GN[k]; if (!q || q.feed === 'shells') return; if (q.mag) for (let i = 0; i < n; i++) inv.add(I.make(q.mag)); else if (q.speedloader) for (let i = 0; i < 2; i++) inv.add(I.make(q.speedloader)); inv.add(I.make(q.ammo, Math.min(have(q.ammo).stack || 1, (q.mag ? 10 : 18) + (R() * 14 | 0)))); if (!q.mag) inv.add(I.make(q.ammo, 12 + (R() * 10 | 0))); };
      feed(g, (D.mags || 3) + (R() < 0.5 ? 1 : 0)); const s = pick(D.side); if (s !== g) { const q = I.make(s); if (R() < 0.25) dress(q, 1); inv.add(q); feed(s, 1); }
      { const q = C.GN[g], big = q && q.mag ? C.Attach.magsFor(q.mag) : []; if (big.length && R() < 0.2) inv.add(I.make(pick(big))); if (q && R() < 0.18) inv.add(I.make(pick(C.Attach.forGun(g)))); }
      if (![...inv.all()].some(it => C.meleeOf(it))) inv.add(I.make(pick(BLADES)));
      inv.add(I.make('bandage', 1 + (R() * 3 | 0))); if (R() < 0.35) inv.add(I.make('tourniquet', 1)); if (R() < 0.3) inv.add(I.make('syringe', 1)); if (R() < 0.3) inv.add(I.make('salts')); if (R() < 0.25) inv.add(I.make('morphine', 1));
      for (const [k, p] of [['antiseptic', 0.45], ['tweezers', 0.3], ['antibiotics', 0.22], ['antifungal', 0.12], ['burnkit', 0.2], ['bonegrow', 0.08]]) if (R() < p + (D.med ? 0.5 : 0)) inv.add(I.make(k));
      if (home) for (let q = 0; q < 2; q++) { const [k, n] = pick(HOMEBAG); inv.add(I.make(k, n)); } if (home && R() < 0.5) inv.add(I.make(pick(HOME.brute)));
      if (D.med) { inv.add(I.make('medkit')); inv.add(I.make('defib')); inv.add(I.make('bandage', 4)); inv.add(I.make('bloodbag')); if (R() < 0.6) inv.add(I.make('splint', 1)); }
      // something to throw: usually what the job calls for, then whatever they've picked up along the way
      const bag = new Set(); if (R() < 0.85) { const k = pick(D.bag); if (k !== 'smoke' || R() < (role === 'medic' ? 0.55 : 0.35)) bag.add(k); } if (R() < 0.6) bag.add(pick(['grenade', 'impact', 'grenade', 'flashbang', 'dynamite', 'molotov', 'molotov', 'incendiary', 'sporebomb', 'sporebomb'])); if (R() < (role === 'demo' ? 0.9 : 0.3)) bag.add(pick(['grenade', 'impact', 'flashbang', 'dynamite'])); for (const b of bag) inv.add(I.make(b, b === 'dynamite' ? 1 : 1 + (R() < 0.4 ? 1 : 0)));
      for (const [k, q] of [['beans', 1], ['soda', 1], ['energybar', 2], ['bottle', 1], ['pills', 1], ['tape', 1], ['scrap', 2], ['battery', 1], ['matches', 1], ['coconut', 1], ['ration', 1], ['jerky', 1], ['chocolate', 1], ['tuna', 1], ['energydrink', 1]]) if (R() < 0.17) inv.add(I.make(k, q));
      inv.ver++; return inv;
    }
    /** the half infected: something to hit with, something to eat, bandages. No guns, nothing to throw, and nothing fits over the wood any more */
    function halfKit() {
      const I = C.Inv, inv = new I.Inventory(); inv.hand = I.make(pick(HALF)); if (R() < 0.35) inv.add(I.make(pick(HALF))); inv.add(I.make('bandage', 1 + (R() * 2 | 0))); for (const [k, q] of [['rawmeat', 1], ['coconut', 1], ['strips', 2], ['nails', 6], ['planks', 1]]) if (R() < 0.3 && I.DEFS[k]) inv.add(I.make(k, q)); inv.ver++; return inv;
    }
    function add(x, y, role, half) {
      if (half) role = 'brute'; const likes = half || R() < ROLES[role].blade, gear = half ? halfKit() : kit(role, likes);
      const w = C.add(x, y, {id: 'foe' + (MINE === 2 ? '' : MINE + '_') + ++seq, name: half ? 'Half Infected' : 'Survivor', team: MINE, inv: gear, look: half && C.halfLook ? C.halfLook(R) : C.looks ? C.looks(R, gear.wear) : null}); if (!w) return null; if (half) { w.half = true; w.anti = 1e9; }
      const skill = clamp(0.5 + (R() + R() - 1) * 0.5, 0.05, 0.98), aggr = clamp(0.45 + ROLES[role].aggr + (R() - 0.5) * 0.55, 0.05, 1), b = {
        w, role, skill, aggr, likes, camps: R() < ROLES[role].camp, nerve: clamp(rnd(0.2, 1) * 0.7 + aggr * 0.3, 0, 1), patience: rnd(0.4, 1.7), burst: rnd(0.7, 1.4), sway: rnd(0.2, 1), hand: R() < 0.5 ? -1 : 1, tidy: R(), hip: R() < 0.25, pace: rnd(0.6, 1.3), greed: R(), side: R() < 0.5 ? -1 : 1,      // style
        duty: 'base', until: 0, path: null, pi: 0, goal: null, goalT: 0, stuck: 0, lx: x, ly: y, think: R() * 0.2, eyeT: R() * 0.1, sees: new Map(), foe: null, zed: -1, spotT: 0, err: [0, 0], errW: R() * 9, aim: rnd(0, TAU), shots: 0, restT: 0, trigT: 0, peek: 0, spot: null, out: false, cool: rnd(2, 6), hurtHp: 100, reactT: 0, pressT: 0, want: null, tries: 0, parryT: 0, foeWas: null, dry: false, noise: 0};
      // how steady and how bold somebody is goes up and down a little with the morale of the lot of them
      for (const k of ['nerve', 'aggr']) { let own = b[k]; Object.defineProperty(b, k, {enumerable: true, configurable: true, get: () => clamp(own + WAY[bent][k] + (ev.morale - EVEN) * 0.5, 0, 1), set: v => { own = v; }}); }
      w.brain = b; b.aim = R() * TAU; w.side = own.side; w.calm = own.peace; men.push(b); return b;
    }
    /** n more of them, together, somewhere out of your sight with a way to you */
    /** half: people the infection has one side of, who fight on for the other one */
    function spawn(n, roles, spot, near, half) {
      const me = near || C.you(); let best = spot || null, bs = -1e9; look(me.x, me.y); if (!men.some(b => !dead(b.w))) { bent = wish || pick(['attack', 'mixed', 'defend']); post = null; retake = 0; }
      if (!spot) for (let k = 0; k < 160; k++) { const a = R() * TAU, r = rnd(270, 430), tx = tileOf(me.x + Math.cos(a) * r), ty = tileOf(me.y + Math.sin(a) * r * 0.85); if (tx < 2 || ty < 2 || tx >= C.mw - 2 || ty >= C.mh - 2 || C.at(tx, ty)) continue; let room = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (!C.at(tx + i, ty + j)) room++; const s = room + (seen(tx, ty) ? -14 : 0) + R() * 4; if (s > bs) { bs = s; best = [mid(tx), mid(ty)]; } }
      if (!best) best = [me.x + 120, me.y]; if (!spot && !route(best[0], best[1], me.x, me.y)) for (let k = 0; k < 60; k++) { const x = best[0] + (me.x - best[0]) * k / 80, y = best[1] + (me.y - best[1]) * k / 80; if (!C.at(tileOf(x), tileOf(y)) && route(x, y, me.x, me.y)) { best = [x, y]; break; } }
      const L = []; const have = new Set(men.filter(b => !dead(b.w)).map(b => b.role)), order = ORDER.filter(r => !have.has(r)).concat(ORDER.slice().sort(() => R() - 0.5), ORDER);
      for (let k = 0; k < n; k++) { const role = roles && roles[k] || (n === 1 && !have.size ? pick(ORDER) : order[k % order.length]); for (let q = 0; q < 40; q++) { const x = best[0] + rnd(-1, 1) * (12 + q * 1.6), y = best[1] + rnd(-1, 1) * (12 + q * 1.4); if (C.blocked(x, y) || C.folk.some(w => Math.hypot(w.x - x, w.y - y) < 13) || !C.open(best[0], best[1], x, y)) continue; const b = add(x, y, role, half); if (b) L.push(b); break; } }
      // in one group out of four somebody would rather use a blade up close
      if (L.length > 1 && R() < 0.25 && !L.some(b => b.likes && b.role !== 'brute')) { const b = pick(L.filter(q => q.role !== 'brute')); if (b) { b.likes = true; if (![...b.w.inv.all()].some(it => C.meleeOf(it))) b.w.inv.add(C.Inv.make(pick(BLADES))); } }
      if (bent === 'defend' && !post && L.length) settle(best[0], best[1], me);
      planT = 0; return L;
    }
    /** the spot they hold from now on: a house if there's one near enough, or just there */
    function settle(x, y, me) { let B = null, bd = 210; for (const q of houses()) { if (me && Math.hypot(q.x - me.x, q.y - me.y) < 230) continue; const d = Math.hypot(q.x - x, q.y - y); if (d < bd && !q.doors.every(o => o.d.planks)) { bd = d; B = q; } } post = B ? {x: B.x, y: B.y, B} : {x, y, B: null}; }

    // ------------------------------------------------------------ what they know
    /** whose friends they are (side), whether they leave people alone who leave them alone (peace; who crossed them: the teams in `cross`), who hired them (boss), whether they've to find you first (fair), and where they're off to (roam) */
    const own = {side: '', peace: false, cross: new Set(), boss: null, fair: false, roam: false};
    const against = w => (!own.side || w.side !== own.side) && (own.boss ? !!w.brain && !w.calm || !w.brain && own.cross.has(w.team) && w.team !== own.boss.team : !own.peace || !!w.brain && !w.calm || own.cross.has(w.team));
    const foes = () => C.folk.filter(w => w.team !== MINE && !w.hid && !dead(w) && against(w) && !(C.boxed && C.boxed(w)));
    /** somebody of ours has seen (or heard, k < 1) that person: everybody hears of it a moment later */
    function tell(w, k = 1) { let K = know.get(w); if (!K) know.set(w, K = {w, x: w.x, y: w.y, vx: 0, vy: 0, t: -99, ft: 0, still: 0, sx: w.x, sy: w.y}); if (k >= 1) { if (now - K.t > 2.5) ev.contact = now; K.x = w.x; K.y = w.y; K.vx = w.vx; K.vy = w.vy; K.t = now; K.busy = C.busy(w); if (Math.hypot(K.x - K.sx, K.y - K.sy) > 26) { K.sx = K.x; K.sy = K.y; K.still = now; } } else if (now - K.t > 0.6) { K.x = w.x + rnd(-1, 1) * 26 * (1 - k); K.y = w.y + rnd(-1, 1) * 22 * (1 - k); K.vx = K.vy = 0; K.t = Math.max(K.t, now - 1.5); K.ft = now + 3; } }
    /** they always know roughly where you are: a guess somewhere round you, made again every few seconds */
    function guess(w) { let K = know.get(w); if (!K) { tell(w, 0.2); K = know.get(w); K.t = -99; } if (Math.hypot(w.x - K.sx, w.y - K.sy) > 26) { K.sx = w.x; K.sy = w.y; K.still = now; } if (now - K.t < 3.5 || now < K.ft) return; K.ft = now + rnd(3, 6); for (let k = 0; k < 24; k++) { const a = R() * TAU, r = rnd(10, 70), x = w.x + Math.cos(a) * r, y = w.y + Math.sin(a) * r * 0.8; if (!C.at(tileOf(x), tileOf(y))) { K.x = x; K.y = y; K.vx = K.vy = 0; break; } } }
    function eyes(b) {
      const w = b.w; if (w.blindT > 0.5) { b.sees.clear(); return; }
      for (const f of foes()) {
        const dx = f.x - w.x, dy = f.y - w.y, d = Math.hypot(dx, dy), off = Math.abs(wrap(Math.atan2(dy, dx) - b.aim)), warm = d < 330 && off < 0.4 && G(w) && G(w).mark && G(w).mark.kind === 'heat' && C.open(w.x, w.y, f.x, f.y), far = warm ? 400 : Math.max(24, (G(w) && G(w).kind === 'sniper' ? 560 : 430) * (global.Mods ? global.Mods.v.foeSee : 1) * sight(f.lit = Math.max(C.litOn(f), C.nightEyes(w) ? 0.4 : 0)) * C.hideOf(f, f.lit < 0.5)), haze = warm ? 1e9 : Math.max(40, C.haze(w.x, w.y, f.x, f.y));
        const ok = d < far && d < haze && (off < 1.15 || d < 46 || f.brain && d < 240 || b.sees.has(f) && (off < 1.7 || f.brain)) && (warm || !(C.hidden(f.x, f.y) && d > (C.filtered(w) ? 90 : 24)) && see(w.x, w.y - 1, f.x, f.y - 1, C.filtered(w) ? 90 : 26));
        if (ok) { if (!b.sees.has(f)) b.sees.set(f, now); if (now - b.sees.get(f) > rnd(0.1, 0.25) * Lv().react) { tell(f); if (longGun(f) && !f.brain) mark(f); else if (ev.snipe && ev.snipe.w === f && C.gunOf(f.inv.hand) && now - b.sees.get(f) > 0.8) ev.snipe = null; } } else b.sees.delete(f);
      }
    }
    const spotted = (b, f) => b.sees.has(f) && now - b.sees.get(f) > b.reactT;

    // ---- somebody with a long gun. Trading shots with them from far off is how you lose: out of their sight, up close by the covered way, together
    const longGun = w => { const g = C.gunOf(w.inv.hand); return !!g && (g.kind === 'sniper' || g.ads.reach >= 26 * T); };
    const mark = w => { if (!ev.snipe || ev.snipe.w !== w) { ev.snipe = {w, until: 0, shot: -9}; for (const b of men) if (!out(b.w) && b.duty !== 'rescue' && b.duty !== 'heal') { b.until = 0; } planT = Math.min(planT, 0.1); } ev.snipe.until = now + 30; };
    /** is the one they're after a sniper, as far as they know? */
    const snip = () => !!(ev.snipe && lead && ev.snipe.w === lead.w && now < ev.snipe.until && !out(lead.w));

    // ------------------------------------------------------------ morale
    const felled = new WeakMap();
    /** somebody they were after goes down */
    function got() { for (const w of know.keys()) { const D = w.down, s = D ? D.dead ? 2 : D.ko ? 1 : 0 : 0, was = felled.get(w) || 0; if (s > was) ev.jolt += s === 2 ? 0.1 + 0.14 / Math.max(1, know.size) : 0.08; felled.set(w, s); } }
    /** what has happened since last time, and how things look now: how many they are against how many, what they've got left to shoot, the dead around them */
    function morale(all, up, F, hot) {
      const L = Lv(), bad = v => v < 0 ? v * L.thin : v, dt = Math.min(1, now - (ev.morT === undefined ? now : ev.morT)); ev.morT = now; let cx = 0, cy = 0, power = 0, have = 0; if (!ev.wild) ev.wild = 1 + R();
      const size = Math.max(1, men.length); let lost = 0; for (const b of men) { const s = dead(b.w) ? 2 : b.w.down && b.w.down.ko ? 1 : 0, was = b.fellS || 0; if (s === 2) lost++; if (s > was) ev.jolt += bad(s === 2 ? -0.1 - 0.3 / size : -0.07); else if (!s && was) ev.jolt += 0.1; b.fellS = s; }
      for (const b of up) { cx += b.w.x / up.length; cy += b.w.y / up.length; const g = G(b.w), n = g ? rounds(b.w) + spare(b.w) : 0; power += g ? Math.min(9, 2 + n / 11) : W(b.w) ? 2.5 : 0; have += g ? Math.min(1, n / ((g.magSize || g.cap || 6) * 2.5)) : W(b.w) ? b.role === 'brute' ? 0.6 : 0.25 : 0; }
      let m = L.heart + (ev.wild - 1.5) * 0.12 + bad(-0.25 * lost / size) + bad(Math.min(0.04, (have / up.length - 0.75) * 0.22)); if (up.length === 1 && size > 1) m += bad(-0.08);
      const near = F.filter(f => know.has(f) && !(f.down) && Math.hypot(f.x - cx, f.y - cy) < 700); if (near.length) { let us = 0; for (const b of up) us += G(b.w) && rounds(b.w) + spare(b.w) > 0 ? 1 : 0.55; m += bad(clamp(Math.log2(us / near.reduce((q, f) => q + (f.brain ? 1 : 1.2), 0)) * 0.09, -0.22, 0.07)); }
      if (C.horde.count) { const Z = mass(up, cx, cy, 300); if (Z.n) { m += bad(-clamp(Z.n / (power + 1) * 0.25 - 0.05, 0, 0.35)); ev.zPeak = Math.max(ev.zPeak, Z.n); } else { if (ev.zPeak > 3) ev.jolt += Math.min(0.2, ev.zPeak * 0.035); ev.zPeak = 0; } } else ev.zPeak = 0;
      if (hot) ev.calm = now; else m += clamp((now - (ev.calm || 0)) / 60, 0, 1) * 0.12;          // (nothing has happened for a while: they pull themselves together)
      ev.jolt = clamp(ev.jolt, -0.45, 0.35) * Math.exp(-dt / 32); ev.soul = ev.soul === undefined ? m : ev.soul + (m - ev.soul) * (1 - Math.exp(-dt * 0.35)); ev.morale = clamp(ev.soul + ev.jolt, 0, 1);
      const v = ev.morale, B = ev.band; ev.band = B === 'broken' ? v > 0.34 ? 'low' : B : v < 0.2 ? 'broken' : B === 'low' ? v > 0.46 ? 'even' : B : v < 0.38 ? 'low' : B === 'high' ? v < 0.66 ? 'even' : B : v > 0.74 ? 'high' : 'even'; if (ev.band !== B) { if (B) ev.moodT = 0; if (ev.band === 'broken') { ev.backN = 0; ev.back = null; } else if (B === 'broken') { ev.back = null; if (ev.fort && ev.fort.back) ev.fort.until = Math.min(ev.fort.until, now + rnd(1, 5)); for (const b of up) if (b.duty === 'ward' || b.duty === 'base') { b.duty = 'base'; b.until = 0; b.spot = null; b.goal = b.path = null; } } }
    }
    /** they've had enough for now: into a house and hold it, or if there's none to be had, cover a good way off. Whoever only has a blade stays by somebody with a gun. True if that's what everybody is doing */
    function fallBack(up, L, take, cx, cy) {
      if (!lead) return false; const armed = b => !b.dry && fitOf(b.w) !== FIT.melee; if (ev.fort) { ev.fort.until = Math.max(ev.fort.until, now + 6); for (const b of up) if (armed(b) && !ev.fort.who.includes(b)) ev.fort.who.push(b); } hold1(up, cx, cy);
      if (!ev.fort && now > (ev.holdT || 0)) {
        ev.holdT = now + 3; let best = null, bs = 1e9; for (const B of houses()) { const d = Math.hypot(B.x - cx, B.y - cy), you = Math.hypot(B.x - lead.x, B.y - lead.y); if (d > 480 || you < 90 || d > you + 30 || inHouse(B, lead.w.x, lead.w.y) || C.zeds(B.x, B.y, 70, 4) || B.doors.every(q => q.d.planks)) continue; const s = d + Math.max(0, 220 - you) * 0.8 + B.doors.length * 8; if (s < bs) { bs = s; best = B; } }
        const who = up.filter(armed); if (best && who.length && !(bent === 'attack' && R() < 0.5)) { ev.fort = {B: best, until: now + (bent === 'attack' ? rnd(10, 18) : rnd(25, 45)), who, back: true}; ev.back = null; best.posts.forEach(p => { p.by = null; }); }
      }
      if (!ev.fort && (!ev.back || now > ev.back.until && Math.hypot(ev.back.x - lead.x, ev.back.y - lead.y) < 170) && (ev.backN || 0) < 3) {
        const away = Math.atan2(cy - lead.y, cx - lead.x); let best = null, bs = -1e9; for (let k = 0; k < 26; k++) { const a = away + rnd(-1.2, 1.2), r = rnd(110, 260), x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; if (C.blocked(x, y) || C.zeds(x, y, 90, 1)) continue; const s = Math.hypot(x - lead.x, y - lead.y) / 30 + (seen(tileOf(x), tileOf(y)) ? 0 : 4) - r / 90 + R(); if (s > bs) { bs = s; best = [x, y]; } }
        if (best && route(cx, cy, best[0], best[1], {max: 2600})) { ev.back = {x: best[0], y: best[1], until: now + rnd(14, 24)}; ev.backN = (ev.backN || 0) + 1; for (const b of L) { b.spot = null; b.goal = b.path = null; } }
      }
      for (const b of L) { if (b.taken) continue; if (ev.fort && armed(b)) { if (b.duty !== 'fort') { take(b, 'fort', null, 1e9); b.post = null; } } else if (fitOf(b.w) === FIT.melee) { if (b.duty !== 'ward') take(b, 'ward', null, 3); } else if (b.duty !== 'base') take(b, 'base', null, 3); b.taken = true; } ev.mood = 'dig'; ev.moodT = now + 4; return true;
    }

    // ------------------------------------------------------------ the plan (a few times a second, for everybody)
    function plan() {
      const all = men.filter(b => !dead(b.w)), up = all.filter(b => !out(b.w)); if (!all.length) return; got(); const F = foes(); for (const f of F) { const K = own.fair && know.get(f); if (!own.fair || K && now - K.t < 40) guess(f); else if (K) know.delete(f); } for (const k of [...know.keys()]) if (!F.includes(k)) { know.delete(k); if (dead(k)) for (const b of up) { b.hushT = now + rnd(0.9, 3); b.hushA = Math.atan2(k.y - b.w.y, k.x - b.w.x); b.restA = undefined; b.goal = b.path = null; } }      // that one's done: weapons on the body for a moment, then they look about
      if (!up.length) return; let cx = 0, cy = 0; const mor = h => morale(all, up, F, h); for (const b of up) { cx += b.w.x / up.length; cy += b.w.y / up.length; }
      const wasL = lead && lead.w; lead = null; let ls = 1e9; for (const K of know.values()) { const s = Math.hypot(K.x - cx, K.y - cy) + (now - K.t > 3 ? 160 : 0) + (K.w.down ? 220 : 0) - (K.w === wasL ? 55 : 0) - (now - K.t < 1.5 ? 40 : 0); if (s < ls) { ls = s; lead = K; } }
      if (now - densT > 0.6) { densT = now; crowd(); }
      if (lead && (Math.hypot(lead.x - V.x, lead.y - V.y) > 14 || now - V.t > 2.5)) look(lead.x, lead.y);
      if (hiding(lead)) { ev.murk = true; ev.murkT = now; } else if (!lead || !C.dark() || now - (ev.murkT || 0) > 0.8) ev.murk = false; const hot = lead && (now - lead.t < 6 || snip()); mor(!!hot); for (const b of up) b.taken = !!b.run;
      const take = (b, duty, o, secs = 3) => { if (b.duty !== duty || o && o.who !== b.who || o && o.door !== b.door) { b.goal = b.path = null; b.spot = null; b.goalT = 0; } b.duty = duty; Object.assign(b, {who: null, door: null}, o); b.until = now + secs; b.taken = true; };
      // the hurt pull back and see to themselves; steadier ones hold out longer. Never everybody at once
      let away = 0; for (const b of up) { if (b.run) continue; const w = b.w, bad = w.vit.hp < 30 + 28 * (1 - b.nerve) || w.bleeding > 0.5 + b.nerve * 0.7 || C.art(w) && !(now - (b.hitT || -9) < 0.6), can = C.remedy(w); if (can && (bad || b.duty === 'heal' && (w.vit.hp < 62 || w.bleeding > 0.1 || C.ill(w))) && (away < Math.max(1, up.length >> 1))) { away++; take(b, 'heal', null, 1.2); } }
      // fallen friends
      for (const f of all.concat(men.filter(b => dead(b.w)))) {
        const w = f.w, D = w.down; if (!D || (!D.ko && !D.dead) || D.dead && (f.gone || f.saved || D.t > 75)) continue; if (f.helper && !dead(f.helper.w) && !out(f.helper.w) && f.helper.duty === 'rescue' && f.helper.who === f) { f.helper.taken = true; continue; }
        const need = D.dead ? 'defib' : 'salts'; let best = null, s0 = 1e9; for (const b of up) { if (b.taken || b.w.vit.hp < 35) continue; const has = C.has(b.w, need), drag = exposed(w); if (!has && !(D.ko && drag)) continue; const s = dist(b.w, w) + (has ? 0 : 60) + (b.role === 'medic' ? -80 : 0); if (s < s0) { s0 = s; best = b; } }
        if (best && s0 < 420 && (up.length > 1 || !hot || !exposed(w) || best.nerve > 0.6) && (f.helpT || 0) < now) { f.helper = best; f.helpT = now + 4; take(best, 'rescue', {who: f}, 20); }
      }
      // you're out cold and there is nobody else about: the nearest one walks up and finishes it
      for (const K of know.values()) { const w = K.w, D = w.down; if (!D || !D.ko || hiding(K)) continue; if (F.some(q => q !== w && !(q.down && (q.down.dead || q.down.ko)) && Math.hypot(q.x - w.x, q.y - w.y) < 330) || C.zeds(w.x, w.y, 120, 1)) continue; let best = null, s0 = 260; for (const b of up) { const d = Math.hypot(b.w.x - w.x, b.w.y - w.y); if (!b.taken && d < s0) { s0 = d; best = b; } } if (best) take(best, 'finish', {who: w}, 2); }
      const L = up.filter(b => !b.taken); if (theDead(up, L, hot, take)) return;
      if (own.boss && !dead(own.boss)) post = {x: own.boss.x, y: own.boss.y, B: null}; if (own.roam && post && up.some(b => Math.hypot(b.w.x - post.x, b.w.y - post.y) < 70)) { own.roam = false; if (bent !== 'defend') post = null; }
      if (post && (bent === 'defend' || own.boss || own.roam && !hot) && stay(up, L, hot, take, cx, cy)) return;
      if (!lead) { for (const b of L) if (b.duty !== 'loot' || now > b.until) take(b, wantsLoot(b) ? 'loot' : 'search', null, 6); return; }
      // out of ammunition, or a quiet moment and something worth having close by
      for (const b of L) { const poor = b.dry || low(b); if ((poor || !hot && now - lead.t > 5 && b.greed > 0.35) && now > (b.lootT || 0)) { const p = prize(b, poor); if (p) { b.prize = p; b.lootT = now + (poor ? 5 : 12); take(b, 'loot', null, poor ? 9 : 7); } else b.lootT = now + 3; } else if (b.duty === 'loot' && b.prize && now < b.until) b.taken = true; }
      if (ev.band === 'broken' && !ev.murk && fallBack(up, L.filter(b => !b.taken), take, cx, cy)) return;
      if (snip() && ev.fort && Math.hypot(ev.fort.B.x - lead.x, ev.fort.B.y - lead.y) > 200) ev.fort.until = 0; if (!snip() || ev.fort) hold1(up, cx, cy); if (ev.fort) for (const b of L) if (!b.taken && ev.fort.who.includes(b) && !b.dry && fitOf(b.w) !== FIT.melee) { if (b.duty !== 'fort') { take(b, 'fort', null, 1e9); b.post = null; } b.taken = true; }
      const M = L.filter(b => !b.taken); if (!M.length) return;
      // in the dark somewhere: nobody goes in after them. Out here, round the edge of it, guns on it, and one on the way out
      if (ev.murk) {
        const W1 = M.length >= 3 ? exits(lead)[0] : null; let g = null; if (W1) g = M.find(b => b.duty === 'watch' && b.door && b.door.x === W1.x && b.door.y === W1.y) || M.find(b => fitOf(b.w) !== FIT.sniper && fitOf(b.w) !== FIT.melee);
        for (const b of M) { if (b === g) { if (b.duty !== 'watch') take(b, 'watch', {door: W1}, 1); } else if (b.duty !== 'base') take(b, 'base', null, 1); b.taken = true; } return;
      }
      if (!hot) { let k = 0; const stay = bent === 'attack' ? 0 : ev.band === 'low' ? Math.ceil(M.length / 2) : 0; for (const b of M) { if (k < stay && fitOf(b.w) !== FIT.melee) { if (b.duty !== 'base') take(b, 'base', null, 4); b.taken = true; k++; continue; }          /* (low: half of them would rather wait for you than look for you) */ if (b.duty !== 'search' || now > b.until) take(b, 'search', {slot: k}, rnd(5, 9)); b.slot = k++; } return; }
      // a sniper: his own kind answers him from cover, one with a machine gun keeps his head down if near enough, everybody else goes and gets him, from two sides
      if (snip()) {
        ev.mood = 'push'; ev.moodT = now + 6; let k = 0; const D1 = b => Math.hypot(b.w.x - lead.x, b.w.y - lead.y), far = M.filter(b => D1(b) > 140), cov = far.length > 2 ? far.filter(b => fitOf(b.w).sup >= 0.5 && D1(b) < fitOf(b.w).far * 1.5).sort((p, q) => fitOf(q.w).sup - fitOf(p.w).sup)[0] : null; ev.cover1 = cov || null;
        for (const b of far) { if (fitOf(b.w) === FIT.sniper || b === cov) { if (b.duty !== 'base') take(b, 'base', null, 2); } else { if (b.duty !== 'stalk') { take(b, 'stalk', null, 3); b.side = k % 2 ? -1 : 1; b.waitS = 0; b.crossT = 0; } b.until = now + 3; k++; } b.taken = true; }
        for (let q = M.length - 1; q >= 0; q--) if (M[q].taken) M.splice(q, 1); if (!M.length) return;
      }
      // the split: who pushes, who keeps your head down, who watches the way out
      const n = M.length, D0 = d => Math.hypot(d.w.x - lead.x, d.w.y - lead.y), keen = b => fitOf(b.w).push * 1.2 + b.aggr + (b.w.vit.hp - 60) / 160 + (b.duty === 'flank' || b.duty === 'rush' ? 0.35 : 0) - D0(b) / 900; M.sort((a, b) => keen(b) - keen(a));
      const bold = bent === 'attack' || now < retake; let pushers = n === 1 ? (keen(M[0]) > (bold ? 0.45 : 1.05) ? 1 : 0) : n === 2 ? (bold ? 2 : 1) : n === 3 ? (bold || R() > 0.6 ? 2 : 1) : Math.round(n * (bold ? 0.75 : 0.5)); pushers = clamp(pushers + Math.round((ev.morale - EVEN) * n * 0.9), 0, n); const blind = lead.w.blindT > 0.6 || lead.busy, k0 = [];
      // the mood: going at you, or digging in and pouring fire at wherever you are. More of that when they've lost people or are hurt
      if (now > (ev.moodT || 0)) { const lost = men.some(b => dead(b.w)), sore = up.reduce((q, b) => q + b.w.vit.hp, 0) / up.length < 65, p = (0.54 + (lost ? 0.2 : 0) + (sore ? 0.2 : 0) + (up.length < 3 ? 0.1 : 0) - (blind ? 0.2 : 0)) * (ev.mood === 'dig' ? 0.45 + Math.max(0, EVEN - ev.morale) * 1.4 : 1) + (EVEN - ev.morale) * 1.3 - (bold ? 0.5 : bent === 'mixed' ? 0.16 : -0.2); ev.mood = R() < p ? 'dig' : 'push'; ev.moodT = now + rnd(11, 20); if (ev.mood === 'dig') ev.barT = now + rnd(0.5, 2); }
      const dig = ev.mood === 'dig'; if (dig) { pushers = lead.w.blindT > 0.6 ? 1 : 0; if (now > (ev.barT || 0) && up.filter(b => b.arr && (b.duty === 'base' || b.duty === 'watch' || b.duty === 'fort') && fitOf(b.w).sup >= 0.5 && rounds(b.w) > 3).length >= Math.min(2, up.filter(b => fitOf(b.w).sup >= 0.5).length)) barrage(rnd(4.5, 9), rnd(2, 4.5)); for (const b of M) if ((b.duty === 'flank' || b.duty === 'rush') && fitOf(b.w) !== FIT.melee && D0(b) > 60) { b.until = 0; b.goal = null; b.spot = null; b.duty = 'base'; } }
      const ways = exits(lead); let guards = n >= 3 && ways.length ? Math.min(ways.length, n >= 5 ? 2 : 1) : 0; if (guards && pushers + guards >= n) pushers = Math.max(1, n - guards - 1);
      let sideN = 0; for (const b of M) {
        const f = fitOf(b.w), close = D0(b) < 130; let duty = 'base', o = null;
        if (f === FIT.melee) duty = D0(b) < 120 || n === 1 || lead.busy && D0(b) < 210 ? 'rush' : 'flank';
        else if (pushers > 0) { pushers--; duty = (close || lead.w.blindT > 0.8 && D0(b) < 190) && (blind && b.aggr > 0.5 || f.push >= 0.9 && b.aggr > 0.75) ? 'rush' : 'flank'; }
        else if (guards > 0 && f !== FIT.sniper || guards > 0 && ways.length > 1) { guards--; duty = 'watch'; o = {door: ways[k0.length % ways.length]}; k0.push(b); }
        if (duty === 'flank') b.side = sideN++ % 2 ? -(M.side || 1) : (M.side = b.duty === 'flank' ? b.side : pick([-1, 1]));
        if (b.duty === duty && now < b.until && !(o && o.door !== b.door)) { b.taken = true; continue; } if (now < b.until && b.duty !== 'search' && b.duty !== 'heal' && b.duty !== 'loot' && duty !== 'rush' && b.goal) { b.taken = true; continue; } take(b, duty, o, rnd(3.5, 7) * b.patience);
      }
    }
    /** a spot of their own: they stay about it whatever you do further off. Too much for them: back, and after a while they come and take it again. True if that's what everybody is doing */
    function stay(up, L, hot, take, cx, cy) {
      const far = lead ? Math.hypot(lead.x - post.x, lead.y - post.y) : 1e9, seenNow = hot && lead && now - lead.t < 2.5, there = up.filter(b => Math.hypot(b.w.x - post.x, b.w.y - post.y) < 95).length;
      if (now < retake) { if (there >= Math.ceil(up.length / 2) && far > 150) { retake = 0; ev.backN = 0; ev.back = null; } else if (!hot) { for (const b of L) if (b.duty !== 'guard' || b.gx === undefined) take(b, 'guard', null, 1e9); return true; } return false; }          // (at it again: whoever is in the way is dealt with as the bold ones do it)
      const lost = men.filter(b => dead(b.w)).length, in1 = lead && post.B && inHouse(post.B, lead.w.x, lead.w.y) && now - lead.t < 4;
      if (post.lostT) { if (now > post.lostT) { post.lostT = 0; retake = now + rnd(35, 60); ev.fort = null; ev.back = null; ev.backN = 0; ev.jolt += 0.22; for (const b of up) { b.until = 0; b.goal = b.path = b.spot = null; } return stay(up, L, hot, take, cx, cy); } if (ev.fort && ev.fort.B === post.B) ev.fort = null; return fallBack(up, L.filter(b => !b.taken), take, cx, cy); }
      if (hot && lead && far < 190 && (ev.band === 'broken' || ev.band === 'low' && (in1 || far < 70 || lost >= up.length))) { post.lostT = now + rnd(16, 30); ev.fort = null; return fallBack(up, L.filter(b => !b.taken), take, cx, cy); }
      if (post.B && !in1) { if (!ev.fort || ev.fort.B !== post.B) { ev.fort = {B: post.B, until: now + 1e6, who: [], hold: true}; post.B.posts.forEach(p => { p.by = null; }); } for (const b of L) if (!b.taken && !b.dry && fitOf(b.w) !== FIT.melee) { if (!ev.fort.who.includes(b)) ev.fort.who.push(b); if (b.duty !== 'fort') { take(b, 'fort', null, 1e9); b.post = null; } b.taken = true; } } else if (ev.fort && ev.fort.hold) ev.fort = null;
      for (const b of L) { if (b.taken) continue; const d = lead ? Math.hypot(b.w.x - lead.x, b.w.y - lead.y) : 1e9; if (hot && lead && fitOf(b.w) === FIT.melee && d < 120 && far < 230) { if (b.duty !== 'rush') take(b, 'rush', null, 3); } else if (seenNow && far < fitOf(b.w).far * 1.5 + 90) { if (b.duty !== 'base') take(b, 'base', null, 2); } else if (b.duty !== 'guard') take(b, 'guard', null, 1e9); b.taken = true; }
      ev.mood = 'dig'; ev.moodT = now + 3; if (seenNow && now > (ev.barT || 0)) barrage(rnd(3, 6), rnd(3, 6)); return true;
    }
    // ------------------------------------------------------------ the dead, and what the squad does about them
    /** the zombies round (x, y): how many, their middle, and how near the nearest is to any of us */
    function mass(up, x, y, r) { const H = C.horde, M = {n: 0, x: 0, y: 0, d: 1e9, i: -1}; for (let i = 0; i < H.count; i++) { if (!H.alive[i] || H.team[i] === MINE || H.down[i]) continue; const dx = H.x[i] - x, dy = H.y[i] - y; if (dx * dx + dy * dy > r * r) continue; M.n++; M.x += H.x[i]; M.y += H.y[i]; for (const b of up) { const d = Math.hypot(H.x[i] - b.w.x, H.y[i] - b.w.y); if (d < M.d) { M.d = d; M.i = i; } } } if (M.n) { M.x /= M.n; M.y /= M.n; } return M; }
    /** More than one or two of them and nobody else to worry about: a line, side by side with the guns outwards, that takes them apart from a
     *  distance and gives ground half at a time when they get close. Too many for the guns there are: into a house, doors locked and held, and
     *  out of the windows. True if that's what everybody is doing */
    function theDead(up, L, hot, take) {
      let cx = 0, cy = 0; for (const b of up) { cx += b.w.x / up.length; cy += b.w.y / up.length; } const Z = mass(up, cx, cy, 300), F = ev.line, H = ev.fort && ev.fort.z ? ev.fort : null;
      if (Z.n && up.some(b => b.zed >= 0 && C.horde.alive[b.zed])) ev.zAt = now;
      const people = hot && lead && !lead.w.down && Math.hypot(lead.x - cx, lead.y - cy) < 280, over = !Z.n || now - (ev.zAt || -99) > (H ? 7 : 2.5) || people && Z.n < up.length * 3;
      if (over) { ev.line = null; if (H) { ev.fort = null; for (const b of up) if (b.duty === 'fort') { b.until = 0; b.spot = b.post = null; } } for (const b of up) if (b.duty === 'line') { b.duty = 'search'; b.until = 0; b.goal = b.path = null; } return false; }
      if (H) { H.z = {x: Z.x, y: Z.y}; H.until = now + 30; for (const b of L) { if (b.duty !== 'fort') { take(b, 'fort', null, 1e9); b.post = null; } b.taken = true; } return true; }
      if (Z.n < 3 && !F) return false;
      const guns = L.filter(b => G(b.w) && rounds(b.w) + spare(b.w) > 0); let power = 0; for (const b of up) power += G(b.w) ? Math.min(9, 2 + (rounds(b.w) + spare(b.w)) / 11) : W(b.w) ? 2.5 : 0;
      if (Z.n > power * (0.55 + 0.82 * ev.morale) && guns.length && now > (ev.holeT || 0) && !ev.fort) {
        ev.holeT = now + 3; let best = null, bs = 1e9; for (const B of houses()) { const d = Math.hypot(B.x - cx, B.y - cy), z = Math.hypot(B.x - Z.x, B.y - Z.y); if (d > 430 || C.zeds(B.x, B.y, 60, 2) || B.doors.every(q => q.d.planks) || d > 90 && z < d * 0.75) continue; const e = d - z * 0.35 + B.doors.length * 14 + B.doors.filter(q => q.d.broken).length * 60; if (e < bs) { bs = e; best = B; } }
        if (best) { ev.line = null; ev.fort = {B: best, until: now + 30, who: up.slice(), z: {x: Z.x, y: Z.y}, at: now}; best.posts.forEach(p => { p.by = null; }); for (const b of up) if (b.run && b.nr < 3) { b.run = null; if (!L.includes(b)) L.push(b); } for (const b of L) { take(b, 'fort', null, 1e9); b.post = null; } return true; }
      }
      if (!L.length) return true; if (!guns.length) return false; const few = Z.n <= guns.length * 3, hold = few ? 62 : 84; let Q = F;
      if (!Q) Q = ev.line = {x: cx, y: cy, a: 0, movT: -9, first: 0, n: Z.n}; Q.n = Z.n; const zx = C.horde.x[Z.i], zy = C.horde.y[Z.i], fresh = Q.movT < 0; let moved = fresh;
      if (Z.d < hold && now - Q.movT > 1.8) {                                                               // too close: back, to where there's room and the shot is clear
        let best = null, bs = -1e9; const away = Math.atan2(Q.y - Z.y, Q.x - Z.x); for (let k = 0; k < 20; k++) { const a = away + (k % 10 - 4.5) * 0.36, r = k < 10 ? 85 : 130, x = Q.x + Math.cos(a) * r, y = Q.y + Math.sin(a) * r; if (C.blocked(x, y) || !straight(Q.x, Q.y, x, y) || murk(tileOf(x), tileOf(y))) continue; let room = 0; for (let q = 0; q < 8; q++) { const u = q * TAU / 8; if (!C.at(tileOf(x + Math.cos(u) * 34), tileOf(y + Math.sin(u) * 34))) room++; } const e = Math.hypot(x - Z.x, y - Z.y) / 24 + room * 0.45 - (C.zeds(x, y, 70, 1) ? 6 : 0) + (C.open(x, y, zx, zy) ? 1.5 : 0) + R() * 0.5; if (e > bs) { bs = e; best = [x, y]; } }
        if (best) { Q.x = best[0]; Q.y = best[1]; Q.first ^= 1; moved = true; } else Q.movT = now - 1;
      } else if (Z.d > 185 && few && now - Q.movT > 1.2) { const P = route(Q.x, Q.y, zx, zy, {max: 1600}); if (P) { let k = 0; while (k < P.length - 1 && k < 5) k++; Q.x = P[k][0]; Q.y = P[k][1]; moved = true; } }      // a few of them over there: go and get them, all together
      const a = Math.atan2(zy - Q.y, zx - Q.x); if (moved || Math.abs(wrap(a - Q.a)) > 0.8 && now - Q.movT > 2.5 || Q.who !== L.length) {
        Q.movT = now; Q.a = a; Q.who = L.length; const px = -Math.sin(a), py = Math.cos(a), at = (o, f) => { for (let k = 1; k > 0.1; k -= 0.25) { const x = Q.x + px * o * k + Math.cos(a) * f, y = Q.y + py * o * k + Math.sin(a) * f; if (!C.blocked(x, y) && straight(Q.x, Q.y, x, y)) return {x, y}; } return {x: Q.x - Math.cos(a) * 14, y: Q.y - Math.sin(a) * 14}; };
        const side = b => (b.w.x - Q.x) * px + (b.w.y - Q.y) * py, S = guns.slice().sort((b, c) => side(b) - side(c)); S.forEach((b, k) => { b.slotP = at((k - (S.length - 1) / 2) * 25, 0); b.half = k & 1; });
        const E = L.filter(b => !guns.includes(b)).sort((b, c) => side(b) - side(c)); E.forEach((b, k) => { const s = E.length > 1 ? (k * 2 < E.length ? -1 : 1) : side(b) < 0 ? -1 : 1; b.slotP = at(s * (S.length * 12.5 + 14), W(b.w) ? 12 : -26); b.half = 2; });
      }
      for (const b of L) { if (b.duty !== 'line') take(b, 'line', null, 1); b.taken = true; } return true;
    }
    // ---- one of ours has the dead on them: whoever is near and has their hands free helps
    let sos = [], sosT = 0;
    /** who's in trouble right now: being clawed at, on the ground with one over them, or with several round them */
    function trouble() {
      const H = C.horde; sos.length = 0; if (!H.count) return; for (const w of C.folk) {
        if (w.team !== MINE || w.hid || dead(w)) continue; let n = 0, hit = false, z = -1, bd = 1e9; for (let i = 0; i < H.count; i++) { if (!H.alive[i] || H.down[i] || H.team[i] === MINE) continue; const d = Math.hypot(H.x[i] - w.x, H.y[i] - w.y); if (d > 46) continue; n++; if (H.atk[i] && d < 40) hit = true; if (d < bd) { bd = d; z = i; } }
        if (n && (hit || w.down || n > 1 || w.vit.hp < 45)) sos.push({w, n, z, bad: n + (w.down ? 4 : 0) + (w.vit.hp < 45 ? 2 : 0)});
      }
      sos.sort((a, b) => b.bad - a.bad);
      // the nearest two or three go, more for somebody in the thick of it. Those with a blade only if it isn't a whole crowd
      for (const b of men) b.aid = null; for (const q of sos) { const L = men.filter(b => b.w !== q.w && !out(b.w) && !b.aid && !b.run && b.duty !== 'finish' && b.duty !== 'heal' && !(b.duty === 'fort' && ev.fort && inHouse(ev.fort.B, b.w.x, b.w.y) && !inHouse(ev.fort.B, q.w.x, q.w.y)) && !sos.some(o => o.w === b.w) && dist(b.w, q.w) < 270 && !(b.foe && b.foe !== true && !b.foe.down && dist(b.w, b.foe) < 130) && !(W(b.w) && (q.n > 3 || thick(q.w.x, q.w.y, 5)))).sort((a, b) => dist(a.w, q.w) - dist(b.w, q.w)); for (const b of L.slice(0, q.n > 3 || q.w.down ? 3 : 2)) b.aid = q; }
    }
    // ---- too much for one person: away from the dead, somewhere quiet, get everything back in order, and then return
    let press = null, walkd = null, zq = null;
    /** how bad it looks from where they're standing, against what they've got to put up against it. Sets off (and keeps up) running away */
    function fear() {
      const H = C.horde; for (const b of men) {
        const w = b.w; b.nz = 1e9; if (w.down) { b.run = null; continue; } if (!H.count) continue; const F = ev.fort && inHouse(ev.fort.B, w.x, w.y) ? ev.fort.B : null; let n = 0, load = 0;
        for (let i = 0; i < H.count; i++) { if (!H.alive[i] || H.down[i] || H.team[i] === MINE) continue; const dx = H.x[i] - w.x, dy = H.y[i] - w.y; if (dx > 420 || dx < -420 || dy > 420 || dy < -420) continue; const d = Math.hypot(dx, dy); if (d < b.nz) b.nz = d; if (d > 190 || F && !inHouse(F, H.x[i], H.y[i]) && !(d < 60 && C.open(w.x, w.y, H.x[i], H.y[i]))) continue; if (d < 46) n++; load += d < 46 ? 1 : d < 92 ? 0.7 : d < 140 ? 0.4 : 0.2; }
        b.nr = n; if (b.run || !load || now < (b.calmT || 0) || b.duty === 'rescue' && b.nerve > 0.6) { b.dread = 0; continue; }
        const g = G(w), M = W(w), have = g ? rounds(w) + spare(w) : 0, hp = w.vit.hp; let mates = 0; for (const m of men) if (m !== b && !out(m.w) && !m.run && dist(m.w, w) < 120) mates += G(m.w) && rounds(m.w) + spare(m.w) > 0 ? 1 : 0.5;
        const bad = load / (1 + 1.5 * mates) * (1 + (100 - hp) / 60) * (g ? have === 0 ? 1.7 : rounds(w) === 0 ? 1.25 : rounds(w) > 14 ? 0.8 : 1 : M ? w._.melee && w._.melee.m.st < 25 ? 1.5 : 1.1 : 2), weak = hp < 38 + 20 * (1 - b.nerve) && (n > 0 || load > 2);
        if (bad < (M ? 2 : 3.2) + 2.4 * b.nerve && !weak) { b.dread = 0; continue; } if (!weak && b.nz > (M ? 105 : 88) || b.duty === 'fort' && ev.fort && ev.fort.z && n < 3 && !(weak && n)) { b.dread = 0; continue; } b.dread = (b.dread || 0) + 1; if (b.dread < (n > 3 || weak ? 1 : 2)) continue;
        b.dread = 0; b.run = {at: now, go: true, rest: 0, legs: 0}; b.duty = 'search'; b.until = 0; b.who = null; b.spot = b.goal = b.path = null; b.aid = null;
      }
    }
    /** the best place to get to from here: far from all of them, on a way that doesn't lead through them, rather indoors or near friends with guns */
    function escape(b) {
      const w = b.w, H = C.horde, mw = C.mw, n = mw * C.mh; if (!press || press.length !== n) { press = new Float32Array(n); walkd = new Float32Array(n); zq = new Int32Array(n); } press.fill(99); let a = 0, e = 0;
      // how many steps it is for the nearest of them to every place round here (walls and shut doors in the way count)
      for (let i = 0; i < H.count; i++) { if (!H.alive[i] || H.down[i] || H.team[i] === MINE || Math.abs(H.x[i] - w.x) > 460 || Math.abs(H.y[i] - w.y) > 460) continue; const c = idx(tileOf(H.x[i]), tileOf(H.y[i])); if (c >= 0 && c < n && press[c] > 0) { press[c] = 0; zq[e++] = c; } }
      while (a < e && a < 6000) { const c = zq[a++], cx = c % mw, v = press[c] + 1; if (v > 34) break; for (const q of [cx ? c - 1 : -1, cx < mw - 1 ? c + 1 : -1, c - mw, c + mw]) { if (q < 0 || q >= n || press[q] <= v) continue; const X = q % mw, Y = (q / mw) | 0, t = C.at(X, Y); if (t !== 0 && t !== 3 && t !== 2) continue; if (t === 3) { const d = C.doorAt(X, Y); if (d && d.shut) continue; } press[q] = v; zq[e++] = q; } }
      if (!gS || gS.length !== n) { gS = new Float32Array(n); from = new Int32Array(n); st = new Uint32Array(n); stN = 0; } stN++; heapK.length = heapV.length = 0; const start = idx(tileOf(w.x), tileOf(w.y)), foul = C.fouled(); gS[start] = 0; walkd[start] = 0; st[start] = stN; from[start] = -1; push(0, start); let left = 2200, best = -1, bs = -1e9; const pals = men.filter(m => m !== b && !out(m.w) && !m.run && G(m.w) && rounds(m.w) + spare(m.w) > 0);
      while (heapK.length && left-- > 0) {
        const g0 = heapK[0], c = pop(); if (g0 > gS[c] + 0.01) continue; const cx = c % mw, cy = (c / mw) | 0, x = mid(cx), y = mid(cy), s0 = walkd[c];
        if (s0 > 5 && C.at(cx, cy) !== 3) { let v = Math.min(press[c], 30) * 0.8 - g0 * 0.16 - Math.max(0, s0 * 0.62 - press[c]) * 2 + R() * 0.6; if (!C.outdoors(x, y)) v += 2; if (v + 3 > bs) { for (const m of pals) if (Math.hypot(m.w.x - x, m.w.y - y) < 90) { v += 3; break; } if (v > bs) { bs = v; best = c; } } }
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
          if (!i && !j) continue; const X = cx + i, Y = cy + j; if (!free(X, Y) || i && j && (C.at(X, cy) || C.at(cx, Y)) || C.low(X, Y)) continue; const q = idx(X, Y); let k = i && j ? 1.41 : 1; const s1 = s0 + k; if (C.at(X, Y) === 3) { if (i && j) continue; const d = C.doorAt(X, Y); if (d && (d.planks || d.locked && (d.broken || !C.doors.isInside(d, w.x, w.y)))) continue; k += d && d.locked ? 4 : 1.5; }
          const z = press[q]; if (z < s1 * 0.62 + 1.6) k += 5 + (s1 * 0.62 + 1.6 - z) * 3; else if (z < 4) k += (4 - z) * 0.8; if (foul && C.foul(mid(X), mid(Y), 9)) k += 40;          // (they'd be there first)
          const g = gS[c] + k; if (st[q] === stN && g >= gS[q]) continue; st[q] = stN; gS[q] = g; walkd[q] = s1; from[q] = c; push(g, q);
        }
      }
      if (best < 0) return false; const P = []; for (let c = best; c >= 0; c = from[c]) P.push([mid(c % mw), mid((c / mw) | 0) + 1, C.at(c % mw, (c / mw) | 0) === 3]); P.reverse(); const z1 = P[P.length - 1]; b.goal = {x: z1[0], y: z1[1], run: true, near: 9}; b.goalT = now + 20; b.path = P; b.pi = 1; b.tries = 0; return true;
    }
    /** running from the dead, and getting their breath back once they're clear. True while they're at it */
    function flight(b, dt, D, foe, z, zd) {
      const w = b.w, Q = b.run; if (!Q) return false; const end = calm => { b.run = null; b.calmT = now + calm; b.duty = 'search'; b.until = 0; stop(b); b.arr = false; return false; };
      if (w.nade || now < (b.tossAt || 0)) return false; const near = b.nz === undefined ? 1e9 : b.nz;
      if (Q.go) {
        C.trigger(false); C.letGo(); if (w.use) C.cancelUse(); b.giving = false; if (zd < 19 && w.shoveCd <= 0 && !w.shove && z >= 0) { const a = Math.atan2(C.horde.y[z] - w.y, C.horde.x[z] - w.x); if (Math.cos(a - Math.atan2(w.vy, w.vx)) > 0.2 || b.nr > 2) { b.aim = a; C.shove(); } }
        if (!b.path || !b.goal || now > (Q.again || 0) || now > (Q.look || 0) && b.pi < b.path.length && press && C.zeds(b.path[Math.min(b.pi + 2, b.path.length - 1)][0], b.path[Math.min(b.pi + 2, b.path.length - 1)][1], 34, 2)) {
          Q.look = now + 0.5; const had = !!b.path; Q.again = now + 1.2; if (!b.path && Q.legs && near > (Q.far = C.remedy(w) ? 330 : 200)) { Q.go = false; Q.rest = now; stop(b); return true; }
          if (now - Q.at > 22 || Q.legs > 12) return end(6); if (!had) Q.legs++; if (!escape(b)) return end(3);          // cornered: fight
        }
        if (near > (Q.far || 330) + 40 && now - Q.at > 1.5) { Q.go = false; Q.rest = now; stop(b); return true; } walk(b, dt, D); D.sprint = true; if (G(w) && rounds(w) === 0 && spare(w) > 0 && near > 90) reload(b); return true;
      }
      // clear of them: door shut, wounds, magazine, breath. Shoot what comes, and off again if that isn't enough
      if (foe && !foe.down && dist(w, foe) < 230) return end(2); if (near < (w.use ? 74 : W(w) ? 105 : 115) && (z >= 0 || near < 50) || b.nr > 1) { let crowd = 0; if (z >= 0) for (let i = 0; i < C.horde.count; i++) if (C.horde.alive[i] && C.horde.team[i] !== MINE && Math.hypot(C.horde.x[i] - w.x, C.horde.y[i] - w.y) < 170) crowd++; if (crowd < 3 && z >= 0 && (rounds(w) > 2 || W(w))) return end(3); Q.go = true; Q.legs++; stop(b); if (now - Q.at > 40) return end(6); return true; }
      const cure = C.remedy(w), g = G(w), full = g ? g.magSize || g.cap || 6 : 0, low = g && spare(w) > 0 && rounds(w) < full * 0.7, puffed = W(w) && C.melee().m.st < 75; if (w.use) { if (near < 50) C.cancelUse(); else { D.x = D.y = 0; if (z >= 0) face(b, C.horde.x[z], C.horde.y[z]); return true; } }
      if (now - Q.rest > 25 || now - Q.rest > 2 && !cure && !low && !puffed && !C.gun().act) return end(1.5);
      if (z >= 0 && g && rounds(w) > 0 && !C.gun().act && zd < 215 && !(cure && near > 190)) { const x = C.horde.x[z], y = C.horde.y[z]; face(b, x, y); b.foe = true; shoot(b, x, y, zd); b.foe = foe; return true; } C.trigger(false);
      if (brace(b, dt, D, foe) || shutIn(b, dt, D, 60)) return true; stop(b); if (z >= 0) face(b, C.horde.x[z], C.horde.y[z]); else face(b, ...ahead(b, null)); if (cure && near > 170) C.use(cure); else if (low && !C.gun().act) reload(b); return true;
    }
    /** a crowd round that zombie (or that place): nobody with a blade walks into it */
    const thick = (x, y, n = 4) => C.zeds(x, y, 60, n);
    /** the nearest zombie, but not one a friend nearer to it is already dealing with, unless it's close: their fire gets spread over the pack */
    function pickZed(b) {
      const w = b.w, H = C.horde, z = C.nearZed(w.x, w.y, 215, b.zed);
      if (b.aid && !(z >= 0 && Math.hypot(H.x[z] - w.x, H.y[z] - w.y) < 42)) { const v = b.aid.w; let q = -1, bd = 50; for (let i = 0; i < H.count; i++) { if (!H.alive[i] || H.team[i] === MINE || H.down[i]) continue; const d = Math.hypot(H.x[i] - v.x, H.y[i] - v.y) - (H.atk[i] ? 14 : 0); if (d < bd && C.open(w.x, w.y, H.x[i], H.y[i])) { bd = d; q = i; } } if (q >= 0) return q; }
      if (z < 0 || men.length < 2) return z; const d0 = Math.hypot(H.x[z] - w.x, H.y[z] - w.y), claimed = i => men.some(m => m !== b && m.zed === i && !out(m.w) && Math.hypot(H.x[i] - m.w.x, H.y[i] - m.w.y) < Math.hypot(H.x[i] - w.x, H.y[i] - w.y) + 1); if (d0 < 66 || !claimed(z)) return z;
      let best = z, bd = d0 + 70; for (let i = 0; i < H.count; i++) { if (!H.alive[i] || H.team[i] === MINE || H.down[i] || i === z) continue; const d = Math.hypot(H.x[i] - w.x, H.y[i] - w.y) - (i === b.zed ? 10 : 0); if (d < bd && d < 215 && !claimed(i) && C.open(w.x, w.y, H.x[i], H.y[i])) { bd = d; best = i; } } return best;
    }

    // ------------------------------------------------------------ doors: shut behind them, locked, and held with a shoulder when somebody is at them
    /** a door close by that's being beaten on: against it, from inside. One to a door. True while at it */
    function brace(b, dt, D, foe) {
      const w = b.w; if (foe && dist(w, foe) < 150 || w.vit.hp < 25) return b.holdD = null, false; let d = b.holdD; if (d && (!d.shut || d.gone || now - (hitAt.get(d) || -9) > 3.5)) d = b.holdD = null;
      if (!d) { let bd = 96; for (const q of C.doors.around(w.x - 96, w.y - 96, w.x + 96, w.y + 96)) if (q.shut && !q.planks && now - (hitAt.get(q) || -9) < 1.5) { const e = Math.hypot(q.cx - w.x, q.cy - w.y); if (e < bd && !C.outdoors(w.x, w.y) && !men.some(m => m !== b && m.holdD === q && !out(m.w)) && (e < 30 || C.open(w.x, w.y, q.cx - q.px * 12 * -C.doors.side(q, w.x, w.y), q.cy - q.py * 12 * -C.doors.side(q, w.x, w.y)))) { bd = e; d = q; } } if (!d) return false; b.holdD = d; b.holdS = C.doors.side(d, w.x, w.y) || 1; }
      const s = b.holdS, off = ((w.x - d.cx) * d.px + (w.y - d.cy) * d.py) * s, along = Math.abs((w.x - d.cx) * d.py - (w.y - d.cy) * d.px); C.trigger(false); face(b, d.cx - d.px * s * 20, d.cy - d.py * s * 20);
      if (off < 0) { b.holdD = null; return false; } if (off > 26 || along > 14) { setGoal(b, d.cx + d.px * s * 18, d.cy + d.py * s * 18, {near: 6, run: true}); if (b.path) { walk(b, dt, D); return true; } }
      stop(b); const ex = d.cx + d.px * s * 8 - w.x, ey = d.cy + d.py * s * 8 - w.y, e = Math.hypot(ex, ey) || 1; if (!C.braced(w, d)) { D.x = ex / e; D.y = ey / e; } else if (!d.locked && !d.broken && now > (b.lockT || 0) && C.doors.isInside(d, w.x, w.y)) { b.lockT = now + 0.7; C.lockDoor(d); } else if (rounds(w) < (G(w) ? (G(w).magSize || 6) * 0.6 : 0)) reload(b); return true;
    }
    /** a door standing open next to where they're about to sit still: shut it, lock it. Not in a friend's face. True while at it */
    function shutIn(b, dt, D, far = 80) {
      const w = b.w; if (C.outdoors(w.x, w.y)) return b.shutD = null, false; let d = b.shutD; if (d && (d.gone || d.shut && (d.locked || d.broken || !C.doors.isInside(d, w.x, w.y)))) d = b.shutD = null;
      if (!d && now > (b.shutT || 0)) { b.shutT = now + 1; let bd = far; for (const q of C.doors.around(w.x - far, w.y - far, w.x + far, w.y + far)) { if (q.planks || q.shut && (q.locked || q.broken || !C.doors.isInside(q, w.x, w.y)) || q.swornT > now) continue; const e = Math.hypot(q.cx - w.x, q.cy - w.y); if (e < bd && C.open(w.x, w.y, q.cx + q.px * 10 * C.doors.side(q, w.x, w.y), q.cy + q.py * 10 * C.doors.side(q, w.x, w.y)) && !men.some(m => m !== b && !out(m.w) && (m.shutD === q || C.outdoors(m.w.x, m.w.y) && Math.hypot(m.w.x - q.cx, m.w.y - q.cy) < 110))) { bd = e; d = q; } } b.shutD = d; b.shutS = d ? C.doors.side(d, w.x, w.y) || 1 : 1; b.shutE = now + 5; }
      if (!d) return false; if (now > b.shutE) { d.swornT = now + 12; b.shutD = null; return false; }
      const s = b.shutS, x = d.cx + d.px * s * 17, y = d.cy + d.py * s * 17, e = Math.hypot(x - w.x, y - w.y); C.trigger(false); if (e > 9) { setGoal(b, x, y, {near: 7, run: true}); if (!b.path) { d.swornT = now + 12; b.shutD = null; return false; } walk(b, dt, D); return true; }
      stop(b); face(b, d.cx, d.cy); if (now > (b.lockT || 0)) { b.lockT = now + 0.6; if (!d.shut) C.shutDoor(d); else C.lockDoor(d); } return true;
    }
    /** everybody who can keeps the trigger down for this long, then lets the barrels cool */
    const barrage = (secs, rest) => { ev.barrage = now + secs; ev.barT = ev.barrage + rest; }, pouring = b => now < (ev.barrage || 0) && fitOf(b.w).sup >= 0.5 && (b.duty === 'base' || b.duty === 'watch' || b.duty === 'fort');
    const exposed = w => seen(tileOf(w.x), tileOf(w.y));
    /** the ways out of where you are, apart from the side most of us are on */
    function exits(K) {
      const L = []; if (C.outdoors(K.x, K.y)) return L; for (const d of C.doors.around(K.x - 190, K.y - 190, K.x + 190, K.y + 190).concat(C.doors.panes(K.x - 190, K.y - 190, K.x + 190, K.y + 190).filter(q => !q.glass))) { const x = d.cx === undefined ? mid(d.tx) : d.cx, y = d.cy === undefined ? mid(d.ty) : d.cy; if (Math.hypot(x - K.x, y - K.y) > 190) continue; const near = men.filter(b => !out(b.w) && b.duty !== 'watch' && Math.hypot(b.w.x - x, b.w.y - y) < 90).length; L.push([near * 60 + Math.hypot(x - K.x, y - K.y), {x, y, d}]); } return L.sort((a, b) => a[0] - b[0]).slice(0, 3).map(q => q[1]).filter(q => exitSpot(q));
    }
    function exitSpot(q) {
      if (q.spot && now < q.spotT) return q.spot; q.spot = null; q.spotT = now + 4; let bs = -1e9;
      for (let k = 0; k < 40; k++) { const a = k / 40 * TAU, r = 70 + (k % 4) * 28, x = q.x + Math.cos(a) * r, y = q.y + Math.sin(a) * r, tx = tileOf(x), ty = tileOf(y); if (C.at(tx, ty) || murk(tx, ty) || !C.outdoors(x, y) || !C.open(x, y, q.x + Math.cos(a) * 13, q.y + Math.sin(a) * 13)) continue; let wall = 0; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (C.at(tx + i, ty + j) === 1) wall++; const s = wall * 8 - (seen(tx, ty) ? 14 : 0) - Math.abs(r - 100) * 0.08 + R() * 4; if (s > bs) { bs = s; q.spot = [mid(tx), mid(ty)]; } }
      return q.spot;
    }

    // ------------------------------------------------------------ buildings worth holding
    let homes = null, homesOf = null;
    const inside = (tx, ty) => tx > 0 && ty > 0 && tx < C.mw - 1 && ty < C.mh - 1 && !C.outdoors(mid(tx), mid(ty));
    /** every building with a door: its rooms, its outside doors, and its posts: a window each, with a place beside it where you can't be seen from outside */
    function houses() {
      const key = C.map(); if (homesOf === key) return homes; homesOf = key; if (HOMES.key === key && HOMES.doors === C.doors.doors) return homes = HOMES.L.map(B => ({...B, posts: B.posts.map(p => ({...p}))})); homes = []; const n = C.mw * C.mh, id = new Int32Array(n), wall = c => C.at(c % C.mw, (c / C.mw) | 0) === 1 || C.at(c % C.mw, (c / C.mw) | 0) === 2, dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      const room = (tx, ty) => inside(tx, ty) && !C.at(tx, ty) || !!C.doorAt(tx, ty) && C.doorAt(tx, ty).glass === undefined && (inside(tx - 1, ty) && inside(tx + 1, ty) && !C.at(tx - 1, ty) && !C.at(tx + 1, ty) || inside(tx, ty - 1) && inside(tx, ty + 1) && !C.at(tx, ty - 1) && !C.at(tx, ty + 1));
      for (let c = 0; c < n; c++) {
        if (id[c] || wall(c) || !room(c % C.mw, (c / C.mw) | 0) || C.doorAt(c % C.mw, (c / C.mw) | 0)) continue; const Q = [c], B = {k: homes.length + 1, tiles: Q, doors: [], posts: [], x: 0, y: 0}; id[c] = B.k;
        for (let k = 0; k < Q.length; k++) { const qx = Q[k] % C.mw, qy = (Q[k] / C.mw) | 0; B.x += mid(qx); B.y += mid(qy); for (const [i, j] of dirs) { const e = idx(qx + i, qy + j); if (!id[e] && !wall(e) && room(qx + i, qy + j)) { id[e] = B.k; Q.push(e); } } }
        B.x /= Q.length; B.y /= Q.length; homes.push(B);
      }
      const at = (tx, ty) => homes[id[idx(tx, ty)] - 1];
      for (const d of C.doors.doors) for (const [i, j] of dirs) { const B = at(d.tx + i, d.ty + j); if (B && !id[idx(d.tx, d.ty)]) B.doors.push({d, x: mid(d.tx + i), y: mid(d.ty + j), out: [-i, -j]}); }
      for (const w of C.doors.windows) for (const [i, j] of dirs) {
        const B = at(w.tx + i, w.ty + j); if (!B || C.at(w.tx - i, w.ty - j)) continue; const px = w.tx + i, py = w.ty + j; let best = null;
        for (const [a, b] of [[j, i], [-j, -i], [j + i, i + j], [-j + i, -i + j]]) { const tx = px + a, ty = py + b; if (C.at(tx, ty) || at(tx, ty) !== B) continue; const s = C.at(tx - i, ty - j) === 1 ? 2 : C.at(tx - i, ty - j) === 2 ? 0 : 1; if (!best || s > best.s) best = {s, x: mid(tx), y: mid(ty)}; }
        if (best) B.posts.push({x: best.x, y: best.y, px: mid(px), py: mid(py), out: [-i, -j], win: w, fort: true});
      }
      homes = homes.filter(B => B.doors.length && B.posts.length); for (const B of homes) B.id = id; HOMES = {key, doors: C.doors.doors, L: homes.map(B => ({...B, posts: B.posts.map(p => ({...p}))}))}; return homes;
    }
    const inHouse = (B, x, y) => B.id[idx(tileOf(x), tileOf(y))] === B.k;
    /** who holds the building, and for how long. They don't come looking for you then: you know where they are, they know where you'll come from */
    function hold1(up, cx, cy) {
      if (ev.fort && ev.fort.hold) return; if (bent === 'attack' && !ev.fort && ev.band !== 'broken') return; const F = ev.fort; if (F) { if (ev.band === 'high' && !F.z) F.until = Math.min(F.until, now + 8); const K = lead, broke = K && inHouse(F.B, K.w.x, K.w.y) && now - K.t < 4, far = K && Math.hypot(K.x - F.B.x, K.y - F.B.y) > 620; if (now > F.until || broke || far || !F.who.some(b => up.includes(b))) { ev.fort = null; ev.fortT = now + rnd(16, 32); for (const b of up) if (b.duty === 'fort') { b.until = 0; b.spot = b.post = null; } } return; }
      if (now < (ev.fortT || 0) || !lead) return; ev.fortT = now + rnd(9, 18); const sits = ev.band === 'low', C1 = up.filter(b => (b.camps || sits) && fitOf(b.w) !== FIT.melee && !b.dry); if (!C1.length || R() > (sits ? 0.8 : ev.band === 'high' ? 0.2 : 0.55)) return; const seenNow = now - lead.t < 5;
      let best = null, bs = 1e9; for (const B of houses()) { const d = Math.hypot(B.x - cx, B.y - cy), you = Math.hypot(B.x - lead.x, B.y - lead.y); if (d > 520 || you > 560 || inHouse(B, lead.w.x, lead.w.y) || C.zeds(B.x, B.y, 70, 6) || seenNow && d > you + 40) continue; const s = d + Math.max(0, 130 - you) * 1.5; if (s < bs) { bs = s; best = B; } } if (!best) return;
      // mostly those who like it; if that's most of the squad, everybody with a gun
      const who = C1.length * 2 >= up.length ? up.filter(b => fitOf(b.w) !== FIT.melee) : C1; ev.fort = {B: best, until: now + rnd(50, 110), who}; best.posts.forEach(p => { p.by = null; });
    }
    /** traps on the ground: a sharp eye spots them (once looked at, that's it, seen or not), and tells whoever is near. With nothing going on, a skilled one takes it apart */
    function lookOut(b) {
      const L = C.works.list; if (!L.length || now < (b.trapT || 0)) return; b.trapT = now + 0.35; const w = b.w; if (!w.wary) { w.wary = new Set(); b.missed = new Set(); }
      for (const p of L) {
        if (!p.D.trap || p.k === 'decoy' || w.wary.has(p.id) || b.missed.has(p.id)) continue; const d = Math.hypot(p.x - w.x, p.y - w.y); if (d > 74 || !C.open(w.x, w.y, p.x, p.y)) continue; const hid = p.veil || p.k === 'pit' || p.k === 'looseboards' ? 0.35 : p.k === 'landmine' ? 0.7 : p.D.wire ? 0.75 : 1;
        if (R() > (0.18 + 0.62 * b.skill) * (0.6 + 0.5 * Lv().wit) * hid * (C.lit(p.x, p.y) < 0.2 ? 0.4 : 1)) { b.missed.add(p.id); continue; } w.wary.add(p.id); for (const m of men) if (m !== b && !out(m.w) && dist(m.w, w) < 110) (m.w.wary || (m.missed = new Set(), m.w.wary = new Set())).add(p.id);
      }
    }
    /** nothing going on, and a trap right there: somebody who knows how takes it apart. True while at it */
    function defuse(b, foe, beast) {
      const w = b.w; if (w.use && w.use.at) { if (foe || beast) { C.cancelUse(); return false; } stop(b); C.trigger(false); return true; } if (foe || beast || b.skill < 0.55 || !w.wary || !w.wary.size || now < (b.defT || 0) || lead && now - lead.t < 3) return false;
      b.defT = now + 1; for (const p of C.works.list) if (p.D.trap && p.st !== 'sprung' && p.st !== 'bloody' && w.wary.has(p.id) && Math.hypot(p.x - w.x, p.y - w.y) < 34 && !men.some(m => m !== b && m.w.use && m.w.use.at)) { stop(b); C.trigger(false); if (C.handWork(p.x, p.y, 2.4, 'trapset', () => { if (!p.dead) C.works.undo(p); })) return true; }
      return false;
    }
    /** holding a house with time to spare: boards over the windows nobody shoots out of, planks across the locked doors. They bring enough for a few */
    function boardUp(b, F, dt, D, foe, beast) {
      const w = b.w, B = F.B; if (w.use && w.use.at) { if (foe || beast) { C.cancelUse(); return false; } stop(b); C.trigger(false); return true; } if (F.wood === undefined) F.wood = 2 + (R() * 3 | 0);
      if (foe || beast || F.wood <= 0 || lead && now - lead.t < 2.5 || F.nailer && F.nailer !== b && !out(F.nailer.w) && F.nailer.duty === 'fort') return false; if (b.post && b.post.win && F.who.filter(m => !out(m.w) && m.duty === 'fort').length < 2 && now < F.until - 9e9) return false;
      let job = F.job; if (!job || job.door && (job.door.planks || !job.door.shut) || job.win && job.win.boards) {
        job = F.job = null; let bs = 1e9; for (const q of B.doors) if (q.d.shut && q.d.locked && !q.d.planks && !q.d.broken) { const s = Math.hypot(q.x - w.x, q.y - w.y); if (s < bs) { bs = s; job = {door: q.d, x: q.x, y: q.y, cx: q.d.cx, cy: q.d.cy, k: 'doorplanks'}; } }
        for (const q of B.posts) if (!q.win.boards && !(q.by && !out(q.by.w) && q.by.duty === 'fort' && q.by.post === q) && B.posts.filter(o => o !== q && !o.win.boards).length >= 2) { const s = Math.hypot(q.x - w.x, q.y - w.y) + 30; if (s < bs) { bs = s; job = {win: q.win, x: q.x, y: q.y, cx: mid(q.win.tx), cy: mid(q.win.ty), k: 'boards'}; } }
        if (!job) { F.wood = 0; F.nailer = null; return false; } F.job = job;
      }
      F.nailer = b; const e = Math.hypot(job.x - w.x, job.y - w.y); if (e > 11) { setGoal(b, job.x, job.y, {near: 7, shy: 0.3}); if (!b.path) { F.wood--; F.job = null; F.nailer = null; return false; } walk(b, dt, D); C.trigger(false); return true; }
      stop(b); face(b, job.cx, job.cy); C.handWork(job.cx, job.cy, 2.6, 'hammer', () => { F.wood--; F.job = null; F.nailer = null; const s = C.works.can(job.k, job.cx, job.cy, false, w, false); if (!s.no) C.works.place(job.k, s, w); }); return true;
    }
    /** a post for this one: a window that looks towards you, not taken; with three or more in there, somebody faces the likeliest door */
    function postFor(b, F) {
      const K = F.z || lead, w = b.w, B = F.B, free = q => !q.by || q.by === b || out(q.by.w) || q.by.duty !== 'fort' || q.by.post !== q; let best = null, bs = -1e9;
      for (const q of B.posts) { if (!free(q) || q.win.boards) continue; const d = K ? Math.hypot(K.x - q.px, K.y - q.py) || 1 : 1, look = K ? (q.out[0] * (K.x - q.px) + q.out[1] * (K.y - q.py)) / d : 0; let s = look * 7 - Math.hypot(w.x - q.x, w.y - q.y) / 45 + (b.post === q ? 2.5 : 0) + R() * 0.6 + (q.win.glass ? 0 : 0.8); for (const o of B.posts) if (o !== q && o.by && o.by !== b && !free(o) && Math.hypot(o.px - q.px, o.py - q.py) < 20) s -= 5; if (s > bs) { bs = s; best = q; } }
      const n = F.who.filter(m => !out(m.w) && m.duty === 'fort').length, guard = F.who.find(m => m.post && m.post.door && !out(m.w) && m.duty === 'fort');
      if ((n >= 3 && (!guard || guard === b) && (fitOf(w).push > 0.6 || F.who[F.who.length - 1] === b || guard === b)) || !best) {
        let D = null, ds = 1e9; for (const q of B.doors) { const v = (K ? Math.hypot(K.x - q.x, K.y - q.y) : 0) + (q.d.locked ? 60 : 0); if (v < ds) { ds = v; D = q; } }
        if (D) { let p = null, ps = -1e9; for (const c of B.tiles) { const tx = c % C.mw, ty = (c / C.mw) | 0, x = mid(tx), y = mid(ty), d = Math.hypot(x - D.x, y - D.y); if (C.at(tx, ty) || C.doorAt(tx, ty) || d < 26 || d > 90 || !C.open(x, y, D.x, D.y)) continue; const off = Math.abs((x - D.x) * D.out[1] - (y - D.y) * D.out[0]); const s = Math.min(off, 30) / 6 - Math.abs(d - 52) / 14 + (C.at(tx + 1, ty) === 1 || C.at(tx - 1, ty) === 1 || C.at(tx, ty + 1) === 1 || C.at(tx, ty - 1) === 1 ? 1.5 : 0) + R(); if (s > ps) { ps = s; p = {x, y, px: x, py: y, out: D.out, door: D, fort: true, open: true}; } } if (p) return p; }
      }
      if (best) best.by = b; return best;
    }

    // ------------------------------------------------------------ ammunition and things worth picking up
    const rounds = w => { const it = w.inv.hand, g = G(w); if (!g) return 0; if (it.tubes) return it.tubes.filter(Boolean).length; let n = (it.mag ? it.mag.rounds : 0) + (it.rounds || 0) + (it.chamber ? 1 : 0); return n; };
    const spare = w => { const g = G(w); if (!g) return 0; let n = 0; if (w.inv.hand.tubes) { for (const it of w.inv.all()) if (C.Inv.def(it).shell) n++; return n; } if (g.mag) for (const m of w.inv.mags(g.mag)) n += m.it.rounds; else for (const it of w.inv.all()) if (it.key === g.ammo) n += it.n; else if (g.speedloader && it.key === g.speedloader) n += it.rounds || 0; return n; };
    const low = b => { const g = G(b.w); return !!g && rounds(b.w) + spare(b.w) < (g.magSize || 6) * 0.8; };
    const wantsLoot = b => now > (b.lootT || 0) && (low(b) || b.greed > 0.5);
    const useful = (b, it) => { const g = G(b.w), D = C.Inv.def(it), H = b.w.inv; if (b.w.half) return D.cat === 'Medical' && ![...H.all()].some(q => q.key === it.key) ? 2.5 : 0; if (g && (it.key === g.mag && it.rounds > (g.magSize || 10) * 0.3 || it.key === g.ammo && !g.mag)) return 9; if (D.gun && (b.dry || !g && b.role !== 'brute') && gunLoaded(it)) return 8; if (D.cat === 'Medical' && ![...H.all()].some(q => q.key === it.key)) return b.role === 'medic' ? 4 : 2.5; if (D.boom && [...H.all()].filter(q => C.Inv.def(q).boom).length < 3) return b.role === 'demo' ? 4 : 2; return 0; };
    const gunLoaded = it => it.tubes ? it.tubes.some(Boolean) : (it.mag ? it.mag.rounds : 0) + (it.rounds || 0) > 3;
    function prize(b, poor) {
      let best = null, bs = poor ? 0 : 2; const w = b.w;
      const judge = (x, y, v, o) => { const d = Math.hypot(x - w.x, y - w.y); if (murk(tileOf(x), tileOf(y)) || d > (poor ? 330 : 200) || !v) return; const s = v - d / 60 - (exposed({x, y}) && lead && now - lead.t < 8 ? 4 : 0); if (s > bs) { bs = s; best = o; } };
      for (const q of C.folk) if (dead(q) && q !== C.you() && q !== w && !(q.brain && q.brain.helper && q.brain.helper.duty === 'rescue')) { let v = 0; for (const it of q.inv.all()) v = Math.max(v, useful(b, it)); judge(q.x, q.y, v, {body: q}); }
      for (const e of C.items) if (e.rest && !e.live && Math.abs(e.x - w.x) < 330 && Math.abs(e.y - w.y) < 330) judge(e.x, e.y, useful(b, e.it), {item: e});
      return best;
    }

    // ------------------------------------------------------------ where to stand
    /** a place to fight from: hidden from where you are, a step away from a place you can be shot from. o: {want, face (angle round you), wide, close} */
    function perch(b, o) {
      const w = b.w, K = lead, f = fitOf(w), tx0 = tileOf(w.x), ty0 = tileOf(w.y), ax = o.ax === undefined ? w.x : o.ax, ay = o.ay === undefined ? w.y : o.ay, RT = o.r || 11, found = [], cxt = tileOf(ax), cyt = tileOf(ay);
      for (let ty = cyt - RT; ty <= cyt + RT; ty++) for (let tx = cxt - RT; tx <= cxt + RT; tx++) {
        if (tx < 1 || ty < 1 || tx >= C.mw - 1 || ty >= C.mh - 1 || C.at(tx, ty) || seen(tx, ty) || barred(tx, ty) || murk(tx, ty)) continue;
        if (C.at(tx + 1, ty) !== 1 && C.at(tx - 1, ty) !== 1 && C.at(tx, ty + 1) !== 1 && C.at(tx, ty - 1) !== 1) continue;
        const x = mid(tx), y = mid(ty), dk = Math.hypot(x - K.x, y - K.y); if (dk < f.near * 0.8 || dk > f.far * 1.15 || !inView(x, y, K, f === FIT.sniper ? 1.5 : 0.94)) continue; let px = 0, py = 0, ps = -1e9;
        for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (C.at(tx + i, ty + j) || !seen(tx + i, ty + j)) continue; const s = (i ? 1 : 0.9) + R() * 0.2; if (s > ps) { ps = s; px = tx + i; py = ty + j; } } if (ps < -1e8) continue;
        const a = Math.atan2(y - K.y, x - K.x); let s = -Math.abs(dk - Math.min(f.far, f.best * far1())) / 22 - Math.hypot(x - ax, y - ay) / 30 - Math.hypot(tx - tx0, ty - ty0) * 0.3 + R() * 1.5 * b.sway + (b.legs && b.legs.on ? ((x - w.x) * b.legs.x + (y - w.y) * b.legs.y) / (Math.hypot(x - w.x, y - w.y) + 8) * 2.5 : 0);
        if (o.face !== undefined) s -= Math.abs(wrap(a - o.face)) * 4.5; for (const m of men) if (m !== b && !out(m.w)) { const g = m.spot || m.w, dm = Math.hypot((m.spot ? m.spot.x : g.x) - x, (m.spot ? m.spot.y : g.y) - y); if (dm < 30) s -= 7; else if (dm < 60) s -= 1.5; const da = Math.abs(wrap(Math.atan2(m.w.y - K.y, m.w.x - K.x) - a)); if (da > 0.6 && da < 2.4) s += 0.7; } if (dens && dens[idx(tx, ty)]) s -= 4;
        if (!lane({w: {x: mid(px), y: mid(py), inv: w.inv}, skill: b.skill, me: w}, K.x, K.y)) s -= now < (b.noLane || 0) ? 9 : 4;
        found.push({x, y, px: mid(px), py: mid(py), s});
      }
      found.sort((p, q) => q.s - p.s); for (let k = 0; k < found.length && k < 14; k++) if (C.open(found[k].px, found[k].py, K.x, K.y)) return found[k];      // (they can really shoot from there)
      return null;
    }
    /** nowhere to hide: at least a fair distance, a clear shot, and not in line with a friend */
    function stand(b, face) { const w = b.w, K = lead, f = fitOf(w); let best = null, bs = -1e9; for (let k = 0; k < 26; k++) { const a = (face === undefined ? Math.atan2(w.y - K.y, w.x - K.x) : face) + rnd(-0.9, 0.9), r = ev.murk ? rnd(KEEP * 0.75, Math.max(KEEP * 1.35, f.best)) : rnd(f.near, f.best * 1.2) * far1(), x = K.x + Math.cos(a) * r, y = K.y + Math.sin(a) * r; if (C.at(tileOf(x), tileOf(y)) || murk(tileOf(x), tileOf(y)) || C.blocked(x, y) || !inView(x, y, K, 0.94)) continue; let s = -Math.hypot(x - w.x, y - w.y) / 40 + (b.legs && b.legs.on ? ((x - w.x) * b.legs.x + (y - w.y) * b.legs.y) / (Math.hypot(x - w.x, y - w.y) + 8) * 1.5 : 0) + (C.open(x, y, K.x, K.y) ? 3 : 0) + R() - (now < (b.noLane || 0) && !lane({w: {x, y, inv: w.inv}, skill: b.skill, me: w}, K.x, K.y) ? 6 : 0); for (const m of men) if (m !== b && !out(m.w) && Math.hypot(m.w.x - x, m.w.y - y) < 34) s -= 4; if (s > bs) { bs = s; best = {x, y, px: x, py: y, open: true}; } } return best; }
    /** the nearest place you can't see, away from you */
    function hide(b, from) {
      const w = b.w, K = from || lead; if (!K) return null; let best = null, bs = -1e9; const tx0 = tileOf(w.x), ty0 = tileOf(w.y);
      for (let j = -9; j <= 9; j++) for (let i = -9; i <= 9; i++) { const tx = tx0 + i, ty = ty0 + j; if (tx < 1 || ty < 1 || tx >= C.mw - 1 || ty >= C.mh - 1 || C.at(tx, ty) || barred(tx, ty) || murk(tx, ty)) continue; const x = mid(tx), y = mid(ty); if (from ? C.open(from.x, from.y, x, y) && Math.hypot(x - from.x, y - from.y) < from.r : seen(tx, ty)) continue; const s = -Math.hypot(i, j) * 1.2 + Math.min(12, Math.hypot(x - K.x, y - K.y) / 18) * (from ? 0.4 : 1) - (dens && dens[idx(tx, ty)] ? 6 : 0) + R(); if (s > bs) { bs = s; best = {x, y, px: x, py: y}; } }
      return best;
    }

    // ------------------------------------------------------------ one of them, every frame
    function setGoal(b, x, y, o = {}) { if (b.goal && Math.hypot(b.goal.x - x, b.goal.y - y) < 7 && b.path && now < b.goalT) { Object.assign(b.goal, {run: o.run, walk: o.walk}); return; } if (budget <= 0 && (b.path || spent > 7)) return; if (!o.brave && murk(tileOf(x), tileOf(y))) { b.goal = b.path = null; return; } budget--; b.goal = Object.assign({x, y}, o); b.goalT = now + rnd(1.6, 2.6); { const t0 = performance.now(); b.path = route(b.w.x, b.w.y, x, y, {shy: o.shy, max: o.max}); if ((spent += performance.now() - t0) > 4) budget = 0; } b.pi = 1; /* a few milliseconds of looking a frame; the others get their turn in the next one */ if (!b.path) { b.fail = (b.fail || 0) + 1; b.goal = null; nogo.set(idx(tileOf(x), tileOf(y)), now + 20); } else b.fail = 0; }
    /** the other way round somebody, but not again for a moment: no dancing on the spot */
    const flip = (b, secs = 1) => { if (now < (b.flipT || 0)) return false; b.flipT = now + rnd(0.8, 1.5) * secs; b.hand *= -1; return true; };
    /** the legs follow the head with a little weight to them: what was started is kept up for a moment (a step, a direction, a run),
     *  unless something urgent comes up. Without this every change of mind shows as a twitch */
    function legs(b, dt, D) {
      const w = b.w, l = Math.hypot(D.x, D.y), L = b.legs || (b.legs = {x: 0, y: 0, on: false, t: 9, run: false, rt: 9, turnT: 9}), hand = W(w) && b.foe, urgent = b.flee || b.run && b.run.go || b.hopA !== undefined || hand && b.ans || w.blindT > 0.5, q1 = hand ? 0.5 : 1; L.t += dt; L.rt += dt; L.turnT += dt;
      let on = l > 0.2, x = on ? D.x / l : 0, y = on ? D.y / l : 0, m = Math.min(1, l);
      if (!urgent) {
        if (on && !L.on && L.t < 0.3 * q1) on = false;                                                                              // only just stopped: stay there a moment
        else if (!on && L.on && L.t < 0.22 * q1 && !C.blocked(w.x + L.x * 7, w.y + L.y * 7)) { on = true; x = L.x; y = L.y; m = 0.8; }     // only just set off: finish the step
        else if (on && L.on && x * L.x + y * L.y < -0.25) { if (L.turnT < 0.55 * q1 || (L.want = (L.want || 0) + dt) < 0.12 * q1) { if (C.blocked(w.x + L.x * 7, w.y + L.y * 7)) on = false; else { x = L.x; y = L.y; } } else { L.turnT = 0; L.want = 0; } } else L.want = 0;
        if (on && L.on) { const c = x * L.x + y * L.y; if (c > -0.25 && c < 0.995) { const k = Math.min(1, dt * (hand ? 22 : 14)), X = L.x + (x - L.x) * k, Y = L.y + (y - L.y) * k, q = Math.hypot(X, Y) || 1; if (!C.blocked(w.x + X / q * 6, w.y + Y / q * 6)) { x = X / q; y = Y / q; } } }
        if (on && D.sprint !== L.run && L.on) { if (L.rt < 0.8 * q1) D.sprint = L.run; else L.rt = 0; } else if (on && !L.on) L.rt = 0;
      }
      if (on !== L.on) { L.on = on; L.t = 0; if (!on) L.turnT = 9; } if (on) { L.x = x; L.y = y; L.run = D.sprint; } D.x = on ? x * m : 0; D.y = on ? y * m : 0; if (!on) D.sprint = false;
    }
    const stop = b => { b.goal = null; b.path = null; }, stop2 = b => { b.want = null; };
    /** walk the route: always towards the furthest point of it that can be reached in a straight line. Opens doors, kicks in locked ones */
    function walk(b, dt, D) {
      const w = b.w; D.x = D.y = 0; D.sprint = false; if (!b.goal || !b.path) return false; const P = b.path, g = b.goal; if (Math.hypot(g.x - w.x, g.y - w.y) < (g.near || 5)) { stop(b); return true; }
      while (b.pi < P.length - 1 && Math.hypot(P[b.pi][0] - w.x, P[b.pi][1] - w.y) < 8) b.pi++; let k = Math.min(b.pi, P.length - 1); for (let q = Math.min(P.length - 1, k + 5); q > k; q--) if (straight(w.x, w.y, P[q][0], P[q][1])) { k = q; break; } b.pi = Math.max(b.pi, k);
      const [px, py] = P[k], l = Math.hypot(px - w.x, py - w.y) || 1; let dx = (px - w.x) / l, dy = (py - w.y) / l;
      for (let q = Math.max(0, k - 1); q <= Math.min(P.length - 1, k + 1); q++) { const tx = tileOf(P[q][0]), ty = tileOf(P[q][1]), fence = C.low(tx, ty); if (fence && q >= k - 1 && Math.hypot(P[q][0] - w.x, P[q][1] - w.y) < 25) { if (!w.shove && now > (b.doorT || 0)) { b.doorT = now + 0.3; C.kick(fence); } b.doorway = now; dx *= 0.25; dy *= 0.25; continue; } if (C.at(tx, ty) !== 3 || Math.hypot(P[q][0] - w.x, P[q][1] - w.y) > 27) continue; const d = C.doorAt(tx, ty); if (d && !w.shove && now > (b.doorT || 0)) { b.doorT = now + 0.35; if (d.planks) { if (!w.use) C.kick(d); } else if (d.locked && !(C.doors.isInside(d, w.x, w.y) && !d.broken)) C.kick(d); else { if (d.locked) C.doors.unlock(d); C.openDoor(d); } b.doorway = now; } if (d && (d.locked || d.planks)) { dx *= 0.2; dy *= 0.2; } }
      // a trap they've seen: they give it a little room, and step over it if there's no other way
      if (w.wary && w.wary.size) for (const p of C.works.list) if (w.wary.has(p.id)) { const ex = w.x - p.x, ey = w.y - p.y, e = Math.hypot(ex, ey), r = p.D.wire ? 24 : 20; if (e < r && e > 0.1) { const k3 = (r - e) / r * 1.1; dx += ex / e * k3; dy += ey / e * k3; } }
      // round each other, not through
      for (const m of C.folk) if (m !== w && !m.down) { const ex = w.x - m.x, ey = w.y - m.y, e = Math.hypot(ex, ey); if (e < 20 && e > 0.1) { const k2 = (20 - e) / 20; dx += ex / e * k2 * 0.8 - dy * k2 * 0.5 * b.hand; dy += ey / e * k2 * 0.8 + dx * k2 * 0.5 * b.hand; } }
      D.x = dx; D.y = dy; if (g.walk && !g.run) { const m = Math.hypot(dx, dy) || 1; D.x = dx / m; D.y = dy / m; } D.sprint = !!g.run; b.heading = Math.atan2(dy, dx);
      // stuck?
      b.stuck += dt; if (b.stuck > 0.7) { const m = Math.hypot(w.x - b.lx, w.y - b.ly); b.lx = w.x; b.ly = w.y; b.stuck = 0; if (m < 5 && !w.shove && now - (b.doorway || -9) > 1) { b.tries++; b.goalT = 0; b.path = route(w.x, w.y, g.x, g.y, {shy: 0}); b.pi = 1; b.jink = now + 0.35; b.jinkA = R() * TAU; if (b.tries > 3 || !b.path) { stop(b); b.tries = 0; b.spot = null; } } else b.tries = 0; }
      if (now < (b.jink || 0)) { D.x = Math.cos(b.jinkA); D.y = Math.sin(b.jinkA); }
      return false;
    }
    const face = (b, x, y) => { b.want = [x, y]; };
    /** turn towards what they want to look at, at the speed a wrist can, with the aim wandering round it */
    function turn(b, dt, D) {
      const w = b.w, L = Lv(), q = b.want || (b.heading !== undefined ? [w.x + Math.cos(b.heading) * 60, w.y + Math.sin(b.heading) * 60] : [w.x + Math.cos(b.aim) * 60, w.y + Math.sin(b.aim) * 60]), dx = q[0] - w.x, dy = q[1] - w.y, d = Math.max(12, Math.hypot(dx, dy)), a = Math.atan2(dy, dx), da = wrap(a - b.aim), sp = (4.5 + 7 * b.skill) * L.turn * (Math.abs(da) > 1.2 ? 1.5 : 1) * (!lead && !b.foe ? 0.4 : 1);
      b.aim = wrap(b.aim + clamp(da * Math.min(1, dt * (9 + 8 * b.skill)), -sp * dt, sp * dt)); b.off = Math.abs(wrap(a - b.aim));
      // the error: big when they've just seen you, settling with skill; bigger while moving, hurt, shot at, or with you running across
      b.errW += dt * (1.3 + 0.8 * b.sway); const g = w._.gun, tgt = b.foe && b.foe !== true ? b.foe : null, cross = tgt ? Math.abs(tgt.vx * -dy + tgt.vy * dx) / d : 0;
      const base = (0.12 - 0.08 * b.skill) + (b.fresh || 0) * (0.34 - 0.16 * b.skill) + Math.hypot(w.vx, w.vy) / 100 * 0.04 + C.sup(w) * (0.09 - 0.05 * b.nerve) + cross / 100 * (0.075 - 0.05 * b.skill) + (w.blindT > 0 ? 0.5 : 0) + (w.stagger > 0 ? 0.1 : 0); b.fresh = Math.max(0, (b.fresh || 0) - dt / ((1.25 - 0.8 * b.skill) / L.settle));
      // several of them on the same person at once: each a little less precise, or a squad would be an instant death
      // (the first few on you aim to hit, the rest mostly keep your head down; the places change hands as people duck and reload)
      let ahd = 0; if (tgt) { if (b.onT !== tgt || now - (b.fired || 0) > 1.6) { b.onT = tgt; b.onAt = now; } for (const m of men) if (m !== b && m.foe === tgt && m.onAt < b.onAt && !m.away && m.fired && now - m.fired < 1.2) ahd++; }
      { const q = tgt || lead && lead.w; b.away = !!q && !!G(w) && G(w).kind !== 'sniper' && !inView(w.x, w.y, q); }
      // the darker it is where they are, the more of it is guesswork
      const dim = tgt && tgt.lit !== undefined ? clamp(1 - tgt.lit / 0.55, 0, 1) : 0;
      const amp = (dim * (0.1 + base * 1.5) + (b.away ? base * 1.8 + 0.17 : ahd >= L.sharp ? base * 1.5 + 0.075 : base * (1 + 0.12 * ahd))) * L.err; b.errA = amp;                       // (how wide of the mark they shoot: friends that near the line are in the way)
      const e = amp * (Math.sin(b.errW * 2.1) * 0.62 + Math.sin(b.errW * 3.7 + 1.3) * 0.38); D.tx = w.x + Math.cos(b.aim + e) * d; D.ty = w.y + Math.sin(b.aim + e) * d; b.want = null;
    }
    /** are they (about) on that player's screen? From further off they do shoot, but wildly; only marksmen hit anything from there */
    const inView = (x, y, f, k = 1) => !!(f.brain || f.w && f.w.brain) || Math.abs(x - f.x) < 228 * k && Math.abs(y - f.y) < 126 * k;
    /** nobody of ours in the way (or right behind who they're shooting at)? */
    function lane(b, x, y, extra = 90) { const w = b.w, wide = G(w) && G(w).pellets ? 0.13 : 0.075, dx = x - w.x, dy = y - w.y, d = Math.hypot(dx, dy) || 1; for (const m of C.folk) { if (m === w || m === b.me || m.team !== MINE || dead(m)) continue; const ex = m.x - w.x, ey = m.y - w.y, t = (ex * dx + ey * dy) / d; if (t < 2 || t > d + extra) continue; const s = Math.abs(ex * dy - ey * dx) / d; if (s < 11 - 1.5 * b.skill + t * Math.max(wide * (1.1 - 0.35 * b.skill), (b.errA || 0) * 0.95) || Math.abs((ex + m.vx * 0.25) * dy - (ey + m.vy * 0.25) * dx) / d < 9) return false; } return true; }
    /** a friend in the way of keeping your head down: past him then, a little beside where you are */
    function past(b, x, y) { if (lane(b, x, y)) return [x, y]; const w = b.w, l = Math.hypot(x - w.x, y - w.y) || 1, nx = -(y - w.y) / l, ny = (x - w.x) / l; for (const o of [16, -16, 30, -30, 46, -46]) if (lane(b, x + nx * o, y + ny * o)) return [x + nx * o, y + ny * o]; return [x, y]; }
    /** pull the trigger the way their weapon and temper want it: bursts, pauses, aimed single shots */
    function shoot(b, x, y, d, o = {}) {
      const w = b.w, g = w._ ? C.gun() : null, Gd = G(w), it = w.inv.hand; if (!Gd) return false; const f = fitOf(w); g.ads = d > f.ads && !b.hip || Gd.kind === 'sniper'; if (g.act && g.act.kind !== 'load') { C.trigger(false); return false; }
      if (rounds(w) === 0) { C.trigger(false); reload(b); return false; }
      if (it.tubes && (d < 85 || risky(b, C.Inv.def(it.tubes[it.at] || it.tubes.find(Boolean)).shell, x, y))) { C.trigger(false); if (d < 85) swap(b); return false; }                    // (not that close, and not among friends)
      const tol = Math.atan2(o.wide ? 26 : 9, d) + (o.wide ? 0.05 : 0.02); if (b.off > tol || !lane(b, x, y) || g.raise < 0.8) { C.trigger(false); if (!lane(b, x, y)) { b.shift = now + 0.5; if ((b.laneT = (b.laneT || 0) + C.dt()) > 0.9 + 0.8 * b.patience) { b.laneT = 0; b.spot = null; b.arr = false; b.noLane = now + 4; } } return false; }
      b.laneT = 0;
      if (Gd.kind === 'sniper' && g.adsK < 0.85) { C.trigger(false); return false; }
      if (now < b.restT) { C.trigger(false); return false; }
      // automatic up close and when they're pouring it on, single shots at a distance
      if (now > (b.modeT || 0) && Gd.modes.length > 1) { const m = Gd.modes.indexOf(d < 115 || pouring(b) ? 'auto' : d > 165 ? 'semi' : ''); if (m >= 0 && m !== (it.mode || 0)) { it.mode = m; b.modeT = now + 1.5; } }
      const auto = C.mode(it, Gd) === 'auto'; const pour = pouring(b); if (pour && b.shots <= 0) b.shots = Math.round(rnd(12, 26)); else if (b.shots <= 0) b.shots = Math.max(1, Math.round(rnd(...f.burst) * b.burst * Lv().burst * (d < 60 ? 1.5 : 1) * (o.wide ? 1.4 : 1)));
      const was = rounds(w) + (it.spent || 0) * 0; if (auto) C.trigger(true); else { b.pressT -= C.dt(); if (b.pressT <= 0 && g.cd <= 0) { C.trigger(false); C.trigger(true); b.pressT = 60 / Gd.rpm + rnd(0.03, 0.16) * b.pace; } }
      const shot = b.lastR === undefined ? 0 : Math.max(0, b.lastR - rounds(w)); void was; b.shots -= shot; b.lastR = rounds(w); if (shot) { if (o.wide || lead) ev.cover = now; b.fired = now; }
      if (b.shots <= 0 && shot) { b.restT = now + rnd(...f.pause) * (pour ? 0.3 : 1) * b.patience * (d > 120 ? 1.4 : 1) / Lv().burst; C.trigger(false); } return true;
    }
    function reload(b) {
      const w = b.w, g = G(w); if (!g || C.gun().act || w.use) return;
      if (w.inv.hand.tubes) { C.trigger(false); if (rounds(w) >= 6 || now < (b.shellT || 0)) return; if (spare(w) <= 0) { if (rounds(w) === 0) swap(b); return; } b.shellT = now + 0.75; C.feedShell(); b.lastR = undefined; return; }
      if (rounds(w) >= (g.magSize || g.cap || 6)) return;
      if (spare(w) <= 0) { if (rounds(w) === 0) swap(b); return; } C.trigger(false); b.lastR = undefined; C.reload();
    }
    /** the other weapon out: a sidearm with something in it, or whatever they can hit you with */
    function swap(b, melee) {
      if (now < (b.swapT || 0)) return; b.swapT = now + 1.2; const w = b.w, L = [...w.inv.all()].filter(it => it !== w.inv.hand), guns = L.filter(it => C.gunOf(it) && (gunLoaded(it) || (() => { const g = C.gunOf(it); return g.mag && w.inv.mags(g.mag).some(m => m.it.rounds > 0); })())), bl = L.filter(it => C.meleeOf(it)); const it = melee ? bl[0] || null : guns[0] || bl[0]; if (it) { C.hold(it); b.lastR = undefined; b.dry = !C.gunOf(it); } else b.dry = true;
    }

    /** gun or blade? With rounds left it's the gun. Those who like a blade take it out right up close, at somebody who is reloading or has no gun to answer with, and
     *  for a tiki or two; with an empty gun and somebody in their face another gun comes first, if there is one, and a blade when there isn't. The gun comes back when it opens up again */
    function stance(b, foe, z, zd) {
      const w = b.w; if (now < (b.stnT || 0) || w.use || w.nade || w.toss > 0 || w.shove || C.gun().act && C.gun().act.kind === 'load' || now < (b.tossAt || 0) || b.duty === 'rescue' || b.duty === 'finish' || b.duty === 'heal' || C.swinging()) return;
      const L = [...w.inv.all()], g = G(w), M = W(w), d = foe && !foe.down ? dist(w, foe) : 1e9, armed = foe && C.gunOf(foe.inv.hand), few = z >= 0 && !C.zeds(w.x, w.y, 95, 4), calm = d > 170 || !C.open(w.x, w.y, foe.x, foe.y);
      if (g) {
        const it = L.find(q => q !== w.inv.hand && C.meleeOf(q)); if (!it) return; const empty = rounds(w) === 0, all = rounds(w) + spare(w), thin = all < (g.magSize || g.cap || 6) * 1.5, others = men.filter(m => m !== b && !out(m.w) && W(m.w)).length, crowdOk = others < 1;
        const clear = d < 1e8 && C.open(w.x, w.y, foe.x, foe.y), sure = clear && d < 58 && empty && now > (b.swapT || 0) && L.some(q => q !== w.inv.hand && C.gunOf(q) && gunLoaded(q)); if (sure) { swap(b); b.stnT = now + 1; return; }
        const reach = !b.likes ? (empty ? all ? 34 : 48 : 0) : armed ? (empty ? 60 : C.busy(foe) ? 52 : 24) : 75;
        const go = clear && d < reach && (crowdOk || d < 26 && empty) || calm && z >= 0 && (few && zd < (b.likes ? 62 : 46) && (b.likes || thin || (b.w.id.length + b.hand + z) % 3 === 0) || empty && zd < 60);      // (one or two tikis aren't worth a bullet; with nothing left there's no choice)
        if (!go) return;
        if (C.hold(it)) { b.gunIt = L.find(q => C.gunOf(q) && q !== it && gunLoaded(q)) || null; b.lastR = undefined; b.stnT = now + rnd(1.6, 2.6); if (d < 1e8) { b.duty = 'rush'; b.until = now + 4; b.goal = b.path = null; b.spot = null; } }
      } else if (M) {
        const it = L.find(q => q !== w.inv.hand && C.gunOf(q) && (gunLoaded(q) || C.gunOf(q).mag && w.inv.mags(C.gunOf(q).mag).some(m => m.it.rounds > 0))); if (!it) return;
        const keep = b.role === 'brute' ? d < (armed ? 85 : 260) || d > 1e8 : d < (armed ? b.likes ? 50 : 36 : b.likes ? 100 : 48) || calm && z >= 0 && few && zd < 75; if (keep) { b.farT = 0; return; } if (!b.farT) { b.farT = now; return; } if (now - b.farT < (d < 1e8 ? 0.35 : 1.8)) return;
        C.letGo(); if (C.hold(it)) { b.farT = 0; b.dry = false; b.lastR = undefined; b.stnT = now + rnd(1.2, 2); if (b.duty === 'rush') { b.duty = 'base'; b.spot = null; } }
      }
    }

    /** the frame: runs as this person (game.js as()) */
    function act(b, dt) {
      if (b.once && !dead(b.w)) { b.once = false; b.saved = true; }                        // (brought back once; not over and over)
      const w = b.w, D = w.drive, L = Lv(), g = C.gun(); D.x = D.y = 0; D.sprint = false; g.ads = false;
      if (w.down) { C.trigger(false); C.letGo(); stop(b); b.out = false; b.foe = null; if (dead(w) && b.duty !== 'dead') b.duty = 'dead'; return; }
      if ((b.eyeT -= dt) <= 0) { b.eyeT = 0.09 + R() * 0.05; eyes(b); }
      if (w.vit.hp < b.hurtHp - 2) { b.fresh = Math.max(b.fresh || 0, 0.35 * (1 - b.nerve)); if (w.foe && !dead(w.foe) && !w.foe.hid && w.foe.team !== MINE) tell(w.foe, 0.8); b.hitT = now; } b.hurtHp = w.vit.hp; b.cool -= dt;
      // who, right now: a person in sight, or the dead when they're the nearer trouble
      let foe = null, fs = 1e9; for (const [f] of b.sees) { if (dead(f) || !spotted(b, f) || f.safeT > 0) continue; const d = dist(w, f), s = d + (f.down ? 400 : 0) - (b.foe === f ? 30 : 0); if (s < fs) { fs = s; foe = f; } }
      if (foe !== b.foeWas) { if (foe) { b.fresh = Math.max(b.fresh || 0, now - (b.hadT || -9) > 2 ? 1 : 0.4); } b.foeWas = foe; } if (foe) b.hadT = now; else b.reactT = rnd(0.16, 0.42) * L.react * (1.35 - 0.7 * b.skill);
      // a stranger somebody walks up to stands still and looks at him
      if (own.peace && !foe && b.guest && !dead(b.guest) && dist(w, b.guest) < 86 && !C.zeds(w.x, w.y, 90, 1)) { C.trigger(false); stop(b); face(b, b.guest.x, b.guest.y); return; }
      if ((b.zT = (b.zT || 0) - dt) <= 0 || b.zed >= 0 && !C.horde.alive[b.zed]) { b.zT = 0.12; b.zed = pickZed(b); }
      const z = b.zed, zd = z >= 0 ? Math.hypot(C.horde.x[z] - w.x, C.horde.y[z] - w.y) : 1e9, fd = foe && !foe.down ? dist(w, foe) : 1e9;
      const beast = zd < 30 || zd < fd / (now - (b.hitT || -9) < 1.5 && fd < 1e8 ? 2.2 : 1.2) && (zd < 135 || inView(w.x, w.y, {x: C.horde.x[z], y: C.horde.y[z]}));      // (whoever is nearer, people first when it's about even, and more so while they're being shot at)
      b.foe = foe;
      stance(b, foe, z, zd); const M = W(w); if (!M && !G(w) && !w.nade && w.toss <= 0 && now >= (b.tossAt || 0) && now > (b.emptyT || 0)) { b.emptyT = now + 0.5; if (b.main && [...w.inv.all()].includes(b.main) && b.main !== w.inv.hand) C.hold(b.main); else { b.swapT = 0; swap(b); } }
      // ---- things that can't wait
      if (dodge(b, D)) { turn(b, dt, D); return; }
      if (b.run && flight(b, dt, D, foe, z, zd)) { turn(b, dt, D); return; }
      if (w.use && !w.use.at && !w.use.who) { if (mending(b, dt, D, foe, zd)) { turn(b, dt, D); return; } }
      else if (w.use) { const hot = foe && dist(w, foe) < 90 || zd < 32; if (hot) C.cancelUse(); else { if (w.use.who) face(b, w.use.who.x, w.use.who.y); else if (w.use.at) face(b, ...w.use.at); else if (lead) face(b, lead.x, lead.y); turn(b, dt, D); return; } }
      if (w.nade) { face(b, b.toss[0], b.toss[1]); b.aim = Math.atan2(b.toss[1] - w.y, b.toss[0] - w.x); turn(b, dt, D); D.tx = b.toss[0]; D.ty = b.toss[1]; 
        // the arm goes back, and waits for friends to be clear of it. If they never are, the pin goes back in (a burning fuse can't wait that long)
        if (w.nade.ready && b.off < 0.25 && !w.nade.go) { b.waitN = (b.waitN || 0) + dt; const k = w.nade.kind; if (!risky(b, k, b.toss[0], b.toss[1]) || w.nade.lit && w.nade.fuse < 1.7) { w.nade.go = true; b.back = true; if (k !== 'smoke') ev.zone = {x: b.toss[0], y: b.toss[1], r: reachR(k), until: now + (w.nade.lit ? w.nade.fuse + 0.3 : w.nade.K.fuse + 0.9), by: b}; } else if (b.waitN > 3.5 && !w.nade.lit) { C.putBack(); ev.zone = null; b.tossAt = 0; b.cool = rnd(3, 6); } } return; }
      if (b.back && w.toss <= 0) { b.back = false; if (b.main && [...w.inv.all()].includes(b.main)) C.hold(b.main); b.lastR = undefined; }
      if (now < (b.tossAt || 0) && C.boomOf(w.inv.hand)) { face(b, b.toss[0], b.toss[1]); turn(b, dt, D); b.waitN = 0; if (risky(b, C.Inv.def(w.inv.hand).boom, b.toss[0], b.toss[1])) return; C.arm(); return; }
      if (w.blindT > 0.5) { C.trigger(false); C.letGo(); if (now > (b.groT || 0)) { b.groT = now + 0.5; b.groA = R() * TAU; } D.x = Math.cos(b.groA) * 0.6; D.y = Math.sin(b.groA) * 0.6; if (M && M.bullets) C.guard(true); turn(b, dt, D); return; }
      if (M) { if (brawl(b, dt, D, foe, z, zd)) return; } else {
        if (melee.near(b, foe, zd, z)) { /* a shove buys room */ }
        if (beast) { const x = C.horde.x[z], y = C.horde.y[z]; face(b, x, y); b.foe = true; if (rounds(w) === 0 && spare(w) === 0) swap(b); if (C.open(w.x, w.y, x, y)) shoot(b, x, y, zd); else C.trigger(false); if (rounds(w) === 0) reload(b); if (zd < (b.giving ? 78 : 58) && !(b.duty === 'fort' && ev.fort && (inHouse(ev.fort.B, w.x, w.y) ? !inHouse(ev.fort.B, x, y) : ev.fort.z && b.path && zd > 16))) { b.giving = true; const l = zd || 1; D.x = (w.x - x) / l; D.y = (w.y - y) / l; if (C.blocked(w.x + D.x * 12, w.y + D.y * 10)) { const s = b.hand; [D.x, D.y] = [-D.y * s, D.x * s]; } turn(b, dt, D); return; } b.giving = false; b.foe = foe; } else b.giving = false;
      }
      if ((b.think -= dt) <= 0) { b.think = 0.16 + R() * 0.1; b.idea = null; }
      if (b.duty !== 'heal' && b.duty !== 'rescue' && b.duty !== 'finish' && !(foe && dist(w, foe) < 60)) { throwing(b, foe); if (now < (b.tossAt || 0) && C.boomOf(w.inv.hand)) return; }
      // over to a friend who has them on top of him: near enough to help, not on his toes
      if (b.aid && !foe) { const v = b.aid.w, e = dist(w, v), near1 = M ? 22 : 62; if (e > near1 && !(!M && e < 150 && b.zed >= 0 && C.open(w.x, w.y, v.x, v.y) && lane(b, C.horde.x[b.zed], C.horde.y[b.zed]))) { setGoal(b, v.x, v.y, {near: near1 - 4, run: e > 90, brave: true}); if (b.path) { walk(b, dt, D); if (!beast) { C.trigger(false); face(b, v.x, v.y); } turn(b, dt, D); return; } } }
      lookOut(b); if (b.duty !== 'fort' && defuse(b, foe, beast)) { turn(b, dt, D); return; }
      ACTS[b.duty] ? ACTS[b.duty](b, dt, D, foe, beast) : ACTS.base(b, dt, D, foe, beast);
      // too close for a gun: back off, shooting, along whatever way is free. Somebody storming in with a shotgun doesn't, nor does whoever holds a house
      if (!M && foe && !foe.down && !beast && b.duty !== 'finish' && b.duty !== 'rescue' && b.duty !== 'heal' && b.duty !== 'fort') {
        const d = dist(w, foe), f = fitOf(w), keepOff = f.near * (b.duty === 'rush' ? 0.6 : C.meleeOf(foe.inv.hand) ? 1.5 : 1) * (0.85 + 0.3 * b.patience / 1.7) * far1(); if (d < keepOff) { const a0 = Math.atan2(w.y - foe.y, w.x - foe.x); let go = null; for (const s of [0, 0.7, -0.7, 1.3, -1.3]) { const a = a0 + s * b.hand; if (!C.blocked(w.x + Math.cos(a) * 14, w.y + Math.sin(a) * 12) && !C.blocked(w.x + Math.cos(a) * 26, w.y + Math.sin(a) * 22)) { go = a; break; } } if (go !== null) { D.x = Math.cos(go); D.y = Math.sin(go); D.sprint = false; if (b.goal && b.duty !== 'flank') b.goal = b.path = null; } }
      }
      // something of ours is about to land over there: wait for it
      { const Z = ev.zone; if (Z && now < Z.until && !(Z.by === b && w.nade)) { const e = Math.hypot(w.x - Z.x, w.y - Z.y); if (e < Z.r * 1.02 && !beast && C.open(Z.x, Z.y, w.x, w.y)) { const l = e || 1, ax = (w.x - Z.x) / l, ay = (w.y - Z.y) / l; D.sprint = false; if (!C.blocked(w.x + ax * 9, w.y + ay * 8)) { D.x = ax; D.y = ay; } else { D.x = -ay * b.hand; D.y = ax * b.hand; } } } if (Z && now < Z.until && (D.x || D.y)) { const nx = w.x + D.x * 22, ny = w.y + D.y * 22, d1 = Math.hypot(nx - Z.x, ny - Z.y); if (d1 < Z.r * 1.05 && d1 < Math.hypot(w.x - Z.x, w.y - Z.y)) { D.x = D.y = 0; D.sprint = false; } } }
      // a friend is in the way of the shot: a step to the side
      if (now < (b.shift || 0) && !D.x && !D.y && lead) { const a = Math.atan2(lead.y - w.y, lead.x - w.x) + Math.PI / 2 * b.hand; if (!C.blocked(w.x + Math.cos(a) * 9, w.y + Math.sin(a) * 9)) { D.x = Math.cos(a); D.y = Math.sin(a); } else flip(b); }
      turn(b, dt, D);
    }

    // ---- what each duty comes down to
    /** shoot at whoever is in sight; if nobody is, keep them pinned where they were last seen. Returns true if there was something to do */
    function fight(b, foe, beast, sup) {
      const w = b.w; if (beast && !foe) return true; if (snip() && lead && fitOf(w) !== FIT.sniper && b !== ev.cover1 && Math.hypot(lead.x - w.x, lead.y - w.y) > 175) { C.trigger(false); return !!foe; }
      if (foe) { const d = dist(w, foe), f = fitOf(w); if (foe.down) { face(b, foe.x, foe.y); C.trigger(false); return true; } const t = d / 900; if (pouring(b) && !lane(b, foe.x, foe.y) && d > 60) { const [x, y] = past(b, foe.x, foe.y); if (x !== foe.x) { face(b, x, y); shoot(b, x, y, d, {wide: true}); return true; } } face(b, foe.x + foe.vx * t, foe.y + foe.vy * t); if (d < f.far * (inView(w.x, w.y, foe) ? 1.25 : 1.75)) shoot(b, foe.x, foe.y, d); else C.trigger(false); return true; }
      const K = lead; if (sup && K && !K.w.down && now - K.t < (pouring(b) ? 16 : 5 + 4 * fitOf(w).sup) && now - K.t > 0.25 && G(w) && spare(w) > (G(w).magSize || 6) * (pouring(b) ? 0.3 : 0.6)) { const pr = pouring(b) ? 2.6 : 1; let x = K.x + Math.sin(b.errW) * 6 * pr, y = K.y + Math.cos(b.errW * 1.3) * 5 * pr;
        [x, y] = past(b, x, y);
        const d = Math.hypot(x - w.x, y - w.y), q = C.reach(w.x, w.y, x, y); if (q > d - (pr > 1 ? 52 : 34) && d < fitOf(w).far * 1.5) { face(b, x, y); shoot(b, x, y, d, {wide: true}); return true; } }
      // can't see a thing in there: a burst now and then into about where they must be, more of them just after a shot came out of it
      if (K && ev.murk && !K.w.down && G(w) && rounds(w) + spare(w) > (G(w).magSize || 6) * 0.7) {
        if (now > (b.bfT || 0)) { b.bfE = now + rnd(0.6, 1.9); b.bfT = b.bfE + rnd(1.8, 6) * b.patience * (now - K.t < 4 ? 0.35 : 1) * (fitOf(w).sup < 0.2 ? 3 : 1); b.bfO = [rnd(-32, 32), rnd(-26, 26)]; }
        if (now < b.bfE) { let x = K.x + b.bfO[0] + Math.sin(b.errW) * 14, y = K.y + b.bfO[1] + Math.cos(b.errW * 1.3) * 11; [x, y] = past(b, x, y); const d = Math.hypot(x - w.x, y - w.y); if (d > 40 && d < fitOf(w).far * 1.6 && C.reach(w.x, w.y, x, y) > d - 60) { face(b, x, y); shoot(b, x, y, d, {wide: true}); return true; } }
      }
      C.trigger(false); return false;
    }
    /** in cover: lean out, shoot, lean back; reload and patch up behind it */
    function hold(b, dt, D, foe, beast, sup) {
      const w = b.w, s = b.spot, g = C.gun(), Gd = G(w), hurt = now - (b.hitT || -9) < 1.2, pinned = C.sup(w) > 0.45 + b.nerve * 0.5 || hurt && b.nerve < 0.75, pour = pouring(b) && !pinned && !hurt, need = Gd && rounds(w) < Math.max(1, (pour ? 0 : 1) * (Gd.magSize || 6) * (0.12 + 0.4 * b.tidy * (foe ? 0.2 : 1))) && spare(w) > 0, act0 = !!g.act;
      if (pour && !need && !act0) { if (!b.out) { b.out = true; b.shots = 0; } b.peek = Math.max(b.peek, 0.5); }
      if (b.out) { b.peek -= dt; if (need && (!foe || rounds(w) === 0) || act0 || pinned && !s.open || b.peek <= 0) { b.out = false; b.peek = rnd(0.35, 1.3) * b.patience * (men.some(m => m !== b && m.out) ? 1.25 : 0.7); } }
      else { b.peek -= dt; if (need && !act0) reload(b); else if (b.peek <= 0 && !act0 && !pinned) { b.out = true; b.peek = rnd(1.1, 2.6) * (0.6 + b.nerve * 0.7) * (fitOf(w) === FIT.sniper ? 1.7 : 1); b.shots = 0; } }
      if (snip() && lead) { const d = Math.hypot(lead.x - w.x, lead.y - w.y); if (fitOf(w) === FIT.sniper) { if (b.fired && b.fired !== b.relF) { b.relF = b.fired; b.out = false; b.peek = rnd(1, 2.2); if (R() < 0.55) { b.spot = null; return; } } } else if (d > 175 && !(b === ev.cover1 && now < (ev.crossing || 0))) b.out = false; }      // (one shot, down again, and not from the same place twice)
      let tx = b.out ? s.px : s.x, ty = b.out ? s.py : s.y;
      if (s.open && foe) { b.stT = (b.stT || 0) - dt; if (b.stT <= 0) { b.stT = rnd(1.1, 2.6); const a = Math.atan2(foe.y - w.y, foe.x - w.x) + Math.PI / 2, o = b.stO ? 0 : (R() < 0.5 ? -1 : 1) * rnd(14, 30) * (0.5 + 0.6 * b.sway), x = s.px + Math.cos(a) * o, y = s.py + Math.sin(a) * o; b.stO = o && straight(w.x, w.y, x, y) ? [x - s.px, y - s.py] : null; } if (b.stO) { tx += b.stO[0]; ty += b.stO[1]; } }
      const d = Math.hypot(tx - w.x, ty - w.y); if (d > (b.legs && b.legs.on ? 2.5 : 6)) { D.x = (tx - w.x) / d * Math.min(1, d / 5); D.y = (ty - w.y) / d * Math.min(1, d / 5); if (C.blocked(w.x + D.x * 3, w.y + D.y * 3) && d > 20) b.spot = null; }
      
      if (foe) b.blankT = 0; else if (b.out && lead && !s.fort && !ev.murk && now - lead.t > 1.5) { b.blankT = (b.blankT || 0) + dt; if (b.blankT > 2.2 * b.patience) { b.blankT = 0; b.spot = null; b.out = false; return; } }
      if (!fight(b, foe, beast, sup && b.out)) { if (s.fort) { const a = Math.atan2(s.out[1], s.out[0]) + Math.sin(b.errW * 0.45) * 0.75; face(b, w.x + Math.cos(a) * 80, w.y + Math.sin(a) * 80); } else if (lead) face(b, lead.x, lead.y); }
      if (!b.out && !foe && !act0 && idleHeal(b)) return;
    }
    const zdOf = b => b.zed >= 0 && C.horde.alive[b.zed] ? Math.hypot(C.horde.x[b.zed] - b.w.x, C.horde.y[b.zed] - b.w.y) : 1e9;
    /** is this a place to see to a wound? 0: yes, 1: somebody might see him there, 2: they're on to him right now */
    function peril(b, foe, zd) {
      const w = b.w; if (zd < 48 || foe && !foe.down && (C.gunOf(foe.inv.hand) || dist(w, foe) < 130) || now - (b.hitT || -9) < 0.9 || C.sup(w) > 0.55 || C.foul(w.x, w.y, 7)) return 2;
      for (const f of C.folk) if (f.team !== MINE && !f.down && !f.hid && !(f.safeT > 0) && dist(w, f) < 150 && C.open(w.x, w.y, f.x, f.y)) return 2;          // (somebody that close is heard, whichever way he looks)
      return zd < 100 || foe && !foe.down || lead && !lead.w.down && now - lead.t < 9 && exposed(w) ? 1 : 0;
    }
    /** bandaging, swallowing, injecting: he goes on walking to somewhere safer, and drops it when it gets hot (unless it's as good as done). False: dropped, get on with the fight */
    function mending(b, dt, D, foe, zd) {
      const w = b.w, u = w.use, left = Math.max(0, (u.dur || 2) - (u.t || 0)), p = peril(b, foe, zd); if (p === 2 && left > 0.45 || p === 1 && left > 2.2 && now - (b.menT || 0) > 1.5 && exposed(w)) { C.cancelUse(); b.fixT = now + rnd(1.4, 2.6); b.menS = null; if (b.duty === 'heal') { b.spot = null; b.hideT = 0; } return false; }
      C.trigger(false); if (p || b.duty === 'heal' && !b.arr) { if (!b.menS && budget > 0) { budget--; b.menS = b.duty === 'heal' && b.spot || hide(b); } } const s = b.menS; if (s && Math.hypot(s.x - w.x, s.y - w.y) > 9) { setGoal(b, s.x, s.y, {shy: 2, near: 7}); if (b.path) walk(b, dt, D); else b.menS = null; D.sprint = false; }
      if (lead && now - lead.t < 12) face(b, lead.x, lead.y); else if (!D.x && !D.y) face(b, ...ahead(b, null)); return true;
    }
    /** something to put right, and a quiet moment for it */
    function treat(b, foe) { const w = b.w; if (w.use || now < (b.fixT || 0) || now - (b.hitT || -9) < 1.3 || peril(b, foe, zdOf(b))) return false; const r = C.remedy(w); if (!r) return false; b.menS = null; b.menT = now; b.arr = false; return C.use(r) !== false; }
    /** a minute behind cover and something wrong with them: see to it */
    function idleHeal(b) { const w = b.w; if (w.use || now < (b.fixT || 0)) return false; b.fixT = now + 0.6; if (peril(b, b.foe && b.foe !== true ? b.foe : null, zdOf(b))) return false; b.menS = null; b.menT = now; if (w.vit.hp < 70 || w.bleeding > 0.05 || C.ill(w)) { const r = C.remedy(w); if (r) return C.use(r); } return false; }
    const ACTS = {
      /** shoulder to shoulder against the dead: hold the place in the line, shoot what comes. Falling back, one half walks while the other half keeps shooting */
      line(b, dt, D, foe, beast) {
        const w = b.w, Q = ev.line, s = b.slotP; if (!Q || !s) { b.duty = 'search'; b.until = 0; return ACTS.search(b, dt, D, foe, beast); } if (foe) fight(b, foe, beast, false);
        const d = Math.hypot(s.x - w.x, s.y - w.y), cover = b.half < 2 && b.half !== Q.first && now - Q.movT < 1.3 && b.zed >= 0 && men.some(m => m !== b && m.duty === 'line' && m.half === Q.first && !out(m.w));
        if (d > (b.arr ? 16 : 7) && !cover) { b.arr = false; setGoal(b, s.x, s.y, {near: 5, run: d > 60 && (!beast || b.half === 2)}); if (!b.path) b.slotP = {x: w.x, y: w.y}; else walk(b, dt, D); } else { if (!cover) { b.arr = true; } stop(b); }
        const g = G(w), full = g && (g.magSize || g.cap || 6), z = b.zed, zd = z >= 0 ? Math.hypot(C.horde.x[z] - w.x, C.horde.y[z] - w.y) : 1e9;
        // topping up: not all at the same time, and not with one of them at your throat
        if (g && !C.gun().act && spare(w) > 0 && (rounds(w) === 0 || rounds(w) < full * 0.45 && zd > 95 && men.filter(m => m !== b && m.w._.gun.act && !out(m.w)).length < Math.max(1, men.length >> 1))) reload(b);
        if (!foe && !beast) { C.trigger(false); if (zd > 180 && idleHeal(b)) return; const i = b.half < 2 ? (b.half - 0.5) * 0.5 : 0; face(b, w.x + Math.cos(Q.a + i) * 80, w.y + Math.sin(Q.a + i) * 80); }
      },
      /** getting to a sniper: from cover to cover, across the open only when he has just fired, is looking elsewhere, or can't see for smoke, and then flat out and never straight */
      stalk(b, dt, D, foe, beast) {
        const w = b.w, K = lead; if (!K || !snip()) { b.duty = 'base'; b.until = 0; return ACTS.base(b, dt, D, foe, beast); } const d = Math.hypot(K.x - w.x, K.y - w.y), f = fitOf(w), vw = K.w;
        if (d < 125 && (foe || C.open(w.x, w.y, K.x, K.y)) || beast && d < 200) { b.duty = f.push >= 0.7 || b.aggr > 0.6 ? 'rush' : 'base'; b.until = now + 4; b.goal = b.path = null; b.spot = null; return ACTS[b.duty](b, dt, D, foe, beast); }
        // close now, and out of sight: wait a moment for the others, so he can't deal with one at a time
        const mates = men.filter(m => m !== b && !out(m.w) && (m.duty === 'stalk' || m.duty === 'rush')), last = d < 165 && !exposed(w); if (last && mates.some(m => dist(m.w, K) > 190) && (b.lastT = (b.lastT || 0) + dt) < 5) { stop(b); C.trigger(false); face(b, K.x, K.y); if (rounds(w) < (G(w) && G(w).magSize || 6) * 0.8) reload(b); return; }
        if (!b.goal || !b.path || Math.hypot(b.goal.x - (b.stX || 0), b.goal.y - (b.stY || 0)) > 1 || Math.hypot(K.x - (b.stK || [0, 0])[0], K.y - (b.stK || [0, 0])[1]) > 90) {
          if (budget <= 0) { stop(b); return; } const a = Math.atan2(w.y - K.y, w.x - K.x) + b.side * Math.min(1.3, d / 260), p = perch(b, {ax: K.x + Math.cos(a) * 80, ay: K.y + Math.sin(a) * 80, face: a, r: 7}), x = p ? p.x : K.x + Math.cos(a) * 60, y = p ? p.y : K.y + Math.sin(a) * 60;
          budget = Math.max(1, budget); b.goal = null; setGoal(b, x, y, {shy: 9, run: true, near: 9, max: 9000}); if (!b.path) setGoal(b, K.x, K.y, {shy: 6, run: true, near: 40, max: 9000}); if (!b.path) { b.side *= -1; b.duty = 'base'; b.until = now + 1.5; return ACTS.base(b, dt, D, foe, beast); } b.stX = b.goal.x; b.stY = b.goal.y; b.stK = [K.x, K.y];
        }
        b.goalT = Math.max(b.goalT, now + 0.5); const open = exposed(w), P = b.path; let ahead1 = false, run = 0, px = w.x, py = w.y; for (let q = b.pi; q < P.length && run < 46; q++) { run += Math.hypot(P[q][0] - px, P[q][1] - py); px = P[q][0]; py = P[q][1]; if (seen(tileOf(px), tileOf(py))) { ahead1 = true; break; } }
        const look = Math.abs(wrap(Math.atan2(w.y - vw.y, w.x - vw.x) - Math.atan2(vw.ay, vw.ax))), safe = now - ev.snipe.shot < 0.9 || b.sees.has(vw) && look > 0.7 || C.gunOf(vw.inv.hand) && b.sees.has(vw) && C.busy(vw) || smokeBetween(w.x, w.y, K.x, K.y);
        if (!open && ahead1 && now > (b.crossT || 0) && !safe) {
          b.waitS = (b.waitS || 0) + dt; stop2(b); D.x = D.y = 0; C.trigger(false); face(b, px, py); if (b.waitS > 0.5 && screen(b, K)) return; if (rounds(w) < (G(w) && G(w).magSize || 6) * 0.6) reload(b); else if (idleHeal(b)) return;
          if (b.waitS < 2.2 + 3 * b.patience * (1 - b.nerve * 0.5) && !(mates.some(m => now < (m.crossT || 0)))) return;                                               // (or when somebody else goes: he can only shoot one of them)
        }
        if (ahead1 || open) { if (now > (b.crossT || 0)) { b.crossT = now + 2.2; ev.crossing = now + 2.4; } } b.waitS = 0; walk(b, dt, D); D.sprint = true; b.want = null; C.trigger(false);
        if (open) { const z = Math.sin(now * 6.5 + b.errW) * 0.85, x = D.x - D.y * z, y = D.y + D.x * z; if (!C.blocked(w.x + x * 12, w.y + y * 12)) { const l = Math.hypot(x, y) || 1; D.x = x / l; D.y = y / l; } }
      },
      base(b, dt, D, foe, beast) {
        const w = b.w, K = lead; if (!K) return ACTS.search(b, dt, D, foe, beast);
        // nothing left to fight with: out of sight, and stay there until there is (somebody bold comes at you anyway, shoving)
        if (b.dry && !W(w) && rounds(w) === 0) { if (b.aggr > 0.6 && Math.hypot(K.x - w.x, K.y - w.y) < 130) { setGoal(b, K.x, K.y, {run: true, near: 12}); walk(b, dt, D); if (foe) face(b, foe.x, foe.y); return; } if (!b.spot && budget > 0) { budget--; b.spot = hide(b); } if (b.spot && exposed(b.spot)) b.spot = null; if (b.spot && Math.hypot(b.spot.x - w.x, b.spot.y - w.y) > 9) { setGoal(b, b.spot.x, b.spot.y, {run: true, shy: 2, near: 7}); walk(b, dt, D); } else face(b, K.x, K.y); return; }
        const f = fitOf(w), sup = f.sup > 0.4 || b.role === 'support';
        if (b.spot && (b.spot.open ? Math.hypot(K.x - b.spot.kx, K.y - b.spot.ky) > (ev.murk ? 130 : 80) : exposed(b.spot) && !ev.murk || murk(tileOf(b.spot.x), tileOf(b.spot.y))) && now > (b.reT || 0)) { b.reT = now + rnd(1.6, 3.2); b.spot = null; }
        if (!b.spot && budget > 0) { budget--; b.spot = holds() ? perch(b, {ax: post.x, ay: post.y, r: 9}) || stand(b) : ev.back ? perch(b, {ax: ev.back.x, ay: ev.back.y, r: 9}) || hide(b) || stand(b) : perch(b, {}) || perch(b, {ax: (w.x + K.x) / 2, ay: (w.y + K.y) / 2}) || stand(b); if (b.spot) { b.spot.kx = K.x; b.spot.ky = K.y; b.out = false; b.peek = rnd(0, 0.4); } }
        if (!b.spot && ev.murk && Math.hypot(K.x - w.x, K.y - w.y) < 230) { stop(b); if (!fight(b, foe, beast, sup)) face(b, K.x, K.y); if (murk(tileOf(w.x), tileOf(w.y))) { const a = Math.atan2(w.y - K.y, w.x - K.x); if (!C.blocked(w.x + Math.cos(a) * 9, w.y + Math.sin(a) * 9)) { D.x = Math.cos(a); D.y = Math.sin(a); } } return; }
        if (!b.spot) { setGoal(b, K.x, K.y, {shy: 1, near: ev.murk ? 180 : f.best, brave: true}); walk(b, dt, D); fight(b, foe, beast, sup); return; }
        const d = Math.hypot(b.spot.x - w.x, b.spot.y - w.y); if (d > 26 || !b.arr && d > 9) { b.arr = false; const run = d > 60 && !beast && (!foe || now - (b.hitT || -9) < 1.5 && b.nerve < 0.7 || dist(w, foe) < fitOf(w).near); setGoal(b, b.spot.x, b.spot.y, {shy: 2.2, run, near: 7}); if (!b.path) { b.spot = null; fight(b, foe, beast, sup); return; } if (walk(b, dt, D)) b.arr = true; if (!run || foe && dist(w, foe) < 60) fight(b, foe, beast, sup); else C.trigger(false); if (run && !foe) b.want = null; return; }
        b.arr = true; if (!foe && !beast && (brace(b, dt, D, foe) || b.camps && lead && now - lead.t > 1.2 && shutIn(b, dt, D, 60))) return; hold(b, dt, D, foe, beast, sup);
        if (now - (b.spotAt || 0) > rnd(9, 16) * b.patience) { b.spotAt = now; if (R() < 0.6) { b.spot = null; b.arr = false; } }                       // never in one window too long
      },
      flank(b, dt, D, foe, beast) {
        const w = b.w, K = lead; if (!K) return ACTS.search(b, dt, D, foe, beast); const f = fitOf(w);
        if (!b.spot && budget > 0) {
          budget--; let cx = 0, cy = 0, n = 0; for (const m of men) if (m !== b && !out(m.w) && (m.duty === 'base' || m.duty === 'watch')) { cx += m.w.x; cy += m.w.y; n++; } const a0 = n ? Math.atan2(cy / n - K.y, cx / n - K.x) : Math.atan2(w.y - K.y, w.x - K.x), a = a0 + b.side * rnd(1.2, 2.1), r = Math.min(f.best * far1(), 130);
          b.spot = perch(b, {ax: K.x + Math.cos(a) * r, ay: K.y + Math.sin(a) * r, face: a, r: 9}) || perch(b, {face: a, r: 14}) || stand(b, a); if (b.spot) { b.spot.kx = K.x; b.spot.ky = K.y; b.waitT = now + rnd(1.5, 3) * b.patience; }
        }
        if (!b.spot) { b.duty = 'base'; return; } if (Math.hypot(K.x - b.spot.kx, K.y - b.spot.ky) > 90) { b.spot = null; return; } const d = Math.hypot(b.spot.x - w.x, b.spot.y - w.y);
        if (d > 24 || !b.arr && d > 9) {
          b.arr = false; setGoal(b, b.spot.x, b.spot.y, {shy: 3.5, near: 7}); if (!b.path) { b.spot = null; b.side *= -1; if (b.fail > 2) b.duty = 'base'; fight(b, foe, beast, false); return; }
          // the next stretch is in the open: wait behind the corner until somebody is keeping your head down (or patience runs out), or lay smoke across it
          const bare = openAhead(b), safe = !exposed(w); if (bare > 1 && safe && now - ev.cover > 0.9 && men.some(m => m !== b && !out(m.w) && m.duty === 'base') && now < b.waitT) { if (now > (ev.barT || 0)) barrage(rnd(2.5, 4), 5); stop(b); face(b, K.x, K.y); if (rounds(w) < (G(w) ? (G(w).magSize || 6) * 0.6 : 0)) reload(b); return; }
          if (bare > 4 && safe && screen(b, K)) return; const run = (bare > 0 || exposed(w)) && !(foe && dist(w, foe) < 70); b.goal.run = run && !beast; walk(b, dt, D); if (!run) fight(b, foe, beast, false); else { C.trigger(false); b.want = null; } return;
        }
        b.arr = true; if (now - K.t < 4 && (b.aggr > 0.8 || K.busy && b.aggr > 0.5) && f.push > 0.3 && Math.hypot(K.x - w.x, K.y - w.y) < 150 && R() < dt * 0.5 * b.aggr) { b.duty = 'rush'; b.until = now + 5; b.goal = null; return; } hold(b, dt, D, foe, beast, true);
      },
      rush(b, dt, D, foe, beast) {
        const w = b.w, K = lead; if (!K) return ACTS.search(b, dt, D, foe, beast); const f = fitOf(w), d = Math.hypot(K.x - w.x, K.y - w.y); if (!foe && d < 150 && d > 60 && C.outdoors(w.x, w.y) !== C.outdoors(K.x, K.y) && flash(b, K)) return;
        if (foe && d < f.best) { const a = Math.atan2(foe.y - w.y, foe.x - w.x) + Math.PI / 2 * b.hand; if (R() < dt * 0.35) flip(b, 1.6); D.x = Math.cos(a) * 0.9; D.y = Math.sin(a) * 0.9; if (d < f.near) { D.x -= (foe.x - w.x) / d; D.y -= (foe.y - w.y) / d; } if (C.blocked(w.x + D.x * 9, w.y + D.y * 9) && !flip(b)) D.x = D.y = 0; fight(b, foe, beast, false); if (rounds(w) === 0) { b.duty = 'base'; b.spot = null; } return; }
        setGoal(b, K.x, K.y, {run: d > 100 && !foe && !beast, near: 12, shy: 0.6}); if (walk(b, dt, D) && !foe) { K.t = Math.min(K.t, now - 6.1); K.ft = 0; } fight(b, foe, beast, false); if (!foe && !beast) face(b, ...ahead(b, K));
        if (w.vit.hp < 30 && b.nerve < 0.8) { b.duty = 'base'; b.spot = null; }
      },
      watch(b, dt, D, foe, beast) {
        const w = b.w, q = b.door, s = q && exitSpot(q); if (!s || !lead) return ACTS.base(b, dt, D, foe, beast); const d = Math.hypot(s[0] - w.x, s[1] - w.y);
        if (d > 14) { setGoal(b, s[0], s[1], {shy: 3, run: d > 90 && !foe && !beast, near: 9}); if (!b.path) { b.duty = 'base'; return; } walk(b, dt, D); if (foe || beast) fight(b, foe, beast, false); else C.trigger(false); return; }
        stop(b); b.arr = true; if (!fight(b, foe, beast, pouring(b))) { face(b, q.x + Math.sin(b.errW * 0.4) * 8, q.y); if (G(w) && rounds(w) < (G(w).magSize || 6) * 0.7) reload(b); C.gun().ads = !!G(w) && G(w).kind !== 'shotgun'; }
        if (foe) { const a = Math.atan2(foe.y - w.y, foe.x - w.x) + Math.PI / 2 * b.hand; if (R() < dt) flip(b); if (!C.blocked(w.x + Math.cos(a) * 9, w.y + Math.sin(a) * 9)) { D.x = Math.cos(a) * 0.7; D.y = Math.sin(a) * 0.7; } }
      },
      /** only a blade, and nobody feels like charging: close to somebody with a gun. What comes near enough is another matter (brawl) */
      ward(b, dt, D, foe, beast) {
        const w = b.w; let m = null, md = 1e9; for (const q of men) if (q !== b && !out(q.w) && G(q.w)) { const d = dist(q.w, w); if (d < md) { md = d; m = q; } } if (!m) { if (!lead) return ACTS.search(b, dt, D, foe, beast); if (!b.spot && budget > 0) { budget--; b.spot = hide(b); } if (b.spot && Math.hypot(b.spot.x - w.x, b.spot.y - w.y) > 9) { setGoal(b, b.spot.x, b.spot.y, {run: true, shy: 2, near: 7}); walk(b, dt, D); } else { stop(b); if (lead) face(b, lead.x, lead.y); } return; }
        if (md > 44) { setGoal(b, m.w.x, m.w.y, {near: 30, run: md > 110, shy: 1.5}); if (b.path) walk(b, dt, D); } else { b.goal = b.path = null; stop(b); if (lead) face(b, lead.x, lead.y); }
      },
      /** holding a building: doors shut and locked behind them, a window each, leaning out to look and shoot and back beside it. You have to come to them */
      fort(b, dt, D, foe, beast) {
        const w = b.w, F = ev.fort; if (!F) { b.duty = 'base'; b.until = 0; b.spot = null; return; } const B = F.B, home = inHouse(B, w.x, w.y);
        if (!b.post || now > (b.postT || 0) && !foe) { b.postT = now + rnd(3, 6); const was = b.post; b.post = postFor(b, F); if (b.post !== was && !(was && b.post && was.door && b.post.door)) { b.arr = false; b.out = false; b.peek = rnd(0, 0.5); } else if (was) b.post = was; }
        const s = b.spot = b.post; if (!s) { b.duty = 'base'; b.until = 0; F.who = F.who.filter(m => m !== b); return; }
        // the door first: whoever is nearest, once everybody's in
        const zz = b.zed >= 0 ? Math.hypot(C.horde.x[b.zed] - w.x, C.horde.y[b.zed] - w.y) : 1e9; if (home && zz > 34 && brace(b, dt, D, foe)) return;
        // with the dead behind them: one waits inside the open door, shooting out of it, until the last one is through, and shuts it. Never in a friend's face, but not for ever either
        if (home && F.z && !foe) {
          const late = F.who.filter(m => m !== b && !out(m.w) && m.duty === 'fort' && !inHouse(B, m.w.x, m.w.y)); let q = null, bd = 1e9; for (const o of B.doors) if (!o.d.shut && !o.d.gone) { const e = Math.hypot(o.x - w.x, o.y - w.y); if (e < bd && !F.who.some(m => m !== b && !out(m.w) && m.duty === 'fort' && inHouse(B, m.w.x, m.w.y) && Math.hypot(m.w.x - o.x, m.w.y - o.y) < e - 4)) { bd = e; q = o; } }
          if (q) {
            const d = q.d; if (!q.wait) { q.wait = [q.x, q.y]; for (const [i, j] of [[1, 1], [1, -1], [2, 1], [2, -1], [2, 0]]) { const x = q.x - q.out[0] * i * 14 + q.out[1] * j * 15, y = q.y - q.out[1] * i * 14 + q.out[0] * j * 15; if (!C.blocked(x, y) && inHouse(B, x, y) && C.open(x, y, q.x, q.y)) { q.wait = [x, y]; break; } } }      // (beside the way in, not in it)
            const [tx, ty] = q.wait, e = Math.hypot(tx - w.x, ty - w.y), near = late.some(m => Math.hypot(m.w.x - d.cx, m.w.y - d.cy) < 34), go = !near && (!late.length || C.zeds(d.cx, d.cy, 62, 1) && !late.some(m => Math.hypot(m.w.x - d.cx, m.w.y - d.cy) < 90) || now - F.at > 14);
            if (e > 9 && !(go && Math.hypot(w.x - d.cx, w.y - d.cy) > 17 && bd < 44)) { setGoal(b, tx, ty, {near: 6, run: e > 40}); if (b.path) { walk(b, dt, D); if (!beast) { C.trigger(false); face(b, d.cx, d.cy); } return; } } else { stop(b); if (go) { if (now > (b.lockT || 0)) { b.lockT = now + 0.5; C.shutDoor(d); } } if (!beast) { C.trigger(false); face(b, d.cx + q.out[0] * 40, d.cy + q.out[1] * 40); if (G(w) && rounds(w) < (G(w).magSize || 6) * 0.5) reload(b); } return; }
          }
        }
        if (home && !foe && (!beast || F.z && zz > 26)) {
          const coming = F.who.some(m => m !== b && !out(m.w) && m.duty === 'fort' && !inHouse(B, m.w.x, m.w.y) && !(F.z && now - F.at > 9 && Math.hypot(m.w.x - w.x, m.w.y - w.y) > 130)); if (!coming) for (const q of B.doors) {
            const d = q.d; if (d.broken || d.shut && d.locked || F.who.some(m => m !== b && !out(m.w) && m.duty === 'fort' && Math.hypot(m.w.x - q.x, m.w.y - q.y) < Math.hypot(w.x - q.x, w.y - q.y))) continue;
            const e = Math.hypot(q.x - w.x, q.y - w.y); if (e > 9) { setGoal(b, q.x, q.y, {near: 6}); if (b.path) { walk(b, dt, D); C.trigger(false); if (lead) face(b, ...ahead(b, lead)); return; } continue; }
            stop(b); face(b, d.cx, d.cy); if (now > (b.lockT || 0)) { b.lockT = now + 0.7; if (!d.shut) C.shutDoor(d); else C.lockDoor(d); } return;
          }
        }
        if (home && !F.z && boardUp(b, F, dt, D, foe, beast)) return;
        const d = Math.hypot(s.x - w.x, s.y - w.y); if (d > 26 || !b.arr && d > 9) { b.arr = false; setGoal(b, s.x, s.y, {shy: home ? 0.6 : 2, run: d > 90 && !foe && !beast || !home && !!F.z && d > 30, near: 7}); if (!b.path) { b.post = null; if (b.fail > 6) { b.duty = 'base'; F.who = F.who.filter(m => m !== b); } fight(b, foe, beast, false); return; } if (walk(b, dt, D)) b.arr = true; if (foe || beast) fight(b, foe, beast, false); else { C.trigger(false); if (home) face(b, ...ahead(b, lead)); } return; }
        b.arr = true; if (s.door) { b.out = true; hold(b, dt, D, foe, beast, false); return; } hold(b, dt, D, foe, beast, fitOf(w).sup > 0.4);
      },
      heal(b, dt, D, foe, beast) {
        const w = b.w; if (!b.spot && budget > 0) { budget--; b.spot = lead ? hide(b) : {x: w.x, y: w.y}; if (b.spot && lead && exposed(w) && dist(w, lead) < 200 && R() < 0.4) screen(b, lead); } const s = b.spot; if (!s) return ACTS.base(b, dt, D, foe, beast); const d = Math.hypot(s.x - w.x, s.y - w.y);
        if (d > 10) { setGoal(b, s.x, s.y, {run: !(foe && dist(w, foe) < 50), shy: 2, near: 7}); if (!b.path) { b.spot = null; return; } walk(b, dt, D); if (foe && dist(w, foe) < 90) fight(b, foe, beast, false); else { C.trigger(false); if (!foe && !beast && b.path && !openAhead(b)) treat(b, foe); } return; }          // (nobody can see him, now or in the next few steps: he starts on it while he walks)
        if (foe && dist(w, foe) < 200) { if (!hideOk(b, foe) && now > (b.hideT || 0)) { b.hideT = now + 2; b.spot = null; } fight(b, foe, beast, false); return; } if (beast) { fight(b, foe, beast, false); return; } if (brace(b, dt, D, foe) || !w.use && shutIn(b, dt, D)) return; if (lead && now - lead.t < 9 && exposed(w) && now > (b.hideT || 0)) { b.hideT = now + 2; b.spot = null; return; } if (!C.remedy(w)) b.until = 0; else treat(b, foe); if (lead) face(b, lead.x, lead.y);
      },
      rescue(b, dt, D, foe, beast) {
        const w = b.w, f = b.who, v = f && f.w; if (!v || !v.down || v.down.dead && f.gone || !C.folk.includes(v)) { b.until = 0; b.duty = 'base'; b.spot = null; return; } const d = dist(w, v), dangerous = exposed(v) && lead && now - lead.t < 7, need = C.has(w, v.down.dead ? 'defib' : 'salts');
        if (d > 19) { setGoal(b, v.x, v.y, {shy: 2, run: true, near: 15, brave: true}); if (!b.path) { f.helpT = now + 12; f.helper = null; b.duty = 'base'; return; } if (exposed(w) && dangerous) screen(b, lead); walk(b, dt, D); if (foe && d > 60 && dist(w, foe) < 80) fight(b, foe, beast, false); else C.trigger(false); return; }
        C.trigger(false); if (dangerous && !b.dragTo) { const h = hide({w: v}); if (h) b.dragTo = h; } if (b.dragTo && dangerous) { const h = b.dragTo, e = Math.hypot(h.x - v.x, h.y - v.y); if (e > 9 && (b.dragT = (b.dragT || 0) + dt) < 6) { setGoal(b, h.x, h.y, {shy: 1, near: 3}); walk(b, dt, D); D.x *= 0.55; D.y *= 0.55; C.drag(v, w, dt); face(b, v.x, v.y); return; } }
        b.dragTo = null; b.dragT = 0; stop(b); face(b, v.x, v.y); if (beast) { fight(b, foe, beast, false); return; } if (need) { if (!w.use) { C.useOn(need, v); f.helpN = (f.helpN || 0) + 1; if (f.helpN > 5) f.gone = true; if (v.down.dead) f.once = true; } } else if (v.down.ko) { if (!dangerous) { b.duty = 'base'; b.until = 0; f.helpT = now + 6; } }
      },
      finish(b, dt, D, foe, beast) {
        const w = b.w, v = b.who; if (!v || !v.down || !v.down.ko) { b.duty = 'base'; b.until = 0; return; } const d = dist(w, v), M = W(w), r = M ? 15 : 30; if (beast) { fight(b, null, beast, false); return; } face(b, v.x, v.y); D.point = true;
        if (d > r) { b.aimT = 0; setGoal(b, v.x, v.y, {near: r - 3, shy: 0}); walk(b, dt, D); C.trigger(false); return; } stop(b); b.aimT = (b.aimT || 0) + dt; b.fresh = 0; if (b.aimT < 0.9) { C.trigger(false); return; } D.tx = v.x; D.ty = v.y; if (M) { if (!w._ || !C.swinging()) C.swing(); } else { if (rounds(w) === 0) reload(b); shoot(b, v.x, v.y, d); }
      },
      loot(b, dt, D, foe, beast) {
        const w = b.w, p = b.prize; const poor = b.dry || low(b), near = foe && dist(w, foe) < 70; if (foe && !poor || near || beast || !p || p.item && !C.items.includes(p.item)) { b.prize = null; b.until = 0; return ACTS.base(b, dt, D, foe, beast); } const x = p.body ? p.body.x : p.item.x, y = p.body ? p.body.y : p.item.y, d = Math.hypot(x - w.x, y - w.y);
        if (d > 16) { setGoal(b, x, y, {shy: 2.5, run: d > 120 || !!foe, near: 12}); if (!b.path) { b.prize = null; b.until = 0; return; } walk(b, dt, D); return; } stop(b); face(b, x, y); if ((b.lootN = (b.lootN || 0) + dt) < 0.8) return; b.lootN = 0.3;
        const take = p.body ? [...p.body.inv.all()].filter(it => useful(b, it)).sort((a, c) => useful(b, c) - useful(b, a))[0] : null; if (p.item) { C.grab(p.item); after(b); b.prize = null; b.until = 0; } else if (take && (b.took = (b.took || 0) + 1) < 5) { C.takeOff(p.body, take); after(b); } else { b.prize = null; b.took = 0; b.lootN = 0; b.until = 0; }
      },
      /** standing guard: a place of his own round the spot, looking outwards; another one now and then */
      guard(b, dt, D, foe, beast) {
        const w = b.w; if (!post) { b.duty = 'search'; b.until = 0; return; } if (foe || beast) { fight(b, foe, beast, false); if (foe && Math.hypot(post.x - w.x, post.y - w.y) < 150) { stop(b); return; } }
        if (G(w) && rounds(w) < (G(w).magSize || G(w).cap || 6) * 0.75 && !foe) reload(b); if (brace(b, dt, D, foe) || idleHeal(b)) return;
        if (b.gx !== undefined && (own.boss || own.roam) && Math.hypot(b.gx - post.x, b.gy - post.y) > (own.boss ? 74 : 110)) b.gx = undefined;
        if (b.gx === undefined || now > (b.gT || 0)) { b.gT = now + rnd(9, 22) * b.patience; let best = null, bs = -1e9; for (let k = 0; k < 18; k++) { const a = R() * TAU, r = own.boss ? rnd(22, 58) : rnd(24, 95), x = post.x + Math.cos(a) * r, y = post.y + Math.sin(a) * r, tx = tileOf(x), ty = tileOf(y); if (C.at(tx, ty)) continue; let s = R() * 2; for (const m of men) if (m !== b && !out(m.w) && m.gx !== undefined) s -= Math.hypot(m.gx - x, m.gy - y) < 42 ? 3 : 0; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (C.at(tx + i, ty + j)) s += 0.5; if (s > bs) { bs = s; best = [mid(tx), mid(ty)]; } } if (best) { b.gx = best[0]; b.gy = best[1]; } }
        if (b.gx !== undefined && Math.hypot(b.gx - w.x, b.gy - w.y) > 9) { setGoal(b, b.gx, b.gy, {run: Math.hypot(b.gx - w.x, b.gy - w.y) > 170 || now < retake, shy: 0.7, near: 7}); if (b.path) { walk(b, dt, D); if (!foe && !beast) face(b, ...ahead(b, lead)); return; } b.gT = 0; }
        stop(b); if (!foe && !beast) { const a = Math.atan2(w.y - post.y, w.x - post.x) + Math.sin(now * 0.5 + b.errW) * 0.9; if (lead && now - lead.t < 20) face(b, lead.x, lead.y); else face(b, w.x + Math.cos(a) * 60, w.y + Math.sin(a) * 60); }
      },
      search(b, dt, D, foe, beast) {
        const w = b.w, K = lead; if (foe || beast) { if (foe) { b.duty = 'base'; b.until = 0; b.spot = null; } fight(b, foe, beast, false); return; }
        if (G(w) && rounds(w) < (G(w).magSize || G(w).cap || 6) * 0.75 && !foe) reload(b); if (brace(b, dt, D, foe) || idleHeal(b)) return;
        if (!K && now < (b.hushT || 0)) { stop(b); face(b, w.x + Math.cos(b.hushA) * 60, w.y + Math.sin(b.hushA) * 60); return; }
        // talking to one of the others (talk.js): together, turned to whoever is speaking
        if (b.chatW && performance.now() / 1000 < (b.chatE || 0) && (!K || now - K.t > 12) && !out(b.chatW)) { const e = dist(w, b.chatW); if (e > 46) { setGoal(b, b.chatW.x, b.chatW.y, {near: 34, shy: 0.5}); if (b.path) walk(b, dt, D); } else { b.goal = b.path = null; stop(b); } face(b, b.chatW.x, b.chatW.y); return; }
        // with nobody left to hunt they stand about as much as they walk
        if (!K && !b.goal && now < (b.srT || 0)) { face(b, ...ahead(b, null)); return; }
        if (!b.goal || now > (b.srT || 0)) {
          b.srT = now + rnd(4, 8); let best = null, bs = -1e9, cx = K ? K.x : w.x, cy = K ? K.y : w.y; if (!K && b.home === undefined) b.home = [w.x, w.y];
          for (let k = 0; k < 22; k++) { const a = K ? b.slot * 2.3 + rnd(-0.9, 0.9) : R() * TAU, r = rnd(0, K ? 100 : 130), x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r, tx = tileOf(x), ty = tileOf(y); if (C.at(tx, ty)) continue; let s = R() * 2 - (C.open(w.x, w.y, x, y) ? 2 : 0) - Math.hypot(x - w.x, y - w.y) / 130; for (const m of men) if (m !== b && m.goal && Math.hypot(m.goal.x - x, m.goal.y - y) < 50) s -= 2; if (s > bs) { bs = s; best = [mid(tx), mid(ty)]; } }
          if (best) setGoal(b, best[0], best[1], {shy: 0.8, near: 8});
        }
        // together, but not in a heap: the ones in front wait for the rest; far off they jog
        const far = K ? Math.hypot(K.x - w.x, K.y - w.y) : 0; let mates = 0, sum = 0; for (const m of men) if (m !== b && !out(m.w)) { mates++; sum += K ? Math.hypot(K.x - m.w.x, K.y - m.w.y) : 0; } if (b.goal) { b.goal.run = far > 240; b.lag = mates > 0 && far > 130 && b.role !== 'brute' && far < sum / mates - (b.lag ? 25 : 80); if (b.lag) { D.x = D.y = 0; if (K) face(b, K.x, K.y); return; } } walk(b, dt, D);
        if (!foe && !beast) face(b, ...ahead(b, K));
      },
    };
    const hideOk = (b, f) => !C.open(f.x, f.y, b.w.x, b.w.y);
    const after = b => { const w = b.w; if (b.dry || !G(w)) { const it = [...w.inv.all()].find(q => q !== w.inv.hand && C.gunOf(q) && gunLoaded(q)); if (it && b.role !== 'brute') { C.hold(it); b.lastR = undefined; } if (G(w)) b.dry = false; } };
    /** how many of the next few steps are in your sight */
    function openAhead(b) { let n = 0; for (let k = b.pi; k < Math.min(b.path.length, b.pi + 9); k++) if (seen(tileOf(b.path[k][0]), tileOf(b.path[k][1]))) n++; return n; }
    /** where to look while walking: down the way they're going, towards where you should be when it's close, now and then over a shoulder */
function ahead(b, K) {
      const w = b.w; b.glT = (b.glT || 0) - C.dt(); if (b.glT <= 0) { b.glT = K ? rnd(0.7, 2.2) : rnd(1.8, 4.5); b.gl = R() < 0.25 * b.sway + 0.1 ? rnd(-1.5, 1.5) : rnd(-0.3, 0.3); }
      // nobody to look for: the way they're walking, or, standing, one fixed way with a glance to the side now and then (never measured from where they happen to be looking, or they'd turn in circles)
      const moving = b.goal && Math.hypot(w.vx, w.vy) > 12; if (!K) { if (moving) b.restA = b.heading; else if (b.restA === undefined) b.restA = b.aim; }
      const d = K ? Math.hypot(K.x - w.x, K.y - w.y) : 0, a = (!K ? b.restA : d < 120 || b.heading === undefined ? Math.atan2(K.y - w.y, K.x - w.x) : b.heading) + (b.gl || 0); return [w.x + Math.cos(a) * 70, w.y + Math.sin(a) * 70];
    }

    // ------------------------------------------------------------ explosives: rarely, and for a reason
    function lob(b, kind, x, y) { const w = b.w, it = [...w.inv.all()].find(q => C.Inv.def(q).boom === kind); if (!it || w.nade || C.gun().act || w.use || kind === 'smoke' && now < (ev.smokeT || 0)) return false; if (kind === 'smoke') ev.smokeT = now + rnd(45, 80);          /* (once in a while for all of them together, not a wall of smoke in every fight) */ b.main = w.inv.hand; if (!C.hold(it)) return false; b.toss = [x, y]; b.tossAt = now + 4.5; ev.boom = now; ev.kind = kind; if (kind !== 'smoke') ev.zone = {x, y, r: reachR(kind), until: now + 6, by: b};      // (everybody else hears of it now and keeps clear)
      C.trigger(false); return true; }
    /** would it catch one of ours: where they are, or where they'll be when it goes off? */
    const danger = (x, y, r) => C.folk.some(m => m.team === MINE && !dead(m) && [0, 0.7].some(t => { const mx = m.x + m.vx * t, my = m.y + m.vy * t, d = Math.hypot(mx - x, my - y); return d < r && (d < r * 0.8 || C.open(x, y, mx, my)); }));
    const TOUCH = k => k === 'impact' || k === 'molotov' || k.startsWith('shell'), reachR = k => k === 'flashbang' ? 78 : k === 'smoke' || k === 'shellsmoke' ? 0 : C.K[k].R * 1.2;
    /** not now: a friend is where it's going, or in the way of the throw */
    function risky(b, k, x, y) {
      if (k !== 'smoke' && danger(x, y, reachR(k))) return true; const w = b.w, d = Math.hypot(x - w.x, y - w.y) || 1, far = TOUCH(k) ? d : Math.min(d, 80);
      return C.folk.some(m => { if (m === w || m.team !== MINE || m.down) return false; const ex = m.x - w.x, ey = m.y - w.y, t = (ex * (x - w.x) + ey * (y - w.y)) / d; return t > 0 && t < far && Math.abs(ex * (y - w.y) - ey * (x - w.x)) / d < (TOUCH(k) ? 19 : 13); }) || TOUCH(k) && C.reach(w.x, w.y, x, y) < d - 6;
    }
    /** you've been sitting behind that wall for a while: time to move you */
    function throwing(b, foe) {
      const w = b.w, K = lead; if (b.cool > 0 || now - ev.boom < 4.5 || w.use || w.nade) return; b.cool = rnd(0.7, 1.5); if (R() > Lv().wit) return; const L = [], put = (k, x, y, s) => {
        if (!C.has(w, k)) return; const P = C.K[k], d = Math.hypot(x - w.x, y - w.y); let soon = 0; if (k !== 'smoke') for (const m of men) if (m !== b && !out(m.w) && Math.hypot(m.w.x - x, m.w.y - y) < reachR(k) * 0.62 && C.open(x, y, m.w.x, m.w.y)) soon += W(m.w) ? 2 : 1;      // (one with a gun can step back in time; somebody swinging at you can't)
        if (soon > 1 || d > P.reach || d < (k === 'smoke' ? 60 : k === 'flashbang' ? 70 : P.R * 0.85) || !C.throwable(w.x, w.y, x, y)) return;
        L.push([s * (ev.kind === k ? 0.3 : 1) * (b.role === 'demo' ? 1.4 : 1) * rnd(0.5, 1.5), k, x, y]);
      };
      if (K && !K.w.down) {
        const sat = now - K.still, d = Math.hypot(K.x - w.x, K.y - w.y), leaning = b.out || !b.spot || b.spot.open || b.duty !== 'base';
        if (!foe && sat > 2.4 && (now - K.t < 12 || ev.murk) && leaning) { put('grenade', K.x, K.y, 3); put('dynamite', K.x, K.y, C.outdoors(K.x, K.y) ? 2 : 4); if (C.reach(w.x, w.y, K.x, K.y) > d - 6) put('impact', K.x, K.y, 2.2); put('flashbang', K.x, K.y, C.outdoors(K.x, K.y) ? 2 : 3); put('incendiary', K.x, K.y, 3.4); put('sporebomb', K.x, K.y, C.outdoors(K.x, K.y) ? 1.8 : 3.4); if (C.reach(w.x, w.y, K.x, K.y) > d - 6) put('molotov', K.x, K.y, 3); }      // sitting behind something
        if (foe && (sat > 1.6 || K.busy) && R() < 0.5) { put('impact', foe.x + foe.vx * 0.4, foe.y + foe.vy * 0.4, 3); put('molotov', foe.x + foe.vx * 0.4, foe.y + foe.vy * 0.4, 2.4); put('sporebomb', foe.x, foe.y, 2); put('grenade', foe.x, foe.y, 1.6); put('flashbang', foe.x, foe.y, b.likes || fitOf(w).push > 0.7 ? 2.6 : 1.4); }      // standing there in plain sight
        if (foe && C.gunOf(foe.inv.hand) && C.sup(w) > 0.65 && d > 120 && now > (ev.smokeT || 0) && R() < 0.4) { const k = Math.min(0.55, 90 / d); put('smoke', w.x + (foe.x - w.x) * k, w.y + (foe.y - w.y) * k, 4); }                                                               // being shot to pieces out here
      }
      // a crowd of the dead
      const c = C.pack(w.x, w.y, 215, 5); if (c && !(foe && dist(w, foe) < 110)) { put('grenade', c[0], c[1], 3.5); put('dynamite', c[0], c[1], c[2] > 8 ? 5 : 2.5); put('impact', c[0], c[1], 3); put('molotov', c[0], c[1], 4); put('incendiary', c[0], c[1], 4); put('flashbang', c[0], c[1], 1.5); put('sporebomb', c[0], c[1], c[2] > 7 ? 6 : 4); }
      if (!L.length) return; L.sort((p, q) => q[0] - p[0]); const [, k, x, y] = L[0]; if (lob(b, k, x + rnd(-9, 9), y + rnd(-7, 7))) b.cool = rnd(6, 14);
    }
    function flash(b, K) { if (now - ev.boom < 4 || !C.has(b.w, 'flashbang') || R() > 0.75 * Lv().wit || !C.throwable(b.w.x, b.w.y, K.x, K.y)) return false; return lob(b, 'flashbang', K.x, K.y); }
    /** smoke between you and them, to get across open ground */
    function screen(b, K) { const w = b.w; if (now - ev.boom < 3.5 || now < (b.smT || 0) || !C.has(w, 'smoke')) return false; b.smT = now + 9; if (now < (ev.smokeT || 0) || R() > Lv().wit * 0.5) return false; const d = Math.hypot(K.x - w.x, K.y - w.y), k = Math.min(0.55, 100 / d); return lob(b, 'smoke', w.x + (K.x - w.x) * k, w.y + (K.y - w.y) * k); }
    /** standing in fire or in a cloud of spores: straight out, the shortest way that's open. True while they're at it */
    function hop(b, D) {
      const w = b.w; if (!C.foul(w.x, w.y, 6)) { b.hopA = undefined; return false; }
      if (b.hopA === undefined || now > b.hopT) { b.hopT = now + 0.5; let best = 1e9; for (let k = 0; k < 16; k++) { const a = k / 16 * TAU, c = Math.cos(a), s = Math.sin(a); for (let d = 10; d < 110; d += 10) { const x = w.x + c * d, y = w.y + s * d; if (C.blocked(x, y)) break; if (!C.foul(x, y, 4)) { if (d < best) { best = d + R() * 4; b.hopA = a; } break; } } } if (b.hopA === undefined) b.hopA = R() * TAU; }
      C.trigger(false); C.letGo(); if (w.use) C.cancelUse(); D.x = Math.cos(b.hopA); D.y = Math.sin(b.hopA); D.sprint = true; b.path = null; b.want = null; return true;
    }
    /** the last word on where the feet go: never into fire, spores or where one of ours is about to land, however good the reason to go there */
    function mind(b, D) {
      const w = b.w, Z = ev.zone && now < ev.zone.until ? ev.zone : null; if (!(D.x || D.y) || w.down || !Z && !C.fouled()) return; const l = Math.hypot(D.x, D.y), x = D.x / l, y = D.y / l, near = D.sprint ? 26 : 18;
      const bad = (X, Y) => C.foul(X, Y, 7) || Z && Z.kind !== 'smoke' && Math.hypot(X - Z.x, Y - Z.y) < Z.r * 0.85 && Math.hypot(w.x - Z.x, w.y - Z.y) > Math.hypot(X - Z.x, Y - Z.y), ahead = (cx, cy) => bad(w.x + cx * near * 0.5, w.y + cy * near * 0.5) || bad(w.x + cx * near, w.y + cy * near);
      if (C.foul(w.x, w.y, 4) || !ahead(x, y)) return;                                    // (already in it: hop() has the way out)
      for (const a of [0.6, -0.6, 1.15, -1.15, 1.7, -1.7]) { const s = a * b.hand, c = Math.cos(s), n = Math.sin(s), X = x * c - y * n, Y = x * n + y * c; if (!C.blocked(w.x + X * 11, w.y + Y * 10) && !ahead(X, Y)) { D.x = X * l; D.y = Y * l; return; } }
      D.x = D.y = 0; D.sprint = false; if (b.path) { b.path = null; b.goal = null; }
    }
    /** something is about to go off beside them */
    function dodge(b, D) {
      const w = b.w; if (hop(b, D)) return true; let e = null, bd = 1e9, wait = null; for (const q of C.lives) { const L = q.live; if (!L || L.kind === 'smoke' || L.t < 0.22 + 0.3 * (1 - b.skill)) continue; const d = Math.hypot(q.x - w.x, q.y - w.y); const op = d < 36 || C.open(q.x, q.y, w.x, w.y); if (d < Math.min(L.K.R * 0.95, 125) && d < bd && op) { bd = d; e = q; } else if (d < L.K.R * 1.35 && op) wait = q; } if (!e) { b.flee = null; if (!wait) return false; if (wait.live.kind === 'flashbang') face(b, w.x * 2 - wait.x, w.y * 2 - wait.y); else if (lead) face(b, lead.x, lead.y); C.trigger(false); stop(b); return true; }
      if (!b.flee || b.flee.e !== e) { const h = hide(b, {x: e.x, y: e.y, r: e.live.K.R}); b.flee = {e, h}; if (h) { b.path = null; budget = Math.max(1, budget); setGoal(b, h.x, h.y, {run: true, near: 6}); } } C.trigger(false); C.letGo(); if (w.use) C.cancelUse();
      if (b.flee.h && b.path) { walk(b, C.dt(), D); D.sprint = true; } else { const l = bd || 1; D.x = (w.x - e.x) / l; D.y = (w.y - e.y) / l; D.sprint = true; } b.want = null; if (e.live.kind === 'flashbang') face(b, w.x * 2 - e.x, w.y * 2 - e.y); return true;
    }

    // ------------------------------------------------------------ hand to hand
    const melee = {
      /** somebody with a gun and somebody else in their face */
      near(b, foe, zd) { const w = b.w, d = foe && !foe.down ? dist(w, foe) : 1e9; if (Math.min(d, zd) > 21 || w.shove || w.shoveCd > 0 || now < (b.shT || 0)) return false; b.shT = now + rnd(0.5, 1.3); if (R() < 0.35 + 0.5 * b.skill) { const t = d < zd ? foe : null; if (t) b.aim = Math.atan2(t.y - w.y, t.x - w.x); C.shove(); return true; } return false; },
    };
    /** Fighting by hand, the way it's meant to be fought: read what's coming and answer it (parry, block, step out, or get in first),
     *  hit when there's an opening, wind up a heavy when there's time for one or the arms are tired, back off to breathe. Nobody swings at thin air. */
    function brawl(b, dt, D, foe, z, zd) {
      const w = b.w, M = W(w), H = C.horde, m = C.melee().m; if (!M) { C.letGo(); return false; } let tx, ty, d, tv = foe; const zNear = z >= 0 && (zd < 44 || !foe && zd < (z >= 0 && thick(H.x[z], H.y[z]) ? 50 : b.aid ? 215 : ev.line && ev.line.n > 3 && b.duty === 'line' ? 64 : b.duty === 'fort' ? 30 : 215)); if (foe && !(zNear && zd < dist(w, foe) * 0.75)) { tx = foe.x; ty = foe.y; d = dist(w, foe); } else if (zNear) { tx = H.x[z]; ty = H.y[z]; d = zd; tv = null; } else { d = 1e9; }
      if (b.duty === 'finish' || b.duty === 'rescue' || foe && foe.down && d > 60) { C.letGo(); return false; }
      const shield = !!M.bullets, armed = tv && C.gunOf(tv.inv.hand);
      // nobody close: come on under whatever cover there is, shield up when they can shoot
      if (d > (tv && armed && b.duty === 'ward' ? 64 : 150) || !C.open(w.x, w.y, tx, ty)) { if (shield && foe && armed) C.guard(true); else C.letGo(); if (foe && (b.duty === 'base' || b.duty === 'watch') && now > (b.waryT || 0)) b.duty = 'rush'; return false; }
      // a crowd of the dead between them and whoever they're after: not through that
      if (tv && d > 40 && thick(w.x + (tx - w.x) / d * Math.min(60, d), w.y + (ty - w.y) / d * Math.min(60, d))) { b.waryT = now + rnd(1.5, 3); if (b.duty === 'rush' || b.duty === 'flank') { b.duty = 'base'; b.until = now + 2; b.goal = b.path = null; b.spot = null; } C.letGo(); return false; }
      face(b, tx, ty); C.gun().ads = false; const a = Math.atan2(ty - w.y, tx - w.x), ca = Math.cos(a), sa = Math.sin(a), st = m.st / 100, A = m.act, kind = A ? A.kind : '', react = Lv().react * (1.5 - b.skill), wit = (0.25 + 0.72 * b.skill) * Lv().wit;
      const reach = M.reach + 3, hreach = M.heavy.reach + 3 + M.heavy.lunge * 0.05, need = M.cost / 100, charging = kind === 'charge', full = charging && A.full, guarding = kind === 'block' || kind === 'parry';
      const go = (f, s, run) => { D.x = ca * f - sa * s; D.y = sa * f + ca * s; D.sprint = !!run; if (D.x || D.y) { const l = Math.hypot(D.x, D.y); if (l > 1) { D.x /= l; D.y /= l; } if (C.blocked(w.x + D.x * 9, w.y + D.y * 9)) { flip(b, 0.6); D.x = -sa * b.hand; D.y = ca * b.hand; } } }, side = b.hand * (0.35 + 0.4 * b.sway), done = () => { turn(b, dt, D); return true; };
      if (R() < dt * 0.7) flip(b, 0.7);

      // ---- what they're up to: how long until it lands on me (eta), whether they're open, whether their guard is up
      const T = tv && C.meleeAct(tv), tm = tv && C.meleeM(tv), TW = tv && W(tv); let eta = 9, hv = false, near = 0, aim = 0, id = null, theirs = TW ? TW.reach + 9 : 24;
      if (tv) {
        if (T) { hv = T.kind === 'charge' || T.kind === 'swing' && T.heavy; if (hv) theirs = TW.heavy.reach + 14 + TW.heavy.lunge * 0.09; if (T.kind === 'wind') eta = Math.max(0, T.wind - T.t) + TW.live * 0.4; else if (T.kind === 'swing' && T.t < T.live * 0.8) eta = Math.max(0, T.live * 0.45 - T.t); else if (T.kind === 'charge') eta = T.full ? 0.2 : TW.heavy.charge - T.t + 0.25; if (eta < 9) id = T; }
        if (tv.shove) { eta = 0.1; id = tv.shove; theirs = 24; }
      } else {
        const K = C.ATK[H.atk[z]]; if (K && H.atk[z] !== 3) { eta = H.atkT[z] < K.wind ? K.wind - H.atkT[z] : H.atkT[z] < K.wind + K.live ? 0.02 : 9; hv = H.atk[z] === 2; theirs = hv ? 62 : 32; if (eta < 9) id = H.uid ? H.uid[z] * 8 + H.atk[z] : z * 8 + H.atk[z]; }
        near = C.zeds(w.x, w.y, 40, 5) ? 5 : C.zeds(w.x, w.y, 40, 3) ? 3 : C.zeds(w.x, w.y, 40, 2) ? 2 : 1;
      }
      aim = Math.abs(wrap(a - b.aim)); const lined = aim < 0.4, dazed = tv ? (tv.stagger > 0.15 || tv.dazed > 0.4 || tv.use || tv.down) : H.stunT[z] > 0.25 || H.down[z], spent = T && T.kind === 'swing' && T.t >= T.live * 0.8 || tm && tm.st < 12 && !(T && T.kind === 'block'), busy = armed && C.busy(tv), guard = T && (T.kind === 'block' || T.kind === 'parry' && !T.over), open = dazed || spent || busy || tv && !TW && !armed;
      const swing = () => { if (kind && kind !== 'block' && kind !== 'swing' || !lined || st < need || now < (b.swT || 0)) return false; if (guarding) C.guard(false); b.swT = now + 0.07; C.swing(); return true; };
      const windUp = () => { if (kind === 'charge' || kind === 'wind' || kind === 'parry' || st < need || now < (b.hvT || 0)) return false; if (guarding) C.guard(false); b.hvT = now + rnd(0.5, 1.4); C.heavy(M.heavy.charge + 0.9 + rnd(0, 0.5)); return true; };

      // ---- an answer to a blow on its way: chosen once for each, after the moment it takes to see it
      if (id && id !== b.ansId && d < theirs + 6) {
        b.ansId = id; b.seeT = now + rnd(0.03, 0.17) * react; b.ans = 'none'; const can = st * 100 > M.parry.cost, hold = st * 100 > M.block.cost * (hv ? 2.2 : 1.3), q = [];
        if (full || kind === 'swing' && A.heavy || charging && (M.steady || M.heavy.charge - A.t < eta)) b.ans = 'none';                                                                     // nothing stops mine any more
        else if (R() < wit) {
          if (can && !m.parryCd && !charging) q.push(['parry', (hv ? 1 : 1.6) + (M.parry.win - 0.2) * 7 + b.skill + (near > 2 ? -0.8 : 0)]);
          if (hold && !charging) q.push(['block', (shield ? 3.4 : 0.8) + (18 - M.block.cost) * 0.06 + (near > 2 ? 0.9 : 0) + (hv && !tv ? -0.6 : 0)]);
          if (eta > 0.16) q.push(['back', (hv ? 1.7 : 0.7) + (d > theirs - 9 ? 1 : 0) + (st < 0.3 ? 1 : 0)]);
          if (hv && eta > M.wind + 0.12 && d < reach && st > need) q.push(['first', 1.5 + b.aggr]);                                       // a heavy takes time: hit them before it's ready
          if (hv && tv && T && T.kind === 'charge' && w.shoveCd <= 0 && d < 22) q.push(['shove', 1.2]);
          if (!tv && H.atk[z] === 2) q.push([M.brace ? 'first' : 'aside', M.brace ? 4 : 1.3]);                                           // a ram: a spear is made for it, everybody else gets out of the way
          if (q.length) { for (const k of q) k[1] *= rnd(0.6, 1.4); q.sort((g, h) => h[1] - g[1]); b.ans = q[0][0]; }
        }
        b.ansT = now + Math.min(1.6, eta + 0.35);
      }
      const answering = b.ans && b.ans !== 'none' && now < (b.ansT || 0); if (!answering) b.ans = null; else if (now >= b.seeT) {
        const live = id === b.ansId ? eta : 9;
        if (b.ans === 'parry') { if (live < 9 && live <= M.parry.win * (tv ? 0.62 : 0.3) || guarding) { if (!guarding) { C.letGo(); C.guard(true); } if (m.riposte > 0) { b.ans = null; C.guard(false); swing(); return done(); } } else if (live === 9 && !guarding) b.ans = null; if (hv && T && T.kind === 'charge' && !T.full) go(d < 26 ? -0.5 : 0, side); else go(-0.15, side * 0.4); if (b.ans) return done(); }
        else if (b.ans === 'block') { if (live === 9 && guarding && now > b.ansT - 0.25) { b.ans = null; C.guard(false); } else { C.guard(true); go(-0.25, side * 0.4); return done(); } }
        else if (b.ans === 'back') { if (live === 9) b.ans = null; else { if (!charging) C.release(); go(-1, side * 0.3, false); return done(); } }
        else if (b.ans === 'aside') { if (live === 9) b.ans = null; else { go(-0.1, b.hand, true); return done(); } }
        else if (b.ans === 'first') { b.ans = null; if (swing()) return done(); }
        else if (b.ans === 'shove') { b.ans = null; if (w.shoveCd <= 0) { C.shove(); return done(); } }
      }
      // straight off a parry the next cut goes in twice as fast
      if (m.riposte > 0 && d < reach + 8 && swing()) { go(0.6, 0); return done(); }

      // ---- a gun at the end of it: shield up and in, or a zigzag, then don't let them bring it to bear
      if (shield && armed && !open && d > reach + 8) { if (d < 62 && st > 0.5 && !charging) { C.guard(false); windUp(); } if (!charging) C.guard(true); go(1, 0); if (full && d < hreach + 20) C.release(true); return done(); }
      if (b.guardT && now < b.guardT) { go(-0.3, side); return done(); } if (guarding && !answering && !shield) C.guard(false);

      // ---- out of breath: step out of reach and get it back, winding up a heavy on the way in (that costs no more, and stamina keeps coming)
      if (st < need + 0.03) b.tired = true; else if (st > need * 2 + 0.12 + 0.08 * b.patience) b.tired = false;
      if (b.tired && !armed && !open && !charging) { if (d < 20 && w.shoveCd <= 0 && st > 0.3) C.shove(); if ((d > theirs || eta === 9 && d > 16) && st > need && windUp()) { b.tired = false; return done(); } go(d < theirs + 14 ? -1 : 0, side, near > 2 || !tv); if (shield && st > 0.12) C.guard(true); return done(); }
      // several of the dead round them: a shove when they're on top of you, then a wide heavy into the lot, always giving ground
      if (!tv && near >= 3 && zd < 20 && w.shoveCd <= 0 && !full) { C.shove(); return done(); }

      // ---- a heavy on its way: hold it until it's ready and they're in reach. They won't stand there for ever
      if (charging) { if (full && d < hreach && lined && !(guard && d > 20)) { C.release(true); return done(); } if (d < theirs && !full && !open && !M.steady) go(-0.55, side); else go(d > hreach - 6 ? 1 : -0.1, side * 0.7, full && d > hreach + 10); return done(); }

      // more than one can take on: let them come, hit the first ones, always a step back towards the others. Never into the middle of it
      if (!tv && z >= 0 && (thick(tx, ty) || near >= 3)) {
        const M2 = men.filter(q => q !== b && !out(q.w) && G(q.w)), bx = M2.length ? M2.reduce((a2, q) => a2 + q.w.x, 0) / M2.length : w.x - ca * 50, by = M2.length ? M2.reduce((a2, q) => a2 + q.w.y, 0) / M2.length : w.y - sa * 50, away = Math.atan2(by - w.y, bx - w.x), good = Math.cos(away - a) < 0.2;
        if (d <= reach && now > (b.pokeT || 0) && swing()) b.pokeT = now + 0.25; else if (d > reach && d < hreach + 26 && lined && st > 0.45) windUp(); if (d < 24 && w.shoveCd <= 0 && near >= 2) C.shove();
        go(d < 62 ? -1 : 0, good ? Math.sin(away - a) * -0.4 : 0, (near >= 2 || thick(w.x, w.y, 3)) && d < 48 && st > 0.1); return done();
      }
      const room = d > theirs - 2, foes3 = !tv && near >= 3, strong = M.heavy.d > 100 || M.fell && M.fell[1] > 0.4;
      // time for a heavy: they're dazed or slow to answer, or there's still some way to go, or a knot of the dead to put it into
      if (now > (b.hvT || 0) && lined && d < hreach + 34) {
        const longOpen = dazed && (tv ? Math.max(tv.stagger || 0, tv.dazed || 0, tv.down || tv.use ? 2 : 0) : Math.max(H.stunT[z], H.down[z] ? 1 : 0)) > M.heavy.charge * 0.75, k = longOpen ? 0.9 : foes3 && (room || M.steady) ? 0.9 : !tv && eta === 9 ? (strong ? 0.75 : 0.5) + (st < 0.6 ? 0.25 : 0) : guard ? 0 : room && d > reach + 3 && !armed ? (strong ? 0.7 : 0.45) + (st < 0.5 ? 0.3 : 0) : tv && eta === 9 && !armed && now > (b.hv2 || 0) ? 0.3 + (st < 0.5 ? 0.35 : 0) : 0; if (now > (b.hv2 || 0)) b.hv2 = now + rnd(1.2, 2.6);
        b.hvT = now + 0.25; if (k && R() < k * (0.5 + 0.6 * b.skill) && windUp()) return done();
      }
      // their guard is up: hitting it only tires you. Shove it open, or wait them out just outside their reach
      if (guard && !dazed) { if (d < 23 && w.shoveCd <= 0 && st > 0.2 && R() < 0.3 + wit) { C.shove(); b.comboN = 0; b.swT = now + 0.12; return done(); } go(d > 20 && w.shoveCd <= 0 ? 0.8 : d < theirs + 4 ? -0.6 : 0, side); return done(); }

      if (d <= reach - 1) {
        // in reach: a few quick ones while they can't answer, then out again before they do
        if (b.comboN === undefined || kind === '' && now - (b.lastSw || -9) > 0.9) b.comboN = 0; const most = open || !tv && near < 3 ? 6 : 1 + Math.round(b.aggr * 2 + (M.flurry ? 2 : 0));
        if (now > (b.pokeT || 0) && b.comboN < most && swing()) { b.comboN++; b.lastSw = now; if (b.comboN >= most) { b.pokeT = now + rnd(0.35, 0.9) * (1.5 - b.aggr) * Lv().react; b.comboN = 0; } }
        const behind = M.back && tv && tv.ax !== undefined && Math.cos(Math.atan2(tv.ay, tv.ax) - a) < 0.3, far = M.close ? M.close + 6 : 12;                   // (a knife wants their back, a spear some distance)
        if (now < (b.pokeT || 0)) go(d < theirs + 3 ? -0.9 : 0, side); else go(d < far ? -0.7 : d > reach - 5 ? 0.7 : 0.1, behind ? b.hand : side);
      } else {
        if (now < (b.pokeT || 0) && !open && tv && !armed) { go(d < theirs + 3 ? -0.8 : 0, side); return done(); }
        const zig = armed && d > 45 ? Math.sin(now * 2.6 + b.errW) * 0.6 * b.sway : 0, others = tv && !armed ? men.filter(q => q !== b && !out(q.w) && W(q.w) && q.foe === tv && dist(q.w, tv) < d - 4).length : 0;
        // two of their own are already on him: wait for a turn, with a heavy ready
        if (others >= 2 && d < 70) { if (!windUp()) go(d < 44 ? -0.5 : 0, b.hand); return done(); }
        go(1, zig, d > reach + 16); if (!straight(w.x, w.y, w.x + D.x * 14, w.y + D.y * 14)) { setGoal(b, tx, ty, {run: d > 46, near: 6}); walk(b, dt, D); }
      }
      return done();
    }

    return {
      own, /** they walk over there, and fight whoever they meet on the way in their own way */
      goto(x, y) { post = {x, y, B: null}; own.roam = true; planT = 0; for (const b of men) if (b.duty === 'guard' || b.duty === 'search') { b.until = 0; b.goal = b.path = null; b.gx = undefined; } },
      get now() { return now; }, men, know, LEVELS, ev, murk, houses, inHouse, spawn, add, route, look, seen, get lead() { return lead; }, get sos() { return sos; }, get way() { return bent; }, set way(v) { wish = WAY[v] ? v : ''; if (wish) { bent = wish; if (bent === 'defend' && men.length) { let x = 0, y = 0; for (const b of men) { x += b.w.x / men.length; y += b.w.y / men.length; } settle(x, y); } else { post = null; if (ev.fort && ev.fort.hold) ev.fort = null; } retake = 0; planT = 0; } }, get post() { return post; }, set post(p) { own.roam = false; if (!p) { post = null; return; } bent = wish = 'defend'; settle(p.x, p.y); if (p.here) post.B = null; planT = 0; }, get retaking() { return now < retake; }, get level() { return level; }, set level(v) { level = clamp(v | 0, 0, 2); }, get levelName() { return LEVELS[level].name; },
      gone(w) { const k = men.findIndex(b => b.w === w); if (k >= 0) men.splice(k, 1); for (const b of men) if (b.who && b.who.w === w) { b.who = null; b.duty = 'base'; } know.delete(w); },
      clear() { sos.length = 0; ev.snipe = null; ev.line = null; ev.zAt = -99; ev.holeT = 0; for (const b of men.slice()) C.remove(b.w); men.length = 0; own.side = ''; own.peace = own.fair = own.roam = false; own.boss = null; own.cross.clear(); know.clear(); nogo.clear(); lead = null; post = null; retake = 0; ev.fort = null; ev.fortT = 0; ev.zone = null; ev.murk = false; Object.assign(ev, {morale: EVEN, band: '', jolt: 0, zPeak: 0, wild: 0, soul: undefined, morT: undefined, back: null, calm: now, holdT: 0}); },
      /** a gun went off: the ones it passes keep their heads down, everybody else knows where it came from */
      heard(by, x, y, a, range, loud) {
        if (by.team !== MINE && !by.hid && !by.brain && longGun(by) && men.some(b => !out(b.w) && Math.hypot(b.w.x - x, b.w.y - y) < Math.max(loud, 260) * 1.5)) { const far = men.every(b => out(b.w) || Math.hypot(b.w.x - x, b.w.y - y) > 120); if (far || ev.snipe) mark(by); if (ev.snipe) ev.snipe.shot = now; }
        const c = Math.cos(a), s = Math.sin(a); for (const b of men) { const w = b.w; if (w === by || w.down) continue; const ex = w.x - x, ey = w.y - y, t = ex * c + ey * s; if (by.team !== MINE && t > 0 && t < range && Math.abs(ex * s - ey * c) < 24 && C.open(x, y, w.x, w.y)) C.press(w, (0.14 + 0.1 * (1 - b.nerve)) * C.dread(by)); }
        if (by.team !== MINE && !by.hid && men.some(b => !out(b.w) && Math.hypot(b.w.x - x, b.w.y - y) < loud)) tell(by, C.dark() && men.some(b => !out(b.w) && C.open(b.w.x, b.w.y, by.x, by.y)) ? 0.85 : 0.55);                // (at night the flash gives you away)
      },
      /** somebody is talking at (x, y): on their mouth, or out of a radio lying somewhere. Whoever is in earshot (r px, half as far through walls) tells the rest where that was */
      voice(by, x, y, r) {
        if (by.team === MINE || by.hid || !men.some(b => { if (out(b.w)) return false; const d = Math.hypot(b.w.x - x, b.w.y - y); return d < r && (d < r * 0.5 || C.open(x, y, b.w.x, b.w.y)); })) return false; let K = know.get(by); if (!K) { tell(by, 0.2); K = know.get(by); K.t = -99; }
        if (now - K.t < 0.6) return true; K.x = x + rnd(-8, 8); K.y = y + rnd(-6, 6); K.vx = K.vy = 0; K.t = Math.max(K.t, now - 1.2); K.ft = now + 4; ev.voice = now; return true;       // (seeing him is still better)
      },
      update(dt) {
        now += dt; if (!men.length) return; if (own.peace || own.boss) for (const b of men) { const f = b.w.foe; if (f && f.team !== undefined && f.team !== MINE && f !== own.boss && !(own.boss && f.team === own.boss.team)) { own.cross.add(f.team); if (!own.boss) { own.peace = false; for (const q of men) q.w.calm = false; } } } budget = own.fair ? 1 : 4; spent = 0; for (const d of C.doors.live) { const n = d.hitN || 0; if (n !== (hits.get(d) || 0)) { hits.set(d, n); if (d.shut) hitAt.set(d, now); } } if ((sosT -= dt) <= 0) { sosT = 0.2; fear(); trouble(); } if ((planT -= dt) <= 0) { planT = 0.35; plan(); }
        for (const b of men.slice()) if (C.folk.includes(b.w)) C.as(b.w, () => { if (b.w.script) { C.trigger(false); b.w.script(b.w.drive, dt, C); return; } act(b, dt); if (!b.w.down) { legs(b, dt, b.w.drive); if (b.hopA === undefined) mind(b, b.w.drive); } });
      },
    };
  }
  global.Squad = {HALF, create, ROLES, FIT, LEVELS};
})(typeof window !== 'undefined' ? window : globalThis);
