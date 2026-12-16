// Reactions live in the arena pass, behind the fighters. They only read
// combat events and foot positions. They never sample the match's RNG.
import * as T from 'three';

const { abs, sin, cos, min, max, PI } = Math;
const [NEON, SHRINE, HOME, COVE, SPRING, BAY, DESERT, ZOO, VOLCANO] = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const clamp = (x) => min(1, max(0, x));
const slots = 256;
const force = { jump: 0.42, dash: 0.58, land: 0.8, launch: 0.54, pop: 0.32, parry: 0.76, rally: 1.1 };

// Paint only the four stamps needed on this stage, in a single small texture.
// Row one holds material thrown into the air and the mark left on the ground.
// Row two holds a soft plume and a prop (coin, wing, LED strip or ember).
function stamps(stage) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d');
  function shape(fill, path, stroke, width = 2) {
    const p = new Path2D(path);
    c.fillStyle = fill;
    c.fill(p);
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke(p);
    }
  }
  function oval(fill, x, y, w, h, tilt = 0) {
    c.beginPath();
    c.ellipse(x, y, w, h, tilt, 0, 2 * PI);
    c.fillStyle = fill;
    c.fill();
  }
  function glow(rgb) {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 60);
    g.addColorStop(0, rgb);
    g.addColorStop(0.38, rgb + '98');
    g.addColorStop(1, rgb + '00');
    c.fillStyle = g;
    c.fillRect(4, 4, 120, 120);
  }
  if (stage === SHRINE) {
    shape('#ffd4dc', 'M64 111C-8 68 24 -7 64 31C101 -7 140 73 64 111Z', '#ff9db3', 4);
    shape('#fa829f', 'M64 111Q44 86 44 48Q55 80 64 111');
  } else if (stage === HOME) {
    shape(
      '#fff9da',
      'M19 107Q13 81 31 59L50 59L38 52Q59 26 112 14Q111 43 86 71L70 72L78 79Q55 104 19 107',
    );
    shape('#d9b58c', 'M10 117Q42 65 101 26Q42 76 10 117');
  } else if (stage === ZOO || stage === SPRING) {
    shape(stage === ZOO ? '#e99435' : '#ced870', 'M9 97Q28 15 119 28Q99 112 9 97');
    shape(stage === ZOO ? '#994318' : '#6a8938', 'M9 97Q64 51 119 28Q99 112 9 97');
    shape('#ffed9c', 'M5 105Q45 62 106 34Q61 50 5 105');
  } else if (stage === DESERT || stage === VOLCANO) {
    shape(stage === DESERT ? '#ffd588' : '#ff7729', 'M14 73L24 32L74 17L115 59L87 100L37 107Z');
    shape(stage === DESERT ? '#b25733' : '#6a291e', 'M14 73L62 42L115 59L87 100L37 107Z');
    shape(stage === DESERT ? '#ffac56' : '#271c25', 'M62 42L115 59L87 100Z');
  } else {
    oval('#b2eaffbf', 64, 65, 39, 54);
    oval('#ffffff', 51, 46, 13, 23, 0.35);
  }
  c.setTransform(1, 0, 0, 1, 128, 0);
  if (stage === DESERT || stage === COVE) {
    for (const y of [0, -6]) {
      const ink = y ? '#451709' : '#ffdaa1';
      oval(ink, 46, 64 + y, 24, 33);
      for (const i of [-1.5, -0.5, 0.5, 1.5])
        oval(ink, 96 - 9 * i * i, 64 + y + 24 * i, 13, 10, i * 0.32);
    }
  } else if (stage === VOLCANO) {
    c.lineJoin = 'round';
    const fault = 'M8 82L34 71L38 51L58 62L68 50L89 52L121 34M68 50L75 36L90 30M38 51L28 42L31 30';
    shape('transparent', fault, '#ff330084', 13);
    shape('transparent', fault, '#ff8122', 6);
    shape('transparent', fault, '#ffe38a', 2.5);
  } else {
    c.lineWidth = 5;
    c.strokeStyle = stage === NEON ? '#74eaff' : '#c0edff';
    c.setLineDash([39, 5, 12, 4, 24, 2]);
    c.beginPath();
    c.arc(64, 64, 55, 0, 2 * PI);
    c.stroke();
  }
  c.setTransform(1, 0, 0, 1, 0, 128);
  glow(stage === VOLCANO ? '#fc6020' : stage === DESERT ? '#ffd498' : '#f6efd8');
  c.setTransform(1, 0, 0, 1, 128, 128);
  if (stage === COVE) {
    oval('#a95825', 64, 65, 55, 55);
    oval('#ffeb79', 64, 59, 53, 51);
    oval('#e58b18', 64, 59, 42, 41);
    shape('#ffe980', 'M64 24L74 48L100 58L74 69L64 94L53 69L28 58L53 48Z');
  } else if (stage === BAY) {
    // Two curved wings flex at the same pivot as the flock takes off.
    shape('#242039', 'M4 119Q38 25 119 18Q68 37 41 84L14 114Z');
    shape('#fff6dc', 'M4 119Q27 45 99 22Q67 42 46 74Z');
  } else if (stage === SPRING || stage === ZOO) {
    shape('#241c27', 'M8 119Q-3 45 81 16Q126 -2 101 59L82 79Q105 122 8 119Z');
    shape(
      stage === SPRING ? '#ffb42c' : '#44d6f5',
      'M16 105Q24 51 83 25L76 66ZM22 110L70 85Q90 106 22 110',
    );
    for (let i = 0; i < 4; i++) oval('#fffadf', 94 - 4 * i, 25 + i * 10, 3, 3);
  } else if (stage === NEON) {
    for (let i = 0; i < 6; i++) {
      c.fillStyle = i === 0 ? '#fff6fe' : i < 3 ? '#ff73cb' : '#55edff';
      c.fillRect(15, 9 + i * 19, 98, 15);
    }
  } else glow('#ffdb66');
  const map = new T.CanvasTexture(canvas);
  // The camera sees prints and puddles almost edge-on.
  map.anisotropy = 4;
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

// All impulses share one indexed batch. Even chained specials can only add
// one draw call, and switches between quality levels need no new resources.
class Batch {
  constructor(group, stage) {
    const g = new T.BufferGeometry();
    this.buffer = new T.InterleavedBuffer(new Float32Array(4 * slots * 9), 9).setUsage(
      T.DynamicDrawUsage,
    );
    g.setAttribute('position', new T.InterleavedBufferAttribute(this.buffer, 3, 0));
    g.setAttribute('uv', new T.InterleavedBufferAttribute(this.buffer, 2, 3));
    g.setAttribute('color', new T.InterleavedBufferAttribute(this.buffer, 4, 5));
    const indices = [];
    for (let i = 0; i < slots * 4; i += 4) indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
    g.setIndex(indices);
    const mat = new T.MeshBasicMaterial({
      map: stamps(stage),
      vertexColors: true,
      fog: false,
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
    });
    mat.forceSinglePass = true;
    const mesh = (this.mesh = new T.Mesh(g, mat));
    mesh.name = 'Arena reactions';
    mesh.frustumCulled = mesh.visible = false;
    mesh.renderOrder = 5;
    group.add(mesh);
    this.count = 0;
  }
  stamp(tile, x, y, z, width, height, angle, alpha, flat = false) {
    if (alpha <= 0.01 || this.count >= slots) return;
    const a = cos(angle) * 0.5,
      b = sin(angle) * 0.5,
      data = this.buffer.array;
    let i = 36 * this.count++;
    for (let j = 0; j < 4; j++) {
      const right = j === 1 || j === 2,
        up = j >= 2;
      const u = right ? width : -width,
        v = up ? height : -height;
      const dy = u * b + v * a;
      data[i++] = x + u * a - v * b;
      data[i++] = flat ? y : y + dy;
      data[i++] = flat ? z - dy : z;
      data[i++] = (tile % 2) * 0.5 + (right ? 0.49 : 0.01);
      data[i++] = (tile < 2 ? 0.5 : 0) + (up ? 0.49 : 0.01);
      data[i++] = 1;
      data[i++] = 1;
      data[i++] = 1;
      data[i++] = alpha;
    }
  }
  commit() {
    this.mesh.visible = !!this.count;
    this.mesh.geometry.setDrawRange(0, this.count * 6);
    if (!this.count) return;
    this.buffer.clearUpdateRanges();
    this.buffer.addUpdateRange(0, 36 * this.count);
    this.buffer.needsUpdate = true;
    this.count = 0;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.map.dispose();
    this.mesh.material.dispose();
  }
}

export class Scenery {
  constructor(group, stage, quality) {
    this.stage = stage;
    this.batch = new Batch(group, stage);
    this.setQuality(quality);
    this.bursts = [];
    this.tracks = [];
    // The three freestanding yarn balls already have individual meshes and
    // ground shadows. Move both together when a shock reaches them.
    this.toys = [];
    if (stage === HOME) {
      for (const mesh of group.children) {
        if (mesh.geometry?.type !== 'SphereGeometry' || !mesh.material.map) continue;
        const { x, y, z } = mesh.position;
        const shadow = group.children.find(
          (o) =>
            o.position.x === x && o.position.z === z && o.position.y < 0.01 && o.material?.transparent,
        );
        this.toys.push({ mesh, shadow, x, y, roll: mesh.rotation.z, alpha: shadow?.material.opacity });
      }
    }
    this.clear();
  }
  setQuality(quality) {
    this.density = quality === 'low' ? 0.4 : quality === 'medium' ? 0.7 : 1;
  }
  clear() {
    this.bursts.length = this.tracks.length = 0;
    this.steps = [{}, {}];
    this.flock = null;
    this.cooldown = 0;
    this.seed = 13;
    for (const toy of this.toys) {
      toy.speed = 0;
      toy.mesh.position.setY(toy.y).setX(toy.x);
      toy.mesh.rotation.z = toy.roll;
      if (toy.shadow) {
        toy.shadow.position.x = toy.x;
        toy.shadow.material.opacity = toy.alpha;
      }
    }
    this.batch.commit();
  }
  dispose() {
    this.clear();
    this.batch.dispose();
  }
  onEvent(type, p, detail) {
    // Landings transfer the fighter's weight. A blow above the surface
    // only sends a fraction of its momentum into the floor.
    const power =
      type === 'hit'
        ? min(1.3, 0.35 + detail.power / 20) / (1 + p.y * 0.55)
        : type === 'land'
          ? min(1.2, force.land * (p.physics?.weight ?? 1))
          : force[type];
    if (!power || (p.y > 0.2 && type !== 'hit')) return;
    const dir =
      type === 'dash' ? -Math.sign(p.vx) : type === 'hit' ? (detail.dir ?? detail.by?.dir ?? 0) : 0;
    const x = p.x;
    this.burst(x, power, dir);
    if (power < 0.72) return;
    if ((this.stage === BAY || this.stage === SPRING || this.stage === ZOO) && this.cooldown <= 0) {
      this.flock = { x, dir: x > 0 ? -1 : 1, age: 0 };
      this.cooldown = 4.8;
    }
    for (const toy of this.toys) {
      const distance = abs(toy.x - x);
      if (distance > 5) continue;
      toy.speed = min(1.3, power * (1 - distance / 6));
      toy.dir = Math.sign(toy.x - x) || 1;
      toy.age = -distance * 0.042;
    }
  }
  burst(x, power, dir) {
    if (this.bursts.length >= 14) this.bursts.shift();
    this.bursts.push({ x, power, dir, seed: (this.seed += 7.31), age: 0 });
  }
  // Use distance travelled, not frame count or input repeats. Footprints
  // alternate lanes and stop on jumps, freezes and round resets.
  step(p) {
    const foot = this.steps[p.side];
    if (p.y > 0.02 || !Number.isFinite(foot.x)) {
      foot.x = p.x;
      return;
    }
    const dx = p.x - foot.x;
    if (abs(dx) < 0.48) return;
    foot.x = p.x;
    foot.z = -(foot.z || 0.16);
    const dir = Math.sign(dx),
      x = p.x - dir * 0.24;
    if (this.stage === DESERT || this.stage === COVE) {
      if (this.tracks.length >= 22) this.tracks.shift();
      this.tracks.push({ x, dir, z: foot.z, age: 0 });
    }
    if (this.stage !== HOME) this.burst(x, 0.19, -dir);
  }
  update(dt, match) {
    const batch = this.batch;
    if (match.winner == null) for (const p of match.players) this.step(p);
    this.cooldown -= dt;
    for (const toy of this.toys) {
      if (!toy.speed || (toy.age += dt) < 0) continue;
      const phase = min(1, toy.age / 0.78);
      const rise = toy.speed * 0.39 * abs(sin(phase * 2 * PI)) * (1 - phase);
      const shift = toy.dir * toy.speed * 0.21 * sin(phase * PI);
      toy.mesh.position.setX(toy.x + shift).setY(toy.y + rise);
      toy.mesh.rotation.z = toy.roll - shift / toy.y;
      if (toy.shadow) {
        toy.shadow.position.x = toy.x + shift;
        toy.shadow.material.opacity = toy.alpha * (1 - rise * 1.3);
      }
      if (phase >= 1) toy.speed = 0;
    }
    if (this.flock) this.flight(dt);
    for (let i = this.tracks.length - 1; i >= 0; i--) {
      const t = this.tracks[i];
      t.age += dt;
      if (t.age >= 3) this.tracks.splice(i, 1);
      else batch.stamp(1, t.x, 0.013, t.z, t.dir * 0.26, 0.32, 0, 0.62 * (1 - t.age / 3), true);
    }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      this.scatter(b);
      if ((b.age += dt) > 1.4) this.bursts.splice(i, 1);
    }
    batch.commit();
  }
  flight(dt) {
    const f = this.flock,
      gull = this.stage === BAY;
    const n = Math.ceil(this.density * (gull ? 6 : 9));
    for (let i = 0; i < n; i++) {
      const t = f.age - 0.054 * i;
      if (t < 0 || t > 2.75) continue;
      const side = i % 3 === 2 ? -f.dir : f.dir;
      const x = f.x + sin(17 * i) * 0.86 + side * (gull ? 2.55 : 1.12) * t + 0.23 * sin(6 * t + i);
      const y =
        (gull ? 0.27 : 0.06) +
        t * (gull ? 1.61 : 0.84) * (1 + 0.29 * cos(i * 13)) +
        0.14 * sin(6 * t + i);
      const z = gull ? -2.22 - 1.7 * t : -1.17 - 0.37 * t;
      const size = (gull ? 0.28 : 0.117) * (1 + 0.18 * sin(i * 7));
      const beat = sin((gull ? 14 : 26) * t + 3.75 * i);
      const dx = gull ? size : size * (0.65 + 0.35 * beat);
      const dy = gull ? size * 0.81 * beat : size;
      const alpha = clamp(10 * t) * clamp((2.75 - t) * 2);
      for (const sign of [-1, 1])
        this.batch.stamp(3, x + sign * dx * 0.45, y + dy * 0.45, z, sign * dx, dy, 0, alpha);
    }
    if ((f.age += dt) > 3.25) this.flock = null;
  }
  scatter({ x, power: p, dir, seed, age: t }) {
    const s = this.stage,
      layer = this.batch;
    const wet = s === NEON || s === BAY || s === COVE;
    const light = s === HOME || s === SHRINE || s === SPRING || s === ZOO;
    if ((s === BAY || s === NEON) && t < 0.7) {
      const w = (0.38 + 2.9 * t) * Math.sqrt(p);
      layer.stamp(1, x, 0.014, 0, w, w, seed, 0.79 * (1 - t / 0.7), true);
    }
    if (s === NEON && p > 0.35 && t < 0.86) {
      // The shock runs down the catwalk rail like an outward VU meter.
      const origin = Math.round(x * 4) / 4;
      for (let i = -12; i <= 12; i++) {
        const age = t - 0.029 * abs(i);
        if (age < 0 || age > 0.5) continue;
        const h = p * (0.27 + 0.19 * cos(i * 1.5 + seed)) * (1 - 2 * age);
        layer.stamp(3, origin + 0.25 * i, 0.13 + h / 2, -2.1, 0.22, h, 0, 0.94 - age);
      }
    }
    if (s === VOLCANO && p > 0.5) {
      const w = p * (0.65 + 1.8 * clamp(t * 7));
      layer.stamp(1, x, 0.018, 0, w, 1.4, 0.2 * sin(seed), 0.95 * (1 - t / 1.4), true);
    }
    if (s === DESERT || s === VOLCANO) {
      const w = (0.4 + t) * p;
      for (let d = -1; d <= 1; d += 2)
        layer.stamp(
          2,
          x + d * (t + 0.24) * p,
          0.09 + 0.13 * t,
          -0.03,
          1.65 * w,
          w,
          0,
          0.41 * max(0, 1 - t),
        );
    }
    const count = Math.ceil((light ? 13 : 18) * this.density * p);
    for (let i = 0; i < count; i++) {
      const phase = seed + i * 2.4,
        side = (i % 2 ? -1 : 1) + dir * 0.67;
      const life = (light ? 1.05 : 0.48) * (0.93 + 0.29 * sin(phase)) * (0.62 + 0.38 * p);
      const u = t / life;
      if (u >= 1) continue;
      // Light petals flutter and drift. Dense debris follows a lower arc.
      const arc = 4 * u * (1 - u);
      const dx =
        side * (0.22 + p * (0.86 + 0.48 * cos(phase)) * u) +
        (light ? 0.16 * arc * sin(phase + 9 * u) : 0);
      const height = 0.024 + arc * p * (light ? 0.55 : 0.31) * (1 + 0.54 * cos(7 * phase));
      const z = 0.49 * sin(phase * 4) * (0.32 + u);
      const w = (light ? 0.146 : wet ? 0.042 : 0.063) * (0.8 + 0.28 * sin(phase)) * (0.55 + 0.45 * p);
      const alpha = 0.93 * clamp((1 - u) * 4);
      layer.stamp(
        0,
        x + dx,
        height,
        z,
        w,
        light ? w * cos(phase + 8 * u) : wet ? w * 1.9 : w,
        wet ? -side * 0.65 : phase + 5 * u,
        alpha,
      );
      if (s === VOLCANO) layer.stamp(3, x + dx, height, z, 3 * w, 3 * w, 0, alpha * 0.63);
    }
    if (s === COVE && p > 0.65 && t < 1 && abs(x - 3.19) < 5) {
      // A nearby blast shakes doubloons out of the open chest.
      for (let i = 0; i < 6; i++) {
        const u = t - 0.04 * i;
        if (u < 0 || u > 0.8) continue;
        layer.stamp(
          3,
          3.19 + 0.8 * sin(i * 4) * u,
          0.81 + u * (4.7 + 0.8 * cos(i) - 7.5 * u),
          -1.54,
          0.145 * cos(18 * u + i),
          0.145,
          3 * u,
          clamp((0.8 - u) * 6),
        );
      }
    }
  }
}
