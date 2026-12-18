import * as T from 'three';

// Costs scale with the size of the light buffer, not the display's pixel
// ratio. Keep the color and depth the fighters draw at native preset size.
const budgets = {
  max:    { fraction: .50, width: 640, height: 360, rays: 6, steps: 8 },
  medium: { fraction: .40, width: 448, height: 252, rays: 4, steps: 6 },
  low:    { fraction: .32, width: 288, height: 162, rays: 3, steps: 5 },
};

const vertexShader = /* glsl */ `
  varying vec2 vScreen;
  void main() {
    vScreen = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }`;

// Sampling the resolved sRGB frame gives linear light. Keep the bloom buffers
// linear too. Threshold AFTER downsampling so a lone bright hair won't sparkle.
const highlights = /* glsl */ `
  varying vec2 vScreen;
  uniform sampler2D image;
  uniform vec2 glowPixel;
  void main() {
    vec2 stepUV = glowPixel * .25;
    vec3 a = texture2D(image, vScreen + stepUV).rgb;
    a += texture2D(image, vScreen - stepUV).rgb;
    stepUV.x = -stepUV.x;
    a += texture2D(image, vScreen + stepUV).rgb;
    a += texture2D(image, vScreen - stepUV).rgb;
    a *= .25;
    float peak = max(a.r, max(a.g, a.b));
    gl_FragColor = vec4(a * smoothstep(.43, .98, peak), 1.);
  }`;

const spread = /* glsl */ `
  varying vec2 vScreen;
  uniform sampler2D bright;
  uniform vec2 glowPixel;
  void main() {
    vec2 d = glowPixel * 1.5;
    vec3 a = texture2D(bright, vScreen).rgb * 4.;
    a += texture2D(bright, vScreen + d).rgb;
    a += texture2D(bright, vScreen - d).rgb;
    a += texture2D(bright, vScreen + vec2(d.x,-d.y)).rgb;
    a += texture2D(bright, vScreen - vec2(d.x,-d.y)).rgb;
    gl_FragColor = vec4(a * .125, 1.);
  }`;

const depthFunctions = /* glsl */ `
  uniform highp sampler2D frontZ;
  uniform highp sampler2D backZ;
  uniform vec2 clips;
  float distanceAt(vec2 uv) {
    // Foreground depth wins over the separate, already blurred scenery.
    float d = texture2D(frontZ, uv).r;
    if (d >= 1.) d = texture2D(backZ, uv).r;
    return clips.x / (1. - d * clips.y);
  }
  float packDistance(float z) {
    return clamp(.5 + (z - cameraPosition.z) / 7., 0., 1.);
  }`;

// Trace one diffuse bounce from the visible surfaces. A miss retains the
// authored environment lighting, including when a ray leaves the screen.
// No frame history means no ghosts when the camera cuts or a fighter flips.
const trace = /* glsl */ `
  varying vec2 vScreen;
  uniform sampler2D image;
  uniform vec2 viewScale, pixel;
  ${depthFunctions}
  vec3 at(vec2 uv) {
    return vec3((uv * 2. - 1.) * viewScale, -1.) * distanceAt(uv);
  }
  vec3 slope(vec3 p, vec2 axis) {
    vec3 a = at(vScreen + axis) - p, b = p - at(vScreen - axis);
    // Differentiate on the side that stays on this surface at silhouettes.
    return abs(a.z) < abs(b.z) ? a : b;
  }
  void main() {
    vec3 p = at(vScreen);
    float z = -p.z;
    float clipWeight = 1. - smoothstep(2., 3.4, abs(z - cameraPosition.z));
    gl_FragColor = vec4(vec3(.5), packDistance(z));
    if (clipWeight <= 0.) return;
    vec3 dx = slope(p, vec2(pixel.x, 0.));
    vec3 dy = slope(p, vec2(0., pixel.y));
    vec3 n = cross(dx, dy);
    if (dot(n,n) < 1e-16) return;
    n = normalize(n);
    vec3 tangent = normalize(dx);
    vec3 side = cross(n, tangent);
    // Interleaved gradient noise rotates a cosine-weighted disk. The pattern
    // stays still on pause and avoids regular rings around the paws.
    float spin = 6.2831853 * fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));
    vec2 angle = vec2(cos(spin),sin(spin));
    mat2 spiral = mat2(-.737369,.67549,-.67549,-.737369);
    vec3 delta = vec3(0.);
    for (int i=0; i<RAYS; ++i) {
      float r2 = (float(i) + .5) / float(RAYS);
      vec3 ray = sqrt(1. - r2) * n + sqrt(r2) * (angle.x * tangent + angle.y * side);
      angle = spiral * angle;
      for (int j=1; j<=STEPS; ++j) {
        float f = float(j) / float(STEPS);
        float travel = .036 + 1.38 * f * f;
        vec3 q = p + n * .026 + ray * travel;
        vec2 uv = .5 - .5 * q.xy / (q.z * viewScale);
        if (any(lessThan(uv,vec2(0.))) || any(greaterThan(uv,vec2(1.)))) break;
        float overlap = -q.z - distanceAt(uv);
        // A finite shell prevents a distant surface behind a leg from
        // contributing the color of the whole leg to the background.
        if (overlap > .008 && overlap < .075 + .21 * travel) {
          vec3 hit = texture2D(image, uv).rgb;
          float w = 1. - smoothstep(.03, 1.48, travel);
          delta += w * (hit * .94 - vec3(.53));
          break;
        }
      }
    }
    // RGB is signed indirect light centered at 0.5, A holds linear depth
    // in the fighting lane for the edge-aware reconstruction below.
    gl_FragColor.rgb += delta * (clipWeight * .80 / float(RAYS));
  }`;

const finish = /* glsl */ `
  varying vec2 vScreen;
  uniform sampler2D image;
  uniform vec2 pixel;
  #ifdef GRADE
    uniform sampler2D glow;
    uniform vec2 glowPixel;
  #endif
  #ifdef TRACE
    ${depthFunctions}
    uniform sampler2D bounce;
    uniform vec2 rayPixel;
    vec3 indirect() {
      float z = packDistance(distanceAt(vScreen));
      vec3 sum = vec3(0.);
      float total = .01;
      for (int i=-1; i<=1; i++) {
        for (int j=-1; j<=1; j++) {
          vec2 o = vec2(float(i), float(j));
          vec4 hit = texture2D(bounce, vScreen + o * rayPixel);
          float weight = (1. - smoothstep(.006,.039,abs(z-hit.a))) / (1. + dot(o,o));
          sum += (hit.rgb - vec3(128./255.)) * weight;
          total += weight;
        }
      }
      return sum / total;
    }
  #endif
  void main() {
    vec3 color = texture2D(image, vScreen).rgb;
    #ifdef TRACE
      color *= 1. + indirect();
    #endif
    #ifdef GRADE
      // Broad soft halation around the sun, beams and backlit coat edges.
      vec2 d = glowPixel * 1.7;
      vec3 halo = texture2D(glow, vScreen + d).rgb + texture2D(glow, vScreen - d).rgb;
      d.y = -d.y;
      halo += texture2D(glow, vScreen + d).rgb + texture2D(glow, vScreen - d).rgb;
      color += halo * .027 * (1. - min(color, vec3(1.)));
      // Cool the toe, warm the shoulder and keep whites neutral. The game
      // already lights its materials in linear space, so avoid a second
      // full tone map. Only roll off highlights above diffuse white.
      float y = dot(color, vec3(.2126,.7152,.0722));
      float dark = 1. - smoothstep(.02, .30, y);
      color *= 1. + vec3(-.115,-.049,.033) * dark;
      color *= 1. + vec3(.043,.016,-.017) * (1. - dark) * (1. - smoothstep(.6,1.,y));
      vec3 hot = max(color - .81, vec3(0.));
      color -= hot * hot / (.45 + hot);
      vec2 edge = 2. * vScreen - 1.;
      color *= 1. - .17 * smoothstep(.35, 1.96, dot(edge,edge));
    #endif
    gl_FragColor = vec4(color, 1.);
    #include <colorspace_fragment>
  }`;

export class Cinema {
  constructor(quality, tracing) {
    this.budget = budgets[quality];
    // Whiskers cover fractions of a pixel. Recover their coverage on Max
    // while avoiding another multisampled buffer on phones and large screens.
    this.smooth = quality === 'max' && !globalThis.matchMedia?.('(pointer: coarse)').matches;
    this.frame = new T.WebGLRenderTarget(1, 1, {
      colorSpace: T.SRGBColorSpace,
      depthTexture: tracing ? new T.DepthTexture(1, 1, T.UnsignedIntType) : null,
    });
    this.uniforms = {
      image: { value: this.frame.texture },
      pixel: { value: new T.Vector2() },
    };
    this.geometry = new T.PlaneGeometry(2, 2);
    this.passes = [];
    const defines = {};
    if (quality !== 'low') {
      this.bright = this.pass(highlights);
      this.glow = this.pass(spread);
      Object.assign(this.uniforms, {
        bright: { value: this.bright.target.texture },
        glow: { value: this.glow.target.texture },
        glowPixel: { value: new T.Vector2() },
      });
      defines.GRADE = 1;
    }
    if (tracing) {
      const { rays, steps } = this.budget;
      this.trace = this.pass(trace, { RAYS: rays, STEPS: steps });
      Object.assign(this.uniforms, {
        frontZ: { value: this.frame.depthTexture },
        backZ: { value: null },
        viewScale: { value: new T.Vector2() },
        clips: { value: new T.Vector2() },
        bounce: { value: this.trace.target.texture },
        rayPixel: { value: new T.Vector2() },
      });
      defines.TRACE = 1;
    }
    this.result = this.pass(finish, defines, true);
  }

  pass(fragmentShader, defines = {}, last = false) {
    const mesh = new T.Mesh(this.geometry, new T.ShaderMaterial({
      uniforms: this.uniforms, defines, vertexShader, fragmentShader,
      depthTest: false, depthWrite: false, toneMapped: false, blending: T.NoBlending,
    }));
    mesh.frustumCulled = false;
    mesh.layers.enableAll();
    // The last pass writes directly to the screen or the transition texture.
    const target = last ? null : new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
    const pass = { mesh, target };
    this.passes.push(pass);
    return pass;
  }

  resize(w, h) {
    if (this.width === w && this.height === h) return;
    this.width = w;
    this.height = h;
    this.frame.samples = this.smooth && w * h <= 2100000 ? 4 : 0;
    this.frame.setSize(w, h);
    this.uniforms.pixel.value.set(1 / w, 1 / h);
    if (this.glow) {
      const scale = Math.min(.25, 480 / w, 270 / h);
      const x = Math.max(1, Math.round(w * scale)), y = Math.max(1, Math.round(h * scale));
      this.bright.target.setSize(x, y);
      this.glow.target.setSize(x, y);
      this.uniforms.glowPixel.value.set(1 / x, 1 / y);
    }
    if (this.trace) {
      const { fraction, width, height } = this.budget;
      const scale = Math.min(fraction, width / w, height / h);
      const x = Math.max(1, Math.round(w * scale)), y = Math.max(1, Math.round(h * scale));
      this.trace.target.setSize(x, y);
      this.uniforms.rayPixel.value.set(1 / x, 1 / y);
    }
  }

  present(renderer, camera, arenaDepth, output) {
    if (this.trace) {
      const { near, far, projectionMatrix } = camera;
      this.uniforms.clips.value.set(near, 1 - near / far);
      this.uniforms.viewScale.value.set(1 / projectionMatrix.elements[0], 1 / projectionMatrix.elements[5]);
      this.uniforms.backZ.value = arenaDepth ?? this.frame.depthTexture;
    }
    const previous = renderer.getRenderTarget(), auto = renderer.autoClear;
    try {
      renderer.autoClear = true;
      for (const { mesh, target } of this.passes) {
        renderer.setRenderTarget(target ?? output);
        renderer.render(mesh, camera);
      }
    } finally {
      renderer.setRenderTarget(previous);
      renderer.autoClear = auto;
    }
  }

  dispose() {
    for (const { mesh, target } of this.passes) {
      target?.dispose();
      mesh.material.dispose();
    }
    this.frame.dispose();
    this.geometry.dispose();
  }
}
