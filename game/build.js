/*
 * build.js — what you put up yourself: fences and barricades, a makeshift door, boards over windows, places to keep things, and
 * traps. What each one is and costs, whether it can go there, what happens to whoever walks into it, and how it falls apart.
 * It has no walls: fences are low, you see and shoot over them. No drawing of the scene here, only the pictures (sheet).
 *
 *   const W = new Works(C);                    // C: the world, from game.js
 *   W.can(key, x, y, up) -> {x, y, up, ...} or {no: why}      W.place(key, spot, by)      W.update(dt)
 *   W.hurt(p, dmg, {x, y, dx, dy, by})         W.options(p) / W.act(p, id)                W.low / W.solids / W.list
 *
 * A fence stands on one tile, a trap anywhere. Fences, chests and the like carry the same fields a door has (doors.js: cx, cy, px,
 * py, shut, across), so the dead break them down the way they break down a door.
 */
(function (global) {
  'use strict';
  let dice = 0; const T = 16, R = () => { if (!dice) return Math.random(); dice = dice * 16807 % 2147483647; return dice / 2147483647; }, seeded = (n, f) => { const was = dice; dice = n % 2147483646 + 1; try { return f(); } finally { dice = was; } }, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), TAU = Math.PI * 2, rnd = (a, b) => a + R() * (b - a);
  const WOOD = {bang: ['thud', 1.1, 'woodcrack', 1.1], brk: 'woodbreak', chips: ['#b08250', '#8a5a34', '#c9a064']}, METAL = {bang: ['clank', 0.9, 'thud', 1.3], brk: 'clankbig', chips: ['#8b949c', '#59616a', '#c3ccd1'], sparks: true}, SAND = {bang: ['thud', 0.8], brk: 'thud', chips: ['#c9b183', '#a48c60', '#e0cb9c']}, SOFT = {bang: ['thud', 1.4], brk: 'thud', chips: ['#cfc6ae', '#a99f86']};
  /* g: which list it is in; cost: item -> how many; food: hunger it takes; t: seconds of work; hp; snap: 'tile' | 'window' | 'door' | none (anywhere);
     cover: how often a bullet stops in it; burns; mat: what it sounds like; box: half its footprint on the ground (across, deep) */
  const DEFS = {
    plankfence: {n: 'Plank fence', g: 'fences', cost: {planks: 3, nails: 6}, food: 2, t: 2.6, hp: 260, snap: 'tile', cover: 0.3, burns: 1, mat: WOOD, art: 'plank-fence', d: 'Two rails on three posts. Slows them down for as long as it stands.'},
    polefence: {n: 'Pole fence', g: 'fences', cost: {planks: 2, rope: 1}, food: 2, t: 2.2, hp: 180, snap: 'tile', cover: 0.15, burns: 1, mat: WOOD, art: 'pole-fence', d: 'Poles tied together. Quick and cheap, and it falls over quickly too.'},
    wirefence: {n: 'Wire fence', g: 'fences', cost: {wire: 2, scrap: 2}, food: 2, t: 3, hp: 330, snap: 'tile', cover: 0.05, mat: METAL, art: 'wire-fence', d: 'Bullets go straight through it, yours as well. It does not burn.'},
    stakes: {n: 'Stake barricade', g: 'fences', cost: {planks: 4, rope: 1}, food: 3, t: 3.2, hp: 240, snap: 'tile', cover: 0.25, burns: 1, mat: WOOD, art: 'stake-barricade', d: 'Sharp ends outwards. Whatever claws at it hurts itself.'},
    sandbags: {n: 'Sandbag wall', g: 'fences', cost: {cloth: 5}, food: 5, t: 4.5, hp: 640, snap: 'tile', cover: 0.85, mat: SAND, art: 'sandbag-wall', half: 5.5, d: 'Stops most bullets that come at it. You shoot over the top.'},
    scrapwall: {n: 'Scrap barricade', g: 'fences', cost: {scrap: 5, nails: 10}, food: 4, t: 4, hp: 520, snap: 'tile', cover: 0.6, mat: METAL, art: 'scrap-barricade', d: 'Car doors and roof sheets. Stops some of what is shot at it.'},
    door: {n: 'Makeshift door', g: 'openings', cost: {planks: 4, nails: 10, scrap: 1}, food: 3, t: 4, hp: 240, snap: 'tile', mat: WOOD, art: 'door', isDoor: true, d: 'Goes in an empty doorway, or between two fences as a gate. Opens, locks and breaks like any other.'},
    boards: {n: 'Window boards', g: 'openings', cost: {planks: 3, nails: 8}, food: 2, t: 2.6, hp: 220, snap: 'window', burns: 1, mat: WOOD, art: 'window-boards', d: 'Nailed over a window. Nobody sees in, and little comes through.'},
    doorplanks: {n: 'Door planks', g: 'openings', cost: {planks: 2, nails: 6}, food: 2, t: 2.2, hp: 200, snap: 'door', mat: WOOD, art: 'door-planks', d: 'Nailed across a shut door. It stays shut until they are off or broken.'},
    box: {n: 'Makeshift box', g: 'storage', cost: {planks: 3, nails: 6}, food: 2, t: 2.6, hp: 160, slots: 6, burns: 1, mat: WOOD, art: 'makeshift-box', box: [8, 4], d: 'Six places.'},
    net: {n: 'Rope net', g: 'storage', cost: {planks: 1, rope: 2}, food: 1, t: 2, hp: 90, slots: 7, burns: 1, mat: SOFT, art: 'rope-net', box: [9, 3], d: 'Seven places. Light and flimsy.'},
    cache: {n: 'Barrel cache', g: 'storage', cost: {scrap: 4}, food: 2, t: 2.6, hp: 300, slots: 8, mat: METAL, art: 'barrel-cache', box: [8, 5], d: 'Eight places. Fire does nothing to it.'},
    rack: {n: 'Weapon rack', g: 'storage', cost: {planks: 4, nails: 8}, food: 2, t: 3, hp: 170, slots: 8, burns: 1, mat: WOOD, art: 'weapon-rack', box: [15, 3.5], d: 'Eight places.'},
    stash: {n: 'Buried stash', g: 'storage', cost: {planks: 2, cloth: 1}, food: 5, t: 4.5, hp: 120, slots: 8, flat: true, mat: WOOD, art: 'buried-stash', snd: 'dig', d: 'Eight places, under the ground. The dead walk over it and never notice.'},
    chest: {n: 'Scrap chest', g: 'storage', cost: {scrap: 4, planks: 2, nails: 8}, food: 3, t: 3.6, hp: 380, slots: 10, mat: METAL, art: 'scrap-chest', box: [12, 5], d: 'Ten places, and hard to break.'},
    shelf: {n: 'Plank shelf', g: 'storage', cost: {planks: 6, nails: 14}, food: 3, t: 4, hp: 210, slots: 12, burns: 1, mat: WOOD, art: 'plank-shelf', box: [14, 4], d: 'Twelve places.'},
    // what each of these does is further down (_trip, _run). left: how many times (or seconds) before it wants more of `feed`; reset: set again by hand; look: how far in front it reaches
    caltrops: {n: 'Caltrops', g: 'traps', cost: {scrap: 2, nails: 12}, food: 1, t: 1.8, hp: 70, flat: true, zone: [13, 8], mat: METAL, art: 'caltrops', d: 'Iron thorns, thrown about. One always points up. Whoever steps in them limps. Wears out.'},
    glass: {n: 'Strewn glass', g: 'traps', cost: {glassbits: 6}, food: 1, t: 1.4, hp: 60, flat: true, zone: [14, 8], mat: METAL, art: 'strewn-glass', d: 'Crunches underfoot. It cuts a little, and everything near by hears who is coming.'},
    snare: {n: 'Rope snare', g: 'traps', cost: {rope: 1, planks: 1}, food: 1, t: 2.4, hp: 40, flat: true, zone: [7, 5], mat: WOOD, art: {set: 'rope-snare', sprung: 'rope-snare-pulled'}, reset: 'SET', d: 'A loop that closes round an ankle. Does no harm, and does not let go for a good while.'},
    pendulum: {n: 'Swinging blade', g: 'traps', cost: {steelplate: 1, planks: 4, rope: 1}, food: 4, t: 5, hp: 210, faces: true, look: 40, mat: METAL, art: {set: 'swinging-blade-set', sprung: 'swinging-blade-down', up: 'swinging-blade-up-and-down', upsprung: 'swinging-blade-hanging'}, box: [9, 3], reset: 'PULL BACK', d: 'Swings back and forth eight times before it hangs still. Anybody still in front of it gets it again.'},
    darts: {n: 'Dart tubes', g: 'traps', cost: {planks: 2, nails: 20, rubber: 2}, food: 2, t: 3.6, hp: 90, faces: true, look: 104, left: 5, feed: ['nails', 10, 5, 'LOAD', 'trapset'], mat: WOOD, art: {set: 'dart-tubes', up: 'dart-tubes-up-and-down'}, d: 'Three darts at whoever crosses in front, five times over. Quiet: nobody else hears a thing.'},
    flashplate: {n: 'Flash plate', g: 'traps', cost: {flashbang: 1, scrap: 1}, food: 1, t: 2, hp: 50, flat: true, zone: [8, 5], mat: METAL, art: 'flash-plate', d: 'A flashbang under a plate. Blinds and stuns everything that looks that way. Works once.'},
    smokepot: {n: 'Smoke pot', g: 'traps', cost: {smoke: 1, wire: 1}, food: 1, t: 1.6, hp: 50, zone: [24, 17], foot: [6, 4], mat: METAL, art: 'smoke-pot', d: 'Somebody comes near and the place is full of smoke. Works once.'},
    flamejet: {n: 'Flame jet', g: 'traps', cost: {pipe: 2, scrap: 2, fuel: 1}, food: 3, t: 4.6, hp: 120, faces: true, look: 64, left: 4, feed: ['fuel', 1, 4, 'FILL', 'trapset'], mat: METAL, art: {set: 'flame-jet', up: 'flame-jet-up-and-down'}, d: 'A tongue of fire along the floor, and the floor goes on burning. Four times on a can.'},
    deadfall: {n: 'Deadfall', g: 'traps', cost: {brick: 5, planks: 1, rope: 1}, food: 5, t: 5, hp: 400, zone: [11, 7], mat: SAND, art: {set: 'deadfall-set', sprung: 'deadfall-fallen'}, reset: 'PROP UP', d: 'A slab on a stick. Kick the stick and the slab comes down, and whoever is under it stays there.'},
    spikeplate: {n: 'Spike plate', g: 'traps', cost: {steelplate: 1, rebar: 3, spring: 4}, food: 3, t: 4.4, hp: 260, flat: true, zone: [12, 7], mat: METAL, art: {set: 'spike-plate', up1: 'spike-plate-up'}, d: 'Fifteen spikes come out of the floor and go back in, ready for the next one.'},
    tar: {n: 'Tar patch', g: 'traps', cost: {oil: 1, rubber: 1}, food: 1, t: 2, hp: 9999, flat: true, zone: [16, 9], mat: SOFT, art: 'tar-patch', liquid: true, fuel: true, d: 'Holds on to every step. Nobody runs through it. Any flame sets the lot on fire.'},
    acidtray: {n: 'Acid tray', g: 'traps', cost: {chemicals: 2, scrap: 2}, food: 1, t: 2.4, hp: 9999, flat: true, zone: [12, 7], mat: METAL, art: 'acid-tray', liquid: true, d: 'Burns through shoes first and feet after that, for as long as you stand in it.'},
    saw: {n: 'Buzz saw', g: 'traps', cost: {sawblade: 1, motor: 1, battery: 1, planks: 2}, food: 3, t: 4.6, hp: 170, zone: [13, 9], left: 45, feed: ['battery', 1, 45, 'BATTERY', 'lampclick'], mat: METAL, art: {set: 'buzz-saw', on: 'buzz-saw-spinning', flat: 'buzz-saw'}, d: 'Starts up when something comes near and stops when it is gone. Do not lean on it.'},
    sentry: {n: 'Sentry gun', g: 'traps', only: 'sentry', cost: {scrap: 5, pipe: 1, circuit: 1, spring: 2}, food: 3, t: 6, hp: 240, look: 132, left: 50, feed: ['ammo9', 25, 50, 'LOAD', 'trapset'], mat: METAL, art: {set: 'sentry-gun'}, box: [7, 4], d: 'Shoots at the dead and at enemies by itself, and never at your team. Fifty shots, then it wants 9 mm. You can have two.'},
    siren: {n: 'Siren post', g: 'traps', cost: {scrap: 3, circuit: 1, battery: 1}, food: 2, t: 3, hp: 90, zone: [40, 28], foot: [5, 4], left: 3, feed: ['battery', 1, 3, 'BATTERY', 'lampclick'], mat: METAL, art: {set: 'siren-post', on: 'siren-post-on', flat: 'siren-post'}, d: 'Howls for a quarter of a minute when somebody walks up to it. Everything that is dead comes to look.'},
    springboard: {n: 'Spring board', g: 'traps', cost: {planks: 3, spring: 6}, food: 3, t: 4, hp: 190, flat: true, zone: [11, 6], mat: WOOD, art: {set: 'spring-board', up1: 'spring-board-up'}, d: 'Throws whoever steps on it back the way they came, a long way. Sets itself again.'},
    coil: {n: 'Shock coil', g: 'traps', cost: {copper: 8, circuit: 1, battery: 1}, food: 2, t: 4.4, hp: 110, look: 50, left: 10, feed: ['battery', 1, 10, 'BATTERY', 'lampclick'], mat: METAL, art: {set: 'shock-coil'}, box: [7, 3], d: 'A spark jumps to whatever comes near, and from that one to the next. Ten sparks in a battery.'},
    scrapblast: {n: 'Scrap blaster', g: 'traps', cost: {pipe: 2, scrap: 4, powder: 2}, food: 3, t: 5, hp: 130, faces: true, look: 72, left: 1, feed: ['powder', 2, 1, 'LOAD', 'shotgunshellin'], mat: METAL, art: {set: 'scrap-blaster', up: 'scrap-blaster-up-and-down'}, d: 'A pipe full of scrap that empties a whole corridor at once. Needs loading after each go.'},
    chainhook: {n: 'Chain hook', g: 'traps', cost: {chain: 2, scrap: 3, spring: 4}, food: 3, t: 4.6, hp: 200, faces: true, look: 96, mat: METAL, art: {set: 'chain-hook', sprung: 'chain-hook-shot', up: 'chain-hook-up-and-down', upsprung: 'chain-hook-up-and-down'}, box: [7, 3], reset: 'WIND BACK', d: 'A hook on a chain. Goes into whoever crosses in front, and winds them in.'},
    looseboards: {n: 'Loose floorboards', g: 'traps', cost: {planks: 3, nails: 4}, food: 4, t: 4.6, hp: 9999, flat: true, zone: [11, 7], mat: WOOD, art: {set: 'loose-floorboards', bloody: 'loose-floorboards-broken'}, liquid: true, feed: ['planks', 2, 0, 'COVER', 'hammer'], d: 'Sawn nearly through. A leg goes in up to the hip and takes a while to come out. Two planks and it is as good as new.'},
    torchpost: {n: 'Torch post', g: 'openings', cost: {planks: 1, cloth: 1}, food: 1, t: 1.6, hp: 70, burns: 0, mat: WOOD, art: 'torch-post', box: [3, 2.5], lit: {radius: 118, power: 1, color: [1, 0.72, 0.4]}, d: 'Light where you need it.'},
    barbed: {n: 'Barbed wire', g: 'traps', cost: {wire: 2, planks: 1}, food: 2, t: 3, hp: 130, flat: true, turn: true, zone: [16, 5], mat: METAL, art: 'barbed-wire', d: 'You can walk through it, slowly, and it cuts you to ribbons. So can they. Wears out.'},
    beartrap: {n: 'Bear trap', g: 'traps', cost: {scrap: 4, wire: 1}, food: 2, t: 3, hp: 150, flat: true, zone: [6, 4], mat: METAL, art: {set: 'bear-trap-set', sprung: 'bear-trap-sprung', bloody: 'bear-trap-bloody'}, d: 'Shuts on a leg, breaks it, and holds on. Has to be set again by hand.'},
    tripwire: {n: 'Tripwire', g: 'traps', cost: {rope: 1, planks: 1}, food: 1, t: 2, hp: 30, turn: true, wire: 34, flat: true, mat: WOOD, art: 'tripwire-stake', d: 'Whoever walks into it goes down and limps for a good while. The wire snaps: it works once.'},
    armedwire: {n: 'Armed tripwire', g: 'traps', cost: {wire: 1, planks: 1}, food: 1, t: 2.4, hp: 30, turn: true, wire: 34, flat: true, mat: WOOD, art: 'tripwire-stake', bomb: true, d: 'Tie anything with a pin to it. Whoever walks into the wire pulls the pin.'},
    landmine: {n: 'Landmine', g: 'traps', cost: {dynamite: 1, scrap: 2, nails: 10}, food: 2, t: 3.6, hp: 60, flat: true, zone: [6, 4], mat: METAL, art: {set: 'landmine', dud: 'landmine-dud'}, d: 'Dynamite under a plate. A short fuse once stepped on. Sometimes nothing happens, and then somebody has to set it again.'},
    alarm: {n: 'Wired alarm', g: 'traps', cost: {scrap: 2, wire: 1}, food: 1, t: 2, hp: 60, zone: [15, 11], mat: METAL, art: 'tin-can-alarm', d: 'Rattles and beeps when something brushes past it.'},
    nailboard: {n: 'Nail board', g: 'traps', cost: {planks: 1, nails: 20}, food: 1, t: 2, hp: 100, flat: true, turn: true, zone: [9, 5], mat: WOOD, art: 'nail-board', d: 'Nails through a plank, points up. Straight through the sole of a shoe. Wears out.'},
    shelltrap: {n: 'Shell trap', g: 'traps', cost: {planks: 1, scrap: 2, shells12: 1}, food: 2, t: 3.4, hp: 90, faces: true, mat: METAL, art: {set: 'shell-trap', empty: 'shell-trap-empty', up: 'shell-trap-up-and-down'}, d: 'One shotgun shell and a string. Fires at whatever walks across in front of it. Put in another shell to use it again.'},
    logswing: {n: 'Swinging log', g: 'traps', cost: {planks: 5, rope: 2}, food: 4, t: 5, hp: 200, faces: true, burns: 1, mat: WOOD, art: {set: 'log-swing-set', sprung: 'log-swing-sprung', up: 'log-swing-up-and-down', upsprung: 'log-swing-hanging'}, box: [9, 3], d: 'A log on ropes. Sweeps aside everyone in front of it at once. Has to be pulled back up.'},
    slick: {n: 'Petrol slick', g: 'traps', cost: {molotov: 1}, food: 0, t: 1.6, hp: 9999, flat: true, zone: [16, 9], mat: SOFT, art: 'oil-slick', liquid: true, d: 'Pour out a bottle of petrol. Whoever runs across it slips. Any flame sets the lot on fire.'},
    decoy: {n: 'Radio decoy', g: 'traps', cost: {scrap: 2, wire: 1, battery: 1}, food: 1, t: 2.4, hp: 80, mat: METAL, art: 'radio-decoy', box: [6, 3], d: 'Switch it on and the dead go to it instead of you, until they have broken it or the battery is flat.'},
    sporejar: {n: 'Spore jar', g: 'traps', cost: {sporebomb: 1, rope: 1}, food: 1, t: 1.6, hp: 12, flat: true, zone: [7, 5], mat: SOFT, art: {set: 'spore-jar', broken: 'spore-jar-broken'}, d: 'A jar of fungus where feet will find it. The cloud does the rest.'},
    shockmat: {n: 'Shock mat', g: 'traps', cost: {scrap: 2, wire: 2, battery: 1}, food: 2, t: 3.2, hp: 110, flat: true, turn: true, zone: [14, 9], mat: METAL, art: 'shock-mat', d: 'Six good shocks in a battery. Whoever stands on it stops standing.'},
    pit: {n: 'Covered pit', g: 'traps', cost: {planks: 4, cloth: 1}, food: 9, t: 8, hp: 9999, flat: true, zone: [10, 7], mat: SOFT, art: {set: 'covered-pit', sprung: 'open-pit', bloody: 'open-pit-bloody'}, snd: 'dig', liquid: true, d: 'A hole with stakes in it, under leaves. A long climb out. Cover it again and it is as good as new.'},
  };
  // the stations (craft.js): they come as a kit you carry, and the kit is what you get back. In no list: hold the kit, and it goes where you click
  { const S = (n, art, half, hp, mat, o) => Object.assign({n, g: 'stations', food: 1, t: 3.4, hp, slots: 12, mat, art, box: half, d: ''}, o), M = {two: true};
    Object.assign(DEFS, {st_bench: S('Crafting bench', 'crafting-bench', [22, 6], 420, WOOD, {burns: 1}), st_gunbench: S('Gun bench', 'gun-bench', [23, 6], 620, METAL), st_forge: S('Forge', 'forge', [24, 7], 700, METAL, {...M, lit: {radius: 120, power: 1, color: [1, 0.66, 0.36]}}), st_press: S('Ammo press', 'ammo-press', [19, 6], 480, WOOD, {...M, burns: 1}),
      st_stove: S('Drum stove', 'drum-stove', [17, 6], 560, METAL, {...M, lit: {radius: 84, power: 0.9, color: [1, 0.7, 0.42]}}), st_sewing: S('Sewing table', 'sewing-table', [20, 6], 380, WOOD, {...M, burns: 1}), st_lab: S('Chemistry table', 'chemistry-table', [22, 6], 380, WOOD, {...M, burns: 1}), st_map: S('Map table', 'map-table', [24, 8], 420, WOOD, {burns: 1, slots: 0, lit: {radius: 60, power: 0.7, color: [1, 0.86, 0.6]}})});
    for (const [k, kit] of Object.entries({st_bench: 'kit_bench', st_gunbench: 'kit_gunbench', st_forge: 'kit_forge', st_press: 'kit_press', st_stove: 'kit_stove', st_sewing: 'kit_sewing', st_lab: 'kit_lab', st_map: 'kit_map'})) { DEFS[k].cost = {[kit]: 1}; DEFS[k].kit = kit; } }
  for (const [k, d] of Object.entries(DEFS)) { d.k = k; d.trap = d.g === 'traps'; d.used = d.trap && d.feed && d.left ? d.left : 0; d.spin = !d.snap && !d.faces && !d.turn && !d.wire; }
  // which way it's turned: 0 as you see it in the list, 1 facing right, 2 away from you, 3 left
  const turnOf = p => p.up ? (p.a ? 3 : 1) : p.a ? 2 : 0; let PICS = null; const pics = () => PICS || (PICS = global.PROPS ? Object.fromEntries(global.PROPS.list.map(q => [q.k, q])) : {});
  const picOf = (k, r) => pics()[r ? k + '@' + r : k] || pics()[k];
  /** half its footprint on the ground, turned that way: [across, deep] */
  const halfOf = (D, r) => { if (!D.box) return null; if (!D.prop) return r % 2 ? [D.box[1] + 2, Math.max(D.box[1], D.box[0] - 2)] : D.box; const q = picOf(D.prop, r), s = picOf(D.prop, 1); return [Math.max(2.5, (q.w - 3) / 2), q.fh ? (q.h - q.fh - 1) / 2 : s && s.fh ? (s.w - 3) / 2 : Math.max(2.5, Math.min(7, q.w / 3.2))]; };
  /** any furniture or decoration there is, as something you can put down (key 'prop:' + its key; made when first asked for, in no list) */
  function propDef(k) {
    const key = 'prop:' + k, q = pics()[k]; if (!q || q.side) return null; if (DEFS[key]) return DEFS[key];
    const metal = /fridge|locker|safe|metal|vending|container|machine|barrel|drum|boiler|skip|bin|stove|bath|sink|cage|bicycle|trolley|anvil|generator/.test(k), soft = /rug|sofa|bed|pillow|cloth|bag|mat|armchair|curtain|plant|bush|tree|flower|tent/.test(k), up = q.wall || q.small || q.hang, sz = q.w * q.h;
    const d = {k: key, n: q.n, g: 'props', prop: k, art: k, cost: {}, food: 0, t: 0.3, hp: Math.round(40 + Math.min(700, sz * 0.22)), mat: metal ? METAL : soft ? SOFT : WOOD, burns: metal ? 0 : 1, spin: true, trap: false, d: ''};
    if (q.wall) d.hangs = true; if (q.hang) d.lift = 22; if (q.small) d.small = true; if (up) d.flat = d.stands = true; else if (q.flat) d.flat = true; else d.box = [q.w / 2, 4]; if (q.slots) d.slots = q.slots; if (q.light) d.lit = {radius: q.small || q.wall ? 80 : 110, power: 1, color: [1, 0.86, 0.6]};
    Object.defineProperty(DEFS, key, {value: d, enumerable: false}); return d;
  }
  const GROUPS = [['fences', 'Fences'], ['openings', 'Doors, windows'], ['storage', 'Storage'], ['traps', 'Traps']], REACH = 58, PINNED = ['grenade', 'impact', 'smoke', 'flashbang', 'incendiary', 'sporebomb'];
  const keyOf = p => { const d = p.D, a = d.art; if (d.k === 'sentry') return 'sentry-gun'; if (d.prop) return '&' + picOf(a, turnOf(p)).k; if (d.snap === 'tile') return p.up ? a + '-side' : a; if (d.spin) { const n = typeof a === 'string' ? a : a[p.fr ? 'set' : p.st] || a.set, r = turnOf(p); return r ? picOf(n, r).k : n; } if (typeof a === 'string') return d.turn && !d.wire && p.up ? a + '-turned' : a; return p.up && d.faces ? (p.st === 'set' && !p.fr || !a.upsprung ? a.up : a.upsprung) : a[p.fr && p.st === 'sprung' ? 'set' : p.st] || a.set; };

  /** the sentry: a tripod, and its gun turned sixteen ways, one barrel or two. Drawn here, added under the sheet: sentry-gun (as the list shows it), sentry-foot, sentry-0..15, sentry2-0..15 */
  function turrets(c0, at, mk) {
    const S = 30, c = mk(Math.max(c0.width, S * 18), c0.height + S * 3 + 2), g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(c0, 0, 0); const Y = c0.height + 1, px = (X, y, x1, y1, col) => { g.fillStyle = col; g.fillRect(X + Math.round(x1), y + Math.round(y1), 1, 1); };
    const foot = (X, y) => { const line = (x0, y0, x1, y1, a, b) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let k = 0; k <= n; k++) { const u = k / n; px(X, y, x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, a); px(X, y, x0 + (x1 - x0) * u + 1, y0 + (y1 - y0) * u, b); } }; line(15, 16, 7, 27, '#2a2e33', '#59616a'); line(15, 16, 22, 27, '#3b4148', '#2a2e33'); line(15, 16, 15, 28, '#59616a', '#3b4148'); for (const [a, b] of [[6, 27], [22, 27], [14, 28]]) { g.fillStyle = '#1c1f23'; g.fillRect(X + a, y + b, 3, 1); } g.fillStyle = '#3b4148'; g.fillRect(X + 12, y + 14, 7, 3); g.fillStyle = '#6d7680'; g.fillRect(X + 12, y + 14, 7, 1); };
    const gun = (X, y, a, two) => { const ca = Math.cos(a), sa = Math.sin(a), ink = new Map(), put = (u, v, h, col) => { const x1 = Math.round(15 + u * ca - v * sa), y1 = Math.round(13 + (u * sa + v * ca) * 0.72 - h); ink.set(x1 + ',' + y1, col); }, FACE = ['#8b949c', '#59616a', '#3b4148'];
      for (let h = 0; h < 5; h++) for (let u = -6; u <= 4; u += 0.5) for (let v = -3.4; v <= 3.4; v += 0.5) put(u, v, h, h === 4 ? Math.abs(v) > 2.9 ? '#6d7680' : u < -4 ? '#c8a03a' : FACE[0] : v * ca + u * sa > 2.4 ? FACE[1] : FACE[2]);
      for (const o of two ? [-1.8, 1.8] : [0]) for (let u = 4; u <= 13; u += 0.5) for (let v = -0.8; v <= 0.8; v += 0.5) { put(u, o + v, 2, '#2a2e33'); put(u, o + v, 3, u > 11.5 ? '#14161a' : '#59616a'); } for (let u = -2; u <= 1; u += 0.5) for (let h = 0; h < 4; h++) { put(u, 4.4, h, '#4a5a2c'); put(u, 4.9, h, h === 3 ? '#7c8f4a' : '#5d6e36'); } put(2, 0, 5, '#ff4a3a'); put(2.6, 0, 5, '#ff8a6a');
      for (const [k, col] of ink) { const [x1, y1] = k.split(',').map(Number); px(X, y, x1, y1, col); } };
    foot(0, Y); at['sentry-foot'] = [0, Y, S, S]; foot(S, Y); gun(S, Y, 0.35, false); at['sentry-gun'] = [S, Y, S, S]; for (let t = 0; t < 2; t++) for (let k = 0; k < 16; k++) { const X = k * S, y = Y + S * (t + 1); gun(X, y, k / 16 * TAU, !!t); at[(t ? 'sentry2-' : 'sentry-') + k] = [X, y, S, S]; } for (const k of ['sentry-gun']) at[k + '#1'] = at[k + '#2'] = at[k]; return {canvas: c, at};
  }
  /** the pictures of everything that can be built, packed in one canvas: at[key] = [x, y, w, h], and key + '#1', '#2' for how it looks battered */
  function sheet(mk, img, P) {
    const names = new Set(), at = {}, add = k => { if (P.list.some(q => q.k === k)) names.add(k); };
    for (const d of Object.values(DEFS)) { for (const a of typeof d.art === 'string' ? [d.art] : Object.values(d.art)) add(a); if (typeof d.art === 'string') { add(d.art + '-side'); add(d.art + '-turned'); } if (d.spin) for (const a of typeof d.art === 'string' ? [d.art] : Object.values(d.art)) for (const r of [1, 2, 3]) add(a + '@' + r); }
    const L = [...names].map(k => P.list.find(q => q.k === k)).sort((a, b) => b.h - a.h), Wd = 2500; let x = 0, y = 0, rh = 0; const put = [];
    for (const q of L) for (let w = 0; w < 3; w++) { if (x + q.w + 1 > Wd) { x = 0; y += rh + 1; rh = 0; } at[q.k + (w ? '#' + w : '')] = [x, y, q.w, q.h]; put.push([q, x, y, w]); x += q.w + 1; rh = Math.max(rh, q.h); }
    const c = mk(Wd, y + rh + 1), g = c.getContext('2d', {willReadFrequently: true});
    for (const [q, X, Y, w] of put) {
      g.drawImage(img, q.x, q.y, q.w, q.h, X, Y, q.w, q.h); if (!w) continue;
      let s = q.x * 31 + q.y * 17 + 7; const r = () => (s = (s * 16807 + 11) % 2147483647) / 2147483647, n = Math.round(q.w * q.h / 30 * w);
      for (let k = 0; k < n; k++) { const px = X + 1 + Math.floor(r() * (q.w - 3)), py = Y + Math.floor(r() * (q.h - 2)); if (r() < 0.6) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = r() < 0.6 ? 'rgba(20,12,8,.55)' : 'rgba(255,240,210,.18)'; g.fillRect(px, py, 1 + (r() * 2 | 0), 1 + (r() * 2 | 0)); g.globalCompositeOperation = 'source-over'; } else if (r() < 0.4 * w) g.clearRect(px, py, 1 + (r() * 3 | 0), 1 + (r() * 2 | 0)); }
    }
    return turrets(c, at, mk);
  }

  class Works {
    constructor(C) { this.C = C; this.list = []; this.low = new Map(); this.solids = []; this.seq = 1000; this.held = []; this.ver = 0; this.time = 0; }
    clear() { for (const p of this.list.slice()) this._gone(p); this.list.length = 0; this.solids.length = 0; this.low.clear(); this.held.length = 0; this.ver++; }
    byId(id) { for (const p of this.list) if (p.id === id) return p; return null; }
    lowAt(tx, ty) { return this.low.get(ty * this.C.mw + tx) || null; }

    // ------------------------------------------------------------ where things can go
    /** can `key` go there? (x, y): where you point; up: turned. Returns where exactly, or {no: why it can't}, always with a place to show it */
    can(key, x, y, up, who, turned, a) {
      const C = this.C, D = DEFS[key], me = who || C.me, d0 = Math.hypot(x - me.x, y - me.y);
      if (D.snap === 'window') { const w = C.doors.windows.reduce((b, q) => { const e = Math.hypot(q.tx * T + 8 - x, q.ty * T + 8 - y); return e < (b ? b.e : 20) ? {q, e} : b; }, null); if (!w) return {x, y, up, no: 'window'}; const s = {x: w.q.tx * T + 8, y: w.q.ty * T + 8, up: !w.q.across, win: w.q}; if (w.q.boards) s.no = 'taken'; else if (Math.hypot(s.x - me.x, s.y - me.y) > REACH) s.no = 'far'; return s; }
      if (D.snap === 'door') { const d = C.doors.near(x, y, 20); if (!d) return {x, y, up, no: 'door'}; const s = {x: d.cx, y: d.cy, up: !d.across, door: d}; if (!d.shut) s.no = 'open'; else if (d.planks) s.no = 'taken'; else if (Math.hypot(d.cx - me.x, d.cy - me.y) > REACH) s.no = 'far'; return s; }
      if (d0 > REACH - 6 && !D.prop) { const k = (REACH - 6) / d0; x = me.x + (x - me.x) * k; y = me.y + (y - me.y) * k; }
      if (D.snap === 'tile') {
        const tx = Math.floor(x / T), ty = Math.floor(y / T), W = (a, b) => C.at(a, b) === 1 || C.at(a, b) === 2 || !!this.lowAt(a, b) || !!C.doors.at(a, b);
        // left alone it turns the way the walls and fences beside it run
        if (!turned) { const h = (W(tx - 1, ty) ? 1 : 0) + (W(tx + 1, ty) ? 1 : 0), v = (W(tx, ty - 1) ? 1 : 0) + (W(tx, ty + 1) ? 1 : 0); if (h !== v) up = v > h; }
        const s = {x: tx * T + 8, y: ty * T + 8, tx, ty, up}; if (C.at(tx, ty) || this.lowAt(tx, ty) || C.doors.at(tx, ty)) s.no = 'taken';
        else if (D.isDoor && !(up ? W(tx, ty - 1) && W(tx, ty + 1) : W(tx - 1, ty) && W(tx + 1, ty))) s.no = 'frame';
        else { const B = this._box({D, up, tx, ty, x: s.x, y: s.y}), full = D.isDoor ? [tx * T, ty * T, tx * T + T, ty * T + T] : B; if (this._bodies(full)) s.no = 'body'; else if (this.solids.some(q => q.B[0] < full[2] && q.B[2] > full[0] && q.B[1] < full[3] && q.B[3] > full[1])) s.no = 'taken'; }
        return s;
      }
      x = Math.round(x); y = Math.round(y); const s = {x, y, up: !!up, a}, Z = halfOf(D, turnOf({up, a})) || (D.wire ? (up ? [2, D.wire / 2] : [D.wire / 2, 2]) : D.foot || (D.zone ? (up && D.turn ? [D.zone[1], D.zone[0]] : D.zone) : [8, 4])), hx = Z[0], hy = Z[1];
      if (D.hangs) {                                                   // on a wall: the one above you, or beside you if it's turned
        const q = picOf(D.prop, turnOf({up, a})), tx = Math.floor(x / T); let ty = Math.floor(y / T); const W = (i, j) => C.at(i, j) === 1; if (!up) { if (W(tx, ty) && !W(tx, ty + 1)) ty++; if (!W(tx, ty - 1) || W(tx, ty)) { s.no = 'wall'; return s; } s.y = ty * T + 0.25; s.lift = Math.max(0, Math.round((18 - q.h) / 2)); s.a = 0; return s; }
        const w = a ? 1 : -1; if (W(tx, ty) || !W(tx + w, ty)) { s.no = 'wall'; return s; } s.x = a ? tx * T + T - q.w / 2 : tx * T + q.w / 2; s.lift = 12; return s;
      }
      if (D.small) { const t = C.table && C.table(x, y); if (t) { s.y = t.y + 0.4; s.lift = Math.max(0, t.y - y); return s; } }
      for (const [i, j] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) if (C.at(Math.floor((x + i * hx) / T), Math.floor((y + j * hy) / T))) { s.no = 'wall'; return s; }
      const B = D.box ? [x - hx, y - hy * 2 + 1, x + hx, y + 1] : [x - hx, y - hy, x + hx, y + hy];
      for (const q of this.list) { if (Math.abs(q.x - x) > 60 || Math.abs(q.y - y) > 60) continue; const f = q.D.foot, b = f ? [q.x - f[0], q.y - f[1], q.x + f[0], q.y + f[1]] : q.B || q.Z; if (!b || q.k === 'alarm' && !D.box) continue; const m = D.flat && q.D.flat ? 3 : 0; if (b[0] + m < B[2] && b[2] - m > B[0] && b[1] + m < B[3] && b[3] - m > B[1]) { s.no = 'taken'; return s; } }
      if (D.box && !D.flat && this._bodies(B)) s.no = 'body'; return s;
    }
    _bodies(B) { let n = false; this.feet(B[0] - 5, B[1] - 3, B[2] + 5, B[3] + 3, () => { n = true; }, true); return n; }
    _box(p) { const D = p.D; if (D.snap === 'tile') { const X = p.tx * T, Y = p.ty * T, h = D.half || 3; return p.up ? [X + 8 - h, Y, X + 8 + h, Y + T] : [X, Y + 13 - h * 2, X + T, Y + 14]; } if (!D.box) return null; const Z = halfOf(D, turnOf(p)); return [p.x - Z[0], p.y - Z[1] * 2 + 1, p.x + Z[0], p.y + 1]; }

    // ------------------------------------------------------------ up it goes, down it comes
    place(key, s, by) {
      const C = this.C, D = DEFS[key]; this.ver++;
      if (D.isDoor) return C.doors.add({x: s.tx, y: s.ty, mat: 'makeshift', hinge: s.up ? 'top' : 'left', inside: s.up ? (by && by.x > s.x ? 'right' : 'left') : by && by.y > s.y ? 'down' : 'up', state: 'closed', gate: !this._framed(s), built: true, by});
      const p = {id: ++this.seq, k: key, D, x: s.x, y: s.y, up: !!s.up, tx: s.tx, ty: s.ty, hp: D.hp, max: D.hp, st: 'set', by: by || null, t: 0, cd: 0, jolt: 0, joltT: 9, shut: true, thin: true, m: {m: 3, kicks: 3, hp: D.hp}, seen: new Map(), a: s.a || 0, lift: s.lift || (D.lift || 0), seed: R()};
      if (s.win || s.door) {                                           // nailed onto something that is there already
        p.win = s.win || null; p.door = s.door || null; p.on = true; p.cx = p.x; p.cy = p.y; p.B = null; p.side = by ? (p.up ? Math.sign(by.x - s.x) : Math.sign(by.y - s.y)) || 1 : 1;
        if (p.win) p.win.boards = p; else p.door.planks = p; this.list.push(p); C.changed(p.win || p.door); return p;
      }
      p.B = D.flat ? null : this._box(p); p.across = !p.up; p.px = p.up ? 1 : 0; p.py = p.up ? 0 : 1;
      if (D.snap === 'tile') { p.low = true; p.cx = s.tx * T + 8; p.cy = p.up ? s.ty * T + 8 : (p.B[1] + p.B[3]) / 2; this.low.set(s.ty * C.mw + s.tx, p); }
      else { p.cx = p.x; p.cy = p.B ? (p.B[1] + p.B[3]) / 2 : p.y; p.free = true; if (p.B) this.solids.push(p); }
      if (D.wire) { p.ends = p.up ? [p.x, p.y - D.wire / 2, p.x, p.y + D.wire / 2] : [p.x - D.wire / 2, p.y, p.x + D.wire / 2, p.y]; p.Z = [Math.min(p.ends[0], p.ends[2]) - 3, p.ends[1] - 3, p.ends[2] + 3, p.ends[3] + 3]; }
      else if (D.zone) { const z = p.up && D.turn ? [D.zone[1], D.zone[0]] : D.zone; p.Z = [p.x - z[0], p.y - z[1], p.x + z[0], p.y + z[1]]; }
      if (D.faces) p.dir = p.up ? (p.a === 1 ? -Math.PI / 2 : Math.PI / 2) : p.a === 1 ? Math.PI : 0;
      if (D.slots) p.slots = new Array(D.slots).fill(null); if (D.lit) p.lamp = C.light.add(Object.assign({x: p.x, y: p.y + (D.hangs ? 4 : 1), flicker: 0.12, static: true}, D.lit));
      if (key === 'shockmat') p.left = 6; if (key === 'decoy') p.left = 50; if (D.left) p.left = D.left; if (s.veil) { p.veil = s.veil; p.map = true; } if (s.map) p.map = true; if (D.bomb) p.st = 'bare'; if (D.trap) p.wait = 0.8;
      this.list.push(p); if (p.low || p.B) C.linked(p, true); return p;
    }
    _framed(s) { const C = this.C, w = (a, b) => C.at(a, b) === 1; return s.up ? w(s.tx, s.ty - 1) && w(s.tx, s.ty + 1) : w(s.tx - 1, s.ty) && w(s.tx + 1, s.ty); }
    _gone(p) {
      const i = this.list.indexOf(p); if (i < 0) return false; this.list.splice(i, 1); p.shut = false; p.dead = true; this.ver++; if (p.lamp) this.C.light.remove(p.lamp); if (p.win) { p.win.boards = null; this.C.changed(p.win); } if (p.door && !p.door.gone) { p.door.planks = null; this.C.changed(p.door); }
      if (p.low) this.low.delete(p.ty * this.C.mw + p.tx); const j = this.solids.indexOf(p); if (j >= 0) this.solids.splice(j, 1); if (p.low || p.B) this.C.linked(p, false); return true;
    }
    /** what was in it, on the ground */
    _spill(p) { const C = this.C; if (p.slots) for (const it of p.slots) if (it) C.drop(it, p.x, p.y); if (p.bomb) C.drop(p.bomb, p.x, p.y); p.slots = null; p.bomb = null; }
    remove(p) { this._spill(p); this._gone(p); }
    /** the first fence or chest on a straight line, nearer than `len`: {p, t, nx, ny} or null */
    ray(x, y, dx, dy, len) {
      let best = null; const ex = x + dx * len, ey = y + dy * len, x0 = Math.min(x, ex) - 9, x1 = Math.max(x, ex) + 9, y0 = Math.min(y, ey) - 9, y1 = Math.max(y, ey) + 9;
      const see = p => {
        if (p.cx < x0 - 8 || p.cx > x1 + 8 || p.cy < y0 - 8 || p.cy > y1 + 8) return; const B = p.B; let t0 = -1e9, t1 = 1e9, nx = 0, ny = 0;
        if (Math.abs(dx) < 1e-6) { if (x < B[0] || x > B[2]) return; } else { let a = (B[0] - x) / dx, b = (B[2] - x) / dx; if (a > b) { const q = a; a = b; b = q; } if (a > t0) { t0 = a; nx = -Math.sign(dx); ny = 0; } if (b < t1) t1 = b; }
        if (Math.abs(dy) < 1e-6) { if (y < B[1] || y > B[3]) return; } else { let a = (B[1] - y) / dy, b = (B[3] - y) / dy; if (a > b) { const q = a; a = b; b = q; } if (a > t0) { t0 = a; nx = 0; ny = -Math.sign(dy); } if (b < t1) t1 = b; }
        if (t0 > t1 || t0 < 0 || t0 > len || best && t0 >= best.t) return; best = {p, t: t0, nx, ny, s: 0.5};
      };
      for (const p of this.low.values()) see(p); for (const p of this.solids) see(p); return best;
    }
    /** part of what it cost comes back, less the more broken it is */
    refund(key, k, x, y, who) { const C = this.C; if (DEFS[key].kit) { C.give(DEFS[key].kit, 1, x, y, who); return; } for (const [it, n] of Object.entries(DEFS[key].cost)) { const got = Math.floor(n * 0.6 * k + (n === 1 ? 0.45 : 0.3)); if (got > 0) C.give(it, got, x, y, who); } }
    hurt(p, dmg, o = {}) {
      if (!p || p.dead || !(dmg > 0) || p.D.liquid) return false; if (p.veil && !o.quiet) p.veil = ''; const C = this.C, m = p.D.mat, x = o.x === undefined ? p.x : o.x, y = o.y === undefined ? p.y : o.y, back = Math.atan2(-(o.dy || 0), -(o.dx || 0));
      p.hp -= dmg; p.joltT = 0; p.jolt = Math.min(2.2, 0.8 + dmg / 40) * (R() < 0.5 ? -1 : 1);
      if (!o.quiet) { for (let k = 0; k < m.bang.length; k += 2) C.snd(m.bang[k], {x, y, vol: (k ? 0.45 : 0.6) * (0.6 + Math.min(0.6, dmg / 60)), rate: m.bang[k + 1] * rnd(0.94, 1.06), merge: 0.04}); C.fx('chips', x, y, {z: p.D.flat ? 3 : 10, dir: back, colors: m.chips, count: dmg > 24 ? [4, 8] : [1, 4]}); if (m.sparks && dmg > 20) C.fx('bsparks', x, y, {z: 9, dir: back, count: [3, 6]}); }
      if (o.by === 'blast' && (p.k === 'landmine' || p.bomb) && !p.lit) { this._boomNow(p, rnd(0.05, 0.25)); return true; }
      if (p.hp > 0) return false; this.wreck(p, o); return true;
    }
    wreck(p, o = {}) {
      const C = this.C, m = p.D.mat; if (p.k === 'sporejar' && p.st === 'set') { p.hp = 1; this._trip.sporejar.call(this, p, null); return; }
      this._spill(p); if (!this._gone(p)) return; C.snd(m.brk, {x: p.x, y: p.y, vol: 0.95, rate: rnd(0.92, 1.08)}); if (m === WOOD) C.snd('thud', {x: p.x, y: p.y, vol: 0.5});
      C.fx('chips', p.x, p.y, {z: 9, dir: Math.atan2(o.dy || 0, o.dx || 0.01), colors: m.chips, count: [14, 22]}); C.fx('chips', p.x, p.y, {z: 5, dir: R() * TAU, colors: m.chips, count: [6, 10]}); C.fx('impactdust', p.x, p.y, {z: 6, dir: R() * TAU, count: [6, 10]});
    }

    // ------------------------------------------------------------ who is standing there
    /** cb(v) for everybody with their feet in that box: v = {w} (a person) or {i, uid} (one of the dead) */
    feet(x0, y0, x1, y1, cb, all) {
      const C = this.C, H = C.horde; for (const w of C.folk.slice()) if ((!w.down || all) && w.x > x0 && w.x < x1 && w.y > y0 && w.y < y1) cb({w, x: w.x, y: w.y, v: Math.hypot(w.vx, w.vy), id: 'p' + (w.id || C.folk.indexOf(w))});
      const buf = this._buf || (this._buf = new Int32Array(160)), n = H.count ? H.query(x0, y0, x1, y1, buf) : 0, U = []; for (let k = 0; k < n; k++) { const i = buf[k]; if (H.alive[i] && !H.down[i] && H.x[i] > x0 && H.x[i] < x1 && H.y[i] > y0 && H.y[i] < y1) U.push(H.uid[i]); }
      for (const uid of U) { const i = C.index(uid); if (i >= 0 && H.alive[i] && !H.down[i]) cb({i, uid, x: H.x[i], y: H.y[i], v: Math.hypot(H.vx[i], H.vy[i]), id: uid}); }
    }
    /** held where they are for a while */
    hold(v, secs, p) { this.held = this.held.filter(h => v.w ? h.w !== v.w : h.uid !== v.uid); this.held.push({w: v.w || null, uid: v.uid || 0, x: v.x, y: v.y, t: secs, p}); if (v.w) v.w.caught = secs; }
    /** wound in: whoever is held there comes along, till they're at (x, y) */
    reel(v, secs, p, x, y) { this.hold(v, secs, p); const h = this.held[this.held.length - 1]; h.to = [x, y]; p.reel = h; }
    letGo(p) { for (const h of this.held) if (h.p === p) h.t = 0; }
    _holding(dt) {
      const C = this.C, H = C.horde; for (let k = this.held.length - 1; k >= 0; k--) {
        const h = this.held[k]; h.t -= dt; let on = h.t > 0 && !(h.p && h.p.dead); if (h.to && on) { const ex = h.to[0] - h.x, ey = h.to[1] - h.y, e = Math.hypot(ex, ey); if (e > 2) { const s = Math.min(1, 150 * dt / e), X = h.x + ex * s, Y = h.y + ey * s; if (!C.at(Math.floor(X / T), Math.floor((Y + 2) / T)) && !C.at(Math.floor(X / T), Math.floor((Y - 2) / T))) { h.x = X; h.y = Y; } else h.to = null; } }
        if (h.w) { const w = h.w; if (on && !w.down && C.folk.includes(w)) { w.vx *= 0.2; w.vy *= 0.2; w.x = h.x; w.y = h.y; w.caught = h.t; if (w.state === 'move') w.state = 'idle'; } else { w.caught = 0; on = on && !!w.down && !w.down.dead; } }
        else { const i = C.index(h.uid); if (i < 0 || !H.alive[i]) on = false; else if (on && !H.down[i]) { H.x[i] = h.x; H.y[i] = h.y; } }
        if (!on) { if (h.p && h.p.reel === h) h.p.reel = null; this.held.splice(k, 1); }
      }
    }

    // ------------------------------------------------------------ every frame
    update(dt) {
      const C = this.C, H = C.horde; this.time += dt; this._holding(dt); if (!this.list.length) return; const guest = !!C.guest && C.guest();
      this._push();
      if ((this._upT = (this._upT || 0) - dt) <= 0 || this._upN !== this.list.length || this._upV !== this.ver || this._upL !== this.list[this.list.length - 1]) { this._upT = 0.25; this._upN = this.list.length; this._upV = this.ver; this._upL = this.list[this.list.length - 1]; this._up = this.list.filter(p => !p.map || !this._asleep(p)); }     // (those that came with the map sleep while nobody's about)
      for (const p of this._up) {
        if (p.dead) continue; if (p.joltT < 1) p.joltT += dt; if (p.cd > 0) p.cd -= dt; if (p.wait > 0) { p.wait -= dt; continue; }
        if (guest) { /* (somebody else's world: what burns is told) */ } else if (p.D.burns || p.k === 'slick' || p.D.fuel || p.D.g === 'storage' && p.D.mat === WOOD) { if ((p.fireT = (p.fireT || R()) - dt) <= 0) { p.fireT = 0.25; if (C.burning(p.x, p.y - 3)) { if (p.k === 'slick' || p.D.fuel) { this._ignite(p); continue; } this.hurt(p, 9, {quiet: true}); if (p.dead) continue; C.fx('flame', p.x + rnd(-6, 6), p.y - 2, {z: rnd(2, 14)}); } } }
        if (p.lamp && (p.flT = (p.flT || 0) - dt) <= 0) { p.flT = 0.06; C.fx('flame', p.x, p.y - 1, {z: 24}); if (R() < 0.1) C.fx('ember', p.x, p.y, {z: 28}); }
        if (!p.D.trap) continue;
        if (p.lit > 0) { p.lit -= dt; if ((p.beepT = (p.beepT || 0) - dt) <= 0) { p.beepT = 0.16; C.snd('beep', {x: p.x, y: p.y, vol: 0.5, rate: 1.5}); } if (p.lit <= 0) this._mine(p); continue; }
        const F = this._run[p.k]; this.now = p; if (F) F.call(this, p, dt); this.now = null; if (p.dead || !p.Z) continue;
        const step = this._trip[p.k]; if (!step || p.st !== 'set' && p.st !== 'bare' && p.st !== 'on') continue;
        this.feet(p.Z[0], p.Z[1], p.Z[2], p.Z[3], v => { if (p.dead || p.st !== 'set' && p.st !== 'bare' && p.st !== 'on') return; if ((p.seen.get(v.id) || 0) > this.time) return; if (v.w && v.w.wary && v.w.wary.has(p.id)) return; if (C.mine && !C.mine(v)) return; if (p.seen.size > 400) p.seen.clear(); this.trip(p, v); });
      }
    }
    /** it goes off, under v (or whatever stands there) */
    trip(p, v) { p.veil = ''; const was = this.now; this.now = p; this._trip[p.k].call(this, p, v); this.now = was; }
    /** a trap that came with the map: nobody within half a screen or so of it, and it doesn't so much as look. (Nor do the dead set them all off while nobody's there) */
    _asleep(p) { const F = this.C.folk; for (let k = 0; k < F.length; k++) if (Math.abs(F[k].x - p.x) < 480 && Math.abs(F[k].y - p.y) < 360) return false; return true; }
    /** the first one in front of it, nearer than its reach */
    _front(p, wide = 6) {
      const C = this.C, c = Math.cos(p.dir), s = Math.sin(p.dir), L = p.D.look, ax = p.x + c * 12, ay = p.y + s * 8, bx = p.x + c * L, by = p.y + s * L; let hit = null;
      this.feet(Math.min(ax, bx) - wide, Math.min(ay, by) - wide + 1, Math.max(ax, bx) + wide, Math.max(ay, by) + wide - 1, v => { const d = (v.x - p.x) * c + (v.y - p.y) * s; if (d > 8 && (!hit || d < hit.d) && (!C.mine || C.mine(v)) && !(v.w && v.w.wary && v.w.wary.has(p.id)) && C.open(p.x + c * 9, p.y + s * 9, v.x, v.y)) hit = {d, v}; }); return hit && hit.v;
    }
    /** gone, and nothing left of it */
    undo(p) { this._gone(p); }
    /** chests and posts are in the way: bodies go round them, and the dead lean on them */
    _push() {
      const C = this.C, H = C.horde, buf = this._buf2 || (this._buf2 = new Int32Array(96)); if (!H.count) return;
      for (const p of this.solids) { const B = p.B, n = H.query(B[0] - 8, B[1] - 6, B[2] + 8, B[3] + 6, buf); for (let k = 0; k < n; k++) {
        const i = buf[k]; if (!H.alive[i] || H.down[i]) continue; const x = H.x[i], y = H.y[i], ox = Math.min(x + 6.5 - B[0], B[2] - x + 6.5), oy = Math.min(y + 3.9 - B[1], B[3] - y + 3.9); if (ox <= 0 || oy <= 0) continue;
        if (ox < oy) H.x[i] += x < p.cx ? -ox : ox; else H.y[i] += y < p.cy ? -oy : oy; H._walls(i); } }
    }
    _boomNow(p, t) { p.lit = Math.max(0.02, t); p.beepT = 0; }
    _mine(p) { const C = this.C, b = p.bomb; p.bomb = null; this._gone(p); if (b) C.blast(p.x, p.y - 2, b.key); else C.blast(p.x, p.y, 'dynamite'); }
    _ignite(p) { this._gone(p); this.C.blast(p.x, p.y, 'molotov'); }
    /** the wire is gone; a stake or two is all that is left of it */
    _snap(p) { this.C.snd('twang', {x: p.x, y: p.y, vol: 1}); this._gone(p); this.C.fx('chips', p.x, p.y, {z: 5, dir: R() * TAU, colors: ['#d8c69a', '#a48c60'], count: [3, 6]}); }
  }
  /** things some traps do without anybody on them */
  Works.prototype._run = {
    decoy(p, dt) { const C = this.C; if (p.st !== 'on') return; p.left -= dt; if ((p.sT = (p.sT || 0) - dt) <= 0) { p.sT = rnd(0.9, 1.5); C.snd('static', {x: p.x, y: p.y, vol: 1, rate: rnd(0.8, 1.3)}); if (R() < 0.4) C.snd('beep', {x: p.x, y: p.y, vol: 0.5, rate: rnd(0.7, 1.2), delay: 0.3}); } if (p.left <= 0) { p.st = 'flat'; C.snd('lampclick', {x: p.x, y: p.y, vol: 0.8}); }
      if ((p.hitT = (p.hitT || 0) - dt) <= 0) { p.hitT = 0.3; const H = C.horde; this.feet(p.x - 24, p.y - 20, p.x + 24, p.y + 18, v => { if (v.uid && (!C.mine || C.mine(v)) && H.attacks && !H.dAtk[v.i] && H.dCd[v.i] <= 0 && !H.atk[v.i] && !(H.stunT[v.i] > 0)) H._startDoor(v.i, p); }); } },
    shelltrap(p) {
      if (p.st !== 'set' || (p.look = (p.look || 0) + 1) % 2) return; const C = this.C, c = Math.cos(p.dir), s = Math.sin(p.dir), L = 78, ax = p.x + c * 12, ay = p.y + s * 8, bx = p.x + c * L, by = p.y + s * L; let hit = null;
      this.feet(Math.min(ax, bx) - 6, Math.min(ay, by) - 5, Math.max(ax, bx) + 6, Math.max(ay, by) + 5, v => { const d = (v.x - p.x) * c + (v.y - p.y) * s; if (d > 8 && (!hit || d < hit.d) && (!C.mine || C.mine(v)) && !(v.w && v.w.wary && v.w.wary.has(p.id)) && C.open(p.x + c * 9, p.y + s * 9, v.x, v.y)) hit = {d, v}; }); if (hit) this.trip(p, hit.v);
    },
    // the ones that look out in front of them
    darts(p) { if (p.st === 'set' && p.left > 0 && !(p.cd > 0) && !((p.look = (p.look || 0) + 1) % 2)) { const v = this._front(p); if (v) this.trip(p, v); } },
    scrapblast(p) { if (p.st === 'set' && p.left > 0 && !((p.look = (p.look || 0) + 1) % 2)) { const v = this._front(p, 11); if (v) this.trip(p, v); } },
    chainhook(p) { if (p.st === 'set' && !((p.look = (p.look || 0) + 1) % 2)) { const v = this._front(p); if (v) this.trip(p, v); } },
    flamejet(p, dt) {
      const C = this.C; if (p.jet > 0) {
        p.jet -= dt; if ((p.jetT = (p.jetT || 0) - dt) > 0) return; p.jetT = 0.07; const c = Math.cos(p.dir), s = Math.sin(p.dir), n = Math.min(1, (0.9 - p.jet) * 3.4 + 0.25);
        for (let q = 0; q < 6; q++) { const d = 14 + rnd(0, 1) * 50 * n, w = d * 0.12; C.fx('flame', p.x + c * d + rnd(-w, w), p.y + s * d + rnd(-w, w) * 0.7, {z: rnd(3, 9)}); } C.fx('ember', p.x + c * 30 * n, p.y + s * 30 * n, {z: 8});
        if ((p.jetN = (p.jetN || 0) + 1) % 4 === 1) this.feet(Math.min(p.x + c * 10, p.x + c * 62 * n) - 8, Math.min(p.y + s * 8, p.y + s * 62 * n) - 8, Math.max(p.x + c * 10, p.x + c * 62 * n) + 8, Math.max(p.y + s * 8, p.y + s * 62 * n) + 8, v => { if (C.open(p.x + c * 9, p.y + s * 9, v.x, v.y)) C.hurt(v, {dmg: v.w ? 5 : 15, part: R() < 0.6 ? (R() < 0.5 ? 'legL' : 'legR') : 'torso', burn: 0.16, dx: c, dy: s, cause: 'fire'}); }); return;
      }
      if (p.st === 'set' && p.left > 0 && !(p.cd > 0) && !((p.look = (p.look || 0) + 1) % 2)) { const v = this._front(p, 8); if (v) this.trip(p, v); }
    },
    pendulum(p, dt) {
      const C = this.C; if (p.st === 'set') { if ((p.look = (p.look || 0) + 1) % 2) return; let hit = null; this.feet(...logZone(p), v => { if (!hit && (!C.mine || C.mine(v)) && !(v.w && v.w.wary && v.w.wary.has(p.id))) hit = v; }); if (hit) this.trip(p, hit); return; }
      if (!(p.go > 0)) return; p.goT -= dt; p.fr = p.goT < 0.26 ? 1 : 0; if (p.goT > 0) return; p.go--; p.goT = 0.62 + (8 - p.go) * 0.03; if (p.go <= 0) { p.fr = 0; return; } this._sweep(p, 0.5 + p.go / 16);
    },
    spikeplate(p, dt) { if (p.st === 'up1' && (p.upT = (p.upT || 0) - dt) <= 0) { p.st = 'set'; p.wait = 0.5; this.C.snd('trapset', {x: p.x, y: p.y, vol: 0.5, rate: 0.8}); } },
    springboard(p, dt) { if (p.st === 'up1' && (p.upT = (p.upT || 0) - dt) <= 0) { p.st = 'set'; p.wait = 0.4; this.C.snd('trapset', {x: p.x, y: p.y, vol: 0.6}); } },
    /** runs while there's somebody within a few steps of it */
    /** looks for the nearest one it can see and turns to it, then shoots for as long as there is one */
    sentry(p, dt) {
      const C = this.C; if (p.kickT > 0) p.kickT -= dt; if (p.want !== undefined) { const d = Math.atan2(Math.sin(p.want - p.dir0), Math.cos(p.want - p.dir0)); p.dir0 += Math.max(-dt * 9, Math.min(dt * 9, d)); } else p.dir0 = p.up ? (p.a === 1 ? -Math.PI / 2 : Math.PI / 2) : p.a === 1 ? Math.PI : 0;
      if (p.want === undefined) p.want = p.dir0; if (p.st !== 'set' || p.left <= 0 || p.cd > 0 || (p.lookT = (p.lookT || 0) - dt) > 0) return; p.lookT = 0.08; const L = p.D.look * (p.ch && p.ch.includes('r') ? 1.34 : 1); let hit = null;
      this.feet(p.x - L, p.y - L * 0.9, p.x + L, p.y + L * 0.9, v => { if (v.w && (C.friend(v.w) || v.w.down)) return; const d = Math.hypot(v.x - p.x, v.y - p.y); if (d < L && (!hit || d < hit.d) && (!C.mine || C.mine(v)) && C.open(p.x, p.y + 3, v.x, v.y)) hit = {d, v}; }); if (!hit) return;
      p.want = Math.atan2(hit.v.y - p.y, hit.v.x - p.x); const off = Math.abs(Math.atan2(Math.sin(p.want - p.dir0), Math.cos(p.want - p.dir0))); if (off < 0.3) this.trip(p, hit.v);
    },
    saw(p, dt) {
      const C = this.C; if (p.st === 'flat') return; if ((p.lookT = (p.lookT || 0) - dt) <= 0) { p.lookT = 0.25; let any = false; this.feet(p.x - 52, p.y - 40, p.x + 52, p.y + 40, () => { any = true; }); if (any && p.st === 'set') { p.st = 'on'; C.snd('lampclick', {x: p.x, y: p.y, vol: 0.6}); p.sT = 0; } else if (!any && p.st === 'on') p.st = 'set'; }
      if (p.st !== 'on') { p.fr = 0; return; } p.left -= dt; p.fr = (this.time * 16 | 0) % 2; if ((p.sT -= dt) <= 0) { p.sT = 0.34; C.snd('saw', {x: p.x, y: p.y, vol: 0.5, rate: rnd(1.5, 1.7)}); if (R() < 0.3 && C.noise) C.noise(p, p.x, p.y, 150); } if (p.left <= 0) { p.st = 'flat'; p.fr = 0; C.snd('lampclick', {x: p.x, y: p.y, vol: 0.8, rate: 0.8}); }
    },
    siren(p, dt) {
      const C = this.C; if (p.st !== 'on') return; p.howl = (p.howl === undefined ? 15 : p.howl) - dt; p.fr = (this.time * 3 | 0) % 2; if ((p.sT = (p.sT || 0) - dt) <= 0) { p.sT = 1.05; C.snd('alarmpost', {x: p.x, y: p.y, vol: 0.7}); C.flash(p.x, p.y - 4, [1, 0.24, 0.16]); if (C.noise) C.noise(p, p.x, p.y, 560); }
      if (p.howl <= 0) { p.howl = undefined; p.fr = 0; p.left--; p.st = p.left > 0 ? 'set' : 'flat'; p.wait = 4; }
    },
    coil(p, dt) {
      if (p.st !== 'set' || p.left <= 0 || p.cd > 0 || (p.lookT = (p.lookT || 0) - dt) > 0) return; p.lookT = 0.15; const C = this.C, L = p.D.look; let hit = null; this.feet(p.x - L, p.y - L * 0.8, p.x + L, p.y + L * 0.8, v => { const d = Math.hypot(v.x - p.x, v.y - p.y); if (d < L && (!hit || d < hit.d) && (!C.mine || C.mine(v)) && !(v.w && v.w.wary && v.w.wary.has(p.id)) && C.open(p.x, p.y + 3, v.x, v.y)) hit = {d, v}; }); if (hit) this.trip(p, hit.v);
    },
    logswing(p) {
      if (p.st !== 'set' || (p.look = (p.look || 0) + 1) % 2) return; const C = this.C; let hit = null; this.feet(...logZone(p), v => { if (!hit && (!C.mine || C.mine(v)) && !(v.w && v.w.wary && v.w.wary.has(p.id))) hit = v; }); if (hit) this.trip(p, hit);
    },
  };
  const logZone = p => { const c = Math.cos(p.dir), s = Math.sin(p.dir); return p.up ? [p.x - 13, s > 0 ? p.y + 4 : p.y - 34, p.x + 13, s > 0 ? p.y + 32 : p.y - 6] : [c > 0 ? p.x + 6 : p.x - 42, p.y - 11, c > 0 ? p.x + 42 : p.x - 6, p.y + 9]; };
  /** the blade comes through once */
  Works.prototype._sweep = function (p, k) {
    const C = this.C, c = Math.cos(p.dir), s = Math.sin(p.dir); C.snd('logswing', {x: p.x, y: p.y, vol: 0.9 * k, rate: 1.35}); C.slash(p.x + c * 16, p.y + s * 12, p.dir);
    this.feet(...logZone(p), v => { C.hurt(v, {dmg: (v.w ? 24 : 66) * k, part: R() < 0.55 ? 'torso' : R() < 0.5 ? 'armL' : 'armR', bleed: 1.1, artery: 0.1, frac: 0.15, dx: c, dy: s, cause: 'blade'}); C.bleed(v, 0.9); C.snd('meleemachete', {x: v.x, y: v.y, vol: 0.9}); C.slow(v, 1.2, 0.5); });
  };
  /** a spark from (x, y) to (a, b) */
  const spark = (C, x, y, a, b) => { const n = Math.max(3, Math.hypot(a - x, b - y) / 5 | 0); let j = 0; for (let k = 0; k <= n; k++) { const t = k / n; j = k && k < n ? j + rnd(-3, 3) : 0; C.fx('flashsparks', x + (a - x) * t + j, y + (b - y) * t + j * 0.6, {z: 20 - 12 * t, count: [1, 2], speed: [2, 14]}); } };
  /** what happens to whoever steps into it */
  Works.prototype._trip = {
    shelltrap(p) {
      const C = this.C, c = Math.cos(p.dir), s = Math.sin(p.dir); p.st = 'empty'; p.joltT = 0; p.jolt = 2; C.snd('twang', {x: p.x, y: p.y, vol: 0.6}); C.shell(p.x + c * 11, p.y + s * 6, p.dir + rnd(-0.03, 0.03), p.by);
    },
    logswing(p) {
      const c = Math.cos(p.dir), s = Math.sin(p.dir), Z = logZone(p), C = this.C; p.st = 'sprung'; p.joltT = 0; p.jolt = 2.5; C.snd('logswing', {x: p.x, y: p.y, vol: 1.1}); C.slash(p.x + c * 14, p.y + s * 10, p.dir);
      this.feet(...Z, v => { C.hurt(v, {dmg: v.w ? 26 : 62, part: R() < 0.7 ? 'torso' : 'armL', frac: 0.55, dx: c, dy: s, cause: 'log'}); C.fell(v, c, s, 1.7); }); C.shake(p.x, p.y, 0.35);
    },
    barbed(p, v) { const C = this.C; p.seen.set(v.id, this.time + 0.5); C.slow(v, 0.7, 0.32); if (v.v < 4 && R() < 0.6) return; C.hurt(v, {dmg: v.w ? 3.2 : 7, part: R() < 0.5 ? 'legL' : 'legR', bleed: 0.32, cause: 'wire'}); C.bleed(v, 0.25); C.snd('clank', {x: v.x, y: v.y, vol: 0.28, rate: 1.7, merge: 0.05}); this.hurt(p, v.w ? 1 : 3, {quiet: true, x: v.x, y: v.y}); },
    nailboard(p, v) { const C = this.C; p.seen.set(v.id, this.time + 1.6); C.hurt(v, {dmg: v.w ? 9 : 20, part: R() < 0.5 ? 'legL' : 'legR', bleed: 0.7, dirt: 0.25, cause: 'nails'}); C.bleed(v, 0.4); C.slow(v, 4.5, 0.55); C.snd('meleestab', {x: v.x, y: v.y, vol: 0.7}); this.hurt(p, 9, {quiet: true}); },
    beartrap(p, v) {
      const C = this.C; p.st = 'bloody'; p.joltT = 0; p.jolt = 1.5; C.snd('trapsnap', {x: p.x, y: p.y, vol: 1.15}); C.snd('bonebreak', {x: p.x, y: p.y, vol: 0.9}); const leg = R() < 0.5 ? 'legL' : 'legR';
      const at = {w: v.w, i: v.i, uid: v.uid, x: p.x, y: p.y + 1}; C.hurt(v, {dmg: v.w ? 24 : 78, part: leg, bleed: 1.1, frac: 0.85, artery: 0.12, cause: 'beartrap'}); C.bleed(v, 0.8); if (v.w ? !v.w.down : true) this.hold(at, v.w ? 5.5 : 9, p); C.slow(v, v.w ? 9 : 20, 0.45);
    },
    tripwire(p, v) { if (!crosses(p, v)) return; const C = this.C; this._snap(p); const d = dirOf(v); C.hurt(v, {dmg: v.w ? 4 : 8, part: 'torso', cause: 'fall'}); C.slow(v, v.w ? 16 : 24, 0.5); C.fell(v, d[0], d[1], 0.9); },
    armedwire(p, v) {
      if (!crosses(p, v)) return; const C = this.C; if (p.st === 'bare') { this._snap(p); C.slow(v, 1, 0.6); return; } const b = p.bomb, e = p.bombEnd || 0; p.bomb = null; this._snap(p); C.pin(b, p.up ? p.x : p.x + (e ? 13 : -13), p.up ? p.y + (e ? 13 : -13) : p.y + 1, p.by);
    },
    landmine(p, v) {
      const C = this.C; if (R() < 0.2) { p.st = 'dud'; C.snd('dryfire', {x: p.x, y: p.y, vol: 1}); C.fx('impactsmoke', p.x, p.y, {z: 3, count: [2, 4]}); return; }
      C.snd('trapset', {x: p.x, y: p.y, vol: 1, rate: 1.5}); this._boomNow(p, rnd(0.55, 0.95));
    },
    alarm(p, v) { const C = this.C; p.seen.set(v.id, this.time + 2.5); if (p.cd > 0) return; p.cd = 1.6; p.joltT = 0; p.jolt = 1.6; C.snd('cans', {x: p.x, y: p.y, vol: 0.9}); C.snd('alarm', {x: p.x, y: p.y, vol: 0.7, delay: 0.12}); C.rang(p, v); },
    slick(p, v) { const C = this.C; if (v.fire || v.w && v.w.fire > 0) { this._ignite(p); return; } p.seen.set(v.id, this.time + (v.w ? 0.35 : 1.2)); if (v.v < (v.w ? 95 : 40) || R() > (v.w ? 0.75 : 0.4)) return; p.seen.set(v.id, this.time + 4); const d = dirOf(v); C.snd('slip', {x: v.x, y: v.y, vol: 0.9}); C.fell(v, d[0], d[1], 0.9); },
    sporejar(p) { const C = this.C; p.st = 'broken'; p.wait = 0; C.snd('glassbreak', {x: p.x, y: p.y, vol: 0.8, rate: 1.2}); C.blast(p.x, p.y, 'sporebomb'); p.hp = Math.min(p.hp, 6); },
    shockmat(p, v) {
      const C = this.C; if (p.left <= 0) return; p.seen.set(v.id, this.time + 2.6); if (p.cd > 0) return; p.cd = 0.25; p.left--; C.snd('zap', {x: p.x, y: p.y, vol: 0.9, rate: rnd(1.05, 1.3)}); C.flash(p.x, p.y, [0.6, 0.8, 1]); C.fx('flashsparks', v.x, v.y, {z: 6, count: [9, 14], speed: [20, 90]});
      C.hurt(v, {dmg: v.w ? 9 : 16, part: R() < 0.5 ? 'legL' : 'legR', burn: 0.18, cause: 'shock'}); C.stun(v, v.w ? 1.4 : 3.6); if (p.left <= 0) C.snd('lampclick', {x: p.x, y: p.y, vol: 0.7});
    },
    pit(p, v) {
      const C = this.C; p.st = 'bloody'; C.snd('woodbreak', {x: p.x, y: p.y, vol: 0.8}); C.snd('meleestab', {x: p.x, y: p.y, vol: 1}); C.snd('bodyfall', {x: p.x, y: p.y, vol: 0.9}); C.fx('chips', p.x, p.y, {z: 4, dir: R() * TAU, colors: ['#4c7a34', '#6b4a2c', '#b89a52'], count: [12, 18]}); C.fx('impactdust', p.x, p.y, {z: 4, dir: R() * TAU, count: [6, 10]});
      C.hurt(v, {dmg: v.w ? 30 : 95, part: R() < 0.5 ? 'legL' : 'legR', bleed: 1, frac: 0.5, dirt: 0.5, artery: 0.15, cause: 'pit'}); C.bleed(v, 1); if (!v.w || !v.w.down) this.hold({w: v.w, i: v.i, uid: v.uid, x: p.x, y: p.y + 2}, v.w ? 4.5 : 7, p); C.slow(v, v.w ? 8 : 14, 0.5);
    },
  };
  Object.assign(Works.prototype._trip, {
    caltrops(p, v) { const C = this.C; p.seen.set(v.id, this.time + 0.9); if (v.v < 4) return; C.hurt(v, {dmg: v.w ? 5 : 11, part: R() < 0.5 ? 'legL' : 'legR', bleed: 0.4, dirt: 0.15, cause: 'nails'}); C.bleed(v, 0.25); C.slow(v, 3.2, 0.5); C.snd('meleestab', {x: v.x, y: v.y, vol: 0.45, rate: 1.2}); C.snd('clank', {x: v.x, y: v.y, vol: 0.2, rate: 1.9, merge: 0.05}); this.hurt(p, 5, {quiet: true}); },
    glass(p, v) { const C = this.C; if (v.v < 12) return; p.seen.set(v.id, this.time + 0.4); C.snd('glassbreak', {x: v.x, y: v.y, vol: 0.34, rate: rnd(1.5, 1.9), merge: 0.06}); if (C.noise) C.noise(p, v.x, v.y, 190); if (v.w) C.rang(p, v); if (R() < 0.35) { C.hurt(v, {dmg: v.w ? 2.5 : 4, part: R() < 0.5 ? 'legL' : 'legR', bleed: 0.25, cause: 'glass'}); C.bleed(v, 0.12); } this.hurt(p, 1.5, {quiet: true}); },
    snare(p, v) { const C = this.C; p.st = 'sprung'; p.joltT = 0; p.jolt = 1.4; C.snd('twang', {x: p.x, y: p.y, vol: 0.9, rate: 0.8}); C.snd('wrap', {x: p.x, y: p.y, vol: 1}); C.hurt(v, {dmg: 1.5, part: R() < 0.5 ? 'legL' : 'legR', cause: 'fall'}); if (!v.w || !v.w.down) this.hold({w: v.w, i: v.i, uid: v.uid, x: p.x, y: p.y + 1}, v.w ? 5 : 12, p); C.slow(v, v.w ? 6 : 14, 0.6); },
    pendulum(p) { p.st = 'sprung'; p.go = 8; p.goT = 0.62; p.joltT = 0; p.jolt = 1.6; this.C.snd('twang', {x: p.x, y: p.y, vol: 0.7, rate: 0.7}); this._sweep(p, 1); },
    darts(p) { const C = this.C; p.left--; p.cd = 1.5; p.joltT = 0; p.jolt = 0.9; C.snd('twang', {x: p.x, y: p.y, vol: 0.5, rate: 1.5}); C.dart(p.x + Math.cos(p.dir) * 10, p.y + Math.sin(p.dir) * 8, p.dir, 3, p.by); },
    flashplate(p) { this.C.snd('trapset', {x: p.x, y: p.y, vol: 1, rate: 1.5}); this._gone(p); this.C.blast(p.x, p.y, 'flashbang'); },
    smokepot(p) { this.C.snd('lever', {x: p.x, y: p.y, vol: 0.9}); this._gone(p); this.C.blast(p.x, p.y, 'smoke'); },
    flamejet(p) { const C = this.C, c = Math.cos(p.dir), s = Math.sin(p.dir); p.left--; p.cd = 3.4; p.jet = 0.9; p.jetT = 0; p.jetN = 0; C.snd('ignite', {x: p.x, y: p.y, vol: 1.1}); C.flash(p.x + c * 24, p.y + s * 24, [1, 0.6, 0.25]); C.fire(p.x + c * 26, p.y + s * 26, 8, 2.6); C.fire(p.x + c * 46, p.y + s * 46, 9, 3.2); },
    deadfall(p) {
      const C = this.C, Z = p.Z; p.st = 'sprung'; C.snd('woodcrack', {x: p.x, y: p.y, vol: 0.8}); C.snd('blockbreak', {x: p.x, y: p.y, vol: 1.2, rate: 0.7}); C.snd('bodyfall', {x: p.x, y: p.y, vol: 1}); C.fx('impactdust', p.x, p.y, {z: 3, dir: R() * TAU, count: [14, 22]}); C.shake(p.x, p.y, 0.5);
      this.feet(Z[0], Z[1], Z[2], Z[3], v => { C.hurt(v, {dmg: v.w ? 38 : 130, part: R() < 0.7 ? 'torso' : 'head', frac: 0.75, dy: 1, cause: 'deadfall'}); if (v.w) C.fell(v, 0, 1, 0.6); else this.hold({w: null, i: v.i, uid: v.uid, x: p.x, y: p.y + 1}, 8, p); C.slow(v, v.w ? 7 : 14, 0.5); });
    },
    spikeplate(p) {
      const C = this.C, Z = p.Z; p.st = 'up1'; p.upT = 0.8; C.snd('trapsnap', {x: p.x, y: p.y, vol: 1, rate: 1.25}); C.snd('meleestab', {x: p.x, y: p.y, vol: 1});
      this.feet(Z[0], Z[1], Z[2], Z[3], v => { C.hurt(v, {dmg: v.w ? 21 : 60, part: R() < 0.5 ? 'legL' : 'legR', bleed: 1, dirt: 0.2, artery: 0.08, cause: 'spikes'}); C.bleed(v, 0.8); C.slow(v, 5, 0.5); }); this.hurt(p, 8, {quiet: true});
    },
    tar(p, v) { const C = this.C; if (v.fire || v.w && v.w.fire > 0) { this._ignite(p); return; } p.seen.set(v.id, this.time + 0.25); C.slow(v, 0.55, v.w ? 0.24 : 0.2); if (v.v > 8 && R() < 0.4) C.snd('mudstep', {x: v.x, y: v.y, vol: 0.6, rate: 0.7, merge: 0.05}); },
    acidtray(p, v) { const C = this.C; p.seen.set(v.id, this.time + 0.45); C.snd('smokehiss', {x: v.x, y: v.y, vol: 0.28, rate: 1.8, merge: 0.1}); C.fx('impactsmoke', v.x, v.y, {z: 2, count: [1, 3]}); C.hurt(v, {dmg: v.w ? 3.6 : 9, part: R() < 0.5 ? 'legL' : 'legR', burn: 0.12, cause: 'acid'}); C.slow(v, 0.8, 0.6); },
    saw(p, v) { if (p.st !== 'on') return; const C = this.C; p.seen.set(v.id, this.time + 0.4); C.hurt(v, {dmg: v.w ? 12 : 30, part: R() < 0.8 ? (R() < 0.5 ? 'legL' : 'legR') : 'armL', bleed: 1.1, artery: 0.1, cause: 'saw'}); C.bleed(v, 1); C.snd('meleemachete', {x: v.x, y: v.y, vol: 0.7, rate: 1.3}); C.slow(v, 2, 0.6); },
    sentry(p, v) { const C = this.C; if (!v) return; p.left--; p.cd = p.ch && p.ch.includes('f') ? 0.16 : 0.22; p.want = p.dir0 = Math.atan2(v.y - p.y, v.x - p.x); p.kickT = 0.06; C.sentry(p, v); if (p.left <= 0) { p.st = 'flat'; C.snd('lampclick', {x: p.x, y: p.y, vol: 0.8, rate: 0.8}); } },
    siren(p, v) { if (p.st !== 'set') return; p.st = 'on'; p.howl = 15; p.sT = 0; this.C.rang(p, v); },
    springboard(p, v) { const C = this.C, d = dirOf(v); p.st = 'up1'; p.upT = 2.2; C.snd('twang', {x: p.x, y: p.y, vol: 1.1, rate: 0.55}); C.snd('trapsnap', {x: p.x, y: p.y, vol: 0.8, rate: 0.8}); C.hurt(v, {dmg: v.w ? 7 : 18, part: 'torso', frac: 0.12, dx: -d[0], dy: -d[1], cause: 'fall'}); C.fell(v, -d[0], -d[1], 3.2); C.shake(p.x, p.y, 0.25); },
    coil(p, v) {
      const C = this.C, at = [v]; p.left--; p.cd = 1.7; this.feet(v.x - 44, v.y - 34, v.x + 44, v.y + 34, q => { if (at.length < 4 && q.id !== v.id && C.open(v.x, v.y, q.x, q.y)) at.push(q); }); C.snd('zap', {x: p.x, y: p.y, vol: 1.1, rate: rnd(0.8, 0.95)}); C.flash(p.x, p.y - 6, [0.6, 0.8, 1]); let x = p.x, y = p.y;
      at.forEach((q, k) => { spark(C, x, y, q.x, q.y); x = q.x; y = q.y; C.hurt(q, {dmg: (q.w ? 9 : 22) * (1 - k * 0.2), part: 'torso', burn: 0.14, cause: 'shock'}); C.stun(q, (q.w ? 1 : 2.6) * (1 - k * 0.2)); }); if (p.left <= 0) C.snd('lampclick', {x: p.x, y: p.y, vol: 0.7});
    },
    scrapblast(p) { const C = this.C, x = p.x + Math.cos(p.dir) * 12, y = p.y + Math.sin(p.dir) * 9; p.left = 0; p.joltT = 0; p.jolt = 2.2; for (const a of [-0.3, 0, 0.3]) C.shell(x, y, p.dir + a + rnd(-0.05, 0.05), p.by); C.snd('explosionsmall', {x, y, vol: 0.8, rate: 1.2}); C.shake(x, y, 0.4); },
    chainhook(p, v) {
      const C = this.C, c = Math.cos(p.dir), s = Math.sin(p.dir); p.st = 'sprung'; p.joltT = 0; p.jolt = 1.6; C.snd('twang', {x: p.x, y: p.y, vol: 0.9, rate: 0.9}); C.snd('clankbig', {x: v.x, y: v.y, vol: 0.5, rate: 1.4}); C.snd('meleestab', {x: v.x, y: v.y, vol: 1}); C.hurt(v, {dmg: v.w ? 15 : 34, part: R() < 0.7 ? 'torso' : 'armR', bleed: 0.9, dx: -c, dy: -s, cause: 'hook'}); C.bleed(v, 0.8);
      if (!v.w || !v.w.down) this.reel({w: v.w, i: v.i, uid: v.uid, x: v.x, y: v.y}, v.w ? 3 : 7, p, p.x + c * 17, p.y + s * 15); C.slow(v, v.w ? 5 : 9, 0.5);
    },
    looseboards(p, v) {
      const C = this.C; p.st = 'bloody'; C.snd('woodbreak', {x: p.x, y: p.y, vol: 1}); C.snd('bodyfall', {x: p.x, y: p.y, vol: 0.6}); C.fx('chips', p.x, p.y, {z: 4, dir: R() * TAU, colors: WOOD.chips, count: [10, 16]}); C.hurt(v, {dmg: v.w ? 11 : 30, part: R() < 0.5 ? 'legL' : 'legR', bleed: 0.4, frac: 0.35, dirt: 0.3, cause: 'pit'}); if (!v.w || !v.w.down) this.hold({w: v.w, i: v.i, uid: v.uid, x: p.x, y: p.y + 2}, v.w ? 3.4 : 6, p); C.slow(v, v.w ? 6 : 10, 0.55);
    },
  });
  const crosses = (p, v) => p.up ? Math.abs(v.x - p.x) < 4.5 && v.y > p.ends[1] - 1 && v.y < p.ends[3] + 1 : Math.abs(v.y - p.y) < 3 && v.x > p.ends[0] - 1 && v.x < p.ends[2] + 1;
  const dirOf = v => { const q = v.w ? [v.w.vx, v.w.vy] : [v.vx || 0, v.vy || 0], l = Math.hypot(q[0], q[1]); return l > 5 ? [q[0] / l, q[1] / l] : [Math.cos(v.x * 7), Math.sin(v.y * 3)]; };

  // ------------------------------------------------------------ what hands can do to one
  /** [{id, name, off}] for the circle on it; the first is what a tap does */
  Works.prototype.options = function (p, who) {
    const C = this.C, I = who.inv, o = [], has = k => I.count(k) > 0, D = p.D, tool = C.hammer(who);
    if (D.kit) o.push(p.k === 'st_map' ? {id: 'maps', name: 'MAP'} : {id: 'craft', name: 'CRAFT'}); if (p.slots) o.push({id: 'open', name: D.kit ? 'STORAGE' : 'OPEN'});
    if (p.k === 'beartrap' && p.st !== 'set') o.push({id: 'reset', name: 'SET'}); if (p.k === 'logswing' && p.st !== 'set') o.push({id: 'reset', name: 'PULL BACK'});
    if (p.k === 'landmine' && p.st === 'dud') o.push({id: 'rearm', name: 'SET'}); if (p.k === 'pit' && p.st !== 'set') o.push({id: 'cover', name: 'COVER', off: !has('cloth')});
    if (p.k === 'shelltrap' && p.st === 'empty') o.push({id: 'shell', name: 'LOAD', off: !has('shells12')}); if (p.k === 'shockmat' && p.left <= 0) o.push({id: 'battery', name: 'BATTERY', off: !has('battery')});
    if (p.k === 'decoy') o.push(p.st === 'flat' ? {id: 'battery', name: 'BATTERY', off: !has('battery')} : p.st === 'on' ? {id: 'off', name: 'SWITCH OFF'} : {id: 'on', name: 'SWITCH ON'});
    if (D.reset && p.st !== 'set' && !(p.go > 0)) o.push({id: 'reset', name: D.reset}); if (D.feed && (D.left ? p.left <= 0 : p.st !== 'set')) o.push({id: 'feed', name: D.feed[3], off: I.count(D.feed[0]) < D.feed[1]});
    if (p.k === 'armedwire') o.push(p.bomb ? {id: 'untie', name: 'UNTIE'} : {id: 'tie', name: 'TIE ON', off: !this.pinned(who)});
    if (p.hp < p.max * 0.97 && !D.prop && !D.liquid && !D.wire && !D.flat) o.push({id: 'mend', name: 'REPAIR', off: !tool}); if (!D.liquid) o.push({id: 'apart', name: D.trap ? 'TAKE UP' : p.on ? 'TAKE OFF' : 'TAKE APART'}); return o;
  };
  /** something with a pin to tie to a wire: what's in the hand first */
  Works.prototype.pinned = function (who) { const I = who.inv; if (I.hand && PINNED.includes(I.hand.key)) return I.hand.key; for (const c of I.containers()) if (!c.box) for (const it of c.slots) if (it && PINNED.includes(it.key)) return it.key; return null; };
  /** how long each of those takes, and what it sounds like */
  const WORK = {reset: [1.8, 'trapset'], rearm: [2.6, 'trapset'], cover: [3.5, 'dig'], shell: [1.2, 'shotgunshellin'], battery: [0.8, 'lampclick'], tie: [1.6, 'wrap'], untie: [1.2, 'wrap'], mend: [2.2, 'hammer'], apart: [1.7, 'saw'], on: [0, 'lampclick'], off: [0, 'lampclick'], open: [0, 'uiopen'], feed: [1.6, 'trapset'], craft: [0, 'uiopen'], maps: [0, 'uiopen']};
  Works.prototype.done = function (p, id, who) {
    const C = this.C, I = who.inv; if (p.dead) return;
    if (id === 'reset' || id === 'cover') { if (id === 'cover' && !I.spend('cloth', 1)) return; p.st = 'set'; p.wait = 1.5; p.fr = 0; this.letGo(p); C.snd('trapset', {x: p.x, y: p.y, vol: 1}); }
    else if (id === 'rearm') { if (R() < 0.12) { C.snd('trapset', {x: p.x, y: p.y, vol: 1, rate: 1.6}); this._boomNow(p, 0.45); } else { p.st = 'set'; p.wait = 1.8; C.snd('trapset', {x: p.x, y: p.y, vol: 1}); } }
    else if (id === 'shell') { if (I.spend('shells12', 1)) { p.st = 'set'; p.wait = 2.2; } }
    else if (id === 'battery') { if (I.spend('battery', 1)) { p.left = p.k === 'decoy' ? 50 : 6; p.st = p.k === 'decoy' ? 'on' : 'set'; } }
    else if (id === 'feed') { const F = p.D.feed; if (I.spend(F[0], F[1])) { p.left = F[2] * (p.big || 1); p.st = 'set'; p.wait = 2; this.letGo(p); C.snd(F[4], {x: p.x, y: p.y, vol: 1}); } }
    else if (id === 'on') { p.st = 'on'; p.sT = 0; } else if (id === 'off') p.st = 'set';
    else if (id === 'tie') { const k = this.pinned(who); if (k && I.spend(k, 1)) { p.bomb = C.make(k); p.st = 'set'; p.wait = 1.8; p.by = who; } }
    else if (id === 'untie') { if (p.bomb) { C.give(p.bomb.key, 1, p.x, p.y, who); p.bomb = null; p.st = 'bare'; } }
    else if (id === 'mend') { const c = p.D.kit ? [p.D.mat === METAL ? 'scrap' : 'planks', 6] : Object.entries(p.D.cost)[0], n = Math.max(1, Math.round(c[1] * 0.34)); if (I.spend(c[0], n)) p.hp = Math.min(p.max, p.hp + p.max * 0.5); else C.snd('uideny'); }
    else if (id === 'apart') { const k = p.hp / p.max; if (p.k === 'sporejar' && p.st === 'broken') this._gone(p); else { this._spill(p); if (this._gone(p)) this.refund(p.k, k, p.x, p.y, who); } C.fx('chips', p.x, p.y, {z: 6, dir: R() * TAU, colors: p.D.mat.chips, count: [4, 7]}); }
    this.ver++;
  };

  global.Build = {seeded, turnOf, picOf, halfOf, propDef, DEFS, GROUPS, REACH, PINNED, WORK, Works, sheet, keyOf, WOOD, METAL};
})(typeof window !== 'undefined' ? window : globalThis);
