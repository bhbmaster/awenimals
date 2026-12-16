import test from 'node:test';
import assert from 'node:assert/strict';
import { Color, Group, Vector3 } from 'three';
import { stages } from '../src/arenas.js';
import { ROUND_SECONDS } from '../src/combat.js';
import { rollWeather, Weather, weatherAt } from '../src/weather.js';
import { eruptionAt } from '../src/volcano.js';

const stage = name => stages.findIndex(s => s.name === name);

test('clear weather lasts a whole battle and is more likely at Spring', () => {
  // Sample the center of each percentage point so the distribution check
  // never depends on chance or the number of random draws for timing.
  for (const [id, { name }] of stages.entries()) {
    const rolls = Array.from({length: 100}, (_, i) => rollWeather(id, null, () => (i + .5) / 100));
    const clear = rolls.filter(f => f.kind === 'clear');
    assert.equal(clear.length, name === 'Spring' ? 40 : name === 'Couch Kingdom' ? 100 : 30, name);
    const state = weatherAt(id, 12);
    for (let t = 0; t <= 3 * ROUND_SECONDS; t++) {
      weatherAt(id, t, false, state, clear[0]);
      for (const effect of ['storm', 'rain', 'wind', 'dust', 'flash', 'thunder', 'tornado'])
        assert.equal(state[effect], 0, name + ' ' + effect);
    }
  }
});

test('random forecasts use the supplied roll, explicit forecasts override it', () => {
  const spring = stage('Spring');
  for (const [roll, kind] of [[0.2, 'clear'], [0.5, 'rain'], [0.95, 'storm']]) {
    const forecast = rollWeather(spring, null, () => roll);
    assert.equal(forecast.kind, kind);
    assert.ok(forecast.period > 0 && forecast.scale >= 0 && Number.isFinite(forecast.delay));
    const forced = rollWeather(spring, kind, () => 1 - roll);
    assert.equal(forced.kind, kind);
  }
  const storm = rollWeather(spring, null, () => 0.95);
  const at = t => weatherAt(spring, t, false, {}, storm);
  assert.equal(at(0).rain, 0);
  assert.ok(at(storm.delay + 6.94).flash > 0);
  assert.ok(at(storm.delay + storm.period + 6.94).flash > 0);
});

test('every arena respects a clear day, a shower and a full storm', () => {
  for (const [id, { name }] of stages.entries()) {
    const indoors = name === 'Couch Kingdom';
    const dunes = name === 'Desert';
    for (const kind of ['clear', 'rain', 'storm']) {
      const forecast = rollWeather(id, kind);
      const label = name + ' / ' + kind;
      const front = !indoors && kind !== 'clear';
      const electrical = front && !dunes && kind === 'storm';
      const at = t => weatherAt(id, t, false, {}, forecast);
      const peak = at(12);
      assert.equal(peak.storm > 0, front, label);
      assert.equal(peak.rain > 0, front && !dunes, label);
      assert.equal(peak.dust > 0, front && dunes, label);
      assert.equal(peak.tornado > 0, kind === 'storm' && (dunes || name === 'Spring'), label);
      if (!front) assert.equal(peak.wind, 0);
      if (kind === 'rain' && !indoors) assert.ok(peak.storm < weatherAt(id, 12).storm, label);
      for (const t of [6.94, 18.04]) {
        assert.equal(at(t).flash > 0, electrical, label);
        assert.equal(at(t).thunder, 0, label);
        assert.equal(at(t + 1.16).thunder > 0, electrical, label);
        if (kind === 'storm') assert.deepEqual(weatherAt(id, t), at(t), label);
      }
      for (const t of [0, 4.8, 6.94, 12, 17.8, 30]) {
        assert.equal(at(t).eruption, name === 'Volcano' ? eruptionAt(t) : 0, label);
      }
    }
  }
});

test('changing graphics quality keeps the same forecast and releasing it restores the lights', () => {
  const group = new Group();
  const sun = new Color(0xffddcc), sky = new Vector3(1, 1, 1);
  const lights = { uniforms: { petSun: { value: sun.clone() }, petSky: { value: sky.clone() } } };
  const clear = new Weather(group, stage('Volcano'), lights, 'max', 'clear');
  clear.update(4.8);
  assert.equal(group.children.length, 0, 'a clear forecast skips both weather layers');
  assert.ok(lights.uniforms.petSun.value.r > sun.r, 'lava still casts warm light');
  clear.dispose();
  const weather = new Weather(group, stage('Volcano'), lights, 'max', 'storm');
  const forecast = weather.forecast;
  assert.equal(forecast.kind, 'storm');
  weather.update(6.94);
  assert.ok(weather.state.flash > 0 && weather.state.eruption > 0);
  assert.ok(weather.front.visible && weather.rain.visible);
  const state = { ...weather.state };
  for (const quality of ['medium', 'low', 'max']) {
    weather.setQuality(quality);
    weather.update(6.94);
    assert.equal(weather.forecast, forecast);
    assert.deepEqual(weather.state, state);
  }
  weather.dispose();
  assert.equal(group.children.length, 0);
  assert.deepEqual(lights.uniforms.petSun.value, sun);
  assert.deepEqual(lights.uniforms.petSky.value, sky);
});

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
