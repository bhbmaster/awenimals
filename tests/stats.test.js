import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moveData } from '../src/combat.js';
import { emptySide } from '../src/stat-store.js';
import { highlights } from '../src/stats.js';

test('every move can appear as a favorite without exposing unrecognized saved keys', () => {
  const favorite = name => highlights({ ...emptySide(), moves: { [name]: 3 } }, 'micky').favorite;
  for (const name of Object.keys(moveData)) assert.notEqual(favorite(name), '—', name);
  assert.equal(favorite('meow'), 'High Note ×3');
  assert.equal(favorite('<b>'), '—');
});

test('a fresh record has no misleading rates, and rates use all active minutes', () => {
  assert.equal(highlights(emptySide()).accuracy, '—');
  assert.equal(highlights(emptySide()).apm, '—');
  const s = { ...emptySide(), moves: { jab: 6, cross: 2 }, hits: 6, attacks: 8, actions: 14, seconds: 30 };
  assert.deepEqual(highlights(s), { accuracy: '75%', apm: '28', favorite: 'Jab ×6', unique: 2, fastest: '—' });
});
