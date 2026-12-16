import * as T from 'three';
import { blackHole } from './blackhole.js';

// A pinhole closes the entire stage into a bright point. The aperture is
// circular in screen pixels even on an ultrawide monitor. Let the scene
// recede just inside its edge, then cut the last light with the audio cue.
const pinhole = /* glsl */ `
  uniform sampler2D frame;
  uniform float u, aspect;
  varying vec2 screenUV;
  void main() {
    vec2 uv = screenUV - .5;
    vec2 p = uv * vec2(aspect, 1.);
    float r = length(p);
    float a = smoothstep(.08, .84, u);
    float fall = pow(1.-a, 1.5);
    float radius = mix(.003, .52*length(vec2(aspect, 1.)), fall);
    float pixel = max(fwidth(r), .0001);
    float rim = abs(r-radius);
    float inside = 1.-smoothstep(radius-pixel, radius+pixel, r);
    // The image stays proportional in the middle. Bend the sides into
    // the lens near the rim without ever stretching a clamped edge texel.
    vec2 lens = .5 * p / radius;
    float bend = smoothstep(0.,1.,r/radius);
    lens.x /= mix(aspect,1.,bend);
    vec3 image = texture2D(frame, .5 + mix(uv,lens,smoothstep(0.,.45,a))).rgb;
    vec3 edge = mix(vec3(.16,.39,.86),vec3(.74,.92,1.),a);
    float glow = .21*exp(-rim*77.) + .65*exp(-rim/(.001+pixel));
    image = image*inside + edge*glow*smoothstep(.12,.47,u);
    float pin = smoothstep(.73,.84,u);
    image += pin*vec3(.68,.91,1.)*(exp(-r*133.) + .58*exp(-abs(p.y)*590.-abs(p.x)*21.));
    image *= 1.-smoothstep(.876,.93,u);
    gl_FragColor = vec4(image,1.);
    #include <colorspace_fragment>
  }`;

// Only allocate an extra full-scene target for the duration of these exits.
// Feed the live, still-animated fighters to the lens, including their shadows.
export class Collapse {
  constructor(kind) {
    this.kind = kind;
    this.size = new T.Vector2();
    this.target = new T.WebGLRenderTarget(1, 1, { colorSpace: T.SRGBColorSpace });
    this.motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
    this.pass = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
      uniforms: {
        frame: { value: this.target.texture }, aspect: { value: 1 }, u: { value: 0 },
      },
      vertexShader: `varying vec2 screenUV;
        void main() { screenUV=uv; gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader: kind === 'hole' ? pinhole : blackHole,
      depthTest: false, depthWrite: false, toneMapped: false, blending: T.NoBlending,
    }));
    this.pass.frustumCulled = false;
    this.pass.layers.enableAll();
  }

  render(focus, blur, u) {
    const { renderer, camera } = focus;
    const { x, y } = renderer.getDrawingBufferSize(this.size);
    if (!x || !y) return;
    if (u >= .93) {
      // Leave a black framebuffer while the next models load, even if
      // reduced motion used canvas opacity for the fade.
      renderer.setClearColor(0x000000, 1);
      renderer.clear();
      renderer.domElement.style.opacity = '';
      return;
    }
    if (this.motion?.matches) {
      // Leave the camera steady and dim the color buffer instead of spinning.
      focus.render(blur);
      renderer.domElement.style.opacity = 1 - T.MathUtils.smoothstep(u, .24, .9);
      return;
    }
    renderer.domElement.style.opacity = '';
    // The disk and starfield fully replace the arena for the final plunge.
    if (this.kind !== 'blackhole' || u < .67) {
      this.target.setSize(x, y);
      focus.render(blur, this.target);
    }
    this.pass.material.uniforms.aspect.value = x / y;
    this.pass.material.uniforms.u.value = u;
    renderer.render(this.pass, camera);
  }

  dispose() {
    this.target.dispose();
    this.pass.geometry.dispose();
    this.pass.material.dispose();
  }
}
