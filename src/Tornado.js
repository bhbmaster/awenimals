import * as T from 'three';

const { sin, cos, PI } = Math;
const TAU = PI * 2;
const ease = (lo, hi, u) => T.MathUtils.smoothstep(u, lo, hi);
const radius = h => 0.23 + 1.52 * h + 0.92 * h * h;
const drift = (h, t) => 0.32 * sin(7.1 * h - t * 0.37) * sin(PI * h);
const height = 4.27;

// Each cross-section includes a soft tail, a blue body and a fine sunlit lip.
// They share a single mesh so the wide and narrow wisps cost one draw together.
function vortex(group) {
  const samples = [], points = [], tint = [], indices = [];
  function curl(base, rise, turns, start, width, offset, color) {
    const count = Math.ceil(42 * turns);
    const profile = [
      [-0.54, new T.Color(0x927afa), 0], [-0.19, new T.Color(color), 0.53],
      [0.26, new T.Color(0x8af4ff), 0.65], [0.41, new T.Color(0xf6ffff), 0.94],
      [0.50, new T.Color(0xf6ffff), 0],
    ];
    for (let i = 0; i <= count; i++) {
      const f = i / count, h = base + rise * f, taper = sin(PI * f) ** 0.7;
      const w = (0.52 + h) * taper * width * (0.9 + 0.17 * sin(12 * f + start));
      const k = points.length / 3;
      samples.push({ h, angle: start - TAU * turns * f, r: radius(h) + offset, k });
      for (const [j, [pos, col, a]] of profile.entries()) {
        points.push(0, height * h + pos * w, 0);
        tint.push(col.r, col.g, col.b, a * taper);
        if (i && j) {
          const n = k + j;
          indices.push(n - 6, n - 1, n, n, n - 5, n - 6);
        }
      }
    }
  }
  for (let i = 0; i < 5; i++) {
    curl(0.006 + i * 0.19, 0.325, 1.65, i * 1.83, 0.73, 0, 0x55bdff);
    curl(0.015 + i * 0.19, 0.156, 0.85, i * 1.83 + 2.8, 0.097, 0.19, 0xc3faff);
    curl(0.045 + i * 0.19, 0.175, 0.93, i * 1.83 + 5.5, 0.15, 0.08, 0xb89cff);
  }
  const geo = new T.BufferGeometry();
  const pos = new T.Float32BufferAttribute(points, 3).setUsage(T.DynamicDrawUsage);
  const color = new T.Float32BufferAttribute(tint, 4).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position', pos);
  geo.setAttribute('color', color);
  geo.setIndex(indices);
  const mat = new T.MeshBasicMaterial({
    vertexColors: true, side: T.DoubleSide, transparent: true, depthWrite: false,
    toneMapped: false, fog: false, forceSinglePass: true,
  });
  const mesh = new T.Mesh(geo, mat);
  mesh.renderOrder = 31;
  mesh.frustumCulled = false;
  group.add(mesh);
  return (t, clear) => {
    for (const { h, angle, r, k } of samples) {
      const a = angle + t * (1.07 - h * 0.15);
      const sx = sin(a), sz = cos(a);
      const x = r * sx + drift(h, t), z = r * sz * 0.56;
      const alpha = (0.94 - 0.30 * sz) * (0.1 + 0.9 * clear(x, height * h, z));
      for (let j = k; j < k + 5; j++) {
        const dr = 0.4 * (points[j * 3 + 1] - height * h);
        pos.setX(j, x + sx * dr);
        pos.setZ(j, z + sz * dr * 0.56);
        color.setW(j, Math.min(1, alpha * tint[j * 4 + 3]));
      }
    }
    pos.needsUpdate = color.needsUpdate = true;
  };
}

// A folded leaf with a raised vein and a curled tip.
function leaf() {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([
    -1, 0, 0, -0.48, 0.38, 0.12, 0.36, 0.44, 0.03, 1, 0.08, 0.25,
    0.3, -0.42, 0.06, -0.54, -0.33, 0.09, 0, 0, 0.32,
  ], 3));
  g.setIndex([0, 1, 6, 1, 2, 6, 2, 3, 6, 3, 4, 6, 4, 5, 6, 5, 0, 6]);
  g.setAttribute('color', new T.Float32BufferAttribute([
    0.54, 0.35, 0.3, 1, 0.84, 0.65, 1, 1, 1, 1, 1, 0.7,
    0.71, 0.55, 0.55, 0.42, 0.32, 0.46, 1.4, 1.3, 1.2,
  ], 3));
  return g;
}

export function createProp() {
  const group = new T.Group();
  group.name = 'Autumn whirlwind';
  const spin = vortex(group);
  const leafMat = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, toneMapped: false });
  const leaves = new T.InstancedMesh(leaf(), leafMat, 34);
  const palette = [0xffbb18, 0xff7650, 0xb2ef46, 0xffdf53, 0xff87b3];
  const dye = new T.Color();
  for (let i = 0; i < leaves.count; i++) leaves.setColorAt(i, dye.setHex(palette[i % palette.length]));

  const puffs = new T.InstancedMesh(new T.PlaneGeometry(), new T.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `
      varying vec2 v;
      void main() {
        v = uv * 2. - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 v;
      void main() {
        float r = dot(v,v);
        vec3 col = mix(vec3(.33,.63,1.), vec3(1.,.99,.93), smoothstep(-.72,.52,v.y));
        gl_FragColor = vec4(col, .67 * (1.-smoothstep(.18,1.,r)));
        #include <colorspace_fragment>
      }`,
  }), 72);
  puffs.renderOrder = 30;
  for (const mesh of [puffs, leaves]) {
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    group.add(mesh);
  }
  const bit = new T.Object3D();
  function update(u, actors, halfWidth) {
    group.visible = u > 0.09 && u < 0.98;
    if (!group.visible) return;
    const size = ease(0.09, 0.43, u);
    const lift = 5.6 * ease(0.73, 0.98, u) ** 2;
    const wide = (0.28 + 0.72 * size) * Math.min(1, halfWidth / 2.64);
    group.scale.set(wide, size, wide);
    group.position.y = lift;
    const t = (u + 0.07 * size) * TAU * 3.72;
    // Give faces room as the wind passes in front of the pets.
    function clear(x, y, z) {
      let a = 1;
      for (const actor of actors) {
        const dy = Math.abs(lift + y * size - actor.y - 1.16 * actor.size);
        const dx = Math.abs(x * wide - actor.x);
        const mask = (1 - ease(0.38, 0.91, dy)) * (1 - ease(0.69, 1.23, dx));
        a *= 1 - 0.985 * mask * ease(-0.05, 0.31, z * wide - actor.z);
      }
      return a;
    }
    spin(t, clear);
    for (let i = 0; i < puffs.count; i++) {
      const cluster = Math.floor(i / 3);
      const f = (0.618 * cluster + t * 0.036) % 1;
      const a = 2.85 * cluster + t + 0.12 * (i % 3);
      const h = f + 0.023 * sin(i * 3.8);
      const r = radius(h) + 0.03;
      const x = drift(h, t) + r * sin(a), z = 0.56 * r * cos(a);
      const y = h * height;
      const s = (0.41 + 0.7 * f) * (1 - 0.24 * (i % 3)) * ease(0, 0.08, f) * ease(0, 0.12, 1 - f);
      const q = s * clear(x, y, z);
      bit.position.set(x, y, z);
      bit.rotation.set(0, 0, 0.16 * cos(a));
      bit.scale.set(q * 1.4, q, q);
      bit.updateMatrix();
      puffs.setMatrixAt(i, bit.matrix);
    }
    for (let i = 0; i < leaves.count; i++) {
      const h = (0.618 * i + t * 0.062) % 1;
      const a = 2.4 * i + t * (0.89 + 0.15 * sin(i * 12));
      const r = radius(h) + 0.32 + 0.22 * cos(i * 7 + t * 0.37);
      const x = drift(h, t) + r * sin(a), y = h * height, z = 0.63 * r * cos(a);
      const s = (0.135 + 0.042 * sin(17 * i)) * ease(0, 0.08, h) * ease(0, 0.1, 1 - h);
      bit.position.set(x, y, z);
      bit.rotation.set(1.4 * sin(t * 2 + i), a, 0.9 * sin(1.26 * a));
      bit.scale.setScalar(s * clear(x, y, z));
      bit.updateMatrix();
      leaves.setMatrixAt(i, bit.matrix);
    }
    puffs.instanceMatrix.needsUpdate = leaves.instanceMatrix.needsUpdate = true;
  }
  return { group, update };
}
