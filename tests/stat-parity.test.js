import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, ROUND_SECONDS, STEP } from '../src/combat.js';
import { trackFight } from '../src/fight-stats.js';
import { pets } from '../src/pets.js';

// Use two CPUs as repeatable inputs for both seats. Watching the event stream
// catches timing changes even if the same fighter still wins the round.
function simulate(left, right, tracked) {
  let seed = 640029 + left * 37 + right;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  let tick = 0;
  const events = [];
  const emit = (type, p, detail) => {
    const value = typeof detail === 'object' ? detail?.name ?? detail?.kind : detail;
    events.push([tick, type, p.side, value, p.hp, p.meter, p.x, p.y]);
  };
  const match = new Match(left, right, left % 3, emit, { cpu: [true, true], random });
  const sides = tracked && trackFight(match);
  while (match.winner === null && tick < 2 * ROUND_SECONDS / STEP) {
    match.step();
    tick++;
  }
  assert.notEqual(match.winner, null, 'The replay must finish');
  if (tracked) {
    for (const [seat, stats] of sides.entries()) {
      const own = events.filter(([, , side]) => side === seat);
      const count = (type) => own.filter(([, name]) => name === type).length;
      assert.ok(stats.attacks > 0, match.players[seat].pet.name);
      assert.equal(stats.attacks, count('swipe') + count('special'));
      assert.equal(Object.values(stats.moves).reduce((sum, n) => sum + n, 0), stats.attacks);
      assert.equal(stats.specials, count('special'));
      assert.equal(stats.pickups, count('pickup'));
      // Play Fetch emits a dedicated effect instead of the regular parry.
      assert.equal(stats.parries, count('parry') + count('fetch'));
      assert.equal(stats.reflects, count('fetch'));
      assert.equal(stats.hits + stats.misses + stats.blocked, stats.attacks);
      assert.equal(stats.damage, sides[1 - seat].taken);
      assert.equal(stats.bestCombo, match.bestBySide[seat]);
      assert.equal(stats.seconds, match.time);
    }
  }
  // Even a single extra random draw would shift the next snack or CPU decision.
  return { events, seed, tick, winner: match.winner, health: match.players.map((p) => p.hp) };
}

test('enabling stats preserves combat events and outcomes across the roster', () => {
  for (const [left, pet] of pets.entries()) {
    const right = (left + 5) % pets.length;
    const baseline = simulate(left, right, false);
    assert.deepEqual(simulate(left, right, true), baseline, pet.name + ' vs ' + pets[right].name);
  }
});
