import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { baked, noise } from './Cast.js';

// A flooded back street: balconies, dead neon, telegraph poles and weather.
export function random(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
// Boxes and tubes gathered by material, with texture laid on by the metre.
export function kit() {
  const parts = {}, m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), p = new T.Vector3(), one = new T.Vector3(1, 1, 1);
  let frame = new T.Matrix4();
  const put = (kind, g, x, y, z, rx, ry, rz) => {
    g = g.index ? g.toNonIndexed() : g;
    g.applyMatrix4(m.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), one).premultiply(frame));
    const { position, normal, uv } = g.attributes;
    for (let i = 0; i < position.count; i++) {
      const a = Math.abs(normal.getX(i)), b = Math.abs(normal.getY(i)), c = Math.abs(normal.getZ(i));
      const u = a > b && a > c ? position.getZ(i) : position.getX(i), v = b > a && b > c ? position.getZ(i) : position.getY(i);
      uv.setXY(i, u / 2.6, v / 2.6);
    }
    (parts[kind] ??= []).push(g);
  };
  return {
    frame(next) { frame = next; },
    box(kind, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) { put(kind, new T.BoxGeometry(w, h, d), x, y, z, rx, ry, rz); },
    rod(kind, x, y, z, r, l, rx = 0, rz = 0, sides = 7) { put(kind, new T.CylinderGeometry(r, r, l, sides), x, y, z, rx, 0, rz); },
    // A cable sagging between two points.
    wire(kind, a, b, sag, r = 0.012) {
      const mid = a.clone().lerp(b, 0.5).setY((a.y + b.y) / 2 - sag * 2);
      put(kind, new T.TubeGeometry(new T.QuadraticBezierCurve3(a, mid, b), 14, r, 4), 0, 0, 0, 0, 0, 0);
    },
    build(materials) {
      const g = new T.Group();
      for (const [kind, list] of Object.entries(parts)) {
        const o = new T.Mesh(mergeGeometries(list), materials[kind]);
        o.name = kind;
        g.add(o);
      }
      return g;
    },
  };
}
function house(k, rnd, width, floors, brick) {
  const bay = width / Math.max(2, Math.round(width / 3.1)), n = Math.round(width / bay), H = 3.15, top = floors * H + 0.5, wall = brick ? 'brick' : 'plaster';
  k.box('dark', width / 2, top / 2, -2.2, width - 0.1, top, 3.6);
  for (let f = 0; f <= floors; f++) k.box(wall, width / 2, f * H + (f ? 0.2 : 0.25), 0, width, f ? 0.95 : 0.5, 0.5);
  for (let i = 0; i <= n; i++) k.box(wall, i * bay, top / 2, 0, i % n ? 0.95 : 1.2, top, 0.56);
  for (let f = 0; f < floors; f++) {
    const balcony = f > 0 && rnd() < 0.55, y = f * H + 0.68, h = H - 1.0;
    if (balcony) {
      // Slab, brackets, rail and rusted bars.
      k.box('plaster', width / 2, y - 0.35, 0.85, width * 0.94, 0.16, 1.4);
      k.box('rust', width / 2, y + 0.72, 1.5, width * 0.94, 0.05, 0.05);
      k.box('rust', width / 2, y - 0.16, 1.5, width * 0.94, 0.04, 0.04);
      for (let x = width * 0.04; x < width * 0.96; x += 0.17) if (rnd() > 0.07) k.box('rust', x, y + 0.27, 1.5, 0.018, 0.9, 0.018, rnd() < 0.08 ? 0.3 : 0, 0, rnd() < 0.08 ? 0.25 : 0);
      for (let i = 0; i <= n; i++) k.box('rust', Math.min(width * 0.965, Math.max(width * 0.035, i * bay)), y + H * 0.4, 1.48, 0.06, H, 0.06);
    }
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * bay, w = bay - 0.95, roll = rnd();
      k.box(roll < 0.05 ? 'lit' : 'glass', x, y + h / 2, -0.2, w, h, 0.04);
      k.box('trim', x, y + h / 2, -0.13, 0.07, h, 0.08);
      k.box('trim', x, y + h * 0.62, -0.13, w, 0.07, 0.08);
      k.box('plaster', x, y - 0.03, 0.3, w + 0.24, 0.1, 0.22);
      if (f === 0) {
        k.box('rust', x, y + h / 2, 0.02, w, h, 0.05);
        for (let s = 0.08; s < h; s += 0.14) k.box('rust', x, y + s, 0.06, w, 0.03, 0.05);
      } else if (roll > 0.62) {
        for (let b = 0; b < 4; b++) if (rnd() > 0.2) k.box('wood', x, y + 0.25 + b * h * 0.24, 0.02, w + 0.16, 0.2, 0.04, 0, 0, (rnd() - 0.5) * 0.35);
      } else if (roll > 0.42) {
        for (const s of [-1, 1]) k.box('wood', x + s * (w * 0.5 + 0.12), y + h / 2, 0.36, 0.06, h, w * 0.46, 0, s * (0.2 + rnd() * 0.7), 0);
      }
      if (rnd() < 0.16 && f) {
        k.box('trim', x + w * 0.2, y + 0.3, 0.52, 0.75, 0.52, 0.5);
        k.rod('rust', x + w * 0.2, y + 0.3, 0.79, 0.2, 0.03, Math.PI / 2, 0, 14);
      }
    }
  }
  k.box(wall, width / 2, top + 0.18, 0.12, width + 0.3, 0.34, 0.95);
  for (let x = 0.4; x < width; x += 0.9) if (rnd() > 0.24) k.box(wall, x, top + 0.55 + rnd() * 0.16, 0, 0.88, 0.45 + rnd() * 0.4, 0.4, 0, 0, (rnd() - 0.5) * 0.05);
  k.rod('rust', width - 0.5, top / 2, 0.42, 0.06, top);
  k.rod('rust', 0.55, top / 2, 0.4, 0.045, top);
  for (let i = 0; i < 3; i++) {
    const x = 1 + rnd() * (width - 2), h = 1.4 + rnd() * 2.6;
    k.rod('trim', x, top + h / 2, -0.8, 0.025, h);
    k.box('trim', x, top + h * 0.8, -0.8, 0.9, 0.025, 0.025);
  }
  if (rnd() < 0.5) {
    k.rod('wood', width * 0.6, top + 2.4, -1.6, 1.1, 2, 0, 0, 14);
    for (const s of [-1, 1]) k.box('trim', width * 0.6 + s * 0.7, top + 0.8, -1.4, 0.09, 1.8, 0.09);
  }
}
// Lightning is shared: the sky, the fog, the rain and the wet road all see it.
export const sky = (shared, freeway) => new T.Mesh(
  new T.SphereGeometry(150, 40, 24),
  new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false,
    uniforms: { ...shared, moon: { value: new T.Vector3(0.258, 0.43, -1).normalize() } },
    vertexShader: 'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 dir;uniform float time,flash;uniform vec3 moon,bolt;${baked}
void main(){
  vec3 d=normalize(dir);
  float up=max(d.y,.0);
  vec2 p=d.xz/(up+.16);
  float drift=time*.012;
  float a=fbm(p*1.15+vec2(drift,drift*.4)),b=fbm(p*2.6-vec2(drift*1.6,0.)+a*1.7);
  float cover=smoothstep(.4,.66,a*.55+b*.5);
  float m=clamp(dot(d,moon),0.,1.);
  float disc=smoothstep(.99958,.9997,m),craters=.72+.28*fbm(d.xy*62.);
  float halo=pow(m,24.)*.3+pow(m,260.)*.85;
  vec3 low=vec3(.005,.012,.016),high=vec3(.03,.075,.09);
  vec3 c=mix(low,high*1.5,smoothstep(.25,.75,b))*(.25+1.2*(1.-cover));
  float edge=smoothstep(.2,.55,a)*smoothstep(.95,.45,a);
  c+=vec3(.26,.46,.52)*halo*(.35+edge*1.5)*(1.-cover*.6);
  c+=vec3(1.5,1.75,1.72)*disc*craters*(1.-smoothstep(.45,.9,cover));
  c*=smoothstep(-.02,.3,up)*.85+.15;
  float near=pow(clamp(dot(d,normalize(bolt)),0.,1.),7.);
  c+=vec3(.26,.43,.54)*flash*(near*1.5+.12)*(.25+b*1.5);
  c+=vec3(.05,.012,.012)*exp(-up*7.)*${freeway ? '.4' : '1.'};
  gl_FragColor=vec4(c,1.);
}`,
  }),
);
// Sheets of falling water, drawn as thin quads leaning with the wind.
export function rain(shared, count, spread, lean = 0.1, haste = 0) {
  const g = new T.InstancedBufferGeometry(), seeds = new Float32Array(count * 4), rnd = random(77);
  for (let i = 0; i < seeds.length; i++) seeds[i] = rnd();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 4));
  g.instanceCount = count;
  const o = new T.Mesh(g, new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    uniforms: { ...shared, spread: { value: new T.Vector3(...spread) }, eye: { value: new T.Vector3() } },
    vertexShader: `attribute vec4 seed;uniform float time;uniform vec3 spread,eye;uniform float tall;varying float a;varying vec2 q;varying vec3 w;
void main(){
  vec3 p=(seed.xyz-.5)*spread;
  p.y=mod(seed.y*spread.y-time*(9.+seed.w*5.),spread.y)-1.;
  p.z=mod(seed.z*spread.z+time*${haste.toFixed(1)},spread.z)-spread.z+1.;
  p.xz+=eye.xz;
  float len=.28+seed.w*.34;
  vec3 dir=normalize(vec3(${lean.toFixed(3)}+.05*(seed.x-.5),-1.,${(haste * 0.05).toFixed(3)}));
  vec4 v=viewMatrix*vec4(p-dir*position.y*len,1.);
  float dist=-v.z;
  // Never thinner than a pixel; fainter instead, or it breaks into dots.
  float px=dist*1.7/(projectionMatrix[1][1]*tall),wide=.0022;
  v.x+=position.x*max(wide,px);
  gl_Position=projectionMatrix*v;
  a=smoothstep(.5,1.6,dist)*(.4+.6*seed.w)/(1.+dist*.05)*min(1.,.35+wide/px);q=vec2(position.x,position.y);w=p;
}`,
    fragmentShader: `uniform float flash;uniform vec3 glow;varying float a;varying vec2 q;varying vec3 w;
void main(){float f=a*sin(q.y*3.14)*(1.-q.x*q.x);gl_FragColor=vec4((vec3(.1,.17,.2)*(1.+flash*4.)+glow*exp(-abs(w.x+4.)*.35)*.14)*f,1.);}`,
  }));
  o.frustumCulled = false;
  o.renderOrder = 8;
  return o;
}
// Standing water over broken paving. The mirror image is drawn beforehand.
export function wetRoad(shared, mirror, maps, { lines = 0 } = {}) {
  const m = new T.MeshStandardMaterial({ color: 0x3a4246, roughness: 0.8, ...maps });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, mirror);
    shader.vertexShader = 'varying vec3 at;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nat=(modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader = `varying vec3 at;uniform sampler2D mirrored;uniform vec2 pixels;uniform float time,flash,travel;\n${baked}
vec2 rings(vec2 p){vec2 s=vec2(0.);
  for(int k=0;k<2;k++){vec2 g=p*(k==0?2.3:3.7)+float(k)*7.3,c=floor(g),f=fract(g)-.5;float r=h1(c),t=fract(time*(.9+r*.7)+r*9.);vec2 o=f-(vec2(h1(c+3.),h1(c+5.))-.5)*.5;float d=length(o);
  s+=o/(d+.01)*sin((d-t*.45)*46.)*smoothstep(.1,.0,abs(d-t*.45))*(1.-t);}return s;}
${shader.fragmentShader}`
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 ground=at.xz+vec2(0.,-travel);
        float lie=fbm(ground*.42)*.7+fbm(ground*1.9)*.3;
        float pool=smoothstep(.44,.56,lie),crack=smoothstep(.035,.0,abs(fbm(ground*.9+3.)-.5))*(1.-pool);
        diffuseColor.rgb*=mix(.5,.13,pool)*(1.-crack*.8)*(.7+.6*vn(ground*7.));
        ${lines ? `float mark=smoothstep(.09,.05,abs(abs(at.x)-1.85))*step(.62,fract(ground.y/9.))+smoothstep(.09,.05,abs(abs(at.x)-5.6));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55),mark*.6*(.5+.5*vn(ground*9.)));` : ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(max(.38,roughnessFactor*.8),.06,pool);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal=normalize(mix(normal,normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz),pool));`)
      .replace('#include <opaque_fragment>', `
        float calm=1./(1.+length(vViewPosition)*.16);
        vec2 wave=(vec2(fbm(ground*2.1+time*.35),fbm(ground*2.1-time*.3+9.))-.47)*.045*calm+rings(ground)*.014*pool*calm*calm+normal.xz*(1.-pool)*.06;
        vec2 uv=gl_FragCoord.xy/pixels+wave;
        // Rough patches smear what they reflect up and down.
        float blur=mix(.05,.008,pool);vec3 seen=vec3(0.);float sum=0.;
        for(int i=-4;i<=4;i++){float f=float(i)/4.,k=exp(-f*f*2.);seen+=texture2D(mirrored,clamp(uv+vec2(wave.y*f*.5,f*blur),.002,.998)).rgb*k;sum+=k;}
        seen/=sum;
        float graze=pow(1.-clamp(dot(normalize(vViewPosition),normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz)),0.,1.),3.);
        outgoingLight+=seen*mix(.16,.95,pool)*mix(.3,1.,graze);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'wet' + lines;
  const o = new T.Mesh(new T.PlaneGeometry(90, 150).rotateX(-Math.PI / 2), m);
  o.position.z = -60;
  return o;
}
// A soft light that bleeds into wet air.
export function glare(color, size, streak = 1) {
  const o = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending,
    uniforms: { tone: { value: new T.Color(...color) }, size: { value: new T.Vector2(size * streak, size) } },
    vertexShader: 'uniform vec2 size;varying vec2 q;void main(){q=position.xy*2.;vec4 v=modelViewMatrix*vec4(0.,0.,0.,1.);v.xy+=position.xy*size;gl_Position=projectionMatrix*v;}',
    fragmentShader: 'uniform vec3 tone;varying vec2 q;void main(){float r=length(q);float g=exp(-r*r*7.)*.35+exp(-r*17.)*1.6;g+=exp(-abs(q.y)*70.)*exp(-abs(q.x)*3.2)*.4;gl_FragColor=vec4(tone*g*smoothstep(1.,.6,r),1.);}',
  }));
  o.renderOrder = 7;
  return o;
}
export function smoke(shared) {
  const count = 34, g = new T.InstancedBufferGeometry(), base = new T.PlaneGeometry(1, 1), seeds = new Float32Array(count * 4), rnd = random(5);
  for (let i = 0; i < seeds.length; i++) seeds[i] = rnd();
  g.setAttribute('position', base.attributes.position);
  g.setIndex(base.index);
  g.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 4));
  g.instanceCount = count;
  const o = new T.Mesh(g, new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: shared,
    vertexShader: `attribute vec4 seed;uniform float time;varying vec2 q;varying float u,s;
void main(){u=fract(time*(.045+seed.w*.025)+seed.x);s=seed.y;q=position.xy*2.;
vec3 p=vec3(u*4.6+(seed.z-.5)*.7*(.3+u),u*3.1+(seed.w-.5)*.6*(.3+u),-u*1.4);
vec4 v=modelViewMatrix*vec4(p,1.);float r=seed.y*6.28+time*.12*(seed.z-.5);v.xy+=mat2(cos(r),sin(r),-sin(r),cos(r))*position.xy*(.5+u*3.);gl_Position=projectionMatrix*v;}`,
    fragmentShader: `varying vec2 q;varying float u,s;uniform float time;${noise}
void main(){float r=dot(q,q);if(r>1.)discard;float f=fbm(q*1.7+s*30.+time*.07);float a=(1.-r)*smoothstep(.3,.75,f)*smoothstep(0.,.12,u)*(1.-u)*(1.-u);gl_FragColor=vec4(mix(vec3(.75,.035,.025),vec3(.2,.012,.014),u)*a*.62,1.);}`,
  }));
  o.frustumCulled = false;
  o.renderOrder = 6;
  return o;
}

export function street(shared, tex, mirror) {
  const root = new T.Group(), k = kit(), rnd = random(4242);
  for (const side of [-1, 1]) {
    let z = 7, i = 0;
    while (z > -88) {
      const w = 9 + rnd() * 5, floors = (i < 2 ? 4 : 2) + Math.floor(rnd() * 2), set = 7.4 + rnd() * 1.2;
      // The facade is built facing +z, then turned to look across the street.
      k.frame(new T.Matrix4().makeRotationY(side < 0 ? Math.PI / 2 : -Math.PI / 2).setPosition(side * set, 0, side < 0 ? z : z - w));
      house(k, rnd, w, floors, rnd() < 0.5);
      z -= w + (rnd() < 0.3 ? 1.6 : 0.12);
      i++;
    }
  }
  k.frame(new T.Matrix4());
  const wires = [];
  for (const [x, zs] of [[-5.6, [-6, -21, -37, -54]], [5.7, [-11, -26, -43, -60]]]) {
    let before = null;
    for (const z of zs) {
      const lean = (rnd() - 0.5) * 0.09;
      k.rod('wood', x, 4.6, z, 0.13, 9.4, 0, lean, 10);
      const ends = [];
      for (const [y, w] of [[8.7, 2.6], [7.9, 2]]) {
        k.box('wood', x - lean * y * 0.5, y, z, w, 0.13, 0.13, 0, 0, lean);
        for (const s of [-0.46, -0.2, 0.2, 0.46]) {
          k.rod('trim', x + s * w, y + 0.14, z, 0.04, 0.16);
          ends.push(new T.Vector3(x + s * w, y + 0.22, z));
        }
      }
      if (before) ends.forEach((p, i) => i % 2 && k.wire('wire', before[i], p, 0.7 + rnd() * 0.5));
      before = ends;
      wires.push(ends[0]);
    }
  }
  for (let i = 0; i < 6; i++) k.wire('wire', new T.Vector3(-7.4, 6 + rnd() * 5, -4 - i * 9), new T.Vector3(7.4, 6 + rnd() * 5, -7 - i * 9 - rnd() * 5), 0.8);
  for (const s of [-1, 1]) k.box('concrete', s * 7.3, 0.08, -45, 3.4, 0.17, 110);
  // Rubbish against the walls.
  for (let i = 0; i < 60; i++) {
    const s = rnd() < 0.5 ? -1 : 1, z = 2 - rnd() * 40, a = 0.15 + rnd() * 0.45;
    k.box(['wood', 'rust', 'trim', 'concrete'][i % 4], s * (5.9 + rnd() * 1.4), 0.17 + a * 0.3, z, a * 1.4, a * 0.7, a, rnd() * 0.5, rnd() * 3, rnd() * 0.4);
  }
  const lay = (key, more) => new T.MeshStandardMaterial({ ...tex[key], ...more });
  const aged = (m) => {
    // Damp climbs the walls and runs down from every ledge.
    m.onBeforeCompile = (shader) => {
      shader.vertexShader = 'varying vec3 at;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nat=(modelMatrix*vec4(position,1.)).xyz;');
      shader.uniforms.cloud = shared.cloud;
      shader.fragmentShader = 'varying vec3 at;\n' + baked + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        float y=abs(at.y),run=fbm(vec2((at.x+at.z)*2.6,y*.28)),stain=fbm(vec2((at.x+at.z)*.7,y*.8)+4.);
        diffuseColor.rgb*=mix(.26,1.05,smoothstep(.28,.7,run))*mix(.45,1.1,stain)*mix(.4,1.,smoothstep(0.,2.4,y));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.07,.032,.016),.55*smoothstep(.6,.8,stain*run*2.2));`);
    };
    m.customProgramCacheKey = () => 'aged';
    return m;
  };
  root.add(k.build({
    plaster: aged(lay('plaster', { color: 0x9aa3a4, roughness: 0.8 })), brick: aged(lay('facing', { color: 0x8f8580, roughness: 0.75 })), concrete: aged(lay('concrete', { color: 0x7b8385, roughness: 0.6 })),
    rust: lay('rust', { color: 0x8d7d74, roughness: 0.65, metalness: 0.4 }), wood: lay('planks', { color: 0x4d4641, roughness: 0.75 }),
    trim: new T.MeshStandardMaterial({ color: 0x15191b, roughness: 0.55, metalness: 0.3 }), dark: new T.MeshStandardMaterial({ color: 0x040506, roughness: 0.9 }), wire: new T.MeshBasicMaterial({ color: 0x020304 }),
    glass: new T.MeshStandardMaterial({ color: 0x05090b, roughness: 0.12, metalness: 0.2 }), lit: new T.MeshBasicMaterial({ color: new T.Color(0.5, 0.2, 0.09) }),
  }));
  const tube = new T.MeshBasicMaterial({ color: new T.Color(9, 0.5, 0.35) }), tubes = [];
  for (const [x, y, z, l, rx, rz] of [[-6.1, 5.7, -2.6, 1.7, 1.15, 0], [6.35, 5.4, -3.4, 2.7, 0, 0], [6.55, 5.5, -3.1, 2.3, 0, 0], [-6.2, 4.4, -19, 2.4, 0, 0], [6.3, 6.1, -24, 2.8, 0, 0.1]]) {
    const o = new T.Mesh(new T.CapsuleGeometry(0.035, l, 4, 10), tube);
    o.position.set(x, y, z);
    o.rotation.set(rx, 0, rz);
    root.add(o);
    tubes.push(o);
    const halo = glare([1.5, 0.09, 0.06], 4);
    halo.material.depthTest = true;
    halo.position.copy(o.position);
    root.add(halo);
  }
  const road = wetRoad(shared, mirror, tex.asphalt && { map: tex.asphalt.map, normalMap: tex.asphalt.normalMap });
  const { uv } = road.geometry.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 30, uv.getY(i) * 50);
  root.add(road);
  return { root, road, tube };
}
// One crooked fork of light, made afresh for every strike.
export function lightning() {
  const g = new T.BufferGeometry(), room = 900, at = new Float32Array(room * 3), o = new T.Mesh(g, new T.MeshBasicMaterial({ color: new T.Color(5, 7, 9), side: T.DoubleSide, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
  g.setAttribute('position', new T.BufferAttribute(at, 3).setUsage(T.DynamicDrawUsage));
  o.frustumCulled = false;
  o.visible = false;
  o.strike = (x, z) => {
    let n = 0;
    const branch = (x, y, w, steps, dx) => {
      for (let i = 0; i < steps && n < room - 6; i++) {
        const nx = x + dx + (Math.random() - 0.5) * 3.4, ny = y - 1.5 - Math.random() * 1.8, a = w * (1 - i / steps) + 0.03, b = w * (1 - (i + 1) / steps) + 0.02;
        for (const [px, py] of [[x - a, y], [x + a, y], [nx + b, ny], [x - a, y], [nx + b, ny], [nx - b, ny]]) at.set([px, py, z], n++ * 3);
        if (w > 0.08 && Math.random() < 0.2) branch(nx, ny, w * 0.45, 5 + Math.random() * 7, dx + (Math.random() - 0.5) * 2.6);
        x = nx;
        y = ny;
      }
    };
    branch(x, 72, 0.17, 26, (Math.random() - 0.5) * 0.7);
    g.setDrawRange(0, n);
    g.attributes.position.needsUpdate = true;
  };
  return o;
}
