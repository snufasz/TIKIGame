/*
 * melee.js — fighting by hand: the weapons and what makes each one different, weapon stamina, swings, heavy swings,
 * parries. The hits themselves are hitboxes (hitbox.js); game.js feeds it input and draws the pose it asks for.
 *
 *   LMB               swing. A swing that hits lets the next one follow almost at once (each weapon has its own chain)
 *   hold LMB, let go  heavy swing: only once it's fully wound up; let go early and it's a normal swing. Costs the same
 *                     stamina as a normal one (1.35x if it misses) and stamina keeps coming back while you wind up:
 *                     the user wants heavies to be how you avoid running dry
 *   RMB               parry: for a moment a hit does half, throws the zombie back and may stun it
 *   hold RMB          block: once the parry moment is over and the button is still down. Every hit from the front costs
 *                     stamina (block.cost, a ram RAM times that) and only block.leak of it gets through. No stamina comes
 *                     back meanwhile. Run out and it breaks: you're knocked flat and the weapon flies out of your hand
 *   Q                 shove (game.js), paid for from the same stamina
 *
 * W[key]: reach px from your middle, d damage, n bodies a swing can cut through, wind / live / rec seconds, cost stamina,
 * stun chance and stunT seconds, knock px/s, lunge px/s, combo = the moves it chains, heavy {move, d, charge, ...}
 * (damage and stun shared between everyone it hits), parry {win, cost, stun, stunT}.
 * feel = [camera kick on the swing, on the hit, shake on a hit, on a heavy hit, how long your own swing
 * catches on a hit, on a heavy hit (s): only your swing, never the game's clock, because it will be multiplayer],
 * fell = [chance to knock it off its feet, the same for a heavy, how hard]. Each weapon also has a trait of its own:
 * back (knife), flurry, momentum, delay + ghost, bonk, bowl, rip, execute, quake, brace + sweep, launch: see hit().
 */
(function (global) {
  'use strict';
  const ART = global.MELEE_ART || {};
  const DEG = Math.PI / 180;
  // moves: how the weapon travels (radians off the aim, + = your weapon-hand side)
  const MOVES = {
    slash: {from: 105 * DEG, to: -85 * DEG}, back: {from: -95 * DEG, to: 90 * DEG}, wide: {from: 135 * DEG, to: -125 * DEG},
    flick: {from: 60 * DEG, to: -50 * DEG}, flickb: {from: -55 * DEG, to: 55 * DEG}, chop: {chop: true}, slam: {chop: true, slam: true}, stab: {stab: true}, bash: {stab: true, bash: true}, rush: {stab: true, bash: true, rush: true},
  };
  const W = {
    knife: {name: 'Combat knife', w: 0.3, reach: 23, d: 22, n: 1, wind: 0.06, live: 0.09, rec: 0.22, cost: 7, stun: 0.05, stunT: 0.7, knock: 40, lunge: 70, type: 'stab', rest: 'low', equip: 0.22,
      combo: ['stab', 'flick', 'stab'], heavy: {move: 'stab', d: 80, charge: 0.4, lunge: 215, reach: 27, stunT: 1.4, push: 90},
      parry: {win: 0.2, cost: 12, stun: 0.25, stunT: 1.1}, block: {cost: 20, leak: 0.35}, back: 2.2, behead: 0.05, sever: 0,
      feel: [1.2, 3, 0.12, 0.3, 0.02, 0.07],
      snd: {equip: 'knifeequip', swing: 'knifeswing', hit: 'meleestab', wall: 'knifewall'},
      desc: 'Short, quick and quiet. More than double damage from behind or on a stunned one: stun first, then finish. A kill gives stamina back.'},
    switchblade: {name: 'Switchblade', w: 0.12, reach: 21, d: 13, n: 1, wind: 0.04, live: 0.07, rec: 0.16, cost: 4.5, stun: 0.03, stunT: 0.6, knock: 25, lunge: 55, type: 'stab', rest: 'low', equip: 0.3,
      combo: ['stab', 'flick', 'flick'], heavy: {move: 'flick', d: 45, charge: 0.28, lunge: 165, reach: 23, stunT: 1.1, push: 60},
      parry: {win: 0.17, cost: 9, stun: 0.2, stunT: 1}, block: {cost: 24, leak: 0.4}, bleed: [9, 5], behead: 0, sever: 0,
      flurry: true, feel: [0.8, 2, 0.08, 0.22, 0.012, 0.045],
      snd: {equip: 'bladeflick', swing: 'knifeswing', swingRate: 1.25, hit: 'meleestab', hitRate: 1.2, wall: 'knifewall'},
      desc: 'Flicks open. The fastest thing here and almost free to swing. Every hit makes the next one faster, and cuts keep bleeding.'},
    machete: {name: 'Machete', w: 0.9, reach: 29, d: 34, n: 2, wind: 0.1, live: 0.11, rec: 0.3, cost: 11, stun: 0.08, stunT: 0.8, knock: 70, lunge: 60, type: 'cut', rest: 'low', equip: 0.3,
      combo: ['slash', 'back', 'slash'], heavy: {move: 'chop', d: 125, charge: 0.6, lunge: 120, reach: 30, stunT: 1.8, push: 120},
      parry: {win: 0.22, cost: 13, stun: 0.3, stunT: 1.2}, block: {cost: 15, leak: 0.22}, behead: 0.3, sever: 0.22,
      momentum: true, feel: [2.5, 5, 0.22, 0.42, 0.035, 0.08],
      snd: {equip: 'macheteequip', swing: 'macheteswing', hit: 'meleemachete', wall: 'clank'},
      desc: 'Good at everything. Takes arms off, and a zombie with no arms cannot claw you. A kill gives stamina back and makes the next swings hit harder.'},
    katana: {name: 'Katana', w: 1.1, two: true, reach: 36, d: 40, n: 4, wind: 0.1, live: 0.1, rec: 0.36, cost: 14, stun: 0.04, stunT: 0.7, knock: 30, lunge: 75, type: 'cut', rest: 'guard', equip: 0.45,
      combo: ['slash', 'back', 'chop'], heavy: {move: 'wide', d: 190, charge: 0.7, lunge: 330, reach: 40, stunT: 1.5, push: 60},
      parry: {win: 0.3, cost: 11, stun: 0.45, stunT: 1.4}, block: {cost: 14, leak: 0.2}, behead: 0.65, sever: 0.25,
      delay: true, ghost: true, riposte: 2.2, feel: [2, 3, 0.15, 0.6, 0.025, 0.13],
      snd: {equip: 'katanaequip', swing: 'katanaswing', hit: 'meleekatana', wall: 'clank', wallRate: 1.25},
      desc: 'Long and very sharp. Cuts through four in one swing, the best blade to parry with. The heavy dashes straight through them, and they fall apart a moment later.'},
    hammer: {name: 'Claw hammer', w: 0.7, reach: 22, d: 27, n: 1, wind: 0.1, live: 0.09, rec: 0.28, cost: 9, stun: 0.34, stunT: 1.1, knock: 60, lunge: 50, type: 'blunt', rest: 'low', equip: 0.25,
      combo: ['chop', 'flick'], heavy: {move: 'chop', d: 95, charge: 0.5, lunge: 95, reach: 24, stunT: 2.6, push: 60},
      parry: {win: 0.18, cost: 12, stun: 0.35, stunT: 1.3}, block: {cost: 18, leak: 0.3}, stunned: 1.7, behead: 0.25, sever: 0,
      bonk: 3, feel: [1.6, 6, 0.28, 0.5, 0.045, 0.1], fell: [0.1, 0.3, 0.8],
      snd: {equip: 'sledgeequip', equipRate: 1.4, swing: 'batswing', swingRate: 1.2, hit: 'meleemetal', hitRate: 1.1, wall: 'clank', wallRate: 1.1},
      desc: 'Stuns often: three hits in a row on the same one always do. Hits stunned ones much harder.'},
    bat: {name: 'Baseball bat', w: 1, two: true, reach: 30, d: 23, n: 3, wind: 0.13, live: 0.12, rec: 0.34, cost: 12, stun: 0.24, stunT: 1, knock: 155, lunge: 45, type: 'blunt', rest: 'shoulder', equip: 0.3,
      combo: ['slash', 'back'], heavy: {move: 'wide', d: 85, charge: 0.65, lunge: 85, reach: 32, stunT: 2.4, push: 270},
      parry: {win: 0.24, cost: 13, stun: 0.4, stunT: 1.3}, block: {cost: 11, leak: 0.15}, behead: 0.05, sever: 0,
      bowl: 3, feel: [3, 9, 0.32, 0.68, 0.05, 0.12], fell: [0.12, 1, 2.1],
      snd: {equip: 'batequip', swing: 'batswing', hit: 'meleebat', wall: 'thud'},
      desc: 'Makes room. Knocks everything back, and a home run sends one flying through the rest.'},
    spikedbat: {name: 'Spiked bat', w: 1.3, two: true, reach: 30, d: 29, n: 2, wind: 0.15, live: 0.12, rec: 0.38, cost: 14, stun: 0.17, stunT: 0.9, knock: 110, lunge: 45, type: 'blunt', rest: 'shoulder', equip: 0.32,
      combo: ['slash', 'back'], heavy: {move: 'chop', d: 135, charge: 0.75, lunge: 90, reach: 31, stunT: 2, push: 130},
      parry: {win: 0.17, cost: 15, stun: 0.3, stunT: 1.2}, block: {cost: 13, leak: 0.18}, bleed: [7, 4], behead: 0.15, sever: 0.05, gory: true,
      rip: 9, feel: [3, 7, 0.34, 0.6, 0.06, 0.1], fell: [0.06, 0.45, 1.2],
      snd: {equip: 'batequip', equipRate: 0.92, swing: 'batswing', swingRate: 0.9, hit: 'meleebat', hitRate: 0.9, wall: 'thud'},
      desc: 'Nails through the wood. The nails tear again on the way out and leave them bleeding. Parries badly.'},
    fireaxe: {name: 'Fire axe', w: 2.7, two: true, reach: 27, d: 52, n: 2, wind: 0.21, live: 0.12, rec: 0.44, cost: 18, stun: 0.16, stunT: 1, knock: 95, lunge: 60, type: 'cut', rest: 'shoulder', equip: 0.45,
      combo: ['slash', 'chop'], heavy: {move: 'chop', d: 210, charge: 0.9, lunge: 110, reach: 29, stunT: 2, push: 110}, steady: true,
      parry: {win: 0.18, cost: 17, stun: 0.35, stunT: 1.3}, block: {cost: 10, leak: 0.12}, behead: 0.6, sever: 0.4,
      execute: 30, feel: [3.5, 9, 0.38, 0.74, 0.06, 0.13], fell: [0.08, 0.5, 1.3],
      snd: {equip: 'axeequip', swing: 'axeswing', hit: 'meleeaxe', wall: 'thud'},
      desc: 'Slow, and takes something off nearly every time. Finishes anything that is nearly dead, and the heavy splits them.'},
    sledgehammer: {name: 'Sledgehammer', w: 4.5, two: true, reach: 28, d: 58, n: 3, wind: 0.32, live: 0.16, rec: 0.55, cost: 24, stun: 0.45, stunT: 1.4, knock: 175, lunge: 40, type: 'blunt', rest: 'shoulder', equip: 0.55,
      combo: ['slash', 'back'], heavy: {move: 'slam', d: 300, charge: 1.1, lunge: 75, reach: 36, stunT: 5, push: 190}, steady: true,
      parry: {win: 0.16, cost: 20, stun: 0.6, stunT: 1.6}, block: {cost: 8, leak: 0.08}, behead: 0.5, sever: 0, gory: true,
      quake: true, feel: [5, 13, 0.5, 1, 0.075, 0.16], fell: [0.4, 1, 1.7],
      snd: {equip: 'sledgeequip', swing: 'heavyswing', hit: 'meleecrush', wall: 'clankbig'},
      desc: 'Very slow, tiring to swing, flattens crowds. The heavy slams the ground and hits everyone around the head. Getting hit does not stop your wind-up.'},
    spear: {name: 'Bamboo spear', w: 1.6, two: true, reach: 45, d: 33, n: 2, wind: 0.12, live: 0.1, rec: 0.32, cost: 11, stun: 0.06, stunT: 0.8, knock: 95, lunge: 35, type: 'stab', rest: 'pole', equip: 0.32,
      combo: ['stab', 'stab', 'slash'], heavy: {move: 'stab', d: 170, charge: 0.7, lunge: 200, reach: 52, stunT: 2.2, push: 150},
      parry: {win: 0.22, cost: 13, stun: 0.25, stunT: 1.1}, block: {cost: 12, leak: 0.18}, close: 17, behead: 0.05, sever: 0,
      brace: 2, sweep: 0.5, feel: [1.6, 6, 0.2, 0.46, 0.03, 0.09], fell: [0, 0.25, 1.1],
      snd: {equip: 'spearequip', swing: 'spearswing', hit: 'meleestab', hitRate: 0.88, wall: 'knifewall', wallRate: 0.8},
      desc: 'Keeps them far away and skewers a whole line. One that runs at you runs onto the point. The sweep trips them. Weak when they are on top of you.'},
    swatter: {name: 'Fly swatter', w: 0.05, reach: 28, d: 3, n: 2, wind: 0.04, live: 0.07, rec: 0.12, cost: 2.5, stun: 0.4, stunT: 0.9, knock: 55, lunge: 30, type: 'swat', rest: 'low', equip: 0.12,
      combo: ['flick', 'flickb'], heavy: {move: 'slash', d: 12, charge: 0.35, lunge: 60, reach: 30, stunT: 4.5, push: 120},
      parry: {win: 0.28, cost: 5, stun: 0.75, stunT: 1.8}, block: {cost: 34, leak: 0.6}, behead: 0, sever: 0,
      launch: 0.02, feel: [0.5, 1.5, 0.05, 0.15, 0.008, 0.03],
      snd: {equip: 'dropsoft', equipRate: 1.5, swing: 'knifeswing', swingRate: 1.5, hit: 'swat', wall: 'swat', wallRate: 1.1},
      desc: 'Does nothing to a zombie except annoy it. Nearly free to swing, stuns constantly, parries like a dream. Now and then one goes flying.'},
    // flat: held upright in front of you and drawn that way (shieldPose in game.js), never turned like a blade
    riotshield: {name: 'Riot shield', w: 3.4, flat: true, bullets: 4, reach: 22, d: 15, n: 3, wind: 0.09, live: 0.1, rec: 0.32, cost: 10, stun: 0.3, stunT: 1.1, knock: 165, lunge: 80, type: 'blunt', rest: 'low', equip: 0.4,
      combo: ['bash'], heavy: {move: 'rush', d: 75, charge: 0.55, lunge: 235, run: 0.5, reach: 24, stunT: 3, push: 215},
      parry: {win: 0.22, cost: 11, stun: 0.6, stunT: 1.5}, block: {cost: 5, leak: 0.02}, behead: 0, sever: 0,
      feel: [2.5, 7, 0.3, 0.6, 0.045, 0.06], fell: [0.12, 1.4, 1.5],
      snd: {equip: 'drophard+guardup', equipRate: 0.85, swing: 'batswing+shove', swingRate: 0.85, hit: 'shovehit+meleebat', hitRate: 0.82, wall: 'thud+blockhit'},
      desc: 'Hold it up and almost nothing gets through from the front, bullets included. Bash to make room, or wind up and run straight through a crowd. Hurts very little.'},
  };
  // ---- makeshift (craft.js): each starts from one of the real ones. life = how many hits one of ordinary quality takes before it falls apart
  const like = (k, o) => Object.assign({}, W[k], o, {heavy: Object.assign({}, W[k].heavy, o.heavy), snd: Object.assign({}, W[k].snd, o.snd)});
  Object.assign(W, {
    pipeclub: like('hammer', {name: 'Pipe club', w: 1.3, reach: 27, d: 25, wind: 0.12, rec: 0.32, cost: 11, stun: 0.28, life: 150, heavy: {d: 88, reach: 29}, desc: 'A length of pipe with tape round one end. Simple, honest, lasts.'}),
    nailplank: like('spikedbat', {name: 'Nailed plank', w: 1.6, reach: 31, d: 27, n: 2, wind: 0.17, cost: 14, life: 60, heavy: {d: 118}, desc: 'A plank with nails through it. They tear on the way out. The plank does not last.'}),
    glassshiv: like('switchblade', {name: 'Glass shiv', w: 0.1, d: 17, life: 22, bleed: [12, 6], heavy: {d: 58}, desc: 'A long splinter of glass in tape. Bleeds them badly, for as long as it is in one piece.'}),
    scrapmachete: like('machete', {name: 'Scrap machete', w: 1.1, d: 30, wind: 0.11, rec: 0.32, cost: 12, life: 110, heavy: {d: 108}, desc: 'A piece of car body with an edge ground on it.'}),
    sawaxe: like('fireaxe', {name: 'Saw axe', w: 2.4, reach: 29, d: 47, bleed: [10, 5], cost: 18, life: 90, heavy: {d: 170}, desc: 'A saw blade bolted to a handle. Goes through arms, doors and good intentions.'}),
    rebarspear: like('spear', {name: 'Rebar spear', w: 2.6, d: 30, wind: 0.17, cost: 14, life: 140, heavy: {d: 118}, desc: 'Two metres of rebar, sharpened on a kerb. Keeps them where they are.'}),
    chainflail: like('bat', {name: 'Chain flail', w: 2.1, two: false, rest: 'low', reach: 31, d: 31, n: 3, wind: 0.2, rec: 0.42, cost: 15, stun: 0.3, knock: 130, life: 110, parry: {win: 0.12, cost: 16, stun: 0.2, stunT: 1}, block: {cost: 22, leak: 0.4}, heavy: {d: 112}, snd: {hit: 'meleemetal', wall: 'clank'}, desc: 'Handle, chain, spikes. Comes round again whether you want it to or not. Hard to parry with.'}),
    brickmaul: like('sledgehammer', {name: 'Brick maul', w: 4.8, d: 58, life: 45, heavy: {d: 205}, desc: 'Two bricks on a stick. Hits like a wall, because it is one. Crumbles.'}),
    tikiclub: like('bat', {name: 'Tiki club', w: 1.5, reach: 28, d: 27, stun: 0.34, stunT: 1.3, life: 120, heavy: {d: 98}, desc: 'Their faces, on a stick. They seem to take it personally: stuns well.'}),
    sharpshovel: like('fireaxe', {name: 'Sharpened shovel', w: 2.2, reach: 32, d: 41, wind: 0.18, rec: 0.38, cost: 15, life: 140, heavy: {d: 142}, desc: 'Long, and sharp on three sides. Also digs.'}),
    cleaverpole: like('katana', {name: 'Cleaver pole', w: 1.9, reach: 38, d: 34, n: 3, wind: 0.17, live: 0.13, rec: 0.44, cost: 16, delay: false, ghost: false, riposte: 0, behead: 0.35, life: 95, parry: {win: 0.2, cost: 14, stun: 0.3, stunT: 1.2}, heavy: {d: 140, lunge: 120}, desc: 'A kitchen knife with ambitions. The longest cut you can make at home.'}),
    knuckles: like('switchblade', {name: 'Brass knuckles', w: 0.4, reach: 19, d: 15, type: 'blunt', bleed: 0, stun: 0.16, stunT: 0.8, life: 260, heavy: {move: 'stab', d: 55}, snd: {equip: 'uigrab', hit: 'meleemetal', hitRate: 1.3, wall: 'thud'}, desc: 'Melted taps. Very fast, very close, and every punch might stagger them.'}),
  });
  const ORDER = Object.keys(W);
  for (const k of ORDER) { const d = W[k], A = ART[k] || {grip: [0, 0], muzzle: [10, 0], support: [0, 0]}; d.key = d.art = k; d.heavy.cost = d.cost;                                  // a heavy costs what a swing does: the way to make stamina last
    d.grip = A.grip; d.tip = A.muzzle; d.support = A.support; d.len = Math.hypot(A.muzzle[0] - A.grip[0], A.muzzle[1] - A.grip[1]); }

  const ST = {max: 100, regen: 32, wait: 0.7, shove: 16, missMul: 1.35, missSlow: 1, cancelEvery: 5, heavyStunEvery: 2.5, parryBack: 25, parryGrace: 0.75, parryCd: 0.6, ram: 1.8, blockArc: 1.8, blockGrace: 0.2, breakLeak: 0.6, shoveGrace: 0.35, hold: 0.17};
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const ease = k => 1 - (1 - k) * (1 - k);

  /** the player's side of it. C: what it needs from the game (see game.js) */
  function create(C) {
    const {pl, horde, hb} = C, buf = new Int32Array(256);
    const m = {last: {swing: -1, chop: -1, stab: -1}, st: ST.max, stT: 0, denyT: 0, riposte: 0, flurry: 0, flurT: 0, mom: 0, bonk: [0, 0], parryCd: 0, parryShow: 0, act: null, L: false, R: false, jarT: 9, queued: false, combo: 0, slowT: 0, push: [0, 0], stop: 0, raise: 0, lastId: -1, da: 0, face: -1, glint: 0,
      cancelAt: new Map(), stunAt: new Map(), dots: new Map(), time: 0, dotT: 0, stats: {hits: 0, parries: 0}};
    const weapon = () => { const it = pl.inv.hand; const d = it && C.def(it.key); return d && d.melee ? W[d.melee] : null; };
    const spend = c => { if (C.thrift) c *= C.thrift(); m.st = Math.max(0, m.st - c); m.stT = ST.wait; C.pokeHud(); };
    const can = c => { if (m.st >= c) return true; m.denyT = 0.3; C.pokeHud(); return false; };
    const free = () => !pl.down && !pl.shove && !pl.use && pl.throwT < 0 && !C.uiOpen() && m.raise >= 0.9;

    // ------------------------------------------------------------ input
    function press() { m.L = true; m.queued = true; }
    function release() { m.L = false; }
    function unguard() { m.R = false; }
    function parry() {
      m.R = true;
      const w = weapon(), A = m.act; if (!w || !free()) return;
      if (A && (A.kind === 'swing' && A.t < A.live || A.kind === 'parry')) return;
      if (m.parryCd > 0 || m.st < w.parry.cost) return;                          // no parry in it now: held, it's still a block
      spend(w.parry.cost); m.queued = false;
      m.act = {kind: 'parry', t: 0, w, win: w.parry.win * (1 - Math.min(0.5, 0.3 * wrist(w))), rec: 0.3, hit: false, over: false, a: Math.atan2(pl.ay, pl.ax)};
      C.snd('guardup', {vol: 1, rate: w.two ? 0.9 : 1.1}); C.snd(w.snd.swing, {vol: 0.35, rate: 1.3});
    }
    function block(w) { m.act = {kind: 'block', t: 0, w, hitT: 9}; C.snd('guardup', {vol: 0.55, rate: w.two ? 0.75 : 0.9}); }
    function cancel() { m.act = null; m.queued = false; }
    function side() { return pl.face === 1 ? -1 : 1; }
    /** the next move, from the other side than last time: swings, chops and stabs each remember theirs (kept across misses
     *  and pauses). `like`: stay on that move's side (a swing that turns into a heavy one) */
    function moveOf(w, name, like) {
      const M = Object.assign({name}, MOVES[name]), kind = M.stab ? 'stab' : M.chop ? 'chop' : 'swing';
      M.side = like && (like.stab ? 'stab' : like.chop ? 'chop' : 'swing') === kind ? like.side : (m.last[kind] = -m.last[kind]);
      if (kind === 'swing') { M.from = Math.abs(M.from) * M.side; M.to = -Math.abs(M.to) * M.side; }
      return M;
    }

    /** bad wrists: the main hand counts most; two-handed ones need both. 0 = fine */
    const wrist = w => C.wrist(w.two);
    const quick = w => (w.flurry ? 1 - 0.09 * Math.min(5, m.flurry) : 1) * (1 + 0.4 * wrist(w));
    const price = w => w.cost * (1 + 0.3 * wrist(w));
    function begin(w, chained) {
      if (!can(price(w))) { m.queued = false; return; }
      m.queued = false;
      m.act = {kind: 'wind', t: 0, w, M: moveOf(w, w.combo[m.combo % w.combo.length]), wind: m.riposte > 0 ? 0.02 : w.wind * (chained ? 0.7 : 1) * quick(w), s: side()};
    }
    /** the swing leaves: stamina, a step forward, the hitbox */
    function strike(w, heavy, M) {
      const a = Math.atan2(pl.ay, pl.ax), cx = Math.cos(a), cy = Math.sin(a), H = w.heavy, reach = heavy ? H.reach : w.reach;
      const bad = wrist(w), arm = 1 - Math.min(0.55, 0.38 * bad), live = M.rush ? H.run : w.live * (heavy ? 1.25 : 1) * (1 + 0.2 * bad), cost = price(w), s = side(), F = w.feel;
      spend(cost);
      const A = m.act = {kind: 'swing', t: 0, w, M, heavy, a, s, live, rec: w.rec * (heavy ? 1.15 : 1) * quick(w), rip: !heavy && m.riposte > 0, ghost: heavy && w.ghost, hits: 0, n: 1, cost, arm, wall: false, reach};
      const run = Math.max(0, pl.vx * cx + pl.vy * cy), v = (heavy ? H.lunge : w.lunge) + run * 0.25;
      m.push = [cx * v, cy * v];
      m.riposte = 0; if (A.ghost) pl.hitGrace = Math.max(pl.hitGrace, 0.22); if (bad > 0.1) C.strain(w.two, heavy ? 0.035 : 0.012);
      // the camera goes with the weapon: along a stab, across with a swing, down with a chop
      { const f = F[0] * (heavy ? 1.7 : 1), d = M.stab ? [cx, cy] : M.chop ? [cx * 0.6, cy * 0.6 + 0.5] : [cy * M.side * s, -cx * M.side * s]; C.kick(d[0] * f, d[1] * f); }
      C.snd(w.snd.swing, {vol: heavy ? 1.1 : 0.85, rate: (w.snd.swingRate || 1) * (heavy ? 0.85 : 1)});
      const own = {owner: {char: pl}, tag: heavy ? 'heavy' : 'swing', dir: a, max: heavy ? Infinity : w.n, onHit: h => hit(A, h)};
      let box;
      if (M.rush) { box = {shape: 'circle', r: 13, fwd: 11, life: live}; pl.hitGrace = Math.max(pl.hitGrace, live); }      // behind the shield, at a run
      else if (M.bash) box = {shape: 'arc', r: reach, half: 0.9, life: live};
      else if (M.stab) box = {shape: 'capsule', r: 5, len: reach - 5, life: live};
      else if (M.slam) box = {shape: 'circle', r: 34, fwd: 19, delay: live * 0.6, life: 0.05};
      else if (M.chop) box = {shape: 'arc', r: reach, half: 0.68, delay: live * 0.45, life: live * 0.55 + 0.02};
      else box = {shape: 'arc', r: reach, half: 0.3, swing: [M.from * s, M.to * s], life: live};
      if (heavy) {                                       // one blow, shared: count who it will catch
        let n = 0; const R = M.slam ? 60 : reach + 14, q = horde.query(pl.x - R, pl.y - R, pl.x + R, pl.y + R, buf);
        const half = M.bash ? 0.9 : M.stab ? 0.3 : M.chop ? 0.8 : 2.3, ox = pl.x + (M.slam ? cx * 19 : 0), oy = pl.y + (M.slam ? cy * 19 : 0);
        for (let k = 0; k < q; k++) { const i = buf[k]; if (!horde.alive[i]) continue; const dx = horde.x[i] - ox, dy = horde.y[i] - oy, d = Math.hypot(dx, dy); if (d < (M.slam ? 38 : reach + 5) && (M.slam || Math.abs(wrap(Math.atan2(dy, dx) - a)) < half)) n++; }
        A.n = Math.max(1, n);
      }
      A.box = hb.spawn(Object.assign(own, box));
      if (C.swung) C.swung(a, reach, w, heavy);
      if (M.bash) C.slash({kind: 'gust', own: true, x: pl.x, y: pl.y, a, t: 0, life: M.rush ? live : 0.17, rush: M.rush});
      else C.slash(A.streak = {kind: 'blade', own: true, x: pl.x, y: pl.y, a, t: 0, live, life: live + 0.09, M, s, r1: 10 + w.len, r0: 8 + w.len * (w.type === 'blunt' ? 0.2 : 0.3), heavy, chop: M.chop ? chopRange(a, M.side) : null, swat: w.type === 'swat', type: w.type});
      if (heavy) C.dust(a);
    }
    /** a body in the weapon's path */
    function hit(A, h) {
      const w = A.w, H = w.heavy, heavy = A.heavy, now = m.time;
      if (h.kind !== 'agent') { if (h.ent) hitChar(A, h); return; }
      const i = h.i, uid = h.uid, F = w.feel; if (!h.late) { A.hits++; m.stats.hits++; }
      if (heavy && w.delay && !h.late) {                                          // the blade is through before they feel it
        (A.late || (A.late = [])).push(h); if (!horde.down[i]) { horde.stunCd[i] = 0; horde.stun(i, 0.5); } C.snd('katanaswing', {x: h.x, y: h.y, vol: 0.4, rate: 1.5, merge: 0.03}); return;
      }
      const floor = !!horde.down[i], charging = horde.atk[i] === 2 || horde.sprinting[i] > 0;
      const share = heavy ? 1 / Math.max(A.n, A.hits) : 1, stunned = horde.stunT[i] > 0;
      const behind = horde.fX[i] * h.dx + horde.fY[i] * h.dy > 0.35;
      let d = (heavy ? H.d * share : w.d) * (0.92 + Math.random() * 0.16) * A.arm * (C.might ? C.might() : 1);
      if (w.back && (behind || stunned)) { d *= w.back; A.crit = true; }
      if (w.stunned && stunned) { d *= w.stunned; A.crit = true; }
      if (w.close && h.d < w.close) d *= 0.5;                                    // the shaft, not the point
      if (A.M.name === 'chop' && !heavy) d *= 1.2;
      if (floor) d *= A.M.chop ? 1.6 : 1.25;                                      // it can't get out of the way
      if (A.rip) { d *= w.riposte || 1.5; A.crit = true; }                        // straight off a parry
      if (w.momentum && m.mom > 0) d *= 1.3;
      if (w.brace && charging && A.M.stab) { d *= w.brace; A.crit = true; }
      if (w.execute && horde.hp[i] - d <= w.execute) d = horde.hp[i] + 1;
      const launch = w.launch && Math.random() < w.launch; if (launch) d += 60;
      // breaking off its attack: heavy always, a normal swing once every few seconds for each zombie
      const busy = horde.atk[i] > 0, may = heavy || !(m.cancelAt.get(uid) > now);
      if (busy && !heavy && may) m.cancelAt.set(uid, now + ST.cancelEvery);
      horde.steady = !may;
      // away from you, and along the swing
      const sw = A.M.stab || A.M.chop ? 0 : -Math.sign(A.M.from) * A.s * 0.35, kx = h.dx - h.dy * sw, ky = h.dy + h.dx * sw, kl = Math.hypot(kx, ky) || 1, dx = kx / kl, dy = ky / kl;
      const power = clamp(d / 60, 0.25, 1.6), cut = w.type === 'cut' || w.type === 'stab' || w.gory;
      if (cut) C.wound(i, h.x - h.dx * 6, h.y - h.dy * 6 - 12, power); else if (w.type === 'blunt') C.bruise(i, h.x, h.y, dx, dy, power);
      if (heavy) { const v = H.push * (0.45 + 0.55 * share); horde.shove(i, dx * v, dy * v); }
      else if (!horde.shv[i]) horde.hit(i, dx * w.knock, dy * w.knock);
      if (heavy) {
        if (!(m.stunAt.get(uid) > now)) { m.stunAt.set(uid, now + ST.heavyStunEvery); if (horde.stunT[i] <= 0) horde.stunCd[i] = 0; horde.stun(i, Math.max(0.35, H.stunT * share)); }
      } else if (may && Math.random() < w.stun) horde.stun(i, w.stunT * (0.8 + Math.random() * 0.4));
      if (w.bonk) { m.bonk = m.bonk[0] === uid ? [uid, m.bonk[1] + 1] : [uid, 1]; if (m.bonk[1] >= w.bonk) { m.bonk = [0, 0]; if (horde.stunT[i] <= 0) horde.stunCd[i] = 0; horde.stun(i, 2); C.mark('ring', h.x, h.y, {r: 18, col: '#ffe9a8'}); C.snd('clank', {x: h.x, y: h.y, vol: 0.6, rate: 1.4}); } }
      if (w.brace && charging && A.M.stab) { if (horde.stunT[i] <= 0) horde.stunCd[i] = 0; horde.stun(i, 0.9); }
      // off its feet
      { const p = launch ? 1 : w.fell ? (heavy ? w.fell[1] * (0.35 + 0.65 * share) : w.sweep && !A.M.stab ? w.sweep : w.fell[0]) : 0;
        if (p && Math.random() < p) C.fell(i, dx, dy, launch ? 3.4 : (w.fell ? w.fell[2] : 1) * (heavy ? 1 : 0.75), heavy && w.bowl || 0); }
      horde.steady = false;
      if (w.bleed) m.dots.set(uid, {dps: w.bleed[0] * (heavy ? 1.6 : 1), t: w.bleed[1]});
      const dies = horde.hp[i] <= d, S = w.snd;
      C.snd(S.hit, {x: h.x, y: h.y, vol: heavy ? 1.1 : 0.9, rate: (S.hitRate || 1) * (heavy ? 0.88 : 1), merge: 0.035});
      if (cut && (heavy || dies || Math.random() < 0.4)) C.snd('gore', {x: h.x, y: h.y, vol: heavy || dies ? 0.7 : 0.4, dur: 1.1, merge: 0.12});
      if (w.type !== 'swat') { C.splatter(h.x, h.y, power * (cut ? 0.9 : 0.35)); const it = pl.inv.hand; if (it) it.blood = Math.min(1, (it.blood || 0) + (cut ? 0.26 : 0.12) * power + 0.06); }
      else C.fx('bump', h.x, h.y - 20, {count: [2, 4]});
      if (!A.felt) {
        A.felt = true; const big = heavy ? 1 : 0, f = F[1] * (heavy ? 1.5 : 1);
        m.stop = Math.max(m.stop, F[4 + big] + (A.crit ? 0.035 : 0)); C.shake(F[2 + big] + (A.crit ? 0.1 : 0)); C.kick(dx * f, dy * f);
        if (!A.ghost && !A.M.rush) { m.push[0] *= 0.35; m.push[1] *= 0.35; }
      }
      horde.jolt[i] = 0.05 + F[heavy ? 5 : 4] * 1.2;
      flash(A, w, h, dx, dy, heavy, dies);
      if (w.flurry) { m.flurry++; m.flurT = 1.4; }
      if (w.rip) C.later(0.15, () => {                                            // the nails come out again
        const j = hb._index(uid); if (j < 0 || !horde.alive[j]) return; const x = horde.x[j], y = horde.y[j];
        C.wound(j, x - dx * 6, y - dy * 6 - 12, 0.7); C.snd('gore', {x, y, vol: 0.5, rate: 1.25, dur: 0.5, merge: 0.05}); C.shake(0.1); C.kick(-dx * 2.5, -dy * 2.5); C.hurt(j, w.rip * (heavy ? 1.8 : 1), -dx, -dy, 40);
      });
      // what comes off
      if (dies && Math.random() < w.behead * (heavy ? 1.6 : 1) && C.sever(i, 'head')) { pl.life.kills++; killed(w); return; }
      if (w.sever && Math.random() < w.sever * (heavy ? 1.8 : 1)) C.sever(i, Math.random() < 0.5 ? 'armL' : 'armR');
      const ex = h.x, ey = h.y;
      if (C.hurt(i, d, dx, dy, (heavy ? 1.3 : 0.8) * w.knock + 60)) { killed(w); if (heavy && w.execute) C.split(ex, ey, dx, dy); }
    }
    /** the same swing into another person: they can parry it, block it, or take it (game.js: C.person) */
    function hitChar(A, h) {
      const w = A.w, H = w.heavy, heavy = A.heavy, F = w.feel, v = h.ent; A.hits++; m.stats.hits++;
      const behind = v.ax * h.dx + v.ay * h.dy > 0.35;
      let d = (heavy ? Math.min(H.d, 150) / Math.max(1, A.n > 1 ? 1.5 : 1) : w.d) * (0.92 + Math.random() * 0.16) * A.arm * (C.might ? C.might() : 1);
      if (w.back && (behind || v.down)) { d *= heavy ? 1.4 : w.back; A.crit = true; } if (w.close && h.d < w.close) d *= 0.5; if (A.rip) { d *= w.riposte || 1.5; A.crit = true; } if (w.momentum && m.mom > 0) d *= 1.3; if (v.down) d *= 1.3;
      const sw = A.M.stab || A.M.chop ? 0 : -Math.sign(A.M.from) * A.s * 0.35, kx = h.dx - h.dy * sw, ky = h.dy + h.dx * sw, kl = Math.hypot(kx, ky) || 1, dx = kx / kl, dy = ky / kl;
      const cut = w.type === 'cut' || w.type === 'stab' || w.gory;
      if (!C.person(v, h, {d, dx, dy, heavy, w, cut, push: heavy ? H.push : w.knock, chop: A.M.chop, fell: w.fell ? w.fell[heavy ? 1 : 0] : 0, fellP: w.fell ? w.fell[2] : 1, stun: heavy ? 1 : w.stun})) { m.stop = 0.05; return; }
      const power = clamp(d / 60, 0.25, 1.6), S = w.snd;
      C.snd(S.hit, {x: h.x, y: h.y, vol: heavy ? 1.1 : 0.9, rate: (S.hitRate || 1) * (heavy ? 0.88 : 1), merge: 0.035});
      if (cut) C.snd('gore', {x: h.x, y: h.y, vol: heavy ? 0.7 : 0.4, dur: 1.1, merge: 0.12});
      if (w.type !== 'swat') { C.splatter(h.x, h.y, power * (cut ? 0.7 : 0.25)); const it = pl.inv.hand; if (it) it.blood = Math.min(1, (it.blood || 0) + (cut ? 0.26 : 0.12) * power + 0.06); }
      if (!A.felt) { A.felt = true; const big = heavy ? 1 : 0, f = F[1] * (heavy ? 1.5 : 1); m.stop = Math.max(m.stop, F[4 + big]); C.shake(F[2 + big]); C.kick(dx * f, dy * f); if (!A.ghost && !A.M.rush) { m.push[0] *= 0.35; m.push[1] *= 0.35; } }
      flash(A, w, Object.assign({i: -1}, h, {i: -1}), dx, dy, heavy, false); if (w.flurry) { m.flurry++; m.flurT = 1.4; }
    }
    function killed(w) { if (w.momentum) { m.mom = 2.5; m.st = Math.min(ST.max, m.st + 6); } if (w.back) m.st = Math.min(ST.max, m.st + 8); }
    /** what a hit looks like: every weapon leaves its own mark in the air for a blink */
    function flash(A, w, h, dx, dy, heavy, dies) {
      const a = Math.atan2(dy, dx), sw = A.M.stab ? a : A.M.chop ? Math.PI / 2 - 0.35 * A.M.side : a + Math.PI / 2 * -A.M.side * A.s, x = h.x, y = h.i >= 0 && horde.down[h.i] ? h.y + 8 : h.y, K = heavy ? 1.5 : 1;
      switch (w.key) {
        case 'knife': C.mark('cut', x, y, {a: a + 0.3 * A.M.side, len: 9 * K, w: 1}); if (A.crit) { C.mark('cut', x, y, {a: a + 1.1, len: 15, w: 2}); C.mark('cut', x, y, {a: a - 1.1, len: 15, w: 2}); } break;
        case 'switchblade': C.mark('cut', x, y, {a: sw + 0.25, len: 8 * K, w: 1}); C.mark('cut', x + 2, y - 3, {a: sw - 0.2, len: 7 * K, w: 1, delay: 0.03}); break;
        case 'machete': C.mark('cut', x, y, {a: sw, len: 15 * K, w: 2}); break;
        case 'katana': C.mark('cut', x, y, {a: heavy ? a + (Math.random() - 0.5) * 1.2 : sw, len: heavy ? 34 : 20, w: heavy ? 2 : 1, life: heavy ? 0.24 : 0.14}); break;
        case 'hammer': C.mark('star', x, y, {n: 5, r: 9 * K}); C.fx('chips', x, y, {z: 24, dir: a, count: [2, 5]}); break;
        case 'bat': C.mark('star', x, y, {n: 6, r: 12 * K}); C.mark('ring', x, y, {r: 13 * K}); if (heavy) C.fx('impactsmoke', x, y, {z: 14, count: [4, 7]}); break;
        case 'spikedbat': C.mark('star', x, y, {n: 9, r: 11 * K, col: '#e0525e'}); break;
        case 'fireaxe': C.mark('cut', x, y, {a: sw, len: 17 * K, w: 3}); C.fx('splinter', x, y - 20); if (heavy) C.mark('star', x, y, {n: 4, r: 14}); break;
        case 'sledgehammer': C.mark('ring', x, y, {r: 20 * K}); C.mark('star', x, y, {n: 8, r: 15 * K}); C.fx('bump', x, y - 10, {count: [6, 10]}); break;
        case 'spear': C.mark('cut', x, y, {a, len: 24 * K, w: 1}); if (A.crit) C.mark('ring', x, y, {r: 14, col: '#ffe9a8'}); break;
        case 'riotshield': C.mark('star', x, y, {n: 6, r: 11 * K}); C.mark('ring', x, y, {r: 13 * K}); if (heavy) C.fx('impactsmoke', x, y, {z: 12, count: [2, 4]}); break;
        case 'swatter': C.mark('slap', x, y, {r: 5 * K}); break;
      }
      void dies;
    }
    /** nobody there: a wall answers, or the weight of a heavy one carries you off balance */
    function finish(A) {
      const w = A.w;
      if (A.M.slam) { const x = pl.x + Math.cos(A.a) * 20, y = pl.y + Math.sin(A.a) * 20; C.slam(x, y); }
      if (A.late) { const L = A.late; C.later(0.1, () => { for (const h of L) { const i = hb._index(h.uid); if (i < 0 || !horde.alive[i]) continue; h.i = i; h.x = horde.x[i]; h.y = horde.y[i]; h.late = true; horde.stunT[i] = 0; hit(A, h); } }); }
      if (A.hits) return;
      if (A.heavy) { spend(A.cost * (ST.missMul - 1)); m.slowT = ST.missSlow; }
    }
    const w0 = A => A.w;
    function wallCheck(A) {
      A.wall = true; if (A.hits || A.M.slam) return;
      const p = C.wall(pl.x, pl.y, A.a, A.reach); if (!p) return; if (p[2] && C.thing(p[2], A, p)) return;
      C.snd(A.w.snd.wall, {x: p[0], y: p[1], vol: A.heavy ? 1 : 0.75, rate: A.w.snd.wallRate || 1});
      C.fx('chips', p[0], p[1], {z: 14, dir: A.a + Math.PI, count: A.w.type === 'swat' ? [0, 1] : [3, 6]}); if (/knife|clank/.test(A.w.snd.wall)) C.fx('sparks', p[0], p[1], {z: 14, dir: A.a + Math.PI, count: [3, 6]});
      C.shake(A.heavy ? 0.2 : 0.07); m.push = [-Math.cos(A.a) * 45, -Math.sin(A.a) * 45]; A.rec *= 1.15;
      if (A.heavy && w0(A).feel[3] > 0.5 && Math.random() < 0.12) C.sprain(A.w.two);              // that went up your arms
    }
    /** a blow on a raised weapon */
    function blocked(A, h, ram) {
      const w = A.w, i = h.box.owner && h.box.owner.agent !== undefined ? hb._index(h.box.owner.agent, h.box.owner.i) : -1, a = Math.atan2(h.dy, h.dx) + Math.PI;
      if (Math.abs(wrap(a - Math.atan2(pl.ay, pl.ax))) > ST.blockArc) return null;                    // from behind: nothing there to stop it
      const px = pl.x + Math.cos(a) * 9, py = pl.y + Math.sin(a) * 7;
      spend(w.block.cost * (ram ? ST.ram : 1) * (1 + 0.35 * wrist(w)));
      if (i >= 0) { horde.hit(i, Math.cos(a) * (ram ? 90 : 60), Math.sin(a) * (ram ? 90 : 60)); horde.jolt[i] = 0.1; }
      else if (h.box.owner && h.box.owner.char) C.bounced(h.box.owner.char, a, ram ? 90 : 60, false);
      m.stats.blocks = (m.stats.blocks || 0) + 1;
      if (m.st <= 0.01) { cancel(); m.R = m.L = false; m.stT = 1.2; C.blockBreak(px, py, a, w); return {k: ST.breakLeak, grace: ST.parryGrace, kind: 'break'}; }
      A.hitT = 0; m.push = [-Math.cos(a) * (ram ? 130 : 50), -Math.sin(a) * (ram ? 130 : 50)];
      if (wrist(w) > 0.1) C.strain(w.two, 0.02);
      C.blocked(px, py, a, w, ram, m.st / ST.max);
      return {k: w.block.leak, grace: ST.blockGrace, kind: 'block'};
    }
    /** a bullet from in front, on something that stops bullets: false, 'stop', or 'break' (out of stamina) */
    function stops(dx, dy, x, y) {
      const A = m.act, w = weapon(); if (!A || !w || !w.bullets || !(A.kind === 'block' || A.kind === 'parry' && !A.over || A.kind === 'swing' && A.M.rush && A.t < A.live)) return false;
      const a = Math.atan2(-dy, -dx); if (Math.abs(wrap(a - Math.atan2(pl.ay, pl.ax))) > 1.15) return false;
      if (A.kind === 'block') { spend(w.bullets * (1 + 0.35 * wrist(w))); A.hitT = 0; }
      m.push = [m.push[0] + dx * 25, m.push[1] + dy * 25]; m.stats.shots = (m.stats.shots || 0) + 1;
      if (m.st <= 0.01) { cancel(); m.R = m.L = false; m.stT = 1.2; C.blockBreak(x, y, a, w); return 'break'; }
      return 'stop';
    }
    /** a zombie's blow is about to land: null, or {k: the share of it you still take, grace: seconds untouchable, kind: 'parry' | 'block' | 'break'} */
    function guard(h, ram) {
      const A = m.act; if (A && A.kind === 'block') return blocked(A, h, ram);
      if (!A || A.kind !== 'parry' || A.t > A.win) return null;
      const w = A.w, i = h.box.owner && h.box.owner.agent !== undefined ? hb._index(h.box.owner.agent, h.box.owner.i) : -1, a = Math.atan2(h.dy, h.dx) + Math.PI;
      A.hit = true; A.t = A.win; A.rec = 0.26; m.parryCd = 0;                        // a good one: ready again at once, and the next swing is a riposte
      m.stop = 0.07; if (i >= 0) horde.jolt[i] = 0.2;
      m.riposte = 0.9; m.st = Math.min(ST.max, m.st + w.parry.cost + ST.parryBack); m.stT = Math.min(m.stT, 0.1); C.pokeHud();          // (what it cost, and a good breath on top)
      m.stats.parries++;
      const px = pl.x + Math.cos(a) * 10, py = pl.y + Math.sin(a) * 8;
      C.clash(px, py, a, w);
      if (i >= 0) {
        horde.shove(i, Math.cos(a) * 165, Math.sin(a) * 165);
        if (Math.random() < w.parry.stun) { if (horde.stunT[i] <= 0) horde.stunCd[i] = 0; horde.stun(i, w.parry.stunT); }
      } else if (h.box.owner && h.box.owner.char) C.bounced(h.box.owner.char, a, 150, true);
      return {k: 0.5, grace: ST.parryGrace, kind: 'parry'};
    }
    /** a heavy that is fully wound up, or already on its way: nothing stops it any more, not even being rammed off your feet */
    const sure = () => { const A = m.act; return !!A && (A.kind === 'charge' && A.full || A.kind === 'swing' && A.heavy && A.t < A.live); };
    /** hit for real: breaks off what you were winding up (not the steady weapons, not a fully charged heavy), and shows it */
    function struck(h) {
      const A = m.act; if (!A || A.kind !== 'wind' && A.kind !== 'charge' || A.w.steady || sure()) return;
      const k = A.kind === 'charge' ? clamp(A.t / A.w.heavy.charge, 0.25, 1) : 0.25;
      m.act = null; m.queued = false; m.L = false; m.jarT = 0; m.stats.broken = (m.stats.broken || 0) + 1;
      C.broken(Math.atan2(pl.ay, pl.ax), k, h);
    }
    /** for the indicators: ['active', share of the window left] | ['hit'] | ['cd', 0..1 how far back] | ['ready', just now?] | ['tired'] */
    function parryState() {
      const w = weapon(), A = m.act; if (!w) return ['none', 0];
      if (A && A.kind === 'block') return ['block', m.st / ST.max];
      if (A && A.kind === 'parry' && !A.over) return A.hit ? ['hit', 1] : ['active', clamp(1 - A.t / A.win, 0, 1)];
      if (m.parryCd > 0) return ['cd', 1 - m.parryCd / ST.parryCd];
      return m.st < w.parry.cost ? ['tired', m.st / w.parry.cost] : ['ready', m.parryShow / 0.18];
    }
    /** 0..1 winding up a heavy, or -1 */
    const charge = () => m.act && m.act.kind === 'charge' ? clamp(m.act.t / (m.act.w.heavy.charge * (1 + 0.4 * wrist(m.act.w))), 0, 1) : -1;

    // ------------------------------------------------------------ every step
    function step(dt) {
      m.time += dt; m.jarT += dt; m.parryShow = Math.max(0, m.parryShow - dt); if (m.parryCd > 0 && (m.parryCd -= dt) <= 0) { m.parryCd = 0; m.parryShow = 0.18; } m.denyT = Math.max(0, m.denyT - dt); m.slowT = Math.max(0, m.slowT - dt); m.glint = Math.max(0, m.glint - dt); m.riposte = Math.max(0, m.riposte - dt); m.mom = Math.max(0, m.mom - dt); if ((m.flurT -= dt) <= 0) m.flurry = 0;
      if (m.stT > 0) m.stT -= dt; else m.st = Math.min(ST.max, m.st + ST.regen * (C.wind ? C.wind() : 1) * (0.55 + 0.45 * C.body().speed) * dt);
      if (m.dots.size && (m.dotT += dt) > 0.3) {
        for (const [uid, D] of m.dots) { const i = hb._index(uid); if (i < 0 || !horde.alive[i] || (D.t -= m.dotT) <= 0) { m.dots.delete(uid); continue; } horde.bleed[i] = Math.max(horde.bleed[i], 1.6); C.hurt(i, D.dps * m.dotT, 0, 0, 20); }
        m.dotT = 0;
      }
      if (m.cancelAt.size > 200) { m.cancelAt.clear(); } if (m.stunAt.size > 200) m.stunAt.clear();
      const k = Math.exp(-dt * 9); m.push[0] *= k; m.push[1] *= k;
      const w = weapon(), it = pl.inv.hand;
      if (!w) { if (m.act) cancel(); m.lastId = -1; m.raise = 0; return; }
      if (it.id !== m.lastId) { m.lastId = it.id; m.raise = 0; cancel(); m.combo = 0; m.L = false; m.face = -1; C.snd(w.snd.equip, {vol: 0.85, rate: w.snd.equipRate || 1}); }
      m.raise = Math.min(1, m.raise + dt / w.equip);
      if (pl.shove || pl.use || pl.down || pl.throwT >= 0) { if (m.act) cancel(); return; }
      if (m.stop > 0) { m.stop -= dt; dt *= 0.12; }
      const A = m.act;
      if (!A) { if (m.queued && free()) begin(w, false); else if (m.R && free()) block(w); return; }
      A.t += A.kind === 'block' || A.kind === 'parry' || !C.swing ? dt : dt * C.swing();
      if (A.kind === 'block') {
        A.hitT += dt; m.stT = Math.max(m.stT, 0.35);                              // holding it up: nothing comes back
        if (m.queued && free()) begin(w, false); else if (!m.R) m.act = null;
        return;
      }
      if (A.kind === 'wind') {
        if (A.t >= A.wind) {
          if (!m.L) strike(w, false, A.M);
          else if (A.t >= Math.max(ST.hold, A.wind)) {
            if (m.st >= price(w)) m.act = {kind: 'charge', t: 0, w, M: moveOf(w, w.heavy.move, A.M), N: A.M, full: false, s: A.s};
            else { m.denyT = 0.3; m.L = false; strike(w, false, A.M); }
          }
        }
      } else if (A.kind === 'charge') {
        A.s = side();
        if (!A.full && A.t >= w.heavy.charge * (1 + 0.4 * wrist(w))) { A.full = true; m.glint = 0.22; C.snd('guardup', {vol: 0.8, rate: 1.5}); }
        if (!m.L) { if (A.full && A.M.name !== A.N.name) { const kd = q => q.stab ? 'stab' : q.chop ? 'chop' : 'swing'; if (kd(A.M) !== kd(A.N)) m.last[kd(A.N)] = -A.N.side; } strike(w, A.full, A.full ? A.M : A.N); }
      } else if (A.kind === 'swing') {
        if (A.M.rush && A.t < A.live) {                                            // keeps going until it's spent, or there is a wall
          const v = w.heavy.lunge * A.arm * (1 - 0.35 * A.t / A.live); m.push = [Math.cos(A.a) * v, Math.sin(A.a) * v];
          if ((A.dustT = (A.dustT || 0) - dt) <= 0) { A.dustT = 0.07; C.dust(A.a); }
          const p = C.wall(pl.x, pl.y, A.a, 19); if (p) { A.t = A.live; A.wall = true; m.push = [-Math.cos(A.a) * 90, -Math.sin(A.a) * 90]; hb.cancel(A.box); C.snd('thud+clankbig', {x: p[0], y: p[1], vol: 1}); C.shake(0.55); C.kick(-Math.cos(A.a) * 9, -Math.sin(A.a) * 7); C.fx('chips', p[0], p[1], {z: 14, dir: A.a + Math.PI, count: [6, 10]}); }
        }
        if (!A.wall && !A.M.rush && A.t >= A.live * 0.5) wallCheck(A);
        if (!A.done && (A.t >= A.live + 0.05 || A.t >= A.live + A.rec * 0.28)) { A.done = true; finish(A); }
        // it connected: the next one can follow almost at once
        const rec = A.hits && !A.heavy ? A.rec * 0.3 : A.rec;
        if (A.t >= A.live + rec) {
          const chain = A.hits > 0 && !A.heavy; m.act = null; m.combo++;
          if (m.queued && free()) begin(w, chain);
        }
      } else if (A.kind === 'parry' && A.hit && A.t > A.win + 0.03 && m.queued && free()) { m.act = null; begin(w, true);
      } else if (A.kind === 'parry' && !A.hit && !A.over && A.t >= A.win) { A.over = true; m.parryCd = ST.parryCd; if (m.R) block(w);    // too early or too late: wait for the next. Still holding: it becomes a block
      } else if (A.kind === 'parry' && A.t >= A.win + A.rec) { m.act = null; if (m.queued && free()) begin(w, A.hit); }
    }
    /** how fast you can move while at it */
    function speed() {
      const A = m.act, late = m.slowT > 0 ? 0.3 + 0.35 * (1 - m.slowT / ST.missSlow) : 1;
      return late * (!A ? 1 : A.kind === 'wind' ? 0.8 : A.kind === 'charge' ? (A.w.two ? 0.55 : 0.7) : A.kind === 'block' ? (A.w.two || A.w.flat ? 0.5 : 0.62) : A.kind === 'parry' ? 0.45 : A.t < A.live ? 0.35 : 0.6);
    }
    const busy = () => !!m.act || m.slowT > 0;

    // ------------------------------------------------------------ how it looks
    const TWO = {slash: 'm2', back: 'm2', wide: 'm2', flick: 'm2', flickb: 'm2', chop: 'mo', slam: 'mo', stab: 'ms'}, ONE = {slash: 'm1', back: 'm1', wide: 'm1', flick: 'm1', flickb: 'm1', chop: 'm1', stab: 'mt', bash: 'ms', rush: 'ms'};
    /** the body pose: [anim, frame] or null (walking about: two-handed ones are carried in both hands) */
    function anim(base, frame) {
      const w = weapon(); if (!w || m.raise <= 0) return null;
      const A = m.act, walking = base !== 'idle' && base !== 'blink', wf = base === 'walk' ? frame : base === 'back' ? (8 - frame) % 8 : Math.floor(pl.phase * 8) % 8;
      const wind = (set, M, rev) => (M.stab && w.two || rev || w.flat ? 'wrap' : M.chop && w.two ? 'co' : w.two ? 'c2' : 'c1') + 'w';      // winding up on the move
      if (!A) return w.two && base !== 'run' && base !== 'skid' ? (walking ? ['wrapw', wf] : ['wrap', 0]) : null;
      if (A.kind === 'block') return walking ? ['wrapw', wf] : [w.two ? 'mq' : 'mp', 0];
      if (A.kind === 'parry') return A.t < A.win + A.rec * 0.5 ? [w.two ? 'mq' : 'mp', 0] : w.two ? ['wrap', 0] : null;
      const set = (w.two ? TWO : ONE)[A.M.name], rev = !A.M.chop && !A.M.stab && A.M.from < 0;
      if (walking && (A.kind === 'wind' || A.kind === 'charge')) return [wind(set, A.M, rev), wf];
      if (walking && A.kind === 'swing' && A.t > A.live + A.rec * 0.35) return w.two ? ['wrapw', wf] : null;
      if (A.kind === 'wind') return [set, rev ? 3 : 0];
      if (A.kind === 'charge' && (A.M.stab && w.two || rev || w.flat)) return ['wrap', 0];
      if (A.kind === 'charge') { const c = A.M.chop && w.two ? 'co' : w.two ? 'c2' : 'c1'; return [c, A.full ? (A.t * 14 | 0) % 2 : 0]; }
      const p = A.t / A.live;
      if (A.M.stab) return [set, p < 1.25 ? 1 : 2];
      if (A.M.chop && w.two) return [set, p < 0.25 ? 0 : p < 0.55 ? 1 : p < 2 ? 2 : 3];
      const f = p < 0.3 ? 1 : p < 0.7 ? 2 : 3; return [set, rev ? 4 - f : f];
    }
    const chopRange = (a, sd) => { const c = Math.cos(a); return Math.abs(c) > 0.7 ? (c > 0 ? [-2.2, 0.35] : [2.2, -0.35]) : [2.7 * sd, 0]; };
    // carried: [facing down, left, right, up]
    const REST = {low: [2.0, Math.PI - 0.5, 0.5, 1.15], shoulder: [-2.3, -2.0, -1.14, -0.62], guard: [-2.05, Math.PI + 0.8, -0.8, -0.8], pole: [-1.66, -1.9, -1.24, -1.36]};
    // ... and moved a little off the hands to get there: [x, y] for each way you face
    const CARRY = {low: [[0, 0], [0, 0], [0, 0], [0, 0]], shoulder: [[-3, 3], [-2, 1], [2, 1], [3, -1]], guard: [[-1, 1], [-1, 0], [1, 0], [4, 1]], pole: [[-6, 1], [-2, 0], [2, 0], [6, 0]]};
    function want() {
      const w = weapon(), A = m.act, a = Math.atan2(pl.ay, pl.ax);
      if (!A) return [REST[w.rest][pl.face], 15];
      if (A.kind === 'block') return [a + (Math.cos(a) >= 0 ? -1 : 1) * (Math.abs(Math.cos(a)) > 0.7 ? 1.3 : 1.5), 26];
      if (A.kind === 'parry') return [a + (Math.cos(a) >= 0 ? -1 : 1) * (Math.abs(Math.cos(a)) > 0.7 ? 1.2 : 1.45), 40];
      const M = A.M;
      if (A.kind === 'wind' || A.kind === 'charge') {
        const over = A.kind === 'charge' ? 1.12 : 1;
        if (M.stab) return [a + 0.45 * M.side, 30];
        return [a + (M.chop ? chopRange(a, M.side)[0] : M.from * A.s) * over, A.kind === 'charge' ? 16 : 34];
      }
      if (M.stab) return [A.a + 0.3 * M.side * Math.max(0, 1 - A.t / A.live * 1.8), 999];
      const [f, t] = M.chop ? chopRange(A.a, M.side) : [M.from * A.s, M.to * A.s], p = clamp(A.t / A.live, 0, 1);
      if (A.t > A.live + A.rec * 0.45) return [REST[w.rest][pl.face], 12];
      return [A.a + f + (t - f) * (M.chop ? p * p : ease(p)), 999];
    }
    /** the shield: 0 carried .. 1 held up, and px it is pushed out in front (bash, charge) or driven back (a blow) */
    let up1 = 0;
    function shield(dt) {
      const w = weapon(), A = m.act, k = A ? A.kind : '', on = k === 'block' || k === 'parry' && !A.over || k === 'swing' || k === 'charge' || k === 'wind' ? 1 : 0; up1 += (on - up1) * (1 - Math.exp(-dt * 26));
      let e = 0;
      if (k === 'wind') e = -4 * clamp(A.t / A.wind, 0, 1);
      else if (k === 'charge') e = -5 + (A.full ? Math.sin(m.time * 55) * 0.6 : 0);
      else if (k === 'swing') e = A.t < A.live ? 8 * (A.M.rush ? 0.6 : ease(clamp(A.t / A.live * 1.8, 0, 1))) : 8 * Math.max(0, 1 - (A.t - A.live) * 8);
      else if (k === 'block') e = 1 - 5 * Math.exp(-A.hitT * 13);
      else if (k === 'parry') e = A.hit ? 6 * Math.exp(-(A.t - A.win) * 9) : 4;
      const it = pl.inv.hand; return {up: up1, e, look: it && (it.blood || 0) > 0.3 ? 1 : 0, raise: m.raise, w};
    }
    /** the weapon this frame, like a gun's pose: where, which angle, in front or behind. hx, hy = the pose's hand on screen */
    function pose(hx, hy, dt) {
      const w = weapon(); if (!w || m.raise <= 0) return null;
      const [t, rate] = want(), A = m.act;
      if (rate > 900 || m.face < 0 || (!A && m.face !== pl.face)) m.da = t; else m.da += wrap(t - m.da) * (1 - Math.exp(-dt * rate));
      m.face = pl.face;
      let a = m.da, ext = 0;
      if (A && A.M && A.M.stab) ext = A.kind === 'swing' ? (A.t < A.live ? 6 * ease(clamp(A.t / A.live * 1.6, 0, 1)) : 6 * Math.max(0, 1 - (A.t - A.live) * 9)) : -(w.two ? (pl.face === 0 ? 3 : 9) : 4) * clamp(A.t / 0.1, 0, 1) - (A.full ? 1 : 0);
      if (A && A.kind === 'charge' && A.full) a += Math.sin(m.time * 60) * 0.03;
      if (A && A.kind === 'parry' && A.hit) a += (Math.cos(a) >= 0 ? -1 : 1) * 0.95 * Math.exp(-(A.t - A.win) * 11);      // knocked back by the blow
      if (A && A.kind === 'block') { const q = Math.exp(-A.hitT * 13), c = Math.atan2(pl.ay, pl.ax); a += (Math.cos(a) >= 0 ? -1 : 1) * 0.2 * q; hx += Math.cos(c) * (3 - 5 * q); hy += Math.sin(c) * (2 - 3 * q); }      // held out in front, driven back by each blow
      if (m.jarT < 0.45) a += (Math.cos(a) >= 0 ? 1 : -1) * 0.9 * Math.exp(-m.jarT * 9) * Math.cos(m.jarT * 26);      // knocked off its line
      { const b = Math.min(1, wrist(w)); if (b > 0.05) a += (Math.sin(m.time * 23) + Math.sin(m.time * 31)) * 0.035 * b * (A ? 1.6 : 1); }
      const up = Math.sin(a), f = pl.face, calm = !A && !(pl.anim === 'run' || pl.anim === 'skid') ? CARRY[w.rest][f] : null; if (calm) { hx += calm[0]; hy += calm[1]; }
      let behind;
      if (!A) behind = f === 0 ? false : f === 3 ? w.rest !== 'low' : false;
      else if (A.M && A.M.chop && (f === 1 || f === 2)) behind = false;
      else if (f === 3) behind = !(A.M && A.M.chop && w.two && up > 0.25);                     // from behind: always past you, except hanging down your back
      else behind = f === 0 ? up < -0.3 && A.kind !== 'parry' && A.kind !== 'block' : A.kind !== 'parry' && A.kind !== 'block' && !A.M.stab && up < -0.15;
      const it = pl.inv.hand, look = w.key === 'switchblade' && m.raise < 0.55 ? 2 : (it.blood || 0) > 0.3 ? 1 : 0;
      return {G: w, a, px: hx + Math.cos(a) * ext, py: hy + Math.sin(a) * ext, look, behind, two: w.two};
    }
    function reset() { cancel(); m.st = ST.max; m.riposte = m.mom = m.flurry = 0; m.L = m.R = false; m.slowT = 0; m.push = [0, 0]; m.dots.clear(); m.parryCd = 0; m.cancelAt.clear(); m.stunAt.clear(); }
    return {m, weapon, press, release, parry, unguard, step, speed, busy, guard, struck, sure, anim, pose, cancel, reset, parryState, stops, shield, charge, can, spend, ST, hit};
  }
  // how each weapon compares with the others, for its card: {name: {v: 0..1, t: what it says, bad: more is worse}}
  const RATINGS = {};
  function rating(key) {
    if (RATINGS[key]) return RATINGS[key];
    const all = Object.values(W), w = W[key], hi = f => Math.max(...all.map(f)), rel = (f, p = 1) => Math.pow(f(w) / hi(f), p);
    const rate = q => 1 / (q.wind + q.live + q.rec), stun = q => Math.min(1, q.stun * q.stunT), hold = q => (1 - q.block.leak) * Math.min(1, 9 / q.block.cost);
    const word = (v, l) => l[Math.min(l.length - 1, Math.floor(v * l.length))];
    return RATINGS[key] = {
      damage: {v: rel(q => q.d, 0.6), t: String(w.d)}, heavy: {v: rel(q => q.heavy.d, 0.6), t: String(w.heavy.d)},
      speed: {v: rel(rate), t: rate(w).toFixed(1) + ' / s'}, reach: {v: rel(q => q.reach), t: (w.reach / 16).toFixed(1) + ' m'},
      cleave: {v: rel(q => q.n, 0.7), t: w.n + (w.n > 1 ? ' at once' : ' target')}, stun: {v: rel(stun, 0.6), t: Math.round(w.stun * 100) + '% ' + w.stunT.toFixed(1) + ' s'},
      parry: {v: rel(q => q.parry.win), t: word(rel(q => q.parry.win), ['Tight', 'Tight', 'Fair', 'Good', 'Easy'])}, block: {v: rel(hold), t: word(rel(hold), ['Poor', 'Fair', 'Good', 'Strong', 'Wall'])},
      stamina: {v: rel(q => q.cost), t: w.cost + ' / swing', bad: true},
    };
  }
  global.Melee = {rating, W, ORDER, ST, MOVES, create};
})(typeof window !== 'undefined' ? window : globalThis);
