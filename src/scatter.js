// Harambe's burst is reversible. Keep the fighter and hitbox in combat,
// peeling grains off the live silhouette and drawing them back to it.
import * as T from 'three';
import { DustField, erosion, flake, grainGeometry, sampleGrains } from './dust.js';

const vortex = /* glsl */ `
  ${erosion}
  uniform float viewHeight, seconds;
  attribute vec3 pigment, seed;
  varying vec4 shade, spin;
  void main() {
    // The front crosses the sampled coat twice. A particle can only
    // travel while the corresponding patch of fur is clipped away.
    float open = dustTime.x-breakup(position);
    if (open<=0.) {
      gl_Position = vec4(-2.,0.,0.,1.);
      gl_PointSize = 1.;
      return;
    }

    float spread = 1.-exp(-open*5.2);
    float phase = seed.x*6.283 + seconds*4. + 3.*position.y;
    float roll = phase + spread*(3.2+seed.z*2.);
    float orbit = spread*(.09+.87*seed.y*seed.y);
    vec3 p = position;
    p.xz += vec2(cos(roll),sin(roll))*orbit + p.xz*spread*.46;
    p.y += spread*(.16+.85*seed.z+.29*sin(phase));
    vec4 view = modelViewMatrix*vec4(p,1.);
    gl_Position = projectionMatrix*view;

    // Cool sparks on the outward pulse turn gold as they knit together.
    float bright = smoothstep(.75,.99,seed.z);
    float halo = smoothstep(.94,.99,seed.z);
    float size = (.013+.032*seed.x+.027*bright)*(1.+halo*1.6);
    gl_PointSize = clamp(size*viewHeight*projectionMatrix[1][1]/(-2.*view.z),1.,42.);
    spin = vec4(sin(roll),cos(roll),bright,halo);
    vec3 blue = mix(vec3(.085,.24,.93),vec3(.41,.91,1.6),seed.y);
    vec3 gold = mix(vec3(.94,.28,.05),vec3(1.5,.95,.34),seed.y);
    vec3 glow = mix(blue,gold,smoothstep(.31,.55,seconds+.08*(seed.x-.5)));
    vec3 tint = mix(.38*pigment,glow,.48+.52*bright)+.42*halo;
    shade = vec4(tint,.78+.19*seed.z);
  }
`;

export class Scatter extends DustField {
  constructor(scene, rigs, quality, lights) {
    super(scene, rigs, quality, lights);
    this.side = -1;
    this.origin = { value: new T.Vector3() };
    this.seconds = { value: 0 };
    this.casters = new Set();
    this.maskClock = { value: new T.Vector2() };

    // World constructs this after the first lighting pass in Harambe
    // bouts only. Submit the expensive skinned variants now, before the
    // first impact. Restoring the hooks keeps regular draws unmodified.
    if (lights?.renderer?.compile && lights.camera) {
      try {
        for (const [i, rig] of rigs.entries()) {
          if (rigs[1-i]?.pet?.id !== 'harambe') continue;
          this.coat(rig.model);
          lights.renderer.compile(rig.model, lights.camera, scene);
        }
        if (!this.motion?.matches) {
          this.cloud();
          lights.renderer.compile(this.points, lights.camera, scene);
        }
      } finally {
        this.detach();
        this.casters.clear();
      }
    }
  }

  start(side) {
    this.reset();
    this.side = side;
    this.seconds.value = 0;
    this.pending = true;
  }

  // Max shares one overhead material across both fighters. Select its
  // threshold per draw so an overlapping opponent keeps a complete shadow.
  project(material) {
    if (!material || this.materials.has(material)) return;
    this.attach(material, true);
    const previous = material.onBeforeRender;
    this.materials.get(material).onBeforeRender = previous;
    material.onBeforeRender = (renderer, scene, camera, geometry, mesh, group) => {
      previous.call(material, renderer, scene, camera, geometry, mesh, group);
      const threshold = this.casters.has(mesh) ? this.clock.value.x : 0;
      if (threshold !== this.maskClock.value.x) {
        this.maskClock.value.x = threshold;
        material.uniformsNeedUpdate = true;
      }
    };
  }

  cloud() {
    const quality = this.lights?.quality ?? this.quality;
    const count = quality === 'low' ? 2200 : quality === 'medium' ? 4700 : 8600;
    if (!this.points) {
      const material = new T.ShaderMaterial({
        uniforms: { dustTime: this.clock, seconds: this.seconds, viewHeight: this.height },
        vertexShader: vortex, fragmentShader: flake,
        transparent: true, depthWrite: false, toneMapped: false,
      });
      this.points = new T.Points(grainGeometry(count), material);
      this.points.name = 'Scatter';
      this.points.visible = false;
      this.points.frustumCulled = false;
      this.points.renderOrder = 8;
      this.scene.add(this.points);
    } else if (this.points.geometry.attributes.position.count !== count) {
      this.points.geometry.dispose();
      this.points.geometry = grainGeometry(count);
    }
  }

  update(dt, players, postRound = 0) {
    if (this.side < 0) return;
    const p = players[this.side];
    // Combat hitstop freezes hitAgo. A new hit rewinds it. Using that
    // clock instead of accumulating render dt also keeps pauses exact.
    // A KO stops the combat clock. Only then add the round-outro time.
    const age = (p?.hitAgo ?? 0) + postRound;
    if (!p?.stun || age < this.seconds.value || age >= .74) {
      this.reset();
      return;
    }
    const t = this.seconds.value = age;
    const rig = this.rigs[this.side];
    this.origin.value.setFromMatrixPosition(rig.model.matrixWorld);
    if (this.pending) {
      this.coat(rig.model);
      if (!this.motion?.matches) {
        this.cloud();
        sampleGrains(this.points.geometry, [rig], this.origin.value);
        this.points.visible = true;
      }
      this.pending = false;
    }
    this.project(this.lights?.mask?.project);
    // Leave the last 40 ms of stun fully visible before control returns.
    const phase = Math.min(1, t/.32, (.74-t)/.32);
    // Without a moving cloud to follow, retain part of the silhouette
    // so the player can still track their landing point.
    const reduced = this.motion?.matches;
    const level = .18+(reduced ? .29 : .55)*phase;
    this.clock.value.set(level, reduced ? 0 : 1);
    this.lights?.shadows?.[this.side]?.scale.setScalar(1-T.MathUtils.smoothstep(level,.31,.58));
    if (this.points?.visible) {
      this.points.visible = !reduced;
      this.points.position.copy(this.origin.value);
      this.height.value = this.lights?.renderer?.domElement?.height || 720;
    }
  }

  reset() {
    if (this.side < 0) return;
    this.detach();
    this.casters.clear();
    if (this.points) this.points.visible = false;
    this.lights?.shadows?.[this.side]?.scale.setScalar(1);
    this.side = -1;
    this.pending = false;
  }

  dispose() {
    this.reset();
    super.dispose();
  }
}
