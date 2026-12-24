/*
 * movement.js — the ONE place where movement feel is tuned. The player (game.js) and every
 * pathfinding agent (horde.js) read these numbers and use the same rules, so a change here
 * changes everyone.
 */
(function (global) {
  'use strict';
  const MOVE = {
    walk: 72, run: 128,                 // px/s
    zombieMult: 0.72,                   // tiki zombies walk at 72% of the player's walk (each has its own speed modifier on top)
    accelWalk: 720, accelRun: 430,      // px/s² (sprint builds up slower = momentum)
    friction: 680, runFriction: 520,    // px/s² when no input
    backMult: 0.6,                      // walking backwards (away from where you look)
    strafeMult: 0.85,                   // walking sideways to where you look
    forwardDot: 0.35,                   // |cos| threshold between forward / strafe / back
    skidMin: 92, skidDot: -0.35, skidDecel: 470, turnTime: 0.085, pushSpeed: 60,
    strideWalk: 34, strideRun: 54, strideBack: 24,   // px per animation cycle (feet stay planted)

    /** 0 = forward, 1 = strafe, 2 = backwards, for a move direction vs a look direction (both unit). */
    mode(ix, iy, ax, ay) {
      const d = ix * ax + iy * ay;
      return d < -this.forwardDot ? 2 : d <= this.forwardDot ? 1 : 0;
    },
    speedMult(mode) { return mode === 2 ? this.backMult : mode === 1 ? this.strafeMult : 1; },
    /** 4-way sprite row from a vector: 0 down, 1 left, 2 right, 3 up */
    dirOf(dx, dy) { return Math.abs(dx) > Math.abs(dy) * 1.05 ? (dx > 0 ? 2 : 1) : (dy > 0 ? 0 : 3); }
  };
  global.MOVE = MOVE;
})(typeof window !== 'undefined' ? window : globalThis);
