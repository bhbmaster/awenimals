// One input per seat, including a CPU on either side. Only the tower has a
// fixed opponent slot. These helpers can also run without a browser.
export const modeNames = {
  solo: 'Single player',
  local: 'Local versus',
  watch: 'CPU vs CPU',
  tower: 'Tournament',
};
export const kinds = Object.keys(modeNames);
export const modeFor = ([a, b]) =>
  a === 'cpu' && b === 'cpu' ? 'watch' : a !== 'cpu' && b !== 'cpu' ? 'local' : 'solo';

// Each battle keeps its own score, regardless of who controls the two seats.
export class Battle {
  wins = [0, 0];
  winner = null;

  get round() {
    // On the results screen, stay on the deciding round.
    return this.wins[0] + this.wins[1] + (this.winner === null ? 1 : 0);
  }

  record(side) {
    if (this.winner !== null) return this.winner;
    if (side !== 0 && side !== 1) throw new RangeError('Expected side 0 or 1');
    this.wins[side]++;
    if (this.wins[side] === 2) this.winner = side;
    return this.winner;
  }
}

export function presets(kind, devices, options) {
  if (kind === 'watch') return ['cpu', 'cpu'];
  const pads = options.map((o) => o.id).filter((id) => id.startsWith('pad'));
  const available = (id) => id === 'keyboard' || pads.includes(id);
  const left = devices.find(available) ?? pads[0] ?? 'keyboard';
  if (kind !== 'local') return [left, 'cpu'];
  if (pads.length >= 2) return pads.slice(0, 2);
  const otherDevice = left === 'keyboard' ? (pads[0] ?? 'keyboard') : 'keyboard';
  return [left, otherDevice];
}

// A run visits each arena once. A retry keeps both the rival and the arena.
// Even a player who chose Micky will face Micky at Spring.
export function tournament(pets, stages, player, random = Math.random) {
  const boss = pets.findIndex((p) => p.id === 'micky');
  const home = stages.findIndex((s) => s.name === 'Spring');
  const shuffled = (list) => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };
  const opponents = shuffled(pets.map((_, id) => id).filter((id) => id !== boss && id !== player));
  const arenas = shuffled(stages.map((_, id) => id).filter((id) => id !== home));
  const floors = arenas.slice(0, opponents.length).map((stage, i) => ({ enemy: opponents[i], stage }));
  floors.push({ enemy: boss, stage: home });
  return floors;
}
