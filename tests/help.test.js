import test from 'node:test';
import assert from 'node:assert/strict';
import { basics, modeGuide, secondWind } from '../src/help.js';
import { MAX_HP, PARRY_WINDOW, ROUND_SECONDS } from '../src/combat.js';
import { CLASH_WINDOW } from '../src/clashes.js';
import { HEAL, POWER_SECONDS } from '../src/food.js';
import { layouts } from '../src/inputs.js';
import { kinds, modeNames } from '../src/modes.js';
import { elementFor, moves } from '../src/moves.js';
import { arsenal, beam } from '../src/arsenal.js';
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

test('Micky’s beam tip pairs the current seat’s charge and perfect guard in Basics and Training', () => {
  const micky = pets.findIndex(p => p.id === 'micky');
  const heading = `<strong>${beam.label}</strong>`;
  for (const mode of ['solo', 'training']) {
    for (const keys of Object.values(layouts)) {
      // Check the beam section alone. Other sections also show Guard and Play Fetch.
      const tip = basics(micky, keys, mode).split(heading)[1]?.split('</section>')[0];
      assert.ok(tip?.includes(`On the ground with ${beam.cost} meter`));
      assert.ok(tip.includes(`<kbd>${keys[4]}</kbd> + <kbd>${keys[10]}</kbd>`));
      assert.ok(tip.includes(`Tap <kbd>${keys[3]}</kbd> in the last ${Math.round(PARRY_WINDOW * 1000)} ms`));
      assert.match(tip, /cost HP.*first weakens.*still fires/s);
      assert.ok(tip.includes(beam.hits + ' pulses'));
      assert.match(tip, /perfect guard.*strike.*Play Fetch.*current power.*Holding Guard early won’t block/s);
      if (mode === 'training') {
        assert.ok(tip.includes(`3, 2, 1, tap <kbd>${keys[3]}</kbd>`));
        assert.match(tip, /Beam guard.*parry.*jab.*land all/s);
        assert.doesNotMatch(tip, /knocked out/);
      } else {
        assert.match(tip, /knocked out.*clash.*Jump.*block.*parry.*clash/s);
        assert.doesNotMatch(tip, /Beam guard/);
      }
    }
    for (const [i, pet] of pets.entries()) {
      if (i !== micky) assert.ok(!basics(i, layouts.keyboard, mode).includes(heading), pet.name);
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

test('Help distinguishes the battle tally, practice results and untracked modes', () => {
  const guide = mode => basics(0, layouts.keyboard, mode);
  assert.match(guide('solo'), /battle wins and losses.*Next rival/);
  assert.match(guide('local'), /P1 and P2 battle wins.*Next arena/);
  assert.match(guide('tower'), /battle wins and losses across floors.*retries/);
  assert.match(guide('training'), /Pause → Roster.*Repeat.*Demos don’t count/);
  for (const mode of ['watch', 'saver', 'training']) assert.doesNotMatch(guide(mode), /bottom tally/);
  assert.match(modeGuide('solo'), /Climb again.*Only finished battles.*CPU vs CPU and Screensaver skip stats/s);
  assert.match(modeGuide('solo'), /in this browser.*Reset all → Erase stats/s);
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
  assert.match(modeGuide('solo'), /Next rival starts in five seconds.*Move right once for Rematch/);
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
