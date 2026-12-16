import { MAX_HP } from './combat.js';
import { kinds, modeNames, modeFor, presets } from './modes.js';

const descriptions = {
  solo: `Win two rounds against the CPU. Each round starts at ${MAX_HP} HP.`,
  local: 'First to two wins. Share a keyboard, pair two controllers or mix both.',
  watch: 'Choose two pets. After a CPU wins two rounds, a new battle starts.',
  tower: 'Win two rounds per floor. Face Micky at Spring on the sixth floor.',
};
const icons = {
  solo: 'M4 22v-3a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v3 M12 2a4 4 0 1 1 0 8 4 4 0 1 1 0-8',
  local:
    'M2 21v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3M8 3a3.5 3.5 0 1 1 0 7 3.5 3.5 0 1 1 0-7 M16 4a3.5 3.5 0 0 1 0 7 M17 14q5 0 5 5v2',
  watch: 'M1 12Q12 -4 23 12Q12 28 1 12Z M12 8a4 4 0 1 1 0 8 4 4 0 1 1 0-8',
  tower: 'M6 3h12v5a6 6 0 0 1-12 0Z M6 5H2q0 6 5 6 M18 5h4q0 6-5 6 M12 15v5 M7 21h10',
};
const icon = (id) =>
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
  apply,
  close,
  paused = false,
}) {
  let index = 0,
    warning = '';
  let slots = [...devices];
  const panel = overlay;
  panel.hidden = false;
  panel.className = 'settings';
  panel.innerHTML = `<section class="setup" role="dialog" aria-label="Match setup">
  <div class="setup-title"><h2>${paused ? 'Controllers' : 'Match setup'}</h2><button id="close-setup" aria-label="Close">×</button></div>
  <div class="formats" ${paused ? 'hidden' : ''}>${kinds.map((k) => `<button data-mode="${k}">${icon(k)}${modeNames[k]}</button>`).join('')}</div>
  <p id="description"></p>
  <div class="seats">
    ${[1, 2].map((i) => `<button id="device${i}"><small>Player ${i}</small><b></b></button>`).join('')}
    <button id="cpulevel"><small>Difficulty</small><b></b></button>
  </div>
  <div id="seat-help"></div>
  <div class="setup-foot"><span id="device-hint"></span><button id="apply">Apply</button></div>
 </section>`;
  const el = (id) => panel.querySelector('#' + id);
  const modes = [...panel.querySelectorAll('.formats button')];
  const buttons = [...modes, el('device1'), el('device2'), el('cpulevel'), el('apply')];
  el('close-setup').onclick = close;
  function focus(i, scroll = true) {
    index = i;
    buttons.forEach((b, j) => b.classList.toggle('cursor', i === j));
    if (scroll) buttons[i].scrollIntoView({ block: 'nearest' });
  }
  function choices(i) {
    return controls.options().filter((o) => {
      if (o.id === 'cpu') return !paused && mode !== 'tower';
      return o.id === 'keyboard' || o.id !== slots[1 - i];
    });
  }
  const missing = () => slots.some((id) => !controls.options().some((o) => o.id === id));
  function refresh() {
    const options = controls.options();
    const labels = slots.map((id) => options.find((o) => o.id === id)?.label ?? 'Disconnected');
    modes.forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode));
    el('description').textContent = paused
      ? 'Select a connected device for each player.'
      : descriptions[mode];
    const split = slots.every((d) => d === 'keyboard');
    const touch = document.documentElement.classList.contains('touch');
    if (touch && !split && slots.includes('keyboard'))
      labels[slots.indexOf('keyboard')] = 'Touch / keys';
    buttons.slice(4, 6).forEach((b, i) => {
      b.disabled = (i === 1 && mode === 'tower') || (paused && slots[i] === 'cpu');
      b.querySelector('b').textContent = split ? 'Keyboard ' + (i + 1) : labels[i];
    });
    el('cpulevel').disabled = paused || mode === 'local';
    el('cpulevel').querySelector('b').textContent = mode === 'local' ? '—' : levels[level];
    el('seat-help').innerHTML = split
      ? `<div><b>P1</b> WASD &nbsp;F G R T &nbsp;Left Shift &nbsp;Space</div><div><b>P2</b> Arrows &nbsp;J K I L &nbsp;Right Shift &nbsp;Enter</div>`
      : `<div>${mode === 'watch' ? 'Change either CPU to play that side.' : 'Select a device to cycle through connected controllers and keyboard.'}</div>
         <div>Apples restore health. Golden fish boost attack power.</div>`;
    el('device-hint').textContent = missing()
      ? 'Choose a replacement for the disconnected controller.'
      : warning ||
        (touch && split
          ? 'Connect a pad to play against touch, or share a physical keyboard.'
          : 'Press a button on a controller to connect it.');
    el('device-hint').classList.toggle('warning', missing() || !!warning);
    if (buttons[index]?.disabled) focus(7);
  }
  function act(i, dir = 1) {
    warning = '';
    if (i < 4) {
      mode = kinds[i];
      slots = presets(mode, slots, controls.options());
    } else if (i < 6) {
      const s = i - 4,
        list = choices(s);
      const current = list.findIndex((o) => o.id === slots[s]);
      slots[s] = list[(current + dir + list.length) % list.length].id;
      if (!paused && mode !== 'tower') mode = modeFor(slots);
    } else if (i === 6) level = (level + levels.length + dir) % levels.length;
    else if (!missing() && controls.assign(...slots)) return apply(mode, slots, level);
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
  index = paused ? 4 + slots.findIndex((v) => v !== 'cpu') : kinds.indexOf(mode);
  refresh();
  focus(index);
  return {
    refresh,
    press(a) {
      if (['back', 'help', 'pause', 'settings'].includes(a)) return close();
      if (a === 'confirm') return act(index);
      const step = ['up', 'left'].includes(a) ? -1 : 1;
      if (!['up', 'down', 'left', 'right'].includes(a)) return;
      if (index >= 4 && index < 7 && ['left', 'right'].includes(a)) return act(index, step);
      if (index < 4 && ['left', 'right'].includes(a)) return focus((index + step + 4) % 4);
      const order = [...(paused ? [] : [index < 4 ? index : kinds.indexOf(mode)]), 4, 5, 6, 7].filter(
        (i) => !buttons[i].disabled,
      );
      focus(order[(order.indexOf(index) + order.length + step) % order.length]);
    },
  };
}
