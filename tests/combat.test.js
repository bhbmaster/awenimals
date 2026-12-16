import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, STEP, MAX_HP, ROUND_SECONDS, EDGE, MAX_GAP, specials, moveData, moveCost } from '../src/combat.js';
import { elementFor, moves } from '../src/moves.js';
import { arsenal, beam } from '../src/arsenal.js';
import { pets } from '../src/pets.js';
import { toHP } from '../src/health.js';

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
    match.cmd('special', 0, pet.kind === 'nova');
    tick(STEP);
    assert.equal(a.meter, 0);
    tick(1.4 - STEP);
    assert.deepEqual(
      seen('special').map((e) => e.move),
      [pet.kind],
    );
    const hits = seen('hit');
    assert.equal(hits.length, { blitz: 3, pop: 3, dance: 3, drum: 4 }[pet.kind] ?? 1);
    assert.ok(hits.every((e) => e.side === 1 && e.damage > 0 && e.move === pet.kind));
    assert.equal(
      MAX_HP - b.hp,
      hits.reduce((total, e) => total + e.damage, 0),
    );
    assert.equal(a.hp, MAX_HP);
    const refund = pet.kind === 'drum' ? 25 : 0;
    assert.ok(a.meter >= refund && a.meter < refund + 10);
    assert.equal(a.move, null);
    match.cmd('special', 0, pet.kind === 'nova');
    tick(0.1);
    assert.equal(seen('empty').length, 1);
    assert.equal(seen('special').length, 1);
  });
}

test('Chest Echo returns 25 meter on the fourth clean pulse, never after a blocked beat', () => {
  for (const blockFirst of [false, true]) {
    const { match, a, other, tick, seen } = duel('harambe');
    other.guard = blockFirst;
    match.cmd('special');
    tick(0.22);
    assert.equal(seen('block').length, Number(blockFirst));
    other.guard = false;
    tick(0.38);
    assert.equal(seen('hit').length, blockFirst ? 2 : 3);
    assert.ok(a.meter < 3);
    const before = a.meter;
    const time = match.time;
    tick(0.6);
    assert.equal(seen('hit').length, blockFirst ? 3 : 4);
    const regeneration = (match.time - time) * 4;
    assert.ok(Math.abs(a.meter - before - regeneration - (blockFirst ? 0 : 25)) < 1e-8);
  }
});

test('Comfort Hug heals Punch only on contact and never beyond full health', () => {
  for (const [lost, guard, healed] of [[60, false, 27], [3, false, 3], [60, true, 0]]) {
    const { match, a, other, tick, seen } = duel('punch');
    a.hp -= lost;
    other.guard = guard;
    match.cmd('special');
    tick(0.18);
    assert.equal(a.hp, MAX_HP - lost);
    tick(0.6);
    assert.equal(seen('hit').length, guard ? 0 : 1);
    assert.equal(a.hp, MAX_HP - lost + healed);
  }
});

test('Escape Artist can dodge two Chest Beat pulses in a row but the third gets through', () => {
  const { match, a, tick, seen } = duel('badger', 'harambe');
  match.cmd('special', 1);
  tick(0.15);
  tick(0.075, { down: true });
  assert.equal(seen('evade').length, 1);
  assert.equal(a.evadeCD, 0);
  tick(0.06);
  tick(0.09, { down: true });
  assert.equal(seen('evade').length, 2);
  assert.ok(a.evadeCD > 0);
  tick(0.06);
  tick(0.08, { down: true });
  assert.equal(seen('evade').length, 2);
  assert.equal(seen('hit').length, 1);
  assert.ok(a.hp < MAX_HP);
});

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
  tick(0.22, { guard: true });
  assert.equal(seen('parry').length, 1);
  assert.equal(a.hp, MAX_HP);
  assert.equal(a.meter, 100);
  assert.ok(b.stun > 0);
  match.cmd('special', 0, true);
  tick(0.5);
  assert.equal(seen('hit')[0].move, 'nova');
});

test('holding guard blocks ordinary blows and chip damage cannot end a round', () => {
  const { match, other, b, tick, seen } = duel();
  other.guard = true;
  tick(0.3);
  match.cmd('light');
  tick(0.6);
  assert.equal(b.hp, MAX_HP);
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
    assert.equal(a.damage, MAX_HP - b.hp);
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
  assert.equal(b.hp, MAX_HP);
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
  assert.equal(a.hp, MAX_HP);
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
  const fullDamage = toHP(Math.round(moveData.jab[3] * b.pet.power));
  assert.ok(a.hp < MAX_HP && a.hp > MAX_HP - fullDamage);
  assert.ok(b.y > 0);
});

test('Pop Cat launches three projectiles that travel independently of the fighter', () => {
  const { match, b, tick, seen } = duel('oatmeal', 'emmy', 4.7);
  match.cmd('special');
  tick(0.43);
  assert.equal(match.shots.length, 3);
  assert.equal(b.hp, MAX_HP);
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

test('Micky’s High Note catches a late approach once and restores 36 HP over two seconds', () => {
  const { match, a, b, tick, seen, other } = duel('micky', 'bender', 4.5);
  a.hp = 71;
  match.cmd('special');
  tick(0.25);
  assert.equal(b.hp, MAX_HP);
  other.axis = -1;
  tick(0.2);
  assert.equal(seen('hit').length, 1);
  assert.equal(a.purr, 8);
  assert.equal(a.hp, 71);
  tick(1.1); // Includes the short impact freeze.
  assert.equal(a.hp, 71 + 18);
  assert.equal(a.purr, 4);
  tick(1.3);
  assert.equal(a.hp, 71 + 36);
  assert.equal(a.purr, 0);
  assert.equal(seen('heal').length, 8);
  assert.deepEqual(seen('heal').map(e => e.move), [5, 4, 5, 4, 5, 4, 5, 4]);
  assert.equal(seen('hit').length, 1);
});

test('Micky gets no healing from a blocked or missed meow', () => {
  for (const guarding of [true, false]) {
    const { match, a, other, tick, seen } = duel('micky', 'bender', guarding ? 3 : 5);
    a.hp = 42;
    other.guard = guarding;
    match.cmd('special');
    tick(3);
    assert.equal(seen('block').length, guarding ? 1 : 0);
    assert.equal(seen('heal').length, 0);
    assert.equal(a.hp, 42);
  }
});

test('Micky’s recovery works on either side and stops at the health cap', () => {
  const { match, b, tick, seen } = duel('kabosu', 'micky');
  b.hp = MAX_HP - 6;
  match.cmd('special', 1);
  tick(3);
  assert.equal(b.hp, MAX_HP);
  assert.deepEqual(
    seen('heal').map((e) => [e.side, e.move]),
    [[1, 5], [1, 1]],
  );
  assert.equal(b.purr, 0);
});

test('Micky’s loaf absorbs chip damage and stays put against a charging dog', () => {
  const { match, a, b, seen, tick } = duel('micky', 'emmy', 2);
  const anchor = a.x;
  const guard = { guard: true };
  tick(0.3, guard);
  match.cmd('special', 1);
  tick(1, guard);
  assert.equal(seen('block').length, 3);
  assert.equal(a.hp, MAX_HP);
  assert.equal(a.x, anchor);
  assert.equal(a.vx, 0);
  assert.ok(b.x - a.x >= 1);
  match.cmd('heavy', 1);
  tick(0.5);
  assert.ok(a.hp < MAX_HP && a.x < anchor);
});

test('Micky can also anchor the right side of the arena', () => {
  const { match, other, b, tick } = duel('kabosu', 'micky', 1.03);
  const anchor = b.x;
  other.guard = true;
  tick(0.6, { axis: 1 });
  match.cmd('heavy');
  tick(1, { axis: 1 });
  assert.equal(b.x, anchor);
  assert.equal(b.hp, MAX_HP);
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
  assert.ok(a.x >= -EDGE && b.x <= EDGE);
  assert.ok(b.x - a.x > 7.7 && b.x - a.x <= MAX_GAP + 1e-6);
});

test('each round starts at 1,000 HP and 90 seconds with the usual 100 meter', () => {
  for (const [i] of pets.entries()) {
    const match = new Match(i, i, 1);
    assert.equal(match.remaining, 90);
    for (const p of match.players) {
      assert.equal(p.hp, 1000);
      assert.equal(p.maxHp, p.hp);
      assert.equal(p.meter, 100);
    }
  }
});

test('whole-HP hits keep the old share of health and meter gains for every fighter', () => {
  for (const { id } of pets) {
    const { match, a, b, seen } = duel(id);
    a.meter = b.meter = 0;
    match.start(a, 'jab');
    assert.equal(match.hit(a, b, a.move), true);
    const power = Math.round(moveData.jab[3] * a.pet.power);
    const damage = b.maxHp - b.hp;
    assert.ok(Number.isInteger(damage));
    assert.ok(Math.abs(damage / b.maxHp - power / 225) <= 0.5 / b.maxHp);
    assert.equal(seen('hit')[0].damage, damage);
    assert.equal(a.meter, power * 1.36);
    assert.equal(b.meter, power * 0.51);
  }
});

test('normal knockback depends on the fraction of health lost after impact', () => {
  for (const [fraction, multiplier] of [[0.75, 1.3], [0.5, 1.6], [0, 2.2]]) {
    const { match, a, b } = duel();
    const [, , , damage, , push] = moveData.heavy;
    b.hp = b.maxHp * fraction + toHP(Math.round(damage * a.pet.power));
    match.start(a, 'heavy');
    assert.equal(match.hit(a, b, a.move), true);
    assert.equal(b.hp, b.maxHp * fraction);
    assert.equal(b.vx, (a.dir * push * multiplier) / (b.physics.weight ?? 1));
  }
});

test('a timer tie enters sudden cuddle and the next hit ends the match once', () => {
  const { match, a, b, tick, seen } = duel();
  match.time = ROUND_SECONDS - STEP;
  a.purr = 3;
  a.healAt = ROUND_SECONDS + 0.2;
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
  a.hp = MAX_HP - 6;
  tick(ROUND_SECONDS - STEP);
  assert.equal(match.winner, null);
  tick(STEP);
  assert.equal(match.winner, 1);
  assert.equal(match.remaining, 0);
});

for (const [id, pet] of pets.entries()) {
  for (const [key, action, modifier, cost] of [
    ['skill', 'skill', false, 0],
    ['tech', 'skill', true, 50],
    ['ultimate', 'special', true, 100],
  ]) {
    test(pet.name + ' can connect with ' + moves[id][key].label + ' for ' + cost + ' meter', () => {
      const { name, label, hint, hits = 1 } = moves[id][key];
      assert.ok(label && hint && specials.has(name));
      assert.equal(moveCost(name), cost);
      const { match, a, b, tick, seen } = duel(pet.id);
      a.meter = cost;
      match.cmd(action, 0, modifier);
      tick(STEP);
      assert.equal(a.move.name, name);
      assert.ok(a.meter < 0.1);
      // Releasing the modifier after pressing the button cannot change the move.
      tick(1.6);
      assert.equal(a.move, null);
      assert.deepEqual(
        seen('special').map((e) => e.move),
        [name],
      );
      assert.equal(seen('hit').length, hits);
      assert.ok(seen('hit').every((e) => e.move === name && e.damage > 0));
      assert.equal(
        MAX_HP - b.hp,
        seen('hit').reduce((sum, hit) => sum + hit.damage, 0),
      );
      assert.equal(a.hp, MAX_HP);
      if (cost) {
        assert.ok(a.meter < 8);
        match.cmd(action, 0, modifier);
        tick(0.1);
        assert.equal(seen('empty').length, 1);
        assert.equal(a.move, null);
      } else assert.ok(a.meter > 10);
    });
  }
}

test('Shift enhances a double light and an armored launcher for 25 meter each', () => {
  for (const [button, name, count] of [
    ['light', 'flurry', 2],
    ['heavy', 'breaker', 1],
  ]) {
    const { match, a, b, tick, seen } = duel();
    a.meter = 25;
    match.cmd(button, 0, true);
    tick(0.4);
    assert.equal(seen('swipe')[0].move, name);
    assert.equal(seen('hit').length, count);
    assert.ok(a.meter < 2);
    if (button === 'heavy') assert.ok(b.y > 0);
    tick(0.65);
    match.cmd(button, 0, true);
    tick(0.2);
    assert.equal(seen('empty').length, 1);
    assert.equal(seen('swipe').length, 1);
  }
});

test('Enzo draws a rival into Shake on It from beyond normal heavy range', () => {
  const { match, a, b, tick, seen } = duel('enzo', 'micky', moveData.plead[2]);
  a.meter = 50;
  match.cmd('skill', 0, true);
  match.cmd('heavy');
  match.cmd('skill');
  tick(1);
  assert.deepEqual(seen('hit').map((e) => e.move), ['plead', 'heavy', 'offer']);
  assert.equal(a.combo, 3);
  assert.equal(a.traitTime, 0);
  assert.ok(b.vx > 0, 'the follow-up hit must still push the rival away');
});

test('Golden Zoomies bounds three times even if the first pounce misses', () => {
  for (const [distance, hits] of [[1.3, 3], [4.6, 2]]) {
    const { match, a, tick, seen } = duel('enzo', 'kabosu', distance);
    const start = a.x;
    match.cmd('special', 0, true);
    tick(1.2);
    assert.equal(seen('land').filter((e) => e.side === 0).length, 3);
    assert.equal(seen('hit').length, hits);
    assert.ok(a.x > start && a.y === 0);
  }
});

test('High Five passes over a crouch but Woof reaches a ducking pet', () => {
  const { match, b, other, tick, seen } = duel('enzo', 'kabosu', 1.63);
  other.down = true;
  tick(0.2);
  match.cmd('skill');
  tick(0.5);
  assert.equal(b.hp, MAX_HP);
  match.cmd('special');
  tick(0.42);
  assert.deepEqual(seen('hit').map((e) => e.move), ['woof']);
  assert.ok(b.vx > 0);
});

test('down + range always casts the element, with down + special available on unused slots', () => {
  // Preserve familiar crouching specials, even when a new element uses a
  // similar pose. A held modifier still gives an ultimate or Micky’s beam.
  const original = { winstony: 'silent', emmy: 'mirage', micky: 'fort' };
  for (const [i, pet] of pets.entries()) {
    const kit = moves[i], element = elementFor(i).name;
    const range = arsenal[i].range.name;
    const special = pet.id === 'winstony' ? 'honk' : pet.kind;
    const powerRange = pet.id === 'micky' ? beam.name : kit.ultimate.name;
    for (const [action, low, normal, enhanced] of [
      ['skill', kit.lowSkill?.name ?? kit.skill.name, kit.skill.name, kit.tech.name],
      ['special', original[pet.id] ?? element, special, kit.ultimate.name],
      ['range', element, range, powerRange],
    ]) {
      for (const shift of [false, true]) {
        const { match, a, tick } = duel(pet.id);
        match.cmd(action, 0, shift, true);
        tick(STEP);
        assert.equal(a.move?.name, shift ? enhanced : low, pet.id + ' down + ' + action);
      }
      // Down can remain held as a jump starts. An airborne input must
      // still choose the regular move, including Winstony's tapped honk.
      const { match, a, tick } = duel(pet.id);
      match.cmd('up');
      tick(0.1);
      match.cmd(action, 0, false, true);
      tick(0.05);
      assert.equal(a.move?.name, normal, pet.id + ' airborne ' + action);
    }
  }
});

test('either elemental input can cancel Head Tilt on contact', () => {
  for (const action of ['special', 'range']) {
    const { match, a, tick, seen } = duel('bender');
    match.cmd('skill');
    match.cmd(action, 0, false, true);
    tick(0.32); // Head Tilt would still be recovering without the cancel.
    assert.equal(a.move?.name, 'lightning');
    tick(0.35);
    assert.deepEqual(seen('hit').map(e => e.move), ['tilt', 'lightning']);
  }
});

test('Observe requires an incoming strike and rewards the counter with a full meter', () => {
  for (const incoming of [false, true]) {
    const { match, a, b, seen, tick } = duel('winstony');
    a.meter = 0;
    match.cmd('skill', 0, false, true);
    if (incoming) match.cmd('light', 1);
    tick(1);
    assert.equal(a.hp, MAX_HP);
    assert.equal(seen('parry').length, Number(incoming));
    assert.equal(seen('hit').length, Number(incoming));
    if (incoming) {
      assert.equal(a.meter, 100);
      assert.equal(seen('hit')[0].move, 'observe');
    } else {
      assert.equal(b.hp, MAX_HP);
      assert.ok(a.meter < 5);
    }
  }
});

test('Silent Honk and Prism Spin catch a duck but pass under a jump', () => {
  for (const [id, key, name, cost] of [
    ['winstony', 'special', 'silent', 50],
    ['emmy', 'skill', 'prism', 0],
  ]) {
    for (const jump of [true, false]) {
      const { match, a, other, tick, seen } = duel(id);
      a.meter = cost;
      if (jump) match.cmd('up', 1);
      else other.down = true;
      match.cmd(key, 0, false, true);
      tick(STEP);
      assert.equal(a.move.name, name);
      assert.equal(moveCost(name), cost);
      assert.ok(a.meter < 0.1);
      tick(0.6);
      assert.equal(seen('hit').length, jump ? 0 : 1);
    }
  }
});

test('Rainbow Mirage draws back, hits twice and enables an airborne chase', () => {
  const { match, a, tick, seen } = duel('emmy');
  const start = a.x;
  a.meter = 50;
  match.cmd('special', 0, false, true);
  tick(0.05);
  assert.ok(a.x < start && a.meter < 1);
  tick(0.48);
  assert.deepEqual(seen('hit').map((e) => e.move), ['mirage', 'mirage']);
  match.cmd('up');
  tick(0.08);
  assert.ok(a.y > 0 && !a.move);
});

test('Loaf Ram plows through a jab and Pillow Fort anchors and powers up', () => {
  function brace(key, jab) {
    const { match, a, b, tick, seen } = duel('micky', 'bender', 1.38);
    const start = a.x;
    a.meter = key === 'special' ? 50 : 0;
    match.cmd(key, 0, false, true);
    if (jab) match.cmd('light', 1);
    tick(0.17, { axis: 1 });
    if (key === 'special') {
      assert.equal(a.x, start);
      assert.equal(a.move.boost, jab);
      assert.ok(a.meter < 3);
    } else assert.ok(a.x > start);
    tick(0.65);
    assert.equal(seen('hit').at(-1).move, key === 'special' ? 'fort' : 'ram');
    return { incoming: MAX_HP - a.hp, outgoing: MAX_HP - b.hp };
  }
  const ram = brace('skill', true);
  const fort = brace('special', true);
  assert.ok(ram.incoming > fort.incoming && ram.outgoing > 0);
  assert.equal(fort.incoming, 13);
  assert.ok(fort.outgoing > brace('special', false).outgoing);
});

test('a held modifier alone cannot guard, duck or spend meter', () => {
  const { match, a, tick, seen } = duel();
  tick(0.3, { modifier: true });
  assert.ok(!a.guard && !a.duck && !a.move);
  assert.equal(a.meter, 100);
  match.cmd('light', 1);
  tick(0.27, { modifier: true });
  assert.ok(a.hp < MAX_HP);
  assert.equal(seen('block').length + seen('parry').length, 0);
});

test('a timed duck evades a mid, earns 12 meter and cannot be spammed', () => {
  const { match, a, tick, seen } = duel();
  a.meter = 0;
  match.cmd('heavy', 1);
  tick(0.14);
  tick(0.1, { down: true });
  assert.equal(seen('evade').length, 1);
  assert.equal(a.hp, MAX_HP);
  assert.ok(a.meter >= 12 && a.meter < 14);
  assert.ok(a.duck && !a.guard);
  tick(0.04);
  tick(0.1, { down: true });
  assert.equal(a.evade, 0);
  assert.ok(a.evadeCD > 0);
});

test('ducking slips high jabs but leaves a rival open to mids, lows and launchers', () => {
  for (const [button, low, landed] of [
    ['light', false, false],
    ['heavy', false, true],
    ['light', true, true],
    ['heavy', true, true],
  ]) {
    const { match, b, other, tick, seen } = duel();
    other.down = true;
    tick(0.3);
    assert.ok(b.duck && !b.guard);
    match.cmd(button, 0, false, low);
    tick(0.45);
    assert.equal(b.hp < MAX_HP, landed);
    assert.equal(seen('block').length + seen('parry').length, 0);
    if (low) assert.equal(seen('hit')[0].move, button === 'light' ? 'sweep' : 'upper');
  }
});

test('a low sweep still catches a perfectly timed duck', () => {
  const { match, a, tick, seen } = duel();
  match.cmd('light', 1, false, true);
  tick(0.2, { down: true });
  assert.ok(a.hp < MAX_HP);
  assert.equal(seen('evade').length, 0);
});

test('Pop Cat can mix duckable high bubbles with a bouncing low projectile', () => {
  for (const low of [false, true]) {
    const { match, b, other, tick, seen } = duel('oatmeal', 'micky', 4.5);
    other.down = true;
    match.cmd(low ? 'skill' : 'special', 0, low);
    tick(1.7);
    assert.equal(seen('pop').length, low ? 1 : 3);
    assert.equal(b.hp < MAX_HP, low);
    assert.equal(match.shots.length, 0);
  }
});

test('an enhanced launcher cancels into a jumping air chase', () => {
  const { match, a, tick, seen } = duel('kabosu');
  match.cmd('heavy', 0, true);
  match.cmd('up');
  match.cmd('light');
  match.cmd('heavy');
  tick(0.95, { axis: 1 });
  assert.deepEqual(
    seen('hit').map((e) => e.move),
    ['breaker', 'air', 'dive'],
  );
  assert.equal(seen('jump').length, 1);
  assert.equal(match.best, 3);
  assert.ok(a.meter >= 75);
});

test('a light can chain into a free skill, heavy and special on contact', () => {
  const { match, tick, seen } = duel('bender');
  for (const key of ['light', 'skill', 'heavy', 'special']) match.cmd(key);
  tick(1.65);
  assert.deepEqual(
    seen('hit').map((e) => e.move),
    ['jab', 'tilt', 'heavy', 'stun'],
  );
  assert.equal(match.best, 4);
});

test('a blocked opening cannot start an early skill cancel', () => {
  const { match, a, other, tick, seen } = duel('kabosu');
  other.guard = true;
  tick(0.27);
  match.cmd('light');
  match.cmd('skill');
  tick(0.26);
  assert.equal(seen('block').length, 1);
  assert.equal(a.move.name, 'jab');
  assert.equal(seen('special').length, 0);
});

test('both sides can start a guard on the exact frame a hit would connect', () => {
  for (const side of [0, 1]) {
    const { match, other, tick, seen } = duel();
    match.cmd('light', side);
    tick(Math.floor(moveData.jab[0] / STEP) * STEP);
    other.guard = side === 0;
    tick(STEP, { guard: side === 1 });
    assert.deepEqual(
      seen('parry').map((event) => event.side),
      [1 - side],
    );
  }
});

test('every fighter can perform the air chase, flurry and skill routes in the move guide', () => {
  for (const [i, pet] of pets.entries()) {
    const skill = moves[i].skill;
    for (const [route, expected] of [
      [
        ['light', 'light', 'heavy', 'up', 'light', 'heavy'],
        ['jab', 'cross', 'upper', 'air', 'dive'],
      ],
      [
        ['light', 'heavy'],
        ['flurry', 'flurry', 'heavy'],
      ],
      [
        ['light', 'skill', 'special'],
        ['jab', ...Array(skill.hits ?? 1).fill(skill.name), pet.kind === 'nova' ? 'honk' : pet.kind],
      ],
    ]) {
      const { match, seen, tick } = duel(pet.id);
      const controls = { axis: route.includes('up') ? 1 : 0 };
      for (const [n, action] of route.entries()) {
        match.cmd(action, 0, n === 0 && route.length === 2);
        tick(0.15, controls);
      }
      tick(1.65, controls);
      const hits = seen('hit').map((e) => e.move);
      assert.deepEqual(hits.slice(0, expected.length), expected, pet.name + ' ' + route.join(' '));
      assert.equal(match.best, hits.length);
    }
  }
});
