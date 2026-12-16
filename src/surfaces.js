// Material treatment for Blender's vertex-colored articulated parts.
// Everything is local to its joint, so textures and the coat survive poses and replays.
import * as T from 'three';

const kindOf = (o) => o.material.name;
const jointOf = (o) => o.parent.name;
const vec = () => new T.Vector3();
// The pigment and coat tables use the numeric roster position in pets.js.
// Keep them in the same order when adding or moving a fighter.

// The portrait projection belongs only on the front of the skull. Use a coat
// pigment behind the ears so a spinning fighter never displays a second face.
const backPigment = [
  '#efdccc',
  '#dfb482',
  '#312732',
  '#c87c3e',
  '#c8ad96',
  '#796251',
  '#755555',
  '#513526',
  '#755e4b',
  '#c5874f',
  '#4d3829',
  '#f0ece8',
  '#242328',
  '#242127',
  '#302928',
  '#574638',
];
// Guard length, lift from the skin, scale of the undercoat and relative density.
// The long, soft breast of a Shiba and a penguin chick's down need different
// profiles from the close coat of the Oriental shorthair or Chihuahua.
const coats = [
  [0.0046, 0.46, 1.32, 0.73],
  [0.021, 0.19, 1.41, 0.69],
  [0.0076, 0.54, 1.08, 0.98],
  [0.045, 0.36, 0.83, 1.06],
  [0.0096, 0.62, 0.89, 1.08],
  [0.0066, 0.51, 1.13, 0.93],
  [0, 0, 1, 0],
  [0.061, 0.49, 0.71, 1.14],
  [0.0082, 0.57, 0.94, 1],
  [0.058, 0.342, 0.851, 1.17],
  [0.0064, 0.53, 1, 1],
  [0.061, 0.49, 0.72, 0.74], // Rumi's soft, curled guard coat
  [0.022, 0.22, 1.52, 0.86], // Barkleigh's close black-and-tan coat
  [0.045, 0.37, 1.02, 1.04], // Ratel's coarse mantle
  [0.053, 0.34, 0.92, 0.96], // Silverback
  [0.047, 0.41, 0.94, 1.12], // Macaque down
];
const bibPigment = [
  '#ecdbc5',
  '#eadcc9',
  '#eee6de',
  '#ebd8c4',
  '#e8dbd0',
  '#f5e3d4',
  '#694945',
  '#402a21',
  '#eee3da',
  '#f1c896',
  '#f4ede3',
  '#f6f3ee',
  '#242328',
  '#242127',
  '#302928',
  '#c4af91',
];

// Estimate short-range contact shadows in the bind pose. Each vertex owns one third
// of its adjacent surface area. Accumulate the solid angle of nearby surface patches
// in the normal hemisphere. Independent moving limbs stay in separate bake groups.
function contacts(meshes) {
  const groups = new Map();
  let total = 0;
  for (const o of meshes) {
    const joint = o.parent;
    const group = /^(eye|ear)[LR]$/.test(joint.name) ? joint.parent : joint;
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(o);
    total += o.geometry.attributes.position.count;
  }
  const pos = new Float32Array(total * 3),
    norm = new Float32Array(total * 3);
  const area = new Float32Array(total),
    shade = new Float32Array(total);
  const next = new Int32Array(total),
    cell = new Int32Array(total);
  const a = vec(),
    b = vec(),
    c = vec(),
    matrix = new T.Matrix4(),
    nmat = new T.Matrix3();
  // A cell is as wide as the shadow reach. Anything close enough to matter
  // lies in this cell or one of its 26 neighbors. Each map entry points to
  // the newest vertex in a chain, with next[] linking the rest of that cell.
  const grid = new Map();
  const steps = [];
  for (let x = -1; x <= 1; x++)
    for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) steps.push(x + y * 128 + z * 16384);
  const reach = 0.094,
    inv = 1 / reach;
  let start = 0;
  for (const [joint, list] of groups) {
    if (list.length === 1 && !['fur', 'face'].includes(kindOf(list[0]))) continue;
    const first = start,
      base = joint.matrixWorld.clone().invert();
    grid.clear();
    for (const o of list) {
      const g = o.geometry,
        { position, normal } = g.attributes;
      // Move all parts into their shared joint’s coordinates before comparing
      // positions. The inverse transpose keeps normals perpendicular to the
      // surface even if one of the parts has been stretched along an axis.
      matrix.multiplyMatrices(base, o.matrixWorld);
      nmat.getNormalMatrix(matrix);
      for (let i = 0; i < position.count; i++) {
        const j = i + start;
        a.fromBufferAttribute(position, i)
          .applyMatrix4(matrix)
          .toArray(pos, 3 * j);
        b.fromBufferAttribute(normal, i)
          .applyNormalMatrix(nmat)
          .toArray(norm, 3 * j);
        const key = Math.floor(a.x * inv) + 128 * Math.floor(a.y * inv) + 16384 * Math.floor(a.z * inv);
        cell[j] = key;
        next[j] = grid.get(key) ?? -1;
        grid.set(key, j);
      }
      const ix = g.index.array;
      for (let i = 0; i < ix.length; i += 3) {
        const A = start + ix[i],
          B = start + ix[i + 1],
          C = start + ix[i + 2];
        a.fromArray(pos, A * 3);
        b.fromArray(pos, B * 3);
        c.fromArray(pos, C * 3);
        // The cross product gives twice the triangle area. Each corner gets
        // one third of that area, which accounts for the divisor of six.
        const s = b.sub(a).cross(c.sub(a)).length() / 6;
        area[A] += s;
        area[B] += s;
        area[C] += s;
      }
      start += position.count;
    }
    for (let i = first; i < start; i++) {
      const k = i * 3,
        x = pos[k],
        y = pos[k + 1],
        z = pos[k + 2],
        nx = norm[k],
        ny = norm[k + 1],
        nz = norm[k + 2];
      let ao = 0;
      for (let n = 0; n < 27; n++) {
        for (let j = grid.get(cell[i] + steps[n]); j >= 0; j = next[j]) {
          const h = 3 * j,
            dx = pos[h] - x,
            dy = pos[h + 1] - y,
            dz = pos[h + 2] - z;
          const up = dx * nx + dy * ny + dz * nz;
          if (up <= 0.0005) continue;
          const d = dx * dx + dy * dy + dz * dz;
          if (d > reach * reach) continue;
          const facing = Math.abs(dx * norm[h] + dy * norm[h + 1] + dz * norm[h + 2]);
          ao +=
            ((((up * facing) / (d + 0.00002)) * area[j]) / (3.14159 * d + area[j])) *
            (1 - d * inv * inv);
        }
      }
      shade[i] = Math.max(0.33, 1 / (1 + ao * 1.65));
    }
    let off = first;
    for (const o of list) {
      const { color } = o.geometry.attributes;
      const strength = kindOf(o) === 'eye' ? 0.35 : kindOf(o) === 'face' ? 0.52 : 0.93;
      for (let i = 0; i < color.count; i++) {
        const q = 1 - strength * (1 - shade[off + i]);
        color.setXYZ(i, color.getX(i) * q, color.getY(i) * q, color.getZ(i) * q);
      }
      color.needsUpdate = true;
      off += color.count;
    }
  }
}

// Soft penumbra below the chin, attached to the rib cage and upper limbs.
// Face and body remain separate articulated parts during a dodge or head tilt.
function shadeNeck(meshes, model) {
  const head = model.getObjectByName('head-face');
  if (!head) return;
  const bounds = new T.Box3().setFromObject(head);
  const origin = bounds.getCenter(vec()),
    radius = bounds.getSize(vec()).x * 0.5;
  const center = head.worldToLocal(origin.clone());
  const v = vec();
  const nape = model.getObjectByName('nape');
  const rib = model.getObjectByName('rib');
  if (nape && rib) {
    // A short capsule between the skull base and sternum approximates the
    // moving throat where the two surfaces intersect. No depth pass required.
    const neck = { top: new T.Vector3(), base: new T.Vector3(), radius: new T.Vector3() };
    head.material.userData.neck = neck;
    head.onBeforeRender = (renderer, scene, camera, geometry, material) => {
      if (material !== head.material) return;
      neck.top.setFromMatrixPosition(nape.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      neck.base.setFromMatrixPosition(rib.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      const r = radius * head.matrixWorld.getMaxScaleOnAxis();
      neck.radius.set(1 / r, 0.69, 1.09);
    };
  }
  for (const o of meshes) {
    if (o.isSkinnedMesh) {
      // Track the skull in view space, so its soft occlusion follows head
      // turns and the neck crease opens up naturally when the chin lifts.
      const sphere = new T.Vector4();
      o.material.userData.chin = sphere;
      o.onBeforeRender = (renderer, scene, camera, geometry, material) => {
        if (material !== o.material) return;
        v.copy(center).applyMatrix4(head.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
        sphere.set(v.x, v.y, v.z, radius * head.matrixWorld.getMaxScaleOnAxis());
      };
      continue;
    }
    if (!/^(chest|arm[LR])$/.test(jointOf(o))) continue;
    const { position, color } = o.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld).sub(origin);
      const dx = (v.x - 0.04) / radius,
        dz = (v.z + 0.034) / radius;
      const mask = T.MathUtils.smoothstep(v.y / radius, -2.18, -0.62);
      const occlusion = mask * Math.exp(-0.93 * (dx * dx + dz * dz));
      color.setXYZ(
        i,
        color.getX(i) * (1 - 0.69 * occlusion),
        color.getY(i) * (1 - 0.72 * occlusion),
        color.getZ(i) * (1 - 0.64 * occlusion),
      );
    }
    color.needsUpdate = true;
  }
}

// A root can lie between vertices attached to different bones. Interpolate all
// three sets of weights, then retain and renormalize the strongest four just
// like the Blender skin. Each triangle's three vertices move as one hair.
function hairSkin(o) {
  const { skinIndex, skinWeight } = o.geometry.attributes;
  const joints = [],
    weights = [];
  const sums = new Float32Array(o.skeleton.bones.length);
  // At most three corners × four bones can contribute. Record their indices
  // so each root needs to clear only the sums it actually used.
  const touched = new Uint16Array(12);
  const best = new Uint16Array(4);
  const strongest = new Float32Array(4);
  let n = 0;
  function add(vertex, fraction) {
    for (let i = 0; i < 4; i++) {
      const weight = skinWeight.getComponent(vertex, i) * fraction;
      if (!weight) continue;
      const bone = skinIndex.getComponent(vertex, i);
      if (!sums[bone]) touched[n++] = bone;
      sums[bone] += weight;
    }
  }
  return {
    root(a, b, c, u, v, w, corners) {
      add(a, w);
      add(b, u);
      add(c, v);
      strongest.fill(0);
      while (n) {
        const bone = touched[--n];
        const value = sums[bone];
        sums[bone] = 0;
        if (value <= strongest[3]) continue;
        let k = 3;
        while (k > 0 && value > strongest[k - 1]) {
          best[k] = best[k - 1];
          strongest[k] = strongest[k - 1];
          k--;
        }
        best[k] = bone;
        strongest[k] = value;
      }
      const sum = strongest[0] + strongest[1] + strongest[2] + strongest[3];
      for (let i = 0; i < corners; i++) {
        for (let k = 0; k < 4; k++) {
          joints.push(best[k]);
          weights.push(strongest[k] / sum);
        }
      }
    },
    bind(geo, mat) {
      geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(joints, 4));
      geo.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4));
      const hair = new T.SkinnedMesh(geo, mat);
      hair.bindMode = o.bindMode;
      hair.bind(o.skeleton, o.bindMatrix);
      // The attached fur is visible whenever its parent is in frame.
      hair.frustumCulled = false;
      return hair;
    },
  };
}

// The harness compresses the coat in three bands and along the breast piece.
// Evaluate in the bind pose, before the ribs and shoulder blades move.
function rumiLength({ x, y, z }, head, ear, tail) {
  const smooth = T.MathUtils.smoothstep;
  if (ear) return 1.18;
  if (head) {
    if (z < 0.075) return 0.81;
    // Keep the shorter strands on the bridge away from the eyes, nose and lips.
    const eye = Math.hypot(Math.abs(x) - 0.103, (y - 0.182) * 1.25);
    const snout = Math.hypot(x, Math.max(0, Math.abs(y + 0.018) - 0.042));
    return (0.67 + 0.29 * smooth(y, 0.28, 0.43)) * smooth(Math.min(eye, snout - 0.018), 0.05, 0.112);
  }
  if (tail) return 1.52;
  const strap = Math.min(
    Math.abs((y - 1.09) * 0.84 + (z - 0.595) * 0.54),
    Math.abs((y - 0.942) * 0.87 + (z - 0.415) * 0.5),
    Math.abs((y - 0.848) * 0.13 + (z - 0.102) * 0.99),
    z > 0.14 ? Math.abs(x) - 0.027 : 1,
  );
  const free = 1 - smooth(y, 0.42, 0.5) * (1 - smooth(strap, 0.034, 0.075));
  return (0.25 + 0.75 * free) * (0.44 + 0.56 * smooth(y, 0.04, 0.24));
}

// Extra loft over the short undercoat. A low cheek fan blends into the bib,
// leaving the ears, brow and projected face clear. Kitty stands upright.
const catCoats = {
  0: { body: 0.32, cheek: 0.49, bib: 0.37, lift: 0.06 }, // Winstony
  2: { body: 0.56, cheek: 1.29, bib: 0.75, lift: 0.17 }, // Bender
  4: { body: 0.68, cheek: 1.46, bib: 0.92, lift: 0.22 }, // Grumpy
  5: { body: 0.49, cheek: 1.18, bib: 0.68, lift: 0.16 }, // Pop Cat
  8: { body: 0.58, cheek: 1.36, bib: 1.13, lift: 0.19 }, // Micky
  10: { body: 0.52, cheek: 1.27, bib: 0.83, lift: 0.18 }, // Kitty
};

// A small tapering fan of guard hairs follows the surface normal at each sample.
// Sample by surface area so details with dense topology do not sprout extra fur.
function guardHairs(o, id, rand, mobile) {
  const g = o.geometry,
    ix = g.index.array;
  const { position, normal, color, uv } = g.attributes;
  const joint = jointOf(o),
    head = joint === 'head' || kindOf(o) === 'face',
    ear = joint.startsWith('ear');
  if (joint === 'jaw') return;
  const [length, lift, , densityScale] = coats[id] ?? coats[2];
  const curly = id === 11;
  const sleek = id === 12;
  const golden = id === 9;
  const short = sleek || id === 0 || id === 1;
  const feline = catCoats[id];
  const cat = !ear && feline;
  let layer = 0;
  const pet = id <= 5 || (id >= 8 && id <= 12);
  const smooth = T.MathUtils.smoothstep;
  // Assign whole locks to three cumulative LODs. Interleave them over each
  // patch using a 20-strand cycle so changing quality thins every region.
  const base = [], middle = [], extra = [];
  let phase = 0;
  const density = (ear ? 2960 : head ? 5050 : 3630) * (mobile ? 0.35 : 1) * densityScale;
  if (!length) return;
  const skin = o.isSkinnedMesh ? hairSkin(o) : null;
  // Follow the actual curve of a curled Shiba tail or a cat's raised hook.
  // Neighboring bones define the comb in bind space, before any animation.
  const tails = [];
  if (skin) {
    const chain = o.skeleton.bones
      .map((bone, i) => ({ name: bone.name, i }))
      .filter(({ name }) => name.startsWith('tail'))
      .sort((a, b) => a.name.localeCompare(b.name));
    const centers = chain.map(({ i }) =>
      vec().setFromMatrixPosition(o.skeleton.boneInverses[i].clone().invert()),
    );
    chain.forEach(({ i }, j) => {
      const before = centers[Math.max(0, j - 1)], after = centers[Math.min(j + 1, chain.length - 1)];
      tails[i] = vec().subVectors(after, before).normalize();
    });
  }
  // Blend jaw displacement at each root, using the same live weights as the
  // expression rig. All vertices of a lock receive the same translation.
  const morphs = (g.morphAttributes.position || []).map((attr) => ({ attr, delta: [] }));
  const p = [],
    n = [],
    t = [],
    st = [];
  const a = vec(),
    b = vec(),
    c = vec(),
    root = vec(),
    shaft = vec(),
    side = vec(),
    tint = vec(),
    nw = vec(),
    curl = vec(),
    arc = vec(),
    point = vec();
  function vertex(v, f) {
    p.push(v.x, v.y, v.z);
    n.push(nw.x, nw.y, nw.z);
    t.push(tint.x * f, tint.y * f, tint.z * f);
  }
  function lerp(out, attr, A, B, C, u, v, w) {
    out.set(
      attr.getX(A) * w + attr.getX(B) * u + attr.getX(C) * v,
      attr.getY(A) * w + attr.getY(B) * u + attr.getY(C) * v,
      attr.getZ(A) * w + attr.getZ(B) * u + attr.getZ(C) * v,
    );
  }
  for (let i = 0; i < ix.length; i += 3) {
    const A = ix[i],
      B = ix[i + 1],
      C = ix[i + 2];
    a.fromBufferAttribute(position, A);
    b.fromBufferAttribute(position, B).sub(a);
    c.fromBufferAttribute(position, C).sub(a);
    const tail = skin ? tails[g.attributes.skinIndex.getX(A)] : null;
    const ruff = head && !ear ? 1 - smooth(a.y, -0.06, 0.19) : 0;
    // Spend the triangle budget on the cheek outline and the retriever's
    // visibly draping fringes, not underneath the chin or across the belly.
    const fringe = golden && (ear || (skin && (tail || a.z > 0.57 ||
      (a.y < 0.78 && a.y > 0.19 && normal.getZ(A) < -0.22))));
    const cheek = pet ? smooth(Math.abs(a.x), 0.04, 0.23) : 1;
    let coverage = 1 + ruff * 2.53 * cheek + (tail ? 0.48 : 0);
    if (golden) coverage *= fringe ? 0.48 : head ? 0.64 : 0.91;
    // Randomized rounding preserves density on tiny triangles. An expected
    // count of 0.2 produces one root about a fifth of the time. Always rounding
    // down would leave every such triangle bare.
    const count = Math.floor(point.crossVectors(b, c).length() * 0.5 * density * coverage + rand());
    for (let j = 0; j < count; j++) {
      let u = rand(),
        v = rand();
      // Fold the square of random samples into a triangle without clustering
      // roots near a corner. The same weights (w, u, v) place the root and
      // interpolate its pigment, bone weights and expression offsets.
      if (u + v > 1) {
        u = 1 - u;
        v = 1 - v;
      }
      const w = 1 - u - v;
      root.copy(a).addScaledVector(b, u).addScaledVector(c, v);
      if (!curly && head && root.z > 0.21 && Math.abs(root.x) < 0.334 && root.y < 0.411) continue;
      if (!head && root.y < (skin ? 0.038 : -0.398)) continue;
      if (skin && id === 13 && root.y < 0.116 && root.z > 0.69) continue;
      if (skin && (id === 14 || id === 15)) {
        // Keep the palms, soles and gorilla's central chest free of stray hairs.
        const gorilla = id === 14;
        if (root.y < (gorilla ? 0.15 : 0.125)) continue;
        if (root.y < (gorilla ? 0.236 : 0.6) && root.z > (gorilla ? 0.37 : 0.295)) continue;
        if (gorilla && root.z > 0.5 && Math.abs(root.x) < 0.26 && Math.abs(root.y - 0.95) < 0.25) continue;
      }
      const fleece = curly ? rumiLength(root, head, ear, tail) : 1;
      if (fleece < 0.07) continue;
      const { x, y, z } = root;
      let loft = 0, fan = 0, tuft = false;
      if (cat) {
        if (head) {
          // Winstony has a much narrower head and very short, fine guards.
          const sideFace = short ? smooth(Math.abs(x), 0.045, 0.165) : smooth(Math.abs(x), 0.13, 0.246);
          fan = sideFace * (1 - smooth(y, 0.105, 0.265)) * (1 - smooth(z, 0.145, 0.21));
          loft = cat.cheek * fan;
        } else if (tail) {
          loft = cat.body * 0.86;
        } else {
          fan = id === 10
            ? smooth(z, 0.035, 0.23) * smooth(y, 0.69, 1.12)
            : smooth(z, 0.26, 0.62) * smooth(y, 0.39, 0.67);
          loft = cat.body * smooth(y, 0.17, 0.63) + cat.bib * fan;
        }
        // Interleave curved locks with fine, single-triangle guard hairs.
        // An independent sequence keeps the existing strand roots and LODs.
        layer = (layer + 0.61803398875) % 1;
        tuft = layer < Math.min(0.48, 0.35 * loft);
      }
      const corners = curly ? 7 : fringe || tuft ? 5 : 3;
      skin?.root(A, B, C, u, v, w, corners);
      for (const { attr, delta } of morphs) {
        lerp(point, attr, A, B, C, u, v, w);
        if (!g.morphTargetsRelative) point.sub(root);
        for (let k = 0; k < corners; k++) delta.push(point.x, point.y, point.z);
      }
      lerp(nw, normal, A, B, C, u, v, w);
      nw.normalize();
      lerp(tint, color, A, B, C, u, v, w);
      // Face maps must also tint flyaways, including mixed-color ears and masks.
      if (uv && o.material.map && kindOf(o) === 'face') {
        const s = uv.getX(A) * w + uv.getX(B) * u + uv.getX(C) * v;
        const t = uv.getY(A) * w + uv.getY(B) * u + uv.getY(C) * v;
        for (let k = 0; k < corners; k++) st.push(s, t);
      }
      const ripple = Math.sin(43 * x + 19 * z - 15 * y) * Math.sin(20 * y + 17 * z);
      const lock = Math.sin(79 * x + 54 * y - 63 * z + ripple * 2.7);
      const mantle = T.MathUtils.smoothstep(y, 0.12, 0.76);
      const bib = mantle * T.MathUtils.smoothstep(z, 0.22, 0.74);
      // Feathering grows long behind the forelegs, on the lower chest, on
      // the breeches and along the underside of the retriever's plume.
      const under = smooth(-nw.y, -0.6, 0.75);
      const cuff = golden && skin ? smooth(-nw.z, 0, 0.89) * (1 - mantle) * smooth(y, 0.12, 0.37) : 0;
      let region = curly ? fleece
        : ear ? (golden ? 1.05 : 0.43)
        : head ? (short ? 0.45 : 0.52 + 0.72 * ruff)
        : tail ? (golden ? 0.74 + 1.55 * under : 0.94)
        : 0.45 + 0.38 * mantle + (golden ? 0.88 : 0.39) * bib + 1.17 * cuff;
      if (skin && pet) region *= 0.32 + 0.68 * smooth(y, 0.04, 0.18);
      region += loft * (tuft ? 1.1 : 0.86);
      const l = length * region * (0.64 + 0.58 * rand() + 0.22 * ripple + 0.12 * lock);
      let width = (0.00136 + 0.00154 * rand()) * (mobile ? 1.32 : 1) *
        (tuft ? (short ? 1.35 : 2.08) : short ? (cat ? 0.96 : 0.76) : fringe ? 1.44 : 1);
      // On a cropped coat a wide ribbon reads as a scale. Taper the
      // shortest hairs but keep the soft curved tufts at the cheeks and bib.
      if (feline) width = Math.min(width, l * (tuft ? 0.22 : 0.16));
      shaft.set(
        (rand() - 0.5) * 0.26 + 0.18 * ripple,
        (rand() - 0.5) * 0.26,
        (rand() - 0.5) * 0.29 + 0.12 * lock,
      );
      if (ear) shaft.y += golden || curly || sleek ? -0.91 : 0.75;
      else if (head) {
        shaft.x += x * 1.43;
        shaft.y += y - 0.235 - 0.41 * ruff;
        shaft.z -= 0.61;
      } else if (tail) {
        shaft.add(tail);
        if (golden || curly) shaft.y -= 0.47 + 1.04 * under;
      } else if (short && skin && id !== 1) {
        const saddle = T.MathUtils.smoothstep(y, 0.43, 0.96);
        shaft.multiplyScalar(0.53);
        shaft.y -= 1 - 0.83 * saddle;
        shaft.z -= 0.12 + 1.05 * saddle;
      } else if (skin) {
        // Lay the coat back along the ribs, then down toward the paws.
        const flank = T.MathUtils.smoothstep(y, 0.37, 1.13) * (1 - 0.86 * bib);
        shaft.x += x * (0.29 + 0.54 * bib);
        shaft.y -= 0.74 - 0.51 * flank;
        shaft.z -= (id === 10 || id === 14 || id === 15 ? 0.09 : 0.87) * flank;
        if (golden) {
          shaft.y -= 0.18 + 0.22 * ripple;
          shaft.z -= 0.46 * cuff;
        }
      }
      if (cat && fan) {
        // Sweep outward at the cheekbone, down and apart on the chest.
        shaft.x += x * fan * 1.42;
        shaft.y -= fan * (head ? 0.38 : 0.19);
      }
      // Project onto the skin first, then lift by a *bounded* amount.
      // Otherwise almost-normal guide vectors produce stiff radial spikes.
      shaft.addScaledVector(nw, -shaft.dot(nw));
      if (shaft.lengthSq() < 0.0001) {
        if (Math.abs(nw.x) < 0.9) shaft.set(1, 0, 0);
        else shaft.set(0, 1, 0);
        shaft.cross(nw);
      }
      shaft.normalize();
      curl.crossVectors(nw, shaft).normalize();
      // A spatially coherent bend gathers neighboring hairs into small locks.
      shaft.addScaledVector(curl, (short ? 0.06 : 0.18) * lock);
      const rise = cat ? lift + cat.lift * Math.min(1, loft * 1.8) : lift;
      shaft.addScaledVector(nw, rise * (0.65 + 0.54 * rand())).normalize().multiplyScalar(l);
      // The ribbon lies across the guide. Small independent rolls catch
      // light on the silhouette without leaving visible gaps at the roots.
      side.copy(curl).addScaledVector(nw, (rand() - 0.5) * 1.12).normalize().multiplyScalar(width);
      // Short, close-set fibers have less contrast. Anchor them just below
      // the skin so the new tips stay visible on the paws and forehead.
      const variation = 0.856 + 0.217 * rand() + 0.09 * ripple;
      tint.multiplyScalar(feline ? 0.5 + 0.5 * variation : variation);
      root.addScaledVector(nw, feline ? -0.05 * l : short ? -0.0006 : -0.0014);
      const triangles = phase < 9 ? base : phase < 16 ? middle : extra;
      // Since 9 and 20 are coprime, each phase occurs once per cycle.
      // Low draws 9 of the 20 locks, Medium draws 16 and Max draws all 20.
      phase = (phase + 9) % 20;
      const k = p.length / 3;
      if (fringe || tuft) {
        arc.copy(root)
          .addScaledVector(shaft, 0.51)
          .addScaledVector(curl, (0.098 * lock + 0.057 * ripple) * l)
          .addScaledVector(nw, (tuft ? 0.23 : 0.107) * l);
        vertex(point.copy(root).sub(side), 0.78);
        vertex(point.copy(root).add(side), 0.82);
        vertex(point.copy(arc).addScaledVector(side, -0.67), 1.01);
        vertex(point.copy(arc).addScaledVector(side, 0.67), 1.05);
        vertex(point.copy(root).add(shaft), 1.12);
        triangles.push(k, k + 1, k + 2, k + 2, k + 1, k + 3, k + 2, k + 3, k + 4);
        continue;
      }
      if (curly) {
        // Swept, tapering locks. Neighbouring roots bend together, then hook
        // back toward the coat. The ear and plume carry straighter fringes.
        const turn =
          l * (ear || tail ? 0.105 : 0.235) * (0.82 * lock + 0.52 * ripple + 0.51 * (rand() - 0.5));
        side.multiplyScalar(1.78);
        vertex(point.copy(root).sub(side), 0.7);
        vertex(point.copy(root).add(side), 0.75);
        arc
          .copy(root)
          .addScaledVector(shaft, 0.37)
          .addScaledVector(nw, l * 0.17)
          .addScaledVector(curl, -turn * 0.36);
        vertex(point.copy(arc).sub(side), 0.91);
        vertex(point.copy(arc).add(side), 0.98);
        arc
          .copy(root)
          .addScaledVector(shaft, 0.72)
          .addScaledVector(nw, l * 0.26)
          .addScaledVector(curl, turn * 0.62);
        vertex(point.copy(arc).addScaledVector(side, -0.65), 1.16);
        vertex(point.copy(arc).addScaledVector(side, 0.65), 1.08);
        vertex(
          point
            .copy(root)
            .add(shaft)
            .addScaledVector(nw, -l * 0.085)
            .addScaledVector(curl, turn * 1.48),
          0.99,
        );
        triangles.push(
          k,
          k + 1,
          k + 2,
          k + 2,
          k + 1,
          k + 3,
          k + 2,
          k + 3,
          k + 4,
          k + 4,
          k + 3,
          k + 5,
          k + 4,
          k + 5,
          k + 6,
        );
        continue;
      }
      triangles.push(k, k + 1, k + 2);
      vertex(point.copy(root).sub(side), 0.81);
      vertex(point.copy(root).add(side), 0.84);
      vertex(point.copy(root).add(shaft), 1.17);
    }
  }
  if (!p.length) return;
  const geo = new T.BufferGeometry();
  // A curved lock takes more triangles than a straight hair. Record counts
  // in indices so a quality change always ends at a complete lock.
  geo.setIndex(base.concat(middle, extra));
  geo.userData.coatCounts = {
    low: base.length,
    medium: base.length + middle.length,
    max: geo.index.count,
  };
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(t, 3));
  if (st.length) geo.setAttribute('uv', new T.Float32BufferAttribute(st, 2));
  if (morphs.length) {
    geo.morphTargetsRelative = true;
    geo.morphAttributes.position = morphs.map(({ delta }) => new T.Float32BufferAttribute(delta, 3));
  }
  // The light rakes across Barkleigh's dark saddle. Match the hair highlights
  // to the skin so individual guard hairs never turn into matte black flecks.
  const Hair = sleek && skin ? T.MeshStandardMaterial : T.MeshLambertMaterial;
  const mat = new Hair({
    vertexColors: true,
    side: T.DoubleSide,
    map: st.length ? o.material.map : null,
  });
  mat.name = 'wisp';
  mat.userData.petCutout = o.material.userData.petCutout;
  mat.userData.chin = o.material.userData.chin;
  mat.userData.neck = joint === 'head' ? o.material.userData.neck : null;
  mat.userData.petBack = joint === 'head' && kindOf(o) === 'face';
  const hair = skin ? skin.bind(geo, mat) : new T.Mesh(geo, mat);
  if (morphs.length) hair.morphTargetInfluences = o.morphTargetInfluences;
  hair.name = o.name + '-wisps';
  o.add(hair);
  style(mat, 'wisp', id);
}

// Cubic interpolation avoids discontinuities on the animated silhouette.
const noiseGLSL = `
  varying vec3 vLocalPet;
  float petHash(vec3 v) {
    v=fract(v*vec3(.1031,.1030,.0973));
    v+=dot(v,v.yzx+33.33);
    return fract((v.x+v.y)*v.z);
  }
  float petNoise(vec3 p) {
    vec3 i=floor(p),u=fract(p);
    u=u*u*(3.-2.*u);
    vec3 x=vec3(1.,0.,0.),y=x.yxz,z=x.yzx;
    vec2 a=vec2(mix(petHash(i),petHash(i+x),u.x),mix(petHash(i+y),petHash(i+y+x),u.x));
    vec2 b=vec2(mix(petHash(i+z),petHash(i+x+z),u.x),mix(petHash(i+y+z),petHash(i+vec3(1.)),u.x));
    return mix(mix(a.x,a.y,u.y),mix(b.x,b.y,u.y),u.z);
  }
`;

// The linear pale-coat atlas is relief, not pigment. Blender paints the animal's
// own markings into vertex colors. Blend the painted UV flow with three
// projections in the bind pose to avoid stretched fur over a shoulder or knee.
const coatMap = `
  vec3 groom = vLocalPet;
  float bib=smoothstep(.13,.71,groom.z)*smoothstep(.2,.79,groom.y);
  groom += .011 * sin(17. * groom.yzx + 21. * groom.zxy);
  groom += .0043 * sin(63. * groom.zxy - 34. * groom);
  float upper = smoothstep(.26,1.26,groom.y);
  float scale = petCoatScale;
  vec2 sideUV = vec2(groom.z-.77*upper*groom.y*(1.-bib),groom.y+.43*groom.z);
  vec2 frontUV = vec2(groom.x*(1.+.51*groom.y),groom.y+.32*abs(groom.x));
  vec3 mats = vec3(
    texture2D(map, sideUV * vec2(.254,.72)*scale).g,
    texture2D(map, groom.xz * vec2(.29,.66)*scale).g,
    texture2D(map, frontUV * vec2(.282,.79)*scale).g
  );
  // On pale cat flanks, favor the dominant grain. Multiple equally strong
  // projections crossing the atlas fibers can look like woven cloth.
  vec3 weights = mix(vCoatBlend, vCoatBlend*vCoatBlend, petCatCoat);
  vec3 blend = weights / max(.0001,dot(weights,vec3(1.)));
  float undercoat = texture2D(map, vMapUv * .35).g - .857;
  float grain = dot(mats,blend) - .857 + mix(.44,.16,petCatCoat) * undercoat;
  float ticking = petNoise(groom*vec3(68.,26.,57.)) - .5;
  float tickingWeight=mix(.199,.094,smoothstep(.87,1.32,scale));
  diffuseColor.rgb *= clamp(.94 + 3.16 * grain + tickingWeight*ticking, .39, 1.44);
`;

// fwidth estimates how far the texture coordinates change across one pixel.
// A large value means several curls may compete for that pixel and shimmer.
// Low-frequency bunches and winding ridges fill the gaps between actual locks.
// Fade fine ridges at distance, especially where the fur is foreshortened.
const ringlets = `
    vec3 wool = vLocalPet * vec3(22.,17.,22.);
    float relief = petNoise(wool*.64);
    wool += .27*sin(wool.yzx*1.94 + relief*4.) + .2*cos(wool.zxy*3.15);
    float tufts = petNoise(wool);
    float fidelity = 1.-smoothstep(.16,.61,length(fwidth(wool)));
    float curl = .34*(tufts-.5)+.115*sin(11.*tufts+5.*relief)*fidelity;
    float pale = smoothstep(.16,.58,max3(diffuseColor.rgb));
    float nap = pale*(.85+curl+.15*(relief-.5));
    diffuseColor.rgb *= 1.-pale+nap;
    vec2 ridges=clamp(vec2(dFdx(nap),dFdy(nap)),vec2(-.21),vec2(.21));
    normal=normalize(normal-vec3(ridges,0.));
`;

const treatment = {
  coat: `
    // Keep the fibers attached to the animated skin even through a twist.
    vec2 slope=vec2(dFdx(grain),dFdy(grain));
    normal=normalize(normal+vec3(clamp(slope*.79,vec2(-.125),vec2(.125)),0.));
    roughnessFactor=clamp(.911+.34*grain,.78,.98);`,
  fur: `
    vec3 flow=vLocalPet-vec3(0.,.19,.461);
    vec3 groom=flow*(.177+.382*inversesqrt(.032+dot(flow,flow)));
    groom+=.007*sin(flow.yzx*23.+flow.zxy*6.);
    float coat=petNoise(groom*24.)-.5;
    float hairs=petNoise(groom*153.)-.5;
    float fine=petNoise(groom*294.+11.)-.5;
    float px=length(fwidth(groom));
    float detail=1.-smoothstep(.005,.024,px);
    float variation=.186*coat+(.25+.175*detail)*hairs+.276*fine*detail;
    diffuseColor.rgb*=vec3(.898,.904,.915)*(1.+variation);
    normal=normalize(normal+vec3(hairs*.06,fine*.059,0.)*detail);`,
  face: `
    vec3 flow=vLocalPet-vec3(0.,.171,.419);
    vec3 groom=flow*(.183+.341*inversesqrt(.031+dot(flow,flow)));
    groom+=.005*sin(flow.yzx*23.+flow.zxy*6.);
    float coat=petNoise(groom*38.)-.5;
    float hairs=petNoise(groom*176.)-.5;
    float detail=1.-smoothstep(.004,.021,length(fwidth(groom)));
    diffuseColor.rgb*=.975+.126*coat+(.119+.153*detail)*hairs;
  `,
  cloth: `
    vec3 p=vLocalPet;
    float tuft=petNoise(p*164.)-.5;
    vec2 weave=vec2(p.x+p.z*.61,p.y-p.z*.26)*275.;
    float thread=sin(weave.x+weave.y)*sin(weave.x-weave.y);
    diffuseColor.rgb*=.93+.148*thread+.24*tuft;
    normal=normalize(normal+vec3(thread*.037,tuft*.091,0.));`,
  skin: `
    float stipple=petNoise(vLocalPet*143.)-.5;
    float tone=petNoise(vLocalPet*34.)-.5;
    diffuseColor.rgb*=1.+.32*stipple+.186*tone;
    normal=normalize(normal+vec3(stipple*.164,tone*.11,0.));
    roughnessFactor=clamp(roughnessFactor+stipple*.126,.25,.61);`,
  wisp: `
    if(!gl_FrontFacing)normal=-normal;`,
};

const velvet = `
  float edge=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.24);
  float up=smoothstep(-.87,.93,normal.y);
  vec3 rim=mix(vec3(1.,.735,.51),vec3(.78,.84,1.),normal.x*.5+.5);
  outgoingLight+=edge*(.22+.78*up)*rim*(.046+.194*sqrt(max(diffuseColor.rgb,vec3(0.))));
`;

const finish = {
  fur: '',
  face:
    velvet +
    `
    outgoingLight=mix(outgoingLight,diffuseColor.rgb+totalEmissiveRadiance,.165);
  `,
  cloth:
    velvet +
    `
    outgoingLight+=.02*vec3(.8,.8,1.)*up;
  `,
  skin:
    velvet +
    `
    outgoingLight+=vec3(.139,.05,.043)*smoothstep(.66,.96,normal.y);
  `,
  wisp: '',
  metal: `
    vec3 r=reflect(-normalize(vViewPosition),normal);
    float studio=.57*smoothstep(.11,.32,r.y)+.65*smoothstep(.62,.97,r.x);
    float strip=1.-smoothstep(.041,.097,abs(r.y-.07));
    outgoingLight+=diffuseColor.rgb*(.11+studio*.63+strip*.41);
  `,
  eye: `
    vec3 r=reflect(-normalize(vViewPosition),normal);
    float shine=smoothstep(.14,.61,r.y)*(1.-smoothstep(.61,.76,r.y));
    float edge=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
    outgoingLight+=vec3(.31,.55,.88)*(.087*shine+.108*edge);
    outgoingLight+=vec3(.026,.015,.009)*smoothstep(.62,.94,-r.y);
    outgoingLight+=vec3(.18,.27,.33)*pow(max(0.,dot(r,normalize(vec3(.37,.51,.72)))),65.);
  `,
};

const wet = `
  vec3 waterR=reflect(-normalize(vViewPosition),normal);
  float skyLight=smoothstep(.005,.72,waterR.y);
  float lightBox=pow(max(0.,dot(waterR,normalize(vec3(.61,.77,.51)))),26.);
  float shine=pow(max(0.,dot(waterR,normalize(vec3(-.34,.71,.48)))),74.);
  outgoingLight+=vec3(.052,.071,.102)*skyLight+vec3(.16,.18,.21)*lightBox+vec3(.32,.27,.22)*shine;
`;
const chinShade = `
  float skullDistance=length(vViewPosition+petSkull.xyz)/max(.001,petSkull.w);
  float pigment=smoothstep(.071,.41,max3(diffuseColor.rgb));
  outgoingLight*=mix(mix(vec3(.72,.66,.64),vec3(.53,.466,.437),pigment),
                     vec3(1.),smoothstep(.83,1.55,skullDistance));
`;

const throatBlend = `
  vec3 axis=petBase-petNape;
  vec3 relative=-vViewPosition-petNape;
  float u=clamp(dot(relative,axis)/max(.00001,dot(axis,axis)),0.,1.);
  vec3 outward=relative-axis*u;
  float distanceToRuff=length(outward)*petRadii.x-mix(petRadii.y,petRadii.z,u);
  float underside=(1.-smoothstep(-.066,.154+.24*petHide,vLocalPet.y))
                 *(1.-smoothstep(.11,.25+.12*petHide,vLocalPet.z));
  float ruff=underside*(1.-smoothstep(-.09,.34,distanceToRuff-.25*petHide));
  float cheek=smoothstep(.291,.419,abs(vLocalPet.x))*(1.-smoothstep(.103,.314,vLocalPet.z));
  ruff=max(ruff,.88*petHide*cheek);
  diffuseColor.rgb=mix(diffuseColor.rgb,petBib,ruff*(.65+.32*petHide));
  vec3 surface=outward*inversesqrt(max(.00001,dot(outward,outward)));
  normal=normalize(mix(normal,surface,ruff*.59));
`;
function style(mat, kind, id) {
  if (id === 7 && (kind === 'fur' || kind === 'face'))
    mat.color.multiplyScalar(kind === 'face' ? 1.28 : 1.19);
  if (kind === 'face') {
    mat.roughness = id === 6 ? 0.72 : id === 12 ? 0.71 : 0.99;
    mat.metalness = 0;
    if (mat.map) mat.map.colorSpace = T.SRGBColorSpace;
  }
  if (kind === 'metal') {
    mat.roughness = 0.275;
    mat.metalness = 0.6;
  }
  if (kind === 'eye') mat.roughness = 0.195;
  if (kind === 'skin') mat.roughness = id === 6 ? 0.306 : 0.433;
  if (kind === 'fur') mat.roughness = 0.936;
  const damp = id === 6 && kind === 'skin';
  const coat = kind === 'fur' && mat.map;
  const curly = id === 11 && (kind === 'fur' || kind === 'face');
  const sleek = id === 12 && (coat || (kind === 'wisp' && mat.isMeshStandardMaterial));
  if (sleek) mat.roughness = 0.57;
  mat.userData.coatScale = coats[id]?.[2] ?? 1;
  // Kitty's upright chest has a downward groom rather than a long saddle.
  mat.userData.uprightCoat = id === 10;
  const texture =
    (coat ? treatment.coat : (treatment[kind] ?? '')) +
    (curly ? ringlets : '') +
    (sleek && coat ? 'roughnessFactor=clamp(.57+.5*grain,.49,.74);' : '');
  const cutout = mat.userData.petCutout;
  const back = kind === 'face' || mat.userData.petBack;
  const mantle = back && id === 13;
  const chin = mat.userData.chin;
  const neck = mat.userData.neck;
  const after =
    '{\n' +
    finish[kind] +
    (damp ? wet : '') +
    (chin ? chinShade : '') +
    (neck ? 'outgoingLight*=1.-.31*ruff;' : '') +
    '\n}\n';
  // Three.js can share a compiled shader across many materials. Include
  // each choice that changes the GLSL text in the key. Values passed as
  // uniforms, such as coat scale, can vary without another compilation.
  mat.customProgramCacheKey = () =>
    'pet-surface-2-' +
    kind +
    (damp ? '-wet' : '') +
    (curly ? '-curls' : '') +
    (sleek ? '-satin' : '') +
    (cutout ? '-cutout' : '') +
    (back ? '-back' : '') +
    (mantle ? '-mantle' : '') +
    (coat ? '-fibers' : '') +
    (chin ? '-chin' : '') +
    (neck ? '-neck' : '');
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 vLocalPet;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvLocalPet=position;',
      );
    shader.fragmentShader =
      noiseGLSL +
      shader.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\n{\n' + texture + '\n}\n' + (neck ? throatBlend : ''),
        )
        .replace('#include <opaque_fragment>', after + '\n#include <opaque_fragment>');
    if (chin) {
      shader.uniforms.petSkull = { value: chin };
      shader.fragmentShader = 'uniform vec4 petSkull;\n' + shader.fragmentShader;
    }
    if (neck) {
      shader.uniforms.petNape = { value: neck.top };
      shader.uniforms.petBase = { value: neck.base };
      shader.uniforms.petRadii = { value: neck.radius };
      shader.uniforms.petBib = { value: new T.Color(bibPigment[id] ?? '#ddc3b4') };
      shader.uniforms.petHide = { value: id === 6 ? 1 : 0 };
      shader.fragmentShader =
        'uniform vec3 petNape,petBase,petRadii,petBib; uniform float petHide;\n' + shader.fragmentShader;
    }
    if (coat) {
      shader.uniforms.petCoatScale = { value: mat.userData.coatScale };
      shader.uniforms.petCatCoat = { value: catCoats[id] ? 1 : 0 };
      shader.vertexShader =
        'varying vec3 vCoatBlend;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvCoatBlend=normal*normal;',
        );
      shader.fragmentShader =
        'uniform float petCoatScale, petCatCoat; varying vec3 vCoatBlend;\n' +
        shader.fragmentShader.replace('#include <map_fragment>', coatMap);
    }
    if (cutout)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
          float edgeValue=max3(diffuseColor.rgb);
          if(edgeValue<.048)discard;
          diffuseColor.rgb=mix(vec3(.27,.126,.079),diffuseColor.rgb,smoothstep(.048,.163,edgeValue));`,
      );
    if (back) {
      shader.uniforms.petBackColor = { value: new T.Color(backPigment[id] ?? '#ad937a') };
      shader.fragmentShader =
        'uniform vec3 petBackColor;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
          float rear=1.-smoothstep(-.143,.059,vLocalPet.z);
          float jaw=(1.-smoothstep(-.128,.041,vLocalPet.y))*(1.-smoothstep(.087,.21,vLocalPet.z));
          rear=max(rear,.49*jaw);
          vec3 nape=petBackColor;
          ${mantle ? 'nape=mix(nape,vec3(.66,.62,.54),smoothstep(.184,.236,vLocalPet.y));' : ''}
          diffuseColor.rgb=mix(diffuseColor.rgb,nape,rear);
          #include <color_fragment>
        `,
        );
    }
  };
  mat.needsUpdate = true;
}

// Draw a prefix of the existing index buffer, never rebuild or reskin the coat.
export function setCoatQuality(root, quality) {
  root.traverse((o) => {
    const counts = o.geometry?.userData.coatCounts;
    if (counts) o.geometry.setDrawRange(0, counts[quality] ?? counts.max);
  });
}

export function dress(model, id) {
  // Each fighter has a private sequence of random numbers. Reloading the
  // same model at the same density reproduces its groom without advancing
  // any random choices in combat.
  let seed = 108233 + id;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const mobile = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
  const meshes = [],
    materials = new Set(),
    earCopies = new Map();
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    if (!o.isMesh || !Object.prototype.hasOwnProperty.call(finish, kindOf(o)) || !o.geometry.index) return;
    const attrs = o.geometry.attributes;
    if (!attrs.normal || !attrs.position) return;
    // Isolate the ears from the eye/neck shader. Only the paler ones can
    // safely drop the dark background without cutting out real markings.
    if (kindOf(o) === 'face' && jointOf(o).startsWith('ear') && o.material.map) {
      if (!earCopies.has(o.material)) earCopies.set(o.material, o.material.clone());
      o.material = earCopies.get(o.material);
      o.material.userData.petCutout = [0, 1, 3, 5].includes(id);
    }
    // glTF can omit an all-white vertex color set on an image-textured primitive.
    if (!attrs.color) {
      const neutral = new Uint8Array(3 * attrs.position.count).fill(255);
      o.geometry.setAttribute('color', new T.Uint8BufferAttribute(neutral, 3, true));
      o.material.vertexColors = true;
    }
    meshes.push(o);
    materials.add(o.material);
  });
  // Order matters. Contact shading modifies the original vertex colors and
  // shadeNeck installs the live head position. Build the hairs last so they
  // inherit both, and keep generated meshes out of the source traversal.
  contacts(meshes);
  shadeNeck(meshes, model);
  for (const mat of materials) style(mat, mat.name, id);
  for (const o of meshes)
    if (id !== 6 && ['fur', 'face'].includes(kindOf(o))) guardHairs(o, id, rand, mobile);
  return model;
}
