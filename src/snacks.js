// The match owns pickup timing, movement and collection. All art is local to
// this scene, including the stitched collar used when both players pick alike.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { PI, sin, cos, pow, sqrt, exp, abs } = Math;
const tau = PI * 2;
const color = (hex) => new T.Color(hex);
const highlights = { heal: color(0x59ffae), power: color(0xffb62b), white: color(0xfff7db) };
const v = (x, y, z) => new T.Vector3(x, y, z);
const smooth = (a, b, t) => T.MathUtils.smoothstep(t, a, b);

// One indexed surface per patch, with pigment baked into its vertices. Close
// the seam on curved faces so sunlight wraps continuously around the snack.
function surface(cols, rows, vertex, wrap = true) {
  const p = [],
    c = [],
    ix = [];
  const stride = wrap ? cols : cols + 1;
  for (let j = 0; j <= rows; ++j) {
    for (let i = 0; i < stride; ++i) {
      const [x, y, z, tint] = vertex(i / cols, j / rows);
      p.push(x, y, z);
      c.push(tint.r, tint.g, tint.b);
      if (!j || (!wrap && i === cols)) continue;
      const a = j * stride + i,
        b = j * stride + ((i + 1) % stride);
      ix.push(a - stride, b - stride, a, a, b - stride, b);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

function tint(geometry, hex) {
  const c = color(hex),
    a = new Float32Array(geometry.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
  geometry.deleteAttribute('uv');
  geometry.setAttribute('color', new T.BufferAttribute(a, 3));
  return geometry;
}
function thread(path, radius, hex, closed = false) {
  return tint(
    new T.TubeGeometry(
      new T.CatmullRomCurve3(path, closed),
      Math.max(8, path.length * 2),
      radius,
      6,
      closed,
    ),
    hex,
  );
}
function dot(x, y, z, rx, ry, rz, hex) {
  return tint(new T.SphereGeometry(1, 14, 10).scale(rx, ry, rz).translate(x, y, z), hex);
}
function polished(parts, roughness, emissive) {
  return new T.Mesh(
    mergeGeometries(parts),
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness,
      emissive,
      side: T.DoubleSide,
    }),
  );
}

function apple() {
  const skin = surface(72, 40, (u, t) => {
    const a = tau * u,
      b = t * PI,
      lobe = cos(5 * a - 0.2 * sin(b));
    const r = 0.207 * sin(b) * (1 + 0.129 * cos(b) + 0.021 * lobe);
    const y =
      0.207 * cos(b) -
      0.066 * exp(-8 * b * b) +
      0.026 * exp(-10 * (PI - b) ** 2) +
      0.008 * lobe * sin(2 * b);
    const stripes = sin(23 * a + 0.96 * sin(2 * b)) * sin(11 * a + 5 * b);
    const flesh = color(0xbd061b).lerp(
      color(0xff3620),
      0.48 + 0.26 * cos(a + b) + 0.17 * stripes + 0.063 * cos(31 * b + 11 * a),
    );
    flesh.lerp(color(0xffbf3b), 0.74 * exp(-6 * b * b));
    if (sin(a * 83 + b * 21) * cos(b * 137 - a * 19) > 0.916) flesh.lerp(color(0xffb552), 0.176);
    return [r * sin(a), y, r * cos(a), flesh];
  });
  const stem = [v(0, 0.133, 0), v(-0.005, 0.205, 0), v(-0.033, 0.272, -0.006)];
  const leaf = surface(
    10,
    16,
    (u, t) => {
      const d = 2 * u - 1,
        wing = d * sin(PI * t) * 0.058;
      const shade = color(0x2a6713).lerp(color(0x9bdd21), 0.26 + 0.24 * d + 0.34 * t);
      if (abs(d) < 0.02) shade.lerp(color(0xcada5c), 0.65);
      return [
        -0.014 + t * 0.197,
        0.232 + 0.057 * sin(t * PI) + 0.024 * t + wing * 0.79,
        wing - 0.017 * abs(d) * sin(t * PI),
        shade,
      ];
    },
    false,
  );
  return polished([skin, leaf, thread(stem, 0.012, 0x543111)], 0.29, 0x260102);
}

function pastry() {
  // Puffy stamped fish cakes, with a thin caramelized rim and raised glaze.
  const parts = [];
  const glaze = 0xffbf39,
    caramel = 0xa44708,
    crust = 0xda7a11;
  const zAt = (x, y) => 0.104 * sqrt(Math.max(0, 1 - ((x - 0.06) / 0.247) ** 2 - (y / 0.165) ** 2));
  parts.push(
    surface(48, 30, (u, t) => {
      const a = tau * u,
        b = PI * t;
      const x = cos(b),
        y = sin(b) * cos(a),
        z = sin(b) * sin(a);
      const c = color(caramel).lerp(color(glaze), smooth(0, 0.61, abs(z)) * (0.88 + 0.12 * y));
      return [0.06 + x * 0.247, y * 0.165, z * 0.104, c];
    }),
  );
  // Fan-shaped tail with fluted edges.
  parts.push(
    surface(40, 12, (u, t) => {
      const a = tau * u,
        h = sin(a),
        rib = cos(6 * PI * h);
      return [
        -0.126 - t * (0.128 + 0.053 * h * h),
        (0.042 + t * 0.112) * h,
        cos(a) * (0.041 + 0.007 * rib) * (1 - t ** 6),
        color(crust).lerp(color(glaze), (1 - t ** 4) * (0.57 + 0.33 * rib)),
      ];
    }),
  );
  for (const s of [-1, 1]) {
    // Scallop-shaped impressions from the mold on each face.
    for (let i = 0; i < 3; i++) {
      for (let j = -1; j <= 1; j++) {
        const x = -0.105 + i * 0.065 + abs(j) * 0.019,
          y = j * 0.066;
        const arc = [];
        for (let k = -2; k <= 2; k++) {
          const px = x + 0.019 * cos(k * 0.83),
            py = y + 0.034 * sin(k * 0.83);
          arc.push(v(px, py, s * zAt(px, py)));
        }
        parts.push(thread(arc, 0.006, 0xf29d16));
      }
    }
    const gill = [];
    for (let k = -4; k <= 4; k++) {
      const x = 0.089 + 0.041 * (k / 4) ** 2,
        y = 0.034 * k;
      gill.push(v(x, y, s * zAt(x, y)));
    }
    parts.push(
      thread(gill, 0.009, crust),
      dot(0.193, 0.034, s * 0.081, 0.043, 0.043, 0.014, 0xffdb6b),
      dot(0.194, 0.034, s * 0.093, 0.027, 0.027, 0.011, 0x5b2307),
      dot(0.201, 0.044, s * 0.104, 0.008, 0.008, 0.003, 0xfff5ad),
      thread(
        [v(0.232, -0.026, s * 0.074), v(0.25, -0.032, s * 0.063), v(0.275, -0.022, s * 0.05)],
        0.006,
        caramel,
      ),
    );
  }
  return polished(parts, 0.35, 0x3d1701);
}

// A separate in-world marker keeps a bouncing pickup legible against the
// brightest sand and the darkest skylines, even at the widest camera zoom.
function spriteMap(draw) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.translate(64, 64);
  draw(ctx);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}
function label(heal) {
  const map = spriteMap((ctx) => {
    ctx.shadowBlur = 21;
    ctx.shadowColor = heal ? '#76ffbe' : '#ffb228';
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = heal ? '#00422c' : '#803807';
    ctx.fillStyle = heal ? '#93ffbd' : '#fff868';
    const shape = new Path2D(
      heal
        ? 'M-14 -40H14V-14H40V14H14V40H-14V14H-40V-14H-14Z'
        : 'M-7 -49H31L8 -10H34L-21 49L-10 11H-35Z',
    );
    ctx.stroke(shape);
    ctx.fill(shape);
  });
  return new T.Sprite(new T.SpriteMaterial({ map, depthWrite: false, fog: false }));
}
function lightMap(star) {
  return spriteMap((ctx) => {
    const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 64);
    light.addColorStop(0, '#fff');
    light.addColorStop(0.4, star ? '#ffffff4a' : '#ffffffa0');
    light.addColorStop(1, '#ffffff00');
    ctx.fillStyle = light;
    ctx.fillRect(-64, -64, 128, 128);
    if (star) {
      ctx.fillStyle = '#fff';
      ctx.fill(new Path2D('M0 -63Q5 -5 45 0Q5 5 0 63Q-5 5 -45 0Q-5 -5 0 -63'));
    }
  });
}

export class Snacks {
  constructor(scene) {
    this.root = new T.Group();
    scene.add(this.root);
    this.heal = apple();
    this.power = pastry();
    this.plus = label(true);
    this.bolt = label(false);
    this.shadow = new T.Mesh(
      new T.PlaneGeometry(1, 1).rotateX(-PI / 2),
      new T.MeshBasicMaterial({
        map: lightMap(false),
        color: 0x160b08,
        depthWrite: false,
        transparent: true,
      }),
    );
    this.snack = new T.Group();
    this.snack.add(this.heal, this.power, this.plus, this.bolt, this.shadow);
    this.stars = new T.InstancedMesh(
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({ map: lightMap(true), transparent: true, fog: false, depthWrite: false }),
      19,
    );
    this.stars.frustumCulled = false;
    this.stars.renderOrder = 8;
    this.root.add(this.snack, this.stars);
    this.root.visible = false;
    this.stamp = new T.Object3D();
    this.burst = null;
  }

  onEvent(type, p, detail) {
    if (type === 'pickup') this.burst = { age: 0, x: detail.x, y: detail.y, kind: detail.kind };
  }

  update(dt, match) {
    const food = match.food,
      burst = this.burst;
    this.root.visible = Boolean(food || burst);
    if (!this.root.visible) return;
    const { stars, stamp } = this;
    stars.count = 0;
    const sparkle = (x, y, z, r, a, shade) => {
      stamp.position.set(x, y, z);
      stamp.rotation.z = a;
      stamp.scale.setScalar(r);
      stamp.updateMatrix();
      stars.setMatrixAt(stars.count, stamp.matrix);
      stars.setColorAt(stars.count++, shade);
    };
    this.snack.visible = Boolean(food);
    if (food) {
      const { x, y, age: t, life, kind } = food;
      const heal = kind === 'heal',
        body = heal ? this.heal : this.power,
        icon = heal ? this.plus : this.bolt;
      this.heal.visible = this.plus.visible = heal;
      this.power.visible = this.bolt.visible = !heal;
      const size = smooth(0, 0.24, life) * (life < 1.5 ? 0.89 + 0.11 * sin(18 * t) : 1);
      const h = y + 0.022 * sin(t * 4.7);
      this.snack.position.set(x, 0, 0.23);
      body.position.y = h;
      body.scale.setScalar(size);
      // The fish turns quickly through its edge-on angle, lingering in profile.
      const a = t * 2.21;
      body.rotation.set(0.12 * cos(a), heal ? a : a - 0.35 * sin(2 * a), 0.15 * sin(2 * a), 'ZXY');
      icon.position.set(0, h + size * ((heal ? 0.49 : 0.365) + 0.022 * cos(t * 6)), 0);
      icon.scale.setScalar(0.292 * size);
      const near = 1 - smooth(0.23, 2.7, h);
      this.shadow.scale.set((0.97 - 0.21 * near) * size, 1, 0.54 * size);
      this.shadow.position.y = 0.012;
      this.shadow.material.opacity = 0.57 * near;
      for (let i = 0; i < 5; i++) {
        const angle = (i * tau) / 5 + 1.37 * t;
        const r = pow(0.5 + 0.5 * cos(i * 5.3 + 5.84 * t), 2);
        sparkle(
          x + 0.34 * cos(angle),
          h + 0.155 * sin(angle * 2) + 0.055,
          0.23 + 0.29 * sin(angle),
          size * (0.028 + 0.111 * r),
          0.25 * sin(angle),
          i % 2 ? highlights[kind] : highlights.white,
        );
      }
    }
    if (burst) {
      burst.age += dt;
      const u = Math.min(burst.age / 0.66, 1);
      const reach = 1 - (1 - u) ** 3;
      for (let i = 0; i < 14; ++i) {
        const a = i * 2.4,
          r = reach * (0.63 + 0.24 * sin(31 * i));
        sparkle(
          burst.x + cos(a) * r,
          burst.y + (0.63 + 0.83 * sin(a)) * r + 0.18 * u,
          0.86 + 0.08 * cos(2 * a),
          (0.164 + 0.083 * cos(5 * i)) * (1 - u) * (1 + sin(PI * u)),
          u * 1.44 + a,
          i % 3 ? highlights[burst.kind] : highlights.white,
        );
      }
      if (u >= 1) this.burst = null;
    }
    stars.instanceMatrix.needsUpdate = true;
    stars.instanceColor.needsUpdate = true;
  }

  dispose() {
    this.root.removeFromParent();
    this.stars.dispose();
    this.root.traverse((o) => {
      o.material?.map?.dispose();
      o.material?.dispose();
      if (!o.isSprite) o.geometry?.dispose();
    });
  }
}

// Tilt, distance down from the nape, side radius, front radius, back radius.
// Different necklines let the rolled edges sit clear of the guard hairs.
const fit = [
  [0.587, 0.178, 0.220, 0.273, 0.401],
  [0.33, 0.106, 0.229, 0.18, 0.305],
  [0.825, 0.2, 0.292, 0.236, 0.463],
  [0.825, 0.245, 0.339, 0.288, 0.493],
  [0.825, 0.2, 0.344, 0.276, 0.469],
  [0.825, 0.2, 0.28, 0.25, 0.449],
  [1.109, 0.174, 0.495, 0.415, 0.628],
  [0.085, 0.121, 0.444, 0.349, 0.516],
  [0.825, 0.2, 0.342, 0.279, 0.502],
  [0.825, 0.25, 0.39, 0.357, 0.533],
  [0.21, 0.108, 0.293, 0.22, 0.312],
  [0.825, 0.20, 0.292, 0.236, 0.463],
  [0.825, 0.20, 0.292, 0.236, 0.463],
  [0.95, 0.18, 0.298, 0.188, 0.477],
  [0.82, 0.205, 0.469, 0.302, 0.561],
  [0, -0.012, 0.175, 0.162, 0.174],
];

export function markMirror(model, id) {
  // Punch keeps his chin tucked. His orange plush wears the second
  // player's blue band so it stays visible when he curls into a hug.
  const neck = model.getObjectByName(id === 15 ? 'Punch orangutan' : 'nape');
  if (!neck) return;
  const [tilt, distance, width, front, back] = fit[id] ?? fit[2];
  const depth = (front + back) / 2;
  const h = id === 15 ? 0.031 : 0.042 + width * 0.061;
  const ring = surface(96, 16, (u, t) => {
    const a = tau * u;
    const r = 1.016 - 0.093 * t - 0.032 * (2 * t - 1) ** 6;
    const edge = Math.min(t, 1 - t) * 16;
    const c = color(edge < 1 ? 0x082865 : edge === 2 ? 0x61d9ff : 0x0066f4);
    c.multiplyScalar(
      1 + 0.21 * sin(4 * a + 2 * t) + 0.16 * sin(46 * a + t * 12) + 0.09 * sin(tau * t * 4),
    );
    return [
      width * r * sin(a),
      h * (2 * t - 1) - 0.011 * cos(3 * a),
      depth * r * cos(a) + (front - back) / 2,
      c,
    ];
  });
  // A brass ID tag hangs on the camera-facing side of the collar.
  const x = -0.906 * width,
    z = 0.465 * depth + (front - back) / 2;
  const tag = [
    dot(x - 0.007, -h, z, 0.027, 0.039, 0.027, 0xbf6b11),
    dot(x - 0.016, -h - 0.042, z, 0.029, 0.065, 0.065, 0xffb135),
    dot(x - 0.04, -h - 0.04, z, 0.009, 0.048, 0.048, 0xffda65),
  ];
  const collar = polished([ring, ...tag], 0.69, 0x031538);
  collar.layers.set(1);
  collar.rotation.x = tilt;
  collar.position.set(0, -distance * cos(tilt), -distance * sin(tilt));
  neck.add(collar);
}
