import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { celebration } from '../src/celebration.js';
import { highFive } from '../src/high-five.js';
import { pets } from '../src/pets.js';

// Inspect the skin rather than the joint origins. Pesto has a single wing
// control and Harambe has movable fingers past the palm. In both cases a
// joint-only check can pass while a visible gap remains between the pets.
function rig(pet, model, animation) {
  const j = {};
  model.traverse(o => j[o.name] = o);
  const [start, frames] = JSON.parse(j.Rig.userData.timings).idle;
  const tracks = animation.tracks.filter(t => /\.(position|quaternion)$/.test(t.name)).map(t => {
    const [name, key] = t.name.split('.');
    return [j[name][key], t.createInterpolant()];
  });
  const size = pet.size * (pet.modelScale ?? 1);
  const pad = pet.id === 'emmy' ? /^(toe|hock)L$/ : pet.id === 'pesto' ? /^armL$/ :
    pet.id === 'punch' ? /^pawR$/ : /^(digits|paw)L$/;
  const body = j.Body, mask = body.skeleton.bones.map(b => pad.test(b.name));
  const { skinIndex, skinWeight } = body.geometry.attributes;
  const vertices = [];
  for (let i = 0; i < skinIndex.count; i++) {
    for (let k = 0; k < 4; k++) {
      if (mask[skinIndex.getComponent(i, k)] && skinWeight.getComponent(i, k) > .25) {
        vertices.push(i);
        break;
      }
    }
  }
  return {
    pet, size, j,
    pose(d, a, phase) {
      for (const [property, sample] of tracks)
        property.fromArray(sample.evaluate((start + phase * frames) / 24));
      model.position.set(a.x, a.y, a.z);
      model.scale.set(d * size, size, size);
      model.rotation.set(a.tilt, a.yaw, 0, 'YXZ');
    },
    surface(d) {
      model.updateMatrixWorld();
      const points = [], point = new Vector3();
      for (const i of vertices) {
        body.getVertexPosition(i, point).applyMatrix4(body.matrixWorld);
        assert.ok(d * point.x < .026, pet.id + ' reaches through the other pad');
        if (d * point.x > -.04) points.push(point.clone());
      }
      return points;
    },
  };
}

const pairs = await Promise.all(pets.map(async pet => {
  const file = readFileSync(new URL('../models/' + pet.id + '.glb', import.meta.url));
  const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  const { scene, animations } = await new GLTFLoader().parseAsync(bytes, '');
  return [rig(pet, scene, animations[0]), rig(pet, clone(scene), animations[0])];
}));

function sample(left, right, t) {
  const players = [
    { pet: left.pet, x: -2, y: 0, dir: 1 },
    { pet: right.pet, x: 2, y: 0, dir: -1 },
  ];
  const finale = celebration('highfive', t, players, 0, [left, right]);
  left.pose(1, finale.players[0], (t * .65) % 1);
  right.pose(-1, finale.players[1], (t * .65 + .5) % 1);
  return finale.contact;
}

test('the visible pads meet for every ordered pair, including mirrors and size mismatches', () => {
  for (const [left] of pairs) for (const [, right] of pairs) {
    const u = sample(left, right, 2);
    highFive(left, right, u);
    const first = left.surface(1), second = right.surface(-1);
    assert.ok(first.some(p => second.some(q => p.distanceToSquared(q) < .026 ** 2)),
      left.pet.id + ' and ' + right.pet.id + ' miss the clap');
  }
});

function links({ pet, j }) {
  const side = pet.id === 'punch' ? 'R' : 'L';
  const keys = pet.id === 'emmy' ? ['foot', 'shin', 'hock', 'toe'] :
    ['arm', 'elbow', 'wrist', 'paw', 'digits'];
  const chain = keys.map(k => j[k + side]).filter(Boolean);
  return chain.slice(1).map((o, i) => o.position.distanceTo(chain[i].position));
}

test('the swing preserves link lengths, Emmy’s nubs and Punch’s grip throughout the motion', () => {
  for (const [left, right] of pairs) for (let i = 0; i <= 36; i++) {
    const u = sample(left, right, 1.4 + i / 30);
    const lengths = links(left);
    const still = left.pet.id === 'emmy' ? left.j.armL : left.pet.id === 'punch' ? left.j.pawL : null;
    const position = still?.position.clone(), rotation = still?.quaternion.clone();
    highFive(left, right, u);
    // Check the entire arc: a correct end point can still hide crossing toes.
    left.surface(1);
    if (still) {
      assert.ok(still.position.equals(position));
      assert.ok(still.quaternion.equals(rotation));
    }
    assert.ok(links(left).every((x, i) => Math.abs(x - lengths[i]) < 1e-6),
      left.pet.id + ' stretched a limb at u=' + u);
  }
});
