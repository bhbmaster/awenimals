import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, EDGE, STEP } from '../src/combat.js';
import { pets } from '../src/pets.js';

function atWall(id, side) {
  const hits = [];
  const ids = [id, 'emmy'].map((name) => pets.findIndex((pet) => pet.id === name));
  if (side) ids.reverse();
  const match = new Match(...ids, 0, (event, p, data) => {
    if (event === 'hit') hits.push(data.name);
  }, { cpu: [false, false], food: false });
  const attacker = match.players[side];
  const rival = match.players[1 - side];
  attacker.x = attacker.dir * (EDGE - 1.2);
  rival.x = attacker.dir * EDGE;
  function step(axis) {
    const offense = { axis };
    const defense = { guard: hits.length > 0 };
    match.step(side ? defense : offense, STEP, side ? offense : defense);
  }
  return { match, attacker, rival, hits, step };
}

test('a cornered rival can guard against Pop Cat’s repeated ground and air strings on either side', () => {
  for (const side of [0, 1]) {
    for (const keys of [['light', 'light', 'skill'], ['skill', 'up', 'light', 'heavy']]) {
      const { match, attacker, rival, hits, step } = atWall('oatmeal', side);
      const spacing = Math.round(0.25 / STEP);
      for (let frame = 0; frame < 5 / STEP && !rival.guard; frame++) {
        if (frame % spacing === 0) match.cmd(keys[(frame / spacing) % keys.length], side);
        step(attacker.dir);
      }
      assert.equal(hits.length, 7);
      assert.ok(rival.guard, 'holding guard should work again on landing');
      assert.ok(Math.abs(attacker.x - rival.x) > 2);
    }
  }
});

test('Honey Badger can still land all seven hits of Jailbreak against either wall', () => {
  for (const side of [0, 1]) {
    const { match, attacker, hits, step } = atWall('badger', side);
    const expected = ['jab', 'cross', 'scrabble', 'scrabble', 'tunnel', 'air', 'dive'];
    const hitsBeforeInput = [0, 1, 2, 4, 5, 5, 6];
    let key = 0;
    for (let frame = 0; frame < 3 / STEP; frame++) {
      // Scrabble connects twice. Jump after Tunnel, then attack in the air.
      if (hits.length === hitsBeforeInput[key]) {
        const action = attacker.pet.combo.keys[key++];
        if (action === 'ultimate') match.cmd('special', side, true);
        else match.cmd(action, side);
      }
      step(attacker.y > 0 ? attacker.dir : 0);
    }
    assert.deepEqual(hits, expected);
  }
});
