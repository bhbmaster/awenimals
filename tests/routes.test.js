import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, STEP, moveCost } from '../src/combat.js';
import { pets } from '../src/pets.js';

// Count every contact. A two-hit launcher only cancels on the second hit.
const routes = {
  winstony: ['jab', 'cross', 'echo', 'echo'],
  emmy: ['spring', 'spring', 'air', 'dive'],
  bender: ['tilt', 'heavy', 'stun'],
  kabosu: ['jab', 'cross', 'orbit', 'orbit', 'air', 'dive'],
  grumpy: ['jab', 'glare', 'heavy'],
  oatmeal: ['snap', 'air', 'snap'],
  moo: ['chomp', 'rush', 'air', 'dive'],
  pesto: ['jab', 'flap', 'avalanche', 'avalanche'],
  micky: ['jab', 'cross', 'bonk', 'meow'],
  enzo: ['plead', 'heavy', 'offer'],
  kitty: ['jab', 'groove', 'groove', 'upper', 'air', 'dive'],
  rumi: ['jab', 'tug', 'cling', 'air', 'dive'],
};

function press(match, key) {
  if (key === 'ultimate') match.cmd('special', 0, true);
  else if (key === 'tech') match.cmd('skill', 0, true);
  else if (key === 'upper') match.cmd('heavy', 0, false, true);
  else match.cmd(key);
}

for (const [id, expected] of Object.entries(routes)) {
  test(id + ' can connect every hit of the advertised combo at the listed cost', () => {
    const i = pets.findIndex((pet) => pet.id === id);
    const { keys, name, cost } = pets[i].combo;
    assert.ok(name);
    for (const [j, rival] of pets.entries()) {
      const hits = [];
      let spent = 0;
      let airborne = false;
      let ready = true;
      let index = 0;
      const match = new Match(i, j, 0, (event, fighter, data) => {
        if (event === 'empty' || event === 'block' || event === 'parry') {
          assert.fail(name + ' interrupted by ' + event + ' against ' + rival.name);
        }
        if (event === 'swipe' || event === 'special') spent += moveCost(data);
        if (event === 'hit') {
          hits.push(data.name);
          ready = expected[hits.length] !== data.name;
        }
        if (event === 'jump') {
          airborne = true;
          ready = true;
        }
      });
      const [p, b] = match.players;
      p.x = -0.65;
      b.x = 0.65;
      p.meter = cost;
      // Try to guard from the first available frame after the opening hit.
      match.cpu = () => ({ axis: 0, guard: hits.length > 0 });
      for (let frame = 0; frame < Math.round(3 / STEP); frame++) {
        if (ready && index < keys.length) {
          press(match, keys[index++]);
          ready = false;
        }
        match.step({ axis: airborne ? p.dir : 0 });
      }
      assert.deepEqual(hits, expected, name + ' against ' + rival.name);
      assert.equal(index, keys.length);
      assert.equal(match.best, expected.length);
      assert.equal(spent, cost);
    }
  });
}
