import { arsenal, beam } from './arsenal.js';
import { arts } from './arts.js';
import { motions } from './motions.js';
import { elementFor, moves } from './moves.js';
import { pets } from './pets.js';

// Lesson IDs belong to share links. Move labels can change without breaking
// links, and the same logical buttons work on keyboards, pads and touch.
export function lessonsFor(id) {
  const pet = pets[id], style = arsenal[id], kit = moves[id];
  const lessons = [];
  const combo = (id, name, ...keys) => lessons.push({ id, name, keys, group: 'Combo' });
  combo('signature', pet.combo.name, ...pet.combo.keys);
  combo('launch', 'Uppercut chase', 'upper', 'up', 'light', 'heavy');
  combo('double-shot', 'Double tap & shoot', 'light', 'light', 'range');
  combo('finish', 'Skill into ultimate', 'skill', 'ultimate');
  combo('three', 'Three hits', 'light', 'light', 'light');
  combo('chase', 'Air chase', 'light', 'light', 'heavy', 'up', 'light', 'heavy');
  combo('flurry', 'Flurry', 'flurry', 'heavy');
  combo('launcher', 'Armored launcher', 'breaker', 'up', 'light', 'heavy');

  const move = (id, name, ...keys) => lessons.push({ id, name, keys, group: 'Move' });
  move('upper', style.upper, 'upper');
  move('sweep', 'Sweep', 'sweep');
  move('air', style.air, 'up', 'light');
  move('dive', style.dive, 'up', 'heavy');
  move('skill', kit.skill.label, 'skill');
  if (pet.id === 'winstony') {
    move('whisper', 'Whisper Honk', 'special');
    move('honk', 'Honk', 'loud');
  } else move('special', pet.move, 'special');
  move('range', style.range.label, 'range');
  if (pet.id === 'micky') {
    move('beam', beam.label, 'powerRange');
    lessons.push({
      id: 'beam-guard', name: 'Beam guard', group: 'Move', keys: ['powerRange', 'guard'], optional: true,
    });
  }
  if (kit.lowSkill) move('low-skill', kit.lowSkill.label, 'lowSkill');
  // Bender, Pesto and Honey Badger already had elemental attacks linked
  // from the old crouching-special drills. Give each move one progress mark.
  const element = elementFor(id);
  const legacy = kit.lowSpecial === element;
  if (kit.lowSpecial && !legacy) move('low-special', kit.lowSpecial.label, 'lowSpecial');
  lessons.push({
    id: 'element', name: element.label, keys: ['element'], group: 'Move',
    ...(legacy && { aliases: ['low-special'] }),
    ...((legacy || !kit.lowSpecial) && { alternative: 'lowSpecial' }),
  });
  move('tech', kit.tech.label, 'tech');
  move('ultimate', kit.ultimate.label, 'ultimate');

  // A motion is one confirmed strike even if it takes four button presses.
  // The normal input recognizer checks the direction order and timing.
  for (const { slot } of motions) {
    if (!slot) continue;
    const art = arts[id][slot];
    lessons.push({
      id: slot.toLowerCase(), name: art.label, keys: ['motion:' + slot], group: 'Motion',
    });
  }
  return lessons;
}
