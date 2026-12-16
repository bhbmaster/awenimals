import test from 'node:test';
import assert from 'node:assert/strict';
import { Inputs } from '../src/inputs.js';
import { Match, STEP } from '../src/combat.js';

function setup(t, press = () => {}) {
  const target = new EventTarget();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: target });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else delete globalThis.window;
  });
  const controls = new Inputs(press);
  controls.menu = false;
  function key(type, code, timeStamp) {
    const event = new Event(type, { cancelable: true });
    Object.defineProperties(event, { code: { value: code }, timeStamp: { value: timeStamp } });
    target.dispatchEvent(event);
  }
  return { controls, key, target };
}

test('a 40 ms parry or duck still intercepts a heavy during a slow frame', (t) => {
  let match;
  const { controls, key } = setup(t, (action, side) => match.cmd(action, side));
  for (const fps of [60, 30, 15, 10, 5]) {
    for (const [code, start, outcome] of [
      ['Space', 20, 'parry'],
      ['KeyS', 20, 'evade'],
      ['Space', 60, 'hit'], // This tap comes after contact. Never backdate it.
    ]) {
      controls.reset();
      const events = [];
      match = new Match(0, 1, 0, (type) => events.push(type), { cpu: [false, false], food: false });
      const [p, rival] = match.players;
      p.x = -0.6;
      rival.x = 0.6;
      match.start(rival, 'heavy');
      rival.move.age = rival.move.start - 0.044;
      const edges = [
        [start, 'keydown'],
        [start + 40, 'keyup'],
      ];
      let tick = 1;
      for (let frame = 1; frame <= Math.ceil(fps * 0.2); frame++) {
        const now = (1000 * frame) / fps;
        while (edges.length && edges[0][0] <= now) {
          const [time, type] = edges.shift();
          key(type, code, time);
        }
        while (tick * STEP * 1000 <= now) match.step(controls.state(0, tick++ * STEP * 1000));
      }
      assert.deepEqual(events, ['swipe', outcome], code + ' at ' + fps + ' fps');
    }
  }
});

test('touch slides, releases and Second Wind preserve their actual tick boundaries', (t) => {
  const { controls } = setup(t);
  const [left, down, rally] = ['left', 'down', 'rally'].map((action) => ({
    dataset: { action },
    classList: { add() {}, remove() {} },
    setPointerCapture() {},
  }));
  controls.attachTouch({
    querySelectorAll: () => [left, down, rally],
    ownerDocument: { elementFromPoint: () => ({ closest: () => down }) },
  });
  const touch = (pointerId, timeStamp) => ({ pointerId, timeStamp, preventDefault() {} });
  left.onpointerdown(touch(1, 20));
  rally.onpointerdown(touch(2, 25));
  left.onpointermove(touch(1, 40));
  left.onpointerup(touch(1, 45));
  rally.onpointercancel(touch(2, 55));
  assert.equal(controls.state().guard, false);
  assert.equal(controls.state(0, 19).axis, 0);
  assert.equal(controls.state(0, 20).axis, -1);
  assert.equal(controls.state(0, 24).guard, false);
  assert.deepEqual(controls.state(0, 40), {
    axis: 0, down: true, guard: true, rallyOnly: true, modifier: true, special: false,
  });
  assert.equal(controls.state(0, 45).down, false);
  assert.equal(controls.state(0, 54).guard, true);
  assert.equal(controls.state(0, 55).modifier, false);
});

test('split seats and live Honk stay independent, and blur or menu changes clear history', (t) => {
  const { controls, key, target } = setup(t);
  controls.assign('keyboard', 'keyboard');
  key('keydown', 'KeyA', performance.timeOrigin + 10);
  key('keydown', 'Enter', 20);
  key('keydown', 'KeyL', 25);
  assert.equal(controls.state(0, 11).axis, -1);
  assert.equal(controls.state(1, 19).guard, false);
  assert.equal(controls.state(1, 20).guard, true);
  assert.equal(controls.state(0, 22).guard, false);
  assert.equal(controls.state(1, 22).special, true);
  controls.menu = true;
  controls.menu = false;
  assert.equal(controls.state(0, 40).axis, 0);
  assert.equal(controls.state(1, 40).guard, false);
  key('keydown', 'Space', 50);
  target.dispatchEvent(new Event('blur'));
  assert.equal(controls.state(0, 55).guard, false);
});

test('gamepad guard starts on the poll that detects it and releases on disconnect', (t) => {
  const { controls } = setup(t);
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const pads = [{ id: 'Xbox', index: 0, buttons: [], axes: [] }];
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => pads } });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'navigator', previous);
    else delete globalThis.navigator;
  });
  controls.poll();
  const before = performance.now() - 1;
  pads[0].buttons[4] = { pressed: true };
  controls.poll();
  assert.equal(controls.state(0, before).guard, false);
  assert.equal(controls.state(0, performance.now()).guard, true);
  pads.length = 0;
  controls.poll();
  assert.equal(controls.state(0, performance.now()).guard, false);
});
