import test from 'node:test';
import assert from 'node:assert/strict';
import { Soundtrack } from '../src/audio.js';
import { pets } from '../src/pets.js';
import { elementFor } from '../src/moves.js';

function schedule(id, scale) {
  const move = elementFor(id);
  const audio = new Soundtrack({});
  const notes = [];
  let call;
  audio.ctx = { currentTime: 5 };
  audio._voice = (at, name, rate, gain, length) => {
    call = { at, name, rate, length };
  };
  audio._note = (_, at, wave, pitch, length, gain, attack = 0.004, pan = 0) => {
    assert.ok(length > attack && attack > 0 && gain > 0 && gain < 1);
    assert.ok(Math.abs(pan) <= 1);
    for (const f of [pitch].flat()) assert.ok(f > 0 && f < 22050);
    notes.push({ at, wave, pitch, pan });
  };
  // Check the default lookup too. Demos explicitly pass the move and speed.
  if (scale === 1) audio.play(move.name, id);
  else audio.play(move.name, id, 0, move, scale);
  assert.equal(call?.name, move.name === 'gale' ? 'honk' : pets[id].id, move.name);
  assert.equal(call.length, move.stats[0] * scale);
  assert.ok(notes.some(n => n.pan < 0) && notes.some(n => n.pan > 0), move.name);

  const atTime = (time, wave) =>
    notes.some(n => n.wave === wave && Math.abs(n.at - call.at - time * scale) < 1e-8);
  assert.ok(atTime(0, notes[0].wave));
  for (let i = 0; i < (move.hits ?? 1); i++)
    assert.ok(atTime(move.stats[0] + i * (move.gap ?? 0), 'noise'), move.name);
  if (move.name === 'scatter') assert.ok(atTime(move.stats[0] + move.stats[4], 'mallet'));
  return JSON.stringify([call.rate, notes.map(n => [n.wave, n.pitch])]);
}

test('each element keeps its own sound and follows every hit at full and half speed', () => {
  const signatures = new Set();
  const elements = new Set();
  for (const [id] of pets.entries()) {
    const signature = schedule(id, 1);
    assert.equal(schedule(id, 2), signature, pets[id].id);
    signatures.add(signature);
    elements.add(elementFor(id).name);
  }
  assert.equal(signatures.size, elements.size);
});
