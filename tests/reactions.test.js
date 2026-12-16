import test from 'node:test';
import assert from 'node:assert/strict';
import { Object3D } from 'three';
import { impact, react } from '../src/reactions.js';
import { Match, STEP } from '../src/combat.js';
import { elementFor } from '../src/moves.js';
import { pets } from '../src/pets.js';
import { toHP } from '../src/health.js';

const elements = pets.map((_, id) => elementFor(id).name);

function actor(id = 'bender') {
  const j = { head: new Object3D() };
  if (!['pesto', 'badger', 'harambe'].includes(id)) {
    j.earL = new Object3D();
    j.earR = new Object3D();
  }
  return { model: new Object3D(), j, pet: pets.find(p => p.id === id), blink: { value: 0 } };
}

function sample(rig, t, draw = react, changes = {}) {
  // world.pose sets these channels on every sample before the follow-through.
  for (const node of [rig.model, ...Object.values(rig.j)]) node.rotation.set(0, 0, 0);
  rig.blink.value = 0;
  const p = Object.freeze({ hitAgo: t, flash: Math.max(0, .15 - t), stun: .74 - t, dir: -1, y: 0, ...changes });
  draw(rig, p);
  return [rig.model, ...Object.values(rig.j)].flatMap(o => o.rotation.toArray().slice(0, 3)).concat(rig.blink.value);
}

function hit(name, power = 12, dir = 1) {
  return { name, power, damage: toHP(power), dir };
}

test('a real contact replaces the previous impulse and a paused hit repeats the same pose', () => {
  for (const { id } of pets) {
    const rig = actor(id);
    assert.ok(sample(rig, 0).every(x => x === 0));
    for (const name of ['jab', 'upper', 'sweep', ...elements]) {
      impact(rig, hit(name));
      const pose = sample(rig, .08);
      assert.ok(pose.every(Number.isFinite), id + ' ' + name);
      assert.deepEqual(sample(rig, .08), pose);
      assert.ok(sample(rig, .08, react, { stun: 0 }).every(x => x === 0));
    }
  }
});

test('each element moves the defender differently at equal power and stun', () => {
  const rig = actor();
  const poses = new Set();
  // A community pet can borrow an existing kit. Compare each move once.
  for (const name of new Set(elements)) {
    impact(rig, hit(name));
    const sequence = [.08, .16, .28].flatMap(t => sample(rig, t));
    const signature = sequence.map(x => x.toFixed(3)).join(',');
    assert.ok(!poses.has(signature), name + ' repeats another reaction');
    poses.add(signature);
  }
});

test('both impacts of the flip and bubbles turn the rival in opposite directions', () => {
  for (const name of ['aurora', 'foam']) {
    const rig = actor();
    const turns = [];
    const game = new Match(elements.indexOf(name), 2, 0, (type, target, detail) => {
      if (type !== 'hit') return;
      impact(rig, detail);
      sample(rig, .08, react, { stun: target.stun - .08 });
      turns.push(name === 'aurora' ? rig.model.rotation.y : rig.j.head.rotation.y);
    }, { cpu: [false, false], food: false });
    game.players[0].x = -.8;
    game.players[1].x = .8;
    game.cmd('range', 0, false, true);
    for (let tick = 0; tick < 1 / STEP; tick++) game.step();
    assert.equal(turns.length, 2, name);
    assert.ok(turns[0] * turns[1] < 0, name);
  }
});

test('a gust tips the muzzle up, rain bows it and dust returns it to rest', () => {
  const rig = actor('rumi');
  for (const [name, sign] of [['gale', -1], ['gloom', 1]]) {
    impact(rig, hit(name));
    sample(rig, .17);
    assert.equal(Math.sign(rig.j.head.rotation.x), sign);
  }
  impact(rig, hit('scatter'));
  sample(rig, .18, react, { stun: .6 });
  assert.ok(rig.j.head.rotation.x > 0);
  sample(rig, .62, react, { stun: .16 });
  assert.ok(rig.j.head.rotation.x < 0);
  assert.ok(sample(rig, .78, react, { stun: 0 }).every(x => x === 0));
});

test('launches lift the chin, sweeps tuck it and heavier contacts rock the body farther', () => {
  const rig = actor();
  const lean = (name, power, dir = 1) => {
    impact(rig, hit(name, power, dir));
    sample(rig, .095);
    return rig.model.rotation.x;
  };
  assert.ok(lean('sweep', 8) > 0);
  assert.ok(lean('upper', 12) < 0);
  assert.equal(lean('heavy', 14), -lean('heavy', 14, -1));
  assert.ok(Math.abs(lean('heavy', 14)) > Math.abs(lean('jab', 6)));
  const dog = actor('rumi');
  impact(dog, hit('heavy'));
  sample(dog, .13);
  assert.ok(dog.j.earL.rotation.x > 0);
  sample(dog, .27);
  assert.ok(dog.j.earL.rotation.x < 0);
});

test('freeze holds the stare through stun, fire shudders and lightning lifts the ears', () => {
  const rig = actor();
  impact(rig, hit('freeze'));
  assert.deepEqual(sample(rig, .06), sample(rig, .5));
  assert.notDeepEqual(sample(rig, .5), sample(rig, .69));
  impact(rig, hit('fire'));
  sample(rig, .11);
  assert.ok(rig.j.head.rotation.z > 0);
  sample(rig, .17);
  assert.ok(rig.j.head.rotation.z < 0);
  impact(rig, hit('lightning'));
  sample(rig, .07);
  assert.ok(rig.j.earL.rotation.z < 0);
});

test('reduced motion leaves the Blender pose alone, including after a preference change', async (t) => {
  const old = globalThis.matchMedia;
  const media = { matches: true };
  globalThis.matchMedia = () => media;
  t.after(() => {
    if (old) globalThis.matchMedia = old;
    else delete globalThis.matchMedia;
  });
  const { react: draw } = await import('../src/reactions.js?motion');
  const rig = actor();
  for (const name of elements) {
    impact(rig, hit(name));
    assert.ok(sample(rig, .1, draw).every(x => x === 0), name);
  }
  media.matches = false;
  assert.ok(sample(rig, .1, draw).some(x => x !== 0));
});
