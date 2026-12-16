import test from 'node:test';
import assert from 'node:assert/strict';
import { FETCH_DAMAGE, Match, MAX_GAP, MAX_HP, STEP, shotHeight } from '../src/combat.js';
import { toHP } from '../src/health.js';
import { arsenal } from '../src/arsenal.js';
import { pets } from '../src/pets.js';

function duel(pet, side = 0, gap = MAX_GAP) {
  const ids = [0, 0];
  ids[side] = pets.findIndex((p) => p.id === pet);
  const events = [];
  const game = new Match(...ids, 1, (type, p, data) => events.push({ type, p, data }),
    { cpu: [false, false], food: false });
  const shooter = game.players[side], guard = game.players[1 - side];
  shooter.x = -shooter.dir * gap / 2;
  guard.x = -shooter.x;
  guard.meter = 0;
  const inputs = [{}, {}];
  const until = (done) => {
    for (let i = 0; i < 4 / STEP; i++) {
      game.step(inputs[0], STEP, inputs[1]);
      if (done()) return;
    }
    assert.fail('Timed out with ' + pet + ' after ' + events.map((e) => e.type).join(', '));
  };
  const near = (p) => game.shots.some((s) => Math.abs(s.x - p.x) < 0.95);
  const seen = (type) => events.filter((e) => e.type === type);
  return { game, shooter, guard, inputs, until, near, seen };
}

test('Play Fetch reverses every ranged shot from either side, even at full distance', () => {
  assert.equal(FETCH_DAMAGE, 9);
  for (const { id } of pets) for (const side of [0, 1]) {
    const { game, shooter, guard, inputs, until, near, seen } = duel(id, side);
    const range = arsenal[shooter.id].range;
    game.cmd('range', side);
    until(() => near(guard));
    const [shot] = game.shots;
    const { dir, speed, age, m: { source } } = shot;
    inputs[guard.side].guard = true;
    until(() => seen('fetch').length);
    assert.equal(game.shots[0], shot, id);
    assert.equal(shot.p, guard);
    assert.equal(shot.sender, shooter);
    assert.equal(shot.dir, -dir);
    assert.equal(shot.m.dir, -dir);
    assert.equal(shot.speed, speed * 1.15);
    assert.ok(shot.age > age);
    assert.equal(shot.y, shotHeight(shot));
    assert.equal(guard.hp, MAX_HP);
    assert.equal(guard.meter, 100, 'Winstony still gets Observe');
    assert.deepEqual(seen('fetch')[0], {
      type: 'fetch', p: guard,
      data: { name: range.name, x: shot.x, y: shot.y, dir: -dir, by: shooter },
    });
    until(() => !game.shots.length);
    assert.equal(seen('fetch').length, 1);
    assert.equal(seen('parry').length, 0);
    assert.equal(seen('hit').length, 1);
    const hit = seen('hit')[0];
    assert.equal(hit.p, shooter);
    assert.equal(hit.data.by, guard);
    assert.equal(hit.data.dir, -dir);
    // Add the two power units before applying the returning pet's strength.
    assert.equal(hit.data.damage, toHP(Math.round((range.stats[3] + 2) * guard.pet.power)));
    assert.equal(shooter.hp, MAX_HP - hit.data.damage);
    assert.equal(source.landed, false, 'the original move cannot chain off a returned shot');
    assert.equal(game.bestBySide[guard.side], 1);
  }
});

test('a second perfect guard absorbs the return without creating another shot', () => {
  const { game, shooter, guard, inputs, until, near, seen } = duel('barkleigh');
  game.cmd('special');
  until(() => near(guard));
  inputs[1].guard = true;
  until(() => near(shooter));
  inputs[0].guard = true;
  until(() => !game.shots.length);
  assert.equal(seen('fetch').length, 1);
  assert.equal(seen('fetch')[0].data.name, 'squirrel');
  assert.equal(seen('parry').length, 1);
  assert.equal(seen('parry')[0].p, shooter);
  assert.equal(seen('hit').length, 0);
  assert.equal(shooter.hp, MAX_HP);
  assert.equal(guard.hp, MAX_HP);
});

test('a held guard blocks the remaining volley and an early guard never returns a shot', () => {
  for (const early of [true, false]) {
    const { game, guard, inputs, until, near, seen } = duel('oatmeal', 0, 4);
    game.cmd('special');
    inputs[1].guard = early;
    until(() => near(guard));
    inputs[1].guard = true;
    until(() => !game.shots.length);
    assert.equal(seen('pop').length, 3);
    assert.equal(seen('fetch').length, early ? 0 : 1);
    assert.equal(seen('block').length, early ? 3 : 2);
    assert.equal(seen('hit').length, early ? 0 : 1);
  }
});

test('an instant beam can be parried but cannot be thrown back', () => {
  const { game, shooter, inputs, until, seen } = duel('micky');
  game.cmd('range', 0, true);
  until(() => shooter.move.age > shooter.move.start - 0.05);
  inputs[1].guard = true;
  until(() => !shooter.move);
  assert.equal(seen('parry').length, 1);
  assert.equal(seen('fetch').length, 0);
  assert.equal(seen('interrupt').length, 1);
  assert.equal(game.shots.length, 0);
});
