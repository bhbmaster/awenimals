// Directional techniques share the two combat layers. All motion is sampled
// from the attack or projectile clock so that hit stop also freezes the trails.
import { arsenal } from './arsenal.js';
import { shotHeight } from './combat.js';

const { PI, sin, cos, min, max } = Math;
const TAU = PI * 2;
const milk = 0xfff9e8;
const night = 0x210f3b;
const prism = [0xff4396, 0xffa827, 0xfffa62, 0x4aff8b, 0x33ebff, 0x8f50ff];
const unit = (v) => min(1, max(0, v));
const ease = (v) => 1 - (1 - unit(v)) ** 3;

// Each pet carries a distinct emblem from the windup into free flight.
function emblem(fx, p, x, y, r, phase, color, alpha, shot, dir = p.dir) {
  const [, accent, light] = arsenal[p.id].colors;
  const z = 0.42;
  const dot = (u, v, size, tint) => fx.disc(x + u * r, y + v * r, z, size * r, tint, alpha, false);
  const rim = (size, tint, width = 0.12) =>
    fx.arc(x, y, z, r * size, r * size, 0, 0, TAU, width * r, tint, alpha);
  const point = (u, v) => [x + u * r, y + v * r, z];
  fx.disc(x, y, z, 2.2 * r, color, 0.83 * alpha);
  // Some techniques literally throw a treat or a fish. Keep the leading
  // edge pointed down the launch lane even after the caster turns around.
  switch (shot) {
    case 'pesto_DFJ':
      fx.ink.tri(point(-dir * 0.56, 0), point(-dir * 1.38, 0.64), point(-dir * 1.38, -0.64), light, alpha);
      fx.shard(x, y, z, 0, 2.39 * r, 0.74 * r, color, alpha);
      dot(0.47 * dir, 0.12, 0.18, night);
      return;
    case 'rumi_DFJ':
      dot(0, 0, 0.92, 0xbe692b);
      rim(0.84, light, 0.16);
      for (let i = 0; i < 5; i++) {
        const h = phase + TAU * i / 5;
        dot(0.46 * cos(h), 0.46 * sin(h), 0.11, 0x673616);
      }
      return;
    case 'rumi_BDFO':
      for (let i = 0; i < 4; i++) {
        fx.shard(x, y, z, i * PI / 4 + 0.2 * sin(phase),
          i % 2 ? r * 1.55 : r * 2.88, 0.21 * r, i % 2 ? accent : light, alpha);
      }
      dot(0, 0, 0.23, milk);
      return;
    case 'badger_BDFO': {
      const flap = 0.49 + 0.31 * Math.abs(sin(phase * 7));
      for (const side of [-1, 1]) {
        dot(side * 0.29, flap, 0.41, milk);
        dot(side * 0.39, 0, 0.59, 0xffc01c);
      }
      fx.shard(x, y, z, PI / 2, 1.48 * r, r * 0.24, night, alpha);
      dot(0.64 * dir, 0.09, 0.13, night);
      return;
    }
    case 'punch_DFJ':
      dot(0, 0, 0.93, 0xff7404);
      fx.shard(x + r * 0.36, y + r * 0.95, z, 0.36, r * 1.04, 0.23 * r, 0x71dc2e, alpha);
      dot(-0.37, 0.38, 0.18, 0xffdb7b);
      return;
  }
  switch (p.pet.id) {
    case 'winstony':
      // A dark, slitted pupil visible inside a violet eclipse.
      dot(0, 0, 0.96, night);
      rim(0.92, color, 0.19);
      fx.arc(x, y, z, r * 1.46, r * 0.31, r * 0.26, 0, TAU, r * 0.14, light, alpha,
        0.37 * cos(phase));
      fx.shard(x, y, z, PI / 2, 1.48 * r, r * 0.23, milk, alpha);
      break;
    case 'emmy':
      for (let i = 0; i < 6; i++) {
        const h = phase + (i * TAU) / 6;
        fx.shard(x + r * 0.62 * cos(h), y + r * 0.62 * sin(h), z,
          h + 0.53, 1.52 * r, 0.31 * r, prism[i], alpha);
      }
      dot(0, 0, 0.32, milk);
      break;
    case 'bender':
      // A comic speech balloon, upright even for a left-facing shot.
      dot(0, 0, 1, color);
      fx.ink.tri(point(-0.7, -0.5), point(-0.21, -0.8), point(-0.91, -1.25), color, alpha);
      if (shot === 'bender_DFJ') {
        fx.arc(x, y + r * 0.29, z, r * 0.31, r * 0.32, 0, -PI / 2, 1.52 * PI, r * 0.26, night, alpha);
        fx.shard(x, y - r * 0.12, z, PI / 2, 0.44 * r, r * 0.15, night, alpha);
      } else {
        fx.ink.tri(point(-0.23, 0.62), point(0.23, 0.62), point(0, -0.35), night, alpha);
      }
      dot(0, -0.55, 0.16, night);
      break;
    case 'kabosu':
      dot(0, 0, 1.05, color);
      rim(0.92, milk);
      for (let i = 0; i < 5; i++) {
        const h = phase + (i * TAU) / 5;
        fx.shard(x + 0.34 * r * cos(h), y + 0.34 * r * sin(h), z, h, r, 0.25 * r, light, alpha);
      }
      break;
    case 'grumpy':
      dot(0, 0, 0.96, night);
      rim(0.94, color, 0.27);
      fx.shard(x, y, z, -PI / 4, 2.41 * r, 0.21 * r, color, alpha);
      break;
    case 'oatmeal':
      // A bubble with two smaller satellites rolling around its rim.
      rim(0.98, color, 0.19);
      fx.arc(x, y, z, r * 0.74, r * 0.74, 0, 1.87, 1.09, r * 0.2, milk, alpha);
      for (const side of [-1, 1]) {
        const dx = side * 1.07 * cos(phase), dy = side * 1.07 * sin(phase);
        dot(dx, dy, 0.33, accent);
        dot(dx - 0.1, dy + 0.1, 0.09, milk);
      }
      break;
    case 'moo':
      dot(0, -0.22, 0.83, color);
      fx.ink.tri(point(-0.8, 0), point(0.8, 0), point(0.31 * cos(phase), 1.3), color, alpha);
      dot(-0.32, -0.39, 0.23, milk);
      dot(-0.22, 0.08, 0.09, light);
      break;
    case 'pesto':
      for (let i = 0; i < 6; i++) {
        const h = phase + (i * TAU) / 6;
        const px = x + 0.7 * r * cos(h), py = y + 0.7 * r * sin(h);
        fx.shard(x, y, z, h, 2.6 * r, 0.18 * r, color, alpha);
        for (const side of [-1, 1])
          fx.shard(px, py, z, h + side, 0.79 * r, 0.085 * r, light, alpha);
      }
      break;
    case 'micky':
      // A tiny cat silhouette for the biggest cat's smallest voice.
      for (const side of [-1, 1]) {
        fx.ink.tri(point(0.97 * side, 1.18), point(0.91 * side, 0), point(0, 0.56), color, alpha);
      }
      dot(0, -0.03, 0.94, color);
      dot(-0.4, 0.04, 0.14, night);
      dot(0.4, 0.04, 0.14, night);
      dot(0, -0.26, 0.13, milk);
      break;
    case 'enzo':
      dot(0, -0.36, 0.63, color);
      for (const side of [-1, 1]) {
        dot(side * 0.34, 0.68, 0.31, light);
        dot(side * 0.9, 0.24, 0.26, light);
      }
      break;
    case 'kitty':
      dot(-0.25, -0.56, 0.51, color);
      fx.ribbon((u) => point(0.14, -0.58 + u * 1.61), 0.23 * r, light, alpha, true, 2);
      fx.ink.tri(point(0.04, 1.04), point(0.04, 0.43), point(0.97, 0.32), color, alpha);
      break;
    case 'rumi':
      dot(-0.45, 0.31, 0.59, color);
      dot(0.45, 0.31, 0.59, color);
      fx.ink.tri(point(-0.92, 0), point(0.92, 0), point(0, -1.1), color, alpha);
      dot(-0.5, 0.52, 0.16, milk);
      break;
    case 'barkleigh':
      // A golden acorn with the oak stem and dark ridged cap.
      dot(0, -0.19, 0.81, light);
      fx.ink.tri(point(-0.55, -0.66), point(0.55, -0.66), point(0, -1.24), light, alpha);
      fx.shard(x + 0.14 * r, y + 0.92 * r, z, 1.21, 0.98 * r, 0.13 * r, color, alpha);
      fx.arc(x, y + 0.17 * r, z, 0.76 * r, 0.36 * r, 0, 0, PI, 0.64 * r, 0x8b3715, alpha);
      fx.shard(x, y + 0.21 * r, z, 0, 2.26 * r, 0.21 * r, color, alpha);
      dot(-0.39, -0.21, 0.14, milk);
      break;
    case 'badger':
      // Three cells with amber edges make a tumbling chunk of honeycomb.
      for (let i = 0; i < 3; i++) {
        const h = phase * 0.43 + i * TAU / 3;
        const cx = 0.62 * cos(h), cy = 0.62 * sin(h);
        const corner = (j) => point(cx + 0.58 * cos(h + j * PI / 3), cy + 0.58 * sin(h + j * PI / 3));
        for (let j = 0; j < 6; j++) {
          fx.ink.tri(point(cx, cy), corner(j), corner(j + 1), j % 2 ? 0xffc02e : color, alpha);
        }
        dot(cx - 0.09, cy + 0.13, 0.13, milk);
      }
      break;
    case 'harambe': {
      // A broad leaf rolls around its central vein.
      const h = 0.42 + 0.43 * sin(phase);
      const leaf = (u, v) => point(u * cos(h) - v * sin(h), u * sin(h) + v * cos(h));
      for (const side of [-1, 1]) {
        const tint = side > 0 ? 0xa2ff51 : color;
        for (let j = 0; j < 10; j++) {
          const outer = (u) => leaf(2.42 * u - 1.21, side * 0.81 * sin(PI * u));
          fx.ink.tri(point(0, 0), outer(j / 10), outer((j + 1) / 10), tint, alpha);
        }
      }
      fx.shard(x, y, z, h, 2.97 * r, 0.09 * r, milk, alpha);
      break;
    }
    case 'punch':
      // The orange plush, with round ears and a cream muzzle.
      for (const side of [-1, 1]) dot(side * 0.87, 0.09, 0.41, 0xff7222);
      dot(0, 0, 1.04, 0xff5915);
      for (const side of [-1, 1]) {
        dot(side * 0.28, 0.13, 0.44, 0xffce87);
        dot(side * 0.32, 0.11, 0.13, night);
      }
      dot(0, -0.42, 0.48, 0xffce87);
      dot(0, -0.29, 0.14, night);
      break;
    default:
      dot(0, 0, 0.8, color);
      fx.glint(x, y, z, r * 0.66, light, alpha);
  }
}

// Sample the actual shot trajectory, including low skips and rolling waves.
// The caster may have already turned or been interrupted.
export function drawArtShot(fx, shot, art) {
  const { p, x, y, dir: d, age, speed } = shot;
  const { color } = art;
  const [, accent, light] = arsenal[p.id].colors;
  const big = art.cost >= 50;
  const r = big ? 0.29 : 0.22;
  const duration = min(age - (shot.returnedAt ?? 0), (big ? 1.87 : 1.16) / speed);
  const path = (u, side) => {
    const delay = (1 - u) * duration;
    const h = 23 * (age - delay);
    const radius = side * r * (0.32 + u * 0.6);
    return [x - d * delay * speed, shotHeight(shot, age - delay) + radius * sin(h), 0.22 + radius * cos(h)];
  };
  if (duration > 0) {
    for (const side of [-1, 1]) {
      fx.ribbon((u) => path(u, side), 0.065, side < 0 ? color : accent, 0.86, false, 15);
    }
    fx.ribbon((u) => path(u, 0), big ? 0.14 : 0.074, color, 0.68, false, 16);
    for (let i = 0; i < 6; i++) {
      const v = (age * 3.2 + i * 0.618) % 1;
      const [px, py, pz] = path(1 - v, i % 2 ? 1 : -1);
      fx.shard(px, py + v * sin(i * 7.9) * r, pz, v * 1.4, 0.16, 0.022, light, 1 - v);
    }
  }
  if (art.fx === 'wave') {
    // Moving pressure fronts, wider at the back than the leading edge.
    for (let i = 0; i < 3; i++) {
      const v = (age * 3 + i / 3) % 1;
      const radius = r * (1.18 + 1.15 * v);
      fx.arc(x - d * 0.65 * v, y, 0.2, d * radius * 0.6, radius, radius * 0.65,
        -1.49, 2.98, 0.06, i === 1 ? light : color, sin(v * PI));
    }
  }
  emblem(fx, p, x, y, r, age * 8, color, 1, art.name, d);
}

// Airborne trails drift down during takeoff and curl back up on descent.
// The retreat part of a feint throws its sparks in front of the fighter.
function kineticTrail(fx, p, art, alpha) {
  const { x, y, dir, move: { age } } = p;
  const { color } = art;
  const d = age < art.retreat ? -dir : dir;
  const span = unit(age / 0.16) * min(2.17, 0.96 + (art.drive ?? 4) * 0.133);
  const lift = art.hop ? max(-0.5, min(0.65, -p.vy * 0.13)) : 0.11;
  switch (p.pet.id) {
    case 'emmy':
      for (let i = 0; i < prism.length; i++) {
        fx.ribbon((v) => [
          x - d * (0.21 + v * span),
          y + 0.43 + 0.069 * i + lift * v + 0.12 * sin(v * 7 - age * 21),
          0.26 + 0.1 * sin(v * 8 + i * 0.5),
        ], 0.076, prism[i], 0.86 * alpha, false, 14);
      }
      break;
    case 'winstony':
      for (let i = 0; i < 5; i++) {
        const tip = y + 0.43 + i * 0.34 + lift;
        const back = x - d * (0.35 + (1 - i * 0.086) * span);
        fx.ink.tri([x, y + 0.7, 0.1], [back, tip, 0.06],
          [back + d * 0.42, tip - 0.28, 0.06], color, alpha * 0.26, alpha, 0);
        fx.shard(back, tip, 0.06, PI * 0.32, 0.22, 0.024, milk, alpha);
      }
      break;
    case 'micky':
      // Rolling shock rings stay below his chin in the tank stance.
      for (let i = 0; i < 3; i++) {
        const u = (age * 3.9 + i / 3) % 1;
        const r = 0.27 + u * 0.41;
        fx.arc(x - d * u * span, y + 0.52 + u * lift, 0, 0.55 * r, r, r,
          0, TAU, 0.068, i === 1 ? milk : color, alpha * sin(u * PI));
      }
      break;
    default:
      fx.wake(p, y + 0.41, span, lift, color, alpha, d);
      for (let i = 0; i < 2; i++) {
        const u = (age * 2.7 + i * 0.5) % 1;
        const px = x - d * (0.69 + u * span);
        const py = y + 0.49 + u * lift + 0.32 * sin((u + i) * PI);
        emblem(fx, p, px, py, 0.13, age * 7 + i, color, alpha * sin(u * PI));
      }
  }
}

export function drawArt(fx, p, other, art) {
  const { x, y, dir: d, move } = p;
  const { age, start, dur } = move;
  const { color, hits = 1, gap = 0 } = art;
  const [, accent, light] = arsenal[p.id].colors;
  const last = start + (hits - 1) * gap;
  const alpha = unit(age / 0.06) * unit((dur - age) / 0.1) * unit(1 - (age - last) / 0.21);
  if (!alpha) return;
  const foot = art.low ? 0.4 : art.high ? 1.19 : 0.94;
  const height = y + foot;
  const q = unit(age / start);
  const big = art.cost >= 50;
  // Each plate goes dark when its actual protection runs out.
  if (age < art.armor) {
    const strength = alpha * unit((art.armor - age) / 0.049);
    for (let i = -2; i <= 2; i++) {
      const h = i * 0.54;
      const px = x + d * (0.24 + 0.69 * cos(h));
      const py = y + 0.84 + 0.71 * sin(h);
      fx.shard(px, py, 0.41, PI / 2 + d * h, 0.39, 0.089, color, strength);
      fx.shard(px + d * 0.036, py, 0.42, PI / 2 + d * h, 0.34, 0.023, milk, strength);
    }
  }
  if (art.shot) {
    const py = shotHeight({ originY: y, m: move }, 0);
    const px = x + d * 0.58;
    const buildup = age > start && age < last && gap ? ((age - start) % gap) / gap : q;
    const release = buildup * unit(1 - (age - last) / 0.09);
    const r = 0.12 + 0.47 * (1 - buildup) ** 2;
    for (let i = 0; i < 3; i++) {
      fx.arc(px, py, 0.32, d * r, r, r * 0.58, age * 16 + i * TAU / 3,
        1.53, 0.039, i ? color : light, alpha);
    }
    if (release) emblem(fx, p, px, py, release * (big ? 0.26 : 0.17), age * 8, color, alpha * release, art.name);
    return;
  }
  const distance = (other.x - x) * d;
  const reach = min(art.stats[2], max(1.05, distance - 0.29));
  if (art.drive || art.retreat || art.hop || art.fx === 'rush') kineticTrail(fx, p, art, alpha);
  if (art.fx === 'veil' || art.counter) {
    const size = 0.56 + ease(age / start) * 0.36;
    for (let i = 0; i < 3; i++) {
      fx.arc(x + d * 0.22, y + 0.84, 0, size * d, size * 0.92, 0.44,
        i * TAU / 3 + age * 7, 1.89, 0.049, move.boost ? milk : color, alpha);
    }
    if (art.requiresCounter && !move.boost) return;
  }
  for (let i = 0; i < hits; i++) {
    const t = age - start - gap * i;
    const lead = min(start, big ? 0.16 : 0.105);
    const tail = big ? 0.23 : 0.17;
    const a = alpha * unit(1 + t / lead) * unit(1 - t / tail);
    if (!a) continue;
    const u = unit((t + lead) / (lead + tail));
    const v = ease(1 + t / lead);
    const px = x + d * (0.47 + (reach - 0.47) * v);
    const tint = i % 2 ? accent : color;
    switch (art.fx) {
      case 'wave':
      case 'comet': {
        const r = 0.17 + v * 0.45 + u * 0.22;
        for (let j = 0; j < 3; j++) {
          fx.arc(px - d * (0.21 + j * 0.27), height, 0, d * r * 0.45, r * (1 - 0.13 * j),
            0.49, -1.59, 3.18, 0.094 - 0.021 * j, j === 1 ? light : tint, a);
        }
        emblem(fx, p, px, height, 0.22, age * 8, tint, a);
        break;
      }
      case 'crush': {
        const w = reach * (0.21 + 0.79 * v);
        fx.arc(x + d * w * 0.56, y + 0.05, 0, w * 0.66, 0.048, 0.63, 0, TAU, 0.066, tint, a);
        for (let j = 0; j < 7; j++) {
          const h = (j + 0.5) / 7;
          const rise = (0.37 + 0.68 * h) * sin(PI * unit(u * 1.53 - 0.3 * h));
          fx.shard(x + d * w * h, y + 0.54 * rise, 0.24 * cos(j * 2),
            PI / 2 - d * 0.36, rise, 0.089, j % 2 ? tint : light, a);
        }
        fx.spray(px, y + 0.06, d, u, 0.82, 0.98, color, 9, true);
        break;
      }
      case 'spin':
        for (let j = 0; j < 3; j++) {
          const h = age * 17 + j * TAU / 3;
          fx.arc(x, y + 0.52 + j * 0.23, 0, d * reach * 0.84, 0.21, 0.81, h,
            3.64, 0.089, j === 1 ? light : tint, a, d * (0.32 - 0.64 * u));
        }
        break;
      case 'lift':
      case 'claw': {
        const lift = art.fx === 'lift';
        const sign = lift || i % 2 ? 1 : -1;
        const end = sign * (3.98 * u - 0.72);
        for (let j = 0; j < 3; j++) {
          fx.arc(x + d * 0.32, height + (j - 1) * 0.12, 0.36,
            d * (reach - 0.31 - 0.078 * j), lift ? 0.92 : 0.47, 0.17,
            end - sign * 2.21, sign * 2.21, j === 1 ? 0.102 : 0.045,
            j === 1 ? tint : light, a);
        }
        if (lift) fx.spray(px - d * 0.3, y + 0.19, d, u, 0.67, 1.43, tint, 7, true);
        break;
      }
      case 'rush':
        for (let j = -1; j <= 1; j++) {
          fx.ribbon((s) => [px - d * 1.7 * s, height + j * (0.08 + s * 0.33), 0.41 - 0.36 * s],
            j ? 0.058 : 0.14, j ? light : tint, a, false, 8);
        }
        fx.arc(px - d * 0.19, height, 0, d * 0.28, 0.54, 0.41, -1.38, 2.76, 0.085, tint, a);
        break;
      default:
        for (let j = 0; j < 8; j++) {
          const h = j * TAU / 8 + u * 0.5;
          const r = 0.08 + 0.51 * u;
          fx.shard(px + r * cos(h), height + r * sin(h), 0.41,
            h, j % 2 ? 0.24 : 0.49, 0.05, j % 2 ? tint : light, a);
        }
        emblem(fx, p, px, height, 0.21, age * 8, tint, a);
    }
  }
}
