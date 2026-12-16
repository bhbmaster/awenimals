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
  for (const kind of ['broom', 'tornado', 'comet', 'fan', 'balloons', 'trampoline', 'chase', 'drop']) {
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
  assert.equal(signatures.size, 8);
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
