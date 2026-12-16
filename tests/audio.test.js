import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { pets } from '../src/pets.js';
import { songs } from '../src/score.js';
import { stages } from '../src/arenas.js';
import { Soundtrack } from '../src/audio.js';

const dir = new URL('../audio/', import.meta.url);
const read = (file) => readFileSync(new URL(file, dir));
const clips = readdirSync(dir).filter((f) => f.endsWith('.wav'));
const voices = Object.fromEntries(
  clips.map((f) => [f.slice(0, -4), read(f).subarray(44).toString('base64')]),
);

test('every original pet has an individual call and Micky has a full four-second purr', () => {
  const calls = pets.slice(0, 12).map(({ id }) => voices[id]);
  assert.ok(calls.every(Boolean));
  assert.equal(new Set(calls).size, 12);
  assert.equal(read('purr.wav').length - 44, 24000 * 2 * 4);
});

test('audio credits cover every file and PCM edits have clean endpoints and headroom', () => {
  const credits = read('README.md').toString();
  for (const file of clips) {
    const data = read(file);
    assert.ok(credits.includes('`' + file + '`'), file);
    assert.equal(data.toString('ascii', 8, 16), 'WAVEfmt ', file);
    assert.equal(data.readUInt16LE(20), 1, file);
    assert.equal(data.readUInt16LE(22), 1, file);
    assert.equal(data.readUInt32LE(24), 24000, file);
    assert.equal(data.readUInt16LE(34), 16, file);
    assert.equal(data.toString('ascii', 36, 40), 'data', file);
    assert.equal(data.readUInt32LE(40), data.length - 44, file);
    assert.ok(Math.abs(data.readInt16LE(44)) < 64, file);
    assert.ok(Math.abs(data.readInt16LE(data.length - 2)) < 64, file);
    let peak = 0;
    for (let i = 44; i < data.length; i += 2) peak = Math.max(peak, Math.abs(data.readInt16LE(i)));
    assert.ok(peak > 3000 && peak < 32000, file);
  }
});

// Only emulate the nodes used for PCM calls. Web Audio timing is in seconds.
function samplePlayer(pack = voices) {
  const s = new Soundtrack(pack);
  const starts = [];
  s.ctx = {
    currentTime: 0,
    createBuffer(channels, frames, rate) {
      const samples = new Float32Array(frames);
      assert.equal(channels, 1);
      return { duration: frames / rate, getChannelData: () => samples };
    },
    createBufferSource: () => ({
      playbackRate: {},
      connect: (out) => out,
      start(t) {
        const name = [...s.buffers.keys()].find((key) => s.buffers.get(key) === this.buffer);
        starts.push({ name, t, end: t + this.buffer.duration / this.playbackRate.value });
      },
      stop() {},
    }),
    createGain: () => ({
      gain: {
        setValueAtTime() {},
        linearRampToValueAtTime() {},
        setTargetAtTime(value) {
          this.value = value;
        },
      },
      connect: (out) => out,
    }),
  };
  s.master = s.ctx.createGain();
  s._note = s._score = () => {};
  s.mode = 'fight';
  s.commentary = true;
  return { s, starts };
}

test('PCM decoder preserves signs, reuses buffers and accepts pets with no sample', () => {
  const { s } = samplePlayer({ sample: Buffer.from([0, 128, 0, 0, 255, 127]).toString('base64') });
  assert.equal(s._voice(0, 'sample'), true);
  const clip = s.buffers.get('sample');
  assert.deepEqual([...clip.getChannelData(0)], [-1, 0, 32767 / 32768]);
  s._voice(1, 'sample');
  assert.equal(s.buffers.get('sample'), clip);
  let played = false;
  s._note = () => {
    played = true;
  };
  s._call(2, 8);
  assert.equal(played, true);
});

test('Bird Watch waits for the speaker to finish and keeps repeated pokes out of the reply', () => {
  const { s, starts } = samplePlayer();
  s.play('peek', 0);
  s.ctx.currentTime = 0.48;
  assert.equal(s.answerPhase(), 0);
  s.play('peek', 0);
  assert.deepEqual(
    starts.map((v) => v.name),
    ['call-winston', 'winstony'],
  );
  assert.ok(starts[1].t > starts[0].end && starts[1].t < starts[0].end + 0.2);
  s.ctx.currentTime = (starts[1].t + starts[1].end) / 2;
  assert.ok(Math.abs(s.answerPhase() - 0.5) < 0.0001);
  s.ctx.currentTime = 2;
  assert.equal(s.answerPhase(), 0);
  s.play('peek', 0);
  assert.equal(starts.at(-1).name, 'honk');
  s.ctx.currentTime = 11;
  s.play('peek', 0);
  assert.equal(starts.at(-2).name, 'call-hey');
});

test('Enzo has a single full woof, a soft whimper and a bark on the first and last bounds', () => {
  const { s, starts } = samplePlayer();
  for (const name of ['select', 'offer', 'plead', 'woof', 'zoomies']) {
    s.play(name, 9);
    s.ctx.currentTime += 1;
  }
  assert.deepEqual(
    starts.map((v) => v.name),
    ['enzo', 'enzo-hop', 'enzo-plead', 'enzo', 'enzo', 'enzo-hop'],
  );
  assert.ok(starts[2].end - starts[2].t > 0.5);
  assert.ok(starts[3].end - starts[3].t < 0.4);
  assert.ok(starts[4].end < starts[5].t);
  assert.ok(Math.abs(starts[5].t - starts[4].t - 0.4) < 0.001);
});

test('Kitty Cat speaks on the big moves, with no ringside commentary required', () => {
  const { s, starts } = samplePlayer();
  s.commentary = false;
  for (const name of ['select', 'groove', 'shuffle', 'dance', 'disco']) {
    s.play(name, 10);
    s.ctx.currentTime += 1;
  }
  assert.deepEqual(
    starts.map((v) => v.name),
    ['kitty', 'kitty', 'kitty', 'kitty-dance', 'kitty-disco', 'kitty'],
  );
  assert.ok(starts[3].end - starts[3].t < 0.92);
  assert.ok(starts[4].end < starts[5].t + 0.02);
  s.setMuted(true);
  s.play('dance', 10);
  assert.equal(starts.length, 6);
});

test('Silent Honk makes no sound, Observe is nonvocal, Bird Watch still chirps without commentary', () => {
  const { s, starts } = samplePlayer();
  const notes = [];
  s._note = (bus, at, wave, pitch) => notes.push({ wave, pitch });
  s.play('silent', 0);
  assert.equal(notes.length, 0);
  s.play('observe', 0);
  assert.ok(notes.length > 0);
  assert.equal(starts.length, 0);
  s.commentary = false;
  s.play('peek', 0);
  assert.ok(notes.some((n) => n.wave === 'sine' && n.pitch[0] > 2000));
  assert.deepEqual(
    starts.map((v) => v.name),
    ['honk'],
  );
});

test('Emmy’s new slides include barks and Micky’s armored loaf moves include a purr', () => {
  for (const [id, name, clip] of [
    [1, 'prism', 'emmy'],
    [1, 'mirage', 'emmy'],
    [8, 'ram', 'purr'],
    [8, 'fort', 'purr'],
  ]) {
    const { s, starts } = samplePlayer();
    s.play(name, id);
    assert.ok(starts.some((v) => v.name === clip));
  }
});

test('Winstony gets alternating, spaced replies during a fight only', () => {
  const { s, starts } = samplePlayer();
  s.setMode('select');
  s.play('quiet', 0);
  s.setMode('fight');
  s.ctx.currentTime = 1;
  s.play('quiet', 8);
  for (const [i, id] of ['quiet', 'loud', 'echo', 'nova'].entries()) {
    s.ctx.currentTime = 2 + i * 30;
    s.play(id, 0);
    s.ctx.currentTime += 9;
    s.play('quiet', 0);
    s.ctx.currentTime += 2;
    s.play(id, 0);
  }
  const lines = starts.filter((v) => v.name.startsWith('call-')).map((v) => v.name);
  assert.deepEqual(lines, [
    'call-ask',
    'call-heard',
    'call-now',
    'call-tell',
    'call-turkey',
    'call-bird',
    'call-whoa',
    'call-tell',
  ]);
});

test('mute, pause and finish silence scheduled speech and responses', () => {
  for (const mode of ['mute', 'pause', 'win']) {
    const { s } = samplePlayer();
    s.play('peek', 0);
    s.ctx.currentTime = 1;
    assert.ok(s.answerPhase() > 0);
    const bus = s.ringside;
    if (mode === 'mute') s.setMuted(true);
    else s.setMode(mode);
    assert.equal(bus.gain.value, 0);
    assert.equal(s.ringside, null);
    assert.equal(s.answerPhase(), 0);
  }
});

test('returning players keep their ringside voice preference until they change it', (t) => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const storage = new Map([['meme-versus.commentary', 'false']]);
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (key) => storage.get(key), setItem: (key, value) => storage.set(key, value) },
  });
  t.after(() => {
    if (before) Object.defineProperty(globalThis, 'localStorage', before);
    else delete globalThis.localStorage;
  });
  const returning = new Soundtrack();
  assert.equal(returning.commentary, false);
  returning.setCommentary(true);
  assert.equal(storage.get('awenimals.commentary'), 'true');
  assert.equal(new Soundtrack().commentary, true);
});

test('speaker switch persists separately, works without storage and leaves pet calls enabled', () => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const storage = new Map();
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: { getItem: (key) => storage.get(key), setItem: (key, value) => storage.set(key, value) },
    });
    const { s, starts } = samplePlayer();
    s.play('loud', 0);
    const bus = s.ringside;
    s.setCommentary(false);
    assert.equal(bus.gain.value, 0);
    assert.equal(new Soundtrack().commentary, false);
    s.ctx.currentTime = 12;
    s.play('peek', 0);
    assert.equal(starts.at(-1).name, 'honk');
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw Error();
      },
    });
    const offline = new Soundtrack();
    offline.setCommentary(false);
    assert.equal(offline.commentary, false);
  } finally {
    if (before) Object.defineProperty(globalThis, 'localStorage', before);
    else delete globalThis.localStorage;
  }
});

test('all arena scores have distinct melodies, playable frequencies, and a deciding-round layer', () => {
  assert.equal(songs.length, stages.length);
  assert.equal(new Set(songs.map((s) => JSON.stringify(s.hook))).size, songs.length);
  assert.equal(new Set(songs.map((s) => s.name)).size, songs.length);
  for (const [stage, song] of songs.entries()) {
    const s = new Soundtrack({});
    s.startBattle(stage);
    assert.equal(s.track, song);
    assert.equal(song.bass.length, 16);
    const count = (decider) => {
      let n = 0;
      s.decider = decider;
      s._note = (_, t, wave, f, length, gain, attack, pan) => {
        n++;
        for (const hz of [f].flat()) assert.ok(hz > 0 && hz < 22050, song.name + ' / ' + wave);
        assert.ok([t, length, gain, attack, pan].every(Number.isFinite));
        assert.ok(length > attack && attack > 0 && gain > 0 && gain < 1);
      };
      for (let i = 0; i < 512; i++) s._beat(i, (i * 15) / song.bpm, 15 / song.bpm);
      return n;
    };
    assert.ok(count(true) > count(false));
    const { s: lines, starts } = samplePlayer();
    lines.startBattle(stage);
    lines.play('disco', 10);
    assert.ok(starts[0].end < starts[1].t + 0.02);
  }
});

test('music selector reaches every song, music-off and auto without muting pet calls', () => {
  for (let arena = 0; arena < songs.length; arena++) {
    const { s, starts } = samplePlayer();
    s.startBattle(arena);
    const cycle = new Set();
    for (let k = 0; k < songs.length; k++) {
      s.nextMusic();
      cycle.add(s.track.name);
    }
    assert.equal(cycle.size, songs.length);
    s.nextMusic();
    assert.equal(s.choice, 'off');
    s.play('woof', 9);
    assert.equal(starts[0].name, 'enzo');
    s.nextMusic();
    assert.equal(s.choice, 'auto');
    assert.equal(s.track, songs[arena]);
    s.setMode('pause');
    s.nextMusic();
    assert.equal(s.preview, true);
    const manual = s.track;
    s.setMode('fight');
    assert.equal(s.preview, false);
    s.startBattle((arena + 2) % songs.length);
    assert.equal(s.track, manual);
  }
});
