/*
 * sync.js — the same world on several computers. net.js brings the messages; this says what they mean.
 *
 * Who decides what:
 *   the server      the world: enemies, doors, things on the ground, bombs, the weather, who's in it. It runs the ordinary game without a picture.
 *   the nearest     the zombies: the computer of whoever is nearest to one runs it, with the very same code as when you're alone (horde.js). So the ones round you come, claw, get
 *                   shoved, burn, step into traps and die on your own computer, at once. It says 20 times a second where they are (4 times if nobody else is near them), the server passes
 *                   it on. The server hands them out and runs those nobody is near. (The way Project Zomboid does it.)
 *   each player     himself: he walks, aims, shoots, reloads, bleeds and heals on his own computer at once, exactly as if he were alone, and says how he is.
 *   who shot        whether it hit: what he saw is what counts. The server is told "this one, this hard", does it, and tells the others.
 *                   What a hit looks like on somebody run elsewhere shows at once on every screen (N.hit, guess), and his own computer's word puts it right if it was otherwise.
 *   a bad line      whoever has one (a high ping, uneven, silent) doesn't run zombies while others are near him: the server does it (feel, handOut).
 * So nothing you do waits for the network. Other people and the zombies are shown a tenth of a second late, which is what makes them move smoothly.
 *
 * In game.js: NET.mayZ(i) - does whoever is acting right now do something to this zombie here? The world itself (a fire, a bomb, a trap: they're on every computer) only to those run here.
 * NET.may() - does whoever is acting right now decide this here?  NET.owned(w) - is that person run here?  NET.did(...) - tell the others what he did.
 * A person who isn't run here (w.net) is a puppet: the same person, moved by what comes in, doing what he's said to have done. His bullets and blades hurt nobody.
 */
(function (global) {
  'use strict';
  const HZ = 20, LATE = 110, NEAR = 620, FAR = 1500, SEND = 30, now = () => performance.now(), WORLD = {world: true}, ZED = {zed: true}, R = Math.round, FLAG = {ads: 1, trig: 2, down: 4, dead: 8, ko: 16, run: 32, talk: 64, lamp: 128, safe: 256, hid: 512, skid: 1024, lie: 2048}, tau = Math.PI * 2;
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), mixA = (a, b, k) => a + wrap(b - a) * k, cl = (v, a, b) => v < a ? a : v > b ? b : v;
  class Pack { constructor(n) { this.b = new ArrayBuffer(n); this.d = new DataView(this.b); this.o = 0; } u8(v) { this.d.setUint8(this.o, v); this.o++; } u16(v) { this.d.setUint16(this.o, v); this.o += 2; } i16(v) { this.d.setInt16(this.o, cl(R(v), -32768, 32767)); this.o += 2; } u32(v) { this.d.setUint32(this.o, v >>> 0); this.o += 4; } i32(v) { this.d.setInt32(this.o, R(v)); this.o += 4; } done() { return this.b.slice(0, this.o); } }
  class Unpack { constructor(b) { this.d = new DataView(b); this.o = 0; this.n = b.byteLength; } u8() { return this.d.getUint8(this.o++); } u16() { const v = this.d.getUint16(this.o); this.o += 2; return v; } i16() { const v = this.d.getInt16(this.o); this.o += 2; return v; } u32() { const v = this.d.getUint32(this.o); this.o += 4; return v; } i32() { const v = this.d.getInt32(this.o); this.o += 4; return v; } }

  function create() {
    let G = null, SEQ = [], who = null, except = null, tSnap = 0, tSlow = 0, real = null; const N = {role: '', id: 0, admin: false, who: () => who, stats: {}};
    // ================================================================ who decides
    N.on = () => !!N.role;
    N.guess = false; let cur = null;          // (cur: the hit being worked out just now, N.hit)
    N.owned = w => !N.role || (N.guess ? w === cur.w : N.role === 'client' ? w === G.ME : !w.net);
    N.may = () => { if (!N.role || N.guess) return true; const w = who || G.pl; return w === ZED || (N.role === 'client' ? w === G.ME : !w.net); };
    N.mayZ = i => { if (!N.role) return true; if (N.guess) return false; const w = who || G.pl; return w === WORLD ? !!G.horde.own[i] : w === ZED || N.owned(w); };
    /** while fn runs, the zombies run here are the ones acting */
    N.zed = fn => N.by(ZED, fn); N.LATE = LATE;
    /** while fn runs, this person is the one acting (null: the world itself) */
    N.by = (w, fn) => { if (!N.role) return fn(); const was = who; who = w || WORLD; try { return fn(); } finally { who = was; } };
    N.world = fn => N.by(null, fn);

    // ================================================================ messages: small ones are collected and go out together
    const say = (c, m) => { c.out.push(m); }, flush = c => { if (c.out.length) { c.conn.send(JSON.stringify(c.out)); c.out.length = 0; } };
    /** to everybody (the server), but not to whoever it came from */
    const all = (m, not, x, y, r = FAR) => { for (const P of players.values()) if (P.in && P !== not && (x === undefined || Math.abs(eye(P).x - x) < r && Math.abs(eye(P).y - y) < r)) say(P, m); };
    /** where he's looking from: himself, or wherever his camera is while he's dead or flying about */
    const eye = P => P.eye || P.w;
    /** somebody run here did something the others should see him do */
    N.did = (kind, data) => { if (!N.role || N.guess || !G.pl || !N.owned(G.pl) || N.replay || N.show) return; const by = cur ? [cur.tag] : []; if (N.role === 'client') { if (link) say(link, ['a', kind, data, ...by]); } else if (G.pl.nid) all(['a', G.pl.nid, kind, data, ...by], null, G.pl.x, G.pl.y); };
    /** something happened to the world. The server says so to everybody; somebody playing asks the server for it */
    N.tell = (...m) => { if (N.guess) return; if (N.role === 'client') { if (link) say(link, m); } else if (N.role === 'server') all(m, except); };

    // ================================================================ people
    const invOut = I => ({h: I.hand, w: I.wear, p: I.pockets, s: I.second[0], ...(I.second[1] ? {s2: I.second[1]} : 0)}), real1 = it => it && G.Inv.DEFS && !G.Inv.DEFS[it.key] ? null : it || null, invIn = (I, q) => { if (!q) return; I.hand = real1(q.h); I.second[0] = real1(q.s); if (q.s2) I.second[1] = real1(q.s2); else if (I.second.length > 1) I.second[1] = null; for (const k in q.w || {}) I.wear[k] = real1(q.w[k]); for (let i = 0; i < I.pockets.length; i++) I.pockets[i] = real1(q.p && q.p[i]); I.ver++; };          /* (things this version doesn't know are left out) */
    /** how somebody's body is: what the health panel shows of him */
    const bodyOut = w => { const q = {}; for (const p in w.body) { const o = q[p] = {}; for (const k in w.body[p]) { const v = w.body[p][k]; if (typeof v === 'number') { if (v) o[k] = R(v * 100) / 100; } else if (v) o[k] = v === true ? 1 : v; } } q._ = [R(w.conc * 100) / 100 || 0, R(w.bleeding * 100) / 100 || 0, w.down && w.down.dead ? R((w.down.deadT || 0) / 5) * 5 + 1 : 0, G.missOf(w)]; return q; };
    const bodyIn = (w, q) => { for (const p in w.body) if (q[p]) for (const k in w.body[p]) { const was = w.body[p][k], v = q[p][k]; if (typeof was === 'number') w.body[p][k] = v || 0; else if (typeof was === 'boolean') w.body[p][k] = !!v; else if (v !== undefined) w.body[p][k] = v; } if (q._) { w.conc = q._[0]; w.bleeding = q._[1]; if (q._[3]) G.missIn(w, q._[3]); if (q._[2] && w.down && w.down.dead && Math.abs((w.down.deadT || 0) - q._[2]) > 6) w.down.deadT = q._[2]; } };
    const describe = w => ({id: w.nid, name: w.name || '', team: w.team, look: w.look || null, inv: invOut(w.inv), x: R(w.x), y: R(w.y), foe: !!w.brain, fk: w.fk || 0, mk: marksOf(w)});
    /** what's painted on him so far, for whoever comes later: the server keeps it */
    const FILM = {splatEntity: 1, smearEntity: 1, rinse: 1}, marksOf = w => (w.marks || []).filter(m => !FILM[m[1][0]] || now() - m[0] < 80000).map(m => m[1]);
    function markIn(w, q) { if (q[0] === 'new') { w.marks = []; return; } const L = w.marks || (w.marks = []); if (q[0] === 'wash') w.marks = L.filter(m => !FILM[m[1][0]]); else { L.push([now(), q]); if (L.length > 110) { const k = L.findIndex(m => FILM[m[1][0]]); L.splice(k < 0 ? 0 : k, 1); } } }
    N.paint = (w, q) => { if (N.guess) { cur.g.marks.push(q); w.net.log.push({q, g: cur.g}); return; } const by = cur ? [cur.tag] : []; if (cur) cur.n++; if (N.role === 'client') { if (link) say(link, ['st', q, ...by]); } else if (w.nid) { markIn(w, q); all(['st', w.nid, q, ...by]); } };

    // ================================================================ hurt in front of your eyes
    /* A bomb goes off on every screen at once, but what it does to somebody is decided on his own computer, and his word for it takes a ping to get here. So what it does to him is worked out here
     * as well, by the same code with the same dice, on a copy of how he is: he bleeds, falls and gets his wounds in the very moment of the bang, and none of it counts. Everything his computer then says
     * about it carries the same tag: what's there already isn't done twice, what's missing is added, and what wasn't so after all goes away again. The same for bullets and blades: the server
     * passes them on to everybody while it tells him.
     * tag: ['b', x, y] a bomb there, or the number of a shot or a blow.   w.net.open: what was shown and isn't settled yet; .base, .log: his stains before the first of those, and everything since */
    const same = (a, b) => a === b || Array.isArray(a) && Array.isArray(b) && a[0] === b[0] && Math.abs(a[1] - b[1]) < 5 && Math.abs(a[2] - b[2]) < 5, WAIT = 1800, DUD = 2600;
    const seedOf = (tag, id) => 1 + Math.abs(Array.isArray(tag) ? Math.imul(R(tag[1] / 8), 73856093) ^ Math.imul(R(tag[2] / 8), 19349663) ^ Math.imul(id, 83492791) : Math.imul(tag, 2654435) ^ id) % 1e9;
    const openOf = (w, tag) => w.net && w.net.open ? w.net.open.find(g => same(g.tag, tag)) : null;
    /** something that hits w: fn does it. On his own computer for real; on the others to look at. Comes back: undefined, or (shown only) 1, 2 if it looks like the end of him */
    N.hit = (w, tag, fn) => {
      if (!N.role) return fn(); if (!N.owned(w)) return N.role === 'client' ? show(w, tag, fn) : undefined;
      const was = cur, c = cur = {w, tag, n: 0}, x = w.x, y = w.y; try { return G.dice(seedOf(tag, w.nid), fn); } finally {
        cur = was; if (w.nid && (!Array.isArray(tag) || c.n || Math.hypot(x - tag[1], y - tag[2]) < 340)) { const q = [tag, c.n, w.down || w.vit.hp <= 0 ? 1 : 0]; if (N.role === 'client') { if (link) say(link, ['gs', ...q]); } else all(['gs', w.nid, ...q], null, x, y); }
      }
    };
    function show(w, tag, fn) {
      const n = w.net, t = now(); if (!n || !w._ || N.guess || !n.buf.length || w.down && w.down.dead || w.safeT > 0) return undefined; if (!G.near(w)) return undefined;
      if (n.dud) { n.dud = n.dud.filter(d => t - d.at < DUD); if (n.dud.some(d => same(d.tag, tag))) { G.bleedPuff(w); return 1; } }          // (his word was here before the bang)
      if (openOf(w, tag)) return 1; const g = {tag, at: t, marks: [], down: false}, keep = G.bodyKeep(w), was = cur, lay = !!w.down; let end = false; if (!n.open || !n.open.length) { n.open = []; n.log = []; n.base = G.stainKeep(w); }
      cur = {w, tag, g}; N.guess = true; try { N.by(w, () => G.dice(seedOf(tag, w.nid), () => G.as(w, fn))); end = w.vit.hp <= 0; if (end && !w.down) G.as(w, () => G.ragdoll(w.x - w.ax * 6, w.y - w.ay * 6 - 5, 0.5)); } catch (e) { N.lastError = 'hit: ' + (e && e.stack || e); } finally { N.guess = false; cur = was; G.bodyBack(w, keep); }
      g.down = !lay && !!w.down; if (g.down) { n.hold = t + WAIT; n.fell = t; } if (g.marks.length || g.down) n.open.push(g); else if (!n.open.length) n.base = n.log = null; return end ? 2 : 1;
    }
    /** his computer has said all there is to say about it: what he had painted and whether he went down */
    function settle1(w, tag, down) {
      const n = w.net, g = openOf(w, tag); if (!g) { (n.dud || (n.dud = [])).push({tag, at: now()}); if (n.dud.length > 16) n.dud.shift(); return; } close1(w, g); if (g.down) { if (!down) { if (!n.open.some(o => o.down)) n.hold = 0; } else n.hold = Math.max(n.hold || 0, now() + LATE + 600); }
    }
    function close1(w, g) {
      const n = w.net; n.open.splice(n.open.indexOf(g), 1); if (g.marks.length) { G.stainBack(n.base); n.log = n.log.filter(e => e.g !== g || !g.marks.includes(e.q)); for (const e of n.log) G.paint(w, e.q); }          // (it wasn't so: back to before, and everything that did happen again)
      if (!n.open.length) n.base = n.log = null;
    }
    /** a stain he says he has */
    function told(w, q, tag) {
      const n = w.net; if (q[0] === 'new') { n.open = n.base = n.log = null; n.hold = 0; } const g = tag === undefined ? null : openOf(w, tag);
      if (g) { const k = g.marks.findIndex(m => m[0] === q[0] && m[1] === q[1] && m[2] === q[2]); if (k >= 0) { g.marks.splice(k, 1); return; } } G.paint(w, q); if (n.log) n.log.push({q});
    }
    /** a zombie's claws reach somebody run elsewhere, here on the screen. If his word for it has come, it shows now, together with them. If the zombie isn't his own computer's, his word is still on its way: a splash of blood meanwhile */
    N.clawed = (w, uid, kind, h) => {
      const n = w.net, z = zeds.get(uid); if (N.role !== 'client' || !n || N.show && !z) return false; if (n.ow) { const d = n.ow.d; n.ow = null; owNow(w, d); return true; } if (!z || !z.own && z.f & FAR_RUN || w.hitGrace > 0 || w.safeT > 0 || w.down && w.down.dead || now() - (n.owPre || 0) < 300) return false;
      n.owPre = now(); w.hitGrace = 0.26; owNow(w, [kind === 'ram' ? 1 : 0, R(Math.atan2(h.dy, h.dx) * 100), 16, 0]); return true;
    };
    const owNow = (w, d) => { const was = N.show; N.show = true; try { N.by(w, () => G.as(w, () => G.owLooks(d))); } finally { N.show = was; } };
    const flagsOf = w => { const g = w === G.pl ? G.gun : w._.gun; return (g.ads ? 1 : 0) | (g.trig ? 2 : 0) | (w.down ? 4 : 0) | (w.down && w.down.dead ? 8 : 0) | (w.down && w.down.ko ? 16 : 0) | (w.wasSprint ? 32 : 0) | (w.talking ? 64 : 0) | (G.lampOn(w) ? 128 : 0) | (w.safeT > 0 ? 256 : 0) | (w.hid ? 512 : 0) | (w.state === 'skid' ? 1024 : 0) | (w.down && w.down.still > 0.3 ? 2048 : 0) | (w.fire > 0 ? 4096 : 0) | (w.radioOn ? 8192 : 0) | (w.limpY ? 16384 : 0); };
    function putPerson(p, w) {
      const D = w.drive, tx = D ? D.tx : w.aimAt ? w.aimAt[0] : w.x + w.ax * 60, ty = D ? D.ty : w.aimAt ? w.aimAt[1] : w.y + w.ay * 60; p.u8(w.nid); p.i32(w.x * 32); p.i32(w.y * 32); p.i16(w.vx * 32); p.i16(w.vy * 32); p.u16(((Math.atan2(w.ay, w.ax) / tau + 1) % 1) * 65535); p.i16((tx - w.x) * 8); p.i16((ty - w.y) * 8);
      p.u8(Math.max(0, SEQ.indexOf(w.anim))); p.u8(w.frame & 255); p.u8(((w.phase % 1) + 1) % 1 * 255); p.u16(flagsOf(w)); p.u8(cl(R(w.vit.hp), 0, 100)); p.u8(cl(R((w.bleeding || 0) * 40), 0, 255)); p.u8(cl(R(G.artOf(w) * 200), 0, 255));
    }
    const getPerson = u => ({id: u.u8(), x: u.i32() / 32, y: u.i32() / 32, vx: u.i16() / 32, vy: u.i16() / 32, a: u.u16() / 65535 * tau, tx: u.i16() / 8, ty: u.i16() / 8, anim: SEQ[u.u8()] || 'idle', frame: u.u8(), phase: u.u8() / 255, f: u.u16(), hp: u.u8(), bl: u.u8() / 40, art: u.u8() / 200}), PSIZE = 27;
    /** a frame of somebody run elsewhere */
    N.puppet = (w, dt) => {
      const n = w.net, L = n.buf; if (!L.length) return; let q = L[L.length - 1], x, y, a; const T = N.role === 'client' ? clock() : 1e15;
      if (N.role === 'client') { let i = L.length - 1; while (i > 0 && L[i].t > T) i--; const A = L[i], B = L[i + 1]; q = A; if (B) { const k = cl((T - A.t) / Math.max(1, B.t - A.t), 0, 1), far = Math.hypot(B.x - A.x, B.y - A.y) > 90; x = far ? B.x : A.x + (B.x - A.x) * k; y = far ? B.y : A.y + (B.y - A.y) * k; a = mixA(A.a, B.a, k); } else { const e = cl((T - A.t) / 1000, 0, 0.18); x = A.x + A.vx * e; y = A.y + A.vy * e; a = A.a; } while (L.length > 2 && L[1].t < T - 50) L.shift(); }
      else { const e = cl((now() - q.at) / 1000, 0, 0.15); x = q.x + q.vx * e; y = q.y + q.vy * e; a = q.a; if (L.length > 1) L.splice(0, L.length - 1);
        if (q !== n.last) { const d = n.last ? Math.hypot(w.x - x, w.y - y) : 0; if (d > 5 && d < 260 && !w.down && now() - n.lastAt > 90) { n.kx = w.x - x; n.ky = w.y - y; } else if (d >= 260) n.kx = n.ky = 0; n.last = q; n.lastAt = q.at; } if (n.kx || n.ky) { const k = Math.exp(-dt * 9); n.kx = Math.abs(n.kx * k) < 0.4 ? 0 : n.kx * k; n.ky = Math.abs(n.ky * k) < 0.4 ? 0 : n.ky * k; x += n.kx; y += n.ky; } }          // (after a hole in his line he glides to where he is instead of jumping there)
      N.show = true; try { N.by(w, () => G.as(w, () => {
        const pl = G.pl, D = pl.drive, f = q.f, g = G.gun, down = !!(f & 4); pl.vit.hp = q.hp; pl.hitGrace = Math.max(0, (pl.hitGrace || 0) - dt); pl.downCd = Math.max(0, (pl.downCd || 0) - dt); pl.shoveCd = Math.max(0, (pl.shoveCd || 0) - dt); pl.talking = !!(f & 64); pl.hid = !!(f & 512); pl.safeT = f & 256 ? 1 : 0; pl.netLamp = !!(f & 128); pl.fire = f & 4096 || n.hot > now() ? 1 : 0; if (N.role === 'server' && n.P && n.P.mute) pl.hid = true;          /* (nobody there: nothing to hunt) */ pl.radioOn = !!(f & 8192); G.bodyLooks(dt, q.bl, q.art, !!(f & 16384));
        if (n.open && n.open.length) for (const o of n.open.slice()) if (now() - o.at > WAIT) { close1(w, o); if (o.down) n.hold = 0; } if (n.ow && now() - n.ow.at > LATE + 90) { const d = n.ow.d; n.ow = null; G.owLooks(d); }
        const held = !down && n.hold > now(); if (down) n.hold = 0; if (down !== !!pl.down && !held) { if (down) n.fall(pl, f); else { if (pl.down.dead && Math.hypot(x - pl.x, y - pl.y) > 60) G.leaveBody(); else if (!pl.down.dead && N.role === 'client') G.getUp(); pl.down = null; G.prag.clear(); pl.stagger = 0; n.hold = 0; } }
        if (pl.down && held) { G.updateRag(dt); return; }          // (he went down here before his computer could say so)
        if (pl.down) { pl.down.dead = !!(f & 8); pl.down.ko = !!(f & 16); if (pl.down.feast === undefined) pl.down.feast = 0; if (pl.down.dead) pl.down.feast += dt; G.updateRag(dt); const dx = x - pl.x, dy = y - pl.y, d = Math.hypot(dx, dy); if (d > 3 && !pl.lugged && G.prag.count) { const fresh = n.fell ? cl((now() - n.fell - 250) / 900, 0.02, 1) : 1, k = d > 60 && fresh === 1 || d > 220 ? 1 : Math.min(1, dt * 7 * fresh), P = G.prag; for (let i = 0; i < 8; i++) { P.x[i] += dx * k; P.px[i] += dx * k; P.y[i] += dy * k; P.py[i] += dy * k; } pl.x += dx * k; pl.y += dy * k; } return; }
        pl.x = x; pl.y = y; pl.vx = q.vx; pl.vy = q.vy; pl.ax = Math.cos(a); pl.ay = Math.sin(a); D.tx = x + q.tx; D.ty = y + q.ty; D.x = D.y = 0; pl.face = G.M.dirOf(pl.ax, pl.ay); pl.state = f & 1024 ? 'skid' : Math.hypot(q.vx, q.vy) > 3 ? 'move' : 'idle'; pl.wasSprint = !!(f & 32); g.ads = !!(f & 1); g.trig = false;
        G.melee.m.st = Math.max(60, G.melee.m.st || 0); G.melee.step(dt); if (pl.shove) G.stepShove(dt); pl.toss = Math.max(0, (pl.toss || 0) - dt); if (pl.nade) pl.nade.t += dt;
        pl.anim = q.anim; pl.frame = q.frame; pl.phase = q.phase; if (pl.use) { pl.use.t += dt; G.useLooks(dt); if (pl.use && pl.use.t >= pl.use.dur) pl.use = null; }
        G.mySteps(dt); G.moveLooks(dt, !n.foe); G.updateGun(dt); g.sup = 0; G.dress();
      })); } finally { N.show = false; }
    };
    // N.replay: something somebody told us happened, done as it is. N.show: a puppet going through the motions, which change nothing by themselves
    const fall = (pl, f) => { N.replay = true; try { fall1(pl, f); } finally { N.replay = false; } }, fall1 = (pl, f) => { const F = pl.net.falls; pl.net.falls = null; pl.down = null; const ok = F && now() - F.at < 1500 ? G.ragdoll(pl.x - F.d[0] / 10, pl.y - F.d[1] / 10, F.d[2] / 10, F.d[3]) : G.ragdoll(pl.x - pl.ax * 8, pl.y - pl.ay * 8, 0.6); if (!ok) pl.down = {t: 0, still: 0, pow: 0}; pl.down.dead = !!(f & 8); };
    function addPuppet(q) { const I = new G.Inv.Inventory(); invIn(I, q.inv); const w = G.addPerson(q.x, q.y, {id: 'p' + q.id, name: q.name, team: q.team, inv: I, look: q.look}); if (!w) return null; w.nid = q.id; w.net = {buf: [], fall, falls: null, foe: q.foe}; if (q.fk) w.fk = q.fk; if (N.role === 'server' && q.mk) w.marks = q.mk.map(m => [now(), m]); if (N.role === 'client') { if (!q.foe) G.cleanSkin(w); for (const m of q.mk || []) G.paint(w, m); } return w; }
    /** what he did, done by his puppet */
    const ACT = {
      sh: (d, pl) => { const g = G.gun, it = pl.inv.hand, K = G.gunOf(it); if (!K || pl.down) return; if (g.act) G.cancelGunAct(); pl.use = null; pl.shove = null; g.cd = 0; g.cycleT = 0; g.raise = 1; g.adsK = d && d[2] ? 1 : g.adsK; if (d) { it.mode = d[0]; pl.ax = Math.cos(d[1] / 1000); pl.ay = Math.sin(d[1] / 1000); if (d[3] !== undefined) { pl.drive.tx = pl.x + d[3]; pl.drive.ty = pl.y + d[4]; } G.aimRay(); } if (K.feed === 'shells') return; if (!G.roundReady(it, K)) { it.chamber = true; if (it.mag) it.mag.rounds = Math.max(3, it.mag.rounds); if ('rounds' in it) it.rounds = Math.max(2, it.rounds); } G.fireGun(); g.burst = 0; },
      rl: () => { if (!G.gun.act) G.startReload(); }, sv: (d, pl) => { pl.shoveCd = 0; pl.shove = null; G.startShove(); }, kk: (d, pl) => { const q = G.doorById(d); pl.shove = null; if (q) G.startKick(q); }, mp: () => G.melee.press(), mr: () => G.melee.release(), pa: () => { G.melee.m.parryCd = 0; G.melee.parry(); }, un: () => G.melee.unguard(),
      us: (d, pl) => { const it = [...pl.inv.all()].find(q => q.id === d); if (it && !G.Inv.DEFS[it.key].revive) G.startUse(G.findPlace(it), true); }, uc: () => G.cancelUse(), ar: () => { if (G.pl.nade) G.putBack(); G.armNade(); }, pb: () => G.putBack(), nt: (d, pl) => { if (!pl.nade) G.armNade(); if (pl.nade) { pl.nade.fuse = d[3]; G.tossNade([d[0], d[1], d[2]]); } }, sl: (d, pl) => G.lob(d),
      jo: d => G.jolt(d), bo: d => G.goOff(d[0], d[1], d[2]), pm: () => G.pump(), ow: d => G.owLooks(d), bs: d => G.bodySnd(d), lg: d => { const w = G.folk.find(q => q.nid === d); if (w) G.lug(w); }, ld: d => G.putDown(!!d), lt: d => G.throwOff([d[0], d[1], d[2]], d[3]), bl: (d, pl) => { pl.nade = null; G.blastSoon(d[0], d[1], d[2]); },
      dn: (d, pl, tag) => { const n = pl.net; if (tag !== undefined && N.role === 'client') { if (pl.down) return; n.falls = {d, at: now()}; fall(pl, 4); n.hold = now() + LATE + 600; n.fell = now(); return; } n.falls = {d, at: now()}; },          // (a bomb, a shot, a blow: he falls the moment it's known, not a tenth of a second later with everything else)
    };
    const replay = (w, kind, d, tag) => { const f = ACT[kind]; if (!f || !w._) return; if (tag !== undefined && kind === 'bs' && openOf(w, tag)) return; if (kind === 'ow' && N.role === 'client') { const n = w.net; if (now() - (n.owPre || -1e9) < 1200) { n.owPre = 0; return; } if (n.ow) owNow(w, n.ow.d); n.ow = {d, at: now()}; return; } N.show = true; try { N.by(w, () => G.as(w, () => f(d, G.pl, tag))); } catch (e) { N.lastError = kind + ': ' + (e && e.stack || e); } N.show = false; };

    // ================================================================ hurting somebody who is run elsewhere: he does it to himself
    /** kind: b bullet, m blade or bat, p pushed, x anything by name */
    N.hurt = (w, kind, d) => {
      if (N.guess) return undefined; const hits = kind === 'b' || kind === 'm'; if (hits) d.push(1 + (Math.random() * 1e9 | 0)); if (N.role === 'client') { if (link) say(link, ['h', w.nid, kind, d]); return hits ? seenHit(w, kind, d, G.ME) : undefined; }
      if (w.net && w.net.P) { say(w.net.P, ['h', kind, d]); if (hits) all(['hl', w.nid, kind, d], w.net.P, w.x, w.y); } return undefined;
    };
    /** the hit as it looks, on whoever isn't run here */
    const seenHit = (w, kind, d, by) => N.hit(w, d[d.length - 1], () => kind === 'b' ? G.shotBy(d) : G.struckBy(d, by || null));
    const HURT = {
      b: d => N.hit(G.ME, d[7], () => G.shotBy(d)), m: d => N.hit(G.ME, d[6], () => G.struckBy(d, G.folk.find(w => w.nid === d[0]))), p: d => { G.ME.vx += d[0]; G.ME.vy += d[1]; }, c: d => G.bounce(d), t: d => G.treated(d[0], d[1]),
    };

    // ================================================================ zombies: each is run by one computer. Whoever does something to one that is run elsewhere says so
    const OPS = {
      zd: (i, d) => { G.horde.hp[i] -= d; if (G.horde.hp[i] <= 0) G.horde.hp[i] = 1; if (G.horde.kind[i] === 1) G.kans.hurt(i, d); }, zh: (i, vx, vy) => real.hit.call(G.horde, i, vx, vy), zs: (i, t) => { G.horde.stunCd[i] = 0; real.stun.call(G.horde, i, t); }, zv: (i, vx, vy) => real.shove.call(G.horde, i, vx, vy), zi: (i, s, t) => real.infect.call(G.horde, i, s, t),
      zm: (i, vx, vy) => { G.horde.vx[i] = vx; G.horde.vy[i] = vy; }, zu: (i, t, k) => { G.horde.mireT[i] = Math.max(G.horde.mireT[i], t); G.horde.mireK[i] = k; },
    };
    /** those shown here that somebody else runs (and, for somebody playing, the ones he runs himself: own) */
    const zeds = new Map(); N.zeds = zeds; const runs = new Map(); N.runs = runs;          // runs (the server): number -> {P who runs it, to who gets it next, at, on: he's begun}
    const mine = i => { if (!G.horde.own[i]) return false; const z = zeds.get(G.horde.uid[i]); return !(z && z.ghost); };
    /** to whoever runs it */
    const ask = (i, m) => { if (N.role === 'client') { if (link) say(link, m); } else { const r = runs.get(G.horde.uid[i]); if (r) say(r.P, m); } };
    let slowest = 0; const FAR_RUN = 128;          // (the longest ping among those who run zombies; a zombie that somebody playing runs, not the server)
    const lag = z => (N.role === 'client' && link && link.conn.rtt || 60) + LATE + 50 + (z && z.f & FAR_RUN ? slowest + 60 : 0);
    const looksWounded = (uid, hx, hy, p, part) => { const i = G.indexOf(uid); if (i >= 0) G.woundLooks(i, hx, hy, p, part); };
    /** the horde's own ways of being changed, looked after while there is a network */
    function takeHorde() {
      const H = G.horde; real = {hit: H.hit, stun: H.stun, shove: H.shove, infect: H.infect, killOne: H.killOne, kill: H.kill, stagger: H.stagger, spawn: G.rag.spawn};
      for (const [name, k] of [['hit', 'zh'], ['shove', 'zv'], ['stun', 'zs'], ['infect', 'zi']]) H[name] = function (i, ...a) {
        if (!N.mayZ(i)) return false; if (mine(i)) return real[name].call(H, i, ...a); ask(i, [k, H.uid[i], ...a.map(v => typeof v === 'number' ? R(v * 100) / 100 : v)]);
        const z = zeds.get(H.uid[i]); if (z && !z.ghost && N.role === 'client') { if (name === 'infect') return false; z.pred = true; z.hold = now() + lag(z); } return real[name].call(H, i, ...a);          // (and here it's played out at once)
      };
      H.killOne = function (i, out, remove) {
        if (!N.mayZ(i)) return 0; const u = H.uid[i]; dying = {uid: u}; zeds.delete(u); runs.delete(u); if (N.role === 'client') gone.set(u, now()); const n = real.killOne.call(H, i, out, remove), d = dying; if (n && N.role === 'server') dead.push(u);
        else Promise.resolve().then(() => { if (d && !d.sent) { d.sent = true; if (link) say(link, ['zk', d.uid]); } }); return n;
      };
      G.rag.spawn = function (...a) { if (dying && !dying.sent && !N.felling) { const m = a.map(v => R(v * 100) / 100); if (N.role === 'client') { dying.sent = true; if (link) say(link, ['zk', dying.uid, m]); } else { N.tell('zk', dying.uid, m); dying = null; } } return real.spawn.apply(this, a); };
      if (N.role === 'client') { H.stagger = () => {}; H.kill = () => 0; }
      else H.kill = function (x, y, r, out, remove) { const L = []; for (let i = 0; i < H.count; i++) L.push(H.uid[i]); const n = real.kill.call(H, x, y, r, out, remove); if (n) { const live = new Set(); for (let i = 0; i < H.count; i++) live.add(H.uid[i]); for (const u of L) if (!live.has(u)) { dead.push(u); runs.delete(u); zeds.delete(u); } } return n; };
    }
    function giveBack() { if (!real) return; const H = G.horde; for (const k of ['hit', 'stun', 'shove', 'infect', 'killOne', 'kill', 'stagger']) delete H[k]; delete G.rag.spawn; real = null; H.own.fill(1); runs.clear(); }
    let dying = null; const dead = [], gone = new Map();
    /** health off a zombie. The one who hit it takes it off his own at once, so what dies in front of him dies right then */
    N.hp = (i, d) => { if (!N.mayZ(i)) return false; G.horde.hp[i] -= d; if (!mine(i)) ask(i, ['zd', G.horde.uid[i], R(d * 10) / 10]); return true; };
    /** pushed along, without anything else happening to it */
    N.push = (i, vx, vy) => { if (N.role && N.mayZ(i) && !mine(i)) ask(i, ['zm', G.horde.uid[i], R(vx), R(vy)]); };
    N.sever = (i, part) => N.tell('zc', G.horde.uid[i], part);
    N.fell = (i, dx, dy, p, b) => { const z = zeds.get(G.horde.uid[i]); if (z) z.hold = now() + lag() + 100; N.tell('zf', G.horde.uid[i], R(dx * 1000), R(dy * 1000), R(p * 100) / 100, b); };
    N.wound = (i, hx, hy, p, part) => { scar(G.horde.uid[i], R(hx - G.horde.x[i]), R(hy - G.horde.y[i]), p, part); N.tell('zw', G.horde.uid[i], R(hx), R(hy), R(p * 100) / 100, part); };
    /** the wounds it has so far, for whoever only gets to see it later (the server) */
    const scars = new Map(); function scar(u, dx, dy, p, part) { if (N.role !== 'server') return; let L = scars.get(u); if (!L) scars.set(u, L = []); if (L.length < 9) L.push([dx, dy, R(p * 100) / 100, part || 0]); }

    // ---- one of them as it goes over the line: 16 bytes, both ways
    const ZSIZE = 16, ROOM = 70, DOORS = 64;
    function putZed(p, i, x0, y0) {
      const H = G.horde, a = H.anim[i], at = H.atk[i], door = !at && H.dAtk[i], r = N.role === 'server' && runs.get(H.uid[i]); p.u32(H.uid[i]); p.i16((H.x[i] - x0) * 8); p.i16((H.y[i] - y0) * 8); p.u8(a | (H.face[i] << 4) | (H.variant[i] << 6)); p.u8(cl(H.animT[i] * 50, 0, 255)); p.u8(((H.phase[i] % 8) + 8) % 8 * 31);
      p.u8((H.arm[i] ? 1 : 0) | (H.down[i] ? 2 : 0) | (H.madT[i] > 0 ? 4 : 0) | (H.stunT[i] > 0 ? 8 : 0) | (at << 4) | (door ? DOORS : 0) | (r && r.on ? FAR_RUN : 0)); p.u8(cl(Math.ceil(H.hp[i]), 0, 255)); p.u8(H.miss[i]);
      p.u8(H.shv[i] ? H.shv[i] << 6 | cl(R(H.shvT[i] * 50), 0, 63) : at || door ? ((Math.atan2(door ? H.dY[i] : H.atkY[i], door ? H.dX[i] : H.atkX[i]) / tau + 1) % 1) * 255 : cl(H.stunT[i] * 25, 0, 255)); p.u8(H.team[i]);
    }
    const sample = () => ({t: 0, x: 0, y: 0, a: 0, fc: 0, aT: 0, ph: 0, f: 0, e: 0});
    /** everything in a packet of them. src: whose clock its times are on */
    function zedsIn(u, t, src) {
      const x0 = u.i32() / 8, y0 = u.i32() / 8, n = u.u8(), T = now(), H = G.horde; for (let k = 0; k < n; k++) {
        const uid = u.u32(), x = x0 + u.i16() / 8, y = y0 + u.i16() / 8, a = u.u8(), aT = u.u8() / 50, ph = u.u8() / 31, f = u.u8(), hp = u.u8(), miss = u.u8(), e = u.u8(), team = u.u8(); if (gone.has(uid)) continue; let z = zeds.get(uid);
        if (src) { const r = runs.get(uid); if (!r || r.P !== src) continue; if (!r.on) { r.on = true; const i = G.indexOf(uid); if (i < 0) { runs.delete(uid); continue; } H.own[i] = 0; zeds.set(uid, z = fresh(uid)); z.kx = H.x[i] - x; z.ky = H.y[i] - y; z.src = src; } }
        if (z && z.own) continue; if (!z) zeds.set(uid, z = fresh(uid)); if (z.lt >= t) continue; z.h = (z.h + 1) % 10; if (z.n < 10) z.n++; z.lt = t; const s = z.s[z.h]; s.t = t; s.x = x; s.y = y; s.a = a & 15; s.fc = a >> 4 & 3; s.aT = aT; s.ph = ph; s.f = f; s.e = e; z.variant = a >> 6; z.f = f; z.hp = hp; z.miss = miss; z.team = team; z.seen = T; z.new = true;
      }
    }
    const fresh = uid => ({uid, s: Array.from({length: 10}, sample), h: -1, n: 0, lt: -1, kx: 0, ky: 0, pred: false, hold: 0, own: false, ghost: 0, aS: -1e9, hit: false, was: 0, wasV: 0, mad: 0, seen: now(), src: null, downT: 0, variant: 0, f: 0, hp: 100, miss: 0, team: 1, new: true});
    /** what can't be seen of one, when it's handed over. Numbers rounded, in this order */
    const HID = ['hp', 'team', 'home', 'gasT', 'madT', 'mad0', 'madCd', 'stamina', 'lungeCd', 'mireT', 'mireK', 'full', 'callT', 'stunCd', 'downCd', 'miss', 'nat', 'know', 'pack'], NOW = ['vx', 'vy', 'anim', 'animT', 'face', 'phase', 'variant', 'arm', 'atk', 'atkT', 'atkX', 'atkY', 'atkLive', 'atkCd', 'shv', 'shvT', 'slamT', 'stunT', 'sprinting', 'urgeT', 'braking', 'lungeT'];
    const packZ = i => { const H = G.horde, o = [H.uid[i], R(H.x[i] * 10) / 10, R(H.y[i] * 10) / 10]; for (const k of HID) o.push(R(H[k][i] * 100) / 100); for (const k of NOW) o.push(R(H[k][i] * 100) / 100); return o; };
    /** whole: also what it's in the middle of (otherwise that goes on from what is seen here) */
    const unpackZ = (i, m, whole) => { const H = G.horde; let k = 3; for (const q of HID) H[q][i] = m[k++]; if (whole) for (const q of NOW) H[q][i] = m[k++]; H.uid[i] = m[0]; if (H.team[i] !== 1) H.odd = Math.max(1, H.odd); H.nature(i); H.fX[i] = [0, -1, 1, 0][H.face[i]] || 0; H.fY[i] = [1, 0, 0, -1][H.face[i]] || 0; };

    /** those that others run, moved along to where they were a moment ago, and doing what they were doing. On the server too */
    const have = new Set();
    N.follow = dt => {
      const H = G.horde, t = now(), client = N.role === 'client', E = client ? G.eyeAt() : null; if (gone.size && (N.sweep = (N.sweep || 0) + dt) > 2) { N.sweep = 0; for (const [u, at] of gone) if (t - at > 6000) gone.delete(u); }
      if (client) { have.clear(); for (let i = 0; i < H.count; i++) have.add(H.uid[i]); for (const [uid, z] of zeds) if (!have.has(uid)) { if (z.own || z.ghost || !z.n) { zeds.delete(uid); continue; } if (t - z.seen > 1500 || H.count >= H.max) continue; const i = H.count++, s = z.s[z.h]; H._init(i, s.x, s.y); H.uid[i] = uid; H.nature(i); H.own[i] = 0; H.variant[i] = z.variant; H.arm[i] = z.f & 1; H.phase[i] = s.ph; } }
      for (let i = H.count - 1; i >= 0; i--) {
        const uid = H.uid[i], z = zeds.get(uid); if (!z) { if (client) H._remove(i); continue; } if (z.own) { if (client) continue; } const T = client ? clock() : t - (z.src.zoff || 0) - (z.src.wait || 70);
        if (z.ghost) { let first = 1e18; for (let k = 0; k < z.n; k++) if (z.s[k].t < first) first = z.s[k].t; if (T < first) { if (t - z.ghost > 1800) { zeds.delete(uid); G.lie(uid); H._remove(i); } continue; } z.ghost = 0; const s = at(z, T); z.kx = H.x[i] - s[0]; z.ky = H.y[i] - s[1]; H.own[i] = 0; }          // (it went on here till the other one's word for it came through)
        if (client && t - heardAt < 350 && t - z.seen > (Math.abs(H.x[i] - (E ? E[0] : G.ME.x)) < NEAR - 60 && Math.abs(H.y[i] - (E ? E[1] : G.ME.y)) < NEAR * 0.7 - 60 ? 700 : 2600)) { zeds.delete(uid); G.lie(uid); H._remove(i); continue; }
        H.own[i] = 0; const [x, y, s] = at(z, T), down = !!(z.f & 2);
        if (down && H.down[i]) { z.pred = false; z.downT = 0; G.lieAt(uid, x, y, dt); H.hp[i] = Math.min(H.hp[i], z.hp); continue; }
        if (down && t > z.hold) { if ((z.downT += dt) > 0.25) { z.downT = 0; N.replay = true; try { G.fellLooks(i, 0.01, 0.01, 0.25, 0); } finally { N.replay = false; } if (H.down[i]) continue; } } else z.downT = 0;
        if (!down && H.down[i]) { if (t < z.hold) continue; G.riseLooks(i); z.kx = H.x[i] - x; z.ky = H.y[i] - y; }
        // you did something to it just now: it does what it would do if you were alone. The same is on its way back from its own computer; when that has got as far, it takes over again
        if (z.pred) { if (H.coast(i, dt)) { z.hold = t + lag(z); continue; } if (t < z.hold) { H.vx[i] = H.vy[i] = 0; continue; } z.pred = false; z.kx = H.x[i] - x; z.ky = H.y[i] - y; }
        if (z.kx || z.ky) { const d = Math.hypot(z.kx, z.ky), m = d > 220 ? d : Math.min(d, Math.max(8, Math.min(d * (1 - Math.exp(-dt * 6)) / dt, d > 60 ? 260 : 85)) * dt), k = d > 0.3 ? (d - m) / d : 0; z.kx *= k; z.ky *= k; }          // (no quicker than it could have walked there)
        const ox = H.x[i], oy = H.y[i], nx = x + z.kx, ny = y + z.ky; if (dt > 0) { H.vx[i] = cl((nx - ox) / dt, -400, 400); H.vy[i] = cl((ny - oy) / dt, -400, 400); } H.x[i] = nx; H.y[i] = ny; wear(i, z, s, T, dt);
      }
      H._rebuildHash();
    };
    /** where it was at that time, and the last thing known about it by then */
    const AT = [0, 0, null]; function at(z, T) {
      let A = null, B = null; for (let k = 0; k < z.n; k++) { const s = z.s[k]; if (s.t <= T) { if (!A || s.t > A.t) A = s; } else if (!B || s.t < B.t) B = s; } if (!A) { AT[0] = B.x; AT[1] = B.y; AT[2] = B; return AT; }
      if (B) { const u = cl((T - A.t) / Math.max(1, B.t - A.t), 0, 1), far = Math.hypot(B.x - A.x, B.y - A.y) > 150; AT[0] = far ? B.x : A.x + (B.x - A.x) * u; AT[1] = far ? B.y : A.y + (B.y - A.y) * u; }
      else { AT[0] = A.x; AT[1] = A.y; if (A.a <= 2 && z.n > 1) { let C = null; for (let k = 0; k < z.n; k++) { const s = z.s[k]; if (s.t < A.t && (!C || s.t > C.t)) C = s; } const d = C ? A.t - C.t : 0, e = Math.min(T - A.t, 160); if (d > 15 && d < 300 && Math.hypot(A.x - C.x, A.y - C.y) < 40) { AT[0] += (A.x - C.x) / d * e; AT[1] += (A.y - C.y) / d * e; } } }          // (nothing newer yet: it walks on for a moment)
      AT[2] = A; return AT;
    }
    /** what it is doing, down to the sounds and the dust: the same things horde.js would have set going here */
    function wear(i, z, s, T, dt) {
      const H = G.horde, K = H.constructor.ATTACKS, f = s.f, a = s.a, on = cl((T - s.t) / 1000, 0, 0.3), aT = s.aT + on, ev = H.events, x = H.x[i], y = H.y[i]; H.face[i] = s.fc; H.miss[i] |= z.miss; if (!z.miss) H.miss[i] = 0; if (z.new) { H.hp[i] = now() > z.hold ? z.hp : Math.min(H.hp[i], z.hp); z.new = false; } H.arm[i] = z.f & 1; H.team[i] = z.team; if (z.team !== 1) H.odd = Math.max(1, H.odd);
      H.stunT[i] = f & 8 ? Math.max(0.05, (s.e / 25 || 0.3) - on) : 0; H.atk[i] = f >> 4 & 3; const mad = z.f & 4 ? 1 : 0; if (mad !== z.mad) { z.mad = mad; if (H.onMad) H.onMad(i, !!mad); } H.madT[i] = mad ? Math.max(H.madT[i] - dt, 1.5) : 0;
      const v = Math.hypot(H.vx[i], H.vy[i]), ang = s.e / 255 * tau, ux = v ? H.vx[i] / v : 0, uy = v ? H.vy[i] / v : 0; H.shv[i] = 0; H.dAtk[i] = 0; let an = a;
      if (a === 8) { const st = s.e >> 6; H.shv[i] = st; H.shvT[i] = (s.e & 63) / 50 + on; if (st === 2 && z.wasV === 1) ev.push(['heels', x, y, ux, uy]); if (st === 2 && Math.random() < dt * 32) ev.push(['slide', x, y, ux, uy]); if (z.was !== 8 && st === 1) ev.push(['knock', x, y, ux, uy]); z.wasV = st; }
      else if (a === 9) { H.slamT[i] = Math.max(0, 0.3 - aT); if (z.was !== 9 && aT < 0.4) { const F = [[0, 1], [-1, 0], [1, 0], [0, -1]][s.fc]; G.slamLooks(i, F[0], F[1], 150); } }
      else if (a === 10 || a === 11 || a === 12) {
        const k = a === 12 ? 3 : a - 9; H.atkT[i] = aT; if (k < 3) {
          const start = s.t - s.aT * 1000; if (Math.abs(start - z.aS) > 180) z.hit = false; z.aS = start; const door = !!(f & DOORS); H.atkX[i] = Math.cos(ang); H.atkY[i] = Math.sin(ang);
          if (!z.hit && aT >= K[k].wind && aT < K[k].wind + K[k].live + 0.05) { z.hit = true; if (!door) { G.attackLooks(i, k, ang); if (k === 2) ev.push(['pushoff', x, y, H.atkX[i], H.atkY[i]]); } } if (k === 2 && aT > K[2].wind + K[2].live && v > 40 && Math.random() < dt * 14) ev.push(['slide', x, y, H.atkX[i], H.atkY[i]]);
        }
      } else if (a === 6 && z.was !== 6) ev.push(['brake', x, y, ux, uy]); else if (z.was === 6 && a !== 6 && v > 8) ev.push(['pushoff', x, y, ux, uy]);
      if (an === 0 && v > 22) an = 1; z.was = a; if (an !== H.anim[i]) { H.anim[i] = an; H.animT[i] = aT; } else H.animT[i] = an >= 3 ? aT : H.animT[i] + dt; if (v > 1) H.phase[i] += v * dt / ((an === 2 ? 40 : 26) * (H.gait[i] || 1));
    }

    // ================================================================ the server
    const players = new Map(); let next = 1, kitSent = 0; N.players = players;
    const freeId = () => { const used = new Set(G.folk.map(w => w.nid)); do { next = next % 250 + 1; } while (used.has(next)); return next; };
    N.serve = o => {
      N.role = 'server'; N.o = o; G.quiet(); takeHorde(); G.ME.hid = true; G.ME.safeT = 1e12; G.ME.nid = 0; players.clear(); dead.length = 0; zeds.clear(); runs.clear(); scars.clear(); N.t0 = now();
    };
    const env = () => ({light: G.light(), lf: G.fading ? G.fading() : 0, sky: G.skyState(), z: G.zedRules(), see: G.seeing(), ff: G.friendly(), std: G.stdTold ? G.stdTold() : null});
    /** somebody is at the door */
    N.arrive = conn => {
      const P = {conn, out: [], in: false, id: 0, name: '', key: '', w: null, zs: new Map(), at: now(), seen: new Set()}; conn.listen({msg: d => hear(P, d), close: why => leave(P, why)}); conn.send(JSON.stringify([['who', {v: N.o.v, name: N.o.name, id: N.o.id ? N.o.id() : ''}]])); setTimeout(() => { if (!P.in) conn.close('nothing said'); }, 20000);
    };
    function hello(P, q, clean) {
      const O = N.o; if (!(q.f !== undefined && O.f !== undefined ? q.f === O.f : q.v === O.v)) { P.conn.send(JSON.stringify([['no', 'The server has another version of the game.', O.v]])); return setTimeout(() => P.conn.close(), 300); } const ghost = [...players.values()].filter(p => p.key === q.key).length;          /* (you yourself, from before the line broke, don't take up a place) */ if (players.size - ghost >= O.max) { P.conn.send(JSON.stringify([['no', 'The server is full.']])); return setTimeout(() => P.conn.close(), 300); } if (O.banned && O.banned(q.key)) { P.conn.send(JSON.stringify([['no', 'The owner of this server does not let you in.']])); return setTimeout(() => P.conn.close(), 300); }
      let name = String(q.name || 'Player').replace(/[<>]/g, '').trim().slice(0, 16) || 'Player'; const base = name; for (let k = 2; [...players.values()].some(p => p.name === name); k++) name = base + ' ' + k; for (const p of players.values()) if (p.key === q.key) p.conn.close('came back');
      P.most = q.weak ? 24 : 60; P.key = String(q.key || ''); P.name = name; P.id = freeId(); P.admin = O.isAdmin(P.key, base); const old = clean ? null : O.saved(P.key), [x, y] = old ? [old.x, old.y] : G.spawnPoint(); const inv = old ? old.inv : q.inv;
      P.w = addPuppet({id: P.id, name, team: 0, look: q.look, inv, x, y, foe: false}); if (!P.w) return P.conn.close('no room'); P.w.net.P = P; P.w.net.buf.push({t: 0, at: now(), x, y, vx: 0, vy: 0, a: 1.57, tx: 0, ty: 40, anim: 'idle', frame: 0, phase: 0, f: 0, hp: old && old.hp || 100}); players.set(P.id, P); P.in = true;
      say(P, ['wel', {id: P.id, name, admin: P.admin, map: G.mapNow(), env: env(), t: now(), x, y, old: old ? {inv, hp: old.hp, food: old.food, water: old.water, dead: old.dead} : null, folk: G.folk.filter(w => w.nid && w !== P.w).map(describe), items: G.itemsOut(), doors: G.doorsOut(), works: G.worksOut(), server: O.name}]); if (O.came) O.came(P); all(['in', describe(P.w)], P); O.log(name + ' joined' + (P.admin ? ' (admin)' : '')); O.changed();
    }
    function leave(P, why) { if (!players.has(P.id) || players.get(P.id) !== P) return; players.delete(P.id); P.in = false; offTable(P); for (let i = 0; i < G.horde.count; i++) { const r = runs.get(G.horde.uid[i]); if (r && r.P === P) back(i, G.horde.uid[i]); } N.o.keep(P.key, saved(P)); G.removePerson(P.w); all(['out', P.id]); N.o.log(P.name + ' left' + (why && why !== 'closed' ? ' (' + why + ')' : '')); N.o.changed(); }
    /* How good somebody's line is: the ping, the longest wait between two of his messages (it wears off over a few seconds), how many get lost. He sends 30 a second. When the server itself stood still, nobody's line is to blame */
    let tickAt = 0, heldAt = -1e9; const POOR = {rtt: 140, gap: 250, lost: 0.16}, FINE = {rtt: 115, gap: 150, lost: 0.07};
    function feel(P, seq) {
      const t = now(), g = t - (P.fastAt || t); P.fastAt = t; if (P.wasSeq === undefined) P.wasSeq = seq; else if (seq > P.wasSeq) { const miss = Math.min(20, seq - P.wasSeq - 1); P.lost = (P.lost || 0) * Math.pow(0.985, miss + 1) + (1 - Math.pow(0.985, miss)); P.wasSeq = seq; } else P.lost = Math.max(0, (P.lost || 0) - 0.015);          /* (only overtaken, not lost) */
      if (t - tickAt > 120) heldAt = t; const own = t - heldAt < 400 ? 0 : g; P.gap = Math.max(own, (P.gap || 0) * Math.exp(-g / 2600)); P.wait = cl((P.wait || 70) + cl(70 + cl(P.gap - 70, 0, 110) - (P.wait || 70), -g * 0.03, g * 0.25), 70, 180);
    }
    /** a line that would make zombies jerk about for everybody else. Not good again before it has been good for a while */
    function poor(P, t) {
      const r = P.conn.rtt || 0; if (r > POOR.rtt || P.gap > POOR.gap || P.lost > POOR.lost) P.poorTill = t + 6000; P.poor = P.poorTill > t || !!P.poor && !(r < FINE.rtt && P.gap < FINE.gap && P.lost < FINE.lost); return P.poor;
    }
    /** is there anybody near enough to see what his line does to them? On his own he keeps them, whatever it's like: then nothing round him waits for the network */
    const company = P => { for (const Q of players.values()) if (Q !== P && Q.in && Q.w && Math.abs(eye(Q).x - P.w.x) < 1100 && Math.abs(eye(Q).y - P.w.y) < 800) return true; return false; };
    /** he has gone quiet: all of his at once, before anybody sees them stand still. They go on from where they were seen last */
    function takeAll(P, t) {
      const L = [], H = G.horde; for (let i = 0; i < H.count; i++) { const uid = H.uid[i], r = runs.get(uid); if (r && r.P === P) { back(i, uid); L.push(uid); } } if (L.length) say(P, ['z!', L]); P.poorTill = t + 6000;
    }
    function lines(t) {
      let most = 0; for (const P of players.values()) { if (!P.in || !P.w) continue; const quiet = t - (P.heard || 0); P.mute = quiet > 1500; if (quiet > 230 && t - heldAt > 400 && company(P)) takeAll(P, t); if (P.runsAny) most = Math.max(most, P.conn.rtt || 0); }
      if (t - pgAt > 2000) { pgAt = t; for (const uid of runs.keys()) if (G.indexOf(uid) < 0) { runs.delete(uid); zeds.delete(uid); } for (const P of players.values()) if (P.in) say(P, ['pg', R(most)]); }
    } let pgAt = 0;
    /** who runs which zombie: the nearest player who has it on his screen, so that a hit is felt at once. The ones nobody sees are run here: that spares everybody's computer, and nobody can tell. Never while it's in the middle of something */
    const sees = (P, i, more) => { const H = G.horde, x = H.x[i], y = H.y[i], V = P.view; return !!V && Math.abs(x - V[0]) < V[2] + more && Math.abs(y - V[1]) < V[3] + more || Math.hypot(P.w.x - x, P.w.y - y) < (V ? 240 : 420) + more; };
    let tGive = 0; const busy = i => { const H = G.horde; return H.atk[i] || H.shv[i] || H.dAtk[i] || H.down[i] || H.stunT[i] > 0 || H.anim[i] === 4; };
    function handOut(t) {
      lines(t); if (t - tGive < 200) return; tGive = t; const H = G.horde, L = [...players.values()].filter(P => P.in && P.w && t - (P.heard || 0) < 450 && !(P.idle > t)), BAD = new Set(L.filter(P => poor(P, t) && company(P))); for (const P of players.values()) { P.zg = 0; P.runsAny = false; } for (const r of runs.values()) r.P.runsAny = true;
      for (let near = 1; near >= 0; near--) for (let i = 0; i < H.count; i++) {
        if (!H.alive[i] || H.kind[i] || H.aloft[i] > 0) continue; const uid = H.uid[i], r = runs.get(uid); let b = null, bd = 1e9, md = 1e9; for (const P of L) { const d = Math.hypot(P.w.x - H.x[i], P.w.y - H.y[i]); if (r && r.P === P) md = d; if (d < bd && !BAD.has(P) && sees(P, i, 110)) { bd = d; b = P; } }
        if (N.keep && N.keep.has(uid)) { /* (in a scene: it does what the server tells it) */ if (r && r.on && !r.left) { r.left = t; say(r.P, ['z-', uid]); } else if (r && (r.left ? t - r.left > 900 : t - r.at > 2500)) back(i, uid); continue; }
        if (!r) { if (b && (!near || bd < 300) && b.zg < (b.most || 60) && !busy(i)) give(i, b, t); continue; } if (near) continue;
        if (!L.includes(r.P)) { if (r.P.in) takeAll(r.P, t); else back(i, uid); continue; } if (!r.on) { if (t - r.at > 2500) { r.P.idle = t + 15000; back(i, uid); } continue; } if (r.left) { if (t - r.left > 900) back(i, uid); continue; }
        if (!sees(r.P, i, 230) && (!busy(i) || md > 900) || b && b !== r.P && bd + 56 < md && !busy(i) || BAD.has(r.P)) { r.left = t; say(r.P, ['z-', uid]); }
      }
    }
    function give(i, P, t) { const H = G.horde, uid = H.uid[i]; if (P.zg !== undefined) P.zg++; runs.set(uid, {P, at: t, on: false, left: 0}); known1(P, i); say(P, ['z+', packZ(i)]); }
    /** it's run here again */
    function back(i, uid) { runs.delete(uid); zeds.delete(uid); G.horde.own[i] = 1; }
    /** what somebody has to know about one the first time he sees it: what it wears, the wounds it has */
    function known1(P, i) { const H = G.horde, uid = H.uid[i]; if (P.seen.has(uid)) return; P.seen.add(uid); if (H.kind[i]) say(P, ['ki', uid, G.kans.scraps.has(uid) ? 9 : G.kans.bosses.has(uid) ? 10 : H.kind[i], Math.round(H.tough[i] * 100) / 100]); if (H.kind[i] === 1) for (const m of G.kans.news(i)) say(P, ['kn', m]); { const q = H.kind[i] > 1 && G.tikis.shown(i); if (q) say(P, ['t5', q]); } if (H.arm[i]) { const K = G.kitOf(i); if (K) say(P, ['ak', uid, K]); } const L = scars.get(uid); if (L) say(P, ['zq', uid, L]); }
    const saved = P => ({name: P.name, x: R(P.w.x), y: R(P.w.y), inv: invOut(P.w.inv), hp: P.w.vit.hp, food: P.food || 80, water: P.water || 80, dead: !!(P.w.down && P.w.down.dead)}); N.savedOf = saved;
    function hear(P, d) {
      if (typeof d !== 'string') { if (P.in && new Uint8Array(d, 0, 1)[0] === 4) { talk(P, d); return; } if (P.in && new Uint8Array(d, 0, 1)[0] === 5) { onAir(P, d); return; } if (P.in && new Uint8Array(d, 0, 1)[0] === 3) { const u = new Unpack(d); u.u8(); const t = u.u32(), o = now() - t; P.heard = now(); if (P.zoff === undefined || o < P.zoff) P.zoff = o; else P.zoff += Math.min(o - P.zoff, 200) * 0.004; zedsIn(u, t, P); return; } if (P.in && d.byteLength >= PSIZE + 5) state(P, d); return; } let L; try { L = JSON.parse(d); } catch (e) { return; } if (!Array.isArray(L)) return;
      for (const m of L) { try { if (m[0] === 'hi') { if (!P.in && !P.w) welcome(P, m[1] || {}); } else if (P.in) (FROM[m[0]] || (OPS[m[0]] ? zop : NOPE))(P, m); } catch (e) { N.lastError = m[0] + ': ' + (e && e.stack || e); } }
    }
    const NOPE = () => {};
    /** let him in. If what's remembered about him is broken, he comes in as if he'd never been here, rather than never again */
    function welcome(P, q) {
      try { hello(P, q); } catch (e) { N.lastError = 'hi: ' + (e && e.stack || e); N.o.log((P.name || 'Somebody') + ' could not be let in with what he had (' + (e && e.message) + '). Trying without it'); if (P.w) G.removePerson(P.w); players.delete(P.id); P.w = null; P.in = false; try { hello(P, q, true); } catch (e2) { if (P.w) G.removePerson(P.w); players.delete(P.id); P.w = null; P.in = false; P.conn.send(JSON.stringify([['no', 'The server could not let you in: ' + (e2 && e2.message)]])); setTimeout(() => P.conn.close(), 300); } }
    }
    /** what his walkie picks up round him: to everybody, however far, as long as he holds it */
    function onAir(P, d) {
      const b = new Uint8Array(d); if (b.length < 13 || b.length > 600 || !G.radioHeld(P.w.inv) || P.w.down && (P.w.down.dead || P.w.down.ko)) return; const o = new Uint8Array(b.length + 1); o[0] = 5; o[1] = P.id; o.set(b.subarray(1), 2);
      for (const Q of players.values()) if (Q !== P && Q.in) Q.conn.fast(o.buffer); if (b[1] & 1 && now() - (P.airT || 0) > 300) { P.airT = now(); N.world(() => G.airNoise(P.w)); }
    }
    const isDead = P => !!(P.w.down && P.w.down.dead);
    /** something typed: 0 to whoever is near (how far depends on how it's written), 1 to everybody with a walkie talkie that's on, 2 the dead among themselves */
    function chat(P, m) {
      const text = G.tidy(m[1]), t = now(); if (!text || P.w.down && P.w.down.ko && !isDead(P)) return; P.chats = (P.chats || []).filter(q => t - q < 6000); if (P.chats.length >= 6) return; P.chats.push(t); const st = G.styled(m[3]), dead = isDead(P), radio = !dead && m[2] === 1 && G.radioIn(P.w.inv), mood = G.moodOf(text), far = G.reachOf(mood); N.o.log((dead ? '[dead] ' : radio ? '[radio] ' : '') + P.name + ': ' + text);
      for (const Q of players.values()) { if (!Q.in || Q === P) continue; if (dead) { if (isDead(Q)) say(Q, ['ct', P.id, text, 2, st]); continue; } const e = eye(Q), near = Math.hypot(e.x - P.w.x, e.y - P.w.y) < far; if (near || radio && G.radioIn(Q.w.inv)) say(Q, ['ct', P.id, text, radio ? near ? 3 : 1 : 0, st]); }
      if (!dead) N.world(() => G.spoken(P.w, text, mood));
    }
    /** a piece of what he says: to whoever is near enough to hear it, or to everybody if he speaks into a walkie talkie. Zombies and enemies hear it as well */
    function talk(P, d) {
      const b = new Uint8Array(d); if (b.length < 4 || b.length > 1500 || P.w.down && P.w.down.ko && !P.w.down.dead) return; const o = new Uint8Array(b.length + 1); o[0] = 4; o[1] = P.id; o.set(b.subarray(1), 2); if (isDead(P)) { for (const Q of players.values()) if (Q !== P && Q.in && isDead(Q)) Q.conn.voice(o.buffer); return; } const radio = G.radioHeld(P.w.inv);
      for (const Q of players.values()) if (Q !== P && Q.in && (radio || Math.abs(eye(Q).x - P.w.x) < 1000 && Math.abs(eye(Q).y - P.w.y) < 1000)) Q.conn.voice(o.buffer); if (b[1] & 1 && now() - (P.loudT || 0) > 300) { P.loudT = now(); N.world(() => G.noise(P.w, b[2] / 255)); }
    }
    function state(P, d) { const u = new Unpack(d); if (u.u8() !== 2) return; const seq = u.u32(); feel(P, seq); if (P.seq !== undefined && seq <= P.seq) return; P.seq = seq; P.heard = now(); const q = getPerson(u); q.at = now(); q.t = 0; P.w.net.buf.push(q); }
    /** something done to a zombie by somebody playing: done here if it's run here, otherwise passed on to whoever runs it */
    function zop(P, m) { const i = G.indexOf(m[1]); if (i < 0) return; const r = runs.get(m[1]); if (r && r.on) { if (r.P !== P) say(r.P, m); return; } N.zed(() => OPS[m[0]](i, ...m.slice(2))); }
    /** something everybody sees: knocked over, a part off. Whoever runs it does it, the rest show it */
    function zshow(P, m) { const i = G.indexOf(m[1]); all(m, P); if (i >= 0) falls(i, m); }
    function falls(i, m) { N.replay = true; try { if (m[0] === 'zf') { const z = zeds.get(m[1]); if (z) z.hold = now() + 450; G.fellLooks(i, m[2] / 1000, m[3] / 1000, m[4], G.horde.own[i] ? m[5] : 0); } else { G.horde.miss[i] |= 1 << m[2]; if (N.role === 'client') { G.horde.miss[i] &= ~(1 << m[2]); G.severLooks(i, m[2]); } } } finally { N.replay = false; } }
    /** built things: told by whoever did it, done here, passed on */
    const WORKS = ['w+', 'wb', 'wx', 'wh', 'ws', 'wt', 'wa'], built = (P, m) => { all(m, P); N.by(null, () => G.work(m[0], m.slice(1))); };
    /** boxes: one version of what's inside. Whoever changes an older one has to put back what he took */
    const boxVer = new Map(), boxOf = k => { const p = G.boxFind(k); return p && p.slots ? p : null; }, showBox = (P, k, no) => { const p = boxOf(k); if (p) say(P, ['bs', k, p.slots, boxVer.get(k) || 0, no ? 1 : 0]); };
    // ---- map tables: the sheet lies on the table, here. Whoever stands at one hears of every change to it at once
    const atTable = id => [...players.values()].filter(o => o.in && o.table === id), tableSay = (id, m, not) => { for (const o of atTable(id)) if (o !== not) say(o, ['mt', id, m]); }, whoAt = id => { const L = atTable(id); for (const o of L) say(o, ['mt', id, ['n', L.filter(q => q !== o).map(q => [q.id, q.name])]]); }, offTable = P => { const id = P.table; if (!id) return; P.table = 0; whoAt(id); };
    function table(P, m) {
      const id = m[1] | 0, k = m[2] && m[2][0]; if (k === 'c') { offTable(P); return; } const p = G.byWork(id), S = p && G.sheetOf(p); if (!S || Math.hypot(p.x - P.w.x, p.y - P.w.y) > 130) { offTable(P); return; }
      if (k === 'o') { offTable(P); const D = window.Sheet.merge(S, m[2][1] || {}); P.table = id; say(P, ['mt', id, ['o', window.Sheet.out(S)]]); for (const q of D) tableSay(id, q, P); whoAt(id); return; } if (P.table !== id) return;
      if (window.Sheet.apply(S, m[2])) tableSay(id, m[2], P);
    }
    const FROM = {
      mt: table,
      vw: (P, m) => { P.view = m.slice(1, 5).map(Number); if (P.view.some(v => !isFinite(v))) P.view = null; },
      pk: (P, m) => { const p = G.boxFind(m[1]); say(P, ['pk', m[1], p && p.slots ? p.slots.filter(Boolean).length : 0]); },
      bo: (P, m) => { P.box = m[1]; showBox(P, m[1]); }, bc: P => { P.box = null; }, bs: (P, m) => { const k = m[1], p = boxOf(k), v = boxVer.get(k) || 0; if (!p) return; if (m[3] !== v || !Array.isArray(m[2])) { showBox(P, k, true); return; } for (let i = 0; i < p.slots.length; i++) p.slots[i] = m[2][i] || null; boxVer.set(k, v + 1); say(P, ['bv', k, v + 1]); for (const o of players.values()) if (o !== P && o.in && o.box === k) showBox(o, k); },
      tk: (P, m) => { const w = G.folk.find(q => q.nid === m[1]); if (!w) return; const L = [...w.inv.all()], it = L.find(q => q.id === m[2]); if (!it) { say(P, ['i!', m[2]]); return; } if (m[3] > 0) { it.n = m[3]; w.inv.ver++; } else w.inv.lose(it); if (w.net && w.net.P) { say(w.net.P, ['tk', m[2], m[3]]); all(['iv', w.nid, invOut(w.inv)], w.net.P); } },
      vg: (P, m) => { if (P.conn.voiced) P.conn.voiced(+m[1] || 0); },
      see: (P, m) => { P.eye = Number.isFinite(m[1]) && Number.isFinite(m[2]) ? {x: m[1], y: m[2]} : null; }, bd: (P, m) => { bodyIn(P.w, m[1]); for (const o of players.values()) if (o !== P && o.in && Math.abs(o.w.x - P.w.x) < 460 && Math.abs(o.w.y - P.w.y) < 330) say(o, ['bd', P.id, m[1]]); }, st: (P, m) => { markIn(P.w, m[1]); all(['st', P.id, ...m.slice(1, 3)], P); }, gs: (P, m) => all(['gs', P.id, ...m.slice(1, 4)], P, P.w.x, P.w.y),
      a: (P, m) => { if (P.w._) { replay(P.w, m[1], m[2], m[3]); all(['a', P.id, ...m.slice(1, 4)], P, P.w.x, P.w.y); } },
      /** somebody whose time to be saved is over comes back on the other side (Standard mode) */
      ris: P => { const q = G.riseAgain && G.riseAgain(P.w); if (!q) return; P.w.team = 1; P.w.undead = P.w.half = true; P.w.look = q.look; invIn(P.w.inv, JSON.parse(JSON.stringify(q.inv))); P.w.x = q.x; P.w.y = q.y; all(['out', P.id, 1], P); all(['in', describe(P.w)], P); say(P, ['ris', q]); if (N.o.log) N.o.log(P.name + ' came back as a zombie'); },
      ga: (P, m) => { if (G.games) G.games.act(P.w, String(m[1]), ...m.slice(2, 8)); },
      vot: (P, m) => { if (N.o.vote) N.o.vote(P, String(m[1]), String(m[2])); },
      tr: (P, m) => { const q = G.tradeSays(P.w, m[1]); if (q) say(P, ['trd', q]); }, tg: (P, m) => { const L = v => (Array.isArray(v) ? v : []).slice(0, 60), got = G.tradeDeal(P.w, m[1], L(m[2]), L(m[3]), !!m[4]); say(P, ['trk', got]); const q = G.tradeSays(P.w, m[1]); if (q) say(P, ['trd', q]); },
      t5: (P, m) => { const q = m[1]; if (!q || !['got', 'caught', 'struck', 'turned', 'free'].includes(q[1])) return; if (q[1] === 'got' && q[2] !== P.id || q[1] === 'caught' && q[7] !== P.id) return; if (q[1] === 'got') all(m, P); N.zed(() => G.tikis.hear(q)); },
      kn: (P, m) => { if (m[1] && m[1][1] === 'shot' && Number.isFinite(m[1][2])) { N.zed(() => G.kans.hear([m[1][0], 'shot', m[1][2]])); return; } if (m[1] && m[1][1] === 'turned' && m[1][2] === P.id) { N.zed(() => G.kans.hear(m[1])); return; } if (m[1] && m[1][1] === 'got' && m[1][2] === P.id) { all(m, P); N.zed(() => G.kans.hear(m[1])); } }, zf: zshow, zc: zshow, zb: (P, m) => { all(m, P, P.w.x, P.w.y); const w = G.folk.find(q => q.nid === m[2]); if (w && !w.net) N.zed(() => G.bite(m[1], w, m[3])); }, ta: (P, m) => all(m, P), ak: (P, m) => { all(m, P); G.kitIn(m[1], m[2]); },
      /** what became of the ones he ran on while nothing of his got through */
      zy: (P, m) => { for (const [uid, hp, miss] of m[1] || []) { const i = G.indexOf(uid); if (i < 0) continue; const r = runs.get(uid); if (r && r.P !== P) say(r.P, ['zd', uid, Math.max(0, G.horde.hp[i] - hp)]); else G.horde.hp[i] = Math.max(1, Math.min(G.horde.hp[i], hp)); G.horde.miss[i] |= miss; } }, sp: (P, m) => { P.spot = !!m[1]; },
      'z=': (P, m) => { const r = runs.get(m[1][0]), i = G.indexOf(m[1][0]); if (!r || r.P !== P || i < 0) return; back(i, m[1][0]); unpackZ(i, m[1], true); },
      zk: (P, m) => { const i = G.indexOf(m[1]); runs.delete(m[1]); zeds.delete(m[1]); scars.delete(m[1]); if (i < 0) return; const o = []; real.killOne.call(G.horde, i, o, true); P.w.life.kills++; if (m[2]) real.spawn.apply(G.rag, m[2]); all(['zk', m[1], m[2] || 0], P); },
      od: (P, m) => { const o = m[1]; if (!o || typeof o !== 'object' || now() - (P.odT || 0) < 250) return; P.odT = now(); o.by = P.id; o.n = P.name; G.orders('od', o); all(['od', o], P); }, cw: (P, m) => { const L = Array.isArray(m[2]) ? m[2].slice(0, 12) : []; G.orders('cw', P.id, L); all(['cw', P.id, L], P); },
      zw: (P, m) => { all(m, P); const i = G.indexOf(m[1]); if (i >= 0) scar(m[1], m[2] - R(G.horde.x[i]), m[3] - R(G.horde.y[i]), m[4], m[5]); },
      ct: chat, sy: (P, m) => { const q = m[1]; if (!Array.isArray(q) || q.length > 6 || q[0] !== 'm' || now() - (P.sayT || 0) < 250) return; P.sayT = now(); all(['sy', P.id, q], P, P.w.x, P.w.y, 640); },
      iv: (P, m) => { invIn(P.w.inv, m[1]); all(['iv', P.id, m[1]], P); }, lk: (P, m) => { P.w.look = m[1]; P.w.inv.ver++; all(['lk', P.id, m[1]], P); }, vt: (P, m) => { P.food = m[1]; P.water = m[2]; },
      h: (P, m) => { const w = G.folk.find(q => q.nid === m[1]); if (!w) return; const hits = (m[2] === 'b' || m[2] === 'm') && Array.isArray(m[3]); if (hits) { const by = m[2] === 'b' && m[3][1] ? G.folk.find(q => q.nid === m[3][1]) || P.w : P.w; w.hitBy = {n: by.nid, w: by, k: m[2] === 'b' ? String(m[3][0]).slice(0, 20) : by.inv.hand && by.inv.hand.key || '', t: performance.now()}; } if (w.net && w.net.P) say(w.net.P, ['h', m[2], m[3]]); if (hits) for (const Q of players.values()) if (Q.in && Q !== P && Q.w !== w && Math.abs(eye(Q).x - w.x) < FAR && Math.abs(eye(Q).y - w.y) < FAR) say(Q, ['hl', w.nid, m[2], m[3]]); if (w.net && w.net.P) return; except = P; try { N.by(null, () => G.as(w, () => HURTFOE[m[2]] && HURTFOE[m[2]](m[3], P.w))); } finally { except = null; } },
      fg: (P, m) => { const k = m[1] | 0, e = G.lampPos(k), how = m[2] === 'apart' ? 'apart' : 'hands'; if (e && Math.hypot(e[0] - P.w.x, e[1] - P.w.y) < 120 && G.decorDown(k, how)) all(['fg', k, how], P); }, fh: (P, m) => { const k = m[1] | 0, e = G.lampPos(k), d = Math.min(400, +m[2] || 0); if (e && Math.hypot(e[0] - P.w.x, e[1] - P.w.y) < 120) N.by(null, () => G.decorHurt(k, d)); },
      lx: (P, m) => { const k = m[1] | 0, e = G.lampPos(k); if (e && Math.hypot(e[0] - P.w.x, e[1] - P.w.y) < 1200 && G.lampDown(k)) all(['lx', k], P); }, ds: (P, m) => { const d = G.doorById(m[1]); if (!d) return; except = P; try { N.by(null, () => G.strikeDoor(d, m[2])); } finally { except = null; } }, dd: (P, m) => { const d = G.doorById(m[1]); if (!d || Math.hypot(d.cx - P.w.x, d.cy - P.w.y) > 80) return; except = P; try { N.by(null, () => G.doorAct(d, m[2], m[3])); } finally { except = null; } all(m, P); },
      gl: (P, m) => { const w = G.pane(m[1], m[2]); if (w) N.by(null, () => G.breakGlass(w, m[3], m[4], m[5] / 100, m[6] / 100, m[7])); },
      'i+': (P, m) => { const q = m[2]; if (!q || !G.Inv.DEFS[q.it.key]) return; const e = G.itemIn(q); e.nid = ++itemN; q.n = e.nid; say(P, ['i=', m[1], e.nid]); all(['i+', q], P); }, 'i-': (P, m) => { const e = G.items.find(q => q.nid === m[1]); if (!e) { say(P, ['i!', m[2]]); return; } if (m[3] > 0) { e.it.n = m[3]; all(['in#', m[1], m[3]], P); return; } G.removeItem(e); all(['i-', m[1]], P); },
      /** what he did so far, somebody he likes, and that he's ready for the next run: host.js knows what to do with it */
      ty: (P, m) => { P.got = m[1]; P.honor = Math.max(0, Math.min(1e9, +m[2] || 0)); }, yo: (P, m) => { if (N.o.like) N.o.like(P, m[1] | 0); }, rdy: P => { if (N.o.ready) N.o.ready(P); },
      ran: (P, m) => { if (N.o.ran) N.o.ran(P, m[1], String(m[2] || '').slice(0, 600)); }, cmd: (P, m) => { if (!P.admin) { say(P, ['con', 'Only the owner and admins can use commands.']); return; } N.o.log(P.name + ': ' + m[1]); say(P, ['con', N.o.run(String(m[1]).slice(0, 300), P)]); },
    };
    for (const k of WORKS) FROM[k] = built;
    /** hits on somebody the server runs (an enemy) */
    const HURTFOE = {b: d => N.hit(G.pl, d[7], () => G.shotBy(d)), m: (d, by) => N.hit(G.pl, d[6], () => G.struckBy(d, by)), p: d => { G.pl.vx += d[0]; G.pl.vy += d[1]; }, c: d => G.bounce(d), t: d => G.treated(d[0], d[1])};
    let itemN = 0; N.itemId = () => ++itemN;

    function serverTick(dt) {
      const t = now(), H = G.horde; if (tickAt && t - tickAt > 150) heldAt = t; tickAt = t; for (const w of G.folk) if (!w.net && w !== G.ME && !w.nid) { w.nid = freeId(); w.fk = w.fk || 0; all(['in', describe(w)]); w.nver = w.inv.ver; } else if (!w.net && w !== G.ME && w.nver !== w.inv.ver && (w.nverT = (w.nverT || 0) - dt) <= 0) { w.nver = w.inv.ver; w.nverT = 0.5; all(['iv', w.nid, invOut(w.inv)]); }
      for (const id of [...known.keys()]) if (!G.folk.some(w => w.nid === id)) { const w = known.get(id); known.delete(id); all(['out', id, w && w.laid ? 1 : 0]); } for (const w of G.folk) if (w.nid && !w.net) known.set(w.nid, w);
      if (doorsNew.size) for (const [d, at] of doorsNew) if (t - at > 400) { doorsNew.delete(d); if (!d.gone) all(['do', G.doorOut(d)]); }
      envLook(dt); if (dead.length) { for (const u of dead) scars.delete(u); all(['zx', dead.splice(0)]); } handOut(t); if (t - tSnap < 1000 / HZ) return; tSnap = Math.max(t - 30, tSnap + 1000 / HZ); N.tick = (N.tick || 0) + 1;
      for (const P of players.values()) { if (!P.in) continue; sendPeople(P, t); sendZeds(P, t); flush(P); }
    }
    /** a door that moved: how it is in the end, once it has settled, so everybody has the same */
    const doorsNew = new Map(); N.doorDirty = d => doorsNew.set(d, now());
    const known = new Map();
    function sendPeople(P, t) { const L = G.folk.filter(w => w.nid && (w !== P.w || P.spot) && (w === P.w || N.tick % 10 === P.id % 10 || Math.abs(w.x - eye(P).x) < FAR && Math.abs(w.y - eye(P).y) < FAR * 0.7)); const p = new Pack(6 + L.length * PSIZE); p.u8(1); p.u32(t); p.u8(L.length); for (const w of L) putPerson(p, w); P.conn.fast(p.done()); }
    const zq = new Int32Array(6000);
    /** the zombies round him: those he can see every time, those further off now and then */
    function sendZeds(P, t) {
      const H = G.horde; if (!H.count) return; const x0 = eye(P).x, y0 = eye(P).y, far = N.tick % 5 === P.id % 5, r = far ? FAR : NEAR, n = H.query(x0 - r, y0 - r * 0.7, x0 + r, y0 + r * 0.7, zq); let k = 0;
      let m = 0; for (let q = 0; q < n; q++) { const r = runs.get(H.uid[zq[q]]); if (!(r && r.P === P && r.on)) zq[m++] = zq[q]; }          // (not the ones he runs himself)
      while (k < m) { const c = Math.min(ROOM, m - k), p = new Pack(16 + c * ZSIZE); p.u8(3); p.u32(t); p.i32(x0 * 8); p.i32(y0 * 8); p.u8(c); for (let q = 0; q < c; q++, k++) { known1(P, zq[k]); putZed(p, zq[k], x0, y0); } P.conn.fast(p.done()); }
    }

    // ================================================================ somebody playing
    let viewT = 0, viewWas = null, seeing = false, seeT = 0, link = null, offset = null, seq = 0, tSend = 0, invVer = -1, invT = 0, lookWas = '', vitT = 0, tZed = 0, nZed = 0; const waiting = new Map();
    const clock = () => now() - (offset || 0) - LATE; N.clock = clock;
    /** what time it is there: the quickest message is the truest */
    const tick = t => { const o = now() - t; if (offset === null) offset = o; else if (o < offset) offset += (o - offset) * 0.25; else offset += Math.min(o - offset, 200) * 0.004; };
    /** go in: conn is open. Resolves when the server has let us in */
    N.enter = (conn, me) => new Promise((ok, no) => {
      link = {conn, out: []}; let inside = false; conn.listen({close: why => { if (!inside) no(new Error('The server closed the connection.')); else if (link && link.conn === conn) N.lost(why); }, msg: d => {
        if (typeof d !== 'string') { if (inside) fromFast(d); return; } let L; try { L = JSON.parse(d); } catch (e) { return; }
        for (const m of L) { if (m[0] === 'who') { (async () => { const k = typeof me.key === 'function' ? await me.key(m[1].id) : me.key; conn.send(JSON.stringify([['hi', {...me, key: k}]])); })().catch(no); continue; } if (m[0] === 'no') { no(Object.assign(new Error(m[1]), {v: m[2]})); conn.close(); return; } if (m[0] === 'wel') { inside = true; offset = null; tick(m[1].t); settle(m[1]); ok(m[1]); continue; } if (inside) { try { (TO[m[0]] || NOPE)(m); } catch (e) { N.lastError = m[0] + ': ' + (e && e.stack || e); } } }
      }});
    });
    function settle(q) {
      giveBack(); spotAsked = false; spots.length = 0; slowest = 0; heardAt = now(); N.role = 'client'; N.id = q.id; N.admin = q.admin; N.name = q.name; N.server = q.server; zeds.clear(); gone.clear(); waiting.clear(); G.workIds(q.id * 1e7 + Math.floor(Math.random() * 1e5) * 10); G.Inv.ids(q.id * 1e8 + Math.floor(Math.random() * 1e6) * 10); N.world(() => { G.goMap(q.map); G.setEnv(q.env); }); takeHorde(); const ME = G.ME; ME.nid = q.id; ME.name = q.name; ME.x = q.x; ME.y = q.y; G.lookAtMe(); G.cleanSkin(ME);
      if (q.old) try { invIn(ME.inv, q.old.inv); G.healTo(q.old); } catch (e) { N.lastError = 'old: ' + (e && e.stack || e); } if (!q.old) G.roundStart(); G.itemsIn(q.items); G.worksIn(q.works); G.doorsIn(q.doors); for (const w of q.folk) addPuppet(w); invVer = ME.inv.ver; say(link, ['iv', invOut(ME.inv)]); lookWas = '';
    }
    N.leave = why => { if (!N.role) return; const r = N.role; N.role = ''; giveBack(); if (r === 'client') { const l = link; link = null; if (l) l.conn.close(why || 'closed'); zeds.clear(); for (const w of G.folk.slice()) if (w.net) G.removePerson(w); G.ME.nid = 0; } else { for (const P of players.values()) P.conn.close('the server stopped'); players.clear(); } N.admin = false; };
    N.lost = why => { const l = link; link = null; N.role = ''; giveBack(); zeds.clear(); for (const w of G.folk.slice()) if (w.net) G.removePerson(w); if (l) l.conn.close(); if (N.onLost) N.onLost(why); };
    const person = id => G.folk.find(w => w.nid === id && w !== G.ME);
    const TO = {
      in: m => { const w = person(m[1].id); if (w) G.removePerson(w); if (m[1].id !== N.id) addPuppet(m[1]); }, out: m => { const w = person(m[1]); if (w) { if (m[2]) G.as(w, () => G.leaveBody()); G.removePerson(w); } }, st: m => { const w = person(m[1]); if (w) told(w, m[2], m[3]); }, gs: m => { const w = person(m[1]); if (w && w.net) settle1(w, m[2], m[4]); }, hl: m => { const w = person(m[1]); if (w) seenHit(w, m[2], m[3], m[2] === 'm' ? G.folk.find(q => q.nid === m[3][0]) : null); }, a: m => { const w = person(m[1]); if (w) replay(w, m[2], m[3], m[4]); }, iv: m => { const w = person(m[1]); if (w) invIn(w.inv, m[2]); }, lk: m => { const w = person(m[1]); if (w) { w.look = m[2]; w.inv.ver++; } },
      h: m => { if (HURT[m[1]]) G.as(G.ME, () => HURT[m[1]](m[2])); },
      /** this one is yours now: it goes on from what you see of it */
      'z+': m => { const q = m[1], uid = q[0], H = G.horde; if (gone.has(uid)) return; let i = G.indexOf(uid), z = zeds.get(uid); const isNew = i < 0; if (isNew) { if (H.count >= H.max) return; i = H.count++; H._init(i, q[1], q[2]); H.uid[i] = uid; } if (!z) zeds.set(uid, z = fresh(uid)); const hit = z.hit; unpackZ(i, q, isNew); if (!isNew && (H.atk[i] === 1 || H.atk[i] === 2) && hit) H.atkLive[i] = 1; H.own[i] = 1; H.dAtk[i] = 0; z.own = true; z.ghost = 0; z.pred = false; z.n = 0; z.h = -1; z.lt = -1; z.kx = z.ky = 0; },
      /** and now somebody else's: here it goes on till the first word from him */
      t5: m => N.zed(() => G.tikis.hear(m[1])), kn: m => N.zed(() => G.kans.hear(m[1])), ki: m => G.kindIn(m[1], m[2], m[3]),
      'z-': m => { const i = G.indexOf(m[1]), z = zeds.get(m[1]); if (i < 0 || !z || !z.own) return; say(link, ['z=', packZ(i)]); z.own = false; z.ghost = now(); z.n = 0; z.h = -1; z.lt = -1; z.seen = now(); },
      /** the server runs these again: nothing of yours got through for a moment. Yours go on till its first word; what you did to them meanwhile counts */
      'z!': m => { const L = []; for (const uid of m[1]) { const i = G.indexOf(uid), z = zeds.get(uid); if (i < 0 || !z || !z.own) continue; L.push([uid, R(G.horde.hp[i] * 10) / 10, G.horde.miss[i]]); z.own = false; z.ghost = now(); z.n = 0; z.h = -1; z.lt = -1; z.seen = now(); } if (L.length) say(link, ['zy', L]); }, pg: m => { slowest = +m[1] || 0; },
      zb: m => { const w = m[2] === N.id ? G.ME : person(m[2]); if (w) N.by(w, () => G.bite(m[1], w, m[3])); }, zq: m => { scarsIn.set(m[1], m[2]); },
      mt: m => { G.tableSays(m[1], m[2]); }, lx: m => { G.lampDown(m[1] | 0); }, fg: m => { G.decorDown(m[1] | 0, String(m[2])); }, ct: m => { G.chatIn(m[3] === 4 ? null : person(m[1]), m[2], m[3], m[4]); }, sy: m => { const w = person(m[1]); if (w) G.talked(w, m[2]); },
      zk: m => { const i = G.indexOf(m[1]); zeds.delete(m[1]); gone.set(m[1], now()); if (i >= 0) { const o = []; real.killOne.call(G.horde, i, o, true); } if (m[2]) { const n = real.spawn.apply(G.rag, m[2]); void n; G.deathLooks(m[2]); } }, zx: m => { for (const u of m[1]) { const i = G.indexOf(u); zeds.delete(u); gone.set(u, now()); if (i >= 0) { const o = []; real.killOne.call(G.horde, i, o, true); } } },
      od: m => G.orders('od', m[1]), cw: m => G.orders('cw', m[1], m[2]),
      zw: m => looksWounded(m[1], m[2], m[3], m[4], m[5]), zc: m => { const i = G.indexOf(m[1]); if (i >= 0) falls(i, m); }, zf: m => { const i = G.indexOf(m[1]); if (i >= 0) falls(i, m); }, ak: m => G.kitIn(m[1], m[2]),
      ta: m => { G.apart({x: m[1], y: m[2], variant: m[3], miss: m[4]}, m[5], m[6], m[7]); }, it: m => { G.itemsIn(m[1]); if (m[2]) { const t = now(); for (const u of [...zeds.keys()]) if (u < m[3]) { gone.set(u, t); zeds.delete(u); } G.clearLooks(); } },
      pk: m => { const p = G.boxFind(m[1]); if (p) { p.holds = m[2]; p.heldAt = performance.now(); } },
      bs: m => boxIn(m[1], m[2], m[3]), bv: m => { if (box && box.k === m[1]) { box.v = m[2]; box.base = box.sent; box.sent = null; } }, tk: m => { const it = [...G.ME.inv.all()].find(q => q.id === m[1]); if (!it) return; if (m[2] > 0) { it.n = m[2]; G.ME.inv.ver++; } else G.ME.inv.lose(it); }, bd: m => { const w = person(m[1]); if (w) bodyIn(w, m[2]); }, wi: m => N.world(() => G.work('wi', m.slice(1))), wc: () => G.work('wc', []),
      ds: m => { const d = G.doorById(m[1]); if (d) N.by(G.ME, () => { N.replay = true; G.strikeDoor(d, m[2]); N.replay = false; }); }, dd: m => { const d = G.doorById(m[1]); if (d) N.by(G.ME, () => { N.replay = true; G.doorAct(d, m[2], m[3]); N.replay = false; }); }, 'do': m => G.doorState(m[1]), gl: m => { const w = G.pane(m[1], m[2]); if (w) { N.replay = true; N.by(G.ME, () => G.breakGlass(w, m[3], m[4], m[5] / 100, m[6] / 100, m[7])); N.replay = false; } },
      'i+': m => { const e = G.itemIn(m[1]); e.nid = m[1].n; }, 'i-': m => { const e = G.items.find(q => q.nid === m[1]); if (e) G.removeItem(e); }, 'in#': m => { const e = G.items.find(q => q.nid === m[1]); if (e) e.it.n = m[2]; }, 'i=': m => { const e = waiting.get(m[1]); waiting.delete(m[1]); if (e) { e.nid = m[2]; if (e.taken) { say(link, ['i-', m[2], e.it.id, 0]); } } }, 'i!': m => G.dropFromInv(m[1]),
      env: m => N.world(() => G.setEnv(m[1])), map: m => { zeds.clear(); gone.clear(); N.world(() => G.goMap(m[1].map)); if (G.stdIn) G.stdIn(m[1].env.std); G.roundStart(); G.setEnv(m[1].env); G.itemsIn(m[1].items); G.worksIn(m[1].works || {}); G.doorsIn(m[1].doors); G.ME.x = m[1].at[0]; G.ME.y = m[1].at[1]; G.lookAtMe(); for (const w of m[1].folk) if (w.id !== N.id) { const o = person(w.id); if (o) G.removePerson(o); addPuppet(w); } }, std: m => { if (G.stdIn) G.stdIn(m[1]); }, lob: m => { if (G.lobbyIn) G.lobbyIn(m[1]); }, ris: m => G.risen(m[1], invIn), gp: m => G.putIn(m[1], invIn), gm: m => { if (G.gameIn) G.gameIn(m[1]); }, gx: m => { if (G.gameCue) G.gameCue(...m.slice(1)); }, trd: m => G.tradeIn(m[1]), trk: m => G.tradeDone(m[1]), con: m => G.conSay(m[1]), adm: m => { N.admin = !!m[1]; }, rs: m => G.respawn(m[1]), end: m => { if (N.onEnd) N.onEnd(m); }, yl: m => { if (N.onEnd) N.onEnd(m); }, ros: m => { N.roster = m[1]; }, warp: m => { G.ME.x = m[1]; G.ME.y = m[2]; G.lookAtMe(); }, run: m => { const t = G.runFor(m[1]); if (m[2]) say(link, ['ran', m[2], String(t || '').slice(0, 600)]); },
    };
    for (const k in OPS) TO[k] = m => { const i = G.indexOf(m[1]); if (i >= 0 && mine(i)) N.zed(() => OPS[k](i, ...m.slice(2))); };
    const scarsIn = new Map();
    for (const k of WORKS) TO[k] = m => N.world(() => G.work(k, m.slice(1)));
    // ---- the box you have open
    let box = null, bodyWas = '', bodyT = 0; const ids = S => S.map(q => q ? q.id + ':' + q.n : '').join();
    N.table = (id, m) => say(link, ['mt', id, m]);
    N.peekBox = k => say(link, ['pk', k]);
    N.openBox = k => { box = {k, v: -1, base: null, sent: null}; say(link, ['bo', k]); };
    function boxIn(k, S, v) {
      const p = G.boxFind(k); if (!p || !p.slots) return; const I = G.ME.inv, mine = p.slots.slice();
      if (box && box.k === k) { if (box.base) { const had = new Set(box.base.filter(Boolean).map(q => q.id)), now2 = new Set(mine.filter(Boolean).map(q => q.id)); for (const q of box.base) if (q && !now2.has(q.id)) G.dropFromInv(q.id); for (const q of mine) if (q && !had.has(q.id)) I.add(q); } box.v = v; box.sent = null; box.base = S.slice(); }
      for (let i = 0; i < p.slots.length; i++) p.slots[i] = S[i] || null; I.ver++; if (box) box.is = ids(p.slots);
    }
    function boxStep() { if (!box) return; const I = G.ME.inv; if (!I.box) { say(link, ['bc']); box = null; return; } if (box.v < 0 || box.sent) return; const S = I.box.slots, t = ids(S); if (t === box.is) return; box.is = t; box.sent = JSON.parse(JSON.stringify(S)); say(link, ['bs', box.k, S, box.v]); }
    function fromFast(b) {
      const u = new Unpack(b), k = u.u8(); if (k === 4) { const w = person(u.u8()), f = u.u8(), l = u.u8() / 255; if (w) G.said(w, new Uint8Array(b, 4), !!(f & 1), l); return; } if (k === 5) { const w = person(u.u8()); if (w) G.air(w, new Uint8Array(b, 2)); return; } const t = u.u32(); tick(t); heardAt = now();
      if (k === 1) { const n = u.u8(); for (let i = 0; i < n; i++) { const q = getPerson(u); if (q.id === N.id) { spots.push([t, q.x, q.y]); if (spots.length > 12) spots.shift(); continue; } const w = person(q.id); q.t = t; q.at = now(); if (w && w.net) { const L = w.net.buf; if (!L.length || L[L.length - 1].t < t) L.push(q); if (L.length > 40) L.shift(); } } }
      else if (k === 3) zedsIn(u, t, null);
    }
    /** where the server has you by its latest word (a twentieth of a second ago, so that it glides): [x, y], or null */
    let heardAt = 0, spotAsked = false; const spots = []; N.wantSpot = false;
    N.spot = () => {
      if (N.role !== 'client' || !spotAsked || !spots.length || now() - heardAt > 4000) return null; const T = now() - (offset || 0) - 60; let A = spots[0], B = null; for (const s of spots) if (s[0] <= T) A = s; else { B = s; break; }
      if (!B || B[0] <= A[0]) return [A[1], A[2]]; const k = cl((T - A[0]) / (B[0] - A[0]), 0, 1); return Math.hypot(B[1] - A[1], B[2] - A[2]) > 90 ? [B[1], B[2]] : [A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k];
    };
    function clientTick(dt) {
      if (!link) return; const t = now(), ME = G.ME; if (N.wantSpot !== spotAsked) { spotAsked = N.wantSpot; spots.length = 0; say(link, ['sp', spotAsked ? 1 : 0]); } if (ME.inv.ver !== invVer && (invT -= dt) <= 0) { invVer = ME.inv.ver; invT = 0.2; say(link, ['iv', invOut(ME.inv)]); } const lk = JSON.stringify(ME.look || null); if (lk !== lookWas) { lookWas = lk; say(link, ['lk', ME.look || null]); } if ((vitT -= dt) <= 0) { vitT = 5; say(link, ['vt', R(ME.vit.food), R(ME.vit.water)]); }
      const E = G.eyeAt(); if (E || seeing) { if ((seeT -= dt) <= 0 || !E) { seeT = 0.2; say(link, E ? ['see', R(E[0]), R(E[1])] : ['see']); } seeing = !!E; } boxStep(); if ((bodyT -= dt) <= 0) { bodyT = 1; if (G.folk.some(w => w.net && !w.net.foe && Math.abs(w.x - ME.x) < 440 && Math.abs(w.y - ME.y) < 310)) { const q = bodyOut(ME), s = JSON.stringify(q); if (s !== bodyWas) { bodyWas = s; say(link, ['bd', q]); } } }
      if (scarsIn.size) for (const [u, L] of scarsIn) { const i = G.indexOf(u); if (i >= 0) { scarsIn.delete(u); G.scarred(i, L); } else if (scarsIn.size > 500) scarsIn.delete(u); }
      if (t - tZed >= 1000 / HZ - 4) { tZed = Math.max(t - 20, tZed + 1000 / HZ); zedsOut(t); }
      if (t - viewT > 250) { const V = G.viewAt(); if (!viewWas || t - viewT > 3000 || V.some((v, k) => Math.abs(v - viewWas[k]) > 20)) { viewT = t; viewWas = V; say(link, ['vw', ...V.map(R)]); } }
      flush(link); if (t - tSend < 1000 / SEND) return; tSend = Math.max(t - 20, tSend + 1000 / SEND); const p = new Pack(5 + PSIZE); p.u8(2); p.u32(++seq); ME.aimAt = [G.gunAim()[0], G.gunAim()[1]]; putPerson(p, ME); link.conn.fast(p.done());
    }
    /** the ones you run: how they are. The ones nobody else is near only now and then */
    function zedsOut(t) {
      const H = G.horde, ME = G.ME, O = G.folk.filter(w => w !== ME), L = []; nZed++; for (let i = 0; i < H.count; i++) { const z = zeds.get(H.uid[i]); if (!z || !z.own || !H.alive[i]) continue; if ((H.uid[i] + nZed) % 5 && !O.some(w => Math.abs(w.x - H.x[i]) < 760 && Math.abs(w.y - H.y[i]) < 560)) continue; L.push(i); }
      const x0 = R(ME.x), y0 = R(ME.y); for (let k = 0; k < L.length;) { const c = Math.min(ROOM, L.length - k), p = new Pack(16 + c * ZSIZE); p.u8(3); p.u32(t); p.i32(x0 * 8); p.i32(y0 * 8); p.u8(c); for (let q = 0; q < c; q++, k++) putZed(p, L[k], x0, y0); link.conn.fast(p.done()); }
    }
    N.invNow = () => { if (link && G.ME.inv.ver !== invVer) { invVer = G.ME.inv.ver; say(link, ['iv', invOut(G.ME.inv)]); } };
    N.flush = () => { if (link) flush(link); };
    /** a thing of yours on the ground now, or not any more */
    N.dropped = e => { if (N.role === 'client') { const k = 't' + (++seq) + Math.random().toString(36).slice(2, 5); waiting.set(k, e); say(link, ['i+', k, G.itemOut(e)]); } else if (N.role === 'server') { e.nid = ++itemN; all(['i+', Object.assign(G.itemOut(e), {n: e.nid})], except); } };
    N.took = (e, left) => { if (N.role === 'client') { if (e.nid) say(link, ['i-', e.nid, e.it.id, left || 0]); else e.taken = !left; } else if (N.role === 'server' && e.nid) all(left > 0 ? ['in#', e.nid, left] : ['i-', e.nid], except); };
    N.command = text => { if (link) say(link, ['cmd', text]); };
    let envWas = '', envT = 0; const envLook = dt => { if ((envT -= dt) > 0) return; envT = 0.4; const e = env(), t = JSON.stringify(e); if (t !== envWas) { envWas = t; all(['env', e]); } };
    N.toServer = m => { if (N.role === 'client' && link) say(link, m); }; N.toAll = m => all(m); N.toOne = (P, m) => say(P, m); N.envChanged = () => { if (N.role === 'server') all(['env', env()]); }; let kept = null;
    /** the server goes to another place: everybody with it */
    N.mapBefore = () => { kept = [...players.values()].filter(P => P.in).map(P => [P, describe(P.w), P.w.vit.hp]); known.clear(); runs.clear(); zeds.clear(); scars.clear(); };
    N.mapAfter = () => { if (N.o.moved) N.o.moved(); for (const w of G.folk.slice()) if (w !== G.ME) G.removePerson(w); G.ME.x = -500; G.ME.y = -500; dead.length = 0; for (const [P, q, hp] of kept || []) { const [x, y] = G.spawnPoint(); q.x = x; q.y = y; q.mk = null; P.w = addPuppet(Object.assign(q, {foe: false})); P.w.net.P = P; P.seen.clear(); P.w.net.buf.push({t: 0, at: now(), x, y, vx: 0, vy: 0, a: 1.57, tx: 0, ty: 40, anim: 'idle', frame: 0, phase: 0, f: 0, hp}); } for (const [P] of kept || []) say(P, ['map', {map: G.mapNow(), env: env(), items: G.itemsOut(), doors: G.doorsOut(), works: G.worksOut(), folk: G.folk.filter(w => w.nid).map(describe), at: [P.w.x, P.w.y]}]); kept = null; };
    N.itemsAgain = clear => all(['it', G.itemsOut(), clear ? 1 : 0, G.horde.nextUid]);
    N.voice = (b, speaking, loud) => { if (!link) return; const o = new Uint8Array(b.length + 3); o[0] = 4; o[1] = speaking ? 1 : 0; o[2] = R(cl(loud, 0, 1) * 255); o.set(b, 3); link.conn.fast(o.buffer); };
    /** somebody says something (talk.js): which line it is, not the text */
    N.chat = (text, way, st) => { if (link) say(link, ['ct', text, way, st]); }; N.tellAll = text => { if (N.role === 'server') all(['ct', 0, text, 4, '']); };
    N.say = (w, q) => { if (N.role === 'client') { if (link && w === G.ME) say(link, ['sy', q]); } else if (N.role === 'server' && w.nid) all(['sy', w.nid, q], null, w.x, w.y, 640); };
    N.voiceRaw = b => { if (link) link.conn.fast(b); };
    /** how many pieces of voice came by the line of their own: the server compares (Conn.voiced) */
    N.voiced = n => { if (link) link.conn.send(JSON.stringify([['vg', n]])); };
    N.air = b => { if (!link) return; const o = new Uint8Array(b.length + 1); o[0] = 5; o.set(b, 1); link.conn.fast(o.buffer); };
    N.step = dt => { if (N.role === 'server') serverTick(dt); else if (N.role === 'client') clientTick(dt); };
    N.bind = g => { G = g; SEQ = Object.keys(g.seq); return N; };
    N.rtt = () => link ? link.conn.rtt : 0; N.link = () => link; N.addPuppet = addPuppet; N.describe = describe; N.invOut = invOut; N.invIn = invIn;
    return N;
  }
  global.Sync = {create};
})(typeof window !== 'undefined' ? window : globalThis);
