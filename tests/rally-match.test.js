import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, STEP, MAX_HP, moveData } from '../src/combat.js';
import { toHP } from '../src/health.js';

const hold = { guard: true, modifier: true };
const windup = Math.round(0.25 / STEP);
const duration = Math.round(4 / STEP);

function round() {
  const events = [];
  const match = new Match(
    0,
    0,
    0,
    (type, p, amount) => {
      events.push({ type, side: p.side, amount });
    },
    { cpu: [false, false], food: false },
  );
  const [a, b] = match.players;
  a.hp = 30;
  function tick(count, first, second) {
    for (let i = 0; i < count; i++) match.step(first, STEP, second);
  }
  return { match, a, b, tick, events: (type) => events.filter((event) => event.type === type) };
}

test('only the trailing side can trigger Second Wind, even in a shared mirror match', () => {
  for (const side of [0, 1]) {
    const { match, tick, events } = round();
    const low = match.players[side];
    const leader = match.players[1 - side];
    // Test both cutoffs one HP outside the window before meeting both exactly.
    low.hp = 251;
    leader.hp = MAX_HP;
    tick(windup, hold, hold);
    low.hp = 250;
    leader.hp = 499;
    tick(windup, hold, hold);
    leader.hp++;
    tick(windup - 1, hold, hold);
    assert.equal(events('rally').length, 0);
    tick(1, hold, hold);
    assert.deepEqual(events('rally'), [{ type: 'rally', side, amount: 80 }]);
    assert.equal(low.hp, 330);
    assert.equal(low.rallyTime, 4);
    assert.equal(leader.hp, 500);
    assert.equal(leader.rallyTime, 0);
    assert.equal(leader.rallyUsed, false);
  }
});

test('a jump interrupts the hold and the full windup is required after landing', () => {
  const { match, tick, a, events } = round();
  tick(windup - 1, hold);
  match.cmd('up');
  tick(1, hold);
  assert.ok(a.y > 0);
  assert.equal(a.rallyCharge, 0);
  for (let i = 0; a.y > 0 && i < 120; i++) tick(1, hold);
  assert.equal(a.y, 0);
  tick(windup - 1, hold);
  assert.equal(events('rally').length, 0);
  tick(1, hold);
  assert.equal(a.hp, 110);
  tick(duration + windup, hold);
  assert.equal(events('rally').length, 1);
  assert.equal(a.hp, 110);
  assert.equal(a.rallyTime, 0);
});

test('charging keeps the normal perfect guard window and hit-stop pauses both timers', () => {
  const { match, tick, a, b, events } = round();
  b.x = a.x + 1.2;
  match.cmd('light', 1);
  for (let i = 0; match.freeze <= 0 && i < windup; i++) tick(1, hold);
  assert.equal(events('parry').length, 1);
  assert.ok(b.stun > 0);
  const charge = a.rallyCharge;
  assert.ok(charge > 0 && charge < 0.25);
  for (let i = 0; match.freeze > 0 && i < windup; i++) tick(1, hold);
  assert.equal(a.rallyCharge, charge);
  tick(windup - Math.round(charge / STEP), hold);
  assert.equal(a.rallyTime, 4);

  // Activating never grants another perfect guard while holding the buttons.
  tick(60, hold);
  b.x = a.x + 1.2;
  match.cmd('light', 1);
  for (let i = 0; match.freeze <= 0 && i < windup; i++) tick(1, hold);
  assert.equal(events('block').length, 1);
  assert.equal(events('parry').length, 1);
  const remaining = a.rallyTime;
  assert.ok(remaining > 0 && remaining < 4);
  for (let i = 0; match.freeze > 0 && i < windup; i++) tick(1, hold);
  assert.equal(a.rallyTime, remaining);
});

test('an actual heavy strike uses the stronger of Second Wind and a golden fish at impact', () => {
  for (const [pickup, wait, boost] of [
    ['none', 0, 1.15],
    ['none', duration, 1],
    ['during', 0, 1.25],
    ['before', 0, 1.15],
  ]) {
    const { match, tick, a, b, events } = round();
    function catchFish() {
      match.food = { kind: 'power', age: 1, x: a.x };
      tick(1);
      assert.equal(events('pickup').length, 1);
      assert.equal(a.powerTime, 6);
    }
    if (pickup === 'before') {
      catchFish();
      tick(Math.round(5.7 / STEP)); // The fish wears off during the heavy windup.
    }
    tick(windup, hold);
    assert.equal(a.rallyTime, 4);
    if (pickup === 'during') catchFish();
    tick(wait);
    b.x = a.x + 1.2;
    match.cmd('heavy');
    tick(40);
    assert.equal(events('hit').length, 1);
    assert.equal(MAX_HP - b.hp, toHP(Math.round(moveData.heavy[3] * a.pet.power * boost)));
  }
});

test('a knockout cannot be healed and no aura carries into a finish or sudden cuddle', () => {
  const dead = round();
  dead.tick(windup - 1, hold);
  dead.a.hp = 0;
  dead.tick(windup, hold);
  assert.equal(dead.match.winner, 1);
  assert.equal(dead.a.hp, 0);
  assert.equal(dead.events('rally').length, 0);
  for (const tie of [false, true]) {
    const { match, tick, a, b, events } = round();
    tick(windup, hold);
    assert.equal(a.rallyTime, 4);
    if (tie) b.hp = a.hp;
    match.deadline = match.time + STEP;
    tick(1, hold);
    assert.equal(a.rallyTime, 0);
    assert.equal(match.winner, tie ? null : 1);
    if (tie) {
      assert.equal(events('overtime').length, 1);
      assert.equal(a.hp, 1);
      assert.equal(b.hp, 1);
      tick(windup, hold, hold);
      assert.equal(events('rally').length, 1);
    }
  }
});

test('a CPU has to guard for the same full charge time to recover', () => {
  const match = new Match(0, 0, 2, undefined, { cpu: [false, true], food: false, random: () => 0 });
  const cpu = match.players[1];
  cpu.hp = 25;
  cpu.brain = 0;
  for (let i = 0; i < windup - 1; i++) {
    match.step();
    assert.equal(cpu.guard, true);
    assert.equal(cpu.hp, 25);
  }
  match.step();
  assert.equal(cpu.hp, 105);
  assert.equal(cpu.rallyTime, 4);
});
