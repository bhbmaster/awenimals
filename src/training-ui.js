import { layouts } from './inputs.js';
import { motions } from './motions.js';

const tracked = ['left', 'right', 'up', 'down', 'guard', 'modifier', 'light', 'heavy', 'skill', 'special', 'range', 'flip'];

export function trainingShortcuts(keys) {
  if (keys === layouts.Xbox) return ['LS', 'RS'];
  if (keys === layouts.PlayStation) return ['L3', 'R3'];
  return ['T', 'R'];
}

function labels(keys) {
  const [move, up, down, guard, mod, light, heavy, skill, special, , range] = keys;
  const [left, right] = move === 'A D' ? ['A', 'D'] : ['←', '→'];
  const chord = (a, b) => a + '+' + b;
  const buttons = {
    left, right, up, down, guard, modifier: mod, light, heavy, skill, special, range,
    tech: chord(mod, skill),
    ultimate: chord(mod, special),
    flurry: chord(mod, light),
    breaker: chord(mod, heavy),
    powerRange: chord(mod, range),
    sweep: chord(down, light),
    upper: chord(down, heavy),
    lowSkill: chord(down, skill),
    lowSpecial: chord(down, special),
    flip: keys === layouts.touch ? 'Flip' : chord(mod, up),
  };
  // The pet may have crossed sides since an input was accepted.
  for (const { slot, dirs, button } of motions) {
    if (!slot) continue;
    for (const facingLeft of [false, true]) {
      const dir = { D: down, F: facingLeft ? left : right, B: facingLeft ? right : left };
      buttons['motion:' + slot + (facingLeft ? ':left' : '')] =
        [...dirs].map((d) => dir[d]).join('') + ' ' + buttons[button];
    }
  }
  return buttons;
}

export function trainingUI(hud, command) {
  const panel = document.createElement('section');
  panel.id = 'training';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Combo practice');
  panel.innerHTML = `
    <div class="drill">
      <strong></strong>
      <span role="status"></span>
      <div class="steps" aria-label="Combo sequence"></div>
      <div class="inputs"><span>Inputs</span><samp></samp></div>
      <div class="practice-actions">
        <button type="button" data-training="demo"><kbd></kbd><span>Demo</span></button>
        <button type="button" data-training="reset"><kbd></kbd>Reset</button>
      </div>
    </div>`;
  hud.append(panel);
  const find = (query) => panel.querySelector(query);
  const steps = find('.steps');
  const status = find('[role=status]');
  const demo = find('button span');
  const history = find('samp');
  const live = find('.inputs > span');
  for (const button of panel.querySelectorAll('button')) {
    button.addEventListener('click', () => command(button.dataset.training));
  }

  let lesson, layout, bindings, previousStatus, previousInputs, previousHeld;
  function hide() {
    panel.hidden = true;
  }

  function update(match, keys, controls) {
    if (!match?.lesson) return hide();
    const { playing, progress, success, recent } = match;
    if (panel.hidden || lesson !== match.lesson || layout !== keys) {
      panel.hidden = false;
      lesson = match.lesson;
      layout = keys;
      bindings = labels(keys);
      const shortcuts = trainingShortcuts(keys);
      panel.querySelectorAll('button kbd').forEach((key, i) => {
        key.textContent = shortcuts[i];
        key.hidden = keys === layouts.touch;
      });
      find('strong').textContent = lesson.name;
      steps.replaceChildren(...lesson.keys.map((action) => {
        const key = document.createElement('kbd');
        key.textContent = bindings[action] ?? action;
        return key;
      }));
      previousStatus = previousInputs = previousHeld = null;
    }

    const caption = (playing ? 'Demo ½×' : success ? 'Complete' : 'Landed') +
      ' · ' + progress + '/' + lesson.keys.length;
    if (caption !== previousStatus) {
      previousStatus = caption;
      status.textContent = caption;
      demo.textContent = playing ? 'Stop' : 'Demo';
      panel.classList.toggle('complete', success && !playing);
      [...steps.children].forEach((key, i) => {
        key.classList.toggle('landed', i < progress);
        if (i === progress) key.setAttribute('aria-current', 'step');
        else key.removeAttribute('aria-current');
      });
    }
    const inputs = recent.join(',');
    if (inputs !== previousInputs) {
      previousInputs = inputs;
      // Keep newest inputs at the right. Narrow panels show only whole steps.
      history.replaceChildren(...recent.slice().reverse().map((action) => {
        const tag = document.createElement('span');
        tag.textContent = bindings[action] ?? action;
        return tag;
      }));
    }

    // A held command is visible immediately, before the move leaves the buffer.
    let held = '';
    if (!playing && controls) {
      for (const action of tracked) {
        if (controls.held(action, 0)) held += (held ? '+' : '') + bindings[action];
      }
    }
    if (held !== previousHeld) {
      previousHeld = held;
      live.textContent = held ? 'Held ' + held : 'Inputs';
      live.classList.toggle('held', !!held);
    }
  }

  return { update, hide };
}
