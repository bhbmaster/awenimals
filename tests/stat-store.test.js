import test from 'node:test';
import assert from 'node:assert/strict';
import { createStatStore, emptyRecord, emptySide } from '../src/stat-store.js';
import { moveData } from '../src/combat.js';
import { pets } from '../src/pets.js';
import { lessonsFor } from '../src/lessons.js';

const key = 'awenimals.lab.stats.v1';
function browser(t, denied = false) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const data = new Map();
  const storage = {
    getItem: k => data.get(k) ?? null,
    setItem: (k, value) => data.set(k, value),
    removeItem: k => data.delete(k),
  };
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      if (denied) throw new Error('SecurityError');
      return storage;
    },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  return { data, storage };
}

test('stats round-trip both seats, bests, fighters, all move IDs and pet-specific training progress', t => {
  const { data } = browser(t);
  const store = createStatStore();
  const record = store.read();
  assert.deepEqual(record, emptyRecord());
  assert.equal(data.size, 0);
  Object.assign(record.career, { wins: 3, losses: 1, bestStreak: 2, bestCombo: 7, fastest: 13.875 });
  record.career.moves = Object.fromEntries(Object.keys(moveData).map(name => [name, 1]));
  record.practice.drills = pets.flatMap((pet, i) => lessonsFor(i).map(l => pet.id + ':' + l.id));
  record.practice.seconds = 1 / 120;
  record.local1.moves.jab = 12;
  record.local2.damage = 2120;
  record.pets.micky = { ...emptySide(), wins: 1, towers: 1 };
  record.last = { mode: 'solo', primary: 1, sides: [emptySide(), record.pets.micky], fighters: ['pesto', 'micky'] };
  assert.deepEqual(record.local2.moves, {});
  assert.equal(store.save(record), true);
  assert.deepEqual(createStatStore().read(), record);
  record.last.sides[1].wins = 8;
  assert.equal(store.read().last.sides[1].wins, 1);
});

test('a Lab reset reaches older Lab tabs and preserves production stats and preferences', t => {
  const { data } = browser(t);
  data.set('awenimals.stats.v1', JSON.stringify({ career: { wins: 17 } }));
  data.set('awenimals.graphics', 'medium');
  data.set('awenimals.lab.graphics', 'low');
  const preserved = new Map(data);
  const first = createStatStore(), second = createStatStore();
  assert.deepEqual(first.read(), emptyRecord());
  first.save({ career: { wins: 5 } });
  assert.equal(JSON.parse(data.get(key)).career.wins, 5);
  assert.equal(second.read().career.wins, 5);
  assert.equal(second.reset(), true);
  assert.deepEqual(first.read(), emptyRecord());
  assert.deepEqual(data, preserved);
});

test('bad data cannot become markup, unsafe object keys, negative counts or a broken recap', t => {
  const { data } = browser(t);
  const store = createStatStore();
  for (const value of ['{', '[]', 'null', 'true', '"dog"']) {
    data.set(key, value);
    assert.deepEqual(store.read(), emptyRecord());
  }
  data.set(key, JSON.stringify({
    career: {
      attacks: 10, hits: -1, actions: 3.1, losses: '4', seconds: -1, fastest: Number.MAX_VALUE,
      moves: { jab: 2, beam: -1, constructor: 9, '<script>': 7, ['__proto__']: 3, ['a'.repeat(65)]: 4 },
      drills: ['micky:beam-guard', 'micky:beam-guard', null, false, '<b>'],
    },
    pets: { ['__proto__']: {}, prototype: {}, rumi: [], micky: { wins: 1 } },
    last: { mode: 'solo', primary: 0, fighters: ['pesto', '<img>'], sides: [{}, {}] },
  }));
  const result = store.read();
  assert.deepEqual(result.career, {
    ...emptySide(), attacks: 10, drills: ['micky:beam-guard'], moves: { jab: 2 },
  });
  assert.deepEqual(result.pets, { micky: { ...emptySide(), wins: 1 } });
  assert.equal(result.last, null);
});

test('privacy settings leave an isolated, resettable record for this page', t => {
  browser(t, true);
  const store = createStatStore();
  assert.equal(store.persistent, false);
  assert.equal(store.save({ practice: { completions: 7 } }), false);
  store.read().practice.completions = 0;
  assert.equal(store.read().practice.completions, 7);
  assert.deepEqual(createStatStore().read(), emptyRecord());
  assert.equal(store.reset(), false);
  assert.deepEqual(store.read(), emptyRecord());
});

test('a failed save keeps the newest stats in memory and reset still removes the stale copy', t => {
  const { data, storage } = browser(t);
  const store = createStatStore();
  store.save({ career: { wins: 5 } });
  storage.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.equal(store.save({ career: { wins: 6 } }), false);
  assert.equal(store.persistent, false);
  assert.equal(store.read().career.wins, 6);
  assert.equal(store.reset(), true);
  assert.equal(data.has(key), false);
  assert.deepEqual(store.read(), emptyRecord());
});

test('a blocked read or removal is reported without crashing or reviving the session record', t => {
  const { storage } = browser(t);
  const store = createStatStore();
  store.save({ career: { wins: 5 } });
  storage.getItem = storage.removeItem = () => { throw new Error('SecurityError'); };
  assert.equal(store.read().career.wins, 5);
  assert.equal(store.persistent, false);
  assert.equal(store.reset(), false);
  assert.deepEqual(store.read(), emptyRecord());
});
