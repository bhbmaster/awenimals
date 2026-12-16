import test from 'node:test';
import assert from 'node:assert/strict';
import { tallyMarkup, updateTally } from '../src/tally.js';

const visible = (markup) => markup.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

test('Solo battle wins follow the player, even from the right seat', () => {
  assert.equal(visible(tallyMarkup('solo', [0, 0])), 'Battles W 0 L 0');
  assert.equal(visible(tallyMarkup('solo', [2, 1])), 'Battles W 2 L 1');
  assert.equal(visible(tallyMarkup('solo', [2, 1], 1)), 'Battles W 1 L 2');
  assert.match(tallyMarkup('tower', [5, 3]), /Battles won, 5. Battles lost, 3./);
});

test('Local versus keeps P1 and P2 in seat order, including long series', () => {
  for (const seat of [0, 1]) {
    const markup = tallyMarkup('local', [101, 98], seat);
    assert.equal(visible(markup), 'Battles P1 101 P2 98');
    assert.match(markup, /Player 1, 101. Player 2, 98./);
  }
});

test('No tally for drills, spectators or an inactive run', () => {
  for (const mode of ['training', 'watch', 'saver']) assert.equal(tallyMarkup(mode, [1, 2]), '');
  assert.equal(tallyMarkup('solo', null), '');
});

test('HUD updates a single score strip between battles and clears it when changing modes', () => {
  let strip;
  const legend = { before(node) { assert.ok(!strip); strip = node; } };
  const hud = {
    ownerDocument: { createElement: () => ({ remove() { strip = undefined; } }) },
    querySelector: (id) => id === '#buttons' ? legend : strip,
  };
  updateTally(hud, 'solo', [0, 0]);
  const first = strip;
  updateTally(hud, 'solo', [0, 1]);
  assert.equal(strip, first);
  assert.equal(strip.innerHTML, tallyMarkup('solo', [0, 1]));
  updateTally(hud, 'saver', null);
  assert.equal(strip, undefined);
});
