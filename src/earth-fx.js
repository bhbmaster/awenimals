// All paths use arena units, +Y up and +Z towards the viewer. Age comes
// from the combat clock so a held frame keeps every chip and petal in place.
const { PI, sin, cos, min, max } = Math;
const TAU = 2 * PI;
const AMBER = 0xff9838, SUN = 0xffde84, CREAM = 0xfff7ca;
const PINK = 0xff72bb, ROSE = 0xe63283, BLUSH = 0xffcfdd;
const MOSS = 0x167960, LIME = 0xb5ef64;
const unit = t => min(1, max(0, t));
const out = t => 1 - (1 - unit(t)) ** 3;

// A tilted cap, dark column and hot split make the basalt read as broken
// rock even on a pale floor. The base stays planted while the top rises.
function crag(fx, x, z, lean, height, width, a) {
  const base = [x - width, .018, z], foot = [x + width, .018, z];
  const ridge = [x - .15 * width, .012, z + width];
  const l = [x + lean - width * .78, height * .84, z];
  const r = [x + lean + width * .53, height * .92, z];
  const cap = [x + lean - width * .29, height, z - width * .38];
  const lip = [x + lean + width * .1, height * .76, z + width];
  fx.ink.tri(base, ridge, l, 0x422e40, a);
  fx.ink.tri(l, ridge, lip, 0x684351, a);
  fx.ink.tri(lip, ridge, r, 0x261e32, a);
  fx.ink.tri(foot, ridge, r, 0x392739, a);
  fx.ink.tri(l, cap, lip, 0xf99050, a);
  fx.ink.tri(lip, cap, r, 0xffca76, a);
  const split = [ridge[0] + .19 * width, .02, ridge[2]];
  fx.ink.tri(lip, ridge, split, AMBER, a * .36, a, a);
  fx.light.tri(l, cap, r, SUN, .14 * a, a, .5 * a);
}

function fault(fx, x, span, z, a) {
  const path = u => [
    x + span * u,
    .048 + .024 * sin(29 * u + z),
    z + .11 * sin(19 * u + 4 * z) + .057 * sin(43 * u),
  ];
  fx.ribbon(path, .115, 0x932b20, .89 * a, false, 16);
  fx.ribbon(path, .039, SUN, a, false, 16);
}

// Two folded halves with a common vein. A rounded cleft turns the green
// leaf into a cherry petal. The tip folds over as the petal tumbles in 3D.
function leaf(fx, x, y, z, h, length, a, flower = false, tilt = 0) {
  const dx = length * cos(h), dy = length * sin(h);
  const fold = cos(tilt), depth = length * sin(tilt);
  const root = [x, y, z], tip = [x + dx, y + dy, z + .16 * depth];
  for (const side of [-1, 1]) {
    const w = side * fold;
    const edge = [x + .53 * dx - .33 * w * dy, y + .53 * dy + .33 * w * dx, z + .31 * side * depth];
    const tint = flower ? side > 0 ? PINK : ROSE : side > 0 ? LIME : 0x43be70;
    if (flower) {
      const lobe = [tip[0] + dx * .12 - .21 * w * dy, tip[1] + dy * .12 + .21 * w * dx, tip[2] + .23 * side * depth];
      fx.ink.tri(root, edge, tip, tint, a);
      fx.ink.tri(tip, edge, lobe, side > 0 ? BLUSH : PINK, a);
      fx.light.tri(edge, tip, lobe, BLUSH, 0, a * .38, a);
    } else {
      fx.ink.tri(root, edge, tip, tint, a * .74, a, a);
      fx.light.tri(root, edge, tip, LIME, .08 * a, 0, a);
    }
  }
  fx.shard(x + .45 * dx, y + .45 * dy, z + .01, h, .82 * length, .034 * length, flower ? BLUSH : CREAM, a);
}

function sprig(fx, path, grow, a) {
  // Reveal the same path from root to tip, keeping new leaves attached
  // to their knots instead of sliding them along the growing stem.
  const stem = u => path(u * grow);
  fx.ribbon(stem, .092, MOSS, a, false, 22);
  fx.ribbon(stem, .023, LIME, a, false, 22);
  for (let i = 1; i <= 8; i++) {
    const u = i / 9;
    if (u > grow) break;
    const pt = path(u), next = path(u + .01);
    const h = Math.atan2(next[1] - pt[1], next[0] - pt[0]) + (i % 2 ? 1 : -1) * 1.19;
    const length = (.235 + .06 * cos(i * 2)) * unit((grow - u) * 11);
    leaf(fx, ...pt, pt[1] + length * sin(h) < .025 ? -h : h, length, a);
  }
}

export function earthCast(fx, p, other, spec) {
  const { x, y, dir: d, move: m } = p;
  const { age, start, name } = m;
  const still = fx.motion?.matches;
  const t = unit(age / start);
  const a = unit(t * 4) * unit(1 - (age - start) / .17) * (still ? .64 : 1);
  if (!a) return;
  // A miss only paints the approach. Contact effects require a confirmed
  // hit, even when the opponent jumps or blocks at the last instant.
  const reach = min(spec.stats[2], max(.64, d * (other.x - x)));
  const grow = still ? 1 : t * (.52 + .48 * t);
  const span = d * (.24 + (reach - .24) * grow);
  if (name === 'basalt') {
    fault(fx, x, span, .31, a);
    for (let i = 0; i < 5; i++) {
      const u = .14 + .19 * i;
      const size = unit((grow - u) * 8);
      if (size) crag(fx, x + d * reach * u, -.19 + .13 * sin(5 * i), .11 * d, (.23 + u * .29) * size, .13 * size, a);
    }
    fx.disc(x + span, .098, .35, .34, AMBER, a);
  } else if (name === 'bramble') {
    sprig(fx, u => [x + d * reach * u, .13 + .17 * u + .11 * sin(13 * u), .31 * cos(13 * u)], grow, a);
    fx.disc(x + d * reach * grow, .31, .31, .21, LIME, a);
  } else if (name === 'bloom') {
    // A stitched trail unfurls from Punch's plush into a five-petal bloom.
    const arc = u => [x + span * u, .24 + y * (1 - u) + .44 * sin(PI * u), .42 - .33 * u];
    fx.ribbon(arc, .042, ROSE, a, false, 18);
    for (let i = 0; i < 10; i++) fx.shard(...arc((i + .5) / 10), .49 * d, .085, .014, BLUSH, a);
    for (let i = 0; i < 5; i++) leaf(fx, ...arc(1), TAU * i / 5 + grow, .24, a, true);
    fx.glint(...arc(1), .081, SUN, a);
  } else if (name === 'scatter') {
    const r = still ? .61 : 1.05 - .65 * t;
    for (const side of [-1, 1]) {
      fx.arc(x, .085, 0, r, .025, .72 * r, side * PI / 2 + 1.72 * grow, 2.61, .039, SUN, a);
      const knuckle = x + d * .42 + side * (.72 - .49 * grow);
      fx.arc(knuckle, y + .53, .56, .27, .39, .18, grow * PI, PI * 1.47, .035, AMBER, a, side * .25);
      fx.disc(knuckle, y + .48, .56, .37, AMBER, a * .82);
    }
    for (let i = 0; i < 14; i++) {
      const h = i * 2.4 + 1.86 * grow;
      fx.shard(x + d * .51 * grow + r * cos(h), y + .09 + grow * (.45 + .36 * sin(i * 5)), .24 + .55 * sin(h), h, .13, .028, SUN, a);
    }
    fx.arc(x + d * reach, .051, 0, .32, .016, .28, 0, TAU, .023, AMBER, a);
  }
}

function quake(fx, x, size, t, a, still) {
  for (const side of [-1, 1]) {
    fault(fx, x, side * 1.57 * size, .35 * side, a);
    for (let i = 0; i < 4; i++) {
      const rise = still ? 1 : out((t - i * .033) * 8);
      if (!rise) continue;
      const px = x + side * (.35 + .29 * i) * size;
      const h = [.62, 1.22, .87, .51][i] * rise * size;
      crag(fx, px, i % 2 ? -.42 : .21, side * .22, h, .24 * size, a);
      fx.disc(px, .12, .37, .41 * size, AMBER, a * .77);
    }
    if (!still) fx.spray(x + side * .61, .12, side, t / .52, 1.13, 1.24, AMBER, 9, true);
  }
}

function snare(fx, x, y, size, t, a, still) {
  const grow = still ? 1 : .18 + .82 * out(t * 4.5);
  for (const side of [-1, 1]) {
    const path = u => {
      const h = u * 5.25 + .37;
      const r = side * size * (1.05 - .41 * u);
      // High loops pass behind the head. The near vine stays at paw height.
      const z = .74 * sin(h);
      return [x + r * cos(h), y + .064 + size * u * (.94 - .25 * sin(h)), z];
    };
    sprig(fx, path, grow, a);
    const tip = path(grow);
    fx.disc(...tip, .18, LIME, a * .64);
  }
}

function blossom(fx, x, y, size, t, a, still) {
  // The first ribbons grow up from beneath the plush's target. Their
  // ends pass behind the ears, so the rising fighter stays easy to track.
  const lift = still ? 1 : .17 + .83 * out(4 * t);
  for (const side of [-1, 1]) {
    fx.ribbon(u => {
      const v = u * lift;
      return [x + side * size * (.43 + .64 * sin(PI * v)), y + size * (.075 + 1.4 * v), .71 * cos(PI * v)];
    }, .037, PINK, a * .83, false, 16);
  }
  const n = still ? 12 : 29;
  for (let i = 0; i < n; i++) {
    const u = still ? i / n : unit((t - .009 * i) * (1.74 + .27 * sin(i)));
    const opacity = still ? a : a * unit(6 * u) * unit(5 * (1 - u));
    if (opacity <= 0) continue;
    const h = i * 2.4 + (still ? 0 : u * 3.67);
    const r = (.74 + .58 * u) * size;
    const px = x + r * cos(h);
    const py = y + .08 + size * u * (1.67 + .41 * cos(5 * i));
    const z = sin(h) * .73;
    // The few petals near the face are translucent in the front half.
    const fade = z > 0 && py > y + .93 * size ? .48 : 1;
    leaf(fx, px, py, z, h + u * 3, size * (.204 + .079 * sin(3 * i)), opacity * fade, true, .91 * sin(2 * h));
    if (i % 3 === 1) fx.disc(px, py, z, .23, PINK, opacity * .59);
  }

}

function recall(fx, x, y, size, t, a, still) {
  // Leave the center clear for the actual coat dissolution. Only the thin
  // ground wave departs. Small flecks of ochre converge as the pet returns.
  const outflow = still ? 1 : out(t / .36);
  const r = size * (.42 + 1.39 * outflow);
  const ring = a * unit(1 - t / .53);
  if (ring > 0) {
    fx.arc(x, .07, 0, r, .025, .72 * r, 0, TAU, .052, SUN, ring);
    fx.arc(x, .048, 0, .81 * r, .018, .59 * r, 0, TAU, .027, AMBER, ring);
  }
  const u = unit((t - .4) / .21);
  const alpha = unit(u * 1.5) * unit(1 - (t - .56) / .13) * a;
  if (still || !alpha) return;
  for (let i = 0; i < 12; i++) {
    const h = i * 2.4, radius = size * (1.53 - .93 * u);
    const px = x + radius * cos(h);
    const py = y + size * (.73 + .73 * sin(h));
    if (i % 2 === 0) fx.shard(px, py, .36 * sin(i * 7), h + PI / 2, .095, .011, SUN, alpha);
    fx.shard(px, py, .36 * sin(i * 7), h, .12, .018, CREAM, alpha);
    fx.disc(px, py, .36 * sin(i * 7), .12, SUN, alpha * .62);
  }
}

export function earthHit(fx, b, rig) {
  const { p, detail, t, life } = b;
  const still = fx.motion?.matches;
  const size = rig?.size ?? p.pet.size;
  const x = rig?.x ?? p.x, y = rig?.y ?? p.y;
  const a = unit((life - t) / .23) * (still ? .64 : 1);
  if (!a) return;
  if (detail.name === 'basalt') {
    // Quake spires are attached to the ground, not the airborne fighter.
    b.groundX ??= p.x;
    quake(fx, b.groundX, size, t, a, still);
  } else if (detail.name === 'bramble') snare(fx, x, y, size, t, a, still);
  else if (detail.name === 'bloom') blossom(fx, x, y, size, t, a, still);
  else if (detail.name === 'scatter') recall(fx, x, y, size, t, a, still);
}
