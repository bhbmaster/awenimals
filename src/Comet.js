import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { PI, cos, sin, sqrt, exp } = Math;
const tau = 2 * PI;
const color = (hex) => new T.Color(hex);

// One lit surface for the knuckle, sesame seeds and glossy roast. The skin
// tapers into the bone, with three curved sear marks across its widest part.
function drumstick() {
  const parts = [];
  function oval(x, y, z, w, h, depth, hex, angle = 0, n = 16) {
    const g = new T.SphereGeometry(1, n, Math.ceil(n * 0.75));
    g.scale(w, h, depth).rotateZ(angle).translate(x, y, z);
    const a = new Float32Array(g.attributes.position.count * 3);
    const tint = color(hex);
    for (let i = 0; i < a.length; i += 3) tint.toArray(a, i);
    g.setAttribute('color', new T.BufferAttribute(a, 3));
    parts.push(g);
  }
  oval(-0.445, 0, 0, 0.29, 0.083, 0.082, 0xffe9bc);
  for (const s of [-1, 1]) oval(-0.666, s * 0.082, 0, 0.119, 0.115, 0.108, 0xfff5d4, s * -0.42);

  const skin = new T.SphereGeometry(1, 80, 66).rotateZ(PI / 2);
  const v = skin.attributes.position;
  const tints = new Float32Array(v.count * 3);
  const caramel = color(0xab3609), honey = color(0xff9b26), roast = color(0x7a1b07);
  const radius = (u) => 0.355 * sqrt(Math.max(0, 1 - u * u)) * (1 + 0.41 * u);
  for (let i = 0; i < v.count; i++) {
    const u = v.getX(i), x = 0.132 + u * 0.554;
    const y = v.getY(i) * (1 + 0.41 * u), z = v.getZ(i) * (1 + 0.41 * u);
    const fleck = sin(x * 101 + y * 3) * cos(z * 113 - y * 81);
    let mark = 0;
    for (const center of [0.095, 0.268, 0.441]) {
      const dx = x - center + 0.115 * y - 0.08 * y * y;
      mark += exp(-((dx / 0.032) ** 2) - ((y - 0.34) / 0.57) ** 4);
    }
    const r = 0.355 + fleck * 0.004 - mark * 0.014;
    v.setXYZ(i, x, y * r, z * r);
    const shade = 0.47 + y * 0.29 + 0.16 * fleck + 0.08 * cos(17 * x - 6 * y);
    caramel.clone().lerp(honey, shade).lerp(roast, mark).toArray(tints, i * 3);
  }
  skin.setAttribute('color', new T.BufferAttribute(tints, 3));
  skin.computeVertexNormals();
  parts.push(skin);
  for (let i = 0; i < 23; i++) {
    const u = -0.76 + ((i * 0.611) % 1) * 1.5;
    const h = 1.26 * sin(1.83 * i);
    const r = radius(u);
    oval(0.132 + u * 0.554, r * sin(h), r * cos(h), 0.023, 0.009, 0.01, 0xffcf78, i * 3.91, 7);
  }
  return new T.Mesh(mergeGeometries(parts), new T.MeshStandardMaterial({
    vertexColors: true, roughness: 0.35, emissive: 0x2a0c02,
  }));
}

// Each ribbon samples the earlier vertical position of the comet, so its
// wake follows the same path at any viewport width and playback speed.
const height = (u) => 2.62 + 0.105 * sin(u * 13 - 0.41);
// Linger while the pets notice dinner, then speed up just ahead of the
// lead pet's nose. The gaze and the trail follow the same arc.
export const foodPosition = (u, halfWidth) =>
  halfWidth * (-1.2 + 2.55 * u + 0.738 * T.MathUtils.smoothstep(u, 0.408, 0.692));
function wake() {
  const ribbons = [
    // length, vertical offset, radius, tint, alpha
    [2.78, 0, 0.65, 0xff4438, 0.6],
    [2.40, 0, 0.34, 0xff9420, 0.85],
    [2.94, 0.14, 0.089, 0xfff592, 0.94],
    [1.94, -0.12, 0.135, 0xfffaac, 0.95],
    [2.22, -0.34, 0.038, 0xff6190, 0.95],
    [1.81, 0.35, 0.034, 0xffce44, 0.92],
  ];
  const steps = 32, positions = [], rgba = [], index = [];
  for (const [, , , hex, alpha] of ribbons) {
    const c = color(hex);
    for (let i = 0; i <= steps; i++) {
      const a = alpha * (1 - (i / steps) ** 2) * T.MathUtils.smoothstep(i, 0, 6);
      for (let j = 0; j < 3; j++) {
        const k = positions.length / 3;
        positions.push(0, 0, 0);
        rgba.push(c.r, c.g, c.b, j === 1 ? a : 0);
        if (i && j) index.push(k - 4, k - 1, k, k - 4, k, k - 3);
      }
    }
  }
  const g = new T.BufferGeometry();
  const coords = new T.Float32BufferAttribute(positions, 3).setUsage(T.DynamicDrawUsage);
  g.setAttribute('position', coords);
  g.setAttribute('color', new T.Float32BufferAttribute(rgba, 4));
  g.setIndex(index);
  const mesh = new T.Mesh(g, new T.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
  }));
  mesh.frustumCulled = false;
  function update(u, width) {
    let k = 0;
    for (const [length, offset, radius] of ribbons) {
      for (let i = 0; i <= steps; i++) {
        const v = i / steps, x = 0.41 - v * (length + 0.17 * sin(u * 22 + offset * 9));
        const y = height(u + x / width) - height(u) + offset * (1 - v * 0.48)
          + 0.083 * v * sin(7 * v - 25 * u + 13 * offset);
        const r = radius * (1 - v ** 1.48) * (0.89 + 0.11 * cos(17 * v - 33 * u));
        for (let j = -1; j <= 1; j++) coords.setXYZ(k++, x, y + j * r, -0.28);
      }
    }
    coords.needsUpdate = true;
  }
  return { mesh, update };
}

export function createProp() {
  const group = new T.Group(), snack = drumstick(), trail = wake();
  group.name = 'Roast comet';
  const star = new T.Shape();
  star.moveTo(0, 1);
  star.quadraticCurveTo(0.09, 0.11, 0.78, 0);
  star.quadraticCurveTo(0.09, -0.11, 0, -1);
  star.quadraticCurveTo(-0.09, -0.11, -0.78, 0);
  star.quadraticCurveTo(-0.09, 0.11, 0, 1);
  const stars = new T.InstancedMesh(new T.ShapeGeometry(star, 4),
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false }), 30);
  const pose = new T.Object3D();
  const shades = [color(0xfffbde), color(0xffbe24), color(0xff6848)];
  stars.frustumCulled = false;
  stars.renderOrder = 2;
  for (let i = 0; i < stars.count; i++) stars.setColorAt(i, shades[i % 3]);
  group.add(snack, trail.mesh, stars);

  function update(u, actors, halfWidth) {
    const x = foodPosition(u, halfWidth);
    const width = (x - foodPosition(u - 0.12, halfWidth)) / 0.12;
    group.position.set(x, height(u), -0.55);
    snack.rotation.set(0.14 * sin(23 * u), 0.16 * cos(12 * u), 0.36 + 0.17 * sin(16 * u));
    trail.update(u, width);
    const fade = 1 - T.MathUtils.smoothstep(u, 0.89, 1);
    stars.material.opacity = trail.mesh.material.opacity = fade;
    for (let i = 0; i < stars.count; i++) {
      const v = (u * (2.6 + 0.42 * sin(i)) + 0.618 * i) % 1;
      const x = 0.48 - v * (2.85 + 0.4 * cos(i * 7));
      const y = height(u + x / width) - height(u)
        + (i % 2 ? 1 : -1) * (0.27 + 0.31 * sin(i * 3.97) + 0.09 * sin(8 * v + i));
      const r = (0.059 + 0.04 * sin(i * 1.37)) * sin(PI * v);
      pose.position.set(x, y, -0.12 + 0.09 * sin(4.7 * i));
      pose.rotation.z = 0.38 * sin(i * 6.12 + v * 8);
      pose.scale.set(r, r * 1.22, 1);
      pose.updateMatrix();
      stars.setMatrixAt(i, pose.matrix);
    }
    stars.instanceMatrix.needsUpdate = true;
  }
  return { group, update };
}
