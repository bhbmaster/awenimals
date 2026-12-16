// Shared combat buffers. No particles survive a reset, and every trajectory
// can be sampled directly from the move or impact clock during hit stop.
const { sin, cos, PI, min, max } = Math;
const TAU = PI * 2, WHITE = 0xf6ffff, CYAN = 0x3ceaff, PEARL = 0xffc3fd;
const TEAL = 0x00cbbd, SEA = 0x08679b, MINT = 0x95ffec, GOLD = 0xffbd2d;
const SILT = 0x522626, CLAY = 0xb65725, SAND = 0xffb759;
const PINK = 0xff53ba, PLUM = 0xbb29aa;
const unit = x => min(1, max(0, x));
const out = x => 1 - (1 - unit(x)) ** 3;

function star(fx, x, y, z, r, color, a) {
  fx.disc(x, y, z, 1.26 * r, color, .84 * a);
  fx.shard(x, y, z, .21, r * 1.34, r * .16, color, a);
  fx.shard(x, y, z, .21 + PI / 2, r * 1.93, r * .12, WHITE, a);
}

// A transparent center, a thicker lower meniscus and two offset reflections.
function bubble(fx, x, y, z, r, a) {
  fx.disc(x, y, z, r, CYAN, .16 * a, false);
  fx.arc(x, y, z, r, r, .022, 0, TAU, .082 * r, CYAN, a);
  fx.arc(x, y, z, r * .8, r * .78, .026, 1.68, 1.07, .135 * r, WHITE, a);
  fx.arc(x, y, z, r * .91, r * .9, .022, 3.98, 1.92, .095 * r, PEARL, a);
  fx.glint(x + r * .53, y + r * .57, z, .154 * r, WHITE, a);
}

function bubbles(fx, p, spec, reach, reduced) {
  const { age, start, n } = p.move;
  for (let i = 0; i < 2; i++) {
    const elapsed = age - i * spec.gap;
    if (elapsed <= 0 || n > i) continue;
    const q = unit(elapsed / start);
    const a = unit(4 * q) * unit(1 - (elapsed - start) / .12) * (reduced ? .64 : 1);
    const x = p.x + p.dir * (.39 + (reach - .54) * q);
    const y = p.y + .99 + (i ? .23 : -.32) * q + (reduced ? 0 : .19 * sin(PI * q));
    const r = .116 + q * (i ? .26 : .17);
    bubble(fx, x, y, .49, r, a);
    if (!reduced) {
      for (let j = 1; j <= 3; j++) {
        const u = j * r * .63;
        fx.glint(x - p.dir * (u + r), y + .11 * sin(8 * q + j), .39, r * .22 / j, CYAN, a);
      }
    }
  }
}

// Wet clods are darker underneath. Keep the glints small so the mud reads
// as earth rather than another bright water attack.
function clod(fx, x, y, z, r, a) {
  const center = [x, y, z];
  let prev = [x + r, y, z];
  for (let i = 1; i <= 9; i++) {
    const h = i * TAU / 9, radius = r * (1 + .22 * sin(4 * h));
    const point = [x + radius * cos(h), y + radius * sin(h), z];
    fx.ink.tri(center, prev, point, SILT, a);
    fx.light.tri(center, prev, point, CLAY, .84 * a, .26 * a, .26 * a);
    prev = point;
  }
  fx.shard(x - .26 * r, y + .53 * r, z, .48, .73 * r, .13 * r, SAND, .9 * a);
}

function slide(fx, x, d, span, phase, a, reduced) {
  // A broken bank of wet soil rolls along the ground ahead of Moo Deng.
  const crest = u => [
    x + d * span * u,
    .062 + (.12 + .23 * u + .061 * sin(22 * u - phase) + .036 * cos(43 * u)) * sin(PI * u) ** .48,
    .51 + .08 * cos(13 * u),
  ];
  let prev = crest(0);
  for (let i = 1; i <= 26; i++) {
    const q = i / 26, point = crest(q);
    const foot = [prev[0], .021, prev[2]], end = [point[0], .021, point[2]];
    fx.ink.tri(prev, point, foot, SILT, .91 * a, .91 * a, .72 * a);
    fx.ink.tri(point, end, foot, SILT, .91 * a, .72 * a, .72 * a);
    fx.light.tri(prev, point, foot, CLAY, a, a, .11 * a);
    fx.light.tri(point, end, foot, CLAY, a, .11 * a, .11 * a);
    prev = point;
    if (!reduced && i % 2 === 0) {
      const lift = (q * 4.7 + phase * .17) % 1;
      clod(fx, point[0] - d * .31 * lift, point[1] + .25 * sin(PI * lift),
        point[2] + .09, .069 + .023 * cos(i), a * sin(PI * lift));
    }
  }
  fx.ribbon(crest, .042, CLAY, .68 * a, false, 26);
  fx.ribbon(u => [x + d * span * u, .058, .61 * sin(PI * u)], .057, SILT, .85 * a, false, 12);
}

// Sweep a translucent sheet up from the lane, then roll its lip back under
// the crest. The two edges share the same turn but have different radii,
// leaving a hollow barrel under the foam.
function breaker(fx, x, d, span, height, phase, a, reduced) {
  const radius = min(.33 * height, .31 * span);
  const edge = (u, outer) => {
    const z = .33 + .32 * u + .082 * sin(8 * u - phase);
    const r = outer ? radius : .38 * radius;
    const shoulder = span - radius;
    if (u < .62) {
      const s = u / .62;
      const rise = outer ? s * s * (3 - 2 * s) : s ** 5 * (6 - 5 * s);
      return [x + d * s * shoulder, .047 + rise * (.66 * height + r), z];
    }
    const v = (u - .62) / .38, h = PI * (.5 - 1.28 * v), curl = r * (1 - .34 * v);
    return [x + d * (shoulder + curl * cos(h)), .047 + .66 * height + curl * sin(h), z];
  };
  let upper = edge(0, true), lower = edge(0, false);
  for (let i = 1; i <= 32; i++) {
    const u = i / 32, top = edge(u, true), bottom = edge(u, false);
    // Give shared vertices identical tint and opacity, including the
    // diagonal inside each quad, so the thin lip has no visible facets.
    fx.ink.tri(upper, lower, top, SEA, .84 * a, .76 * a, .84 * a);
    fx.ink.tri(lower, bottom, top, SEA, .76 * a, .76 * a, .84 * a);
    fx.ink.tri(upper, lower, top, TEAL, a, .08 * a, a);
    fx.ink.tri(lower, bottom, top, TEAL, .08 * a, .08 * a, a);
    fx.light.tri(upper, lower, top, MINT, .72 * a, 0, .72 * a);
    fx.light.tri(lower, bottom, top, MINT, 0, 0, .72 * a);
    upper = top;
    lower = bottom;
    if (i > 6) {
      const v = (u * 9.1 + phase * .14) % 1;
      const offset = reduced ? .03 : (.31 + .15 * cos(i * 6.9)) * v;
      fx.disc(top[0] - d * offset, top[1] + offset * (1 - v * .54), top[2],
        .027 + .038 * (1 - v), WHITE, a * sin(v * PI), false);
      if (i > 17) fx.disc(...top, .041 + .022 * sin(27 * i + phase), WHITE, .89 * a, false);
    }
    if (i % 7 === 3) star(fx, top[0], top[1] + .069, top[2], .112 + .048 * sin(i + phase), GOLD, a);
  }
  fx.ribbon(u => edge(u, true), .076, WHITE, a, false, 32);
  fx.ribbon(u => edge(u, false), .043, MINT, a, false, 32);
  fx.ribbon(u => {
    const p = edge(u, true), q = edge(u, false);
    const width = .29 + .071 * sin(18 * u - phase);
    return [p[0] + width * (q[0] - p[0]), p[1] + width * (q[1] - p[1]), p[2]];
  }, .021, GOLD, .94 * a, false, 32);
  fx.ribbon(u => [x + d * span * u, .068 + .045 * sin(PI * u), .45 * sin(PI * u)],
    .036, GOLD, .94 * a, false, 16);
}

// A pair of fuzzy, charged filaments. The same sampled bends carry both
// the pink sheath and the white core. They draw inward as the gap closes.
function cling(fx, from, to, y, phase, a, reduced) {
  for (const sign of [-1, 1]) {
    const path = u => {
      const bow = sin(PI * u), kink = sin(43 * u + phase) + .48 * cos(69 * u - phase);
      return [from + (to - from) * u,
        .76 + u * (y - .76) + bow * (.18 * sign + .066 * kink),
        .48 + sign * .11 * bow];
    };
    fx.ribbon(path, .082, PLUM, .87 * a, false, 20);
    fx.ribbon(path, .043, PINK, a, false, 20);
    fx.ribbon(path, .014, WHITE, a, false, 20);
    if (reduced) continue;
    for (let i = 0; i < 6; i++) {
      const u = 1 - (i / 6 + .082 * phase) % 1;
      const [x, h, z] = path(u);
      const weight = a * sin(PI * u);
      fx.shard(x, h, z, sign * (1.17 + .49 * sin(17 * u)), .15, .019, PEARL, weight);
      if (i % 2 === 0) star(fx, x, h, z, .08, PINK, weight);
    }
  }
}

export function riverCast(fx, p, other, spec) {
  const { x, dir: d, move: m } = p;
  const reduced = fx.motion?.matches;
  const reach = min(spec.stats[2], max(.68, (other.x - x) * d));
  if (m.name === 'foam') return bubbles(fx, p, spec, reach, reduced);
  const q = unit(m.age / m.start);
  const a = unit(4 * q) * unit(1 - (m.age - m.start) / .21) * (reduced ? .64 : 1);
  if (!a) return;
  const span = .38 + (reach - .38) * q * q;
  const phase = reduced ? 0 : 14 * m.age;
  if (m.name === 'mud') return slide(fx, x, d, span, phase, a, reduced);
  if (m.name === 'tide') return breaker(fx, x, d, span - .16 * q, .33 + .76 * q, phase, a, reduced);
  if (m.name === 'static' && !m.landed) {
    const source = x + d * .27;
    cling(fx, source, x + d * span, .76, phase, a, reduced);
    star(fx, source, .77, .52, .21 * q, PINK, a);
  }
}

function pop(fx, x, y, t, a, reduced) {
  const r = reduced ? .38 : .16 + .45 * out(3 * t);
  for (let i = 0; i < 6; i++) {
    const h = i * TAU / 6;
    fx.arc(x, y, .51, r, r, .18, h, .84, .043 * a, i % 2 ? CYAN : WHITE, a);
    if (reduced) continue;
    const px = x + cos(h) * (r + .44 * t);
    const py = y + sin(h) * (r + .22 * t) + .47 * t;
    if (i % 2) bubble(fx, px, py, .49, .058 + .052 * cos(i * 2) ** 2, a);
    else star(fx, px, py, .48, .134 * a, CYAN, a);
  }
}

// Fan water and mud out from the original contact, even after the rival
// is airborne. The lighter gold spray climbs higher and breaks into stars.
function splash(fx, x, d, t, a, water, reduced) {
  const r = reduced ? .69 : .27 + .88 * out(t * 2.2);
  fx.arc(x, .04, 0, r, .024, r * .64, 0, TAU, .067, water ? TEAL : SILT, a);
  if (reduced) return;
  for (let i = 0; i < 17; i++) {
    const v = unit(t * 1.36 - .061 * (i % 5));
    const cx = cos(i * 2.4), cy = sin(i * 2.4);
    const h = (.38 + .19 * cos(i * 4)) * (water ? 2.35 : 1);
    const px = x + d * v * (.42 + 1.3 * cx);
    const py = .081 + h * 4 * v * (1 - v);
    const z = cy * .63 * v + .19;
    const fade = a * unit((1 - v) * 4);
    if (!water) clod(fx, px, py, z, .053 + .03 * sin(i + 1), fade);
    else if (i % 3 === 0) star(fx, px, py, z, .12, GOLD, fade);
    else fx.shard(px, py, z, Math.atan2(h * 4 * (1 - 2 * v), d * (.42 + 1.3 * cx)),
      .124, .028, i % 2 ? MINT : WHITE, fade);
  }
}

export function riverHit(fx, b, rig) {
  const { detail, p } = b;
  const reduced = fx.motion?.matches;
  const t = unit(b.t / b.life);
  const a = unit((1 - t) * 2.4) * (reduced ? .64 : 1);
  if (!a) return;
  const d = detail.dir ?? detail.by.dir;
  const x = rig?.x ?? p.x, y = rig?.y ?? p.y;
  const origin = b.riverOrigin ??= { x, y, second: detail.by.move?.n === 2 };
  if (detail.name === 'foam') {
    pop(fx, origin.x - d * .15, origin.y + (origin.second ? 1.22 : .67), t, a, reduced);
  } else if (detail.name === 'static') {
    const phase = reduced ? 0 : b.t * 14;
    const source = detail.by.x + .27 * d;
    const cy = y + .76;
    // Release the tether before the caster can jump or start the next move.
    const pull = unit((.43 - b.t) / .14);
    if (pull && detail.by.move?.name === 'static') cling(fx, source, x, cy, phase, pull * a, reduced);
    const radius = (rig?.size ?? p.pet.size) * (reduced ? .72 : .98 - .44 * out(1.7 * t));
    for (let i = 0; i < 14; i++) {
      const h = i * TAU / 14, r = radius * (.97 + .093 * sin(4 * i + phase));
      const px = x + cos(h) * r, py = cy + sin(h) * r * .85;
      fx.shard(px, py, .46, h + .39, i % 2 ? .16 : .24, .026, i % 2 ? PINK : WHITE, a);
      fx.disc(px, py, .46, .12, PINK, a);
    }
  } else splash(fx, origin.x, d, t, a, detail.name === 'tide', reduced);
}
