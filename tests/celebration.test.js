import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AnimationMixer, Box3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { celebration, celebrations } from '../src/celebration.js';
import { highFiveSpacing } from '../src/high-five.js';
import { pets } from '../src/pets.js';

function pair(id, other, crossed = false) {
  const players = [id, other].map((name, i) => {
    const pet = pets.find((p) => p.id === name);
    const dir = i === Number(crossed) ? 1 : -1;
    return Object.freeze({ pet, x: -dir * 2, y: i * 1.3, dir });
  });
  const rigs = players.map(({ pet }) => ({ pet, size: pet.size * (pet.modelScale ?? 1) }));
  return { rigs, sample: (kind, t, winner = 0) => celebration(kind, t, players, winner, rigs) };
}

test('every finish lands on the same side it started and holds still before the screensaver cut', () => {
  for (const { id } of pets) {
    const { sample } = pair(id, id, true);
    for (const kind of celebrations) {
      assert.equal(sample(kind, 0).players[1].y, 1.3);
      const end = sample(kind, 3.79, 1);
      assert.equal(end.left, 1);
      // Only the nuzzle is a cuddle. The other endings finish standing, awake.
      const cuddle = kind === 'nuzzle';
      assert.equal(end.players[0].sleep, cuddle ? 1 : 0);
      assert.equal(end.contact, 0);
      for (const [i, a] of end.players.entries()) {
        assert.equal(a.action, cuddle ? 'nap' : 'idle');
        // A napping pair keeps breathing. A standing pair holds its pose.
        if (!cuddle) assert.deepEqual(a, sample(kind, 60, 1).players[i]);
        assert.equal(a.y, 0);
        assert.ok(i === 1 ? a.x < 0 : a.x > 0);
        assert.equal(a.x, sample(kind, 60, 1).players[i].x);
      }
      // Sampling an earlier instant again must be independent of frame rate.
      const pose = sample(kind, 1.817);
      sample(kind, 3.51);
      assert.deepEqual(sample(kind, 1.817), pose);
    }
  }
});

test('arrival preserves the last separated combat positions and airborne depth', () => {
  const { rigs, sample } = pair('enzo', 'emmy');
  rigs[0].arrival = { x: -1.37, z: -.81 };
  rigs[1].arrival = { x: .79, z: 0 };
  for (const kind of celebrations) {
    const [a, b] = sample(kind, 0).players;
    assert.equal(a.x, -1.37);
    assert.equal(a.z, -.81);
    assert.equal(b.x, .79);
  }
});

test('different heights lean in briefly while mirror pairs keep their cheek clearance', () => {
  const { sample } = pair('winstony', 'bender');
  const x = (t) => sample('nuzzle', t).players[0].x;
  assert.ok(x(3) > x(2.5));
  assert.equal(x(2.5), x(3.5));
  const mirror = pair('micky', 'micky');
  assert.equal(mirror.sample('nuzzle', 2.5).players[0].x, mirror.sample('nuzzle', 3).players[0].x);
});

test('the lap crosses twice on screen but stays separated in depth', () => {
  const { sample } = pair('enzo', 'micky');
  let last, passes = 0;
  for (let frame = 90; frame <= 450; frame++) {
    const [a, b] = sample('chase', frame / 120).players;
    if (frame <= 326) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 2.49);
    if (last) {
      if (last.x * a.x < 0) {
        assert.ok(Math.abs(a.z - b.z) > 2.49);
        assert.equal(a.action, 'stride');
        assert.equal(Math.sign(Math.sin(a.yaw)), Math.sign(a.x - last.x));
        passes++;
      }
      assert.ok(Math.abs(a.yaw - last.yaw) < .1, 'no extra revolution at the finish');
    }
    last = a;
  }
  assert.equal(passes, 2);
});

test('the second jump is higher and both have a crouch and a landing', () => {
  const { sample } = pair('winstony', 'harambe');
  for (const [seat, lag] of [[0, 0], [1, .062]]) {
    const pose = (t) => sample('jumps', t + lag).players[seat];
    assert.equal(pose(1.06).action, 'duck');
    assert.equal(pose(1.4).action, 'jump');
    assert.ok(pose(2.30).y > pose(1.40).y);
    assert.equal(pose(2.69).y, 0);
    assert.equal(pose(2.69).action, 'duck');
    assert.ok(Math.abs(pose(2.14).y / pose(2.30).y - .75) < 1e-6);
  }
});

test('Emmy hops to meet the high five at the contact marks from either side', () => {
  for (const crossed of [false, true]) {
    const { rigs, sample } = pair('emmy', 'badger', crossed);
    const { left, contact, players } = sample('highfive', 2);
    const marks = highFiveSpacing(rigs[left], rigs[1 - left]);
    assert.ok(Math.abs(contact - .5) < 1e-6);
    assert.equal(players[0].action, 'idle');
    assert.equal(players[0].y, .36);
    assert.equal(players[0].tilt, -.20);
    assert.equal(players[1].y, .14);
    assert.equal(players[left].x, -marks[0]);
    assert.equal(players[1 - left].x, marks[1]);
    assert.ok(Math.abs(sample('highfive', 1.6).players[0].x) >= .60);
  }
});

test('resting muzzles and bodies stay on their own side of the center line', async () => {
  // Check the actual exported contours, not just the root spacing. Mirroring
  // the same model on the other side is the tightest like-for-like pairing.
  for (const { id } of pets) {
    const { sample, rigs } = pair(id, id);
    const file = readFileSync(new URL('../models/' + id + '.glb', import.meta.url));
    const { scene, animations } = await new GLTFLoader().parseAsync(
      file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '');
    const node = (name) => scene.getObjectByName(name);
    const [start, duration] = JSON.parse(node('Rig').userData.timings).nap;
    const mixer = new AnimationMixer(scene);
    mixer.clipAction(animations[0]).play();
    scene.scale.setScalar(rigs[0].size);
    node('head').scale.multiplyScalar(1 / (rigs[0].pet.modelScale ?? 1));
    for (const winner of [0, 1]) {
      const a = sample('nuzzle', 3.78, winner).players[0];
      mixer.setTime((start + duration * a.phase) / 24);
      scene.position.set(a.x, a.y, a.z);
      scene.rotation.set(a.tilt, a.yaw, 0, 'YXZ');
      node('head').rotation.set(a.pitch, a.turn, a.roll, 'YXZ');
      scene.updateMatrixWorld(true);
      for (const name of ['head-face', 'Body']) {
        const edge = new Box3().setFromObject(node(name), true).max.x;
        assert.ok(edge <= .005, id + ' ' + name + ' crosses by ' + edge);
      }
    }
  }
});
