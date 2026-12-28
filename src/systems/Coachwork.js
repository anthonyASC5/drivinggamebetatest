import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Bodies for the lot, lofted from a handful of measurements: a deck line, a
// roof, two wheel arches and how far the ends tuck in. Materials carry the same
// names as the modelled cars, so paint, lamps, glass and wrecks all just work.
// Lengths are metres along z with the nose at -l; deck heights are metres.
const { clamp, lerp, smoothstep } = T.MathUtils, PI = Math.PI;
export const shapes = {
  // deck: [z/l, y]... roof: screen base, roof front, roof rear, back glass base.
  Brawler: { deck: [[-1, 0.72], [-0.92, 0.84], [-0.3, 0.95], [0.4, 0.98], [0.94, 0.98], [1, 0.9]], roof: [-0.26, 0.02, 0.34, 0.66], arch: [-0.64, 0.62], r: 0.36, stripe: '#0d0e10', scoop: true, lamps: 'round', tuck: 0.88, spokes: 5 },
  Vanta: { deck: [[-1, 0.38], [-0.8, 0.58], [-0.42, 0.74], [0.2, 0.86], [0.8, 0.84], [1, 0.76]], roof: [-0.44, -0.06, 0.16, 0.78], arch: [-0.62, 0.6], r: 0.35, two: '#0b0c0e', lamps: 'blade', tuck: 0.8, wing: 0.2, spokes: 10, wide: 0.05 },
  Pixie: { deck: [[-1, 0.62], [-0.9, 0.84], [-0.46, 0.96], [0.9, 1.02], [1, 0.92]], roof: [-0.46, -0.14, 0.66, 0.94], arch: [-0.62, 0.64], r: 0.31, lamps: 'round', tuck: 0.84, spokes: 7 },
  Piebald: { deck: [[-1, 0.6], [-0.9, 0.8], [-0.34, 0.92], [0.5, 0.97], [0.95, 0.96], [1, 0.86]], roof: [-0.32, 0.0, 0.36, 0.76], arch: [-0.63, 0.61], r: 0.33, two: '#0d0e10', lamps: 'blade', tuck: 0.86, spokes: 6 },
  'Kestrel GT': { deck: [[-1, 0.5], [-0.88, 0.68], [-0.32, 0.84], [0.45, 0.94], [0.92, 0.92], [1, 0.84]], roof: [-0.3, 0.04, 0.32, 0.8], arch: [-0.62, 0.6], r: 0.35, lamps: 'blade', tuck: 0.82, wing: 0.34, spokes: 9, wide: 0.05 },
  Rallye: { deck: [[-1, 0.6], [-0.92, 0.82], [-0.38, 0.94], [0.5, 1.0], [0.96, 1.02], [1, 0.9]], roof: [-0.36, -0.06, 0.4, 0.68], arch: [-0.63, 0.61], r: 0.33, stripe: '#e8e9ea', lamps: 'block', tuck: 0.88, wing: 0.16, scoop: true, spokes: 5 },
  Mule: { deck: [[-1, 0.86], [-0.94, 1.06], [-0.42, 1.14], [1, 1.14]], roof: [-0.42, -0.2, 0.08, 0.14], arch: [-0.64, 0.58], r: 0.38, bed: 0.18, lamps: 'round', tuck: 0.93, sill: 0.36, spokes: 5 },
  Azure: { deck: [[-1, 0.46], [-0.84, 0.68], [-0.36, 0.84], [0.45, 0.92], [0.9, 0.88], [1, 0.78]], roof: [-0.34, 0.0, 0.26, 0.7], arch: [-0.62, 0.6], r: 0.34, lamps: 'blade', tuck: 0.8, spokes: 7, wide: 0.03 },
  Nightjar: { deck: [[-1, 0.98], [-0.95, 1.18], [-0.46, 1.26], [1, 1.24]], roof: [-0.46, -0.26, 0.2, 0.26], arch: [-0.64, 0.6], r: 0.42, bed: 0.3, lamps: 'block', tuck: 0.94, sill: 0.44, bars: true, spokes: 6 },
  Ember: { deck: [[-1, 0.42], [-0.82, 0.62], [-0.38, 0.8], [0.35, 0.9], [0.9, 0.9], [1, 0.8]], roof: [-0.36, -0.02, 0.2, 0.74], arch: [-0.62, 0.61], r: 0.34, stripe: '#0d0e10', lamps: 'blade', tuck: 0.79, wing: 0.12, spokes: 5, wide: 0.04 },
};
const looks = {
  Paint: [0xffffff, 0.3, 0.2], Trim: [0x0d0e10, 0.75, 0], Chrome: [0xc8ccd0, 0.14, 1], Interior: [0x17181b, 0.9, 0], Rubber: [0x101012, 0.9, 0], Rim: [0xb4b8bd, 0.26, 1],
  Glass: [0x6d7c80, 0.05, 0], Head: [0xffffff, 0.2, 0], Tail: [0xff1a12, 0.3, 0], Amber: [0xffa030, 0.4, 0],
};
const library = new Map();
function material(name) {
  if (!library.has(name)) {
    const [color, roughness, metalness] = looks[name] ?? [name.split(':')[1], 0.32, 0.25];
    const m = new T.MeshStandardMaterial({ name, color, roughness, metalness, side: T.DoubleSide });
    if (name === 'Glass') Object.assign(m, { transparent: true, opacity: 0.42, depthWrite: false });
    library.set(name, m);
  }
  return library.get(name);
}
const along = (list, u) => {
  let i = 1;
  while (i < list.length - 1 && u > list[i][0]) i++;
  const [a, p] = list[i - 1], [b, q] = list[i];
  return lerp(p, q, smoothstep(clamp((u - a) / (b - a), 0, 1), -0.15, 1.15));
};
export function coach(name, spec) {
  const c = shapes[name], { w, l, h } = spec, sill = c.sill ?? 0.2, [zf, zr] = c.arch.map((u) => u * l), R = c.r + 0.06;
  const root = new T.Group();
  const nodes = new Map();
  function put(node, m, g) {
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    for (const k of Object.keys(g.attributes)) if (!/^(position|normal)$/.test(k)) g.deleteAttribute(k);
    if (!nodes.has(node)) nodes.set(node, new Map());
    const parts = nodes.get(node);
    if (!parts.has(m)) parts.set(m, []);
    parts.get(m).push(g);
  }
  const box = (node, m, x, y, z, a, b, d, tilt = 0, turn = 0) => put(node, m, new T.BoxGeometry(a, b, d, 2, 2, 2).rotateX(tilt).rotateY(turn).translate(x, y, z));
  // Half-width of the body at z, bulged over the arches and tucked in at the ends.
  const half = (z) => {
    const u = Math.abs(z / l), end = u > 0.66 ? 1 - (1 - c.tuck) * ((u - 0.66) / 0.34) ** 2.4 : 1;
    const bulge = (c.wide ?? 0.02) * Math.max(Math.exp(-(((z - zf) / 0.42) ** 2)), Math.exp(-(((z - zr) / 0.46) ** 2)));
    return (w - 0.035) * end + bulge;
  };
  const deck = (z) => along(c.deck, z / l);
  const under = (z) => {
    let y = sill + 0.12 * smoothstep(Math.abs(z / l), 0.86, 1);
    for (const at of [zf, zr]) if (Math.abs(z - at) < R) y = Math.max(y, c.r + Math.sqrt(R * R - (z - at) ** 2));
    return y;
  };
  // Loft: rows along z, each a half ring mirrored across the middle.
  function loft(rows, ring, choose, node) {
    const p = [], n = ring(rows[0]).length, index = new Map();
    for (const z of rows) for (const [x, y, at = z] of ring(z)) p.push(x, y, at);
    for (const s of [1, -1]) {
      const g = new T.BufferGeometry(), at = Float32Array.from(p);
      if (s < 0) for (let i = 0; i < at.length; i += 3) at[i] *= -1;
      g.setAttribute('position', new T.BufferAttribute(at, 3));
      index.clear();
      const all = [];
      for (let r = 0; r < rows.length - 1; r++) for (let j = 0; j < n - 1; j++) {
        const a = r * n + j, b = a + n, quad = s > 0 ? [a, a + 1, b, a + 1, b + 1, b] : [a, b, a + 1, a + 1, b, b + 1];
        const m = choose((rows[r] + rows[r + 1]) / 2, j, Math.abs(p[a * 3]));
        if (!m) continue;
        if (!index.has(m)) index.set(m, []);
        index.get(m).push(...quad);
        all.push(...quad);
      }
      g.setIndex(all);
      g.computeVertexNormals();
      // The centre seam faces straight up so that the halves meet unseen.
      const N = g.attributes.normal;
      for (let r = 0; r < rows.length; r++) {
        const i = r * n + n - 1, y = N.getY(i), z = N.getZ(i), q = Math.hypot(y, z) || 1;
        N.setXYZ(i, 0, y / q, z / q);
      }
      for (const [m, ids] of index) put(node, m, g.clone().setIndex(ids));
    }
  }
  const SIDE = 14, TOP = 12, rows = new Set();
  for (let i = 0; i <= 96; i++) rows.add(+(((i / 48) - 1) * l).toFixed(4));
  for (const at of [zf, zr]) for (const e of [-R, R]) for (const q of [-0.004, 0.004]) rows.add(+(at + e + q).toFixed(4));
  if (c.bed) for (const q of [0, 0.05]) rows.add(+(c.bed * l + q).toFixed(4));
  const body = [...rows].filter((z) => Math.abs(z) <= l).sort((a, b) => a - b);
  const bed = (z) => c.bed && z > c.bed * l + 0.04 && z < l - 0.09;
  const lower = (z) => {
    const W = half(z), top = deck(z), low = under(z), out = [];
    for (let j = 0; j <= SIDE; j++) {
      const v = j / SIDE, y = lerp(low, top - 0.055, v), t = clamp((y - sill) / (top - 0.055 - sill), 0, 1);
      // A crease two thirds up catches the light.
      out.push([W * (1 - 0.055 * (1 - t) ** 2 - 0.075 * t ** 4) + 0.012 * Math.exp(-(((t - 0.66) / 0.07) ** 2)), y]);
    }
    const edge = out.at(-1)[0];
    for (let j = 1; j <= TOP; j++) {
      const v = j / TOP, x = edge * (1 - v) * (1 + 0.1 * Math.sin(v * PI) * (1 - v));
      let y = top - 0.055 * (1 - Math.min(1, v * 3.2)) ** 2 + 0.028 * v;
      if (bed(z) && v > 0.12) y = 0.66;
      out.push([v === 1 ? 0 : x, y]);
    }
    return out;
  };
  const [za, zb, zc, zd] = c.roof.map((u) => u * l);
  loft(body, lower, (z, j, x) => {
    if (z > za + 0.05 && z < zd - 0.05 && j > SIDE + 1 && !bed(z)) return null;
    if (bed(z) && j > SIDE) return 'Trim';
    if (j < 1) return 'Trim';
    if (c.two && j < SIDE * 0.52 && z > zf + R) return 'Stripe:' + c.two;
    if (c.stripe && j > SIDE && x > 0.07 && x < 0.3) return 'Stripe:' + c.stripe;
    return 'Paint';
  }, 'Body');
  // Ends: a flat skin closed onto the last ring, hidden behind bumper and lamps.
  for (const s of [-1, 1]) {
    const ring = lower(s * l), shape = new T.Shape([...ring.map(([x, y]) => new T.Vector2(x, y)), ...ring.slice(0, -1).reverse().map(([x, y]) => new T.Vector2(-x, y))]);
    put('Body', 'Paint', new T.ShapeGeometry(shape, 1).translate(0, 0, s * l));
  }
  // Greenhouse: glass where windows go, paint for the roof and pillars.
  const lift = h - deck((zb + zc) / 2) - 0.012;
  const roof = (z) => (z < zb ? Math.sin(clamp((z - za) / (zb - za), 0, 1) * PI * 0.5) ** 1.15 : z > zc ? Math.cos(clamp((z - zc) / (zd - zc), 0, 1) * PI * 0.5) ** (c.bed ? 0.7 : 0.9) : 1 + 0.012 * Math.sin(((z - zb) / (zc - zb)) * PI)) * lift;
  // Window edges lean, so the rows lean with them: at every height the mesh is
  // stretched to put a row exactly along the front and rear edge of the glass.
  const pillar = lerp(zb, zc, c.bed ? 0.9 : 0.62), front = (v) => za + (zb - za) * (0.28 + 0.55 * v) + v * 0.05, back = (v) => Math.max(front(v) + 0.08, zd - (zd - zc) * (0.24 + 0.62 * v) - v * 0.05);
  const A = front(0.5), B = back(0.5);
  const leaning = (z, v) => (z <= A ? lerp(za, front(v), (z - za) / (A - za)) : z >= B ? lerp(back(v), zd, (z - B) / (zd - B)) : lerp(front(v), back(v), (z - A) / (B - A)));
  const cabin = new Set([za, zb, zc, zd, A, B, pillar - 0.035, pillar + 0.035]);
  for (let i = 0; i <= 60; i++) cabin.add(lerp(za, zd, i / 60));
  loft([...cabin].sort((a, b) => a - b), (z) => {
    const out = [], shape = (at) => ({ base: deck(at) - 0.05, up: roof(at) + 0.05, W: half(at) * 0.915 });
    for (let j = 0; j <= SIDE; j++) {
      const v = j / SIDE, at = leaning(z, v), { base, up, W } = shape(at);
      out.push([W - 0.3 * up * v ** 1.25 * (0.9 + 0.1 * v), base + up * 0.95 * v, at]);
    }
    // Across the roof the rows straighten out again towards the middle.
    for (let j = 1; j <= TOP; j++) {
      const v = j / TOP, at = lerp(leaning(z, 1), z, Math.min(1, v * 4)), { base, up, W } = shape(at);
      out.push([(W - 0.3 * up) * (1 - v), base + up * (0.95 + 0.05 * (1 - (1 - v) ** 3)), at]);
    }
    return out;
  }, (z, j, x) => {
    if (j < SIDE) {
      const v = j / SIDE;
      return v > 0.1 && v < 0.88 && z > A && z < B && Math.abs(z - pillar) > 0.034 ? 'Glass' : 'Paint';
    }
    const edge = j < SIDE + 2;
    if (!edge && z > za + 0.03 && z < zb - 0.03) return 'Glass';
    if (!edge && z > zc + 0.05 && z < zd - 0.05) return 'Glass';
    return c.stripe && x > 0.07 && x < 0.3 ? 'Stripe:' + c.stripe : 'Paint';
  }, 'Body');
  // The seats, wheel and floor you see through the glass.
  box('Body', 'Trim', 0, sill + 0.06, 0, w * 1.62, 0.1, l * 1.62);
  box('Body', 'Interior', 0, deck(0) - 0.34, (za + zd) / 2, w * 1.6, 0.06, (zd - za) * 0.86);
  box('Body', 'Interior', 0, deck(za) - 0.05, za + 0.16, w * 1.5, 0.16, 0.3);
  for (const s of [-1, 1]) {
    const z = lerp(zb, zc, 0.3);
    box('Body', 'Interior', s * w * 0.42, deck(0) - 0.22, z, 0.48, 0.16, 0.5);
    box('Body', 'Interior', s * w * 0.42, deck(0) + 0.06, z + 0.26, 0.46, 0.56, 0.12, -0.2);
    box('Body', 'Interior', s * w * 0.42, deck(0) + 0.36, z + 0.33, 0.24, 0.14, 0.08, -0.15);
  }
  put('Body', 'Trim', new T.TorusGeometry(0.17, 0.016, 10, 40).rotateX(-0.4).translate(-w * 0.42, deck(0) + 0.04, za + 0.42));
  // Panel gaps, handles, mirrors and side markers.
  const line = (points, r = 0.0045) => put('Body', 'Trim', new T.TubeGeometry(new T.CatmullRomCurve3(points), 26, r, 5));
  const flank = (z, v, s) => {
    const ring = lower(z), i = clamp(v, 0, 1) * SIDE, a = ring[Math.floor(i)], b = ring[Math.min(SIDE, Math.ceil(i))], k = i % 1;
    return new T.Vector3(s * lerp(a[0], b[0], k), lerp(a[1], b[1], k), z);
  };
  const doors = c.bed ? [za + 0.12, lerp(zb, zc, 0.95)] : [Math.max(za + 0.16, zf + R + 0.08), Math.min(lerp(zb, zc, 0.66), zr - R - 0.06)];
  for (const s of [-1, 1]) {
    for (const z of doors) line(Array.from({ length: 7 }, (_, i) => flank(z, 0.06 + i * 0.155, s)));
    line(Array.from({ length: 7 }, (_, i) => flank(lerp(doors[0], doors[1], i / 6), 0.07, s)));
    const at = flank(doors[1] - 0.16, 0.74, s);
    box('Body', 'Chrome', at.x + s * 0.008, at.y, at.z, 0.02, 0.026, 0.15);
    const m = flank(za + 0.3, 1, s);
    box('Body', 'Paint', m.x + s * 0.1, m.y + 0.11, m.z, 0.17, 0.11, 0.09, 0, s * 0.18);
    box('Body', 'Trim', m.x + s * 0.02, m.y + 0.055, m.z, 0.1, 0.02, 0.04);
    box('Body', 'Chrome', m.x + s * 0.1, m.y + 0.11, m.z + 0.047, 0.15, 0.09, 0.006, 0, s * 0.18);
    const mark = flank(zf - R - 0.1, 0.62, s);
    box('Body', 'Amber', mark.x, mark.y, mark.z, 0.012, 0.026, 0.09);
    // Arch lips.
    for (const z of [zf, zr]) line(Array.from({ length: 13 }, (_, i) => {
      const a = PI * (0.03 + (i / 12) * 0.94), q = z - Math.cos(a) * R, ring = lower(clamp(q, -l, l));
      return new T.Vector3(s * (ring[0][0] + 0.004), Math.max(under(clamp(q, -l, l)), sill), q);
    }), 0.012);
  }
  line(Array.from({ length: 9 }, (_, i) => new T.Vector3(lerp(-1, 1, i / 8) * half(za - 0.04) * 0.86, deck(za - 0.04) + 0.012, za - 0.04)));
  // Nose and tail.
  const nose = deck(-l * 0.98), tail = deck(l * 0.99), wn = half(-l), wt = half(l), up = (y0, y1, k) => lerp(y0, y1, k);
  for (const [node, s, W, top] of [['FrontBumper', -1, wn, nose], ['RearBumper', 1, wt, tail]]) {
    const y = up(sill + 0.12, top, 0.18);
    const curve = new T.CatmullRomCurve3([-1, -0.94, -0.6, 0, 0.6, 0.94, 1].map((u) => new T.Vector3(u * (W + 0.02), y, s * (l + 0.035 - 0.22 * Math.abs(u) ** 5))));
    put(node, c.bed || c.lamps === 'round' ? 'Chrome' : 'Paint', new T.TubeGeometry(curve, 60, 0.075, 14).translate(0, -y, 0).scale(1, 1.15, 1).translate(0, y, 0));
    box(node, 'Trim', 0, y - 0.1, s * (l + 0.01), W * 1.5, 0.07, 0.1);
    box(node, 'Stripe:#e8e4d4', 0, s < 0 ? y : up(y, top, 0.42), s * (l + (s < 0 ? 0.115 : 0.006)), 0.42, 0.11, 0.012);
  }
  const low = up(sill + 0.12, nose, 0.4), high = up(sill + 0.12, nose, 0.78);
  box('Body', 'Trim', 0, (low + high) / 2, -l - 0.004, wn * (c.lamps === 'blade' ? 0.9 : 1.1), high - low, 0.03);
  for (let i = 0; i < 5; i++) box('Body', 'Chrome', 0, lerp(low + 0.02, high - 0.02, i / 4), -l - 0.022, wn * (c.lamps === 'blade' ? 0.86 : 1.06), 0.008, 0.012);
  for (const s of [-1, 1]) {
    const y = (low + high) / 2 + 0.015, x = s * wn * 0.8;
    if (c.lamps === 'round') {
      put('Body', 'Chrome', new T.TorusGeometry(0.105, 0.014, 12, 44).translate(x, y, -l - 0.018));
      put('Body', 'Head', new T.SphereGeometry(0.1, 36, 20, 0, PI * 2, 0, PI / 2).rotateX(-PI / 2).scale(1, 1, 0.42).translate(x, y, -l - 0.01));
    } else {
      const slim = c.lamps === 'blade', a = slim ? 0.38 : 0.32, b = slim ? 0.07 : 0.16;
      box('Body', 'Trim', x, y, -l + 0.01, a + 0.03, b + 0.03, 0.06, 0, s * 0.16);
      box('Body', 'Head', x, y, -l - 0.022, a, b, 0.03, 0, s * 0.16);
    }
    const ty = up(sill + 0.12, tail, 0.74), wide = c.lamps === 'blade' ? 0.5 : 0.3, tallness = c.lamps === 'blade' ? 0.055 : c.bed ? 0.24 : 0.13;
    box('Body', 'Trim', s * wt * 0.74, ty, l + 0.002, wide + 0.03, tallness + 0.03, 0.03);
    box('Body', 'Tail', s * wt * 0.74, ty, l + 0.018, wide, tallness, 0.02);
    put('Body', 'Chrome', new T.CylinderGeometry(0.036, 0.04, 0.2, 28, 1, true).rotateX(PI / 2).translate(s * wt * 0.55, sill + 0.05, l - 0.04));
  }
  if (c.scoop) {
    box('Body', 'Paint', 0, deck(-l * 0.55) + 0.05, -l * 0.52, 0.52, 0.07, 0.5, 0.06);
    box('Body', 'Trim', 0, deck(-l * 0.6) + 0.052, -l * 0.52 - 0.252, 0.44, 0.045, 0.012);
  }
  if (c.wing) {
    const y = deck(l * 0.9) + c.wing;
    box('Body', c.wing > 0.25 ? 'Trim' : 'Paint', 0, y, l * 0.9, w * 1.78, 0.03, 0.27, -0.1);
    for (const s of [-1, 1]) {
      box('Body', 'Trim', s * w * 0.52, y - c.wing / 2, l * 0.89, 0.025, c.wing + 0.03, 0.13);
      box('Body', 'Trim', s * w * 0.89, y, l * 0.9, 0.014, 0.13, 0.3);
    }
  }
  if (c.bars) {
    for (const s of [-1, 1]) put('Body', 'Chrome', new T.TubeGeometry(new T.CatmullRomCurve3([[s * w * 0.7, 1.2, c.bed * l + 0.4], [s * w * 0.66, h - 0.02, c.bed * l + 0.16], [0, h + 0.05, c.bed * l + 0.12]].map((p) => new T.Vector3(...p))), 40, 0.03, 14));
    for (let i = -1.5; i < 2; i++) put('Body', 'Head', new T.CylinderGeometry(0.08, 0.06, 0.07, 28).rotateX(PI / 2).translate(i * 0.3, h + 0.13, c.bed * l + 0.06));
  }
  // Wheels: a rounded tyre with tread blocks, a dished rim and a disc behind it.
  for (const [at, front] of [[zf, true], [zr, false]]) for (const s of [-1, 1]) {
    const node = 'Wheel_' + (front ? 'F' : 'R') + (s < 0 ? 'L' : 'R'), r = c.r, t = 0.125, rim = r * (c.bed ? 0.6 : 0.72);
    const lathe = (list, seg = 56) => new T.LatheGeometry(list.map(([a, b]) => new T.Vector2(a, b)), seg).rotateZ(-s * PI / 2);
    put(node, 'Rubber', lathe([[rim, -t], [r * 0.93, -t * 1.02], [r * 0.99, -t * 0.8], [r, -t * 0.5], [r, t * 0.5], [r * 0.99, t * 0.8], [r * 0.93, t * 1.02], [rim, t]]));
    for (let i = 0; i < 40; i++) for (const e of [-1, 1]) put(node, 'Rubber', new T.BoxGeometry(0.07, 0.008, 0.026).translate(e * 0.055, r, 0).rotateX((i + (e > 0 ? 0.5 : 0)) * PI / 20));
    put(node, 'Rim', lathe([[rim, -t], [rim * 0.95, -t * 0.9], [rim * 0.92, t * 0.4], [rim * 0.97, t * 0.92], [rim * 1.02, t]]));
    for (let i = 0; i < c.spokes; i++) {
      const long = rim * 0.92, spoke = new T.BoxGeometry(0.03, long, c.spokes > 7 ? 0.026 : 0.055, 1, 6, 1), P = spoke.attributes.position;
      for (let k = 0; k < P.count; k++) {
        const q = (P.getY(k) + long / 2) / long;
        P.setXYZ(k, P.getX(k) + s * (0.035 + 0.045 * q * q), P.getY(k) + long / 2, P.getZ(k) * (0.75 + 0.5 * q));
      }
      spoke.computeVertexNormals();
      put(node, 'Rim', spoke.rotateX((i / c.spokes) * PI * 2));
    }
    put(node, 'Rim', new T.CylinderGeometry(0.052, 0.062, 0.05, 32).rotateZ(-s * PI / 2).translate(s * 0.05, 0, 0));
    put(node, 'Chrome', new T.CylinderGeometry(rim * 0.76, rim * 0.76, 0.02, 44).rotateZ(PI / 2).translate(-s * 0.03, 0, 0));
    nodes.get(node).at = new T.Vector3(s * (half(at) - 0.105), r, at);
  }
  for (const [node, parts] of nodes) {
    const g = new T.Group();
    g.name = node;
    for (const [m, list] of parts) g.add(new T.Mesh(mergeGeometries(list), material(m)));
    if (parts.at) g.position.copy(parts.at);
    root.add(g);
  }
  // The same nesting a loaded file has: a scene holding one model.
  const scene = new T.Group();
  scene.add(root);
  return scene;
}
