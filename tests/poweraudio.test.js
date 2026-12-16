import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Soundtrack } from '../src/audio.js';
import { arsenal, beam } from '../src/arsenal.js';
import { pets } from '../src/pets.js';

const voices = Object.fromEntries(
  ['name-winstony', 'name-micky', 'hakai', 'beam', 'badger-chant', 'winstony', 'micky', 'honk', 'call-whoa'].map(
    (name) => [
      name,
      readFileSync(new URL('../audio/' + name + '.wav', import.meta.url))
        .subarray(44)
        .toString('base64'),
    ],
  ),
);

// Use the real PCM decoder and record which buffers start on the Web Audio clock.
function mix() {
  const s = new Soundtrack(voices);
  const clips = [];
  const notes = [];
  const node = { connect: (to) => to };
  s.ctx = {
    currentTime: 1,
    createBuffer: (_, n, rate) => ({ duration: n / rate, getChannelData: () => new Float32Array(n) }),
    createBufferSource: () => ({
      ...node,
      playbackRate: {},
      start(at) {
        const [name] = [...s.buffers].find(([, buffer]) => this.buffer === buffer);
        clips.push({ name, at, end: at + this.buffer.duration / this.playbackRate.value });
      },
      stop() {},
    }),
    createGain: () => ({
      ...node,
      gain: {
        value: 1,
        cancelScheduledValues() {},
        setTargetAtTime(value) {
          this.value = value;
        },
        setValueAtTime() {},
        linearRampToValueAtTime() {},
      },
    }),
  };
  s._note = (bus, t, wave, pitch, length, level) => notes.push({ bus, t, wave, pitch, length, level });
  s._score = () => {};
  s.master = s.ctx.createGain();
  s.music = s.ctx.createGain();
  s.musicLevel = 0.39;
  s.commentary = true;
  return { s, clips, notes };
}

test('the two spoken names respect the ringside switch and stop when changing selection', () => {
  const { s, clips } = mix();
  s.play('select', 0);
  const first = s.ringside;
  s.ctx.currentTime += 0.2;
  s.play('select', 8);
  assert.equal(first.gain.value, 0);
  const second = s.ringside;
  s.setMode('fight');
  assert.equal(second.gain.value, 0);
  s.setMode('select');
  s.commentary = false;
  for (const id of [0, 8]) {
    s.ctx.currentTime += 1;
    s.play('select', id);
  }
  assert.deepEqual(
    clips.map((v) => v.name),
    ['name-winstony', 'name-micky', 'winstony', 'micky'],
  );
});

test('Hakai has a clear opening, a delayed reply and no overlapping honk', () => {
  const { s, clips, notes } = mix();
  s.setMode('fight');
  s.play('nova', 0);
  s.ctx.currentTime += 0.1;
  s.play('quiet', 0);
  assert.deepEqual(
    clips.map((v) => v.name),
    ['hakai', 'call-whoa'],
  );
  assert.ok(clips[0].end < clips[1].at);
  assert.ok(notes.every((n) => n.wave !== 'honk'));
});

test('fighter chants survive commentary off, but not interrupt, mute or pause', () => {
  for (const [move, id, name] of [
    ['beam', 8, 'beam'],
    ['nova', 0, 'hakai'],
  ]) {
    for (const stop of ['interrupt', 'mute', 'pause']) {
      const { s, clips, notes } = mix();
      s.setMode('fight');
      s.commentary = false;
      s.play(move, id);
      assert.deepEqual(
        clips.map((v) => v.name),
        [name],
      );
      assert.ok(clips[0].at - s.ctx.currentTime < 0.01);
      const bus = s.chant;
      assert.ok(notes.every((n) => n.bus === bus));
      if (move === 'beam') {
        const pulses = notes.filter((n) => n.t >= clips[0].at + beam.stats[0] && n.wave === 'sine');
        assert.equal(pulses.length, beam.hits);
      }
      s.cancelChant(1);
      assert.equal(s.chant, bus);
      if (stop === 'interrupt') s.cancelChant(id);
      if (stop === 'mute') s.setMuted(true);
      if (stop === 'pause') s.setMode('pause');
      assert.equal(bus.gain.value, 0);
      assert.equal(s.chantEnd, 0);
      assert.equal(s.music.gain.value, s.musicLevel);
    }
  }
});

test('ranged windups, launches, jump strikes and the rally chime use playable notes for all pets', () => {
  for (const [id, kit] of arsenal.entries()) {
    const { s, notes } = mix();
    s.play('range', id);
    assert.ok(notes.length && notes.every((n) => n.length <= kit.range.stats[0]));
    for (const cue of ['launch', 'upper', 'air', 'dive', 'rally']) {
      const before = notes.length;
      s.play(cue, id);
      assert.ok(notes.length > before);
    }
    for (const n of notes) {
      assert.ok([n.t, n.length, n.level].every(Number.isFinite));
      assert.ok(n.length > 0 && n.level > 0 && n.level < 1);
      for (const hz of [n.pitch].flat()) assert.ok(hz > 0 && hz < 22050);
    }
  }
});

test('Hakai, Tunnel Trouble and repeated hits leave Micky’s original chant and four pulses intact', () => {
  for (const [pet, move, line] of [['winstony', 'nova', 'hakai'], ['badger', 'tunnel', 'badger-chant']]) {
    const { s, clips, notes } = mix();
    s.setMode('fight');
    s.play('beam', 8, 0);
    const casting = s.chant;
    const end = clips[0].at + s.buffers.get('beam').duration;
    s.ctx.currentTime += 0.9;
    s.play(move, pets.findIndex(p => p.id === pet), 1);
    const other = s.chant;
    for (const cue of ['hit', 'heavy', 'hit']) {
      s.ctx.currentTime += 0.15;
      s.play(cue, 8);
    }
    assert.deepEqual(clips.map(c => c.name), ['beam', line]);
    assert.equal(clips[0].end, end);
    assert.equal(s.chantEnd, Math.max(end, clips[1].end));
    assert.equal(casting.gain.value, 1);
    assert.equal(other.gain.value, 1);
    s.cancelChant(1);
    assert.equal(other.gain.value, 0);
    assert.equal(casting.gain.value, 1);
    assert.equal(s.chantEnd, end);
    const pulses = notes.filter(n => n.bus === casting && n.wave === 'sine' && n.t >= clips[0].at + beam.stats[0]);
    assert.deepEqual(pulses.map(n => n.t), Array.from({ length: beam.hits },
      (_, i) => clips[0].at + (beam.stats[0] + i * beam.gap)));
  }
});

test('even simultaneous mirror beams have separate channels and interrupts', () => {
  for (const side of [0, 1]) {
    const { s, clips } = mix();
    const buses = [0, 1].map(owner => {
      s.play('beam', 8, owner);
      return s.chant;
    });
    assert.equal(clips.length, 2);
    s.cancelChant(side);
    assert.equal(buses[side].gain.value, 0);
    assert.equal(buses[1 - side].gain.value, 1);
    assert.equal(s.chant, buses[1 - side]);
    s.cancelChant(1 - side);
    assert.equal(s.chant, null);
    assert.equal(s.chantEnd, 0);
  }
});

test('a winning beam can ring out even when the loser started a later chant', () => {
  const { s, clips } = mix();
  s.play('beam', 8, 1);
  const winner = s.chant;
  s.ctx.currentTime += 1;
  s.play('beam', 8, 0);
  const loser = s.chant;
  s.ctx.currentTime += 0.55;
  s.finishRound({ side: 1, move: { name: beam.name, age: 1.55, start: beam.stats[0] } });
  assert.equal(winner.gain.value, 1);
  assert.equal(loser.gain.value, 0);
  assert.equal(s.chantEnd, clips[0].end);
});

test('Micky voices five separate beats and releases the beam on the last Ha', () => {
  const samples = Buffer.from(voices.beam, 'base64');
  const rms = (a, b) => {
    const start = Math.round(a * 24000);
    const end = Math.round(b * 24000);
    let energy = 0;
    for (let i = start; i < end; i++) energy += (samples.readInt16LE(2 * i) / 32768) ** 2;
    return Math.sqrt(energy / (end - start));
  };
  const release = beam.stats[0];
  for (const t of [0.13, 0.5, 0.94, 1.28, release + 0.07]) {
    assert.ok(rms(t - 0.03, t + 0.03) > 0.1, 'missing syllable at ' + t);
  }
  const firstHa = rms(0.91, 1.1);
  assert.ok(rms(1.22, 1.4) > rms(0.46, 0.73), 'lean into the second meow');
  assert.ok(rms(release + 0.04, release + 0.6) > 1.4 * firstHa, 'accent the last Ha');
  assert.ok(rms(release + 0.5, release + 0.66) > 0.12, 'sustain the vowel through the beam');
  for (const gap of [0.414, 0.841, 1.176, release - 0.052]) {
    assert.ok(rms(gap - 0.012, gap + 0.012) < 0.03, 'overlapping syllables at ' + gap);
  }
});

test('Micky sings five rising notes and slides down on the final Ha', () => {
  const samples = Buffer.from(voices.beam, 'base64');
  // Find the repeating period in 40 ms of each vowel, searching 260–750 Hz.
  function pitchAt(t) {
    const start = Math.round((t - 0.02) * 24000);
    let bestError = Infinity;
    let period = 0;
    for (let lag = 32; lag <= 92; lag++) {
      let error = 0;
      for (let i = start; i < start + 960; i++)
        error += (samples.readInt16LE(2 * i) - samples.readInt16LE(2 * (i + lag))) ** 2;
      if (error < bestError) {
        bestError = error;
        period = lag;
      }
    }
    return 24000 / period;
  }
  const release = beam.stats[0];
  const notes = [0.175, 0.585, 1.03, 1.312, release + 0.062].map(pitchAt);
  for (let i = 1; i < notes.length; i++)
    assert.ok(notes[i] > notes[i - 1] * 1.08, 'missing pitch step in ' + notes);
  assert.ok(notes[4] > 570 && notes[4] < 660);
  assert.ok(pitchAt(release + 0.61) < notes[4] * 0.65, 'slide down from the peak');
});

test('between rounds the beam only rings out if the winner released it', () => {
  for (const [side, age, keep] of [[0, 1.4, false], [0, 1.51, true], [1, 1.51, false]]) {
    const { s } = mix();
    s.setMode('fight');
    s.play('beam', 8, 0);
    const bus = s.chant;
    s.finishRound({ side, move: { name: 'beam', age, start: beam.stats[0] } });
    assert.equal(s.chant, keep ? bus : null);
    assert.equal(s.mode, 'fight');
  }
});

test('a winning beam can finish the last Ha before the purr, even in a mirror match', () => {
  for (const side of [0, 1]) {
    for (const [winner, age, keep] of [
      [side, 1.51, true],
      [1 - side, 1.51, false],
      [side, 1.2, false],
    ]) {
      const { s, clips } = mix();
      s.setMode('fight');
      s.play('beam', 8, side);
      const bus = s.chant;
      s.ctx.currentTime += age;
      s.setMode('win', { side: winner, move: { name: 'beam', age, start: beam.stats[0] } });
      assert.equal(s.chant, keep ? bus : null);
      if (keep) {
        assert.ok(clips[0].end > s.ctx.currentTime + 0.6);
        assert.ok(clips[0].end < s.ctx.currentTime + 1.05);
        s.setMuted(true);
        assert.equal(s.chant, null);
      }
    }
  }
});
