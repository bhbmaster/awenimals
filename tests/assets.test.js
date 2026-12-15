import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pets } from '../src/pets.js';
import { moves } from '../src/moves.js';

// Check the contract used by world.js without requiring a browser or Blender.
const common = [
  'idle',
  'stride',
  'dash',
  'guard',
  'duck',
  'jump',
  'hit',
  'hug',
  'nap',
  'jab',
  'cross',
  'slap',
  'upper',
  'heavy',
  'air',
  'sweep',
  'dive',
  'flurry',
  'breaker',
];

function readGlb(id) {
  const file = readFileSync(new URL(`../models/${id}.glb`, import.meta.url));
  assert.equal(file.toString('ascii', 0, 4), 'glTF', 'Export as glTF Binary (.glb)');
  assert.equal(file.readUInt32LE(4), 2, 'Use glTF 2.0');
  assert.equal(file.readUInt32LE(8), file.length, 'The GLB file is incomplete');
  const offset = 20 + file.readUInt32LE(12);
  assert.equal(file.toString('ascii', 16, 20), 'JSON', 'Missing GLB metadata');
  assert.equal(file.toString('ascii', offset + 4, offset + 8), 'BIN\0', 'Missing embedded data');
  const bin = file.subarray(offset + 8);
  assert.equal(file.readUInt32LE(offset), bin.length, 'Check the binary chunk length');
  const gltf = JSON.parse(file.toString('utf8', 20, offset), (key, value) => {
    if (typeof value === 'string') {
      if (key === 'uri') assert.ok(value.startsWith('data:'), 'Remove external file references');
      assert.ok(!/^(?:file:|(?:[a-z]:|~)?[\\/])/i.test(value), 'Remove absolute paths from the GLB');
    }
    return value;
  });
  assert.equal(gltf.buffers.length, 1, 'Embed the model in one binary buffer');
  const size = gltf.buffers[0].byteLength;
  assert.ok(size <= bin.length && bin.length - size < 4, 'Check embedded data and padding');
  for (const view of gltf.bufferViews) {
    assert.equal(view.buffer, 0, 'All meshes and actions must use the embedded buffer');
    assert.ok((view.byteOffset ?? 0) + view.byteLength <= size, 'A buffer view extends past the data');
  }
  return { gltf, bin };
}

// Read real key times, so stale timeline metadata cannot mask a truncated export.
function animationLength({ gltf, bin }) {
  const action = gltf.animations?.[0];
  assert.ok(action?.channels.length, 'Export animation with Active actions merged');
  let last = 0;
  for (const index of new Set(action.samplers.map((s) => s.input))) {
    const input = gltf.accessors[index];
    assert.equal(input.type, 'SCALAR');
    assert.equal(input.componentType, 5126, 'Animation times must be floating-point seconds');
    const view = gltf.bufferViews[input.bufferView];
    const start = (view.byteOffset ?? 0) + (input.byteOffset ?? 0);
    let previous = -1;
    for (let i = 0; i < input.count; i++) {
      const t = bin.readFloatLE(start + i * (view.byteStride ?? 4));
      assert.ok(Number.isFinite(t) && t >= 0 && t > previous, 'Check the order of keyframes');
      previous = t;
    }
    last = Math.max(last, previous);
  }
  return Math.round(last * 24);
}

for (const [index, pet] of pets.entries()) {
  test(`${pet.name} has a portrait, a skinned body and a complete animation timeline`, () => {
    const portrait = pet.portrait ?? `roster${index >> 2}.webp`;
    const image = readFileSync(new URL(`../art/${portrait}`, import.meta.url));
    assert.equal(image.toString('ascii', 8, 12), 'WEBP', 'Save the portrait as WebP');
    const model = readGlb(pet.id);
    const { gltf } = model;
    const nodes = new Map(gltf.nodes.map((node) => [node.name, node]));
    for (const name of ['Rig', 'Body', 'head', 'head-face', 'nape'])
      assert.ok(nodes.has(name), `Keep the node named ${name}`);

    const body = nodes.get('Body');
    assert.ok(gltf.skins?.[body.skin]?.joints.length, 'Bind Body to the armature');
    const surface = gltf.meshes[body.mesh].primitives[0];
    for (const key of ['POSITION', 'TEXCOORD_0', 'COLOR_0', 'JOINTS_0', 'WEIGHTS_0'])
      assert.ok(key in surface.attributes, `Body is missing ${key}`);
    const face = gltf.meshes[nodes.get('head-face').mesh].primitives[0];
    assert.equal(gltf.materials[face.material].name, 'face', 'Keep the face material');
    assert.ok('TEXCOORD_0' in face.attributes, 'Export UVs for the portrait');

    const metadata = nodes.get('Rig').extras?.timings;
    assert.ok(metadata, 'Export the timings custom property on Rig');
    const timings = JSON.parse(metadata);
    const end = animationLength(model);
    const required = new Set([...common, pet.kind, ...Object.values(moves[index]).map((m) => m.name)]);
    if (pet.kind === 'nova') required.add('honk').add('loud');
    for (const name of required) {
      const range = timings[name];
      assert.ok(Array.isArray(range) && range.length === 2, `Missing [start, duration] for ${name}`);
      const [start, duration] = range;
      assert.ok(Number.isInteger(start) && start >= 0, `Check the start frame of ${name}`);
      assert.ok(Number.isInteger(duration) && duration > 0, `Check the duration of ${name}`);
      assert.ok(start + duration <= end, `${name} exceeds the exported timeline ending at frame ${end}`);
    }
  });
}
