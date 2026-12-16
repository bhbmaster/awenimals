import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, STEP, moveCost, moveData } from '../src/combat.js';
import { pets } from '../src/pets.js';
import { toHP } from '../src/health.js';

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
  barkleigh: ['heavy', 'yap', 'yap', 'squirrel'],
  badger: ['jab', 'cross', 'scrabble', 'scrabble', 'tunnel', 'air', 'dive'],
  harambe: ['jab', 'knuckle', 'drum', 'drum', 'drum', 'drum'],
  punch: ['jab', 'blanket', 'heavy', 'perch'],
};

function press(match, key, side = 0) {
  if (key === 'ultimate') match.cmd('special', side, true);
  else if (key === 'tech') match.cmd('skill', side, true);
  else if (key === 'upper') match.cmd('heavy', side, false, true);
  else match.cmd(key, side);
}

test('Enzo keeps a hurt rival in High Five range only after Puppy Eyes', () => {
  const enzo = pets.findIndex((pet) => pet.id === 'enzo');
  for (const [id, rival] of pets.entries()) {
    for (const side of [0, 1]) {
      for (const combo of [false, true]) {
        const hits = [];
        const onEvent = (event, target, info) => {
          if (event !== 'hit') return;
          hits.push(info.name);
          if (info.name !== 'heavy') return;
          const lost = (target.maxHp - target.hp) / target.maxHp;
          const push = moveData.heavy[5] * (combo ? 1 : 1 + 1.2 * lost);
          assert.equal(target.vx, info.dir * push / (target.physics.weight ?? 1), rival.id);
        };
        const game = new Match(side ? id : enzo, side ? enzo : id, 0, onEvent, {
          cpu: [false, false], food: false,
        });
        const p = game.players[side], b = game.players[1 - side];
        p.x = -0.65 * p.dir;
        b.x = -p.x;
        p.meter = pets[enzo].combo.cost;
        b.hp = toHP(80);
        const keys = combo ? pets[enzo].combo.keys : ['heavy'];
        let next = 0;
        for (let tick = 0; tick < 2 / STEP; tick++) {
          if (next === hits.length && next < keys.length) press(game, keys[next++], side);
          const guard = { guard: hits.length > 0 };
          game.step(side ? guard : {}, STEP, side ? {} : guard);
        }
        assert.deepEqual(hits, combo ? routes.enzo : ['heavy'], rival.id);
      }
    }
  }
});

test('Ball Chaser lets Yappy Hour reach after a clean Fetch, in either direction', () => {
  const id = pets.findIndex((pet) => pet.id === 'barkleigh');
  for (const side of [0, 1]) {
    for (const [guard, wait, expected] of [
      [false, 0.8, ['tennis', 'yap', 'yap']],
      [true, 0.8, []],
      [false, 3, ['tennis']],
    ]) {
      const hits = [];
      const onEvent = (event, p, data) => {
        if (event === 'hit') hits.push(data.name);
      };
      const match = new Match(id, id, 0, onEvent, { cpu: [false, false], food: false });
      const p = match.players[side];
      const advance = (time, defense = {}) => {
        for (let n = 0; n < time / STEP; n++) match.step(side ? defense : {}, STEP, side ? {} : defense);
      };
      p.x = -1.75 * p.dir;
      match.players[1 - side].x = -p.x;
      match.cmd('range', side);
      advance(wait, { guard });
      const chasing = !guard && wait < 2;
      assert.equal(p.traitLabel, chasing ? 'Ball Chaser' : '');
      const start = p.x;
      match.cmd('skill', side);
      advance(0.9);
      assert.deepEqual(hits, expected);
      assert.equal(p.traitTime, 0);
      if (chasing) assert.ok((p.x - start) * p.dir > 1.5);
      else assert.equal(p.x, start);
    }
  }
});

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
