import * as T from 'three';
import { canvasMap } from '../world.js';
import { flatten, loadModel } from '../systems/Models.js';
import { clip, flesh, grainMap, inverses, joints, skeleton } from './Rig.js';

export const infected = ['slow', 'medium', 'fast', 'police', 'green', 'scary', 'woman'],
  survivors = ['player', 'dealer', 'kate', 'shifu', 'alex', 'marksman', 'gina', 'nurse', 'sterling', 'mia'];
export async function actors() {
  const levels = {};
  await Promise.all(
    [...infected, ...survivors].map(async (name) => {
      const model = await loadModel('assets/actors/' + name + '.glb');
      if (!model) throw Error('Character missing: ' + name);
      levels[name] = ['Full', 'Mid', 'Far'].map((level) => {
        const node = model.getObjectByName(level);
        let mesh;
        node.traverse((o) => (mesh ??= o.isMesh ? o : undefined));
        const g = flatten(mesh, model), { color, skinIndex, skinWeight } = mesh.geometry.attributes;
        g.setAttribute('color', color);
        g.setAttribute('skinIndex', skinIndex);
        g.setAttribute('skinWeight', skinWeight);
        g.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), 1.6);
        return g;
      });
    }),
  );
  const grain = grainMap();
  const tints = [0xffffff, 0xdedad0, 0xc9d2d6, 0xe8d6c6, 0xbfc4b4].map((c) => flesh(c, grain, true)), living = flesh(0xffffff, grain, false);
  const shadowMat = new T.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      map: canvasMap(64, 64, (c) => {
        const gradient = c.createRadialGradient(32, 32, 5, 32, 32, 32);
        gradient.addColorStop(0, '#000e');
        gradient.addColorStop(1, '#0000');
        c.fillStyle = gradient;
        c.fillRect(0, 0, 64, 64);
      }),
    }),
    shadowGeo = new T.PlaneGeometry(1.13, 0.87).rotateX(-Math.PI / 2);
  // Police wear their title; the plates ride on the chest joint.
  const title = canvasMap(256, 64, (c) => {
    c.fillStyle = '#cfd2d4';
    c.font = '900 58px Arial';
    c.textAlign = 'center';
    c.fillText('POLICE', 128, 52, 246);
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 260; i++) c.fillRect(Math.random() * 256, Math.random() * 64, Math.random() * 5, 1.5);
  });
  const badge = new T.MeshStandardMaterial({ map: title, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
  return function create(name) {
    const dead = infected.includes(name),
      bones = skeleton(),
      root = new T.Group(),
      skin = new T.SkinnedMesh(levels[name][dead ? 2 : 0], dead ? tints[Math.floor(Math.random() * tints.length)] : living),
      mixer = new T.AnimationMixer(root),
      style = dead ? name : '';
    root.add(bones.Hips, skin);
    skin.bind(new T.Skeleton(joints.map(([n]) => bones[n]), inverses), new T.Matrix4());
    skin.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), 1.6);
    skin.boundingBox = new T.Box3(new T.Vector3(-1, -0.2, -1), new T.Vector3(1, 2.2, 1));
    skin.layers.set(1);
    if (name === 'player') skin.castShadow = true;
    if (name === 'police')
      for (const s of [-1, 1]) {
        const plate = new T.Mesh(new T.PlaneGeometry(0.21, 0.052), badge);
        plate.position.set(0, s < 0 ? 0.255 : 0.2, s * (s < 0 ? 0.158 : 0.142));
        plate.rotation.y = s < 0 ? Math.PI : 0;
        plate.layers.set(1);
        bones.Chest.add(plate);
      }
    if (!dead) {
      const ground = new T.Mesh(shadowGeo, shadowMat);
      ground.position.y = 0.03;
      ground.layers.set(1);
      root.add(ground);
      root.userData.shadow = ground;
    }
    // The look is laid over the clip. Held poses are not rewritten by the mixer,
    // so last frame's turn has to come off before another goes on.
    let last, gaze = 0, tilt = 0, heed = 0, turned = false;
    const posed = { Head: new T.Quaternion(), Chest: new T.Quaternion() };
    const settle = () => {
      if (turned) for (const k in posed) bones[k].quaternion.copy(posed[k]);
      turned = false;
    };
    const local = new T.Vector3(), turn = new T.Quaternion(), euler = new T.Euler(0, 0, 0, 'YXZ');
    return {
      root,
      bones,
      name,
      // 0 is the close sculpt, 2 the distant silhouette.
      detail(level) {
        skin.geometry = levels[name][level];
      },
      once(name) {
        return /death|fall|offer|bow|handover|claw|bash|lunge/.test(name);
      },
      length: (name) => clip(name, style).duration,
      play(name, dt, restart) {
        settle();
        const action = mixer.clipAction(clip(name, style));
        if (action !== last || restart) {
          if (last !== action) last?.fadeOut(0.16);
          action.reset();
          if (last && last !== action) action.fadeIn(0.16);
          action.play();
          if (dead && name !== 'hit') action.time = Math.random() * 0.3;
          if (this.once(name)) {
            action.time = 0;
            action.setLoop(T.LoopOnce, 1);
            action.clampWhenFinished = true;
          }
          last = action;
        }
        mixer.update(dt);
      },
      // Turn the head, then the shoulders, towards a point in the world.
      watch(eye, dt, reach = 9, strength = 1) {
        settle();
        for (const k in posed) posed[k].copy(bones[k].quaternion);
        turned = true;
        root.worldToLocal(local.copy(eye));
        const near = local.length() < reach, k = 1 - Math.exp(-5 * dt), high = bones.Head.getWorldPosition(turn_).y;
        gaze += ((near ? T.MathUtils.clamp(Math.atan2(-local.x, -local.z), -1.15, 1.15) : 0) - gaze) * k;
        tilt += ((near ? T.MathUtils.clamp((eye.y - high - 0.1) / Math.max(0.8, Math.hypot(local.x, local.z)), -0.5, 0.5) : 0) - tilt) * k;
        // How closely they attend changes gradually too, or the head snaps round.
        heed += (strength - heed) * k;
        strength = heed;
        bones.Head.quaternion.premultiply(turn.setFromEuler(euler.set(tilt * 0.8 * strength, gaze * 0.68 * strength, 0)));
        bones.Chest.quaternion.premultiply(turn.setFromEuler(euler.set(0, gaze * 0.24 * strength, 0)));
      },
    };
  };
}
const turn_ = new T.Vector3();
