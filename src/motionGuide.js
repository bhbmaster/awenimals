import { arsenal, beam } from './arsenal.js';
import { moveCost } from './combat.js';
import { motions } from './motions.js';
import { moves } from './moves.js';
import { pets } from './pets.js';

// Resolve the same action as Match, including the two different full-meter moves on Micky.
function commands(id) {
  const pet = pets[id];
  const { tech, ultimate } = moves[id];
  const { upper, range } = arsenal[id];
  const signature =
    pet.kind === 'nova' ? { name: 'honk', label: 'Whisper Honk' } : { name: pet.kind, label: pet.move };
  const attacks = {
    upper: { name: 'upper', label: upper },
    range,
    tech,
    signature,
    ultimate,
    charged: pet.id === 'micky' ? beam : ultimate,
  };
  const rows = [];
  for (const { move, dirs, label, button } of motions) {
    const attack = attacks[move] ?? { name: move, label };
    const same = rows.find((row) => row.name === attack.name && row.dirs === dirs);
    // Most fighters can finish the same motion with either Special or Range.
    if (same) same.buttons.push(button);
    else rows.push({ name: attack.name, label: attack.label, dirs, buttons: [button] });
  }
  return rows;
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
  const rows = commands(id).map(({ label, name, dirs, buttons: finish }) => {
    const arrows = [...dirs].map(direction).join('');
    const attacks = finish.map((action) => keyCap(buttons[action])).join(' or ');
    return `<div>
      <strong>${label}<span>${bolt}${moveCost(name) || 'Free'}</span></strong>
      <div class="chord">${arrows}<i>›</i>${attacks}</div>
    </div>`;
  });
  return `<div class="guide-tip motion-intro"><b>Facing ${right ? 'right' : 'left'}</b>
      Tap quickly in order. Swap left and right after a turn.</div>
    <div class="routes motion-list">${rows.join('')}</div>
    <div class="guide-tip"><b>Air chase</b> Land ${arsenal[id].upper}, jump forward ${keyCap(jump)},
      then tap ${keyCap(light)} and ${keyCap(heavy)}.</div>`;
}
