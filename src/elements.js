import { skyCast, skyHit } from './sky-fx.js';
import { riverCast, riverHit } from './river-fx.js';
import { earthCast, earthHit } from './earth-fx.js';

// These casts use the same two dynamic buffers as a normal swipe. Only a
// confirmed hit gets a reaction, so a jump or block never traps a pet in ice.
const { sin, cos, PI, min, max } = Math;
const TAU = 2 * PI, WHITE = 0xfcffff, BLUE = 0x6aefff, VIOLET = 0x6247ff;
const ICE = 0xbfffff, FROST = 0x359cfa, GOLD = 0xffe06d, EMBER = 0xff5722;
const unit = x => min(1, max(0, x));
const out = x => 1 - (1 - unit(x)) ** 3;

// Attach one windup and one confirmed hit effect per element family. No
// persistent emitters or timers survive a round reset.
const painters = new Map();
function register(names, cast, hit) {
  for (const name of names) painters.set(name, {cast, hit});
}
register(['gale','aurora','solar','gloom'], skyCast, skyHit);
register(['foam','mud','tide','static'], riverCast, riverHit);
register(['basalt','bramble','bloom','scatter'], earthCast, earthHit);
register(['rhythm'], beatCast, beatHit);
register(['lightning','fire','freeze'], originalCast, originalHit);
export const elemental = name => painters.has(name);
export function drawElementCast(fx, p, other, spec) {
  painters.get(p.move.name).cast(fx, p, other, spec);
}
export function drawElementHit(fx, burst, rig) {
  painters.get(burst.detail.name).hit(fx, burst, rig);
}

// Kitty's beat rolls along a floor of equalizer bars. As the bass hits,
// the same colors fan out around the stunned pet in a pair of vinyl rings.
const beatColors = [0xff4a95,0xffba56,0x79ffe3,0x89aeff,0xe979ff];
function beatCast(fx, p, other, spec) {
  const {age,start} = p.move;
  const t = unit(age / start);
  const a = unit(t * 4) * unit(1 - (age - start) / .22);
  if (a <= 0) return;
  const span = min(spec.stats[2], max(.7, (other.x - p.x) * p.dir));
  const lead = fx.motion?.matches ? 1 : t;
  for (let i = 0; i < 15; i++) {
    const u = i / 14;
    const alpha = a * unit(1 + (lead - u) * 7);
    const x = p.x + p.dir * u * span;
    const h = .14 + (.06 + .38 * (.5 + .5 * sin(2.2*i + lead*6))) * (1 + u);
    const c = beatColors[Math.floor(i / 3)];
    fx.ribbon(v => [x, .045 + h*v, .33], span*.047, c, alpha, true, 2);
    fx.disc(x, .05, .33, .21, c, alpha*.58);
  }
}

function beatHit(fx, b, rig) {
  const x = rig?.x ?? b.p.x, y = rig?.y ?? b.p.y;
  const t = fx.motion?.matches ? .47 : unit(b.t / b.life);
  const a = unit((b.life - b.t) / .31);
  for (const offset of [0,.2]) {
    const radius = .24 + out(t - offset) * 1.24;
    fx.arc(x, .05, 0, radius, 0, radius*.66, 0, TAU, .05,
      offset ? beatColors[2] : beatColors[0], a);
  }
  for (let i = 0; i < 6; i++) {
    const angle = i*TAU/6 + t*2, z = sin(angle)*.58;
    const px = x + cos(angle)*(.8+.5*t), py = y + .24 + t*(1.2+.28*sin(5*i));
    const color = beatColors[i % 5];
    // The head, stem, and swept flag of a small rising eighth note.
    fx.disc(px, py, z, .085, color, a, false);
    fx.disc(px, py, z, .22, color, a*.7);
    fx.ribbon(u => [px+.065,py+.31*u,z], .038, color, a, true, 2);
    fx.ribbon(u => [px+.05+.16*u,py+.31-.13*u*u,z], .085, color, a, false, 6);
  }
}

function sparkle(fx, x, y, z, r, color, a) {
  fx.disc(x, y, z, r * 1.7, color, a);
  fx.shard(x, y, z, 0.16, r, r * .08, color, a);
  fx.shard(x, y, z, PI * .5 + .16, r * 1.72, r * .09, WHITE, a);
}

// Sample the same channel for the violet sheath, blue rim and white core.
// Fixed bends keep the bolt continuous through hit stop without strobing.
function bolt(fx, x, y, z, dx, dy, width, a, branches = false) {
  const n = branches ? 30 : 8;
  const path = u => {
    const kink = sin(PI * u) ** .5 * (sin(39 * u) + .62 * sin(71 * u) + .7 * cos(17 * u));
    return [x + dx * u + dy * kink * .043, y + dy * u - dx * kink * .061, z - .13 * u];
  };
  fx.ribbon(path, width * 3, VIOLET, a * .55, false, n);
  fx.ribbon(path, width * 1.6, BLUE, a * .91, false, n);
  fx.ribbon(path, width * .81, WHITE, a, false, n);
  if (branches) for (let i = 0; i < 6; i++) {
    const p = path((4 + i * 3) / n);
    bolt(fx, ...p, (i % 2 ? 1 : -1) * (.53 + .39 * sin(4 * i)), -.48 - i * .059, .025, a);
  }
}

// A flame starts broad at the foot, then bends and tapers. The colored
// outside stays visible against bright arenas while the center emits light.
function flame(fx, x, y, z, h, w, phase, a) {
  const path = u => [x + w * u * (.38 * sin(6 * u + phase) + .34 * sin(phase)), y + h * u, z];
  fx.ribbon(path, w, 0xe3320b, a * .84, false, 9);
  fx.ribbon(u => path(.78 * u), w * .64, 0xff8a10, a, false, 7);
  fx.ribbon(u => path(.53 * u), w * .31, GOLD, a, false, 5);
  fx.disc(x, y + h * .26, z, w * 1.6, EMBER, .84 * a);
}

function crystal(fx, x, y, z, lean, h, w, a) {
  const root = [x, y, z], tip = [x + lean, y + h, z];
  const l = [x + lean * .57 - w, y + h * .56, z];
  const r = [x + lean * .67 + w, y + h * .63, z];
  const ridge = [x + lean * .68, y + h * .69, z + w];
  fx.ink.tri(root, l, ridge, 0x2664c6, a * .16, a * .84, a * .6);
  fx.ink.tri(root, ridge, r, BLUE, a * .22, a * .89, a * .48);
  fx.ink.tri(l, ridge, tip, FROST, a, a * .69, a);
  fx.ink.tri(ridge, r, tip, ICE, a, a * .7, a);
  fx.light.tri(tip, l, ridge, WHITE, a, 0, .6 * a);
}

function originalCast(fx, p, other, spec) {
  const { x, y, dir: d, move: m } = p;
  const { name, age, start } = m;
  const reduced = fx.motion?.matches;
  const t = unit(age / start), a = unit(t * 3) * unit(1 - (age - start) / .2);
  if (a <= 0) return;
  // Clamp telegraphs to the move's real reach. Even on a miss the player
  // can read where a bolt, patch of ice or flame trail would have landed.
  const reach = min(spec.stats[2], max(.64, (other.x - x) * d));
  const target = x + d * reach;
  if (name === 'lightning') {
    const r = .64 - .32 * t;
    const h = reduced ? 0 : age * 8;
    for (const s of [-1, 1]) {
      fx.arc(target, .056, 0, r, .017, r, h + s * PI / 2, 2.66, .03, BLUE, a);
      bolt(fx, x + d * .43, y + 1.38, .36, s * .39, .38 * t, .026, a);
    }
    sparkle(fx, x + d * .43, y + 1.38, .36, .18 * t, BLUE, a);
    if (!m.landed && !reduced && age >= start)
      bolt(fx, target, .08, .35, d * .44, 4.4, .047, a);
    return;
  }
  const ice = name === 'freeze', tint = ice ? BLUE : EMBER;
  const span = .34 + (reach - .34) * t * t;
  const h = reduced ? 0 : age * 18;
  for (const s of [-1, 1]) {
    fx.ribbon(u => [x + d * u * span, .095 + u * .06, s * (.13 + .18 * sin(u * 6 + h))],
      .081, tint, a, false, 12);
  }
  for (let i = 0; i < 7; i++) {
    const u = (i + 1) / 7, px = x + d * span * u, z = .27 * cos(4 * i);
    const height = (.18 + .32 * u) * (.79 + .21 * sin(i * 2 + h));
    if (ice) crystal(fx, px, .035, z, .16 * d, height, .092, a);
    else flame(fx, px, .015, z, height, .156, h + i, a);
  }
  if (ice) {
    const px = x + d * span, py = .45 + .38 * t;
    for (let i = 0; i < 3; i++) fx.shard(px, py, .42, h * .28 + i * PI / 3, .43, .028, ICE, a);
    fx.disc(px, py, .42, .45, BLUE, a);
  }
}

function strike(fx, x, y, size, t, a, reduced) {
  const cy = y + size * 1.06;
  if (!reduced) {
    const arc = unit(1 - t / .32);
    if (arc) {
      bolt(fx, x, cy, .37, .44, 4.4, .11 * arc, arc, true);
      fx.disc(x, cy, .52, .81, VIOLET, arc);
      sparkle(fx, x, cy, .54, .53, BLUE, arc);
    }
  }
  // Residual sparks cling to the struck pet as they fall from an air hit.
  for (let i = 0; i < 6; i++) {
    const h = i * TAU / 6 + (reduced ? 0 : t * 2.1);
    const px = x + .88 * size * cos(h), py = cy + .76 * size * sin(h);
    bolt(fx, px, py, .52, -.49 * sin(h), .45 * cos(h), .028, a);
    if (!reduced) sparkle(fx, px + .36 * cos(h) * t, py + .44 * t, .54, .17, BLUE, a);
  }
}

function flare(fx, x, y, size, t, a, reduced) {
  const r = .86 * size * (reduced ? 1 : .48 + .58 * out(t * 6));
  const h = reduced ? 0 : t * 16;
  fx.arc(x, .055, 0, r, .02, r * .77, 0, TAU, .055, GOLD, a);
  for (let i = 0; i < 13; i++) {
    const angle = i * TAU / 13;
    // Keep the closest flames short to leave the face and paws readable.
    const height = (1.22 - .57 * sin(angle)) * size * (.83 + .17 * sin(4.1 * i + h));
    flame(fx, x + r * cos(angle), .02, .66 * sin(angle), height * a, .37, h + i * 5, a);
  }
  if (reduced) return;
  for (let i = 0; i < 21; i++) {
    const v = unit((t - (i % 5) * .032) * 1.7);
    const angle = i * 2.4 + v;
    const px = x + cos(angle) * (r + v * .47), py = y + .21 + v * (1.45 + .68 * sin(i * 4));
    const z = .65 * sin(angle), glow = sin(PI * v) * a;
    fx.shard(px, py, z, PI / 2 + .31 * sin(angle), .12, .023, GOLD, glow);
    fx.disc(px, py, z, .16, EMBER, glow);
  }
}

function shell(fx, x, y, size, t, a, reduced, release) {
  const progress = reduced ? 0 : unit(release / .29);
  const grow = reduced ? 1 : .42 + .58 * out(6 * t);
  const r = size * (.94 + .28 * progress);
  // A ring of facets is deep enough to straddle the pet. Keep just the
  // front translucent and lower than its eyes, then split on stun release.
  for (let i = 0; i < 12; i++) {
    const h = i * TAU / 12;
    const front = max(0, sin(h)), z = .71 * sin(h);
    const px = x + r * cos(h), py = y + .03;
    const height = size * grow * (1.62 - front * .94 + .24 * sin(9 * i));
    const lean = .22 * cos(h);
    if (progress < .7) crystal(fx, px, py, z, lean, height, .25, a * (1 - front * .52) * (1 - progress / .7));
    const twinkle = reduced ? .6 : .59 + .41 * cos(t * 13 + i * 3);
    sparkle(fx, px + lean, py + height, z, .135, ICE, a * twinkle);
    if (!progress) continue;
    // Falling fragments inherit the crown's positions when the ice breaks.
    for (const sign of [-1, 1]) {
      const dx = cos(h) * progress * (1 + sign * .39);
      const dy = progress * (1.22 + sign * .51) - 1.79 * progress ** 2;
      fx.shard(px + dx, py + height * (.71 + sign * .2) + dy, z, h + 6 * progress,
        .31 * a, .071 * a, sign > 0 ? ICE : FROST, a);
    }
  }
}

function originalHit(fx, b, rig) {
  const { p, t, life, detail } = b;
  const reduced = fx.motion?.matches;
  const size = rig?.size ?? p.pet.size;
  const x = rig?.x ?? p.x, y = rig?.y ?? p.y;
  const a = unit((life - t) / .28) * (reduced ? .65 : 1);
  if (detail.name === 'lightning') return strike(fx, x, y, size, t, a, reduced);
  if (detail.name === 'fire') return flare(fx, x, y, size, t, a, reduced);
  // The shell follows the defender until release. A follow-up hit breaks it
  // early. Keep the fragments at the release point when the pet moves away.
  if (!b.release && (p.stun <= 0 || t >= b.stun)) b.release = { x, y, time: t };
  const origin = b.release;
  shell(fx, origin?.x ?? x, origin?.y ?? y, size, t, a, reduced, origin ? t - origin.time : 0);
}
