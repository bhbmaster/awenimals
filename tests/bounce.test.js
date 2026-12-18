import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PerspectiveCamera, Scene, ShaderLib, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Lighting } from '../src/lighting.js';
import { Scatter } from '../src/scatter.js';
import { DustField } from '../src/dust.js';
import { dress } from '../src/surfaces.js';
import { Weather } from '../src/weather.js';

async function fighter(id, x) {
  const file = readFileSync(new URL('../models/' + id + '.glb', import.meta.url));
  const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  const { scene: model } = await new GLTFLoader().parseAsync(bytes, '');
  const j = {};
  model.traverse((part) => {
    part.layers.set(1);
    j[part.name] = part;
  });
  j['head-face'].geometry.computeBoundingSphere();
  model.position.x = x;
  return { model, j, x };
}

function shaderOf(mesh) {
  const shader = { ...ShaderLib.standard, uniforms: {} };
  mesh.material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /irradiance = exchangeLight/);
  return shader.uniforms;
}

test('dust erosion and the face shader keep distinct rim lighting variables', async () => {
  const rig = await fighter('emmy', 0);
  dress(rig.model, 1);
  const material = rig.j['head-face'].material;
  const dust = new DustField(new Scene(), [rig]);
  dust.attach(material, false);
  const shader = { ...ShaderLib.standard, uniforms: {} };
  material.onBeforeCompile(shader);
  // Both hooks splice into the same GLSL main before opaque_fragment.
  assert.match(shader.fragmentShader, /vec3 rim\s*=/);
  assert.match(shader.fragmentShader, /float dustRim\s*=/);
  assert.doesNotMatch(shader.fragmentShader, /float rim\s*=/);
  dust.detach();
});

test('floor reflection follows the forecast without accumulating a color cast', () => {
  const scene = new Scene();
  const lights = new Lighting(scene, new PerspectiveCamera(), 4, null, 'medium');
  const { petBounce, petFloorSun, petSun } = lights.uniforms;
  const clear = petBounce.value.clone();
  assert.ok(clear.distanceTo(new Vector3(.69, .55, .32)) < 1e-12);
  const weather = new Weather(scene, 4, lights, 'medium', 'storm');
  weather.update(12);
  lights.update([]);
  const storm = petBounce.value.clone();
  assert.ok(storm.x < clear.x && storm.x / clear.x < storm.z / clear.z);
  for (let i = 0; i < 30; i++) lights.update([]);
  assert.deepEqual(petBounce.value, storm);
  weather.dispose();
  lights.update([]);
  assert.deepEqual(petBounce.value, clear);

  // A fully shaded patch still scatters the sky, even with no direct sun.
  const indirect = clear.clone().sub(petFloorSun.value);
  petSun.value.setRGB(0, 0, 0);
  lights.update([]);
  assert.ok(indirect.distanceTo(petBounce.value) < 1e-12);
  assert.ok(Math.min(...indirect.toArray()) > 0);
  lights.dispose();
});

test('each material sees the other coat and its live pose, including jumps and dust', async () => {
  const scene = new Scene();
  const a = await fighter('rumi', -1);
  const b = await fighter('pesto', 1);
  scene.add(a.model, b.model);
  scene.updateMatrixWorld();
  const lights = new Lighting(scene, new PerspectiveCamera(), 6, null, 'medium');
  lights.update([a, b]);
  const first = shaderOf(a.j.Body);
  const second = shaderOf(b.j.Body);
  assert.equal(first.rivalHead, shaderOf(a.j['head-face']).rivalHead);
  assert.notEqual(first.rivalHead, second.rivalHead);
  assert.ok(first.rivalCoat.value.length() < second.rivalCoat.value.length() * .25);
  assert.ok(first.rivalHead.value.x > 0 && second.rivalHead.value.x < 0);

  const head = first.rivalHead.value.clone();
  const body = first.rivalBody.value.clone();
  b.model.position.y = b.y = 1.5;
  b.model.position.z = -.6;
  b.j['head-face'].position.x += .2;
  scene.updateMatrixWorld();
  lights.update([a, b]);
  assert.ok(Math.abs(first.rivalBody.value.y - body.y - 1.5) < 1e-6);
  assert.ok(Math.abs(first.rivalBody.value.z - body.z + .6) < 1e-6);
  assert.notEqual(first.rivalHead.value.x, head.x);

  lights.shadows[1].scale.setScalar(.5);
  lights.update([a, b]);
  assert.equal(first.rivalHead.value.w, head.w * .25);
  lights.update([a]);
  assert.equal(first.rivalHead.value.w, 0);
  assert.equal(first.rivalBody.value.w, 0);
  lights.dispose();
});

test('mirror fighters keep their own uniforms and regain Max shadows after switching', async () => {
  const scene = new Scene();
  const a = await fighter('micky', -1);
  const b = await fighter('micky', 1);
  scene.add(a.model, b.model);
  scene.updateMatrixWorld();
  const renderer = { getRenderTarget() {}, setRenderTarget() {}, render() {} };
  const lights = new Lighting(scene, new PerspectiveCamera(), 3, renderer, 'low');
  const original = a.j.Body.material.onBeforeCompile;
  lights.update([a, b]);
  const u = shaderOf(a.j.Body);
  assert.equal(u.rivalHead.value.w, 0);
  assert.equal(u.petCast.value, false);
  lights.setQuality('max');
  lights.update([a, b]);
  assert.ok(u.rivalHead.value.x > 0 && u.rivalHead.value.w > 0);
  assert.equal(u.petCast.value, true);
  // The player may change the setting twice while the world is paused.
  lights.setQuality('low');
  lights.setQuality('max');
  lights.update([b, a]);
  assert.ok(lights.mask.casters.has(a.j.Body));
  assert.equal(u.rivalHead, shaderOf(a.j.Body).rivalHead);
  assert.ok(u.rivalHead.value.x > 0);
  lights.dispose();
  assert.equal(a.j.Body.material.onBeforeCompile, original);
});

test('changing quality mid-scatter keeps the rival shadow and reflected light dissolved', async () => {
  const scene = new Scene();
  const rigs = [await fighter('harambe', -1), await fighter('micky', 1)];
  scene.add(...rigs.map(rig => rig.model));
  scene.updateMatrixWorld();
  const renderer = { getRenderTarget() {}, setRenderTarget() {}, render() {} };
  const lights = new Lighting(scene, new PerspectiveCamera(), 4, renderer, 'max');
  lights.update(rigs);
  const { rivalHead } = shaderOf(rigs[0].j.Body);
  const full = rivalHead.value.w;
  const shadow = lights.shadows[1];
  const scatter = new Scatter(scene, rigs, 'max', lights);
  const players = [{}, { hitAgo: .35, stun: .43 }];
  scatter.start(1);

  // The effect runs before Lighting.update. A replacement mesh would miss
  // the first scale adjustment after resuming and relight the absent rival.
  for (const quality of ['max', 'medium', 'low', 'max']) {
    const version = shadow.material.version;
    const changesShader = (quality === 'low') !== (lights.quality === 'low');
    lights.setQuality(quality);
    scatter.update(0, players);
    lights.update(rigs);
    assert.equal(lights.shadows[1].scale.x, 0);
    assert.ok(lights.shadows[1] === shadow);
    assert.equal(rivalHead.value.w, 0);
    assert.equal(shadow.material.uniforms.fallback.value, quality === 'max' ? 0 : 1);
    assert.equal(shadow.material.defines.BODY_ONLY, quality === 'low' ? 1 : undefined);
    assert.equal(shadow.material.version > version, changesShader);
  }
  scatter.reset();
  lights.update(rigs);
  assert.equal(shadow.scale.x, 1);
  assert.ok(full > 0 && rivalHead.value.w === full);
  scatter.dispose();
  lights.dispose();
});
