import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { PI, sin, cos, exp, abs, max } = Math;
const { smoothstep, clamp } = T.MathUtils;
const TAU = 2 * PI;

// The flat middle carries both pets. Only the fabric between their feet
// and the outboard springs stretches when the landing compresses the bed.
function flex(x) {
  return 1 - 0.8 * smoothstep(abs(x), 1.58, 2.1);
}

function bed() {
  const n = 96, pos = [], colors = [], indices = [];
  const tint = new T.Color();
  const navy = 0x142342, gold = 0xffbb12, aqua = 0x08cddf;
  // A single cross section from the center of the mat over its piping
  // and the rolled, alternating safety pads to the underside of the rim.
  function ring(radius, y, color, alternate = color) {
    const start = pos.length / 3;
    for (let i = 0; i < n; i++) {
      const a = TAU * i / n;
      pos.push(2.24 * radius * cos(a), 0.34 + y, 0.91 * radius * sin(a));
      tint.set((i + 4) % 16 < 8 ? color : alternate).toArray(colors, colors.length);
      if (start) {
        const k = start + i, j = start + (i + 1) % n;
        indices.push(k - n, j - n, k, k, j - n, j);
      }
    }
  }
  ring(0, 0, navy);
  for (let i = 1; i <= 8; i++) ring(i * 0.1, 0, 0x233956);
  ring(0.805, 0, aqua);
  ring(0.82, 0, aqua);
  ring(0.825, 0, navy);
  ring(0.865, 0, navy);
  ring(0.882, 0.018, 0x52647c);
  ring(0.9, 0.035, 0x00a2ba, 0xff7621);
  ring(0.92, 0.041, 0x75fdf8, 0xffeb79);
  ring(0.974, 0.034, aqua, gold);
  ring(0.995, 0.016, aqua, gold);
  ring(1, -0.025, 0x008eae, 0xff7025);
  ring(0.995, -0.048, 0x08427c, 0xda3348);
  ring(0.99, -0.05, navy);
  ring(0.968, -0.068, navy);
  ring(0.91, -0.068, navy);

  const geo = new T.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const vertices = new T.Float32BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position', vertices);
  const weights = Float32Array.from({ length: vertices.count }, (_, i) => flex(vertices.getX(i)));
  const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.53 }));
  let last;
  function bend(delta) {
    if (delta === last) return;
    for (let i = 0; i < weights.length; i++)
      vertices.setY(i, pos[3 * i + 1] + weights[i] * delta);
    vertices.needsUpdate = true;
    geo.computeVertexNormals();
    last = delta;
  }
  bend(0);
  return { mesh, bend };
}

// Rubber feet, polished pistons and bright exposed coils at the four corners.
function supports() {
  const bits = [];
  function paint(g, color) {
    const data = new Float32Array(g.attributes.position.count * 3);
    const tint = new T.Color(color);
    for (let i = 0; i < data.length; i += 3) tint.toArray(data, i);
    g.setAttribute('color', new T.BufferAttribute(data, 3));
    bits.push(g);
  }
  const coil = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    coil.push(new T.Vector3(0.091 * cos(TAU * 3 * t), 0.06 + 0.175 * t, 0.091 * sin(TAU * 3 * t)));
  }
  const path = new T.CatmullRomCurve3(coil);
  for (const x of [-2.03, 2.03]) {
    for (const z of [-0.32, 0.32]) {
      paint(new T.CylinderGeometry(0.12, 0.145, 0.052, 16).translate(x, 0.026, z), 0x142342);
      paint(new T.CylinderGeometry(0.05, 0.05, 0.22, 12).translate(x, 0.15, z), 0x8aacc9);
      paint(new T.TubeGeometry(path, 40, 0.019, 6).translate(x, 0, z), 0xffb612);
      paint(new T.CylinderGeometry(0.129, 0.115, 0.05, 16).translate(x, 0.259, z), 0x314564);
    }
  }
  return new T.Mesh(mergeGeometries(bits), new T.MeshStandardMaterial({
    vertexColors: true, roughness: 0.37, metalness: 0.16,
  }));
}

function sparkles() {
  const star = new T.Shape();
  star.moveTo(0, 1);
  for (let i = 1; i < 8; i++) {
    const r = i % 2 ? 0.3 : 1;
    star.lineTo(r * sin(i * PI / 4), r * cos(i * PI / 4));
  }
  star.closePath();
  const mesh = new T.InstancedMesh(new T.ShapeGeometry(star),
    new T.MeshBasicMaterial({ toneMapped: false }), 24);
  mesh.frustumCulled = false;
  const pose = new T.Object3D(), color = new T.Color();
  const tones = [0xffdf33, 0x5fffff, 0xff7264, 0xfff6cc];
  for (let i = 0; i < mesh.count; i++) mesh.setColorAt(i, color.set(tones[i % 4]));
  function launch(t, big) {
    mesh.visible = t > 0 && t < 1;
    if (!mesh.visible) return;
    mesh.count = big ? 24 : 12;
    for (let i = 0; i < mesh.count; i++) {
      const side = i % 2 ? 1 : -1;
      const a = i * 2.4, speed = 0.65 + 0.35 * sin(i * 8.2);
      const size = (big ? 0.113 : 0.085) * (0.55 + 0.45 * speed) * sin(PI * t);
      pose.position.set(side * 1.08 + cos(a) * (0.4 + t * 1.32),
        0.39 + speed * t * ((big ? 5.4 : 2.7) - 1.85 * t), 0.57 * sin(a));
      pose.rotation.z = a + side * t * 2.3;
      pose.scale.set(size * 0.72, size, 1);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  return { mesh, launch };
}

export function createProp() {
  const group = new T.Group(), deck = bed(), legs = supports(), stars = sparkles();
  group.add(legs, deck.mesh, stars.mesh);
  function update(u) {
    const rise = smoothstep(u, 0.05, 0.28) * (1 - smoothstep(u, 0.89, 0.995));
    group.visible = rise > 0;
    if (!group.visible) return;
    group.scale.y = rise;
    const big = u >= 0.65;
    const start = big ? 0.65 : 0.28, release = big ? 0.75 : 0.41;
    const t = max(0, u - release);
    const squeeze = sin(PI * clamp((u - start) / (release - start), 0, 1));
    // The mat keeps vibrating once the feet have left it. Dampen it
    // before the next contact so both pets land exactly on the surface.
    const rebound = (big ? 0.18 : 0.11) * exp(-21 * t) * sin(96 * t) * (1 - smoothstep(t, 0.16, 0.23));
    const delta = rebound - 0.23 * squeeze;
    deck.bend(delta);
    legs.scale.y = 1 + delta * flex(2.03) / 0.272;
    stars.launch(t / (big ? 0.18 : 0.145), big);
  }
  return { group, update };
}
