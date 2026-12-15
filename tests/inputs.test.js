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
