import test from 'node:test';
import assert from 'node:assert/strict';
import { presets, resolution, loadGraphics, saveGraphics } from '../src/graphics.js';

test('start at Max, remember a chosen quality, tolerate unavailable or outdated storage', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const prefs = new Map();
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true, value: { getItem: k => prefs.get(k), setItem: (k, v) => prefs.set(k, v) },
    });
    assert.equal(loadGraphics().id, 'max');
    for (const preset of presets) {
      saveGraphics(preset);
      assert.equal(loadGraphics(), preset);
    }
    prefs.set('awenimals.graphics', 'legacy');
    assert.equal(loadGraphics().id, 'max');
    Object.defineProperty(globalThis, 'localStorage', { get() { throw new Error('Storage unavailable'); } });
    assert.equal(loadGraphics().id, 'max');
    assert.doesNotThrow(() => saveGraphics(presets[2]));
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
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
