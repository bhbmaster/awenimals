// Watch allows either CPU to be replaced. Screensaver always runs unattended.
export const modeNames = {
  solo: 'Single player',
  local: 'Local versus',
  watch: 'CPU vs CPU',
  tower: 'Tournament',
  saver: 'Screensaver',
  training: 'Training',
};
export const kinds = Object.keys(modeNames);
export const modeFor = ([a, b]) =>
  a === 'cpu' && b === 'cpu' ? 'watch' : a !== 'cpu' && b !== 'cpu' ? 'local' : 'solo';

// This menu appears once per decided battle. The leftmost action is both
// the initial selection and the action taken when the countdown expires.
// Solo can put the human on either side, including in a mirror match.
export function resultMenu(mode, winner, human, { next, rematch, roster }) {
  const watch = mode === 'watch';
  const advance = watch || (mode === 'solo' && winner === human);
  const forward = [watch ? 'Next fight' : mode === 'local' ? 'Next arena' : 'Next rival', next];
  const repeat = ['Rematch', rematch];
  const leave = [watch ? 'Fighter select' : 'Change fighters', roster];
  return {
    seconds: advance ? 5 : 0,
    actions: advance ? [forward, repeat, leave] : [repeat, leave, forward],
  };
}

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
  if (kind === 'watch' || kind === 'saver') return ['cpu', 'cpu'];
  const pads = options.map((o) => o.id).filter((id) => id.startsWith('pad'));
  const available = (id) => id === 'keyboard' || pads.includes(id);
  const left = devices.find(available) ?? pads[0] ?? 'keyboard';
  // A training dummy has no physical controls. Reserve the CPU seat here
  // and let the training rules decide how that fighter behaves.
  if (kind !== 'local') return [left, 'cpu'];
  if (pads.length >= 2) return pads.slice(0, 2);
  const otherDevice = left === 'keyboard' ? (pads[0] ?? 'keyboard') : 'keyboard';
  return [left, otherDevice];
}

export const exits = ['broom', 'tornado', 'comet', 'fan', 'balloons', 'trampoline', 'squirrel',
  'dust', 'blackhole', 'hole'];

// Screensaver links promise an ordered loop. Other modes draw without
// replacement so even a full tower climb gets a different exit on every floor.
export function exitSequence(mode, first, random = Math.random) {
  if (mode === 'saver') {
    let index = Math.max(0, exits.indexOf(first?.toLowerCase()));
    return () => exits[index++ % exits.length];
  }
  let remaining = [], previous;
  return () => {
    if (!remaining.length) remaining = exits.slice();
    const choices = remaining.filter((kind) => kind !== previous);
    previous = choices[Math.floor(random() * choices.length)];
    remaining.splice(remaining.indexOf(previous), 1);
    return previous;
  };
}

// The chosen opening fight counts towards both rotations. Draw without
// replacement, keeping the last bout off screen when a new cycle starts.
export function screensaver(pets, stages, player, enemy, stage, random = Math.random) {
  function rotation(items, opening) {
    const ids = [...items.keys()];
    let remaining = ids.filter((id) => !opening.includes(id));
    return (previous, partner) => {
      if (!remaining.length) remaining = ids.slice();
      // An odd roster or mirror opener can start a cycle between seats.
      const available = remaining.filter((id) => id !== partner);
      const fresh = available.filter((id) => !previous.includes(id));
      const pool = fresh.length ? fresh : available;
      const next = pool[Math.floor(random() * pool.length)];
      remaining.splice(remaining.indexOf(next), 1);
      return next;
    };
  }
  const drawPet = rotation(pets, [player, enemy]);
  const drawStage = rotation(stages, [stage]);
  return () => {
    const previous = [player, enemy];
    player = drawPet(previous);
    enemy = drawPet(previous, player);
    stage = drawStage([stage]);
    return { player, enemy, stage };
  };
}

// A run visits five shuffled arenas before Spring. A retry keeps both the rival and the arena.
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
  const floors = arenas.slice(0, Math.min(5, opponents.length)).map((stage, i) => ({ enemy: opponents[i], stage }));
  floors.push({ enemy: boss, stage: home });
  return floors;
}
