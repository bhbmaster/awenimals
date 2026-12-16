// Rumi holds this plush by one ear. All patches, stitches and button eyes
// share one lit surface and a single draw call, even in a mirror match.
import * as T from 'three';
import { mergeGeometries, interleaveAttributes } from 'three/addons/utils/BufferGeometryUtils.js';

const { sin, cos, min, max, PI } = Math;
const TAU = PI * 2, MINT = 0x31f1cc, CORAL = 0xff475d, CREAM = 0xffdf93;
const unit = (x) => min(1, max(0, x));
const smooth = (x) => T.MathUtils.smoothstep(x, 0, 1);

function teddy() {
  const patches = [];
  function patch(x, y, z, w, h, depth, hex, roll = 0, n = 10) {
    const g = new T.SphereGeometry(1, n, Math.ceil(n * 0.65));
    const count = g.attributes.position.count;
    const colors = new Float32Array(count * 3);
    const tone = new T.Color(hex);
    // A short mottled pile on the larger pieces, smooth thread and eyes.
    for (let i = 0; i < count; i++) {
      const v = g.attributes.position;
      const shade = n <= 10 ? 1 : 0.96 + 0.095 * v.getY(i) + 0.065 * sin(i * 2.31);
      tone.toArray(colors, 3 * i);
      for (let k = 0; k < 3; k++) colors[3 * i + k] *= shade;
    }
    g.deleteAttribute('uv');
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    patches.push(g.scale(w, h, depth).rotateZ(roll).translate(x, y, z));
  }
  const toffee = 0xb46c3b, caramel = 0xdb9355, plush = 0xffcf93, thread = 0x6e3826, button = 0x24121a;
  patch(0, -0.123, 0, 0.151, 0.185, 0.122, toffee, 0, 18);
  patch(0, -0.137, 0.088, 0.106, 0.124, 0.053, plush, 0, 14);
  for (const s of [-1, 1]) {
    // Round arms, ears and dangling legs with embroidered paw pads.
    patch(0.161 * s, -0.071, 0, 0.067, 0.119, 0.074, toffee, 1.12 * s, 14);
    patch(0.113 * s, -0.254, 0.026, 0.091, 0.106, 0.105, caramel, 0.45 * s, 12);
    patch(0.113 * s, -0.261, 0.112, 0.058, 0.063, 0.023, plush);
    patch(0.149 * s, 0.274, -0.012, 0.086, 0.089, 0.064, toffee, 0, 14);
    patch(0.149 * s, 0.274, 0.038, 0.052, 0.052, 0.021, 0xffb580);
  }
  patch(0, 0.144, 0, 0.204, 0.178, 0.149, caramel, 0, 24);
  patch(0, 0.092, 0.119, 0.106, 0.069, 0.055, plush, 0, 16);
  patch(0, 0.121, 0.173, 0.039, 0.027, 0.017, button);
  for (const s of [-1, 1]) {
    patch(s * 0.086, 0.171, 0.132, 0.026, 0.03, 0.018, button);
    patch(s * 0.086 - 0.006, 0.182, 0.149, 0.007, 0.008, 0.003, 0xffffff);
    patch(s * 0.013, 0.084, 0.174, 0.018, 0.005, 0.004, thread, 0.46 * s, 6);
    patch(s * 0.057, -0.024, 0.114, 0.069, 0.044, 0.032, 0x0cc0c3, s * 0.27);
  }
  patch(0, -0.024, 0.146, 0.033, 0.035, 0.024, 0x007380);
  // Contrasting blanket stitches follow the curvature of the belly and brow.
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * 0.34;
    patch(0, -0.151 + 0.123 * sin(a), 0.09 + 0.052 * cos(a), 0.022, 0.005, 0.006, thread, 0.28, 6);
    patch(0, 0.144 + 0.178 * sin(0.79 + a * 0.79), 0.149 * cos(0.79 + a * 0.79),
      0.015, 0.004, 0.004, thread, -0.34, 6);
  }
  const g = mergeGeometries(patches).toNonIndexed();
  const attrs = ['position', 'normal', 'color'];
  const interleaved = interleaveAttributes(attrs.map((name) => g.getAttribute(name)));
  attrs.forEach((name, i) => g.setAttribute(name, interleaved[i]));
  g.setDrawRange(0, g.attributes.position.count);
  // Pin the left ear to local zero. Mirroring switches which ear is held.
  g.translate(0.15, -0.292, 0.011);
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.87 });
  const bear = new T.InstancedMesh(g, mat, 2);
  bear.name = 'Rumi teddy';
  bear.frustumCulled = false;
  bear.count = 0;
  return bear;
}

const pose = new T.Object3D();
const otherEar = new T.Matrix4().makeTranslation(-0.3, 0, 0);
function tug(fx, p, rig) {
  const { dir: d, move: m } = p;
  const t = m.age - m.start;
  const a = smooth(m.age / 0.075) * smooth((m.dur - m.age) / 0.11);
  const pull = smooth((t + 0.025) / 0.15);
  // The free end lags behind the yank, then swings back under gravity.
  const swing = 0.19 + 0.72 * sin(PI * pull) + 0.22 * sin(t * 22) * (1 - pull * 0.56);
  if (!fx.plush) {
    fx.plush = teddy();
    fx.ink.mesh.parent.add(fx.plush);
  }
  const jaw = rig?.j?.jaw;
  if (jaw) pose.position.set(0, -0.025, 0.014).applyMatrix4(jaw.matrixWorld);
  else pose.position.set(p.x + d * (0.79 - 0.22 * pull), p.y + 1.11, 0.35);
  pose.rotation.set(0.11, d * (0.19 * cos(t * 21) - 0.25), d * swing, 'YXZ');
  const scale = a * min(1.03, max(0.52, (pose.position.y - 0.025) / 0.66));
  pose.scale.setScalar(scale);
  pose.updateMatrix();
  if (d < 0) pose.matrix.multiply(otherEar);
  const bear = fx.plush;
  bear.setMatrixAt(bear.count++, pose.matrix);
  bear.instanceMatrix.needsUpdate = bear.visible = true;
  const { x, y, z } = pose.position;
  for (let i = 0; i < 2; i++) {
    const r = 0.74 + 0.086 * i;
    fx.arc(x, y, z, r * d, r, 0.08, -1.42 + swing, 1.07, 0.037 - 0.015 * i, i ? CREAM : MINT, 0.87 * a);
  }
  fx.spray(x + d * 0.53, y - 0.38, -d, t / 0.32, 1.18, 0.39, CREAM, 7);
}

// Two pounces leave alternating paw prints in the dust, one per impact.
function wrestle(fx, p) {
  const { dir: d, move: m } = p;
  for (let i = 0; i < 2; i++) {
    const t = m.age - m.start - i * 0.23;
    const v = unit((t + 0.115) / 0.38), a = sin(PI * v);
    if (v <= 0 || v >= 1) continue;
    const tint = i ? MINT : CORAL;
    const x = p.x + d * (0.55 + 0.74 * v), y = p.y + 0.42 + 0.52 * i + 0.52 * sin(v * 2.4);
    fx.wake(p, p.y + 0.26, 1.16, i ? -0.19 : 0.38, tint, a);
    fx.arc(p.x + 0.14 * d, p.y + 0.58, 0.11, d * 1.07, 0.64, 0.42,
      i ? 2.2 - 2.8 * v : -2.2 + 2.8 * v, i ? -1.72 : 1.72, 0.072, tint, a);
    fx.spray(p.x + d, p.y + 0.13, -d, v, 1.71, 0.83, CREAM, 14);
    fx.disc(x, y, 0.42, 0.37, tint, a);
    const r = 0.095 * a;
    fx.disc(x, y, 0.44, r, tint, a, false);
    for (let j = 0; j < 4; j++) {
      const h = (j - 1.5) * 0.69 - d * 0.35;
      fx.disc(x - sin(h) * r * 1.73, y + cos(h) * r * 1.73, 0.45, r * 0.46, tint, a, false);
    }
  }
}

function heart(fx, x, y, r, alpha, tint) {
  const center = [x, y, 0.44];
  let prev;
  for (let i = 0; i <= 24; i++) {
    const h = TAU * i / 24;
    const dy = (13 * cos(h) - 5 * cos(2 * h) - 2 * cos(3 * h) - cos(4 * h) + 2.5) / 16;
    const pt = [x + r * sin(h) ** 3, y + r * dy, 0.44];
    if (prev) fx.ink.tri(center, prev, pt, tint, alpha);
    prev = pt;
  }
  fx.disc(x, y, 0.45, r * 1.64, tint, 0.47 * alpha);
  fx.glint(x - r * 0.52, y + r * 0.45, 0.46, r * 0.31, 0xffffff, alpha);
}

function hug(fx, p, other) {
  const { dir: d, move: m } = p;
  const progress = unit(m.age / m.dur), a = sin(PI * progress);
  const x = p.x + d * min(0.81, Math.abs(other.x - p.x) * 0.55);
  // Ribbons curve around both pets, hugging at chest height as he rises.
  for (const side of [-1, 1]) {
    fx.ribbon((q) => {
      const h = d * (q * 3.76 + progress * 4.9);
      return [x + side * 0.96 * cos(h), p.y + 0.21 + q * 0.59 + 0.38 * a,
        side * 0.55 * sin(h)];
    }, 0.059, side > 0 ? CORAL : 0xffafbd, 0.84 * a);
  }
  for (let i = 0; i < 5; i++) {
    const v = unit((progress - i * 0.11) / 0.56);
    if (v <= 0 || v >= 1) continue;
    const u = sin(PI * v);
    const dx = (i === 0 ? 0 : i % 2 ? -1 : 1) * (0.29 + 0.54 * v);
    heart(fx, x + dx + 0.1 * sin(TAU * v + i), p.y + 1.14 + v * 1.27,
      (i ? 0.13 : 0.2) * u, min(1, 2 * u), i % 2 ? 0xff7aaa : CORAL);
  }
}

export function drawRumi(fx, p, other, rig) {
  if (p.move.name === 'tug') return tug(fx, p, rig);
  if (p.move.name === 'dexter') return wrestle(fx, p);
  hug(fx, p, other);
}

// A double-lobed baked treat with a toasted rim and three pressed dimples.
export function drawBiscuit(fx, shot) {
  const { x, y, age, dir } = shot;
  const h = 0.28 - age * dir * 9, c = cos(h), s = sin(h);
  const at = (u, v, z) => [x + u * c - v * s, y + u * s + v * c, z];
  function crust(r, z, tint) {
    const a = at(-0.21, -r, z), b = at(0.21, -r, z), l = at(-0.21, r, z), k = at(0.21, r, z);
    fx.ink.tri(a, b, l, tint, 1);
    fx.ink.tri(l, b, k, tint, 1);
    for (const sign of [-1, 1]) for (const side of [-1, 1]) {
      fx.disc(...at(sign * 0.21, side * 0.068, z), r + 0.012, tint, 1, false);
    }
  }
  crust(0.098, 0.26, 0x93401c);
  crust(0.074, 0.27, 0xffb958);
  for (let i = -1; i <= 1; i++) {
    fx.disc(...at(0.095 * i, -0.009, 0.28), 0.021, 0xffe5a0, 1, false);
    fx.disc(...at(0.095 * i, 0, 0.29), 0.019, 0xb85f2d, 1, false);
  }
  fx.glint(...at(0.22, 0.108, 0.31), 0.059, CREAM, 1);
}
