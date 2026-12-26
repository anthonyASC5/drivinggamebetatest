import { motelFloor } from '../Motel.js';
import * as T from 'three';
export function navigation(world, car) {
  const solids = world.boxes.filter((b) => !b.curb && !b.stairs && !b.roof),
    curbs = world.boxes.filter((b) => b.curb);
  function inside(x, z, r, b) {
    return x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r;
  }
  const floor = (x, z) => motelFloor(x, z) ?? (curbs.some((b) => inside(x, z, 0, b)) ? 0.14 : 0);
  function vehicle(x, z, r) {
    let a = car.state.yaw,
      c = Math.cos(a),
      s = Math.sin(a),
      u = x - car.pos.x,
      v = z - car.pos.z;
    return Math.abs(u * c - v * s) < 1 + r && Math.abs(v * c + u * s) < 2.28 + r;
  }
  // Bucket static obstacles so flood fill is independent of total city size.
  const tiles = new Map(),
    key = (x, z) => Math.floor(x / 10) + 100 * Math.floor(z / 10);
  for (const b of solids)
    for (let i = Math.floor((b.x0 - 1) / 10); i <= Math.floor((b.x1 + 1) / 10); i++)
      for (let j = Math.floor((b.z0 - 1) / 10); j <= Math.floor((b.z1 + 1) / 10); j++) {
        let id = i + j * 100;
        if (!tiles.has(id)) tiles.set(id, []);
        tiles.get(id).push(b);
      }
  const blocked = (x, z, r = 0.32) =>
    Math.max(Math.abs(x), Math.abs(z)) > 298 || tiles.get(key(x, z))?.some((b) => inside(x, z, r, b));
  function unstick(p) {
    if (!vehicle(p.x, p.z, 0.3)) return;
    const a = car.state.yaw,
      c = Math.cos(a),
      s = Math.sin(a),
      x = p.x - car.pos.x,
      z = p.z - car.pos.z;
    let side = x * c - z * s,
      along = x * s + z * c;
    if (1.31 - Math.abs(side) < 2.6 - Math.abs(along)) side = side < 0 ? -1.32 : 1.32;
    else along = along < 0 ? -2.61 : 2.61;
    const dx = car.pos.x + side * c + along * s,
      dz = car.pos.z - side * s + along * c;
    if (!blocked(dx, dz)) {
      p.x = dx;
      p.z = dz;
    }
  }
  function move(p, x, z) {
    if (!blocked(p.x + x, p.z) && !vehicle(p.x + x, p.z, 0.31)) p.x += x;
    if (!blocked(p.x, p.z + z) && !vehicle(p.x, p.z + z, 0.31)) p.z += z;
  }
  const bounds = new Map(
    solids.map((b) => [
      b,
      new T.Box3(new T.Vector3(b.x0, b.base || 0, b.z0), new T.Vector3(b.x1, b.h || 80, b.z1)),
    ]),
  );
  const roofs = [
    ...world.boxes
      .filter((b) => b.roof)
      .map((b) => new T.Box3(new T.Vector3(b.x0, b.base, b.z0), new T.Vector3(b.x1, b.h, b.z1))),
    new T.Box3(new T.Vector3(-12.5, 5.8, -97.5), new T.Vector3(12.5, 7.3, -22.5)),
    new T.Box3(new T.Vector3(19, 6.2, 47.5), new T.Vector3(44, 7.1, 72.5)),
  ];
  const temp = new T.Vector3();
  function distance(ray, max) {
    // Walk the existing 10 m obstacle grid from near to far, stopping at
    // the first occupied intersection. This also covers vertical aim rays.
    const { origin, direction } = ray;
    let x = Math.floor(origin.x / 10),
      z = Math.floor(origin.z / 10);
    const sx = Math.sign(direction.x),
      sz = Math.sign(direction.z);
    const dx = 10 / Math.abs(direction.x),
      dz = 10 / Math.abs(direction.z);
    let tx = sx ? ((x + (sx > 0)) * 10 - origin.x) / direction.x : Infinity;
    let tz = sz ? ((z + (sz > 0)) * 10 - origin.z) / direction.z : Infinity;
    for (;;) {
      const cell = tiles.get(x + 100 * z);
      if (cell)
        for (const b of cell)
          if (ray.intersectBox(bounds.get(b), temp)) max = Math.min(max, temp.distanceTo(origin));
      if (Math.min(tx, tz) >= max) break;
      if (tx < tz) {
        x += sx;
        tx += dx;
      } else {
        z += sz;
        tz += dz;
      }
    }
    for (const box of roofs) if (ray.intersectBox(box, temp)) max = Math.min(max, temp.distanceTo(origin));
    if (ray.direction.y < 0) max = Math.min(max, -ray.origin.y / ray.direction.y);
    return max;
  }
  // Local flood field around the target, refreshed at 2 Hz.
  const N = 85,
    L = N * N,
    field = new Int16Array(L),
    queue = new Int32Array(L);
  let ox, oz;
  function flood(p) {
    ox = Math.round(p.x) - 42;
    oz = Math.round(p.z) - 42;
    field.fill(-1);
    let end = 1;
    queue[0] = 3612;
    field[3612] = 0;
    for (let k = 0; k < end; k++) {
      const a = queue[k];
      for (const b of [a + 1, a - 1, a + N, a - N]) {
        if (b < 0 || b >= L || field[b] !== -1 || Math.abs((a % N) - (b % N)) > 1) continue;
        const x = ox + (b % N),
          z = oz + Math.floor(b / N);
        if (blocked(x, z, 0.49) || (vehicle(x, z, 0.36) && !vehicle(p.x, p.z, 0))) {
          field[b] = -2;
          continue;
        }
        field[b] = field[a] + 1;
        queue[end++] = b;
      }
    }
  }
  function steer(p, d) {
    const x = Math.round(p.x) - ox,
      z = Math.round(p.z) - oz;
    if (x < 1 || x >= N - 1 || z < 1 || z >= N - 1) return;
    const a = x + N * z;
    let best = a;
    for (const b of [a + 1, a - 1, a + N, a - N, a + N + 1, a - N + 1, a + N - 1, a - N - 1])
      if (field[b] >= 0 && (field[best] < 0 || field[b] < field[best])) best = b;
    if (best !== a) d.set(ox + (best % N) - p.x, 0, oz + Math.floor(best / N) - p.z).normalize();
  }
  return { floor, unstick, move, vehicle, blocked, distance, flood, steer };
}
