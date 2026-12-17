import test from 'node:test';
import assert from 'node:assert/strict';
import { Controls } from '../src/controls.js';
import { layouts } from '../src/inputs.js';

function rig(t, menuActivity) {
  const target = new EventTarget();
  const events = [],
    labels = [],
    pads = [];
  const fake = { window: target, navigator: { getGamepads: () => pads } };
  for (const [name, value] of Object.entries(fake)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (old) Object.defineProperty(globalThis, name, old);
      else delete globalThis[name];
    });
  }
  const controls = new Controls(
    (action) => events.push(action),
    (name) => labels.push(name),
    menuActivity,
  );
  function key(type, code, props = {}) {
    const event = new Event(type, { cancelable: true });
    target.dispatchEvent(Object.assign(event, { code }, props));
    return event.defaultPrevented;
  }
  function connect(id = 'Xbox Wireless Controller') {
    const pad = {
      index: 1,
      id,
      connected: true,
      axes: [0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    };
    pads.splice(0, pads.length, null, pad);
    controls.poll();
    return pad;
  }
  return { controls, events, labels, key, pads, connect };
}

test('menu countdown sees new unbound key and trigger presses without stealing navigation', (t) => {
  let presses = 0;
  const { controls, events, key, connect } = rig(t, () => presses++);
  const pad = connect();
  assert.equal(presses, 0);
  assert.equal(key('keydown', 'KeyJ'), false);
  key('keydown', 'KeyJ', { repeat: true });
  key('keyup', 'KeyJ');
  assert.equal(presses, 1);
  pad.buttons[7].pressed = true;
  controls.poll();
  controls.poll();
  assert.equal(presses, 2);
  assert.deepEqual(events, []);
  pad.buttons[15].pressed = true;
  controls.poll();
  assert.equal(presses, 3);
  assert.deepEqual(events, ['right']);
  controls.menu = false;
  key('keydown', 'KeyJ');
  controls.menu = true;
  controls.poll();
  assert.equal(presses, 3);
});

test('practice shortcuts leave roster random and shared-keyboard attacks intact', (t) => {
  const { controls, events, key, connect } = rig(t);
  controls.training = true;
  key('keydown', 'KeyR');
  controls.menu = false;
  key('keydown', 'KeyT');
  key('keyup', 'KeyT');
  key('keydown', 'KeyR');
  key('keyup', 'KeyR');
  const pad = connect();
  for (const button of [10, 11]) {
    pad.buttons[button].pressed = true;
    controls.poll();
  }
  controls.training = false;
  controls.assign('keyboard', 'keyboard');
  key('keydown', 'KeyT');
  key('keydown', 'KeyR');
  assert.deepEqual(events, ['random', 'demo', 'reset', 'demo', 'reset', 'special', 'skill']);
});

test('Q and E browse lessons during practice, arenas in the menu and nothing in a fight', (t) => {
  const { controls, events, key } = rig(t);
  controls.training = true;
  for (const menu of [true, false]) {
    controls.menu = menu;
    for (const code of ['KeyQ', 'KeyE']) {
      key('keydown', code);
      key('keydown', code, { repeat: true });
      key('keyup', code);
    }
  }
  controls.training = false;
  for (const code of ['KeyQ', 'KeyE']) assert.equal(key('keydown', code), false);
  assert.deepEqual(events, ['stagePrev', 'stageNext', 'prevLesson', 'nextLesson']);
});

test('keyboard emits once per action, cancels native clicks and preserves browser shortcuts', (t) => {
  const { controls, events, key } = rig(t);
  assert.equal(key('keydown', 'Enter'), true);
  assert.equal(key('keydown', 'Enter', { repeat: true }), true);
  assert.equal(key('keyup', 'Enter'), true);
  assert.equal(key('keydown', 'KeyR', { metaKey: true }), false);
  assert.equal(key('keydown', 'KeyZ'), false);
  // Stats has a roster shortcut. During shared play this remains P1's ranged attack.
  assert.equal(key('keydown', 'KeyY'), true);
  assert.equal(key('keyup', 'KeyY'), true);
  assert.equal(key('keydown', 'KeyO'), false);
  for (const code of ['Space', 'Escape', 'Tab', 'KeyQ', 'KeyE', 'KeyH', 'KeyC', 'KeyR', 'KeyF']) {
    key('keydown', code);
    key('keyup', code);
  }
  assert.deepEqual(events, [
    'confirm',
    'stats',
    'confirm',
    'back',
    'target',
    'stagePrev',
    'stageNext',
    'basics',
    'help',
    'random',
    'difficulty',
  ]);
  controls.menu = false;
  events.length = 0;
  for (const code of [
    'KeyA',
    'ArrowLeft',
    'KeyD',
    'KeyW',
    'Space',
    'KeyS',
    'ShiftLeft',
    'ShiftRight',
    'KeyI',
    'KeyJ',
    'KeyK',
    'KeyL',
    'Escape',
  ]) {
    key('keydown', code);
  }
  assert.deepEqual(events, [
    'left',
    'right',
    'up',
    'guard',
    'down',
    'modifier',
    'skill',
    'light',
    'heavy',
    'special',
    'pause',
  ]);
  key('keyup', 'ShiftRight');
  assert.equal(controls.held('modifier'), true);
  key('keyup', 'ShiftLeft');
  assert.equal(controls.held('modifier'), false);
  key('keyup', 'KeyA');
  assert.equal(controls.held('left'), true);
  key('keyup', 'ArrowLeft');
  assert.equal(controls.held('left'), false);
});

test('standard face buttons, shoulders, start and D-pad use the correct layout', (t) => {
  const { controls, events, labels, connect } = rig(t);
  const pad = connect('Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)');
  for (const menu of [true, false]) {
    controls.menu = menu;
    events.length = 0;
    for (const index of [0, 1, 2, 3, 4, 5, 6, 7, 9, 12, 13, 14, 15]) {
      pad.buttons[index].pressed = true;
      for (let i = 0; i < 10; ++i) controls.poll();
      pad.buttons[index].pressed = false;
      controls.poll();
    }
    const expected = menu
      ? ['confirm', 'back', 'random', 'target', 'stagePrev', 'stageNext']
      : ['up', 'special', 'light', 'heavy', 'guard', 'skill', 'modifier', 'range'];
    assert.deepEqual(events, [...expected, 'pause', 'up', 'down', 'left', 'right']);
  }
  assert.deepEqual(labels, ['PlayStation']);
});

test('stick hysteresis suppresses repeat presses across dead-zone jitter and D-pad aliases', (t) => {
  const { controls, events, connect } = rig(t);
  const pad = connect();
  for (const x of [0.2, 0.49, 0.7, 0.42, 0.6, 0.9]) {
    pad.axes[0] = x;
    controls.poll();
  }
  pad.buttons[15].pressed = true;
  pad.axes[0] = 0;
  controls.poll();
  assert.equal(controls.held('right'), true);
  pad.buttons[15].pressed = false;
  pad.axes = [-0.95, -0.75];
  controls.poll();
  assert.equal(controls.held('right'), false);
  pad.axes = [0, 0.9];
  controls.poll();
  assert.deepEqual(events, ['right', 'left', 'up', 'down']);
});

test('accepting a menu choice never leaks into a fight as a jump or special', (t) => {
  const { controls, events, connect } = rig(t);
  const pad = connect();
  controls.press = (action) => {
    events.push(action);
    if (action === 'confirm') controls.menu = false;
  };
  pad.buttons[0].pressed = pad.buttons[1].pressed = true;
  controls.poll();
  controls.poll();
  assert.deepEqual(events, ['confirm']);
  assert.equal(controls.held('up'), false);
  pad.buttons[0].pressed = pad.buttons[1].pressed = false;
  controls.poll();
  pad.buttons[0].pressed = true;
  controls.poll();
  assert.deepEqual(events, ['confirm', 'up']);
});

test('reset and blur release actions, block held buttons and ignore background presses', (t) => {
  const { controls, events, key, connect } = rig(t);
  const pad = connect();
  controls.menu = false;
  key('keydown', 'KeyS');
  pad.buttons[13].pressed = true;
  controls.poll();
  key('keyup', 'KeyS');
  assert.equal(controls.held('down'), true);
  controls.reset();
  controls.poll();
  assert.equal(controls.held('down'), false);
  key('keydown', 'KeyA');
  window.dispatchEvent(new Event('blur'));
  assert.equal(controls.held('left'), false);
  pad.buttons[2].pressed = true;
  controls.poll();
  window.dispatchEvent(new Event('focus'));
  controls.poll();
  assert.deepEqual(events, ['down', 'left']);
  pad.buttons[2].pressed = false;
  controls.poll();
  pad.buttons[2].pressed = true;
  controls.poll();
  assert.equal(controls.held('light'), true);
  assert.deepEqual(events, ['down', 'left', 'light']);
});

test('disconnects release only controller actions, report label changes, and tolerate unavailable access', (t) => {
  const { controls, labels, connect, pads, key } = rig(t);
  const pad = connect();
  key('keydown', 'KeyA');
  pad.buttons[13].pressed = true;
  controls.poll();
  assert.equal(controls.held('down'), true);
  pad.connected = false;
  controls.poll();
  assert.equal(controls.held('down'), false);
  assert.equal(controls.held('left'), true);
  connect('Generic USB');
  pads.length = 0;
  navigator.getGamepads = () => {
    throw new Error('Gamepad API disabled');
  };
  controls.poll();
  delete navigator.getGamepads;
  controls.poll();
  assert.deepEqual(labels, ['Xbox', '', 'Gamepad', '']);
});

test('duck, jump, guard and modified skill have separate keyboard inputs', (t) => {
  const { controls, events, key } = rig(t);
  controls.menu = false;
  key('keydown', 'KeyS');
  key('keydown', 'ArrowDown');
  assert.equal(controls.held('guard'), false);
  key('keydown', 'Space');
  assert.equal(controls.held('up'), false);
  key('keyup', 'KeyS');
  key('keyup', 'ArrowDown');
  assert.equal(controls.held('down'), false);
  assert.equal(controls.held('guard'), true);
  key('keyup', 'Space');
  key('keydown', 'ShiftRight');
  key('keydown', 'KeyI', { shiftKey: true });
  assert.equal(controls.held('modifier'), true);
  assert.equal(controls.held('skill'), true);
  key('keyup', 'KeyI');
  key('keyup', 'ShiftRight');
  key('keydown', 'ArrowUp');
  assert.deepEqual(events, ['down', 'guard', 'modifier', 'skill', 'up']);
});

for (const id of ['Xbox Wireless Controller', 'DualSense Wireless Controller']) {
  test(id + ' browses practice with one right-stick tilt per lesson and keeps combat controls', (t) => {
    const { controls, connect, events } = rig(t);
    const pad = connect(id);
    function tilt(x) {
      pad.axes[2] = x;
      controls.poll();
    }
    // Practice resets input state when changing lessons. A held stick must
    // cross back into its dead zone before repeating the same direction.
    controls.press = (action) => {
      events.push(action);
      if (action === 'prevLesson' || action === 'nextLesson') controls.reset();
    };
    controls.training = true;
    tilt(1);
    controls.menu = false;
    for (const x of [1, 0, -0.6, -1, -0.42, -0.99, 0, 0.93, 1, 0]) tilt(x);
    assert.deepEqual(events, ['prevLesson', 'nextLesson']);
    assert.equal(controls.state().axis, 0);
    for (const button of [4, 5, 10, 11, 14, 15]) {
      pad.buttons[button].pressed = true;
      controls.poll();
      pad.buttons[button].pressed = false;
      controls.poll();
    }
    controls.training = false;
    tilt(-1);
    tilt(1);
    assert.deepEqual(events.slice(2), ['guard', 'skill', 'demo', 'reset', 'left', 'right']);
  });

  test(id + ' fires range once per trigger pull and reads simultaneous modifiers', (t) => {
    const { controls, connect } = rig(t);
    const pad = connect(id);
    const shots = [];
    controls.press = (action, side) => {
      if (action === 'range') shots.push([side, controls.held('modifier', side)]);
    };
    controls.menu = false;
    assert.equal(controls.layout()[10], id.startsWith('Xbox') ? 'RT' : 'R2');
    pad.buttons[6].value = 0.88;
    for (const value of [0.4, 0.75, 0.44, 0.62, 0.35, 0.49]) {
      pad.buttons[7].value = value;
      controls.poll();
    }
    assert.deepEqual(shots, [[0, true]]);
    assert.equal(controls.held('range'), true);
    pad.buttons[7].value = 0.2;
    pad.buttons[6].value = 0;
    controls.poll();
    assert.equal(controls.held('range'), false);
    pad.buttons[7].value = 1;
    controls.poll();
    assert.deepEqual(shots, [[0, true], [0, false]]);
  });

  test(id + ' can duck, guard and combine the left trigger with skill', (t) => {
    const { controls, events, connect } = rig(t);
    const pad = connect(id);
    controls.menu = false;
    pad.axes[1] = 0.92;
    controls.poll();
    assert.equal(controls.held('down'), true);
    assert.equal(controls.held('guard'), false);
    pad.buttons[13].pressed = true;
    pad.axes[1] = 0;
    controls.poll();
    assert.equal(controls.held('down'), true);
    assert.equal(controls.held('guard'), false);
    pad.buttons[13].pressed = false;
    pad.buttons[4].pressed = true;
    controls.poll();
    assert.equal(controls.held('guard'), true);
    assert.equal(controls.held('down'), false);
    pad.buttons[4].pressed = false;
    controls.press = (action) => {
      events.push(action);
      if (action === 'skill') assert.equal(controls.held('modifier'), true);
    };
    // Both buttons arrive in a single frame, then the trigger wavers.
    pad.buttons[5].pressed = true;
    for (const value of [0.76, 0.42, 0.65, 0.37]) {
      pad.buttons[6].value = value;
      controls.poll();
      assert.equal(controls.held('modifier'), true);
    }
    pad.buttons[6].value = 0.19;
    pad.buttons[5].pressed = false;
    controls.poll();
    assert.equal(controls.held('modifier'), false);
    assert.equal(controls.held('skill'), false);
    assert.deepEqual(events, ['down', 'guard', 'skill', 'modifier']);
  });
}

function padAt(pads, index, id) {
  pads[index] = {
    index,
    id,
    mapping: 'standard',
    connected: true,
    axes: [0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
  };
  return pads[index];
}

test('a pad must release inputs held at connection or reconnection before acting', (t) => {
  const { controls, events, pads } = rig(t);
  const pad = padAt(pads, 0, 'Xbox');
  pad.buttons[0].pressed = true;
  pad.axes[0] = 0.96;
  controls.poll();
  controls.poll();
  assert.deepEqual(events, []);
  pad.buttons[0].pressed = false;
  controls.poll();
  pad.buttons[0].pressed = true;
  controls.poll();
  assert.deepEqual(events, ['confirm']);
  pad.connected = false;
  controls.poll();
  pad.connected = true;
  controls.poll();
  assert.deepEqual(events, ['confirm']);
  pad.buttons[0].pressed = false;
  pad.axes[0] = 0;
  controls.poll();
  pad.buttons[0].pressed = true;
  pad.axes[0] = 0.96;
  controls.poll();
  assert.deepEqual(events, ['confirm', 'confirm', 'right']);
});

test('settings, navigation and confirmation are available from keyboard and every pad slot', (t) => {
  const { controls, key, pads, events } = rig(t);
  key('keydown', 'KeyM');
  key('keyup', 'KeyM');
  for (let i = 0; i < 4; i++) padAt(pads, i, i % 2 ? 'DualSense' : 'Xbox');
  controls.poll();
  assert.deepEqual(
    controls.options().map((device) => device.id),
    ['keyboard', 'pad0', 'pad1', 'pad2', 'pad3', 'cpu'],
  );
  assert.equal(new Set(controls.options().map((device) => device.label)).size, 6);
  for (const pad of pads) {
    for (const i of [8, 14, 15, 0, 1]) {
      pad.buttons[i].pressed = true;
      controls.poll();
      pad.buttons[i].pressed = false;
      controls.poll();
    }
  }
  assert.deepEqual(events, [
    'settings',
    ...pads.flatMap(() => ['settings', 'left', 'right', 'confirm', 'back']),
  ]);
});

test('two keyboards share one physical keyboard without leaking movement, guard or modifiers', (t) => {
  const { controls, key } = rig(t);
  const moves = [];
  controls.press = (action, side) => moves.push([action, side]);
  assert.equal(controls.assign('keyboard', 'keyboard'), true);
  controls.menu = false;
  assert.equal(controls.sharedKeyboard, true);
  assert.deepEqual(controls.layout(0), ['A D', 'W', 'S', 'Space', 'L Shift', 'F', 'G', 'R', 'T', 'Esc', 'Y']);
  assert.deepEqual(controls.layout(1), ['← →', '↑', '↓', 'Enter', 'R Shift', 'J', 'K', 'I', 'L', 'Esc', 'O']);
  for (const code of ['KeyA', 'ArrowRight', 'KeyS', 'ShiftRight', 'Space', 'KeyR', 'KeyL']) {
    key('keydown', code);
  }
  assert.deepEqual(controls.state(0), { axis: -1, down: true, guard: true, modifier: false, special: false });
  assert.deepEqual(controls.state(1), { axis: 1, down: false, guard: false, modifier: true, special: true });
  assert.deepEqual(moves.slice(-2), [
    ['skill', 0],
    ['special', 1],
  ]);
  controls.reset();
  moves.length = 0;
  for (const code of ['ShiftLeft', 'Enter', 'KeyF', 'KeyG', 'KeyT', 'KeyJ', 'KeyK', 'KeyI', 'KeyY', 'KeyO'])
    key('keydown', code);
  assert.deepEqual(moves, [
    ['modifier', 0],
    ['guard', 1],
    ['light', 0],
    ['heavy', 0],
    ['special', 0],
    ['light', 1],
    ['heavy', 1],
    ['skill', 1],
    ['range', 0],
    ['range', 1],
  ]);
});

test('a solo keyboard keeps the normal bindings on either side and a CPU ignores movement', (t) => {
  const { controls, key } = rig(t);
  controls.menu = false;
  for (const side of [0, 1]) {
    const pair = ['cpu', 'cpu'];
    pair[side] = 'keyboard';
    assert.equal(controls.assign(...pair), true);
    assert.equal(controls.device(side), 'keyboard');
    assert.equal(controls.device(1 - side), 'CPU');
    assert.deepEqual(controls.layout(side).slice(5, 9), ['J', 'K', 'I', 'L']);
    assert.equal(controls.layout(side)[10], 'O');
    for (const code of ['KeyD', 'KeyS', 'KeyI', 'KeyL', 'ShiftRight', 'Space', 'KeyO']) key('keydown', code);
    assert.equal(controls.held('range', side), true);
    assert.equal(controls.held('range', 1 - side), false);
    assert.deepEqual(controls.state(side), {
      axis: 1,
      down: true,
      guard: true,
      modifier: true,
      special: true,
    });
    assert.deepEqual(controls.state(1 - side), {
      axis: 0,
      down: false,
      guard: false,
      modifier: false,
      special: false,
    });
    assert.equal(controls.held('skill', side), true);
    assert.equal(controls.held('skill', 1 - side), false);
  }
});

test('two pads report simultaneous chords on their own fighter, ignoring unassigned controllers', (t) => {
  const { controls, pads, key } = rig(t);
  const unassigned = padAt(pads, 0, 'Other');
  const xbox = padAt(pads, 1, 'Xbox Wireless Controller');
  const ps = padAt(pads, 3, 'DualSense Wireless Controller');
  controls.poll();
  assert.equal(controls.assign('pad3', 'pad1'), true);
  assert.equal(controls.assign('pad1', 'pad1'), false);
  assert.equal(controls.assign('pad0', 'pad2'), false);
  assert.equal(controls.device(0), 'PlayStation');
  assert.equal(controls.layout(0)[7], 'R1');
  assert.equal(controls.layout(1)[7], 'RB');
  const hits = [];
  controls.press = (action, side) => {
    if (action === 'skill') hits.push([side, controls.held('modifier', side), controls.held('down', side)]);
  };
  controls.menu = false;
  unassigned.buttons[4].pressed = true;
  key('keydown', 'KeyL');
  xbox.buttons[5].pressed = ps.buttons[5].pressed = true;
  xbox.buttons[6].value = 0.8;
  ps.buttons[13].pressed = true;
  ps.axes[0] = -0.9;
  xbox.axes[0] = 0.9;
  controls.poll();
  controls.poll();
  assert.deepEqual(hits, [
    [0, false, true],
    [1, true, false],
  ]);
  assert.deepEqual(controls.state(0), {
    axis: -1,
    down: true,
    guard: false,
    modifier: false,
    special: false,
  });
  assert.deepEqual(controls.state(1), { axis: 1, down: false, guard: false, modifier: true, special: false });
});

test('unplugging a pad releases its side only, leaving the assigned keyboard intact', (t) => {
  const { controls, connect, key } = rig(t);
  const pad = connect();
  const changes = [];
  controls.connected = (label, lost) => changes.push([label, lost]);
  controls.assign('pad1', 'keyboard');
  controls.menu = false;
  key('keydown', 'KeyI');
  pad.buttons[5].pressed = true;
  controls.poll();
  assert.equal(controls.held('skill', 0), true);
  pad.connected = false;
  controls.poll();
  assert.equal(controls.held('skill', 0), false);
  assert.equal(controls.held('skill', 1), true);
  assert.deepEqual(changes, [['', [0]]]);
  assert.equal(controls.assign('pad1', 'keyboard'), false);
  pad.connected = true;
  pad.buttons[5].pressed = false;
  controls.poll();
  assert.equal(controls.device(0), 'Xbox');
  assert.deepEqual(changes.at(-1), ['Xbox', []]);
});

test('CPU spectators can pause with Escape or any controller without sending fighter inputs', (t) => {
  const { controls, key, events, pads } = rig(t);
  const pad = padAt(pads, 3, 'DualSense');
  controls.poll();
  assert.equal(controls.assign('cpu', 'cpu'), true);
  controls.menu = false;
  key('keydown', 'KeyJ');
  key('keydown', 'Escape');
  key('keyup', 'Escape');
  pad.buttons[2].pressed = true;
  pad.axes[1] = -0.91;
  pad.buttons[9].pressed = true;
  controls.poll();
  controls.poll();
  assert.deepEqual(events, ['pause', 'pause']);
  assert.equal(controls.held('up'), false);
  controls.menu = true;
  controls.poll();
  assert.deepEqual(events, ['pause', 'pause']);
});

test('touch and the C guide follow the keyboard seat when paired with a controller', (t) => {
  const { controls, key, pads } = rig(t);
  const presses = [];
  controls.press = (action, side) => presses.push([action, side]);
  const button = {
    dataset: { action: 'skill' },
    setPointerCapture() {},
    classList: { add() {}, remove() {} },
  };
  const pointer = { pointerId: 1, preventDefault() {} };
  controls.attachTouch({ querySelectorAll: () => [button] });
  controls.menu = false;
  assert.equal(controls.touchSide(), 0);
  padAt(pads, 0, 'DualSense');
  padAt(pads, 1, 'Xbox');
  controls.poll();
  assert.equal(controls.touchSide(), -1);
  for (const side of [1, 0]) {
    const seats = ['pad0', 'pad0'];
    seats[side] = 'keyboard';
    assert.ok(controls.assign(...seats));
    assert.equal(controls.touchSide(), side);
    button.onpointerdown(pointer);
    assert.equal(controls.held('skill', side), true);
    assert.equal(controls.held('skill', 1 - side), false);
    button.onpointerup(pointer);
    key('keydown', 'KeyC');
    key('keyup', 'KeyC');
    key('keydown', 'KeyH');
    key('keyup', 'KeyH');
    assert.deepEqual(presses.splice(0), [['skill', side], ['help', side], ['basics', side]]);
  }
  for (const seats of [['keyboard', 'keyboard'], ['cpu', 'cpu'], ['cpu', 'pad0'], ['pad0', 'pad1']]) {
    assert.ok(controls.assign(...seats));
    assert.equal(controls.touchSide(), -1);
    button.onpointerdown(pointer);
    assert.deepEqual(presses, []);
  }
});

test('touch follows the human side, preserves multiple contacts and clears every pressed style on reset', (t) => {
  const { controls } = rig(t);
  const buttons = ['down', 'skill'].map((action) => {
    const classes = new Set();
    return {
      dataset: { action },
      classes,
      setPointerCapture() {},
      classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) },
    };
  });
  controls.attachTouch({ querySelectorAll: () => buttons });
  controls.assign('cpu', 'keyboard');
  controls.menu = false;
  const touch = (pointerId) => ({ pointerId, preventDefault() {} });
  const [down, skill] = buttons;
  down.onpointerdown(touch(1));
  down.onpointerdown(touch(2));
  skill.onpointerdown(touch(3));
  down.onpointercancel(touch(1));
  assert.equal(controls.held('down', 1), true);
  assert.equal(controls.held('skill', 1), true);
  assert.equal(controls.held('down', 0), false);
  skill.onlostpointercapture(touch(3));
  assert.equal(controls.held('skill', 1), false);
  controls.reset();
  assert.ok(buttons.every((button) => !button.classes.size));
  assert.equal(controls.held('down', 1), false);
  controls.assign('cpu', 'cpu');
  skill.onpointerdown(touch(4));
  assert.equal(controls.held('skill'), false);
  assert.equal(controls.held('skill', 1), false);
});

function touchRig(controls, sideways = false) {
  const keys = ['left', 'down', 'right', 'guard', 'modifier', 'skill', 'special', 'up', 'flip', 'range'];
  const buttons = {};
  const captures = new Map();
  // A +90° CSS turn in a 390×844 portrait viewport. The movement row
  // runs down the physical screen and the pressed offset points left.
  const viewport = (x, y) => sideways ? [390 - y, x] : [x, y];
  for (const action of keys) {
    const classes = new Set();
    buttons[action] = {
      dataset: { action },
      classes,
      classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) },
      getBoundingClientRect() {
        const x = 44 + keys.indexOf(action) * 56;
        const [cx, cy] = viewport(x, 354 + (classes.has('pressed') ? 2 : 0));
        return { left: cx - 24, right: cx + 24, top: cy - 24, bottom: cy + 24 };
      },
      setPointerCapture(id) { captures.set(id, this); },
      hasPointerCapture(id) { return captures.get(id) === this; },
      releasePointerCapture(id) { captures.delete(id); },
    };
  }
  controls.attachTouch({
    querySelectorAll: () => Object.values(buttons),
    ownerDocument: {
      elementFromPoint(x, y) {
        // Hit a child icon inside a button, or leave the pad altogether.
        const hit = Object.values(buttons).find((button) => {
          const box = button.getBoundingClientRect();
          return x >= box.left && x < box.right && y >= box.top && y < box.bottom;
        });
        return hit ? { closest: () => hit } : null;
      },
    },
  });
  const pointer = (pointerId, over) => {
    const [clientX, clientY] = viewport(44 + keys.indexOf(over) * 56, 354);
    return { pointerId, clientX, clientY, preventDefault() {} };
  };
  controls.menu = false;
  return { buttons, pointer, captures };
}

test('manual sideways uses physical coordinates for a slide while a second thumb holds an attack', (t) => {
  const { controls, events } = rig(t);
  const { buttons, captures, pointer } = touchRig(controls, true);
  const { left, special } = buttons;
  left.onpointerdown(pointer(1, 'left'));
  // The physical right edge moved from 60 to 58 under the thumb.
  left.onpointermove({ ...pointer(1, 'left'), clientX: 59 });
  assert.equal(controls.state().axis, -1);
  left.onpointermove(pointer(1, 'left'));
  left.onpointermove(pointer(1, 'down'));
  assert.ok(controls.state().down);
  special.onpointerdown(pointer(2, 'special'));
  left.onpointermove(pointer(1, 'right'));
  assert.equal(controls.state().axis, 1);
  assert.equal(controls.state().special, true);
  left.onpointermove({ ...pointer(1, 'right'), clientX: 76 });
  assert.equal(controls.state().axis, 0);
  assert.equal(controls.state().special, true);
  assert.deepEqual(events, ['left', 'down', 'special', 'right']);
  controls.reset();
  assert.equal(captures.size, 0);
  left.onpointermove(pointer(1, 'left'));
  assert.equal(controls.state().axis, 0);
  assert.equal(controls.state().special, false);
});

test('touch range shares the human seat with Shift and releases independently on cancel', (t) => {
  const { controls, events } = rig(t);
  const { buttons, pointer } = touchRig(controls);
  controls.assign('cpu', 'keyboard');
  assert.equal(layouts.touch[10], 'Range');
  buttons.modifier.onpointerdown(pointer(1));
  buttons.range.onpointerdown(pointer(2));
  assert.deepEqual(events, ['modifier', 'range']);
  assert.equal(controls.held('range', 1), true);
  assert.equal(controls.held('range', 0), false);
  buttons.range.onpointercancel(pointer(2));
  assert.equal(controls.held('range', 1), false);
  assert.equal(controls.held('modifier', 1), true);
});

test('a captured thumb can steer, duck, move clear and return without lifting', (t) => {
  const { controls, events } = rig(t);
  const { buttons: { left, down, right, skill }, pointer } = touchRig(controls);
  controls.assign('cpu', 'keyboard');
  left.onpointerdown(pointer(1));
  left.onpointermove(pointer(1, 'down'));
  assert.equal(controls.state(1).axis, 0);
  assert.equal(controls.state(1).down, true);
  assert.ok(!left.classes.size && down.classes.has('pressed'));
  skill.onpointerdown(pointer(2));
  left.onpointermove(pointer(1, 'right'));
  left.onpointermove(pointer(1, 'right'));
  assert.equal(controls.state(1).axis, 1);
  assert.equal(controls.state(1).down, false);
  left.onpointermove(pointer(1, 'guard'));
  assert.equal(controls.state(1).axis, 0);
  assert.equal(controls.held('guard', 1), false);
  assert.ok(!right.classes.size);
  left.onpointermove(pointer(1, 'left'));
  left.onpointermove(pointer(1));
  assert.equal(controls.state(1).axis, 0);
  left.onpointermove(pointer(1, 'right'));
  left.onpointerup(pointer(1));
  assert.equal(controls.state(1).axis, 0);
  assert.equal(controls.held('skill', 1), true);
  assert.deepEqual(events, ['left', 'down', 'skill', 'right', 'left', 'right']);
});

test('sliding respects another finger on the same direction and keeps other keys captured', (t) => {
  const { controls } = rig(t);
  const { buttons, pointer } = touchRig(controls);
  const { left, right } = buttons;
  for (const action of ['guard', 'modifier', 'special', 'up', 'flip']) {
    buttons[action].onpointerdown(pointer(1));
    buttons[action].onpointermove?.(pointer(1, 'left'));
    assert.equal(controls.held(action), true);
    assert.equal(controls.held('left'), false);
    buttons[action].onpointerup(pointer(1));
  }
  left.onpointerdown(pointer(2));
  right.onpointerdown(pointer(3));
  left.onpointermove(pointer(2, 'right'));
  right.onpointercancel(pointer(3));
  assert.equal(controls.state().axis, 1);
  assert.ok(right.classes.has('pressed'));
  left.onlostpointercapture(pointer(2));
  assert.equal(controls.state().axis, 0);
  assert.ok(!right.classes.size);
  left.onpointermove(pointer(2, 'left'));
  assert.equal(controls.state().axis, 0);
});

test('automatic gamepad takeover clears only touch contacts, including a neutral slide', (t) => {
  const { controls, pads, key } = rig(t);
  const { buttons, pointer, captures } = touchRig(controls);
  key('keydown', 'Space');
  buttons.left.onpointerdown(pointer(1));
  buttons.left.onpointermove(pointer(1));
  buttons.down.onpointerdown(pointer(2));
  buttons.special.onpointerdown(pointer(3));
  const pad = padAt(pads, 0, 'DualSense');
  controls.poll();
  assert.equal(controls.touchSide(), -1);
  assert.equal(captures.size, 0);
  assert.ok(Object.values(buttons).every((button) => !button.classes.size));
  assert.deepEqual(controls.state(), { axis: 0, down: false, guard: true, modifier: false, special: false });
  pad.connected = false;
  controls.poll();
  buttons.left.onpointermove(pointer(1, 'right'));
  assert.equal(controls.state().axis, 0);
  controls.assign('keyboard', 'cpu');
  buttons.left.onpointerdown(pointer(1));
  pad.connected = true;
  controls.poll();
  assert.equal(controls.state().axis, -1);
  controls.reset();
  assert.equal(captures.size, 0);
  assert.equal(controls.state().axis, 0);
});
