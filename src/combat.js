// Fixed-step match simulation. The renderer, sound and input never decide hits.
import { pets } from './pets.js';
import { moves, elementFor } from './moves.js';
import { arsenal, beam } from './arsenal.js';
import { arts } from './arts.js';
import { canRally, updateRally, RALLY_POWER } from './comeback.js';
import { trait } from './traits.js';
import { advanceJump, gravity, steer } from './momentum.js';
import { canEat, canBeg, updateFood } from './food.js';
import { resolveClash } from './clashes.js';
import { canTradeWaves, respondToWave } from './beam-response.js';
import { MAX_HP, CHIP_DAMAGE, PURR_PULSES, toHP } from './health.js';
export { MAX_HP };
export const ROUND_SECONDS = 90;
export const EDGE = 5.1;
export const MAX_GAP = 7.8;
export const START_GAP = 3.72;
export const STEP = 1 / 120;
// Perfect guards share a window for strikes and shots. A successful return
// uses the defender's power and adds this bonus before damage rounding.
export const PARRY_WINDOW = 0.142;
const GUARD_COOLDOWN = 0.48;
export const FETCH_SPEED = 1.15;
const FETCH_POWER = 2;
export const FETCH_DAMAGE = toHP(FETCH_POWER);
const LAUNCH_HITS = 7;
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const defaultRandom = Math.random;
// Startup, recovery end, reach, base power, stun, knockback and vertical impulse.
const attacks = {
  jab: [0.077, 0.3, 1.48, 6, 0.24, 0.85, 0],
  cross: [0.077, 0.33, 1.56, 7, 0.29, 0.85, 0],
  slap: [0.13, 0.48, 1.62, 9, 0.28, 4, 2],
  heavy: [0.208, 0.55, 1.84, 14, 0.35, 5, 3],
  upper: [0.14, 0.46, 1.72, 12, 0.51, 1.6, 6.8],
  sweep: [0.096, 0.42, 1.68, 8, 0.35, 2.2, 2.6],
  dive: [0.083, 0.4, 1.7, 12, 0.36, 4.5, 2],
  air: [0.056, 0.31, 1.63, 9, 0.29, 2.5, 3.9],
  honk: [0.066, 0.33, 3.15, 7, 0.22, 2, 0],
  loud: [0.125, 0.48, 4.1, 15, 0.34, 5, 3],
  flurry: [0.079, 0.42, 1.58, 6, 0.28, 0.42, 0],
  breaker: [0.195, 0.6, 1.83, 15, 0.52, 1.8, 7.15],
  blitz: [0.14, 0.63, 1.64, 7, 0.27, 1, 1],
  stun: [0.18, 0.54, 3.85, 12, 0.96, 1, 0],
  leap: [0.235, 0.6, 1.85, 21, 0.44, 5, 2],
  counter: [0.37, 0.72, 2.34, 16, 0.5, 4, 4],
  pop: [0.12, 0.62, 5, 6, 0.28, 1, 0],
  rush: [0.24, 0.62, 1.65, 16, 0.43, 5, 5.9],
  slam: [0.42, 0.66, 2.92, 21, 0.6, 3.9, 6.65],
  meow: [0.2, 0.68, 4.15, 14, 0.42, 4.25, 2.2],
  woof: [0.18, 0.58, 3.9, 18, 0.48, 6.7, 3.8],
  dance: [0.17, 0.87, 3.32, 7, 0.27, 0.34, 0],
  cling: [0.175, 0.79, 1.82, 19, 0.49, 1.35, 6.55],
  squirrel: [0.235, 0.84, 8.4, 22, 0.46, 5.3, 4.3],
  houdini: [0.24, 0.81, 1.83, 21, 0.42, 5, 3.85],
  drum: [0.2, 1.03, 3.98, 6, 0.27, 0.24, 0],
  plush: [0.23, 0.76, 1.92, 18, 0.45, 1.4, 6.3],
};
// Shared properties for standard strikes and the original signature moves.
// An absent cost means a free, meter-building attack.
const props = {
  jab: { high: true },
  cross: { high: true },
  upper: { tall: true },
  sweep: { low: true },
  flurry: { hits: 2, gap: 0.115, drive: 5.4, cost: 25 },
  breaker: { armor: 0.235, tall: true, cost: 25 },
  honk: { high: true, cost: 20 },
  loud: { cost: 50 },
  blitz: { hits: 3, gap: 0.133, drive: 10, endPush: 5.2, endLift: 3.99, cost: 100 },
  stun: { cost: 100 },
  leap: { hop: 4.5, drive: 7, tall: true, cost: 100 },
  counter: { counter: 0.37, cost: 100 },
  pop: { high: true, shot: true, hits: 3, gap: 0.133, endPush: 5.2, endLift: 3.99, cost: 100 },
  rush: { drive: 9.1, armor: 0.34, active: 0.22, cost: 100 },
  slam: { hop: 5.41, drive: 4.7, low: true, cost: 100 },
  meow: { active: 0.3, cost: 100 },
  woof: { cost: 100 },
  dance: { hits: 3, gap: 0.2, endPush: 4.9, endLift: 3.4, cost: 100 },
  cling: { tall: true, cost: 100 },
  squirrel: { shot: true, pattern: 'squirrel', speed: 9, cost: 100 },
  houdini: { retreat: 0.085, drive: 9.4, armor: 0.16, cost: 100 },
  drum: { hits: 4, gap: 0.14, endPush: 6, endLift: 4.4, cost: 100 },
  plush: { hop: 3.15, drive: 5.6, tall: true, cost: 100 },
};
export const specials = new Set(['honk', 'loud', ...pets.map((p) => p.kind)]);
const motionKits = arts.map((kit) => Object.values(kit));
for (const move of [...moves.flatMap(Object.values), ...arsenal.map((a) => a.range), beam, ...motionKits.flat()]) {
  props[move.name] = move;
  attacks[move.name] = move.stats;
  specials.add(move.name);
}

// Physics and trails use the same launch height and trajectory.
export function shotHeight(s, age = s.age) {
  const spec = props[s.m.name];
  if (s.m.name === 'bubble') return 0.42 + 0.31 * Math.abs(Math.sin(age * 14));
  const base = s.originY ?? 0;
  if (spec?.pattern === 'squirrel') {
    // A gentle toss, then the squirrel runs the last stretch on all fours.
    const t = age - 0.25;
    const drop = t < 0 ? 0.45 * (t / 0.25) ** 2 : 0.81 * (t / 0.37) ** 2;
    return Math.max(0.54, base + 1.35 - drop);
  }
  if (spec?.pattern === 'bounce') return base + 0.38 + 0.37 * Math.abs(Math.sin(age * 11));
  if (spec?.pattern === 'wave') return base + 0.96 + 0.27 * Math.sin(age * 12);
  return base + (spec?.low ? 0.42 : spec?.pattern && !spec.high ? 0.92 : 1.17);
}
export const moveData = attacks;
export const moveCost = (name) => props[name]?.cost ?? 0;
// Training shows the full hit count. Actual contact can be lower if the
// opponent moves out of reach or interrupts the attack.
export const moveHits = (name) => props[name]?.hits ?? 1;
const launches = (name) => (props[name]?.endLift ?? attacks[name][6]) >= 5.85;
// Estimate where the first hit will reach, including a dash or a wind-up
// that steps back. The CPU sees the current position, never future inputs.
function cpuInReach(name, dist, rival) {
  const [start, , reach] = attacks[name];
  const spec = props[name] ?? {};
  if ((spec.high && rival.duck) || (spec.low && rival.y > 0.56)) return false;
  // A launched shot starts 0.55 ahead and connects inside another 0.55.
  if (spec.shot) return !spec.pattern || dist < reach + 1.1;
  const back = spec.retreat ?? 0;
  const advance = (spec.drive ?? 0) * (start + 0.07 - back);
  return dist <= reach + advance - 5 * back;
}
const canCancel = (m, action, art) => {
  if (!m.landed || m.age < m.lastHit + 0.047 || m.n < (props[m.name]?.hits ?? 1)) return false;
  if (action === 'up') return launches(m.name) || ['jab', 'cross', 'air'].includes(m.name);
  // Confirm a normal into any motion. A special needs a higher-cost super
  // to cancel, so two free motions can never chain into one another.
  if (art) return !specials.has(m.name) || (art.cost >= 50 && moveCost(m.name) < art.cost);
  // Free strikes can chain into skills. A technique can finish with a special.
  if (action === 'special') return moveCost(m.name) < 100;
  if (['jab', 'cross', 'air', 'flurry'].includes(m.name)) return true;
  if (action === 'skill') return !specials.has(m.name);
  return action === 'heavy' && (props[m.name]?.cost === 0 || !!props[m.name]?.heavyLink);
};
const loaf = (p) => p.guard && p.pet.id === 'micky';
const planted = (p) => loaf(p) || p.move?.name === 'fort' || p.move?.name === beam.name;
const voicedMoves = new Set(['beam', 'nova', 'lasers']);
// Seconds until an attack can act on this tick. Shots due for release
// launch at the start of the tick and check contact after both sides move.
function attackTime(m, dt) {
  if (!m) return Infinity;
  const spec = props[m.name];
  if (m.n >= (spec?.hits ?? 1) || (spec?.requiresCounter && !m.boost)) return Infinity;
  const due = m.start + m.n * (spec?.gap ?? 0);
  if (m.age + dt < due || m.age + dt >= due + (spec?.active ?? 0.112)) return Infinity;
  return spec?.shot ? 0 : Math.max(0, due - m.age);
}
function player(id, side) {
  return {
    id,
    pet: pets[id],
    side,
    x: (side - 0.5) * START_GAP,
    physics: pets[id].physics ?? {},
    traitTime: 0,
    traitLabel: '',
    flip: 0,
    flipAge: 0,
    flipDuration: 0,
    dir: side === 0 ? 1 : -1,
    y: 0,
    vy: 0,
    vx: 0,
    walk: 0,
    brake: 0,
    thrust: 0,
    landing: 0,
    hp: MAX_HP,
    maxHp: MAX_HP,
    meter: 100,
    powerBoost: 1,
    powerTime: 0,
    rallyTime: 0,
    rallyCharge: 0,
    rallyUsed: false,
    stun: 0,
    flash: 0,
    guard: false,
    wasGuard: false,
    duck: false,
    wasDown: false,
    evade: 0,
    evadeCD: 0,
    guardTime: 0,
    guardCD: 0,
    parry: 0,
    dash: 0,
    move: null,
    charge: 0,
    queue: [],
    lastDir: 0,
    tap: -1,
    combo: 0,
    chain: 0,
    link: 0,
    damage: 0,
    comboTime: 0,
    hitAgo: 2,
    airHop: true,
    brain: 0.71,
    want: 0,
    def: 0,
    slip: 0,
    hold: 0,
    follow: 0,
    route: null,
    spacing: false,
    retreatAt: 0,
    purr: 0,
    healAt: 0,
  };
}
export class Match {
  constructor(p1, p2, level, emit = () => {}, options = {}) {
    this.players = [player(p1, 0), player(p2, 1)];
    const cpu = options.cpu ?? [false, true];
    this.cpuSides = [!!cpu[0], !!cpu[1]];
    this.random = options.random ?? defaultRandom;
    this.food = null;
    this.foodAt = options.food === false ? Infinity : 5 + 4 * this.random();
    this.level = level;
    this.emit = emit;
    this.time = 0;
    this.deadline = ROUND_SECONDS;
    this.remaining = this.deadline;
    this.winner = null;
    this.freeze = 0;
    this.shots = [];
    this.best = 0;
    this.bestBySide = [0, 0];
  }
  cmd(action, side = 0, modifier = false, down = false) {
    const p = this.players[side];
    if (this.winner !== null) return;
    if (action === 'left' || action === 'right') {
      const d = action === 'left' ? -1 : 1;
      if (
        p.lastDir === d &&
        this.time - p.tap < 0.245 &&
        !p.move &&
        !p.charge &&
        !p.stun &&
        !p.dash &&
        !p.guard
      ) {
        p.vx = 6.9 * d * (p.physics.dash ?? 1);
        p.dash = 0.18;
        p.tap = -1;
        this.fightStats?.action(side);
        this.emit('dash', p);
      } else {
        p.lastDir = d;
        p.tap = this.time;
      }
      return;
    }
    const slot = typeof action === 'string' && action.startsWith('motion:') ? action.slice(7) : null;
    const art = slot && Object.prototype.hasOwnProperty.call(arts[p.id], slot) ? arts[p.id][slot] : null;
    if (art || action === 'up' || ['light', 'heavy', 'skill', 'special', 'range'].includes(action)) {
      if (p.queue.length < 4)
        p.queue.push({ action, modifier, down, art, expires: this.time + 0.33 + 0.12 * p.queue.length });
    }
  }
  attack(p, { action, modifier, down, art }, axis = 0) {
    const m = p.move;
    const air = p.y > 0.03 || p.vy > 0.2;
    // Both chords use the special cancel window. A held direction in the
    // air still yields the usual shot, and Enhance keeps its original role.
    const grounded = !modifier && down && !air;
    const elemental = grounded && action === 'range';
    if (p.charge || p.stun || (m && !canCancel(m, elemental ? 'special' : action, art))) return false;
    if (action === 'up') {
      if (air && !p.airHop) return true;
      if (air) p.airHop = false;
      p.vy = (m && launches(m.name) ? 6.63 : 6.26) * (p.physics.jump ?? 1);
      if (arsenal[p.id].flip && (modifier || (p.pet.id === 'emmy' && air))) {
        p.flip = axis * p.dir < 0 ? -1 : 1;
        p.flipAge = 0;
        // A second jump starts above ground, so it has a longer arc.
        const g = gravity(p);
        p.flipDuration = (p.vy + Math.sqrt(p.vy ** 2 + 2 * g * p.y)) / g;
      }
      trait('jump', p, this.players[1 - p.side], { air });
      p.move = null;
      this.fightStats?.action(p.side);
      this.emit('jump', p);
      return true;
    }
    const kit = moves[p.id];
    const low = grounded ? (action === 'skill' ? kit.lowSkill : kit.lowSpecial ?? kit.element) : null;
    let name;
    if (art) {
      name = art.name;
    } else if (action === 'light') {
      if (modifier) name = 'flurry';
      else if (air) name = 'air';
      else if (down) name = 'sweep';
      else if (p.link && p.chain === 1) name = 'cross';
      else if (p.link && p.chain === 2) name = 'slap';
      else name = 'jab';
    } else if (action === 'heavy') {
      if (modifier) name = 'breaker';
      else if (air) name = 'dive';
      else {
        const onBeat = p.pet.id === 'kitty' && p.traitTime > 0;
        name = down || onBeat || (p.link && p.chain === 2) ? 'upper' : 'heavy';
      }
    } else if (elemental) {
      name = elementFor(p.id).name;
    } else if (action === 'range') {
      // The ordinary shot is also useful from a jump. Micky plants his paws for the beam.
      if (modifier && p.pet.id === 'micky' && air) return false;
      name = !modifier ? arsenal[p.id].range.name : p.pet.id === 'micky' ? beam.name : kit.ultimate.name;
    } else if (low) {
      name = low.name;
    } else if (action === 'skill') {
      name = kit[modifier ? 'tech' : 'skill'].name;
    } else if (modifier) {
      name = kit.ultimate.name;
    } else {
      name = p.pet.kind === 'nova' ? 'honk' : p.pet.kind;
    }
    const cost = moveCost(name);
    if (p.meter + 1e-6 < cost) {
      this.emit('empty', p, cost);
      return true;
    }
    if (name === 'honk') {
      p.move = null;
      p.charge = 0.001;
      this.emit('listen', p);
    } else this.start(p, name);
    return true;
  }
  start(p, name) {
    const [start, dur] = attacks[name];
    const spec = props[name];
    p.guard = false;
    p.charge = 0;
    p.meter = Math.max(0, p.meter - moveCost(name));
    p.move = { name, start, dur, age: 0, landed: false, n: 0, boost: false };
    if (name === beam.name) {
      Object.assign(p.move, { weakened: false, guardWindow: 0, guardUsed: false, deflected: 0 });
    }
    p.flip = 0;
    trait('start', p, this.players[1 - p.side], { name });
    if (spec?.hop) p.vy = spec.hop;
    if (name === 'dive') p.vy = -(arsenal[p.id].diveSpeed ?? 4);
    if (['jab', 'cross', 'heavy', 'upper', 'slap', 'dive', 'air', 'breaker'].includes(name))
      p.vx = p.dir * (name === 'heavy' ? 2.25 : name === 'air' ? arsenal[p.id].airDrive ?? 1.64 : 1.64);
    // Record the move that actually started, after meter and cancel checks.
    const special = specials.has(name);
    this.fightStats?.start(p, special);
    this.emit(special ? 'special' : 'swipe', p, name);
  }
  // A true result consumes this hit or projectile. False leaves it in play,
  // including a shot which just changed direction on a perfect guard.
  hit(p, b, m, shot) {
    const name = m.name,
      [, , range, base, stun, push, lift] = attacks[name];
    const pow = name === beam.name && m.weakened ? beam.weakenedPower : base;
    const spec = props[name];
    const reach = name === 'upper' ? arsenal[p.id].upperReach ?? range : range;
    const facing = m.dir ?? p.dir;
    const dist = (b.x - p.x) * facing;
    const height = spec?.tall ? 1.98 : spec?.low ? 0.56 : 1.18;
    if (!m.shot && (dist > reach || dist < -0.25 || Math.abs(p.y - b.y) > height)) return false;
    if (b.dash > 0.092) return false;

    // A timed duck slips a single non-low attack. Holding it still avoids highs
    // such as jabs and Pop Cat's high bubbles, but loses to mids and lows.
    const defense = b.move && props[b.move.name];
    const ducked = (b.duck || defense?.duck) && spec?.high;
    if (ducked || (b.evade > 0 && !spec?.low)) {
      if (b.evade) {
        b.evade = 0;
        b.meter = Math.min(100, b.meter + 12);
        trait('evade', b, p);
        this.emit('evade', b);
      }
      if (m.shot) m.slipped = true;
      return !m.shot;
    }
    if (defense?.counter && !b.move.boost && b.move.age < defense.counter) {
      b.move.boost = true;
      b.move.age = b.move.start - 0.097;
      b.meter = Math.min(100, b.meter + 14);
      trait('parry', b, p);
      this.fightStats?.contact(p, m, 'parry');
      this.emit('parry', b);
      b.parry = 0.28;
      return true;
    }
    // Plant through incoming hits until the first pulse. Once it fires,
    // a parry or an attack from behind can still stop the remaining pulses.
    const chanting = defense === beam && b.move.age < b.move.start;
    const deflect = chanting && b.move.guardWindow > 0 && b.guardCD <= 0;
    if (b.guard || deflect) {
      const just = deflect || (b.guardTime < PARRY_WINDOW && b.guardCD <= 0);
      b.guardCD = GUARD_COOLDOWN;
      if (deflect) {
        b.move.guardWindow = 0;
        b.move.deflected = beam.deflectTime;
      }
      b.vx = loaf(b) ? 0 : facing * (just ? 0.16 : 1.55);
      if (just) {
        b.parry = 0.32;
        b.meter = Math.min(100, b.meter + 42);
        if (!m.shot) {
          p.stun = 0.38;
          if (voicedMoves.has(p.move?.name)) this.emit('interrupt', p);
          p.move = null;
          // A beam deflection opens a little space for the release. The
          // same parry outside a cast keeps the opponent in jab range.
          p.vx = -p.dir * (deflect ? 9 : 2);
        }
      } else b.meter = Math.min(100, b.meter + 7);
      const beforeGuard = b.hp;
      if (!just && !loaf(b) && specials.has(name) && moveCost(name)) b.hp = Math.max(1, b.hp - CHIP_DAMAGE);
      if (!deflect) this.freeze = just ? 0.072 : 0.037;
      trait(just ? 'parry' : 'guard', b, p);
      const fetch = just && shot && !shot.sender;
      this.fightStats?.contact(p, m, fetch ? 'fetch' : just ? 'parry' : 'block', beforeGuard - b.hp);
      if (fetch) {
        // Play Fetch. Keep the original toy and flight arc while changing
        // ownership and giving the return fresh range. A second parry absorbs it.
        shot.sender = p;
        shot.p = b;
        shot.returnedAt = shot.age;
        shot.speed *= FETCH_SPEED;
        shot.dir = m.dir = -shot.dir;
        m.source = null; // A reflected hit cannot confirm the original caster’s combo.
        this.emit('fetch', b, { name, x: shot.x, y: shot.y, dir: shot.dir, by: p });
        return false;
      }
      this.emit(just ? 'parry' : 'block', b);
      return true;
    }
    const armor = defense?.armor && b.move.age < defense.armor;
    if (armor && defense.fortify) b.move.boost = true;
    // The cost of powering through is full incoming damage and one loss
    // of beam strength per cast, regardless of how many hits a flurry has.
    if (chanting) b.move.weakened = true;
    const withstand = armor || chanting;
    if (!withstand) {
      if (voicedMoves.has(b.move?.name)) this.emit('interrupt', b);
      b.move = null;
      b.charge = 0;
      b.guard = b.duck = false;
      b.evade = 0;
      b.dash = 0;
      b.flip = 0;
    }
    // A long stun can outlast the usual link window. Until the defender
    // can act, keep damage scaling and the seven-hit escape in force.
    const continuing = (b.hitAgo < 0.67 || b.stun > 0) && p.combo > 0;
    p.combo = continuing ? p.combo + 1 : 1;
    // Round power first so light strings retain their original minimums
    // and a larger health bar never fills either fighter’s meter faster.
    const power = Math.max(
      2,
      Math.round(
        (pow + (m.boost ? 4 : 0) + (shot?.sender ? FETCH_POWER : 0)) *
          p.pet.power * Math.max(p.powerBoost, p.rallyTime > 0 ? RALLY_POWER : 1) *
          Math.pow(0.91, Math.min(p.combo - 1, 6)) *
          (armor ? (defense.fortify ? 0.5 : 0.8) : 1),
      ),
    );
    const damage = toHP(power);
    p.damage = damage + (continuing ? p.damage : 0);
    p.comboTime = 1.03;
    this.bestBySide[p.side] = Math.max(p.combo, this.bestBySide[p.side]);
    this.best = this.bestBySide[0];
    // A finishing hit can have more power than the remaining HP. Record the
    // actual loss here, before a training dummy can refill its health bar.
    this.fightStats?.contact(p, m, 'hit', Math.min(b.hp, damage));
    b.hp = Math.max(0, b.hp - damage);
    // Both sides can be due to hit in this tick. If the rival connected
    // first and took the last HP, the planted caster gets no return pulse.
    if (chanting && !b.hp) b.move = null;
    b.hitAgo = 0;
    b.flash = 0.15;
    b.meter = Math.min(100, b.meter + power * 0.51);
    if (!moveCost(name)) p.meter = Math.min(100, p.meter + power * 1.36);
    p.chain = name === 'jab' ? 1 : name === 'cross' ? 2 : 0;
    p.link = 0.49;
    // Micky earns eight quarter-second pulses only on a clean connection.
    if (name === 'meow') {
      p.purr = PURR_PULSES;
      p.healAt = this.time + 0.25;
    }
    if (!withstand) {
      b.stun = stun;
      // Normal hits scale from 1× to 2.2× push over the full health bar.
      const lost = (b.maxHp - b.hp) / b.maxHp;
      // Pulls should close the same distance at low HP instead of
      // launching the defender past the caster.
      b.vx = facing * push * (m.basePushOnly || spec?.basePushOnly ? 1 : 1 + 1.2 * lost);
      b.vy = name === 'upper' ? arsenal[p.id].upperLift ?? lift : lift || (b.y > 0.1 ? 1.4 : 0);
      if (m.n === spec?.hits - 1) {
        if (spec.endPush) b.vx = facing * spec.endPush;
        if (spec.endLift) b.vy = spec.endLift;
      }
      if (p.combo >= LAUNCH_HITS) {
        b.vx = facing * 8.65;
        b.vy = 4.41;
      }
      b.vx /= b.physics.weight ?? 1;
      b.vy /= Math.sqrt(b.physics.weight ?? 1);
    }
    trait('hit', p, b, { name, m, damage, continuing });
    // A projectile in flight can connect while its owner is still stunned.
    m.landed = true;
    m.lastHit = m.age;
    // A shot owns a copy of the attack. Confirm it only for its original
    // animation, never a newer cast that happened to have the same name.
    if (m.shot && m.source === p.move && p.move) {
      p.move.landed = true;
      p.move.lastHit = p.move.age;
    }
    // The recorded chant continues in real time. Extra hit-stop during
    // startup would put the release behind Micky's last syllable.
    if (!chanting) this.freeze = pow >= 12 ? 0.082 : 0.043;
    this.emit('hit', b, { name, damage, power: pow, by: p, dir: facing });
    return true;
  }
  // Commit to one input at a time. A blocked opener, interruption, or
  // whiff ends the attempt and leaves the CPU in normal recovery.
  nextLink(p) {
    const key = p.route.shift();
    if (key === 'up') p.want = p.dir;
    if (key === 'tech') this.cmd('skill', p.side, true);
    else if (key === 'ultimate') this.cmd('special', p.side, true);
    else if (key === 'upper') this.cmd('heavy', p.side, false, true);
    else this.cmd(key, p.side);
    p.routeJump = key === 'up';
    if (!p.route.length) p.route = null;
  }
  cpu(a, b, dt) {
    const r = this.random;
    const lv = Array.isArray(this.level) ? this.level[a.side] : this.level;
    const dist = Math.abs(b.x - a.x);
    // Otherwise two CPUs always spend their opening meters on the same
    // frame, favoring pairs with matching windups over deliberate replies.
    if (this.time === dt && this.cpuSides[b.side] && canTradeWaves(a, b)) a.brain += (r() - 0.5) * 0.7;
    a.brain -= dt;
    a.def -= dt;
    a.slip -= dt;
    a.hold -= dt;
    // Remember actual attacks, not buffered commands that may be interrupted.
    if (a.move) a.lastAttack = a.move.name;
    const pref = a.pet.tactics ?? { guard: 1, jump: 1, retreat: 1 };
    // A hit can arrive between a confirmed opener and processing the
    // buffered follow-up, even after the last link has left the route.
    if (a.stun) {
      a.route = null;
      a.follow = 0;
      a.spacing = false;
      a.want = 0;
      a.queue.length = 0;
    }
    if (respondToWave(this, a, b, lv, attacks, moveCost)) {
      a.want = a.def = a.slip = a.follow = 0;
      a.spacing = false;
      return {};
    }
    // A CPU commits to the same vulnerable held guard as a human.
    if (!a.stun && !a.move && !a.dash && !a.charge && !a.queue.length && !a.route &&
        !a.y && a.vy <= 0 && canRally(a, b) &&
        (a.rallyCharge > 0 || (a.brain <= 0 && (dist > 2.25 || b.move) && r() < 0.48 + 0.2 * lv))) {
      a.want = a.def = a.slip = 0;
      return { guard: true, modifier: true };
    }
    if (a.route && !a.queue.length) {
      const m = a.move;
      if (!m && !(a.routeJump && a.vy > 0)) a.route = null;
      else if (!m || (m.landed && m.n >= (props[m.name]?.hits ?? 1))) this.nextLink(a);
    }
    if (a.brain <= 0 && !a.move && !a.stun && !a.charge && !a.queue.length) {
      a.brain = 0.19 + r() * 0.26 + (2 - lv) * 0.119;
      a.want = 0;
      a.follow = 0;
      const kit = moves[a.id];
      const element = elementFor(a.id);
      const style = arsenal[a.id];
      const danger = b.move || b.charge || this.shots.some((s) => s.p === b);
      const roomBehind = EDGE + a.x * a.dir;
      const canRetreat = this.time >= a.retreatAt && roomBehind > 1.35;
      const ready = (name) => a.lastAttack !== name && cpuInReach(name, dist, b);
      // Recheck after a retreat. A chase or an incoming hit can spoil the shot.
      const spaced = a.spacing && !danger && !a.y && dist > 2.3;
      a.spacing = false;
      const powerReady = (name) => a.meter >= 100 && ready(name) && !(spaced && props[name].drive);
      const signature = a.pet.kind !== 'nova' && powerReady(a.pet.kind);
      const ultimate = powerReady(kit.ultimate.name);
      // Bank the last segments more often instead of spending every quarter bar.
      const save = !spaced && a.meter >= 50 && a.meter < 100 && r() < 0.66 + 0.06 * lv;
      const enhanced = !save && a.meter >= 25 && r() < 0.1 + lv * 0.08;
      const chase = (name) => {
        if (props[name]?.heavyLink || (launches(name) && r() < 0.21 + 0.24 * lv)) a.follow = 1;
      };
      let art;
      if (!a.y && (spaced || r() < 0.24 + lv * 0.08)) {
        const options = motionKits[a.id].filter((move) =>
          move.cost <= a.meter && (!save || !move.cost) && ready(move.name) &&
          (!move.requiresCounter || danger) && (spaced ? move.shot : !move.shot || dist > 1.65),
        );
        // Big motions compete for the same meter as ultimates. Give them
        // a turn instead of almost always drawing a cheaper move.
        const big = options.filter((move) => move.cost >= 50);
        const choices = big.length && r() < 0.4 ? big : options;
        if (choices.length) art = choices[Math.floor(r() * choices.length)];
      }
      if (a.pet.kind === 'stun' && !danger && !a.y && !b.y && b.stun > 0.22) {
        // Use the opening from Huh?! to approach, then confirm Head Tilt.
        if (dist > kit.skill.stats[2]) {
          a.want = a.dir;
          a.brain = clamp((dist - 1.6) / a.pet.speed, 0.1, 0.32);
        } else {
          a.route = dist < 1.44 ? ['light', 'skill', 'heavy'] : ['skill', 'heavy'];
          this.nextLink(a);
        }
      } else if (a.splashArmed && a.vy < 0 && dist < 2.35 && !danger && r() < 0.25) {
        // Moo can finish the jump for a push instead of always diving.
        a.want = dist > 1.6 ? a.dir : 0;
        a.brain = 0.17;
      } else if (
        this.food && !danger && !a.y && dist > 1.8 && canBeg(a, this.food) &&
        !(b.guard && canBeg(b, this.food))
      ) {
        // Beg from safety. If both Rumis beg, break the tie by racing for the snack.
        a.brain = a.def = 0.88;
      } else if (
        this.food && !danger && !a.y && canEat(a, this.food) &&
        Math.abs(this.food.x - a.x) < 3.15 && (dist > 1.8 || (this.food.x - a.x) * a.dir < 0) &&
        r() < 0.52 + 0.13 * lv
      ) {
        const gap = this.food.x - a.x;
        a.want = Math.abs(gap) < 0.25 ? 0 : Math.sign(gap);
        a.brain = clamp(Math.abs(gap) / a.pet.speed, 0.12, 0.38);
      } else if (danger && r() < (0.13 + 0.18 * lv) * pref.guard && !a.y && a.vy <= 0) {
        if (kit.lowSkill?.counter && dist < kit.lowSkill.stats[2] && r() < 0.32)
          this.cmd('skill', a.side, false, true);
        else if (kit.lowSpecial?.fortify && a.meter >= kit.lowSpecial.cost && ready(kit.lowSpecial.name) && r() < 0.24)
          this.cmd('special', a.side, false, true);
        else if (r() < 0.27 && !a.evadeCD) a.slip = 0.16;
        else a.def = 0.22 + r() * 0.35;
      } else if (
        !a.y && b.y > 0.25 && dist <= (style.upperReach ?? attacks.upper[2]) && r() < 0.38 + lv * 0.18
      ) {
        this.cmd('heavy', a.side, false, true);
        if (r() < 0.18 + lv * 0.26) a.route = ['up', 'light', 'heavy'];
      } else if (
        a.pet.combo &&
        dist < 1.44 &&
        !a.y &&
        !b.y &&
        a.meter >= a.pet.combo.cost &&
        r() < 0.05 + 0.12 * lv
      ) {
        a.route = [...a.pet.combo.keys];
        this.nextLink(a);
      } else if (a.pet.id === 'grumpy' && a.traitTime > 0 && dist < 1.85 && r() < 0.64) {
        this.cmd('heavy', a.side);
      } else if (a.pet.id === 'kabosu' && a.traitTime > 0 && dist > 1.65) {
        a.want = a.dir;
        this.cmd('up', a.side);
      } else if (a.pet.id === 'barkleigh' && a.traitTime > 0 && !a.y && dist < 4.5 && r() < 0.53 + lv * 0.14) {
        this.cmd('skill', a.side);
      } else if (
        !danger && !a.y && !a.dash && !b.y && dist < 2.65 && a.meter >= style.range.cost &&
        canRetreat && r() < (0.32 + 0.09 * lv) * pref.retreat
      ) {
        // Walk back one beat, leaving both fighters time to react. Keep a
        // buffer at the rail and leave a cooldown before backing off again.
        a.def = a.slip = 0;
        a.want = -a.dir;
        a.brain = Math.min(1.8, 3.75 - dist, roomBehind - 0.45) / a.pet.speed;
        a.spacing = true;
        a.retreatAt = this.time + 2.3 + r();
      } else if (
        !danger && !a.y && !b.guard && dist > 3.5 && a.meter >= 100 &&
        (a.pet.id === 'micky' || a.pet.id === 'rumi') && r() < 0.4 + lv * 0.08
      ) {
        this.cmd('range', a.side, true);
      } else if ((signature || ultimate) && r() < (spaced || art?.cost >= 50 ? 0.26 : 0.53 + 0.1 * lv)) {
        const useUltimate = !signature || (ultimate && r() < 0.45);
        this.cmd('special', a.side, useUltimate);
        chase(useUltimate ? kit.ultimate.name : a.pet.kind);
      } else if (spaced && art && (!ready(style.range.name) || r() < 0.56)) {
        this.cmd('motion:' + art.slot, a.side);
      } else if (spaced && a.meter >= style.range.cost && ready(style.range.name)) {
        this.cmd('range', a.side);
      } else if (
        !a.y && !save && a.meter >= element.cost && ready(element.name) &&
        r() < (b.duck && element.low ? .38 : b.y > .45 && element.tall ? .46 : .18)
      ) {
        this.cmd('range', a.side, false, true);
        chase(element.name);
      } else if (
        !a.y && !save && kit.element && kit.lowSpecial && !kit.lowSpecial.fortify &&
        a.meter >= kit.lowSpecial.cost && ready(kit.lowSpecial.name) && r() < (b.duck ? 0.36 : 0.11)
      ) {
        this.cmd('special', a.side, false, true);
        chase(kit.lowSpecial.name);
      } else if (
        !a.y && kit.lowSkill && !kit.lowSkill.counter && dist < kit.lowSkill.stats[2] && ready(kit.lowSkill.name) &&
        r() < (b.duck ? 0.32 : 0.13)
      ) {
        this.cmd('skill', a.side, false, true);
      } else if (
        a.pet.id === 'enzo' && !a.y && !b.y && a.meter >= 50 && dist > 1.8 &&
        ready(kit.tech.name) && r() < 0.12 + lv * 0.05
      ) {
        this.cmd('skill', a.side, true);
        a.follow = 1;
      } else if (
        !danger && !a.y && !save && dist > 2.55 && a.meter >= 25 &&
        ready(style.range.name) && r() < (dist > 3.2 ? 0.27 + 0.06 * lv : 0.14)
      ) {
        this.cmd('range', a.side);
      } else if (a.pet.kind === 'pop' && dist > 2 && a.meter >= 50 && r() < 0.16) {
        // Pop Cat works best at a distance. A ducking rival can slip the
        // high barrage so mix in the low bounce.
        if (a.meter < 100 || b.duck) this.cmd('skill', a.side, true);
        else this.cmd('special', a.side, r() < 0.35);
      } else if (canRetreat && dist < 3.7 && r() < (0.16 - 0.052 * lv) * pref.retreat) {
        a.want = -a.dir;
        a.retreatAt = this.time + 1.75;
      } else if (art) {
        this.cmd('motion:' + art.slot, a.side);
        chase(art.name);
      } else if (!save && a.meter >= 50 && ready(kit.tech.name) && r() < 0.12 + 0.04 * lv) {
        this.cmd('skill', a.side, true);
        chase(kit.tech.name);
      } else if (
        a.pet.kind === 'nova' && a.meter >= 20 &&
        (ready('honk') || (a.meter >= 50 && ready('loud'))) && r() < 0.19
      ) {
        this.cmd('special', a.side);
        a.hold = a.meter >= 50 && ready('loud') && (!ready('honk') || r() < 0.52) ? 0.36 : 0;
      } else if (ready(kit.skill.name) && r() < 0.25) {
        this.cmd('skill', a.side);
        a.follow = r() < 0.15 + lv * 0.23 || pref.followSkill ? 1 : 0;
      } else if (dist > 1.57) {
        a.want = a.dir;
        if (b.y > 0.3 || r() < 0.068 * (lv + 1) * pref.jump) this.cmd('up', a.side, a.pet.id === 'emmy' || (arsenal[a.id].flip && r() < 0.43));
        else if (dist > 4 && r() < 0.14 + lv * 0.12) {
          const direction = a.dir > 0 ? 'right' : 'left';
          this.cmd(direction, a.side);
          this.cmd(direction, a.side);
        }
      } else {
        let heavy = r() < 0.45;
        const down = b.duck || r() < 0.19;
        const last = a.lastAttack;
        const repeat = heavy
          ? last === 'heavy' || last === 'upper' || last === 'breaker' || last === 'dive'
          : last === 'jab' || last === 'sweep' || last === 'flurry' || last === 'air';
        if (repeat && r() < 0.8) heavy = !heavy;
        this.cmd(heavy ? 'heavy' : 'light', a.side, enhanced, down);
        a.follow = r() < 0.17 + lv * 0.27 ? 2 : 0;
      }
    }
    if (a.move?.landed && a.follow && !a.queue.length) {
      if (launches(a.move.name) && canCancel(a.move, 'up') && dist < 1.8) {
        a.follow = 0;
        a.route = ['up', 'light', 'heavy'];
        this.nextLink(a);
      } else if (canCancel(a.move, 'heavy')) {
        const light = a.move.name === 'jab' || (a.move.name === 'cross' && r() < 0.48);
        this.cmd(light ? 'light' : 'heavy', a.side);
        a.follow--;
      }
    }
    if (Math.abs(a.x) > EDGE - 0.35 && a.want * a.x > 0) a.want = 0;
    return { axis: a.want, guard: a.def > 0, down: a.slip > 0, special: a.hold > 0 };
  }
  prepare(p, b, i, dt) {
    for (const k of [
      'stun',
      'dash',
      'flash',
      'parry',
      'link',
      'comboTime',
      'guardCD',
      'evade',
      'evadeCD',
      'powerTime',
    ])
      p[k] = Math.max(0, p[k] - dt);
    if (p.powerTime <= 1e-8) {
      p.powerTime = 0;
      p.powerBoost = 1;
    }
    p.meter = Math.min(100, p.meter + dt * 4);
    p.hitAgo += dt;
    trait('tick', p, b, { dt });
    if (p.purr > 0 && this.time + 1e-8 >= p.healAt) {
      p.purr--;
      p.healAt += 0.25;
      if (p.hp > 0 && p.hp < p.maxHp) {
        // Subtract the rounded totals on either side of this pulse. Eight
        // separately rounded 1-power pulses would only restore 32 of 36 HP.
        const amount = Math.min(toHP(p.purr + 1) - toHP(p.purr), p.maxHp - p.hp);
        p.hp += amount;
        this.emit('heal', p, amount);
      }
    }
    if (!p.comboTime) p.combo = 0;
    if (!p.move && !p.flip && !p.stun && Math.abs(b.x - p.x) > 0.08) p.dir = Math.sign(b.x - p.x);
    if (p.charge) {
      p.charge += dt;
      if (!i.special || p.charge >= 0.47)
        this.start(p, p.charge >= 0.31 && p.meter >= 50 ? 'loud' : 'honk');
    }
    while (p.queue.length && p.queue[0].expires < this.time) p.queue.shift();
    const q = p.queue[0];
    if (q && this.attack(p, q, i.axis || 0)) p.queue.shift();
    const free = !p.stun && !p.move && !p.charge && !p.dash && p.y <= 0.01 && p.vy <= 0;
    // Sample the physical edge even outside the cast. Holding a normal
    // block before starting must not grant a free deflection. This window
    // survives key-up. One attempt per cast rewards reading the incoming
    // attack instead of tapping continuously through the entire chant.
    const guard = !!i.guard && !i.rallyOnly;
    this.fightStats?.guard(p, guard, free);
    if (p.move?.name === beam.name) {
      const m = p.move;
      m.deflected = Math.max(0, m.deflected - dt);
      if (guard && !p.wasGuard && !m.guardUsed && !p.guardCD && m.age < m.start) {
        this.fightStats?.guard(p, guard, true);
        m.guardWindow = PARRY_WINDOW;
        m.guardUsed = true;
      }
      m.guardWindow = m.age < m.start ? Math.max(0, m.guardWindow - dt) : 0;
    }
    p.wasGuard = guard;
    p.guard = !!(i.guard && free);
    updateRally(p, b, i, dt, this.emit);
    p.duck = !!(i.down && free && !p.guard);
    if (p.duck && !p.wasDown && !p.evadeCD) {
      p.evade = 0.14;
      p.evadeCD = 0.75;
    }
    if (!p.duck) p.evade = 0;
    p.wasDown = !!i.down;
    const anchored = planted(p);
    if (anchored) p.vx = 0;
    p.guardTime = p.guard ? p.guardTime + dt : 0;
    steer(p, i.axis || 0, anchored, dt);
  }
  animateAttack(p, b, m, dt) {
    m.age += dt;
    const spec = props[m.name] ?? {};
    const hits = spec.hits ?? 1;
    const gap = spec.gap ?? 0;
    const last = m.start + (hits - 1) * gap;
    if (m.age < spec.retreat) p.vx = -p.dir * 5;
    else if (spec.drive && m.age < last + 0.13) {
      p.vx = Math.abs(b.x - p.x) < 1.08 ? 0 : p.dir * spec.drive;
    }
    // Emmy touches down between chest bumps.
    if (m.name === 'spring' && m.age >= 0.25 && m.age - dt < 0.25) p.vy = 3.25;
    // Velocity is integrated for this whole tick. Start each new bound
    // when the previous beat has finished, not one tick before touchdown.
    // At 120 Hz both of Enzo's 0.2 s intervals need the full 24 ticks.
    if (m.name === 'zoomies') {
      const elapsed = m.age - dt + 1e-9;
      for (let i = 1; i < hits; i++) {
        if (elapsed >= i * gap && elapsed - dt < i * gap) p.vy = spec.hop;
      }
    }
    const due = m.start + m.n * gap;
    if (m.n < hits && m.age >= due) {
      if (spec.requiresCounter && !m.boost) {
        m.n++;
      } else if (spec.shot) {
        const shot = {
          p,
          dir: p.dir,
          x: p.x + p.dir * 0.55,
          originY: p.y,
          speed: spec.speed ?? 6.55,
          age: 0,
          m: { ...m, shot: true, dir: p.dir, source: m },
        };
        shot.y = shotHeight(shot);
        this.shots.push(shot);
        m.n++;
        this.emit(spec.pattern ? 'launch' : 'pop', p, m.name);
      } else if (m.age < due + (spec.active ?? 0.112) && this.hit(p, b, m)) {
        m.n++;
      } else if (m.age >= due + (spec.active ?? 0.112)) {
        // Missing an early beat must not discard the rest of a multi-hit move.
        m.n++;
      }
    }
    if (m.age >= m.dur) p.move = null;
  }
  updatePlayer(p, b, dt) {
    if (p.move) this.animateAttack(p, b, p.move, dt);
    const nextX = p.x + (p.walk + p.vx) * dt;
    p.x = clamp(nextX, -EDGE, EDGE);
    // A wall takes up the stride. Never bank speed against it and force
    // the player to brake before they can step back out of the corner.
    if (Math.abs(p.x) === EDGE && p.walk * p.x > 0) p.walk = 0;
    // A wall absorbs the long combo's launch. Reflect the lost travel back
    // onto a nearby attacker, with enough recoil to beat forward movement.
    if (nextX !== p.x && p.stun && b.combo >= LAUNCH_HITS && !planted(b) && Math.abs(p.x - b.x) < START_GAP) {
      b.x -= (nextX - p.x) * 1.5;
    }
    if (!p.dash) p.vx *= Math.exp(-(p.y > 0.01 ? 3.3 : 7) * dt);
    if (p.flip) p.flipAge += dt;
    if (advanceJump(p, dt)) {
      trait('land', p, b);
      this.emit('land', p);
    }
  }
  step(input = {}, dt = STEP, input2 = {}) {
    if (this.winner !== null) return;
    if (this.freeze > 0) {
      this.freeze -= dt;
      return;
    }
    this.time += dt;
    this.fightStats?.tick(dt);
    this.remaining = Math.max(0, this.deadline - this.time);
    const [p, b] = this.players;
    const first = this.cpuSides[0] ? this.cpu(p, b, dt) : input;
    const second = this.cpuSides[1] ? this.cpu(b, p, dt) : input2;
    // Sample both controllers before contact so either side can parry
    // on the last possible frame.
    this.prepare(p, b, first, dt);
    this.prepare(b, p, second, dt);
    // A clash cancels both casts before either can claim the first hit.
    resolveClash(this, dt, attacks);
    // The attacking side checks reach before its rival moves. When both
    // can connect, resolve the earlier one first and break ties fairly.
    const t1 = attackTime(p.move, dt);
    const t2 = attackTime(b.move, dt);
    const reverse = t2 !== Infinity && (Math.abs(t1 - t2) < 1e-8 ? this.random() < 0.5 : t2 < t1);
    if (reverse) {
      this.updatePlayer(b, p, dt);
      this.updatePlayer(p, b, dt);
    } else {
      this.updatePlayer(p, b, dt);
      this.updatePlayer(b, p, dt);
    }
    // Restore shoulder room gradually on the way down. Above 0.87 units
    // a jump can still cross sides, even over a planted rival in the corner.
    const dx = b.x - p.x, ad = Math.abs(dx);
    const land = clamp((0.87 - Math.abs(b.y - p.y)) / 0.15, 0, 1);
    const room = 1.026 * land * land * (3 - 2 * land);
    if (ad < room || ad > MAX_GAP) {
      const gap = Math.sign(dx || p.dir) * (ad < room ? room : MAX_GAP);
      // A planted loaf holds its spot when possible. Clamp the pair as a
      // unit so a wall never swallows half the correction at each step.
      const share = planted(p) === planted(b) ? 0.5 : planted(p) ? 0 : 1;
      const lo = Math.min(0, gap), hi = Math.max(0, gap);
      p.x = clamp(p.x - (gap - dx) * share, -EDGE - lo, EDGE - hi);
      b.x = clamp(b.x + (gap - dx) * (1 - share), -EDGE + hi, EDGE + lo);
    }
    // Resolve shots once, after both fighters have moved. A return uses
    // its own range budget while the animation keeps its full flight age.
    this.shots = this.shots.filter((s) => {
      s.x += s.dir * (s.speed ?? 6.55) * dt;
      s.age += dt;
      const other = s.p === p ? b : p;
      if (s.originY !== undefined || s.m.name === 'bubble') s.y = shotHeight(s);
      return (
        s.age - (s.returnedAt ?? 0) < (props[s.m.name]?.pattern ? attacks[s.m.name][2] / s.speed : 1.17) &&
        Math.abs(s.x) < EDGE + 0.6 &&
        !(
          !s.m.slipped &&
          Math.abs(s.x - other.x) < 0.55 &&
          Math.abs(s.y - other.y - 1) < 0.81 &&
          this.hit(s.p, other, s.m, s)
        )
      );
    });
    if (p.hp === 0 || b.hp === 0 || this.remaining <= 0) {
      this.food = null;
      this.foodAt = Infinity;
      p.powerTime = b.powerTime = 0;
      p.rallyCharge = b.rallyCharge = p.rallyTime = b.rallyTime = 0;
      p.rallyUsed = b.rallyUsed = true;
      p.powerBoost = b.powerBoost = 1;
      if (p.hp === b.hp) {
        p.hp = b.hp = 1;
        p.purr = b.purr = 0;
        // Taps and buffered actions use elapsed time, even across ties.
        this.remaining = 8;
        this.deadline = this.time + this.remaining;
        this.emit('overtime', p);
      } else {
        this.winner = p.hp > b.hp ? 0 : 1;
        if (!p.hp || !b.hp) this.fightStats?.knockout(this.winner);
        this.emit('finish', this.players[this.winner]);
      }
    } else updateFood(this, dt, EDGE);
  }
}
