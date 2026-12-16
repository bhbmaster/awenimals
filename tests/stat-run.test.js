import test from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/combat.js';
import { Battle } from '../src/modes.js';
import { emptyFight, trackFight } from '../src/fight-stats.js';
import { emptyRecord, emptySide } from '../src/stat-store.js';
import { StatRun } from '../src/stat-run.js';

function memory() {
  let record = emptyRecord();
  return {
    read: () => structuredClone(record),
    save: next => { record = structuredClone(next); },
  };
}

const pair = ['winstony', 'emmy'];
const sample = (extra = {}) => ({ ...emptyFight(), seconds: 10, ...extra });
function sweep(run, winner, fighters = pair, extra = {}, tower = false) {
  run.start(fighters);
  const stats = [sample(), sample()];
  stats[winner] = sample(extra);
  run.round(stats, winner);
  run.round(stats, winner);
  run.finish(winner, tower);
}

test('a restart discards unfinished rounds and a result can only be credited once', () => {
  const store = memory();
  const run = new StatRun('solo', 0, store);
  run.start(pair);
  run.round([sample({ damage: 900 }), sample()], 0);
  assert.equal(run.summary, null);
  assert.deepEqual(store.read(), emptyRecord());
  sweep(run, 1);
  const saved = store.read();
  assert.equal(saved.career.damage, 0);
  assert.equal(saved.career.roundLosses, 2);
  assert.equal(saved.career.losses, 1);
  assert.equal(saved.career.fastest, 0);
  run.finish(1);
  run.start(pair);
  run.round([sample(), sample()], 1);
  assert.deepEqual(store.read(), saved);
  assert.deepEqual(run.summary, saved.last);
});

test('erasing in a second tab cannot restore the old tally on a rematch', () => {
  const store = memory();
  const run = new StatRun('solo', 0, store);
  sweep(run, 0);
  store.save(emptyRecord());
  sweep(run, 1);
  assert.equal(store.read().last.sides[0].wins, 0);
  assert.equal(store.read().last.sides[0].losses, 1);
});

test('the deciding hit and knockout are already credited when the finish event fires', () => {
  const run = new StatRun('solo', 0, memory());
  run.start(pair);
  const battle = new Battle();
  for (const winner of [0, 1, 0]) {
    const match = new Match(0, 1, 1, (event, p) => {
      if (event !== 'finish') return;
      run.round(stats, p.side);
      if (battle.record(p.side) !== null) run.finish(p.side);
    }, { cpu: [false, false], food: false });
    const stats = trackFight(match);
    match.players[0].x = -.6;
    match.players[1].x = .6;
    match.players[1 - winner].hp = 1;
    match.cmd('light', winner);
    for (let n = 0; n < 60 && match.winner === null; n++) match.step();
    assert.equal(match.winner, winner);
  }
  const [a, b] = run.summary.sides;
  assert.equal(a.roundWins, 2);
  assert.equal(a.roundLosses, 1);
  assert.equal(a.knockouts, 2);
  assert.equal(a.hits, 2);
  assert.equal(b.knockouts, 1);
  assert.equal(a.damage, 2);
  assert.equal(a.flawless, 0);
  assert.equal(b.damage, 1);
  assert.equal(a.fastest, a.seconds);
});

test('Next rival keeps both seats in the recap and attributes only P2 to a P2 career', () => {
  const store = memory();
  const run = new StatRun('solo', 1, store);
  const first = sample({
    attacks: 4, hits: 2, blocked: 1, misses: 1, specials: 2, damage: 172, taken: 1,
    bestCombo: 6, bestDamage: 115, actions: 7, moves: { jab: 2, blitz: 2 },
    parries: 2, blocks: 1, reflects: 1, pickups: 3,
  });
  sweep(run, 1, pair, first);
  const previous = run.summary;
  sweep(run, 1, ['micky', 'emmy'], {
    attacks: 1, hits: 1, actions: 2, moves: { jab: 1 }, bestCombo: 2, bestDamage: 125,
    seconds: 5.25, damage: 125,
  });
  assert.deepEqual(previous.sides[1].moves, { jab: 4, blitz: 4 });
  const record = store.read();
  assert.deepEqual(record.last, run.summary);
  assert.deepEqual(record.last.fighters, pair);
  assert.deepEqual(record.pets, { emmy: record.career });
  assert.equal(record.last.sides[0].losses, 2);
  assert.deepEqual(record.career, {
    ...emptySide(), sessions: 1, wins: 2, streak: 2, bestStreak: 2, roundWins: 4, flawless: 1,
    fastest: 10.5, seconds: 30.5, attacks: 10, hits: 6, blocked: 2, misses: 2,
    specials: 4, damage: 594, taken: 2, bestCombo: 6, bestDamage: 125,
    actions: 18, moves: { jab: 6, blitz: 4 }, parries: 4, blocks: 2, reflects: 2, pickups: 6,
  });
});

test('tower retries record losses, only the final win earns a clear, and lifetime streaks cross runs', () => {
  const store = memory();
  const solo = new StatRun('solo', 0, store);
  sweep(solo, 0);
  const run = new StatRun('tower', 0, store);
  sweep(run, 0);
  assert.equal(run.summary.sides[0].streak, 1);
  assert.equal(store.read().career.streak, 2);
  sweep(run, 1);
  assert.equal(store.read().career.streak, 0);
  for (let floor = 2; floor <= 6; floor++) {
    assert.equal(store.read().career.towers, 0);
    sweep(run, 0, pair, {}, floor === 6);
  }
  const { career, pets, last } = store.read();
  assert.equal(career.sessions, 2);
  assert.equal(career.wins, 7);
  assert.equal(career.losses, 1);
  assert.equal(career.towers, 1);
  assert.equal(career.bestStreak, 5);
  assert.deepEqual(pets.winstony, career);
  assert.equal(last.sides[0].wins, 6);
  assert.equal(last.sides[1].towers, 0);
});

test('mirror matches and rematches keep local seats separate from career', () => {
  const store = memory();
  const run = new StatRun('local', 0, store);
  sweep(run, 1, ['emmy', 'emmy'], { damage: 838 });
  sweep(run, 0, ['emmy', 'emmy'], { damage: 781 });
  const { local1, local2, career, pets, last } = store.read();
  assert.equal(local1.damage, 1562);
  assert.equal(local2.damage, 1676);
  assert.equal(local1.streak, 1);
  assert.equal(local2.streak, 0);
  assert.equal(local1.sessions, 1);
  assert.equal(local2.sessions, 1);
  assert.deepEqual(last.sides, [local1, local2]);
  assert.deepEqual(career, emptySide());
  assert.deepEqual(pets, {});
});

test('practice ignores demos and the dummy and distinguishes the same drill on different pets', () => {
  const store = memory();
  const train = (pet, actions, completions) => {
    const run = new StatRun('training', 0, store);
    run.start([pet, 'emmy']);
    const stats = [sample({ actions }), sample({ actions: 99 })];
    const lesson = { completions, drills: completions ? ['signature'] : [] };
    run.practice(stats, lesson);
    run.practice(stats, lesson);
    return run.summary;
  };
  assert.equal(train('emmy', 0, 0), null);
  assert.deepEqual(store.read(), emptyRecord());
  train('emmy', 1, 0);
  train('micky', 8, 2);
  train('emmy', 8, 2);
  train('micky', 4, 1);
  const { career, practice, last } = store.read();
  assert.deepEqual(career, emptySide());
  assert.deepEqual(practice, {
    ...emptySide(), sessions: 4, completions: 5, actions: 21, seconds: 40,
    drills: ['micky:signature', 'emmy:signature'],
  });
  assert.equal(last.sides[0].completions, 1);
  assert.deepEqual(last.sides[1], emptySide());
});

test('neither unattended mode reads or writes player records', () => {
  for (const mode of ['saver', 'watch']) {
    const run = new StatRun(mode, 0, null);
    sweep(run, 0);
    assert.equal(run.summary, null);
  }
});
