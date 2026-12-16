import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP } from '../src/combat.js';
import { emptyFight, trackFight } from '../src/fight-stats.js';
import { pets } from '../src/pets.js';
import { TrainingMatch } from '../src/training.js';

const id = name => pets.findIndex(pet => pet.id === name);
const practice = (pet, drill) => new TrainingMatch(id(pet), id('kabosu'), 1, undefined, drill);

function play(game, seconds) {
  for (let tick = 0; tick < Math.round(seconds / STEP); tick++) game.step();
}

test('practice totals are opt-in and separate from drill picker marks', () => {
  const game = practice('bender', 'upper');
  game.cmd('heavy', 0, false, true);
  play(game, .6);
  assert.ok(game.completed.has('upper'));
  assert.equal(game.practiceStats, undefined);
  assert.deepEqual(game.trackPractice(), { completions: 0, drills: [] });
});

test('Repeat counts each completion but counts a drill only once through resets and manual changes', () => {
  const game = practice('bender', 'low-special');
  const stats = game.trackPractice();
  game.autoAdvance = false;
  // A legacy low-special link and both input chords resolve to the same drill.
  for (const action of ['special', 'range']) {
    game.cmd(action, 0, false, true);
    play(game, 2);
    assert.ok(game.success);
    game.reset();
  }
  assert.deepEqual(stats, { completions: 2, drills: ['element'] });
  game.selectLesson(game.lessons.findIndex(l => l.id === 'upper'));
  game.cmd('heavy', 0, false, true);
  play(game, 2);
  assert.equal(game.trackPractice(), stats);
  assert.deepEqual(stats, { completions: 3, drills: ['element', 'upper'] });
});

test('Auto counts once despite more contacts in the success banner and keeps totals on the next drill', () => {
  const game = practice('winstony', 'range');
  const stats = game.trackPractice();
  const next = game.lessonIndex + 1;
  game.cmd('range');
  play(game, .5);
  assert.ok(game.success);
  game.cmd('range');
  play(game, 2);
  assert.equal(game.lessonIndex, next);
  assert.deepEqual(stats, { completions: 1, drills: ['range'] });
});

test('an interrupted four-pulse beam earns no drill credit, a complete beam earns one', () => {
  const game = practice('micky', 'beam');
  const stats = game.trackPractice();
  game.cmd('range', 0, true);
  for (let tick = 0; tick < 3 / STEP && game.best < 3; tick++) game.step();
  assert.equal(game.best, 3);
  game.reset();
  assert.equal(stats.completions, 0);
  game.cmd('range', 0, true);
  play(game, 3);
  assert.deepEqual(stats, { completions: 1, drills: ['beam'] });
});

test('completed and canceled demonstrations earn no practice credit', () => {
  const game = practice('micky', 'beam-guard');
  const stats = game.trackPractice();
  const [player, dummy] = trackFight(game);
  game.demo();
  let completed = false;
  for (let tick = 0; tick < 10 / STEP && game.playing; tick++) {
    game.step();
    completed ||= game.success;
  }
  assert.ok(completed);
  assert.equal(game.playing, false);
  game.demo();
  play(game, 1);
  game.reset();
  assert.deepEqual(stats, { completions: 0, drills: [] });
  assert.deepEqual(player, emptyFight());
  assert.deepEqual(dummy, emptyFight());
  game.cmd('range', 0, true);
  for (let tick = 0; tick < 3 / STEP; tick++) game.step({ guard: game.guardBeat === 0 });
  assert.deepEqual(stats, { completions: 1, drills: ['beam-guard'] });
  assert.equal(player.attacks, 1);
  assert.equal(player.hits, 1);
  assert.equal(player.parries, 1);
  assert.equal(player.bestCombo, 4);
  assert.equal(player.damage, dummy.taken);
  assert.ok(player.seconds > 0);
  assert.ok(player.damage > 0);
  game.reset();
  assert.equal(trackFight(game)[0], player);
});
