// The diamonds beside the faces count rounds. This strip counts completed
// battles across rematches, new rivals and floor retries in the current run.
export function tallyMarkup(mode, wins, primary = 0) {
  if (!wins || !['solo', 'tower', 'local'].includes(mode)) return '';
  const local = mode === 'local';
  // The solo player can start on the right. Local scores always stay in
  // seat order, even if the pets cross over or both players pick the same pet.
  const first = local ? 0 : primary;
  const a = wins[first], b = wins[1 - first];
  if (![a, b].every((n) => Number.isSafeInteger(n) && n >= 0)) return '';
  const description = local
    ? `Battles won by Player 1, ${a}. Player 2, ${b}.`
    : `Battles won, ${a}. Battles lost, ${b}.`;
  return `<span class="battle-tally${local ? ' versus' : ''}" role="img" aria-label="${description}">
    <span>Battles</span>
    <b>${local ? 'P1' : 'W'}</b> <strong>${a}</strong>
    <b>${local ? 'P2' : 'L'}</b> <strong>${b}</strong>
  </span>`;
}

// Keep the tally outside #buttons. Crouching, enhancing and switching
// controllers all rebuild the key legend in the middle of a round.
export function updateTally(hud, mode, wins, primary) {
  let strip = hud.querySelector('#tally');
  const markup = tallyMarkup(mode, wins, primary);
  if (!markup) {
    strip?.remove();
    return;
  }
  if (!strip) {
    strip = hud.ownerDocument.createElement('div');
    strip.id = 'tally';
    hud.querySelector('#buttons').before(strip);
  }
  strip.innerHTML = markup;
}
