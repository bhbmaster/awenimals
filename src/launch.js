import { kinds } from './modes.js';

const slug = (text) => (text ?? '').trim().toLowerCase().replace(/[\s_]+/g, '-');
// Share links and the setup menu use the same modes. Only Screensaver has
// a shorter name inside the game, so translate it at the URL boundary.
const modes = new Map(kinds.map((id) => [id === 'saver' ? 'screensaver' : id, id]));
const difficulties = ['easy', 'normal', 'hard'];

// Parse the share link without launching or modifying a saved matchup.
// A missing selection stays undefined on the roster, including featured links.
export function launchOptions(search, pets, stages, random = Math.random) {
  const query = new URLSearchParams(search);
  const mode = modes.get(slug(query.get('m')));
  const difficulty = difficulties.indexOf(slug(query.get('level')));
  const level = difficulty < 0 ? undefined : difficulty;

  function fighter(value) {
    const key = slug(value);
    if (!key) return;
    // IDs remain stable if another player's display name happens to match.
    const id = pets.findIndex((p) => slug(p.id) === key);
    if (id >= 0) return id;
    const name = pets.findIndex((p) => slug(p.name) === key);
    return name < 0 ? undefined : name;
  }
  let player = fighter(query.get('p1')) ?? fighter(query.get('pet'));
  let enemy = fighter(query.get('p2'));
  const arena = slug(query.get('arena'));
  // Stage links count from 1, while the renderer and the preview files
  // count from 0. For example, Volcano is arena 9 and uses stage8.webp.
  const index = stages.findIndex((s, i) => arena === String(i + 1) || arena === slug(s.name));
  let stage = index < 0 ? undefined : index;

  // Draw from all slots except the other seat in one roll. This also works
  // when a caller supplies a fixed random value or a single-pet roster.
  function pick(count, other) {
    if (!count) return;
    const skip = other !== undefined && count > 1;
    const size = skip ? count - 1 : count;
    const choice = Math.min(size - 1, Math.floor(random() * size));
    return skip && choice >= other ? choice + 1 : choice;
  }
  if (mode) {
    player ??= pick(pets.length, enemy);
    enemy ??= pick(pets.length, player);
    stage ??= pick(stages.length);
  }
  return { mode, player, enemy, stage, level };
}
