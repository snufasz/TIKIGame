/*
 * horde.js — thousands of tiki zombies on a tile grid, cheap enough for the browser.
 *
 *   const h = new Horde({max: 30000, tile: 16, variants: 3});
 *   h.setMap(solidUint8Array, mapWidthTiles, mapHeightTiles);
 *   h.spawn(1000, avoidX, avoidY, minDistPx);
 *   h.update(dt, players);                 // players: [{x, y, vx, vy, team}, ...] in world px
 *   const [px, py] = h.collideBody(player, 6);   // zombies body-block the player: returns the push to apply
 *   h.kill(x, y, r); h.stagger(x, y, r, force);
 *   h.query(x0, y0, x1, y1, out);          // agent indices inside a world rect (spatial hash)
 *
 * Behaviour (roles are mixed through the horde):
 *   chaser    shortest path, then takes a slot on a ring around the player (surround)
 *   flanker   2nd-longest path: goes to a point beside the player, avoiding the area right around them
 *   cutter    longest path: goes round to the far side of the player to cut off the retreat
 *   predictor heads for where the player will be in about a second (intercept)
 *   lunger    like a chaser, but bursts into a lunge (run animation) when close
 *   Every zombie also has a speed modifier (slower ... faster than normal).
 *   Sprinters (toggle) can run with stamina; anyone moving fast brakes with a skid before reversing.
 *
 * Crowds:
 *   - look-ahead avoidance: zombies steer around the ones in front of them instead of pushing into them
 *   - the player field charges a small cost per zombie standing on a tile, so flows spread over parallel routes
 *   - a zombie stuck in a clot (wants to move, barely moves, packed in) may switch for a few seconds to a
 *     strongly crowd-weighted field = an alternative path around the jam
 *
 * Why it stays fast:
 *   - Flow fields: a few multi-source Dijkstra searches over the tile grid (player, 4 flank points,
 *     predicted point). Agents only read an interpolated direction from their field: pathfinding
 *     cost does not grow with the number of zombies. Fields rebuild only when their target tile changes.
 *   - Spatial hash (counting sort into tile buckets) for separation and queries.
 *   - Typed arrays (no per-agent objects), LOD for zombies far from every player.
 *   - Collision pushes bodies OUT of walls (never just blocks), so nobody can get wedged.
 */
(function (global) {
  'use strict';
  const SQRT2 = Math.SQRT2;
/** 0..1 out of two whole numbers, the same every time */
  const hash2 = (a, b) => { let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
  const A = {IDLE: 0, WALK: 1, RUN: 2, ATTACK: 3, HIT: 4, DEATH: 5, BRAKE: 6, STUN: 7, SHOVED: 8, SLAM: 9, SWIPE: 10, RAM: 11, EAT: 12};
  const MAD = 250;                 // the 'team' of a spored one: nobody is on it
  const STUN_IMMUNE = 0.7;      // after a stun wears off, a moment where it can't be stunned again (no stun-locking)
  // the two base attacks. wind = the warning before it, live = how long it can hit, rec = open to you afterwards,
  // cd = seconds until its next attack. At most `cap` zombies per player do each at once, so a crowd takes turns.
  const ATK = {
    1: {name: 'swipe', wind: 0.24, live: 0.15, rec: 0.28, cd: [0.15, 0.55], cap: 5},
    2: {name: 'ram', wind: 0.42, live: 0.36, rec: 0.6, cd: [2, 4.5], cap: 2, speed: 240, min: 30, max: 92},
    3: {name: 'eat', bite: 0.4, cd: [0.1, 0.4], cap: 6},        // you're on the ground: it drops on you and tears at you until you're up
  };
  // being shoved: thrown (feet off the ground), then heels in, braking against the slide, then a moment to recover
  const WADE = 0.45;                                     // how fast anything still gets on in water
  const SHOVE_AIR = 0.11, SHOVE_BRAKE = 430, SHOVE_REC = 0.32, SLAM_SPEED = 72, SLAM_SHOW = 0.3;
  /** sliding to a stop at a rate of k a second: how far that is in dt, whatever the frame rate (so a push goes equally far on every computer), as a share of v * dt at the end of it */
  const slid = (k, dt) => { const q = Math.pow(k, dt); return dt > 1e-6 ? (1 - q) / (-Math.log(k) * dt * q) : 1; };
  const ROLE = {CHASER: 0, FLANKER: 1, CUTTER: 2, PREDICTOR: 3, LUNGER: 4};
  const ROLE_NAMES = ['chaser', 'flanker', 'cutter', 'predictor', 'lunger'];
  const ROLE_MIX = [0.42, 0.2, 0.12, 0.14, 0.12];
  const SPEED_MODS = [[0.84, .15], [0.92, .2], [1.0, .3], [1.08, .2], [1.18, .15]];
  const FLANK_DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];       // N E S W
  const CLOSE_TILES = 6, CORPSE_TIME = 8, LUNGE_TIME = 0.55, LUNGE_CD = 2.8, LUNGE_MULT = 1.75, REACH = 70;
  const NOMOD = {zPace: 1, zRun: 0}, SPRINTER_SHARE = 0.22, SPRINT_MULT = 0.9, STAMINA_DRAIN = 0.34, STAMINA_REGEN = 0.17;
  const LAG_STEPS = 11, LAG_DT = 0.05, STUMBLE_RATE = 0.012;
  const FACE_ANG = [Math.PI / 2, Math.PI, 0, -Math.PI / 2];   // down, left, right, up
  const DENSITY_COST = 0.18, CLOT_COST = 0.9, REROUTE_TIME = [3, 6], REROUTE_CHANCE = 0.25;

  const pick = (table) => { let r = Math.random(); for (const [v, w] of table) { if ((r -= w) <= 0) return v; } return table[table.length - 1][0]; };
  const PF = () => (typeof window !== 'undefined' ? window : globalThis).PathField;
  const wrapAngle = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

  class Horde {
    constructor(o = {}) {
      this.max = o.max || 30000;
      this.tile = o.tile || 16;
      this.radius = o.radius || 7;
      this.maxNeighbours = o.maxNeighbours || 14;
      this.lodRange = o.lodRange || 560;
      this.variants = o.variants || 1;
      this.separation = true;
      this.active = true;
      this.behaviours = true;
      this.avoidance = true;      // look-ahead steering + crowd-aware paths + clot rerouting
      this.sprinters = true;      // some zombies sprint with stamina
      this.lively = true;         // reaction delays, weaving, turning inertia, stumbles, surges (less robotic)
      this.time = 0; this.hist = [];
      this.events = [];           // [type, x, y, dirX, dirY] for effects: 'pushoff', 'brake'
      const n = this.max;
      const F32 = () => new Float32Array(n);
      this.x = F32(); this.y = F32(); this.vx = F32(); this.vy = F32();
      this.phase = F32(); this.spd = F32(); this.animT = F32(); this.slot = F32(); this.think = F32();
      this.lungeT = F32(); this.lungeCd = F32(); this.full = F32(); this.wanA = F32(); this.wanT = F32(); this.down = new Uint8Array(n); this.downCd = F32(); this.jolt = F32();      // knocked down: a ragdoll has it (game.js moves it)
      this.deadT = F32();
      this.stamina = F32(); this.slowT = F32(); this.reroute = F32(); this.callT = F32(); this.stX = F32(); this.stY = F32(); this.qf = F32();
      this.stain = new Int16Array(n).fill(-1);   // stain map slot per zombie (stains.js), -1 = clean
      this.onStainFree = null; this.onStainMove = null;
      this.react = F32(); this.wobPh = F32(); this.wobF = F32(); this.wobA = F32(); this.hX = F32(); this.hY = F32(); this.gait = F32(); this.fX = F32(); this.fY = F32();
      this.spRange = F32(); this.spStart = F32(); this.spStop = F32(); this.spRate = F32(); this.urgeT = F32();
      // gore: body parts that are gone (bit per ragdoll part), how fast it bleeds, and stump spurts left
      this.miss = new Uint8Array(n); this.bleed = F32(); this.spurt = F32();
      this.hp = F32(); this.maxHp = 100;   // health: guns take it away; at 0 the zombie dies
      this.stunT = F32(); this.stunCd = F32();   // stunned: seconds left (can't move or attack); then a short immunity
      this.sprinter = new Uint8Array(n); this.sprinting = new Uint8Array(n); this.braking = new Uint8Array(n);
      this.face = new Uint8Array(n); this.anim = new Uint8Array(n); this.role = new Uint8Array(n);
      this.arm = new Uint8Array(n); this.armShare = 0.015;                             // wears some armour somebody left behind (game.js)
      this.variant = new Uint8Array(n); this.alive = new Uint8Array(n); this.flank = new Int8Array(n); this.side = new Int8Array(n);
      this.cell = new Int32Array(n); this.order = new Int32Array(n); this.lastCol = new Int16Array(n);
      // whose side it's on (1: the zombies'). It goes for anybody on another one, other zombies included. `odd`: how many aren't on 1
      this.team = new Uint8Array(n).fill(1); this.odd = 0; this.newTeam = 1; this.zf = new Int32Array(n).fill(-1); this.zfU = new Int32Array(n); this.vsZ = new Uint8Array(n); this.teamF = new Map(); this._zb = new Int32Array(160);
      this._zp = {x: 0, y: 0, vx: 0, vy: 0, lying: false, off() { return this.lying; }, over: () => false, prey: () => false}; this._none = {x: 0, y: 0, vx: 0, vy: 0, off: () => true, over: () => true, prey: () => false};
      this.uid = new Int32Array(n); this.nextUid = 1;     // stays with a zombie for life (indexes move when others die)
      this.atk = new Uint8Array(n); this.atkT = F32(); this.atkCd = F32(); this.atkX = F32(); this.atkY = F32(); this.atkLive = new Uint8Array(n);
      this.shv = new Uint8Array(n); this.shvT = F32(); this.slamT = F32();
      // spores: gasT = how much they've breathed in, madT = seconds left of not knowing friend from foe (mad0 of them), home = the team they come back to
      this.gasT = F32(); this.madT = F32(); this.mad0 = F32(); this.madCd = F32(); this.home = new Uint8Array(n); this.onMad = null;
      this.attacks = true; this.onAttack = null;          // onAttack(i, kind, 'wind' | 'live' | 'cancel')
      this.slams = [];                                    // [uid, speed, nx, ny, how] bodies that hit a wall this step
      this.armBits = 0;                                   // (set by the game) both arms gone = no claw swipe
      this.nAtk = [0, 0, 0, 0];
      this.own = new Uint8Array(n).fill(1);               // 0: another computer does its thinking (sync.js): it's moved from outside, and in the way like any other
      // at a door: which attack (1 claws, 2 running into it), its clock, which door, the wait before the next, the way it faces
      this.dAtk = new Uint8Array(n); this.dT = F32(); this.dId = new Int16Array(n); this.dCd = F32(); this.dX = F32(); this.dY = F32();
      this.mireT = F32(); this.mireK = F32();                // wading through wire, or with a bad leg: seconds left, and how fast it still goes (0..1)
      // the special ones (0: an ordinary one, 1: the Kan Tiki, kan.js): how many times as much they take, held up over somebody's head, and how long they're roused for
      // the ones that were here before you came (nat 1) don't know where anybody is: they see (P.seen px, less from behind), hear (noise) and feel you right beside them. know: seconds it still knows. pack: who it strays about with
      this.nat = new Uint8Array(n); this.know = F32(); this.shy = F32(); this.ban = null; this.sawAt = []; this.pack = new Uint16Array(n); this.unwise = true; this.onNotice = null;
      this.kind = new Uint8Array(n); this.tough = F32().fill(1); this.aloft = F32(); this.rageT = F32(); this.orders = new Map(); /* uid -> {x, y, till}: that's where one of them has been told to stand (kan.js) */ this.kindBy = null; this.giant = null; this.beast = null; this.onKind = null; this.toughBy = new Map(); this.onFall = null; this.pace = F32().fill(1); this.ANIM_HIT = A.HIT;          // (kinds over 1: tikis.js. beast(i, dt, P, d): true while one of them is at something; onFall(i, whole): it died, true if it falls its own way; pace: how fast against an ordinary one)
      this.lowAt = () => null; this.lowMap = null;           // fences put up by people (build.js)
      this.doors = null; this.onDoorHit = null;             // (doors.js; onDoorHit(i, door, kind, dx, dy) when a blow lands on one)
      this.count = 0;
      this.frame = 0;
      this.stats = {fieldMs: 0, simMs: 0, sepChecks: 0, fullSim: 0, fieldBuilds: 0, f0Builds: 0, roles: [0, 0, 0, 0, 0], corpses: 0, rescued: 0,
        rerouting: 0, sprinting: 0, braking: 0};
      this.flankTargets = [null, null, null, null];
      this.predTarget = null;
    }

    // ------------------------------------------------------------ map + fields
    setMap(solid, mw, mh) {
      this.solid = solid; this.mw = mw; this.mh = mh;
      const c = mw * mh;
      // ways are worked out for a piece of the map round you (all of it when it's small): this many tiles across
      this.big = c > 96000; this.gw = this.big ? Math.min(mw, 320) : mw; this.gh = this.big ? Math.min(mh, 288) : mh;
      this.F = Array.from({length: 9}, () => this._field()); this.farN = 0;    // 0 player, 1-4 flank N E S W, 5 prediction, 6 crowd-avoiding, 7 where voices come from, 8 the player again, but for those far off: all the way, now and then (the others only go REACH far)
      this.calls = new Map(); this.callKey = '';
      this.density = new Uint16Array(c); this.teamF.clear(); this.fieldOf = []; this.farF = [];
      // tiles touching a wall (8 neighbours): paths keep a little clearance from them, bodies steer off them. nb: where you can step to from there
      const near = this.nearWall = new Uint8Array(c), nb = this.nb = new Uint8Array(c), no = new Uint8Array(c); for (let k = 0; k < c; k++) no[k] = this._no(solid[k]) ? 1 : 0;
      for (let ty = 0, k = 0; ty < mh; ty++) for (let tx = 0; tx < mw; tx++, k++) {
        if (no[k]) continue; const L = tx > 0, Q = tx < mw - 1, U = ty > 0, W = ty < mh - 1, r = Q && !no[k + 1], l = L && !no[k - 1], d = W && !no[k + mw], u = U && !no[k - mw], rd = Q && W && !no[k + mw + 1], ru = Q && U && !no[k - mw + 1], ld = L && W && !no[k + mw - 1], lu = L && U && !no[k - mw - 1];
        if (!(r && l && d && u && rd && ru && ld && lu)) near[k] = 1; nb[k] = (r ? 1 : 0) | (l ? 2 : 0) | (d ? 4 : 0) | (u ? 8 : 0) | (rd && r && d ? 16 : 0) | (ld && l && d ? 32 : 0) | (ru && r && u ? 64 : 0) | (lu && l && u ? 128 : 0);
      }
      // which tiles hang together (0: none, a wall). Doors count as open: they can be broken
      { const comp = this.comp = new Uint16Array(c), Q = new Int32Array(c), D8 = [1, -1, mw, -mw, mw + 1, mw - 1, -mw + 1, -mw - 1]; let n = 0; for (let k = 0; k < c; k++) { if (no[k] || comp[k]) continue; n = Math.min(65535, n + 1); let h = 0, e = 0; Q[e++] = k; comp[k] = n; while (h < e) { const a = Q[h++], b = nb[a]; for (let j = 0; j < 8; j++) if (b >> j & 1) { const q = a + D8[j]; if (!comp[q]) { comp[q] = n; Q[e++] = q; } } } } }
      // around doors: where a zombie has to look out for one, and what a step onto a door's tile costs on top (a little, while it's shut)
      this.doorNear = new Uint8Array(c); this.extra = new Float32Array(c); this.doorTiles = new Map(); this.lowMap = new Uint8Array(c); this._mapping = true; if (this.wet) for (let k = 0; k < c; k++) if (this.wet[k]) this.extra[k] = 1.3;          // (wading takes longer than walking round by the bridge, if that isn't far)
      for (const d of this.doors ? this.doors.doors : []) this.link(d, true); this._mapping = false;
      this.cellStart = new Int32Array(c); this.cellEnd = new Int32Array(c); this.used = new Int32Array(this.max + 1); this.nUsed = 0;
      if (this._w) this._tellMap(); this._gen0 = this._gen || 0;
      this.count = 0;
    }
    _field() { const n = this.gw * this.gh; return {dist: new Float32Array(n).fill(Infinity), fx: new Float32Array(n), fy: new Float32Array(n), W: {ox: 0, oy: 0, gw: this.gw, gh: this.gh}, key: '', t: 0, alias: false}; }
    /** where in a field a tile is; -1: not in the piece it covers */
    _in(F, tx, ty) { const W = F.W; tx -= W.ox; ty -= W.oy; return tx < 0 || ty < 0 || tx >= W.gw || ty >= W.gh ? -1 : ty * W.gw + tx; }
    /** how far from a tile it is to where the field leads (Infinity: no way, or too far off to know) */
    distAt(F, tx, ty) { const c = this._in(F, tx, ty); return c < 0 ? Infinity : F.dist[c]; }
    /** something to break through has gone up on a tile, or come down again: a door, a fence, a chest (tiles: the ones it stands on) */
    link(d, on, tiles) {
      const mw = this.mw, S = tiles || [d.ty * mw + d.tx];
      if (d.free && on) { /* bodies go round it, or lean on it: the way there costs the same */ } else if (on) { this.doorTiles.set(d.id, S); this.doorCost(d); } else { this._cost(this.doorTiles.get(d.id) || [], 0); this.doorTiles.delete(d.id); }
      for (const dc of S) for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) { const a = dc + oy * mw + ox; if (a >= 0 && a < this.doorNear.length) this.doorNear[a] = on ? Math.min(250, this.doorNear[a] + 1) : Math.max(0, this.doorNear[a] - 1); }
      if (d.low) this.lowMap[S[0]] = on ? 1 : 0;
    }
    /** furniture that stood on these tiles is gone: the ways go through there from now on (S: tiles, already free in `solid`) */
    opened(S) {
      if (!S.length || !this.nb) return; const mw = this.mw, mh = this.mh, nb = this.nb, near = this.nearWall, comp = this.comp, D8 = [1, -1, mw, -mw, mw + 1, mw - 1, -mw + 1, -mw - 1], no = (x, y) => x < 0 || y < 0 || x >= mw || y >= mh || this._no(this.solid[y * mw + x]), seen = new Set();
      for (const c of S) { const X = c % mw, Y = (c / mw) | 0; for (let y = Y - 1; y <= Y + 1; y++) for (let x = X - 1; x <= X + 1; x++) { if (x < 0 || y < 0 || x >= mw || y >= mh) continue; const k = y * mw + x; if (seen.has(k)) continue; seen.add(k); if (no(x, y)) { nb[k] = 0; continue; }
        const r = !no(x + 1, y), l = !no(x - 1, y), d = !no(x, y + 1), u = !no(x, y - 1), rd = !no(x + 1, y + 1), ru = !no(x + 1, y - 1), ld = !no(x - 1, y + 1), lu = !no(x - 1, y - 1); near[k] = r && l && d && u && rd && ru && ld && lu ? 0 : 1; nb[k] = (r ? 1 : 0) | (l ? 2 : 0) | (d ? 4 : 0) | (u ? 8 : 0) | (rd && r && d ? 16 : 0) | (ld && l && d ? 32 : 0) | (ru && r && u ? 64 : 0) | (lu && l && u ? 128 : 0); } }
      for (const c of S) { const A = new Set(); for (let j = 0; j < 8; j++) if (nb[c] >> j & 1) { const v = comp[c + D8[j]]; if (v) A.add(v); } const [a, ...rest] = A; if (a === undefined) { comp[c] = 65535; continue; } comp[c] = a; if (rest.length) for (let k = 0; k < comp.length; k++) if (rest.includes(comp[k])) comp[k] = a; }
      this._wide = true; for (const f of this.F) if (f.key) f.key += '*';
    }
    _cost(S, x) { const L = []; for (const c of S) { this.extra[c] = x; L.push([c, x]); } if (this._mapping) return; if (this._w && this._wOn !== undefined && L.length) this._w.postMessage({extra: L}); for (const f of this.F) if (f.key) f.key += '*'; }
    /** no way from there to anybody it's after */
    _pocket(tx, ty) { const F = this.F[0]; if (!F.key || !this.comp) return false; const v = this.comp[ty * this.mw + tx]; for (const q of F.key.replace(/\*/g, '').split(';')) { const [x, y] = q.split(',').map(Number); if (this.comp[y * this.mw + x] === v) return false; } return true; }
    get dist() { return this.F[0].dist; }
    get fx() { return this.F[0].fx; }
    get fy() { return this.F[0].fy; }

    isSolid(tx, ty) { return tx < 0 || ty < 0 || tx >= this.mw || ty >= this.mh || this._no(this.solid[ty * this.mw + tx]); }
    /** walls and windows are never a way through; a door is, shut or not */
    _no(v) { return v === 1 || v === 2 || v === 5; }
    /** what a body can't walk through right now */
    _hard(tx, ty) { return tx < 0 || ty < 0 || tx >= this.mw || ty >= this.mh || this.solid[ty * this.mw + tx] !== 0 || this.lowMap !== null && this.lowMap[ty * this.mw + tx] !== 0; }
    /** a shut door is still a way in, just a tiny bit less attractive than an open one, and a locked one a bit less again */
    doorCost(d) { this._cost(this.doorTiles.get(d.id) || [], d.cost !== undefined ? d.cost : d.shut ? d.planks ? 6 : d.locked ? 2.5 : 0.7 : 0); }

    // ---- the paths are worked out on another processor core when there is one to be had (pathfield.js as a worker). The zombies go on using the
    //      last finished one meanwhile: a frame or two old, which nobody can tell. Without a worker it's done here, as before
    _worker() {
      if (this._w !== undefined) return this._w; this._w = null; const G = typeof window !== 'undefined' ? window : globalThis; if (!G.Worker || !G.PathField) return null;
      const go = url => {
        const w = new G.Worker(url); w.onerror = e => { if (e && e.preventDefault) e.preventDefault(); if (this._w === w) { this._w = null; this._wOn = false; for (const f of this.F || []) { f.busy = false; f.key = ''; } } };
        w.onmessage = e => this._done(e.data); return w;
      };
      try { this._w = go(this.workerUrl || 'pathfield.js'); } catch (e) { this._w = null; } if (this._w && this.nb) this._tellMap(); return this._w;
    }
    _tellMap() { this._gen = (this._gen || 0) + 1; if (this._gen0 === undefined) this._gen0 = this._gen; this._wOn = false; const w = this._w; if (w) w.postMessage({gen: this._gen, map: {mw: this.mw, nb: this.nb, near: this.nearWall, extra: this.extra, comp: this.comp}}); }
    _done(q) {
      if (q.ready !== undefined) { if (q.ready === this._gen) this._wOn = true; return; } if (!(q.gen >= this._gen0)) return;          /* (another map's) */ const f = this.F[q.job]; if (!f) return; f.busy = false;         /* (what was asked for just before some furniture went to pieces is still good. It used to be thrown away, and that way was never asked for again: the zombies stood about where you had been) */
      if (!q.ok) { f.key = ''; return; }
      f.spare = {dist: f.dist, fx: f.fx, fy: f.fy, density: q.density}; f.dist = q.dist; f.fx = q.fx; f.fy = q.fy; f.W = q.W; this.stats.fieldMs = q.ms; this.stats.fieldBuilds++; this.stats.away = (this.stats.away || 0) + 1;
    }
    /** Paths to those tiles from everywhere. `avoid` makes tiles near a point expensive (for wide flanking), `crowdCost` crowded ones */
    buildField(F, tiles, avoid, crowdCost = 0, reach = REACH) {
      const T = tiles.filter(([tx, ty]) => !this.isSolid(tx, ty)), W = this._piece(), mw = this.mw, n = F.dist.length; const crowd = D => { if (!this.big) D.set(this.density); else for (let y = 0; y < W.gh; y++) D.set(this.density.subarray((y + W.oy) * mw + W.ox, (y + W.oy) * mw + W.ox + W.gw), y * W.gw); return D; };
      if (!this._priming && this._worker() && this._wOn) {
        const S = F.spare || {dist: new Float32Array(n), fx: new Float32Array(n), fy: new Float32Array(n), density: new Uint16Array(n)}; F.spare = null; crowd(S.density); F.busy = true;
        this._w.postMessage({job: this.F.indexOf(F), gen: this._gen, W, tiles: T, avoid: avoid || null, crowd: crowdCost, reach, density: S.density, dist: S.dist, fx: S.fx, fy: S.fy}, [S.density.buffer, S.dist.buffer, S.fx.buffer, S.fy.buffer]); return;
      }
      const t0 = performance.now(); F.W = W; PF().solve({mw, nb: this.nb, near: this.nearWall, extra: this.extra}, W, T, avoid, crowdCost, crowdCost ? crowd(this._dw && this._dw.length === n ? this._dw : this._dw = new Uint16Array(n)) : null, F.dist, F.fx, F.fy); this.stats.fieldMs = performance.now() - t0; this.stats.fieldBuilds++;
    }
    /** the piece of the map round the player, in steps of 16 tiles */
    _piece() { const {mw, mh, gw, gh} = this, at = (p, g, m) => Math.max(0, Math.min(m - g, Math.round((p - g / 2) / 16) * 16)); return {ox: this.big ? at(this.midX, gw, mw) : 0, oy: this.big ? at(this.midY, gh, mh) : 0, gw, gh}; }

    /** where somebody can be got at: the tile he's on. People can stand with their feet on the edge of a tile that a table or a crate takes up; no way leads onto that one, and he'd be lost to
     *  them, so then it's the free tile he's nearest to. Leaves the spot on him too (gx, gy): that's where eyes and claws go */
    _spot(q) {
      const T = this.tile; let tx = (q.x / T) | 0, ty = (q.y / T) | 0; q.gx = q.x; q.gy = q.y; if (this.isSolid(tx, ty)) {
        let bd = 1e9, X = tx, Y = ty; for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) { const x = tx + ox, y = ty + oy; if (this.isSolid(x, y)) continue; const ex = q.x - Math.max(x * T + 1, Math.min(x * T + T - 1, q.x)), ey = q.y - Math.max(y * T + 1, Math.min(y * T + T - 1, q.y)), d = ex * ex + ey * ey; if (d < bd) { bd = d; X = x; Y = y; q.gx = q.x - ex; q.gy = q.y - ey; } }
        tx = X; ty = Y;
      } return [tx, ty];
    }
    /** somebody else is a long way off, beyond the piece of the map the ways are worked out for (others on a server): a piece of its own for him and whoever is near him. fieldOf: which one leads to whom */
    _afar(all, players) {
      const T = this.tile, W = this._piece(), L = players.filter(q => { const x = q.x / T - W.ox, y = q.y / T - W.oy; return x < 24 && W.ox > 0 || y < 24 && W.oy > 0 || x > W.gw - 24 && W.ox + W.gw < this.mw || y > W.gh - 24 && W.oy + W.gh < this.mh; }), G = []; this.fieldOf.length = 0; if (!L.length) return;
      for (const q of L) { let g = G.find(o => Math.abs(o[0].x - q.x) < 100 * T && Math.abs(o[0].y - q.y) < 100 * T); if (!g) { if (G.length >= 5) continue; G.push(g = []); } g.push(q); }
      let built = false; G.forEach((g, k) => { let n = this.farF[k]; if (n === undefined) n = this.farF[k] = this.F.push(this._field()) - 1; const f = this.F[n]; for (const q of g) this.fieldOf[all.indexOf(q)] = n; if (built || f.busy || f.t > 0) return; const S = g.map(q => this._spot(q)), key = S.join(';'); if (f.key === key && f.t > -0.6) return;
        const x = this.midX, y = this.midY; this.midX = (g[0].x / T) | 0; this.midY = (g[0].y / T) | 0; this.buildField(f, S, null, this.avoidance ? DENSITY_COST : 0, 110); this.midX = x; this.midY = y; f.key = key; f.t = 0.2; built = true; });
    }
    /** Compute each field's target and rebuild the stale ones (player field first, one per frame so no frame pays for several). */
    _updateFields(players, dt) {
      const T = this.tile, F = this.F; for (const f of F) f.t -= dt; if (players.length) { this.midX = (players[0].x / T) | 0; this.midY = (players[0].y / T) | 0; }
      if (this.odd) this._teamFields(players);
      const all = players; players = all.filter(q => q.team !== 1); { const up = players.filter(q => !(q.over && q.over())); this.someUp = up.length > 0; if (up.length) players = up; }          /* (the ways lead to the living. A body is something to stop at if it's in sight) */ this._lead = players.length ? all.indexOf(players[0]) : -2; if (this.odd) this._beasts(1, players); if (!players.length) return; const p = players[0];
      const ptx = (p.x / T) | 0, pty = (p.y / T) | 0;
      if (this.big && all.length > 1) this._afar(all, players); else if (this.fieldOf.length) this.fieldOf.length = 0; const goals = players.map(q => this._spot(q)), key0 = goals.join(';');
      let builds = 0;
      const crowdy = this.avoidance && this.count > 0;
      if (!F[0].busy && (F[0].key !== key0 || (crowdy && F[0].t < -0.5)) && (F[0].t <= 0 || !F[0].key)) {
        this.buildField(F[0], goals, null, crowdy ? DENSITY_COST : 0);
        F[0].key = key0; F[0].t = 0.1; builds++; this.stats.f0Builds++;
      }
      { const f = F[8]; if (this._wOn && this.farN > 0 && !f.busy && f.t <= 0) { this.buildField(f, goals, null, 0, 0); f.key = key0; f.t = 2.5; } }
      // alternative-path field for zombies stuck in a clot: crowds are very expensive here
      if (crowdy && (builds < 1 || this._wOn) && !F[6].busy && F[6].t <= 0 && this.stats.rerouting > 0) {
        this.buildField(F[6], goals, null, CLOT_COST);
        F[6].key = key0; F[6].t = 0.5; builds++;
      }
      if (this.calls.size) {                                           // the way to whoever is talking
        for (const [k, c] of this.calls) if (c.till < this.time) this.calls.delete(k); const L = [...this.calls.values()].map(c => [(c.x / T) | 0, (c.y / T) | 0]), key = L.join(';'), f = F[7];
        if (!L.length) f.key = ''; else if (f.key !== key && !f.busy && f.t <= 0 && (builds < 1 || this._wOn)) { this.buildField(f, L, null, crowdy ? DENSITY_COST : 0); f.key = key; f.t = 0.3; builds++; }
      }
      if (!this.behaviours) return;
      // flank points: up to 9 tiles out from the player in N/E/S/W, stopping at walls
      for (let k = 0; k < 4; k++) {
        let bx = ptx, by = pty;
        for (let s = 1; s <= 9; s++) {
          const x = ptx + FLANK_DIRS[k][0] * s, y = pty + FLANK_DIRS[k][1] * s;
          if (this.isSolid(x, y) || this.distAt(F[0], x, y) === Infinity) break;
          bx = x; by = y;
        }
        this.flankTargets[k] = [bx, by];
      }
      // predicted point: ~1.1 s ahead along the player's velocity, stopping at walls
      let qx = p.x, qy = p.y;
      const sp = Math.hypot(p.vx || 0, p.vy || 0);
      if (sp > 10) {
        const steps = Math.min(40, Math.ceil(sp * 1.1 / 6));
        for (let s = 0; s < steps; s++) {
          const nx = qx + p.vx / sp * 6, ny = qy + p.vy / sp * 6;
          if (this.isSolid((nx / T) | 0, (ny / T) | 0)) break;
          qx = nx; qy = ny;
        }
      }
      this.predTarget = [(qx / T) | 0, (qy / T) | 0];
      const avoid = {x: ptx, y: pty, r: 6, cost: 5};
      const jobs = [];
      for (let k = 0; k < 4; k++) jobs.push([1 + k, this.flankTargets[k], avoid]);
      jobs.push([5, this.predTarget, null]);
      for (const [fi, tgt, av] of jobs) {
        if (builds >= (this._priming ? 9 : this._wOn ? 3 : 1)) break;
        const f = F[fi], key = tgt[0] + ',' + tgt[1] + '|' + ptx + ',' + pty;
        if (fi === 5 && tgt[0] === ptx && tgt[1] === pty) { f.alias = true; continue; }
        if (f.busy || f.key === key || f.t > 0) continue;
        f.alias = false;
        this.buildField(f, [tgt], av);
        f.key = key; f.t = 0.3; builds++;
      }
    }

    /** where the zombies of other teams than this one are (some of them: enough to find the nearest crowd) */
    _beasts(team, out) { const st = Math.max(1, Math.ceil(this.count / 400)); let left = 60; for (let i = this.frame % st; i < this.count && left > 0; i += st) if (this.alive[i] && this.team[i] !== team) { out.push({x: this.x[i], y: this.y[i], vx: 0, vy: 0}); left--; } }
    /** a field each for the teams that zombies other than the usual ones are on: the way to whoever isn't on it */
    _teamFields(players) {
      const T = this.tile; const seen = new Set(); for (let i = 0; i < this.count; i++) if (this.alive[i] && this.team[i] !== 1) seen.add(this.team[i]);
      for (const t of seen) {
        let k = this.teamF.get(t); if (k === undefined) { if (this.F.length >= 15) continue; k = this.F.push(this._field()) - 1; this.teamF.set(t, k); }
        const f = this.F[k]; if (f.busy || f.t > 0) continue; const L = players.filter(q => q.team !== t); this._beasts(t, L); const S = L.map(q => this._spot(q)), key = S.join(';'); f.t = 0.25; if (f.key === key) continue;
        if (!S.length) f.dist.fill(Infinity); else this.buildField(f, S, null, this.avoidance ? DENSITY_COST : 0); f.key = key; if (!this._priming) return;                       // (one a frame)
      }
    }
    /** spores have got to it: for `secs` it goes for whatever is nearest, its own kind too. stun: how long it stands there choking first */
    infect(i, secs, stun = 0) {
      if (this.kind[i]) return false;
      if (!this.alive[i] || !(secs > 0)) return false; const fresh = this.team[i] !== MAD; if (fresh) { this.home[i] = this.team[i]; this.team[i] = MAD; this.odd++; this.mad0[i] = 0; this.zf[i] = -1; if (this.atk[i]) this._dropAttack(i); }
      this.madT[i] = Math.max(this.madT[i], secs); this.mad0[i] = Math.max(this.mad0[i], secs); if (stun > 0) this.stun(i, stun); if (fresh && this.onMad) this.onMad(i, true); return fresh;
    }
    /** it wears off: back to its own side, and for a while it can't catch it from another one */
    _sober(i) { this.madT[i] = 0; if (this.team[i] === MAD) this.team[i] = this.home[i]; this.madCd[i] = 9; this.zf[i] = -1; if (this.atk[i]) this._dropAttack(i); if (this.onMad) this.onMad(i, false); }
    /** the nearest zombie of another team, close by: looked for every few frames, remembered in between. -1: none */
    _rival(i) {
      let j = this.zf[i]; const X = this.x[i], Y = this.y[i]; if (j >= 0 && !(j < this.count && this.alive[j] && this.uid[j] === this.zfU[i] && (this.team[j] !== this.team[i] || this.team[i] === MAD) && Math.hypot(this.x[j] - X, this.y[j] - Y) < 150)) j = this.zf[i] = -1;
      if ((i + this.frame) & (j >= 0 ? 31 : 7)) return j; const n = this.query(X - 110, Y - 110, X + 110, Y + 110, this._zb); let bd = 1e9;
      for (let k = 0; k < n; k++) { const q = this._zb[k]; if (!this.alive[q] || q === i || this.team[q] === this.team[i] && this.team[i] !== MAD) continue; const d = Math.hypot(this.x[q] - X, this.y[q] - Y) + (this.down[q] ? 50 : 0) + (this.team[q] === MAD && this.team[i] === MAD ? 30 : 0); if (d < bd && d < (this.team[q] === MAD && this.team[i] !== MAD ? 46 : 160)) { bd = d; j = q; } } this.zf[i] = j;   /* (the others only mind a spored one when it's right on top of them) */ if (j >= 0) this.zfU[i] = this.uid[j]; return j;
    }
    /** somebody is talking at (x, y), to be heard r px away: the ones in earshot go and see, even if somebody else is nearer. id: whose
     *  voice (or radio) it is. How many turned */
    call(id, x, y, r) {
      const c = this.calls.get(id) || {}; c.x = x; c.y = y; c.till = this.time + 5; this.calls.set(id, c); const n = this.count ? this.query(x - r, y - r, x + r, y + r, this._cb || (this._cb = new Int32Array(this.x.length))) : 0; let m = 0;
      for (let q = 0; q < n; q++) { const i = this._cb[q]; if (!this.alive[i] || this.team[i] !== 1 || Math.hypot(this.x[i] - x, this.y[i] - y) > r) continue; if (this.callT[i] <= 0) m++; this.callT[i] = 4 + (this.uid[i] % 7) * 0.3; } return m;
    }
    /** a noise at (x, y), to be heard r px away: those that don't know where anybody is go and see what it was. The further off, the fewer. id: whose */
    noise(id, x, y, r, secs = 14) {
      if (!this.count || !this.unwise || !(r > 0)) return 0; if (global.Mods) r *= global.Mods.v.hear; const n = this.query(x - r, y - r, x + r, y + r, this._cb || (this._cb = new Int32Array(this.x.length))); let m = 0;
      for (let q = 0; q < n; q++) { const i = this._cb[q]; if (!this.nat[i] || this.know[i] > 0 || !this.alive[i] || !this.own[i] || this.down[i] || this.team[i] !== 1) continue; const d = Math.hypot(this.x[i] - x, this.y[i] - y); if (d > r || d > r * 0.5 && Math.random() < (d / r - 0.5) * 1.6) continue; this.callT[i] = Math.max(this.callT[i], secs * (0.7 + 0.6 * Math.random())); m++; }
      if (m) { const c = this.calls.get(id) || {x: -1e9, y: 0}; if (Math.hypot(c.x - x, c.y - y) > 40) { c.x = x; c.y = y; } c.till = this.time + secs; this.calls.set(id, c); } return m;
    }
    /** now it knows: it saw you, or you hurt it. Those right beside it mostly get it too */
    notice(i, secs = 8 + Math.random() * 7, quiet = false) {
      if (!this.nat[i]) return; const fresh = this.know[i] <= 0; this.know[i] = Math.max(this.know[i], secs); this.callT[i] = 0; if (!fresh || quiet) return; if (this.onNotice) this.onNotice(i);
      const n = this.query(this.x[i] - 80, this.y[i] - 80, this.x[i] + 80, this.y[i] + 80, this._nb || (this._nb = new Int32Array(this.x.length))); for (let q = 0; q < n; q++) { const j = this._nb[q]; if (j !== i && this.nat[j] && this.know[j] <= 0 && this.alive[j] && this.own[j] && Math.random() < 0.6 && this._sees(this.x[i], this.y[i], this.x[j], this.y[j])) this.notice(j, 4 + Math.random() * 4, true); }
    }
    /** what it makes out from where it stands, three times a second: anybody near enough, in front of it (behind it: only close by), with nothing in between */
    _look(i, players, gone) {
      const MV = global.Mods ? global.Mods.v.see : 1, X = this.x[i], Y = this.y[i], awake = this.know[i] > 0, f = Math.hypot(this.fX[i], this.fY[i]) || 1;
      for (let k = 0; k < players.length; k++) {
        const Q = players[k]; if (Q.team === this.team[i] || gone[k] || Q.off && Q.off()) continue; const dx = Q.x - X, dy = Q.y - Y, d = Math.hypot(dx, dy); let r = (Q.seen === undefined ? 240 : Q.seen) * MV; if (d > 34 && !awake && (dx * this.fX[i] + dy * this.fY[i]) / (d * f || 1) < 0.2) r *= 0.3; else if (awake) r *= 1.25; if (d > Math.max(34, r)) continue;
        if (!awake && d > 60 && Math.random() > 1.25 - d / r) continue; if (this._sees(X, Y, Q.gx === undefined ? Q.x : Q.gx, Q.gy === undefined ? Q.y : Q.gy)) { this.sawAt[k] = [Q.x, Q.y]; this.notice(i); return; }
      }
    }
    /** nobody there yet: keep the main way fresh, on the other core only */
/** the other core hears of it once in a while, not for every single chair */
    tellOpened(dt) { if (!this._wide || (this._wideT = (this._wideT || 0) - dt) > 0) return; this._wide = false; this._wideT = 0.6; if (this._w) { const on = this._wOn; this._tellMap(); this._wOn = on; } }          // (it does one thing after the other: what's asked from now on goes by the new map)
    warm(players) { if (!players.length || !this._worker() || !this._wOn) return; const B = this.behaviours; this.behaviours = false; this._updateFields(players, 0.4); this.behaviours = B; }
    /** Build the fields right away (call after setMap, before spawning). */
    prime(players) { for (const f of this.F) { f.key = ''; f.t = 0; } this._priming = true; this._updateFields(players, 0); this._priming = false; this._rebuildHash(); }

    flowAt(F, x, y, out) {
      const T = this.tile, dist = F.dist;
      const gx = x / T - 0.5, gy = y / T - 0.5, x0 = Math.floor(gx), y0 = Math.floor(gy), ax = gx - x0, ay = gy - y0;
      let sx = 0, sy = 0, sw = 0;
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
        const cx = x0 + i, cy = y0 + j;
        const c = this._in(F, cx, cy); if (c < 0 || dist[c] === Infinity) continue;                      // (walls are never reached: Infinity too)
        const w = (i ? ax : 1 - ax) * (j ? ay : 1 - ay);
        sx += F.fx[c] * w; sy += F.fy[c] * w; sw += w;
      }
      const l = Math.hypot(sx, sy);
      if (sw === 0 || l < 1e-4) { const c = this._in(F, (x / T) | 0, (y / T) | 0); out[0] = F.fx[c] || 0; out[1] = F.fy[c] || 0; return; }
      out[0] = sx / l; out[1] = sy / l;
    }

    /** Next to walls: walk the path a few tiles ahead and head straight for the farthest tile centre that can be
     *  reached in a straight line with room for the body. Rounds corners smoothly instead of zig-zagging along
     *  the tile grid or rubbing the corner. Returns false if nothing ahead is visible (use the plain flow). */
    _losDir(F, x, y, out) {
      const T = this.tile;
      let tx = (x / T) | 0, ty = (y / T) | 0;
      const path = this._los || (this._los = new Int32Array(10));
      let n = 0;
      for (let k = 0; k < 5; k++) {
        const c = this._in(F, tx, ty), fx = F.fx[c], fy = F.fy[c];
        if (!fx && !fy) break;
        tx += fx > 0.3 ? 1 : fx < -0.3 ? -1 : 0; ty += fy > 0.3 ? 1 : fy < -0.3 ? -1 : 0;
        path[n * 2] = tx; path[n * 2 + 1] = ty; n++;
      }
      for (let k = n - 1; k >= 0; k--) {
        const gx = path[k * 2] * T + T / 2, gy = path[k * 2 + 1] * T + T / 2;
        if (k === 0 || this._clear(x, y, gx, gy)) {
          const dx = gx - x, dy = gy - y, l = Math.hypot(dx, dy);
          if (l < 2) return false;
          out[0] = dx / l; out[1] = dy / l; return true;
        }
      }
      return false;
    }
    /** no wall on the straight line between two points (thinner than _clear: you may be standing right against a wall) */
    _sees(x0, y0, x1, y1) {
      const T = this.tile, n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 4);
      for (let k = 1; k < n; k++) if (this.isSolid(Math.floor((x0 + (x1 - x0) * k / n) / T), Math.floor((y0 + (y1 - y0) * k / n) / T))) return false;
      return !(this.doors && this.doors.blocks(x0, y0, x1, y1));
    }
    /** can a body walk the straight line (x0, y0) -> (x1, y1) without touching a wall? */
    _clear(x0, y0, x1, y1) {
      const T = this.tile, hw = this.radius * 0.8, hh = 4.2 * 0.8, len = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(len / 4);
      for (let k = 1; k <= n; k++) {
        const t = k / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
        const ax = Math.floor((x - hw) / T), bx = Math.floor((x + hw) / T), ay = Math.floor((y - hh) / T), by = Math.floor((y + hh) / T);
        for (let yy = ay; yy <= by; yy++) for (let xx = ax; xx <= bx; xx++) if (this._hard(xx, yy)) return false;
      }
      return true;
    }

    // ------------------------------------------------------------ agents
    clear() { if (this.onStainFree) for (let i = 0; i < this.count; i++) if (this.stain[i] >= 0) this.onStainFree(this.stain[i]); this.stain.fill(-1); this.count = 0; }

    spawn(n, ax = -1e9, ay = -1e9, minDist = 0) {
      const T = this.tile;
      let tries = 0;
      while (n > 0 && this.count < this.max && tries < n * 60) {
        tries++;
        const tx = 1 + Math.floor(Math.random() * (this.mw - 2)), ty = 1 + Math.floor(Math.random() * (this.mh - 2));
        if (this.isSolid(tx, ty) || this.wet && this.wet[ty * this.mw + tx]) continue;
        if (this._pocket(tx, ty)) continue;          // walled-off pockets
        const x = tx * T + T / 2 + (Math.random() - .5), y = ty * T + T / 2 + (Math.random() - .5);   // tile centre: clear of walls
        if ((x - ax) ** 2 + (y - ay) ** 2 < minDist * minDist) continue;
        this._init(this.count++, x, y);
        n--;
      }
    }

    /** can a zombie stand here: a free tile, with free tiles round it, that connects to the player */
    canStand(x, y) {
      const T = this.tile, tx = Math.floor(x / T), ty = Math.floor(y / T); if (this.wet && this.wet[ty * this.mw + tx]) return false;
      if (tx < 1 || ty < 1 || tx >= this.mw - 1 || ty >= this.mh - 1) return false;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) if (this.isSolid(tx + ox, ty + oy)) return false;
      return !this._pocket(tx, ty);
    }

    /** one zombie, right here (at the centre of this tile). Returns its index, or -1 */
    spawnAt(x, y) {
      if (this.count >= this.max) return -1;
      const T = this.tile, tx = Math.floor(x / T), ty = Math.floor(y / T);
      const i = this.count++;
      this._init(i, tx * T + T / 2 + (Math.random() - .5), ty * T + T / 2 + (Math.random() - .5));
      return i;
    }

    _init(i, x, y) {
      {
        this.x[i] = x; this.y[i] = y; this.vx[i] = 0; this.vy[i] = 0; this.nat[i] = 0; this.know[i] = 0; this.pack[i] = 0;
        this.phase[i] = Math.random() * 4; this.spd[i] = pick(SPEED_MODS); this.face[i] = 0;
        this.anim[i] = A.IDLE; this.animT[i] = 0; this.alive[i] = 1; this.deadT[i] = 0; this.lastCol[i] = -1;
        let r = Math.random(), role = 0; for (let k = 0; k < ROLE_MIX.length; k++) { if ((r -= ROLE_MIX[k]) <= 0) { role = k; break; } }
        this.role[i] = role; this.slot[i] = Math.random() * Math.PI * 2; this.side[i] = Math.random() < .5 ? -1 : 1;
        this.flank[i] = -1; this.think[i] = Math.random(); this.lungeT[i] = 0; this.full[i] = 0; this.wanT[i] = 0; this.down[i] = 0; this.downCd[i] = 0; this.jolt[i] = 0; this.lungeCd[i] = Math.random() * LUNGE_CD;
        this.arm[i] = Math.random() < this.armShare ? 1 : 0; this.variant[i] = Math.floor(Math.random() * this.variants);
        this.sprinter[i] = Math.random() < SPRINTER_SHARE ? 1 : 0; this.sprinting[i] = 0; this.stamina[i] = Math.random();
        this.spRange[i] = 180 + Math.random() * 340; this.spStart[i] = 0.45 + Math.random() * 0.5; this.spStop[i] = 0.1;
        this.spRate[i] = 0.7 + Math.random() * 0.6; this.urgeT[i] = Math.random() * 2;
        this.braking[i] = 0; this.slowT[i] = 0; this.reroute[i] = 0; this.callT[i] = 0; this.stX[i] = 0; this.stY[i] = 0; this.qf[i] = 1; this.stain[i] = -1; this.miss[i] = 0; this.bleed[i] = 0; this.spurt[i] = 0; this.hp[i] = this.maxHp; this.stunT[i] = 0; this.stunCd[i] = 0;
        this.team[i] = this.newTeam; this.gasT[i] = this.madT[i] = this.mad0[i] = this.madCd[i] = 0; this.zf[i] = -1; this.vsZ[i] = 0; if (this.newTeam !== 1) this.odd++; this.uid[i] = this.nextUid++; this.dAtk[i] = 0; this.dCd[i] = Math.random() * 0.5; this.atk[i] = 0; this.atkT[i] = 0; this.atkLive[i] = 0; this.atkCd[i] = 0.3 + Math.random() * 0.9; this.shv[i] = 0; this.shvT[i] = 0; this.slamT[i] = 0; this.mireT[i] = 0; this.kind[i] = 0; this.tough[i] = 1; this.aloft[i] = 0; this.rageT[i] = 0;
        // personality: how late it reacts to you (chasers don't wait), how it weaves, how fast it turns, its stride
        this.react[i] = role === ROLE.CHASER ? 0 : 0.08 + Math.random() * 0.32;
        this.wobPh[i] = Math.random() * Math.PI * 2; this.wobF[i] = 1.1 + Math.random() * 1.8; this.wobA[i] = 0.1 + Math.random() * 0.26;
        { const a = Math.random() * Math.PI * 2; this.hX[i] = Math.cos(a); this.hY[i] = Math.sin(a); } this.fX[i] = 0; this.fY[i] = 1; this.gait[i] = 0.86 + Math.random() * 0.28;
        this.own[i] = 1; this.nature(i);
      }
    }
    /** what kind of one it is, for good: comes from its number, so it's the same one on every computer */
    nature(i) {
      let s = (this.uid[i] * 2654435761) >>> 0; const r = () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, pick1 = L => { let q = r(); for (const [v, w] of L) if ((q -= w) <= 0) return v; return L[L.length - 1][0]; };
      if (this.kindBy) this.kind[i] = this.kindBy.get(this.uid[i]) || 0; r(); this.spd[i] = pick1(SPEED_MODS); let q = r(), role = 0; for (let k = 0; k < ROLE_MIX.length; k++) if ((q -= ROLE_MIX[k]) <= 0) { role = k; break; }
      this.role[i] = role; this.slot[i] = r() * Math.PI * 2; this.side[i] = r() < .5 ? -1 : 1; this.sprinter[i] = r() < SPRINTER_SHARE ? 1 : 0; this.spRange[i] = 180 + r() * 340; this.spStart[i] = 0.45 + r() * 0.5; this.spRate[i] = 0.7 + r() * 0.6;
      this.react[i] = role === ROLE.CHASER ? 0 : 0.08 + r() * 0.32; this.wobPh[i] = r() * Math.PI * 2; this.wobF[i] = 1.1 + r() * 1.8; this.wobA[i] = 0.1 + r() * 0.26; this.gait[i] = 0.86 + r() * 0.28; this.pace[i] = 1; this.tough[i] = 1; if (this.kind[i] && this.onKind) { this.onKind(i, this.kind[i]); const v = this.toughBy.get(this.uid[i]); if (v) this.tough[i] = v; }
    }

    _remove(i) {            // swap-remove: keep live agents packed
      if (this.stain[i] >= 0) { if (this.onStainFree) this.onStainFree(this.stain[i]); this.stain[i] = -1; }
      const j = --this.count;
      if (i === j) return;
      this.stain[i] = this.stain[j]; this.stain[j] = -1;
      if (this.stain[i] >= 0 && this.onStainMove) this.onStainMove(this.stain[i], i);
      for (const a of [this.x, this.y, this.vx, this.vy, this.phase, this.spd, this.animT, this.slot, this.think, this.lungeT, this.lungeCd, this.deadT, this.shy,
        this.face, this.anim, this.role, this.variant, this.arm, this.alive, this.flank, this.side, this.lastCol,
        this.stamina, this.slowT, this.reroute, this.sprinter, this.sprinting, this.braking, this.stX, this.stY, this.qf,
        this.react, this.wobPh, this.wobF, this.wobA, this.hX, this.hY, this.gait, this.fX, this.fY,
        this.spRange, this.spStart, this.spStop, this.spRate, this.urgeT, this.miss, this.bleed, this.spurt, this.hp, this.stunT, this.stunCd,
        this.gasT, this.madT, this.mad0, this.madCd, this.home, this.uid, this.team, this.zf, this.zfU, this.vsZ, this.dAtk, this.dT, this.dId, this.dCd, this.dX, this.dY, this.atk, this.atkT, this.atkCd, this.atkX, this.atkY, this.atkLive, this.mireT, this.mireK, this.shv, this.shvT, this.slamT, this.full, this.wanA, this.wanT, this.down, this.downCd, this.jolt, this.own, this.callT, this.kind, this.tough, this.aloft, this.rageT, this.pace, this.nat, this.know, this.pack]) a[i] = a[j];
    }

    _rebuildHash() {
      const {count, mw, mh, tile, cellStart, cellEnd, order, cell, used, x, y} = this, dens = this.density;
      for (let k = 0; k < this.nUsed; k++) { const c = used[k]; cellStart[c] = cellEnd[c] = 0; dens[c] = 0; } let n = 0, at = 0;            // (only the tiles somebody was on: a big map costs no more than a small one)
      for (let i = 0; i < count; i++) {
        let cx = (x[i] / tile) | 0, cy = (y[i] / tile) | 0;
        if (cx < 0) cx = 0; else if (cx >= mw) cx = mw - 1;
        if (cy < 0) cy = 0; else if (cy >= mh) cy = mh - 1;
        const c = cy * mw + cx; cell[i] = c; if (!cellEnd[c]++) used[n++] = c;
        if (this.alive[i]) dens[c]++;
      }
      this.nUsed = n; for (let k = 0; k < n; k++) { const c = used[k], q = cellEnd[c]; cellStart[c] = cellEnd[c] = at; at += q; }
      for (let i = 0; i < count; i++) order[cellEnd[cell[i]]++] = i;
    }

    query(x0, y0, x1, y1, out) {
      const T = this.tile, mw = this.mw;
      const cx0 = Math.max(0, (x0 / T) | 0), cx1 = Math.min(mw - 1, (x1 / T) | 0);
      const cy0 = Math.max(0, (y0 / T) | 0), cy1 = Math.min(this.mh - 1, (y1 / T) | 0);
      let n = 0;
      for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
        const c = cy * mw + cx;
        for (let k = this.cellStart[c], e = this.cellEnd[c]; k < e && n < out.length; k++) out[n++] = this.order[k];
      }
      return n;
    }

    /** Push agent i out of any wall tile its body box overlaps (never leaves it wedged). */
    _walls(i) {
      const T = this.tile, R = this.radius, RY = R * 0.6;
      for (let it = 0; it < 3; it++) {
        let x = this.x[i], y = this.y[i], moved = false;
        const x0 = Math.floor((x - R) / T), x1 = Math.floor((x + R) / T), y0 = Math.floor((y - RY) / T), y1 = Math.floor((y + RY) / T);
        for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
          if (!this._hard(tx, ty)) continue;
          let bx0 = tx * T, by0 = ty * T, bx1 = bx0 + T, by1 = by0 + T, across = 0;
          if (!this.isSolid(tx, ty)) { const d = this.lowMap !== null && this.lowMap[ty * this.mw + tx] ? this.lowAt(tx, ty) : this.doors && this.doors.at(tx, ty); if (!d) continue; const B = this.doors.box(d); bx0 = B[0]; by0 = B[1]; bx1 = B[2]; by1 = B[3]; across = d.low && (d.across ? x < bx0 || x > bx1 : y < by0 || y > by1) ? 0 : d.across ? 2 : 1; }      // a shut door: just the panel
          const ox = Math.min(x + R - bx0, bx1 - (x - R)), oy = Math.min(y + RY - by0, by1 - (y - RY));
          if (ox <= 0 || oy <= 0) continue;
          if (across ? across === 1 : ox < oy) { x += (x < (bx0 + bx1) / 2) ? -ox : ox; this.vx[i] *= 0.3; }
          else { y += (y < (by0 + by1) / 2) ? -oy : oy; this.vy[i] *= 0.3; }
          moved = true;
        }
        this.x[i] = x; this.y[i] = y;
        if (!moved) break;
      }
      // rescue: centre ended up inside a wall tile -> nearest open tile
      const cx = (this.x[i] / T) | 0, cy = (this.y[i] / T) | 0;
      if (this.isSolid(cx, cy)) {
        for (let r = 1; r <= 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || this.isSolid(cx + dx, cy + dy)) continue;
          this.x[i] = (cx + dx) * T + T / 2; this.y[i] = (cy + dy) * T + T / 2; this.vx[i] = this.vy[i] = 0;
          this.stats.rescued++; return;
        }
      }
    }

    /** Kill zombies near (x, y). With `out`, bodies are removed and described in `out` (for ragdolls);
     *  without it they play the death animation and stay as corpses. Returns how many died. */
    kill(x, y, r, out, remove = true) {
      let n = 0;
      for (let i = this.count - 1; i >= 0; i--) {
        if (!this.alive[i]) continue;
        const d2 = (this.x[i] - x) ** 2 + (this.y[i] - 8 - y) ** 2;
        if (d2 >= r * r || this.kind[i]) continue;
        n++;
        if (out) out.push({x: this.x[i], y: this.y[i], vx: this.vx[i], vy: this.vy[i], variant: this.variant[i], face: this.face[i], miss: this.miss[i], i});
        if (out && remove) this._remove(i);
        else { this.alive[i] = 0; this.anim[i] = A.DEATH; this.animT[i] = 0; this.deadT[i] = 0; this.vx[i] *= .2; this.vy[i] *= .2; }
      }
      return n;
    }

    /** kill one zombie by index (same output as kill) */
    killOne(i, out, remove = true) {
      if (!this.alive[i]) return 0; if (this.again && !this.kind[i] && this.again(i)) return 0; this.dying = i; if (this.onDeath) this.onDeath(this.x[i], this.y[i]); if (this.onFall && this.onFall(i, out !== null && !this.torn)) { this._remove(i); return 1; }
      if (out) out.push({x: this.x[i], y: this.y[i], vx: this.vx[i], vy: this.vy[i], variant: this.kind[i] > 1 ? 100 + this.kind[i] : this.variant[i], face: this.face[i], miss: this.miss[i], i});
      if (out && remove) this._remove(i);
      else { this.alive[i] = 0; this.anim[i] = A.DEATH; this.animT[i] = 0; this.deadT[i] = 0; this.vx[i] *= .2; this.vy[i] *= .2; }
      return 1;
    }

    stagger(x, y, r, force) {
      for (let i = 0; i < this.count; i++) {
        if (!this.alive[i] || this.down[i] || this.kind[i] === 1 || this.aloft[i] > 0) continue;
        const dx = this.x[i] - x, dy = this.y[i] - 8 - y, d = Math.hypot(dx, dy);
        if (d < r && d > 0) { this._dropAttack(i); if (this.stunT[i] <= 0 && !this.shv[i]) { this.anim[i] = A.HIT; this.animT[i] = 0; } this.vx[i] = dx / d * force * (1 - d / r); this.vy[i] = dy / d * force * (1 - d / r); }
      }
    }

    /** one zombie struck by something (a thrown item): knocked back, plays its hit reaction */
    hit(i, vx, vy) {
      if (!this.alive[i] || this.kind[i] === 1 || this.aloft[i] > 0) return;
      if (this.down[i]) { if (this.onDownHit) this.onDownHit(i, vx, vy); return; }
      if (this.steady && this.atk[i]) return;                                     // (this one isn't enough to stop it: melee.js)
      this.notice(i); this._dropAttack(i);                                                       // (a hit breaks off its attack)
      if (this.stunT[i] <= 0 && !this.shv[i]) { this.anim[i] = A.HIT; this.animT[i] = 0; }      // a stunned one just gets shoved
      this.vx[i] = vx; this.vy[i] = vy;
    }

    /** stun one zombie for t seconds: it stands there dazed, can't move or attack. Hitting it again while it's
     *  stunned only tops it up a little, and once it comes round it can't be stunned again for a moment.
     *  Returns true if this started (or extended) a stun. */
    stun(i, t) {
      if (!this.alive[i] || !(t > 0) || this.kind[i] === 1) return false;
      this.notice(i); if (this.stunT[i] > 0) { const top = t * 0.6; if (top <= this.stunT[i]) return false; this.stunT[i] = top; return true; }
      if (this.stunCd[i] > 0) return false;
      this._dropAttack(i);
      this.stunT[i] = t; if (this.down[i]) return true; this.anim[i] = A.STUN; this.animT[i] = Math.random() * 0.4;
      this.lungeT[i] = 0; this.sprinting[i] = 0; this.braking[i] = 0;
      return true;
    }

    // ------------------------------------------------------------ shoves
    /** shove one zombie: whatever it was doing is over and its own speed is gone; it flies off at (vx, vy), then digs
     *  its heels in and brakes. Hitting a wall on the way slams it (see `slams`). */
    shove(i, vx, vy) {
      if (!this.alive[i] || this.kind[i] === 1 || this.aloft[i] > 0) return false;
      if (this.down[i]) { if (this.onDownHit) this.onDownHit(i, vx, vy); return false; }
      this._dropAttack(i);
      this.vx[i] = vx; this.vy[i] = vy; this.shv[i] = 1; this.shvT[i] = 0;
      this.sprinting[i] = 0; this.urgeT[i] = 1.2 + Math.random(); this.stamina[i] *= 0.5; this.lungeT[i] = 0; this.lungeCd[i] = Math.max(this.lungeCd[i], 1);
      this.braking[i] = 0; this.slowT[i] = 0; this.qf[i] = 1; this.stX[i] = this.stY[i] = 0; this.atkCd[i] = Math.max(this.atkCd[i], 0.7);
      const l = Math.hypot(vx, vy) || 1;
      this.fX[i] = this.hX[i] = -vx / l; this.fY[i] = this.hY[i] = -vy / l; this.face[i] = global.MOVE.dirOf(-vx, -vy);
      this.anim[i] = A.SHOVED; this.animT[i] = 0;
      return true;
    }
    _shoveStep(i, dt) {
      const {vx, vy, x, y} = this;
      this.shvT[i] += dt; this.animT[i] += dt;
      if (this.slamT[i] > 0) this.slamT[i] -= dt;
      let v = Math.hypot(vx[i], vy[i]); const v0 = v, ux = v ? vx[i] / v : 0, uy = v ? vy[i] / v : 0, st = this.shv[i];
      if (st === 1) { v = Math.max(0, v - 60 * dt); if (this.shvT[i] > SHOVE_AIR) { this.shv[i] = 2; this.events.push(['heels', x[i], y[i], ux, uy]); } }
      else if (st === 2) {
        v = Math.max(0, v - SHOVE_BRAKE * dt);
        if (Math.random() < dt * 32) this.events.push(['slide', x[i], y[i], ux, uy]);
        if (v < 8) { v = 0; this.shv[i] = 3; this.shvT[i] = 0; }
      } else { v = 0; if (this.shvT[i] > SHOVE_REC) { this.shv[i] = 0; this.anim[i] = this.stunT[i] > 0 ? A.STUN : A.IDLE; this.animT[i] = 0; return; } }
      vx[i] = ux * v; vy[i] = uy * v;
      if (!v) return;
      x[i] += ux * (v + v0) / 2 * dt; y[i] += uy * (v + v0) / 2 * dt;
      if (this._slammed(i, 'shove')) return;
      // into the ones behind it: they go too, a bit slower, and take some of its speed
      if (v > 66) {
        const R2 = (this.radius * 2) ** 2, cx = (x[i] / this.tile) | 0, cy = (y[i] / this.tile) | 0;
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
          const xx = cx + ox, yy = cy + oy; if (xx < 0 || yy < 0 || xx >= this.mw || yy >= this.mh) continue;
          for (let k = this.cellStart[yy * this.mw + xx], e = this.cellEnd[yy * this.mw + xx]; k < e; k++) {
            const j = this.order[k]; if (j === i || j >= this.count || !this.alive[j] || this.shv[j]) continue;
            const ex = x[j] - x[i], ey = (y[j] - y[i]) / 0.6, e2 = ex * ex + ey * ey; if (e2 > R2 || e2 < 1e-4) continue;
            const el = Math.sqrt(e2), ax = ex / el, ay = ey / el; if (ax * ux + ay * uy < 0.25) continue;
            this.shove(j, (ux * 0.75 + ax * 0.35) * v * 0.72, (uy * 0.75 + ay * 0.35) * v * 0.72);
            this.events.push(['knock', x[j], y[j], ax, ay]);
            vx[i] *= 0.7; vy[i] *= 0.7; v *= 0.7; if (v < 66) return;
          }
        }
      }
    }
    /** the part of a zombie's life that needs no thinking: shoved, slammed, dazed, knocked back. On a player's own screen, where the server does the thinking,
     *  what he does to one is played out with this at once, by exactly the rules the server goes by. False: nothing (more) of the kind */
    coast(i, dt) {
      const {vx, vy, x, y} = this; if (this.shv[i]) { this._shoveStep(i, dt); return true; }
      if (this.stunT[i] > 0) {
        this.stunT[i] -= dt; this.animT[i] += dt; const k = Math.pow(0.004, dt), d = dt * slid(0.004, dt); vx[i] *= k; vy[i] *= k; x[i] += vx[i] * d; y[i] += vy[i] * d; this._walls(i);
        if (this.stunT[i] <= 0) { this.stunT[i] = 0; this.anim[i] = A.IDLE; this.animT[i] = 0; } else if (this.slamT[i] > 0) { this.slamT[i] -= dt; this.anim[i] = A.SLAM; if (this.slamT[i] <= 0) this.animT[i] = 0; } else this.anim[i] = A.STUN; return true;
      }
      if (this.anim[i] === A.HIT) { this.animT[i] += dt; const k = Math.pow(0.03, dt); vx[i] *= k; vy[i] *= k; const v = Math.hypot(vx[i], vy[i]); if (v > 170) { vx[i] *= 170 / v; vy[i] *= 170 / v; } const d = dt * slid(0.03, dt); x[i] += vx[i] * d; y[i] += vy[i] * d; this._walls(i); if (this.animT[i] < 0.28) return true; this.anim[i] = A.IDLE; this.animT[i] = 0; }
      vx[i] = vy[i] = 0; return false;
    }
    /** walls for a body moving fast: pushes it out, and if it went in hard, that's a slam (reported in `slams`) */
    _slammed(i, how) {
      const bx = this.vx[i], by = this.vy[i];
      this._walls(i);
      const hx = Math.abs(this.vx[i]) < Math.abs(bx) * 0.6, hy = Math.abs(this.vy[i]) < Math.abs(by) * 0.6;
      const into = Math.max(hx ? Math.abs(bx) : 0, hy ? Math.abs(by) : 0);
      if (into < SLAM_SPEED) return false;
      const nx = hx ? -Math.sign(bx) : 0, ny = hy ? -Math.sign(by) : 0;
      this.slams.push([this.uid[i], into, nx, ny, how]);
      this.vx[i] = nx * 16; this.vy[i] = ny * 12;                                     // drops off the wall
      this.shv[i] = 0; this.shvT[i] = 0; this.slamT[i] = SLAM_SHOW;
      this.stunT[i] = 0; this.stunCd[i] = 0;                                          // (a wall always stuns)
      this.stun(i, 1.8 + Math.min(0.4, (into - SLAM_SPEED) / 300));                    // one and a half times what a parry does
      this.anim[i] = A.SLAM; this.animT[i] = 0;
      this.fX[i] = nx || this.fX[i]; this.fY[i] = ny || this.fY[i];
      if (nx || ny) this.face[i] = global.MOVE.dirOf(nx, ny);
      return true;
    }

    // ------------------------------------------------------------ attacks
    _startAttack(i, kind, dx, dy) {
      this.atk[i] = kind; this.atkT[i] = 0; this.atkLive[i] = 0; this.atkX[i] = dx; this.atkY[i] = dy; if (!this.vsZ[i]) this.nAtk[kind]++;
      this.sprinting[i] = 0; this.lungeT[i] = 0; this.braking[i] = 0; this.anim[i] = kind === 1 ? A.SWIPE : kind === 2 ? A.RAM : A.EAT; this.animT[i] = 0;
      if (this.onAttack) this.onAttack(i, kind, 'wind');
    }
    _dropAttack(i) {
      this.dAtk[i] = 0;
      const k = this.atk[i]; if (!k) return;
      this.atk[i] = 0; this.atkLive[i] = 0; this.atkCd[i] = ATK[k].cd[0] + Math.random() * (ATK[k].cd[1] - ATK[k].cd[0]);
      if (this.onAttack) this.onAttack(i, k, 'cancel');
    }
    _attackStep(i, dt, ddx, ddy, dd) {
      const k = this.atk[i], K = ATK[k], {vx, vy, x, y} = this;
      const t = this.atkT[i] += dt; this.animT[i] = t;
      if (k === 3) {                             // feeding: stays on the body, a bite every so often
        const g = 1 - Math.exp(-dt * 12), v = dd > 11 ? 42 : 0; vx[i] += (ddx / dd * v - vx[i]) * g; vy[i] += (ddy / dd * v - vy[i]) * g;
        x[i] += vx[i] * dt; y[i] += vy[i] * dt; this._walls(i); this.face[i] = global.MOVE.dirOf(ddx, ddy);
        if (dd > 30) { this._dropAttack(i); return; }
        if (this.preyDead && (this.full[i] += dt) > 3.5 + (i * 0.618 % 1) * 5) { this._dropAttack(i); return; }     // had enough of a dead body
        if (t >= K.bite) { this.atkT[i] = Math.random() * 0.12; if (this.onAttack) this.onAttack(i, 3, 'bite'); }
        return;
      }
      // it follows you while winding up, then it's committed: step aside late and it misses
      if (t < K.wind * (k === 1 ? 0.95 : 0.7)) {
        const s = 1 - Math.exp(-dt * 12); this.atkX[i] += (ddx / dd - this.atkX[i]) * s; this.atkY[i] += (ddy / dd - this.atkY[i]) * s;
        const l = Math.hypot(this.atkX[i], this.atkY[i]) || 1; this.atkX[i] /= l; this.atkY[i] /= l;
      }
      const ax = this.atkX[i], ay = this.atkY[i]; let tv = 0, grip = 11;
      if (t < K.wind) tv = k === 1 ? (dd > 17 ? 75 : 0) : -16;
      else if (t < K.wind + K.live) {
        if (!this.atkLive[i]) { this.atkLive[i] = 1; if (this.onAttack) this.onAttack(i, k, 'live'); if (k === 2) this.events.push(['pushoff', x[i], y[i], ax, ay]); }
        tv = k === 1 ? 150 : K.speed; grip = k === 1 ? 20 : 40;
      } else { grip = k === 1 ? 12 : 5; if (k === 2 && Math.random() < dt * 14 && Math.hypot(vx[i], vy[i]) > 40) this.events.push(['slide', x[i], y[i], ax, ay]); }
      const g = 1 - Math.exp(-dt * grip); vx[i] += (ax * tv - vx[i]) * g; vy[i] += (ay * tv - vy[i]) * g;
      x[i] += vx[i] * dt; y[i] += vy[i] * dt;
      this.face[i] = global.MOVE.dirOf(ax, ay); this.fX[i] = this.hX[i] = ax; this.fY[i] = this.hY[i] = ay;
      if (k === 2 && t >= K.wind) { if (this._slammed(i, 'ram')) return; } else this._walls(i);   // rammed the wall instead of you
      if (t >= K.wind + K.live + K.rec) { this.atk[i] = 0; this.atkLive[i] = 0; this.atkCd[i] = K.cd[0] + Math.random() * (K.cd[1] - K.cd[0]); this.anim[i] = A.IDLE; this.animT[i] = 0; }
    }

    /** a door in its way: it claws at it, or backs off a step and runs into it */
    _startDoor(i, d, dx, dy) {
      const k = Math.random() < 0.24 ? 2 : 1; this.dAtk[i] = k; this.dT[i] = 0; this.dId[i] = d.id; this.atkLive[i] = 0;
      // square on to the door, whatever the angle it came in at
      const s = this.doors.side(d, this.x[i], this.y[i]); this.dX[i] = -s * d.px; this.dY[i] = -s * d.py;
      if (d.free) { const ex = d.cx - this.x[i], ey = d.cy - this.y[i], l = Math.hypot(ex, ey) || 1; this.dX[i] = ex / l; this.dY[i] = ey / l; }
      this.sprinting[i] = 0; this.lungeT[i] = 0; this.braking[i] = 0; this.anim[i] = k === 1 ? A.SWIPE : A.RAM; this.animT[i] = 0;
    }
    _doorStep(i, dt) {
      const k = this.dAtk[i], K = ATK[k], d = this.doors.get(this.dId[i]) || (this.pieceOf ? this.pieceOf(this.dId[i]) : null), {vx, vy, x, y} = this, t = this.dT[i] += dt, ax = this.dX[i], ay = this.dY[i]; this.animT[i] = t;
      if (!d) { this.dAtk[i] = 0; return; }
      let tv = 0; if (t < K.wind) tv = k === 1 ? 30 : -26; else if (t < K.wind + K.live) tv = k === 1 ? 90 : 230;
      const g = 1 - Math.exp(-dt * (k === 1 ? 16 : 30)); vx[i] += (ax * tv - vx[i]) * g; vy[i] += (ay * tv - vy[i]) * g; x[i] += vx[i] * dt; y[i] += vy[i] * dt;
      this.face[i] = global.MOVE.dirOf(ax, ay); this.fX[i] = this.hX[i] = ax; this.fY[i] = this.hY[i] = ay;
      if (!this.atkLive[i] && t >= K.wind) {
        const off = this.doors.off(d, x[i], y[i]), along = d.free ? 0 : Math.abs((x[i] - d.cx) * d.py - (y[i] - d.cy) * d.px);
        if (off < (k === 1 ? 17 : 13) || t > K.wind + 0.16) { this.atkLive[i] = 1; if (d.shut && off < 24 && along < 13 && this.onDoorHit) { this.onDoorHit(i, d, k, ax, ay); if (this.dAtk[i] && d.shut && k === 2) { vx[i] = -ax * 45; vy[i] = -ay * 45; this.dT[i] = K.wind + K.live; } } }
      }
      this._walls(i);
      if (t >= K.wind + K.live + K.rec * (k === 1 ? 0.8 : 0.6)) { this.dAtk[i] = 0; this.atkLive[i] = 0; this.dCd[i] = k === 1 ? 0.1 + Math.random() * 0.6 : 0.4 + Math.random() * 0.8; this.anim[i] = A.IDLE; this.animT[i] = 0; }
    }

    /** Zombies body-block a player: agents get pushed out of the player's circle, the player gets a share. */
    collideBody(p, pr) {
      const R = this.radius, rr = R + pr, T = this.tile, mw = this.mw;
      let px = 0, py = 0;
      const cx = (p.x / T) | 0, cy = (p.y / T) | 0;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const xx = cx + ox, yy = cy + oy; if (xx < 0 || yy < 0 || xx >= mw || yy >= this.mh) continue;
        const c = yy * mw + xx;
        for (let k = this.cellStart[c], e = this.cellEnd[c]; k < e; k++) {
          const i = this.order[k]; if (!this.alive[i] || this.down[i]) continue;
          const dx = this.x[i] - p.x, dy = (this.y[i] - p.y) / 0.6, d = Math.hypot(dx, dy);
          if (d >= rr || d < 1e-4) continue;
          const o = rr - d, nx = dx / d, ny = dy / d;
          this.x[i] += nx * o * 0.65; this.y[i] += ny * o * 0.65 * 0.6;
          this._walls(i);
          px -= nx * o * 0.35; py -= ny * o * 0.35 * 0.6;
        }
      }
      return [px, py];
    }

    // ------------------------------------------------------------ simulation
    /** remember where each player was, so zombies can react to where you were a moment ago */
    _record(players, dt) {
      this.time += dt;
      for (let k = 0; k < players.length; k++) {
        const h = this.hist[k] || (this.hist[k] = {t: new Float64Array(64), x: new Float32Array(64), y: new Float32Array(64), n: 0, w: 0, lag: new Float32Array(LAG_STEPS * 2)});
        h.t[h.w] = this.time; h.x[h.w] = players[k].x; h.y[h.w] = players[k].y; h.w = (h.w + 1) & 63; h.n = Math.min(64, h.n + 1);
        for (let s = 0; s < LAG_STEPS; s++) {
          const want = this.time - s * LAG_DT;
          let j = (h.w - 1) & 63, cnt = 0;
          while (cnt < h.n - 1 && h.t[j] > want) { j = (j - 1) & 63; cnt++; }
          h.lag[s * 2] = h.x[j]; h.lag[s * 2 + 1] = h.y[j];
        }
      }
    }

    update(dt, players) {
      const t0 = performance.now();
      this.frame++; if (this.odd) { let o = 0; for (let i = 0; i < this.count; i++) if (this.team[i] !== 1) o++; this.odd = o; }
      this._record(players, dt);
      this._updateFields(players, dt);
      this._rebuildHash();
      const M = global.MOVE, F = this.F;
      const {count, x, y, vx, vy, phase, face, order, cellStart, cellEnd, mw, mh, tile} = this;
      const R = this.radius, sepR = R * 2, sepR2 = sepR * sepR, lod2 = this.lodRange * this.lodRange;
      const LOOK = 26, LOOK2 = LOOK * LOOK;
      const base = M.walk * (M.zombieMult || 0.72);
      const f = [0, 0], gone = this._gone || (this._gone = []); gone.length = 0; for (const q of players) { gone.push(!!(q.over && q.over())); this._spot(q); }
      let checks = 0, full = 0, rerouting = 0, sprinting = 0, braking = 0, farN = 0;
      const roles = this.stats.roles; roles.fill(0);
      let corpses = 0;
      const nAtk = this.nAtk; nAtk[1] = nAtk[2] = nAtk[3] = 0;
      for (let i = 0; i < count; i++) if (this.atk[i] && !this.vsZ[i]) nAtk[this.atk[i]]++;
      for (let i = 0; i < count; i++) {
        if (!this.alive[i]) {
          corpses++;
          this.animT[i] += dt; this.deadT[i] += dt;
          const k = Math.pow(0.02, dt); vx[i] *= k; vy[i] *= k;
          x[i] += vx[i] * dt; y[i] += vy[i] * dt;
          continue;
        }
        if (this.rageT[i] > 0) this.rageT[i] -= dt; if (!this.own[i]) { if (this.jolt[i] > 0) this.jolt[i] -= dt; continue; }
        if (this.wet && !(this.aloft[i] > 0) && this.wet[((y[i] / tile) | 0) * mw + ((x[i] / tile) | 0)]) { if (!(this.mireT[i] > 0.1) || this.mireK[i] > WADE) this.mireK[i] = WADE; this.mireT[i] = Math.max(this.mireT[i], 0.1); if (this.shv[i] || this.stunT[i] > 0) { const q = Math.pow(0.05, dt); vx[i] *= q; vy[i] *= q; } }
        if (this.aloft[i] > 0) { this.vx[i] = this.vy[i] = 0; continue; } if (this.kind[i] === 1 && this.giant) { this.giant(i, dt, players); continue; }
        roles[this.role[i]]++;
        if (this.gasT[i] > 0) this.gasT[i] = Math.max(0, this.gasT[i] - dt * 0.2); if (this.madCd[i] > 0) this.madCd[i] -= dt; if (this.madT[i] > 0 && (this.madT[i] -= dt) <= 0) this._sober(i);
        if (this.jolt[i] > 0) this.jolt[i] -= dt;
        if (this.down[i]) { if (this.stunT[i] > 0) this.stunT[i] = Math.max(0, this.stunT[i] - dt); this.vx[i] = this.vy[i] = 0; continue; }
        if (this.downCd[i] > 0) this.downCd[i] -= dt;
        if (this.shv[i]) { this._shoveStep(i, dt); continue; }
        if (!this.active) { if (this.atk[i]) this._dropAttack(i); if (this.stunT[i] <= 0) { this.anim[i] = A.IDLE; continue; } }
        if (this.stunT[i] > 0) {                 // dazed: no steering, no attacking; just slides to a stop from the hit
          this.stunT[i] -= dt; this.animT[i] += dt;
          const kk = Math.pow(0.004, dt), ds = dt * slid(0.004, dt); vx[i] *= kk; vy[i] *= kk;
          x[i] += vx[i] * ds; y[i] += vy[i] * ds; this._walls(i);
          this.lungeT[i] = 0; this.sprinting[i] = 0; this.braking[i] = 0; this.slowT[i] = 0;
          if (this.stunT[i] <= 0) { this.stunT[i] = 0; this.stunCd[i] = STUN_IMMUNE; this.anim[i] = A.IDLE; this.animT[i] = 0; }
          else if (this.slamT[i] > 0) { this.slamT[i] -= dt; this.anim[i] = A.SLAM; if (this.slamT[i] <= 0) this.animT[i] = 0; }
          else this.anim[i] = A.STUN;
          continue;
        }
        if (this.stunCd[i] > 0) this.stunCd[i] -= dt;
        const mine = this.team[i], sated = this.full[i] > 3.5 && this.atk[i] !== 3; let bi = -1, bodyR = 25600; let pi = -1, best = Infinity, rate = Infinity, P = null;         // the nearest one that isn't on its side; somebody with a "dull" counts as a little further off
        for (let k = 0; k < players.length; k++) { const Q = players[k]; if (Q.team === mine) continue; const d = (Q.x - x[i]) ** 2 + (Q.y - y[i]) ** 2; if (this.someUp && gone[k]) { if (!sated && d < bodyR) { bodyR = d; bi = k; } continue; } const q = d * (Q.dull || 1); if (q < rate) { rate = q; best = d; pi = k; P = Q; } }
        // a dead body in plain sight, a good deal nearer than anybody alive, and still room at it: that comes first, till it has had enough. It never keeps the rest of them from the living
        if (bi >= 0 && bodyR * (this.atk[i] === 3 ? 1.2 : nAtk[3] < ATK[3].cap ? 2.5 : 12) < rate && this._clear(x[i], y[i], players[bi].gx, players[bi].gy)) { best = bodyR; rate = bodyR; pi = bi; P = players[bi]; }
        const B0 = mine === 1 ? pi >= 0 && this.fieldOf[pi] || 0 : this.teamF.get(mine) || 0;
        this.vsZ[i] = 0; if (this.odd) { const j = this._rival(i); if (j >= 0) { const d = (x[j] - x[i]) ** 2 + (y[j] - y[i]) ** 2; if (d < rate) { P = this._zp; P.x = x[j]; P.y = y[j]; P.gx = P.x; P.gy = P.y; P.vx = vx[j]; P.vy = vy[j]; P.lying = !!this.down[j]; best = d; pi = -1; this.vsZ[i] = 1; } } }
        if (!P) { P = this._none; P.gx = P.x = x[i] + 1e4; P.gy = P.y = y[i]; best = 1e8; }                                     // nobody to go for: it wanders about
        const near = best < lod2; if (this.big && best > 4e6 && !this.vsZ[i]) { this.anim[i] = A.IDLE; vx[i] = vy[i] = 0; if (this.atk[i]) this._dropAttack(i); continue; }          // more than 125 metres from anybody: it just stands there
        if (!near && ((i + this.frame) & 1) !== 0) continue;      // far zombies think every other frame
        const step = near ? dt : dt * 2;
        const ox0 = x[i], oy0 = y[i];
        if (near) full++;
        if (this.ban) {       // ground they're kept off (the middle, as long as somebody holds it): they turn round at its edge and lose interest
          const Z = this.ban, d = Math.min(x[i] - Z[0], Z[2] - x[i], y[i] - Z[1], Z[3] - y[i]);
          if (d > 0 && d < 26) { if (d === x[i] - Z[0]) x[i] = Z[0]; else if (d === Z[2] - x[i]) x[i] = Z[2]; else if (d === y[i] - Z[1]) y[i] = Z[1]; else y[i] = Z[3]; if (!this.kind[i]) this.nat[i] = 1; this.know[i] = 0; this.callT[i] = 0; this.shy[i] = 5 + Math.random() * 5; if (this.atk[i]) this._dropAttack(i); this.wanT[i] = 2.5; this.wanA[i] = Math.atan2(y[i] - (Z[1] + Z[3]) / 2, x[i] - (Z[0] + Z[2]) / 2) + (Math.random() - 0.5) * 1.6; }
          else if (d >= 26 && d < 190 && !this.kind[i]) {          // (thrown in there, or carried in by a fight: out again by the shortest way)
            const l = x[i] - Z[0] === d ? Math.PI : Z[2] - x[i] === d ? 0 : y[i] - Z[1] === d ? -Math.PI / 2 : Math.PI / 2; this.nat[i] = 1; this.know[i] = 0; this.callT[i] = 0; this.shy[i] = Math.max(this.shy[i], 3); this.wanT[i] = 1.5; this.wanA[i] = l; if (this.atk[i]) this._dropAttack(i);
          }
          if (this.shy[i] > 0) this.shy[i] -= step;
        }
        const nat = this.nat[i] && this.unwise && mine === 1 && !this.kind[i] && !this.vsZ[i]; if (nat) { if (this.know[i] > 0 && (this.know[i] -= step) <= 0 && this.callT[i] <= 0) { /* lost you: over to where you were last, and a look round there */ const id = 'lost' + Math.max(0, pi); const S = this.sawAt[pi] || [P.x, P.y]; this.calls.set(id, {x: S[0], y: S[1], till: this.time + 9}); this.callT[i] = 5 + Math.random() * 5; } if (!(this.ban && this.shy[i] > 0) && (i * 7 + this.frame) % 20 < (near ? 1 : 2)) this._look(i, players, gone); }
        const calm = nat && !(this.know[i] > 0) && !this.atk[i] && !this.dAtk[i] && !(pi >= 0 && gone[pi]);          // (it knows of nobody: it strays about, or goes to where it heard something)
        // where it thinks you are: chasers track you exactly, everyone else reacts a little late
        let Px = P.x, Py = P.y;
        if (pi >= 0 && this.lively && this.react[i] > 0 && this.hist[pi]) {
          const s = Math.min(LAG_STEPS - 1, Math.round(this.react[i] / LAG_DT)), L = this.hist[pi].lag;
          Px = L[s * 2]; Py = L[s * 2 + 1];
        }
        const ddx = Px - x[i], ddy = Py - y[i], dd = Math.hypot(ddx, ddy) || 1;
        const c = ((y[i] / tile) | 0) * mw + ((x[i] / tile) | 0);
        const TX = (x[i] / tile) | 0, TY = (y[i] / tile) | 0, freely = this.vsZ[i] === 1; let pd = this.distAt(F[B0], TX, TY), W0 = B0; if (pd === Infinity && !B0) { farN++; if (F[8].key) { pd = this.distAt(F[8], TX, TY); if (pd !== Infinity) W0 = 8; } }
        this.lungeT[i] = Math.max(0, this.lungeT[i] - step); this.lungeCd[i] = Math.max(0, this.lungeCd[i] - step);
        if (this.reroute[i] > 0) { this.reroute[i] -= step; rerouting++; }
        if (this.kind[i] > 1 && this.beast && pi >= 0 && !this.dAtk[i] && this.beast(i, step, P, Math.sqrt(best))) continue; const odd1 = this.kind[i] > 1;
        if (this.dAtk[i]) { if (this.anim[i] === A.HIT) this.dAtk[i] = 0; else { this._doorStep(i, step); continue; } }
        if (this.dCd[i] > 0) this.dCd[i] -= step;
        // ---- attacks: claws when it's on you, now and then a running headbutt with the mask from a few steps away
        const pOff = P.off && P.off(), over = !!(P.over && P.over()), fed = over && this.full[i] > 3.5, prey = P.prey && P.prey() && !(fed && !this.atk[i]);
        this.preyDead = over; if (!over && this.full[i]) this.full[i] = Math.max(0, this.full[i] - step * 0.25);
        if (this.atk[i]) {
          if (this.atk[i] === 3 ? !prey : pOff && !this.atkLive[i]) this._dropAttack(i);
          else { this._attackStep(i, step, P.x - x[i], P.y - y[i], Math.max(0.01, Math.sqrt(best))); continue; }
        }
        if (prey && !odd1 && this.attacks && best < 22 * 22 && nAtk[3] < ATK[3].cap && this.anim[i] !== A.HIT && this._sees(x[i], y[i], P.gx, P.gy)) { this._startAttack(i, 3, ddx / dd, ddy / dd); continue; }
        let ord = !odd1 && this.orders.size && this.orders.get(this.uid[i]) || null; if (ord && (ord.till < this.time || best < 1700)) ord = null;          // (told to keep behind somebody; whoever comes that near is another matter)
        if (this.atkCd[i] > 0) this.atkCd[i] -= step;
        else if (!calm && !odd1 && !ord && this.attacks && near && !pOff && best < ATK[2].max * ATK[2].max && this.anim[i] !== A.HIT && !this.braking[i]) {
          // running past doesn't save you: it swings at where you'll be a moment from now
          const lead = Math.hypot(P.x + (P.vx || 0) * 0.22 - x[i], P.y + (P.vy || 0) * 0.22 - y[i]);
          const rd = Math.sqrt(best) || 1, rx = (P.x - x[i]) / rd, ry = (P.y - y[i]) / rd, caps = Math.max(1, players.length);
          if ((rd < R + 18 || (rd < R + 38 && lead < R + 14)) && (freely || nAtk[1] < ATK[1].cap * caps) && !(this.armBits && (this.miss[i] & this.armBits) === this.armBits) && this._sees(x[i], y[i], P.gx, P.gy)) { this._startAttack(i, 1, rx, ry); continue; }
          if (rd > ATK[2].min && (freely || nAtk[2] < ATK[2].cap * caps) && Math.random() < step * 2.6 && this._clear(x[i], y[i], P.gx, P.gy)) { this._startAttack(i, 2, rx, ry); continue; }
        }
        let ix = 0, iy = 0, has = true, attacking = false, close = false, unseen = false;
        if (this.anim[i] === A.HIT) {
          this.animT[i] += step;
          if (this.animT[i] < 0.28) has = false; else this.anim[i] = A.WALK;
        }
        const roam = over && !prey || calm;                  // dead and picked clean: nothing here any more, they drift apart
        if (has && calm) {
          let to = false; if (this.callT[i] > 0) { this.callT[i] -= step; const cd = F[7].key ? this.distAt(F[7], TX, TY) : Infinity; if (cd < 2.5) this.callT[i] = 0; else if (cd < 130) { to = true; this.flowAt(F[7], x[i], y[i], f); ix = f[0]; iy = f[1]; if (near && this.nearWall[c] && !this._clear(x[i], y[i], x[i] + ix * 14, y[i] + iy * 14) && this._losDir(F[7], x[i], y[i], f)) { ix = f[0]; iy = f[1]; } } }
          if (!to) {          // nothing to go by: it stands about, and now and then the lot of them stray off somewhere together
            const g = this.pack[i] || this.uid[i], turn = Math.floor((this.time + g % 97) / 7), h = hash2(g, turn); if ((this.wanT[i] -= step) <= 0) { this.wanT[i] = 0.6 + Math.random() * 1.2; this.wanA[i] = this.ban && this.shy[i] > 0 && this.wanA[i] < 50 ? this.wanA[i] : h < 0.4 ? 99 : hash2(turn, g + 5) * Math.PI * 2 + (Math.random() - 0.5) * 0.9; }
            if (this.wanA[i] > 50) has = false; else { ix = Math.cos(this.wanA[i]); iy = Math.sin(this.wanA[i]); const ax = x[i] + ix * 22, ay = y[i] + iy * 22; if (!this._clear(x[i], y[i], ax, ay) || this.wet && this.wet[((ay / tile) | 0) * mw + ((ax / tile) | 0)]) { this.wanA[i] += (this.uid[i] & 1 ? 1 : -1) * step * 5; this.wanT[i] = Math.max(this.wanT[i], 0.5); } }
          }
        } else if (has && roam) {
          if ((this.wanT[i] -= step) <= 0) {
            this.wanT[i] = 1.5 + Math.random() * 3.5;
            this.wanA[i] = dd < 90 ? Math.atan2(y[i] - P.y, x[i] - P.x) + (Math.random() - 0.5) * 1.6 : Math.random() < 0.4 ? 99 : Math.random() * Math.PI * 2;
          }
          if (this.wanA[i] > 50) has = false;
          else { ix = Math.cos(this.wanA[i]); iy = Math.sin(this.wanA[i]); if (!this._clear(x[i], y[i], x[i] + ix * 18, y[i] + iy * 18)) { this.wanA[i] += (i & 1 ? 1 : -1) * step * 5; } }
        } else if (has) {
          const ring = R + 8;
          if (over && this.someUp || pd <= CLOSE_TILES || dd < 40 || pd === Infinity && dd < 420 && near && this._clear(x[i], y[i], P.gx, P.gy)) {          // (no way worked out there, but in plain sight: straight at him)
            close = true; unseen = dd < 120 && !this._sees(x[i], y[i], P.gx, P.gy);         // near you, but with a wall or a door in between
            const th = Math.atan2(y[i] - Py, x[i] - Px);
            const tth = th + Math.max(-0.7, Math.min(0.7, wrapAngle(this.slot[i] - th)));
            const gx = Px + Math.cos(tth) * ring - x[i], gy = Py + Math.sin(tth) * ring * 0.6 - y[i], gl = Math.hypot(gx, gy);
            if (pd !== Infinity && !(over && this.someUp) && (unseen || pd * tile > dd * 1.5 + 20)) { this.flowAt(F[W0], x[i], y[i], f); ix = f[0]; iy = f[1]; }
            else if (gl > 2) { ix = gx / gl; iy = gy / gl; } else has = false;
            if (dd < ring + 6 && !unseen) { attacking = true; has = gl > 3; }
            if (this.role[i] === ROLE.LUNGER && this.behaviours && dd < 90 && dd > ring + 8 && this.lungeCd[i] <= 0) { this.lungeT[i] = LUNGE_TIME; this.lungeCd[i] = LUNGE_CD; }
          } else {
            let fi = B0;
            if (this.callT[i] > 0) this.callT[i] -= step; const cd = !B0 && this.callT[i] > 0 && F[7].key ? this.distAt(F[7], TX, TY) : Infinity;
            if (cd < 2.5) this.callT[i] = 0; if (B0) { /* another team: straight there */ } else if (cd < 90 && cd >= 2.5) fi = 7;            // (a voice: it goes where it came from)
            else if (this.avoidance && this.reroute[i] > 0 && F[6].key) fi = 6;            // alternative path around a clot
            else if (this.behaviours && pi === this._lead) {                                 // (the ways round are laid out around you; after somebody else they come straight)
              const role = this.role[i];
              if (role === ROLE.FLANKER || role === ROLE.CUTTER) {
                this.think[i] -= step;
                if (this.think[i] <= 0 || this.flank[i] < 0) {
                  this.think[i] = 1.2;
                  const th = Math.atan2(y[i] - Py, x[i] - Px) + (role === ROLE.CUTTER ? Math.PI : this.side[i] * Math.PI / 2);
                  let bk = 0, bd = 9; for (let k = 0; k < 4; k++) { const a = Math.atan2(FLANK_DIRS[k][1], FLANK_DIRS[k][0]); const d = Math.abs(wrapAngle(a - th)); if (d < bd) { bd = d; bk = k; } }
                  this.flank[i] = bk;
                }
                fi = 1 + this.flank[i];
              } else if (role === ROLE.PREDICTOR && !F[5].alias) fi = 5;
              const fd = this.distAt(F[fi], TX, TY);
              if (fi && (fd === Infinity || fd < 2.5 || !F[fi].key)) fi = 0;
            }
            if (fi === 6 && this.distAt(F[6], TX, TY) === Infinity) fi = 0;
            if (!fi) fi = W0; this.flowAt(F[fi], x[i], y[i], f); ix = f[0]; iy = f[1];
            // next to walls: if the smooth flow would run the body into a wall within a step or two, head for the
            // farthest tile ahead on the path that's in plain sight instead (rounds the corner)
            if (near && this.nearWall[c] && !this._clear(x[i], y[i], x[i] + ix * 14, y[i] + iy * 14) && this._losDir(F[fi], x[i], y[i], f)) { ix = f[0]; iy = f[1]; }
            if (pd === Infinity && fi === W0) has = false;
          }
        }
        // ---- keep off walls: wall faces and corners within reach push the wanted direction away,
        //      so bodies round corners instead of grinding into them
        if (has && !attacking && this.nearWall[c]) {
          const tx0 = (x[i] / tile) | 0, ty0 = (y[i] / tile) | 0, reach = R + 5;
          let rx = 0, ry = 0;
          for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
            if ((!ox && !oy) || !this.isSolid(tx0 + ox, ty0 + oy) && !(this.solid[(ty0 + oy) * mw + tx0 + ox] === 3 && ix * ox + iy * oy < 0.8 * (ox && oy ? 1.414 : 1))) continue;          // (a shut door is a wall too, unless it's the one it is after: beside an open one it would catch its shoulder on it for good)
            const wx = (tx0 + ox) * tile, wy = (ty0 + oy) * tile;
            const qx = x[i] < wx ? wx : x[i] > wx + tile ? wx + tile : x[i], qy = y[i] < wy ? wy : y[i] > wy + tile ? wy + tile : y[i];
            const ex = x[i] - qx, ey = (y[i] - qy) / 0.6, el = Math.sqrt(ex * ex + ey * ey);
            if (el >= reach || el < 1e-3) continue;
            const w = 1 - el / reach; rx += ex / el * w; ry += ey / el * w * 0.6;
          }
          // a gap one tile wide, up or down: broad as they are they only just fit, so they line up with the middle of it first
          { const sy = iy < -0.5 ? -1 : iy > 0.5 ? 1 : 0; for (let g = 0; sy && g < 2; g++) for (const ox of g ? [0] : [0, ix > 0 ? 1 : -1]) { const X = tx0 + ox, Y = ty0 + sy * g + (ox ? sy : 0); if (this._hard(X, Y) || !this._hard(X - 1, Y) || !this._hard(X + 1, Y)) continue; const e = X * tile + tile / 2 - x[i]; if (Math.abs(e) > 1) { const k = Math.min(1, Math.abs(e) / 4); ix = ix * (1 - k * 0.6) + Math.sign(e) * k; iy *= 1 - k * 0.45; } g = 2; break; } }
          if (rx || ry) { ix += rx * 0.5; iy += ry * 0.5; const l = Math.hypot(ix, iy); if (l > 1e-3) { ix /= l; iy /= l; } }
        }
        let orderK = 1; if (ord && !attacking) { const ex = ord.x - x[i], ey = ord.y - y[i], e = Math.hypot(ex, ey); this.sprinting[i] = 0; this.lungeT[i] = 0; if (e < 4) has = false; else if (this._clear(x[i], y[i], ord.x, ord.y)) { has = true; ix = ex / e; iy = ey / e; orderK = e > 40 ? 1.7 : Math.max(0.3, e / 26); } else if (e < 60) has = false; }
        // ---- a shut door on the way: not a wall, something to get through
        if (has && this.attacks && this.doorNear[c]) {
          // the one it's walking at, or the one you're hiding right behind
          let D = this.doors.ahead(x[i], y[i], ix, iy, 30); if (!D && unseen && dd < 60) D = this.doors.ahead(x[i], y[i], (P.x - x[i]) / dd, (P.y - y[i]) / dd, 40);
          if (D && this.doors.off(D, x[i], y[i]) < 15) { if (this.dCd[i] <= 0) { this._startDoor(i, D, ix, iy); continue; } has = !(this.doors.off(D, x[i], y[i]) < 10); }
        }
        // ---- alive, not robotic: weave a little, turn with some inertia, now and then stumble
        if (this.lively && near && has && !attacking) {
          const nw = this.nearWall[c];
          if (!this.sprinting[i] && this.lungeT[i] <= 0) {
            const wob = Math.sin(this.time * this.wobF[i] + this.wobPh[i]) * this.wobA[i] * (close ? 0.4 : 1) * (nw ? 0.3 : 1);
            const jx = ix - iy * wob, jy = iy + ix * wob, jl = Math.hypot(jx, jy) || 1; ix = jx / jl; iy = jy / jl;
          }
          // turning inertia on a unit heading vector (no trig): rotate towards the wanted direction by at most mt
          let hx = this.hX[i], hy = this.hY[i];
          const mt = (close ? 9 : nw ? 8 : 4.5) * step / this.gait[i];             // next to walls it turns faster
          if (hx * ix + hy * iy > 1 - mt * mt * 0.5) { hx = ix; hy = iy; }
          else {
            const sgn = hx * iy - hy * ix >= 0 ? mt : -mt, nx = hx - hy * sgn, ny = hy + hx * sgn, nl = Math.hypot(nx, ny);
            hx = nx / nl; hy = ny / nl; ix = hx; iy = hy;
          }
          this.hX[i] = hx; this.hY[i] = hy;
          if (!this.sprinting[i] && this.anim[i] === A.WALK && !close && Math.random() < STUMBLE_RATE * step) {
            this.anim[i] = A.HIT; this.animT[i] = 0.06; vx[i] *= 0.4; vy[i] *= 0.4; has = false;
          }
        }
        // ---- look-ahead avoidance: steer around zombies in front instead of walking into them.
        //      Every other frame per zombie (the steer is held in between), scanning only the cells ahead of it.
        const scan = this.avoidance && near && ((i + this.frame) & 1) === 0;
        let crowd = 0;
        if (scan) {
          this.stX[i] = 0; this.stY[i] = 0; this.qf[i] = 1;
          if (has && (ix || iy)) {
            const px = -iy, py = ix;
            let sx = 0, sy = 0, last = -1, gap = LOOK, lead = 0;
            for (let s = 0; s < 3; s++) {
              const qx = ((x[i] + ix * s * 12) / tile) | 0, qy = ((y[i] + iy * s * 12) / tile) | 0;
              if (qx < 0 || qy < 0 || qx >= mw || qy >= mh) break;
              const cc = qy * mw + qx; if (cc === last) continue; last = cc;
              for (let k = cellStart[cc], e = cellEnd[cc]; k < e && crowd < 12; k++) {
                const j = order[k]; if (j === i || !this.alive[j]) continue;
                const rx = x[j] - x[i], ry = (y[j] - y[i]) / 0.6, fw = rx * ix + ry * iy;
                if (fw <= 0 || fw > LOOK) continue;
                const lat = rx * px + ry * py;
                if (lat >= 13 || lat <= -13) continue;
                crowd++;
                if (lat < 9 && lat > -9 && fw < gap) { gap = fw; lead = vx[j] * ix + vy[j] * iy; }
                // closer and more in line = harder swerve; dead-ahead ties split by index so pairs pass each other
                const w = (1 - fw / LOOK) * (1 - (lat < 0 ? -lat : lat) / 13), sgn = lat > 0.5 ? -1 : lat < -0.5 ? 1 : ((i & 1) ? 1 : -1);
                sx += px * sgn * w; sy += py * sgn * w;
              }
            }
            this.stX[i] = sx * 0.9; this.stY[i] = sy * 0.9;
            // don't sidestep into a wall: drop the swerve if there's a wall that way
            if ((sx || sy) && this.nearWall[c]) {
              const sl = Math.hypot(sx, sy), qx = x[i] + sx / sl * 11, qy = y[i] + sy / sl * 7;
              if (this.isSolid(Math.floor(qx / tile), Math.floor(qy / tile))) { this.stX[i] = 0; this.stY[i] = 0; }
            }
            // queueing (follow the leader): someone right in front -> don't go faster than they do plus a bit for the gap,
            // instead of shoving into them. A moving queue keeps moving; a stopped one stops compressing into a blob.
            if (!close) {
              const want = this.sprinting[i] ? M.run * SPRINT_MULT * this.spd[i] : base * this.spd[i];
              let cap = gap < LOOK ? Math.max(0, lead) + Math.max(0, gap - 13) * 7 + 4 : want;
              // and don't push into a tile that is already packed (doorways): slower the fuller it is
              const ax = ((x[i] + ix * 12) / tile) | 0, ay = ((y[i] + iy * 12) / tile) | 0;
              if (ax >= 0 && ay >= 0 && ax < mw && ay < mh) {
                const da = this.density[ay * mw + ax] - (ay * mw + ax === c ? 1 : 0);
                if (da > 3) cap = Math.min(cap, want * 3 / da);
              }
              if (cap < want) this.qf[i] = Math.max(0.08, cap / want);
            }
          }
        }
        if (has && this.avoidance && (this.stX[i] || this.stY[i])) {
          ix += this.stX[i]; iy += this.stY[i]; const l = Math.hypot(ix, iy) || 1; ix /= l; iy /= l;
        }
        // ---- sprint with stamina (sprinters only, never in the final ring)
        // sprinting: each sprinter has its own range, its own "rested enough" level, its own stamina rates and only
        // decides every so often (and not always yes), so sprints start and end at different times
        const MZ = global.Mods ? global.Mods.v : NOMOD, wantSprint = !roam && !ord && this.sprinters && (this.sprinter[i] || MZ.zRun) && has && !attacking && dd > 50 && dd < this.spRange[i];
        if (this.sprinting[i]) { if (!wantSprint || this.stamina[i] <= this.spStop[i]) { this.sprinting[i] = 0; this.urgeT[i] = 0.8 + Math.random() * 2.2; } }
        else {
          this.urgeT[i] -= step;
          if (this.urgeT[i] <= 0) {
            this.urgeT[i] = 0.5 + Math.random() * 1.6;
            if (wantSprint && this.stamina[i] > this.spStart[i] && Math.random() < 0.55) { this.sprinting[i] = 1; this.spStop[i] = 0.04 + Math.random() * 0.3; }
          }
        }
        const vs0 = Math.hypot(vx[i], vy[i]);
        if (this.sprinting[i] && vs0 > 20) this.stamina[i] = Math.max(0, this.stamina[i] - STAMINA_DRAIN * this.spRate[i] * step);
        else this.stamina[i] = Math.min(1, this.stamina[i] + STAMINA_REGEN * (2 - this.spRate[i]) * step);
        if (this.sprinting[i]) sprinting++;
        const lunging = this.lungeT[i] > 0;
        const surge = this.lively && !this.sprinting[i] ? 1 + 0.14 * Math.sin(this.time * this.wobF[i] * 0.45 + this.wobPh[i] * 1.7) : 1;
        const spFree = this.sprinting[i] ? M.run * SPRINT_MULT * this.spd[i] : base * this.spd[i] * surge * (lunging ? LUNGE_MULT : 1) * (roam ? calm && this.callT[i] > 0 ? 0.85 : 0.5 : 1) * (this.rageT[i] > 0 ? 1.4 : 1) * this.pace[i] * orderK * MZ.zPace * (MZ.zRun && this.sprinting[i] ? 1.02 : 1);
        const sp = this.avoidance ? spFree * this.qf[i] : spFree;
        // ---- same movement rules as the player: accelerate, friction, and skid-brake when reversing fast
        const ux = vs0 ? vx[i] / vs0 : 0, uy = vs0 ? vy[i] / vs0 : 0;
        if (this.braking[i]) {
          if (has && ix * ux + iy * uy > 0.3) this.braking[i] = 0;
          else {
            const ns = Math.max(0, vs0 - M.skidDecel * step);
            if (ns < 14) {
              this.braking[i] = 0; vx[i] = vy[i] = 0;
              if (has) { const kick = M.pushSpeed * 0.8; vx[i] = ix * kick; vy[i] = iy * kick; this.events.push(['pushoff', x[i], y[i], ix, iy]); }
            } else { vx[i] = ux * ns; vy[i] = uy * ns; }
          }
        } else if (vs0 > M.skidMin && ((has && ix * ux + iy * uy < M.skidDot) || (!has && this.anim[i] !== A.HIT))) {
          this.braking[i] = 1; this.events.push(['brake', x[i], y[i], ux, uy]);
        }
        if (this.braking[i]) braking++;
        else if (this.anim[i] !== A.HIT) {
          const tvx = has ? ix * sp : 0, tvy = has ? iy * sp : 0;
          let dvx = tvx - vx[i], dvy = tvy - vy[i];
          const fast = this.sprinting[i] || lunging || vs0 > M.walk + 6;
          const dl = Math.hypot(dvx, dvy), mx = (has ? (fast ? M.accelRun : M.accelWalk) : (vs0 > M.walk + 8 ? M.runFriction : M.friction)) * step;
          if (dl > mx) { dvx *= mx / dl; dvy *= mx / dl; }
          vx[i] += dvx; vy[i] += dvy;
        } else { const k = Math.pow(0.03, step), q = slid(0.03, step) - 1; vx[i] *= k; vy[i] *= k; x[i] += vx[i] * step * q; y[i] += vy[i] * step * q; }
        if (this.mireT[i] > 0) { this.mireT[i] -= step; const m = Math.hypot(vx[i], vy[i]), cap = base * this.mireK[i]; if (m > cap) { vx[i] *= cap / m; vy[i] *= cap / m; } if (this.sprinting[i]) this.sprinting[i] = 0; }
        const vs = Math.hypot(vx[i], vy[i]);
        if (vs > 170) { vx[i] *= 170 / vs; vy[i] *= 170 / vs; }
        x[i] += vx[i] * step; y[i] += vy[i] * step; if (this.wind && !(this.roofMap && this.roofMap[((y[i] / tile) | 0) * mw + ((x[i] / tile) | 0)])) x[i] += this.wind * step * (has ? 0.85 : 0.5);      // (the weather's)
        // ---- bodies: each zombie moves itself half out of overlaps, total capped
        let packed = 0;
        if (near && this.separation) {
          const cx = (x[i] / tile) | 0, cy = (y[i] / tile) | 0;
          let seen = 0, spx = 0, spy = 0; const nw1 = this.nearWall[c] === 1;          // (at a doorway or a corner somebody has to go first: whoever is ahead, or came first. Shoving each other equally, three of them wedge themselves in the frame and nobody gets through)
          for (let oy = -1; oy <= 1 && seen < this.maxNeighbours; oy++) {
            const yy = cy + oy; if (yy < 0 || yy >= mh) continue;
            for (let ox = -1; ox <= 1 && seen < this.maxNeighbours; ox++) {
              const xx = cx + ox; if (xx < 0 || xx >= mw) continue;
              const cc = yy * mw + xx;
              for (let k = cellStart[cc], e = cellEnd[cc]; k < e; k++) {
                const j = order[k]; if (j === i || !this.alive[j]) continue;
                const ex = x[i] - x[j], ey = (y[i] - y[j]) / 0.6, e2 = ex * ex + ey * ey;
                checks++;
                if (e2 < sepR2) {
                  let o; const el = Math.sqrt(e2) || 0.01; { const go = nw1 && has ? ex * ix + ey * iy * 0.6 : 0; o = (sepR - el) * (!nw1 || !has ? 0.5 : go > el * 0.45 ? 0.15 : go < -el * 0.45 ? 0.75 : this.uid[i] < this.uid[j] ? 0.15 : 0.8); } const nx = e2 > 1e-6 ? ex / el : Math.cos(i), ny = e2 > 1e-6 ? ey / el : Math.sin(i);
                  spx += nx * o; spy += ny * o * 0.6;
                  if (++seen >= this.maxNeighbours) break;
                }
              }
            }
          }
          const sl = Math.hypot(spx, spy);
          if (sl > 2.5) { spx *= 2.5 / sl; spy *= 2.5 / sl; }
          x[i] += spx; y[i] += spy;
          packed = seen;
        }
        this._walls(i);
        // ---- clot detection: wants to move, barely moves, packed in -> maybe take the alternative path
        if (scan && has && !close && !this.braking[i]) {
          // real progress this frame (velocity alone can't tell: neighbours may be pushing us back every frame)
          const moved = Math.hypot(x[i] - ox0, y[i] - oy0) / step;
          if (this.slowT[i] < 0) this.slowT[i] = Math.min(0, this.slowT[i] + step * 2);          // cooling down after a decision
          else if (moved < spFree * 0.35 && (crowd >= 2 || packed >= 3)) this.slowT[i] += step * 2;
          else this.slowT[i] = Math.max(0, this.slowT[i] - step * 4);
          // stuck for ~1 s: one in four takes the alternative path for a few seconds; the rest wait 3 s before trying again,
          // so in a jam that never clears about a quarter of the crowd is looking for another way at any time
          if (this.slowT[i] > 0.9 && this.reroute[i] <= 0) {
            this.slowT[i] = -3;
            if (Math.random() < REROUTE_CHANCE) this.reroute[i] = REROUTE_TIME[0] + Math.random() * (REROUTE_TIME[1] - REROUTE_TIME[0]);
          }
        }
        // ---- animation state
        if (this.anim[i] !== A.HIT) {
          if (this.braking[i]) { if (this.anim[i] !== A.BRAKE) { this.anim[i] = A.BRAKE; this.animT[i] = 0; } this.animT[i] += step; }
          else if (attacking && !this.attacks) { if (this.anim[i] !== A.ATTACK) { this.anim[i] = A.ATTACK; this.animT[i] = 0; } this.animT[i] += step; }
          else this.anim[i] = vs > 6 ? ((lunging || this.sprinting[i] || vs > 95) ? A.RUN : A.WALK) : A.IDLE;
        }
        if (vs > 1) phase[i] += vs * step / ((this.anim[i] === A.RUN ? 40 : 26) * (this.gait[i] || 1));
        // facing follows a smoothed movement direction (slow moves count for less), and the sprite only turns once
        // that is clearly in the new direction: no flicker while weaving, jostling in a crowd or rounding a corner
        if (vs > 1) { const k = Math.min(1, step * 6) * Math.min(1, vs / 50); this.fX[i] += (vx[i] / vs - this.fX[i]) * k; this.fY[i] += (vy[i] / vs - this.fY[i]) * k; }
        if (attacking) face[i] = M.dirOf(ddx, ddy);
        else if (vs > 6 || this.anim[i] === A.BRAKE) {
          const fx0 = this.fX[i], fy0 = this.fY[i];
          if (fx0 * fx0 + fy0 * fy0 > 0.09) {
            const nf = M.dirOf(fx0, fy0);
            if (nf !== face[i]) {
              let dA = Math.atan2(fy0, fx0) - FACE_ANG[face[i]];
              if (dA > Math.PI) dA -= Math.PI * 2; else if (dA < -Math.PI) dA += Math.PI * 2;
              if (Math.abs(dA) > 0.98) face[i] = nf;
            }
          }
        }
      }
      for (let i = this.count - 1; i >= 0; i--) if (!this.alive[i] && this.deadT[i] > CORPSE_TIME) this._remove(i);
      if (this.events.length > 400) this.events.length = 400;
      this.farN = farN || Math.max(0, this.farN - 0.02);          // (the far ones don't think every frame)
      Object.assign(this.stats, {sepChecks: checks, fullSim: full, corpses, rerouting, sprinting, braking});
      this.stats.simMs = performance.now() - t0;
    }
  }

  Horde.ANIM = A;
  Horde.ATTACKS = ATK;
  Horde.ROLE = ROLE;
  Horde.ROLE_NAMES = ROLE_NAMES;
  global.Horde = Horde;
})(typeof window !== 'undefined' ? window : globalThis);
