/*
 * console.js — the test console: the key left of 1 (or F2) opens it over the top of the game. Type a command, Enter runs it. What fits what
 * you've typed so far shows underneath; Tab fills it in, the arrows go through what you typed before.
 * This file is only the console itself; the commands are in game.js (consoleCommands).
 *
 *   const C = Console.create(screenEl, {opened(), closed(), snd(name)});
 *   C.add('give', {group, use: '<thing> [how many]', help, args: [() => [[value, note], ...], ...], run(args) -> text | undefined});
 *   (whole: true = everything after the command is one word: 'give bear trap')
 *   C.run('give ak47; light night')   C.open()  C.close()  C.on
 */
(function (global) {
  'use strict';
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; }, plain = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '');
  /** what somebody meant: the exact word, else the only thing that starts with it or has it in its name. {hit} or {many: [...]} or {} */
  function find(list, typed) {
    const t = plain(typed); if (!t) return {}; const L = list.map(q => Array.isArray(q) ? q : [q, '']), exact = L.find(q => plain(q[0]) === t) || L.find(q => plain(q[1]) === t); if (exact) return {hit: exact[0]};
    for (const f of [q => plain(q[0]).startsWith(t) || plain(q[1]).startsWith(t), q => plain(q[0]).includes(t) || plain(q[1]).includes(t)]) { const M = L.filter(f); if (M.length === 1) return {hit: M[0][0]}; if (M.length) return {many: M.map(q => q[0])}; } return {};
  }
  function create(screen, api) {
    let show = 8; const box = el('div', 'con'), log = el('div', 'con-log'), row = el('form', 'con-row'), inp = el('input'), ghost = el('div', 'con-ghost'), field = el('label', 'con-field'), sug = el('div', 'con-sug'), CMD = new Map(), past = []; let at = 0, on = false, pick = 0, L = [];
    box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Console'); log.setAttribute('aria-live', 'polite'); field.append(ghost, inp); row.append(el('span', '', '>'), field); ghost.setAttribute('aria-hidden', 'true'); box.append(log, row, sug); screen.append(box);
    Object.assign(inp, {type: 'text', spellcheck: false, autocomplete: 'off'}); inp.setAttribute('autocapitalize', 'off'); inp.setAttribute('aria-label', 'Command');
    for (const t of ['pointerdown', 'pointerup', 'pointermove', 'wheel', 'contextmenu', 'keyup', 'click']) box.addEventListener(t, e => e.stopPropagation());
    let hears = null; const say = (t, c) => { if (hears) { hears.push(String(t)); return; }  for (const s of String(t).split('\n')) log.append(el('div', c || '', s)); while (log.childElementCount > 300) log.firstChild.remove(); log.scrollTop = 1e9; };
    /** a line in the log with buttons on it: rows [{text, note, acts: [[label, command]]}]. A button runs its command and says how it went on the same line */
    function rows(R) {
      const g = el('div', 'con-list'); for (const q of R) { if (q.head) { g.append(el('div', 'con-head', q.head)); continue; } const r = el('div', 'con-item'), n = el('span', 'con-note', q.note || ''); r.append(el('b', '', q.text), n);
        for (const [label, line, big] of q.acts || []) { const b = el('button', '', label); b.type = 'button'; b.tabIndex = -1; b.title = line; b.addEventListener('click', () => { if (big) { say('> ' + line, 'me'); const top = log.lastChild; run(line); show1(top); } else { const kept = log.childElementCount, was = log.scrollTop; run(line); const said = log.childElementCount > kept ? log.lastChild : null; r.classList.toggle('bad', !!said && said.className === 'bad'); n.textContent = said ? said.textContent : 'Done'; while (log.childElementCount > kept) log.lastChild.remove(); log.scrollTop = was; } inp.focus(); }); r.append(b); }
        g.append(r); } log.append(g);
    }
    /** from that line on, with room to read it if it's long */
    function show1(top) { log.classList.toggle('tall', log.childElementCount > 1 && log.scrollHeight - top.offsetTop > log.clientHeight); if (top.parentNode && log.scrollHeight - top.offsetTop > log.clientHeight) log.scrollTop = top.offsetTop - log.firstChild.offsetTop; }
    /** the commands and their words that fit what's typed */
    function fits() {
      const s = inp.value, last = s.slice(s.lastIndexOf(';') + 1).replace(/^\s+/, ''), W = last.split(/\s+/), cur = W[W.length - 1]; L = [];
      const like = (A, t) => { t = plain(t); const a = [], b = []; for (const q of A) { const [v, n] = Array.isArray(q) ? q : [q, '']; const x = plain(v), y = plain(n); if (x.startsWith(t) || y.startsWith(t)) a.push([v, n]); else if (t && (x.includes(t) || y.includes(t))) b.push([v, n]); } return a.concat(b); };
      if (W.length <= 1) { if (cur) { const t = plain(cur), A = [...CMD.values()]; L = A.filter(c => plain(c.name).startsWith(t)).concat(A.filter(c => plain(c.name).indexOf(t) > 0)).map(c => [c.name, c.help]); } }
      else { const c = CMD.get(W[0].toLowerCase()), who = c && api.about && api.about(c.name) && toWhom(last), a0 = c && c.args && c.args.length, a = who ? api.names() : c && !a0 && api.about && api.about(c.name) ? api.names() :  c && c.args && c.args[c.whole ? 0 : W.length - 2]; if (a) L = like(typeof a === 'function' ? a(W) : a, who ? who[1] : c.whole ? W.slice(1).join(' ') : cur); }
      pick = Math.min(pick, Math.max(0, L.length - 1)); sug.replaceChildren(); const from = Math.max(0, Math.min(pick - 3, L.length - show));
      L.slice(from, from + show).forEach(([v, n], k) => { const b = el('button', k + from === pick ? 'hot' : ''); b.type = 'button'; b.tabIndex = -1; b.append(el('b', '', v), el('span', '', n)); b.addEventListener('click', () => { pick = k + from; fill(); inp.focus(); }); sug.append(b); }); if (L.length > show) sug.append(el('i', '', `${L.length} in all`)); preview();
    }
    /** the rest of the word in grey, behind the cursor: what Tab would put there */
    function preview() { const s = inp.value; ghost.replaceChildren(); if (!L.length || !s) return; const v = L[pick][0], k = wordAt(s), cur = s.slice(k); ghost.append(el('span', '', s), el('i', '', v.toLowerCase().startsWith(cur.toLowerCase()) ? v.slice(cur.length) : '  ' + v)); }
    /** 'give ak47 to B': the name being typed after to */
    const toWhom = s => /^\S+\s+(?:.*\s)?to\s+(.*)$/i.exec(s);
    /** where the word being typed begins */
    function wordAt(s) { const from = s.lastIndexOf(';') + 1, t0 = s.slice(from), w0 = toWhom(t0), c0 = CMD.get(t0.trim().split(/\s+/)[0].toLowerCase()); if (w0 && c0 && api.about && api.about(c0.name)) return s.length - w0[1].length; if (c0 && api.about && api.about(c0.name) && !(c0.args && c0.args.length) && /\S\s/.test(t0)) return from + t0.length - t0.replace(/^\s*\S+\s+/, '').length; const W = s.slice(from).replace(/^\s+/, '').split(/\s+/), c = W.length > 1 && CMD.get(W[0].toLowerCase()); return c && c.whole ? s.indexOf(W[0], from) + W[0].length + 1 : Math.max(s.lastIndexOf(' '), from - 1) + 1; }
    function fill() { if (!L.length) return; const s = inp.value, k = wordAt(s); inp.value = s.slice(0, k) + L[pick][0] + ' '; pick = 0; fits(); }
    function one(line) {
      const W = line.trim().split(/\s+/); if (!W[0]) return; const n = W.shift().toLowerCase(); let c = CMD.get(n); if (!c) { const f = find([...CMD.keys()], n); if (f.many) { say('Which one: ' + f.many.join(', '), 'bad'); return; } c = f.hit && CMD.get(f.hit); }
      if (!c) { say(`No command called ${n}. Type help for the list.`, 'bad'); return; }
      if (api.gate) { const g = api.gate(c.name, c.name + ' ' + line.trim().slice(n.length).trim()); if (g !== undefined) { if (g && g.bad) say(g.bad, 'bad'); else if (g) say(g); return; } }
      try { const r = c.run(W, line.trim().slice(n.length).trim()); if (r && r.bad) say(r.bad, 'bad'); else if (r) say(r); } catch (e) { say('That went wrong: ' + (e && e.message || e), 'bad'); }
    }
    const run = line => { for (const q of /^\s*bind\s/i.test(line) ? [line] : line.split(';')) one(q); };
    row.addEventListener('submit', e => e.preventDefault());
    inp.addEventListener('input', () => { if (log.classList.contains('tall')) { log.classList.remove('tall'); log.scrollTop = 1e9; } pick = 0; fits(); });
    box.addEventListener('keydown', e => {
      e.stopPropagation(); const k = e.key, id = global.Keys ? global.Keys.id(e) : ''; if ((global.Keys ? global.Keys.at(id) === 'con' && id.length > 1 && id !== 'space' : e.code === 'Backquote') && !e.shiftKey || k === 'F2' || k === 'Escape') { e.preventDefault(); close(); return; }
      if (k === 'Tab') { e.preventDefault(); if (e.shiftKey) { if (L.length) { pick = (pick + 1) % L.length; fits(); } } else fill(); return; }
      if (k === 'Enter') { e.preventDefault(); const s = inp.value.trim(); inp.value = ''; if (s) { if (past[past.length - 1] !== s) past.push(s); at = past.length; say('> ' + s, 'me'); const top = log.lastChild; run(s); show1(top); } pick = 0; fits(); return; }
      if (k === 'ArrowUp' || k === 'ArrowDown') { e.preventDefault(); if (!past.length) return; at = Math.max(0, Math.min(past.length, at + (k === 'ArrowUp' ? -1 : 1))); inp.value = past[at] || ''; pick = 0; fits(); }
      if (k === 'PageUp' || k === 'PageDown') { e.preventDefault(); log.scrollTop += (k === 'PageUp' ? -1 : 1) * log.clientHeight * 0.8; }
    });
    /** run it and give back what it said, instead of showing it */
    function exec(line) { const L = hears = [], g = api.gate; api.gate = null; try { run(line); } finally { hears = null; api.gate = g; } return L.join('\n'); }
    function open() { if (on) return; on = true; box.hidden = false; const h = screen.clientHeight || 540; show = h < 700 ? 4 : 8; box.style.setProperty('--log', Math.round(Math.min(320, h * 0.24)) + 'px'); box.style.setProperty('--tall', Math.round(h * 0.72) + 'px'); if (!log.childElementCount) say(api.first || 'Type help for the list of commands. Tab fills in, Esc closes.'); inp.value = ''; at = past.length; fits(); api.opened(); inp.focus(); log.scrollTop = 1e9; }
    function close() { if (!on) return; on = false; box.hidden = true; api.closed(); }
    const C = {get on() { return on; }, el: box, input: inp, log, say, rows, run, exec, open, close, toggle() { on ? close() : open(); }, find, get(n) { return CMD.get(n); }, get list() { return [...CMD.values()]; }, add(name, o) { CMD.set(name, Object.assign({name, help: '', group: 'Other'}, o)); }, wipe() { log.replaceChildren(); }};
    C.add('help', {group: 'Console', use: '[command]', help: 'This list, or how to use one command', args: [() => [...CMD.keys()].map(k => [k, CMD.get(k).help])], run(a) {
      if (a[0]) { const c = CMD.get(a[0].toLowerCase()); if (!c) return {bad: 'No command called ' + a[0]}; const w = c.args && c.args[0] && (typeof c.args[0] === 'function' ? c.args[0]() : c.args[0]).map(q => Array.isArray(q) ? q[0] : q); return `${c.name} ${c.use || ''}\n${c.help}${w && w.length ? '\n' + w.join(', ') : ''}`; }
      const G = new Map(); for (const c of CMD.values()) { if (!G.has(c.group)) G.set(c.group, []); G.get(c.group).push(c); } const w = Math.max(...[...CMD.values()].map(c => (c.name + ' ' + (c.use || '')).length)) + 2;
      return [...G].map(([g, L]) => g.toUpperCase() + '\n' + L.map(c => '  ' + (c.name + ' ' + (c.use || '')).padEnd(w) + c.help).join('\n')).join('\n'); }});
    C.add('wipe', {group: 'Console', help: 'Empties this window', run() { C.wipe(); }});
    return C;
  }
  global.Console = {create, find};
})(typeof window !== 'undefined' ? window : globalThis);
