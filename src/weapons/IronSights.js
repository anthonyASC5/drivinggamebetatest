import * as T from 'three';
import { canvasMap } from '../world.js';
import { flatten, loadModel } from '../systems/Models.js';
import { assemble } from './Arsenal.js';
import { forge } from './Forge.js';
import { blank, melee, weapons } from './Catalog.js';
import { frame, gestures, reloads, routine, swings } from './Moves.js';

const { clamp, lerp } = T.MathUtils;
const V = T.Vector3;
// The first-person rig: sculpted hands, the weapon and everything it does.
// Models are shortened uniformly so a near wall cannot cut the sight line.
export async function ironSights(scene, sound) {
  const rig = new T.Group();
  scene.add(rig);
  rig.visible = false;
  rig.scale.setScalar(0.54);
  // The flashlight is centimetres from the camera. A material capture keeps its
  // inverse-square falloff from washing out the gun.
  const matcap = canvasMap(256, 256, (c) => {
    const grad = c.createLinearGradient(0, 0, 0, 256);
    ['#eaf1ff', '#a9b4c4', '#7d8794', '#656d79', '#4a505b', '#5e554c', '#2f3238'].forEach((v, k) => grad.addColorStop(k / 6, v));
    c.fillStyle = grad;
    c.fillRect(0, 0, 256, 256);
    for (const [x, y, r, a] of [[78, 58, 70, '#ffffffb0'], [206, 120, 56, '#cfe0ff70'], [120, 226, 80, '#ffb46a3a']]) {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, a);
      g.addColorStop(1, '#ffffff00');
      c.fillStyle = g;
      c.fillRect(0, 0, 256, 256);
    }
  });
  const shade = (color) => new T.MeshMatcapMaterial({ color, matcap });
  // Skin and cloth use the same capture, softened, with their sculpted colours.
  const soft = canvasMap(128, 128, (c) => {
    const g = c.createRadialGradient(50, 40, 8, 64, 64, 78);
    ['#f4f1ee', '#c3bcb6', '#7f7a78', '#3b3a3f'].forEach((v, k) => g.addColorStop(k / 3, v));
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const hide = { Skin: 1.7, Cloth: 2.1, Nail: 1.8 };
  const model = await loadModel('assets/actors/arms.glb');
  // Upper sleeves run from each cuff back to a shoulder, however far the hand goes.
  const sleeve = new T.CylinderGeometry(0.066, 0.092, 1, 20, 6, true).translate(0, -0.5, 0);
  {
    const { position } = sleeve.attributes;
    for (let i = 0; i < position.count; i++) {
      const w = 1 + 0.05 * Math.sin(position.getY(i) * 31 + i);
      position.setXYZ(i, position.getX(i) * w, position.getY(i), position.getZ(i) * w);
    }
    sleeve.computeVertexNormals();
  }
  const wool = new T.MeshMatcapMaterial({ matcap: soft, color: 0x55645a, side: T.DoubleSide });
  const cuffs = [];
  function upper(hand, end, side) {
    const mesh = new T.Mesh(sleeve, wool);
    mesh.layers.set(1);
    mesh.frustumCulled = false;
    rig.add(mesh);
    cuffs.push({ mesh, hand, end, shoulder: new V(side * 0.36, -0.52, 0.34) });
  }
  function arm(name, flip) {
    const g = new T.Group(), node = model?.getObjectByName(name);
    node?.traverse((o) => {
      if (!o.isMesh) return;
      const geometry = flatten(o, node.parent);
      geometry.setAttribute('color', o.geometry.attributes.color);
      const k = hide[o.material.name] ?? 1.6;
      const mesh = new T.Mesh(geometry, new T.MeshMatcapMaterial({ vertexColors: true, matcap: soft, color: new T.Color(k, k, k), side: T.DoubleSide }));
      mesh.layers.set(1);
      mesh.frustumCulled = false;
      g.add(mesh);
      if (o.material.name === 'Cloth') {
        // The open end of the sleeve is the ring of points farthest from the hand.
        const at = geometry.attributes.position, end = new V(), v = new V();
        let far = 0, n = 0;
        for (let i = 0; i < at.count; i++) far = Math.max(far, v.fromBufferAttribute(at, i).length());
        for (let i = 0; i < at.count; i++) if (v.fromBufferAttribute(at, i).length() > far - 0.035) { end.add(v); n++; }
        g.userData.end = end.divideScalar(n).multiplyScalar(0.93);
      }
    });
    if (flip) g.scale.x = -1;
    return g;
  }
  // Right hand on the grip. The left is a curled and an open copy sharing a wrist.
  const right = arm('Grip'), fist = arm('Grip', true), left = new T.Group(), curled = arm('Wheel'), open = arm('Reach');
  left.add(curled, open);
  const holder = new T.Group(), second = new T.Group();
  rig.add(holder, second, left);
  holder.add(right);
  second.add(fist);
  upper(right, right.userData.end, 1);
  upper(fist, fist.userData.end, -1);
  upper(curled, curled.userData.end, -1);
  upper(open, open.userData.end, -1);
  const loader = forge('Loader');
  loader.traverse((o) => {
    if (!o.isMesh) return;
    o.layers.set(1);
    o.material = shade(o.material.color.clone().multiplyScalar(1.8));
  });
  left.add(loader);
  loader.position.set(0.0, 0.085, 0.045);
  loader.visible = false;
  // Weapons are assembled on first use and again when their parts change.
  const shelf = new Map();
  function weapon(name, build) {
    const plain = name === 'Akimbo' ? 'Desert Eagle' : name, key = plain + JSON.stringify(build ?? '');
    if (shelf.get(name)?.key === key) return shelf.get(name);
    shelf.get(name)?.group.removeFromParent();
    shelf.get(name)?.twin?.removeFromParent();
    const group = new T.Group(), inner = plain === 'Fists' ? new T.Group() : assemble(plain, build ?? blank(), shade);
    group.add(inner);
    if (melee(name) && name !== 'Fists') {
      // A handle runs along the fist's own axis: up and a little forward.
      inner.rotation.x = 1.12;
      inner.position.set(0.001, -0.032, 0.026);
    }
    group.userData = inner.userData;
    const entry = { key, group, inner };
    if (name === 'Akimbo') {
      entry.twin = inner.clone(true);
      second.add(entry.twin);
    }
    holder.add(group);
    group.visible = false;
    shelf.set(name, entry);
    return entry;
  }
  // Two-hand hold, worked out per weapon: fingers forward and across, palm up.
  const along = new V(0.5, 0.42, -0.76).normalize(), palm = new V(0.25, 0.8, 0.55), across = new V(), hold = new T.Quaternion(), basis = new T.Matrix4();
  function facing(fingers, normal, out) {
    const y = across.copy(fingers).normalize().clone(), x = new V().crossVectors(y, normal).normalize(), z = new V().crossVectors(x, y);
    return out.setFromRotationMatrix(basis.makeBasis(x, y, z));
  }
  facing(along, palm, hold);
  const pistolHold = facing(new V(0.72, 0.45, -0.5), new V(-0.35, 0.35, 0.86), new T.Quaternion()), rackHold = facing(new V(0.66, 0.5, -0.4), new V(0.1, -0.75, 0.6), new T.Quaternion()), flat = facing(new V(0.35, 0.72, -0.6), new V(0.5, -0.55, -0.4), new T.Quaternion());
  const q = new T.Quaternion(), a = new V(), b = new V(), at = [0, 0, 0, 0, 0, 0], extra = [0, 0, 0, 0, 0, 0], hand = [0, 0, 0, 0, 0], mg = [0, 0, 0, 0], one = [0], ready = [0, 0, 0, 0, 0, 0], free = new T.Object3D();
  let show = null, gesture = null, clock = 0, spin = 0, draw = 1, lastName = '', side = 1;
  const cue = (name) => name && sound?.cue?.(name);
  function fire(cues, was, now) {
    for (const [u, name] of cues ?? []) if (was < u && now >= u) cue(name);
  }
  function stretchCuffs(side = -1) {
    rig.updateMatrixWorld(true);
    for (const { mesh, hand, end, shoulder } of cuffs) {
      let shown = true;
      for (let n = hand; n && n !== rig; n = n.parent) shown &&= n.visible;
      mesh.visible = shown;
      if (!shown) continue;
      rig.worldToLocal(hand.localToWorld(a.copy(end)));
      mesh.position.copy(a);
      a.x -= hand === open || hand === curled ? -side * shoulder.x : shoulder.x;
      a.y -= shoulder.y;
      a.z -= shoulder.z;
      mesh.scale.y = a.length();
      mesh.quaternion.setFromUnitVectors(across.set(0, 1, 0), a.normalize());
    }
  }
  const api = {
    rig,
    get twin() {
      return second;
    },
    get inspecting() {
      return !!show;
    },
    get busy() {
      return !!gesture;
    },
    // How long the running inspection lasts, for the tests and the HUD.
    get routine() {
      return show && { total: show.total, moves: show.list.map((m) => m.name), t: show.t };
    },
    inspect(name) {
      if (gesture) return;
      show = { ...routine(name), t: 0, i: 0, at: 0 };
    },
    cancel() {
      show = null;
    },
    act(name) {
      show = null;
      gesture = { ...gestures[name], t: 0 };
      return gesture.len;
    },
    turnDrum() {
      spin += Math.PI / 3;
    },
    pose(camera, o) {
      const { name, build, kick, blend, dt } = o, spec = weapons[name], hit = melee(name), pistol = !!spec.pistol;
      clock += dt;
      if (name !== lastName) {
        lastName = name;
        draw = 0;
        show = null;
        side = 1;
      }
      draw = Math.min(1, draw + dt * 3.4);
      const entry = weapon(name, build), data = entry.group.userData;
      api.settle();
      rig.visible = true;
      rig.position.copy(camera.position);
      rig.quaternion.copy(camera.quaternion);
      for (const e of shelf.values()) {
        e.group.visible = e === entry;
        if (e.twin) e.twin.visible = e === entry;
      }
      second.visible = name === 'Akimbo' || name === 'Fists';
      // Ready pose: at the hip, or with the sights on the centre ray.
      const reach = lerp(pistol ? 0.36 : 0.33, pistol ? 0.4 : 0.41, blend);
      if (hit) {
        at[0] = name === 'Fists' ? 0.17 : 0.19;
        at[1] = name === 'Fists' ? -0.19 : -0.21;
        at[2] = -0.42;
        at[3] = name === 'Fists' ? 0.25 : -0.18;
        at[4] = 0.1;
        at[5] = /Bat|Crowbar|Slugger|Stick|Axe/.test(name) ? -0.35 : -0.22;
      } else {
        at[0] = lerp(pistol ? 0.15 : 0.17, 0, blend);
        at[1] = -(data.sight + 0.004) - (pistol ? 0.075 : 0.085) * (1 - blend);
        at[2] = -reach + kick * 0.065;
        at[3] = kick * 0.62;
        at[4] = 0.035 * (1 - blend);
        at[5] = 0;
      }
      // Breathing, footfalls and the raised carry of a run.
      const calm = 1 - blend * 0.85, run = o.run * (1 - blend), step = o.step;
      at[0] += (0.0035 * Math.sin(clock * 0.9) + o.walk * 0.011 * Math.sin(step) + run * 0.03 * Math.sin(step)) * calm;
      at[1] += (0.004 * Math.sin(clock * 1.7) - o.walk * 0.009 * Math.abs(Math.cos(step)) - run * 0.02 * Math.abs(Math.cos(step))) * calm;
      at[5] += (o.walk * 0.012 + run * 0.05) * Math.sin(step) * calm;
      if (run > 0.001) {
        at[0] += (hit ? 0.02 : -0.03) * run;
        at[1] += (hit ? 0.05 : 0.105) * run;
        at[2] += 0.05 * run;
        at[3] += (hit ? 0.35 : 0.72) * run;
        at[4] += (hit ? 0 : 0.34) * run;
        at[5] += (hit ? -0.1 : 0.3) * run;
      }
      at[1] -= (1 - draw) ** 2 * 0.34;
      at[3] -= (1 - draw) ** 2 * 0.7;
      // The free hand starts from wherever this weapon wants it.
      const support = data.support, twoHanded = !!support && name !== 'Akimbo';
      hand.fill(0);
      if (!twoHanded) [hand[0], hand[1], hand[2], hand[4]] = [-0.2, -0.4, 0.1, 1];
      let magPose = null, cylinder = 0, load = false, loose = false;
      for (let i = 0; i < 6; i++) ready[i] = at[i];
      const apply = (move, u, was) => {
        frame(move.gun, u, extra);
        loose = !!move.loose && u > 0.13 && u < 0.86;
        for (let i = 0; i < 6; i++) at[i] += extra[i];
        if (move.hand) frame(move.hand, u, hand);
        if (move.mag) magPose = frame(move.mag, u, mg);
        if (move.swing) cylinder = frame(move.swing, u, one)[0];
        if (move.loader) load = u > move.loader[0] && u < move.loader[1];
        fire(move.cues, was, u);
      };
      if (o.reload > 0) {
        show = null;
        const u = 1 - o.reload / o.reloadTime, was = u - dt / o.reloadTime;
        apply(name === 'Akimbo' ? reloads.pair : data.pivot ? reloads.cylinder : reloads.magazine, u, was);
      } else if (gesture) {
        const was = gesture.t / gesture.len;
        gesture.t += dt;
        apply(gesture, Math.min(1, gesture.t / gesture.len), was);
        if (gesture.t >= gesture.len) gesture = null;
      } else if (show) {
        const move = show.list[show.i], was = show.at / move.len;
        show.t += dt;
        show.at += dt;
        apply(move, Math.min(1, show.at / move.len), was);
        if (show.at >= move.len) {
          show.i++;
          show.at = 0;
          if (show.i >= show.list.length) show = null;
        }
      }
      if (hit && o.swing > 0) {
        const path = swings[spec.swing], u = 1 - o.swing;
        frame(path, u, extra);
        if (name === 'Fists' && o.hand) for (let i = 0; i < 6; i++) hand[i] ??= 0;
        const mine = name !== 'Fists' || !o.hand;
        if (mine) for (let i = 0; i < 6; i++) at[i] += extra[i];
      }
      holder.position.set(at[0], at[1], at[2]);
      holder.rotation.set(at[3], at[4], at[5]);
      // While the weapon spins or flies, the hand stays where it was.
      right.visible = true;
      right.position.set(0, 0, 0);
      right.quaternion.identity();
      if (loose) {
        free.position.set(ready[0], ready[1] + extra[1] * 0.12 - 0.012, ready[2]);
        free.rotation.set(ready[3], ready[4], ready[5]);
        holder.updateMatrix();
        free.updateMatrix();
        free.matrix.premultiply(new T.Matrix4().copy(holder.matrix).invert()).decompose(right.position, right.quaternion, a);
      }
      if (second.visible) {
        // The other fist, or the other pistol, mirrors the first.
        const punch = name === 'Fists' && o.swing > 0 && o.hand;
        second.position.set(-at[0], at[1] + (o.leftHand ? 0 : 0), at[2]);
        second.rotation.set(at[3], -at[4], -at[5]);
        if (punch) {
          second.position.add(a.set(-extra[0], extra[1], extra[2]));
          second.rotation.x += extra[3];
        }
        if (name === 'Akimbo') {
          const mine = o.leftHand ? second : holder, other = o.leftHand ? holder : second;
          other.position.z = -reach + (at[2] + reach - kick * 0.065);
          other.rotation.x = at[3] - kick * 0.62;
          void mine;
        }
      }
      // Magazine or cylinder.
      const m = data.mag;
      if (m) {
        m.position.copy(data.rest);
        m.rotation.set(0, 0, 0);
        m.visible = true;
        if (magPose) {
          m.position.x += magPose[0];
          m.position.y += magPose[1];
          m.position.z += magPose[2];
          m.rotation.set(magPose[3] * 0.25, magPose[3], 0);
        }
        if (cylinder) {
          const [px, py] = data.pivot, c = Math.cos(cylinder), s = Math.sin(cylinder), x = data.rest.x - px, y = data.rest.y - py;
          m.position.set(px + x * c - y * s, py + x * s + y * c, data.rest.z);
          m.rotation.z = cylinder;
        } else if (name === 'Grenade Launcher') m.rotation.z = spin;
      }
      // A pump gun's fore-end runs back and forward between shots.
      const pump = data.pump;
      if (pump) pump.position.z = -0.35 + 0.075 * Math.sin(Math.PI * clamp((0.78 - (o.cycle ?? 0)) / 0.5, 0, 1)) * (o.cycle > 0 ? 1 : 0);
      // Place the left hand in the weapon's space, then in the rig's.
      const s = clamp(hand[3], 0, 2), magAt = data.mag && (name === 'Desert Eagle' ? a.set(-0.03, 0.035, -0.055) : a.copy(data.rest).add(b.set(0, name === 'P90' ? 0.02 : data.spec?.mag || name === 'Sniper' ? -0.035 : -0.045, name === 'AK-47' ? -0.165 : name === 'M4' ? -0.082 : name === 'P90' ? 0.08 : 0)));
      const visible = twoHanded || hand[1] > -0.38 || (gesture && true);
      left.visible = !!visible && name !== 'Fists' && name !== 'Akimbo' || (!!gesture && (name === 'Fists' || name === 'Akimbo'));
      if (left.visible) {
        const free = !twoHanded || (gesture && !data.support);
        if (twoHanded && !gesture) {
          b.fromArray(support);
          if (data.spec?.grip && build?.grip === 1) b.y -= 0.045;
          if (s > 0 && magAt) b.lerp(magAt, Math.min(1, s));
          if (s > 1) b.lerp(across.fromArray(data.rack), s - 1);
          q.copy(pistol && s < 0.5 ? pistolHold : hold);
          if (s > 1) q.slerp(rackHold, s - 1);
          if (hand[4]) q.slerp(flat, hand[4] * 0.8);
          b.x += hand[0];
          b.y += hand[1];
          b.z += hand[2];
          // Wrist to knuckles is about nine centimetres.
          b.addScaledVector(across.set(0, 1, 0).applyQuaternion(q), pistol && s < 0.5 ? -0.07 : -0.085).addScaledVector(across.set(0, 0, 1).applyQuaternion(q), -0.022);
          b.applyEuler(holder.rotation).add(holder.position);
          left.position.copy(b);
          left.quaternion.setFromEuler(holder.rotation).multiply(q);
        } else {
          // Free of the weapon, the hand works in front of the camera.
          left.position.set(-0.1 + hand[0], -0.2 + hand[1], -0.34 + hand[2]);
          facing(b.set(0.3, 0.42, -0.85), across.set(0.35, -0.75, -0.2).clone(), left.quaternion);
          void free;
        }
        const spread = hand[4] > 0.5;
        open.visible = spread;
        curled.visible = !spread;
        loader.visible = load;
      }
      stretchCuffs();
      return holder;
    },
    // Scripted moments: an arm straining for something on the floor...
    stretch(camera, target, k) {
      rig.visible = true;
      rig.position.copy(camera.position);
      rig.quaternion.copy(camera.quaternion);
      rig.updateMatrixWorld(true);
      holder.visible = second.visible = loader.visible = curled.visible = false;
      left.visible = open.visible = true;
      rig.worldToLocal(a.copy(target));
      const far = a.length(), side = Math.sign(a.x) || -1;
      left.scale.x = side < 0 ? 1 : -1;
      b.set(side * 0.3, -0.34, -0.35);
      a.normalize().multiplyScalar(Math.max(0.3, far - 0.22));
      left.position.lerpVectors(b, a, k);
      facing(across.copy(a).sub(b).normalize().clone(), new V(0, -0.8, -0.55), left.quaternion);
      stretchCuffs(side);
    },
    // ...and the revolver brought up in one hand.
    present(camera, dt, kick = 0) {
      api.pose(camera, { name: 'Desert Eagle', kick, blend: 0.72, dt, run: 0, walk: 0, step: 0, reload: 0, reloadTime: 1, swing: 0, leftHand: true });
    },
    settle() {
      holder.visible = true;
      left.scale.x = 1;
    },
    // Assemble ahead of time so that the first draw never hitches.
    prepare(name, build) {
      weapon(name, build);
    },
    bore: (name) => shelf.get(name)?.group.userData.bore || 0.09,
    barrel: (name) => shelf.get(name)?.group.userData.muzzle ?? -0.4,
    muzzle(out, name) {
      const d = shelf.get(name)?.group.userData;
      return holder.localToWorld(out.set(0, d?.bore ?? 0.09, d?.muzzle ?? -0.4));
    },
  };
  return api;
}
