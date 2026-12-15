// Match owns hit detection, health and input. These hooks run on the same
// simulation clock, with temporary effects stored on the individual fighter.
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
]);

export function trait(event, p, rival, detail = {}) {
  if (event === 'tick' && p.traitTime > 0) {
    p.traitTime -= detail.dt;
    if (p.traitTime <= 1e-8) clear(p);
  }
  abilities.get(p.pet.id)?.(event, p, rival, detail);
}
