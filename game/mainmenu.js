/*
 * mainmenu.js — the first screen and what Esc opens: play, character, options, settings, guide. Text only, in the 1920x1080 space of invui.js, by mouse or keys.
 *   const M = MainMenu.create(screenEl, api)   M.open(page), M.close(), M.on, M.update()      api: see game.js (mainMenu)
 * A page is a list of rows: {t: text, do} a button · {t, get, set, of: [[value, name], ...]} one of several, with arrows · {t, get, set, bar: [0, 100, 5]} how much · {t, note} just text
 */
(function (global) {
  'use strict';
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
  const CSS = `.mm{position:absolute;inset:0;z-index:70;overflow:hidden;background:rgba(8,10,8,.62);cursor:default}.mm[hidden]{display:none}.mm:focus,.mm:focus-visible{outline:0}.mm.first{background:#0a0e1c}
.mm canvas.title-art{position:absolute;left:0;top:0;image-rendering:pixelated;image-rendering:crisp-edges}.mm:not(.first) canvas.title-art{display:none}.mm.first.sub canvas.title-art{filter:brightness(.5)}
.mm .iv-space{color:#e2dcc4;font-size:26px}.mm .logo{position:absolute;left:50%;top:44px;transform:translateX(-50%);image-rendering:pixelated;image-rendering:crisp-edges}.mm:not(.first) .logo{top:70px}.mm.sub .logo{display:none}
.mm button{font:400 26px/1.2 Silkscreen,monospace;color:inherit;background:none;border:0;border-radius:0;padding:9px 12px;cursor:pointer;text-align:left}.mm button:focus{outline:0}
.mm-nav{position:absolute;left:50%;top:440px;width:440px;margin-left:-220px;display:flex;flex-direction:column;gap:14px}.mm.sub .mm-nav{display:none}
.mm-nav button,.mm button.mm-big{font-size:34px;font-weight:700;line-height:1;text-align:center;padding:16px 20px 18px;color:#f0ead2;background:#2b3122;border:4px solid #15180f;box-shadow:inset 0 4px 0 #4a5438,inset 0 -4px 0 #1f2418,0 6px 0 rgba(0,0,0,.45)}
.mm-nav button:hover,.mm-nav button.at,.mm button.mm-big:hover,.mm button.mm-big.at{color:#15180f;background:#f2b33d;box-shadow:inset 0 4px 0 #ffd77e,inset 0 -4px 0 #c5852a,0 6px 0 rgba(0,0,0,.45)}.mm-nav button:active,.mm button.mm-big:active{transform:translateY(3px)}
.mm-panel{position:absolute;left:340px;top:70px;width:1240px;height:940px;box-sizing:border-box;border:4px solid #15180f;box-shadow:0 12px 0 rgba(0,0,0,.45);outline:2px dashed rgba(226,220,196,.25);outline-offset:-14px;padding:40px 50px 36px;display:flex;flex-direction:column}.mm:not(.sub) .mm-panel{display:none}
.mm-panel h2{margin:0 0 26px;font:700 50px/1 Silkscreen,monospace;color:#f0ead2}.mm-tabs{display:flex;gap:6px;margin:-4px 0 18px;border-bottom:4px solid #15180f}.mm-tabs[hidden]{display:none}.mm-tabs button{font-size:26px;padding:12px 22px;background:#2b3122;color:#cfc9b0}.mm-tabs button[aria-pressed=true]{background:#15180f;color:#f2b33d}.mm-tabs button:hover,.mm-tabs button.at{color:#15180f;background:#f2b33d}
.mm canvas.intro{z-index:5;opacity:1;filter:none!important;cursor:none}.mm canvas.intro.gone{opacity:0;transition:opacity .8s ease-out;pointer-events:none}.mm.showing .iv-space{visibility:hidden}
.mm-page{flex:1;min-height:0;display:flex;flex-direction:column}.mm-end{display:flex;justify-content:space-between;margin-top:22px}.mm-end button{min-width:240px}
.mm-rows{display:flex;flex-direction:column;gap:4px;min-height:0}.mm-row{display:flex;align-items:center;min-height:54px;padding:0 6px 0 14px;gap:20px}.mm-row>span{flex:1;min-width:0}.mm-row:not(.note):not(.plain){background:rgba(21,24,15,.34)}.mm-row.at{background:rgba(242,179,61,.2)!important}
.mm-of{display:flex;align-items:center;gap:4px;flex:none}.mm-of b{font-weight:400;min-width:330px;text-align:center;color:#f2d99a}.mm-of button{padding:6px 14px;color:#f2b33d}.mm-of button:hover{color:#15180f;background:#f2b33d}.mm-row input[type=range]{width:360px;accent-color:#f2b33d;cursor:pointer}.mm-row output{width:70px;text-align:right;color:#f2d99a}
.mm-rows>button{min-height:54px;padding:0 14px;background:rgba(21,24,15,.34)}.mm-rows>button:hover,.mm-rows>button.at,.mm-list button:hover,.mm-list button.at{color:#15180f;background:#f2b33d}
.mm-keys{display:grid;grid-template-columns:1fr 1fr;gap:3px 22px;align-content:start;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#6b6f55 transparent}.mm-keys .mm-row{min-height:40px;font-size:20px;line-height:1.1;gap:10px;padding:0 0 0 12px}.mm-keys .mm-row button,.mm-keys .mm-row b{flex:none;box-sizing:border-box;width:196px;font-size:20px;font-weight:400;padding:9px 6px;text-align:center;color:#f2d99a;background:#15180f}.mm-keys .mm-row button:hover,.mm-keys .mm-row.at button{color:#15180f;background:#f2b33d}.mm-keys .mm-row.fix{background:none;color:#b9b498}.mm-keys .mm-row.fix b{background:none;color:#b9b498}
.mm-more::after{content:'>';float:right;color:#f2b33d}.mm-more:hover::after,.mm-more.at::after{color:#15180f}
.mm-row input[type=text]{width:330px;box-sizing:border-box;font:400 26px/1.2 Silkscreen,monospace;color:#f2d99a;background:#15180f;border:3px solid #4a5038;padding:6px 12px;text-align:center}.mm-row input.wide{width:470px;text-transform:none}.mm-row input[type=text]:focus{outline:0;border-color:#f2b33d}.mm-row.note{color:#b9b498;min-height:40px;font-size:22px}
.mm-who{display:flex;gap:40px;min-height:0}.mm-who canvas{width:440px;height:550px;image-rendering:pixelated;background:#20251a;border:4px solid #15180f;flex:none;cursor:ew-resize}.mm-who .mm-rows{flex:1}.mm-who .mm-of b{min-width:0;width:264px;font-size:24px}.mm-who .mm-row{gap:8px}.mm-sw{display:grid;grid-template-columns:repeat(9,1fr);gap:8px;margin:2px 0 18px}.mm-sw button{height:50px;padding:0;border:4px solid #15180f}.mm-sw button:hover,.mm-sw button.at{border-color:#e8e2c8}.mm-sw button[aria-pressed=true]{border-color:#f2b33d}
.mm-book{display:flex;gap:30px;min-height:0;flex:1}.mm-list{width:390px;flex:none;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#6b6f55 transparent;display:flex;flex-direction:column}.mm-list button{font-size:20px;padding:7px 10px}.mm-list button[aria-pressed=true]:not(.at):not(:hover){color:#f2b33d}.mm-text{flex:1;min-width:0;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#6b6f55 transparent;font:400 25px/1.5 Rubik,"Segoe UI",system-ui,sans-serif;letter-spacing:0;color:#ddd7bd;padding-right:12px;overflow-wrap:anywhere}.mm-text h3{margin:0 0 12px;font:700 32px/1.1 Silkscreen,monospace;color:#f0ead2}.mm-text p{margin:0 0 14px}.mm-text b{color:#f2d99a;font-weight:500}.mm-text dl{margin:0;display:block}.mm-text dl div{display:block;margin:0 0 9px}.mm-text dl dt{font:inherit;color:#f2d99a}.mm-text dl dd{margin:0;color:#b9b498;font-size:22px}
.mm-foot{position:absolute;left:calc(40px - var(--ox,0px));bottom:calc(30px - var(--oy,0px));font-size:19px;color:#b9b2c0}.mm.sub .mm-foot{display:none}.mm-box{color:#e8e2c8;font:400 22px/1.35 Silkscreen,monospace;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#6b6f55 transparent}.mm-box .vc-h{display:none}.mm-box .vc-box{position:static;width:620px;max-height:none;background:none;padding:0;font:inherit;gap:16px}`;
  function create(screen, A) {
    if (!document.getElementById('mmcss')) { const s = el('style'); s.id = 'mmcss'; s.textContent = CSS; document.head.append(s); }
    const root = el('div', 'mm'), space = el('div', 'iv-space'), nav = el('nav', 'mm-nav'), panel = el('section', 'mm-panel iv-weave'), head = el('h2'), tabs = el('div', 'mm-tabs'), page = el('div', 'mm-page'), end = el('div', 'mm-end'), foot = el('div', 'mm-foot'), art = A.art || null, name = art && art.logo(); root.hidden = true; if (art) root.append(art.el); root.append(space); panel.append(head, tabs, page, end); if (name) { name.className = 'logo'; name.style.width = name.width * 4 + 'px'; space.append(name); } space.append(nav, panel, foot); screen.append(root); root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Menu');
    let grab = '', askKey = null, on = false, first = true, cur = '', at = -1, spots = [], turn = 0, spin = 0, drag = null, k0 = 0, h0 = 0, who = null, live = null, busy = false; const snd = k => A.snd && A.snd(k);
    for (const t of ['pointerdown', 'pointerup', 'pointermove', 'wheel', 'contextmenu', 'click', 'dblclick']) root.addEventListener(t, e => { e.stopPropagation(); if (t === 'contextmenu') e.preventDefault(); });
    /** everything the keys can stand on, in order */
    const spot = (e, o) => { spots.push({e, ...o}); const n = spots.length - 1; e.addEventListener('pointerenter', () => mark(n, true)); return e; };
    function mark(n, quiet) { if (n === at) return; at = n; spots.forEach((s, i) => s.e.classList.toggle('at', i === n)); const s = spots[n]; if (s && !quiet) { s.e.scrollIntoView && s.e.scrollIntoView({block: 'nearest'}); snd('tick'); } }
    const pages = () => [...(first ? !A.online || A.online() ? [['play', 'Play']] : [] : [['resume', 'Resume']]), ...(first && A.alone && A.alone() ? [['new', 'New game']] : []), ['character', 'Character'], ['settings', 'Settings'], ['guide', 'Guide'], ...(!first && A.admin && A.admin() ? [['server', 'Players']] : []), ...(first ? [] : [['leave', A.linked && A.linked() ? 'Leave server' : 'Main menu']]), ...(first && A.quit ? [['quit', 'Quit']] : [])], NAMES = {play: 'Join a server', new: 'New game', server: 'Players'}, TABS = [['game', 'Game'], ['video', 'Video'], ['sound', 'Sound'], ...(A.voice ? [['voice', 'Voice chat']] : []), ['keys', 'Keys']], isTab = k => TABS.some(t => t[0] === k);
    function button(text, f, cls) { const b = el('button', cls || '', text); b.type = 'button'; b.tabIndex = -1; b.addEventListener('click', () => { snd('click'); f(); }); return b; }
    function rows(L, into) {
      const box = el('div', 'mm-rows'); into.append(box); for (const q of L) {
        if (q.note) { const r = el('div', 'mm-row note', q.t); box.append(r); if (q.live) live = () => { const t = q.live(); if (r.textContent !== t) r.textContent = t; }; continue; }
        if (q.do) { const b = button(q.t, q.do, q.more ? 'mm-more' : ''); box.append(spot(b, {go: q.do})); continue; }
        const r = el('div', 'mm-row'), show = () => { if (q.bar) { inp.value = q.get(); out.textContent = String(q.get()); } else if (q.of) val.textContent = (q.of.find(v => v[0] === q.get()) || q.of[0])[1]; }; let inp, out, val; r.append(el('span', '', q.t));
        if (q.of) { const step = d => { const i = q.of.findIndex(v => v[0] === q.get()); q.set(q.of[((i < 0 ? 0 : i) + d + q.of.length) % q.of.length][0]); show(); snd('tick'); }, o = el('div', 'mm-of'); val = el('b'); o.append(button('<', () => step(-1)), val, button('>', () => step(1))); r.append(o); spot(r, {go: () => step(1), step}); q.show = show; }
        else if (q.bar) { inp = el('input'); inp.type = 'range'; [inp.min, inp.max, inp.step] = q.bar; inp.tabIndex = -1; out = el('output'); inp.setAttribute('aria-label', q.t); inp.addEventListener('input', () => { q.set(+inp.value); out.textContent = inp.value; }); const heard = () => q.try ? q.try() : snd('tick'); inp.addEventListener('change', () => { heard(); root.focus(); }); r.append(inp, out); spot(r, {step: d => { q.set(Math.max(q.bar[0], Math.min(q.bar[1], q.get() + d * q.bar[2]))); show(); heard(); }}); }
        else if (q.type) { inp = el('input'); inp.type = 'text'; inp.value = q.get(); inp.placeholder = q.type; inp.maxLength = q.max || 12; inp.setAttribute('aria-label', q.t); if (q.wide) inp.classList.add('wide'); inp.addEventListener('input', () => q.set(inp.value)); if (q.enter) inp.addEventListener('keydown', e => { if (e.key === 'Enter') q.enter(); }); r.append(inp); spot(r, {go: () => inp.focus()}); }
        show(); box.append(r);
      } return box;
    }
    const PAGE = {
      /** a code or an address, and the servers you were on */
      play() {
        const J = A.join, go2 = async w => { if (busy) return; busy = true; J.said = ''; b.textContent = 'Joining'; try { await J.go(w, t => { J.said = t; }); J.said = ''; first = false; busy = false; close(); } catch (e) { J.said = e && e.message || String(e); snd('deny'); } busy = false; b.textContent = 'Join'; };
        rows([{t: 'Your name', type: 'Player', max: 16, wide: true, get: J.name, set: J.setName}, {t: 'Join code or address', type: 'ABCD-EFGH', max: 60, wide: true, get: J.where, set: J.setWhere, enter: () => go2(J.where())}, {note: true, t: J.said || ' ', live: () => J.said || ' '}], page);
        const L = J.known(); if (L.length) { page.append(el('div', 'mm-row plain', 'Servers you were on')); rows(L.map(q => ({t: q.name || q.where, do: () => { J.setWhere(q.where); go2(q.where); }, more: true})), page); }
        const b = button('Join', () => go2(J.where()), 'mm-big mm-go'); if (J.again) { J.again = false; setTimeout(() => { if (cur === 'play' && !busy) { J.said = ''; go2(J.where()); } }, 900); } end.append(spot(b, {go: () => b.click()}));
      },
      new() { rows(A.play(), page); const b = button('Start', () => { if (busy) return; busy = true; b.textContent = 'Loading'; setTimeout(() => { try { A.start(); } finally { busy = false; } first = false; close(); }, 40); }, 'mm-big mm-go'); end.append(spot(b, {go: () => b.click()})); },
      character() {
        const box = el('div', 'mm-who'), c = el('canvas'), side = el('div', 'mm-rows'); c.width = 40; c.height = 50; box.append(c, side); page.append(box); const q = A.look, sw = el('div', 'mm-sw'), R = [];
        side.append(el('div', 'mm-row plain', 'Skin')); A.skins.forEach(([k, n, col]) => { const b = button('', () => { A.setLook({skin: k}); [...sw.children].forEach(x => x.setAttribute('aria-pressed', x === b)); }); b.style.background = col; b.title = n; b.setAttribute('aria-label', n); b.setAttribute('aria-pressed', q().skin === k); sw.append(spot(b, {go: () => b.click(), wide: 9})); }); side.append(sw);
        rows([...A.parts.map(([k, t, of]) => ({t, get: () => q()[k], set: v => A.setLook({[k]: v}), of})).reverse(), {t: 'Clothes', get: () => turnBare, set: v => { turnBare = v; }, of: [[false, 'On'], [true, 'Off']]}], side); void R;
        who = c.getContext('2d'); who.imageSmoothingEnabled = false; c.addEventListener('pointerdown', e => { drag = [e.clientX, spin]; c.setPointerCapture(e.pointerId); }); c.addEventListener('pointermove', e => { if (drag) spin = drag[1] + (e.clientX - drag[0]) / 60; turn = 0; }); c.addEventListener('pointerup', () => { drag = null; });
      },
      game() { rows(A.tabs.game(), page); }, video() { rows(A.tabs.video(), page); }, sound() { rows(A.tabs.sound(), page); },
      voice() { const b = el('div', 'mm-box'); page.append(b); A.voice(b); }, keys() {
        const K = A.keys, box = el('div', 'mm-keys'), R = {}; page.append(box); const show = () => { for (const [k] of K.LIST) R[k].textContent = grab === k ? 'Press a key' : K.label(k); }, stop = () => { if (grab) { grab = ''; show(); } }; askKey = {show, stop};
        for (const [k, t] of K.LIST) { const r = el('div', 'mm-row'), b = button('', () => { grab = k; show(); }); R[k] = b; r.append(el('span', '', t), b); box.append(r); spot(r, {go: () => b.click(), wide: 2}); }
        for (const [k, t] of A.fixed()) { const r = el('div', 'mm-row fix'); r.append(el('span', '', t), el('b', '', k)); box.append(r); } const b = button('Reset all', () => { grab = ''; K.reset(); show(); }, 'mm-big'); end.append(spot(b, {go: () => b.click()})); show();
      },
      /** on a server, for its owner and admins: who is on, who else may use commands */
      server() {
        const box = el('div', 'mm-rows'); page.append(box); let was = null; const show = () => { const L = A.roster(), s = JSON.stringify(L); if (s === was) return; was = s; box.replaceChildren(); spots.length = n0At; at = -1; for (const [name, adm] of L) { const r = el('div', 'mm-row'), n = el('span', '', name); n.style.textTransform = 'none'; r.append(n); for (const [t, line] of [[adm ? 'Admin: yes' : 'Admin: no', (adm ? 'unadmin ' : 'admin ') + name], ['Bring', 'bring ' + name], ['Heal', 'heal ' + name], ['Kick', 'kick ' + name]]) { const b = button(t, () => A.command(line)); if (t.startsWith('Admin') && adm) b.style.color = '#f2b33d'; r.append(spot(b, {go: () => b.click()})); } box.append(r); } }; const n0At = spots.length; show(); live = show;
      },
      guide() { const b = el('div', 'mm-book'), L = el('div', 'mm-list'), T = el('div', 'mm-text'), G = A.guide(); b.append(L, T); page.append(b); G.forEach(([n, node], i) => { const show = () => { [...L.children].forEach((x, j) => x.setAttribute('aria-pressed', i === j)); T.replaceChildren(el('h3', '', n), node()); T.scrollTop = 0; }, x = button(n, show); L.append(spot(x, {go: show})); if (!i) show(); }); },
    };
    let turnBare = true, clock = 0, sub2 = false;
    /** one screen of it: the buttons under the name, or a page with a way back. The settings are one page with tabs: go('settings'), or straight to one of them */
    function go(k) {
      if (k === 'resume') return close(); if (k === 'quit') return A.quit(); if (k === 'leave') { first = true; A.leave(); k = ''; theme(1.5); } if (k === 'settings') k = tabAt; if (cur === 'voice' && A.left) A.left(); cur = k; grab = ''; askKey = null; who = live = null; at = -1; spots = []; page.replaceChildren(); page.removeAttribute('style'); nav.replaceChildren(); end.replaceChildren(); tabs.replaceChildren(); root.classList.toggle('first', first); root.classList.toggle('sub', !!k); let n0 = 0;
      if (!k) for (const [p, n] of pages()) { const b = button(n, () => go(p)); nav.append(spot(b, {go: () => b.click(), nav: p})); }
      else {
        const set = isTab(k); head.textContent = set ? 'Settings' : NAMES[k] || k[0].toUpperCase() + k.slice(1); tabs.hidden = !set; if (set) { tabAt = k; for (const [p, n] of TABS) { const b = button(n, () => go(p)); b.setAttribute('aria-pressed', p === k); tabs.append(spot(b, {go: () => b.click(), tab: p})); } n0 = spots.length; }
        const b = button('Back', () => go(''), 'mm-big'); end.append(b); PAGE[k](); spot(b, {go: () => b.click()});
      }
      at = -1; mark(k === 'play' || k === 'new' ? spots.findIndex(s => s.e.classList.contains('mm-go')) : n0, true); foot.textContent = A.foot();
    }
    let tabAt = 'game'; const theme = fade => { if (A.music) A.music.play('theme', {loop: true, fade}); };
    // ---- the studio's few seconds, before the first screen the first time. Any key or a click and it's over
    let show = null, t0 = 0;
    function startIntro() {
      if (!A.intro || show) return; if (A.music) A.music.stop(0); show = A.intro(); show.el.classList.add('intro'); root.append(show.el); root.classList.add('showing'); t0 = 0; const me = show, begin = () => { if (show === me && !t0) t0 = performance.now(); }; if (A.music) A.music.load('intro').then(() => { if (show !== me) return; begin(); A.music.play('intro', {from: (performance.now() - t0) / 1000}); }); setTimeout(begin, 1200);
    }
    function endIntro(quick) { if (!show) return; const e = show.el; show = null; root.classList.remove('showing'); if (A.music && quick) A.music.stop(0.35); e.classList.add('gone'); setTimeout(() => e.remove(), 900); theme(quick ? 0.6 : 0.05); }
    root.addEventListener('pointerdown', () => { if (show) endIntro(true); else if (first && A.music && !A.music.on) A.music.load().then(() => { if (on && first && !show) theme(0.6); }); }, true);
    function open(p) { if (on) return; on = true; root.hidden = false; if (first) theme(1); root.tabIndex = -1; A.opened(); go(p || ''); size(); root.focus(); snd('open'); }
    function close() { if (!on || first) return; on = false; root.hidden = true; if (A.music) A.music.stop(1.2); page.replaceChildren(); who = live = null; A.closed(); snd('close'); }
    function size() { const w = screen.clientWidth, h = screen.clientHeight; if (w > 0 && (w !== k0 || h !== h0)) { k0 = w; h0 = h; global.InvUI.place(space, global.InvUI.fit(w, h)); } if (art && first) { const [vw, vh, s] = A.view(); art.size(vw, vh); if (art.el.style.width !== vw * s + 'px') { art.el.style.width = vw * s + 'px'; art.el.style.height = vh * s + 'px'; } } }
    /** while it asks for a key, the next key or mouse button is the answer. Esc: leave it as it is */
    const answer = (e, i, name) => { e.preventDefault(); e.stopImmediatePropagation(); const k = grab; if (e.repeat) return; if (i === 'escape') { askKey.stop(); snd('close'); return; } grab = ''; if (A.keys.set(k, i, name)) snd('click'); else { grab = k; snd('deny'); } askKey.show(); };
    root.addEventListener('pointerdown', e => { if (grab && e.pointerType === 'mouse') { root.ate = true; answer(e, 'mouse' + e.button); } }, true); for (const t of ['click', 'auxclick', 'mouseup']) root.addEventListener(t, e => { if (e.button > 2) e.preventDefault(); if (root.ate && t !== 'mouseup') { root.ate = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true); root.addEventListener('contextmenu', e => { root.ate = false; e.preventDefault(); }, true);
    addEventListener('keydown', e => {
      if (!on || A.busy()) return; if (grab) { answer(e, A.keys.id(e), e.key); return; } if (show) { if (!/^F\d+$/.test(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) endIntro(true); } return; } const t = e.target, typing = t && t.tagName === 'INPUT' && t.type === 'text' && root.contains(t), k = e.key; if (/^F\d+$/.test(k) || e.ctrlKey || e.metaKey || e.altKey) return; e.stopImmediatePropagation();
      if (typing) { if (k === 'Enter' || k === 'Escape') { t.blur(); root.focus(); e.preventDefault(); } return; } if (t && t.tagName === 'SELECT') { if (k === 'Escape') root.focus(); return; } if (e.code === 'Backquote') return; e.preventDefault();
      if (k === 'Escape' || k === 'Backspace') { if (cur) { snd('close'); go(''); } else if (!first) close(); return; }
      const s = spots[at], d = {ArrowDown: 1, s: 1, S: 1, ArrowUp: -1, w: -1, W: -1, Tab: e.shiftKey ? -1 : 1}[k]; if (d) { const w = s && s.wide && !/tab/i.test(k) ? s.wide : 1; let n = at + d * w; if (w > 1 && !(spots[n] && spots[n].wide)) { n = at; while (spots[n] && spots[n].wide) n += d; } mark(at < 0 ? 0 : (n + spots.length) % spots.length); return; }
      const h = {ArrowRight: 1, d: 1, D: 1, ArrowLeft: -1, a: -1, A: -1}[k]; if (h && s) { if (s.tab) { const n = TABS.findIndex(q => q[0] === s.tab); go(TABS[(n + h + TABS.length) % TABS.length][0]); mark(TABS.findIndex(q => q[0] === cur), true); } else if (s.step) s.step(h); else if (s.wide) mark(at + h); return; } if ((k === 'Enter' || k === ' ') && s && s.go && !e.repeat) s.go();
    }, true);
    for (const t of ['keyup', 'keypress']) addEventListener(t, e => { if (on && !A.busy() && !/^F\d+$/.test(e.key)) e.stopImmediatePropagation(); }, true);
    return {el: root, get on() { return on; }, get first() { return first; }, set first(v) { first = v; }, get page() { return cur; }, open, close, go, sign() { foot.textContent = A.foot(); }, toggle() { on ? close() : open(); },
      /** back to the first screen from wherever you are */
      leave() { first = true; if (!on) open(); A.leave(); go(''); theme(1.5); },
      /** every frame while it's open */
      get covers() { return on && first && !!art; },
      startIntro, get intro() { return !!show; },
      update(dt) {
        if (!on) return; size(); if (show) { const [vw, vh, s] = A.view(), e = show.el; show.size(vw, vh); e.style.width = vw * s + 'px'; e.style.height = vh * s + 'px'; const t = t0 ? (performance.now() - t0) / 1000 : 0; show.frame(t); if (t > show.len) endIntro(false); return; }
        if (art && first && !(sub2 = !sub2)) art.frame(clock += dt * 2, A.music && A.music.on === 'theme' && A.music.live !== false ? A.music.beat() : -1); if (live) live(); if (who) { if (!drag) turn += dt; const q = turn % 7, dir = [0, 1, 3, 2][((Math.round(spin) + (q < 4 ? 0 : q < 5 ? 1 : q < 6 ? 2 : 3)) % 4 + 4) % 4]; /* mostly from the front */ A.drawLook(who, dir, turn, turnBare); } }};
  }
  global.MainMenu = {create};
})(typeof window !== 'undefined' ? window : globalThis);
