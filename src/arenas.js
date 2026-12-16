// Stages use seeded scenery, a few batches of geometry, and original painted canvases.
// World scale: the playing surface runs along X, ground is Y=0, the audience is at +Z.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { spring } from './spring.js';
import { treasure } from './treasure.js';
import { desert } from './desert.js';
import { zoo } from './zoo.js';
import { volcano } from './volcano.js';

export const stages = [
  { name: 'Neon Heights', subtitle: 'After hours on the skyline', color: '#49dcff' },
  { name: 'Sakura Steps', subtitle: 'Sunset at the shrine', color: '#ff9c96' },
  { name: 'Couch Kingdom', subtitle: 'The warmest spot in the house', color: '#ffcb73' },
  { name: 'Moonlit Cove', subtitle: 'High tide on the treasure coast', color: '#77efe9' },
  { name: 'Spring', subtitle: 'Saratoga Springs', color: '#b7de87' },
  { name: 'Treasure Island', subtitle: 'San Francisco Bay', color: '#ffa382' },
  { name: 'Desert', subtitle: 'Kalahari dunes', color: '#ffbf57' },
  { name: 'Zoo', subtitle: 'Gorilla habitat', color: '#96ed93' },
  { name: 'Volcano', subtitle: 'Puʻu ʻŌʻō at dusk', color: '#ff8548' },
];

const PI = Math.PI,
  TAU = 2 * PI,
  sin = Math.sin,
  cos = Math.cos;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
function paint(w, h, fn) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  fn(c.getContext('2d', { willReadFrequently: true }), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function gradient(g, stops) {
  stops.forEach(([i, c]) => g.addColorStop(i, c));
  return g;
}
function poly(c, col, ...coords) {
  c.beginPath();
  for (let i = 0; i < coords.length; i += 2) c.lineTo(coords[i], coords[i + 1]);
  c.closePath();
  c.fillStyle = col;
  c.fill();
}
function oval(c, col, x, y, rx, ry = rx, angle = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, angle, 0, TAU);
  c.fillStyle = col;
  c.fill();
}
function paw(c, col, x, y, s, angle = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(s, s);
  c.beginPath();
  c.moveTo(-0.7, 0.54);
  c.bezierCurveTo(-0.7, 0.27, -0.23, -0.24, 0, -0.24);
  c.bezierCurveTo(0.23, -0.24, 0.7, 0.27, 0.7, 0.54);
  c.bezierCurveTo(0.7, 0.94, 0.24, 0.77, 0, 0.77);
  c.bezierCurveTo(-0.24, 0.77, -0.7, 0.94, -0.7, 0.54);
  c.fillStyle = col;
  c.fill();
  for (const i of [-1, 1]) {
    oval(c, col, i * 0.3, -0.65, 0.23, 0.33, i * 0.24);
    oval(c, col, i * 0.8, -0.22, 0.195, 0.3, i * 0.42);
  }
  c.restore();
}
function line(c, col, w, ...coords) {
  c.strokeStyle = col;
  c.lineWidth = w;
  c.beginPath();
  for (let i = 0; i < coords.length; i += 2) c.lineTo(coords[i], coords[i + 1]);
  c.stroke();
}
function light(c, x, y, r, col) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col);
  g.addColorStop(1, col.slice(0, 7) + '00');
  c.fillStyle = g;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}
function grain(c, rnd, amount = 9) {
  const { width: w, height: h } = c.canvas;
  const p = c.getImageData(0, 0, w, h);
  for (let i = 0, d = p.data; i < d.length; i += 4) {
    const k = (rnd() - 0.5) * amount;
    d[i] += k;
    d[i + 1] += k;
    d[i + 2] += k;
  }
  c.putImageData(p, 0, 0);
}

// Bake static meshes into one vertex-colored draw call for each material.
function batch(group, objects, material) {
  if (!objects.length) {
    material.dispose();
    return;
  }
  const n = objects.reduce((v, o) => v + o.geometry.attributes.position.count, 0);
  const p = new Float32Array(n * 3),
    normals = new Float32Array(n * 3),
    colors = new Float32Array(n * 3);
  const a = [],
    v = V(),
    m = new THREE.Matrix3();
  let start = 0;
  for (const mesh of objects) {
    const {
      geometry: g,
      userData: { color },
    } = mesh;
    const { position, normal } = g.attributes;
    mesh.updateMatrix();
    m.getNormalMatrix(mesh.matrix);
    for (let i = 0; i < position.count; i++) {
      const offset = (i + start) * 3;
      v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrix).toArray(p, offset);
      v.fromBufferAttribute(normal, i).applyNormalMatrix(m).toArray(normals, offset);
      color.toArray(colors, offset);
    }
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) a.push(start + g.index.getX(i));
    } else {
      for (let i = 0; i < position.count; i++) a.push(start + i);
    }
    start += position.count;
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(p, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.setIndex(a);
  group.add(new THREE.Mesh(geom, material));
  objects.length = 0;
}
function studio(group, seed) {
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const range = (a, b) => a + rand() * (b - a);
  const choose = (a) => a[Math.floor(rand() * a.length)];
  const flat = [],
    lit = [],
    ticks = [];
  const cube = new THREE.BoxGeometry(),
    ball = new THREE.SphereGeometry(1, 12, 8);
  const rock = new THREE.IcosahedronGeometry(1, 0),
    leaf = new THREE.SphereGeometry(1, 7, 4);
  const placeholder = new THREE.MeshBasicMaterial();
  function part(g, col, x, y, z, w = 1, h = 1, d = 1, unlit = false) {
    const o = new THREE.Mesh(g, placeholder);
    o.position.set(x, y, z);
    o.scale.set(w, h, d);
    o.userData.color = new THREE.Color(col);
    (unlit ? flat : lit).push(o);
    return o;
  }
  const box = (col, x, y, z, w, h, d, l = false) => part(cube, col, x, y, z, w, h, d, l);
  const sph = (col, x, y, z, w, h = w, d = w, l = false) => part(ball, col, x, y, z, w, h, d, l);
  const bud = (col, x, y, z, w, h = w, d = w, l = false) => part(leaf, col, x, y, z, w, h, d, l);
  const stone = (col, x, y, z, w, h = w, d = w, l = false) => part(rock, col, x, y, z, w, h, d, l);
  const cushion = (col, x, y, z, w, h, d, r) =>
    part(new RoundedBoxGeometry(w, h, d, 3, r), col, x, y, z);
  const cyl = (col, x, y, z, r, h, rt = r, n = 12, l = false) =>
    part(new THREE.CylinderGeometry(rt, r, h, n), col, x, y, z, 1, 1, 1, l);
  const up = V(0, 1, 0);
  function pole(col, a, b, r, rt = r, n = 7, l = false) {
    const v = b.clone().sub(a);
    const o = cyl(col, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, r, v.length(), rt, n, l);
    o.quaternion.setFromUnitVectors(up, v.normalize());
    return o;
  }
  function plane(map, x, y, z, w, h, opts = {}) {
    const mat = new THREE.MeshBasicMaterial({ map, ...opts });
    const a = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    a.position.set(x, y, z);
    group.add(a);
    return a;
  }
  let glowMap = null,
    shadowMap = null;
  function glow(x, y, z, col, w, h = w, alpha = 0.7) {
    if (!glowMap)
      glowMap = paint(128, 128, (c) => {
        c.fillStyle = gradient(c.createRadialGradient(64, 64, 0, 64, 64, 64), [
          [0, '#fff'],
          [0.14, '#ffffffb0'],
          [0.38, '#ffffff52'],
          [0.72, '#ffffff11'],
          [1, '#ffffff00'],
        ]);
        c.fillRect(0, 0, 128, 128);
      });
    return plane(glowMap, x, y, z, w, h, {
      color: col,
      blending: THREE.AdditiveBlending,
      fog: false,
      transparent: true,
      depthWrite: false,
      opacity: alpha,
    });
  }
  function shadow(x, z, w, d, alpha = 0.55, y = 0.005) {
    if (!shadowMap)
      shadowMap = paint(128, 128, (c) => {
        c.fillStyle = gradient(c.createRadialGradient(64, 64, 0, 64, 64, 64), [
          [0, '#17101d'],
          [0.4, '#17101ded'],
          [1, '#17101d00'],
        ]);
        c.fillRect(0, 0, 128, 128);
      });
    const o = plane(shadowMap, x, y, z, w, d, { transparent: true, opacity: alpha, depthWrite: false });
    o.rotation.x = -PI / 2;
    return o;
  }
  function sky(painter) {
    const tex = paint(2200, 960, (c, w, h) => {
      c.translate(1100, 480);
      painter(c);
      grain(c, rand, 5);
    });
    // Preserve the center of the painted skyline and continue it at the
    // margins of ultrawide monitors.
    tex.wrapS = THREE.MirroredRepeatWrapping;
    tex.repeat.x = 2;
    tex.offset.x = -0.5;
    plane(tex, 0, 1.65, -42, 176, 38.4, { fog: false });
  }
  // Only repeat the near edge of a floor texture. This preserves the single
  // central emblem, shoreline or shadow in the playable area at any zoom.
  function floor(map, width, depth, z, y, band = 1.06) {
    map.wrapS = THREE.MirroredRepeatWrapping;
    const geometry = new THREE.PlaneGeometry(54, depth, 1, 21);
    const { position, uv } = geometry.attributes;
    const colors = [];
    for (let i = 0; i < position.count; i++) {
      const row = Math.floor(i / 2);
      const d = row === 0 ? -depth / 2 : depth / 2 + (row - 1) * band;
      position.setY(i, -d);
      uv.setXY(i, position.getX(i) / width + 0.5, row === 0 ? 1 : (((row - 1) % 2) * band) / depth);
      const tone = 1 - 0.62 * THREE.MathUtils.smoothstep(d, depth / 2, depth / 2 + 12);
      colors.push(tone, tone, tone);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map, vertexColors: true }));
    mesh.rotation.x = -PI / 2;
    mesh.position.set(0, y, z);
    group.add(mesh);
    return mesh;
  }
  function surface(painter, noise = 11, extend = true) {
    const map = paint(2160, 720, (c, w, h) => {
      c.translate(1080, 360);
      painter(c);
      grain(c, rand, noise);
    });
    if (extend) return floor(map, 18, 6, 0, 0);
    const rug = plane(map, 0, 0, 0, 18, 6);
    rug.rotation.x = -PI / 2;
    return rug;
  }
  function particles(mode, n) {
    const petals = mode === 'petals',
      rain = mode === 'rain';
    const map = paint(32, 32, (c) => {
      if (petals) {
        c.beginPath();
        c.moveTo(16, 29);
        c.bezierCurveTo(-5, 16, 10, -5, 16, 6);
        c.bezierCurveTo(25, -4, 37, 15, 16, 29);
        c.fillStyle = '#ffe8ed';
        c.fill();
      } else light(c, 16, 16, 16, '#ffffff');
    });
    const g = new THREE.PlaneGeometry(1, 1);
    const m = new THREE.MeshBasicMaterial({
      map,
      color: petals ? '#ffbacb' : rain ? '#9bceff' : '#ffdf90',
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      opacity: petals ? 0.9 : rain ? 0.28 : 0.8,
      blending: petals ? THREE.NormalBlending : THREE.AdditiveBlending,
    });
    const points = new THREE.InstancedMesh(g, m, n);
    points.frustumCulled = false;
    group.add(points);
    const data = Array.from({ length: n }, () => [
      range(-8, 8),
      range(0, 6),
      range(-7, 1),
      range(0.55, 1.4),
      range(0, TAU),
    ]);
    const o = new THREE.Object3D();
    ticks.push((t) => {
      data.forEach(([x, y, z, s, p], i) => {
        if (petals) {
          o.rotation.set(t * 2 + p, t * 1.4 + p, t * 1.85 + p);
          o.position.set(
            ((x + 8 + 0.45 * t * s) % 16) - 8 + 0.35 * cos(2 * t + p),
            6 - ((y + t * 0.53 * s) % 6),
            z,
          );
          o.scale.setScalar(0.087 * s);
        } else if (rain) {
          o.rotation.z = -0.21;
          o.position.set(x + ((0.18 * (y + 8 * t * s)) % 1.08), 6 - ((y + 8 * t * s) % 6), z);
          o.scale.set(0.013, 0.32 * s, 1);
        } else {
          o.position.set(x + 0.37 * sin(0.6 * t + p), y + 0.23 * sin(t + p), z);
          o.scale.setScalar((0.024 + 0.018 * sin(1.25 * t + p)) * s);
        }
        o.updateMatrix();
        points.setMatrixAt(i, o.matrix);
      });
      points.instanceMatrix.needsUpdate = true;
    });
  }
  function finish() {
    batch(group, lit, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    batch(group, flat, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    placeholder.dispose();
    ticks.forEach((fn) => fn(0, 0));
    return (t, dt) => ticks.forEach((fn) => fn(t, dt));
  }
  return {
    group,
    rand,
    range,
    choose,
    ticks,
    box,
    sph,
    bud,
    stone,
    cushion,
    cyl,
    pole,
    plane,
    glow,
    shadow,
    sky,
    surface,
    floor,
    particles,
    finish,
  };
}

function stars(c, rnd, n) {
  for (let i = 0; i < n; i++) {
    const x = rnd() * 2200 - 1100,
      y = rnd() * 490 - 480;
    c.globalAlpha = rnd() * 0.8;
    oval(c, '#fff6ef', x, y, 0.35 + rnd() * 0.8);
    if (i % 25 === 0) {
      light(c, x, y, 7, '#b8d6ffbb');
      line(c, '#ccdfff', 0.66, x - 3, y, x + 3, y);
      line(c, '#ccdfff', 0.66, x, y - 4, x, y + 4);
    }
  }
  c.globalAlpha = 1;
}

function neon(s) {
  const { rand, range, choose, sky, surface, plane, box, cyl, sph, ticks, glow } = s;
  sky((c) => {
    c.fillStyle = gradient(c.createLinearGradient(0, -480, 0, 200), [
      [0, '#080622'],
      [0.32, '#171449'],
      [0.57, '#452673'],
      [0.76, '#c655a8'],
      [1, '#19133e'],
    ]);
    c.fillRect(-1100, -480, 2200, 960);
    stars(c, rand, 600);
    light(c, -98, -188, 130, '#a98ef4aa');
    oval(c, '#fbd9ff', -98, -188, 43);
    for (let i = 0; i < 55; i++) {
      const x = range(-938, 938),
        y = range(-270, 45);
      oval(c, '#7e55bc2e', x, y, range(30, 165), range(1, 4), -0.035);
    }
    for (let k = 0; k < 2; k++)
      for (let x = -1110; x < 1100;) {
        const w = range(12, 58),
          y = range(-147, 8) + k * 52;
        c.fillStyle = k ? '#211744' : '#633885';
        c.fillRect(x, y, w, 480);
        c.fillRect(x + 5, y - 10, w * 0.44, 15);
        c.fillRect(x + 8, y - 24, 1, 27);
        for (let yy = y + 4; yy < 92; yy += 5)
          for (let xx = x + 2; xx < x + w - 3; xx += 5)
            if (rand() > 0.74) {
              c.fillStyle = choose(['#f773bc8c', '#448ee0ca', '#f4cef077']);
              c.fillRect(xx, yy, 3, 1.8);
            }
        x += w + range(1, 7);
      }
  });
  function tower(x, z, y, w, d, accent) {
    const color = choose(['#101332', '#161337', '#190f31', '#131634']);
    box(color, x, y / 2 - 1.7, z, w, y + 3.4, d, true);
    const front = z + d / 2;
    box('#0b1027', x, y - 0.04, z, w + 0.07, 0.15, d + 0.1, true);
    box('#171037', x - 0.1, y + 0.13, z, w * 0.62, 0.23, d * 0.5, true);
    if (rand() > 0.4) {
      box(accent, x, y - 0.16, front + 0.02, w, 0.054, 0.03, true);
      cyl('#12132c', x, y + 0.36, z, 0.026, 0.67);
      sph('#ff5b90', x, y + 0.74, z, 0.04, 0.047, 0.04, true);
    }
    const step = choose([0.19, 0.27, 0.33]);
    for (let j = y - 0.41; j > -1.8; j -= step) {
      if (rand() < 0.18) continue;
      if (rand() < 0.18) box(accent, x, j, front + 0.011, w * 0.9, 0.033, 0.016, true);
      else
        for (let i = -w / 2 + 0.17; i < w / 2 - 0.06; i += 0.23)
          if (rand() < 0.45) {
            const col = choose([accent, '#834981', '#275091', '#1a3065', '#82b1dc']);
            box(col, x + i, j, front + 0.011, 0.135, 0.065, 0.016, true);
          }
    }
    // A few dimensional edges and skyline highlights break up long facades.
    const side = x < 0 ? 1 : -1;
    box('#0c102c', x + side * w * 0.48, y * 0.5 - 1, z + d / 2 + 0.02, 0.051, y + 1.91, 0.023, true);
    box('#111132', x + side * w * 0.506, y * 0.5 - 1, z, 0.021, y + 1.9, d * 0.985, true);
    for (let j = y - 0.25; j > -0.45; j -= 0.21) {
      box('#365489', x + side * w * 0.525, j, z, 0.036, 0.045, d * 0.75, true);
    }
    if (rand() < 0.4) box(accent, x + 0.45 * w, y * 0.5, z + d / 2 + 0.02, 0.038, y, 0.02, true);
  }
  for (const z of [-20, -13, -8.5]) {
    for (let x = -16; x < 16;) {
      const w = range(1.1, 2.6);
      const ht = range(0.2, 0.98) * (2.4 - z * 0.19) * (Math.abs(x) < 2 ? 0.42 : 1);
      tower(x, z, ht, w, range(1.1, 2.6), choose(['#326cca', '#e54aab', '#6871da', '#4596d4']));
      x += w + range(0.05, 0.6);
    }
  }
  glow(-3.6, 1.6, -5.3, '#da358a', 7.8, 6.2, 0.161);
  glow(3.82, 1.63, -4.7, '#1396ff', 7.8, 6.2, 0.142);
  glow(0.05, 1.52, -6.14, '#9850f8', 9.4, 1.9, 0.153);
  glow(-0.03, 1.44, -5.8, '#ffc1ef', 8.5, 0.072, 0.142);
  const spire = 3.2;
  cyl('#24113e', spire, 2.4, -18.3, 1.18, 6.8, 0.31);
  for (let i = 0; i < 2; i++) {
    cyl('#161039', spire, 5.3 + i * 0.49, -18.3, 0.8 - 0.22 * i, 0.4, 0.63 - 0.2 * i, 12, true);
    cyl('#ffa1ee', spire, 5.2 + i * 0.49, -18.3, 0.8 - 0.22 * i, 0.06, 0.79 - 0.22 * i, 12, true);
  }
  cyl('#ca4a89', spire, 6.57, -18.3, 0.09, 2, 0.028);
  sph('#fff6f7', spire, 7.6, -18.3, 0.059, 0.065, 0.059, true);
  glow(spire, 7.6, -18, '#ff438b', 0.9);
  function sign(x, z, h, w, cat) {
    const color = cat ? '#ff339e' : '#43dcff',
      dark = cat ? '#420d39' : '#082551';
    const tex = paint(512, 512, (c) => {
      c.fillStyle = dark;
      c.fillRect(0, 0, 512, 512);
      c.lineJoin = c.lineCap = 'round';
      c.shadowColor = color;
      c.shadowBlur = 17;
      for (let pass = 0; pass < 2; pass++) {
        const ink = pass ? (cat ? '#ffd5f0' : '#cbfbff') : color;
        c.strokeStyle = ink;
        c.lineWidth = pass ? 5 : 18;
        c.beginPath();
        if (c.roundRect) c.roundRect(20, 20, 472, 472, 32);
        else c.rect(20, 20, 472, 472);
        c.stroke();
        c.beginPath();
        c.arc(256, 256, 190, 0, TAU);
        c.stroke();
        if (cat) {
          c.beginPath();
          c.moveTo(128, 250);
          c.lineTo(148, 133);
          c.lineTo(224, 184);
          c.bezierCurveTo(242, 179, 270, 179, 288, 184);
          c.lineTo(364, 133);
          c.lineTo(384, 250);
          c.bezierCurveTo(405, 409, 108, 409, 128, 250);
          c.stroke();
          oval(c, ink, 209, 255, 11, 19);
          line(c, ink, c.lineWidth, 287, 260, 314, 248, 331, 260);
          c.beginPath();
          c.arc(237, 286, 19, 0, PI);
          c.moveTo(294, 286);
          c.arc(275, 286, 19, 0, PI);
          c.stroke();
          for (const i of [-1, 1])
            for (const j of [-1, 1])
              line(c, ink, c.lineWidth, 256 + i * 117, 289 + j * 8, 256 + i * 175, 289 + j * 22);
        } else paw(c, ink, 256, 266, 136, -0.21);
      }
      for (let i = 0; i < 512; i += 4) line(c, '#07053440', 1.8, 0, i, 512, i);
    });
    tower(x, z - 1.1, h - w * 0.39, w * 1.13, 1.7, cat ? '#ff4990' : '#4f9de7');
    for (const j of [-0.3, 0.3]) box('#080e22', x + w * j, h - 0.64, z - 0.17, 0.065, w, 0.08);
    box('#080722', x, h, z - 0.106, w + 0.14, w + 0.14, 0.2);
    const board = plane(tex, x, h, z, w, w);
    board.rotation.y = cat ? 0.12 : -0.12;
    board.position.z += 0.18;
    board.material.fog = false;
    const a = glow(x, h, z + 0.38, color, w * 2.12, w * 2.12, 0.27);
    ticks.push((t) => {
      a.material.opacity = 0.23 + 0.04 * sin(t * 4 + x);
    });
  }
  sign(-3.9, -5.2, 2.43, 1.84, true);
  sign(4.6, -6.8, 2.61, 1.88, false);
  function lightTrain(y, z, dir, col) {
    const o = glow(0, y, z, col, 1.1, 0.06);
    ticks.push((t) => {
      o.position.x = dir * (((t * 3 + y * 15) % 26) - 13);
    });
  }
  glow(-3, 0.122, -2.06, '#ff0a68', 8.1, 0.7, 0.295);
  glow(3, 0.122, -2.06, '#057fff', 8.1, 0.7, 0.295);
  lightTrain(1.2, -6.3, 1, '#3df5ff');
  lightTrain(1.5, -5.4, -1, '#ffc5fb');
  // Silhouette rail with cyan runway markers and pulsing edge lamps.
  for (let j = -19; j <= 19; j++) {
    box('#0b0d20', j, -0.055, -2.3, 0.11, 1.2, 0.11);
    box('#4e526d', j, 0.49, -2.3, 0.13, 0.09, 0.15);
    box('#86ecff', j, 0.53, -2.21, 0.08, 0.045, 0.02, true);
    if (j % 2 === 0 && Math.abs(j) <= 10) glow(j, 0.53, -2.18, '#4698ff', 0.86, 0.4, 0.6);
    box('#0a0a20', j, 0.06, -2.3, 0.96, 0.16, 0.26);
    box(j < 0 ? '#ff4998' : '#22cbff', j, 0.104, -2.148, 0.85, 0.033, 0.026, true);
  }
  for (const y of [0.2, 0.32, 0.49]) box('#0a112d', 0, y, -2.3, 39, y === 0.49 ? 0.055 : 0.016, 0.04);
  surface((c) => {
    c.fillStyle = gradient(c.createLinearGradient(-800, 0, 800, 0), [
      [0, '#1b1a3e'],
      [0.37, '#392455'],
      [0.52, '#202350'],
      [0.72, '#153459'],
      [1, '#29264d'],
    ]);
    c.fillRect(-1080, -360, 2160, 720);
    for (let y = -320; y < 380; y += 123)
      for (let x = -1080; x < 1080; x += 180) {
        c.strokeStyle = '#7581b752';
        c.lineWidth = 2;
        c.strokeRect(x + 1, y + 3, 177, 120);
        c.strokeStyle = '#0b0a25';
        c.lineWidth = 3;
        c.strokeRect(x, y, 180, 123);
        for (const j of [8, 172]) for (const k of [9, 114]) oval(c, '#090d28', x + j, y + k, 2.1);
      }
    for (const sign of [-1, 1]) {
      const color = sign < 0 ? '#ff2096' : '#26e2ff';
      light(c, sign * 329, -205, 220, color + '45');
      for (let i = 0; i < 3200; i++) {
        const x = sign * range(169, 478),
          y = range(-268, 260);
        const v = Math.exp(-Math.pow((Math.abs(x) - 260 + y * 0.21) / 69, 2));
        c.fillStyle =
          color +
          Math.floor(v * rand() * 70)
            .toString(16)
            .padStart(2, '0');
        c.fillRect(x, y, range(4, 47), range(0.8, 4));
      }
    }
    c.strokeStyle = '#b5bddc59';
    c.lineWidth = 2;
    for (const r of [149, 155, 175]) {
      c.setLineDash(r === 155 ? [22, 4] : []);
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      c.stroke();
    }
    paw(c, '#9fa6d840', 0, 9, 84);
    c.setLineDash([]);
    for (const y of [-240, 195]) {
      c.fillStyle = '#131330';
      c.fillRect(-1080, y, 2160, 21);
      for (let i = -1080; i < 1080; i += 34)
        poly(c, '#7d799a', i, y + 3, i + 14, y + 3, i + 26, y + 18, i + 12, y + 18);
      line(c, '#bdceee', 2, -1080, y + 26, 1080, y + 26);
    }
  }, 18);
  s.particles('rain', 300);
  return ['#140e31', new THREE.FogExp2('#533678', 0.046)];
}

function shrine(s) {
  const { rand, range, choose, sky, surface, plane, box, cyl, sph, bud, pole, glow } = s;
  sky((c) => {
    c.fillStyle = gradient(c.createLinearGradient(0, -480, 0, 210), [
      [0, '#402558'],
      [0.33, '#d55f89'],
      [0.58, '#ff9669'],
      [0.73, '#ffdb98'],
      [1, '#713e71'],
    ]);
    c.fillRect(-1100, -480, 2200, 960);
    light(c, -4, -83, 248, '#fff695db');
    oval(c, '#fff8cd', -4, -83, 68);
    for (let i = 0; i < 65; i++) {
      const x = range(-990, 990),
        y = range(-258, -13);
      oval(
        c,
        choose(['#ffedb838', '#fff7d141', '#cc567d42']),
        x,
        y,
        range(32, 170),
        range(0.6, 2.4),
        -0.016,
      );
    }
    for (let k = 0; k < 4; k++) {
      const ridge = [];
      let y = 0;
      for (let i = -1100; i <= 1100; i += 3) {
        y = 0.85 * y + range(-4, 4);
        ridge.push(i, -76 + 54 * k + 72 * sin(i * 0.008 + 2 + k * 2) + 28 * sin(i * 0.018 + k) + y);
      }
      poly(c, ['#e38187', '#bc5476', '#73466e', '#623867'][k], -1100, 480, ...ridge, 1100, 480);
      c.fillStyle = gradient(c.createLinearGradient(0, -70 + 42 * k, 0, 120 + 42 * k), [
        [0, '#ffc69200'],
        [1, '#ffc692a0'],
      ]);
      c.fillRect(-1100, -300, 2200, 800);
    }
    for (let i = 0; i < 7; i++) {
      const x = range(68, 300),
        y = range(-126, -70);
      line(c, '#763d61', 1.5, x - 7, y - 3, x - 3, y - 2, x, y + 1, x + 3, y - 2, x + 7, y - 3);
    }
  });
  function pagoda(x, y, z, w, n) {
    const roof = '#341942',
      wood = '#642340';
    for (let i = 0; i < n; i++) {
      const half = w * (1 - i * 0.074);
      const bottom = y + 0.5;
      box(wood, x, y, z, half * 1.19, 1.04, 1.54);
      box('#301533', x, y - 0.33, z, half * 1.27, 0.15, 1.68);
      for (let k = -2; k <= 2; k++) {
        box('#ffa64e', x + k * half * 0.217, y + 0.009, z + 0.782, half * 0.112, 0.34, 0.02, true);
        box(wood, x + k * half * 0.217, y + 0.04, z + 0.802, half * 0.117, 0.03, 0.02);
      }
      box(roof, x, bottom - 0.12, z, half * 1.46, 0.14, 1.8);
      box(roof, x, bottom, z, half * 1.72, 0.13, 1.89);
      box(roof, x, bottom + 0.174, z, half * 1.19, 0.29, 1.46);
      for (const sign of [-1, 1]) {
        box(roof, x + sign * half * 0.51, bottom + 0.23, z, half * 0.81, 0.14, 1.75).rotation.z =
          -sign * 0.36;
        box(roof, x + sign * half * 0.88, bottom + 0.08, z, half * 0.36, 0.12, 1.9).rotation.z =
          sign * 0.25;
      }
      y += 1.03;
    }
    cyl(roof, x, y + 0.01, z, 0.4, 0.41, 0.06, 5);
    cyl(roof, x, y + 0.57, z, 0.047, 1.34, 0.011);
    for (let i = 0; i < 6; i++) cyl(roof, x, y + 0.2 + i * 0.103, z, 0.18 - i * 0.015, 0.05);
  }
  pagoda(6.15, 0.16, -16, 1.95, 5);
  pagoda(-9, -2, -19, 2.6, 6);
  for (let i = 0; i < 85; i++) {
    const x = range(-15, 15),
      z = range(-14, -6),
      h = range(0.8, 3) + Math.abs(x) * 0.21;
    const tint = choose(['#422244', '#49214d', '#352248']);
    cyl(tint, x, h * 0.277 - 1.94, z, 0.36, h * 0.55 + 1.26, 0.166, 6);
    bud('#532548', x, h * 0.552 - 1.1, z, 0.62, 0.58, 0.56);
    bud('#592951', x + 0.289, h * 0.552 - 1.15, z + 0.13, 0.49, 0.467, 0.525);
  }
  glow(-0.04, 2.23, -5.36, '#ff9f54', 7.5, 3.8, 0.29);
  // Stone footing behind the balustrade.
  box('#472038', 0, 0.037, -4.985, 7, 0.293, 1.16);
  // Gate, lintel and shimenawa.
  const red = '#a9251c',
    ink = '#271228',
    brass = '#c88843';
  const gate = -4.94;
  for (const i of [-1, 1]) {
    const x = i * 2.21;
    cyl(red, x, 1.4, gate, 0.168, 3.5, 0.129, 18).rotation.z = i * 0.038;
    cyl(ink, x, 0.315, gate, 0.21, 1.13, 0.18, 18);
    for (const y of [0.83, 2.51, 3.14]) cyl(brass, x, y, gate, 0.178, 0.068);
    box(ink, x, 3.08, gate, 0.46, 0.13, 0.46);
  }
  box(red, 0, 2.66, gate, 5.64, 0.155, 0.24);
  box(red, 0, 3.12, gate, 6.31, 0.196, 0.46);
  box(ink, 0, 3.26, gate, 6.46, 0.19, 0.56);
  box(brass, 0, 3.376, gate, 6.44, 0.05, 0.52);
  box(brass, 0, 2.898, gate + 0.18, 0.378, 0.542, 0.098);
  box(ink, 0, 2.898, gate + 0.24, 0.315, 0.488, 0.055);
  const emblem = paint(128, 128, (c) => paw(c, '#ffce72', 64, 68, 58));
  plane(emblem, 0, 2.9, gate + 0.28, 0.251, 0.251, { transparent: true });
  for (const i of [-1, 1]) {
    box(ink, i * 3.46, 3.338, gate, 0.81, 0.19, 0.55).rotation.z = i * 0.21;
    box(brass, i * 3.46, 3.451, gate, 0.79, 0.046, 0.51).rotation.z = i * 0.21;
    box(red, i * 3.26, 3.18, gate, 0.65, 0.155, 0.45).rotation.z = i * 0.21;
  }
  function rope(u) {
    return V(u * 2.2, 2.237 + 0.26 * u * u, gate + 0.155);
  }
  for (let j = -16; j < 16; j++) {
    const a = rope(j / 16),
      b = rope((j + 1) / 16);
    pole(j % 2 ? '#bc743d' : '#da9559', a, b, 0.023);
    if (j % 5 === 0) {
      box('#ffdab5', a.x, a.y - 0.074, a.z, 0.07, 0.162, 0.025).rotation.z = 0.2;
      box('#ffe4be', a.x - 0.037, a.y - 0.183, a.z, 0.076, 0.094, 0.024).rotation.z = 0.22;
    }
  }
  function tree(sign, x, y, z, size) {
    function pos(xr, yr, zr) {
      return V(x + xr * size * sign, y + yr * size, z + zr * size);
    }
    function blossom(a) {
      for (let l = 0; l < 20; l++) {
        const w = range(0.14, 0.42) * size;
        const px = range(-0.46, 0.46) * size,
          py = range(-0.21, 0.26) * size;
        const color = choose(
          py < -0.1 ? ['#a1315a', '#bd3664', '#86224c'] : ['#ec5e84', '#ff8ea7', '#d75584'],
        );
        bud(color, a.x + px, a.y + py, a.z + range(-0.3, 0.3), w, w * 0.67, w * 0.84);
        for (let m = 0; m < 2; m++)
          s.stone(
            choose(['#fcc0cf', '#ffadb8', '#cb4475']),
            a.x + px + range(-0.3, 0.3),
            a.y + py + range(-0.18, 0.18),
            a.z + 0.42,
            0.07 * size,
            0.05 * size,
            0.065 * size,
          );
      }
    }
    const trunk = '#3e1c2d',
      root = pos(0, -0.4, 0),
      mid = pos(-0.3, 1.5, 0.03),
      upper = pos(0.12, 2.45, 0);
    pole(trunk, root, mid, 0.41 * size, 0.253 * size);
    pole(trunk, mid, upper, 0.269 * size, 0.21 * size);
    for (let i = 0; i < 7; i++) {
      const a = i < 4 ? upper : mid;
      const end = pos(((i % 4) - 1.2) * 1.01, range(2.46, 3.68) - 0.18 * (i % 2), range(-1, 0.6));
      const split = a
        .clone()
        .lerp(end, 0.48)
        .add(V(0.06, -0.15, 0.03));
      pole(trunk, a, split, 0.136 * size, 0.081 * size);
      pole(trunk, split, end, 0.087 * size, 0.016 * size);
      blossom(end);
      if (i % 2) {
        const b = end.clone().add(V(0.75 * sign, 0.23, 0.3));
        pole(trunk, split, b, 0.061 * size, 0.02 * size);
        blossom(b);
      }
    }
  }
  tree(-1, -7.2, -0.25, -8.6, 1.1);
  tree(1, 6.5, -0.1, -9, 1.28);
  tree(1, -4.14, -0.18, -2.46, 1.18);
  tree(-1, 4.38, -0.2, -2.8, 1.18);
  // Bridge rail, brass caps and ribbed lanterns.
  for (const y of [0.18, 0.49]) box(red, 0, y, -2.17, 39, y > 0.2 ? 0.095 : 0.067, 0.13);
  box(ink, 0, 0.55, -2.17, 39, 0.051, 0.166);
  for (let i = -14; i <= 14; i++) {
    const x = i * 1.42;
    box(red, x, 0.27, -2.17, 0.128, 0.77, 0.131);
    box(ink, x, 0.67, -2.17, 0.167, 0.085, 0.169);
    sph(brass, x, 0.739, -2.17, 0.071, 0.083, 0.071);
    for (let j = 1; j < 6; j++) box(red, x + j * 0.237, 0.34, -2.17, 0.049, 0.25, 0.048);
  }
  function lantern(x, y, z, scale) {
    const h = 0.257 * scale,
      r = 0.167 * scale;
    const railHeight = z < -4 ? 2.605 : 3.27;
    cyl(ink, x, (y + railHeight) * 0.5, z, 0.011, railHeight - y);
    sph('#ff9153', x, y, z, r, h, r, true);
    for (let j = -4; j <= 4; j++) {
      const q = j * 0.19;
      cyl(
        '#c04727',
        x,
        y + q * h,
        z,
        r * Math.sqrt(1 - q * q) + 0.005,
        0.01 * scale,
        undefined,
        18,
        true,
      );
    }
    for (const j of [-1, 1]) cyl(ink, x, y + j * h * 0.921, z, r * 0.69, 0.065);
    cyl(red, x, y - h - 0.092, z, 0.021, 0.18, 0.011);
    glow(x, y, z + r, '#ff993a', 1.46 * scale, 1.5 * scale, 0.64);
  }
  for (const i of [-1, 1]) {
    lantern(i * 1.825, 2.087, -4.74, 0.92);
    lantern(i * 3.23, 2.23, -2.53, 1.23);
    lantern(i * 3.81, 1.94, -2.78, 1);
  }
  surface((c) => {
    for (let y = -363; y < 375; y += 67) {
      c.fillStyle = gradient(c.createLinearGradient(0, y, 0, y + 67), [
        [0, '#a35347'],
        [0.12, '#8a3b3b'],
        [1, '#662f39'],
      ]);
      c.fillRect(-1080, y, 2160, 67);
      c.fillStyle = '#3b1a2d';
      c.fillRect(-1080, y, 2160, 2);
      for (let l = 0; l < 280; l++) {
        const x = range(-1080, 1080);
        c.fillStyle = choose(['#ffac711a', '#2d10182e']);
        c.fillRect(x, y + range(2, 66), range(10, 162), range(0.38, 1.5));
      }
      for (let x = -1080; x < 1080; x += 220) oval(c, '#441c28', x, y + 9, 1.9);
    }
    light(c, 0, -120, 385, '#ffc27495');
    for (let i = 0; i < 510; i++) {
      const x = range(-830, 830),
        y = range(-242, 242);
      if (Math.abs(x) < 260 && Math.abs(y) < 90 && rand() < 0.8) continue;
      oval(c, '#33152888', x + 2, y + 2, 5, 2.8);
      oval(
        c,
        choose(['#ffd0c4', '#e5556a', '#ee969f', '#d56281']),
        x,
        y,
        range(3, 7),
        range(2, 3),
        rand() * PI,
      );
    }
    c.fillStyle = gradient(c.createLinearGradient(0, -251, 0, -127), [
      [0, '#241326be'],
      [1, '#24132600'],
    ]);
    c.fillRect(-1080, -267, 2160, 168);
    for (let i = -10; i <= 10; i++)
      poly(c, '#3512224a', 170 * i - 9, -260, 170 * i + 10, -260, 185 * i + 6, -163, 185 * i - 11, -163);
  });
  s.particles('petals', 133);
  return ['#f4a89a', new THREE.FogExp2('#f89194', 0.051)];
}
function home(s) {
  const { rand, range, choose, box, cyl, sph, bud, cushion, pole, plane, glow, shadow, surface } = s;
  // The window is the light source for the baked sunbeams and floor colors.
  const wall = paint(1600, 576, (c) => {
    c.fillStyle = gradient(c.createLinearGradient(0, 0, 0, 576), [
      [0, '#455959'],
      [0.21, '#6c8073'],
      [0.68, '#af9e6f'],
      [1, '#594338'],
    ]);
    c.fillRect(0, 0, 1600, 576);
    for (let x = 0; x < 1600; x += 18) {
      c.fillStyle = x % 4 ? '#664f2717' : '#fff2c214';
      c.fillRect(x, 0, 9, 576);
      for (let y = 0; y < 576; y += 36) poly(c, '#fff5c020', x, y, x + 4, y + 8, x + 9, y, x + 4, y - 8);
    }
    light(c, 621, 276, 462, '#ffe695c9');
    grain(c, rand, 10);
  });
  wall.wrapS = THREE.MirroredRepeatWrapping;
  wall.repeat.x = 3;
  wall.offset.x = -1;
  plane(wall, 0, 3, -6, 51, 6);
  box('#dca366', 0, 0.19, -5.95, 51, 0.38, 0.14);
  box('#f8e2aa', 0, 0.387, -5.87, 51, 0.066, 0.156);
  // Crown molding and exposed joists enter frame on a wide retreat.
  box('#f6d597', 0, 5.92, -5.94, 51, 0.18, 0.23);
  box('#a57e50', 0, 5.82, -5.88, 51, 0.05, 0.27);
  box('#b59578', 0, 6.09, 10, 51, 0.19, 33, true);
  for (let i = -8; i <= 8; i++) box('#654833', 3 * i, 5.93, 10, 0.193, 0.17, 33, true);
  const outside = paint(720, 720, (c) => {
    c.fillStyle = gradient(c.createLinearGradient(0, 0, 0, 720), [
      [0, '#72b4c9'],
      [0.56, '#fff2ac'],
      [0.89, '#fad682'],
      [1, '#ce9c69'],
    ]);
    c.fillRect(0, 0, 720, 720);
    light(c, 467, 353, 269, '#fffddd');
    for (let i = 0; i < 240; i++) {
      const x = range(-40, 760),
        y = range(468, 784) + 58 * sin(0.014 * x) + 0.02 * (x - 300);
      const r = range(9, 62);
      oval(c, choose(['#d9cf6c77', '#f8d95266', '#acb07288', '#7c9954a7', '#d69b547e']), x, y, r);
    }
    for (let i = 0; i < 134; i++) oval(c, '#fffecc50', range(-10, 720), range(389, 770), range(3, 17));
    grain(c, rand, 5);
  });
  const wx = -2.3,
    z = -5.83,
    cream = '#f9e9b9';
  plane(outside, wx, 3.15, z, 4.24, 4.32);
  for (const i of [-1, 0, 1]) {
    box(cream, wx + i * 2.1, 3.15, z + 0.03, i === 0 ? 0.094 : 0.185, 4.49, 0.146);
    box(cream, wx, 3.15 + i * 2.17, z + 0.04, 4.39, i === 0 ? 0.096 : 0.17, 0.15);
  }
  box(cream, wx, 0.972, z + 0.144, 4.68, 0.18, 0.516);
  box('#b48156', wx, 0.849, z + 0.132, 4.44, 0.077, 0.295);
  for (const i of [-1, 1]) {
    for (let j = 0; j < 8; j++) {
      const x = wx + i * (1.82 + j * 0.104);
      cyl(
        j % 2 ? '#ffd487' : '#dc934f',
        x,
        2.85,
        -5.52 + 0.03 * (j % 2),
        0.125,
        5.06,
        0.079,
        9,
      ).rotation.z = -i * 0.045;
    }
    box('#e89c4c', wx + i * 2.16, 2.041, -5.38, 0.865, 0.13, 0.18);
  }
  const shaft = paint(256, 512, (c) => {
    c.fillStyle = gradient(c.createLinearGradient(0, 0, 0, 512), [
      [0, '#fff5a66b'],
      [0.46, '#ffda83a1'],
      [1, '#ffd77806'],
    ]);
    c.fillRect(0, 0, 256, 512);
    c.globalCompositeOperation = 'destination-in';
    c.fillStyle = gradient(c.createLinearGradient(0, 0, 256, 0), [
      [0, '#0000'],
      [0.065, '#000'],
      [0.5, '#000b'],
      [0.89, '#000'],
      [1, '#0000'],
    ]);
    c.fillRect(0, 0, 256, 512);
  });
  for (let i = 0; i < 4; i++) {
    const strip = plane(shaft, -1.96 + i * 0.625, 1.71, -1.82, choose([0.26, 0.45, 0.73]), 5.85, {
      transparent: true,
      depthWrite: false,
      opacity: 0.155,
      blending: THREE.AdditiveBlending,
    });
    strip.rotation.z = 0.548;
  }
  glow(-1.8, 2.96, -5.19, '#ffe89c', 7, 6, 0.294);
  // Framed pet portrait.
  const art = paint(384, 400, (c) => {
    c.fillStyle = '#f9dda2';
    c.fillRect(0, 0, 384, 400);
    c.fillStyle = '#d98052';
    c.fillRect(26, 26, 332, 348);
    oval(c, '#ffd674', 197, 172, 118);
    oval(c, '#20263b', 192, 342, 96, 88);
    poly(c, '#20263b', 82, 207, 88, 89, 159, 161, 227, 161, 294, 89, 304, 207);
    oval(c, '#20263b', 192, 216, 112, 88);
    for (const i of [-1, 1]) {
      oval(c, '#ffe485', 192 + i * 48, 206, 23, 28);
      oval(c, '#20263b', 192 + i * 48, 206, 7, 24);
      for (const j of [-1, 1])
        line(c, '#20263b', 4, 192 + i * 94, 238 + j * 8, 192 + i * 147, 240 + j * 22);
    }
    poly(c, '#e78170', 179, 235, 205, 235, 192, 247);
    line(c, '#e25941', 17, 122, 302, 260, 302);
    oval(c, '#fad27a', 187, 318, 14);
    c.fillStyle = '#ffecb5';
    c.fillRect(0, 369, 384, 35);
    grain(c, rand, 13);
  });
  box('#603326', 2.68, 3.26, -5.904, 1.748, 1.84, 0.16);
  plane(art, 2.68, 3.26, -5.815, 1.62, 1.71);
  const print = paint(180, 234, (c) => {
    c.fillStyle = '#dfab66';
    c.fillRect(0, 0, 180, 234);
    paw(c, '#904328', 92, 123, 66, 0.16);
  });
  box('#643829', 4.48, 3.04, -5.9, 1.018, 1.23, 0.15);
  plane(print, 4.48, 3.04, -5.81, 0.9, 1.12);
  // Parquet floor extends underneath the couch.
  const boards = paint(1408, 512, (c) => {
    c.fillStyle = gradient(c.createLinearGradient(0, 0, 0, 512), [
      [0, '#4a281f'],
      [0.31, '#a35931'],
      [1, '#ce8552'],
    ]);
    c.fillRect(0, 0, 1408, 512);
    for (let y = 0; y <= 512; y += 42) {
      for (let x = -rand() * 202; x < 1430; x += 202) {
        c.strokeStyle = '#51261b77';
        c.lineWidth = 1.7;
        c.strokeRect(x, y, 202, 42);
        for (let j = 1; j < 36; j++) {
          c.fillStyle = choose(['#ffb76140', '#4310212c']);
          c.fillRect(x + rand() * 134, y + rand() * 42, range(15, 68), 1);
        }
      }
    }
    light(c, 562, 239, 326, '#f9c768c2');
    grain(c, rand, 13);
  });
  s.floor(boards, 17, 9.6, -1.8, -0.012, 2.1);
  // Plush velvet sofa with welt seams and overstuffed cushions.
  const teal = '#2d6669',
    deep = '#1f3f4a',
    middle = '#336368';
  shadow(2.45, -3.57, 9, 3.6, 0.72, -0.005);
  for (const i of [-1, 1])
    for (const k of [-1, 1])
      cyl('#5f311e', 2.45 + i * 2.48, 0.198, -3.91 + k * 0.793, 0.103, 0.45, 0.14);
  cushion(deep, 2.45, 0.54, -3.83, 5.86, 0.57, 2.07, 0.14);
  cushion('#245058', 2.45, 0.631, -3.83, 5.86, 0.46, 2.105, 0.15);
  cushion(deep, 2.45, 1.44, -4.67, 5.93, 1.86, 0.558, 0.19);
  for (const k of [-1, 0, 1]) {
    const x = 2.45 + k * 1.563;
    cushion(teal, x, 1.02, -3.684, 1.554, 0.454, 1.77, 0.146);
    cushion(middle, x, 1.787, -4.366, 1.57, 1.284, 0.634, 0.235).rotation.x = -0.124;
    for (const i of [-1, 1])
      for (const j of [-1, 1])
        sph('#234b4d', x + i * 0.404, 1.8 + j * 0.264, -4.066 - j * 0.037, 0.056, 0.045, 0.038);
    box('#638886', x, 0.989, -2.799, 1.326, 0.011, 0.009);
  }
  for (const i of [-1, 1]) {
    cushion(teal, 2.45 + i * 2.633, 1.046, -3.83, 0.673, 1.193, 2.163, 0.189);
    cushion('#4a8380', 2.45 + i * 2.633, 1.59, -3.83, 0.686, 0.146, 1.992, 0.069);
  }
  for (const [x, tilt, color] of [
    [1.02, -0.262, '#d68129'],
    [3.33, 0.18, '#c96453'],
    [3.97, 0.31, '#e7b766'],
  ]) {
    const pillow = cushion(color, x, 1.72, -3.648, 1.02, 1.012, 0.45, 0.22);
    pillow.rotation.set(-0.24, tilt, tilt);
    const button = sph('#a85431', x + tilt * 0.21, 1.752, -3.43, 0.061, 0.059, 0.02);
    button.rotation.copy(pillow.rotation);
  }
  // End table, books and houseplants.
  function plant(x, y, z, h) {
    cyl('#9d4329', x, y + 0.25 * h, z, 0.21 * h, 0.5 * h, 0.32 * h);
    cyl('#cd6b37', x, y + 0.48 * h, z, 0.34 * h, 0.091 * h, 0.34 * h);
    cyl('#452326', x, y + 0.521 * h, z, 0.299 * h, 0.02 * h);
    for (let i = 0; i < 21; i++) {
      const a = i * 2.4,
        l = range(0.18, 0.56) * h;
      const base = V(x, y + 0.51 * h, z),
        end = V(x + l * cos(a), y + range(0.68, 1.56) * h, z + l * sin(a));
      pole('#4a5428', base, end, 0.009 * h);
      const o = bud(
        choose(['#506a39', '#38583a', '#859541', '#97a64e']),
        end.x,
        end.y,
        end.z,
        0.118 * h,
        0.29 * h,
        0.061 * h,
      );
      o.rotation.set(0.24 * sin(a), a, 0.6 * cos(a));
    }
  }
  plant(-4.49, 0, -3.24, 1.96);
  shadow(-4.49, -3.24, 2.63, 1.52, 0.89);
  cyl('#a6592e', -1.3, 1.18, -4.2, 0.751, 0.141, 0.77, 30);
  for (const i of [-1, 1])
    for (const j of [-1, 1])
      cyl('#874026', -1.3 + i * 0.36, 0.553, -4.2 + j * 0.353, 0.046, 1.1, 0.072, 8).rotation.z =
        i * 0.086;
  plant(-1.253, 1.25, -4.2, 0.72);
  shadow(-1.31, -4.21, 2.53, 1.24, 0.42, -0.005);
  shadow(-1.32, -3.44, 1.68, 1.32, 0.83, -0.003);
  for (let i = 0; i < 4; i++) {
    const color = ['#3f4b66', '#7c392e', '#365353', '#ae6a34'][i];
    const x = -1.34 + range(-0.077, 0.084),
      y = 0.073 + i * 0.143;
    box('#e4bf7a', x, y, -3.44, 0.74, 0.117, 0.546);
    for (const j of [-1, 1]) box(color, x, y + 0.061 * j, -3.44, 0.793, 0.022, 0.571);
    box(color, x, y, -3.158, 0.788, 0.14, 0.02);
    for (const j of [-1, 1]) box('#efbf5d', x + j * 0.296, y, -3.142, 0.034, 0.116, 0.015);
  }
  // Large round braided rug. Warp and weft have separate yarn marks.
  surface((c) => {
    c.save();
    c.scale(1, 0.6);
    for (let i = 0; i < 5; i++)
      oval(
        c,
        ['#6f2c28', '#ce6d44', '#f2bd6f', '#ad4834', '#bc5436'][i],
        0,
        0,
        [524, 509, 491, 453, 374][i],
      );
    for (let r = 15; r < 518; r += 7) {
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      c.lineWidth = 2.3;
      c.strokeStyle = '#46181541';
      c.stroke();
      c.beginPath();
      c.arc(0, 0, r + 2, 0, TAU);
      c.lineWidth = 1.34;
      c.strokeStyle = '#ffe59a48';
      c.stroke();
    }
    for (let i = 0; i < 180; i++) {
      c.rotate(TAU / 180);
      poly(c, '#ffd98c86', 455, 1, 481, -5, 502, 1, 479, 6);
      if (i % 6 === 0) paw(c, '#ffce8499', 412, 0, 28, PI / 2);
    }
    for (let i = 0; i < 13; i++) {
      c.rotate(TAU / 13);
      oval(c, '#df774460', 220, 0, 126, 55);
    }
    oval(c, '#9b382952', 0, 0, 159);
    paw(c, '#ffcb8044', 0, 0, 117);
    light(c, -198, -210, 496, '#ffcb694a');
    c.restore();
    c.globalCompositeOperation = 'source-atop';
    for (let i = -1; i <= 1; i++) {
      const x = i * 162 - 166;
      poly(c, '#ffd97037', x - 196, -320, x - 65, -320, x + 178, 211, x + 42, 211);
    }
    c.globalCompositeOperation = 'source-over';
  }, 25, false).material.alphaTest = 0.45;
  function yarn(x, z, r, col) {
    const ball = paint(384, 256, (c) => {
      c.fillStyle = col;
      c.fillRect(0, 0, 384, 256);
      for (let k = 0; k < 3; k++) {
        c.strokeStyle = ['#fff2bd4d', '#54183256', '#ffedad5b'][k];
        c.lineWidth = 2 + k * 0.38;
        for (let j = 0; j < 13; j++) {
          c.beginPath();
          for (let i = 0; i <= 384; i += 3) {
            c.lineTo(i, 38 + 14 * j + 68 * cos((TAU * i) / 384 + k * 2.24 + j * 0.031));
          }
          c.stroke();
        }
      }
      grain(c, rand, 24);
    });
    const toy = new THREE.Mesh(
      new THREE.SphereGeometry(r, 24, 16),
      new THREE.MeshLambertMaterial({ map: ball }),
    );
    toy.position.set(x, r, z);
    toy.rotation.set(0.3, x * 2.4, x * 0.82);
    s.group.add(toy);
    shadow(x, z, r * 4.3, r * 3.34, 0.87);
  }
  yarn(-2.96, -1.73, 0.357, '#a73c58');
  yarn(-2.33, -1.57, 0.232, '#588897');
  yarn(3.41, -2.07, 0.285, '#e7ae4b');
  for (let i = 0; i < 37; i++) {
    const pos = (t) => V(-2.94 + t * 1.62, 0.021, -1.36 + 0.213 * sin(t * TAU * 1.38));
    pole('#9e3545', pos(i / 37), pos((i + 1) / 37), 0.021);
  }
  // A floor lamp and a sisal cat tower frame the corners of the room.
  shadow(6.65, -4.5, 2.45, 1.56, 0.84, -0.006);
  cyl('#593b2d', 6.65, 0.07, -4.5, 0.52, 0.15, 0.35, 24);
  cyl('#ac6c38', 6.65, 1.76, -4.5, 0.054, 3.42);
  sph('#7a4327', 6.65, 3.34, -4.5, 0.17, 0.23, 0.17);
  cyl('#ffda87', 6.65, 3.86, -4.5, 0.84, 1.09, 0.52, 24, true);
  for (const i of [-1, 1])
    cyl('#af603a', 6.65, 3.86 + 0.528 * i, -4.5, 0.69 - i * 0.16, 0.058, undefined, 24);
  glow(6.65, 3.72, -4.2, '#ffb564', 4.15, 4.15, 0.37);
  shadow(-7.2, -4, 4.8, 1.98, 0.76, -0.006);
  cushion('#8d5340', -7.2, 0.116, -4, 2.32, 0.226, 1.44, 0.085);
  for (const [x, h] of [
    [-7.7, 2.98],
    [-6.62, 1.54],
  ]) {
    cyl('#c79460', x, h * 0.5, -4, 0.177, h);
    for (let y = 0.25; y < h; y += 0.117) cyl('#af7546', x, y, -4, 0.183, 0.036);
    cushion('#864438', x, h, -4, 1.49, 0.21, 1.42, 0.101);
    cushion('#e4ad76', x, h + 0.124, -4, 1.43, 0.17, 1.37, 0.084);
  }
  cyl('#694234', -7.17, 2.56, -3.67, 0.024, 0.74);
  sph('#b94031', -7.17, 2.18, -3.67, 0.163);
  s.particles('dust', 190);
  return ['#83584c', new THREE.FogExp2('#e1965a', 0.037)];
}
// Surface ripples, the line of moonlight, and a moving band of glowing shore foam.
// Coordinates are in world units to keep the shimmer fixed as the camera trucks.
function ocean(s) {
  const g = new THREE.PlaneGeometry(120, 33);
  const mat = new THREE.ShaderMaterial({
    uniforms: { clock: { value: 0 } },
    vertexShader: `
      varying vec3 pos;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        pos=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader: `
      varying vec3 pos;
      uniform float clock;
      float hash(vec2 p){
        vec3 f=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        f+=dot(f, f.yzx+33.33);
        return fract((f.x+f.y)*f.z);
      }
      float noise(vec2 p) {
        vec2 i=floor(p), u=fract(p);
        u=u*u*(3.-2.*u);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),
          mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),u.x),u.y);
      }
      void main(){
        vec2 p=pos.xz;
        float t=clock;
        float dist=max(0.,-p.y-2.);
        vec2 uv=vec2(p.x,p.y*2.);
        float n=noise(uv*1.75+vec2(t*.175,-t*.51));
        float detail=noise(uv*4.5+vec2(-.32*t,.04*t));
        float small=noise(uv*vec2(8.,15.)+vec2(.62*t,-.54*t));
        float a=n*.53+detail*.31+small*.16;
        float shore=1.87+.17*sin(.99*p.x+t*1.42)+.27*sin(p.x*1.61)+n*.21;
        float crest=-p.y-shore;
        if(crest<0.) discard;
        vec3 blue=vec3(.003,.038,.11);
        vec3 aqua=vec3(.008,.212,.293);
        vec3 horizon=vec3(.13,.255,.55);
        vec3 col=mix(blue,aqua,exp(-.21*dist))*(.53+.95*a);
        col+=vec3(.011,.085,.12)*smoothstep(.56,.635,a);
        col=mix(col,horizon,smoothstep(13.,35.,dist));
        float x=p.x+(.086*dist+.736)+(n-.5)*.115*dist;
        float shine=exp(-abs(x)*7.5/(1.+.41*dist));
        col+=vec3(.7,.9,1.)*shine*(.18+1.65*smoothstep(.52,.58,a));
        col+=vec3(.28,.86,1.)*smoothstep(.77,.84,a)*1.55;
        float foam=1.-smoothstep(.04,.48,crest+.56*(small-.5));
        col+=vec3(.13,.93,.79)*foam;
        col+=vec3(.15,.85,1.)*exp(-.51*dist)*smoothstep(.65,.74,detail*.6+small*.4);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  });
  const sea = new THREE.Mesh(g, mat);
  sea.position.set(0, 0.008, -17.55);
  sea.rotation.x = -PI / 2;
  s.group.add(sea);
  s.ticks.push((t) => (mat.uniforms.clock.value = t));
}
function cove(s) {
  const {
    rand,
    range,
    choose,
    sky,
    surface,
    plane,
    box,
    cyl,
    sph,
    bud,
    stone,
    pole,
    ticks,
    glow,
    shadow,
  } = s;
  sky((c) => {
    c.fillStyle = gradient(c.createLinearGradient(0, -480, 0, 140), [
      [0, '#08071f'],
      [0.39, '#14154a'],
      [0.6, '#214c8e'],
      [0.764, '#419ec5'],
      [1, '#1f4388'],
    ]);
    c.fillRect(-1100, -480, 2200, 960);
    for (let i = 0; i < 12; i++)
      light(c, 50 + (i - 5) * 76, -160 + sin(i * 0.25) * 54, 142, '#5332a830');
    stars(c, rand, 1540);
    const x = -103,
      y = -128;
    light(c, x, y, 230, '#59baffdb');
    light(c, x, y, 121, '#abfafff8');
    oval(c, '#dcffff', x, y, 73);
    for (let i = 0; i < 29; i++) {
      const a = range(0, TAU),
        r = range(11, 62);
      oval(c, '#8ff3f742', x + r * cos(a), y + r * sin(a), range(2, 10));
    }
    for (let i = 0; i < 28; i++) {
      const px = range(-780, 780),
        py = range(-112, 27);
      const w = range(54, 216);
      oval(c, '#776bc25c', px, py, w, 3);
      for (let j = 0; j < 9; j++)
        oval(c, '#776bc233', px + range(-0.38, 0.38) * w, py, range(13, 54), range(4, 16));
    }
    for (let i = 0; i < 8; i++) {
      const x = range(276, 990) * (i % 2 ? 1 : -1);
      const h = range(29, 135),
        w = range(74, 296);
      poly(
        c,
        '#203a72',
        x - w,
        57,
        x - w * 0.5,
        42 - h * 0.67,
        x - w * 0.27,
        36 - h,
        x + w * 0.12,
        47 - h,
        x + w * 0.39,
        24 - h * 0.54,
        x + w,
        61,
        x + w,
        80,
        x - w,
        80,
      );
    }
    c.fillStyle = '#12396a';
    c.fillRect(-1100, 56, 2200, 470);
  });
  ocean(s);
  // Distant, broken silhouettes of misty headlands.
  for (const i of [-1, 1]) {
    for (let j = 0; j < 14; j++) {
      const x = i * range(7.2, 18),
        z = range(-30, -20);
      const cliff = stone('#102d43', x, -0.44, z, range(1.68, 3.91), range(1.6, 5.14), range(0.95, 2.2));
      cliff.rotation.set(0.24 * sin(x), 0.2 * cos(z), 0.58 * sin(x * z));
      for (let k = 0; k < 6; k++) {
        const a = (k * TAU) / 6;
        bud('#12384c', x + 1.43 * cos(a), cliff.scale.y * 0.44, z + 1.38 * sin(a), 1.15, 0.8, 1.31);
      }
    }
  }
  function sail(x, y, z, w, h, icon) {
    const map = paint(512, 420, (c) => {
      c.fillStyle = gradient(c.createLinearGradient(0, 0, 512, 0), [
        [0, '#a7cae3'],
        [0.35, '#80a4cd'],
        [1, '#4d4e88'],
      ]);
      c.fillRect(0, 0, 512, 420);
      for (let x = 13; x < 512; x += 79) line(c, '#45336777', 2, x, 0, x, 420);
      if (icon) {
        paw(c, '#292340', 254, 182, 104);
        line(c, '#292340', 19, 142, 276, 367, 367);
        line(c, '#292340', 19, 367, 276, 142, 367);
        for (const a of [142, 367]) for (const b of [276, 367]) oval(c, '#292340', a, b, 17);
      }
      grain(c, rand, 13);
    });
    const cloth = plane(map, x, y, z, w, h);
    cloth.geometry.dispose();
    const g = (cloth.geometry = new THREE.PlaneGeometry(w, h, 12, 12));
    const attr = g.attributes.position;
    for (let j = 0; j < attr.count; j++) {
      const u = attr.getX(j) / w + 0.5,
        v = attr.getY(j) / h + 0.5;
      attr.setXYZ(
        j,
        attr.getX(j) - 0.135 * sin(v * PI),
        attr.getY(j) - 0.114 * sin(u * PI),
        0.28 * sin(v * PI) + 0.1 * sin(u * PI),
      );
    }
    for (const j of [-1, 1]) box('#241c32', x, y + j * h * 0.5, z - 0.062, w + 0.32, 0.06, 0.06);
  }
  const shipX = 3.66,
    shipZ = -11.92;
  box('#241c37', shipX, 0.54, shipZ, 3.18, 0.533, 1.15);
  box('#130f28', shipX, 0.822, shipZ, 3.31, 0.136, 1.22);
  box('#150e29', shipX, 0.213, shipZ, 2.88, 0.233, 1.08);
  for (const i of [-1, 1]) {
    box('#1c152d', shipX + i * 1.448, 0.703, shipZ, 0.678, 0.831, 1.22).rotation.z = i * 0.644;
    box('#291938', shipX + i * 1.634, 1.052, shipZ, 0.732, 0.25, 1.246);
    box('#c17f48', shipX + i * 1.634, 1.18, shipZ, 0.816, 0.055, 1.323);
  }
  for (let i = -4; i <= 4; i++) {
    const x = shipX + i * 0.314;
    sph('#ffcd6a', x, 0.58, shipZ + 0.609, 0.052, 0.052, 0.027, true);
    if (i % 2 === 0) glow(x, 0.58, shipZ + 0.672, '#ffa143', 0.5, 0.5, 0.58);
  }
  for (const j of [-1, 0, 1]) {
    const x = shipX + j * 1.24,
      h = j === 0 ? 4.05 : 3.04;
    cyl('#1e1831', x, h * 0.5, shipZ, 0.062, h, 0.023);
    pole('#291537', V(x, h - 0.27, shipZ), V(x + j * 0.72 - 0.45, 0.82, shipZ + 0.552), 0.017);
    pole('#291537', V(x, h - 0.27, shipZ), V(x + 0.7, 0.87, shipZ + 0.611), 0.014);
  }
  sail(shipX, 2.04, shipZ + 0.13, 1.54, 1.428, true);
  sail(shipX, 3.3, shipZ + 0.13, 1.262, 0.79, false);
  sail(shipX - 1.386, 1.91, shipZ + 0.09, 0.852, 1.387, false);
  sail(shipX + 1.38, 2.03, shipZ + 0.09, 0.892, 1.19, false);
  const flag = paint(170, 83, (c) => poly(c, '#ec5a6b', 0, 0, 170, 44, 0, 83));
  plane(flag, shipX + 0.376, 3.982, shipZ + 0.015, 0.76, 0.334, { transparent: true });
  function palm(x, z, size, sign) {
    const top = V(x + sign * 1.09 * size, 3.25 * size, z);
    const point = (i) => V(x + sign * size * (0.28 * i + 0.808 * i * i), 3.25 * size * i, z);
    for (let j = 0; j < 14; j++)
      pole(
        j % 2 ? '#32223b' : '#362439',
        point(j / 14),
        point((j + 1) / 14),
        (0.197 - 0.007 * j) * size,
        (0.161 - 0.006 * j) * size,
      );
    for (let j = 0; j < 11; j++) {
      const a = 0.24 + j * 2.399;
      const reach = range(1.26, 2.58) * size,
        lift = range(0.48, 1.086) * size;
      const col = choose(['#0b2537', '#0e243c', '#15374a', '#0f3b4a']);
      function p(u) {
        return top
          .clone()
          .add(V(reach * u * cos(a), lift * sin(u * 2.96) - u * u * 0.517 * size, reach * u * sin(a)));
      }
      for (let i = 1; i <= 14; i++) {
        const b = p((i - 1) / 14),
          end = p(i / 14),
          k = sin((i / 15) * PI);
        pole(col, b, end, 0.029 * size);
        for (const side of [-1, 1]) {
          const angle = a + 0.97 * side,
            d = (0.16 + 0.29 * k) * size;
          const tip = end.clone().add(V(cos(angle) * d, -d * (0.57 + rand() * 0.52), sin(angle) * d));
          pole(col, b, tip, 0.127 * k * size, 0.006, 5);
        }
      }
    }
    for (const a of [1, 2.7, 4.64])
      sph(
        '#322031',
        top.x + size * 0.161 * cos(a),
        top.y - 0.186 * size,
        z + 0.158 * sin(a),
        0.168 * size,
      );
  }
  palm(-4.68, -2.38, 0.94, 1);
  palm(6.03, -3.06, 1.16, -1);
  for (const i of [-1, 1]) {
    for (let j = 0; j < 16; j++) {
      const x = i * range(3.61, 7);
      stone(
        choose(['#243249', '#42324d', '#2e3041', '#161c36']),
        x,
        0.126,
        range(-2.62, -1.56),
        range(0.278, 0.6),
        range(0.19, 0.626),
        range(0.34, 0.67),
      );
    }
  }
  function barrel(x, z, h) {
    const color = '#64322b';
    cyl(color, x, h * 0.259, z, h * 0.341, h * 0.515, h * 0.394);
    cyl(color, x, h * 0.759, z, h * 0.397, h * 0.497, h * 0.342);
    for (const i of [0.11, 0.33, 0.69, 0.92]) {
      const r = h * (0.364 + 0.104 * (0.5 - Math.abs(0.5 - i)));
      cyl('#262133', x, h * i, z, r, 0.067 * h, r, 16);
    }
    cyl('#462527', x, h * 1.009, z, h * 0.284, 0.011);
    shadow(x, z, 1.63 * h, 1.58 * h, 0.86, 0.012);
  }
  barrel(-3.74, -1.96, 1.074);
  barrel(-3.03, -1.823, 0.804);
  function lantern(x, y, z) {
    cyl('#271c34', x, y + 0.043, z, 0.145, 0.085, 0.124);
    cyl('#ffca64', x, y + 0.229, z, 0.096, 0.334, 0.108, 10, true);
    for (const i of [-1, 1]) box('#552b35', x + i * 0.08, y + 0.214, z + 0.055, 0.022, 0.338, 0.018);
    cyl('#372136', x, y + 0.414, z, 0.162, 0.147, 0.053);
    const fire = glow(x, y + 0.217, z + 0.145, '#ff812b', 1.564, 1.491, 0.731);
    ticks.push((t) => {
      fire.material.opacity = 0.79 + 0.091 * cos(t * 8.61) + 0.046 * sin(t * 6.85);
    });
  }
  lantern(-3.02, 0.81, -1.84);
  const cx = 3.19,
    cz = -1.86;
  shadow(cx, cz, 2.83, 1.88, 0.88, 0.012);
  box('#75402b', cx, 0.337, cz, 1.28, 0.636, 0.75);
  box('#5a302b', cx, 0.968, cz - 0.274, 1.28, 0.727, 0.196).rotation.x = -0.189;
  box('#30203b', cx, 0.956, cz - 0.151, 1.149, 0.609, 0.062).rotation.x = -0.189;
  for (const j of [-1, 1]) {
    box('#ca8834', cx + j * 0.439, 0.344, cz, 0.091, 0.691, 0.791);
    box('#e69e4a', cx + j * 0.439, 0.978, cz - 0.259, 0.091, 0.768, 0.222).rotation.x = -0.189;
    box('#aa6234', cx, 0.329 + j * 0.275, cz, 1.326, 0.056, 0.794);
  }
  box('#e6b34b', cx, 0.517, cz + 0.427, 0.239, 0.23, 0.091);
  sph('#351827', cx, 0.533, cz + 0.478, 0.032, 0.048, 0.017);
  for (let i = 0; i < 127; i++) {
    const x = range(-0.56, 0.56),
      z = range(-0.066, 0.354);
    cyl(
      choose(['#ffba36', '#ffdc54', '#f0932e']),
      cx + x,
      0.795 + range(-0.089, 0.117) - x * x * 0.3,
      cz + z,
      0.08,
      0.042,
    ).rotation.z = range(-0.61, 0.64);
  }
  for (let i = 0; i < 4; i++) {
    const sparkle = glow(
      cx - 0.43 + 0.27 * i,
      1.014 + 0.066 * sin(i * 3),
      cz + 0.34,
      '#ffcc48',
      0.068,
      0.138,
      1,
    );
    ticks.push((t) => {
      sparkle.position.y = 0.831 + ((t * 0.222 + i * 0.371) % 0.64);
      sparkle.material.opacity = (1 - Math.abs(1.163 - sparkle.position.y) * 3.1) * 0.98;
    });
  }
  const shine = glow(cx, 0.88, cz + 0.45, '#ffbd45', 2.44, 1.02, 0.56);
  ticks.push((t) => {
    shine.material.opacity = 0.52 + 0.093 * cos(t * 3.4);
  });
  lantern(2.42, 0, -1.45);
  for (let i = 0; i < 35; i++) {
    const x = range(2.29, 4.15);
    cyl('#ffc239', x, 0.034, range(-1.352, -0.862), 0.067, 0.028);
  }
  surface((c) => {
    c.fillStyle = gradient(c.createLinearGradient(0, -360, 0, 360), [
      [0, '#095963'],
      [0.21, '#15a49f'],
      [0.33, '#6e96a1'],
      [0.46, '#9b817b'],
      [0.809, '#644952'],
      [1, '#644952'],
    ]);
    c.fillRect(-1080, -360, 2160, 720);
    light(c, 317, -132, 283, '#ff9731cf');
    light(c, -382, -175, 211, '#ff8c3cbc');
    light(c, -88, -215, 247, '#49ffff73');
    for (let i = 0; i < 10700; i++) {
      const x = range(-1080, 1080),
        y = range(-360, 360);
      c.fillStyle = choose(['#33254924', '#ffedc132', '#08142b30']);
      c.fillRect(x, y, range(1, 4), range(0.82, 2.3));
    }
    for (let i = 0; i < 117; i++) {
      const x = range(-640, 640),
        y = range(-275, 210);
      if (Math.abs(x) < 240 && Math.abs(y) < 96) continue;
      oval(c, '#3a193c40', x + 2, y + 2, 5, 3);
      oval(
        c,
        choose(['#dd9880', '#b69b89', '#9c7074', '#e7bb96']),
        x,
        y,
        range(3, 7),
        range(2, 3),
        rand() * 0.41,
      );
    }
    for (let i = 0; i < 204; i++)
      light(c, range(-520, 520), range(-291, -138), range(2, 8), '#4bffebcc');
    for (const side of [-1, 1])
      for (let j = 0; j < 4; j++)
        paw(c, '#32183151', side * (102 + j * 53), 89 + j * 23 + (j % 2) * 24, 16, -side * 0.89);
  }, 28);
  for (let i = 0; i < 79; i++) {
    const x = range(-2.6, 2.28);
    sph('#72fff9', x, 0.027, range(-2.84, -1.55), 0.014, 0.009, 0.015, true);
  }
  s.particles('dust', 133);
  return ['#18194d', new THREE.FogExp2('#28589c', 0.041)];
}

// Keep the atmospheric haze anchored to the far scenery as the camera retreats.
function stageFog(shader) {
  shader.vertexShader = shader.vertexShader.replace(
    '#include <fog_vertex>',
    `#include <fog_vertex>
     #ifdef USE_FOG
       vFogDepth = max(0.,vFogDepth-max(0.,cameraPosition.z-7.5));
     #endif`,
  );
}

export function makeArena(index) {
  const group = new THREE.Group();
  group.name = stages[index].name;
  const s = studio(group, 1337 + index);
  const [color, fog] = [neon, shrine, home, cove, spring, treasure, desert, zoo, volcano][index](s);
  const update = s.finish();
  if (fog)
    group.traverse((o) => {
      if (o.material?.fog) o.material.onBeforeCompile = stageFog;
    });
  return {
    group,
    background: new THREE.Color(color),
    fog,
    update,
    dispose() {
      const resources = new Set();
      group.traverse((o) => {
        if (o.material) resources.add(o.material);
        if (o.material?.map) resources.add(o.material.map);
        if (o.geometry) resources.add(o.geometry);
        if (o.isInstancedMesh) resources.add(o);
      });
      for (const r of resources) r.dispose();
      group.removeFromParent();
    },
  };
}
