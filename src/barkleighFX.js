import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createSquirrel } from './Squirrel.js';
import { shotHeight } from './combat.js';

const { PI, sin, cos, abs, min, max, sqrt } = Math;
const lime = 0xd2ff3a, aqua = 0x26d0db, honey = 0xffb24e, cream = 0xfff8da;
const smooth = (x, lo, hi) => T.MathUtils.smoothstep(x, lo, hi);
const jaw = new T.Vector3();

function toy(ball) {
  const parts = [];
  function add(g, hex) {
    const c = new T.Color(hex);
    const tint = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < tint.length; i += 3) c.toArray(tint, i);
    g.setAttribute('color', new T.BufferAttribute(tint, 3));
    parts.push(g);
  }
  if (ball) {
    add(new T.SphereGeometry(0.206, 32, 24), 0xc6ed0a);
    // A continuous figure-eight seam wraps around both hemispheres.
    const seam = Array.from({ length: 64 }, (_, i) => {
      const h = PI * i / 32, x = 0.67 * cos(2 * h);
      const r = sqrt(1 - x * x);
      return new T.Vector3(x, r * sin(h), r * cos(h)).multiplyScalar(0.204);
    });
    add(new T.TubeGeometry(new T.CatmullRomCurve3(seam, true), 88, 0.015, 7, true), 0xffffff);
  } else {
    add(new T.CylinderGeometry(0.073, 0.073, 0.53, 18).rotateZ(PI / 2), 0xffe6a7);
    for (const end of [-1, 1]) {
      for (const knob of [-1, 1]) {
        add(new T.SphereGeometry(0.098, 15, 11).translate(end * 0.258, knob * 0.072, 0), cream);
      }
      add(new T.TorusGeometry(0.073, 0.009, 7, 16).rotateY(PI / 2).translate(end * 0.171, 0, 0), 0xdcaa6b);
    }
  }
  const mesh = new T.Mesh(mergeGeometries(parts), new T.MeshStandardMaterial({
    vertexColors: true, roughness: ball ? 0.9 : 0.55, emissive: ball ? 0x1c2200 : 0x160c00,
  }));
  mesh.name = ball ? 'Fetch tennis ball' : 'Bone Crunch';
  return mesh;
}

function bark(fx, p, m) {
  const d = p.dir;
  for (let i = 0; i < 2; i++) {
    const t = m.age - m.start - 0.15 * i;
    if (t < -0.071 || t > 0.27) continue;
    const q = (t + 0.071) / 0.341;
    const a = sin(PI * q) ** 0.72;
    const x = jaw.x + d * (0.13 + 1.85 * q);
    const r = 0.092 + 0.62 * q;
    const c = i ? aqua : lime;
    fx.arc(x, jaw.y, 0.16, d * r * 0.51, r, r * 0.42, 0, 2 * PI, 0.059, c, a);
    fx.arc(x - d * 0.072, jaw.y, 0.17, d * r * 0.51, r, r * 0.42, -1.31, 2.62, 0.02, cream, a);
    for (let j = -2; j <= 2; j++) {
      const h = j * 0.58;
      fx.shard(x + d * cos(h) * r * 0.98, jaw.y + sin(h) * r * 1.18, 0.3,
        d * h, (j % 2 ? 0.16 : 0.33) * a, 0.044 * a, j % 2 ? honey : c, a);
    }
  }
}

function trail(fx, shot) {
  const { x, y, dir, age, speed, m } = shot;
  const c = m.name === 'tennis' ? lime : m.name === 'chew' ? honey : aqua;
  const span = min(age - (shot.returnedAt ?? 0), 1.32 / speed);
  for (const s of [-1, 1]) {
    fx.ribbon((v) => {
      const dt = span * (1 - v), h = (age - dt) * 27;
      return [x - dir * speed * dt, shotHeight(shot, age - dt) + s * v * 0.085 * sin(h),
        0.38 + 0.11 * s * cos(h)];
    }, 0.049, s > 0 ? cream : c, 0.95, false, 14);
  }
  fx.disc(x, y, 0.32, 0.43, c, 0.76);
  for (let i = 0; i < 6; i++) {
    const v = (i * 0.619 + age * 3.2) % 1;
    fx.shard(x - dir * span * speed * v, shotHeight(shot, age - v * span) + 0.22 * sin(i * 4) * v,
      0.44, v * 3, 0.095, 0.019, i % 2 ? c : honey, 1 - v);
  }
}

// All copies share the first toy's geometry and materials. Only the active
// props are visible. A cast can be interrupted without deleting its projectile.
export class BarkleighFX {
  constructor(scene) {
    this.group = new T.Group();
    this.group.name = 'Barkleigh props';
    scene.add(this.group);
    this.squirrels = [];
    this.tennis = [];
    this.chew = [];
    this.flights = [];
  }

  clear() {
    this.group.visible = false;
    this.flights.length = 0;
  }

  dispose() {
    const resources = new Set();
    this.group.traverse((o) => {
      if (o.geometry) resources.add(o.geometry);
      if (o.material) resources.add(o.material);
    });
    this.group.removeFromParent();
    for (const r of resources) r.dispose();
  }

  item(name) {
    const pool = this[name];
    let mesh = pool.find((o) => !o.visible);
    if (!mesh) {
      mesh = pool.length ? pool[0].clone() : toy(name === 'tennis');
      pool.push(mesh);
      this.group.add(mesh);
    }
    mesh.visible = this.group.visible = true;
    return mesh;
  }

  buddy(x, y, z, d, roll, size, time, run) {
    let actor = this.squirrels.find((o) => !o.group.visible);
    if (!actor) {
      actor = createSquirrel(this.squirrels[0]);
      this.squirrels.push(actor);
      this.group.add(actor.group);
    }
    const { group } = actor;
    group.visible = this.group.visible = true;
    group.position.set(x, y, z);
    group.scale.set(d * size, size, size);
    group.rotation.z = d * roll;
    actor.animate(time, run, 0);
  }

  stampede(fx, p, rival) {
    const { move: m, dir: d } = p;
    // Each squirrel reaches the rival's feet on a separate hit beat.
    const reach = max(1.02, (rival.x - p.x) * d);
    for (let i = 0; i < 4; i++) {
      const t = m.age - m.start - i * 0.13;
      if (t < -0.21 || t >= 0.36) continue;
      const a = smooth(t, -0.21, -0.12) * (1 - smooth(t, 0.24, 0.36));
      const dx = t < 0 ? (reach + 0.66) * (1 + t / 0.21) - 0.66 : reach + t * 8;
      const x = p.x + d * dx, y = 0.11 * abs(sin(18 * t));
      const z = 0.48 + (i % 2 ? -0.32 : 0.14);
      this.buddy(x, y, z, d, 0.03 * cos(t * 18), (0.66 + 0.064 * i) * a, m.age + i * 0.37, 1);
      fx.spray(x - d * 0.27, 0.067, -d, (t + 0.21) / 0.57, 1.12, 0.36, honey, 6);
      fx.arc(x, 0.03, z, 0.59, 0.02, 0.21, 0, PI * 2, 0.023, i % 2 ? lime : aqua, a);
      fx.shard(x - d * 0.74, y + 0.23, z, 0.08 * d, 0.95 * a, 0.03, honey, a);
    }
  }

  hold(fx, p, rig) {
    const { move: m, dir: d } = p;
    if (!m) return;
    const bone = m.name === 'chew', squirrel = m.name === 'squirrel';
    const mouth = rig?.j?.jaw;
    if (mouth) jaw.set(0, -0.038, 0.09).applyMatrix4(mouth.matrixWorld);
    else jaw.set(p.x + 0.74 * d, p.y + 1.18, 0.42);
    if (m.name === 'yap') return bark(fx, p, m);
    if (m.age >= m.start || (!squirrel && !bone && m.name !== 'tennis')) return;
    let flight = this.flights.find((o) => o.move === m);
    if (!flight) {
      flight = { move: m, actor: p, d, name: m.name };
      this.flights.push(flight);
    }
    const a = smooth(m.age, 0, 0.074), q = m.age / m.start;
    flight.x = jaw.x + d * (squirrel ? 0.36 : 0.024);
    flight.y = jaw.y - (squirrel ? 0.345 : bone ? 0.016 : 0.078);
    flight.z = jaw.z + 0.044;
    if (squirrel) {
      this.buddy(flight.x, flight.y, flight.z, d, 0.31 + 0.08 * q, 0.83 * a, m.age, 0.55 + 0.45 * q);
    } else {
      const mesh = this.item(m.name);
      mesh.position.set(flight.x, flight.y, flight.z);
      mesh.scale.setScalar((bone ? 0.93 : 0.78) * a);
      mesh.rotation.set(0.12, d * 0.24, d * (bone ? 0.19 * sin(q * 15) : -q * 2));
      if (bone) fx.spray(jaw.x, jaw.y, d, q, 0.65, 0.31, honey, 7, true);
    }
    fx.arc(jaw.x, jaw.y, 0.14, d * 0.42, 0.4, 0.26, q * 3.7, 2.63, 0.031, bone ? honey : lime, a);
  }

  airborne(fx, s) {
    const { p, m, dir: d, age } = s;
    const squirrel = m.name === 'squirrel';
    let f = this.flights.find((o) => o.shot === s || (!o.shot && o.actor === p &&
      o.name === m.name && o.touchdown == null));
    if (!f) {
      f = { x: s.x, y: s.y - (squirrel ? 0.28 : 0), z: 0.47, d, name: m.name };
      this.flights.push(f);
    }
    if (!f.shot) {
      f.shot = s;
      f.startX = f.x;
      f.startY = f.y;
      f.startZ = f.z;
    }
    f.d = d; // A reflected squirrel keeps running toward its original sender.
    // Release from the animated mouth into the simulation's exact arc.
    const q = smooth(age, 0, 0.087);
    f.x = f.startX + (s.x - f.startX) * q;
    const y = squirrel ? max(0, s.y - 0.27 - 0.27 * smooth(age, 0.5, 0.62)) : s.y;
    f.y = f.startY + (y - f.startY) * q;
    f.z = f.startZ + (0.54 - f.startZ) * q;
    trail(fx, s);
    if (squirrel) {
      const pitch = 0.16 * (1 - q) + (0.22 - 0.91 * age) * (1 - smooth(age, 0.48, 0.62));
      this.buddy(f.x, f.y, f.z, d, pitch, 0.83, age + m.start, 1);
    } else {
      const ball = m.name === 'tennis';
      const mesh = this.item(m.name);
      mesh.position.set(f.x, f.y, f.z);
      mesh.rotation.set(0.18, d * (0.24 + sin(6 * age) * 0.41), -d * ((ball ? 2 : 0) + age * 13));
      mesh.scale.setScalar(ball ? 0.78 + 0.22 * q : 0.93);
    }
  }

  update(fx, match, rigs) {
    this.group.visible = false;
    for (const child of this.group.children) child.visible = false;
    for (const p of match.players) {
      if (p.move?.name === 'stampede') this.stampede(fx, p, match.players[1 - p.side]);
      else this.hold(fx, p, rigs?.[p.side]);
    }
    for (const s of match.shots) if (isToy(s.m.name)) this.airborne(fx, s);

    // A hit or parry removes the gameplay shot immediately. The squirrel
    // finishes the arc independently, landing on all fours before running off.
    for (let i = this.flights.length - 1; i >= 0; i--) {
      const f = this.flights[i];
      if (f.shot ? match.shots.includes(f.shot) :
          f.actor.move === f.move && f.move.age < f.move.start) continue;
      f.touchdown ??= match.time;
      const t = match.time - f.touchdown;
      if (f.name !== 'squirrel' || t >= 0.6) {
        this.flights.splice(i, 1);
        continue;
      }
      const v = min(1, t / 0.26);
      const x = f.x + f.d * (1.18 * v + 5 * max(0, t - 0.26));
      const y = f.y * (1 - v * v) + 0.19 * sin(PI * v);
      const size = 0.83 * (1 - smooth(t, 0.44, 0.6));
      this.buddy(x, y, f.z + 0.19 * v, f.d, -0.14 * sin(v * PI), size, (f.shot?.age ?? 0) + 0.235 + t, 1);
      fx.spray(x - 0.22 * f.d, 0.047, -f.d, (t - 0.26) / 0.32, 1.24, 0.23, honey, 5);
    }
  }
}

export const isToy = (name) => name === 'squirrel' || name === 'chew' || name === 'tennis';
