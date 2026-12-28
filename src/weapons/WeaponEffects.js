import { lightingFixtures } from '../graphics.js';
import * as T from 'three';
export function effects(scene, gun) {
  const flash = new T.Mesh(
    new T.PlaneGeometry(0.52, 0.52),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      uniforms: { life: { value: 0 } },
      vertexShader:
        'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 v;uniform float life;void main(){float d=length(v)*(1.+.3*sin(atan(v.y,v.x)*9.+life*7.));gl_FragColor=vec4(mix(vec3(6.,1.4,.06),vec3(9.,8.,5.),1.-smoothstep(.03,.3,d)),life*pow(max(0.,1.-d),3.));}`,
    }),
  );
  gun.add(flash);
  flash.position.set(0, 0.095, -0.72);
  const light = lightingFixtures.flash();
  scene.add(light);
  scene.userData.flash = light;
  const n = 32,
    g = new T.InstancedBufferGeometry(),
    quad = new T.PlaneGeometry(1, 1);
  g.index = quad.index;
  g.attributes = { ...quad.attributes };
  g.instanceCount = n * 24;
  for (const [name, size] of [
    ['origin', 3],
    ['eventData', 2],
  ])
    g.setAttribute(
      name,
      new T.InstancedBufferAttribute(new Float32Array(n * size).fill(-50), size, false, 24),
    );
  let t = 0,
    slot = 0,
    life = 0;
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { clock: { value: 0 } },
    vertexShader: `
 attribute vec3 origin;attribute vec2 eventData;uniform float clock;varying vec2 v;varying float age,kind;
 void main(){v=uv*2.-1.;kind=eventData.y;age=clock-eventData.x;
 float i=float(gl_InstanceID);vec3 r=fract(sin(vec3(i,i+2.,i+5.))*4843.)-.5;
 vec3 p=origin+r*age*(kind==0.?1.:3.);p.y+=age*(kind==0.?1.:1.3-age*4.);
 vec4 q=modelViewMatrix*vec4(p,1.);q.xy+=position.xy*(kind==0.||kind==3.?.12+age*.53:kind==2.?.075:.035);
 gl_Position=age>.72?vec4(2.):projectionMatrix*q;}`,
    fragmentShader: `varying vec2 v;varying float age,kind;void main(){
 float a=max(0.,1.-dot(v,v))*(1.-age/.72);
 vec3 color=kind==4.?vec3(.65,.88,1.):kind==0.?vec3(.26):kind==2.?vec3(.47,.007,.003):kind==3.?vec3(.33,.3,.27):vec3(6.,2.,.31);
 gl_FragColor=vec4(color,kind==0.||kind==3.?1.-exp(-a*.087):a);}`,
  });
  const burst = new T.Mesh(g, mat);
  burst.frustumCulled = false;
  scene.add(burst);
  function emit(p, k) {
    let { origin, eventData } = g.attributes;
    origin.setXYZ(slot, p.x, p.y, p.z);
    eventData.setXY(slot, t, k);
    origin.needsUpdate = eventData.needsUpdate = true;
    slot = (slot + 1) % n;
  }
  return {
    emit,
    fire(weapon, pistol, height = 0.09, out = -0.5, strength = 1) {
      weapon.add(flash);
      flash.position.set(0, height, out - 0.03);
      life = strength;
      flash.rotation.z = Math.random() * 6;
      flash.scale.setScalar((pistol ? 1.48 : 0.75) + Math.random() * 0.6);
      flash.getWorldPosition(light.position);
      emit(light.position, 0);
    },
    update(dt) {
      t += dt;
      mat.uniforms.clock.value = t;
      life = Math.max(0, life - dt * 14);
      flash.visible = life > 0;
      flash.material.uniforms.life.value = life;
      light.intensity = life * 13;
    },
  };
}
