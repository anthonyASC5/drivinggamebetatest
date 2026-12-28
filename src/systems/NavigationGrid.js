import { motelFloor } from '../Motel.js';
import * as T from 'three';
export function navigation(world, car) {
  const solids = world.boxes.filter((b) => !b.curb && !b.stairs && !b.roof),
    curbs = world.boxes.filter((b) => b.curb);
  function inside(x, z, r, b) {
    return x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r;
  }
  const floor = (x, z) =>
    api.storey?.(x, z) ?? motelFloor(x, z) ?? (curbs.some((b) => inside(x, z, 0, b)) ? 0.14 : 0);
  function vehicle(x, z, r) {
    let a = car.state.yaw,
      c = Math.cos(a),
      s = Math.sin(a),
      u = x - car.pos.x,
      v = z - car.pos.z;
    return Math.abs(u * c - v * s) < car.dims.w + 0.04 + r && Math.abs(v * c + u * s) < car.dims.l + 0.08 + r;
  }
  // Bucket static obstacles so flood fill is independent of total city size.
  const tiles = new Map(),
    key = (x, z) => Math.floor(x / 10) + 1000 * Math.floor(z / 10);
  function index(b, remove = false) {
    for (let i = Math.floor((b.x0 - 1) / 10); i <= Math.floor((b.x1 + 1) / 10); i++)
      for (let j = Math.floor((b.z0 - 1) / 10); j <= Math.floor((b.z1 + 1) / 10); j++) {
        let id = i + j * 1000;
        if (!tiles.has(id)) tiles.set(id, []);
        const bucket = tiles.get(id);
        if (remove) bucket.splice(bucket.indexOf(b), 1);
        else bucket.push(b);
      }
  }
  // forEach also hands over a counter, which must not reach the `remove` flag.
  solids.forEach((b) => index(b));
  // The city ends at the barriers. Hidden interiors are laid out far beyond them.
  const blocked = (x, z, r = 0.32) =>
    (x < 500 && Math.max(Math.abs(x), Math.abs(z)) > 298) ||
    tiles.get(key(x, z))?.some((b) => !b.disabled && inside(x, z, r, b));
  function unstick(p) {
    if (!vehicle(p.x, p.z, 0.3)) return;
    const a = car.state.yaw,
      c = Math.cos(a),
      s = Math.sin(a),
      x = p.x - car.pos.x,
      z = p.z - car.pos.z;
    let side = x * c - z * s,
      along = x * s + z * c;
    const w = car.dims.w + 0.35,
      l = car.dims.l + 0.4;
    if (w - Math.abs(side) < l - Math.abs(along)) side = side < 0 ? -w - 0.01 : w + 0.01;
    else along = along < 0 ? -l - 0.01 : l + 0.01;
    const dx = car.pos.x + side * c + along * s,
      dz = car.pos.z - side * s + along * c;
    if (!blocked(dx, dz)) {
      p.x = dx;
      p.z = dz;
    }
  }
  // Short steps only, so no stride or shove can clear a thin wall in one go.
  // `r` is the room a body wants; one already closer than that keeps what it has.
  function move(p, x, z, r = 0.32) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x), Math.abs(z)) / 0.09));
    if (r > 0.32 && blocked(p.x, p.z, r)) r = 0.32;
    if (r > 0.12 && blocked(p.x, p.z, r)) r = 0.12;
    x /= n;
    z /= n;
    for (let i = 0; i < n; i++) {
      if (!blocked(p.x + x, p.z, r) && !vehicle(p.x + x, p.z, 0.31)) p.x += x;
      if (!blocked(p.x, p.z + z, r) && !vehicle(p.x, p.z + z, 0.31)) p.z += z;
    }
  }
  // Is there a full-height wall or a shut door between two points? Furniture
  // that you could reach over does not count.
  function walled(a, b) {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.04);
    for (let i = 1; i < n; i++) {
      const x = a.x + ((b.x - a.x) * i) / n, z = a.z + ((b.z - a.z) * i) / n;
      if (tiles.get(key(x, z))?.some((o) => !o.disabled && !o.top && inside(x, z, 0, o))) return true;
    }
    return false;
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
    new T.Box3(new T.Vector3(19, 6.2, -192.5), new T.Vector3(44, 7.1, -167.5)),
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
      const cell = tiles.get(x + 1000 * z);
      if (cell)
        for (const b of cell)
          if (!b.disabled && ray.intersectBox(bounds.get(b), temp))
            max = Math.min(max, temp.distanceTo(origin));
      if (Math.min(tx, tz) >= max) break;
      if (tx < tz) {
        x += sx;
        tx += dx;
      } else {
        z += sz;
        tz += dz;
      }
    }
    if (!api.deck) for (const box of roofs) if (ray.intersectBox(box, temp)) max = Math.min(max, temp.distanceTo(origin));
    // Outdoors rays end at the street; indoors at the floor and ceiling.
    const { deck } = api;
    if (deck) max = Math.min(max, ((direction.y < 0 ? deck.lo : deck.hi) - origin.y) / (direction.y || 1e-6));
    else if (direction.y < 0) max = Math.min(max, -origin.y / direction.y);
    return max;
  }
  // Local flood field around the target, refreshed at 2 Hz.
  const N = 85,
    L = N * N,
    field = new Int16Array(L),
    queue = new Int32Array(L);
  // Doorways need a finer grid than streets do.
  let ox, oz, cell = 1, girth = 0.49;
  function flood(p) {
    cell = api.deck ? 0.4 : 1;
    girth = api.deck ? 0.27 : 0.49;
    ox = Math.round(p.x / cell) - 42;
    oz = Math.round(p.z / cell) - 42;
    field.fill(-1);
    let end = 1;
    queue[0] = 3612;
    field[3612] = 0;
    for (let k = 0; k < end; k++) {
      const a = queue[k];
      for (const b of [a + 1, a - 1, a + N, a - N]) {
        if (b < 0 || b >= L || field[b] !== -1 || Math.abs((a % N) - (b % N)) > 1) continue;
        const x = (ox + (b % N)) * cell,
          z = (oz + Math.floor(b / N)) * cell;
        if (blocked(x, z, girth) || (vehicle(x, z, 0.36) && !vehicle(p.x, p.z, 0))) {
          field[b] = -2;
          continue;
        }
        field[b] = field[a] + 1;
        queue[end++] = b;
      }
    }
  }
  function steer(p, d) {
    const x = Math.round(p.x / cell) - ox,
      z = Math.round(p.z / cell) - oz;
    if (x < 1 || x >= N - 1 || z < 1 || z >= N - 1) return true;
    const a = x + N * z;
    let best = a;
    for (const b of [a + 1, a - 1, a + N, a - N, a + N + 1, a - N + 1, a + N - 1, a - N - 1])
      if (field[b] >= 0 && (field[best] < 0 || field[b] < field[best])) best = b;
    if (best !== a) d.set((ox + (best % N)) * cell - p.x, 0, (oz + Math.floor(best / N)) * cell - p.z).normalize();
    // False when a shut door or a wall leaves no way through at all.
    return field[best] >= 0;
  }
  // Register district fixtures in the same grid used for movement and shot occlusion.
  function obstacle(x, z, w, d, h) {
    const b = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h, prop: true };
    index(b);
    bounds.set(b, new T.Box3(new T.Vector3(b.x0, 0, b.z0), new T.Vector3(b.x1, h, b.z1)));
    if (x < 500) car.addObstacle(b);
    return b;
  }
  function translate(b, dx, dz) {
    index(b, true);
    b.x0 += dx; b.x1 += dx; b.z0 += dz; b.z1 += dz;
    const box = bounds.get(b);
    box.min.x += dx; box.max.x += dx; box.min.z += dz; box.max.z += dz;
    index(b);
  }
  function resize(b, low, high) {
    const box = bounds.get(b);
    box.min.y = low;
    box.max.y = high;
  }
  // Buildings with several storeys install their own height lookup as api.storey.
  const api = { obstacle, translate, resize, floor, unstick, move, walled, vehicle, blocked, distance, flood, steer, storey: null, deck: null };
  return api;
}
