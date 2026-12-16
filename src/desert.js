// The far dunes and the strip of rippled sand share a single projected
// horizon. The floor stays level down the lane so paws and shadows meet.
import * as T from 'three';

const { sin, cos, abs, PI } = Math;
const edge = (v, a, b) => T.MathUtils.smoothstep(v, a, b);
function elevation(x, z) {
  const bank = edge(abs(z), 0.95, 3.5) * (1 - edge(-z, 4.4, 6));
  return bank * (0.092 + 0.061 * sin(x * 1.3 + z) + 0.039 * cos(3 * z - x * 0.61)
    + 0.116 * edge(abs(x), 2.1, 5.1) * (1 + sin(2.1 * x + 0.95 * z)));
}

const vertex = /* glsl */ `
  varying vec3 place;
  varying vec3 slope;
  varying vec2 panorama;
  void main(){
    place=(modelMatrix*vec4(position,1.)).xyz;
    slope=normal;
    float aspect=projectionMatrix[1][1]/projectionMatrix[0][0];
    float scale=min(.965,1.7/aspect);
    // A long lens keeps one camelthorn in view on both wide and narrow screens.
    panorama=vec2(scale,2.12*sqrt(scale/.965));
    gl_Position=projectionMatrix*viewMatrix*vec4(place,1.);
  }`;

const common = /* glsl */ `
  uniform sampler2D dunes;
  uniform sampler2D grains;
  uniform float time;
  varying vec3 place;
  varying vec3 slope;
  varying vec2 panorama;
  vec3 valley(){
    vec2 ray=(place.xy-cameraPosition.xy)/max(.01,cameraPosition.z-place.z);
    ray+=vec2(cameraPosition.x*.006,cameraPosition.y/(cameraPosition.z+6.));
    vec2 uv=vec2(.5,.219)+panorama*ray;
    // Ease into the upper sky on a leap, and away from the lateral edge on a pan.
    if(uv.y>.84) uv.y=1.-.16*exp(-6.25*(uv.y-.84));
    if(uv.x>.975) uv.x=1.-.025*exp(-40.*(uv.x-.975));
    if(uv.x<.025) uv.x=.025*exp(40.*(uv.x-.025));
    float heat=smoothstep(.29,.4,uv.y)*(1.-smoothstep(.45,.57,uv.y));
    float tremor=texture2D(grains,uv*vec2(.071,.24)+time*vec2(-.009,.016)).r;
    uv.y+=.0014*heat*(tremor-.5);
    return texture2D(dunes,uv).rgb;
  }`;

const sky = common + /* glsl */ `
  void main(){
    gl_FragColor=vec4(valley(),1.);
    #include <colorspace_fragment>
  }`;

const sand = common + /* glsl */ `
  uniform sampler2D shade;
  void main(){
    vec2 p=place.xz;
    vec3 sandPatch=texture2D(grains,p*.0019).rgb;
    vec3 grit=texture2D(grains,p*.49).rgb;
    vec3 fleck=texture2D(grains,p*.157).rgb;
    float grain=.52*grit.r+.22*grit.g+.26*fleck.b-.5;
    // Windward faces are broad and bright. The shorter slip faces face away
    // from the sun. Fade the crests before their spacing drops below a pixel.
    float strand=sin(p.x*1.4+.81*p.y)+.22*sin(p.x*2.7-p.y*.94);
    float h=30.*p.y+9.*p.x+3.3*strand+sandPatch.r*3.;
    float detail=1.-smoothstep(.85,3.1,fwidth(h));
    float ripple=(sin(h)+.42*sin(2.*h+.67))*detail;
    float ridge=smoothstep(.3,.9,sandPatch.g+.17*strand);
    vec3 base=mix(vec3(.402,.056,.022),vec3(.74,.18,.061),.24+.36*sandPatch.b+.19*sandPatch.r);
    float variation=1.+grain*.73+(fleck.g-.5)*.21+ripple*(.042+.13*ridge);
    float sun=clamp(dot(normalize(slope),normalize(vec3(-.94,.59,-.34))),0.,1.);
    vec3 color=base*variation*(.52+.96*sun);
    color+=vec3(.44,.23,.064)*smoothstep(.816,.975,grit.r)*fleck.r;
    float shadow=texture2D(shade,p/vec2(24.,14.)+.5).r;
    color=mix(color*vec3(.37,.27,.39),color,shadow);
    // Sand grains skim across the ground in uneven gusts.
    vec2 drift=vec2((p.x-time*1.39)*.0018,p.y*.026+.001*sin(2.*p.x+time));
    float dust=texture2D(grains,drift).r*texture2D(grains,drift*.38).g;
    color+=vec3(.116,.078,.046)*smoothstep(.41,.83,dust);
    color*=1.-.34*smoothstep(1.3,4.3,p.y);
    gl_FragColor=vec4(mix(color,valley(),smoothstep(3.86,5.94,-p.y)),1.);
    #include <colorspace_fragment>
  }`;

// A few low clusters of straw break up the near dune. Paint contact shadows
// into one map while placing their roots and the scattered red sandstone.
function scrub(s, time) {
  const { range, choose, rand } = s;
  const shading = document.createElement('canvas');
  shading.width = 1536;
  shading.height = 896;
  const ctx = shading.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, shading.width, shading.height);
  ctx.translate(shading.width / 2, shading.height / 2);
  ctx.scale(64, -64);
  const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  shadow.addColorStop(0, '#000');
  shadow.addColorStop(0.52, '#0009');
  shadow.addColorStop(1, '#0000');
  ctx.fillStyle = shadow;
  function cast(x, z, width, depth) {
    ctx.save();
    ctx.translate(x + width * 0.27, z + depth * 0.13);
    ctx.rotate(0.2);
    ctx.scale(width, depth);
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  for (let i = 0; i < 360; i++) {
    const x = range(-9.5, 9.5), z = range(-4.4, 3.36);
    const r = range(0.014, 0.046) * (abs(z) < 1 ? 0.45 : 1 + rand() ** 6 * 1.6);
    const rock = s.stone(choose([0x893f24, 0xb25a2c, 0x6b3525, 0xbf783b]),
      x, elevation(x, z) - r * 0.14, z, r * 1.37, r * 0.74, r);
    rock.rotation.set(range(-0.33, 0.33), rand() * PI, range(-0.3, 0.3));
    cast(x, z, r * 2.65, r * 1.49);
  }
  const points = [], tints = [], bends = [], indices = [];
  const tint = new T.Color();
  for (let i = 0; i < 168; i++) {
    const x = range(-9.1, 9.1), z = i < 120 ? range(-4.86, -1.43) : range(1.38, 5.1);
    if (abs(x) < 2.89 && (z > 0 || rand() < 0.65)) continue;
    const size = range(0.09, z > 0 ? 0.24 : 0.49) * (abs(x) < 2.9 ? 0.59 : 1);
    cast(x, z, 1.47 * size, size * 0.73);
    for (let j = 0; j < 74; j++) {
      const angle = rand() * 2 * PI, spread = rand();
      const h = size * (1.21 - spread * 0.61) * range(0.56, 1.22);
      const dx = cos(angle) * spread * size;
      const dz = sin(angle) * spread * size;
      const ax = x + dx * 0.26, az = z + dz * 0.26;
      const root = elevation(ax, az) - 0.02;
      const radius = range(0.0031, 0.0083);
      const base = bends.length;
      tint.set(choose([0xf7bc57, 0xd69241, 0xfbd577, 0xa86127, 0xe1a64f]));
      const point = (u, w, shade) => {
        points.push(ax + u * u * dx + w, root + u * h, az + u * dz);
        tints.push(tint.r * shade, tint.g * shade, tint.b * shade);
        bends.push(u * h);
      };
      point(0, -radius, 0.22);
      point(0, radius, 0.25);
      point(0.63, -radius * 0.57, 0.83);
      point(0.63, radius * 0.57, 0.65);
      point(1, 0, 1.16);
      indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3, base + 2, base + 3, base + 4);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute('tone', new T.Float32BufferAttribute(tints, 3));
  geometry.setAttribute('bend', new T.Float32BufferAttribute(bends, 1));
  geometry.setIndex(indices);
  const grass = new T.Mesh(geometry, new T.ShaderMaterial({
    uniforms: { time }, side: T.DoubleSide,
    vertexShader: `
      attribute float bend;
      attribute vec3 tone;
      uniform float time;
      varying vec3 shade;
      void main(){
        vec3 p=position;
        p.x+=bend*(.11+.084*sin(1.6*time-p.x*2.14)+.035*sin(4.8*time-p.z-p.x*4.2));
        shade=tone;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec3 shade;
      void main(){
        gl_FragColor=vec4(shade,1.);
        #include <colorspace_fragment>
      }`,
  }));
  grass.name = 'Golden tussocks';
  s.group.add(grass);
  return new T.CanvasTexture(shading);
}

// A shallow layer of fine suspended sand cuts across the tussocks. Wind lifts
// the leading edge of each gust before the grains settle back onto the floor.
function spindrift(s, uniforms) {
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: vertex,
    fragmentShader: /* glsl */ `
      uniform sampler2D grains;
      uniform float time;
      varying vec3 place;
      void main() {
        float x=place.x-1.29*time;
        float gust=.5+.5*sin(.89*x+.31*sin(.81*time));
        float y=place.y-.105-.074*gust-.058*sin(1.51*x+.75*time);
        vec3 haze=texture2D(grains,vec2(x*.0026,y*.019)).rgb;
        vec3 thread=texture2D(grains,vec2(.0077*(x-time*.57),y*.087)).rgb;
        float plume=exp(-abs(y)*3.8)*(1.-smoothstep(.34,.82,y));
        float streak=smoothstep(.38,.75,.62*haze.g+.38*thread.b);
        float alpha=plume*gust*(.085+.21*streak)*smoothstep(0.,.08,place.y);
        gl_FragColor=vec4(1.,.554,.212,alpha);
        #include <colorspace_fragment>
      }`,
  });
  const dust = new T.Mesh(new T.PlaneGeometry(34, 1.15), material);
  dust.name = 'Drifting sand';
  dust.position.set(0, 0.575, -1.78);
  s.group.add(dust);
}

export function desert(s) {
  const time = { value: 0 };
  const photo = new T.TextureLoader().load(files.images['desert.webp']);
  photo.colorSpace = T.SRGBColorSpace;
  const data = Uint8Array.from({ length: 256 * 256 * 4 }, () => s.rand() * 256);
  const noise = new T.DataTexture(data, 256, 256);
  noise.wrapS = noise.wrapT = T.RepeatWrapping;
  noise.magFilter = T.LinearFilter;
  noise.minFilter = T.LinearMipmapLinearFilter;
  noise.generateMipmaps = true;
  noise.needsUpdate = true;
  const shade = scrub(s, time);
  const uniforms = { dunes: { value: photo }, grains: { value: noise }, shade: { value: shade }, time };
  function surface(name, geometry, fragmentShader, map) {
    const material = new T.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader });
    material.map = map;
    const mesh = new T.Mesh(geometry, material);
    mesh.name = name;
    s.group.add(mesh);
    return mesh;
  }
  const far = surface('Kalahari dunes', new T.PlaneGeometry(190, 92), sky, photo);
  far.position.z = -36;
  far.renderOrder = 3;
  const geometry = new T.PlaneGeometry(44, 20, 224, 120).rotateX(-PI / 2).translate(0, 0, 4);
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    position.setY(i, elevation(position.getX(i), position.getZ(i)));
  }
  geometry.computeVertexNormals();
  const floor = surface('Wind ripples', geometry, sand, shade);
  floor.material.addEventListener('dispose', () => noise.dispose());
  spindrift(s, uniforms);
  s.ticks.push((t) => { time.value = t; });
  return ['#adc9e4', null];
}
