/*
 * senses.js — how bad you feel, on the screen. A small fragment shader draws a chunky, dithered shade over the game
 * (under the inventory and HUD): blood closing in when you're badly hurt, dark blots drifting over your sight after a
 * blow to the head, a grey faintness when you starve, a bleached, rippling glare when you're parched. The picture
 * underneath loses its colour and goes soft at the edges with it. Costs nothing when you're fine (it's switched off).
 *
 *   const s = Senses.create(screenEl, beforeEl);
 *   s.update(dt, {low, hungry, dry, conc, dead (0..1 each), beat: heartbeats a minute}, paint(g): draws the finished picture, or null, frameEl)
 *   s.shock(k, angle)     a blast went off near you: everything blurs and doubles, dirt is thrown in your face
 *   s.flash(k, x, y)      blinded: white, then the glare burnt into your eyes at (x, y) (0..1 of the screen), fading
 *   s.cold(secs)          out cold: black, with your sight coming back in the last second
 *   s.hurt(k, angle)      you were just hit: a red flash, stronger on the side it came from
 */
(function (global) {
  'use strict';
  let W = 480, H = 270, all = [];
  const FS = `
precision mediump float;
uniform vec2 u_res; uniform float u_t, u_low, u_hun, u_dry, u_conc, u_dead, u_beat, u_hurt, u_lid, u_fev, u_spo; uniform vec2 u_dir;
float hash(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.0, w = 0.55; for (int k = 0; k < 4; k++) { a += vn(p) * w; p = p * 2.03 + 17.1; w *= 0.5; } return a; }
float bay(vec2 a){ a = floor(a); return fract(a.x * 0.5 + a.y * a.y * 0.75); }
void over(inout vec4 c, vec3 col, float a){ a = clamp(a, 0.0, 1.0); c.rgb = col * a + c.rgb * (1.0 - a); c.a = a + c.a * (1.0 - a); }
void main(){
  vec2 px = floor(gl_FragCoord.xy), uv = px / u_res, q = (uv - 0.5) * vec2(u_res.x / u_res.y, 1.0);
  float r = length((uv - 0.5) * vec2(1.06, 1.22)) * 1.98, rc = r * 0.74;   // r: 0 in the middle, 1.05-1.2 at the sides, 1.6 in the corners
  float n = fbm(q * 3.2 + vec2(u_t * 0.05, -u_t * 0.03));
  vec4 c = vec4(0.0);
  // parched: no dark edges at all: glaring sun. Bleached, hot air rippling up over everything, brightest at the top
  if (u_dry > 0.004) {
    float x = q.x * 7.0 + sin(uv.y * 11.0 + u_t * 1.6) * 0.9 + n * 2.0;
    float rip = pow(0.5 + 0.5 * sin(uv.y * 30.0 + sin(x) * 1.7 - u_t * 3.2), 3.0);
    float glare = smoothstep(0.35, 1.15, uv.y + (n - 0.5) * 0.35);
    over(c, vec3(1.0, 0.83, 0.50), (glare * 0.42 + rip * 0.17 + 0.06) * u_dry);
    over(c, vec3(1.0, 0.97, 0.86), smoothstep(0.75, 0.0, length(q - vec2(0.55, 0.55))) * (0.62 + 0.1 * sin(u_t * 1.1)) * u_dry);
  }
  // starving: the light goes grey and thin, dimming in slow swells, with specks swimming in it
  if (u_hun > 0.004) {
    float swell = 0.5 + 0.5 * sin(u_t * 0.9 + n * 3.0);
    float e = smoothstep(0.9 - 0.45 * u_hun, 1.6, r + (n - 0.5) * 0.3);
    over(c, vec3(0.13, 0.12, 0.15), (e * 0.62 + 0.10 * swell) * u_hun);
    vec2 g = q * 17.0 + vec2(sin(u_t * 0.5) * 1.4, u_t * 0.35), id = floor(g); float h = hash(id);
    float sp = step(0.965, h) * smoothstep(0.34, 0.1, length(fract(g) - 0.5)) * (0.5 + 0.5 * sin(u_t * 2.0 + h * 90.0));
    over(c, vec3(0.86, 0.84, 0.80), sp * 0.5 * smoothstep(0.35, 0.9, u_hun));
  }
  // a head injury: a dark shade that swims over everything, thick at the edges, with holes you can still see through
  if (u_conc > 0.004) {
    float a = u_t * 0.13; vec2 m = q + vec2(sin(a * 2.1), cos(a * 1.7)) * 0.16;
    float b = fbm(m * 2.3 + fbm(m * 2.0 - a) * 1.5 + a);
    float blot = smoothstep(0.62 - 0.22 * u_conc, 0.86 - 0.16 * u_conc, b + (rc - 0.62) * 0.42);
    float ring = smoothstep(1.02 - 0.62 * u_conc, 1.42 - 0.34 * u_conc, rc + (b - 0.5) * 0.5);
    over(c, vec3(0.035, 0.02, 0.055), max(blot * 0.8, ring * 0.97) * smoothstep(0.0, 0.3, u_conc));
    float fr = smoothstep(0.05, 0.0, abs(blot - 0.5) - 0.02) * (1.0 - ring); over(c, vec3(0.35, 0.18, 0.42), fr * 0.28 * u_conc);
  }
  // fever: the air is thick and hot and won't stand still: flushed waves rolling through, everything beating a little
  if (u_fev > 0.004) {
    float w1 = sin(q.y * 9.0 + n * 6.0 + u_t * 1.3) * 0.5 + 0.5, w2 = sin(q.x * 7.0 - u_t * 0.9 + n * 8.0) * 0.5 + 0.5;
    over(c, vec3(0.80, 0.27, 0.12), (pow(w1 * w2, 2.0) * 0.34 + 0.05 + 0.06 * u_beat) * u_fev);
    over(c, vec3(0.45, 0.09, 0.06), smoothstep(1.25 - 0.55 * u_fev, 1.65, r + (n - 0.5) * 0.5) * 0.8 * u_fev);
  }
  // spores: threads creeping in from the edges, and motes drifting past your eyes
  if (u_spo > 0.004) {
    float th = abs(fbm(q * 4.2 + vec2(0.0, u_t * 0.02)) - 0.5), grow = smoothstep(1.35 - 0.75 * u_spo, 1.7, r + (n - 0.5) * 0.4);
    over(c, vec3(0.20, 0.13, 0.27), grow * 0.75 * u_spo); over(c, vec3(0.62, 0.52, 0.78), smoothstep(0.03, 0.006, th) * grow * 0.8);
    vec2 g = q * 11.0 + vec2(sin(u_t * 0.4 + q.y * 3.0) * 0.8, -u_t * 0.3), id = floor(g); float h = hash(id);
    over(c, mix(vec3(0.72, 0.60, 0.86), vec3(0.62, 0.72, 0.48), step(0.98, h)), step(0.955, h) * smoothstep(0.3, 0.12, length(fract(g) - 0.5 + (h - 0.97) * 4.0)) * 0.75 * smoothstep(0.0, 0.5, u_spo));
  }
  // badly hurt: blood at the edges, closing in with every heartbeat, veins standing out in it
  if (u_low > 0.004) {
    float e = smoothstep(1.24 - 0.62 * u_low - 0.07 * u_beat * u_low, 1.6 - 0.25 * u_low, r + (n - 0.5) * 0.34);
    over(c, mix(vec3(0.20, 0.01, 0.02), vec3(0.42, 0.03, 0.04), u_beat * 0.7), e * (0.45 + 0.5 * u_low));
    float v = abs(fbm(q * 5.5 + 3.0) - 0.48), vein = smoothstep(0.022, 0.004, v) * smoothstep(1.2 - 0.5 * u_low, 1.4, r);
    over(c, vec3(0.62, 0.07, 0.07), vein * (0.35 + 0.5 * u_beat) * smoothstep(0.25, 0.8, u_low));
  }
  // just hit
  if (u_hurt > 0.004) { float side = 0.55 + 0.75 * dot(normalize(q + 0.0001), u_dir); over(c, vec3(0.75, 0.06, 0.05), smoothstep(0.55, 1.35, r) * u_hurt * clamp(side, 0.12, 1.2)); }
  // eyelids
  if (u_lid > 0.004) { float y = abs(uv.y - 0.5) * 2.0 + (uv.x - 0.5) * (uv.x - 0.5) * 0.5; over(c, vec3(0.03, 0.015, 0.03), smoothstep(1.06 - u_lid * 1.12, 1.16 - u_lid * 1.12, y) * 0.97); }
  if (u_dead > 0.004) over(c, vec3(0.07, 0.01, 0.015), u_dead * (0.5 + 0.45 * smoothstep(0.2, 1.4, r)));
  // chunky: alpha in steps, dithered between them
  float d = bay(px * 0.5) * 0.25 + bay(px);
  float st = 12.0, a = floor(c.a * st + d) / st;
  gl_FragColor = c.a > 0.001 ? vec4(c.rgb / c.a * a, a) : vec4(0.0);
}`;
  const VS = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
  const NAMES = ['res', 't', 'low', 'hun', 'dry', 'conc', 'dead', 'beat', 'hurt', 'lid', 'fev', 'spo', 'dir'];

  function makeGL(cv) {
    const g = cv.getContext('webgl', {preserveDrawingBuffer: true, alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false});
    if (!g || !g.createShader) return null;
    const sh = (t, src) => { const s = g.createShader(t); g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s)); return s; };
    const P = g.createProgram(); g.attachShader(P, sh(g.VERTEX_SHADER, VS)); g.attachShader(P, sh(g.FRAGMENT_SHADER, FS)); g.linkProgram(P);
    if (!g.getProgramParameter(P, g.LINK_STATUS)) throw new Error('link');
    g.useProgram(P);
    const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    const loc = g.getAttribLocation(P, 'p'); g.enableVertexAttribArray(loc); g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);
    const U = {}; for (const n of NAMES) U[n] = g.getUniformLocation(P, 'u_' + n);
    return {g, U};
  }

  function create(screen, before) {
    const hide = (e, v) => { if (e.hidden !== v) e.hidden = v; };          // (even writing what's there already costs something, in every picture)
    const el = cls => { const d = document.createElement('div'); d.className = cls; d.hidden = true; before.before(d); return d; };
    const tone = el('sense-tone'), soft = el('sense-soft');
    const twin = document.createElement('canvas'); twin.className = 'sense-twin'; twin.width = W + 2; twin.height = H + 2; twin.hidden = true; before.before(twin);
    const cv = document.createElement('canvas'); cv.className = 'sense-shade'; cv.width = W; cv.height = H; cv.hidden = true; before.before(cv);
    // blasts: a blur over the whole picture, dirt on it, and being blinded
    const daze = el('sense-daze'), dirt = document.createElement('canvas'), white = el('sense-flash'), dim = el('sense-dim'), out = el('sense-cold'), cold = {t: 9, d: 0}; dirt.className = 'sense-shade'; dirt.width = W; dirt.height = H; dirt.hidden = true; before.before(dirt);
    const dg = dirt.getContext('2d'), blast = {k: 0, blur: '', dirtT: 0, drips: []}, blind = {k: 0, t: 9, hold: 0, x: 0.5, y: 0.5};
    const css = el('sense-css');                              // no WebGL: plain gradients instead
    const tg = twin.getContext('2d'); all.push(() => { twin.width = W + 2; twin.height = H + 2; cv.width = W; cv.height = H; dirt.width = W; dirt.height = H; blast.dirtT = 0; blast.drips.length = 0; shot = null; });
    let gl = null, err = '', shot = null, shotG = null;
    try { gl = makeGL(cv); } catch (e) { err = String(e && e.message || e); gl = null; }
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); gl = null; });
    const S = {low: 0, hungry: 0, dry: 0, conc: 0, dead: 0, fever: 0, spored: 0}, hit = {k: 0, x: 0, y: 0};
    let t = 0, ph = 0, lid = 0, lidT = 5, toneS = '', softS = '';
    const calm = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)');
    const api = {much: 1,
      whole: false, lite: false, scale: 4, look: null, shade: null, shadeVer: 0, dirt: null, dirtK: 0,          // (whole: the picture is drawn in one piece, glsprites.js; it does the colours, the blur and seeing double as it goes, instead of the browser going over the finished screen again)
      el: cv, get error() { return err; }, get webgl() { return !!gl; }, beat: 0, state: S,
      hurt(k, ang) { k *= api.much; hit.k = Math.min(0.9, Math.max(hit.k, k)); hit.x = Math.cos(ang); hit.y = -Math.sin(ang); },
      blink(s = 0.5) { if (!(s *= api.much)) return; lidT = Math.max(lidT, 4); api._lid = {t: 0, d: 0.3 + s * 0.6, k: Math.min(1, s)}; },
      /** how shaken you are right now, 0..1 */
      get shocked() { return blast.k; }, get blinded() { return blind.t < blind.hold ? blind.k : Math.max(0, blind.k * (1 - (blind.t - blind.hold) / 2.6)); },
      shock(k, ang) {
        k *= api.much;          /* (much: how much of all this the player wants to see: 1, half, 0. Being blinded, passing out and being dead stay as they are) */
        blast.k = Math.min(1, Math.max(blast.k, k)); if (k < 0.22 || api.clean) return;             // (clean: something over your eyes takes the dirt)
        // clods and grit, mostly from the side it came from, a few big smears
        if (blast.dirtT <= 0) { dg.clearRect(0, 0, W, H); blast.drips.length = 0; } blast.dirtT = Math.max(blast.dirtT, 2.6 + 3.4 * k); const R = Math.random, cols = ['#2a211a', '#3a2e22', '#1c1713', '#4a3b2b', '#5b4a35'];
        // one clod: a few lumps run together, flung outwards, with a lit upper edge
        const blob = (x, y, r) => {
          if (r < 1.2) { dg.fillStyle = cols[(R() * cols.length) | 0]; dg.fillRect(Math.round(x), Math.round(y), 1, 1); return; }
          const a = Math.atan2(y - H / 2, x - W / 2), L = []; for (let q = 0; q < 3 + r; q++) { const u = R(), o = (R() - 0.5) * r * 1.1; L.push([Math.cos(a) * u * r * 1.3 - Math.sin(a) * o, Math.sin(a) * u * r * 1.3 + Math.cos(a) * o, r * (0.72 - 0.42 * u)]); }
          const m = Math.ceil(r * 2.2), into = (i, j) => { let v = 9; for (const [p, q, w] of L) v = Math.min(v, Math.hypot(i - p, j - q) / w); return v; };
          for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) { const v = into(i, j); if (v > 1 + (R() - 0.5) * 0.18) continue; dg.fillStyle = into(i - 1, j - 1) > 1 ? cols[4] : v > 0.78 ? cols[2] : R() < 0.18 ? cols[3] : cols[R() < 0.6 ? 0 : 1]; dg.fillRect(Math.round(x + i), Math.round(y + j), 1, 1); }
        };
        for (let n = 0; n < 26 + 90 * k; n++) {
          const side = R() < 0.65, a = ang === undefined || !side ? R() * 6.283 : ang + (R() - 0.5) * 2, d = 0.5 + R() * 0.62, x = W / 2 + Math.cos(a) * d * W * 0.52, y = H / 2 + Math.sin(a) * d * H * 0.54, r = R() < 0.1 * k + 0.03 ? 4 + R() * 6 * k : R() < 0.4 ? 1.6 + R() * 1.6 : 0.8;
          blob(x, y, r); if (r > 4) { for (let q = 0; q < 6; q++) { const b = R() * 6.283; blob(x + Math.cos(b) * r * 1.7, y + Math.sin(b) * r * 1.7, 0.9); } if (blast.drips.length < 10) blast.drips.push([x + (R() - 0.5) * r, y + r * 0.6, 5 + R() * 9, R() * 0.8]); }
        }
      },
      flash(k, x = 0.5, y = 0.5) { if (calm && calm.matches) k *= 0.6; if (k < 0.03) return; blind.k = Math.max(k, api.blinded); blind.t = 0; blind.hold = 0.15 + 1.9 * k * k; blind.x = x; blind.y = y; },
      clearHead() { blast.k *= 0.15; blast.dirtT = Math.min(blast.dirtT, 0.5); blind.hold = Math.min(blind.hold, blind.t); blind.k *= 0.3; S.conc *= 0.5; },
      cold(secs) { cold.t = 0; cold.d = secs; },
      reset() { cold.t = 9; cold.d = 0; for (const k in S) S[k] = 0; blast.k = blast.dirtT = 0; blind.t = 9; blind.k = 0; blind.hold = 0; hit.k = 0; lid = 0; },
      update(dt, want, paint, frame) {
        const still = calm && calm.matches;
        t += dt * (still ? 0.15 : 1);
        for (const k in S) { const w = (want[k] || 0) * (k === 'dead' ? 1 : api.much); S[k] += (w - S[k]) * (1 - Math.exp(-dt * (k === 'dead' ? 1.6 : 2.5))); if (Math.abs(w - S[k]) < 0.002) S[k] = w; }
        hit.k = Math.max(0, hit.k - dt * 1.9);
        // the heart: a double thump
        const bpm = want.beat || 70, was = ph; ph = (ph + dt * bpm / 60) % 1;
        api.thumped = ph < was;
        api.beat = still ? 0.4 : Math.max(0, 1 - ph * 4.5) + Math.max(0, 0.6 - Math.abs(ph - 0.26) * 5) * 0.8;
        // eyelids droop now and then after a bad knock
        lidT -= dt;
        if (S.conc > 0.38 && lidT <= 0 && !still) { lidT = 5 + Math.random() * 7; api._lid = {t: 0, d: 0.5 + S.conc * 0.6, k: 0.5 + S.conc * 0.5}; }
        const L = api._lid; if (L) { L.t += dt; const u = L.t / L.d; lid = u >= 1 ? 0 : Math.sin(Math.PI * Math.min(1, u)) ** 0.7 * L.k; if (u >= 1) api._lid = null; }
        const any = Math.max(S.low, S.hungry, S.dry, S.conc, S.dead, S.fever, S.spored, hit.k, lid) > 0.006;
        // ---- blasts
        blast.k = Math.max(0, blast.k - dt * (0.13 + 0.2 * blast.k)); const shk = blast.k, dz = shk > 0.12 ? Math.round(Math.min(2, (shk - 0.12) * (still ? 2 : 3) * (0.75 + 0.25 * Math.sin(t * 5)))) : 0, dzs = dz >= 1 ? `blur(${dz}px)` : '';
        // the edges of your sight go dark and come back
        { const v = shk > 0.05 ? Math.min(0.78, shk * 0.95 * (still ? 0.7 : 0.88 + 0.12 * Math.sin(t * 6.5))) : 0, on = v > 0.02, el1 = on && !api.whole; api.dim = on ? v : 0; if (dim.hidden === el1) dim.hidden = !el1; if (el1) dim.style.opacity = v.toFixed(2); }
        if (api.whole) { if (!daze.hidden) daze.hidden = true; blast.blur = ''; } else if (dzs !== blast.blur) { blast.blur = dzs; daze.hidden = !dzs; daze.style.backdropFilter = daze.style.webkitBackdropFilter = dzs; }
        if (blast.dirtT > 0) {
          blast.dirtT -= dt; hide(dirt, api.whole || blast.dirtT <= 0); if (!api.whole) dirt.style.opacity = Math.min(1, blast.dirtT / 1.8).toFixed(2);
          for (const p of blast.drips) if ((p[3] -= dt) <= 0 && p[2] > 0) { p[3] = 0.09 + Math.random() * 0.1; p[2]--; p[1]++; dg.fillStyle = '#2a211a'; dg.fillRect(Math.round(p[0]), Math.round(p[1]), 1, 1); }
        } else if (!dirt.hidden) dirt.hidden = true;
        { cold.t += dt; const u = cold.t, v = u < cold.d ? 1 - Math.exp(-u * 14) : Math.max(0, 1 - (u - cold.d) / 1.3), on = v > 0.01 && u < cold.d + 1.3; if (out.hidden === on) out.hidden = !on; if (on) out.style.opacity = (v * (u < cold.d ? 0.97 - 0.05 * Math.sin(u * 3) ** 2 : 0.97)).toFixed(3); }
        blind.t += dt; const wh = api.blinded; hide(white, wh < 0.01 && blind.t > blind.hold + 7);
        if (!white.hidden) {
          // white first; then it breaks up from the edges in and leaves the glare floating where the flash was
          const gone = Math.max(0, blind.t - blind.hold), ghost = Math.max(0, blind.k * 0.6 * (1 - gone / 6)), X = (blind.x * 100).toFixed(1), Y = (blind.y * 100).toFixed(1), q = Math.min(1, gone / 3);
          const mixc = `${Math.round(255 - 150 * q)},${Math.round(255 - 45 * q)},${Math.round(250 - 90 * q)}`;
          white.style.background = `radial-gradient(ellipse 30% 40% at ${X}% ${Y}%,rgba(${mixc},${Math.max(wh, ghost).toFixed(3)}) 0%,rgba(${mixc},${Math.max(wh, ghost * 0.6).toFixed(3)}) 45%,rgba(255,255,252,${wh.toFixed(3)}) 100%)`;
        }
        api.dirt = api.whole && blast.dirtT > 0 ? dirt : null; api.dirtK = Math.min(1, blast.dirtT / 1.8);
        if (api.whole) { wholeLook(!!paint && !still, dz); if (!tone.hidden) tone.hidden = true; if (!soft.hidden) soft.hidden = true; toneS = softS = ''; hide(twin, true); hide(css, !any || !!gl); if (!cv.hidden) cv.hidden = true; api.shade = any && gl ? cv : null; if (!any || !gl && !(css.style.background = plainShade())) return; if (!gl || (api._n = (api._n || 0) + 1) & (api.lite ? 3 : 1)) return; api.shadeVer++; drawShade(); return; }
        // colour drains out of the picture, and its edges go soft
        const st = v => Math.round(v * 25) / 25;                 // in steps: every change makes the browser redo the whole picture
        const sat = 1 - 0.5 * S.low - 0.42 * S.hungry - 0.3 * S.conc - 0.9 * S.dead - 0.45 * blast.k, br = 1 + 0.1 * S.dry - 0.06 * S.hungry - 0.12 * S.dead;
        const f = sat < 0.985 || br > 1.01 || br < 0.99 ? `saturate(${st(Math.max(0, sat)).toFixed(2)}) brightness(${st(br).toFixed(2)})` + (S.dry > 0.05 ? ` sepia(${st(S.dry * 0.65).toFixed(2)}) contrast(${st(1 - S.dry * 0.18).toFixed(2)}) blur(${(Math.round(S.dry * 3 * Math.max(0, Math.sin(t * 0.8)) * 2) / 2).toFixed(1)}px)` : '') : '';   // parched: everything sun-yellow, going in and out of focus
        if (f !== toneS) { toneS = f; tone.hidden = !f; tone.style.backdropFilter = tone.style.webkitBackdropFilter = f; }
        const bl = Math.round(S.conc * 5 + S.hungry * 1.6 + S.low * 1.2 + S.dead * 3 + S.fever * (2.4 + 1.6 * Math.sin(t * 0.9))), bs = bl >= 1 ? `blur(${bl}px)` : '';
        if (bs !== softS) { softS = bs; soft.hidden = !bs; soft.style.backdropFilter = soft.style.webkitBackdropFilter = bs; }
        // seeing double
        if (paint && !shot) { shot = document.createElement('canvas'); shot.width = W + 2; shot.height = H + 2; shotG = shot.getContext('2d'); }
        const dbl = paint && !still ? Math.max(0, S.conc - 0.3, blast.k * 0.9 - 0.15) / 0.7 : 0, melt = paint && !still ? Math.max(0, S.fever - 0.15) / 0.85 : 0, bent = melt >= 0.02;
        hide(twin, dbl < 0.02 && !bent);
        if (!twin.hidden && ((api._tw = !api._tw) || bent)) {
          if (frame) for (const k of ['left', 'top', 'width', 'height', 'transform']) if (twin.style[k] !== frame.style[k]) twin.style[k] = frame.style[k];
          tg.imageSmoothingEnabled = false; tg.globalAlpha = 1; paint(shotG, !bent);
          // a fever bends the whole picture, ground and all: line by line, each pushed sideways by slow waves, like looking through hot water. It covers the real one
          // completely, so there is nothing straight left underneath
          if (bent) { tg.drawImage(shot, 0, 0); const a = Math.min(1, melt * 4) * (1 + melt * 5.5); for (let y = 0; y < H + 2; y += 2) { const dx = Math.round((Math.sin(y * 0.063 + t * 1.7) + 0.6 * Math.sin(y * 0.029 - t * 1.1)) * a); if (dx) tg.drawImage(shot, 0, y, W + 2, 2, dx, y, W + 2, 2); } }
          else tg.clearRect(0, 0, W + 2, H + 2);                                      // (seeing double: only what stands about)
          if (dbl >= 0.02) { tg.globalAlpha = Math.min(0.5, 0.16 + dbl * 0.4); tg.drawImage(shot, Math.round(Math.sin(t * 0.8) * (3 + dbl * 6)), Math.round(Math.cos(t * 0.63) * (1 + dbl * 3))); tg.globalAlpha = 1; }
        }
        hide(cv, !any || !gl); hide(css, !any || !!gl);
        if (!any) return;
        if (!gl) {
          css.style.background = plainShade(); return; }
        if ((api._n = (api._n || 0) + 1) & 1) return;           // half the frame rate is plenty for something this slow
        drawShade();
      },
    };
    const plainShade = () => `radial-gradient(ellipse 75% 68% at 50% 50%,transparent ${Math.round(60 - 45 * Math.max(S.conc, S.low * 0.6))}%,rgba(${S.spored > Math.max(S.low, S.conc, S.fever) ? '50,33,68' : S.conc > S.low ? '9,5,14' : '70,6,8'},${(Math.max(S.low, S.conc, S.fever * 0.7, S.spored * 0.7, S.hungry * 0.6, S.dry * 0.4, hit.k, S.dead) * 0.9).toFixed(2)}) 100%)`;
    function drawShade() {
      const {g, U} = gl;
      g.viewport(0, 0, W, H); g.uniform2f(U.res, W, H); g.uniform1f(U.t, t % 600);
      g.uniform1f(U.low, S.low); g.uniform1f(U.hun, S.hungry); g.uniform1f(U.dry, S.dry); g.uniform1f(U.conc, S.conc); g.uniform1f(U.dead, S.dead); g.uniform1f(U.fev, S.fever); g.uniform1f(U.spo, S.spored);
      g.uniform1f(U.beat, Math.min(1, api.beat)); g.uniform1f(U.hurt, hit.k); g.uniform1f(U.lid, lid); g.uniform2f(U.dir, hit.x, hit.y);
      g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.drawArrays(g.TRIANGLES, 0, 3);
    }
    /** what your head does to the picture: colours (the same sums as the browser's own filters), blur, double, bent. null: nothing */
    function wholeLook(moves, dz) {
      const sat = Math.max(0, 1 - 0.5 * S.low - 0.42 * S.hungry - 0.3 * S.conc - 0.9 * S.dead - 0.45 * blast.k), br = 1 + 0.1 * S.dry - 0.06 * S.hungry - 0.12 * S.dead, dry = S.dry > 0.05 ? S.dry : 0, bl = S.conc * 5 + S.hungry * 1.6 + S.low * 1.2 + S.dead * 3 + S.fever * (2.4 + 1.6 * Math.sin(t * 0.9)), b2 = dry * 3 * Math.max(0, Math.sin(t * 0.8)), soft = Math.max(0, bl - 0.5) / api.scale, blur = Math.hypot(b2, dz) / api.scale;
      const dbl = moves ? Math.max(0, S.conc - 0.3, blast.k * 0.9 - 0.15) / 0.7 : 0, melt = moves ? Math.max(0, S.fever - 0.15) / 0.85 : 0; if (sat > 0.985 && br < 1.01 && br > 0.99 && !dry && blur < 0.05 && soft < 0.05 && dbl < 0.02 && melt < 0.02) { api.look = null; return; }
      const mul = (A, B) => { const R = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) R.push(A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]); return R; }, s = sat; let M = [0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s, 0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s, 0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s].map(v => v * br), c = 1;
      if (dry) { const u = 1 - dry * 0.65; M = mul([0.393 + 0.607 * u, 0.769 - 0.769 * u, 0.189 - 0.189 * u, 0.349 - 0.349 * u, 0.686 + 0.314 * u, 0.168 - 0.168 * u, 0.272 - 0.272 * u, 0.534 - 0.534 * u, 0.131 + 0.869 * u], M); c = 1 - dry * 0.18; M = M.map(v => v * c); }
      const L = api.look = {m: new Float32Array([M[0], M[3], M[6], M[1], M[4], M[7], M[2], M[5], M[8]]), b: new Float32Array(3).fill(0.5 - 0.5 * c), blur, soft, twin: null, bend: null};
      if (dbl >= 0.02) L.twin = [Math.round(Math.sin(t * 0.8) * (3 + dbl * 6)), Math.round(Math.cos(t * 0.63) * (1 + dbl * 3)), Math.min(0.5, 0.16 + dbl * 0.4) * 0.8]; if (melt >= 0.02) L.bend = [Math.min(1, melt * 4) * (1 + melt * 5.5), t % 1000];
    }
    return api;
  }
  global.Senses = {create, /** as big as the picture */ size(w, h) { if (w === W && h === H) return; W = w; H = h; for (const f of all) f(); }};
})(typeof window !== 'undefined' ? window : globalThis);
