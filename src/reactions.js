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

export function impact(rig, { name, power, damage, dir, by }) {
  const art = artByName.get(name);
  const lift = art?.fx === 'lift' || moveData[name]?.[6] >= 5.85;
  const dip = low.has(name) || art?.low || name === 'dive' || art?.fx === 'crush';
  // Scale from base power and actual HP lost so a late hit in a long
  // string feels lighter. Keep no reference to either mutable fighter.
  const force = Math.min(1.15, .19 + .52 * power / 20 + .29 * damage / toHP(20));
  // Contact fires before the attack's hit index advances. Snapshot it now
  // so the second bump can reverse the first, even in a longer combo.
  const second = by?.move?.name === name && by.move.n === 1;
  rig.reaction = { name, dir, force, pitch: lift ? -.27 : dip ? .25 : -.085, second };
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
  let pin = force * (.17 * lag - .075 * rebound - .23 * bolt);
  let swing = force * (floppy ? .39 * lag - .27 * rebound : -.16 * snap + .11 * rebound);

  // Let the signature gesture finish inside this hit's stun, so a short
  // follow-up never leaves a wobble on the pet's next move. The shoulders
  // turn in world space, while the muzzle and ears mirror with the rig.
  const u = t / (t + p.stun);
  const arc = force * Math.sin(Math.PI * u);
  switch (hit.name) {
    case 'gale':
      // Lift the nose into the updraft. Folded ears stream back farther.
      head.x -= .23 * arc;
      model.rotation.y += hit.dir * .18 * rock;
      swing -= (floppy ? .62 : .3) * arc;
      break;
    case 'aurora': {
      const twist = (hit.second ? -1 : 1) * arc;
      model.rotation.y += hit.dir * .31 * twist;
      head.z -= local * .36 * twist;
      break;
    }
    case 'solar':
      // Shield the eyes from the flash and turn the cheek away.
      rig.blink.value = Math.max(rig.blink.value, 1 - ease((u - .27) / .35));
      head.y -= .46 * arc;
      pin += .22 * arc;
      break;
    case 'gloom':
      head.x += .36 * arc;
      head.z += local * .16 * arc;
      swing += .29 * arc;
      break;
    case 'foam':
      // A small recoil on each side, then the chin pops up.
      head.y += (hit.second ? -.53 : .34) * arc;
      head.x -= .27 * arc;
      pin -= .26 * arc;
      break;
    case 'mud':
      // The feet slip sideways while the neck counter-steers.
      model.rotation.y -= hit.dir * .31 * rock;
      head.y += .22 * arc;
      head.z += local * .23 * arc;
      break;
    case 'basalt': {
      const tremor = Math.sin(4 * Math.PI * u) * arc;
      head.x += .24 * tremor;
      model.rotation.x += local * .047 * tremor;
      swing -= .24 * tremor;
      break;
    }
    case 'tide':
      // Bob up on the crest and bow as the water runs back.
      head.x -= .32 * arc * Math.cos(Math.PI * u);
      model.rotation.y += hit.dir * .21 * arc;
      swing -= .26 * arc;
      break;
    case 'rhythm': {
      const beat = Math.sin(2 * Math.PI * u) ** 2 * force;
      head.x += .28 * beat;
      head.z -= .16 * local * arc;
      pin -= .22 * beat;
      break;
    }
    case 'static':
      // Rumi pulls the rival toward him. The ears prick up and twitch.
      model.rotation.x -= local * .057 * rock;
      head.x += .23 * arc;
      pin -= (.28 + .15 * Math.sin(43 * t)) * arc;
      break;
    case 'bramble':
      head.x += .35 * rock;
      head.y -= .31 * arc;
      swing += .19 * arc;
      break;
    case 'scatter':
      // Tuck as the coat turns to dust. Peek up as it gathers again,
      // without shifting the body away from the returning particles.
      head.x += .33 * arc * (1 - 2 * ease((u - .4) / .23));
      pin += .27 * arc;
      break;
    case 'bloom':
      head.x -= .31 * arc;
      head.z += .28 * local * arc * Math.cos(Math.PI * u);
      pin -= .21 * arc;
      break;
  }
  ear(j.earL, -1, pin, swing);
  ear(j.earR, 1, pin, swing);
}
