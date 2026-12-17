import test from 'node:test';
import assert from 'node:assert/strict';
import { pets } from '../src/pets.js';
import { stages } from '../src/arenas.js';
import { Battle, exitSequence, tournament, presets, modeFor, modeNames, screensaver, resultMenu } from '../src/modes.js';

test('solo wins advance from the left after five seconds on either human seat', () => {
  const next = () => {}, rematch = () => {}, roster = () => {};
  for (const seat of [0, 1]) {
    const win = resultMenu('solo', seat, seat, { next, rematch, roster });
    assert.equal(win.seconds, 5);
    assert.deepEqual(win.actions, [['Next rival', next], ['Rematch', rematch], ['Change fighters', roster]]);
    const loss = resultMenu('solo', 1 - seat, seat, { next, rematch, roster });
    assert.equal(loss.seconds, 0);
    assert.deepEqual(loss.actions, [['Rematch', rematch], ['Change fighters', roster], ['Next rival', next]]);
  }
});

test('local results wait for a choice and CPU shows retain Next fight', () => {
  const callbacks = { next: () => {}, rematch: () => {}, roster: () => {} };
  for (const winner of [0, 1]) {
    const local = resultMenu('local', winner, 0, callbacks);
    assert.equal(local.seconds, 0);
    assert.deepEqual(local.actions.map(([label]) => label), ['Rematch', 'Change fighters', 'Next arena']);
    const watch = resultMenu('watch', winner, 0, callbacks);
    assert.equal(watch.seconds, 5);
    assert.deepEqual(watch.actions[0], ['Next fight', callbacks.next]);
  }
});

const exits = ['broom', 'tornado', 'comet', 'fan', 'balloons', 'trampoline', 'squirrel',
  'dust', 'blackhole', 'hole'];

test('new rivals and tower advances get varied exits without repeats across a shuffle boundary', () => {
  for (const mode of ['solo', 'tower', 'watch']) {
    for (const roll of [0, 0.43, 0.999]) {
      const next = exitSequence(mode, 'fan', () => roll);
      const first = exits.map(() => next());
      const second = exits.map(() => next());
      assert.equal(first[0], exits[Math.floor(roll * exits.length)]);
      assert.deepEqual(new Set(first), new Set(exits));
      assert.deepEqual(new Set(second), new Set(exits));
      assert.notEqual(first.at(-1), second[0]);
    }
  }
});

test('Screensaver still honors the first exit link and loops in order', () => {
  for (const [i, first] of exits.entries()) {
    const next = exitSequence('saver', first.toUpperCase());
    assert.deepEqual(exits.map(() => next()), [...exits.slice(i), ...exits.slice(0, i)]);
    assert.equal(next(), first);
  }
  assert.equal(exitSequence('saver', 'unknown')(), 'broom');
});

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
test('all arenas and every new fighter can appear across six-floor tournaments', () => {
  assert.ok(stages.length >= 9);
  assert.deepEqual(pets.slice(12, 16).map((p) => p.id), ['barkleigh', 'badger', 'harambe', 'punch']);
  const visited = new Set();
  const rivals = new Set();
  const player = pets.findIndex((p) => p.id === 'micky');
  // Sample different shuffles to catch a list truncated before, instead of after, shuffling.
  for (let i = 0; i < 64; i++) {
    const run = tournament(pets, stages, player, () => i / 64);
    assert.equal(run.length, 6);
    for (const floor of run) {
      visited.add(floor.stage);
      rivals.add(floor.enemy);
    }
  }
  assert.deepEqual(visited, new Set(stages.keys()));
  assert.deepEqual(rivals, new Set(pets.keys()));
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

test('Training gives the available controls to P1 and reserves P2 for the dummy', () => {
  const options = ['keyboard', 'pad1', 'pad2', 'cpu'].map((id) => ({ id }));
  assert.equal(modeNames.training, 'Training');
  assert.deepEqual(presets('training', ['pad2', 'pad1'], options), ['pad2', 'cpu']);
  assert.deepEqual(presets('training', ['cpu', 'keyboard'], options), ['keyboard', 'cpu']);
  assert.deepEqual(presets('training', ['cpu', 'cpu'], options), ['pad1', 'cpu']);
  assert.deepEqual(presets('training', ['cpu', 'cpu'], []), ['keyboard', 'cpu']);
});

test('Screensaver selects two CPUs without changing the ordinary CPU vs CPU preset', () => {
  const options = ['keyboard', 'pad1', 'pad2', 'cpu'].map((id) => ({ id }));
  const seats = presets('saver', ['pad1', 'pad2'], options);
  assert.deepEqual(seats, ['cpu', 'cpu']);
  assert.equal(modeNames.saver, 'Screensaver');
  assert.equal(modeFor(seats), 'watch');
  assert.deepEqual(presets('local', seats, options), ['pad1', 'pad2']);
});

test('Screensaver counts the opening bout and exhausts each rotation before repeating', () => {
  // An odd roster or a mirror match offsets the fighter and arena cycles.
  for (const roster of [pets, pets.slice(0, -1)]) {
    for (const enemy of [0, roster.length - 1]) {
      for (const roll of [0, 0.42, 0.999]) {
        let last = { player: 0, enemy, stage: 2 };
        const next = screensaver(roster, stages, last.player, last.enemy, last.stage, () => roll);
        const seen = new Set([last.player, last.enemy]);
        const arenas = new Set([last.stage]);
        for (let i = 0; i < 60; i++) {
          const bout = next();
          assert.notEqual(bout.player, bout.enemy);
          for (const id of [bout.player, bout.enemy]) {
            assert.ok(roster[id]);
            assert.notEqual(id, last.player);
            assert.notEqual(id, last.enemy);
            if (seen.size === roster.length) seen.clear();
            assert.ok(!seen.has(id));
            seen.add(id);
          }
          assert.ok(stages[bout.stage]);
          assert.notEqual(bout.stage, last.stage);
          if (arenas.size === stages.length) arenas.clear();
          assert.ok(!arenas.has(bout.stage));
          arenas.add(bout.stage);
          last = bout;
        }
      }
    }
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
