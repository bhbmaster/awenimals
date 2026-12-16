import test from 'node:test';
import assert from 'node:assert/strict';
import { Motions, motions } from '../src/motions.js';
import { Inputs, layouts } from '../src/inputs.js';
import { Match, STEP, moveCost } from '../src/combat.js';
import { pets } from '../src/pets.js';
import { arts } from '../src/arts.js';
import { motionGuide } from '../src/motionGuide.js';

const right = { D: 'down', B: 'left', F: 'right' };
const left = { D: 'down', B: 'right', F: 'left' };
const raw = (action, modifier = false, down = false) => ({ action, modifier, down });

test('each guide recipe reaches the expected attack on every fighter, facing either way', () => {
  const slots = ['DFJ', 'DFK', 'DBJ', 'DBK', 'BFI', 'FDFK', 'BDFL', 'BDFO'];
  assert.deepEqual(
    motions.filter((m) => m.slot).map((m) => m.slot),
    slots,
  );
  assert.equal(new Set(motions.map((m) => m.dirs + m.button)).size, 10);
  for (const [id, pet] of pets.entries()) {
    for (const side of [0, 1]) {
      const buffer = new Motions();
      for (const { dirs, button, move, slot } of motions) {
        const match = new Match(id, id, 1, () => {}, { cpu: [false, false], food: false });
        const p = match.players[side];
        p.meter = 100;
        let time = 1;
        const press = (action) => {
          const result = buffer.press(action, side, p.dir, time);
          match.cmd(result.action, side, result.modifier, result.down);
          time += 0.09;
          return result;
        };
        for (const dir of dirs) {
          const action = (side === 0 ? right : left)[dir];
          assert.deepEqual(press(action), raw(action), 'movement passes through immediately');
        }
        const command = press(button);
        if (slot) assert.deepEqual(command, raw('motion:' + slot));
        else assert.equal(command.down, true);
        match.step({}, STEP, {});
        const expected = slot ? pet.id + '_' + slot : move;
        assert.equal(p.move?.name, expected, [pet.id, side, dirs, button].join(' '));
        assert.equal(p.meter, 100 - (slot ? arts[id][slot].cost : 0));
      }
    }
  }
});

test('guide lists individual attacks, startup and costs with mirrored device-specific commands', () => {
  for (const [id] of pets.entries()) {
    for (const keys of Object.values(layouts)) {
      const keyCap = (key) => '<kbd>' + key + '</kbd>';
      const facing = keys === layouts.keyboard2 ? -1 : 1;
      const html = motionGuide(id, keys, keyCap, '⚡', facing);
      assert.ok(!html.includes('undefined'));
      assert.equal(html.match(/class="chord"/g).length, 10);
      assert.equal(html.match(/All fighters/g).length, 2);
      for (const art of Object.values(arts[id])) {
        assert.ok(html.includes(art.label + '<span>⚡' + (moveCost(art.name) || 'Free') + '</span>'));
        assert.ok(html.includes(Math.round(art.stats[0] * 1000) + ' ms startup'));
      }
      const first = html.split('class="chord">')[1].split('</div>')[0];
      assert.ok(first.includes('motion-dir down'));
      assert.ok(first.includes(facing === 1 ? 'motion-dir right' : 'motion-dir left'));
      assert.ok(first.includes(keyCap(keys[5])));
      assert.ok(html.includes(keyCap(keys[10])));
    }
  }
});

test('direction gaps, final button and total duration are independently bounded', () => {
  function ultimate(first, second, attack) {
    const m = new Motions();
    m.press('left', 0, 1, 100);
    m.press('down', 0, 1, 100 + first);
    m.press('right', 0, 1, 100 + first + second);
    return m.press('special', 0, 1, 100 + first + second + attack).action === 'motion:BDFL';
  }
  assert.ok(ultimate(0.24, 0.18, 0.18));
  assert.ok(!ultimate(0.241, 0.1, 0.1));
  assert.ok(!ultimate(0.1, 0.241, 0.1));
  assert.ok(!ultimate(0.1, 0.1, 0.181));
  assert.ok(!ultimate(0.24, 0.24, 0.121));
});

test('players have independent buffers, and one attack consumes only its own motion', () => {
  const m = new Motions();
  m.press('down', 0, 1, 0);
  m.press('down', 1, -1, 0);
  m.press('right', 0, 1, 0.1, true);
  m.press('right', 1, -1, 0.1, true);
  assert.deepEqual(m.press('light', 0, 1, 0.15, true), raw('motion:DFJ'));
  assert.deepEqual(m.press('heavy', 0, 1, 0.16), raw('heavy'));
  assert.deepEqual(m.press('heavy', 1, -1, 0.18, true), raw('motion:DBK'));
  assert.deepEqual(m.press('light', 1, -1, 0.19), raw('light'));
});

test('shift, jump, guard, side switches, resets and a reversed clock interrupt motions', () => {
  const m = new Motions();
  const roll = () => {
    m.press('down', 0, 1, 1);
    m.press('right', 0, 1, 1.05, true);
  };
  roll();
  assert.deepEqual(m.press('heavy', 0, 1, 1.1, true, true), raw('heavy', true, true));
  for (const button of ['up', 'guard', 'modifier', 'special']) {
    roll();
    assert.deepEqual(m.press(button, 0, 1, 1.1), raw(button));
    assert.deepEqual(m.press('light', 0, 1, 1.14), raw('light'));
  }
  roll();
  assert.deepEqual(m.press('light', 0, -1, 1.12), raw('light'));
  roll();
  assert.deepEqual(m.press('light', 0, 1, 0.2), raw('light'));
  roll();
  m.reset();
  assert.deepEqual(m.press('light', 0, 1, 1.1), raw('light'));
  m.press('down', 0, 1, 2);
  assert.deepEqual(m.press('heavy', 0, 1, 2.9, true), raw('heavy', false, true));
  assert.deepEqual(m.press('skill', 0, 1, 3, true), raw('skill', false, true));
});

test('Rumi can cancel Stuffy Tug into a super with enough meter', () => {
  const id = pets.findIndex((p) => p.id === 'rumi');
  for (const ready of [true, false]) {
    const hits = [];
    const match = new Match(
      id,
      2,
      1,
      (type, p, data) => {
        if (type === 'hit') hits.push(data.name);
      },
      { cpu: [false, false], food: false },
    );
    const buffer = new Motions();
    match.players[0].x = -0.8;
    match.players[1].x = 0.8;
    match.players[0].meter = ready ? 100 : 0;
    function tap(action, ticks) {
      const cmd = buffer.press(action, 0, 1, match.time);
      match.cmd(cmd.action, 0, cmd.modifier, cmd.down);
      for (let n = 0; n < ticks; n++) match.step({}, STEP, {});
    }
    tap('skill', 10);
    tap('left', 6);
    tap('down', 6);
    tap('right', 6);
    tap('special', 7);
    assert.equal(hits[0], 'tug');
    assert.equal(match.players[0].move?.name, ready ? arts[id].BDFL.name : 'tug');
  }
});

function controls(t, pads = []) {
  for (const [key, value] of Object.entries({
    window: new EventTarget(),
    navigator: { getGamepads: () => pads },
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
  }
  const m = new Motions();
  const commands = [];
  const input = new Inputs((action, side) => {
    if (input.menu) return commands.push(action);
    const facing = side === 0 ? 1 : -1;
    const cmd = m.press(action, side, facing, 0, input.held('down', side), input.held('modifier', side));
    commands.push(cmd.action);
  });
  input.poll();
  return { input, commands };
}

test('simultaneous stick or D-pad diagonals reach the buffer before the attack', (t) => {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false }));
  const pad = { id: 'Xbox', index: 0, axes: [0, 0], buttons };
  const { input, commands } = controls(t, [pad]);
  input.menu = false;
  pad.axes = [0.8, 0.8];
  buttons[2].pressed = true;
  input.poll();
  assert.deepEqual(commands.splice(0), ['down', 'right', 'motion:DFJ']);
  pad.axes = [0, 0];
  buttons[2].pressed = false;
  input.poll();
  buttons[13].pressed = buttons[15].pressed = buttons[3].pressed = true;
  input.poll();
  assert.deepEqual(commands, ['down', 'right', 'motion:DFK']);
});

test('split keyboard players roll in opposite directions and V stays menu-only', (t) => {
  const { input, commands } = controls(t);
  const key = (code) => window.dispatchEvent(Object.assign(new Event('keydown'), { code }));
  key('KeyV');
  assert.deepEqual(commands.splice(0), ['credits']);
  input.assign('keyboard', 'keyboard');
  input.menu = false;
  for (const code of ['KeyV', 'KeyS', 'ArrowDown', 'KeyD', 'ArrowLeft', 'KeyF', 'KeyK']) key(code);
  assert.deepEqual(commands, ['down', 'down', 'right', 'left', 'motion:DFJ', 'motion:DFK']);
});

test('touch can slide down to forward and finish with a separate finger', (t) => {
  const { input, commands } = controls(t);
  input.menu = false;
  const buttons = ['down', 'right', 'light'].map((action) => ({
    dataset: { action },
    setPointerCapture() {},
    classList: { add() {}, remove() {} },
  }));
  const [down, forward, light] = buttons;
  input.attachTouch({
    querySelectorAll: () => buttons,
    ownerDocument: { elementFromPoint: () => ({ closest: () => forward }) },
  });
  const thumb = { pointerId: 1, preventDefault() {} };
  down.onpointerdown(thumb);
  down.onpointermove(thumb);
  light.onpointerdown({ ...thumb, pointerId: 2 });
  assert.deepEqual(commands, ['down', 'right', 'motion:DFJ']);
});
