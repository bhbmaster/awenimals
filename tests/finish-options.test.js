import test from 'node:test';
import assert from 'node:assert/strict';
import { celebrations } from '../src/celebration.js';
import { finishNames, finishOptions, loadFinish, saveFinish, pickFinish, finishCues } from '../src/finish-options.js';

test('Shuffle excludes exactly the previous ending and explicit choices consume no rolls', () => {
  const never = () => assert.fail('explicit choices are deterministic');
  for (const last of [undefined, ...celebrations]) {
    const allowed = celebrations.filter(c => c !== last);
    assert.deepEqual(allowed.map((_, i) => pickFinish('shuffle', last, () => (i + .5) / allowed.length)), allowed);
    for (const c of celebrations) assert.equal(pickFinish(c, last, never), c);
  }
});

test('links override only this launch, and inaccessible storage still allows previews', t => {
  const prop = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (prop) Object.defineProperty(globalThis, 'localStorage', prop);
    else delete globalThis.localStorage;
  });
  const store = new Map([['awenimals.celebration', 'nuzzle']]);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true,
    value: { getItem: k => store.get(k), setItem: (k, v) => store.set(k,v) } });
  assert.equal(loadFinish(), 'shuffle');
  saveFinish('chase');
  assert.equal(store.get('awenimals.lab.celebration'), 'chase');
  assert.equal(store.get('awenimals.celebration'), 'nuzzle');
  assert.equal(loadFinish(' HighFive '), 'highfive');
  assert.equal(loadFinish('bad-value'), 'chase');
  assert.equal(loadFinish(), 'chase');
  Object.defineProperty(globalThis, 'localStorage', { get() { throw Error('disabled'); } });
  assert.doesNotThrow(() => saveFinish('jumps'));
  assert.equal(loadFinish(), 'shuffle');
  assert.equal(loadFinish('jumps'), 'jumps');
});

test('every celebration has a label and sound cues before the screensaver exits', () => {
  assert.deepEqual(Object.keys(finishNames), finishOptions);
  for (const c of celebrations) {
    assert.ok(finishCues[c].length > 0);
    assert.ok(finishCues[c].every(([sec]) => sec > 0 && sec < 3.8));
  }
  assert.deepEqual(finishCues.highfive[0], [2, 'highfive']);
});
