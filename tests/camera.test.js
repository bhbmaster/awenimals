import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, MAX_GAP, START_GAP } from '../src/combat.js';
import * as T from 'three';
import { cameraDistance, frameHeads, World } from '../src/world.js';

test('a wide opening, a close melee and a smooth pullback at every aspect', () => {
  const [a, b] = new Match(8, 3, 1).players;
  assert.equal(b.x - a.x, START_GAP);
  assert.ok(MAX_GAP > 1.5 * 5.09);
  for (const aspect of [1 / 1.13, 1, 4 / 3, 16 / 10, 16 / 9, 21 / 9]) {
    const close = cameraDistance(1.026, aspect);
    if (aspect >= 16 / 10) {
      const previous = Math.max(5.23 + (3.04 - 1.49) * 0.482, (3.04 + 3.17) / (aspect * 0.533));
      assert.ok(Math.abs(previous / cameraDistance(START_GAP, aspect) - 0.75) < 0.004);
    }
    if (aspect >= 16 / 9) assert.equal(close, 5.23);
    let last = close;
    for (let dist = 1.036; dist <= MAX_GAP; dist += 0.01) {
      const depth = cameraDistance(dist, aspect);
      assert.ok(depth >= last - 1e-7 && depth - last < 0.05, 'No zoom jumps or reversals');
      assert.ok(depth * aspect * 0.533 >= dist + 2.69, 'Keep a margin for tails on both sides');
      assert.ok(cameraDistance(dist, aspect, 2.9) >= depth);
      last = depth;
    }
    assert.ok(last > 1.65 * close && last < 22.5);
  }
});

function fighter(x, y, z, radius) {
  const geometry = new T.BufferGeometry();
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), radius);
  const matrixWorld = new T.Matrix4().makeTranslation(x, y, z);
  return { j: { 'head-face': { geometry, matrixWorld } } };
}

test('close double jumps keep both faces below the HUD and the opponent on screen', () => {
  // Samples from Enzo's idle pose, a first jump and its double jump.
  for (const [width, height, rail] of [[844, 390, 54], [1280, 720, 77], [568, 320, 56]]) {
    const camera = new T.PerspectiveCamera(32, width / height, 0.06, 91);
    const inset = (height * 0.025 + rail) / height;
    for (const [air, y, z, depth] of [[0, 1.59, 0.61, 5.23], [0.69, 2.39, 0.57, 6], [1.65, 3.32, 0.57, 7.9]]) {
      const rigs = [fighter(-0.5, 1.25, 0.33, 0.38), fighter(0.5, y, z, 0.56)];
      camera.position.set(0, 1.48 + air * 0.47 * 0.31, depth);
      const aim = frameHeads(camera, rigs, 1.1 + air * 0.47, inset + 0.014);
      camera.lookAt(0, aim, 0);
      camera.updateMatrixWorld();
      for (let angle = 0; angle < 2 * Math.PI; angle += 0.04) {
        const edge = new T.Vector3(0.5, y + 0.56 * Math.cos(angle), z + 0.56 * Math.sin(angle));
        assert.ok(edge.project(camera).y < 1 - 2 * inset);
      }
      assert.ok(new T.Vector3(-0.5, 0, 0.52).project(camera).y > -1);
    }
  }
});

test('short grounded fighters retain the tight melee composition', () => {
  const camera = new T.PerspectiveCamera(32, 16 / 9, 0.06, 91);
  camera.position.set(0, 1.48, 5.23);
  const pair = [fighter(-0.5, 1.31, 0.51, 0.39), fighter(0.5, 1.5, 0.23, 0.36)];
  assert.equal(frameHeads(camera, pair, 1.1, 0.18), 1.1);
  assert.equal(camera.position.z, 5.23);
});

test('returning from an incomplete arena releases helper references and is repeatable', () => {
  const world = Object.create(World.prototype);
  const scene = (world.scene = new T.Scene());
  scene.add(new T.Group());
  let disposed = 0;
  world.focus = { scene, dispose() { disposed++; } };
  world.lights = { scene, dispose() { disposed++; } };
  world.clear();
  world.clear();
  assert.equal(disposed, 2);
  assert.equal(scene.children.length, 0);
  for (const key of ['scene', 'focus', 'lights', 'cam']) assert.equal(world[key], null);
});
