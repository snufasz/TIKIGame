/* Sprite ragdolls for dead zombies.
 *
 * Each body is 8 point masses in 2.5D (ground x, y plus height z) moved by Verlet integration:
 *   head, shoulder L/R, pelvis, hand L/R, foot L/R
 * held together by distance constraints ("bones") and minimum-distance constraints (joint limits, so
 * limbs can't fold through the body). Points bounce on the ground, slide with friction and are pushed
 * out of walls. The body is drawn with 7 cut-out sprites (head, torso, skirt, 2 arms, 2 legs), each
 * picked from 16 pre-rotated frames (RotSprite) so pixels stay crisp at every angle.
 * When a body stops moving it freezes; frozen bodies are later "baked" into the ground (onBake).
 *
 *   const rd = new Ragdolls({tile, isSolid(tx, ty)});
 *   rd.spawn(x, y, vx, vy, face, variant, hitX, hitY, power);
 *   rd.impulse(x, y, r, force);   // kick bodies near an explosion (wakes frozen ones)
 *   rd.update(dt);
 *   rd.parts(i, out);             // 7 x [screenX, screenY, angleIndex, groundY] for drawing
 */
(function (global) {
  'use strict';
  const HEAD = 0, SHL = 1, SHR = 2, PEL = 3, HANDL = 4, HANDR = 5, FOOTL = 6, FOOTR = 7, NP = 8;
  const PART = {head: 0, torso: 1, skirt: 2, armL: 3, armR: 4, legL: 5, legR: 6}, NPARTS = 7;
  const STEP = 1 / 90, ITER = 5, GRAV = 640, DAMP = 0.996, GROUND_FRIC = 0.86, BOUNCE = 0.32;
  const REST_SPEED = 0.03, REST_TIME = 0.45, MAX_AGE = 6;
  const ANGLES = 16;

  // standing pose facing "down" (+y): [x, y, z]; right = -x so the sprites' left/right read naturally
  const POSE = [
    [0, 0.5, 30.5],             // head
    [4.5, 0, 21], [-4.5, 0, 21], // shoulders
    [0, 0, 11],                 // pelvis
    [5.5, 8, 15], [-5.5, 8, 15], // hands, reaching forward
    [2.5, 0, 0], [-2.5, 0, 0],  // feet
  ];
  /** bones of a body built in `pose`: [a, b, rest, stiffness]. The rest lengths come from the pose, so a body whose
   *  pose matches its sprites keeps every sprite joined to the next. */
  function bonesOf(pose) {
    const d3 = (a, b) => Math.hypot(pose[a][0] - pose[b][0], pose[a][1] - pose[b][1], pose[a][2] - pose[b][2]);
    const B = [
      [HEAD, SHL], [HEAD, SHR], [SHL, SHR], [SHL, PEL], [SHR, PEL],
      [SHL, HANDL], [SHR, HANDR], [PEL, FOOTL], [PEL, FOOTR],
    ].map(([a, b]) => [a, b, d3(a, b), 1]);
    B.push([HEAD, PEL, d3(HEAD, PEL), 0.5]);              // spine keeps the head roughly in line
    B.push([FOOTL, FOOTR, d3(FOOTL, FOOTR), 0.08]);       // legs drift apart only a little
    return B;
  }
  // [a, b, minDist]: joint limits, so arms and legs don't fold through the body (for the zombie's size; scaled
  // with the body's height for others)
  const LIMITS = [
    [HANDL, HEAD, 8], [HANDR, HEAD, 8], [HANDL, HANDR, 4], [FOOTL, FOOTR, 3.5],
    [FOOTL, SHL, 13], [FOOTR, SHR, 13], [FOOTL, HEAD, 20], [FOOTR, HEAD, 20], [HANDL, PEL, 5], [HANDR, PEL, 5],
  ];
  const FWD = [[0, 1], [-1, 0], [1, 0], [0, -1]];   // face index: down, left, right, up
  // collision half-size of each point against walls (the head sprite is the widest part)
  const PR = [4.5, 2.5, 2.5, 3, 2, 2, 2, 2];

  class Ragdolls {
    constructor(opts = {}) {
      this.max = opts.max || 700;
      this.tile = opts.tile || 16;
      this.isSolid = opts.isSolid || (() => false); this.isWet = opts.isWet || null;
      this.onBake = opts.onBake || null;
      this.frozenLife = opts.frozenLife || 4;      // seconds a frozen body stays a sprite before it is baked
      this.maxFrozen = opts.maxFrozen || 140;
      this.top = (opts.top || 1e9) * STEP;         // how fast anything may go up: a body that leaves the picture leaves only its shadow behind
      const n = this.max * NP, F = () => new Float32Array(n);
      this.x = F(); this.y = F(); this.z = F(); this.px = F(); this.py = F(); this.pz = F();
      this.variant = new Uint8Array(this.max);
      this.miss = new Uint8Array(this.max);       // parts cut off (bit per part): not drawn
      this.state = new Uint8Array(this.max);     // 1 moving, 2 frozen
      this.age = new Float32Array(this.max); this.rest = new Float32Array(this.max); this.frozenT = new Float32Array(this.max);
      this.lastAng = new Uint8Array(this.max * NPARTS);
      this.tag = new Float64Array(this.max);     // a living zombie knocked down: its uid (never baked, it gets up again)
      this.count = 0; this.acc = 0;
      this.stats = {moving: 0, frozen: 0, baked: 0, ms: 0};
      this.setPose(opts.pose || POSE, opts.hipK, opts.skirtOff);
    }

    /** the standing pose bodies are built in (8 x [side, forward, height], facing down), where the hips sit
     *  (fraction of the shoulder width) and how far below the pelvis the skirt / belt sprite is centred */
    setPose(pose, hipK = 0.25, skirtOff = 2.5) {
      this.pose = pose; this.bones = bonesOf(pose); this.hipK = hipK; this.skirtOff = skirtOff;
      const k = pose[HEAD][2] / POSE[HEAD][2];
      this.limits = LIMITS.map(([a, b, d]) => [a, b, d * k]);
      // lengths for drawing: the parts are laid out from the chest along the bones' directions with these fixed
      // lengths, so a bone the physics stretches for a moment (a hard kick) never opens a gap between sprites
      const d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), P = pose;
      const chest = [(P[SHL][0] + P[SHR][0]) / 2, (P[SHL][1] + P[SHR][1]) / 2, (P[SHL][2] + P[SHR][2]) / 2];
      const shW = d(P[SHL], P[SHR]), hip = [P[PEL][0] + (P[SHL][0] - P[SHR][0]) * hipK, P[PEL][1] + (P[SHL][1] - P[SHR][1]) * hipK, P[PEL][2] + (P[SHL][2] - P[SHR][2]) * hipK];
      this.rig = {halfSh: shW / 2, torso: d(chest, P[PEL]), neck: d(chest, P[HEAD]), hip: shW * hipK,
        arm: (d(P[SHL], P[HANDL]) + d(P[SHR], P[HANDR])) / 2, leg: d(hip, P[FOOTL])};
    }

    clear() { this.count = 0; this.stats.baked = 0; }

    spawn(x, y, vx, vy, face, variant, hitX, hitY, power = 1, miss = 0) {
      if (this.count >= this.max) this._bake(this._oldestFrozen() ?? 0);
      const r = this.count++, o = r * NP;
      const [fx, fy] = FWD[face] || FWD[0], rx = -fy, ry = fx;    // forward + sideways axes on the ground
      let hx = x - hitX, hy = y - hitY; const hl = Math.hypot(hx, hy);
      if (hl < 0.5) { const a = Math.random() * Math.PI * 2; hx = Math.cos(a); hy = Math.sin(a); } else { hx /= hl; hy /= hl; }
      const p = power * (0.85 + Math.random() * 0.3);
      for (let k = 0; k < NP; k++) {
        const [a, b, c] = this.pose[k], j = o + k;
        // pose rotated to the zombie's facing, plus a little noise so no two falls are the same
        this.x[j] = x + a * rx + b * fx + (Math.random() - 0.5) * 0.8;
        this.y[j] = y + a * ry + b * fy + (Math.random() - 0.5) * 0.8;
        this.z[j] = c;
        // velocity: what the zombie had + a shove away from the hit; the upper body takes most of it so the
        // body tips over and spins instead of sliding away upright
        const top = k === HEAD || k === SHL || k === SHR ? 1 : k === HANDL || k === HANDR ? 0.8 : k === PEL ? 0.45 : -0.15;
        const kick = (34 + 78 * top) * p, spin = (Math.random() - 0.5) * 40 * top;
        const vxk = vx * 0.7 + hx * kick + -hy * spin + (Math.random() - 0.5) * 24;
        const vyk = vy * 0.7 + hy * kick + hx * spin + (Math.random() - 0.5) * 24;
        const vzk = (k === FOOTL || k === FOOTR ? 6 : 30 + 50 * Math.max(0, top)) * p * (0.7 + Math.random() * 0.6);
        this.px[j] = this.x[j] - vxk * STEP; this.py[j] = this.y[j] - vyk * STEP; this.pz[j] = this.z[j] - vzk * STEP;
      }
      // a pose that starts inside a wall (zombie hugging it) is pulled in towards the body's centre
      for (let k = 0; k < NP; k++) {
        const j = o + k, rr = PR[k];
        for (let t = 0.75; t >= 0 && this._hit(this.x[j], this.y[j], rr); t -= 0.25) {
          const nx = x + (this.x[j] - x) * t, ny = y + (this.y[j] - y) * t;
          this.px[j] += nx - this.x[j]; this.py[j] += ny - this.y[j]; this.x[j] = nx; this.y[j] = ny;
        }
      }
      this.variant[r] = variant; this.miss[r] = miss; this.state[r] = 1; this.tag[r] = 0; this.age[r] = 0; this.rest[r] = 0; this.frozenT[r] = 0;
      this.lastAng.fill(0, r * NPARTS, r * NPARTS + NPARTS);
      return r;
    }

    /** push bodies near (x, y) away, e.g. a second shot into a pile of corpses */
    impulse(x, y, r, force) {
      const r2 = r * r;
      for (let i = 0; i < this.count; i++) {
        const o = i * NP, dx = this.x[o + PEL] - x, dy = this.y[o + PEL] - y, d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        const d = Math.sqrt(d2) || 1, f = force * (1 - d / r) * STEP;
        for (let k = 0; k < NP; k++) {
          const j = o + k, w = 0.6 + Math.random() * 0.8;
          this.px[j] -= dx / d * f * w; this.py[j] -= dy / d * f * w; this.pz[j] -= f * 0.5 * w;
        }
        this.state[i] = 1; this.rest[i] = 0; this.age[i] = Math.min(this.age[i], MAX_AGE - 2);
      }
    }

    update(dt) {
      const t0 = performance.now();
      this.acc = Math.min(this.acc + dt, STEP * 6);
      while (this.acc >= STEP) { this._step(); this.acc -= STEP; }
      let moving = 0, frozen = 0;
      for (let i = this.count - 1; i >= 0; i--) {
        if (this.state[i] === 2 && !this.tag[i]) {
          frozen++;
          this.frozenT[i] += dt;
          if (this.frozenT[i] > this.frozenLife) this._bake(i);
        } else moving++;
      }
      if (frozen > this.maxFrozen) for (let k = frozen - this.maxFrozen; k > 0; k--) { const i = this._oldestFrozen(); if (i == null) break; this._bake(i); frozen--; }
      Object.assign(this.stats, {moving, frozen, ms: performance.now() - t0});
    }

    _step() {
      const {x, y, z, px, py, pz} = this, g = GRAV * STEP * STEP, BONES = this.bones, LIMITS = this.limits;
      for (let i = 0; i < this.count; i++) {
        if (this.state[i] !== 1) continue;
        const o = i * NP;
        let maxV = 0;
        // integrate
        for (let k = 0; k < NP; k++) {
          const j = o + k;
          let vx = (x[j] - px[j]) * DAMP, vy = (y[j] - py[j]) * DAMP, vz = (z[j] - pz[j]) * DAMP; if (vz > this.top) vz = this.top;
          if (z[j] <= 0.05) { const q = this.isWet && this.isWet(x[j], y[j]) ? 0.6 : GROUND_FRIC; vx *= q; vy *= q; }
          px[j] = x[j]; py[j] = y[j]; pz[j] = z[j];
          x[j] += vx; y[j] += vy; z[j] += vz - g;
          if (z[j] < 0) { z[j] = 0; pz[j] = vz < -0.4 ? vz * BOUNCE : 0; }    // bounce: next step moves up by -vz*BOUNCE
          const v = vx * vx + vy * vy + vz * vz; if (v > maxV) maxV = v;
        }
        // constraints
        for (let it = 0; it < ITER; it++) {
          for (let b = 0; b < BONES.length; b++) {
            const B = BONES[b], a = o + B[0], c = o + B[1];
            const dx = x[c] - x[a], dy = y[c] - y[a], dz = z[c] - z[a], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-4;
            const k = (d - B[2]) / d * 0.5 * B[3];
            x[a] += dx * k; y[a] += dy * k; z[a] += dz * k; x[c] -= dx * k; y[c] -= dy * k; z[c] -= dz * k;
          }
          for (let b = 0; b < LIMITS.length; b++) {
            const L = LIMITS[b], a = o + L[0], c = o + L[1];
            const dx = x[c] - x[a], dy = y[c] - y[a], dz = z[c] - z[a], d2 = dx * dx + dy * dy + dz * dz;
            if (d2 >= L[2] * L[2]) continue;
            const d = Math.sqrt(d2) || 1e-4, k = (d - L[2]) / d * 0.5;
            x[a] += dx * k; y[a] += dy * k; z[a] += dz * k; x[c] -= dx * k; y[c] -= dy * k; z[c] -= dz * k;
          }
          for (let k = 0; k < NP; k++) { const j = o + k; if (z[j] < 0) z[j] = 0; }
        }
        // walls: the physics alone would let points sink into or through them (and nothing else stops them)
        for (let b = 0; b < 9; b++) this._boneWall(o + BONES[b][0], o + BONES[b][1]);
        for (let k = 0; k < NP; k++) this._wall(o + k, PR[k]);
        // settle -> freeze
        this.age[i] += STEP;
        if (maxV < REST_SPEED * REST_SPEED) this.rest[i] += STEP; else this.rest[i] = 0;
        if (this.rest[i] > REST_TIME || this.age[i] > MAX_AGE) {
          let low = true; for (let k = 0; k < NP; k++) if (z[o + k] > 1.5) { low = false; break; }
          if (low || this.age[i] > MAX_AGE + 2) {
            this.state[i] = 2; this.frozenT[i] = 0;
            for (let k = 0; k < NP; k++) { const j = o + k; px[j] = x[j]; py[j] = y[j]; pz[j] = z[j]; }
          }
        }
      }
    }

    /** does a box of half-size r at (x, y) touch a wall tile? */
    _hit(x, y, r) {
      const T = this.tile, x0 = Math.floor((x - r) / T), x1 = Math.floor((x + r) / T), y0 = Math.floor((y - r) / T), y1 = Math.floor((y + r) / T);
      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (this.isSolid(tx, ty)) return true;
      return false;
    }

    /** Point j (half-size r) against walls, resolved towards the side it came from, one axis at a time,
     *  so a point can never be pushed out on the far side of a wall. */
    _wall(j, r) {
      let x = this.x[j], y = this.y[j];
      if (!this._hit(x, y, r)) return;
      const T = this.tile, ox = this.px[j], oy = this.py[j];
      if (this._hit(x, oy, r)) {
        const vx = x - ox;
        x = vx > 0 ? Math.floor((x + r) / T) * T - r - 0.01 : (Math.floor((x - r) / T) + 1) * T + r + 0.01;
        this.px[j] = x + vx * 0.25;                 // into the wall: lose most of the speed, keep a small bounce
      }
      if (this._hit(x, y, r)) {
        const vy = y - oy;
        y = vy > 0 ? Math.floor((y + r) / T) * T - r - 0.01 : (Math.floor((y - r) / T) + 1) * T + r + 0.01;
        this.py[j] = y + vy * 0.25;
      }
      if (this._hit(x, y, r)) { x = ox; y = oy; this.px[j] = x; this.py[j] = y; }   // still stuck: stay where it was
      this.x[j] = x; this.y[j] = y;
    }

    /** a bone whose middle lies in a wall (bent around a corner) is moved out as a whole */
    _boneWall(a, b) {
      const T = this.tile, mx = (this.x[a] + this.x[b]) / 2, my = (this.y[a] + this.y[b]) / 2;
      const tx = Math.floor(mx / T), ty = Math.floor(my / T);
      if (!this.isSolid(tx, ty)) return;
      const lx = mx - tx * T, ly = my - ty * T;
      let best = Infinity, ax = 0, ay = 0;
      if (!this.isSolid(tx - 1, ty) && lx < best) { best = lx; ax = -lx - 0.5; ay = 0; }
      if (!this.isSolid(tx + 1, ty) && T - lx < best) { best = T - lx; ax = T - lx + 0.5; ay = 0; }
      if (!this.isSolid(tx, ty - 1) && ly < best) { best = ly; ax = 0; ay = -ly - 0.5; }
      if (!this.isSolid(tx, ty + 1) && T - ly < best) { best = T - ly; ax = 0; ay = T - ly + 0.5; }
      if (best === Infinity || best > 6) return;
      for (const j of [a, b]) { this.x[j] += ax; this.y[j] += ay; this.px[j] += ax; this.py[j] += ay; }
    }

    _oldestFrozen() {
      let best = null, t = -1;
      for (let i = 0; i < this.count; i++) if (this.state[i] === 2 && !this.tag[i] && this.frozenT[i] > t) { t = this.frozenT[i]; best = i; }
      return best;
    }

    _bake(i) {
      if (this.onBake) this.onBake(this, i);
      this.stats.baked++; this.remove(i);
    }
    remove(i) {
      // swap-remove
      const j = --this.count;
      if (i !== j) {
        const oi = i * NP, oj = j * NP;
        for (const a of [this.x, this.y, this.z, this.px, this.py, this.pz]) a.copyWithin(oi, oj, oj + NP);
        this.lastAng.copyWithin(i * NPARTS, j * NPARTS, j * NPARTS + NPARTS);
        this.variant[i] = this.variant[j]; this.miss[i] = this.miss[j]; this.tag[i] = this.tag[j]; this.state[i] = this.state[j]; this.age[i] = this.age[j];
        this.rest[i] = this.rest[j]; this.frozenT[i] = this.frozenT[j];
      }
    }

    /** ground y of the body (for draw order) */
    groundY(i) { return this.y[i * NP + PEL]; }
    height(i) { return this.z[i * NP + PEL]; }

    /** screen placement of the 7 parts: out[p] = [centreX, centreY, angleIndex, groundY] in world px (y already
     *  lifted by z). Directions come from the simulated points; lengths from the body's pose, laid out from the
     *  chest outwards, so neighbouring sprites always meet. */
    parts(i, out) {
      const o = i * NP, X = this.x, Y = this.y, Z = this.z, R = this.rig, v = this._v || (this._v = new Float64Array(3));
      // unit vector (dx, dy, dz) into v, or the fallback if it is too short
      const unit = (dx, dy, dz, fx, fy, fz) => { const l = Math.hypot(dx, dy, dz); if (l > 1e-4) { v[0] = dx / l; v[1] = dy / l; v[2] = dz / l; } else { v[0] = fx; v[1] = fy; v[2] = fz; } };
      const cx = (X[o + SHL] + X[o + SHR]) / 2, cy = (Y[o + SHL] + Y[o + SHR]) / 2, cz = (Z[o + SHL] + Z[o + SHR]) / 2;
      unit(X[o + SHL] - X[o + SHR], Y[o + SHL] - Y[o + SHR], Z[o + SHL] - Z[o + SHR], 1, 0, 0); const ax = v[0], ay = v[1], az = v[2];
      unit(X[o + PEL] - cx, Y[o + PEL] - cy, Z[o + PEL] - cz, 0, 0, -1); const dx = v[0], dy = v[1], dz = v[2];
      const pX = cx + dx * R.torso, pY = cy + dy * R.torso, pZ = cz + dz * R.torso;               // pelvis, drawn
      unit(X[o + HEAD] - cx, Y[o + HEAD] - cy, Z[o + HEAD] - cz, -dx, -dy, -dz);
      const hX = cx + v[0] * R.neck, hY = cy + v[1] * R.neck, hZ = cz + v[2] * R.neck;            // head, drawn
      const set = (p, x3, y3, z3, ex, ey, gy) => {                    // part centre (3D) and its direction on screen
        const a = i * NPARTS + p;
        if (Math.hypot(ex, ey) > 0.6) {
          // sprites point "down" when unrotated; angle index counts clockwise in 22.5 degree steps
          let th = Math.atan2(-ex, ey); if (th < 0) th += Math.PI * 2;
          this.lastAng[a] = Math.round(th / (Math.PI * 2) * ANGLES) % ANGLES;
        }
        const e = out[p]; e[0] = x3; e[1] = y3 - z3; e[2] = this.lastAng[a]; e[3] = gy;
      };
      // screen direction from (x1, y1, z1) to (x2, y2, z2): dx, dy - dz
      set(PART.head, hX, hY, hZ, cx - hX, (cy - cz) - (hY - hZ), Y[o + HEAD]);
      const tex = pX - cx, tey = (pY - pZ) - (cy - cz);
      set(PART.torso, (cx + pX) / 2, (cy + pY) / 2, (cz + pZ) / 2, tex, tey, (Y[o + SHL] + Y[o + SHR] + 2 * Y[o + PEL]) / 4);
      set(PART.skirt, pX + dx * this.skirtOff, pY + dy * this.skirtOff, pZ + dz * this.skirtOff, tex, tey, Y[o + PEL]);
      for (const [side, SH, HAND, part] of [[1, SHL, HANDL, PART.armL], [-1, SHR, HANDR, PART.armR]]) {
        const sX = cx + ax * R.halfSh * side, sY = cy + ay * R.halfSh * side, sZ = cz + az * R.halfSh * side;
        unit(X[o + HAND] - sX, Y[o + HAND] - sY, Z[o + HAND] - sZ, dx, dy, dz);
        const eX = sX + v[0] * R.arm, eY = sY + v[1] * R.arm, eZ = sZ + v[2] * R.arm;
        set(part, (sX + eX) / 2, (sY + eY) / 2, (sZ + eZ) / 2, eX - sX, (eY - eZ) - (sY - sZ), (Y[o + SH] + Y[o + HAND]) / 2);
      }
      for (const [side, FOOT, part] of [[1, FOOTL, PART.legL], [-1, FOOTR, PART.legR]]) {
        const sX = pX + ax * R.hip * side, sY = pY + ay * R.hip * side, sZ = pZ + az * R.hip * side;
        unit(X[o + FOOT] - sX, Y[o + FOOT] - sY, Z[o + FOOT] - sZ, dx, dy, dz);
        const eX = sX + v[0] * R.leg, eY = sY + v[1] * R.leg, eZ = sZ + v[2] * R.leg;
        set(part, (sX + eX) / 2, (sY + eY) / 2, (sZ + eZ) / 2, eX - sX, (eY - eZ) - (sY - sZ), (sY + Y[o + FOOT]) / 2);
      }
      return out;
    }
  }

  Ragdolls.PART = PART; Ragdolls.NPARTS = NPARTS; Ragdolls.NP = NP;
  // draw order, back to front: legs, skirt, torso, arms, head
  Ragdolls.ORDER = [PART.legL, PART.legR, PART.skirt, PART.torso, PART.armL, PART.armR, PART.head];
  global.Ragdolls = Ragdolls;
})(typeof window !== 'undefined' ? window : globalThis);
