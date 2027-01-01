/*
 * glsprites.js — draws thousands of pixel-art sprites in a couple of GPU calls (WebGL2, instanced quads).
 *
 *   const r = SpriteGL.create(canvas);            // null if WebGL2 is not available
 *   r.setAtlas(atlasCanvas);                      // one image holding every sprite
 *   r.begin(width, height, px);                   // logical size; px = screen pixels per logical pixel
 *   r.shadow(x, y, w, h, u, v, alpha);            // soft blended pass, drawn first, under everything
 *   r.sprite(x, y, w, h, u, v, depth, stain);     // cut-out pass with a depth test; lays stain pixels over the
 *                                                 // sprite's own pixels. stain = [sx, sy, 0, cellH]: by position in
 *                                                 // the sprite (walls); [sx, sy, uvDy, -1]: through the sprite's UV
 *                                                 // map, stored uvDy atlas rows below the frame (animated bodies)
 *   r.setStains(w, h, bytes); r.updateStains(rects, readRegion)   // the stain atlas (see stains.js)
 *   r.rect(x, y, w, h, depth, [r, g, b], map);    // solid opaque rectangle (needs setWhite)
 *   r.setLight(canvas, offX, offY, scale);        // a light map (lighting.js) for things drawn with lt = 'map':
 *                                                 // lit per pixel from where they are on screen (walls)
 *   r.overlay(x, y, w, h, u, v, alpha);           // blended, on top of everything (HUD bits over a character)
 *   r.end();
 *
 * The whole picture (create(canvas, true)): the ground, light, roofs, grain, weather and everything on top are drawn here as well, in the same picture, instead of as
 * canvases that the browser has to lay over each other (each of those costs a weak graphics chip a full screen of work, and one that multiplies costs two):
 *   r.moving(list, ox, oy, res, standing);        // before end(): lights that move, on top of the light map, worked out for this picture (lighting.js: moving, standing)
 *   r.ground(canvas, x, y, light);                // before end(): under everything; light: multiplied by the light map
 *   r.look = {m, b, blur, ...} or null;           // before end(): the picture goes through one more pass (colours drained, blurred, double, bent)
 *   r.finish({roof, lamps, grain, sky, top, ...}) // after end(): what lies over it
 *
 * Positions are in logical pixels but may be fractional: the canvas is drawn at full screen resolution and
 * every sprite is snapped to the nearest *screen* pixel. So a sprite can move smoothly in 1/4-pixel steps at 4x
 * while its own pixels stay square and sharp (no blur, no jitter between the camera and the player).
 *
 * Overlaps are settled by depth: every sprite gets a depth from its foot position (lower on screen = nearer) and
 * pixels with alpha < 0.5 are discarded. The cut-out pass is still bucket-sorted nearest-first each frame (one
 * linear pass), so the GPU can skip shading pixels that are already covered by something in front.
 */
(function (global) {
  'use strict';
  const VS = `#version 300 es
layout(location=0) in vec2 a_corner;
layout(location=1) in vec4 a_rect;
layout(location=2) in vec4 a_uv;
layout(location=3) in float a_depth;
layout(location=4) in vec4 a_tint;
layout(location=5) in vec4 a_stain;
uniform vec2 u_view;
uniform vec2 u_atlas;
uniform float u_snap;
out vec2 v_uv;
out vec4 v_tint;
out vec2 v_local;
out vec4 v_stain;
out vec2 v_pos;
void main() {
  vec2 p = floor(a_rect.xy * u_snap + 0.5) / u_snap + a_corner * a_rect.zw;
  v_pos = p;
  gl_Position = vec4(p.x / u_view.x * 2.0 - 1.0, 1.0 - p.y / u_view.y * 2.0, a_depth * 2.0 - 1.0, 1.0);
  v_uv = (a_uv.xy + a_corner * a_uv.zw) / u_atlas;
  v_tint = a_tint;
  v_local = a_corner * a_rect.zw;
  v_stain = a_stain;
}`;
  const FS = `#version 300 es
precision highp float;
uniform sampler2D u_tex;
uniform sampler2D u_stainTex;
uniform vec2 u_stainSize;
uniform float u_cut;
uniform vec2 u_atlas;        // also used here (the UV map sits a few rows below each frame)
uniform sampler2D u_lightTex;
uniform float u_lightOn;
uniform vec3 u_lightX;       // light map offset (map px) and map px per logical px
uniform vec2 u_lightSize;
uniform sampler2D u_roofTex;   // by day: the roof over it (one dot a tile) and what lamps add
uniform vec4 u_roof;
uniform vec2 u_day;          // is there a roof, are there lamps
uniform sampler2D u_see; uniform vec3 u_sx; uniform vec2 u_ss; uniform float u_seeOn;      // what can be seen from where you are (1) and what can't (0), laid out like the light map
in vec2 v_pos;
in vec2 v_uv;
in vec4 v_tint;
in vec2 v_local;
in vec4 v_stain;
out vec4 o;
void main() {
  vec4 c = texture(u_tex, v_uv);
  bool mapLit = v_tint.a > 1.5;                        // alpha 2 marks "light me from the light map"
  c.a *= mapLit ? 1.0 : v_tint.a;
  if (c.a < u_cut) discard;
  if (v_stain.w > 0.5) {
    // by position: stain pixel at the same place in the cell
    float ly = clamp(floor(v_local.y) - v_stain.z, 0.0, v_stain.w - 1.0);
    vec4 st = texture(u_stainTex, (v_stain.xy + vec2(floor(v_local.x), ly) + 0.5) / u_stainSize);
    c.rgb = mix(c.rgb, st.rgb, st.a);
  } else if (v_stain.w < -0.5) {
    // through the UV map: this pixel's spot on the body in the reference pose, so stains follow the limbs
    vec4 m = texture(u_tex, v_uv + vec2(0.0, v_stain.z) / u_atlas);
    if (m.a > 0.5) {
      vec4 st = texture(u_stainTex, (v_stain.xy + floor(m.rg * 255.0 + 0.5) + 0.5) / u_stainSize);
      if (st.a > 0.002 && st.a < 0.006) discard;      // gore: this bit of the body is gone (alpha 1/255 marks it)
      c.rgb = mix(c.rgb, st.rgb, st.a);
    }
  }
  vec3 lt = v_tint.rgb;                                // light (or a rect's colour)
  if (mapLit && u_lightOn > 0.5) lt *= texture(u_lightTex, (v_pos * u_lightX.z + u_lightX.xy) / u_lightSize).rgb;
  c.rgb *= lt;
  if (u_day.x > 0.5) c.rgb *= texture(u_roofTex, (v_pos - u_roof.xy) / u_roof.zw).rgb;
  if (u_day.y > 0.5) c.rgb += texture(u_lightTex, (v_pos * u_lightX.z + u_lightX.xy) / u_lightSize).rgb * 0.5 * (1.0 - min(c.rgb, 1.0)) * (u_seeOn > 0.5 && !mapLit ? max(lt.r, max(lt.g, lt.b)) : 1.0);
  if (u_seeOn > 0.5 && mapLit) c.rgb *= texture(u_see, (v_pos * u_sx.z + u_sx.xy) / u_ss).r;
  o = vec4(c.rgb * c.a, c.a);
}`;
  // ---- the whole picture: one triangle over all of it
  const VQ = `#version 300 es
uniform vec2 u_view;
out vec2 v_pos;
void main() { vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); v_pos = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5) * u_view; gl_Position = vec4(p, 1.0, 1.0); }`;
  // the ground (behind everything), with the light on it, or by day the roof over it and what lamps add
  const FG = `#version 300 es
precision highp float;
uniform sampler2D u_a, u_l, u_r; uniform vec4 u_at, u_roof; uniform vec3 u_lx; uniform vec2 u_ls, u_day; uniform int u_k; uniform sampler2D u_see; uniform vec3 u_sx; uniform vec2 u_ss; uniform float u_seeOn;
in vec2 v_pos; out vec4 o;
vec3 light() { return texture(u_l, (v_pos * u_lx.z + u_lx.xy) / u_ls).rgb; }
void main() {
  vec3 c = texture(u_a, (v_pos - u_at.xy) / u_at.zw).rgb; if (u_k == 1) c *= light();
  if (u_day.x > 0.5) c *= texture(u_r, (v_pos - u_roof.xy) / u_roof.zw).rgb;
  if (u_day.y > 0.5) c += light() * 0.5 * (1.0 - c);
  if (u_seeOn > 0.5) c *= texture(u_see, (v_pos * u_sx.z + u_sx.xy) / u_ss).r;
  o = vec4(c, 1.0);
}`;
  // what lies over it: grain where it is dark, weather, fire and marks, and what a hurt head sees
  const FO = `#version 300 es
precision highp float;
uniform sampler2D u_top, u_sky, u_noise, u_l, u_shade, u_dirt, u_scene; uniform vec4 u_at, u_grain, u_in; uniform vec3 u_lx; uniform vec2 u_ls, u_view, u_px; uniform vec4 u_skyAt; uniform float u_dark, u_skyOn, u_shadeOn, u_dirtOn; uniform vec2 u_blur; uniform int u_taps; uniform vec3 u_dim; uniform int u_whole;
uniform mat3 u_m; uniform vec3 u_b, u_twin; uniform vec2 u_bend; uniform sampler2D u_see; uniform vec3 u_sx; uniform vec2 u_ss; uniform float u_seeOn;
in vec2 v_pos; out vec4 o;
vec4 over(vec4 a, vec4 b) { return b + a * (1.0 - b.a); }
vec4 above() {
  vec4 c = vec4(0.0); vec2 q = floor(v_pos - u_at.xy), uv = (q + 0.5) / u_at.zw;
  if (u_grain.w > 0.0) { vec3 l = texture(u_l, (v_pos * u_lx.z + u_lx.xy) / u_ls).rgb; float m = clamp(1.0 - max(l.r, max(l.g, l.b)) / u_dark, 0.0, 1.0); vec4 n = texelFetch(u_noise, ivec2(mod(q + u_grain.xy, 256.0)), 0); float a = n.a * u_grain.w * m; c = vec4(n.rgb * a, a); }
  if (u_skyOn > 0.5) c = over(c, texture(u_sky, (floor(v_pos - u_skyAt.xy) + 0.5) / u_skyAt.zw) * (u_seeOn > 0.5 ? texture(u_see, (v_pos * u_sx.z + u_sx.xy) / u_ss).r : 1.0));
  return over(c, texture(u_top, uv));
}
// a dark rim: how far out (1 at the end of the ellipse r), then colour and strength at two of its places
vec4 rim(vec2 q, vec2 r, float a, float b, vec4 at1, vec4 at2) { float t = length(q / r); vec4 v = t < b ? at1 * clamp((t - a) / (b - a), 0.0, 1.0) : mix(at1, at2, clamp((t - b) / (1.0 - b), 0.0, 1.0)); return vec4(v.rgb * v.a, v.a); }
vec4 head(vec4 c) {
  if (u_dim.x + u_dim.y + u_dim.z > 0.0) {                 // aiming, being shot at, shaken by a blast: the edges of your sight go dark
    vec2 q = (v_pos - u_in.xy) / u_in.zw - 0.5;
    if (u_dim.z > 0.0) c = over(c, rim(q, vec2(0.78, 0.74), 0.55, 0.82, vec4(0.0, 0.0, 0.0, 0.28), vec4(0.0, 0.0, 0.0, 0.55)) * u_dim.z);
    if (u_dim.y > 0.0) c = over(c, rim(q, vec2(0.72, 0.64), 0.42, 0.76, vec4(0.078, 0.016, 0.008, 0.32), vec4(0.031, 0.0, 0.0, 0.68)) * u_dim.y);
    if (u_dim.x > 0.0) c = over(c, rim(q, vec2(0.62, 0.58), 0.30, 0.68, vec4(0.031, 0.024, 0.035, 0.6), vec4(0.02, 0.016, 0.024, 0.97)) * u_dim.x);
  }
  if (u_shadeOn + u_dirtOn > 0.0) { vec2 uv = (v_pos - u_in.xy) / u_in.zw; if (u_shadeOn > 0.0) c = over(c, texture(u_shade, uv)); if (u_dirtOn > 0.0) c = over(c, texture(u_dirt, uv) * u_dirtOn); }
  return c;
}
vec3 at(vec2 p) { return texture(u_scene, vec2(p.x / u_view.x, 1.0 - p.y / u_view.y)).rgb; }
vec3 seen(vec2 p) {
  if (u_bend.x > 0.0) { float y = floor(p.y * 0.5) * 2.0; p.x -= floor((sin(y * 0.063 + u_bend.y * 1.7) + 0.6 * sin(y * 0.029 - u_bend.y * 1.1)) * u_bend.x + 0.5); }
  float bl = u_blur.x; if (u_blur.y > 0.0) { vec2 q = ((v_pos - u_in.xy) / u_in.zw - 0.5) / vec2(0.72, 0.66); bl = length(vec2(bl, u_blur.y * clamp((length(q) - 0.34) / 0.54, 0.0, 1.0))); } if (bl < 0.06) return at(p);          // (y: only the edges go soft)
  vec3 c = at(p); float w = 1.0; float m = float(u_taps); for (int k = 1; k < 20; k++) { if (k > u_taps) break; float r = sqrt(float(k) / m) * 2.1, a = float(k) * 2.39996, g = exp(-r * r * 0.5); c += at(p + vec2(cos(a), sin(a)) * r * bl) * g; w += g; }
  return c / w;
}
void main() {
  if (u_whole == 0) { o = head(above()); return; }        // straight onto the picture
  if (u_whole == 1) { o = above(); return; }              // onto the picture, which then goes through this once more:
  vec3 c = seen(v_pos); if (u_twin.z > 0.0) c = mix(c, seen(v_pos - u_twin.xy), u_twin.z);
  o = vec4(head(vec4(clamp(u_m * c + u_b, 0.0, 1.0), 1.0)).rgb, 1.0);
}`;
  // lights that move: each a square on the light map; how far its light gets in every direction is in u_ray (1 / distance), a row for each
  const MOST = 24, VM = `#version 300 es
uniform vec4 u_a[${24}], u_b[${24}], u_c[${24}]; uniform vec2 u_size;
flat out vec4 a, b, c; flat out int row;
void main() { row = gl_InstanceID; a = u_a[row]; b = u_b[row]; c = u_c[row]; vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0; gl_Position = vec4((a.xy + q * (a.z + 1.0)) / u_size * 2.0 - 1.0, 0.0, 1.0); }`;
  const FM = `#version 300 es
precision highp float; precision highp int;
uniform highp sampler2D u_ray; uniform float u_res; flat in vec4 a, b, c; flat in int row; out vec4 o;
void main() {
  vec2 q = gl_FragCoord.xy - a.xy; float d = length(q), s = d / a.z; if (s >= 1.0) discard;
  float t = atan(q.y, q.x) / 6.283185307179586; if (t < 0.0) t += 1.0; float u = t * a.w; int n = int(a.w), i = int(u);
  float inv = mix(texelFetch(u_ray, ivec2(i % n, row), 0).r, texelFetch(u_ray, ivec2((i + 1) % n, row), 0).r, u - float(i)), w = d / u_res, open = clamp((1.0 / inv - w) * u_res + 0.5, 0.0, 1.0); if (open <= 0.0) discard;
  float v = (s < 0.35 ? mix(1.0, 0.62, s / 0.35) : s < 0.7 ? mix(0.62, 0.22, (s - 0.35) / 0.35) : mix(0.22, 0.0, (s - 0.7) / 0.3)) * b.w;
  if (c.w > 0.5) { float e = abs(fract(t - c.x + 0.5) - 0.5); v = v * clamp((c.y + c.z - e) / (2.0 * c.z), 0.0, 1.0) + 0.35 * max(0.0, 1.0 - w / 26.0); }
  o = vec4(b.rgb * v * open, 1.0);
}`;
  // the light map of this picture: what stands still, and what moves on top of it, with walls standing up in it like they do in the other (lighting.js: _faces)
  const FL = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D u_l, u_mv, u_up; uniform vec2 u_o, u_size; uniform ivec2 u_g, u_gs; uniform float u_res; out vec4 o;
vec3 M(float x, float y) { return texture(u_mv, (vec2(x, y) - u_o) * u_res / u_size).rgb; }
vec4 up(int x, int y) { ivec2 p = ivec2(x, y) - u_g; if (p.x < 0 || p.y < 0 || p.x >= u_gs.x || p.y >= u_gs.y) return vec4(0.0); return floor(texelFetch(u_up, p, 0) * 255.0 + 0.5); }
vec3 more(vec3 a, vec3 b) { return b.r + b.g + b.b > a.r + a.g + a.b ? b : a; }
vec3 lit(vec2 w) {
  int x = int(floor(w.x / 16.0)), k0 = int(floor(w.y / 16.0));
  for (int k = k0 + 2; k >= k0; k--) {
    vec4 t = up(x, k); if (t.r < 1.0) continue; float b = float(k + 1) * 16.0, X = float(x) * 16.0; bool front = up(x, k + 1).r < t.r;
    if (w.y >= b - 16.0 - t.r && w.y < b - t.r) {
      bool back = up(x, k - 1).r < t.r, left = up(x - 1, k).r < t.r, right = up(x + 1, k).r < t.r; vec3 c = vec3(0.0);
      if (front) c = M(w.x, b + 2.0); if (back) c = more(c, M(w.x, b - 19.0)); if (left) c = more(c, M(X - 3.0, b - 8.0)); if (right) c = more(c, M(X + 19.0, b - 8.0));
      if (!left && !front && up(x - 1, k + 1).r < t.r) c = more(c, M(X - 3.0, b + 3.0)); if (!right && !front && up(x + 1, k + 1).r < t.r) c = more(c, M(X + 19.0, b + 3.0));
      if (!left && !back && up(x - 1, k - 1).r < t.r) c = more(c, M(X - 3.0, b - 19.0)); if (!right && !back && up(x + 1, k - 1).r < t.r) c = more(c, M(X + 19.0, b - 19.0));
      if (t.a > 0.5) for (int i = 0; i < 4; i++) { float e = X + 2.0 + float(i) * 4.0; if (front) c = more(c, M(e, b + 2.0)); if (back) c = more(c, M(e, b - 19.0)); }
      return c;
    }
    if (front && w.y >= b - t.g && w.y < b - t.b) return M(w.x, b + 2.0);
  }
  return M(w.x, w.y);
}
void main() { o = vec4(min(texelFetch(u_l, ivec2(gl_FragCoord.xy), 0).rgb + lit(gl_FragCoord.xy / u_res + u_o), 1.0), 1.0); }`;
  const STRIDE = 17;   // rect4 uv4 depth1 tint4 stain4

  function compile(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(s));
    return s;
  }

  function create(canvas, whole = false, maxSprites = 80000) {
    const gl = canvas.getContext('webgl2', {alpha: !whole, premultipliedAlpha: true, antialias: false, depth: true, preserveDrawingBuffer: false, powerPreference: 'high-performance'});
    if (!gl) return null;
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(prog));
    const U = {view: gl.getUniformLocation(prog, 'u_view'), atlas: gl.getUniformLocation(prog, 'u_atlas'),
               tex: gl.getUniformLocation(prog, 'u_tex'), cut: gl.getUniformLocation(prog, 'u_cut'), snap: gl.getUniformLocation(prog, 'u_snap'),
               stainTex: gl.getUniformLocation(prog, 'u_stainTex'), stainSize: gl.getUniformLocation(prog, 'u_stainSize'),
               lightTex: gl.getUniformLocation(prog, 'u_lightTex'), lightOn: gl.getUniformLocation(prog, 'u_lightOn'),
               lightX: gl.getUniformLocation(prog, 'u_lightX'), lightSize: gl.getUniformLocation(prog, 'u_lightSize'), roofTex: gl.getUniformLocation(prog, 'u_roofTex'), roof: gl.getUniformLocation(prog, 'u_roof'), day: gl.getUniformLocation(prog, 'u_day'), see: gl.getUniformLocation(prog, 'u_see'), sx: gl.getUniformLocation(prog, 'u_sx'), ss: gl.getUniformLocation(prog, 'u_ss'), seeOn: gl.getUniformLocation(prog, 'u_seeOn')};
    let seeTex = null, seeOn = false, seeVer = -1, seeW = 0, seeH = 0, seeX = [0, 0, 1]; const seen = q => { gl.uniform1i(q.see, 11); gl.uniform1f(q.seeOn, seeOn ? 1 : 0); if (!seeOn) return; gl.activeTexture(gl.TEXTURE0 + 11); gl.bindTexture(gl.TEXTURE_2D, seeTex); gl.activeTexture(gl.TEXTURE0); gl.uniform3f(q.sx, seeX[0], seeX[1], seeX[2]); gl.uniform2f(q.ss, seeW, seeH); };
    // ---- the whole picture
    const mkProg = (v, f, names) => { const P = gl.createProgram(); gl.attachShader(P, compile(gl, gl.VERTEX_SHADER, v)); gl.attachShader(P, compile(gl, gl.FRAGMENT_SHADER, f)); gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(P)); const q = {P}; for (const n of names) q[n] = gl.getUniformLocation(P, 'u_' + n); return q; };
    const G1 = whole ? mkProg(VQ, FG, ['view', 'a', 'l', 'at', 'lx', 'ls', 'k', 'r', 'roof', 'day', 'see', 'sx', 'ss', 'seeOn']) : null, O1 = whole ? mkProg(VQ, FO, ['view', 'top', 'sky', 'noise', 'l', 'shade', 'dirt', 'scene', 'at', 'grain', 'in', 'lx', 'ls', 'px', 'dark', 'skyAt', 'skyOn', 'shadeOn', 'dirtOn', 'blur', 'taps', 'dim', 'whole', 'm', 'b', 'twin', 'bend', 'see', 'sx', 'ss', 'seeOn']) : null;
    let ML = null, LL = null; if (whole) try { ML = mkProg(VM, FM, ['a', 'b', 'c', 'size', 'ray', 'res']); LL = mkProg(VQ, FL, ['view', 'l', 'mv', 'up', 'o', 'size', 'g', 'gs', 'res']); } catch (e) { ML = null; }          // (a card that can't: then they come with the rest of the light, a picture late)
    let mov = null, movT = null; const ma = new Float32Array(MOST * 4), mb = new Float32Array(MOST * 4), mc = new Float32Array(MOST * 4), rows = whole ? new Float32Array(1024 * MOST) : null;
    const plain = whole ? gl.createVertexArray() : null, PIC = {}; let under = null, look = null, day = null, scene = null, noise = null;
    /** a canvas as a texture: kept as long as it stays the same size; ver: not sent again while that stays the same */
    function pic(unit, name, img, smooth, ver) {
      let q = PIC[name]; gl.activeTexture(gl.TEXTURE0 + unit); if (!q) { q = PIC[name] = {t: gl.createTexture(), w: 0, h: 0, ver: NaN}; gl.bindTexture(gl.TEXTURE_2D, q.t); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, smooth ? gl.LINEAR : gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); } else gl.bindTexture(gl.TEXTURE_2D, q.t);
      if (ver !== undefined && ver === q.ver) return; q.ver = ver; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      if (q.w !== img.width || q.h !== img.height) { q.w = img.width; q.h = img.height; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    }
    const all = () => { gl.bindVertexArray(plain); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    /** the light map with the lights that move on it: drawn before anything else of the picture */
    function moveLights() {
      const {L, ox, oy, res, up} = mov, w = lightW, h = lightH; mov = null; let q = movT; const T = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); }, how = f => { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); };
      if (!q) { q = movT = {ray: gl.createTexture(), up: gl.createTexture(), gw: 0, gh: 0, w: 0, h: 0, a: null, b: null}; T(13, q.ray); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, 1024, MOST); how(gl.NEAREST); T(14, q.up); how(gl.NEAREST); }
      if (q.w !== w || q.h !== h) { for (const k of ['a', 'b']) { if (q[k]) { gl.deleteTexture(q[k].t); gl.deleteFramebuffer(q[k].f); } const t = gl.createTexture(), f = gl.createFramebuffer(); T(12, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); how(gl.LINEAR); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); q[k] = {t, f}; } q.w = w; q.h = h; }
      const n = Math.min(MOST, L.length); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      for (let i = 0; i < n; i++) { const l = L[i], o = i * 4, C = l.cone; ma[o] = (l.x - ox) * res; ma[o + 1] = (l.y - oy) * res; ma[o + 2] = l.radius * res; ma[o + 3] = l.rn; mb[o] = l.color[0] * l.k; mb[o + 1] = l.color[1] * l.k; mb[o + 2] = l.color[2] * l.k; mb[o + 3] = Math.min(1, l.power); const W2 = C ? C.width / 6.283185307179586 : 0; mc[o] = C ? C.dir / 6.283185307179586 : 0; mc[o + 1] = W2; mc[o + 2] = Math.max(1e-4, Math.min(0.06, W2 * 0.6)); mc[o + 3] = C ? 1 : 0; rows.set(l.ray, i * 1024); }
      T(13, q.ray); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1024, n, gl.RED, gl.FLOAT, rows, 0); T(14, q.up); if (q.gw !== up.w || q.gh !== up.h) { q.gw = up.w; q.gh = up.h; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, up.w, up.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, up.bytes); } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, up.w, up.h, gl.RGBA, gl.UNSIGNED_BYTE, up.bytes);
      gl.disable(gl.DEPTH_TEST); gl.viewport(0, 0, w, h); T(12, null); T(2, null); gl.bindFramebuffer(gl.FRAMEBUFFER, q.a.f); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(ML.P); gl.uniform4fv(ML.a, ma); gl.uniform4fv(ML.b, mb); gl.uniform4fv(ML.c, mc); gl.uniform2f(ML.size, w, h); gl.uniform1i(ML.ray, 13); gl.uniform1f(ML.res, res); gl.bindVertexArray(plain); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
      gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, q.b.f); T(2, lightTex); T(12, q.a.t); gl.useProgram(LL.P); gl.uniform2f(LL.view, 1, 1); gl.uniform1i(LL.l, 2); gl.uniform1i(LL.mv, 12); gl.uniform1i(LL.up, 14); gl.uniform2f(LL.o, ox, oy); gl.uniform2f(LL.size, w, h); gl.uniform2i(LL.g, up.x, up.y); gl.uniform2i(LL.gs, up.w, up.h); gl.uniform1f(LL.res, res); all(); gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE0); return q.b.t;
    }
    /** somewhere to draw the picture that has to go through another pass */
    function sceneBuf(w, h) {
      if (scene && scene.w === w && scene.h === h) return scene; if (scene) { gl.deleteTexture(scene.t); gl.deleteRenderbuffer(scene.d); gl.deleteFramebuffer(scene.f); }
      const t = gl.createTexture(), d = gl.createRenderbuffer(), f = gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE0 + 9); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); gl.activeTexture(gl.TEXTURE0); return scene = {w, h, t, d, f};
    }
    /** specks for the dark, 256 x 256 (moved about at random, so it never looks the same twice) */
    function specks() { if (noise) return; const n = 256, d = new Uint8Array(n * n * 4); for (let k = 0; k < d.length; k += 4) { const v = 6 + Math.random() * 38 | 0, r = Math.random(); d[k] = v; d[k + 1] = v; d[k + 2] = v + 4; d[k + 3] = r * r * 255; } noise = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, noise); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST); }
    const corner = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, corner);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);

    function makeBatch(cap) {
      const data = new Float32Array(cap * STRIDE), buf = gl.createBuffer(), vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, corner);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
      const S = STRIDE * 4;
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, S, 0); gl.vertexAttribDivisor(1, 1);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, S, 16); gl.vertexAttribDivisor(2, 1);
      gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, S, 32); gl.vertexAttribDivisor(3, 1);
      gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 4, gl.FLOAT, false, S, 36); gl.vertexAttribDivisor(4, 1);
      gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 4, gl.FLOAT, false, S, 52); gl.vertexAttribDivisor(5, 1);
      gl.bindVertexArray(null);
      return {data, buf, vao, n: 0, cap};
    }
    const shadows = makeBatch(Math.min(maxSprites, 40000)), sprites = makeBatch(maxSprites), overlays = makeBatch(512), panes = makeBatch(1024);
    let tex = null, atlasW = 1, atlasH = 1, W = 1, H = 1, PX = 1, white = [0, 0];
    let stainTex = null, stainW = 1, stainH = 1;
    let lightTex = null, mapTex = null, lightOn = 0, lightX = [0, 0, 1], lightW = 0, lightH = 0, lightVer = -1;

    function put(b, x, y, w, h, u, v, uw, vh, depth, r, g, bl, a, st) {
      if (b.n >= b.cap) return;
      const d = b.data, o = b.n++ * STRIDE;
      d[o] = x; d[o + 1] = y; d[o + 2] = w; d[o + 3] = h;
      d[o + 4] = u; d[o + 5] = v; d[o + 6] = uw; d[o + 7] = vh;
      d[o + 8] = depth; d[o + 9] = r; d[o + 10] = g; d[o + 11] = bl; d[o + 12] = a;
      if (st) { d[o + 13] = st[0]; d[o + 14] = st[1]; d[o + 15] = st[2]; d[o + 16] = st[3]; }
      else { d[o + 13] = 0; d[o + 14] = 0; d[o + 15] = 0; d[o + 16] = 0; }
    }
    // nearest-first counting sort on 4096 depth buckets (stable, O(n))
    const counts = new Uint32Array(4097);
    function sortNearFirst(b) {
      const n = b.n; if (n < 2) return;
      const d = b.data, keys = b.keys || (b.keys = new Uint16Array(b.cap)), out = b.tmp || (b.tmp = new Float32Array(b.cap * STRIDE));
      counts.fill(0);
      for (let i = 0; i < n; i++) { let k = (d[i * STRIDE + 8] * 4095) | 0; k = k < 0 ? 0 : k > 4095 ? 4095 : k; keys[i] = k; counts[k + 1]++; }
      for (let k = 1; k <= 4096; k++) counts[k] += counts[k - 1];
      for (let i = 0; i < n; i++) { const o = counts[keys[i]]++ * STRIDE, s0 = i * STRIDE; for (let j = 0; j < STRIDE; j++) out[o + j] = d[s0 + j]; }
      b.data = out; b.tmp = d;
    }
    function draw(b) {
      if (!b.n) return;
      gl.bindVertexArray(b.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, b.buf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, b.data, 0, b.n * STRIDE);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, b.n);
    }

    const api = {
      gl,
      setAtlas(img) {
        if (!tex) tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);    // the UV maps are numbers, not colours
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        atlasW = img.width; atlasH = img.height;
      },
      /** replace part of the atlas (the player's look when clothes change) */
      updateAtlas(x, y, img) {
        if (!tex) return;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, gl.RGBA, gl.UNSIGNED_BYTE, img);
      },
      maxSize: Math.min(8192, gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096),
      setWhite(u, v) { white = [u, v]; },
      setStains(w, h, bytes) {
        if (!stainTex) stainTex = gl.createTexture();
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, stainTex);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
        for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.activeTexture(gl.TEXTURE0);
        stainW = w; stainH = h;
      },
      /** re-upload changed regions; read(x, y, w, h) returns their bytes */
      updateStains(rects, read) {
        if (!stainTex || !rects.length) return;
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, stainTex);
        for (const r of rects) gl.texSubImage2D(gl.TEXTURE_2D, 0, r.x, r.y, r.w, r.h, gl.RGBA, gl.UNSIGNED_BYTE, read(r.x, r.y, r.w, r.h));
        gl.activeTexture(gl.TEXTURE0);
      },
      begin(w, h, px = 1) { W = w; H = h; PX = px; shadows.n = 0; sprites.n = 0; overlays.n = 0; panes.n = 0; },
      shadow(x, y, w, h, u, v, a = 1) { put(shadows, x, y, w, h, u, v, w, h, 0.9998, 1, 1, 1, a); },
      /** lt: optional [r, g, b] light multiplier (0..1) from lighting.js */
      overlay(x, y, w, h, u, v, a = 1) { put(overlays, x, y, w, h, u, v, w, h, 0, 1, 1, 1, a); },
      /** lt: [r, g, b] light multiplier, or 'map' to be lit per pixel from the light map (setLight) */
      sprite(x, y, w, h, u, v, depth, st, lt) {
        if (lt === 'map') put(sprites, x, y, w, h, u, v, w, h, depth, 1, 1, 1, 2, st);
        else put(sprites, x, y, w, h, u, v, w, h, depth, lt ? lt[0] : 1, lt ? lt[1] : 1, lt ? lt[2] : 1, 1, st);
      },
      /** the same picture the other way round */
      mirror(x, y, w, h, u, v, depth, lt) { put(sprites, x, y, w, h, u + w, v, -w, h, depth, lt ? lt[0] : 1, lt ? lt[1] : 1, lt ? lt[2] : 1, 1, null); },
      rect(x, y, w, h, depth, c, map) { put(sprites, x, y, w, h, white[0] + 0.25, white[1] + 0.25, 0.5, 0.5, depth, c[0] / 255, c[1] / 255, c[2] / 255, map ? 2 : 1); },
      /** see-through things that stand in the scene (glass): behind what is in front of them, tinting what is behind */
      glass(x, y, w, h, depth, c, a) { put(panes, x, y, w, h, white[0] + 0.25, white[1] + 0.25, 0.5, 0.5, depth, c[0] / 255, c[1] / 255, c[2] / 255, a); },
      /** the light map for this frame (null = no lighting): map pixel = (logical px + off) * ... see lighting.js */
      setLight(img, offX = 0, offY = 0, scale = 1, lit = true) {
        mov = null; if (!img) { lightOn = 0; return; }
        if (!lightTex) lightTex = gl.createTexture();
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, lightTex);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        if (img.bytes) { if (img.ver !== lightVer) { lightVer = img.ver; if (img.width !== lightW || img.height !== lightH) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, img.width, img.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, img.bytes); else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, img.width, img.height, gl.RGBA, gl.UNSIGNED_BYTE, img.bytes); } }
        else { lightVer = -1; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); }
        for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.activeTexture(gl.TEXTURE0); mapTex = lightTex;
        lightOn = lit ? 1 : 0; lightX = [offX, offY, scale]; lightW = img.width; lightH = img.height;
      },
      /** lights that move, for this picture: L as lighting.js: moving() gives them, (ox, oy) where the light map begins, up: standing() */
      moving(L, ox, oy, res, up) { mov = L.length && lightTex ? {L, ox, oy, res, up} : null; },
      get whole() { return whole; }, get lamps() { return !!ML; },
      /** what can be seen from where you are: {bytes, width, height, ver} like the light map, or null: everything */
      setSee(img, offX = 0, offY = 0, scale = 1) {
        seeOn = !!img; if (!img) return; if (!seeTex) seeTex = gl.createTexture(); seeX = [offX, offY, scale]; if (img.ver === seeVer) return; seeVer = img.ver; gl.activeTexture(gl.TEXTURE0 + 11); gl.bindTexture(gl.TEXTURE_2D, seeTex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        if (img.width !== seeW || img.height !== seeH) { seeW = img.width; seeH = img.height; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, seeW, seeH, 0, gl.RGBA, gl.UNSIGNED_BYTE, img.bytes); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, seeW, seeH, gl.RGBA, gl.UNSIGNED_BYTE, img.bytes);
        gl.activeTexture(gl.TEXTURE0);
      },
      /** the ground of this picture: a canvas at (x, y), as light as the light map says or as it is */
      ground(img, x, y, lit) { under = [img, x, y, lit]; },
      /** by day: {roof: [canvas, version, x, y, w, h] or null, lamps: true if the light map holds what they add} */
      set day(v) { day = v; },
      get look() { return look; }, set look(v) { look = v; },
      /** what lies over the picture. {top, x, y: canvases as big as the ground; sky; grain: [dx, dy, strength]; dark; shade, dirt: canvases, inner: [x, y, w, h]; dirtK; rims: how strong the dark edges are: blast, shot at, aiming} */
      finish(o) {
        const BW = canvas.width, BH = canvas.height; gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND);
        const Q = O1; gl.useProgram(Q.P); gl.uniform2f(Q.view, W, H); gl.uniform4f(Q.at, o.x, o.y, o.top.width, o.top.height); pic(4, 'top', o.top, false); gl.uniform1i(Q.top, 4); if (o.sky) { pic(5, 'sky', o.sky, false, o.skyVer); const A = o.skyAt; gl.uniform4f(Q.skyAt, o.x + A[0], o.y + A[1], o.sky.width, o.sky.height); } gl.uniform1i(Q.sky, 5); gl.uniform1f(Q.skyOn, o.sky ? 1 : 0);
        const gr = o.grain && lightTex ? o.grain : null; gl.activeTexture(gl.TEXTURE6); if (gr) { specks(); gl.bindTexture(gl.TEXTURE_2D, noise); } gl.uniform1i(Q.noise, 6); gl.uniform4f(Q.grain, gr ? gr[0] : 0, gr ? gr[1] : 0, 0, gr ? gr[2] : 0); gl.uniform1f(Q.dark, o.dark || 0.45);
        gl.activeTexture(gl.TEXTURE2); if (lightTex) gl.bindTexture(gl.TEXTURE_2D, mapTex); gl.uniform1i(Q.l, 2); gl.uniform3f(Q.lx, lightX[0], lightX[1], lightX[2]); gl.uniform2f(Q.ls, lightW || 1, lightH || 1);
        if (o.shade) pic(7, 'shade', o.shade, false, o.shadeVer); gl.uniform1i(Q.shade, 7); gl.uniform1f(Q.shadeOn, o.shade ? 1 : 0); if (o.dirt) pic(8, 'dirt', o.dirt, false); gl.uniform1i(Q.dirt, 8); gl.uniform1f(Q.dirtOn, o.dirt ? o.dirtK : 0); const I = o.inner || [0, 0, 1, 1]; gl.uniform4f(Q.in, I[0], I[1], I[2], I[3]); const E = o.rims; gl.uniform3f(Q.dim, E ? E[0] : 0, E ? E[1] : 0, E ? E[2] : 0); gl.uniform1i(Q.scene, 9); seen(Q);
        if (look) { gl.activeTexture(gl.TEXTURE0 + 9); gl.bindTexture(gl.TEXTURE_2D, null); }          // (it's being drawn into: nothing may read from it yet)
        gl.uniform1i(Q.whole, look ? 1 : 0); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); all();
        if (look) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, BW, BH); gl.disable(gl.BLEND); gl.activeTexture(gl.TEXTURE0 + 9); gl.bindTexture(gl.TEXTURE_2D, scene.t);
          gl.uniform1i(Q.whole, 2); gl.uniformMatrix3fv(Q.m, false, look.m); gl.uniform3fv(Q.b, look.b); gl.uniform2f(Q.blur, look.blur || 0, look.soft || 0); gl.uniform1i(Q.taps, o.taps || 19); const t = look.twin; gl.uniform3f(Q.twin, t ? t[0] : 0, t ? t[1] : 0, t ? t[2] : 0); const b = look.bend; gl.uniform2f(Q.bend, b ? b[0] : 0, b ? b[1] : 0); all();
        }
        gl.activeTexture(gl.TEXTURE0); gl.bindVertexArray(null); gl.disable(gl.BLEND);
      },
      end() {
        if (mov) mapTex = moveLights(); const BW = Math.round(W * PX), BH = Math.round(H * PX);
        if (canvas.width !== BW || canvas.height !== BH) { canvas.width = BW; canvas.height = BH; }
        if (whole) gl.bindFramebuffer(gl.FRAMEBUFFER, look ? sceneBuf(BW, BH).f : null);
        gl.viewport(0, 0, BW, BH);
        if (whole) gl.clearColor(0.1, 0.14, 0.125, 1); else gl.clearColor(0, 0, 0, 0); gl.clearDepth(1);
        gl.depthMask(true);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        if (!tex) return;
        gl.useProgram(prog);
        gl.uniform2f(U.view, W, H); gl.uniform2f(U.atlas, atlasW, atlasH); gl.uniform1f(U.snap, PX);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(U.tex, 0);
        if (stainTex) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, stainTex); gl.activeTexture(gl.TEXTURE0); }
        gl.uniform1i(U.stainTex, 1); gl.uniform2f(U.stainSize, stainW, stainH);
        if (lightTex) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, mapTex); gl.activeTexture(gl.TEXTURE0); }
        gl.uniform1i(U.lightTex, 2); gl.uniform1f(U.lightOn, lightOn && lightTex ? 1 : 0);
        gl.uniform3f(U.lightX, lightX[0], lightX[1], lightX[2]); gl.uniform2f(U.lightSize, lightW, lightH);
        const sun = q => { const R = day && day.roof, l = day && day.lamps && lightTex; gl.uniform2f(q.day, R ? 1 : 0, l ? 1 : 0); if (R) { pic(10, 'roof', R[0], true, R[1]); gl.uniform4f(q.roof, R[2], R[3], R[4], R[5]); } if (l) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, mapTex); } gl.activeTexture(gl.TEXTURE0); };
        gl.uniform1i(U.roofTex, 10); sun(U); seen(U);
        const floor = () => {
          const [img, x, y, lit] = under; under = null; gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(false); gl.disable(gl.BLEND); gl.useProgram(G1.P); gl.uniform2f(G1.view, W, H); pic(3, 'ground', img, false); gl.uniform1i(G1.a, 3); gl.uniform4f(G1.at, x, y, img.width, img.height);
          const L = lit && lightTex; if (L) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, mapTex); } gl.uniform1i(G1.l, 2); gl.uniform3f(G1.lx, lightX[0], lightX[1], lightX[2]); gl.uniform2f(G1.ls, lightW || 1, lightH || 1); gl.uniform1i(G1.k, L ? 1 : 0); gl.uniform1i(G1.r, 10); sun(G1); seen(G1); all(); gl.activeTexture(gl.TEXTURE0); gl.useProgram(prog); gl.depthFunc(gl.LESS);
        };
        const lowly = () => { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniform1f(U.cut, 0.01); draw(shadows); };
        // pass 1: soft shadows on the ground (the whole picture: what stands about first, then the ground and the shadows only where nothing stands in front of them)
        if (!under) { gl.disable(gl.DEPTH_TEST); lowly(); }
        // pass 2: cut-out sprites, depth decides who is in front
        gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS);
        gl.uniform1f(U.cut, 0.5);
        sortNearFirst(sprites);
        draw(sprites);
        if (under) { floor(); lowly(); gl.depthMask(true); }
        // pass 2b: glass
        if (panes.n) { gl.enable(gl.BLEND); gl.depthMask(false); gl.uniform1f(U.cut, 0.01); draw(panes); gl.depthMask(true); }
        // pass 3: blended overlays on top of everything
        if (overlays.n) { gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.uniform1f(U.cut, 0.01); draw(overlays); }
        gl.bindVertexArray(null);
      },
      get count() { return shadows.n + sprites.n + overlays.n; }
    };
    return api;
  }

  global.SpriteGL = {create};
})(typeof window !== 'undefined' ? window : globalThis);
