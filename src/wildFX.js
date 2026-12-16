import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { arsenal } from './arsenal.js';
import { shotHeight } from './combat.js';

const { PI, sin, cos, min, max, abs } = Math;
const tau = 2 * PI, cream = 0xfff2b7, apricot = 0xff9226, coral = 0xff526a;
const unit = (x) => max(0, min(1, x));

function pebbles(fx, x, y, d, q, span, height) {
  if (q <= 0 || q >= 1) return;
  for (let i = 0; i < 9; i++) {
    const t = unit(1.27 * q - (i % 4) * 0.088);
    const px = x + d * span * (0.58 + sin(4.2 * i) * 0.39) * t;
    const py = y + 4 * t * (1 - t) * height * (0.63 + 0.34 * cos(i * 8));
    const s = (0.061 + 0.031 * sin(7 * i)) * sin(PI * t);
    const h = i * 11 + 7 * q;
    fx.shard(px, py, 0.42, h, s * 2.4, s * 0.79, 0x8d5123, 1);
    fx.shard(px - s * 0.21, py + s * 0.19, 0.43, h, s * 1.7, s * 0.42, 0xffbc58, 1);
  }
}

function blanket(fx, p, other) {
  const { dir: d, move: m } = p;
  const t = unit(m.age / m.dur), a = sin(PI * t);
  const progress = unit(m.age / (m.start + 0.07));
  const dx = min(abs(other.x - p.x), 1.63);
  const x = p.x + d * dx * (0.25 + 0.75 * progress);
  const y = p.y + 0.63 + 0.85 * sin(PI * 0.61 * progress) - 1.02 * t ** 2;
  const point = (u, v) => [
    x + d * (u - 0.5) * 1.09 * min(1, a * 2) + sin(v * 4 + t * 7) * 0.06,
    y + 0.2 * sin(u * PI) - 0.56 * v + 0.033 * sin(12 * u + t * 16),
    0.45 + 0.17 * v + 0.08 * cos(14 * u - t * 8),
  ];
  for (let i = 0; i < 10; i++) {
    for (let j = 0; j < 6; j++) {
      const tl = point(i / 10, j / 6), tr = point((i + 1) / 10, j / 6);
      const bl = point(i / 10, (j + 1) / 6), br = point((i + 1) / 10, (j + 1) / 6);
      const tint = i === 0 || i === 9 || j === 5 ? cream : (i + j) % 2 ? apricot : 0xf85f13;
      fx.ink.tri(tl, tr, bl, tint, a);
      fx.ink.tri(tr, br, bl, tint, a);
    }
    fx.ribbon((v) => point((i + 0.5) / 10, 1 + v * 0.17), 0.023, cream, a, false, 3);
  }
}

function hearts(fx, x, y, q, a) {
  for (let i = -1; i <= 1; i++) {
    const px = x + i * (0.27 + q * 0.39), py = y + q * 1.45 - i * i * 0.29;
    const r = (i ? 0.091 : 0.144) * a;
    const c = i ? apricot : coral;
    for (const side of [-1, 1]) {
      fx.disc(px + side * r * 0.44, py, 0.61, r * 0.57, c, a, false);
    }
    fx.ink.tri([px - r, py, 0.61], [px + r, py, 0.61], [px, py - r * 1.26, 0.61], c, a);
    fx.glint(px - 0.48 * r, py + 0.16 * r, 0.62, 0.24 * r, cream, a);
  }
}

export function drawWildMove(fx, p, other) {
  const { x, y, dir: d, move: m } = p;
  const [main, accent, bright] = arsenal[p.id].colors;
  const progress = unit(m.age / m.dur), glow = sin(PI * progress);
  const elapsed = m.age - m.start;
  if (m.name === 'blanket') return blanket(fx, p, other);
  // Contact ripples and furrows repeat on the same beats as combat.
  const beats = { scrabble: [2, 0.16], drum: [4, 0.14], parade: [4, 0.145] };
  const [count, gap] = beats[m.name] ?? [1, 0];
  for (let i = 0; i < count; i++) {
    const t = elapsed - gap * i;
    const q = unit((t + 0.098) / (count === 4 ? 0.42 : 0.49)), a = sin(PI * q);
    const color = i % 2 ? accent : main;
    switch (m.name) {
      case 'scrabble':
        fx.arc(x + 0.49 * d, y + 0.37, 0.36, 0.61 * d, 0.31, 0.19,
          1.59 - 4.28 * q, -1.77, 0.057, color, a);
        pebbles(fx, x + d, y + 0.04, -d, q, 1.35, 0.58);
        break;
      case 'roll':
        for (let j = 0; j < 3; j++)
          fx.arc(x, y + 0.58, 0.27, d * 0.83, 0.57, 0.38, j * tau / 3 - 13 * progress,
            1.77, 0.062 - 0.011 * j, [main, accent, cream][j], glow);
        pebbles(fx, x, y + 0.055, -d, progress, 1.73, 0.44);
        break;
      case 'houdini':
        // Two opposed cuffs split into glinting links as the badger bursts out.
        for (const side of [-1, 1]) {
          for (let j = 0; j < 4; j++) {
            fx.arc(x + side * (0.19 + j * 0.16 + 1.37 * q), y + 0.6 + (j % 2 ? 1 : -1) * 0.39 * q,
              0.47, 0.134, j % 2 ? 0.046 : 0.1, 0.02, q * 3, j ? tau : 5.14, 0.037,
              j % 2 ? bright : cream, a, side * q * 4);
          }
        }
        fx.wake(p, y + 0.55, 1.89, -0.45, main, a);
        break;
      case 'tunnel':
        pebbles(fx, x + 0.68 * d, y + 0.051, -d, progress, 1.96, 1.31);
        fx.arc(x + d * 0.18, y + 0.91, 0.21, d * 1.06, 0.87, 0.42,
          -2.34 + 3.93 * q, 1.78, 0.107, accent, a);
        fx.wake(p, y + 0.13, 1.6, 0.3, main, glow);
        break;
      case 'knuckle':
        for (let j = 0; j < 3; j++)
          fx.arc(x + 0.42 * d, y + 1.02, 0.39, 0.94 * d, 0.71 - 0.1 * j, 0.23,
            2.08 - 4.3 * q, -1.76, 0.071 - 0.01 * j, [main, accent, cream][j], a);
        break;
      case 'shoulder':
        fx.wake(p, y + 0.71, 1.76, -0.33, main, glow);
        for (let j = 0; j < 2; j++)
          fx.arc(x + d * (0.37 + q * 0.68 + 0.17 * j), y + 0.87, 0.23, d * 0.49, 0.82, 0.37,
            -1.64, 3.28, j ? 0.034 : 0.124, j ? bright : accent, a);
        break;
      case 'drum': {
        const px = x + d * (0.26 + q * 4.09), r = 0.23 + 0.75 * q;
        fx.disc(x + d * 0.31, y + 1, 0.64, 0.31, color, a);
        fx.arc(px, y + 1, 0.09, r * d * 0.46, r, 0.38, 0, tau, 0.078, color, a);
        fx.arc(px + d * 0.074, y + 1, 0.08, r * d * 0.46, r, 0.38,
          -1.48, 2.96, 0.027, bright, a);
        break;
      }
      case 'tremor':
        for (const side of [-1, 1]) {
          pebbles(fx, x + d * 0.49, y + 0.05, side, t / 0.57, 2.74, 0.97);
          if (t > 0) fx.spray(x + d * 0.49, y, side, t / 0.44, 2.85, 0.89, accent, 10, true);
        }
        fx.arc(x + d * 0.61, y + 0.066, 0, 0.21 + 3.55 * q, 0.061, 0.28 + q * 0.8,
          0, tau, 0.098, main, a);
        break;
      case 'perch':
        fx.arc(x, y + 0.22, 0.12, d * 0.83, 0.17, 0.47, q * 7, 4.26, 0.049, main, a);
        fx.spray(x, y, -d, q, 1.1, 0.64, apricot, 8, true);
        break;
      case 'plush':
        hearts(fx, x + d * 0.53, y + 1.08, progress, glow);
        fx.arc(x + d * 0.33, y + 0.75, 0, d * 0.74, 0.32, 0.68,
          progress * 9, 5.77, 0.062, coral, glow, 0.55 * d);
        break;
      case 'parade': {
        if (!q || q >= 1) break;
        const side = i % 2 ? -1 : 1;
        fx.ribbon((v) => {
          const h = 5.3 * (v + q);
          return [x + d * (0.4 + cos(h)), y + 0.18 + 1.03 * v, 0.62 * sin(h * side)];
        }, 0.064, color, a);
        fx.spray(x + 0.39 * d, y + 0.33, side, q, 1.3, 1.16, i % 2 ? coral : cream, 8, true);
        break;
      }
    }
  }
}

// One colored surface per projectile. Skin markings turn with the fruit,
// while dust stays attached to the shared simulation path.
function projectile(name) {
  const parts = [];
  function paint(g, hex) {
    const c = new T.Color(hex);
    const a = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
    g.setAttribute('color', new T.BufferAttribute(a, 3));
    parts.push(g);
  }
  if (name === 'melon') {
    const melon = new T.SphereGeometry(0.35, 72, 32).scale(1.08, 1, 1);
    const a = new Float32Array(melon.attributes.position.count * 3);
    const dark = new T.Color(0x14562d), light = new T.Color(0xa8dc32);
    for (let i = 0; i < melon.attributes.position.count; i++) {
      const u = melon.attributes.uv.getX(i), v = melon.attributes.uv.getY(i);
      const stripe = sin(8 * tau * u + 0.39 * sin(31 * v) + 0.13 * sin(75 * v));
      dark.clone().lerp(light, unit(0.39 + 0.81 * stripe)).toArray(a, i * 3);
    }
    melon.setAttribute('color', new T.BufferAttribute(a, 3));
    parts.push(melon);
    paint(new T.SphereGeometry(0.048, 10, 7).translate(0, 0.336, 0), 0x6f6621);
  } else if (name === 'fruit') {
    paint(new T.SphereGeometry(0.239, 24, 16).scale(1, 0.89, 1), 0xff7409);
    for (let i = 0; i < 4; i++) {
      paint(new T.SphereGeometry(1, 12, 8).scale(0.12, 0.029, 0.065)
        .rotateZ(-0.31).translate(0.069, 0.191, 0).rotateY(i * PI / 2), i % 2 ? 0x77af1b : 0x3c842a);
    }
    paint(new T.CylinderGeometry(0.022, 0.035, 0.116, 8).translate(0, 0.239, 0), 0x5b581b);
  } else {
    paint(new T.IcosahedronGeometry(0.192, 0), 0x794027);
    for (let i = 0; i < 17; i++) {
      const h = 2.4 * i, r = 0.17 * sin(PI * i / 16);
      paint(new T.IcosahedronGeometry(0.072 + 0.03 * cos(i), 0)
        .translate(r * cos(h), 0.17 * cos(PI * i / 16), r * sin(h)), [0x914821, 0xb87640, 0xe09e51][i % 3]);
    }
  }
  const mesh = new T.Mesh(mergeGeometries(parts), new T.MeshStandardMaterial({
    vertexColors: true, roughness: name === 'gravel' ? 0.94 : 0.36,
  }));
  mesh.name = name;
  return mesh;
}

export class WildShots {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
  }
  clear() {
    for (const item of this.items) item.visible = false;
  }
  dispose() {
    const resources = new Set();
    for (const item of this.items) {
      item.removeFromParent();
      resources.add(item.geometry);
      resources.add(item.material);
    }
    for (const resource of resources) resource.dispose();
    this.items.length = 0;
  }
  draw(fx, s) {
    const { x, y, age, speed, dir: d, m } = s;
    const [color, accent] = arsenal[s.p.id].colors;
    const melon = m.name === 'melon';
    let item = this.items.find((o) => o.name === m.name && !o.visible);
    if (!item) {
      item = this.items.find((o) => o.name === m.name)?.clone() ?? projectile(m.name);
      this.items.push(item);
      this.scene.add(item);
    }
    item.visible = true;
    item.position.set(x, y - (melon ? 0.056 : 0), 0.34);
    item.rotation.set(0.19, 0.17, -d * age * (melon ? speed / 0.36 : 9), 'ZXY');
    const span = min(age - (s.returnedAt ?? 0), 1.22 / speed);
    for (const side of [-1, 1]) {
      fx.ribbon((q) => {
        const dt = span * (1 - q);
        return [x - d * speed * dt, shotHeight(s, age - dt) + q * 0.18 * side * cos(19 * (age - dt)), 0.19];
      }, 0.045, side > 0 ? color : accent, 0.87, false, 10);
    }
    fx.disc(x, y, 0.16, 0.56, color, 0.84);
    if (melon) fx.arc(x, y - 0.381, 0.31, 0.42, 0.031, 0.2, 0, tau, 0.023, accent, 0.88);
    if (m.name === 'gravel') pebbles(fx, x, y, -d, 0.5 + 0.17 * cos(21 * age), 1.71, 0.28);
  }
}
