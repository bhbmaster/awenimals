import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { ShowProps } from '../src/showProps.js';
import { createSquirrel, squirrelPosition } from '../src/Squirrel.js';

const actors = [-1, 1].map((sign) =>
  Object.freeze({ x: sign * 1.08, y: 0, z: 0, size: 1 + sign * 0.15 }),
);

// Visible world bounds at key beats, independent of mesh names and layering.
const choreography = {
  broom: (at) => at[0].max.y > 5 && at[0.3].max.x < -1 && at[0.9].min.x > 2,
  tornado: (at) => at[0.15].max.y < 1 && at[0.5].max.y > 3 && at[0.975].min.y > 3,
  comet: (at) => at[0].max.x < -3 && at[0.5].min.y > 1 && at[0.9].min.x > 2,
  fan: (at) => at[0.3].max.x < -1 && at[0.6].max.x > 2 && at[1].max.x < -6,
  balloons: (at) => at[0.15].max.y < 1.5 && at[0.45].max.y > 2 && at[0.9].min.y > 4,
  trampoline: (at) => at[0.3].max.y > 0.25 && at[0.9].max.y > 2 && at[0.975].max.y < 0.2,
  squirrel: (at) => at[0].max.x < -3.8 && at[0.3].min.x > 0.5 &&
    at[0.5].max.y < 1 && at[0.5].max.x > 1.8 && at[0.9].min.x > 6.2,
};

test('squirrels share surfaces while independently running and nibbling', () => {
  const running = createSquirrel(), eating = createSquirrel(running);
  const a = running.group.getObjectByName('tail'), b = eating.group.getObjectByName('tail');
  assert.equal(a.geometry, b.geometry);
  assert.equal(a.material, b.material);
  assert.notEqual(a, b);
  eating.animate(1.8, 0, 1);
  const pose = b.rotation.z;
  running.animate(1.8, 1);
  assert.equal(b.rotation.z, pose);
  assert.notEqual(a.rotation.z, b.rotation.z);
  assert.equal(running.group.getObjectByName('acorn').visible, false);
  assert.equal(eating.group.getObjectByName('acorn').visible, true);
  assert.equal(squirrelPosition(0.3, 3.8), squirrelPosition(0.6, 6.2));
});

function watchDisposal(group) {
  const releases = new Map();
  function watch(resource) {
    if (!resource || releases.has(resource)) return;
    releases.set(resource, 0);
    resource.addEventListener('dispose', () => releases.set(resource, releases.get(resource) + 1));
  }
  group.traverse((o) => {
    if (o.isInstancedMesh) watch(o);
    watch(o.geometry);
    for (const material of [o.material].flat()) {
      watch(material);
      watch(material?.map);
    }
  });
  return (count) => {
    assert.ok(releases.size > 0);
    for (const [resource, n] of releases) assert.equal(n, count, resource.type);
  };
}

for (const [kind, check] of Object.entries(choreography)) {
  test(`${kind} animates one finite stage prop and releases it on drop-in`, () => {
    const scene = new T.Scene();
    const show = new ShowProps(scene);
    show.update({ kind, u: 0 }, actors, 3.8);
    const [group] = scene.children;
    assert.ok(group.isGroup);
    const released = watchDisposal(group);
    const versions = new Map();
    const poses = {};
    for (let step = 0; step <= 40; step++) {
      // A resize partway through the exit must keep the same scene graph.
      const u = step / 40;
      const lift = 5 * T.MathUtils.clamp((u - 0.43) / 0.52, 0, 1) ** 1.85;
      const pair = kind === 'balloons' ? actors.map((a) => ({ ...a, y: lift })) : actors;
      show.update({ kind, u }, pair, step < 24 ? 3.8 : 6.2);
      assert.equal(scene.children.length, 1);
      assert.equal(scene.children[0], group);
      scene.updateMatrixWorld();
      const extent = new T.Box3();
      group.traverseVisible((o) => {
        assert.ok(o.matrixWorld.elements.every(Number.isFinite));
        const position = o.geometry?.attributes.position;
        if (!position || o.count === 0 || o.geometry.drawRange.count === 0) return;
        const buffer = position.data ?? position;
        if (versions.get(buffer) !== buffer.version) {
          assert.ok(buffer.array.every(Number.isFinite));
          versions.set(buffer, buffer.version);
        }
        if (o.isInstancedMesh) {
          assert.ok(o.instanceMatrix.array.every(Number.isFinite));
          o.computeBoundingBox();
        }
        extent.expandByObject(o, true);
      });
      if (!extent.isEmpty()) {
        const bounds = [...extent.min, ...extent.max];
        assert.ok(bounds.every(Number.isFinite));
        poses[u] = extent;
      }
    }
    assert.ok(check(poses), 'prop missed a choreography beat');
    released(0);
    show.update({ kind: 'drop', u: 0 });
    show.update(null);
    show.clear();
    assert.equal(scene.children.length, 0);
    released(1);
  });
}

test('switching exits or cancelling releases shared maps exactly once and leaves the arena intact', () => {
  const scene = new T.Scene();
  const arena = new T.Mesh();
  scene.add(arena);
  const arenaReleased = watchDisposal(arena);
  const show = new ShowProps(scene);
  show.update(null);
  show.update({ kind: 'drop', u: 0.5 });
  assert.deepEqual(scene.children, [arena]);
  show.update({ kind: 'fan', u: 0.45 }, actors, 4);
  const fan = scene.children[1];
  const map = new T.Texture();
  const mat = new T.MeshBasicMaterial({ map, alphaMap: map });
  const geometry = new T.BoxGeometry();
  const shader = new T.ShaderMaterial({ uniforms: { tint: { value: map } } });
  fan.add(new T.Mesh(geometry, [mat, shader]), new T.InstancedMesh(geometry, mat, 2));
  const fanReleased = watchDisposal(fan);
  show.update({ kind: 'comet', u: 0.32 }, actors, 4);
  assert.equal(fan.parent, null);
  fanReleased(1);
  const comet = scene.children[1];
  const cometReleased = watchDisposal(comet);
  show.update(null);
  cometReleased(1);
  show.update({ kind: 'comet', u: 0.1 }, actors, 4);
  assert.notEqual(scene.children[1], comet);
  show.clear();
  assert.deepEqual(scene.children, [arena]);
  arenaReleased(0);
});
