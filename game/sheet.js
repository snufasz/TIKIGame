/*
 * sheet.js — the sheet of paper on a map table: what everybody who stood at it has explored, their waypoints and what they drew. No drawing here (mapui.js) and no
 * network (sync.js): what's on it, and how one change goes onto it. Every waypoint and line has an id of its own, so the same thing never lands on it twice.
 *
 *   S = Sheet.make(tiles)              Sheet.merge(S, {seen, towns, ways, ink}) -> [changes]     // somebody lays his map on it: only what's new; what was rubbed out here stays out
 *   Sheet.apply(S, change) -> bool     Sheet.out(S) / Sheet.into(q, tiles)                        // whole, for sending and saving
 *   changes: ['w', way]  ['l', line or note]  ['p', id, from, points]  ['x', id]  ['s', seen]  ['t', towns]
 *   Sheet.pack(bytes) / Sheet.unpack(text, tiles): explored ground as the lengths of its stretches
 */
(function (global) {
  'use strict';
  const MAXW = 150, MAXI = 500, MAXP = 60000, num = v => typeof v === 'number' && isFinite(v), str = (s, n) => typeof s === 'string' ? s.slice(0, n) : '', colour = c => /^#[0-9a-f]{6}$/i.test(c) ? c : '#1f1a16', r2 = v => Math.round(v * 100) / 100;
  let n0 = 0; const id = () => Math.random().toString(36).slice(2, 8) + (n0++).toString(36);
  const way = w => w && num(w.x) && num(w.y) && w.id ? {id: str(w.id, 16), x: r2(w.x), y: r2(w.y), k: str(w.k, 8) || 'flag', name: str(w.name, 24), c: colour(w.c), by: str(w.by, 24)} : null;
  const line = q => !q || !q.id ? null : q.t === 'text' ? num(q.x) && num(q.y) && q.s ? {id: str(q.id, 16), t: 'text', x: r2(q.x), y: r2(q.y), s: str(q.s, 60), c: colour(q.c), by: str(q.by, 24)} : null : Array.isArray(q.p) && q.p.length >= 2 && q.p.length <= 12000 && q.p.every(num) ? {id: str(q.id, 16), t: 'line', c: colour(q.c), w: Math.max(0.5, Math.min(12, +q.w || 1.6)), p: q.p.map(r2), by: str(q.by, 24)} : null;
  const pack = S => { const o = []; let v = 0, n = 0; for (let i = 0; i < S.length; i++) { const b = S[i] ? 1 : 0; if (b === v) n++; else { o.push(n.toString(36)); v = b; n = 1; } } o.push(n.toString(36)); return o.join(','); };
  const unpack = (s, n) => { const S = new Uint8Array(n); if (typeof s !== 'string') return S; let i = 0, v = 0; for (const q of s.split(',')) { const l = parseInt(q, 36); if (!(l >= 0)) break; if (v) S.fill(1, i, Math.min(n, i + l)); i += l; v = 1 - v; if (i >= n) break; } return S; };
  const make = n => ({n, seen: new Uint8Array(n), towns: [], ways: [], ink: [], gone: new Set()}), points = S => { let n = 0; for (const q of S.ink) if (q.p) n += q.p.length; return n; };
  const at = (L, k) => L.findIndex(q => q.id === k);
  function apply(S, m) {
    if (!Array.isArray(m)) return false; const k = m[0];
    if (k === 'w') { const w = way(m[1]); if (!w) return false; const i = at(S.ways, w.id); if (i < 0) { if (S.ways.length >= MAXW) return false; S.ways.push(w); } else { w.by = S.ways[i].by || w.by; S.ways[i] = w; } S.gone.delete(w.id); m[1] = w; return true; }
    if (k === 'l') { const q = line(m[1]); if (!q) return false; const i = at(S.ink, q.id); if (i < 0) { if (S.ink.length >= MAXI || points(S) > MAXP) return false; S.ink.push(q); } else S.ink[i] = q; S.gone.delete(q.id); m[1] = q; return true; }
    if (k === 'p') { const q = S.ink[at(S.ink, m[1])]; if (!q || !q.p || q.p.length !== m[2] || !Array.isArray(m[3]) || !m[3].every(num) || q.p.length + m[3].length > 12000) return false; q.p.push(...m[3].map(r2)); return true; }
    if (k === 'x') { let i = at(S.ways, m[1]); if (i >= 0) S.ways.splice(i, 1); else { i = at(S.ink, m[1]); if (i < 0) return false; S.ink.splice(i, 1); } S.gone.add(m[1]); return true; }
    if (k === 's') { const q = unpack(m[1], S.n); let any = false; for (let i = 0; i < S.n; i++) if (q[i] && !S.seen[i]) { S.seen[i] = 1; any = true; } return any; }
    if (k === 't') { let any = false; for (const t of Array.isArray(m[1]) ? m[1] : []) if (num(t) && !S.towns.includes(t) || typeof t === 'string' && t.length < 40 && !S.towns.includes(t)) { S.towns.push(t); any = true; } return any; }
    return false;
  }
  function merge(S, q) { const out = [], go = m => { if (apply(S, m)) out.push(m); }; if (!q) return out; if (q.seen) go(['s', q.seen]); if (q.towns && q.towns.length) go(['t', q.towns]); for (const w of Array.isArray(q.ways) ? q.ways.slice(0, MAXW) : []) if (w && w.id && !S.gone.has(w.id) && at(S.ways, w.id) < 0) go(['w', w]); for (const i of Array.isArray(q.ink) ? q.ink.slice(0, MAXI) : []) if (i && i.id && !S.gone.has(i.id) && at(S.ink, i.id) < 0) go(['l', i]); return out; }
  const out = S => ({seen: pack(S.seen), towns: S.towns, ways: S.ways, ink: S.ink, gone: [...S.gone].slice(-400)}), into = (q, n) => { const S = make(n); if (q) { merge(S, q); S.gone = new Set(Array.isArray(q.gone) ? q.gone : []); } return S; };
  global.Sheet = {make, merge, apply, out, into, pack, unpack, id};
})(typeof window !== 'undefined' ? window : globalThis);
