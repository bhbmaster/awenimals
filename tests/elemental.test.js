import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, STEP, MAX_HP, MAX_GAP, moveCost, moveHits } from '../src/combat.js';
import { CHIP_DAMAGE } from '../src/health.js';
import { elementFor } from '../src/moves.js';
import { pets } from '../src/pets.js';

const id = (name) => pets.findIndex((p) => p.id === name);

// Use real inputs and combat time. Hit stop pauses the match clock, so
// comparing ticks on the wall clock would stretch a two-hit move's gap.
function strike(pet, options = {}) {
  const {
    side = 0, distance = 1.6, meter = 100, defense = '', height = 0,
    rival = 'kabosu', health = MAX_HP,
  } = options;
  const fighters = [id(pet), id(rival)];
  if (side) fighters.reverse();
  const events = [], hits = [];
  const game = new Match(...fighters, 0, (event, p, data) => {
    events.push(event);
    if (event === 'hit') hits.push({
      name: data.name, side: p.side, dir: data.dir, damage: data.damage,
      time: game.time, height: p.y, stun: p.stun, lift: p.vy, push: p.vx, move: p.move?.name,
    });
  }, { cpu: [false, false], food: false });
  const attacker = game.players[side], target = game.players[1 - side];
  game.players[0].x = -distance / 2;
  game.players[1].x = distance / 2;
  target.y = height;
  target.hp = health;
  attacker.meter = meter;
  const { stats: [startup, duration], gap } = elementFor(attacker.id);
  if (defense === 'jump') game.cmd('up', target.side);
  game.cmd('range', side, false, true);
  let remaining, braced = false;
  const input = { down: defense === 'duck', guard: defense === 'block' };
  for (let tick = 0; tick < (duration + 0.5) / STEP; tick++) {
    // A late guard is a parry. A late Pillow Fort is still armored at impact.
    const ready = game.time >= startup - 0.09;
    if (defense === 'parry') input.guard = ready;
    if (defense === 'second') {
      input.guard = game.time >= startup + gap - 0.09;
      input.down = ready && !input.guard;
    }
    if (defense === 'fort' && ready && !braced) {
      game.cmd('special', target.side, false, true);
      braced = true;
    }
    game.step(side ? input : {}, STEP, side ? {} : input);
    if (!tick) remaining = attacker.meter;
  }
  return { hits, remaining, target, events };
}

for (const [index, pet] of pets.entries()) {
  const { name, stats: [startup, , reach], hits = 1, gap = 0, drive } = elementFor(index);

  test(`${pet.name} lands every beat of ${name} facing either way`, () => {
    assert.equal(moveCost(name), 50);
    assert.equal(moveHits(name), hits);
    for (const side of [0, 1]) {
      const result = strike(pet.id, { side });
      assert.equal(result.remaining, 50);
      assert.equal(result.hits.length, hits);
      for (const [i, hit] of result.hits.entries()) {
        assert.equal(hit.name, name);
        assert.equal(hit.side, 1 - side);
        assert.equal(hit.dir, side ? -1 : 1);
        assert.ok(hit.damage > 0 && hit.stun > 0);
        const due = startup + i * gap;
        assert.ok(hit.time >= due && hit.time < due + STEP + 1e-8);
      }
      assert.equal(MAX_HP - result.target.hp, result.hits.reduce((sum, hit) => sum + hit.damage, 0));
    }
  });

  test(`${name} respects reach, meter, guard and perfect guard`, () => {
    // The first beat may knock the opponent outside the second beat's reach.
    assert.equal(strike(pet.id, { distance: reach - 0.01, meter: 50 }).hits[0]?.name, name);
    // A moving attacker measures reach from their new position on contact.
    const beyond = strike(pet.id, { distance: reach + 0.01 });
    assert.equal(beyond.hits.length > 0, !!drive);
    if (drive) assert.equal(strike(pet.id, { distance: MAX_GAP }).hits.length, 0);
    const empty = strike(pet.id, { meter: 49 });
    assert.deepEqual(empty.events, ['empty']);
    const block = strike(pet.id, { defense: 'block' });
    assert.equal(block.hits.length, 0);
    assert.equal(block.events.filter(e => e === 'block').length, hits);
    assert.equal(block.target.hp, MAX_HP - hits * CHIP_DAMAGE);
    const parry = strike(pet.id, { defense: 'parry' });
    assert.ok(parry.events.includes('parry'));
    assert.equal(parry.target.hp, MAX_HP);
    assert.equal(parry.hits.length, 0);
  });
}

test('after evading the first beat, a fresh guard can parry the second', () => {
  for (const pet of ['emmy', 'oatmeal']) {
    const result = strike(pet, { defense: 'second' });
    const defenses = result.events.filter(e => e === 'evade' || e === 'parry');
    assert.deepEqual(defenses, ['evade', 'parry'], pet);
    assert.equal(result.target.hp, MAX_HP);
  }
});

test('a bolt reaches above a normal strike while ground flames punish a duck and miss a jump', () => {
  const bolt = strike('bender', { height: 1.9 });
  assert.ok(bolt.hits[0].height > 1.18);
  assert.equal(strike('badger', { defense: 'duck' }).hits.length, 1);
  assert.equal(strike('badger', { defense: 'jump' }).hits.length, 0);
});

test('freezing trades damage for a longer stun without pushing the rival away', () => {
  const ice = strike('pesto');
  const bolt = strike('bender');
  assert.ok(ice.hits[0].damage < bolt.hits[0].damage);
  assert.ok(ice.hits[0].stun > bolt.hits[0].stun);
  assert.equal(ice.target.x, 0.8);
  assert.equal(ice.target.y, 0);
});

test('Pillow Fort absorbs Harambe’s stun and leaves Micky free to counter', () => {
  const clean = strike('harambe', { rival: 'micky' }).hits[0];
  assert.ok(clean.stun > 0);
  assert.equal(clean.lift, 0);
  const [absorbed, answer] = strike('harambe', { rival: 'micky', defense: 'fort' }).hits;
  assert.equal(absorbed.name, clean.name);
  assert.ok(absorbed.damage > 0 && absorbed.damage < clean.damage);
  assert.equal(absorbed.stun, 0);
  assert.equal(absorbed.move, 'fort');
  assert.equal(answer.name, 'fort');
  assert.equal(answer.side, 0);
});

test('Static Cling pulls a wounded rival with the same force as a healthy one', () => {
  const force = (health) => strike('rumi', { distance: 3, health }).hits[0].push;
  assert.ok(force(MAX_HP) < 0);
  assert.equal(force(MAX_HP / 4), force(MAX_HP));
});
