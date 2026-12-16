import test from 'node:test';
import assert from 'node:assert/strict';
import { arts, artByName } from '../src/arts.js';
import { Match, MAX_HP, START_GAP, STEP, moveCost, moveData, specials } from '../src/combat.js';
import { motions, Motions } from '../src/motions.js';
import { pets } from '../src/pets.js';

const recipes = motions.filter((m) => m.slot);
const slots = recipes.map((m) => m.slot).sort();

test('every fighter has eight distinct directional attacks registered with combat', () => {
  assert.equal(arts.length, pets.length);
  assert.equal(artByName.size, pets.length * slots.length);
  const labels = new Set(), profiles = new Set();
  const metadata = new Set(['slot', 'name', 'label', 'clip', 'fx', 'color', 'cost']);
  for (const [id, pet] of pets.entries()) {
    assert.deepEqual(Object.keys(arts[id]).sort(), slots, pet.id);
    for (const slot of slots) {
      const art = arts[id][slot];
      const name = pet.id + '_' + slot;
      assert.equal(art.slot, slot, name);
      assert.equal(art.name, name);
      assert.equal(artByName.get(name), art, name);
      assert.ok(art.label?.trim() && !labels.has(art.label), name + ' needs a distinct title');
      labels.add(art.label);
      assert.ok(art.clip && art.fx && Number.isInteger(art.color), name);
      assert.ok(specials.has(name), name);
      assert.deepEqual(moveData[name], art.stats, name);
      assert.equal(art.stats.length, 7, name);
      assert.ok(art.stats.every(Number.isFinite), name);
      const properties = Object.keys(art).filter((k) => !metadata.has(k)).sort();
      const profile = JSON.stringify(art, properties);
      assert.ok(!profiles.has(profile), name + ' duplicates another attack');
      profiles.add(profile);
      assert.ok([0, 25, 50, 75].includes(art.cost), name);
      assert.equal(moveCost(name), art.cost, name);
    }
  }
});

function cast(id, side, art) {
  const key = art.name + ' P' + (side + 1);
  const events = [];
  const match = new Match(id, id, 1, (type, p, data) => {
    events.push({ type, side: p.side, data, vy: p.vy });
  }, { cpu: [false, false], food: false });
  const seen = (type) => events.filter((e) => e.type === type);
  const p = match.players[side], rival = match.players[1 - side];
  // Fire from the normal opening distance. Melee moves start inside jab range.
  const gap = art.shot ? START_GAP : 1.25;
  p.x = -p.dir * gap / 2;
  rival.x = -p.x;
  const action = 'motion:' + art.slot;
  if (art.cost) {
    p.meter = art.cost - 1;
    match.cmd(action, side);
    match.step();
    assert.equal(p.move, null, key);
    assert.deepEqual(seen('empty').map((e) => e.data), [art.cost], key);
  }
  // Let each direction move the fighter for 75 ms before the next key.
  // A backstep uses up part of the attack's reach. Instant inputs hide this.
  const buffer = new Motions();
  const { dirs, button } = recipes.find((m) => m.slot === art.slot);
  const input = [{}, {}];
  for (const dir of dirs) {
    const axis = dir === 'D' ? 0 : dir === 'F' ? p.dir : -p.dir;
    const direction = !axis ? 'down' : axis > 0 ? 'right' : 'left';
    const cmd = buffer.press(direction, side, p.dir, match.time);
    match.cmd(cmd.action, side, cmd.modifier, cmd.down);
    input[side] = { axis, down: !axis };
    for (let i = 0; i < Math.round(0.075 / STEP); i++) match.step(input[0], STEP, input[1]);
  }
  const cmd = buffer.press(button, side, p.dir, match.time);
  p.meter = art.cost;
  match.cmd(cmd.action, side, cmd.modifier, cmd.down);
  // A counter must actually catch a strike to earn its return hit.
  if (art.requiresCounter) match.cmd('light', rival.side);
  match.step();
  assert.equal(p.move?.name, art.name, key);
  assert.ok(p.meter >= 0 && p.meter < 0.1, key + ' should spend the shown cost');
  assert.deepEqual(seen('special').map((e) => e.data), [art.name], key);

  for (let i = 0; i < 3 / STEP && (p.move || match.shots.length); i++) {
    match.step();
    for (const a of match.players)
      assert.ok([a.x, a.y, a.vx, a.vy, a.hp, a.meter, a.stun].every(Number.isFinite), key);
    for (const s of match.shots) {
      assert.ok([s.x, s.y, s.speed, s.age].every(Number.isFinite), key);
      assert.equal(s.dir, p.dir, key);
      assert.equal(s.m.name, art.name, key);
    }
  }
  assert.equal(p.move, null, key + ' must recover');
  assert.equal(match.shots.length, 0, key);
  assert.equal(p.hp, MAX_HP, key);
  if (art.requiresCounter) assert.equal(seen('parry').length, 1, key);
  const hits = seen('hit'), count = art.hits ?? 1;
  assert.equal(seen('launch').length, art.shot ? count : 0, key + ' projectile count');
  assert.equal(hits.length, count, key + ' hit count');
  for (const { side: target, data } of hits) {
    assert.equal(target, rival.side, key);
    assert.equal(data.name, art.name, key);
    assert.equal(data.dir, p.dir, key);
    assert.ok(data.damage > 0, key);
  }
  assert.equal(MAX_HP - rival.hp, hits.reduce((sum, e) => sum + e.data.damage, 0), key);
  if ((art.endLift ?? art.stats[6]) > 0) assert.ok(hits.at(-1).vy > 0, key + ' must lift');
  return rival.hp;
}

for (const [id, pet] of pets.entries()) {
  test(pet.name + ' can land all eight directional attacks from either side for the listed meter', () => {
    for (const slot of slots) {
      const art = arts[id][slot];
      assert.equal(cast(id, 0, art), cast(id, 1, art), art.name + ' mirrored damage');
    }
  });
}

test('a jab can cancel into a directional attack on a confirmed hit but not on block', () => {
  for (const guard of [false, true]) {
    const match = new Match(0, 0, 1, () => {}, { cpu: [false, false], food: false });
    const [p, rival] = match.players;
    p.x = -0.61;
    rival.x = 0.61;
    const advance = (frames) => {
      for (let i = 0; i < frames; i++) match.step({}, STEP, { guard });
    };
    advance(24); // Hold an ordinary guard past the parry window.
    match.cmd('light');
    advance(12);
    assert.equal(p.move?.name, 'jab');
    assert.equal(p.move.landed, !guard);
    match.cmd('motion:DFJ');
    advance(14); // Still inside the original jab's recovery.
    assert.equal(p.move?.name, guard ? 'jab' : arts[0].DFJ.name);
  }
});
