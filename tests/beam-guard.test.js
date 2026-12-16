import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, MAX_HP, PARRY_WINDOW, STEP, moveData } from '../src/combat.js';
import { beam } from '../src/arsenal.js';
import { canRally, RALLY_HOLD } from '../src/comeback.js';
import { toHP } from '../src/health.js';
import { pets } from '../src/pets.js';

const ticks = (seconds) => Math.ceil(seconds / STEP);
const jabTicks = ticks(moveData.jab[0]);
const heavyTicks = ticks(moveData.heavy[0]);
const firstStale = ticks(PARRY_WINDOW);

function duel(side, gap = 1.3) {
  const ids = ['micky', 'bender'].map((id) => pets.findIndex((pet) => pet.id === id));
  if (side) ids.reverse();
  const events = [];
  const match = new Match(...ids, 1, (type, p, data) => {
    events.push({ type, p, data, time: match.time, lift: p.vy });
  }, { cpu: [false, false], food: false });
  const micky = match.players[side], rival = match.players[1 - side];
  micky.x = -micky.dir * gap / 2;
  rival.x = -micky.x;
  const inputs = [{}, {}];
  const tick = (count = 1) => {
    for (let i = 0; i < count; i++) match.step(inputs[0], STEP, inputs[1]);
  };
  const until = (done) => {
    for (let i = 0; i < ticks(4); i++) {
      if (done()) return;
      tick();
    }
    assert.fail('Timed out after ' + events.map((event) => event.type).join(', '));
  };
  const seen = (type) => events.filter((event) => event.type === type);
  return { match, micky, rival, input: inputs[side], other: inputs[1 - side], tick, until, seen };
}

// Match time pauses during hit stop. Compare pulses on that clock so an
// extra impact freeze cannot hide a restarted or shortened windup.
function cast(side, strikes, parry = false) {
  const { match, micky, rival, input, tick, until, seen } = duel(side, 1.03);
  const anchor = micky.x;
  match.cmd('range', side, true);
  tick();
  const charge = micky.move;
  for (let i = 0; i < strikes; i++) {
    const hp = micky.hp;
    match.cmd('heavy', rival.side);
    tick(heavyTicks - 1);
    input.guard = parry;
    tick();
    assert.equal(micky.move, charge);
    assert.equal(micky.stun, 0);
    assert.equal(micky.x, anchor);
    assert.equal(micky.vy, 0);
    if (parry) {
      assert.equal(micky.hp, hp);
      assert.ok(!charge.weakened && charge.deflected > 0);
      assert.ok(rival.stun > 0);
      assert.ok(rival.vx * micky.dir > 6, 'the deflection creates space for the beam');
      assert.equal(rival.move, null);
      assert.equal(seen('parry')[0]?.p, micky);
    } else {
      assert.ok(micky.hp < hp);
      // Bracing keeps Micky planted but grants no armor discount on the opener.
      if (!i) assert.equal(hp - micky.hp, toHP(Math.round(moveData.heavy[3] * rival.pet.power)));
      assert.equal(charge.weakened, true);
    }
    until(() => !rival.move);
  }
  until(() => !micky.move);
  assert.equal(seen('interrupt').length, 0);
  const hits = seen('hit').filter((event) => event.data.name === beam.name);
  assert.equal(hits.length, beam.hits);
  assert.ok(hits.at(-1).lift > 0);
  for (const [i, hit] of hits.entries()) {
    const due = beam.stats[0] + i * beam.gap;
    assert.ok(hit.time >= due && hit.time <= due + STEP + 1e-8);
    assert.equal(hit.p, rival);
  }
  return hits.map(({ time, data }) => ({ time, damage: data.damage }));
}

test('startup hits cost HP each time but reduce all beam pulses only once', () => {
  for (const side of [0, 1]) {
    const clean = cast(side, 0);
    const hurt = cast(side, 1);
    assert.deepEqual(cast(side, 2), hurt);
    for (const [i, pulse] of hurt.entries()) {
      assert.equal(pulse.time, clean[i].time);
      assert.ok(pulse.damage > 0 && pulse.damage < clean[i].damage);
    }
  }
});

test('a last-tick guard parries the incoming heavy and preserves the full beam', () => {
  for (const side of [0, 1]) assert.deepEqual(cast(side, 1, true), cast(side, 0));
});

test('a brief tap protects through the final perfect guard tick and expires on the next', () => {
  for (const side of [0, 1]) for (const lead of [firstStale - 1, firstStale]) {
    const { match, micky, rival, tick, input, seen } = duel(side);
    match.cmd('range', side, true);
    match.cmd('heavy', rival.side);
    tick(heavyTicks - lead);
    input.guard = true;
    tick();
    input.guard = false;
    tick(lead - 1);
    const expired = lead === firstStale;
    assert.equal(seen('parry').length, expired ? 0 : 1);
    assert.equal(seen('block').length, 0);
    assert.equal(micky.hp < MAX_HP, expired);
    assert.equal(micky.move?.weakened, expired);
  }
});

test('each charge has one attempt, and holding Guard before the cast does not spend it', () => {
  for (const side of [0, 1]) for (const timing of ['pre-held', 'held', 'retry']) {
    const { match, micky, rival, input, tick, until, seen } = duel(side);
    input.guard = true;
    if (timing === 'pre-held') tick(firstStale);
    match.cmd('range', side, true);
    tick();
    if (timing !== 'pre-held') {
      assert.ok(micky.move.guardWindow > 0);
      input.guard = timing === 'held';
      tick(firstStale);
      input.guard = true;
    }
    match.cmd('light', rival.side);
    tick(jabTicks);
    assert.equal(seen('parry').length + seen('block').length, 0);
    assert.ok(micky.hp < MAX_HP);
    assert.equal(micky.move?.weakened, true);

    // Only the pre-held case still has an attempt left. A later deflection
    // protects HP but cannot undo a hit already taken.
    const hp = micky.hp;
    input.guard = false;
    until(() => match.time >= beam.stats[0] / 2);
    match.cmd('light', rival.side);
    input.guard = true;
    tick(jabTicks);
    const saved = timing === 'pre-held';
    assert.equal(seen('parry').length, saved ? 1 : 0);
    assert.equal(micky.hp === hp, saved);
    assert.equal(micky.move?.weakened, true);
  }
});

test('Play Fetch returns a shot during the chant and the beam still fires', () => {
  for (const side of [0, 1]) {
    const { match, micky, rival, input, until, seen } = duel(side, 3);
    match.cmd('range', side, true);
    match.cmd('range', rival.side);
    until(() => match.shots.some((s) => Math.abs(s.x - micky.x) < s.speed * PARRY_WINDOW));
    const [shot] = match.shots;
    const dir = shot.dir;
    input.guard = true;
    until(() => seen('fetch').length || seen('hit').length);
    assert.equal(seen('fetch')[0]?.p, micky);
    assert.equal(match.shots[0], shot);
    assert.equal(shot.p, micky);
    assert.equal(shot.sender, rival);
    assert.equal(shot.dir, -dir);
    assert.ok(micky.move.deflected > 0 && !micky.move.weakened);
    until(() => !micky.move);
    assert.equal(micky.hp, MAX_HP);
    assert.deepEqual(seen('hit').map((e) => e.data.name), [shot.m.name, ...Array(beam.hits).fill(beam.name)]);
  }
});

test('Second Wind waits for the beam to finish and its dedicated button cannot deflect', () => {
  for (const side of [0, 1]) for (const rallyOnly of [true, false]) {
    const { match, micky, rival, input, tick, until, seen } = duel(side);
    micky.hp = MAX_HP / 4;
    assert.ok(canRally(micky, rival));
    match.cmd('range', side, true);
    tick();
    match.cmd('light', rival.side);
    input.guard = input.modifier = true;
    input.rallyOnly = rallyOnly;
    until(() => match.time >= RALLY_HOLD + STEP);
    assert.equal(seen('parry').length, rallyOnly ? 0 : 1);
    assert.equal(micky.move?.weakened, rallyOnly);
    assert.equal(micky.rallyCharge, 0);
    assert.equal(micky.guard, false);
    until(() => !micky.move);
    assert.equal(micky.rallyUsed, false);
    assert.equal(seen('rally').length, 0);
    tick(ticks(RALLY_HOLD));
    assert.equal(seen('rally').length, 1);
  }
});

test('a finishing hit still ends the round before the beam can fire', () => {
  for (const side of [0, 1]) {
    const { match, micky, rival, tick, seen } = duel(side);
    micky.hp = 1;
    match.cmd('range', side, true);
    match.cmd('light', rival.side);
    tick(ticks(beam.stats[1]));
    assert.equal(match.winner, rival.side);
    assert.equal(micky.hp, 0);
    assert.deepEqual(seen('hit').map((e) => e.data.name), ['jab']);
  }
});

test('a deciding jab earlier in the release tick prevents a return pulse', () => {
  for (const side of [0, 1]) {
    const { match, micky, rival, tick, seen } = duel(side);
    micky.hp = rival.hp = 1;
    match.start(micky, beam.name);
    match.start(rival, 'jab');
    micky.move.age = micky.move.start - STEP * .75;
    rival.move.age = rival.move.start - STEP * .25;
    tick();
    assert.equal(match.winner, rival.side);
    assert.deepEqual(seen('hit').map(e => e.data.name), ['jab']);
  }
});

test('a normal Tiny Mew still loses to a jab even with a fresh guard press', () => {
  for (const side of [0, 1]) {
    const { match, micky, rival, input, tick, seen } = duel(side);
    match.cmd('range', side);
    match.cmd('light', rival.side);
    tick(jabTicks - 1);
    assert.equal(micky.move?.name, 'trill');
    input.guard = true;
    tick();
    assert.equal(micky.move, null);
    assert.ok(micky.hp < MAX_HP && micky.stun > 0);
    assert.equal(seen('parry').length, 0);
  }
});

test('a rival can still parry a weakened beam or slip its first pulse and jab Micky out of it', () => {
  for (const side of [0, 1]) for (const slip of [false, true]) {
    const { match, micky, rival, input, other, until, seen } = duel(side);
    match.cmd('range', side, true);
    if (!slip) match.cmd('light', rival.side);
    until(() => match.time >= beam.stats[0] - PARRY_WINDOW / 2);
    if (slip) {
      other.down = true;
      until(() => seen('evade').length);
      other.down = false;
      input.guard = true;
      match.cmd('light', rival.side);
    } else {
      assert.equal(micky.move?.weakened, true);
      other.guard = true;
    }
    until(() => !micky.move);
    assert.ok(micky.stun > 0);
    assert.equal(seen('interrupt')[0]?.p, micky);
    assert.equal(seen('parry').length, slip ? 0 : 1);
    assert.equal(rival.hp, MAX_HP);
  }
});

test('a double jump can cross behind the planted caster and punish the release', () => {
  for (const side of [0, 1]) {
    const { match, micky, rival, other, tick, until, seen } = duel(side, 1.03);
    const anchor = micky.x, facing = micky.dir;
    match.cmd('range', side, true);
    other.axis = rival.dir;
    match.cmd('up', rival.side);
    until(() => rival.y > 0 && rival.vy <= 0);
    match.cmd('up', rival.side);
    until(() => (rival.x - anchor) * facing < 0);
    other.axis = 0;
    until(() => !rival.y);
    match.cmd('light', rival.side);
    tick(jabTicks);
    assert.equal(micky.move?.weakened, true);
    assert.equal(micky.x, anchor);
    assert.equal(micky.dir, facing);
    // The first pulse misses behind Micky. A follow-up can now stop the cast.
    until(() => match.time > beam.stats[0]);
    match.cmd('light', rival.side);
    until(() => !micky.move);
    assert.equal(seen('interrupt')[0]?.p, micky);
    assert.equal(seen('hit').length, 2);
    assert.equal(rival.hp, MAX_HP);
  }
});
