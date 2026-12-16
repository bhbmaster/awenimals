import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, STEP, MAX_HP, ROUND_SECONDS, EDGE, moveData } from '../src/combat.js';
import { HEAL } from '../src/food.js';
import { toHP } from '../src/health.js';
import { pets } from '../src/pets.js';

function round(roll = 0.5, food = true) {
  const pickups = [];
  const match = new Match(0, 0, 0, (event, fighter, detail) => {
    if (event === 'pickup') pickups.push({ side: fighter.side, ...detail });
  }, { cpu: [false, false], random: () => roll, food });
  const [a, b] = match.players;
  function tick(seconds) {
    for (let i = 0; i < Math.round(seconds / STEP); i++) match.step();
  }
  function waitFor(test, limit = 10) {
    for (let i = 0; !test() && i < limit / STEP; i++) match.step();
    assert.ok(test(), 'Timed out after ' + limit + 's');
  }
  return { match, a, b, pickups, tick, waitFor };
}

test('snacks drop at varied times and reachable positions, expire and respawn', () => {
  for (const roll of [0, 0.43, 0.999]) {
    const { match, a, b, pickups, tick, waitFor } = round(roll);
    a.x = EDGE - 1.04;
    b.x = EDGE;
    tick(4.9);
    assert.equal(match.food, null);
    waitFor(() => match.food);
    assert.ok(Math.abs(match.time - (5 + 4 * roll)) <= STEP + 1e-8);
    const first = match.food;
    assert.ok(first.x >= -EDGE && first.x < a.x - 0.52);
    assert.ok(first.y > 3 && first.age <= STEP);
    tick(0.8);
    assert.equal(first.y, 0.32);
    const life = first.life;
    match.freeze = 0.25;
    tick(0.2);
    assert.equal(first.life, life);
    waitFor(() => !match.food);
    const expired = match.time;
    waitFor(() => match.food, 13);
    assert.notEqual(match.food, first);
    assert.ok(Math.abs(match.time - expired - (7 + roll * 5)) <= STEP + 1e-8);
    assert.equal(pickups.length, 0);
  }
});

test('a heal waits for an injured pet, restores up to 53 HP and fires one event', () => {
  assert.equal(HEAL, 53);
  for (const hp of [240, MAX_HP - 4]) {
    const { match, a, b, pickups, tick, waitFor } = round(0.25);
    b.hp = hp;
    waitFor(() => match.food);
    const { x, kind } = match.food;
    assert.equal(kind, 'heal');
    a.x = x;
    tick(1);
    assert.ok(match.food, 'a full health fighter should leave it available');
    a.x = x - 1.5;
    b.x = x;
    tick(0.5);
    const amount = Math.min(HEAL, MAX_HP - hp);
    assert.equal(b.hp, hp + amount);
    assert.equal(match.food, null);
    assert.deepEqual(pickups, [{ side: 1, kind, amount, duration: 0, x, y: 0.32 }]);
  }
});

test('a nearly full CPU still seeks a healing snack when injured', () => {
  const match = new Match(0, 0, 1, undefined, { random: () => 0.25 });
  const cpu = match.players[1];
  cpu.hp = MAX_HP - HEAL - 3;
  cpu.brain = 0;
  match.food = { kind: 'heal', x: cpu.x + 1, age: 1 };
  match.step();
  assert.ok(cpu.walk > 0);
  for (let i = 0; i < 0.4 / STEP && match.food; i++) match.step();
  assert.equal(cpu.hp, MAX_HP - 3);
  assert.equal(match.food, null);
});

test('an airborne catch grants six seconds of extra damage only to the collector', () => {
  const { match, a, b, pickups, tick, waitFor } = round();
  waitFor(() => match.food);
  a.x = match.food.x;
  match.cmd('up');
  tick(0.19);
  assert.equal(pickups.length, 0);
  waitFor(() => pickups.length > 0);
  assert.ok(a.y > 0 && pickups[0].y > 1.5);
  assert.equal(pickups[0].kind, 'power');
  assert.equal(pickups[0].amount, 1.25);
  assert.equal(pickups[0].duration, 6);
  assert.equal(a.powerTime, 6);
  assert.equal(b.powerBoost, 1);
  match.freeze = 0.2;
  tick(0.1);
  assert.equal(a.powerTime, 6);
  tick(0.55);
  b.x = a.x + 1.2;
  match.cmd('light');
  tick(0.3);
  assert.equal(MAX_HP - b.hp, toHP(Math.round(moveData.jab[3] * a.pet.power * 1.25)));
  assert.ok(a.powerTime > 5);
  tick(a.powerTime);
  assert.equal(a.powerTime, 0);
  assert.equal(a.powerBoost, 1);
  assert.equal(pickups.length, 1);
});

function beg(kind, age = 1) {
  const rumi = pets.findIndex((p) => p.id === 'rumi');
  const match = new Match(rumi, rumi, 0, undefined, { cpu: [false, false], food: false });
  match.food = { kind, x: 0, age };
  function hold(seconds, left, right = false) {
    for (let i = 0; i < Math.round(seconds / STEP); i++)
      match.step({ guard: left }, STEP, { guard: right });
  }
  return { match, hold };
}

test('Treat Please starts after a held guard, stops on release and collects edible snacks', () => {
  for (const [kind, age] of [['heal', 1], ['power', 0]]) {
    const { match, hold } = beg(kind, age);
    const [p] = match.players;
    const injured = MAX_HP - 100;
    p.hp = injured;
    hold(0.2 - STEP, true);
    assert.equal(match.food.x, 0);
    hold(0.1, true);
    assert.ok(Math.abs(match.food.x + 0.3) < 1e-8);
    assert.equal(p.traitLabel, 'Treat Please');
    const x = match.food.x;
    hold(0.4, false);
    assert.equal(match.food.x, x);
    assert.equal(p.traitTime, 0);
    hold(0.7, true);
    assert.equal(match.food, null);
    assert.equal(p.hp, injured + (kind === 'heal' ? HEAL : 0));
    assert.equal(p.powerTime > 0, kind === 'power');
  }
});

test('a snack stays put when neither Rumi can eat it or opposing pulls cancel', () => {
  const { match, hold } = beg('heal');
  const [a, b] = match.players;
  hold(0.4, true);
  assert.equal(match.food.x, 0, 'full health');
  a.hp = b.hp = MAX_HP - 100;
  a.x = -2.41;
  hold(0.4, true);
  assert.equal(match.food.x, 0, 'beyond reach');
  hold(0.4, false);
  a.x = -b.x;
  hold(0.7, true, true);
  assert.equal(match.food.x, 0, 'opposed pulls');
  assert.ok(a.traitTime && b.traitTime);
  hold(0.6, false, true);
  assert.equal(match.food, null);
  assert.equal(b.hp - a.hp, HEAL);
});

test('a contested pickup has exactly one winner and either seat can win', () => {
  const winners = [];
  for (const roll of [0.2, 0.8]) {
    const { match, a, b, pickups, waitFor } = round(roll);
    waitFor(() => match.food);
    a.x = match.food.x - 0.514;
    b.x = match.food.x + 0.514;
    waitFor(() => pickups.length > 0);
    assert.equal(pickups.length, 1);
    assert.equal(match.food, null);
    assert.equal(a.powerBoost + b.powerBoost, 2.25);
    winners.push(pickups[0].side);
  }
  assert.deepEqual(winners.sort(), [0, 1]);
});

test('a knockout or tiebreak takes priority over food, and food can be disabled', () => {
  const disabled = round(0, false);
  disabled.tick(25);
  assert.equal(disabled.match.food, null);
  assert.equal(disabled.pickups.length, 0);
  for (const tie of [false, true]) {
    const { match, a, b, tick, waitFor, pickups } = round(0);
    a.hp = b.hp = 35;
    waitFor(() => match.food);
    tick(1);
    a.x = match.food.x;
    if (tie) match.time = ROUND_SECONDS - STEP;
    else a.hp = 0;
    match.step();
    assert.equal(match.food, null);
    assert.equal(pickups.length, 0);
    assert.equal(match.winner, tie ? null : 1);
    if (tie) {
      tick(7);
      assert.equal(match.food, null);
      assert.equal(a.hp, 1);
      assert.equal(b.hp, 1);
    }
  }
});
