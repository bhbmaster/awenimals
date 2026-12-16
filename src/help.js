import { MAX_HP, ROUND_SECONDS } from './combat.js';
import { RALLY_HEAL, RALLY_HOLD, RALLY_POWER, RALLY_SECONDS } from './comeback.js';
import { HEAL, POWER, POWER_SECONDS } from './food.js';
import { kinds, modeNames } from './modes.js';
import { modeIcon } from './setup.js';
import { layouts } from './inputs.js';
import { arsenal } from './arsenal.js';
import { moves } from './moves.js';
import { pets } from './pets.js';

const apple = `<svg aria-hidden="true" viewBox="0 0 32 32">
  <path fill="#f25340" d="M16 9C6 4 1 11 4 20c3 9 6 11 12 8 6 3 9 1 12-8C31 11 26 4 16 9Z"/>
  <path fill="#94d365" d="M16 8q1-7 10-7-2 7-10 7"/>
  <path fill="none" stroke="#ffb6a9" stroke-width="2.4" stroke-linecap="round" d="M8 17q0-4 3-5"/>
</svg>`;
const fish = `<svg aria-hidden="true" viewBox="0 0 36 32">
  <path fill="#ffcf32" d="M2 6l9 7C18 3 29 6 35 16c-6 10-17 13-24 3l-9 7z"/>
  <path fill="#e08a25" d="M14 13l6 3-6 3M16 9l2-6 8 5M16 23l2 6 8-5"/>
  <circle cx="27" cy="14" r="2.2" fill="#18191b"/>
</svg>`;
const boost = power => Math.round((power - 1) * 100);

export function secondWind(keys) {
  const input = keys === layouts.touch ? 'the <b>Second Wind</b> button'
    : `<kbd>${keys[3]}</kbd> + <kbd>${keys[4]}</kbd>`;
  return `At ${Math.floor(MAX_HP / 4)} HP or less and at least ${Math.ceil(MAX_HP / 4)} HP behind, hold ${input} on the ground for ${RALLY_HOLD}s. Heal ${RALLY_HEAL} HP and deal +${boost(RALLY_POWER)}% damage for ${RALLY_SECONDS}s. Once per round. Only the stronger boost applies.`;
}

export function basics(id, keys) {
  const [, , down, guard, enhance, light, heavy, , special, , range] = keys;
  return `<div class="rulebook">
    <div class="score-example" aria-label="Round start">
      <div><strong>${MAX_HP} HP</strong><small>Health</small><i class="example-hp"></i></div>
      <div><strong>100</strong><small>Meter</small><i class="example-meter"></i></div>
      <div><strong>${ROUND_SECONDS}s</strong><small>Clock</small></div>
    </div>
    <section><strong>First to two <i class="win-marks" aria-hidden="true"></i></strong>
      <p>Empty your rival’s health bar or lead when time runs out. A tie gives both pets 1 HP and 8 more seconds. Win two rounds for ${pets[id].name}’s cuddle finisher.</p></section>
    <section><strong>Up close &amp; at range</strong>
      <p>Tap <kbd>${light}</kbd> three times. Uppercut with <kbd>${down}</kbd> + <kbd>${heavy}</kbd>. Step back and fire <b>${arsenal[id].range.label}</b> with <kbd>${range}</kbd> for ${arsenal[id].range.cost} meter.</p></section>
    <section><strong>Spend your meter</strong>
      <p>Each segment holds 25. Land free attacks or block to refill faster. At 100, use <kbd>${enhance}</kbd> + <kbd>${special}</kbd> for <b>${moves[id].ultimate.label}</b>.</p></section>
    <section><strong>Defense</strong>
      <p>Hold <kbd>${guard}</kbd> to block. Guard just before impact to parry. Duck under high strikes, time a duck to evade a mid, or jump over a sweep.</p></section>
    <section><strong>Food drops</strong>
      <p>Grab a snack on the ground or in the air. Drops stop in overtime.</p>
      <div class="snack-key">
        <div>${apple}<p><b>Apple</b>Heals up to ${HEAL} HP</p></div>
        <div>${fish}<p><b>Golden fish</b>+${boost(POWER)}% damage for ${POWER_SECONDS}s</p></div>
      </div></section>
    <section><strong>Second Wind</strong><p>${secondWind(keys)}</p></section>
  </div>`;
}

const modeTips = {
  solo: 'Take on the CPU at Easy, Normal or Hard. Next rival keeps your pet and changes the opponent and arena.',
  local: 'Play a friend on one screen. Share a keyboard, pair two controllers or use one of each.',
  watch: 'Watch two CPUs fight. The next match starts after five seconds. Move over the result buttons or press an arrow to stop the countdown.',
  tower: 'Climb six floors to face Micky at Spring. Lose a battle and you can retry that floor without losing progress.',
  saver: 'Choose the opening pair and arena. The game rotates through every pet and stage. Use Pause → Next matchup to skip ahead or Roster to stop.',
};

export function modeGuide(current) {
  return `<div class="rulebook">
    <div class="guide-tip motion-intro">On fighter select, open <b>Mode</b> to pick a game and assign each player’s device. Choose <b>Apply</b> to save.</div>
    ${kinds.map(mode => `<section class="mode-rule">
      ${modeIcon(mode)}<div><strong>${modeNames[mode]}</strong>${mode === current ? '<small>Selected</small>' : ''}
        <p>${modeTips[mode]}</p></div></section>`).join('')}
    <section><strong>Transitions</strong>
      <p>Next rival and tournament advances pick a random exit. Screensaver cycles through all seven in order. Watch for the broom, tornado, food comet, fan, balloons, trampoline and squirrel chase.</p>
      <p>The clock waits for both pets to land. Rematch and Retry floor skip the transition.</p></section>
  </div>`;
}
