import test from 'node:test';
import assert from 'node:assert/strict';
import { pets } from '../src/pets.js';

// Combat captures Math.random at module load. Give this test a private instance
// and restore the global before running any matches.
const original = Math.random;
let roll = 0.99;
Math.random = () => roll;
const { Match, STEP } = await import('../src/combat.js?cpu').finally(() => {
  Math.random = original;
});

function duel(id, { gap = 1.3, level = 2, meter = 100, rival = 'micky' } = {}) {
  const index = (name) => pets.findIndex((pet) => pet.id === name);
  const actions = [],
    contacts = [],
    defenses = [];
  const match = new Match(index(rival), index(id), level, (event, fighter, data) => {
    if (event === 'empty') assert.fail(id + ' attempted a move without enough meter');
    if (event === 'hit' && data.by.side === 1) contacts.push(data.name);
    if (event === 'jump' && fighter.side === 1) contacts.push('jump');
    if (fighter.side === 1 && (event === 'swipe' || event === 'special')) actions.push(data);
    if (fighter.side === 0 && ['block', 'parry', 'evade'].includes(event)) defenses.push(event);
  });
  const [human, cpu] = match.players;
  human.x = -gap / 2;
  cpu.x = gap / 2;
  cpu.meter = meter;
  cpu.brain = 0;
  // Force just one decision. Subsequent decisions use a high roll so the
  // CPU won't immediately try the same combo again.
  function decide(value = 0.1, input = {}) {
    roll = value;
    try {
      match.step(input);
    } finally {
      roll = 0.99;
    }
  }
  function until(done, input = {}) {
    for (let frame = 0; frame < 2 / STEP && !done(); frame++) match.step(input);
    assert.ok(done(), id + ' timed out after ' + actions.join(', '));
  }
  return { match, human, cpu, actions, contacts, defenses, decide, until };
}

test('CPU uses roster preferences to guard, chase through the air or retreat', () => {
  function choose(id, gap, chance, danger = false) {
    const { match, human, cpu, decide } = duel(id, { gap, meter: 0 });
    if (danger) match.start(human, 'jab');
    decide(chance);
    return cpu;
  }
  // Equal odds and positions isolate each fighter's tactical preference.
  // On Hard the base guard chance is 49%. Micky guards more than
  // average and Emmy guards less, so use the same median roll for both.
  assert.ok(choose('micky', 1.3, 0.5, true).guard);
  assert.ok(!choose('emmy', 1.3, 0.5, true).guard);
  assert.ok(choose('emmy', 4.2, 0.26).vy > 0);
  assert.equal(choose('micky', 4.2, 0.26).vy, 0);
  assert.ok(choose('oatmeal', 2.4, 0.05).walk > 0);
  assert.ok(choose('micky', 2.4, 0.05).walk < 0);
});

test('Bender closes the gap to follow a grounded stun with Head Tilt and a heavy', () => {
  const { human, cpu, decide, contacts, until } = duel('bender', { gap: 2.5, meter: 0 });
  human.stun = 0.95;
  decide(0.99);
  assert.ok(cpu.walk < 0);
  until(() => contacts.length >= 2);
  assert.deepEqual(contacts, ['tilt', 'heavy']);
});

test('the same roll starts a combo on hard but not on easy or below its meter cost', () => {
  for (const [level, meter, starts] of [
    [2, 50, true],
    [0, 50, false],
    [2, 49, false],
  ]) {
    const { cpu, decide } = duel('emmy', { level, meter });
    decide();
    assert.equal(!!cpu.route, starts);
    if (starts) assert.equal(cpu.move.name, 'spring');
  }
});

test('only a grounded CPU can answer danger with Observe or Pillow Fort', () => {
  for (const [id, expected] of [['winstony', 'observe'], ['micky', 'fort']]) {
    const ground = duel(id, { meter: 50 });
    ground.match.start(ground.human, 'jab');
    ground.decide();
    assert.equal(ground.cpu.move.name, expected);
    const landing = duel(id, { meter: 50 });
    landing.cpu.y = 0.035;
    landing.cpu.vy = -0.6;
    landing.match.start(landing.human, 'jab');
    landing.decide();
    assert.notEqual(landing.cpu.move?.name, expected);
  }
});

test('each CPU completes its own route, including airborne links, then acts again', () => {
  for (const pet of pets) {
    if (!pet.combo) continue;
    const { cpu, actions, contacts, decide, until } = duel(pet.id, { meter: pet.combo.cost });
    const keys = [...pet.combo.keys];
    decide();
    assert.deepEqual(cpu.route, keys.slice(1), pet.id);
    const attacks = keys.filter((key) => key !== 'up').length;
    until(() => actions.length === attacks && cpu.move?.landed);
    assert.equal(cpu.route, null, pet.id);
    assert.equal(cpu.queue.length, 0, pet.id);
    assert.deepEqual(pet.combo.keys, keys, 'CPU consumed the shared move list');
    if (keys.includes('up')) {
      assert.ok(contacts.includes('jump'), pet.id);
      assert.ok(contacts.includes('air'), pet.id);
    }
    until(() => actions.length > attacks);
  }
});

test('Emmy waits for both launcher hits before jumping and chasing', () => {
  const { contacts, cpu, decide, until } = duel('emmy');
  decide();
  until(() => contacts.length >= 5);
  assert.deepEqual(contacts, ['spring', 'spring', 'jump', 'air', 'dive']);
  until(() => cpu.y === 0);
  assert.equal(cpu.route, null);
});

test('blocked, parried and evaded openers end the route and allow a fresh decision', () => {
  for (const [id, input, response, next] of [
    ['bender', { guard: true }, 'block', 'jab'],
    ['kabosu', { guard: true }, 'parry', 'jab'],
    ['winstony', { down: true }, 'evade', 'sweep'],
  ]) {
    const { cpu, defenses, actions, contacts, decide, until } = duel(id);
    decide(0.1, input);
    assert.ok(cpu.route);
    until(() => actions.length === 2, input);
    assert.deepEqual(defenses, [response]);
    assert.deepEqual(contacts, []);
    assert.equal(cpu.route, null);
    assert.equal(cpu.queue.length, 0);
    assert.equal(actions[1], next);
  }
});

test('a faster jab interrupts the CPU launcher without leaving a pending jump', () => {
  const { match, cpu, actions, contacts, decide, until } = duel('emmy');
  match.cmd('light');
  decide();
  assert.ok(cpu.route);
  until(() => cpu.stun > 0);
  until(() => actions.length === 2);
  assert.deepEqual(actions, ['spring', 'jab']);
  assert.deepEqual(contacts, []);
  assert.equal(cpu.stun, 0);
  assert.equal(cpu.route, null);
  assert.equal(cpu.queue.length, 0);
});

test('an in-flight bubble cancels a buffered link, even the last one', () => {
  for (const length of [4, 2]) {
    const { match, cpu, contacts, actions, until } = duel('micky', { rival: 'oatmeal' });
    // Let Pop Cat wind up five ticks before Micky starts Bonk & Purr.
    // Delay any new decision so a fresh jab cannot mask a stale one.
    cpu.brain = 0.8;
    match.cmd('special');
    for (let tick = 0; tick < 5; tick++) match.step({});
    cpu.route = cpu.pet.combo.keys.slice(0, length);
    match.nextLink(cpu);
    until(() => cpu.stun > 0);
    assert.deepEqual(contacts, ['jab']);
    assert.equal(cpu.queue[0]?.action, 'light');
    assert.equal(cpu.route?.length ?? 0, length - 2);
    until(() => !cpu.stun);
    assert.equal(cpu.route, null);
    assert.equal(cpu.queue.length, 0);
    assert.deepEqual(actions, ['jab']);
    until(() => actions.length === 2);
  }
});
