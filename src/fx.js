// Combat effects in world space. Both meshes stay allocated through the match.
// Depth testing lets an arc pass behind a fighter and emerge on the other side.
import * as T from 'three';

const { sin, cos, PI, abs, min, max } = Math;
const TAU = 2 * PI,
  WHITE = '#fffdf4',
  GOLD = '#ffb634',
  AQUA = '#47faff';
const unit = (n) => max(0, min(1, n));
const out = (t) => 1 - (1 - unit(t)) ** 3;
const colors = new Map();
function color(id) {
  if (!colors.has(id)) colors.set(id, new T.Color(id));
  return colors.get(id);
}

class Layer {
  constructor(scene, glow) {
    const g = new T.BufferGeometry();
    this.buffer = new T.InterleavedBuffer(new Float32Array(24576 * 7), 7).setUsage(T.DynamicDrawUsage);
    g.setAttribute('position', new T.InterleavedBufferAttribute(this.buffer, 3, 0));
    g.setAttribute('color', new T.InterleavedBufferAttribute(this.buffer, 4, 3));
    const mat = new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: glow ? T.AdditiveBlending : T.NormalBlending,
      fog: false,
      toneMapped: false,
    });
    mat.forceSinglePass = true;
    this.mesh = new T.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = glow ? 42 : 41;
    this.mesh.name = glow ? 'Combat glows' : 'Combat strokes';
    this.mesh.visible = false;
    this.count = 0;
    scene.add(this.mesh);
  }
  point([x, y, z], c, a) {
    const b = this.buffer.array;
    let i = this.count;
    b[i++] = x;
    b[i++] = y;
    b[i++] = z;
    b[i++] = c.r;
    b[i++] = c.g;
    b[i++] = c.b;
    b[i++] = a;
    this.count = i;
  }
  tri(a, b, c, tint, u, v = u, w = u) {
    if (this.count + 21 > this.buffer.array.length) return;
    const col = color(tint);
    this.point(a, col, u);
    this.point(b, col, v);
    this.point(c, col, w);
  }
  commit() {
    this.mesh.visible = this.count > 0;
    this.mesh.geometry.setDrawRange(0, this.count / 7);
    if (!this.count) return;
    this.buffer.clearUpdateRanges();
    this.buffer.addUpdateRange(0, this.count);
    this.buffer.needsUpdate = true;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

export class Effects {
  constructor(scene) {
    this.ink = new Layer(scene, false);
    this.light = new Layer(scene, true);
    this.bursts = [];
  }
  clear() {
    this.bursts.length = this.ink.count = this.light.count = 0;
    this.ink.commit();
    this.light.commit();
  }
  dispose() {
    this.clear();
    this.ink.dispose();
    this.light.dispose();
  }

  // Tapered ribbons are sampled in 3D. The in-plane normal keeps the bright
  // edge readable even when the section is flying toward the camera.
  ribbon(path, width, c, a, closed = false, n = 24) {
    if (a <= 0 || width <= 0) return;
    let p = path(0),
      left,
      right;
    for (let i = 1; i <= n; ++i) {
      const t = i / n,
        q = path(t);
      const dx = q[0] - p[0],
        dy = q[1] - p[1];
      const f = (width / max(0.00001, Math.hypot(dx, dy))) * 0.5;
      const nx = -dy * f,
        ny = dx * f;
      const offset = (v, s) => [v[0] + nx * s, v[1] + ny * s, v[2]];
      if (!left) {
        left = offset(p, closed ? 1 : 0);
        right = offset(p, closed ? -1 : 0);
      }
      const w = closed ? 1 : sin(t * PI) ** 0.67;
      const l = offset(q, w),
        r = offset(q, -w);
      this.ink.tri(left, right, l, c, a);
      this.ink.tri(right, l, r, c, a);
      this.light.tri(left, p, l, WHITE, 0.08 * a, 0.75 * a, 0.08 * a);
      this.light.tri(l, p, q, WHITE, 0.08 * a, 0.75 * a, 0.75 * a);
      left = l;
      right = r;
      p = q;
    }
  }
  arc(x, y, z, rx, ry, rz, start, sweep, width, c, a, tilt = 0) {
    const u = cos(tilt),
      v = sin(tilt);
    this.ribbon(
      (t) => {
        const h = start + t * sweep,
          dx = rx * cos(h),
          dy = ry * sin(h);
        return [x + u * dx - v * dy, y + v * dx + u * dy, z + rz * sin(h)];
      },
      width,
      c,
      a,
      abs(sweep) >= TAU - 0.001,
      Math.ceil(8 + abs(sweep) * 4.5),
    );
  }
  disc(x, y, z, r, c, a, glow = true) {
    if (a <= 0 || r <= 0) return;
    const layer = glow ? this.light : this.ink;
    let last = [x + r, y, z];
    for (let i = 1; i <= 22; i++) {
      const angle = (TAU * i) / 22,
        pt = [x + cos(angle) * r, y + sin(angle) * r, z];
      layer.tri([x, y, z], last, pt, c, a, glow ? 0 : a, glow ? 0 : a);
      last = pt;
    }
  }
  shard(x, y, z, h, r, w, c, a) {
    const dx = cos(h),
      dy = sin(h);
    const p = [x - dx * r * 0.51, y - dy * r * 0.51, z],
      q = [x + dx * r * 0.49, y + dy * r * 0.49, z];
    const l = [x - dy * w, y + dx * w, z],
      k = [x + dy * w, y - dx * w, z];
    this.ink.tri(p, q, l, c, a);
    this.ink.tri(p, q, k, c, a);
    this.light.tri(p, q, l, WHITE, 0.16 * a, 0.6 * a, 0);
  }
  star(x, y, z, r, c, a, angle = 0) {
    this.shard(x, y, z, angle, r * 1.4, r * 0.21, c, a);
    this.shard(x, y, z, angle + PI * 0.5, r * 2, r * 0.21, c, a);
    this.disc(x, y, z, r * 1.65, c, a * 0.55);
  }

  onEvent(type, p, detail) {
    if (type === 'finish') {
      this.clear();
      return;
    }
    const hit = type === 'hit';
    const life = hit
      ? detail.power >= 12
        ? 0.39
        : 0.29
      : { block: 0.25, parry: 0.38, jump: 0.27, land: 0.26, dash: 0.21, pop: 0.16 }[type];
    if (!life) return;
    if (this.bursts.length >= 32) this.bursts.shift();
    const d = hit ? -detail.by.dir : type === 'dash' ? Math.sign(p.vx) : p.dir;
    const c = hit ? detail.by.pet.color : p.pet.color;
    this.bursts.push({ type, p, x: p.x, y: p.y, d, c, life, t: 0, detail });
    if (hit && detail.name === 'stun') {
      this.bursts.push({ type: 'dazed', p, c, life: 0.96, t: 0 });
    }
  }
  burst(b) {
    const { p, type, d, c, detail } = b;
    const t = b.t / b.life,
      u = out(t),
      a = (1 - t) ** 1.35;
    let { x, y } = b;
    if (type === 'hit') {
      const heavy = detail.power >= 12;
      const r = heavy ? 1.07 : 0.73;
      const accent = detail.name === 'nova' ? '#a536ff' : c;
      x += d * 0.34;
      y += detail.name === 'sweep' ? 0.37 : detail.name === 'upper' ? 1.28 : 1.02;
      const z = 0.51;
      this.disc(x, y, z, r * 0.6, accent, a * 0.87);
      if (heavy || detail.name === 'pop') {
        this.arc(x, y, z, r * u * 0.7, r * u * 0.68, 0.12, 0, TAU, 0.044 * a, accent, a);
      }
      // Alternate long, short and offset rays. Gravity pulls loose fragments down.
      for (let i = 0; i < (heavy ? 17 : 11); ++i) {
        const h = i * 2.4 + 0.28 * detail.damage,
          s = r * (0.26 + 0.62 * (0.5 + 0.5 * sin(i * 7.1)));
        const dist = 0.035 + u * s;
        const tint = i % 3 === 0 ? WHITE : i % 3 === 1 ? accent : GOLD;
        this.shard(
          x + cos(h) * dist,
          y + sin(h) * dist - 0.12 * t * t,
          z + 0.21 * u * sin(i * 3.7),
          h,
          (0.48 - 0.31 * (i % 2)) * r * a + 0.02,
          0.042 * r * a,
          tint,
          1 - t * t,
        );
      }
      this.star(x, y, z, 0.38 * r * a, WHITE, a, 0.39);
      this.disc(x, y, z, r * 0.19, WHITE, a);
    } else if (type === 'dazed') {
      if (p.stun <= 0) return;
      for (let i = 0; i < 3; ++i) {
        const h = t * 9 + (i * TAU) / 3;
        this.star(
          p.x + 0.41 * cos(h),
          p.y + 2.07 + 0.08 * sin(h),
          0.3 * sin(h),
          0.095,
          i === 1 ? AQUA : '#fff991',
          unit((1 - t) * 6),
          h,
        );
      }
    } else if (type === 'block' || type === 'parry') {
      const perfect = type === 'parry',
        col = perfect ? '#ffda57' : AQUA;
      x += d * 0.48;
      y += 0.96;
      const r = (0.29 + 0.52 * u) * (perfect ? 1 : 0.82);
      this.arc(x, y, 0.36, r * 0.55, r, 0.37, 0, TAU, 0.076 * a, col, 1 - t);
      this.disc(x, y, 0.39, r * 0.93, col, a * 0.75);
      for (let i = -2; i <= 2; i++) {
        const h = i * 0.64;
        this.shard(
          x + d * cos(h) * u * 0.56,
          y + sin(h) * u * 0.76,
          0.47,
          d * h,
          0.39 * a,
          0.036 * a,
          WHITE,
          1 - t,
        );
      }
      if (perfect) this.star(x, y, 0.52, a * 0.44, WHITE, a, 0.1);
    } else if (type === 'pop') {
      this.arc(
        x + d * (0.52 + u * 0.16),
        y + 1.17,
        0.26,
        0.1 + 0.06 * u,
        0.12 + 0.13 * u,
        0.07,
        0,
        TAU,
        0.03,
        c,
        1 - t,
      );
    } else if (type === 'dash') {
      for (let i = 0; i < 4; ++i) {
        const yy = y + 0.36 + i * 0.235;
        this.ribbon(
          (v) => [
            x + d * (u - 0.65 + v * (0.85 - 0.1 * (i % 2))),
            yy + 0.04 * sin(v * PI),
            0.13 + i * 0.08,
          ],
          0.032,
          c,
          a * 0.8,
          false,
          6,
        );
      }
    } else {
      // Kick up a narrow ring of dust on takeoff and landing.
      const r = 0.25 + 0.54 * u;
      this.arc(x, y + 0.045, 0, r, 0.012, r * 0.67, 0, TAU, 0.032, WHITE, 0.61 * a);
      for (let i = 0; i < 7; ++i) {
        const h = i * 2.4;
        this.disc(
          x + cos(h) * r,
          y + 0.055 + 0.13 * u * abs(sin(i * 7)),
          sin(h) * 0.42,
          0.13 + 0.04 * u,
          '#ffe2be',
          0.34 * a,
        );
      }
    }
  }

  // Hakai draws spirals into a dark core before releasing the violet helix.
  nova(p, other, m) {
    const d = p.dir,
      x = p.x + d * 0.57,
      y = p.y + 1.15;
    const t = m.age - m.start,
      charge = unit(m.age / m.start),
      a = unit(1 - t / 0.43);
    const phase = m.age * 16,
      r = (0.055 + 0.24 * charge) * a;
    const violet = '#9628ff',
      lilac = '#efa2ff';
    this.disc(x, y, 0.29, r * 2.25, violet, 0.91 * a);
    for (let i = 0; i < 3; ++i) {
      const h = phase + (i * TAU) / 3;
      this.ribbon(
        (v) => {
          const rad = r * (1 + v * 1.43);
          return [x + cos(h + v * 3.45) * rad, y + sin(h + v * 3.45) * rad, 0.29 + sin(h) * 0.12];
        },
        0.058,
        i === 0 ? lilac : violet,
        a,
      );
    }
    this.disc(x, y, 0.31, r, '#270054', a, false);
    this.arc(x, y, 0.32, r, r, 0.06, phase, TAU, 0.05, lilac, a);
    this.star(x, y, 0.34, 0.15 * charge, WHITE, a, phase * 0.33);
    if (t < 0) return;
    const length = (m.landed ? min(4.6, abs(other.x - x)) : 4.03) * out((t + 0.035) / 0.11);
    const rise = m.landed ? max(-0.65, min(0.7, other.y - p.y)) : 0;
    for (let i = 0; i < 4; i++) {
      this.ribbon(
        (v) => {
          const h = v * 8.5 - phase + i * PI * 0.5,
            w = (0.095 + 0.3 * v) * a;
          return [x + d * length * v, y + rise * v + cos(h) * w, 0.21 + sin(h) * w];
        },
        i % 2 ? 0.087 : 0.146,
        i % 2 ? lilac : violet,
        a,
        false,
        39,
      );
    }
    this.ribbon((v) => [x + d * length * v, y + rise * v, 0.22], 0.12, WHITE, a, false, 9);
  }
  sonic(p, other, m) {
    const loud = m.name === 'loud' || m.name === 'meow',
      stun = m.name === 'stun',
      d = p.dir;
    const x = p.x + 0.48 * d,
      y = p.y + 1.26,
      time = m.age / m.start;
    const range = min(loud ? 3.62 : stun ? 3.38 : 2.52, max(0.81, abs(x - other.x) + 0.08));
    const n = loud ? 4 : stun ? 3 : 2;
    const c = m.name === 'meow' ? '#ffe681' : stun ? '#15fadc' : loud ? '#f575ff' : '#a2baff';
    const a = unit((m.dur - m.age) / 0.17);
    this.disc(x, y, 0.2, 0.26 * unit(time), c, a * 0.68);
    for (let i = 0; i < n; ++i) {
      const t = unit((time - 0.18 - i * 0.22) / 1.27);
      if (!t) continue;
      const px = x + d * range * out(t) * (1 - i * (loud ? 0.235 : stun ? 0.32 : 0.52));
      const r = (0.1 + t * (loud ? 0.74 : stun ? 0.63 : 0.4)) * (1 - i * 0.14);
      if (stun) {
        this.ribbon(
          (v) => {
            const h = TAU * v,
              rr = r * (1 + 0.095 * cos(h * 10));
            return [px + rr * 0.47 * cos(h), y + rr * sin(h), 0.4 + rr * 0.4 * sin(h)];
          },
          0.05,
          c,
          a,
          true,
          60,
        );
      } else {
        this.arc(
          px,
          y,
          0.39,
          r * 0.38,
          r,
          r * 0.37,
          0,
          TAU,
          loud ? 0.059 : 0.036,
          i % 2 ? '#ffdbff' : c,
          a,
        );
      }
    }
    if (loud || stun) {
      for (const sign of [-1, 1])
        this.ribbon(
          (v) => [x + d * range * v * unit(time), y + sign * (0.18 + v * 0.55), 0.19],
          0.045,
          c,
          a * 0.7,
        );
    }
  }
  fighter(p, other) {
    const m = p.move,
      d = p.dir,
      x = p.x,
      y = p.y,
      c = p.pet.color;
    if (p.charge) {
      const q = unit(p.charge / 0.33);
      for (let i = 0; i < 3; i++) {
        const h = p.charge * 16 + (TAU * i) / 3,
          r = 0.34 - q * 0.21;
        this.arc(
          x + d * 0.48,
          y + 1.23,
          0.22,
          r,
          r,
          0.15,
          h,
          1.55,
          0.037,
          q > 0.93 ? '#fa85ff' : c,
          0.78,
        );
      }
    }
    if (!m) return;
    const { name, age, start } = m,
      t = age - start,
      a = unit((m.dur - age) / 0.17);
    if (name === 'nova') return this.nova(p, other, m);
    if (['honk', 'loud', 'stun', 'meow'].includes(name)) return this.sonic(p, other, m);
    if (name === 'pop') return; // Each bubble is bound to its own live projectile.
    if (name === 'blitz') {
      for (let i = 0; i < 3; i++) {
        const h = t - i * 0.133;
        if (h < -0.054 || h > 0.16) continue;
        const k = (h + 0.054) / 0.214;
        const side = i === 1 ? -1 : 1;
        this.arc(
          x + d * 0.55,
          y + 1,
          0.48,
          0.36 * d,
          0.5,
          0.09,
          side * (4 * k - 2.93),
          side * 2.2,
          0.091,
          i === 2 ? WHITE : '#ff69cb',
          sin(k * PI),
        );
      }
      for (let i = 0; i < 4; ++i) {
        this.ribbon(
          (v) => [
            x - d * (1 - v) * (0.93 + 0.14 * i),
            y + 0.46 + i * 0.23 + 0.076 * sin(age * 23 + v * 5),
            -0.15,
          ],
          i % 2 ? 0.051 : 0.027,
          i % 2 ? c : '#ff65c7',
          a * 0.78,
        );
      }
    } else if (name === 'leap') {
      const h = 3.64 - age * 11.4;
      for (let i = 0; i < 2; i++) {
        const r = 0.79 + i * 0.16;
        this.arc(
          x,
          y + 0.94,
          0.09,
          d * r,
          r,
          0.36,
          h - i * 0.64,
          3.96,
          i ? 0.036 : 0.125,
          i ? '#ffffaa' : GOLD,
          a,
        );
        this.star(
          x + d * r * cos(h - i * 0.64),
          y + 0.94 + r * sin(h - i * 0.64),
          0.38,
          0.105,
          WHITE,
          a,
          h,
        );
      }
    } else if (name === 'counter') {
      if (t < 0) {
        const r = 0.68 + 0.09 * sin(age * 8);
        for (let i = 0; i < 4; i++)
          this.arc(
            x + d * 0.36,
            y + 1,
            0.32,
            r * 0.65,
            r,
            0.35,
            age * 5 + (PI * i) / 2,
            1.44,
            0.065,
            c,
            0.91,
          );
      } else {
        const scale = (m.boost ? 1.26 : 1) * out((t + 0.022) / 0.105);
        for (const sign of [-1, 1])
          this.ribbon(
            (v) => [
              x + d * (0.38 + (1.33 * v + t * 0.65) * scale),
              y + 0.98 + sign * (v - 0.5) * 1.33 * scale,
              0.39 + 0.14 * sin(v * PI),
            ],
            0.175,
            '#ff2951',
            a,
          );
      }
    } else if (name === 'rush') {
      // Paired pink waves curl back over a spray of bright droplets.
      for (let i = 0; i < 3; i++) {
        this.ribbon(
          (v) => [
            x + d * (0.45 - v * (1.12 + i * 0.27)),
            y + 0.12 + i * 0.096 + (0.08 + i * 0.055) * cos(v * 6 + age * 18) + v * v * 0.52,
            0.28 - i * 0.21,
          ],
          0.115 - i * 0.022,
          i === 1 ? '#ffe6fa' : c,
          a * 0.86,
        );
      }
      for (let i = 0; i < 11; i++) {
        const q = (age * 2.85 + i * 0.382) % 1,
          r = 0.054 * (1 - q) + 0.016;
        this.disc(
          x - d * (0.21 + q * 1.46),
          y + 0.15 + (0.42 + 0.56 * abs(sin(i))) * sin(q * PI),
          0.3,
          r,
          i % 2 ? '#ffd0ed' : c,
          (1 - q) * a,
          false,
        );
      }
      this.arc(x, y + 0.65, 0.17, d * 0.74, 0.68, 0.25, -1.67, 2.65, 0.071, '#ff85c5', a);
    } else if (name === 'slam') {
      if (t < 0) {
        for (let i = 0; i < 5; i++) {
          const u = i * 0.26 - 0.52;
          this.ribbon(
            (v) => [x + u - d * 0.25 * v, y + 0.11 + v * (0.77 + 0.23 * sin(i)), 0.09],
            0.046,
            c,
            0.81 * unit((age - 0.09) * 4),
            false,
            6,
          );
        }
      } else {
        const s = out((t + 0.04) / 0.28);
        this.arc(x, 0.11, 0, 2.52 * s, 0.04, 1.11 * s, 0, TAU, 0.111, c, a);
        for (let i = 0; i < 13; ++i) {
          const u = (i / 12) * 2 - 1;
          const h = (0.34 + 0.4 * abs(sin(i * 2))) * s;
          const dx = x + u * 2.4 * s;
          this.shard(dx, h * 0.49, 0.5 + 0.23 * cos(i), PI * 0.5 - u * 0.75, h, 0.13 * a, c, a);
          this.star(dx, h + 0.12 + 0.17 * sin(i), 0.41, 0.095, WHITE, a, u);
        }
      }
    } else if (t > -0.067 && t < 0.16) {
      const q = (t + 0.067) / 0.227,
        low = name === 'sweep',
        up = name === 'upper';
      const h = (up ? 1 : -1) * (q * 3.4 - 2.87);
      this.arc(
        x + d * 0.39,
        y + (low ? 0.29 : 1.02),
        0.4,
        d * 0.53,
        low ? 0.18 : up ? 0.74 : 0.42,
        0.12,
        h,
        up ? 1.91 : -1.91,
        name === 'heavy' ? 0.08 : 0.046,
        c,
        0.79 * sin(q * PI),
      );
    }
  }
  bubble(shot) {
    const { x, y, dir: d, age } = shot,
      r = 0.172 + 0.015 * sin(age * 19),
      z = 0.18;
    const c = shot.p.pet.color;
    this.ribbon(
      (v) => [x - d * (1 - v) * 0.57, y + 0.038 * sin(8 * v - age * 21), z],
      0.071,
      c,
      0.8,
      false,
      11,
    );
    this.disc(x, y, z, r * 1.72, '#ffd438', 0.72);
    this.disc(x, y, z, r, '#ffae31', 0.76, false);
    this.arc(x, y, z, r, r, 0.045, 0, TAU, 0.034, c, 1);
    this.arc(x, y, z, r * 0.7, r * 0.7, 0.025, 1.66, 1.4, 0.039, WHITE, 1);
    this.star(x + r * 0.71, y + r * 0.59, z, 0.064, WHITE, 0.98, age * 2);
  }
  update(dt, match) {
    this.ink.count = this.light.count = 0;
    if (match && match.winner == null) {
      const [p, b] = match.players;
      this.fighter(p, b);
      this.fighter(b, p);
      for (const s of match.shots) this.bubble(s);
      for (let i = this.bursts.length - 1; i >= 0; i--) {
        const event = this.bursts[i];
        if (event.t >= event.life) this.bursts.splice(i, 1);
        else {
          this.burst(event);
          event.t += dt;
        }
      }
    }
    this.ink.commit();
    this.light.commit();
  }
}
