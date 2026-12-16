import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { Match, MAX_GAP, STEP } from '../src/combat.js';
import { Effects } from '../src/fx.js';
import { moves } from '../src/moves.js';
import { pets } from '../src/pets.js';
import { arsenal, beam } from '../src/arsenal.js';
import { RALLY_HOLD, RALLY_SECONDS } from '../src/comeback.js';

function checkGeometry(scene, name) {
  let visible = false;
  for (const mesh of scene.children) {
    if (!mesh.visible) continue;
    visible = true;
    const { count } = mesh.geometry.drawRange;
    const { data } = mesh.geometry.attributes.position;
    assert.ok(count > 0 && count <= data.count && count % 3 === 0, name);
    const end = count * data.stride;
    for (let j = 0; j < end; j++)
      if (!Number.isFinite(data.array[j])) assert.fail(name + ' produced invalid geometry');
  }
  return visible;
}

// Exercise the actual geometry without opening a browser or loading a rig.
test('all signatures and skills draw finite effects, then release the scene', () => {
  const scene = new Scene();
  const effects = new Effects(scene);
  for (const [id, pet] of pets.entries()) {
    const kit = Object.values(moves[id]).map((move) => move.name);
    const names = new Set([...kit, pet.kind, 'upper', 'air', 'dive']);
    if (pet.id === 'micky') names.add(beam.name);
    if (pet.kind === 'nova') names.add('honk').add('loud');
    for (const name of names) {
      const match = new Match(id, id ? 0 : 1, 0);
      match.cpu = () => ({ axis: 0 });
      const [p, rival] = match.players;
      rival.x = p.x + 1.3;
      match.start(p, name);
      let visible = false;
      const duration = Math.max(1.2, p.move.dur);
      for (let i = 0; i < duration / STEP; i++) {
        match.step({ axis: 0 });
        if (i % 6 !== 0) continue;
        effects.update(6 * STEP, match);
        visible = checkGeometry(scene, name) || visible;
      }
      assert.ok(visible, name + ' needs a visible move effect');
      effects.clear();
      assert.ok(
        scene.children.every((mesh) => !mesh.visible),
        name,
      );
    }
  }
  effects.dispose();
  assert.equal(scene.children.length, 0);
});

test('every ranged attack draws its charge and the projectile after the caster recovers', () => {
  const scene = new Scene();
  const fx = new Effects(scene);
  for (const [id, { range, flip }] of arsenal.entries()) {
    const match = new Match(id, id, 0, fx.onEvent.bind(fx), { cpu: [false, false], food: false });
    const [p, b] = match.players;
    p.x = -3.7;
    b.x = 3.7;
    match.cmd('range');
    let charge = false;
    let flight = false;
    for (let i = 0; i < 2 / STEP; i++) {
      match.step();
      if (i % 4) continue;
      fx.update(4 * STEP, match);
      const visible = checkGeometry(scene, range.name);
      if (visible && p.move && p.move.age < p.move.start) charge = true;
      if (visible && !p.move && match.shots.length) flight = true;
    }
    assert.ok(charge && flight, range.name);
    fx.clear();
    if (flip) {
      match.cmd('up', 0, true);
      for (let i = 0; i < 0.32 / STEP; i++) match.step();
      fx.clear(); // Exclude the takeoff dust so we test the flip alone.
      fx.update(STEP, match);
      assert.ok(p.flip && checkGeometry(scene, 'flip'), p.pet.id);
    }
    fx.clear();
  }
  fx.dispose();
});

function rumiMirror() {
  const id = pets.findIndex((pet) => pet.id === 'rumi');
  const match = new Match(id, id, 0, undefined, { cpu: [false, false], food: false });
  match.players[0].x = -MAX_GAP / 2;
  match.players[1].x = MAX_GAP / 2;
  return match;
}

test('Rumi can tug two teddies in a mirror match and release both between moves', () => {
  const scene = new Scene();
  const fx = new Effects(scene);
  const match = rumiMirror();
  match.cmd('skill', 0);
  match.cmd('skill', 1);
  for (let i = 0; i < 0.2 / STEP; i++) match.step();
  fx.update(STEP, match);
  const bear = scene.getObjectByName('Rumi teddy');
  assert.ok(bear?.visible && checkGeometry(scene, 'tug'));
  assert.equal(bear.count, 2);
  assert.ok(bear.instanceMatrix.array.every(Number.isFinite));
  fx.clear();
  assert.equal(bear.visible, false);
  fx.update(STEP, match);
  assert.equal(bear.count, 2);
  for (let i = 0; i < 0.5 / STEP; i++) match.step();
  fx.update(STEP, match);
  assert.equal(bear.visible, false);
  fx.dispose();
  assert.equal(scene.children.length, 0);
});

test('Rumi’s Laser Eyes reaches the opposite end of the lane from either side', () => {
  const scene = new Scene();
  const fx = new Effects(scene);
  for (const side of [0, 1]) {
    const match = rumiMirror();
    const p = match.players[side];
    match.cmd('special', side, true);
    for (let i = 0; i < 0.49 / STEP; i++) match.step();
    fx.update(STEP, match);
    assert.ok(checkGeometry(scene, 'lasers'));
    let reach = 0;
    for (const { visible, geometry } of scene.children) {
      if (!visible) continue;
      for (let i = 0; i < geometry.drawRange.count; i++)
        reach = Math.max(reach, (geometry.attributes.position.getX(i) - p.x) * p.dir);
    }
    assert.ok(reach > MAX_GAP - 1);
    for (let i = 0; i < 1.5 / STEP; i++) match.step();
    fx.update(STEP, match);
    assert.equal(checkGeometry(scene, 'lasers'), false);
  }
  fx.dispose();
});

test('Second Wind draws during charge and activation and fades out on expiry', () => {
  const scene = new Scene();
  const fx = new Effects(scene);
  const match = new Match(8, 0, 0, fx.onEvent.bind(fx), { cpu: [false, false], food: false });
  const [p] = match.players;
  p.hp = 45;
  for (let i = 0; i < (RALLY_HOLD + RALLY_SECONDS + 0.1) / STEP; i++) {
    match.step({ guard: true, modifier: true });
    if (i % 6) continue;
    fx.update(6 * STEP, match);
    assert.equal(checkGeometry(scene, 'Second Wind'), p.rallyCharge > 0 || p.rallyTime > 0);
  }
  assert.ok(p.rallyUsed && !p.rallyTime);
  fx.dispose();
  assert.equal(scene.children.length, 0);
});
