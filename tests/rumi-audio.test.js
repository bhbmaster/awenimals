import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Soundtrack } from '../src/audio.js';
import { pets } from '../src/pets.js';
import { moves } from '../src/moves.js';
import { arsenal } from '../src/arsenal.js';

const rumi = pets.findIndex((p) => p.id === 'rumi');
const voices = Object.fromEntries(
  ['rumi', 'rumi-bark', 'name-rumi'].map((key) => [
    key,
    readFileSync(new URL('../audio/' + key + '.wav', import.meta.url))
      .subarray(44)
      .toString('base64'),
  ]),
);

function mix() {
  const s = new Soundtrack(voices);
  const notes = [],
    clips = [];
  s.ctx = {
    currentTime: 0,
    // Keep the real decoder and playback clock so the mouth responds to
    // the recorded bark and stops when a short yip is cut before the whine.
    createBuffer(channels, frames, rate) {
      const pcm = new Float32Array(frames);
      return { duration: frames / rate, getChannelData: () => pcm };
    },
    createBufferSource: () => ({
      playbackRate: {},
      connect: (out) => out,
      start(at, offset) {
        const [name] = [...s.buffers].find(([, buffer]) => buffer === this.buffer);
        const rate = this.playbackRate.value;
        this.clip = { name, at, rate, offset, end: at + (this.buffer.duration - offset) / rate };
        clips.push(this.clip);
      },
      stop(at) {
        this.clip.end = Math.min(this.clip.end, at);
      },
    }),
    createGain: () => ({
      connect() {},
      gain: {
        value: 1,
        setValueAtTime() {},
        linearRampToValueAtTime() {},
        setTargetAtTime(v) {
          this.value = v;
        },
      },
    }),
  };
  s.master = s.ctx.createGain();
  s._score = () => {};
  s._note = (bus, at, wave, pitch, length, level, attack = 0.004, pan = 0) => {
    assert.ok(at >= 0 && length > attack && attack > 0 && level > 0 && level < 1);
    for (const f of [pitch].flat()) assert.ok(f > 0 && f < 22050);
    notes.push({ bus, at, wave, pitch, length, pan });
  };
  return { s, notes, clips };
}

test('Rumi gets a spoken name on select and his whole whine even with commentary off', () => {
  const { s, clips } = mix();
  s.commentary = true;
  s.play('select', rumi);
  s.ctx.currentTime += 1;
  s.commentary = false;
  s.play('select', rumi);
  s.ctx.currentTime += 1;
  s.play(pets[rumi].kind, rumi);
  assert.deepEqual(
    clips.map((c) => c.name),
    ['name-rumi', 'rumi', 'rumi'],
  );
  for (const clip of clips) {
    assert.equal(clip.rate, 1);
    assert.equal(clip.offset, 0);
    assert.equal(clip.end, clip.at + s.buffers.get(clip.name).duration);
  }
  assert.ok(s.buffers.get('rumi').duration > 0.8);
});

test('Rumi barks once per move while the toy squeaks on each pounce', () => {
  for (const move of [moves[rumi].skill, moves[rumi].tech]) {
    const { s, notes, clips } = mix();
    s.setMode('fight');
    s.play(move.name, rumi, 1, move);
    assert.deepEqual(clips.map((c) => c.name), ['rumi-bark']);
    assert.equal(clips[0].at, notes[0].at);
    // The strong part of the bark precedes contact on both attacks.
    s.ctx.currentTime = clips[0].at + 0.09;
    const [left, right] = s.mouthLevels();
    assert.equal(left, 0);
    assert.ok(right > 0.25);
    s.ctx.currentTime = clips[0].end + 0.01;
    assert.equal(s.mouthLevels()[1], 0);
    const squeaks = notes.filter((n) => n.wave === 'pulse');
    assert.equal(squeaks.length, move.hits ?? 1);
    for (const [i, note] of squeaks.entries()) {
      const hit = move.stats[0] + i * (move.gap ?? 0);
      assert.ok(Math.abs(note.at - notes[0].at - hit) < 0.001);
      if (i) assert.ok(note.pan * squeaks[0].pan < 0);
    }
  }
});

test('a quick tap uses only the yip and a follow-up keeps its squeak between barks', () => {
  const { s, notes, clips } = mix();
  s.setMode('fight');
  s.play('air', rumi, 0);
  const [yip] = clips;
  assert.equal(yip.name, 'rumi');
  // The yip is over by 150 ms in the source. The whine starts near 185 ms.
  const sourceEnd = yip.offset + (yip.end - yip.at) * yip.rate;
  assert.ok(sourceEnd >= 0.15 && sourceEnd < 0.185);
  s.ctx.currentTime = 0.5;
  s.play('tug', rumi, 0, moves[rumi].skill);
  assert.equal(clips.length, 1);
  assert.ok(notes.some((n) => n.wave === 'pulse' && n.at > 0.5));
  s.ctx.currentTime = 2;
  s.play('dexter', rumi, 0, moves[rumi].tech);
  assert.deepEqual(clips.map((c) => c.name), ['rumi', 'rumi-bark']);
});

test('both laser eyes fire on every hit and interruption only silences the affected side', () => {
  const { s, notes, clips } = mix();
  const { stats, gap, hits, name } = moves[rumi].ultimate;
  s.setMode('fight');
  s.play(name, rumi, 0);
  const pulses = notes.filter((n) => n.wave === 'pulse');
  assert.equal(pulses.length, hits * 2);
  for (let i = 0; i < hits; i++) {
    const pair = pulses.filter((n) => Math.abs(n.at - notes[0].at - stats[0] - gap * i) < 0.001);
    assert.equal(pair.length, 2);
    assert.ok(pair[0].pan * pair[1].pan < 0);
  }
  const first = notes[0].bus;
  s.play(name, rumi, 1);
  assert.deepEqual(clips.map((c) => c.name), ['rumi-bark', 'rumi-bark']);
  const second = notes.at(-1).bus;
  s.cancelChant(0);
  assert.equal(first.gain.value, 0);
  assert.equal(second.gain.value, 1);
  s.setMode('pause');
  assert.equal(second.gain.value, 0);
});

test('the biscuit whistle waits for launch and mute silences every cue', () => {
  const { s, notes, clips } = mix();
  const shot = arsenal[rumi].range;
  s.setMode('fight');
  s.play('range', rumi, 0, shot);
  const start = notes[0].at;
  assert.deepEqual(clips.map((c) => c.name), ['rumi-bark']);
  assert.ok(notes.every((n) => n.at + n.length <= start + shot.stats[0]));
  assert.ok(!notes.some((n) => n.wave === 'sine'));
  s.ctx.currentTime += shot.stats[0];
  s.play('launch', rumi, 0, shot.name);
  assert.equal(clips.length, 1);
  assert.ok(notes.some((n) => n.wave === 'sine'));
  const muted = mix();
  muted.s.setMuted(true);
  for (const cue of ['select', 'tug', 'dexter', 'cling', 'lasers', 'range', 'launch'])
    muted.s.play(cue, rumi);
  assert.equal(muted.clips.length + muted.notes.length, 0);
});
