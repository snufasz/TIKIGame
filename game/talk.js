/*
 * talk.js — people say things: typed out over their heads, one letter after the other, with a very quiet tick. Text only, nobody has a voice of his own.
 *   const T = Talk.create(A);  T.step(dt)  every frame;  T.mine(topic, data)  your own character has something to say about it;  T.got(w, q)  what somebody run elsewhere says
 * Enemies: nothing in squad.js talks. This looks at what each of them is doing a few times a second, and when that changes (sees you, loads, is hit, runs, a friend goes down) there's a line for it (lines.js); often
 * somebody near answers. Whoever runs them chooses the line, everybody else is only told which one it was. With nothing going on they chat. Nobody bothers if no player is near enough to read it.
 * How it looks and sounds is in speech.js: every enemy has letters, a colour, a sound and a name of his own, the same on every screen.
 * You: about what you'd otherwise have to look up (ammunition, hunger, thirst, wounds). When it starts, and again now and then while it lasts; the worst first, one at a time.
 */
(function (global) {
  'use strict';
  const V = global.Speech, DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'], PART = {head: 'head', torso: 'chest', armL: 'right arm', armR: 'left arm', legL: 'right leg', legR: 'left leg'};
  // what enemies talk about: p how pressing, cd seconds before anybody says something of the kind again, re what somebody may answer, k how likely
  const FOE = {contact: [4, 7, 'ack', 0.75], lost: [2, 14, 'lostre', 0.7], search: [1, 9, 'lostre', 0.25], flank: [2, 8, 'cover', 0.75], rush: [3, 7, 'cover', 0.4], watch: [1, 12, 'ack', 0.2], base: [1, 16, null, 0], pour: [3, 9, null, 0], pinned: [3, 9, 'pinnedre', 0.7], reload: [2, 6, 'reloadre', 0.55], lowammo: [2, 20, 'lowre', 0.7], dry: [3, 12, 'lowre', 0.4], blade: [2, 9, null, 0],
    nade: [4, 3, 'nadere', 0.6], smoke: [3, 4, 'cover', 0.3], flash: [4, 4, 'nadere', 0.3], burnout: [4, 4, 'nadere', 0.4], spore: [4, 4, 'nadere', 0.4], incoming: [5, 3, 'nadere', 0.2], hit: [3, 4, 'hitre', 0.45], badly: [4, 9, 'hitre', 0.6], heal: [2, 9, 'healre', 0.5], rescue: [4, 8, null, 0], thanks: [2, 5, 'hitre', 0.3], mandown: [5, 4, 'anger', 0.7], last: [4, 60, null, 0], kill: [4, 6, 'killre', 0.75], down: [3, 9, 'kill', 0],
    zed: [2, 8, 'ack', 0.2], horde: [4, 14, 'run', 0.35], grabbed: [5, 5, 'grabre', 0.75], run: [4, 7, 'back', 0], back: [2, 10, null, 0], burning: [5, 4, null, 0], blind: [4, 6, null, 0], spored: [2, 14, null, 0], sniper: [4, 16, 'ack', 0.4], fort: [2, 14, 'ack', 0.3], board: [1, 14, null, 0], shut: [1, 12, null, 0], breach: [3, 8, null, 0], trap: [2, 12, 'ack', 0.2], voice: [2, 12, 'noisere', 0.6], noise: [1, 20, 'noisere', 0.85],
    dark: [0, 25, null, 0], rain: [0, 25, null, 0], loot: [1, 12, 'lootre', 0.5], eat: [0, 15, null, 0], ffire: [4, 5, 'ffirere', 0.8], taunt: [1, 13, null, 0], idle: [0, 6, null, 0], scared: [0, 30, null, 0], regroup: [2, 25, 'regroupre', 1],
    preload: [4, 11, 'rush', 0.35], pheal: [3, 14, 'ack', 0.3], prun: [3, 14, 'cover', 0.25], pmelee: [2, 45, null, 0], phat: [2, 40, 'ack', 0.3], lampout: [3, 18, 'dark', 0.4], heckle: [3, 5, null, 0], overheard: [2, 9, 'noisere', 0.6], greetre: [3, 6, null, 0], begre: [3, 6, null, 0], insultre: [3, 6, null, 0], askre: [3, 6, null, 0], laughre: [3, 6, null, 0], call: [0, 20, 'callre', 1], hatme: [0, 90, 'hatre', 1], gunme: [0, 70, 'gunre', 1],
    shaky: [3, 13, 'steady', 0.45], falter: [5, 22, 'steady', 0.6], cocky: [3, 16, null, 0], heart: [3, 20, null, 0], steady: [2, 6, null, 0]};          // (morale: going down, at the bottom, up; getting over it; and what somebody says to calm the others)
  // how it's said, where that isn't clear from the words: speech.js, MOODS
  const MOOD = {search: 'whisper', pinned: 'scared', incoming: 'scream', hit: 'pain', badly: 'weak', burning: 'scream', grabbed: 'scream', blind: 'scared', spored: 'wave', scared: 'scared', dark: 'whisper', noise: 'whisper', noisere: 'whisper', voice: 'whisper', overheard: 'whisper', shaky: 'scared', falter: 'scared', anger: 'angry', last: 'angry', ffire: 'angry', insultre: 'angry', horde: 'scream', thanks: 'trail', trap: 'whisper'},
    MYMOOD = {noammo: 'scared', hungry2: 'trail', hungry3: 'weak', thirsty2: 'trail', thirsty3: 'weak', bleed: 'pain', bleedbad: 'scared', artery: 'scream', bone: 'pain', joint: 'pain', sprain: 'pain', burn: 'pain', shrap: 'pain', infect: 'wave', spore: 'wave', head: 'wave', low: 'pain', dying: 'weak', fire: 'scream', tired: 'weak', cold: 'shiver', up: 'trail', friend: 'scared', heavy: 'trail'};
  function create(A) {
    const L = global.LINES, R = Math.random, now = () => performance.now() / 1000, said = new Map(), bags = new Map(), Q = [], rnd = (a, b) => a + R() * (b - a);
    /** the next line of a kind: all of them once, in a different order every time, before any comes back */
    function draw(set, topic, can) { const T = (set === 'hu' ? L.hu.foe : L[set])[topic], k = set + topic; let B = bags.get(k); if (!B || !B.length) { B = T.map((_, i) => i); for (let i = B.length - 1; i > 0; i--) { const j = (R() * (i + 1)) | 0; [B[i], B[j]] = [B[j], B[i]]; } bags.set(k, B); } for (let i = B.length - 1; i >= 0; i--) if (can(T[B[i]])) return B.splice(i, 1)[0]; const any = T.map((_, i) => i).filter(i => can(T[i])); return any.length ? any[(R() * any.length) | 0] : -1; }
    const textOf = q => { if (q[0] === 't') return String(q[1] || '').slice(0, 160); const O = q[0] === 'c' ? L.chat : q[0] === 'd' ? L.hu.chat : q[0] === 'f' ? L.foe : q[0] === 'h' ? L.hu.foe : L.me, s0 = O[q[1]] && O[q[1]][q[2]], s = Array.isArray(s0) ? s0[1] : s0;          /* (c, d: an exchange, in English, in Hungarian. f, h: a line about something) */ return s ? s.replace(/\{(\w+)\}/g, () => String(q[3] || '').slice(0, 24)).replace(/(^|[.!?] )(\p{Ll})/gu, (m, a, c) => a + c.toUpperCase()) : ''; };
    const busy = w => { const b = said.get(w); return !!b && b.t < b.full; }, player = w => !w.brain && !(w.net && w.net.foe);
    // ---------------------------------------------------------------- over their heads
    const nameOf = w => L.NAMES[Math.abs((w.nid || +String(w.id || '').replace(/\D/g, '') || 0) * 31 + 7) % L.NAMES.length], idOf = w => w.nid || +String(w.id || '').replace(/\D/g, '') || 0, styleOf = (w, q) => player(w) ? V.style(q[4]) : V.ofFoe(idOf(w));
    /** the half infected have nothing left to say it with */
    const grunts = new Map(); function grunt(w) { const t = now(); if (t - (grunts.get(w) || -9) < 2.2) return; if (grunts.size > 60) grunts.clear(); grunts.set(w, t); A.snd.play('zombieidle', {x: w.x, y: w.y, vol: 0.85, rate: 0.92 + (idOf(w) % 5) * 0.05 + R() * 0.05}); }
    function put(w, q) {
      if (w.half || w.look && w.look.skin === 'half') { if (!(w.down && w.down.dead)) grunt(w); return; }
      const text = textOf(q); if (!text || !A.space) return; const b0 = said.get(w); if (b0) b0.el.remove(); const st = styleOf(w, q), mood = V.moodOf(text, q[0] === 'f' || q[0] === 'h' ? MOOD[q[1]] : q[0] === 'm' ? MYMOOD[q[1]] : q[0] === 't' ? q[2] : /\b(hm|la)( \1)+/i.test(text) ? 'bounce' : ''), B = new V.Bubble(text, st, mood, A.fine());
      B.el.className = 'tk-say' + (w === A.me() ? ' me' : player(w) ? '' : ' foe'); B.el.hidden = true; A.space().prepend(B.el); said.set(w, {B, el: B.el, text, st, mood, late: !!(w.down && w.down.dead), n: 0, t: 0, typing: B.typing, full: B.typing + 0.25, end: B.typing + (q[0] === 't' ? 2.6 : 1.4) + text.length * 0.05, at: '', tick: 0, own: q[0] !== 't'});
    }
    function drawAll(dt) {
      for (const [w, b] of said) {
        b.t += dt; const dead = w.down && w.down.dead && !b.late;          /* (whoever dies stops in the middle of the word, and it's gone) */ if (b.t > b.end || dead || !A.folk().includes(w)) { b.el.remove(); said.delete(w); continue; }
        const show = A.sees(w); if (b.el.hidden === show) b.el.hidden = !show; let n = b.n; if (show) n = b.B.step(b.t); else while (n < b.text.length && b.B.when[n] <= b.t) n++;
        if (n > b.n) { const c = b.B.L[n - 1]; b.n = n; if (show && c && /[^\s.,!?]/.test(c.ch) && ++b.tick % 2) tickOf(w, b, c.ch); }          // (only heard while it can be read: letters typing behind a wall are just an odd noise)
        if (show) { const o = b.t > b.end - 0.35 ? Math.max(0, (b.end - b.t) / 0.35) : 1; if (o !== b.o) b.el.style.opacity = b.o = o; }
      }
    }
    /** where they belong in the picture that has just been drawn: over the head, shaking along with it, and never over the edge of the screen */
    function follow() {
      if (!said.size) return; const V4 = A.view ? A.view() : null; for (const [w, b] of said) {
        if (b.el.hidden) continue; const p = A.place(w); let x = p[0], y = p[1]; if (V4) { const h = b.B.h, r = b.B.w / 2 + 6; x = Math.max(V4[0] + r, Math.min(V4[2] - r, x)); y = Math.max(V4[1] + h + 6, Math.min(V4[3] - 6, y)); }
        const at = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; if (at !== b.at) b.el.style.transform = b.at = at;
      }
    }
    const tickOf = (w, b, ch) => V.tick(A.snd, b.st, b.mood, ch, w === A.me() ? null : w);
    /** w says q = [whose lines 'f' 'm' 'c', topic, which, what goes in the gap, typing sound], here and for everybody else */
    function say(w, q) { if (w.mum) return; put(w, q); if (A.send) A.send(w, q); }
    // ---------------------------------------------------------------- enemies
    const dirTo = (w, x, y, hu) => (hu ? L.hu.DIRS : DIRS)[((Math.round(Math.atan2(y - w.y, x - w.x) / (Math.PI / 4)) % 8) + 8) % 8], audience = w => A.players().some(p => Math.hypot(p.x - w.x, p.y - w.y) < 520), up = b => !b.w.down;
    /** which language this lot speaks among themselves: they stay with it, or nobody would understand the answers */
    const tongue = M => { const v = A.tongue ? A.tongue() : ''; if (M.hu === undefined) M.hu = R() < 0.4; return v ? v === 'hungarian' : M.hu; };
    function cue(S, b, topic, o = {}) {
      const T = FOE[topic]; if (!T || !audience(b.w)) return false; const t = now(), M = S.tk; if (!o.force) { if (t < (M.cd[topic] || 0) || t < M.next - (T[0] >= 4 ? 0.9 : T[0] >= 3 ? 0.4 : 0) || busy(b.w) && T[0] < 4) return false; }
      const hu = !!(L.hu && tongue(M) && L.hu.foe[topic]), own = (hu ? L.hu.foe : L.foe)[topic], near = S.men.filter(m => m !== b && up(m) && Math.hypot(m.w.x - b.w.x, m.w.y - b.w.y) < 420), G = {dir: o.at ? dirTo(b.w, o.at[0], o.at[1], hu) : '', name: o.to ? nameOf(o.to.w) : o.name || (near.length ? nameOf(near[(R() * near.length) | 0].w) : ''), hat: o.hat || '', gun: o.gun || ''}, hole = s => (/\{(\w+)\}/.exec(s) || [])[1], i = draw(hu ? 'hu' : 'foe', topic, s => { const h = hole(s); return !h || !!G[h]; }); if (i < 0) return false; const h1 = hole(own[i]), d = h1 ? G[h1] : ''; M.cd[topic] = t + T[1] * 0.7; M.next = t + 0.85; M.quiet = t; const len = own[i].length; say(b.w, [hu ? 'h' : 'f', topic, i, d]);
      const re = T[2]; if (re && o.to) { Q.push({t: t + len / 34 + rnd(0.5, 1), S, b: o.to, topic: re, at: o.at}); return true; } if (re && !o.last && R() < T[3] * 1.2) { const c = S.men.filter(m => m !== b && up(m) && !busy(m.w) && Math.hypot(m.w.x - b.w.x, m.w.y - b.w.y) < 340).sort((p, q) => Math.hypot(p.w.x - b.w.x, p.w.y - b.w.y) - Math.hypot(q.w.x - b.w.x, q.w.y - b.w.y)), n = topic === 'regroup' ? 2 : 1; c.slice(0, n).forEach((m, k) => Q.push({t: t + len / 34 + rnd(0.35, 0.8) + k * 1.1, S, b: m, topic: re, at: o.at})); }
      return true;
    }
    function chatter(S, t) {
      const M = S.tk, L1 = S.men.filter(b => up(b) && !busy(b.w) && audience(b.w)); if (!L1.length) return; const b = L1[(R() * L1.length) | 0], near = L1.filter(m => m !== b && Math.hypot(m.w.x - b.w.x, m.w.y - b.w.y) < 190), r = R(), P = A.players()[0];
      // a real conversation: they come together, turn to whoever is speaking, and each waits for the other to finish. It ends the moment something happens
      if (near.length && r < 0.66) {
        const hu = !!L.hu && tongue(M), all = hu ? L.hu.chat : L.chat, told = M.told, n3 = near.length > 1, free = all.map((_, i) => i).filter(i => !told.has(hu ? -i - 1 : i) && (n3 || !all[i].some(q => q[0] > 1))); if (!free.length) { told.clear(); return; }
        const long = free.filter(i => all[i].length > 4), i = long.length && R() < 0.6 ? long[(R() * long.length) | 0] : free[(R() * free.length) | 0], who = [b, ...near.sort((p, q) => Math.hypot(p.w.x - b.w.x, p.w.y - b.w.y) - Math.hypot(q.w.x - b.w.x, q.w.y - b.w.y)).slice(0, 2)], X = {who: who.slice(0, 1 + Math.max(...all[i].map(q => q[0]))), off: false}; told.add(hu ? -i - 1 : i);
        let at = t + (Math.hypot(who[1].w.x - b.w.x, who[1].w.y - b.w.y) > 60 ? 1.6 : 0.4); all[i].forEach(([w, s], k) => { Q.push({t: at, S, b: who[w], to: k ? who[all[i][k - 1][0]] : who[1], chat: [hu ? 'd' : 'c', i, k], X}); at += s.length / 34 + rnd(0.75, 1.25) + (/^\.\.\./.test((all[i][k + 1] || [0, ''])[1]) ? 0.7 : 0); }); for (const m of X.who) { m.chatW = m === b ? who[1].w : b.w; m.chatE = at + 0.6; } M.idle = at + rnd(4, 9); return;
      }
      if (near.length && r < 0.82) { const m = near[(R() * near.length) | 0], hat = A.hatOf(m.w), gun = A.gunName(m.w), k = hat && R() < 0.4 ? 'hatme' : gun && R() < 0.4 ? 'gunme' : 'call'; if (cue(S, b, k, {to: m, hat, gun})) { M.idle = t + rnd(8, 15); return; } }
      const v = S.ev && S.ev.band, say1 = (v === 'low' || v === 'broken') && R() < 0.5 ? 'shaky' : v === 'high' && R() < 0.2 ? 'cocky' : A.dark() && R() < 0.4 ? 'dark' : A.rain(b.w) && R() < 0.4 ? 'rain' : r > 0.95 ? 'scared' : r > 0.86 && P && Math.hypot(P.x - b.w.x, P.y - b.w.y) < 420 ? 'noise' : 'idle'; cue(S, b, say1, {at: P ? [P.x, P.y] : null}); M.idle = t + rnd(7, 16);
    }
    const NADE = {smoke: 'smoke', flashbang: 'flash', molotov: 'burnout', incendiary: 'burnout', sporebomb: 'spore'}, DUTY = {flank: ['flank', 1], stalk: ['flank', 0.7], rush: ['rush', 1], watch: ['watch', 0.8], heal: ['heal', 0.9], rescue: ['rescue', 1], fort: ['fort', 0.7], search: ['search', 0.7], base: ['base', 0.4], loot: ['loot', 0.55], finish: ['down', 0.9]};
    const gunIn = w => !!A.gunOf(w.inv.hand);
    function squad(S) {
      const t = now(), M = S.tk || (S.tk = {cd: {}, next: 0, idle: t + rnd(2, 6), told: new Set(), hot: false, seenT: -99, quiet: t}), K = S.lead, live = S.men.filter(up); let seen = false;
      for (const b of S.men) {
        const w = b.w, P = b.tk || (b.tk = {hp: w.vit.hp, duty: b.duty, foeT: -99, zedT: -99, down: !!w.down, meet: 0}), G = A.state(w); if (!G) continue; const g = G.gun;
        if (w.down) { if (!P.down && live.length) { const q = live.slice().sort((p, r) => Math.hypot(p.w.x - w.x, p.w.y - w.y) - Math.hypot(r.w.x - w.x, r.w.y - w.y))[0]; if (Math.hypot(q.w.x - w.x, q.w.y - w.y) < 380 && w.down.dead) cue(S, q, 'mandown', {name: nameOf(w)}); if (live.length === 1 && S.men.length > 1 && w.down.dead) Q.push({t: t + rnd(2.2, 3.6), S, b: q, topic: 'last'}); } P.down = true; continue; }
        if (P.down) { P.down = false; P.hp = w.vit.hp; Q.push({t: t + 1.4, S, b, topic: 'thanks'}); }
        const foe = b.foe && typeof b.foe === 'object' ? b.foe : null, zd = b.zed >= 0 && A.horde.alive[b.zed] ? Math.hypot(A.horde.x[b.zed] - w.x, A.horde.y[b.zed] - w.y) : 1e9;
        if (w.fire > 0) { if (!P.fire) cue(S, b, 'burning'); P.fire = true; } else P.fire = false; if (w.caught > 0) { if (!P.caught) cue(S, b, 'grabbed'); P.caught = true; } else P.caught = false; if (w.blindT > 0.6) { if (!P.blind) cue(S, b, 'blind'); P.blind = true; } else P.blind = false;
        const hp = w.vit.hp; if (P.hp - hp > 5) { const by = w.foe; if (by && by !== w && by.team === w.team && by.brain) { if (cue(S, b, 'ffire', {last: true})) Q.push({t: t + 1.3, S, b: by.brain, topic: 'ffirere'}); } else cue(S, b, hp < 32 ? 'badly' : 'hit'); } P.hp = hp;
        if (w.nade) { if (!P.nade) cue(S, b, NADE[w.nade.kind] || 'nade'); P.nade = true; } else P.nade = false; if (b.run) { if (!P.run) cue(S, b, 'run', {at: b.path && b.path.length ? b.path[b.path.length - 1] : null}); P.run = true; } else { if (P.run) cue(S, b, 'back'); P.run = false; }
        if (foe) { seen = true; if (t - P.foeT > 5) { const at = [foe.x, foe.y]; if (t - M.seenT > 6 || !M.hot) cue(S, b, 'contact', {at}); else if (R() < 0.6) cue(S, b, R() < 0.5 ? 'ack' : 'contact', {at}); } P.foeT = M.seenT = t; M.hot = true; M.lost = false; M.where = [foe.x, foe.y]; }
        const act = g.act && /reload|load|cyl/.test(g.act.kind); if (act) { if (!P.act) { const G1 = A.gunOf(w.inv.hand), left = G1 && G1.mag ? w.inv.mags(G1.mag).filter(m => m.it.rounds > 0).length : 9; cue(S, b, left <= 1 && R() < 0.6 ? 'lowammo' : 'reload'); } P.act = true; } else P.act = false; if (b.dry) { if (!P.dry) cue(S, b, 'dry'); P.dry = true; } else P.dry = false;
        if (g.sup > 0.65) { if (!P.pin) cue(S, b, 'pinned', {at: K ? [K.x, K.y] : null}); P.pin = true; } else if (g.sup < 0.2) P.pin = false; const bl = !!A.meleeOf(w.inv.hand); if (bl && P.bl === false && M.hot) cue(S, b, 'blade'); P.bl = bl;
        if (zd < 130 && t - P.zedT > 13) { const n = A.zeds(w.x, w.y, 170); P.zedT = t; cue(S, b, n >= 7 ? 'horde' : 'zed', {at: [A.horde.x[b.zed], A.horde.y[b.zed]]}); } else if (zd < 130) P.zedT = Math.max(P.zedT, t - 9); if (w.spored > 0.15) { if (!P.sp) cue(S, b, 'spored'); P.sp = true; } else P.sp = false;
        const use = w.use && w.use.d && w.use.d.use; if (use && use !== P.use) { if ((use === 'eat' || use === 'drink') && !M.hot) cue(S, b, 'eat'); else if (use === 'build') cue(S, b, w.use.snd === 'trapset' ? 'trap' : 'board'); } P.use = use; if (w.shove && w.shove.kick) { if (!P.kick) cue(S, b, 'breach'); P.kick = true; } else P.kick = false;
        if (b.duty !== P.duty) { const D = DUTY[b.duty]; if (D && R() < D[1] && (b.duty !== 'base' && b.duty !== 'search' || M.hot || b.duty === 'search' && R() < 0.3)) cue(S, b, D[0], {at: K ? [K.x, K.y] : null}); P.duty = b.duty; }
        if (M.hot && foe && g.sup < 0.2 && t > (M.taunt || 0) && Math.hypot(foe.x - w.x, foe.y - w.y) < 330) { const v = S.ev && S.ev.band; M.taunt = t + (v === 'high' ? rnd(9, 17) : rnd(12, 24)); if (R() < 0.7) cue(S, b, v === 'broken' || v === 'low' ? 'shaky' : v === 'high' && R() < 0.5 ? 'cocky' : 'taunt'); }
      }
      if (!live.length) return; const some = live[(R() * live.length) | 0], ev = S.ev || {};
      // their morale goes from one state into another: somebody says so
      if (ev.band && ev.band !== M.band) { const was = M.band, v = ev.band, down = v === 'broken' || v === 'low' && was !== 'broken'; M.band = v; if (was && t - (M.bandT || -99) > 5 && (M.hot || v === 'broken' || ev.zPeak > 2 || R() < 0.4)) { M.bandT = t; Q.push({t: t + rnd(0.5, 1.4), S, b: some, topic: v === 'broken' ? 'falter' : down ? 'shaky' : v === 'high' ? 'cocky' : was === 'high' ? 'steady' : 'heart', soft: true}); } }
      if (ev.barrage && ev.barrage !== M.bar) { M.bar = ev.barrage; cue(S, some, 'pour'); } if (ev.snipe) { if (!M.snipe) cue(S, some, 'sniper', {last: false}); M.snipe = true; } else M.snipe = false; if (ev.voice && ev.voice !== M.voice) { if (!M.hot) cue(S, some, 'voice', {at: K ? [K.x, K.y] : null}); M.voice = ev.voice; }
      for (const p of A.players()) { const D = p.down, was = M.pl || (M.pl = new Map()), v = D ? D.dead ? 2 : D.ko ? 1 : 0 : 0; if (v && v !== was.get(p) && t - M.seenT < 9) { const q = live.slice().sort((a, b) => Math.hypot(a.w.x - p.x, a.w.y - p.y) - Math.hypot(b.w.x - p.x, b.w.y - p.y))[0]; if (Math.hypot(q.w.x - p.x, q.w.y - p.y) < 480) Q.push({t: t + 0.4, S, b: q, topic: v === 2 ? 'kill' : 'down'}); } was.set(p, v); }
      if (M.hot) for (const p of A.players()) {
        if (p.down || t - M.seenT > 1.5) continue; const o = (M.ps || (M.ps = new Map())).get(p) || {}; M.ps.set(p, o); const q = live.slice().sort((a, b) => Math.hypot(a.w.x - p.x, a.w.y - p.y) - Math.hypot(b.w.x - p.x, b.w.y - p.y))[0], d = Math.hypot(q.w.x - p.x, q.w.y - p.y); if (d > 430 || !(q.foe === p || live.some(m => m.foe === p))) { o.d = d; continue; } const at = {at: [p.x, p.y]};
        const g = A.state(p), act = g && g.gun.act, load = !!act && /reload|load|cyl/.test(act.kind); if (load && !o.load && R() < 0.6) cue(S, q, 'preload', at); o.load = load; const use = p.use && p.use.d && p.use.d.use, heal = !!use && !/eat|drink|build/.test(use); if (heal && !o.heal && R() < 0.7) cue(S, q, 'pheal', at); o.heal = heal;
        const v = o.d === undefined || !o.t ? 0 : (d - o.d) / Math.max(0.05, t - o.t); o.away = v > 45 ? (o.away || 0) + 1 : 0; if (o.away === 7 && d > 110 && R() < 0.8) cue(S, q, 'prun', at); o.d = d; o.t = t; if (d < 200 && A.meleeOf(p.inv.hand) && !gunIn(p)) { if (!o.blade && R() < 0.5) cue(S, q, 'pmelee', at); o.blade = true; } else o.blade = false; const hat = A.hatOf(p); if (hat && !o.hat && d < 300 && R() < 0.02) { o.hat = true; cue(S, some, 'phat', {at: at.at, hat}); }
      }
      const bomb = A.bombs().find(e => live.some(b => Math.hypot(b.w.x - e.x, b.w.y - e.y) < 78)); if (bomb) { if (bomb !== M.bomb) { M.bomb = bomb; cue(S, live.slice().sort((a, b) => Math.hypot(a.w.x - bomb.x, a.w.y - bomb.y) - Math.hypot(b.w.x - bomb.x, b.w.y - bomb.y))[0], 'incoming'); } }
      if (M.hot && !seen && t - M.seenT > 4.5 && !M.lost) { M.lost = true; cue(S, some, 'lost', {at: M.where}); } if (M.hot && t - M.seenT > 14) { M.hot = false; if (live.length > 1) cue(S, some, 'regroup'); M.idle = t + rnd(5, 9); }
      if (!M.hot && t > M.idle && t - M.quiet > 3) chatter(S, t);
    }
    // ---------------------------------------------------------------- you
    const M = {cd: {}, last: 0, w: {}, hp: 100, bleed: false}; let want = null;
    const PRIO = {fire: 9, artery: 8, dying: 8, bleedbad: 7, noammo: 7, empty: 7, jam: 7, broken: 6, friend: 6, friendko: 6, bone: 6, joint: 6, low: 5, hungry3: 5, thirsty3: 5, bleed: 5, lastmag: 5, spore: 5, infect: 4, head: 4, burn: 4, shrap: 4, up: 4, sprain: 3, dead: 3, stopped: 3, hungry2: 3, thirsty2: 3, full: 3, locked: 3, storm: 8, armour: 3, battery: 2, tired: 2, cold: 2, hungry1: 1, thirsty1: 1, heavy: 1, pills: 1, helped: 3};
    const AGAIN = {hungry1: 150, hungry2: 80, hungry3: 40, thirsty1: 150, thirsty2: 80, thirsty3: 40, bleed: 12, bleedbad: 22, artery: 10, low: 45, dying: 18, fire: 8, empty: 5, jam: 4, broken: 8, noammo: 14, lastmag: 6, heavy: 240, cold: 150, full: 6, locked: 8, storm: 3, tired: 70, head: 40, spore: 60, infect: 90, bone: 60, joint: 40, sprain: 60, burn: 40, shrap: 60, battery: 200, dead: 60, pills: 60};
    /** something your character would say about it: the most pressing one is said next, the rest is dropped */
    function mine(topic, gap) { const t = now(); if (!L.me[topic] || t < (M.cd[topic] || 0)) return; const p = PRIO[topic] || 2; if (want && want.p >= p && t - want.t < 1.5) return; want = {topic, gap: gap || '', p, t}; }
    function you(dt) {
      const w = A.me(), t = now(); if (!A.on()) { want = null; return; } const D = w.down; if (D && (D.dead || D.ko)) { M.out = true; want = null; return; } if (M.out) { M.out = false; M.hp = w.vit.hp; M.w = {}; mine('up'); }
      const V = w.vit, B = w.body, W = M.w; let bleed = 0, all = 0; for (const p in PART) { const b = B[p], o = W[p] || (W[p] = {}), n = PART[p], isNew = (k, v) => { const r = v && !o[k]; o[k] = v; return r; }; all += b.bleed; if (isNew('art', b.art > 0)) mine('artery', n); if (isNew('bleed', b.bleed > 0.04)) mine('bleed', n); if (b.bleed > 0) bleed++; if (isNew('frac', b.frac > 0 && !b.splinted)) mine('bone', n); if (isNew('disl', !!b.disl)) mine('joint', n); if (isNew('sprain', b.sprain > 0.3 && !b.strapped)) mine('sprain', n); if (isNew('burn', b.burn > 0.15)) mine('burn', n); if (isNew('shrap', b.shrap > 0)) mine('shrap', n); if (isNew('inf', b.inf > 0.35)) mine('infect', n); }
      if (all > 1.2) mine('bleedbad'); if (!bleed && M.bleed && V.hp > 0) mine('stopped'); M.bleed = bleed > 0; if (V.hp < 15) mine('dying'); else if (V.hp < 36) mine('low'); if (w.fire > 0) mine('fire'); if (w.spored > 0.12) mine('spore'); if (w.conc > 0.5) mine('head');
      mine(V.food < 6 ? 'hungry3' : V.food < 20 ? 'hungry2' : V.food < 38 ? 'hungry1' : ''); mine(V.water < 6 ? 'thirsty3' : V.water < 20 ? 'thirsty2' : V.water < 38 ? 'thirsty1' : ''); if (w.chill > 0.55) mine('cold'); if ((M.wT = (M.wT || 0) - 1) <= 0) { M.wT = 9; M.heavy = w.inv.weight() > w.inv.carry(); } if (M.heavy) mine('heavy'); if (M.pain > 0 && !(w.pain > 0)) mine('pills'); M.pain = w.pain || 0;
      // the gun in your hand: only what you'd notice, never how many
      const it = w.inv.hand, G = A.gunOf(it), g = A.state(w).gun; if (G && !g.act) { const n = A.loaded(it, G), more = A.spare(w, it, G); if (n <= 0 && (M.gun === it.id && M.n > 0 || M.n === undefined)) mine(more ? 'empty' : 'noammo'); if (n > 0 && !more && M.gun === it.id && M.act) mine('lastmag'); M.gun = it.id; M.n = n; } M.act = !!(g.act && /reload|load|cyl/.test(g.act.kind)) || !!(M.act && g.act);
      if (it && it.key === 'flashlight' && it.lit !== false) { const c = it.cell ? it.cell.charge : 0; if (c <= 0) mine('dead'); else if (c < 0.12) mine('battery'); } const st = A.stamina(); if (st < 0.06 && M.st > 0.2) mine('tired'); M.st = st;
      for (const p of A.players()) if (p !== w && p.team === w.team && p.name) { const v = p.down ? p.down.dead ? 2 : p.down.ko ? 1 : 0 : 0, o = M.fr || (M.fr = new Map()); const far = Math.hypot(p.x - w.x, p.y - w.y); if (v && v > (o.get(p) || 0) && (far < 80 || far < 240 && A.sees(p))) mine(v === 2 ? 'friend' : 'friendko', p.name); o.set(p, v); }
      const b = said.get(w); if (want && t - M.last > (want.p >= 6 ? 0.8 : 2.6) && !(b && b.t < b.full && b.p >= want.p)) { const q = want; want = null; M.last = t; M.cd[q.topic] = t + (AGAIN[q.topic] || 20) * rnd(0.9, 1.3); const i = draw('me', q.topic, () => true); if (b && !b.own && b.t < b.end - 0.5) return; say(w, ['m', q.topic, i, q.gap, A.style()]); const nb = said.get(w); if (nb) nb.p = q.p; }
      if (want && t - want.t > 6) want = null;
    }
    let sT = 0, yT = 0;
    return {
      step(dt) {
        const t = now(); if ((sT -= dt) <= 0) { sT = 0.12; if (A.runs()) for (const S of A.squads()) if (S.men.length) squad(S); } if ((yT -= dt) <= 0) { yT = 0.3; you(0.3); }
        for (let i = Q.length - 1; i >= 0; i--) if (Q[i].t <= t) { const q = Q.splice(i, 1)[0]; if (!q.S.men.includes(q.b) || q.b.w.down && q.topic !== 'thanks') continue; if (q.chat) { const X = q.X; if (X.off || q.S.tk.hot || X.who.some(m => !up(m) || !q.S.men.includes(m) || m.run || m.zed >= 0 && Math.hypot(A.horde.x[m.zed] - m.w.x, A.horde.y[m.zed] - m.w.y) < 170)) { X.off = true; for (const m of X.who) m.chatE = 0; continue; } q.S.tk.quiet = t; for (const m of X.who) m.chatW = m === q.b ? (q.to || X.who[0]).w : q.b.w; if (audience(q.b.w)) say(q.b.w, [...q.chat, '']); } else if (!busy(q.b.w)) cue(q.S, q.b, q.topic, {at: q.at, force: !q.soft, last: q.topic !== 'mandown' && q.topic !== 'kill'}); }
        drawAll(dt);
      },
      follow, mine, got(w, q) { if (w && Array.isArray(q)) put(w, q); }, nameOf, styleOf,
      /** something typed: over his head, and whoever is near enough has an opinion about it */
      typed(w, text, style, mood) { put(w, ['t', text, mood || '', '', style]); },
      heardText(w, text, reach) {
        const t = now(), s = text.toLowerCase(), k = /\b(hi|hey|hello|yo|howdy|szia|hell[oó]|cs[aá])\b/.test(s) ? 'greetre' : /\b(please|don'?t shoot|friend|peace|surrender|truce|mercy|sorry|help|kérlek|ne lőj|béke|segítség|bocs)\b/.test(s) ? 'begre' : /\b(idiot|stupid|dumb|ugly|loser|coward|trash|noob|moron|shit|fuck|bitch|bastard|ass|kurva|geci|köcsög|hülye|seggfej|bazmeg|barom|szar|anyád|gyökér)\w*/.test(s) ? 'insultre' : /\b(ha){2,}|\blol\b|\blmao\b|\brofl\b/.test(s) ? 'laughre' : /\?\s*$/.test(s) ? 'askre' : 'heckle';
        for (const S of A.squads()) { if (!S.men.length || !S.tk) continue; const b = S.men.filter(m => up(m) && Math.hypot(m.w.x - w.x, m.w.y - w.y) < reach).sort((p, q) => Math.hypot(p.w.x - w.x, p.w.y - w.y) - Math.hypot(q.w.x - w.x, q.w.y - w.y))[0]; if (b && b.w.team !== w.team) Q.push({t: t + Math.min(1.6, text.length / 34) + rnd(0.3, 0.8), S, b, topic: S.tk.hot ? k : 'overheard', at: [w.x, w.y], soft: !S.tk.hot}); }
      },
      /** something happened there that anybody near would remark on */
      saw(topic, x, y, r = 230) { for (const S of A.squads()) { if (!S.men.length || !S.tk) continue; const b = S.men.find(m => up(m) && Math.hypot(m.w.x - x, m.w.y - y) < r); if (b) Q.push({t: now() + rnd(0.3, 0.7), S, b, topic, at: [x, y], soft: true}); } },
      /** as it would sound: the letters go to somebody else's canvas (the character page) */
      sample: (text, st, mood, K, o) => { if (A.snd.unlock) A.snd.unlock(); const B = new V.Bubble(text, st, V.moodOf(text, mood), K, o), m = V.moodOf(text, mood); let n = 0, k = 0; return {B, el: B.el, end: B.typing + 1.6, step(t) { const q = B.step(t); if (q > n) { const c = B.L[q - 1]; n = q; if (/[^\s.,!?]/.test(c.ch) && ++k % 2) V.tick(A.snd, st, m, c.ch, null); } return t < B.typing; }}; },
      /** a tap on the shoulder: this enemy does something no look at him would show */
      cue: (w, topic) => { for (const S of A.squads()) { const b = S.men.find(m => m.w === w); if (b && S.tk) return cue(S, b, topic); } }, clear() { for (const b of said.values()) b.el.remove(); said.clear(); Q.length = 0; want = null; }, said, get queue() { return Q; }, textOf,
    };
  }
  global.Talk = {create, SOUNDS: V.SOUNDS};
})(typeof window !== 'undefined' ? window : globalThis);
