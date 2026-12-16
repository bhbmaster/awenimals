// One arena clock controls rain, gusts, the passing front and the sound cues.
// Never advance the combat RNG or integrate particles on the CPU.
import * as T from 'three';
import { eruptionAt } from './volcano.js';

const { sin } = Math;
const step = T.MathUtils.smoothstep;
const pulse = (x, a, b, c, d) => step(x, a, b) * (1 - step(x, c, d));
// Seconds between fronts, intensity and precipitation. A dry outdoor stage
// gets blowing sand instead of rain. Couch Kingdom has no outdoor climate.
const climates = [
  [42, .77, .86],  // neon roofs
  [55, .43, .39],  // shrine
  null,            // inside the house
  [48, .95, .89],  // coast
  [47, 1, 1],      // Wasatch foothills
  [56, .76, .81],  // bay
  [40, .84, 0],    // dunes
  [53, .65, .83],  // forest
  [47, .54, .68],  // volcanic vent
];

// Draw once at match start, independently of CPU decisions and food drops.
// A pinned link always uses the same timing for screenshots and replays.
function weatherRandom() {
  return globalThis.crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
}

export function rollWeather(stage, request, random = weatherRandom) {
  const climate = climates[stage];
  const period = climate?.[0] ?? 1;
  const pinned = ['clear', 'rain', 'storm'].includes(request);
  let kind = climate ? request : 'clear';
  if (climate && !pinned) {
    const roll = random();
    kind = roll < (stage === 4 ? .4 : .3) ? 'clear' : roll < .65 ? 'rain' : 'storm';
  }
  if (kind === 'clear') return { kind, delay: 0, scale: 0, period };
  const scale = kind === 'rain' ? .52 : 1;
  return pinned ? { kind, delay: 0, scale, period } : {
    kind, delay: random() * 5 - 1, scale: scale * (.8 + .2 * random()),
    period: period + random() * 8 - 4,
  };
}

// Sampling a clock is deterministic. Real matches supply their saved roll.
const storms = climates.map((_, stage) => rollWeather(stage, 'storm'));
export function weatherAt(stage, t, reduced = false, out = {}, forecast = storms[stage]) {
  const climate = climates[stage];
  if (!climate || forecast.kind === 'clear') {
    out.phase = out.cycle = out.storm = out.wind = out.rain = 0;
    out.flash = out.thunder = out.dust = out.tornado = 0;
    out.eruption = stage === 8 ? eruptionAt(t) : 0;
    return out;
  }
  const { period, delay, scale, kind } = forecast;
  const strength = climate[1] * scale;
  const rainfall = climate[2] * scale;
  const elapsed = Math.max(0, t - delay);
  const phase = elapsed % period;
  const shower = pulse(phase, 3.1, 8, 20, 27);
  const wind = .12 + .1 * sin(1.55 * t) + .06 * sin(.51 * t);
  const gust = pulse(phase, 1, 4, 21, 29) * (.5 + .5 * sin(1.67 * t + sin(.937 * t))) ** 2;
  // Give each discharge a single soft peak, then delay the thunder. No strobes.
  const since = phase - (phase < 12 ? 6.8 : 17.9);
  const active = rainfall > 0 && kind === 'storm' && !reduced;
  out.cycle = Math.floor(elapsed / period);
  out.phase = phase;
  out.storm = strength * pulse(phase, .65, 6.4, 20, 29.8) * (reduced ? .32 : 1);
  out.rain = reduced ? 0 : rainfall * shower;
  out.wind = reduced ? 0 : T.MathUtils.clamp(scale * wind + strength * (.18 * shower + .66 * gust), 0, 1);
  out.flash = active ? pulse(since, 0, .105, .17, .69) : 0;
  out.thunder = active ? pulse(since, 1.1, 1.21, 1.35, 2.9) : 0;
  out.dust = stage === 6 ? out.storm : 0;
  out.tornado = kind === 'storm' && !reduced && (stage === 4 || stage === 6)
    ? pulse(phase, 6.8, 10.4, 17.8, 21.9) : 0;
  out.eruption = stage === 8 ? eruptionAt(t) : 0;
  return out;
}

// Seeded noise in red, a branching discharge in green. Bake both once, so a
// storm needs no network assets, animated canvases or full-screen ray march.
function atmosphereMap() {
  const n = 256, data = new Uint8Array(n * n * 4);
  let seed = 48291;
  const rand = () => ((seed = Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < data.length; i += 4) data[i] = rand() * 256;
  function line(x, y, X, Y, power, depth) {
    if (depth) {
      const u = (x + X) * .5 + (Y - y) * (rand() - .5) * .55;
      const v = (y + Y) * .5 + (X - x) * (rand() - .5) * .21;
      line(x, y, u, v, power, depth - 1);
      line(u, v, X, Y, power, depth - 1);
      if (depth > 3 && power > .32 && rand() < .46) {
        const dx = (rand() < .5 ? 1 : -1) * (9 + rand() * 38);
        line(u, v, u + dx, v - 14 - rand() * 41, power * .53, 5);
      }
      return;
    }
    const steps = Math.ceil(Math.hypot(X - x, Y - y) * 1.8);
    for (let i = 0; i < steps; i++) {
      const a = x + (X - x) * i / steps;
      const b = y + (Y - y) * i / steps;
      for (let j = -6; j <= 6; j++) for (let k = -6; k <= 6; k++) {
        const u = Math.round(a) + j, v = Math.round(b) + k;
        if (u < 0 || v < 0 || u >= n || v >= n) continue;
        const d = (u - a) ** 2 + (v - b) ** 2;
        const value = (.94 * Math.exp(-d * 1.1) + .11 * Math.exp(-d * .12)) * power;
        const offset = (v * n + u) * 4 + 1;
        data[offset] = Math.max(data[offset], Math.min(255, value * 255));
      }
    }
  }
  line(113, 255, 135, 5, 1, 8);
  const map = new T.DataTexture(data, n, n);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

// A long-lens backdrop behind the moving stage geometry. Project the funnel
// onto the same far bank as spring.js, even during a jump or camera retreat.
function front(stage, uniforms) {
  const mat = new T.ShaderMaterial({
    defines: { SPRING: +(stage === 4), DESERT: +(stage === 6) },
    uniforms: { ...uniforms, field: { value: atmosphereMap() } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 ray;
      void main(){
        vec3 p=(modelMatrix*vec4(position,1.)).xyz;
        ray=(p.xy-cameraPosition.xy)/(cameraPosition.z-p.z);
        #if SPRING
          float d=cameraPosition.z+24.;
          float bankY=1.48-1.53*d/(cameraPosition.z+1.47);
          float zoom=max(1.,d/31.);
          ray=(ray*d+vec2(.52*cameraPosition.x, cameraPosition.y-bankY))/(31.*zoom);
          ray.y-=.181;
        #elif DESERT
          ray+=vec2(.006*cameraPosition.x,cameraPosition.y/(cameraPosition.z+6.)-.075);
        #endif
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      uniform sampler2D field;
      uniform float weatherTime, storm, flash, funnel;
      varying vec2 ray;
      float cloud(vec2 p) {
        return .52*texture2D(field,p).r+.31*texture2D(field,2.38*p).r+
               .17*texture2D(field,6.1*p).r;
      }
      void main(){
        float t=weatherTime;
        vec2 p=ray;
        float banks=cloud(vec2(.085,.176)*p-vec2(.0017*t,0.));
        float sky=smoothstep(.013,.168,p.y+.067*(banks-.5));
        vec3 col=mix(vec3(.027,.044,.082),vec3(.21,.26,.36),banks*banks);
        float alpha=storm*(.08+.62*sky);
        #if DESERT
          col=mix(vec3(.37,.13,.042),vec3(.97,.63,.29),banks);
          alpha=storm*(.27+.13*banks)*(1.-smoothstep(.018,.27,p.y));
        #endif
        #if SPRING || DESERT
          // Wind shear draws the crown out ahead of the foot. A narrow core
          // carries fast rotating bands, a slower skirt kicks up loose debris.
          float y=clamp(p.y/.165,0.,1.);
          float x=p.x-(-.225+.019*(t-7.))-.033*y-.008*sin(5.*y+t*.85);
          #if DESERT
            x+=.086;
          #endif
          if(funnel>0. && abs(x)<.175 && p.y>-.032 && p.y<.21){
            float width=.009+.018*y+.047*y*y*y;
            float side=x/width;
            float scud=cloud(vec2(.018*side-.024*t,p.y*.6-.051*t+.008*side));
            float haze=cloud(vec2(.36*x-.017*t,.64*p.y-.029*t));
            float edge=abs(side)+.63*(scud-.5);
            float body=(1.-smoothstep(.48,1.28,edge))*smoothstep(-.01,.015,p.y)
                       *(1.-smoothstep(.13,.204,p.y));
            float skirt=length(vec2(x*19.,(p.y-.007)*45.));
            float spray=(1.-smoothstep(.19,1.05,skirt+.63*(haze-.5)));
            float density=funnel*max(body,.73*spray);
            float shine=clamp(.44+.71*(scud-.5)-side*.23,0.,1.);
            vec3 plume=mix(vec3(.017,.025,.048),vec3(.19,.22,.27),shine);
            #if DESERT
              plume=mix(vec3(.38,.135,.044),vec3(1.,.73,.39),shine);
            #endif
            col=mix(col,plume,density);
            alpha=mix(alpha,.94,density);
          }
        #endif
        #if !DESERT
          if(flash>0.){
            float mirror=t<12.?1.:-1.;
            vec2 uv=vec2((mirror*p.x-.197)/.235+.5,p.y/.235);
            float halo=exp(-dot(uv-.5,uv-.5)*5.);
            float bolt=texture2D(field,clamp(uv,.001,.999)).g*
                       smoothstep(0.,.09,uv.y)*(1.-smoothstep(.86,1.,uv.y));
            float light=flash*(.26*halo+bolt);
            col+=vec3(.54,.69,1.)*light;
            alpha=max(alpha,min(1.,light));
          }
        #endif
        gl_FragColor=vec4(col,alpha);
        #include <colorspace_fragment>
      }`,
  });
  const layer = new T.Mesh(new T.PlaneGeometry(154, 80), mat);
  layer.position.z = stage === 0 ? -16 : -22;
  layer.renderOrder = -8;
  layer.name = 'Passing front';
  return layer;
}

// One instanced quad batch. Each drop follows a slanted path to its own
// landing point, then becomes a small ring before the next drop enters.
function rain(uniforms) {
  const g = new T.InstancedBufferGeometry();
  g.copy(new T.PlaneGeometry(1, 1));
  const count = 1632;
  let seed = 192857;
  const samples = Float32Array.from({ length: count * 4 }, () =>
    ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  g.setAttribute('drop', new T.InstancedBufferAttribute(samples, 4));
  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float elapsed, rainfall, crosswind, travel;
      uniform int seedCount;
      attribute vec4 drop;
      varying vec3 shape;
      varying float opacity;
      void main(){
        vec3 foot=vec3(drop.x*21.-10.5,.014,drop.y*8.-6.8);
        float phase=fract(elapsed*(.83+.59*drop.z)+drop.w);
        float fall=phase/.865;
        float strength=rainfall*(.075+.235*drop.z);
        vec3 p;
        if(gl_InstanceID<seedCount) {
          // Small airborne seed heads trace the near-bank current. Their
          // drift accelerates ahead of the shower, then disappears in rain.
          float a=elapsed*(2.+drop.w)+32.*drop.x;
          float x=mod(drop.x*21.+travel*(.82+.61*drop.z),21.)-10.5;
          float h=.33+1.3*drop.z+.14*sin(a)+.15*crosswind;
          vec2 axis=vec2(cos(a),sin(a))*(.028+.045*drop.w);
          p=vec3(x,h,-2.2+2.45*drop.y);
          p.xy+=axis*position.x+vec2(-axis.y,axis.x)*position.y*.42;
          opacity=(.49+.26*sin(a*1.5))*(1.-rainfall);
          shape=vec3(uv,2.);
        } else if(fall<1.) {
          float len=.094+.165*drop.z;
          float height=(1.-fall)*7.4+(position.y+.5)*len;
          float slant=.085+.32*crosswind;
          p=foot+vec3(position.x*.022-height*slant,height,0.);
          opacity=strength;
          shape=vec3(uv,0.);
        } else {
          float age=(phase-.865)/.135;
          float d=.043+.11*age;
          p=foot+vec3(position.x*d,0.,-position.y*d);
          opacity=strength*(1.-age)*step(-1.23,foot.z);
          shape=vec3(uv,1.);
        }
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec3 shape;
      varying float opacity;
      void main(){
        vec2 q=clamp(shape.xy*2.-1.,-1.,1.);
        float trail=(1.-q.x*q.x)*(1.-q.y*q.y);
        float crown=1.-smoothstep(.05,.34,abs(length(q)-.68));
        vec3 color=shape.z>1.5 ? vec3(1.,.84,.47) : vec3(.69,.835,1.);
        gl_FragColor=vec4(color,opacity*(abs(shape.z-1.)<.5 ? crown : trail));
        #include <colorspace_fragment>
      }`,
  });
  const layer = new T.Mesh(g, mat);
  layer.name = 'Windblown rain';
  layer.frustumCulled = false;
  layer.renderOrder = 7;
  return layer;
}

// Use the original material lighting, shadows and painted tones. Grass blades
// keep their author-defined root weights, so even a gust never moves the soil.
function bindScenery(group, uniforms) {
  const materials = new Set();
  const restore = [];
  group.traverse((o) => {
    const m = o.material;
    if (!m || m.transparent || materials.has(m)) return;
    materials.add(m);
    if (m.color) {
      const start = m.color.clone();
      restore.push(() => m.color.copy(start).multiply(uniforms.daylight.value));
    } else if (m.isShaderMaterial) {
      m.uniforms.daylight = uniforms.daylight;
      // Volcano shades the rock before adding lava, which emits its own light.
      if (m.fragmentShader.includes('uniform vec3 daylight;')) return;
      m.fragmentShader = 'uniform vec3 daylight;\n' + m.fragmentShader.replace(
        '#include <colorspace_fragment>',
        'gl_FragColor.rgb*=daylight;\n#include <colorspace_fragment>',
      );
      const attr = o.geometry.getAttribute('bend') ? 'bend' : o.geometry.getAttribute('wind') ? 'wind' : null;
      if (attr) {
        m.uniforms.crosswind = uniforms.crosswind;
        m.vertexShader = 'uniform float crosswind;\n' + m.vertexShader.replace(
          'vec3 p=position;',
          `vec3 p=position;
           p.x+=${attr}*.38*crosswind;
           p.y-=${attr}*.092*crosswind*crosswind;`,
        );
      }
    }
  });
  return restore;
}

export class Weather {
  constructor(group, stage, lights, quality = 'max', requested = null) {
    this.stage = stage;
    this.forecast = rollWeather(stage, requested);
    this.state = {};
    this.motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
    const u = this.uniforms = {
      elapsed: { value: 0 }, weatherTime: { value: 0 },
      travel: { value: 0 }, seedCount: { value: 0 },
      crosswind: { value: 0 }, rainfall: { value: 0 },
      storm: { value: 0 }, flash: { value: 0 }, funnel: { value: 0 },
      daylight: { value: new T.Color() },
    };
    this.sun = lights.uniforms.petSun.value;
    this.sky = lights.uniforms.petSky.value;
    this.baseSun = this.sun.clone();
    this.baseSky = this.sky.clone();
    // Clear battles keep the original scenery and need no extra GPU layers.
    this.repaint = [];
    if (this.forecast.kind !== 'clear') {
      this.repaint = bindScenery(group, u);
      group.add(this.front = front(stage, u));
      if (climates[stage][2]) group.add(this.rain = rain(u));
    }
    this.setQuality(quality);
    this.update(0);
  }

  setQuality(quality) {
    this.dropCount = quality === 'low' ? 380 : quality === 'medium' ? 880 : 1632;
    this.seedCount = this.stage === 4 ? Math.ceil(this.dropCount / 23) : 0;
  }

  update(t) {
    const { stage, uniforms: u } = this;
    const w = weatherAt(stage, t, this.motion?.matches, this.state, this.forecast);
    u.weatherTime.value = w.phase;
    u.elapsed.value = t;
    u.crosswind.value = w.wind;
    u.flash.value = w.flash;
    u.storm.value = w.storm;
    u.funnel.value = w.tornado;
    u.rainfall.value = w.rain;
    if (this.rain) {
      const seeds = this.motion?.matches ? 0 : this.seedCount;
      u.seedCount.value = seeds;
      // Carry the displacement through the wrap at the end of a front.
      u.travel.value = .53 * t + 11 * (w.cycle + step(w.phase, 1, 23));
      this.rain.geometry.instanceCount = w.rain > .005 ? this.dropCount : seeds;
      this.rain.visible = this.rain.geometry.instanceCount > 0;
    }
    if (this.front) this.front.visible = w.storm > .005;

    // Lighting uses linear color. The key dims more than the diffuse sky
    // during showers. Always derive values from the unmodified arena rig.
    const cool = w.storm - w.dust;
    const warm = w.eruption;
    u.daylight.value.setRGB(
      1 - .61 * cool - .11 * w.dust + .12 * w.flash,
      1 - .48 * cool - .26 * w.dust + .16 * w.flash,
      1 - .25 * cool - .39 * w.dust + .23 * w.flash,
    );
    for (const paint of this.repaint) paint();
    this.sun.copy(this.baseSun).multiply(u.daylight.value);
    this.sun.r += .47 * warm;
    this.sun.g += .12 * warm;
    this.sky.copy(this.baseSky);
    this.sky.x += .21 * warm - .16 * cool + .08 * w.flash;
    this.sky.y += .05 * warm - .09 * cool + .11 * w.flash;
    this.sky.z += .055 * cool - .22 * w.dust + .19 * w.flash;
  }

  dispose() {
    this.sun.copy(this.baseSun);
    this.sky.copy(this.baseSky);
    this.front?.material.uniforms.field.value.dispose();
    for (const mesh of [this.front, this.rain]) {
      if (!mesh) continue;
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.repaint.length = 0;
  }
}
