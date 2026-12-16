// The simulation owns contact, hitstop and knockback. This layer adds a
// short follow-through to the Blender hit clip, sampled in combat seconds.
import { artByName } from './arts.js';
import { moveData } from './combat.js';
import { toHP } from './health.js';
import { moves } from './moves.js';
import { arsenal } from './arsenal.js';

const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const low = new Set(['sweep', 'slam']);
for (const move of [...moves.flatMap(Object.values), ...arsenal.map(a => a.range)]) {
  if (move.low) low.add(move.name);
}

// An upright pet can rock farther over its feet than a wide, planted one.
// Loose ears lag behind the skull, then flop forward on the rebound.
const planted = new Set(['moo', 'micky', 'badger', 'harambe']);
const upright = new Set(['emmy', 'kitty', 'pesto', 'punch']);
const folded = new Set(['enzo', 'rumi', 'barkleigh']);

export function impact(rig, { name, power, damage, dir }) {
  const art = artByName.get(name);
  const lift = art?.fx === 'lift' || moveData[name]?.[6] >= 5.85;
  const dip = low.has(name) || art?.low || name === 'dive' || art?.fx === 'crush';
  // Scale from base power and actual HP lost so a late hit in a long
  // string feels lighter. Keep no reference to either mutable fighter.
  const force = Math.min(1.15, .19 + .52 * power / 20 + .29 * damage / toHP(20));
  rig.reaction = { name, dir, force, pitch: lift ? -.27 : dip ? .25 : -.085 };
}

function ease(t) {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

function ear(node, side, pin, swing) {
  if (!node) return;
  node.rotation.x += swing;
  node.rotation.z -= side * pin;
}

export function react(rig, p) {
  const hit = rig.reaction;
  // Armored pets finish their own attack. Transitions and new rounds also
  // clear stun. Using hitAgo instead of render time holds the pose on pause.
  if (!hit || !p.stun || p.hitAgo >= .8 || motion?.matches) return;
  const id = rig.pet.id;
  const heavy = planted.has(id);
  const tall = upright.has(id);
  const floppy = folded.has(id);
  const { model, j } = rig;
  const head = j.head.rotation;
  const t = p.hitAgo;
  const force = hit.force * ease(p.stun / .09);
  const local = hit.dir * p.dir;

  // Only touch channels rebuilt every frame by world.pose. In particular,
  // don't offset the mixer tracks, which can be captured for a crossfade.
  if (hit.name === 'freeze') {
    // Hold a startled stare, then release the neck and ears together.
    const hold = ease(p.stun / .18);
    head.x += (-.12 - head.x) * hold;
    head.y += (-.36 - head.y) * hold;
    head.z += (.09 * local - head.z) * hold;
    for (const ear of [j.earL, j.earR]) {
      if (!ear) continue;
      ear.rotation.x *= 1 - hold;
      ear.rotation.z *= 1 - hold;
    }
    rig.blink.value *= 1 - hold;
    return;
  }

  const age = t * (heavy ? .89 : 1);
  // The blink leads the shoulders by a few frames. Let the ears overshoot
  // once as the head settles. A new hit immediately replaces this impulse.
  const snap = .6 * ease(p.flash / .15) + .62 * ease(age / .054) * (1 - ease((age - .06) / .16));
  const follow = ease(age / .092) * (1 - ease((age - .1) / .21));
  const lag = ease(age / .126) * (1 - ease((age - .13) / .17));
  const rebound = ease((age - .11) / .12) * (1 - ease((age - .23) / .13));
  const fire = hit.name === 'fire' ? Math.sin(45 * t) * follow : 0;
  const bolt = hit.name === 'lightning' ? (1 - ease((t - .12) / .19)) : 0;
  const turn = hit.name === 'cross' ? -1 : 1;
  const bend = (hit.pitch - .14 * bolt) * local;
  const rock = force * follow * (heavy ? .52 : tall ? 1.22 : .88);
  // The mirrored model pitches in local X. A strike to the back reverses
  // the lean. Limit the tilt on the ground to keep the paws planted.
  model.rotation.x -= bend * rock * (.19 + .32 * ease(p.y / .21));
  model.rotation.y += hit.dir * rock * (.105 * turn + .09 * fire);
  head.x -= force * bend * (snap - .26 * rebound);
  head.y += force * (.12 * turn * snap + .11 * fire);
  head.z += force * local * ((id === 'bender' ? .23 : .11) * turn * snap + .15 * fire - .14 * bolt);
  rig.blink.value = Math.max(rig.blink.value, snap * .89 * (1 - bolt));
  const pin = force * (.17 * lag - .075 * rebound - .23 * bolt);
  const swing = force * (floppy ? .39 * lag - .27 * rebound : -.16 * snap + .11 * rebound);
  ear(j.earL, -1, pin, swing);
  ear(j.earR, 1, pin, swing);
}
