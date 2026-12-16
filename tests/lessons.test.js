import test from 'node:test';
import assert from 'node:assert/strict';
import { beam } from '../src/arsenal.js';
import { STEP, moveCost } from '../src/combat.js';
import { elementFor, moves } from '../src/moves.js';
import { motions, Motions } from '../src/motions.js';
import { pets } from '../src/pets.js';
import { TrainingMatch } from '../src/training.js';

const id = name => pets.findIndex(p => p.id === name);
const practice = drill => new TrainingMatch(id('micky'), id('harambe'), 1, undefined, drill);
function advance(game, seconds) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) game.step();
}

test('each pet starts with its own combo and can select all eight directional attacks', () => {
  for (const [i, pet] of pets.entries()) {
    const game = new TrainingMatch(i, i, 1);
    assert.deepEqual(game.lesson.keys, pet.combo.keys);
    const ids = game.lessons.map(l => l.id);
    assert.ok(ids.every(Boolean), pet.name);
    assert.equal(new Set(ids).size, ids.length, pet.name);
    for (const { slot } of motions) {
      if (!slot) continue;
      const drill = game.lessons.find(l => l.keys.length === 1 && l.keys[0] === 'motion:' + slot);
      assert.ok(drill, pet.name + ' ' + slot);
    }
  }
});

test('a miss or broken string stays put, then landing J J I L advances exactly one drill', () => {
  const game = practice();
  assert.equal(game.autoAdvance, true);
  const first = game.lesson.id;
  game.players[0].x = -4;
  game.cmd('light');
  advance(game, 3);
  game.reset();
  game.cmd('light');
  game.cmd('heavy');
  advance(game, 3);
  assert.equal(game.lessonIndex, 0);
  assert.equal(game.completed.size, 0);

  game.reset();
  for (const action of ['light', 'light', 'skill', 'special']) {
    game.cmd(action);
    const before = game.progress;
    for (let tick = 0; tick < 1 / STEP && game.progress === before; tick++) game.step();
    assert.equal(game.progress, before + 1, action);
  }
  // Leave enough time to read the last result. Advancing must clear inputs
  // and reposition the dummy without erasing the session's completion marks.
  advance(game, 0.45);
  assert.equal(game.lesson.id, first);
  assert.ok(game.success);
  advance(game, 3);
  assert.equal(game.lessonIndex, 1);
  assert.equal(game.progress, 0);
  assert.deepEqual(game.recent, []);
  assert.deepEqual([...game.completed], [first]);
  game.selectLesson(0);
  assert.ok(game.completed.has(first));
});

test('switching drills wraps both ways and cancels the old demo and queued attacks', () => {
  const game = practice('unknown-drill');
  assert.equal(game.lessonIndex, 0);
  game.demo();
  advance(game, 0.6);
  assert.ok(game.playing && game.progress);
  game.selectLesson(-1);
  assert.equal(game.lessonIndex, game.lessons.length - 1);
  assert.equal(game.playing, false);
  assert.equal(game.progress, 0);
  game.cmd('heavy');
  game.selectLesson(game.lessons.length);
  assert.equal(game.lessonIndex, 0);
  advance(game, 3);
  assert.deepEqual(game.recent, []);
  assert.equal(game.completed.size, 0);
});

test('Repeat keeps the requested beam lesson and requires all four pulses', () => {
  const game = practice('beam');
  assert.equal(game.lesson.name, beam.label);
  game.autoAdvance = false;
  game.cmd('range', 0, true);
  for (let tick = 0; tick < 3 / STEP && game.best < beam.hits; tick++) {
    game.step();
    assert.equal(game.success, game.best === beam.hits);
  }
  assert.equal(game.best, 4);
  advance(game, 4);
  game.reset();
  assert.equal(game.autoAdvance, false);
  assert.equal(game.lesson.id, 'beam');
  assert.ok(game.completed.has('beam'));
});

test('Beam guard is a Micky-only detour after Beam, available by link and either arrow', () => {
  const game = practice('BEAM-GUARD');
  const n = game.lessonIndex;
  assert.equal(game.lesson.id, 'beam-guard');
  assert.deepEqual(game.lesson.keys, ['powerRange', 'guard']);
  for (const [i, pet] of pets.entries()) {
    if (pet.id === 'micky') continue;
    const other = new TrainingMatch(i, i, 1, undefined, 'beam-guard');
    assert.equal(other.lesson.id, 'signature', pet.name);
  }
  game.selectLesson(n - 1);
  assert.equal(game.lesson.id, 'beam');
  game.cmd('range', 0, true);
  advance(game, 5);
  assert.equal(game.lessonIndex, n + 1);
  assert.deepEqual([...game.completed], ['beam']);
  game.selectLesson(game.lessonIndex - 1);
  assert.equal(game.lesson.id, 'beam-guard');
  game.selectLesson(n - 1);
  game.selectLesson(game.lessonIndex + 1);
  assert.equal(game.lesson.id, 'beam-guard');
});

test('Winstony earns credit for the honk he releases, not the button he presses', () => {
  for (const drill of ['whisper', 'honk']) {
    for (const hold of [true, false]) {
      const game = new TrainingMatch(id('winstony'), id('rumi'), 1, undefined, drill);
      game.cmd('special');
      game.step({ special: true });
      assert.equal(game.progress, 0);
      for (let tick = 0; tick < 1 / STEP; tick++) game.step({ special: hold });
      assert.equal(game.success, hold === (drill === 'honk'));
    }
  }
});

test('Observe supplies a jab to counter only when selected and keeps the jab out of input history', () => {
  for (const drill of ['low-skill', 'signature']) {
    const events = [];
    const game = new TrainingMatch(id('winstony'), id('emmy'), 1, type => events.push(type), drill);
    game.cmd('skill', 0, false, true);
    advance(game, 1);
    assert.equal(events.includes('parry'), drill === 'low-skill');
    assert.equal(game.success, drill === 'low-skill');
    assert.deepEqual(game.recent, ['lowSkill']);
  }
});

test('a motion facing left accepts the mirrored directions but rejects the shorter command', () => {
  const game = practice();
  game.selectLesson(game.lessons.findIndex(l => l.keys[0] === 'motion:FDFK'));
  const [p, dummy] = game.players;
  [p.x, dummy.x] = [dummy.x, p.x];
  game.step();
  assert.equal(p.dir, -1);
  const input = new Motions();
  function press(action) {
    const cmd = input.press(action, 0, p.dir, game.time);
    game.cmd(cmd.action, 0, cmd.modifier, cmd.down);
    advance(game, 0.08);
  }
  ['down', 'left', 'heavy'].forEach(press);
  advance(game, 1);
  assert.equal(game.completed.size, 0);
  // Bring the dummy back after the shorter attack pushed it away.
  dummy.x = p.x - 1.3;
  ['left', 'down', 'left', 'heavy'].forEach(press);
  advance(game, 0.6);
  assert.equal(game.recent.at(-1), 'motion:FDFK:left');
  assert.ok(game.success);
});

test('every additional demo connects against every dummy without crediting the player', () => {
  // The opening signature is covered by training.test.js. Other routes can
  // also depend on the dummy's weight, especially after an airborne launch.
  for (const [i, pet] of pets.entries()) {
    for (const [j, rival] of pets.entries()) {
      const game = new TrainingMatch(i, j, 1);
      for (let n = 1; n < game.lessons.length; n++) {
        game.selectLesson(n);
        const label = pet.name + ' / ' + game.lesson.name + ' vs ' + rival.name;
        game.demo();
        let landed = false;
        for (let tick = 0; tick < 9 / STEP && game.playing; tick++) {
          game.step();
          landed ||= game.success;
        }
        assert.ok(landed, label);
        assert.equal(game.playing, false, label);
        assert.equal(game.lessonIndex, n, label);
        assert.equal(game.completed.size, 0, label);
        assert.equal(game.progress, 0, label);
      }
    }
  }
});

test('each pet has one elemental drill and old crouching links still open the right move', () => {
  for (const [i, pet] of pets.entries()) {
    const game = new TrainingMatch(i, i, 1, undefined, 'element');
    const element = elementFor(i);
    const legacy = ['bender', 'pesto', 'badger'].includes(pet.id);
    const separate = ['winstony', 'emmy', 'micky'].includes(pet.id);
    assert.equal(game.lesson.id, 'element', pet.name);
    assert.equal(game.lesson.name, element.label);
    assert.equal(moveCost(element.name), 50);
    assert.deepEqual(game.lesson.keys, ['element']);
    assert.equal(game.lesson.alternative, separate ? undefined : 'lowSpecial');
    assert.equal(game.lessons.filter(l => l.name === element.label).length, 1);
    assert.equal(game.lessons.some(l => l.id === 'low-special'), separate);
    if (legacy || separate) {
      const old = new TrainingMatch(i, i, 1, undefined, 'LOW-SPECIAL');
      assert.equal(old.lesson.id, legacy ? 'element' : 'low-special', pet.name);
      assert.equal(old.lesson.name, moves[i].lowSpecial.label);
    }
  }
});
