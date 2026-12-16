// One seat in one round. Ratios belong in the report. Adding the raw counts
// across fights first gives a long round its proper weight in accuracy and APM.
export function emptyFight() {
  return {
    attacks: 0, hits: 0, blocked: 0, misses: 0, specials: 0, moves: {},
    damage: 0, taken: 0, bestCombo: 0, bestDamage: 0, knockouts: 0,
    blocks: 0, parries: 0, reflects: 0, pickups: 0, actions: 0, seconds: 0,
  };
}

// Opt in once on a new Match. A training reset replaces the fighters and clock
// in-place. Keeping the observer on the match preserves the whole session while
// match.playing lets demos run the real simulation without earning records.
export function trackFight(match) {
  match.fightStats ??= createObserver(match);
  return match.fightStats.sides;
}

function createObserver(match) {
  const sides = [emptyFight(), emptyFight()];
  const comboHP = [0, 0];
  // Each attack object identifies one attempt. A shot keeps its source alive
  // after recovery, but old moves can be reclaimed even in unlimited practice.
  const attempts = new WeakMap();
  // A guard can be buffered in the air. Count it once on acceptance,
  // even when a held button spans a landing or guard stun. New training
  // fighters get fresh input state without clearing the session totals.
  const guarding = new WeakSet();
  return {
    sides,
    tick(dt) {
      if (match.playing) return;
      sides[0].seconds += dt;
      sides[1].seconds += dt;
    },
    action(side) {
      if (!match.playing) sides[side].actions++;
    },
    guard(p, held, accepted) {
      if (!held) guarding.delete(p);
      else if (accepted && !match.playing && !guarding.has(p)) {
        guarding.add(p);
        sides[p.side].actions++;
      }
    },
    pickup(side) {
      if (!match.playing) sides[side].pickups++;
    },
    knockout(side) {
      if (!match.playing) sides[side].knockouts++;
    },
    start(p, special) {
      if (match.playing) return;
      const seat = sides[p.side];
      const { name } = p.move;
      seat.actions++;
      seat.attacks++;
      if (special) seat.specials++;
      seat.moves[name] = (seat.moves[name] ?? 0) + 1;
      // Charge each attempt as a miss until contact. Cancels, evades and
      // unfinished attacks then need no special case at the end of the round.
      seat.misses++;
      attempts.set(p.move, { result: 'misses', blocked: false });
    },
    contact(p, move, kind, hp = 0) {
      if (match.playing) return;
      const seat = sides[p.side];
      const rival = sides[1 - p.side];
      seat.damage += hp;
      rival.taken += hp;
      // A reflected shot loses its source. Its new owner earns damage and
      // combo credit, but returning a toy isn't a second attack input.
      const attempt = attempts.get(move.source ?? move);
      const clean = kind === 'hit';
      if (attempt && (attempt.result === 'misses' || (clean && attempt.result === 'blocked'))) {
        // One clean pulse upgrades even a partially blocked volley to a hit.
        seat[attempt.result]--;
        attempt.result = clean ? 'hits' : 'blocked';
        seat[attempt.result]++;
      }
      if (clean) {
        comboHP[p.side] = hp + (p.combo > 1 ? comboHP[p.side] : 0);
        seat.bestCombo = Math.max(seat.bestCombo, p.combo);
        seat.bestDamage = Math.max(seat.bestDamage, comboHP[p.side]);
      } else if (kind === 'block') {
        // Holding guard across all four beam pulses is one successful block.
        if (!attempt?.blocked) rival.blocks++;
        if (attempt) attempt.blocked = true;
      } else {
        rival.parries++;
        if (kind === 'fetch') rival.reflects++;
      }
    },
  };
}
