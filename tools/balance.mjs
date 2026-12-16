// node tools/balance.mjs [sets] [firstSet] [--json]
// Set zero recreates the original 768-round sample, including mirror matches.
import { Match, STEP, ROUND_SECONDS } from '../src/combat.js';
import { pets } from '../src/pets.js';

const args = process.argv.slice(2).filter(arg => arg !== '--json');
const sets = Number(args[0] ?? 1);
const first = Number(args[1] ?? 0);
if (!Number.isSafeInteger(sets) || sets < 1 || !Number.isSafeInteger(first) || first < 0)
  throw new Error('Expected a positive number of sets and a non-negative starting set.');

const fighters = pets.map(({ id, name }) => ({
  id, name, wins: 0, rounds: 0, byLevel: [0, 0, 0], versus: Array(pets.length).fill(0),
}));
let rounds = 0, mirrors = 0, leftWins = 0, elapsed = 0, timeouts = 0;

for (let set = first; set < first + sets; set++) {
  for (let level = 0; level < 3; level++) {
    for (const i of pets.keys()) {
      for (const j of pets.keys()) {
        if (set !== 0 && i === j) continue;
        // Preserve the original experiment exactly. Mix later seeds before
        // drawing the first snack time so neighboring pairs have different luck.
        let seed = 640029 + set * 100003 + level * 1033 + i * 37 + j;
        if (set !== 0) {
          seed = Math.imul(seed ^ (seed >>> 16), 0x85ebca6b);
          seed = Math.imul(seed ^ (seed >>> 13), 0xc2b2ae35);
          seed ^= seed >>> 16;
        }
        const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
        const game = new Match(i, j, level, undefined, { cpu: [true, true], random });
        let ticks = 0;
        while (game.winner === null && ticks < 2 * ROUND_SECONDS / STEP) {
          game.step();
          ticks++;
        }
        if (game.winner === null) throw new Error('Unfinished round ' + [set, level, i, j]);
        rounds++;
        elapsed += ticks * STEP;
        if (game.time + 1e-6 >= ROUND_SECONDS) timeouts++;
        if (game.winner === 0) leftWins++;
        // Same-pet rounds guarantee one win and one loss for that pet.
        if (i === j) {
          mirrors++;
          continue;
        }
        const winner = fighters[game.winner === 0 ? i : j];
        fighters[i].rounds++;
        fighters[j].rounds++;
        winner.wins++;
        winner.byLevel[level]++;
        winner.versus[game.winner === 0 ? j : i]++;
      }
    }
  }
}
const stats = { first, sets, rounds, mirrors, leftWins, timeouts, meanSeconds: elapsed / rounds };
if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ ...stats, fighters }));
} else {
  console.log(stats);
  console.log('Win rates exclude mirrors. Difficulty columns show wins.');
  console.table(fighters.map(({ name, wins, rounds, byLevel: [easy, normal, hard] }) => ({
    name, wins, rounds, percent: +(100 * wins / rounds).toFixed(1), easy, normal, hard,
  })).sort((a, b) => b.wins - a.wins));
}
