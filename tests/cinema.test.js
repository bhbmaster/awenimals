import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { Focus } from '../src/focus.js';
import { stages } from '../src/arenas.js';

// Use real Three targets and scene traversal with a recording renderer.
// Shader output is checked separately on a live WebGL canvas.
function fixture(quality = 'max', rt = false) {
  const scene = new T.Scene(), arena = new T.Group(), pet = new T.Mesh();
  arena.name = stages[0].name;
  scene.background = new T.Color(0xdef7ff);
  scene.add(arena, pet);
  const camera = new T.PerspectiveCamera(32, 16 / 9, .06, 91);
  camera.position.z = 5;
  camera.updateMatrixWorld();
  const draws = [];
  const renderer = {
    autoClear: false, target: null,
    getRenderTarget() { return this.target; },
    setRenderTarget(t) { this.target = t; },
    getDrawingBufferSize(v) { return v.set(1920, 1080); },
    render(object) { draws.push({ object, target: this.target, pet: pet.visible, arena: arena.visible }); },
  };
  return { renderer, draws, scene, arena, pet, camera, focus: new Focus(renderer, scene, camera, quality, rt) };
}

test('Low with rays disabled stays a single draw, and toggling keeps the preset', () => {
  const { focus, draws } = fixture('low');
  focus.render();
  assert.equal(draws.length, 1);
  assert.equal(draws[0].target, null);
  assert.equal(focus.cinema, null);
  focus.setRayTracing(true);
  const pass = focus.cinema;
  focus.render();
  assert.equal(pass.glow, undefined);
  assert.equal(pass.uniforms.backZ.value, pass.frame.depthTexture);
  assert.deepEqual(draws.slice(1).map(d => d.target), [pass.frame, pass.trace.target, null]);
  focus.setRayTracing(true);
  assert.equal(focus.cinema, pass);
  focus.setRayTracing(false);
  assert.equal(focus.cinema, null);
  assert.equal(focus.quality, 'low');
  focus.dispose();
});

test('cinematic grade keeps the fighter sharp, composes both depths and feeds the collapse texture', () => {
  const { focus, draws, camera, renderer } = fixture('max', true);
  const output = new T.WebGLRenderTarget(1920, 1080);
  focus.render(.9, output);
  const pass = focus.cinema;
  assert.deepEqual(draws.map(d => d.target), [focus.target, pass.frame, pass.frame,
    pass.bright.target, pass.glow.target, pass.trace.target, output]);
  assert.ok(draws[0].arena && !draws[0].pet);
  assert.ok(!draws[2].arena && draws[2].pet);
  assert.equal(pass.uniforms.frontZ.value, pass.frame.depthTexture);
  assert.equal(pass.uniforms.backZ.value, focus.target.depthTexture);
  assert.equal(pass.uniforms.viewScale.value.x, 1 / camera.projectionMatrix.elements[0]);
  camera.aspect = 1;
  camera.updateProjectionMatrix();
  focus.render(0);
  assert.equal(pass.uniforms.viewScale.value.x, 1 / camera.projectionMatrix.elements[0]);
  assert.equal(pass.uniforms.backZ.value, pass.frame.depthTexture);
  assert.equal(renderer.autoClear, false);
  assert.equal(renderer.target, null);
  focus.dispose();
  output.dispose();
});

test('profiles bound tracing and glow work at 4K and release their resources after switches', () => {
  const { focus } = fixture('max', true);
  let cost = Infinity;
  for (const quality of ['max', 'medium', 'low']) {
    focus.setQuality(quality);
    assert.equal(focus.rayTracing, true);
    const c = focus.cinema;
    c.resize(3840, 2160);
    assert.equal(c.frame.samples, 0);
    assert.equal(c.frame.width, 3840);
    if (c.glow) assert.ok(c.glow.target.width <= 480);
    const { width, height } = c.trace.target;
    const { RAYS, STEPS } = c.trace.mesh.material.defines;
    assert.ok(width <= 640 && height <= 360);
    assert.ok(width * height * RAYS * STEPS < cost);
    cost = width * height * RAYS * STEPS;
    const owned = [c.frame, c.geometry, ...c.passes.flatMap(p => [p.mesh.material, p.target]).filter(Boolean)];
    const disposed = new Set();
    for (const object of owned) object.addEventListener('dispose', () => disposed.add(object));
    c.resize(3840, 2160);
    assert.equal(disposed.size, 0);
    focus.setRayTracing(false);
    assert.equal(disposed.size, owned.length);
    assert.ok(!focus.cinema?.trace && !focus.cinema?.frame.depthTexture);
    focus.setRayTracing(true);
  }
  focus.dispose();
});

test('a failed light pass restores the target and lets a later frame render normally', () => {
  const { focus, scene, renderer, pet, arena } = fixture('medium', true);
  const draw = renderer.render, background = scene.background;
  renderer.render = function (object) {
    if (object === focus.cinema.trace.mesh) throw Error('interrupted');
    draw.call(this, object);
  };
  assert.throws(() => focus.render(), /interrupted/);
  assert.equal(renderer.target, null);
  assert.equal(renderer.autoClear, false);
  assert.ok(pet.visible && arena.visible);
  assert.equal(scene.background, background);
  renderer.render = draw;
  focus.render();
  focus.dispose();
});
