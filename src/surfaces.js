// Material treatment for Blender's vertex-colored articulated parts.
// Everything is local to its joint, so textures and the coat survive poses and replays.
import * as T from 'three';

const kindOf = (o) => o.material.name;
const jointOf = (o) => o.parent.name;
const vec = () => new T.Vector3();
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
  const v = vec();
  for (const o of meshes) {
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

// A small tapering fan of guard hairs follows the surface normal at each sample.
// Sample by surface area so details with dense topology do not sprout extra fur.
function guardHairs(o, id, rand, mobile) {
  const g = o.geometry,
    ix = g.index.array;
  const { position, normal, color, uv } = g.attributes;
  const joint = jointOf(o),
    head = joint === 'head' || kindOf(o) === 'face',
    tail = joint === 'tail';
  if (joint === 'jaw') return;
  const density = (head ? 3630 : tail ? 3170 : 1950) * (mobile ? 0.51 : 1) * (id === 7 ? 1.37 : 1);
  const length = [0.021, 0.027, 0.027, 0.029, 0.034, 0.024, 0, 0.051][id] ?? 0.024;
  if (!length) return;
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
    const count = Math.floor(point.crossVectors(b, c).length() * 0.5 * density + rand());
    for (let j = 0; j < count; j++) {
      let u = rand(),
        v = rand();
      if (u + v > 1) {
        u = 1 - u;
        v = 1 - v;
      }
      const w = 1 - u - v;
      root.copy(a).addScaledVector(b, u).addScaledVector(c, v);
      if (head && root.z > 0.21 && Math.abs(root.x) < 0.334 && root.y < 0.411) continue;
      if (!head && root.y < -0.398) continue;
      lerp(nw, normal, A, B, C, u, v, w);
      nw.normalize();
      lerp(tint, color, A, B, C, u, v, w);
      // Face maps must also tint flyaways, including mixed-color ears and masks.
      if (uv && o.material.map) {
        const s = uv.getX(A) * w + uv.getX(B) * u + uv.getX(C) * v;
        const t = uv.getY(A) * w + uv.getY(B) * u + uv.getY(C) * v;
        st.push(s, t, s, t, s, t);
      }
      const l = length * (0.58 + 0.9 * rand()) * (head || tail ? 1 : 0.69);
      const width = (0.00113 + 0.00165 * rand()) * (mobile ? 1.24 : 1);
      shaft.set((rand() - 0.5) * 0.52, rand() * 0.44 - 0.37, rand() * 0.53 - 0.34);
      if (head) {
        shaft.x += root.x * 0.94;
        shaft.y += root.y - 0.42;
        shaft.z -= 0.39;
      } else if (tail) shaft.y += 0.36;
      shaft
        .addScaledVector(nw, 0.57 - shaft.dot(nw))
        .normalize()
        .multiplyScalar(l);
      side
        .set(rand() - 0.5, rand() - 0.5, rand() - 0.5)
        .cross(shaft)
        .normalize()
        .multiplyScalar(width);
      tint.multiplyScalar(0.765 + 0.305 * rand());
      root.addScaledVector(nw, -0.0024);
      vertex(point.copy(root).sub(side), 0.77);
      vertex(point.copy(root).add(side), 0.76);
      vertex(point.copy(root).add(shaft), 1.25);
    }
  }
  if (!p.length) return;
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(t, 3));
  if (st.length) geo.setAttribute('uv', new T.Float32BufferAttribute(st, 2));
  const mat = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    map: st.length ? o.material.map : null,
  });
  mat.name = 'wisp';
  mat.userData.petCutout = o.material.userData.petCutout;
  mat.userData.petBack = joint === 'head' && kindOf(o) === 'face';
  const hair = new T.Mesh(geo, mat);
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

const treatment = {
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
    float stipple=petNoise(vLocalPet*182.)-.5;
    float tone=petNoise(vLocalPet*24.)-.5;
    diffuseColor.rgb*=1.+.17*stipple+.084*tone;
    normal=normalize(normal+vec3(stipple*.051,tone*.022,0.));`,
  wisp: `
    if(!gl_FrontFacing)normal=-normal;`,
};

const velvet = `
  float edge=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.96);
  float up=smoothstep(-.87,.93,normal.y);
  vec3 rim=mix(vec3(1.,.56,.372),vec3(.34,.74,1.),normal.x*.5+.5);
  outgoingLight+=edge*(.39+.61*up)*rim*(.18+.33*sqrt(max(diffuseColor.rgb,vec3(0.))));
`;

const finish = {
  fur:
    velvet +
    `
    outgoingLight*=.974+.124*up;
    outgoingLight+=vec3(.168,.071,.046)*pow(max(0.,dot(normal,normalize(vec3(-1.,.75,-.24)))),4.1);
  `,
  face:
    velvet +
    `
    outgoingLight=mix(outgoingLight,diffuseColor.rgb+totalEmissiveRadiance,.24);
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
  wisp: velvet,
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
  outgoingLight+=vec3(.076,.119,.181)*skyLight+vec3(.21,.27,.38)*lightBox+vec3(.34,.28,.21)*shine;
`;
function style(mat, kind, id) {
  if (kind === 'face') {
    mat.roughness = id === 6 ? 0.72 : 0.99;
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
  const texture = damp ? treatment.skin : (treatment[kind] ?? '');
  const cutout = mat.userData.petCutout;
  const back = kind === 'face' || mat.userData.petBack;
  const after = '{\n' + finish[kind] + (damp ? wet : '') + '\n}\n';
  mat.customProgramCacheKey = () =>
    'pet-surface-1-' + kind + (damp ? '-wet' : '') + (cutout ? '-cutout' : '') + (back ? '-coat' : '');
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
          '#include <normal_fragment_maps>\n{\n' + texture + '\n}\n',
        )
        .replace('#include <opaque_fragment>', after + '\n#include <opaque_fragment>');
    if (cutout)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        '#include <map_fragment>\nif(max3(diffuseColor.rgb)<.086)discard;',
      );
    if (back) {
      shader.uniforms.petBackColor = { value: new T.Color(backPigment[id] ?? '#ad937a') };
      shader.fragmentShader =
        'uniform vec3 petBackColor;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
          float rear=1.-smoothstep(-.155,-.012,vLocalPet.z);
          diffuseColor.rgb=mix(diffuseColor.rgb,petBackColor,rear);
          #include <color_fragment>
        `,
        );
    }
  };
  mat.needsUpdate = true;
}

export function dress(model, id) {
  let seed = 108233 + id;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const mobile = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
  const meshes = [],
    materials = new Set(),
    earCopies = new Map();
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    if (!o.isMesh || !Object.hasOwn(finish, kindOf(o)) || !o.geometry.index) return;
    const attrs = o.geometry.attributes;
    if (!attrs.normal || !attrs.position) return;
    // Two light-colored pets' long ears extend into the dark sheet background.
    // Cut only the ear primitives, keeping dark pupils on the shared face atlas.
    if (id <= 1 && kindOf(o) === 'face' && jointOf(o).startsWith('ear') && o.material.map) {
      if (!earCopies.has(o.material)) earCopies.set(o.material, o.material.clone());
      o.material = earCopies.get(o.material);
      o.material.userData.petCutout = true;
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
  contacts(meshes);
  shadeNeck(meshes, model);
  for (const mat of materials) style(mat, mat.name, id);
  for (const o of meshes)
    if (id !== 6 && ['fur', 'face'].includes(kindOf(o))) guardHairs(o, id, rand, mobile);
  return model;
}
