/*
 * looks.js — what somebody looks like under their clothes: the colour of their skin and what's on their face. Looks only.
 *   Looks.SKINS: [[key, name, colour], ...]   Looks.PARTS: [[key, name, [[key, name], ...]], ...]: eyes, brows, facial hair, paint, scars   Looks.fair({skin, eyes, ...}) -> the same with anything unknown put right
 *   Looks.body(sheet, uv, ref, w, h, skin) -> canvas    the plain survivor's sheet with head, forearms and hands in that colour (the rest is his shirt and trousers)
 *   Looks.worn(look, ...) -> {hat, specs, ears, neck, arms}   the same for accessories (accessories.js)      Looks.chance(R) -> a look at random, for enemies
 *   Looks.face(look, uv, w, h, ref) -> [canvas, ...]    what's painted, grown or stitched on the face, on every frame (drawn like the face gear in optics.js)
 */
(function (global) {
  'use strict';
  const SKINS = {grey: ['Grey', null], chalk: ['Chalk', '#ecece6'], coal: ['Coal', '#3b3d45'], red: ['Red', '#c23a3a'], crimson: ['Crimson', '#7d2036'], orange: ['Orange', '#ea7a1e'], yellow: ['Yellow', '#e8cf2e'], lime: ['Lime', '#a6d53f'], moss: ['Moss', '#7f9b52'],
    jade: ['Jade', '#3b7d58'], mint: ['Mint', '#93dcb4'], sea: ['Sea', '#3f95a3'], ice: ['Ice', '#aadcf0'], sky: ['Sky', '#5b8fd6'], navy: ['Navy', '#39508c'], violet: ['Violet', '#ae86e2'], plum: ['Plum', '#7f4f9e'], pink: ['Pink', '#ee86b6']};
  // [name, colours, front, facing left, facing right, back]: rows of the plain pose from (10, y) seen from the front and from behind, (9, y) from the side. The eyes are at 13 and 18, rows 16 and 17 (side: 12). Nobody has a mouth.
  // What isn't the same on both sides needs a drawing for each: facing left you see what's on the RIGHT in the front picture, facing right what's on the left (drawn as if facing left too, it's mirrored; null: nothing to see from there)
  const K = '#26242c', H = {b: 'hair', B: 'hair2'}, two = (a, b) => [{a, b}, [16, ['...a....a...', '...b....b...']], [16, ['...a.........', '...b.........']]], EYES = {
    none: ['Plain'],
    sleepy: ['Sleepy', {s: 'skin'}, [16, ['...s....s...']], [16, ['...s.........']]],
    tired: ['Tired', {d: 'dark'}, [18, ['..dd....dd..']], [18, ['..ddd........']]],
    red: ['Red', ...two('#ff6a48', '#c9291c')], yellow: ['Yellow', ...two('#ffe667', '#e39a1c')], green: ['Green', ...two('#9dff78', '#2fa83c')], blue: ['Blue', ...two('#8fdcff', '#2b6be0')], violet: ['Violet', ...two('#e0a8ff', '#8a3fd6')], white: ['White', ...two('#f6f6f1', '#c9c9c4')],
    odd: ['Odd pair', {a: '#8fdcff', b: '#2b6be0', c: '#ffe667', d: '#e39a1c'}, [16, ['...a....c...', '...b....d...']], [16, ['...c.........', '...d.........']], [16, ['...a.........', '...b.........']]],
    patch: ['Eye patch', {k: '#17171c', K: '#2c2c35'}, [11, ['..........kk', '........kk..', '......kk....', '..kkkk......', '.kkKKk......', '.kKKkk......', 'kkKkkk......', 'k.kkk.......']], [11, ['.....kkkkkkkk', '...kk........', '.kk..........', 'k............']],
      [13, ['k............', '.kkkk........', '.kKKkk.......', '.kkKKk.......', '.kkkKkk......', '..kkk..kkkkkk']], [11, ['kk..........', '..kk........', '....k.......', '.....kk.....', '.......k....', '........kk..', '..........kk']]],
  }, BROWS = {
    none: ['None'],
    stern: ['Stern', {k: K}, [14, ['............', '..kk....kk..', '............']], [14, ['.............', '..kkk........']]],
    angry: ['Angry', {k: K}, [14, ['..k......k..', '..kkk..kkk..']], [14, ['....kk.......', '.kkk.........']]],
    worried: ['Worried', {k: K}, [14, ['...kk..kk...', '..k......k..']], [14, ['..kk.........', '....k........']]],
    raised: ['One up', {k: K}, [13, ['.......kkk..', '............', '..kkk.......']], [13, ['..kkk........']], [15, ['..kkk........']]],
    thick: ['Thick', H, [13, ['..bbb..bbb..', '.bbB....Bbb.']], [13, ['..bbbb.......', '.bb..b.......']]],
    long: ['One long one', H, [14, ['..bbbbbbbb..', '.bb......bb.']], [14, ['.bbbbb.......', '.....b.......']]],
  }, HAIR = {                                          // (moustaches only: the user wants no other facial hair)
    none: ['None'],
    moustache: ['Full', H, [17, ['....bbbb....', '..bbb..bbb..', '.bb......bb.']], [17, ['.bbb.........', '..bbb........', '....b........']]],
    thin: ['Thin', H, [18, ['...bbbbbb...']], [18, ['.bbb.........']]],
    curled: ['Curled', H, [16, ['.b........b.', '.bb......bb.', '..bbbbbbbb..']], [16, ['....b........', '...bb........', '.bbb.........']]],
    bushy: ['Bushy', H, [17, ['....bBBb....', '..bbBbbBbb..', '..bBb..bBb..']], [17, ['.bBb.........', '.bbBbb.......', '..bBb........']]],
  }, PAINT = {
    none: ['None'],
    freckles: ['Freckles', {s: 'dot'}, [17, ['.s........s.', '...s....s...']], [17, ['....s........', '..s..........']]],
    stripes: ['Under the eyes', {k: K, r: '#a3322c'}, [17, ['.k........k.', '.rrr....rrr.', '..kk....kk..']], [17, ['.....k.......', '.krrrr.......', '..kkk........']]],
    band: ['Band', {r: '#b5382e', R: '#8a2622'}, [14, ['rrrrrrrrrrrr', 'rrrrrrrrrrrr', 'rrr.rrrr.rrr', 'RRR.RRRR.RRR']], [14, ['.rrrrrrrrr...', 'rrrrrrrrrr...', 'rrr.rrrrrr...', 'RRR.RRRRRR...']]],
    tears: ['Down the eyes', {w: '#efe7d2'}, [10, ['...w....w...', '...w....w...', '...w....w...', '...w....w...', '...w....w...', '...w....w...', '............', '............', '...w....w...', '...w....w...']], [10, ['....w........', '...w.........', '...w.........', '...w.........', '...w.........', '...w.........', '.............', '.............', '...w.........', '...w.........']]],
    half: ['Half and half', {w: '#ece7d8', W: '#cfc8b4'}, [8, ['......wwww..', '......wwwww.', '......wwwwww', '......wwwwww', '......wwwwww', '......wwwwww', '......wwwwww', '......wwwwww', '......ww.www', '......ww.www', '......wwwwww', '......WWWWW.']], [8, ['...wwwww.....', '..wwwwwww....', '.wwwwwwwww...', '.wwwwwwwww...', '.wwwwwwwww...', '.wwwwwwwww...', '.wwwwwwwww...', '.wwwwwwwww...', 'www.wwwww....', '.ww.wwwww....', '.wwwwwww.....', '..WWWWWW.....']], null],
    tiki: ['Tiki paint', {w: '#f3ead0', o: '#e08a2c', t: '#2f9a8a'}, [10, ['.....oo.....', '....owwo....', '.....oo.....', '..w......w..', '..www..www..', '.t........t.', '............', '.tw......wt.', '..tw....wt..']], [10, ['.oo..........', '.wwo.........', '.oo..........', '.....w.......', '..www........', '.....t.......', '.............', '....wt.......', '...wt........']]],
    skull: ['Skull paint', {w: '#ece7d8', W: '#cfc8b4', k: '#1c1b21'}, [11, ['..wwwwwwww..', '.wwwwwwwwww.', '.wkkkwwkkkw.', '.wkkkwwkkkw.', '.wkkkwwkkkw.', '.wkkkwwkkkw.', '.wwwwwwwwww.', '..wwwwwwww..', '...WWWWWW...']], [11, ['..wwwww......', '.wwwwwww.....', '.wkkkkww.....', '.wkkkkww.....', '.wkkkkw......', 'wwkkkkw......', 'kwwwwww......', '.wwwww.......', '..WWW........']]],
  };
  // old wounds, with the same rows: s the groove, l the light on its edge, m the shiny skin around it, r and R raw and burnt, k thread, w an eye that's gone blind
  const sc = {s: 'groove', l: 'ridge', m: 'shiny', r: 'raw', R: 'burnt', k: '#1d1b22', w: '#e9ecea'}, SCARS = {
    none: ['None'],
    eye: ['Across the eye', sc, [10, ['.......s....', '.......sl...', '........sl..', '........sl..', '.......msl..', '........sl..', '........w...', '........w...', '........msl.', '.........sl.']], [10, ['...s.........', '...sl........', '...sl........', '..sl.........', '..slm........', '..sl.........', '...w.........', '...w.........', '..msl........', '...sl........']], null],
    cheek: ['Cheek gash', sc, [14, ['...........s', '..........sl', '.........msl', '........msl.', '......mssl..', '.....ssl....']], [14, ['.........s...', '........sl...', '......msl....', '.....msl.....', '...mssl......', '..ssl........']], null],
    claws: ['Claw marks', sc, [10, ['..s...s...s.', '..sl..sl..sl', '..sl..sl..sl', '...sl..sl..s', '...sl..sl...', '....sl..sl..', '.....l...l..', '....msl.msl.', '.....sl..sl.', '......s...s.']], [10, ['.s...s.......', '.sl..sl......', '.sl..sl......', '..sl..sl.....', '..sl..sl.....', '...sl..sl....', '....l...l....', '....sl.msl...', '....sl..sl...', '.s...s...s...']],
      [10, ['....s........', '...ls........', '...ls........', '..ls.........', '..ls.........', '.ls..........', '.l...........', 'lsm..........', 'ls...........', 's............']]],
    stitches: ['Stitches', sc, [10, ['.........k..', '.......ks...', '........sk..', '......kks...', '........skk.', '........s...', '............', '............', '.......ksk..', '........skk.']], [10, ['....k........', '.....sk......', '....ks.......', '.....skk.....', '...kks.......', '.....sk......', '....ks.......', '.....skk.....', '....ks.......', '.....k.......']], null],
    burn: ['Burns', sc, [10, ['..rrr.......', '.rRRrr......', 'rRRRRr......', 'RRrRRRr.....', 'RRRRrRr.....', 'RrRRRRr.....', 'RRR.RRr.....', 'RRr.Rrr.....', 'rRRRRr......', '.rRRr.......']], null,
      [10, ['..rrrrr......', '.rRRRRRrr....', 'rRRRrRRRRr...', 'rRRRRRRrRRr..', 'rRrRRrRRRRr..', 'rRRRRRRRrRr..', 'rRR.RRRRRRr..', 'rrR.RrRRRr...', '.rRRRRRRr....', '..rRRrRr.....']], [12, ['...........r', '..........rR', '..........rR', '..........rR', '...........R', '...........r']]],
    graze: ['Bullet graze', sc, [12, ['.........mmm', '........ssss', '.......sslll', '........mm..']], [12, ['....mmmmm....', '...sssssssss.', '..sslllllll..', '....mmm......']], null, [13, ['ss..........', 'sl..........']]],
    nicks: ['Old cuts', sc, [11, ['..s.........', '...sl...s...', '....s..sl...', '............', '..ms........', '............', 'sl........s.', '.....s...sl.', '.....sl.....']], [11, ['.............', '...s....s....', '..sl...sl....', '.............', '........ms...', '.............', '.....s.......', '....sl.......', '.s...........']],
      [11, ['....s........', '..ls.........', '..s.....ls...', '.........s...', '...sm........', '.............', '.....ls......', '.s...........', 'ls...........']]],
    cross: ['Cross', sc, [14, ['............', '............', '.........s.s', '.........lsl', '.........s.s', '............']], [14, ['......s...s..', '......ls.sl..', '.......lsl...', '......ls.sl..', '......s...s..']], null],
  };
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), cl = v => Math.max(0, Math.min(255, Math.round(v)));
  /** the same colour with that much light on it: deeper and a little redder in the shade, warmer in the light */
  const tone = ([r, g, b], k) => k > 1 ? [cl(r + (255 - r) * (k - 1) * 1.1), cl(g + (250 - g) * (k - 1)), cl(b + (236 - b) * (k - 1) * 0.85)] : [cl(r * (k + (1 - k) * 0.12)), cl(g * k), cl(b * (k + (1 - k) * 0.06))];
  const LIGHT = v => v > 185 ? 1.32 : v > 150 ? 1 : v > 118 ? 0.86 : v > 96 ? 0.7 : v > 78 ? 0.58 : 0.44;
  const skinOf = k => SKINS[k] && SKINS[k][1] ? rgb(SKINS[k][1]) : [160, 162, 167];
  /** what can be on a face, in the order it goes on, each its own thing: [key, name, what there is] */
  const WORN = global.Acc ? [['hat', 'Headwear'], ['specs', 'Glasses'], ['ears', 'Ears'], ['neck', 'Neck'], ['arms', 'Arms']].map(([k, n]) => [k, n, global.Acc.LISTS[k]]) : [], PARTS = [['paint', 'Paint', PAINT], ['scar', 'Scars', SCARS], ['eyes', 'Eyes', EYES], ['hair', 'Moustache', HAIR], ['brows', 'Brows', BROWS], ...WORN], WORNS = new Set(WORN.map(q => q[0]));
  const fair = q => { const o = {skin: q && SKINS[q.skin] ? q.skin : 'grey'}; for (const [k, , L] of PARTS) o[k] = q && Object.prototype.hasOwnProperty.call(L, q[k]) ? q[k] : 'none'; return o; }, plain = q => !q || q.skin === 'grey' && PARTS.every(([k]) => q[k] === 'none'), sig = q => [q.skin, ...PARTS.map(([k]) => q[k])].join(), bodies = new Map();
  /** which pixels of the plain pose are bare: the head, and the arms from the elbow down */
  const bare = (p, y) => p === 'h' || /[abnm]/.test(p || '') && y >= 25;
  function body(im, uv, ref, w, h, skin) {
    if (!SKINS[skin] || !SKINS[skin][1] || !uv || !ref) return im; const id = skin + (uv.w === w ? ':1' : ''); if (bodies.has(id)) return bodies.get(id); const c = document.createElement('canvas'); c.width = im.naturalWidth || im.width; c.height = im.naturalHeight || im.height; const g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(im, 0, 0);
    const I = g.getImageData(0, 0, c.width, c.height), d = I.data, T = new Map(), base = rgb(SKINS[skin][1]); for (let i = 0, px = 0; i < d.length; i += 4, px++) { if (d[i + 3] < 128) continue; const v = d[i + 1]; if (v < 60) continue; const row = Math.floor(px / c.width / h), x = uv.data[i], y = uv.data[i + 1]; if (uv.data[i + 3] < 128 || !bare(ref[row][y * w + x], y)) continue; const k = LIGHT(v); let t = T.get(k); if (!t) T.set(k, t = tone(base, k)); d[i] = t[0]; d[i + 1] = t[1]; d[i + 2] = t[2]; }
    g.putImageData(I, 0, 0); bodies.set(id, c); return c;
  }
  const mixed = new Map(), hex = t => '#' + t.map(v => cl(v).toString(16).padStart(2, '0')).join(''), toward = (t, u, k) => t.map((v, i) => v + (u[i] - v) * k);
  /** the colours that go by the skin they are on */
  function mix(skin) {
    let M = mixed.get(skin); if (M) return M; const s = skinOf(skin), sum = s[0] + s[1] + s[2], deep = sum < 300, flesh = [176, 58, 62];
    M = {skin: hex(s), dark: hex(tone(s, 0.62)), dot: hex(tone(s, 0.66).map((v, i) => i ? v : v + 26)), hair: deep ? '#17110e' : '#3d2b20', hair2: deep ? '#2a1f18' : '#553c2b',
      groove: hex(toward(deep ? toward(s, [0, 0, 0], 0.5) : tone(s, 0.42), deep ? [214, 120, 122] : [104, 22, 34], deep ? 0.55 : 0.42)), ridge: hex(toward(s, [255, 226, 220], deep ? 0.4 : 0.5)), shiny: hex(toward(tone(s, 0.86), [232, 142, 140], 0.38)), raw: hex(toward(tone(s, 0.7), flesh, 0.5)), burnt: hex(toward(tone(s, 0.56), [120, 34, 38], 0.45))};
    mixed.set(skin, M); return M;
  }
  /** what's painted or grown on it, and its old wounds: each its own layer */
  function layer(kind, F, k, q, uv, w, h, ref) {
    if (!F || !F[1] || !global.Optics) return null; const own = Object.values(F[1]).some(v => v[0] !== '#'), key = kind + ':' + k + ':' + (own ? q.skin : '');
    if (!global.Optics.ART[key]) { const pal = {}, M = mix(q.skin); for (const c in F[1]) pal[c] = M[F[1][c]] || F[1][c]; global.Optics.ART[key] = {pal, f: F[2], l: F[3], r: F[4], b: F[5] || null, on: 'h'}; }
    return global.Optics.overlay(key, uv, w, h, ref);
  }
  /** everything on that face, one sheet each */
  const face = (q, uv, w, h, ref) => PARTS.filter(([k]) => !WORNS.has(k)).map(([k, , O]) => layer(k, O[q[k]], q[k], q, uv, w, h, ref)).filter(Boolean);
  /** what's worn for the look of it, one sheet each: {hat, specs, ears, neck, arms} */
  const worn = (q, uv, w, h, ref, body) => Object.fromEntries(WORN.map(([k]) => [k, q[k] && q[k] !== 'none' ? global.Acc.layer(k, q[k], uv, w, h, ref, body) : null]));
  /** somebody made up at random (enemies): always grey, seldom with everything. R: random numbers */
  function chance(R, gear = {}) {
    const pick = (O, p) => { const K = Object.keys(O).filter(k => k !== 'none'); return R() < p ? K[(R() * K.length) | 0] : 'none'; }, o = {skin: 'grey', scar: pick(SCARS, 0.4), eyes: pick(EYES, 0.38), brows: pick(BROWS, 0.5), hair: pick(HAIR, 0.2), paint: pick(PAINT, 0.12)};
    if (global.Acc) { const A = global.Acc.LISTS, tough = {...A.hat}; for (const k of ['bunny', 'unicorn', 'party', 'halo', 'propeller', 'santa', 'cone', 'mushroom', 'antenna', 'witch', 'chef', 'crown', 'bow', 'cat']) delete tough[k]; o.hat = pick(tough, 0.4); o.specs = gear.face ? 'none' : pick(A.specs, 0.12); o.ears = pick(A.ears, 0.16); o.neck = pick(A.neck, 0.28); o.arms = pick(A.arms, 0.34); } return fair(o);
  }
  global.Looks = {worn, chance, WORN: [...WORNS], SKINS: Object.keys(SKINS).map(k => [k, SKINS[k][0], SKINS[k][1] || '#9ea1a6']), PARTS: PARTS.map(([k, n, O]) => [k, n, Object.keys(O).map(q => [q, O[q][0]])]), fair, plain, sig, body, face};
})(typeof window !== 'undefined' ? window : globalThis);
