'use strict';

(function (root) {
  const FIXED_DT = 1 / 60;
  const W = 360;
  const H = 440;
  const BALL_R = 7;
  const PEG_R = 4.5;
  const GRAVITY = 520;
  const BALLS_PER_ROUND = 10;
  const SLOTS = 7; // bottom score slots
  const SLOT_POINTS = [50, 100, 200, 500, 200, 100, 50];

  function createPegs() {
    const pegs = [];
    const rows = 7;
    const topY = 104;
    const rowGap = 36;
    const playW = W - 44; // leave right launcher channel (x: 320..360)
    for (let r = 0; r < rows; r++) {
      const cols = r % 2 === 0 ? 6 : 7;
      const margin = r % 2 === 0 ? 34 : 20;
      const step = (playW - margin * 2) / (cols - 1);
      for (let c = 0; c < cols; c++) {
        pegs.push({
          x: margin + c * step,
          y: topY + r * rowGap,
          lit: 0
        });
      }
    }
    return pegs;
  }

  function createInitialState() {
    return {
      status: 'playing', // 'playing' | 'ended'
      pegs: createPegs(),
      ballsLeft: BALLS_PER_ROUND,
      ball: null, // { x, y, vx, vy, inLane }
      score: 0,
      litSlots: new Array(SLOTS).fill(false), // bingo bonus when 3 adjacent slots are lit
      bingoCount: 0,
      lastSlot: -1,
      lastPoints: 0,
      events: []
    };
  }

  function launch(state, power = 0.7) {
    if (state.status !== 'playing' || state.ball || state.ballsLeft <= 0) return false;
    const pwr = Math.max(0.25, Math.min(1.0, power));
    state.ballsLeft -= 1;
    // Launch up the right chute; even minimum power (0.25) clears y=34 (v_min = sqrt(2*520*370) ~= 620.3)
    const speedY = -(660 + pwr * 220);
    state.ball = {
      x: W - 20,
      y: H - 36,
      vx: 0,
      vy: speedY,
      inLane: true,
      launchPower: pwr
    };
    state.events.push({ type: 'launch', power: pwr });
    return true;
  }

  function stepFixed(state, dt = FIXED_DT) {
    state.events = [];
    for (const p of state.pegs) {
      if (p.lit > 0) p.lit = Math.max(0, p.lit - dt * 3);
    }

    if (state.status !== 'playing' || !state.ball) return state;

    const b = state.ball;
    const playRight = W - 40;

    if (b.inLane) {
      b.vy += GRAVITY * dt;
      b.y += b.vy * dt;
      if (b.y <= 34) {
        b.y = 34;
        b.inLane = false;
        // Convert remaining upward momentum + power into leftward horizontal arc across top
        b.vx = -(150 + b.launchPower * 210);
        b.vy = 20;
      } else if (b.vy > 0 && b.y > H - 36) {
        // Safety fallback: always clear the chute if velocity was damped
        b.y = H - 36;
        b.vy = -680;
      }
      return state;
    }

    b.vy += GRAVITY * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    // Playfield walls
    if (b.x < BALL_R + 6) { b.x = BALL_R + 6; b.vx = Math.abs(b.vx) * 0.72; }
    else if (b.x > playRight - BALL_R) { b.x = playRight - BALL_R; b.vx = -Math.abs(b.vx) * 0.72; }
    if (b.y < BALL_R + 6) { b.y = BALL_R + 6; b.vy = Math.abs(b.vy) * 0.65; }

    // Peg collisions
    for (const p of state.pegs) {
      const dx = b.x - p.x;
      const dy = b.y - p.y;
      const dist = Math.hypot(dx, dy);
      const minDist = BALL_R + PEG_R;
      if (dist > 0.001 && dist < minDist) {
        const nx = dx / dist;
        const ny = dy / dist;
        b.x = p.x + nx * minDist;
        b.y = p.y + ny * minDist;
        const dot = b.vx * nx + b.vy * ny;
        if (dot < 0) {
          const nudge = Math.abs(nx) < 0.05 ? (nx < 0 ? -14 : 14) : 0;
          b.vx = (b.vx - 2 * dot * nx) * 0.76 + nudge;
          b.vy = (b.vy - 2 * dot * ny) * 0.76;
          p.lit = 1;
          state.events.push({ type: 'peg' });
        }
      }
    }

    // Bottom slot capture
    if (b.y >= H - 30) {
      const slotW = playRight / SLOTS;
      const slotIdx = Math.max(0, Math.min(SLOTS - 1, Math.floor(b.x / slotW)));
      let pts = SLOT_POINTS[slotIdx];
      state.litSlots[slotIdx] = true;

      // Check 3-in-a-row bingo lights!
      let bingo = false;
      for (let i = 0; i <= SLOTS - 3; i++) {
        if (state.litSlots[i] && state.litSlots[i + 1] && state.litSlots[i + 2]) {
          bingo = true;
          state.litSlots[i] = state.litSlots[i + 1] = state.litSlots[i + 2] = false;
          state.bingoCount += 1;
          pts += 500;
          break;
        }
      }

      state.score += pts;
      state.lastSlot = slotIdx;
      state.lastPoints = pts;
      state.ball = null;
      state.events.push({ type: bingo ? 'bingo' : 'slot', slot: slotIdx, pts });

      if (state.ballsLeft <= 0) {
        state.status = 'ended';
        state.events.push({ type: 'ended', score: state.score });
      }
    }

    return state;
  }

  const api = {
    FIXED_DT,
    W,
    H,
    BALL_R,
    PEG_R,
    SLOTS,
    SLOT_POINTS,
    BALLS_PER_ROUND,
    createInitialState,
    launch,
    stepFixed
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PinballLineEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
