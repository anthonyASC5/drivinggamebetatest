import { infectedModels } from '../zombies/InfectedModels.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { canvasMap } from '../world.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const clips = new Map();
function clip(name, z) {
  const id = name + z;
  if (clips.has(id)) return clips.get(id);
  const tracks = {},
    times = [],
    duration =
      {
        death: 1,
        fall: 0.74,
        attack: 0.74,
        menace: 3.3,
        reload: 1.7,
        fire: 0.105,
        hit: 0.32,
        jump: 0.7,
        run: 0.61,
        sprint: 0.48,
      }[name] || 0.93;
  for (let i = 0; i <= 16; i++) {
    const t = i / 16,
      a = t * 6.283,
      f = Math.sin(a),
      pulse = Math.sin(t * Math.PI),
      down = /death|fall/.test(name) ? t : 0;
    times.push(t * duration);
    const rot = (b, x = 0, y = 0, r = 0) => {
      (tracks[b] ??= []).push(...new T.Quaternion().setFromEuler(new T.Euler(x, y, r)).toArray());
    };
    const stride =
      { walk: 0.48, run: 0.74, sprint: 0.88, back: -0.44, left: 0.35, right: 0.35, wander: 0.37 }[name] || 0;
    if (name === 'menace') {
      rot('Hips', 0.04, 0, 0.01 * f);
      rot('Chest', -0.32 + 0.049 * f, 0.16, 0.08);
      rot('Head', 0.04 + 0.066 * f, -0.16 + 0.09 * Math.sin(a * 2), 0.21 + 0.12 * f);
      for (const k of ['L', 'R']) {
        const left = k === 'L';
        rot('Leg' + k, left ? 0.17 : -0.16, 0, left ? -0.16 : 0.1);
        rot('Shin' + k, -0.14);
        rot('Arm' + k, left ? 1.73 + 0.14 * f : 0.68 - 0.09 * f, 0, left ? -0.24 : 0.38);
        rot('Fore' + k, left ? 0.45 + 0.15 * f : 0.42, 0, left ? 0.22 : -0.2);
      }
      (tracks.height ??= []).push(0, 0.91 + 0.014 * f, 0);
      continue;
    }
    if (name === 'sit') {
      rot('Hips', 0);
      rot('Chest', -0.19 + 0.025 * f, 0, 0.12);
      rot('Head', -0.48 + 0.035 * f, 0.12, 0.32);
      for (const k of ['L', 'R']) {
        const left = k === 'L';
        rot('Leg' + k, left ? 2.29 : 1.78, left ? 0.22 : -0.28);
        rot('Shin' + k, left ? -1.71 : -0.65);
        rot('Arm' + k, left ? 0.96 : 0.26, 0, left ? -0.25 : 0.35);
        rot('Fore' + k, left ? 0.55 : 0.34);
      }
      (tracks.height ??= []).push(0, 0.176, 0);
      continue;
    }
    const hit = name === 'hit' ? pulse : 0,
      up = name === 'jump' ? pulse : 0;
    rot('Hips', down * 1.55, 0, 0.08 * f * stride);
    rot('Chest', (z ? -0.29 : -0.09) - stride * 0.13 + hit * 0.58 + 0.016 * f, 0, 0.04 * f);
    rot('Head', z ? 0.14 : 0.06, 0.06 * f, z ? 0.19 : 0);
    for (const s of [-1, 1]) {
      let k = s < 0 ? 'L' : 'R',
        swing = s * f * stride,
        side = name === 'left' ? -1 : name === 'right' ? 1 : 0;
      rot('Leg' + k, swing + up * (s > 0 ? 1 : 0.35), 0, s * 0.102 + side * swing);
      rot('Shin' + k, -Math.max(0, -s * Math.cos(a)) * Math.abs(stride) * 1.48 - 0.1 - up * 0.8);
      if (z) {
        rot('Arm' + k, 0.88 + 0.45 * s * f * stride + (name === 'attack' ? 1.27 * pulse : 0), 0, s * 0.21);
        rot('Fore' + k, 0.36 + 0.12 * f);
      } else {
        const raised = name === 'aim' || name === 'fire',
          load = name === 'reload' ? pulse : 0;
        rot(
          'Arm' + k,
          (s > 0 ? 0.89 : 1.12) + (raised ? 0.24 : 0) - load * 0.4 - stride * 0.26,
          s < 0 ? -0.56 : -0.06,
          s * 0.09,
        );
        rot(
          'Fore' + k,
          (s > 0 ? 1.14 : 0.66) + load * 0.8 + (name === 'fire' ? 0.13 * pulse : 0),
          s < 0 ? -0.49 : 0,
        );
        rot('Hand' + k, s > 0 ? -(2.03 + (raised ? 0.24 : 0)) + stride * 0.26 : 0);
      }
    }
    (tracks.height ??= []).push(0, 0.94 - 0.82 * down + Math.abs(stride * f) * 0.056 - 0.07 * up, 0);
  }
  const c = new T.AnimationClip(
    id,
    duration,
    Object.entries(tracks).map(([b, v]) =>
      b === 'height'
        ? new T.VectorKeyframeTrack('Hips.position', times, v)
        : new T.QuaternionKeyframeTrack(b + '.quaternion', times, v),
    ),
  );
  clips.set(id, c);
  return c;
}
export async function actors() {
  const models = await Promise.all(
    [0, 1, 2, 3].map(
      async (i) =>
        (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('assets/actors/' + i + '.glb'))
          .scene,
    ),
  );
  const levels = models.map((model, i) => {
    if (i) return infectedModels(model.getObjectByProperty('isSkinnedMesh', true), i);
  });
  const tex = new T.DataTexture(
    Uint8Array.from({ length: 64 * 64 * 4 }, (_, i) => (i % 4 >= 2 ? 255 : 80 + Math.random() * 96)),
    64,
    64,
  );
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.setScalar(5);
  tex.needsUpdate = true;
  const materials = Array.from({ length: 8 }, (_, i) => {
    const m = new T.MeshStandardMaterial({
      vertexColors: true,
      color: new T.Color().setHSL(i * 0.17, 0.24, 0.76),
      roughness: 0.78,
      normalMap: tex,
      normalScale: new T.Vector2(0.19, 0.19),
    });
    m.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 bindPos;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n bindPos=position;');
      shader.fragmentShader = 'varying vec3 bindPos;\n' + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `
 #include <roughnessmap_fragment>
 vec2 uvBlood=bindPos.xy*vec2(13.,4.)+bindPos.z*.72;
 float streak=texture2D(normalMap,uvBlood*.16).r;
 float wound=length((bindPos.xy-vec2(.034,1.395))*vec2(6.,2.35));
 wound=min(wound,length((vec2(abs(bindPos.x),bindPos.y)-vec2(.23,.946))*vec2(14.,4.8))+.23);
 float blood=1.-smoothstep(.58,.95,wound+streak*.76);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.163,.002,.005),blood);
 roughnessFactor-=blood*.36;
 if(vColor.r>.86 && vColor.g>.57 && bindPos.y>1.60)totalEmissiveRadiance+=vec3(2.1,.62,.11);
 float stain=fract(sin(dot(floor(vec3(vNormalMapUv,1.)*42.),vec3(17.,44.,6.)))*313.);
 if(vColor.g>.205 && vColor.r>.18){
 diffuseColor.rgb*=.59+.41*stain;
 roughnessFactor=.27+.45*stain;
 totalEmissiveRadiance+=vec3(.044,.009,.004)*pow(1.-abs(dot(normalize(vViewPosition),normalize(vNormal))),2.)*exp(-length(vViewPosition)*.025);
 }`,
      );
    };
    return m;
  });
  const shadowMat = new T.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      map: canvasMap(64, 64, (c) => {
        let gradient = c.createRadialGradient(32, 32, 5, 32, 32, 32);
        gradient.addColorStop(0, '#000e');
        gradient.addColorStop(1, '#0000');
        c.fillStyle = gradient;
        c.fillRect(0, 0, 64, 64);
      }),
    }),
    shadowGeo = new T.PlaneGeometry(1.13, 0.87).rotateX(-Math.PI / 2);
  return function create(i) {
    const root = clone(models[i]),
      mixer = new T.AnimationMixer(root);
    let skin;
    root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        if (i) {
          skin = o;
          o.geometry = levels[i].full;
          o.material = materials[Math.floor(Math.random() * 8)];
          o.layers.set(1);
          o.castShadow = false;
        } else {
          o.material.normalMap = tex;
          o.material.normalScale.set(0.07, 0.07);
          o.material.roughness = 0.56;
          o.material.color.multiplyScalar(1.65);
        }
        o.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), 1.5);
      }
    });
    if (!i) {
      const ground = new T.Mesh(shadowGeo, shadowMat);
      ground.position.y = 0.03;
      ground.layers.set(1);
      root.add(ground);
    }
    let last;
    return {
      root,
      detail(full) {
        if (skin) skin.geometry = full ? levels[i].full : levels[i].coarse;
      },
      play(name, dt) {
        const action = mixer.clipAction(clip(name, !!i));
        if (action !== last) {
          last?.fadeOut(0.11);
          action.reset().fadeIn(0.11).play();
          if (i && name !== 'hit') action.time = Math.random() * 0.3;
          if (/death|fall/.test(name)) {
            action.time = 0;
            action.setLoop(T.LoopOnce, 1);
            action.clampWhenFinished = true;
          }
          last = action;
        }
        mixer.update(dt);
      },
    };
  };
}
