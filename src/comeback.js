import { toHP } from './health.js';

export const RALLY_HOLD = 0.25;
export const RALLY_HEAL = toHP(18);
export const RALLY_SECONDS = 4;
export const RALLY_POWER = 1.15;

// Second Wind is a rescue for a trailing fighter, never a bonus in a close finish.
export function canRally(p, rival) {
  // Scale both the health cutoff and required deficit with the round's HP.
  const quarter = p.maxHp / 4;
  return !p.rallyUsed && p.hp > 0 && p.hp <= quarter && rival.hp - p.hp >= quarter;
}

// Advance on combat ticks only. A blocked or released input loses its progress,
// but once activated the aura stays up while attacking, jumping or taking a hit.
export function updateRally(p, rival, input, dt, emit) {
  if (p.rallyTime > 0) {
    p.rallyTime -= dt;
    if (p.rallyTime <= 1e-8) p.rallyTime = 0;
  }
  // input.guard is the player's request. p.guard confirms the fighter can
  // actually block, so a held button cannot charge during hit stun.
  if (!input.guard || !input.modifier || !p.guard || !canRally(p, rival)) {
    p.rallyCharge = 0;
    return;
  }
  p.rallyCharge += dt;
  if (p.rallyCharge + 1e-8 < RALLY_HOLD) return;

  p.rallyCharge = 0;
  // Only the damage boost expires. The heal happens once and the spent
  // flag stays set for the rest of this round.
  p.rallyUsed = true;
  p.rallyTime = RALLY_SECONDS;
  const amount = Math.min(RALLY_HEAL, p.maxHp - p.hp);
  p.hp += amount;
  emit('rally', p, amount);
}
