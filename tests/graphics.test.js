import test from 'node:test';
import assert from 'node:assert/strict';
import { presets, resolution, loadGraphics, saveGraphics, loadRayTracing, saveRayTracing, loadFps, saveFps } from '../src/graphics.js';
import { Inputs } from '../src/inputs.js';

function withPreferences(check) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const prefs = new Map();
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true, value: { getItem: k => prefs.get(k), setItem: (k, v) => prefs.set(k, v) },
    });
    check(prefs);
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
}

test('start at Max, remember a chosen quality, tolerate unavailable or outdated storage', () => {
  withPreferences((prefs) => {
    prefs.set('awenimals.lab.graphics', 'medium');
    prefs.set('awenimals.lab.rayTracing', 'on');
    assert.equal(loadRayTracing(), false);
    assert.equal(loadGraphics().id, 'max');
    for (const preset of presets) {
      saveGraphics(preset);
      assert.equal(loadGraphics(), preset);
    }
    assert.equal(prefs.get('awenimals.lab.graphics'), 'medium');
    prefs.set('awenimals.graphics', 'legacy');
    prefs.set('awenimals.rayTracing', 'invalid');
    assert.equal(loadGraphics().id, 'max');
    assert.equal(loadRayTracing(), false);
    Object.defineProperty(globalThis, 'localStorage', { get() { throw new Error('Storage unavailable'); } });
    assert.equal(loadGraphics().id, 'max');
    assert.equal(loadGraphics('medium').id, 'medium');
    assert.equal(loadRayTracing(), false);
    assert.equal(loadRayTracing('on'), true);
    assert.equal(loadFps(), false);
    assert.equal(loadFps('1'), true);
    assert.doesNotThrow(() => saveFps(true));
    assert.doesNotThrow(() => saveGraphics(presets[2]));
    assert.doesNotThrow(() => saveRayTracing(true));
  });
});

test('FPS is opt-in, remembers both switch states and respects temporary link overrides', () => {
  withPreferences((prefs) => {
    assert.equal(loadFps(), false);
    for (const value of ['1', 'on', ' ON ']) assert.equal(loadFps(value), true);
    assert.equal(prefs.size, 0);
    saveFps(true);
    for (const value of ['0', 'off', ' Off ']) assert.equal(loadFps(value), false);
    saveRayTracing(true);
    saveGraphics(presets[2]);
    for (const value of [undefined, null, '', 'invalid']) assert.equal(loadFps(value), true);
    saveFps(false);
    assert.equal(loadFps(), false);
    assert.equal(loadRayTracing(), true);
    assert.equal(loadGraphics(), presets[2]);
  });
});

test('graphics links override saved quality for this launch only', () => {
  withPreferences((prefs) => {
    const read = (search) => loadGraphics(new URLSearchParams(search).get('graphics'));
    assert.equal(read('?m=screensaver').id, 'max');
    assert.equal(read('?graphics=low').id, 'low');
    assert.equal(prefs.size, 0);
    saveGraphics(presets[2]);
    assert.equal(read('?m=screensaver&p1=rumi&graphics=Medium').id, 'medium');
    assert.equal(read('?graphics=max&arena=spring').id, 'max');
    assert.equal(read('?graphics=+BEST+').id, 'max');
    for (const query of ['', '?graphics=', '?graphics=ultra', '?graphics=constructor']) {
      assert.equal(read(query).id, 'low');
    }
    saveGraphics(presets[1]);
    assert.equal(read('').id, 'medium');
  });
});

test('ray tracing starts off and links never persist either setting when the other is changed', () => {
  withPreferences((prefs) => {
    assert.equal(loadRayTracing(), false);
    for (const value of ['on', '1', ' ON ']) assert.equal(loadRayTracing(value), true);
    assert.equal(prefs.size, 0);
    for (const preset of presets) {
      saveGraphics(preset);
      assert.equal(loadRayTracing(), false);
      saveRayTracing(true);
      for (const value of ['off', '0', ' Off ']) assert.equal(loadRayTracing(value), false);
      for (const value of [undefined, null, '', 'invalid']) assert.equal(loadRayTracing(value), true);
      assert.equal(loadGraphics('medium').id, 'medium');
      saveRayTracing(false);
      assert.equal(loadGraphics(), preset);
    }
    assert.deepEqual([...prefs.keys()].sort(), ['awenimals.graphics', 'awenimals.rayTracing']);
  });
});

test('graphics shortcuts fire once on menus and leave training and shared play intact', (t) => {
  const pad = { id: 'Xbox', index: 0, buttons: { 10: { pressed: false } } };
  const target = new EventTarget();
  for (const [key, value] of Object.entries({ window: target, navigator: { getGamepads: () => [pad] } })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
  }
  const actions = [];
  const controls = new Inputs((action) => actions.push(action));
  controls.poll();
  const pressG = () => {
    for (const type of ['keydown', 'keydown', 'keyup'])
      target.dispatchEvent(Object.assign(new Event(type), { code: 'KeyG' }));
  };
  const clickStick = () => {
    for (const pressed of [true, true, false]) {
      pad.buttons[10].pressed = pressed;
      controls.poll();
    }
  };
  pressG();
  clickStick();
  controls.menu = false;
  controls.training = true;
  clickStick();
  controls.training = false;
  controls.assign('keyboard', 'keyboard');
  pressG();
  assert.deepEqual(actions, ['graphics', 'graphics', 'demo', 'heavy']);
});

test('quality steps limit pixel cost while preserving aspect ratio', () => {
  for (const [w, h, dpr] of [[844, 390, 3], [1280, 720, 1], [3840, 2160, 2], [568, 320, 2]]) {
    let last = Infinity;
    for (const preset of presets) {
      const { width, height } = resolution(preset, w, h, dpr);
      assert.ok(width * height <= last && width * height <= preset.pixels);
      assert.ok(Math.abs(width / height - w / h) < 0.01);
      last = width * height;
    }
  }
});
