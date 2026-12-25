/*
 * serverui.js — the window of the server program: how it's set up, the code to join with, who is on, and the console. Plain text and buttons; host.js does the work.
 *
 *   const U = ServerUI.create(parent, {H (host.js), con (console.js), choices: {place, size, time, sky}, name, exe: {onUpdate(cb), restart()} or null})
 */
(function (global) {
  'use strict';
  const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s !== undefined) e.textContent = s; return e; };
  const CSS = `
body.hosting>*:not(.srv){display:none!important}
.srv{position:fixed;inset:0;z-index:100;display:flex;background:#161c13;color:#e8e2c8;font:16px/1.35 Silkscreen,monospace;text-transform:uppercase;user-select:none;box-sizing:border-box}.srv *{box-sizing:border-box}
.srv-side{width:420px;flex:none;display:flex;flex-direction:column;gap:10px;padding:18px 20px;background:#2a3123;border-right:3px solid #12170f;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#6b6f55 transparent}
.srv h1{margin:0;font:700 24px/1.15 Silkscreen,monospace;color:#f2ecd0;overflow-wrap:anywhere}.srv h2{margin:0;font:400 16px/1.3 Silkscreen,monospace;color:#b9b498}
.srv-code{display:flex;align-items:center;gap:10px;padding:10px 12px;background:#161c13;border:3px solid #4a5038}.srv-code b{flex:1;font:700 31px/1 Silkscreen,monospace;color:#f2b33d;user-select:text;white-space:nowrap}
.srv button{font:400 16px/1.2 Silkscreen,monospace;text-transform:uppercase;color:#e8e2c8;background:#1b2117;border:2px solid #4a5038;border-radius:0;padding:7px 11px;cursor:pointer}.srv button:hover,.srv button:focus-visible{color:#15180f;background:#f2b33d;border-color:#f2b33d;outline:0}.srv button.go{color:#15180f;background:#f2b33d;border-color:#f2b33d;font-weight:700;font-size:20px;padding:11px}.srv button.go:hover{background:#ffd06a}.srv button:disabled{opacity:.45;pointer-events:none}
.srv-row{display:flex;align-items:center;gap:10px;min-height:38px}.srv-row>span{flex:1;min-width:0}.srv input,.srv select{width:190px;flex:none;font:400 16px/1.2 Silkscreen,monospace;color:#f2d99a;background:#161c13;border:2px solid #4a5038;border-radius:0;padding:7px 8px}.srv input:focus,.srv select:focus{outline:0;border-color:#f2b33d}.srv input.name{text-transform:none}
.srv-man{display:flex;align-items:center;gap:6px;padding:7px 0;border-top:2px solid #3a4230;flex-wrap:wrap}.srv-man b{flex:1 1 250px;font-weight:400;color:#f2d99a;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-transform:none}.srv-man i{font-style:normal;color:#b9b498;font-size:14px}.srv-man button{font-size:14px;padding:4px 7px}
.srv-end{margin-top:auto;display:flex;gap:10px;flex-wrap:wrap}.srv-end button{flex:1}.srv p{margin:0;color:#b9b498;font-size:14px;overflow-wrap:anywhere}
.srv-main{flex:1;min-width:0;display:flex;flex-direction:column;text-transform:none}.srv .con{position:relative!important;left:auto;right:auto;flex:1;min-height:0;max-height:none;background:#0c0f0b;border:0;z-index:1;text-transform:none;user-select:text}.srv .con[hidden]{display:flex!important}.srv .con-log,.srv .con-log.tall{flex:1 1 0;height:auto;padding:14px 18px}.srv .con-row{padding:9px 18px}.srv .con input{width:100%;border:0;padding:0;background:none;color:#fff;font:inherit}.srv .con button{border:0;padding:1px 6px;font:inherit;text-transform:none;background:none;color:#bbb}.srv .con-sug button.hot{background:#fff;color:#444}`;
  function create(parent, A) {
    const H = A.H, st = el('style'); st.textContent = CSS; document.head.append(st); const root = el('div', 'srv'), side = el('div', 'srv-side'), main = el('div', 'srv-main'); root.append(side, main); parent.append(root); document.body.classList.add('hosting'); main.append(A.con.el); A.con.open(); let sig = '', sure = 0, busy = false, waiting = false, pings = []; const showPings = () => { for (const [p, e] of pings) e.textContent = p.conn.rtt ? Math.max(1, Math.round(p.conn.rtt)) + ' ms' : ''; }; setInterval(showPings, 1000);
    const button = (t, f, c) => { const b = el('button', c || '', t); b.type = 'button'; b.addEventListener('click', f); return b; }, copy = async (t, b) => { const was = b.textContent; try { await navigator.clipboard.writeText(t); b.textContent = 'Copied'; } catch (e) { b.textContent = 'No'; } setTimeout(() => { b.textContent = was; }, 900); };
    const row = (t, e) => { const r = el('label', 'srv-row'); r.append(el('span', '', t), e); side.append(r); return e; };
    const pick = (t, k, of) => { const s = el('select'); for (const [v, n] of of) { const o = el('option', '', n); o.value = v; s.append(o); } s.value = String(H.conf[k]); if (s.selectedIndex < 0) s.selectedIndex = 0; s.addEventListener('change', () => { const v = of[s.selectedIndex][0]; H.conf[k] = v; H.keepConf(); }); return row(t, s); };
    const type = (t, k, o) => { const i = el('input', o.cls || ''); i.type = 'text'; i.maxLength = o.max || 24; i.placeholder = o.ph || ''; i.value = H.conf[k]; i.spellcheck = false; i.addEventListener('input', () => { H.conf[k] = o.num ? i.value.replace(/\D/g, '') : i.value; H.keepConf(); }); return row(t, i); };
    const start = async fresh => { if (busy) return; busy = true; draw(true); try { await H.start(fresh); } catch (e) { H.note('Could not start: ' + e.message); } busy = false; draw(true); };
    /** before it runs: what it's to be */
    function setup() {
      side.append(el('h1', '', A.name)); type('Name', 'name', {cls: 'name'}); pick('Players at most', 'max', [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => [n, String(n)])); if (A.exe) pick('Open the port on the router', 'router', [[false, 'No'], [true, 'Yes']]);
      if (H.has) { const b = button(busy ? 'Starting' : 'Start', () => start(false), 'go'); b.disabled = busy; side.append(b, el('p', '', 'The world goes on as you left it.')); } side.append(el('h2', '', H.has ? 'Or a new world' : 'The world'));
      pick('Place', 'place', A.choices.place); pick('Size', 'size', A.choices.size); pick('Furniture', 'decor', A.choices.decor); type('Map number', 'seed', {num: true, max: 6, ph: 'Random'}); pick('Time', 'time', A.choices.time); pick('Weather', 'sky', A.choices.sky); pick('Zombies', 'zombies', [0, 10, 40, 120, 300, 600].map(n => [n, n ? String(n) : 'None'])); pick('Enemy survivors', 'foes', [0, 1, 3, 5, 8].map(n => [n, n ? String(n) : 'None']));
      const b = button(busy ? 'Starting' : !H.has ? 'Start' : sure ? 'The old world will be gone. Sure?' : 'Start a new world', () => { if (H.has && !sure) { sure = 1; draw(true); return; } sure = 0; start(true); }, H.has ? '' : 'go'); b.disabled = busy; side.append(b);
    }
    /** while it runs: how to get in, and who is in */
    function running() {
      side.append(el('h1', '', H.conf.name)); side.append(el('h2', '', 'Join code')); const c = el('div', 'srv-code'), cb = button('Copy', () => copy(H.code, cb)); c.append(el('b', '', H.code), cb); side.append(c, el('p', '', H.status === 'ready' ? 'Anybody with this code can join, from anywhere.' : H.status === 'offline' ? 'No internet: nobody can find the code now. It keeps trying.' : 'Getting ready')); if (H.direct) side.append(el('p', '', 'By address: ' + H.direct));
      const L = [...H.players.values()].filter(p => p.in); side.append(el('h2', '', `Players ${L.length} / ${H.conf.max}`)); const box = el('div'); side.append(box);
      for (const p of L) { const r = el('div', 'srv-man'); r.append(el('b', '', p.name), el('i', '', p.admin ? 'Admin' : ''), (() => { const e = el('i'); pings.push([p, e]); return e; })(), button(p.admin ? 'Take admin away' : 'Make admin', () => { A.con.say(H.run((p.admin ? 'unadmin ' : 'admin ') + p.name)); }), button('Kick', () => A.con.say(H.run('kick ' + p.name))), button('Ban', () => A.con.say(H.run('ban ' + p.name)))); box.append(r); } if (!L.length) box.append(el('p', '', 'Nobody is on yet.'));
      if (waiting) side.append(el('p', '', 'A new version is here. The server restarts with it when nobody is on.')); const e = el('div', 'srv-end'); e.append(button('New code', () => H.newCode()), button('Stop', async () => { await H.stop(); H.has = true; draw(true); })); side.append(e);
    }
    function draw(now) { const L = [...H.players.values()], s = [H.on, busy, H.has, sure, H.code, H.status, H.direct, waiting, L.map(p => p.name + p.admin + p.in).join()].join('|'); if (!now && s === sig) return; sig = s; const y = side.scrollTop; side.replaceChildren(); pings = []; if (H.on) running(); else setup(); side.scrollTop = y; showPings(); if (H.on && waiting && !L.length) again(); }
    let going = false; async function again() { if (going) return; going = true; H.note('Restarting with the new version'); await H.save(); A.exe.restart(); }
    H.changed = () => draw(); H.logged = t => A.con.say(new Date().toTimeString().slice(0, 5) + '  ' + t); for (const [, t] of H.log) H.logged(t); if (A.exe) A.exe.onUpdate(() => { waiting = true; draw(); }); draw(true); return {el: root, draw, start, get waiting() { return waiting; }};
  }
  global.ServerUI = {create};
})(typeof window !== 'undefined' ? window : globalThis);
