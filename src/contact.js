import { Box3, Vector3 } from 'three';

// A pushbox in combat.js keeps gameplay reach predictable. Two pets at the
// same pushbox distance can still have very different muzzles, or both lean
// into a jab. Fit soft volumes to the live pose without moving the hitboxes.
const profiles = new WeakMap();
const chest = { emmy: .21, enzo: .48, moo: .43, harambe: .47, punch: .25, pesto: .41 };
// Half the muzzle width in units of the exported face's horizontal radius.
const muzzleHalfWidth = { winstony: .36, barkleigh: .21 };

function volume(radius) {
  return { center: new Vector3(), rx: radius, ry: radius, rz: radius };
}

function fit(rig) {
  const { j, size } = rig;
  const head = j['head-face'];
  let profile = profiles.get(rig);
  if (!profile) {
    // The GLB bounds include the jaw at full stretch. Sample the closed
    // mesh once, so barking doesn't push the other animal across the floor.
    const box = new Box3().setFromBufferAttribute(head.geometry.attributes.position);
    const radius = size * (chest[rig.pet.id] ?? .36);
    profile = {
      origin: box.getCenter(new Vector3()),
      radii: box.getSize(new Vector3()).multiplyScalar(.48),
      parts: [volume(0), volume(radius), volume(radius * .73), volume(radius * .9)],
    };
    profiles.set(rig, profile);
  }
  const { origin, radii, parts } = profile;
  const [face, rib, neck, hips] = parts;
  // Only refresh these bone paths. World updates the entire scene once,
  // after both translations, for the camera, lights, skinning and effects.
  head.updateWorldMatrix(true, false);
  face.center.copy(origin).applyMatrix4(head.matrixWorld);
  const m = head.matrixWorld.elements;
  // Project each local ellipsoid axis through the head turn and rig scale.
  // Translation lives in the last matrix column and affects the center only.
  face.rx = Math.hypot(m[0] * radii.x, m[4] * radii.y, m[8] * radii.z);
  face.ry = Math.hypot(m[1] * radii.x, m[5] * radii.y, m[9] * radii.z);
  face.rz = Math.hypot(m[2] * radii.x, m[6] * radii.y, m[10] * radii.z);
  // On a rising strike the low, flat nose extends past the cheek oval.
  // Its two corners sit at (±width, -.7, 1) in local face radii. Project
  // both onto arena X so a pet turning toward the camera can still get close.
  const width = muzzleHalfWidth[rig.pet.id];
  if (width) {
    const tip = m[8] * radii.z - .7 * m[4] * radii.y;
    face.rx = Math.max(face.rx, Math.abs(tip) + Math.abs(m[0]) * width * radii.x);
  }
  // The silverback's squared-off lower jaw reaches beyond the oval.
  if (rig.pet.id === 'harambe') {
    face.center.y -= .065;
    face.ry += .065;
  }
  j.rib.getWorldPosition(rib.center);
  j.pelvis.getWorldPosition(hips.center);
  j.nape.getWorldPosition(neck.center).lerp(rib.center, .38);
  return parts;
}

function ease(t) {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
}

// Call between pose() and scene.updateMatrixWorld(). The animation owns
// fresh root transforms every frame, including the pivot offset of a flip.
export function separatePoses(rigs, players, dt, gain = 1) {
  const [a, b] = rigs;
  const dx = players[1].x - players[0].x;
  const gap = Math.abs(dx);
  if (gap >= 3 || gain <= 0) {
    a.contact = b.contact = 0;
    return;
  }

  const dy = a.y - b.y;
  const rise = ease((Math.abs(dy) - .3) / .57);
  if (rise) {
    // A close jump follows an arc behind the lower pet. Transfer separation
    // into depth before the fighters exchange sides, avoiding an X snap.
    const over = dy > 0 ? a : b;
    const under = dy > 0 ? b : a;
    // A celebration can start in mid-leap. Keep any depth already captured
    // in that initial pose and hand the pair over to its authored path.
    const arc = .86 * rise * ease((2.15 - gap) / 1.35);
    const depth = Math.max(0, arc - (under.z - over.z)) * gain;
    over.z -= depth;
    over.model.position.z -= depth;
  }
  const side = Math.sign(dx);
  let push = 0;
  if (rise < 1) {
    const first = fit(a), second = fit(b);
    // In the side view, heads passing just in front of one another still
    // read as overlapping. Favor clear silhouettes until a jump begins.
    const depthWeight = .16 + .84 * rise;
    // Solve along the stage axis. Allow a short animal under a tall one's
    // chin, and leave paws, ears and tails free for the authored strikes.
    for (const p of first) for (const q of second) {
      const y = (q.center.y - p.center.y) / (p.ry + q.ry);
      const z = (q.center.z - p.center.z) / (p.rz + q.rz);
      // A little vertical padding keeps a lowered muzzle out of the
      // shorter fighter's brow, including on the peak frame of an uppercut.
      const section = 1 - .82 * y * y - depthWeight * z * z;
      if (section <= 0) continue;
      const width = Math.sqrt(section) * (p.rx + q.rx);
      push = Math.max(push, width - side * (q.center.x - p.center.x));
    }
  }
  // Meet on the impact frame, then let the feet settle over a few frames.
  // The shared offset keeps the camera center stable and is zero at crossover.
  const old = Math.min(a.contact || 0, b.contact || 0);
  const shift = Math.max(push * .5 * (1 - rise ** 3), old * Math.exp(-30 * dt)) * ease(gap / .65) * gain;
  a.contact = b.contact = shift;
  a.x -= side * shift;
  a.model.position.x -= side * shift;
  b.x += side * shift;
  b.model.position.x += side * shift;
}
