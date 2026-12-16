import test from 'node:test';
import assert from 'node:assert/strict';
import { stages } from '../src/arenas.js';
import { weatherAt } from '../src/weather.js';
import { eruptionAt } from '../src/volcano.js';

const stage = name => stages.findIndex(s => s.name === name);

test('the Spring storm rolls in, lights up, rumbles, then clears', () => {
  const spring = t => weatherAt(stage('Spring'), t);
  assert.equal(spring(0).rain, 0);
  const lightning = spring(6.94);
  assert.ok(lightning.rain > 0 && lightning.flash > 0.9 && lightning.wind > 0);
  assert.equal(lightning.thunder, 0);
  assert.ok(spring(8.1).thunder > 0.9);
  assert.ok(spring(12).tornado > 0.9);
  assert.equal(spring(30).storm, 0);
  assert.equal(spring(30).tornado, 0);
});

test('weather follows the arena clock without carrying effects across stages', () => {
  const state = {};
  for (let stage = 0; stage < stages.length; stage++) {
    for (const t of [0, 4.8, 6.94, 8.1, 12, 18.04, 34, 125.5]) {
      assert.deepEqual(weatherAt(stage, t, false, state), weatherAt(stage, t));
      const reduced = weatherAt(stage, t, true);
      for (const key of ['rain', 'flash', 'thunder', 'wind', 'tornado'])
        assert.equal(reduced[key], 0, stages[stage].name + ' ' + key);
    }
  }
  assert.equal(weatherAt(stage('Desert'), 12).rain, 0);
  assert.ok(weatherAt(stage('Desert'), 12).dust > 0);
  assert.equal(weatherAt(stage('Couch Kingdom'), 12).rain, 0);
  assert.equal(weatherAt(stage('Volcano'), 4.8).eruption, eruptionAt(4.8));
  assert.ok(eruptionAt(4.8) > eruptionAt(0));
});
