import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, EDGE, STEP } from '../src/combat.js';
import { pets } from '../src/pets.js';

for (const side of [0, 1]) {
  test(`Dust Recall cannot reset a corner combo while the defender is stunned (P${side + 1})`, () => {
    const ids = ['harambe', 'winstony'].map(id => pets.findIndex(pet => pet.id === id));
    if (side) ids.reverse();
    const hits = [];
    const match = new Match(...ids, 0, (event, target, data) => {
      if (event !== 'hit') return;
      hits.push(data.by.combo);
      // Confirm the two free hits into another Dust Recall whenever affordable.
      if (data.name === 'knuckle') match.cmd('heavy', side);
      if (data.name === 'heavy') {
        if (data.by.meter >= 50) match.cmd('range', side, false, true);
        else match.cmd('skill', side);
      }
    }, { cpu: [false, false], food: false });
    const attacker = match.players[side], rival = match.players[1 - side];
    attacker.x = attacker.dir * (EDGE - 1.1);
    rival.x = attacker.dir * EDGE;
    match.cmd('range', side, false, true);
    for (let frame = 0; frame < 12 / STEP && !rival.guard && match.winner === null; frame++) {
      // Knuckle Tap lands after the usual combo timeout but before stun ends.
      // If that resets the count, the seventh-hit wall escape never triggers.
      if (!attacker.move && !attacker.queue.length) match.cmd('skill', side);
      const forward = { axis: attacker.dir }, defend = { guard: hits.length > 0 };
      match.step(side ? defend : forward, STEP, side ? forward : defend);
    }
    assert.deepEqual(hits, [1, 2, 3, 4, 5, 6, 7]);
    assert.ok(rival.guard && rival.hp > 0, 'the defender can block on landing');
  });
}
