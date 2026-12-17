import { MAX_HP, ROUND_SECONDS } from './combat.js';
import { finishOptions, finishNames } from './finish-options.js';
import { kinds, modeNames, modeFor, presets } from './modes.js';

const descriptions = {
  solo: `Win two rounds against the CPU. Each round starts with ${MAX_HP} HP and ${ROUND_SECONDS} seconds.`,
  local: 'First to two wins. Share a keyboard, pair two controllers or mix both.',
  watch: 'Watch two CPUs battle. Pick a rematch or let the next fight start.',
  tower: 'Win two rounds per floor. Face Micky at Spring on the sixth floor.',
  saver: 'Pick the first two pets and arena. The CPUs keep playing until you stop.',
  training: 'Practice against a dummy with unlimited meter and no clock.',
};
const icons = {
  solo: 'M4 22v-3a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v3 M12 2a4 4 0 1 1 0 8 4 4 0 1 1 0-8',
  local:
    'M2 21v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3M8 3a3.5 3.5 0 1 1 0 7 3.5 3.5 0 1 1 0-7 M16 4a3.5 3.5 0 0 1 0 7 M17 14q5 0 5 5v2',
  watch: 'M1 12Q12 -4 23 12Q12 28 1 12Z M12 8a4 4 0 1 1 0 8 4 4 0 1 1 0-8',
  tower: 'M6 3h12v5a6 6 0 0 1-12 0Z M6 5H2q0 6 5 6 M18 5h4q0 6-5 6 M12 15v5 M7 21h10',
  saver: 'M2 4h20v13H2z M12 17v4 M6 21h12 M10 7.5l5 3-5 3z',
  training: 'M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18 M12 7a5 5 0 1 1 0 10 5 5 0 1 1 0-10 M12 11v2',
};
export const modeIcon = (id) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="${icons[id]}"/></svg>`;

// Keep changes in the panel until Apply. Hot-plugging updates the device list
// without resetting the player's selections or stealing the current menu action.
export function setup({
  overlay,
  controls,
  mode,
  devices,
  level,
  levels,
  finish = 'shuffle',
  apply,
  close,
  paused = false,
}) {
  let index = 0,
    warning = '';
  let slots = mode === 'saver' ? presets(mode) : [...devices];
  const panel = overlay;
  panel.hidden = false;
  panel.className = 'settings';
  panel.innerHTML = `<section class="setup" role="dialog" aria-label="Match setup">
  <div class="setup-title"><h2>${paused ? 'Controllers' : 'Match setup'}</h2><button id="close-setup" aria-label="Close">×</button></div>
  <div class="formats" ${paused ? 'hidden' : ''}>${kinds.map((k) => `<button data-mode="${k}">${modeIcon(k)}${modeNames[k]}</button>`).join('')}</div>
  <p id="description"></p>
  <div class="seats">
    ${[1, 2].map((i) => `<button id="device${i}"><small>Player ${i}</small><b></b></button>`).join('')}
    <button id="cpulevel"><small>Difficulty</small><b></b></button>
    <button id="celebration"><small>Celebration</small><b></b></button>
  </div>
  <div id="seat-help"></div>
  <div class="setup-foot"><span id="device-hint"></span><button id="apply">Apply</button></div>
 </section>`;
  const el = (id) => panel.querySelector('#' + id);
  const modes = [...panel.querySelectorAll('.formats button')];
  const seats = [el('device1'), el('device2')];
  const buttons = [...modes, ...seats, el('cpulevel'), el('celebration'), el('apply')];
  const firstSeat = modes.length;
  const difficulty = firstSeat + seats.length;
  const submit = buttons.length - 1;
  // In these modes a controller change can only reassign the human player.
  // Inferring a new mode from the devices would turn either one into Solo.
  const fixedOpponent = () => mode === 'tower' || mode === 'training';
  el('close-setup').onclick = close;
  function focus(i, scroll = true) {
    index = i;
    buttons.forEach((b, j) => b.classList.toggle('cursor', i === j));
    if (scroll) buttons[i].scrollIntoView({ block: 'nearest' });
  }
  function choices(i) {
    return controls.options().filter((o) => {
      if (o.id === 'cpu') return !paused && !fixedOpponent();
      return o.id === 'keyboard' || o.id !== slots[1 - i];
    });
  }
  const missing = () => slots.some((id) => !controls.options().some((o) => o.id === id));
  function refresh() {
    const options = controls.options();
    const labels = slots.map((id) => options.find((o) => o.id === id)?.label ?? 'Disconnected');
    modes.forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode));
    const training = mode === 'training';
    el('description').textContent = paused && !training
      ? 'Select a connected device for each player.'
      : descriptions[mode];
    const split = slots.every((d) => d === 'keyboard');
    const touch = document.documentElement.classList.contains('touch');
    if (touch && !split && slots.includes('keyboard'))
      labels[slots.indexOf('keyboard')] = 'Touch / keys';
    const saver = mode === 'saver';
    if (training) labels[1] = 'Dummy';
    seats.forEach((b, i) => {
      b.disabled = saver || (i === 1 && fixedOpponent()) || (paused && slots[i] === 'cpu');
      b.querySelector('b').textContent = split ? 'Keyboard ' + (i + 1) : labels[i];
    });
    const hasDifficulty = mode !== 'local' && !training;
    el('cpulevel').disabled = paused || !hasDifficulty;
    el('cpulevel').querySelector('b').textContent = hasDifficulty ? levels[level] : '—';
    el('celebration').disabled = training;
    el('celebration').querySelector('b').textContent = training ? '—' : finishNames[finish];
    const help = el('seat-help');
    if (saver) {
      help.innerHTML = '<div>After each celebration, a new pair takes the stage.</div><div>Every pet and arena gets a turn before the loop repeats.</div>';
    } else if (training) {
      help.innerHTML = '<div>Choose both pets on the roster.</div><div>Tap the drill title to choose a move or combo. Demo shows it at half speed.</div>';
    } else if (split) {
      help.innerHTML = '<div><b>P1</b> WASD &nbsp;F G R T &nbsp;Left Shift &nbsp;Space</div><div><b>P2</b> Arrows &nbsp;J K I L &nbsp;Right Shift &nbsp;Enter</div>';
    } else {
      help.innerHTML = `<div>${mode === 'watch' ? 'Change either CPU to play that side.' : 'Select a device to cycle through connected controllers and keyboard.'}</div>
        <div>Apples restore health. Golden fish boost attack power.</div>`;
    }
    el('device-hint').textContent = missing()
      ? 'Choose a replacement for the disconnected controller.'
      : warning ||
        (saver
          ? 'Choose Pause, then Roster to exit.'
          : touch && split
            ? 'Connect a pad to play against touch, or share a physical keyboard.'
            : 'Press a button on a controller to connect it.');
    el('device-hint').classList.toggle('warning', missing() || !!warning);
    if (buttons[index]?.disabled) focus(submit);
  }
  function act(i, dir = 1) {
    warning = '';
    if (buttons[i].disabled) return;
    if (i < firstSeat) {
      mode = kinds[i];
      slots = presets(mode, slots, controls.options());
    } else if (i < difficulty) {
      const s = i - firstSeat,
        list = choices(s);
      const current = list.findIndex((o) => o.id === slots[s]);
      slots[s] = list[(current + dir + list.length) % list.length].id;
      if (!paused && !fixedOpponent()) mode = modeFor(slots);
    } else if (i === difficulty) level = (level + levels.length + dir) % levels.length;
    else if (i < submit) {
      const n = finishOptions.length;
      finish = finishOptions[(finishOptions.indexOf(finish) + n + dir) % n];
    } else if (!missing() && controls.assign(...slots)) return apply(mode, slots, level, finish);
    else warning = 'Select an available device for each side.';
    refresh();
  }
  buttons.forEach((button, i) => {
    button.onpointermove = () => {
      if (!button.disabled) focus(i, false);
    };
    button.onclick = () => {
      focus(i, false);
      act(i);
    };
  });
  refresh();
  focus(paused ? buttons.findIndex((b, i) => i >= firstSeat && !b.disabled) : kinds.indexOf(mode));
  return {
    refresh,
    press(a) {
      if (['back', 'help', 'pause', 'settings'].includes(a)) return close();
      if (a === 'confirm') return act(index);
      const step = ['up', 'left'].includes(a) ? -1 : 1;
      if (!['up', 'down', 'left', 'right'].includes(a)) return;
      if (['left', 'right'].includes(a)) {
        if (index < firstSeat) return focus((index + step + modes.length) % modes.length);
        if (index < submit) return act(index, step);
      }
      const currentMode = index < firstSeat ? index : kinds.indexOf(mode);
      const order = [...buttons.keys()].filter(
        (i) => (i >= firstSeat || (!paused && i === currentMode)) && !buttons[i].disabled,
      );
      focus(order[(order.indexOf(index) + order.length + step) % order.length]);
    },
  };
}
