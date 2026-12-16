import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Object3D, Mesh, BoxGeometry, MeshStandardMaterial, MeshBasicMaterial } from 'three';
import { Scatter } from '../src/scatter.js';

function setup() {
  const scene = new Scene();
  const rigs = [-1, 1].map(x => {
    const model = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    model.position.x = x;
    scene.add(model);
    return { model };
  });
  scene.updateMatrixWorld();
  const shadows = [new Object3D(), new Object3D()];
  const mask = { project: new MeshBasicMaterial() };
  const fx = new Scatter(scene, rigs, 'low', { shadows, mask });
  const players = rigs.map(() => ({ hitAgo: .35, stun: .43 }));
  return { players, fx, shadows, scene, rigs, mask };
}

test('Dust Recall only scatters the rival and shares one cloud across casts', () => {
  const { players, fx, shadows, scene, rigs, mask } = setup();
  const [a, b] = rigs.map(r => r.model.material);
  const compile = b.onBeforeCompile;
  const project = mask.project.onBeforeRender;
  fx.start(1);
  fx.update(.01, players);
  const geometry = fx.points.geometry;
  assert.equal(geometry.attributes.position.count, 2200);
  assert.ok(fx.points.visible);
  assert.equal(fx.points.position.x, 1);
  assert.equal(a.onBeforeCompile, compile);
  assert.notEqual(b.onBeforeCompile, compile);
  assert.deepEqual(shadows.map(s => s.scale.x), [1, 0]);
  // Hitstop can run several render frames without a simulation step.
  fx.update(.5, players);
  assert.equal(fx.seconds.value, .35);
  players[1].hitAgo = .68;
  fx.update(.01, players);
  assert.ok(shadows[1].scale.x > 0);
  players[1].hitAgo = .75;
  fx.update(.01, players);
  assert.equal(fx.points.visible, false);
  assert.equal(b.onBeforeCompile, compile);
  assert.equal(mask.project.onBeforeRender, project);
  assert.equal(shadows[1].scale.x, 1);

  fx.start(0);
  fx.update(.01, players);
  assert.equal(fx.points.geometry, geometry);
  assert.equal(fx.points.position.x, -1);
  fx.dispose();
  assert.equal(scene.getObjectByName('Scatter'), undefined);
  assert.equal(a.onBeforeCompile, compile);
  assert.equal(shadows[0].scale.x, 1);
});

test('a finishing clap reassembles during the outro even with the simulation stopped', () => {
  const { players, fx } = setup();
  players[1].hitAgo = 0;
  fx.start(1);
  fx.update(.01, players, .35);
  assert.equal(fx.points.visible, true);
  fx.update(.01, players, .75);
  assert.equal(fx.points.visible, false);
  assert.equal(fx.side, -1);
  fx.dispose();
});

test('reduced motion skips the vortex and a new hit immediately releases the model', () => {
  const { players, fx, shadows } = setup();
  fx.motion = { matches: true };
  fx.start(1);
  fx.update(.01, players);
  assert.ok(!fx.points);
  assert.ok(shadows[1].scale.x > 0);
  players[1].hitAgo = 0;
  fx.update(.01, players);
  assert.equal(fx.side, -1);
  assert.equal(fx.materials.size, 0);
  assert.equal(shadows[1].scale.x, 1);
  fx.dispose();
});
