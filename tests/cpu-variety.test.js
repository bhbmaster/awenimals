import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, ROUND_SECONDS, STEP } from '../src/combat.js';
import { arsenal, beam } from '../src/arsenal.js';
import { arts } from '../src/arts.js';
import { moves } from '../src/moves.js';
import { pets } from '../src/pets.js';

test('CPUs intercept a close jump with an uppercut and wait for contact before chasing', () => {
  for (const [id, pet] of pets.entries()) {
    const game = new Match(id, id, 2, undefined, { food: false, random: () => 0.2 });
    const [rival, cpu] = game.players;
    rival.x = -0.7;
    rival.y = 0.6;
    rival.vy = 2;
    cpu.x = 0.7;
    cpu.brain = 0;
    game.step();
    assert.equal(cpu.move?.name, 'upper', pet.id);
    assert.equal(cpu.queue.length, 0, pet.id);
    for (let tick = 0; tick < 0.5 / STEP && cpu.move?.name === 'upper'; tick++) game.step();
    assert.ok(rival.hp < rival.maxHp && cpu.vy > 0, pet.id);
  }
});

for (const [level, difficulty] of ['Easy', 'Normal', 'Hard'].entries()) {
  test(difficulty + ' CPUs use the full roster of attacks without falling into repeat loops', () => {
    checkMoves(level);
  });
}

function checkMoves(level) {
  // Rotate both seats through all matchups. Count emitted attacks, not intentions
  // that failed due to recovery, hit stun, or a missing meter cost.
  let seed = 156353;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  const played = pets.map(() => new Set());
  let repeats = 0;
  let total = 0;
  // Meter is shared with the new elements. A single round robin can miss
  // a rare motion, so sample three and require every attack on each difficulty.
  for (let pass = 0; pass < 3; pass++) for (const i of pets.keys()) {
    for (const j of pets.keys()) {
      const last = [null, null];
      const game = new Match(i, j, level, (type, p, name) => {
        if (type === 'empty') assert.fail(p.pet.name + ' tried an unaffordable move');
        if (type !== 'special' && type !== 'swipe') return;
        played[p.id].add(name);
        if (last[p.side] === name) repeats++;
        last[p.side] = name;
        total++;
      }, { cpu: [true, true], random });
      for (let tick = 0; tick < ROUND_SECONDS / STEP && game.winner === null; tick++) game.step();
    }
  }
  for (const [id, pet] of pets.entries()) {
    const required = [
      'jab', 'cross', 'slap', 'heavy', 'upper', 'sweep', 'flurry', 'breaker', 'air', 'dive',
      pet.kind, arsenal[id].range.name, ...Object.values(moves[id]).map((m) => m.name),
      ...Object.values(arts[id]).map((art) => art.name),
    ];
    if (pet.kind === 'nova') required.push('honk', 'loud');
    if (pet.id === 'micky') required.push(beam.name);
    for (const name of required) assert.ok(played[id].has(name), pet.id + ' never used ' + name);
  }
  assert.ok(repeats / total < 0.07, repeats + ' repeated attacks out of ' + total);
}
