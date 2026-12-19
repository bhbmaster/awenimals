// The match freezes on the final hit. Sample this separate, absolute clock so
// a pause, dropped frame or slower device can't change where two paws meet.
import { highFiveDepth, highFiveSpacing } from './high-five.js';

export const celebrations = ['nuzzle', 'chase', 'jumps', 'highfive'];

const { sin, cos, PI, min, max, abs, hypot } = Math;
const clamp = (v) => min(1, max(0, v));
const mix = (a, b, u) => a + (b - a) * u;
function ease(a, b, t) {
  const u = clamp((t - a) / (b - a));
  return u * u * (3 - 2 * u);
}
function speed(a, b, t) {
  // Derivative of ease, in fractions of the path per second.
  const u = clamp((t - a) / (b - a));
  return 6 * u * (1 - u) / (b - a);
}

// Half-width, cheek depth and contact height in world units in the nap clip.
// Measured at a mild inward turn. Allow for ears, folded legs and Pesto's
// flippers. Aligning cheeks instead of roots lets the shorter animals come
// forward beside the retriever without their faces disappearing behind him.
const nest = {
  winstony: [.57, .95, .90], emmy: [.38, .32, .74], bender: [.56, .87, .64],
  kabosu: [.63, .85, .82], grumpy: [.47, .74, .68], oatmeal: [.48, .82, .66],
  moo: [.71, .83, .79], pesto: [.65, .29, 1.36], micky: [.63, 1.04, .74],
  enzo: [.80, 1.14, .68], kitty: [.60, .55, .75], rumi: [.55, .74, .42],
  barkleigh: [.67, 1, .54], badger: [.61, .77, .31], harambe: [.97, .73, .68],
  punch: [.47, .34, .66],
};

function arrive(p, rig, d, t, x, z, yaw, until) {
  // Start from the *visible* combat pose. The physics anchor is closer to
  // the chest than the origin of a quadruped's Blender rig.
  const id = p.pet.id;
  const offset = id === 'emmy' ? .05 : ['kitty', 'pesto', 'punch'].includes(id) ? .065 :
    id === 'moo' ? .345 : id === 'harambe' ? .21 : .343;
  const facing = id === 'kitty' ? .414 : id === 'emmy' ? .716 : id === 'pesto' ? .854 :
    id === 'moo' ? 1.086 : 1.076;
  // Keep the last rendered separation, including any airborne pass behind
  // a partner. A skipped first render has no snapshot, so use the rig anchor.
  const start = rig.arrival?.x ?? p.x - p.dir * offset * rig.size;
  const depth = rig.arrival?.z ?? 0;
  const u = ease(.08, until, t);
  const y = max(0, p.y - 9.8 * max(0, t - .05) ** 2);
  const walk = hypot(x - start, z - depth) * speed(.08, until, t);
  return {
    x: mix(start, x, u), y, z: mix(depth, z, u), walk,
    yaw: mix(p.dir * facing, d * yaw, ease(.05, until, t)),
    action: y > .01 ? 'jump' : walk > .15 ? 'stride' : 'idle',
    phase: y > .01 ? .5 + .5 * u : null,
    pitch: -.06, roll: 0, turn: .56 - yaw, tilt: 0, sleep: 0,
  };
}

const radius = 1.25;
function chase(a, d, t) {
  // The same circular path, half a lap apart. Look along the tangent, not
  // at the other pet. Integrate the short acceleration and braking ramps
  // analytically to avoid both skating at the start and a whip-fast middle.
  const duration = 1.97, ramp = .26;
  const elapsed = clamp((t - .75) / duration) * duration;
  const angularSpeed = 2 * PI / (duration - ramp);
  const rampUp = min(elapsed, ramp);
  const brake = max(0, elapsed - duration + ramp);
  const angle = angularSpeed * (rampUp * rampUp / (2 * ramp) +
    max(0, elapsed - ramp) - brake * brake / (2 * ramp));
  const effort = (rampUp - brake) / ramp;
  const enter = ease(.25, .84, t);
  const tangent = (d === 1 ? 0 : -PI) + angle;
  a.yaw = mix(a.yaw, tangent, enter);
  a.turn = mix(a.turn, d * .28 * effort, enter);
  a.roll = -d * .13 * effort;
  a.pitch += .06 * effort;
  if (elapsed > 0) {
    a.x = -d * radius * cos(angle);
    a.z = d * radius * sin(angle);
    a.walk = radius * angularSpeed * effort;
    a.action = a.walk > .1 ? 'stride' : 'idle';
  }
  // Turn back toward each other before approaching. Unwrap the angle so
  // the last corner never asks either fighter to spin a second revolution.
  a.yaw = mix(a.yaw, 2 * PI + .30 * d, ease(2.47, 3.17, t));
}

// Compress, spring and absorb. Height follows a parabola rather than a
// sine wave, which would make both animals float on takeoff and landing.
function jump(a, t, start, duration, height) {
  const u = (t - start) / duration;
  if (t < start - .14 || t > start + duration + .14) return;
  if (u < 0 || u > 1) {
    a.action = 'duck';
    a.phase = .56 * (u < 0 ? ease(start - .14, start, t) :
      1 - ease(start + duration, start + duration + .14, t));
    a.pitch += (u < 0 ? -.20 : .20) * a.phase / .56;
  } else {
    a.y = 4 * height * u * (1 - u);
    a.action = 'jump';
    a.phase = .08 + .84 * u;
    a.pitch += .20 * (2 * u - 1);
    a.tilt = -.095 * sin(2 * PI * u);
  }
}

function clap(a, id, d, u, mark) {
  // Leave the forepaws in the idle pose for the contact solver. Emmy's
  // hind leg comes up in a backward-leaning hop. Badger needs a small lift.
  const hop = max(0, 1 - ((u - .5) / .225) ** 2);
  if (id === 'emmy') {
    // Take off with room for both ears, travel inward while the nose
    // tips back, then return to the original footprint to absorb the hop.
    a.x = mix(a.x, -d * mark, hop);
    a.y = .36 * hop;
    a.tilt = -.20 * hop;
  } else if (id === 'badger') a.y = .14 * hop;
  else if (id === 'kitty') {
    // Leave space for the other dancing paw until the elbow tucks.
    a.x = mix(a.x, -d * mark, ease(.27, .46, min(u, 1 - u)));
  }
  a.pitch += .08 * hop;
  a.roll -= .09 * hop;
  a.sleep = .67 * max(0, 1 - abs(u - .5) * 13);
}

function settle(a, id, d, won, t, start, finish) {
  const [width, depth] = nest[id] ?? [.80, .8];
  const touch = ease(start, finish, t);
  const rest = ease(start + .13, 3.62, t);
  const close = ease(finish - .22, finish + .15, t);
  const breath = sin((t - finish) * 3 + (won ? .7 : 0));
  // A brief cheek rub and slow blink. Let the winner keep watch as the
  // other animal nods off, then continue breathing under the result menu.
  const rub = sin(2 * PI * ease(finish - .14, 3.68, t));
  const x = -d * width, z = .78 - depth;
  const walk = hypot(x - a.x, z - a.z) * speed(start, finish, t);
  a.x = mix(a.x, x, touch);
  a.z = mix(a.z, z, touch);
  // Fold the broadest silhouettes inward. This gets the heads closer
  // without pushing a flipper or a gorilla's knuckles into the partner.
  const angle = id === 'harambe' ? .61 : id === 'pesto' ? .60 : .30;
  const facing = d * angle + 2 * PI * Math.round((a.yaw - d * angle) / (2 * PI));
  a.yaw = mix(a.yaw, facing, ease(start, (start + finish) * .5, t));
  a.pitch = mix(a.pitch, -.05 + .055 * rub + .018 * breath, touch);
  a.turn = mix(a.turn, .50 - .6 * (angle - .30) + .039 * rub, touch);
  a.roll = mix(a.roll, .132 + .065 * rub + .011 * breath, touch);
  a.sleep = won ? close * (1 - .86 * ease(finish + .15, 4.05, t)) : ease(start + .34, 3.49, t);
  a.walk = walk;
  if (touch < .72) {
    // Stride extends the neck forward. Switch to the nap clip before the
    // noses would reach the center plane.
    a.action = walk > .10 ? 'stride' : 'idle';
    a.phase = null;
  } else {
    a.action = 'nap';
    a.phase = rest * (won ? .79 + .014 * breath : .99 + .01 * breath);
  }
}

// +X to the right, +Z toward camera. Keep the result indexed by seat even
// after an aerial crossover. No mutations or random draws in this sampler.
export function celebration(kind, t, players, winner, rigs) {
  const left = players[0].x <= players[1].x ? 0 : 1;
  const circle = kind === 'chase', jumps = kind === 'jumps', five = kind === 'highfive';
  const contact = five && t >= 1.4 && t <= 2.6 ? clamp((t - 1.4) / 1.2) : 0;
  const spacing = five && highFiveSpacing(rigs[left], rigs[1 - left]);
  const poses = players.map((p, i) => {
    const id = p.pet.id, won = i === winner;
    const d = i === left ? 1 : -1;
    const mark = five ? spacing[d === 1 ? 0 : 1] : radius;
    const clearance = id === 'emmy' ? max(.60, mark) : id === 'kitty' ? mark + .135 : mark;
    const x = -d * (five ? clearance : mark);
    const z = five ? highFiveDepth(rigs[i]) : 0;
    const a = arrive(p, rigs[i], d, t, x, z, five ? 1.20 : .64, circle ? .75 : 1.03);
    if (five) {
      // Brake one short step shy of the mark. Bring the chest in as the
      // weight shifts from the walking clip onto the supporting paw.
      a.x -= d * .22 * ease(.08, 1.03, t) * (1 - ease(.98, 1.38, t));
    }
    if (circle) chase(a, d, t);
    if (jumps) {
      const delay = won ? 0 : .062;
      const size = rigs[i].size;
      jump(a, t, 1.13 + delay, .54, .54 / size);
      jump(a, t, 1.98 + delay, .64, .79 / size);
    }
    if (contact) clap(a, id, d, contact, mark);
    // Only the nuzzle ends in a cuddle. The lap, the jumps and the high five
    // are complete endings of their own: the pair stays standing where the
    // routine left them, facing each other, until the exit or result menu.
    if (!circle && !jumps && !five && t >= 1.08) settle(a, id, d, won, t, 1.08, 2.04);
    return a;
  });
  if (!circle && !jumps && !five) {
    // A taller pet can tuck its chin over a smaller friend's brow. For
    // rounded cheeks the extra room grows with the squared height gap.
    // Cap the lean for extreme pairs and never compress a mirror match.
    const dy = (nest[players[0].pet.id]?.[2] ?? .7) - (nest[players[1].pet.id]?.[2] ?? .7);
    const lean = min(.045, .20 * dy * dy) * ease(2.58, 2.91, t) * (1 - ease(3.10, 3.42, t));
    poses[left].x += lean;
    poses[1 - left].x -= lean;
  }
  // Pull in for the cuddle. Standing endings keep enough room to frame a
  // pair that finished a lap or the jumps a full radius from the center.
  const wide = circle ? 2.58 : jumps ? 1.72 : five ? .95 : .47;
  const stand = circle || jumps ? 1.1 : five ? .4 : 0;
  const distance = 4.55 + stand + (wide - stand) * (1 - ease(2.67, 3.76, t));
  return { players: poses, left, distance, contact };
}
