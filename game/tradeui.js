/*
 * tradeui.js — trading with a stranger who'd rather talk (Standard mode, stdworld.js): what he has on the left, what you have on the right. Click things on both sides; he agrees when yours are worth enough to him. For his price he comes along.
 *   U = TradeUI.create(screen, {icon(key, px) -> html, name(it), mine() -> [items], worth(it), far() -> too far away, deal(want ids, given ids, hire), snd(name), closed()})
 *   U.open({id, name, price, goods: [[item, worth]]})   U.news(q)  // he has something else now   U.said(yes)   U.close()   U.on   U.frame()   U.key(k)
 */
(function (global) {
  'use strict';
  const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s !== undefined) e.textContent = s; return e; };
  const CSS = `
.trade{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:54;width:min(860px,94%);max-height:86%;display:flex;flex-direction:column;background:rgba(0,0,0,.92);color:#fff;font:400 15px/1.3 Silkscreen,monospace;cursor:default;user-select:none;-webkit-user-select:none}
.trade[hidden]{display:none}.trade header{display:flex;justify-content:space-between;align-items:center;padding:8px 12px}.trade button{font:inherit;color:#fff;background:none;border:0;border-radius:0;padding:6px 10px;min-height:32px;cursor:pointer;text-align:left}
.trade button:hover{background:#333}.trade button:focus-visible{outline:1px solid #fff;outline-offset:-2px}.trade button[aria-pressed=true]{background:#fff;color:#000}.trade button:disabled{color:#777;background:none;cursor:default}
.trade .two{display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:0 12px;min-height:0;flex:1}.trade .side{display:flex;flex-direction:column;min-height:0}.trade .side b{font-weight:400;color:#bbb;padding:4px 0}.trade .list{overflow-y:auto;flex:1;min-height:160px;scrollbar-width:thin;scrollbar-color:#777 #111}
.trade .list button{display:grid;grid-template-columns:34px 1fr auto;gap:8px;align-items:center;width:100%;padding:2px 8px}.trade .iv-ico{image-rendering:pixelated}.trade footer{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:8px 12px}`;
  function create(screen, H) {
    if (!document.getElementById('tradecss')) { const s = el('style'); s.id = 'tradecss'; s.textContent = CSS; document.head.append(s); }
    const root = el('div', 'trade'), head = el('header'), title = el('span'), x = el('button', '', 'Close'), two = el('div', 'two'), a = el('div', 'side'), b = el('div', 'side'), la = el('div', 'list'), lb = el('div', 'list'), foot = el('footer'), sum = el('span'), go = el('button', '', 'Trade'); root.hidden = true; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Trade');
    head.append(title, x); a.append(el('b', '', 'He has'), la); b.append(el('b', '', 'You have'), lb); two.append(a, b); foot.append(sum, go); root.append(head, two, foot); screen.append(root); for (const k of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'wheel', 'click', 'contextmenu']) root.addEventListener(k, e => { e.stopPropagation(); if (k === 'contextmenu') e.preventDefault(); }); x.type = go.type = 'button';
    let q = null, want = new Set(), give = new Set(), hire = false, sig = '', wait = 0; const U = {get on() { return !!q; }};
    const cost = () => q.goods.reduce((s, [it, v]) => s + (want.has(it.id) ? v * 1.25 : 0), 0) + (hire ? q.price : 0), paid = () => H.mine().reduce((s, it) => s + (give.has(it.id) ? H.worth(it) : 0), 0);
    const row = (html, name, n, on, f) => { const e = el('button'); e.type = 'button'; const i = el('span'); i.innerHTML = html; e.append(i, el('span', '', name), el('span', '', n)); e.setAttribute('aria-pressed', on); e.addEventListener('click', () => { H.snd('uiclick'); f(); draw(); }); return e; }, flip = (S, id) => { if (!S.delete(id)) S.add(id); };
    function draw() {
      if (!q) return; const ta = la.scrollTop, tb = lb.scrollTop; title.textContent = q.name; la.textContent = lb.textContent = ''; if (q.price) la.append(row('', 'Come with me', String(q.price), hire, () => { hire = !hire; })); for (const [it, v] of q.goods) la.append(row(H.icon(it.key, 32), H.name(it), String(Math.ceil(v * 1.25)), want.has(it.id), () => flip(want, it.id)));
      const M = H.mine(); for (const id of [...give]) if (!M.some(it => it.id === id)) give.delete(id); for (const it of M) lb.append(row(H.icon(it.key, 32), H.name(it), String(H.worth(it)), give.has(it.id), () => flip(give, it.id))); if (!M.length) lb.append(el('span', '', 'Nothing')); la.scrollTop = ta; lb.scrollTop = tb;
      const c = cost(), p = paid(); sum.textContent = c ? `He wants ${Math.ceil(c)}, you give ${Math.round(p)}` : ''; go.disabled = !c || p + 0.5 < c || wait > 0; sig = M.map(it => it.id + ':' + (it.n || 1)).join();
    }
    go.addEventListener('click', () => { if (go.disabled) return; wait = 3; H.deal([...want], [...give], hire); draw(); }); x.addEventListener('click', () => U.close());
    U.open = o => { q = o; want = new Set(); give = new Set(); hire = false; wait = 0; root.hidden = false; H.snd('uiopen'); draw(); }; U.news = o => { if (!q || q.id !== o.id) return; q = o; for (const id of [...want]) if (!o.goods.some(g => g[0].id === id)) want.delete(id); draw(); };
    U.said = yes => { wait = 0; H.snd(yes ? 'uipick' : 'uideny'); if (yes) { if (hire) return U.close(); want.clear(); give.clear(); } if (q) draw(); };
    U.close = () => { if (!q) return; q = null; root.hidden = true; H.snd('uiclose'); H.closed(); }; U.key = k => { if (k === 'escape' || k === 'e' || k === 'tab') { U.close(); return true; } return false; };
    let t = 0; U.frame = dt => { if (!q) return; if (wait > 0 && (wait -= dt) <= 0) draw(); if ((t -= dt) > 0) return; t = 0.25; if (H.far()) return U.close(); if (H.mine().map(it => it.id + ':' + (it.n || 1)).join() !== sig) draw(); };
    return U;
  }
  global.TradeUI = {create};
})(typeof window !== 'undefined' ? window : globalThis);
