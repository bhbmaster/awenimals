// F and B mean toward and away from the opponent. The guide and recognizer
// share this list. Every shortcut sends one ordinary command through Match,
// so meter, hit confirms, cancel windows and the air moves still apply.
function recipe(dirs, button, move, label, action, modifier = false, down = false) {
  return { dirs, button, move, label, action, modifier, down };
}
export const motions = [
  recipe('D', 'light', 'sweep', 'Sweep', 'light', false, true),
  recipe('D', 'heavy', 'upper', 'Uppercut', 'heavy', false, true),
  recipe('DF', 'light', 'range', 'Range', 'range'),
  recipe('DF', 'heavy', 'tech', 'Technique', 'skill', true),
  recipe('DB', 'light', 'flurry', 'Flurry', 'light', true),
  recipe('DB', 'heavy', 'breaker', 'Armored launcher', 'heavy', true),
  recipe('BF', 'skill', 'signature', 'Signature', 'special'),
  recipe('FDF', 'heavy', 'upper', 'Uppercut', 'heavy', false, true),
  recipe('BDF', 'special', 'ultimate', 'Ultimate', 'special', true),
  recipe('BDF', 'range', 'charged', 'Enhanced range', 'range', true),
];

const priority = [...motions].sort((a, b) => b.dirs.length - a.dirs.length);
const stepWindow = 0.24;
const attackWindow = 0.18;
const motionWindow = 0.6;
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
    const last = history.at(-1);
    if (last && (last.facing !== facing || time < last.time || time - last.time > stepWindow + epsilon))
      history.length = 0;

    if (modifier) {
      history.length = 0;
      return raw;
    }
    if (action === 'down' || action === 'left' || action === 'right') {
      const forward = facing < 0 ? 'left' : 'right';
      const dir = action === 'down' ? 'D' : action === forward ? 'F' : 'B';
      history.push({ dir, time, facing });
      if (history.length > 3) history.shift();
      return raw;
    }

    // An attack spends the sequence once. Jump, block and other intervening
    // actions also discard it, so a jump-in never inherits a ground motion.
    const sequence = history.splice(0);
    if (!sequence.length || time - last.time > attackWindow + epsilon) return raw;
    const dirs = sequence.map((edge) => edge.dir).join('');
    for (const move of priority) {
      if (move.button !== action || !dirs.endsWith(move.dirs)) continue;
      if (time - sequence.at(-move.dirs.length).time > motionWindow + epsilon) continue;
      return { action: move.action, modifier: move.modifier, down: move.down, label: move.label };
    }
    return raw;
  }
}
