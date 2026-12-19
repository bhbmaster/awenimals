import { FETCH_DAMAGE, FETCH_SPEED, MAX_HP, PARRY_WINDOW, ROUND_SECONDS } from './combat.js';
import { RALLY_HEAL, RALLY_HOLD, RALLY_POWER, RALLY_SECONDS } from './comeback.js';
import { HEAL, POWER, POWER_SECONDS } from './food.js';
import { CHIP_DAMAGE } from './health.js';
import { kinds, modeNames } from './modes.js';
import { modeIcon } from './setup.js';
import { layouts } from './inputs.js';
import { trainingShortcuts } from './training-ui.js';
import { arsenal, beam } from './arsenal.js';
import { CLASH_MOVES, CLASH_WINDOW } from './clashes.js';
import { elementFor, moves } from './moves.js';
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
const parryMs = Math.round(PARRY_WINDOW * 1000);

export function secondWind(keys) {
  const input = keys === layouts.touch ? 'the <b>Second Wind</b> button'
    : `<kbd>${keys[3]}</kbd> + <kbd>${keys[4]}</kbd>`;
  return `At ${Math.floor(MAX_HP / 4)} HP or less and at least ${Math.ceil(MAX_HP / 4)} HP behind, hold ${input} on the ground for ${RALLY_HOLD}s. Heal ${RALLY_HEAL} HP and deal +${boost(RALLY_POWER)}% damage for ${RALLY_SECONDS}s. Once per round. Only the stronger boost applies.`;
}

function clashTip(id) {
  const pet = pets[id];
  const attacks = [
    ...Object.values(moves[id]),
    pet.id === 'winstony' ? { name: 'loud', label: 'Honk (hold)' } : { name: pet.kind, label: pet.move },
  ];
  if (pet.id === 'micky') attacks.push(beam);
  const labels = attacks.filter(m => CLASH_MOVES.has(m.name)).map(m => m.label);
  return labels.length
    ? `<b>${pet.name}</b> · ${labels.join(' · ')}`
    : `${pet.name} has no clash moves. Try Micky’s ${beam.label} against Rumi’s Laser Eyes.`;
}

// Charging keeps the perfect guard window, but loses the usual held block.
// Show the current seat’s buttons in both match and training Help.
function beamGuide(enhance, range, guard, mode) {
  const tip = mode === 'training'
    ? `Choose <b>Beam guard</b>. After 3, 2, 1, tap <kbd>${guard}</kbd> to parry the dummy’s jab and land all ${beam.hits} pulses.`
    : 'Facing Micky? Jump over the beam, block, parry or clash.';
  return `<section><strong>${beam.label}</strong>
      <p>On the ground with ${beam.cost} meter, press <kbd>${enhance}</kbd> + <kbd>${range}</kbd>. Hits during the chant cost HP. Only the first weakens this beam. Micky still fires up to ${beam.hits} pulses${mode === 'training' ? '' : ' unless he’s knocked out or the beams clash'}.</p>
      <p>You get one attempt per chant. Tap <kbd>${guard}</kbd> in the last ${parryMs} ms before impact. A <b>perfect guard</b> deflects a strike or returns a shot with <b>Play Fetch</b>. The beam keeps its current power. Holding Guard early won’t block a hit.</p>
      <p>${tip}</p></section>`;
}

function trainingGuide(id, keys) {
  const [demo, reset] = trainingShortcuts(keys);
  const button = (label, shortcut) => keys === layouts.touch
    ? `<b>${label}</b>` : `<b>${label}</b> <kbd>${shortcut}</kbd>`;
  const combo = pets[id].combo?.name ?? 'your combo';
  // The right stick changes drills. Clicking it resets the current one.
  const browse = keys === layouts.touch ? 'Tap the arrows'
    : keys === layouts.Xbox || keys === layouts.PlayStation ? 'Flick the right stick left or right'
    : 'Press <kbd>Q</kbd> or <kbd>E</kbd>';
  return `<section><strong>Training</strong>
      <p>Practice as ${pets[id].name} against a P2 dummy. Your meter stays full. There’s no clock, no knockout and no food.</p></section>
    <section><strong>Choose a drill</strong>
      <p>Start with <b>${combo}</b> or try other combos, individual moves and eight directional attacks. ${browse} to switch drills. Tap the title or open <b>Pause → Choose drill</b> for the list.</p>
      <p><b>Auto</b> advances when you land the full sequence. Switch to <b>Repeat</b> to stay on this drill.</p></section>
    <section><strong>Try it yourself</strong>
      <p>Choose ${button('Demo', demo)} to watch at half speed. Let it finish or choose <b>Stop</b> to practice the same drill.</p>
      <p><b>Landed</b> tracks each step. <b>Held</b> shows buttons down now and <b>Inputs</b> shows up to six recent actions. Use ${button('Reset', reset)} to bring both pets back together.</p>
      <p>Choose <b>Pause → Roster</b> to see your practice stats. Every drill you complete counts, even on Repeat. Demos don’t count.</p></section>`;
}

// The diamonds count rounds within one battle. The bottom tally survives
// a rematch or a new opponent and only appears in human-controlled battles.
const tallyTips = {
  solo: 'The bottom tally keeps your battle wins and losses through Rematch and Next rival.',
  local: 'The bottom tally keeps P1 and P2 battle wins through Rematch and Next arena.',
  tower: 'The bottom tally keeps your battle wins and losses across floors, including retries.',
};

export function basics(id, keys, mode) {
  const [, , down, guard, enhance, light, heavy, , special, , range] = keys;
  // Some kits share one strike across both buttons. Only list a second
  // attack when Down + Special actually selects a different move.
  const element = elementFor(id);
  const low = moves[id].lowSpecial;
  const separate = low && low !== element;
  const attacks = `<section><strong>Up close &amp; at range</strong>
      <p>Tap <kbd>${light}</kbd> three times. Uppercut with <kbd>${down}</kbd> + <kbd>${heavy}</kbd>. Step back and fire <b>${arsenal[id].range.label}</b> with <kbd>${range}</kbd> for ${arsenal[id].range.cost} meter.</p></section>
    <section><strong>Spend your meter</strong>
      <p>${mode === 'training' ? '' : 'Each segment holds 25. Land free attacks or block to refill faster. '}At 100, use <kbd>${enhance}</kbd> + <kbd>${special}</kbd> for <b>${moves[id].ultimate.label}</b>.</p></section>
    ${pets[id].id === 'micky' ? beamGuide(enhance, range, guard, mode) : ''}
    <section><strong>Elemental strike</strong>
      <p>On the ground, hold <kbd>${down}</kbd> and tap <kbd>${range}</kbd>${separate ? '' : ` or <kbd>${special}</kbd>`} for <b>${element.label}</b> (${element.cost} meter). ${element.hint}</p>
      ${separate ? `<p>Hold <kbd>${down}</kbd> and tap <kbd>${special}</kbd> for <b>${low.label}</b> (${low.cost} meter). ${low.hint}</p>` : ''}</section>`;
  if (mode === 'training') return `<div class="rulebook">${trainingGuide(id, keys)}${attacks}</div>`;
  return `<div class="rulebook">
    <div class="score-example" aria-label="Round start">
      <div><strong>${MAX_HP} HP</strong><small>Health</small><i class="example-hp"></i></div>
      <div><strong>100</strong><small>Meter</small><i class="example-meter"></i></div>
      <div><strong>${ROUND_SECONDS}s</strong><small>Clock</small></div>
    </div>
    <section><strong>First to two <i class="win-marks" aria-hidden="true"></i></strong>
      <p>Empty your rival’s health bar or lead when time runs out. A tie gives both pets 1 HP and 8 more seconds. Win two rounds to see the pets celebrate.</p>
      ${tallyTips[mode] ? `<p>${tallyTips[mode]}</p>` : ''}</section>
    ${attacks}
    <section><strong>Defense</strong>
      <p>Hold <kbd>${guard}</kbd> to block. A blocked special that costs meter can still chip away ${CHIP_DAMAGE} HP per hit, down to 1 HP. Guard just before impact to parry. Duck under high strikes, time a duck to evade a mid, or jump over a sweep.</p></section>
    <section><strong>Play Fetch</strong>
      <p>Tap <kbd>${guard}</kbd> just before a projectile hits. Guard in the last ${parryMs} ms to return it ${boost(FETCH_SPEED)}% faster with +${FETCH_DAMAGE} base damage. A second parry absorbs it.</p></section>
    <section><strong>Beam clashes</strong>
      <p>Time your beam or sound wave to fire within ${CLASH_WINDOW}s of your rival’s. When they meet head-on at the same height, both pets recoil without taking damage. Each move costs its usual meter. A CPU with a compatible attack may answer your windup.</p>
      <p>${clashTip(id)}</p></section>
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
  solo: 'Win a battle and Next rival starts in five seconds. Press any key or tap the screen to stop the countdown. Move right once for Rematch. After a loss, the game waits for you.',
  training: 'Practice combos and moves against a dummy with unlimited meter. Pick a drill and choose Demo to watch at half speed.',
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
    <section><strong>Share a matchup</strong>
      <p>Copy the address bar on the roster to share your picks. Copy it during play to open a fresh fight with the same pets and arena. Training follows the drill, Tournament follows the floor and Screensaver follows each new pair.</p></section>
    <section><strong>Stats</strong>
      <p>Return to the roster or choose <b>Climb again</b> to see your run. Only finished battles count. Single player and Tournament share career records. Local versus and Training stay separate. CPU vs CPU and Screensaver skip stats.</p>
      <p>On fighter select, tap <b>Stats</b>, press <kbd>Y</kbd> on the keyboard or click the right stick. To clear your records in this browser, choose <b>Reset all → Erase stats</b>.</p></section>
    <section><strong>Arenas &amp; weather</strong>
      <p>Scatter petals at Sakura Steps or kick up embers at <b>Volcano</b>. Each outdoor battle gets one forecast for all rounds. Rematches draw again unless your link sets the weather.</p>
      <p>Watch for funnel clouds at Spring and sandstorms in the Desert. Weather and scenery never affect the fight. Turn on Reduce Motion to skip lightning and thunder.</p></section>
    <section><strong>Graphics</strong>
      <p>On the roster or pause menu, tap <b>Graphics</b>, press <kbd>G</kbd> or click the left stick (LS / L3). Max gives you full lighting, Medium uses lighter shadows and Low skips cinematic effects.</p>
      <p>Turn on <b>Ray tracing</b> at any quality to see light bounce off visible surfaces. If play slows down, switch it off first.</p>
      <p>Turn on <b>Show FPS</b> to see frames per second at the top left. The first reading takes a second. During a fight, look just under the left health bar. Your browser remembers each graphics setting separately.</p></section>
    <section><strong>Celebrations</strong>
      <p>Choose <b>Mode → Celebration</b> before the battle. Shuffle avoids repeats. Pick Nuzzle for a slow blink and a nap, Chase for a victory lap, Jumps for two bounces or High five for a paw tap. Emmy uses her hind foot. Only Nuzzle ends in a cuddle.</p></section>
    <section><strong>Transitions</strong>
      <p>Next rival and tournament advances pick a random exit. Screensaver cycles through ten exits in order. First come the broom, tornado, food comet, fan, balloons, trampoline and squirrel chase.</p>
      <p><b>Dust</b> scatters both pets on the breeze. <b>Black Hole</b> stretches the whole arena into glowing ribbons. <b>Hole</b> shrinks the scene to a pinpoint against black.</p>
      <p>The clock waits for both pets to land. Rematch and Retry floor skip the transition.</p></section>
  </div>`;
}
