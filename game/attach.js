/*
 * attach.js — what can be fitted to the guns: some pieces go on anything, some on a family of guns, some on one gun only.
 * A gun item carries them in it.att = {muzzle, sight, under, rail, extra} (each an item), and Attach.of(it) gives the gun's data
 * with everything on it counted in, and its picture with the pieces drawn on: the rest of the game just uses that instead of
 * the plain gun. Bigger magazines are ordinary magazine items (def.mag.for = the magazine they stand in for).
 *
 *   Attach.of(it)            the gun as it is now (Guns.DEFS entry, or a changed copy of it), or null for something that isn't a gun
 *   Attach.why(it, key)      '' if that piece can go on that gun, or why not
 *   Attach.fit(it, piece)    puts it on; returns what was there before (or null).   Attach.off(it, slot) takes it off and returns it
 */
(function (global) {
  'use strict';
  const GN = global.Guns, ART = global.ATTACH_ART;
  const SLOTS = ['muzzle', 'sight', 'under', 'rail', 'extra'], SLOT_NAME = {muzzle: 'Muzzle', sight: 'Sight', under: 'Under', rail: 'Rail', extra: 'Extra'};
  const PISTOLS = ['g17', 'beretta', 'colt', 'deagle', 'magnum'], PUMPS = ['mossberg', 'remington', 'benelli'];
  /** make the gun kick less (k = what's left of it): the jolt, the climb and how fast the crosshair opens */
  const calm = (G, k) => { for (const q of ['kick', 'flip', 'lift', 'jump', 'max', 'cam', 'punch', 'shake']) G.recoil[q] *= k; G.spread.shot *= k; G.spread.adsShot *= k; };
  const quick = (G, k) => { G.ads.speed *= k; };
  /** suppressed: its own sound (sfxmake.py), hardly a flash, and nobody hears it from far away */
  const hush = (G, key, far, vol = 1, rate = 1) => { G.quiet = {key, vol, rate}; G.loud = far; G.flash = Object.assign(G.flash, {len: G.flash.len * 0.35, w: G.flash.w * 0.5, jets: 0, light: G.flash.light * 0.18}); };
  /** a scope: see (and look) much further, very steady aim, slower to bring up */
  const scope = (G, reach, look, ads, speed) => { G.ads.reach = Math.max(G.ads.reach, reach * 16); G.ads.look = Math.max(G.ads.look, look); G.spread.ads *= ads; G.spread.adsMove *= 1.15; quick(G, speed); G.crosshair = 'scope'; };

  // fits: which guns ('any' = all of them); who: how the card says it; good / bad: what it does, in a few words
  const A = {
    // ---- on anything
    laser: {slot: 'rail', name: 'Laser sight', w: 0.08, fits: 'any', who: 'Any gun', good: ['Tighter hip fire'], bad: ['The beam shows'], desc: 'A red dot where the barrel points. Everybody else sees the line it draws, too. H switches it.',
      mod: G => { G.spread.hip *= 0.55; G.spread.move *= 0.75; G.laser = true; }},
    light: {slot: 'rail', name: 'Weapon light', w: 0.12, fits: 'any', who: 'Any gun', good: ['Lights the way'], bad: ['Gives you away'], desc: 'A flashlight on the gun, so your hands stay on it. H switches it.', mod: G => { G.lamp = true; }},
    // ---- on several
    suppistol: {slot: 'muzzle', name: 'Pistol suppressor', w: 0.25, fits: ['g17', 'beretta', 'colt', 'mp5', 'uzi', 'vector'], who: '9mm and .45', good: ['Quiet', 'No flash'], bad: ['Slower to aim'], desc: 'Threads onto the small calibres. They have to be close to hear it.', len: 9,
      mod: G => { hush(G, 'suppistol', 150); calm(G, 0.92); quick(G, 0.88); }},
    suprifle: {slot: 'muzzle', name: 'Rifle suppressor', w: 0.5, fits: ['m16', 'ak47', 'bren2', 'aug', 'fal', 'svd', 'm24', 'dsr1'], who: 'Rifles and marksman rifles', good: ['Quieter', 'No flash'], bad: ['Slower to aim'], desc: 'Takes the crack and the flash away. The bullet still makes some noise of its own.', len: 12,
      mod: G => { hush(G, G.kind === 'sniper' ? 'supheavy' : 'suprifle', 240); calm(G, 0.9); quick(G, 0.84); }},
    compistol: {slot: 'muzzle', name: 'Pistol compensator', w: 0.09, fits: ['g17', 'beretta', 'colt', 'mac10', 'uzi'], who: 'Pistols, Uzi, MAC-10', good: ['Less recoil'], bad: ['Bigger flash'], desc: 'Slots on top blow the gas upwards and hold the muzzle down.', len: 3,
      mod: G => { calm(G, 0.72); G.flash.len *= 1.2; G.flash.light *= 1.2; }},
    brake: {slot: 'muzzle', name: 'Muzzle brake', w: 0.2, fits: ['m16', 'ak47', 'bren2', 'aug', 'fal', 'svd', 'm24', 'dsr1', 'awm'], who: 'Rifles and snipers', good: ['Much less recoil'], bad: ['Louder', 'Bigger flash'], desc: 'Throws the gas out sideways. Tames the kick, tells everyone about it.', len: 4,
      mod: G => { calm(G, 0.64); G.flash.jets += 2; G.flash.w *= 1.3; G.flash.light *= 1.25; G.loud = 820; }},
    choke: {slot: 'muzzle', name: 'Full choke', w: 0.05, fits: ['doublebarrel', ...PUMPS], who: 'Shotguns', good: ['Tighter pellets', 'More range'], bad: ['Harder to hit up close'], desc: 'Squeezes the pellets together so they arrive as one fist, not nine peas.', len: 2,
      mod: G => { G.pelletSpread *= 0.5; G.range *= 1.35; G.falloff = [G.falloff[0] * 1.8, Math.min(0.6, G.falloff[1] * 1.35)]; }},
    reddot: {slot: 'sight', name: 'Red dot sight', w: 0.1, fits: [...PISTOLS, 'mp5', 'uzi', 'vector', 'thompson', 'mac10', ...PUMPS, 'aa12', 'm16', 'ak47', 'bren2', 'fal', 'mgl'], who: 'Most guns without a scope', good: ['Faster aim', 'Better aimed fire'], bad: [], desc: 'Both eyes open, put the dot on it.',
      mod: G => { quick(G, 1.3); G.spread.ads *= 0.7; G.spread.adsShot *= 0.85; G.ads.reach *= 1.15; G.reticle = 'dot'; }},
    holo: {slot: 'sight', name: 'Holographic sight', w: 0.25, fits: ['magnum', 'deagle', 'mp5', 'vector', 'thompson', ...PUMPS, 'aa12', 'm16', 'ak47', 'bren2', 'fal', 'mgl'], who: 'Bigger guns without a scope', good: ['Outlines enemies in front of you while you aim', 'Better aimed fire'], bad: ['Nothing in the dark or in smoke'], desc: 'A ring and a dot floating in a window, and a thin line round whoever stands in it.',
      mod: G => { quick(G, 1.1); G.spread.ads *= 0.75; G.ads.reach *= 1.15; G.reticle = 'holo'; G.mark = {kind: 'edge', R: 250, cone: 0.36}; }},
    thermal: {slot: 'sight', name: 'Thermal sight', w: 0.8, fits: ['aa12', 'm16', 'ak47', 'bren2', 'fal', 'garand', 'mgl'], who: 'Rifles, AA-12, launcher', good: ['Shows body heat in the dark and through smoke'], bad: ['Only straight ahead, only while aiming', 'Slow to aim'], desc: 'Warm things glow. Walls and closed doors still hide them, and it only sees where it points.',
      mod: G => { scope(G, 22, 2.8, 0.7, 0.62); G.spread.hip *= 1.1; G.reticle = 'heat'; G.mark = {kind: 'heat', R: 400, cone: 0.38}; }},
    scope4: {slot: 'sight', name: '4x combat scope', w: 0.35, fits: ['m16', 'ak47', 'bren2', 'fal'], who: 'Rifles', good: ['Sees further', 'Very steady aim', 'Tells the distance'], bad: ['Slower to aim'], desc: 'Turns a rifle into something close to a marksman\'s one.', mod: G => { scope(G, 30, 3.1, 0.5, 0.72); G.reticle = 'combat'; }},
    hscope: {slot: 'sight', name: 'Handgun scope', w: 0.3, fits: ['magnum', 'deagle'], who: 'The two big handguns', good: ['Sees further', 'Very steady aim'], bad: ['Slower to aim'], desc: 'Two power, long eye relief. For people who go hunting with a pistol.', mod: G => { scope(G, 24, 2.7, 0.5, 0.75); G.range *= 1.2; G.reticle = 'duplex'; }},
    bigscope: {slot: 'sight', name: '10x scope', w: 0.7, fits: ['svd', 'm24', 'dsr1', 'awm'], who: 'Sniper rifles', good: ['Sees even further', 'Steadier aim', 'Tells the distance, and where to aim at somebody running'], bad: ['Slower to aim'], desc: 'Takes the place of the scope that is on it.', mod: G => { G.ads.reach *= 1.28; G.ads.look *= 1.12; G.spread.ads *= 0.6; quick(G, 0.78); G.reticle = 'mil'; }},
    vgrip: {slot: 'under', name: 'Vertical grip', w: 0.15, fits: ['mp5', 'vector', 'm16', 'ak47', 'bren2', 'aa12'], who: 'SMGs, rifles, AA-12', good: ['Less recoil', 'Steadier on the move'], bad: [], desc: 'Something to hold on to while it climbs.', mod: G => { calm(G, 0.8); G.spread.move *= 0.8; G.spread.adsMove *= 0.8; G.spread.max *= 0.88; }},
    bipod: {slot: 'under', name: 'Bipod', w: 0.4, fits: ['svd', 'm24', 'dsr1', 'awm', 'fal'], who: 'Snipers and the FAL', good: ['Standing still and aiming: hardly any recoil'], bad: ['Slower to aim'], desc: 'Stand still and aim, and it steadies the gun. Useless on the move.', mod: G => { G.rest = 0.4; quick(G, 0.9); }},
    bayonet: {slot: 'under', name: 'Bayonet', w: 0.45, fits: ['garand', 'm16', 'ak47', 'mossberg'], who: 'Garand, M16, AK-47, Mossberg', good: ['A shove stabs'], bad: ['Slower to aim'], desc: 'Q with this on the end of the barrel is a stab, not a push.', mod: G => { G.bayonet = {dmg: 55}; quick(G, 0.92); }},
    shellcarrier: {slot: 'extra', name: 'Shell carrier', w: 0.15, fits: ['doublebarrel', ...PUMPS], who: 'Shotguns', good: ['Faster loading'], bad: [], desc: 'Five shells on the side of the gun, right where your hand is.', mod: G => { G.loadMul = 0.62; }},
    tubeext: {slot: 'extra', name: 'Magazine tube extension', w: 0.25, fits: ['remington', 'benelli'], who: 'Remington 870, Benelli M3', good: ['+3 shells'], bad: [], desc: 'A longer tube under the barrel.', mod: G => { G.cap += 3; G.magSize = G.cap; }},
    // ---- on one gun
    supmac: {slot: 'muzzle', name: 'MAC-10 suppressor', w: 0.55, fits: ['mac10'], who: 'MAC-10 only', good: ['Very quiet', 'Something to hold: much less recoil'], bad: ['Slower to aim'], desc: 'As big as the gun, and the only thing that ever made it controllable.', len: 15, mod: G => { hush(G, 'suppistol', 120, 0.9, 0.84); calm(G, 0.6); G.spread.hip *= 0.8; quick(G, 0.8); }},
    supawm: {slot: 'muzzle', name: 'AWM suppressor', w: 0.8, fits: ['awm'], who: 'AWM only', good: ['Quieter', 'Less recoil'], bad: ['Slower to aim'], desc: 'It takes this much steel to quiet a .338.', len: 16, mod: G => { hush(G, 'supheavy', 300, 1.15, 0.88); calm(G, 0.75); quick(G, 0.8); }},
    cutts: {slot: 'muzzle', name: 'Cutts compensator', w: 0.12, fits: ['thompson'], who: 'Thompson only', good: ['Much less recoil'], bad: ['Bigger flash'], desc: 'The slotted nose the Tommy gun is known for.', len: 5, mod: G => { calm(G, 0.62); G.flash.len *= 1.2; G.flash.light *= 1.15; }},
    longbarrel: {slot: 'muzzle', name: '10 inch barrel', w: 0.4, fits: ['deagle'], who: 'Desert Eagle only', good: ['+15% damage', 'More range'], bad: ['Slower to aim'], desc: 'Four more inches of Desert Eagle, in case it was not enough.', len: 7, mod: G => { G.damage = Math.round(G.damage * 1.15); G.speed *= 1.12; G.range *= 1.35; G.spread.ads *= 0.7; G.spread.hip *= 0.9; calm(G, 0.92); quick(G, 0.75); }},
    m84: {slot: 'sight', name: 'M84 sniper scope', w: 0.5, fits: ['garand'], who: 'M1 Garand only', good: ['A sniper rifle, nearly'], bad: ['Slower to aim'], desc: 'Makes it an M1D. Sits off to the left, so the clip still goes in.', mod: G => { scope(G, 38, 3.4, 0.35, 0.7); G.range *= 1.15; G.reticle = 'post'; }},
    kit93r: {slot: 'under', name: '93R burst kit', w: 0.2, fits: ['beretta'], who: 'Beretta only', good: ['3-round burst (X)', 'Less recoil'], bad: [], desc: 'A folding foregrip and a trigger group that does three at a time.', mod: G => { G.modes = [...G.modes, 'burst3']; G.rpm = 1100; calm(G, 0.78); }},
    autosear: {slot: 'extra', name: 'Glock auto switch', w: 0.03, fits: ['g17'], who: 'Glock 17 only', good: ['Full auto (X), 1200 rpm'], bad: ['Hard to hold'], desc: 'A little block on the back of the slide. Empties it in under a second.', mod: G => { G.modes = [...G.modes, 'auto']; G.auto = true; G.rpm = 1200; G.spread.max *= 1.25; }},
  };
  // bigger magazines: [name, holds, weight, the magazine it stands in for, note]
  const MAGS = {
    g17mag33: ['Glock 33-round magazine', 33, 0.12, 'g17mag', 'Sticks out of the grip a long way.'], mp5drum50: ['MP5 50-round drum', 50, 0.6, 'mp5mag', 'A drum of fifty.'], thompsondrum100: ['Thompson 100-round drum', 100, 2.2, 'thompsondrum', 'The big one. As heavy as it looks.'],
    akdrum75: ['AK-47 75-round drum', 75, 0.95, 'akmag', 'Seventy-five, off the machine gun version.'], m16drum60: ['M16 60-round drum', 60, 0.7, 'm16mag', 'Two magazines\' worth in one.'], augmag42: ['AUG 42-round magazine', 42, 0.2, 'augmag', 'The long one from the light machine gun.'], falmag30: ['FAL 30-round magazine', 30, 0.38, 'falmag', 'Half as much again.'],
  };
  // where each piece sits on each gun's picture, in its pixels. sight: x (it stands on whatever is there) or [x, y]; under: x (hangs from
  // whatever is there); rail, extra: [x, y] on the side, or x to hang underneath; mag: top left of the bigger magazine
  const AT = {
    g17: {sight: 7, rail: 10, extra: [2, 2], g17mag33: [3, 9]}, beretta: {sight: 7, under: 9, rail: 12}, colt: {sight: 7, rail: 11}, magnum: {sight: {reddot: 8, holo: 7, hscope: 7}, rail: 13}, deagle: {sight: {reddot: 13, holo: 12, hscope: 10}, rail: 14},
    mp5: {sight: 9, under: 16, rail: [16, 2], mp5drum50: [10, 5]}, uzi: {sight: 9, rail: [10, 3]}, vector: {sight: 8, under: 15, rail: [14, 2]}, thompson: {sight: 14, rail: [18, 2], thompsondrum100: [7, 3]}, mac10: {sight: 8, rail: [9, 2]},
    doublebarrel: {rail: 26, extra: [2, 2]}, mossberg: {sight: 9, under: 0, rail: [26, 2], extra: [2, 2]}, benelli: {sight: 11, rail: [27, 2], extra: {shellcarrier: [1, 2], tubeext: [28, 4]}}, remington: {sight: 9, rail: [28, 1], extra: {shellcarrier: [1, 1], tubeext: [28, 3]}},
    aa12: {sight: 12, under: 21, rail: [24, 4]}, svd: {sight: [9, 2], under: 22, rail: [21, 6]}, m24: {sight: [9, 2], under: 18, rail: [20, 5]}, dsr1: {sight: [6, 2], under: 21, rail: [19, 6]}, awm: {sight: [10, 2], under: 22, rail: [20, 6]},
    m16: {sight: 11, under: 21, rail: [19, 5], m16drum60: [13, 7]}, ak47: {sight: 13, under: 21, rail: [20, 2], akdrum75: [14, 4]}, bren2: {sight: 13, under: 20, rail: [19, 3]}, aug: {rail: [21, 3], augmag42: [7, 9]}, garand: {sight: 12, rail: [21, 3]}, mgl: {sight: 13, rail: [22, 6]}, fal: {sight: {reddot: 14, holo: 13, thermal: 13, scope4: 11}, under: 21, rail: [20, 4], falmag30: [15, 9]},
  };
  const fits = (gun, key) => { const a = A[key]; return !!a && (a.fits === 'any' || a.fits.includes(gun)); };
  const gunKey = it => { const d = it && global.Inv.DEFS[it.key]; return d && d.gun || null; };

  // ---------------------------------------------------------------- the picture
  /** a gun's picture with the pieces on it. Each keeps its own letters (one private letter per piece and colour). An outline of a piece
   *  only goes where the gun has nothing, so it looks bolted on, not pasted over */
  function draw(gun, list) {
    const G = GN.ART[gun], W = G.rows[0].length, H = G.rows.length, put = [], pal = Object.assign({}, G.pal); let x0 = 0, y0 = 0, x1 = W, y1 = H, code = 0xE000, rail = null;
    const full = (x, y) => y >= 0 && y < H && x >= 0 && x < W && G.rows[y][x] !== '.';
    for (const key of list) {
      const P = ART[key], a = A[key], w = P.rows[0].length, slot = a ? a.slot : key; let at = (AT[gun] || {})[slot]; if (at && !Array.isArray(at) && typeof at === 'object') at = at[key];
      let x, y; const mid = c => Math.round(c);
      if (slot === 'muzzle' || key === 'bayonet') { x = mid(G.muzzle[0]) - 1; y = mid(G.muzzle[1] - (key === 'longbarrel' || key === 'choke' ? 1.5 : 1)); }
      else if (Array.isArray(at)) [x, y] = at;
      else if (at === undefined) continue;
      else if (P.up) { x = at; y = 0; for (let c = x; c < x + 4; c++) { let t = 0; while (t < H && !full(c, t)) t++; if (t < H) y = Math.max(y, t); } }             // stands on the gun
      else { x = at; y = H; for (let c = x; c < x + 3; c++) { let t = 0, seen = false; while (t < H && (!seen || full(c, t))) { if (full(c, t)) seen = true; t++; } y = Math.min(y, t - 1); } }      // hangs from it
      x -= P.at[0]; y -= P.at[1]; const map = {}; for (const c of Object.keys(P.pal)) { map[c] = String.fromCharCode(code++); pal[map[c]] = P.pal[c]; }
      if (key === 'light' || key === 'laser') rail = [x + w, y + P.rows.length / 2]; put.push({P, x, y, map}); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + P.rows.length);
    }
    const make = rows => {
      const o = Array.from({length: y1 - y0}, (_, y) => Array.from({length: x1 - x0}, (_, x) => { const r = rows[y + y0]; return r && r[x + x0] || '.'; }));
      for (const {P, x, y, map} of put) P.rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] !== '.') { const X = x + i - x0, Y = y + j - y0; if (r[i] !== 'o' || o[Y][X] === '.') o[Y][X] = map[r[i]] || r[i]; } });
      return o.map(r => r.join(''));
    };
    const mv = p => [p[0] - x0, p[1] - y0], reach = list.reduce((n, k) => n + (A[k] && A[k].slot === 'muzzle' ? A[k].len || 0 : 0), 0), M = mv(G.muzzle), back = make(G.back);
    return {rows: make(G.rows), back, mid: G.mid === G.back ? back : make(G.mid || G.back), pal, grip: mv(G.grip), muzzle: [M[0] + reach, M[1]], port: mv(G.port), magwell: mv(G.magwell), support: G.support, off: [x0, y0], rail: rail && mv(rail)};
  }

  // ---------------------------------------------------------------- the gun as it is
  const made = new Map(), known = new WeakMap();          // (kept beside the item and not in it: what's in it goes over the network and into the save)
  /** the pieces on it, with the bigger magazine if one is in: the order they're drawn in */
  function listOf(it) { const L = []; if (it.mag && MAGS[it.mag.key]) L.push(it.mag.key); if (it.att) for (const s of ['extra', 'under', 'rail', 'sight', 'muzzle']) if (it.att[s]) L.push(it.att[s].key); return L; }
  function build(gun, list) {
    const D = GN.DEFS[gun], id = gun + '+' + list.join('+'); let G = made.get(id); if (G) return G;
    G = Object.assign({}, D, {spread: Object.assign({}, D.spread), recoil: Object.assign({}, D.recoil), ads: Object.assign({}, D.ads), flash: Object.assign({}, D.flash), stun: Object.assign({}, D.stun), snd: Object.assign({}, D.snd), modes: D.modes.slice(), falloff: D.falloff.slice()});
    for (const k of list) { if (MAGS[k]) { G.magSize = G.cap = MAGS[k][1]; G.ads.speed *= 0.92; } else { A[k].mod(G); } }
    G.weight = D.weight + list.reduce((n, k) => n + (A[k] ? A[k].w : 0), 0);
    const P = GN.ART[id] = draw(gun, list); G.art = id; G.base = gun; G.id = id; G.fitted = list; G.grip = P.grip; G.muzzle = P.muzzle; G.port = P.port; G.magwell = P.magwell; G.rail = P.rail;
    made.set(id, G); return G;
  }
  function of(it) {
    if (!it) return null; const gun = gunKey(it); if (!gun) return null; if (!it.att && !(it.mag && MAGS[it.mag.key])) return GN.DEFS[gun];
    const mag = it.mag && MAGS[it.mag.key] ? it.mag.key : '', was = known.get(it); if (was && was.att === it.att && was.mag === mag) return was.G;
    const L = listOf(it), G = L.length ? build(gun, L) : GN.DEFS[gun]; known.set(it, {att: it.att, mag, G}); return G;
  }

  // ---------------------------------------------------------------- putting them on and taking them off
  const why = (it, key) => { const g = gunKey(it), a = A[key]; if (!g || !a) return 'no'; return fits(g, key) ? '' : 'Does not fit the ' + GN.DEFS[g].name; };
  function fit(it, piece) { const s = A[piece.key].slot, old = it.att && it.att[s] || null; it.att = Object.assign({}, it.att, {[s]: piece}); if (it.on === undefined) it.on = true; return old; }
  function off(it, slot) { const old = it.att && it.att[slot]; if (!old) return null; const n = Object.assign({}, it.att); delete n[slot]; it.att = Object.keys(n).length ? n : null; return old; }
  /** some of what fits, at random: about n pieces (for the people you meet) */
  function dress(it, n, R = Math.random, not = []) {
    const g = gunKey(it); if (!g) return it; const all = Object.keys(A).filter(k => fits(g, k) && !not.includes(k));
    // its own special pieces come up a bit more often than the ones that go on everything
    for (let k = 0; k < n && all.length; k++) { const w = all.map(q => A[q].fits === 'any' ? 1 : A[q].fits.length === 1 ? 2 : 1.6), sum = w.reduce((a, b) => a + b, 0); let r = R() * sum, i = 0; while (i < all.length - 1 && (r -= w[i]) > 0) i++; const key = all[i]; fit(it, global.Inv.make(key)); for (let j = all.length - 1; j >= 0; j--) if (A[all[j]].slot === A[key].slot) all.splice(j, 1); }
    return it;
  }
  const forGun = g => Object.keys(A).filter(k => fits(g, k)), magsFor = m => Object.keys(MAGS).filter(k => MAGS[k][3] === m);
  /** the biggest picture any gun can have (its cell): for the space the GPU's picture sheet keeps */
  function biggest() { let m = 0; for (const g of Object.keys(GN.DEFS)) { const L = {}; for (const k of forGun(g)) { const s = A[k].slot; if (!L[s] || (A[k].len || 0) > (A[L[s]].len || 0) || k === 'bayonet') L[s] = k; } const D = GN.DEFS[g], big = D.mag ? magsFor(D.mag) : []; const P = draw(g, [...big, ...Object.values(L)]); GN.ART['?'] = P; m = Math.max(m, GN.cellSize({art: '?', grip: P.grip})); } delete GN.ART['?']; return m; }

  // ---------------------------------------------------------------- the items
  /** (called by items.js) */
  function items(DEFS) {
    for (const [k, a] of Object.entries(A)) DEFS[k] = {name: a.name, cat: 'Attachment', w: a.w, att: a.slot, desc: a.desc, stats: []};
    for (const [k, [name, n, w, of1, note]] of Object.entries(MAGS)) { const m = DEFS[of1]; DEFS[k] = {name, cat: 'Ammo', w, mag: {cal: m.mag.cal, size: n, for: of1}, desc: `${note} Load it from loose rounds; it goes in on R like any other.`, stats: [['Fits', m.stats[0][1]], ['Holds', String(n)]]}; }
  }
  global.Attach = {A, MAGS, SLOTS, SLOT_NAME, AT, of, why, fit, off, dress, fits, forGun, magsFor, listOf, build, draw, biggest, items, gunKey};
})(typeof window !== 'undefined' ? window : globalThis);
