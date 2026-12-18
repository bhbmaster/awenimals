import { tournament } from './modes.js';

// Keep the ladder's random stream separate from the fight. Sharing a seed
// recreates the same shuffle without predicting CPU decisions or food drops.
function shuffleRandom(state) {
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 2 ** 32;
  };
}

export function towerLink(pets, stages, player, query = new URLSearchParams()) {
  // Xorshift32 needs a nonzero 32-bit seed. Reject partial parses and
  // overflow so malformed links cannot silently alias a different bracket.
  const text = query.get('seed') ?? '';
  let seed = /^[1-9a-z][0-9a-z]{0,6}$/i.test(text) ? parseInt(text, 36) : 0;
  if (!seed || seed > 0xffffffff)
    seed = globalThis.crypto.getRandomValues(new Uint32Array(1))[0] || 1;
  const floors = tournament(pets, stages, player, shuffleRandom(seed));

  // URLs use the visible floor number. Only the starting position is
  // shared, so a later floor carries no saved wins or player statistics.
  const label = query.get('floor') ?? '';
  const number = /^[1-9]\d*$/.test(label) ? Number(label) : 1;
  const floor = Number.isSafeInteger(number) ? Math.min(number, floors.length) - 1 : 0;
  return { floors, seed: seed.toString(36), floor };
}
