import test from 'node:test';
import assert from 'node:assert/strict';
import { launchOptions } from '../src/launch.js';
import { pets } from '../src/pets.js';
import { stages } from '../src/arenas.js';

const id = (key) => pets.findIndex((p) => p.id === key);
const noRoll = () => assert.fail('explicit and menu links must not roll random choices');
const read = (search, random = noRoll) => launchOptions(search, pets, stages, random);
const empty = { mode: undefined, player: undefined, enemy: undefined, stage: undefined, level: undefined };

test('a roster link overrides only the selections it specifies', () => {
  assert.deepEqual(read(''), empty);
  assert.deepEqual(read('?pet=barkleigh'), { ...empty, player: id('barkleigh') });
  assert.deepEqual(read('?p1=emmy&pet=rumi&p2=Moo+Deng&arena=Treasure-Island'), {
    ...empty, player: id('emmy'), enemy: id('moo'), stage: 5,
  });
  assert.deepEqual(read('?p1=winstony&p2=Pop%20Cat&arena=neon-heights&level=Easy'), {
    ...empty, player: 0, enemy: id('oatmeal'), stage: 0, level: 0,
  });
});

test('only a known mode starts a game and invalid inputs keep roster defaults', () => {
  for (const invalid of ['', 'constructor', '__proto__', 'versus', 'watching', '%FF']) {
    assert.deepEqual(read('?m=' + invalid + '&p1=nope&p2=&arena=1st&level=5'), empty);
  }
  for (const invalid of ['0', '-1', '1.5', String(stages.length + 1), '0x2', '2e0']) {
    assert.equal(read('?arena=' + invalid).stage, undefined);
  }
  assert.equal(read('?m=unknown&p1=Bender').player, id('bender'));
});

test('the documented screensaver link pins both fighters, arena and CPU level', () => {
  assert.deepEqual(read('?m=screensaver&p1=barkleigh&p2=rumi&arena=spring&level=hard'), {
    mode: 'saver', player: id('barkleigh'), enemy: id('rumi'), stage: 4, level: 2,
  });
});

test('Training links can pin a practice partner and Volcano by name or number', () => {
  for (const arena of ['volcano', '9']) {
    assert.deepEqual(read('?m=Training&p1=micky&p2=enzo&arena=' + arena), {
      ...empty, mode: 'training', player: id('micky'), enemy: id('enzo'), stage: 8,
    });
  }
  assert.deepEqual(read('?arena=Volcano'), { ...empty, stage: 8 });
  const training = read('?m=training', () => 0);
  assert.equal(training.mode, 'training');
  assert.notEqual(training.player, training.enemy);
});

test('direct play honors explicit mirrors in every mode and accepts all arena numbers', () => {
  for (const mode of ['solo', 'local', 'watch', 'tower', 'screensaver', 'training']) {
    for (const [stage, arena] of stages.entries()) {
      const link = '?m=' + mode + '&pet=kitty&p2=Kitty-Cat&level=normal&arena=';
      const expected = {
        mode: mode === 'screensaver' ? 'saver' : mode,
        player: id('kitty'), enemy: id('kitty'), stage, level: 1,
      };
      assert.deepEqual(read(link + (stage + 1)), expected);
      assert.deepEqual(read(link + encodeURIComponent(arena.name)), expected);
    }
  }
});

test('random openings sample both roster ends without accidental mirrors or retries', () => {
  const last = pets.length - 1;
  const link = '?m=screensaver';
  assert.deepEqual(read(link, () => 0), { ...empty, mode: 'saver', player: 0, enemy: 1, stage: 0 });
  assert.deepEqual(read(link, () => 0.9999), {
    ...empty, mode: 'saver', player: last, enemy: last - 1, stage: stages.length - 1,
  });
  for (const [i, pet] of pets.entries()) {
    for (const seat of ['p1', 'p2']) {
      const result = read('?m=watch&arena=bad&' + seat + '=' + pet.id, () => i / pets.length);
      assert.equal(result[seat === 'p1' ? 'player' : 'enemy'], i);
      assert.notEqual(result.player, result.enemy);
      assert.ok(pets[result.player] && pets[result.enemy] && stages[result.stage]);
    }
  }
  assert.deepEqual(read('?m=solo&p1=invalid&p2=winstony&arena=6', () => 0), {
    ...empty, mode: 'solo', player: 1, enemy: 0, stage: 5,
  });
});

test('a small custom roster cannot hang while looking for another pet', () => {
  assert.deepEqual(launchOptions('?m=local', [pets[0]], [], () => 0), {
    ...empty, mode: 'local', player: 0, enemy: 0,
  });
});
