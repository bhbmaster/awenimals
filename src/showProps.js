import { createProp as broom } from './Broom.js';
import { createProp as tornado } from './Tornado.js';
import { createProp as comet } from './Comet.js';
import { createProp as fan } from './Fan.js';
import { createProp as balloons } from './Balloons.js';
import { createProp as trampoline } from './Trampoline.js';
import { createProp as squirrel } from './Squirrel.js';

const factories = new Map(Object.entries({ broom, tornado, comet, fan, balloons, trampoline, squirrel }));

// An exit owns its entire subtree. Meshes within it can share the same surface,
// texture or shape, so return each GPU resource to Three.js only once.
function release(group) {
  const resources = new Set();
  function texture(value) {
    if (value?.isTexture) resources.add(value);
    else if (Array.isArray(value)) value.forEach(texture);
  }
  function surface(material) {
    if (!material || resources.has(material)) return;
    resources.add(material);
    Object.values(material).forEach(texture);
    // Custom shaders can hold textures in uniforms. Disposing the material
    // alone leaves those texture allocations alive across screensaver matches.
    if (material.uniforms)
      for (const uniform of Object.values(material.uniforms)) texture(uniform.value);
  }
  group.traverse((object) => {
    if (object.isInstancedMesh) resources.add(object);
    if (object.geometry) resources.add(object.geometry);
    if (Array.isArray(object.material)) object.material.forEach(surface);
    else surface(object.material);
  });
  for (const resource of resources) resource.dispose();
}

export class ShowProps {
  constructor(scene) {
    this.scene = scene;
    this.prop = null;
    this.kind = null;
  }

  // Build once when the exit starts. On later frames, pass the same prop
  // the fraction of the exit already played, from 0 to 1. Changing the exit
  // duration in the game loop then retimes the prop and both pets together.
  update(transition, actors, halfWidth) {
    const kind = transition?.kind;
    const create = factories.get(kind);
    // Regular play and the next pair's drop-in share an empty stage.
    if (!create) return this.clear();
    if (kind !== this.kind) {
      this.clear();
      this.prop = create();
      this.kind = kind;
      this.scene.add(this.prop.group);
    }
    this.prop.update(transition.u, actors, halfWidth);
  }

  clear() {
    if (!this.prop) return;
    const { group } = this.prop;
    this.prop = null;
    this.kind = null;
    group.removeFromParent();
    release(group);
  }
}
