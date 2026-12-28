import * as T from 'three';
import { infected } from '../opening/Infected.js';
import { flatten, loadModel } from '../systems/Models.js';
import { clip, flesh, grainMap, inverses, joints, skeleton } from '../player/Rig.js';

// Everyone and everything that performs on the title screen.
const { sin, cos, max, min, exp } = Math;
export const noise = `
float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
float h3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float vn3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
`;
// The same clouds of noise worked out once and kept as a picture, for surfaces
// that cover the screen. It repeats every sixteen units and has mipmaps, so
// distant puddles stay calm.
export const baked = noise.replace(/float fbm[\s\S]*?return s;}\n/, 'uniform sampler2D cloud;float fbm(vec2 p){return texture2D(cloud,p*.0625).r;}\n');
export function cloud() {
  const n = 512, out = new Uint8Array(n * n * 4), grid = (k) => Float32Array.from({ length: k * k }, Math.random);
  const octaves = [16, 32, 64, 128, 256].map((k) => [k, grid(k)]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let s = 0, a = 0.5;
    for (const [k, g] of octaves) {
      const u = (x / n) * k, v = (y / n) * k, i = u | 0, j = v | 0, p = u - i, q = v - j, e = p * p * (3 - 2 * p), f = q * q * (3 - 2 * q), i1 = (i + 1) % k, j1 = (j + 1) % k;
      s += a * ((g[j * k + i] * (1 - e) + g[j * k + i1] * e) * (1 - f) + (g[j1 * k + i] * (1 - e) + g[j1 * k + i1] * e) * f);
      a /= 2;
    }
    out.fill(s * 255, (y * n + x) * 4, (y * n + x) * 4 + 4);
  }
  const t = new T.DataTexture(out, n, n);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
// Rain on skin and cloth: pores up close, beads that catch the light, and
// runs of water that make the surface shine in streaks.
function soak(m, grain, skin) {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.grain = { value: grain };
    shader.vertexShader = 'varying vec3 at;varying vec3 flat_;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nat=position;flat_=normal;');
    shader.fragmentShader = 'varying vec3 at;varying vec3 flat_;uniform sampler2D grain;\n' + noise + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=roughness;
        vec3 side=abs(flat_);side/=side.x+side.y+side.z+.001;
        float tile=${skin ? '34.' : '22.'};
        vec3 pore=(texture2D(grain,at.zy*tile).rgb*side.x+texture2D(grain,at.xz*tile).rgb*side.y+texture2D(grain,at.xy*tile).rgb*side.z)-.5;
        float veins=smoothstep(.09,.0,abs(vn3(at*38.)-.5))*vn3(at*13.);
        float runs=smoothstep(.55,.8,vn3(at*vec3(120.,9.,120.)));
        diffuseColor.rgb*=1.+pore.b*.5;
        ${skin ? 'diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.52,.42,.5),veins*.8);diffuseColor.rgb*=mix(.72,1.08,vn3(at*27.));' : 'diffuseColor.rgb*=mix(.4,.85,vn3(at*11.));'}
        roughnessFactor=clamp(roughnessFactor*mix(${skin ? '.95,.42' : '.9,.5'},runs)+pore.b*.25,.08,1.);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+mat3(viewMatrix)*vec3(pore.r,pore.g,-pore.r)*.38);');
  };
  m.customProgramCacheKey = () => 'soak' + skin;
}

// The man reaching over the bonnet.
export async function hero(grain) {
  const z = await infected();
  if (!z) throw Error('Title model missing');
  const seen = new Set();
  z.root.traverse((o) => {
    if (!o.isMesh || seen.has(o.material)) return;
    seen.add(o.material);
    o.material.envMapIntensity = 0.5;
    if (['Skin', 'Cloth'].includes(o.material.name)) soak(o.material, grain, o.material.name === 'Skin');
    if (o.material.name === 'Eye') Object.assign(o.material, { emissive: new T.Color(1, 0.12, 0.04), emissiveIntensity: 0.55 });
  });
  const base = new T.Vector3(), left = z.arms[0], right = z.arms[1];
  let lunge = 0, next = 3.4;
  return {
    root: z.root,
    update(t, dt, eye) {
      // A slow heave, with a sudden snatch at the lens now and then.
      if (t > next) {
        lunge = 1;
        next = t + 4.5 + Math.random() * 4;
      }
      lunge = max(0, lunge - dt * 0.85);
      const k = sin(min(1, lunge) * Math.PI) ** 2, breath = sin(t * 1.7), sway = sin(t * 0.83);
      const st = z.state;
      st.pelvis.copy(base).add({ x: 0.02 * sway + 0.05 * k, y: 0.012 * breath, z: 0.13 * k });
      st.lean = 0.44 + 0.025 * breath + 0.13 * k;
      st.heading = 0.42 + 0.05 * sway;
      st.roll = 0.05 * sin(t * 0.61);
      st.tilt = 0.2 * sin(t * 0.7) - 0.16 + 0.05 * sin(t * 9) * k;
      st.jaw = 1.15 + 0.35 * sin(t * 2.3) + 0.12 * sin(t * 13) + 0.75 * k;
      st.gaze.copy(eye).sub(z.root.position);
      st.offset.set(0.012 * sin(t * 1.9), 0, 0.03 * k);
      left.reach.copy(base).add({ x: 0.33 + 0.03 * sin(t * 1.3) + 0.03 * k, y: 0.6 + 0.025 * sin(t * 1.9 + 1) + 0.03 * k, z: 0.7 + 0.03 * sway + 0.08 * k });
      left.palm.set(-0.1 + 0.08 * sin(t * 1.1), -0.78, 0.55).normalize();
      left.up.set(0.5, 0.3 + 0.1 * sin(t * 2.1), 0.8).normalize();
      right.reach.copy(base).add({ x: -0.02 + 0.03 * sin(t * 1.5 + 2), y: 0.3 + 0.03 * sin(t * 1.2), z: 0.74 + 0.05 * k });
      right.palm.set(0.25, -0.75, 0.55).normalize();
      right.up.set(0.12, 0.35 + 0.1 * sin(t * 1.7), 0.9).normalize();
      z.solve();
    },
  };
}

async function body(name, level, material) {
  const model = await loadModel('assets/actors/' + name + '.glb');
  if (!model) throw Error('Title model missing: ' + name);
  let mesh;
  model.getObjectByName(level).traverse((o) => (mesh ??= o.isMesh ? o : undefined));
  const g = flatten(mesh, model);
  for (const k of ['color', 'skinIndex', 'skinWeight']) g.setAttribute(k, mesh.geometry.attributes[k]);
  return () => {
    const bones = skeleton(), root = new T.Group(), skin = new T.SkinnedMesh(g, material);
    root.add(bones.Hips, skin);
    skin.bind(new T.Skeleton(joints.map(([n]) => bones[n]), inverses), new T.Matrix4());
    skin.frustumCulled = false;
    return { root, bones, skin, mixer: new T.AnimationMixer(root) };
  };
}
// The woman at the edge of the screen, close enough to touch it.
export async function stalker(grain) {
  const skin = flesh(0xb9c0c2, grain, true), make = await body('woman', 'Full', skin), w = make(), { bones } = w;
  const e = new T.Euler(), turn = (b, x, y = 0, z = 0) => bones[b].quaternion.setFromEuler(e.set(x, y, z));
  let twitch = 0, next = 2;
  return {
    root: w.root,
    update(t, dt) {
      if (t > next) {
        twitch = 1;
        next = t + 1.8 + Math.random() * 5;
      }
      twitch *= exp(-dt * 5);
      const a = sin(t * 1.15), b = sin(t * 1.9 + 1), j = twitch * sin(t * 46);
      turn('Hips', -0.1, 0.05 * a);
      turn('Chest', -0.34 + 0.03 * b, 0.12 + 0.05 * a, 0.05 * a);
      turn('Head', 0.02 + 0.03 * b, 0.05 * a + 0.07 * j, 0.17 + 0.05 * sin(t * 0.7) + 0.1 * j);
      turn('ArmL', 1.2 + 0.07 * b, 0.1 + 0.05 * a, 0.12);
      turn('ForeL', 0.75 + 0.09 * a);
      turn('HandL', -0.75 + 0.16 * b, 0, 0.12 * a);
      turn('ArmR', 1.25 + 0.06 * a, 0, -0.05);
      turn('ForeR', 0.95 + 0.08 * b);
      turn('HandR', -0.3);
      turn('LegL', 0.1);
      turn('LegR', -0.1);
    },
  };
}
// Shapes that keep coming down the street without ever arriving.
export async function crowd(grain, spots) {
  const skin = flesh(0x7f8c90, grain, true);
  const makers = await Promise.all(['slow', 'medium', 'scary'].map((n) => body(n, 'Mid', skin)));
  const root = new T.Group();
  const people = spots.map(([x, z, heading = 0, speed = 0.3, kind = 0], i) => {
    const p = makers[kind % 3](), name = ['slow', 'medium', 'scary'][kind % 3];
    p.root.position.set(x, 0, z);
    p.root.rotation.y = Math.PI + heading;
    const step = p.mixer.clipAction(clip('wander', name));
    step.time = i * 0.37;
    step.play();
    root.add(p.root);
    return Object.assign(p, { x, z, heading, speed, phase: i * 1.7 });
  });
  return {
    root,
    update(t, dt) {
      for (const p of people) {
        p.mixer.update(dt * (0.45 + p.speed * 0.6));
        // Forward a few metres, then lost in the fog and back again.
        const u = ((t * p.speed) / 9 + p.phase) % 1, d = u * 9 - 4.5;
        p.root.position.set(p.x + sin(p.heading) * d, 0, p.z + cos(p.heading) * d);
        p.root.scale.setScalar(min(1, u * 14, (1 - u) * 14) > 0.02 ? 1 : 0.001);
      }
    },
  };
}

const wash = (m, dirt, blood) => {
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec3 at;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nat=(modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader = 'varying vec3 at;\n' + noise + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=roughness;
        float low=smoothstep(1.05,.1,at.y),blot=vn3(at*3.1)*.6+vn3(at*9.)*.28+vn3(at*31.)*.16;
        float mud=${dirt.toFixed(2)}*smoothstep(.56,.72,blot+low*.17);
        float gore=${blood.toFixed(2)}*smoothstep(.68,.74,vn3(at*vec3(2.6,1.6,2.6)+7.)*.7+vn3(at*vec3(17.,5.,17.))*.34);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.035,.026,.018),mud);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.003,.002),gore);
        roughnessFactor=mix(roughnessFactor,.75,mud);
        float bead=smoothstep(.72,.86,vn3(at*95.));roughnessFactor=mix(roughnessFactor,.04,bead*.6);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+(vec3(vn3(at*95.+3.),vn3(at*95.+9.),vn3(at*95.+17.))-.5)*bead*.7);');
  };
  m.customProgramCacheKey = () => 'wash' + dirt + blood;
  return m;
};
const dark = (color, roughness, metalness = 0) => new T.MeshStandardMaterial({ color, roughness, metalness });
// Finishes by the names both car files share.
function finishes(paint, { dirt, blood, head, tail }) {
  const glass = new T.MeshPhysicalMaterial({ color: 0x030506, roughness: 0.16, metalness: 0, specularIntensity: 0.2, envMapIntensity: 1.6 });
  const chrome = dark(0x9aa3a8, 0.18, 1), trim = dark(0x0b0c0e, 0.45, 0.2);
  return {
    Paint: wash(new T.MeshPhysicalMaterial({ color: paint, roughness: 0.34, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.17, envMapIntensity: 1.25 }), dirt, blood),
    Windows: glass, Glass: glass, Chrome: chrome, Silver: chrome, Machined: chrome, Badge: chrome,
    Rim: dark(0x15171a, 0.3, 0.9), Rubber: dark(0x08090a, 0.8), Trim: trim, Carbon: dark(0x0a0b0d, 0.3, 0.3), Cabin: dark(0x07080a, 0.8), Interior: dark(0x07080a, 0.8), Detail: trim, White: dark(0x6b7073, 0.5),
    Caliper: dark(0x9c0f0a, 0.4),
    Head: new T.MeshStandardMaterial({ color: 0x889099, roughness: 0.1, metalness: 0.4, emissive: 0xcfe9ff, emissiveIntensity: head }),
    Reflector: new T.MeshStandardMaterial({ color: 0xaab4bb, roughness: 0.12, metalness: 0.7 }),
    Tail: new T.MeshStandardMaterial({ color: 0x300404, roughness: 0.15, emissive: 0xff1408, emissiveIntensity: tail }),
  };
}
export async function vehicle(file, paint, look) {
  const model = await loadModel('assets/cars/' + file + '.glb');
  if (!model) throw Error('Title car missing: ' + file);
  const kinds = finishes(paint, look), wheels = [], root = new T.Group();
  model.traverse((o) => {
    if (/^Wheel_/.test(o.name)) wheels.push(o);
    if (o.isMesh) o.material = kinds[o.material.name] ?? kinds.Trim;
  });
  root.add(model);
  const box = new T.Box3().setFromObject(model), mid = box.getCenter(new T.Vector3());
  model.position.x -= mid.x;
  model.position.z -= mid.z;
  model.position.y -= box.min.y;
  // The dark patch that keeps it on the ground.
  const under = new T.Mesh(new T.PlaneGeometry(2.9, 5.3).rotateX(-Math.PI / 2), new T.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    vertexShader: 'varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec2 q;void main(){vec2 e=smoothstep(1.,.55,abs(q));gl_FragColor=vec4(0.,0.,0.,e.x*e.y*.93);}',
  }));
  under.position.y = 0.012;
  root.add(under);
  return { root, wheels, kinds };
}
