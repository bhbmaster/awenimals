// Punch's floppy orangutan belongs to the rig. It rides along in victory
// poses and arena transitions even when the combat effects have been cleared.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { sin, cos, abs, max, min, exp } = Math;
const hugs = new Set(['guard', 'duck', 'parade', 'plush', 'hug', 'nap']);

function orangutan() {
  const apricot = 0xf66b15, tuft = 0xff9730, face = 0xffc77e;
  const toast = 0xc34e12, cocoa = 0x472119, eye = 0x231519;
  const body = [], arms = [];
  function patch(list, x, y, z, w, h, depth, hex, roll = 0, n = 10) {
    const g = new T.SphereGeometry(1, n, Math.ceil(n * 0.72));
    const v = g.attributes.position, tint = new Float32Array(v.count * 3);
    const tone = new T.Color(hex);
    for (let i = 0; i < v.count; i++) {
      const grain = sin(v.getX(i) * 31 + v.getY(i) * 43 - v.getZ(i) * 23);
      tone.toArray(tint, 3 * i);
      const pile = hex === apricot || hex === tuft || hex === toast;
      if (pile) {
        const f = 1 + 0.022 * grain;
        v.setXYZ(i, v.getX(i) * f, v.getY(i) * f, v.getZ(i) * f);
      }
      const shade = 0.96 + 0.085 * v.getY(i) + (pile ? 0.13 : 0.032) * grain;
      for (let k = 0; k < 3; k++) tint[3 * i + k] *= shade;
    }
    g.setAttribute('color', new T.BufferAttribute(tint, 3));
    list.push(g.scale(w, h, depth).rotateZ(roll).translate(x, y, z));
  }

  patch(body, 0, -0.052, 0, 0.157, 0.195, 0.13, apricot, 0, 19);
  patch(body, 0, -0.071, 0.083, 0.11, 0.132, 0.058, tuft, 0, 14);
  patch(body, 0, 0.192, 0, 0.204, 0.179, 0.168, apricot, 0, 23);
  for (const s of [-1, 1]) {
    patch(body, 0.177 * s, 0.162, 0, 0.062, 0.072, 0.043, toast);
    patch(body, 0.187 * s, 0.162, 0.027, 0.042, 0.048, 0.026, face);
    patch(body, 0.069 * s, 0.214, 0.114, 0.094, 0.089, 0.062, face, 0, 16);
    patch(body, 0.075 * s, 0.211, 0.17, 0.021, 0.026, 0.017, eye);
    patch(body, 0.075 * s - 0.004, 0.22, 0.185, 0.007, 0.008, 0.004, 0xffffff, 0, 7);
    patch(body, 0.102 * s, -0.186, 0, 0.065, 0.108, 0.071, apricot, s * 0.13);
    patch(body, 0.116 * s, -0.258, 0.039, 0.062, 0.052, 0.08, face);
    patch(body, 0.029 * s, 0.344, 0, 0.045, 0.065, 0.044, tuft, -s * 0.58);
    patch(body, 0.021 * s, -0.058, 0.139, 0.024, 0.045, 0.01, 0xda2423, -s * 0.62);
  }
  patch(body, 0, 0.137, 0.147, 0.113, 0.075, 0.053, face, 0, 18);
  for (const s of [-1, 1]) {
    patch(body, s * 0.016, 0.166, 0.196, 0.009, 0.006, 0.004, cocoa);
    patch(body, s * 0.02, 0.119, 0.198, 0.024, 0.005, 0.004, cocoa, s * 0.24);
  }
  // Each long arm swings independently about its shoulder seam.
  patch(arms, 0, -0.123, 0, 0.054, 0.184, 0.061, apricot, 0, 16);
  patch(arms, 0, -0.304, 0.014, 0.059, 0.069, 0.061, face);
  patch(arms, -0.037, -0.292, 0.044, 0.032, 0.043, 0.029, face);
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, emissive: 0x160600 });
  // Bake the colored patches that move together into one mesh. Keep the
  // arms separate so each can swing while both share the same geometry.
  const plush = new T.Mesh(mergeGeometries(body), mat);
  plush.name = 'Punch orangutan';
  const arm = new T.Mesh(mergeGeometries(arms), mat);
  for (const s of [-1, 1]) {
    const limb = s < 0 ? arm : arm.clone();
    limb.position.set(s * 0.144, 0.04, 0);
    plush.add(limb);
  }
  return plush;
}

export function attachPunchPlush(rig) {
  const { model, j } = rig;
  const toy = orangutan();
  model.add(toy);
  const left = new T.Vector3(), right = new T.Vector3(), inverse = new T.Matrix4();
  let cuddle = 0;
  return (p, t, end, won, clip, dt = 1 / 60) => {
    // A victory lap still needs one free hand. Only the two-handed
    // clips bring the toy in to the chest, even after combat stops.
    const hold = hugs.has(clip);
    // The remaining gap shrinks exponentially. Two half steps close the same
    // amount as one full step when the target stays put.
    cuddle += ((hold ? 1 : 0) - cuddle) * (1 - exp(-22 * dt));
    j.pawL.updateWorldMatrix(true, false);
    j.pawR.updateWorldMatrix(true, false);
    // The paw positions are in world space. Bring both into the toy’s parent
    // space before blending so the fighter’s scale and turn apply only once.
    inverse.copy(model.matrixWorld).invert();
    left.setFromMatrixPosition(j.pawL.matrixWorld).applyMatrix4(inverse);
    right.setFromMatrixPosition(j.pawR.matrixWorld).applyMatrix4(inverse);
    const speed = min(1, abs(p.walk ?? 0) * 0.34);
    const swing = 0.092 * sin(4 * t) + speed * 0.29 * sin(11 * t);
    const scale = 0.91 + 0.1 * cuddle;
    toy.scale.setScalar(scale);
    toy.position.copy(left).lerp(right, 0.5 * cuddle);
    toy.position.x -= 0.055 * (1 - cuddle);
    toy.position.y = max(0.286, toy.position.y - 0.151 * (1 - cuddle));
    toy.position.z += 0.053 - 0.134 * cuddle;
    toy.rotation.set(0.12 + (1 - cuddle) * swing, -0.78 + 0.13 * sin(t * 3.3), 0.1 + swing * 0.68);
    for (let i = 0; i < 2; i++) {
      const arm = toy.children[i];
      arm.rotation.set(-0.26 + (i ? -1 : 1) * swing, 0, (i ? 1 : -1) * (0.17 + 0.44 * cuddle + 0.6 * speed));
    }
  };
}
