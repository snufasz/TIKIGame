/*
 * optics.js — what you wear on your face: how each thing looks on a head, and how the world looks through it.
 * Night vision, heat vision, distance goggles and the digital visor each have a picture of their own: the finished frame (ground,
 * light, sprites, fire) goes through one fragment shader, at the game's own pixels. Masks and glasses only lay something over it.
 *
 *   const O = Optics.create(screenEl, beforeEl);
 *   O.frame(mode, {gain, fog, t}, paint(g, heat))     mode: '' (nothing: costs nothing) | 'night' | 'heat' | 'far' | 'digital' | 'gas' | 'weld' | 'shades' | 'swim'
 *   Optics.overlay(key, uv, w, h, cols) -> canvas      the thing on every frame of the survivor's sheet (uv: which pixel of the plain pose each pixel is)
 */
(function (global) {
  'use strict';
  let W = 482, H = 272, all = []; const MODES = {night: 1, heat: 2, far: 3, digital: 4, gas: 5, weld: 6, shades: 7, swim: 8}, WHOLE = {night: 1, heat: 1, far: 1, digital: 1};
  const FS = `
precision mediump float;
uniform sampler2D u_s, u_m; uniform vec2 u_r; uniform float u_t, u_gain, u_fog; uniform int u_mode;
float hash(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float bay(vec2 a){ a = floor(a); return fract(a.x * 0.5 + a.y * a.y * 0.75); }
float lum(vec3 c){ return dot(c, vec3(0.30, 0.59, 0.11)); }
vec3 at(vec2 px){ return texture2D(u_s, (px + 0.5) / u_r).rgb; }
void main(){
  vec2 px = vec2(floor(gl_FragCoord.x), u_r.y - 1.0 - floor(gl_FragCoord.y)), uv = (px + 0.5) / u_r, q = (uv - 0.5) * vec2(u_r.x / u_r.y, 1.0);
  float d2 = bay(px * 0.5) * 0.25 + bay(px); vec4 o = vec4(0.0);
  if (u_mode == 1) {                                                        // night vision: every scrap of light, green, noisy; lamps burn out
    vec3 c = at(px); float l = lum(c) * u_gain, glow = 0.0;
    for (int k = 0; k < 8; k++) { float a = float(k) * 0.785; vec2 v = vec2(cos(a), sin(a)); glow += max(0.0, lum(at(px + floor(v * 3.0))) - 0.72) + 0.7 * max(0.0, lum(at(px + floor(v * 7.0))) - 0.72); }
    l = pow(clamp(l, 0.0, 1.6), 0.82) + glow * 0.16 * u_gain;
    float n = hash(px + floor(u_t * 24.0) * 7.13) - 0.5; l += n * (0.16 + 0.12 * (1.0 - min(1.0, l))); l *= 0.95 + 0.05 * sin(px.y * 1.6 + u_t * 9.0);
    vec3 g = mix(vec3(0.01, 0.055, 0.02), vec3(0.42, 0.96, 0.38), clamp(l, 0.0, 1.0)); g += vec3(0.55, 0.05, 0.5) * clamp(l - 1.0, 0.0, 1.0);
    float e = min(length((q - vec2(-0.30, 0.0)) * vec2(0.92, 1.0)), length((q - vec2(0.30, 0.0)) * vec2(0.92, 1.0)));
    float rim = smoothstep(0.545, 0.47, e + (d2 - 0.5) * 0.012); g *= 0.35 + 0.65 * smoothstep(0.56, 0.24, e); gl_FragColor = vec4(g * rim, 1.0); return;
  }
  if (u_mode == 2) {                                                        // heat: a cold purple world, whatever is warm lies over it, through smoke and dark alike
    vec3 c = at(px); float l = lum(c); vec4 m = texture2D(u_m, uv); float near = 0.0;
    for (int k = 0; k < 8; k++) { float a = float(k) * 0.785; vec2 v = vec2(cos(a), sin(a)); near += texture2D(u_m, uv + v * 3.0 / u_r).a + 0.6 * texture2D(u_m, uv + v * 6.0 / u_r).a; }
    float st = floor(l * 9.0 + d2 * 0.9) / 9.0; vec3 g = mix(vec3(0.035, 0.02, 0.11), vec3(0.20, 0.13, 0.46), st); g = mix(g, vec3(0.24, 0.30, 0.62), smoothstep(0.55, 1.0, st) * 0.6);
    float fire = smoothstep(0.75, 1.0, c.r) * smoothstep(0.45, 0.75, c.g) * smoothstep(0.62, 0.3, c.b); g = mix(g, vec3(1.0, 0.86, 0.45), fire * 0.9);
    g += vec3(0.62, 0.16, 0.14) * near / 12.8 * (1.0 - m.a); g = mix(g, m.a > 0.01 ? m.rgb / m.a : g, m.a); g += (hash(px + floor(u_t * 15.0) * 3.7) - 0.5) * 0.055;
    vec2 b = abs(uv - 0.5) * 2.0; float rim = smoothstep(1.0, 0.93, max(b.x, b.y)) * smoothstep(1.62, 1.50, b.x + b.y); if (mod(px.y - floor(u_t * 40.0), 68.0) < 1.0) g *= 1.25; gl_FragColor = vec4(g * rim, 1.0); return;
  }
  if (u_mode == 3) {                                                        // distance goggles: sharp in the middle, colours coming apart at the edge of the glass
    float e = min(length(q - vec2(-0.32, 0.0)), length(q - vec2(0.32, 0.0))), s = smoothstep(0.30, 0.52, e) * 3.0; vec2 v = normalize(q + 0.0001) * s;
    vec3 g = vec3(at(px + floor(v + 0.5)).r, at(px).g, at(px - floor(v + 0.5)).b); g = mix(g, vec3(lum(g)) * vec3(1.05, 1.0, 0.86), 0.18); g = (g - 0.5) * 1.12 + 0.52;
    float rim = smoothstep(0.545, 0.515, e + (d2 - 0.5) * 0.01); gl_FragColor = vec4(g * rim * (0.72 + 0.28 * smoothstep(0.52, 0.36, e)), 1.0); return;
  }
  if (u_mode == 4) {                                                        // the digital visor: the world redrawn in five blues with its edges picked out
    float l = lum(at(px)), gx = lum(at(px + vec2(1, 0))) - lum(at(px - vec2(1, 0))), gy = lum(at(px + vec2(0, 1))) - lum(at(px - vec2(0, 1))), ed = smoothstep(0.16, 0.42, abs(gx) + abs(gy));
    float st = floor(pow(clamp(l * u_gain, 0.0, 1.0), 0.8) * 5.0 + d2 * 0.8) / 5.0; vec3 g = mix(vec3(0.01, 0.045, 0.075), vec3(0.10, 0.50, 0.60), st); g = mix(g, vec3(0.42, 0.95, 1.0), ed * 0.62);
    float row = floor(px.y / 6.0), gl = step(0.992, hash(vec2(row, floor(u_t * 11.0)))); if (gl > 0.5) g = g.gbr; g *= mod(px.y, 3.0) < 1.0 ? 0.80 : 1.0; g *= 0.94 + 0.10 * step(mod(px.y + u_t * 46.0, 272.0), 14.0);
    vec4 m = texture2D(u_m, uv); g = mix(g, m.a > 0.01 ? m.rgb / m.a : g, m.a); vec2 b = abs(uv - 0.5) * 2.0; g *= smoothstep(1.0, 0.985, max(b.x, b.y)); gl_FragColor = vec4(g, 1.0); return;
  }
  if (u_mode == 5) {                                                        // gas mask: two round eyepieces, breath on the glass
    float e = min(length((q - vec2(-0.40, 0.02)) * vec2(0.80, 1.0)), length((q - vec2(0.40, 0.02)) * vec2(0.80, 1.0))), in_ = smoothstep(0.53, 0.505, e + (d2 - 0.5) * 0.014);
    float n = vn(q * 5.0 + vec2(0.0, -u_t * 0.05)) * 0.6 + vn(q * 13.0) * 0.4, fog = clamp(smoothstep(0.62 - 0.55 * u_fog, 1.05 - 0.35 * u_fog, uv.y + (n - 0.5) * 0.35 + (e - 0.3) * 0.5) * u_fog, 0.0, 0.85);
    fog = floor(fog * 9.0 + d2 * 0.9) / 9.0; vec3 g = vec3(0.80, 0.86, 0.84) * fog; float a = fog; float edge = smoothstep(0.34, 0.52, e); g *= 1.0 - edge * 0.5; a = a + (1.0 - a) * edge * 0.45;
    vec3 rub = vec3(0.055, 0.062, 0.050) + 0.03 * smoothstep(0.50, 0.545, e) * smoothstep(0.60, 0.55, e); gl_FragColor = vec4(mix(rub, g, in_), mix(1.0, a, in_)); return;
  }
  if (u_mode == 6) {                                                        // welding mask: a slot of dark green glass
    vec2 b = abs(q - vec2(0.0, -0.03)); float in_ = step(b.x, 0.74) * step(b.y, 0.31), fr = step(b.x, 0.765) * step(b.y, 0.335); vec3 g = mix(vec3(0.035, 0.038, 0.045), vec3(0.10, 0.11, 0.125), fr);
    float a = 0.52 + 0.10 * smoothstep(0.1, 0.31, b.y); gl_FragColor = in_ > 0.5 ? vec4(vec3(0.015, 0.075, 0.035), a) : vec4(g, 0.985); return;
  }
  if (u_mode == 7) { float e = smoothstep(0.62, 1.05, length((uv - 0.5) * vec2(1.7, 2.0))), a = 0.20 + 0.30 * e + 0.18 * smoothstep(0.16, 0.0, uv.y); gl_FragColor = vec4(vec3(0.05, 0.035, 0.07) * a, a); return; }
  if (u_mode == 8) { float e = min(length((q - vec2(-0.42, 0.0)) * vec2(0.78, 0.98)), length((q - vec2(0.42, 0.0)) * vec2(0.78, 0.98))), r = smoothstep(0.50, 0.545, e + (d2 - 0.5) * 0.012); gl_FragColor = mix(vec4(vec3(0.10, 0.30, 0.46) * 0.13, 0.13), vec4(0.07, 0.20, 0.36, 1.0) * 0.93, r); return; }
  gl_FragColor = o;
}`;
  // without WebGL: the browser's own filters, and a plain rim
  const PLAIN = {night: ['grayscale(1) brightness(1.7) contrast(1.1) sepia(1) hue-rotate(62deg) saturate(4.5)', 'radial-gradient(ellipse 52% 62% at 50% 50%,transparent 70%,#010501 100%)'], heat: ['grayscale(1) brightness(.6) sepia(1) hue-rotate(205deg) saturate(5)', 'none'],
    far: ['contrast(1.1)', 'radial-gradient(ellipse 56% 62% at 50% 50%,transparent 80%,#000 100%)'], digital: ['grayscale(1) contrast(1.5) sepia(1) hue-rotate(145deg) saturate(4)', 'repeating-linear-gradient(0deg,rgba(0,0,0,.2) 0 2px,transparent 2px 6px)'],
    gas: ['', 'radial-gradient(ellipse 54% 62% at 50% 50%,transparent 82%,#0e100d 100%)'], weld: ['', 'linear-gradient(#0a0b0d 0 20%,rgba(4,20,9,.55) 20% 74%,#0a0b0d 74%)'], shades: ['', 'rgba(12,8,18,.26)'], swim: ['', 'radial-gradient(ellipse 60% 64% at 50% 50%,rgba(26,78,118,.13) 80%,#12345c 100%)']};
  function makeGL(cv) {
    const g = cv.getContext('webgl', {alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance'}); if (!g || !g.createShader) return null;
    const sh = (t, src) => { const s = g.createShader(t); g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s)); return s; }, P = g.createProgram();
    g.attachShader(P, sh(g.VERTEX_SHADER, 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }')); g.attachShader(P, sh(g.FRAGMENT_SHADER, FS)); g.linkProgram(P); if (!g.getProgramParameter(P, g.LINK_STATUS)) throw new Error('link'); g.useProgram(P);
    const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); const loc = g.getAttribLocation(P, 'p'); g.enableVertexAttribArray(loc); g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);
    const U = {}; for (const n of ['s', 'm', 'r', 't', 'gain', 'fog', 'mode']) U[n] = g.getUniformLocation(P, 'u_' + n);
    const tex = k => { const t = g.createTexture(); g.activeTexture(g.TEXTURE0 + k); g.bindTexture(g.TEXTURE_2D, t); for (const [a, v] of [[g.TEXTURE_MIN_FILTER, g.NEAREST], [g.TEXTURE_MAG_FILTER, g.NEAREST], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, a, v); return t; };
    tex(0); tex(1); g.uniform1i(U.s, 0); g.uniform1i(U.m, 1); return {g, U};
  }
  function create(screen, before) {
    const cv = document.createElement('canvas'), css = document.createElement('div'), mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }; cv.width = W; cv.height = H; cv.className = 'optic'; cv.hidden = true; css.className = 'optic-css'; css.hidden = true; before.before(cv); before.before(css);
    let gl = null, err = '', scene = null, sg = null, mask = null, mg = null, was = ''; try { gl = makeGL(cv); } catch (e) { err = String(e && e.message || e); gl = null; } cv.addEventListener('webglcontextlost', e => { e.preventDefault(); gl = null; });
    all.push(() => { cv.width = W; cv.height = H; scene = null; }); return {el: cv, get webgl() { return !!gl; }, get error() { return err; }, get mode() { return was; },
      /** one frame. paint(g, mask) puts the finished picture on g, and whatever is to stand out on mask (null when it isn't wanted) */
      frame(mode, o, paint) {
        if (mode !== was) { was = mode; cv.hidden = !mode || !gl; css.hidden = !mode || !!gl; if (mode && !gl) { const [f, b] = PLAIN[mode]; css.style.backdropFilter = css.style.webkitBackdropFilter = f; css.style.background = b; } } if (!mode || !gl) return;
        const {g, U} = gl; if (WHOLE[mode]) {
          if (!scene) { scene = mk(); sg = scene.getContext('2d'); mask = mk(); mg = mask.getContext('2d'); } const m = mode === 'heat' || mode === 'digital'; if (m) mg.clearRect(0, 0, W, H); paint(sg, m ? mg : null);
          g.activeTexture(g.TEXTURE0); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, scene); if (m) { g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.activeTexture(g.TEXTURE1); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, mask); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); }
        }
        g.viewport(0, 0, W, H); g.uniform2f(U.r, W, H); g.uniform1f(U.t, (o.t || 0) % 97); g.uniform1f(U.gain, o.gain || 1); g.uniform1f(U.fog, o.fog || 0); g.uniform1i(U.mode, MODES[mode]); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.drawArrays(g.TRIANGLES, 0, 3);
      }};
  }

  // ---------------------------------------------------------------- on a head. Rows of the plain pose, from (x, y): f front, l from the side facing left, b back. r: facing right, for what isn't the same on both sides (drawn as if facing left too; null: nothing there)
  const ART = {
    nightvision: {pal: {s: '#3d4434', o: '#565e46', d: '#363c2c', G: '#a8ffb0', g: '#3fc25c'}, f: [13, ['ssssssssssss', '.oooo..oooo.', '.oGGo..oGGo.', '.dGgd..dGgd.', '.dddd..dddd.']], l: [13, ['.sssssssssss.', 'ooooos.......', 'Gooo.........', 'gddd.........', 'ddd..........']], b: [13, ['ssssssssssss']]},
    heatvision: {pal: {s: '#2b2e35', o: '#565c66', d: '#3a3f48', G: '#ffb03a', g: '#d8472a'}, f: [13, ['ssssssssssss', '.oooooooooo.', '.dGGggggggd.', '.dggggggggd.', '.dddddddddd.']], l: [13, ['.sssssssssss.', 'oooooo.......', 'Gddddd.......', 'gddddd.......', 'dddddd.......']], b: [13, ['ssssssssssss']]},
    farsight: {pal: {s: '#5a3a24', o: '#a87a44', d: '#7a5530', G: '#d2f2ff', g: '#5aa8cc'}, f: [13, ['ssssssssssss', '.oooo..oooo.', 'odGGdoodGGdo', '.dGgd..dGgd.', '.dddd..dddd.']], l: [13, ['.sssssssssss.', 'ooooos.......', 'Gdddd........', 'gdddd........', 'dddd.........']], b: [13, ['ssssssssssss']]},
    digivisor: {pal: {s: '#23262d', k: '#30343d', C: '#b8fbff', c: '#2fb7c9', r: '#ff5a4a'}, f: [14, ['kkkkkkkkkkkr', 'kcCcccccCcck', 'kkcccccccckk']], l: [14, ['kkkkkkssssss.', 'cCckkr.......', 'cckk.........']], r: [14, ['kkkkkkssssss.', 'cCckkk.......', 'cckk.........']], b: [14, ['ssssssssssss']]},
    gasmask: {pal: {s: '#2f332a', m: '#4f5844', L: '#c9ddd2', l: '#7f988c', f: '#7c8478', F: '#a9b1a4'}, f: [12, ['..mmmmmmmm..', '.mmmmmmmmmm.', 'mmLLmmmmLLmm', 'mmLlmmmmLlmm', 'mmmmmffmmmmm', '.mmmfFFfmmm.', '..mmfFFfmm..']], l: [12, ['..mmmmm......', '..mmmmmssss..', '.mLLmmmssss..', '.mLlmmm......', 'mffmmmssss...', 'fFfmmm.......', '.ffmm........']], b: [13, ['ssssssssssss', '............', '............', 'ssssssssssss']]},
    surgmask: {pal: {w: '#8fc0cc', W: '#b9e0e8', s: '#dfe9e8'}, f: [16, ['wwwwwwwwwwww', 'wWWWWWWWWWWw', '.wwwwwwwwww.']], l: [16, ['wwwwwwsssss..', '.WWWWW.......', '.wwww........']], b: [15, ['..ssssssss..']]},
    bandana: {pal: {r: '#b23a33', R: '#7e231f', w: '#f0e6d2'}, f: [15, ['rrrrrrrrrrrr', 'rwrrrwrrrwrr', 'RrrwrrrwrrrR', '.RrrrrrrrrR.']], l: [15, ['.rrrrrrrrrrr.', 'rwrrrwrrrrRR.', '.rrwrrrR.....', '.Rrrrr.......']], b: [15, ['rrrrrrrrrrrr', '....RrrR....', '....r..r....']]},
    balaclava: {fill: ['#33363e', '#23262d', '#4a4e58'], hole: {f: [[12, 15, 19, 16]], l: [[9, 15, 14, 16]]}},
    skullmask: {pal: {w: '#e2ddcc', W: '#bdb6a0', B: '#1b1a1f', s: '#2b2a2e'}, f: [11, ['...wwwwww...', '..wwwwwwww..', '.wwwwwwwwww.', 'wwBBwwwwBBww', 'wwBBwwwwBBww', 'WwwwwBBwwwwW', '.WwwwwwwwwW.', '..BwBwBwBw..']], l: [11, ['...www.......', '..wwwww......', '.wwwwwwssss..', '.wBBwwwssss..', '.wBBwww......', 'wwwwwww......', '.wwwww.......', '.BwBww.......']], b: [13, ['ssssssssssss']]},
    weldmask: {pal: {g: '#6a727c', G: '#8b949e', d: '#454b53', k: '#1a1c20', l: '#2f7a4c', s: '#33363c'}, f: [10, ['.GGGGGGGGGG.', 'GGGGGGGGGGGG', 'gggggggggggg', 'gkkkkkkkkkkg', 'gkllllllllkg', 'gkkkkkkkkkkg', 'gggggggggggg', 'gddddddddddg', '.dddddddddd.']], l: [10, ['..GGGGG......', '.GGGGGGssss..', '.ggggggssss..', 'kkkkggg......', 'llkkggg......', 'kkkkggg......', 'ggggggg......', '.dddddd......', '.ddddd.......']], b: [12, ['ssssssssssss', 'ssssssssssss']]},
    sunglasses: {pal: {k: '#17181d', K: '#5a5f78'}, f: [14, ['kkkkkkkkkkkk', '.kKkk..kKkk.', '.kkkk..kkkk.']], l: [14, ['kkkkkkkkkk...', 'kKkk.........', 'kkk..........']], b: null},
    swimgoggles: {pal: {b: '#3a74b8', B: '#2b558c', L: '#dff6ff', l: '#8fd0e8'}, f: [14, ['BBBBBBBBBBBB', '.bLlb..bLlb.', '.bllb..bllb.', '..bb....bb..']], l: [14, ['BBBBBBBBBBBB.', 'bLlb.........', 'bllb.........', '.bb..........']], b: [14, ['BBBBBBBBBBBB']]},
  };
  const cache = new Map();
  /** colour of pixel (x, y) of the plain pose, seen from view v (0 front, 1 left, 2 right, 3 back), or null */
  function colour(key, v, x, y) {
    const A = ART[key], side = v === 1 || v === 2; if (!A) return null; if (v === 2) x = 31 - x;
    if (A.fill) { if (y > 18) return null; for (const [a, b, c, d] of A.hole[side ? 'l' : v ? 'b' : 'f'] || []) if (x >= a && x <= c && y >= b && y <= d) return null; return y === 18 || side && x > 18 || !side && x > 19 ? A.fill[1] : y < 11 && x < 15 ? A.fill[2] : A.fill[0]; }
    const R = v === 2 && A.r !== undefined ? A.r : side ? A.l : v ? A.b : A.f; if (!R) return null; const row = R[1][y - R[0]], c = row && row[x - (side ? 9 : 10)]; return c && c !== '.' ? A.pal[c] : null;
  }
  /** how far the head has moved in each frame from where it is in the plain pose: [dx, dy], or null where it can't be told. Worked out once: every pixel
   *  that came from the head says where it was, and most of them agree */
  const movedOf = new Map();
  function heads(uv, w, h, ref) {
    if (movedOf.has(uv.w)) return movedOf.get(uv.w); const cols = Math.floor(uv.w / w), moved = []; movedOf.set(uv.w, moved);
    for (let v = 0; v < 4; v++) for (let c = 0; c < cols; c++) {
      const V = new Map(); let best = null, bn = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((v * h + y) * uv.w + c * w + x) * 4; if (uv.data[i + 3] < 128) continue; const u = uv.data[i], q = uv.data[i + 1]; if (q > 18 || ref[v][q * w + u] !== 'h') continue; const k = (y - q) * 100 + (x - u), n = (V.get(k) || 0) + 1; V.set(k, n); if (n > bn) { bn = n; best = [x - u, y - q]; } }
      moved.push(bn > 12 ? best : null);
    }
    return moved;
  }
  function overlay(key, uv, w, h, ref) {
    if (!uv || !ART[key] || !ref) return null; const id = uv.w === w ? key + ':1' : key; if (cache.has(id)) { const c = cache.get(id); cache.delete(id); cache.set(id, c); return c; } const M = heads(uv, w, h, ref), W = uv.w, cols = Math.floor(W / w), c = document.createElement('canvas'); c.width = W; c.height = h * 4; const g = c.getContext('2d'), I = g.createImageData(W, h * 4), o32 = new Uint32Array(I.data.buffer), num = s => { const v = parseInt(s.slice(1), 16); return (255 << 24 | (v & 255) << 16 | v & 0xff00 | v >> 16 & 255) >>> 0; };
    for (let v = 0; v < 4; v++) { const L = []; for (let y = 7; y < 20; y++) for (let x = 7; x < 25; x++) if (ref[v][y * w + x] === 'h' || !ART[key].fill && !ART[key].on) { const s = colour(key, v, x, y); if (s) L.push([x, y, num(s)]); } for (let k = 0; k < cols; k++) { const o = M[v * cols + k]; if (!o) continue; for (const [x, y, s] of L) { const X = x + o[0], Y = y + o[1]; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; o32[(v * h + Y) * W + k * w + X] = s; } } }
    g.putImageData(I, 0, 0); cache.set(id, c); if (uv.w > w) { let n = 0; for (const [, q] of cache) if (q.width > w) n++; if (n > 20) for (const [k, q] of cache) if (q.width > w) { cache.delete(k); break; } } return c;
  }
  global.Optics = {create, overlay, heads, ART, MODES, WHOLE, /** as big as the picture */ size(w, h) { if (w === W && h === H) return; W = w; H = h; for (const f of all) f(); }};
})(typeof window !== 'undefined' ? window : globalThis);
