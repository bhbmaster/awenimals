// A cable crane sets down a little seafoam desk fan. Only the propeller, the
// two jaws and the wind move independently of the enamel housing.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { sin, cos, PI } = Math;
const TAU = 2 * PI;
const ease = (x, a, b) => T.MathUtils.smoothstep(x, a, b);
const sea = 0x18c9c1, deep = 0x087a88, ink = 0x183041, brass = 0xffb33d;
const cream = 0xfff4d6, coral = 0xff503d, hubY = 1.22;

// Bake all the fixed details of each moving part into one draw.
function enamel(material) {
  const parts = [];
  function add(g, color, x, y, z) {
    const p = g.attributes.position, c = new T.Color(color);
    const data = new Float32Array(3 * p.count);
    for (let i = 0; i < p.count; i++) c.toArray(data, i * 3);
    g.setAttribute('color', new T.BufferAttribute(data, 3));
    g.deleteAttribute('uv');
    parts.push(g.translate(x, y, z));
  }
  const oval = (col, x, y, z, a, b, c) =>
    add(new T.SphereGeometry(1, 16, 10).scale(a, b, c), col, x, y, z);
  const tube = (col, x, y, z, r, h, tilt = 0) =>
    add(new T.CylinderGeometry(r, r, h, 14).rotateZ(tilt), col, x, y, z);
  const ring = (col, r, w, z) => add(new T.TorusGeometry(r, w, 6, 44), col, 0, 0, z);
  const mesh = () => new T.Mesh(mergeGeometries(parts), material);
  return { add, oval, tube, ring, mesh };
}

function appliance(material) {
  const stand = enamel(material), cage = enamel(material), motor = enamel(material);
  // Rubber foot, dome, telescoping stem and three push switches.
  stand.tube(ink, 0, 0.041, 0, 0.413, 0.072);
  stand.oval(sea, 0, 0.091, 0, 0.45, 0.103, 0.45);
  stand.tube(deep, -0.185, 0.212, -0.114, 0.168, 0.127);
  stand.tube(cream, -0.185, 0.596, -0.114, 0.106, 0.694);
  stand.tube(brass, -0.185, 0.314, -0.114, 0.119, 0.053);
  stand.tube(sea, -0.185, 1, -0.114, 0.131, 0.507);
  for (let i = 0; i < 3; i++)
    stand.oval([coral, brass, cream][i], (i - 1) * 0.11, 0.174, 0.27, 0.047, 0.04, 0.051);

  // The housing is angled three quarters toward the pets. The vanes are
  // swept and twisted about their roots so they catch the light in motion.
  cage.oval(deep, 0, 0, -0.204, 0.305, 0.305, 0.346);
  cage.oval(sea, 0, 0, -0.283, 0.288, 0.288, 0.297);
  cage.ring(brass, 0.274, 0.016, -0.337);
  cage.ring(deep, 0.714, 0.069, -0.043);
  cage.ring(sea, 0.714, 0.054, 0.04);
  cage.ring(cream, 0.67, 0.019, 0.093);
  cage.ring(cream, 0.462, 0.009, 0.158);
  for (let i = 0; i < 12; i++) {
    const arm = new T.CylinderGeometry(0.009, 0.009, 0.56, 6)
      .rotateX(-0.196).translate(0, 0.418, 0.144).rotateZ(i * TAU / 12);
    cage.add(arm, cream, 0, 0, 0);
  }
  for (let i = 0; i < 4; i++) {
    const blade = new T.SphereGeometry(1, 16, 12), p = blade.attributes.position;
    for (let v = 0; v < p.count; v++) {
      const x = p.getX(v), y = p.getY(v);
      p.setXYZ(v, x * (0.184 + 0.074 * y) + y * y * 0.135,
        0.349 + y * 0.281, 0.037 * p.getZ(v) + 0.055 * x - 0.022);
    }
    blade.computeVertexNormals();
    motor.add(blade.rotateZ(i * PI / 2), i % 2 ? 0xff9b2d : 0xffcd38, 0, 0, 0);
  }
  // Little cat badge on the fixed hub.
  cage.oval(sea, 0, 0, 0.195, 0.179, 0.179, 0.058);
  cage.oval(cream, 0, 0, 0.235, 0.15, 0.141, 0.04);
  for (const s of [-1, 1]) {
    cage.add(new T.ConeGeometry(0.055, 0.122, 8).rotateZ(-s * 0.36), cream, s * 0.096, 0.113, 0.235);
    cage.oval(ink, s * 0.059, 0.012, 0.274, 0.022, 0.031, 0.012);
    cage.oval(coral, s * 0.087, -0.033, 0.271, 0.022, 0.011, 0.008);
  }
  cage.oval(ink, 0, -0.031, 0.277, 0.016, 0.012, 0.009);
  const body = stand.mesh(), head = cage.mesh(), blades = motor.mesh();
  head.position.y = hubY;
  head.rotation.y = 1.02;
  head.add(blades);
  body.add(head);
  return { body, head, blades };
}

function crane(material) {
  const reel = enamel(material), jaw = enamel(material);
  reel.tube(ink, 0, 3.1, 0, 0.029, 6);
  reel.tube(brass, 0, 0.126, 0, 0.093, 0.159);
  reel.oval(ink, 0, 0, 0, 0.21, 0.142, 0.164);
  reel.oval(coral, 0, 0.005, 0.135, 0.091, 0.091, 0.051);
  // Offset rubber grips clasp the top rim rather than the rotating blades.
  jaw.tube(brass, 0.106, -0.14, 0, 0.052, 0.35, 0.65);
  jaw.tube(brass, 0.167, -0.351, 0, 0.051, 0.217, -0.436);
  jaw.oval(ink, 0.11, -0.447, 0, 0.073, 0.072, 0.087);
  const unit = reel.mesh(), left = jaw.mesh(), right = left.clone();
  left.scale.x = -1;
  unit.add(left, right);
  return { unit, left, right };
}

// One dynamic buffer for the streaks and the flecks of confetti in their wake.
function breeze() {
  const bands = 21, steps = 32;
  const geometry = new T.BufferGeometry();
  const positions = new T.BufferAttribute(new Float32Array(bands * (steps + 1) * 6), 3);
  const colors = new T.BufferAttribute(new Float32Array(positions.count * 4), 4);
  const indices = [];
  for (let i = 0; i < bands; i++) {
    const c = new T.Color(i < 14 ? (i % 2 ? 0x9ffaff : 0xffffff) : (i % 2 ? brass : coral));
    for (let j = 0; j <= steps; j++) {
      const p = (i * (steps + 1) + j) * 2;
      const a = sin(PI * j / steps) * (i < 14 ? 0.79 : 1);
      colors.setXYZW(p, c.r, c.g, c.b, a);
      colors.setXYZW(p + 1, c.r, c.g, c.b, a);
      if (j) indices.push(p - 2, p - 1, p, p, p - 1, p + 1);
    }
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position', positions.setUsage(T.DynamicDrawUsage));
  geometry.setAttribute('color', colors);
  const mat = new T.MeshBasicMaterial({
    vertexColors: true, transparent: true, side: T.DoubleSide, depthWrite: false,
  });
  mat.forceSinglePass = true;
  const mesh = new T.Mesh(geometry, mat);
  mesh.frustumCulled = false;
  function update(u, halfWidth) {
    mat.opacity = ease(u, 0.36, 0.43) * (1 - ease(u, 0.85, 0.91));
    mesh.visible = mat.opacity > 0;
    if (!mesh.visible) return;
    const span = halfWidth + 3.4, time = (u - 0.36) * 4.4;
    for (let i = 0; i < bands; i++) {
      const mote = i >= 14, speed = 7.4 + (i % 5) * 0.82;
      const len = mote ? 0.098 : 1.05 + (i % 4) * 0.39;
      const lead = (time * speed - (i * 0.618 % 1) * (span + len)) % (span + len);
      const drift = 0.64 * sin(11.84 * i + 0.37);
      const z = i % 5 ? -0.51 - cos(i) * 0.26 : 0.46;
      const curl = i % 3 === 0 && !mote;
      for (let j = 0; j <= steps; j++) {
        const t = j / steps, h = curl ? Math.max(0, (t - 0.57) * 12.7) : 0;
        const travel = Math.max(0, lead - len * (1 - (curl ? Math.min(t / 0.57, 1) : t)));
        const fade = ease(travel, 0, 0.51) * (1 - ease(travel, span - 0.85, span));
        const wave = time * 5.1 - travel * 2.23 + i * 5;
        const x = -2.28 + travel + 0.155 * sin(h) * fade;
        const y = hubY + drift * (0.77 + 0.13 * travel) + 0.084 * travel +
          0.099 * sin(wave) - 0.149 * (1 - cos(h)) * fade;
        const width = (mote ? 0.053 : 0.016) * fade * sin(t * PI);
        const p = (i * (steps + 1) + j) * 2;
        const dx = mote ? 0.05 * sin(i + time * 11) * fade : width * sin(h);
        positions.setXYZ(p, x - dx, y - width * cos(h), z);
        positions.setXYZ(p + 1, x + dx, y + width * cos(h), z);
      }
    }
    positions.needsUpdate = true;
  }
  return { mesh, update };
}

export function createProp() {
  const group = new T.Group();
  group.name = 'Fan delivery';
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.41, metalness: 0.125 });
  const { body, head, blades } = appliance(material);
  const { unit, left, right } = crane(material);
  const wind = breeze();
  const shadow = new T.Mesh(new T.CircleGeometry(1, 24),
    new T.MeshBasicMaterial({ color: 0x261b26, transparent: true, depthWrite: false }));
  shadow.rotation.x = -PI / 2;
  shadow.scale.set(0.56, 0.46, 1);
  group.add(body, unit, wind.mesh, shadow);
  function update(u, actors, halfWidth) {
    const landing = ease(u, 0, 0.28);
    const leaving = ease(u, 0.89, 1);
    const height = 5.1 * (1 - landing);
    const swing = 0.22 * sin(TAU * 1.45 * landing) * (1 - landing);
    const x = -2.58 + swing - (halfWidth + 1.75) * leaving;
    body.position.set(x, height, -0.24);
    shadow.position.set(x, 0.01, -0.24);
    shadow.material.opacity = 0.32 * ease(landing, 0.72, 1);
    unit.position.set(x, height + hubY + 1.17 + 4.4 * ease(u, 0.315, 0.459), -0.24);
    unit.visible = u < 0.459;
    left.rotation.z = -(right.rotation.z = 0.83 * ease(u, 0.275, 0.338));
    // Integrate the speed ramp analytically, so the fan starts without a jump.
    const run = Math.max(0, u - 0.36), accel = Math.min(0.092, run);
    blades.rotation.z = 0.27 - 99 * (run - accel + accel * accel / 0.184);
    const speed = ease(u, 0.36, 0.452);
    head.rotation.x = -speed * (0.075 + 0.056 * sin(run * 23));
    head.rotation.y = 1.02 + speed * 0.073 * sin(run * 18);
    wind.update(u, halfWidth);
  }
  return { group, update };
}
