import { beam } from './arsenal.js';
import { CLASH_MOVES, CLASH_WINDOW, wavesOverlap } from './clashes.js';
import { moves } from './moves.js';
import { pets } from './pets.js';

// Save each pet's button chords to route all replies through Match.cmd.
// Winstony's plain Special starts a held Honk, so he uses Hakai or Echo Honk.
const replies = pets.map((pet, id) => {
  const kit = moves[id];
  const choices = [
    { name: kit.ultimate.name, action: 'special', modifier: true },
    { name: kit.tech.name, action: 'skill', modifier: true },
    { name: kit.skill.name, action: 'skill' },
    { name: kit.element?.name, action: 'range', down: true },
  ];
  if (pet.kind !== 'nova') choices.push({ name: pet.kind, action: 'special' });
  if (pet.id === 'micky') choices.unshift({ name: beam.name, action: 'range', modifier: true });
  return choices.filter(({ name }) => CLASH_MOVES.has(name));
});

export function canTradeWaves(a, b) {
  return replies[a.id].length > 0 && replies[b.id].length > 0;
}

// Both controllers run before this tick's attacks are started. Read only a
// visible windup, never the opponent's input queue. A slower answer can
// still meet the leading edge of the first wave within the normal window.
export function respondToWave(match, a, b, level, attacks, cost) {
  const cast = b.move;
  if (!cast || !replies[a.id].length || !CLASH_MOVES.has(cast.name) || cast.n ||
      cast.age < 0.11 + (2 - level) * 0.015 || cast.age >= cast.start) return false;
  if (a.stun || a.move || a.charge || a.dash || a.y || a.vy > 0 || a.queue.length ||
      a.route || a.rallyCharge) return false;
  if (a.readCast === cast && !a.waveReply) return false;

  const due = cast.start - cast.age;
  const viable = ({ name }) => a.meter >= cost(name) &&
    attacks[name][0] <= due + CLASH_WINDOW &&
    wavesOverlap(a, b, attacks[name][2] + attacks[cast.name][2]);
  if (a.readCast !== cast) {
    // One decision per windup. Rolling every tick would all but guarantee
    // an answer to a 1.5-second chant and punish the longest moves.
    a.readCast = cast;
    const option = replies[a.id].find(viable);
    // Quick waves often meet by coincidence. A long chant is easier to
    // read but rarely lines up on its own, so allow more planned replies.
    const longWindup = due > 0.75;
    a.waveReply = option && match.random() < (longWindup ? 0.09 : 0.06) ? option : null;
    // If the CPU declines, it still has time to approach, block or try
    // to weaken the charge before release, even during the opening lull.
    if (!a.waveReply && longWindup) a.brain = Math.min(a.brain, 0.18);
  }
  const reply = a.waveReply;
  if (!reply || !viable(reply)) return false;
  // Hold position during the chant, then press the button just before the
  // two release times line up. The ordinary attack path still spends meter.
  if (due <= attacks[reply.name][0] + 0.04) {
    match.cmd(reply.action, a.side, reply.modifier, reply.down);
    a.waveReply = null;
  }
  return true;
}
