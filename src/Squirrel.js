import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { sin, cos, PI } = Math;
const ease = (a, b, t) => T.MathUtils.smoothstep(t, a, b);
const red = 0xb74d1e, ginger = 0xe17b31, cream = 0xffe4b0, cocoa = 0x4b211d;

// Sweep the brush up from its narrow root, back over the curl and down
// to a pale tip. Vary the radius along long locks of fur, not across rings.
function brush() {
  const spine = new T.CatmullRomCurve3([
    [0, 0], [-0.15, 0.085], [-0.18, 0.31], [-0.29, 0.49], [-0.46, 0.51],
    [-0.58, 0.395], [-0.535, 0.288],
  ].map(([x, y]) => new T.Vector3(x, y, 0)));
  const g = new T.SphereGeometry(1, 34, 26);
  const pos = g.attributes.position, rgb = new Float32Array(pos.count * 3);
  const points = [], colors = [], normals = [], index = [];
  const dark = new T.Color(0x8c3618), mid = new T.Color(0xe17529);
  const tip = new T.Color(0xffcf84), c = new T.Color();
  for (let i = 0; i < pos.count; i++) {
    const v = g.attributes.uv.getY(i);
    const h = Math.atan2(pos.getZ(i), pos.getX(i));
    const p = spine.getPoint(v), d = spine.getTangent(v);
    const strand = sin(11 * h + 3 * v) * cos(6 * h - 4 * v);
    const thick = sin(PI * v) ** 0.64 * (0.092 + 0.148 * v) * (1 + 0.084 * strand);
    const w = thick * cos(h);
    pos.setXYZ(i, p.x + w * d.y, p.y - w * d.x, 0.91 * thick * sin(h));
    c.copy(dark).lerp(mid, 0.57 + 0.35 * strand - 0.14 * cos(h));
    c.lerp(tip, ease(0.68, 0.98, v + 0.07 * strand)).toArray(rgb, i * 3);
    if (v < 0.13 || v > 0.98 || i % 3 === 0) continue;
    // Narrow, forward-combed guard hairs break up the silhouette. Copy the
    // surface normals to keep the tufts softly lit as the brush swishes.
    const nx = d.y * cos(h), ny = -d.x * cos(h), nz = sin(h);
    const length = 0.045 + 0.016 * sin(i * 19.37);
    const k = points.length / 3;
    for (const side of [-1, 1, 0]) {
      const s = 0.011 * side, f = side ? 0 : length, rise = side ? -0.006 : 0.024;
      points.push(
        pos.getX(i) + f * d.x + rise * nx - s * d.y * nz,
        pos.getY(i) + f * d.y + rise * ny + s * d.x * nz,
        pos.getZ(i) + rise * nz + s * cos(h),
      );
      normals.push(nx, ny, nz);
      const tint = 1.18 + 0.42 * sin(i * 7.34);
      colors.push(c.r * tint, c.g * tint, c.b * tint);
    }
    index.push(k, k + 1, k + 2, k, k + 2, k + 1);
  }
  const hairs = new T.BufferGeometry();
  hairs.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  hairs.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  hairs.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  hairs.setIndex(index);
  g.deleteAttribute('uv');
  g.setAttribute('color', new T.BufferAttribute(rgb, 3));
  g.computeVertexNormals();
  return mergeGeometries([g, hairs]);
}

function sculpt() {
  // Each moving part is merged once. Mirror matches and the stampede share
  // these surfaces but have independent leg, head and tail transforms.
  function oval(x, y, z, rx, ry, rz, color, angle = 0, n = 12) {
    const g = new T.SphereGeometry(1, n, Math.round(n * 0.7));
    const v = g.attributes.position, rgb = new Float32Array(v.count * 3);
    const c = new T.Color(color);
    for (let i = 0; i < v.count; i++) {
      const s = 0.91 + 0.14 * v.getY(i) + 0.05 * sin(29 * v.getX(i) + 7 * v.getY(i));
      rgb[i * 3] = c.r * s;
      rgb[i * 3 + 1] = c.g * s;
      rgb[i * 3 + 2] = c.b * s;
    }
    g.setAttribute('color', new T.BufferAttribute(rgb, 3));
    return g.scale(rx, ry, rz).rotateZ(angle).translate(x, y, z);
  }
  const torso = mergeGeometries([
    oval(0.107, 0, 0, 0.234, 0.156, 0.137, red, -0.12, 18),
    oval(0.164, -0.066, 0, 0.168, 0.115, 0.126, cream, 0.03, 16),
  ]);
  const face = [
    oval(0, 0, 0, 0.162, 0.148, 0.149, ginger, 0, 18),
    oval(0.094, -0.053, 0, 0.11, 0.072, 0.113, cream, 0, 14),
    oval(0.196, -0.029, 0, 0.03, 0.024, 0.039, cocoa),
    oval(0.183, -0.083, 0, 0.011, 0.01, 0.029, cocoa, 0, 8),
  ];
  const eyes = [], hips = [];
  for (const s of [-1, 1]) {
    face.push(
      oval(-0.056, 0.135, s * 0.087, 0.049, 0.094, 0.046, red, 0.27),
      oval(-0.044, 0.143, s * 0.103, 0.037, 0.067, 0.039, 0xffad8b, 0.27, 10),
      oval(-0.085, 0.212, s * 0.085, 0.016, 0.047, 0.012, red, 0.57, 7),
      oval(0.041, -0.056, s * 0.081, 0.091, 0.068, 0.072, cream),
    );
    eyes.push(
      oval(0.087, 0, s * 0.111, 0.047, 0.053, 0.036, 0x201119),
      oval(0.105, 0.013, s * 0.138, 0.013, 0.014, 0.011, 0xffffff, 0, 7),
      oval(0.126, 0.021, s * 0.113, 0.009, 0.011, 0.009, 0xffffdd, 0, 6),
    );
    hips.push(
      oval(0, 0.004, s * 0.073, 0.119, 0.136, 0.094, ginger, 0.29, 13),
      oval(0.055, -0.134, s * 0.082, 0.108, 0.037, 0.054, 0x953b1d, 0, 11),
    );
  }
  const foreleg = mergeGeometries([
    oval(0, -0.077, 0, 0.039, 0.111, 0.044, ginger, -0.13),
    oval(0.034, -0.161, 0, 0.061, 0.033, 0.041, 0xa34a25, 0, 10),
  ]);
  const acorn = mergeGeometries([
    oval(0, -0.009, 0, 0.051, 0.072, 0.049, 0xffb840),
    oval(0, 0.029, 0, 0.062, 0.035, 0.059, 0x764125),
    oval(-0.012, 0.063, 0, 0.009, 0.026, 0.009, cocoa, 0.5, 8),
  ]);
  return { torso, head: mergeGeometries(face), eyes: mergeGeometries(eyes),
    hips: mergeGeometries(hips), tail: brush(), foreleg, acorn,
    material: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }) };
}

// Local origin on the ground, facing +X. Time in seconds. The parent can
// freely mirror/scale/place this group, including along a projectile path.
export function createSquirrel(source) {
  const shape = source?.shape ?? sculpt();
  const group = new T.Group(), body = new T.Group();
  group.name = 'Red squirrel';
  group.add(body);
  function part(name, parent = body) {
    const mesh = new T.Mesh(shape[name], shape.material);
    mesh.name = name;
    parent.add(mesh);
    return mesh;
  }
  const hips = part('hips'), tail = part('tail'), torso = part('torso');
  const head = part('head'), eyes = part('eyes', head);
  const paws = [part('foreleg'), part('foreleg')], acorn = part('acorn');
  eyes.position.y = 0.021;
  tail.position.set(-0.082, 0.013, 0);

  function animate(time, run = 1, nibble = 0) {
    const phase = time * 22.8, stride = sin(phase), chew = nibble * sin(time * 34);
    const up = 1 - run;
    const spine = 0.12 + 1.04 * up + 0.056 * chew + run * 0.15 * stride;
    body.position.set(-0.085, 0.171 + run * (0.038 + 0.049 * (1 - cos(phase))), 0);
    torso.rotation.z = spine;
    hips.rotation.z = run * (0.43 * stride - 0.51);
    tail.rotation.z = run * (0.36 + 0.145 * cos(phase - 0.7)) + up * 0.068 * sin(9 * time);
    tail.scale.setScalar(0.95 - 0.06 * run);
    tail.rotation.y = 0.12 * sin(7.2 * time);
    head.position.set(0.358 * cos(spine), 0.358 * sin(spine) + 0.045, 0);
    head.rotation.set(0, -0.22 - up * 0.13, 0.05 - 0.34 * nibble + 0.11 * chew + 0.07 * stride * run);
    eyes.scale.y = 1 - 0.96 * ease(0.985, 1, cos(4.2 * time - 0.7));
    for (let i = 0; i < 2; i++) {
      const leg = paws[i];
      leg.position.set(0.23 * cos(spine), 0.23 * sin(spine) - 0.023, (i ? 1 : -1) * (0.102 - up * 0.039));
      leg.rotation.z = up * (1.13 + 0.06 * chew) + run * (0.27 + sin(phase + 0.25 * i) * 0.94);
    }
    acorn.visible = nibble > 0.01;
    acorn.scale.setScalar(nibble);
    acorn.position.set(0.264, 0.177 + 0.014 * chew, 0.024);
    acorn.rotation.z = -0.21 + 0.08 * chew;
  }
  animate(0);
  return { group, animate, shape };
}

export function squirrelPosition(u, halfWidth) {
  const approach = 1 - Math.min(1, u / 0.3);
  const dash = T.MathUtils.clamp((u - 0.6) / 0.28, 0, 1);
  return 1.77 - (halfWidth + 3.37) * approach ** 1.32 + (halfWidth + 0.73) * dash ** 1.36;
}

export function createProp() {
  const group = new T.Group(), squirrel = createSquirrel();
  const disc = new T.CircleGeometry(0.46, 24).rotateX(-PI / 2);
  const color = new Float32Array(disc.attributes.position.count * 4);
  color[3] = 0.45;
  disc.setAttribute('color', new T.BufferAttribute(color, 4));
  const shadow = new T.Mesh(disc, new T.MeshBasicMaterial({
    transparent: true, vertexColors: true, depthWrite: false,
  }));
  shadow.position.y = 0.018;
  shadow.scale.z = 0.48;
  group.add(squirrel.group, shadow);
  function update(u, actors, halfWidth) {
    const run = 1 - ease(0.253, 0.316, u) + ease(0.57, 0.623, u);
    const nibble = ease(0.309, 0.35, u) * (1 - ease(0.515, 0.555, u));
    // Step closer to the camera while eating so the curl stays clear of
    // the front pet's paws, even during the glance back over the shoulder.
    group.position.set(squirrelPosition(u, halfWidth), 0, 0.91 + 0.21 * (1 - run));
    const peek = ease(0.51, 0.563, u) * (1 - ease(0.563, 0.624, u));
    squirrel.group.rotation.y = -0.48 * (1 - run) - 0.77 * peek;
    squirrel.animate(u * 4.4, run, nibble);
  }
  return { group, update };
}
