import test from 'node:test';
import assert from 'node:assert/strict';
import { pets } from '../src/pets.js';
import { stages } from '../src/arenas.js';
import { Battle, tournament, presets, modeFor } from '../src/modes.js';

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

test('either side can sweep a battle in two rounds', () => {
  for (const side of [0, 1]) {
    const battle = new Battle();
    assert.deepEqual(battle.wins, [0, 0]);
    assert.equal(battle.round, 1);
    assert.equal(battle.winner, null);
    assert.equal(battle.record(side), null);
    assert.equal(battle.round, 2);
    assert.equal(battle.record(side), side);
    assert.equal(battle.winner, side);
    assert.equal(battle.record(1 - side), side);
    assert.deepEqual(battle.wins, side === 0 ? [2, 0] : [0, 2]);
    assert.equal(battle.round, 2);
  }
});

test('a split forces a deciding round and allows a comeback, never a fourth round', () => {
  for (const first of [0, 1]) {
    for (const last of [0, 1]) {
      const battle = new Battle();
      assert.equal(battle.record(first), null);
      assert.equal(battle.record(1 - first), null);
      assert.deepEqual(battle.wins, [1, 1]);
      assert.equal(battle.winner, null);
      assert.equal(battle.round, 3);
      assert.equal(battle.record(last), last);
      assert.equal(battle.winner, last);
      assert.equal(battle.record(1 - last), last);
      assert.equal(battle.record(last), last);
      assert.deepEqual(battle.wins, last === 0 ? [2, 1] : [1, 2]);
      assert.equal(battle.round, 3);
    }
  }
});

test('invalid round winners leave a battle untouched', () => {
  const battle = new Battle();
  battle.record(1);
  for (const side of [-1, 2, 0.5, '0', false, null, undefined, NaN]) {
    assert.throws(() => battle.record(side), RangeError);
  }
  assert.deepEqual(battle.wins, [0, 1]);
  assert.equal(battle.winner, null);
  assert.equal(battle.round, 2);
});
