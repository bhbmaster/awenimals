import { beam } from './arsenal.js';
import { moves } from './moves.js';

// All phases follow the simulation clock, so a parry or hit-stop also freezes
// the expanding wave. Nothing survives an interrupted move.
const { cos, sin, min, max, PI } = Math;
const tau = PI * 2;
const unit = (n) => min(1, max(0, n));
const out = (n) => 1 - (1 - unit(n)) ** 3;
const milk = '#fffff4',
  honey = '#ffb830',
  sky = '#28ddff',
  deep = '#1662ff';
const plum = '#40048c',
  violet = '#9a31fc',
  iris = '#f79fff',
  night = '#100624';

// A soft halo outside an opaque edge keeps the sphere visible against both
// the Spring sky and the dark indoor backgrounds.
function sphere(fx, x, y, r, a, abyss, z) {
  const tint = abyss ? violet : deep;
  fx.disc(x, y, z - 0.04, 2.7 * r, tint, a * 0.77);
  fx.disc(x, y, z - 0.02, 1.16 * r, tint, a, false);
  fx.disc(x, y, z, r, abyss ? night : sky, a, false);
  fx.disc(x, y, z + 0.01, r * 0.76, abyss ? night : milk, a, false);
  fx.arc(x, y, z + 0.02, r, r, 0, 0, tau, 0.028, abyss ? iris : milk, a);
}

function gather(fx, x, y, z, r, d, age, q, abyss) {
  const a = unit(q * 7);
  const band = abyss ? violet : sky;
  // Offset consecutive shards by the fractional part of the golden ratio
  // to stagger their arrivals. Sine fades each shard at both ends so it
  // can wrap back to the outside without a visible jump.
  for (let i = 0; i < 14; i++) {
    const v = (i * 0.618 + q * (abyss ? 1 : 1.76)) % 1;
    const h = 2.4 * i + v * 1.13;
    const rad = r + (1 - v * v) * (0.5 + 0.3 * cos(i * 6.8));
    fx.shard(
      x + d * rad * cos(h),
      y + rad * sin(h),
      0.16 + 0.4 * sin(5 * i),
      d * (h - 0.3),
      0.045 + 0.19 * v,
      0.019,
      i % 3 ? band : honey,
      a * sin(PI * v),
    );
  }
  for (let i = 0; i < 3; i++) {
    fx.ribbon(
      (v) => {
        const h = (i * tau) / 3 + age * 11 - v * 3.2;
        const rad = r * (0.92 + v * 1.04);
        return [x + d * rad * cos(h), y + rad * sin(h), z + v * 0.28 * sin(h)];
      },
      0.022 + 0.017 * q,
      i === 1 ? honey : band,
      a,
      false,
      16,
    );
  }
  sphere(fx, x, y, r, a, abyss, z);
}

// Anchor the guard to Micky's paws, independent of the moving charge orb.
// A late parry can leave a gold rim after release, but the blue shield
// only appears while combat accepts a deflection.
function shield(fx, p, close) {
  const { age, start, guardWindow, deflected } = p.move;
  const guarding = guardWindow > 0 && age < start;
  const success = deflected > 0;
  if (!guarding && !success) return;
  const remaining = success ? unit(deflected / beam.deflectTime) : 1;
  const travel = fx.motion?.matches ? 0 : out(1 - remaining);
  const a = 1 - (1 - remaining) ** 2;
  const tint = success ? honey : sky;
  const x = p.x, y = p.y + 1.09;
  const rx = p.dir * (1.1 - 0.27 * close + 0.24 * travel);
  fx.arc(x, y, 0.5, rx * 0.93, 0.98, 0, -1.42, 2.84, 0.16, tint, 0.23 * a);
  fx.arc(x, y, 0.51, rx, 1.05, 0, -1.49, 2.98, 0.063, tint, a);
  fx.arc(x, y, 0.52, rx, 1.05, 0, -1.36, 2.72, 0.019, milk, a);
}

// Build the white-hot column out from the axis. The ripples and the
// helical streamers move in the same direction, independently of facing.
function column(fx, x, y, dx, dy, t, a, beat, scale) {
  const w = (0.17 + 0.047 * beat) * a * scale;
  // Clear the lip on release, then settle back into the combat plane.
  const depth = (v) => 0.59 - 0.4 * out(v);
  for (const side of [-1, 1]) {
    let last;
    for (let i = 0; i <= 22; i++) {
      const u = i / 22;
      const cx = x + u * dx,
        cy = y + u * dy;
      const radius = w * (0.65 + 0.68 * u + 0.092 * sin(21 * u - 39 * t) + 0.053 * cos(49 * u - 58 * t));
      const at = (f) => [cx, cy + side * f * radius, depth(u)];
      // Each pair of slices makes four strips, two triangles per strip.
      // Only the outer strip uses additive blending and fades to zero at its
      // far edge, leaving the interior visible even against a bright sky.
      const ring = [at(0), at(0.68), at(1.03), at(1.29), at(2.9)];
      if (last) {
        for (let j = 0; j < 4; j++) {
          const layer = j === 3 ? fx.light : fx.ink;
          const c = j === 0 ? milk : j === 1 ? sky : deep;
          const alpha = j < 2 ? a : 0.74 * a;
          const edge = j === 3 ? 0 : alpha;
          layer.tri(last[j], last[j + 1], ring[j], c, alpha, edge, alpha);
          layer.tri(last[j + 1], ring[j], ring[j + 1], c, edge, alpha, edge);
        }
      }
      last = ring;
    }
    fx.ribbon(
      (u) => {
        const h = 10.4 * u - 24 * t;
        const rad = side * w * (1.35 + 0.88 * u);
        return [x + u * dx, y + u * dy + rad * cos(h), depth(u) + rad * sin(h)];
      },
      0.034 * scale,
      side > 0 ? honey : sky,
      a,
      false,
      27,
    );
  }
  // Shot fronts expand in space as each new hit travels up the column.
  for (let i = 0; i < 3; i++) {
    const u = ((t / beam.gap + i) % 3) / 3;
    const r = (0.31 + 0.28 * u) * a * scale;
    fx.arc(
      x + dx * u,
      y + dy * u,
      depth(u),
      r * 0.26,
      r,
      r * 0.78,
      0,
      tau,
      0.034 * scale,
      i === 1 ? honey : sky,
      a * sin(PI * u),
    );
  }
}

function meow(fx, p, x, y, dx, dy, close) {
  const { age, start, dur } = p.move;
  const t = age - start,
    d = p.dir;
  // A weakened beam is slimmer, with the same pulse timing, reach and palette.
  const scale = p.move.weakened ? 0.64 : 1;
  shield(fx, p, close);
  if (t < 0) {
    // Draw in amber flecks on the sustained call, compress on MEOW,
    // then open the gold halo in anticipation of the first HA.
    const q = unit(age / start);
    const swell = 0.13 * out((q - 0.48) / 0.19) - 0.1 * out((q - 0.77) / 0.11);
    const r = (0.039 + 0.19 * q + swell) * (1 - close * 0.36);
    gather(fx, x, y, 0.59, r * scale, d, age, q, false);
    const halo = (0.64 - 0.36 * q + 0.35 * q ** 9) * scale;
    fx.arc(x, y, 0.18, 0.39 * halo, halo, halo, 0, tau, 0.035, honey, q, d * 0.39);
    if (t < -0.05) return;
  }
  // Start extending 50 ms before contact so the beam reaches its target
  // at t = 0. Combat owns the hits. This cue only changes what we draw.
  const a = unit((t + 0.05) / 0.05) * unit((dur - age) / 0.28);
  const reach = out((t + 0.05) / 0.05);
  const wave = max(0, t);
  const beat = 0.5 + 0.5 * cos((tau * wave) / beam.gap);
  column(fx, x, y, dx * reach, dy * reach, wave, a, beat, scale);
  sphere(fx, x, y, 0.163 * a * scale, a, false, 0.59);
  const tip = x + dx * reach,
    cy = y + dy * reach;
  const size = (0.32 + 0.13 * beat) * a * (1 - 0.28 * close) * scale;
  fx.disc(tip, cy, 0.21, size * 2.45, sky, a);
  fx.disc(tip, cy, 0.24, size * 0.72, milk, a, false);
  for (let i = 0; i < 19; i++) {
    const v = (wave * 4.6 + i * 0.618) % 1;
    const h = i * 2.4;
    const r = size * 0.6 + out(v) * (0.31 + 0.36 * sin(i * 7.1) ** 2) * scale;
    fx.shard(
      tip + d * cos(h) * r,
      cy + sin(h) * r,
      0.17 + 0.24 * cos(i * 7),
      h * d,
      (0.06 + 0.31 * (1 - v)) * scale,
      0.027 * scale,
      i % 3 ? sky : honey,
      a * (1 - v * v),
    );
  }
  fx.spray(tip, 0.05, d, wave / (dur - start), 1.58, 0.46, honey, 11, true);
}

function hakai(fx, p, x, y, dx, dy, close) {
  const { age, start, dur } = p.move;
  const t = age - start,
    d = p.dir,
    z = 0.31 + 0.46 * close;
  if (t < 0) {
    const q = unit(age / start);
    gather(fx, x, y, z, 0.04 + 0.25 * out(q) - 0.1 * q ** 4, d, age, q, true);
    return;
  }
  // A narrow rift opens from the casting paw, collapses into a dark sun
  // at contact, then breaks into slowly tumbling slivers.
  const q = unit(t / (dur - start)),
    a = unit((1 - q) * 2.2);
  const span = out((t + 0.035) / 0.13);
  const tx = x + dx * span,
    ty = y + dy * span;
  const r = (0.164 + 0.35 * out(q * 3)) * a * (1 - close * 0.39);
  for (const s of [-1, 1]) {
    fx.ribbon(
      (v) => {
        const h = 8 * v - 16 * t;
        const rad = s * (0.05 + 0.37 * v);
        return [x + dx * span * v, y + dy * span * v + rad * sin(h), 0.2 + rad * cos(h)];
      },
      0.12,
      s === 1 ? plum : violet,
      unit(1 - 1.4 * q),
      false,
      25,
    );
  }
  sphere(fx, tx, ty, r, a, true, z);
  for (let i = 0; i < 2; i++) {
    const tilt = d * (0.56 + i * 0.2 - q * 0.63);
    fx.arc(
      tx,
      ty,
      z + 0.02,
      r * (1.68 + 0.28 * i),
      r * 0.35,
      r,
      0,
      tau,
      i ? 0.022 : 0.055,
      i ? honey : iris,
      a,
      tilt,
    );
  }
  for (let i = 0; i < 15; i++) {
    const h = 2.4 * i + 0.56 * q;
    const rad = r + (0.49 + 0.32 * sin(4.2 * i)) * out(q);
    const cx = tx + d * cos(h) * rad,
      cy = ty + sin(h) * rad;
    fx.shard(
      cx,
      cy,
      0.18 + 0.3 * sin(5 * i),
      d * (h + q * q * 3),
      0.2 * a,
      0.039 * a,
      i % 4 === 0 ? honey : violet,
      a,
    );
  }
}

export function drawSuper(fx, p, b) {
  const abyss = p.move.name === 'nova';
  const reach = (abyss ? moves[p.id].ultimate : beam).stats[2];
  const distance = p.dir * (b.x - p.x);
  const lane = distance > 0 && distance <= reach && Math.abs(b.y - p.y) <= 1.18;
  // Keep charge effects between the pets at close range, below their eyes.
  const close = lane ? unit((2.15 - distance) / 1.1) : 0;
  const hold = unit((p.move.start - p.move.age) / 0.19);
  const muzzle = abyss ? 0.78 - close * 0.43 : 0.86 - 0.2 * close + hold * (0.34 - 0.39 * close);
  const x = p.x + p.dir * muzzle;
  const y = p.y + (abyss ? 1.17 - 0.36 * close : 1.45 - close * 0.11 - hold * (0.16 + 0.17 * close));
  // Stop just short of the rival's chest. A miss continues along the original axis.
  const dx = p.dir * (lane ? max(0.28, distance - muzzle - (abyss ? 0.79 : 0.51)) : reach - muzzle);
  const dy = (lane ? 0.73 * (b.y - p.y) : 0) - (abyss ? 0.1 : 0.4);
  if (abyss) hakai(fx, p, x, y, dx, dy, close);
  else meow(fx, p, x, y, dx, dy, close);
}
