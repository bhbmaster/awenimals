import test from 'node:test';
import assert from 'node:assert/strict';
import { Controls } from '../src/controls.js';

function rig(t) {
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

test('keyboard emits once per action, cancels native clicks and preserves browser shortcuts', (t) => {
  const { controls, events, key } = rig(t);
  assert.equal(key('keydown', 'Enter'), true);
  assert.equal(key('keydown', 'Enter', { repeat: true }), true);
  assert.equal(key('keyup', 'Enter'), true);
  assert.equal(key('keydown', 'KeyR', { metaKey: true }), false);
  assert.equal(key('keydown', 'KeyZ'), false);
  for (const code of ['Space', 'Escape', 'Tab', 'KeyQ', 'KeyE', 'KeyC', 'KeyR', 'KeyF']) {
    key('keydown', code);
    key('keyup', code);
  }
  assert.deepEqual(events, [
    'confirm',
    'confirm',
    'back',
    'target',
    'stagePrev',
    'stageNext',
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
    for (const index of [0, 1, 2, 3, 4, 5, 6, 9, 12, 13, 14, 15]) {
      pad.buttons[index].pressed = true;
      for (let i = 0; i < 10; ++i) controls.poll();
      pad.buttons[index].pressed = false;
      controls.poll();
    }
    const expected = menu
      ? ['confirm', 'back', 'random', 'target', 'stagePrev', 'stageNext']
      : ['up', 'special', 'light', 'heavy', 'guard', 'skill', 'modifier'];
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
  assert.deepEqual(controls.layout(0), ['A D', 'W', 'S', 'Space', 'L Shift', 'F', 'G', 'R', 'T', 'Esc']);
  assert.deepEqual(controls.layout(1), ['← →', '↑', '↓', 'Enter', 'R Shift', 'J', 'K', 'I', 'L', 'Esc']);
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
  for (const code of ['ShiftLeft', 'Enter', 'KeyF', 'KeyG', 'KeyT', 'KeyJ', 'KeyK', 'KeyI'])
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
    for (const code of ['KeyD', 'KeyS', 'KeyI', 'KeyL', 'ShiftRight', 'Space']) key('keydown', code);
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
    assert.deepEqual(presses.splice(0), [['skill', side], ['help', side]]);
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
