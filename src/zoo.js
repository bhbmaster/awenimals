// A shallow pool separates the shaded trail from the primate climbing yard.
// The water, mist and swing are all registered to the same distant plate.
import * as T from 'three';

const { sin, cos, PI } = Math;
const bank = (x) => -1.46 + 0.1 * sin(1.93 * x) + 0.043 * sin(6.9 * x) + 0.026 * sin(15.3 * x);
const level = (x, z) => -0.082 * Math.max(0, 1 - (z - bank(x)) * 2.7) ** 2;

const vertexShader = `
  varying vec3 place;
  void main() {
    place = (modelMatrix * vec4(position,1.)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(place,1.);
  }`;
const shared = `
  varying vec3 place;
  uniform float clock;
  uniform sampler2D field;
  vec3 noiseAt(vec2 uv){return texture2D(field,uv).rgb;}
`;

const habitat =
  shared +
  `
  uniform sampler2D yard;
  uniform mat4 projectionMatrix;
  void main(){
    vec2 ray = (place.xy-cameraPosition.xy)/(cameraPosition.z-place.z);
    float aspect = projectionMatrix[1][1]/projectionMatrix[0][0];
    float lens = min(.942,1.73/aspect);
    vec2 uv=vec2(.5+.011*cameraPosition.x+ray.x*lens,
      .08+(ray.y+1.48/(cameraPosition.z+1.46))*max(1.94,2.30*lens));
    if (uv.x<.11) uv.x=.11*exp((uv.x-.11)/.11);
    if (uv.x>.89) uv.x=1.-.11*exp((.89-uv.x)/.11);
    if (uv.y>.93) uv.y=1.-.07*exp(-14.29*(uv.y-.93));
    vec2 dx=dFdx(uv),dy=dFdy(uv);
    // Rock lip and foam line. Narrow channels travel faster in the lower fall.
    float height=smoothstep(.22,.76,uv.y);
    float spray=0., light=1.;
    if(uv.x>.19 && uv.x<.45 && uv.y<.78 && uv.y>.20){
      float sheet=smoothstep(.211,.243,uv.x)*(1.-smoothstep(.37,.415,uv.x+.03*height))*
        smoothstep(.20,.25,uv.y)*(1.-smoothstep(.721,.784,uv.y));
      vec2 p=vec2(uv.x*5.,uv.y*.61+clock*.21);
      float stream=noiseAt(p).g-.5;
      float rush=noiseAt(p*2.34+vec2(.01,.34*clock)).r-.5;
      uv+=sheet*vec2(.003*stream,.009*stream+.004*rush);
      light+=sheet*(.56*stream+.36*rush);
      spray=.23*exp(-length((uv-vec2(.326,.235))*vec2(16.,32.)))*
        noiseAt(uv*5.+vec2(.024,-.057)*clock).g;
    }
    if(uv.y<.225){
      float wet=1.-smoothstep(.195,.225,uv.y);
      vec2 water=uv*vec2(1.14,6.12);
      float chop=noiseAt(water+vec2(.048,-.101)*clock).g-.5;
      float ripple=noiseAt(water*.53-vec2(.033,.052)*clock).b-.5;
      uv+=vec2(.0017*chop,.019*chop+.012*ripple)*wet;
      light+=wet*(chop*.36+ripple*.24);
    }
    // Pendulum about the upper knot. The swing stays within its clearing.
    vec2 d=(uv-vec2(.757,.525))*vec2(2.30,1.);
    float swing=(1.-smoothstep(.05,.091,abs(d.x)))*smoothstep(-.082,-.045,d.y)*
      clamp((.19-d.y)*5.,0.,1.);
    uv.x+=.0042*swing*sin(clock*1.78);
    vec3 color=textureGrad(yard,uv,dx,dy).rgb;
    gl_FragColor=vec4(color*light+vec3(.79,.94,1.)*spray,1.);
    #include <colorspace_fragment>
  }`;

const path =
  shared +
  `
  void main(){
    vec2 p=place.xz;
    vec3 cover=noiseAt(p*.076);
    vec3 clumps=noiseAt(p*.237);
    vec3 grit=texture2D(field,p*vec2(.77,.165),-1.).rgb;
    float gravel=grit.r*.48+grit.g*.18+clumps.b*.34;
    float edge=abs(p.y-.11*sin(2.13*p.x))+.79*(cover.g-.5)+.61*(clumps.b-.5)+.47*(grit.g-.5);
    float moss=smoothstep(.36,.95,edge);
    vec3 dirt=mix(vec3(.146,.067,.025),vec3(.54,.337,.156),clumps.g);
    vec3 grass=mix(vec3(.036,.068,.018),vec3(.193,.297,.041),cover.b);
    vec3 color=mix(dirt,grass,moss)*(.11+1.78*gravel);
    // Sun filtering through the canopy breaks up the worn central trail.
    float canopy=noiseAt(p*.055+.002*vec2(sin(clock*.8),cos(clock))).g;
    float sun=smoothstep(.35,.63,.65*canopy+.22*cover.b+.13*clumps.g);
    color*=mix(vec3(.52,.59,.68),vec3(1.39,1.21,.99),sun);
    color*=1.-.55*smoothstep(1.,3.1,p.y)-.45*smoothstep(.008,.081,-place.y);
    gl_FragColor=vec4(color,1.);
    #include <colorspace_fragment>
  }`;

// Two periodic scales of smoothly interpolated noise plus a fine grain layer.
// Mipmaps filter the detail as the camera recedes or looks along the trail.
function noiseMap(rand) {
  const n = 256,
    grid = Float32Array.from({ length: n * n }, rand);
  const bytes = new Uint8Array(n * n * 4);
  function value(x, y, span) {
    const i = (x / span) | 0,
      j = (y / span) | 0,
      mask = n / span - 1;
    const a = i,
      b = (i + 1) & mask,
      c = j * n,
      d = ((j + 1) & mask) * n;
    let u = x / span - i,
      v = y / span - j;
    u *= u * (3 - 2 * u);
    v *= v * (3 - 2 * v);
    return (
      (grid[c + a] * (1 - u) + grid[c + b] * u) * (1 - v) + (grid[d + a] * (1 - u) + grid[d + b] * u) * v
    );
  }
  for (let y = 0, k = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      bytes[k++] = rand() * 255;
      bytes[k++] = value(x, y, 8) * 255;
      bytes[k++] = (value(x, y, 4) * 0.7 + value(x, y, 2) * 0.3) * 255;
      bytes[k++] = 255;
    }
  const tex = new T.DataTexture(bytes, n, n);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function terrain() {
  const geo = new T.PlaneGeometry(54, 24, 368, 16);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      row = Math.floor(i / 369);
    const z = row < 5 ? bank(x) + 0.11 * row : row === 5 ? 0 : (row - 5) * 2.3;
    p.setXYZ(i, x, level(x, z), z);
  }
  return geo;
}

// Sunlit leaf blades and arching fern fronds share one wind-deformed mesh.
function understory(s, clock) {
  const { range, choose, rand } = s;
  const xyz = [],
    rgb = [],
    wind = [],
    ix = [];
  const point = (x, y, z, c, l, g) => {
    xyz.push(x, y, z);
    rgb.push(c.r * l, c.g * l, c.b * l);
    wind.push(g);
  };
  function blade(x, y, z, dx, dy, dz, w, c, tilt, g = 0) {
    const i = wind.length;
    const mx = x + dx * 0.41,
      my = y + dy * 0.63 + tilt,
      mz = z + dz * 0.4;
    point(x, y, z, c, 0.31, g);
    point(mx - w, my, mz, c, 0.56, g + dy * 0.25);
    point(mx, my + w * 0.42, mz + w * 0.4, c, 1.15, g + dy * 0.25);
    point(mx + w, my, mz, c, 0.92, g + dy * 0.25);
    point(x + dx, y + dy, z + dz, c, 1.36, g + dy * 0.7);
    ix.push(i, i + 1, i + 2, i, i + 2, i + 3, i + 1, i + 2, i + 4, i + 2, i + 3, i + 4);
  }
  const color = new T.Color();
  for (let i = 0; i < 1590; i++) {
    const x = range(-8.9, 8.9);
    const z = i < 640 ? bank(x) + range(0.01, 0.48) : range(0.86, 4.9);
    const h = range(0.042, 0.185) * (z > 0 ? 0.73 : 1);
    for (let j = 0; j < 8; j++) {
      const a = x + range(-0.065, 0.065),
        b = z + range(-0.059, 0.07);
      color.set(choose(['#8da838', '#617a28', '#526725', '#b3bf50', '#637739']));
      blade(
        a,
        level(a, b) - 0.012,
        b,
        range(-h, h),
        h * range(0.45, 1.24),
        range(-0.09, 0.09),
        range(0.003, 0.012),
        color,
        h * 0.08,
      );
    }
  }
  for (const side of [-1, 1])
    for (let k = 0; k < 15; k++) {
      const x = side * range(2.45, 8.54),
        z = bank(x) + range(0.07, 0.32);
      for (let f = 0; f < 9; f++) {
        const a = (f * PI * 2) / 9;
        const h = range(0.18, 0.56),
          dx = cos(a) * h * 1.26,
          dz = sin(a) * h;
        color.set(choose(['#44932b', '#77a82d', '#9eb731', '#537e24']));
        for (let n = 0; n < 11; n++) {
          const t = n / 11,
            r = h * (1 - t * 0.7);
          const px = x + dx * t,
            py = -0.042 + h * t * (2.3 - 1.41 * t),
            pz = z + dz * t;
          for (const side of [-1, 1]) {
            blade(
              px,
              py,
              pz,
              dx * 0.19 + side * r * 0.16,
              h * (0.203 - 0.25 * t),
              dz * 0.17 - side * r * 0.12,
              r * 0.043,
              color,
              0.025,
              h * t,
            );
          }
        }
      }
    }
  const geo = new T.BufferGeometry();
  for (const [name, data, size] of [
    ['position', xyz, 3],
    ['tone', rgb, 3],
    ['wind', wind, 1],
  ])
    geo.setAttribute(name, new T.Float32BufferAttribute(data, size));
  geo.setIndex(ix);
  const plants = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms: { clock },
      side: T.DoubleSide,
      vertexShader: `
      uniform float clock;
      attribute float wind;
      attribute vec3 tone;
      varying vec3 tint;
      void main(){
        vec3 p=position;
        float breeze=sin(1.43*clock+2.1*p.x+1.5*p.z);
        p.x+=wind*(.071*breeze+.023*sin(3.5*clock+6.*p.x));
        tint=tone*(.87+.11*breeze);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
      fragmentShader: `
      varying vec3 tint;
      void main(){
        gl_FragColor=vec4(tint,1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  plants.name = 'Fern bank and grasses';
  s.group.add(plants);
  // Leaf litter and stones sit below the players and clear the middle lane.
  for (let i = 0; i < 520; i++) {
    const x = range(-8.5, 8.5),
      z = rand() < 0.72 ? bank(x) + range(-0.02, 0.35) : range(0.62, 2.2);
    const r = range(0.017, 0.076) * (Math.abs(x) > 3 && z < 0 ? 2 : 1);
    const o = s.stone(
      choose(['#8a816f', '#72664e', '#766a5a', '#6f6445']),
      x,
      level(x, z),
      z,
      r * 1.4,
      r * 0.61,
      r,
    );
    o.rotation.y = range(0, PI);
  }
  for (let i = 0; i < 360; i++) {
    const x = range(-8.2, 8.2),
      z = choose([-1, 1]) * range(0.3, 1.4);
    const o = s.bud(
      choose(['#c68832', '#caae58', '#8f551f', '#98421f']),
      x,
      level(x, z) + 0.005,
      z,
      0.034,
      0.003,
      0.016,
      true,
    );
    o.rotation.y = range(0, PI);
  }
}

export function zoo(s) {
  const yard = new T.TextureLoader().load(files.images['zoo.webp']);
  yard.colorSpace = T.SRGBColorSpace;
  yard.wrapS = T.MirroredRepeatWrapping;
  const field = noiseMap(s.rand);
  const clock = { value: 0 };
  const uniforms = { yard: { value: yard }, field: { value: field }, clock };
  function surface(name, geometry, fragmentShader, map) {
    const mat = new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms });
    mat.map = map; // The common arena teardown owns each texture.
    const mesh = new T.Mesh(geometry, mat);
    mesh.name = name;
    s.group.add(mesh);
    return mesh;
  }
  const far = surface('Climbing yard and waterfall', new T.PlaneGeometry(170, 72), habitat, yard);
  far.position.z = -28;
  far.renderOrder = 3;
  surface('Forest trail', terrain(), path, field);
  understory(s, clock);
  s.particles('dust', 53);
  s.ticks.push((t) => (clock.value = t));
  return ['#65854e', null];
}
