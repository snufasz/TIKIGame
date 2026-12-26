/*
 * chat.js — what players type to each other: the lines at the left, and the box to type in. Who gets to read what is decided in sync.js (on a server) and game.js.
 *   const C = Chat.create({space: el, send(text, way), ways() -> [['near', 'Nearby'], ['radio', 'Radio']], opened(), closed(), snd(kind)})
 *   C.open(), C.close(), C.on      C.line({name, colour, family, text, way})   a new line      C.step(dt)      C.wipe()
 * near: whoever is close enough reads it, and it stands over your head. radio: everybody with a walkie talkie that's on. dead: the dead among themselves, wherever they are. server: from the server itself
 */
(function (global) {
  'use strict';
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; }, KEEP = 60, STAY = 11, MOST = 160;
  const CSS = `.tk-chat{position:absolute;left:28px;bottom:150px;width:620px;z-index:7;color:#fff;font:400 22px/1.28 Silkscreen,TkPixelify,monospace;pointer-events:none;display:flex;flex-direction:column;gap:8px}
.tk-lines{max-height:250px;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end}.tk-lines>div{overflow-wrap:anywhere;padding:1px 6px;text-shadow:0 2px 0 #000,2px 0 0 #000,-2px 0 0 #000,0 -2px 0 #000;transition:opacity .5s}.tk-lines>div.old{opacity:0}.tk-lines b{font-weight:400}.tk-lines i{font-style:normal;color:#b9bcc4}
.tk-chat.on{pointer-events:auto}.tk-chat.on .tk-lines{max-height:430px;overflow-y:auto;justify-content:flex-start;background:rgba(0,0,0,.55);scrollbar-width:thin;scrollbar-color:#777 transparent}.tk-chat.on .tk-lines>div.old{opacity:1}
.tk-type{display:flex;align-items:stretch;background:#000}.tk-type[hidden]{display:none}.tk-type button{flex:none;font:inherit;color:#000;background:#fff;border:0;border-radius:0;padding:6px 12px;cursor:pointer}.tk-type button[disabled]{cursor:default}.tk-type button.radio{background:#74dd62}.tk-type button.dead{background:#b18cff}.tk-type input{flex:1;min-width:0;font:inherit;color:#fff;background:none;border:0;border-radius:0;padding:6px 12px;outline:0}
.tk-ghosts{padding:0 6px;color:#cdb8ff;text-shadow:0 2px 0 #000,2px 0 0 #000,-2px 0 0 #000,0 -2px 0 #000}.tk-ghosts:empty{display:none}`;
  const TAG = {radio: 'Radio', dead: 'Dead', server: 'Server'}, tidy = s => String(s).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MOST);
  function create(A) {
    if (!document.getElementById('tkchatcss')) { const s = el('style'); s.id = 'tkchatcss'; s.textContent = CSS; document.head.append(s); }
    const box = el('div', 'tk-chat'), lines = el('div', 'tk-lines'), ghosts = el('div', 'tk-ghosts'), row = el('form', 'tk-type'), to = el('button'), inp = el('input'), L = [], past = []; let on = false, way = '', at = 0, clock = 0, was = ''; row.hidden = true; to.type = 'button'; to.tabIndex = -1; Object.assign(inp, {type: 'text', maxLength: MOST, spellcheck: false, autocomplete: 'off'}); inp.setAttribute('aria-label', 'Message'); lines.setAttribute('role', 'log'); row.append(to, inp); box.append(lines, ghosts, row); A.space.append(box);
    for (const t of ['pointerdown', 'pointerup', 'pointermove', 'wheel', 'contextmenu', 'click', 'dblclick', 'keyup', 'keypress']) box.addEventListener(t, e => { if (on) { e.stopPropagation(); if (t === 'contextmenu') e.preventDefault(); } });
    const ways = () => A.ways(), show = () => { const W = ways(); if (!W.some(q => q[0] === way)) way = W[0][0]; const n = W.find(q => q[0] === way)[1]; to.textContent = n; to.className = way; to.disabled = W.length < 2; inp.placeholder = W.length > 1 ? 'Tab: ' + W.find(q => q[0] !== way)[1] : ''; }, turn = () => { const W = ways(), i = W.findIndex(q => q[0] === way); way = W[(i + 1) % W.length][0]; was = way; show(); };
    to.addEventListener('click', () => { turn(); inp.focus(); }); row.addEventListener('submit', e => e.preventDefault());
    inp.addEventListener('keydown', e => {
      e.stopPropagation(); if (e.isComposing) return; const k = e.key; if (k === 'Escape') { e.preventDefault(); close(); } else if (k === 'Tab') { e.preventDefault(); turn(); } else if (k === 'Enter') { e.preventDefault(); const s = tidy(inp.value); if (s) { past.push(s); if (past.length > 30) past.shift(); A.send(s, way); } close(); }
      else if (k === 'ArrowUp' || k === 'ArrowDown') { e.preventDefault(); if (!past.length) return; at = Math.max(0, Math.min(past.length, at + (k === 'ArrowUp' ? -1 : 1))); inp.value = past[at] || ''; } else if (k === 'PageUp' || k === 'PageDown') { e.preventDefault(); lines.scrollTop += k === 'PageUp' ? -200 : 200; }
    });
    function open() { if (on) return; const W = ways(); if (!W.length) return; on = true; way = W.some(q => q[0] === was) ? was : W[0][0]; show(); row.hidden = false; box.classList.add('on'); inp.value = ''; at = past.length; A.opened(); inp.focus(); lines.scrollTop = 1e9; }
    function close() { if (!on) return; on = false; row.hidden = true; box.classList.remove('on'); for (const q of L) q.t = Math.max(q.t, clock - STAY + 2.5); A.closed(); }
    function line(q) {
      const d = el('div'), tag = TAG[q.way]; if (tag) { const t = el('i', '', q.way === 'server' ? 'Server: ' : tag + ' '); if (q.way === 'radio') t.style.color = '#74dd62'; if (q.way === 'dead') t.style.color = '#b18cff'; if (q.way === 'server') t.style.color = '#ffdf4d'; d.append(t); } if (q.way !== 'server') { const b = el('b', '', q.name + ': '); b.style.color = q.colour || '#fff'; d.append(b); } const s = el('span', '', tidy(q.text)); d.append(s); lines.append(d); L.push({d, t: clock}); while (L.length > KEEP) L.shift().d.remove(); if (on) lines.scrollTop = 1e9;
    }
    return {el: box, input: inp, line, open, close, tidy, get on() { return on; }, get way() { return way; }, set way(v) { was = way = v; if (on) show(); }, lines: L, wipe() { for (const q of L) q.d.remove(); L.length = 0; },
      /** who among the dead is speaking right now */
      ghosts(N) { const s = N.join(', '); if (ghosts.textContent !== s) ghosts.textContent = s; },
      step(dt) { clock += dt; for (let i = L.length - 1; i >= 0; i--) { const q = L[i], old = clock - q.t > STAY; if (old && q.old) break; if (old !== !!q.old) { q.old = old; q.d.classList.toggle('old', old); } } if (on && ways().length && !ways().some(q => q[0] === way)) show(); }};
  }
  global.Chat = {create, tidy, MOST, REACH: {whisper: 130, plain: 520, trail: 420, bounce: 520, shout: 900, scream: 1250}};
})(typeof window !== 'undefined' ? window : globalThis);
