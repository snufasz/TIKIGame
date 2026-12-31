/*
 * host.js — a server: the ordinary game with nobody at it, that others come into (sync.js says how, net.js how they get here).
 * It has its own clock, keeps the world on disk, and knows who may do what. What you see of it is serverui.js.
 *
 *   const H = Host.create({world: Game.world, NET, frame: dt => ..., store: {load(name), save(name, text)}, ask: {listen(port, cb), ...}, version})
 *   await H.start({name, max, place, size, zombies, ...})      H.run('spawn zombie 5')      H.stop()
 */
(function (global) {
  'use strict';
  const FIRST = {name: 'Tiki server', max: 12, place: 'city', size: 'small', decor: 100, sight: false, router: false, seed: '', time: 'day', sky: 'clear', zombies: 40, foes: 0, port: 27115, admins: null};
  function create(A) {
    const G = A.world, N = A.NET, H = {log: [], on: false, code: '', status: '', conf: {...FIRST}, people: {}, players: N.players, changed: () => {}, FIRST}; let link = null, timer = 0, last = 0, saveT = 0, owe = 0;
    const note = t => { H.log.push([Date.now(), t]); if (H.log.length > 400) H.log.shift(); if (H.logged) H.logged(t); }, who = key => H.people[key] || (H.people[key] = {name: '', admin: false, ban: false, at: null}); H.note = note;
    const read = async n => { try { return JSON.parse(await A.store.load(n) || 'null'); } catch (e) { note('Could not read ' + n + ': ' + e.message); return null; } };
    H.load = async () => { Object.assign(H.conf, await read('server') || {}); H.people = await read('players') || {}; H.has = !!(await read('world')); return H; };
    const keepConf = () => A.store.save('server', JSON.stringify(H.conf)), keepPeople = () => A.store.save('players', JSON.stringify(H.people)); H.keepConf = keepConf;
    /** everything as it is now, on disk */
    H.save = async () => { if (!H.on) return; for (const P of H.players.values()) if (P.in) who(P.key).at = N.savedOf(P); const W = {v: 1, rev: window.City.rev, map: G.mapNow(), light: G.light(), see: G.seeing(), ff: G.friendly(), sky: G.skyState(), items: G.itemsOut(), doors: G.doorsOut(), works: G.worksOut(), boxes: G.boxesOut(), maps: G.mapsOut(), zeds: G.zedsOut()}; await A.store.save('world', JSON.stringify(W)); await keepPeople(); };
    const run = t => G.runHere(t);
    /** another world: what anybody had, and how he was, belonged to the old one */
    let laying = false; const anew = () => { for (const k in H.people) H.people[k].at = null; };
    async function world(fresh) {
      let W = fresh ? null : await read('world'); const C = H.conf; if (W && W.map && W.map.kind !== 'arena' && W.rev !== window.City.rev) { W = null; note('Towns are built differently in this version, so the world starts anew'); } if (W && W.map) { try { laying = true; try { G.goMap(W.map); } finally { laying = false; } G.clearAll(); G.setEnv({light: W.light, see: W.see || 0, ff: W.ff, sky: W.sky || []}); G.worksIn(W.works || {}); G.boxesIn(W.boxes || []); G.mapsIn(W.maps || []); G.doorsIn(W.doors); G.itemsIn((W.items || []).map(q => ({...q, n: N.itemId()}))); G.zedsIn(W.zeds || []); note('The world is as it was left'); return; } catch (e) { note('The saved world could not be used: ' + e.message); } }
      if (C.place === 'arena') run('map arena'); else { G.decor(+C.decor); run(`map ${C.place} ${C.size}` + (/^\d+$/.test(C.seed) ? ' ' + C.seed : '')); } G.clearAll(); run('light ' + C.time); run('sight ' + (C.sight ? 'on' : 'off')); run(C.sky === 'clear' ? 'weather clear' : `weather ${C.sky} 80`); anew(); if (+C.zombies) scatter(+C.zombies); if (+C.foes) run('spawn enemy ' + C.foes); note('A new world: ' + C.place + (C.place === 'arena' ? '' : ', ' + C.size));
    }
    /** zombies all over the place, not on top of whoever comes in */
    function scatter(n) { const L = []; for (let k = 0; k < n * 6 && L.length < n; k++) { const p = G.anywhere(); if (p) L.push([p[0], p[1], Math.random() * 4 | 0, 0, 1]); } G.zedsIn(L); }
    H.start = async (fresh, o = {}) => {
      if (H.on) return; await keepConf(); const C = H.conf; H.status = 'Making the world'; H.changed(); await new Promise(r => setTimeout(r, 30));
      N.serve({v: A.version(), f: A.fit && A.fit(), id: () => C.id, max: Math.max(2, Math.min(12, +C.max || 12)), name: C.name, log: note, changed: () => { H.changed(); keepPeople(); roster(); }, ran: (P, id, t) => { const q = asked.get(id); if (!q) return; const s = P.name + ': ' + (t || 'done'); if (q.P) N.toOne(q.P, ['con', s]); else note(s); }, isAdmin, banned: k => !!(H.people[k] && H.people[k].ban), saved: k => H.people[k] && H.people[k].at || null, moved: () => { newRun(); if (!laying) anew(); }, like: H.like, ready: H.ready, keep: (k, d) => { const p = who(k); p.name = d.name; p.at = d; }, run: command});
      await world(fresh); if (!C.id) { C.id = global.Net.newCode().toLowerCase() + global.Net.newCode().toLowerCase(); } if (!C.code) C.code = global.Net.newCode(); await keepConf(); C.running = true; await keepConf(); H.on = true; H.has = true; last = performance.now(); timer = setInterval(turn, 8); saveT = 60;
      link = global.Net.host({code: C.code, info: () => ({v: A.version(), f: A.fit && A.fit(), name: C.name, id: C.id, n: H.players.size, max: +C.max, door: H.door || 'off'}), direct: () => H.direct || '', on: {open: c => N.arrive(c), status: t => { H.status = t; H.changed(); }}}); H.code = link.code; if (A.listen) try { const d = await A.listen(+C.port || 27115, c => N.arrive(c), note, !!C.router, at); at(d); } catch (e) { note('Nobody can join by address: ' + e.message); } H.changed(); note('Join code ' + H.code);
    };
    /** where the port is to be found from outside, whenever that's looked at again: {direct: 'ip:port', door: 'open' (the router let it in), 'shared' (it did, but the provider gives several homes one address), 'refused', 'off' (nobody asked for it)} */
    function at(d) { if (!d || typeof d !== 'object') d = {direct: d || '', door: 'off'}; const was = H.door; if (d.direct === H.direct && d.door === was) return; if (was === 'open' && d.door === 'refused') note('The router does not keep the port open any more'); if (was !== d.door && d.door === 'open' && was) note('The router lets people in again'); if (d.door === 'shared' && was !== 'shared') note('The router opened the port, but your internet provider gives several homes the same address: nobody can come in that way. The join code still works for most people'); H.direct = d.direct; H.door = d.door; H.changed(); }
    /** the server's clock: steps of a sixtieth, never more than a few at once */
    // ---- a run: over when everybody here is dead. Then they see what they did, and it starts again when all of them are ready or the time is up
    const TL = global.Tally, run1 = TL ? new TL.Run() : null; let runT = 0, toldT = 0; const inHere = () => [...H.players.values()].filter(p => p.in), about = p => ({key: p.key, id: p.id, name: p.name, dead: !!(p.w.down && p.w.down.dead), got: p.got ? TL.unpack(p.got) : null, honor: p.honor || 0});
    const bestOf = () => Object.values(H.people).filter(p => p.best && !p.ban).map(p => ({...p.best, name: p.name})).sort((a, b) => b.score - a.score || b.kills - a.kills).slice(0, 10), howItGoes = () => { toldT = 0; N.toAll(['yl', {likes: run1.counts(), ready: run1.ready.size, of: inHere().length, left: Math.round(run1.left)}]); };
    function runStep(dt) {
      if (!run1 || (runT += dt) < 0.2) return; const d = runT; runT = 0; const L = inHere(), what = run1.step(d, L.map(about)); if (run1.over && !what && (toldT += d) > 5) howItGoes();
      if (what === 'over') { for (const q of run1.over.rows) { const p = who(q.key), s = TL.unpack(q.r), b = {score: q.score, grade: q.grade, kills: s.kills, t: s.t}; p.name = p.name || q.name; if ((s.kills || s.t >= 30) && (!p.best || b.score > p.best.score)) p.best = b; } keepPeople(); note('Everybody is dead. ' + run1.over.rows.map(q => `${q.name} ${q.grade} (${q.r[0]} kills)`).join(', ')); N.toAll(['end', run1.over, bestOf()]); howItGoes(); H.changed(); }
      else if (what === 'again') { for (const p of L) if (p.w.down && p.w.down.dead) N.toOne(p, ['rs', G.spawnPoint()]); newRun(); N.toAll(['end', 0]); if (L.length) note('A new run'); H.changed(); }
    }
    function newRun() { if (run1) { run1.reset(); for (const p of H.players.values()) p.got = null; } }
    H.like = (P, id) => { const q = run1 && run1.like(P.key, id); if (q) { note(`${P.name} likes ${q.name}`); howItGoes(); } }; H.ready = P => { if (run1 && run1.over) { run1.ready.add(P.key); howItGoes(); } }; H.run1 = run1;
    function turn() { const t = performance.now(), gap = Math.min(200, t - last); last = t; owe += gap; let n = 0; while (owe >= 16 && n++ < 6) { const dt = Math.min(0.04, owe > 80 ? 0.033 : 0.0167); owe -= dt * 1000; const t1 = H.meter ? performance.now() : 0; try { A.frame(dt); runStep(dt); if (H.meter) H.meter(performance.now() - t1); } catch (e) { H.err = e; if (!H.said || t - H.said > 5000) { H.said = t; note('Something went wrong: ' + e.message); console.error(e.stack); } } } if (owe > 200) owe = 0; if ((saveT -= gap / 1000) <= 0) { saveT = 60; H.save(); } }
    /** quit: the program is closing, and it's to go on by itself when it's opened again */
    H.stop = async quit => { if (!H.on) return; await H.save(); H.conf.running = !!quit; await keepConf(); H.on = false; clearInterval(timer); if (link) link.close(); N.leave(); await new Promise(r => setTimeout(r, 300)); /* (so that everybody hears why) */ if (A.unlisten) A.unlisten(); H.code = ''; H.status = ''; note('Stopped'); H.changed(); };
    /** who isn't let in any more: [[key, name], ...] */
    H.banned = () => Object.entries(H.people).filter(([, p]) => p.ban).map(([k, p]) => [k, p.name || 'Somebody']); H.letIn = k => { if (H.people[k]) { H.people[k].ban = false; keepPeople(); note((H.people[k].name || 'Somebody') + ' is let in again'); H.changed(); } };
    H.newCode = async () => { H.conf.code = global.Net.newCode(); await keepConf(); if (link) { link.close(); const C = H.conf; link = global.Net.host({code: C.code, info: () => ({v: A.version(), f: A.fit && A.fit(), name: C.name, id: C.id, n: H.players.size, max: +C.max, door: H.door || 'off'}), direct: () => H.direct || '', on: {open: c => N.arrive(c), status: t => { H.status = t; H.changed(); }}}); H.code = link.code; H.changed(); } };
    // ================================================================ commands: typed here, or by an admin in the game (P)
    const find = t => { t = String(t || '').trim().toLowerCase(); const L = [...H.players.values()].filter(p => p.in), one = L.find(p => p.name.toLowerCase() === t), some = L.filter(p => p.name.toLowerCase().startsWith(t)); return one ? {p: one} : !t ? {no: 'Who?'} : some.length === 1 ? {p: some[0]} : {no: some.length ? 'Which one: ' + some.map(p => p.name).join(', ') : `Nobody here called ${t}.`}; };
    const known = t => { t = String(t || '').trim().toLowerCase(); return Object.keys(H.people).filter(k => H.people[k].name.toLowerCase() === t); };
    /** the names given admin before they were ever here: the first one who comes in with it is it, and from then on his computer is what counts */
    const waits = () => H.conf.admins || (H.conf.admins = []); function isAdmin(k, name) { const p = H.people[k]; if (p && p.admin) return true; const i = waits().findIndex(n => n.toLowerCase() === String(name).toLowerCase()); if (i < 0 || p && p.ban) return false; waits().splice(i, 1); const q = who(k); q.admin = true; q.name = name; keepConf(); keepPeople(); return true; }
    /** everybody who is admin: here, away, or still to come */
    H.admins = () => { const L = Object.keys(H.people).filter(k => H.people[k].admin).map(k => { const p = [...H.players.values()].find(q => q.in && q.key === k); return {name: p ? p.name : H.people[k].name || 'Player', here: !!p, key: k}; }); return L.concat(waits().map(n => ({name: n, here: false, waits: true}))); };
    /** the admins in the game see who is on, too */
    const roster = () => { const L = [...H.players.values()].filter(p => p.in).map(p => [p.name, p.admin ? 1 : 0]); for (const p of H.players.values()) if (p.in && p.admin) N.toOne(p, ['ros', L]); }; const asked = new Map(); let askN = 0;
    /** something about a player that his own computer does */
    function askFor(line, L, P) { const id = ++askN; asked.set(id, {P}); if (asked.size > 40) asked.delete(asked.keys().next().value); for (const p of L) N.toOne(p, ['run', line, id]); return ''; }
    const warpTo = (p, w) => { const at = G.placesAt(w.x, w.y, 6), q = at[1 + Math.floor(Math.random() * Math.max(1, at.length - 1))] || at[0] || [w.x, w.y]; N.toOne(p, ['warp', Math.round(q[0]), Math.round(q[1])]); };
    const OWN = {
      bring(t, P) { if (!P) return 'Only from inside the game: it brings them to you.'; const L = /^all$/i.test(t) ? [...H.players.values()].filter(p => p.in && p !== P) : null, f = L ? null : find(t); if (f && f.no) return f.no; for (const p of L || [f.p]) warpTo(p, P.w); return (L || [f.p]).map(p => p.name).join(', ') || 'Nobody else is here.'; },
      goto(t, P) { if (!P) return 'Only from inside the game.'; const f = find(t); if (f.no) return f.no; warpTo(P, f.p.w); return f.p.name; },
      respawn(t, P) { const raise = p => { if (!(p.w.down && p.w.down.dead)) return false; N.toOne(p, ['rs', G.spawnPoint()]); return true; }; if (/^all$/i.test(t)) { const n = [...H.players.values()].filter(p => p.in && raise(p)).length; return n ? n + (n > 1 ? ' players' : ' player') + ' back' : 'Nobody is dead.'; } if ((!t || /^me$/i.test(t)) && P) return raise(P) ? 'Back again' : 'You are not dead.'; const f = find(t); return f.no || (raise(f.p) ? f.p.name + ' is back' : f.p.name + ' is not dead.'); },
      kick(t) { const f = find(t); if (f.no) return f.no; f.p.conn.close('sent away'); return f.p.name + ' was sent away'; },
      ban(t) { const f = find(t); if (f.no) return f.no; setTimeout(() => H.changed(), 0); const q = who(f.p.key); q.ban = true; q.name = f.p.name; q.admin = false; f.p.conn.close('sent away for good'); keepPeople(); return f.p.name + ' is not let in any more'; },
      unban(t) { const L = known(t).filter(k => H.people[k].ban); if (!L.length) return `${t || 'Nobody'} is not banned.`; for (const k of L) H.people[k].ban = false; keepPeople(); return t + ' is let in again'; },
      admin(t) { const f = find(t); if (f.no) { const n = String(t || '').trim().slice(0, 16), k = known(n)[0]; if (!n) return f.no; if (k) { H.people[k].admin = true; keepPeople(); H.changed(); return H.people[k].name + ' is an admin now'; } if (!waits().some(q => q.toLowerCase() === n.toLowerCase())) waits().push(n); keepConf(); H.changed(); return n + ' will be an admin when he joins'; } who(f.p.key).admin = f.p.admin = true; who(f.p.key).name = f.p.name; N.toOne(f.p, ['adm', 1]); keepPeople(); H.changed(); roster(); return f.p.name + ' is an admin now'; },
      unadmin(t) { const n0 = String(t || '').trim().toLowerCase(), w = waits().findIndex(n => n.toLowerCase() === n0); if (w >= 0) { const n = waits().splice(w, 1)[0]; keepConf(); H.changed(); return n + ' will not be an admin'; } const L = known(t); for (const k of L) H.people[k].admin = false; const f = find(t); if (f.p) { who(f.p.key).admin = f.p.admin = false; N.toOne(f.p, ['adm', 0]); } keepPeople(); H.changed(); roster(); return f.p || L.length ? (f.p ? f.p.name : t) + ' is not an admin any more' : f.no; },
      players: () => [...H.players.values()].filter(p => p.in).map(p => p.name + (p.admin ? ' (admin)' : '') + (p.w.down && p.w.down.dead ? ', dead' : '')).join('\n') || 'Nobody is here.',
    };
    /** one line, or several with ; between them. P: the player who typed it (nobody: whoever sits at the server) */
    function command(text, P) {
      const out = []; for (const line of String(text).split(';')) {
        const m = /^\s*(\S+)\s*(.*?)\s*$/.exec(line); if (!m) continue; const n = m[1].toLowerCase(); const aim = G.aimed(line.trim()); if (aim && aim.bad) { out.push(aim.bad); continue; } if (aim) { const L = [...H.players.values()].filter(p => p.in && (aim.who.includes(p.w) || aim.me && P && p === P || aim.all)); out.push(L.length ? askFor(aim.line, L, P) : 'Nobody is here.'); continue; } if (G.isAbout(n) && !P) { out.push(`Whom? For example: ${n === 'give' ? 'give ak47 to Bob' : n + (n === 'hurt' ? ' burn' : '') + ' to Bob'}, or to all.`); continue; } if (OWN[n]) { out.push(OWN[n](m[2], P)); continue; }
        const near = P ? P.w : [...H.players.values()].map(p => p.w).find(w => w && !(w.down && w.down.dead)) || G.ME; out.push(N.world(() => G.as(near, () => run(line)))); if (/^(clear|remove)$/.test(n)) N.itemsAgain(n === 'clear' || /zomb/i.test(m[2])); H.changed();
      } return out.filter(Boolean).join('\n');
    }
    H.run = (t, P) => command(t, P); H.OWN = OWN; H.find = find; return H;
  }
  global.Host = {create, FIRST};
})(typeof window !== 'undefined' ? window : globalThis);
