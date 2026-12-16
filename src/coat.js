// Kajiya–Kay strand lighting with two shifted highlights, following
// Scheuermann, https://shaderwrangler.com/publications/hairsketch/
// Comb in bind space so the highlight turns with the animated coat. The
// flow goes down the legs, back over the saddle and down again at the bib.
const comb = /* glsl */ `
  #include <skinnormal_vertex>
  #ifdef USE_SKINNING
    float shoulder = smoothstep(.35, 1.07, position.y);
    float bibFlow = smoothstep(.22, .74, position.z);
    float sweep = shoulder * (1. - .86 * bibFlow);
    vec3 flow = vec3(position.x * (.29 + .54 * bibFlow), -.83 + .65 * sweep, -.08 - petSweep * sweep);
    vCoatFlow = normalMatrix * (mat3(skinMatrix) * flow);
  #else
    vCoatFlow = normalMatrix * vec3(position.x, position.y - .29, -.62);
  #endif
`;

// The fragment shader projects the interpolated comb direction onto the
// skin. The highlight peaks when a strand runs across the halfway vector
// between the viewer and the light. Two small shifts separate the glints
// from the broader, coat-colored reflection.
const fibers = /* glsl */ `
  {
    vec3 fiberColor = sqrt(max(diffuseColor.rgb, vec3(0.)));
    float keyCos = dot(petN, petKeyDirection);
    float wrap = saturate((keyCos + .21) * .83);
    vec3 sun = petSun * petVisibility;
    // The coat scatters light through its tips. On low retain only this
    // broad response and the existing mipmapped strand relief.
    outgoingLight += edge * (.033 + .119 * fiberColor)
      * (wrap * sun + (.28 + .23 * petN.y) * petFill);
    if (!petDiffuseFill) {
      vec3 flow = vCoatFlow - normal * dot(vCoatFlow, normal);
      float length2 = dot(flow, flow);
      // Fade through whorls where the comb direction is nearly normal.
      flow *= inversesqrt(max(.0001, length2));
      vec3 bisector = geometryViewDir + mat3(viewMatrix) * petKeyDirection;
      bisector *= inversesqrt(max(.0001, dot(bisector, bisector)));
      float across = saturate(dot(normal, bisector));
      float along = dot(flow, bisector);
      float relief = COAT_RELIEF;
      // Approximate sin(theta)^n near its peak. Smooth, short coats have
      // a narrower reflection than down. The wider return picks up pigment.
      vec2 tilt = along + across * (vec2(.086, -.175) + relief * .47);
      vec2 lobes = exp2(-tilt * tilt * mix(vec2(17., 6.), vec2(59., 15.), petSleekness));
      vec3 sheen = lobes.x * mix(.011, .018, petSleekness) + lobes.y * .030 * fiberColor;
      float mask = wrap * pow4(across) * smoothstep(.0, .09, length2);
      outgoingLight += sun * mask * sheen * (1. + 2.6 * relief);
    }
  }
`;

export function addCoat(shader, material) {
  if (material.name !== 'fur' && material.name !== 'wisp') return;
  // Only the skinned undercoat has a grain field. Reuse it for strand
  // variation without a fifth sample or a second UV set on the guard hairs.
  const mapped = material.name === 'fur' && shader.uniforms.petCoatScale;
  const scale = mapped?.value ?? material.userData.coatScale ?? 1;
  shader.uniforms.petSleekness = { value: Math.min(1, Math.max(0, (scale - .77) / .69)) };
  shader.uniforms.petSweep = { value: material.userData.uprightCoat ? .09 : .88 };
  // Lighting installs COAT_FINISH after the surface shader has supplied
  // its texture data. The matching varying declarations let the GPU blend
  // each triangle’s three comb directions across the pixels it covers.
  const varying = 'varying vec3 vCoatFlow;\n';
  shader.vertexShader = varying + 'uniform float petSweep;\n' + shader.vertexShader.replace('#include <skinnormal_vertex>', comb);
  shader.fragmentShader = varying + 'uniform float petSleekness;\n' +
    shader.fragmentShader.replace('/*COAT_FINISH*/',
      fibers.replace('COAT_RELIEF', mapped ? 'clamp(grain, -.15, .15)' : '0.'));
}
