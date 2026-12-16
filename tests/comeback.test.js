import test from 'node:test';
import assert from 'node:assert/strict';
import { canRally, updateRally } from '../src/comeback.js';

const hold = { guard: true, modifier: true };
function setup() {
  const p = { hp: 250, maxHp: 1000, guard: true, rallyUsed: false, rallyCharge: 0, rallyTime: 0 };
  const rival = { ...p, hp: 500 };
  const events = [];
  const emit = (type, fighter, amount) => events.push({ type, fighter, amount });
  function ticks(n, input = hold) {
    for (let i = 0; i < n; i++) updateRally(p, rival, input, 1 / 120, emit);
  }
  return { p, rival, events, ticks };
}

test('Second Wind requires both low health and a full quarter-bar deficit', () => {
  const { p, rival } = setup();
  for (const [hp, enemyHP, eligible] of [
    [250, 500, true],
    [251, 1000, false],
    [250, 499, false],
    [1, 250, false],
    [1, 251, true],
    [1, 1, false],
    [0, 1000, false],
  ]) {
    p.hp = hp;
    rival.hp = enemyHP;
    assert.equal(canRally(p, rival), eligible, `${hp} vs ${enemyHP}`);
  }
  p.maxHp = rival.maxHp = 400;
  p.hp = 100;
  rival.hp = 200;
  assert.ok(canRally(p, rival));
  rival.hp--;
  assert.ok(!canRally(p, rival));
});

test('a full quarter-second guard and modifier hold grants one heal and four seconds of aura', () => {
  const { p, rival, ticks, events } = setup();
  p.hp = 30;
  p.powerTime = 6;
  p.powerBoost = 1.25;
  ticks(29);
  assert.ok(p.rallyCharge > 0);
  assert.equal(p.hp, 30);
  assert.equal(events.length, 0);
  ticks(1);
  assert.equal(p.hp, 110);
  assert.equal(p.rallyCharge, 0);
  assert.equal(p.rallyTime, 4);
  assert.equal(p.rallyUsed, true);
  assert.equal(canRally(p, rival), false);
  assert.deepEqual(events, [{ type: 'rally', fighter: p, amount: 80 }]);
  assert.equal(p.powerTime, 6);
  assert.equal(p.powerBoost, 1.25);
  p.guard = false;
  ticks(479, {});
  assert.ok(p.rallyTime > 0);
  ticks(1, {});
  assert.equal(p.rallyTime, 0);
  p.guard = true;
  ticks(120);
  assert.equal(events.length, 1);
  assert.equal(p.hp, 110);
  assert.equal(rival.hp, 500);
});

test('releasing a button, losing guard or closing the gap resets the whole hold', () => {
  const { p, rival, ticks, events } = setup();
  ticks(29);
  ticks(1, { modifier: true });
  assert.equal(p.rallyCharge, 0);
  ticks(29);
  ticks(1, { guard: true });
  assert.equal(p.rallyCharge, 0);
  ticks(29);
  p.guard = false;
  ticks(1);
  assert.equal(p.rallyCharge, 0);
  p.guard = true;
  ticks(29);
  rival.hp--;
  ticks(1);
  assert.equal(p.rallyCharge, 0);
  rival.hp++;
  ticks(29);
  assert.equal(events.length, 0);
  ticks(1);
  assert.equal(events.length, 1);
});
