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
    loud: 'Hold ' + special,
    sweep: chord(down, light),
    upper: chord(down, heavy),
    lowSkill: chord(down, skill),
    lowSpecial: chord(down, special),
    element: chord(down, range),
    flip: keys === layouts.touch ? 'Flip' : chord(mod, up),
  };
  // The pet may have crossed sides since an input was accepted.
  for (const { slot, dirs, button } of motions) {
    if (!slot) continue;
    for (const facingLeft of [false, true]) {
      const dir = { D: down, F: facingLeft ? left : right, B: facingLeft ? right : left };
      buttons['motion:' + slot + (facingLeft ? ':left' : '')] =
        [...dirs].map((d) => dir[d]).concat(buttons[button]).join(' › ');
    }
  }
  return buttons;
}

// The picker returns both fighters to their starting sides. Live prompts
// mirror the arrows after a crossover, while history keeps the original keys.
export function drillPicker(overlay, match, keys) {
  const bindings = labels(keys);
  const list = overlay.querySelector('.choices');
  const buttons = [...list.children];
  let group;
  match.lessons.forEach((lesson, i) => {
    if (lesson.group !== match.lessons[i - 1]?.group) {
      group = document.createElement('div');
      const heading = document.createElement('h3');
      heading.textContent = lesson.group + 's';
      group.append(heading);
      list.append(group);
    }
    const button = buttons[i];
    button.dataset.drill = lesson.id;
    button.setAttribute('aria-pressed', i === match.lessonIndex);
    if (match.completed.has(lesson.id)) {
      button.classList.add('done');
      button.title = 'Completed';
    }
    const inputs = document.createElement('span');
    inputs.textContent = lesson.keys.map(action => bindings[action]).join(' › ');
    if (lesson.alternative) inputs.textContent += ' / ' + bindings[lesson.alternative];
    button.append(inputs);
    group.append(button);
  });
}

export function trainingUI(hud, command) {
  const panel = document.createElement('section');
  panel.id = 'training';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Training drills');
  panel.innerHTML = `
    <div class="drill">
      <div class="drill-nav">
        <button type="button" data-training="prevLesson" aria-label="Previous drill"><b>‹</b><kbd>Q</kbd></button>
        <button type="button" data-training="choose" aria-label="Choose drill" aria-haspopup="dialog">
          <small></small><strong></strong>
        </button>
        <button type="button" data-training="nextLesson" aria-label="Next drill"><kbd>E</kbd><b>›</b></button>
      </div>
      <span role="status"></span>
      <div class="steps" aria-label="Combo sequence"></div>
      <div class="inputs"><span>Inputs</span><samp></samp></div>
      <div class="practice-actions">
        <button type="button" data-training="demo"><kbd></kbd><span>Demo</span></button>
        <button type="button" data-training="reset"><kbd></kbd>Reset</button>
        <button type="button" data-training="auto" aria-label="Auto advance"></button>
      </div>
    </div>`;
  hud.append(panel);
  const find = (query) => panel.querySelector(query);
  const steps = find('.steps');
  const status = find('[role=status]');
  const demo = find('[data-training="demo"] span');
  const auto = find('[data-training="auto"]');
  const counter = find('small');
  const history = find('samp');
  const live = find('.inputs > span');
  for (const button of panel.querySelectorAll('button')) {
    button.addEventListener('click', () => command(button.dataset.training));
  }

  let lesson, layout, bindings, facing, previousAuto, previousStatus, previousInputs, previousHeld;
  function hide() {
    panel.hidden = true;
  }

  function update(match, keys, controls) {
    if (!match?.lesson) return hide();
    const { playing, progress, success, recent } = match;
    const direction = match.players[0].dir;
    if (panel.hidden || lesson !== match.lesson || layout !== keys || facing !== direction) {
      panel.hidden = false;
      lesson = match.lesson;
      layout = keys;
      facing = direction;
      bindings = labels(keys);
      const shortcuts = trainingShortcuts(keys);
      panel.querySelectorAll('.practice-actions kbd').forEach((key, i) => {
        key.textContent = shortcuts[i];
        key.hidden = keys === layouts.touch;
      });
      const pad = keys === layouts.Xbox || keys === layouts.PlayStation;
      panel.querySelectorAll('.drill-nav kbd').forEach((key, i) => {
        key.textContent = pad ? 'RS' : i ? 'E' : 'Q';
        key.hidden = keys === layouts.touch;
      });
      counter.textContent = lesson.group + ' ' + (match.lessonIndex + 1) + ' / ' + match.lessons.length;
      find('strong').textContent = lesson.name;
      steps.replaceChildren(...lesson.keys.map((action) => {
        const key = document.createElement('kbd');
        const mirror = facing < 0 && action.startsWith('motion:');
        key.textContent = bindings[mirror ? action + ':left' : action] ?? action;
        return key;
      }));
      previousStatus = previousInputs = previousHeld = null;
    }

    if (previousAuto !== match.autoAdvance) {
      previousAuto = match.autoAdvance;
      auto.textContent = previousAuto ? 'Auto' : 'Repeat';
      auto.title = previousAuto ? 'Switch to repeating this drill' : 'Advance after completing a drill';
      auto.setAttribute('aria-pressed', previousAuto);
    }
    let caption = (playing ? 'Demo ½×' : success ? 'Complete' : 'Landed') +
      ' · ' + progress + '/' + lesson.keys.length;
    if (!success && lesson.id === 'beam-guard') {
      const move = match.practiceBeam, beat = match.guardBeat;
      // One tap per charge. Once it's spent, never prompt a second press.
      if (!move) caption = recent.includes('powerRange') ? 'Miss · Reset' : 'One guard tap';
      else if (match.pending) caption = 'Deflected!';
      else if (move.weakened || beat < 0) caption = 'Miss · Reset';
      else if (move.guardUsed && !move.guardWindow) caption = beat ? 'Early · Reset' : 'Miss · Reset';
      else if (move.guardUsed) caption = 'Guard tapped';
      else caption = beat ? bindings.guard + ' in ' + beat : 'Tap ' + bindings.guard + '!';
    }
    if (caption !== previousStatus) {
      previousStatus = caption;
      status.textContent = caption;
      counter.classList.toggle('done', match.completed.has(lesson.id));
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
