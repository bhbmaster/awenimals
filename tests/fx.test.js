import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { Match, STEP } from '../src/combat.js';
import { Effects } from '../src/fx.js';
import { moves } from '../src/moves.js';
import { pets } from '../src/pets.js';

// Exercise the actual geometry without opening a browser or loading a rig.
test('all signatures and skills draw finite effects, then release the scene', () => {
  const scene = new Scene();
  const effects = new Effects(scene);
  for (const [id, pet] of pets.entries()) {
    const kit = Object.values(moves[id]).map((move) => move.name);
    const names = new Set([...kit, pet.kind]);
    if (pet.kind === 'nova') names.add('honk').add('loud');
    for (const name of names) {
      const match = new Match(id, id ? 0 : 1, 0);
      match.cpu = () => ({ axis: 0 });
      const [p, rival] = match.players;
      rival.x = p.x + 1.3;
      match.start(p, name);
      let visible = false;
      for (let i = 0; i < 1.2 / STEP; i++) {
        match.step({ axis: 0 });
        if (i % 6 !== 0) continue;
        effects.update(6 * STEP, match);
        for (const mesh of scene.children) {
          if (!mesh.visible) continue;
          visible = true;
          const { count } = mesh.geometry.drawRange;
          const { data } = mesh.geometry.attributes.position;
          assert.ok(count > 0 && count <= data.count && count % 3 === 0, name);
          const end = count * data.stride;
          for (let j = 0; j < end; j++)
            if (!Number.isFinite(data.array[j])) assert.fail(name + ' produced invalid geometry');
        }
      }
      assert.ok(visible, name + ' needs a visible move effect');
      effects.clear();
      assert.ok(scene.children.every((mesh) => !mesh.visible), name);
    }
  }
  effects.dispose();
  assert.equal(scene.children.length, 0);
});
