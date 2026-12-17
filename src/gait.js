// The mesh faces local +Z. During combat its travel is along arena X, and
// the negative-facing fighter is also mirrored in local X. Keep this layer
// downstream of combat, so neither frame rate nor graphics quality can affect a hit.
import { Quaternion, Vector3 } from 'three';
import { Inertia } from './inertia.js';

const { abs, exp, sin, cos, PI, max, min } = Math;
const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const clamp = (v) => min(1, max(0, v));
const follow = (from, to, hz, dt) => from + (to - from) * (1 - exp(-hz * dt));

// Nominal stage travel of one complete Blender cycle, before model scaling.
// The four-beat walk and diagonal trot keep their authored footfall order.
const strides = {
  emmy: 1.14, kabosu: 1.34, moo: 1.05, pesto: 0.89, enzo: 1.53, kitty: 0.985,
  rumi: 1.38, barkleigh: 1.53, badger: 0.953, harambe: 1.07, punch: 1.05,
};
const upright = new Set(['emmy', 'pesto', 'kitty', 'punch']);
const strikes = new Set(['jab', 'cross', 'slap', 'heavy', 'upper', 'breaker']);
// Older shuffles and the knuckle-walk were authored in model coordinates
// with distinct stroke lengths. Convert those spans to the same stage units.
const projection = {
  emmy: 1.14 * .51 / .414, pesto: .89 * .57 / .368,
  harambe: 1.07 * .645 / .686, badger: .953 * .5 / .478, punch: 1,
};

function bind(r) {
  const { j, pet } = r;
  const limbs = [], tail = [];
  for (const s of ['L', 'R']) {
    for (const fore of [true, false]) {
      const root = j[(fore ? 'arm' : 'foot') + s];
      const joint = j[(fore ? 'elbow' : 'shin') + s];
      const pad = j[(fore ? 'paw' : 'toe') + s];
      const ankle = j[(fore ? 'wrist' : 'hock') + s] || pad;
      // Punch carries his toy in the left hand and walks on the right.
      // Use the mid-stance landmark from punch.py instead of its raised bind.
      const hand = pet.id === 'punch' && fore && s === 'R';
      const rest = hand ? new Vector3(.245, .1484, .4305) : pad?.position.clone();
      // Emmy has no front paws. The penguin has flippers. Both keep
      // their authored gestures, attached to the moving rib cage.
      limbs.push({
        fore, root, joint, ankle, pad, digits: fore && j['digits' + s],
        rest, free: fore && upright.has(pet.id) && !hand,
        locked: false, correction: new Vector3(),
      });
    }
  }
  for (let n = 0; ; n++) {
    const segment = j['tail' + String(n).padStart(2, '0')];
    if (!segment) break;
    tail.push(segment);
  }
  // The mixer remembers the previous frame on a clip change. Return the
  // unmodified sample first, or repeated cancels accumulate the extra bend.
  const samples = Object.values(j).filter(n => n.isBone).map(node => ({
    node, point: node.position.clone(), turn: node.quaternion.clone(),
  }));
  return {
    limbs, tail, samples, restore: false, biped: upright.has(pet.id),
    x: null, pace: 0, reach: .73, thrust: 0, brake: 0, follow: 0,
    inertia: new Inertia(pet, r.size),
  };
}

// Sample before rig.play. Walking into a wall or pausing cannot wind the
// stride clock. Choreographed exits replace the root *after* pose, so they
// supply their own velocity in arena units per second.
export function advanceGait(r, p, dt, moving) {
  const g = r.gait ??= bind(r);
  if (g.restore) {
    for (const { node, point, turn } of g.samples) {
      node.position.copy(point);
      node.quaternion.copy(turn);
    }
    g.restore = false;
  }
  // The arena clock continues through hit-stop. The combat clock can also
  // repeat on a fast display or rewind for a practice reset. Interludes
  // and standalone previews supply their own elapsed seconds instead.
  const clock = p.performanceWalk ? undefined : r.gaitTime;
  const rewind = g.newRound || (clock != null && g.clock != null && clock < g.clock);
  g.newRound = false;
  if (clock != null && g.clock != null) dt = max(0, clock - g.clock);
  g.clock = clock;
  const dx = g.x === null || p.performanceWalk ? (p.walk || 0) * dt : p.x - g.x;
  g.x = p.x;
  const teleport = rewind || abs(dx) > max(0.5, 12 * dt);
  const turn = g.dir !== undefined && g.dir !== p.dir;
  const strike = strikes.has(p.move?.name) && !p.stun && !p.y ? p.move : null;
  const reset = teleport || turn || strike !== g.strike || (!moving && !strike);
  g.strike = strike;
  g.dir = p.dir;
  if (reset) {
    for (const limb of g.limbs) {
      limb.locked = false;
      limb.correction.setScalar(0);
    }
  }
  if (teleport) {
    g.pace = 0;
    g.reach = .73;
  }
  // Signed in the local forward direction. Isolate deliberate steering
  // and dash speed from pushbox separation and the authored attack drive.
  const velocity = p.dash ? p.vx : p.walk;
  const speed = moving ? max(-1.5, min(1.5, p.dir * (velocity || 0) / r.pet.speed)) : 0;
  // Crouches, directed casts and choreographed gestures keep their authored
  // silhouettes. Never store a pending recoil for the next neutral pose.
  g.weighted = !(teleport || turn || p.stun || p.y || p.flip || p.performanceWalk ||
    p.guard || p.duck || p.charge || (p.move && !strike) || reduced?.matches);
  if (!g.weighted) {
    g.inertia.reset(speed, p.landing || 0);
    g.thrust = g.brake = g.follow = 0;
  }
  if (dt <= 0) return;
  const distance = moving && !teleport ? dx * p.dir : 0;
  const pace = clamp(abs(distance) / (dt * r.pet.speed));
  const oldReach = g.reach;
  g.pace = follow(g.pace, pace, 23, dt);
  // Shorten the reach on a cautious approach or retreat. Scale the paw
  // excursion by the same ratio below to keep planted pads stationary.
  g.reach = 0.73 + 0.27 * g.pace;
  const stride = r.size * (strides[r.pet.id] ?? 1.18);
  // Integrate 1 / reach over the frame. Sampling the end of this exponential
  // ramp would advance a different distance at 30 Hz than at 144 Hz.
  const cadence = p.dash ? 1 / 1.28 :
    (1 + Math.log(g.reach / oldReach) / (23 * dt)) / (.73 + .27 * pace);
  r.step += distance * cadence / stride;
  r.step -= Math.floor(r.step);

  if (!g.weighted) return;
  g.inertia.advance(dt, speed, p.landing || 0);
  // A second exponential follows the drive and brake for the tail. Integrate
  // the moving target within this frame so a slower display adds no extra lag.
  const thrust = p.dir * (p.thrust || 0), brake = p.dir * (p.brake || 0);
  const driveDecay = exp(-29 * dt), brakeDecay = exp(-33 * dt), tailDecay = exp(-12 * dt);
  g.follow = thrust - brake + (g.follow - thrust + brake) * tailDecay
    + (g.thrust - thrust) * 12 / (29 - 12) * (tailDecay - driveDecay)
    - (g.brake - brake) * 12 / (33 - 12) * (tailDecay - brakeDecay);
  g.thrust = thrust + (g.thrust - thrust) * driveDecay;
  g.brake = brake + (g.brake - brake) * brakeDecay;
}

// Scratch vectors are shared between limbs. No per-frame allocations for
// mirrored pets, extra tail segments or an indefinitely looping screensaver.
const axis = new Vector3(), pole = new Vector3(), elbow = new Vector3();
const before = new Vector3(), after = new Vector3(), rotation = new Quaternion();
const socket = new Vector3(), padShift = new Vector3(), target = new Vector3();

function turnSegment(bone, end, from, to) {
  before.subVectors(end.position, bone.position).normalize();
  after.subVectors(to, from).normalize();
  bone.quaternion.premultiply(rotation.setFromUnitVectors(before, after));
}

// Blender exports independent controls for each joint. Resolve shoulder to
// wrist (or hip to hock) analytically, retaining the sampled bend direction,
// segment lengths and the authored rotation of the free paw.
function bend(limb) {
  const { root, joint, ankle, pad, digits } = limb;
  const a = root.position, b = joint.position, c = ankle.position;
  const upper = a.distanceTo(b), lower = b.distanceTo(c);
  target.copy(c).add(padShift);
  axis.subVectors(c, a).normalize();
  pole.subVectors(b, a);
  pole.addScaledVector(axis, -pole.dot(axis));
  if (pole.lengthSq() < 1e-7) pole.set(0, 0, limb.fore ? -1 : 1);

  axis.subVectors(target, socket);
  const length = axis.length();
  const dist = max(abs(upper - lower) + 1e-5, min(length, upper + lower - 1e-5));
  // The scapula travels along the ribs. Let the socket slide a little
  // at full extension instead of stretching the leg away from the paw.
  axis.normalize();
  socket.addScaledVector(axis, length - dist);
  const along = (upper * upper - lower * lower + dist * dist) / (2 * dist);
  pole.addScaledVector(axis, -pole.dot(axis)).normalize();
  elbow.copy(socket).addScaledVector(axis, along)
    .addScaledVector(pole, Math.sqrt(max(0, upper * upper - along * along)));
  turnSegment(root, joint, socket, elbow);
  turnSegment(joint, ankle, elbow, target);
  a.copy(socket);
  b.copy(elbow);
  c.copy(target);
  if (pad !== ankle) pad.position.add(padShift);
  if (digits) digits.position.add(padShift);
}

const foot = new Vector3(), anchor = new Vector3();

function support(r, limb, reach, sx, sz, brace) {
  const { pad, rest, correction } = limb;
  const pos = pad.position;
  // Reorient each step onto the line of travel. The Blender tracks are
  // already projected at a 1.076 radian view, so undo that projection first.
  const travel = brace ? 0 : pos.z - rest.z;
  const stride = travel * reach;
  padShift.set(sz * stride, 0, sx * stride - travel);
  const lift = max(0, pos.y - rest.y);
  const down = lift < .012;
  foot.copy(pos).add(padShift);
  // Use the actual transform of this foot, relative to the arena. sx and
  // sz are sine and cosine of the unsigned heading, even on the mirrored rig.
  const x = r.model.position.x / r.size * r.gait.dir + foot.x * sz + foot.z * sx;
  const z = r.model.position.z / r.size - foot.x * sx + foot.z * sz;
  if (limb.locked && down) {
    const dx = limb.x - x, dz = limb.z - z;
    correction.set(dx * sz - dz * sx, 0, dx * sx + dz * sz).clampLength(0, .14);
  } else if (down) {
    limb.x = x;
    limb.z = z;
    correction.setScalar(0);
  } else if (lift > .077) {
    correction.setScalar(0);
  }
  limb.locked = down;
  // During the wind-up the rear feet push against the floor. Release the
  // plant smoothly as the strike recovers, preserving the next combo link.
  // Fade against *height*, never the number of render frames. A paused
  // fighter keeps the previous offset even if the scene is redrawn.
  const hold = 1 - clamp((lift - .012) / .065);
  padShift.addScaledVector(correction, (brace || 1) * hold);
}

// Tail bones are siblings. Propagate each rotated link to the next root,
// maintaining length while the tip responds later than the base.
const up = new Vector3(0, 1, 0);
function sway(tail, hips, phase, pace, lag) {
  if (!tail.length) return;
  anchor.copy(tail[0].position).add(hips);
  for (let i = 0; i < tail.length; i++) {
    const joint = tail[i], next = tail[i + 1];
    const u = (i + 1) / tail.length;
    const angle = u * (.13 * pace * sin(phase - 2.6 * u) + .19 * lag);
    rotation.setFromAxisAngle(up, angle);
    if (next) before.subVectors(next.position, joint.position).applyQuaternion(rotation);
    joint.quaternion.premultiply(rotation);
    joint.position.copy(anchor);
    if (next) anchor.add(before);
  }
}

const chest = new Vector3(), hips = new Vector3();
export function applyGait(r, p, action) {
  const g = r.gait, { j } = r;
  const w = g.inertia;
  const walking = action === 'stride' || action === 'dash';
  const load = max(abs(g.thrust), abs(g.brake), abs(g.follow), abs(w.chest.x),
    abs(w.hips.x), abs(w.nod.x), abs(w.sway.x), abs(w.lag.x));
  const swing = g.strike;
  const brace = swing ? clamp((swing.dur - swing.age) / (swing.dur - swing.start)) : 0;
  if (p.stun || p.y || p.flip || p.guard || p.duck || p.charge || (p.move && !swing) ||
      (!walking && !brace && max(load, g.pace) < .002)) return;

  for (const { node, point, turn } of g.samples) {
    point.copy(node.position);
    turn.copy(node.quaternion);
  }
  g.restore = true;
  const gain = reduced?.matches ? .35 : 1;
  const phase = r.step * PI * 2;
  const pace = walking ? g.pace : 0;
  const push = brace && g.weighted ? sin(PI * clamp(swing.age / swing.start)) : 0;
  const carry = brace && g.weighted ? w.recovery(swing) : 0;
  const headCarry = brace && g.weighted ? w.recovery(swing, w.neck) : 0;
  const lift = swing?.name === 'upper' || swing?.name === 'breaker';
  const drive = (g.thrust + .58 * push) * gain, brake = g.brake * gain;
  const lean = drive + brake;
  const landing = w.chest.x;
  const shift = sin(phase - .25) * pace * gain;
  const bow = .074 * drive + .104 * brake + .057 * landing + .051 * w.sway.x +
    (lift ? -.063 : .076) * carry;
  // Push from the hips. Brake through the forequarters. Uphold the same
  // transfer on two legs by folding both impulses into the pelvis.
  const frontLoad = max(0, brake) + max(0, -drive);
  const rearLoad = max(0, drive) + max(0, -brake);
  chest.set(.013 * shift, -.136 * landing - .066 * frontLoad + (lift ? .044 : -.036) * carry,
    .077 * lean + .046 * w.sway.x + .096 * carry);
  hips.set(-.016 * shift, -.135 * w.hips.x - .062 * (rearLoad + (g.biped ? frontLoad : 0)),
    .034 * lean + .024 * carry);
  // A seated haunch or tucked belly is already supporting weight. Stop
  // folding there instead of driving the mesh and tail through the floor.
  // Emmy's control coordinates are relative to a somersault pivot.
  const base = j.somersault?.position.y ?? 0;
  const clearance = r.pet.id === 'pesto' ? .67 : r.pet.id === 'moo' ? .6 : .47;
  const tucked = action === 'guard' || action === 'duck';
  chest.y = tucked ? 0 : max(chest.y, min(0, clearance - base - j.rib.position.y));
  hips.y = tucked ? 0 : max(hips.y, min(0, clearance - base - j.pelvis.position.y));
  j.pelvis.position.add(hips);
  j.lumbar.position.addScaledVector(chest, .55).addScaledVector(hips, .45);
  j.rib.position.add(chest);
  j.lumbar.rotation.x += .44 * bow;
  j.rib.rotation.x += bow;
  j.pelvis.rotation.y += .055 * shift;
  j.rib.rotation.y -= .041 * shift;
  j.nape.position.addScaledVector(chest, .65);
  // Stabilize the muzzle on compression, then let it nod as the shoulders
  // rise again. Work on the sampled neck so the gaze and ear layers survive.
  const nod = w.nod.x - landing;
  j.nape.position.y -= .05 * nod;
  j.nape.position.z += .055 * w.lag.x + .053 * (headCarry - carry);
  j.nape.rotation.x += .074 * nod + .061 * w.lag.x + (lift ? -.064 : .064) * headCarry;
  // Aim the muzzle steadily while the spine turns underneath it.
  // Choreography already supplies its own tangent, including tight circles.
  const angle = r.pet.id === 'kitty' ? .079 : g.biped ? .345 : .217;
  const steer = p.performanceWalk ? 0 : angle * g.pace * gain * r.rot;
  r.model.rotation.y += steer;
  j.head.rotation.y -= steer * p.dir * .84;
  if (!p.move) j.nape.rotation.x += .31 * bow - .014 * shift;

  const sx = sin(r.model.rotation.y) * p.dir, sz = cos(r.model.rotation.y);
  // Moo's shorter dash contact uses a longer free swing than her walk.
  const stroke = p.dash ? (r.pet.id === 'moo' ? .775 : 1) : g.reach;
  const reach = stroke * (projection[r.pet.id] ?? sin(1.076));
  for (const limb of g.limbs) {
    const { root, fore, pad, joint, rest } = limb;
    const offset = fore ? chest : hips;
    if (!joint || !pad || limb.free) {
      root.position.add(offset);
      joint?.position.add(offset);
      limb.ankle?.position.add(offset);
      pad?.position.add(offset);
      continue;
    }
    if ((walking || (brace && !fore)) && abs(r.rot) > .92 && !p.performanceWalk) {
      support(r, limb, reach, sx, sz, brace);
    } else {
      // A striking paw follows the shoulder. A planted one stays down.
      padShift.copy(offset).multiplyScalar(clamp((pad.position.y - rest.y) / .13));
    }
    socket.copy(root.position).add(offset).addScaledVector(padShift, fore ? .32 : .19);
    bend(limb);
  }
  sway(g.tail, hips, phase, pace * gain, (g.follow - g.thrust + g.brake) * gain);
}
