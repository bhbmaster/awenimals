import { pets } from './pets.js';
import { stages } from './arenas.js';
import { Controls } from './controls.js';
import { Match, STEP } from './combat.js';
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
  stage = 0,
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
function soundIcon() {
  $('sound').innerHTML = svg(
    '<path d="M3 9h4l5-4v14l-5-4H3Z"/>' +
      (muted ? '<path d="m16 9 6 6m0-6-6 6"/>' : '<path d="M16 8q4 4 0 8M19 5q7 7 0 14"/>'),
  );
  $('sound').title = muted ? 'Turn on sound' : 'Mute sound';
}
function hints() {
  const ps = controller === 'PlayStation';
  const suggest = (rows) => rows.map(([a, b]) => `<span><kbd>${a}</kbd> ${b}</span>`).join('');
  $('help').innerHTML = (controller ? pad : keys) + '<span>Controls</span>';
  $('hints').innerHTML = suggest(
    controller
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
        ],
  );
  $('buttons').innerHTML = suggest(
    controller
      ? [
          [controller, ''],
          ['Stick', 'Move'],
          [ps ? '×' : 'A', 'Jump'],
          [ps ? 'L1' : 'LB', 'Guard'],
          [ps ? '□' : 'X', 'Light'],
          [ps ? '△' : 'Y', 'Heavy'],
          [ps ? '○' : 'B', 'Special'],
          ['Start', 'Pause'],
        ]
      : [
          ['A D', 'Move'],
          ['W', 'Jump'],
          ['S', 'Guard'],
          ['J', 'Light'],
          ['K', 'Heavy'],
          ['L', 'Special'],
          ['Esc', 'Pause'],
        ],
  );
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
    if (box.dataset.id == id) return;
    box.dataset.id = id;
    box.title = i ? 'Select CPU opponent' : 'Select player one';
    box.innerHTML = `<div class="portrait" style="${photo(id)}"></div><div class="info"><div class="tag"><i>${i ? 'CPU' : 'P1'}</i> ${p.origin}</div><h2 class="${p.name.length > 8 ? 'long' : ''}">${p.name}</h2><div class="move">${id === 8 ? heart : bolt}<div><small>Signature move</small><b>${p.move}</b></div></div></div>`;
  });
  $('arena').style.backgroundImage = 'url(' + files.images['stage' + stage + '.webp'] + ')';
  $('location').textContent = stages[stage].name;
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
function help(inGame = false) {
  const p = pets[player];
  dialog(
    inGame ? 'moves' : 'help',
    `<h2>How to <em>fight</em></h2><p>Win one 60-second round. Run down their health or lead at the bell. The winner cuddles their rival to sleep.</p>
 <table><thead><tr><th>Action</th><th>Keyboard</th><th>Xbox</th><th>PlayStation</th></tr></thead><tbody>
 <tr><td>Move</td><td>A / D or ← →</td><td colspan="2">Stick or D-pad</td></tr><tr><td>Jump twice</td><td>W / ↑ / Space</td><td>A</td><td>×</td></tr>
 <tr><td>Guard</td><td>S / ↓</td><td>LB / ↓</td><td>L1 / ↓</td></tr><tr><td>Light</td><td>J</td><td>X</td><td>□</td></tr><tr><td>Heavy</td><td>K</td><td>Y</td><td>△</td></tr><tr><td>Special</td><td>L</td><td>B</td><td>○</td></tr><tr><td>Pause</td><td>Esc</td><td>Menu</td><td>Options</td></tr></tbody></table>
 <div class="tips"><b>Launch combo</b> &nbsp; Light → Light → Heavy → Jump → Light<br><b>Sweep</b> &nbsp; Guard + Light &nbsp; · &nbsp; <b>Uppercut</b> &nbsp; Guard + Heavy<br><b>Dash</b> &nbsp; Double-tap a direction. Guard just before a hit to parry.</div>
 <p><b>${p.name} &nbsp; / &nbsp; ${p.move}</b> &nbsp; ${p.hint}</p><p>Land hits to refill the small special bar.</p>`,
    [[inGame ? 'Back' : 'Got it', inGame ? pause : backToMenu]],
  );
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
    if (phase === 'play' || opening < 0.19) match.cmd(a, 0, held('down'));
  } else if (!['finish', 'loading'].includes(phase)) {
    if (a === 'left' || a === 'up') highlight(cursor - 1);
    if (a === 'right' || a === 'down') highlight(cursor + 1);
    if (a === 'confirm') choosing[cursor]?.[1]();
    if (a === 'back' || a === 'pause' || a === 'help') {
      if (phase === 'paused') resume();
      else if (phase === 'moves') pause();
      else backToMenu();
    }
  }
}
function flash(label, time = 0.65) {
  $('call').textContent = label;
  signal = time;
}
function event(type, p, d) {
  world.event(type, p, d);
  if (type === 'hit') {
    sound(d.power > 11 ? 'heavy' : 'hit', p.id);
    if (d.by.combo === 3) sound('combo', p.id);
  } else if (type === 'special') {
    sound({ honk: 'quiet', loud: 'loud', nova: 'nova' }[d] || 'special', p.id);
    flash(d === 'honk' ? 'Tiny honk' : d === 'loud' ? 'MEGA HONK' : p.pet.move);
  } else if (type === 'empty' && !p.side) flash('Charging…', 0.36);
  else if (type === 'parry') {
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
  $('clock').textContent = String(Math.ceil(match.remaining)).padStart(2, '0');
  match.players.forEach((p, i) => {
    const bar = $('bars').children[i];
    bar.querySelector('.gauge div').style.width = p.hp + '%';
    bar.querySelector('.energy div').style.width = p.meter + '%';
    bar.querySelector('.energy').classList.toggle('ready', p.meter >= 99.99);
    bar.querySelector('.power').textContent =
      p.purr > 0
        ? 'Purring +'
        : p.guard && p.id === 8
          ? 'Loaf guard'
          : p.pet.move + (p.meter >= 99.99 ? '  •  Ready' : '  ' + Math.floor(p.meter) + '%');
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
    const input = { axis: +held('right') - held('left'), down: held('down'), special: held('special') };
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
  world.render(dt, Math.max(0, opening), end);
}
const sparks = Array.from({ length: 146 }, () => [
  Math.random(),
  Math.random(),
  Math.random(),
  Math.random(),
]);
const canvas = $('embers'),
  ctx = canvas.getContext('2d');
let emberTime = 0;
function embers(now) {
  if (now - emberTime < 31) return;
  emberTime = now;
  if (canvas.width !== innerWidth || canvas.height !== innerHeight) {
    canvas.width = innerWidth;
    canvas.height = innerHeight;
  }
  const w = canvas.width,
    h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  for (const [x, y, v, z] of sparks) {
    const px = x * w + Math.sin(y * 91 + now * 0.0004) * 14,
      py = h * (1 - ((y + now * 0.000045 * (0.5 + v)) % 1));
    ctx.fillStyle = px < w * 0.5 ? '#ff942e' : '#89d9ff';
    ctx.globalAlpha =
      (1 - (py / h) * 0.12) *
      (0.48 + 0.37 * Math.sin(z * 34 + now * 0.002)) *
      (px > w * 0.31 && px < w * 0.69 ? 0.21 : 0.82);
    ctx.beginPath();
    ctx.ellipse(px, py, 0.38 + z * 0.86, 0.6 + v ** 6 * 3.6, 0.35, 0, 7);
    ctx.fill();
  }
}
function frame(now) {
  const dt = Math.min(0.065, Math.max(0, (now - previous) * 0.001));
  previous = now;
  controls.poll();
  if (phase === 'select') embers(now);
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
    ['left', '←'],
    ['right', '→'],
    ['down', 'Guard'],
    ['up', 'Jump'],
  ],
  [
    ['special', 'Special'],
    ['heavy', 'Heavy'],
    ['light', 'Light'],
  ],
]) {
  const group = document.createElement('div');
  $('touch').append(group);
  for (const [a, label] of side) {
    const button = document.createElement('button');
    group.append(button);
    button.textContent = label;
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
