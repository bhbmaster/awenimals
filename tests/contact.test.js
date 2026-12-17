import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AnimationMixer, Box3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EDGE, Match, MAX_GAP, STEP } from '../src/combat.js';
import { separatePoses } from '../src/contact.js';
import { pets } from '../src/pets.js';

const index = id => pets.findIndex(pet => pet.id === id);
const duel = () => new Match(index('emmy'), index('micky'), 0, undefined, {
  cpu: [false, false], food: false,
});

test('each wall transfers all lost room to the free fighter in one tick', () => {
  for (const sign of [-1, 1]) for (const side of [0, 1]) {
    const match = duel();
    const wall = match.players[side], other = match.players[1 - side];
    wall.x = sign * EDGE;
    other.x = sign * (EDGE - .1);
    match.step();
    assert.equal(wall.x, sign * EDGE);
    assert.ok(Math.abs(Math.abs(other.x - wall.x) - 1.026) < 1e-9);
    other.x = -sign * EDGE;
    match.step();
    assert.ok(Math.abs(Math.abs(other.x - wall.x) - MAX_GAP) < 1e-9);
  }
});

test('Emmy can jump over a planted Micky and neither walks through the other on landing', () => {
  const match = duel();
  const [a, b] = match.players;
  a.x = -1.026;
  b.x = 0;
  match.cmd('up', 0);
  let crossed = false;
  for (let i = 0; i < 1.5 / STEP; i++) {
    match.step({ axis: crossed ? -1 : 1 }, STEP, { guard: true });
    assert.equal(b.x, 0);
    if (a.x > b.x + 1) crossed = true;
  }
  assert.ok(crossed);
  assert.equal(a.y, 0);
  assert.ok(a.x >= b.x + 1.026 - 1e-9);
});

test('landing progressively opens the gap, even when both are airborne', () => {
  const gaps = [.9, .84, .80, .76, .7].map(height => {
    const match = duel();
    const [a, b] = match.players;
    a.x = b.x = 0;
    a.y = .5 + height;
    b.y = .5;
    match.step();
    return b.x - a.x;
  });
  assert.equal(gaps[0], 0);
  assert.equal(gaps.at(-1), 1.026);
  for (let i = 1; i < gaps.length; i++) assert.ok(gaps[i] > gaps[i - 1]);
});

// Exercise real animated meshes, including the larger dog head scale.
async function fighter(id, side) {
  const pet = pets[index(id)];
  const file = readFileSync(new URL('../models/' + id + '.glb', import.meta.url));
  const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  const { scene: model, animations } = await new GLTFLoader().parseAsync(bytes, '');
  const j = {};
  model.traverse(o => { j[o.name] = o; });
  const mixer = new AnimationMixer(model);
  const [start, frames] = JSON.parse(j.Rig.userData.timings).jab;
  mixer.clipAction(animations[0]).play();
  mixer.setTime((start + .4 * frames) / 24);
  const size = pet.size * (pet.modelScale ?? 1);
  const x = -side * (.513 + .343 * size - .117);
  model.scale.set(side * size, size, size);
  j.head.scale.multiplyScalar(1 / (pet.modelScale ?? 1));
  model.rotation.y = side * 1.076;
  model.position.x = x;
  model.updateMatrixWorld();
  return { pet, j, size, model, x, y: 0, z: 0 };
}

test('opposing jab silhouettes separate on either side without changing hit reach', async () => {
  for (const id of ['micky', 'bender', 'enzo', 'barkleigh', 'harambe']) {
    const pair = await Promise.all([fighter(id, 1), fighter(id, -1)]);
    const players = [Object.freeze({ x: -.513 }), Object.freeze({ x: .513 })];
    const overlap = () => {
      const [left, right] = pair.map(rig => {
        rig.model.updateMatrixWorld();
        return new Box3().setFromObject(rig.j['head-face'], true);
      });
      return left.max.x - right.min.x;
    };
    assert.ok(overlap() > .1, id + ' starts in contact');
    const reverse = id === 'bender' || id === 'enzo';
    separatePoses(reverse ? pair.slice().reverse() : pair, reverse ? players.reverse() : players, STEP);
    assert.ok(overlap() < .04, id + ' clears the opposing face');
    for (const rig of pair) assert.equal(rig.model.position.x, rig.x);
    assert.ok(Math.abs(pair[0].x + pair[1].x) < 1e-6);
  }
});

test('an airborne crossover clears the lower pet in depth without swapping X offsets', async () => {
  const pair = await Promise.all([fighter('emmy', 1), fighter('micky', -1)]);
  const [a, b] = pair;
  const x = a.x;
  a.y = a.model.position.y = 1;
  separatePoses(pair, [{ x: 0 }, { x: 0 }], STEP);
  assert.equal(a.x, x);
  assert.ok(a.z < -.5);
  assert.equal(a.z, a.model.position.z);
  assert.equal(b.z, 0);
  const depth = a.z;
  separatePoses(pair, [{ x: 0 }, { x: 0 }], STEP, .5);
  assert.equal(a.z, depth, 'celebration entry does not add an existing leap twice');
});

test('the celebration can smoothly take over contact instead of snapping to the final pose', async () => {
  const pair = await Promise.all([fighter('enzo', 1), fighter('enzo', -1)]);
  const players = [{ x: -.513 }, { x: .513 }];
  const at = gain => {
    for (const [i, rig] of pair.entries()) {
      rig.x = rig.model.position.x = (i ? 1 : -1) * .75;
    }
    separatePoses(pair, players, STEP, gain);
    return pair[1].x - .75;
  };
  const full = at(1);
  assert.ok(full > 0);
  assert.ok(Math.abs(at(.5) - full / 2) < 1e-9);
  assert.equal(at(0), 0);
});
