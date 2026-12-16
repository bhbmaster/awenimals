import test from 'node:test';
import assert from 'node:assert/strict';
import { basics, modeGuide, secondWind } from '../src/help.js';
import { MAX_HP, ROUND_SECONDS } from '../src/combat.js';
import { CLASH_WINDOW } from '../src/clashes.js';
import { HEAL, POWER_SECONDS } from '../src/food.js';
import { layouts } from '../src/inputs.js';
import { kinds, modeNames } from '../src/modes.js';
import { elementFor, moves } from '../src/moves.js';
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

test('Basics and Training distinguish elemental strikes from dedicated crouching specials', () => {
  const specials = { winstony: 'Silent Honk', emmy: 'Rainbow Mirage', micky: 'Pillow Fort' };
  for (const [i, pet] of pets.entries()) {
    const element = elementFor(i);
    const low = specials[pet.id];
    for (const keys of Object.values(layouts)) {
      const down = `hold <kbd>${keys[2]}</kbd> and tap`;
      const options = `<kbd>${keys[10]}</kbd>` + (low ? '' : ` or <kbd>${keys[8]}</kbd>`);
      for (const mode of ['solo', 'training']) {
        const html = basics(i, keys, mode);
        assert.ok(html.includes(`${down} ${options} for <b>${element.label}</b> (50 meter). ${element.hint}`), pet.name);
        if (low) assert.ok(html.includes(`<kbd>${keys[8]}</kbd> for <b>${low}</b>`), pet.name);
      }
    }
  }
});

test('round rules, snacks and Second Wind reflect the game settings', () => {
  const html = basics(0, layouts.keyboard);
  for (const text of [MAX_HP + ' HP', ROUND_SECONDS + 's', HEAL + ' HP', POWER_SECONDS + 's',
    'First to two', 'Apple', 'Golden fish', '250 HP or less', '250 HP behind', '80 HP', '0.25s'])
    assert.ok(html.includes(text), text);
  assert.match(secondWind(layouts.touch), /Second Wind/);
  assert.match(secondWind(layouts.keyboard2), /Enter.*R Shift/);
  assert.match(secondWind(layouts.PlayStation), /L1.*L2/);
  assert.match(secondWind(layouts.Xbox), /LB.*LT/);
});

test('Training replaces round rules with the selected combo, practice controls and progress', () => {
  for (const [i, pet] of pets.entries()) {
    const html = basics(i, layouts.touch, 'training');
    assert.ok(html.includes(pet.combo.name), pet.name);
    assert.match(html, /P2 dummy.*meter stays full/s);
    assert.match(html, /Demo.*half speed.*Stop.*Landed.*Inputs.*Reset/s);
    assert.doesNotMatch(html, /undefined|First to two|Golden fish|Second Wind|<kbd>[TR]<\/kbd>/);
  }
  for (const [layout, demo, reset] of [
    [layouts.keyboard, 'T', 'R'], [layouts.Xbox, 'LS', 'RS'], [layouts.PlayStation, 'L3', 'R3'],
  ]) {
    const html = basics(0, layout, 'training');
    assert.ok(html.includes(`<kbd>${demo}</kbd>`));
    assert.ok(html.includes(`<kbd>${reset}</kbd>`));
  }
});

test('Play Fetch uses the guard button and beam clashes identify compatible attacks', () => {
  for (const keys of Object.values(layouts)) {
    const html = basics(0, keys);
    assert.ok(html.includes(`Tap <kbd>${keys[3]}</kbd> just before a projectile`));
    assert.ok(html.includes('+9 base damage'));
    assert.ok(html.includes(CLASH_WINDOW + 's'));
    assert.match(html, /Play Fetch.*second parry absorbs.*Beam clashes.*Echo Honk.*Hakai.*Honk \(hold\)/s);
  }
  const guide = id => basics(pets.findIndex(p => p.id === id), layouts.keyboard);
  assert.match(guide('micky'), /Beam clashes.*Lionheart.*High Note.*Meowhamehamea/s);
  assert.match(guide('rumi'), /Beam clashes.*Laser Eyes/s);
  assert.match(guide('emmy'), /Emmy has no clash moves/);
});

test('Modes marks only the active mode and explains the exits and rematch', () => {
  for (const mode of kinds) {
    const html = modeGuide(mode);
    assert.doesNotMatch(html, /undefined/);
    for (const name of Object.values(modeNames)) assert.ok(html.includes(name));
    assert.equal(html.match(/<small>Selected<\/small>/g).length, 1);
    assert.ok(html.includes(modeNames[mode] + '</strong><small>Selected'));
    for (const exit of ['broom', 'tornado', 'comet', 'fan', 'balloons', 'trampoline', 'squirrel', 'Dust', 'Black Hole', '<b>Hole</b>'])
      assert.ok(html.includes(exit));
    assert.match(html, /Rematch and Retry floor skip/);
    assert.match(html, /Training.*dummy.*Demo/s);
    assert.match(html, /Arenas &amp; weather.*Sakura Steps.*Volcano.*Weather.*never affect/s);
  }
});
