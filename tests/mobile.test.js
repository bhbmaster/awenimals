import test from 'node:test';
import assert from 'node:assert/strict';
import { screenMode } from '../src/mobile.js';

test('phones keep touch controls when rotated or paired with a mouse', () => {
  const screen = { width: 390, height: 844 };
  assert.deepEqual(screenMode(390, 804, true, 5, screen), { touch: true, phone: true, rotate: true });
  assert.deepEqual(screenMode(844, 346, false, 5, screen), { touch: true, phone: true, rotate: false });
});
test('narrow split-screen tablets can play upright', () => {
  assert.deepEqual(screenMode(350, 980, true, 10, { width: 768, height: 1024 }), {
    touch: true,
    phone: false,
    rotate: false,
  });
});
test('a narrow desktop window with a mouse stays on keyboard controls', () => {
  assert.deepEqual(screenMode(390, 844, false, 0, { width: 390, height: 844 }), {
    touch: false,
    phone: false,
    rotate: false,
  });
});
test('a browser without screen dimensions falls back to viewport size', () => {
  assert.equal(screenMode(360, 640, true, 1, { width: 0, height: 0 }).rotate, true);
  assert.equal(screenMode(640, 360, true, 1).rotate, false);
});
