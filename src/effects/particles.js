import * as T from 'three';
import { reconstruction } from './depth.js';

export function particles(uniforms, car, s, hdr) {
  const g = new T.BufferGeometry(),
    seeds = new Float32Array(8000 * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  g.setAttribute('position', new T.BufferAttribute(seeds, 3));
  const controls = new T.Vector4();
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: T.AdditiveBlending,
    uniforms: {
      ...uniforms,
      vehicle: { value: car.root.matrixWorld },
      exhaust: { value: car.exhaust },
      effects: { value: controls },
      trail: { value: 0 },
    },
    vertexShader: `
    uniform float clock,speed,trail;
    uniform vec4 effects;
    uniform mat4 vehicle;
    uniform vec3 exhaust;
    uniform vec2 resolution;
    varying float dist,alpha,kind;
    varying vec3 tint;
    void main(){
      vec3 seed=position,local;
      kind=seed.x;
      float t=fract(clock*(1.7+seed.z)+seed.y);
      tint=vec3(.56,.72,1.);
      float size=.08;
      if(kind<.41){
        local=vec3((kind<.205?-1.:1.)*(.92+t*seed.z*.55),.08+sin(3.14*t)*seed.z*.49,1.81+t*1.54);
        alpha=effects.x*smoothstep(2.,28.,speed)*.025*sin(t*3.14);
        size=.035+t*.11;
        // At highway speed the wheels leave a long, thinning veil instead of a puff.
        if(trail>.5){
          float out1=fract(seed.y*17.3+seed.z*5.1)-.5;
          local=vec3((kind<.205?-1.:1.)*(.86+t*.35)+out1*(.22+t*1.5),.06+t*(.12+seed.z*1.05),1.7+t*(4.+seed.z*4.5));
          alpha=effects.x*smoothstep(8.,45.,speed)*.0085*(1.-t)*smoothstep(0.,.08,t);
          size=.05+t*.42;
        }
      }else if(kind<.46){
        float side=kind<.435?-1.:1.;
        float port=exhaust.x>0.?(seed.y<.5?-.057:.057):0.;
        local=vec3(side*exhaust.x+port+(fract(kind*40.)-.5)*.075,exhaust.y+(seed.z-.5)*.086,exhaust.z+t*(.22+seed.z*.56));
        alpha=effects.y*(1.-t);
        tint=mix(vec3(.15,.52,2.),vec3(4.,.66,.04),t);
        size=.105*(1.-t);
      }else if(kind<.67){
        local=vec3((kind-.565)*165.,seed.z*6.+sin(clock+seed.x*72.)*.38,6.-fract(seed.y+clock*.015)*42.);
        alpha=effects.z*.13;
        size=.023;
      }else{
        local=vec3((kind-.835)*95.,fract(seed.z-clock*1.3)*12.,5.-seed.y*35.);
        alpha=effects.w*.15;
        size=.24;
      }
      vec4 p=viewMatrix*vehicle*vec4(local,1.);
      dist=-p.z;
      if(alpha<.001||dist<.45){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;}
      gl_Position=projectionMatrix*p;
      gl_PointSize=clamp(resolution.y*size/dist,1.,kind>.67?23.:kind<.41&&trail>.5?80.:31.);
    }`,
    fragmentShader:
      reconstruction +
      `
    uniform vec2 resolution;
    varying float dist,alpha,kind;
    varying vec3 tint;
    void main(){
      vec2 p=gl_PointCoord*2.-1.;
      if(kind>.67)p.x=p.x*8.+p.y;
      float fade=max(0.,1.-dot(p,p));
      float z=linearZ(texture2D(depths,gl_FragCoord.xy/resolution).r);
      gl_FragColor=vec4(tint,alpha*fade*fade*smoothstep(0.,.25,z-dist));
    }`,
  });
  const points = new T.Points(g, mat);
  points.frustumCulled = false;
  const group = new T.Scene();
  group.add(points);
  return {
    // On the highway spray needs a wet road, and rain stops at the tunnel mouth.
    draw(renderer, camera, sky) {
      controls.set(s.spray ? (sky ? sky.wet * 2.6 * sky.open : 1) : 0, s.sparks ? car.state.flare * 5 : 0, +s.dust, sky ? sky.rain * sky.open : +s.rain);
      mat.uniforms.trail.value = sky ? 1 : 0;
      g.setDrawRange(0, Math.min(s.count, hdr ? 8000 : 2000));
      if (!s.count) return;
      renderer.autoClear = false;
      renderer.render(group, camera);
      renderer.autoClear = true;
    },
    dispose() {
      g.dispose();
      mat.dispose();
    },
  };
}
