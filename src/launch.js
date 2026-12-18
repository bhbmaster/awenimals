import { kinds } from './modes.js';
import { celebrations } from './celebration.js';

const slug = (text) => (text ?? '').trim().toLowerCase().replace(/[\s_]+/g, '-');
// Share links and the setup menu use the same modes. Only Screensaver has
// a shorter name inside the game, so translate it at the URL boundary.
const modes = new Map(kinds.map((id) => [id === 'saver' ? 'screensaver' : id, id]));
const difficulties = ['easy', 'normal', 'hard'];

// A roster is a place to edit a matchup. Give it a separate key so copying
// the address there doesn't unexpectedly start a fight on the other end.
export const setupMode = query => modes.get(slug(query.get('setup')));
const weather = value => ['clear', 'rain', 'storm'].includes(value) ? value : null;
export const forecastForLink = query => weather(query.get('weather')) ?? weather(query.get('sky'));

export function matchLink(href, state, pets, stages) {
  const url = new URL(href);
  const params = url.searchParams;
  // Keep the deployment path, hash and unrelated parameters (e.g. ?v=).
  // Remove the previous scene's aliases and one-shot options before writing.
  for (const key of ['m', 'setup', 'pet', 'p1', 'p2', 'arena', 'level', 'human', 'celebration',
    'drill', 'repeat', 'exit', 'preview', 'winner', 'sky', 'seed', 'floor', 'graphics', 'rt', 'raytracing', 'fps'])
    params.delete(key);
  const { mode, active, player, enemy, stage, level, human, finish, drill, repeat,
    exit, preview, sky, seed, floor, graphics, rt, fps } = state;
  params.set(active ? 'm' : 'setup', mode === 'saver' ? 'screensaver' : mode);
  params.set('p1', pets[player].id);
  if (mode !== 'tower' || active) {
    params.set('p2', pets[enemy].id);
    params.set('arena', slug(stages[stage].name));
  }
  if (mode === 'solo' && human === 1) params.set('human', '2');
  params.set('level', difficulties[level]);
  if (finish) params.set('celebration', finish);
  if (active && mode === 'training') {
    if (drill) params.set('drill', drill);
    if (repeat) params.set('repeat', '1');
  }
  if (active && mode === 'tower' && seed) {
    params.set('seed', seed);
    params.set('floor', String(floor + 1));
  }
  if (active && mode === 'saver') {
    if (exit) params.set('exit', exit);
    if (preview) params.set('preview', preview);
    if (celebrations.includes(preview) && state.winner === 1) params.set('winner', '2');
  }
  // A rolled sky is for this bout only. An explicit weather= override
  // already in the URL deliberately pins the forecast across rematches.
  if (active && weather(sky) && !weather(params.get('weather')))
    params.set('sky', sky);
  if (graphics) params.set('graphics', graphics);
  if (rt !== undefined) params.set('rt', rt ? 'on' : 'off');
  if (fps !== undefined) params.set('fps', fps ? '1' : '0');
  return url.href;
}

// One history entry for the whole visit. Coalesce rapid roster navigation
// so holding a stick can't exhaust a mobile browser's History API quota.
export function addressBar(browser) {
  let timer;
  return (href, browsing = false) => {
    clearTimeout(timer);
    const write = () => {
      if (browser.location.href === href || !['http:', 'https:'].includes(browser.location.protocol)) return;
      try {
        browser.history.replaceState(browser.history.state, '', href);
      } catch {
        // Embedded players can deny navigation. Input and combat still work.
      }
    };
    if (browsing) timer = setTimeout(write, 180);
    else write();
  };
}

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
