/*
 * looks.js — what somebody looks like under their clothes: the colour of their skin and what's on their face. Looks only.
 *   Looks.SKINS, Looks.FACES: [[key, name], ...]        Looks.fair({skin, face}) -> the same with anything unknown put right
 *   Looks.body(sheet, uv, ref, w, h, skin) -> canvas    the plain survivor's sheet with head, forearms and hands in that colour (the rest is his shirt and trousers)
 *   Looks.face(face, uv, w, h, ref) -> canvas or null   what's painted, grown or stitched on the face, on every frame (drawn like the face gear in optics.js)
 */
(function (global) {
  'use strict';
  const SKINS = {grey: ['Grey', null], ivory: ['Ivory', '#f1d3ba'], beige: ['Beige', '#e2b48f'], honey: ['Honey', '#cf9a68'], olive: ['Olive', '#b58a5c'], tan: ['Tan', '#a9713f'], brown: ['Brown', '#83522f'], umber: ['Umber', '#623b22'], ebony: ['Ebony', '#452a1c'],
    moss: ['Moss', '#7f9b52'], sea: ['Sea', '#4f93a0'], sky: ['Sky', '#6a8fc4'], plum: ['Plum', '#8d68ab'], clay: ['Clay', '#b2503c'], gold: ['Gold', '#d3a835'], chalk: ['Chalk', '#e9e9e4'], coal: ['Coal', '#3b3d45']};
  // rows of the plain pose from (10, y) seen from the front and (9, y) from the side, facing left. The eyes are at 13 and 18, rows 16 and 17 (side: 12)
  const K = '#26242c', FACES = {
    none: ['Plain'],
    stern: ['Stern', {k: K}, [14, ['............', '..kk....kk..', '............']], [14, ['.............', '..kkk........']]],
    angry: ['Angry', {k: K}, [14, ['..k......k..', '..kkk..kkk..']], [14, ['....kk.......', '.kkk.........']]],
    worried: ['Worried', {k: K}, [14, ['...kk..kk...', '..k......k..']], [14, ['..kk.........', '....k........']]],
    raised: ['One brow up', {k: K}, [13, ['.......kkk..', '............', '..kkk.......']], [14, ['.kkk.........']]],
    tired: ['Tired', {d: 'dark'}, [18, ['..dd....dd..']], [18, ['..ddd........']]],
    smile: ['Smile', {k: K}, [17, ['....k..k....', '.....kk.....']], [18, ['.kk..........']]],
    grin: ['Grin', {k: K, w: '#f1ece0'}, [18, ['...kwwwwk...', '....kkkk....']], [18, ['.wwk.........', '.kk..........']]],
    beard: ['Beard', {b: 'hair', B: 'hair2'}, [16, ['b..........b', 'bB........Bb', '.bbbBBBBbbb.', '..bbbbbbbb..']], [16, ['......bb.....', '.....Bbb.....', '.bBBbbb......', '..bbbbb......']]],
    moustache: ['Moustache', {b: 'hair', B: 'hair2'}, [17, ['....bBBb....', '...bb..bb...']], [17, ['.bBb.........', '...b.........']]],
    stubble: ['Stubble', {s: 'dark'}, [17, ['.s........s.', '..s.s.ss.s..', '...s.ss.s...']], [17, ['......s......', '..s.s.s......', '..s.s........']]],
    freckles: ['Freckles', {s: 'dot'}, [17, ['.s........s.', '...s....s...']], [17, ['....s........', '..s..........']]],
    scar: ['Scar', {s: '#b85a55', S: '#8e3b3b'}, [13, ['.......S....', '........s...', '........s...', '............', '............', '.........sS.']], [13, ['...S.........', '...s.........', '...s.........', '.............', '.............', '....s........']]],
    stitches: ['Stitches', {s: '#7a2f35', k: K}, [12, ['.k..........', '.sk.........', 'k.s.........', '..sk........', '............']], [12, ['.....k.......', '....ks.......', '.....sk......', '....ks.......']]],
    patch: ['Eye patch', {k: '#17171c', K: '#2c2c35'}, [13, ['k...........', '.kk.........', '..kKKk......', '..kKKkkk....', '..kkkk..kkkk']], [13, ['.........k...', '......kkk....', '.kKKkk.......', '.kKKk........', '..kk.........']]],
    stripes: ['War paint', {k: K, r: '#a3322c'}, [17, ['.k........k.', '.rrr....rrr.', '..kk....kk..']], [17, ['.....k.......', '.krrrr.......', '..kkk........']]],
    tiki: ['Tiki paint', {w: '#f3ead0', o: '#e08a2c', t: '#2f9a8a'}, [11, ['.....oo.....', '....owwo....', '.....oo.....', '..www..www..', '.t........t.', '............', '.tw......wt.', '..w.wwww.w..']], [11, ['.oo..........', '.wwo.........', '.oo..........', '..www........', '.....t.......', '.............', '....wt.......', '.ww.w........']]],
    skull: ['Skull paint', {w: '#ece7d8', k: '#1c1b21'}, [12, ['..wwwwwwww..', '.wwwwwwwwww.', '.wkkkwwkkkw.', '.wkkkwwkkkw.', '.wk.kwwk.kw.', '.wwkwkkwkww.', '..kwkwwkwk..', '...wwwwww...']], [12, ['.wwwwww......', '.wwwwwww.....', '.wkkkkww.....', '.wkkkkw......', 'wwk.kkw......', 'kwwkkww......', '.wkwkw.......', '..www........']]],
  };
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), cl = v => Math.max(0, Math.min(255, Math.round(v)));
  /** the same colour with that much light on it: deeper and a little redder in the shade, warmer in the light */
  const tone = ([r, g, b], k) => k > 1 ? [cl(r + (255 - r) * (k - 1) * 1.1), cl(g + (250 - g) * (k - 1)), cl(b + (236 - b) * (k - 1) * 0.85)] : [cl(r * (k + (1 - k) * 0.12)), cl(g * k), cl(b * (k + (1 - k) * 0.06))];
  const LIGHT = v => v > 185 ? 1.32 : v > 150 ? 1 : v > 118 ? 0.86 : v > 96 ? 0.7 : v > 78 ? 0.58 : 0.44;
  const skinOf = k => SKINS[k] && SKINS[k][1] ? rgb(SKINS[k][1]) : [160, 162, 167];
  const fair = q => ({skin: q && SKINS[q.skin] ? q.skin : 'grey', face: q && FACES[q.face] ? q.face : 'none'}), bodies = new Map();
  /** which pixels of the plain pose are bare: the head, and the arms from the elbow down */
  const bare = (p, y) => p === 'h' || /[abnm]/.test(p || '') && y >= 25;
  function body(im, uv, ref, w, h, skin) {
    if (!SKINS[skin] || !SKINS[skin][1] || !uv || !ref) return im; if (bodies.has(skin)) return bodies.get(skin); const c = document.createElement('canvas'); c.width = im.naturalWidth || im.width; c.height = im.naturalHeight || im.height; const g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(im, 0, 0);
    const I = g.getImageData(0, 0, c.width, c.height), d = I.data, T = new Map(), base = rgb(SKINS[skin][1]); for (let i = 0, px = 0; i < d.length; i += 4, px++) { if (d[i + 3] < 128) continue; const v = d[i + 1]; if (v < 60) continue; const row = Math.floor(px / c.width / h), x = uv.data[i], y = uv.data[i + 1]; if (uv.data[i + 3] < 128 || !bare(ref[row][y * w + x], y)) continue; const k = LIGHT(v); let t = T.get(k); if (!t) T.set(k, t = tone(base, k)); d[i] = t[0]; d[i + 1] = t[1]; d[i + 2] = t[2]; }
    g.putImageData(I, 0, 0); bodies.set(skin, c); return c;
  }
  function face(q, uv, w, h, ref) {
    const F = FACES[q.face]; if (!F || !F[1] || !global.Optics) return null; const key = 'face:' + q.face + ':' + (Object.values(F[1]).some(v => v[0] !== '#') ? q.skin : ''); if (!global.Optics.ART[key]) { const s = skinOf(q.skin), hex = t => '#' + t.map(v => v.toString(16).padStart(2, '0')).join(''), pal = {}, deep = s[0] + s[1] + s[2] < 300, MIX = {dark: hex(tone(s, 0.62)), dot: hex(tone(s, 0.66).map((v, i) => i ? v : Math.min(255, v + 26))), hair: deep ? '#17110e' : '#3d2b20', hair2: deep ? '#2a1f18' : '#553c2b'}; for (const k in F[1]) pal[k] = MIX[F[1][k]] || F[1][k]; global.Optics.ART[key] = {pal, f: F[2], l: F[3], b: null, on: 'h'}; }
    return global.Optics.overlay(key, uv, w, h, ref);
  }
  global.Looks = {SKINS: Object.keys(SKINS).map(k => [k, SKINS[k][0], SKINS[k][1] || '#9ea1a6']), FACES: Object.keys(FACES).map(k => [k, FACES[k][0]]), fair, body, face};
})(typeof window !== 'undefined' ? window : globalThis);
