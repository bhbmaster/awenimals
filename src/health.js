// The moves and meter economy are balanced around 225 points of power.
// Resolve armor, boosts and combo scaling in those units, then translate
// the result once into whole HP for the fighter, HUD and damage events.
export const MAX_HP = 1000;
export const toHP = power => Math.round(power * MAX_HP / 225);
export const CHIP_DAMAGE = toHP(2);
export const HUG_HEAL = toHP(6);
export const PURR_PULSES = 8;
export const PURR_HEAL = toHP(PURR_PULSES);
