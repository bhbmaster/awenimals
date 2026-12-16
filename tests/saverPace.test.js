import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, MAX_HP, ROUND_SECONDS, STEP } from '../src/combat.js';
import { canRally } from '../src/comeback.js';
import { kinds, presets } from '../src/modes.js';
import { pets } from '../src/pets.js';
import { toHP } from '../src/health.js';

test('all modes use the same health, round clock and Second Wind threshold', () => {
  for (const mode of kinds) {
    const cpu = presets(mode, ['keyboard', 'cpu'], []).map((seat) => seat === 'cpu');
    const game = new Match(0, 1, 1, undefined, { cpu });
    assert.equal(game.remaining, ROUND_SECONDS, mode);
    assert.equal(game.deadline, ROUND_SECONDS, mode);
    for (const p of game.players) {
      assert.equal(p.hp, MAX_HP, mode);
      assert.equal(p.maxHp, MAX_HP, mode);
      assert.equal(p.meter, 100);
    }
    const [trailing, leading] = game.players;
    trailing.hp = Math.floor(MAX_HP / 4) + 1;
    assert.equal(canRally(trailing, leading), false);
    trailing.hp--;
    assert.equal(canRally(trailing, leading), true);
    game.time = ROUND_SECONDS - STEP;
    game.step();
    assert.equal(game.winner, 1);
  }
});

test('seeded rounds finish about a quarter sooner than the original standard rounds', () => {
  // Compare the same opponents and initial random stream. Count hit-stop as
  // time seen on screen, and allow for food, knockback and Second Wind.
  function duration(original) {
    let ticks = 0;
    for (let level = 0; level <= 2; level++) {
      for (const i of pets.keys()) {
        let seed = 56432 + i * 361 + level;
        const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
        const j = (i + 1 + level * 3) % pets.length;
        const game = new Match(i, j, level, undefined, { cpu: [true, true], random });
        if (original) {
          // Keep the original 300-power baseline on today's health scale.
          for (const p of game.players) p.hp = p.maxHp = toHP(300);
          game.remaining = game.deadline = 180;
        }
        const limit = game.deadline / STEP;
        for (let n = 0; n < limit && game.winner === null; n++) {
          game.step();
          ticks++;
        }
        assert.notEqual(game.winner, null);
      }
    }
    return ticks;
  }
  const ratio = duration(false) / duration(true);
  assert.ok(ratio > 0.67 && ratio < 0.83, 'observed relative round length ' + ratio);
});
