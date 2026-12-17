import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, MAX_GAP, MAX_HP, STEP, moveCost, moveData } from '../src/combat.js';
import { CLASH_WINDOW } from '../src/clashes.js';
import { pets } from '../src/pets.js';

function duel(opener, defender, { side = 0, random = () => 0 } = {}) {
  const ids = [opener, defender].map(name => pets.findIndex(p => p.id === name));
  if (side) ids.reverse();
  const events = [];
  const match = new Match(...ids, 1, (type, p, data) => {
    assert.notEqual(type, 'empty', defender + ' could not afford its reply');
    events.push({ type, side: p.side, data, time: match.time, meter: p.meter });
  }, { cpu: [side === 1, side === 0], food: false, random });
  const tick = seconds => {
    for (let n = 0; n < Math.round(seconds / STEP); n++) match.step();
  };
  const seen = type => events.filter(event => event.type === type);
  return { match, cpu: match.players[1 - side], tick, seen };
}

test('a CPU waits for the chant, then pays for an ordinary move timed to meet it from either seat', () => {
  const answers = {
    micky: 'beam', rumi: 'lasers', winstony: 'nova', bender: 'question', oatmeal: 'foam',
    barkleigh: 'yap', enzo: 'woof', kitty: 'dance', harambe: 'drum',
  };
  for (const [pet, move] of Object.entries(answers)) {
    for (const side of [0, 1]) {
      const { match, tick, seen } = duel('micky', pet, { side });
      match.cmd('range', side, true);
      tick(0.1);
      assert.deepEqual(seen('special').map(event => event.side), [side]);
      tick(1.5);
      const [first, answer] = seen('special');
      assert.equal(answer.data, move, pet);
      assert.equal(answer.side, 1 - side);
      assert.equal(answer.meter, 100 - moveCost(move));
      const gap = first.time + moveData.beam[0] - answer.time - moveData[move][0];
      assert.ok(Math.abs(gap) <= CLASH_WINDOW, pet);
      assert.equal(seen('clash').length, 1);
      assert.ok(match.players.every(p => p.hp === MAX_HP));
    }
  }
});

test('a missed roll stays missed for the entire cast, even with many free decision ticks', () => {
  let rolls = 0;
  const { match, tick, seen } = duel('rumi', 'winstony', { random: () => ++rolls === 1 ? 0.99 : 0 });
  match.cmd('special', 0, true);
  tick(0.42);
  assert.equal(rolls, 1);
  assert.equal(seen('clash').length, 0);
  assert.deepEqual(seen('special').map(event => event.data), ['lasers']);
});

test('Winstony can afford Echo Honk on half a bar but cannot borrow meter for Hakai', () => {
  const { match, cpu, tick, seen } = duel('rumi', 'winstony');
  cpu.meter = 50;
  match.cmd('special', 0, true);
  tick(0.5);
  assert.deepEqual(seen('special').map(event => event.data), ['lasers', 'echo']);
  assert.equal(seen('clash').length, 1);
  assert.ok(cpu.meter < 2);
});

test('stun or lost meter during a long windup can spoil a planned answer', () => {
  for (const change of [{ stun: 0.65 }, { meter: 0 }]) {
    const { match, cpu, tick, seen } = duel('micky', 'rumi');
    match.cmd('range', 0, true);
    tick(1);
    Object.assign(cpu, change);
    tick(0.55);
    assert.equal(seen('clash').length, 0);
    assert.equal(seen('special').length, 1);
  }
});

test('an out-of-range bark, slow lasers and incompatible attacks cannot be forced into a clash', () => {
  for (const pet of ['barkleigh', 'rumi', 'emmy']) {
    const { match, tick, seen } = duel('winstony', pet);
    for (const p of match.players) p.x = -p.dir * MAX_GAP / 2;
    match.cmd('special', 0, true);
    tick(0.35);
    assert.equal(seen('clash').length, 0);
    assert.deepEqual(seen('special').map(event => event.data), ['nova']);
  }
});
