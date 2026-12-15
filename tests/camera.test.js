import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, MAX_GAP, START_GAP } from '../src/combat.js';
import { cameraDistance } from '../src/world.js';

test('a wide opening, a close melee and a smooth pullback at every aspect', () => {
  const [a, b] = new Match(8, 3, 1).players;
  assert.equal(b.x - a.x, START_GAP);
  assert.ok(MAX_GAP > 1.5 * 5.09);
  for (const aspect of [1 / 1.13, 1, 4 / 3, 16 / 10, 16 / 9, 21 / 9]) {
    const close = cameraDistance(1.026, aspect);
    if (aspect >= 16 / 10) {
      const previous = Math.max(5.23 + (3.04 - 1.49) * 0.482, (3.04 + 3.17) / (aspect * 0.533));
      assert.ok(Math.abs(previous / cameraDistance(START_GAP, aspect) - 0.75) < 0.004);
    }
    if (aspect >= 16 / 9) assert.equal(close, 5.23);
    let last = close;
    for (let dist = 1.036; dist <= MAX_GAP; dist += 0.01) {
      const depth = cameraDistance(dist, aspect);
      assert.ok(depth >= last - 1e-7 && depth - last < 0.05, 'No zoom jumps or reversals');
      assert.ok(depth * aspect * 0.533 >= dist + 2.69, 'Keep a margin for tails on both sides');
      assert.ok(cameraDistance(dist, aspect, 2.9) >= depth);
      last = depth;
    }
    assert.ok(last > 1.65 * close && last < 22.5);
  }
});
