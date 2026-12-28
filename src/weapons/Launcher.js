import * as T from 'three';

// Forty-millimetre grenades: a lobbed shell, a fireball, and splash damage that
// falls away with distance.
const SHOTS = 6,
  PUFFS = 26;
export function launcher(scene, nav, sound, flash) {
  const brass = new T.MeshStandardMaterial({ color: 0xb08a3c, metalness: 0.9, roughness: 0.35 });
  const shape = new T.LatheGeometry([[0, 0.055], [0.012, 0.045], [0.02, 0.02], [0.02, -0.035], [0.017, -0.045], [0, -0.045]].map(([r, z]) => new T.Vector2(r, z)), 28).rotateX(-Math.PI / 2);
  const fire = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { clock: { value: 0 } },
    vertexShader: `attribute vec4 seed;uniform float clock;varying vec2 v;varying float age,heat;
      void main(){v=uv*2.-1.;age=clock-seed.w;heat=fract(seed.x*7.3);
      float i=float(gl_InstanceID);vec3 r=normalize(fract(sin(vec3(i+1.,i+3.,i+7.)*seed.x)*4373.)-.5);r.y=abs(r.y)*.9+.15;
      float reach=1.-exp(-age*7.);vec3 p=r*reach*(1.1+heat*2.1);p.y+=age*(heat>.55?1.3:.2);
      vec4 q=modelViewMatrix*vec4(p,1.);q.xy+=position.xy*(heat>.55?1.1+age*2.6:.5+reach*1.5);
      gl_Position=age>1.9||age<0.?vec4(2.):projectionMatrix*q;}`,
    fragmentShader: `varying vec2 v;varying float age,heat;void main(){
      float d=length(v),n=.5+.5*sin(v.x*5.+heat*40.)*sin(v.y*6.-heat*23.+age*3.);
      float a=smoothstep(1.,.15,d+n*.28);
      if(heat>.55){float f=smoothstep(1.9,.2,age)*smoothstep(0.,.12,age);gl_FragColor=vec4(vec3(.045,.04,.037)+vec3(.9,.25,.04)*exp(-age*6.),a*.62*f);}
      else{float f=exp(-age*4.6);gl_FragColor=vec4(mix(vec3(3.4,.7,.05),vec3(9.,5.6,2.),smoothstep(.7,0.,d+age*1.4))*f,a*min(1.,f*1.8));}}`,
  });
  const quad = new T.PlaneGeometry(1, 1);
  const pool = Array.from({ length: SHOTS }, () => {
    const shell = new T.Mesh(shape, brass);
    shell.layers.set(1);
    shell.visible = false;
    scene.add(shell);
    const g = new T.InstancedBufferGeometry();
    g.index = quad.index;
    g.attributes = { ...quad.attributes };
    g.instanceCount = PUFFS;
    const seed = new T.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4);
    g.setAttribute('seed', seed);
    const cloud = new T.Mesh(g, fire);
    cloud.frustumCulled = false;
    cloud.visible = false;
    cloud.renderOrder = 3;
    scene.add(cloud);
    return { shell, cloud, seed, v: new T.Vector3(), live: false, life: 0, burn: 9 };
  });
  const ray = new T.Ray(), step = new T.Vector3();
  let clock = 0, next = 0, glow = 0;
  const lightAt = new T.Vector3();
  return {
    shoot(from, direction, blast) {
      const o = pool[next++ % SHOTS];
      o.shell.position.copy(from);
      o.v.copy(direction).multiplyScalar(blast.speed ?? 33);
      o.v.y += 1.6;
      Object.assign(o, { live: true, life: 0, blast });
      o.shell.visible = true;
    },
    get flying() {
      return pool.filter((o) => o.live).length;
    },
    // `strikes(point)` says whether a shell has met something alive.
    update(dt, strikes, burst) {
      clock += dt;
      fire.uniforms.clock.value = clock;
      for (const o of pool) {
        if (!o.live) {
          if (o.cloud.visible && (o.burn += dt) > 2) o.cloud.visible = false;
          continue;
        }
        o.life += dt;
        o.v.y -= 9.8 * dt;
        step.copy(o.v).multiplyScalar(dt);
        const len = step.length(), p = o.shell.position;
        ray.set(p, step.clone().normalize());
        const free = nav.distance(ray, len + 0.05);
        const ground = nav.floor(p.x, p.z) + 0.03;
        p.addScaledVector(ray.direction, Math.min(len, Math.max(0, free - 0.03)));
        o.shell.lookAt(step.copy(p).sub(o.v));
        if (free > len && p.y > ground && o.life < 4 && !strikes(p)) continue;
        o.live = o.shell.visible = false;
        o.cloud.position.copy(p).setY(Math.max(p.y, ground) + 0.2);
        for (let i = 0; i < PUFFS; i++) o.seed.setXYZW(i, 1 + Math.random() * 9 + i, 0, 0, clock);
        // One seed for the whole cloud keeps each puff on its own heading.
        o.seed.needsUpdate = true;
        o.cloud.visible = true;
        o.burn = 0;
        glow = 1;
        lightAt.copy(o.cloud.position).setY(o.cloud.position.y + 1);
        sound('boom', p);
        burst(o.cloud.position, o.blast);
      }
      if (glow > 0) {
        glow = Math.max(0, glow - dt * 2.6);
        flash.position.copy(lightAt);
        flash.intensity = Math.max(flash.intensity, glow * glow * 260);
        flash.distance = 18;
        if (!glow) flash.distance = 8;
      }
    },
    reset() {
      for (const o of pool) o.live = o.shell.visible = o.cloud.visible = false;
      glow = 0;
    },
  };
}
