// Only forward beams and sound waves collide. Ground ripples, physical
// strikes and traveling projectiles retain their own collision rules.
export const CLASH_MOVES = new Set([
  'beam', 'lasers', 'nova', 'loud', 'echo', 'stun', 'question',
  'meow', 'roar', 'woof', 'dance', 'drum',
]);
export const CLASH_WINDOW = 0.16;

export function resolveClash(match, dt, attacks) {
  const [a, b] = match.players;
  if (!a.move || !b.move || a.move.n || b.move.n) return false;
  if (!CLASH_MOVES.has(a.move.name) || !CLASH_MOVES.has(b.move.name)) return false;

  // Compare releases, not button presses. Reserve the first contact for
  // both casts before the usual earlier-hit or random tie resolution.
  const first = a.move.start - a.move.age;
  const second = b.move.start - b.move.age;
  const due = Math.min(first, second);
  if (due < 0 || due > dt + 1e-9 || Math.abs(first - second) > CLASH_WINDOW + 1e-9) return false;

  const left = a.x < b.x ? a : b;
  const right = left === a ? b : a;
  if (left.x === right.x || left.dir !== 1 || right.dir !== -1 || Math.abs(a.y - b.y) > 0.55) return false;
  const leftMove = left.move.name;
  const rightMove = right.move.name;
  // A shorter wave may meet the beam away from the center of the arena.
  const from = Math.max(left.x, right.x - attacks[rightMove][2]);
  const to = Math.min(right.x, left.x + attacks[leftMove][2]);
  if (from > to) return false;
  const x = Math.max(from, Math.min(to, (left.x + right.x) / 2));
  const y = (left.y + right.y) / 2 + 1;

  // Both casts already paid their cost. Cancel all remaining pulses without
  // awarding a hit, a parry, or any associated meter or passive benefits.
  for (const p of match.players) {
    if (['beam', 'lasers', 'nova'].includes(p.move.name)) match.emit('interrupt', p);
    p.move = null;
    p.route = null;
    p.walk = 0;
    p.vx = -p.dir * 4.6;
    p.stun = 0.25;
  }
  match.freeze = 0.12;
  match.emit('clash', left, { left, right, leftMove, rightMove, x, y, duration: 0.48 });
  return true;
}
