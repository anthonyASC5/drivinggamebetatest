import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lightingFixtures } from '../graphics.js';
import { lot } from '../world.js';
import { sign } from '../places/Kit.js';
import { batch } from './Suite.js';
import { catalog, husk, streetCar } from './Fleet.js';
import { footprint } from './Traffic.js';

// Harbor Auto Sales: two rows of angled stalls with a drive between them, on a
// plot that used to be a building. Everything runs except the shells at the back.
// A car that only stands there needs one mesh per material, not one per panel.
function still(car) {
  const root = new T.Group(), groups = new Map();
  car.updateMatrixWorld(true);
  car.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    // Packed attributes are opened out first, or the transform would clip them.
    const g = o.geometry.clone();
    for (const [n, a] of Object.entries(g.attributes)) if (a.isInterleavedBufferAttribute || !(a.array instanceof Float32Array)) {
      const flat = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) flat[i * a.itemSize + c] = a.getComponent(i, c);
      g.setAttribute(n, new T.BufferAttribute(flat, a.itemSize));
    }
    g.applyMatrix4(o.matrixWorld);
    const key = o.material.uuid + Object.keys(g.attributes).sort() + !!g.index;
    if (!groups.has(key)) groups.set(key, { material: o.material, order: o.renderOrder, list: [] });
    groups.get(key).list.push(g);
  });
  for (const { material, order, list } of groups.values()) {
    const mesh = new T.Mesh(mergeGeometries(list), material);
    mesh.renderOrder = order;
    mesh.layers.set(1);
    root.add(mesh);
  }
  return root;
}
const PITCH = 6.4, LEAN = 0.62;
export function carLot(scene, world, nav, fleet, site) {
  const { x: X, z: Z, w: W, d: D } = lot, base = nav.floor(X, Z);
  const root = new T.Group(), k = batch(3);
  root.position.set(X, base, Z);
  scene.add(root);
  const asphalt = new T.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.92 }), paint = new T.MeshStandardMaterial({ color: 0xc9c1a0, roughness: 0.8 }),
    metal = new T.MeshStandardMaterial({ color: 0x33383d, roughness: 0.45, metalness: 0.7 }), wall = new T.MeshStandardMaterial({ color: 0x6d6a63, roughness: 0.95 }),
    bulb = new T.MeshBasicMaterial({ color: new T.Color(3, 2.3, 1.4) });
  asphalt.userData.surface = wall.userData.surface = 'concrete';
  metal.userData.surface = 'metal';
  k.box(asphalt, 0, 0.012, 0, W, 0.024, D, 0);
  k.box(asphalt, W / 2 + 4, 0.008, 0, 9, 0.018, 10, 0);
  // Low walls with railings on three sides and along the street, open at the gate.
  const fence = (x0, z0, x1, z1) => {
    const w = Math.max(0.24, Math.abs(x1 - x0)), d = Math.max(0.24, Math.abs(z1 - z0)), x = (x0 + x1) / 2, z = (z0 + z1) / 2, long = Math.max(w, d), flat = w > d;
    k.box(wall, x, 0.26, z, w, 0.52, d, 0.02);
    for (const y of [0.72, 1.3]) k.box(metal, x, y, z, flat ? w : 0.05, 0.05, flat ? 0.05 : d, 0.01);
    for (let i = 0; i <= long / 0.5; i++) {
      const u = -long / 2 + i * 0.5;
      k.rod(metal, x + (flat ? u : 0), 0.92, z + (flat ? 0 : u), i % 6 ? 0.012 : 0.03, 0.84, 'y', 8);
    }
    nav.obstacle(X + x, Z + z, w, d, 1.35);
  };
  const hx = W / 2 - 0.3, hz = D / 2 - 0.4, gate = 5.4;
  fence(-hx, -hz, hx, -hz);
  fence(-hx, hz, hx, hz);
  fence(-hx, -hz, -hx, hz);
  fence(hx, -hz, hx, -gate);
  fence(hx, gate, hx, hz);
  // Gate posts carry the name across the drive.
  for (const s of [-1, 1]) {
    k.box(wall, hx, 2.6, s * gate, 0.5, 5.2, 0.5, 0.04);
    nav.obstacle(X + hx, Z + s * gate, 0.5, 0.5, 5.2);
  }
  k.box(metal, hx, 5.4, 0, 0.3, 1.1, gate * 2 + 0.6, 0.03);
  for (const s of [-1, 1]) {
    const board = sign('HARBOR AUTO SALES', { w: 9.6, h: 0.82, lit: 2, px: 1024, font: '200 78px Inter,Helvetica,Arial' });
    board.position.set(hx + s * 0.17, 5.4, 0);
    board.rotation.y = (s * Math.PI) / 2;
    root.add(board);
  }
  // Strings of bulbs from post to post, and six lamps that really light the cars.
  for (const z of [-30, -15, 0, 15, 30]) {
    const string = Array.from({ length: 13 }, (_, i) => [-hx + 0.4 + (i / 12) * (hx * 2 - 0.8), 5.1 - Math.sin((i / 12) * Math.PI) * 0.9, z + (z ? 0 : 0.01)]);
    k.pipe(metal, string, 0.01, 6, 50);
    for (const [x, y] of string.slice(1, -1)) k.ball(bulb, x, y - 0.06, z, 0.05, 0.065, 0.05);
    for (const s of [-1, 1]) if (z || s < 0) {
      k.rod(metal, s * (hx - 0.4), 2.6, z, 0.06, 5.2, 'y', 18);
      if (s < 0) nav.obstacle(X + s * (hx - 0.4), Z + z, 0.2, 0.2, 5);
    }
  }
  for (const z of [-28, 0, 28]) for (const s of [-1, 1]) {
    const light = lightingFixtures.lot();
    light.position.set(X + s * 5.4, base + 4.6, Z + z);
    world.lights.fixture(light);
  }
  const stalls = [];
  for (const side of [-1, 1]) for (let i = 0; i < 12; i++) if (side < 0 || (i !== 5 && i !== 6)) {
    const z = (i - 5.5) * PITCH, x = side * 7.4;
    stalls.push({ x, z, side });
    k.box(paint, x, 0.03, z + PITCH / 2, 5.6, 0.012, 0.1, 0, -side * 0.48);
  }
  root.add(k.end());
  // The shells sit together at the north end; everything for sale fills the rest.
  const back = stalls.filter((o) => o.z < -3.4 * PITCH), front = stalls.filter((o) => !back.includes(o));
  const shells = back.sort((a, b) => a.z - b.z).slice(0, 4);
  front.unshift(...back.filter((o) => !shells.includes(o)));
  for (const [i, o] of shells.entries()) {
    const model = husk(i), yaw = Math.PI - o.side * LEAN + (i - 1.5) * 0.09;
    model.position.set(o.x, 0.02, o.z);
    model.rotation.y = yaw;
    model.traverse((c) => c.layers.set(1));
    root.add(model);
    footprint(nav, X + o.x, Z + o.z, yaw, 0.92, 2.2, 1.4);
  }
  const names = Object.keys(catalog).filter((n) => catalog[n].price && n !== 'Fire Truck');
  // Cheapest by the gate, dearest under the lamps at the far end.
  names.sort((a, b) => catalog[a].price - catalog[b].price);
  front.sort((a, b) => Math.abs(a.z) - Math.abs(b.z));
  // The engine is far too long for a stall, so it closes off the southern end.
  const cars = [...names.map((name, i) => ({ name, ...front[i], yaw: Math.PI - front[i].side * LEAN })), { name: 'Fire Truck', x: 0.6, z: hz - 2.2, yaw: Math.PI / 2 }];
  for (const { name, x, z, yaw } of cars) {
    const { price, color, w, l, h } = catalog[name];
    const item = site('vehicle', X + x, Z + z, `${name} · ${price.toLocaleString()} coins`);
    const model = still(streetCar(name, color));
    item.root.add(model);
    item.root.rotation.y = yaw;
    const parts = footprint(nav, X + x, Z + z, yaw, w, l, h);
    fleet.attach(item.root, parts);
    Object.assign(item, { name, color, yaw, price, reach: name === 'Fire Truck' ? l * 0.5 : l * 0.75 });
    item.collider = {
      set disabled(value) {
        for (const b of parts) b.disabled = value;
      },
    };
  }
  return { root, shells: shells.length, cars: cars.length };
}
