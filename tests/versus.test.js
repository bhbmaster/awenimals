import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, STEP, MAX_HP, ROUND_SECONDS, moveData } from '../src/combat.js';
import { pets } from '../src/pets.js';

const id = (key) => pets.findIndex((pet) => pet.id === key);

function play(match, seconds, first = {}, second = {}) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) match.step(first, STEP, second);
}

test('each slot takes held controls from only its assigned human or CPU', () => {
  for (const cpu of [[false, true], [true, false], [true, true], [false, false]]) {
    const match = new Match(0, 1, 1, undefined, { cpu });
    const decisions = [];
    match.cpu = (self, rival) => {
      assert.notEqual(self.side, rival.side);
      decisions.push(self.side);
      return { guard: true };
    };
    match.step({ down: true }, STEP, { down: true });
    assert.deepEqual(decisions, [0, 1].filter((side) => cpu[side]));
    for (const p of match.players) {
      assert.equal(p.guard, cpu[p.side]);
      assert.equal(p.duck, !cpu[p.side]);
    }
  }
  assert.deepEqual(new Match(0, 1, 1).cpuSides, [false, true]);
});

test('local mirror matches keep charge, meter, input queues and empty feedback separate', () => {
  const w = id('winstony');
  const calls = [];
  const match = new Match(w, w, 1, (event, p, detail) => {
    if (event === 'special' || event === 'empty') calls.push([event, p.side, detail]);
  }, { cpu: [false, false] });
  const [p, b] = match.players;
  match.cmd('special', 0);
  match.cmd('special', 1);
  play(match, 0.36, {}, { special: true });
  assert.equal(p.charge, 0);
  assert.ok(b.charge > 0.31);
  play(match, 0.65);
  assert.deepEqual(calls, [['special', 0, 'honk'], ['special', 1, 'loud']]);
  assert.ok(p.meter > b.meter);
  b.meter = 0;
  match.cmd('skill', 1, true);
  match.step();
  assert.deepEqual(calls.at(-1), ['empty', 1, 50]);
  assert.equal(p.queue.length, 0);
});

test('a second human can parry on the last frame and record their own best combo', () => {
  const match = new Match(8, 8, 1, undefined, { cpu: [false, false] });
  const [p, b] = match.players;
  p.x = -0.61;
  b.x = 0.61;
  match.cmd('light');
  play(match, Math.floor(moveData.jab[0] / STEP) * STEP);
  match.step({}, STEP, { guard: true });
  assert.ok(b.parry > 0 && p.stun > 0 && b.hp === MAX_HP);
  for (const action of ['light', 'light', 'heavy']) match.cmd(action, 1);
  play(match, 0.8, {}, { axis: -1 });
  assert.deepEqual(match.bestBySide, [0, 3]);
  assert.equal(match.best, 0);
  assert.ok(p.hp < MAX_HP);
});

test('identical simultaneous strikes in a mirror match do not always favor P1', () => {
  for (const roll of [0.25, 0.75]) {
    const match = new Match(0, 0, 1, undefined, { cpu: [false, false], random: () => roll });
    const [a, b] = match.players;
    a.x = -0.61;
    b.x = 0.61;
    match.cmd('light', 0);
    match.cmd('light', 1);
    play(match, 0.2);
    assert.equal(a.hp < b.hp, roll < 0.5);
    assert.equal(b.hp < a.hp, roll > 0.5);
  }
});

test('a retreating rival at the edge of jab range can be hit from either seat', () => {
  const w = id('winstony');
  const damage = [];
  for (const side of [0, 1]) {
    const match = new Match(w, w, 1, undefined, { cpu: [false, false] });
    match.players[0].x = -0.65;
    match.players[1].x = 0.65;
    match.cmd('light', side);
    play(match, 0.4, side === 1 ? { axis: -1 } : {}, side === 0 ? { axis: 1 } : {});
    damage.push(MAX_HP - match.players[1 - side].hp);
  }
  assert.ok(damage[0] > 0);
  assert.equal(damage[0], damage[1]);
});

test('a bubble due on a jab tick leaves the fighter before interruption on either side', () => {
  for (const side of [0, 1]) {
    const fighters = [id('oatmeal'), id('micky')];
    const match = new Match(fighters[side], fighters[1 - side], 1, undefined, { cpu: [false, false] });
    match.players[0].x = -0.65;
    match.players[1].x = 0.65;
    match.cmd('special', side);
    play(match, 5 * STEP);
    match.cmd('light', 1 - side);
    play(match, 0.25);
    assert.ok(match.players.every((p) => p.hp < MAX_HP));
  }
});

test('sudden cuddle repeats without extending tap or attack buffers', () => {
  const ties = [];
  const match = new Match(0, 1, 1, (event) => {
    if (event === 'overtime') ties.push(match.time);
  }, { cpu: [false, false], food: false });
  match.time = ROUND_SECONDS - 0.1;
  match.cmd('right');
  const [p, b] = match.players;
  b.stun = 0.6;
  match.cmd('light', 1);
  play(match, 0.5);
  match.cmd('right');
  assert.equal(p.dash, 0);
  assert.equal(b.queue.length, 0);
  assert.ok(match.remaining > 7.5 && match.remaining < 7.7);
  play(match, 8);
  assert.equal(ties.length, 2);
  assert.ok(ties[0] >= ROUND_SECONDS && ties[1] >= ties[0] + 8);
  assert.ok(match.remaining > 7.5 && match.remaining < 7.7);
  assert.equal(match.winner, null);
});

test('every CPU can play a mirror bout to completion without player input', () => {
  let seed = 13579;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  for (const [i, pet] of pets.entries()) {
    const moves = [0, 0];
    let finishes = 0;
    const match = new Match(i, i, [1, 2], (type, p) => {
      if (type === 'special' || type === 'swipe') moves[p.side]++;
      if (type === 'finish') finishes++;
      if (type === 'empty') assert.fail(p.pet.name + ' tried an unaffordable attack');
    }, { cpu: [true, true], random });
    for (let t = 0; t < ROUND_SECONDS / STEP && match.winner === null; t++) match.step();
    assert.ok(moves.every((n) => n > 0), pet.id + ' both CPUs should attack');
    assert.ok([0, 1].includes(match.winner), pet.id + ' mirror match stalled');
    match.step();
    assert.equal(finishes, 1);
  }
});
