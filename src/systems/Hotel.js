import { breathe } from './Pace.js';
import { lightingFixtures } from '../graphics.js';
import * as T from 'three';
import { canvasMap, hotel } from '../world.js';
import { loadModel } from './Models.js';
import { plain, roomSets } from './Rooms.js';
import { ROOM, armchair, art, base as skirting, batch, crown, fabrics, guestRoom, lamp, picture, plant, rail, roomSolids, skyline, stashes } from './Suite.js';

// Ten storeys stacked on one footprint. u runs along the building (world Z) and
// v through its depth (world X, street side +). Only the storey you are on
// exists: rooms, doors and corridor move with you, and the two stairwells link
// one storey to the next.
const STOREY = 3,
  RISE = 3.2,
  TOP = 10,
  PI = Math.PI;
const X = (v) => hotel.x + v,
  Z = (u) => hotel.z + u;
const E1 = 15.1,
  WELL = 11.9,
  MID = 13.5,
  HALL = 1.1,
  FACE = 1.2,
  FAR = 7.4;
// Rooms: number suffix, hall side, start of the bay, mirrored or not.
const bays = [
  ...[0, 1, 2, 3].map((i) => ({ side: 1, u0: -WELL + i * ROOM.w, flip: i % 2 === 1 })),
  ...[-15.1, -9.05, 3.1, 9.15].map((u0, i) => ({ side: -1, u0, flip: i % 2 === 1 })),
].map((b, i) => {
  // Room x runs towards -u on the street side and towards +u on the other.
  const x = (a) => (b.flip ? ROOM.w - a : a);
  const u = b.side > 0 ? (a) => b.u0 + ROOM.w - x(a) : (a) => b.u0 + x(a);
  return { ...b, id: i, number: b.side > 0 ? 2 + i * 2 : 1 + (i - 4) * 2, at: u, door: u(ROOM.door) };
});
// Street-side numbers are even, so 704 is the second door along.
const HOME = bays.findIndex((b) => b.number === 4);
// Wreckage on the stairs: which well, and the lower of the two storeys it parts.
const jams = [{ well: -1, below: 4 }, { well: 1, below: 2 }, { well: 1, below: 6 }];

export async function buildHotel(scene, world, nav) {
  const { finish } = world.maps;
  const model = await loadModel('assets/buildings/hotel.glb');
  const base = 0.14;
  if (model) {
    model.position.set(hotel.x, base, hotel.z);
    model.rotation.y = Math.PI / 2;
    const skin = {
      Stucco: new T.MeshStandardMaterial({ color: 0x8f7f6b, roughness: 0.94, side: T.DoubleSide }),
      Concrete: new T.MeshStandardMaterial({ color: 0x77716a, roughness: 0.95, side: T.DoubleSide }),
      Ceramic: new T.MeshStandardMaterial({ color: 0xa8a196, roughness: 0.8, side: T.DoubleSide }),
      Chrome: new T.MeshStandardMaterial({ color: 0x73777c, roughness: 0.35, metalness: 0.75, side: T.DoubleSide }),
      Glass: new T.MeshStandardMaterial({ color: 0x1b262c, roughness: 0.12, metalness: 0.5, transparent: true, opacity: 0.62, side: T.DoubleSide }),
      Head: new T.MeshBasicMaterial({ color: new T.Color(2.4, 1.75, 0.95) }),
    };
    const lit = new T.MeshBasicMaterial({ color: new T.Color(0.95, 0.6, 0.26), side: T.DoubleSide });
    const additions = [];
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      if (!o.isMesh) return;
      const kind = o.material.name;
      o.material = skin[kind] ?? skin.Concrete;
      o.layers.set(1);
      if (kind !== 'Glass') return;
      // Leave a few upper windows burning. Panes are grouped by storey and bay.
      const { position } = o.geometry.attributes,
        index = o.geometry.index,
        on = [],
        off = [],
        v = new T.Vector3();
      for (let i = 0; i < index.count; i += 3) {
        const ids = [0, 1, 2].map((k) => index.getX(i + k));
        v.fromBufferAttribute(position, ids[0]).applyMatrix4(o.matrixWorld);
        const n = Math.sin(Math.floor(v.y / STOREY) * 31.7 + Math.round((v.z - hotel.z) / 3.4) * 17.3 + Math.sign(v.x - hotel.x) * 5.1) * 917;
        (v.y > 19 && n - Math.floor(n) < 0.24 ? on : off).push(...ids);
      }
      o.geometry.setIndex(off);
      const glow = new T.Mesh(o.geometry.clone().setIndex(on), lit);
      glow.layers.set(1);
      additions.push([o, glow]);
    });
    for (const [o, glow] of additions) o.add(glow);
    scene.add(model);
  }

  // Street sign and entrance canopy.
  const board = (text, w, h, vertical) =>
    new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({
        side: T.DoubleSide,
        color: new T.Color(1.7, 1.5, 1.35),
        map: canvasMap(vertical ? 128 : 1024, vertical ? 768 : 160, (c) => {
          c.fillStyle = '#170b0d';
          c.fillRect(0, 0, 1024, 768);
          c.strokeStyle = c.fillStyle = '#ff5c4d';
          c.lineWidth = 8;
          c.strokeRect(8, 8, c.canvas.width - 16, c.canvas.height - 16);
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.font = `900 ${vertical ? 96 : 104}px Arial`;
          if (vertical) [...text].forEach((ch, i) => c.fillText(ch, 64, 105 + i * 140));
          else c.fillText(text, 512, 84, 940);
        }),
      }),
    );
  const sign = board('HOTEL', 1.5, 9, true);
  sign.position.set(X(8.55), 12, Z(-3.1));
  const name = board('MARINER HOTEL', 6.4, 1);
  name.position.set(X(8.1), 3.45, Z(1));
  name.rotation.y = Math.PI / 2;
  await breathe();
  for (const o of [sign, name]) {
    o.layers.set(1);
    scene.add(o);
  }


  // A lit frontage for the street, shown while you are outside.
  const front = batch(3);
  for (const s of [-1, 1]) {
    front.box('brick', FAR - 0.06, 1.4, s * 9.35, 0.24, 2.8, 11.7, 0);
    front.box('brick', 0, 1.4, s * 15.2, 14.6, 2.8, 0.24, 0);
    for (const u of [6, 9.4, 12.8]) {
      front.box('shade', FAR + 0.05, 1.62, s * u, 0.03, 1.5, 2.1, 0);
      front.box('iron', FAR + 0.09, 0.82, s * u, 0.12, 0.09, 2.3, 0.02);
      front.box('iron', FAR + 0.09, 2.42, s * u, 0.12, 0.09, 2.3, 0.02);
      for (const e of [-1.1, -0.37, 0.37, 1.1]) front.box('iron', FAR + 0.09, 1.62, s * u + e, 0.1, 1.6, 0.06, 0.015);
    }
  }
  front.box('brick', -FAR + 0.06, 1.4, 0, 0.24, 2.8, 30.2, 0);
  front.box('marble', FAR - 0.05, 1.4, -1.35, 0.3, 2.8, 4.1, 0.02);
  front.box('marble', FAR - 0.05, 1.4, 3.25, 0.3, 2.8, 0.66, 0.02);
  front.box('marble', FAR - 0.05, 2.55, 1.82, 0.3, 0.5, 2.3, 0.02);
  front.box('brass', FAR + 0.95, 2.62, 1.0, 2.1, 0.12, 6.6, 0.03);
  for (const e of [-1.9, 3.9]) front.rod('brass', FAR + 1.8, 1.31, e, 0.045, 2.62);
  for (const e of [-1.2, 0, 1.2, 2.4]) front.box('shade', FAR + 0.95, 2.54, e, 0.5, 0.03, 0.5, 0.01);
  for (const e of [-0.55, 0.55]) {
    front.box('shade', FAR - 0.02, 1.15, 1.82 + e, 0.02, 2.2, 0.98, 0);
    for (const f of [-0.5, 0.5]) front.box('brass', FAR + 0.03, 1.15, 1.82 + e + f, 0.07, 2.3, 0.07, 0.015);
    front.box('brass', FAR + 0.03, 0.12, 1.82 + e, 0.07, 0.24, 1.06, 0.015);
    front.rod('brass', FAR + 0.13, 1.1, 1.82 + e * 0.24, 0.018, 0.9);
  }
  front.box('red', FAR + 2.1, 0.012, 1.82, 4.2, 0.02, 1.7, 0);
  for (const e of [-1.1, 4.7]) plant(front, FAR + 0.75, 0, e, 1.3, e);
  const facade = front.end();
  facade.position.set(hotel.x, base, hotel.z);
  scene.add(facade);

  // --- Interior ------------------------------------------------------------------------
  const house = new T.Group();
  house.position.set(hotel.x, base, hotel.z);
  house.visible = false;
  scene.add(house);
  const heightOf = (n) => base + (n - 1) * RISE;
  const shell = [], guest = [], lobbyOnly = [], outside = [];
  // `top` is how high shots must pass to clear a piece of furniture.
  function solid(list, u0, u1, v0, v1, top = 0) {
    const b = nav.obstacle((X(v0) + X(v1)) / 2, (Z(u0) + Z(u1)) / 2, Math.abs(v1 - v0), Math.abs(u1 - u0), 60);
    b.top = top;
    list.push(b);
    return b;
  }
  solid(outside, -15.35, 15.35, -7.6, 7.65);
  await breathe();
  for (const s of [-1, 1]) {
    solid(shell, s * E1, s * (E1 + 0.6), -7.8, 7.8);
    solid(shell, -15.6, 15.6, s * FAR, s * (FAR + 0.6));
    // Stairwell shells, with a doorway in the hall face.
    solid(shell, s * WELL - 0.06, s * WELL + 0.06, FACE, FAR);
    solid(shell, s * WELL, s * (MID - 0.52), HALL, FACE);
    solid(shell, s * (MID + 0.52), s * E1, HALL, FACE);
    solid(shell, s * MID - 0.05, s * MID + 0.05, 2.9, 5.8, 1.05);
  }
  // --- Doors: one shared leaf, swung about its edge ---------------------------------------
  const leafKit = batch(3);
  leafKit.box('walnut', 0.49, 1.05, 0, 0.98, 2.1, 0.045, 0.006);
  for (const [y, h] of [[0.5, 0.72], [1.45, 0.95]])
    for (const s of [-1, 1]) {
      leafKit.box('walnut', 0.49, y, s * 0.028, 0.7, h, 0.014, 0.006);
      for (const e of [-1, 1]) {
        leafKit.box('walnut', 0.49 + e * 0.37, y, s * 0.03, 0.03, h + 0.06, 0.024, 0.01);
        leafKit.box('walnut', 0.49, y + (e * (h + 0.03)) / 2, s * 0.03, 0.76, 0.03, 0.024, 0.01);
      }
    }
  for (const s of [-1, 1]) {
    leafKit.box('brass', 0.9, 1.0, s * 0.028, 0.055, 0.24, 0.012, 0.005);
    leafKit.rod('brass', 0.9, 1.03, s * 0.055, 0.009, 0.05, 'z');
    leafKit.box('brass', 0.845, 1.03, s * 0.078, 0.13, 0.02, 0.016, 0.007);
    leafKit.rod('brass', 0.49, 1.52, s * 0.026, 0.012, 0.01, 'z');
    for (const y of [0.25, 1.05, 1.85]) leafKit.rod('brass', 0.0, y, 0, 0.011, 0.11);
  }
  leafKit.box('brass', 0.49, 0.1, 0.026, 0.94, 0.17, 0.006, 0.002);
  const leaf = leafKit.end();
  const doors = [];
  function hang(kind, u, side, parent, room = null) {
    const pivot = new T.Group();
    pivot.add(leaf.clone());
    // Hinged on the left as seen from the hall, opening away from it.
    pivot.position.set(side * 1.15, 0, u + side * 0.49);
    pivot.rotation.y = PI / 2 + (side > 0 ? 0 : PI);
    pivot.userData.shut = pivot.rotation.y;
    parent.add(pivot);
    const b = solid(guest, u - 0.5, u + 0.5, side * HALL, side * FACE);
    const door = { kind, u, side, pivot, b, room, open: 0, want: 0, locked: false, p: new T.Vector3(X(side * 1.15), 0, Z(u)) };
    doors.push(door);
    return door;
  }
  // --- Corridor --------------------------------------------------------------------------
  const floor = new T.Group();
  house.add(floor);
  const hall = batch(3), H = ROOM.h;
  hall.box('carpet', 0, -0.03, 0, HALL * 2 + 0.1, 0.06, E1 * 2, 0);
  hall.box('runner', 0, 0.006, 0, 1.5, 0.014, E1 * 2 - 0.5, 0.003);
  hall.box('ceiling', 0, H + 0.03, 0, HALL * 2 + 0.1, 0.06, E1 * 2, 0);
  // Panelled dado, papered above, broken by the doorways.
  function wall(k, side, u0, u1, v = 1.15) {
    const len = u1 - u0, c = (u0 + u1) / 2, x = side * v;
    if (len < 0.02) return;
    k.box('damask', x, H / 2, c, 0.1, H, len, 0);
    k.box('walnut', side * (v - 0.055), 0.47, c, 0.02, 0.94, len, 0);
    const n = Math.max(1, Math.round(len / 0.72)), w = len / n;
    for (let i = 0; i < n; i++) {
      const u = u0 + (i + 0.5) * w, a = w - 0.16;
      if (a < 0.12) continue;
      k.box('walnut', side * (v - 0.068), 0.5, u, 0.014, 0.6, a, 0.005);
      for (const e of [-1, 1]) {
        k.box('walnut', side * (v - 0.074), 0.5, u + (e * a) / 2, 0.022, 0.63, 0.026, 0.009);
        k.box('walnut', side * (v - 0.074), 0.5 + e * 0.3, u, 0.022, 0.026, a, 0.009);
      }
    }
    for (const [m, prof, y] of [['walnut', skirting, 0], ['walnut', rail, 0.96], ['white', crown, H]]) k.run(m, prof, side * (v - 0.062), side > 0 ? u0 : u1, side * (v - 0.062), side > 0 ? u1 : u0, y, -1);
  }
  function frame(k, side, u) {
    for (const e of [-1, 1]) k.box('walnut', side * 1.14, 1.09, u + e * 0.55, 0.2, 2.18, 0.12, 0.014);
    k.box('walnut', side * 1.14, 2.2, u, 0.2, 0.13, 1.24, 0.014);
    k.box('walnut', side * 1.12, 2.29, u, 0.26, 0.05, 1.34, 0.014);
    k.box('damask', side * 1.15, 2.31 + (H - 2.31) / 2, u, 0.1, H - 2.31, 1.24, 0);
    k.run('white', crown, side * 1.088, side > 0 ? u - 0.62 : u + 0.62, side * 1.088, side > 0 ? u + 0.62 : u - 0.62, H, -1);
    k.box('marble', side * 1.15, 0.004, u, 0.24, 0.012, 1.0, 0.003);
  }
  await breathe();
  for (const side of [-1, 1]) {
    const gaps = [...bays.filter((b) => b.side === side).map((b) => b.door), ...(side > 0 ? [-MID, MID] : [])].sort((a, b) => a - b);
    let u = -E1;
    const spans = [];
    for (const d of gaps) {
      spans.push([u, d - 0.6]);
      u = d + 0.6;
      frame(hall, side, d);
    }
    spans.push([u, E1]);
    for (let [a, b] of spans) {
      // The lift alcove interrupts the back wall.
      const parts = side < 0 && a < 0 && b > 0 ? [[a, -3.05], [3.05, b]] : [[a, b]];
      for (const [c, d] of parts) {
        wall(hall, side, c, d);
        solid(guest, c - 0.1, d + 0.1, side * HALL, side * FACE);
        const m = (c + d) / 2;
        if (d - c > 1.3) {
          // A sconce or a small picture on each clear stretch.
          if (Math.round(m * 3) % 2 === 0 || d - c < 2.1) sconce(hall, side, m);
          else {
            picture(hall, side * 1.09, 1.62, m, side > 0 ? -PI / 2 : PI / 2, 0.62, 0.46, art(m));
            sconce(hall, side, m + 0.75);
          }
        }
      }
    }
  }
  function sconce(k, side, u) {
    k.turn('brass', [[0, 0], [0.05, 0.01], [0.055, 0.05], [0.02, 0.08], [0, 0.085]], side * 0.98, 1.6, u, 28);
    k.box('brass', side * 1.07, 1.66, u, 0.04, 0.26, 0.09, 0.015);
    k.pipe('brass', [[side * 1.06, 1.58, u], [side * 1.0, 1.55, u], [side * 0.98, 1.6, u]], 0.009, 10, 16);
    k.turn('shade', [[0.05, 0], [0.085, 0.16], [0.082, 0.16], [0.047, 0]], side * 0.98, 1.68, u, 36);
  }
  // Lift alcove: two dead lifts, a console, a mirror and the floor number.
  for (const s of [-1, 1]) {
    hall.box('damask', -2.3, H / 2, s * 3.08, 2.3, H, 0.06, 0);
    hall.run('walnut', skirting, s > 0 ? -1.15 : -3.45, s * 3.05, s > 0 ? -3.45 : -1.15, s * 3.05, 0, 1);
    hall.run('white', crown, s > 0 ? -1.15 : -3.45, s * 3.05, s > 0 ? -3.45 : -1.15, s * 3.05, H, 1);
    solid(guest, s * 3.05, s * 3.2, -3.5, -HALL);
    hall.box('brass', -3.37, 1.1, s * 1.75, 0.05, 2.2, 1.24, 0.01);
    for (const e of [-1, 1]) {
      hall.box('chrome', -3.34, 1.06, s * 1.75 + e * 0.272, 0.03, 2.06, 0.53, 0.004);
      hall.box('brass', -3.36, 1.12, s * 1.75 + e * 0.64, 0.1, 2.28, 0.1, 0.014);
      for (let i = 0; i < 4; i++) hall.box('brass', -3.324, 0.34 + i * 0.48, s * 1.75 + e * 0.272, 0.008, 0.02, 0.4, 0.003);
    }
    hall.box('brass', -3.36, 2.3, s * 1.75, 0.1, 0.12, 1.4, 0.014);
    hall.box('exit', -3.31, 2.42, s * 1.75, 0.02, 0.07, 0.2, 0.004);
  }
  solid(guest, -3.2, 3.2, -3.7, -3.36);
  hall.box('damask', -3.42, H / 2, 0, 0.08, H, 6.1, 0);
  hall.run('white', crown, -3.38, 3.05, -3.38, -3.05, H, 1);
  hall.box('carpet', -2.3, -0.03, 0, 2.3, 0.06, 6.1, 0);
  hall.box('ceiling', -2.3, H + 0.03, 0, 2.3, 0.06, 6.1, 0);
  hall.box('runner', -2.2, 0.006, 0, 1.6, 0.014, 4.6, 0.003);
  for (const s of [-1, 1]) {
    // Consoles, lamps, mirrors and greenery close off each end of the hall.
    hall.box('damask', 0, H / 2, s * (E1 - 0.04), 2.3, H, 0.08, 0);
    hall.run('white', crown, -s * -1.15, s * (E1 - 0.09), -s * 1.15, s * (E1 - 0.09), H, -1);
    hall.box('walnut', 0, 0.8, s * (E1 - 0.3), 1.2, 0.05, 0.38, 0.014);
    for (const e of [-0.52, 0.52]) hall.box('walnut', e, 0.39, s * (E1 - 0.3), 0.05, 0.78, 0.3, 0.012);
    lamp(hall, -0.36, 0.825, s * (E1 - 0.3), 0.5);
    plant(hall, 0.36, 0.825, s * (E1 - 0.3), 0.4, s);
    picture(hall, 0, 1.75, s * (E1 - 0.09), s > 0 ? PI : 0, 1.1, 0.8, art(20 + s));
    solid(guest, s * (E1 - 0.55), s * E1, -0.65, 0.65, 0.85);
    plant(hall, -2.95, 0, s * 2.7, 1.25, 4 + s);
    solid(guest, s * 2.5, s * 2.95, -3.2, -2.7, 1.2);
  }
  await breathe();
  for (const u of [-10, -5, 0, 5, 10]) {
    hall.turn('brass', [[0, -0.02], [0.2, -0.02], [0.2, 0], [0, 0]], 0, H, u, 48);
    hall.turn('shade', [[0, -0.16], [0.1, -0.145], [0.17, -0.09], [0.185, -0.02], [0, -0.02]], 0, H, u, 40);
  }
  // A maid's cart left where she dropped it.
  hall.box('white', 0.72, 0.52, 6.0, 0.46, 0.04, 0.9, 0.012);
  hall.box('white', 0.72, 0.9, 6.0, 0.46, 0.04, 0.9, 0.012);
  hall.box('white', 0.72, 0.16, 6.0, 0.46, 0.04, 0.9, 0.012);
  for (const [a, b] of [[-0.2, -0.42], [0.2, -0.42], [-0.2, 0.42], [0.2, 0.42]]) hall.rod('chrome', 0.72 + a, 0.52, 6 + b, 0.012, 0.9);
  for (let i = 0; i < 6; i++) hall.box('sheet', 0.72, 0.56 + (i % 3) * 0.075, 5.8 + (i > 2 ? 0.36 : 0), 0.36, 0.07, 0.3, 0.03);
  for (let i = 0; i < 5; i++) hall.turn(i % 2 ? 'teal' : 'white', [[0, 0], [0.03, 0], [0.032, 0.14], [0.012, 0.17], [0.012, 0.2], [0, 0.2]], 0.6 + (i % 2) * 0.12, 0.92, 5.72 + i * 0.13, 20);
  solid(guest, 5.5, 6.5, 0.45, 1.0, 1);
  floor.add(hall.end());
  // Numbers and signs share one canvas, redrawn for each storey.
  const plates = canvasMap(512, 512, () => {}), pc = plates.image.getContext('2d');
  const plateMat = new T.MeshStandardMaterial({ map: plates, roughness: 0.34, metalness: 0.65, emissive: 0xffffff, emissiveMap: plates, emissiveIntensity: 0.16 });
  function plate(slot, w, h, x, y, u, ry, parent = floor) {
    const g = new T.PlaneGeometry(w, h), { uv } = g.attributes, [a, b, c, d] = slot < 8 ? [(slot % 4) / 4, 1 - (Math.floor(slot / 4) + 1) / 8, 0.25, 0.125] : [0, 0, 0.75, 0.75];
    for (let i = 0; i < 4; i++) uv.setXY(i, a + uv.getX(i) * c, b + uv.getY(i) * d);
    const m = new T.Mesh(g, plateMat);
    m.position.set(x, y, u);
    m.rotation.y = ry;
    m.layers.set(1);
    parent.add(m);
  }
  function engrave(n) {
    pc.fillStyle = '#8f6f3a';
    pc.fillRect(0, 0, 512, 512);
    pc.fillStyle = '#191008';
    pc.textAlign = 'center';
    pc.textBaseline = 'middle';
    pc.font = '600 40px Georgia';
    bays.forEach((b, i) => pc.fillText(n * 100 + b.number, 64 + (i % 4) * 128, 34 + Math.floor(i / 4) * 64));
    pc.font = '500 250px Georgia';
    pc.fillText(n, 192, 300);
    pc.font = '500 40px Georgia';
    pc.fillText('MARINER', 192, 452);
    plates.needsUpdate = true;
  }
  bays.forEach((b, i) => plate(i, 0.24, 0.12, b.side * 1.078, 1.62, b.door + b.side * 0.78, b.side > 0 ? -PI / 2 : PI / 2));
  plate(8, 0.62, 0.62, -3.37, 1.6, 0, PI / 2);
  // --- Rooms: two mirrored shells shared by eight bays, furnished from Rooms.js ----------------------------
  await breathe();
  const suites = [guestRoom(false), guestRoom(true)], fittings = await roomSets();
  house.add(fittings.showroom);
  const bathLeaf = batch(3);
  bathLeaf.box('walnut', 0, 1.068, -0.455, 0.04, 2.124, 0.94, 0.01);
  await breathe();
  for (const s of [-1, 1]) {
    for (const y of [0.56, 1.5]) bathLeaf.box('walnut', s * 0.024, y, -0.455, 0.014, 0.7, 0.62, 0.008);
    bathLeaf.ball('brass', s * 0.055, 1.0, -0.83, 0.03, 0.03, 0.03);
  }
  const bathDoor = bathLeaf.end();
  const rooms = bays.map((b, i) => {
    const group = suites[+b.flip].clone();
    group.position.set(b.side * FACE, 0, b.side > 0 ? b.u0 + ROOM.w : b.u0);
    group.rotation.y = (b.side * PI) / 2;
    floor.add(group);
    const v = (d) => b.side * (FACE + d);
    for (const [x0, x1, z0, z1, top] of roomSolids) solid(guest, Math.min(b.at(x0), b.at(x1)), Math.max(b.at(x0), b.at(x1)), Math.min(v(z0), v(z1)), Math.max(v(z0), v(z1)), top);
    // Party walls.
    solid(guest, b.u0 - 0.05, b.u0 + 0.05, Math.min(v(0), v(6.2)), Math.max(v(0), v(6.2)));
    if (i === 5) solid(guest, -3.15, -3.05, -FAR, -FACE);
    const door = hang('room', b.door, b.side, floor, i);
    // The bathroom door is hinged on the far jamb and opens over the bath mat.
    const pivot = new T.Group();
    pivot.add(bathDoor.clone());
    pivot.position.set(b.flip ? ROOM.w - 2.34 : 2.34, 0, 2.44);
    pivot.userData.shut = 0;
    group.add(pivot);
    const spot = (x, z) => new T.Vector3(X(v(z)), 0, Z(b.at(x)));
    const shut = solid(guest, Math.min(b.at(2.31), b.at(2.43)), Math.max(b.at(2.31), b.at(2.43)), Math.min(v(1.46), v(2.46)), Math.max(v(1.46), v(2.46)));
    const bath = { kind: 'bath', u: b.at(2.37), side: b.side, pivot, b: shut, room: i, open: 0, want: 0, locked: false, turn: b.flip ? -1 : 1, p: spot(2.37, 1.96) };
    doors.push(bath);
    return { ...b, group, door, bath, spot };
  });
  // --- Stairwells -------------------------------------------------------------------------
  // One storey of stairs: up the inner lane, across, and up the outer lane.
  const flightKit = batch(2), LANE = 1.55, STEP = 0.29, RUN = 0.16;
  flightKit.box('concrete', 2.05, -0.09, MID, 1.7, 0.18, 3.2, 0);
  flightKit.box('concrete', 6.6, RISE / 2 - 0.09, MID, 1.6, 0.18, 3.2, 0);
  await breathe();
  for (let i = 0; i < 10; i++) {
    const y = (i + 1) * RUN, a = 2.9 + (i + 0.5) * STEP, b = 5.8 - (i + 0.5) * STEP;
    flightKit.box('concrete', a, y - 0.11, MID - 0.8, STEP, 0.22, LANE, 0);
    flightKit.box('marble', a - 0.012, y - 0.015, MID - 0.8, STEP + 0.03, 0.035, LANE, 0.012);
    flightKit.box('concrete', b, RISE / 2 + y - 0.11, MID + 0.8, STEP, 0.22, LANE, 0);
    flightKit.box('marble', b + 0.012, RISE / 2 + y - 0.015, MID + 0.8, STEP + 0.03, 0.035, LANE, 0.012);
    for (const [v, h, u] of [[a, y, MID - 0.06], [b, RISE / 2 + y, MID + 0.06]]) {
      flightKit.rod('iron', v, h + 0.44, u, 0.011, 0.88, 'y', 10);
      flightKit.ball('brass', v, h + 0.42, u, 0.022, 0.034, 0.022);
    }
  }
  const slope = Math.atan(1.6 / 2.9), long = Math.hypot(1.6, 2.9);
  for (const [y, u, s] of [[0.8, MID - 0.06, 1], [2.4, MID + 0.06, -1]]) {
    flightKit.box('walnut', 4.35, y + 0.96, u, long + 0.1, 0.055, 0.065, 0.024, 0, 0, s * slope);
    flightKit.box('concrete', 4.35, y - 0.17, s > 0 ? MID - 0.8 : MID + 0.8, long, 0.14, LANE, 0, 0, 0, s * slope);
  }
  for (const v of [2.86, 5.86]) for (const [y, u] of v < 4 ? [[0, MID]] : [[1.6, MID]]) {
    flightKit.box('walnut', v, y + 0.55, u, 0.1, 1.1, 0.1, 0.014);
    flightKit.ball('brass', v, y + 1.15, u, 0.06, 0.06, 0.06);
  }
  // Walls, with the doorway cut from the hall face.
  flightKit.box('plaster', 7.42, RISE / 2, MID, 0.06, RISE, 3.2, 0);
  for (const u of [WELL + 0.04, E1 - 0.02]) {
    flightKit.box('plaster', 4.3, RISE / 2, u, 6.3, RISE, 0.06, 0);
    flightKit.box('teal', 4.3, 0.62, u + (u > MID ? -0.035 : 0.035), 6.3, 0.03, 0.012, 0);
  }
  for (const [u0, u1] of [[WELL, MID - 0.52], [MID + 0.52, E1]]) flightKit.box('plaster', FACE + 0.03, RISE / 2, (u0 + u1) / 2, 0.06, RISE, u1 - u0, 0);
  flightKit.box('plaster', FACE + 0.03, 2.2 + (RISE - 2.2) / 2, MID, 0.06, RISE - 2.2, 1.06, 0);
  flightKit.box('exit', FACE + 0.08, 2.42, MID, 0.03, 0.16, 0.46, 0.01);
  flightKit.box('shade', 7.36, 2.75, MID, 0.05, 0.12, 0.9, 0.02);
  const flight = flightKit.end(), wells = [];
  const numbers = Array.from({ length: TOP }, (_, i) =>
    new T.MeshStandardMaterial({ transparent: true, roughness: 0.8, map: canvasMap(128, 128, (c) => {
      c.fillStyle = '#23211e';
      c.font = '700 104px Arial';
      c.textAlign = 'center';
      c.fillText(i + 1, 64, 102);
    }) }));
  const jam = batch(3);
  {
    // Whatever would fit through the doors, wedged across the half landing.
    jam.box('walnut', 5.7, 0.62, -0.7, 0.62, 1.9, 1.2, 0.02, 0.2, 0.5, 0.1);
    jam.box('walnut', 5.5, 0.4, 0.85, 1.5, 0.5, 0.6, 0.02, 0.5, 0.2, 0.3);
    jam.box('sheet', 5.35, 0.85, 0.3, 0.22, 1.5, 1.9, 0.08, 0.15, 0.24, 0.3);
    armchair(jam, 6.2, 0.95, 2.2, 'velvet');
    for (let i = 0; i < 7; i++) jam.box('planks', 5.2 + (i % 3) * 0.2, 0.5 + i * 0.13, -0.6 + (i % 4) * 0.4, 0.04, 0.14, 1.9, 0.01, 0.2 * i, 0.5 * Math.sin(i * 2.1), 0.3 * Math.cos(i));
    jam.box('hide', 5.15, 0.5, -0.75, 0.5, 0.36, 0.24, 0.04, 0.6, 0.3, 0.2);
    for (const s of [-1, 1]) jam.box('iron', 5.05, 0.92 + s * 0.2, 0, 0.03, 0.05, 3.0, 0.01, 0, s * 0.16);
  }
  const wreckage = jam.end();
  await breathe();
  for (const side of [-1, 1]) {
    const group = new T.Group(), parts = [];
    house.add(group);
    for (let i = 0; i < 3; i++) {
      const part = new T.Group(), copy = flight.clone();
      // Mirror the far well by turning its lanes round, never its faces.
      if (side < 0) mirrorWell(copy);
      part.add(copy);
      const no = new T.Mesh(new T.PlaneGeometry(0.62, 0.62), numbers[0]);
      no.position.set(2.0, 1.55, side * (E1 - 0.06));
      no.rotation.y = side > 0 ? PI : 0;
      no.layers.set(1);
      part.add(no);
      const heap = wreckage.clone();
      heap.position.set(0, RISE / 2, side * MID);
      part.add(heap);
      group.add(part);
      parts.push({ part, no, heap });
    }
    const door = hang('stair', side * MID, 1, house);
    guest.pop();
    shell.push(door.b);
    // Lanes closed off: nothing below the lobby, nothing above the top storey.
    const inner = (s0, s1) => [Math.min(side * s0, side * s1), Math.max(side * s0, side * s1)];
    // Set back from the middle, where you cross from one storey's lane to the next.
    const cellar = solid(shell, ...inner(MID + 0.4, E1), 2.9, 7.4), attic = solid(shell, ...inner(WELL, MID - 0.4), 2.9, 7.4);
    const above = solid(shell, ...inner(WELL, MID - 0.4), 4.75, 7.4), below = solid(shell, ...inner(MID + 0.4, E1), 4.75, 7.4);
    wells.push({ side, group, parts, door, cellar, attic, above, below });
  }
  function mirrorWell(group) {
    for (const mesh of group.children) {
      const g = mesh.geometry.clone();
      const { position, normal } = g.attributes;
      for (let i = 0; i < position.count; i++) {
        position.setZ(i, -position.getZ(i));
        normal.setZ(i, -normal.getZ(i));
      }
      const swap = (a) => {
        const n = a.itemSize, d = a.array;
        for (let i = 0; i < d.length; i += n * 3) for (let k = 0; k < n; k++) [d[i + n + k], d[i + 2 * n + k]] = [d[i + 2 * n + k], d[i + n + k]];
      };
      Object.values(g.attributes).forEach(swap);
      mesh.geometry = g;
    }
  }
  // Panels that hide the missing lanes at the bottom and the top.
  const stop = batch(2);
  stop.box('walnut', 2.95, 1.5, 0, 0.06, 3.1, 1.6, 0.006);
  stop.box('exit', 2.9, 2.1, 0, 0.02, 0.12, 0.5, 0.004);
  const stops = stop.end();
  for (const w of wells) {
    w.low = stops.clone();
    w.low.position.set(0, 0, w.side * (MID + 0.8));
    w.high = stops.clone();
    w.high.position.set(0, 0, w.side * (MID - 0.8));
    w.group.add(w.low, w.high);
  }
  // --- Lobby --------------------------------------------------------------------------------
  const lobby = new T.Group();
  house.add(lobby);
  const grand = batch(4), LH = 6.05;
  grand.box('marble', 0, -0.03, 0, 14.9, 0.06, 30.3, 0);
  grand.box('ceiling', 0, LH + 0.03, 0, 14.9, 0.06, 30.3, 0);
  function tall(x0, u0, x1, u1, out) {
    // Walnut to head height, paper above, and a cornice.
    const len = Math.hypot(x1 - x0, u1 - u0), cx = (x0 + x1) / 2, cu = (u0 + u1) / 2, alongU = Math.abs(u1 - u0) > Math.abs(x1 - x0);
    const put = (m, y, h, t, l, off, shift = 0, r = 0) => (alongU ? grand.box(m, cx + out * off, y, cu + shift, t, h, l, r) : grand.box(m, cx + shift, y, cu + out * off, l, h, t, r));
    put('damask', LH / 2, LH, 0.08, len, 0);
    put('walnut', 1.35, 2.7, 0.03, len, 0.05);
    const n = Math.max(1, Math.round(len / 1.25)), w = len / n;
    for (let i = 0; i < n; i++) {
      const s = -len / 2 + (i + 0.5) * w;
      for (const [y, h] of [[0.52, 0.66], [1.75, 1.46]]) {
        put('walnut', y, h, 0.02, w - 0.26, 0.075, s, 0.008);
        for (const e of [-1, 1]) {
          put('walnut', y, h + 0.04, 0.035, 0.035, 0.08, s + (e * (w - 0.26)) / 2, 0.012);
          put('walnut', y + (e * h) / 2, 0.035, 0.035, w - 0.24, 0.08, s, 0.012);
        }
      }
    }
    const sx = alongU ? out * 0.065 : 0, su = alongU ? 0 : out * 0.065, right = alongU ? out * Math.sign(u1 - u0) : -out * Math.sign(x1 - x0);
    for (const [m, prof, y, k] of [['walnut', skirting, 0, 1.6], ['walnut', rail, 2.72, 2], ['white', crown, LH, 2.6]]) grand.run(m, prof.map(([a, b]) => [a * k, b * k]), x0 + sx, u0 + su, x1 + sx, u1 + su, y, right);
  }
  tall(-7.36, -E1, -7.36, E1, 1);
  tall(-7.4, -E1 + 0.04, 1.15, -E1 + 0.04, 1);
  tall(-7.4, E1 - 0.04, 1.15, E1 - 0.04, -1);
  tall(1.2, -WELL + 0.03, FAR, -WELL + 0.03, 1);
  tall(1.2, WELL - 0.03, FAR, WELL - 0.03, -1);
  await breathe();
  for (const s of [-1, 1]) {
    // Around the stair doors.
    for (const [a, b] of [[WELL - 0.06, MID - 0.6], [MID + 0.6, E1]]) grand.box('walnut', 1.15, LH / 2, s * ((a + b) / 2), 0.1, LH, b - a, 0);
    grand.box('damask', 1.15, 2.31 + (LH - 2.31) / 2, s * MID, 0.1, LH - 2.31, 1.24, 0);
    frame(grand, 1, s * MID);
  }
  // Street wall: tall windows either side of the entrance.
  const seg = (u0, u1, y0 = 0, y1 = LH, m = 'damask') => grand.box(m, FAR - 0.02, (y0 + y1) / 2, (u0 + u1) / 2, 0.1, y1 - y0, u1 - u0, 0);
  const lights3 = [-9.7, -6.2, -2.7, 6.0, 9.6];
  let cut = -WELL;
  for (const c of [...lights3, 1.82].sort((a, b) => a - b)) {
    const w = c === 1.82 ? 1.2 : 1.05;
    seg(cut, c - w);
    seg(c - w, c + w, 4.5, LH);
    if (c !== 1.82) seg(c - w, c + w, 0, 0.5, 'walnut');
    cut = c + w;
  }
  seg(cut, WELL);
  const night = skyline();
  for (const c of [...lights3, 1.82]) {
    const w = c === 1.82 ? 1.2 : 1.05, y0 = c === 1.82 ? 2.4 : 0.5;
    grand.box('walnut', FAR - 0.06, y0, c, 0.2, 0.1, w * 2 + 0.2, 0.02);
    grand.box('walnut', FAR - 0.06, 4.5, c, 0.2, 0.14, w * 2 + 0.3, 0.02);
    for (const e of [-1, 0, 1]) grand.box('walnut', FAR - 0.06, (y0 + 4.5) / 2, c + e * w, e ? 0.2 : 0.07, 4.5 - y0, e ? 0.13 : 0.05, 0.015);
    for (const y of [1.8, 3.2]) if (y > y0 + 0.4) grand.box('walnut', FAR - 0.05, y, c, 0.07, 0.05, w * 2, 0.012);
    grand.add(night, new T.PlaneGeometry(2.6, 4.1), FAR + 0.12, (y0 + 4.5) / 2, c, -PI / 2);
    grand.box('glass', FAR - 0.02, (y0 + 4.5) / 2, c, 0.008, 4.5 - y0, w * 2, 0);
    if (c === 1.82) continue;
    for (const e of [-1, 1]) {
      const g = new T.PlaneGeometry(0.62, 4.35, 70, 14), { position } = g.attributes;
      for (let i = 0; i < position.count; i++) {
        const h = position.getY(i) / 4.35 + 0.5, tie = 1 - 0.55 * Math.exp(-((h - 0.36) ** 2) * 60);
        position.setXYZ(i, position.getX(i) * tie + e * 0.12 * (1 - tie) * -2, position.getY(i), 0.05 * Math.sin(position.getX(i) * 52) * tie);
      }
      g.computeVertexNormals();
      grand.add('velvet', g, FAR - 0.24, 2.35, c + e * 0.95, -PI / 2);
      grand.add('velvet', g, FAR - 0.235, 2.35, c + e * 0.95, PI / 2);
    }
    grand.rod('brass', FAR - 0.24, 4.55, c, 0.024, 2.7, 'z');
  }
  // Entrance: glazed brass doors under a transom.
  for (const e of [-0.56, 0.56]) {
    for (const f of [-0.5, 0.5]) grand.box('brass', FAR - 0.06, 1.17, 1.82 + e + f, 0.07, 2.32, 0.08, 0.015);
    for (const y of [0.12, 2.28]) grand.box('brass', FAR - 0.06, y, 1.82 + e, 0.07, y < 1 ? 0.24 : 0.1, 1.04, 0.015);
    grand.box('glass', FAR - 0.06, 1.2, 1.82 + e, 0.01, 2.1, 0.96, 0);
    grand.rod('brass', FAR - 0.16, 1.1, 1.82 + e * 0.22, 0.018, 0.95);
  }
  grand.add(night, new T.PlaneGeometry(2.4, 2.4), FAR + 0.1, 1.2, 1.82, -PI / 2);
  grand.box('exit', FAR - 0.12, 2.62, 1.82, 0.04, 0.14, 0.5, 0.01);
  grand.box('red', 3.6, 0.006, 1.82, 7.2, 0.014, 2.0, 0.003);
  // Marble columns with turned capitals.
  await breathe();
  for (const u of [-5.2, 5.2])
    for (const v of [-2.3, 3.7]) {
      grand.turn('marble', [[0, 0], [0.42, 0], [0.42, 0.18], [0.38, 0.22], [0.4, 0.3], [0.33, 0.36], [0.3, 0.42], [0.285, 2.8], [0.265, 5.1], [0.3, 5.16], [0.27, 5.22], [0.3, 5.4], [0.42, 5.62], [0.46, 5.7], [0.46, 5.86], [0, 5.86]], v, 0, u, 64);
      grand.box('white', v, LH - 0.1, u, 1.06, 0.2, 1.06, 0.03);
      for (const y of [0.42, 5.14]) grand.add('brass', new T.TorusGeometry(y < 1 ? 0.31 : 0.275, 0.018, 12, 56), v, y, u, 0, PI / 2);
      solid(lobbyOnly, u - 0.36, u + 0.36, v - 0.36, v + 0.36);
    }
  for (const u of [-10.4, -5.2, 0, 5.2, 10.4]) grand.box('white', 0, LH - 0.12, u, 14.8, 0.24, 0.36, 0.03);
  for (const v of [-2.3, 3.7]) grand.box('white', v, LH - 0.12, 0, 0.36, 0.24, 30.2, 0.03);
  // Gallery front along the back wall, as if a mezzanine looked down on you.
  grand.box('walnut', -6.95, 3.12, 0, 0.75, 0.22, 30.1, 0.02);
  for (let i = 0; i < 116; i++) grand.turn('brass', [[0, 0], [0.028, 0], [0.014, 0.05], [0.026, 0.2], [0.03, 0.3], [0.014, 0.48], [0.012, 0.74], [0, 0.74]], -6.66, 3.23, -14.8 + i * 0.257, 12);
  grand.box('walnut', -6.66, 4.0, 0, 0.09, 0.07, 30.1, 0.025);
  // Reception: a long marble-topped desk with a bank of pigeonholes behind.
  grand.box('walnut', -5.05, 0.54, 0, 0.7, 1.08, 6.4, 0.02);
  grand.box('marble', -4.98, 1.12, 0, 0.98, 0.07, 6.7, 0.024);
  grand.box('brass', -4.68, 0.1, 0, 0.03, 0.2, 6.42, 0.008);
  for (let i = 0; i < 6; i++) {
    grand.box('hide', -4.69, 0.6, -2.65 + i * 1.06, 0.03, 0.7, 0.86, 0.014);
    for (const e of [-1, 1]) grand.box('brass', -4.675, 0.6, -2.65 + i * 1.06 + e * 0.45, 0.02, 0.78, 0.018, 0.006);
  }
  solid(lobbyOnly, -3.35, 3.35, -5.5, -4.5, 1.15);
  grand.box('walnut', -7.12, 1.6, 0, 0.3, 2.2, 5.2, 0.015);
  for (let r = 0; r < 6; r++)
    for (let i = 0; i < 16; i++) {
      grand.box('black', -6.965, 0.78 + r * 0.32, -2.36 + i * 0.315, 0.012, 0.26, 0.27, 0.004);
      if ((r * 7 + i * 5) % 3) {
        grand.rod('brass', -6.94, 0.8 + r * 0.32, -2.36 + i * 0.315, 0.012, 0.09, 'y', 14);
        grand.box((r + i) % 2 ? 'red' : 'brass', -6.94, 0.72 + r * 0.32, -2.36 + i * 0.315, 0.012, 0.07, 0.035, 0.005);
      }
    }
  for (const u of [-2.6, 2.6]) lamp(grand, -4.95, 1.155, u, 0.6);
  grand.box('paper', -4.85, 1.165, 0.5, 0.32, 0.03, 0.46, 0.006, 0.1);
  grand.turn('brass', [[0, 0], [0.06, 0], [0.062, 0.012], [0.05, 0.04], [0.02, 0.058], [0.008, 0.062], [0.008, 0.075], [0, 0.076]], -4.72, 1.155, -0.5, 32);
  await breathe();
  for (const u of [-1.6, 1.5]) {
    grand.box('black', -5.1, 1.4, u, 0.03, 0.34, 0.52, 0.01, 0.2);
    grand.box('black', -5.13, 1.2, u, 0.05, 0.12, 0.08, 0.01);
    grand.box('black', -5.05, 1.165, u, 0.16, 0.015, 0.2, 0.006);
  }
  // Seating groups on rugs, with low tables.
  for (const s of [-1, 1]) {
    const u = s * 8.6;
    grand.box('runner', 2.2, 0.008, u, 4.6, 0.018, 4.4, 0.004);
    armchair(grand, 4.1, u, PI + PI / 2, 'hide', 2.1);
    armchair(grand, 1.5, u - 1.5, 0.5, 'teal', 0.86);
    armchair(grand, 1.5, u + 1.5, PI - 0.5, 'teal', 0.86);
    grand.box('marble', 2.55, 0.42, u, 0.72, 0.045, 1.25, 0.02);
    for (const [a, b] of [[-0.28, -0.5], [0.28, -0.5], [-0.28, 0.5], [0.28, 0.5]]) grand.rod('brass', 2.55 + a, 0.2, u + b, 0.016, 0.4);
    grand.box('paper', 2.5, 0.455, u + 0.2, 0.2, 0.02, 0.27, 0.003, 0.4);
    grand.turn('glass', [[0.05, 0], [0.07, 0.12], [0.045, 0.24], [0.06, 0.3], [0.056, 0.3], [0.04, 0.24], [0.064, 0.12], [0.045, 0.01], [0, 0.01]], 2.62, 0.445, u - 0.3, 32);
    solid(lobbyOnly, u - 1.05, u + 1.05, 3.7, 4.55, 0.9);
    solid(lobbyOnly, u - 1.95, u - 1.05, 1.05, 1.95, 0.9);
    solid(lobbyOnly, u + 1.05, u + 1.95, 1.05, 1.95, 0.9);
    solid(lobbyOnly, u - 0.62, u + 0.62, 2.18, 2.92, 0.46);
    for (const v of [-6.7, 6.7]) {
      plant(grand, v, 0, s * (v > 0 ? 11.2 : 14.3), 1.9, v + s);
      solid(lobbyOnly, s * (v > 0 ? 11.2 : 14.3) - 0.25, s * (v > 0 ? 11.2 : 14.3) + 0.25, v - 0.25, v + 0.25, 1.6);
    }
    picture(grand, -7.27, 1.9, s * 11.8, PI / 2, 1.7, 1.15, art(40 + s));
    // Dead lifts flank the desk.
    for (const d of [5.2, 7.4]) {
      grand.box('brass', -7.25, 1.2, s * d, 0.08, 2.4, 1.5, 0.014);
      for (const e of [-1, 1]) {
        grand.box('chrome', -7.2, 1.14, s * d + e * 0.32, 0.03, 2.2, 0.62, 0.005);
        for (let i = 0; i < 5; i++) grand.add('brass', new T.TorusGeometry(0.1 + i * 0.045, 0.006, 8, 40, PI), -7.18, 1.16, s * d + e * 0.32, PI / 2, 0, e * PI * 0.5);
      }
      grand.box('exit', -7.18, 2.55, s * d, 0.03, 0.08, 0.26, 0.006);
    }
  }
  // Luggage trolley, half loaded and abandoned.
  {
    const v = 0.4, u = -3.4;
    grand.box('red', v, 0.24, u, 0.62, 0.05, 1.15, 0.02);
    for (const [a, b] of [[-0.28, -0.52], [0.28, -0.52], [-0.28, 0.52], [0.28, 0.52]]) {
      grand.rod('brass', v + a, 0.85, u + b, 0.018, 1.2);
      grand.add('black', new T.TorusGeometry(0.07, 0.028, 14, 28), v + a, 0.1, u + b);
    }
    for (const a of [-0.28, 0.28]) grand.pipe('brass', [[v + a, 1.4, u - 0.52], [v + a, 1.72, u - 0.3], [v + a, 1.84, u], [v + a, 1.72, u + 0.3], [v + a, 1.4, u + 0.52]], 0.018, 12, 40);
    grand.rod('brass', v, 1.84, u, 0.016, 0.56, 'x');
    grand.box('hide', v, 0.42, u - 0.2, 0.5, 0.3, 0.6, 0.05);
    grand.box('black', v - 0.02, 0.66, u - 0.18, 0.44, 0.17, 0.5, 0.04, 0.14);
    grand.box('teal', v, 0.5, u + 0.38, 0.42, 0.46, 0.26, 0.05, 0.1);
    solid(lobbyOnly, u - 0.6, u + 0.6, v - 0.32, v + 0.32, 1.3);
  }
  // Overturned stanchions and a pool of papers by the desk.
  for (const [v, u, tip] of [[-3.4, 1.6, 0], [-3.4, 3.1, 0], [-3.2, -1.8, 1]]) {
    if (tip) grand.rod('brass', v, 0.06, u, 0.03, 0.95, 'z');
    else grand.turn('brass', [[0, 0], [0.17, 0], [0.17, 0.02], [0.04, 0.05], [0.026, 0.08], [0.026, 0.95], [0.045, 0.99], [0, 1.03]], v, 0, u, 32);
  }
  grand.pipe('red', [[-3.4, 0.93, 1.6], [-3.4, 0.7, 2.0], [-3.4, 0.64, 2.35], [-3.4, 0.7, 2.7], [-3.4, 0.93, 3.1]], 0.022, 12, 40);
  for (let i = 0; i < 26; i++) grand.box('paper', -3.6 + 1.9 * Math.sin(i * 12.9), 0.004 + i * 0.0003, -0.6 + 2.6 * Math.sin(i * 78.2), 0.21, 0.001, 0.297, 0, i * 1.7);
  // Chandeliers: three tiers of arms, candles and drops.
  await breathe();
  for (const u of [-7.8, 0, 7.8]) {
    const v = 0.7, y = 3.7;
    grand.rod('brass', v, (y + 0.9 + LH) / 2, u, 0.018, LH - y - 0.9);
    grand.turn('brass', [[0, 0], [0.05, 0.02], [0.09, 0.12], [0.04, 0.2], [0.07, 0.36], [0.12, 0.48], [0.05, 0.6], [0.035, 0.8], [0.06, 0.9], [0, 0.94]], v, y, u, 40);
    for (const [n, r, h] of [[12, 0.92, 0.14], [8, 0.56, 0.5]]) {
      grand.add('brass', new T.TorusGeometry(r * 0.72, 0.012, 10, 72), v, y + h - 0.02, u, 0, PI / 2);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * PI * 2, c = Math.cos(a), s = Math.sin(a), at = (q, yy) => [v + c * q, y + yy, u + s * q];
        grand.pipe('brass', [at(0.05, h + 0.02), at(r * 0.4, h - 0.13), at(r * 0.8, h - 0.09), at(r, h + 0.05)], 0.011, 8, 22);
        const [px, py, pz] = at(r, h + 0.05);
        grand.turn('brass', [[0, 0], [0.045, 0.015], [0.05, 0.025], [0, 0.026]], px, py, pz, 18);
        grand.rod('white', px, py + 0.07, pz, 0.012, 0.1, 'y', 12);
        grand.ball('bulb', px, py + 0.15, pz, 0.014, 0.034, 0.014);
        for (let j = 0; j < 3; j++) grand.ball('glass', px, py - 0.05 - j * 0.045, pz, 0.012, 0.02, 0.012);
      }
    }
  }
  lobby.add(grand.end());

  // --- Lights -------------------------------------------------------------------------------
  const lights = [];
  const glow = (where, u, y, v, color, power, range) => {
    const light = lightingFixtures.fixture(color, power, range);
    light.userData = { y, where, power, indoor: true, off: true };
    light.position.set(X(v), base + y, Z(u));
    world.lights.fixture(light);
    lights.push(light);
    return light;
  };
  for (const u of [-11.5, -5.6, 0.4, 5.6, 11.5]) glow('hall', u, 2.25, 0, 0xffb878, 13, 9);
  glow('alcove', 0, 2.1, -2.4, 0xffc890, 9, 6);
  const bedside = glow('room', 0, 1.15, 0, 0xffa660, 11, 7), ceilingLamp = glow('room', 0, 2.35, 0, 0xffc48a, 15, 8), vanity = glow('room', 0, 1.9, 0, 0xffdcb4, 7, 4);
  const wellLights = [-1, 1].map((s) => glow('well', s * MID, 2.5, 6.6, 0xcfe0ff, 12, 8));
  for (const u of [-7.8, 0, 7.8]) glow('lobby', u, 3.5, 0.7, 0xffc07a, 62, 14);
  for (const u of [-2.6, 2.6]) glow('lobby', u, 1.9, -4.3, 0xffb066, 12, 6);
  glow('lobby', 0, 4.8, -4.5, 0xffc890, 22, 9);

  // --- State ----------------------------------------------------------------------------------
  let level = 0,
    lane = 0,
    clock = 0;
  const levels = [];
  const inside = (x, z) => Math.abs(x - hotel.x) < 7.6 && Math.abs(z - hotel.z) < 15.4;
  const inWell = (u, v) => Math.abs(u) > WELL && v > HALL;
  const lift = new T.Vector3();
  nav.storey = (x, z) => {
    if (!level || !inside(x, z)) return null;
    const u = Math.abs(z - hotel.z), v = x - hotel.x, b = heightOf(level) + 0.012;
    if (!inWell(u, v) || v < 2.9) return b;
    return b + (u < MID ? 1 : -1) * 1.6 * Math.min(1, (v - 2.9) / 2.9);
  };
  const lodging = () => level > 0;
  // Shots stop at the floor and ceiling of the storey you are on.
  function deck(p) {
    if (!level) return (nav.deck = null);
    const well = inWell(Math.abs(p.z - hotel.z), p.x - hotel.x), b = heightOf(level);
    nav.deck = { lo: well ? b - 1.7 : b, hi: b + (well ? 5 : level === 1 ? LH : ROOM.h) };
  }
  function place() {
    const on = level > 0, y = heightOf(level || 1);
    house.visible = on;
    facade.visible = !on;
    if (model) model.visible = !on;
    sign.visible = name.visible = !on;
    for (const b of outside) b.disabled = on;
    for (const b of shell) b.disabled = !on;
    for (const b of guest) b.disabled = level < 2;
    for (const b of lobbyOnly) b.disabled = level !== 1;
    floor.visible = level > 1;
    lobby.visible = level === 1;
    floor.position.y = y - base;
    for (const list of [guest, lobbyOnly, shell]) for (const b of list) if (b.top) nav.resize(b, y - (list === shell ? 1.7 : 0.1), y + b.top + (list === shell ? 1.6 : 0));
    for (const w of wells) {
      w.cellar.disabled = level !== 1;
      w.attic.disabled = level !== TOP;
      w.above.disabled = !jams.some((j) => j.well === w.side && j.below === level);
      w.below.disabled = !jams.some((j) => j.well === w.side && j.below === level - 1);
      w.low.visible = level === 1;
      w.high.visible = level === TOP;
      w.low.position.y = 0;
      w.high.position.y = (TOP - 1) * RISE;
      w.parts.forEach(({ part, no, heap }, i) => {
        const n = level - 1 + i;
        part.visible = n >= 1 && n <= TOP;
        part.position.y = (n - 1) * RISE;
        no.material = numbers[Math.max(0, Math.min(TOP - 1, n - 1))];
        heap.visible = jams.some((j) => j.well === w.side && j.below === n);
      });
      w.door.pivot.position.y = y - base;
      w.door.b.disabled = !on || w.door.open > 0.5;
    }
    if (level > 1) {
      engrave(level);
      const state = levels[level];
      for (const r of rooms) {
        r.door.locked = state.rooms[r.id].locked;
        r.door.open = r.door.want = state.rooms[r.id].open ? 1 : 0;
        r.door.b.disabled = r.door.open > 0.5;
        turn(r.door);
        r.bath.open = r.bath.want = state.rooms[r.id].bath ? 0 : 1;
        r.bath.b.disabled = !!r.bath.open;
        turn(r.bath);
        fittings.furnish(r, state.rooms[r.id].look);
      }
    }
    for (const light of lights) {
      const { where } = light.userData;
      light.userData.off = !on || (where === 'lobby') !== (level === 1) && where !== 'well';
      light.position.y = y + light.userData.y;
    }
  }
  const swing = (k) => -1.72 * T.MathUtils.smoothstep(k, 0, 1);
  const turn = (d) => (d.pivot.rotation.y = d.pivot.userData.shut + (d.kind === 'bath' ? d.turn * (PI / 2) * T.MathUtils.smoothstep(d.open, 0, 1) : swing(d.open)));
  function go(n) {
    level = n;
    lane = 0;
    place();
  }
  // Furnish a new run: which doors open, and who is waiting behind them.
  const pick = (list) => list.splice(Math.floor(Math.random() * list.length), 1)[0];
  function refurbish() {
    const mix = ['slow', 'slow', 'medium', 'medium', 'medium', 'woman', 'woman', 'police', 'green', 'scary', 'fast'];
    const anyone = () => mix[Math.floor(Math.random() * mix.length)];
    for (let n = 1; n <= TOP; n++) {
      const state = (levels[n] = { rooms: [], residents: [], spots: [] }), add = (u, v, kind = anyone()) => state.residents.push({ x: X(v), z: Z(u), kind });
      if (n === 1) {
        for (const [u, v] of [[-13, -4], [-10.5, 0.2], [-8.6, -1.2], [-6.4, 1.6], [-5.8, 5.9], [-3.6, -3.4], [-1.6, 1.4], [-0.4, -2.6], [1.2, 3.6], [2.9, 5.4], [3.7, -0.6], [4.4, 2.2], [6.4, -3.6], [7.2, 5.6], [8.6, -0.7], [10.9, 0.4], [11.6, -4.6], [13.4, -1.6], [-11.2, 4.4], [0.2, 5.6], [-7.6, -5.4], [8.2, -5.8]]) add(u, v);
        continue;
      }
      // Three to five rooms on each storey can be opened.
      const ids = bays.map((b) => b.id), open = new Set();
      // Room 204 hides something nobody would believe.
      if (n === 7 || n === 2) open.add(HOME);
      const count = 3 + Math.floor(Math.random() * 3);
      while (open.size < count) open.add(pick(ids));
      const looks = fittings.deal(bays.length);
      if (n === 7 || n === 2) looks[HOME] = plain;
      state.rooms = bays.map((b) => ({ locked: !open.has(b.id), open: false, look: looks[b.id], bath: looks[b.id].bath }));
      for (const id of open) {
        if ((n === 7 || n === 2) && id === HOME) continue;
        state.spots.push(id);
        if (Math.random() < 0.55) {
          const at = rooms[id].spot(3.3, 5.4);
          state.residents.push({ x: at.x, z: at.z, kind: anyone() });
        }
      }
      const posts = n === 7 ? [[-9.6, -0.4], [2.4, 0.5], [8.4, -0.3], [-11.6, 0.4]] : n === 3 ? [[12.2, 0.2], [9, -0.4], [-10.4, 0.3], [-12.6, -0.4]] : [[-12.4, 0.3], [-9.4, -0.5], [-6.2, 0.4], [-2.8, -0.4], [0.6, 0.6], [3.4, -0.5], [6.9, 0.1], [9.6, -0.5], [12.6, 0.3]];
      for (const [u, v] of posts) if (n === 7 || n === 3 || Math.random() < 0.82) add(u + (Math.random() - 0.5) * 0.8, v, n === 7 ? ['slow', 'medium', 'woman', 'slow'][Math.floor(Math.random() * 4)] : anyone());
    }
  }
  refurbish();
  go(0);
  // Every loose item takes its own place in an unlocked room on its storey.
  const taken = new Set();
  // One bathroom in four has a medkit on the mat, in the rooms you can get into.
  const MAT = 6;
  function cabinets() {
    const list = [];
    for (let n = 2; n <= TOP; n++)
      for (const [id, r] of levels[n].rooms.entries()) {
        if (r.locked || Math.random() >= 0.25) continue;
        taken.add(n + '/' + id + '/' + MAT);
        const [x, y, z] = stashes[MAT];
        list.push({ floor: n, room: id, at: rooms[id].spot(x, z).setY(heightOf(n) + y) });
      }
    return list;
  }
  function hide(n) {
    const free = [];
    for (const id of levels[n].spots) stashes.forEach((s, i) => taken.has(n + '/' + id + '/' + i) || free.push([id, i, s]));
    if (!free.length) return null;
    const [id, i, [x, y, z]] = pick(free);
    taken.add(n + '/' + id + '/' + i);
    return { floor: n, at: rooms[id].spot(x, z).setY(heightOf(n) + fittings.rest(rooms[id], levels[n].rooms[id].look, i, [x, y, z])), flat: y > 0.2 };
  }
  function update(dt, p) {
    if (!level) return null;
    const u = p.z - hotel.z, v = p.x - hotel.x, a = Math.abs(u);
    deck(p);
    let moved = null;
    // Crossing the half landing hands you to the next storey.
    if (inWell(a, v) && v > 5.6) {
      const now = a < MID ? 1 : -1;
      if (lane && now !== lane) {
        const from = level;
        level += lane > 0 ? 1 : -1;
        moved = { from, to: level };
        lane = now;
        place();
      } else lane = now;
    } else if (inWell(a, v)) lane = a < MID ? 1 : -1;
    else lane = 0;
    for (const d of doors) {
      if (d.kind === 'stair') {
        const near = Math.hypot(u - d.u, v - 1.15);
        d.want = !d.locked && near < 1.75 ? 1 : 0;
        const w = wells.find((o) => o.door === d);
        w.group.visible = near < 7 || (inWell(a, v) && Math.sign(u) === w.side);
      }
      if (d.open !== d.want) {
        d.open = d.want ? Math.min(1, d.open + dt * 2.6) : Math.max(0, d.open - dt * 2);
        turn(d);
        d.b.disabled = d.open > 0.45 || (d.kind !== 'stair' && level < 2);
        if (!d.open && !d.want) moved ??= { shut: d };
      }
    }
    // Furnish only what can be seen: open rooms, and the one you are in.
    if (level > 1) {
      let near = null, best = 5;
      for (const r of rooms) {
        const within = u > r.u0 && u < r.u0 + ROOM.w && v * r.side > FACE;
        r.group.visible = r.door.open > 0 || within;
        const d = within ? 0 : Math.hypot(u - r.door.u, v - r.side * 1.15);
        if (r.group.visible && d < best) {
          best = d;
          near = r;
        }
      }
      for (const [light, x, z] of [[bedside, 5.35, 3.9], [ceilingLamp, 3.3, 3.6], [vanity, 1.62, 0.7]]) {
        light.userData.off = !near;
        if (near) {
          const at = near.spot(x, z);
          light.position.x = at.x;
          light.position.z = at.z;
        }
      }
      // A set left on lights its room by itself.
      const channel = near?.look.tv;
      clock += dt;
      ceilingLamp.color.setHex(channel ? 0x9fc0ff : 0xffc48a);
      ceilingLamp.intensity = channel ? 9 * fittings.flicker(clock, channel) : ceilingLamp.userData.power;
      ceilingLamp.position.y = heightOf(level) + (channel ? 1.35 : ceilingLamp.userData.y);
      if (channel) {
        const at = near.spot(1.0, 4.2);
        ceilingLamp.position.x = at.x;
        ceilingLamp.position.z = at.z;
      }
    }
    for (const w of wells) wellLights[w.side < 0 ? 0 : 1].userData.off = !w.group.visible;
    return moved;
  }
  return {
    lift,
    TOP,
    go,
    update,
    refurbish() {
      taken.clear();
      refurbish();
    },
    hide,
    cabinets,
    // Some things on the stairs can be seen from the storey above and below.
    shows: (item) => (item.floors ? item.floors.includes(level) : item.floor === level),
    // On the half landing of the first stairs down, with a wall to lean on.
    landing: new T.Vector3(X(6.75), heightOf(7) - 1.6 + 0.012, Z(-14.62)),
    rooms,
    home: rooms[HOME],
    showroom: fittings.showroom,
    state: (n) => levels[n],
    doors,
    inside,
    lodging,
    heightOf,
    house,
    // The door within arm's reach, if any.
    reach(p) {
      if (level < 2) return null;
      let best = 1.7, found = null;
      for (const d of doors) {
        if (d.kind !== 'stair' && level < 2) continue;
        const r = Math.hypot(p.x - d.p.x, p.z - d.p.z);
        if (r < best) {
          best = r;
          found = d;
        }
      }
      return found;
    },
    swing(d, open = !d.want) {
      d.want = open ? 1 : 0;
      if (d.room != null && level > 1) {
        const room = levels[level].rooms[d.room];
        if (d.kind === 'bath') room.bath = !open;
        else room.open = open;
      }
    },
    get residents() {
      return levels[level]?.residents ?? [];
    },
    get level() {
      return level;
    },
    get well() {
      return lane;
    },
    label: () => (level === 1 ? 'Lobby' : 'Floor ' + level),
    // Named places used by the story.
    exit: new T.Vector3(X(6.6), 0, Z(1.82)),
    street: new T.Vector3(X(9.4), 0, Z(1.82)),
    alcove: new T.Vector3(X(-2.75), 0, Z(0.5)),
  };
}
