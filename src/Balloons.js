import * as T from 'three';

const { PI, sin, cos, atan2, min } = Math;
const { smoothstep } = T.MathUtils;

// Two fans of five. The front balloon bears a paw print.
// Offset from bunch center, radius, inflation delay and colors for each side.
const bunch = [
  [-0.272, 0.36, -0.47, 0.281, 0.033, 0xffae09, 0xff547c],
  [0.283, 0.342, -0.48, 0.297, 0.048, 0xa74dff, 0xffb212],
  [-0.497, -0.079, -0.266, 0.303, 0.021, 0x14d5f6, 0x9351ff],
  [0.502, -0.065, -0.27, 0.294, 0.011, 0xff7731, 0x00e7ad],
  [0, 0, 0.015, 0.369, 0, 0xff2257, 0x147cff],
];

function balloons() {
  // Turn a pear-shaped profile including the little knot and folded neck.
  const profile = [[0, -1.36], [0.153, -1.36], [0.073, -1.24],
    [0.115, -1.218], [0.104, -1.161], [0.072, -1.14]];
  for (let i = 1; i <= 18; i++) {
    const a = (i * PI) / 18;
    profile.push([sin(a) * (1 - 0.165 * cos(a)), -1.16 * cos(a)]);
  }
  const geo = new T.LatheGeometry(profile.map(([x, y]) => new T.Vector2(x, y)), 26);
  // Simulate light passing through colored latex, with a bright window
  // reflection that slides over the surface as the bundle sways.
  const mat = new T.ShaderMaterial({
    vertexShader: `
      varying vec3 N, V, tint, local;
      varying float printed;
      void main() {
        mat4 m = modelMatrix * instanceMatrix;
        vec4 p = m * vec4(position, 1.);
        N = mat3(m) * normal;
        V = cameraPosition - p.xyz;
        tint = instanceColor;
        printed = gl_InstanceID % 5 == 4 ? 1. : 0.;
        local = position;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: `
      varying vec3 N, V, tint, local;
      varying float printed;
      float stamp(vec2 p) {
        p.x = abs(p.x);
        float pad = min(length((p - vec2(.128,-.212))*vec2(1.,1.19))-.219,
                        length((p - vec2(0.,-.074))*vec2(1.,.87))-.216);
        float toe = min(length((p - vec2(.145,.278))*vec2(1.,.73))-.112,
                        length((p - vec2(.388,.111))*vec2(1.,.79))-.102);
        return 1. - smoothstep(-.016,.016,min(pad,toe));
      }
      void main() {
        vec3 n = normalize(N), v = normalize(V);
        float facing = clamp(dot(n,v),0.,1.);
        float soft = .5 + .5*dot(n,vec3(-.41,.69,.59));
        vec3 base = tint;
        if (printed > .5 && local.z > 0.) base = mix(tint,vec3(1.,.952,.828),stamp(local.xy));
        vec3 c = base * (.26 + .6*soft + .28*facing);
        c += vec3(.038,.017,.01)*pow(max(0.,-n.y),3.);
        c += (.19+.23*base) * pow(1.-facing,3.);
        vec3 g = reflect(-v,n);
        if (g.z > 0.) {
          float d = length((g.xy-vec2(-.66,.60))*vec2(1.6,.85));
          c += .79*(1.-smoothstep(.094,.155,d)) + .15*exp(-24.*d*d);
          c += .68*(1.-smoothstep(.023,.068,length(g.xy-vec2(-.52,.74))));
        }
        gl_FragColor = vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.InstancedMesh(geo, mat, 2 * bunch.length);
  for (let i = 0; i < mesh.count; i++)
    mesh.setColorAt(i, new T.Color(bunch[i % bunch.length][i < bunch.length ? 5 : 6]));
  mesh.frustumCulled = false;
  return mesh;
}

// Thin flat ribbons remain legible on mobile. One dynamic strip per string,
// all submitted in a single draw. The curves straighten as the pets lift off.
function strings(count) {
  const segments = 12;
  const geo = new T.BufferGeometry();
  const positions = new T.BufferAttribute(new Float32Array(count * (segments + 1) * 6), 3);
  const indices = [];
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < segments; j++) {
      const k = (i * (segments + 1) + j) * 2;
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  geo.setIndex(indices);
  geo.setAttribute('position', positions.setUsage(T.DynamicDrawUsage));
  const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({ color: 0xffe9b3, side: T.DoubleSide }));
  mesh.frustumCulled = false;
  function tie(i, start, end, slack, radius) {
    for (let j = 0; j <= segments; j++) {
      const v = j / segments;
      const k = (i * (segments + 1) + j) * 2;
      const x = start.x + (end.x - start.x) * v + slack * sin(PI * v);
      const y = start.y + (end.y - start.y) * v;
      const z = start.z + (end.z - start.z) * v;
      positions.setXYZ(k, x - radius, y, z);
      positions.setXYZ(k + 1, x + radius, y, z);
    }
  }
  return { mesh, tie, positions };
}

export function createProp() {
  const group = new T.Group();
  const air = balloons(), cords = strings(air.count);
  group.name = 'Birthday balloons';
  group.add(air, cords.mesh);
  const pose = new T.Object3D(), anchor = new T.Vector3(), neck = new T.Vector3();
  air.instanceMatrix.setUsage(T.DynamicDrawUsage);
  function update(u, actors, halfWidth) {
    group.visible = u > 0.12 && u < 0.98;
    if (!group.visible) return;
    const taut = smoothstep(u, 0.28, 0.434);
    const width = min(1, halfWidth * 0.475);
    for (let side = 0; side < 2; side++) {
      const { x, y, z, size } = actors[side];
      anchor.set(x, y + 0.85 * size, z - 0.104);
      const sway = (0.065 + 0.085 * taut) * sin(u * 15 + side * 2.6);
      for (let j = 0; j < bunch.length; j++) {
        const i = side * bunch.length + j;
        const [dx, dy, dz, r, delay] = bunch[j];
        const fill = smoothstep(u, 0.12 + delay, 0.42);
        const bob = sin(i * 2.76 + u * 19);
        const radius = r * fill * (1 + 0.065 * sin(fill * PI));
        const spread = fill * (sway + dx * width + 0.029 * bob);
        const rise = fill * (y + 2.27 + dy + 0.044 * bob - anchor.y);
        pose.position.set(anchor.x + spread, anchor.y + rise, anchor.z + fill * (dz - 0.217));
        pose.rotation.set(-0.086, 0.11 * bob, -0.76 * atan2(spread, rise));
        pose.scale.setScalar(radius);
        pose.updateMatrix();
        air.setMatrixAt(i, pose.matrix);
        neck.set(0, -1.211, 0).applyMatrix4(pose.matrix);
        const slack = fill * (1 - 0.89 * taut) * (0.133 * bob + 0.091 * dx);
        cords.tie(i, anchor, neck, slack, 0.0073 * fill);
      }
    }
    air.instanceMatrix.needsUpdate = cords.positions.needsUpdate = true;
  }
  return { group, update };
}
