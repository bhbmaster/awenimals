import { modelData } from './assetLoader.js';
import { resolution, presets } from './graphics.js';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeArena, stages } from './arenas.js';
import { dress, setCoatQuality } from './surfaces.js';
import { Lighting } from './lighting.js';
import { Weather } from './weather.js';
import { Scenery } from './scenery.js';
import { Focus } from './focus.js';
import { Dust } from './dust.js';
import { Scatter } from './scatter.js';
import { Collapse } from './collapse.js';
import { elementFor } from './moves.js';
import { impact, react } from './reactions.js';
import { Effects } from './fx.js';
import { Snacks, markMirror } from './snacks.js';
import { advanceGait, applyGait } from './gait.js';
import { separatePoses } from './contact.js';
import { celebration } from './celebration.js';
import { highFive } from './high-five.js';
import { Love } from './love.js';
import { ShowProps } from './showProps.js';
import { foodPosition } from './Comet.js';
import { squirrelPosition } from './Squirrel.js';
import { artByName } from './arts.js';
import { attachPunchPlush } from './punchPlush.js';
import { pets } from './pets.js';
import { arsenal, beam } from './arsenal.js';
import { clamp, specials, START_GAP } from './combat.js';

const { sin, cos, exp, abs, PI, max, min } = Math;
const sat = (x) => clamp(x, 0, 1),
  blend = (x, y, t) => x + (y - x) * t;
const ease = (a, b, x) => {
  let u = sat((x - a) / (b - a));
  return u * u * (3 - 2 * u);
};
// Keep the close-up scale. At the bell a fighter takes up 75% of
// its previous on-screen height, with room to track a longer retreat.
export function cameraDistance(dist, aspect, air = 0) {
  const wide = ease(1.32, START_GAP, dist);
  const ground = 5.23 + max(0, min(dist, 3.04) - 1.49) * 0.482;
  // Trim horizontal padding on portrait screens where width limits the view.
  const margin = blend(2.7, 3.17 + 1.39 * wide, ease(0.9, 1.55, aspect));
  const frame = (dist + margin) / (aspect * 0.533);
  return max(ground / (1 - 0.25 * wide) + max(0, dist - START_GAP) * 0.78, 5.1 + 2.27 * air, frame);
}
// Use the live pose, including head tilts and forward lunges. Fit the taller
// fighter between the scoreboard and the floor without zooming idle pets out.
const head = new T.Sphere();
export function frameHeads(camera, rigs, aim, inset) {
  const eye = camera.position;
  const half = Math.tan((camera.fov * PI) / 360);
  const top = Math.atan(half * (1 - 2 * inset));
  const span = 2 * half * (1 - inset - 0.045);
  for (const rig of rigs) {
    const mesh = rig.j['head-face'];
    head.copy(mesh.geometry.boundingSphere).applyMatrix4(mesh.matrixWorld);
    // Allow for the paws in front of the fighting plane. Ease back in via
    // the normal camera chase, but never let a jump outrun the pullback.
    const z = max(0.52, head.center.z);
    eye.z = max(eye.z, z + (head.center.y + head.radius) / span);
  }
  for (const rig of rigs) {
    const mesh = rig.j['head-face'];
    head.copy(mesh.geometry.boundingSphere).applyMatrix4(mesh.matrixWorld);
    const dy = head.center.y - eye.y, dz = eye.z - head.center.z;
    // Pitch to the upper tangent, not just the center of the face.
    const edge = Math.atan2(dy, dz) + Math.asin(head.radius / Math.hypot(dy, dz));
    aim = max(aim, eye.y + eye.z * Math.tan(edge - top));
  }
  return aim;
}

const pulse = (x, a, b, c, d) => ease(a, b, x) * (1 - ease(c, d, x));
const scanPeriod = 4.15;

// Winstony holds a squint while sitting upright, then opens his eyes to
// track his rival. Relax slowly, but look up before a quick strike lands.
// Keep this separate from blink so a flinch can't restart the idle pose.
export function seatedSquint(previous, seated, t, dt) {
  const cycle = (t + 0.35) % scanPeriod;
  const hold = pulse(cycle, 0.04, 0.54, 2.52, 3.21);
  const target = seated ? (0.08 + 0.66 * hold) * (1 + 0.06 * sin(3 * t)) : 0;
  return blend(previous, target, 1 - exp(-dt * (seated ? 10 : 22)));
}

// Every other glance becomes a slow blink. Only the lids finish closing,
// so his chin and ears don't bob when his eyes meet.
export function slowBlink(t, squint) {
  const close = pulse(t % (2 * scanPeriod), 5.15, 5.47, 5.6, 5.96);
  return blend(squint, 1, close * ease(0.35, 0.68, squint));
}

// The portrait's Y axis points down. Measure outwards from the nose on
// both eyes so the corners stay slightly higher even on a mirrored rig.
// The upper lid travels farther. Only the covered pixels borrow nearby
// fur, leaving the two differently coloured irises visible in the gap.
const winstonyLids = `
      float lidX=q.x*sign(eye.x-325.);
      float height=q.y+.45*lidX;
      float arch=max(0.,1.-lidX*lidX);
      float seam=.18*arch;
      float top=mix(-.93*arch,seam,blink);
      float bottom=mix(1.19*sqrt(arch),seam,blink);
      float gap=min(height-top,bottom-height);
      float aa=clamp(fwidth(height)*.65,.04,.32);
      float rim=1.-smoothstep(.94,1.28,length(vec2(q.x,height*.90)));
      float area=rim*smoothstep(0.,.35,blink)*(1.-smoothstep(-aa,aa,gap));
      vec2 folded=vec2(q.x,sign(height-seam)*(1.26+.38*abs(height))-.36*lidX);
      vec4 shut=texture2D(map,vMapUv+(folded-q)*radiusE/627.*rectE.zw);
      shut.rgb*=mix(.07,1.,smoothstep(.03,.29+aa,-gap));
      float shadow=1.-smoothstep(0.,.58+aa,height-top);
      shaded.rgb*=1.-rim*smoothstep(0.,.85,blink)*(.73+.19*shadow);

      // Winstony's apricot whisker pads and the little freckles just
      // above one nostril use the same 627 px portrait coordinates.
      vec2 snout=coord-vec2(338.,383.);
      vec2 pad=vec2(abs(snout.x)-44.,snout.y-6.)/vec2(34.,39.);
      shaded.rgb*=mix(vec3(1.),vec3(.96,.66,.43),1.-smoothstep(.24,1.26,length(pad)));
      float spot=min(length(snout+vec2(14.,5.))-2.4,length(snout+vec2(9.,9.))-1.8);
      spot=min(spot,length(snout+vec2(16.,10.))-1.5);
      spot=min(spot,length(snout+vec2(5.,7.))-1.3);
      shaded.rgb*=mix(.14,1.,smoothstep(-.95,1.35,spot));
    `;

const eyes = [
  [256, 230, 408, 230, 35, 24],
  [205, 300, 426, 300, 32, 30],
  [220, 282, 407, 286, 43, 36],
  [273, 277, 438, 267, 31, 22],
  [221, 290, 427, 291, 41, 27],
  [243, 279, 416, 273, 40, 31],
  [165, 199, 479, 199, 22, 31],
  [219, 207, 440, 210, 19, 24],
  [243, 314, 414, 294, 37, 27],
];
function expression(mesh, id, amount, mouth) {
  const landmarks = pets[id].eyes ?? eyes[id];
  if (!mesh || !landmarks) return;
  const mat = mesh.material;
  const compile = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  const winstony = pets[id].id === 'winstony';
  mat.customProgramCacheKey = () => key + (winstony ? '-squint' : '-eyelid');
  mat.onBeforeCompile = (s, r) => {
    compile(s, r);
    const [x, y, z, w, rx, ry] = landmarks;
    s.uniforms.blink = amount;
    const lips = mesh.userData.lips ?? [0, 0, 1];
    s.uniforms.mouth = mouth;
    s.uniforms.lip = { value: new T.Vector4(...lips, [0, 8, 9, 10, 11, 12, 13, 14, 15].includes(id) ? 1 : 0) };

    s.uniforms.centers = { value: new T.Vector4(x, y, z, w) };
    s.uniforms.radiusE = { value: new T.Vector2(rx, ry) };
    s.uniforms.rectE = {
      value: new T.Vector4(mat.map.offset.x, mat.map.offset.y, mat.map.repeat.x, mat.map.repeat.y),
    };
    s.fragmentShader =
      'uniform vec4 centers,rectE,lip;uniform vec2 radiusE;uniform float blink,mouth;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec2 coord=(vMapUv-rectE.xy)/rectE.zw*627.;
      vec2 eye=coord.x<325.?centers.xy:centers.zw;
      vec2 q=(coord-eye)/radiusE;
      vec4 shaded=texture2D(map,vMapUv);
      ${winstony ? winstonyLids : `
      float curve=q.y-.214*(1.-q.x*q.x);
      float closed=smoothstep(.015,.81,blink);
      float area=(1.-smoothstep(.949,1.26,length(q)))*closed;
      vec2 folded=vec2(q.x*.94,sign(curve)*(1.55-.42*abs(curve)));
      vec2 lid=vMapUv+(folded-q)*radiusE/627.*rectE.zw;
      vec4 shut=texture2D(map,lid);
      shut.rgb*=.115+.885*smoothstep(.032,.162,abs(curve));
      `}
      // Add the shaded interior at the lip seam as the actual chin opens.
      vec2 m=(coord-lip.xy)/vec2(lip.z,22.);
      float aperture=(1.-smoothstep(.62,.92,length(m)))*smoothstep(.1,.86,mouth)*lip.w;
      vec3 inner=mix(vec3(.013,.001,.002),vec3(.255,.048,.064),smoothstep(.05,.62,m.y)*mouth);
      shaded.rgb=mix(shaded.rgb,inner,aperture);
      diffuseColor*=mix(shaded,shut,area);
    `,
      );
  };
}
// Only the active pair stays decoded. Mirror matches share immutable bytes
// but get separate skeletons, morph targets and texture transforms.
async function loadPet(p, unpack, coatReady) {
  const pet = p.pet,
    id = p.id;
  const [raw, coat, map] = await Promise.all([
    unpack,
    coatReady,
    new T.TextureLoader().loadAsync(files.images[pet.portrait || 'roster' + (id >> 2) + '.webp']),
  ]);
  const { scene: root, animations } = await new GLTFLoader().parseAsync(raw, '');
  coat.flipY = false;
  coat.wrapS = coat.wrapT = T.RepeatWrapping;
  coat.anisotropy = 4;
  map.flipY = false;
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  if (!pet.portrait) {
    map.offset.set((id % 2) * 0.5, id % 4 >= 2 ? 0.5 : 0);
    map.repeat.set(0.5, 0.5);
  }
  root.traverse((m) => {
    if (m.isSkinnedMesh) m.frustumCulled = false;
    if (m.material?.name === 'fur' && m.geometry.attributes.uv) m.material.map = coat;
    if (m.material?.name === 'face') m.material.map = map;
  });
  // Adjust the mapping before dress() samples the coat for individual hairs.
  if (pet.id === 'winstony') fitWinstonyFace(root);
  dress(root, id);
  const meshes = {},
    blink = { value: 0 },
    mats = new Set();
  root.traverse((o) => {
    o.layers.set(1);
    if (o.name) {
      meshes[o.name] = o;
    }
    if (o.material?.emissive) mats.add(o.material);
  });
  const mouth = { value: 0 };
  // GLTFLoader estimates a sphere from the box diagonal, too loose for
  // framing. Measure the actual vertices once, never in the render loop.
  meshes['head-face'].geometry.computeBoundingSphere();
  expression(meshes['head-face'], id, blink, mouth);
  const play = rigPlayer(meshes, animations[0]);
  // Scale the visual rig only. Collision, reach, food pickup and balance
  // still use the roster profile. Strides use the actual displayed size.
  const size = pet.size * (pet.modelScale ?? 1);
  root.scale.setScalar(size);
  // The dogs' leaner bodies use a smaller rig. Keep the original portrait,
  // ears, and jaw together at their native size around the neck joint.
  if (pet.modelScale) meshes.head.scale.multiplyScalar(1 / pet.modelScale);
  const rig = {
    pet,
    size,
    model: root,
    j: meshes,
    mats,
    map,
    coat,
    blink,
    squint: 0,
    mouth,
    play,
    rot: p.dir,
    tumble: 0,
    turnStart: 0,
    lastTravel: null,
    step: 0,
    x: 0,
    y: 0,
    z: 0,
  };
  if (pet.id === 'punch') rig.plush = attachPunchPlush(rig);
  return rig;
}

function fitWinstonyFace(root) {
  // Wrap his eyes a little lower on the wedge of his face. Fade back
  // to the exported UVs above the nose so the mouth stays on the jaw.
  const uv = root.getObjectByName('head-face').geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const x = uv.getX(i), y = uv.getY(i) * 627;
    const weight = pulse(y, 110, 229, 280, 366) * (1 - ease(0.18, 0.26, abs(x - 0.53)));
    uv.setXY(i, x + (x - 0.53) * 0.09 * weight, (y - 23 * weight) / 627);
  }
  // Tuck the upper rim inside the temple, including during a low ear flick.
  for (const name of ['earL', 'earR']) {
    const ear = root.getObjectByName(name);
    ear.position.x *= 0.91;
    ear.position.y -= 0.041;
  }
}

// A timeline exported at 24 fps, interpolated on the combat clock. Crossing a
// clip boundary captures the actual (possibly blended) local pose so interrupts,
// landings and cancels never have to pass through the neutral pose.
function rigPlayer(nodes, animation) {
  const times = JSON.parse(nodes.Rig.userData.timings);
  const tracks = animation.tracks
    // Blender preview shape keys can be present on contributor exports.
    // The live expression layer owns jaw weight and eyelids.
    .filter((track) => track.name.endsWith('.position') || track.name.endsWith('.quaternion'))
    .map((track) => {
      const { nodeName, propertyName } = T.PropertyBinding.parseTrackName(track.name);
      const to = nodes[nodeName][propertyName];
      return { to, from: to.clone(), sample: track.createInterpolant(), rotation: !!to.isQuaternion };
    });
  let clip = null,
    fade = 0,
    length = 0;
  return (name, phase, dt, transition) => {
    if (!times[name]) name = 'idle';
    if (clip !== name) {
      fade = 0;
      length = clip ? transition : 0;
      clip = name;
      for (const { from, to } of tracks) from.copy(to);
    }
    const [start, frames] = times[clip],
      time = (start + sat(phase) * frames) / 24;
    fade += dt;
    const mix = length ? 1 - ease(0, length, fade) : 0;
    for (const { to, from, sample, rotation } of tracks) {
      to.fromArray(sample.evaluate(time));
      if (mix) {
        if (rotation) to.slerp(from, mix);
        else to.lerp(from, mix);
      }
    }
  };
}

const revolutions = { curl: 1, orbit: 2, leap: 1, prism: 1, mirage: -2 };
const voice = {
  honk: 1,
  silent: 1,
  loud: 1,
  echo: 2,
  tilt: 1,
  stun: 1,
  question: 2,
  pop: 3,
  chorus: 5,
  meow: 1,
  roar: 1,
  chomp: 1,
  snap: 1,
  bubble: 1,
};

// These Blender rigs export each limb as sibling IK controls. Rotate the entire
// chain about its socket, preserving bone lengths. The mixer samples fresh local
// positions and rotations before every pose, including the landing blend.
const xAxis = new T.Vector3(1, 0, 0);
const flex = new T.Quaternion();
const foreleg = ['arm', 'elbow', 'wrist', 'paw'];
const hindleg = ['foot', 'shin', 'hock', 'toe'];
function foldLimb(nodes, chain, side, angle) {
  const socket = nodes[chain[0] + side].position;
  flex.setFromAxisAngle(xAxis, angle);
  for (const name of chain) {
    const joint = nodes[name + side];
    if (joint.position !== socket)
      joint.position.sub(socket).applyQuaternion(flex).add(socket);
    joint.quaternion.premultiply(flex);
  }
}

// Start and end the turn with the paws out. The tighter radius at the apex
// coincides with the fastest part of the spin. Emmy has her own authored clip.
export function somersault(r, p, dt, travel, kitty) {
  if (travel === null && !r.tumble && r.lastTravel === null) return 0;
  if (travel === null) {
    if (r.lastTravel !== null) {
      // Sample once at interruption. Near upside down, follow the spin
      // through instead of abruptly reversing as the angle wraps at ±π.
      const direction = Math.sign(r.tumble - r.turnStart);
      const arc = Math.atan2(sin(r.tumble), cos(r.tumble));
      r.turnStart = direction * arc > .8 * PI ? arc - direction * 2 * PI : arc;
      r.releaseTuck = pulse(r.lastTravel, .063, .31, .66, .93);
      r.releaseAge = 0;
      r.lastTravel = null;
    }
    // About 18 rad/s at the apex, easing to rest. Absolute elapsed time
    // gives the same recovery at 30 and 120 Hz. The clip mixer already
    // unfolds the limbs, so only the root pivot needs the remaining tuck.
    r.releaseAge += dt;
    const u = p.y <= 0 ? 1 : sat(r.releaseAge / max(.08, abs(r.turnStart) / 18));
    const remaining = (1 - u) ** 2 * (1 + u);
    r.tumble = remaining ? r.turnStart * remaining : 0;
    return r.releaseTuck * remaining;
  }
  // An air hop can restart a turn while the cat is still upside down.
  if (r.lastTravel == null || travel < r.lastTravel)
    r.turnStart = Math.atan2(sin(r.tumble), cos(r.tumble));
  r.tumble = blend(r.turnStart, p.flip * 2 * PI, ease(0.056, 0.924, travel));
  r.lastTravel = travel;
  const tuck = pulse(travel, 0.063, 0.31, 0.66, 0.93);
  if (tuck) {
    for (const side of ['L', 'R']) {
      foldLimb(r.j, foreleg, side, (kitty ? 0.38 : 0.88) * tuck);
      foldLimb(r.j, hindleg, side, (kitty ? -0.98 : -0.82) * tuck);
    }
  }
  return tuck;
}

const rotatedUp = new T.Vector3();
// The Blender origin lies between the paws. Restore the displacement of
// the abdomen after rotating the model, including a partly recovered flip
// on the deciding hit. Keep rig.x/y/z unchanged for the contact shadow.
export function pivotAtBelly(rig) {
  const radius = rig.size * (rig.pet.id === 'kitty' ? .94 : .84);
  const { position, quaternion } = rig.model;
  position.y += radius;
  position.sub(rotatedUp.set(0, radius, 0).applyQuaternion(quaternion));
}

function celebrationFXTime(kind, t) {
  const cue = kind === 'chase' ? 2.84 : kind === 'jumps' ? 2.57 : kind === 'highfive' ? 1.98 : 1.05;
  return t < cue ? t - cue + 1.05 : t < 3.55 ? blend(1.05, 3.55, (t - cue) / (3.55 - cue)) : t;
}

const finalHa = (release) => pulse(release, -0.038, 0.055, 0.49, 0.76);

const drives = [1.02, 1.24, 0.92, 1.1, 0.86, 1.14, 0.8, 1.24, 0.76, 0.97, 1.22, 1.09, 1.16, 1.17, 0.79, 1.19];

// A direction sequence layers its own weight transfer over a fighter's
// authored Blender action. Keep each accent tied to the impact clock, even
// on a whiff or during a run of closely spaced projectile launches.
function accents(release, hits = 1, gap = 0) {
  const index = gap ? clamp(Math.round(release / gap), 0, hits - 1) : 0;
  const window = gap ? min(0.094, gap * 0.6) : 0.105;
  return pulse(release - index * gap, -window * 0.7, -0.012, 0.009, window);
}

function motionTurn(fx, wind, beat, strike, u) {
  switch (fx) {
    case 'claw': return 0.42 * strike - 0.33 * wind;
    case 'wave': return -0.15 * wind + 0.115 * beat;
    case 'comet': return 0.27 * wind - 0.22 * strike;
    case 'spark': return 0.23 * beat * sin(PI * 3 * u);
    case 'veil': return 0.27 * strike - 0.42 * wind;
    case 'rush': return 0.17 * beat + 0.08 * strike;
    case 'lift': return -0.275 * beat + 0.16 * wind;
    case 'crush': return 0.21 * (strike - wind);
    default: return 0;
  }
}

function pose(r, p, t, dt, intro, end, won, answer, finishingHa, finale = null, waking = false, call = 0) {
  const { j, model } = r,
    id = p.id,
    d = p.dir;
  const done = end >= 0,
    em = id === 1,
    pen = id === 7,
    hip = id === 6,
    micky = id === 8,
    enzo = id === 9,
    kitty = id === 10,
    rumi = p.pet.id === 'rumi',
    barkleigh = p.pet.id === 'barkleigh',
    badger = p.pet.id === 'badger',
    harambe = p.pet.id === 'harambe',
    punch = p.pet.id === 'punch';
  const sleep = finale?.sleep ?? 0;
  const move = done ? null : p.move,
    art = move && artByName.get(move.name),
    n = art?.clip || move?.name || '';
  const style = arsenal[id];
  const shot = art ? art.shot : n === style.range.name;
  const casting = n === beam.name;
  const release = move ? move.age - move.start : 0;
  const recoil = pulse(release, 0, 0.065, 0.082, 0.31);
  const beat = move ? pulse(move.age, 0, move.start, move.start + 0.04, move.dur) : 0;
  const wind = move ? sin(PI * sat(move.age / move.start)) : 0;
  const u = move ? sat(move.age / move.dur) : 0;
  const strike = art ? accents(release, art.hits, art.gap) : 0;
  const jogging = abs(p.walk) > 0.001 || p.dash > 0,
    airborne = p.y > 0.008 || p.vy > 0.04;
  const catFlip = !done && !move && airborne && p.flip && style.flip && !em;
  const hurt = done ? 0 : sat(p.stun * 8),
    struck = done ? 0 : sat(p.flash * 7);
  advanceGait(r, p, dt, done ? finale.action === 'stride' :
    jogging && !move && !airborne && !p.stun && !p.guard && !p.duck);
  const action = done ? finale.action : n ||
      (p.stun
        ? 'hit'
        : airborne
          ? p.flip && em
            ? p.flip > 0
              ? 'flip'
              : 'backflip'
            : 'jump'
          : p.guard
            ? 'guard'
            : p.duck
              ? 'duck'
              : p.dash
                ? 'dash'
                : jogging
                  ? 'stride'
                  : 'idle');
  let phase,
    transition = 0.097;
  if (done) {
    // A stride follows actual distance, even as the pair accelerates into a circle.
    phase = finale.phase ?? (action === 'stride' ? r.step : (t * 0.65 + id * 0.12) % 1);
    transition = 0.1;
  } else if (move) {
    // Peak of the authored swing meets the first active frame of the hitbox.
    phase =
      move.age < move.start
        ? (0.4 * move.age) / move.start
        : 0.4 + (0.6 * (move.age - move.start)) / (move.dur - move.start);
    transition = min(0.064, move.start * 0.7);
  } else if (action === 'hit') {
    // Hold the first braced frame under the ice, then play the thaw.
    const age = r.reaction?.name === 'freeze' ? max(0, p.hitAgo - .38) : p.hitAgo;
    phase = 0.4 + 0.6 * sat(age / 0.36);
    transition = 0.043;
  } else if (action === 'flip' || action === 'backflip') {
    phase = sat(p.flipAge / p.flipDuration);
    transition = 0.054;
  } else if (action === 'jump') {
    phase = 0.5 - p.vy * 0.079;
  } else if (action === 'guard' || action === 'duck') {
    phase = 1;
    transition = action === 'duck' ? 0.099 : 0.156;
  } else if (jogging) {
    phase = r.step;
    transition = p.dash ? 0.045 : id === 0 ? 0.143 : 0.099;
  } else {
    phase = (t * (em ? 0.92 : hip ? 0.78 : micky ? 0.54 : kitty ? 0.916 : 0.675) + id * 0.12) % 1;
    transition = id === 0 ? 0.24 : 0.132;
  }
  if (casting) {
    // Gather low in a loaf through the long first note. Keep both paws planted
    // forward from the first impact until the last of the four pulses.
    phase = release < 0
      ? 0.14 * ease(0, 0.35, move.age) + 0.26 * ease(-0.26, 0, release)
      : 0.4 + 0.09 * sat(release / 0.35) + 0.51 * ease(0.35, move.dur - move.start, release);
  }
  const element = elementFor(id);
  const clip = casting ? beam.pose : n === style.range.name ? style.range.pose :
    element?.clip && element.name === n ? element.clip : action;
  r.play(clip, phase, dt, waking ? 0.53 : transition);
  const travel = catFlip && p.flipDuration > 0 ? sat(p.flipAge / p.flipDuration) : null;
  const tuck = somersault(r, p, dt, travel, kitty);
  const cycle = (t + id * 0.51) % scanPeriod;
  const scan = pulse(cycle, 0.1, 0.46, 1.46, 1.89) * (intro > 0 ? 1 : action === 'idle' ? 0.83 : 0);
  const attack = move && !shot && !casting && !specials.has(n) ? beat : 0;
  const turnCount = revolutions[n] || (art?.fx === 'spin' && n !== 'roll' ? 1 : 0);
  const twirl = turnCount * 2 * PI * ease(0.03, 0.951, u);
  const pulseN = voice[n] || 0;
  const voiceBeat = pulseN <= 1 ? beat : sin(PI * pulseN * u) ** 2;
  // The response to a ringside call follows the actual recorded chirp.
  // Never interrupt a strike or a cuddle with the secondary animation.
  const answering = id === 0 && action === 'idle' ? pulse(answer, 0.02, 0.27, 0.52, 0.83) : 0;
  let vocal =
    answering ||
    (pulseN
      ? voiceBeat
      : action === 'idle' && id === 2
        ? pulse(cycle, 0.26, 0.41, 0.55, 0.786) * 0.82
        : action === 'idle' && id === 5
          ? pulse(cycle, 0.3, 0.53, 1.04, 1.19) * (0.49 + 0.38 * sin(33 * t))
          : 0);
  // Mouth envelopes follow the vowel and bark onsets in audio/ instead
  // of the moment the hit connects. A held puppy look relaxes into a pant.
  const age = move?.age ?? 0;
  const aiming = n === 'lasers' ? pulse(release, -0.37, -0.08, 0.53, 0.755) : 0;
  const asking = n === 'cling' ? pulse(age, 0, 0.156, 0.46, 0.776) : 0;
  // Barkleigh's big open-mouthed grin relaxes as she settles for a nap.
  let smile = 0;
  if (badger) {
    if (clip === 'scrabble') vocal = 0.56 * accents(release, 2, 0.16);
    if (clip === 'houdini' || clip === 'gravel') vocal = 0.75 * beat;
    if (clip === 'tunnel') vocal = 0.89 * pulse(release, -0.043, 0.016, 0.143, 0.31);
  }
  if (harambe) {
    if (clip === 'drum') vocal = 0.33 * beat + 0.62 * accents(release, 4, 0.14);
    if (clip === 'shoulder' || clip === 'knuckle') vocal = 0.43 * beat;
    if (clip === 'tremor') vocal = 0.96 * pulse(release, -0.27, -0.066, 0.048, 0.232);
  }
  if (punch) {
    if (clip === 'parade') vocal = 0.78 * accents(release, 4, 0.145);
    if (clip === 'plush' || clip === 'fruit' || clip === 'perch') vocal = 0.61 * beat;
    if (action === 'idle') vocal = 0.37 * pulse(cycle, 2.47, 2.56, 2.69, 2.88);
  }
  if (barkleigh) {
    if (action === 'idle') smile = pulse(cycle, 0.13, 0.52, 2.2, 2.93);
    if (action === 'stride') smile = 0.82;
    if (done && won) smile = pulse(end, 0.12, 0.52, 1.1, 1.83);
    vocal = smile * (0.86 + 0.113 * sin(20.2 * t));
    if (n === 'yap') vocal = 0.94 * accents(release, 2, 0.15);
    if (n === 'stampede') vocal = 0.88 * accents(release, 4, 0.13);
    if (n === 'chew') vocal = max(
      0.76 * pulse(age, 0, 0.052, 0.081, 0.143),
      0.58 * pulse(age, 0.13, 0.167, 0.191, 0.232),
      0.94 * pulse(release, -0.056, -0.009, 0.052, 0.163),
    );
    if (clip === 'fetch' || clip === 'squirrel')
      vocal = 0.87 * pulse(release, -0.095, -0.024, 0.06, 0.193);
  }
  if (rumi) {
    // The pitch rises through the whine as his front feet close around the leg.
    if (asking) vocal = asking * (0.37 + 0.21 * sin(18 * age));
    if (n === 'tug') vocal = 0.49 * pulse(age, 0, 0.061, 0.111, 0.168);
    if (n === 'dexter') vocal = 0.65 * max(
      pulse(age, 0.067, 0.132, 0.157, 0.238), pulse(age, 0.281, 0.344, 0.389, 0.491),
    );
    if (n === 'biscuit') vocal = 0.71 * pulse(release, -0.104, -0.015, 0.06, 0.204);
    if (action === 'idle') vocal = pulse(cycle, 1.52, 1.87, 2.74, 3.11) * (0.37 + 0.1 * sin(22 * t));
    if (won && done) vocal = 0.32 * pulse(end, 0.49, 0.89, 1.35, 1.84);
  }
  if (casting)
    vocal = max(
      0.61 * pulse(age, 0, 0.1, 0.32, 0.407),
      0.88 * pulse(age, 0.422, 0.5, 0.7, 0.83),
      pulse(age, 0.852, 0.92, 1.08, 1.166),
      0.88 * pulse(age, 1.186, 1.26, 1.37, 1.436),
      finalHa(release),
    );
  if (n === 'nova')
    vocal = max(0.54 * pulse(age, 0, 0.065, 0.2, 0.285), pulse(age, 0.28, 0.37, 0.55, 0.72));
  if (shot && (id === 0 || id === 2 || id === 5 || micky || hip))
    vocal = pulse(release, -0.13, -0.017, 0.076, 0.27);
  const pleading = n === 'plead' ? pulse(age, 0, 0.171, 0.386, 0.624) : 0;
  if (enzo) {
    if (n === 'woof') vocal = pulse(age, 0, 0.052, 0.194, 0.355);
    if (n === 'offer') vocal = 0.86 * pulse(age, 0.013, 0.051, 0.146, 0.215);
    if (n === 'plead') vocal = 0.29 * pleading;
    if (n === 'zoomies')
      vocal = pulse(age, 0, 0.045, 0.134, 0.301) + pulse(age, 0.4, 0.45, 0.537, 0.738);
    if (action === 'idle') vocal = pulse(cycle, 1.93, 2.17, 3.23, 3.54) * (0.57 + 0.067 * sin(t * 19));
  }
  if (kitty) {
    if (n === 'dance')
      vocal = max(
        pulse(age, 0, 0.075, 0.124, 0.202),
        0.47 * pulse(age, 0.159, 0.21, 0.228, 0.26),
        0.89 * pulse(age, 0.26, 0.328, 0.36, 0.453),
        0.44 * pulse(age, 0.395, 0.463, 0.479, 0.528),
        pulse(age, 0.496, 0.627, 0.738, 0.87),
      );
    if (n === 'disco') vocal = pulse(age, 0, 0.073, 0.268, 0.442) + pulse(age, 0.448, 0.51, 0.665, 0.86);
    if (n === 'groove' || n === 'shuffle') vocal = 0.91 * pulse(age, 0, 0.065, 0.17, 0.309);
  }
  if (art?.fx === 'wave' || art?.fx === 'spark') vocal = max(vocal, 0.79 * strike);
  const angle = kitty
    ? 0.414 + 0.301 * attack
    : em
      ? 0.716
      : pen
        ? 0.854
        : hip
          ? 1.086
          : 1.076;
  const rise = n === 'upper' || n === 'breaker' ? beat : 0;
  const airborneStrike = n === 'air' || n === 'dive';
  const cast = casting ? pulse(age, 0, 0.58, move.start + 0.06, move.dur) : 0;
  const front = angle + (kitty ? 0.66 : 0.15) * tuck + 0.13 * cast;
  r.rot = blend(r.rot, d, 1 - exp(-dt * 22));
  const side = r.rot;
  model.scale.x = d * r.size;
  const pivot =
    n === 'skid'
      ? 0.58 * sin(2 * PI * u)
      : n === 'flap'
        ? -0.48 * beat
        : n === 'bonk'
          ? 0.129 * beat
          : 0;
  // Drive the uppercut from a shoulder turn. A heavy animal leans its weight
  // forward while the dancer, penguin and two-legged Chihuahua bank into it.
  const drive = drives[id] ?? 1;
  const twist = rise * drive * (pen || kitty ? -0.29 : 0.137);
  const lob = shot && (pen || enzo || kitty) ? (pen ? -0.28 : 0.19) * beat : 0;
  const tail = shot && id === 3 && !art ? 2 * PI * ease(0, 0.71, u) : 0;
  const transfer = art ? motionTurn(art.fx, wind, beat, strike, u) * drive : 0;
  const yaw = finale?.yaw ?? (front * side + d * (twirl + pivot + twist + lob + tail + transfer));
  const airTilt = airborneStrike
    ? (n === 'dive' ? (pen ? 0.61 : 0.37) : -0.14) * drive * beat * ease(0, 0.56, p.y)
    : 0;
  const tilt = finale?.tilt ?? (airTilt + r.tumble);
  model.rotation.set(tilt, yaw, 0, 'YXZ');
  let px =
    p.x -
    side * (em ? 0.05 : pen || kitty || punch ? 0.065 : hip ? 0.345 : harambe ? 0.21 : 0.343) * r.size +
    side * (attack * 0.117 - wind * 0.071);
  let py = p.y;
  if (art) {
    const push = art.fx === 'rush' ? 0.161 : art.shot ? -0.088 : 0.097;
    px += side * drive * (push * strike - (art.fx === 'veil' ? 0.22 : 0.085) * wind);
    if (art.fx === 'lift') py += 0.117 * beat;
    if (art.fx === 'crush') py += 0.124 * wind;
  }
  if (shot) px += side * (0.08 * beat - 0.112 * recoil - 0.045 * wind);
  if (casting) {
    const wave = 2 * PI * max(0, release) / beam.gap;
    px -= side * (0.09 * wind + 0.115 * recoil + 0.046 * cos(wave) * pulse(release, 0, 0.05, 0.35, 0.5));
  }
  if (rise) {
    px += side * (enzo || barkleigh || hip ? 0.13 : kitty ? 0.069 : 0.033) * rise;
    if (kitty || pen) py += 0.122 * rise;
    if (id === 0 || id === 5 || enzo || barkleigh) foldLimb(j, foreleg, 'L', -0.24 * rise);
  }
  if (tuck && !kitty) px += 0.188 * side * tuck;
  if (em) {
    py += attack * (n === 'upper' || n === 'breaker' ? 0.31 : 0.145);
    if (n === 'blitz') py += 0.158 * abs(sin(u * PI * 3));
    if (n === 'mirage') py += 0.128 * sin(u * PI * 2) ** 2;
  }
  if (n === 'vacuum') py += 0.072 * sin(PI * u);
  // Choreography specifies the planted foot origin. Only aerial combat
  // rotations need to pivot about the animal's center of mass.
  r.x = finale?.x ?? px;
  r.y = finale?.y ?? py;
  r.z = finale?.z ?? 0;
  model.position.set(r.x, r.y, r.z);
  if (tilt && !done) pivotAtBelly(r);
  // The unbaked gaze follows the rival independently from the body and neck.
  const h = j.head;
  let pitch = -0.022 + 0.029 * cos(t * 2.8),
    roll = 0.024 * sin(t * 2.3);
  let turn =
    ([0.58, 0.39, 0.52, 0.212, 0.476, 0.54, 0.554, 0.656, 0.512][id] ?? 0.52) -
    0.277 * scan +
    0.17 * attack +
    0.049 * sin(t * 1.84);
  if (id === 0) {
    r.squint = seatedSquint(r.squint, action === 'idle' && !done && !p.charge, t, dt);
    // Lift the chin and face the viewer as his ears fan out.
    pitch -= 0.04 * scan + 0.09 * pulse(cycle, 1.53, 1.97, 2.1, 2.59) + 0.29 * r.squint;
    turn -= p.charge * 0.62 + answering * 0.23 + 0.51 * r.squint;
    pitch -= answering * 0.155;
    if (n === 'peek') {
      pitch -= 0.34 * beat;
      turn += 0.39 * beat - 0.302 * wind;
    }
    if (n === 'observe') {
      turn -= 0.324 * wind;
      roll -= 0.213 * wind;
    }
    if (n === 'silent') roll += 0.115 * beat;
  }
  if (em) {
    turn -= 0.22 * scan;
    pitch -= 0.162 * scan;
    roll += 0.099 * scan + 0.063 * sin(u * 18);
  }
  if (id === 2) {
    roll += 0.22 * scan + (n === 'tilt' ? 0.408 : n === 'rewind' ? -0.32 : 0.208) * beat;
    turn -= 0.23 * (scan + vocal);
  }
  if (id === 3) roll -= 0.17 * scan;
  if (id === 4) pitch -= 0.157 * scan;
  if (id === 5) {
    pitch += (0.064 * sin(t * 17) - 0.181) * scan;
    turn += 0.1 * sin(t * 6) * scan;
  }
  if (enzo) {
    turn = 0.399 - 0.31 * scan - 0.173 * pleading + 0.116 * attack + 0.069 * sin(t * 1.7);
    roll += 0.183 * scan - 0.241 * pleading + 0.068 * vocal;
    pitch += 0.061 * pleading - 0.106 * scan - 0.057 * vocal;
  }
  if (kitty) {
    turn = 0.252 + 0.074 * sin(3.2 * t) - 0.19 * scan + 0.337 * attack;
    roll += 0.046 * sin(t * 5.76) + 0.064 * vocal;
    pitch -= 0.068 * vocal;
  }
  if (rumi) {
    // Tip one ear toward the camera. A second, smaller tilt anticipates the throw.
    const curious = scan + 0.63 * asking + (p.guard ? 0.65 * ease(0, 0.22, p.guardTime) : 0);
    turn = 0.481 - 0.336 * curious + 0.131 * attack + 0.042 * sin(2.06 * t);
    roll += 0.36 * curious + 0.064 * sin(t * 15) * asking;
    pitch -= 0.147 * curious + 0.05 * vocal;
    if (n === 'tug') {
      turn += 0.214 * beat;
      roll -= 0.188 * wind + 0.16 * sin(24 * release) * beat;
    }
    if (n === 'dexter') {
      const pull = pulse(age, 0.085, 0.16, 0.405, 0.629);
      turn += 0.23 * cos(PI * release / 0.23) * pull;
      roll -= 0.136 * sin(PI * release / 0.23) * pull;
    }
    if (aiming) {
      // Hold both eye anchors steady through all four pulses.
      pitch = blend(pitch, -j.nape.rotation.x + 0.047, aiming);
      turn = blend(turn, 0.794, aiming);
      roll *= 1 - aiming;
    }
  }
  if (barkleigh) {
    // Ears and nose turn toward the viewer as her smile widens.
    turn = 0.53 + 0.072 * sin(1.72 * t) - 0.37 * smile + 0.16 * attack;
    roll += 0.165 * scan - 0.071 * smile;
    pitch -= 0.174 * smile + 0.068 * vocal;
    if (clip === 'chew') roll += 0.09 * sin(age * 37) * beat;
    if (clip === 'squirrel') turn += 0.31 * beat;
  }
  if (badger) {
    // Sniff in two short bursts before turning back to the other fighter.
    const sniff = pulse(cycle, 0.25, 0.42, 1.12, 1.46) * scan;
    pitch += (0.14 + 0.081 * sin(21 * cycle)) * sniff - 0.13 * vocal;
    turn += 0.163 * beat - 0.14 * sniff;
    roll += 0.098 * sin(2 * PI * r.step) * (action === 'stride');
  }
  if (harambe) {
    // Brace the neck in time with the alternating chest beats.
    turn = 0.46 - 0.26 * scan + 0.31 * beat;
    pitch -= 0.19 * vocal;
    if (clip === 'drum') roll += 0.112 * cos(PI * release / 0.14) * beat;
    if (clip === 'tremor') pitch += 0.23 * recoil;
  }
  if (punch) {
    const hug = clip === 'plush' || clip === 'blanket' || clip === 'parade';
    turn = 0.45 - 0.34 * scan + 0.16 * beat;
    pitch += 0.19 * scan + (hug ? 0.22 * wind : 0);
    roll += 0.21 * scan + 0.115 * beat * sin(16 * age);
  }
  if (hip) turn += 0.12 * sin(2 * PI * r.step) * (action === 'stride');
  if (micky) {
    roll += 0.063;
    turn -= 0.093 * (p.guard || p.duck);
    pitch -= 0.071 * vocal;
  }
  if (shot) {
    pitch += 0.105 * wind - 0.111 * recoil;
    turn += 0.25 * beat;
    if (id === 2) roll += 0.29 * wind;
    if (id === 4) roll -= 0.132 * beat;
  }
  if (art) {
    // Lead with the muzzle, then glance back along the strike's follow-through.
    turn -= 0.46 * transfer;
    pitch += art.fx === 'crush' ? 0.27 * strike - 0.18 * wind : 0.09 * wind - 0.13 * strike;
    roll += (art.fx === 'veil' ? 0.37 : 0.12) * wind - 0.15 * strike;
  }
  if (casting || n === 'nova') {
    // Counter the Blender nape tilt to keep the shout aimed along the beam.
    const aim = casting ? cast : beat;
    pitch = blend(pitch, -j.nape.rotation.x + 0.065 * wind - 0.06 * recoil, aim);
    turn = blend(turn, casting ? 1.095 : 0.912, aim);
    roll *= 1 - aim;
  }
  pitch += 0.32 * tuck - 0.121 * rise;
  if (airborneStrike) roll += 0.128 * drive * beat * (n === 'air' ? 1 : -1);
  if (done) h.rotation.set(finale.pitch, finale.turn, finale.roll, 'YXZ');
  else h.rotation.set(pitch, (turn - front) * side * d, roll, 'YXZ');
  r.blink.value = max(
    sleep,
    (1 - aiming) * pulse((t + id * 0.3) % 3.14, 0, 0.071, 0.115, 0.206),
    (1 - aiming) * 0.77 * struck,
    id === 0 ? slowBlink(t, r.squint) : 0,
  );
  const face = j['head-face'],
    jaw = face.morphTargetDictionary?.JawOpen;
  // A recorded meow or bark can outlast the paw strike that triggered it.
  r.mouth.value = blend(r.mouth.value, max(vocal, finishingHa, call), 1 - exp(-dt * 56));
  if (jaw !== undefined) face.morphTargetInfluences[jaw] = r.mouth.value * (1 + 0.13 * smile);
  const tongue = j['tongue-skin']?.morphTargetInfluences;
  if (tongue) tongue[0] = smile * r.mouth.value;
  for (const [s, l] of [
    [-1, 'L'],
    [1, 'R'],
  ]) {
    const ear = j['ear' + l];
    if (ear) {
      const flick = pulse((t * 1.1 + 0.4 * s + 3.2) % 3.12, 0, 0.066, 0.128, 0.267);
      ear.rotation.z =
        -s *
        (0.039 * sin(4 * t + s) +
          0.161 * hurt +
          0.174 * flick +
          (id === 0 ? 0.14 * r.squint + (s > 0 ? 0.094 * scan + 0.18 * answering : 0) : 0) +
          0.211 * sleep);
      ear.rotation.x = -0.138 * flick - 0.181 * attack;
      if (enzo) {
        // Long folded ears trail the head, rising on the rebound.
        const swing = jogging ? sin(4 * PI * r.step - 0.617) : 0;
        ear.rotation.x = 0.109 * attack + 0.24 * swing - 0.107 * vocal - 0.073 * scan;
        ear.rotation.z =
          s * (0.042 * flick + 0.1 * pleading + 0.116 * vocal + 0.077 * swing) + 0.104 * roll;
      }
      if (rumi) {
        // His fluffy folded ears lag behind each bound and toy shake.
        const flop = jogging ? sin(4 * PI * r.step - 0.81) : 0;
        const shake = n === 'dexter' || n === 'tug' ? sin(26 * age - 0.82) * beat : 0;
        ear.rotation.x = 0.279 * flop - 0.138 * shake - 0.064 * asking + 0.089 * attack;
        ear.rotation.z = 0.194 * shake - 0.24 * roll + s * (0.112 * flop + 0.073 * flick + 0.07 * scan);
      }
      if (barkleigh) {
        const bound = jogging ? sin(4 * PI * r.step - 0.69 + s * 0.17) : 0;
        ear.rotation.x = 0.19 * bound - 0.146 * wind + 0.12 * vocal;
        ear.rotation.z = s * (0.12 * scan + 0.18 * bound + 0.1 * vocal + 0.086 * flick) - 0.13 * roll;
      }
    }
  }
  if (!done || action === 'stride') applyGait(r, p, action);
  r.plush?.(p, t, end, won, clip, dt);
  const glow = art ? 0.05 * wind + 0.115 * strike : casting ? 0.078 * cast : n === 'nova' ? 0.11 * beat : shot ? 0.054 * beat : 0;
  const tint = glow ? (art?.color ?? style.colors[casting ? 1 : 0]) : p.parry > 0 ? 0x73dfff : p.purr > 0 ? 0xffae36 : 0xff6229;
  for (const mat of r.mats) {
    mat.emissive.set(tint);
    mat.emissiveIntensity = done
      ? 0
      : glow + struck * 0.133 + (p.parry > 0 ? 0.18 : p.purr > 0 ? 0.047 + 0.021 * sin(14 * t) : 0);
  }
  if (!done) react(r, p);
}

// A saver interlude starts at the actual end of the embrace. Save the two
// transforms once, including the side each pet ended up on after crossovers.
// All clip requests use a private copy of the player. Combat remains frozen.
function actor(rig, player, side) {
  return {
    rig, side, size: rig.size,
    start: rig.model.position.clone(),
    rotation: rig.model.quaternion.clone(),
    head: rig.j.head.quaternion.clone(),
    blink: rig.blink.value,
    p: {
      ...player, performanceWalk: true, thrust: 0, brake: 0, landing: 0,
      move: null, flip: 0, walk: 0, dash: 0, y: 0, vy: 0,
      guard: false, duck: false, stun: 0, flash: 0, parry: 0, purr: 0, charge: 0,
    },
  };
}

function dropIn(a, u, height, t, dt) {
  const { p, rig, side } = a;
  const land = side < 0 ? 0.53 : 0.625;
  const fall = sat((u - land + 0.5) / 0.5);
  const rebound = sat((u - land) / 0.14);
  // Reach for the floor before contact so the landing sound lands on
  // the paws. Keep the small rebound in the knees instead of jumping again.
  const altitude = height * (1 - fall * fall) + 0.115 * sin(PI * rebound);
  const brace = u > land - 0.086;
  p.y = brace ? 0 : altitude;
  p.vy = brace ? 0 : -5.4 * fall;
  p.duck = brace && rebound < 0.59;
  pose(rig, p, t, dt, 0, -1, false, 0, 0, false);
  rig.y = rig.model.position.y = altitude;
  rig.j.head.rotation.x += 0.21 * (1 - ease(land - 0.08, land, u));
}

function exitPose(a, kind, u, halfWidth, t, dt) {
  const { rig, side, p } = a;
  const wake = ease(0, 0.2, u);
  const edge = halfWidth + 3.2;
  const lag = side > 0 ? 0.024 : 0;
  const time = u - lag;
  let x = side * 1.08, y = 0, z = 0;
  let yaw = -0.71 * side, lean = 0, look = -0.29 * side, pitch = 0;
  let airborne = false, speed = 0, wind = 0;
  p.walk = 0;
  p.duck = false;
  if (kind === 'broom') {
    const sweep = sat((u - 0.3) / 0.59);
    const bristles = -2.15 + (edge + 2.15) * sweep ** 1.5;
    const travel = max(0, bristles + (side < 0 ? 0.67 : 2.31) - x);
    const push = ease(0, 0.21, travel);
    x += travel;
    y = 0.085 * abs(sin(5 * travel)) * push;
    const peek = pulse(time, 0.15, 0.29, 0.36, 0.48);
    yaw = blend(yaw, 0.82, ease(0.29, 0.49, time));
    look = blend(-0.88, 0.54, ease(0.36, 0.49, time));
    pitch = -0.34 * peek;
    lean = -push * (0.12 + 0.05 * sin(7 * travel));
    p.walk = p.dir * push * 3.1;
  } else if (kind === 'tornado') {
    // The two pets spiral in opposite halves of the same tilted ellipse.
    const spin = sat((u - 0.23) / 0.64);
    const angle = 3.2 * PI * spin ** 1.36;
    const lift = sat((u - 0.4) / 0.47);
    wind = ease(0.22, 0.42, u);
    x *= cos(angle);
    z = -side * 0.6 * sin(angle);
    y = 5 * lift ** 1.9 + 0.13 * (1 + side * cos(angle)) * ease(0.4, 0.49, u);
    yaw = -side * (0.64 * cos(angle) + 0.23 * sin(angle));
    look = yaw * 0.62;
    lean = -wind * 0.25 * side * cos(angle);
    pitch = 0.12 * sin(angle) - 0.15 * lift;
    airborne = lift > 0;
    speed = 2.2 * side * sin(2 * angle);
    p.walk = wind * 2.37;
  } else if (kind === 'squirrel') {
    // Track the visitor along the floor, ears pricked. Settle low during
    // its snack break, then bound after it as it darts out of reach.
    const chase = sat((u - 0.63) / 0.355);
    const crouch = pulse(u, 0.49, 0.615, 0.708, 0.92);
    x += (edge + 1.2) * chase ** 1.58 - crouch * (side < 0 ? 0.95 : 0.34);
    const dx = squirrelPosition(u, halfWidth) - x;
    const run = ease(0.55, 0.68, u);
    const attention = pulse(time, 0.135, 0.216, 0.57, 0.72);
    yaw = blend(0.56 * Math.atan(dx), 1.16, run);
    look = blend(0.81 * Math.atan(dx), 1.07, run);
    pitch = attention * (0.28 + 0.32 / (0.66 + abs(dx)) + 0.04 * sin(45 * u));
    p.duck = time > 0.53 && u < 0.63;
    p.walk = p.dir * (chase > 0 ? 2.7 + 2.81 * chase : 0);
  } else if (kind === 'comet') {
    const chase = sat((u - 0.57) / 0.39);
    const food = foodPosition(u, halfWidth);
    const notice = pulse(time, 0.1, 0.22, 0.55, 0.66);
    // Rock back on the haunches before breaking into a run. Leave room
    // behind the leading pet for even a retriever's full tail.
    const crouch = pulse(u, 0.455, 0.57, 0.685, 0.88);
    x += (edge + 1.2) * chase ** 1.36 - crouch * (side < 0 ? 0.83 : 0.24);
    const run = ease(0.47, 0.61, u);
    yaw = blend(clamp((food - x) * 0.44, -0.64, 0.64), 1.21, run);
    look = blend(clamp((food - x) * 0.83, -1, 1), 1.04, run);
    pitch = -notice * (0.37 + 0.23 / (1 + abs(food - x)));
    p.duck = time > 0.498 && u < 0.57;
    p.walk = p.dir * (chase > 0 ? 2.32 + 2.67 * chase : 0);
  } else if (kind === 'fan') {
    const gust = sat((u - 0.41) / 0.53);
    wind = ease(0.35, 0.49, time);
    x += (edge + 1.2) * gust ** 1.79;
    y = ease(0.41, 0.57, u) * (0.53 + 0.17 * sin(28 * u + side)) + 0.54 * gust;
    yaw = blend(yaw, -0.84, ease(0.15, 0.32, time));
    look = -0.72 + 0.36 * wind;
    pitch = -0.35 * pulse(time, 0.12, 0.2, 0.24, 0.34) - 0.14 * wind;
    lean = -wind * (0.27 + 0.1 * sin(32 * time));
    airborne = gust > 0;
    speed = 2.2 * cos(28 * u + side);
  } else if (kind === 'balloons') {
    const lift = sat((u - 0.43) / 0.52);
    const sway = sin(18.4 * lift + side) * ease(0, 0.23, lift);
    x += 0.136 * sway;
    y = 5 * lift ** 1.85;
    lean = 0.09 * sway;
    pitch = -0.48 * pulse(time, 0.16, 0.3, 0.46, 0.59) + 0.27 * ease(0.5, 0.72, u);
    airborne = lift > 0;
    speed = 2.6 * sway;
  } else if (kind === 'trampoline') {
    const first = sat((u - 0.41) / 0.24);
    const launch = sat((u - 0.75) / 0.23);
    const squash = sin(PI * sat((u - 0.28) / 0.13)) + sin(PI * sat((u - 0.65) / 0.1));
    y = 0.34 * ease(0.05, 0.28, u) - 0.23 * squash + 1.04 * sin(PI * first) + 6 * launch;
    airborne = (first > 0 && first < 1) || launch > 0;
    speed = launch > 0 ? 4.1 : 4.3 * cos(PI * first);
    p.duck = squash > 0.14;
    lean = side * (0.11 * sin(PI * first) - 0.22 * launch);
    pitch = 0.245 * pulse(time, 0.14, 0.26, 0.32, 0.4) - 0.22 * sin(PI * first) - 0.32 * launch;
  } else if (kind === 'blackhole') {
    // The pets notice the center first. The lens stretches both the
    // animated bodies and the ground as their paws lose traction.
    const pull = ease(.28, .64, time);
    x *= 1 - .87 * pull;
    y = .68 * pull;
    pitch = -.31 * ease(.1, .26, time);
    lean = side * .4 * pull;
    airborne = pull > .05;
    wind = pull;
  }

  // Ask Blender for the clip, independent of the height of the deck or
  // the flight path. Then align the root, gaze, and trailing ears in 3D.
  p.y = airborne ? 1 : 0;
  p.vy = airborne ? speed : 0;
  pose(rig, p, t, dt, 0, -1, false, 0, 0, false, u < 0.14);
  rig.x = a.x = blend(a.start.x, x, wake);
  rig.y = a.y = a.start.y * (1 - wake) + y;
  rig.z = a.z = blend(a.start.z, z, wake);
  rig.model.position.set(a.x, a.y, a.z);
  rig.model.rotation.set(0, yaw, lean, 'ZXY');
  rig.model.quaternion.slerp(a.rotation, 1 - wake);
  const head = rig.j.head;
  head.rotation.x += pitch;
  head.rotation.y = (look - yaw) * p.dir;
  head.quaternion.slerp(a.head, 1 - wake);
  rig.blink.value = blend(a.blink, rig.blink.value, ease(0.016 + lag, 0.101 + lag, u));
  if (wind) {
    for (const name of ['earL', 'earR']) {
      const ear = rig.j[name];
      if (ear) ear.rotation.z -= p.dir * wind * (0.31 + 0.13 * sin(119 * u + side));
    }
  }
}

export class World {
  constructor(canvas, quality = presets[0]) {
    this.r = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.quality = quality;
    this.rayTracing = false;
    this.view = { width: innerWidth, height: innerHeight, sideways: false };
  }
  setRayTracing(enabled) {
    this.rayTracing = !!enabled;
    this.focus?.setRayTracing(this.rayTracing);
  }
  setQuality(quality) {
    if (quality === this.quality) return;
    this.quality = quality;
    for (const r of this.rigs ?? []) setCoatQuality(r.model, quality.id);
    this.lights?.setQuality(quality.id);
    this.weather?.setQuality(quality.id);
    this.scenery?.setQuality(quality.id);
    this.focus?.setQuality(quality.id);
    this.w = 0;
  }
  setView(view) {
    if (view.sideways !== this.view.sideways) this.scoreInset = 0;
    this.view = view;
  }
  rest() {
    this.clear();
    this.r.setSize(1, 1, false);
  }
  async start(match, stage, transition = null, weather = null) {
    this.clear();
    const scene = (this.scene = new T.Scene()),
      camera = (this.cam = new T.PerspectiveCamera(32, 1, 0.06, 91));
    this.match = match;
    this.t = 0;
    this.introPush = 0.36;
    this.cx = 0;
    const { width, height } = this.view;
    this.cz = cameraDistance(START_GAP, width / min(height, width * 1.13));
    this.jolt = 0;
    this.headLift = 0;
    this.w = 0;
    this.h = 0;
    this.stage = makeArena(stage);
    this.stage.group.name = stages[stage].name;
    scene.add(this.stage.group);
    scene.background = this.stage.background;
    scene.fog = this.stage.fog;
    this.stageIndex = stage;
    this.lights = new Lighting(scene, camera, stage, this.r, this.quality.id);
    // Rounds share this scene and its forecast. A new opponent or rematch
    // builds a fresh scene, so no weather state leaks into the next bout.
    this.weather = new Weather(this.stage.group, stage, this.lights, this.quality.id, weather);
    this.scenery = new Scenery(this.stage.group, stage, this.quality.id);
    this.focus = new Focus(this.r, scene, camera, this.quality.id, this.rayTracing);
    this.fx = new Effects(scene);
    this.snacks = new Snacks(scene);
    this.love = new Love(scene);
    this.props = new ShowProps(scene);
    const [a, b] = match.players;
    const coat = new T.TextureLoader().loadAsync(files.images['coat.webp']);
    const first = modelData(files, a.pet.id);
    const second = a.id === b.id ? first : modelData(files, b.pet.id);
    this.rigs = await Promise.all([loadPet(a, first, coat), loadPet(b, second, coat)]);
    if (match.players[0].id === match.players[1].id) markMirror(this.rigs[1].model, match.players[1].id);
    for (const r of this.rigs) {
      setCoatQuality(r.model, this.quality.id);
      scene.add(r.model);
    }
    this.render(0, transition ? 0 : 1.5, -1, 0, -1, transition);
    // Prepare the reversible coat shader before the first clap. Only a
    // fight involving Harambe needs this extra pass.
    if (this.rigs.some(r => r.pet.id === 'harambe'))
      this.scatter = new Scatter(scene, this.rigs, this.quality.id, this.lights);
  }
  nextRound(match) {
    this.scatter?.reset();
    this.match = match;
    this.introPush = 0.36;
    this.cx = this.jolt = this.headLift = 0;
    this.cz = cameraDistance(START_GAP, this.cam.aspect);
    this.fx.bursts.length = 0;
    this.scenery.clear();
    this.snacks.burst = null;
    this.rigs.forEach((rig, i) => {
      // A short rest uses no combat clock. Explicitly reset the previous
      // stride after restoring its bone sample, even at the same spawn.
      if (rig.gait) rig.gait.newRound = true;
      rig.rot = match.players[i].dir;
      rig.step = 0;
      rig.turnStart = rig.tumble = 0;
      rig.lastTravel = null;
    });
  }
  event(type, p, detail) {
    this.fx.onEvent(type, p, detail);
    this.snacks.onEvent(type, p, detail);
    this.scenery.onEvent(type, p, detail);
    if (type === 'hit') {
      impact(this.rigs[p.side], detail);
      // A blocked clap or armor with no stun must never hide a fighter who
      // can still act. An interruption immediately restores the old pose.
      this.scatter?.reset();
      if (detail.name === 'scatter' && p.stun > 0) {
        this.scatter ??= new Scatter(this.scene, this.rigs, this.quality.id, this.lights);
        this.scatter.start(p.side);
      }
      this.jolt = detail.power >= 12 ? 0.058 : 0.029;
    }
    if (type === 'parry') this.jolt = 0.027;
    if (type === 'fetch') this.jolt = 0.038;
    if (type === 'clash') this.jolt = 0.076;
  }
  interlude(transition, t, dt) {
    const { cam, match, rigs } = this;
    const { kind, u } = transition;
    const drop = kind === 'drop';
    if (this.show?.kind !== kind) {
      // The drop already establishes the opening shot. Avoid a second
      // camera push when the round announcement replaces it.
      if (drop) this.introPush = 0;
      const left = rigs[0].x <= rigs[1].x ? 0 : 1;
      this.show = {
        kind, from: cam.position.clone(), cx: this.cx, aim: this.aim ?? 1.1,
        actors: [
          actor(rigs[left], match.players[left], -1),
          actor(rigs[1 - left], match.players[1 - left], 1),
        ],
      };
      this.fx.clear();
      this.snacks.root.visible = this.love.group.visible = false;
      this.headLift = this.jolt = 0;
    }
    // Frame the stage, not the departing actors. On narrow screens step
    // back enough to keep the fan and the full width of the broom visible.
    const { actors, from, aim } = this.show;
    const half = Math.tan(cam.fov * PI / 360);
    const open = drop ? 1 : ease(0, 0.21, u);
    const trampoline = kind === 'trampoline';
    const depth = drop ? cameraDistance(START_GAP, cam.aspect)
      : max(trampoline ? 7.6 : 7.35, 3.45 / (half * cam.aspect));
    const halfWidth = depth * half * cam.aspect;
    this.cx = blend(from.x, 0, open);
    this.cz = blend(from.z, depth, open);
    cam.position.set(this.cx, blend(from.y, drop ? 1.48 : 1.66, open), this.cz);
    this.aim = drop ? blend(1.38, 1.1, ease(0.36, 0.83, u)) : blend(aim, trampoline ? 1.66 : 1.38, open);
    cam.lookAt(this.show.cx * (1 - open), this.aim, 0);
    for (const a of actors) {
      if (drop) dropIn(a, u, 2.1 + half * depth, t, dt);
      else exitPose(a, kind, u, halfWidth, t, dt);
    }
    this.props.update(transition, actors, halfWidth);
  }
  render(dt, intro, end, answer = 0, rest = -1, transition = null, calls = null) {
    const { cam, scene, match, rigs } = this;
    const width = this.view.width,
      height = min(this.view.height, Math.round(width * 1.13));
    if (this.w !== width || this.h !== height || this.dpr !== devicePixelRatio) {
      this.dpr = devicePixelRatio;
      const buffer = resolution(this.quality, width, height, this.dpr);
      this.r.setSize(buffer.width, buffer.height, false);
      if (this.w) this.cz = cameraDistance(abs(match.players[0].x - match.players[1].x), width / height);
      cam.aspect = width / height;
      cam.updateProjectionMatrix();
      this.w = width;
      this.h = height;
      this.scoreInset = 0;
    }
    if (this.viewportHeight !== this.view.height) {
      this.viewportHeight = this.view.height;
      this.scoreInset = 0;
    }
    // The HUD becomes visible one frame after the initial arena render.
    if (!this.scoreInset) {
      const bars = document.getElementById('bars')?.getBoundingClientRect();
      if (bars?.height) {
        const canvas = this.r.domElement.getBoundingClientRect();
        const rail = this.view.sideways ? canvas.right - bars.left : bars.bottom - canvas.top;
        this.scoreInset = clamp(rail / height, 0, 0.4) + 0.014;
      }
    }
    const done = end >= 0,
      t = (this.t += dt);
    this.stage.update(t, dt);
    // Scenery reacts to hits and footsteps. Weather runs on the arena's
    // continuous clock, so resetting a combo never restarts a thunderstorm.
    this.weather.update(t);
    this.scenery.update(dt, match);
    // The photographed arenas already have atmospheric depth.
    const blur = [0.22, 0.17, 0.2, 0.2, 0.2][this.stageIndex - 4] ?? 0.57;
    if (transition) {
      this.scatter?.reset();
      this.interlude(transition, t, dt);
      scene.updateMatrixWorld();
      if (transition.kind === 'dust') {
        this.dust ??= new Dust(scene, rigs, this.quality.id, this.lights);
        this.dust.update(transition.u, dt);
      }
      this.lights.update(rigs);
      const aperture = blur + (done ? 0.41 * (1 - ease(0, 0.21, transition.u)) : 0);
      if (transition.kind === 'blackhole' || transition.kind === 'hole') {
        this.collapse ??= new Collapse(transition.kind);
        this.collapse.render(this.focus, aperture, transition.u);
      } else this.focus.render(aperture);
      return;
    }
    this.show = null;
    this.props.update(null);
    const [a, b] = match.players;
    const mid = (a.x + b.x) * 0.5,
      dist = abs(a.x - b.x);
    // A close hit can leave the visible snouts farther apart than the
    // gameplay anchors. Start on that exact frame, including a midair turn.
    for (const r of rigs) {
      if (!done) r.arrival = null;
      else if (!r.arrival) {
        r.arrival = {
          x: r.x, y: r.y, z: r.z, root: r.model.quaternion.clone(), head: r.j.head.quaternion.clone(),
        };
        r.contact = 0; // The saved x already includes the previous frame's push.
      }
    }
    const finale = done ? celebration(match.celebration, end, match.players, match.winner, rigs) : null;
    const close = done ? ease(0.06, 1.06, end) : 0;
    const air = max(a.y, b.y) * (1 - close);
    // Leave a strip below the paws for the lesson. On phones the controls
    // wrap into more rows, so the tutor needs more of the frame.
    const practiceDistance = match.lesson ? (height < 500 ? 8.4 : 6.8) : 0;
    const cz = max(practiceDistance, cameraDistance(dist, cam.aspect, air));
    // The lap starts sooner than a nuzzle. Follow the actual pair instead
    // of lagging behind an imagined path from the last combat midpoint.
    if (finale) {
      const center = (finale.players[0].x + finale.players[1].x) / 2;
      this.cx = blend(this.cx, center, ease(0, .17, end));
    } else this.cx = blend(this.cx, mid, 1 - exp(-dt * 7));
    this.cz = blend(
      this.cz,
      blend(cz, max(finale?.distance ?? 4.33, 3.35 / (cam.aspect * 0.53)), close) +
        0.77 * pulse(end, 0.32, 0.83, 1.32, 1.66),
      1 - exp(-dt * (air > 0.12 ? 9 : 6)),
    );
    this.jolt *= exp(-dt * 17);
    // A modest rise lets us see both pets when one runs behind the other.
    const lap = done && match.celebration === 'chase' ? pulse(end, .15, .94, 2.50, 3.44) : 0;
    const lift = air * 0.47;
    cam.position.set(
      this.cx + sin(t * 177) * this.jolt + sin(t * 0.94) * 0.28 * close,
      1.48 + lift * 0.31 + this.jolt * sin(t * 132) + 0.12 * close + 1.04 * lap,
      this.cz + this.introPush * intro,
    );
    rigs.forEach((rig, i) => {
      let p = match.players[i];
      const won = match.winner === i;
      // Combat freezes at the winning hit. Continue the vowel on the celebration clock.
      const finishingHa =
        won && p.move?.name === beam.name && p.move.age >= p.move.start
          ? finalHa(p.move.age - p.move.start + max(0, rest, end))
          : 0;
      // Let the impact read, then land and catch a breath. Reserve the celebration for the deciding round.
      if (rest >= 0.12) {
        const y = max(0, p.y - 9.8 * (rest - 0.12) ** 2);
        p = { ...p, y, vy: 0, walk: 0, dash: 0, flip: 0, move: null, guard: false, duck: !won,
          thrust: 0, brake: 0, landing: 0, charge: 0, stun: 0, flash: 0, parry: 0, purr: 0 };
      }
      const finish = finale?.players[i];
      if (finish) {
        // Never advance combat or reuse the last hit's impulse for a victory lap.
        const dir = i === finale.left ? 1 : -1;
        p = { ...p, dir, performanceWalk: true, walk: dir * finish.walk, dash: 0,
          x: finish.x, y: finish.y, vy: 0, thrust: 0, brake: 0, landing: 0,
          guard: false, duck: false, stun: 0, flash: 0, move: null, flip: 0 };
      }
      // Freeze the body springs during hit-stop. Celebrations and rests use
      // the animation clock because the match clock has already stopped.
      rig.gaitTime = rest >= .12 || finish ? undefined : match.time;
      pose(rig, p, t, dt, intro, end, won, answer, finishingHa, finish, false, calls?.[i]);
      if (finish && end < .36) {
        const mix = 1 - ease(0, .36, end);
        rig.model.quaternion.slerp(rig.arrival.root, mix);
        rig.j.head.quaternion.slerp(rig.arrival.head, mix);
        rig.model.position.y = rig.y = blend(rig.y, rig.arrival.y, mix);
        pivotAtBelly(rig);
      }
    });
    const palmHeight = finale?.contact
      ? highFive(rigs[finale.left], rigs[1 - finale.left], finale.contact)
      : 0;
    // After arrival, the pair travels in depth and may exchange screen
    // sides. Stop enforcing left/right order before they begin the lap.
    if (end < .7) separatePoses(rigs, match.players, dt, 1 - ease(.35, .7, end));
    scene.updateMatrixWorld();
    const aim = (match.lesson && height < 500 ? 0.86 : 1.1) + lift - 0.16 * close;
    const inset = done ? 0.025 : this.scoreInset;
    const target = frameHeads(cam, rigs, aim, inset);
    this.cz = cam.position.z - this.introPush * intro;
    this.headLift = max(target - aim, this.headLift * exp(-dt * 8));
    this.aim = aim + this.headLift;
    cam.lookAt(this.cx, this.aim, 0);
    // A finishing clap should also reassemble the rival before the hug.
    this.scatter?.update(dt, match.players, max(0, rest, end));
    this.lights.update(rigs);
    this.fx.update(dt, match, rigs);
    this.snacks.update(dt, match);
    // Keep the lap and jump silhouettes clear. The hearts arrive with
    // the clap or the settling pair, instead of floating between runners.
    if (done) this.love.update(celebrationFXTime(match.celebration, end),
      rigs[match.winner], rigs[1 - match.winner], palmHeight, end - 2,
      match.celebration === 'nuzzle');
    this.focus.render(blur + 0.41 * close);
  }
  clear() {
    if (!this.scene) return;
    if (this.collapse) this.r.domElement.style.opacity = '';
    this.props?.clear();
    this.show = this.props = null;
    // A partially loaded arena can also be dismissed. Helpers hold scene
    // references even after releasing their WebGL resources.
    for (const key of ['scatter', 'dust', 'collapse', 'love', 'fx', 'snacks', 'focus', 'weather', 'scenery', 'lights', 'stage']) {
      this[key]?.dispose();
      this[key] = null;
    }
    for (const r of this.rigs || []) {
      r.model.traverse((o) => {
        o.skeleton?.dispose();
        o.material?.dispose();
        o.geometry?.dispose();
      });
      if (r === this.rigs[0]) r.coat.dispose();
      r.map.dispose();
    }
    this.rigs = [];
    this.scene.clear();
    this.scene = null;
    this.cam = null;
    this.match = null;
  }
}
