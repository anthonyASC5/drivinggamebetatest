import * as T from 'three';
import { loadModel } from './Models.js';

// A sculpted scarlet macaw. It preens and watches the player from its perch,
// then swaps its folded wings for open ones and flaps away when startled.
const finish = {
  Feather: { roughness: 0.62, sheen: 0.7, sheenRoughness: 0.35, sheenColor: new T.Color(0xffb9a0) },
  Beak: { roughness: 0.3 },
  Ivory: { roughness: 0.34, clearcoat: 0.4 },
  Bare: { roughness: 0.7 },
  Scale: { roughness: 0.75 },
  Eye: { roughness: 0.05, clearcoat: 1 },
};
export function parrot() {
  const root = new T.Group(),
    body = new T.Group(),
    head = new T.Group(),
    wings = [];
  root.add(body);
  let tail,
    clock = Math.random() * 9,
    look = 0,
    tilt = 0,
    wantLook = 0,
    wantTilt = 0,
    next = 0,
    ruffle = 0;
  loadModel('assets/actors/parrot.glb').then((model) => {
    if (!model) return;
    const skins = new Map();
    model.traverse((o) => {
      if (!o.isMesh) return;
      const kind = o.material.name;
      if (!skins.has(kind)) skins.set(kind, new T.MeshPhysicalMaterial({ vertexColors: true, side: T.DoubleSide, ...finish[kind] }));
      o.material = skins.get(kind);
      o.castShadow = true;
      o.layers.set(1);
    });
    const part = (name) => model.getObjectByName(name);
    const skull = part('Skull'),
      folded = part('Folded'),
      open = part('Open');
    tail = new T.Group();
    tail.position.set(0, 0.07, 0.036);
    const fan = part('Tail');
    body.add(part('Trunk'), tail, head);
    tail.add(fan);
    fan.position.set(0, -0.07, -0.036);
    head.position.set(0, 0.235, -0.018);
    head.add(skull);
    for (const side of [1, -1]) {
      // The model faces -z, so its own left wing sits on -x.
      const shut = new T.Group(),
        spread = new T.Group();
      shut.add(side > 0 ? folded : folded.clone());
      spread.add(side > 0 ? open : open.clone());
      shut.scale.x = spread.scale.x = side;
      spread.position.set(-side * 0.036, 0.185, 0.005);
      spread.visible = false;
      body.add(shut, spread);
      wings.push({ shut, spread, side });
    }
    root.scale.setScalar(1.35);
  });
  return {
    root,
    reset() {
      root.position.set(0, 0, 0);
      root.rotation.set(0, 0, 0);
      root.visible = true;
      body.rotation.set(0, 0, 0);
      for (const w of wings) {
        w.shut.visible = true;
        w.spread.visible = false;
      }
    },
    // `eye` is the viewer in the perch's local space. `flying` runs 0 to 1.
    update(dt, eye, flying) {
      if (!root.visible || !wings.length) return;
      clock += dt;
      if (flying > 0) {
        const beat = clock * 26;
        for (const w of wings) {
          w.shut.visible = false;
          w.spread.visible = true;
          w.spread.rotation.set(0.1, 0, w.side * (0.15 + 0.95 * Math.sin(beat)));
        }
        body.rotation.x = T.MathUtils.damp(body.rotation.x, -0.95, 6, dt);
        body.position.y = -0.03 * Math.sin(beat);
        tail.rotation.x = 0.35 + 0.1 * Math.sin(beat);
        head.rotation.x = 0.7;
        return;
      }
      // Birds move their heads in snaps, fixing you with one eye at a time.
      if ((next -= dt) < 0) {
        next = 0.5 + Math.random() * 2.4;
        const angle = Math.atan2(-eye.x, -eye.z),
          near = eye.length() < 7;
        wantLook = near ? T.MathUtils.clamp(angle + (Math.random() < 0.5 ? 0.75 : -0.75), -1.9, 1.9) : (Math.random() - 0.5) * 2.4;
        wantTilt = (Math.random() - 0.5) * 0.7;
        if (Math.random() < 0.22) ruffle = 1;
      }
      ruffle = Math.max(0, ruffle - dt * 1.4);
      look = T.MathUtils.damp(look, wantLook, 17, dt);
      tilt = T.MathUtils.damp(tilt, wantTilt, 14, dt);
      const breath = Math.sin(clock * 2.6),
        shake = Math.sin(clock * 60) * ruffle;
      head.rotation.set(0.06 * Math.sin(clock * 0.9) - 0.25 * ruffle, look + shake * 0.12, tilt);
      body.scale.set(1 + 0.012 * breath + 0.06 * ruffle, 1 + 0.004 * breath, 1 + 0.014 * breath + 0.06 * ruffle);
      body.rotation.z = 0.035 * Math.sin(clock * 0.7) + shake * 0.03;
      body.position.y = 0;
      tail.rotation.set(0.04 * Math.sin(clock * 1.3), 0, shake * 0.12);
      for (const w of wings) w.shut.rotation.z = w.side * (0.02 + 0.09 * ruffle * Math.abs(Math.sin(clock * 30)));
    },
  };
}
