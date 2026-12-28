import * as T from 'three';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { grainMap } from '../player/Rig.js';
import { cloud, crowd, hero, stalker, vehicle } from './Cast.js';
import { glare, lightning, rain, sky, smoke, street } from './Street.js';
import { freeway, wake } from './Freeway.js';

// The title screen, drawn in a worker so that it keeps moving while the city
// is being built on the page's own thread. Three pictures are rendered, the
// street behind and one inside each card, then put together in a single pass.
const { max, min, exp, sin, PI, tan } = Math;
let renderer, canvas, size = { w: 1280, h: 720, dpr: 1 }, cards = [], shown = true, plain = 0, plainTo = 0, live = false, factor = 1, settled = false, slow = 0, timing = 0, dim = 1;
const say = (type, more) => postMessage({ type, ...more });
const shared = { time: { value: 0 }, flash: { value: 0 }, bolt: { value: new T.Vector3(0, 0.4, -1) }, glow: { value: new T.Color(2.2, 0.1, 0.06) }, travel: { value: 0 }, tall: { value: 900 }, cloud: { value: null } };
const pointer = { x: 0, y: 0, tx: 0, ty: 0 };

const target = (samples = 0, depthBuffer = true) => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples, depthBuffer });
const flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T.Mesh(new T.PlaneGeometry(2, 2));
quad.frustumCulled = false;
const vertexShader = 'varying vec2 uv_;void main(){uv_=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (uniforms, fragmentShader, more) => new T.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false, ...more });
function draw(material, to) {
  quad.material = material;
  renderer.setRenderTarget(to);
  renderer.render(quad, flat);
}
const POINTS = 8;
const compose = pass(
  {
    back: { value: null }, pics: { value: [null, null] }, poly: { value: Array.from({ length: POINTS * 2 }, () => new T.Vector2()) }, box: { value: [new T.Vector4(), new T.Vector4()] },
    zoom: { value: [1, 1] }, warm: { value: [0, 0] }, view: { value: new T.Vector2() }, unit: { value: 1 }, plain: { value: 0 }, flash: shared.flash, time: shared.time,
  },
  `varying vec2 uv_;uniform sampler2D back,pics[2];uniform vec2 poly[${POINTS * 2}],view;uniform vec4 box[2];uniform float zoom[2],warm[2],unit,plain,flash,time;
float edge(vec2 p,int k){
  vec2 a=poly[k*${POINTS}],b=poly[k*${POINTS}+${POINTS - 1}];float d=dot(p-a,p-a),s=1.;
  for(int i=0;i<${POINTS};i++){a=poly[k*${POINTS}+i];vec2 e=b-a,w=p-a,q=w-e*clamp(dot(w,e)/dot(e,e),0.,1.);d=min(d,dot(q,q));bvec3 c=bvec3(p.y>=a.y,p.y<b.y,e.x*w.y>e.y*w.x);if(all(c)||all(not(c)))s*=-1.;b=a;}
  return s*sqrt(d);
}
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}
vec3 card(vec3 under,vec2 px,int k,sampler2D pic){
  vec2 mid=(box[k].xy+box[k].zw)*.5,p=mid+(px-mid)/zoom[k];
  if(plain>.99)return under;
  vec2 far=max(box[k].xy-p,p-box[k].zw)/unit;
  bool out_=max(far.x,far.y)>70.&&px.y<box[k].w;
  if(out_)return under;
  float d=edge(p,k)*zoom[k]/unit,heat=warm[k],on=1.-plain;
  float flicker=1.-.16*step(.965,hash(vec2(floor(time*13.),float(k))))-.04*sin(time*31.);
  // The card stands off the street and throws a shadow.
  under*=mix(1.,mix(.3,1.,smoothstep(0.,60.,d)),on);
  if(d<1.5){
    vec2 q=(p-box[k].xy)/(box[k].zw-box[k].xy);
    vec3 c=texture2D(pic,vec2(q.x,1.-q.y)).rgb;
    float grey=dot(c,vec3(.24,.62,.14));
    c=mix(vec3(grey)*vec3(.5,.53,.56),c*1.12,heat);
    // Room for the name along the bottom, and a little shade at the rim.
    c*=mix(1.,.14,smoothstep(.56,.95,q.y));
    c*=smoothstep(2.,-46.,d)*.55+.45;
    under=mix(under,c,smoothstep(1.,-1.,d)*on);
  }
  vec3 red=vec3(1.75,.022,.03)*flicker,steel=vec3(.17,.18,.19);
  float line=smoothstep(mix(1.4,2.5,heat),mix(.4,1.2,heat),abs(d)),hair=smoothstep(1.1,.3,abs(d+9.))*.28;
  under=mix(under,mix(steel,red+vec3(.25,.05,.045),heat),line*on);
  under+=mix(steel*.6,red*.45,heat)*hair*on;
  under+=red*heat*(exp(-abs(d)*.085)*.13+exp(-abs(d)*.4)*.25)*on;
  // Its light lies on the wet road below.
  float floor_=box[k].w+18.*unit;
  if(px.y>floor_){
    vec2 m=vec2(px.x+sin(px.y*.09/unit+time*1.4)*3.*unit,floor_-(px.y-floor_)*.62);
    float e=abs(edge(m,k))/unit;
    under+=red*heat*exp(-e*.055)*.13*exp(-(px.y-floor_)/unit*.012)*on;
  }
  return under;
}
void main(){
  vec2 px=vec2(uv_.x,1.-uv_.y)*view;
  vec3 c=texture2D(back,uv_).rgb;
  // Whichever is lifted goes on top.
  if(zoom[0]>zoom[1]){c=card(c,px,1,pics[1]);c=card(c,px,0,pics[0]);}else{c=card(c,px,0,pics[0]);c=card(c,px,1,pics[1]);}
  // One bad pixel would be spread over everything by the glow.
  gl_FragColor=vec4(any(isnan(c))||any(isinf(c))?vec3(0.):clamp(c,0.,40.),1.);
}`,
);
const shrink = pass({ map: { value: null }, texel: { value: new T.Vector2() }, first: { value: 0 } }, `varying vec2 uv_;uniform sampler2D map;uniform vec2 texel;uniform float first;
void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,i==0||i==2?-1.:1.);vec3 s=min(texture2D(map,uv_+o*texel).rgb,vec3(9.));c+=s;}c*=.25;
if(first>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.55,1.6,l);}gl_FragColor=vec4(c,1.);}`);
const grow = pass({ map: { value: null }, texel: { value: new T.Vector2() } }, `varying vec2 uv_;uniform sampler2D map;uniform vec2 texel;
void main(){vec3 c=vec3(0.);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)c+=texture2D(map,uv_+vec2(x,y)*texel).rgb*float((2-abs(x))*(2-abs(y)));gl_FragColor=vec4(c/16.,1.);}`, { transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor });
const develop = pass({ map: { value: null }, bloom: { value: null }, texel: { value: new T.Vector2() }, time: shared.time }, `varying vec2 uv_;uniform sampler2D map,bloom;uniform vec2 texel;uniform float time;
vec3 film(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  vec3 c=texture2D(map,uv_).rgb,n=(texture2D(map,uv_+vec2(texel.x,0.)).rgb+texture2D(map,uv_-vec2(texel.x,0.)).rgb+texture2D(map,uv_+vec2(0.,texel.y)).rgb+texture2D(map,uv_-vec2(0.,texel.y)).rgb)*.25;
  c=max(vec3(0.),c+clamp(c-n,-.03,.03)*.35);
  c+=texture2D(bloom,uv_).rgb*.17;
  vec2 v=uv_-.5;c*=1.-dot(v,v)*.95;
  c=film(c*1.12);
  c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));
  c+=(fract(sin(dot(gl_FragCoord.xy+fract(time)*91.,vec2(12.9898,78.233)))*43758.5453)-.5)*.022;
  gl_FragColor=vec4(c,1.);
}`);

let back, pics, mirrors, film, levels, sets;
function shoot(v, to) {
  // The street upside down is what the puddles see.
  const was = v.hide.map((o) => o.visible);
  v.road.visible = false;
  v.hide.forEach((o) => (o.visible = false));
  v.root.scale.y = -1;
  renderer.setRenderTarget(v.mirror.to);
  renderer.render(v.scene, v.camera);
  v.root.scale.y = 1;
  v.road.visible = true;
  v.hide.forEach((o, i) => (o.visible = was[i]));
  v.mirror.uniforms.mirrored.value = v.mirror.to.texture;
  v.mirror.uniforms.pixels.value.set(to.width, to.height);
  shared.tall.value = to.height;
  renderer.setRenderTarget(to);
  renderer.render(v.scene, v.camera);
}
const sizeOf = (i) => cards[i] ? [cards[i].box[2] - cards[i].box[0], cards[i].box[3] - cards[i].box[1]] : [600, 420];
function arrange() {
  const full = min(size.dpr, 3840 / size.w) * factor, dpr = settled ? full : min(full, Math.sqrt(1.1e6 / (size.w * size.h))), w = max(2, Math.round(size.w * dpr)), h = max(2, Math.round(size.h * dpr));
  renderer.setSize(w, h, false);
  // At four thousand pixels across, edges need less help and puddles less detail.
  const fine = w * h > 4.5e6, half = fine ? 2 : 1;
  back.samples = fine ? 0 : 4;
  for (const p of pics) p.samples = fine ? 2 : 4;
  back.setSize(w, h);
  film.setSize(w, h);
  mirrors[0].to.setSize(w >> half, h >> half);
  pics.forEach((p, i) => {
    const [a, b] = sizeOf(i), k = dpr * 1.05, pw = max(2, Math.round(a * k)), ph = max(2, Math.round(b * k));
    p.setSize(pw, ph);
    mirrors[i + 1].to.setSize(pw >> half, ph >> half);
    sets.views[i + 1].camera.aspect = pw / ph;
    sets.views[i + 1].camera.updateProjectionMatrix();
  });
  levels.forEach((l, i) => l.setSize(max(1, w >> (i + 1)), max(1, h >> (i + 1))));
  sets.views[0].camera.aspect = w / h;
  sets.views[0].camera.updateProjectionMatrix();
  const u = compose.uniforms;
  u.view.value.set(size.w, size.h);
  cards.forEach((c, i) => {
    c.points.forEach(([x, y], j) => u.poly.value[i * POINTS + j].set(x, y));
    u.box.value[i].set(...c.box);
    u.unit.value = c.unit;
  });
  sets.fit();
}
async function build(base) {
  const ktx = new KTX2Loader().setTranscoderPath('assets/basis/').detectSupport(renderer), tex = {};
  // The transcoder runs in workers of its own, which know nothing of this page.
  const one = async (key, slot) => {
    const t = await ktx.loadAsync(`assets/textures/${key}-${slot}.ktx2`);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 8;
    t.colorSpace = slot === 'c' ? T.SRGBColorSpace : T.NoColorSpace;
    return t;
  };
  const grain = grainMap();
  shared.cloud.value = cloud();
  const load = Promise.all(['plaster', 'facing', 'concrete', 'rust', 'planks', 'asphalt'].map(async (key) => {
    const [map, normalMap] = await Promise.all([one(key, 'c'), one(key, 'n')]);
    tex[key] = { map, normalMap };
  }));
  const people = [[-4.1, -2.2, 0.35, 0.07, 1], [-5.5, -3.4, 0.5, 0.06, 0], [-5.1, -6.5, 0.3, 0.1, 2], [-1.3, -19, 0.05, 0.24, 0], [0.7, -21, -0.05, 0.22, 1], [2, -18.5, -0.1, 0.24, 0], [3.4, -25, -0.2, 0.2, 1], [-2.5, -28, 0, 0.3, 2]];
  const inCard = [[3.3, -8.5, -0.2, 0.18, 1], [2.2, -12.5, 0, 0.2, 0], [4.2, -14, -0.1, 0.2, 2], [-2.8, -13, 0.2, 0.2, 0], [0.4, -17, 0, 0.3, 1]];
  const [man, woman, mob, mob2, lambo, racer] = await Promise.all([hero(grain), stalker(grain), crowd(grain, people), crowd(grain, inCard), vehicle('huracan', 0xffd400, { dirt: 0.95, blood: 0.9, head: 5, tail: 1 }), vehicle('audi-r8', 0x14161a, { dirt: 0.1, blood: 0, head: 0, tail: 5 }), load]);
  ktx.dispose();

  // Reflections for paint and glass: a dark sky with a few hard lights in it.
  const studio = new T.Scene(), pmrem = new T.PMREMGenerator(renderer);
  studio.background = new T.Color(0x05090b);
  for (const [c, k, x, y, z, w, h] of [[0xbfe4f2, 5, 2, 6, -6, 9, 1.6], [0x9fd0e0, 2.2, -7, 4, 2, 2, 5], [0xff2010, 3, -6, 3, -5, 0.4, 4], [0xff2010, 2.5, 7, 3, -1, 0.3, 3], [0xcfe9f5, 1.4, 0, 8, 4, 8, 5]]) {
    const o = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide }));
    o.position.set(x, y, z);
    o.lookAt(0, 0.5, 0);
    studio.add(o);
  }
  const environment = pmrem.fromScene(studio, 0.02).texture;
  const light = () => {
    const g = new T.Group(), l = { g, hemi: new T.HemisphereLight(0x6f9aa6, 0x0b1012, 1.1), moon: new T.DirectionalLight(0xa9dcf0, 1.7), key: new T.SpotLight(0xd8ecf2, 30, 14, 0.75, 0.9, 1.6), left: new T.PointLight(0xff2412, 60, 26, 1.7), right: new T.PointLight(0xff2412, 60, 26, 1.7) };
    l.moon.position.set(6, 9, -12);
    g.add(l.hemi, l.moon, l.moon.target, l.key, l.key.target, l.left, l.right);
    return l;
  };
  const stage = (fog, density) => {
    const scene = new T.Scene(), root = new T.Group();
    scene.fog = new T.FogExp2(fog, density);
    scene.environment = environment;
    scene.environmentIntensity = 0.35;
    scene.add(root);
    return { scene, root };
  };
  const a = stage(0x0c1a1f, 0.028), b = stage(0x0b1217, 0.009), lamps = light(), lamps2 = light();
  // One street serves two cameras; what each sees is switched on for it.
  const town = street(shared, tex, mirrors[0].uniforms);
  const heaven = sky(shared), fork = lightning(), shower = rain(shared, 2600, [15, 11, 17]), drizzle = rain(shared, 1100, [9, 6, 11]);
  drizzle.material.uniforms.eye.value.set(0, 0, 2);
  a.root.add(town.root, heaven, fork, lamps.g);
  a.scene.add(shower, drizzle);
  const outside = new T.Group(), inside = new T.Group();
  outside.add(mob.root, woman.root);
  a.root.add(outside, inside);
  const plume = smoke(shared);
  plume.position.set(0.9, 0.9, -7.4);
  lambo.root.position.set(0.95, 0, -3.1);
  lambo.root.rotation.y = PI + 0.72;
  inside.add(man.root, mob2.root, lambo.root, plume);
  const beams = [];
  for (const s of [-1, 1]) {
    const o = glare([0.8, 1.05, 1.2], 0.8, 1.7);
    o.position.set(s * 0.79, 0.62, -1.86);
    lambo.root.add(o);
    beams.push(o);
  }
  man.root.position.set(-0.4, 0.56, 1.92);

  const run = freeway(shared, tex, mirrors[2].uniforms), night = sky(shared, true), wet = rain(shared, 1000, [12, 8, 13], 0.03, 14), spray = wake(shared);
  b.root.add(run.root, night, lamps2.g, racer.root);
  b.scene.add(wet);
  racer.root.add(spray);
  racer.root.position.set(0.1, 0, -2.7);
  // A tall wing, as in the poster.
  const carbon = new T.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.3, metalness: 0.4 });
  for (const [x, y, z, w, h, d] of [[0, 1.27, 1.96, 1.7, 0.03, 0.3], [-0.86, 1.25, 1.96, 0.018, 0.14, 0.36], [0.86, 1.25, 1.96, 0.018, 0.14, 0.36], [-0.46, 1.1, 1.92, 0.025, 0.34, 0.1], [0.46, 1.1, 1.92, 0.025, 0.34, 0.1]]) {
    const o = new T.Mesh(new T.BoxGeometry(w, h, d), carbon);
    o.position.set(x, y, z);
    racer.root.add(o);
  }
  lamps2.moon.intensity = 1.1;
  lamps2.left.position.set(0, 0.7, 0.9);
  lamps2.left.intensity = 5;
  lamps2.right.position.set(-5.5, 7.6, -4);
  lamps2.right.color.set(0xffc58a);
  lamps2.right.intensity = 90;
  lamps2.key.position.set(3, 4, 3);
  lamps2.key.target.position.set(0, 0.5, -2.7);
  lamps2.key.intensity = 34;

  const eye = [new T.PerspectiveCamera(46, 1, 0.1, 400), new T.PerspectiveCamera(40, 1, 0.05, 400), new T.PerspectiveCamera(38, 1, 0.1, 400)];
  for (const c of eye) c.layers.enable(1);
  const views = [
    { scene: a.scene, root: a.root, camera: eye[0], road: town.road, mirror: mirrors[0], hide: [shower, drizzle, woman.root] },
    { scene: a.scene, root: a.root, camera: eye[1], road: town.road, mirror: mirrors[1], hide: [shower, drizzle, man.root, plume] },
    { scene: b.scene, root: b.root, camera: eye[2], road: run.road, mirror: mirrors[2], hide: [wet] },
  ];
  const aim = new T.Vector3(), lens = new T.Vector3();
  let next = 1.6, strike = -9, wild = 0;
  sets = {
    views,
    fit() {
      // She keeps to the right-hand edge whatever the shape of the window.
      const c = eye[0], reach = tan((c.fov * PI) / 360) * 1.75 * c.aspect;
      woman.root.position.set(reach * 0.72 + 0.02, 0.17, 3.42);
      woman.root.rotation.y = PI - 0.42;
      woman.root.visible = c.aspect > 1.2;
    },
    update(t, dt) {
      shared.time.value = t;
      if (t > next) {
        strike = t;
        next = t + 5 + Math.random() * 9;
        wild = Math.random();
        const x = (Math.random() - 0.5) * 80;
        shared.bolt.value.set(x, 42, -95);
        fork.strike(x, -96);
        say('strike', { near: 0.4 + Math.random() * 0.6 });
      }
      // Two or three quick beats, then a fade.
      const s = t - strike;
      let f = s < 0 || s > 1.6 ? 0 : exp(-s * 16) + 0.75 * exp(-(((s - 0.17) * 22) ** 2)) + (wild > 0.4 ? 0.9 * exp(-max(0, s - 0.34) * 5) * (s > 0.34 ? 1 : 0) : 0);
      f *= dim;
      shared.flash.value = f;
      fork.visible = f > 0.12;
      for (const q of [a, b]) q.scene.fog.color.setRGB(0.0036 + f * 0.03, 0.0103 + f * 0.05, 0.0137 + f * 0.06);
      for (const l of [lamps, lamps2]) l.moon.intensity = (l === lamps ? 2.2 : 1.1) + f * 9;
      const buzz = Math.random() < 0.02 || (sin(t * 0.9) > 0.93 && Math.random() < 0.4) ? 0.25 : 1;
      town.tube.color.setRGB(9 * buzz, 0.5 * buzz, 0.35 * buzz);
      sets.buzz = buzz;
      pointer.x += (pointer.tx - pointer.x) * (1 - exp(-dt * 3));
      pointer.y += (pointer.ty - pointer.y) * (1 - exp(-dt * 3));
      mob.update(t, dt);
      mob2.update(t, dt);
      woman.update(t, dt);
    },
    before(i, t, dt) {
      outside.visible = i === 0;
      inside.visible = i === 1;
      const c = eye[i], px = pointer.x, py = pointer.y;
      if (i === 0) {
        c.position.set(px * 0.05, 1.5 - py * 0.04, 5);
        c.lookAt(px * 0.3, 2.75 + 0.02 * sin(t * 0.4), -14);
        lamps.left.position.set(-5.3, 5, -2.6);
        lamps.right.position.set(5.7, 5, -2.4);
        lamps.left.intensity = lamps.right.intensity = 26 * sets.buzz;
        lamps.key.position.set(-0.2, 2.5, 4.9);
        lamps.key.target.position.copy(woman.root.position).setY(1.4);
        lamps.key.intensity = 9;
      } else if (i === 1) {
        const w = cards[0]?.heat ?? 0;
        c.position.set(0.05 + px * 0.09, 1.2 - py * 0.05, 3.3 - w * 0.12);
        c.lookAt(0.12 + px * 0.02, 0.62, -4);
        man.update(t, dt, lens.copy(c.position));
        lamps.left.position.set(-1.7, 1.9, 0.5);
        lamps.right.position.set(3.4, 2.4, -5.2);
        // The moon is behind the car here and would burn out its windscreen.
        lamps.moon.intensity *= 0.22;
        lamps.left.intensity = 9;
        lamps.right.intensity = 26;
        lamps.key.position.set(0.7, 2.3, 3.7);
        lamps.key.target.position.set(-0.45, 1.1, 2);
        lamps.key.intensity = 9;
        for (const o of beams) o.material.uniforms.size.value.set(1.5 + 0.06 * sin(t * 20), 0.75);
      } else {
        const w = cards[1]?.heat ?? 0;
        run.update(t);
        c.position.set(px * 0.2, 1.05 - py * 0.06, 3.9 - w * 0.25);
        c.lookAt(0.1 + 0.02 * sin(t * 1.3), 0.35, -8);
        racer.root.position.x = 0.1 + 0.05 * sin(t * 0.6);
        racer.root.position.y = 0.006 * sin(t * 17) + 0.004 * sin(t * 29);
        racer.root.rotation.z = 0.006 * sin(t * 1.1);
        for (const o of racer.wheels) o.rotation.x = -t * 60;
      }
    },
  };
}
const ease = (u) => {
  // cubic-bezier(.2,.8,.2,1), so the picture and the lettering move together.
  let lo = 0, hi = 1;
  for (let i = 0; i < 14; i++) {
    const m = (lo + hi) / 2, x = 3 * (1 - m) ** 2 * m * 0.2 + 3 * (1 - m) * m * m * 0.2 + m ** 3;
    if (x < u) lo = m;
    else hi = m;
  }
  return 3 * (1 - lo) ** 2 * lo * 0.8 + 3 * (1 - lo) * lo * lo + lo ** 3;
};
let t0 = 0, last = 0, count = 0;
function frame(now, still) {
  const dt = min(0.05, max(0.001, (now - last) / 1000));
  last = now;
  t0 += dt;
  cards.forEach((c) => {
    c.u = min(1, c.u + dt / 0.45);
    const k = ease(c.u);
    c.heat = c.from + (c.to - c.from) * k;
  });
  plain += (plainTo - plain) * (1 - exp(-dt * 9));
  sets.update(t0, dt);
  count++;
  for (let i = 0; i < 3; i++) {
    // The card nobody is looking at gets every other frame.
    if (i && (plain > 0.99 || (!still && cards[i - 1].heat < 0.01 && count % 2))) continue;
    sets.before(i, t0, dt * (i && cards[i - 1].heat < 0.01 ? 2 : 1));
    shoot(sets.views[i], i ? pics[i - 1] : back);
  }
  const u = compose.uniforms;
  u.back.value = back.texture;
  u.pics.value = pics.map((p) => p.texture);
  cards.forEach((c, i) => {
    u.zoom.value[i] = 1 + 0.055 * c.heat;
    u.warm.value[i] = c.heat;
  });
  u.plain.value = plain;
  draw(compose, film);
  let from = film;
  levels.forEach((l, i) => {
    shrink.uniforms.map.value = from.texture;
    shrink.uniforms.texel.value.set(0.5 / from.width, 0.5 / from.height);
    shrink.uniforms.first.value = i ? 0 : 1;
    draw(shrink, l);
    from = l;
  });
  renderer.autoClear = false;
  for (let i = levels.length - 1; i > 0; i--) {
    grow.uniforms.map.value = levels[i].texture;
    grow.uniforms.texel.value.set(1 / levels[i].width, 1 / levels[i].height);
    draw(grow, levels[i - 1]);
  }
  renderer.autoClear = true;
  develop.uniforms.map.value = film.texture;
  develop.uniforms.bloom.value = levels[0].texture;
  develop.uniforms.texel.value.set(1 / film.width, 1 / film.height);
  draw(develop, null);
}
// Hold the frame rate by giving up pixels, once the page has finished loading.
function pace(ms) {
  if (!settled || ms > 200) return;
  timing += (ms - timing) * 0.06;
  slow = timing > 21 ? slow + 1 : 0;
  if (slow > 50 && factor > 0.5) {
    factor = max(0.5, factor * 0.84);
    slow = -40;
    timing = 16;
    arrange();
  }
}
let looping = false;
function loop(now) {
  if (!shown) {
    looping = false;
    return;
  }
  // While the city is being built it has first call on the graphics card.
  if (!settled && live && now - last < 30) return requestAnimationFrame(loop);
  pace(now - last);
  frame(now);
  if (!live) {
    live = true;
    say('ready');
  }
  requestAnimationFrame(loop);
}
function wakeUp() {
  if (looping || !sets || !shown) return;
  looping = true;
  last = performance.now();
  arrange();
  requestAnimationFrame(loop);
}
const act = {
  async start({ view: canvas_, base, size: s, cards: c, calm }) {
    canvas = canvas_;
    dim = calm ? 0.2 : 1;
    T.DefaultLoadingManager.setURLModifier((url) => (/^(blob:|data:|https?:)/.test(url) ? url : new URL(url, base).href));
    size = s;
    act.layout({ size: s, cards: c });
    renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
    renderer.debug.checkShaderErrors = !!self.checking;
    renderer.outputColorSpace = T.LinearSRGBColorSpace;
    renderer.toneMapping = T.NoToneMapping;
    back = target(4);
    pics = [target(4), target(4)];
    mirrors = [0, 1, 2].map(() => ({ to: target(0), uniforms: { mirrored: { value: null }, pixels: { value: new T.Vector2() } } }));
    // The two street views share a road, so they share its uniforms too.
    mirrors[1].uniforms = mirrors[0].uniforms;
    film = target(0, false);
    levels = Array.from({ length: 6 }, () => target(0, false));
    await build(base);
    wakeUp();
  },
  layout({ size: s, cards: c }) {
    size = s;
    cards = c.map((k, i) => ({ ...k, heat: cards[i]?.heat ?? k.to, from: cards[i]?.from ?? k.to, to: k.to, u: cards[i]?.u ?? 1 }));
    if (sets && shown) arrange();
  },
  focus({ card }) {
    cards.forEach((c, i) => {
      const to = i === card ? 1 : 0;
      if (c.to === to) return;
      Object.assign(c, { from: c.heat, to, u: 0 });
    });
  },
  point({ x, y }) {
    pointer.tx = x;
    pointer.ty = y;
  },
  plain({ on }) {
    plainTo = +on;
  },
  settled() {
    settled = true;
    timing = 16;
    if (sets && shown) arrange();
  },
  show({ on }) {
    shown = on;
    if (on) return wakeUp();
    // Off screen it costs nothing and gives its large buffers back.
    for (const t of [back, film, ...(pics ?? []), ...(mirrors ?? []).map((m) => m.to), ...(levels ?? [])]) t?.dispose();
  },
  // For the still pictures shown before this is ready, and for tests.
  hold({ at }) {
    shown = false;
    setTimeout(() => {
      shown = true;
      arrange();
      t0 = at;
      for (let i = 0; i < 4; i++) frame(last + 16, true);
      shown = false;
      say('held');
    }, 60);
  },
  stats() {
    say('stats', { timing, factor, width: film?.width, height: film?.height, memory: renderer.info.memory, triangles: renderer.info.render.triangles });
  },
};
onmessage = ({ data }) => {
  Promise.resolve(act[data.type]?.(data)).catch((e) => say('failed', { why: e.stack || String(e) }));
};
say('hello');
