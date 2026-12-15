import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, STEP, specials, moveData } from '../src/combat.js';
import { pets } from '../src/pets.js';

// Keep real hit detection, timing, input buffering and hit-stop. Give the second
// fighter scripted controls so the assertions do not depend on AI randomness.
function duel(first = 'winstony', second = 'bender', distance = 1.3) {
  const index = (id) => pets.findIndex((pet) => pet.id === id);
  const events = [];
  const match = new Match(index(first), index(second), 1, (type, fighter, info) => {
    events.push({ type, side: fighter.side, move: info?.name ?? info, damage: info?.damage });
  });
  const [a, b] = match.players;
  a.x = -distance / 2;
  b.x = distance / 2;
  const other = { axis: 0, down: false, special: false };
  match.cpu = () => other;
  function tick(seconds, controls = {}) {
    const input = { axis: 0, ...controls };
    for (let n = Math.round(seconds / STEP); n > 0; n--) match.step(input);
  }
  const seen = (type) => events.filter((e) => e.type === type);
  return { match, a, b, other, tick, seen };
}

for (const pet of pets) {
  test(pet.name + ' can land ' + pet.move + ' and spends a full meter', () => {
    assert.ok(specials.has(pet.kind) && moveData[pet.kind]);
    const { match, a, b, tick, seen } = duel(pet.id);
    match.cmd('special', 0, true);
    tick(1.4);
    assert.deepEqual(
      seen('special').map((e) => e.move),
      [pet.kind],
    );
    const hits = seen('hit');
    assert.equal(hits.length, ['blitz', 'pop'].includes(pet.kind) ? 3 : 1);
    assert.ok(hits.every((e) => e.side === 1 && e.damage > 0 && e.move === pet.kind));
    assert.equal(
      100 - b.hp,
      hits.reduce((total, e) => total + e.damage, 0),
    );
    assert.equal(a.hp, 100);
    assert.ok(a.meter < 10);
    assert.equal(a.move, null);
    match.cmd('special', 0, true);
    tick(0.1);
    assert.equal(seen('empty').length, 1);
    assert.equal(seen('special').length, 1);
  });
}

test('Winstony taps, holds, or falls back to the affordable honk', () => {
  for (const [held, meter, expected, cost] of [
    [false, 100, 'honk', 20],
    [true, 100, 'loud', 50],
    [true, 35, 'honk', 20],
  ]) {
    const { match, a, tick, seen } = duel();
    a.meter = meter;
    match.cmd('special');
    tick(0.36, { special: held });
    tick(0.5);
    assert.deepEqual(
      seen('hit').map((e) => e.move),
      [expected],
    );
    assert.ok(a.meter >= meter - cost && a.meter < meter - cost + 4);
  }
});

test('a timely guard refills Winstony and allows the powered special', () => {
  const { match, a, b, tick, seen } = duel();
  a.meter = 0;
  match.cmd('light', 1);
  tick(0.22, { down: true });
  assert.equal(seen('parry').length, 1);
  assert.equal(a.hp, 100);
  assert.equal(a.meter, 100);
  assert.ok(b.stun > 0);
  match.cmd('special', 0, true);
  tick(0.5);
  assert.equal(seen('hit')[0].move, 'nova');
});

test('holding guard blocks ordinary blows and chip damage cannot end a round', () => {
  const { match, other, b, tick, seen } = duel();
  other.down = true;
  tick(0.3);
  match.cmd('light');
  tick(0.6);
  assert.equal(b.hp, 100);
  b.hp = 1;
  match.cmd('special', 0, true);
  tick(0.6);
  assert.equal(seen('block').length, 2);
  assert.equal(b.hp, 1);
  assert.equal(match.winner, null);
});

test('buffered strikes chain on contact and a heavy third strike launches', () => {
  for (const [last, finisher] of [
    ['light', 'slap'],
    ['heavy', 'upper'],
  ]) {
    const { match, a, b, tick, seen } = duel();
    a.meter = 0;
    for (const key of ['light', 'light', last]) match.cmd(key);
    tick(0.68);
    assert.deepEqual(
      seen('hit').map((e) => e.move),
      ['jab', 'cross', finisher],
    );
    assert.equal(match.best, 3);
    assert.equal(a.damage, 100 - b.hp);
    assert.ok(a.meter > 10);
    if (last === 'heavy') assert.ok(b.y > 0);
    tick(1.5);
    assert.equal(a.combo, 0);
    assert.equal(b.y, 0);
  }
});

test('a missed jab cannot cancel directly into a cross', () => {
  const { match, b, tick, seen } = duel('emmy', 'moo', 4);
  match.cmd('light');
  match.cmd('light');
  tick(1);
  assert.equal(b.hp, 100);
  assert.equal(match.best, 0);
  assert.ok(seen('swipe').every((e) => e.move === 'jab'));
});

test('Grumpy Cat catches a jab and delivers a stronger counter', () => {
  const normal = duel('grumpy');
  normal.match.cmd('special');
  normal.tick(0.8);
  const { match, a, b, tick, seen } = duel('grumpy');
  match.cmd('special');
  match.cmd('light', 1);
  tick(0.8);
  assert.equal(seen('parry').length, 1);
  assert.equal(a.hp, 100);
  assert.ok(b.hp < normal.b.hp && a.meter > normal.a.meter);
});

test('Moo Deng takes reduced damage while rushing through a jab', () => {
  const { match, a, b, tick, seen } = duel('moo');
  match.cmd('special');
  match.cmd('light', 1);
  tick(0.48);
  assert.deepEqual(
    seen('hit').map((e) => e.move),
    ['jab', 'rush'],
  );
  const fullDamage = Math.round(moveData.jab[3] * b.pet.power);
  assert.ok(a.hp < 100 && a.hp > 100 - fullDamage);
  assert.ok(b.y > 0);
});

test('Pop Cat launches three projectiles that travel independently of the fighter', () => {
  const { match, b, tick, seen } = duel('oatmeal', 'emmy', 4.7);
  match.cmd('special');
  tick(0.43);
  assert.equal(match.shots.length, 3);
  assert.equal(b.hp, 100);
  tick(1.1);
  assert.equal(match.shots.length, 0);
  assert.equal(seen('hit').length, 3);
});

test('a projectile landing after Bender’s shock wave does not clear Pop Cat’s stun', () => {
  const { match, a, b, tick, seen } = duel('bender', 'oatmeal', 3);
  match.cmd('special');
  match.cmd('special', 1);
  tick(0.65);
  assert.deepEqual(
    seen('hit').map((e) => e.move),
    ['stun', 'pop'],
  );
  assert.ok(a.stun > 0 && b.stun > 0);
});

test('Micky’s High Note catches a late approach once and restores eight HP over two seconds', () => {
  const { match, a, b, tick, seen, other } = duel('micky', 'bender', 4.5);
  a.hp = 71;
  match.cmd('special');
  tick(0.25);
  assert.equal(b.hp, 100);
  other.axis = -1;
  tick(0.2);
  assert.equal(seen('hit').length, 1);
  assert.equal(a.purr, 8);
  assert.equal(a.hp, 71);
  tick(1.1); // Includes the short impact freeze.
  assert.equal(a.hp, 75);
  assert.equal(a.purr, 4);
  tick(1.3);
  assert.equal(a.hp, 79);
  assert.equal(a.purr, 0);
  assert.equal(seen('heal').length, 8);
  assert.equal(seen('hit').length, 1);
});

test('Micky gets no healing from a blocked or missed meow', () => {
  for (const guarding of [true, false]) {
    const { match, a, other, tick, seen } = duel('micky', 'bender', guarding ? 3 : 5);
    a.hp = 42;
    other.down = guarding;
    match.cmd('special');
    tick(3);
    assert.equal(seen('block').length, guarding ? 1 : 0);
    assert.equal(seen('heal').length, 0);
    assert.equal(a.hp, 42);
  }
});

test('Micky’s recovery works on either side and stops at the health cap', () => {
  const { match, b, tick, seen } = duel('kabosu', 'micky');
  b.hp = 98;
  match.cmd('special', 1);
  tick(3);
  assert.equal(b.hp, 100);
  assert.deepEqual(
    seen('heal').map((e) => e.side),
    [1, 1],
  );
  assert.equal(b.purr, 0);
});

test('Micky’s loaf absorbs chip damage and stays put against a charging dog', () => {
  const { match, a, b, seen, tick } = duel('micky', 'emmy', 2);
  const anchor = a.x;
  const guard = { down: true };
  tick(0.3, guard);
  match.cmd('special', 1);
  tick(1, guard);
  assert.equal(seen('block').length, 3);
  assert.equal(a.hp, 100);
  assert.equal(a.x, anchor);
  assert.equal(a.vx, 0);
  assert.ok(b.x - a.x >= 1);
  match.cmd('heavy', 1);
  tick(0.5);
  assert.ok(a.hp < 100 && a.x < anchor);
});

test('Micky can also anchor the right side of the arena', () => {
  const { match, other, b, tick } = duel('kabosu', 'micky', 1.03);
  const anchor = b.x;
  other.down = true;
  tick(0.6, { axis: 1 });
  match.cmd('heavy');
  tick(1, { axis: 1 });
  assert.equal(b.x, anchor);
  assert.equal(b.hp, 100);
  tick(2, { axis: -1 });
  assert.equal(b.x, anchor);
});

test('a jump has one air hop and the ground restores it', () => {
  const { match, a, tick, seen } = duel();
  for (let i = 0; i < 3; i++) {
    match.cmd('up');
    tick(0.1);
  }
  assert.equal(seen('jump').length, 2);
  assert.ok(a.y > 0);
  tick(1);
  assert.equal(a.y, 0);
  assert.ok(a.airHop);
});

test('a double-tap dashes and both fighters stay inside the arena', () => {
  const { match, a, b, tick, seen, other } = duel();
  match.cmd('left');
  tick(0.1);
  match.cmd('left');
  tick(0.05);
  assert.equal(seen('dash').length, 1);
  assert.ok(a.dash > 0 && a.x < -0.9);
  other.axis = 1;
  tick(3, { axis: -1 });
  assert.ok(a.x >= -3.68 && b.x <= 3.68 && b.x - a.x <= 5.091);
});

test('a timer tie enters sudden cuddle and the next hit ends the match once', () => {
  const { match, a, b, tick, seen } = duel();
  match.time = 60 - STEP;
  a.purr = 3;
  a.healAt = 60.2;
  tick(STEP);
  assert.equal(seen('overtime').length, 1);
  assert.equal(match.winner, null);
  assert.equal(a.hp, 1);
  assert.equal(b.hp, 1);
  assert.equal(a.purr, 0);
  assert.ok(match.remaining > 7 && match.remaining <= 8);
  match.cmd('light');
  tick(0.5);
  assert.equal(match.winner, 0);
  const end = match.time;
  match.cmd('special', 1);
  tick(1);
  assert.equal(match.time, end);
  assert.deepEqual(
    seen('finish').map((e) => e.side),
    [0],
  );
});

test('when the timer runs out the fighter with more health wins', () => {
  const { match, a, tick } = duel();
  a.hp = 94;
  tick(60.1);
  assert.equal(match.winner, 1);
  assert.equal(match.remaining, 0);
});
