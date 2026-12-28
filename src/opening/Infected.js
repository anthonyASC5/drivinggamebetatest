import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { flatten, loadModel } from '../systems/Models.js';

const roughness = { Skin: 0.56, Wet: 0.16, Eye: 0.07, Cloth: 0.92, Nail: 0.4 };
const shared = new Map();
export function dress(model) {
  model.traverse((o) => {
    if (!o.isMesh) return;
    const kind = o.material.name;
    if (!shared.has(kind))
      shared.set(
        kind,
        new T.MeshStandardMaterial({ name: kind, vertexColors: true, roughness: roughness[kind] ?? 0.8, side: T.DoubleSide }),
      );
    o.material = shared.get(kind);
    o.layers.set(1);
    o.frustumCulled = false;
  });
  return model;
}
const X = new T.Vector3(),
  Y = new T.Vector3(),
  Z = new T.Vector3(),
  basis = new T.Matrix4();
// Aim +y along a limb while keeping +z as close as possible to a hint.
export function orient(object, along, hint) {
  Y.copy(along).normalize();
  X.crossVectors(Y, hint).normalize();
  Z.crossVectors(X, Y);
  object.quaternion.setFromRotationMatrix(basis.makeBasis(X, Y, Z));
}
const UPPER = 0.28,
  FORE = 0.252;

// The close-up attacker. Every joint is solved in car-local space, so its
// palms stay planted on the glass while the body heaves behind them.
export async function infected() {
  const [headModel, bodyModel] = await Promise.all(['zombie-head', 'zombie-body'].map((n) => loadModel('assets/opening/' + n + '.glb')));
  if (!headModel || !bodyModel) return null;
  dress(headModel);
  dress(bodyModel);
  const root = new T.Group(),
    part = (name) => {
      const o = bodyModel.getObjectByName(name);
      o.removeFromParent();
      root.add(o);
      return o;
    };
  const head = headModel.getObjectByName('Head');
  head.removeFromParent();
  root.add(head);
  const torso = part('Torso'),
    legs = part('Legs'),
    claw = part('Claw');
  const sleeve = part('Upper');
  const arms = [part('ForeL'), part('ForeR')].map((fore, i) => {
    const upper = i ? sleeve.clone() : sleeve,
      hand = new T.Group(),
      skin = claw.clone();
    // One sculpted hand serves both sides.
    if (i) skin.scale.x = -1;
    hand.add(skin);
    root.add(upper, hand);
    return { side: i ? -1 : 1, fore, upper, hand, reach: new T.Vector3(), palm: new T.Vector3(1, 0, 0), up: new T.Vector3(0, 1, 0) };
  });
  claw.removeFromParent();

  // The jaw is a morph: everything below the upper teeth hinges at the ear.
  head.traverse((o) => {
    if (!o.isMesh) return;
    head.updateMatrixWorld(true);
    const g = flatten(o, head);
    g.setAttribute('color', o.geometry.attributes.color);
    const { position } = g.attributes,
      open = new Float32Array(position.count * 3),
      v = new T.Vector3(),
      q = new T.Vector3();
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i);
      // Weight fades across the cheeks and into the throat.
      const lower = T.MathUtils.smoothstep(-v.y, 0.052 + Math.max(0, 0.03 - v.z) * 0.35, 0.078),
        w = lower * T.MathUtils.smoothstep(v.y, -0.165, -0.118) * T.MathUtils.smoothstep(v.z, -0.03, 0.035);
      q.copy(v).sub(X.set(0, -0.03, 0.0));
      q.applyAxisAngle(Y.set(1, 0, 0), 0.32 * w);
      q.add(X).sub(v);
      q.toArray(open, i * 3);
    }
    // Three more targets drag the base of the neck by 10 cm along each axis,
    // which keeps it buried in the collar whatever the head is doing.
    const pulls = [0, 1, 2].map((axis) => {
      const pull = new Float32Array(position.count * 3);
      for (let i = 0; i < position.count; i++) pull[i * 3 + axis] = 0.1 * T.MathUtils.smoothstep(-position.getY(i), 0.095, 0.2);
      return new T.BufferAttribute(pull, 3);
    });
    g.morphAttributes.position = [new T.BufferAttribute(open, 3), ...pulls];
    g.morphTargetsRelative = true;
    o.geometry = g;
    o.position.set(0, 0, 0);
    o.quaternion.identity();
    o.scale.setScalar(1);
    o.updateMorphTargets();
  });
  const mouths = [];
  head.traverse((o) => o.isMesh && mouths.push(o));

  // Matted strands hang from the crown.
  const strands = [];
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 260; i++) {
    const a = rnd() * Math.PI * 2,
      e = 0.35 + rnd() * 0.62,
      r = [0.076, 0.092, 0.096];
    const crown = (el, lift) =>
      new T.Vector3(Math.cos(a) * Math.cos(el) * r[0] * lift, 0.036 + Math.sin(el) * r[1] * lift, -0.016 + Math.sin(a) * Math.cos(el) * r[2] * lift);
    // Leave the face mostly bare, with a few long pieces over the brow.
    const forward = Math.sin(a) > 0.45;
    if (forward && rnd() < 0.45) continue;
    const length = forward ? 0.5 : 0.75 + rnd() * 0.5,
      pts = [];
    for (let k = 0; k < 7; k++) {
      const t = k / 6,
        q = crown(Math.max(-0.35, e + 0.45 - t * length * 1.35), 1.012 + t * 0.045);
      q.x += (rnd() - 0.5) * 0.007 * t;
      q.z += (rnd() - 0.5) * 0.007 * t;
      pts.push(q);
    }
    strands.push(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 14, 0.0007 + rnd() * 0.0011, 5));
  }
  const hair = new T.Mesh(mergeGeometries(strands), new T.MeshStandardMaterial({ color: 0x17120e, roughness: 0.38 }));
  hair.layers.set(1);
  hair.frustumCulled = false;
  head.add(hair);

  const spine = new T.Vector3(),
    forward = new T.Vector3(),
    right = new T.Vector3(),
    shoulder = new T.Vector3(),
    elbow = new T.Vector3(),
    wrist = new T.Vector3(),
    bend = new T.Vector3(),
    d = new T.Vector3();
  const state = {
    pelvis: new T.Vector3(),
    lean: 0.2,
    heading: 0,
    roll: 0,
    gaze: new T.Vector3(),
    tilt: 0,
    jaw: 0,
    offset: new T.Vector3(),
    neck: new T.Vector3(),
  };
  return {
    root,
    head,
    arms,
    state,
    solve() {
      const { pelvis, lean, heading, roll } = state;
      forward.set(Math.sin(heading), 0, Math.cos(heading));
      right.set(forward.z, 0, -forward.x);
      spine.copy(forward).multiplyScalar(Math.sin(lean)).addScaledVector(right, Math.sin(roll)).setY(Math.cos(lean)).normalize();
      torso.position.copy(pelvis);
      d.copy(forward).multiplyScalar(Math.cos(lean)).setY(-Math.sin(lean));
      orient(torso, spine, d);
      legs.position.copy(pelvis);
      legs.rotation.set(0, heading, roll * 0.5);
      state.neck.copy(pelvis).addScaledVector(spine, 0.55);
      // The skull rides ahead of the collar and turns on its own.
      head.position.copy(state.neck).addScaledVector(forward, 0.035 + 0.07 * Math.sin(lean)).add(state.offset);
      head.position.y += 0.155;
      d.copy(state.gaze).sub(head.position).normalize();
      bend.set(0, 1, 0).applyAxisAngle(d, state.tilt);
      bend.addScaledVector(d, -bend.dot(d));
      orient(head, bend, d);
      head.updateMatrix();
      d.copy(state.neck).addScaledVector(spine, -0.045);
      d.applyMatrix4(basis.copy(head.matrix).invert()).sub(X.set(0, -0.205, -0.036)).multiplyScalar(10);
      for (const mesh of mouths) {
        const w = mesh.morphTargetInfluences;
        w[0] = state.jaw;
        for (let i = 0; i < 3; i++) w[i + 1] = T.MathUtils.clamp(d.getComponent(i), -2, 2);
      }
      for (const arm of arms) {
        shoulder.copy(pelvis).addScaledVector(spine, 0.452).addScaledVector(right, arm.side * 0.172);
        // The forearm meets the back of the wrist, clear of the glass.
        wrist.copy(arm.reach).addScaledVector(arm.palm, -0.016);
        d.copy(wrist).sub(shoulder);
        const l = Math.min(d.length(), UPPER + FORE - 0.004);
        d.normalize();
        wrist.copy(shoulder).addScaledVector(d, l);
        const a = (UPPER * UPPER + l * l - FORE * FORE) / (2 * l),
          h = Math.sqrt(Math.max(0, UPPER * UPPER - a * a));
        bend.copy(right).multiplyScalar(arm.side * 0.8);
        bend.y -= 0.75;
        bend.addScaledVector(d, -bend.dot(d)).normalize();
        elbow.copy(shoulder).addScaledVector(d, a).addScaledVector(bend, h);
        arm.upper.position.copy(shoulder);
        orient(arm.upper, bend.copy(elbow).sub(shoulder), forward);
        arm.fore.position.copy(elbow);
        orient(arm.fore, bend.copy(wrist).sub(elbow), arm.palm);
        arm.hand.position.copy(wrist).addScaledVector(arm.palm, 0.016);
        orient(arm.hand, arm.up, arm.palm);
      }
    },
  };
}
