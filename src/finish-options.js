import { celebrations } from './celebration.js';

export const finishNames = {
  shuffle: 'Shuffle', nuzzle: 'Nuzzle', chase: 'Chase', jumps: 'Jumps', highfive: 'High five',
};
export const finishOptions = ['shuffle', ...celebrations];
const key = 'awenimals.lab.celebration';

// A shared link can demonstrate a single ending without replacing the
// preference for the next session. Only an explicit setup change persists.
export function loadFinish(value) {
  const override = value?.trim().toLowerCase();
  if (finishOptions.includes(override)) return override;
  try {
    const stored = localStorage.getItem(key);
    if (finishOptions.includes(stored)) return stored;
  } catch { /* Private browsing can disable device storage. */ }
  return 'shuffle';
}

export function saveFinish(value) {
  try { localStorage.setItem(key, value); } catch { /* Keep the in-memory choice. */ }
}

// Draw only after the deciding hit. Exclude the last ending without a
// reroll loop, so a fixed random source works for tests and replays too.
export function pickFinish(choice, last, random = Math.random) {
  if (celebrations.includes(choice)) return choice;
  const pool = celebrations.filter(kind => kind !== last);
  return pool[Math.floor(random() * pool.length)];
}

// Cross the cue on the celebration clock. A slow frame may skip the exact
// instant of impact, but the clap must sound once, even on a 30 Hz phone.
export const finishCues = {
  nuzzle: [[1.05, 'heart'], [2.14, 'heart']],
  jumps: [[1.13, 'jump'], [1.67, 'land'], [1.98, 'jump'], [2.62, 'land']],
  chase: [[.81, 'scamper'], [1.64, 'scamper'], [2.56, 'land']],
  highfive: [[2, 'highfive'], [2.27, 'heart']],
};
