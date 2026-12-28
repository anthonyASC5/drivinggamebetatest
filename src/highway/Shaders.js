import * as T from 'three';
import { roadUniforms } from '../effects/Road.js';
import { scanned } from '../Textures.js';
import { LANE } from './Track.js';

// Highway surfaces. Uniforms are shared, so weather and time of day reach every
// material at once without touching any of them.
export const POSTS = 50, LAMP_D = -1.95;
export const shared = {
  wet: { value: 0 }, rainfall: { value: 0 }, night: { value: 1 }, clock: { value: 0 }, haze: { value: 0 },
  mirrorMap: { value: null }, reflectionVP: { value: new T.Matrix4() }, mirrorOn: { value: 0 },
  lampData: { value: Array.from({ length: 6 }, () => new T.Vector4()) },
  carInverse: { value: new T.Matrix4() }, drift: { value: new T.Vector3() }, sunward: { value: new T.Vector3(0, 1, 0) }, dusk: { value: 0 },
};
// Headlights come back off paint and reflectors towards the driver, so the
// return is judged from the car's own beam.
const beam = `
uniform mat4 carInverse;
float beamed(vec3 at){
  vec3 q=(carInverse*vec4(at,1.)).xyz;
  float ahead=-q.z-2.;
  if(ahead<=0.)return 0.;
  float off=abs(q.x)/(2.2+ahead*.3);
  return exp(-off*off*1.4)*smoothstep(0.,7.,ahead)*exp(-ahead*.014)*step(abs(q.y),9.);
}`;
// Lamps stand every fifty metres down the median; between the six that are real
// lights, their pools are worked out from the distance along the road.
const pools = `
float lampPool(float s,float d){
  float along=abs(mod(s,${POSTS}.)-${POSTS / 2}.);
  return exp(-along*along*.0052)*exp(-abs(d)*.052);
}`;
export function roadMaterial() {
  const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  m.userData.surface = null;
  const uniforms = { ...roadUniforms(), ...shared };
  m.customProgramCacheKey = () => 'expressway';
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    // lane: metres right of the left edge line, metres along, width of the open
    // lanes, width of the extra lane. deck: tunnel cover and kind of road.
    shader.vertexShader =
      'attribute vec4 lane;attribute vec2 deck;varying vec4 vLane;varying vec2 vDeck;varying vec3 street;\n' +
      shader.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nstreet=(modelMatrix*vec4(position,1.)).xyz;vLane=lane;vDeck=deck;');
    shader.fragmentShader =
      `varying vec4 vLane;varying vec2 vDeck;varying vec3 street;
uniform sampler2D mirrorMap,roadC,roadN,roadO,roadWear;
uniform mat4 reflectionVP;
uniform vec4 lampData[6];
uniform float wet,rainfall,night,clock,mirrorOn;
vec2 roadGrad;float pool,damp,retro;
${beam}${pools}
float bar(float x,float half_,float soft){return 1.-smoothstep(half_-soft,half_+soft,abs(x));}
` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      vec2 q=vLane.xy;
      float d=q.x,s=q.y,wide=vLane.z,extra=vLane.w,cover=vDeck.x,kind=vDeck.y;
      vec3 toEye=cameraPosition-street;
      float away=length(toEye),near_=1.-smoothstep(5.,18.,away);
      vec2 uv=vec2(d,s)/3.;
      vec3 packed_=texture2D(roadO,uv).rgb;
      float height=packed_.b;
      vec4 worn=texture2D(roadWear,vec2(d/30.,s/60.));
      vec4 other=texture2D(roadWear,vec2(d/50.+.37,s/100.));
      vec3 broad=texture2D(roadC,vec2(d,s)/20.+.3).rgb;
      // Two polished tracks per lane, worn by everything that went before.
      float inLane=(fract(d/${LANE})-.5)*${LANE},track=exp(-pow((abs(inLane)-.84)/.3,2.))*step(0.,d)*step(d,wide+extra);
      // Resurfaced panels: whole lanes relaid in a darker mix, with sealed joints.
      vec2 slab=vec2(floor(d/${LANE}),floor(s/75.));
      float relaid=step(.72,fract(sin(dot(slab,vec2(12.7,78.2)))*4375.5));
      float seam=max(bar(mod(s+37.5,75.)-37.5,.03,.01+away*.002),0.)*.6;
      // Wandering cracks, filled with black sealant.
      float crack=smoothstep(.055,.0,abs(texture2D(roadC,vec2(d,s*.6)/30.).g-.5*texture2D(roadC,vec2(d*.6,s)/60.+.5).g-.105))*smoothstep(.45,.75,other.r);
      float tar=max(seam,crack*.55*(1.-smoothstep(30.,90.,away)));
      // Shallow ground, held by the camber: water gathers in the tracks and at the edges.
      float ground=worn.r*.55+other.r*.45+(height-.5)*.15-track*.06-worn.g*.12;
      float edge=max(smoothstep(1.2,.0,d+1.6),smoothstep(wide+extra+.7,wide+extra+2.5,d));
      float level=mix(.02,.475,wet)*(1.-cover)+edge*.07*wet;
      pool=smoothstep(-.015,.035,level-ground)*(1.-cover)*step(.02,wet);
      damp=clamp(wet*1.15*(1.-cover*.93),0.,1.);
      vec2 fine=(texture2D(roadN,uv*5.).xy*2.-1.)*near_;
      roadGrad=(texture2D(roadN,uv).xy*2.-1.)*1.05+fine*.6;
      vec3 stone=texture2D(roadC,uv).rgb*(1.05+2.1*dot(broad,vec3(.33)));
      stone=mix(stone,vec3(dot(stone,vec3(.33)))*vec3(1.06,1.,.95),.4)*mix(1.12,.66,relaid);
      stone*=1.-.2*track-.42*worn.a*(.4+.6*height)*(1.-relaid*.5);
      stone=mix(stone,vec3(.008),tar*.85);
      // Paint and tape. Lines fade out rather than alias when far away.
      float blur_=clamp(away*.0017,.006,.11),far_=clamp(away*.0011,0.,.12);
      float white=0.,yellow=0.;
      if(kind<1.5){
        yellow=bar(d,.065+far_*.4,blur_);
        float id=floor(d/${LANE}+.5),line=d-id*${LANE};
        float dash=bar(mod(s,12.)-6.,1.6,.02+away*.004);
        white=bar(line,.06+far_*.4,blur_)*dash*step(.5,id)*step(id*${LANE},wide-1.5);
        float open=smoothstep(.35,.5,extra);
        white=max(white,bar(d-wide,.07+far_*.4,blur_)*mix(1.,bar(mod(s,4.)-2.,.6,.03+away*.004),open));
        white=max(white,bar(d-wide-extra,.07+far_*.4,blur_)*open);
        // Raised reflectors sit between the dashes.
        float stud=bar(line,.055+far_*.35,blur_*.6)*bar(mod(s+6.,12.)-6.,.05+away*.0035,.02+away*.002)*step(.5,id)*step(id*${LANE},wide-1.5);
        retro=stud*2.6;
      }else{
        white=bar(abs(d)-3.6,.06+far_*.4,blur_);
        yellow=bar(abs(d)-.12,.05+far_*.4,blur_)*step(2.5,kind);
        retro=0.;
      }
      float left=smoothstep(.12,.5,1.1-.62*height-worn.a*.35-other.r*.45-track*.12);
      white*=left;yellow*=left;
      float line_=max(white,yellow);
      vec3 coat=mix(vec3(.52,.51,.47),vec3(.58,.33,.03),step(white,yellow))*(.74+.42*height);
      diffuseColor.rgb=mix(stone*diffuse,coat,line_*.88);
      retro+=line_*(.55+.45*height);
      diffuseColor.rgb*=1.-.44*damp-.14*pool;`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `float roughnessFactor=mix(clamp(.74+.28*packed_.g+(.5-height)*.12,.64,1.),.58,line_*.8);
      roughnessFactor=mix(roughnessFactor,.5,max(track*.5,worn.a*.3));
      roughnessFactor=mix(roughnessFactor,.36,tar);
      roughnessFactor=mix(mix(roughnessFactor,.4,damp),.06,pool);`,
        )
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=0.;')
        .replace(
          '#include <normal_fragment_maps>',
          `
      vec2 cell=fract(vec2(d,s)*2.)-.5;
      float ring=fract(clock*1.8+fract(sin(dot(floor(vec2(d,s)*2.),vec2(77.1,31.)))*561.));
      vec2 ripples=.01*sin(vec2(d,s)*7.+clock*1.4)+rainfall*cell*sin(52.*(length(cell)-ring))*(1.-ring)*.5*near_;
      roadGrad=mix(roadGrad*(1.-.35*damp),ripples,pool);
      vec3 roadUp=normalize(cross(dFdx(street),dFdy(street)));
      roadUp*=sign(roadUp.y);
      normal=normalize(mat3(viewMatrix)*normalize(roadUp+vec3(roadGrad.x,0.,roadGrad.y)));`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      vec3 eye=toEye/away;
      float albedo=.35+dot(diffuseColor.rgb,vec3(3.4)),farLamps=smoothstep(12.,34.,away);
      vec3 glow=vec3(.088,.056,.03)*lampPool(s,d+${(-LAMP_D).toFixed(2)})*farLamps*night*step(kind,1.5);
      for(int i=0;i<6;i++){
        vec2 dx=lampData[i].xz-street.xz;
        glow+=abs(lampData[i].w)*vec3(.012,.009,.006)*exp(-dot(dx,dx)*.034);
      }
      // Under cover there is no sky: the strip lights do all the work.
      vec3 strips=diffuseColor.rgb*vec3(1.2,1.08,.9)*(.8+.2*cos(s*.785))*.62;
      outgoingLight=outgoingLight*mix(1.,mix(.55,.1,1.-night),cover)+strips*cover+glow*albedo*(1.-.7*pool)*(1.-cover);
      outgoingLight+=mix(vec3(1.,.97,.9),vec3(1.,.62,.1),step(white,yellow)*step(.01,yellow))*retro*beamed(street)*(.16+.5*night)*(1.-.5*damp);
      float mirror_=max(damp,cover*.5);
      if(mirrorOn>.01&&mirror_>.01){
        vec4 rc=reflectionVP*vec4(street,1.);
        vec2 at=rc.xy/rc.w*.5+.5;
        at+=roadGrad*mix(vec2(.03,.09),vec2(.1,.3),pool);
        vec2 o=vec2(.002,.014)*mix(1.,.12,pool);
        vec3 image=texture2D(mirrorMap,at).rgb*.4+(texture2D(mirrorMap,at+o).rgb+texture2D(mirrorMap,at-o).rgb)*.3;
        float fade=smoothstep(0.,.04,min(at.y,1.-at.y))*(1.-smoothstep(40.,130.,away));
        float grazing=pow(1.-max(dot(eye,roadUp),0.),4.);
        outgoingLight=mix(outgoingLight,image,(pool*(.05+.8*grazing)+(1.-pool)*mirror_*mirror_*.26*grazing)*fade*mirrorOn);
      }
      #include <opaque_fragment>`,
        );
  };
  return m;
}

// Concrete, steel and stone along the road. Swept walls carry metres in their
// UVs; instanced blocks are tiled by their own size.
export function surface(color, { key = 'concrete', scale = 0.4, relief = 1.1, kind = 'concrete', cover = 0, pooled = 0, ...options } = {}) {
  const { map, normalMap, roughnessMap } = key ? scanned(key) : {};
  const mean = { concrete: [0.107, 0.081, 0.058], paving: [0.218, 0.179, 0.135], asphalt: [0.09, 0.085, 0.08] }[key];
  const m = new T.MeshStandardMaterial({ color, map: map ?? null, normalMap: normalMap ?? null, roughnessMap: roughnessMap ?? null, roughness: 0.95, ...options });
  if (map && mean) m.color.multiply(new T.Color(...mean.map((v) => 0.5 / v)));
  m.normalScale.setScalar(relief);
  m.userData.surface = kind;
  m.customProgramCacheKey = () => 'verge' + scale + cover + pooled;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { night: shared.night, wet: shared.wet });
    shader.vertexShader =
      'varying float along,above;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
      along=uv.x;above=uv.y;
      vec2 tile=uv*${scale.toFixed(3)};
      #ifdef USE_INSTANCING
        vec3 size=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        tile*=vec2(abs(normal.x)>.65?size.z:size.x,abs(normal.y)>.65?size.z:size.y);
        tile+=instanceMatrix[3].xz*.31;
      #endif
      #ifdef USE_MAP
        vMapUv=tile;
      #endif
      #ifdef USE_NORMALMAP
        vNormalMapUv=tile;
      #endif
      #ifdef USE_ROUGHNESSMAP
        vRoughnessMapUv=tile;
      #endif`,
      );
    shader.fragmentShader =
      `varying float along,above;uniform float night,wet;${pools}\n` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `${
          cover
            ? `float strip=.78+.22*cos(along*.785);
        outgoingLight=outgoingLight*mix(.12,.55,night)+diffuseColor.rgb*vec3(1.15,1.02,.84)*strip*${cover.toFixed(2)}*(.5+.5*smoothstep(.2,5.,above));`
            : ''
        }${pooled ? `outgoingLight+=diffuseColor.rgb*vec3(.62,.4,.22)*lampPool(along,3.)*night*${pooled.toFixed(2)};` : ''}
        #include <opaque_fragment>`,
      );
  };
  return m;
}

// Open water: two scales of drifting swell, Fresnel against the real sky and
// the lights of the far shore drawn out into streaks.
export function waterMaterial() {
  const m = new T.MeshStandardMaterial({ color: 0x0b1f26, roughness: 0.1, metalness: 0 });
  m.userData.surface = null;
  m.userData.exact = true;
  const uniforms = { ...shared };
  m.customProgramCacheKey = () => 'bay';
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'varying vec3 seaAt;\n' + shader.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nseaAt=(modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader =
      `varying vec3 seaAt;uniform vec3 drift,sunward;uniform float clock,night,dusk;
vec3 swell(vec2 p,float t,float far_){
  // Eight trains of waves; short ones die away with distance.
  vec2 g=vec2(0.);float f=.09,a=.16;
  for(int i=0;i<8;i++){
    float k=float(i)*2.399+.6;vec2 dir=vec2(cos(k),sin(k));
    float w=1.-smoothstep(.25,1.2,f*far_*.006);
    g+=dir*cos(dot(p,dir)*f+t*sqrt(9.8*f)*.8+float(i)*1.7)*a*w;
    f*=1.63;a*=.86;
  }
  return normalize(vec3(-g.x*.36,1.,-g.y*.36));
}
` +
      shader.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          `vec2 sea=seaAt.xz+drift.xz;
      float reach_=length(cameraPosition-seaAt);
      vec3 waveN=swell(sea,clock,reach_);
      normal=normalize(mat3(viewMatrix)*waveN);`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `float gust=.5+.5*sin(seaAt.x*.013+drift.x*.013+clock*.11)*sin((seaAt.z+drift.z)*.009-clock*.07);
      float roughnessFactor=mix(.07,.24,gust)+.12*smoothstep(80.,900.,length(cameraPosition-seaAt));`,
        )
        .replace(
          '#include <opaque_fragment>',
          `vec3 eyeW=normalize(cameraPosition-seaAt);
      float facing=max(dot(eyeW,waveN),.02),fres=.02+.98*pow(1.-facing,5.);
      // Deeper paths swallow the red first.
      vec3 body=vec3(.012,.055,.062)*exp(-vec3(3.2,1.1,.8)*(1.-facing))*(1.1-night*.96);
      vec3 up=reflect(-eyeW,waveN);
      float h=max(up.y,0.);
      vec3 day_=mix(vec3(.62,.8,1.02),vec3(.12,.36,.82),1.-exp(-h*5.)),dark=mix(vec3(.02,.026,.04),vec3(.002,.004,.01),1.-exp(-h*6.));
      vec3 seen=mix(day_,dark,night);
      seen=mix(seen,vec3(1.5,.62,.24)*exp(-h*3.),dusk*.7*(.4+.6*max(dot(normalize(up.xz+1e-4),normalize(sunward.xz+1e-4)),0.)));
      // City lights: columns by bearing, each shivering with the swell.
      float bearing=atan(up.x,up.z)*46.,col=floor(bearing),seedL=fract(sin(col*91.7)*4731.3);
      float streak=smoothstep(.5,.05,abs(fract(bearing)-.5))*step(.5,seedL)*exp(-h*13.)*smoothstep(.0,.02,h);
      vec3 hue=seedL>.9?vec3(.9,.16,.1):seedL>.7?vec3(.55,.75,1.):vec3(1.,.66,.3);
      seen+=hue*streak*night*1.15;
      float glint=pow(max(dot(up,normalize(sunward)),0.),220.)*(1.-night);
      outgoingLight=mix(body,seen,fres)+vec3(1.,.86,.62)*glint*3.+reflectedLight.directSpecular*.6;
      #include <opaque_fragment>`,
        );
  };
  return m;
}
