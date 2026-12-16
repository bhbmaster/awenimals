import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Scene, PerspectiveCamera, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Lighting } from '../src/lighting.js';
import { dress, setCoatQuality } from '../src/surfaces.js';
import { pets } from '../src/pets.js';

const dogs = ['emmy', 'barkleigh', 'rumi', 'enzo', 'kabosu'];
const cats = ['micky', 'winstony', 'bender', 'kitty', 'oatmeal', 'grumpy'];

// Each short guard is a triangle or a tapered strip. A stray long edge
// means an outlier can stick out of the face or coat, even at a lower LOD.
function checkGuardEdges(geometry) {
  const p = geometry.attributes.position;
  const ix = geometry.index.array;
  const a = new Vector3(), b = new Vector3();
  let longest = 0;
  for (let i = 0; i < ix.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      a.fromBufferAttribute(p, ix[i + j]);
      b.fromBufferAttribute(p, ix[i + (j + 1) % 3]);
      longest = Math.max(longest, a.distanceToSquared(b));
    }
  }
  assert.ok(longest > 0 && longest < 0.05 ** 2, 'Keep cat guards short and non-degenerate');
}

for (const id of [...dogs, ...cats]) {
  test(id + ' keeps facial animation and reuses coat buffers across graphics changes', async () => {
    const file = readFileSync(new URL('../models/' + id + '.glb', import.meta.url));
    const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
    const { scene } = await new GLTFLoader().parseAsync(bytes, '');
    const face = scene.getObjectByName('head-face');
    assert.ok(face.geometry.morphAttributes.position.length > 0);
    if (dogs.includes(id)) {
      const nose = face.userData.nose;
      assert.equal(nose.length, 4);
      assert.ok(nose.every((v) => v > 0 && v < 627));
    }
    dress(scene, pets.findIndex((p) => p.id === id));
    const buffers = new Map();
    scene.traverse((o) => {
      if (o.geometry?.userData.coatCounts) buffers.set(o, o.geometry.index);
    });
    assert.ok(buffers.size);
    if (cats.includes(id)) {
      for (const name of ['head-face-wisps', 'Body-wisps']) {
        const hair = scene.getObjectByName(name);
        assert.ok(buffers.has(hair), name);
        assert.equal(hair.material.userData.uprightCoat, id === 'kitty');
        checkGuardEdges(hair.geometry);
      }
    }
    const totals = ['max', 'low', 'medium', 'max'].map((quality) => {
      setCoatQuality(scene, quality);
      let count = 0;
      for (const [mesh, buffer] of buffers) {
        const { index, drawRange } = mesh.geometry;
        assert.equal(index, buffer);
        assert.equal(drawRange.start, 0);
        assert.equal(drawRange.count % 3, 0);
        assert.ok(drawRange.count <= index.count);
        if (quality === 'max') assert.equal(drawRange.count, index.count);
        count += drawRange.count;
      }
      return count;
    });
    const [initial, low, medium, max] = totals;
    assert.equal(max, initial);
    assert.ok(low > 0 && low < medium && medium < max);
  });
}

test('only Max keeps a live shadow texture and switches release the previous target', () => {
  const scene = new Scene();
  const camera = new PerspectiveCamera();
  const lights = new Lighting(scene, camera, 4, {});
  const { petCast, petMask, petDiffuseFill } = lights.uniforms;
  const original = petMask.value;
  let disposed = 0;
  lights.mask.target.addEventListener('dispose', () => disposed++);
  lights.setQuality('max');
  assert.equal(disposed, 0);
  lights.setQuality('medium');
  assert.equal(disposed, 1);
  assert.equal(petMask.value, null);
  assert.equal(petCast.value, false);
  assert.equal(petDiffuseFill.value, false);
  lights.setQuality('low');
  assert.equal(petDiffuseFill.value, true);
  assert.equal(petMask.value, null);
  lights.setQuality('max');
  assert.equal(petCast.value, true);
  assert.notEqual(petMask.value, original);
  assert.ok(petMask.value.isTexture);
  lights.dispose();
  assert.equal(petMask.value, null);
  assert.equal(scene.children.length, 0);
});
