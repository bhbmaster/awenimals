import test from 'node:test';
import assert from 'node:assert/strict';
import { ROUND_SECONDS, STEP } from '../src/combat.js';
import { pets } from '../src/pets.js';
import { Motions } from '../src/motions.js';
import { elementFor, moves } from '../src/moves.js';
import { TrainingMatch } from '../src/training.js';

const id = (name) => pets.findIndex((p) => p.id === name);
function advance(game, seconds) {
  for (let n = 0; n < Math.round(seconds / STEP); n++) game.step();
}

test('practice ignores the second controller, timers, food, knockouts and meter costs', () => {
  const events = [];
  const game = new TrainingMatch(id('micky'), id('bender'), 2, (type) => events.push(type));
  const [p, b] = game.players;
  game.cmd('special', 1);
  game.step({}, STEP, { axis: 1, down: true, guard: true });
  advance(game, ROUND_SECONDS + 1);
  assert.equal(game.remaining, Infinity);
  assert.equal(game.food, null);
  assert.deepEqual(events, []);
  assert.equal(b.x, 0.65);
  assert.equal(p.hp, p.maxHp);
  b.hp = 1;
  p.comboTime = 0.5;
  p.combo = 1;
  game.cmd('special');
  advance(game, 0.4);
  assert.ok(events.includes('hit'));
  assert.equal(p.meter, 100);
  assert.equal(game.winner, null);
  assert.ok(!events.includes('finish'));
  assert.equal(b.hp, b.maxHp);
  advance(game, 2);
  assert.equal(b.hp, b.maxHp);
});

test('reset cancels a demo, clears queued moves and shots and restores control', () => {
  const game = new TrainingMatch(id('barkleigh'), id('emmy'), 1);
  game.demo();
  advance(game, 0.6);
  assert.ok(game.playing && game.progress > 0);
  game.reset();
  assert.equal(game.playing, false);
  game.cmd('special');
  advance(game, 0.25);
  assert.equal(game.shots.length, 1);
  game.cmd('up');
  game.reset();
  assert.equal(game.shots.length, 0);
  assert.equal(game.players[0].queue.length, 0);
  assert.equal(game.progress, 0);
  assert.deepEqual(game.recent, []);
  assert.deepEqual(game.players.map((p) => p.x), [-0.65, 0.65]);
  assert.equal(game.lesson.name, 'Squirrel Alert');
});

test('the practice coach follows contacts, rejects whiffs and waits for the final hit', () => {
  const game = new TrainingMatch(id('winstony'), id('kabosu'), 0);
  game.players[0].x = -3;
  game.cmd('light');
  advance(game, 0.5);
  assert.deepEqual(game.recent, ['light']);
  assert.equal(game.progress, 0);
  game.reset();
  game.cmd('light');
  game.cmd('light');
  game.cmd('skill', 0, true);
  assert.equal(game.progress, 0);
  const steps = [];
  for (let tick = 0; tick < 2 / STEP; tick++) {
    game.step();
    if (game.best > steps.length) steps.push(game.progress);
  }
  assert.deepEqual(steps, [1, 2, 2, 3]);
  assert.equal(game.success, true);
  assert.deepEqual(game.recent, game.lesson.keys);
  game.autoAdvance = false;
  game.cmd('heavy');
  game.step();
  assert.equal(game.progress, 0);
});

test('a late follow-up and a low variation cannot complete the listed route', () => {
  const game = new TrainingMatch(id('micky'), id('enzo'), 0);
  game.cmd('light');
  game.cmd('light');
  advance(game, 0.55);
  assert.equal(game.progress, 2);
  game.cmd('skill', 0, false, true);
  game.step();
  assert.equal(game.progress, 0);
  assert.equal(game.recent.at(-1), 'lowSkill');
  game.reset();
  game.cmd('light');
  game.cmd('light');
  advance(game, 1);
  assert.equal(game.progress, 2);
  game.cmd('skill');
  advance(game, 0.22);
  assert.equal(game.progress, 0);
});

test('every demo connects as a single combo against every rival and returns to practice', () => {
  for (const [i, pet] of pets.entries()) {
    for (const [j, rival] of pets.entries()) {
      const label = pet.name + ' vs ' + rival.name;
      const hits = [];
      const game = new TrainingMatch(i, j, 1, (type, p, data) => {
        if (type === 'hit') hits.push(data.name);
      });
      game.demo();
      const steps = [];
      let complete = false;
      for (let tick = 0; tick < 8 / STEP && game.playing; tick++) {
        game.cmd('heavy');
        game.step({ guard: true, axis: -1 }, STEP, { guard: true });
        if (game.progress > steps.length) steps.push(game.recent.at(-1));
        if (game.success) {
          complete = true;
          assert.equal(game.best, hits.length, label);
        }
      }
      assert.ok(complete, label);
      assert.deepEqual(steps, pet.combo.keys, label);
      assert.equal(game.playing, false, label);
      assert.equal(game.progress, 0, label);
      assert.equal(game.players[1].hp, game.players[1].maxHp, label);
    }
  }
});

test('input history remembers a motion as entered even across a side switch', () => {
  const game = new TrainingMatch(id('micky'), id('emmy'), 0);
  const [p] = game.players;
  p.dir = -1;
  game.cmd('motion:DFK');
  game.step();
  assert.equal(p.dir, 1);
  assert.deepEqual(game.recent, ['motion:DFK:left']);
});

test('all lessons also accept manual inputs at normal speed, including neutral jumps', () => {
  for (const [i, pet] of pets.entries()) {
    const game = new TrainingMatch(i, i, 0);
    let next = 0;
    for (let tick = 0; tick < 3 / STEP && !game.success; tick++) {
      if (next === game.progress) {
        const key = pet.combo.keys[next++];
        if (key === 'tech') game.cmd('skill', 0, true);
        else if (key === 'ultimate') game.cmd('special', 0, true);
        else game.cmd(key);
      }
      game.step();
    }
    assert.ok(game.success, pet.name);
    assert.deepEqual(game.recent, pet.combo.keys.slice(-6));
  }
});

test('a projectile still earns credit after the next attack starts', () => {
  for (const [pet, expectedHits] of [['bender', 1], ['oatmeal', 2]]) {
    let hits = 0;
    const game = new TrainingMatch(id(pet), id('winstony'), 0, (type) => {
      if (type === 'hit') hits++;
    }, 'dfj');
    game.cmd('motion:DFJ');
    advance(game, 0.36);
    game.cmd('light');
    for (let tick = 0; tick < 1 / STEP; tick++) {
      game.step();
      assert.equal(game.success, hits === expectedHits, pet);
      if (game.success) break;
    }
    assert.equal(hits, expectedHits);
    assert.deepEqual(game.recent, ['motion:DFJ', 'light']);
    assert.ok(game.completed.has('dfj'));
  }
});

test('partial hits from two separate Soap Suds casts cannot complete one drill', () => {
  let hits = 0;
  const game = new TrainingMatch(id('oatmeal'), id('emmy'), 0, (type) => {
    if (type === 'hit') hits++;
  }, 'dfj');
  const dummy = game.players[1];
  for (let attempt = 1; attempt <= 2; attempt++) {
    dummy.x = 1.65;
    dummy.y = 0;
    game.cmd('motion:DFJ');
    for (let tick = 0; tick < 2 / STEP; tick++) {
      game.step();
      if (hits === attempt) dummy.y = 3; // clear the second bubble
    }
    assert.equal(hits, attempt);
    assert.equal(game.shots.length, 0);
    assert.equal(game.completed.size, 0);
  }
});

test('tapping Guard on cue deflects one real jab and needs all four pulses before Auto or Repeat', () => {
  for (const auto of [true, false]) {
    const events = [];
    const game = new TrainingMatch(id('micky'), id('emmy'), 1, type => events.push(type), 'beam-guard');
    game.autoAdvance = auto;
    const n = game.lessonIndex;
    const beats = [];
    game.cmd('range', 0, true);
    for (let tick = 0; tick < 3 / STEP && !game.success; tick++) {
      const beat = game.guardBeat;
      const tap = beat === 0 && beats.at(-1) === 1;
      if (beat !== null && beat >= 0 && beat !== beats.at(-1)) beats.push(beat);
      game.step({ guard: tap });
      assert.equal(game.success, game.best === 4);
    }
    assert.deepEqual(beats, [3, 2, 1, 0]);
    assert.deepEqual(events.filter(e => e === 'swipe' || e === 'parry'), ['swipe', 'parry']);
    assert.deepEqual(game.recent, ['powerRange', 'guard']);
    assert.equal(game.players[0].hp, game.players[0].maxHp);
    assert.ok(game.success);
    advance(game, 3);
    assert.equal(game.lessonIndex, auto ? n + 1 : n);
    assert.deepEqual([...game.completed], ['beam-guard']);
  }
});

test('Beam guard rejects holding, re-tapping, missing the jab and dropping a pulse', () => {
  for (const miss of ['held', 'retry', 'jab', 'pulse']) {
    const game = new TrainingMatch(id('micky'), id('winstony'), 1, undefined, 'beam-guard');
    const [p, dummy] = game.players;
    if (miss === 'jab') dummy.x = 3;
    game.cmd('range', 0, true);
    for (let tick = 0; tick < 5 / STEP; tick++) {
      if (miss === 'pulse' && game.best === 3) dummy.y = 3;
      const early = miss === 'retry' && tick === 12;
      game.step({ guard: miss === 'held' || early || game.guardBeat === 0 });
    }
    assert.equal(p.hp < p.maxHp, miss === 'held' || miss === 'retry');
    assert.equal(game.best, miss === 'pulse' ? 3 : 4);
    assert.equal(game.recent.includes('guard'), miss === 'pulse');
    assert.equal(game.lesson.id, 'beam-guard');
    assert.equal(game.completed.size, 0);
  }
});

test('Auto preserves the first result and deadline through repeats and extra inputs', () => {
  let hits = 0;
  const game = new TrainingMatch(id('winstony'), id('emmy'), 0, (type) => {
    if (type === 'hit') hits++;
  }, 'range');
  const next = game.lessonIndex + 1;
  game.cmd('range');
  advance(game, 0.5);
  assert.ok(game.success);
  const deadline = game.advanceAt;
  game.cmd('range');
  advance(game, 1.1);
  assert.equal(hits, 2);
  game.cmd('light');
  advance(game, 0.25);
  assert.deepEqual(game.recent, ['range', 'range', 'light']);
  assert.ok(game.success);
  assert.equal(game.advanceAt, deadline);
  advance(game, 0.55);
  assert.equal(game.lessonIndex, next);
  assert.equal(game.progress, 0);
  assert.deepEqual([...game.completed], ['range']);
});

test('Repeat, Reset, Demo and selecting a drill all cancel a scheduled advance', () => {
  for (const action of ['repeat', 'reset', 'demo', 'select']) {
    const game = new TrainingMatch(id('bender'), id('emmy'), 0, undefined, 'upper');
    game.cmd('heavy', 0, false, true);
    advance(game, 0.5);
    assert.ok(Number.isFinite(game.advanceAt));
    if (action === 'repeat') {
      game.autoAdvance = false;
      game.autoAdvance = true; // both changes can happen while paused
    } else if (action === 'select') game.selectLesson(0);
    else game[action]();
    const lesson = game.lesson;
    advance(game, 5);
    assert.equal(game.lesson, lesson, action);
    assert.equal(game.advanceAt, Infinity);
    assert.deepEqual([...game.completed], ['upper']);
  }
});

test('grounded elemental inputs earn the same credit while history shows the chord used', () => {
  for (const [i, pet] of pets.entries()) {
    for (const action of ['range', 'special']) {
      const separate = action === 'special' && ['winstony', 'emmy', 'micky'].includes(pet.id);
      const attack = separate ? moves[i].lowSpecial : elementFor(i);
      const game = new TrainingMatch(i, i, 1, undefined, 'element');
      const input = new Motions();
      input.press('down', 0, 1, 0);
      const cmd = input.press(action, 0, 1, 0.05, true);
      game.cmd(cmd.action, 0, cmd.modifier, cmd.down);
      game.step({ down: true });
      assert.equal(game.players[0].move.name, attack.name, pet.name);
      assert.deepEqual(game.recent, [action === 'range' ? 'element' : 'lowSpecial']);
      advance(game, 1.5);
      assert.equal(game.success, !separate, pet.name);
      assert.equal(game.completed.has('element'), !separate, pet.name);
      if (separate) {
        game.selectLesson(game.lessons.findIndex(l => l.id === 'low-special'));
        game.cmd('special', 0, false, true);
        advance(game, 1.5);
        assert.ok(game.completed.has('low-special'), pet.name);
      }
    }
  }
});

test('neutral, enhanced and airborne shots do not count as grounded elemental strikes', () => {
  for (const [i, pet] of pets.entries()) {
    for (const kind of ['neutral', 'enhanced', 'air']) {
      const game = new TrainingMatch(i, i, 1, undefined, 'element');
      if (kind === 'air') {
        game.cmd('up');
        advance(game, 0.1);
      }
      game.cmd('range', 0, kind === 'enhanced', kind !== 'neutral');
      advance(game, 2);
      assert.equal(game.completed.size, 0, pet.name + ' ' + kind);
      assert.equal(game.recent.at(-1), kind === 'enhanced' ? 'powerRange' : 'range');
    }
  }
});
