import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, MAX_GAP, MAX_HP, STEP, moveData, moveHits } from '../src/combat.js';
import { CLASH_MOVES, CLASH_WINDOW } from '../src/clashes.js';
import { pets } from '../src/pets.js';

function duel(one, two, gap = 3) {
  const id = (key) => pets.findIndex((pet) => pet.id === key);
  const events = [];
  const match = new Match(id(one), id(two), 1, (type, p, data) => events.push({ type, p, data }), {
    cpu: [false, false], food: false,
  });
  const [a, b] = match.players;
  a.x = -gap / 2;
  b.x = gap / 2;
  const seen = (type) => events.filter((event) => event.type === type);
  function tick(seconds) {
    for (let i = 0; i < Math.round(seconds / STEP); i++) match.step();
  }
  return { match, a, b, seen, tick };
}

test('Micky and Rumi can time different windups to clash once, from either seat', () => {
  for (const side of [0, 1]) {
    const { match, a, b, tick, seen } = duel(side ? 'rumi' : 'micky', side ? 'micky' : 'rumi');
    match.cmd('range', side, true);
    tick(1.1);
    assert.equal(seen('clash').length, 0);
    match.cmd('special', 1 - side, true);
    tick(0.4);
    assert.equal(seen('clash').length, 1);
    assert.equal(seen('interrupt').length, 2);
    assert.ok(match.freeze > 0);
    const { left, right, leftMove, rightMove, x, y, duration } = seen('clash')[0].data;
    assert.equal(left, a);
    assert.equal(right, b);
    assert.deepEqual([leftMove, rightMove], side ? ['lasers', 'beam'] : ['beam', 'lasers']);
    assert.deepEqual([x, y], [0, 1]);
    assert.ok(duration > match.freeze);
    assert.ok(a.vx < 0 && b.vx === -a.vx);
    tick(1.2);
    assert.equal(seen('clash').length, 1);
    assert.equal(seen('hit').length, 0);
    for (const fighter of match.players) {
      assert.equal(fighter.hp, MAX_HP);
      assert.ok(fighter.meter < 15, 'the casts still spend meter');
      assert.equal(fighter.stun, 0);
      assert.equal(fighter.move, null);
      assert.equal(fighter.combo, 0);
      assert.ok(Math.abs(fighter.x) > 1.5);
    }
  }
});

test('opposing Hakai and Laser Eyes meet between fighters even after crossing sides', () => {
  const { match, a, b, seen, tick } = duel('winstony', 'rumi', MAX_GAP);
  [a.x, b.x] = [b.x, a.x];
  tick(STEP);
  match.cmd('special', 0, true);
  match.cmd('special', 1, true);
  tick(1.4);
  assert.equal(seen('clash').length, 1);
  assert.equal(seen('clash')[0].data.left, b);
  assert.equal(seen('clash')[0].data.right, a);
  assert.equal(seen('hit').length, 0);
});

test('early Laser Eyes weakens the charging beam outside the clash window and both casts finish', () => {
  const { match, a, tick, seen } = duel('micky', 'rumi');
  match.cmd('range', 0, true);
  match.cmd('special', 1, true);
  tick(moveData.lasers[0] + STEP);
  assert.ok(a.hp < MAX_HP);
  assert.equal(a.move?.weakened, true);
  tick(moveData.beam[1]);
  assert.equal(seen('clash').length, 0);
  assert.equal(seen('interrupt').length, 0);
  assert.deepEqual(
    seen('hit').map((event) => event.data.name),
    [...Array(moveHits('lasers')).fill('lasers'), ...Array(moveHits('beam')).fill('beam')],
  );
});

test('every compatible mirror pair can clash, with a strict release window for longer windups', () => {
  for (const name of CLASH_MOVES) {
    const offsets = moveData[name][0] >= CLASH_WINDOW + 2 * STEP
      ? [0, CLASH_WINDOW, CLASH_WINDOW + STEP] : [0];
    for (const offset of offsets) {
      const { match, a, b, seen } = duel('rumi', 'rumi', 2);
      match.start(a, name);
      match.start(b, name);
      a.move.age = a.move.start - STEP;
      b.move.age = b.move.start - STEP - offset;
      match.step();
      assert.equal(seen('clash').length, Number(offset <= CLASH_WINDOW), name);
    }
  }
});

test('waves need actual overlap and must face one another at similar heights', () => {
  for (const scenario of ['gap', 'height', 'back', 'spent', 'physical', 'projectile']) {
    const { match, a, b, seen } = duel('kitty', 'kitty', scenario === 'gap' ? MAX_GAP : 3);
    match.start(a, 'dance');
    match.start(b, scenario === 'physical' ? 'heavy' : scenario === 'projectile' ? 'squirrel' : 'dance');
    a.move.age = a.move.start - STEP;
    b.move.age = b.move.start - STEP;
    if (scenario === 'height') a.y = 1.5;
    if (scenario === 'back') a.dir = -1;
    if (scenario === 'spent') a.move.n++;
    match.step();
    assert.equal(seen('clash').length, 0, scenario);
  }
  const { match, a, b, seen } = duel('kitty', 'rumi', MAX_GAP);
  match.start(a, 'dance');
  match.start(b, 'lasers');
  for (const p of match.players) p.move.age = p.move.start - STEP;
  const tip = a.x + moveData.dance[2];
  match.step();
  assert.equal(seen('clash')[0].data.x, tip, 'the shorter wave cannot reach the midpoint');
});
