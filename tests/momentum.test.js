import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, EDGE, STEP } from '../src/combat.js';
import { pets } from '../src/pets.js';

function practice(id, side = 0) {
  const landings = [];
  const game = new Match(id, id, 0, (type, p) => {
    if (type === 'land' && p.side === side) landings.push(p.landing);
  }, { cpu: [false, false], food: false });
  const p = game.players[side];
  const run = (axis, ticks = 1) => {
    for (let i = 0; i < ticks; i++) game.step(side ? {} : { axis }, STEP, side ? { axis } : {});
  };
  return { game, p, run, landings };
}

test('both seats move on the first tick, brake before reversing, and settle without neutral drift', () => {
  for (const id of pets.keys()) for (const side of [0, 1]) {
    const { p, run } = practice(id, side);
    const { x, dir, pet } = p;
    run(dir);
    assert.ok((p.x - x) * dir > 0 && p.walk * dir < pet.speed, pet.id);
    assert.ok(p.thrust * dir > 0);
    run(dir, 11);
    assert.equal(p.walk, pet.speed * dir);
    run(-dir);
    assert.ok(p.walk * dir > 0 && p.walk * dir < pet.speed);
    assert.ok(p.brake * dir > 0);
    run(-dir, 3);
    assert.ok(p.walk * dir < 0);
    run(-dir, 12);
    assert.equal(p.walk, -dir * pet.speed);
    run(0, 8);
    assert.equal(p.walk, 0);
    const stop = p.x;
    run(0, 30);
    assert.equal(p.x, stop);
  }
});

test('takeoff carries a run through neutral and air steering can still reverse it', () => {
  for (const id of pets.keys()) {
    const { game, p, run, landings } = practice(id);
    run(1, 12);
    game.cmd('up');
    run(1);
    const start = p.x;
    run(0, 8);
    assert.ok(p.y > 0 && p.x > start && p.walk > 0, p.pet.id);
    run(-1, 12);
    assert.ok(p.y > 0 && p.walk < 0);
    run(0, 90);
    assert.equal(landings.length, 1);
    assert.equal(p.landing, 0);
    assert.equal(p.y, 0);
  }
});

test('a flip lands on the predicted tick, harder drops compress more, and guard works immediately', () => {
  const id = pets.findIndex(p => p.id === 'emmy');
  const { game, p, run, landings } = practice(id);
  game.cmd('up', 0, true);
  run(0);
  const ticks = Math.ceil(p.flipDuration / STEP);
  run(0, ticks - 2);
  assert.ok(p.y > 0 && p.flip);
  run(0);
  assert.equal(p.flip, 0);
  assert.ok(p.landing > 0 && p.landing <= 1);
  game.step({ guard: true });
  assert.ok(p.guard && p.landing > 0);
  // Start from a short drop with identical mass and gravity.
  p.y = 0.1;
  run(0, 24);
  assert.equal(landings.length, 2);
  assert.ok(landings[0] > landings[1] && landings[1] > 0);
});

test('a wall, guard, or planted beam stops a run without stored stride velocity', () => {
  const id = pets.findIndex(p => p.id === 'micky');
  const { game, p, run } = practice(id);
  p.x = -EDGE + 0.1;
  run(-1, 15);
  assert.equal(p.walk, 0);
  run(1);
  assert.ok(p.x > -EDGE);
  run(1, 11);
  const x = p.x;
  game.step({ guard: true, axis: 1 });
  assert.equal(p.x, x);
  run(1, 12);
  const anchor = p.x;
  game.cmd('range', 0, true);
  run(1, 8);
  assert.equal(p.move.name, 'beam');
  assert.equal(p.walk, 0);
  assert.equal(p.x, anchor);
});
