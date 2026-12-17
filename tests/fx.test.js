import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Scene } from 'three';
import { attachPunchPlush } from '../src/punchPlush.js';
import { Match, MAX_GAP, STEP } from '../src/combat.js';
import { Effects } from '../src/fx.js';
import { moves, elementFor } from '../src/moves.js';
import { pets } from '../src/pets.js';
import { arts } from '../src/arts.js';
import { arsenal, beam } from '../src/arsenal.js';
import { RALLY_HOLD, RALLY_SECONDS } from '../src/comeback.js';

const checkedGeometry = new WeakMap();

function checkGeometry(scene, name) {
  let visible = false;
  scene.updateMatrixWorld();
  scene.traverseVisible((mesh) => {
    assert.ok(mesh.matrixWorld.elements.every(Number.isFinite), name);
    if (!mesh.geometry) return;
    visible = true;
    const { drawRange, attributes, index } = mesh.geometry;
    const capacity = index?.count ?? attributes.position.count;
    const count = drawRange.count === Infinity ? capacity : drawRange.count;
    assert.ok(count > 0 && count <= capacity && count % 3 === 0, name);
    const data = attributes.position.data ?? attributes.position;
    if (checkedGeometry.get(data) === data.version) return;
    const end = index ? data.array.length : count * (data.stride ?? data.itemSize);
    for (let j = 0; j < end; j++)
      if (!Number.isFinite(data.array[j])) assert.fail(name + ' produced invalid geometry');
    checkedGeometry.set(data, data.version);
  });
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

test('both Squirrel Toss buddies land and leave after their shots make contact', () => {
  const scene = new Scene(), fx = new Effects(scene);
  const id = pets.findIndex((pet) => pet.id === 'barkleigh');
  const match = new Match(id, id, 0, undefined, { cpu: [false, false], food: false });
  for (const p of match.players) {
    p.x = (p.side - 0.5) * 5.2;
    match.start(p, 'squirrel');
  }
  const visible = () => {
    const buddies = [];
    scene.traverseVisible((o) => { if (o.name === 'Red squirrel') buddies.push(o); });
    return buddies;
  };
  let inFlight = false, landed = false;
  for (let frame = 0; frame < 2 / STEP; frame++) {
    match.step();
    fx.update(STEP, match);
    const buddies = visible();
    if (match.shots.length === 2 && buddies.length === 2) inFlight = true;
    if (inFlight && !match.shots.length && buddies.length === 2 &&
        buddies.every((o) => o.position.y < 0.02)) landed = true;
    checkGeometry(scene, 'Squirrel Toss');
  }
  assert.ok(inFlight && landed);
  assert.equal(visible().length, 0);
  fx.dispose();
  assert.equal(scene.children.length, 0);
});

test('directional moves and their traveling effects stay finite through recovery', () => {
  const scene = new Scene(), fx = new Effects(scene);
  for (const [id, kit] of arts.entries()) for (const art of Object.values(kit)) {
    const match = new Match(id, id ? 0 : 1, 0, undefined, { cpu: [false, false], food: false });
    const [p, b] = match.players;
    p.x = -MAX_GAP / 2;
    b.x = MAX_GAP / 2;
    p.meter = 100;
    match.cmd('motion:' + art.slot, p.side);
    let cast = false, flight = false;
    for (let frame = 0; frame < 2 / STEP; frame++) {
      match.step();
      if (frame % 5 !== 0) continue;
      fx.update(5 * STEP, match);
      if (!checkGeometry(scene, art.name)) continue;
      if (p.move?.name === art.name) cast = true;
      if (match.shots.length) flight = true;
    }
    assert.ok(cast, art.name);
    if (art.shot) assert.ok(flight, art.name);
    fx.clear();
  }
  fx.dispose();
  assert.equal(scene.children.length, 0);
});

test('Punch carries the same plush from a walking pose into a two-handed cuddle', () => {
  const model = new Group(), pawL = new Group(), pawR = new Group();
  model.position.set(-2, 0.41, 1);
  model.rotation.y = 1.26;
  model.scale.setScalar(0.88);
  model.add(pawL, pawR);
  pawL.position.set(-0.35, 0.46, -0.14);
  pawR.position.set(0.38, 0.42, 0.42);
  const pose = attachPunchPlush({ model, j: { pawL, pawR } });
  pose({ walk: 1 }, 0, -1, false, 'stride', 0.2);
  const plush = model.getObjectByName('Punch orangutan');
  assert.ok(plush.visible && plush.position.x < -0.2);
  pose({ walk: 1 }, 1, 1, true, 'stride', .2);
  assert.ok(plush.position.distanceTo(pawL.position) < .2);
  pose({ walk: 0 }, 2, 2, true, 'idle', .2);
  assert.ok(plush.position.distanceTo(pawL.position) < .2);
  pawL.position.set(-0.19, 0.64, 0.69);
  pawR.position.set(0.19, 0.64, 0.69);
  pose({ walk: 0 }, 0.5, 1, true, 'hug', 0.4);
  assert.ok(checkGeometry(model, 'plush'));
  assert.equal(model.getObjectByName('Punch orangutan'), plush);
  assert.ok(Math.abs(plush.position.x) < 0.01 && plush.position.y > 0.49);
});

test('elemental windups need contact, then follow the struck pet through hit stop', () => {
  const scene = new Scene(), fx = new Effects(scene);
  const options = { cpu: [false, false], food: false };
  for (const id of pets.keys()) for (const side of [0, 1]) for (const reduced of [false, true]) {
    fx.motion = { matches: reduced };
    const { name, stats } = elementFor(id);
    const game = new Match(id, id, 0, fx.onEvent.bind(fx), options);
    const p = game.players[side], b = game.players[1 - side];
    p.x = -p.dir;
    b.x = p.dir;
    p.meter = 100;
    game.cmd('range', side, false, true);
    while (game.time < stats[0] * .5) game.step();
    fx.update(STEP, game);
    assert.equal(p.move.name, name);
    assert.ok(checkGeometry(scene, name + ' windup'));
    assert.equal(fx.bursts.length, 0);
    while (game.time < stats[0]) game.step();
    const event = fx.bursts.find(burst => burst.type === 'element');
    assert.equal(event?.p, b, name);
    fx.update(STEP, game);
    const peak = event.t;
    game.step();
    fx.update(STEP, game);
    assert.ok(game.freeze > 0);
    assert.equal(event.t, peak, 'a hit stop must hold the reaction pose');
    assert.ok(checkGeometry(scene, name + ' impact'));
    if (name === 'lightning') {
      const { position } = fx.ink.mesh.geometry.attributes;
      let highest = 0;
      for (let j = 0; j < fx.ink.count / 7; j++) highest = Math.max(highest, position.getY(j));
      assert.equal(highest > 4, !reduced, 'Reduce Motion skips the sky bolt');
    }
    let shattered = false;
    for (let i = 0; i < 2 / STEP; i++) {
      game.step();
      if (i % 5) continue;
      fx.update(5 * STEP, game);
      checkGeometry(scene, name);
      if (event.release && !b.stun && fx.ink.count) shattered = true;
    }
    if (name === 'freeze') assert.ok(shattered);
    assert.equal(checkGeometry(scene, name + ' expiry'), false);
    fx.clear();
  }
  fx.dispose();
  assert.equal(scene.children.length, 0);
});

test('a guarded or out-of-range elemental strike leaves no effect on the defender', () => {
  const scene = new Scene(), fx = new Effects(scene);
  for (const [id,{ id: pet }] of pets.entries()) for (const guard of [true, false]) {
    const game = new Match(id, id, 0, fx.onEvent.bind(fx), { cpu: [false, false], food: false });
    const [p, b] = game.players;
    p.x = guard ? -1 : -MAX_GAP / 2;
    b.x = -p.x;
    p.meter = 100;
    game.cmd('range', 0, false, true);
    for (let i = 0; i < 1 / STEP; i++) {
      game.step({}, STEP, { guard });
      if (i % 5) continue;
      fx.update(5 * STEP, game);
      assert.ok(!fx.bursts.some(burst => burst.type === 'element'));
      checkGeometry(scene, pet);
    }
    fx.clear();
  }
  fx.dispose();
});
