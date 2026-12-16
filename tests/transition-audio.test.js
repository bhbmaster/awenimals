import test from 'node:test';
import assert from 'node:assert/strict';
import { Soundtrack } from '../src/audio.js';

function track() {
  const s = new Soundtrack({});
  const events = [];
  s.ctx = {
    currentTime: 2,
    createGain: () => ({
      connect() {},
      gain: {
        value: 1,
        setTargetAtTime(v) {
          this.value = v;
        },
      },
    }),
  };
  s.master = s.ctx.createGain();
  s.mode = 'win';
  s._score = () => {};
  s._note = (bus, at, wave, pitch, length, level, attack = 0.004, pan = 0) => {
    assert.ok(at >= s.ctx.currentTime && length > attack && attack > 0);
    assert.ok(level > 0 && level < 1 && Math.abs(pan) <= 1);
    for (const f of [pitch].flat()) assert.ok(f > 0 && f < 22050);
    const source = {
      stop(t) {
        this.stopped = t;
      },
    };
    events.push({ bus, at, wave, length, pan, source });
    return source;
  };
  return { s, events };
}

test('each screensaver transition has its own stereo cue confined to its animation', () => {
  const signatures = new Set();
  const cues = [
    'broom', 'tornado', 'comet', 'fan', 'balloons', 'trampoline', 'chase',
    'dust', 'blackhole', 'hole', 'drop',
  ];
  for (const kind of cues) {
    const { s, events } = track();
    s.play(kind);
    const duration = kind === 'drop' ? 1.45 : 4.4;
    assert.ok(events.length > 0, kind);
    assert.ok(events.some((n) => n.pan < 0) && events.some((n) => n.pan > 0), kind);
    assert.ok(
      events.every((n) => n.at + n.length < s.ctx.currentTime + duration),
      kind,
    );
    assert.ok(events.some((n) => n.at > s.ctx.currentTime + duration * 0.7));
    signatures.add(events.map((n) => n.wave).join());
    for (const event of events) event.source.onended();
    assert.equal(s.transition, null);
  }
  assert.equal(signatures.size, cues.length);
});

test('dust sparkles drift right and the two collapse cues leave a silent black frame', () => {
  const dust = track();
  dust.s.play('dust');
  const grains = dust.events.filter(e => e.wave === 'glass');
  assert.ok(grains[0].pan < 0 && grains.at(-1).pan > 0);
  for (const [kind, wave, impact] of [['blackhole', 'bass', 0.85], ['hole', 'mallet', 0.885]]) {
    const { s, events } = track();
    const start = s.ctx.currentTime;
    s.music = s.ctx.createGain();
    s.play(kind);
    assert.equal(s.music.gain.value, 0);
    assert.equal(s.master.gain.value, 1);
    const pop = events.filter(e => e.wave === wave).at(-1);
    assert.ok(Math.abs(pop.at - start - impact * 4.4) < 0.01);
    assert.equal(pop.pan, 0);
    assert.ok(events.every(e => e.at + e.length < start + 0.93 * 4.4));
  }
});

test('drop-in paw sounds meet the floor on the left, then the right, then rebound', () => {
  const { s, events } = track();
  s.play('drop');
  for (const [i, u] of [0.53, 0.625].entries()) {
    const floor = events.filter((e) => e.wave === 'bass')[i];
    const rebound = events.filter((e) => e.wave === 'mallet')[i];
    assert.ok(Math.abs(floor.at - s.ctx.currentTime - u * 1.45) < 0.01);
    assert.ok(Math.abs(rebound.at - floor.at - 0.14 * 1.45) < 0.001);
    assert.equal(Math.sign(floor.pan), i === 0 ? -1 : 1);
  }
});

test('leaving, pausing, muting or replacing a transition stops its pending notes', () => {
  for (const mode of ['select', 'pause', 'fight', 'mute', 'drop', 'exit']) {
    const { s, events } = track();
    s.play('comet');
    const previous = events.slice();
    s.ctx.currentTime += 0.45;
    if (mode === 'mute') s.setMuted(true);
    else if (mode === 'drop') s.play('drop');
    else if (mode === 'exit') s.cancelTransition();
    else s.setMode(mode);
    for (const { source, bus } of previous) {
      assert.notEqual(bus, s.master);
      assert.equal(bus.gain.value, 0);
      assert.ok(source.stopped >= s.ctx.currentTime && source.stopped < s.ctx.currentTime + 0.05);
      source.onended();
    }
    if (mode === 'drop') assert.equal(s.transition.bus.gain.value, 1);
    else assert.equal(s.transition, null);
    if (mode === 'mute') {
      s.play('broom');
      assert.equal(events.length, previous.length);
    }
  }
});
