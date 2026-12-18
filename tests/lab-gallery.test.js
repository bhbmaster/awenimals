import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { pets } from '../src/pets.js';
import { stages } from '../src/arenas.js';
import { lessonsFor } from '../src/lessons.js';

const gallery = new URL('../preview/lab/', import.meta.url);
const shots = JSON.parse(readFileSync(new URL('shots.json', gallery), 'utf8'));
const originalOnly = new Set(['badger', 'harambe', 'punch']);

test('the gallery covers each fighter once with a valid arena, face zoom and move', () => {
  assert.deepEqual(shots.map(s => s.id).sort(), pets.map(p => p.id).sort());
  for (const { id, stage, face, move } of shots) {
    assert.ok(stages.some(s => s.name === stage), id);
    assert.ok(face.length === 2 && face.every(n => Number.isFinite(n) && n >= 0 && n <= 1), id);
    const index = pets.findIndex(p => p.id === id);
    // The training list also knows the fighter's uppercut, ranged shot
    // and alternate inputs such as Winstony's two honks.
    const labels = lessonsFor(index).filter(l => l.group === 'Move').map(l => l.name);
    for (const name of move.split(' + ')) assert.ok(labels.includes(name), id + ' ' + name);
  }
});

function riff(file, type) {
  const bytes = readFileSync(new URL(file, gallery));
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', file);
  assert.equal(bytes.readUInt32LE(4) + 8, bytes.length, file);
  assert.equal(bytes.toString('ascii', 8, 16), type, file);
  return bytes;
}

test('each slider has two distinct 1440 × 1080 VP8L frames', () => {
  function frame(file) {
    const bytes = riff('frames/' + file, 'WEBPVP8L');
    const length = bytes.readUInt32LE(16);
    assert.equal(length + (length & 1) + 20, bytes.length, file);
    assert.equal(bytes[20], 0x2f, file);
    // VP8L packs width and height minus one into adjacent 14-bit fields.
    const bits = bytes.readUInt32LE(21);
    assert.equal((bits & 0x3fff) + 1, 1440, file);
    assert.equal(((bits >>> 14) & 0x3fff) + 1, 1080, file);
    return bytes.subarray(25, 20 + length);
  }
  for (const { id } of shots)
    assert.ok(!frame(id + '-main.webp').equals(frame(id + '-lab.webp')), id);
});

test('only revised voices get a second stereo 48 kHz PCM16 audition', () => {
  function samples(file) {
    const wav = riff('sounds/' + file, 'WAVEfmt ');
    assert.deepEqual([wav.readUInt16LE(20), wav.readUInt16LE(22), wav.readUInt32LE(24),
      wav.readUInt16LE(34)], [1, 2, 48000, 16], file);
    assert.equal(wav.toString('ascii', 36, 40), 'data', file);
    assert.equal(wav.readUInt32LE(40), wav.length - 44, file);
    const pcm = wav.subarray(44);
    assert.ok(pcm.length % 4 === 0 && pcm.some(byte => byte !== 0), file);
    return pcm;
  }
  const files = readdirSync(new URL('sounds/', gallery));
  for (const shot of shots) {
    const { id } = shot, lab = id + '-lab.wav';
    assert.equal(shot.changed, !originalOnly.has(id), id);
    assert.equal(files.includes(lab), shot.changed, id);
    const original = samples(id + '-main.wav');
    if (shot.changed) assert.ok(!original.equals(samples(lab)), id);
  }
});
