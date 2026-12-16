import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { beam } from '../src/arsenal.js';
import { PARRY_WINDOW, STEP } from '../src/combat.js';
import { Effects } from '../src/fx.js';
import { drawSuper } from '../src/superfx.js';

const [start, dur] = beam.stats;

function render(fx, dir, state) {
  fx.clear();
  const move = { name: beam.name, start, dur, age: 0.64, ...state };
  drawSuper(fx, { x: 0, y: 0, dir, move }, { x: 5.5 * dir, y: 0 });
  for (const layer of [fx.ink, fx.light])
    assert.ok(layer.buffer.array.subarray(0, layer.count).every(Number.isFinite));
  const { position, color } = fx.ink.mesh.geometry.attributes;
  // Sample below the charging orb for the shield, and between both pets
  // for the column. The sparks at the tip can travel past the target.
  let rim = 0, tint = 0, alpha = 0, reach = 0;
  const middle = [];
  for (let i = 0; i < fx.ink.count / 7; i++) {
    const x = dir * position.getX(i), y = position.getY(i);
    if (x < 1 && y < 0.25) {
      rim = Math.max(rim, x);
      tint += color.getZ(i) - color.getX(i);
      alpha = Math.max(alpha, color.getW(i));
    }
    if (2 < x && x < 3) middle.push(y);
    reach = Math.max(reach, x);
  }
  return { rim, tint, alpha, reach, span: middle.length ? Math.max(...middle) - Math.min(...middle) : 0 };
}

test('the forward shield shows the guard window and fades gold after a deflection', (t) => {
  const fx = new Effects(new Scene());
  t.after(() => fx.dispose());
  for (const dir of [-1, 1]) for (const reduced of [true, false]) {
    fx.motion = { matches: reduced };
    const frame = (state) => render(fx, dir, state);
    for (const guardWindow of [PARRY_WINDOW, STEP]) {
      const guard = frame({ guardWindow });
      assert.ok(guard.rim > 0 && guard.tint > 0);
    }
    assert.equal(frame({ guardWindow: 0 }).rim, 0);
    assert.equal(frame({ guardWindow: STEP, age: start }).rim, 0);
    const hit = frame({ deflected: beam.deflectTime });
    const fade = frame({ deflected: beam.deflectTime / 2 });
    assert.ok(hit.tint < 0 && fade.tint < 0 && fade.alpha < hit.alpha);
    assert.equal(fade.rim > hit.rim, !reduced);
    assert.equal(frame({ deflected: 0 }).rim, 0);
  }
});

test('a weakened shot narrows the column but still reaches the rival', (t) => {
  const fx = new Effects(new Scene());
  t.after(() => fx.dispose());
  for (const dir of [-1, 1]) {
    const age = start + beam.gap;
    const full = render(fx, dir, { age });
    const weak = render(fx, dir, { age, weakened: true });
    assert.ok(weak.span > 0 && weak.span < full.span);
    assert.ok(weak.reach > 5);
  }
});
