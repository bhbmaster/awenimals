import test from 'node:test';
import assert from 'node:assert/strict';
import { pets } from '../src/pets.js';
import { stages } from '../src/arenas.js';
import { tournament, presets, modeFor } from '../src/modes.js';

test('Tournament visits six distinct stages, ending with Micky at Spring for every selection', () => {
  for (const player of pets.keys()) {
    const run = tournament(pets, stages, player, () => 0.32);
    assert.equal(run.length, 6);
    assert.equal(new Set(run.map((f) => f.stage)).size, 6);
    assert.equal(new Set(run.map((f) => f.enemy)).size, 6);
    assert.equal(stages[run.at(-1).stage].name, 'Spring');
    assert.equal(pets[run.at(-1).enemy].id, 'micky');
    assert.ok(run.slice(0, -1).every((f) => f.enemy !== player));
  }
});
test('Match presets reserve distinct pads, permit shared keys, and support watching both CPUs', () => {
  for (const pads of [[], ['pad1'], ['pad1', 'pad3']]) {
    const devices = ['keyboard', ...pads, 'cpu'].map((id) => ({ id }));
    const p = presets('local', ['keyboard', 'cpu'], devices);
    assert.deepEqual(p, pads.length === 2 ? pads : ['keyboard', pads[0] ?? 'keyboard']);
    assert.equal(modeFor(p), 'local');
    assert.equal(modeFor(presets('watch', p, devices)), 'watch');
    assert.equal(modeFor(['cpu', p[0]]), 'solo');
    assert.deepEqual(presets('tower', ['cpu', 'cpu'], devices), [pads[0] ?? 'keyboard', 'cpu']);
  }
});
