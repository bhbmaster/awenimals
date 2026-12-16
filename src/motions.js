// F and B mean toward and away from the opponent. Slot letters identify
// attack actions, independent of which keyboard or pad is bound to the seat.
const buttons = { J: 'light', K: 'heavy', I: 'skill', L: 'special', O: 'range' };
function motion(slot) {
  return { slot, dirs: slot.slice(0, -1), button: buttons[slot[slot.length - 1]] };
}
export const motions = [
  ...['DFJ', 'DFK', 'DBJ', 'DBK', 'BFI', 'FDFK', 'BDFL', 'BDFO'].map(motion),
  { dirs: 'D', button: 'light', move: 'sweep', label: 'Sweep' },
  { dirs: 'D', button: 'heavy', move: 'upper', label: 'Uppercut' },
];

// FDFK ends in DFK. Try the longer command first so the shorter one
// cannot claim the same press. Sorting a copy keeps the guide in order.
const priority = [...motions].sort((a, b) => b.dirs.length - a.dirs.length);
// In seconds, limit the gap between directions, the wait for the attack,
// and the entire gesture from its first matching direction to the button.
export const motionWindows = { step: 0.24, attack: 0.18, total: 0.6 };
const epsilon = 1e-8;

export class Motions {
  #history = [[], []];

  reset() {
    for (const history of this.#history) history.length = 0;
  }

  // Receive press edges only, timestamped in real seconds. Passing directions
  // through immediately lets players run, dash and roll across diagonals
  // without waiting for an attack or releasing the previous direction.
  press(action, side, facing, time, heldDown = false, modifier = false) {
    const raw = { action, modifier, down: heldDown };
    const history = this.#history[side];
    // Crossing sides changes the meaning of forward. A command must begin
    // and finish with the same facing direction.
    const last = history[history.length - 1];
    if (
      last &&
      (last.facing !== facing || time < last.time || time - last.time > motionWindows.step + epsilon)
    )
      history.length = 0;

    if (modifier) {
      history.length = 0;
      return raw;
    }
    if (action === 'down' || action === 'left' || action === 'right') {
      const forward = facing < 0 ? 'left' : 'right';
      const dir = action === 'down' ? 'D' : action === forward ? 'F' : 'B';
      history.push({ dir, time, facing });
      if (history.length > priority[0].dirs.length) history.shift();
      return raw;
    }

    // An attack spends the sequence once. Jump, block and other intervening
    // actions also discard it, so a jump-in never inherits a ground motion.
    const sequence = history.splice(0);
    if (!sequence.length || time - last.time > motionWindows.attack + epsilon) return raw;
    const dirs = sequence.map((edge) => edge.dir).join('');
    for (const move of priority) {
      if (move.button !== action || !dirs.endsWith(move.dirs)) continue;
      // Ignore earlier movement that was outside the matching suffix.
      if (time - sequence[sequence.length - move.dirs.length].time > motionWindows.total + epsilon) continue;
      if (move.slot) return { action: 'motion:' + move.slot, modifier: false, down: false };
      return { action, modifier: false, down: true, label: move.label };
    }
    return raw;
  }
}
