import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeArena, stages } from './arenas.js';
import { dress } from './surfaces.js';
import { Lighting } from './lighting.js';
import { Focus } from './focus.js';
import { Effects } from './fx.js';
import { Love } from './love.js';
import { pets } from './pets.js';
import { clamp, specials } from './combat.js';

const { sin, cos, exp, abs, PI, max, min } = Math;
const sat = (x) => clamp(x, 0, 1),
  blend = (x, y, t) => x + (y - x) * t;
const ease = (a, b, x) => {
  let u = sat((x - a) / (b - a));
  return u * u * (3 - 2 * u);
};
const pulse = (x, a, b, c, d) => ease(a, b, x) * (1 - ease(c, d, x));
const eyes = [
  [259, 228, 407, 228, 34, 24],
  [205, 300, 426, 300, 32, 30],
  [220, 282, 407, 286, 43, 36],
  [273, 277, 438, 267, 31, 22],
  [221, 290, 427, 291, 41, 27],
  [243, 279, 416, 273, 40, 31],
  [165, 199, 479, 199, 22, 31],
  [219, 207, 440, 210, 19, 24],
  [243, 314, 414, 294, 37, 27],
];
function expression(mesh, id, amount) {
  const landmarks = pets[id].eyes ?? eyes[id];
  if (!mesh || !landmarks) return;
  const mat = mesh.material;
  const compile = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + '-eyelid';
  mat.onBeforeCompile = (s, r) => {
    compile(s, r);
    const [x, y, z, w, rx, ry] = landmarks;
    s.uniforms.blink = amount;
    s.uniforms.centers = { value: new T.Vector4(x, y, z, w) };
    s.uniforms.radiusE = { value: new T.Vector2(rx, ry) };
    s.uniforms.rectE = {
      value: new T.Vector4(mat.map.offset.x, mat.map.offset.y, mat.map.repeat.x, mat.map.repeat.y),
    };
    s.fragmentShader =
      'uniform vec4 centers,rectE;uniform vec2 radiusE;uniform float blink;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec2 coord=(vMapUv-rectE.xy)/rectE.zw*627.;
      vec2 eye=coord.x<325.?centers.xy:centers.zw;
      vec2 q=(coord-eye)/radiusE;
      float curve=q.y-.214*(1.-q.x*q.x);
      float closed=smoothstep(.015,.81,blink);
      float area=(1.-smoothstep(.949,1.26,length(q)))*closed;
      vec4 shaded=texture2D(map,vMapUv);
      vec2 folded=vec2(q.x*.94,sign(curve)*(1.55-.42*abs(curve)));
      vec2 lid=vMapUv+(folded-q)*radiusE/627.*rectE.zw;
      vec4 shut=texture2D(map,lid);
      shut.rgb*=.115+.885*smoothstep(.032,.162,abs(curve));
      diffuseColor*=mix(shaded,shut,area);
    `,
      );
  };
}
async function loadPet(p) {
  const pet = p.pet,
    id = p.id;
  const bytes = Uint8Array.from(atob(files.models[pet.id]), (c) => c.charCodeAt(0));
  const unpack = new Response(
    new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),
  ).arrayBuffer();
  const [raw, map] = await Promise.all([
    unpack,
    new T.TextureLoader().loadAsync(files.images[pet.portrait || 'roster' + (id >> 2) + '.webp']),
  ]);
  const root = (await new GLTFLoader().parseAsync(raw, '')).scene;
  map.flipY = false;
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  if (!pet.portrait) {
    map.offset.set((id % 2) * 0.5, id % 4 >= 2 ? 0.5 : 0);
    map.repeat.set(0.5, 0.5);
  }
  root.traverse((m) => {
    if (m.material?.name === 'face') m.material.map = map;
  });
  dress(root, id);
  const meshes = {},
    blink = { value: 0 },
    mats = new Set();
  root.traverse((o) => {
    o.layers.set(1);
    if (o.name) {
      meshes[o.name] = o;
      o.userData.home = o.position.clone();
    }
    if (o.material?.emissive) mats.add(o.material);
  });
  expression(meshes['head-face'], id, blink);
  root.scale.setScalar(pet.size);
  return { model: root, j: meshes, mats, map, blink, loaf: 0, rot: p.dir, step: 0, x: 0, y: 0, z: 0 };
}

// Layer authored motion beats over gait, airborne motion, guard and contacts.
function pose(r, p, t, dt, intro, end, won) {
  const { j, model } = r,
    id = p.id,
    d = p.dir,
    em = id === 1,
    pen = id === 7,
    hip = id === 6,
    micky = id === 8;
  const done = end >= 0,
    snuggle = done ? ease(0.6, 1.74, end) : 0,
    rest = done ? ease(2.4, 3.7, end) : 0;
  const sleep = won ? 0 : rest;
  const move = done ? null : p.move,
    n = move?.name || '',
    u = move ? move.age / move.dur : 0;
  const beat = move ? pulse(move.age, 0, move.start, move.start + 0.04, move.dur) : 0;
  const running = abs(p.walk) > 0 || p.dash > 0,
    run = done ? 0 : running ? 1 : 0;
  const airborne = done ? 0 : sat(p.y * 4.3);
  const block = p.guard && !done ? 1 : 0;
  const hurt = done ? 0 : sat(p.stun * 7),
    struck = done ? 0 : sat(p.flash * 7);
  const wind = move ? sin(PI * sat(move.age / move.start)) : 0;
  const squish = (micky ? 1 : 0.55) * block;
  const lean = done
    ? snuggle * (won ? 0.43 : 1)
    : max(
        squish,
        micky && !running && !airborne && !move && !hurt ? 0.43 : 0,
        micky && n === 'meow' ? 1 : 0,
      );
  r.loaf = blend(r.loaf, lean, 1 - exp(-dt * 16));
  const loaf = r.loaf;
  r.step += dt * (hip ? 23 : em ? 19 : pen ? 12 : 16) * (p.walk * d >= 0 ? 1 : -1);
  const gait = sin(r.step) * run,
    walkLift = abs(gait) * 0.071;
  const beatTime = (t + id * 0.51) % 4.15;
  const look =
    pulse(beatTime, 0.08, 0.41, 1.52, 1.82) *
    (intro > 0 ? 1.12 : !move && !running && !hurt && !block ? 0.83 : 0);
  const breath = sin(3.54 * t + id) * 0.014;
  const attack = move && !specials.has(n) ? beat : 0;
  const push = ['rush', 'blitz', 'leap', 'dive'].includes(n) ? sin(PI * u) : 0;
  const squeak = ['loud', 'honk', 'meow', 'stun', 'pop'].includes(n) ? beat : 0;
  const jump = (em || n === 'upper' ? 0.189 : 0.074) * attack;
  const twirl = n === 'leap' || n === 'slap' ? 2 * PI * ease(0.04, 0.93, u) : 0;
  const tempo = [7.6, 12.1, 6.3, 8.2, 4.2, 13.5, 10.4, 5.6, 5.2][id] ?? 8;
  const nod = snuggle * (won ? sin((end - 1.18) * tempo) * (micky ? 0.052 : 0.095) : 0.061);
  r.rot = blend(r.rot, d, 1 - exp(-dt * 25));
  const side = r.rot;
  const front = em || pen ? 0.674 : 1.065;
  const yaw = front * side * (1 - 0.505 * snuggle) + twirl;
  model.rotation.set(0, yaw, 0);
  let px = p.x - side * (em ? 0.04 : 0.154) + side * (attack * 0.191 + push * 0.095 - wind * 0.124);
  let py = p.y + walkLift + jump + (em && n === 'blitz' ? 0.246 * abs(sin(u * PI * 3)) : 0);
  if (done) {
    const pad = micky ? 0.146 : hip ? 0.085 : pen ? -0.077 : 0;
    px = blend(px, -d * ((won ? 0.59 : 0.55) + pad), ease(0.13, 1.51, end)) + nod * d * 0.51;
    py = blend(p.y, 0, ease(0, 0.52, end)) + (won ? sin(PI * ease(0.61, 1.54, end)) * 0.42 : 0);
  }
  r.x = px;
  r.y = py;
  r.z = done ? (won ? -0.06 : 0.12) * snuggle : 0;
  model.position.set(px, py, r.z);
  const lower = loaf * (pen ? 0.18 : em ? 0.286 : hip ? 0.196 : 0.331);
  const tilt = (n === 'upper' ? -1 : 1) * attack;
  const torso = j.chest;
  torso.position.y =
    torso.userData.home.y + breath - lower - 0.052 * wind + 0.05 * struck + 0.035 * snuggle;
  torso.rotation.set(
    0.115 * run +
      0.132 * tilt -
      0.203 * struck +
      0.13 * loaf -
      0.18 * push +
      (n === 'slam' ? 0.67 * beat : 0) +
      0.055 * gait,
    0,
    (pen ? 0.151 : 0.05) * gait + 0.073 * sin(t * 14) * hurt + 0.04 * nod,
  );
  torso.scale.set(1 + 0.09 * loaf, 1 + 0.012 * sin(t * 3.54) - 0.072 * loaf, 1);
  const h = j.head;
  const hYaw = [0.47, 0.38, 0.46, 0.22, 0.42, 0.43, 0.49, 0.62, 0.44][id] ?? 0.43;
  let pitch =
    -0.038 +
    0.068 * cos(t * 2.8) -
    0.147 * squeak -
    0.14 * struck +
    0.093 * attack +
    0.143 * block +
    sleep * 0.31;
  let turn = hYaw - 0.34 * look + 0.26 * push + 0.16 * attack + 0.067 * sin(t * 1.87),
    roll = 0.036 * sin(t * 2.3);
  if (id === 0) {
    pitch += 0.12 * look - 0.31 * pulse(beatTime, 1.53, 1.97, 2.1, 2.59);
    turn -= p.charge * 0.62;
  }
  if (em) {
    turn -= 0.32 * look;
    pitch -= 0.19 * look;
    roll += 0.1 * look + 0.14 * sin(u * 18);
  }
  if (id === 2) {
    roll += 0.245 * (look + beat);
    turn -= 0.33 * (look + squeak);
  }
  if (id === 3) {
    roll -= 0.25 * look;
    pitch += 0.02;
  }
  if (id === 4) pitch -= 0.21 * look;
  if (id === 5) {
    pitch -= 0.25 * look;
    turn += 0.15 * sin(t * 7) * look;
    pitch += 0.09 * sin(29 * t) * look;
  }
  if (hip) {
    turn += 0.26 * gait + 0.24 * push;
    pitch -= 0.12 * run;
  }
  if (pen) pitch += 0.037;
  if (micky) {
    roll += 0.063;
    pitch -= 0.303 * squeak;
    turn -= 0.11 * loaf;
  }
  if (n === 'nova') {
    pitch += 0.25 * wind - 0.22 * beat;
    turn -= 0.23 * wind;
  }
  if (done && won) {
    // Each winner has a different way of settling in for a cuddle.
    if (em) py += 0.12 * abs(sin(end * 9)) * pulse(end, 1, 1.6, 2.9, 3.44);
    if (id === 2) roll += snuggle * 0.22;
    if (id === 3) roll -= snuggle * 0.21;
    if (id === 4) pitch -= 0.16 * snuggle;
    if (id === 5) pitch += 0.13 * snuggle * sin(14 * end);
    if (hip) pitch += 0.14 * snuggle;
    if (em) {
      r.y = py;
      model.position.y = py;
    }
  }
  if (done) {
    turn = blend(turn, won ? 0.31 : 0.13, snuggle);
    roll += snuggle * (won ? -0.155 : 0.236) + nod;
    pitch += nod;
  }
  h.rotation.set(pitch, (turn - front * (1 - 0.505 * snuggle)) * side, roll * d);
  h.position.y = h.userData.home.y + 0.019 * sin(t * 3.77) + 0.055 * squeak - 0.05 * loaf + 0.018 * nod;
  h.position.z = h.userData.home.z + 0.041 * attack + 0.038 * snuggle + 0.012 * run;
  const eyelid = pulse((t + id * 0.3) % 3.14, 0, 0.071, 0.115, 0.206);
  r.blink.value = max(
    sleep,
    eyelid,
    won ? snuggle * 0.82 : 0,
    0.77 * struck,
    id === 0 ? look * 0.38 : 0,
  );
  if (j.tail)
    j.tail.rotation.set(
      0.11 * sin(t * 4) + loaf * 0.55,
      0.55 * sin(t * 3) + 0.17 * gait,
      -0.08 * sin(t * 5),
    );
  for (const [s, l] of [
    [-1, 'L'],
    [1, 'R'],
  ]) {
    const ear = j['ear' + l],
      a = j['arm' + l],
      f = j['foot' + l];
    if (ear)
      ear.rotation.z =
        -s * (0.08 * sin(5 * t + s) + 0.25 * hurt + (id === 0 && s < 0 ? 0.4 * look : 0) + 0.25 * sleep);
    const lead = s * d < 0,
      active = (n === 'cross' ? !lead : lead) || ['heavy', 'upper', 'air', 'dive'].includes(n);
    const swipe = active ? attack : 0;
    const tuck = em ? 0 : loaf;
    a.rotation.set(
      -gait * 0.42 * s -
        airborne * 0.89 -
        swipe * (n === 'upper' ? 2.18 : 1.43) -
        snuggle * (won && !lead ? 1.34 + nod * 0.68 : 0.21) -
        (n === 'nova' ? beat * 1.71 : 0.0) +
        0.65 * tuck,
      0,
      s *
        (pen
          ? 0.4 * run + 0.68 * beat + 0.42 * look * (s < 0)
          : 0.144 * hurt + 0.23 * swipe + 0.14 * airborne),
    );
    if (em) a.rotation.set(-0.13 - 0.085 * gait, 0, -s * 0.13);
    a.scale.y = 1 - tuck * 0.407 + 0.088 * swipe;
    if (won && !lead && !em) {
      a.rotation.z += s * snuggle * 0.147;
      a.rotation.y -= d * snuggle * 0.096;
      a.scale.y += snuggle * 0.123;
    }
    a.position.x = a.userData.home.x * (1 - 0.58 * tuck);
    a.position.y = a.userData.home.y + max(0, gait * s) * 0.077;
    f.position.y =
      f.userData.home.y - (em ? 0.22 : hip ? 0.16 : 0.26) * loaf + 0.077 * max(0, -gait * s);
    f.rotation.x = gait * s * 0.427 + airborne * 0.52 - 0.36 * loaf;
    f.scale.y = 1 - loaf * 0.352;
  }
  for (const mat of r.mats) {
    mat.emissive.set(p.parry > 0 ? 0x73dfff : p.purr > 0 ? 0xffae36 : 0xff6229);
    mat.emissiveIntensity = done
      ? 0
      : struck * 0.54 + (p.parry > 0 ? 0.22 : p.purr > 0 ? 0.09 + 0.035 * sin(14 * t) : 0);
  }
}
export class World {
  constructor(canvas) {
    this.r = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.r.setPixelRatio(min(1.65, devicePixelRatio));
  }
  async start(match, stage) {
    this.clear();
    const scene = (this.scene = new T.Scene()),
      camera = (this.cam = new T.PerspectiveCamera(32, 1, 0.06, 91));
    this.match = match;
    this.t = 0;
    this.cx = 0;
    this.cz = max(6.35, 5.85 / ((innerWidth / innerHeight) * 0.533));
    this.jolt = 0;
    this.w = 0;
    this.h = 0;
    this.stage = makeArena(stage);
    this.stage.group.name = stages[stage].name;
    scene.add(this.stage.group);
    scene.background = this.stage.background;
    scene.fog = this.stage.fog;
    this.lights = new Lighting(scene, camera, stage);
    this.focus = new Focus(this.r, scene, camera);
    this.fx = new Effects(scene);
    this.love = new Love(scene);
    this.rigs = await Promise.all(match.players.map(loadPet));
    for (const r of this.rigs) scene.add(r.model);
    this.render(0, 1.5, -1);
  }
  event(type, p, detail) {
    this.fx.onEvent(type, p, detail);
    if (type === 'hit') this.jolt = detail.power >= 12 ? 0.058 : 0.029;
    if (type === 'parry') this.jolt = 0.027;
  }
  render(dt, intro, end) {
    const { cam, scene, match, rigs } = this;
    const width = innerWidth,
      height = innerHeight;
    if (this.w !== width || this.h !== height) {
      this.r.setSize(width, height, false);
      cam.aspect = width / height;
      cam.updateProjectionMatrix();
      this.w = width;
      this.h = height;
    }
    const done = end >= 0,
      t = (this.t += dt);
    const [a, b] = match.players;
    const mid = (a.x + b.x) * 0.5,
      dist = abs(a.x - b.x);
    const close = done ? ease(0.14, 1.68, end) : 0;
    const air = max(a.y, b.y) * (1 - close);
    const cz = max(
      5.08 + max(0, dist - 1.49) * 0.482,
      5.1 + 2.27 * air,
      (dist + 2.81) / (cam.aspect * 0.533),
    );
    this.cx = blend(this.cx, mid * (1 - close), 1 - exp(-dt * 7));
    this.cz = blend(
      this.cz,
      blend(cz, max(4.33, 3.35 / (cam.aspect * 0.53)), close) +
        0.77 * pulse(end, 0.32, 0.83, 1.32, 1.66),
      1 - exp(-dt * (air > 0.12 ? 9 : 6)),
    );
    this.jolt *= exp(-dt * 17);
    const lift = air * 0.47;
    cam.position.set(
      this.cx + sin(t * 177) * this.jolt + sin(t * 0.94) * 0.28 * close,
      1.48 + lift * 0.31 + this.jolt * sin(t * 132) + 0.12 * close,
      this.cz + 0.36 * intro,
    );
    cam.lookAt(this.cx, 1.1 + lift - 0.16 * close, 0);
    this.stage.update(t, dt);
    rigs.forEach((rig, i) => pose(rig, match.players[i], t, dt, intro, end, match.winner === i));
    scene.updateMatrixWorld();
    this.lights.update(rigs);
    this.fx.update(dt, match);
    if (done) this.love.update(end, rigs[match.winner], rigs[1 - match.winner]);
    this.focus.render(0.57 + 0.41 * close);
  }
  clear() {
    if (!this.scene) return;
    this.love.dispose();
    this.fx.dispose();
    this.focus.dispose();
    this.lights.dispose();
    this.stage.dispose();
    for (const r of this.rigs || []) {
      r.model.traverse((o) => {
        o.material?.dispose();
        o.geometry?.dispose();
      });
      r.map.dispose();
    }
    this.rigs = [];
    this.scene = null;
    this.match = null;
  }
}
