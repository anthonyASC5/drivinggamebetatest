import * as T from 'three';
import { atmosphere, reconstruction } from './depth.js';

export function noiseVolume() {
  // Trilinear lookup interpolates the eight surrounding random lattice values.
  const values = new Uint8Array(64 ** 3);
  let seed = 3812;
  for (let i = 0; i < values.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) | 0;
    values[i] = seed >>> 24;
  }
  const t = new T.Data3DTexture(values, 64, 64, 64);
  t.format = T.RedFormat;
  t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping;
  t.minFilter = t.magFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export const clouds =
  reconstruction +
  atmosphere +
  `
precision highp sampler3D;
uniform sampler3D volume;
uniform vec3 drift;
uniform float lightning,base,top,wind,clock,coverage,cloudDensity;
uniform int steps,lights;
varying vec2 vUv;
float value(vec3 p){return texture(volume,p/64.).r;}
float density(vec3 p,bool detail){
  float h=(p.y-base)/(top-base);
  float profile=smoothstep(0.,.18,h)*(1.-smoothstep(.57,1.,h));
  p.xz+=drift.xz;
  p.x+=clock*wind;
  vec3 q=p*.009;
  float cover=value(q*.48)*.52+value(q)*.31+value(q*2.1)*.17;
  float erode=detail?value(q*5.)*.14+value(q*12.)*.08+value(q*27.)*.035:.127;
  return smoothstep(.24,.62,cover+coverage-.53-erode)*profile*cloudDensity;
}
void main(){
  vec3 ray=direction(vUv),origin=cameraWorld[3].xyz;
  gl_FragColor=vec4(0.);
  if(ray.y<.045)return;
  float a=(base-origin.y)/ray.y,b=min(6800.,(top-origin.y)/ray.y);
  float opaque=texture2D(depths,vUv).r;
  if(opaque<1.)b=min(b,length(viewAt(vUv,opaque)));
  if(a>b)return;
  float ds=(b-a)/float(steps);
  float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  float trans=1.,mu=dot(ray,lightDir),g=.52;
  float hg=(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5);
  vec3 sum=vec3(0.);
  for(int i=0;i<48;i++){
    if(i>=steps||trans<.018)break;
    vec3 p=origin+ray*(a+(float(i)+jitter)*ds);
    float rho=density(p,true);
    if(rho<.002)continue;
    float optical=0.;
    for(int j=1;j<=6;j++){
      if(j>lights)break;
      optical+=density(p+lightDir*float(j)*53.,false)*.61;
    }
    float extinction=exp(-rho*ds*.014);
    vec3 sun=mix(vec3(.019,.021,.03),vec3(2.2,2.1,1.94),day);
    vec3 ambient=mix(vec3(.002,.005,.011),vec3(.46,.59,.82),day)*(.56+(p.y-base)/(top-base));
    sum+=trans*(1.-extinction)*(ambient+lightning*vec3(.6,.72,1.)+sun*exp(-optical)*(.29+.134*hg));
    trans*=extinction;
  }
  gl_FragColor=vec4(sum,1.-trans)*smoothstep(.045,.17,ray.y);
}`;
