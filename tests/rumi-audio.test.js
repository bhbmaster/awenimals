import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Soundtrack } from '../src/audio.js';
import { pets } from '../src/pets.js';
import { moves } from '../src/moves.js';
import { arsenal } from '../src/arsenal.js';

const rumi = pets.findIndex((p) => p.id === 'rumi');
const voices = Object.fromEntries(
  ['rumi', 'name-rumi'].map((key) => [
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
  s._score = () => {};
  s._voice = (at, name, rate = 1, level = 0.57, length = 0) => {
    assert.ok(voices[name]);
    clips.push({ name, rate, length });
    return true;
  };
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
  assert.ok(clips.every((c) => c.rate === 1 && c.length === 0));
  assert.ok(Buffer.from(voices.rumi, 'base64').length / 48000 > 0.8);
});

test('the toy squeaks on each pounce and Dexter answers from the other side', () => {
  for (const move of [moves[rumi].skill, moves[rumi].tech]) {
    const { s, notes } = mix();
    s.play(move.name, rumi);
    const squeaks = notes.filter((n) => n.wave === 'pulse');
    assert.equal(squeaks.length, move.hits ?? 1);
    for (const [i, note] of squeaks.entries()) {
      const hit = move.stats[0] + i * (move.gap ?? 0);
      assert.ok(Math.abs(note.at - notes[0].at - hit) < 0.001);
      if (i) assert.ok(note.pan * squeaks[0].pan < 0);
    }
  }
});

test('both laser eyes fire on every hit and interruption only silences the affected side', () => {
  const { s, notes } = mix();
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
  const second = notes.at(-1).bus;
  s.cancelChant(0);
  assert.equal(first.gain.value, 0);
  assert.equal(second.gain.value, 1);
  s.setMode('pause');
  assert.equal(second.gain.value, 0);
});

test('the biscuit whistle waits for launch and mute silences every cue', () => {
  const { s, notes } = mix();
  s.play('range', rumi);
  const start = notes[0].at;
  assert.ok(notes.every((n) => n.at + n.length <= start + arsenal[rumi].range.stats[0]));
  assert.ok(!notes.some((n) => n.wave === 'sine'));
  s.play('launch', rumi);
  assert.ok(notes.some((n) => n.wave === 'sine'));
  const muted = mix();
  muted.s.setMuted(true);
  for (const cue of ['select', 'tug', 'dexter', 'cling', 'lasers', 'range', 'launch'])
    muted.s.play(cue, rumi);
  assert.equal(muted.clips.length + muted.notes.length, 0);
});
