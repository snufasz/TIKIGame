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
  o = vec4(c.rgb * c.a, c.a);
}`;
  const STRIDE = 17;   // rect4 uv4 depth1 tint4 stain4

  function compile(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(s));
    return s;
  }

  function create(canvas, maxSprites = 80000) {
    const gl = canvas.getContext('webgl2', {alpha: true, premultipliedAlpha: true, antialias: false, depth: true, preserveDrawingBuffer: false, powerPreference: 'high-performance'});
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
               lightX: gl.getUniformLocation(prog, 'u_lightX'), lightSize: gl.getUniformLocation(prog, 'u_lightSize')};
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
    let lightTex = null, lightOn = 0, lightX = [0, 0, 1], lightW = 1, lightH = 1;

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
      shadow(x, y, w, h, u, v, a = 1) { put(shadows, x, y, w, h, u, v, w, h, 0.5, 1, 1, 1, a); },
      /** lt: optional [r, g, b] light multiplier (0..1) from lighting.js */
      overlay(x, y, w, h, u, v, a = 1) { put(overlays, x, y, w, h, u, v, w, h, 0, 1, 1, 1, a); },
      /** lt: [r, g, b] light multiplier, or 'map' to be lit per pixel from the light map (setLight) */
      sprite(x, y, w, h, u, v, depth, st, lt) {
        if (lt === 'map') put(sprites, x, y, w, h, u, v, w, h, depth, 1, 1, 1, 2, st);
        else put(sprites, x, y, w, h, u, v, w, h, depth, lt ? lt[0] : 1, lt ? lt[1] : 1, lt ? lt[2] : 1, 1, st);
      },
      rect(x, y, w, h, depth, c, map) { put(sprites, x, y, w, h, white[0] + 0.25, white[1] + 0.25, 0.5, 0.5, depth, c[0] / 255, c[1] / 255, c[2] / 255, map ? 2 : 1); },
      /** see-through things that stand in the scene (glass): behind what is in front of them, tinting what is behind */
      glass(x, y, w, h, depth, c, a) { put(panes, x, y, w, h, white[0] + 0.25, white[1] + 0.25, 0.5, 0.5, depth, c[0] / 255, c[1] / 255, c[2] / 255, a); },
      /** the light map for this frame (null = no lighting): map pixel = (logical px + off) * ... see lighting.js */
      setLight(img, offX = 0, offY = 0, scale = 1) {
        if (!img) { lightOn = 0; return; }
        if (!lightTex) lightTex = gl.createTexture();
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, lightTex);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.activeTexture(gl.TEXTURE0);
        lightOn = 1; lightX = [offX, offY, scale]; lightW = img.width; lightH = img.height;
      },
      end() {
        const BW = Math.round(W * PX), BH = Math.round(H * PX);
        if (canvas.width !== BW || canvas.height !== BH) { canvas.width = BW; canvas.height = BH; }
        gl.viewport(0, 0, BW, BH);
        gl.clearColor(0, 0, 0, 0); gl.clearDepth(1);
        gl.depthMask(true);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        if (!tex) return;
        gl.useProgram(prog);
        gl.uniform2f(U.view, W, H); gl.uniform2f(U.atlas, atlasW, atlasH); gl.uniform1f(U.snap, PX);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(U.tex, 0);
        if (stainTex) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, stainTex); gl.activeTexture(gl.TEXTURE0); }
        gl.uniform1i(U.stainTex, 1); gl.uniform2f(U.stainSize, stainW, stainH);
        if (lightTex) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, lightTex); gl.activeTexture(gl.TEXTURE0); }
        gl.uniform1i(U.lightTex, 2); gl.uniform1f(U.lightOn, lightOn && lightTex ? 1 : 0);
        gl.uniform3f(U.lightX, lightX[0], lightX[1], lightX[2]); gl.uniform2f(U.lightSize, lightW, lightH);
        // pass 1: soft shadows on the ground
        gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.uniform1f(U.cut, 0.01);
        draw(shadows);
        // pass 2: cut-out sprites, depth decides who is in front
        gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS);
        gl.uniform1f(U.cut, 0.5);
        sortNearFirst(sprites);
        draw(sprites);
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
