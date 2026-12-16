// The handle pivots on the ribbon while the golden skirt flexes against the floor.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { cos, sin, PI } = Math;
const tau = 2 * PI;
const smooth = (a, b, v) => T.MathUtils.smoothstep(v, a, b);
const gold = 0xffb327, coral = 0xec2942, teal = 0x039796, ink = 0x35151b;

function broom() {
  const parts = [];
  const surface = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.58 });
  function add(g, color, x, y, z) {
    const n = g.attributes.position.count;
    const rgb = new Float32Array(3 * n), c = new T.Color(color);
    for (let i = 0; i < n; i++) c.toArray(rgb, i * 3);
    g.setAttribute('color', new T.BufferAttribute(rgb, 3));
    parts.push(g.translate(x, y, z));
  }
  function oval(x, y, z, rx, ry, rz, color, a = 0) {
    add(new T.SphereGeometry(1, 12, 8).scale(rx, ry, rz).rotateZ(a), color, x, y, z);
  }
  function finish() {
    const mesh = new T.Mesh(mergeGeometries(parts), surface);
    parts.length = 0;
    return mesh;
  }

  // Flared bundles of straw. The individual locks have different lengths
  // and a second, finer layer catches the key light on the front.
  add(new T.CylinderGeometry(0.154, 0.512, 0.955, 20).scale(1, 1, 0.4), 0xca7018, 0, 0.52, 0);
  const amber = [0xffc23a, 0xffda67, 0xf39812, 0xffb324, 0xffce44];
  for (let i = 0; i < 44; i++) {
    const fine = i >= 21;
    const k = fine ? (i - 32) / 11 : (i - 10) / 10;
    const g = new T.CylinderGeometry(fine ? 0.005 : 0.023, fine ? 0.009 : 0.029, 1, 7, 5);
    const pos = g.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      const v = 0.5 - pos.getY(j);
      const x = k * (0.127 + 0.19 * v + 0.204 * v * v) + 0.007 * v * sin(i + 5 * v);
      const y = 1 - v * (0.987 + 0.012 * sin(7 * i));
      const z = (0.132 + 0.091 * v + 0.03 * sin(PI * v)) * (1 - 0.47 * k * k);
      pos.setXYZ(j, x + pos.getX(j), y, z + pos.getZ(j) + (fine ? 0.027 : 0));
    }
    g.computeVertexNormals();
    add(g, fine ? 0xffe885 : amber[i % amber.length], 0, 0, 0);
  }
  // A soft smile and little glass catchlights.
  for (const s of [-1, 1]) {
    oval(s * 0.143, 0.55, 0.226, 0.045, 0.063, 0.03, ink);
    oval(s * 0.143 - 0.01, 0.574, 0.253, 0.015, 0.017, 0.01, 0xffffff);
    oval(s * 0.202, 0.466, 0.221, 0.054, 0.024, 0.016, 0xff6871);
  }
  add(new T.TorusGeometry(0.059, 0.012, 7, 12, 2.55).rotateZ(PI * 1.5 - 1.275), ink, 0, 0.52, 0.249);
  const skirt = finish();

  // Varnished shaft with contrasting wood grain, a wrapped grip and hanging eye.
  add(new T.CylinderGeometry(0.059, 0.069, 2.12, 18), 0x9c4520, 0, 1.06, 0);
  for (let i = 0; i < 8; i++) {
    const a = i * tau / 8;
    oval(0.063 * sin(a), 0.9, 0.063 * cos(a), 0.007, 0.76 - i * 0.029, 0.007, i % 2 ? 0xca6b29 : 0x713316);
  }
  for (let i = 0; i < 10; i++)
    add(new T.CylinderGeometry(0.072, 0.075, 0.052, 14).rotateZ(0.13), i % 2 ? teal : 0x0cb5a4, 0, 1.63 + i * 0.05, 0);
  for (const y of [0.18, 1.6, 2.105]) oval(0, y, 0, 0.087, 0.046, 0.087, gold);
  add(new T.TorusGeometry(0.081, 0.025, 8, 18), gold, 0, 2.208, 0);
  const handle = finish();

  // Gilt-edged binding and a double bow pinned with a paw-print brooch.
  add(new T.CylinderGeometry(0.155, 0.218, 0.235, 20), coral, 0, -0.087, 0);
  for (const [y, r] of [[0.024, 0.154], [-0.2, 0.216]])
    add(new T.TorusGeometry(r, 0.018, 8, 20).rotateX(PI / 2), gold, 0, y, 0);
  for (const s of [-1, 1]) {
    oval(s * 0.186, -0.03, 0.184, 0.175, 0.105, 0.057, coral, s * 0.38);
    oval(s * 0.236, -0.018, 0.227, 0.091, 0.048, 0.023, 0x9d102e, s * 0.38);
    oval(s * 0.203, -0.172, 0.177, 0.164, 0.048, 0.031, 0xfb4053, -s * 0.52);
    oval(s * 0.043, -0.062, 0.307, 0.014, 0.021, 0.01, ink, -s * 0.3);
  }
  oval(0, -0.088, 0.247, 0.104, 0.104, 0.048, gold);
  oval(0, -0.088, 0.281, 0.084, 0.084, 0.021, 0xffeb86);
  oval(0, -0.112, 0.306, 0.043, 0.028, 0.011, ink);
  oval(0, -0.047, 0.309, 0.015, 0.021, 0.009, ink);
  return { skirt, handle, bow: finish() };
}

export function createProp() {
  const group = new T.Group();
  const { skirt, handle, bow } = broom();
  skirt.matrixAutoUpdate = false;
  const halo = new T.CircleGeometry(1, 24).rotateX(-PI / 2);
  // Fade the contact shadow from the hub to the rim, without a texture.
  const rgba = new T.BufferAttribute(new Float32Array(4 * halo.attributes.position.count).fill(1), 4);
  for (let i = 1; i < rgba.count; i++) rgba.setW(i, 0);
  halo.setAttribute('color', rgba);
  const shade = new T.Mesh(halo, new T.MeshBasicMaterial({
    color: 0x241022, transparent: true, vertexColors: true, depthWrite: false,
  }));
  // A single batch of four-point glints fans out from the sweeping edge.
  const shape = new T.Shape();
  for (let i = 0; i < 8; i++) {
    const a = i * PI / 4, r = i % 2 ? 0.26 : 1;
    const x = 0.76 * r * cos(a), y = r * sin(a);
    if (i) shape.lineTo(x, y);
    else shape.moveTo(x, y);
  }
  const stars = new T.InstancedMesh(new T.ShapeGeometry(shape), new T.MeshBasicMaterial(), 32);
  stars.frustumCulled = false;
  const pose = new T.Object3D();
  const colors = [0xffe35a, 0x78ffe8, 0xfffcdb, 0xff8c98];
  for (let i = 0; i < stars.count; i++) stars.setColorAt(i, new T.Color(colors[i % 4]));
  group.add(skirt, handle, bow, shade, stars);

  function update(u, actors, halfWidth) {
    const drop = Math.max(0, 1 - u / 0.3);
    const progress = T.MathUtils.clamp((u - 0.3) / 0.59, 0, 1);
    // Keep the rightmost tips at the actor push boundary, even while bending.
    const x = -2.7 + (halfWidth + 5.35) * progress ** 1.5;
    const y = 5.8 * drop * (2 - drop);
    const squash = sin(PI * T.MathUtils.clamp((u - 0.3) / 0.077, 0, 1));
    const swing = smooth(0.29, 0.49, u);
    const bend = -0.11 - 0.14 * swing + 0.048 * sin(u * 34);
    const h = 1 - 0.155 * squash + 0.027 * sin(u * 34) * swing;
    skirt.matrix.set(1, bend, 0, x, 0, h, 0, y, 0, 0, 1, 0, 0, 0, 0, 1);
    skirt.matrixWorldNeedsUpdate = true;
    handle.position.set(x + bend, y + h, 0);
    handle.rotation.z = 0.102 - 0.37 * drop + 0.29 * swing + 0.069 * sin(u * 34 - 1.3);
    bow.position.copy(handle.position);
    bow.rotation.z = 0.085 * sin(u * 32) + 0.19 * squash;
    shade.position.set(x, 0.009, 0);
    shade.scale.set(0.88 + 0.07 * y, 1, 0.44 + 0.1 * y);
    shade.material.opacity = 0.66 * (1 - smooth(0, 2.5, y));

    const active = smooth(0.292, 0.37, u) * (1 - smooth(0.85, 0.99, u));
    for (let i = 0; i < stars.count; i++) {
      const v = (u * 5.7 + 0.618 * i) % 1;
      const arc = sin(PI * v);
      const drift = 0.61 + 0.5 * cos(i * 14.1);
      pose.position.set(x - 0.46 + 0.92 * sin(7.3 * i) - v * (drift + 2 * progress) - 0.35 * arc,
        0.051 + arc * drift * (0.41 + 0.65 * swing), 0.35 + 0.21 * cos(i));
      pose.rotation.z = v * 2.7 + i;
      pose.scale.setScalar(arc * active * (0.056 + 0.031 * cos(i * 4)));
      pose.updateMatrix();
      stars.setMatrixAt(i, pose.matrix);
    }
    stars.instanceMatrix.needsUpdate = true;
  }
  return { group, update };
}
