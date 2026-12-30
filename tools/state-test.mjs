import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Engine = require('../engine.js');

test('full power sweep (0.25..1.0) exits chute without soft-lock and completes 10-ball round', () => {
  const s = Engine.createInitialState();
  const powers = [0.25, 0.3, 0.35, 0.4, 0.45, 0.55, 0.65, 0.75, 0.85, 1.0];
  for (const p of powers) {
    assert.equal(Engine.launch(s, p), true);
    for (let i = 0; i < 900 && s.ball; i++) Engine.stepFixed(s);
    assert.equal(s.ball, null, `Ball launched at power=${p} must exit chute and land in a slot`);
  }
  assert.equal(s.ballsLeft, 0);
  assert.equal(s.status, 'ended');
  assert.ok(s.score >= 500);
});

test('lighting 3 adjacent slots awards +500 bingo bonus and clears those 3 lights', () => {
  const s = Engine.createInitialState();
  s.litSlots[2] = true;
  s.litSlots[3] = true;
  const slotW = (Engine.W - 40) / Engine.SLOTS;
  s.ball = { x: slotW * 4.5, y: Engine.H - 32, vx: 0, vy: 120, inLane: false, launchPower: 0.5 };
  Engine.stepFixed(s);
  assert.equal(s.bingoCount, 1);
  assert.equal(s.score, Engine.SLOT_POINTS[4] + 500);
  assert.equal(s.litSlots[2], false);
  assert.equal(s.litSlots[3], false);
  assert.equal(s.litSlots[4], false);
});
