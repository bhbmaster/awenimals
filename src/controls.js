const KEYS = {
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyI: 'skill',
  KeyJ: 'light',
  KeyK: 'heavy',
  KeyL: 'special',
  Enter: 'confirm',
  NumpadEnter: 'confirm',
  KeyC: 'help',
  KeyR: 'random',
  KeyF: 'difficulty',
  Tab: 'target',
  KeyQ: 'stagePrev',
  KeyE: 'stageNext',
};

// Standard Gamepad API button indices, shared by Xbox and PlayStation controllers.
const NAV = { 9: 'pause', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
const MENU = {
  ...NAV,
  0: 'confirm',
  1: 'back',
  2: 'random',
  3: 'target',
  4: 'stagePrev',
  5: 'stageNext',
};
const MATCH = {
  ...NAV,
  0: 'up',
  1: 'special',
  2: 'light',
  3: 'heavy',
  4: 'guard',
  5: 'skill',
  6: 'modifier',
};

function controllerName(id) {
  if (/x[ -]?box|xinput|045e/i.test(id)) return 'Xbox';
  if (/playstation|dual ?(shock|sense)|\bps[345]\b|054c|sony|^wireless controller$/i.test(id))
    return 'PlayStation';
  return 'Gamepad';
}

function firstController() {
  try {
    for (const pad of navigator.getGamepads?.() ?? []) {
      if (pad && pad.connected !== false) return pad;
    }
  } catch {
    // A page's permissions policy can disable gamepad access. Keep keyboard input.
  }
  return null;
}

export class Controls {
  #menu = true;
  #focused = true;
  #keys = new Map();
  #buttons = new Set();
  #blocked = new Set();
  #actions = new Set();
  #device = null;

  constructor(press, connected = () => {}) {
    this.press = press;
    this.connected = connected;
    window.addEventListener('keydown', (event) => {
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
      let action = KEYS[code];
      if (code === 'Escape') action = this.menu ? 'back' : 'pause';
      if (code === 'Space') action = this.menu ? 'confirm' : 'guard';
      if (!this.menu && (code === 'ShiftLeft' || code === 'ShiftRight')) action = 'modifier';
      if (!action) return;
      // Also cancel key repeats so Enter/Space cannot activate a focused button twice.
      event.preventDefault();
      if (!this.#focused || event.repeat || this.#keys.has(code)) return;
      this.#keys.set(code, action);
      this.#update();
    });
    window.addEventListener('keyup', (event) => {
      if (!this.#keys.delete(event.code)) return;
      event.preventDefault();
      this.#update();
    });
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

  held(action) {
    return this.#actions.has(action);
  }

  reset() {
    this.#keys.clear();
    this.#actions.clear();
    // A held confirm button must be released before it can become a jump.
    this.#blocked = new Set(this.#buttons);
  }

  #update() {
    const previous = this.#actions;
    const active = new Set(this.#keys.values());
    const layout = this.menu ? MENU : MATCH;
    for (const button of this.#buttons) {
      if (this.#blocked.has(button)) continue;
      const action = typeof button === 'string' ? button : layout[button];
      if (action) active.add(action);
    }
    // Merge equivalent inputs before firing once per rising edge. A press
    // callback may reset the controls and cancel the rest of this frame.
    this.#actions = active;
    for (const action of active) {
      if (!previous.has(action)) this.press(action);
    }
  }

  poll() {
    const pad = firstController();
    const device = pad ? pad.index + '/' + pad.id : null;
    if (device !== this.#device) {
      this.#device = device;
      this.#buttons.clear();
      this.#blocked.clear();
      this.#update();
      this.connected(pad ? controllerName(pad.id) : '');
    }
    if (!pad) return;

    const buttons = new Set();
    for (let i = 0; i < 16; i++) {
      const button = pad.buttons?.[i];
      const threshold = i === 6 && this.#buttons.has(i) ? 0.3 : 0.5;
      if (button?.pressed || button?.value > threshold) buttons.add(i);
    }
    // Separate engage/release thresholds prevent jitter near the dead zone.
    const stick = (direction, amount) => {
      if (amount > (this.#buttons.has(direction) ? 0.33 : 0.55)) buttons.add(direction);
    };
    const [x, y] = pad.axes ?? [];
    stick('left', -x);
    stick('right', x);
    stick('up', -y);
    stick('down', y);
    this.#buttons = buttons;
    if (!this.#focused) {
      this.reset();
      return;
    }
    for (const button of this.#blocked) {
      if (!buttons.has(button)) this.#blocked.delete(button);
    }
    this.#update();
  }
}
