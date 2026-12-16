// A damp promenade on the west shore of Treasure Island. The skyline, bay
// and wet flagstones share a single panorama, including its reflected light.
import * as T from 'three';

// Tileable noise at several scales. The mip chain filters the roughness of
// the concrete at a grazing angle and the small ripples at the far shore.
function noiseMap(rand) {
  const size = 512;
  const noise = new Uint8Array(size * size * 4);
  const grid = Float32Array.from({ length: 256 * 256 }, rand);
  function sample(x, y, cells) {
    const mask = cells - 1;
    const u = Math.floor(x),
      v = Math.floor(y);
    const a = u & mask,
      b = (u + 1) & mask;
    const c = (v & mask) * 256,
      d = ((v + 1) & mask) * 256;
    x -= u;
    y -= v;
    x *= x * (3 - 2 * x);
    y *= y * (3 - 2 * y);
    return (
      (grid[c + a] * (1 - x) + grid[c + b] * x) * (1 - y) + (grid[d + a] * (1 - x) + grid[d + b] * x) * y
    );
  }
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const broad =
        sample(x / 64, y / 64, 8) * 0.57 +
        sample(x / 32, y / 32, 16) * 0.27 +
        sample(x / 16, y / 16, 32) * 0.16;
      const fine =
        sample(x / 8, y / 8, 64) * 0.46 +
        sample(x / 4, y / 4, 128) * 0.32 +
        sample(x / 2, y / 2, 256) * 0.22;
      noise[i++] = rand() * 255;
      noise[i++] = broad * 255;
      noise[i++] = fine * 255;
      noise[i++] = 255;
    }
  }
  const map = new T.DataTexture(noise, size, size);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

const vertex = /* glsl */ `
  varying vec3 place;
  varying vec2 lens;
  void main(){
    place = (modelMatrix * vec4(position,1.)).xyz;
    float aspect = projectionMatrix[1][1] / projectionMatrix[0][0];
    float width = min(.914,1.64/aspect+.026);
    lens = vec2(width,2.4*sqrt(width/.914));
    gl_Position = projectionMatrix * viewMatrix * vec4(place,1.);
  }`;

const shared = /* glsl */ `
  uniform float time;
  uniform sampler2D city;
  uniform sampler2D noiseMap;
  varying vec3 place;
  varying vec2 lens;
  const float waterline = .321;
  float skylineX(float slope){
    return .5 + (slope+.005*cameraPosition.x)*lens.x;
  }
  float skylineY(float slope){
    return waterline + (slope+.38/cameraPosition.z-.016)*lens.y;
  }
  float hash(vec2 p){
    vec3 a=fract(vec3(p.xyx)*vec3(.11369,.13787,.11731));
    a+=dot(a,a.yzx+19.19);
    return fract((a.x+a.y)*a.z);
  }
`;

const bay =
  /* glsl */ shared +
  `
  void main(){
    vec2 ray = (place.xy - vec2(cameraPosition.x,1.48))/(cameraPosition.z-place.z);
    vec2 uv = vec2(skylineX(ray.x),skylineY(ray.y));
    // Compress only the very near water and the upper sky on a camera tilt.
    if(uv.y<.149) uv.y=.149*exp((uv.y-.149)/.149);
    if(uv.y>.89) uv.y=1.-.11*exp(-9.09*(uv.y-.89));
    vec2 dx=dFdx(uv),dy=dFdy(uv);
    float tide = smoothstep(.005,.17,waterline-uv.y);
    float glimmer = 0.;
    if(uv.y<waterline){
      vec2 p = uv * vec2(1.23,5.37);
      vec3 swell = texture2D(noiseMap,p+vec2(.019,-.038)*time).rgb;
      vec3 chop = texture2D(noiseMap,p*vec2(.54,1.84)+vec2(-.043,.062)*time).rgb;
      float wave = swell.g*.57+chop.b*.43-.5;
      uv += tide*vec2((chop.g-.5)*.014+wave*.006,wave*.031+(swell.b-.5)*.019);
      glimmer = tide * (.62*wave+.46*(swell.b-.5)+.51*smoothstep(.692,.871,chop.b));
    }
    vec3 color = textureGrad(city,uv,dx,dy).rgb;
    color *= 1.+glimmer;
    if(uv.y>waterline && uv.y<.66){
      // Independent intensity variation on clusters of illuminated windows.
      float cell = hash(floor(uv*vec2(513.,208.)));
      float windows = smoothstep(.25,.77,color.r)*smoothstep(.37,.72,color.g)*
        smoothstep(.43,.55,uv.x)*(1.-smoothstep(.48,.65,uv.y));
      color += windows * color * (.13*sin(time*(.7+cell)+cell*627.));
      // Both directions of traffic follow the bridge deck into the city.
      if(uv.x<.41){
        float lane = uv.y-(.596-.349*uv.x-.291*uv.x*uv.x);
        vec2 a = vec2(fract(uv.x*26.+time*.41)-.5,480.*lane);
        vec2 b = vec2(fract(uv.x*31.-time*.57)-.5,480.*(lane+.006));
        color += vec3(1.,.82,.47)*exp(-dot(a*a,vec2(152.,1.2))) +
          vec3(.91,.08,.019)*exp(-dot(b*b,vec2(267.,1.2)));
      }
    }
    vec2 beacon = (uv-vec2(.1363,.864))*vec2(290.,112.);
    color += vec3(.86,.015,.002)*exp(-dot(beacon,beacon))*pow(.5+.5*sin(3.2*time),6.);
    gl_FragColor=vec4(color,1.);
    #include <colorspace_fragment>
  }`;

const promenade =
  /* glsl */ shared +
  `
  void main(){
    vec2 p=place.xz;
    vec3 grit=texture2D(noiseMap,p*.461).rgb;
    vec3 cloud=texture2D(noiseMap,p*.108+.37).rgb;
    vec3 stone=texture2D(noiseMap,p*.843+cloud.g*.021).rgb;
    float grain=.39*grit.r+.24*stone.r+.37*stone.b;
    vec2 joint=p*vec2(.69,1.23)+vec2(.03,.53)+.009*(grit.b-.5)+.005*(stone.b-.5);
    joint.x+=.5*mod(floor(joint.y),2.);
    vec2 gap=abs(fract(joint-.5)-.5);
    vec2 aa=max(fwidth(joint),vec2(.0008));
    vec2 edge=1.-smoothstep(vec2(.001),vec2(.004,.008)+aa,gap);
    float seam=max(edge.x,edge.y);
    vec2 lip=1.-smoothstep(vec2(.001),vec2(.008,.017)+aa,gap);
    float bevel=max(lip.x,lip.y)-seam;
    float salt=.5*cloud.b+.24*grit.g+.26*cloud.g;
    float wet=smoothstep(.436,.57,salt+.061*(grain-.5));
    float base=.69+1.14*(grain-.5)+.23*hash(floor(joint))+.29*(cloud.g-.5);
    vec3 color=vec3(.112,.104,.143)*base*(1.-.59*wet);
    // Reflect the sky in puddles. Break up the reflection in the drier,
    // rougher areas, with a broad orange pool under each lamp.
    vec3 ray=(place-cameraPosition)/max(.01,cameraPosition.z-place.z);
    vec2 uv=vec2(skylineX(ray.x),skylineY(-ray.y));
    float roughness=1.-.8*wet;
    uv+=vec2((grit.b-.5)*.091,(grain-.5)*.74+(stone.g-.5)*.28)*roughness;
    vec3 reflection=textureLod(city,uv,2.+3.6*roughness).rgb;
    color+=reflection*(.063+.51*wet)*clamp(.84+(grain-.5)*2.51,0.,1.4);
    vec2 lamp=cameraPosition.xy+vec2(ray.x,-ray.y)*(cameraPosition.z+1.33);
    float lateral=abs(lamp.x)-4.82+(grit.b-.5)*.81;
    float streak=exp(-lateral*lateral*2.41-.23*abs(lamp.y-5.13));
    vec2 delta=vec2(abs(p.x)-4.82,p.y+1.33);
    float amber=exp(-dot(delta,delta)*.32);
    color+=vec3(1.,.361,.049)*(.23*amber+streak*(wet+.23)*grain);
    color+=vec3(.116,.087,.062)*bevel*(1.+(stone.b-.5)*3.);
    color*=1.-.81*seam;
    color*=.46+grain*.86+.22*(grit.b+cloud.b)*.5;
    color*=.51+.49*smoothstep(-1.52,-.91,p.y);
    color*=1.-.88*exp(-21.*dot(delta,delta));
    color*=1.-.58*smoothstep(1.8,9.,p.y);
    gl_FragColor=vec4(color,1.);
    #include <colorspace_fragment>
  }`;

function streetLights(s) {
  const { cyl, sph, pole, glow } = s;
  const dark = '#151621',
    metal = '#353040',
    brass = '#84512e';
  for (const x of [-11.6, -4.82, 4.82, 11.6]) {
    const z = -1.33;
    const ring = (y, r, h, c = metal, top = r, lit = false) => cyl(c, x, y, z, r, h, top, 20, lit);
    ring(0.09, 0.158, 0.18, dark, 0.138);
    ring(0.21, 0.132, 0.078, brass, 0.096);
    ring(0.39, 0.096, 0.31, metal, 0.078);
    ring(0.56, 0.108, 0.047, brass, 0.104);
    ring(1.36, 0.066, 1.59, dark, 0.045);
    ring(2.11, 0.089, 0.096, brass, 0.066);
    ring(2.24, 0.064, 0.19, metal, 0.173);
    ring(2.36, 0.197, 0.068, dark, 0.186);
    ring(2.6, 0.14, 0.43, '#ffe3a2', 0.21, true);
    ring(2.8, 0.235, 0.064, brass);
    ring(2.85, 0.307, 0.065, dark, 0.276);
    ring(2.97, 0.283, 0.185, metal, 0.052);
    sph(brass, x, 3.096, z, 0.066, 0.087, 0.066);
    for (let k = 0; k < 6; k++) {
      const a = ((k + 0.5) * Math.PI) / 3;
      const at = (y, r) => new T.Vector3(x + r * Math.cos(a), y, z + r * Math.sin(a));
      pole(dark, at(2.38, 0.153), at(2.81, 0.226), 0.013);
    }
    if (Math.abs(x) < 6) {
      glow(x, 2.6, z + 0.235, '#ffa740', 2.41, 2.41, 0.41);
      glow(x, 2.6, z + 0.24, '#ffd599', 0.97, 1.14, 0.71);
    }
  }
}

function seaWall(s) {
  const { box, stone, range, choose } = s;
  box('#171424', 0, 0.009, -1.538, 52, 0.087, 0.172);
  for (let i = -17; i <= 17; i++) {
    const x = i * 1.31;
    box(choose(['#605564', '#564f60', '#605766']), x, 0.081, -1.57, 1.296, 0.081, 0.214);
    box('#997571', x, 0.118, -1.466, 1.291, 0.009, 0.011);
    for (const dx of [-0.51, 0.51]) box('#2b2231', x + dx, 0.119, -1.56, 0.061, 0.019, 0.061);
  }
  // Broken riprap just beyond the curb, kept low around the open center.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 172; i++) {
      const x = range(2.81, 13.1);
      const r = range(0.138, 0.439) * T.MathUtils.smoothstep(x, 2.28, 4.16);
      const rock = stone(
        choose(['#343040', '#5b4442', '#443b49', '#372e41', '#262131']),
        side * x,
        -0.099,
        range(-2.4, -2.01),
        r * 1.21,
        r * 0.9,
        r,
      );
      rock.rotation.set(range(-0.26, 0.26), range(0, 6.28), range(-0.67, 0.67));
    }
  }
}

export function treasure(s) {
  const city = new T.TextureLoader().load(files.images['treasure.webp']);
  city.colorSpace = T.SRGBColorSpace;
  city.wrapS = T.MirroredRepeatWrapping;
  const noise = noiseMap(s.rand);
  const uniforms = { city: { value: city }, noiseMap: { value: noise }, time: { value: 0 } };
  function surface(name, geometry, fragmentShader, map) {
    const material = new T.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader });
    // The shared arena teardown owns both maps.
    material.map = map;
    const mesh = new T.Mesh(geometry, material);
    mesh.name = name;
    s.group.add(mesh);
    return mesh;
  }
  const view = surface('San Francisco Bay', new T.PlaneGeometry(168, 68), bay, city);
  view.position.z = -35;
  view.renderOrder = 3;
  const path = surface(
    'Wet promenade',
    new T.PlaneGeometry(56, 32).rotateX(-Math.PI / 2),
    promenade,
    noise,
  );
  path.position.z = 14.44;
  seaWall(s);
  streetLights(s);
  s.ticks.push((t) => {
    uniforms.time.value = t;
  });
  return ['#192342', null];
}
