import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, STEP, MAX_HP, moveData } from '../src/combat.js';
import { pets } from '../src/pets.js';
import { trait } from '../src/traits.js';

function practice(id, gap = 1.24) {
  const i = pets.findIndex((pet) => pet.id === id);
  assert.ok(i >= 0, 'Missing pet ' + id);
  const match = new Match(i, i === 0 ? 1 : 0, 0);
  const [p, b] = match.players;
  p.x = -gap / 2;
  b.x = gap / 2;
  match.cpu = () => ({ axis: 0 });
  function advance(seconds, axis = 0) {
    for (let i = 0; i < Math.round(seconds / STEP); i++) match.step({ axis });
  }
  return { match, p, b, advance };
}

function pair(id) {
  return practice(id).match.players;
}

test('fighter tuning is positive and documented, and a basic guest needs no trait', () => {
  for (const pet of pets) {
    if (pet.trait) assert.ok(pet.trait.name && pet.trait.description, pet.id);
    for (const key of ['jump', 'airControl', 'gravity', 'weight', 'dash']) {
      const gain = pet.physics?.[key] ?? 1;
      assert.ok(Number.isFinite(gain) && gain > 0, pet.id + ' ' + key);
    }
  }
  const guest = { pet: { id: 'guest' }, meter: 1 };
  trait('parry', guest, {});
  trait('tick', guest, {}, { dt: STEP });
  assert.equal(guest.meter, 1);
  assert.ok(!guest.traitTime);
});

test('Winstony observes a parry, while ordinary guard leaves his meter alone', () => {
  const [p, b] = pair('winstony');
  p.meter = 3;
  trait('guard', p, b);
  assert.equal(p.meter, 3);
  trait('parry', p, b);
  assert.equal(p.meter, 100);
  assert.equal(p.traitLabel, 'Observe');
  for (let i = 0; i < 120; i++) trait('tick', p, b, { dt: STEP });
  assert.equal(p.traitTime, 0);
  assert.equal(p.traitLabel, '');
});

test('Emmy gets one extra jump per flight on a light hit after the double jump', () => {
  const [p, b] = pair('emmy');
  p.y = 0.8;
  trait('hit', p, b, { name: 'air' });
  assert.ok(!p.usedTripleHop);
  p.airHop = false;
  trait('hit', p, b, { name: 'dive' });
  assert.equal(p.airHop, false);
  trait('hit', p, b, { name: 'air' });
  assert.equal(p.airHop, true);
  p.airHop = false;
  trait('jump', p, b, { air: true });
  trait('hit', p, b, { name: 'air' });
  assert.equal(p.airHop, false);
  trait('land', p, b);
  assert.equal(p.usedTripleHop, false);
});

test('Bender extends an opening Head Tilt without looping the bonus or breaking armor', () => {
  const [p, b] = pair('bender');
  b.stun = 0.48;
  b.vx = 1.2;
  trait('hit', p, b, { name: 'tilt', continuing: true });
  assert.equal(b.stun, 0.48);
  b.move = { name: 'tank' };
  trait('hit', p, b, { name: 'tilt', continuing: false });
  assert.equal(b.vx, 1.2);
  b.move = null;
  trait('hit', p, b, { name: 'tilt', continuing: false });
  assert.equal(b.stun, 0.61);
  assert.equal(b.vx, 0);
  assert.equal(b.hp, MAX_HP);
});

test('Kabosu can fetch in either direction, once within the evade window', () => {
  for (const side of [-1, 1]) {
    const [p, b] = pair('kabosu');
    b.x = p.x + side * 2;
    trait('evade', p, b);
    trait('jump', p, b, { air: false });
    assert.equal(Math.sign(p.vx), side);
    p.vx = 0;
    trait('jump', p, b, { air: false });
    assert.equal(p.vx, 0);
    trait('evade', p, b);
    trait('tick', p, b, { dt: 1 });
    trait('jump', p, b, { air: false });
    assert.equal(p.vx, 0);
  }
});

test('Grumpy Cat spends her grudge on a single heavy and keeps its recovery', () => {
  const [p, b] = pair('grumpy');
  trait('guard', p, b);
  trait('start', p, b, { name: 'jab' });
  p.move = { name: 'heavy', start: 0.208, dur: 0.55 };
  trait('start', p, b, p.move);
  assert.ok(p.move.start < 0.208);
  assert.ok(Math.abs(p.move.dur - p.move.start - (0.55 - 0.208)) < 1e-8);
  const start = p.move.start;
  trait('start', p, b, p.move);
  assert.equal(p.move.start, start);
  assert.equal(p.traitTime, 0);
});

test('Pop Cat catches airborne opponents, with no bonus for a grounded launch', () => {
  const [p, b] = pair('oatmeal');
  p.meter = 80;
  b.vy = 5.9;
  trait('hit', p, b, { name: 'snap' });
  assert.equal(p.meter, 80);
  b.y = 0.63;
  trait('hit', p, b, { name: 'snap' });
  assert.equal(p.meter, 95);
  trait('hit', p, b, { name: 'snap' });
  assert.equal(p.meter, 100);
});

test('Moo Deng makes space on a clean jump landing, without damage or stun', () => {
  const [p, b] = pair('moo');
  b.x = p.x + 1.26;
  trait('land', p, b);
  assert.equal(b.vx, 0);
  for (const defense of [{ guard: true }, { y: 0.45 }, { move: { name: 'tank' } }, { x: p.x + 2.8 }]) {
    trait('jump', p, b);
    trait('land', p, { ...b, ...defense });
    assert.equal(p.splashArmed, false);
    assert.ok(!p.traitTime);
  }
  trait('jump', p, b);
  trait('land', p, b);
  assert.ok(b.vx > 0);
  assert.equal(b.hp, MAX_HP);
  assert.equal(b.stun, 0);
});

test('Pesto floats only on double jumps, and attacking restores normal descent', () => {
  const [p, b] = pair('pesto');
  p.vy = -4;
  trait('jump', p, b, { air: false });
  trait('tick', p, b, { dt: STEP });
  assert.equal(p.vy, -4);
  trait('jump', p, b, { air: true });
  trait('tick', p, b, { dt: STEP });
  assert.ok(p.vy < 0 && p.vy > -4);
  p.vy = -4;
  trait('start', p, b, { name: 'dive' });
  trait('tick', p, b, { dt: STEP });
  assert.equal(p.vy, -4);
});

test('Kitty earns On Beat on the third hit, then spends it or loses it after a second', () => {
  for (const wait of [0, 1.1]) {
    const { match, p, b, advance } = practice('kitty');
    match.cmd('light');
    advance(0.13);
    assert.equal(p.traitTime, 0);
    match.cmd('skill');
    advance(0.46);
    assert.ok(b.hp < MAX_HP && p.combo === 3);
    assert.equal(p.traitLabel, 'On Beat');
    advance(wait);
    match.cmd('heavy');
    advance(0.07);
    assert.equal(p.move.name, wait ? 'heavy' : 'upper');
    assert.equal(p.traitTime, 0);
  }
});

test('Micky anchors on guard and leaves the High Note healing schedule to combat', () => {
  const [p, b] = pair('micky');
  p.vx = -1.5;
  trait('guard', p, b);
  assert.equal(p.vx, 0);
  p.purr = 8;
  p.hp = 68;
  trait('hit', p, b, { name: 'meow' });
  assert.equal(p.traitLabel, 'Purring');
  assert.equal(p.purr, 8);
  assert.equal(p.hp, 68);
});

test('Best Friend brings a grounded rival closer without lingering momentum', () => {
  for (const side of [-1, 1]) {
    const { match, p, b, advance } = practice('enzo', 3.1);
    p.x *= side;
    b.x *= side;
    match.cmd('skill', 0, true);
    advance(0.31);
    assert.equal(p.traitLabel, 'Best Friend');
    assert.ok(b.stun > 0);
    const halfway = Math.abs(p.x - b.x);
    assert.ok(halfway > 1.5 && halfway < 3);
    advance(0.38);
    const gap = Math.abs(p.x - b.x);
    assert.ok(gap >= 1 && gap < 1.25);
    assert.equal(Math.abs(b.vx), 0);
    advance(0.42);
    assert.equal(p.traitTime, 0);
    assert.equal(Math.abs(p.x - b.x), gap);
  }
});

test('guard, armor and a jump prevent the pull, and hitting Enzo stops it', () => {
  for (const defense of ['guard', 'armor', 'jump']) {
    const { match, p, b, advance } = practice('enzo', 3);
    if (defense === 'guard') match.cpu = () => ({ guard: true });
    if (defense === 'armor') match.cmd('heavy', 1, true);
    if (defense === 'jump') match.cmd('up', 1);
    match.cmd('skill', 0, true);
    advance(0.32);
    assert.ok(b.hp < MAX_HP, defense + ' should make contact');
    assert.equal(p.traitTime, 0, defense);
    assert.ok(Math.abs(p.x - b.x) >= 2.7, defense);
  }
  const { match, p, b, advance } = practice('enzo', 3);
  match.cmd('skill', 0, true);
  advance(0.31);
  assert.ok(p.traitTime > 0);
  p.stun = 0.08;
  const position = b.x;
  advance(0.22);
  assert.equal(p.traitTime, 0);
  assert.equal(b.x, position);
});

// Drive both sides through the same command queue the keyboard and pads use.
test('Emmy flips relative to her facing, lands, then jumps normally again', () => {
  for (const side of [-1, 1]) {
    for (const axis of [-1, 0, 1]) {
      const { match, p, b, advance } = practice('emmy', 4);
      p.x *= side;
      b.x *= side;
      match.cmd('up', 0, true);
      advance(0.1, axis);
      assert.equal(p.flip, axis * side < 0 ? -1 : 1);
      assert.ok(p.flipAge > 0 && p.flipAge < p.flipDuration);
      assert.ok(p.y > 0 && p.airHop);
      advance(p.flipDuration);
      assert.equal(p.flip, 0);
      assert.equal(p.y, 0);
      match.cmd('up');
      advance(0.1);
      assert.ok(p.y > 0);
      assert.equal(p.flip, 0);
    }
  }
});

test('Emmy can cancel her second flip into an air hit to earn a third jump', () => {
  const { match, p, b, advance } = practice('emmy');
  match.cmd('up');
  advance(0.05);
  match.cmd('up');
  advance(0.02);
  assert.equal(p.flip, 1);
  assert.equal(p.airHop, false);
  const speed = p.vy;
  match.cmd('up');
  advance(STEP);
  assert.ok(p.vy < speed, 'an unearned extra jump must not boost the ascent');
  match.cmd('light');
  advance(0.12);
  assert.equal(p.flip, 0);
  assert.ok(b.hp < MAX_HP && p.airHop && p.usedTripleHop);
  match.cmd('up');
  advance(0.09, -1);
  assert.ok(p.vy > 0 && !p.airHop);
  assert.equal(p.flip, -1);
  assert.equal(p.traitLabel, '');
  advance(1.2);
  assert.equal(p.y, 0);
  assert.ok(p.airHop && !p.usedTripleHop);
});

test('a missed airborne jab earns no jump, and a hit interrupts the flip', () => {
  const { match, p, advance } = practice('emmy', 4);
  match.cmd('up');
  advance(0.1);
  match.cmd('up');
  advance(0.02);
  match.cmd('light');
  advance(0.4);
  assert.ok(p.y > 0 && !p.airHop);
  const close = practice('emmy');
  close.match.cmd('up', 0, true);
  close.match.cmd('light', 1);
  close.advance(0.1);
  assert.ok(close.p.y > 0 && close.p.stun > 0);
  assert.equal(close.p.flip, 0);
});

test('movement multipliers affect only their intended part of a jump or dash', () => {
  function measure(physics) {
    const { match, p, advance } = practice('bender', 4);
    p.physics = physics;
    match.cmd('left');
    match.cmd('left');
    const dash = p.vx;
    advance(0.5);
    match.cmd('up');
    advance(0.1, 1);
    return { y: p.y, walk: p.walk, dash };
  }
  const base = measure({});
  assert.deepEqual(measure({ jump: 1, gravity: 1, dash: 1, airControl: 1 }), base);
  assert.ok(measure({ jump: 1.1 }).y > base.y);
  assert.ok(measure({ gravity: 1.1 }).y < base.y);
  assert.ok(measure({ dash: 1.1 }).dash < base.dash);
  const agile = measure({ airControl: 1.1 });
  assert.ok(agile.walk > base.walk);
  assert.equal(agile.y, base.y);
});

test('a heavier target takes the same damage but launches less far and high', () => {
  function launch(weight) {
    const { match, b, advance } = practice('bender');
    b.physics = { weight };
    match.cmd('heavy');
    advance(0.24);
    assert.ok(b.hp < MAX_HP && b.vy > 0 && b.vx > 0);
    return b;
  }
  const light = launch(0.9);
  const heavy = launch(1.1);
  assert.equal(light.hp, heavy.hp);
  assert.ok(light.vx > heavy.vx && light.vy > heavy.vy);
});

test('a timed duck primes Kabosu while sustained guard primes Grumpy Cat', () => {
  const dog = practice('kabosu');
  dog.match.cmd('light', 1);
  for (let i = 0; i < 12; i++) dog.match.step({ down: true });
  assert.equal(dog.p.traitLabel, dog.p.pet.trait.name);
  dog.match.cmd('up');
  dog.advance(STEP);
  assert.ok(dog.p.vx > 0 && dog.p.y > 0 && !dog.p.traitTime);
  const cat = practice('grumpy');
  cat.match.cmd('heavy', 1);
  for (let i = 0; i < 36; i++) cat.match.step({ guard: true });
  assert.equal(cat.p.traitLabel, cat.p.pet.trait.name);
  cat.match.cmd('heavy');
  cat.advance(STEP);
  assert.ok(cat.p.move.start < moveData.heavy[0]);
  assert.equal(cat.p.traitTime, 0);
});

test('opening Head Tilt and airborne Bug Snap trigger their distinct perks', () => {
  const tilt = practice('bender');
  tilt.match.cmd('skill');
  tilt.advance(0.2);
  assert.ok(tilt.b.stun > moveData.tilt[4]);
  assert.equal(tilt.b.vx, 0);
  function snap(airborne) {
    const { match, p, b, advance } = practice('oatmeal');
    p.meter = 0;
    if (airborne) match.cmd('up', 1);
    match.cmd('skill');
    advance(0.14);
    assert.ok(b.hp < MAX_HP);
    return p.meter;
  }
  assert.ok(Math.abs(snap(true) - snap(false) - 15) < 1e-8);
});

test('Moo Deng makes space on landing, while Pesto can linger in the air', () => {
  const hippo = practice('moo');
  const start = hippo.b.x;
  hippo.match.cmd('up');
  hippo.advance(0.8);
  assert.ok(hippo.b.x > start && hippo.b.hp === MAX_HP);
  const chick = practice('pesto');
  chick.match.cmd('up');
  chick.advance(0.2);
  chick.match.cmd('up');
  chick.advance(0.6);
  assert.ok(chick.p.y > 0 && chick.p.vy < 0 && chick.p.vy > -3);
  chick.match.cmd('heavy');
  chick.advance(STEP);
  assert.ok(chick.p.vy <= -4 && !chick.p.traitTime);
});
