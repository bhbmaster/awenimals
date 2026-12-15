import * as THREE from 'three';

// Fill, right rim, left rim, projected shadow direction in the ground plane.
const palettes = [
  [0xa2caff, 0x65ddff, 0xff639e, 0.76, -0.38], // neon
  [0xc7ccff, 0xffb079, 0xff7b71, 0.58, 0.65], // shrine
  [0xcde5ff, 0xffdfac, 0xffc372, 0.88, 0.44], // window
  [0x8ccfff, 0x74efff, 0xffad6f, 0.61, 0.52], // moonlight
];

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
  vec3 irradiance = mix(vec3(.49,.41,.53), vec3(1.12,1.21,1.41), .5 + .5*petN.y);
  IncidentLight lamp;
  lamp.visible = true;
  lamp.direction = mat3(viewMatrix) * normalize(vec3(-.5,.68,.80));
  lamp.color = vec3(2.27, 2.05, 1.83);
  RE_Direct(lamp, geometryPosition, normal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  lamp.direction = mat3(viewMatrix) * normalize(vec3(.9,.2,.56));
  lamp.color = petFill * .91;
  RE_Direct(lamp, geometryPosition, normal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  lamp.direction = mat3(viewMatrix) * normalize(vec3(.69,.46,-.75));
  lamp.color = petRim * 2.55;
  RE_Direct(lamp, geometryPosition, normal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
`;

const finish = /* glsl */ `
  {
  // Grazing highlights stay visible even on dark fur. Let the contact points
  // shade into the floor and roll off bright white coats before display.
  float edge = pow(1. - saturate(dot(geometryViewDir,normal)), 2.45);
  float above = cameraPosition.y - dot(viewMatrix[1].xyz, vViewPosition);
  vec3 glint = petEdge * saturate(dot(petN, vec3(-.88,.52,.02)))
             + petRim  * saturate(dot(petN, vec3( .86,.44,.02)));
  outgoingLight += glint * edge * .52;
  outgoingLight *= mix(.50, 1., smoothstep(0.,.32,above));
  float top = max3(outgoingLight);
  if(top>.78) outgoingLight *= (1. - .22/(1.+(top-.78)/.22)) / top;
  }
  #include <opaque_fragment>
`;

// One translucent quad per fighter. The cast shadow travels and diffuses as
// the pet jumps, while the tighter occlusion beneath the paws disappears.
const shadowFragment = /* glsl */ `
  varying vec2 floorPos;
  uniform float lift;
  uniform vec2 castDir;
  uniform vec3 paws[4];
  float oval(vec2 p, vec2 size) {
    vec2 uv = p / size;
    return exp(-dot(uv,uv));
  }
  void main(){
    vec2 dir = normalize(castDir);
    vec2 off = floorPos - (.53 + .36*lift)*castDir;
    vec2 p = vec2(dot(off,dir),dot(off,vec2(-dir.y,dir.x)));
    float castShade = .43*oval(p,vec2(.84,.43)+.21*lift)/(1.+.96*lift);
    float contact = .58*oval(floorPos,vec2(.61,.31)+.16*lift)/(1.+4.*lift);
    float transmission = (1.-castShade)*(1.-contact);
    for(int i=0;i<4;i++){
      vec3 paw=paws[i];
      transmission *= 1.-paw.z*oval(floorPos-paw.xy,vec2(.177,.143));
    }
    gl_FragColor = vec4(.003,.002,.008,1.-transmission);
    #include <colorspace_fragment>
  }
`;

export class Lighting {
  constructor(scene, camera, stageIndex) {
    this.scene = scene;
    this.camera = camera;
    this.addedLayer = !camera.layers.isEnabled(1);
    camera.layers.enable(1);
    const [fill, rim, edge, x, z] = palettes[stageIndex] || palettes[0];
    this.uniforms = {
      petFill: { value: new THREE.Color(fill) },
      petRim: { value: new THREE.Color(rim) },
      petEdge: { value: new THREE.Color(edge) },
    };
    this.castDir = new THREE.Vector2(x, z);
    this.models = new WeakMap();
    this.materials = new Map();
    this.box = new THREE.Box3();
    this.shadows = [];
    this.plane = new THREE.PlaneGeometry(5.2, 4.6).rotateX(-Math.PI / 2);
    this.rig = new THREE.Group();
    const sun = new THREE.DirectionalLight(0xffeaca, 2);
    sun.position.set(-1, 3, 2);
    const sky = new THREE.DirectionalLight(0x95a8ff, 2);
    sky.position.set(1, 1, -1.25);
    this.rig.add(sun, sky, new THREE.HemisphereLight(0xfffeff, 0xc5c3e6, 1.75));
    scene.add(this.rig);
  }

  _lightMesh(mesh) {
    if (!mesh.isMesh || !mesh.layers.isEnabled(1)) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of materials) {
      if (!(mat.isMeshStandardMaterial || mat.isMeshLambertMaterial) || this.materials.has(mat))
        continue;
      const { onBeforeCompile, customProgramCacheKey } = mat;
      this.materials.set(mat, { onBeforeCompile, customProgramCacheKey });
      const previousKey = mat.customProgramCacheKey();
      mat.customProgramCacheKey = () => previousKey + '-pet-lights-v1';
      mat.onBeforeCompile = (shader, renderer) => {
        onBeforeCompile.call(mat, shader, renderer);
        Object.assign(shader.uniforms, this.uniforms);
        shader.fragmentShader =
          'uniform vec3 petFill, petRim, petEdge;\n' +
          shader.fragmentShader
            .replace('#include <lights_fragment_begin>', studio)
            .replace('#include <opaque_fragment>', finish);
      };
      mat.needsUpdate = true;
    }
  }

  _shadow() {
    const material = new THREE.ShaderMaterial({
      uniforms: {
        lift: { value: 0 },
        castDir: { value: this.castDir },
        paws: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) },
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
    for (let i = 0; i < this.shadows.length; i++) this.shadows[i].visible = i < positions.length;
    if (positions.some((p) => !p.model)) this.scene.traverseVisible((o) => this._lightMesh(o));
    for (let i = 0; i < positions.length; i++) {
      const { x, y = 0, z = 0, model } = positions[i];
      const mesh = (this.shadows[i] ??= this._shadow());
      mesh.position.set(x, 0.007, z);
      const { lift, paws } = mesh.material.uniforms;
      lift.value = Math.max(0, y);
      for (const p of paws.value) p.z = 0;
      if (!model) continue;
      if (!this.models.has(model)) {
        model.traverse((o) => this._lightMesh(o));
        const feet = ['footL', 'footR', 'armL', 'armR'].map((k) => model.getObjectByName(k));
        this.models.set(model, feet);
      }
      if (y > 0.32) continue;
      model.updateWorldMatrix(true, true);
      this.models.get(model).forEach((joint, j) => {
        if (!joint || !joint.visible) return;
        const { min, max } = this.box.setFromObject(joint);
        if (min.y > 0.2) return;
        paws.value[j].set(
          (min.x + max.x) * 0.5 - x,
          (min.z + max.z) * 0.5 - z,
          0.8 * (1 - Math.max(min.y, 0) * 5),
        );
      });
    }
  }

  dispose() {
    this.rig.removeFromParent();
    if (this.addedLayer) this.camera.layers.disable(1);
    for (const [material, hooks] of this.materials) {
      Object.assign(material, hooks);
      material.needsUpdate = true;
    }
    this.materials.clear();
    this.plane.dispose();
    for (const mesh of this.shadows) mesh.material.dispose();
  }
}
