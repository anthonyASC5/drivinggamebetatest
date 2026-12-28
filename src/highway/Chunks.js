import * as T from 'three';
import { CHUNK, EDGE, ENTRY, GORE, JOINED, LANE, OPPOSITE, SHOULDER, STEP, biomes, entryAt, ramp, random } from './Track.js';
import { POSTS, LAMP_D } from './Shaders.js';

// One chunk is 300 m of road and everything beside it. `build` is a generator:
// it yields between pieces, so new road is laid a couple of milliseconds at a
// time and no frame ever pays for a whole chunk.
const N = CHUNK / STEP, { clamp, lerp, smoothstep } = T.MathUtils, WRAP = 3000;
const up = new T.Vector3(0, 1, 0);
export function builder(lib) {
  const { mats, geos } = lib, free = new Map();
  let made = 0;
  // Instanced batches are borrowed from a pool and handed back with the chunk.
  function borrow(geo, mat, count) {
    const key = geo.uuid + mat.uuid, size = 2 ** Math.ceil(Math.log2(Math.max(8, count)));
    const shelf = free.get(key) ?? free.set(key, []).get(key), at = shelf.findIndex((m) => m.userData.size >= count && m.userData.size <= size * 4);
    if (at >= 0) return shelf.splice(at, 1)[0];
    const mesh = new T.InstancedMesh(geo, mat, size);
    mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(size * 3).fill(1), 3);
    Object.assign(mesh.userData, { size, key });
    made++;
    return mesh;
  }
  function* build(plan) {
    const group = new T.Group(), detail = new T.Group(), rand = random(plan.seed), S = plan.samples, anchor = { x: S[0].x, z: S[0].z }, home = biomes[plan.biome];
    group.add(detail);
    const strips = new Map(), batches = new Map(), lamps = [], smoke = [], o = new T.Object3D(), tint = new T.Color(), v = new T.Vector3(), w = new T.Vector3();
    const base = plan.s0 % WRAP, tunnel = plan.biome === 'tunnel', sea = !!home.sea, elevated = plan.biome === 'elevated';
    // Which side the water lies on is settled per district, not per chunk.
    const shore = plan.biome === 'waterfront' ? 1 : 0;
    const right = (p) => p.lanes * LANE + p.aux * LANE + SHOULDER, left = OPPOSITE.far;
    // A point n samples along, d right of the line and y above the surface.
    const sample = (n) => {
      n = clamp(n, 0, N);
      const i = Math.min(N - 1, Math.floor(n)), t = n - i, a = S[i], b = S[i + 1], out = {};
      for (const k of ['x', 'y', 'z', 'h', 'bank', 'drop', 'lanes', 'aux', 'works', 'k']) out[k] = a[k] + (b[k] - a[k]) * t;
      return out;
    };
    const point = (n, d, y, out = new T.Vector3()) => {
      const p = sample(n);
      return out.set(p.x - anchor.x + Math.cos(p.h) * d, p.y + p.bank * d + y, p.z - anchor.z - Math.sin(p.h) * d);
    };
    function strip(mat, profile, { from = 0, to = N, lane = null, step = 1, layer = 1, near = false } = {}) {
      const key = mat.uuid + layer + near;
      if (!strips.has(key)) strips.set(key, { mat, layer, near, p: [], n: [], uv: [], lane: [], deck: [], idx: [] });
      const g = strips.get(key), rows = [];
      for (let n = from; ; n = Math.min(to, n + step)) {
        rows.push([n, S[n], profile(S[n], n)]);
        if (n >= to) break;
      }
      const count = rows[0][2].length;
      for (let j = 0; j + 1 < count; j++) {
        const start = g.p.length / 3;
        for (const [n, a, line] of rows) {
          let run = 0;
          for (let q = 0; q < j; q++) run += Math.hypot(line[q + 1][0] - line[q][0], line[q + 1][1] - line[q][1]);
          const [d0, y0] = line[j], [d1, y1] = line[j + 1], dd = d1 - d0, dy = y1 - y0 + a.bank * dd, l = Math.hypot(dd, dy) || 1, c = Math.cos(a.h), s = Math.sin(a.h);
          for (const [d, y, e] of [[d0, y0, 0], [d1, y1, l]]) {
            g.p.push(a.x - anchor.x + c * d, a.y + a.bank * d + y, a.z - anchor.z - s * d);
            g.n.push((-dy / l) * c, dd / l, (dy / l) * s);
            g.uv.push(base + n * STEP, run + e);
            if (lane) {
              const q = lane(a, d, n);
              g.lane.push(q[0], q[1], q[2], q[3]);
              g.deck.push(q[4], q[5]);
            }
          }
        }
        for (let r = 0; r + 1 < rows.length; r++) {
          const a = start + r * 2;
          g.idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
        }
      }
    }
    function put(geo, mat, matrix, color, { layer = 1, near = false } = {}) {
      const key = geo + '|' + mat + layer + near;
      if (!batches.has(key)) batches.set(key, { geo: geos[geo], mat: mats[mat], layer, near, list: [] });
      batches.get(key).list.push(matrix.clone(), color ?? 0xffffff);
    }
    // A block standing on the road frame at n: d across, y up, turned with the road.
    function stand(geo, mat, n, d, y, sx = 1, sy = 1, sz = 1, { color, turn = 0, tilt = 0, roll = 0, flat = false, ...where } = {}) {
      point(n, d, y, o.position);
      o.rotation.set(tilt, sample(n).h + turn, roll, 'YXZ');
      o.scale.set(sx, sy, sz);
      o.updateMatrix();
      put(geo, mat, o.matrix, color, where);
    }
    // A bar between two points.
    function beam(mat, a, b, sx, sy, options = {}) {
      v.copy(b).sub(a);
      o.position.lerpVectors(a, b, 0.5);
      o.scale.set(sx, sy, v.length());
      o.up.copy(Math.abs(v.y) > v.length() * 0.98 ? w.set(1, 0, 0) : up);
      o.lookAt(v.add(o.position));
      o.updateMatrix();
      put(options.geo ?? 'cube', mat, o.matrix, options.color, options);
    }
    function place(b, n, d, y, turn = 0) {
      point(n, d, 0, o.position);
      const p = sample(n);
      o.position.y = p.y + y;
      o.rotation.set(0, p.h + turn, 0);
      o.scale.setScalar(1);
      o.updateMatrix();
      const at = o.matrix.clone(), m = new T.Matrix4(), dim = 0.8 + rand() * 0.4, warm = tint.setHSL(0.08, 0.14 * rand(), 0.9).clone();
      for (const e of b.glass) put('shape', 'glass', m.multiplyMatrices(at, e.m), e.c);
      for (const e of b.solid) put(e.cube ? 'cube' : 'shape', 'solid', m.multiplyMatrices(at, e.m), e.c.clone().multiply(warm).multiplyScalar(dim * 1.7));
      return { at, warm, dim };
    }
    function dress(b, { at, warm, dim }) {
      const m = new T.Matrix4();
      for (const e of b.trim) put('cube', 'solid', m.multiplyMatrices(at, e.m), e.c.clone().multiply(warm).multiplyScalar(dim * 1.7), { near: true });
    }
    const pick = (list) => list[Math.floor(rand() * list.length)];
    // The start: the workshop's front door, a service road and the ramp.
    function approach() {
      const s0 = plan.s0 - ENTRY, at = (n) => entryAt(s0 + n * STEP), to = plan.i === 1 ? N : (JOINED - CHUNK) / STEP;
      const mid = (p, n) => p.lanes * LANE + LANE / 2 + (at(n)?.off ?? 0) + 0.6, fall = (p) => Math.max(p.drop, 0.35), y = (p, n) => -(at(n)?.low ?? 0) * (fall(p) - 0.08);
      const inner = plan.i === 1 ? Math.floor(GORE / STEP) : 0, road = (n) => mid(sample(n), n), high = (n) => y(sample(n), n);
      strip(mats.road, (p, n) => [[mid(p, n) - 3.85, y(p, n) - 0.02], [mid(p, n) + 3.85, y(p, n) - 0.02]], { to, lane: (p, d, n) => [d - mid(p, n), base + n * STEP, 0, 0, 0, 2] });
      // Walls stand on the embankment, which runs down to the street.
      strip(mats.barrier, (p, n) => [[mid(p, n) + 3.85, y(p, n)], [mid(p, n) + 4, y(p, n) + 0.34], [mid(p, n) + 4.1, y(p, n) + 0.92], [mid(p, n) + 4.36, y(p, n) + 0.92], [mid(p, n) + 4.4, -fall(p) - 0.4]], { from: plan.i === 1 ? 5 : 0, to, layer: 0 });
      if (inner) {
        strip(mats.barrier, (p, n) => [[mid(p, n) - 4.4, -fall(p) - 0.4], [mid(p, n) - 4.36, y(p, n) + 0.92], [mid(p, n) - 4.1, y(p, n) + 0.92], [mid(p, n) - 4, y(p, n) + 0.34], [mid(p, n) - 3.85, y(p, n)]], { from: 5, to: inner, layer: 0 });
        stand('barrel', 'plastic', inner + 0.15, road(inner) - 4.1, 0, 1.4, 1, 1.4, { color: 0xe8c020 });
      }
      for (let m = 34; m < JOINED - 20; m += 26) {
        const n = (m - s0) / STEP;
        if (n < 0 || n >= N) continue;
        const d = road(n) + 4.7, h = high(n);
        stand('pole', 'steel', n, d, h + 3.4, 0.15, 7.6, 0.15, { color: 0x4a5057 });
        stand('cube', 'steel', n, d - 0.8, h + 7.15, 1.7, 0.09, 0.12, { color: 0x4a5057 });
        stand('cube', 'lamp', n, d - 1.5, h + 7.08, 0.8, 0.07, 0.3, { layer: 0 });
        lamps.push({ p: point(n, d - 1.6, h + 6.9), s: plan.s0 + n * STEP, side: 1 });
      }
      if (plan.i !== 1) return;
      // Signs: which way, then what to do at the top.
      for (const [m, geo, w, up_, tall] of [[74, 'toRamp', 6.6, 6.3, 3.4], [236, 'mergeLeft', 3.8, 4.2, 1.1]]) {
        const n = m / STEP, d = road(n) + 5.4 + (geo === 'toRamp' ? 0 : 1.2), h = high(n);
        for (const e of [-w * 0.3, w * 0.3]) stand('pole', 'galvanised', n, d + e, h + up_ / 2 - 1, 0.16, up_ + 2, 0.16);
        stand('cube', 'steel', n, d, h + up_, w, tall, 0.1, { color: 0x3a4046 });
        stand(geo, 'local', n - 0.014, d, h + up_);
      }
      // The workshop: the bay you have just left, with its door still open.
      const m = (a) => a / STEP, d = road(3), h = high(2), face = 27, deep = 26, wide = 19, tall = 7.4, mide = m(face - deep / 2);
      for (const e of [-1, 1]) {
        stand('cube', 'solid', mide, d + e * wide / 2, h + tall / 2, 0.5, tall, deep, { color: 0xb9b3a8 });
        stand('cube', 'solid', m(face), d + e * (wide / 4 + 2.3), h + tall / 2, wide / 2 - 4.6, tall, 0.6, { color: 0xb9b3a8 });
        stand('cube', 'steel', m(face) + 0.03, d + e * 4.72, h + 2.7, 0.3, 5.4, 0.86, { color: 0x1d2024 });
        for (let k = 0; k < 3; k++) stand('cube', 'red', mide + m(k * 7 - 9), d + e * (wide / 2 - 0.75), h + 0.62, 1, 1.24, 2.2, { color: 0xffffff }), stand('cube', 'steel', mide + m(k * 7 - 9), d + e * (wide / 2 - 0.75), h + 0.62, 1.04, 1.26, 2.24, { color: 0x7a1c18 });
        for (let k = 0; k < 4; k++) stand('cube', 'white', mide + m(k * 6 - 9), d + e * 3.6, h + tall - 0.42, 0.18, 0.07, 4.4, { layer: 0 });
        for (let k = 0; k < 4; k++) stand('cube', 'galvanised', mide + m(k * 6 - 9), d + e * (wide / 2 - 0.3), h + tall / 2, 0.3, tall, 0.4);
        stand('cube', 'white', m(face) + 0.09, d + e * 6.6, h + 5.2, 0.5, 0.22, 0.3);
        lamps.push({ p: point(mide, d + e * 3.2, h + 6.2), s: plan.s0 + 14, side: e });
      }
      stand('cube', 'solid', m(1), d, h + tall / 2, wide, tall, 0.5, { color: 0xa49e94 });
      stand('cube', 'solid', m(face), d, h + 6.4, 9.6, 2, 0.6, { color: 0xb9b3a8 });
      stand('cube', 'deck', mide, d, h + tall + 0.2, wide + 1, 0.5, deep + 1.4);
      stand('cube', 'steel', m(face) + 0.02, d, h + 5.5, 9.2, 0.5, 0.9, { color: 0x24282d });
      stand('workshop', 'local', m(face) + 0.075, d, h + 6.75, 1, 1, 1, { turn: Math.PI });
      for (let k = 0; k < 9; k++) stand('cube', 'galvanised', m(face) + 0.04, d, h + 5.24 - k * 0.012, 8.9, 0.05, 0.05 + k * 0.05, { near: true });
      stand('cube', 'paved', mide, d, h - 0.13, wide, 0.2, deep);
      for (const e of [-1, 1]) stand('drum', 'boxes', m(face - 4), d + e * 6.8, h + 0.5, 0.62, 0.95, 0.62, { color: 0x24476b });
      for (const e of [-3.4, 3.4]) for (let k = 0; k < 4; k++) stand('barrel', 'plastic', m(face) + 0.35 + k * 0.2, d + e * 1.35, h, 0.8, 0.8, 0.8, { color: 0xe0621a, near: true });
    }

    // --- The road itself -----------------------------------------------------------
    const cover = (n) => (tunnel ? (plan.first ? smoothstep(n, 2, 4) : 1) * (plan.last ? 1 - smoothstep(n, N - 4, N - 2) : 1) : 0);
    strip(mats.road, (p) => [[-EDGE, 0], [right(p), 0]], { lane: (p, d, n) => [d, base + n * STEP, p.lanes * LANE, p.aux * LANE, cover(n), 0] });
    strip(mats.road, () => [[OPPOSITE.far, 0], [OPPOSITE.near + EDGE, 0]], { lane: (p, d, n) => [OPPOSITE.near - d, base + n * STEP, OPPOSITE.lanes * LANE, 0, cover(n), 1] });
    yield;
    // Median and edge barriers: a New Jersey section, thicker at the foot.
    const concrete = tunnel ? mats.vault : mats.barrier;
    strip(concrete, () => [[-1.84, 0.98], [-1.78, 0.34], [-1.66, 0.09], [-1.6, 0]], { layer: 0 });
    strip(concrete, () => [[-2.3, 0], [-2.24, 0.09], [-2.12, 0.34], [-2.06, 0.98], [-1.84, 0.98]], { layer: 0 });
    const entry = plan.feature === 'entry';
    const gate = plan.feature === 'exit' ? [0.6, 0.74] : plan.feature === 'merge' ? [0.12, 0.3] : entry ? (plan.i === 1 ? [GORE / CHUNK, 1] : [0, (JOINED - CHUNK) / CHUNK]) : null;
    const parapet = sea || elevated;
    const jersey = (p) => [[right(p), 0], [right(p) + 0.06, 0.09], [right(p) + 0.18, 0.34], [right(p) + 0.24, parapet ? 0.8 : 0.92], [right(p) + 0.5, parapet ? 0.8 : 0.92], [right(p) + 0.51, -0.5]];
    const spans = gate ? [[0, Math.floor(gate[0] * N)], [Math.ceil(gate[1] * N), N]] : [[0, N]];
    if (!tunnel) for (const [from, to] of spans) if (to > from) strip(concrete, jersey, { from, to, layer: 0 });
    if (!tunnel) strip(concrete, () => [[left - 0.51, -0.5], [left - 0.5, 0.92], [left - 0.24, 0.92], [left - 0.18, 0.34], [left - 0.06, 0.09], [left, 0]]);
    // Steel rail and posts on top wherever there is a long way to fall.
    if (parapet) {
      strip(mats.galvanised, (p) => [[right(p) + 0.29, 1.08], [right(p) + 0.29, 1.17], [right(p) + 0.41, 1.17], [right(p) + 0.41, 1.08]], { near: false });
      for (let n = 0.25; n < N; n += 0.5) stand('cube', 'galvanised', n, right(sample(n)) + 0.36, 0.94, 0.09, 0.3, 0.06, { near: true });
    }
    // Reflectors on the barrier, a pair every twenty-five metres.
    for (let n = 2.5; n < N; n += 5) {
      stand('cube', 'amber', n, -1.72, 0.72, 0.03, 0.09, 0.09, { near: true, roll: 0.1 });
      if (!tunnel) stand('cube', 'white', n, right(sample(n)) + 0.17, 0.62, 0.03, 0.08, 0.08, { near: true });
    }
    // Deck edge and girders, seen on every bend of a raised road.
    if (!tunnel && S.some((p) => p.drop > 2.2)) {
      strip(mats.deck, (p) => [[right(p) + 0.51, -0.5], [right(p) + 0.5, -1], [right(p) - 1.2, -1.15], [right(p) - 1.25, -2.3], [right(p) - 1.7, -2.3]]);
      strip(mats.deck, () => [[left + 1.7, -2.3], [left + 1.25, -2.3], [left + 1.2, -1.15], [left - 0.5, -1], [left - 0.51, -0.5]]);
    }
    yield;

    // --- Ground --------------------------------------------------------------------
    const ground = plan.biome === 'suburban' || plan.biome === 'airport' ? mats.grass : plan.biome === 'industrial' ? mats.paved : mats.street;
    const piers = S.some((p) => p.drop > 8.5) && !sea;
    if (!sea) {
      const low = (p) => -Math.max(p.drop, 0.35);
      if (tunnel || S.some((p) => p.drop < -0.6)) {
        // A cutting: retaining walls on both sides up to street level.
        const open = (from, to) => {
          strip(mats.wall, (p) => [[right(p) + 0.5, 0.92], [right(p) + 0.9, Math.max(0.93, -p.drop + 0.9)], [right(p) + 1.5, Math.max(0.93, -p.drop + 0.9)], [right(p) + 1.5, -p.drop]], { from, to });
          strip(mats.wall, (p) => [[left - 1.5, -p.drop], [left - 1.5, Math.max(0.93, -p.drop + 0.9)], [left - 0.9, Math.max(0.93, -p.drop + 0.9)], [left - 0.5, 0.92]], { from, to });
        };
        if (!tunnel) open(0, N);
      }
      const cut = (p) => (p.drop < -0.35 ? -p.drop : low(p));
      if (shore) {
        // Quay wall, a strip of rocks, then open water on the driver's side.
        strip(mats.wall, (p) => [[right(p) + 0.51, -0.4], [right(p) + 0.7, -1.6], [right(p) + 5.5, -1.7], [right(p) + 5.8, -p.y - 1]]);
      } else if (tunnel) {
        // Streets run over the bore, and stop at its mouths.
        strip(ground, (p) => [[left - 1.5, -p.drop], [right(p) + 1.5, -p.drop]], { from: plan.first ? 3 : 0, to: plan.last ? N - 3 : N });
        strip(ground, (p) => [[right(p) + 1.5, -p.drop], [right(p) + 90, -p.drop], [800, -p.drop]], { step: 2 });
      }
      else if (piers) strip(ground, (p) => [[left - 20, -p.drop - 0.02], [right(p) + 20, -p.drop - 0.02], [right(p) + 120, -p.drop], [800, -p.drop]], { step: 2 });
      else {
        strip(S.some((p) => p.drop > 2.2) ? mats.wall : ground, (p) => [[right(p) + 0.5, -0.25], [right(p) + (p.drop > 2.2 ? 0.7 : 4), p.drop < -0.35 ? -0.25 : low(p)]]);
        strip(ground, (p) => [[right(p) + (p.drop > 2.2 ? 0.7 : p.drop < -0.35 ? 1.5 : 4), cut(p)], [right(p) + 90, cut(p) + (plan.biome === 'suburban' ? 1.4 * Math.sin(p.s * 0.021) : 0)], [800, cut(p)]], { step: 2 });
      }
      if (!tunnel) {
        if (!piers) strip(S.some((p) => p.drop > 2.2) ? mats.wall : ground, (p) => [[left - (p.drop > 2.2 ? 0.7 : 4), p.drop < -0.35 ? -0.25 : low(p)], [left - 0.5, -0.25]]);
        strip(ground, (p) => [[-800, cut(p)], [left - 90, cut(p)], [left - (piers ? 18 : p.drop > 2.2 ? 0.7 : p.drop < -0.35 ? 1.5 : 4), cut(p)]], { step: 2 });
      } else strip(ground, (p) => [[-800, -p.drop], [left - 1.5, -p.drop]], { step: 2 });
      // Where land meets a bridge it ends in a sea wall.
      for (const [edge, n] of [[plan.first && biomes[plan.before].sea, 0], [plan.last && biomes[plan.after].sea, N]]) if (edge) {
        const p = S[n], top = p.y - Math.max(p.drop, 0.4);
        for (const side of shore ? [-1] : [-1, 1]) stand('cube', 'deck', n, side < 0 ? (left - 800) / 2 : (right(p) + 800) / 2, top / 2 - p.y - 0.05, side < 0 ? 800 + left : 800 - right(p), top + 2, 1.2);
        stand('cube', 'deck', n, (left + right(p)) / 2, top / 2 - p.y - 0.3, right(p) - left + 3, top + 1, 1.4);
      }
    }
    yield;

    // --- Lamps ---------------------------------------------------------------------
    if (!tunnel && plan.biome !== 'suspension') for (let m = POSTS / 2; m < CHUNK; m += POSTS) {
      const n = m / STEP;
      stand('post', 'steel', n, LAMP_D, 0.95, 1, 1, 1, { color: 0x596068 });
      stand('heads', 'lamp', n, LAMP_D, 0.95, 1, 1, 1, { layer: 0 });
      for (const side of [-1, 1]) lamps.push({ p: point(n, LAMP_D + side * 3.1, 11.7), s: plan.s0 + m, side });
    }
    // Gantries with signs over the lanes.
    const gantry = (n, count) => {
      const p = sample(n), a = -1.95, b = right(p) + 0.9, mid = (a + b) / 2;
      for (const d of [a, b]) stand('pole', 'galvanised', n, d, 3.9, 0.34, 8.4, 0.34);
      for (const [y, z] of [[7.3, -0.35], [7.3, 0.35], [8.2, -0.35], [8.2, 0.35]]) stand('cube', 'galvanised', n + z / STEP, mid, y, b - a, 0.09, 0.09);
      for (let k = 0; k <= (b - a) / 1.1; k++) {
        const d = a + k * 1.1;
        for (const z of [-0.35, 0.35]) stand('cube', 'galvanised', n + z / STEP, d, 7.75, 0.05, 1.2, 0.05, { roll: k % 2 ? 0.72 : -0.72, near: true });
      }
      const seats = Math.max(1, Math.min(count, Math.floor((b - a) / 8.2)));
      for (let k = 0; k < seats; k++) {
        const d = lerp(a, b, (k + 0.5) / seats);
        stand('cube', 'steel', n, d, 7.75, 7.7, 2, 0.08, { color: 0x3a4046 });
        stand('sign' + Math.floor(rand() * lib.signs), 'sign', n - 0.012, d, 7.75);
        for (const e of [-2, 2]) stand('cube', 'white', n - 0.12, d + e, 6.62, 0.7, 0.06, 0.2, { near: true });
      }
    };
    if (!sea && !tunnel && (plan.feature === 'exit' || rand() < 0.34)) gantry(plan.feature === 'exit' ? 8 : 16 + rand() * 20, 3);
    yield;

    // --- Ramps, works and crossings ------------------------------------------------
    if (entry) approach();
    else if (gate) {
      const low = (p) => (biomes[plan.biome].drop > 0 ? -Math.min(p.drop, 14) : 0), mid = (p, n) => p.lanes * LANE + LANE * 0.5 + (ramp(plan, n / N)?.off ?? 0), drop = (p, n) => (ramp(plan, n / N)?.low ?? 0) * low(p);
      const from = plan.feature === 'exit' ? Math.ceil(0.56 * N) : 0, to = plan.feature === 'exit' ? N : Math.floor(0.33 * N);
      strip(mats.road, (p, n) => [[mid(p, n) - 3, drop(p, n) - 0.02], [mid(p, n) + 4.2, drop(p, n) - 0.02]], { from, to, lane: (p, d, n) => [d - mid(p, n) - 0.6, base + n * STEP, 0, 0, 0, 2] });
      strip(mats.barrier, (p, n) => [[mid(p, n) + 4.2, drop(p, n)], [mid(p, n) + 4.4, drop(p, n) + 0.9], [mid(p, n) + 4.7, drop(p, n) + 0.9], [mid(p, n) + 4.72, drop(p, n) - 1.2]], { from, to });
      if (S[30].drop > 1) strip(mats.deck, (p, n) => [[mid(p, n) - 3.1, low(p)], [mid(p, n) - 3.05, drop(p, n)]], { from, to });
      // A closed ramp gets drums across it; an open one gets a painted nose.
      if (plan.feature === 'exit') for (let k = 0; k < 7; k++) stand('barrel', 'plastic', gate[0] * N + 0.4 + k * 0.7, right(sample(gate[0] * N + k * 0.7)) + 0.3, 0, 1, 1, 1, { color: 0xe0621a, near: true });
      stand('barrel', 'plastic', gate[1] * N + 0.2, right(sample(gate[1] * N)) + 0.4, 0, 1.4, 1, 1.4, { color: 0xe8c020 });
    }
    if (plan.feature === 'works') {
      const wall = (p) => p.lanes * LANE + SHOULDER - p.works * (LANE + SHOULDER - 0.3), from = Math.floor(0.13 * N), to = Math.ceil(0.9 * N);
      strip(mats.barrier, (p) => [[wall(p), 0], [wall(p) + 0.06, 0.09], [wall(p) + 0.18, 0.34], [wall(p) + 0.24, 0.84], [wall(p) + 0.46, 0.84], [wall(p) + 0.58, 0.3], [wall(p) + 0.66, 0]], { from, to, layer: 0 });
      for (let n = from; n < to; n += 1.6) {
        const p = sample(n);
        stand('barrel', 'plastic', n, wall(p) + 0.36, 0.84, 0.62, 0.5, 0.62, { color: 0xe0621a, near: true });
        stand('ball', 'amber', n, wall(p) + 0.36, 1.45, 0.16, 0.16, 0.16, { near: true });
      }
      for (let k = 0; k < 12; k++) stand('cone', 'plastic', from - 6 + k * 0.5, right(sample(from)) - 0.4 - k * 0.12, 0, 1, 1, 1, { color: 0xe65a18, near: true });
      // Arrow board, plant and spoil behind the wall.
      const n = 0.36 * N, d = wall(sample(n)) + 2.1;
      stand('cube', 'steel', n, d, 2.3, 2.6, 1.3, 0.12, { color: 0x181a1c });
      for (const x of [-0.8, -0.4, 0, 0.4, 0.8]) stand('cube', 'amber', n + 0.03, d + x, 2.3, 0.16, 0.16, 0.1);
      for (const y of [0.3, -0.3]) stand('cube', 'amber', n + 0.03, d - 0.55, 2.3 + y, 0.16, 0.16, 0.1);
      stand('cube', 'steel', n, d, 0.9, 1.4, 1.1, 1.6, { color: 0xd98a1c });
      for (let k = 0; k < 4; k++) stand('cube', 'solid', n + 5 + k * 3.4, wall(sample(n + 5)) + 2.4, 0.35 + rand() * 0.3, 1.8, 0.7 + rand() * 0.6, 3.4, { color: pick([0x8a7a62, 0x9a958a, 0x6f6a60]) });
      for (const m of [n + 8, n + 18]) {
        stand('pole', 'steel', m, d + 0.4, 2.6, 0.1, 5.2, 0.1, { color: 0xc98a22 });
        stand('cube', 'white', m, d + 0.2, 5.3, 1.5, 0.5, 0.2, { tilt: 0.5 });
      }
    }
    const crossing = !entry && !sea && !tunnel && S.every((p) => p.drop < 8) && rand() < (plan.biome === 'suburban' ? 0.55 : plan.biome === 'downtown' ? 0.4 : 0.26);
    if (crossing) {
      const n = 26 + Math.floor(rand() * 10), p = S[n], wide = 13, h = 6.4, reach = 120;
      const lengthwise = wide / STEP / 2, mid = (left + right(p)) / 2;
      stand('cube', 'deck', n, mid, h + 0.75, reach * 2, 0.5, wide);
      for (const e of [-1, 1]) {
        stand('cube', 'solid', n + e * lengthwise, mid, h + 1.4, reach * 2, 1.1, 0.35, { color: 0xb0aca2 });
        for (let k = -3; k <= 3; k++) stand('post', 'steel', n + e * lengthwise * 0.9, mid + k * 34, h + 1, 0.7, 0.62, 0.7, { color: 0x4d545b, turn: Math.PI / 2 });
        for (let k = -3; k <= 3; k++) stand('heads', 'lamp', n + e * lengthwise * 0.9, mid + k * 34, h + 1, 0.7, 0.62, 0.7, { turn: Math.PI / 2 });
      }
      for (let k = 0; k < 6; k++) stand('cube', 'steel', n + (k - 2.5) * 0.44, mid, h - 0.05, right(p) - left + 12, 1.1, 0.24, { color: 0x44545a });
      for (const d of [left - 2.4, -1.95, right(p) + 2.4]) {
        for (const e of d === -1.95 ? [-0.7, 0.7] : [-0.8, 0, 0.8]) stand('drum', 'deck', n + e * lengthwise, d, h / 2 - 0.8, d === -1.95 ? 0.62 : 1.1, h + 1, d === -1.95 ? 0.62 : 1.1);
        stand('cube', 'deck', n, d, h - 0.9, d === -1.95 ? 0.9 : 1.6, 0.8, wide * 0.94);
      }
      // A few cars waiting on the bridge, just lights and boxes from here.
      for (let k = 0; k < 5; k++) {
        const d = left + rand() * (right(p) - left);
        stand('cube', 'steel', n + (k % 2 ? 0.5 : -0.5), d, h + 1.75, 4.3, 1.1, 1.8, { color: pick([0x2a2d31, 0x6d7276, 0x7c2320, 0xb9bcbd]) });
        stand('cube', k % 2 ? 'red' : 'white', n + (k % 2 ? 0.5 : -0.5), d + 2.2, h + 1.7, 0.06, 0.16, 1.4);
      }
    }
    yield;

    // --- Columns under raised roads ------------------------------------------------
    if (piers || plan.biome === 'truss') for (let n = 5; n < N; n += 10) {
      const p = S[n], deep = sea ? p.y + 6 : p.drop, mid = (left + right(p)) / 2, span = right(p) - left;
      stand('cube', 'deck', n, mid, -3.1, span - 3, 1.5, 2.2);
      for (const e of span > 40 ? [-0.36, 0, 0.36] : [-0.3, 0.3]) stand('drum', 'deck', n, mid + span * e, -3.6 - (deep - 3.6) / 2, 2.1, deep - 3.6, 2.1);
    }

    // --- Tunnel ----------------------------------------------------------------------
    if (tunnel) {
      const H = 6.1, a = plan.first ? 3 : 0, b = plan.last ? N - 3 : N;
      // A tiled wall, a cove and a flat soffit for each tube.
      strip(mats.vault, (p) => [[right(p), 0], [right(p) + 0.1, 0.9], [right(p) + 0.3, 0.9]], { from: a, to: b, layer: 0 });
      strip(mats.tile, (p) => [[right(p) + 0.3, 0.9], [right(p) + 0.3, 4.4], [right(p) - 0.9, H - 0.15]], { from: a, to: b, layer: 0 });
      strip(mats.vault, (p) => [[right(p) - 0.9, H - 0.15], [-1.95, H]], { from: a, to: b, layer: 0 });
      strip(mats.tile, () => [[-1.95, H], [-1.84, 4.4], [-1.84, 0.98]], { from: a, to: b, layer: 0 });
      strip(mats.tile, () => [[-2.06, 0.98], [-2.06, 4.4], [-1.95, H]], { from: a, to: b });
      strip(mats.vault, () => [[-1.95, H], [left, H - 0.1]], { from: a, to: b });
      strip(mats.tile, () => [[left, H - 0.1], [left - 0.1, 0]], { from: a, to: b });
      for (let n = a + 0.8; n < b; n += 1.6) {
        const p = sample(n), wide = p.lanes * LANE;
        for (const d of [wide * 0.26, wide * 0.74]) stand('cube', 'strip', n, d, H - 0.24, 0.24, 0.07, 3.4, { layer: 0 });
        stand('cube', 'strip', n, OPPOSITE.near - 5.5, H - 0.24, 0.24, 0.07, 3.4);
        stand('cube', 'steel', n, wide * 0.26, H - 0.14, 0.4, 0.14, 3.6, { color: 0x3a3c3e, near: true });
        stand('cube', 'steel', n, wide * 0.74, H - 0.14, 0.4, 0.14, 3.6, { color: 0x3a3c3e, near: true });
      }
      for (let n = a + 7; n < b - 2; n += 12) {
        const p = sample(n), wide = p.lanes * LANE;
        for (const d of [wide * 0.5 - 1.5, wide * 0.5 + 1.5]) stand('fan', 'galvanised', n, d, H - 0.95);
        // Way out: a recessed door, a green sign and a phone.
        const e = right(sample(n + 4)) + 0.26;
        stand('cube', 'steel', n + 4, e, 1.95, 0.1, 2.1, 1.1, { color: 0x2d5b46 });
        stand('cube', 'green', n + 4, e - 0.05, 3.35, 0.09, 0.36, 1, {});
        stand('cube', 'steel', n + 4.5, e, 1.9, 0.16, 0.5, 0.4, { color: 0xc4581c });
        stand('cube', 'steel', n + 4, e, 0.95, 0.5, 0.1, 2.4, { color: 0x55585a });
      }
      // Cable trays and pipes along the haunches.
      strip(mats.galvanised, (p) => [[right(p) - 0.02, 4.78], [right(p) - 0.02, 4.62], [right(p) + 0.26, 4.62]], { from: a, to: b });
      for (const [on, n, out] of [[plan.first, a, -1], [plan.last, b, 1]]) if (on) {
        // Portal: a deep concrete collar with its name lit over the mouth.
        const p = S[n], span = right(p) - left, mid = (left + right(p)) / 2, top = Math.max(-p.drop + 1.2, H + 2.4);
        stand('cube', 'wall', n, mid, (H + top) / 2, span + 8, top - H, 1.6);
        for (const d of [left - 2.1, right(p) + 2.2]) stand('cube', 'wall', n, d, top / 2 - 0.5, 4, top + 1, 1.6);
        stand('cube', 'wall', n, -1.95, H / 2, 0.8, H, 1.6);
        for (let k = 0; k < 5; k++) stand('cube', 'galvanised', n + out * 0.18, lerp(1, right(p) - 1, k / 4), H + 0.35, 1.2, 0.2, 0.2);
        for (let k = 0; k < 5; k++) stand('cube', 'white', n + out * 0.2, lerp(1, right(p) - 1, k / 4), H + 0.24, 1.1, 0.05, 0.18);
        // Retaining walls of the approach.
        strip(mats.wall, (q) => [[right(q), 0], [right(q) + 0.5, Math.max(1, -q.drop + 0.9)], [right(q) + 1.5, Math.max(1, -q.drop + 0.9)], [right(q) + 1.5, -q.drop]], { from: out < 0 ? 0 : n, to: out < 0 ? n : N });
        strip(mats.wall, (q) => [[left - 1.5, -q.drop], [left - 1.5, Math.max(1, -q.drop + 0.9)], [left - 0.5, Math.max(1, -q.drop + 0.9)], [left, 0]], { from: out < 0 ? 0 : n, to: out < 0 ? n : N });
      }
      yield;
    }

    // --- Bridges -----------------------------------------------------------------------
    if (plan.biome === 'suspension') {
      // One tower per chunk joint in the middle of the district; cables hang between.
      const { first, count } = plan.district, k = plan.i - first, tall = 62;
      const p0 = S[0], ends = [left - 1.4, right(p0) + 1.4];
      // Height of the main cable above the deck, as a function of distance.
      const cable = (n) => {
        const u = n / N;
        if (k === 0) return lerp(0.5, tall, u ** 1.25);
        if (k === count - 1) return lerp(tall, 0.5, 1 - (1 - u) ** 1.25);
        const at = (k - 1 + u) / (count - 2);
        return 5 + (tall - 5) * (2 * at - 1) ** 2;
      };
      for (const d of ends) {
        for (let n = 0; n < N; n += 2) {
          beam('steel', point(n, d, cable(n)), point(n + 2, d, cable(n + 2)), 0.62, 0.62, { geo: 'cube', color: 0x6d2f26, near: false });
          const h = cable(n);
          if (h > 1.8) stand('pole', 'galvanised', n, d, h / 2, 0.09, h, 0.09, {});
          stand('ball', 'dots', n, d, h + 0.55, 0.34, 0.34, 0.34);
        }
        // Stiffening truss alongside the deck.
        for (let n = 0; n < N; n++) {
          beam('steel', point(n, d, n % 2 ? 0.9 : -3.2), point(n + 1, d, n % 2 ? -3.2 : 0.9), 0.24, 0.24, { color: 0x5f2b23 });
          stand('cube', 'steel', n + 0.5, d, 0.95, 0.4, 0.34, STEP, { color: 0x6d2f26 });
          stand('cube', 'steel', n + 0.5, d, -3.2, 0.4, 0.34, STEP, { color: 0x6d2f26 });
        }
      }
      for (let n = 0; n < N; n += 2) stand('cube', 'steel', n, (ends[0] + ends[1]) / 2, -1.6, ends[1] - ends[0], 1.3, 0.35, { color: 0x4d2620 });
      yield;
      if (k === 1 || k === count - 1) {
        const y0 = -p0.y - 8, span = ends[1] - ends[0], mid = (ends[0] + ends[1]) / 2;
        for (const [i, d] of ends.entries()) {
          const lean = i ? 1 : -1;
          for (const [yA, yB, size] of [[y0 + 8, 0, 6], [0, 30, 5], [30, tall + 1.5, 4.2]]) stand('shape', 'steel', 0, d + lean * 1.6, (yA + yB) / 2, size * 0.72, yB - yA, size, { color: 0x7a352b });
          for (const e of [-1, 1]) stand('cube', 'steel', (e * 2.1) / STEP, d + lean * 1.6, tall / 2, 0.5, tall, 0.5, { color: 0x5f2b23 });
          stand('cube', 'deck', 0, d + lean * 1.6, y0 + 6, 13, 12, 17);
          stand('ball', 'red', 0, d + lean * 1.6, tall + 3, 0.9, 0.9, 0.9);
        }
        for (const [y, h] of [[tall - 2, 5], [38, 4.2], [15.5, 4.5]]) stand('cube', 'steel', 0, mid, y, span, h, 2.6, { color: 0x7a352b });
        for (const [a, b] of [[18, 36], [40, 57]]) for (const e of [-1, 1]) beam('steel', point(0, e < 0 ? ends[0] : ends[1], a), point(0, e < 0 ? ends[1] : ends[0], b), 0.8, 0.8, { color: 0x5f2b23 });
        // Floodlights washing the tower.
        for (const d of [ends[0], ends[1]]) for (const e of [-0.6, 0.6]) stand('cube', 'lamp', e, d, 1.6, 0.6, 0.4, 0.4);
        for (const y of [20, 44]) for (const d of ends) lamps.push({ p: point(0, d * 0.86, y), s: plan.s0, side: 1, flood: true });
      }
      for (let m = 25; m < CHUNK; m += 50) for (const [i, d] of ends.entries()) {
        const n = m / STEP, inn = i ? -1 : 1;
        stand('pole', 'steel', n, d, 4.6, 0.16, 7.6, 0.16, { color: 0x6d2f26 });
        stand('cube', 'steel', n, d + inn * 1.1, 8.4, 2.2, 0.1, 0.12, { color: 0x6d2f26 });
        stand('cube', 'lamp', n, d + inn * 2, 8.32, 0.8, 0.08, 0.28, { layer: 0 });
        lamps.push({ p: point(n, d + inn * 2.2, 8.1), s: plan.s0 + m, side: i ? 1 : -1 });
      }
      yield;
    }
    if (plan.biome === 'truss') {
      const H = 9.2, green = 0x3c5a50, dark = 0x2e4740;
      const sides = (p) => [left - 0.9, right(p) + 0.9];
      for (let n = 0; n < N; n += 2) {
        const a = S[n], b = S[n + 2], m = S[n + 1];
        for (const k of [0, 1]) {
          const A = (y) => point(n, sides(a)[k], y), B = (y) => point(n + 2, sides(b)[k], y), M = (y) => point(n + 1, sides(m)[k], y);
          beam('steel', A(H), B(H), 0.5, 0.55, { color: green });
          beam('steel', A(-0.6), B(-0.6), 0.5, 0.6, { color: green });
          beam('steel', A(0), M(H), 0.34, 0.4, { color: green });
          beam('steel', M(H), B(0), 0.34, 0.4, { color: green });
          beam('steel', M(0), M(H), 0.22, 0.26, { color: dark });
          beam('steel', A(0), A(H), 0.4, 0.42, { color: green });
          stand('cube', 'steel', n, sides(a)[k], H - 0.4, 0.12, 1.5, 1.5, { color: dark, near: true });
          stand('cube', 'steel', n, sides(a)[k], 0.4, 0.12, 1.5, 1.5, { color: dark, near: true });
        }
        const [l, r] = sides(a), mid = (l + r) / 2;
        stand('cube', 'steel', n, mid, H, r - l, 0.6, 0.4, { color: green });
        stand('cube', 'steel', n, mid, H - 1.1, r - l, 0.22, 0.22, { color: dark });
        for (let q = 0; q < 10; q++) stand('cube', 'steel', n, lerp(l, r, (q + 0.5) / 10), H - 0.55, 0.1, 1.35, 0.12, { color: dark, roll: q % 2 ? 0.95 : -0.95, near: true });
        beam('steel', point(n, l, H), point(n + 2, sides(b)[1], H), 0.24, 0.24, { color: dark });
        beam('steel', point(n, r, H), point(n + 2, sides(b)[0], H), 0.24, 0.24, { color: dark });
      }
      yield;
    }

    // --- Roadside ----------------------------------------------------------------------
    const land = (n) => { const p = sample(n); return p.drop < -0.35 ? -p.drop : -Math.max(p.drop, 0.35); };
    // Buildings in a row along one side, `gap` metres clear of the barrier.
    function* row(list, side, gap, spacing, { chance = 1, trimmed = true, from = 0, to = CHUNK, lift = 0 } = {}) {
      for (let m = from + 6; m < to; ) {
        const b = pick(list), n = (m + b.d / 2) / STEP;
        if (m + b.d > to - 2) break;
        if (rand() < chance) {
          const p = sample(n), room = gap + rand() * 9 + (gate && side > 0 && gap < 60 ? (entry ? 48 : 34) : 0), d = side > 0 ? right(p) + room + b.w / 2 : left - room - b.w / 2, set = place(b, n, d, land(n) + lift - 0.2, side > 0 ? 0 : Math.PI);
          if (trimmed) dress(b, set);
          yield;
        }
        m += b.d + 3 + rand() * spacing;
      }
    }
    // The far skyline stands on whatever is out there, water included.
    function skyline(side, near, deep, count, level = null) {
      for (let k = 0; k < count; k++) {
        const b = pick(lib.far), n = rand() * N, p = sample(n), d = side > 0 ? right(p) + near + rand() * deep : left - near - rand() * deep;
        place(b, n, d, level === null ? land(n) - 0.3 : level - p.y, rand() * 0.5);
        if (b.h > 120) stand('ball', 'red', n, d, (level === null ? land(n) : level - p.y) + b.h + 6, 1.6, 1.6, 1.6);
      }
    }
    // A low spit under a distant skyline, so towers do not rise from the waves.
    const spit = (side, d) => stand('cube', 'deck', N / 2, side * d, -sample(N / 2).y + 0.9, 260, 3, CHUNK + 4);
    const shine = (side, d) => { for (let k = 0; k < 16; k++) stand('ball', 'dots', rand() * N, side * (d - 132), -sample(N / 2).y + 3 + rand() * 2, 1, 1, 1); };
    function tree(n, d) {
      const t = pick(lib.trees), size = 0.9 + rand() * 0.55, m = new T.Matrix4();
      point(n, d, 0, o.position);
      o.position.y = sample(n).y + land(n) - 0.1;
      o.rotation.set(0, rand() * 6.3, 0);
      o.scale.setScalar(size);
      o.updateMatrix();
      const at = o.matrix.clone();
      for (const e of t.limbs) put('pole', 'bark', m.multiplyMatrices(at, e), 0xffffff);
      for (const e of t.leaves) put('twig', 'leaves', m.multiplyMatrices(at, e), 0xffffff);
    }
    function streetlights(d, every = 40) {
      for (let m = every / 2; m < CHUNK; m += every) {
        const n = m / STEP, y = land(n);
        stand('pole', 'steel', n, d, y + 4, 0.16, 8, 0.16, { color: 0x4a5057 });
        stand('cube', 'lamp', n, d + 0.7, y + 8, 1.3, 0.1, 0.4);
      }
    }
    function board(n, d, y, side) {
      stand('pole', 'steel', n, d, y + 5, 0.8, 10, 0.8, { color: 0x3c4248 });
      stand('cube', 'steel', n, d, y + 13, 14.6, 7.6, 0.5, { color: 0x23272b, turn: side * 0.16 });
      stand('ad' + Math.floor(rand() * 4), 'ad', n - 0.054, d, y + 13, 1, 1, 1, { turn: side * 0.16 });
      stand('cube', 'steel', n - 0.2, d, y + 9, 14.6, 0.1, 1.4, { color: 0x3c4248, turn: side * 0.16 });
      for (const e of [-4.5, 0, 4.5]) stand('cube', 'white', n - 0.4, d + e, y + 9.2, 0.8, 0.12, 0.3);
    }
    switch (plan.biome) {
      case 'downtown':
        yield* row(lib.near, 1, 9, 9);
        yield* row(lib.near, -1, 9, 9);
        yield* row(lib.far, 1, 58, 26, { trimmed: false });
        yield* row(lib.far, -1, 58, 26, { trimmed: false });
        skyline(1, 130, 240, 5);
        skyline(-1, 130, 240, 5);
        if (rand() < 0.4) board(14 + rand() * 30, right(S[20]) + (entry ? 56 : gate ? 44 : 6.5), land(20), 1);
        break;
      case 'elevated': {
        yield* row(lib.near, 1, 20, 12);
        yield* row(lib.near, -1, 20, 12);
        yield* row(lib.far, 1, 76, 30, { trimmed: false });
        yield* row(lib.far, -1, 76, 30, { trimmed: false });
        skyline(1, 150, 240, 4);
        skyline(-1, 150, 240, 4);
        // The street below, with its own lamps and traffic, and a flyover above.
        for (const side of entry ? [-1] : [-1, 1]) {
          const d = side > 0 ? right(S[0]) + 11 : left - 11;
          strip(mats.road, (p) => [[d - 6, -p.drop + 0.05 - p.bank * d], [d + 6, -p.drop + 0.05 - p.bank * d]], { lane: (p, e, n) => [e - d, base + n * STEP, 0, 0, 0, 3] });
          streetlights(d + side * 6.6);
          for (let k = 0; k < 9; k++) {
            const n = rand() * N, y = land(n), way = rand() < 0.5 ? 1 : -1;
            stand('shape', 'boxes', n, d + way * 2.4, y + 0.75, 1.8, 1.15, 4.4, { color: pick([0x24272b, 0x8a8d90, 0x6b1f1d, 0xc9c9c4, 0xd79a12]) });
            stand('cube', way * side > 0 ? 'red' : 'white', n + 0.46, d + way * 2.4, y + 0.75, 1.4, 0.14, 0.06);
          }
        }
        if (rand() < 0.6) {
          const from = rand() < 0.5 ? -1 : 1, mid = 30, h = 9.5, pts = [];
          for (let k = 0; k <= 16; k++) {
            const u = k / 16, n = mid + (u - 0.5) * 46;
            pts.push(point(n, lerp(from * -110, from * 120, u) + left / 2 + 4, h + Math.sin(u * Math.PI) * 1.5));
          }
          for (let k = 0; k < 16; k++) {
            beam('deck', pts[k], pts[k + 1], 9, 0.9);
            for (const e of [-1, 1]) {
              const side = new T.Vector3().subVectors(pts[k + 1], pts[k]).cross(up).normalize().multiplyScalar(e * 4.4).add(new T.Vector3(0, 0.9, 0));
              beam('solid', pts[k].clone().add(side), pts[k + 1].clone().add(side), 0.3, 0.95, { color: 0xb0aca2 });
            }
            const n = mid + ((k + 0.5) / 16 - 0.5) * 46, d = lerp(from * -110, from * 120, (k + 0.5) / 16) + left / 2 + 4;
            if (k % 2 === 0 && (d > right(S[30]) + 2 || d < left - 2)) stand('drum', 'deck', n, d, (h + land(n)) / 2, 1.8, h - land(n), 1.8);
          }
        }
        break;
      }
      case 'waterfront':
        yield* row(lib.near, -1, 16, 16, { chance: 0.8 });
        yield* row(lib.far, -1, 74, 34, { trimmed: false, chance: 0.8 });
        spit(1, 640);
        shine(1, 640);
        skyline(1, 540, 170, 7, 2);
        // Piers and sheds on the water.
        if (rand() < 0.6) {
          const n = 14 + rand() * 30, p = sample(n), d = right(p) + 6;
          stand('cube', 'deck', n, d + 42, -p.y + 1.7, 84, 0.7, 15);
          for (let k = 0; k < 9; k++) for (const e of [-1, 1]) stand('drum', 'deck', n + e * 1.3, d + 4 + k * 9.4, -p.y - 1, 0.9, 6, 0.9);
          stand('cube', 'boxes', n, d + 52, -p.y + 5.2, 42, 6.4, 11, { color: 0x6f5d4c });
          stand('gable', 'boxes', n, d + 52, -p.y + 8.4, 11.6, 5, 43, { color: 0x3b4147, turn: Math.PI / 2 });
          for (let k = 0; k < 6; k++) stand('cube', 'lamp', n - 1.16, d + 34 + k * 7, -p.y + 6.6, 0.5, 0.3, 0.16);
        }
        streetlights(-29);
        for (let k = 0; k < 6; k++) tree(rand() * N, -25 - rand() * 6);
        break;
      case 'suspension':
      case 'truss':
        for (const side of [-1, 1]) {
          spit(side, 700);
          shine(side, 700);
          skyline(side, 580, 200, 6, 2);
        }
        // Shipping in the channel.
        if (rand() < 0.7) {
          const n = rand() * N, p = sample(n), d = (rand() < 0.5 ? -1 : 1) * (110 + rand() * 160), y = -p.y, turn = rand() * 0.8 - 0.4;
          stand('shape', 'boxes', n, d, y + 3, 17, 9, 92, { color: 0x20303c, turn });
          stand('cube', 'boxes', n + 7, d, y + 14, 14, 14, 9, { color: 0xc9ccc8, turn });
          for (let a = 0; a < 5; a++) for (let b = 0; b < 4; b++) for (let c = 0; c < 1 + rand() * 4; c++) stand('container', 'boxes', n - 7 + a * 2.6, d - 5 + b * 2.6, y + 7.5 + c * 2.6, 1, 1, 1, { color: pick([0x9c3b22, 0x2a5a78, 0x5b6a3a, 0xb0a48c, 0x7a2f3a]) });
          for (let q = 0; q < 6; q++) stand('ball', 'white', n + 5.9, d - 6 + q * 2.4, y + 17, 0.4, 0.4, 0.4);
        }
        break;
      case 'industrial':
        yield* row(lib.low, 1, 26, 30, { chance: 0.7 });
        yield* row(lib.low, -1, 22, 30, { chance: 0.7 });
        for (const side of [-1, 1]) {
          // Container stacks, tanks, chimneys and a gantry crane.
          const d = side > 0 ? right(S[0]) + 9 + (gate ? (entry ? 48 : 36) : 0) : left - 10;
          for (let k = 0; k < 5; k++) {
            const n = 3 + k * 11 + rand() * 4;
            for (let a = 0; a < 2 + rand() * 3; a++) for (let c = 0; c < 1 + rand() * 3.4; c++) stand('container', 'boxes', n, d + side * a * 2.7, land(n) + c * 2.6, 1, 1, 1, { color: pick([0x9c3b22, 0x2a5a78, 0x5b6a3a, 0xb0a48c, 0x7a2f3a, 0xc08a24, 0x4a5258]) });
          }
          for (let k = 0; k < 3; k++) {
            const n = 8 + rand() * 44, e = d + side * (70 + rand() * 60), r = 14 + rand() * 12, y = land(n);
            if (rand() < 0.5) {
              stand('drum', 'boxes', n, e, y + 5.5, r, 11, r, { color: 0xb9b7ae });
              stand('ball', 'boxes', n, e, y + 11, r, 3, r, { color: 0xaaa89f });
              for (const h of [3.6, 7.3]) stand('drum', 'boxes', n, e, y + h, r + 0.3, 0.25, r + 0.3, { color: 0x7d7b75 });
            } else {
              const tall = 48 + rand() * 30;
              stand('drum', 'solid', n, e, y + tall / 2, 4.2, tall, 4.2, { color: 0xb3a99a });
              for (const h of [0.7, 0.84, 0.97]) stand('drum', 'boxes', n, e, y + tall * h, 4.35, 2.6, 4.35, { color: 0x9c2f22 });
              stand('ball', 'red', n, e, y + tall + 0.8, 1, 1, 1);
              smoke.push(point(n, e, y + tall));
            }
          }
          if (rand() < 0.55) {
            const n = 16 + rand() * 28, e = d + side * 40, y = land(n), c = 0xc25a1e;
            for (const a of [-9, 9]) for (const b of [-1.4, 1.4]) stand('cube', 'steel', n + b, e + a, y + 14, 1, 28, 1, { color: c });
            for (const b of [-1.4, 1.4]) stand('cube', 'steel', n + b, e + side * 8, y + 28.5, 58, 1.8, 1, { color: c });
            for (let k = -3; k <= 3; k++) stand('cube', 'steel', n, e + side * 8 + k * 8, y + 28.5, 0.6, 1, 14, { color: c });
            for (const a of [-9, 9]) for (const h of [10, 19]) stand('cube', 'steel', n, e + a, y + h, 0.8, 0.9, 14, { color: c });
            stand('cube', 'boxes', n, e + side * 18, y + 26, 3, 3, 4, { color: 0xd8d8d2 });
            for (let k = -3; k <= 3; k++) stand('ball', 'white', n + 1.4, e + side * 8 + k * 8, y + 29.8, 0.6, 0.6, 0.6);
          }
          streetlights(d + side * 18, 60);
        }
        skyline(rand() < 0.5 ? 1 : -1, 330, 200, 4);
        break;
      case 'suburban':
        for (const side of [-1, 1]) {
          const d = side > 0 ? right(S[0]) + 5 : left - 5, walled = rand() < 0.55 && !(gate && side > 0);
          if (walled) {
            // Sound wall: precast panels between posts.
            for (let n = 0.4; n < N; n += 0.8) {
              const at = side > 0 ? right(sample(n)) + 5 : left - 5;
              stand('cube', 'solid', n, at, land(n) + 2.2, 0.18, 4.4, 3.9, { color: [0x9a8a72, 0x92826c, 0xa08f78][Math.floor(rand() * 3)] });
              stand('cube', 'deck', n + 0.4, at, land(n) + 2.35, 0.42, 4.8, 0.36);
              stand('cube', 'deck', n, at, land(n) + 4.5, 0.36, 0.16, 4);
            }
          }
          for (let k = 0; k < 11; k++) tree(rand() * N, d + side * (4 + rand() * 9) + (gate && side > 0 ? (entry ? 48 : 38) * side : 0));
          yield;
          for (let k = 0; k < 9; k++) {
            const n = 3 + k * 6.4 + rand() * 2, e = d + side * (24 + rand() * 6 + (gate && side > 0 ? (entry ? 48 : 34) : 0)), y = land(n) - 0.3, a = 9 + rand() * 4, b = 8 + rand() * 3, h = 3.2 + (rand() < 0.4 ? 2.8 : 0), c = pick([0xc9c0ad, 0xa9b0b2, 0xb49c84, 0x8f9a8c, 0xd8d3c6]);
            stand('cube', 'solid', n, e, y + h / 2, a, h, b, { color: c });
            stand('gable', 'solid', n, e, y + h, a + 1, 6, b + 1, { color: pick([0x4a4038, 0x39404a, 0x5c3a2e]) });
            stand('cube', 'solid', n + 0.4, e - side * a * 0.3, y + h + 1.8, 0.8, 3, 0.8, { color: 0x7a4a3a });
            for (let q = 0; q < 3; q++) {
              const on = rand() < 0.6;
              stand('cube', 'solid', n - 0.52 + q * 0.52, e - side * (a / 2 + 0.03), y + 1.7, 0.1, 1.5, 1.5, { color: 0xe8e6df });
              stand('cube', on ? 'dots' : 'boxes', n - 0.52 + q * 0.52, e - side * (a / 2 + 0.07), y + 1.7, 0.1, 1.2, 1.2, { color: 0x20262b });
            }
          }
          if (rand() < 0.5) yield* row(lib.low, side, 62, 50, { chance: 0.6 });
        }
        if (rand() < 0.45) board(10 + rand() * 40, right(S[20]) + (entry ? 56 : gate ? 46 : 13), land(20), 1);
        skyline(rand() < 0.5 ? 1 : -1, 420, 200, 3);
        break;
      case 'airport': {
        const side = plan.district.first % 2 ? 1 : -1, d = side > 0 ? right(S[0]) + (entry ? 58 : 40) : left - 40, k = plan.i - plan.district.first;
        if (k % 2 === 0) {
          // Terminal: a long glass hall under a swept roof, jets at the gates.
          for (let q = 0; q < 6; q++) {
            const n = 5 + q * 10, y = land(n);
            stand('shape', 'glass', n, d + side * 20, y + 6.5, 34, 13, 49, { color: 0x5a6a72 });
            stand('cube', 'boxes', n, d + side * 18, y + 14, 50, 0.8, 50, { color: 0xd9dcdc, roll: side * -0.07 });
            stand('drum', 'boxes', n, d - side * 4, y + 6, 0.9, 13, 0.9, { color: 0xd9dcdc });
            stand('cube', 'white', n, d + side * 2.6, y + 12.2, 0.3, 0.2, 46);
          }
          for (let q = 0; q < 4; q++) stand('jet', 'boxes', 7 + q * 14, d + side * 72, land(7 + q * 14), 1, 1, 1, { color: 0xe4e6e6, turn: side * -Math.PI / 2 });
          const n = 48, y = land(n), e = d + side * 104;
          stand('drum', 'solid', n, e, y + 24, 6, 48, 6, { color: 0xc6c4bc });
          stand('drum', 'glass', n, e, y + 51, 13, 6, 13, { color: 0x3a4a50 });
          stand('drum', 'boxes', n, e, y + 55, 15, 1.2, 15, { color: 0xd9dcdc });
          stand('ball', 'red', n, e, y + 61, 1.2, 1.2, 1.2);
        } else {
          // Parking structure: open decks, columns and rows of lights.
          for (let f = 0; f < 5; f++) {
            stand('cube', 'deck', 20, d + side * 18, land(20) + f * 3.3, 44, 0.4, 110);
            stand('cube', 'solid', 20, d - side * 4, land(20) + f * 3.3 + 0.8, 0.25, 1.1, 110, { color: 0xb8b4aa });
            for (let q = 0; q < 12; q++) {
              if (f < 4) stand('cube', 'deck', 10 + q * 1.82, d - side * 3.4, land(20) + f * 3.3 + 1.6, 0.6, 3.3, 0.6);
              stand('cube', 'white', 10 + q * 1.82, d + side * 4, land(20) + f * 3.3 + 2.9, 0.2, 0.07, 1.6);
            }
          }
          for (let q = 0; q < 3; q++) stand('jet', 'boxes', 40 + q * 9, d + side * (46 + q * 16), land(44), 1, 1, 1, { color: 0xe4e6e6, turn: rand() * 6 });
        }
        // The runway on the other side: edge lights, threshold and approach bars.
        const r = side > 0 ? left - 120 : right(S[0]) + 120;
        strip(mats.street, (p) => [[r - 24, 0.02 + land(0) - p.bank * r], [r + 24, 0.02 + land(0) - p.bank * r]], { step: 2 });
        for (let n = 0; n < N; n += 3) {
          for (const e of [-25, 25]) stand('ball', 'dots', n, r + e, land(n) + 0.5, 0.5, 0.5, 0.5);
          stand('ball', 'white', n, r, land(n) + 0.3, 0.36, 0.36, 0.36);
          for (const e of [-34, 34]) stand('ball', 'blue', n + 1.5, r + e, land(n) + 0.5, 0.42, 0.42, 0.42);
        }
        stand('jet', 'boxes', 30, r, land(30), 1, 1, 1, { color: 0xe4e6e6 });
        for (let q = 0; q < 7; q++) tree(rand() * N, (side > 0 ? left - 12 : right(S[0]) + 12 + (gate ? (entry ? 56 : 38) : 0)) + rand() * 8 * -side);
        skyline(-side, 420, 180, 3);
        break;
      }
      case 'tunnel':
        // The city carries on overhead; only the mouths ever show it.
        if (plan.first || plan.last) for (let k = 0; k < 9; k++) {
          const b = pick(k < 5 ? lib.near : lib.far), n = plan.first ? 8 + rand() * 46 : rand() * 50, d = (rand() < 0.5 ? -1 : 1) * (12 + rand() * 90);
          place(b, n, d, land(n) - 0.2, 0);
        }
        break;
    }
    yield;

    // --- Assemble --------------------------------------------------------------------
    const owned = [], loans = [];
    for (const g of strips.values()) {
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(g.p, 3));
      geo.setAttribute('normal', new T.Float32BufferAttribute(g.n, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(g.uv, 2));
      if (g.lane.length) {
        geo.setAttribute('lane', new T.Float32BufferAttribute(g.lane, 4));
        geo.setAttribute('deck', new T.Float32BufferAttribute(g.deck, 2));
      }
      geo.setIndex(g.idx);
      geo.computeBoundingSphere();
      const mesh = new T.Mesh(geo, g.mat);
      mesh.receiveShadow = true;
      mesh.layers.set(g.layer);
      if (g.mat === mats.road) mesh.userData.road = true;
      (g.near ? detail : group).add(mesh);
      owned.push(geo);
      yield;
    }
    for (const b of batches.values()) {
      const count = b.list.length / 2, mesh = borrow(b.geo, b.mat, count);
      for (let i = 0; i < count; i++) {
        b.list[i * 2].toArray(mesh.instanceMatrix.array, i * 16);
        tint.set(b.list[i * 2 + 1]).toArray(mesh.instanceColor.array, i * 3);
        if (i % 2500 === 2499) yield;
      }
      mesh.count = count;
      for (const a of [mesh.instanceMatrix, mesh.instanceColor]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, count * a.itemSize);
        a.needsUpdate = true;
      }
      mesh.computeBoundingSphere();
      mesh.layers.set(b.layer);
      mesh.receiveShadow = b.mat === mats.deck || b.mat === mats.solid;
      (b.near ? detail : group).add(mesh);
      loans.push(mesh);
      yield;
    }
    group.traverse((m) => {
      m.matrixAutoUpdate = false;
    });
    group.matrixAutoUpdate = true;
    return {
      i: plan.i, plan, group, detail, lamps, smoke, anchor,
      free() {
        group.removeFromParent();
        for (const g of owned) g.dispose();
        for (const m of loans) {
          m.removeFromParent();
          free.get(m.userData.key).push(m);
        }
      },
    };
  }
  return {
    build,
    get made() {
      return made;
    },
    // Keep a few spare batches of each kind and let the rest go.
    trim(keep = 6) {
      for (const shelf of free.values()) while (shelf.length > keep) shelf.shift().dispose();
    },
    dispose() {
      for (const shelf of free.values()) for (const m of shelf) m.dispose();
      free.clear();
    },
  };
}
