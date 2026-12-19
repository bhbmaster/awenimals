import { loadGraphics, saveGraphics, loadRayTracing, saveRayTracing, loadFps, saveFps, presets } from './graphics.js';
import { frameCounter } from './fps.js';
import { pets } from './pets.js';
import { stages } from './arenas.js';
import { addressBar, forecastForLink, launchOptions, matchLink, setupMode } from './launch.js';
import { towerLink } from './tower-link.js';
import { celebrations } from './celebration.js';
import { finishNames, loadFinish, saveFinish, pickFinish, finishCues } from './finish-options.js';
import { artByName } from './arts.js';
import { Inputs, layouts as bindings } from './inputs.js';
import { Battle, exits, exitSequence, modeNames, presets as seatPresets, resultMenu, screensaver } from './modes.js';
import { Motions } from './motions.js';
import { motionGuide } from './motionGuide.js';
import { basics, modeGuide, secondWind } from './help.js';
import { credits } from './credits.js';
import { trackFight } from './fight-stats.js';
import { createStatStore, statKey } from './stat-store.js';
import { StatRun } from './stat-run.js';
import { statsPanel } from './stats.js';
import { updateTally, tallyMarkup } from './tally.js';
import { setup } from './setup.js';
import { arsenal, beam } from './arsenal.js';
import { canRally, RALLY_HOLD } from './comeback.js';
import { preventPlayZoom, screenMode, viewport, watchViewport, sidewaysCSS } from './mobile.js';
import { Match, STEP } from './combat.js';
import { TrainingMatch } from './training.js';
import { drillPicker, trainingUI } from './training-ui.js';
import { moves, elementFor } from './moves.js';
import { World } from './world.js';
import { Soundtrack } from './audio.js';
const $ = (id) => document.getElementById(id);
const svg = (path) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
const bolt = svg('<path fill="currentColor" stroke="none" d="M14 0 2 14h8L7 24 22 9h-9l5-9z"/>');
const heart = svg('<path d="M12 21C-10 7 7-2 12 7 17-2 34 7 12 21Z" fill="currentColor"/>');
const levels = ['Easy', 'Normal', 'Hard'];
const query = new URLSearchParams(location.search);
const preset = launchOptions(query, pets, stages);
const updateAddress = addressBar(window);
const displayKeys = new Set(query.keys());
if (query.has('raytracing')) displayKeys.add('rt');
// Startup requests are immutable. Never feed a newly published scene
// back into the local match (doing so would pin every subsequent forecast).
let openingSky = preset.mode ? forecastForLink(query) : null;
let openingTraining = preset.mode === 'training' ? query : null;
let sharedSky, sharedPreview, saverExit;
const featured = query.get('pet')?.toLowerCase();
const featuredBouts = new Map([
  ['enzo', [9, 8, 5]],
  ['kitty', [10, 9, 5]],
  ['rumi', [11, 9, 4]],
  ['barkleigh', [12, 11, 4]],
  ['badger', [13, 14, 6]],
  ['harambe', [14, 15, 7]],
  ['punch', [15, 14, 7]],
]);
const matchup = featuredBouts.get(featured) ?? [8, 3, 4];
// Mode describes the rules for a session. Phase describes the current
// screen. A paused training session, for example, keeps its dummy and
// input history even though the menu has taken over the controls.
let world,
  match,
  battle,
  phase = 'select',
  player = preset.player ?? matchup[0],
  enemy = preset.enemy ?? matchup[1],
  target = 0,
  level = preset.level ?? 1,
  stage = preset.stage ?? matchup[2],
  controller = '',
  muted = false,
  choosing = [],
  cursor = 0;
let opening = 0,
  end = -1,
  elapsed = 0,
  acc = 0,
  signal = 0,
  previous = performance.now(),
  lastBanner = '';
const roundBreak = 1.65;
let between = 0;
const motions = new Motions();
let pendingLaunch = !!preset.mode;
// A preview link spends its requested exit once, before the first bout.
// Later matches continue the normal rotation, including after a roster visit.
const preview = query.get('preview')?.toLowerCase();
let previewExit = preset.mode === 'saver' && exits.includes(preview) ? preview : null;
let previewFinish = preset.mode === 'saver' && celebrations.includes(preview) ? preview : null;
let finishChoice = loadFinish(query.get('celebration'));
let lastFinish;
let rotation = null, bout = 0, nextExit, transition = null, pausedPhase;
const saver = () => mode === 'saver';
const activeRound = () =>
  ['play', 'intro', 'between', 'exit', 'drop'].includes(phase) ||
  (saver() && phase === 'finish');
const audio = new Soundtrack();
const sound = (id, n = 0, side, move) => audio.play(id, n, side, move);
let mode = 'solo',
  devices = ['keyboard', 'cpu'],
  assigned = false,
  panel,
  floor = 0,
  run = null,
  autoSeconds = 0;
const boss = pets.findIndex((p) => p.id === 'micky');
const home = stages.findIndex((s) => s.name === 'Spring');
const watching = () => mode === 'watch' || saver();
const tower = () => mode === 'tower';
const training = () => mode === 'training';
const cpu = (i) => devices[i] === 'cpu';
const tag = (i) => {
  if (training() && i === 1) return 'Dummy';
  return watching() ? 'CPU ' + (i + 1) : cpu(i) ? 'CPU' : 'P' + (i + 1);
};
const primary = () => (cpu(0) && !cpu(1) ? 1 : 0);
// Only a player-initiated run owns a record. The same run survives new
// rounds, rematches, rival changes and tower retries. Idle modes opt out.
let records, session, roundStats;
const statStore = () => (records ??= createStatStore());
const newSession = () => watching() ? null : new StatRun(mode, primary(), statStore());
const battleWins = () => session?.summary?.sides.map(s => s.wins) ?? [0, 0];
const held = (key, i = primary()) => controls.held(key, i);
const controls = new Inputs(press, (label, lost = []) => {
  controller = label;
  if (!assigned)
    devices = [controls.options().find((o) => o.id.startsWith('pad'))?.id ?? 'keyboard', 'cpu'];
  if (phase === 'settings') panel?.refresh?.();
  hints();
  if (phase === 'moves' || phase === 'help') help(phase === 'moves', guideTab, guideSide);
  if (lost.length && activeRound()) pause();
  if (lost.length && phase === 'result' && !watching()) stopAuto();
  if (phase === 'paused')
    $('overlay').querySelector('.choices button').textContent = disconnected()
      ? 'Reconnect controller'
      : 'Resume';
}, stopAuto);
function disconnected() {
  return devices.some((id) => !controls.options().some((d) => d.id === id));
}
function settings(paused = false, returnTo = null) {
  phase = 'settings';
  controls.menu = true;
  controls.reset();
  const close = () => {
    panel = null;
    if (returnTo) return returnTo();
    if (paused) {
      phase = 'moves';
      return pause();
    }
    phase = 'select';
    $('overlay').hidden = true;
    paint();
    hints();
  };
  panel = setup({
    overlay: $('overlay'),
    controls,
    mode,
    devices,
    level,
    levels,
    paused,
    close,
    finish: finishChoice,
    apply: (kind, seats, difficulty, ending) => {
      if (ending !== finishChoice) {
        finishChoice = ending;
        saveFinish(ending);
      }
      assigned = true;
      devices = seats;
      mode = kind;
      level = difficulty;
      if (!paused) target = tower() ? 0 : primary();
      syncLink();
      close();
    },
  });
}
const rows = [
  [0, 1, 2, 4],
  [3, 8, 9, 11],
  [5, 10, 6, 7],
  [12, 13, 14, 15],
];
for (let i = 16; i < pets.length; i += 4) rows.push(pets.slice(i, i + 4).map((_, j) => i + j));
const order = rows.flat();
const side = () => (target ? enemy : player);
let column = null;
function navigate(direction) {
  const pet = side();
  if (direction === 'left' || direction === 'right') {
    const index = order.indexOf(pet) + (direction === 'left' ? -1 : 1);
    return selectPet(order[(index + order.length) % order.length]);
  }
  // Preserve the column when navigating through a contributor’s partial row.
  const i = rows.findIndex((row) => row.includes(pet));
  const anchor = column ?? (rows[i].indexOf(pet) + 0.5) / rows[i].length;
  const next = rows[(i + (direction === 'up' ? -1 : 1) + rows.length) % rows.length];
  selectPet(next[Math.ceil(anchor * next.length) - 1], anchor);
}
function photo(i) {
  const pet = pets[i],
    sheet = 'roster' + (i >> 2) + '.webp';
  return (
    'background-image:url(' +
    files.images[pet.portrait || sheet] +
    ');' +
    (pet.portrait
      ? 'background-size:cover;background-position:center;'
      : 'background-position:' + (i % 2 ? '100%' : '0') + ' ' + (i % 4 >= 2 ? '100%' : '0') + ';')
  );
}
$('roster').classList.toggle('expanded', rows.length > 4);
function voiceIcon() {
  const on = audio.commentary;
  const button = $('commentary');
  button.innerHTML =
    svg(
      '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0m-7 7v5m-4 0h8"/>' +
        (on ? '' : '<path d="M3 3l18 18"/>'),
    ) + '<span>Voice</span>';
  button.title = on ? 'Turn off ringside voice' : 'Turn on ringside voice';
  button.setAttribute('aria-pressed', String(!!on));
}
function toggleVoice() {
  audio.setCommentary(!audio.commentary);
  voiceIcon();
}
function soundIcon() {
  $('sound').innerHTML = svg(
    '<path d="M3 9h4l5-4v14l-5-4H3Z"/>' +
      (muted ? '<path d="m16 9 6 6m0-6-6 6"/>' : '<path d="M16 8q4 4 0 8M19 5q7 7 0 14"/>'),
  );
  $('sound').title = muted ? 'Turn on sound' : 'Mute sound';
}
const coarse = matchMedia('(pointer: coarse)');
let graphics = loadGraphics(query.get('graphics'));
let rayTracing = loadRayTracing(query.get('rt') ?? query.get('raytracing'));
let showFps = loadFps(query.get('fps'));
// Share the rules and the current pairing, never a device ID or personal
// record. Graphics settings travel only if supplied or edited this visit.
function syncLink(changed) {
  if (pendingLaunch) return;
  if (changed && changed !== 'browse') displayKeys.add(changed);
  const href = matchLink(location.href, {
    active: !!(match || run), mode, player, enemy, stage, level, human: primary(),
    finish: finishChoice, seed: run?.seed, floor,
    drill: match?.lesson?.id, repeat: match?.autoAdvance === false,
    sky: sharedSky, preview: sharedPreview, winner: match?.winner, exit: saverExit,
    graphics: displayKeys.has('graphics') ? graphics.id : undefined,
    rt: displayKeys.has('rt') ? rayTracing : undefined,
    fps: displayKeys.has('fps') ? showFps : undefined,
  }, pets, stages);
  updateAddress(href, changed === 'browse');
}
let measure = showFps ? addFrameMeter() : null;
function addFrameMeter() {
  const meter = document.createElement('div');
  meter.id = 'fps';
  meter.innerHTML = '<b>— FPS</b><span></span><span></span>';
  // Menus and transitions can hide the entire HUD. Keep the readout
  // on its own layer so it can be seen as soon as the switch is flipped.
  document.body.append(meter);
  const [rate, size, detail] = meter.children;
  const canvas = $('world');
  return frameCounter((fps) => {
    rate.textContent = (fps ?? '—') + ' FPS';
    // The canvas tracks the capped drawing buffer even on a rotated phone.
    size.textContent = canvas.width + '×' + canvas.height;
    detail.textContent = graphics.name + ' · RT ' + (rayTracing ? 'On' : 'Off');
  });
}
const layoutStyle = $('layout');
const normalCSS = layoutStyle.textContent;
let rotatedCSS, manual = false, board = viewport();
let useTouch = false,
  turnPhone = false;
function syncScreen() {
  const { width, height } = viewport();
  const view = screenMode(width, height, coarse.matches, navigator.maxTouchPoints, screen);
  if (!view.rotate) manual = false;
  const sideways = manual && view.rotate;
  if (!!board.sideways !== sideways) {
    document.documentElement.classList.toggle('sideways', sideways);
    if (sideways) rotatedCSS ??= sidewaysCSS(normalCSS);
    layoutStyle.textContent = sideways ? rotatedCSS : normalCSS;
    controls.reset();
    motions.reset();
  }
  board = sideways ? { width: height, height: width, sideways } : { width, height, sideways };
  if (sideways) {
    document.body.style.setProperty('--board-width', height + 'px');
    document.body.style.setProperty('--board-height', width + 'px');
  }
  world?.setView(board);
  document.documentElement.classList.toggle('phone', view.phone);
  document.documentElement.classList.toggle('touch', view.touch);
  if (useTouch !== view.touch) {
    useTouch = view.touch;
    hints();
    panel?.refresh?.();
  }
  const blocked = view.rotate && !sideways;
  if (turnPhone === blocked) return;
  turnPhone = blocked;
  previous = performance.now();
  motions.reset();
  controls.reset();
  if (turnPhone) {
    if (activeRound() && !watching()) pause();
    const faces = $('turn').querySelectorAll('.handset i');
    faces[0].style.cssText = photo(player);
    faces[1].style.cssText = photo(tower() ? boss : enemy);
  }
  for (const id of ['menu', 'hud', 'overlay']) $(id).inert = turnPhone;
  $('turn').hidden = !turnPhone;
  if (!turnPhone && pendingLaunch) launchLink();
}
let guideSide = 0;
const touchSeat = () => (useTouch ? controls.touchSide() : -1);
const hintSeat = () => (touchSeat() >= 0 ? touchSeat() : primary());
function layout(i = phase === 'help' || phase === 'moves' ? guideSide : primary()) {
  const seat = cpu(i) ? primary() : i;
  return seat === touchSeat() ? bindings.touch : controls.layout(seat);
}
let enhanced = false,
  crouching = false;
const groundedLow = (i = primary()) =>
  held('down', i) && !(match?.players[i].y > 0.03 || match?.players[i].vy > 0.2);
function hints() {
  const ps = controller === 'PlayStation';
  const menu = controller
    ? [
        [ps ? 'Create' : 'View', 'Mode'],
        [ps ? '○' : 'B', 'Help'],
        ['D-pad', 'Select'],
        [ps ? '△' : 'Y', 'Swap side'],
        [ps ? 'L1 R1' : 'LB RB', 'Arena'],
        [ps ? '□' : 'X', 'Random'],
        [ps ? '×' : 'A', 'Fight'],
      ]
    : [
        ['← ↑ ↓ →', 'Select'],
        ['Tab', 'Swap side'],
        ['Q E', 'Arena'],
        ['M', 'Mode'],
        ['R', 'Random'],
        ['C', 'Moves'],
        ['Enter', 'Fight'],
      ];
  menu[menu.length - 1][1] = training() ? 'Train' : tower() ? 'Climb' : saver() ? 'Start' : watching() ? 'Watch' : 'Fight';
  $('hints').innerHTML = menu
    .filter(([, action]) => !tower() || !['Swap side', 'Arena'].includes(action))
    .map(([a, b]) => `<span><kbd>${a}</kbd> ${b}</span>`)
    .join('');
  battleHints();
}
function battleHints() {
  const seat = hintSeat();
  enhanced = held('modifier', seat);
  crouching = groundedLow(seat);
  const id = seat ? enemy : player;
  const kit = moves[id];
  const ranged = enhanced ? (pets[id].id === 'micky' ? beam.label : kit.ultimate.label)
    : crouching ? elementFor(id).label : 'Range';
  const strikes = enhanced
    ? ['Flurry', 'Breaker', kit.tech.label, kit.ultimate.label]
    : crouching
      ? ['Sweep', 'Uppercut', kit.lowSkill?.label || 'Skill', kit.lowSpecial?.label || ranged]
      : ['Light', 'Heavy', 'Skill', 'Special'];
  const labels = ['Move', 'Jump', 'Duck', 'Guard', 'Enhance', ...strikes, 'Pause', ranged];
  const codes = layout();
  $('buttons').classList.toggle('enhanced', enhanced);
  $('buttons').classList.toggle('crouching', crouching && !enhanced);
  $('hud').classList.toggle('controller', touchSeat() < 0);
  $('touch').querySelector('[data-action="flip"]').hidden = !arsenal[id].flip;
  const range = $('touch').querySelector('[data-action="range"]');
  // Keep the key named in the drill visible while the other thumb holds Down.
  range.textContent = enhanced ? (pets[id].id === 'micky' ? 'Beam' : 'Super') : 'Range';
  range.setAttribute('aria-label', crouching && !enhanced ? 'Range · ' + ranged : ranged);
  range.classList.toggle('element', crouching && !enhanced);
  ['light', 'heavy', 'skill', 'special'].forEach((action, i) => {
    const button = $('touch').querySelector('[data-action="' + action + '"]');
    button.textContent = strikes[i];
    button.setAttribute('aria-label', strikes[i]);
    button.classList.toggle('long', strikes[i].length > 7);
  });
  if (watching()) {
    $('buttons').innerHTML =
      `<strong>${saver() ? 'Screensaver · ' + (bout + 1) : 'CPU vs CPU'}</strong> ${levels[level]} <span><kbd>Esc</kbd> Pause</span>`;
    return;
  }
  if (mode === 'local') {
    $('buttons').innerHTML = [0, 1]
      .map((i) => {
        const row = layout(i);
        return `<div class="versus-keys"><b>${tag(i)}</b><span>${row.slice(0, 3).join(' ')}</span>
        <span><kbd>${row.slice(5, 9).join(' ')}</kbd> Attacks</span>
        <span><kbd>${row[10]}</kbd> Range</span><span><kbd>${row[3]}</kbd> Guard</span><span><kbd>${row[4]}</kbd> Enhance</span></div>`;
      })
      .join('');
    return;
  }
  $('buttons').innerHTML = labels
    .map((name, i) => `<span><kbd>${codes[i]}</kbd> ${name}</span>`)
    .join('');
}
for (const id of order) {
  const e = document.createElement('button');
  e.className = 'tile';
  e.title = pets[id].name + ' • ' + pets[id].move;
  e.innerHTML = `<div class="cell"><div style="${photo(id)}"></div><b>${pets[id].name}</b></div><i></i>`;
  e.onclick = () => {
    if (phase === 'select') selectPet(id);
  };
  e.onpointerenter = () => sound('hover');
  $('roster').append(e);
}
function paint() {
  const final = tower(),
    second = final ? boss : enemy,
    arena = final ? home : stage;
  $('mode').innerHTML =
    `<span>Mode</span> <strong>${modeNames[mode]}</strong><span class="carat">▼</span>`;
  $('mode').setAttribute('aria-label', 'Match setup, ' + modeNames[mode]);
  $('difficulty').hidden = mode === 'local' || training();
  $('p1').textContent = cpu(0) ? tag(0) : 'Player 1';
  $('cpu').textContent = final ? 'Final • Micky' : cpu(1) ? tag(1) : 'Player 2';
  $('cpu').disabled = final;
  $('fight').querySelector('span').textContent = training() ? 'Train' : final ? 'Climb tower' : saver() ? 'Start' : watching() ? 'Watch' : 'Fight';
  $('prev').hidden = $('next').hidden = $('location').disabled = final;
  $('difficulty').innerHTML = 'CPU <strong>' + levels[level] + '</strong> <span class="carat">▼</span>';
  $('cpu').classList.toggle('on', !!target);
  $('p1').classList.toggle('on', !target);
  $('cpu').setAttribute('aria-pressed', !!target);
  $('p1').setAttribute('aria-pressed', !target);
  [...$('roster').children].forEach((tile, i) => {
    const index = order[i],
      chosen = index === player || index === second;
    tile.classList.toggle('picked', chosen);
    tile.style.setProperty('--c', index === player ? 'var(--a)' : 'var(--b)');
    tile.querySelector('i').textContent =
      index === player && player === second
        ? tag(0) + ' / ' + tag(1)
        : index === player
          ? tag(0)
          : index === second
            ? tag(1)
            : '';
    tile.classList.toggle('both', chosen && player === second);
    tile.querySelector('i').hidden = !chosen;
    tile.setAttribute('aria-label', pets[index].name);
    if (rows.length > 4 && index === side()) tile.scrollIntoView({ block: 'nearest' });
  });
  [player, second].forEach((id, i) => {
    const p = pets[id];
    let box = $('hero' + i);
    if (!box) {
      box = document.createElement('button');
      box.id = 'hero' + i;
      box.className = 'hero' + (i ? ' r' : '');
      $('heroes').append(box);
      box.onclick = () => toggle(i);
    }
    box.classList.toggle('selecting', i === target);
    box.setAttribute('aria-pressed', i === target);
    box.disabled = final && i === 1;
    const cache = id + ':' + tag(i) + ':' + mode;
    if (box.dataset.key === cache) return;
    box.dataset.key = cache;
    box.dataset.id = id;
    box.title = final && i ? 'Final opponent' : 'Select ' + tag(i);
    box.innerHTML = `<div class="portrait"><span style="${photo(id)}"></span></div>
      <div class="info">
        <div class="origin"><i>${final && i ? 'Boss' : tag(i)}</i><span>${p.origin}</span></div>
        <h2 class="${p.name.length > 8 ? 'long' : ''}">${p.name}</h2>
        <div class="signature"><small>Signature</small><b>${id === 8 ? heart : ''}${p.move}</b></div>
      </div>`;
  });
  const preview = $('location').querySelector('img');
  if (preview.dataset.index !== String(arena)) {
    preview.src = files.images['stage' + arena + '.webp'];
    preview.dataset.index = arena;
  }
  $('location').querySelector('span').textContent = stages[arena].name;
  $('location').setAttribute(
    'aria-label',
    (final ? 'Final arena, ' : 'Choose arena, ') + stages[arena].name,
  );
  $('location').dataset.stage = final ? 'Final arena' : 'Arena ' + String(arena + 1).padStart(2, '0');
  $('location').title = final ? stages[arena].subtitle : 'See all arenas';
}
function toggle(i) {
  if (tower()) return;
  target = i;
  column = null;
  sound('hover');
  paint();
}
function selectPet(id, anchor = null) {
  column = anchor;
  if (target) enemy = id;
  else player = id;
  sound('select', id);
  paint();
  syncLink('browse');
}
function changeStage(n) {
  if (tower()) return;
  stage = (stage + n + stages.length) % stages.length;
  sound('hover');
  paint();
  syncLink('browse');
}
function closeArenas() {
  $('overlay').hidden = true;
  phase = 'select';
  controls.reset();
  $('location').focus({ preventScroll: true });
}
function browseArenas() {
  if (tower() || phase !== 'select') return;
  const heading =
    '<div class="setup-title"><h2>Choose arena</h2><button aria-label="Close">×</button></div>';
  dialog(
    'arenas',
    heading,
    stages.map(({ name }, i) => [
      name,
      () => {
        changeStage(i - stage);
        closeArenas();
      },
    ]),
    stage,
  );
  const overlay = $('overlay');
  overlay.querySelector('.panel').setAttribute('role', 'dialog');
  overlay.querySelector('.panel').setAttribute('aria-label', 'Choose arena');
  overlay.querySelector('.setup-title button').onclick = closeArenas;
  overlay.querySelectorAll('.choices button').forEach((b, i) => {
    const image = new Image();
    image.src = files.images['stage' + i + '.webp'];
    image.alt = '';
    image.draggable = false;
    b.prepend(image);
    b.setAttribute('aria-pressed', i === stage);
    b.title = stages[i].subtitle;
  });
}
function chooseDifficulty() {
  if (mode === 'local' || training()) return settings();
  dialog(
    'difficulty',
    '<h2>CPU difficulty</h2><p>Higher levels guard more often and link longer combos.</p>',
    levels.map((l, i) => [
      l,
      () => {
        level = i;
        backToMenu();
      },
    ]),
    level,
  );
}
function highlight(index) {
  cursor = (index + choosing.length) % choosing.length;
  document
    .querySelectorAll('.choices button')
    .forEach((b, i) => b.classList.toggle('active', cursor === i));
}
function dialog(next, body, actions, initial = 0) {
  phase = next;
  controls.menu = true;
  controls.reset();
  choosing = actions;
  const o = $('overlay');
  o.hidden = false;
  o.className = next;
  o.innerHTML = `<section class="${next === 'result' ? 'winner' : 'panel'}">${body}<div class="choices"></div></section>`;
  const row = o.querySelector('.choices');
  for (const [label, run] of actions) {
    const e = document.createElement('button');
    e.textContent = label;
    e.onclick = () => {
      highlight(pos);
      run();
    };
    const pos = row.children.length;
    e.onpointermove = () => highlight(pos);
    row.append(e);
  }
  highlight(initial);
}
// Keep the current bracket or result intact when a temporary dialog covers it.
// Restoring the same nodes also preserves their callbacks and selection.
function keepPanel() {
  const o = $('overlay');
  const panel = o.firstElementChild,
    name = phase,
    actions = choosing,
    selected = cursor;
  return () => {
    phase = name;
    o.className = name;
    o.replaceChildren(panel);
    choosing = actions;
    controls.reset();
    highlight(selected);
  };
}
function askLeave() {
  dialog(
    'leave',
    '<small>Tournament</small><h2>Leave the tower?</h2><p>Leaving ends this climb. Completed battles still count.</p>',
    [
      ['Keep playing', keepPanel()],
      ['Leave tournament', backToMenu],
    ],
  );
}
let restoreGuidePanel = null;
let guideTab = 0;
const keyCap = (word) => `<kbd>${word}</kbd>`;
function moveList(id) {
  const p = pets[id],
    kit = moves[id];
  const [, , duck, , mod, , , skill, special, , range] = layout();
  const main = {
    label: p.kind === 'nova' ? 'Whisper Honk / Honk' : p.move,
    hint: p.hint,
    cost: p.kind === 'nova' ? '20 / 50' : 100,
  };
  const rows = [
    [[skill], kit.skill, 'Skill'],
    [[special], main, 'Special'],
    [[range], arsenal[id].range, 'Ranged'],
    [[mod, range], p.id === 'micky' && beam, 'Beam'],
    [[duck, skill], kit.lowSkill, 'Crouch skill'],
    [[duck, special], kit.element && kit.lowSpecial, 'Crouch special'],
    [[duck, range], elementFor(id), 'Element'],
    [[mod, skill], kit.tech, 'Enhanced'],
    [[mod, special], kit.ultimate, 'Ultimate'],
  ].filter(([, move]) => move);
  return `<div class="move-list${rows.length > 5 ? ' extended' : ''}">${rows
    .map(
      ([buttons, move, type]) => `
    <div class="technique">
      <div><strong>${move.label}</strong><small>${type}</small><span>${bolt}${move.cost || 'Free'}</span></div>
      <div class="chord">${buttons.map(keyCap).join(' + ')}</div>
      <p>${move.hint}</p>
    </div>`,
    )
    .join('')}</div>
    <div class="guide-tip"><b>Move types</b> Skills are free. Specials spend meter. Range fires from the ground or air. Hold Enhance with Skill for an enhanced attack or with Special for an ultimate.</div>
    ${p.trait ? `<div class="guide-tip"><b>${p.trait.name}</b> ${p.trait.description}</div>` : ''}`;
}
function combos(id) {
  const [, jump, duck, , mod, j, k, skill, special] = layout();
  const style = arsenal[id];
  const sequence = (...keys) =>
    keys.map((k) => (Array.isArray(k) ? k.map(keyCap).join(' + ') : keyCap(k))).join(' <i>›</i> ');
  const routes = [
    ['Three hits', sequence(j, j, j)],
    ['Air chase', sequence(j, j, k, jump, j, k)],
    ['Skill into special', sequence(j, skill, special)],
    ['Sweep', sequence([duck, j])],
    [style.upper, sequence([duck, k]), 0, 'Uppercut'],
    [style.air, sequence(jump, j), 0, 'Air light'],
    [style.dive, sequence(jump, k), 0, 'Dive'],
    ['Flurry', sequence([mod, j], k), 25],
    ['Armored launcher', sequence([mod, k], jump, j, k), 25],
  ];
  const combo = pets[id].combo;
  if (combo) {
    const inputs = {
      light: j,
      heavy: k,
      up: jump,
      skill,
      special,
      tech: [mod, skill],
      ultimate: [mod, special],
      lowSkill: [duck, skill],
      lowSpecial: [duck, special],
      upper: [duck, k],
    };
    routes.splice(2, 1, [combo.name, sequence(...combo.keys.map((key) => inputs[key])), combo.cost]);
  }
  if (style.flip)
    routes.splice(-2, 0, [
      'Flip',
      layout() === bindings.touch ? sequence('Flip') : sequence([mod, jump]),
    ]);
  return `<div class="routes">${routes
    .map(
      ([label, input, cost, type]) => `
      <div class="${label === combo?.name ? 'signature-route' : ''}"><strong>${label}${type ? '<small>' + type + '</small>' : ''}${cost ? '<span>' + bolt + cost + '</span>' : ''}</strong>
        <div class="chord">${input}</div></div>`,
    )
    .join('')}</div>
    <div class="guide-tip"><b>Timing</b> Press + together. Follow › as each hit lands. ${pets[id].id === 'emmy' ? 'For Sky Bounce, jump toward your rival after the second hit.' : 'Jump toward your rival after an uppercut.'}${style.flip ? ' <b>Backflip</b> Hold away as you flip to go backward.' : ''}</div>`;
}
function controlList(id) {
  const labels = [
    'Move',
    'Jump twice',
    'Duck / evade',
    'Guard',
    'Enhance',
    'Light',
    'Heavy',
    'Skill',
    'Special',
    'Pause',
    'Range',
  ];
  const keyboard = ['A D / ← →', 'W / ↑', 'S / ↓', ...bindings.keyboard.slice(3)];
  const touch = layout() === bindings.touch;
  const heading = controls.sharedKeyboard
    ? ['Action', 'P1', 'P2']
    : touch
      ? ['Action', 'Touch', 'Keyboard']
      : ['Action', 'Keyboard', 'Xbox', 'PlayStation'];
  const columns = controls.sharedKeyboard
    ? [layout(0), layout(1)]
    : touch
      ? [bindings.touch, keyboard]
      : [keyboard, bindings.Xbox, bindings.PlayStation];
  const kit = moves[id];
  const rows = [
    ...labels.map((label, i) => [label, i]),
    ['Sweep', 2, 5],
    ['Uppercut', 2, 6],
    [kit.lowSkill?.label, 2, 7],
    [elementFor(id).label, 2, 10],
    [kit.element && kit.lowSpecial ? kit.lowSpecial.label : 'Element (alt)', 2, 8],
    ['Enhanced skill', 4, 7],
    ['Ultimate', 4, 8],
    [pets[id].id === 'micky' ? beam.label : 'Ultimate (alt)', 4, 10],
    [pets[id].id === 'micky' ? 'Parry during chant · once' : null, 3],
    [training() ? null : 'Second Wind', 3, 4],
  ].filter(([label]) => label);
  const row = ([label, ...keys]) => {
    const cell = (codes) => {
      const names = keys.map((k) => (codes === keyboard && k === 2 && keys.length > 1 ? 'S' : codes[k]));
      return `<td>${names.join(' + ')}</td>`;
    };
    return `<tr><td>${label}</td>${columns.map(cell).join('')}</tr>`;
  };
  return `<table class="control-list"><thead><tr>${heading.map((h) => '<th>' + h + '</th>').join('')}</tr></thead><tbody>
    ${rows.map(row).join('')}
    </tbody></table>
    <div class="guide-tip">${training()
      ? '<b>Drills</b> Tap the title to pick a move. Use Q / E or flick the right stick left / right to switch. T / R or left / right stick clicks start a demo or reset.'
      : '<b>Second Wind</b> ' + secondWind(layout())}</div>
    <div class="guide-tip"><b>Dash</b> Double-tap a direction. <b>Parry</b> Guard just before a hit. <b>Evade</b> Time a duck to slip one strike. Low attacks still connect.</div>
    <div class="guide-tip"><b>Graphics</b> On the roster or pause menu, tap Graphics, press G or click the left stick (LS / L3). Toggle Show FPS or Ray tracing with any preset.</div>`;
}
const guidePages = [
  ['Basics', (id) => basics(id, training() ? layout(0) : layout(), mode)],
  ['Modes', () => modeGuide(mode)],
  ['Controls', controlList],
  ['Moves', moveList],
  ['Combos', combos],
  ['Motions', (id, facing) => motionGuide(id, layout(), keyCap, bolt, facing)],
];
const movesTab = guidePages.findIndex(([label]) => label === 'Moves');
function switchGuide(index) {
  const tabs = document.querySelectorAll('.guide-tabs button');
  guideTab = (index + tabs.length) % tabs.length;
  tabs.forEach((tab, i) => {
    tab.setAttribute('aria-selected', i === guideTab);
    tab.tabIndex = i === guideTab ? 0 : -1;
  });
  tabs[guideTab].focus({ preventScroll: true });
  const text = $('guide-body');
  text.setAttribute('aria-labelledby', tabs[guideTab].id);
  const fighter = phase === 'moves' ? [player, enemy][guideSide] : side();
  const facing = phase === 'moves' ? match.players[guideSide].dir : guideSide ? -1 : 1;
  text.innerHTML = guidePages[guideTab][1](fighter, facing);
  text.scrollTop = 0;
}
function closeGuide() {
  if (restoreGuidePanel) {
    const restore = restoreGuidePanel;
    restoreGuidePanel = null;
    return restore();
  }
  if (phase === 'moves') return pause();
  $('overlay').hidden = true;
  phase = 'select';
  controls.reset();
}
function help(inGame = false, tab = 0, i = inGame ? primary() : target) {
  guideSide = i;
  const id = inGame ? [player, enemy][i] : side(),
    pet = pets[id];
  const guide = $('overlay');
  phase = inGame ? 'moves' : 'help';
  controls.menu = true;
  controls.reset();
  const keys = layout();
  const padGuide = keys === bindings.PlayStation || keys === bindings.Xbox;
  const back = padGuide ? (keys === bindings.PlayStation ? '○' : 'B') : 'Esc';
  guide.hidden = false;
  guide.className = phase;
  guide.innerHTML = `<section class="guide" role="dialog" aria-modal="true" aria-label="Help for ${pet.name}" style="--c:var(${i ? '--b' : '--a'})">
    <aside>
      <div class="guide-photo" style="${photo(id)}"></div>
      <div class="guide-hero">
        <div class="tag"><i>${tag(i)}</i>${pet.style}</div>
        <h2>${pet.name}</h2>
        <div class="guide-finish">${heart}<div><small>Celebration</small><strong>${finishChoice === 'nuzzle' ? pet.finisher : finishNames[finishChoice]}</strong></div></div>
        <p>Press buttons together for <b>+</b> and in order for <b>›</b>. Motion arrows follow the way you’re facing.</p>
      </div>
    </aside>
    <div class="guide-content">
      <div class="guide-top">
        <div class="guide-tabs" role="tablist" aria-label="Help topics">${guidePages.map(([t], i) => `<button id="guide-tab-${i}" role="tab" aria-controls="guide-body">${t}</button>`).join('')}</div>
        <button class="close-guide" aria-label="Close">${svg('<path d="m5 5 14 14M5 19 19 5"/>')}</button>
      </div>
      <div id="guide-body" role="tabpanel"></div>
      <div class="guide-footer"><span>${keyCap('← →')} Tabs</span><span>${keyCap('↑ ↓')} Scroll</span><button>${keyCap(back)} ${inGame ? 'Back' : 'Close'}</button></div>
    </div>
  </section>`;
  guide.querySelectorAll('.guide-tabs button').forEach((button, i) => {
    button.onclick = () => {
      sound('hover');
      switchGuide(i);
    };
  });
  guide.querySelector('.close-guide').onclick = guide.querySelector('.guide-footer button').onclick =
    closeGuide;
  switchGuide(tab);
}
function showCredits() {
  if (phase !== 'select') return;
  controls.reset();
  phase = 'credits';
  panel = credits({
    overlay: $('overlay'),
    close() {
      panel = null;
      phase = 'select';
      $('overlay').hidden = true;
      controls.reset();
    },
  });
}
function showStats(summary = null, after = null) {
  if (!summary && after) return after();
  if (!summary && phase !== 'select') return;
  controls.menu = true;
  controls.reset();
  phase = 'stats';
  panel = statsPanel({
    overlay: $('overlay'), store: statStore(), photo, summary, again: !!after,
    close() {
      panel = null;
      controls.reset();
      $('overlay').hidden = true;
      // A finished climb can go directly into another bracket. Leave the
      // original roster selections on run until the final return to select.
      if (after) return after();
      phase = 'select';
      $(summary ? 'fight' : 'stats').focus({ preventScroll: true });
    },
  });
}
function backToMenu(reconnect = false) {
  // A failed asset load may return here before a link preview is consumed.
  // Never carry that request into a newly selected battle or lesson.
  previewFinish = previewExit = null;
  openingSky = openingTraining = sharedSky = sharedPreview = saverExit = null;
  // Practice has no win screen. Reset, Demo and changing drills all
  // belong to the same visit, so commit the human's practice once here.
  if (training() && match?.practiceStats && roundStats)
    session?.practice(roundStats, match.practiceStats);
  const summary = session?.summary;
  session = roundStats = null;
  controls.training = false;
  practiceUI.hide();
  rotation = transition = null;
  motions.reset();
  world?.rest();
  if (run) {
    enemy = run.enemy;
    stage = run.stage;
    run = null;
  }
  autoSeconds = 0;
  match = battle = null;
  between = 0;
  controls.menu = true;
  controls.reset();
  $('overlay').hidden = $('hud').hidden = $('world').hidden = true;
  $('menu').hidden = false;
  phase = 'select';
  target = tower() ? 0 : primary();
  column = null;
  audio.setMode('select');
  hints();
  paint();
  syncLink();
  if (summary) showStats(summary, reconnect ? () => settings() : null);
  else if (reconnect) settings();
}
function graphicsLabel() {
  const button = $('graphics');
  button.innerHTML = svg('<rect x="2" y="4" width="20" height="14" rx="1"/><path d="M8 21h8M12 18v3M6 14v-2m4 2V9m4 5v-4m4 4V7"/>') +
    '<span>Graphics</span><strong>' + graphics.name + '</strong>';
  button.title = `Graphics · ${graphics.name} · Ray tracing ${rayTracing ? 'on' : 'off'} · FPS ${showFps ? 'on' : 'off'} (G · LS / L3)`;
}
let closeGraphics;
function showGraphics() {
  const paused = phase === 'paused';
  if (!paused && phase !== 'select') return;
  closeGraphics = () => {
    if (paused) {
      // Keep the exact round/transition that was paused.
      pauseMenu();
      highlight(choosing.findIndex(([name]) => name.startsWith('Graphics')));
      revealChoice();
    } else {
      phase = 'select';
      $('overlay').hidden = true;
      controls.reset();
      $('graphics').focus({ preventScroll: true });
    }
  };
  const choices = presets.map((preset) => [preset.name, () => {
    graphics = preset;
    saveGraphics(preset);
    world?.setQuality(preset);
    syncLink('graphics');
    graphicsLabel();
    closeGraphics();
  }]);
  // Keep switches open so a player can change both and then pick a preset.
  const switches = [
    {
      key: 'rt', name: 'Ray tracing', hint: 'Screen-space bounce light',
      icon: '<path d="m3 5 8 13L21 4m-6 1 6-1 1 6M3 20h18"/>',
      read: () => rayTracing,
      toggle() {
        rayTracing = !rayTracing;
        saveRayTracing(rayTracing);
        world?.setRayTracing(rayTracing);
      },
    },
    {
      key: 'fps', name: 'Show FPS', hint: 'Frames per second',
      icon: '<path d="M2 18a10 10 0 1 1 20 0M12 15l5-6M5 18h14"/>',
      read: () => showFps,
      toggle() {
        showFps = !showFps;
        saveFps(showFps);
        if (showFps) measure = addFrameMeter();
        else {
          measure = null;
          $('fps').remove();
        }
      },
    },
  ];
  switches.forEach((option, i) => choices.push([option.name, () => {
    option.toggle();
    syncLink(option.key);
    graphicsLabel();
    updateSwitch(rows[presets.length + i], option.read());
  }]));
  dialog('graphics', '<div class="setup-title"><h2 id="graphics-title">Graphics</h2><button aria-label="Close">×</button></div>',
    choices, presets.indexOf(graphics));
  const panel = $('overlay').querySelector('.panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', 'graphics-title');
  const close = panel.querySelector('.setup-title button');
  close.onclick = closeGraphics;
  const rows = [...panel.querySelectorAll('.choices button')];
  rows.forEach((button, i) => {
    button.onfocus = () => highlight(i);
    const option = switches[i - presets.length];
    const hint = document.createElement('span');
    hint.textContent = presets[i]?.detail ?? option.hint;
    button.append(hint);
    if (!option) {
      button.setAttribute('aria-pressed', String(graphics === presets[i]));
      return;
    }
    hint.id = option.key + '-hint';
    button.setAttribute('role', 'switch');
    button.setAttribute('aria-label', option.name);
    button.setAttribute('aria-describedby', hint.id);
    button.insertAdjacentHTML('afterbegin', svg(option.icon));
    button.insertAdjacentHTML('beforeend', '<b aria-hidden="true"></b>');
    updateSwitch(button, option.read());
  });
  function updateSwitch(button, enabled) {
    button.setAttribute('aria-checked', String(enabled));
    button.querySelector('b').textContent = enabled ? 'On' : 'Off';
  }
  // In menus Tab swaps sides and confirm activates the highlighted row.
  // Keep Tab inside this dialog and allow native activation of Close.
  panel.onkeydown = (event) => {
    if (event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      const buttons = [close, ...rows];
      const i = buttons.indexOf(document.activeElement) + (event.shiftKey ? -1 : 1);
      buttons[(i + buttons.length) % buttons.length].focus();
    } else if (event.target === close && ['Enter', ' ', 'NumpadEnter'].includes(event.key)) {
      event.stopPropagation();
    }
  };
  revealChoice();
}
function pause() {
  if (!activeRound() && phase !== 'moves') return;
  if (phase !== 'moves') pausedPhase = phase;
  motions.reset();
  audio.setMode('pause');
  pauseMenu();
}
function pauseMenu() {
  const sequenceLabel = () => 'After drill   ' + (match.autoAdvance ? 'Auto' : 'Repeat');
  const actions = [
    [disconnected() ? 'Reconnect controller' : 'Resume', resume],
    ...(training() ? [
      ['Choose drill', chooseDrill],
      [sequenceLabel(), () => {
        match.autoAdvance = !match.autoAdvance;
        syncLink();
        $('overlay').querySelector('.choices .active').textContent = sequenceLabel();
      }],
    ] : []),
    ...(mode === 'local'
      ? [
          ['P1 help', () => help(true, 0, 0)],
          ['P2 help', () => help(true, 0, 1)],
        ]
      : [['Help', () => help(true)]]),
    ...(!watching() ? [['Controllers', () => settings(true)]] : []),
    [
      `Ringside voice  ${audio.commentary ? 'ON' : 'OFF'}`,
      () => {
        toggleVoice();
        const btn = $('overlay').querySelector('.choices .active');
        btn.textContent = `Ringside voice  ${audio.commentary ? 'ON' : 'OFF'}`;
      },
    ],
    [
      audio.musicLabel,
      () => {
        audio.nextMusic();
        $('overlay').querySelector('.choices .active').textContent = audio.musicLabel;
      },
    ],
    ['Graphics  ' + graphics.name + (rayTracing ? ' + RT' : ''), showGraphics],
    saver() && !transition ? ['Next matchup', startExit] :
      training() ? ['Reset training', () => { resume(); practice('reset'); }] : ['Restart battle', start],
    run ? ['Leave tournament', askLeave] : ['Roster', backToMenu],
  ];
  dialog('paused', `<small>${stages[stage].name} / ${modeNames[mode]}</small><h2>Paused</h2>`, actions);
}
function resume() {
  if (disconnected()) return settings(true);
  phase = pausedPhase;
  controls.menu = false;
  previous = performance.now();
  battleHints();
  $('overlay').hidden = true;
  audio.setMode(phase === 'finish' || phase === 'exit' ? 'win' : 'fight');
}
// Demos use the same match as live practice. Clear any queued command,
// held input or voice from the previous attempt before moving the pets.
const practiceUI = trainingUI($('hud'), practice);
let closeDrills;
function chooseDrill() {
  const paused = phase === 'paused';
  if (!paused) {
    pausedPhase = phase;
    audio.setMode('pause');
    motions.reset();
  }
  closeDrills = paused ? pauseMenu : resume;
  const title = `<div class="setup-title"><h2>Choose drill</h2>
    <small>${pets[player].name} · ${match.completed.size} / ${match.lessons.length} complete</small>
    <button aria-label="Close">×</button></div>`;
  dialog('drills', title, match.lessons.map((lesson, i) => [lesson.name, () => {
    resume();
    practice(i);
  }]), match.lessonIndex);
  const overlay = $('overlay');
  const picker = overlay.querySelector('.panel');
  picker.setAttribute('role', 'dialog');
  picker.setAttribute('aria-label', 'Choose drill');
  picker.querySelector('.setup-title button').onclick = closeDrills;
  drillPicker(overlay, match, layout(0));
  revealChoice();
}
function revealChoice() {
  const button = $('overlay').querySelector('.choices .active');
  button.focus({ preventScroll: true });
  button.scrollIntoView({block: 'nearest'});
}

function practice(action) {
  if (!training() || phase !== 'play' || turnPhone) return;
  audio.unlock();
  if (action === 'choose') return chooseDrill();
  if (action === 'auto') {
    match.autoAdvance = !match.autoAdvance;
    syncLink();
    return hud();
  }
  audio.cancelChant(0);
  flash('', 0);
  controls.reset();
  motions.reset();
  if (action === 'prevLesson') match.selectLesson(match.lessonIndex - 1);
  else if (action === 'nextLesson') match.selectLesson(match.lessonIndex + 1);
  else if (typeof action === 'number') match.selectLesson(action);
  else if (action === 'demo' && !match.playing) match.demo();
  else match.reset();
  syncLink();
  world.nextRound(match);
  hud();
}
function press(a, i = 0) {
  if (turnPhone) return;
  audio.unlock();
  // C goes straight to the selected fighter's kit. H starts at the rules.
  const helpTab = a === 'help' ? movesTab : 0;
  if (a === 'basics') a = 'help';
  if (a === 'graphics') return phase === 'graphics' ? closeGraphics() : showGraphics();
  if (a === 'music') {
    if (phase === 'play' || phase === 'intro') {
      audio.nextMusic();
      flash(audio.musicLabel, 1.25);
    }
    return;
  }
  if (phase === 'settings' || phase === 'credits' || phase === 'stats') return panel.press(a);
  if (phase === 'result') stopAuto();
  if (phase === 'select') {
    if (['left', 'right', 'up', 'down'].includes(a)) return navigate(a);
    if (a === 'settings') return settings();
    if (a === 'credits') return showCredits();
    if (a === 'stats') return showStats();
    if (a === 'target') toggle(1 - target);
    if (a === 'difficulty') return chooseDifficulty();
    if (a === 'stageNext' || a === 'stagePrev') changeStage(a === 'stageNext' ? 1 : -1);
    if (a === 'random') {
      const choices = order.filter((id) => id !== side());
      selectPet(choices[Math.floor(Math.random() * choices.length)]);
    }
    if (a === 'help' || a === 'back') help(false, helpTab);
    if (a === 'pause') return chooseDifficulty();
    if (a === 'confirm') launch();
  } else if (activeRound()) {
    if (training() && ['demo', 'reset', 'prevLesson', 'nextLesson'].includes(a)) return practice(a);
    if (a === 'pause' || a === 'help') {
      pause();
      if (a === 'help') help(true, helpTab, cpu(i) ? primary() : i);
      return;
    }
    if (training() && match.playing) return;
    if (!cpu(i) && (phase === 'play' || (phase === 'intro' && opening < 0.19))) {
      const cmd = motions.press(
        a === 'flip' ? 'up' : a,
        i,
        match.players[i].dir,
        performance.now() / 1000,
        held('down', i),
        a === 'flip' || held('modifier', i),
      );
      match.cmd(cmd.action, i, cmd.modifier, cmd.down);
    }
  } else if (phase === 'help' || phase === 'moves') {
    if (['back', 'pause', 'help', 'confirm'].includes(a)) return closeGuide();
    if (a === 'left' || a === 'stagePrev') switchGuide(guideTab - 1);
    if (a === 'right' || a === 'target' || a === 'stageNext') switchGuide(guideTab + 1);
    if (a === 'up' || a === 'down') $('guide-body').scrollBy(0, a === 'up' ? -100 : 100);
  } else if (phase === 'drills') {
    if (a === 'confirm') return choosing[cursor][1]();
    if (['pause', 'back', 'help'].includes(a)) return closeDrills();
    // Keep the same row when moving between columns of unequal length.
    const step = { left: -1, right: 1, stagePrev: -1, stageNext: 1 }[a];
    if (step) {
      const button = $('overlay').querySelector('.choices .active');
      const group = button.parentElement;
      const groups = [...group.parentElement.children];
      const column = groups[(groups.indexOf(group) + step + groups.length) % groups.length];
      const row = [...group.children].indexOf(button);
      const destination = column.children[Math.min(row, column.children.length - 1)];
      highlight(match.lessons.findIndex(l => l.id === destination.dataset.drill));
    } else if (a === 'up' || a === 'down') highlight(cursor + (a === 'up' ? -1 : 1));
    else return;
    revealChoice();
  } else if (phase === 'arenas') {
    // Match the active grid, including a phone turned sideways by CSS.
    const grid = $('overlay').querySelector('.choices');
    const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    if (a === 'confirm') return choosing[cursor][1]();
    if (['pause', 'back', 'help'].includes(a)) return closeArenas();
    const step = { up: -cols, down: cols, left: -1, right: 1, stageNext: 1, stagePrev: -1 }[a];
    if (step) highlight(cursor + step);
  } else if (!['finish', 'loading'].includes(phase)) {
    if (['left', 'right', 'up', 'down'].includes(a)) {
      highlight(cursor + (a === 'left' || a === 'up' ? -1 : 1));
      if (phase === 'paused' || phase === 'graphics') revealChoice();
    }
    if (a === 'confirm') return choosing[cursor]?.[1]();
    if (a === 'back' || a === 'pause' || a === 'help') {
      if (phase === 'graphics') return closeGraphics();
      if (phase === 'paused') {
        const keyboard = devices.indexOf('keyboard');
        return a === 'help' ? help(true, helpTab, keyboard >= 0 ? keyboard : primary()) : resume();
      }
      if (phase === 'leave') return choosing[0][1]();
      if (run && (phase === 'ladder' || phase === 'result')) {
        if (a === 'help') {
          restoreGuidePanel = keepPanel();
          return help(false, helpTab, 0);
        }
        if (phase === 'result' && floor === run.floors.length - 1 && battle.winner === 0)
          return backToMenu();
        return askLeave();
      }
      backToMenu();
    }
  }
}
function flash(label, time = 0.65) {
  if (lastBanner === 'Fight!') banner('');
  $('call').textContent = label;
  signal = time;
}
function event(type, p, d) {
  world.event(type, p, d);
  if (type === 'clash' || type === 'fetch') {
    sound(type, p.id, p.side, d);
    flash(type === 'clash' ? 'Beam clash!' : 'Play Fetch!', 0.78);
  } else if (type === 'rally') {
    sound('rally', p.id);
    flash(`${tag(p.side)}  Second Wind  +${d} HP`, 1);
  } else if (type === 'interrupt') {
    audio.cancelChant(p.side);
    flash('Interrupted', 0.42);
  } else if (type === 'launch') {
    sound('launch', p.id, p.side, artByName.get(d) ?? d);
  } else if (type === 'pickup') {
    sound(d.kind === 'heal' ? 'heart' : 'combo', p.id);
    flash(
      tag(p.side) +
        '  ' +
        (d.kind === 'heal'
          ? '+' + Math.ceil(d.amount) + ' HP'
          : 'Power +' + Math.round(100 * (d.amount - 1)) + '%'),
      0.92,
    );
  } else if (type === 'hit') {
    sound(d.power > 11 ? 'heavy' : 'hit', p.id);
    if (d.by.combo === 3) sound('combo', p.id);
  } else if (type === 'special') {
    const art = artByName.get(d);
    if (art) {
      sound('motion', p.id, p.side, art);
      flash(art.label, Math.max(0.65, art.stats[1]));
      return;
    }
    const shot = arsenal[p.id].range;
    const custom =
      d === shot.name
        ? shot
        : d === beam.name
          ? beam
          : Object.values(moves[p.id]).find((entry) => entry.name === d);
    const cue = d === shot.name ? 'range' : { honk: 'quiet', loud: 'loud' }[d] || d;
    audio.play(cue, p.id, p.side, custom, match.playing ? 2 : 1);
    flash(
      { honk: 'Whisper Honk', loud: 'Honk' }[d] || custom?.label || p.pet.move,
      d === beam.name ? beam.stats[1] : 0.65,
    );
  } else if (type === 'pop') {
    const { name, n } = p.move;
    sound('release', name === 'bubble' ? 221 : name === 'chorus' ? 315 + n * 61 : 487 - n * 47);
  } else if (type === 'swipe' && ['upper', 'air', 'dive'].includes(d)) {
    sound(d, p.id, p.side);
    flash(arsenal[p.id][d], 0.49);
  } else if (type === 'swipe' && (d === 'flurry' || d === 'breaker')) {
    sound(d, p.id, p.side);
    flash(d, 0.43);
  } else if (type === 'empty' && !cpu(p.side)) flash('Need ' + d + ' meter', 0.46);
  else if (type === 'evade') {
    sound('evade', p.id);
    flash('Evade!', 0.43);
  } else if (type === 'parry') {
    sound('block');
    flash(p.id === 0 ? 'Observed!' : 'Perfect guard', 0.45);
  } else if (type === 'overtime') flash('Sudden cuddle!', 0.84);
  else if (type === 'finish') {
    const [a, b] = match.players;
    // Land on opposite sides even after a crossover hit.
    a.dir = a.x <= b.x ? 1 : -1;
    b.dir = -a.dir;
    banner('');
    controls.reset();
    const number = battle.round;
    battle.record(p.side);
    session?.round(roundStats, p.side);
    markWins();
    if (battle.winner === null) {
      phase = 'between';
      between = roundBreak;
      flash('', 0);
      const notice = $('round-result');
      notice.innerHTML = `<small>Round ${number} · ${tag(p.side)}</small><strong>${p.pet.name} wins</strong><b>${battle.wins.join(' – ')}</b>`;
      notice.hidden = false;
      $('hud').classList.add('between');
      audio.finishRound(p);
      sound('roundWin');
      return;
    }
    // Commit once, at the deciding hit. The results menu can be rebuilt,
    // and leaving during the next fight must keep this one in the books.
    // Opening a friend's late floor is a real fight, but a tower clear
    // requires playing from the first floor on this device.
    session?.finish(p.side, run?.first === 0 && floor === run.floors.length - 1 && p.side === 0);
    celebrateWin(p);
  } else if (['swipe', 'jump', 'land', 'block'].includes(type)) {
    // A heavy swipe belongs to the attacker. The later hit event is
    // dispatched on the defender, who may be playing the same pet.
    sound(type, p.id, p.side, d);
  }
}
function celebrateWin(p, kind = pickFinish(finishChoice, lastFinish)) {
  phase = 'finish';
  opening = between = end = 0;
  lastFinish = match.celebration = kind;
  audio.setMode('win', p);
  sound('finish');
  $('hud').classList.add('end');
  if (saver()) {
    $('hud').classList.add('saver');
    sharedPreview = kind;
    syncLink();
  }
  flash(kind === 'nuzzle' ? p.pet.finisher : finishNames[kind], 4.25);
}
function banner(msg) {
  if (lastBanner === msg) return;
  lastBanner = msg;
  $('banner').textContent = msg;
}
function hud() {
  const seat = hintSeat();
  if (held('modifier', seat) !== enhanced || groundedLow(seat) !== crouching) battleHints();
  if (training()) practiceUI.update(match, layout(0), controls);
  const seconds = training() ? '∞' : String(Math.ceil(match.remaining)).padStart(2, '0');
  if ($('clock').textContent !== seconds) $('clock').textContent = seconds;
  match.players.forEach((p, i) => {
    const bar = $('bars').children[i];
    const health = bar.querySelector('.gauge');
    if (health.getAttribute('aria-valuenow') !== String(p.hp)) {
      health.firstElementChild.style.width = (100 * p.hp) / p.maxHp + '%';
      health.setAttribute('aria-valuenow', p.hp);
    }
    const energy = bar.querySelector('.energy div');
    const width = Math.round(p.meter * 100) / 100 + '%';
    if (energy.style.width !== width) {
      energy.style.width = width;
    }
    bar.querySelector('.energy').classList.toggle('ready', p.meter >= 99.99);
    const enhanced = held('modifier', i);
    const low = groundedLow(i) && !enhanced && (moves[p.id].lowSpecial ?? moves[p.id].element);
    let label = enhanced ? moves[p.id].ultimate.label : p.pet.move;
    if (p.traitTime > 0) label = p.traitLabel;
    else if (p.flip) label = p.flip > 0 ? 'Front flip' : 'Backflip';
    else if (p.guard) label = p.id === 8 ? 'Loaf guard' : 'Guard';
    else if (p.charge) label = p.charge >= 0.31 && p.meter >= 50 ? 'Honk' : 'Whisper Honk';
    else if (low) label = low.label;
    else if (p.duck && !enhanced) label = 'Duck';
    else if (p.purr) label = 'Purring +';
    else if (p.pet.kind === 'nova' && !enhanced)
      label = p.meter >= 50 ? 'Honk' : 'Whisper Honk';
    if (p.powerTime > 0) label = 'Power +25%  ' + Math.ceil(p.powerTime) + 's';
    const cast = p.move?.name === beam.name ? p.move : null;
    const ready = !cast && canRally(p, match.players[1 - i]);
    if (p.rallyTime > 0 && !p.powerTime) label = 'Wind +15%  ' + Math.ceil(p.rallyTime) + 's';
    if (ready) {
      const keys = layout(i);
      label =
        p.rallyCharge > 0
          ? 'Second Wind…'
          : cpu(i) || i === touchSeat()
            ? 'Second Wind'
            : 'Hold ' + keys[3] + ' + ' + keys[4];
    }
    // The meter has already been spent. Show the remaining defensive
    // option and its outcome under the correct fighter, even in a mirror.
    if (cast) {
      const guardKey = layout(i)[3];
      const charging = cast.age < cast.start;
      if (cast.deflected) label = 'Deflected!';
      else if (cast.weakened) label = 'Beam weakened';
      else if (!charging) label = 'Full power';
      else if (cast.guardWindow) label = 'Deflecting';
      else if (cast.guardUsed) label = 'Guard spent';
      else label = cpu(i) || p.guardCD || training() ? 'Charging' : guardKey + ' · Parry';
      // The same countdown as the drill strip, just above the action so
      // the player can keep watching the rival's paws on smaller screens.
      if (i === 0 && match.practiceBeam && !cast.guardUsed && !cast.weakened && match.guardBeat >= 0) {
        const cue = match.guardBeat ? guardKey + ' in ' + match.guardBeat : guardKey + '!';
        if ($('call').textContent !== cue) flash(cue, match.playing ? .65 : .34);
      }
    }
    if (i === touchSeat()) {
      const wind = $('wind');
      if (wind.hidden === ready) wind.hidden = !ready;
      if (ready) wind.style.setProperty('--charge', (100 * p.rallyCharge) / RALLY_HOLD + '%');
    }
    bar.classList.toggle('wind', ready || p.rallyTime > 0);
    bar.classList.toggle('boost', p.powerTime > 0);
    const amount = p.meter >= 99.99 ? 'Ready' : Math.floor(p.meter) + '%';
    const power = bar.querySelector('.power');
    const text =
      cast || ready || board.width < 366 || (board.width <= 550 && p.meter >= 99.99)
        ? label
        : label + '  •  ' + amount;
    if (power.textContent !== text) power.textContent = text;
    const c = $('combos').children[i];
    if (c.dataset.n != p.combo) {
      c.dataset.n = p.combo;
      c.innerHTML = p.combo > 1 ? `${p.combo} HITS<small>${p.damage} Damage</small>` : '';
    }
  });
}
function markWins() {
  for (const [i, score] of battle.wins.entries()) {
    const marks = $('bars').children[i].querySelector('.round-wins');
    marks.setAttribute('aria-label', score + ' of 2 rounds won');
    [...marks.children].forEach((mark, j) => mark.classList.toggle('won', j < score));
  }
}
function newRound() {
  const strength = run && floor < 2 ? Math.max(0, level - 1) : level;
  const next = training()
    ? new TrainingMatch(player, enemy, level, event, openingTraining?.get('drill'))
    : new Match(player, enemy, strength, event, { cpu: [cpu(0), cpu(1)] });
  roundStats = session ? trackFight(next) : null;
  if (training()) next.trackPractice();
  return next;
}
// A controller can disconnect or the tab can lose visibility while the next pair loads.
function pauseIfUnavailable() {
  if (disconnected() || (!watching() && (turnPhone || document.hidden))) pause();
}
function ready() {
  motions.reset();
  transition = null;
  between = 0;
  controls.menu = false;
  controls.reset();
  $('round-result').hidden = true;
  $('hud').className = training() ? 'training' : '';
  controls.training = training();
  if (!training()) practiceUI.hide();
  $('buttons').classList.toggle('local', mode === 'local');
  const prefix = !run
    ? ''
    : floor === run.floors.length - 1
      ? 'Final · '
      : 'Floor ' + (floor + 1) + ' · ';
  $('round').textContent = training() ? 'Training' : prefix + 'Round ' + battle.round;
  audio.decider = battle.round === 3;
  markWins();
  updateTally($('hud'), mode, battleWins(), primary());
  battleHints();
  hud();
  flash('', 0);
  banner(training() ? '' : battle.round === 3 ? 'Final round' : 'Round ' + battle.round);
  phase = training() ? 'play' : 'intro';
  opening = training() ? 0 : 1.38;
  end = -1;
  acc = 0;
  elapsed = 0;
  if (!training()) sound('ready');
  pauseIfUnavailable();
  previous = performance.now();
}
// Keep the outgoing arena on screen until its replacement has rendered.
// The drop and exit phases only advance the visuals, never the match clock.
function startExit() {
  autoSeconds = 0;
  controls.menu = false;
  controls.reset();
  motions.reset();
  $('overlay').hidden = true;
  $('hud').className = 'changing';
  $('round-result').hidden = true;
  banner('');
  flash('', 0);
  between = opening = 0;
  transition = { kind: saver() ? saverExit : nextExit(), u: 0 };
  if (saver()) {
    sharedPreview = transition.kind;
    syncLink();
  }
  phase = 'exit';
  previous = performance.now();
  audio.setMode('win');
  sound(transition.kind === 'squirrel' ? 'chase' : transition.kind);
  pauseIfUnavailable();
}
function finishExit() {
  // Other modes have already selected the next opponent and arena.
  if (saver()) {
    ({ player, enemy, stage } = rotation());
    saverExit = nextExit();
    bout++;
  }
  return start(true);
}
async function start(drop = false) {
  if (phase === 'loading') return;
  if (disconnected()) {
    if (phase === 'paused') return settings(true);
    if (run) return settings(true, () => showTower());
    return backToMenu(true);
  }
  autoSeconds = 0;
  $('overlay').className = 'loading';
  $('overlay').innerHTML =
    '<div role="status">' + stages[stage].name + '<span>Loading fighters</span></div>';
  $('overlay').hidden = drop;
  // Leave a quick changeover uninterrupted. On slower connections make it
  // clear the next pair is loading rather than leaving an empty arena.
  const reveal = drop ? setTimeout(() => { $('overlay').hidden = false; }, 900) : null;
  transition = drop ? { kind: 'drop', u: 0 } : null;
  phase = 'loading';
  controls.menu = false;
  controls.reset();
  try {
    audio.unlock();
    audio.startBattle(stage);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    world ??= new World($('world'), graphics);
    world.setRayTracing(rayTracing);
    world.setView(board);
    battle = new Battle();
    session?.start([pets[player].id, pets[enemy].id]);
    match = newRound();
    $('world').hidden = false;
    await world.start(match, stage, transition, openingSky || query.get('weather'));
    if (openingTraining?.get('repeat') === '1') match.autoAdvance = false;
    openingSky = openingTraining = sharedPreview = null;
    sharedSky = world.weather.forecast.kind;
    syncLink();
    $('bars').innerHTML = match.players
      .map(
        (p, i) =>
          `<div class="fighter"><div class="avatar" style="${photo(p.id)}"></div><div><h2><i>${tag(i)}</i>${p.pet.name}<span class="round-wins" role="img"><i></i><i></i></span></h2><div class="gauge" role="meter" aria-label="${tag(i)} health" aria-valuemin="0" aria-valuemax="${p.maxHp}"><div></div></div><div class="energy"><div></div></div><div class="power"></div></div></div>`,
      )
      .join('');
    $('hud').hidden = false;
    $('menu').hidden = $('overlay').hidden = true;
    if (drop) {
      $('hud').classList.remove('dark-exit');
      phase = 'drop';
      end = -1;
      opening = between = 0;
      previous = performance.now();
      sound('drop');
      pauseIfUnavailable();
    } else if (previewFinish) {
      // Preview is a one-shot screensaver intro. It never records a phantom
      // round, modifies a score or makes the normal game clock advance.
      $('hud').className = '';
      $('round-result').hidden = true;
      controls.menu = false;
      controls.reset();
      banner('');
      match.winner = query.get('winner') === '2' ? 1 : 0;
      celebrateWin(match.players[match.winner], previewFinish);
      previewFinish = null;
      previous = performance.now();
    } else if (previewExit) {
      previewExit = null;
      end = -1;
      startExit();
    } else ready();
  } catch (err) {
    console.error(err);
    world?.rest();
    const advice = files.modelURLs && !/webgl/i.test(err?.message)
      ? 'Check your connection and retry loading the fighters.'
      : 'Try a lower graphics setting or a browser with WebGL 2.';
    dialog('error', '<h2>Couldn’t open the arena</h2><p>' + advice + '</p>',
      [['Retry', () => start(drop)], ['Back to roster', backToMenu]]);
  } finally {
    clearTimeout(reveal);
  }
}

// Recreate the roles with the recipient's available controllers.
function restoreSeats(kind) {
  mode = kind;
  const reverse = mode === 'solo' && query.get('human') === '2';
  if (watching() || mode === 'local' || reverse) {
    assigned = true;
    devices = seatPresets(mode, devices, controls.options());
    if (reverse) devices.reverse();
    controls.assign(...devices);
  }
  target = primary();
}
// Resolve direct links once, after a portrait phone leaves the turn screen.
function launchLink() {
  if (!pendingLaunch || turnPhone) return;
  pendingLaunch = false;
  restoreSeats(preset.mode);
  hints();
  paint();
  launch(query);
}
function launch(link) {
  if (disconnected()) return settings();
  session = newSession();
  nextExit = exitSequence(mode, previewExit ?? link?.get('exit'));
  saverExit = saver() ? nextExit() : null;
  rotation = saver() ? screensaver(pets, stages, player, enemy, stage) : null;
  bout = 0;
  if (!tower()) return start();
  const ladder = towerLink(pets, stages, player, link);
  floor = ladder.floor;
  run = { floors: ladder.floors, seed: ladder.seed, first: floor, stage, enemy };
  showTower();
}
function showTower(advancing = false) {
  const current = run.floors[floor];
  enemy = current.enemy;
  stage = current.stage;
  sharedSky = openingSky;
  syncLink();
  const final = floor === run.floors.length - 1;
  const list = run.floors
    .map(
      (entry, i) => `<div class="floor ${i < floor ? 'cleared' : i === floor ? 'active' : ''}">
    <b>${i < run.first ? '–' : i < floor ? '✓' : String(i + 1).padStart(2, '0')}</b>
    <div class="face" style="${photo(entry.enemy)}"></div>
    <span>${pets[entry.enemy].name}</span>
    <em>${stages[entry.stage].name}</em>
  </div>`,
    )
    .reverse()
    .join('');
  dialog(
    'ladder',
    `<small>${pets[player].name} / Tournament</small>
    <h2>${final ? 'Final fight' : 'Floor ' + (floor + 1) + ' of ' + run.floors.length}</h2>
    <div class="ladder-list">${list}</div>`,
    [
      ['Fight ' + pets[enemy].name, advancing ? startExit : start],
      ['Leave tournament', askLeave],
    ],
  );
}
function nextArena() {
  const choices = order.filter((id) => id !== enemy && id !== player);
  const rival = choices[Math.floor(Math.random() * choices.length)];
  if (primary() === 1) player = rival;
  else enemy = rival;
  if (watching()) {
    const available = order.filter((id) => id !== enemy && id !== player);
    player = available[Math.floor(Math.random() * available.length)];
  }
  stage = (stage + 1) % stages.length;
  // Once Next Rival is committed, a graphics change during the exit
  // must not attach the outgoing forecast to the incoming arena.
  sharedSky = null;
  syncLink();
  startExit();
}
function stopAuto() {
  if (!autoSeconds) return;
  autoSeconds = 0;
  const line = $('auto-next');
  if (line) line.textContent = watching() ? 'Auto-play paused' : 'Choose when ready';
}
function result() {
  const w = match.players[match.winner],
    win = !w.side;
  sound('victory', w.id);
  $('call').textContent = '';
  let actions,
    heading = tag(w.side) + ' / ' + stages[stage].name + ' / Best combo ' + match.bestBySide[w.side];
  let victory = `${w.pet.name} <em>wins!</em>`;
  if (run) {
    const final = floor === run.floors.length - 1;
    heading =
      'Tournament / ' + (final ? 'Final fight' : 'Floor ' + (floor + 1)) + ' / ' + stages[stage].name;
    if (!win)
      actions = [
        ['Retry floor', start],
        ['Leave tournament', askLeave],
      ];
    else if (final) {
      victory = `${w.pet.name} <em>${run.first ? 'wins the final!' : 'takes the tower!'}</em>`;
      actions = [
        ['Fighter select', backToMenu],
        [
          'Climb again',
          () => {
            showStats(session.summary, () => {
              session = newSession();
              run.first = floor = 0;
              showTower();
            });
          },
        ],
      ];
    } else {
      actions = [
        [
          'Next floor',
          () => {
            floor++;
            showTower(true);
          },
        ],
        ['Leave tournament', askLeave],
      ];
    }
  } else {
    const menu = resultMenu(mode, w.side, primary(), {
      next: mode === 'local' ? () => {
        stage = (stage + 1) % stages.length;
        start();
      } : nextArena,
      rematch: start,
      roster: backToMenu,
    });
    actions = menu.actions;
    autoSeconds = menu.seconds;
    if (watching()) heading = tag(w.side) + ' / ' + stages[stage].name;
    if (autoSeconds)
      heading += ` / <span id="auto-next">${actions[0][0]} in ${autoSeconds}s</span>`;
  }
  const score = battle.wins[w.side] + '–' + battle.wins[1 - w.side];
  dialog(
    'result',
    `<section><small>${score} / ${heading}</small><h2>${victory}</h2>${tallyMarkup(mode, battleWins(), primary())}</section>`,
    actions,
  );
  if (autoSeconds) {
    const row = $('overlay').querySelector('.choices');
    row.addEventListener('pointermove', stopAuto, { once: true });
    if (!watching() && disconnected()) stopAuto();
  }
}
function advance(dt) {
  if (signal > 0 && (signal -= dt) <= 0) $('call').textContent = '';
  if (phase === 'intro') {
    opening -= dt;
    if (opening <= 0) {
      phase = 'play';
      banner('Fight!');
      sound('go');
    }
  } else if (phase === 'play') {
    elapsed += dt;
    if (elapsed > 0.42) banner('');
    // Rendering can slow down or run at 120 Hz. Accumulate real seconds
    // here so physics and combo windows still advance by fixed-size ticks.
    acc += dt;
    const now = performance.now();
    while (acc >= STEP && phase === 'play') {
      // Sample both seats at the same tick boundary during slow frames.
      const tick = now - (acc - STEP) * 1000;
      const drill = training() && match.lesson;
      const demo = training() && match.playing;
      match.step(controls.state(0, tick), STEP, controls.state(1, tick));
      if ((demo && !match.playing) || (drill && drill !== match.lesson)) {
        if (drill !== match.lesson) syncLink();
        flash('', 0);
        controls.reset();
        motions.reset();
        world.nextRound(match);
      }
      acc -= STEP;
    }
    hud();
  } else if (phase === 'between') {
    between -= dt;
    if (between <= 0) {
      // The fighters and arena stay loaded. Only gameplay state starts over.
      const best = match.bestBySide;
      match = newRound();
      match.bestBySide = best;
      world.nextRound(match);
      ready();
    }
  } else if (phase === 'finish') {
    const before = end;
    end += dt;
    const wi = match.winner ? enemy : player;
    for (const [at, cue] of finishCues[match.celebration]) {
      if (before < at && end >= at) sound(cue, wi);
    }
    if (match.celebration === 'nuzzle' && wi === 8 && before < 1.05 && end >= 1.05) sound('purr', wi);
    // The purr and the snore belong to the cuddle. Other endings stay awake.
    if (match.celebration === 'nuzzle' && before < 3.35 && end >= 3.35) sound('snore');
    if (saver() && end >= 3.8) startExit();
    else if (end >= 5.16) result();
  } else if (phase === 'exit' || phase === 'drop') {
    transition.u = Math.min(1, transition.u + dt / (phase === 'exit' ? 4.4 : 1.45));
    // Let the last glint disappear into a completely black frame.
    if (phase === 'exit' && transition.u > .84 && ['blackhole', 'hole'].includes(transition.kind)) {
      $('hud').classList.add('dark-exit');
    }
    if (transition.u >= 1) {
      if (phase === 'exit') return finishExit();
      ready();
    }
  } else if (phase === 'result') {
    end += dt;
    // Use visible result time, excluding the celebration and hidden tabs.
    // Input is polled before advance(), so a last-frame press wins.
    if (autoSeconds > 0) {
      const prior = Math.ceil(autoSeconds);
      autoSeconds = Math.max(0, autoSeconds - dt);
      if (!autoSeconds) return choosing[0][1]();
      if (Math.ceil(autoSeconds) !== prior)
        $('auto-next').textContent = choosing[0][0] + ' in ' + Math.ceil(autoSeconds) + 's';
    }
  }
  world.render(
    dt,
    Math.max(0, opening),
    end,
    audio.answerPhase(),
    between > 0 ? roundBreak - between : -1,
    transition,
    audio.mouthLevels(),
  );
  audio.weather(world.weather?.state);
}
function frame(now) {
  const dt = Math.min(0.25, Math.max(0, (now - previous) * 0.001));
  previous = now;
  controls.poll();
  const visible = !turnPhone && !document.hidden;
  if (visible && (activeRound() || phase === 'finish' || phase === 'result')) advance(dt);
  measure?.(document.hidden ? null : now);
  requestAnimationFrame(frame);
}
$('p1').onclick = () => toggle(0);
$('cpu').onclick = () => toggle(1);
$('prev').onclick = () => changeStage(-1);
$('next').onclick = () => changeStage(1);
$('location').onclick = browseArenas;
graphicsLabel();
$('graphics').onclick = showGraphics;
$('help').onclick = () => help();
$('credits').onclick = showCredits;
$('stats').onclick = () => showStats();
// A reset in another window also clears the running tally and any open
// recap here. The current battle is still allowed to finish normally.
window.addEventListener('storage', e => {
  if (!records?.persistent || (e.key !== statKey && e.key !== null) || e.newValue !== null) return;
  if (session) session.summary = null;
  if (phase === 'stats') panel.forget(true);
  if (session && !training()) {
    updateTally($('hud'), mode, battleWins(), primary());
    $('overlay').querySelector('.winner .battle-tally')?.remove();
  }
});
$('fight').onclick = () => launch();
$('mode').onclick = () => settings();
$('difficulty').onclick = chooseDifficulty;
$('pause').onclick = pause;
// A tap anywhere on the victory screen buys time to choose. Listening
// once on the shared overlay avoids accumulating listeners across wins.
$('overlay').addEventListener('pointerdown', stopAuto);
$('commentary').onclick = toggleVoice;
voiceIcon();
$('sound').onclick = () => {
  muted = !muted;
  audio.setMuted(muted);
  soundIcon();
};
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    $('full').hidden = true;
  }
};
$('full').innerHTML = svg('<path d="M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6"/>');
if (!document.fullscreenEnabled) $('full').hidden = true;
for (const side of [
  [
    ['guard', 'Guard'],
    ['modifier', 'Shift'],
    ['flip', 'Flip'],
    ['left', '←'],
    ['down', '↓'],
    ['right', '→'],
  ],
  [
    ['up', '↑'],
    ['range', 'Range'],
    ['skill', 'Skill'],
    ['special', 'Special'],
    ['light', 'Light'],
    ['heavy', 'Heavy'],
  ],
]) {
  const group = document.createElement('div');
  $('touch').append(group);
  for (const [a, label] of side) {
    const button = document.createElement('button');
    group.append(button);
    button.textContent = label;
    button.dataset.action = a;
    button.setAttribute(
      'aria-label',
      {
        up: 'Jump',
        down: 'Duck',
        modifier: 'Enhance',
        left: 'Move left',
        right: 'Move right',
        flip: 'Flip',
        guard: 'Guard',
      }[a] ?? a,
    );
  }
}
// One thumb can hold Second Wind while the other finishes a movement.
const wind = document.createElement('button');
wind.id = 'wind';
wind.dataset.action = 'rally';
wind.hidden = true;
wind.textContent = 'Hold · Second Wind';
$('touch').append(wind);
controls.attachTouch($('touch'));
preventPlayZoom();
$('turn').querySelector('.brand').append($('menu').querySelector('.logo').cloneNode(true));
coarse.addEventListener('change', syncScreen);
$('rotate-play').onclick = () => {
  manual = true;
  syncScreen();
};
watchViewport(syncScreen);
// The first animation frame normally discovers gamepads. A direct link
// assigns seats earlier, so include any pads the browser already exposes.
controls.poll();
if (!preset.mode && setupMode(query)) restoreSeats(setupMode(query));
syncScreen();
window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
window.addEventListener('blur', () => {
  if (phase === 'result' && !watching()) stopAuto();
  if (activeRound() && !watching()) pause();
});
document.addEventListener('visibilitychange', () => {
  previous = performance.now();
  // A background tab may receive no frames at all until it returns.
  measure?.(null);
  if (document.hidden && activeRound() && !watching()) pause();
});
hints();
soundIcon();
paint();
launchLink();
requestAnimationFrame(frame);
