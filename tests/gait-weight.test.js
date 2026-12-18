import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { advanceGait, applyGait } from '../src/gait.js';
import { Inertia } from '../src/inertia.js';
import { pets } from '../src/pets.js';

// Use the exported rest pose to isolate the procedural offsets from the
// walk cycle. advanceGait restores the original bone sample on each frame.
async function rig(id) {
  const pet = pets.find(p => p.id === id);
  const bytes = readFileSync(new URL('../models/' + id + '.glb', import.meta.url));
  const { scene: model } = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  const j = {};
  model.traverse(node => j[node.name] = node);
  return { j, pet, model, size: pet.size * (pet.modelScale ?? 1), step: 0, rot: 1 };
}

test('a start, stop and landing preserve the same spring trajectory across display rates', () => {
  const pet = pets.find(p => p.id === 'rumi');
  function sample(rate) {
    const r = { j: {}, pet, size: pet.size * pet.modelScale, step: 0 };
    const p = { dir: 1, x: 0 };
    const values = [];
    for (const speed of [1, 0, -1]) {
      p.walk = speed * pet.speed;
      p.landing = speed === 1 ? 1 : 0;
      p.thrust = speed;
      p.brake = speed === 0 ? 1 : 0;
      for (let i = 0; i < rate / 6; i++) {
        p.x += p.walk / rate;
        advanceGait(r, p, 1 / rate, speed !== 0);
      }
      const w = r.gait.inertia;
      values.push(r.gait.follow);
      for (const s of [w.chest, w.hips, w.nod, w.sway, w.lag]) values.push(s.x, s.v);
    }
    return values;
  }
  const expected = sample(30);
  for (const rate of [60, 120, 144, 240])
    sample(rate).forEach((v, i) => assert.ok(Math.abs(v - expected[i]) < 1e-10));
});

test('head trails the shoulders on a push, carries past them on a stop and settles after one rebound', () => {
  const peaks = {};
  for (const id of ['emmy', 'rumi', 'harambe']) {
    const pet = pets.find(p => p.id === id);
    const w = new Inertia(pet, pet.size * (pet.modelScale ?? 1));
    let peak = 0;
    for (let i = 1; i <= 60; i++) {
      w.advance(1 / 120, 1, 1);
      if (w.chest.x > peak) {
        peak = w.chest.x;
        peaks[id] = i;
      }
      if (i === 2) {
        assert.ok(w.sway.x < w.lag.x && w.lag.x < 0);
        assert.ok(w.chest.x > w.hips.x && w.hips.x > 0);
      }
    }
    assert.ok(peak > .5 && peak < 1);
    assert.ok(Math.abs(w.chest.x) < .002, 'a held landing signal cannot kick a second time');
    w.advance(1 / 30, 0, 0);
    assert.ok(w.sway.x > 0 && w.lag.x > 0);
    w.advance(2, 0, 0);
    assert.equal(w.sway.x, 0);
    assert.equal(w.lag.x, 0);
  }
  assert.ok(peaks.harambe > peaks.emmy);
});

test('hit-stop holds the neck and chest, and a practice rewind clears both without touching combat', async () => {
  const r = await rig('bender');
  const { rib, nape, toeR } = r.j;
  const rest = [rib.position.y, nape.position.y, nape.rotation.x];
  const paw = toeR.position.clone();
  const p = Object.freeze({ x: 0, dir: 1, landing: 1, walk: 0 });
  function draw(time) {
    r.gaitTime = time;
    advanceGait(r, p, 1 / 60, false);
    applyGait(r, p, 'idle');
    assert.deepEqual(toeR.position, paw);
    return [rib.position.y, nape.position.y, nape.rotation.x];
  }
  const first = draw(1);
  assert.notDeepEqual(first, rest);
  for (let i = 0; i < 8; i++) assert.deepEqual(draw(1), first);
  assert.notDeepEqual(draw(1 + 1 / 120), first);
  // Reconstructing an Euler angle from the bind quaternion can yield -0.
  draw(0).forEach((value, i) => assert.ok(Math.abs(value - rest[i]) < 1e-8));
});

test('grounded recovery follows contact, keeping Emmy’s shoulders and Pesto’s flippers attached', async () => {
  for (const id of ['emmy', 'pesto', 'bender']) {
    const r = await rig(id);
    const { rib, armL, toeL } = r.j;
    const bind = rib.position.clone(), shoulder = armL.position.clone().sub(bind);
    const paw = toeL.position.clone();
    const move = { name: 'heavy', age: .208, start: .208, dur: .55 };
    const p = { x: 0, dir: 1, walk: 0, move };
    const draw = () => {
      advanceGait(r, p, 1 / 60, false);
      applyGait(r, p, move.name);
    };
    draw();
    assert.ok(rib.position.distanceTo(bind) < 1e-8, 'preserve peak frame');
    move.age += .04;
    draw();
    assert.ok(rib.position.z > bind.z + .02);
    assert.ok(toeL.position.distanceTo(paw) < 1e-8);
    if (id !== 'bender')
      assert.ok(armL.position.clone().sub(rib.position).distanceTo(shoulder) < 1e-8);
    move.name = 'beam';
    draw();
    assert.deepEqual(rib.position, bind);
  }
});

test('reduced motion and the victory walk suppress new weight without storing a delayed impact', async () => {
  const previous = globalThis.matchMedia;
  const media = { matches: true };
  globalThis.matchMedia = () => media;
  try {
    const gait = await import('../src/gait.js?reduced-weight');
    const r = await rig('rumi');
    const rest = r.j.rib.position.clone();
    const p = { x: 0, dir: 1, walk: 0, landing: 1 };
    for (const [quiet, performanceWalk] of [[true, false], [false, false], [false, true]]) {
      media.matches = quiet;
      p.performanceWalk = performanceWalk;
      p.thrust = performanceWalk ? 1 : 0;
      gait.advanceGait(r, p, 1 / 30, false);
      gait.applyGait(r, p, 'idle');
      assert.deepEqual(r.j.rib.position, rest);
    }
  } finally {
    if (previous) globalThis.matchMedia = previous;
    else delete globalThis.matchMedia;
  }
});

test('a new round clears the last stride even when a fighter stayed at spawn during rest', () => {
  const r = { j: {}, pet: pets[0], size: 1, step: 0 };
  const p = { x: -1.5, dir: 1, walk: 1, thrust: 1 };
  advanceGait(r, p, .1, true);
  assert.ok(r.gait.thrust > 0);
  r.gait.newRound = true;
  r.gaitTime = 0;
  p.walk = p.thrust = 0;
  advanceGait(r, p, 0, false);
  assert.equal(r.gait.thrust, 0);
  assert.equal(r.gait.inertia.sway.x, 0);
  assert.equal(r.gait.newRound, false);
});
