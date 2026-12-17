import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { advanceGait, applyGait } from '../src/gait.js';
import { pets } from '../src/pets.js';

// Sample the actual exported timeline. Comparing joint controls with the same
// clip at the same phase catches a changed stride, rig scale or missing foot.
async function load(pet) {
  const bytes = readFileSync(new URL('../models/' + pet.id + '.glb', import.meta.url));
  const { scene: model, animations } = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '',
  );
  const j = {};
  model.traverse(node => j[node.name] = node);
  const times = JSON.parse(j.Rig.userData.timings);
  const tracks = animations[0].tracks.filter(track => !track.name.endsWith('.scale')).map(track => {
    const [node, property] = track.name.split('.');
    return [j[node][property], track.createInterpolant()];
  });
  const size = pet.size * (pet.modelScale ?? 1);
  model.scale.setScalar(size);
  return {
    j, model, pet, size, step: 0, rot: 1,
    play(clip, phase) {
      const [first, frames] = times[clip];
      for (const [target, sample] of tracks)
        target.fromArray(sample.evaluate((first + phase * frames) / 24));
      j.head.rotation.set(0, 0, 0);
    },
  };
}

function lengths(r) {
  const result = [];
  for (const limb of r.gait.limbs) {
    if (!limb.pad) continue;
    const { root, joint, ankle, pad } = limb;
    result.push(root.position.distanceTo(joint.position), joint.position.distanceTo(ankle.position),
      ankle.position.distanceTo(pad.position));
  }
  const tail = r.gait.tail;
  for (let i = 1; i < tail.length; i++)
    result.push(tail[i - 1].position.distanceTo(tail[i].position));
  return result;
}

test('planted feet stay fixed in the arena on a walk, retreat and dash for each real rig', async () => {
  const angles = { emmy: .716, pesto: .854, kitty: .414, moo: 1.086 };
  for (const pet of pets) {
    const r = await load(pet);
    for (const [dir, pace, dash] of [[1, 1, 0], [-1, -.5, 0], [1, 1, .18]]) {
      r.rot = dir;
      r.model.scale.x = dir * r.size;
      const p = { dir, x: 0, walk: pace * dir * pet.speed, dash };
      const dt = 1 / 60, clip = dash ? 'dash' : 'stride';
      const last = new Map();
      let plants = 0;
      for (let frame = 0; frame < 78; frame++) {
        p.x += (dash ? 6.9 : p.walk) * dt;
        advanceGait(r, p, dt, true);
        r.play(clip, r.step);
        r.model.position.x = p.x;
        r.model.rotation.y = dir * (angles[pet.id] ?? 1.076);
        const before = lengths(r);
        applyGait(r, p, clip);
        const after = lengths(r);
        assert.ok(after.every((length, i) => Math.abs(length - before[i]) < 1e-6),
          pet.id + ' maintains bone lengths');
        // Check against stage coordinates independently of the solver's
        // own contact flag. Wait through the initial transition into a walk.
        if (frame < 18) continue;
        r.model.updateMatrixWorld();
        for (const { pad, rest } of r.gait.limbs) {
          if (!pad || rest.y > .2) continue;
          const point = pad.position.y - rest.y < .006 ? pad.getWorldPosition(new Vector3()) : null;
          const previous = last.get(pad);
          if (previous && point) {
            plants++;
            assert.ok(Math.hypot(previous.x - point.x, previous.z - point.z) < .003,
              pet.id + ' ' + clip + ' ' + pad.name + ' slipped');
          }
          last.set(pad, point);
        }
      }
      assert.ok(plants > 10, pet.id + ' makes sustained ground contact');
    }
  }
});

test('step phase follows distance across frame rates, stalls, resets and chase choreography', async () => {
  const r = await load(pets[2]);
  const p = { dir: 1, walk: 2, x: 0 };
  function simulate(rate) {
    r.step = p.x = 0;
    delete r.gait;
    for (let f = 1; f <= rate; f++) {
      p.x = 2 * f / rate;
      advanceGait(r, p, 1 / rate, true);
      if (f === 1) assert.ok(r.step > 0 && r.step < .1, 'first step advances forward');
    }
    return r.step;
  }
  assert.ok(Math.abs(simulate(30) - simulate(144)) < 1e-10);
  const held = r.step;
  advanceGait(r, p, 1 / 60, true);
  p.x = -3;
  advanceGait(r, p, 1 / 60, true);
  advanceGait(r, p, 0, true);
  assert.equal(r.step, held);
  p.performanceWalk = true;
  advanceGait(r, p, 1 / 60, true);
  assert.notEqual(r.step, held);
});

test('landing compresses the chest before the hips and restores the sample before a cancel', async () => {
  const r = await load(pets[2]);
  const p = { x: 0, dir: 1, walk: 0, landing: 1 };
  advanceGait(r, p, 1 / 60, false);
  r.play('idle', 0);
  const { rib, pelvis, pawL } = r.j;
  const y = rib.position.y, hips = pelvis.position.y, paw = pawL.position.clone();
  applyGait(r, p, 'idle');
  assert.ok(y - rib.position.y > hips - pelvis.position.y);
  assert.ok(hips > pelvis.position.y);
  assert.ok(paw.distanceTo(pawL.position) < 1e-6);
  advanceGait(r, p, 1 / 60, false);
  assert.equal(rib.position.y, y);
  assert.equal(pelvis.position.y, hips);
});

test('a grounded strike can brace the rear paw without retiming a flip', async () => {
  const r = await load(pets[2]);
  const p = { x: 0, dir: 1, walk: 0, move: { name: 'jab', start: .08, dur: .33, age: 0 } };
  const contact = [];
  for (let i = 0; i < 3; i++) {
    p.move.age = i / 60;
    p.x = .026 * i;
    advanceGait(r, p, 1 / 60, false);
    r.play('jab', .4 * p.move.age / p.move.start);
    r.model.rotation.y = 1.076;
    r.model.position.x = p.x;
    applyGait(r, p, 'jab');
    contact.push(r.j.toeL.getWorldPosition(new Vector3()).x);
  }
  assert.ok(Math.abs(contact[0] - contact[2]) < 1e-6);
  p.move = null;
  p.y = 1;
  p.flip = 1;
  advanceGait(r, p, 1 / 60, false);
  r.play('jump', .5);
  const snapshot = r.j.pawL.position.clone();
  applyGait(r, p, 'jump');
  assert.deepEqual(r.j.pawL.position, snapshot);
});

test('a hard landing respects a seated cat, a tucked guard and Punch’s supporting hand', async () => {
  for (const [id, clip, phase, fixed] of [
    ['winstony', 'idle', 0, 'pelvis'],
    ['micky', 'guard', 1, 'rib'],
    ['punch', 'stride', .32, 'pawR'],
  ]) {
    const r = await load(pets.find(pet => pet.id === id));
    const p = { x: 0, dir: 1, walk: r.pet.speed, landing: 1 };
    advanceGait(r, p, 1 / 30, clip === 'stride');
    r.play(clip, phase);
    r.model.rotation.y = 1.076;
    const y = r.j[fixed].position.y;
    applyGait(r, p, clip);
    assert.equal(r.j[fixed].position.y, y, id + ' is already at floor level');
  }
});
