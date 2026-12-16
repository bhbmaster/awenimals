import { emptySide } from './stat-store.js';

// Add raw counts and active seconds before calculating percentages or APM.
// A three-minute match should carry more weight than a ten-second one.
const totals = [
  'attacks', 'hits', 'blocked', 'misses', 'specials', 'damage', 'taken', 'knockouts',
  'parries', 'blocks', 'pickups', 'reflects', 'actions', 'seconds',
];

function addCombat(side, stats) {
  for (const key of totals) side[key] += stats[key];
  side.bestCombo = Math.max(side.bestCombo, stats.bestCombo);
  side.bestDamage = Math.max(side.bestDamage, stats.bestDamage);
  for (const [name, count] of Object.entries(stats.moves))
    side.moves[name] = (side.moves[name] ?? 0) + count;
}

function addBattle(side, battle, won, first, cleared) {
  addCombat(side, battle);
  side.roundWins += battle.roundWins;
  side.roundLosses += battle.roundLosses;
  // The local history may have been cleared in another tab mid-run.
  if (first || !side.sessions) side.sessions++;
  if (won) {
    side.wins++;
    side.streak++;
    side.bestStreak = Math.max(side.streak, side.bestStreak);
    // Records use an entire winning battle, including any round lost.
    if (battle.seconds > 0 && (!side.fastest || battle.seconds < side.fastest))
      side.fastest = battle.seconds;
    if (battle.taken === 0) side.flawless++;
    if (cleared) side.towers++;
  } else {
    side.losses++;
    side.streak = 0;
  }
}

// One roster launch can include rematches, new rivals and retries. Only
// complete battles reach storage. Restarting drops any unfinished rounds.
export class StatRun {
  summary = null;
  #pending = null;

  constructor(mode, primary, store) {
    this.mode = mode;
    this.primary = primary;
    this.store = store;
  }

  start(fighters) {
    if (!['solo', 'tower', 'local', 'training'].includes(this.mode)) return;
    this.#pending = { fighters: [...fighters], sides: [emptySide(), emptySide()] };
  }

  round(stats, winner) {
    if (!this.#pending || this.mode === 'training') return;
    this.#pending.sides.forEach((side, i) => {
      addCombat(side, stats[i]);
      if (winner === i) side.roundWins++;
      else side.roundLosses++;
    });
  }

  finish(winner, towerCleared = false) {
    const battle = this.#pending;
    if (!battle || this.mode === 'training') return;
    this.#pending = null;
    const { mode, primary } = this;
    const record = this.store.read();
    // Another tab may have erased the record since the previous battle.
    // Don't write those erased wins back into Last run.
    const summary = record.last && this.summary;
    const first = !summary;
    // Preserve the opening pair and the previous snapshot. The CPU seat
    // may represent many rivals, so only credit the human's pet in career.
    const fighters = summary?.fighters ?? battle.fighters;
    const sides = summary
      ? summary.sides.map(side => ({ ...side, moves: { ...side.moves } }))
      : [emptySide(), emptySide()];
    battle.sides.forEach((stats, i) => {
      const won = winner === i;
      const cleared = mode === 'tower' && i === primary && towerCleared;
      addBattle(sides[i], stats, won, first, cleared);
      if (mode === 'local') {
        addBattle(i ? record.local2 : record.local1, stats, won, first, false);
      } else if (i === primary) {
        const pet = record.pets[battle.fighters[i]] ??= emptySide();
        addBattle(record.career, stats, won, first, cleared);
        addBattle(pet, stats, won, first, cleared);
      }
    });
    this.summary = { mode, primary, fighters, sides };
    record.last = this.summary;
    this.store.save(record);
  }

  practice(stats, practiceStats) {
    const { mode, primary } = this;
    if (!this.#pending || mode !== 'training') return;
    const { fighters, sides } = this.#pending;
    this.#pending = null;
    const human = stats[primary];
    if (!human.actions && !practiceStats.completions) return;
    const record = this.store.read();
    // The same drill ID can mean different combos on different pets.
    const drills = practiceStats.drills.map(id => fighters[primary] + ':' + id);
    for (const side of [sides[primary], record.practice]) {
      addCombat(side, human);
      side.sessions++;
      side.completions += practiceStats.completions;
      side.drills = [...new Set([...side.drills, ...drills])];
    }
    this.summary = { mode, primary, fighters, sides };
    record.last = this.summary;
    this.store.save(record);
  }
}
