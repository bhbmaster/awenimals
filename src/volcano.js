// Puʻu ʻŌʻō at dusk. The summit is a USGS photograph (see art/PROMPTS.md).
// The channel, black basalt shelf and airborne particles are real-time geometry.
import * as T from 'three';

const { smoothstep } = T.MathUtils;

// The stage, light on the pets and distant rumble share the arena clock.
// A brief surge followed by a slower fall makes the pulse easy to read.
export function eruptionAt(t) {
  const phase = t % 13;
  return smoothstep(phase, 3.85, 4.7) * (1 - smoothstep(phase, 4.9, 7.9));
}

// A periodic cellular texture serves both flowing crust and fractured rock.
// R is the distance to a cell edge, G is constant within a plate. BA provide
// independent noise for turbulent motion and fine grain. Bake once on load
// instead of running a nearest-point search for every pixel of every frame.
function cells(s) {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  const seeds = Array.from({ length: 64 }, () => [s.rand(), s.rand(), s.rand()]);
  for (let i = 0; i < size * size; i++) {
    const x = (i % size) / 32, y = Math.floor(i / size) / 32;
    const u = Math.floor(x), v = Math.floor(y);
    let first = Infinity, second = Infinity, height = 0;
    for (let b = v - 1; b <= v + 1; b++) {
      for (let a = u - 1; a <= u + 1; a++) {
        const p = seeds[(a & 7) + 8 * (b & 7)];
        const d = (a + p[0] - x) ** 2 + (b + p[1] - y) ** 2;
        if (d < first) {
          second = first;
          first = d;
          height = p[2];
        } else if (d < second) second = d;
      }
    }
    data[4*i] = Math.min(255, (Math.sqrt(second) - Math.sqrt(first)) * 390);
    data[4*i+1] = height * 255;
    data[4*i+2] = s.rand() * 256;
    data[4*i+3] = s.rand() * 256;
  }
  const texture = new T.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

const vertexShader = /* glsl */ `
  varying vec3 site;
  varying vec3 slope;
  void main() {
    site = (modelMatrix * vec4(position,1.)).xyz;
    slope = normal;
    gl_Position = projectionMatrix * viewMatrix * vec4(site,1.);
  }`;

const common = /* glsl */ `
  varying vec3 site;
  varying vec3 slope;
  uniform float time, surge;
  uniform sampler2D grain;
  vec2 noiseAt(vec2 q) { return texture2D(grain,q).ba-.5; }
`;

const sky = common + /* glsl */ `
  uniform sampler2D summit;
  uniform vec3 daylight;
  void main() {
    // Track camera pitch on a jump. Sideways motion has much less parallax
    // at the summit than it does on the nearby lava channel.
    vec2 ray = (site.xy-cameraPosition.xy)/(cameraPosition.z-site.z);
    vec2 q = vec2(.48,.365)+vec2(1.16,2.08)*
      (ray+vec2(cameraPosition.x*.014,.38/cameraPosition.z));
    if(q.x<.16) q.x=.013+.147*exp((q.x-.16)/.147);
    if(q.x>.82) q.x=.986-.166*exp((.82-q.x)/.166);
    if(q.y>.91) q.y=.99-.08*exp(-12.5*(q.y-.91));
    vec2 steam = noiseAt(q*vec2(.22,.12)-vec2(.005,.054)*time);
    vec2 vent = q-vec2(.479,.536);
    float plume = (1.-smoothstep(.04,.19,abs(vent.x)))*smoothstep(.0,.12,vent.y);
    float halo = exp(-16.*length(vent*vec2(1.,.75)));
    vec2 haze = steam*(.0018+.008*plume);
    vec3 color = texture2D(summit,q+haze).rgb;
    float sparks = noiseAt(q*vec2(.28,.49)+vec2(0.,-.12)*time).x;
    float falls = smoothstep(.07,.55,color.r-color.g)*smoothstep(.0,.09,-vent.y);
    float current = noiseAt(vec2(q.x*.29,(q.y+.11*time)*.084)).y;
    color *= 1.+falls*(.19+.51*surge+.9*current);
    color += vec3(.53,.089,.013)*halo*(.32+.66*surge+.27*steam.x);
    color += vec3(.12,.043,.009)*plume*(sparks+.5)*surge*(1.-smoothstep(.68,.89,q.y));
    // Cool ash between the fighting lane and the foothills separates
    // dark coats from the unlit cone.
    float mist = 1.-smoothstep(.23,.58,q.y);
    color += vec3(.054,.035,.078)*mist*(.8+.4*steam.y);
    color += vec3(.014,.011,.04)*smoothstep(.4,.92,q.y);
    // The storm shades the cone and sky. The plume and lava cascades
    // emit their own light, even under heavy cloud cover.
    float hot = smoothstep(.07,.26,color.r);
    gl_FragColor=vec4(color*mix(daylight,vec3(1.),hot),1.);
    #include <colorspace_fragment>
  }`;

const channel = common + /* glsl */ `
  void main() {
    // Crust rafts drift faster near the middle of the current. Perturb
    // their outlines at two scales and expose the molten seams below.
    vec2 p = site.xz;
    vec2 flow = p-vec2(.43*time+.28*sin(p.y*2.+time*.63),.13*sin(p.x+time*.8));
    vec2 eddy = noiseAt(flow*.006)*.37+noiseAt(flow*.023)*.17+noiseAt(flow*.073)*.061;
    vec4 crust = texture2D(grain,(flow+eddy)*vec2(.129,.211));
    vec4 cracks = texture2D(grain,(flow+eddy*.55)*.39);
    float edge = crust.r*.76+.24*cracks.r;
    float melt = smoothstep(.07,.28,.24-edge+.15*crust.g+.044*surge+.071*(1.-step(.0,p.y)));
    float heat = clamp(.74*melt+.21*cracks.g+.21*crust.g+.26*crust.b-.25,0.,1.);
    float bank = smoothstep(1.9,2.95,abs(p.y));
    heat *= .74+.26*bank;
    vec3 lava = vec3(.035,.012,.031)*(.48+.93*crust.g)+vec3(1.38,.082,.003)*smoothstep(.11,.78,heat);
    lava += vec3(.2,.59,.059)*pow(heat,4.);
    lava += vec3(.113,.019,.004)*(1.-bank)*(.7+.3*crust.g);
    float smoke = smoothstep(2.3,9.,-p.y);
    lava = mix(lava,vec3(.09,.032,.055),smoke*.90);
    lava *= 1.-.69*smoothstep(1.7,3.6,p.y);
    gl_FragColor = vec4(lava,1.-smoothstep(6.,11.97,-p.y));
    #include <colorspace_fragment>
  }`;

const basalt = common + /* glsl */ `
  uniform vec3 daylight;
  void main() {
    vec2 p = site.xz;
    vec2 grit = noiseAt(p*.51);
    vec2 warp = .19*noiseAt(p*.008)+.06*noiseAt(p*.034)+.016*grit;
    vec4 plate = texture2D(grain,(p+warp)*.154);
    vec4 chips = texture2D(grain,(p+warp*.43)*.682);
    float vein = 1.-smoothstep(.02,.15,plate.r+.052*chips.r);
    float rim = smoothstep(.77,1.9,abs(p.y));
    float dust = .41*chips.r+.59*chips.g+.36*grit.y;
    float rock = (.63+.42*plate.g+.47*dust)*(1.-.71*vein);
    vec3 n = normalize(slope+vec3(grit.x,.0,grit.y)*.37);
    float shine = max(.0,dot(n,normalize(vec3(-.24,.61,-.8))));
    vec3 stone = vec3(.049,.044,.071)*rock*(.27+1.15*shine)*daylight;
    // Orange glints on the sharp lip. Keep the playing surface cool
    // and flat under the pets to ground their contact shadows.
    float glow = rim*(.065+.85*max(.0,n.y*.25-n.z))+.56*pow(shine,8.);
    stone += vec3(.32,.066,.019)*glow*(.41+dust)*(.85+.28*surge);
    stone += vec3(.73,.061,.004)*vein*rim*rim*(.33+.4*chips.g);
    if(p.y < -3.) {
      // The slopes catch reflected light near their base, with occasional
      // seams that fade to dark stone higher up.
      float bounce = exp(-3.*max(site.y,.0));
      float wall = max(.0, dot(n,normalize(vec3(-sign(p.x),.4,.0))));
      stone = (vec3(.021,.012,.029) + vec3(.044,.033,.062)*wall*rock)*daylight;
      stone += vec3(.23,.034,.008)*(bounce+.08*surge)*(.24+.46*wall+.22*vein);
      stone += vec3(.32,.027,.004)*vein*(1.-smoothstep(.0,.6,site.y));
      stone += vec3(.029,.021,.036)*smoothstep(4.,10.,-p.y);
    }
    gl_FragColor=vec4(stone,1.);
    #include <colorspace_fragment>
  }`;

// The shelf has a level spine for paws, with chipped raised edges at
// irregular distances from the spine. Its lip falls below the lava plane.
function shelf(s) {
  const geometry = new T.PlaneGeometry(38, 2, 316, 34).rotateX(-Math.PI/2);
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i);
    const side = Math.sign(z);
    const edge = smoothstep(Math.abs(z), .42, 1);
    const width = 2.14+.35*Math.sin(x*1.77+side)+.21*Math.cos(x*4.1+side);
    const h = edge*(s.range(-.09,.124)+.033*Math.cos(x*8.4+z));
    position.setXYZ(i, x+s.range(-.044,.044), Math.abs(z)>.99 ? -.19 : h,
      z*(1.74+edge*(width-1.74))+s.range(-.026,.026));
  }
  geometry.computeVertexNormals();
  return geometry;
}

// Near cinders ride the updraft in world space. Distant spatter starts
// at the mouth in summit coordinates, follows a ballistic arc, then falls
// behind the crater rim. A single GPU batch runs both particle systems.
function cinders(s, uniforms) {
  const geometry = new T.BufferGeometry();
  const seeds = [];
  for (let i = 0; i < 470; i++) {
    seeds.push(s.rand(), s.rand(), i < 230 ? s.rand() : -s.rand());
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(seeds, 3));
  const points = new T.Points(geometry, new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float time, surge;
      varying float warmth;
      void main() {
        float seed = position.x*731.;
        float age = fract(time*(.19+position.y*.28)+seed);
        float fade = 1.-smoothstep(.37,1.,age);
        vec3 p;
        if (position.z < 0.) {
          vec2 q = vec2(.479,.536);
          q.x += (position.x-.5)*(.08+.34*age);
          q.y += 4.*age*(1.-age)*(.06+.21*position.z*position.z+.11*surge);
          vec2 ray = (q-vec2(.48,.365))/vec2(1.16,2.08) -
            vec2(cameraPosition.x*.014,.38/cameraPosition.z);
          p = vec3(cameraPosition.xy+ray*(cameraPosition.z+28.),-28.);
          warmth = fade*(.27+.68*surge);
          gl_PointSize = 2.+position.y*3.;
        } else {
          float x = position.x*22.-11.;
          float lift = age*(2.6+position.z*3.8);
          p = vec3(x+.21*sin(time*1.8+seed)+lift*.49,lift,-2.13-position.z*6.);
          warmth = fade*(.51+.49*sin(time*7.+seed))*(.74+.26*surge);
          gl_PointSize = clamp((26.+58.*position.y)/(cameraPosition.z-p.z),2.,11.);
        }
        gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: /* glsl */ `
      varying float warmth;
      void main() {
        vec2 q = gl_PointCoord-.5;
        float r = dot(q,q);
        float spark = exp(-38.*r);
        vec3 tint = vec3(1.,.12+.53*spark,.01+.18*spark);
        gl_FragColor=vec4(tint,warmth*(spark+.32*exp(-14.*r)));
        #include <colorspace_fragment>
      }`,
  }));
  points.name = 'Fountain spray and drifting embers';
  points.frustumCulled = false;
  points.renderOrder = 4;
  s.group.add(points);
}

// The nearer banks move faster than the cone during a camera pan. Keep
// a clear opening through their middle, including at the widest zoom.
function banks(s) {
  const geometry = new T.PlaneGeometry(50, 5, 280, 12).rotateX(-Math.PI/2);
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i);
    const slope = smoothstep(Math.abs(x), 3.9, 12.5);
    const spine = 1 - smoothstep(Math.abs(z), 0, 2.5);
    const rise = .4 + .24*Math.sin(x*1.71) + .23*Math.cos(x*3.55);
    const height = slope*(1.38+rise+.94*Math.cos(x*.59-2.1));
    const y = (s.range(.67,1.19)*height+.07+rise*.18)*spine;
    position.setXYZ(i, x+s.range(-.079,.079), y-.21, z-7+.95*Math.sin(x*.84));
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function volcano(s) {
  const summit = new T.TextureLoader().load(files.images['volcano.webp']);
  summit.colorSpace = T.SRGBColorSpace;
  const grain = cells(s);
  const uniforms = {
    time: {value: 0}, surge: {value: 0}, grain: {value: grain}, summit: {value: summit},
    daylight: {value: new T.Color(0xffffff)},
  };
  function surface(name, geometry, fragmentShader, map) {
    const material = new T.ShaderMaterial({ uniforms, vertexShader, fragmentShader });
    // Arena teardown disposes textures exposed as material.map.
    material.map = map;
    const mesh = new T.Mesh(geometry, material);
    mesh.name = name;
    s.group.add(mesh);
    return mesh;
  }
  const peak = surface('Puʻu ʻŌʻō', new T.PlaneGeometry(212,114), sky, summit);
  peak.position.z = -30;
  peak.renderOrder = 3;
  const flow = surface('Lava channel',
    new T.PlaneGeometry(52,30).rotateX(-Math.PI/2).translate(0,-.095,3), channel, grain);
  flow.material.transparent = true;
  surface('Basalt ledge', shelf(s), basalt);
  surface('Rift walls', banks(s), basalt);
  cinders(s, uniforms);
  s.ticks.push((t) => {
    uniforms.time.value = t;
    uniforms.surge.value = eruptionAt(t);
  });
  return ['#291b35', null];
}
