import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, STEP } from '../src/combat.js';
import { moves } from '../src/moves.js';
import { pets } from '../src/pets.js';

const id = (name) => pets.findIndex((p) => p.id === name);

// Drive the grounded input through the regular match so meter, reach and
// dodge windows are the same as they are on the arena floor.
function strike(pet, { distance = 2.5, meter = 100, down = false, jump = false, height = 0 } = {}) {
  const hits = [];
  const match = new Match(id(pet), id('kabosu'), 0, (event, victim, data) => {
    if (event === 'hit') hits.push({ ...data, time: match.time, height: victim.y });
  }, { cpu: [false, false], food: false });
  const [attacker, target] = match.players;
  attacker.x = -distance / 2;
  target.x = distance / 2;
  target.y = height;
  attacker.meter = meter;
  if (jump) match.cmd('up', 1);
  match.cmd('special', 0, false, true);
  match.step({}, STEP, { down });
  const remaining = attacker.meter;
  while (match.time < 0.5) match.step({}, STEP, { down });
  return { hits, remaining, target };
}

for (const [pet, name] of [['bender', 'lightning'], ['badger', 'fire'], ['pesto', 'freeze']]) {
  test(`${name} spends half a meter for a single hit inside its reach`, () => {
    const { stats: [startup, , reach] } = moves[id(pet)].lowSpecial;
    const { hits, remaining } = strike(pet, { distance: reach - 0.01 });
    assert.equal(remaining, 50);
    assert.deepEqual(hits.map((hit) => hit.name), [name]);
    assert.ok(hits[0].time >= startup && hits[0].time < startup + STEP);
    assert.equal(strike(pet, { distance: reach + 0.01 }).hits.length, 0);
    assert.equal(strike(pet, { meter: 49 }).hits.length, 0);
  });
}

test('a bolt reaches above a normal strike while ground flames punish a duck and miss a jump', () => {
  const bolt = strike('bender', { height: 1.9 });
  assert.ok(bolt.hits[0].height > 1.18);
  assert.equal(strike('badger', { down: true }).hits.length, 1);
  assert.equal(strike('badger', { jump: true }).hits.length, 0);
});

test('freezing trades damage for a longer stun without pushing the rival away', () => {
  const ice = strike('pesto');
  const bolt = strike('bender');
  assert.ok(ice.hits[0].damage < bolt.hits[0].damage);
  assert.ok(ice.target.stun > bolt.target.stun);
  assert.equal(ice.target.x, 1.25);
  assert.equal(ice.target.y, 0);
});
