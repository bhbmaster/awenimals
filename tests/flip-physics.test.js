import test from 'node:test';
import assert from 'node:assert/strict';
import { Object3D, Vector3 } from 'three';
import { pivotAtBelly, somersault } from '../src/world.js';

test('a deciding hit halfway through a flip leaves the belly at the same world point', () => {
  for (const [id, height] of [['bender', .84], ['kitty', .94]]) {
    const size = .93;
    const model = new Object3D();
    const floor = new Vector3(-1.1, 1.4, -.35);
    const offset = new Vector3(0, height * size, 0);
    const expected = floor.clone().add(offset);
    for (const spin of [1, -1]) for (let i = 0; i <= 12; i++) {
      model.position.copy(floor);
      model.rotation.set(spin * Math.PI * i / 12, spin * .63, .19, 'YXZ');
      pivotAtBelly({ model, pet: { id }, size });
      assert.ok(model.localToWorld(offset.clone()).distanceTo(expected) < 1e-6);
    }
  }
});

function turn(flip, travel) {
  const j = {};
  for (const side of ['L', 'R']) {
    for (const bone of ['arm', 'elbow', 'wrist', 'paw', 'foot', 'shin', 'hock', 'toe'])
      j[bone + side] = new Object3D();
  }
  const rig = { j, lastTravel: null, turnStart: 0, tumble: 0 };
  somersault(rig, { y: 1, flip }, 1 / 60, travel, false);
  return rig;
}

// A rotation of -π looks identical to +π. Compare the visible step,
// including across the wrap, rather than subtracting the raw angles.
const delta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

test('a hit near inversion carries the spin through in both directions', () => {
  for (const dir of [-1, 1]) for (const phase of [.44, .49, .54]) {
    const rig = turn(dir, phase);
    const first = rig.tumble;
    const paw = rig.j.pawL.quaternion.clone();
    const hit = Object.freeze({ y: 1, flip: 0 });
    const tuck = somersault(rig, hit, 1 / 60, null, false);
    assert.ok(tuck > .8 && tuck < 1, 'ease out of the tucked posture');
    assert.ok(delta(first, rig.tumble) * dir > 0, 'no sudden reversal');
    assert.ok(Math.abs(delta(first, rig.tumble)) <= .401);
    assert.ok(paw.equals(rig.j.pawL.quaternion), 'let the mixer unfold the limbs once');
    for (let frame = 0; frame < 15; frame++) {
      const before = rig.tumble;
      somersault(rig, hit, 1 / 60, null, false);
      assert.ok(Math.abs(delta(before, rig.tumble)) <= .401);
    }
    assert.equal(rig.tumble, 0);
  }
});

test('air-attack recovery is consistent at 30, 60 and 120 Hz, including a paused frame', () => {
  const values = [30, 60, 120].map(hz => {
    const rig = turn(1, .49);
    const dive = { y: .5, flip: 0 };
    for (let i = 0; i < hz / 10; i++) somersault(rig, dive, 1 / hz, null, false);
    const angle = rig.tumble;
    somersault(rig, dive, 0, null, false);
    assert.equal(rig.tumble, angle);
    assert.equal(somersault(rig, { y: 0, flip: 0 }, 1 / hz, null, false), 0);
    assert.equal(rig.tumble, 0);
    return angle;
  });
  assert.ok(Math.max(...values) - Math.min(...values) < 1e-9);
});

test('an air hop can restart the turn before recovery finishes', () => {
  const rig = turn(-1, .49);
  somersault(rig, { y: 1, flip: 0 }, 1 / 60, null, false);
  const before = rig.tumble;
  somersault(rig, { y: 1, flip: 1 }, 1 / 60, 0, false);
  assert.ok(Math.abs(delta(before, rig.tumble)) < 1e-9);
  somersault(rig, { y: .05, flip: 1 }, 1 / 60, 1, false);
  assert.equal(rig.tumble, 2 * Math.PI);
});
