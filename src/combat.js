// Fixed-step match simulation. The renderer, sound and input never decide hits.
import { pets } from './pets.js';
export const STEP = 1 / 120;
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const r = Math.random;
// Startup, recovery end, reach, damage, stun, knockback and vertical impulse.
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
  nova: [0.26, 0.74, 4.6, 25, 0.46, 7, 4],
  blitz: [0.14, 0.63, 1.64, 7, 0.27, 1, 1],
  stun: [0.18, 0.54, 3.85, 12, 0.96, 1, 0],
  leap: [0.235, 0.6, 1.85, 21, 0.44, 5, 2],
  counter: [0.37, 0.72, 2.34, 16, 0.5, 4, 4],
  pop: [0.12, 0.62, 5, 6, 0.28, 1, 0],
  rush: [0.24, 0.62, 1.65, 16, 0.43, 5, 5.9],
  slam: [0.42, 0.66, 2.92, 21, 0.6, 3.9, 6.65],
  meow: [0.2, 0.68, 4.15, 14, 0.42, 4.25, 2.2],
};
export const specials = new Set([
  'loud',
  'honk',
  'nova',
  'blitz',
  'stun',
  'leap',
  'counter',
  'pop',
  'rush',
  'slam',
  'meow',
]);
export const moveData = attacks;
const activeTime = { rush: 0.22, blitz: 0.4, meow: 0.3 };
const loaf = (p) => p.guard && p.pet.id === 'micky';
function player(id, side) {
  return {
    id,
    pet: pets[id],
    side,
    x: side === 0 ? -1.52 : 1.52,
    dir: side === 0 ? 1 : -1,
    y: 0,
    vy: 0,
    vx: 0,
    walk: 0,
    hp: 100,
    meter: 100,
    stun: 0,
    flash: 0,
    guard: false,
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
    buffer: 0,
    brain: 0.71,
    want: 0,
    def: 0,
    follow: 0,
    purr: 0,
    healAt: 0,
  };
}
export class Match {
  constructor(p1, p2, level, emit = () => {}) {
    this.players = [player(p1, 0), player(p2, 1)];
    this.level = level;
    this.emit = emit;
    this.time = 0;
    this.remaining = 60;
    this.winner = null;
    this.freeze = 0;
    this.shots = [];
    this.best = 0;
  }
  cmd(action, side = 0, down = false) {
    const p = this.players[side];
    if (this.winner !== null) return;
    if (action === 'left' || action === 'right') {
      const d = action === 'left' ? -1 : 1;
      if (p.lastDir === d && this.time - p.tap < 0.245 && !p.move && !p.stun && !p.dash) {
        p.vx = 6.9 * d;
        p.dash = 0.18;
        p.tap = -1;
        this.emit('dash', p);
      } else {
        p.lastDir = d;
        p.tap = this.time;
      }
      return;
    }
    if (action === 'up' || ['light', 'heavy', 'special'].includes(action)) {
      if (p.queue.length < 3)
        p.queue.push({ action, down, expires: this.time + 0.33 + 0.12 * p.queue.length });
    }
  }
  attack(p, action, down) {
    let m = p.move;
    const pet = p.pet;
    if (p.charge > 0 || p.stun > 0) return false;
    if (m) {
      // Cancel windows reward connections. A launcher can be jump-cancelled.
      if (!m.landed || m.age < m.start + 0.047) return false;
      if (m.name === 'upper' && action === 'up') {
      } else if (action === 'special' && !specials.has(m.name)) {
      } else if (m.name !== 'jab' && m.name !== 'cross' && m.name !== 'air') return false;
    }
    if (action === 'up') {
      if (p.y > 0.03 && !p.airHop) return true;
      if (p.y > 0.03) p.airHop = false;
      p.guard = false;
      p.vy = m?.name === 'upper' ? 6.63 : 6.26;
      p.move = null;
      this.emit('jump', p);
      return true;
    }
    let name;
    if (action === 'light') {
      name =
        p.y > 0.1
          ? 'air'
          : down
            ? 'sweep'
            : p.link > 0 && p.chain === 1
              ? 'cross'
              : p.link > 0 && p.chain === 2
                ? 'slap'
                : 'jab';
    } else if (action === 'heavy') {
      name = p.y > 0.1 ? 'dive' : down || (p.link > 0 && p.chain === 2) ? 'upper' : 'heavy';
    } else if (pet.kind === 'nova' && !down) {
      if (p.meter < 20) {
        this.emit('empty', p);
        return true;
      }
      p.guard = false;
      p.move = null;
      p.charge = 0.001;
      this.emit('listen', p);
      return true;
    } else {
      if (p.meter < 99.99) {
        this.emit('empty', p);
        return true;
      }
      name = pet.kind;
    }
    this.start(p, name);
    return true;
  }
  start(p, name) {
    const [start, dur] = attacks[name];
    p.guard = false;
    p.charge = 0;
    p.move = { name, start, dur, age: 0, landed: false, n: 0, boost: false };
    if (specials.has(name)) {
      p.meter = Math.max(0, p.meter - (name === 'honk' ? 20 : name === 'loud' ? 50 : 100));
      if (name === 'leap' || name === 'slam') {
        p.vy = name === 'leap' ? 4.5 : 5.41;
      }
      this.emit('special', p, name);
    } else {
      this.emit('swipe', p, name);
      if (name === 'dive') p.vy = -4;
    }
    if (['jab', 'cross', 'heavy', 'upper', 'slap', 'dive', 'air'].includes(name))
      p.vx = p.dir * (name === 'heavy' ? 2.25 : 1.64);
  }
  hit(p, b, m) {
    const name = m.name,
      [, , range, pow, stun, push, lift] = attacks[name];
    const dist = (b.x - p.x) * p.dir;
    if (
      !m.shot &&
      (dist > range ||
        dist < -0.25 ||
        Math.abs(p.y - b.y) >
          (name === 'upper' || name === 'leap'
            ? 1.98
            : name === 'sweep' || name === 'slam'
              ? 0.63
              : 1.18))
    )
      return false;
    if (b.dash > 0.092) return false;
    if (b.move?.name === 'counter' && b.move.age < b.move.start) {
      b.move.boost = true;
      b.move.age = 0.273;
      b.meter = Math.min(100, b.meter + 14);
      this.emit('parry', b);
      b.parry = 0.28;
      return true;
    }
    if (b.guard) {
      const just = b.guardTime < 0.142 && b.guardCD <= 0;
      b.guardCD = 0.48;
      b.vx = loaf(b) ? 0 : p.dir * (just ? 0.16 : 1.55);
      if (just) {
        b.parry = 0.32;
        b.meter = b.pet.kind === 'nova' ? 100 : Math.min(100, b.meter + 42);
        if (!m.shot) {
          p.stun = 0.38;
          p.move = null;
          p.vx = -p.dir * 2;
        }
      } else b.meter = Math.min(100, b.meter + 7);
      if (!just && !loaf(b) && specials.has(name)) b.hp = Math.max(1, b.hp - 2);
      this.freeze = just ? 0.072 : 0.037;
      this.emit(just ? 'parry' : 'block', b);
      return true;
    }
    const armor = b.move?.name === 'rush' && b.move.age < 0.34;
    if (!armor) {
      b.move = null;
      b.charge = 0;
      b.guard = false;
      b.dash = 0;
    }
    const continuing = b.hitAgo < 0.67 && p.combo > 0;
    p.combo = continuing ? p.combo + 1 : 1;
    const damage = Math.max(
      2,
      Math.round(
        (pow + (m.boost ? 4 : 0)) *
          p.pet.power *
          Math.pow(0.91, Math.min(p.combo - 1, 6)) *
          (armor ? 0.8 : 1),
      ),
    );
    p.damage = damage + (continuing ? p.damage : 0);
    p.comboTime = 1.03;
    if (!p.side) this.best = Math.max(p.combo, this.best);
    b.hp = Math.max(0, b.hp - damage);
    b.hitAgo = 0;
    b.flash = 0.15;
    b.meter = Math.min(100, b.meter + damage * 0.51);
    if (!specials.has(name)) p.meter = Math.min(100, p.meter + damage * 1.36);
    p.chain = name === 'jab' ? 1 : name === 'cross' ? 2 : 0;
    p.link = 0.49;
    // Micky earns eight quarter-second pulses only on a clean connection.
    if (name === 'meow') {
      p.purr = 8;
      p.healAt = this.time + 0.25;
    }
    if (!armor) {
      b.stun = stun;
      b.vx = p.dir * push * (1 + (100 - b.hp) * 0.008);
      b.vy = lift ? lift : b.y > 0.1 ? 1.4 : 0;
      if (m.n === 2 && ['blitz', 'pop'].includes(name)) {
        b.vx = p.dir * 5.2;
        b.vy = 3.99;
      }
      if (p.combo >= 7) {
        b.vx = p.dir * 8.65;
        b.vy = 4.41;
      }
    }
    // A projectile in flight can connect while its owner is still stunned.
    m.landed = true;
    this.freeze = pow >= 12 ? 0.082 : 0.043;
    this.emit('hit', b, { name, damage, power: pow, by: p });
    return true;
  }
  cpu(a, b, dt) {
    const lv = this.level;
    const dist = Math.abs(b.x - a.x);
    a.brain -= dt;
    a.def -= dt;
    if (a.brain <= 0 && !a.move && a.stun <= 0 && !a.charge) {
      a.brain = 0.19 + r() * 0.26 + (2 - lv) * 0.119;
      a.want = 0;
      let chance = r();
      if ((b.move || b.charge || this.shots.length) && r() < 0.13 + 0.2 * lv && a.y < 0.04) {
        a.def = 0.22 + r() * 0.35;
      } else if (chance < 0.16 - 0.052 * lv) {
        a.want = -a.dir;
      } else if (
        a.meter >= 100 &&
        dist < (a.pet.kind === 'counter' ? 2.12 : 3.6) &&
        r() < 0.29 + 0.12 * lv
      ) {
        this.cmd('special', 1, true);
      } else if (dist > 1.57) {
        a.want = a.dir;
        if (b.y > 0.3 || r() < 0.068 * (lv + 1)) this.cmd('up', 1);
      } else {
        this.cmd(r() < 0.45 ? 'heavy' : 'light', 1, r() < 0.19);
        a.follow = r() < 0.17 + lv * 0.27 ? 2 : 0;
      }
    }
    if (
      a.move?.landed &&
      a.follow > 0 &&
      a.move.age > 0.14 &&
      !a.queue.length &&
      ['jab', 'cross'].includes(a.move.name)
    ) {
      this.cmd(a.follow === 2 ? 'light' : 'heavy', 1);
      a.follow--;
    }
    if (Math.abs(a.x) > 3.35 && a.want * a.x > 0) a.want = 0;
    return { axis: a.want, down: a.def > 0, special: false };
  }
  updatePlayer(p, b, i, dt) {
    for (const k of ['stun', 'dash', 'flash', 'parry', 'link', 'comboTime', 'guardCD'])
      p[k] = Math.max(0, p[k] - dt);
    p.meter = Math.min(100, p.meter + dt * 4);
    p.hitAgo += dt;
    if (p.purr > 0 && this.time + 1e-8 >= p.healAt) {
      p.purr--;
      p.healAt += 0.25;
      if (p.hp > 0 && p.hp < 100) {
        p.hp++;
        this.emit('heal', p, 1);
      }
    }
    if (!p.comboTime) p.combo = 0;
    if (!p.move && !p.stun && Math.abs(b.x - p.x) > 0.08) p.dir = Math.sign(b.x - p.x);
    if (p.charge) {
      p.charge += dt;
      if (!i.special || p.charge >= 0.47)
        this.start(p, p.charge >= 0.31 && p.meter >= 50 ? 'loud' : 'honk');
    }
    while (p.queue.length && p.queue[0].expires < this.time) p.queue.shift();
    const q = p.queue[0];
    if (q && this.attack(p, q.action, q.down)) p.queue.shift();
    const m = p.move;
    p.guard = !!(i.down && !p.stun && !m && p.y <= 0.01 && !p.charge && !p.dash);
    if (loaf(p)) p.vx = 0;
    p.guardTime = p.guard ? p.guardTime + dt : 0;
    p.walk =
      p.stun || p.guard || p.charge || p.dash
        ? 0
        : i.axis * p.pet.speed * (m?.name === 'air' ? 0.9 : m ? 0.24 : 1);
    if (m) {
      m.age += dt;
      const n = m.name;
      const close = Math.abs(b.x - p.x) < 1.08;
      if (['blitz', 'rush', 'leap', 'slam'].includes(n) && m.age < m.start + 0.13)
        p.vx = close ? 0 : p.dir * { blitz: 10, rush: 9.1, leap: 7, slam: 4.7 }[n];
      if (m.age >= m.start + m.n * 0.133 && m.n < (['blitz', 'pop'].includes(n) ? 3 : 1)) {
        if (n === 'pop') {
          this.shots.push({
            p,
            dir: p.dir,
            x: p.x + p.dir * 0.55,
            y: p.y + 1.17,
            age: 0,
            m: { ...m, shot: true },
          });
          m.n++;
          this.emit('pop', p);
        } else if (m.age < m.start + (activeTime[n] ?? 0.112) && this.hit(p, b, m)) m.n++;
      }
      if (m.age >= m.dur) p.move = null;
    }
    p.x = clamp(p.x + (p.walk + p.vx) * dt, -3.68, 3.68);
    if (!p.dash) p.vx *= Math.exp(-(p.y > 0.01 ? 3.3 : 7) * dt);
    const was = p.y;
    p.vy -= 19.6 * dt;
    p.y += p.vy * dt;
    if (p.y < 0) {
      p.y = 0;
      p.vy = 0;
      p.airHop = true;
      if (was > 0) this.emit('land', p);
    }
  }
  step(input, dt = STEP) {
    if (this.winner !== null) return;
    if (this.freeze > 0) {
      this.freeze -= dt;
      return;
    }
    this.time += dt;
    this.remaining = Math.max(0, 60 - this.time);
    const [p, b] = this.players;
    const ai = this.cpu(b, p, dt);
    this.updatePlayer(p, b, input, dt);
    this.updatePlayer(b, p, ai, dt);
    const dx = b.x - p.x,
      ad = Math.abs(dx);
    if ((ad < 1.026 && Math.abs(b.y - p.y) < 0.87) || ad > 5.09) {
      const adjust = Math.sign(dx || p.dir) * ((ad < 1.026 ? 1.026 : 5.09) - ad);
      // A planted loaf stays put. The other fighter absorbs the separation.
      const share = loaf(p) ? 0 : loaf(b) ? 1 : 0.5;
      p.x = clamp(p.x - adjust * share, -3.68, 3.68);
      b.x = clamp(b.x + adjust * (1 - share), -3.68, 3.68);
    }
    this.shots = this.shots.filter((s) => {
      s.x += s.dir * 6.55 * dt;
      s.age += dt;
      const other = s.p === p ? b : p;
      return (
        s.age < 0.96 &&
        Math.abs(s.x) < 4.3 &&
        !(
          Math.abs(s.x - other.x) < 0.55 &&
          Math.abs(s.y - other.y - 1) < 0.81 &&
          this.hit(s.p, other, s.m)
        )
      );
    });
    if (p.hp === 0 || b.hp === 0 || this.remaining <= 0) {
      if (p.hp === b.hp) {
        p.hp = b.hp = 1;
        p.purr = b.purr = 0;
        this.time = 52;
        this.remaining = 8;
        this.emit('overtime', p);
      } else {
        this.winner = p.hp > b.hp ? 0 : 1;
        this.emit('finish', this.players[this.winner]);
      }
    }
  }
}
