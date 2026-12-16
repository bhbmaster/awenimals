import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, MAX_HP, ROUND_SECONDS, STEP } from '../src/combat.js';
import { canRally } from '../src/comeback.js';
import { pets } from '../src/pets.js';

test('only screensaver shortens health bars and the clock, even with two CPUs', () => {
  for (const saver of [false, true]) {
    const game = new Match(0, 1, 1, undefined, { cpu: [true, true], saver });
    const hp = saver ? 225 : MAX_HP;
    const seconds = saver ? 135 : ROUND_SECONDS;
    assert.equal(game.remaining, seconds);
    assert.equal(game.deadline, seconds);
    for (const p of game.players) {
      assert.equal(p.hp, hp);
      assert.equal(p.maxHp, hp);
      assert.equal(p.meter, 100);
    }
    const [trailing, leading] = game.players;
    trailing.hp = Math.floor(hp / 4) + 1;
    assert.equal(canRally(trailing, leading), false);
    trailing.hp--;
    assert.equal(canRally(trailing, leading), true);
    game.time = seconds - STEP;
    game.step();
    assert.equal(game.winner, 1);
  }
});

test('seeded screensaver rounds finish about a quarter sooner at normal animation speed', () => {
  // Compare the same opponents and initial random stream. Count hit-stop as
  // time seen on screen, and allow for food, knockback and Second Wind.
  function duration(saver) {
    let ticks = 0;
    for (let level = 0; level <= 2; level++) {
      for (const i of pets.keys()) {
        let seed = 56432 + i * 361 + level;
        const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
        const j = (i + 1 + level * 3) % pets.length;
        const game = new Match(i, j, level, undefined, { cpu: [true, true], random, saver });
        for (let n = 0; n < ROUND_SECONDS / STEP && game.winner === null; n++) {
          game.step();
          ticks++;
        }
        assert.notEqual(game.winner, null);
      }
    }
    return ticks;
  }
  const ratio = duration(true) / duration(false);
  assert.ok(ratio > 0.67 && ratio < 0.83, 'observed relative round length ' + ratio);
});
