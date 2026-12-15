import { pets } from './pets.js';
import { stages } from './arenas.js';
import { Controls } from './controls.js';
import { Match, STEP } from './combat.js';
import { moves } from './moves.js';
import { World } from './world.js';
import { Soundtrack } from './audio.js';
const $ = (id) => document.getElementById(id);
const svg = (path) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
const keys = svg(
  '<rect x="1" y="5" width="22" height="14" rx="2"/><path d="M5 9h.2M9 9h.2M13 9h.2M17 9h.2M6 12h.2M10 12h.2M14 12h.2M18 12h.2M8 15.5h8"/>',
);
const pad = svg(
  '<path d="M6 6h12c3 0 6 12 3 13-2 1-4-4-6-4H9c-2 0-4 5-6 4C0 18 3 6 6 6ZM6 10h4m-2-2v4m7-1h.2M18 9h.2"/>',
);
const bolt = svg('<path fill="currentColor" stroke="none" d="M14 0 2 14h8L7 24 22 9h-9l5-9z"/>');
const heart = svg('<path d="M12 21C-10 7 7-2 12 7 17-2 34 7 12 21Z" fill="currentColor"/>');
const levels = ['Easy', 'Normal', 'Hard'];
let world,
  match,
  phase = 'select',
  player = 8,
  enemy = 3,
  target = 0,
  level = 1,
  stage = 4,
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
const down = new Set(),
  held = (k) => down.has(k) || controls.held(k),
  audio = new Soundtrack();
const sound = (id, n = 0) => audio.play(id, n);
const controls = new Controls(press, (label) => {
  const was = controller;
  controller = label;
  hints();
  if (phase === 'moves' || phase === 'help') help(phase === 'moves', guideTab);
  if (was && !label && phase === 'play') pause();
});
const order = [0, 1, 2, 3, 8, 4, 5, 6, 7, ...pets.slice(9).map((_, i) => i + 9)];
const side = () => (target ? enemy : player);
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
const cols = pets.length > 9 ? 4 : 3;
if (cols === 4) {
  $('roster').classList.add('expanded');
  $('roster').style.setProperty('--rows', Math.ceil(pets.length / cols));
}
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
const bindings = {
  keyboard: ['A D', 'W', 'S', 'Space', 'Shift', 'J', 'K', 'I', 'L', 'Esc'],
  Xbox: ['Stick', 'A', '↓', 'LB', 'LT', 'X', 'Y', 'RB', 'B', 'Menu'],
  PlayStation: ['Stick', '×', '↓', 'L1', 'L2', '□', '△', 'R1', '○', 'Options'],
  touch: ['← →', '↑', '↓', 'Guard', 'Shift', 'Light', 'Heavy', 'Skill', 'Special', 'Ⅱ'],
};
const layout = () =>
  controller
    ? bindings[controller] || bindings.Xbox
    : coarse.matches
      ? bindings.touch
      : bindings.keyboard;
let enhanced = false;
function hints() {
  const ps = controller === 'PlayStation';
  $('help').innerHTML = (controller ? pad : keys) + '<span>Controls</span>';
  $('help').setAttribute('aria-label', 'Moves and controls');
  const menu = controller
    ? [
        [controller, 'Connected'],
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
        ['R', 'Random'],
        ['C', 'Controls'],
        ['Enter', 'Fight'],
      ];
  $('hints').innerHTML = menu.map(([a, b]) => `<span><kbd>${a}</kbd> ${b}</span>`).join('');
  battleHints();
}
function battleHints() {
  enhanced = held('modifier');
  const kit = moves[player];
  const labels = [
    'Move',
    'Jump',
    'Duck',
    'Guard',
    'Enhance',
    ...(enhanced
      ? ['Flurry', 'Breaker', kit.tech.label, kit.ultimate.label]
      : ['Light', 'Heavy', 'Skill', 'Special']),
    'Pause',
  ];
  const codes = layout();
  $('buttons').classList.toggle('enhanced', enhanced);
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
  $('difficulty').innerHTML = 'CPU <strong>' + levels[level] + '</strong> <span class="carat">▼</span>';
  $('cpu').classList.toggle('on', !!target);
  $('p1').classList.toggle('on', !target);
  $('cpu').setAttribute('aria-pressed', !!target);
  $('p1').setAttribute('aria-pressed', !target);
  [...$('roster').children].forEach((tile, i) => {
    const index = order[i],
      chosen = index === player || index === enemy;
    tile.classList.toggle('picked', chosen);
    tile.style.setProperty('--c', index === player ? 'var(--a)' : 'var(--b)');
    tile.querySelector('i').textContent = index === player ? 'P1' : index === enemy ? 'CPU' : '';
    tile.querySelector('i').hidden = !chosen;
    tile.setAttribute('aria-label', pets[index].name);
    if (cols === 4 && index === side()) tile.scrollIntoView({ block: 'nearest' });
  });
  [player, enemy].forEach((id, i) => {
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
    if (box.dataset.id == id) return;
    box.dataset.id = id;
    box.title = i ? 'Select CPU opponent' : 'Select player one';
    box.innerHTML = `<div class="portrait"><span style="${photo(id)}"></span></div>
      <div class="info">
        <div class="origin"><i>${i ? 'CPU' : 'P1'}</i><span>${p.origin}</span></div>
        <h2 class="${p.name.length > 8 ? 'long' : ''}">${p.name}</h2>
        <div class="signature"><small>Signature</small><b>${id === 8 ? heart : ''}${p.move}</b></div>
      </div>`;
  });
  $('arena').style.backgroundImage = 'url(' + files.images['stage' + stage + '.webp'] + ')';
  $('location').textContent = stages[stage].name;
  $('location').dataset.stage = 'Arena ' + String(stage + 1).padStart(2, '0');
  $('location').title = stages[stage].subtitle;
}
function toggle(i) {
  target = i;
  sound('hover');
  paint();
}
function selectPet(id) {
  if (id === (target ? player : enemy)) {
    [player, enemy] = [enemy, player];
  } else if (target) enemy = id;
  else player = id;
  sound('select', id);
  paint();
}
function changeStage(n) {
  stage = (stage + n + stages.length) % stages.length;
  sound('hover');
  paint();
}
function chooseDifficulty() {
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
  down.clear();
  choosing = actions;
  const o = $('overlay');
  o.hidden = false;
  o.className = next;
  o.innerHTML = `<section class="${next === 'result' ? 'winner' : 'panel'}">${body}<div class="choices"></div></section>`;
  const row = o.querySelector('.choices');
  for (const [label, run] of actions) {
    const e = document.createElement('button');
    e.textContent = label;
    e.onclick = run;
    const pos = row.children.length;
    e.onpointerenter = () => highlight(pos);
    row.append(e);
  }
  highlight(initial);
}
let guideTab = 0;
const keyCap = (word) => `<kbd>${word}</kbd>`;
function moveList(id) {
  const p = pets[id],
    kit = moves[id];
  const [, , , , mod, , , skill, special] = layout();
  const main = {
    label: p.kind === 'nova' ? 'Tiny Honk / Mega Honk' : p.move,
    hint: p.hint,
    cost: p.kind === 'nova' ? '20 / 50' : 100,
  };
  const rows = [
    [[skill], kit.skill],
    [[special], main],
    [[mod, skill], kit.tech],
    [[mod, special], kit.ultimate],
  ];
  return `<div class="move-list">${rows
    .map(
      ([buttons, move]) => `
    <div class="technique">
      <div><strong>${move.label}</strong><span>${bolt}${move.cost || 'Free'}</span></div>
      <div class="chord">${buttons.map(keyCap).join(' + ')}</div>
      <p>${move.hint}</p>
    </div>`,
    )
    .join('')}</div>
    ${p.trait ? `<div class="guide-tip"><b>${p.trait.name}</b> ${p.trait.description}</div>` : ''}`;
}
function combos(id) {
  const [, jump, duck, , mod, j, k, skill, special] = layout();
  const sequence = (...keys) =>
    keys.map((k) => (Array.isArray(k) ? k.map(keyCap).join(' + ') : keyCap(k))).join(' <i>›</i> ');
  const routes = [
    ['Three hits', sequence(j, j, j)],
    ['Air chase', sequence(j, j, k, jump, j, k)],
    ['Skill into special', sequence(j, skill, special)],
    ['Sweep', sequence([duck, j])],
    ['Rising strike', sequence([duck, k])],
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
      upper: [duck, k],
    };
    routes.splice(2, 1, [combo.name, sequence(...combo.keys.map((key) => inputs[key])), combo.cost]);
  }
  if (pets[id].id === 'emmy') routes.splice(2, 0, ['Flip', sequence([mod, jump])]);
  return `<div class="routes">${routes
    .map(
      ([label, input, cost]) => `
      <div class="${label === combo?.name ? 'signature-route' : ''}"><strong>${label}${cost ? '<span>' + bolt + cost + '</span>' : ''}</strong>
        <div class="chord">${input}</div></div>`,
    )
    .join('')}</div>
    <div class="guide-tip">${pets[id].id === 'emmy' ? '<b>Backflip</b> Hold away to flip backward. For Sky Bounce, jump toward your rival after the second hit.' : '<b>Timing</b> Press the next key as the last hit of each move lands. Hold toward your rival to chase a launch.'}</div>`;
}
function controlList() {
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
  ];
  const keyboard = ['A D / ← →', 'W / ↑', 'S / ↓', ...bindings.keyboard.slice(3)];
  const heading = coarse.matches
    ? ['Action', 'Touch', 'Keyboard']
    : ['Action', 'Keyboard', 'Xbox', 'PlayStation'];
  const columns = coarse.matches
    ? [bindings.touch, keyboard]
    : [keyboard, bindings.Xbox, bindings.PlayStation];
  return `<table class="control-list"><thead><tr>${heading.map((h) => '<th>' + h + '</th>').join('')}</tr></thead><tbody>
    ${labels.map((label, i) => `<tr><td>${label}</td>${columns.map((layout) => '<td>' + layout[i] + '</td>').join('')}</tr>`).join('')}
    </tbody></table><div class="guide-tip"><b>Dash</b> Double-tap a direction. <b>Parry</b> Guard just before a hit. <b>Evade</b> Time a duck to slip one strike. Low attacks still connect.</div>`;
}
function switchGuide(index) {
  guideTab = (index + 3) % 3;
  const tabs = document.querySelectorAll('.guide-tabs button');
  tabs.forEach((tab, i) => tab.setAttribute('aria-selected', i === guideTab));
  const text = $('guide-body');
  text.innerHTML = [moveList, combos, controlList][guideTab](phase === 'moves' ? player : side());
  text.scrollTop = 0;
}
function closeGuide() {
  if (phase === 'moves') return pause();
  $('overlay').hidden = true;
  phase = 'select';
  controls.reset();
}
function help(inGame = false, tab = 0) {
  const id = inGame ? player : side(),
    pet = pets[id];
  const cpu = !inGame && target;
  const guide = $('overlay');
  phase = inGame ? 'moves' : 'help';
  controls.menu = true;
  down.clear();
  guide.hidden = false;
  guide.className = phase;
  guide.innerHTML = `<section class="guide" role="dialog" aria-label="${pet.name} moves and controls" style="--c:var(${cpu ? '--b' : '--a'})">
    <aside>
      <div class="guide-photo" style="${photo(id)}"></div>
      <div class="guide-hero">
        <div class="tag"><i>${cpu ? 'CPU' : 'P1'}</i>${pet.style}</div>
        <h2>${pet.name}</h2>
        <div class="guide-finish">${heart}<div><small>Finisher</small><strong>${pet.finisher}</strong></div></div>
        <p>Win by points or empty their health bar. Each gold segment is worth 25 points of meter.</p>
      </div>
    </aside>
    <div class="guide-content">
      <div class="guide-top">
        <div class="guide-tabs" role="tablist">${['Moves', 'Combos', 'Controls'].map((t) => `<button role="tab" aria-controls="guide-body">${t}</button>`).join('')}</div>
        <button class="close-guide" aria-label="Close">${svg('<path d="m5 5 14 14M5 19 19 5"/>')}</button>
      </div>
      <div id="guide-body" role="tabpanel"></div>
      <div class="guide-footer"><span>${keyCap(controller ? 'D-pad' : '← →')} Switch tab</span><button>${keyCap(controller ? (controller === 'PlayStation' ? '○' : 'B') : 'Esc')} ${inGame ? 'Back' : 'Close'}</button></div>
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
function backToMenu() {
  world?.clear();
  match = null;
  controls.menu = true;
  controls.reset();
  down.clear();
  $('overlay').hidden = $('hud').hidden = $('world').hidden = true;
  $('menu').hidden = false;
  phase = 'select';
  target = 0;
  audio.setMode('select');
  paint();
}
function pause() {
  if (!['play', 'intro', 'moves'].includes(phase)) return;
  audio.setMode('pause');
  dialog('paused', `<small>${stages[stage].name}</small><h2>Paused</h2>`, [
    ['Resume', resume],
    ['Controls', () => help(true)],
    [
      `Ringside voice  ${audio.commentary ? 'ON' : 'OFF'}`,
      () => {
        toggleVoice();
        const btn = $('overlay').querySelector('.choices button:nth-child(3)');
        btn.textContent = `Ringside voice  ${audio.commentary ? 'ON' : 'OFF'}`;
      },
    ],
    ['Restart', start],
    ['Roster', backToMenu],
  ]);
}
function resume() {
  phase = opening > 0 ? 'intro' : 'play';
  controls.menu = false;
  previous = performance.now();
  $('overlay').hidden = true;
  audio.setMode('fight');
}
function press(a) {
  audio.unlock();
  if (phase === 'select') {
    let n = order.indexOf(side());
    const stride = { left: -1, right: 1, up: -cols, down: cols }[a];
    if (stride) return selectPet(order[(n + stride + order.length) % order.length]);
    if (a === 'target') toggle(1 - target);
    if (a === 'difficulty') chooseDifficulty();
    if (a === 'stageNext' || a === 'stagePrev') changeStage(a === 'stageNext' ? 1 : -1);
    if (a === 'random') {
      const choices = order.filter((id) => ![enemy, player].includes(id));
      selectPet(choices[Math.floor(Math.random() * choices.length)]);
    }
    if (a === 'help' || a === 'back') help();
    if (a === 'pause') chooseDifficulty();
    if (a === 'confirm') start();
  } else if (phase === 'play' || phase === 'intro') {
    if (a === 'pause' || a === 'help') {
      pause();
      if (a === 'help') help(true);
      return;
    }
    if (phase === 'play' || opening < 0.19) match.cmd(a, 0, held('modifier'), held('down'));
  } else if (phase === 'help' || phase === 'moves') {
    if (['back', 'pause', 'help', 'confirm'].includes(a)) return closeGuide();
    if (a === 'left' || a === 'stagePrev') switchGuide(guideTab - 1);
    if (a === 'right' || a === 'target' || a === 'stageNext') switchGuide(guideTab + 1);
    if (a === 'up' || a === 'down') $('guide-body').scrollBy(0, a === 'up' ? -100 : 100);
  } else if (!['finish', 'loading'].includes(phase)) {
    if (a === 'left' || a === 'up') highlight(cursor - 1);
    if (a === 'right' || a === 'down') highlight(cursor + 1);
    if (a === 'confirm') choosing[cursor]?.[1]();
    if (a === 'back' || a === 'pause' || a === 'help') {
      if (phase === 'paused') resume();
      else backToMenu();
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
  if (type === 'hit') {
    sound(d.power > 11 ? 'heavy' : 'hit', p.id);
    if (d.by.combo === 3) sound('combo', p.id);
  } else if (type === 'special') {
    sound({ honk: 'quiet', loud: 'loud' }[d] || d, p.id);
    const custom = Object.values(moves[p.id]).find((entry) => entry.name === d);
    flash({ honk: 'Tiny Honk', loud: 'Mega Honk' }[d] || custom?.label || p.pet.move);
  } else if (type === 'pop') {
    const { name, n } = p.move;
    sound('release', name === 'bubble' ? 221 : name === 'chorus' ? 315 + n * 61 : 487 - n * 47);
  } else if (type === 'swipe' && (d === 'flurry' || d === 'breaker')) {
    sound(d, p.id);
    flash(d, 0.43);
  } else if (type === 'empty' && !p.side) flash('Need ' + d + ' meter', 0.46);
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
    phase = 'finish';
    end = 0;
    down.clear();
    controls.reset();
    audio.setMode('win');
    sound('finish');
    $('hud').classList.add('end');
    flash(p.pet.finisher, 4.25);
  } else if (['swipe', 'jump', 'land', 'block'].includes(type)) sound(type, p.id);
}
function banner(msg) {
  if (lastBanner === msg) return;
  lastBanner = msg;
  $('banner').textContent = msg;
}
function hud() {
  if (held('modifier') !== enhanced) battleHints();
  $('clock').textContent = String(Math.ceil(match.remaining)).padStart(2, '0');
  match.players.forEach((p, i) => {
    const bar = $('bars').children[i];
    bar.querySelector('.gauge div').style.width = p.hp + '%';
    bar.querySelector('.energy div').style.width = p.meter + '%';
    bar.querySelector('.energy').classList.toggle('ready', p.meter >= 99.99);
    let label = !i && enhanced ? moves[p.id].ultimate.label : p.pet.move;
    if (p.traitTime > 0) label = p.traitLabel;
    else if (p.flip) label = p.flip > 0 ? 'Front flip' : 'Backflip';
    else if (p.guard) label = p.id === 8 ? 'Loaf guard' : 'Guard';
    else if (p.duck) label = 'Duck';
    else if (p.charge) label = p.charge >= 0.31 && p.meter >= 50 ? 'Mega Honk' : 'Tiny Honk';
    else if (p.purr) label = 'Purring +';
    else if (p.pet.kind === 'nova' && (i || !enhanced) && p.meter < 100)
      label = p.meter >= 50 ? 'Mega Honk' : 'Tiny Honk';
    const amount = p.meter >= 99.99 ? 'Ready' : Math.floor(p.meter) + '%';
    const power = bar.querySelector('.power');
    const text =
      innerWidth < 366 || (innerWidth <= 550 && p.meter >= 99.99) ? label : label + '  •  ' + amount;
    if (power.textContent !== text) power.textContent = text;
    const c = $('combos').children[i];
    if (c.dataset.n != p.combo) {
      c.dataset.n = p.combo;
      c.innerHTML = p.combo > 1 ? `${p.combo} HITS<small>${p.damage} Damage</small>` : '';
    }
  });
}
async function start() {
  if (phase === 'loading') return;
  $('overlay').className = 'loading';
  $('overlay').textContent = stages[stage].name;
  $('overlay').hidden = false;
  phase = 'loading';
  controls.menu = false;
  controls.reset();
  down.clear();
  audio.unlock();
  audio.setMode('fight');
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  try {
    world ??= new World($('world'));
    match = new Match(player, enemy, level, event);
    $('world').hidden = false;
    await world.start(match, stage);
    $('bars').innerHTML = match.players
      .map(
        (p, i) =>
          `<div class="fighter"><div class="avatar" style="${photo(p.id)}"></div><div><h2><i>${i ? 'CPU' : 'P1'}</i>${p.pet.name}</h2><div class="gauge"><div></div></div><div class="energy"><div></div></div><div class="power"></div></div></div>`,
      )
      .join('');
    $('hud').hidden = false;
    $('hud').className = '';
    $('menu').hidden = $('overlay').hidden = true;
    hud();
    banner('Ready');
    flash('', 0);
    phase = 'intro';
    opening = 1.38;
    end = -1;
    acc = 0;
    elapsed = 0;
    sound('ready');
    previous = performance.now();
  } catch (err) {
    console.error(err);
    dialog(
      'error',
      '<h2>Couldn’t open the arena</h2><p>Try the latest Chrome or Safari with WebGL 2 enabled.</p>',
      [['Back', backToMenu]],
    );
  }
}
function nextArena() {
  const choices = order.filter((id) => id !== enemy && id !== player);
  enemy = choices[Math.floor(Math.random() * choices.length)];
  stage = (stage + 1) % stages.length;
  start();
}
function result() {
  const w = match.players[match.winner],
    win = !w.side;
  sound('victory', w.id);
  $('call').textContent = '';
  dialog(
    'result',
    `<section><small>${win ? 'Victory' : 'CPU wins'} &nbsp; / &nbsp; ${stages[stage].name} &nbsp; / &nbsp; Best combo ${match.best}</small><h2>${w.pet.name} <em>wins!</em></h2></section>`,
    [
      ['Rematch', start],
      ['Change fighters', backToMenu],
      ['Next arena', nextArena],
    ],
  );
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
    acc += dt;
    const input = {
      axis: +held('right') - held('left'),
      down: held('down'),
      guard: held('guard'),
      modifier: held('modifier'),
      special: held('special'),
    };
    while (acc >= STEP && phase === 'play') {
      match.step(input);
      acc -= STEP;
    }
    hud();
  } else if (phase === 'finish') {
    const before = end;
    end += dt;
    const wi = match.winner ? enemy : player;
    if (before < 1.05 && end >= 1.05) sound(wi === 8 ? 'purr' : 'heart', wi);
    if (before < 2.14 && end >= 2.14) sound('heart', wi);
    if (before < 3.35 && end >= 3.35) sound('snore');
    if (end >= 5.16) result();
  } else if (phase === 'result') end += dt;
  world.render(dt, Math.max(0, opening), end, audio.answerPhase());
}
function frame(now) {
  const dt = Math.min(0.065, Math.max(0, (now - previous) * 0.001));
  previous = now;
  controls.poll();
  if (['play', 'intro', 'finish', 'result'].includes(phase)) advance(dt);
  requestAnimationFrame(frame);
}
$('p1').onclick = () => toggle(0);
$('cpu').onclick = () => toggle(1);
$('prev').onclick = () => changeStage(-1);
$('next').onclick = $('location').onclick = () => changeStage(1);
$('help').onclick = () => help();
$('fight').onclick = start;
$('difficulty').onclick = chooseDifficulty;
$('pause').onclick = pause;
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
    ['up', '↑'],
    ['modifier', 'Shift'],
    ['left', '←'],
    ['down', '↓'],
    ['right', '→'],
  ],
  [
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
    button.setAttribute('aria-label', { up: 'Jump', down: 'Duck', modifier: 'Enhance' }[a] ?? a);
    button.onpointerdown = (e) => {
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      button.classList.add('pressed');
      down.add(a);
      press(a);
    };
    button.onlostpointercapture = () => {
      down.delete(a);
      button.classList.remove('pressed');
    };
  }
}
coarse.addEventListener('change', hints);
window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
window.addEventListener('blur', () => {
  if (phase === 'play' || phase === 'intro') pause();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && (phase === 'play' || phase === 'intro')) pause();
});
hints();
soundIcon();
paint();
requestAnimationFrame(frame);
