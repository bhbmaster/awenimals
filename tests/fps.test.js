import test from 'node:test';
import assert from 'node:assert/strict';
import { frameCounter } from '../src/fps.js';

test('frame rate counts intervals across successive windows on the animation clock', () => {
  const reports = [];
  const sample = frameCounter(fps => reports.push(fps));
  sample(0);
  for (let i = 1; i <= 60; i++) sample(i * 1000 / 60);
  for (let i = 1; i <= 120; i++) sample(1000 + i * 1000 / 120);
  assert.deepEqual(reports, [60, 120]);

  // Slow renders still count for their full duration, including time
  // beyond the game's 250 ms catch-up cap and the one-second boundary.
  for (const time of [2400, 2800, 3200]) sample(time);
  assert.deepEqual(reports, [60, 120, 3]);
});

test('pauses and missing animation frames discard partial windows and stale readings', () => {
  const reports = [];
  const sample = frameCounter(fps => reports.push(fps));
  for (const time of [0, 500, 1000, 1250, null, null, 1450, 2300]) sample(time);
  assert.deepEqual(reports, [2, null]);
  for (const time of [2450, 6000, 6100, 6200]) sample(time);
  assert.deepEqual(reports, [2, null, 2, null]);
  for (let time = 6300; time <= 7000; time += 100) sample(time);
  assert.deepEqual(reports, [2, null, 2, null, 10]);
});
