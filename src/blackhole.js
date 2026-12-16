// A full-screen lens over the live 3D scene. Use inverse mappings so a single
// sample can represent a long strand of scenery without gaps between pixels.
export const blackHole = /* glsl */ `
  uniform sampler2D frame;
  uniform float u;
  uniform float aspect;
  varying vec2 screenUV;

  float hash(vec2 p) {
    vec3 h=fract(p.xyx*vec3(.1031,.1030,.0973));
    h+=dot(h,h.yzx+33.33);
    return fract((h.x+h.y)*h.z);
  }

  float field(vec2 p) {
    vec2 i=floor(p), f=fract(p);
    f*=f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
               mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }

  // A dot's footprint broadens with the bend in the light ray. Dim it by
  // the same factor so small stars don't flicker on a low resolution phone.
  float stars(vec2 p) {
    vec2 cell=floor(p);
    float seed=hash(cell);
    vec2 offset=.2+.6*vec2(hash(cell+17.),hash(cell-5.));
    vec2 delta=fract(p)-offset;
    float width=.018+.038*seed;
    float footprint=max(width,.53*length(fwidth(p)));
    float glow=max(0.,1.-length(delta)/footprint);
    return smoothstep(.45,1.,seed)*glow*glow*width/footprint;
  }

  // Coordinates in the tilted disk plane. Stretch noise into orbiting gas
  // filaments, with the hot inner edge running faster than the outer bands.
  vec3 gas(vec2 plane, float time, float footprint) {
    float r=length(plane);
    if(r>13. || r<1.) return vec3(0.);
    float spin=time/(.95+.13*r*r);
    // Mirror the noise domain at the seam of atan. A full orbit then
    // arrives at the same texture coordinates as the previous turn.
    float angle=atan(abs(plane.y),plane.x)+spin;
    vec2 orbit=vec2(r,angle);
    float plume=field(orbit*vec2(2.8,2.));
    float thread=field(orbit*vec2(8.5,4.)+plume);
    float heat=.22+1.3*plume*plume+.68*mix(thread*thread,.3,smoothstep(.08,.20,footprint));
    // Remove fine rings as soon as their spacing approaches two pixels.
    float bands=pow(.5+.5*sin(52.*r+angle*4.+5.*plume),4.);
    heat+=.74*mix(bands,.27,smoothstep(.028,.06,footprint));
    float fall=max(0.,r-2.31);
    float ring=smoothstep(2.11,2.39,r)*exp(-.63*fall);
    ring+=.53*exp(-abs(r-2.39)*7.);
    ring*=1.-smoothstep(10.,13.,r);
    // A mild blue shift on the approaching limb makes it hotter and
    // brighter. The far limb trails off in amber and deep red.
    float approach=.5-.5*plane.x/r;
    vec3 color=mix(vec3(1.,.17,.02),vec3(1.,.64,.31),approach);
    color.gb*=.57+.43*exp(-fall*.96);
    return color*ring*heat*(.79+2.95*approach);
  }

  void main() {
    // Work in screen heights to keep the shadow round at every aspect.
    vec2 size=vec2(aspect,1.);
    vec2 origin=vec2(.5,.55);
    vec2 p=(screenUV-origin)*size;
    float d=max(.0001,length(p));
    vec2 ray=p/d;
    float form=smoothstep(.035,.32,u);
    float pull=smoothstep(.10,.79,u);
    float plunge=smoothstep(.755,.94,u);
    float radius=.002+.157*form+.045*pull+1.42*plunge*plunge;

    // Trace a draining shell backwards. Neighboring radii near the shadow
    // read nearly the same source radius. Their large angular shear draws
    // both fighters into thin spirals before the outer arena follows.
    float sink=.81*pull;
    float source=pow(d*d*d+sink*sink*sink,1./3.);
    float twist=1.28*sink*sink/(d*d+.034+.13*sink*sink);
    float c=cos(twist), s=sin(twist);
    vec2 uv=origin+mat2(c,-s,s,c)*ray*source/size;
    vec2 edge=min(uv,1.-uv);
    float arena=1.-smoothstep(.32,.67,u);
    arena*=mix(1.,smoothstep(0.,.093,min(edge.x,edge.y)),smoothstep(.12,.36,u));
    vec3 scene=texture2D(frame,uv).rgb;
    vec2 sky=p-ray*(1.31*radius*radius/d);
    float skyLight=stars(sky*53.)+1.6*stars(sky*22.);
    float fog=field(sky*4.6)+.45*field(sky*13.);
    vec3 space=vec3(.0008,.0017,.0043)*fog*fog+vec3(.56,.74,1.)*skyLight;
    vec3 image=mix(space,scene,arena);

    // Approximate the two paths from the far side of the disk. The direct
    // image bows over the shadow and the inverted image curls underneath.
    // Each distorted ray lands on the same orbit as the foreground strip.
    vec2 q=mat2(.998,-.063,.063,.998)*p/radius;
    float r=max(.001,length(q));
    float shadow=smoothstep(.993,1.006,r);
    float tilt=.074;
    float time=13.*u;
    float pixel=length(fwidth(q))*.707;
    vec3 disk=vec3(0.);
    if(r<13.) {
      if(r>.99) {
        float bend=.53*q.y/(r*r*r);
        float scale=tilt+bend;
        if(q.y>=0. || scale<0.) {
          vec2 plane=vec2(tilt*q.x,q.y)/max(abs(scale),.001);
          if(q.y<0.) plane.x=-plane.x;
          disk+=gas(plane,time,pixel*min(2./abs(scale),12.))*(q.y<0. ? .4 : 1.)*shadow;
        }
      }
      if(q.y<0.) {
        // The camera crosses the near lip as the shadow grows. Let the
        // foreground ribbon disappear before the rest of the sky is gone.
        float nearSide=1.-smoothstep(.79,.87,u);
        disk+=nearSide*gas(vec2(q.x,q.y/tilt),time,pixel/tilt);
      }
    }

    // A narrow photon ring stays sharp within a broader halo of hot dust.
    float delta=abs(r-1.);
    float rim=1.82*exp(-delta*154.)+.27*exp(-delta*26.);
    float haze=.14*exp(-delta*2.7)+.32*exp(-abs(q.y)*4.1-.42*abs(q.x));
    haze*=mix(.006,1.,smoothstep(.84,1.39,r));
    vec3 emission=disk+vec3(1.,.62,.31)*rim+vec3(1.,.26,.054)*haze;
    image*=mix(1.,shadow,form);
    image=1.-(1.-image)*exp(-emission*form);
    image*=1.-smoothstep(.817,.92,u);
    gl_FragColor=vec4(image,1.);
    #include <colorspace_fragment>
  }
`;
