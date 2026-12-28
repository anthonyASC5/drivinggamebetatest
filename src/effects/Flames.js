import { lightingFixtures } from '../graphics.js';
import * as T from 'three';

// Fire is real geometry: each blaze is a cluster of dense, closed tongues whose
// vertices are folded into ridges by rising noise. The fragment stage tears hard
// edged holes near the tips, so silhouettes stay crisp at any distance.
const TONGUES = 11,
  NEAR = 7,
  EMBERS = 46,
  PUFFS = 9;
const noise = `
  float hash(vec3 p){p=fract(p*.3183099+vec3(.1,.2,.3));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
  float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
    return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
      mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
  float ridge(vec3 p){return 1.-abs(2.*noise(p)-1.);}`;

function tongue() {
  const around = 40,
    up = 64,
    p = [],
    index = [];
  for (let j = 0; j <= up; j++)
    for (let i = 0; i <= around; i++) p.push(i / around, j / up, 0);
  for (let j = 0; j < up; j++)
    for (let i = 0; i < around; i++) {
      const a = j * (around + 1) + i,
        b = a + around + 1;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setIndex(index);
  return g;
}
export function flames(scene) {
  const fires = [],
    clock = { value: 0 };
  const g = tongue(),
    max = TONGUES * NEAR;
  // base.xyz and width, then height, lean, seed and heat.
  const base = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4),
    form = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4);
  g.setAttribute('base', base);
  g.setAttribute('form', form);
  g.instanceCount = 0;
  const body = new T.Mesh(
    g,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { clock },
      vertexShader: `
      attribute vec4 base,form;uniform float clock;
      varying vec3 at,local;varying float height,heat,seed;
      ${noise}
      vec3 flame(float turn,float h){
        float a=turn*6.2831853,t=clock*(1.9+.35*fract(form.z*7.1));
        // Swell above the fuel, then taper to a whipping point.
        float r=pow(max(0.,1.-h),.82)*(.52+1.25*sqrt(h)*(1.-h));
        vec3 q=vec3(cos(a)*1.25,h*form.x*1.35-t*1.55,sin(a)*1.25)+form.z*13.;
        float folds=ridge(q)*.62+ridge(q*2.17+4.)*.27+ridge(q*4.6)*.11;
        r*=.5+folds*(.62+.75*h);
        vec2 whip=vec2(noise(vec3(form.z*5.,h*2.1-t*.95,1.))-.5,noise(vec3(4.,h*2.1-t*.95,form.z*5.))-.5);
        float reach=.86+.28*noise(vec3(form.z*9.,t*1.7,2.));
        return vec3(cos(a)*r*base.w+whip.x*h*h*form.x*.95+form.y*h*h,
          h*form.x*reach,sin(a)*r*base.w+whip.y*h*h*form.x*.95);
      }
      void main(){
        height=position.y;heat=form.w;seed=form.z;
        local=flame(position.x,position.y);
        vec4 p=viewMatrix*vec4(base.xyz+local,1.);
        at=p.xyz;gl_Position=projectionMatrix*p;
      }`,
      fragmentShader: `
      uniform float clock;varying vec3 at,local;varying float height,heat,seed;
      ${noise}
      void main(){
        vec3 q=vec3(local.xz*5.2,local.y*3.1-clock*4.4).xzy+seed*7.;
        float lick=ridge(q)*.6+ridge(q*2.3)*.28+noise(q*6.1)*.12;
        // A hard threshold leaves clean, separated licks instead of a soft fade.
        if(lick<smoothstep(.22,1.02,height)*.98)discard;
        vec3 n=normalize(cross(dFdx(at),dFdy(at)));
        float facing=abs(dot(n,normalize(at)));
        float temperature=clamp(heat+facing*.52-height*.92+(lick-.55)*.75,0.,1.);
        vec3 color=mix(vec3(.75,.035,.004),vec3(3.4,.52,.025),smoothstep(.02,.34,temperature));
        color=mix(color,vec3(6.2,2.35,.2),smoothstep(.3,.66,temperature));
        color=mix(color,vec3(9.,6.4,2.5),smoothstep(.66,.98,temperature));
        // Blue, oxygen-rich roots.
        color+=vec3(.05,.24,1.1)*(1.-smoothstep(0.,.07,height))*(1.-facing);
        gl_FragColor=vec4(color,1.);
      }`,
    }),
  );
  body.frustumCulled = false;
  body.layers.set(1);
  scene.add(body);

  // Embers and smoke are camera-facing quads driven entirely by their seeds.
  function sprites(count, options, vertex, fragment) {
    const quad = new T.PlaneGeometry(1, 1),
      sg = new T.InstancedBufferGeometry();
    sg.index = quad.index;
    sg.setAttribute('position', quad.attributes.position);
    const root = new T.InstancedBufferAttribute(new Float32Array(count * NEAR * 4), 4);
    sg.setAttribute('root', root);
    sg.instanceCount = 0;
    const mesh = new T.Mesh(
      sg,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { clock },
        ...options,
        vertexShader: `attribute vec4 root;uniform float clock;varying vec2 v;varying float life,id;${noise}
          vec3 rnd(float i){return fract(sin(vec3(i,i+2.3,i+5.1))*4843.13);}void main(){v=position.xy*2.;id=float(gl_InstanceID);${vertex}}`,
        fragmentShader: `varying vec2 v;varying float life,id;${noise}void main(){${fragment}}`,
      }),
    );
    mesh.frustumCulled = false;
    mesh.layers.set(1);
    scene.add(mesh);
    return { mesh, root, geometry: sg, count };
  }
  const embers = sprites(
      EMBERS,
      { blending: T.AdditiveBlending },
      `vec3 r=rnd(id);life=fract(clock*(.28+r.x*.42)+r.y);
      vec3 p=root.xyz+vec3(r.x-.5,0.,r.z-.5)*root.w*1.3;
      p.y+=life*(2.2+r.z*3.4)*root.w;
      p.xz+=(vec2(noise(vec3(id,life*4.,1.)),noise(vec3(2.,id,life*4.)))-.5)*life*2.8;
      vec4 q=viewMatrix*vec4(p,1.);q.xy+=position.xy*(.018+.022*r.y)*(1.-life*.6);gl_Position=projectionMatrix*q;`,
      `if(abs(v.x)+abs(v.y)>1.)discard;gl_FragColor=vec4(vec3(8.,2.3,.25)*(1.-life),1.-life);`,
    ),
    smoke = sprites(
      PUFFS,
      {},
      `vec3 r=rnd(id+40.);life=fract(clock*.13+mod(id,${PUFFS}.)/${PUFFS}.);
      vec3 p=root.xyz+vec3(r.x-.5,1.3+life*6.4,r.z-.5)*root.w;p.x+=life*life*2.4;
      float a=r.y*6.28+life;mat2 m=mat2(cos(a),sin(a),-sin(a),cos(a));
      vec4 q=viewMatrix*vec4(p,1.);q.xy+=m*position.xy*root.w*(1.+life*3.6);gl_Position=projectionMatrix*q;`,
      `float d=length(v),n=noise(vec3(v*2.4,id+life*2.))*.65+noise(vec3(v*6.,id))*.35;
      float a=smoothstep(1.,.25,d+n*.55)*sin(life*3.1416)*.36;gl_FragColor=vec4(vec3(.018,.016,.015)+vec3(.24,.06,.01)*pow(1.-life,6.),a);`,
    );
  smoke.mesh.renderOrder = 2;
  embers.mesh.renderOrder = 3;
  const lights = [0, 1].map(() => {
    const l = lightingFixtures.fire();
    scene.add(l);
    return l;
  });
  const order = [];
  return {
    fires,
    add(position, size = 1, spread = 0.6, length = spread) {
      const fire = { p: position, size, seeds: [], range: 0, enabled: true };
      for (let i = 0; i < TONGUES; i++) {
        // The first tongues are tall and central. Later ones crowd the edges.
        const a = i * 2.39996 + Math.random() * 0.5,
          r = Math.sqrt(i / TONGUES);
        fire.seeds.push({
          x: Math.cos(a) * r * spread,
          z: Math.sin(a) * r * length,
          w: size * (0.34 - 0.17 * r) * (0.85 + Math.random() * 0.3),
          h: size * (1.95 - 1.15 * r) * (0.8 + Math.random() * 0.4),
          lean: (Math.random() - 0.35) * 0.3 * size,
          seed: Math.random() * 10,
          heat: 0.62 - 0.2 * r,
        });
      }
      fires.push(fire);
      return fire;
    },
    update(t, camera, hidden = false) {
      clock.value = t % 600;
      order.length = 0;
      if (!hidden)
        for (const f of fires) {
          f.range = f.p.distanceToSquared(camera.position);
          if (f.enabled && f.range < 130 * 130) order.push(f);
        }
      order.sort((a, b) => a.range - b.range);
      const count = Math.min(NEAR, order.length);
      let n = 0;
      for (let k = 0; k < count; k++) {
        const f = order[k];
        for (const s of f.seeds) {
          base.setXYZW(n, f.p.x + s.x, f.p.y, f.p.z + s.z, s.w);
          form.setXYZW(n++, s.h, s.lean, s.seed, s.heat);
        }
        for (const set of [embers, smoke])
          for (let i = 0; i < set.count; i++) set.root.setXYZW(k * set.count + i, f.p.x, f.p.y, f.p.z, f.size);
      }
      g.instanceCount = n;
      base.needsUpdate = form.needsUpdate = true;
      for (const set of [embers, smoke]) {
        set.geometry.instanceCount = count * set.count;
        set.root.needsUpdate = true;
      }
      body.visible = embers.mesh.visible = smoke.mesh.visible = count > 0;
      lights.forEach((l, i) => {
        const f = order[i];
        l.intensity = f
          ? 30 * f.size * (0.8 + 0.13 * Math.sin(t * 13 + i * 3) + 0.12 * Math.sin(t * 23.7 + i)) *
            T.MathUtils.smoothstep(130 - Math.sqrt(f.range), 0, 30)
          : 0;
        if (f) l.position.set(f.p.x, f.p.y + 1.1 * f.size, f.p.z);
      });
    },
  };
}
