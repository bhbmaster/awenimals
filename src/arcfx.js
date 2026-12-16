// Color and geometry are driven by the fighter's actual kit and the simulation.
// All shapes reuse the two dynamic layers in Effects. No meshes per projectile.
import { arsenal } from './arsenal.js';
import { drawBiscuit } from './rumiToys.js';
import { shotHeight } from './combat.js';

const { PI, min, max, cos, sin } = Math;
const TAU = 2 * PI;
const WHITE = 0xfff9ef;
const unit = (v) => min(1, max(0, v));

// Fade a broad, transparent body into a narrow edge, like a brush stroke.
// Samples return inner and outer positions so foreshortening works in 3D.
function blade(fx, path, color, alpha, steps = 14) {
  let [inside, edge] = path(0);
  for (let i = 1; i <= steps; i++) {
    const [next, tip] = path(i / steps);
    fx.ink.tri(inside, edge, next, color, 0, alpha, 0);
    fx.ink.tri(next, edge, tip, color, 0, alpha, alpha);
    inside = next;
    edge = tip;
  }
}

// Follow the arcing paws. The leading edge passes through the strike's
// effective height at contact, leaving the pet's head behind the crescent.
export function drawArc(fx, p) {
  const { name, age, start } = p.move;
  const { x, y, dir: d } = p;
  const colors = arsenal[p.id].colors;
  const rising = name === 'upper' || name === 'breaker';
  const dive = name === 'dive';
  const lead = min(start, 0.124);
  const u = unit((age - start + lead) / (lead + (rising ? 0.195 : 0.142)));
  if (!u || u >= 1) return;
  const alpha = sin(PI * u) ** 0.7;
  const turn = 1 - (1 - u) ** 2;
  const end = rising ? -1.72 + 3.52 * turn : dive ? 1.07 - 2.62 * turn : 0.86 - 2.19 * turn;
  const sweep = (rising ? 1 : -1) * min(1, u * 4) * (2.55 - u * 0.64);
  const height = rising ? 1.11 : dive ? 0.86 : 1.04;
  const rx = rising ? 1.16 : 1.19;
  const ry = rising ? 1.08 : dive ? 0.85 : 0.6;
  const at = (v, inset = 0) => {
    const h = end - (1 - v) * sweep;
    return [
      x + d * (0.31 + (rx - inset) * cos(h)),
      y + height + (ry - inset * 0.88) * sin(h),
      0.36 + 0.19 * sin(PI * v) - 0.23 * v,
    ];
  };
  blade(fx, (v) => [at(v, 0.39 * sin(PI * v)), at(v)], colors[0], alpha);
  fx.ribbon((v) => at(v), 0.064, colors[1], alpha, false, 16);
  fx.ribbon((v) => at(0.92 * v, 0.095 * sin(PI * v)), 0.026, WHITE, 0.95 * alpha, false, 13);
  fx.ribbon((v) => at(0.19 + 0.76 * v, -0.108 * sin(PI * v)), 0.023, colors[2], alpha, false, 13);
  if (rising) {
    fx.spray(x + d * 0.45, y + 0.09, d, u, 1.13, 1.53, colors[1], 8, true);
  } else {
    fx.wake(p, y + 0.6, 0.85 + u * 0.45, dive ? 0.8 : -0.24, colors[0], 0.8 * alpha, d);
  }
}

export function drawFlip(fx, p) {
  const u = unit(p.flipAge / p.flipDuration);
  if (!u || u >= 1) return;
  const { x, y, dir, flip } = p;
  const colors = arsenal[p.id].colors;
  // Shift and scale a half cosine to go from 0 to 1 with flat ends.
  // The arc accelerates into the flip and slows again before landing.
  const phase = TAU * (0.5 - 0.5 * cos(PI * u));
  const a = sin(PI * u);
  for (let i = 0; i < 3; i++) {
    const h = 1.42 - phase + (i * TAU) / 3;
    const r = 0.83 + i * 0.06;
    fx.arc(x, y + 0.79, -0.14, dir * flip * r, r, 0.25, h, 1.79, 0.068 * a, colors[i], a);
    fx.arc(
      x,
      y + 0.79,
      -0.14,
      dir * flip * (r + 0.083),
      r + 0.083,
      0.25,
      h + 0.3,
      0.97,
      0.018,
      WHITE,
      0.8 * a,
    );
  }
}

export function chargeShot(fx, p) {
  const { x, y, dir, move } = p;
  const { colors } = arsenal[p.id];
  const q = unit(move.age / move.start);
  const a = q * unit(1 - (move.age - move.start) / 0.14);
  if (!a) return;
  const px = x + dir * 0.61,
    py = shotHeight({ originY: y, m: move }, 0);
  fx.disc(px, py, 0.37, 0.44 * q, colors[0], 0.87 * a);
  for (let i = 0; i < 3; i++) {
    const h = q * 4.7 + (TAU * i) / 3;
    const radius = 0.61 - 0.44 * q;
    fx.arc(px, py, 0.26, dir * radius, radius, 0.13, h, 1.71, 0.05, colors[i], a);
  }
  fx.glint(px, py, 0.38, 0.106 * q, colors[1], a);
}

export function impactShot(fx, x, y, d, u, a, colors) {
  for (let i = 0; i < 3; i++) {
    const r = 0.13 + u * (0.92 - i * 0.14);
    fx.arc(
      x,
      y,
      0.42,
      r * 0.71,
      r,
      0.21,
      u + (i * TAU) / 3,
      2.85,
      0.092 * a,
      colors[i],
      1 - u * 0.66,
      d * 0.41,
    );
  }
}

// Sample the same trajectory at earlier times. A bounce leaves a little
// scallop, and a shot stays attached to its trail if its owner turns around.
function trail(fx, shot, colors, span) {
  const { dir: d, age, x, speed } = shot;
  // Stop the trail at the launch or the latest change of direction.
  // Reconstructing positions from elapsed time gives the same curve at
  // 30 and 60 frames per second without saving a list of old positions.
  const length = min(age - (shot.returnedAt ?? 0), span / speed);
  if (!length) return;
  const path = (v, side) => {
    const dt = (1 - v) * length;
    const h = (age - dt) * 22;
    return [
      x - d * dt * speed,
      shotHeight(shot, age - dt) + side * v * (0.1 + 0.06 * cos(h)),
      0.15 + 0.105 * side * v * sin(h),
    ];
  };
  for (const side of [-1, 1]) {
    blade(fx, (v) => [path(v, 0), path(v, 1.4 * side)], colors[0], 0.44, 12);
    fx.ribbon((v) => path(v, side), 0.049, colors[side < 0 ? 0 : 1], 0.9, false, 14);
  }
  fx.ribbon((v) => path(v, 0), 0.066, colors[2], 0.85, false, 14);
  for (let i = 0; i < 6; i++) {
    const v = (i * 0.618 + age * 3.4) % 1;
    const [px, py] = path(1 - v, 0);
    fx.shard(
      px,
      py + sin(i * 9.3) * (0.07 + 0.22 * v),
      0.22,
      v * 3.1 - age * 2,
      0.11 * (1 - v),
      0.021,
      colors[i % 3],
      (1 - v) * 0.92,
    );
  }
}

// Give the projectile itself a recognizable silhouette, independent of its hue.
export function drawShot(fx, shot) {
  const { x, y, age, dir: d, m, p } = shot;
  const colors = arsenal[p.id].colors;
  const [main, accent, light] = colors;
  const phase = age * 8;
  const z = 0.24;
  trail(fx, shot, colors, m.name === 'comet' ? 1.84 : 1.28);
  fx.disc(x, y, z, 0.49, main, 0.73);
  switch (m.name) {
    case 'biscuit':
      return drawBiscuit(fx, shot);
    case 'quasar':
      fx.disc(x, y, z, 0.19, accent, 0.94, false);
      for (let i = 0; i < 4; i++) {
        const h = phase + (i * PI) / 4;
        fx.shard(x, y, z, h, i % 2 ? 0.43 : 0.73, 0.067, i % 2 ? main : light, 1);
      }
      fx.arc(x, y, z, 0.37, 0.096, 0.19, 0, TAU, 0.025, main, 1, 0.55 + 0.21 * sin(phase));
      fx.glint(x, y, z, 0.14, light, 1);
      break;
    case 'kaleido':
      // Six tumbling prism facets with a bright center.
      for (let i = 0; i < 6; i++) {
        const h = (i * TAU) / 6 + phase;
        const tint = colors[i % 3];
        const rim = (offset) => [x + 0.23 * cos(h + offset), y + 0.23 * sin(h + offset), z];
        fx.ink.tri([x, y, z], rim(0), rim(TAU / 6), tint, 0.65, 1, 1);
        fx.shard(x + 0.29 * cos(h), y + 0.29 * sin(h), z, h, 0.15, 0.044, tint, 1);
      }
      fx.glint(x, y, z, 0.17, WHITE, 1);
      break;
    case 'riddle':
      // Bender's question mark always reads left to right.
      fx.disc(x, y, z, 0.262, accent, 0.95, false);
      fx.arc(x, y, z, 0.27, 0.27, 0.02, 0, TAU, 0.027, main, 1);
      fx.arc(x, y + 0.077, z, 0.105, 0.1, 0, -PI / 2, PI * 1.53, 0.076, light, 1);
      fx.shard(x, y - 0.04, z, PI / 2, 0.12, 0.046, light, 1);
      fx.disc(x, y - 0.15, z, 0.037, WHITE, 1, false);
      break;
    case 'comet':
      for (let i = -1; i <= 1; i++) {
        const offset = 0.11 * i;
        const l = min(1.04 - 0.34 * i * i, (age - (shot.returnedAt ?? 0)) * shot.speed);
        fx.ink.tri(
          [x - d * l, y + offset + 0.08 * sin(phase * 3 + i), z],
          [x, y + offset + 0.14, z],
          [x, y + offset - 0.14, z],
          i ? accent : main,
          0,
          1,
          1,
        );
      }
      fx.disc(x, y, z, 0.235, main, 1, false);
      fx.disc(x + 0.032 * d, y, z, 0.17, light, 0.91, false);
      fx.arc(x, y, z, d * 0.31, 0.32, 0.11, -1.31, 2.62, 0.039, accent, 1);
      fx.glint(x + d * 0.065, y, z, 0.139, WHITE, 1);
      break;
    case 'veto':
      fx.disc(x, y, z, 0.22, 0x410544, 0.94, false);
      fx.arc(x, y, z, 0.24, 0.24, 0.04, 0, TAU, 0.046, main, 1);
      for (const s of [-1, 1]) {
        fx.shard(x, y, z, (s * PI) / 4, 0.81, 0.084, main, 1);
        fx.shard(x, y, z, (s * PI) / 4, 0.59, 0.022, light, 1);
      }
      break;
    case 'fizz':
      fx.disc(x, y, z, 0.268, accent, 0.43, false);
      fx.arc(x, y, z, 0.27, 0.27, 0.04, 0, TAU, 0.037, main, 1);
      fx.arc(x, y, z, 0.19, 0.19, 0, 1.78, 1, 0.047, WHITE, 1);
      for (let i = 0; i < 4; i++) {
        const h = phase + i * 1.57;
        const r = i % 2 ? 0.35 : 0.128;
        fx.disc(x + r * cos(h), y + r * sin(h), z, 0.044 + 0.013 * cos(h), light, 0.93, false);
      }
      break;
    case 'ripple':
      // A wave curls over the pink inner bead as it skips along the floor.
      fx.disc(x, y, z, 0.138, accent, 1, false);
      fx.ribbon(
        (v) => {
          const h = -1.2 + 7.8 * v;
          const r = 0.33 - 0.21 * v;
          return [x + d * r * cos(h), y + r * sin(h), z + 0.05 * sin(h)];
        },
        0.139,
        main,
        1,
        false,
        27,
      );
      fx.arc(x, y, z, d * 0.33, 0.32, 0.05, -1.18, 3.26, 0.04, light, 1);
      fx.arc(x, 0.042, 0, 0.48, 0.031, 0.27, 0, TAU, 0.026, main, unit(1 - y));
      break;
    case 'floe':
      // Cut ice, with its lit face changing as the floe rotates.
      for (let i = 0; i < 6; i++) {
        const h = phase + (i * TAU) / 6;
        const point = (k, r) => [x + r * cos(h + k), y + r * sin(h + k), z];
        const tip = point(0, 0.35),
          center = [x, y, z + 0.12];
        fx.ink.tri(center, tip, point(-PI / 6, 0.19), main, 1, 0.83, 1);
        fx.ink.tri(center, tip, point(PI / 6, 0.19), accent, 1, 0.83, 1);
        fx.shard(
          x + 0.155 * cos(h),
          y + 0.155 * sin(h),
          z,
          h,
          0.456,
          0.024,
          light,
          0.83 + 0.17 * cos(h),
        );
      }
      fx.glint(x, y, z, 0.097, WHITE, 1);
      break;
    case 'trill':
      fx.arc(x, y, z, 0.3, 0.3, 0, phase, 4.93, 0.035, accent, 1);
      fx.disc(x - 0.051, y - 0.107, z, 0.115, main, 1, false);
      fx.ribbon((v) => [x + 0.034, y - 0.14 + 0.35 * v, z], 0.074, main, 1, true, 2);
      fx.ribbon((v) => [x + 0.03 + 0.132 * v, y + 0.19 - 0.1 * v * v, z], 0.077, main, 1, true, 6);
      fx.glint(x - 0.081, y - 0.061, z, 0.057, WHITE, 0.87);
      break;
    case 'fetch':
      fx.disc(x, y, z, 0.232, accent, 1, false);
      for (const side of [-1, 1]) {
        const angle = -phase * d * 2;
        fx.ribbon(
          (v) => {
            const h = (v - 0.5) * 2.22;
            const dx = side * (0.27 - 0.18 * cos(h)),
              dy = 0.196 * sin(h);
            return [x + dx * cos(angle) - dy * sin(angle), y + dx * sin(angle) + dy * cos(angle), z];
          },
          0.032,
          WHITE,
          1,
          true,
          10,
        );
      }
      fx.disc(x - 0.061, y + 0.07, z, 0.158, WHITE, 0.81);
      fx.arc(x, y, z, 0.23, 0.23, 0, 0, TAU, 0.017, main, 1);
      break;
    case 'tempo':
      fx.disc(x, y, z, 0.26, 0x310b58, 0.93, false);
      fx.arc(x, y, z, 0.28, 0.28, 0, 0, TAU, 0.046, main, 1);
      for (let i = -2; i <= 2; i++) {
        const height = (0.19 - 0.017 * i * i) * (0.72 + 0.28 * cos(phase * 3 + 2 * i));
        fx.ribbon(
          (v) => [x + i * 0.081, y + (2 * v - 1) * height, z],
          0.041,
          i % 2 ? main : light,
          1,
          true,
          2,
        );
      }
      break;
    default:
      fx.disc(x, y, z, 0.226, main, 1, false);
      fx.glint(x, y, z, 0.17, light, 1);
  }
}
