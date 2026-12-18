import test from 'node:test';
import assert from 'node:assert/strict';
import { addressBar, forecastForLink, launchOptions, matchLink, setupMode } from '../src/launch.js';
import { towerLink } from '../src/tower-link.js';
import { kinds } from '../src/modes.js';
import { pets } from '../src/pets.js';
import { stages } from '../src/arenas.js';

const base = 'https://example.org/awenimals/?v=131&pet=enzo#play';
const current = { player: 1, enemy: 8, stage: 5, level: 2 };
const urlFor = (state, from = base) => new URL(matchLink(from, { ...current, ...state }, pets, stages));
const read = url => launchOptions(url.search, pets, stages, () => assert.fail('Unexpected reroll'));

test('each roster link stays on the roster and its fight link launches the right pair', () => {
  for (const mode of kinds) {
    const roster = urlFor({ mode });
    assert.equal(read(roster).mode, undefined);
    assert.equal(setupMode(roster.searchParams), mode);
    assert.equal(roster.searchParams.has('pet'), false);
    assert.equal(roster.searchParams.has('arena'), mode !== 'tower');
    const fight = urlFor({ mode, active: true }, roster);
    assert.equal(fight.searchParams.get('m'), mode === 'saver' ? 'screensaver' : mode);
    assert.equal(fight.searchParams.get('p1'), 'emmy');
    assert.equal(fight.searchParams.get('arena'), 'treasure-island');
    assert.equal(fight.searchParams.get('v'), '131');
    assert.equal(fight.searchParams.has('setup'), false);
    assert.equal(fight.hash, '#play');
    assert.equal(fight.pathname, '/awenimals/');
    assert.deepEqual(read(fight), { ...current, mode });
    assert.equal(urlFor({ mode, active: true }, fight).href, fight.href);
  }
  assert.equal(setupMode(new URLSearchParams('setup=constructor')), undefined);
});

test('a new mode clears the last drill, preview, winner, rotation and human side', () => {
  const saver = { active: true, mode: 'saver', exit: 'dust', winner: 1 };
  const dance = urlFor({ ...saver, preview: 'jumps' });
  assert.equal(dance.searchParams.get('winner'), '2');
  const exit = urlFor({ ...saver, preview: 'dust' }, dance);
  assert.equal(exit.searchParams.get('preview'), 'dust');
  assert.equal(exit.searchParams.has('winner'), false);
  const lesson = urlFor({ active: true, mode: 'training', drill: 'beam', repeat: true }, exit);
  assert.equal(lesson.searchParams.get('drill'), 'beam');
  assert.equal(lesson.searchParams.get('repeat'), '1');
  assert.equal(lesson.searchParams.has('preview'), false);
  assert.equal(lesson.searchParams.has('exit'), false);
  const solo = urlFor({ mode: 'solo', active: true, human: 1, enemy: 1 }, lesson);
  assert.equal(solo.searchParams.get('human'), '2');
  assert.equal(solo.searchParams.has('drill'), false);
  assert.equal(solo.searchParams.has('repeat'), false);
  assert.equal(read(solo).player, read(solo).enemy);
  assert.equal(urlFor({ mode: 'watch', active: true }, solo).searchParams.has('human'), false);
});

test('sharing a late floor reproduces the ladder and never pins the next tournament', () => {
  const { floors, seed } = towerLink(pets, stages, current.player);
  const floor = 3;
  const link = urlFor({ ...floors[floor], mode: 'tower', active: true, floor, seed });
  assert.equal(link.searchParams.get('floor'), '4');
  assert.deepEqual(towerLink(pets, stages, read(link).player, link.searchParams), { floors, seed, floor });
  const roster = urlFor({ mode: 'tower' }, link);
  for (const key of ['seed', 'floor', 'p2', 'arena']) assert.equal(roster.searchParams.has(key), false);
});

test('explicit graphics overrides survive, automatic forecasts travel for just one bout', () => {
  const baseState = { mode: 'watch', active: true, sky: 'rain' };
  const auto = urlFor(baseState);
  assert.equal(forecastForLink(auto.searchParams), 'rain');
  for (const key of ['weather', 'graphics', 'rt', 'fps']) assert.equal(auto.searchParams.has(key), false);
  const changed = urlFor({ ...baseState, sky: 'clear', rt: false, fps: true, graphics: 'medium' }, auto);
  assert.equal(forecastForLink(changed.searchParams), 'clear');
  assert.equal(changed.searchParams.get('rt'), 'off');
  assert.equal(changed.searchParams.get('fps'), '1');
  assert.equal(changed.searchParams.get('graphics'), 'medium');
  changed.searchParams.set('weather', 'storm');
  assert.equal(forecastForLink(changed.searchParams), 'storm');
  const pinned = urlFor({ ...baseState, fps: false }, changed);
  assert.equal(pinned.searchParams.get('fps'), '0');
  assert.equal(pinned.searchParams.get('weather'), 'storm');
  assert.equal(pinned.searchParams.has('sky'), false);
});

test('replacing the location preserves history state, skips file URLs and tolerates blocked writes', () => {
  const state = { page: 5 };
  const writes = [];
  const browser = { location: new URL(base), history: { state, replaceState: (...args) => writes.push(args) } };
  const update = addressBar(browser);
  update(base);
  update(base + 'pending', true);
  update(base + 'new');
  assert.deepEqual(writes, [[state, '', base + 'new']]);
  browser.location = new URL('file:///game.html');
  update('file:///game.html?fps=1');
  assert.equal(writes.length, 1);
  browser.location = new URL(base);
  browser.history.replaceState = () => { throw new Error('blocked'); };
  assert.doesNotThrow(() => update(base + 'again'));
});
