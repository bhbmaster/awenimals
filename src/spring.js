// Saratoga Springs. The moving foreground is in world space. The pool samples
// the same landscape as the far shore, keeping their reflections registered.
import * as T from 'three';

const { PI, sin, cos, min, max, abs, pow } = Math;
const sat = (a) => max(0, min(1, a));
const bank = (x) => -1.47 + 0.082 * sin(x * 2.36) + 0.05 * sin(7.73 * x) + 0.025 * cos(16 * x);
const height = (x, z) => -0.051 * pow(sat(1 - (z - bank(x)) * 4.4), 2);

function panorama(s, clock) {
  const photo = new T.TextureLoader().load(files.images['spring.webp']);
  photo.colorSpace = T.SRGBColorSpace;
  photo.wrapS = T.MirroredRepeatWrapping;
  const mat = new T.ShaderMaterial({
    uniforms: { photo: { value: photo }, clock },
    vertexShader: `
      varying vec2 uvBank;
      void main() {
        vec3 p = (modelMatrix * vec4(position,1.)).xyz;
        // Long lens on the distant peaks. A tracking camera creates just a
        // little parallax here, and more at the bank in the foreground.
        // Keep the edge of the pool just below the grass as the field of
        // view opens up. The foreground can never hide the entire pool.
        float depth=cameraPosition.z+24.;
        float zoom=max(1.,depth/31.);
        float bankY=1.48-1.53*depth/(cameraPosition.z+1.47);
        vec2 q=vec2(p.x-cameraPosition.x*.48,p.y-bankY);
        uvBank=q/(vec2(34.8,15.3)*zoom)+vec2(.487,.107);
        gl_Position = projectionMatrix * viewMatrix * vec4(p,1.);
      }`,
    fragmentShader: `
      uniform sampler2D photo;
      uniform float clock;
      varying vec2 uvBank;
      float salt(vec2 p) {
        vec3 f=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        f+=dot(f,f.yzx+33.33);
        return fract((f.x+f.y)*f.z);
      }
      float ripple(vec2 p) {
        vec2 i=floor(p), u=fract(p);
        u=u*u*(3.-2.*u);
        return mix(mix(salt(i),salt(i+vec2(1.,0.)),u.x),
                   mix(salt(i+vec2(0.,1.)),salt(i+vec2(1.,1.)),u.x),u.y);
      }
      void main() {
        vec2 uv=uvBank;
        float swash=0., shimmer=0.;
        float water=(1.-smoothstep(.251,.298,uv.y))*smoothstep(.246,.357,uv.x);
        if(water>.001){
          vec2 p=uv*vec2(52.,192.);
          float n=ripple(p+vec2(.43*clock,-.74*clock));
          float m=ripple(p*2.7+vec2(-.87*clock,.22*clock));
          float r=length((uv-vec2(.661,.151))*vec2(1.,1.46));
          float phase=r*326.-clock*2.83;
          float swell=sin(phase+1.72*n)*exp(-16.*r);
          swash=n*.71+m*.29-.5+swell*.24;
          uv.y+=water*swash*.014;
          uv.x+=water*(m-.5)*.00144;
          shimmer=water*pow(smoothstep(.738,.933,n*.42+m*.58),4.)*.49;
        }
        if(uv.y>.84)uv.y=.84+.16*(1.-exp(-6.25*(uv.y-.84)));
        vec3 color=texture2D(photo,vec2(uv.x,max(uv.y,.027))).rgb;
        color*=1.+swash*.22;
        color+=vec3(.83,.947,1.)*shimmer;

        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  });
  // The common arena teardown owns all material maps.
  mat.map = photo;
  const backdrop = new T.Mesh(new T.PlaneGeometry(128, 72), mat);
  backdrop.name = 'Wasatch Mountains and spring';
  backdrop.position.z = -24;
  backdrop.renderOrder = 3;
  s.group.add(backdrop);
}

// Seeded fractal value noise supplies both the turf colors and the plant density.
function groundCover(rand) {
  const grid = Float32Array.from({ length: 65536 }, rand);
  function noise(x, z) {
    let u = Math.floor(x),
      v = Math.floor(z);
    x -= u;
    z -= v;
    x *= x * (3 - 2 * x);
    z *= z * (3 - 2 * z);
    const h = (u + 1) & 255,
      k = (v + 1) & 255;
    u &= 255;
    v &= 255;
    return (
      (grid[v * 256 + u] * (1 - x) + grid[v * 256 + h] * x) * (1 - z) +
      (grid[k * 256 + u] * (1 - x) + grid[k * 256 + h] * x) * z
    );
  }
  function turf(x, z) {
    const center = 0.067 * sin(2.2 * x) - 0.039 * sin(4.6 * x);
    return sat(
      0.066 +
        abs(z - center) * 0.86 +
        0.71 * (noise(3.3 * x, 2.16 * z) - 0.5) +
        0.53 * (noise(9 * x, 11 * z) - 0.5),
    );
  }
  return { noise, turf };
}

function makeSoil(s, cover, rocks) {
  const { rand, range, choose } = s;
  const { noise, turf } = cover;
  const canvas = document.createElement('canvas');
  const w = (canvas.width = 2304),
    h = (canvas.height = 768);
  const c = canvas.getContext('2d');
  const map = c.createImageData(w, h);
  const data = map.data;
  // A darker damp edge and a worn running path with fragmented moss patches.
  for (let j = 0; j < h; j++) {
    const z = j / 128 - 2;
    for (let i = 0; i < w; i++) {
      const x = i / 128 - 9,
        k = (j * w + i) * 4;
      const wet = sat((bank(x) + 0.29 - z) * 3.9);
      const fine = noise(45 * x, 47 * z) - 0.5,
        medium = noise(13 * x, 14 * z) - 0.5;
      const light = 1.019 + 0.31 * (noise(x * 1.27, z * 2) - 0.5);
      const green = sat((turf(x, z) + medium * 0.47 + fine * 0.34 - 0.32) * 2.13);
      const variation = 51 * medium + 63 * fine + 72 * (rand() - 0.5);
      const value = (light - 0.43 * wet) * (1 - 0.16 * sat(abs(z) * 0.39));
      data[k] = (152 - 59 * green + variation) * value;
      data[k + 1] = (117 - 16 * green + variation) * value;
      data[k + 2] = (77 - 36 * green + variation * 0.63) * value;
      data[k + 3] = 255;
    }
  }
  c.putImageData(map, 0, 0);
  c.setTransform(128, 0, 0, 128, w / 2, 256);
  for (let i = 0; i < 13100; i++) {
    const x = range(-8.5, 8.5),
      z = range(-1.67, 2.54);
    if (rand() < turf(x, z)) {
      c.strokeStyle = choose(['#ebe69b7b', '#4f512ba8', '#21190c88', '#cac7747a']);
      c.lineWidth = range(0.004, 0.013);
      c.beginPath();
      c.moveTo(x, z);
      c.lineTo(x + range(-0.07, 0.07), z + range(-0.06, 0.06));
      c.stroke();
    } else {
      const r = range(0.003, 0.022);
      c.fillStyle = '#38221576';
      c.fillRect(x, z, r * 1.5, r);
      c.fillStyle = choose(['#d9c39da6', '#938161bb', '#e9d0a76a']);
      c.fillRect(x, z + 0.004, r * 1.12, r * 0.61);
    }
  }
  // Contact shadows baked into the ground require no shadow-map pass.
  for (const { x, z, r } of rocks) {
    const g = c.createRadialGradient(x, z, 0, x, z, r * 1.92);
    g.addColorStop(0, '#1b130bdb');
    g.addColorStop(0.57, '#22180daa');
    g.addColorStop(1, '#21180d00');
    c.fillStyle = g;
    c.fillRect(x - r * 2, z - r * 2, r * 4, r * 4);
  }
  const tex = new T.CanvasTexture(canvas);
  tex.anisotropy = 8;
  tex.colorSpace = T.SRGBColorSpace;
  // Reuse the grass at the front of the painted swatch without repeating
  // the footpath. Keep the extra rows coarse beyond the riverbank.
  tex.wrapS = T.MirroredRepeatWrapping;
  const geo = new T.PlaneGeometry(40, 6, 400, 16);
  geo.rotateX(-PI / 2);
  const { position, uv } = geo.attributes;
  const tones = [];
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      row = Math.floor(i / 401),
      j = Math.max(0, row - 6);
    const z = row < 5 ? bank(x) + 0.09 * row : row === 5 ? 0 : 3.85 + j * 2.15;
    position.setXYZ(i, x, height(x, z), z);
    const stripe = j ? 3.85 - (j % 2) * 2.15 : z;
    uv.setXY(i, x / 18 + 0.5, 1 - (stripe + 2) / 6);
    const tone = 1 - 0.57 * T.MathUtils.smoothstep(z, 3.85, 15);
    tones.push(tone, tone, tone);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(tones, 3));
  const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({ map: tex, vertexColors: true }));
  mesh.name = 'Meadow and worn earth';
  s.group.add(mesh);
}

function stones(s) {
  const { range, rand, choose } = s,
    rocks = [];
  for (let i = 0; i < 86; i++) {
    const anchor = range(-8, 8),
      shore = bank(anchor);
    const big = rand() < 0.11;
    for (let j = 0; j < 6; j++) {
      const x = anchor + range(-0.24, 0.24);
      const z = shore + range(-0.074, 0.246);
      const r = range(0.022, 0.098) * (big && j === 0 ? 1.62 : 1);
      rocks.push({ x, z, r });
    }
  }
  for (let j = 0; j < 128; j++) {
    const x = range(-7.5, 7.5),
      z = choose([range(0.7, 2.3), range(-1.21, -0.61)]);
    rocks.push({ x, z, r: range(0.008, 0.044) });
  }
  return rocks;
}

function pebbles(s, rocks) {
  const { range, choose } = s;
  const mat = new T.MeshStandardMaterial({ roughness: 0.48, metalness: 0.043 });
  const geo = new T.IcosahedronGeometry(1, 1);
  // Soften the bevels without turning each river stone into a perfect sphere.
  const { position, normal } = geo.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    position.setXYZ(i, x * (0.94 + 0.09 * sin(y * 5)), y + 0.14 * x * x, z + 0.067 * sin(x * 7));
    normal.setXYZ(
      i,
      0.83 * x + 0.17 * normal.getX(i),
      0.83 * y + 0.17 * normal.getY(i),
      0.83 * z + 0.17 * normal.getZ(i),
    );
  }
  const m = new T.InstancedMesh(geo, mat, rocks.length),
    o = new T.Object3D();
  const hues = ['#544d40', '#635840', '#9c8769', '#786957', '#897f6d', '#504e43', '#a3957c'];
  rocks.forEach(({ x, z, r }, i) => {
    const damp = sat((bank(x) + 0.15 - z) * 5.6);
    o.position.set(x, height(x, z) - r * 0.061, z);
    o.rotation.set(range(-0.31, 0.31), range(-PI, PI), range(-0.22, 0.22));
    o.scale.set(r * range(0.89, 1.23), r * range(0.33, 0.76), r * range(0.74, 1.15));
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    m.setColorAt(i, new T.Color(choose(hues)).multiplyScalar(1 - damp * 0.39));
  });
  m.name = 'Water-worn pebbles';
  s.group.add(m);
}

// A connected blade has roots, a bowed midrib and a tapered tip. The seed
// heads and stems use one shared bend function, including in a crosswind.
function meadow(s, clock, cover) {
  const { range, rand, choose } = s;
  const xyz = [],
    rgb = [],
    wind = [],
    ix = [];
  const c = new T.Color();
  function point(x, y, z, col, v, w) {
    xyz.push(x, y, z);
    rgb.push(col.r * v, col.g * v, col.b * v);
    wind.push(w);
  }
  function blade(x, y, z, h, r, bend, depth, shade, tall = false) {
    const start = xyz.length / 3;
    const sway = Math.min(h, 0.91),
      l = tall ? 0.48 : 0.57;
    point(x - r, y, z, c, 0.36 * shade, 0);
    point(x + r, y, z, c, 0.44 * shade, 0);
    point(x - r * 0.64 + bend * 0.25, y + h * l, z + depth * 0.35, c, 0.72 * shade, sway * 0.26);
    point(x + r * 0.64 + bend * 0.25, y + h * l, z + depth * 0.35, c, 0.89 * shade, sway * 0.26);
    point(x + bend, y + h, z + depth, c, 1.28 * shade, sway);
    ix.push(
      start,
      start + 1,
      start + 2,
      start + 1,
      start + 3,
      start + 2,
      start + 2,
      start + 3,
      start + 4,
    );
  }
  const green = ['#8b9638', '#767b2c', '#525e24', '#727a31', '#9ca743', '#656b38', '#859647'];
  const dry = ['#d2b667', '#ccad70', '#b09c4f', '#b89d62', '#e0c67c', '#b0a064'];
  for (let i = 0; i < 3030; i++) {
    const x = range(-7.8, 7.8),
      z = i < 2530 ? range(-1.47, 2.47) : range(2.47, 5.61),
      patch = cover.turf(x, z);
    if (z < bank(x) || rand() > 0.91 * patch) continue;
    const h = range(0.039, 0.16) * patch * (z > 0.54 ? 1.17 : 1);
    const straw = rand() < 0.22;
    for (let j = 0; j < 9; j++) {
      const a = x + range(-0.087, 0.087),
        b = z + range(-0.09, 0.09);
      c.set(choose(straw ? dry : green));
      blade(
        a,
        height(a, b) - 0.008,
        b,
        h * range(0.55, 1.29),
        range(0.0027, 0.0085),
        h * range(-0.62, 0.74),
        range(-0.05, 0.05),
        range(0.54, 1.21),
      );
    }
  }
  // Taller reeds to either side leave the two fighters and the pool unobstructed.
  for (const side of [-1, 1])
    for (let k = 0; k < 15; k++) {
      const x = side * (k < 4 ? range(2.57, 3.76) : range(3.45, 7.34)),
        z0 = bank(x) + range(-0.13, 0.23);
      const h0 = range(0.26, 0.94),
        straw = rand() < 0.47;
      for (let j = 0; j < 61; j++) {
        const a = x + range(-0.27, 0.27),
          z = z0 + range(-0.14, 0.14),
          y = height(a, z) - 0.044;
        const h = h0 * range(0.45, 1.19),
          bend = h * range(-0.274, 0.396),
          depth = range(-0.18, 0.18);
        const reed = j % 5 === 0;
        c.set(choose(straw || reed ? dry : green));
        blade(a, y, z, h, reed ? 0.004 : range(0.003, 0.011), bend, depth, range(0.69, 1.23), true);
        if (!reed) continue;
        c.set(choose(['#eed195', '#e3c886', '#c8a669', '#dcc183']));
        const stalk = a + bend,
          top = y + h;
        const base = xyz.length / 3,
          w = min(0.91, h);
        point(stalk, top - 0.021, z + depth, c, 0.68, w);
        point(stalk - 0.013, top + 0.048, z + depth, c, 1, w);
        point(stalk + 0.01, top + 0.061, z + depth, c, 0.87, w);
        point(stalk + bend * 0.21, top + 0.152, z + depth, c, 1.17, w);
        ix.push(base, base + 1, base + 2, base + 1, base + 2, base + 3);
        for (let b = 0; b < 6; b++) {
          const off = (b % 2 ? 1 : -1) * range(0.009, 0.024),
            u = range(0.006, 0.068),
            i = xyz.length / 3;
          point(stalk, top + u, z + depth, c, 0.78, w);
          point(stalk + off, top + u + 0.054, z + depth, c, 1.29, w);
          point(stalk + 0.006, top + u + 0.014, z + depth, c, 1, w);
          ix.push(i, i + 1, i + 2);
        }
      }
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('tone', new T.Float32BufferAttribute(rgb, 3));
  geo.setAttribute('bend', new T.Float32BufferAttribute(wind, 1));
  geo.setIndex(ix);
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { clock },
    vertexShader: `
      uniform float clock;
      attribute float bend;
      attribute vec3 tone;
      varying vec3 tint;
      void main(){
        vec3 p=position;
        float gust=sin(clock*1.83+p.x*3.27+p.z*2.1);
        float rustle=sin(clock*3.04+p.x*7.81);
        p.x+=bend*(.063*gust+.023*rustle);
        p.y-=bend*.013*abs(gust);
        tint=tone*(1.+.064*gust);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec3 tint;
      void main(){
        gl_FragColor=vec4(tint,1.);
        #include <colorspace_fragment>
      }`,
  });
  const grass = new T.Mesh(geo, mat);
  grass.name = 'Shore grasses and oat panicles';
  s.group.add(grass);
}

export function spring(s) {
  const clock = { value: 0 };
  const cover = groundCover(s.rand),
    rocks = stones(s);
  panorama(s, clock);
  makeSoil(s, cover, rocks);
  pebbles(s, rocks);
  meadow(s, clock, cover);
  s.ticks.push((t) => {
    clock.value = t;
  });
  return ['#91b0bf', null];
}
