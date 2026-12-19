// Finisher VFX. All trajectories use the finisher clock, so pause and slow motion
// affect them exactly as they affect the pet poses. At most three instanced draws.
import * as T from 'three';

const { PI, sin, cos, pow } = Math;
const ease = (a, b, t) => T.MathUtils.smoothstep(t, a, b);
const out = (u) => 1 - (1 - u) ** 3;
const pink = ['#ff436e', '#ff769d', '#ff507c', '#ffb5bd', '#ff925d', '#ff6782'].map(
  (c) => new T.Color(c),
);
const white = new T.Color('#ffffff'),
  gold = new T.Color('#ffe89e'),
  peach = new T.Color('#ffcab4');
const lavender = new T.Color('#d5ccff'),
  aqua = new T.Color('#aeebff'),
  mint = new T.Color('#45f7d0');
const palettes = {
  barkleigh: [new T.Color('#1cc9c8'), peach, gold, pink[1], pink[3]],
  badger: [gold, lavender, aqua, mint, peach],
  harambe: [mint, gold, peach, pink[2]],
  punch: [new T.Color('#ff892e'), pink[2], peach, pink[3]],
};
const feather = 0,
  gleam = 1,
  halo = 2,
  zzGlyph = 3;

function puffedHeart() {
  const p = [],
    ix = [],
    around = 46,
    lat = 13;
  // Sweep a romantic heart profile through elliptical cross-sections.
  for (let j = 0; j <= lat; j++) {
    const angle = (j / lat - 0.5) * PI,
      r = cos(angle);
    for (let i = 0; i < around; i++) {
      const a = (2 * PI * i) / around;
      const x = 0.5 * pow(sin(a), 3);
      const y = (13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a) + 2.5) / 32;
      const k = j * around + i,
        next = j * around + ((i + 1) % around);
      p.push(r * x, r * y, 0.243 * sin(angle) * (1 - 0.07 * cos(a) * r));
      if (j) ix.push(k - around, k, next, next, next - around, k - around);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

function drawAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const c = canvas.getContext('2d');
  c.lineCap = 'round';
  c.lineJoin = 'round';
  // Down feather, curved shaft and individual filaments.
  c.save();
  c.translate(128, 130);
  for (let i = 0; i < 111; i++) {
    const u = i / 111;
    const x = -28 + 54 * u + 17 * sin(PI * u),
      y = 101 - 205 * u;
    const r = pow(sin(PI * u), 0.62) * (1 - 0.42 * u);
    for (const sign of [-1, 1]) {
      c.strokeStyle = sign < 0 ? '#fff9ecca' : '#eaeaffcb';
      c.lineWidth = 1.8 + 1.45 * r;
      const q = r * (1 - 0.24 * pow(Math.abs(sin(i * 0.241)), 21));
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(
        x + sign * 36 * q,
        y - 19 * r,
        x + sign * 56 * q,
        y - (51 + 11 * sin(i * 0.72)) * r,
      );
      c.stroke();
    }
  }
  c.strokeStyle = '#ffffff';
  c.lineWidth = 4.5;
  c.beginPath();
  c.moveTo(-32, 113);
  c.quadraticCurveTo(29, 5, 26, -103);
  c.stroke();
  c.restore();
  // Four-point starlight.
  c.save();
  c.translate(384, 128);
  c.fillStyle = '#ffffff';
  c.shadowColor = '#ffffff';
  c.shadowBlur = 16;
  c.beginPath();
  c.moveTo(91, 0);
  for (let i = 0; i < 4; i++) {
    c.quadraticCurveTo(8, 8, 0, 91);
    c.rotate(PI / 2);
  }
  c.fill();
  c.restore();
  // Soft light for the hearts and the sleep trail.
  const g = c.createRadialGradient(128, 384, 0, 128, 384, 125);
  for (const [k, v] of [
    [0, '#fff'],
    [0.14, '#ffffffc3'],
    [0.42, '#ffffff54'],
    [0.83, '#ffffff09'],
    [1, '#ffffff00'],
  ])
    g.addColorStop(k, v);
  c.fillStyle = g;
  c.fillRect(0, 256, 256, 256);
  // The sleep glyph is drawn as a path so no installed fonts are required.
  c.save();
  c.translate(384, 384);
  c.beginPath();
  c.moveTo(-53, -68);
  c.quadraticCurveTo(14, -71, 65, -67);
  c.lineTo(-63, 63);
  c.quadraticCurveTo(-9, 60, 55, 67);
  c.shadowColor = '#25224d';
  c.shadowBlur = 13;
  c.shadowOffsetY = 8;
  c.lineWidth = 63;
  c.strokeStyle = '#453882';
  c.stroke();
  c.shadowBlur = c.shadowOffsetY = 0;
  c.lineWidth = 50;
  c.strokeStyle = '#87baff';
  c.stroke();
  c.lineWidth = 36;
  c.strokeStyle = '#fafcff';
  c.stroke();
  c.restore();
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.flipY = false;
  return map;
}

const heartFrag = `
  varying vec3 N;
  varying vec4 paint;
  void main(){
    vec3 n=normalize(N);
    float edge=pow(1.-abs(n.z),2.25);
    float key=max(0.,dot(n,normalize(vec3(-.36,.64,.81))));
    float glint=pow(max(0.,dot(n,normalize(vec3(-.31,.59,.78)))),54.);
    vec3 c=paint.rgb*(.56+.54*key)+vec3(.19,.016,.025)*max(0.,-n.y);
    c+=vec3(1.,.57,.42)*edge*.68+vec3(.9,.89,.81)*glint;
    c+=vec3(.49,.09,.185)*pow(max(0.,dot(n,normalize(vec3(.56,.81,.08)))),7.);
    gl_FragColor=vec4(c,paint.a);
    #include <colorspace_fragment>
  }`;

const atlasFrag = `
  uniform sampler2D sheet;
  varying vec2 coord;
  varying vec4 paint;
  void main(){
    gl_FragColor=texture2D(sheet,coord)*paint;
    #include <colorspace_fragment>
  }`;

class Batch {
  constructor(group, sheet, order, count, additive = false) {
    this.data = new T.InstancedBufferAttribute(new Float32Array(2 * count), 2).setUsage(
      T.DynamicDrawUsage,
    );
    const geo = sheet ? new T.PlaneGeometry(1, 1) : puffedHeart();
    geo.setAttribute('tileAlpha', this.data);
    const mat = new T.ShaderMaterial({
      uniforms: sheet ? { sheet: { value: sheet } } : {},
      transparent: true,
      side: sheet ? T.DoubleSide : T.FrontSide,
      depthWrite: false,
      toneMapped: false,
      blending: additive ? T.AdditiveBlending : T.NormalBlending,
      vertexShader: `
        attribute vec2 tileAlpha;
        varying vec4 paint;
        varying vec3 N;
        varying vec2 coord;
        void main(){
          N=mat3(modelViewMatrix)*mat3(instanceMatrix)*normal;
          coord=(vec2(uv.x,1.-uv.y)+vec2(mod(tileAlpha.x,2.),floor(tileAlpha.x/2.)))*.5;
          paint=vec4(instanceColor,tileAlpha.y);
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }`,
      fragmentShader: sheet ? atlasFrag : heartFrag,
    });
    mat.forceSinglePass = true;
    const mesh = (this.mesh = new T.InstancedMesh(geo, mat, count));
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.setColorAt(0, white);
    mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    mesh.count = 0;
    this.obj = new T.Object3D();
    group.add(mesh);
  }
  add(tile, color, alpha, x, y, z, size, roll = 0, yaw = 0, pitch = 0) {
    if (alpha < 0.006 || size <= 0.001) return;
    const mesh = this.mesh,
      o = this.obj;
    const i = mesh.count++;
    o.position.set(x, y, z);
    o.rotation.set(pitch, yaw, roll, 'ZXY');
    o.scale.setScalar(size);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(i, color);
    this.data.setXY(i, tile, alpha);
  }
  begin() {
    this.mesh.count = 0;
  }
  finish() {
    const m = this.mesh;
    m.visible = m.count > 0;
    if (!m.visible) return;
    m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = this.data.needsUpdate = true;
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}

export class Love {
  constructor(scene) {
    this.group = new T.Group();
    this.group.name = 'Snuggle';
    this.map = drawAtlas();
    this.light = new Batch(this.group, this.map, 50, 192, true);
    this.hearts = new Batch(this.group, null, 51, 64);
    this.down = new Batch(this.group, this.map, 52, 48);
    scene.add(this.group);
    let state = 107391;
    const rand = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
    this.seeds = Array.from({ length: 128 }, () => [rand(), rand(), rand(), rand(), rand()]);
  }

  // `nap` is true only for the nuzzle. Falling down and the sleep glyphs
  // belong to the cuddle, not to a pair that ends a routine standing.
  update(t, winnerXYZ, loserXYZ, palmHeight, sinceClap, nap = true) {
    const { light, hearts, down, seeds } = this;
    light.begin();
    hearts.begin();
    down.begin();
    this.group.visible = t >= 0.75;
    if (!this.group.visible) return;
    const a = winnerXYZ,
      b = loserXYZ;
    const pet = a.pet?.id;
    const palette = palettes[pet] || pink;
    // A few warm glints around the actual pad contact. Leave the center
    // clear so Emmy's little toe is still visible against a bigger paw.
    if (palmHeight && sinceClap >= 0 && sinceClap < .24) {
      const u = sinceClap / .24;
      const radius = .125 + .21 * out(u);
      for (let i = 0; i < 7; ++i) {
        const theta = i * 2 * PI / 7 + .27;
        light.add(gleam, i % 2 ? gold : white, 1 - u, radius * cos(theta),
          palmHeight + radius * sin(theta), .61, .086 - .047 * u, theta);
      }
    }
    const x = (a.x + b.x) / 2,
      z = (a.z + b.z) / 2,
      base = (a.y + b.y) / 2,
      sign = b.x >= a.x ? 1 : -1;

    if (t < 4.33) {
      // Up You Go leaves two little paw prints climbing away from the cuddle.
      // Use the same batches as the other finishers so this costs no extra draws.
      if (pet === 'rumi') {
        for (let i = 0; i < 2; i++) {
          const u = (t - 1.11 - i * 0.49) / 1.17;
          if (u < 0 || u > 1) continue;
          const d = i ? sign : -sign;
          const xx = x + d * (0.78 + out(u) * 0.56);
          const yy = base + 0.61 + 1.25 * u;
          const size = 0.192 * ease(0, 0.18, u);
          const alpha = ease(0, 0.14, u) * (1 - ease(0.61, 1, u));
          hearts.add(0, mint, alpha, xx, yy, z + 0.58, size, -0.18 * d);
          light.add(halo, aqua, 0.39 * alpha, xx, yy, z + 0.53, size * 2.63);
          for (let toe = 0; toe < 4; toe++) {
            const angle = (toe - 1.5) * 0.66 + 0.18 * d;
            hearts.add(0, peach, alpha, xx + 0.81 * size * sin(angle),
              yy + 0.86 * size * cos(angle), z + 0.58, size * 0.375, -angle);
          }
        }
      }
      if (pet === 'badger') {
        // The edge of the blanket curls around both pets before dropping.
        for (let i = 0; i < 12; i++) {
          const u = (t - 1.08 - 0.045 * i) / 1.79;
          if (u < 0 || u > 1) continue;
          const angle = 3.9 * PI * u + (i % 2) * PI;
          const radius = 0.49 + 0.86 * sin(PI * u);
          down.add(feather, i % 2 ? gold : aqua, sin(PI * u),
            x + radius * cos(angle), base + 0.181 + 0.603 * sin(PI * u),
            z + 0.89 * sin(angle), 0.236, angle + 1.34);
        }
      }
      // Leave negative space over the ears and the slow blink.
      for (let i = 0; i < 49; i += 3) {
        const [a1, a2, a3, a4, a5] = seeds[i];
        const first = i === 0,
          dir = i % 2 === 0 ? 1 : -1;
        const born = first ? 0.75 : i < 3 ? 1.046 + i * 0.11 : 1.5 + (i - 3) * 0.041;
        const life = first ? 1.02 : 0.71 + 0.69 * a2;
        const u = (t - born) / life;
        if (u < 0 || u >= 1) continue;
        const inOut = ease(0, 0.11, u) * (1 - ease(0.66, 1, u)) * (1 - ease(3.58, 4.32, t));
        const bob = sin(5 * u + 6 * a2);
        const xx = first
          ? x + 0.074 * sin(6 * u)
          : x + dir * (0.2 + 0.58 * a1 + (a3 + 0.16) * 0.866 * out(u)) + 0.083 * bob;
        const yy =
          base +
          (first
            ? 1.64 + 0.431 * u
            : 0.931 + 0.537 * a4 + 0.84 * u + 0.244 * sin(PI * u) - 0.36 * ease(2.45, 3.54, t));
        const zz = z + (first ? 0.625 : -0.486 + a5 * 1.072 + 0.088 * cos(5 * u));
        const size =
          (first ? 0.254 : 0.085 + 0.155 * a4) * (0.28 + 0.72 * inOut) * (1 + 0.143 * sin(14 * u));
        const col = palette[i % palette.length];
        const roll = first ? 0.163 * bob : (a1 - 0.5) * 0.886 + 0.239 * bob;
        hearts.add(0, col, inOut, xx, yy, zz, size, roll, 0.51 * bob, 0.134 * cos(8 * u));
        light.add(halo, col, inOut * 0.64, xx, yy, zz - 0.064, size * 2.81);
        light.add(
          gleam,
          white,
          inOut * 0.83,
          xx - 0.19 * size,
          yy + 0.206 * size,
          zz + 0.269 * size,
          size * 0.481,
          roll,
        );
      }
      for (let i = 0; i < 48; i += 2) {
        const [a1, a2, a3, a4] = seeds[i + 49];
        const u = (t - 1.46 - a3 * 1.74) / (0.64 + a4 * 0.52);
        if (u < 0 || u >= 1) continue;
        const w = sin(u * PI),
          d = i % 2 ? 1 : -1;
        const xx = x + d * (0.51 + out(u) * a1 * 1.41);
        const yy = base + 0.652 + 0.79 * a2 + 0.44 * w + 0.39 * u;
        if ((pet === 'barkleigh' || pet === 'punch') && i % 3 === 0) {
          // Soft tufts puff out of the cushions as Barkleigh nestles in.
          down.add(feather, i % 2 ? aqua : white, w, xx, base + 0.25 + 0.91 * w,
            z + 0.38, 0.14 + 0.09 * a4, d * (1.82 + 3.9 * u));
        }
        light.add(gleam, i % 3 ? gold : peach, w, xx, yy, z + a4 - 0.18, 0.055 + 0.079 * w, 2 * u);
      }
    }
    if (nap && t >= 3.32) {
      const now = t - 3.32;
      for (let i = 0; i < 27; i++) {
        const [a1, a2, a3, a4, a5] = seeds[99 + i];
        const lag = i < 13 ? 0.54 * a4 : 1.07 + a4 * 2.13;
        if (now < lag) continue;
        const duration = 2.36 + a2 * 1.43;
        const u = ((now - lag) % (duration + 2.8)) / duration;
        if (u >= 1) continue;
        const side = i % 2 ? -1 : 1,
          bob = u * 13 + 6 * a1;
        const xx = x + side * (0.59 + 1.32 * a1) + 0.186 * sin(bob) + 0.109 * sin(2.61 * bob);
        const yy = base + 2.29 - 0.397 * a3 - 2.09 * u + 0.079 * sin(1.56 * bob);
        const zz = z - 0.74 + 1.44 * a4 + 0.14 * cos(bob);
        const strength = 0.95 * ease(0, 0.111, u) * (1 - ease(0.77, 1, u));
        down.add(
          feather,
          i % 3 === 0 ? gold : white,
          strength,
          xx,
          yy,
          zz,
          0.119 + 0.173 * a5,
          side * (1.11 + 0.883 * sin(bob)),
          0.69 * cos(bob * 1.16),
          0.49 * sin(bob * 1.7),
        );
        light.add(halo, peach, 0.28 * strength, xx, yy, zz - 0.028, 0.284);
      }
    }
    if (nap && t >= 3.5) {
      const now = t - 3.5;
      for (let i = 0; i < 3; i++) {
        const age = now - i * 0.27;
        if (age < 0) continue;
        const u = (age % 2.53) / 2.53;
        const alpha = ease(0, 0.1, u) * (1 - ease(0.68, 1, u));
        const xx = b.x + sign * (0.219 + 0.18 * i + 0.075 * sin(4 * u + i * 0.64) + 0.069 * u);
        const yy = b.y + 1.118 + 0.186 * i + 0.294 * u + 0.028 * cos(6 * u);
        const zz = b.z + 0.726 + 0.045 * i;
        const size = (0.191 + 0.048 * i) * (0.87 + 0.17 * sin(u * 5));
        down.add(zzGlyph, white, alpha, xx, yy, zz, size, -0.17 + 0.157 * sin(5 * u + i));
        light.add(halo, i % 2 ? aqua : lavender, 0.41 * alpha, xx, yy, zz - 0.038, size * 2.21);
      }
      for (let i = 0; i < 10; i++) {
        const [a1, a2, a3, a4] = seeds[i + 46];
        const age = now - a1 * 0.79;
        if (age < 0) continue;
        const u = (age % 1.69) / 1.69;
        const xx = b.x + sign * (a2 - 0.11 + 0.12 * u);
        const yy = b.y + 0.826 + 0.619 * a4 + 0.386 * u;
        light.add(
          gleam,
          i % 3 ? lavender : aqua,
          sin(PI * u),
          xx,
          yy,
          b.z + 0.262,
          0.035 + 0.058 * a3,
          2 * u,
        );
      }
    }
    light.finish();
    hearts.finish();
    down.finish();
  }

  dispose() {
    this.group.removeFromParent();
    this.hearts.dispose();
    this.light.dispose();
    this.down.dispose();
    this.map.dispose();
  }
}
