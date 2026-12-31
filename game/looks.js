/*
 * looks.js — what somebody looks like under their clothes: the colour of their skin and what's on their face. Looks only.
 *   Looks.SKINS: [[key, name, colour], ...]   Looks.PARTS: [[key, name, [[key, name], ...]], ...]: eyes, brows, paint, scars   Looks.fair({skin, eyes, ...}) -> the same with anything unknown put right
 *   Looks.body(sheet, uv, ref, w, h, skin) -> canvas    the plain survivor's sheet with head, forearms and hands in that colour (the rest is his shirt and trousers)
 *   Looks.worn(look, ...) -> {hat, specs, ears, neck, arms}   the same for accessories (accessories.js)      Looks.chance(R) -> a look at random, for enemies
 *   Looks.face(look, uv, w, h, ref) -> [canvas, ...]    what's painted, grown or stitched on the face, on every frame (drawn like the face gear in optics.js)
 */
(function (global) {
  'use strict';
  const SKINS = {grey: ['Grey', null], chalk: ['Chalk', '#ecece6'], coal: ['Coal', '#3b3d45'], red: ['Red', '#c23a3a'], crimson: ['Crimson', '#7d2036'], orange: ['Orange', '#ea7a1e'], yellow: ['Yellow', '#e8cf2e'], lime: ['Lime', '#a6d53f'], moss: ['Moss', '#7f9b52'],
    jade: ['Jade', '#3b7d58'], mint: ['Mint', '#93dcb4'], sea: ['Sea', '#3f95a3'], ice: ['Ice', '#aadcf0'], sky: ['Sky', '#5b8fd6'], navy: ['Navy', '#39508c'], violet: ['Violet', '#ae86e2'], plum: ['Plum', '#7f4f9e'], pink: ['Pink', '#ee86b6'],
    half: ['Half', '#7d9a58', 'hidden']};          // (hidden: not for players to choose. The half infected: only one side of him has gone green)
  /** which side of the plain pose, seen from there (0 front, 1 facing left, 2 facing right, 3 back), has gone over */
  const GONE = (row, x) => row === 1 || row !== 2 && (row === 0 ? x >= 16 : x <= 15);
  // [name, colours, front, facing left, facing right, back]: rows of the plain pose from (10, y) seen from the front and from behind, (9, y) from the side. The eyes are at 13 and 18, rows 16 and 17 (side: 12). Nobody has a mouth.
  // What isn't the same on both sides needs a drawing for each: facing left you see what's on the RIGHT in the front picture, facing right what's on the left (drawn as if facing left too, it's mirrored; null: nothing to see from there)
  const K = '#26242c', H = {b: 'hair', B: 'hair2'}, two = (a, b) => [{a, b}, [16, ['...a....a...', '...b....b...']], [16, ['...a.........', '...b.........']]],
    /* both eyes the same: three dots wide each, the right one mirrored. cells from row y down; side: as it looks from the side (facing left), if that isn't the mirrored one */
    pair = (y, cells, side) => { const back = c => [...c].reverse().join(''); return [[y, cells.map(c => '..' + c + '..' + back(c) + '..')], [y, (side || cells.map(back)).map(c => '..' + c + '........')]]; }, W = 'white', P = '#17161c', I = 'ink', big = (b, c) => [{k: P, h: '#ffffff', b, c}, ...pair(15, ['kkk', 'hbb', 'bbc', '.c.'], ['kkk', 'bbh', 'cbb', '.c.'])], EYES = {
    none: ['Plain'],
    sleepy: ['Sleepy', {s: 'skin'}, [16, ['...s....s...']], [16, ['...s.........']]],
    tired: ['Tired', {d: 'dark'}, [18, ['..dd....dd..']], [18, ['..ddd........']]],
    red: ['Red', ...two('#ff6a48', '#c9291c')], yellow: ['Yellow', ...two('#ffe667', '#e39a1c')], green: ['Green', ...two('#9dff78', '#2fa83c')], blue: ['Blue', ...two('#8fdcff', '#2b6be0')], violet: ['Violet', ...two('#e0a8ff', '#8a3fd6')], white: ['White', ...two('#f6f6f1', '#c9c9c4')],
    odd: ['Odd pair', {a: '#8fdcff', b: '#2b6be0', c: '#ffe667', d: '#e39a1c'}, [16, ['...a....c...', '...b....d...']], [16, ['...c.........', '...d.........']], [16, ['...a.........', '...b.........']]],
    patch: ['Eye patch', {k: '#17171c', K: '#2c2c35'}, [11, ['..........kk', '........kk..', '......kk....', '..kkkk......', '.kkKKk......', '.kKKkk......', 'kkKkkk......', 'k.kkk.......']], [11, ['.....kkkkkkkk', '...kk........', '.kk..........', 'k............']],
      [13, ['k............', '.kkkk........', '.kKKkk.......', '.kkKKk.......', '.kkkKkk......', '..kkk..kkkkkk']], [11, ['kk..........', '..kk........', '....k.......', '.....kk.....', '.......k....', '........kk..', '..........kk']]],
    // plain ones, as they'd be in a cartoon
    glint: ['Glint', {h: '#ffffff'}, ...pair(16, ['.h.'])],
    wide: ['Wide open', {w: W, k: P}, ...pair(15, ['www', 'wkw', 'wkw'], ['www', 'kww', 'kww'])],
    stare: ['Staring', {w: W, k: P}, ...pair(15, ['www', 'wkw', 'www'], ['www', 'kww', 'www'])],
    googly: ['Googly', {w: W, k: P}, [14, ['..www..www..', '..www..wkk..', '..kkw..wkk..', '..kkw..www..', '..www..www..']], [14, ['..www........', '..kkw........', '..kkw........', '..www........', '..www........']]],
    glance: ['Side glance', {w: W, k: P, s: 'skin'}, [16, ['..wwk..wwk..', '..wwk..wwk..']], [16, ['..kww........', '..kww........']]],
    bored: ['Bored', {w: W, k: P, d: 'dark'}, ...pair(15, ['ddd', 'ddd', 'wkw'], ['ddd', 'ddd', 'kww'])],
    squint: ['Squinting', {k: I, s: 'skin'}, ...pair(16, ['kkk', '.s.'])],
    fierce: ['Fierce', {w: W, k: P}, ...pair(15, ['k..', 'wkk', '.ww'], ['..k', 'kkw', 'ww.'])],
    sad: ['Sad', {w: W, k: P}, ...pair(15, ['..k', 'kkw', 'wkw'], ['k..', 'wkk', 'kww'])],
    teary: ['Teary', {w: W, k: P, h: '#ffffff', t: '#7fcbff', T: '#4f9fe0'}, ...pair(15, ['kkk', 'hkw', 'wkw', 't..', 'T..'], ['kkk', 'wkh', 'wkw', '..t', '..T'])],
    shut: ['Asleep', {k: I, s: 'skin'}, ...pair(16, ['.s.', 'ksk', '.k.'])],
    happy: ['Happy', {k: I, s: 'skin'}, ...pair(16, ['.k.', 'ksk'])],
    wink: ['Wink', {k: I, s: 'skin'}, [16, ['...k....s...', '...k...kkk..']], [16, ['...s.........', '..kkk........']], [16, ['...k.........', '...k.........']]],
    lashes: ['Lashes', {w: W, k: P}, [15, ['.k........k.', '..kkk..kkk..', 'k.wkw..wkw.k']], [15, ['.....k.......', '..kkk........', '..kww.k......']]],
    mascara: ['Run make-up', {k: P, K: '#3a3843', w: W}, ...pair(15, ['kkk', 'wkw', 'kkk', '.K.', '.K.', '.K.'], ['kkk', 'kww', 'kkk', '.K.', '.K.', '.K.'])],
    // big shiny ones
    bigblue: ['Big, blue', ...big('#2f62d8', '#8fd8ff')], biggreen: ['Big, green', ...big('#2a8f4a', '#a8f58c')], bigrose: ['Big, rose', ...big('#c23a7c', '#ffb0d6')], bigamber: ['Big, amber', ...big('#b8651a', '#ffd76a')],
    // drawn on
    out: ['Knocked out', {k: I, s: 'skin'}, ...pair(15, ['k.k', 'sks', 'ksk'])],
    hearts: ['Hearts', {r: '#ff4f6d', R: '#c22744', h: '#ffd0da'}, ...pair(15, ['r.r', 'hrr', '.R.'], ['r.r', 'rrh', '.R.'])],
    stars: ['Stars', {y: '#ffd83d', Y: '#fff6bf', o: '#e08a1c'}, ...pair(15, ['.y.', 'yYy', 'o.o'])],
    buttons: ['Buttons', {b: '#6d4a2f', B: '#a87a4c', k: '#1d130c'}, ...pair(15, ['BBb', 'kBk', 'Bbb'])],
    coins: ['Coins', {y: '#ffd447', Y: '#fff2b0', o: '#b8781a'}, ...pair(15, ['yYy', 'yoy', 'oyo'])],
    code: ['Prompt', {g: '#6dff8a', s: 'skin'}, [15, ['..g.........', '...g....s...', '..gs...ggg..']], [16, ['...s.........', '..ggg........']], [15, ['....g........', '...g.........', '...sg........']]],
    // animals and worse
    cat: ['Cat', {y: '#ffe14d', g: '#9bbf2a', k: P}, ...pair(15, ['yk.', 'yky', 'gkg'])],
    snake: ['Snake', {y: '#c9f04a', g: '#4f8a22', k: P}, ...pair(15, ['gk.', 'ykg', 'gky', '.k.'])],
    goat: ['Goat', {y: '#e9c15a', o: '#a9762a', k: P}, ...pair(15, ['yyy', 'kkk', 'ooo'])],
    owl: ['Owl', {o: '#ff9d2e', O: '#ffcf6b', k: P}, ...pair(14, ['OOO', 'OkO', 'oko', 'ooo'])],
    spider: ['Spider', {k: P, r: '#d6313f'}, [13, ['..k......k..', '....r..r....', '.k........k.', '...r....r...', '............', '....k..k....']], [13, ['...k.........', '.r...........', '....k........', '...r.........', '.............', '..k..........']]],
    demon: ['Demon', {k: P, r: '#ff3b30', o: '#ffb347'}, ...pair(15, ['k..', 'kkk', 'kok', '.r.'])],
    hollow: ['Hollow', {k: '#0b0a0e', d: 'dark'}, ...pair(14, ['dkd', 'kkk', 'kkk', 'kkk', 'dkd'])],
    lights: ['Lights in the dark', {k: '#0b0a0e', g: '#e6fbff', G: '#7fd6ea'}, ...pair(14, ['kkk', 'kGk', 'kgk', 'kkk'], ['kkk', 'Gkk', 'gkk', 'kkk'])],
    blind: ['Blind', {w: '#e3ebee', v: '#a9b7bf'}, ...pair(15, ['vwv', 'www', 'vwv'])],
    bloodshot: ['Bloodshot', {w: W, k: P, r: '#d8434a'}, ...pair(15, ['wrw', 'rkw', 'wkr'])],
    cyclops: ['Only one', {w: W, v: '#c9c7bf', k: P, b: '#c77a22', s: 'skin'}, [14, ['....wwww....', '...wwwwww...', '...wbkkbw...', '...wbkkbw...', '....vvvv....']], [14, ['.ww..........', '.www.........', '.kbws........', '.kbws........', '.vv..........']]],
    third: ['A third', {w: W, k: P, g: '#58c7a8'}, [10, ['.....ww.....', '....wggw....', '....wkkw....', '.....ww.....']], [10, ['..w..........', '.gww.........', '.kww.........', '..w..........']]],
    // machines
    screens: ['Screens', {c: '#1c8fb0', C: '#8ff2ff', w: '#eaffff'}, ...pair(15, ['ccc', 'cwC', 'cCC'], ['ccc', 'Cwc', 'CCc'])],
    scanner: ['Scanner', {k: P, K: '#32323c', r: '#ff2f2f', o: '#ff9a7a'}, [15, ['.KKKKKKKKKK.', 'kkkkroorkkkk', '.kkkkkkkkkk.']], [15, ['KKKKKKKKK....', 'orrkkkkkkk...', 'kkkkkkkkk....']], undefined, [15, ['KKKKKKKKKKKK', 'kkkkkkkkkkkk', 'kkkkkkkkkkkk']]],
    implant: ['Implant', {m: '#8d949e', M: '#5c636d', r: '#ff3b30'}, [14, ['.......mmm..', '......mMMMm.', '......mMrMm.', '......mMrMm.', '.......mmm..']], [14, ['..mmm........', '.mMMMm.......', '.mMrMm.......', '.mMrMm.......', '..mmm........']], null],
    // tiki
    rings: ['Tiki rings', {o: '#e08a2c', w: W, k: P}, ...pair(14, ['ooo', 'wow', 'wkw', 'wkw', 'ooo'])],
    carved: ['Carved', {c: W, k: P, t: '#2f9a8a'}, ...pair(14, ['cc.', 'ckc', 'ckk', 'tcc'])],
    // elements
    fire: ['On fire', {r: '#d8341c', o: '#ff8a1f', y: '#fff0a0'}, ...pair(12, ['r..', 'or.', 'ro.', 'oyo', 'yyo', 'oyo'])],
    frost: ['Frost', {b: '#3f8fe0', c: '#9fe2ff', w: '#ffffff'}, ...pair(14, ['.c.', 'bcb', 'cwc', 'bcb', '.b.'])],
    toxic: ['Toxic', {g: '#4fbf2a', G: '#b6ff5a', y: '#f2ffc0'}, ...pair(15, ['ggg', 'GyG', 'gGg', '.g.', '.g.', '..g'])],
    eclipse: ['Eclipse', {o: '#e06a1a', y: '#ffd76a', k: '#0b0a0e'}, ...pair(15, ['oyo', 'yky', 'oko'])],
    space: ['Space', {p: '#4a2f8f', P: '#8a4fd6', w: '#ffffff', b: '#2b2350', c: '#6fd0ff'}, ...pair(14, ['.p.', 'pwP', 'Ppb', 'bPc', '.b.'])],
    rainbow: ['Rainbow', {r: '#f2443c', y: '#ffd83d', g: '#46c95a', b: '#3f8fe0'}, ...pair(14, ['rrr', 'yyy', 'ggg', 'bbb'])],
    // for Honor (unlocks.js)
    anime: ['Sparkling', {k: P, h: '#ffffff', b: '#7a4fe0', c: '#d0b0ff'}, ...pair(14, ['kkk', 'hbk', 'bbk', 'cbh', '.c.'], ['kkk', 'kbh', 'kbb', 'hbc', '.c.'])], bigred: ['Big, red', ...big('#c22434', '#ff9a8a')], biggold: ['Big, gold', ...big('#c8921a', '#fff0a0')], bigice: ['Big, ice', ...big('#3aa8d0', '#e0fbff')], bignight: ['Big, midnight', ...big('#1c2050', '#6f7ae0')],
    tearstream: ['Crying rivers', {w: W, k: P, t: '#7fcbff', T: '#4f9fe0'}, ...pair(15, ['.k.', 'k.k', 'tTt', 'tTt', 'tTt', 'tTt'])], dizzy: ['Dizzy', {k: P, w: W}, ...pair(14, ['kkk', 'k.k', 'kwk', 'kk.', '..k'])], angryred: ['Seeing red', {w: '#ffd8d0', k: '#7a0f16', r: '#e8362c'}, ...pair(14, ['r..', 'kr.', 'wkk', 'wkw'], ['..r', '.rk', 'kkw', 'wkw'])], tired2: ['No sleep in weeks', {w: '#e8d8d0', k: P, r: '#c25a5a', d: '#5a4a6a'}, ...pair(14, ['ddd', 'wkw', 'rwr', 'ddd', '.d.'])],
    dollar: ['Dollar signs', {g: '#3fae4a', G: '#a8f5a0'}, [14, ['...g....g...', '..ggg..ggg..', '..Gg...Gg...', '...gG...gG..', '..ggg..ggg..', '...g....g...']], [14, ['...g.........', '..ggg........', '..Gg.........', '...gG........', '..ggg........', '...g.........']]], question: ['Puzzled', {y: '#ffd83d', o: '#c07a1c'}, [13, ['..yy...yy...', '....y....y..', '...y....y...', '............', '...o....o...']], [13, ['..yy.........', '....y........', '...y.........', '.............', '...o.........']]],
    exclaim: ['Alarmed', {r: '#ff4a3a', o: '#a82018'}, ...pair(12, ['.r.', '.r.', '.r.', '.r.', '...', '.o.'])], notes: ['Humming', {b: '#6fd0ff', B: '#2f7ac0'}, [13, ['...bb...bb..', '...b.b..b.b.', '...b....b...', '.bbb..bbb...', '.BB...BB....']], [13, ['...bb........', '...b.b.......', '...b.........', '.bbb.........', '.BB..........']]], pixelheart: ['Broken hearts', {r: '#c23a5a', R: '#7e2038', k: P}, ...pair(15, ['r.r', 'rkr', 'krR', '.R.'])],
    flower: ['Daisies', {w: '#ffffff', y: '#ffc52e', p: '#e8c8e0'}, ...pair(14, ['.w.', 'wyw', '.p.'])], clover: ['Clover', {g: '#3fa04a', G: '#8fe07a'}, ...pair(14, ['g.g', 'Ggg', '.g.', '..g'])], diamond: ['Diamonds', {c: '#6fe0ff', C: '#e8fcff', b: '#2f8ac0'}, ...pair(14, ['.C.', 'Ccc', 'ccb', '.b.'])], moon: ['Moons', {y: '#ffe9a0', o: '#d8a84a'}, ...pair(14, ['.yy', 'yy.', 'yo.', '.oy'])], sun: ['Suns', {y: '#ffd83d', o: '#ff8a1f', w: '#fff8d0'}, ...pair(13, ['o.o', '.y.', 'ywy', '.y.', 'o.o'])], snow: ['Snowflakes', {c: '#bfefff', w: '#ffffff'}, ...pair(14, ['c.c', '.w.', 'cwc', '.w.', 'c.c'])],
    bee: ['Bee', {k: P, y: '#ffcf2e', h: '#ffffff'}, ...pair(14, ['kkk', 'yhy', 'kkk', 'yyy', 'kkk'])], fly: ['Fly', {r: '#8a1f2a', R: '#e05a5a', k: '#3a0c14'}, ...pair(13, ['.rr', 'rRr', 'rrk', 'rRr', 'krk', '.k.'])], gecko: ['Gecko', {o: '#ff9a3a', y: '#ffe08a', k: P}, ...pair(14, ['ooo', 'yko', 'yko', 'oko', 'ooo'])], squid: ['Squid', {y: '#e8d86a', k: P, g: '#6aa08a'}, ...pair(15, ['ggg', 'ykk', 'kky', 'ggg'])], fish: ['Fish', {w: W, k: P, b: '#5ab0d8'}, ...pair(14, ['www', 'wkw', 'wkw', 'www', '.b.'])],
    skulls: ['Little skulls', {w: '#ece7d8', k: P}, ...pair(14, ['www', 'kwk', 'www', 'w.w'])], cross: ['Stitched shut', {k: P, s: 'skin'}, ...pair(15, ['k.k', 'kkk', 'k.k'])], bleeding: ['Bleeding', {w: W, k: P, r: '#b3202c', R: '#7a1220'}, ...pair(15, ['www', 'rkw', 'wrw', '.r.', '.r.', '.R.'])], void: ['Void', {k: '#08070c', p: '#3a1f5a', P: '#7a3fc0'}, ...pair(13, ['.P.', 'PkP', 'pkp', 'pkp', 'PkP', '.P.'])], lava: ['Lava', {k: '#2a1414', r: '#d8341c', y: '#ffd24a'}, ...pair(14, ['krk', 'ryr', 'yyr', 'kry', '.r.', '.y.'])], glitch: ['Glitch', {c: '#3af0f0', m: '#ff3ab0', w: '#ffffff'}, [14, ['.cww....cww.', '..wwm..wwm..', '.cww...cww..', '...wwm..wwm.']], [14, ['..cww........', '...wwm.......', '..cww........', '...wwm.......']]],
    target: ['Target', {r: '#e03a30', w: W}, ...pair(14, ['rrr', 'rwr', 'wrw', 'rwr', 'rrr'])], battery: ['Low battery', {k: '#30343f', g: '#4a505e', r: '#ff3a2a'}, ...pair(15, ['kkk', 'rgk', 'rgk', 'kkk'])], radar: ['Radar', {k: '#0a2414', g: '#1f7a3a', G: '#7dff9a'}, ...pair(14, ['kgk', 'gGg', 'kGk', 'ggg', 'kgk'])], gears: ['Clockwork', {a: '#c8903a', b: '#7a5220', c: '#ffe0a0'}, ...pair(14, ['a.a', 'aca', '.b.', 'aca', 'a.a'])], triclops: ['Three in a row', {w: W, k: P, r: '#c23a4a'}, [15, ['.www.ww.www.', '.wkw.rk.wkw.', '.www.ww.www.']], [15, ['www.w........', 'kww.k........', 'www.w........']]], many: ['Too many', {w: W, k: P, y: '#ffe667'}, [10, ['....ww......', '....wk..ww..', '.ww.....kw..', '.kw.........', '......ww....', '..www.wk.ww.', '..wkw....wk.', '..www.ww....', '......kw....']], [10, ['.ww..........', '.kw..ww......', '.....kw......', '..ww.........', '..kw.........', 'ww...ww......', 'kw...kw......', '...ww........', '...kw........']]],
  }, BROWS = {
    none: ['None'],
    stern: ['Stern', {k: K}, [14, ['............', '..kk....kk..', '............']], [14, ['.............', '..kkk........']]],
    angry: ['Angry', {k: K}, [14, ['..k......k..', '..kkk..kkk..']], [14, ['....kk.......', '.kkk.........']]],
    worried: ['Worried', {k: K}, [14, ['...kk..kk...', '..k......k..']], [14, ['..kk.........', '....k........']]],
    raised: ['One up', {k: K}, [13, ['.......kkk..', '............', '..kkk.......']], [13, ['..kkk........']], [15, ['..kkk........']]],
    thick: ['Thick', H, [13, ['..bbb..bbb..', '.bbB....Bbb.']], [13, ['..bbbb.......', '.bb..b.......']]],
    long: ['One long one', H, [14, ['..bbbbbbbb..', '.bb......bb.']], [14, ['.bbbbb.......', '.....b.......']]],
  }, PAINT = {                                         // (no facial hair of any kind: the user's wish)
    none: ['None'],
    freckles: ['Freckles', {s: 'dot'}, [17, ['.s........s.', '...s....s...']], [17, ['....s........', '..s..........']]],
    stripes: ['Under the eyes', {k: K, r: '#a3322c'}, [17, ['.k........k.', '.rrr....rrr.', '..kk....kk..']], [17, ['.....k.......', '.krrrr.......', '..kkk........']]],
    band: ['Band', {r: '#b5382e', R: '#8a2622'}, [14, ['rrrrrrrrrrrr', 'rrrrrrrrrrrr', 'rrr.rrrr.rrr', 'RRR.RRRR.RRR']], [14, ['.rrrrrrrrr...', 'rrrrrrrrrr...', 'rrr.rrrrrr...', 'RRR.RRRRRR...']]],
    tears: ['Down the eyes', {w: '#efe7d2'}, [10, ['...w....w...', '...w....w...', '...w....w...', '...w....w...', '...w....w...', '...w....w...', '............', '............', '...w....w...', '...w....w...']], [10, ['....w........', '...w.........', '...w.........', '...w.........', '...w.........', '...w.........', '.............', '.............', '...w.........', '...w.........']]],
    half: ['Half and half', {w: '#ece7d8', W: '#cfc8b4'}, [8, ['......wwww..', '......wwwww.', '......wwwwww', '......wwwwww', '......wwwwww', '......wwwwww', '......wwwwww', '......wwwwww', '......ww.www', '......ww.www', '......wwwwww', '......WWWWW.']], [8, ['...wwwww.....', '..wwwwwww....', '.wwwwwwwww...', '.wwwwwwwww...', '.wwwwwwwww...', '.wwwwwwwww...', '.wwwwwwwww...', '.wwwwwwwww...', 'www.wwwww....', '.ww.wwwww....', '.wwwwwww.....', '..WWWWWW.....']], null],
    tiki: ['Tiki paint', {w: '#f3ead0', o: '#e08a2c', t: '#2f9a8a'}, [10, ['.....oo.....', '....owwo....', '.....oo.....', '..w......w..', '..www..www..', '.t........t.', '............', '.tw......wt.', '..tw....wt..']], [10, ['.oo..........', '.wwo.........', '.oo..........', '.....w.......', '..www........', '.....t.......', '.............', '....wt.......', '...wt........']]],
    infected: ['Half a mask', {w: '#8c4a26', h: '#b9713a', d: '#5a2c1c', k: '#1c0d0c', y: '#ffe27a', o: '#ff8a24', t: '#e4d9b8', r: '#b4342c'}, [8, ['......dddd..', '.....dhhwwd.', '......hrwwwd', '.....dhwrwwd', '......wwrwwd', '.....ddddddd', '......dkkkdd', '.....dwkkkwd', '......wkyowd', '......wkoywd', '.....dtktktd', '......ktktk.']],
      [8, ['...dddddd....', '..hwwwwwwd...', '.hwrwwwwwd...', '.hwwrwwwwwd..', '.wwwrwwwwwd..', 'dddddddwwwd..', '.dkkkkdwwwd..', '.wkkkkwwwwd..', '.wkyokwwwwd..', '.wkoykwwwwd..', 'tktktktwwd...', '.ktktktwd....']], null, undefined, 'hidden'],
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
  const WORN = global.Acc ? [['hat', 'Headwear'], ['specs', 'Glasses'], ['ears', 'Ears'], ['neck', 'Neck'], ['arms', 'Arms']].map(([k, n]) => [k, n, global.Acc.LISTS[k]]) : [], PARTS = [['paint', 'Paint', PAINT], ['scar', 'Scars', SCARS], ['eyes', 'Eyes', EYES], ['brows', 'Brows', BROWS], ...WORN], WORNS = new Set(WORN.map(q => q[0]));
  const fair = q => { const o = {skin: q && SKINS[q.skin] ? q.skin : 'grey'}; for (const [k, , L] of PARTS) o[k] = q && Object.prototype.hasOwnProperty.call(L, q[k]) ? q[k] : 'none'; return o; }, plain = q => !q || q.skin === 'grey' && PARTS.every(([k]) => q[k] === 'none'), sig = q => [q.skin, ...PARTS.map(([k]) => q[k])].join(), bodies = new Map();
  /** which pixels of the plain pose are bare: the head, and the arms from the elbow down */
  const bare = (p, y) => p === 'h' || /[abnm]/.test(p || '') && y >= 25;
  function body(im, uv, ref, w, h, skin) {
    if (!SKINS[skin] || !SKINS[skin][1] || !uv || !ref) return im; const id = skin + (uv.w === w ? ':1' : ''); if (bodies.has(id)) return bodies.get(id); const c = document.createElement('canvas'); c.width = im.naturalWidth || im.width; c.height = im.naturalHeight || im.height; const g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(im, 0, 0);
    const I = g.getImageData(0, 0, c.width, c.height), d = I.data, T = new Map(), base = rgb(SKINS[skin][1]); for (let i = 0, px = 0; i < d.length; i += 4, px++) { if (d[i + 3] < 128) continue; const v = d[i + 1]; if (v < 60) continue; const row = Math.floor(px / c.width / h), x = uv.data[i], y = uv.data[i + 1]; if (uv.data[i + 3] < 128 || !bare(ref[row][y * w + x], y)) continue; if (SKINS[skin][2] && !GONE(row, x)) continue; const k = LIGHT(v); let t = T.get(k); if (!t) T.set(k, t = tone(base, k)); d[i] = t[0]; d[i + 1] = t[1]; d[i + 2] = t[2]; }
    g.putImageData(I, 0, 0); bodies.set(id, c); return c;
  }
  const mixed = new Map(), hex = t => '#' + t.map(v => cl(v).toString(16).padStart(2, '0')).join(''), toward = (t, u, k) => t.map((v, i) => v + (u[i] - v) * k);
  /** the colours that go by the skin they are on */
  function mix(skin) {
    let M = mixed.get(skin); if (M) return M; const s = skinOf(skin), sum = s[0] + s[1] + s[2], deep = sum < 300, flesh = [176, 58, 62];
    M = {ink: deep ? '#e4e1d6' : '#17161c', white: sum > 640 ? '#c3cde0' : '#f4f2ea', skin: hex(s), dark: hex(tone(s, 0.62)), dot: hex(tone(s, 0.66).map((v, i) => i ? v : v + 26)), hair: deep ? '#17110e' : '#3d2b20', hair2: deep ? '#2a1f18' : '#553c2b',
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
  /** what there is to choose from (some things only turn up on certain enemies) */
  const shown = O => Object.keys(O).filter(k => !O[k].includes('hidden'));
  /** somebody the infection has half of */
  const infected = R => fair({skin: 'half', scar: R() < 0.5 ? ['claws', 'stitches', 'nicks'][(R() * 3) | 0] : 'none', eyes: 'none', brows: 'none', paint: 'infected', hat: 'sprout', neck: 'growth', arms: 'vines'});
  const HARD = {...EYES}; for (const k of ['hearts', 'stars', 'rainbow', 'coins', 'googly', 'happy', 'shut', 'teary', 'out', 'wink', 'bigblue', 'biggreen', 'bigrose', 'bigamber', 'code', 'lashes']) delete HARD[k];          // (nobody is frightened of those)
  /** somebody made up at random (enemies): always grey, seldom with everything. R: random numbers */
  function chance(R, gear = {}) {
    const dear = O => { const q = PARTS.find(p => p[2] === O || O === HARD && p[0] === 'eyes' || p[2].cap && O.cap); return k => !(q && global.Unlocks && global.Unlocks.price(q[0], k)); }, pick = (O, p) => { const K = shown(O).filter(k => k !== 'none').filter(dear(O)); return R() < p ? K[(R() * K.length) | 0] : 'none'; }, o = {skin: 'grey', scar: pick(SCARS, 0.4), eyes: pick(HARD, 0.38), brows: pick(BROWS, 0.5), paint: pick(PAINT, 0.12)};
    if (global.Acc) { const A = global.Acc.LISTS, tough = {...A.hat}; for (const k of ['bunny', 'unicorn', 'party', 'halo', 'propeller', 'santa', 'cone', 'mushroom', 'antenna', 'witch', 'chef', 'crown', 'bow', 'cat']) delete tough[k]; o.hat = pick(tough, 0.4); o.specs = gear.face ? 'none' : pick(A.specs, 0.12); o.ears = pick(A.ears, 0.16); o.neck = pick(A.neck, 0.28); o.arms = pick(A.arms, 0.34); } return fair(o);
  }
  /** for a player who lets the dice choose: any colour, anything there is, but not everything at once. R: random numbers */
  function dice(R) {
    const pick = (O, p) => { const K = shown(O).filter(k => k !== 'none'); return R() < p ? K[(R() * K.length) | 0] : 'none'; }, P = {eyes: 0.85, brows: 0.35, paint: 0.25, scar: 0.25, hat: 0.6, specs: 0.25, ears: 0.25, neck: 0.4, arms: 0.4}, S = shown(SKINS), o = {skin: S[(R() * S.length) | 0]};
    for (const [k, , O] of PARTS) { o[k] = pick(O, P[k] || 0.3); for (let n = 0; n < 40 && global.Unlocks && !global.Unlocks.has(k, o[k]); n++) o[k] = pick(O, 1); if (global.Unlocks && !global.Unlocks.has(k, o[k])) o[k] = 'none'; } return o;
  }
  global.Looks = {worn, chance, dice, infected, WORN: [...WORNS], SKINS: shown(SKINS).map(k => [k, SKINS[k][0], SKINS[k][1] || '#9ea1a6']), PARTS: PARTS.map(([k, n, O]) => [k, n, shown(O).map(q => [q, O[q][0]])]), fair, plain, sig, body, face};
})(typeof window !== 'undefined' ? window : globalThis);
