import * as T from 'three';
import { stages } from './arenas.js';
import { Cinema } from './cinema.js';

// Draw only the arena through an inexpensive lens pass. Its depth buffer controls
// the blur radius. The playing strip, feet and foreground effects remain sharp.
const stageNames = new Set(stages.map((s) => s.name));
const vertexShader = `
  varying vec2 screenUV;
  void main() {
    screenUV = uv;
    gl_Position = vec4(position.xy,0.,1.);
  }`;

const fragmentShader = `
  uniform sampler2D plate;
  uniform highp sampler2D distanceMap;
  uniform mat4 fromClip;
  uniform vec2 aperture;
  varying vec2 screenUV;

  void main(){
    vec2 uv=screenUV;
    float depth=texture2D(distanceMap,uv).r;
    vec4 p=fromClip*vec4(uv*2.-1.,depth*2.-1.,1.);
    // Focus on the fighting lane at z=0. The thin-lens circle of confusion
    // scales with distance from that plane divided by distance from the lens.
    // Keep a sharp strip for the paws, then let nearer grass fall out of
    // focus faster than the bank behind them as the camera moves in.
    float behind=-p.z/max(.00001,p.w);
    float fromLens=max(.1,cameraPosition.z+behind);
    float radius=min(1.,1.32*max(0.,abs(behind)-.68)/fromLens);
    vec3 image=texture2D(plate,uv).rgb;
    if(radius>.028){
      // Vogel disk with a small bias toward bright points of light.
      vec2 direction=vec2(.813,.582);
      mat2 turn=mat2(-.737369,.67549,-.67549,-.737369);
      vec3 sum=image;
      float weight=1.;
      for(int i=0;i<LENS_TAPS;i++){
        vec2 q=uv+aperture*direction*radius*sqrt((float(i)+.61)/float(LENS_TAPS));
        vec3 tap=texture2D(plate,q).rgb;
        float accent=1.+.69*max(max(tap.r,tap.g),tap.b);
        sum+=tap*accent;
        weight+=accent;
        direction=turn*direction;
      }
      image=sum/weight;
    }
    // Slightly reduce chroma and bright contrast on the distant plate only.
    // Work in linear light before the sRGB conversion, keeping black levels.
    float farField=smoothstep(1.5,12.,behind);
    float luma=dot(image,vec3(.2126,.7152,.0722));
    image=mix(image,vec3(luma),.085*farField);
    image*=1.-.09*farField*luma;
    gl_FragColor=vec4(image,1.);
    #include <colorspace_fragment>
  }`;

export class Focus {
  constructor(renderer, scene, camera, quality = 'max', rayTracing = false) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.size = new T.Vector2();
    this.hidden = [];
    this.hide = (o) => {
      if (o.isMesh || o.isLine || o.isPoints || o.isSprite) this.hidden.push(o);
    };
    this.setQuality(quality, rayTracing);
  }

  setRayTracing(enabled) {
    this.setQuality(this.quality, !!enabled);
  }

  setQuality(quality, rayTracing = this.rayTracing) {
    if (quality !== 'low' && quality !== 'medium') quality = 'max';
    if (quality === this.quality && rayTracing === this.rayTracing) return;
    this.dispose();
    this.quality = quality;
    this.rayTracing = rayTracing;
    // Low keeps its single direct draw unless the player requests tracing.
    if (quality !== 'low' || rayTracing) this.cinema = new Cinema(quality, rayTracing);
    if (quality === 'low') return;
    this.target = new T.WebGLRenderTarget(1, 1, {
      depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
      colorSpace: T.SRGBColorSpace,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
    });
    this.uniforms = {
      plate: { value: this.target.texture },
      distanceMap: { value: this.target.depthTexture },
      fromClip: { value: new T.Matrix4() },
      aperture: { value: new T.Vector2() },
    };
    this.blit = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        defines: { LENS_TAPS: quality === 'medium' ? 5 : 12 },
        uniforms: this.uniforms,
        vertexShader,
        fragmentShader,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        blending: T.NoBlending,
      }),
    );
    this.blit.frustumCulled = false;
    this.blit.layers.enableAll();
  }

  render(amount = 1, output = null) {
    const { cinema, renderer, camera } = this;
    if (!cinema || renderer.getRenderTarget()) return this.draw(amount, output);
    renderer.getDrawingBufferSize(this.size);
    if (this.size.x <= 0 || this.size.y <= 0) return;
    cinema.resize(this.size.x, this.size.y);
    // The arena and fighters have independent depth buffers when the lens
    // is active. Never read last frame's arena during a sharp camera cut.
    const backgroundDepth = this.draw(amount, cinema.frame);
    cinema.present(renderer, camera, backgroundDepth, output);
  }

  draw(amount, output) {
    const { renderer, scene, camera, target, hidden, uniforms } = this;
    const arena = target && scene.children.find((o) => stageNames.has(o.name));
    if (!arena?.visible || amount <= 0 || renderer.getRenderTarget()) {
      const previous = renderer.getRenderTarget();
      if (output) renderer.setRenderTarget(output);
      try {
        renderer.render(scene, camera);
      } finally {
        if (output) renderer.setRenderTarget(previous);
      }
      return;
    }

    renderer.getDrawingBufferSize(this.size);
    const { x: w, y: h } = this.size;
    if (w <= 0 || h <= 0) return;
    // Maximize GPU time spent drawing the pets instead of far scenery.
    const scale = this.quality === 'medium'
      ? Math.min(0.68, 960 / w, 540 / h)
      : Math.min(0.86, 1360 / w, 840 / h);
    target.setSize(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
    // Cap the radius in source texels to prevent discrete tap patterns at
    // large display sizes or during the end-of-match camera push.
    const cap = this.quality === 'medium' ? 2.2 : 4.4;
    const radius = Math.min(0.011 * Math.min(amount, 1), cap / target.height);
    uniforms.aperture.value.set((radius * h) / w, radius);
    const bg = scene.background,
      auto = renderer.autoClear;
    try {
      // Traverse only visible foreground drawables, retaining all scene lights
      // and parent rig transforms for both renders.
      arena.visible = false;
      scene.traverseVisible(this.hide);
      for (const mesh of hidden) mesh.visible = false;
      arena.visible = true;
      renderer.autoClear = true;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      uniforms.fromClip.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);

      // A collapse exit samples the composed arena and both pets together.
      renderer.setRenderTarget(output);
      renderer.render(this.blit, camera);
      renderer.autoClear = false;
      scene.background = null;
      arena.visible = false;
      for (const mesh of hidden) mesh.visible = true;
      renderer.render(scene, camera);
      return target.depthTexture;
    } finally {
      renderer.setRenderTarget(null);
      renderer.autoClear = auto;
      for (const mesh of hidden) mesh.visible = true;
      hidden.length = 0;
      scene.background = bg;
      arena.visible = true;
    }
  }

  dispose() {
    this.cinema?.dispose();
    this.cinema = null;
    this.target?.dispose();
    this.blit?.geometry.dispose();
    this.blit?.material.dispose();
    this.target = this.blit = this.uniforms = this.quality = null;
  }
}
