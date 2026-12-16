// Snacks run on match time, so pausing or freezing on a big hit also freezes
// the fall, the pickup window and any active power boost.
import { trait } from './traits.js';
import { toHP } from './health.js';

export const HEAL = toHP(12);
export const POWER = 1.25;
export const POWER_SECONDS = 6;
const lifetime = 8;
const landing = 0.32;

// Put food between separated fighters. At close range, leave it just behind
// one of them so it takes a step to collect and never starts inside a fighter.
function dropX(players, edge, random) {
  const left = Math.min(players[0].x, players[1].x);
  const right = Math.max(players[0].x, players[1].x);
  const gap = right - left;
  if (gap > 2) {
    // Reserve at least 0.8 arena units on either side of the drop zone.
    const spread = Math.min(2.7, gap - 1.6);
    return (left + right) / 2 + (random() - 0.5) * spread;
  }
  const offset = 0.86 + 0.34 * random();
  const dropLeft = right + offset > edge || (left - offset >= -edge && random() < 0.5);
  return dropLeft ? left - offset : right + offset;
}

export function canEat(p, food) {
  return p.hp > 0 && (food.kind === 'heal' ? p.hp < p.maxHp : !p.powerTime);
}

export function canBeg(p, food) {
  return p.pet.id === 'rumi' && Math.abs(food.x - p.x) <= 2.4 && canEat(p, food);
}

function beckon(players, food, dt) {
  // Sample both players before moving anything. Equal opposing pulls cancel.
  let pull = 0;
  for (const p of players) {
    if (!p.guard || p.guardTime + 1e-8 < 0.2 || !canBeg(p, food)) continue;
    trait('beg', p, players[1 - p.side]);
    const gap = p.x - food.x;
    pull += Math.sign(gap) * Math.min(Math.abs(gap), 3 * dt);
  }
  food.x += pull;
}

function collect(match, p) {
  const { kind, x, y } = match.food;
  let amount, duration = 0;
  if (kind === 'heal') {
    amount = Math.min(HEAL, p.maxHp - p.hp);
    p.hp += amount;
  } else {
    amount = p.powerBoost = POWER;
    duration = p.powerTime = POWER_SECONDS;
  }
  match.food = null;
  match.fightStats?.pickup(p.side);
  match.emit('pickup', p, { kind, x, y, amount, duration });
}

export function updateFood(match, dt, edge) {
  const { players, random } = match;
  if (!match.food) {
    if (match.time < match.foodAt) return;
    match.food = {
      kind: players.some((p) => p.hp < p.maxHp) && random() < 0.5 ? 'heal' : 'power',
      x: dropX(players, edge, random),
      y: 3.1,
      age: 0,
      life: lifetime,
    };
  }
  const food = match.food;
  food.age += dt;
  food.life = lifetime - food.age;
  // Compute the fall from elapsed seconds. Squaring age gives constant
  // acceleration from rest, then the lower bound holds the snack in place.
  food.y = Math.max(landing, 3.1 - 4.8 * food.age ** 2);
  if (food.life <= 0) match.food = null;
  else {
    beckon(players, food, dt);
    // Both fighters get a chance on the same frame, including a midair catch.
    let eater, best = Infinity;
    for (const p of players) {
      const dx = food.x - p.x;
      const height = p.pet.size * (p.duck ? 0.82 : 1.45);
      const dy = food.y - p.y;
      if (!canEat(p, food) || Math.abs(dx) > 0.52 || dy < -0.1 || dy > height) continue;
      // Rank overlapping catches by distance to each fighter's center.
      // Squared distances preserve the ordering and avoid a square root.
      const distance = dx * dx + (dy - height / 2) ** 2;
      const tied = Math.abs(distance - best) < 1e-8;
      if (tied ? random() < 0.5 : distance < best) {
        best = distance;
        eater = p;
      }
    }
    if (eater) collect(match, eater);
  }
  // Start the next delay when this snack disappears, whether eaten or expired.
  if (!match.food) match.foodAt = match.time + 7 + 5 * random();
}
