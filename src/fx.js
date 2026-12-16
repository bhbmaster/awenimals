// Combat effects in world space. Both meshes stay allocated through the match.
// Depth testing lets an arc pass behind a fighter and emerge on the other side.
import * as T from 'three';
import { moves } from './moves.js';
import { arsenal, beam } from './arsenal.js';
import { artByName } from './arts.js';
import { drawArt, drawArtShot } from './artFX.js';
import { drawArc, drawFlip, chargeShot, impactShot, drawShot } from './arcfx.js';
import { BarkleighFX, isToy } from './barkleighFX.js';
import { drawWildMove, WildShots } from './wildFX.js';
import { drawRumi } from './rumiToys.js';
import { drawLasers } from './rumiFX.js';
import { drawSuper } from './superfx.js';
import { drawRally } from './rallyfx.js';
import { drawClash, drawFetch, drawReturn } from './clash-fx.js';
import { elemental, drawElementCast, drawElementHit } from './elements.js';

const { sin, cos, PI, abs, min, max } = Math;
const TAU = 2 * PI,
  WHITE = '#fffdf4',
  GOLD = '#ffd38a',
  AQUA = '#91ebff',
  ICE = '#bfe7ff',
  ROSE = '#ff939d',
  FOAM = '#d9ffff';
const kits = new Map(moves.flatMap((kit) => Object.values(kit).map((v) => [v.name, v])));
for (const { range } of arsenal) kits.set(range.name, range);
for (const [name, art] of artByName) kits.set(name, art);
const prism = ['#ff86c9', '#ffb35f', '#fff099', '#70f4c8', '#78cfff', '#c695ff'];
const beats = (name) => kits.get(name)?.gap ?? (name === 'flurry' ? 0.115 : 0.133);
const startsLow = (name) => name === 'sweep' || name === 'slam' || kits.get(name)?.low;
const unit = (n) => max(0, min(1, n));
const out = (t) => 1 - (1 - unit(t)) ** 3;
// Peak intensity coincides with contact. A short lead gives the eye time to track the arc.
const pulse = (time, lead = 0.075, tail = 0.18) =>
  time < 0 ? unit(1 + time / lead) : unit(1 - time / tail);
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
      opacity: glow ? 0.48 : 0.86,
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
    this.wild = new WildShots(scene);
    this.motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  }
  resetPlush() {
    if (this.plush) {
      this.plush.count = 0;
      this.plush.visible = false;
    }
  }
  clear() {
    this.barkleigh?.clear();
    this.wild.clear();
    this.resetPlush();
    this.bursts.length = this.ink.count = this.light.count = 0;
    this.ink.commit();
    this.light.commit();
  }
  dispose() {
    this.clear();
    if (this.plush) {
      this.plush.removeFromParent();
      this.plush.geometry.dispose();
      this.plush.material.dispose();
      this.plush.dispose();
      this.plush = null;
    }
    this.wild.dispose();
    this.barkleigh?.dispose();
    this.barkleigh = null;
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
      this.light.tri(left, p, l, WHITE, 0.08 * a, 0.56 * a, 0.08 * a);
      this.light.tri(l, p, q, WHITE, 0.08 * a, 0.56 * a, 0.56 * a);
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
  glint(x, y, z, r, c, a) {
    this.disc(x, y, z, r * 2.2, c, 0.6 * a);
    this.disc(x, y, z, r * 0.56, WHITE, a, false);
  }

  // Ballistic droplets, dust and flecks follow stable trajectories even during hit stop.
  spray(x, y, dir, t, span, height, c, count = 11, ice = false) {
    if (t <= 0 || t >= 1) return;
    for (let i = 0; i < count; i++) {
      const v = unit(1.4 * t - (i % 4) * 0.098);
      if (!v || v === 1) continue;
      const speed = span * (0.65 + 0.33 * cos(i * 8.14));
      const h = height * (0.6 + 0.4 * sin(i * 2.4));
      const dx = x + dir * v * speed, dy = y + 4 * h * v * (1 - v);
      const z = 0.13 + sin(i * 5.5) * 0.54 * v;
      const r = 0.018 + 0.024 * (0.5 + cos(i * 5) * 0.5);
      const a = unit((1 - v) * 3) * unit(v * 12);
      if (ice) {
        this.shard(dx, dy, z, i + v * 5, r * 3.5, r * 0.6, c, 0.85 * a);
      } else {
        this.disc(dx, dy, z, r, c, a * 0.7, false);
        this.disc(dx - r * 0.26, dy + r * 0.3, z, r * 0.63, WHITE, a);
      }
    }
  }

  // Air swept backward by the moving body. Keep the wind below the eyes.
  wake(p, y, span, rise, c, a, dir = p.dir) {
    if (a <= 0) return;
    for (let i = 0; i < 3; i++) {
      this.ribbon(
        (v) => [
          p.x - dir * (0.13 + v * span * (1 - 0.17 * i)),
          y + rise * v * v + (0.10 + 0.06 * v) * i + 0.07 * sin(v * PI),
          0.27 - i * 0.18,
        ],
        0.035 - i * 0.008, i === 1 ? WHITE : c, a, false, 10,
      );
    }
  }

  onEvent(type, p, detail) {
    if (type === 'finish') {
      this.clear();
      return;
    }
    const hit = type === 'hit';
    const life = hit
      ? detail.power >= 12 ? 0.32 : 0.22
      : { clash: detail?.duration ?? 0.48, fetch: 0.39, block: 0.2, parry: 0.34, jump: 0.24, land: 0.23, dash: 0.21, pop: 0.14, evade: 0.23, heal: 0.36 }[type];
    if (!life) return;
    if (this.bursts.length >= 32) this.bursts.shift();
    if (hit) {
      for (const b of this.bursts) {
        if (b.type === 'element' && b.p === p && b.detail.name === 'freeze' && !b.release) {
          b.stun = b.t;
          b.life = b.t + .29;
        }
      }
      if (elemental(detail.name)) {
        // Preserve the struck fighter, even if the caster cancels into a new
        // move. Armor can absorb the stun but still earns a short impact.
        const linger = detail.name === 'lightning' ? .12 : .29;
        this.bursts.push({ type: 'element', p, t: 0, life: p.stun + linger, stun: p.stun, detail });
        return;
      }
    }
    const d = hit ? -(detail.dir ?? detail.by.dir) : type === 'dash' ? Math.sign(p.vx) : p.dir;
    const c = hit ? detail.by.pet.color : p.pet.color;
    const y = p.y + (type === 'pop' ? (startsLow(p.move?.name) ? 0.42 : 1.17) : 0);
    this.bursts.push({ type, p, x: p.x, y, d, c, life, t: 0, detail });
    if (hit && ['stun', 'tilt', 'glare'].includes(detail.name))
      this.bursts.push({ type: 'dazed', p, c, life: p.stun, t: 0 });
  }
  burst(b, rigs) {
    if (b.type === 'element') return drawElementHit(this, b, rigs?.[b.p.side]);
    if (b.type === 'clash') return drawClash(this, b, rigs);
    if (b.type === 'fetch') return drawFetch(this, b);
    const { p, type, d, c, detail } = b;
    const t = b.t / b.life, u = out(t), a = (1 - t) ** 1.35;
    let { x, y } = b;
    if (type === 'hit') {
      const { power, name, damage } = detail;
      const heavy = power >= 12;
      const r = heavy ? 0.84 : 0.54;
      const palette = arsenal[detail.by.id];
      const projectile = name === palette.range.name || isToy(name);
      const accent = artByName.get(name)?.color ??
        (name === 'nova' ? '#ab62ff' : name === beam.name ? AQUA : projectile ? palette.colors[0] : c);
      x += d * 0.36;
      y += startsLow(name) ? 0.39 : ['upper', 'breaker', 'snap', 'peek', 'flap', 'offer'].includes(name) ? 1.24 : 0.97;
      const z = 0.52;
      this.disc(x, y, z, r * 0.47, accent, a * 0.65);
      if (projectile) impactShot(this, x, y, d, u, a, palette.colors);
      if (['bubble', 'pop', 'chorus'].includes(name)) {
        this.arc(x, y, z, 0.23 + u * 0.21, 0.21 + u * 0.17, 0.12, 0, TAU, 0.019 * a, accent, a);
      }
      // Most flecks carry the strike's momentum, with a couple breaking off backward.
      for (let i = 0; i < (heavy ? 12 : 7); ++i) {
        const h = sin(i * 7.7 + damage) * 1.33 + (i < 2 ? PI : 0);
        const speed = r * (0.67 + 0.3 * sin(i * 5.1));
        const range = 0.045 + u * speed;
        this.shard(
          x - d * cos(h) * range,
          y + sin(h) * range - 0.11 * t * t,
          z + 0.18 * u * sin(i * 3.7),
          -d * h,
          (0.29 - 0.18 * (i % 2)) * r * a + 0.018,
          0.019 * r * a,
          i % 3 === 0 ? WHITE : i % 3 === 1 ? accent : GOLD,
          1 - t * t,
        );
      }
      this.glint(x, y, z, r * 0.16, WHITE, a);
    } else if (type === 'dazed') {
      if (p.stun <= 0) return;
      for (let i = 0; i < 3; ++i) {
        const h = t * 9 + (i * TAU) / 3;
        this.arc(p.x, p.y + 1.99, 0, 0.38, 0.065, 0.32, h, 1.1, 0.018, c, unit((1 - t) * 5));
      }
    } else if (type === 'block' || type === 'parry') {
      const perfect = type === 'parry', col = perfect ? GOLD : AQUA;
      x += d * 0.49;
      y += p.duck || (p.guard && p.pet.id === 'micky') ? 0.57 : 0.93;
      const r = (0.22 + 0.47 * u) * (perfect ? 1 : 0.82);
      this.arc(x, y, 0.36, r * 0.51, r, 0.37, 0, TAU, 0.043 * a, col, 1 - t);
      this.disc(x, y, 0.39, r * 0.8, col, a * 0.43);
      for (let i = -2; i <= 2; i++) {
        const h = i * 0.63;
        this.shard(x + d * cos(h) * u * 0.48, y + sin(h) * u * 0.55, 0.47, d * h, 0.21 * a, 0.016 * a, WHITE, 1 - t);
      }
      if (perfect) this.arc(x, y, 0.34, r * 0.67, r * 1.14, 0.4, 0, TAU, 0.015, WHITE, a);
    } else if (type === 'evade') {
      // Let the slipped blow pass through a pair of fine air currents above the duck.
      for (const s of [-1, 1])
        this.arc(x, y + 1.02, 0, 0.72 * d, 0.16, 0.4, 0.25 + s * t * 2, 2.32, 0.025, ICE, a);
    } else if (type === 'heal') {
      const h = 2.4 * p.purr;
      this.glint(x + 0.54 * cos(h), y + 0.45 + 0.83 * t, 0.33 + 0.23 * sin(h), 0.057, GOLD, sin(t * PI));
    } else if (type === 'pop') {
      this.arc(x + d * (0.55 + u * 0.16), y, 0.26, 0.09 + 0.06 * u, 0.11 + 0.1 * u, 0.07, 0, TAU, 0.019, c, 1 - t);
    } else if (type === 'dash') {
      this.wake(p, y + 0.38, 0.97 + 0.18 * u, 0.05, c, 0.65 * a, d);
    } else {
      for (let i = 0; i < 8; ++i) {
        const h = i * 2.4;
        this.disc(x + cos(h) * (0.23 + 0.44 * u), y + 0.055 + 0.13 * u * abs(sin(i * 7)),
          sin(h) * 0.38, 0.13 + 0.05 * u, '#fbe6c7', 0.43 * a);
      }
    }
  }
  // A set of pressure fronts follows each contact, including the second beat.
  voice(p, other, m) {
    const { name, age, start } = m;
    const { dir: d, pet } = p;
    const spec = kits.get(name);
    const range = spec?.stats[2] ?? { honk: 3.15, loud: 4.1, stun: 3.85, meow: 4.15 }[name];
    const quiet = name === 'honk';
    const wobble = name === 'stun' || name === 'question';
    const roar = name === 'roar';
    const x = p.x + 0.51 * d, y = p.y + (roar ? 1.05 : 1.2);
    const span = min(range - 0.5, max(0.62, abs(x - other.x)));
    const tint = { honk: '#b0bdff', loud: '#f597ff', echo: '#b597ff', roar: GOLD }[name] ?? pet.color;
    const n = quiet ? 2 : roar ? 5 : 3;
    if (roar && age < start) {
      // Low, contracting ripples build up under the loaf before he roars.
      const t = age / start;
      this.arc(p.x, p.y + 0.065, 0, 1 - 0.53 * t, 0.021, 0.58, 0, TAU, 0.029, GOLD, sin(t * PI));
    }
    for (let beat = 0; beat < (spec?.hits ?? 1); beat++) {
      const t = age - start - beat * beats(name);
      const a = pulse(t, min(0.14, start), spec?.gap ?? (roar ? 0.44 : 0.33));
      if (!a) continue;
      const flip = beat ? -1 : 1;
      this.glint(x, y, 0.27, 0.11, tint, a);
      for (let i = 0; i < n; ++i) {
        const v = out((t + min(0.11, start) - i * 0.019) / min(0.16, start * 1.35));
        if (!v) continue;
        const px = x + d * span * v * (1 - i * 0.83 / n);
        const r = (0.09 + v * (quiet ? 0.32 : roar ? 0.77 : 0.56)) * (1 - (i / n) * 0.52);
        const c = i === 1 ? WHITE : tint;
        if (wobble) {
          this.ribbon(
            (z) => {
              const h = TAU * z;
              const w = r * (1 + 0.065 * cos(8 * h + age * 19));
              return [px + w * (0.41 * cos(h) + flip * 0.21 * sin(h)), y + w * sin(h), 0.22 + w * 0.42 * cos(h)];
            },
            0.031, c, 0.84 * a, true, 48,
          );
        } else {
          this.arc(px, y, 0.21, r * (roar ? 0.5 : 0.35), r, 0.28, 0, TAU,
            quiet ? 0.021 : 0.033, c, a, name === 'echo' ? flip * d * 0.18 : 0);
        }
      }
      if (roar || name === 'meow') {
        for (const s of [-1, 1])
          this.ribbon((v) => [
            x + d * span * out((t + 0.11) / 0.16) * v,
            y + s * (0.05 + v * (roar ? 0.68 : 0.44) + 0.085 * sin(9 * v - age * 17)),
            0.22 + 0.16 * sin(v * 9),
          ], roar ? 0.04 : 0.02, tint, a * 0.78);
      }
    }
  }
  // Stares originate at the face and hold for one short beat. Keep eyes visible.
  look(p, m) {
    const { x, y, dir: d, pet } = p;
    const t = m.age - m.start;
    const a = pulse(t, m.start, 0.23);
    if (!a) return;
    const v = out((t + 0.1) / 0.17);
    if (m.name === 'peek') {
      // A pair of gulls bank above the long reach, out of the eye line.
      const f = m.age / m.dur;
      for (let i = 0; i < 2; i++) {
        const cx = x + d * (0.57 + 1.9 * f - 0.38 * i);
        const cy = y + 1.94 + 0.41 * f + 0.14 * i;
        const rise = 0.14 * cos(9 * f + i);
        for (const s of [-1, 1])
          this.ribbon((q) => [
            cx + s * 0.18 * q, cy + rise * q + 0.05 * sin(PI * q), -0.23 - 0.2 * i + s * q * 0.1,
          ], 0.042, i ? pet.color : WHITE, a, false, 8);
      }
      this.arc(x + d * (0.41 + v * 0.84), y + 1.2, 0.18, 0.24 * d, 0.42, 0.18,
        -1.21, 2.42, 0.025, pet.color, a);
    } else if (m.name === 'tilt') {
      for (const side of [-1, 1])
        this.arc(x + d * (0.48 + 0.57 * v), y + 1.26, 0.21, 0.31, 0.35, 0.13,
          v * 1.4 + (side === 1 ? 0 : PI), 1.94, 0.033, pet.color, a, 0.56 * d);
    } else {
      const dx = x + d * (0.37 + v * 0.46);
      this.shard(dx, y + 1.16, 0.48, -0.095 * d, 0.93 * v, 0.021, ROSE, a);
      this.glint(dx + d * 0.32, y + 1.13, 0.48, 0.084, ROSE, a);
    }
  }
  watch(p, m) {
    const { x, y, dir: d, pet } = p;
    const t = m.age - m.start;
    if (m.name === 'silent') {
      // A quiet, flat pressure front. The leading edge follows the low hit.
      const a = pulse(t, 0.14, 0.33);
      const f = out((t + 0.089) / 0.175);
      const span = kits.get(m.name).stats[2] * f;
      for (let i = 0; i < 2; i++)
        this.arc(x + 0.35 * d, y + 0.14, 0, d * span * (1 - 0.2 * i), 0.13, 0.51 + f,
          -1.5, 3, 0.032, i ? pet.color : ICE, 0.86 * a);
      return;
    }
    const a = pulse(t, m.start, 0.22);
    const radius = m.boost ? 0.53 + 0.57 * out((0.1 + t) / 0.18) : 0.83 - 0.39 * unit(m.age / m.start);
    for (const s of [-1, 1]) {
      const cx = x + d * (0.52 + (m.boost ? radius * 0.69 : 0));
      this.arc(cx, y + 1.25, 0, radius * d, s * radius * 0.45, 0.37,
        0.17, PI - 0.34, 0.029, m.boost ? GOLD : pet.color, a);
    }
  }
  rainbow(p, m) {
    const { x, y, dir: d } = p;
    const spin = m.name === 'prism';
    const a = unit(m.age / 0.1) * unit((m.dur - m.age) / 0.23);
    // Fixed hues on a moving helix avoid cycling the brightness of the scene.
    prism.forEach((c, i) => {
      this.ribbon((v) => {
        const h = TAU * i / prism.length + m.age * 9 - v * 4.3;
        const r = 0.41 + 0.29 * v;
        return spin
          ? [x + d * r * cos(h), y + 0.59 - 0.45 * v, r * sin(h)]
          : [x + d * (0.48 - 2.31 * v), y + 0.71 + r * sin(h), r * cos(h)];
      }, 0.052, c, a * 0.83, false, 18);
    });
  }

  dance(p, other, m) {
    const { x, y, dir: d, pet } = p;
    const { name, age, start } = m;
    const spec = kits.get(name);
    const count = spec?.hits ?? 3;
    for (let i = 0; i < count; i++) {
      const t = age - start - i * (spec?.gap ?? 0.2);
      const a = pulse(t, 0.105, 0.19);
      if (!a) continue;
      const v = unit((t + 0.1) / 0.26);
      const side = i % 2 ? 1 : -1;
      const c = side === 1 ? AQUA : pet.color;
      if (name === 'dance') {
        // A floor ripple lifts into a vertical wave as it reaches the rival.
        const travel = min(3.32, abs(x - other.x)) * out(v);
        this.arc(x + d * travel, y + 0.07, 0, 0.79 * d, 0.061, 0.64, 0, TAU, 0.041, c, a);
        for (let j = 0; j < 4; j++) {
          const h = (0.35 + 0.78 * sin((j + 1) * PI / 5)) * out(v);
          this.shard(x + d * (travel + (j - 1.5) * 0.19), y + 0.11 + h / 2, 0.26,
            PI * 0.5, h, 0.032, c, 0.74 * a);
        }
      } else if (name === 'shuffle') {
        this.wake(p, y + 0.12, 1.28, 0.17, c, a);
        this.arc(x, y + 0.09, 0, d * (0.74 + 0.55 * v), 0.081, 0.62, v * 2.8, 4.18, 0.034, c, a);
      } else {
        const kick = name === 'disco';
        const cy = y + (kick ? 0.68 : 1.12);
        this.arc(x + 0.36 * d, cy, 0.21, d * 0.69, side * (kick ? 0.65 : 0.41),
          0.34, v * 2.18 - 1.86, 1.95, 0.039, c, a);
        if (kick) {
          this.spray(x, cy, -d, v, 1.46, 0.67, i % 2 ? GOLD : c, 6, true);
          this.wake(p, y + 0.2, 1.18, 0.46, c, a * 0.67);
        }
      }
    }
  }
  emmy(p, m) {
    const { x, y, dir: d } = p;
    const { name, age, start } = m;
    const t = age - start, c = '#ffa0d8';
    if (name === 'rebound') {
      const a = unit(age / 0.14) * unit((m.dur - age) / 0.25);
      const beat = 0.5 + 0.5 * cos(TAU * t / beats(name));
      // Twin coils open up with each turn, exposing her face and tucked nubs.
      for (let i = 0; i < 2; i++)
        this.ribbon((v) => {
          const h = age * 19 - v * 6.9 + i * PI;
          const r = 0.33 + v * (0.39 + 0.12 * beat);
          return [x + d * r * cos(h), y + 0.12 + v * 0.91 + 0.17 * cos(h), r * sin(h)];
        }, 0.034 + 0.019 * beat, i ? c : '#e2c4ff', 0.88 * a, false, 38);
      this.wake(p, y + 0.29, 1.1, 0.17, c, a * 0.68);
      return;
    }
    const blitz = name === 'blitz';
    const count = blitz ? 3 : name === 'spring' ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const time = t - i * beats(name);
      const a = pulse(time, 0.12, blitz ? 0.145 : 0.2);
      if (!a) continue;
      const v = unit((time + 0.12) / 0.24);
      const h = blitz ? (i % 2 ? -1 : 1) : 1;
      if (name === 'spring') {
        // A small foot ring marks each push from the ground. The second arc turns up.
        const r = (0.23 + v * 0.52) * (i ? 1.17 : 1);
        this.arc(x - d * v * 0.51, 0.052, 0, r, 0.015, r * 0.63, 0, TAU, 0.027, c, a);
        this.arc(x, y + 0.66, 0.13, d * 0.67, 0.65 + i * 0.2, 0.36,
          v * 2.14 - 3.04 + i * 0.66, 2.54, 0.045, i ? '#e2c4ff' : c, a);
      } else {
        this.arc(x + d * 0.29, y + 0.77, 0.14, d * 0.46, 0.51, 0.35,
          h * (2.6 * v - 2.62), h * 2.05, 0.049, c, a);
        this.wake(p, y + 0.46, 0.94 + v * 0.35, blitz ? 0.065 : -0.4, c, a * 0.83);
      }
    }
  }
  rewind(p, m) {
    const { dir: d, pet, x, y } = p;
    const turn = kits.get(m.name).retreat;
    const retreat = m.age < turn;
    const a = retreat ? sin(PI * m.age / turn) : pulse(m.age - m.start, m.start - turn, 0.21);
    const face = retreat ? -d : d;
    this.wake(p, y + 0.68, retreat ? 0.9 : 1.39, 0.09, pet.color, a, face);
    for (let i = 0; i < 2; i++)
      this.arc(x + face * (0.21 + i * 0.16), y + 0.99, 0.07,
        face * 0.45, 0.64, 0.31, -1.29, 2.58, 0.035, pet.color, a * (1 - 0.43 * i));
  }

  kabosu(p, m) {
    const { x, y, dir: d } = p;
    const t = m.age - m.start;
    const a = pulse(t, m.start, 0.25);
    if (m.name === 'curl') {
      const h = 0.41 - t * 9;
      this.ribbon((v) => {
        const q = h + v * 4.45;
        const r = 1.51 - 1.06 * v;
        return [x + d * r * cos(q), y + 0.24 + 0.13 * cos(q) + v * 0.19, 0.61 * sin(q)];
      }, 0.061, GOLD, a, false, 32);
    } else if (m.name === 'wow') {
      this.wake(p, y + 0.42, 1.63, 0.12, GOLD, a);
      this.arc(x + d * 0.36, y + 0.85, 0.11, d * 0.46, 0.58, 0.33, -1.3, 2.65, 0.048, GOLD, a);
      this.spray(x - 0.21 * d, y + 0.04, -d, m.age / 0.38, 1.19, 0.25, GOLD, 7);
    } else {
      const twice = m.name === 'orbit';
      for (let i = 0; i <= Number(twice); i++) {
        const time = t - i * beats(m.name);
        const opacity = pulse(time, twice ? 0.165 : 0.225, 0.29);
        const h = -time * 12.3;
        for (let j = 0; j < 2; j++) {
          const r = 0.89 + j * 0.13;
          this.arc(x, y + 0.86, 0, d * r, r * (twice ? 0.72 : 1), 0.49,
            h - j * 0.39, 3.47, j ? 0.018 : 0.058, j ? WHITE : GOLD,
            opacity, twice ? d * (i ? 0.68 : -0.68) : 0);
        }
      }
    }
  }

  // A low brushed-metal rim turns beneath Tardar Sauce. Flecks spiral inwards.
  vacuum(p, m) {
    const { x, y, dir: d } = p;
    const a = unit(m.age / 0.09) * unit((m.dur - m.age) / 0.16);
    const r = 0.65 * a;
    const at = (angle, h, radius = r) => [x + radius * cos(angle), y + h, radius * sin(angle)];
    let last = at(0, 0.16), base = at(0, 0.035), rim = at(0, 0.169, r * 0.83);
    for (let i = 1; i <= 32; ++i) {
      const h = (i * TAU) / 32;
      const top = at(h, 0.16), bot = at(h, 0.035), lid = at(h, 0.169, r * 0.83);
      const shine = cos(h * 3 - m.age * 8) ** 4;
      this.ink.tri([x, y + 0.169, 0], rim, lid, '#38445e', a);
      this.ink.tri(last, top, rim, '#8994a8', a);
      this.ink.tri(top, rim, lid, '#8994a8', a);
      this.light.tri(top, rim, lid, ICE, a * shine, 0, a * shine);
      if (h <= PI) {
        const color = i % 8 === 0 ? '#687489' : '#192438';
        this.ink.tri(last, base, top, color, a);
        this.ink.tri(top, base, bot, color, a);
      }
      rim = lid;
      last = top;
      base = bot;
    }
    this.arc(x, y + 0.15, 0, r, 0, r, 0, PI, 0.025, '#e3ecfb', a);
    this.glint(x + d * r * 0.61, y + 0.09, r * 0.82, 0.046, AQUA, a);
    for (let i = 0; i < 11; i++) {
      const v = (i * 0.371 + m.age * 2.8) % 1;
      const angle = i * 2.4 + v * 1.78;
      const scale = 1.51 - 1.05 * v;
      this.disc(x + scale * cos(angle), y + 0.07 + 0.1 * (1 - v), 0.65 * sin(angle), 0.037, GOLD,
        sin(PI * v) * a * 0.8, false);
    }
  }

  refuse(p, m) {
    const { x, y, dir: d } = p;
    const t = m.age - m.start, wide = m.name === 'refuse';
    if (t < 0) {
      const q = m.age / m.start;
      for (let i = 0; i < 3; i++)
        this.arc(x + d * 0.21, y + 0.88, 0, 0.63, 0.81, 0.49, m.age * 5 + i * TAU / 3,
          1.74, 0.018 + 0.02 * q, ROSE, q, wide ? 0.47 * d : 0);
      return;
    }
    const a = pulse(t, 0.01, wide ? 0.4 : 0.27);
    const s = out((t + 0.052) / 0.145) * (m.boost ? 1.13 : 1);
    for (const sign of [-1, 1]) {
      if (wide) {
        const span = 2.19 * s;
        this.ribbon((v) => [
          x + d * (0.35 + span * (1 - (1 - v) ** 2)),
          y + 0.92 + sign * (v * v * 0.8 - 0.2),
          0.17 + sign * 0.21 * sin(v * PI),
        ], 0.068, ROSE, a);
        this.arc(x + d * (0.31 + span), y + 0.93, 0.12, 0.27 * d, 0.77, 0.37,
          sign * 0.11, sign * 1.41, 0.033, m.boost ? GOLD : ROSE, a);
      } else {
        this.ribbon((v) => [x + d * (0.37 + 1.43 * v * s),
          y + 0.96 + sign * (v - 0.5) * 1.23 * s, 0.28 + 0.12 * sin(v * PI)],
          0.061, ROSE, a);
      }
    }
  }

  // Flight, height and horizontal position come from the active hitbox.
  bubble(shot) {
    const { x, y, dir: d, age, m } = shot;
    const low = m.name === 'bubble', chorus = m.name === 'chorus';
    const r = (low ? 0.235 : chorus ? 0.147 : 0.175) + 0.008 * sin(age * 19);
    const z = 0.18;
    const c = low ? AQUA : chorus ? [GOLD, '#ffaa98', '#ffbbe8', '#c5caff', AQUA][m.n % 5] : GOLD;
    this.ribbon((v) => {
      const time = max(shot.returnedAt ?? 0, age - (1 - v) * 0.075);
      const h = low ? 0.42 + 0.31 * abs(sin(time * 14)) : y + 0.021 * sin(8 * v - age * 21);
      return [x - d * (age - time) * (shot.speed ?? 6.55), h, z];
    }, 0.035, c, 0.69, false, 10);
    this.disc(x, y, z, r * 1.38, c, 0.54);
    this.disc(x, y, z, r, c, 0.34, false);
    this.arc(x, y, z, r, r, 0.045, 0, TAU, 0.023, c, 1);
    this.arc(x, y, z, r * 0.75, r * 0.75, 0.025, 1.66, 1.21, 0.031, WHITE, 1);
    this.arc(x, y, z, r * 0.84, r * 0.84, 0.03, 4.85, 0.97, 0.016, '#ffbdd8', 0.9);
  }

  snap(p, m) {
    const { x, y, dir: d } = p;
    const t = m.age - m.start, a = pulse(t, 0.12, 0.22), h = unit((t + 0.105) / 0.24);
    const q = -2.21 + h * 2.54;
    this.arc(x + d * 0.41, y + 1.49, 0.11, d * 0.49, 0.68, 0.23, q, 1.78, 0.044, GOLD, a);
    for (let i = 0; i < 3; i++) {
      const r = 0.091 - 0.023 * i;
      this.arc(x + d * (0.77 + 0.14 * i), y + 1.41 + (0.39 + i * 0.15) * h, 0.19, r, r,
        0.04, 0, TAU, 0.014, GOLD, a);
    }
  }

  // Splashes throw arcing droplets. Snow breaks into thin spinning crystals.
  landing(p, m, t, ice) {
    const { x, dir: d } = p;
    const span = kits.get(m.name)?.stats[2] ?? 2.92;
    const duration = max(0.21, m.dur - m.age + t);
    const v = unit(t / duration);
    const a = (1 - v) ** 1.36;
    const q = out((v + 0.085) / 0.75);
    const tint = ice ? ICE : AQUA;
    this.arc(x, 0.07, 0, span * q * 0.9, 0.015, q, 0, TAU, 0.04, tint, a);
    for (const s of [-1, 1]) {
      const reach = span * (s === d ? 0.97 : 0.64);
      this.spray(x, 0.095, s, v + 0.046, reach, ice ? 0.82 : 0.93, tint, 20, ice);
      if (ice) {
        for (let i = 0; i < 11; i++)
          this.disc(x + s * q * reach * (i + 1) / 12, 0.12 + 0.18 * v, sin(2.4 * i) * 0.45,
            0.25 + 0.33 * v, ICE, a * 0.39);
      } else {
        for (let i = 0; i < 2; i++) {
          const crest = (z) => [
            x + s * reach * q * (0.14 + 0.79 * z + 0.08 * sin(PI * z)),
            0.075 + z ** 3 * (0.76 - i * 0.19) * sin((v + 0.09) * 2.87),
            0.31 - 0.63 * i + 0.24 * cos(6 * z),
          ];
          let prev = crest(0);
          for (let k = 1; k <= 18; k++) {
            const pt = crest(k / 18);
            const base = [prev[0], 0.036, prev[2]], end = [pt[0], 0.036, pt[2]];
            this.ink.tri(prev, pt, base, '#55bce2', 0.44 * a, 0.44 * a, 0);
            this.ink.tri(pt, base, end, '#55bce2', 0.44 * a, 0, 0);
            prev = pt;
          }
          this.ribbon(crest, 0.061, i ? FOAM : AQUA, a * 0.85);
        }
      }
    }
  }

  moo(p, m) {
    const { x, y, dir: d } = p, t = m.age - m.start;
    if (m.name === 'quake') {
      if (t >= 0) this.landing(p, m, t, false);
      else this.spray(x, 0.02, -d, m.age / m.start, 1.81, 0.46, AQUA);
      return;
    }
    if (m.name === 'chomp') {
      const a = pulse(t, 0.108, 0.18);
      for (const side of [-1, 1]) {
        const h = side * (0.42 - 0.39 * a);
        this.arc(x + 0.65 * d, y + 0.46, 0.24, 0.42 * d, 0.26, 0.19, h, side * 1.58, 0.036, ROSE, a);
      }
      this.spray(x + 0.87 * d, y + 0.43, d, t / 0.22, 0.54, 0.19, AQUA, 6);
      return;
    }
    if (m.name === 'skid') {
      for (let i = 0; i < 2; i++) {
        const time = t - beats(m.name) * i;
        const a = pulse(time, 0.15, 0.22);
        const sign = i === 0 ? 1 : -1;
        this.arc(x - d * 0.23, y + 0.11, 0, 1.11 * d, 0.044, 0.71,
          sign * (-1.33 + time * 8), sign * 3.02, 0.065, AQUA, a);
        this.spray(x, y + 0.06, -d * sign, (time + 0.1) / 0.32, 1.47, 0.55, FOAM);
      }
      return;
    }
    const a = pulse(t, m.start, 0.34);
    for (let i = 0; i < 2; i++)
      this.ribbon((v) => [
        x + d * (0.39 - v * (1.51 + i * 0.27)),
        y + 0.11 + i * 0.07 + 0.082 * cos(v * 6 + m.age * 15) + v * v * 0.41,
        0.27 - i * 0.48,
      ], 0.052, i ? FOAM : '#f999bb', a);
    this.spray(x, y + 0.08, -d, m.age / m.dur, 1.82, 0.65, AQUA, 15);
    this.arc(x + d * 0.16, y + 0.66, 0.09, d * 0.59, 0.6, 0.27, -1.51, 2.53, 0.039, AQUA, a);
  }

  pesto(p, m) {
    const { x, y, dir: d } = p, t = m.age - m.start;
    const a = pulse(t, m.start, 0.33);
    if (m.name === 'slide') {
      // Twin skate marks, laid behind the chest along the ice.
      for (const side of [-1, 1])
        this.ribbon((v) => [x - d * v * 1.72, y + 0.053, side * (0.27 + 0.095 * v)],
          0.048, ICE, a, false, 8);
      this.spray(x - d * 0.27, y + 0.04, -d, m.age / m.dur, 1.48, 0.5, ICE, 16, true);
      this.arc(x + 0.63 * d, y + 0.55, 0.13, 0.39 * d, 0.46, 0.22, -1.85, 1.83, 0.031, WHITE, a);
      return;
    }
    if (m.name === 'flap' || m.name === 'avalanche') {
      const both = m.name === 'avalanche';
      const h = unit((t + 0.15) / 0.32);
      for (const side of both ? [1, -1] : [1])
        for (let i = 0; i < 3; i++)
          this.arc(x + d * side * 0.49, y + 1.08, 0, d * side * (0.99 - 0.11 * i),
            0.53 - i * 0.09, 0.56, 1.52 - h * 3.78, 1.64, 0.034, i ? ICE : WHITE, a * (1 - 0.19 * i));
      if (!both || t < beats(m.name)) return;
      this.landing(p, m, t - beats(m.name), true);
    } else if (t >= 0) {
      this.landing(p, m, t, true);
    } else {
      this.wake(p, y + 0.25, 0.88, 0.66, ICE, a);
      this.spray(x, 0.03, -d, m.age / m.start, 1.06, 0.41, ICE, 11, true);
    }
  }

  micky(p, m) {
    const { x, y, dir: d } = p, t = m.age - m.start;
    const a = pulse(t, m.start, 0.31);
    if (m.name === 'fort') {
      const open = out(t / 0.23);
      const r = 0.86 + 1.19 * open;
      for (let i = 0; i < 3; i++)
        this.arc(x, y + 0.043, 0.11 - i * 0.21, r * (1 - 0.11 * i), 1.18 - 0.08 * i,
          0.27, 0, PI, 0.034, i === 0 && m.boost ? WHITE : GOLD, a * (1 - i * 0.22));
      this.arc(x, y + 0.058, 0, r, 0.082, 0.58, 0, TAU, 0.034, GOLD, a);
    } else if (m.name === 'ram') {
      this.wake(p, y + 0.19, 1.31, 0.035, GOLD, a);
      this.arc(x + d * 0.45, y + 0.56, 0.1, d * 0.56, 0.58, 0.31,
        -1.37, 2.74, 0.065, GOLD, a);
      this.spray(x - 0.31 * d, 0.054, -d, m.age / 0.39, 1.19, 0.26, GOLD, 6, true);
    } else if (m.name === 'bonk') {
      for (let i = -1; i <= 1; i++)
        this.shard(x + d * (0.96 + a * 0.26), y + 1.23 + i * 0.14, 0.46, 0.47 * d * i,
          0.14 + 0.051 * a, 0.014, GOLD, a);
      this.glint(x + d * 1.07, y + 1.24, 0.47, 0.09, GOLD, a);
    } else {
      // Armor rests close to the loaf. Keep the silhouette readable from both sides.
      for (let i = 0; i < 2; i++)
        this.arc(x, y + 0.33, 0, d * (0.85 + 0.11 * i), 0.72 + 0.08 * i,
          0.34, -0.31, 2.23 - 0.86 * i, 0.039 - 0.016 * i, GOLD, a);
      this.wake(p, y + 0.129, 1.32, -0.03, GOLD, a * 0.73);
      this.spray(x - d * 0.27, y + 0.04, -d, m.age / m.dur, 1.48, 0.24, GOLD, 9, true);
    }
  }

  enzo(p, other, m) {
    const { x, y, dir: d, pet } = p;
    const t = m.age - m.start;
    if (m.name === 'offer') {
      // The outside edge of the forepaw traces two short crescents.
      const lift = unit((t + m.start) / 0.19);
      const a = pulse(t, 0.09, 0.16);
      for (let i = 0; i < 2; i++)
        this.arc(x + 0.53 * d, y + 0.94, 0.33, d * (0.78 - i * 0.09), 0.64, 0.19,
          -2.08 + lift * 1.62, 1.48, i ? 0.019 : 0.039, i ? WHITE : GOLD, a);
      return;
    }
    if (m.name === 'plead') {
      const a = pulse(t, m.start, 0.35);
      const shine = unit(m.age / m.start);
      // Two soft glints either side of the tilted face leave the eyes clear.
      for (const s of [-1, 1]) {
        const px = x + d * (0.61 + 0.31 * s), py = y + 1.68 - s * 0.11;
        this.glint(px, py, 0.52, 0.065 * shine, GOLD, a);
        this.shard(px, py, 0.53, 1.26, 0.21, 0.012, WHITE, a);
      }
      return;
    }
    if (m.name === 'woof') {
      // One deep wave, with a thin trailing edge and a ground reflection.
      const a = pulse(t, 0.1, 0.31);
      if (!a) return;
      const v = out((t + 0.086) / 0.17);
      const span = min(3.25, max(0.55, abs(x - other.x) - 0.61));
      const wave = x + d * (0.65 + span * v);
      const r = 0.14 + 0.68 * v;
      this.arc(wave, y + 1.18, 0, d * r * 0.47, r, 0.51, 0, TAU, 0.056, pet.color, a);
      this.arc(wave - d * 0.13, y + 1.18, 0, d * r * 0.39, r * 0.91, 0.43,
        -1.52, 3.04, 0.022, WHITE, a);
      this.arc(wave, y + 0.04, 0, 0.64 * d, 0.042, 0.49, -1.9, 3.8, 0.025, GOLD, a * v);
      return;
    }
    const spec = kits.get(m.name);
    for (let i = 0; i < spec.hits; i++) {
      const beat = t - i * spec.gap;
      const a = pulse(beat, 0.115, 0.14);
      if (!a) continue;
      this.wake(p, y + 0.42, 1.48, 0.27, i === 1 ? GOLD : pet.color, a * 0.8);
      this.spray(x - 0.37 * d, 0.035, -d, (beat + 0.11) / 0.26, 1.4, 0.38, GOLD, 7, true);
    }
  }

  bestFriend(p, other) {
    // Follow the pull after Puppy Eyes cancels into a heavy. Small golden
    // sparks travel back toward Enzo for as long as the pull lasts.
    const a = unit(p.traitTime * 11);
    const span = other.x - p.x;
    for (let i = 0; i < 3; i++) {
      const v = (p.traitTime * 3 + i / 3) % 1;
      const height = 0.59 + 0.17 * sin(PI * v) + i * 0.08;
      this.shard(p.x + span * v, height, 0.43, 0.12, 0.16, 0.018, GOLD, sin(PI * v) * a);
    }
  }

  strike(p, m) {
    const { x, y, dir: d, pet } = p;
    const { name, age, start } = m;
    const low = name === 'sweep', breaker = name === 'breaker';
    const up = name === 'upper' || breaker;
    const heavy = name === 'heavy' || breaker;
    for (let i = 0; i < (name === 'flurry' ? 2 : 1); i++) {
      const t = age - start - i * beats(name);
      const a = pulse(t, heavy ? 0.11 : 0.061, heavy ? 0.195 : 0.137);
      const q = unit((t + 0.099) / 0.204);
      const sign = up || i === 1 ? 1 : -1;
      const h = sign * (q * 3.41 - 2.74);
      this.arc(x + d * 0.39, y + (low ? 0.29 : 1.02), 0.29, d * 0.53,
        low ? 0.18 : up ? 0.74 : 0.42, 0.29, h, sign * 1.91,
        heavy ? 0.054 : 0.033, pet.color, a * 0.87);
      if (breaker) {
        this.arc(x + d * 0.4, y + 1.02, 0.27, d * 0.67, 0.87, 0.22, h - 0.29, 1.74, 0.025, GOLD, a);
        this.spray(x + d * 0.42, y + 0.2, d, (t + 0.065) / 0.33, 0.79, 1.12, GOLD, 7, true);
      }
    }
  }

  fighter(p, other, time, rig) {
    const m = p.move;
    if (p.rallyTime > 0 || p.rallyCharge > 0) drawRally(this, p, time);
    if (p.flip && p.flipDuration > 0) drawFlip(this, p);
    if (p.pet.id === 'enzo' && p.traitTime > 0) this.bestFriend(p, other);
    if (p.charge) {
      const q = unit(p.charge / 0.31);
      for (let i = 0; i < 3; i++) {
        const h = p.charge * 13 + (TAU * i) / 3, r = 0.29 - q * 0.17;
        this.arc(p.x + p.dir * 0.53, p.y + 1.23, 0.19, r, r, 0.15, h, 1.54, 0.026,
          q > 0.98 ? '#fa85ff' : p.pet.color, 0.72);
      }
    }
    if (!m) return;
    if (elemental(m.name)) return drawElementCast(this, p, other, moves[p.id].lowSpecial);
    const art = artByName.get(m.name);
    if (art) return drawArt(this, p, other, art);
    if (isToy(m.name) || m.name === 'yap' || m.name === 'stampede') return;
    if (m.name === arsenal[p.id].range.name) return chargeShot(this, p);
    switch (m.name) {
      case 'scrabble': case 'roll': case 'houdini': case 'tunnel':
      case 'knuckle': case 'shoulder': case 'drum': case 'tremor':
      case 'perch': case 'blanket': case 'plush': case 'parade':
        return drawWildMove(this, p, other);
      case 'tug': case 'dexter': case 'cling':
        return drawRumi(this, p, other, rig);
      case 'lasers':
        return drawLasers(this, p, other, rig);
      case 'nova': case beam.name:
        return drawSuper(this, p, other, time);
      case 'air': case 'dive': case 'upper':
        return drawArc(this, p);
      case 'honk': case 'loud': case 'echo': case 'question': case 'stun': case 'meow': case 'roar':
        return this.voice(p, other, m);
      case 'peek': case 'tilt': case 'glare':
        return this.look(p, m);
      case 'observe': case 'silent':
        return this.watch(p, m);
      case 'prism': case 'mirage':
        return this.rainbow(p, m);
      case 'blitz': case 'skip': case 'spring': case 'rebound':
        return this.emmy(p, m);
      case 'rewind':
        return this.rewind(p, m);
      case 'curl': case 'wow': case 'orbit': case 'leap':
        return this.kabosu(p, m);
      case 'vacuum':
        return this.vacuum(p, m);
      case 'counter': case 'refuse':
        return this.refuse(p, m);
      case 'pop': case 'chorus': case 'bubble':
        return; // The bubbles belong to the live projectiles, even after an interruption.
      case 'snap':
        return this.snap(p, m);
      case 'chomp': case 'skid': case 'quake': case 'rush':
        return this.moo(p, m);
      case 'flap': case 'slide': case 'avalanche': case 'slam':
        return this.pesto(p, m);
      case 'bonk': case 'tank': case 'ram': case 'fort':
        return this.micky(p, m);
      case 'offer': case 'plead': case 'woof': case 'zoomies':
        return this.enzo(p, other, m);
      case 'groove': case 'shuffle': case 'dance': case 'disco':
        return this.dance(p, other, m);
      default:
        return this.strike(p, m);
    }
  }
  update(dt, match, rigs) {
    this.resetPlush();
    this.wild.clear();
    this.ink.count = this.light.count = 0;
    if (match && match.winner == null) {
      const [p, b] = match.players;
      if (p.pet.kind === 'squirrel' || b.pet.kind === 'squirrel') {
        this.barkleigh ??= new BarkleighFX(this.ink.mesh.parent);
        this.barkleigh.update(this, match, rigs);
      } else this.barkleigh?.clear();
      this.fighter(p, b, match.time, rigs?.[0]);
      this.fighter(b, p, match.time, rigs?.[1]);
      for (const s of match.shots) {
        if (s.returnedAt != null) drawReturn(this, s);
        if (isToy(s.m.name)) continue;
        const art = artByName.get(s.m.name);
        if (art) drawArtShot(this, s, art);
        else if (s.m.name === 'gravel' || s.m.name === 'melon' || s.m.name === 'fruit') this.wild.draw(this, s);
        else if (s.m.name === arsenal[(s.sender ?? s.p).id].range.name) drawShot(this, s);
        else this.bubble(s);
      }
      for (let i = this.bursts.length - 1; i >= 0; i--) {
        const event = this.bursts[i];
        // In a half-speed demo the wall clock runs twice as fast as stun.
        // Advance ice, fire and lightning only when combat advances.
        if (event.type === 'element') {
          event.start ??= match.time - event.p.hitAgo;
          event.t = match.time - event.start;
        }
        if (event.t >= event.life) this.bursts.splice(i, 1);
        else {
          this.burst(event, rigs);
          if (event.type !== 'element') event.t += dt;
        }
      }
    } else this.barkleigh?.clear();
    this.ink.commit();
    this.light.commit();
  }
}
