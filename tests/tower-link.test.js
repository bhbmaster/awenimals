import test from 'node:test';
import assert from 'node:assert/strict';
import { towerLink } from '../src/tower-link.js';
import { pets } from '../src/pets.js';
import { stages } from '../src/arenas.js';

const open = (params, player = 0) => towerLink(pets, stages, player, new URLSearchParams(params));

test('every fighter can share a freshly shuffled tower from any floor', () => {
  for (const player of pets.keys()) {
    const { floors, seed, floor } = towerLink(pets, stages, player);
    assert.equal(floor, 0);
    assert.match(seed, /^[1-9a-z][0-9a-z]{0,6}$/);
    for (const i of floors.keys()) {
      assert.deepEqual(open({ seed, floor: i + 1 }, player), { floors, seed, floor: i });
    }
    assert.equal(pets[floors.at(-1).enemy].id, 'micky');
    assert.equal(stages[floors.at(-1).stage].name, 'Spring');
  }
});

test('a seed fixes just the shuffle, independent of the requested floor or opponent', () => {
  const first = open('seed=CAT');
  assert.equal(first.seed, 'cat');
  const next = open('seed=cat&floor=3&p2=micky&arena=spring');
  assert.deepEqual(next, { ...first, floor: 2 });
  assert.notDeepEqual(open('seed=dog').floors, first.floors);
});

test('only nonzero 32-bit base36 seeds are reused', () => {
  const largest = (2 ** 32 - 1).toString(36);
  for (const seed of ['1', largest]) assert.equal(open({ seed }).seed, seed);
  for (const invalid of ['', '0', '-1', '1.2', 'abc!', ' abc', (2 ** 32).toString(36), 'z'.repeat(100)]) {
    const { seed } = open({ seed: invalid });
    assert.match(seed, /^[1-9a-z][0-9a-z]{0,6}$/);
    assert.ok(parseInt(seed, 36) <= 0xffffffff);
  }
});

test('floor numbers are one-based and bounded by the actual ladder', () => {
  for (const floor of ['', '0', '-3', '1.5', '3rd', '2e0', '0x5', ' 5', '9'.repeat(32)])
    assert.equal(open({ seed: 'cat', floor }).floor, 0);
  const last = open('seed=cat&floor=99');
  assert.equal(last.floor, last.floors.length - 1);
  const short = towerLink(pets, stages.slice(0, 5), 0, new URLSearchParams('seed=cat&floor=6'));
  assert.equal(short.floor, short.floors.length - 1);
});
