import test from 'node:test';
import assert from 'node:assert/strict';
import { EDGE, Match, moveCost, ROUND_SECONDS, STEP } from '../src/combat.js';
import { arts } from '../src/arts.js';
import { pets } from '../src/pets.js';

function seeded(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

function againstIdleRival(id, side, level, random) {
  const cpu = [side === 0, side === 1];
  const game = new Match(id, id, level, undefined, { cpu, random, food: false });
  return { game, fighter: game.players[side], rival: game.players[1 - side], away: side ? 1 : -1 };
}

test('CPUs on each difficulty can back out of close range and fire before closing again', () => {
  // An idle opponent and no food isolate deliberate movement from knockback
  // or chasing an apple. Count actual projectile releases on the first attack.
  for (const level of [0, 1, 2]) {
    const random = seeded(137995123);
    const shooters = new Set();
    const trials = 16;
    let shots = 0;
    for (const id of pets.keys()) {
      for (let i = 0; i < trials; i++) {
        const { game, fighter, rival, away } = againstIdleRival(id, i % 2, level, random);
        fighter.x = away;
        rival.x = -away;
        let firstMove;
        let backedUp = false;
        for (let tick = 0; tick < 2.5 / STEP; tick++) {
          game.step();
          firstMove ??= fighter.move;
          if (firstMove && fighter.move !== firstMove) break;
          if (game.shots.length) {
            if (backedUp && Math.abs(fighter.x - rival.x) >= 2.6) {
              shots++;
              shooters.add(id);
            }
            break;
          }
          if (fighter.move) continue;
          if (!fighter.y && fighter.walk * away > 0 && fighter.x * away >= 1.6) backedUp = true;
        }
      }
    }
    const rate = shots / (trials * pets.length);
    assert.ok(rate >= 0.1 && rate <= 0.65, `level ${level} opened with a retreat and shot ${rate * 100}% of the time`);
    assert.ok(shooters.size >= pets.length / 2, `only ${shooters.size} pets backed up and fired at level ${level}`);
  }
});

test('a cornered CPU with no meter leaves the rail and attacks instead of camping', () => {
  const random = seeded(1);
  for (const [id, pet] of pets.entries()) {
    for (const side of [0, 1]) {
      const { game, fighter, rival, away } = againstIdleRival(id, side, id % 3, random);
      fighter.x = away * EDGE;
      rival.x = away * (EDGE - 3.45);
      fighter.meter = 0;
      for (let tick = 0; tick < 6 / STEP && rival.hp === rival.maxHp; tick++) {
        game.step();
        if (fighter.x * away === EDGE) assert.ok(fighter.walk * away <= 0, pet.id);
      }
      assert.ok(fighter.x * away < EDGE, `${pet.id} stayed pinned at the wall on side ${side}`);
      assert.ok(rival.hp < rival.maxHp, `${pet.id} failed to engage from side ${side}`);
    }
  }
});

test('in ordinary CPU matches most fighters mix normals, motion attacks and full-meter specials', () => {
  const motionNames = new Set(arts.flatMap((kit) => Object.values(kit).map((m) => m.name)));
  for (const level of [0, 1, 2]) {
    const random = seeded(395135);
    let varied = 0;
    for (const id of pets.keys()) {
      const seen = [new Set(), new Set()];
      const game = new Match(id, (id + 7) % pets.length, level, (event, p, name) => {
        if (event === 'swipe') seen[p.side].add('normal');
        if (event !== 'special') return;
        if (motionNames.has(name)) seen[p.side].add('motion');
        if (moveCost(name) === 100) seen[p.side].add('full');
      }, { cpu: [true, true], random });
      for (let tick = 0; tick < ROUND_SECONDS / STEP && game.winner === null; tick++) game.step();
      varied += seen.filter((types) => types.size === 3).length;
    }
    assert.ok(varied >= 0.7 * pets.length * 2, `only ${varied} CPU fighters used all three types at level ${level}`);
  }
});
