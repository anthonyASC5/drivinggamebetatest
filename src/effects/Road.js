import * as T from 'three';
import { scanned, wear } from '../Textures.js';

// Asphalt from scans and a wear map. Height decides everything: aggregate that
// stands proud loses its paint first, low ground and potholes hold water, and
// only standing water mirrors the street.
export const roadUniforms = () => {
  const { map, normalMap, roughnessMap } = scanned('asphalt'), flat = new T.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
  flat.needsUpdate = true;
  return { roadC: { value: map ?? flat }, roadN: { value: normalMap ?? flat }, roadO: { value: roughnessMap ?? flat }, roadWear: { value: wear() ?? flat }, rainfall: { value: 0 } };
};
// Shared with the screen-space reflection pass, so both agree on what is wet.
export const roadLand = `
uniform sampler2D roadO,roadWear;
uniform float rainfall;
// x across the carriageway, y along it. Crossroads take the north-south view.
vec2 lane(vec2 w,float ew){
  vec2 q=ew>.5?w.yx:w;
  return vec2(mod(q.x+60.,120.)-60.,q.y+floor((q.x+60.)/120.)*17.3+ew*29.);
}
vec4 wearAt(vec2 w,float ew){return texture2D(roadWear,lane(w,ew)/vec2(30.,60.)+.5);}
float eastWest(vec2 w){return smoothstep(11.2,13.,abs(mod(w.x+60.,120.)-60.));}
vec4 wearing(vec2 w){
  float k=eastWest(w);
  return k<.001?wearAt(w,0.):k>.999?wearAt(w,1.):mix(wearAt(w,0.),wearAt(w,1.),k);
}
// Returns standing water and damp for a height above the lowest gutter.
vec2 water(vec4 worn,float height,vec2 w){
  float covered=step(abs(w.x),11.)*step(abs(w.y+60.),37.5);
  float ground=worn.r+(height-.5)*.17-worn.g*.34-worn.b*.07,level=.315+.11*rainfall-covered;
  return vec2(smoothstep(-.004,.034,level-ground),smoothstep(.17,-.01,ground-level));
}`;
const paint = `
float bar(float x,float half_,float soft){return 1.-smoothstep(half_-soft,half_+soft,abs(x));}
// Markings of one carriageway: q across and along, s how blurred by distance.
vec2 marks(vec2 q,float s){
  float x=abs(q.x),z=mod(q.y,120.)-60.,a=abs(z);
  float yellow=bar(x-.13,.052,s)*step(a,45.);
  float white=bar(x-10.,.08,s)*step(a,48.);
  white=max(white,bar(x-5.,.08,s)*step(a,41.8)*bar(mod(a+4.,8.)-4.,1.8,s));
  white=max(white,bar(mod(x+.775,1.55)-.775,.37,s)*step(x,9.8)*bar(a-47.,1.45,s));
  white=max(white,bar(a-44.,.2,s)*step(x,10.)*step(0.,q.x*z));
  return vec2(yellow,white);
}`;
export function roadSurface(shader, uniforms) {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader =
    'varying vec3 street;\n' +
    shader.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nstreet=(modelMatrix*vec4(position,1.)).xyz;');
  shader.fragmentShader =
    `varying vec3 street;
    uniform sampler2D mirrorMap,paving,roadC,roadN;
    uniform mat4 reflectionVP;
    uniform vec4 lampData[6];
    uniform float wetEnabled,sunUp,wave;
    vec2 roadGrad;float pool,damp;
    ${roadLand}${paint}
` +
    shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
      vec2 uv=street.xz;
      vec3 toEye=cameraPosition-street;
      float away=length(toEye),near_=1.-smoothstep(5.,16.,away);
      vec4 worn=wearing(uv);
      // Potholes have depth: slide the lookup along the view ray.
      if(near_>0.){
        uv-=toEye.xz/max(toEye.y,.35)*worn.g*.055*near_;
        worn=wearing(uv);
      }
      float ew=step(.5,eastWest(uv));
      vec3 packed_=texture2D(roadO,uv*.333).rgb;
      mat2 turned=mat2(.8,.6,-.6,.8);
      vec3 broad=texture2D(roadC,turned*uv*.071).rgb;
      float height=packed_.b;
      vec2 wetness=water(worn,height,uv);
      pool=wetness.x;damp=wetness.y;
      vec2 e=vec2(.06,0.);
      vec2 dip=vec2(wearAt(uv+e,ew).g-wearAt(uv-e,ew).g,wearAt(uv+e.yx,ew).g-wearAt(uv-e.yx,ew).g);
      vec2 bump=texture2D(roadN,uv*.333).xy*2.-1.;
      // Aggregate at arm's length: the same scan again, five times finer.
      vec2 fine=(texture2D(roadN,turned*uv*1.7).xy*2.-1.)*near_;
      roadGrad=bump*1.05+fine*.6+dip*1.5;
      vec3 stone=texture2D(roadC,uv*.333).rgb;
      stone*=1.05+2.1*dot(broad,vec3(.33));
      stone=mix(stone,stone*vec3(1.16,.98,.8)*(.62+.5*height),worn.g);
      stone*=(1.-.5*worn.a*(.45+.55*height))*(1.-.72*worn.b);
      // Thermoplastic lines, scuffed off the high stones and out of the ruts.
      float blur_=clamp(away*.0016,.006,.09);
      vec2 lines=max(marks(lane(uv,0.)-vec2(0.,floor((uv.x+60.)/120.)*17.3),blur_)*step(abs(mod(uv.x+60.,120.)-60.),11.),
        marks(lane(uv,1.)-vec2(0.,floor((uv.y+60.)/120.)*17.3+29.),blur_)*step(abs(mod(uv.y+60.,120.)-60.),11.));
      float left=smoothstep(.2,.55,1.12-.75*height-.55*broad.g*2.-worn.a*.42-worn.g*1.4-worn.b*1.2);
      float yellow_=lines.x*left,white_=lines.y*left,line_=max(yellow_,white_);
      vec3 coat=mix(vec3(.5,.485,.44),vec3(.56,.3,.035),step(white_,yellow_))*(.7+.5*height);
      diffuseColor.rgb=mix(stone*diffuse,coat,line_*.86);
      diffuseColor.rgb*=1.-.46*damp-.14*pool;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor=mix(clamp(.72+.3*packed_.g+(.5-height)*.12,.62,1.),.6,line_*.8);
      roughnessFactor=mix(roughnessFactor,.47,worn.a*.35);
      roughnessFactor=mix(mix(roughnessFactor,.44,damp),.055,pool);`,
      )
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=0.;')
      .replace(
        '#include <normal_fragment_maps>',
        `
      vec3 stir=texture2D(paving,uv*.05+wave*.004).rgb-.5;
      vec2 cell=fract(uv*2.)-.5;
      float ring=fract(wave*1.8+fract(sin(dot(floor(uv*2.),vec2(77.1,31.)))*561.));
      vec2 ripples=.012*sin(uv*7.+wave*1.4+stir.xy*9.)+rainfall*cell*sin(52.*(length(cell)-ring))*(1.-ring)*.5;
      roadGrad=mix(roadGrad*(1.-.35*damp),ripples,pool);
      normal=normalize(mat3(viewMatrix)*vec3(roadGrad.x,1.,roadGrad.y));`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
      vec3 eye=toEye/away;
      vec2 tile=abs(mod(uv+60.,120.)-60.);
      vec2 lamp=tile.x<tile.y?tile:tile.yx;
      float dist=length(vec2((lamp.x-8.4)*1.14,min(abs(lamp.y-28.),60.-lamp.y)*.62));
      float tunnel=step(abs(uv.x),11.)*step(abs(uv.y+60.),37.5);
      float farLamps=smoothstep(14.,27.,away);
      vec3 pools=vec3(.049,.027,.012)*exp(-dist*.39)*farLamps*(1.-sunUp)*(1.-tunnel);
      // Indirect bounce under the active lamps, including power interruptions.
      for(int i=0;i<6;i++){
        vec2 dx=lampData[i].xz-uv;
        pools+=abs(lampData[i].w)*vec3(.012,.009,.006)*exp(-dot(dx,dx)*.034);
      }
      outgoingLight=outgoingLight*(1.-.68*tunnel)+pools*(.35+dot(diffuseColor.rgb,vec3(3.4)))*(1.-.7*pool);
      if(wetEnabled>.01&&damp>.01){
        vec4 rc=reflectionVP*vec4(street,1.);
        vec2 at=rc.xy/rc.w*.5+.5;
        at+=roadGrad*mix(vec2(.03,.09),vec2(.12,.34),pool);
        vec2 o=vec2(.002,.014)*mix(1.,.12,pool);
        vec3 image=texture2D(mirrorMap,at).rgb*.4;
        image+=(texture2D(mirrorMap,at+o).rgb+texture2D(mirrorMap,at-o).rgb)*.3;
        float fade=smoothstep(0.,.04,min(at.y,1.-at.y))*(1.-smoothstep(26.,80.,away));
        float grazing=pow(1.-max(eye.y,0.),4.);
        outgoingLight=mix(outgoingLight,image,(pool*(.05+.8*grazing)+(1.-pool)*damp*damp*.11*grazing)*fade*wetEnabled);
      }
      #include <opaque_fragment>`,
      );
}
