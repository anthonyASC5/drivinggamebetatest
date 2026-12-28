import * as T from 'three';
import { alleys, alleyHalf, garage, hotel, lot, roads } from '../world.js';
import { catalog, flashBeacons, loosePanel, wreckModel } from './Fleet.js';

// Abandoned traffic is dealt out afresh on every load: random kind, spot,
// angle, crash damage and fire, with a drivable lane always left open.
const kinds = [
  ['Taxi', 8],
  ['Police', 5],
  ['Fire Truck', 3],
  ['Ambulance', 3],
  ['Tahoe', 2],
  ['Audi', 3],
];
const civilian = ['#6b7278', '#2b3a55', '#5c1f22', '#c7c4ba', '#1d2023', '#40503f'];
const pick = (list) => list[Math.floor(Math.random() * list.length)];
// Rotated bodies are approximated by a row of small upright boxes.
export function footprint(nav, x, z, yaw, w, l, h) {
  const n = Math.max(1, Math.ceil((l * 2) / 1.5)),
    part = l / n,
    c = Math.abs(Math.cos(yaw)),
    s = Math.abs(Math.sin(yaw));
  return Array.from({ length: n }, (_, i) => {
    const d = (i + 0.5) * part * 2 - l;
    return nav.obstacle(
      x + Math.sin(yaw) * d,
      z + Math.cos(yaw) * d,
      2 * (w * c + part * s),
      2 * (w * s + part * c),
      h,
    );
  });
}
// Move the rendered body and its entire navigation footprint together.
export function movableFleet(nav) {
  const moving = new Set();
  function attach(root, parts, flame) {
    const body = { root, parts, flame, vx: 0, vz: 0 };
    for (const b of parts) b.bump = (vx, vz) => {
      body.vx = vx * 0.22;
      body.vz = vz * 0.22;
      moving.add(body);
    };
  }
  function step(dt) {
    for (const b of moving) {
      if (b.parts[0].disabled || Math.hypot(b.vx, b.vz) < 0.05) { moving.delete(b); continue; }
      const dx = b.vx * dt, dz = b.vz * dt;
      b.parts.forEach(p => p.disabled = true);
      const blocked = b.parts.some(p => [p.x0, p.x1].some(x => [p.z0,p.z1].some(z => nav.blocked(x+dx,z+dz,0))));
      b.parts.forEach(p => p.disabled = false);
      if (blocked) { moving.delete(b); continue; }
      for (const p of b.parts) nav.translate(p, dx, dz);
      b.root.position.x += dx; b.root.position.z += dz;
      if (b.flame) { b.flame.p.x += dx; b.flame.p.z += dz; }
      const damping = Math.exp(-3 * dt);
      b.vx *= damping; b.vz *= damping;
    }
  }
  return { attach, step };
}
export function traffic(scene, world, nav, car, fire, parked, fleet) {
  const wrecks = [],
    cache = new Map(),
    start = { x: car.pos.x, z: car.pos.z };
  function keepClear(x, z, pad) {
    const near = (a, b, r) => Math.hypot(x - a, z - b) < r + pad;
    return (
      (Math.abs(x) < 15 && z > -108 && z < -12) ||
      near(start.x, start.z, 11) ||
      (Math.abs(x - start.x) < 6 && z < start.z && z > start.z - 34) ||
      near(garage.front - 6, garage.z, 15) ||
      near(hotel.x + 14, hotel.z, 12) ||
      near(-12, 88, 11) ||
      // The way into the car lot, and the kerb where the ambulance waits.
      near(lot.x + 24, lot.z, 15) ||
      near(231, -18, 11) ||
      alleys.some((a) => Math.abs(x - a.x) < alleyHalf + 1 + pad * 0.6 && Math.abs(Math.abs(z - a.z) - 60) < 14) ||
      parked.some((p) => near(p.x, p.z, 5)) ||
      wrecks.some((w) => near(w.x, w.z, w.l + 3.5))
    );
  }
  function place(name, x, z, yaw, options = {}) {
    const spec = catalog[name];
    const burnt = options.burnt ?? Math.random() < 0.3,
      front = options.front ?? Math.random() > 0.55,
      rear = options.rear ?? Math.random() > 0.65,
      color = name === 'Audi' || name === 'Tahoe' ? pick(civilian) : undefined;
    const key = [name, burnt, front, rear, color].join();
    if (!cache.has(key)) cache.set(key, wreckModel(name, { color, burnt, front, rear, seed: cache.size + 1 }).root);
    const root = cache.get(key).clone();
    root.position.set(x, nav.floor(x, z) - (burnt ? 0.06 : 0), z);
    root.rotation.set(0, yaw, burnt ? (Math.random() - 0.5) * 0.05 : 0, 'YXZ');
    scene.add(root);
    const parts = footprint(nav, x, z, yaw, spec.w, spec.l, spec.h);
    let flame;
    const at = (side, along) =>
      new T.Vector3(x + side * Math.cos(yaw) + along * Math.sin(yaw), 0, z - side * Math.sin(yaw) + along * Math.cos(yaw));
    // Bumpers knocked loose come to rest a little way from the car.
    for (const [gone, part, end] of [
      [!front, 'FrontBumper', -1],
      [!rear, 'RearBumper', 1],
    ]) {
      const panel = gone && loosePanel(name, part, color);
      if (!panel) continue;
      panel.position.copy(at((Math.random() - 0.5) * 2.4, end * (spec.l + 0.5 + Math.random() * 1.3)));
      panel.position.y = nav.floor(panel.position.x, panel.position.z) + 0.16;
      panel.rotation.set(end * (1.1 + Math.random() * 0.5), Math.random() * 6.3, 0, 'YXZ');
      scene.add(panel);
      wrecks.push({ root: panel, x: panel.position.x, z: panel.position.z, l: 0 });
    }
    if (options.fire ?? (burnt || Math.random() < 0.28)) {
      const long = name === 'Fire Truck',
        hood = at((Math.random() - 0.5) * 0.4, long ? 0.6 : -spec.l * 0.62);
      hood.y = root.position.y + (long ? 1.9 : name === 'Tahoe' || name === 'Ambulance' ? 0.95 : 0.66);
      flame = fire.add(hood, long ? 1.75 : 1.05 + Math.random() * 0.35, long ? 0.95 : 0.55, long ? 1.5 : 0.6);
    }
    fleet.attach(root, parts, flame);
    wrecks.push({ root, x, z, l: spec.l, name, burnt });
  }
  // Authored emergency scenes come first, then the random pile-ups around them.
  for (const [x, z] of world.wreckSpots)
    place(Math.random() < 0.7 ? 'Police' : 'Ambulance', x, z, Math.random() < 0.5 ? 0 : Math.PI, { burnt: false });
  // The first thing you see on waking: a cab burning across the oncoming lane.
  place('Taxi', start.x - 6.3, start.z - 24, 0.5, { burnt: false, front: false, rear: true, fire: true });
  const bag = kinds.flatMap(([name, n]) => Array(n).fill(name));
  for (const name of bag) {
    const { l, w } = catalog[name];
    for (let i = 0; i < 90; i++) {
      const vertical = Math.random() < 0.5,
        side = Math.random() < 0.5 ? -1 : 1,
        long = l > 3;
      const lane = side * (long ? 7.1 : 5.4 + Math.random() * 2.5),
        along = (Math.random() - 0.5) * 556,
        r = pick(roads);
      const x = vertical ? r + lane : along,
        z = vertical ? along : r + lane;
      // Leave intersections open enough to turn through.
      const cross = Math.abs(along - Math.round(along / 120) * 120);
      if (cross < l + 11 || keepClear(x, z, l * 0.6)) continue;
      const skew = long ? (Math.random() - 0.5) * 0.16 : (Math.random() - 0.5) * (Math.random() < 0.3 ? 2 : 0.6);
      const yaw = (vertical ? 0 : Math.PI / 2) + (Math.random() < 0.5 ? Math.PI : 0) + skew;
      let clear = true;
      for (let d = -l; d <= l && clear; d += 0.8)
        for (const e of [-w, 0, w]) {
          const a = x + Math.sin(yaw) * d + Math.cos(yaw) * e,
            b = z + Math.cos(yaw) * d - Math.sin(yaw) * e;
          if (nav.blocked(a, b, 0.5)) clear = false;
        }
      if (!clear) continue;
      place(name, x, z, yaw);
      break;
    }
  }
  return {
    wrecks,
    update(t, camera) {
      flashBeacons(t);
      for (const w of wrecks) {
        const range = (w.root.position.x - camera.position.x) ** 2 + (w.root.position.z - camera.position.z) ** 2;
        w.root.visible = range < (w.l ? 125 * 125 : 60 * 60);
      }
    },
  };
}
