import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { pets } from '../src/pets.js';
import { songs } from '../src/score.js';
import { stages } from '../src/arenas.js';
import { Soundtrack } from '../src/audio.js';
import { moves } from '../src/moves.js';
import { arsenal } from '../src/arsenal.js';
import { arts } from '../src/arts.js';

const dir = new URL('../audio/', import.meta.url);
const read = (file) => readFileSync(new URL(file, dir));
const clips = readdirSync(dir).filter((f) => f.endsWith('.wav'));
const voices = Object.fromEntries(
  clips.map((f) => [f.slice(0, -4), read(f).subarray(44).toString('base64')]),
);

test('every original pet has an individual call and Micky has a full four-second purr', () => {
  const calls = pets.slice(0, 16).map(({ id }) => voices[id]);
  assert.ok(calls.every(Boolean));
  assert.equal(new Set(calls).size, 16);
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
      start(t, offset = 0) {
        const name = [...s.buffers.keys()].find((key) => s.buffers.get(key) === this.buffer);
        const rate = this.playbackRate.value;
        this.event = { name, t, rate, offset, end: t + (this.buffer.duration - offset) / rate };
        starts.push(this.event);
      },
      stop(t) {
        this.event.end = Math.min(this.event.end, t);
      },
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

function installGlobals(t, globals) {
  for (const [name, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else delete globalThis[name];
    });
  }
}

test('autoplay resumes on the first click, touch or key with no backlog of hits', async (t) => {
  const win = new EventTarget();
  installGlobals(t, { AudioContext: class {}, window: win });
  for (const type of ['click', 'pointerdown', 'touchend', 'keydown']) {
    const { s, starts } = samplePlayer();
    let attempts = 0,
      songs = 0;
    s.ctx.state = 'suspended';
    s.ctx.resume = async () => {
      if (++attempts === 1) throw new Error('gesture required');
      s.ctx.state = 'running';
    };
    s._score = () => songs++;
    s.unlock();
    s.play('select', 0);
    assert.equal(starts.length, 0);
    win.dispatchEvent(new Event(type));
    await Promise.resolve();
    win.dispatchEvent(new Event(type));
    assert.equal(attempts, 2);
    assert.equal(songs, 1);
    assert.equal(s.gesture, null);
    s.play('select', 0);
    assert.equal(starts.length, 1);
  }
});

test('a hidden tab stops polling and a touch can resume an already unlocked interrupted context', async (t) => {
  const win = new EventTarget();
  const doc = new EventTarget();
  const timers = new Set();
  class Context extends EventTarget {
    state = 'running';
    currentTime = 0;
    createGain = samplePlayer().s.ctx.createGain;
    async resume() {
      this.state = 'running';
      this.dispatchEvent(new Event('statechange'));
    }
  }
  installGlobals(t, {
    AudioContext: Context,
    window: win,
    document: doc,
    setInterval(fn) {
      timers.add(fn);
      return fn;
    },
    clearInterval(fn) {
      timers.delete(fn);
    },
  });
  const s = new Soundtrack({});
  s._createGraph = (c) => {
    s.master = c.createGain();
  };
  s._note = () => {};
  s.startBattle(1);
  s.unlock();
  assert.equal(timers.size, 1);
  const tick = s.fightTick;
  doc.hidden = true;
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(timers.size, 0);
  s.ctx.currentTime += 120;
  doc.hidden = false;
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(timers.size, 1);
  assert.ok(s.fightTick > tick && s.fightTick <= tick + 2);
  s.ctx.state = 'interrupted';
  s.ctx.dispatchEvent(new Event('statechange'));
  assert.equal(timers.size, 0);
  s.setMode('pause');
  win.dispatchEvent(new Event('touchend'));
  s.setMode('fight');
  await Promise.resolve();
  assert.equal(s.ctx.state, 'running');
  assert.equal(s.gesture, null);
  assert.equal(timers.size, 1);
  s.setMuted(true);
  assert.equal(timers.size, 0);
});

test('unsupported custom waves use triangles and music reuses panners on the same bus', (t) => {
  let pans = 0;
  const param = { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} };
  const node = () => ({
    connect: (to) => to,
    gain: param,
    pan: {},
    frequency: {},
    start() {},
    stop() {},
  });
  class Context {
    state = 'running';
    createDynamicsCompressor = () => ({
      ...node(),
      threshold: {},
      knee: {},
      ratio: {},
      attack: {},
      release: {},
    });
    createGain = node;
    createBuffer = () => ({ getChannelData: () => new Float32Array(16) });
    createPeriodicWave() {
      throw new Error('unsupported');
    }
    createOscillator = node;
    createStereoPanner() {
      pans++;
      return node();
    }
  }
  installGlobals(t, { AudioContext: Context });
  const s = new Soundtrack({});
  s._score = () => {};
  s.unlock();
  s.music = node();
  const play = (bus, pan) => s._note(bus, 0, 'keys', 440, 0.2, 0.07, 0.01, pan);
  assert.equal(play(s.music, 0.25).type, 'triangle');
  play(s.music, 0.25);
  assert.equal(pans, 1);
  play(s.music, -0.25);
  play(s.master, 0.25);
  assert.equal(pans, 3);
});

test('a failed audio graph leaves the round playable and does not allocate a context on every tap', (t) => {
  let attempts = 0;
  class Context {
    createDynamicsCompressor() {
      attempts++;
      throw new Error('unsupported');
    }
  }
  installGlobals(t, { AudioContext: Context });
  const s = new Soundtrack({});
  s.unlock();
  s.startBattle(0);
  s.play('ready');
  s.unlock();
  s.setMode('pause');
  assert.equal(s.ctx, null);
  assert.equal(attempts, 1);
});

test('Barkleigh answers with her own double bark and times her two yaps to their hits', () => {
  const id = pets.findIndex((p) => p.id === 'barkleigh');
  const { s, starts } = samplePlayer();
  s.play('select', id);
  s.commentary = false;
  for (const cue of ['select', 'yap', 'chew', 'squirrel', 'stampede', 'range']) {
    s.ctx.currentTime++;
    s.play(cue, id);
  }
  assert.deepEqual(
    starts.map((v) => v.name),
    ['name-barkleigh', ...Array(7).fill('barkleigh')],
  );
  assert.ok(starts[1].end - starts[1].t > 0.6);
  assert.ok(Math.abs(starts[3].t - starts[2].t - 0.15) < 0.001);
});

test('Barkleigh’s fetch, crunch and squirrel make three different release sounds', () => {
  const id = pets.findIndex((p) => p.id === 'barkleigh');
  const signatures = ['tennis', 'chew', 'squirrel'].map((shot) => {
    const { s, starts } = samplePlayer();
    const waves = [];
    s._note = (_, at, wave) => waves.push(wave);
    s.play('launch', id, 0, shot);
    assert.equal(starts.length, 0);
    assert.ok(waves.length);
    return waves.join();
  });
  assert.equal(new Set(signatures).size, 3);
});

test('Badger’s name gets a short riff, the tunnel gets a sung bar and victory respects the cooldown', () => {
  const id = pets.findIndex((p) => p.id === 'badger');
  const { s, starts } = samplePlayer();
  const riff = [];
  s._note = (_, t, wave, pitch) => {
    if (wave === 'funk') riff.push(pitch);
  };
  s.play('select', id);
  const tease = riff.splice(0);
  assert.equal(tease.length, 4);
  s.commentary = false;
  s.ctx.currentTime = 1;
  s.play(moves[id].ultimate.name, id, 1);
  assert.equal(riff.length, 8);
  assert.deepEqual(tease, riff.slice(0, 4));
  assert.equal(starts[0].name, 'name-badger');
  assert.equal(starts[1].name, 'badger-chant');
  assert.ok(Math.abs(starts[1].end - starts[1].t - (4 * 60) / 130) < 0.001);
  const bus = s.chant;
  s.ctx.currentTime = 1.29;
  s.setMode('win', { side: 1 });
  assert.equal(s.chant, bus);
  s.ctx.currentTime = 6;
  s.play('victory', id);
  assert.equal(starts.at(-1).name, 'badger');
  s.ctx.currentTime = 12;
  s.play('victory', id);
  assert.equal(starts.at(-1).name, 'badger-chant');
  s.setMode('select');
  assert.equal(s.chant, null);
});

test('each new fighter has a call, named selection, special effects and a unique projectile', () => {
  const releases = new Set();
  for (const pet of ['barkleigh', 'badger', 'harambe', 'punch']) {
    const id = pets.findIndex((p) => p.id === pet);
    const { s, starts } = samplePlayer();
    const kit = moves[id];
    const notes = [];
    s._note = (_, at, wave, pitch, length, gain, attack = 0.004) => {
      assert.ok(at >= s.ctx.currentTime && length > attack && attack > 0 && gain > 0 && gain < 1);
      for (const f of [pitch].flat()) assert.ok(f > 0 && f < 22050);
      notes.push([wave, pitch]);
    };
    s.play('select', id);
    assert.equal(starts[0].name, 'name-' + pet);
    s.commentary = false;
    for (const cue of [
      kit.skill.name,
      kit.tech.name,
      pets[id].kind,
      kit.ultimate.name,
      'range',
      'launch',
    ]) {
      notes.length = 0;
      s.ctx.currentTime += 2;
      s.play(cue, id, 0, cue === 'launch' ? arsenal[id].range.name : undefined);
      assert.ok(notes.length, cue);
    }
    assert.ok(starts.some((v) => v.name === pet));
    releases.add(notes.join());
  }
  assert.equal(releases.size, 4);
});

test('elemental specials place a distinct stereo burst at each move’s impact', () => {
  const signatures = new Set();
  for (const [pet, cue] of [['bender', 'lightning'], ['badger', 'fire'], ['pesto', 'freeze']]) {
    const id = pets.findIndex(p => p.id === pet);
    const move = moves[id].lowSpecial;
    assert.equal(move.name, cue);
    const { s, starts } = samplePlayer();
    const notes = [];
    s._note = (_, at, wave, pitch, duration, gain, attack = 0.004, pan = 0) => {
      assert.ok(duration > attack && attack > 0 && gain > 0 && gain < 1);
      for (const f of [pitch].flat()) assert.ok(f > 0 && f < 22050);
      notes.push({ at, wave, pan });
    };
    s.play(cue, id);
    assert.equal(starts[0].name, pet);
    const impact = starts[0].t + move.stats[0];
    assert.ok(notes.some(n => n.at === impact && n.wave === 'noise'), cue);
    assert.ok(notes.some(n => n.pan < 0) && notes.some(n => n.pan > 0), cue);
    signatures.add(notes.map(n => n.wave).join());
    const demo = samplePlayer();
    notes.length = 0;
    demo.s._note = s._note;
    demo.s.play(cue, id, 0, move, 2);
    const slowImpact = demo.starts[0].t + 2 * move.stats[0];
    assert.ok(notes.some(n => n.at === slowImpact && n.wave === 'noise'), cue);
  }
  assert.equal(signatures.size, 3);
});

test('directional cues vary across each kit and save projectile sounds for launch', () => {
  for (const [id, kit] of arts.entries()) {
    const signatures = new Set();
    for (const move of Object.values(kit)) {
      const { s } = samplePlayer();
      const notes = [];
      s._note = (_, at, wave, pitch, length, gain, attack = 0.004) => {
        assert.ok(at >= 0 && length > attack && attack > 0 && gain > 0 && gain < 1);
        for (const f of [pitch].flat()) assert.ok(f > 0 && f < 22050);
        notes.push({ at, wave, pitch, length });
      };
      s.play('motion', id, 0, move);
      if (move.shot) {
        assert.ok(notes.every((n) => n.at + n.length <= move.stats[0] + 0.004));
        s.ctx.currentTime += move.stats[0];
        s.play('launch', id, 0, move);
      }
      assert.ok(
        notes.some((n) => n.at >= move.stats[0]),
        move.name,
      );
      signatures.add(JSON.stringify(notes.map((n) => [n.wave, n.pitch])));
    }
    assert.equal(signatures.size, Object.keys(kit).length, pets[id].name);
  }
});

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

test('Pop Cat uses the first chirp for a snap, the second for a bubble and both for a volley', () => {
  const { s, starts } = samplePlayer();
  for (const cue of ['snap', 'bubble', 'pop', 'chorus']) {
    s.play(cue, pets.findIndex(p => p.id === 'oatmeal'));
    s.ctx.currentTime++;
  }
  assert.deepEqual(starts.map(v => v.name), Array(4).fill('oatmeal'));
  assert.equal(s.buffers.size, 1);
  const [snap, bubble, ...volleys] = starts;
  const sourceEnd = v => v.offset + (v.end - v.t) * v.rate;
  assert.ok(snap.offset === 0 && sourceEnd(snap) > 0.12 && sourceEnd(snap) < 0.26);
  assert.ok(bubble.offset > 0.12 && bubble.offset < 0.26 && sourceEnd(bubble) > 0.37);
  assert.ok(volleys.every(v => v.offset === 0 && sourceEnd(v) > 0.37));
});

test('Kabosu takes a breath between the two spins at both training speeds', () => {
  const id = pets.findIndex(p => p.id === 'kabosu');
  const move = moves[id].ultimate;
  for (const speed of [1, 2]) {
    const { s, starts } = samplePlayer();
    s.play(move.name, id, 0, move, speed);
    assert.deepEqual(starts.map(v => v.name), ['kabosu', 'kabosu-bark']);
    const [a, b] = starts;
    assert.ok(Math.abs(b.t - a.t - move.gap * speed) < 1e-6);
    // The source stops two milliseconds after reaching silence.
    assert.ok(a.end <= b.t + 0.0021);
    assert.ok(b.end - b.t >= 0.31);
    assert.ok(a.rate > b.rate);
  }
});

test('short moves leave room for the natural call, including Pesto’s breath and Moo’s snort', () => {
  for (const [pet, cue, duration] of [
    ['kabosu', 'curl', 0.3], ['kabosu', 'wow', 0.3],
    ['grumpy', 'glare', 0.42], ['grumpy', 'vacuum', 0.52],
    ['moo', 'chomp', 0.28], ['moo', 'skid', 0.43],
    ['pesto', 'flap', 0.39], ['pesto', 'slide', 0.4],
    ['kitty', 'groove', 0.32], ['kitty', 'shuffle', 0.32],
  ]) {
    const { s, starts } = samplePlayer();
    s.play(cue, pets.findIndex(p => p.id === pet));
    assert.deepEqual(starts.map(v => v.name), [cue === 'wow' ? 'kabosu-bark' : pet], cue);
    const call = starts[0];
    assert.ok(Math.abs(call.rate - 1) <= 0.05, cue);
    assert.ok(call.end - call.t >= duration, cue);
    assert.equal(call.offset > 0, cue === 'vacuum' || cue === 'shuffle', cue);
  }
});

test('Kitty Cat sings both two-bar refrains and keeps the short lines for fast repeats', () => {
  const { s, starts } = samplePlayer();
  s.commentary = false;
  for (const [t, name] of [[0, 'select'], [1, 'groove'], [2, 'shuffle'], [3, 'dance'],
    [4, 'disco'], [6.6, 'dance'], [7.7, 'disco'], [11.3, 'disco']]) {
    s.ctx.currentTime = t;
    s.play(name, 10, 0);
  }
  assert.deepEqual(
    starts.map((v) => v.name),
    ['kitty', 'kitty', 'kitty', 'kitty-meow-break', 'kitty-dance', 'kitty-dance-break', 'kitty-disco', 'kitty'],
  );
  for (const i of [3, 5]) assert.ok(Math.abs(starts[i].end - starts[i].t - 8 * 60 / 140) < 0.01);
  assert.ok(starts[4].end - starts[4].t < 0.92);
  assert.ok(starts[6].end < starts[7].t + 0.02);
  s.setMuted(true);
  s.play('dance', 10);
  assert.equal(starts.length, 8);
});

test('the singing follows Kitty’s jaw after the attack, yields to beam and resets between rounds', () => {
  const { s, starts } = samplePlayer();
  s.play('dance', 10, 1);
  const levels = [];
  for (let i = 0; i < 50; i++) {
    s.ctx.currentTime = 2 + i * 0.025;
    levels.push(s.mouthLevels()[1]);
    assert.equal(s.mouthLevels()[0], 0);
  }
  assert.ok(Math.max(...levels) > 0.3 && Math.min(...levels) < 0.1);
  s.play('beam', 8, 0);
  assert.equal(s.chants.has(1), false);
  s.ctx.currentTime += 0.2;
  s.play('disco', 10, 1);
  assert.deepEqual(starts.map(v => v.name), ['kitty-meow-break', 'beam']);
  s.finishRound();
  s.play('dance', 10, 1);
  assert.equal(starts.at(-1).name, 'kitty-meow-break');
});

test('animal efforts take a breath per seat while Winstony has four distinct honks', () => {
  const { s, starts } = samplePlayer();
  s.commentary = false;
  for (const cue of ['quiet', 'loud', 'echo', 'range']) {
    s.play(cue, 0, 0);
    s.ctx.currentTime++;
  }
  assert.deepEqual(starts.map(v => v.name), ['winstony', 'honk', 'honk-echo', 'honk-long']);
  for (const id of [0, 1, 2, 3, 4, 5, 8, 9, 10, 11]) {
    const { s, starts } = samplePlayer();
    s.play('upper', id, 0);
    s.play('upper', id, 1);
    s.ctx.currentTime = 0.4;
    s.play('air', id, 0);
    assert.equal(starts.length, 2, pets[id].name);
    s.ctx.currentTime = 1.5;
    s.play('air', id, 0);
    assert.notEqual(starts[0].name, starts[2].name, pets[id].name);
  }
});

test('Bender asks one question or two and still trills on ordinary attacks', () => {
  const { s, starts } = samplePlayer();
  s.commentary = false;
  s.play('stun', 2, 0);
  s.ctx.currentTime = 1;
  s.play('question', 2, 0);
  assert.deepEqual(starts.map(v => v.name), Array(3).fill('bender-huh'));
  assert.equal(starts[0].rate, 1);
  assert.ok(starts[2].rate > starts[1].rate);
  assert.ok(starts[2].t - starts[1].t > 0.32);
  // The echo of the first syllable may end before the second jaw motion.
  s.ctx.currentTime = starts[2].t + 0.15;
  assert.ok(s.mouthLevels()[0] > 0.2);
  s.ctx.currentTime = 3;
  s.play('upper', 2, 0);
  assert.equal(starts.at(-1).name, 'bender-trill');
});

test('Micky, Harambe and Punch finish their calls and give the beam priority', () => {
  const { s, starts } = samplePlayer();
  s.commentary = false;
  for (const [variant, cue, voice] of [
    [14, 'knuckle', 'harambe-huff'], [14, 'drum', 'harambe'], [14, 'tremor', 'harambe-roar'],
    [15, 'perch', 'punch-chirp'], [15, 'plush', 'punch'], [15, 'parade', 'punch-chatter'],
    [8, 'bonk', 'mew'], [8, 'meow', 'micky'],
  ]) {
    s.play(cue, variant, 1);
    const { name, t, end, rate } = starts.at(-1);
    assert.equal(name, voice, cue);
    assert.ok(Math.abs((end - t) * rate - s.buffers.get(voice).duration) < 0.0001, cue);
    assert.equal(s.efforts.get(1).name, voice);
    s.ctx.currentTime += 1.5;
  }
  s.play('beam', 8, 0);
  s.ctx.currentTime += 0.2;
  s.play('tremor', 14, 1);
  s.play('parade', 15, 1);
  s.play('question', 2, 1);
  assert.equal(s.efforts.size, 0);
  assert.equal(starts.at(-1).name, 'beam');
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

test('the Lab remembers its own voice setting and leaves both earlier settings untouched', (t) => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const storage = new Map([['meme-versus.commentary', 'false'], ['awenimals.commentary', 'false']]);
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (key) => storage.get(key), setItem: (key, value) => storage.set(key, value) },
  });
  t.after(() => {
    if (before) Object.defineProperty(globalThis, 'localStorage', before);
    else delete globalThis.localStorage;
  });
  const lab = new Soundtrack();
  assert.equal(lab.commentary, true);
  lab.setCommentary(false);
  assert.equal(new Soundtrack().commentary, false);
  lab.setCommentary(true);
  assert.equal(storage.get('awenimals.lab.commentary'), 'true');
  assert.equal(storage.get('awenimals.commentary'), 'false');
  assert.equal(storage.get('meme-versus.commentary'), 'false');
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
    lines.ctx.currentTime += 4;
    lines.play('disco', 10);
    assert.ok(starts[0].end < starts[1].t);
    assert.ok(starts[1].end < starts[2].t + 0.02);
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
