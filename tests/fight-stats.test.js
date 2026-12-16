import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, MAX_HP, STEP } from '../src/combat.js';
import { CHIP_DAMAGE } from '../src/health.js';
import { pets } from '../src/pets.js';
import { emptyFight, trackFight } from '../src/fight-stats.js';

function duel(left = 'micky', right = 'kabosu', gap = 1.28) {
  const id = key => pets.findIndex(p => p.id === key);
  const match = new Match(id(left), id(right), 1, undefined, { cpu: [false, false], food: false });
  const [p, b] = match.players;
  p.x = -gap / 2;
  b.x = gap / 2;
  const [a, d] = trackFight(match);
  const inputs = [{}, {}];
  function step(n = 1) {
    for (let i = 0; i < n; i++) match.step(inputs[0], STEP, inputs[1]);
  }
  function until(condition) {
    for (let i = 0; i < 4 / STEP && !condition(); i++) step();
    assert.ok(condition(), 'expected event within 4 seconds');
  }
  return { match, p, b, a, d, inputs, step, until };
}

function expectAttack(stats, hits, blocked, misses) {
  assert.deepEqual([stats.hits, stats.blocked, stats.misses], [hits, blocked, misses]);
  assert.equal(stats.attacks, hits + blocked + misses);
  assert.equal(stats.attacks, Object.values(stats.moves).reduce((a, b) => a + b, 0));
}

test('holding Guard before landing counts one action on acceptance', () => {
  const { match, p, inputs, a, step, until } = duel();
  match.cmd('up');
  until(() => p.y > .1);
  inputs[0].guard = true;
  step();
  assert.equal(a.actions, 1);
  until(() => p.guard);
  step(48);
  assert.equal(a.actions, 2);
  inputs[0].guard = false;
  step();
  inputs[0].guard = true;
  step();
  assert.equal(a.actions, 3);
});

test('tracking is optional and scoped to the match, including same-pet duels', () => {
  const match = new Match(0, 0, 1);
  assert.equal(match.fightStats, undefined);
  const sides = trackFight(match);
  assert.equal(trackFight(match), sides);
  assert.deepEqual(sides, [emptyFight(), emptyFight()]);
  assert.notEqual(sides[0].moves, sides[1].moves);
  const { a, d, match: mirror, step } = duel('micky', 'micky');
  mirror.cmd('range', 0, true);
  mirror.cmd('range', 1, true);
  step(300);
  // A clash spends both meters without giving either pet an attack hit.
  for (const side of [a, d]) {
    expectAttack(side, 0, 0, 1);
    assert.equal(side.damage, 0);
    assert.equal(side.specials, 1);
    assert.equal(side.seconds, mirror.time);
  }
  assert.deepEqual(sides, [emptyFight(), emptyFight()]);
});

test('a four-pulse beam is a single attempt with a four-hit combo', () => {
  const { match, a, d, b, step } = duel();
  match.cmd('range', 0, true);
  step(360);
  expectAttack(a, 1, 0, 0);
  assert.deepEqual(a.moves, { beam: 1 });
  assert.equal(a.bestCombo, 4);
  assert.equal(a.bestDamage, a.damage);
  assert.equal(a.damage, MAX_HP - b.hp);
  assert.equal(a.damage, d.taken);
  assert.equal(a.seconds, match.time); // impact freeze is not playing time
});

test('chip is damage, holding guard is one block, and one clean pulse upgrades a guarded attack', () => {
  for (const release of [true, false]) {
    const { match, b, a, d, inputs, until, step } = duel();
    inputs[1].guard = true;
    match.cmd('range', 0, true);
    until(() => b.hp < MAX_HP);
    expectAttack(a, 0, 1, 0);
    if (release) inputs[1].guard = false;
    step(180);
    assert.equal(d.actions, 1);
    assert.equal(d.blocks, 1);
    assert.equal(d.parries, 0);
    assert.equal(a.damage, MAX_HP - b.hp);
    assert.equal(d.taken, a.damage);
    if (release) {
      expectAttack(a, 1, 0, 0);
      assert.equal(a.bestDamage, a.damage - CHIP_DAMAGE);
      assert.equal(a.bestCombo, 3);
    } else {
      expectAttack(a, 0, 1, 0);
      assert.equal(a.damage, 4 * CHIP_DAMAGE);
      assert.equal(a.bestDamage, 0);
    }
  }
});

test('shot contact credits the correct attempt even after a second cast of the same move', () => {
  const { match, a, step } = duel('winstony', 'kabosu', 7.8);
  match.cmd('range');
  step(90);
  assert.equal(match.shots.length, 1);
  match.cmd('range');
  step(1);
  assert.notEqual(match.players[0].move, match.shots[0].m.source);
  step(250);
  expectAttack(a, 2, 0, 0);
  assert.deepEqual(a.moves, { quasar: 2 });
  assert.equal(a.bestCombo, 1);
  assert.ok(a.damage > a.bestDamage);
});

test('Play Fetch gives the defender the return damage, capped at remaining HP', () => {
  const { match, a, d, p, b, inputs, until, step } = duel('enzo', 'kabosu', 6);
  p.hp = 7;
  match.cmd('range');
  until(() => match.shots.some(s => b.x - s.x < .95));
  inputs[1].guard = true;
  until(() => match.winner === 1);
  expectAttack(a, 0, 1, 0);
  expectAttack(d, 0, 0, 0);
  assert.deepEqual([d.parries, d.reflects, d.blocks, d.actions], [1, 1, 0, 1]);
  assert.deepEqual([a.taken, d.damage, d.bestDamage], [7, 7, 7]);
  assert.equal(d.knockouts, 1);
  const end = d.seconds;
  step(120);
  assert.equal(d.seconds, end);
  assert.equal(d.knockouts, 1);
});

test('a counter stops an attack while a normal interruption or an evade is a miss', () => {
  for (const mode of ['counter', 'jab', 'evade']) {
    const { match, a, d, inputs, step } = duel('micky', 'grumpy');
    match.cmd('heavy');
    if (mode === 'evade') {
      step(17);
      inputs[1].down = true;
    } else match.cmd(mode === 'counter' ? 'special' : 'light', 1);
    step(180);
    if (mode === 'counter') {
      expectAttack(a, 0, 1, 0);
      assert.equal(d.parries, 1);
    } else expectAttack(a, 0, 0, 1);
  }
});

test('APM ignores held inputs, refused commands and uncommitted charge time', () => {
  const { match, a, p, inputs, step } = duel('winstony');
  p.meter = 0;
  match.cmd('special');
  step();
  assert.equal(a.actions, 0);
  p.meter = 100;
  match.cmd('special');
  inputs[0].special = true;
  step(20);
  assert.equal(a.actions, 0);
  step(150);
  assert.deepEqual(a.moves, { loud: 1 });
  assert.equal(a.actions, 1);
  inputs[0].guard = true;
  step(120);
  assert.equal(a.actions, 2);
  inputs[0].guard = false;
  step();
  match.cmd('left');
  assert.equal(a.actions, 2);
  match.cmd('left');
  assert.equal(a.actions, 3);
  step(35);
  match.cmd('up');
  step();
  assert.equal(a.actions, 4);
});

test('food is credited to the collector and a timeout awards no knockout', () => {
  const { match, b, a, d, step } = duel();
  b.hp = MAX_HP - 100;
  match.food = { x: b.x, kind: 'heal', age: 1, life: 7 };
  step(10);
  assert.equal(d.pickups, 1);
  assert.equal(a.pickups, 0);
  match.deadline = match.time + STEP;
  step();
  assert.equal(match.winner, 0);
  assert.equal(a.knockouts, 0);
  assert.equal(d.taken, 0);
});
