import { arsenal } from './arsenal.js';
import { RALLY_HOLD, RALLY_SECONDS } from './comeback.js';

const { sin, cos, PI, min, max, abs } = Math;
const GOLD = 0xffbf27,
  CORE = 0xfff5a4;
const smooth = (v) => {
  const a = min(1, max(0, v));
  return a * a * (3 - 2 * a);
};

// Second Wind uses the match clock throughout. Hit stop freezes the entire field.
export function drawRally(fx, p, t) {
  const active = p.rallyTime > 0;
  const charge = active ? 1 : smooth(p.rallyCharge / RALLY_HOLD);
  if (!charge) return;
  // The match stores seconds remaining. Use elapsed time for the burst
  // at activation and time remaining for the fade as the bonus expires.
  const age = active ? RALLY_SECONDS - p.rallyTime : 0;
  const flare = active ? 1 - smooth(age / 0.42) : 0;
  const alpha = active ? smooth(p.rallyTime / 0.52) : charge * 0.75;
  const scale = p.pet.size * (p.pet.modelScale ?? 1);
  const upright = ['emmy', 'pesto', 'kitty'].includes(p.pet.id);
  const x = p.x - p.dir * scale * (upright ? 0.06 : 0.27);
  const y = p.y + 0.045;
  const radius = scale * (upright ? 0.72 : 0.94) * (1 + 0.12 * flare);
  const height = scale * (1.1 + charge * 0.86 + 0.16 * flare);
  const [edge, accent, spark] = arsenal[p.id].colors;

  // At the paws the ring winds inward as guard builds, then sheds one shock wave.
  const r = radius * (1.24 - 0.32 * charge + 0.04 * sin(t * 5));
  if (flare) {
    const wave = radius * (1 + 0.82 * (1 - flare));
    fx.arc(x, y, 0, wave, 0, wave * 0.72, 0, 2 * PI, 0.064 * flare, CORE, flare);
  }
  for (let side = 0; side < 2; ++side) {
    const phase = PI * side + 5 * t;
    fx.ribbon(
      (v) => {
        const h = phase + 4.25 * v;
        return [x + r * cos(h), y + 0.29 * v * v, 0.73 * r * sin(h)];
      },
      0.046,
      side ? GOLD : accent,
      0.94 * alpha,
      false,
      20,
    );
  }

  // A fan of tapered flames on the back half of an ellipse. The depth buffer
  // cuts out the moving silhouette, even if a pet crouches, jumps or turns.
  for (let i = -5; i <= 5; ++i) {
    const s = i / 5;
    const phase = i * 2.63 + t * 7;
    const length = height * (1.09 - 0.29 * s * s + 0.105 * sin(phase) + 0.05 * cos(t * 12 + i));
    const tint = i % 2 ? edge : accent;
    let inner, outer, halo;
    for (let j = 0; j <= 6; ++j) {
      const v = j / 6;
      const belly = sin(v * PI);
      const dx = radius * (s * (0.73 + 0.33 * belly + 0.15 * v) + 0.09 * v * sin(phase - 6 * v));
      const h = y + v * length;
      const z = -0.65 + 0.43 * s * s;
      const width = scale * (1 - v) * (0.11 + 0.15 * belly);
      const w = i < 0 ? -width : width;
      const a = [x + dx - w, h, z],
        b = [x + dx, h, z],
        c = [x + dx + w * 1.55, h, z];
      if (j) {
        const k = alpha * (0.53 + 0.32 * belly + 0.15 * flare);
        fx.ink.tri(inner, outer, a, GOLD, 0, k, 0);
        fx.ink.tri(a, outer, b, GOLD, 0, k, k);
        fx.light.tri(inner, outer, a, CORE, 0, k, 0);
        fx.light.tri(a, outer, b, CORE, 0, k, k);
        fx.light.tri(outer, halo, b, tint, k, 0, k);
        fx.light.tri(halo, c, b, tint, 0, 0, k);
      }
      inner = a;
      outer = b;
      halo = c;
    }
  }

  // Traveling forks crackle outside the shoulders. Keep the near side below the face.
  for (const side of [-1, 1]) {
    const phase = t * 3 + side * 1.3;
    const lift = 0.13 + 0.14 * sin(phase);
    fx.ribbon(
      (v) => {
        const jag = 0.08 * sin(27 * v + phase * 4) + 0.035 * sin(18 * v - phase);
        const outward = 0.9 + 0.27 * sin(v * PI) + jag;
        return [x + side * radius * outward, y + height * (lift + 0.7 * v), 0.33 - 0.71 * v];
      },
      0.026,
      side > 0 ? spark : CORE,
      alpha * (0.63 + 0.3 * cos(phase)),
      false,
      12,
    );
  }
  for (let i = 0; i < 18; ++i) {
    const v = (t * (0.73 + (i % 5) * 0.12) + i * 0.618) % 1;
    const h = i * 2.4 + 1.7 * v;
    const dx = cos(h) * (0.74 + 0.47 * v);
    const z = sin(h) * 0.58;
    const near = smooth((z + 0.24) / 0.42) * smooth((1.05 - abs(dx)) / 0.25);
    const py = y + height * v * (0.94 - 0.67 * near);
    const glow = alpha * sin(PI * v);
    const color = i % 3 ? CORE : spark;
    fx.shard(x + radius * dx, py, z, PI / 2 + 0.33 * sin(h), 0.044 + 0.11 * glow, 0.014, color, glow);
    if (i % 6 === 0) fx.disc(x + radius * dx, py, z, 0.095, GOLD, 0.83 * glow);
  }
}
