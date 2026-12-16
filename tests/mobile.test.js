import test from 'node:test';
import assert from 'node:assert/strict';
import { preventPlayZoom, screenMode, sidewaysCSS, viewport, watchViewport } from '../src/mobile.js';

test('phones keep touch controls when rotated or paired with a mouse', () => {
  const screen = { width: 390, height: 844 };
  assert.deepEqual(screenMode(390, 804, true, 5, screen), { touch: true, phone: true, rotate: true });
  assert.deepEqual(screenMode(844, 346, false, 5, screen), { touch: true, phone: true, rotate: false });
});
test('narrow split-screen tablets can play upright', () => {
  assert.deepEqual(screenMode(350, 980, true, 10, { width: 768, height: 1024 }), {
    touch: true,
    phone: false,
    rotate: false,
  });
});
test('a narrow desktop window with a mouse stays on keyboard controls', () => {
  assert.deepEqual(screenMode(390, 844, false, 0, { width: 390, height: 844 }), {
    touch: false,
    phone: false,
    rotate: false,
  });
});
test('a browser without screen dimensions falls back to viewport size', () => {
  assert.equal(screenMode(360, 640, true, 1, { width: 0, height: 0 }).rotate, true);
  assert.equal(screenMode(640, 360, true, 1).rotate, false);
});

function playScreen() {
  const doc = new EventTarget();
  const touch = new EventTarget();
  const hud = { hidden: false, inert: false };
  const overlay = { hidden: true };
  const pause = { contains: (target) => target === pause };
  const classes = new Set(['touch']);
  doc.documentElement = { classList: { contains: (name) => classes.has(name) } };
  doc.getElementById = (id) => ({ hud, overlay, touch, pause })[id];
  preventPlayZoom(doc);
  function fire(type, { where = doc, count = 1, time = 0, target = touch } = {}) {
    const event = new Event(type, { cancelable: true });
    Object.defineProperties(event, {
      target: { value: target },
      timeStamp: { value: time },
      touches: { value: { length: count } },
    });
    where.dispatchEvent(event);
    return event.defaultPrevented;
  }
  return { fire, hud, overlay, touch, pause, classes };
}

test('pinch and Safari gestures are blocked only during touch gameplay', () => {
  const { fire, hud, overlay, pause, classes } = playScreen();
  const check = (blocked) => {
    for (const type of ['touchstart', 'touchmove', 'gesturestart', 'gesturechange']) {
      assert.equal(fire(type, { count: 2 }), blocked, type);
    }
  };
  check(true);
  assert.equal(fire('touchstart'), false);
  assert.equal(fire('touchmove'), false);
  assert.equal(fire('touchstart', { count: 2, target: pause }), false);
  const demo = { closest: selector => selector === '#training button' };
  assert.equal(fire('touchstart', { count: 2, target: demo }), false);
  assert.equal(fire('touchmove', { count: 2, target: demo }), true);
  assert.equal(fire('pointerdown', { count: 2 }), false);
  assert.equal(fire('click'), false);
  assert.equal(fire('wheel'), false);
  assert.equal(fire('keydown'), false);
  overlay.hidden = false;
  check(false);
  overlay.hidden = true;
  hud.hidden = true;
  check(false);
  hud.hidden = false;
  hud.inert = true;
  check(false);
  hud.inert = false;
  classes.clear();
  check(false);
});

test('rapid taps prevent zoom on the touch pad without swallowing pointer releases', () => {
  const { fire, touch, overlay } = playScreen();
  const tap = (time) => fire('touchend', { where: touch, time });
  assert.equal(tap(20), false);
  assert.equal(tap(175), true);
  assert.equal(fire('pointerup', { where: touch }), false);
  assert.equal(fire('dblclick', { where: touch }), true);
  assert.equal(tap(750), false);
  assert.equal(fire('dblclick'), false);
  overlay.hidden = false;
  assert.equal(tap(800), false);
});

test('CSS size wins when iOS inner dimensions lag a turn', () => {
  const win = {
    innerWidth: 390, innerHeight: 844,
    document: { documentElement: { clientWidth: 844, clientHeight: 390 } },
  };
  assert.deepEqual(viewport(win), { width: 844, height: 390 });
});

test('manual rotation swaps media queries, viewport units and notch insets only', () => {
  const css = '@media (orientation: landscape) and (max-height: 510px) and (max-aspect-ratio: 8/5)' +
    '{.board{height: 8dvh; width: 15vw; padding: env(safe-area-inset-left); gap: 2cqw}}';
  assert.equal(sidewaysCSS(css),
    '@media (orientation: portrait) and (max-width: 510px) and (min-aspect-ratio: 5/8)' +
    '{.board{height: 8dvw; width: 15vh; padding: env(safe-area-inset-top); gap: 2cqw}}');
});

test('orientation, viewport and wake events coalesce, then recheck after layout settles', () => {
  const media = new EventTarget(), timers = new Map(), frames = [];
  const win = Object.assign(new EventTarget(), {
    visualViewport: new EventTarget(), document: new EventTarget(), matchMedia: () => media,
    requestAnimationFrame: fn => frames.push(fn),
    setTimeout: (fn, ms) => { timers.set(ms, fn); return ms; },
    clearTimeout: id => timers.delete(id),
  });
  let calls = 0;
  watchViewport(() => calls++, win);
  win.visualViewport.dispatchEvent(new Event('resize'));
  media.dispatchEvent(new Event('change'));
  win.dispatchEvent(new Event('orientationchange'));
  win.dispatchEvent(new Event('pageshow'));
  assert.equal(frames.length, 1);
  frames[0]();
  assert.equal(calls, 1);
  for (const fn of timers.values()) fn();
  assert.equal(calls, 3);
});
