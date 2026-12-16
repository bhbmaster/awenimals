import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, MAX_GAP, MAX_HP, STEP, moveData } from '../src/combat.js';
import { CHIP_DAMAGE } from '../src/health.js';
import { arsenal, beam } from '../src/arsenal.js';
import { pets } from '../src/pets.js';

// Use the real input buffer, movement and hit detection on both sides.
function duel(id, side = 0, distance = MAX_GAP) {
  const index = (key) => pets.findIndex((pet) => pet.id === key);
  const ids = [index('bender'), index('bender')];
  ids[side] = index(id);
  const events = [];
  const match = new Match(
    ids[0],
    ids[1],
    1,
    (type, p, data) => events.push({ type, side: p.side, data, vy: p.vy }),
    { cpu: [false, false], food: false },
  );
  const seen = (type) => events.filter((event) => event.type === type);
  const p = match.players[side];
  const rival = match.players[1 - side];
  const input = [{}, {}];
  match.players[0].x = -distance / 2;
  match.players[1].x = distance / 2;
  const tick = (seconds) => {
    for (let n = Math.round(seconds / STEP); n > 0; n--) match.step(input[0], STEP, input[1]);
  };
  return { match, p, rival, input, tick, seen };
}

for (const [i, pet] of pets.entries()) {
  const { range } = arsenal[i];
  test(pet.name + ' spends 25 meter for a single shot across the full lane in either direction', () => {
    for (const side of [0, 1]) {
      const { match, p, rival, tick, seen } = duel(pet.id, side);
      p.meter = 25;
      match.cmd('range', side);
      tick(STEP);
      assert.equal(p.move?.name, range.name);
      assert.ok(p.meter < 0.1, 'the charge spends one bar immediately');
      assert.equal(match.shots.length, 0, 'the windup can be interrupted');
      tick(range.stats[0]);
      assert.equal(match.shots.length, 1);
      assert.equal(seen('launch').length, 1);
      const [shot] = match.shots;
      assert.equal(shot.m.name, range.name);
      assert.equal(shot.p, p);
      const start = shot.x;
      tick(0.2);
      assert.ok((shot.x - start) * p.dir > 0);
      assert.equal(rival.hp, MAX_HP);
      tick(1.5);
      assert.equal(match.shots.length, 0);
      assert.deepEqual(
        seen('hit').map((hit) => [hit.side, hit.data.name]),
        [[1 - side, range.name]],
      );
      assert.ok(rival.hp < MAX_HP);
      assert.equal(p.hp, MAX_HP);
    }
  });

  test(range.label + ' requires meter and can be blocked or avoided', () => {
    const short = duel(pet.id);
    short.p.meter = 24;
    short.match.cmd('range');
    short.tick(1.8);
    assert.deepEqual(
      short.seen('empty').map((e) => e.data),
      [25],
    );
    assert.ok(short.p.meter > 24);
    assert.equal(short.rival.hp, MAX_HP);

    const guard = duel(pet.id);
    guard.input[1].guard = true;
    guard.match.cmd('range');
    guard.tick(1.8);
    assert.equal(guard.seen('block').length, 1);
    assert.equal(guard.seen('hit').length, 0);
    assert.equal(guard.rival.hp, MAX_HP - CHIP_DAMAGE, 'only chip damage should get through');

    const avoid = duel(pet.id);
    avoid.match.cmd('range');
    // Duck early under highs, jump over low bounces and time a slip against mids.
    if (range.high) avoid.input[1].down = true;
    else {
      avoid.tick(range.stats[0] + STEP);
      const [shot] = avoid.match.shots;
      const lead = range.low ? 0.3 : 0.12;
      avoid.tick((avoid.rival.x - shot.x) / range.speed - lead);
      if (range.low) avoid.match.cmd('up', 1);
      else avoid.input[1].down = true;
    }
    avoid.tick(1.8);
    assert.equal(avoid.rival.hp, MAX_HP);
    assert.equal(avoid.match.shots.length, 0);
    if (!range.high && !range.low) assert.equal(avoid.seen('evade').length, 1);
  });
}

test('Barkleigh tosses one squirrel in an arc before it runs the rest of the lane', () => {
  for (const side of [0, 1]) {
    const { match, p, rival, tick, seen } = duel('barkleigh', side);
    match.cmd('special', side);
    tick(STEP);
    assert.equal(p.move?.name, 'squirrel');
    assert.equal(p.meter, 0);
    assert.equal(match.shots.length, 0, 'a toss has a windup');
    tick(moveData.squirrel[0]);
    const [shot] = match.shots;
    assert.equal(shot.m.name, 'squirrel');
    assert.equal(shot.p, p);
    const { x, y } = shot;
    tick(0.25);
    assert.ok(shot.y > y + 0.3, 'the squirrel should rise after release');
    tick(0.38);
    assert.ok(shot.y < y && shot.y > 0, 'the squirrel lands below the release point');
    const landing = shot.y;
    tick(0.04);
    assert.equal(shot.y, landing);
    assert.ok((shot.x - x) * p.dir > 5);
    assert.equal(rival.hp, MAX_HP);
    tick(0.6);
    assert.deepEqual(seen('launch').map((e) => e.data), ['squirrel']);
    assert.deepEqual(seen('hit').map((e) => [e.side, e.data.name]), [[1 - side, 'squirrel']]);
    assert.equal(match.shots.length, 0);
    assert.equal(p.hp, MAX_HP);
    assert.ok(rival.hp < MAX_HP);
  }
});

test('Squirrel Toss needs full meter and can be interrupted or blocked', () => {
  const short = duel('barkleigh');
  short.p.meter = 99;
  short.match.cmd('special');
  short.tick(1.5);
  assert.deepEqual(short.seen('empty').map((e) => e.data), [100]);
  assert.equal(short.seen('launch').length, 0);

  const close = duel('barkleigh', 0, 1.3);
  close.match.cmd('special');
  close.tick(0.05);
  close.match.cmd('light', 1);
  close.tick(1);
  assert.deepEqual(close.seen('hit').map((e) => e.data.name), ['jab']);
  assert.equal(close.seen('launch').length, 0);

  const guarded = duel('barkleigh');
  guarded.input[1].guard = true;
  guarded.match.cmd('special');
  guarded.tick(1.5);
  assert.equal(guarded.seen('block').length, 1);
  assert.equal(guarded.seen('hit').length, 0);
  assert.equal(guarded.rival.hp, MAX_HP - CHIP_DAMAGE);
});

test('Barkleigh’s enhanced special calls four ground hits that a double jump can clear', () => {
  const direct = duel('barkleigh');
  direct.match.cmd('special', 0, true);
  direct.tick(1.3);
  assert.deepEqual(direct.seen('hit').map((e) => e.data.name), Array(4).fill('stampede'));
  assert.equal(direct.match.bestBySide[0], 4);
  const jump = duel('barkleigh');
  jump.match.cmd('special', 0, true);
  jump.tick(0.08);
  jump.match.cmd('up', 1);
  jump.tick(0.3);
  jump.match.cmd('up', 1);
  jump.tick(1.3);
  assert.equal(jump.seen('jump').length, 2);
  assert.equal(jump.rival.hp, MAX_HP);
  assert.equal(jump.seen('hit').length, 0);
});

test('Rumi can pull a rival from outside grabbing range and launch them from either side', () => {
  for (const side of [0, 1]) {
    const reach = moveData.cling[2];
    const { match, p, rival, tick, seen } = duel('rumi', side, reach + 0.15);
    match.cmd('skill', side);
    tick(0.25);
    assert.ok(Math.abs(p.x - rival.x) < reach, 'Stuffy Tug must close the gap');
    match.cmd('special', side);
    tick(0.25);
    assert.deepEqual(
      seen('hit').map((e) => e.data.name),
      ['tug', 'cling'],
    );
    assert.ok(rival.vy > 0);
    assert.equal(match.bestBySide[side], 2);
  }
});

test('Laser Eyes fires four full-lane pulses unless Rumi is interrupted or parried', () => {
  for (const side of [0, 1]) {
    const { match, tick, seen } = duel('rumi', side);
    match.cmd('special', side, true);
    tick(1.4);
    assert.deepEqual(
      seen('hit').map((e) => e.data.name),
      Array(4).fill('lasers'),
    );
    assert.equal(match.bestBySide[side], 4);
  }
  for (const parry of [true, false]) {
    const { match, p, rival, tick, input, seen } = duel('rumi', 0, 1.3);
    match.cmd('special', 0, true);
    tick(0.3);
    assert.equal(p.move.name, 'lasers');
    if (parry) input[1].guard = true;
    else match.cmd('light', 1);
    tick(1.3);
    assert.equal(seen('interrupt').length, 1);
    assert.equal(rival.hp, MAX_HP);
    assert.equal(seen('parry').length, Number(parry));
    assert.equal(p.hp < MAX_HP, !parry);
  }
});

test('an aerial projectile keeps its original height after its owner lands', () => {
  const { match, p, tick } = duel('kabosu');
  match.cmd('up');
  tick(0.08);
  match.cmd('range');
  tick(arsenal[p.id].range.stats[0] + STEP);
  const [shot] = match.shots;
  assert.ok(p.y > 0 && shot.y > p.y);
  const y = shot.y;
  tick(0.5);
  assert.equal(p.y, 0);
  assert.equal(match.shots[0]?.y, y);
});

test('Micky’s full-meter beam reaches the far edge in four pulses and launches on the last', () => {
  for (const side of [0, 1]) {
    const { match, p, rival, tick, seen } = duel('micky', side);
    match.cmd('range', side, true);
    tick(STEP);
    assert.equal(p.move?.name, beam.name);
    assert.equal(p.meter, 0);
    tick(beam.stats[0] / 2);
    assert.equal(rival.hp, MAX_HP);
    tick(2);
    const hits = seen('hit');
    assert.deepEqual(
      hits.map((e) => e.data.name),
      Array(4).fill(beam.name),
    );
    assert.deepEqual(
      hits.map((e) => e.vy > 0),
      [false, false, false, true],
    );
    assert.equal(match.bestBySide[side], 4);
    assert.equal(p.damage, MAX_HP - rival.hp);
    assert.equal(p.purr, 0);
  }
});

test('Micky braces during the chant, then can walk again after the last pulse', () => {
  const { match, p, input, tick } = duel('micky', 0, 4);
  const start = p.x;
  input[0].axis = 1;
  match.cmd('range', 0, true);
  tick(beam.stats[0] + 0.2);
  assert.equal(p.x, start);
  tick(1);
  assert.ok(p.x > start);
});

test('guard covers all four pulses of a distant beam without breaking the block', () => {
  const { match, tick, input, seen, rival } = duel('micky');
  input[1].guard = true;
  match.cmd('range', 0, true);
  tick(2);
  assert.equal(seen('block').length, 4);
  assert.equal(seen('hit').length, 0);
  // Each blocked pulse chips separately, even when one guard covers the beam.
  assert.equal(CHIP_DAMAGE, 9);
  assert.equal(rival.hp, MAX_HP - 4 * CHIP_DAMAGE);
  assert.equal(rival.y, 0);
});

test('the beam needs all 100 meter and a jab weakens the charge without stopping it', () => {
  const short = duel('micky');
  short.p.meter = 99;
  short.match.cmd('range', 0, true);
  short.tick(2);
  assert.deepEqual(
    short.seen('empty').map((e) => e.data),
    [100],
  );
  assert.equal(short.rival.hp, MAX_HP);

  const { match, p, rival, tick, seen } = duel('micky', 0, 1.3);
  match.cmd('range', 0, true);
  tick(0.2);
  assert.equal(p.move?.name, beam.name);
  match.cmd('light', 1);
  tick(moveData.jab[0] + STEP);
  assert.ok(p.hp < MAX_HP);
  assert.equal(p.move?.weakened, true);
  tick(beam.stats[1]);
  assert.deepEqual(
    seen('hit').map((e) => e.data.name),
    ['jab', ...Array(beam.hits).fill(beam.name)],
  );
  assert.ok(rival.hp < MAX_HP);
});

test('enhanced range also casts Hakai while existing enhanced specials stay accessible', () => {
  for (const [id, button, name] of [
    ['winstony', 'range', 'nova'],
    ['winstony', 'special', 'nova'],
    ['micky', 'special', 'roar'],
  ]) {
    const { match, p, tick, seen } = duel(id, 0, 3);
    match.cmd(button, 0, true);
    tick(STEP);
    assert.equal(p.move?.name, name);
    assert.equal(p.meter, 0);
    tick(1.5);
    assert.ok(seen('hit').some((e) => e.data.name === name));
  }
});

test('only Emmy, Punch and the three acrobatic cats flip relative to their opponent', () => {
  for (const { id } of pets) {
    const acrobat = ['emmy', 'bender', 'oatmeal', 'kitty', 'punch'].includes(id);
    for (const side of [0, 1]) {
      for (const direction of [-1, 1]) {
        const { match, p, input, tick } = duel(id, side, 4);
        input[side].axis = direction * p.dir;
        match.cmd('up', side, true);
        tick(0.08);
        assert.ok(p.y > 0, id);
        assert.equal(p.flip, acrobat ? direction : 0, id);
        if (acrobat) assert.ok(p.flipAge > 0 && p.flipAge < p.flipDuration, id);
        input[side].axis = 0;
        tick(1);
        assert.equal(p.flip, 0, id);
        assert.equal(p.y, 0, id);
        match.cmd('up', side);
        tick(0.08);
        assert.equal(p.flip, 0, id);
        match.cmd('up', side);
        tick(0.08);
        assert.equal(p.flip, id === 'emmy' ? 1 : 0, id);
      }
    }
  }
});
