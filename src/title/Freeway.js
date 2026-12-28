import * as T from 'three';
import { noise } from './Cast.js';
import { glare, kit, random, wetRoad } from './Street.js';

// An empty lane, a skyline and a suspension bridge, all sliding past.
const SPEED = 34;
export function freeway(shared, tex, mirror) {
  const root = new T.Group(), rnd = random(99), k = kit();
  const windows = new T.ShaderMaterial({
    uniforms: shared, fog: false,
    vertexShader: 'varying vec3 at,n;varying float d;void main(){vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);at=w.xyz;n=normal;vec4 v=viewMatrix*w;d=-v.z;gl_Position=projectionMatrix*v;}',
    fragmentShader: `varying vec3 at,n;varying float d;uniform float flash;${noise}
void main(){
  vec2 p=vec2(abs(n.x)>.5?at.z:at.x,abs(at.y))/vec2(.8,1.05);
  vec2 c=floor(p),f=fract(p);
  float r=h1(c+floor(n.xz*7.)),band=h1(vec2(c.y,floor(at.x*.05)));
  float pane=smoothstep(.12,.2,f.x)*smoothstep(.88,.8,f.x)*smoothstep(.18,.28,f.y)*smoothstep(.86,.76,f.y);
  float on=step(.8,r)+step(.93,band)*.6*step(.3,r);
  vec3 tone=mix(vec3(1.,.62,.3),vec3(.62,.83,1.),step(.6,h1(c.yx+3.)));
  vec3 wall=vec3(.01,.015,.02)*(1.+flash*3.)*(.7+.6*step(.5,abs(n.x)));
  vec3 col=wall+tone*pane*min(on,1.2)*(.3+.9*fract(r*13.));
  col=mix(vec3(.02,.034,.045),col,exp(-d*.0062));
  gl_FragColor=vec4(col*smoothstep(-.5,3.,abs(at.y)),1.);
}`,
  });
  const blocks = [];
  for (let i = 0; i < 120; i++) {
    const far = rnd(), x = (rnd() - 0.62) * 210, z = -115 - far * 85, h = 6 + rnd() ** 3 * 52 * (1 - Math.min(0.75, Math.abs(x + 12) / 110)), w = 7 + rnd() * 9;
    blocks.push([x, z, w, h], [x, z, w * 0.62, h * (1.12 + rnd() * 0.12)]);
    if (h > 28) blocks.push([x, z, 0.5, h * 1.45]);
  }
  const city = new T.InstancedMesh(new T.BoxGeometry(), windows, blocks.length), m = new T.Matrix4();
  blocks.forEach(([x, z, w, h], i) => city.setMatrixAt(i, m.makeScale(w, h, w).setPosition(x, h / 2, z)));
  city.frustumCulled = false;
  root.add(city);
  // The bridge, running away to the right.
  const from = new T.Vector3(17, 0, -8), along = new T.Vector3(-0.1, 0, -1).normalize(), towers = [22, 92, 162], deck = 12.5, high = 34;
  const spot = (s, y) => from.clone().addScaledVector(along, s).setY(y);
  for (const s of towers) for (const o of [-1.9, 1.9]) {
    const p = spot(s, high / 2);
    k.box('steel', p.x + o, p.y, p.z, 0.9, high, 1.1);
    for (const y of [deck - 1.4, 20, 26, 32.5]) k.box('steel', p.x, y, p.z, 3.8, 0.9, 0.7);
  }
  for (let s = -20; s < 190; s += 6) {
    const p = spot(s + 3, deck);
    k.box('steel', p.x, p.y, p.z, 5.4, 1, 6.1);
    k.box('steel', p.x, p.y - 1.7, p.z, 4.6, 0.25, 0.3);
  }
  const bulbs = [];
  for (const o of [-1.9, 1.9]) for (let t = -1; t < towers.length; t++) {
    const a = t < 0 ? towers[0] - 70 : towers[t], b = a + 70, pts = [];
    for (let i = 0; i <= 28; i++) {
      const u = i / 28, y = deck + 2 + (high - deck - 2) * (2 * u - 1) ** 2, p = spot(a + (b - a) * u, y);
      p.x += o;
      pts.push(p);
      if (i % 2 === 0) k.rod('steel', p.x, (y + deck) / 2, p.z, 0.035, y - deck, 0, 0, 4);
      if (o < 0) bulbs.push(p);
    }
    for (let i = 0; i < 28; i++) k.wire('steel', pts[i], pts[i + 1], 0, 0.13);
  }
  // Barriers and the wall on the left.
  for (const s of [-1, 1]) {
    k.box('concrete', s * 7.4, 0.45, -60, 0.4, 0.9, 150);
    k.box('concrete', s * 7.4, 0.12, -60, 0.8, 0.24, 150);
    k.box('steel', s * 7.4, 1.12, -60, 0.1, 0.1, 150);
  }
  root.add(k.build({ steel: new T.MeshStandardMaterial({ color: 0x2c3438, roughness: 0.6, metalness: 0.4 }), concrete: new T.MeshStandardMaterial({ ...tex.concrete, color: 0x828b90, roughness: 0.55 }) }));
  const pearls = new T.InstancedMesh(new T.SphereGeometry(0.16, 6, 5), new T.MeshBasicMaterial({ color: new T.Color(3, 2.6, 1.9), fog: false }), bulbs.length);
  bulbs.forEach((p, i) => pearls.setMatrixAt(i, m.makeScale(1, 1, 1).setPosition(p)));
  root.add(pearls);
  // Long exposures of everybody else.
  const N = 34, trails = new T.InstancedBufferGeometry(), base = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), seeds = new Float32Array(N * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = rnd();
  trails.setAttribute('position', base.attributes.position);
  trails.setIndex(base.index);
  trails.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 4));
  trails.instanceCount = N;
  const streaks = new T.Mesh(trails, new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: shared,
    vertexShader: `attribute vec4 seed;uniform float time;varying vec2 q;varying vec3 tone;
void main(){
  float coming=step(.5,seed.x),len=10.+seed.y*22.;
  float z=coming>.5?mod(seed.z*130.+time*(46.+seed.w*26.),130.)-118.:-118.+mod(seed.z*130.-time*(9.+seed.w*8.),130.);
  float side=seed.w>.5?1.:-1.;
  vec3 p=vec3((coming>.5?-9.4-floor(seed.y*3.)*2.9:4.1+floor(seed.y*2.)*4.6)+side*.62,.62+seed.y*.25,z);
  p.z+=position.z*len;p.y+=position.x*.09;q=vec2(position.x*2.,position.z*2.);
  tone=coming>.5?vec3(1.5,1.35,1.1):vec3(1.7,.07,.04);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`,
    fragmentShader: 'varying vec2 q;varying vec3 tone;void main(){float e=smoothstep(1.,.1,abs(q.y))*(1.-q.x*q.x);gl_FragColor=vec4(tone*e*1.3,1.);}',
  }));
  streaks.frustumCulled = false;
  root.add(streaks);
  // Lamp posts, passing.
  const posts = [], lamp = new T.MeshBasicMaterial({ color: new T.Color(6, 4.6, 2.9) }), pole = new T.MeshStandardMaterial({ color: 0x20262a, roughness: 0.5, metalness: 0.5 });
  for (let i = 0; i < 6; i++) {
    const g = new T.Group(), stem = new T.Mesh(new T.CylinderGeometry(0.06, 0.1, 8.4, 8), pole), arm = new T.Mesh(new T.BoxGeometry(2.6, 0.08, 0.08), pole), head = new T.Mesh(new T.BoxGeometry(0.7, 0.06, 0.24), lamp), halo = glare([0.75, 0.55, 0.33], 3.4);
    stem.position.set(-7.9, 4.2, 0);
    arm.position.set(-6.7, 8.35, 0);
    head.position.set(-5.5, 8.28, 0);
    halo.position.copy(head.position);
    halo.material.depthTest = true;
    g.add(stem, arm, head, halo);
    root.add(g);
    posts.push(g);
  }
  const road = wetRoad(shared, mirror, { map: tex.asphalt?.map, normalMap: tex.asphalt?.normalMap }, { lines: 1 });
  const { uv } = road.geometry.attributes, scroll = [];
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 30, uv.getY(i) * 50);
  for (const k of ['map', 'normalMap']) if (road.material[k]) scroll.push((road.material[k] = road.material[k].clone()));
  root.add(road);
  return {
    root, road,
    update(t) {
      shared.travel.value = (t * SPEED) % 900;
      for (const s of scroll) s.offset.y = (t * SPEED) / 3 % 1;
      posts.forEach((g, i) => (g.position.z = ((i * 26 + t * SPEED) % 156) - 146));
    },
  };
}
// Water torn off the road by the back wheels.
export function wake(shared) {
  const count = 240, g = new T.InstancedBufferGeometry(), base = new T.PlaneGeometry(1, 1), seeds = new Float32Array(count * 4), rnd = random(31);
  for (let i = 0; i < seeds.length; i++) seeds[i] = rnd();
  g.setAttribute('position', base.attributes.position);
  g.setIndex(base.index);
  g.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 4));
  g.instanceCount = count;
  const o = new T.Mesh(g, new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: shared,
    vertexShader: `attribute vec4 seed;uniform float time;varying vec2 q;varying float a;
void main(){float u=fract(time*(1.5+seed.w)+seed.x),s=seed.y>.5?1.:-1.;vec3 p=vec3(s*(.82+u*.5*seed.z)+(seed.w-.5)*.4,.1+u*seed.z*.75,1.7+u*2.6);
q=position.xy*2.;a=(1.-u)*smoothstep(0.,.1,u);vec4 v=modelViewMatrix*vec4(p,1.);v.xy+=position.xy*(.12+u*.75);gl_Position=projectionMatrix*v;}`,
    fragmentShader: 'varying vec2 q;varying float a;void main(){float r=max(0.,1.-dot(q,q));gl_FragColor=vec4(vec3(.3,.3,.34)*r*r*a*.075,1.);}',
  }));
  o.frustumCulled = false;
  o.renderOrder = 6;
  return o;
}
