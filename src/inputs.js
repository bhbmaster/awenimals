// All devices feed the same action names into game.js. A press fires once,
// while state() lets the fight sample held controls on every simulation tick.
// Keyboard codes below follow this action order. The HUD groups left and right.
const actions = [
  'left', 'right', 'up', 'down', 'guard', 'modifier', 'light', 'heavy', 'skill', 'special', 'range',
];
const letters = (...codes) =>
  Object.fromEntries(codes.map((code, i) => [code.length === 1 ? 'Key' + code : code, actions[i]]));
const arrows = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
const wasd = ['A', 'D', 'W', 'S'];
const normal = {
  ...letters(...wasd, 'Space', 'ShiftLeft', 'J', 'K', 'I', 'L', 'O'),
  ...letters(...arrows),
  ShiftRight: 'modifier',
};
// Sharing one keyboard gives each seat its own attack keys and Shift key.
const split = [
  letters(...wasd, 'Space', 'ShiftLeft', 'F', 'G', 'R', 'T', 'Y'),
  letters(...arrows, 'Enter', 'ShiftRight', 'J', 'K', 'I', 'L', 'O'),
];
const menuKeys = {
  ...letters(...arrows),
  ...letters(...wasd),
  Enter: 'confirm',
  NumpadEnter: 'confirm',
  Space: 'confirm',
  Escape: 'back',
  KeyM: 'settings',
  KeyG: 'graphics',
  KeyC: 'help',
  KeyH: 'basics',
  KeyV: 'credits',
  KeyY: 'stats',
  KeyR: 'random',
  KeyF: 'difficulty',
  Tab: 'target',
  KeyQ: 'stagePrev',
  KeyE: 'stageNext',
};
const trainingKeys = { KeyQ: 'prevLesson', KeyE: 'nextLesson', KeyT: 'demo', KeyR: 'reset' };

export const layouts = {
  keyboard: ['A D', 'W', 'S', 'Space', 'Shift', 'J', 'K', 'I', 'L', 'Esc', 'O'],
  keyboard1: ['A D', 'W', 'S', 'Space', 'L Shift', 'F', 'G', 'R', 'T', 'Esc', 'Y'],
  keyboard2: ['← →', '↑', '↓', 'Enter', 'R Shift', 'J', 'K', 'I', 'L', 'Esc', 'O'],
  Xbox: ['Stick', 'A', '↓', 'LB', 'LT', 'X', 'Y', 'RB', 'B', 'Menu', 'RT'],
  PlayStation: ['Stick', '×', '↓', 'L1', 'L2', '□', '△', 'R1', '○', 'Options', 'R2'],
  touch: ['← →', '↑', '↓', 'Guard', 'Shift', 'Light', 'Heavy', 'Skill', 'Special', 'Ⅱ', 'Range'],
};

// Standard Gamepad API indices, independent of manufacturer and player number.
const nav = { 9: 'pause', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
const menuPad = {
  ...nav,
  0: 'confirm',
  1: 'back',
  2: 'random',
  3: 'target',
  4: 'stagePrev',
  5: 'stageNext',
  8: 'settings',
  10: 'graphics',
  11: 'stats',
};
const matchPad = {
  ...nav,
  0: 'up',
  1: 'special',
  2: 'light',
  3: 'heavy',
  4: 'guard',
  5: 'skill',
  6: 'modifier',
  7: 'range',
};
// Stick clicks leave both thumbs on their normal controls during practice.
const trainingPad = { ...matchPad, 10: 'demo', 11: 'reset' };

function controllerName(id) {
  if (/x[ -]?box|xinput|045e/i.test(id)) return 'Xbox';
  if (/playstation|dual ?(shock|sense)|\bps[345]\b|054c|sony|^wireless controller$/i.test(id))
    return 'PlayStation';
  return 'Gamepad';
}

function connectedPads() {
  try {
    return navigator.getGamepads?.() ?? [];
  } catch {
    // A browser permission policy can block pads without blocking the keyboard.
    return [];
  }
}

function readPad(pad, previous) {
  const buttons = new Set();
  for (let i = 0; i < 16; i++) {
    const button = pad.buttons?.[i];
    const threshold = (i === 6 || i === 7) && previous?.buttons.has(i) ? 0.3 : 0.5;
    if (button?.pressed || button?.value > threshold) buttons.add(i);
  }
  // Separate press and release thresholds avoid repeated inputs near the dead zone.
  const stick = (direction, amount, threshold = 0.55) => {
    if (amount > (previous?.buttons.has(direction) ? 0.33 : threshold)) buttons.add(direction);
  };
  const [x, y, rightX] = pad.axes ?? [];
  stick('left', -x);
  stick('right', x);
  stick('up', -y);
  stick('down', y);
  // Require a deliberate tilt to avoid switching lessons on a stick click.
  // Track it even on menus so reset() can block a held tilt until release.
  stick('prevLesson', -rightX, 0.8);
  stick('nextLesson', rightX, 0.8);
  // Browsers can first expose a pad while the player is pressing a button to connect it.
  const blocked = previous?.blocked ?? new Set(buttons);
  for (const button of blocked) if (!buttons.has(button)) blocked.delete(button);
  return { id: pad.id, name: previous?.name ?? controllerName(pad.id), buttons, blocked };
}

const heldInputs = ['left', 'right', 'down', 'guard', 'modifier', 'rally'];
const released = new Set();

export class Inputs {
  training = false;
  #menu = true;
  #focused = true;
  #keys = new Map();
  #touches = new Map();
  #pads = new Map();
  #actions = [new Set(), new Set()];
  #history = [[], []];
  // Until a selection is made the keyboard and first pad both work for P1.
  #assignment = null;

  constructor(press, connected = () => {}, menuActivity = () => {}) {
    this.press = press;
    this.connected = connected;
    this.menuActivity = menuActivity;
    window.addEventListener('keydown', (event) => {
      // Even keys without a menu binding can stop an unattended advance.
      // Ignore repeats from a button held since the final hit.
      if (this.menu && !event.repeat) this.menuActivity();
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.isComposing ||
        event.target?.isContentEditable ||
        /^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName)
      )
        return;
      const { code } = event;
      const [side, action] = this.#key(code);
      if (!action) return;
      // Cancel repeats too, so Enter and Space never click a focused button twice.
      event.preventDefault();
      if (!this.#focused || event.repeat || this.#keys.has(code)) return;
      this.#keys.set(code, [side, action]);
      this.#update(event.timeStamp);
    });
    window.addEventListener('keyup', (event) => {
      if (!this.#keys.delete(event.code)) return;
      event.preventDefault();
      this.#update(event.timeStamp);
    });
    // A key released in another tab may never send keyup to this window.
    window.addEventListener('blur', () => {
      this.#focused = false;
      this.reset();
    });
    window.addEventListener('focus', () => {
      this.#focused = true;
    });
  }

  get menu() {
    return this.#menu;
  }

  set menu(value) {
    if (this.#menu === value) return;
    this.#menu = value;
    this.reset();
  }

  get sharedKeyboard() {
    return this.#assignment?.[0] === 'keyboard' && this.#assignment[1] === 'keyboard';
  }

  options() {
    return [
      { id: 'keyboard', label: 'Keyboard' },
      ...Array.from(this.#pads, ([id, pad]) => ({ id, label: pad.name + ' ' + (Number(id.slice(3)) + 1) })),
      { id: 'cpu', label: 'CPU' },
    ];
  }

  assign(p1, p2) {
    const next = [p1, p2];
    if (next.some((id) => id !== 'keyboard' && id !== 'cpu' && !this.#pads.has(id))) return false;
    if (p1 === p2 && this.#pads.has(p1)) return false;
    this.#assignment = next;
    this.reset();
    return true;
  }

  #source(side) {
    if (this.#assignment) return this.#assignment[side];
    return side === 1 ? 'cpu' : (this.#pads.keys().next().value ?? 'keyboard');
  }

  // The on-screen controls can replace one keyboard seat, never a gamepad or shared keyboard.
  touchSide() {
    if (this.sharedKeyboard) return -1;
    if (this.#source(0) === 'keyboard') return 0;
    return this.#source(1) === 'keyboard' ? 1 : -1;
  }

  device(side = 0) {
    const id = this.#source(side);
    if (id === 'cpu') return 'CPU';
    if (id === 'keyboard') return this.sharedKeyboard && side === 1 ? 'keyboard2' : 'keyboard';
    return this.#pads.get(id)?.name ?? 'Gamepad';
  }

  layout(side = 0) {
    if (this.sharedKeyboard) return side === 0 ? layouts.keyboard1 : layouts.keyboard2;
    const device = this.device(side);
    return device === 'Gamepad' ? layouts.Xbox : (layouts[device] ?? layouts.keyboard);
  }

  #key(code) {
    if (this.menu) return [0, menuKeys[code]];
    if (this.training && trainingKeys[code]) return [0, trainingKeys[code]];
    if (code === 'KeyN') return [0, 'music'];
    const side = this.#assignment?.indexOf('keyboard') ?? 0;
    if (code === 'Escape' || code === 'KeyC' || code === 'KeyH')
      return [Math.max(0, side), code === 'Escape' ? 'pause' : menuKeys[code]];
    if (this.sharedKeyboard) return split[0][code] ? [0, split[0][code]] : [1, split[1][code]];
    return side < 0 ? [] : [side, normal[code]];
  }

  held(action, side = 0) {
    return this.#actions[side].has(action);
  }

  // A slow frame can span both edges of a parry. Sample each fixed tick on
  // the performance.now() clock, leaving untimed UI reads instantaneous.
  state(side = 0, timeMs) {
    let actions = this.#actions[side];
    if (timeMs !== undefined) {
      const history = this.#history[side];
      let index = history.length - 1;
      while (index >= 0 && history[index].time > timeMs) index--;
      actions = history[index]?.actions ?? released;
    }
    return {
      axis: +actions.has('right') - actions.has('left'),
      down: actions.has('down'),
      guard: actions.has('guard') || actions.has('rally'),
      // The dedicated Second Wind button simulates a chord, not a tap
      // of Guard. Only the latter can deflect a hit during a beam charge.
      ...(actions.has('rally') && !actions.has('guard') && { rallyOnly: true }),
      modifier: actions.has('modifier') || actions.has('rally'),
      // The attack queue receives presses immediately, including a charged Honk.
      special: this.held('special', side),
    };
  }

  attachTouch(root) {
    const buttons = [...root.querySelectorAll('[data-action]')];
    const directions = new Set(buttons.filter((b) => ['left', 'down', 'right'].includes(b.dataset.action)));
    // Each finger owns its own pointer. Two fingers can share a button,
    // so its highlight stays on until the last one leaves.
    const hold = (touch, button, timeMs) => {
      const old = touch.button;
      if (old === button) return;
      touch.button = button;
      if (old && ![...this.#touches.values()].some((t) => t.button === old)) old.classList.remove('pressed');
      button?.classList.add('pressed');
      this.#update(timeMs);
    };
    for (const button of buttons) {
      button.onpointerdown = (event) => {
        event.preventDefault();
        if (!this.#focused || this.menu || this.#touches.has(event.pointerId)) return;
        const side = this.touchSide();
        if (side === -1) return;
        button.setPointerCapture(event.pointerId);
        const touch = { origin: button, button: null, side };
        this.#touches.set(event.pointerId, touch);
        hold(touch, button, event.timeStamp);
      };
      // Capture stays on the original key. Only the direction follows the thumb.
      if (directions.has(button)) {
        button.onpointermove = (event) => {
          const touch = this.#touches.get(event.pointerId);
          if (touch?.origin !== button) return;
          // CSS rotation is already applied to viewport hit testing and bounds.
          // Keep these in pointer coordinates even in manual sideways mode.
          const { clientX: x, clientY: y } = event;
          const hit = root.ownerDocument.elementFromPoint(x, y);
          const next = hit?.closest('[data-action]');
          // The pressed style moves the key 2px. Keep a stationary thumb on
          // that edge from releasing and re-pressing the key (a false dash).
          if (!next && touch.button) {
            const box = touch.button.getBoundingClientRect();
            if (x >= box.left - 2 && x <= box.right + 2 && y >= box.top - 2 && y <= box.bottom + 2) return;
          }
          hold(touch, directions.has(next) ? next : null, event.timeStamp);
        };
      }
      const release = (event) => {
        const touch = this.#touches.get(event.pointerId);
        if (touch?.origin !== button) return;
        this.#touches.delete(event.pointerId);
        hold(touch, null, event.timeStamp);
      };
      button.onpointerup = button.onpointercancel = button.onlostpointercapture = release;
    }
  }

  #clearTouches() {
    for (const [id, { origin, button }] of this.#touches) {
      this.#touches.delete(id);
      button?.classList.remove('pressed');
      if (origin.hasPointerCapture?.(id)) origin.releasePointerCapture(id);
    }
  }

  reset() {
    this.#keys.clear();
    this.#clearTouches();
    this.#actions = [new Set(), new Set()];
    this.#history = [[], []];
    // A held confirm must be released before it can become a jump.
    for (const pad of this.#pads.values()) pad.blocked = new Set(pad.buttons);
  }

  #update(timeMs) {
    // Rebuild the union of all held controls on each side. Releasing the
    // D-pad while the stick still points left must keep the fighter moving.
    const previous = this.#actions;
    const active = [new Set(), new Set()];
    for (const [side, action] of this.#keys.values()) active[side].add(action);
    const watching = !this.menu && this.#assignment?.every((id) => id === 'cpu');
    for (const [id, pad] of this.#pads) {
      if (watching) {
        if (pad.buttons.has(9) && !pad.blocked.has(9)) active[0].add('pause');
        continue;
      }
      const side = this.menu ? 0 : (this.#assignment?.indexOf(id) ?? (id === this.#source(0) ? 0 : -1));
      if (side < 0) continue;
      const layout = this.menu ? menuPad : this.training ? trainingPad : matchPad;
      // One poll can contain a diagonal and its finishing attack. Publish the
      // direction edges first, even when the face button has a lower index.
      if (!this.menu) {
        for (const index of [13, 14, 15, 12]) {
          const dir = nav[index];
          if (
            (pad.buttons.has(index) && !pad.blocked.has(index)) ||
            (pad.buttons.has(dir) && !pad.blocked.has(dir))
          ) active[side].add(dir);
        }
      }
      for (const button of pad.buttons) {
        if (pad.blocked.has(button)) continue;
        if ((button === 'prevLesson' || button === 'nextLesson') && layout !== trainingPad) continue;
        const action = typeof button === 'string' ? button : layout[button];
        if (action) active[side].add(action);
      }
    }
    for (const { side, button } of this.#touches.values()) {
      if (button) active[side].add(button.dataset.action);
    }
    // Publish both sets before callbacks so simultaneous modifiers work. A
    // callback can change menus and cancel the remaining edges on either side.
    this.#actions = active;
    if (!this.menu) {
      // Old WebKit timestamps use epoch milliseconds. Both pads share one poll time.
      if (timeMs > 1e12) timeMs -= performance.timeOrigin;
      for (const side of [0, 1]) {
        if (!heldInputs.some((key) => active[side].has(key) !== previous[side].has(key))) continue;
        if (!Number.isFinite(timeMs)) timeMs = performance.now();
        const history = this.#history[side];
        const time = Math.max(history[history.length - 1]?.time ?? 0, timeMs);
        // Sets are replaced on every update. Retain only a bounded list of changes.
        history.push({ time, actions: active[side] });
        if (history.length > 64) history.shift();
      }
    }
    for (const side of [0, 1]) {
      for (const action of active[side]) {
        if (this.#actions !== active) return;
        if (!previous[side].has(action)) this.press(action, side);
      }
    }
  }

  poll() {
    // Browsers expose a snapshot on each poll. Matching by slot and device
    // ID lets a replacement pad start fresh even if it reuses a slot.
    const next = new Map();
    for (const pad of connectedPads()) {
      if (!pad || pad.connected === false || !Number.isInteger(pad.index) || pad.index < 0 || pad.index > 3)
        continue;
      const id = 'pad' + pad.index;
      const old = this.#pads.get(id);
      const previous = old?.id === pad.id ? old : null;
      const state = readPad(pad, previous);
      next.set(id, state);
      // Include triggers and stick clicks with no menu command. A held
      // button or the initial snapshot of a newly connected pad isn't a press.
      if (this.menu && previous && this.#focused) {
        for (const button of state.buttons) {
          if (!previous.buttons.has(button)) {
            this.menuActivity();
            break;
          }
        }
      }
    }
    const changed =
      next.size !== this.#pads.size || [...next].some(([id, pad]) => this.#pads.get(id)?.id !== pad.id);
    if (!changed && !next.size) return;
    const lost = changed
      ? [0, 1].filter((side) => {
          const id = this.#source(side);
          return this.#pads.has(id) && next.get(id)?.id !== this.#pads.get(id).id;
        })
      : [];
    this.#pads = next;
    if (changed && this.#touches.size && this.touchSide() === -1) {
      // An auto-selected gamepad can hide the pad while a thumb is still down.
      this.#clearTouches();
      this.#update();
    }
    if (changed) this.connected(next.values().next().value?.name ?? '', lost);
    if (!this.#focused) this.reset();
    else this.#update();
  }
}
