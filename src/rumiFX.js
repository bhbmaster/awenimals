import { moves } from './moves.js';

const { PI, cos, sin, min, max, abs } = Math;
const TAU = 2 * PI;
const ROSE = 0xff1966, CORAL = 0xff413c, GOLD = 0xffbf4b, HOT = 0xfff9ce;
const unit = (x) => min(1, max(0, x));

// World.render has already posed the eye pivots, including the mirror scale,
// head tracking and recoil. The simulation and geometry tests have no rig.
function pupil(node, p, side) {
  const m = node?.matrixWorld?.elements;
  return m
    ? [m[12], m[13], m[14] + 0.016]
    : [p.x + p.dir * (0.32 + 0.091 * side), p.y + 1.28, 0.57 - side * 0.09];
}

function ignite(fx, [x, y, z], charge, age, a, color) {
  const size = 0.012 + charge * 0.041;
  fx.disc(x, y, z, size * 3.8, color, a);
  fx.disc(x, y, z, size, color, a, false);
  fx.disc(x, y, z, size * 0.6, HOT, a, false);
  // Thin, shrinking iris crescents. Let the highlights remain on the release.
  if (charge < 1) {
    const r = 0.061 + 0.15 * (1 - charge) ** 2;
    for (let i = 0; i < 2; i++) {
      fx.arc(x, y, z, r, r, 0.008, age * 14 + i * PI, 2.15, 0.015, i ? color : GOLD, sin(charge * PI));
    }
  }
  fx.shard(x, y, z, 0, size * 6, 0.009, HOT, a);
  fx.shard(x, y, z, PI / 2, size * 3, 0.008, HOT, a);
}

// Keep the beams on separate tracks, even in a side view where one pupil
// would otherwise fire straight through the other. The short launch fan
// opens into two parallel rays with a hot center and feathered outer glow.
function ray(fx, from, tx, ty, side, t, a, beat, color) {
  const [x, y, z] = from;
  const dx = tx - x;
  const length = abs(dx);
  const spread = side * (0.092 + 0.058 * unit(length / 4));
  const reach = 1 - (1 - unit(1 + t / 0.043)) ** 3;
  const path = (u) => [
    x + dx * u,
    y + (ty - y) * u + spread * (1 - (1 - unit(u * (2.1 + length))) ** 3),
    z + (0.77 - z) * u + 0.11 * sin(PI * u),
  ];
  const angle = Math.atan2(ty + spread - y, dx);
  // A quarter turn maps (cos, sin) to (−sin, cos). Offset each row along
  // this perpendicular so the ray keeps its width when Rumi aims uphill.
  const nx = -sin(angle), ny = cos(angle);
  const scale = 0.76 + 0.22 * beat + 0.19 * unit(length / 4);
  let previous;
  for (let i = 0; i <= 16; i++) {
    const u = (i / 16) * reach;
    const [cx, cy, cz] = path(u);
    const w = scale * (0.72 + 0.47 * u + 0.18 * cos(13 * u - 34 * t));
    const row = [-0.155, -0.056, -0.02, 0.02, 0.056, 0.155].map((v) => [
      cx + nx * v * w, cy + ny * v * w, cz,
    ]);
    if (previous) {
      for (let j = 0; j < 5; j++) {
        const layer = j === 0 || j === 4 ? fx.light : fx.ink;
        const tint = j === 2 ? HOT : color;
        const l = j === 0 ? 0 : a, r = j === 4 ? 0 : a;
        layer.tri(previous[j], previous[j + 1], row[j], tint, l, r, l);
        layer.tri(previous[j + 1], row[j], row[j + 1], tint, r, l, r);
      }
    }
    previous = row;
  }
  for (let i = 0; i < 5; i++) {
    const u = (max(0, t) * 2.9 + i * 0.227) % 1;
    const [px, py, pz] = path(u * reach);
    const trail = 0.085 + 0.026 * cos(i * 8 + 21 * t);
    fx.shard(px, py + side * trail, pz, angle, min(0.48, length * 0.094), 0.009,
      i % 2 ? GOLD : color, a * sin(PI * u));
  }
  const tip = path(reach);
  fx.glint(...tip, 0.061 + 0.045 * beat, color, a);
}

export function drawLasers(fx, p, rival, rig) {
  const { age, start, dur } = p.move;
  const t = age - start;
  const a = unit(age / 0.09) * unit((dur - age) / 0.26);
  if (a <= 0) return;
  const left = pupil(rig?.j?.eyeL, p, -1);
  const right = pupil(rig?.j?.eyeR, p, 1);
  const front = p.dir * (left[0] - right[0]) > 0;
  const spec = moves[p.id]?.ultimate;
  const range = spec?.stats[2] ?? 8.4;
  const distance = (rival.x - p.x) * p.dir;
  const inLane = distance > 0 && distance <= range && abs(rival.y - p.y) <= 1.18 && !(rival.dash > 0.092);
  const narrow = rival.pet?.id === 'emmy' || rival.pet?.id === 'kitty';
  const chest = narrow ? 0.21 : 0.42 * (rival.pet?.size ?? 1);
  const targetX = p.x + p.dir * (inLane ? max(0.85, distance - chest) : range);
  const targetY = inLane ? rival.y + (rival.guard ? 0.86 : 0.94) : p.y + 1.18;
  // Stop pulsing after the fourth hit. Only the afterglow lingers through recovery.
  const phase = min((spec?.hits ?? 4) - 0.5, max(0, t) / (spec?.gap ?? 0.125));
  const beat = 0.5 + 0.5 * cos(TAU * phase);
  const fade = a * unit(1 + t / 0.043);
  for (const side of [-1, 1]) {
    const eye = (side < 0) === front ? left : right;
    const color = side < 0 ? CORAL : ROSE;
    if (fade) ray(fx, eye, targetX, targetY, side, t, fade, beat, color);
    ignite(fx, eye, unit(age / start), age, a, color);
  }
  if (inLane && t >= 0) {
    for (let i = 0; i < 11; i++) {
      const u = (t * 4.7 + 0.618 * i) % 1;
      const h = i * 2.4;
      const r = (0.08 + 0.45 * u) * (0.78 + 0.22 * cos(i * 5));
      fx.shard(targetX + r * cos(h), targetY + r * sin(h), 0.77 + 0.12 * sin(i * 13), h,
        0.2 * (1 - u), 0.014, i % 3 ? GOLD : ROSE, a * sin(u * PI));
    }
  }
}
