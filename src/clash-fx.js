// These two counters use the existing stroke/glow buffers. The clock here is
// the burst age, so the impact can unfold while both fighters are in hit stop.
const { sin, cos, PI, min, max, abs } = Math;
const TAU = PI * 2;
const hot = 0xffffe8, gold = 0xffb830, amber = 0xfb7025;
const beam = [0x186aff, 0x38e6ff], nova = [0x6312ba, 0xe27aff], lasers = [0xff175f, 0xff5541];
const palette = (name) => name === 'beam' ? beam : name === 'lasers' ? lasers : name === 'nova' ? nova : null;
const waves = { loud: 0xf597ff, echo: 0xb597ff, roar: 0xffd38a };
const tintOf = (p, move) => palette(move)?.[1] ?? waves[move] ?? p.pet.color;
const unit = (x) => min(1, max(0, x));
const out = (x) => 1 - (1 - unit(x)) ** 3;

// A bark, honk or drumbeat sends pressure rings into the clash. Kitty's
// rhythm rises off the floor as in her original dance.
function sound(fx, p, move, d, x, y, t, a) {
  const tint = tintOf(p, move), reach = abs(p.x - x);
  const origin = p.x + d * min(reach * 0.46, 0.51);
  const height = p.y + (move === 'dance' ? 0.14 : move === 'drum' ? 1 : 1.19);
  const broad = move === 'drum' || move === 'roar';
  const count = reach < 1.3 ? 1 : 3;
  fx.glint(origin, height, 0.47, 0.14 * a, tint, a);
  for (let i = 0; i < count; i++) {
    const u = (i + 0.34 + min(0.58, t * 2)) / count;
    const r = (0.13 + u * (broad ? 0.57 : 0.36)) * a;
    const px = origin + (x - origin) * u;
    const py = height + (y - height) * u;
    fx.arc(px, py, 0.36, d * r * 0.4, r, 0.18, 0, TAU, (broad ? 0.069 : 0.043) * a, tint, a);
    fx.arc(px + d * 0.045, py, 0.37, d * r * 0.4, r, 0.18, -1.37, 2.74, 0.02 * a, hot, a);
  }
}

// Retain the original caster's silhouette even when the moves have been
// cancelled. Both of Rumi's rays follow the posed eyes into the collision.
function stream(fx, p, move, rig, d, x, y, t, a) {
  if (!a) return;
  const colors = palette(move);
  if (!colors) return sound(fx, p, move, d, x, y, t, a);
  const [ink, glow] = colors;
  const twin = move === 'lasers';
  const reach = abs(p.x - x);
  const close = unit((1.18 - reach) * 1.45);
  const width = (twin ? 0.076 : 0.21) * a * (1 - 0.42 * close);
  for (let strand = 0; strand < (twin ? 2 : 1); strand++) {
    const eye = twin && rig?.j?.[strand ? 'eyeR' : 'eyeL']?.matrixWorld?.elements;
    const from = eye ? eye[12] : p.x + d * min(reach * 0.72, twin ? 0.32 : move === 'nova' ? 0.78 : 0.86);
    const height = eye ? eye[13] : p.y + (twin ? 1.28 : move === 'nova' ? 1.17 : 1.45) - close * 0.14;
    const depth = eye ? eye[14] + 0.016 : 0.59;
    const path = (u) => [
      from + (x - from) * u,
      height + (y - height) * u + (twin ? (strand ? 0.11 : -0.11) * sin(PI * u) : 0),
      depth + (0.56 - depth) * u,
    ];
    const color = strand ? glow : ink;
    fx.ribbon(path, width * 2.1, color, a, false, 12);
    fx.ribbon(path, width * 1.34, glow, a, false, 12);
    fx.ribbon(path, width * 0.75, move === 'nova' ? 0x26073f : hot, a, false, 12);
    fx.glint(from, height, depth, width * 0.89, glow, a);
    // A pair of traveling filaments winds tighter toward the pressure front.
    if (!twin) for (const s of [-1, 1]) {
      fx.ribbon((u) => {
        const pt = path(u);
        const h = 11 * u - 24 * t, r = s * width * (1.24 - 0.84 * u ** 3);
        pt[1] += r * cos(h);
        pt[2] += r * sin(h);
        return pt;
      }, 0.035 * a, s > 0 ? hot : glow, a, false, 18);
    }
  }
}

// First compress the two beams, then release the stored charge sideways
// as a split shock front. The ground ripple stays planted through recoil.
export function drawClash(fx, b, rigs) {
  const { x, y, left, right, leftMove, rightMove } = b.detail;
  const t = unit(b.t / b.life);
  const crush = unit(t * 4), release = unit((t - 0.24) / 0.76);
  const pressure = 1 - out(release * 2.5);
  const wave = out(release), fade = 1 - release * release;
  const leftColor = tintOf(left, leftMove);
  const rightColor = leftMove === rightMove ? gold : tintOf(right, rightMove);
  const r = (0.28 + 0.14 * sin(PI * crush) - 0.08 * crush + 0.61 * wave) * fade;
  const z = 0.59;
  stream(fx, left, leftMove, rigs?.[left.side], 1, x, y, t, pressure);
  stream(fx, right, rightMove, rigs?.[right.side], -1, x, y, t, pressure);
  const flash = (1 - unit(release * 1.8)) ** 2;
  const radius = 0.32 + 0.26 * crush + 1.19 * wave;
  for (const d of [-1, 1]) {
    const tint = d < 0 ? leftColor : rightColor;
    fx.disc(x + d * r * 0.65, y, z, 2.36 * r, tint, fade * 0.86);
    fx.arc(x, y, z, radius * d, radius, 0.11, -1.57, PI, 0.057 * fade, tint, fade);
    if (release) {
      fx.arc(x, 0.056, 0, d * radius * 1.28, 0.022, radius * 0.67,
        -1.57, PI, 0.056 * fade, tint, 0.8 * sin(PI * release));
    }
    // The colored crescents remain readable even on bright outdoor stages.
    const h = -1.55 + t * 4;
    fx.arc(x, y, z, d * r, d * r, 0.12, h, 3.08, 0.145 * fade, tint, fade);
    fx.arc(x, y, z, d * r * 0.9, d * r * 0.9, 0.12, h, 2.72, 0.033 * fade, hot, fade);
  }
  if (flash) {
    fx.disc(x, y, z, r * 0.8, hot, flash, false);
    fx.shard(x, y, z, PI / 2, 1.36 + 1.38 * crush, 0.091 * flash, hot, flash);
    fx.shard(x, y, z, 0, 0.8 + 1.73 * wave, 0.062 * flash, hot, flash);
  }
  for (let i = 0; i < 26; i++) {
    const h = i * 2.4;
    const distance = (0.42 + 0.35 * crush + wave * 1.37) * (0.76 + 0.32 * sin(i * 4.7));
    const tint = i % 3 === 0 ? hot : cos(h) < 0 ? leftColor : rightColor;
    fx.shard(x + distance * cos(h), y + distance * sin(h) - 0.46 * release ** 2,
      z + 0.29 * sin(7 * i), h, (0.13 + (i % 4) * 0.072) * fade, 0.023 * fade, tint, fade);
  }
}

// A glowing paw stamp marks the actual point of the perfect guard.
export function drawFetch(fx, b) {
  const { x, y, dir: d } = b.detail;
  const t = unit(b.t / b.life), u = out(t), a = 1 - t * t;
  const r = 0.23 + 0.48 * u, z = 0.74;
  fx.disc(x, y, z, 1.32 * r, gold, a);
  fx.arc(x, y, z, d * r * 0.62, r, 0.22, 0, TAU, 0.053 * a, gold, a);
  fx.arc(x, y, z, d * r * 0.78, 1.17 * r, 0.25, -1.57, PI, 0.031 * a, hot, a);
  const size = 0.15 + 0.2 * out(t * 3), alpha = unit((1 - t) * 1.75);
  fx.disc(x, y, z, size, amber, alpha, false);
  fx.disc(x, y - 0.2 * size, z, size * 0.42, hot, alpha, false);
  for (const side of [-1, 1]) {
    fx.disc(x + side * size * 0.25, y - size * 0.36, z, size * 0.27, hot, alpha, false);
    fx.disc(x + side * size * 0.23, y + 0.53 * size, z, size * 0.2, hot, alpha, false);
    fx.disc(x + side * size * 0.62, y + 0.22 * size, z, size * 0.18, hot, alpha, false);
  }
  for (let i = -4; i <= 4; i++) {
    const h = i * 0.33, span = (0.21 + 0.88 * u) * (i % 2 ? 0.71 : 1);
    fx.shard(x + d * span * cos(h), y + span * sin(h), z,
      d * h, 0.29 * a, 0.023 * a, i % 2 ? hot : gold, a);
  }
}

// Two golden chevrons point home. They follow the shot's own clock and
// never cover its silhouette or march ahead during hit stop.
export function drawReturn(fx, shot) {
  const { x, y, dir: d, age, returnedAt } = shot;
  const travel = (age - returnedAt) * (shot.speed ?? 6.55);
  for (let i = 0; i < 2; i++) {
    const offset = 0.39 + i * 0.22;
    const a = unit((travel - offset) * 3);
    if (!a) continue;
    const px = x - d * offset;
    for (const s of [-1, 1]) {
      fx.shard(px, y + s * 0.083, 0.65, -d * s * 0.86, 0.29, 0.057, i ? gold : hot, a);
    }
  }
}
