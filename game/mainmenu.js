/*
 * mainmenu.js — the first screen and what Esc opens: play, character, options, settings, guide. Text only, in the 1920x1080 space of invui.js, by mouse or keys.
 *   const M = MainMenu.create(screenEl, api)   M.open(page), M.close(), M.on, M.update()      api: see game.js (mainMenu)
 * A page is a list of rows: {t: text, do} a button · {t, get, set, of: [[value, name], ...]} one of several, with arrows · {t, get, set, bar: [0, 100, 5]} how much · {t, note} just text
 */
(function (global) {
  'use strict';
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
  const CSS = `.mm{position:absolute;inset:0;z-index:70;overflow:hidden;background:rgba(10,14,9,.8);cursor:default}.mm[hidden]{display:none}.mm:focus,.mm:focus-visible{outline:0}.mm.first{background:linear-gradient(90deg,rgba(10,14,9,.94) 0 34%,rgba(10,14,9,.72))}
.mm .iv-space{color:#e8e2c8;font-size:26px}.mm h1{position:absolute;left:110px;top:90px;margin:0;font:700 92px/.95 Silkscreen,monospace;color:#f0ead2;letter-spacing:0}.mm h1 b{color:#f2b33d;font-weight:700}
.mm-nav{position:absolute;left:104px;top:360px;display:flex;flex-direction:column;align-items:flex-start;gap:4px}.mm button{font:400 26px/1.2 Silkscreen,monospace;color:inherit;background:none;border:0;border-radius:0;padding:9px 12px;cursor:pointer;text-align:left}
.mm-nav button{font-size:38px;padding:10px 14px}.mm button:hover,.mm .at>button,.mm button.at{color:#15180f;background:#f2b33d}.mm-nav button[aria-current=true]:not(.at):not(:hover){color:#f2b33d}.mm button:focus{outline:0}
.mm-page{position:absolute;left:700px;top:96px;width:1130px;height:900px;display:flex;flex-direction:column}.mm-page h2{margin:0 0 26px;font:700 50px/1 Silkscreen,monospace;color:#f0ead2}.mm-rows{display:flex;flex-direction:column;gap:4px;min-height:0}.mm-row{display:flex;align-items:center;min-height:54px;padding:0 6px 0 12px;gap:20px}
.mm-row>span{flex:1;min-width:0}.mm-row.at{background:rgba(242,179,61,.16)}.mm-of{display:flex;align-items:center;gap:4px;flex:none}.mm-of b{font-weight:400;min-width:330px;text-align:center;color:#f2d99a}.mm-of button{padding:6px 14px}.mm-row input[type=range]{width:360px;accent-color:#f2b33d;cursor:pointer}.mm-row output{width:70px;text-align:right;color:#f2d99a}
.mm-row input[type=text]{width:330px;box-sizing:border-box;font:400 26px/1.2 Silkscreen,monospace;color:#f2d99a;background:#15180f;border:3px solid #4a5038;padding:8px 12px;text-align:center}.mm-row input[type=text]:focus{outline:0;border-color:#f2b33d}.mm-row.note{color:#b9b498;min-height:40px;font-size:22px}.mm-go{margin-top:22px;align-self:flex-start}.mm button.mm-go{font-size:44px;font-weight:700;padding:14px 26px;color:#15180f;background:#e8e2c8}.mm button.mm-go:hover,.mm button.mm-go.at{background:#f2b33d}
.mm-who{display:flex;gap:44px;min-height:0}.mm-who canvas{width:400px;height:500px;image-rendering:pixelated;background:#2b2e24;border:4px solid #15180f;flex:none;cursor:ew-resize}.mm-who .mm-rows{flex:1}.mm-who .mm-of b{min-width:0;width:270px}.mm-who .mm-row{padding-left:0;gap:8px}.mm-sw{display:grid;grid-template-columns:repeat(9,1fr);gap:8px;margin:2px 0 22px}.mm-sw button{height:50px;padding:0;border:4px solid #15180f}.mm-sw button:hover,.mm-sw button.at{border-color:#e8e2c8;background:none}.mm-sw button[aria-pressed=true]{border-color:#f2b33d}
.mm-book{display:flex;gap:30px;min-height:0;flex:1}.mm-list{width:390px;flex:none;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#6b6f55 transparent;display:flex;flex-direction:column}.mm-list button{font-size:20px;padding:7px 10px}.mm-list button[aria-pressed=true]:not(.at):not(:hover){color:#f2b33d}.mm-text{flex:1;min-width:0;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#6b6f55 transparent;font:400 25px/1.5 Rubik,"Segoe UI",system-ui,sans-serif;letter-spacing:0;color:#ddd7bd;padding-right:12px;overflow-wrap:anywhere}.mm-text h3{margin:0 0 12px;font:700 32px/1.1 Silkscreen,monospace;color:#f0ead2}.mm-text p{margin:0 0 14px}.mm-text b{color:#f2d99a;font-weight:500}.mm-text dl{margin:0;display:block}.mm-text dl div{display:block;margin:0 0 9px}.mm-text dl dt{font:inherit;color:#f2d99a}.mm-text dl dd{margin:0;color:#b9b498;font-size:22px}
.mm-foot{position:absolute;left:118px;bottom:44px;font-size:19px;color:#a29d84}.mm-box{color:#e8e2c8;font:400 22px/1.35 Silkscreen,monospace}.mm-box .vc-h{display:none}.mm-box .vc-box{position:static;width:620px;max-height:none;background:none;padding:0;font:inherit;gap:16px}`;
  function create(screen, A) {
    if (!document.getElementById('mmcss')) { const s = el('style'); s.id = 'mmcss'; s.textContent = CSS; document.head.append(s); }
    const root = el('div', 'mm'), space = el('div', 'iv-space'), title = el('h1'), nav = el('nav', 'mm-nav'), page = el('section', 'mm-page'), foot = el('div', 'mm-foot'); root.hidden = true; title.innerHTML = '<b>TIKI</b><br>ZOMBIES'; root.append(space); space.append(title, nav, page, foot); screen.append(root); root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Menu');
    let on = false, first = true, cur = '', at = -1, spots = [], turn = 0, spin = 0, drag = null, k0 = 0, h0 = 0, who = null, live = null, busy = false; const snd = k => A.snd && A.snd(k);
    for (const t of ['pointerdown', 'pointerup', 'pointermove', 'wheel', 'contextmenu', 'click', 'dblclick']) root.addEventListener(t, e => { e.stopPropagation(); if (t === 'contextmenu') e.preventDefault(); });
    /** everything the keys can stand on, in order */
    const spot = (e, o) => { spots.push({e, ...o}); const n = spots.length - 1; e.addEventListener('pointerenter', () => mark(n, true)); return e; };
    function mark(n, quiet) { if (n === at) return; at = n; spots.forEach((s, i) => s.e.classList.toggle('at', i === n)); const s = spots[n]; if (s && !quiet) { s.e.scrollIntoView && s.e.scrollIntoView({block: 'nearest'}); snd('tick'); } }
    const pages = () => [...(first ? [] : [['resume', 'Resume']]), ['play', first ? 'Play' : 'New game'], ['character', 'Character'], ['options', 'Options'], ['settings', 'Settings'], ['guide', 'Guide'], ...(A.quit ? [['quit', 'Quit']] : [])];
    function button(text, f, cls) { const b = el('button', cls || '', text); b.type = 'button'; b.tabIndex = -1; b.addEventListener('click', () => { snd('click'); f(); }); return b; }
    function rows(L, into) {
      const box = el('div', 'mm-rows'); into.append(box); for (const q of L) {
        if (q.note) { const r = el('div', 'mm-row note', q.t); box.append(r); if (q.live) live = () => { const t = q.live(); if (r.textContent !== t) r.textContent = t; }; continue; }
        if (q.do) { const b = button(q.t, q.do, q.go ? 'mm-go' : ''); box.append(spot(b, {go: q.do})); continue; }
        const r = el('div', 'mm-row'), show = () => { if (q.bar) { inp.value = q.get(); out.textContent = String(q.get()); } else if (q.of) val.textContent = (q.of.find(v => v[0] === q.get()) || q.of[0])[1]; }; let inp, out, val; r.append(el('span', '', q.t));
        if (q.of) { const step = d => { const i = q.of.findIndex(v => v[0] === q.get()); q.set(q.of[((i < 0 ? 0 : i) + d + q.of.length) % q.of.length][0]); show(); snd('tick'); }, o = el('div', 'mm-of'); val = el('b'); o.append(button('<', () => step(-1)), val, button('>', () => step(1))); r.append(o); spot(r, {go: () => step(1), step}); q.show = show; }
        else if (q.bar) { inp = el('input'); inp.type = 'range'; [inp.min, inp.max, inp.step] = q.bar; inp.tabIndex = -1; out = el('output'); inp.setAttribute('aria-label', q.t); inp.addEventListener('input', () => { q.set(+inp.value); out.textContent = inp.value; }); inp.addEventListener('change', () => { snd('tick'); root.focus(); }); r.append(inp, out); spot(r, {step: d => { q.set(Math.max(q.bar[0], Math.min(q.bar[1], q.get() + d * q.bar[2]))); show(); snd('tick'); }}); }
        else if (q.type) { inp = el('input'); inp.type = 'text'; inp.value = q.get(); inp.placeholder = q.type; inp.maxLength = q.max || 12; inp.setAttribute('aria-label', q.t); inp.addEventListener('input', () => q.set(inp.value)); r.append(inp); spot(r, {go: () => inp.focus()}); }
        show(); box.append(r);
      } return box;
    }
    const PAGE = {
      play() { rows([...A.play(), {t: 'Start', go: true, do: () => { if (busy) return; busy = true; page.querySelector('.mm-go').textContent = 'Loading'; setTimeout(() => { try { A.start(); } finally { busy = false; } first = false; close(); }, 40); }}], page); },
      character() {
        const box = el('div', 'mm-who'), c = el('canvas'), side = el('div', 'mm-rows'); c.width = 40; c.height = 50; box.append(c, side); page.append(box); const q = A.look, sw = el('div', 'mm-sw'), R = [];
        side.append(el('div', 'mm-row', 'Skin')); A.skins.forEach(([k, n, col]) => { const b = button('', () => { A.setLook({skin: k}); [...sw.children].forEach(x => x.setAttribute('aria-pressed', x === b)); }); b.style.background = col; b.title = n; b.setAttribute('aria-label', n); b.setAttribute('aria-pressed', q().skin === k); sw.append(spot(b, {go: () => b.click(), wide: 9})); }); side.append(sw);
        rows([{t: 'Face', get: () => q().face, set: v => A.setLook({face: v}), of: A.faces}], side); rows([{t: 'Clothes', get: () => turnBare, set: v => { turnBare = v; }, of: [[false, 'On'], [true, 'Off']]}], side); void R;
        who = c.getContext('2d'); who.imageSmoothingEnabled = false; c.addEventListener('pointerdown', e => { drag = [e.clientX, spin]; c.setPointerCapture(e.pointerId); }); c.addEventListener('pointermove', e => { if (drag) spin = drag[1] + (e.clientX - drag[0]) / 60; turn = 0; }); c.addEventListener('pointerup', () => { drag = null; });
      },
      options() { rows(A.options(), page); },
      settings() { rows([...A.settings(), ...(A.voice ? [{t: 'Voice chat', do: () => go('voice')}] : []), {t: 'Keys', do: () => go('keys')}], page); },
      voice() { const b = el('div', 'mm-box'); page.append(b); A.voice(b); }, keys() { rows(A.keys().map(([a, b]) => ({t: a, key: b, note: true})), page).querySelectorAll('.mm-row').forEach((r, i) => { r.textContent = ''; r.style.minHeight = '36px'; const [a, b] = A.keys()[i]; const x = el('b', '', a); x.style.cssText = 'width:330px;flex:none;color:#f2d99a;font-weight:400'; r.append(x, el('span', '', b)); }); page.lastChild.style.cssText = 'overflow-y:auto;gap:0;scrollbar-width:thin;scrollbar-color:#6b6f55 transparent'; },
      guide() { const b = el('div', 'mm-book'), L = el('div', 'mm-list'), T = el('div', 'mm-text'), G = A.guide(); b.append(L, T); page.append(b); G.forEach(([n, node], i) => { const show = () => { [...L.children].forEach((x, j) => x.setAttribute('aria-pressed', i === j)); T.replaceChildren(el('h3', '', n), node()); T.scrollTop = 0; }, x = button(n, show); L.append(spot(x, {go: show})); if (!i) show(); }); },
    };
    let turnBare = true;
    function go(k) {
      if (k === 'resume') return close(); if (k === 'quit') return A.quit(); if (cur === 'voice' && A.left) A.left(); cur = k; who = live = null; at = -1; spots = []; page.replaceChildren(); nav.replaceChildren(); const main = pages(), top = {voice: 'settings', keys: 'settings'}[k] || k;
      for (const [p, n] of main) { const b = button(n, () => go(p)); b.setAttribute('aria-current', p === top); nav.append(spot(b, {go: () => b.click(), nav: p})); } if (k) { page.append(el('h2', '', {voice: 'Voice chat', keys: 'Keys'}[k] || main.find(q => q[0] === k)[1])); PAGE[k](); } at = -1; const n = spots.findIndex(s => k ? !s.nav : true); mark(!k ? 0 : k === 'play' ? spots.length - 1 : n, true); foot.textContent = A.foot();
    }
    function open(p) { if (on) return; on = true; root.hidden = false; root.classList.toggle('first', first); root.tabIndex = -1; A.opened(); go(p || ''); size(); root.focus(); snd('open'); }
    function close() { if (!on || first) return; on = false; root.hidden = true; page.replaceChildren(); who = live = null; A.closed(); snd('close'); }
    function size() { const w = screen.clientWidth, h = screen.clientHeight; if (w > 0 && (w !== k0 || h !== h0)) { k0 = w; h0 = h; global.InvUI.place(space, global.InvUI.fit(w, h)); } }
    addEventListener('keydown', e => {
      if (!on || A.busy()) return; const t = e.target, typing = t && t.tagName === 'INPUT' && t.type === 'text' && root.contains(t), k = e.key; if (/^F\d+$/.test(k) || e.ctrlKey || e.metaKey || e.altKey) return; e.stopImmediatePropagation();
      if (typing) { if (k === 'Enter' || k === 'Escape') { t.blur(); root.focus(); e.preventDefault(); } return; } if (t && t.tagName === 'SELECT') { if (k === 'Escape') root.focus(); return; } if (e.code === 'Backquote') return; e.preventDefault();
      if (k === 'Escape' || k === 'Backspace') { if (cur === 'voice' || cur === 'keys') go('settings'); else if (cur && first) go(''); else if (!first) close(); return; }
      const s = spots[at], d = {ArrowDown: 1, s: 1, S: 1, ArrowUp: -1, w: -1, W: -1, Tab: e.shiftKey ? -1 : 1}[k]; if (d) { const w = s && s.wide && !/tab/i.test(k) ? s.wide : 1; let n = at + d * w; if (w > 1 && !(spots[n] && spots[n].wide)) { n = at; while (spots[n] && spots[n].wide) n += d; } mark(at < 0 ? 0 : (n + spots.length) % spots.length); return; }
      const h = {ArrowRight: 1, d: 1, D: 1, ArrowLeft: -1, a: -1, A: -1}[k]; if (h && s) { if (s.step) s.step(h); else if (s.wide) mark(at + h); else if (s.nav && h > 0 && s.nav !== 'quit' && s.nav !== 'resume') s.go(); else if (!s.nav && h < 0) mark(Math.max(0, spots.findIndex(q => q.nav === cur))); return; } if ((k === 'Enter' || k === ' ') && s && s.go && !e.repeat) s.go();
    }, true);
    for (const t of ['keyup', 'keypress']) addEventListener(t, e => { if (on && !A.busy() && !/^F\d+$/.test(e.key)) e.stopImmediatePropagation(); }, true);
    return {el: root, get on() { return on; }, get first() { return first; }, set first(v) { first = v; }, get page() { return cur; }, open, close, go, sign() { foot.textContent = A.foot(); }, toggle() { on ? close() : open(); },
      /** every frame while it's open */
      update(dt) { if (!on) return; size(); if (live) live(); if (who) { if (!drag) turn += dt; const q = turn % 7, dir = [0, 1, 3, 2][((Math.round(spin) + (q < 4 ? 0 : q < 5 ? 1 : q < 6 ? 2 : 3)) % 4 + 4) % 4]; /* mostly from the front */ A.drawLook(who, dir, turn, turnBare); } }};
  }
  global.MainMenu = {create};
})(typeof window !== 'undefined' ? window : globalThis);
