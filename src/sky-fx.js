// Wind, light and rain use the same stroke and glow buffers as melee hits.
// Casts follow move.age. Reactions use the hit's age and the defender's rig
// so a missed attack leaves no weather attached to the other pet.
const { sin, cos, PI, min, max } = Math;
const TAU = 2 * PI, WHITE = 0xfffdeb, MINT = 0x54ffdf, TEAL = 0x13b4bf;
const GOLD = 0xffc134, AMBER = 0xff731e, LILAC = 0xdca4ff, RAIN = 0x988cff;
const lights = [0xff72b5, 0xffae59, 0xfff893, MINT, 0x54c5ff, 0xa480ff];
const unit = x => min(1, max(0, x));
const out = x => 1 - (1 - unit(x)) ** 3;

// The rim sits just in front of a translucent curtain. Fading both upper
// corners of each fold lets the background show through above the arc.
function curtain(fx, x, y, d, width, phase, a) {
  const edge = u => [
    x + d * width * (u - .5),
    y + .24 * sin(u * 7 - phase) + .09 * sin(u * 17 - phase * 2),
    -.27 + .29 * sin(u * 8 + phase),
  ];
  let prev = edge(0), top = prev;
  for (let i = 1; i <= 42; i++) {
    const u = i / 42, pt = edge(u), tint = lights[Math.floor((i - 1) / 7)];
    const rise = (.86 + .28 * sin(13 * u - phase) + .17 * cos(41 * u + phase)) * sin(PI * u);
    const peak = [pt[0] - d * .26 * rise, pt[1] + rise, pt[2]];
    const alpha = a * (.68 + .21 * cos(53 * u - phase));
    fx.ink.tri(prev, top, pt, tint, alpha, 0, alpha);
    fx.ink.tri(top, peak, pt, tint, 0, 0, alpha);
    fx.light.tri(prev, peak, pt, tint, a * .8, 0, a * .8);
    top = peak;
    prev = pt;
  }
  fx.ribbon(edge, .032, WHITE, .72 * a, false, 42);
}

function sun(fx, x, y, z, r, h, a) {
  fx.disc(x, y, z, r * 1.68, AMBER, a);
  fx.arc(x, y, z, r, r, .08, 0, TAU, .086, AMBER, a);
  fx.arc(x, y, z, r, r, .08, 0, TAU, .036, WHITE, a);
  fx.arc(x, y, z, r * .87, r * .87, .08, 0, TAU, .019, GOLD, .84 * a);
  for (let i = 0; i < 24; i++) {
    const angle = h + TAU * i / 24, len = (i % 2 ? .21 : .49) * r;
    const reach = r * 1.08 + len * .5;
    fx.shard(x + reach * cos(angle), y + reach * sin(angle), z,
      angle, len, .05 * r, i % 2 ? WHITE : GOLD, a);
  }
}

// Layer the scalloped silhouette from back to front, with one bright rim
// above a slate underside. This is local to the move in any arena climate.
function cloud(fx, x, y, r, a) {
  fx.disc(x, y, -.35, r * 1.25, RAIN, .54 * a);
  for (let i = -2; i <= 2; i++) {
    const radius = r * (.41 - .067 * Math.abs(i));
    const px = x + i * .32 * r, py = y + radius - .31 * r;
    fx.disc(px, py + r * .046, -.26, radius * 1.05, LILAC, .91 * a, false);
    fx.disc(px, py, -.24, radius, 0x5846a2, a, false);
    fx.disc(px, py - r * .084, -.22, radius * .84, 0x392965, .88 * a, false);
    fx.disc(px, py + radius * .55, -.2, radius, LILAC, .55 * a);
  }
}

export function skyCast(fx, p, other, spec) {
  const { x, y, dir: d, move: m } = p;
  const { name, age, start } = m;
  const reduced = fx.motion?.matches;
  const elapsed = reduced ? 0 : age;
  const q = unit(age / start), reach = min(spec.stats[2], max(.72, (other.x - x) * d));
  const last = start + (spec.gap ?? 0) * ((spec.hits ?? 1) - 1);
  const a = unit(q * 3) * unit(1 - (age - last) / .24) * (reduced ? .62 : 1);
  if (!a) return;
  if (name === 'gale') {
    // From a narrow note at the muzzle to a wide traveling pressure front.
    const length = (reach - .46) * q ** 2;
    const phase = elapsed * 11;
    for (let i = 0; i < 3; i++) {
      fx.ribbon(u => {
        const h = phase + i * TAU / 3 + 6 * u, r = .07 + .46 * u * q;
        return [x + d * (.46 + length * u), y + 1.21 + r * sin(h), .27 + r * cos(h)];
      }, i ? .044 : .079, i ? WHITE : MINT, a, false, 19);
    }
    fx.arc(x + d * (.46 + length), y + 1.21, .17, .18 * d, .19 + .44 * q, .43,
      0, TAU, .042, MINT, a);
  } else if (name === 'aurora') {
    curtain(fx, x - d * .44, y + .84, d, 1.42 + q * 1.39, elapsed * 9, a);
    // The second flipper traces a mirrored crescent on the second contact.
    for (let i = 0; i < spec.hits; i++) {
      const t = age - start - i * spec.gap;
      const beat = unit(1 - Math.abs(t) / .17);
      if (!beat) continue;
      const h = reduced ? -.95 : -1.95 + out((t + .17) / .34) * 1.81;
      for (let j = 0; j < lights.length; j++) {
        const r = .65 + j * .061;
        fx.arc(x + d * .32, y + .72, .34, d * r, (i ? -1 : 1) * r, .32,
          h, 1.95, .049, lights[j], beat * a);
      }
    }
  } else if (name === 'solar') {
    sun(fx, x + d * .13, y + .97, -.55, .48 + q * .44, elapsed * 2.45, a);
    fx.wake(p, y + .25, 1.52 * q, .51, GOLD, a);
    fx.arc(x + d * .33, y + .91, .34, d * .68, .77, .27, -1.41, 2.82, .079, GOLD, q * a);
  } else if (name === 'gloom' && !m.landed) {
    const cx = x + d * reach * (reduced ? 1 : out(q)), cy = y + 2.02;
    cloud(fx, cx, cy, .31 + .51 * q, a);
    for (let i = -2; i <= 2; i++) {
      const h = .19 + .45 * q ** 3;
      fx.shard(cx + i * .22, cy - .24 - h * .5, .22, 1.4, h, .019, LILAC, q * a);
    }
  }
}

export function skyHit(fx, b, rig) {
  const { p, detail, life, t } = b;
  const x = rig?.x ?? p.x, y = rig?.y ?? p.y, s = rig?.size ?? p.pet.size;
  const reduced = fx.motion?.matches;
  const v = reduced ? .44 : unit(t / life);
  const a = unit((life - t) / .31) * (reduced ? .62 : 1);
  const cy = y + .85 * s;
  if (detail.name === 'gale') {
    // The vortex stays rooted at the floor as the opponent is lifted.
    const height = cy + .84 * s;
    for (let i = 0; i < 3; i++) {
      fx.ribbon(u => {
        const h = TAU * i / 3 + 8.6 * u - 13 * v;
        const r = (.27 + .86 * u) * s * (.69 + .34 * out(v * 4));
        return [x + r * cos(h), .043 + height * u, .76 * r * sin(h)];
      }, i === 0 ? .091 : .048, [TEAL, MINT, WHITE][i], a, false, 35);
    }
    fx.arc(x, .06, 0, .77, .018, .52, v * 8, 4.8, .05, MINT, a);
    if (!reduced) for (let i = 0; i < 13; i++) {
      const h = i * 2.4 - 8 * v, f = (v + i * .37) % 1;
      fx.shard(x + cos(h) * (.5 + .7 * f), .07 + f * height, .63 * sin(h),
        .38 * cos(h), .19, .023, i % 2 ? WHITE : MINT, sin(PI * f) * a);
    }
  } else if (detail.name === 'aurora') {
    // Each impact leaves its own expanding rainbow, never a full-screen flash.
    const r = (.55 + .72 * out(v * 1.4)) * s;
    for (let i = 0; i < lights.length; i++) {
      const h = TAU * (i / lights.length + .14 * v);
      fx.arc(x, cy, .16, r, .82 * r, .54, h, .95, .072, lights[i], a);
      const px = x + cos(h) * r, py = cy + sin(h) * r * .82;
      fx.glint(px, py, .45, .071, lights[i], a);
      fx.shard(px, py, .45, h, .31, .014, WHITE, a);
    }
  } else if (detail.name === 'solar') {
    const r = s * (.45 + .67 * out(2.9 * v));
    sun(fx, x, cy, -.28, r, -.95 * v, a);
    if (!reduced) {
      const reach = .65 + 1.26 * v;
      for (let i = 0; i < 14; i++) {
        const h = i * TAU / 14;
        fx.shard(x + reach * cos(h), cy + reach * sin(h), .55, h,
          .38 * (1 - v), .021, i % 2 ? WHITE : GOLD, a);
      }
    }
  } else if (detail.name === 'gloom') {
    const top = y + 1.95 * s;
    cloud(fx, x, top, .87 * s, a);
    for (let i = 0; i < (reduced ? 7 : 22); i++) {
      const f = (i * .61 + 2.7 * v) % 1;
      const px = x + s * (.73 * sin(i * 2.4) + .12 - .24 * f);
      const py = top - s * (.24 + 1.62 * f);
      const z = i % 3 ? -.32 : .53;
      fx.shard(px, py, z, 1.43, .21 * s, .019, i % 2 ? LILAC : RAIN, a);
      if (f > .8 && !reduced) fx.arc(px, y + .06, z, .13, .017, .09, 0, TAU, .018, LILAC, a);
    }
  }
}
