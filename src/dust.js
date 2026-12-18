// A gust lifts the two pets into flecks of gold. Use exactly the same 3D
// field to clip the live coat, clip its shadow and launch grains of dust.
import * as T from 'three';

export const erosion = /* glsl */ `
  uniform vec2 dustTime;
  float breakup(vec3 p) {
    // Tilt the noise cells away from the camera axes. This avoids a
    // visible square lattice when the edge passes across the forehead.
    vec3 grid = p + .47*p.yzx - .33*p.zxy;
    vec3 cell = fract(floor(grid*34.)*vec3(.1031,.1030,.0973));
    cell += dot(cell,cell.yzx+19.19);
    float grain = fract((cell.x+cell.y)*cell.z)-.5;
    // Start at the outer flanks and follow the curls of wind up the coat.
    // A slight left/right bias keeps the two waves from being mirror images.
    float front = .492 - .113*abs(p.x) + .054*p.y + .019*p.x;
    float ripple = .029*sin(7.*p.x + 10.*p.y + 5.*p.z)
                 + .018*cos(16.*p.z - 17.*p.x + 6.*p.y);
    return clamp(front+ripple+.147*grain,.212,.673);
  }
`;

function erode(shader, clock, shadow, origin) {
  shader.uniforms.dustTime = clock;
  const varying = 'varying vec3 dustSite;\n';
  // Body vertices have already been skinned here. The overhead shadow
  // camera instead needs the position *before* projection onto the ground.
  shader.vertexShader = varying + (shadow
    ? shader.vertexShader.replace('altitude = max', 'dustSite = world.xyz; altitude = max')
    : shader.vertexShader.replace('#include <project_vertex>', `
        dustSite = (modelMatrix*vec4(transformed,1.)).xyz;
        #include <project_vertex>`));
  // A combat scatter must travel with its target during knockback. The
  // full-scene transition keeps its wave fixed in arena coordinates.
  if (origin) {
    shader.uniforms.dustOrigin = origin;
    shader.fragmentShader = 'uniform vec3 dustOrigin;\n' + shader.fragmentShader;
  }
  const site = origin ? 'dustSite-dustOrigin' : 'dustSite';
  // Injected code shares main() with the coat shader, whose rim is RGB.
  // Scope this scalar fade locally for both the full exit and combat dust.
  const cut = `float remaining = breakup(${site})-dustTime.x; if (remaining < 0.) discard;`;
  shader.fragmentShader = varying + erosion + (shadow
    ? shader.fragmentShader.replace('void main() {', 'void main() {' + cut)
    : shader.fragmentShader.replace('#include <opaque_fragment>', `
        {
          ${cut}
          float dustRim = 1.-smoothstep(.0,.045,remaining);
          outgoingLight += dustTime.y*dustRim*${origin ? 'vec3(.12,.76,1.6)' : 'vec3(1.36,.48,.078)'};
        }
        #include <opaque_fragment>`));
}

const drift = /* glsl */ `
  ${erosion}
  uniform float viewHeight;
  attribute vec3 pigment, seed;
  varying vec4 shade;
  varying vec4 spin;
  void main() {
    float age = (dustTime.x-breakup(position))*4.4;
    if (age<0. || age>2.3) {
      gl_Position = vec4(-2.,0.,0.,1.);
      gl_PointSize = 1.;
      return;
    }
    float phase = 6.283*seed.x;
    float gust = .5+.5*sin(4.3*position.x+3.7*position.y-2.*position.z);
    float eddy = .85+2.6*position.y-3.7*position.x+age*4.65;
    // Grains accelerate into the breeze, then curl around an eddy whose
    // phase is shared by nearby points. Coarser flakes roll more slowly.
    float wind = age*(.3 + 1.2*age)/(1.+.38*age);
    float cloud = age*(.21+.29*seed.x);
    vec3 p = position;
    p.x += wind*(1.12+1.32*seed.z)+cloud*(cos(eddy)+.67*sin(phase));
    p.y += age*(.58+1.02*seed.y+.34*gust)+cloud*(sin(eddy)+.47*cos(phase));
    p.z += age*(seed.x-.38)*1.39 + cloud*cos(eddy*.71+seed.y);
    vec4 view = viewMatrix*vec4(p,1.);
    gl_Position = projectionMatrix*view;
    float bright = smoothstep(.82,1.,seed.y);
    float halo = smoothstep(.95,.99,seed.y);
    float radius = (.008+.033*seed.x*seed.x+.024*bright)*(1.+2.3*halo);
    float size = radius*viewHeight*projectionMatrix[1][1]/(-2.*view.z);
    gl_PointSize = clamp(size,1.5,42.);
    float angle = phase + age*(4.+8.*seed.z);
    spin = vec4(cos(angle),sin(angle),bright,halo);
    vec3 gold = mix(vec3(.56,.18,.03),vec3(1.3,.85,.32),seed.z);
    vec3 ash = mix(pigment*.62,vec3(.085,.047,.028),.58);
    float ember = max(bright,(1.-smoothstep(.0,.48,age))*.83);
    vec3 tint = mix(ash,gold,ember) + bright*.33*vec3(1.,.84,.49);
    float fade = (1.-smoothstep(.76,1.64+.63*seed.z,age))*(1.-smoothstep(.84,.985,dustTime.x));
    shade = vec4(tint,fade*(.63+.34*seed.z));
  }
`;

export const flake = /* glsl */ `
  varying vec4 shade;
  varying vec4 spin;
  void main() {
    vec2 q = gl_PointCoord*2.-1.;
    vec2 f = mat2(spin.x,-spin.y,spin.y,spin.x)*q;
    float radius = dot(q,q);
    float shape = 1.-smoothstep(.43,.89,abs(f.x)+abs(f.y)*1.32);
    float spark = exp(-5.*radius);
    // A few large grains catch the sun as they roll. Render the halo
    // inside the same sprite to avoid a full-screen bloom pass.
    float glint = exp(-24.*radius) + .16*spark;
    glint += .37*exp(-43.*abs(f.x*f.y) - 4.*radius);
    float alpha = mix(mix(shape, spark + .65*shape,spin.z),glint,spin.w)*shade.a;
    gl_FragColor = vec4(shade.rgb,alpha);
    #include <colorspace_fragment>
  }
`;

// Allocate one cloud per effect. A flurry of consecutive combat hits
// rewrites the same GPU buffers instead of creating new geometries.
export function grainGeometry(count) {
  const geometry = new T.BufferGeometry();
  for (const key of ['position','pigment','seed'])
    geometry.setAttribute(key, new T.BufferAttribute(new Float32Array(3*count),3));
  return geometry;
}

// getVertexPosition applies Blender bone weights and live morph targets.
// A coat already covers the same surface as its guard hairs, so sampling
// the latter again would bias the cloud toward the hairiest pets.
export function sampleGrains(geometry, rigs, origin) {
  const { position, pigment, seed } = geometry.attributes;
  const count = position.count/rigs.length;
  const sites = position.array, colors = pigment.array, seeds = seed.array;
  let state = 197141;
  const random = () => (state = (Math.imul(1664525,state)+1013904223)>>>0) / 4294967296;
  const site = new T.Vector3();
  let used = 0;
  for (const { model } of rigs) {
    const parts = [];
    let total = 0;
    model.traverseVisible(mesh => {
      if (!mesh.isMesh || mesh.material?.name === 'wisp' || mesh.geometry.userData.coatCounts) return;
      parts.push(mesh);
      total += mesh.geometry.attributes.position.count;
    });
    if (!total) continue;
    let first = 0, index = 0;
    for (let n = 0; n < count; n++) {
      // Stratification covers the paws as well as the much denser head.
      const at = Math.floor((n+random())*total/count);
      while (first+parts[index].geometry.attributes.position.count <= at)
        first += parts[index++].geometry.attributes.position.count;
      const mesh = parts[index];
      const color = mesh.geometry.attributes.color;
      mesh.getVertexPosition(at-first,site).applyMatrix4(mesh.matrixWorld);
      if (origin) site.sub(origin);
      site.toArray(sites, used);
      for (let j = 0; j < 3; j++) {
        colors[used] = color?.getComponent(at-first,j) ?? .55;
        seeds[used++] = random();
      }
    }
  }
  position.needsUpdate = pigment.needsUpdate = seed.needsUpdate = true;
  geometry.setDrawRange(0, used/3);
}

function grains(rigs, quality, clock, height) {
  const count = quality === 'low' ? 3400 : quality === 'medium' ? 7600 : 13200;
  const geometry = grainGeometry(count*rigs.length);
  sampleGrains(geometry, rigs);
  const material = new T.ShaderMaterial({
    uniforms: { dustTime: clock, viewHeight: height },
    vertexShader: drift, fragmentShader: flake,
    transparent: true, depthWrite: false, toneMapped: false,
  });
  const points = new T.Points(geometry,material);
  points.name = 'Drifting gold dust';
  points.frustumCulled = false;
  points.renderOrder = 8;
  return points;
}

export class DustField {
  constructor(scene, rigs, quality = 'max', lights) {
    this.scene = scene;
    this.rigs = rigs;
    this.quality = quality;
    this.lights = lights;
    this.motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
    this.clock = { value: new T.Vector2() };
    this.height = { value: 720 };
    this.materials = new Map();
  }

  coat(model) {
    model.traverse(mesh => {
      if (!mesh.isMesh) return;
      this.casters?.add(mesh);
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material])
        this.attach(m, false);
    });
  }

  attach(material, shadow) {
    if (!material || this.materials.has(material)) return;
    const { onBeforeCompile, customProgramCacheKey } = material;
    const key = material.customProgramCacheKey();
    this.materials.set(material, { onBeforeCompile, customProgramCacheKey });
    const clock = shadow && this.maskClock ? this.maskClock : this.clock;
    material.customProgramCacheKey = () => key+(this.origin ? '-scatter' : '-drifting-dust');
    material.onBeforeCompile = (shader, renderer) => {
      onBeforeCompile.call(material, shader, renderer);
      erode(shader, clock, shadow, this.origin);
    };
    material.needsUpdate = true;
  }

  detach() {
    for (const [material, restore] of this.materials) {
      Object.assign(material, restore);
      material.needsUpdate = true;
    }
    this.materials.clear();
  }

  dispose() {
    this.points?.removeFromParent();
    this.points?.geometry.dispose();
    this.points?.material.dispose();
  }
}

export class Dust extends DustField {
  constructor(scene, rigs, quality, lights) {
    super(scene, rigs, quality, lights);
    for (const { model } of rigs) this.coat(model);
  }

  update(u) {
    const reduced = this.motion?.matches;
    this.clock.value.set(u, reduced ? 0 : 1);
    // A quality change while paused can replace the projection material.
    // The contact patches retain their current scale through the switch.
    this.attach(this.lights?.mask?.project, true);
    for (const shadow of this.lights?.shadows ?? [])
      shadow.scale.setScalar(1 - T.MathUtils.smoothstep(u,.22,.48));
    if (!reduced && !this.points && u >= .2 && u < .68) {
      this.points = grains(this.rigs, this.quality, this.clock, this.height);
      this.scene.add(this.points);
    }
    if (this.points) {
      this.points.visible = !reduced && u < .985;
      this.height.value = this.lights?.renderer?.domElement?.height || 720;
    }
  }

  dispose() {
    this.detach();
    for (const shadow of this.lights?.shadows ?? []) shadow.scale.setScalar(1);
    super.dispose();
  }
}
