// node tools/clash-rate.mjs [sets] [firstSet] [all|cpu|solo|micky|winstony|rumi] [--json]
// A set covers every non-mirror matchup in both seats at all three difficulties.
// Count battles with at least one actual clash regardless of how many other
// exchanges occur. firstRoundClashed counts just the opening round, so a
// second or third attempt cannot boost a scripted fighter's first-cast rate.
// Keep seeds fixed when comparing revisions, then check a fresh block of sets.
import { Match, ROUND_SECONDS, STEP } from '../src/combat.js';
import { Battle } from '../src/modes.js';
import { pets } from '../src/pets.js';
import { moves } from '../src/moves.js';
import { arsenal, beam } from '../src/arsenal.js';
import { arts } from '../src/arts.js';
import { CLASH_MOVES } from '../src/clashes.js';

const args = process.argv.slice(2).filter(arg => arg !== '--json');
const sets = Number(args[0] ?? 1);
const first = Number(args[1] ?? 101);
const mode = args[2] ?? 'all';
const openers = { micky: 'range', winstony: 'special', rumi: 'special' };
const scripts = Object.keys(openers);
if (!Number.isSafeInteger(sets) || sets < 1 || !Number.isSafeInteger(first) || first < 0 ||
    !Number.isSafeInteger(first + sets) ||
    !['all', 'cpu', 'solo', ...scripts].includes(mode) || args.length > 3)
  throw new Error('Expected [sets] [firstSet] [all|cpu|solo|micky|winstony|rumi] [--json]');

// Eligibility depends on the kits, never on whether the CPU chose a move.
// Reporting both denominators keeps unavailable matchups in the overall rate.
const eligible = pets.map(({ id, kind }, i) => {
  const kit = [...Object.values(moves[i]), ...Object.values(arts[i]), arsenal[i].range];
  if (id === 'micky') kit.push(beam);
  if (id === 'winstony') kit.push({ name: 'loud' });
  return CLASH_MOVES.has(kind) || kit.some(m => CLASH_MOVES.has(m.name));
});

function seeded(seed) {
  seed = Math.imul(seed ^ (seed >>> 16), 0x85ebca6b);
  seed = Math.imul(seed ^ (seed >>> 13), 0xc2b2ae35);
  seed ^= seed >>> 16;
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

// Scripted solo play isolates one accepted special per round. Vary the
// opening delay across 0–900 ms independently of the CPU's random stream.
// After the cast, approach and use only normal strikes to finish the round.
// This is an opportunity test, not a prediction of human play habits.
function simulate(i, j, level, side, seed) {
  const battle = new Battle();
  const cpu = [side !== 0, side !== 1];
  const player = side === 0 ? i : j;
  const cast = side === null ? null : openers[pets[player].id];
  const move = cast === 'range' ? beam.name : moves[player].ultimate.name;
  let rounds = 0, withClash = 0, events = 0, casts = 0, firstRoundClashed = 0;
  while (battle.winner === null) {
    const roundSeed = seed + rounds * 65537;
    const openAt = 0.9 * seeded(roundSeed ^ 0x973af13d)();
    const before = events;
    let opened = false, ticks = 0, strike = 0;
    const game = new Match(i, j, level, (type, p, data) => {
      if (type === 'special' && (side === null ? CLASH_MOVES.has(data) : p.side === side && data === move)) {
        casts++;
        opened = true;
      }
      if (type === 'clash') events++;
    }, { cpu, random: seeded(roundSeed) });
    const input = { axis: 0 };
    while (game.winner === null && ticks++ < 2 * ROUND_SECONDS / STEP) {
      if (side !== null && game.time >= openAt) {
        const p = game.players[side], rival = game.players[1 - side];
        if (!opened) {
          // A buffered input can expire during hitstun. Retry once free.
          if (!p.stun && !p.queue.length && !p.y) game.cmd(cast, side, true);
        } else {
          input.axis = Math.sign(rival.x - p.x);
          if (Math.abs(rival.x - p.x) < 1.6 && !p.stun && !p.move && !p.queue.length)
            game.cmd(++strike % 3 ? 'light' : 'heavy', side);
        }
      }
      game.step(input, STEP, input);
    }
    if (game.winner === null) throw new Error('Unfinished round ' + [i, j, level, seed, rounds]);
    if (side !== null && !opened) throw new Error('Missing solo cast ' + [i, j, level, seed, rounds]);
    if (events > before) withClash++;
    if (!rounds) firstRoundClashed = withClash;
    rounds++;
    battle.record(game.winner);
  }
  return { battles: 1, clashed: Number(events > 0), rounds, withClash, events, casts, firstRoundClashed };
}

function add(group, result) {
  for (const [key, value] of Object.entries(result)) group[key] = (group[key] ?? 0) + value;
}

const report = {};
for (const scenario of ['cpu', ...scripts]) {
  if (mode !== 'all' && mode !== scenario && !(mode === 'solo' && scenario !== 'cpu')) continue;
  const stats = report[scenario] = { all: {}, eligible: {}, opponents: {} };
  for (let set = first; set < first + sets; set++) {
    for (let level = 0; level < 3; level++) {
      for (const i of pets.keys()) {
        for (const j of pets.keys()) {
          if (i === j) continue;
          const side = scenario === 'cpu' ? null : pets[i].id === scenario ? 0 : pets[j].id === scenario ? 1 : -1;
          if (side === -1) continue;
          const seed = 640029 + set * 100003 + level * 1033 + i * 37 + j;
          const result = simulate(i, j, level, side, seed);
          add(stats.all, result);
          if (eligible[i] && eligible[j]) {
            add(stats.eligible, result);
            // JSON retains CPU pairs for comparing a fixed cohort if new kits become eligible.
            const key = side === null ? [pets[i].id, pets[j].id].sort().join('/') : pets[side === 0 ? j : i].id;
            add(stats.opponents[key] ??= {}, result);
          } else if (result.events) throw new Error('Check eligibility for ' + [i, j]);
        }
      }
    }
  }
}

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ first, sets, report }));
} else {
  console.log('First-to-two battles, sets %d–%d. Solo casts count one opener per round. CPU casts count all compatible attacks.', first, first + sets - 1);
  console.table(Object.entries(report).flatMap(([scenario, { all, eligible, opponents }]) =>
    Object.entries(scenario === 'cpu' ? { all, eligible } : { all, eligible, ...opponents }).map(([against, row]) => ({
      scenario, against, ...row,
      'battle %': +(100 * row.clashed / row.battles).toFixed(1),
      'round %': +(100 * row.withClash / row.rounds).toFixed(1),
    }))
  ));
}
