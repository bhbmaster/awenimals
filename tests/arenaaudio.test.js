import test from 'node:test';
import assert from 'node:assert/strict';
import { Soundtrack } from '../src/audio.js';
import { rollWeather, weatherAt } from '../src/weather.js';

// Inspect the Web Audio schedule, keeping time under test control. Leaving
// music off here also checks that it is independent of arena sound effects.
function arena(stage = 8) {
  const s = new Soundtrack({});
  const notes = [];
  s.choice = 'off';
  s.ctx = {
    state: 'running',
    currentTime: 0,
    createGain: () => ({
      connect() {},
      gain: {
        value: 1,
        setTargetAtTime(value) {
          this.value = value;
        },
      },
    }),
  };
  s.master = s.ctx.createGain();
  s._note = (bus, at, wave, pitch, length, level, attack = 0.004, pan = 0) => {
    assert.ok(at >= s.ctx.currentTime && length > attack && attack > 0);
    assert.ok(level > 0 && level < 1 && Math.abs(pan) <= 1);
    for (const f of [pitch].flat()) assert.ok(f > 0 && f < 22050);
    notes.push({ bus, at, wave, pitch, length, level, pan });
  };
  s.startBattle(stage);
  return { s, notes };
}

test('Volcano gets its own song', () => {
  assert.equal(arena().s.track.name, 'Cinder Rush');
});

test('clashing pitches converge with an impact on the first recoil frame', () => {
  const { s, notes } = arena();
  const duration = 0.48;
  s.play('clash', 8, 0, { duration });
  const recoil = notes.find((n) => n.wave === 'bass');
  assert.ok(Math.abs(recoil.at - 0.12) < 0.01);
  assert.ok(notes.every((n) => n.at + n.length <= duration));
  const incoming = notes.filter((n) => n.pan);
  assert.equal(incoming.length, 2);
  assert.ok(incoming[0].pan * incoming[1].pan < 0);
  assert.equal(incoming[0].pitch.at(-1), incoming[1].pitch.at(-1));
});

test('Play Fetch pans toward the shooter and uses the returning pet’s instrument', () => {
  const returns = [];
  for (const dir of [-1, 1]) {
    const { s, notes } = arena();
    s.play('fetch', dir < 0 ? 8 : 9, 0, { dir });
    assert.equal(Math.sign(notes[0].pan), -dir);
    assert.equal(Math.sign(notes.at(-1).pan), dir);
    returns.push(notes.at(-1).wave);
  }
  assert.equal(new Set(returns).size, 2);
});

test('thunder follows each flash once and never replaces the volcano rumble', () => {
  for (const fps of [15, 144]) {
    const run = (stage, kind, reduced = false) => {
      const { s, notes } = arena(stage);
      const forecast = rollWeather(stage, kind);
      const state = {};
      for (let frame = 0; frame < fps * 26; frame++) {
        const t = frame / fps;
        s.ctx.currentTime = t;
        s.weather(weatherAt(stage, t, reduced, state, forecast));
      }
      return notes;
    };
    const thunder = (notes) => notes.filter((n) => n.pitch[0] === 1530);
    for (const stage of [4, 8]) {
      const storm = run(stage, 'storm');
      const rolls = thunder(storm);
      assert.equal(rolls.length, 2);
      for (const [index, flash] of [6.8, 17.9].entries()) {
        assert.ok(Math.abs(rolls[index].at - flash - 1.1) < 1 / fps + 0.004);
      }
      assert.equal(new Set(storm.map((n) => n.bus)).size, 1);
      assert.equal(thunder(run(stage, 'rain')).length, 0);
      assert.equal(thunder(run(stage, 'storm', true)).length, 0);
    }
    assert.equal(run(4, 'storm', true).length, 0);
    assert.equal(run(2, 'storm').length, 0);
    // Isolate the four notes per eruption from the wind and thunder, then
    // check that the exact same rumble and crackles survive a storm.
    const volcano = run(8, 'clear');
    assert.equal(volcano.filter((n) => n.at < 13).length, 4);
    assert.equal(volcano.filter((n) => n.at >= 13).length, 4);
    const tones = new Set(volcano.map((n) => n.pitch[0]));
    const eruption = (notes) => notes
      .filter((n) => tones.has(n.pitch[0]))
      .map((n) => [n.at, n.pitch]);
    assert.deepEqual(eruption(run(8, 'storm')), eruption(volcano));
  }
});

test('wind stays bounded and fades when the player pauses, mutes or leaves the arena', () => {
  for (const mode of ['pause', 'mute', 'win', 'select']) {
    const { s, notes } = arena();
    const state = { tornado: 1 };
    for (let frame = 0; frame < 120 * 12; frame++) {
      s.ctx.currentTime = frame / 120;
      s.weather(state);
    }
    assert.ok(notes.length > 1 && notes.length <= 16);
    const count = notes.length;
    if (mode === 'mute') s.setMuted(true);
    else s.setMode(mode);
    assert.equal(notes[0].bus.gain.value, 0);
    s.ctx.currentTime += 3;
    s.weather({ thunder: 1, eruption: 1, wind: 1 });
    assert.equal(notes.length, count);
  }
});

test('silent clocks leave no backlog and chants keep priority over the weather', () => {
  const { s, notes } = arena();
  s.weather();
  s.ctx.state = 'suspended';
  s.weather({ thunder: 1 });
  s.ctx.state = 'running';
  s.weather({ thunder: 0.5 });
  assert.equal(notes.length, 0);
  s.weather({});
  s.weather({ thunder: 1 });
  s.weather({});
  s.ctx.currentTime = 4;
  s.chantEnd = 6;
  s.weather({ thunder: 1 });
  assert.ok(notes[3].level < notes[0].level);
});
