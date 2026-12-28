import * as T from 'three';

// Vans, trucks and buses, and the pickup. Each body is drawn as a plain box and
// then bent into shape: `form` maps box space onto the real surface, so windows,
// lamps, seams and handles laid on the box follow every curve of the panel
// under them. x is across, y up, z along with the nose at -l. Metres.
const { clamp, lerp, smoothstep } = T.MathUtils, PI = Math.PI;
const along = (list, u) => {
  let i = 1;
  while (i < list.length - 1 && u > list[i][0]) i++;
  const [a, p] = list[i - 1], [b, q] = list[i];
  return lerp(p, q, clamp((u - a) / (b - a), 0, 1));
};
// The same, eased between points so that panels meet without a crease.
const flow = (list, u) => {
  let i = 1;
  while (i < list.length - 1 && u > list[i][0]) i++;
  const at = (k) => list[clamp(k, 0, list.length - 1)], [x0, y0] = at(i - 1), [x1, y1] = at(i), t = clamp((u - x0) / (x1 - x0), 0, 1), h = x1 - x0;
  const slope = (k) => (k <= 0 || k >= list.length - 1 ? (at(k + (k <= 0 ? 1 : 0))[1] - at(k - (k <= 0 ? 0 : 1))[1]) / (at(k + (k <= 0 ? 1 : 0))[0] - at(k - (k <= 0 ? 0 : 1))[0]) : (at(k + 1)[1] - at(k - 1)[1]) / (at(k + 1)[0] - at(k - 1)[0]));
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * slope(i - 1) + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * slope(i);
};

// `fine` 1 is the close-up; 0 leaves out what cannot be seen from fifty metres.
function studio(attributes, PART, fine = 1) {
  const parts = [], seg = (n) => (fine ? n : Math.max(6, Math.round(n * 0.45)));
  const add = (part, color, g) => {
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    parts.push(attributes(g, PART[part], color));
  };
  const box = (part, color, x, y, z, w, h, d, r = 0.012) => add(part, color, rounded(w, h, d, fine ? Math.min(r, w * 0.45, h * 0.45, d * 0.45) : 0).translate(x, y, z));
  const tube = (part, color, points, r, n = 8, steps = 20) => (fine || r > 0.015) && add(part, color, new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))), seg(steps), r, fine ? n : 4));
  const drum = (part, color, x, y, z, r, len, axis = 'x', n = 32, r2 = r) => {
    const g = new T.CylinderGeometry(r, r2, len, seg(n));
    add(part, color, (axis === 'x' ? g.rotateZ(PI / 2) : axis === 'z' ? g.rotateX(PI / 2) : g).translate(x, y, z));
  };
  const lathe = (part, color, list, x, y, z, side, n = 44) => add(part, color, new T.LatheGeometry(list.map((p) => new T.Vector2(...p)), seg(n)).rotateZ((-side * PI) / 2).translate(x, y, z));
  // Tyre with shoulders and tread, a dished steel rim, hand holes and nuts.
  function wheel(x, z, r, side, { twin = false, color = 0xaab0b5, wide = 0.27 } = {}) {
    const t = wide / 2, rim = r * 0.58;
    const tyre = (at) => {
      lathe('trim', 0x0e0e0f, [[rim, -t], [r * 0.8, -t * 1.04], [r * 0.95, -t * 0.94], [r, -t * 0.72], [r, t * 0.72], [r * 0.95, t * 0.94], [r * 0.8, t * 1.04], [rim, t]], at, r, z, side, 52);
      if (fine) for (let i = 0; i < 36; i++) for (const e of [-0.36, 0.36]) add('trim', 0x090909, new T.BoxGeometry(wide * 0.36, 0.012, r * 0.1).translate(e * wide * 0.7, r, 0).rotateX(((i + (e ? 0.5 : 0)) / 36) * PI * 2).translate(at, r, z));
    };
    tyre(x);
    if (twin) tyre(x - side * wide * 1.18);
    const out = x + side * t, dish = twin ? 0.15 : 0.04;
    lathe('chrome', color, [[rim * 1.03, 0.012], [rim, 0.02], [rim * 0.93, 0], [rim * 0.88, -dish], [rim * 0.5, -dish - 0.01], [rim * 0.44, -dish + 0.05], [rim * 0.34, -dish + 0.06], [rim * 0.3, -dish + 0.12], [0, -dish + 0.13]].reverse(), out, r, z, side, 48);
    for (let i = 0; i < 10; i++) {
      if (!fine) break;
      const a = (i / 10) * PI * 2, c = Math.cos(a), s = Math.sin(a);
      drum('trim', 0x141516, out - side * (dish - 0.004), r + s * rim * 0.7, z + c * rim * 0.7, rim * 0.085, 0.006, 'x', 14);
      drum('chrome', 0xc8ccd0, out - side * (dish - 0.05), r + Math.sin(a + 0.31) * rim * 0.4, z + Math.cos(a + 0.31) * rim * 0.4, 0.014, 0.03, 'x', 6);
    }
  }
  return { parts, add, box, tube, drum, lathe, wheel, fine };
}
// A box with rounded edges and enough rows for a bend.
export function rounded(w, h, d, r, nx = 1, ny = 1, nz = 1) {
  const cut = (len, n) => {
    if (!r) return Array.from({ length: n + 1 }, (_, i) => -len / 2 + (i / n) * len);
    const c = len / 2 - r, out = [-len / 2];
    for (let i = 0; i <= n; i++) out.push(-c + (i / n) * c * 2);
    return [...out, len / 2];
  };
  const X = cut(w, nx), Y = cut(h, ny), Z = cut(d, nz), p = [], n = [], idx = [], half = [w / 2 - r, h / 2 - r, d / 2 - r];
  const v = new T.Vector3(), k = new T.Vector3();
  const face = (A, B, make, flip, square) => {
    const start = p.length / 3;
    for (const a of A) for (const b of B) {
      v.set(...make(a, b));
      k.set(clamp(v.x, -half[0], half[0]), clamp(v.y, -half[1], half[1]), clamp(v.z, -half[2], half[2]));
      v.sub(k);
      // Flat faces keep their own normal; only the border turns.
      if (v.lengthSq() < 1e-12) v.fromArray(square);
      v.normalize();
      p.push(k.x + v.x * r, k.y + v.y * r, k.z + v.z * r);
      n.push(v.x, v.y, v.z);
    }
    for (let i = 0; i < A.length - 1; i++) for (let j = 0; j < B.length - 1; j++) {
      const a = start + i * B.length + j, b = a + B.length;
      idx.push(...(flip ? [a, a + 1, b, a + 1, b + 1, b] : [a, b, a + 1, a + 1, b, b + 1]));
    }
  };
  for (const s of [-1, 1]) {
    face(X, Y, (a, b) => [a, b, (s * d) / 2], s < 0, [0, 0, s]);
    face(Y, Z, (a, b) => [(s * w) / 2, a, b], s < 0, [s, 0, 0]);
    face(Z, X, (a, b) => [b, (s * h) / 2, a], s < 0, [0, s, 0]);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  g.setIndex(idx);
  return g;
}

/* A sheet-metal body. `nose` and `tail`: z of the front and back faces by height.
   `wide`: half-width by height; `plan`: how far the front rounds off towards the
   sides. `arches`: [z, radius]. Returns helpers that draw on its skin. */
function shell(k, { nose, tail, wide, plan = 0.12, back = 0.05, bottom, top, edge = 0.09, arches = [], axle = 0.36, taper = () => 1, cell: asked = 0.06, paint = 'paint', color = 0xffffff }) {
  const cell = k.fine ? asked : asked * 2.6;
  const over = (y) => 1 - Math.sqrt(Math.max(0, 1 - clamp((y - (top - edge * 1.6)) / (edge * 1.6), 0, 1) ** 2));
  const F = (y) => flow(nose, y) + edge * over(y), B = (y) => flow(tail, y) - edge * over(y), W = (y) => flow(wide, y);
  // Where the sides hand over to the front and back faces.
  const F1 = (y) => F(y) + plan * 0.85, B1 = (y) => B(y) - back * 0.4;
  // Skin points. `u` across the front runs -1..1; along the side z is real.
  const side = (s, z, y, out = 0) => {
    const f = F(y), b = B(y), w = W(y), corner = 0.24, rear = 0.12;
    let x = w * taper(z), zz = clamp(z, f, b);
    const a = clamp((f + corner - zz) / corner, 0, 1), c = clamp((zz - b + rear) / rear, 0, 1);
    x -= plan * a * a + back * c * c;
    x -= edge * 1.3 * over(y);
    return [s * (x + out), y, zz];
  };
  const front = (u, y, out = 0) => {
    const w = side(1, F1(y), y)[0], x = u * w, q = Math.abs(u) ** 3.2;
    return [x, y, F(y) + plan * 0.85 * q - out];
  };
  const rearward = (u, y, out = 0) => {
    const w = side(1, B1(y), y)[0], x = u * w;
    return [x, y, B(y) - back * 0.4 * Math.abs(u) ** 5 + out];
  };
  function sheet(part, tint, A, C, make, flip, keep = () => true, near = 0) {
    const p = [], idx = [], n = C.length;
    for (const a of A) for (const c of C) p.push(...make(a, c));
    for (let i = 0; i < A.length - 1; i++) for (let j = 0; j < n - 1; j++) {
      if (!keep((A[i] + A[i + 1]) / 2, (C[j] + C[j + 1]) / 2)) continue;
      const a = i * n + j, b = a + n;
      idx.push(...(flip ? [a, a + 1, b, a + 1, b + 1, b] : [a, b, a + 1, a + 1, b, b + 1]));
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    k.add(part, tint, g);
  }
  const steps = (a, b, size) => Array.from({ length: Math.max(2, Math.ceil((b - a) / size) + 1) }, (_, i, l = Math.max(1, Math.ceil((b - a) / size))) => lerp(a, b, i / l));
  const R = (a) => a[1];
  const low = Math.min(...nose.map((p) => p[1])), high = Math.max(...tail.map((p) => p[1]));
  // Sides, with the grid drawn onto each wheel arch so the opening is round.
  const Y = steps(bottom, top, cell), Z = steps(low, high, cell);
  const e = 0.004, across = new T.Vector3(), upward = new T.Vector3(), at = new T.Vector3();
  for (const s of [-1, 1]) {
    const inside = (z, y, a) => (y > axle ? Math.hypot(z - a[0], y - axle) : Math.abs(z - a[0])) - R(a), p = [], n = [], idx = [], cuts = [(z, y) => z - F1(y) + 0.004, (z, y) => B1(y) + 0.004 - z, ...arches.map((a) => (z, y) => inside(z, y, a))], known = new Map();
    // One vertex per place on the panel, its normal taken from the surface itself.
    const vertex = ([z, y]) => {
      const key = Math.round(z * 4000) + ',' + Math.round(y * 4000);
      if (known.has(key)) return known.get(key);
      at.set(...side(s, z, y));
      across.set(...side(s, z + e, y)).sub(at);
      if (across.lengthSq() < 1e-10) across.set(...side(s, z - e, y)).sub(at).negate();
      upward.set(...side(s, z, Math.min(top, y + e))).sub(at);
      if (upward.lengthSq() < 1e-10) upward.set(...side(s, z, y - e)).sub(at).negate();
      across.cross(upward).normalize();
      if (across.x * s < 0) across.negate();
      p.push(at.x, at.y, at.z);
      n.push(across.x, across.y, across.z);
      known.set(key, p.length / 3 - 1);
      return p.length / 3 - 1;
    };
    for (let i = 0; i < Z.length - 1; i++) for (let j = 0; j < Y.length - 1; j++) {
      let poly = [[Z[i], Y[j]], [Z[i + 1], Y[j]], [Z[i + 1], Y[j + 1]], [Z[i], Y[j + 1]]];
      // Cut the ends and the openings exactly.
      for (const cut of cuts) {
        const next = [];
        poly.forEach((u, q) => {
          const v = poly[(q + 1) % poly.length], x = cut(...u), y = cut(...v);
          if (x >= 0) next.push(u);
          if (x >= 0 !== y >= 0) next.push([lerp(u[0], v[0], x / (x - y)), lerp(u[1], v[1], x / (x - y))]);
        });
        poly = next;
        if (poly.length < 3) break;
      }
      const ids = poly.map(vertex);
      for (let q = 1; q + 1 < ids.length; q++) idx.push(...(s < 0 ? [ids[0], ids[q], ids[q + 1]] : [ids[0], ids[q + 1], ids[q]]));
    }
    const skin = new T.BufferGeometry();
    skin.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    skin.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
    skin.setIndex(idx);
    k.add(paint, color, skin);
    // Rolled lips and dark liners.
    for (const a of arches) {
      const ring = (r, out, n = 28) => Array.from({ length: n + 1 }, (_, i) => { const q = PI * (i / n); return side(s, a[0] - Math.cos(q) * r, Math.max(bottom, axle + Math.sin(q) * r), out); });
      k.tube('trim', 0x101113, ring(R(a), 0.002), 0.018, 8, 40);
      const p = [], idx = [], arc = ring(R(a) + 0.005, 0);
      arc.forEach(([x, y, z], i) => {
        p.push(x, y, z, s * (Math.abs(x) - 0.5), y, z);
        if (i) idx.push(...[i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1]);
      });
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
      g.setIndex([...idx, ...idx.slice().reverse()]);
      g.computeVertexNormals();
      k.add('trim', 0x060607, g);
    }
  }
  const U = Array.from({ length: k.fine ? 25 : 11 }, (_, i) => -1 + i / (k.fine ? 12 : 5));
  const FY = steps(bottom, top, cell * 0.8);
  sheet(paint, color, U, FY, (u, y) => front(u, y), true);
  sheet(paint, color, U, FY, (u, y) => rearward(u, y), false);
  // Roof, crowned, and closed down onto the sides and ends.
  const V = Array.from({ length: k.fine ? 17 : 7 }, (_, i) => -1 + i / (k.fine ? 8 : 3)), RZ = steps(0, 1, (cell * 2.4) / (B(top) - F(top)));
  sheet(paint, color, RZ, V, (r, v) => {
    const z = lerp(front(v, top)[2], rearward(v, top)[2], r), end = clamp(Math.min(z - F(top), B(top) - z) / 0.5, 0, 1), x = r === 0 ? front(1, top)[0] : r === 1 ? rearward(1, top)[0] : side(1, z, top)[0];
    return [x * v, top + 0.035 * (1 - v * v) * Math.sin((end * PI) / 2), z];
  }, false);

  // A panel of any outline laid on the skin. `outline` is in (across, up).
  function decal(part, tint, on, outline, out = 0.006, grid = 0.07) {
    if (!k.fine) (grid *= 2.4), (out *= 2);
    const shape = new T.Shape(outline.map((p) => new T.Vector2(...p))), xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    // Rows of the outline are resampled so that the sheet can follow the curve.
    const rows = Math.max(k.fine ? 8 : 3, Math.ceil((y1 - y0) / grid)), cols = Math.max(4, Math.ceil((x1 - x0) / grid)), pts = shape.getPoints();
    const span = (y) => {
      const hits = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) hits.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x));
      }
      return hits.length > 1 ? [Math.min(...hits), Math.max(...hits)] : [(x0 + x1) / 2, (x0 + x1) / 2];
    };
    const A = Array.from({ length: cols + 1 }, (_, i) => i / cols), C = Array.from({ length: rows + 1 }, (_, i) => lerp(y0 + 1e-4, y1 - 1e-4, i / rows));
    sheet(part, tint, A, C, (t, y) => { const [a, b] = span(y); return on(lerp(a, b, t), y, out); }, false);
    // The sheet may face either way; both sides are drawn from the outside only.
    const last = k.parts.at(-1), { position: P, normal: M } = last.attributes, c = [P.getX(0), P.getZ(0)];
    const mid = Math.floor(P.count / 2), facing = on === front ? -M.getZ(mid) : on === rearward ? M.getZ(mid) : M.getX(mid) * Math.sign(P.getX(mid) || c[0]);
    if (facing < 0) {
      const I = last.index;
      for (let i = 0; i < I.count; i += 3) { const q = I.getX(i); I.setX(i, I.getX(i + 1)); I.setX(i + 1, q); }
      for (let i = 0; i < M.count; i++) M.setXYZ(i, -M.getX(i), -M.getY(i), -M.getZ(i));
    }
  }
  const round = (x0, y0, x1, y1, r = 0.05, lean0 = 0, lean1 = 0) => {
    const out = [];
    [[x0 + r, y0 + r, PI], [x1 - r, y0 + r, PI * 1.5], [x1 - r + lean1, y1 - r, 0], [x0 + r + lean0, y1 - r, PI / 2]].forEach(([x, y, a]) => {
      for (let q = 0; q <= 5; q++) out.push([x + Math.cos(a + (q / 5) * (PI / 2)) * r, y + Math.sin(a + (q / 5) * (PI / 2)) * r]);
    });
    return out;
  };
  const S = (s) => (z, y, out) => side(s, z, y, out);
  // A window: rubber first, then glass a shade proud of it.
  const window_ = (on, x0, y0, x1, y1, r = 0.06, l0 = 0, l1 = 0) => {
    decal('trim', 0x0a0b0c, on, round(x0 - 0.03, y0 - 0.03, x1 + 0.03, y1 + 0.03, r + 0.02, l0, l1), 0.005);
    decal('glass', 0x10161a, on, round(x0, y0, x1, y1, r, l0, l1), 0.01);
  };
  const seam = (on, points, r = 0.0055, tint = 0x0a0a0b) => k.tube('trim', tint, points.slice(1).flatMap(([a, b], i) => Array.from({ length: 9 }, (_, q) => on(lerp(points[i][0], a, q / 8), lerp(points[i][1], b, q / 8), 0.001)).slice(i ? 1 : 0)), r, 5, points.length * 9);
  return { side, front, rearward, decal, round, window: window_, seam, S, F, B, W };
}
const mirror = (k, x, y, z, w, h, s) => {
  k.box('trim', 0x0d0e10, s * x, y, z, w, h, 0.13, 0.04);
  k.box('glass', 0x22282c, s * x, y, z + 0.068, w * 0.84, h * 0.88, 0.008, 0.003);
  k.tube('trim', 0x0d0e10, [[s * (x - w * 0.4), y + h * 0.3, z], [s * (x - w * 0.9), y + h * 0.36, z + 0.05], [s * (x - w * 1.4), y + h * 0.3, z + 0.1]], 0.016, 8, 12);
  k.tube('trim', 0x0d0e10, [[s * (x - w * 0.4), y - h * 0.34, z], [s * (x - w * 0.9), y - h * 0.38, z + 0.05], [s * (x - w * 1.4), y - h * 0.34, z + 0.1]], 0.016, 8, 12);
};
// A lamp unit let into the front: black bezel, chrome bowl, bright elements.
const headlamp = (body, outline, on = body.front, inset = 0.16) => {
  const cx = outline.reduce((a, p) => a + p[0], 0) / outline.length, cy = outline.reduce((a, p) => a + p[1], 0) / outline.length, grow = (f) => outline.map(([x, y]) => [cx + (x - cx) * f, cy + (y - cy) * f]);
  body.decal('trim', 0x090a0b, on, grow(1.12), 0.006, 0.04);
  body.decal('chrome', 0x9aa0a5, on, grow(1), 0.01, 0.04);
  body.decal('head', 0xffffff, on, grow(1 - inset * 1.6), 0.016, 0.04);
};

const make = {
  Van(k) {
    const size = { w: 1.02, l: 2.95, h: 2.58 };
    const b = shell(k, {
      nose: [[0.3, -2.78], [0.42, -2.9], [0.75, -2.93], [0.98, -2.86], [1.13, -2.62], [1.24, -2.3], [1.36, -2.02], [1.6, -1.8], [2.0, -1.47], [2.3, -1.2], [2.45, -0.94], [2.54, -0.6]],
      tail: [[0.3, 2.84], [0.5, 2.92], [1.3, 2.93], [2.3, 2.86], [2.54, 2.78]],
      wide: [[0.3, 0.95], [0.5, 0.99], [1.05, 1.005], [1.4, 0.985], [2.2, 0.9], [2.54, 0.85]],
      bottom: 0.3, top: 2.54, edge: 0.11, plan: 0.17, arches: [[-1.86, 0.43], [1.75, 0.43]], axle: 0.36,
      taper: (z) => 1 - 0.07 * smoothstep(-z, 1.7, 2.9),
    });
    b.window(b.front, -0.9, 1.4, 0.9, 2.26, 0.1);
    for (const s of [-1, 1]) {
      const on = b.S(s);
      b.window(on, -1.62, 1.4, -0.62, 2.12, 0.07, 0.42, 0);
      b.seam(on, [[-0.5, 0.42], [-0.5, 1.2], [-0.52, 2.2], [-0.8, 2.3], [-1.1, 2.26]]);
      b.seam(on, [[-1.42, 0.92], [-1.52, 1.2], [-1.66, 1.38]]);
      b.seam(on, [[-1.4, 0.4], [-0.5, 0.38]]);
      if (s > 0) {
        b.seam(on, [[-0.4, 0.42], [-0.4, 2.3], [0.9, 2.3], [0.9, 0.42]]);
        b.seam(on, [[0.95, 1.42], [2.7, 1.42]], 0.014, 0x1a1b1d);
        b.window(on, -0.24, 1.44, 0.78, 2.12, 0.07);
      }
      b.seam(on, [[-0.3, 1.3], [1.2, 1.3], [2.8, 1.3]], 0.006, 0x2a2c2e);
      b.decal('trim', 0x121315, on, b.round(-1.36, 0.56, 1.25, 0.72, 0.04), 0.014);
      b.decal('trim', 0x121315, on, b.round(2.22, 0.56, 2.84, 0.72, 0.04), 0.014);
      const h = on(-0.66, 1.18, 0.02);
      k.box('trim', 0x0d0e10, h[0], h[1], h[2], 0.035, 0.045, 0.2, 0.014);
      mirror(k, 1.17, 1.52, -1.62, 0.2, 0.34, s);
      headlamp(b, [[0.66, 0.84], [0.98, 0.86], [0.99, 1.14], [0.86, 1.13], [0.68, 1.02]].map(([x, y]) => [s * x, y]));
      b.decal('tail', 0xff2010, b.rearward, b.round(s > 0 ? 0.86 : -0.985, 0.85, s > 0 ? 0.985 : -0.86, 1.6, 0.03), 0.018);
      b.window(b.rearward, s > 0 ? 0.08 : -0.78, 1.5, s > 0 ? 0.78 : -0.08, 2.2, 0.06);
      b.seam(b.rearward, [[s * 0.84, 0.5], [s * 0.86, 1.4], [s * 0.84, 2.36], [0, 2.4]]);
      for (const y of [0.75, 1.45, 2.2]) k.box('trim', 0x0d0e10, s * 0.93, y, 2.9, 0.07, 0.07, 0.07, 0.02);
      k.wheel(s * 0.87, -1.86, 0.36, s, { wide: 0.24, color: 0x9da2a6 });
      k.wheel(s * 0.87, 1.75, 0.36, s, { wide: 0.24, color: 0x9da2a6 });
    }
    b.seam(b.rearward, [[0, 0.5], [0, 2.4]]);
    b.decal('trim', 0x101113, b.front, b.round(-0.6, 0.72, 0.6, 1.0, 0.07), 0.012);
    for (let i = 0; i < 4; i++) { const y = 0.77 + i * 0.06; k.tube('chrome', 0x8f9498, [-0.54, -0.27, 0, 0.27, 0.54].map((u) => b.front(u, y, 0.02)), 0.009, 6, 20); }
    b.decal('trim', 0x141517, b.front, b.round(-0.98, 0.32, 0.98, 0.62, 0.05), 0.02);
    b.decal('trim', 0x060606, b.front, b.round(-0.5, 0.38, 0.5, 0.54, 0.04), 0.026);
    b.decal('white', 0xd8d4c4, b.front, b.round(-0.27, 0.6, 0.27, 0.71, 0.01), 0.03);
    b.decal('trim', 0x141517, b.rearward, b.round(-0.98, 0.32, 0.98, 0.58, 0.05), 0.05);
    b.decal('white', 0xd8d4c4, b.rearward, b.round(-0.52, 1.02, -0.04, 1.14, 0.01), 0.014);
    for (const s of [-1, 1]) k.tube('trim', 0x0a0a0b, [b.front(s * 0.1, 1.38, 0.03), b.front(s * 0.4, 1.46, 0.03), b.front(s * 0.74, 1.5, 0.03)], 0.011, 6, 14);
    k.box('trim', 0x0a0a0b, 0, 0.34, 0, 1.7, 0.2, 5.2, 0.02);
    return size;
  },
  'Box Truck'(k) {
    const size = { w: 1.24, l: 4.1, h: 3.45 };
    const b = shell(k, {
      nose: [[0.5, -3.96], [0.7, -4.05], [1.1, -4.07], [1.35, -4.02], [1.6, -3.93], [2.1, -3.68], [2.42, -3.46], [2.54, -3.28]],
      tail: [[0.5, -2.1], [2.54, -2.1]], wide: [[0.5, 1.0], [0.9, 1.04], [1.4, 1.04], [2.1, 0.99], [2.54, 0.93]],
      bottom: 0.5, top: 2.54, edge: 0.13, plan: 0.15, arches: [[-3.1, 0.52]], axle: 0.45,
    });
    b.window(b.front, -0.92, 1.42, 0.92, 2.2, 0.1);
    b.decal('trim', 0x0f1012, b.front, b.round(-0.66, 0.98, 0.66, 1.24, 0.05), 0.012);
    for (let i = 0; i < 4; i++) k.tube('chrome', 0xa5aaae, [-0.6, -0.3, 0, 0.3, 0.6].map((u) => b.front(u, 1.02 + i * 0.06, 0.022)), 0.011, 6, 20);
    for (const s of [-1, 1]) {
      const on = b.S(s);
      b.window(on, -3.52, 1.42, -2.56, 2.18, 0.07, 0.26, 0);
      b.seam(on, [[-3.62, 0.96], [-3.66, 1.36], [-3.3, 2.26], [-2.46, 2.3], [-2.46, 0.56]]);
      const h = on(-2.62, 1.26, 0.02);
      k.box('trim', 0x0d0e10, h[0], h[1], h[2], 0.035, 0.05, 0.2, 0.014);
      headlamp(b, [[0.72, 0.84], [1.0, 0.86], [1.0, 1.16], [0.76, 1.14]].map(([x, y]) => [s * x, y]));
      b.decal('white', 0xc06a14, on, b.round(-3.98, 0.98, -3.84, 1.14, 0.02), 0.014);
      mirror(k, 1.32, 1.86, -3.68, 0.22, 0.5, s);
      k.box('trim', 0x18191b, s * 0.86, 0.5, -2.66, 0.3, 0.06, 0.5, 0.02);
      k.wheel(s * 0.92, -3.1, 0.45, s, { wide: 0.27 });
      k.wheel(s * 1.02, 2.25, 0.45, s, { wide: 0.25, twin: true });
      k.drum('chrome', 0xb6bbbf, s * 0.82, 0.72, -1.1, 0.27, 1.1, 'z');
      k.box('trim', 0x17191b, s * 0.96, 0.72, 0.3, 0.46, 0.44, 0.9, 0.03);
      k.box('trim', 0x0b0b0c, s * 1.0, 0.55, 2.92, 0.5, 0.62, 0.02, 0.004);
      k.box('tail', 0xff2010, s * 0.98, 0.74, 4.09, 0.3, 0.12, 0.03, 0.012);
      k.box('white', 0xc06a14, s * 0.7, 0.74, 4.09, 0.16, 0.12, 0.03, 0.012);
      cargo.side(k, s, 1.2, 1.02, 3.36, -1.95, 4.05, 12);
    }
    b.decal('trim', 0x151618, b.front, b.round(-1, 0.52, 1, 0.8, 0.05), 0.05);
    b.decal('white', 0xd8d4c4, b.front, b.round(-0.27, 0.6, 0.27, 0.72, 0.01), 0.062);
    cargo.shell(k, 1.2, 1.02, 3.36, -1.95, 4.05);
    cargo.shutter(k, 1.2, 1.02, 3.36, 4.05);
    k.box('trim', 0x17191b, 0, 0.6, 4.08, 2.3, 0.1, 0.12, 0.02);
    for (const s of [-1, 1]) k.box('trim', 0x141517, s * 0.42, 0.82, 0.9, 0.1, 0.24, 6.2, 0.01);
    k.drum('trim', 0x141517, 0, 0.45, 2.25, 0.16, 1.8, 'x', 20);
    // Refrigeration unit over the cab.
    k.box('white', 0xdadcd9, 0, 2.94, -2.26, 1.7, 0.66, 0.6, 0.06);
    for (let i = 0; i < 8; i++) k.box('trim', 0x1c1e20, 0, 2.72 + i * 0.062, -2.565, 1.3, 0.02, 0.02, 0.004);
    return size;
  },
  Semi(k) {
    const size = { w: 1.28, l: 8.6, h: 4.02 };
    // A high-roofed tractor unit, then thirteen metres of trailer.
    const b = shell(k, {
      nose: [[0.42, -8.48], [0.7, -8.58], [1.2, -8.6], [1.7, -8.55], [2.5, -8.42], [2.95, -8.3], [3.25, -8.06], [3.6, -7.62], [3.86, -7.1]],
      tail: [[0.42, -6.42], [3.86, -6.42]], wide: [[0.42, 1.16], [0.9, 1.2], [1.6, 1.22], [2.7, 1.2], [3.3, 1.12], [3.86, 1.0]],
      bottom: 0.42, top: 3.86, edge: 0.16, plan: 0.2, arches: [[-7.32, 0.62]], axle: 0.52, cell: 0.06,
    });
    b.window(b.front, -0.94, 1.86, 0.94, 2.72, 0.1);
    b.decal('trim', 0x0d0e10, b.front, b.round(-0.86, 2.8, 0.86, 2.94, 0.05), 0.09);
    b.decal('trim', 0x0f1012, b.front, b.round(-0.72, 0.98, 0.72, 1.72, 0.08), 0.012);
    for (let i = 0; i < 7; i++) k.tube('chrome', 0xb4b9bd, [-0.66, -0.33, 0, 0.33, 0.66].map((u) => b.front(u, 1.06 + i * 0.096, 0.026)), 0.02, 8, 20);
    b.decal('trim', 0x141517, b.front, b.round(-0.7, 0.5, 0.7, 0.82, 0.05), 0.012);
    b.decal('white', 0xd8d4c4, b.front, b.round(-0.24, 0.84, 0.24, 0.95, 0.01), 0.02);
    for (const s of [-1, 1]) {
      const on = b.S(s);
      b.window(on, -8.16, 1.86, -7.3, 2.62, 0.07, 0.14, 0);
      b.seam(on, [[-8.34, 1.2], [-8.36, 1.78], [-8.16, 2.72], [-7.16, 2.76], [-7.14, 1.3]]);
      b.seam(on, [[-7.0, 0.6], [-7.0, 3.5]], 0.007);
      const h = on(-7.3, 1.6, 0.02);
      k.box('trim', 0x0d0e10, h[0], h[1], h[2], 0.035, 0.05, 0.22, 0.014);
      headlamp(b, [[0.74, 0.62], [0.98, 0.64], [1.0, 0.98], [0.86, 1.0], [0.76, 0.84]].map(([x, y]) => [s * x, y]));
      b.decal('head', 0xffffff, b.front, b.round(s > 0 ? 0.4 : -0.52, 3.12, s > 0 ? 0.52 : -0.4, 3.18, 0.015), 0.02);
      mirror(k, 1.44, 2.3, -8.12, 0.24, 0.72, s);
      // Steps, tank, fairing and tractor wheels.
      for (let i = 0; i < 3; i++) k.box('trim', 0x1a1c1e, s * 1.12, 0.5 + i * 0.32, -8.0 + i * 0.03, 0.2, 0.05, 0.42, 0.012);
      k.drum('chrome', 0xbdc2c6, s * 0.9, 0.78, -5.95, 0.32, 1.1, 'z', 40);
      for (const z of [-6.32, -5.58]) k.drum('trim', 0x1b1d1f, s * 0.9, 0.78, z, 0.33, 0.05, 'z', 40);
      k.wheel(s * 1.06, -7.32, 0.52, s, { wide: 0.31 });
      for (const z of [-4.75, -3.45]) k.wheel(s * 1.1, z, 0.52, s, { wide: 0.29, twin: true });
      for (const z of [4.9, 6.1, 7.3]) k.wheel(s * 1.12, z, 0.5, s, { wide: 0.34 });
      k.box('trim', 0x0b0b0c, s * 1.02, 1.12, -4.1, 0.6, 0.03, 2.5, 0.01);
      for (const z of [-2.8, 7.95]) k.box('trim', 0x0b0b0c, s * 1.0, 0.72, z, 0.62, 0.72, 0.02, 0.004);
      // Landing legs, side guards, lamps and the ribbed flank.
      k.box('trim', 0x3a3d40, s * 0.82, 0.82, -1.9, 0.13, 0.9, 0.13, 0.02);
      k.box('trim', 0x3a3d40, s * 0.82, 0.36, -1.9, 0.26, 0.04, 0.26, 0.01);
      for (const y of [0.62, 0.92]) k.box('chrome', 0xa4a9ad, s * 1.2, y, 1.4, 0.03, 0.11, 5.6, 0.01);
      for (let i = 0; i < 5; i++) k.box('trim', 0x2a2c2e, s * 1.16, 0.84, -1.2 + i * 1.3, 0.05, 0.62, 0.05, 0.01);
      for (let i = 0; i < 7; i++) k.box('white', 0xc06a14, s * 1.29, 1.24, -3.7 + i * 1.95, 0.02, 0.05, 0.12, 0.006);
      k.box('tail', 0xff2010, s * 0.98, 0.98, 8.58, 0.44, 0.13, 0.04, 0.014);
      k.box('white', 0xc06a14, s * 0.62, 0.98, 8.58, 0.2, 0.13, 0.04, 0.014);
      cargo.side(k, s, 1.27, 1.16, 3.98, -4.95, 8.55, 26);
    }
    cargo.shell(k, 1.27, 1.16, 3.98, -4.95, 8.55);
    cargo.doors(k, 1.27, 1.16, 3.98, 8.55);
    k.box('trim', 0x24272a, 0, 0.62, 8.5, 2.3, 0.13, 0.1, 0.02);
    for (const s of [-1, 1]) {
      k.box('trim', 0x24272a, s * 0.6, 0.86, 8.46, 0.07, 0.4, 0.07, 0.01);
      k.box('trim', 0x1b1d1f, s * 0.42, 0.98, -3.9, 0.1, 0.26, 5.4, 0.01);
      k.tube('trim', s < 0 ? 0x8a1a16 : 0x1b4f8a, [[s * 0.2, 1.7, -6.38], [s * 0.3, 1.35, -6.0], [s * 0.22, 1.3, -5.5], [s * 0.2, 1.6, -4.98]], 0.016, 8, 30);
    }
    k.drum('trim', 0x17191b, 0, 1.12, -4.1, 0.5, 0.08, 'y', 36);
    k.box('trim', 0x26292c, 0, 0.98, 6.1, 1.1, 0.24, 4.6, 0.02);
    for (const z of [4.9, 6.1, 7.3]) k.drum('trim', 0x17191b, 0, 0.5, z, 0.09, 2, 'x', 16);
    k.box('trim', 0x141517, 0, 0.8, -5.4, 1.3, 0.3, 2.2, 0.02);
    return size;
  },
  Bus(k) {
    const size = { w: 1.27, l: 6, h: 3.1 };
    const b = shell(k, {
      nose: [[0.34, -5.92], [0.6, -5.98], [1.2, -5.99], [2.2, -5.9], [2.75, -5.78], [2.98, -5.6]],
      tail: [[0.34, 5.9], [1.2, 5.98], [2.6, 5.9], [2.98, 5.74]], wide: [[0.34, 1.22], [0.8, 1.255], [1.6, 1.255], [2.6, 1.21], [2.98, 1.13]],
      bottom: 0.34, top: 2.98, edge: 0.16, plan: 0.2, back: 0.14, arches: [[-3.4, 0.56], [2.7, 0.56]], axle: 0.48, cell: 0.06,
    });
    b.decal('trim', 0x0a0b0c, b.front, b.round(-0.99, 1.02, 0.99, 2.86, 0.14), 0.006);
    b.decal('glass', 0x10161a, b.front, b.round(-0.95, 1.08, 0.95, 2.46, 0.1), 0.012);
    // Destination board: amber dots, legible as a line of light.
    b.decal('trim', 0x050505, b.front, b.round(-0.8, 2.52, 0.8, 2.8, 0.03), 0.014);
    for (let i = 0; i < 26; i++) for (let j = 0; j < 5; j++) if (k.fine && (i * 7 + j * 3 + ((i * j) % 5)) % 3) { const p = b.front(-0.68 + i * 0.054, 2.58 + j * 0.04, 0.02); k.box('white', 0xffa028, p[0], p[1], p[2], 0.03, 0.026, 0.006, 0.002); }
    for (const s of [-1, 1]) {
      const on = b.S(s);
      b.decal('trim', 0x0a0b0c, on, b.round(-5.5, 1.2, 5.5, 2.62, 0.12), 0.006, 0.3);
      for (let i = 0; i < 8; i++) if (!(s > 0 && (i === 0 || i === 4))) b.decal('glass', 0x10161a, on, b.round(-5.38 + i * 1.36, 1.28, -4.1 + i * 1.36, 2.54, 0.06), 0.012);
      // Double doors on the kerb side.
      if (s > 0) for (const z of [-5.34, 0.1]) {
        b.decal('trim', 0x0a0b0c, on, b.round(z, 0.44, z + 1.2, 2.6, 0.05), 0.013);
        for (const e of [0.04, 0.62]) b.decal('glass', 0x10161a, on, b.round(z + e, 0.56, z + e + 0.54, 2.52, 0.04), 0.018);
      }
      b.seam(on, [[-5.6, 1.0], [0, 1.0], [5.7, 1.0]], 0.008, 0x2a2c2e);
      for (let i = 0; i < 6; i++) b.seam(on, [[-2.6 + i * 0.86, 0.4], [-2.6 + i * 0.86, 0.98]], 0.005, 0x2a2c2e);
      headlamp(b, [[0.74, 0.66], [0.97, 0.68], [0.98, 0.94], [0.76, 0.92]].map(([x, y]) => [s * x, y]));
      b.decal('tail', 0xff2010, b.rearward, b.round(s > 0 ? 0.84 : -0.97, 0.78, s > 0 ? 0.97 : -0.84, 1.42, 0.03), 0.018);
      b.decal('tail', 0xff2010, b.rearward, b.round(s > 0 ? 0.72 : -0.96, 2.74, s > 0 ? 0.96 : -0.72, 2.8, 0.02), 0.018);
      k.tube('trim', 0x0d0e10, [[s * 1.1, 2.7, -5.8], [s * 1.3, 2.62, -6.02], [s * 1.36, 2.36, -6.08]], 0.028, 8, 16);
      k.box('trim', 0x0d0e10, s * 1.36, 2.14, -6.06, 0.22, 0.42, 0.12, 0.04);
      k.box('glass', 0x22282c, s * 1.36, 2.14, -5.995, 0.18, 0.36, 0.008, 0.003);
      k.wheel(s * 1.09, -3.4, 0.48, s, { wide: 0.29 });
      k.wheel(s * 1.09, 2.7, 0.48, s, { wide: 0.29, twin: true });
    }
    b.decal('trim', 0x141517, b.front, b.round(-0.98, 0.36, 0.98, 0.58, 0.05), 0.02);
    b.decal('white', 0xd8d4c4, b.front, b.round(-0.24, 0.62, 0.24, 0.74, 0.01), 0.016);
    b.window(b.rearward, -0.86, 1.72, 0.86, 2.6, 0.1);
    b.decal('trim', 0x101113, b.rearward, b.round(-0.74, 0.62, 0.74, 1.5, 0.05), 0.012);
    for (let i = 0; i < 9; i++) k.tube('trim', 0x25282a, [-0.7, 0, 0.7].map((u) => b.rearward(u, 0.7 + i * 0.085, 0.022)), 0.012, 6, 10);
    // Roof units.
    k.box('white', 0xd2d5d3, 0, 3.08, -2.2, 1.7, 0.2, 2.4, 0.07);
    k.box('white', 0xd2d5d3, 0, 3.08, 2.6, 1.7, 0.2, 2.9, 0.07);
    for (let i = 0; i < 4; i++) k.drum('trim', 0x1a1c1e, 0, 3.19, 1.7 + i * 0.62, 0.23, 0.02, 'y', 26);
    k.box('trim', 0x0a0a0b, 0, 0.4, 0, 2.1, 0.2, 11, 0.02);
    return size;
  },
};
// Load boxes: posts, rails, rivets, a roller shutter or a pair of doors.
const cargo = {
  shell(k, w, y0, y1, z0, z1) {
    const mid = (z0 + z1) / 2, len = z1 - z0;
    k.add('white', 0xdfe1de, rounded(w * 2 - 0.04, y1 - y0, len, 0.025, 4, 4, 14).translate(0, (y0 + y1) / 2, mid));
    for (const s of [-1, 1]) {
      for (const [y, h] of [[y0 + 0.05, 0.15], [y1 - 0.04, 0.1]]) k.box('chrome', 0xaab0b4, s * (w - 0.005), y, mid, 0.05, h, len + 0.03, 0.012);
      for (const z of [z0, z1]) k.box('chrome', 0xaab0b4, s * (w - 0.03), (y0 + y1) / 2, z, 0.1, y1 - y0, 0.08, 0.02);
      for (const e of [-0.4, 0.4]) k.box('tail', 0xff2010, s * 0.18 + e * 0, y1 - 0.05, z1 + 0.045, 0.1, 0.04, 0.02, 0.006);
      k.box('white', 0xc06a14, s * 0.9, y1 - 0.05, z0 - 0.045, 0.1, 0.04, 0.02, 0.006);
    }
  },
  side(k, s, w, y0, y1, z0, z1, n) {
    const mid = (y0 + y1) / 2 + 0.02, gap = (z1 - z0) / n;
    for (let i = 1; i < n; i++) {
      const z = z0 + i * gap;
      k.box('white', 0xc9ccc8, s * (w - 0.012), mid, z, 0.026, y1 - y0 - 0.26, 0.05, 0.01);
      if (k.fine) for (let q = 0; q < 9; q++) k.drum('chrome', 0x9ba0a4, s * (w + 0.002), y0 + 0.24 + (q / 8) * (y1 - y0 - 0.42), z, 0.008, 0.006, 'x', 6);
    }
  },
  shutter(k, w, y0, y1, z) {
    for (let i = 0; i < 9; i++) k.box('white', 0xd3d5d2, 0, y0 + 0.24 + i * ((y1 - y0 - 0.4) / 8.6), z + 0.01, w * 1.72, (y1 - y0 - 0.4) / 9, 0.03, 0.012);
    for (const s of [-1, 1]) k.box('chrome', 0xaab0b4, s * w * 0.9, (y0 + y1) / 2, z + 0.02, 0.08, y1 - y0 - 0.1, 0.06, 0.015);
    k.box('chrome', 0xaab0b4, 0, y1 - 0.08, z + 0.02, w * 1.9, 0.12, 0.06, 0.015);
    k.box('trim', 0x1c1e20, 0, y0 + 0.32, z + 0.04, 0.5, 0.05, 0.05, 0.015);
  },
  doors(k, w, y0, y1, z) {
    for (const s of [-1, 1]) {
      k.box('white', 0xd6d8d5, s * w * 0.48, (y0 + y1) / 2, z + 0.012, w * 0.93, y1 - y0 - 0.16, 0.035, 0.012);
      for (const x of [0.2, 0.62]) {
        k.drum('chrome', 0xb4b9bd, s * w * x, (y0 + y1) / 2, z + 0.055, 0.017, y1 - y0 - 0.12, 'y', 12);
        for (const y of [y0 + 0.12, y0 + 0.9, y1 - 0.5, y1 - 0.12]) k.box('chrome', 0x9ba0a4, s * w * x, y, z + 0.05, 0.09, 0.05, 0.05, 0.01);
        k.box('chrome', 0x9ba0a4, s * w * (x + 0.1), y0 + 0.95, z + 0.07, 0.3, 0.035, 0.02, 0.008);
      }
      for (let i = 0; i < 4; i++) k.box('trim', 0x2a2c2e, s * w * 0.96, y0 + 0.3 + i * 0.75, z + 0.03, 0.1, 0.09, 0.05, 0.01);
      for (let i = 0; i < 6; i++) k.box(i % 2 ? 'white' : 'tail', i % 2 ? 0xe8e8e4 : 0xff2010, s * (0.12 + i * 0.2), y0 + 0.03, z + 0.05, 0.19, 0.05, 0.01, 0.003);
    }
  },
};
export function lorry(name, attributes, PART, fine) {
  const k = studio(attributes, PART, fine), size = make[name](k);
  return { g: merge(k.parts), size };
}
function merge(parts) {
  let count = 0, tris = 0;
  for (const g of parts) (count += g.attributes.position.count), (tris += g.index.count);
  const out = new T.BufferGeometry(), index = new Uint32Array(tris);
  for (const [k, n] of [['position', 3], ['normal', 3], ['look', 4]]) {
    const a = new Float32Array(count * n);
    let at = 0;
    for (const g of parts) a.set(g.attributes[k].array, at), (at += g.attributes[k].array.length);
    out.setAttribute(k, new T.BufferAttribute(a, n));
  }
  let v = 0, i = 0;
  for (const g of parts) {
    for (let q = 0; q < g.index.count; q++) index[i++] = g.index.getX(q) + v;
    v += g.attributes.position.count;
    g.dispose();
  }
  out.setIndex(new T.BufferAttribute(index, 1));
  return out;
}

// --- The Tahoe, and the pickup made from it ---------------------------------------
// Its headlamps are plain dark glass in the scan. Light them.
// Each separate piece of glass is judged whole, so a colour never tears.
export function lens(g, part, spec) {
  if (part !== 2) return g;
  const { position: P, look } = g.attributes, I = g.index, up = Int32Array.from({ length: P.count }, (_, i) => i), known = new Map(), box = new Map();
  const root = (i) => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  for (let i = 0; i < P.count; i++) {
    const key = [P.getX(i), P.getY(i), P.getZ(i)].map((q) => Math.round(q * 1000)).join();
    if (known.has(key)) up[root(i)] = root(known.get(key));
    else known.set(key, i);
  }
  for (let i = 0; i < I.count; i += 3) for (const k of [1, 2]) up[root(I.getX(i + k))] = root(I.getX(i));
  for (let i = 0; i < P.count; i++) {
    const r = root(i), b = box.get(r) ?? { top: -9, near: 9, far: -9, in: 9 };
    box.set(r, b);
    b.top = Math.max(b.top, P.getY(i));
    b.near = Math.min(b.near, P.getZ(i));
    b.far = Math.max(b.far, P.getZ(i));
    b.in = Math.min(b.in, Math.abs(P.getX(i)));
  }
  for (let i = 0; i < P.count; i++) {
    const b = box.get(root(i));
    if (b.in < 0.4 || b.top > 1.42) continue;
    if (b.far < -spec.l * 0.7) look.setXYZW(i, 1, 1, 1, 3);
    else if (b.near > spec.l * 0.7) look.setXYZW(i, 1, 0.02, 0.01, 4);
  }
  return g;
}
const CAB = 0.98, BED = 2.27, RAIL = 1.19;
// Clip triangles to the outside of the space the load bed takes up.
function clip(g, inside) {
  const { position: P, normal: M, look: L } = g.attributes, p = [], n = [], l = [], I = g.index;
  const vert = (i) => [P.getX(i), P.getY(i), P.getZ(i), M.getX(i), M.getY(i), M.getZ(i), L.getX(i), L.getY(i), L.getZ(i), L.getW(i)];
  const mix = (a, b, t) => a.map((v, i) => (i === 9 ? v : v + (b[i] - v) * t));
  // Keep the part of a polygon where dist >= 0; hand back what was cut away.
  const split = (poly, dist) => {
    const keep = [], cut = [];
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length], x = dist(a), y = dist(b);
      (x >= 0 ? keep : cut).push(a);
      if (x >= 0 !== y >= 0) {
        const m = mix(a, b, x / (x - y));
        keep.push(m);
        cut.push(m);
      }
    });
    return [keep, cut];
  };
  const out = (poly) => {
    for (let i = 1; i + 1 < poly.length; i++) for (const v of [poly[0], poly[i], poly[i + 1]]) p.push(v[0], v[1], v[2]), n.push(v[3], v[4], v[5]), l.push(...v.slice(6));
  };
  for (let i = 0; i < I.count; i += 3) {
    let rest = [0, 1, 2].map((q) => vert(I.getX(i + q)));
    for (const plane of inside) {
      const [keep, cut] = split(rest, plane);
      if (keep.length > 2) out(keep);
      rest = cut;
      if (rest.length < 3) break;
    }
  }
  const r = new T.BufferGeometry();
  r.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  r.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  r.setAttribute('look', new T.Float32BufferAttribute(l, 4));
  r.setIndex([...Array(p.length / 3).keys()]);
  return r;
}
export function pickup(parts, attributes, PART) {
  const bins = new Map();
  for (const g of parts) {
    const { position: P, look } = g.attributes, I = g.index;
    if (look.getW(0) !== PART.paint && look.getW(0) !== PART.glass) continue;
    for (let i = 0; i < I.count; i++) {
      const a = I.getX(i), b = I.getX(i - (i % 3) + ((i + 1) % 3)), za = P.getZ(a), zb = P.getZ(b);
      if (za > CAB === zb > CAB) continue;
      const q = (CAB - za) / (zb - za), x = Math.abs(lerp(P.getX(a), P.getX(b), q)), y = lerp(P.getY(a), P.getY(b), q), k = Math.round(y / 0.035);
      if (y > 1.02) bins.set(k, Math.max(bins.get(k) ?? 0, x));
    }
  }
  // Bodies are convex up here, so the hull of the section is its outline.
  const half = [];
  for (const q of [[Math.max(...[...bins].filter(([k]) => k < 34).map((b) => b[1])), 1.02], ...[...bins].sort((a, b) => a[0] - b[0]).map(([k, x]) => [x, k * 0.035]), [0, Math.max(...bins.keys()) * 0.035]]) {
    while (half.length > 1) {
      const a = half.at(-2), b = half.at(-1);
      if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break;
      half.pop();
    }
    half.push(q);
  }
  half.pop();
  // Everything above the rail and behind the cab goes.
  const gone = [(v) => CAB - v[2], (v) => RAIL - v[1]];
  parts.forEach((g, i) => {
    g.computeBoundingBox();
    if (g.boundingBox.max.z > CAB && g.boundingBox.max.y > RAIL) {
      parts[i] = clip(g, gone);
      g.dispose();
    }
  });
  // And whatever of the cabin still stands in the bed.
  const load = [(v) => CAB - v[2], (v) => 0.72 - v[1], (v) => v[0] - 0.8, (v) => -v[0] - 0.8, (v) => v[2] - BED];
  parts.forEach((g, i) => {
    parts[i] = clip(g, load);
    g.dispose();
  });
  const k = studio(attributes, PART), w = 0.9;
  // The back of the cab is cut to the body's own cross-section there.
  const wall = new T.Shape([...half, ...half.slice().reverse().map(([x, y]) => [-x, y])].map((p) => new T.Vector2(...p)));
  k.add('paint', 0xffffff, new T.ExtrudeGeometry(wall, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3 }).translate(0, 0, CAB - 0.03));
  const pane = new T.Shape([[-0.6, 1.3], [0.6, 1.3], [0.52, 1.7], [-0.52, 1.7]].map((p) => new T.Vector2(...p)));
  k.add('glass', 0x10161a, new T.ExtrudeGeometry(pane, { depth: 0.012, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.006, bevelSegments: 2 }).translate(0, 0, CAB + 0.012));
  k.box('tail', 0xff2010, 0, 1.81, CAB + 0.02, 0.34, 0.035, 0.03, 0.01);
  // Bed: ribbed liner, inner walls, capped rails and arches.
  k.box('trim', 0x141517, 0, 0.72, (CAB + BED) / 2, w * 1.86, 0.05, BED - CAB, 0.01);
  for (let i = 0; i < 11; i++) k.box('trim', 0x1d1f21, -0.75 + i * 0.15, 0.755, (CAB + BED) / 2, 0.06, 0.03, BED - CAB - 0.06, 0.01);
  for (const s of [-1, 1]) {
    k.box('trim', 0x17181a, s * (w - 0.055), 0.96, (CAB + BED) / 2, 0.035, 0.48, BED - CAB, 0.01);
    k.box('trim', 0x0e0f10, s * (w - 0.015), RAIL + 0.012, (CAB + BED) / 2 + 0.02, 0.17, 0.045, BED - CAB + 0.06, 0.018);
    k.box('trim', 0x17181a, s * 0.7, 0.86, 1.62, 0.24, 0.28, 0.86, 0.1);
  }
  k.box('trim', 0x17181a, 0, 0.96, BED + 0.02, w * 1.8, 0.48, 0.04, 0.01);
  k.box('trim', 0x0e0f10, 0, RAIL + 0.012, BED + 0.06, w * 1.92, 0.045, 0.12, 0.018);
  k.box('trim', 0x17181a, 0, 0.98, CAB + 0.05, w * 1.8, 0.5, 0.04, 0.01);
  parts.push(...k.parts);
}
