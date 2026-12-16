import { HUG_HEAL } from './health.js';

// Match owns hit detection, health and input. These hooks run on the same
// simulation clock, with temporary effects stored on the individual fighter.
// In a mirror match both fighters share a pet profile. Each fighter (p)
// needs a separate timer so one player's trait cannot reset the other's.
function activate(p, seconds, label = p.pet.trait?.name) {
  p.traitTime = seconds;
  p.traitLabel = label ?? '';
}

function clear(p) {
  p.traitTime = 0;
  p.traitLabel = '';
}

function observe(event, p) {
  if (event !== 'parry') return;
  p.meter = 100;
  activate(p, 0.9);
}

function tripleHop(event, p, rival, { name, air }) {
  // airHop tracks the available jump. usedTripleHop prevents a second
  // refund before landing, even if another airborne jab connects.
  if (event === 'land') {
    p.usedTripleHop = false;
    clear(p);
  } else if (event === 'hit' && name === 'air' && !p.airHop && !p.usedTripleHop) {
    p.airHop = true;
    p.usedTripleHop = true;
    activate(p, 1.2);
  } else if (event === 'jump' && air && p.usedTripleHop) {
    clear(p);
  }
}

function blankStare(event, p, rival, { name, continuing }) {
  // The victim keeps their move when armor absorbs a hit.
  if (event !== 'hit' || name !== 'tilt' || continuing || rival.move || !rival.stun) return;
  rival.vx = 0;
  rival.stun += 0.13;
  activate(p, rival.stun);
}

function fetchJump(event, p, rival, { air }) {
  if (event === 'evade') activate(p, 1);
  if (event === 'jump' && !air && p.traitTime > 0) {
    p.vx = (Math.sign(rival.x - p.x) || p.dir) * 3.2;
    clear(p);
  }
}

function grudge(event, p, rival, { name }) {
  if (event === 'guard') activate(p, 2);
  if (event === 'start' && name === 'heavy' && p.traitTime > 0) {
    // Only the windup gets shorter. Leave the recovery and hit window intact.
    const saved = p.move.start * 0.4;
    p.move.start -= saved;
    p.move.dur -= saved;
    clear(p);
  }
}

function bugCatcher(event, p, rival, { name }) {
  // Use height, since the launch impulse has already been applied to a grounded hit.
  if (event !== 'hit' || name !== 'snap' || rival.y <= 0.03) return;
  p.meter = Math.min(100, p.meter + 15);
  activate(p, 0.75, 'Catch +15');
}

function splashdown(event, p, rival) {
  if (event === 'jump') p.splashArmed = true;
  if (event === 'tick' && p.stun) p.splashArmed = false;
  if (event !== 'land' || !p.splashArmed) return;
  p.splashArmed = false;
  if (p.stun || p.move || rival.guard || rival.move || rival.stun || rival.dash) return;
  const gap = rival.x - p.x;
  if (rival.y > 0.01 || rival.vy > 0 || Math.abs(gap) > 1.9) return;
  rival.vx = (Math.sign(gap) || p.dir) * 3.6;
  activate(p, 0.55);
}

function featherFall(event, p, rival, { air }) {
  if (event === 'jump' && air) activate(p, 0.85);
  if (!p.traitTime) return;
  if (event === 'land' || event === 'start' || p.stun) clear(p);
  else if (event === 'tick') p.vy = Math.max(p.vy, -2.65);
}

function loafGuard(event, p, rival, { name }) {
  // Combat applies chip immunity and the eight timed healing pulses.
  if (event === 'guard' || event === 'parry') {
    p.vx = 0;
    activate(p, 0.56);
  } else if (event === 'hit' && name === 'meow') {
    activate(p, 2, 'Purring');
  }
}

function bestFriend(event, p, rival, { name, dt }) {
  // Mark the follow-up during the pull, even if the pull ends before impact.
  // Base knockback keeps a hurt rival in range for High Five.
  if (event === 'start' && name === 'heavy' && p.traitTime > 0) p.move.basePushOnly = true;
  if (event === 'hit') {
    // An armored hit keeps the rival's move. Never reel them out of it or
    // interfere with the knockback from Enzo's next successful strike.
    if (name === 'plead' && !rival.move && rival.stun > 0 && !rival.y && !rival.vy)
      activate(p, 0.43);
    else clear(p);
  }
  if (event !== 'tick' || !p.traitTime) return;
  if (p.stun || !rival.stun || rival.y || rival.move) return clear(p);
  // Move only during the stun. Leaving velocity untouched prevents a slide
  // after the effect ends, even when Enzo walks away or changes direction.
  const gap = p.x - rival.x;
  // Limit each step to the remaining distance before the stopping point.
  const step = Math.min(6.5 * dt, Math.max(0, Math.abs(gap) - 1.15));
  rival.x += Math.sign(gap) * step;
}

function onBeat(event, p, rival, { name }) {
  if (event === 'hit' && p.combo === 3) activate(p, 1);
  if (event === 'start' && name === 'upper') clear(p);
}

function treatPlease(event, p) {
  if (event === 'beg') activate(p, 0.3);
}

function ballChaser(event, p, rival, { name }) {
  if (event === 'hit' && name === 'tennis') activate(p, 2);
  if (event === 'start' && name === 'yap' && p.traitTime > 0) {
    p.move.chasing = true;
    clear(p);
  }
  // Attach the rush to this pair of barks. An interruption ends it immediately.
  if (event === 'tick' && p.move?.chasing) {
    if (p.move.age >= 0.25 || (rival.x - p.x) * p.dir <= 1.1) {
      p.vx = 0;
      p.move.chasing = false;
    } else p.vx = p.dir * 8.4;
  }
}

function escapeArtist(event, p) {
  if (event !== 'evade') return;
  // One immediate retry per pair. The second dodge keeps the ordinary cooldown.
  if (p.traitTime > 0) return clear(p);
  p.evadeCD = 0;
  activate(p, 0.75);
}

function chestEcho(event, p, rival, { name, m }) {
  if (event !== 'hit' || name !== 'drum') return;
  // Count clean contacts on this move, excluding missed and guarded pulses.
  m.beats = (m.beats ?? 0) + 1;
  if (m.beats !== 4) return;
  p.meter = Math.min(100, p.meter + 25);
  activate(p, 0.85, 'Chest Echo +25');
}

function comfortHug(event, p, rival, { name }) {
  if (event !== 'hit' || name !== 'plush' || p.hp <= 0 || p.hp >= p.maxHp) return;
  const recover = Math.min(HUG_HEAL, p.maxHp - p.hp);
  p.hp += recover;
  activate(p, 0.8, 'Comfort Hug +' + recover);
}

// A new pet may reuse a moveset without inheriting another animal's trait.
const abilities = new Map([
  ['winstony', observe],
  ['emmy', tripleHop],
  ['bender', blankStare],
  ['kabosu', fetchJump],
  ['grumpy', grudge],
  ['oatmeal', bugCatcher],
  ['moo', splashdown],
  ['pesto', featherFall],
  ['micky', loafGuard],
  ['enzo', bestFriend],
  ['kitty', onBeat],
  ['rumi', treatPlease],
  ['barkleigh', ballChaser],
  ['badger', escapeArtist],
  ['harambe', chestEcho],
  ['punch', comfortHug],
]);

export function trait(event, p, rival, detail = {}) {
  // Expire the effect before its handler runs. The small tolerance removes
  // floating-point leftovers when a duration ends exactly on a tick.
  if (event === 'tick' && p.traitTime > 0) {
    p.traitTime -= detail.dt;
    if (p.traitTime <= 1e-8) clear(p);
  }
  abilities.get(p.pet.id)?.(event, p, rival, detail);
}
