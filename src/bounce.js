import { Vector3, Vector4 } from 'three';

// Recover a diffuse reflectance from the authored clear-weather floor.
// Weather changes the sky and the sun independently. Only the latter is
// blocked by the projected silhouette, so keep its contribution separate.
export class GroundBounce {
  constructor({ petSky, petSun, petKeyDirection, petBounce }) {
    this.sky = petSky.value;
    this.sun = petSun.value;
    this.direction = petKeyDirection.value;
    this.total = petBounce.value;
    this.direct = new Vector3();
    const incident = new Vector3().setFromColor(this.sun).multiplyScalar(this.direction.y).add(this.sky);
    this.reflectance = this.total.clone().divide(incident);
    this.update();
  }

  update() {
    this.direct.setFromColor(this.sun).multiplyScalar(this.direction.y).multiply(this.reflectance);
    this.total.copy(this.sky).multiply(this.reflectance).add(this.direct);
  }
}

// The Body mesh carries linear vertex pigments even on a textured fighter.
// A bounded sample of the undercoat avoids reading images back from the GPU
// or weighting a long-haired fighter by the density of its guard hairs.
function sampleCoat(body, result) {
  const colors = body?.geometry.attributes.color;
  const tint = body?.material.color;
  if (!colors?.count) return tint ? result.setFromColor(tint) : result.setScalar(.35);
  result.setScalar(0);
  const stride = Math.ceil(colors.count / 512);
  let samples = 0;
  for (let i = 0; i < colors.count; i += stride) {
    result.x += colors.getX(i);
    result.y += colors.getY(i);
    result.z += colors.getZ(i);
    samples++;
  }
  result.divideScalar(samples);
  if (tint) result.multiply(new Vector3().setFromColor(tint));
  return result.clampScalar(0, .9);
}

// Each receiver owns its uniforms. Even in a mirror match, each face sees
// the *other* pose. Sample the live skeleton after camera/contact corrections.
export class PetBounce {
  constructor() {
    this.head = new Vector4(0, 0, 0, 0);
    this.body = new Vector4(0, 0, 0, 0);
    this.coat = new Vector3();
    this.uniforms = {
      rivalHead: { value: this.head },
      rivalBody: { value: this.body },
      rivalCoat: { value: this.coat },
    };
    this.center = new Vector3();
    this.hips = new Vector3();
  }

  update(rival, scale = 1) {
    const j = rival?.j;
    const face = j?.['head-face'];
    const bounds = face?.geometry.boundingSphere;
    if (!bounds || !j.rib || !j.pelvis || !rival.model.visible || scale <= 0) {
      this.head.w = this.body.w = 0;
      return;
    }
    if (this.source !== rival.model) {
      sampleCoat(j.Body, this.coat);
      this.source = rival.model;
    }

    // XYZ is the center in world units. W stores projected radius squared,
    // shrinking with the existing contact shadow while a pet turns to dust.
    const p = this.center.copy(bounds.center).applyMatrix4(face.matrixWorld);
    const radius = bounds.radius * face.matrixWorld.getMaxScaleOnAxis();
    this.head.set(p.x, p.y, p.z, (.91 * radius * scale) ** 2);
    this.hips.setFromMatrixPosition(j.pelvis.matrixWorld);
    p.setFromMatrixPosition(j.rib.matrixWorld);
    // A long back subtends more area than a short one. Use a single broad
    // source between the hips and shoulders, following the spine in a flip.
    const torso = .84 * radius + .18 * p.distanceTo(this.hips);
    p.lerp(this.hips, .44);
    this.body.set(p.x, p.y, p.z, (torso * scale) ** 2);
  }
}

export const bounceLighting = /* glsl */ `
  uniform vec3 petFloorSun, rivalCoat;
  uniform vec4 rivalBody, rivalHead;

  vec3 groundLight(vec3 world, vec3 n) {
    if (!petCast) return petBounce;
    // A tilted underside sees the ground out to one side. Footprint grows
    // with altitude. The floor mask spans 14 x 6 units at 64 texels/unit.
    float h = max(world.y, 0.);
    vec2 footprint = world.xz + n.xz * (.85*h);
    vec2 uv = .5 + footprint / vec2(14., -6.);
    float cover = textureLod(petMask, uv, log2(8. + 96.*h)).r;
    return petBounce - .84 * cover * petFloorSun;
  }

  vec3 exchangeLight(vec3 ambient, vec3 world, vec3 n, vec4 source) {
    vec3 delta = source.xyz - world;
    float d2 = dot(delta,delta) + .0001;
    vec3 toward = delta * inversesqrt(d2 + .12 * source.w);
    // Projected solid angle scales as radius^2 / distance^2 far away.
    // Soften the near limit for intersecting paws and fast crossovers.
    float cover = max(0.,dot(n,toward)) * source.w / (d2 + source.w);
    // Average the illumination on the side of the sphere we can see.
    // A quadratic fit to the Lambert sphere phase function avoids acos().
    float mu = -dot(toward,petKeyDirection);
    float lit = .21 + mu * (.333 + .125*mu);
    vec3 diffuse = mix(petBounce,petSky,.5 - .333*toward.y);
    vec3 reflected = rivalCoat * (diffuse + lit * petSun);
    // The same patch blocks the environment it replaces. A dark coat
    // absorbs light at contact instead of making a luminous silhouette.
    return mix(ambient,reflected,cover);
  }
`;
