import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pets } from '../src/pets.js';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('the README credits each playable animal once and links their public accounts', () => {
  const table = read('README.md').split('### Animal credits\n')[1].split('\n## ')[0];
  const rows = table.split('\n').filter((line) => line.startsWith('| ')).slice(2);
  const byName = new Map(rows.map((line) => [line.split('|')[1].trim(), line]));
  assert.equal(rows.length, pets.length);
  for (const { name } of pets) assert.ok(byName.has(name), name);
  for (const [name, account] of Object.entries({
    Winstony: 'five_crazy_cats', Emmy: 'trashygas1', Bender: 'huhcat_official',
  })) {
    assert.ok(byName.get(name).includes('https://www.instagram.com/' + account + '/'), name);
  }
});
