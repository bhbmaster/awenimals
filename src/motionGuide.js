import { arsenal } from './arsenal.js';
import { arts } from './arts.js';
import { motions, motionWindows } from './motions.js';
import { pets } from './pets.js';

const ms = (seconds) => Math.round(seconds * 1000) + ' ms';

// Derive the advice from the same properties that decide hits in combat.
// Prioritize what the player can do with a move over its visual effect.
function tip(art) {
  if (art.counter) return 'Time it to catch an incoming hit.';
  if (art.shot) {
    if (art.low) return 'Fire low when they crouch.';
    if (art.stats[5] < 0) return 'Reel them in from a distance.';
    if (art.high) return 'Fire high when they stand up.';
    if (art.hits > 1) return `Fire a volley of ${art.hits} shots.`;
    if (art.pattern === 'bounce') return 'Bounce a shot along the floor.';
    if (art.pattern === 'wave') return 'Follow the wave as it travels.';
    return 'Fire from outside their reach.';
  }
  if (art.retreat) return 'Step back, then strike.';
  if (art.duck && art.low) return 'Slip under a jab and strike low.';
  if (art.duck) return 'Duck under a high attack.';
  if (art.armor) return 'Trade hits during the windup.';
  if ((art.endLift ?? art.stats[6]) >= 5.85)
    return art.hits > 1 ? 'Jump after the final hit.' : 'Jump to chase the launch.';
  if (art.tall) return 'Catch a jumping rival.';
  if (art.low) return 'Catch them crouching.';
  if (art.high) return 'Strike as they stand up.';
  if (art.stats[5] < 0) return 'Pull them in for a follow-up.';
  if (art.hits > 1) return `Stay close for all ${art.hits} hits.`;
  if (art.hop && art.drive) return 'Hop forward to close the gap.';
  if (art.drive) return 'Rush in to close the gap.';
  if ((art.endPush ?? art.stats[5]) >= 4) return 'Push them back to make space.';
  return 'Use at close range.';
}

export function motionGuide(id, keys, keyCap, bolt, facing = 1) {
  const [horizontal, jump, down, , , light, heavy, skill, special, , range] = keys;
  const buttons = { light, heavy, skill, special, range };
  const right = facing >= 0;
  const side = { D: 'down', F: right ? 'right' : 'left', B: right ? 'left' : 'right' };
  const letters = horizontal === 'A D' ? { left: 'A', right: 'D', down } : {};
  function direction(step) {
    const dir = side[step];
    const key = letters[dir] ?? '';
    return `<kbd class="motion-dir ${dir}" aria-label="${dir} ${key}">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 8h13M8 2l6 6-6 6"/></svg>${key}</kbd>`;
  }
  const rows = motions.map(({ dirs, slot, button, move, label }) => {
    const arrows = [...dirs].map(direction).join('');
    const art = slot && arts[id][slot];
    const name = art ? art.label : move === 'upper' ? arsenal[id].upper : label;
    const detail = art
      ? `<p>${ms(art.stats[0])} startup · ${tip(art)}</p>`
      : '<small>All fighters</small>';
    return `<div>
      <div><strong>${name}<span>${bolt}${art?.cost || 'Free'}</span></strong>${detail}</div>
      <div class="chord">${arrows}<i>›</i>${keyCap(buttons[button])}</div>
    </div>`;
  });
  return `<div class="guide-tip motion-intro"><b>Facing ${right ? 'right' : 'left'}</b>
      Tap directions in order, then attack. All pets share the inputs. Each has eight unique moves. Swap left and right when ${pets[id].name} turns.</div>
    <div class="routes motion-list">${rows.join('')}</div>
    <div class="guide-tip"><b>Timing</b> Up to ${ms(motionWindows.step)} between directions,
      ${ms(motionWindows.attack)} to press attack and ${ms(motionWindows.total)} for the whole sequence.
      <b>Air chase</b> Land ${arsenal[id].upper}, jump forward ${keyCap(jump)},
      then tap ${keyCap(light)} and ${keyCap(heavy)}.</div>`;
}
