import { lightingFixtures } from './graphics.js';
import * as T from 'three';
import { canvasMap } from './world.js';

// The rooms are on a solid podium. The stair and the landing share one
// walkable height field for pathfinding, shooting and player movement.
export const motel = { x: -17, z: 88, landing: -24.2, high: 3.38, rooms: [80, 88, 96] };
export function motelFloor(x, z) {
  if (z < 76 || z > 100 || x < -41 || x > motel.x) return null;
  return 0.14 + 3.24 * T.MathUtils.clamp((motel.x - x) / 7.2, 0, 1);
}
export function buildMotel(scene, box, boxes, { concrete, steel, dark, ivory, lit, finish, fixture }) {
  const plaster = finish(0xa79679),
    trim = finish(0x574236),
    linen = finish(0xc2b29b),
    fabric = finish(0x53434b),
    rust = finish(0x692c24),
    bulb = lit(1, 0.45, 0.17),
    roomBulbs = motel.rooms.map(() => lit(1, 0.45, 0.17)),
    red = lit(2, 0.083, 0.015),
    floor = motel.high;
  function wall(m, x, z, w, d, h = 7.25, y = 0) {
    box(m, x, y + h / 2, z, w, h, d);
    boxes.push({
      x0: x - w / 2,
      x1: x + w / 2,
      z0: z - d / 2,
      z1: z + d / 2,
      h: y + h,
      base: y,
      motel: true,
    });
  }
  function text(x, y, z, w, h, title, ink = '#ffe0a4', rot = Math.PI / 2) {
    const map = canvasMap(768, 192, (c) => {
      c.fillStyle = '#150e0f';
      c.fillRect(0, 0, 768, 192);
      c.strokeStyle = ink;
      c.lineWidth = 6;
      c.strokeRect(8, 8, 752, 176);
      c.fillStyle = ink;
      c.textAlign = 'center';
      c.font = '900 128px Arial';
      c.fillText(title, 384, 142, 700);
    });
    const label = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map, color: new T.Color(1.55, 1.25, 1) }),
    );
    label.position.set(x, y, z);
    label.rotation.y = rot;
    scene.add(label);
  }
  const lights = [];
  function globe(x, y, z, color, power, range) {
    const light = lightingFixtures.fixture(color, power, range);
    light.position.set(x, y, z);
    lights.push({ light, power });
    fixture(light);
  }
  box(concrete, -32.6, floor / 2, 88, 16.8, floor, 24);
  box(fabric, -32.6, floor - 0.018, 88, 16.6, 0.05, 23.7);
  box(steel, -32.6, 7.43, 88, 17.3, 0.38, 24.6);
  boxes.push({ x0: -41, x1: -24.2, z0: 76, z1: 100, base: 7.24, h: 7.62, roof: true });
  wall(plaster, -40.8, 88, 0.4, 24);
  for (const s of [-1, 1]) {
    wall(plaster, -32.6, 88 + s * 11.8, 16.8, 0.4);
    wall(plaster, -20.6, 88 + s * 7.25, 7.2, 9.5);
    box(trim, -16.86, 3.55, 88 + s * 7.25, 0.35, 0.45, 9.6);
    for (let j = 0; j < 3; j++) {
      const z = 88 + s * (4.1 + j * 3);
      for (const y of [1.85, 5.6]) {
        box(steel, -16.93, y, z, 0.28, 2.2, 2.59);
        box(dark, -16.76, y, z, 0.07, 1.95, 2.29);
        for (let n = -2; n <= 2; n++) box(trim, -16.67, y + 0.32 * n, z, 0.09, 0.086, 2.34);
      }
      box(concrete, -16.63, 3.6, z + s * 1.45, 0.71, 7.2, 0.31);
    }
    for (let i = 0; i < 19; i++) {
      box(steel, -17 - i * 0.4, 0.98 + i * 0.18, 88 + s * 2.25, 0.065, 0.94, 0.065);
      box(ivory, -17 - i * 0.4, 1.47 + i * 0.18, 88 + s * 2.25, 0.43, 0.085, 0.08);
    }
    box(red, -16.86, 2.3, 88 + s * 2.52, 0.12, 4.4, 0.08);
  }
  // Vehicle-only barrier across the raised first tread.
  boxes.push({ x0: -24.2, x1: -17, z0: 85.5, z1: 90.5, stairs: true, h: 3.38 });
  for (let i = 0; i < 18; i++) {
    const y = 0.32 + i * 0.18;
    box(concrete, -17.2 - i * 0.4, y / 2, 88, 0.4, y, 5);
    box(ivory, -17.03 - i * 0.4, y + 0.006, 88, 0.062, 0.012, 4.45);
    if (i % 4 === 0) box(bulb, -17 - i * 0.4, y - 0.09, 88, 0.016, 0.035, 1.85);
    boxes.push({ x0: -17.4 - i * 0.4, x1: -17 - i * 0.4, z0: 85.5, z1: 90.5, base: 0, h: y, roof: true });
  }
  boxes.push({ x0: -41, x1: -24.2, z0: 76, z1: 100, base: 0, h: floor, roof: true });
  box(steel, -20.4, 7.47, 88, 8.15, 0.44, 24.8);
  box(trim, -16.35, 7.35, 88, 0.56, 1.98, 25);
  text(-16.05, 7.32, 88, 10, 1.75, 'M O T E L', '#ff7651');
  text(-16.05, 7.26, 80, 4, 0.87, 'NO VACANCY', '#ff7651');
  text(-16.05, 7.26, 96, 4, 0.87, 'ROOMS  2F');
  box(bulb, -19.8, 7.18, 88, 1.85, 0.084, 0.21);
  globe(-19.8, 6.68, 88, 0xffbd83, 6, 10);
  box(red, -26.4, 6.94, 88, 0.9, 0.1, 0.24);
  globe(-26, 6.56, 88, 0xff3117, 4, 9);
  for (const z of [84, 92]) wall(plaster, -34.65, z, 12.1, 0.21);
  const stains = canvasMap(512, 512, (c) => {
    for (let i = 0; i < 850; i++) {
      const a = Math.random() * 6.28,
        r = 245 * Math.random();
      c.fillStyle = i % 2 ? '#51070ad9' : '#30060aee';
      c.beginPath();
      c.arc(256 + Math.cos(a) * r, 256 + Math.sin(a) * r, 1 + Math.random() * (r > 120 ? 5 : 44), 0, 7);
      c.fill();
    }
  });
  const stain = new T.MeshBasicMaterial({ map: stains, transparent: true, depthWrite: false });
  const tv = lit(0.24, 0.56, 0.47);
  const grime = canvasMap(512, 512, (c) => {
    for (let j = 0; j < 5; j++) {
      const x = 82 + j * 64,
        y = 85 + Math.random() * 45;
      c.fillStyle = '#4b0404da';
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + 24, y + 6);
      c.lineTo(x + 110, y + 205);
      c.lineTo(x + 89, y + 201);
      c.fill();
      for (let n = 0; n < 12; n++)
        c.fillRect(x + 88 + Math.random() * 26, y + 190, Math.random() * 4, Math.random() * 166);
    }
  });
  const claw = new T.MeshBasicMaterial({ map: grime, transparent: true, depthWrite: false });
  for (const [i, z] of motel.rooms.entries()) {
    const side = i === 1 ? -1 : 1;
    for (const s of [-1, 1]) {
      wall(plaster, -28.6, z + s * 2.6, 0.26, 2.8);
      box(trim, -28.46, 4.74, z + s * 1.18, 0.22, 2.75, 0.13);
      box(trim, -28.4, 3.55, z + s * 2.62, 0.2, 0.3, 2.72);
      box(steel, -26.35, 7.05, z + s * 2.9, 4.2, 0.21, 0.2);
    }
    box(trim, -28.6, 6.7, z, 0.29, 1.22, 2.4);
    boxes.push({ x0: -28.76, x1: -28.44, z0: z - 1.2, z1: z + 1.2, base: 6.09, h: 7.31, roof: true });
    text(-28.37, 5.19, z + 1.94, 0.96, 0.42, '20' + (i + 1));
    box(bulb, -28.28, 5.68, z + 1.94, 0.09, 0.086, 0.45);
    // Sagging bed, quilt, bedside lamps, wardrobe and boarded back window.
    wall(trim, -36, z + side * 2.16, 4.15, 2.54, 0.58, floor);
    box(linen, -36, 4.05, z + side * 2.16, 4.1, 0.24, 2.6);
    box(i === 2 ? rust : fabric, -35.48, 4.2, z + side * 2.16, 3.08, 0.12, 2.7);
    box(linen, -37.48, 4.29, z + side * 2.16, 0.67, 0.28, 1.73);
    wall(trim, -38.74, z - side * 2.61, 1.58, 1.69, 2.86, floor);
    for (const a of [-1, 1]) box(steel, -37.92, 4.8, z - side * 2.61 + 0.11 * a, 0.09, 0.46, 0.063);
    box(dark, -40.54, 5.51, z, 0.11, 1.94, 3.6);
    for (let j = -2; j <= 2; j++) box(trim, -40.4, 5.51 + j * 0.37, z, 0.16, 0.18, 3.83);
    box(steel, -34, 6.85, z, 0.96, 0.18, 0.96);
    box(roomBulbs[i], -34, 6.72, z, 0.62, 0.14, 0.62);
    // Broken picture rails, exposed pipes and personal effects.
    for (const s of [-1, 1]) {
      for (const y of [3.53, 4.59, 7.04]) box(trim, -34.7, y, z + s * 3.79, 11.6, 0.118, 0.12);
      box(steel, -34.6, 6.95, z + s * 3.47, 11.6, 0.105, 0.13);
      for (let j = 0; j < 5; j++) box(steel, -30 - j * 2, 7.02, z + s * 3.47, 0.19, 0.31, 0.18);
    }
    const mark = new T.Mesh(new T.PlaneGeometry(2.4, 2.5), claw);
    mark.rotation.y = side < 0 ? 0 : Math.PI;
    mark.position.set(-34.8, 5.47, z + side * 3.74);
    scene.add(mark);
    const dresser = z - side * 3.12;
    wall(trim, -33.15, dresser, 2.48, 1.07, 0.94, floor);
    for (let j = 0; j < 3; j++) {
      box(rust, -33.15, 3.56 + j * 0.29, dresser + side * 0.555, 2.36, 0.24, 0.048);
      box(steel, -33.15, 3.56 + j * 0.29, dresser + side * 0.595, 0.4, 0.064, 0.075);
    }
    if (i === 0) {
      box(dark, -33.19, 4.93, dresser, 1.51, 1.16, 0.82);
      box(tv, -33.19, 4.96, dresser + side * 0.42, 1.32, 0.9, 0.07);
      for (let n = 0; n < 14; n++)
        box(steel, -33.19, 4.54 + n * 0.064, dresser + side * 0.46, 1.32, 0.021, 0.018);
    } else if (i === 1) {
      for (let j = 0; j < 7; j++)
        box(linen, -33.65 + j * 0.18, 4.33 + j * 0.004, dresser, 0.3, 0.01, 0.42, j * 2.45);
      box(dark, -32.46, 4.43, dresser, 0.42, 0.21, 0.33);
      box(steel, -32.46, 4.59, dresser, 0.48, 0.09, 0.12);
      for (let j = 0; j < 4; j++) box(trim, -35.6 + j * 0.54, 4.25, z + 2.23, 0.17, 0.07, 2.45, 0.21);
    } else {
      for (let j = 0; j < 5; j++)
        box(j % 2 ? trim : dark, -39.2, 3.69 + 0.58 * j, z + 1.02, 1.35, 0.55, 1.28, j * 0.24);
      wall(steel, -39.2, z + 1.02, 1.31, 1.28, 2.9, floor);
      for (let j = 0; j < 6; j++) box(rust, -33.99 + 0.27 * j, 4.54, dresser, 0.13, 0.39, 0.15, j * 0.57);
    }
    const pool = new T.Mesh(new T.PlaneGeometry(4.2, 3.1), stain);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(-33.71, floor + 0.021, z);
    scene.add(pool);
    const smear = new T.Mesh(new T.PlaneGeometry(2.17, 2.7), stain);
    smear.rotation.y = Math.PI / 2;
    smear.rotation.z = i * 0.74;
    smear.scale.setScalar(0.58 + 0.22 * i);
    smear.position.set(-28.445, 4.84, z - 2.61);
    scene.add(smear);
    for (let j = 0; j < 18; j++)
      box(
        rust,
        -32 - Math.random() * 7,
        floor + 0.018,
        z + Math.random() * 1.4 - 0.7,
        0.12,
        0.016,
        0.26,
        Math.random() * 3,
      );
    if (i !== 1) box(bulb, -26.3, 7.15, z, 0.23, 0.12, 1.9);
  }
  for (const z of [81, 95]) {
    box(bulb, -16.13, 5.32, z, 0.19, 0.18, 1.1);
    globe(-15.68, 5.18, z, 0xffb479, 8, 8);
  }
  // Reuse the same room lamp as the camera moves along the hallway.
  globe(-34, 6.24, 88, 0xffad6c, 5, 8);
  return (p, t) => {
    const room = motel.rooms.reduce((a, b) => (Math.abs(p.z - b) < Math.abs(p.z - a) ? b : a));
    // Each circuit drops out for a different duration before relighting.
    function power(id) {
      const phase = (t + id * 1.57) % (4.1 + id * 0.23);
      const dip = phase < 0.14 || (phase > 0.31 && phase < 0.86) || (phase > 1.04 && phase < 1.21);
      return dip ? 0.015 : 0.64 + 0.36 * Math.sin(t * 2.8 + id) * Math.sin(t * 4.3 + id);
    }
    const roomIndex = motel.rooms.indexOf(room);
    bulb.color.setRGB(1.2, 0.49, 0.18).multiplyScalar(power(0));
    red.color.setRGB(1.8, 0.04, 0.015).multiplyScalar(power(1));
    tv.color.setRGB(0.1, 0.26, 0.21).multiplyScalar(power(2));
    roomBulbs.forEach((m, i) =>
      m.color.set([0x95e0cc, 0xff5233, 0xffbc84][i]).multiplyScalar(power(i + 2) * 1.35),
    );
    const active = lights.at(-1).light;
    active.position.z = room;
    active.color.set([0x95e0cc, 0xff5233, 0xffbc84][roomIndex]);
    lights.forEach(
      ({ light, power: watts }, i) =>
        (light.intensity = watts * power(light === active ? roomIndex + 2 : i === 1 ? 1 : 0)),
    );
  };
}
