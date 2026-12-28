import * as T from 'three';
import { shared } from './Shaders.js';

// One ring of particles for everything that flies off a car. A particle is
// written once, at birth; the vertex shader carries it from there.
const MAX = 2400;
export function effects(scene) {
  const g = new T.BufferGeometry(), at = new Float32Array(MAX * 3), go = new Float32Array(MAX * 4), look = new Float32Array(MAX * 4), life = new Float32Array(MAX * 2).fill(-99);
  g.setAttribute('position', new T.BufferAttribute(at, 3).setUsage(T.DynamicDrawUsage));
  g.setAttribute('go', new T.BufferAttribute(go, 4).setUsage(T.DynamicDrawUsage));
  g.setAttribute('look', new T.BufferAttribute(look, 4).setUsage(T.DynamicDrawUsage));
  g.setAttribute('life', new T.BufferAttribute(life, 2).setUsage(T.DynamicDrawUsage));
  // Alpha of zero adds light; alpha above it covers what is behind.
  const m = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    uniforms: { now: { value: 0 }, tall: { value: 1080 }, night: shared.night },
    vertexShader: `attribute vec4 go,look;attribute vec2 life;uniform float now,tall,night;varying vec4 tint;varying float hot,spin;
void main(){
  float t=now-life.x,u=t/life.y;
  if(t<0.||u>=1.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;return;}
  float kind=floor(look.w),size=fract(look.w)*10.;
  float drag=kind<.5?1.2:kind<1.5?1.9:.5;
  vec3 p=position+go.xyz*(1.-exp(-drag*t))/drag+vec3(0.,go.w*.5*t*t,0.);
  vec4 v=viewMatrix*vec4(p,1.);
  float dist=max(.4,-v.z);
  gl_Position=projectionMatrix*v;
  hot=kind<.5?1.:0.;
  spin=fract(life.x*37.)*6.28;
  gl_PointSize=clamp(tall*size*(kind<1.5&&kind>.5?.4+2.4*u:1.)/dist,kind<.5?1.6:1.,260.);
  float a=kind<.5?1.-u:kind<1.5?.3*(1.-u)*smoothstep(0.,.12,u):1.-u*u;
  vec3 c=look.rgb*(kind<.5?mix(1.,.35,u):mix(1.,.16,night));
  tint=vec4(c*a,kind<.5?0.:a)*smoothstep(.5,2.5,dist);
}`,
    fragmentShader: `varying vec4 tint;varying float hot,spin;
void main(){
  vec2 q=gl_PointCoord*2.-1.;
  float r=dot(q,q);
  if(r>1.)discard;
  float lump=.75+.25*sin(q.x*4.+spin)*sin(q.y*5.-spin);
  gl_FragColor=tint*(hot>.5?exp(-r*3.5):(1.-r)*(1.-r)*lump);
}`,
  });
  const points = new T.Points(g, m);
  points.frustumCulled = false;
  points.layers.set(1);
  points.renderOrder = 5;
  scene.add(points);
  let next = 0, now = 0, dirty = false;
  function emit(x, y, z, vx, vy, vz, fall, r, gr, b, kind, size, last) {
    const i = next++ % MAX;
    at.set([x, y, z], i * 3);
    go.set([vx, vy, vz, fall], i * 4);
    look.set([r, gr, b, kind + Math.min(0.99, size / 10)], i * 4);
    life.set([now, last], i * 2);
    dirty = true;
  }
  const j = (n) => (Math.random() - 0.5) * 2 * n;
  return {
    sparks(p, vx, vz, count, up = 3) {
      for (let i = 0; i < count; i++) {
        const k = 0.35 + Math.random() * 0.7, hot = Math.random();
        emit(p.x + j(0.3), p.y + 0.25 + Math.random() * 0.4, p.z + j(0.3), vx * k + j(5), Math.random() * up + 0.6, vz * k + j(5), -9.8, 7, 2.6 + hot * 2.2, 0.5 + hot, 0, 0.03 + Math.random() * 0.04, 0.35 + Math.random() * 0.7);
      }
    },
    dust(p, vx, vz, count, tone = 0.45, size = 0.9) {
      for (let i = 0; i < count; i++) emit(p.x + j(0.5), p.y + 0.15, p.z + j(0.5), vx * 0.5 + j(1.4), 0.5 + Math.random() * 1.2, vz * 0.5 + j(1.4), 0.2, tone, tone * 0.96, tone * 0.9, 1, size * (0.6 + Math.random() * 0.7), 0.8 + Math.random() * 1.3);
    },
    debris(p, vx, vz, count) {
      for (let i = 0; i < count; i++) emit(p.x + j(0.6), p.y + 0.5, p.z + j(0.6), vx * (0.4 + Math.random() * 0.6) + j(4), 1.5 + Math.random() * 4, vz * (0.4 + Math.random() * 0.6) + j(4), -9.8, 0.08, 0.08, 0.09, 2, 0.05 + Math.random() * 0.09, 1 + Math.random() * 0.6);
    },
    // Water thrown up behind the wheels of anything moving on a wet road.
    mist(p, vx, vz, amount) {
      emit(p.x + j(0.8), p.y + 0.25, p.z + j(0.8), vx * 0.62 + j(0.8), 0.9 + Math.random(), vz * 0.62 + j(0.8), -0.6, 0.62, 0.68, 0.76, 1, 0.8 + amount, 0.7 + Math.random() * 0.5);
    },
    smoke(p) {
      emit(p.x, p.y, p.z, 3 + j(0.6), 3.4, 1.4 + j(0.6), 0.1, 0.3, 0.29, 0.29, 1, 8.5, 9);
    },
    update(t, tall) {
      now = m.uniforms.now.value = t;
      m.uniforms.tall.value = tall;
      if (dirty) for (const k in g.attributes) g.attributes[k].needsUpdate = true;
      dirty = false;
    },
    rebase(x, z) {
      for (let i = 0; i < MAX; i++) {
        at[i * 3] -= x;
        at[i * 3 + 2] -= z;
      }
      dirty = true;
    },
    clear() {
      life.fill(-99);
      dirty = true;
    },
    dispose() {
      points.removeFromParent();
      g.dispose();
      m.dispose();
    },
  };
}
