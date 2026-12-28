import * as T from 'three';
import { lightingFixtures } from '../graphics.js';
import { batch } from '../systems/Suite.js';
import { materials } from '../places/Kit.js';
import { streetCar } from '../systems/Fleet.js';
import { footprint } from '../systems/Traffic.js';

// An ambulance backed up to the kerb with its doors open, and the nurse who
// stayed. The box is modelled inside as well as out, so you can see her in it.
// Everything of the donor car that would poke up through the box goes.
function behead(cab) {
  cab.updateMatrixWorld(true);
  const back = cab.matrixWorld.clone().invert(), v = new T.Vector3();
  cab.traverse((o) => {
    if (!o.isMesh) return;
    const to = back.clone().multiply(o.matrixWorld), g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(), { position } = g.attributes, keep = [];
    for (let i = 0; i < position.count; i += 3) {
      let x = 0, y = 0, z = 0;
      for (let k = 0; k < 3; k++) {
        v.fromBufferAttribute(position, i + k).applyMatrix4(to);
        x += v.x / 3;
        y += v.y / 3;
        z += v.z / 3;
      }
      if (z < 0.08 || y < 0.68) keep.push(i, i + 1, i + 2);
    }
    // Groups refer to the old order, so rebuild them against what is left.
    const groups = o.geometry.groups.map(({ start, count, materialIndex }) => ({ list: keep.filter((i) => i >= start && i < start + count), materialIndex }));
    g.clearGroups();
    if (groups.length) {
      let at = 0;
      for (const { list, materialIndex } of groups) {
        g.addGroup(at, list.length, materialIndex);
        at += list.length;
      }
      g.setIndex(groups.flatMap((q) => q.list));
    } else g.setIndex(keep);
    o.geometry = g;
  });
}
export function ambulance(scene, world, nav, site, cast) {
  const X = 231, Z = -18, YAW = 0, item = site('nurse', X, Z + 3.6, 'Talk to the nurse');
  item.root.position.y = nav.floor(X, Z);
  const cab = streetCar('Tahoe', '#eceee9'), root = new T.Group(), k = batch(3), m = materials(), PI = Math.PI;
  root.position.set(0, 0, -3.6);
  item.root.add(root);
  root.add(cab);
  cab.traverse((o) => o.layers.set(1));
  behead(cab);
  const white = new T.MeshStandardMaterial({ color: 0xe9ebe6, roughness: 0.4 }), stripe = new T.MeshStandardMaterial({ color: 0xb3241c, roughness: 0.45 }), lamp = new T.MeshBasicMaterial({ color: new T.Color(3, 3.1, 3.2) });
  white.userData.surface = stripe.userData.surface = 'painted';
  // Shell: floor, walls, roof and bulkhead, two centimetres of lining inside.
  const y0 = 0.74, y1 = 2.86, z0 = 0.1, z1 = 3.1, wide = 1.1, mid = (y0 + y1) / 2, long = z1 - z0, cz = (z0 + z1) / 2;
  k.box(m.tread, 0, y0 - 0.04, cz, wide * 2, 0.08, long, 0.01);
  k.box(white, 0, y1 + 0.04, cz, wide * 2 + 0.04, 0.08, long + 0.04, 0.03);
  k.box(white, 0, mid, z0, wide * 2, y1 - y0, 0.06, 0.01);
  for (const s of [-1, 1]) {
    k.box(white, s * wide, mid, cz, 0.06, y1 - y0, long, 0.02);
    k.box(stripe, s * (wide + 0.034), 1.36, cz, 0.008, 0.2, long, 0);
    k.box(m.hazard, s * (wide + 0.034), 1.22, cz, 0.008, 0.05, long, 0);
    k.box(m.dark, s * wide, 0.62, 1.05, 0.1, 0.24, 1.6, 0.02);
    // Star of life.
    for (let i = 0; i < 3; i++) k.box(m.navy, s * (wide + 0.036), 2.1, 2.2, 0.008, 0.5, 0.13, 0, 0, (i * PI) / 3);
    k.box(m.red, s * wide * 0.8, y1 + 0.14, z1 - 0.1, 0.3, 0.12, 0.12, 0.02);
    // Doors stand open against the sides.
    k.box(white, s * (wide + 0.36), mid, z1 + 0.4, 0.06, y1 - y0 - 0.06, 1.06, 0.02, s * 0.55);
    k.box(m.dark, s * (wide + 0.37), 2.25, z1 + 0.42, 0.072, 0.5, 0.62, 0.02, s * 0.55);
    k.rod(m.steel, s * (wide + 0.28), 1.6, z1 + 0.76, 0.014, 0.4);
    k.box(m.red, s * 0.86, 0.6, z1 + 0.04, 0.2, 0.14, 0.05, 0.02);
    k.box(lamp, s * 0.62, y1 - 0.02, cz, 0.08, 0.02, 2.4, 0);
  }
  k.box(m.steel, 0, 0.5, z1 + 0.22, 1.9, 0.06, 0.4, 0.02);
  // Cabinets on the left, bench on the right, stretcher down the middle.
  k.box(m.enamel, -0.86, 1.02, 1.45, 0.42, 0.56, 2.4, 0.02);
  for (let i = 0; i < 5; i++) {
    k.box(m.enamel, -0.64, 1.02, 0.5 + i * 0.47, 0.02, 0.5, 0.43, 0.01);
    k.rod(m.steel, -0.62, 1.2, 0.5 + i * 0.47, 0.007, 0.2, 'z');
    k.box('glass', -0.86, 2.2, 0.5 + i * 0.47, 0.34, 0.44, 0.44, 0.01);
    for (let q = 0; q < 3; q++) k.box(['teal', m.hazard, m.enamel][(i + q) % 3], -0.86, 2.06 + (q % 2) * 0.18, 0.36 + i * 0.47 + q * 0.12, 0.2, 0.12, 0.09, 0.01);
  }
  k.box('teal', 0.82, 1.04, 1.4, 0.46, 0.14, 2.2, 0.05);
  k.box(m.enamel, 0.82, 0.86, 1.4, 0.44, 0.24, 2.2, 0.01);
  k.box('sheet', 0.12, 1.2, 1.0, 0.56, 0.12, 1.5, 0.05);
  k.box('linen', 0.12, 1.3, 0.45, 0.42, 0.1, 0.3, 0.05);
  k.box('runner', 0.12, 1.265, 1.35, 0.58, 0.03, 0.7, 0.012);
  for (const s of [-1, 1]) {
    k.rod(m.steel, 0.12 + s * 0.29, 1.3, 1.0, 0.012, 1.4, 'z');
    for (const z of [0.4, 1.6]) k.rod(m.steel, 0.12 + s * 0.24, 0.96, z, 0.012, 0.42);
  }
  // Monitor, drip bag and a pair of cylinders.
  k.box(m.dark, 0.9, 1.75, 0.3, 0.3, 0.26, 0.2, 0.02);
  k.box(m.green, 0.9, 1.76, 0.405, 0.24, 0.012, 0.004, 0);
  k.rod(m.steel, 0.5, 2.5, 0.7, 0.008, 0.6, 'x');
  k.ball('glass', 0.3, 2.34, 0.7, 0.07, 0.11, 0.03);
  k.pipe('glass', [[0.3, 2.24, 0.7], [0.33, 1.8, 0.72], [0.2, 1.4, 0.8]], 0.005, 8, 30);
  for (const z of [0.3, 0.48]) k.turn(m.green, [[0, 0], [0.07, 0], [0.075, 0.03], [0.075, 0.5], [0.03, 0.58], [0.03, 0.64], [0, 0.64]], 0.42, y0, z, 32);
  // The box she hands over waits by the doors.
  const parcel = new T.Group(), q = batch(3);
  q.box(m.enamel, 0, 0.13, 0, 0.36, 0.26, 0.26, 0.03);
  q.box(m.red, 0, 0.14, 0.132, 0.15, 0.045, 0.006, 0);
  q.box(m.red, 0, 0.14, 0.132, 0.045, 0.15, 0.006, 0);
  q.pipe(m.dark, [[-0.07, 0.26, 0], [-0.05, 0.31, 0], [0.05, 0.31, 0], [0.07, 0.26, 0]], 0.008, 8, 20);
  parcel.add(q.end());
  parcel.position.set(0.72, 1.12, 2.35);
  root.add(k.end(), parcel);
  const seat = new T.Group();
  seat.position.set(-0.12, y0, 2.45);
  seat.rotation.y = PI;
  root.add(seat);
  const nurse = cast(seat, 'nurse', 'stand', 'talk');
  const light = lightingFixtures.fixture(0xeaf4ff, 30, 9);
  light.position.set(X, item.root.position.y + 2.55, Z + 2.2);
  world.lights.fixture(light);
  footprint(nav, X, Z, YAW, 1.12, 2.62, 2.75);
  nav.obstacle(X, Z + 2.3, 2.24, 1.6, 2.9);
  item.reach = 1.1;
  return { item, nurse, parcel, at: { x: X, z: Z + 3.6 } };
}
