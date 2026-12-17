import test from 'node:test';
import assert from 'node:assert/strict';
import { seatedSquint, slowBlink } from '../src/world.js';

test('Winstony holds the narrow gaze for most of an idle cycle and still looks up', () => {
  for (const fps of [30, 60, 120]) {
    let gaze = 0, narrow = 0, alert = 0, closed = 0;
    const frames = Math.round(8.3 * fps);
    for (let i = 1; i <= frames; i++) {
      const time = i / fps;
      gaze = seatedSquint(gaze, true, time, 1 / fps);
      const lid = slowBlink(time, gaze);
      assert.ok(lid >= gaze && lid <= 1);
      if (lid > 0.65 && lid < 0.85) narrow++;
      if (lid < 0.15) alert++;
      if (lid === 1) closed++;
    }
    assert.ok(narrow > frames * 0.45);
    assert.ok(alert > fps);
    assert.ok(closed / fps >= 0.1 && closed / fps < 0.18);
  }
});

test('an action interrupts even the deepest seated blink without a one-frame snap', () => {
  for (const fps of [30, 60, 120]) {
    let gaze = 0.74;
    const start = 5.47;
    assert.equal(slowBlink(start, gaze), 1);
    assert.equal(seatedSquint(gaze, false, start, 0), gaze);
    for (let i = 1; i <= fps / 10; i++) {
      const t = start + i / fps;
      gaze = seatedSquint(gaze, false, t, 1 / fps);
      if (i === 1) assert.ok(slowBlink(t, gaze) > 0.3);
      if (i === fps / 10) assert.ok(slowBlink(t, gaze) < 0.1);
    }
  }
});
