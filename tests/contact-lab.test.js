import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AnimationMixer, Box3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { separatePoses } from '../src/contact.js';
import { pets } from '../src/pets.js';

// Both armored uppercuts can finish their wind-up at point-blank range.
// Sample the Blender clip at contact, then layer on the live head turn.
async function rising(pet, side) {
  const bytes = readFileSync(new URL('../models/' + pet.id + '.glb', import.meta.url));
  const { scene: model, animations } = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  const j = {};
  model.traverse(node => j[node.name] = node);
  const mixer = new AnimationMixer(model);
  const [start, frames] = JSON.parse(j.Rig.userData.timings).breaker;
  mixer.clipAction(animations[0]).play();
  mixer.setTime((start + .4 * frames) / 24);
  const size = pet.size * (pet.modelScale ?? 1);
  model.scale.set(side * size, size, size);
  j.head.scale.multiplyScalar(1 / (pet.modelScale ?? 1));
  model.rotation.y = side * 1.22;
  j.head.rotation.set(-.12, -.32, .016, 'YXZ');
  const x = -side * .7;
  model.position.x = x;
  return { pet, j, model, size, x, y: 0, z: 0 };
}

test('mirrored breakers meet nose to nose without crossing or forcing a wide gap', async () => {
  for (const id of ['winstony', 'barkleigh']) {
    const pet = pets.find(p => p.id === id);
    const rigs = await Promise.all([rising(pet, 1), rising(pet, -1)]);
    const players = [Object.freeze({ x: -.513 }), Object.freeze({ x: .513 })];
    function overlap() {
      const [left, right] = rigs.map(r => {
        r.model.updateMatrixWorld();
        return new Box3().setFromObject(r.j['head-face'], true);
      });
      return left.max.x - right.min.x;
    }
    assert.ok(overlap() > .1, id + ' begins in contact');
    separatePoses(rigs, players, 1 / 60);
    // Mirror symmetry puts the two furthest vertices at the same height
    // and depth. Their X difference measures the real gap between noses.
    const gap = -overlap();
    assert.ok(gap >= 0 && gap < .02, id + ' nose gap was ' + gap);
    assert.ok(Math.abs(rigs[0].x + rigs[1].x) < 1e-6);
  }
});
