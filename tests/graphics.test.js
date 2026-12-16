import test from 'node:test';
import assert from 'node:assert/strict';
import { presets, resolution, loadGraphics, saveGraphics } from '../src/graphics.js';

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
    assert.equal(loadGraphics().id, 'max');
    for (const preset of presets) {
      saveGraphics(preset);
      assert.equal(loadGraphics(), preset);
    }
    prefs.set('awenimals.graphics', 'legacy');
    assert.equal(loadGraphics().id, 'max');
    Object.defineProperty(globalThis, 'localStorage', { get() { throw new Error('Storage unavailable'); } });
    assert.equal(loadGraphics().id, 'max');
    assert.equal(loadGraphics('medium').id, 'medium');
    assert.doesNotThrow(() => saveGraphics(presets[2]));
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
