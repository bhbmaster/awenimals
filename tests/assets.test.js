import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AnimationMixer, LoopOnce, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { pets } from '../src/pets.js';
import { moves } from '../src/moves.js';
import { arsenal } from '../src/arsenal.js';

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
    required.add(arsenal[index].range.pose);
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

test('Emmy has opposing somersaults, a tumbling ultimate and no front paws', () => {
  const { gltf, bin } = readGlb('emmy');
  const rig = gltf.nodes.find((n) => n.name === 'Rig');
  const timings = JSON.parse(rig.extras.timings);
  assert.ok(!gltf.nodes.some((n) => /^paw[LR]$/.test(n.name)));
  const animation = gltf.animations[0];
  const channel = animation.channels.find(
    (c) => c.target.path === 'rotation' && gltf.nodes[c.target.node].name === 'somersault',
  );
  assert.ok(channel, 'Missing the animated somersault parent');
  const sampler = animation.samplers[channel.sampler];
  function sample(index, i, dim) {
    const acc = gltf.accessors[index],
      view = gltf.bufferViews[acc.bufferView];
    const base = (view.byteOffset ?? 0) + (acc.byteOffset ?? 0) + (view.byteStride ?? 4 * dim) * i;
    return Array.from({ length: dim }, (_, j) => bin.readFloatLE(base + j * 4));
  }
  function travel(clip) {
    const [start, len] = timings[clip];
    let last,
      arc = 0;
    for (let i = 0; i < gltf.accessors[sampler.input].count; i++) {
      const frame = Math.round(sample(sampler.input, i, 1)[0] * 24);
      if (frame < start || frame > start + len) continue;
      const [x, , , w] = sample(sampler.output, i, 4);
      const angle = 2 * Math.atan2(x, w);
      if (last !== undefined) arc += Math.atan2(Math.sin(angle - last), Math.cos(angle - last));
      last = angle;
    }
    assert.ok(Math.abs(Math.abs(arc) - Math.PI * 2) < 0.03, clip + ' must be a full rotation');
    return Math.sign(arc);
  }
  assert.equal(travel('flip'), -travel('backflip'));
  assert.equal(travel('flip'), travel('rebound'));
});

// Sample the exported animation with parent transforms applied. World Y is up
// after glTF export. The clip ranges come from the same metadata the game uses.
async function loadRig(id) {
  const file = readFileSync(new URL(`../models/${id}.glb`, import.meta.url));
  const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  const { scene, animations } = await new GLTFLoader().parseAsync(bytes, '');
  function node(name) {
    const object = scene.getObjectByName(name);
    assert.ok(object, `${id} needs a node named ${name}`);
    return object;
  }
  const timings = JSON.parse(node('Rig').userData.timings);
  const mixer = new AnimationMixer(scene);
  const action = mixer.clipAction(animations[0]);
  action.setLoop(LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  function poses(clip, names) {
    assert.ok(timings[clip], `Missing ${clip} on ${id}`);
    const [start, duration] = timings[clip];
    const joints = names.map(node);
    return Array.from({ length: duration + 1 }, (_, frame) => {
      mixer.setTime((start + frame) / 24);
      scene.updateMatrixWorld(true);
      return Object.fromEntries(joints.map((j) => [j.name, j.getWorldPosition(new Vector3())]));
    });
  }
  return { node, poses };
}

test('Enzo has a working jaw, two ears and a one-paw High Five', async () => {
  const { node, poses } = await loadRig('enzo');
  const face = node('head-face');
  const index = face.morphTargetDictionary?.JawOpen;
  assert.ok(Number.isInteger(index), 'Enzo needs the JawOpen shape key');
  const jaw = face.geometry.morphAttributes.position[index];
  const delta = new Vector3();
  let travel = 0;
  for (let i = 0; i < jaw.count; i++) {
    delta.fromBufferAttribute(jaw, i);
    travel = Math.max(travel, delta.length());
  }
  assert.ok(travel > 0.01, 'JawOpen must visibly deform the muzzle');
  const left = node('earL');
  const right = node('earR');
  for (const ear of [left, right]) {
    assert.equal(ear.parent, node('head'));
    assert.ok(ear.getObjectByProperty('isMesh', true), 'Each ear pivot needs visible geometry');
  }
  assert.ok(left.position.x * right.position.x < 0, 'Put one ear on each side of the head');
  const reach = poses('offer', ['pawL', 'pawR']);
  assert.ok(
    reach.some(({ pawL, pawR }) => Math.abs(pawL.y - pawR.y) > 0.35),
    'High Five should lift one paw away from the other',
  );
});

test('Rumi opens and closes a standing hug and bounds twice during Dexter Dash', async () => {
  const { poses } = await loadRig('rumi');
  const hug = poses('cling', ['pawL', 'pawR', 'toeL', 'toeR']);
  const open = hug[Math.round((hug.length - 1) * 0.33)];
  const held = hug[Math.round((hug.length - 1) * 0.6)];
  assert.ok(Math.min(held.pawL.y, held.pawR.y) - Math.max(held.toeL.y, held.toeR.y) > 0.65);
  assert.ok(held.pawL.distanceTo(held.pawR) < 0.65 * open.pawL.distanceTo(open.pawR));
  const dash = poses('dexter', ['pawL', 'pawR']);
  const raised = dash.map(({ pawL, pawR }) => Math.min(pawL.y, pawR.y) > 0.3);
  assert.equal(raised.filter((up, i) => up && !raised[i - 1]).length, 2);
  const [aim] = poses('lasers', ['eyeL', 'eyeR']);
  assert.ok(aim.eyeL.distanceTo(aim.eyeR) > 0.1, 'Laser Eyes needs separate eye anchors');
});

test('Kitty Cat stands upright and moves both paws through idle and Cat Dance', async () => {
  const { poses } = await loadRig('kitty');
  const joints = ['pawL', 'pawR', 'toeL', 'toeR', 'nape'];
  const idle = poses('idle', joints);
  // Use proportions and most of the clip so a brief dip or a change of scale
  // does not turn a perfectly good dance into a failure.
  const upright = idle.filter(({ pawL, pawR, toeL, toeR, nape }) => {
    const feet = toeL.clone().lerp(toeR, 0.5);
    const height = nape.y - feet.y;
    const offset = Math.hypot(nape.x - feet.x, nape.z - feet.z);
    return height > offset && Math.min(pawL.y, pawR.y) > feet.y + height * 0.3;
  });
  assert.ok(
    upright.length > idle.length * 0.75,
    'Keep the front paws off the floor and head over the feet',
  );
  const height = idle[0].nape.y - idle[0].toeL.y;
  for (const [clip, frames] of [['idle', idle], ['dance', poses('dance', joints)]]) {
    for (const paw of ['pawL', 'pawR']) {
      // Check world travel and torso-relative travel. A nod alone or a rigid
      // bob of the entire body must not count as a dancing paw.
      const travel = Math.max(...frames.map((f) => f[paw].distanceTo(frames[0][paw])));
      const offsets = frames.map((f) => f[paw].clone().sub(f.nape));
      const swing = Math.max(...offsets.map((position) => position.distanceTo(offsets[0])));
      assert.ok(Math.min(travel, swing) > height * 0.035, `${paw} should move independently during ${clip}`);
    }
  }
});
