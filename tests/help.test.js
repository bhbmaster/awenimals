import test from 'node:test';
import assert from 'node:assert/strict';
import { basics, modeGuide, secondWind } from '../src/help.js';
import { MAX_HP, ROUND_SECONDS } from '../src/combat.js';
import { HEAL, POWER_SECONDS } from '../src/food.js';
import { layouts } from '../src/inputs.js';
import { kinds, modeNames } from '../src/modes.js';
import { moves } from '../src/moves.js';
import { arsenal } from '../src/arsenal.js';
import { pets } from '../src/pets.js';

test('Basics shows the selected pet’s real attacks on every input layout', () => {
  for (const [i, pet] of pets.entries()) {
    for (const keys of Object.values(layouts)) {
      const html = basics(i, keys);
      assert.doesNotMatch(html, /undefined|NaN/);
      for (const text of [pet.name, arsenal[i].range.label, moves[i].ultimate.label])
        assert.ok(html.includes(text), text);
      for (const index of [2, 3, 4, 5, 6, 8, 10])
        assert.ok(html.includes('<kbd>' + keys[index] + '</kbd>'), keys[index]);
    }
  }
});

test('round rules, snacks and Second Wind reflect the game settings', () => {
  const html = basics(0, layouts.keyboard);
  for (const text of [MAX_HP + ' HP', ROUND_SECONDS + 's', HEAL + ' HP', POWER_SECONDS + 's',
    'First to two', 'Apple', 'Golden fish', '56 HP', '57 HP', '18 HP', '0.25s'])
    assert.ok(html.includes(text), text);
  assert.match(secondWind(layouts.touch), /Second Wind/);
  assert.match(secondWind(layouts.keyboard2), /Enter.*R Shift/);
  assert.match(secondWind(layouts.PlayStation), /L1.*L2/);
  assert.match(secondWind(layouts.Xbox), /LB.*LT/);
});

test('Modes marks only the active mode and explains the exits and rematch', () => {
  for (const mode of kinds) {
    const html = modeGuide(mode);
    assert.doesNotMatch(html, /undefined/);
    for (const name of Object.values(modeNames)) assert.ok(html.includes(name));
    assert.equal(html.match(/<small>Selected<\/small>/g).length, 1);
    assert.ok(html.includes(modeNames[mode] + '</strong><small>Selected'));
    for (const exit of ['broom', 'tornado', 'comet', 'fan', 'balloons', 'trampoline', 'squirrel'])
      assert.ok(html.includes(exit));
    assert.match(html, /Rematch and Retry floor skip/);
  }
});
