import * as THREE from 'three';
import { addCoat } from './coat.js';
import { GroundBounce, PetBounce, bounceLighting } from './bounce.js';

// Fill, right rim, left rim, projected shadow direction in the ground plane.
const palettes = [
  [0xa2caff, 0x65ddff, 0xff639e, 0.76, -0.38], // neon
  [0xc7ccff, 0xffb079, 0xff7b71, 0.58, 0.65], // shrine
  [0xcde5ff, 0xffdfac, 0xffc372, 0.88, 0.44], // window
  [0x8ccfff, 0x74efff, 0xffad6f, 0.61, 0.52], // moonlight
  [0xfff8ed, 0xffe3b7, 0xffd792, 0.73, 0.35], // afternoon sun on the spring
  [0xb7cfff, 0xffa1a4, 0xffc071, 0.55, 0.69], // dusk on the bay
  [0xffedd8, 0xffd08d, 0xffbb77, 0.95, 0.38], // Kalahari
  [0xdcf6eb, 0xffebb9, 0xb7e6bc, 0.54, 0.4], // filtered sunlight
  [0xa9b7ff, 0xff9442, 0xff6e33, 0.37, 0.81], // incandescent lava at dusk
];

// Sun, strength, skylight, ground bounce. Values are linear irradiance except
// for the sRGB key. Keep the sky cool at sunset and the sand warm at noon.
const environment = [
  [0xffdcfa, 2.38, [.72,.87,1.48], [.37,.19,.41]],
  [0xffd49f, 2.82, [1.04,1.07,1.39], [.63,.39,.33]],
  [0xffe1b8, 2.65, [1.08,1.22,1.37], [.66,.46,.32]],
  [0xb7dbff, 2.51, [.55,.82,1.34], [.24,.37,.54]],
  [0xffe6bd, 2.96, [1.02,1.27,1.61], [.69,.55,.32]],
  [0xffbe88, 3.11, [.92,1.05,1.56], [.54,.35,.43]],
  [0xffdfac, 3.22, [1.07,1.24,1.58], [1.03,.55,.28]],
  [0xffeccb, 2.70, [.96,1.34,1.29], [.47,.53,.31]],
  [0xffc188, 2.72, [.81,.87,1.39], [.81,.27,.17]],
];

// Reuse the floor projection for self-shadowing on Max. Compare each height
// before filtering, so gaps between the legs don't turn into solid blockers.
// A small normal offset and a slope bias keep steep shoulders acne-free.
const petLighting = /* glsl */ `
  uniform vec3 petFill, petRim, petEdge, petSun, petKeyDirection, petSky, petBounce;
  uniform float petDaylight;
  uniform bool petDiffuseFill, petCast;
  uniform sampler2D petMask;
  uniform vec2 castDir;
  ${bounceLighting}
  float sunVisibility(vec3 world,vec3 n) {
    float facing = dot(n,petKeyDirection);
    if(!petCast || facing < -.24 || world.y > 3.97) return 1.;
    vec3 offset = world + n * .019;
    vec2 uv = .5 + (offset.xz + offset.y * castDir) / vec2(14.,-6.);
    vec2 border = min(uv, 1.-uv);
    float fade = smoothstep(.004,.027,min(border.x,border.y));
    fade *= smoothstep(-.24,.02,facing);
    if(fade <= 0.) return 1.;
    vec2 px = uv * vec2(textureSize(petMask,0)) - .5;
    ivec2 cell = ivec2(floor(px));
    vec4 h = 4. * vec4(
      texelFetch(petMask,cell,0).g,
      texelFetch(petMask,cell+ivec2(1,0),0).g,
      texelFetch(petMask,cell+ivec2(0,1),0).g,
      texelFetch(petMask,cell+ivec2(1,1),0).g
    );
    float bias = .019 + .052 * (1.-clamp(facing,0.,1.));
    vec4 cover = smoothstep(vec4(bias), vec4(bias+.084), h - offset.y);
    vec2 frac = fract(px);
    vec2 row = mix(cover.xz,cover.yw,frac.x);
    return 1. - .86 * fade * mix(row.x,row.y,frac.y);
  }
`;

// WebGLRenderer selects lights per camera, not per mesh. On layer 1, use the
// same Three PBR equations with an independent set of lights. This leaves the
// arena's materials, brightness, reflections and particle effects untouched.
const studio = /* glsl */ `
  vec3 geometryPosition = -vViewPosition;
  vec3 geometryNormal = normal;
  vec3 geometryViewDir = normalize(vViewPosition);
  vec3 geometryClearcoatNormal = vec3(0.);
  #ifdef USE_CLEARCOAT
    geometryClearcoatNormal = clearcoatNormal;
  #endif
  vec3 iblIrradiance = vec3(0.);
  vec3 radiance = vec3(0.);
  vec3 clearcoatRadiance = vec3(0.);
  vec3 petN = inverseTransformDirection(normal, viewMatrix);
  vec3 worldPet = cameraPosition - (vViewPosition * mat3(viewMatrix));
  float petVisibility = sunVisibility(worldPet, petN);
  // Sky and earth are broad emitters. The reflected ground contribution
  // diminishes on a jump. At normal standing height the warmer bounce
  // stays on the belly and the cooler skylight catches the back.
  float skyWeight = smoothstep(-1.3,1.22,petN.y);
  float airborne = smoothstep(1.6,3.7,worldPet.y);
  vec3 ground = groundLight(worldPet, petN);
  vec3 irradiance = mix(ground * (1. - .24 * airborne),petSky,skyWeight);
  irradiance += vec3(.245,.246,.25)*max(0.,petN.z);
  irradiance *= mix(.84,1.,petVisibility);
  if (!petDiffuseFill && rivalHead.w > 0.) {
    // Replace a fraction of the diffuse environment before Three applies
    // the receiver's albedo. Leave eye reflections and direct lights alone.
    irradiance = exchangeLight(irradiance, worldPet, petN, rivalBody);
    irradiance = exchangeLight(irradiance, worldPet, petN, rivalHead);
  }
  IncidentLight lamp;
  lamp.visible = true;
  lamp.direction = mat3(viewMatrix) * petKeyDirection;
  lamp.color = petSun * petVisibility;
  RE_Direct(lamp, geometryPosition, normal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  // On low keep the directional key and eye glints. Fold the secondary
  // lamps into diffuse irradiance, saving two specular evaluations per pixel.
  if (petDiffuseFill) {
    irradiance += petFill * mix(.73,.57,petDaylight) * saturate(dot(petN,normalize(vec3(.9,.2,.56))));
    irradiance += petRim * mix(2.03,1.18,petDaylight) * saturate(dot(petN,normalize(vec3(.69,.46,-.75))));
  } else {
    lamp.direction = mat3(viewMatrix) * normalize(vec3(.9,.2,.56));
    lamp.color = petFill * mix(.73,.57,petDaylight);
    RE_Direct(lamp, geometryPosition, normal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    lamp.direction = mat3(viewMatrix) * normalize(vec3(.69,.46,-.75));
    lamp.color = petRim * mix(2.03,1.18,petDaylight);
    RE_Direct(lamp, geometryPosition, normal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }
`;

// The eye locations and lid amount are shared with the expression shader.
// The reflection moves a fraction of the iris radius as the animal turns.
const catchlight = /* glsl */ `
  {
    vec2 at=(vMapUv-rectE.xy)/rectE.zw*627.;
    vec2 iris=(at-(at.x<325.?centers.xy:centers.zw))/radiusE;
    float shown=(1.-smoothstep(.03,.68,blink))*smoothstep(.042,.126,vLocalPet.z);
    if(dot(iris,iris)<.93&&shown>.005) {
      vec2 offset=iris+vec2(.227,.243)+normal.xy*vec2(.126,-.093);
      float sun=exp(-dot(offset,offset)*76.);
      vec2 strip=(offset-vec2(.045,.107))*vec2(2.,5.);
      float sky=exp(-dot(strip,strip));
      // Reflect a curved strip of sky in the upper cornea. Let the lids
      // occlude the reflection and keep the pupil black below the horizon.
      float arc = iris.y + .27 - .19*iris.x*iris.x + .13*normal.y;
      float windowLight = exp(-17.*arc*arc - 1.9*iris.x*iris.x);
      outgoingLight += shown*(sun*.35*mix(vec3(1.),petEdge,.18) + sky*.025*petFill
          + windowLight*.019*petSky);
    }
    if(noseRect.z > 0. && vLocalPet.z>.08) {
      vec2 q=(at-noseRect.xy)/noseRect.zw;
      float leather=1.-smoothstep(.60,1.02,dot(q,q));
      vec3 look=reflect(-geometryViewDir,normal);
      float skylight=smoothstep(.07,.62,look.y);
      float sparkle=pow(saturate(dot(look,normalize(vec3(-.34,.59,.71)))),32.);
      // Restrict the glint to the bridge. The nostrils stay in shade.
      float ridge=smoothstep(-.32,.35,-q.y)*(1.-smoothstep(.08,.23,max3(diffuseColor.rgb)));
      outgoingLight += leather*ridge*(.034*petSky*skylight+.113*petFill*sparkle);
    }
  }
`;

const finish = /* glsl */ `
  {
  // Grazing highlights stay visible even on dark fur. Let the contact points
  // shade into the floor and roll off bright white coats before display.
  float edge = pow(1. - saturate(dot(geometryViewDir,normal)), 3.23);
  float above = worldPet.y;
  vec3 glint = petEdge * saturate(dot(petN, vec3(-.88,.52,.02)))
             + petRim  * saturate(dot(petN, vec3( .86,.44,.02)));
  outgoingLight += glint * edge * mix(.225,.062,petDaylight);
  /*COAT_FINISH*/
  outgoingLight *= mix(.39, 1., smoothstep(.008,.28,above));
  float top = max3(outgoingLight);
  if(top>.68) outgoingLight *= (1. - .32/(1.+(top-.68)/.32)) / top;
  }
  #include <opaque_fragment>
`;

// Render both animated pets into one small overhead mask. R is coverage,
// G is the height of each occluder, which sets the width of the penumbra.
// No CPU mesh copies are needed, including for the skinned torso and paws.
class ShadowMask {
  constructor(renderer, scene, direction) {
    this.renderer = renderer;
    this.scene = scene;
    this.black = new THREE.Color(0);
    this.camera = new THREE.OrthographicCamera(-7, 7, 3, -3, 0.01, 10);
    this.camera.position.set(0, 7, 0);
    this.camera.up.set(0, 0, -1);
    this.camera.lookAt(0, 0, 0);
    this.camera.layers.set(2);
    this.casters = new Set();
    this.target = new THREE.WebGLRenderTarget(896, 384, {
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    });
    this.project = new THREE.ShaderMaterial({
      uniforms: { castDir: { value: direction } },
      side: THREE.DoubleSide,
      toneMapped: false,
      vertexShader: `
        uniform vec2 castDir;
        varying float altitude;
        #include <common>
        #include <morphtarget_pars_vertex>
        #include <skinning_pars_vertex>
        void main() {
          #include <skinbase_vertex>
          #include <begin_vertex>
          #include <morphtarget_vertex>
          #include <skinning_vertex>
          vec4 world = modelMatrix * vec4(transformed, 1.);
          altitude = max(0., world.y);
          world.xz += castDir * altitude;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: `
        varying float altitude;
        void main() { gl_FragColor = vec4(1., altitude * .25, 0., 1.); }`,
    });
    const receiver = new THREE.ShaderMaterial({
      uniforms: { silhouette: { value: this.target.texture } },
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      vertexShader: `
        varying vec2 maskUV;
        void main() {
          maskUV = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }`,
      fragmentShader: `
        varying vec2 maskUV;
        uniform sampler2D silhouette;
        void main() {
          vec2 soft = textureLod(silhouette, maskUV, 3.5).rg;
          if(soft.r < .001) discard;
          float h = 4. * soft.g / max(.001,soft.r);
          float blur = clamp(.46 + 1.31*sqrt(h), .46, 3.46);
          vec2 stepUV = exp2(blur)*.64/vec2(textureSize(silhouette,0));
          float shade = textureLod(silhouette, maskUV, blur).r * .32;
          shade += textureLod(silhouette, maskUV + stepUV, blur).r * .17;
          shade += textureLod(silhouette, maskUV - stepUV, blur).r * .17;
          shade += textureLod(silhouette, maskUV + stepUV*vec2(-1.,1.), blur).r * .17;
          shade += textureLod(silhouette, maskUV + stepUV*vec2(1.,-1.), blur).r * .17;
          float lip = smoothstep(.08,.31,maskUV.y)*(1.-smoothstep(.679,.755,maskUV.y));
          // Cinema blends the foreground into linear light. Convert the
          // shadow's transmission as well so the paws still feel grounded.
          float transmission = 1. - .66*lip*shade/(1.+.24*h);
          gl_FragColor = vec4(.006,.004,.016,1.-pow(transmission,1.78));
          #include <colorspace_fragment>
        }`,
    });
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 6).rotateX(-Math.PI / 2), receiver);
    this.floor.position.y = 0.004;
    this.floor.renderOrder = -2;
    this.floor.name = 'Soft silhouettes';
    scene.add(this.floor);
  }

  add(mesh) {
    // Wisps and whiskers are narrower than one shadow texel. Rendering their
    // triangles adds work without visibly changing the silhouette.
    if (mesh.layers.isEnabled(2) || mesh.material?.name === 'wisp' || /whisker/i.test(mesh.name))
      return;
    mesh.layers.enable(2);
    this.casters.add(mesh);
  }

  update() {
    const { scene, renderer } = this;
    const { overrideMaterial, background } = scene;
    const target = renderer.getRenderTarget();
    const auto = renderer.autoClear;
    try {
      scene.overrideMaterial = this.project;
      scene.background = this.black;
      renderer.autoClear = true;
      renderer.setRenderTarget(this.target);
      renderer.render(scene, this.camera);
    } finally {
      renderer.setRenderTarget(target);
      renderer.autoClear = auto;
      scene.overrideMaterial = overrideMaterial;
      scene.background = background;
    }
  }

  dispose() {
    for (const mesh of this.casters) mesh.layers.disable(2);
    this.casters.clear();
    this.floor.removeFromParent();
    this.floor.geometry.dispose();
    this.floor.material.dispose();
    this.project.dispose();
    this.target.dispose();
  }
}

// Tight body and paw contacts fill the gap underneath the projected silhouette.
// Medium and embedded previews use these contacts with an analytic cast
// shadow. Low keeps just the moving, height-sensitive body and cast ovals.
const shadowFragment = /* glsl */ `
  varying vec2 floorPos;
  uniform float lift;
  uniform float fallback;
  uniform vec2 castDir;
  uniform vec4 paws[4];
  float oval(vec2 p, vec2 size) {
    vec2 uv = p / size;
    return exp(-dot(uv,uv));
  }
  void main(){
    vec2 dir = normalize(castDir);
    vec2 off = floorPos - (.53 + .36*lift)*castDir;
    vec2 p = vec2(dot(off,dir),dot(off,vec2(-dir.y,dir.x)));
    float castShade = .43*fallback*oval(p,vec2(.84,.43)+.21*lift)/(1.+.96*lift);
    #ifdef BODY_ONLY
      // Span a full stance when individual paw contacts are disabled.
      float contact = .62*oval(floorPos,vec2(.84,.47)+.16*lift)/(1.+4.*lift);
    #else
      float contact = (.43+.15*fallback)*oval(floorPos,vec2(.61,.31)+.16*lift)/(1.+4.*lift);
    #endif
    float transmission = (1.-castShade)*(1.-contact);
    #ifndef BODY_ONLY
      for(int i=0;i<4;i++){
        vec4 paw=paws[i];
        transmission *= 1.-paw.z*oval(floorPos-paw.xy,vec2(1.,.88)*paw.w);
      }
    #endif
    #ifndef BODY_ONLY
      transmission = pow(max(0.,transmission), 1.78);
    #endif
    gl_FragColor = vec4(.003,.002,.008,1.-transmission);
    #include <colorspace_fragment>
  }
`;

// Fit contacts to the actual soles. Bone pivots sit up at the ankle, some way
// behind the toes. Compute each pad center once in its bone's bind space.
function footContacts(model) {
  const feet = ['toeL', 'toeR', 'pawL', 'pawR'].map((name, i) => ({
    joint:
      model.getObjectByName(name) || model.getObjectByName(['footL', 'footR', 'armL', 'armR'][i]),
    box: new THREE.Box3(),
  }));
  const body = model.getObjectByName('Body');
  if (!body?.isSkinnedMesh) return feet;
  const { position, skinIndex } = body.geometry.attributes;
  const bones = body.skeleton;
  const slots = new Map();
  feet.forEach((foot) => {
    const index = bones.bones.indexOf(foot.joint);
    if (index !== -1) slots.set(index, foot);
  });
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const foot = slots.get(skinIndex.getX(i));
    if (!foot) continue;
    p.fromBufferAttribute(position, i).applyMatrix4(body.bindMatrix);
    if (p.y <= 0.042) foot.box.expandByPoint(p);
  }
  for (const [index, foot] of slots) {
    if (foot.box.isEmpty()) continue;
    foot.center = foot.box.getCenter(new THREE.Vector3()).applyMatrix4(bones.boneInverses[index]);
    foot.box.getSize(p);
    foot.radius = THREE.MathUtils.clamp((p.x + p.z) * 0.41, 0.106, 0.284);
  }
  return feet;
}

export class Lighting {
  constructor(scene, camera, stageIndex, renderer, quality = 'max') {
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    this.addedLayer = !camera.layers.isEnabled(1);
    camera.layers.enable(1);
    const [fill, rim, edge, x, z] = palettes[stageIndex] || palettes[0];
    const [key, intensity, skyColor, bounce] = environment[stageIndex] || environment[0];
    this.castDir = new THREE.Vector2(x, z);
    this.uniforms = {
      petSky: { value: new THREE.Vector3(...skyColor) },
      petBounce: { value: new THREE.Vector3(...bounce) },
      petCast: { value: false },
      petMask: { value: null },
      castDir: { value: this.castDir },
      petDiffuseFill: { value: false },
      petFill: { value: new THREE.Color(fill) },
      petRim: { value: new THREE.Color(rim) },
      petEdge: { value: new THREE.Color(edge) },
      petDaylight: { value: stageIndex === 4 || stageIndex === 6 || stageIndex === 7 ? 1 : 0 },
      petSun: { value: new THREE.Color(key).multiplyScalar(intensity) },
      petKeyDirection: { value: new THREE.Vector3(-x, 1, -z).normalize() },
    };
    this.ground = new GroundBounce(this.uniforms);
    this.uniforms.petFloorSun = { value: this.ground.direct };
    this.models = new WeakMap();
    this.unpaired = new PetBounce();
    this.materials = new Map();
    this.box = new THREE.Box3();
    this.paw = new THREE.Vector3();
    this.shadows = [];
    this.plane = new THREE.PlaneGeometry(5.2, 4.6).rotateX(-Math.PI / 2);
    this.rig = new THREE.Group();
    const sun = new THREE.DirectionalLight(0xffeaca, 2);
    sun.position.set(-1, 3, 2);
    const sky = new THREE.DirectionalLight(0x95a8ff, 2);
    sky.position.set(1, 1, -1.25);
    this.rig.add(sun, sky, new THREE.HemisphereLight(0xfffeff, 0xc5c3e6, 1.75));
    scene.add(this.rig);
    this.setQuality(quality);
  }

  setQuality(quality) {
    if (quality !== 'low' && quality !== 'medium') quality = 'max';
    if (quality === this.quality) return;
    this.quality = quality;
    this.uniforms.petDiffuseFill.value = quality === 'low';
    this.mask?.dispose();
    this.mask = this.renderer && quality === 'max'
      ? new ShadowMask(this.renderer, this.scene, this.castDir)
      : null;
    this.uniforms.petCast.value = !!this.mask;
    this.uniforms.petMask.value = this.mask?.target.texture ?? null;
    // Scatter and Dust shrink these patches before the lighting pass.
    // Keep their transforms so the contact and bounce fade together on
    // the first frame after a switch. Only Low changes the shader itself.
    for (const { material } of this.shadows) {
      material.uniforms.fallback.value = this.mask ? 0 : 1;
      const bodyOnly = quality === 'low';
      if (bodyOnly === !!material.defines.BODY_ONLY) continue;
      if (bodyOnly) material.defines.BODY_ONLY = 1;
      else delete material.defines.BODY_ONLY;
      material.needsUpdate = true;
    }
  }

  _clearShadows() {
    for (const mesh of this.shadows) {
      mesh.removeFromParent();
      mesh.material.dispose();
    }
    this.shadows.length = 0;
  }

  _lightMesh(mesh, bounce = this.unpaired) {
    if (!mesh.isMesh || !mesh.layers.isEnabled(1)) return;
    this.mask?.add(mesh);
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of materials) {
      if (!(mat.isMeshStandardMaterial || mat.isMeshLambertMaterial) || this.materials.has(mat))
        continue;
      const { onBeforeCompile, customProgramCacheKey } = mat;
      this.materials.set(mat, { onBeforeCompile, customProgramCacheKey });
      const previousKey = mat.customProgramCacheKey();
      mat.customProgramCacheKey = () => previousKey + '-pet-lights-v2';
      mat.onBeforeCompile = (shader, renderer) => {
        onBeforeCompile.call(mat, shader, renderer);
        Object.assign(shader.uniforms, this.uniforms, bounce.uniforms);
        const eyes =
          shader.uniforms.centers &&
          shader.uniforms.rectE &&
          shader.uniforms.radiusE &&
          shader.uniforms.blink;
        if (eyes) {
          const nose = mesh.userData.nose ?? [0, 0, 0, 0];
          shader.uniforms.noseRect = { value: new THREE.Vector4(...nose) };
        }
        shader.fragmentShader =
          (eyes ? 'uniform vec4 noseRect;\n' : '') + petLighting +
          shader.fragmentShader
            .replace('#include <lights_fragment_begin>', studio)
            .replace('#include <opaque_fragment>', (eyes ? catchlight : '') + finish);
        addCoat(shader, mat);
      };
      mat.needsUpdate = true;
    }
  }

  _shadow() {
    const material = new THREE.ShaderMaterial({
      defines: this.quality === 'low' ? { BODY_ONLY: 1 } : {},
      uniforms: {
        lift: { value: 0 },
        fallback: { value: this.mask ? 0 : 1 },
        castDir: { value: this.castDir },
        paws: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0.17)) },
      },
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      vertexShader: `varying vec2 floorPos;
        void main(){
          floorPos = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: shadowFragment,
    });
    const mesh = new THREE.Mesh(this.plane, material);
    mesh.renderOrder = -1;
    this.rig.add(mesh);
    return mesh;
  }

  update(positions) {
    this.ground.update();
    for (let i = 0; i < this.shadows.length; i++) this.shadows[i].visible = i < positions.length;
    for (let i = 0; i < positions.length; i++) {
      const { x, y = 0, z = 0, model } = positions[i];
      const mesh = (this.shadows[i] ??= this._shadow());
      mesh.position.set(x, 0.007, z);
      const { lift, paws } = mesh.material.uniforms;
      lift.value = Math.max(0, y);
      for (const p of paws.value) p.z = 0;
      if (!model) continue;
      let rig = this.models.get(model);
      if (!rig) {
        rig = { bounce: new PetBounce() };
        this.models.set(model, rig);
      }
      // Re-register casters after a live switch without replacing the
      // uniform objects captured by the compiled materials.
      if (rig.mask !== this.mask) {
        model.traverse((o) => this._lightMesh(o, rig.bounce));
        rig.mask = this.mask;
      }
      if (this.quality === 'low' || y > 0.32) continue;
      // The world updates the whole scene just before the light pass.
      // Standalone previews can still provide individual unupdated models.
      if (this.quality === 'max' || model.parent !== this.scene) model.updateWorldMatrix(true, true);
      rig.feet ??= footContacts(model);
      rig.feet.forEach(({ joint, center, radius }, j) => {
        if (!joint || !joint.visible) return;
        if (center) {
          const p = this.paw.copy(center).applyMatrix4(joint.matrixWorld);
          paws.value[j].set(
            p.x - x,
            p.z - z,
            0.84 * (1 - THREE.MathUtils.smoothstep(p.y, 0.034, 0.188)),
            radius * joint.matrixWorld.getMaxScaleOnAxis(),
          );
          return;
        }
        if (joint.isBone) {
          joint.getWorldPosition(this.paw);
          const p = this.paw;
          paws.value[j].set(
            p.x - x,
            p.z - z,
            0.8 * (1 - THREE.MathUtils.smoothstep(p.y, 0.08, 0.26)),
            0.17,
          );
          return;
        }
        const { min, max } = this.box.setFromObject(joint);
        if (min.y > 0.2) return;
        paws.value[j].set(
          (min.x + max.x) * 0.5 - x,
          (min.z + max.z) * 0.5 - z,
          0.8 * (1 - Math.max(min.y, 0) * 5),
          0.17,
        );
      });
    }
    if (positions.some((p) => !p.model)) this.scene.traverseVisible((o) => this._lightMesh(o));
    if (this.quality !== 'low') {
      for (let i = 0; i < positions.length; i++) {
        const rig = this.models.get(positions[i].model);
        rig?.bounce.update(positions[1 - i], this.shadows[1 - i]?.scale.x);
      }
    }
    this.mask?.update();
  }

  dispose() {
    this.mask?.dispose();
    this.uniforms.petMask.value = null;
    this.rig.removeFromParent();
    if (this.addedLayer) this.camera.layers.disable(1);
    for (const [material, hooks] of this.materials) {
      Object.assign(material, hooks);
      material.needsUpdate = true;
    }
    this.materials.clear();
    this.plane.dispose();
    this._clearShadows();
  }
}
