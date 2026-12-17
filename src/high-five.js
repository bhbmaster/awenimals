import { Vector3, Quaternion, MathUtils, Matrix4 } from 'three';

// Staging marks in world units for a 1.2 radian, three-quarter turn.
// Leave room for the muzzle, then aim at the shorter partner's preferred
// height. The last column is the distance from the last joint to the pad.
// A penguin's mark is for the end of his flipper instead of a wrist.
const marks = {
  winstony: [1.08, 1.22, 0.077],
  emmy: [0.367, 0.90, 0.061],
  bender: [1.075, 0.99, 0.074],
  kabosu: [1.185, 1.06, 0.069],
  grumpy: [0.956, 0.85, 0.073],
  oatmeal: [1.064, 1.00, 0.072],
  moo: [1.15, 0.82, 0.122],
  pesto: [0.600, 0.96, 0.064],
  micky: [1.305, 1.14, 0.088],
  enzo: [1.497, 1.22, 0.097],
  kitty: [0.555, 1.28, 0.066],
  rumi: [0.957, 0.97, 0.050],
  barkleigh: [1.280, 1.14, 0.066],
  badger: [1.007, 0.87, 0.076],
  harambe: [1.480, 1.55, 0.109],
  punch: [0.705, 0.99, 0.092],
};
const mark = rig => marks[rig.pet.id] ?? marks.bender;

export function highFiveSpacing(left, right) {
  return [mark(left)[0], mark(right)[0]];
}

// Positive Z comes toward the camera. Keep Punch's toy in his left hand
// even on the side where his free hand starts behind his body.
export function highFiveDepth(rig) {
  if (rig.pet.id === 'emmy') return 0.28;
  return rig.pet.id === 'punch' ? 0.43 : 0;
}

const depth = 0.45;
const identity = new Quaternion();
const freeArm = ['armR', 'elbowR', 'wristR', 'pawR'];
const { smoothstep, clamp } = MathUtils;
const goal = new Vector3(), axis = new Vector3(), pole = new Vector3();
const upper = new Vector3(), lower = new Vector3(), hand = new Vector3();
const bend = new Vector3(), reach = new Vector3(), fingers = new Vector3();
const inverse = new Matrix4(), basis = new Matrix4();
const palm = new Quaternion(), delta = new Quaternion(), rotation = new Quaternion();
const up = new Vector3(), across = new Vector3();

// The exported joint controls are siblings in the same coordinate system.
// Blend the rotation of each link, then rebuild its child's position. A
// straight lerp of the positions would shrink the limb halfway through.
function swing(bone, segment, to, weight) {
  const length = segment.length();
  delta.identity().slerp(rotation.setFromUnitVectors(segment.normalize(), to.normalize()), weight);
  bone.quaternion.premultiply(delta);
  return segment.applyQuaternion(delta).multiplyScalar(length);
}

function reachFor(rig, d, height, weight) {
  const { j, pet } = rig;
  // world.js mirrors the model across local X when it faces left.
  const side = pet.id === 'punch' ? 'R' : 'L';
  const hind = pet.id === 'emmy';
  const arm = j[(hind ? 'foot' : 'arm') + side];
  const elbow = j[(hind ? 'shin' : 'elbow') + side];
  const wrist = j[(hind ? 'hock' : 'wrist') + side];
  const paw = j[(hind ? 'toe' : 'paw') + side];
  const digits = j['digits' + side];
  if (pet.id === 'kitty') {
    // The dancer's free paw is already waving forward. Fold it out of
    // the way while the other one swings in to make contact.
    delta.setFromAxisAngle(across.set(1, 0, 0), 1.04 * smoothstep(weight, 0, 0.55));
    for (const name of freeArm) {
      const part = j[name];
      if (part !== j.armR)
        part.position.sub(j.armR.position).applyQuaternion(delta).add(j.armR.position);
      part.quaternion.premultiply(delta);
    }
  }
  // Raise the pad on its own side before reaching out. A direct swing to
  // the contact mark makes the extended toes cross the center on the way.
  const draw = pet.id === 'pesto' ? 0 : 0.18 * Math.sin(Math.PI * weight);
  goal.set(-d * (mark(rig)[2] + draw), height, depth);
  // Curled fingers sit below the canine and feline toes in pad space.
  if (pet.id === 'kitty' || pet.id === 'harambe') goal.y += 0.063;
  if (pet.id === 'punch') goal.y += 0.035;
  if (pet.id === 'pesto') {
    // The wing tip blends 82% flipper with 18% torso. Aim through the
    // plane by the measured bind-pose drag so the *skin* meets the paw.
    goal.x += d * 0.248;
    goal.y += 0.198;
  }
  // Emmy's hind joints live under the somersault control. Transform into
  // the actual parent frame so the hop, lean and model scale count once.
  arm.parent.updateWorldMatrix(true, false);
  inverse.copy(arm.parent.matrixWorld).invert();
  goal.applyMatrix4(inverse);
  if (pet.id === 'pesto') {
    // Pesto's wing is a single control. Rotate the actual tip about its
    // socket, allowing the same slight shoulder glide as a reaching paw.
    upper.set(-0.211, -0.734, -0.197).applyQuaternion(arm.quaternion);
    goal.sub(arm.position);
    const glide = clamp(goal.length() - upper.length(), -0.065, 0.065);
    arm.position.addScaledVector(goal.normalize(), glide * weight);
    swing(arm, upper, goal, weight);
    return;
  }

  // Turn the sole toward the partner, toes up. Construct the axes in
  // parent space since the mirror reflection isn't itself a rotation.
  across.set(-d, 0, 0).transformDirection(inverse);
  up.set(0, 1, 0).transformDirection(inverse);
  palm.setFromRotationMatrix(basis.makeBasis(axis.crossVectors(across, up), across, up));
  if (wrist) {
    hand.subVectors(paw.position, wrist.position);
    delta.copy(palm).multiply(rotation.copy(wrist.quaternion).invert());
    goal.sub(reach.copy(hand).applyQuaternion(delta));
  }
  const end = wrist ?? paw; // Moo has no separate wrist control.
  upper.subVectors(elbow.position, arm.position);
  lower.subVectors(end.position, elbow.position);
  const a = upper.length(), b = lower.length();
  axis.subVectors(goal, arm.position);
  const distance = axis.length();
  axis.normalize();
  // As in a stride, the shoulder can glide forward a little along the
  // ribs. Cap that glide for short legs and keep actual bones rigid.
  const slide = clamp(distance - a - b + 0.009, 0, 0.09);
  arm.position.addScaledVector(axis, weight * slide);
  const c = clamp(distance - slide, Math.abs(a - b) + 1e-5, a + b - 1e-5);
  // Project the elbow onto the shoulder-to-wrist line by the cosine rule.
  const along = (a * a + c * c - b * b) / (2 * c);
  // The raised stifle bends up. The other animals let their elbow hang
  // below the shoulder. A slight outward bias keeps it clear of the ribs.
  pole.set(0, hind ? 1 : -1, 0.38).transformDirection(inverse);
  pole.addScaledVector(axis, -pole.dot(axis)).normalize();
  bend.copy(axis).multiplyScalar(along).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)));
  reach.copy(axis).multiplyScalar(c).sub(bend);

  if (digits) {
    delta.copy(palm).multiply(rotation.copy(paw.quaternion).invert()).slerp(identity, 1 - weight);
    digits.quaternion.premultiply(delta);
    fingers.subVectors(digits.position, paw.position).applyQuaternion(delta);
  }
  paw.quaternion.slerp(palm, weight);
  if (wrist) {
    delta.copy(wrist.quaternion).invert();
    wrist.quaternion.slerp(palm, weight);
    hand.applyQuaternion(delta.premultiply(wrist.quaternion));
  }
  elbow.position.copy(arm.position).add(swing(arm, upper, bend, weight));
  end.position.copy(elbow.position).add(swing(elbow, lower, reach, weight));
  if (wrist) paw.position.copy(wrist.position).add(hand);
  if (digits) digits.position.copy(paw.position).add(fingers);
}

// Apply after both idle poses and root placements but before drawing. u is
// normalized over 1.2 s. The brief hold lets the pads meet even at low FPS.
export function highFive(left, right, u) {
  if (!(u > 0 && u < 1)) return;
  const weight = smoothstep(u, 0, 0.47) * (1 - smoothstep(u, 0.53, 1));
  // The upright dancer cannot reach floor-level pads without kneeling.
  const floor = left.pet.id === 'kitty' || right.pet.id === 'kitty' ? 0.936 : 0;
  const height = Math.max(floor, Math.min(mark(left)[1], mark(right)[1]));
  reachFor(left, 1, height, weight);
  reachFor(right, -1, height, weight);
  // The display only needs the height of the shared contact target.
  return height;
}
