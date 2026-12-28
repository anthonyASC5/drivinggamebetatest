// Sculpts the close-up characters of the opening scene from signed distance
// fields. Units are centimetres while modelling and metres in the exported GLB.
//   node tools/sculpt.mjs [head body hands arms lap boss parrot statue]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';

const home = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { min, max, abs, sqrt, hypot, sin, cos, atan2, floor, PI } = Math;
const clamp = (x, a = 0, b = 1) => min(b, max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const step = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// --- Noise and distance primitives -----------------------------------------
const hash = (x, y, z) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
function noise(x, y, z) {
  const i = floor(x), j = floor(y), k = floor(z);
  let u = x - i, v = y - j, w = z - k;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const row = (b, c) => mix(hash(i, b, c), hash(i + 1, b, c), u);
  return mix(mix(row(j, k), row(j + 1, k), v), mix(row(j, k + 1), row(j + 1, k + 1), v), w) * 2 - 1;
}
const fbm = (x, y, z, n = 4) => {
  let sum = 0, a = 0.5;
  for (let i = 0; i < n; i++, a *= 0.5, x *= 2.03, y *= 2.03, z *= 2.03) sum += a * noise(x + i * 7.1, y, z - i * 3.7);
  return sum;
};
const smin = (a, b, k) => {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
};
const smax = (a, b, k) => -smin(-a, -b, k);
const ball = (x, y, z, r) => hypot(x, y, z) - r;
function egg(x, y, z, a, b, c) {
  const k0 = hypot(x / a, y / b, z / c), k1 = hypot(x / (a * a), y / (b * b), z / (c * c));
  return k1 < 1e-6 ? -min(a, b, c) : (k0 * (k0 - 1)) / k1;
}
function bone(x, y, z, a, b, r, s = r) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz || 1));
  return hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - mix(r, s, t);
}
const slab = (x, y, z, a, b, c, r = 0) => {
  const i = abs(x) - a + r, j = abs(y) - b + r, k = abs(z) - c + r;
  return hypot(max(i, 0), max(j, 0), max(k, 0)) + min(max(i, j, k), 0) - r;
};

// --- Meshing ----------------------------------------------------------------
const linear = (hex) => [16, 8, 0].map((s) => (((hex >> s) & 255) / 255) ** 2.2);
const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], clamp(t)));
// Surface nets over a sparse grid. Empty bricks are skipped after one sample.
function polygonize(sdf, lo, hi, h) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / h) + 2), B = 6;
  const field = new Float32Array(n[0] * n[1] * n[2]).fill(NaN), at = (i, j, k) => i + n[0] * (j + n[1] * k);
  const live = [];
  for (let k = 0; k < n[2]; k += B) for (let j = 0; j < n[1]; j += B) for (let i = 0; i < n[0]; i += B) {
    const c = B / 2, d = sdf(lo[0] + (i + c) * h, lo[1] + (j + c) * h, lo[2] + (k + c) * h);
    if (abs(d) > B * h * 1.55) continue;
    live.push([i, j, k]);
    for (let z = k; z <= min(k + B, n[2] - 1); z++) for (let y = j; y <= min(j + B, n[1] - 1); y++) for (let x = i; x <= min(i + B, n[0] - 1); x++) {
      const q = at(x, y, z);
      if (field[q] !== field[q]) field[q] = sdf(lo[0] + x * h, lo[1] + y * h, lo[2] + z * h);
    }
  }
  const ids = new Map(), P = [], index = [];
  const cell = (i, j, k) => {
    const q = at(i, j, k);
    if (ids.has(q)) return ids.get(q);
    let sx = 0, sy = 0, sz = 0, count = 0;
    for (let e = 0; e < 12; e++) {
      const axis = e >> 2, u = e & 1, v = (e >> 1) & 1;
      const a = [0, 0, 0]; a[(axis + 1) % 3] = u; a[(axis + 2) % 3] = v;
      const b = [...a]; b[axis] = 1;
      const f = field[at(i + a[0], j + a[1], k + a[2])], g = field[at(i + b[0], j + b[1], k + b[2])];
      if (f < 0 === g < 0 || f !== f || g !== g) continue;
      const t = f / (f - g);
      sx += mix(a[0], b[0], t); sy += mix(a[1], b[1], t); sz += mix(a[2], b[2], t); count++;
    }
    const id = P.length / 3;
    P.push(lo[0] + (i + sx / count) * h, lo[1] + (j + sy / count) * h, lo[2] + (k + sz / count) * h);
    ids.set(q, id);
    return id;
  };
  for (const [bi, bj, bk] of live)
    for (let k = max(1, bk); k < min(bk + B, n[2] - 1); k++) for (let j = max(1, bj); j < min(bj + B, n[1] - 1); j++) for (let i = max(1, bi); i < min(bi + B, n[0] - 1); i++) {
      const f = field[at(i, j, k)];
      for (let axis = 0; axis < 3; axis++) {
        const g = field[at(i + (axis === 0), j + (axis === 1), k + (axis === 2))];
        if (f !== f || g !== g || f < 0 === g < 0) continue;
        const o = (u, v) => { const c = [i, j, k]; c[(axis + 1) % 3] -= u; c[(axis + 2) % 3] -= v; return cell(...c); };
        const a = o(0, 0), b = o(1, 0), c = o(1, 1), d = o(0, 1);
        if (f < 0) index.push(a, b, c, a, c, d); else index.push(a, c, b, a, d, c);
      }
    }
  return { P: Float32Array.from(P), index };
}
// `paint(p, n, id)` returns a linear colour. `kind(p)` names the material.
function sculpt({ sdf, lo, hi, h, paint, kind, occlusion = 1 }) {
  const { P, index } = polygonize(sdf, lo, hi, h), count = P.length / 3;
  const N = new Float32Array(P.length), C = new Float32Array(P.length), kinds = [];
  const e = h * 0.6;
  for (let i = 0; i < count; i++) {
    const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], [x, y, z] = p;
    const n = [sdf(x + e, y, z) - sdf(x - e, y, z), sdf(x, y + e, z) - sdf(x, y - e, z), sdf(x, y, z + e) - sdf(x, y, z - e)];
    const l = hypot(...n) || 1;
    for (let k = 0; k < 3; k++) N[i * 3 + k] = n[k] /= l;
    let ao = 1;
    for (const [d, w] of [[0.3, 0.9], [0.8, 0.45], [1.8, 0.2], [3.5, 0.09]])
      ao -= clamp(d - sdf(x + n[0] * d, y + n[1] * d, z + n[2] * d), 0, d) * w * occlusion;
    const c = paint(p, n), shade = mix(0.16, 1, clamp(ao));
    for (let k = 0; k < 3; k++) C[i * 3 + k] = clamp(c[k] * shade);
    kinds.push(kind ? kind(p, n) : 'Skin');
  }
  // One draw per material. Vertices are duplicated only along the borders.
  const groups = new Map();
  for (let i = 0; i < index.length; i += 3) {
    const k = kinds[index[i]];
    if (!groups.has(k)) groups.set(k, { map: new Map(), P: [], N: [], C: [], index: [] });
    const g = groups.get(k);
    for (let j = 0; j < 3; j++) {
      const v = index[i + j];
      if (!g.map.has(v)) {
        g.map.set(v, g.map.size);
        for (let q = 0; q < 3; q++) { g.P.push(P[v * 3 + q] / 100); g.N.push(N[v * 3 + q]); g.C.push(C[v * 3 + q]); }
      }
      g.index.push(g.map.get(v));
    }
  }
  return groups;
}

// --- Skin -------------------------------------------------------------------
const dead = [0x9a9a86, 0x6d7a72, 0x5a4654, 0x39474c, 0x8d8560].map(linear);
const gore = [0x4c0806, 0x1e0504, 0x7d1a10].map(linear);
function corpse([x, y, z]) {
  let c = blend(dead[0], dead[1], 0.5 + fbm(x * 0.16, y * 0.16, z * 0.16) * 1.5);
  c = blend(c, dead[2], step(0.02, 0.42, fbm(x * 0.21 + 9, y * 0.17, z * 0.21)) * 0.75);
  c = blend(c, dead[4], step(0.1, 0.4, fbm(x * 0.3, y * 0.3 + 20, z * 0.3)) * 0.4);
  // Thin branching veins follow the zero crossings of a warped field.
  const vein = abs(fbm(x * 0.24 + 3, y * 0.2, z * 0.24, 3));
  c = blend(c, dead[3], (1 - step(0, 0.022, vein)) * 0.62);
  const pores = noise(x * 5.5, y * 5.5, z * 5.5) * 0.09 + noise(x * 2.3, y * 2.3, z * 2.3) * 0.09;
  return c.map((v) => v * (1 + pores));
}
const splash = (x, y, z, f = 0.35) => fbm(x * f + 31, y * f * 0.45, z * f - 8, 5);

// --- Head: +z is the face, +y is up, the origin sits between the ears --------
const arch = (t, w, depth) => [w * sin(t), depth * cos(t)];
const teeth = [];
for (const upper of [1, -1])
  for (let i = 0; i < 14; i++) {
    if ((upper > 0 && i === 8) || (upper < 0 && (i === 4 || i === 9))) continue;
    const t = ((i - 6.5) / 6.5) * 1.22, [x, z] = arch(t, 2.75, 3.1), size = [0.3, 0.27, 0.3, 0.36, 0.42, 0.46, 0.46][floor(abs(i - 6.5))];
    teeth.push({ x, y: upper > 0 ? -4.95 + 0.12 * hash(i, 1, 2) : -7.65 + 0.2 * hash(i, 5, 2), z: 5.0 + z, t: t + (hash(i, 3, upper + 5) - 0.5) * 0.25, w: size, h: upper > 0 ? 0.62 : 0.52 });
  }
let part = 'Skin';
function mouth(x, y, z) {
  let gum = 1e3, tooth = 1e3;
  const r = hypot(x / 2.75, (z - 5) / 3.1);
  for (const gy of [-4.25, -8.3]) {
    const d = hypot((r - 0.93) * 2.8, y - gy) - 0.52 - 0.05 * sin(atan2(x, z - 5) * 26);
    gum = min(gum, max(d, 4.7 - z));
  }
  for (const t of teeth) {
    const a = x - t.x, c = z - t.z, s = sin(-t.t), k = cos(-t.t);
    tooth = min(tooth, slab(a * k + c * s, y - t.y, -a * s + c * k, t.w, t.h, 0.26, 0.16));
  }
  const tongue = egg(x + 0.3, y + 7.3, z - 4.2, 1.7, 0.7, 2.6) + 0.06 * noise(x * 4, y * 4, z * 4);
  return [gum, tooth, tongue];
}
function head(x, y, z) {
  part = 'Skin';
  const s = abs(x), warp = fbm(x * 0.12, y * 0.12, z * 0.12, 2) * 0.35;
  let d = egg(x, y - 3.6, z + 1.6, 7.3, 8.8, 9.2);
  d = smin(d, egg(x, y + 3, z - 2.6, 5.7, 8, 5.7), 3.2);
  // Brow, cheekbones and jaw carry the silhouette.
  d = smin(d, bone(s, y, z, [0.7, 2.35, 7.75], [4.7, 2.75, 5.6], 1.05, 0.85), 1.3);
  d = smin(d, egg(s - 4.35, y + 1.6, z - 4.9, 1.7, 1.0, 2.0), 2.6);
  d = smin(d, bone(s, y, z, [5.7, -3.6, -0.4], [4.9, -8, 1.4], 1.35), 2);
  d = smin(d, bone(s, y, z, [4.9, -8, 1.4], [1.5, -10.5, 6.1], 1.25), 1.8);
  d = smin(d, egg(x, y + 10.4, z - 6.4, 2.0, 1.45, 1.6), 1.4);
  d = smax(d, -egg(s - 5.9, y + 5.5, z - 5.0, 1.6, 2.6, 2.6), 2.4);
  d = smax(d, -egg(s - 7.6, y - 3, z - 3.4, 1.5, 3, 3), 1.8);
  // Nose, partly rotted on one side.
  d = smin(d, bone(x, y, z, [0, 1.7, 8], [0.12, -2.0, 9.75], 0.62, 0.86), 1.1);
  d = smin(d, egg(x - 0.1, y + 2.35, z - 9.6, 0.95, 0.82, 0.95), 0.7);
  d = smin(d, egg(s - 1.25, y + 2.65, z - 8.6, 0.66, 0.68, 0.9), 0.5);
  d = smax(d, -egg(s - 0.6, y + 3.15, z - 9.05, 0.36, 0.6, 0.6), 0.25);
  const rot = egg(x + 1.5, y + 2.1, z - 9.2, 0.85, 0.95, 0.9) + 0.22 * noise(x * 2.4, y * 2.4, z * 2.4);
  d = smax(d, -rot, 0.2);
  // Sunken sockets, then lids stretched around each eye.
  d = smax(d, -egg(s - 3.05, y - 0.65, z - 8.7, 1.95, 1.4, 2.3), 0.9);
  const lid = smax(ball(s - 3.05, y - 0.6, z - 6.2, 1.5), -egg(s - 3.05, y - 0.52 - 0.12 * (s - 3), z - 7.7, 1.2, x > 0 ? 0.56 : 0.72, 1.4), 0.16);
  d = smin(d, lid, 0.4);
  for (let k = 0; k < 3; k++) d += 0.06 * Math.exp(-(((y + 0.95 + k * 0.42 + 0.1 * (s - 3) ** 2) * 5) ** 2)) * step(3, 1.5, abs(s - 3.05)) * step(5, 6, z);
  // Ears.
  let ear = smax(egg(s - 7.5, y - 0.2, z + 0.9, 0.75, 3.1, 1.9), -egg(s - 8.15, y - 0.5, z + 0.7, 0.55, 2.1, 1.15), 0.3);
  if (x > 0) ear = smax(ear, -egg(s - 7.7, y - 2.9, z + 1.6, 1.5, 1.6 + 0.4 * noise(y * 3, z * 3, 1), 1.6), 0.2);
  d = smin(d, ear, 0.6);
  // Neck with strained cords.
  d = smin(d, bone(x, y, z, [0, -6, -2.6], [0, -21, -3.6], 5, 5.4), 2.4);
  d = smin(d, bone(s, y, z, [5.6, -5, -2], [1.3, -20, 2.4], 0.95, 1.1), 0.9);
  d = smin(d, egg(x, y + 13.5, z - 1.7, 1.1, 1.7, 1.1), 1.1);
  for (let k = 0; k < 4; k++) d = smin(d, bone(x, y, z, [-1, -15.4 - k * 1.1, 1.6], [1, -15.4 - k * 1.1, 1.6], 0.34), 0.5);
  // Lips have shrunk back from an open mouth.
  const open = egg(x - 0.15, y + 6.2, z - 8.6, 2.45 + 0.12 * noise(x, y * 3, 2), 1.5, 3.4);
  const rim = hypot(max(abs(open) - 0.12, 0), 0) - 0.38;
  if (z > 5) d = smin(d, max(rim, abs(d) - 0.55), 0.35);
  d = smax(d, -open, 0.3);
  d = smax(d, -egg(x, y + 6.2, z - 4.6, 3.1, 2.7, 4.1), 0.25);
  // A torn cheek bares the molars.
  const wound = egg(x - 4.3, y + 5.9, z - 6.1, 2.3, 1.75, 2.7) + 0.42 * fbm(x * 0.9, y * 0.9, z * 0.9);
  d = smax(d, -wound, 0.16);
  for (let k = 0; k < 3; k++) if (x > 2) d = smin(d, bone(x, y, z, [4.3 + k * 0.3, -3.9, 6.9 - k * 0.9], [3.9 + k * 0.4, -8.1, 6.6 - k * 0.8], 0.14, 0.09), 0.25);
  const gash = bone(x, y, z, [-5.6, 6.8, 5.6], [-1.2, 5.0, 8.1], 0.5, 0.15) + 0.2 * noise(x * 2, y * 2, z * 2);
  d = smax(d, -gash, 0.18);
  // Creases, sagging skin and pores.
  const front = step(1, 6, z);
  d += front * 0.1 * sin(y * 5.2 + sin(x * 0.9) * 1.1 + warp * 6) * step(3.6, 5, y) * step(9.5, 7, y) * step(6, 3, s);
  d += 0.1 * Math.exp(-(((s - 2.0 - (-2.4 - y) * 0.52) * 2.6) ** 2)) * step(-1.8, -3, y) * step(-7.4, -5.5, y) * front;
  d += warp * 0.35 + 0.075 * fbm(x * 1.5, y * 1.5, z * 1.5, 3) + 0.022 * noise(x * 6.5, y * 6.5, z * 6.5);
  const eye = ball(s - 3.05, y - 0.55, z - 6.25, 1.28);
  if (eye < d) { d = eye; part = 'Eye'; }
  if (z > 3 && y < -2 && y > -10) {
    const m = mouth(x, y, z);
    if (m[0] < d) { d = m[0]; part = 'Gum'; }
    if (m[1] < d) { d = m[1]; part = 'Tooth'; }
    if (m[2] < d) { d = m[2]; part = 'Tongue'; }
  }
  return d;
}
function paintHead(p) {
  const [x, y, z] = p, s = abs(x);
  head(x, y, z);
  if (part === 'Tooth') return blend(linear(0xb3a071), linear(0x4a3313), step(0.35, -0.5, noise(x * 3, y * 2, z * 3)) * 0.8 + 0.5 * step(0.35, 0.65, abs(abs(y + 6.3) - 1.3)));
  if (part === 'Gum') return blend(linear(0x5d1a1c), linear(0x220607), 0.5 + noise(x * 2, y * 2, z * 2));
  if (part === 'Tongue') return linear(0x3d1a1f);
  if (part === 'Eye') {
    // The pupils aim slightly together, towards the driver.
    const a = hypot(s - 2.9, y - 0.6) / 1.28, ring = z > 6.2 ? a : 2;
    let c = blend(linear(0xc9c3ad), linear(0x8a3026), step(0.05, 0.3, abs(noise(x * 2.2, y * 2.2, 4))) < 0.4 ? 0.5 : 0.1);
    c = blend(c, linear(0x93a7a6), step(0.5, 0.44, ring));
    c = blend(c, linear(0x3d5558), step(0.05, 0, abs(ring - 0.46)) * 0.9);
    return blend(c, linear(0x232b2c), step(0.2, 0.15, ring) * 0.85);
  }
  let c = corpse(p);
  const socket = hypot((s - 3.05) / 2.5, (y - 0.5) / 2, (z - 7) / 2.6);
  c = blend(c, linear(0x2d1418), step(1.15, 0.45, socket) * 0.8);
  c = blend(c, linear(0x5b0f0d), step(0.72, 0.5, hypot((s - 3.05) / 2.2, (y - 0.5) / 1.5)) * step(5, 6.4, z) * 0.6);
  const wound = min(egg(x - 4.3, y + 5.9, z - 6.1, 2.3, 1.75, 2.7), bone(x, y, z, [-5.6, 6.8, 5.6], [-1.2, 5.0, 8.1], 0.5, 0.15), egg(x + 1.5, y + 2.1, z - 9.2, 0.85, 0.95, 0.9));
  c = blend(c, gore[0], step(0.75, 0.05, wound + 0.4 * noise(x * 1.7, y * 1.7, z * 1.7)));
  c = blend(c, gore[1], step(0.1, -0.3, wound));
  // Dried blood round the mouth runs down the chin and throat.
  const maw = hypot(x / 4, (y + 6.6) / 3.2, (z - 8) / 5);
  const drip = step(2.8, 1.4, s) * step(-5, -8, y) * step(-1, 1.5, z);
  c = blend(c, blend(gore[0], gore[2], 0.5 + noise(x, y, z)), step(0.02, 0.3, 1.18 - maw + splash(x, y, z, 0.8) * 0.9));
  c = blend(c, gore[0], drip * step(-0.12, 0.16, splash(x * 2.4, y * 0.4, z, 0.7)) * 0.95);
  const run = step(0.4, 0.1, abs(x + 3.3 + 0.35 * sin(y * 0.8))) * step(6.6, 5.5, y) * step(-7, -4, y) * step(2, 4, z);
  c = blend(c, gore[0], run * 0.85);
  // Stubbled, thinning scalp.
  return blend(c, linear(0x2a2621), step(4.5, 7.2, y + (4 - z) * 0.45) * (0.35 + 0.35 * noise(x * 4, y * 4, z * 4)));
}
const kindHead = ([x, y, z]) => {
  head(x, y, z);
  if (part === 'Eye') return 'Eye';
  if (part !== 'Skin') return 'Wet';
  return egg(x - 4.3, y + 5.9, z - 6.1, 2.3, 1.75, 2.7) < 0.25 || egg(x - 0.15, y + 6.2, z - 8.6, 2.45, 1.5, 3.4) < 0.45 ? 'Wet' : 'Skin';
};

// --- Hands: fingers along +y, palm towards +z, the thumb on +x ---------------
const fingers = [
  { base: [2.85, 8.9, 0], len: [4.5, 2.6, 2.2], r: 0.92 },
  { base: [0.95, 9.4, -0.12], len: [5, 3, 2.3], r: 0.95 },
  { base: [-1, 9, -0.08], len: [4.6, 2.8, 2.3], r: 0.9 },
  { base: [-2.75, 8.1, 0.1], len: [3.6, 2.1, 1.9], r: 0.8 },
];
function pose({ curl, splay, thumb }) {
  const rad = PI / 180, chains = fingers.map((f, i) => {
    const c = curl[i], points = [f.base];
    let a = 0;
    f.len.forEach((l, k) => {
      a += c[k] * rad;
      const s = splay[i] * rad, q = points.at(-1);
      points.push([q[0] + l * sin(s) * cos(a), q[1] + l * cos(s) * cos(a), q[2] + l * sin(a)]);
    });
    return { points, r: f.r, back: (k) => [0, sin(a * 0.98), -cos(a * 0.98)] };
  });
  chains.push({ points: thumb, r: 1.1, thumb: true, back: () => [0.35, 0.1, -0.93] });
  return chains;
}
// A generic hand from joint chains, a palm made of bones, and a wrist.
function handField({ chains, palm, wrist, elbow, thin = 1, undead = false, flat = null }) {
  return (x, y, z) => {
    part = 'Skin';
    let d = 1e3;
    for (const [a, b, r, q = r] of palm) d = smin(d, bone(x, y, z, a, b, r * thin, q * thin), 1.5);
    let joints = 1e3, tips = 1e3;
    for (const c of chains) {
      let f = 1e3;
      const last = c.points.length - 1;
      for (let k = 0; k < last; k++) {
        const r0 = c.r * thin * (1 - k * 0.07), r1 = c.r * thin * (0.93 - k * 0.09);
        f = smin(f, bone(x, y, z, c.points[k], c.points[k + 1], r0, r1), 0.24);
        if (k) {
          const q = c.points[k];
          f = smin(f, ball(x - q[0], y - q[1], z - q[2], r0 * 1.03), 0.3);
          joints = min(joints, hypot(x - q[0], y - q[1], z - q[2]));
        }
      }
      d = smin(d, f, 0.62);
      const a = c.points[last - 1], b = c.points[last], n = c.back(last), l = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
      const u = [0, 1, 2].map((i) => (b[i] - a[i]) / l), r = c.r * thin * 0.72, grow = undead ? 0.62 : 0.42;
      const o = [0, 1, 2].map((i) => b[i] + u[i] * (grow - 0.35) + n[i] * r * 0.84), q = [x - o[0], y - o[1], z - o[2]];
      const along = q[0] * u[0] + q[1] * u[1] + q[2] * u[2], up = q[0] * n[0] + q[1] * n[1] + q[2] * n[2];
      const side = sqrt(max(0, hypot(...q) ** 2 - along * along - up * up));
      tips = min(tips, slab(along, up + side * side * 0.35, side, undead ? 1.05 : 0.72, 0.09, 0.56 * c.r, 0.08));
    }
    d = smin(d, bone(x, y, z, wrist, elbow, 2.5 * thin, 3.9 * thin), 1.8);
    // Skin folds gather at the joints. Tendons and veins show on the back.
    d += 0.05 * sin(joints * 15) * step(1.1, 0.35, joints);
    d -= 0.11 * step(0.1, 0, abs(fbm(x * 0.35 + 5, y * 0.22, z * 0.35, 2))) * step(0.5, 0.05, z);
    d += 0.05 * fbm(x * 1.7, y * 1.7, z * 1.7, 3) + 0.014 * noise(x * 7, y * 7, z * 7);
    if (undead) d = smax(d, -(ball(x + 0.6, y - 5.4, z + 1.9, 1.05) + 0.3 * noise(x * 2.2, y * 2.2, z * 2.2)), 0.12);
    if (flat !== null) d = smax(d, z - flat, 0.35);
    if (tips < d) { d = tips; part = 'Nail'; }
    return d;
  };
}
const openPalm = (chains) => [
  ...chains.slice(0, 4).map((c, i) => [[1.5 - i * 1, 0.6, 0], c.points[0], 1.25, 1.06]),
  [[1.4, 1.2, 0.5], [2.7, 4.2, 0.9], 1.45, 1.3],
  [[-1.5, 1, 0.4], [-2.4, 5.6, 0.5], 1.4, 1.2],
];
const living = (p, n) => {
  const [x, y, z] = p;
  let c = blend(linear(0xb98a6c), linear(0x9a5f49), 0.5 + fbm(x * 0.4, y * 0.4, z * 0.4) * 1.3);
  c = blend(c, linear(0x5d5a5c), (1 - step(0, 0.03, abs(fbm(x * 0.35 + 5, y * 0.22, z * 0.35, 2)))) * 0.25);
  // Grime, scraped knuckles and somebody's blood.
  c = blend(c, linear(0x33261d), step(0, 0.5, fbm(x * 0.9, y * 0.9, z * 0.9 + 4)) * 0.6);
  c = blend(c, gore[0], step(0.13, 0.3, splash(x, y * 2, z, 0.42)) * 0.85);
  return c.map((v) => v * (1 + 0.1 * noise(x * 5, y * 5, z * 5)));
};
const handKind = (f) => ([x, y, z]) => (f(x, y, z), part === 'Nail' ? 'Nail' : part === 'Cloth' ? 'Cloth' : 'Skin');
// Cuffed jacket sleeve around the forearm.
function sleeved(field, a, b, r0, r1) {
  const l = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), u = [0, 1, 2].map((i) => (b[i] - a[i]) / l);
  return (x, y, z) => {
    let d = field(x, y, z);
    const was = part, t = (x - a[0]) * u[0] + (y - a[1]) * u[1] + (z - a[2]) * u[2];
    const r = hypot(x - a[0] - u[0] * t, y - a[1] - u[1] * t, z - a[2] - u[2] * t);
    const folds = 0.32 * sin(t * 1.35 + 2.4 * noise(x * 0.25, y * 0.25, z * 0.25)) * step(3, 6, t) + 0.35 * fbm(x * 0.35, y * 0.35, z * 0.35, 3);
    const outer = r - mix(r0, r1, clamp(t / l)) - folds - (t < 3.2 ? 0.3 : 0) + 0.12 * step(0.25, 0, abs(t - 3.2));
    const cloth = smax(smax(outer, -outer - 0.9, 0.2), max(-t, t - l), 0.25);
    part = was;
    if (cloth < d) { d = cloth; part = 'Cloth'; }
    return d;
  };
}
const jacket = ([x, y, z]) => {
  const weave = 0.12 * noise(x * 8, y * 8, z * 8) + 0.3 * fbm(x * 0.4, y * 0.4, z * 0.4);
  return blend(linear(0x343b37), linear(0x1d2220), 0.5 + weave * 1.4).map((v) => v * (1 + weave * 0.4));
};
const paintPlayer = (f) => (p, n) => {
  f(...p);
  return part === 'Cloth' ? jacket(p) : part === 'Nail' ? linear(0xa98873) : living(p, n);
};

// --- Models -----------------------------------------------------------------
const jobs = {
  head: () => ({
    file: 'zombie-head',
    nodes: { Head: sculpt({ sdf: head, lo: [-9.5, -21, -12], hi: [9.5, 14, 12.5], h: 0.15, paint: paintHead, kind: kindHead }) },
  }),
  body() {
    const skin = (x, y, z) => {
      let d = egg(x, y - 34, z, 15.5, 17, 10.4);
      d = smin(d, bone(abs(x), y, z, [3, 48, -1.5], [16, 45.5, -1], 4.6), 5);
      d = smin(d, bone(abs(x), y, z, [1.4, 46.5, 7.4], [14, 48, 2.6], 0.85), 1.1);
      d = smin(d, bone(x, y, z, [0, 46, -2.2], [0, 56, -2.6], 5.2), 3);
      for (let k = 0; k < 5; k++) d += 0.28 * Math.exp(-(((y - 40 + k * 3.4 + abs(x) * 0.35) * 0.9) ** 2)) * step(0, 5, z);
      return d + 0.12 * fbm(x * 0.7, y * 0.7, z * 0.7);
    };
    let layer = 'Skin';
    const torso = (x, y, z) => {
      const s = abs(x), hang = 0.6 * fbm(x * 0.13, y * 0.07, z * 0.13, 3) + 0.42 * sin(x * 0.75 + y * 0.32 + 3 * noise(x * 0.09, y * 0.09, z * 0.09)) * step(46, 24, y);
      let body = egg(x, y - 33, z - 0.3, 17.4, 19, 12);
      body = smin(body, egg(x, y - 9, z - 0.8, 16.4, 18, 11.8), 9);
      body = smin(body, bone(s, y, z, [4, 47.6, -1.5], [16.6, 45, -1], 5.9, 6.4), 5.5);
      body += hang + 0.05 * noise(x * 3, y * 3, z * 3);
      const gap = 0.6 + max(0, y - 30) * 0.27 + 0.4 * noise(y * 0.5, 3, 1);
      const shut = max(gap - abs(x - 0.8), 26 - y);
      // The shirt is a thin shell, open at the throat and ripped on one flank.
      let shell = max(body - 0.24, -body - 1.5, y - 51.5 - s * 0.05);
      if (z > 0) shell = smax(shell, -max(-shut, -(y - 27)) , 0.2);
      const hole = bone(x, y, z, [0, 40, -2.4], [0, 70, -2.4], 6.4, 7.6);
      shell = smax(shell, -hole, 0.3);
      const rip = egg(x + 11, y - 27, z - 8.5, 3.4, 5.2, 4) + 1.1 * fbm(x * 0.6, y * 0.6, z * 0.6);
      shell = smax(shell, -rip, 0.12);
      // Collar leaves stand off the neck.
      const leaf = max(abs(hypot(x, (z + 2.2) * 0.95) - 7.0 - (y - 50) * 0.18 - 0.35 * noise(x * 0.3, 2, z * 0.3)) - 0.22, abs(y - 50.6 + s * 0.12 + z * 0.3) - 2.2 - 0.12 * s, z > 0 ? 1.7 - s : -9);
      shell = min(shell, leaf);
      let tie = 1e3;
      if (z > 0) tie = max(abs(body - 0.62 - 0.3 * sin(y * 0.4)) - 0.2, abs(x - 2.2 - 1.4 * sin(y * 0.11)) - mix(3.5, 1.6, clamp((y - 8) / 34)), y - 44, 6 - y);
      const knot = egg(x - 3, y - 43.4, z - 9.6, 1.7, 1.9, 1.3);
      tie = min(tie, knot);
      let button = 1e3;
      for (let k = 0; k < 4; k++) button = min(button, max(hypot(x - 0.4, y - 25 + k * 7) - 0.55, abs(body - 0.4) - 0.16));
      if (z < 0) button = 1e3;
      const flesh = skin(x, y, z);
      layer = 'Skin';
      let d = flesh;
      if (shell < d) { d = shell; layer = 'Cloth'; }
      if (tie < d) { d = tie; layer = 'Tie'; }
      if (button < d) { d = button; layer = 'Button'; }
      return d;
    };
    const blood = (x, y, z) => step(0.02, 0.32, splash(x, y, z, 0.22) + step(16, 52, y) * 0.34 * step(12, 3, abs(x + 1)) * step(-2, 4, z));
    const shirt = ([x, y, z]) => {
      let c = blend(linear(0x8f8d80), linear(0x5a5548), 0.5 + fbm(x * 0.14, y * 0.14, z * 0.14) * 1.5);
      c = blend(c, linear(0x40506a), (abs((((x * 0.8) % 1) + 1) % 1 - 0.5) < 0.1 ? 0.45 : 0));
      c = blend(c, linear(0x2b231b), step(0.05, 0.5, fbm(x * 0.3, y * 0.2 + 7, z * 0.3)) * 0.8);
      return blend(c, blend(gore[0], gore[1], 0.5 + noise(x, y, z)), blood(x, y, z)).map((v) => v * (1 + 0.1 * noise(x * 6, y * 6, z * 6)));
    };
    const upper = (x, y, z) => {
      const r = hypot(x, z), folds = 0.5 * sin(y * 0.62 + 2.6 * noise(x * 0.12, y * 0.12, z * 0.12)) + 0.5 * fbm(x * 0.22, y * 0.22, z * 0.22, 3);
      return smax(bone(x, y, z, [0, 0, 0], [0, 28, 0], 6.2, 5.1) + folds * 0.55, y - 33, 0.4) + r * 0;
    };
    const fore = (torn) => (x, y, z) => {
      let d = smin(bone(x, y, z, [0, 0, 0], [0, 25, 0], 4, 2.35), egg(x, y - 7, z + 0.5, 4.2, 9, 3.9), 2);
      d = smin(d, bone(x, y, z, [1.6, 9, 1.4], [0.8, 25, 1.7], 0.5, 0.4), 0.7);
      d = smin(d, bone(x, y, z, [-1.4, 9, 1.4], [-0.7, 25, 1.7], 0.5, 0.4), 0.7);
      d -= 0.16 * step(0.09, 0, abs(fbm(x * 0.3, y * 0.16, z * 0.3, 2)));
      const bite = egg(x + 1.5, y - 15, z - 3, 2.1, 3.4, 1.5) + 0.5 * noise(x, y, z);
      d = smax(d, -bite, 0.2) + 0.06 * fbm(x * 1.3, y * 1.3, z * 1.3);
      layer = bite < 0.35 ? 'Gore' : 'Skin';
      const end = torn ? 7 + 2.6 * noise(atan2(x, z) * 1.8, 1, 4) : 20.5;
      const cuff = max(abs(hypot(x, z) - mix(5.4, 3.7, clamp(y / 24)) - 0.45 * fbm(x * 0.3, y * 0.3, z * 0.3) - 0.35 * sin(y * 0.9 + noise(x * 0.2, y * 0.2, z * 0.2) * 3) * 0.7) - 0.24, y - end, -y - 1);
      if (cuff < d) { d = cuff; layer = 'Cloth'; }
      return d;
    };
    const paintLayer = (f) => (p) => {
      f(...p);
      if (layer === 'Cloth') return shirt(p);
      if (layer === 'Tie') return blend(blend(linear(0x2a3a52), linear(0x9a8a4a), ((p[0] + p[1]) * 0.35 % 1 + 1) % 1 < 0.22 ? 0.8 : 0), gore[1], blood(p[0], p[1], p[2]) * 0.8);
      if (layer === 'Button') return linear(0x8a8674);
      if (layer === 'Gore') return blend(gore[0], gore[1], 0.5 + noise(...p));
      return blend(corpse(p), gore[0], blood(...p) * 0.9);
    };
    const kindLayer = (f) => (p) => (f(...p), layer === 'Skin' ? 'Skin' : layer === 'Gore' ? 'Wet' : 'Cloth');
    const make = (sdf, lo, hi, h) => sculpt({ sdf, lo, hi, h, paint: paintLayer(sdf), kind: kindLayer(sdf), occlusion: 0.6 });
    const chains = pose({
      curl: [[1, -2, 1], [-1, 2, -1], [1, 1, -2], [1, -1, 0]],
      splay: [14, 3, -8, -21],
      thumb: [[2.2, 2.6, 0.6], [5, 5.2, 0.9], [6.9, 7.4, 0.8], [8.1, 9.6, 0.7]],
    });
    const claw = handField({ chains, palm: openPalm(chains), wrist: [0, 0.6, 0], elbow: [0, -6, -0.6], thin: 0.86, undead: true, flat: 0.92 });
    const paintClaw = (p, n) => {
      const [x, y, z] = p;
      claw(x, y, z);
      if (part === 'Nail') return linear(0x3a2f1f);
      let c = corpse(p);
      // Flesh pressed on the glass turns pale around a smear of blood.
      c = blend(c, linear(0xb9ae98), step(0.7, 0.9, z) * step(0.6, 0.95, n[2]) * 0.6);
      c = blend(c, gore[0], step(0.02, 0.28, splash(x * 1.6, y, z, 0.4)));
      c = blend(c, gore[0], step(9, 13, y) * 0.5);
      const hole = ball(x + 0.6, y - 5.4, z + 1.9, 1.05);
      return blend(c, gore[1], step(0.5, 0.1, hole));
    };
    const legs = (x, y, z) => smin(bone(abs(x), y, z, [8, 0, 0], [9, -42, 1], 9, 6.6), bone(abs(x), y, z, [9, -42, 1], [9.5, -84, -1], 6.6, 5.6), 3) + 0.7 * fbm(x * 0.12, y * 0.1, z * 0.12) + 0.4 * sin(y * 0.4 + x * 0.3);
    return {
      file: 'zombie-body',
      nodes: {
        Torso: make(torso, [-25, 0, -15], [25, 58, 16], 0.36),
        Upper: make(upper, [-8, -8, -8], [8, 34, 8], 0.34),
        ForeL: make(fore(true), [-7, -6, -7], [7, 28, 7], 0.24),
        ForeR: make(fore(false), [-7, -6, -7], [7, 28, 7], 0.24),
        Claw: sculpt({ sdf: claw, lo: [-6.5, -9, -4.5], hi: [10.5, 23, 3.5], h: 0.13, paint: paintClaw, kind: handKind(claw) }),
        Legs: sculpt({ sdf: legs, lo: [-20, -86, -12], hi: [20, 10, 12], h: 0.9, occlusion: 0.3, kind: () => 'Cloth', paint: ([x, y, z]) => blend(linear(0x23252a), linear(0x3a3128), 0.5 + fbm(x * 0.2, y * 0.2, z * 0.2)) }),
      },
    };
  },
  // The same hands, lighter, for the weapon rig.
  arms: () => jobs.hands(0.4, 'arms', 'assets/actors'),
  hands(h = 0.2, file = 'player-hands', dir) {
    const build = (field, sleeve, lo, hi) => {
      const f = sleeved(field, ...sleeve);
      return sculpt({ sdf: f, lo, hi, h, paint: paintPlayer(f), kind: handKind(f) });
    };
    const reach = pose({ curl: [[14, 18, 14], [20, 24, 16], [26, 28, 18], [32, 28, 20]], splay: [9, 2, -5, -13], thumb: [[2.2, 2.6, 0.8], [4.6, 5, 2.3], [5.9, 7.4, 3.2], [6.5, 9.6, 3.6]] });
    const wheel = pose({ curl: [[58, 66, 44], [62, 68, 46], [66, 68, 46], [70, 66, 46]], splay: [4, 1, -3, -8], thumb: [[2.2, 2.6, 0.8], [3.9, 5, 2.9], [3.4, 7.2, 4.6], [2.4, 8.9, 5.5]] });
    // The firing grip is posed directly around the revolver, in its own space.
    const G = [
      [[3.05, 1.0, 2.4], [2.65, 1.7, -2.0], [1.2, 1.6, -4.1], [-0.6, 1.5, -4.2]],
      [[3.2, -0.7, 2.8], [2.7, -1.2, -1.0], [-1.1, -1.3, -1.5], [-2.75, -1.4, 0.9]],
      [[3.1, -2.5, 3.6], [2.6, -2.9, 0.2], [-1.1, -3.0, -0.3], [-2.7, -3.1, 2.1]],
      [[2.8, -4.1, 4.6], [2.4, -4.5, 1.6], [-0.9, -4.6, 1.1], [-2.4, -4.7, 3.1]],
      [[1.4, 1.0, 6.3], [-1.7, 2.0, 4.6], [-2.75, 2.5, 1.7], [-2.7, 2.5, -0.8]],
    ].map((points, i) => ({ points, r: [0.88, 0.92, 0.88, 0.78, 1.02][i], back: () => (i === 4 ? [-0.8, 0.6, 0] : [-0.95, 0, -0.3]) }));
    const W = [2.0, -2.6, 11.5];
    const grip = handField({
      chains: G, wrist: W, elbow: [4.6, -7.5, 33],
      palm: [...G.slice(0, 4).map((c, i) => [[2.3 - i * 0.2, -1.4 - i * 0.7, 10.6], c.points[0], 1.35, 1.12]), [[1.1, -1.8, 10.5], [1.1, 0.7, 6.6], 1.6, 1.35], [[1.6, -3.6, 10.2], [1.9, -4.2, 6], 1.5, 1.3]],
    });
    const plain = (chains) => handField({ chains, palm: openPalm(chains), wrist: [0, 0.6, 0], elbow: [0.5, -26, -1.5] });
    const arm = [[0.1, -5.5, -0.3], [0.6, -36, -2], 4.1, 6];
    return {
      file, dir,
      nodes: {
        Grip: build(grip, [[2.6, -3.9, 16.4], [6.2, -11, 44], 4.0, 6], [-6, -20, -7], [15, 6, 45]),
        Reach: build(plain(reach), arm, [-7, -37, -9], [9, 21, 9]),
        Wheel: build(plain(wheel), arm, [-7, -37, -9], [9, 18, 9]),
      },
    };
  },
  lap() {
    let cloth = 'Jean';
    const lap = (x, y, z) => {
      const s = abs(x), folds = 0.55 * fbm(x * 0.16, y * 0.16, z * 0.16, 4) + 0.35 * sin(z * 0.75 + x * 0.35 + 3 * noise(x * 0.12, y * 0.12, z * 0.12)) * step(22, 34, z) + 0.3 * sin(z * 0.9 + y * 0.5) * step(-1, -9, z);
      let legs = bone(s, y, z, [8.6, 58, 36], [13, 65, -9], 8.2, 6.6);
      legs = smin(legs, bone(s, y, z, [13, 65, -9], [11, 27, -52], 6.4, 5), 3) + folds;
      const seam = s - 8.6 - ((36 - z) / 45) * 4.4;
      legs -= 0.12 * step(0.35, 0.1, abs(seam + 5.6)) * step(-9, -6, z);
      let coat = egg(x, y - 80, z - 41, 18.5, 28, 11.5) + 0.7 * fbm(x * 0.13, y * 0.13, z * 0.13, 4) + 0.35 * sin(y * 0.5 + 2 * noise(x * 0.15, y * 0.1, z * 0.1));
      const zip = max(abs(x) - 0.35 - 0.1 * (sin(y * 7) > 0 ? 1 : 0), abs(coat) - 0.35);
      cloth = 'Jean';
      let d = legs;
      if (coat < d) { d = coat; cloth = 'Coat'; }
      if (zip < d && z < 41) { d = zip; cloth = 'Zip'; }
      return d + 0.03 * noise(x * 4, y * 4, z * 4);
    };
    const paint = (p) => {
      const [x, y, z] = p;
      lap(x, y, z);
      if (cloth === 'Zip') return linear(0x8d8874);
      if (cloth === 'Coat') return jacket(p);
      let c = blend(linear(0x2c3a50), linear(0x5b6a80), 0.35 + fbm(x * 0.1, y * 0.1, z * 0.1) + 0.35 * step(12, -6, z) * step(60, 72, y));
      c = blend(c, linear(0x241c16), step(0.05, 0.5, fbm(x * 0.2, y * 0.2 + 3, z * 0.2)) * 0.7);
      c = blend(c, gore[0], step(0.12, 0.3, splash(x, y * 2, z, 0.2)) * 0.9);
      return c.map((v) => v * (1 + 0.16 * (sin((x + z) * 14) * 0.5 + noise(x * 7, y * 7, z * 7) * 0.5)));
    };
    return { file: 'player-lap', nodes: { Lap: sculpt({ sdf: lap, lo: [-23, 22, -60], hi: [23, 96, 50], h: 0.42, paint, kind: () => 'Cloth', occlusion: 0.4 }) } };
  },
  // Hollow Park's boss. Modelled in its bind pose, facing -z, in one skin so
  // the game can weight it to the shared skeleton. See src/zombies/Boss.js.
  boss() {
    let layer = 'Hide';
    // Dead branches have rooted in the hump. A fixed recursion keeps them stable.
    const limbs = [];
    const grow = (a, dir, len, r, depth, id) => {
      const b = a.map((v, i) => v + dir[i] * len);
      limbs.push([a, b, r, r * 0.68]);
      if (!depth) return;
      for (let k = 0; k < 2; k++) {
        const j = (n) => (hash(id * 7 + k, n, depth) - 0.5) * 1.5, d = [dir[0] + j(1), dir[1] + j(2) * 0.6 + 0.12, dir[2] + j(3)], l = hypot(...d);
        grow(b, d.map((v) => v / l), len * (0.62 + 0.25 * hash(id, k, 9)), r * 0.64, depth - 1, id * 2 + k + 1);
      }
    };
    grow([15, 164, -20], [0.45, 0.82, -0.36], 24, 3.1, 3, 3);
    grow([-13, 166, -22], [-0.5, 0.8, -0.34], 27, 3.4, 3, 11);
    grow([2, 160, -30], [0.1, 0.62, -0.78], 17, 2.6, 2, 23);
    grow([31, 156, -8], [0.8, 0.58, -0.1], 11, 1.9, 2, 31);
    const boils = [[17, 128, 21, 4.4], [9, 121, 28, 2.8], [23, 119, 17, 3.1], [-29, 154, 3, 5], [-24, 162, 3, 3], [-35, 148, 6, 2.7], [14, 160, -18, 4.6], [-8, 98, 21, 2.6], [47, 126, 6, 3], [-60, 100, 8, 3.2], [-19, 66, 13, 2.8]];
    const claws = [[-1, -0.34, 1], [-0.35, -0.5, 1], [0.35, -0.5, 1], [1, -0.34, 1]];
    const face = (x, y, z) => {
      // Head space: the origin sits between the ears.
      const s = abs(x);
      let kind = 'Hide';
      let d = egg(x, y - 3.4, z + 1.5, 9, 10, 10.4);
      d = smin(d, egg(x, y + 5, z - 3, 8.6, 8.4, 8), 4);
      d = smin(d, bone(s, y, z, [1.2, 2.7, 9], [6.8, 3.6, 5.4], 1.5, 1.2), 1.4);
      d = smin(d, egg(s - 6, y + 2.2, z - 5.4, 2.2, 1.4, 2.4), 2.2);
      d = smin(d, bone(s, y, z, [7.4, -4, 0], [4, -11.4, 7.2], 2.1, 1.8), 2.6);
      d = smin(d, egg(x, y + 11.6, z - 7.4, 4, 2, 2.4), 2);
      d = smax(d, -egg(s - 9.6, y - 2.4, z - 3.6, 1.8, 3.6, 3.4), 2);
      // Rotted nose, twin sockets and a third above the brow.
      d = smax(d, -(egg(s - 0.75, y + 1.5, z - 10.4, 0.75, 1.5, 1.8) + 0.2 * noise(x * 2, y * 2, z * 2)), 0.35);
      d = smax(d, -egg(s - 3.9, y - 0.3, z - 9.6, 2.2, 1.6, 2.6), 0.8);
      d = smax(d, -egg(x, y - 6.8, z - 9.7, 2.3, 2.9, 2.5), 0.8);
      d = smin(d, smax(ball(s - 3.9, y - 0.3, z - 7, 1.9), -egg(s - 3.9, y - 0.25 + 0.16 * (s - 4), z - 9, 1.6, 0.86, 1.8), 0.18), 0.45);
      d = smin(d, smax(ball(x, y - 6.8, z - 7, 2.45), -egg(x, y - 6.8, z - 9.6, 1.12, 2.0, 2.1), 0.2), 0.5);
      for (let k = 0; k < 5; k++) d += 0.12 * sin(y * 2.7 + s * 0.9 + k) * step(4, 6.5, y) * step(2.2, 4.4, s) * step(2, 6, z) * 0.4;
      const maw = egg(x, y + 6.6, z - 9.4, 5.2 + 0.2 * noise(x, y * 2, 2), 3.1, 5.4);
      if (z > 5) d = smin(d, max(abs(maw) - 0.7, abs(d) - 0.75), 0.5);
      d = smax(d, -maw, 0.4);
      d = smax(d, -egg(x, y + 6.4, z - 4, 4.8, 3.6, 5.4), 0.3);
      d += 0.16 * fbm(x * 0.9, y * 0.9, z * 0.9, 4) + 0.03 * noise(x * 5, y * 5, z * 5);
      for (let i = 0; i < 9; i++) for (const up of [1, -1]) {
        const t = ((i - 4) / 4) * 1.15, tx = 4.3 * sin(t), tz = 5.4 + 4.4 * cos(t), big = up < 0 && (i === 1 || i === 7) ? 1.9 : 1, l = (1.7 + 0.8 * hash(i, 4, up + 2)) * big;
        const base = up > 0 ? -3.9 : -9.2, q = bone(x, y, z, [tx, base, tz], [tx * (big > 1 ? 1.12 : 0.96), base - up * l, tz + (big > 1 ? 1.4 : 0.1)], 0.62 * sqrt(big), 0.1);
        if (q < d) { d = q; kind = 'Tooth'; }
      }
      const gum = max(abs(hypot(x / 4.3, (z - 5.4) / 4.4) - 0.96) * 3.4 - 0.75, abs(abs(y + 6.55) - 3.1) - 0.75, 5 - z);
      if (gum < d) { d = gum; kind = 'Maw'; }
      const tongue = egg(x + 0.4, y + 8.8, z - 8.6, 2.2, 0.9, 5) + 0.12 * noise(x * 3, y * 3, z * 3);
      if (tongue < d) { d = tongue; kind = 'Maw'; }
      const eye = min(ball(s - 3.9, y - 0.3, z - 7.15, 1.6), ball(x, y - 6.8, z - 7.15, 2.15));
      if (eye < d) { d = eye; kind = 'Eye'; }
      return [d, kind];
    };
    const HEAD = [0, 171, 19];
    const hide = (X, y, Z, fine = false) => {
      const x = -X, z = -Z, s = abs(x);
      layer = 'Hide';
      const warp = fbm(x * 0.07, y * 0.07, z * 0.07, 3);
      let d = egg(x, y - 95, z, 23, 17, 18);
      d = smin(d, egg(x, y - 112, z - 7, 27, 23, 22), 8);
      d = smin(d, egg(x, y - 139, z + 1, 33, 24, 21), 9);
      d = smin(d, egg(x + 2, y - 155, z + 13, 27, 19, 17), 9);
      // Slabs of muscle over the ribs, shoulders, arms and thighs.
      d = smin(d, egg(s - 14, y - 142, z - 14, 14, 10, 8), 4);
      d = smin(d, egg(s - 34, y - 149, z, 14, 13, 14), 5);
      d = smin(d, bone(s, y, z, [6, 160, 0], [30, 154, -2], 9, 8), 6);
      d = smin(d, bone(s, y, z, [36, 148, 0], [55, 113, 1], 10.5, 8.2), 4);
      d = smin(d, egg(s - 45, y - 131, z - 4, 10, 12, 10), 5);
      d = smin(d, bone(s, y, z, [55, 113, 1], [71, 78, 9], 9.6, 6.2), 3);
      d = smin(d, egg(s - 60, y - 102, z - 3, 10.5, 13, 10), 4);
      d = smin(d, bone(s, y, z, [15, 92, 0], [20, 50, 5], 14.5, 9.8), 6);
      d = smin(d, egg(s - 19, y - 73, z - 4, 13, 17, 13.5), 5);
      d = smin(d, bone(s, y, z, [20, 50, 5], [21, 11, -2], 9.2, 6.6), 3.5);
      d = smin(d, egg(s - 21, y - 33, z + 4, 9, 13, 9.6), 4);
      d = smin(d, egg(s - 20, y - 50, z - 10, 6.4, 6.4, 5), 3);
      d = smin(d, bone(s, y, z, [21, 6, -5], [24, 4.4, 14], 7.4, 5.6), 4);
      for (let k = 0; k < 3; k++) d = smin(d, bone(s, y, z, [20 + k * 4.4, 4.4, 13], [20 + k * 5.4, 3, 21.5], 3.4, 2.3), 1.2);
      // Hands end in four curled talons and a thumb.
      d = smin(d, egg(s - 75, y - 69, z - 11, 7, 9.4, 6.6), 3);
      const nails = [];
      claws.forEach(([a, , ], i) => {
        const bx = 77 + i * 0.6 - 1, bz = 6.5 + i * 3.6, kx = bx + 4 - i, tx = kx - 5;
        d = smin(d, bone(s, y, z, [bx, 64, bz], [kx, 53, bz + 2 + a], 2.9, 2.5), 1.3);
        d = smin(d, bone(s, y, z, [kx, 53, bz + 2 + a], [tx, 44, bz + 5 + a], 2.5, 1.9), 0.8);
        nails.push([[tx, 44.5, bz + 5 + a], [tx - 5, 36, bz + 7 + a]]);
      });
      d = smin(d, bone(s, y, z, [70, 70, 16], [65, 60, 22], 3, 2.3), 1.6);
      nails.push([[65, 60, 22], [61, 52, 25]]);
      // Ribs, spine and tendons push through. The belly is stitched shut.
      d += 0.9 * sin(y * 0.82 + s * 0.2) * step(118, 128, y) * step(146, 138, y) * step(10, 20, s) * step(33, 26, s);
      d -= 1.7 * Math.exp(-((x * 0.24) ** 2)) * (0.5 + 0.5 * sin(y * 0.72)) * step(-8, -14, z) * step(88, 100, y);
      d += 0.5 * (1 - abs(sin(s * 0.55 + y * 0.12 + warp * 4))) * step(26, 36, s) * step(156, 140, y);
      const cut = x + 5 + 0.14 * (y - 112) + 1.6 * noise(y * 0.16, 2, 1);
      const seam = max(abs(cut) - 0.7, abs(y - 112) - 21, 10 - z);
      d = smax(d, -max(seam, abs(d) - 2.2), 0.7);
      d += warp * 1.9 + 0.62 * fbm(x * 0.32, y * 0.32, z * 0.32, 4) + 0.13 * noise(x * 1.7, y * 1.7, z * 1.7);
      d -= 0.4 * step(0.06, 0, abs(fbm(x * 0.1 + 4, y * 0.07, z * 0.1, 3)));
      const stitch = max(hypot(((y * 0.32) % 1 + 1) % 1 - 0.5, 0) * 3 - 0.42, abs(cut) - 3.6, abs(d) - 0.55, abs(y - 112) - 20, 10 - z);
      if (stitch < d) { d = stitch; layer = 'Twine'; }
      for (const [a, b, c, r] of boils) {
        const q = ball(x - a, y - b, z - c, r) + 0.25 * noise(x * 0.8, y * 0.8, z * 0.8);
        if (q < d + 0.2) layer = 'Boil';
        d = smin(d, q, 1.6);
      }
      for (const [a, b] of nails) { const q = bone(s, y, z, a, b, 1.7, 0.3); if (q < d) { d = q; layer = 'Claw'; } }
      for (let k = 0; k < 3; k++) { const q = bone(s, y, z, [20 + k * 5.2, 3.2, 21], [20 + k * 5.7, 1.4, 25.5], 1.4, 0.3); if (q < d) { d = q; layer = 'Claw'; } }
      if (y > 145 && z < 12) for (const [a, b, r, q] of limbs) {
        const w = bone(x, y, z, a, b, r, q) + 0.28 * sin(atan2(x - a[0], z - a[2]) * 5 + y * 0.6) * min(1, r / 2);
        if (w < d) layer = 'Bark';
        d = smin(d, w, 1.2);
      }
      const neck = bone(x, y, z, [0, 153, 2], [0, 166, 14], 14, 10.5);
      if (y > 140) d = smin(d, neck + 0.5 * sin(atan2(x, z - 6) * 13) * step(140, 152, y), 5);
      // The head has its own finer mesh; this pass leaves a stump beneath it.
      if (fine) {
        const [f, k] = face(x - HEAD[0], y - HEAD[1], z - HEAD[2]);
        if (f < d) layer = k;
        d = k === 'Hide' ? smin(d, f, 3) : min(d, f);
      }
      return d;
    };
    const tone = [0x4d6a2c, 0x2c4420, 0x7b8a3c, 0x18261a, 0x5d4a35].map(linear);
    const paint = (fine) => (p) => {
      hide(...p, fine);
      const [X, y, Z] = p, x = -X, z = -Z, l = layer;
      if (l === 'Eye') {
        const q = [x, y - HEAD[1], z - HEAD[2]], mid = q[1] > 3.4;
        const a = mid ? hypot(q[0] * 1.9, (q[1] - 6.8) * 0.62) : hypot((abs(q[0]) - 3.75) * 1.5, (q[1] - 0.3) * 0.8);
        let c = blend(linear(0xffd23c), linear(0xe8801a), step(0.4, 1.3, a));
        c = blend(c, linear(0x7a1206), step(1.1, 1.7, a));
        return blend(c, [0.004, 0.003, 0.002], step(0.5, 0.36, a));
      }
      if (l === 'Tooth') return blend(linear(0xb7a878), linear(0x4b3a1c), 0.4 + noise(x * 2, y * 2, z * 2));
      if (l === 'Maw') return blend(linear(0x4d0f16), linear(0x1b0507), 0.5 + noise(x, y, z));
      if (l === 'Claw') return blend(linear(0x2a2418), linear(0x0d0b08), 0.5 + noise(x, y, z));
      if (l === 'Twine') return linear(0x8c7a55);
      if (l === 'Boil') return blend(linear(0xa9c23a), linear(0x5f7a22), 0.5 + fbm(x * 0.5, y * 0.5, z * 0.5) * 1.6);
      if (l === 'Bark') return blend(linear(0x4a3c2c), linear(0x1d1712), 0.5 + fbm(x * 0.6, y * 0.18, z * 0.6) * 1.7);
      let c = blend(tone[0], tone[1], 0.5 + fbm(x * 0.06, y * 0.06, z * 0.06) * 1.8);
      c = blend(c, tone[2], step(0.02, 0.4, fbm(x * 0.1 + 8, y * 0.1, z * 0.1)) * 0.75 + step(4, 16, z) * step(92, 104, y) * step(134, 122, y) * 0.4);
      c = blend(c, tone[4], step(0.12, 0.42, fbm(x * 0.14, y * 0.14 + 30, z * 0.14)) * 0.6);
      c = blend(c, tone[3], (1 - step(0, 0.03, abs(fbm(x * 0.1 + 4, y * 0.07, z * 0.1, 3)))) * 0.75);
      // Mud to the knees, moss across the hump, old blood on the hands and chin.
      c = blend(c, linear(0x1c150d), step(44, 4, y + 9 * noise(x * 0.2, y * 0.2, z * 0.2)) * 0.8);
      c = blend(c, blend(linear(0x3d5a16), linear(0x70842a), 0.5 + noise(x * 1.2, y * 1.2, z * 1.2)), step(0.02, 0.25, fbm(x * 0.22, y * 0.22, z * 0.22) + step(-2, -20, z) * step(138, 160, y) * 0.35) * 0.85);
      c = blend(c, gore[0], step(74, 52, y) * step(50, 62, abs(x)) * step(-0.15, 0.2, splash(x, y, z, 0.2)) * 0.9);
      c = blend(c, gore[0], step(0.2, 0.42, splash(x, y, z, 0.16) + 0.42 * step(9, 3, abs(x)) * step(6, 18, z) * step(130, 152, y) * step(168, 161, y)) * 0.85);
      return c.map((v) => v * (1 + 0.2 * noise(x * 2.6, y * 2.6, z * 2.6)));
    };
    const kind = (fine) => (p) => (hide(...p, fine), layer);
    const make = (fine, lo, hi, h) => sculpt({ sdf: (x, y, z) => hide(x, y, z, fine), lo, hi, h, paint: paint(fine), kind: kind(fine), occlusion: 0.75 });
    return {
      file: 'boss', dir: 'assets/actors',
      nodes: {
        Body: make(false, [-92, -4, -36], [92, 236, 80], 1.02),
        Head: make(true, [-13, 157.5, -36], [13, 186, -8], 0.36),
      },
    };
  },
  // A scarlet macaw, perched with its feet at the origin and facing -z.
  parrot() {
    let layer = 'Feather', shade = 0;
    // Overlapping vane scales. Returns relief and records the shaft and rim.
    const scales = (u, v, relief) => {
      let best = 0; shade = 0;
      for (let k = 0; k < 2; k++) {
        const row = floor(v) + k, cu = u + (row & 1) * 0.5, a = cu - floor(cu) - 0.5, t = v - row + 1;
        const tip = 1.16 - 1.5 * a * a * 2;
        if (t > tip || t < 0) continue;
        const height = 0.35 + 0.65 * (t / 1.2);
        if (height > best) { best = height; shade = 0.42 * step(0.2, 0, tip - t) + 0.3 * step(0.06, 0.01, abs(a)) - 0.2 * sin((t * 9 + abs(a) * 14) * 3); }
      }
      return best * relief;
    };
    const red = [0xc0140f, 0x7d0a0c].map(linear), blue = [0x1450b4, 0x0b2a6b].map(linear), gold = [0xf0b414, 0xb77c0a].map(linear), green = linear(0x2f7d3a);
    const tint = (pair, x, y, z, s = 0.7) => blend(pair[0], pair[1], 0.35 + 0.7 * noise(x * s, y * s, z * s) + shade * 0.7).map((v) => v * (1 + 0.14 * noise(x * 7, y * 7, z * 7)));
    const flip = (f) => (x, y, z) => f(-x, y, -z);
    const trunk = (x, y, z) => {
      layer = 'Feather';
      const s = abs(x);
      let d = bone(x, y, z, [0, 6.5, -2.6], [0, 17.5, 0.6], 4, 5.3);
      d = smin(d, bone(x, y, z, [0, 17, 0.6], [0, 24, 1.8], 5, 3.7), 2.4);
      d = smin(d, egg(s - 2.1, y - 5, z - 0.2, 2.1, 3.4, 2.3), 1.6);
      const a = atan2(x, z + 1.6);
      d -= scales(a * 5.1, -y * 0.94 + 40, 0.15) * step(27, 23, y);
      const mark = shade;
      d += 0.045 * noise(x * 4, y * 1.6, z * 4);
      for (const side of [-1, 1]) {
        const leg = bone(x, y, z, [side * 2, 3.4, 0.4], [side * 2, 1.1, 0.5], 0.62, 0.5);
        let foot = leg;
        for (const [tx, tz] of [[0.75, 3], [-0.55, 3], [0.8, -2.5], [-0.6, -2.5]]) {
          foot = smin(foot, bone(x, y, z, [side * 2, 1, 0.5], [side * 2 + tx, 0.75, 0.5 + tz * 0.62], 0.46, 0.4), 0.25);
          foot = smin(foot, bone(x, y, z, [side * 2 + tx, 0.75, 0.5 + tz * 0.62], [side * 2 + tx * 1.2, 0.3, 0.5 + tz], 0.4, 0.3), 0.15);
          const nail = bone(x, y, z, [side * 2 + tx * 1.2, 0.35, 0.5 + tz], [side * 2 + tx * 1.25, -0.35, 0.5 + tz * 1.2], 0.24, 0.06);
          if (nail < d && nail < foot) { d = nail; layer = 'Beak'; }
        }
        foot += 0.035 * sin(y * 9 + z * 9);
        if (foot < d) { d = foot; layer = 'Scale'; }
      }
      shade = mark;
      return d;
    };
    const skull = (x, y, z) => {
      // Origin at the base of the skull.
      layer = 'Feather';
      const s = abs(x);
      let d = egg(x, y - 3.4, z - 0.4, 3.65, 4.1, 4.5);
      d = smin(d, bone(x, y, z, [0, 1.6, -0.6], [0, -3, -0.9], 3.6, 3.5), 2);
      const patch = egg(s - 3.1, y - 2.9, z - 2.5, 2, 2.2, 2.6);
      d -= scales(atan2(x, z) * 5.6, -y * 1.9 + 40, 0.07) * step(-0.3, 0.3, patch);
      const mark = shade;
      d += 0.03 * noise(x * 6, y * 3, z * 6);
      if (patch < 0) { layer = 'Bare'; d += 0.05 * sin(y * 7 + z * 1.6) * step(0, -0.25, patch); }
      d = smax(d, -ball(s - 3.75, y - 4.1, z - 2.5, 0.72), 0.2);
      d = smin(d, smax(ball(s - 3.2, y - 4.1, z - 2.5, 0.86), -ball(s - 4.0, y - 4.1, z - 2.5, 0.62), 0.06), 0.12);
      const eye = ball(s - 3.24, y - 4.1, z - 2.5, 0.68);
      if (eye < d) { d = eye; layer = 'Eye'; }
      // Hooked upper mandible over a short scoop.
      let hook = bone(x * 1.18, y, z, [0, 3.7, 3.7], [0, 3.3, 6.2], 2.3, 1.85);
      hook = smin(hook, bone(x * 1.3, y, z, [0, 3.2, 6.2], [0, 0.6, 7.5], 1.75, 1.0), 1);
      hook = smin(hook, bone(x * 1.3, y, z, [0, 0.6, 7.5], [0, -1.7, 6.9], 0.95, 0.12), 0.5);
      hook = smax(hook, 1.35 - y + (z - 7) * -1.6 - 1.4 * step(5.6, 7, z) * 3, 0.3) + 0.025 * sin(y * 5 + z * 3);
      let scoop = bone(x * 1.1, y, z, [0, 0.5, 3.4], [0, -0.3, 5.5], 1.7, 1.05);
      scoop = smax(scoop, y - 1.05, 0.2);
      const nostril = ball(s - 0.75, y - 5.1, z - 5.2, 0.24);
      hook = smax(hook, -nostril, 0.08);
      if (hook < d) { d = hook; layer = 'Ivory'; }
      if (scoop < d) { d = scoop; layer = 'Beak'; }
      shade = mark;
      return d;
    };
    // One flight feather: a cambered blade with a shaft and barbs.
    const blade = (x, y, z, a, b, w, up, thick = 0.17) => {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...u), U = u.map((v) => v / l);
      const k = U[0] * up[0] + U[1] * up[1] + U[2] * up[2], n0 = up.map((v, i) => v - U[i] * k), nl = hypot(...n0), N = n0.map((v) => v / nl);
      const S = [U[1] * N[2] - U[2] * N[1], U[2] * N[0] - U[0] * N[2], U[0] * N[1] - U[1] * N[0]], q = [x - a[0], y - a[1], z - a[2]];
      const t = (q[0] * U[0] + q[1] * U[1] + q[2] * U[2]) / l, c = q[0] * S[0] + q[1] * S[1] + q[2] * S[2], h = q[0] * N[0] + q[1] * N[1] + q[2] * N[2];
      const width = w * sqrt(clamp(t * 5 + 0.25)) * sqrt(clamp((1.02 - t) * 4.2));
      const d = max((abs(c) - width) * 0.8, (abs(h + 0.1 * c * c / w) - thick - 0.09 * step(0.2, 0, abs(c))) * 0.95, -t * l, (t - 1.02) * l);
      return [d, 0.55 * step(0.16, 0.03, abs(c)) + 0.3 * step(0.75, 1, abs(c) / (width + 0.01)) - 0.16 * sin((t * l + abs(c) * 0.9) * 8), t];
    };
    const layered = (blades) => (x, y, z) => {
      let d = 1e3; layer = 'Feather'; let mark = 0, id = 0;
      blades.forEach((b, i) => { const [q, m] = blade(x, y, z, ...b.shape); if (q < d) { d = q; mark = m; id = i; } });
      shade = mark; layered.id = blades[id];
      return d;
    };
    const tailField = layered(Array.from({ length: 11 }, (_, i) => {
      const k = i - 5, long = 1 - abs(k) * 0.085;
      return { shape: [[k * 0.34, 7, -3.4 - abs(k) * 0.1], [k * 0.78, 7 - 33 * long, -4.4 - 11.5 * long + abs(k) * 0.35], 1.12, [0, 0.3, -1]], k: abs(k) };
    }));
    // The folded wing hugs the flank; primaries cross above the tail.
    const folded = [];
    for (let i = 0; i < 9; i++) folded.push({ hue: blue, shape: [[5.1 - i * 0.12, 15 - i * 0.55, -0.6 - i * 0.45], [2.6 - i * 0.22, -5.4 + i * 1.25, -7.6 + i * 0.32], 1.15, [1, 0.1, -0.42 - i * 0.04]] });
    for (let i = 0; i < 8; i++) folded.push({ hue: i < 5 ? gold : blue, shape: [[5.55, 18 - i * 0.2, 2.4 - i * 0.92], [5.5 - i * 0.16, 8.4 + i * 0.12, 0.6 - i * 0.98], 0.98, [1, 0.12, -0.2]] });
    const foldedField = (x, y, z) => {
      let d = layered(folded)(x, y, z);
      const id = layered.id, mark = shade;
      let cover = egg(x - 4.15, y - 17.4, z + 0.5, 1.75, 5.4, 4.5);
      cover -= scales(z * 1.05, -y * 1.1 + 40, 0.14);
      const m = shade;
      layered.id = id; shade = mark;
      if (cover < d) { d = cover; layered.id = { hue: red }; shade = m; }
      return d;
    };
    const open = [];
    for (let i = 0; i < 10; i++) { const a = -0.12 + i * 0.155; open.push({ hue: blue, shape: [[21 - i * 0.7, 0, -0.6], [21 - i * 0.7 + 19 * cos(a), 0.2 - i * 0.03, -0.6 - 19 * sin(a)], 1.5, [0, 1, 0]] }); }
    for (let i = 0; i < 10; i++) open.push({ hue: blue, shape: [[14.5 - i * 1.5, 0, -1], [15.4 - i * 1.62, -0.3, -15.6 + i * 0.12], 1.35, [0, 1, 0.05]] });
    for (let i = 0; i < 14; i++) open.push({ hue: gold, shape: [[21 - i * 1.55, 0.42, 0.4], [21.6 - i * 1.58, 0.36, -7.6], 1.2, [0, 1, 0.05]] });
    const openField = (x, y, z) => {
      let d = layered(open)(x, y, z);
      const id = layered.id, mark = shade;
      let arm = smin(bone(x, y * 1.35, z, [0, 0, -0.8], [11, 0.6, 1.3], 2.1, 1.7), bone(x, y * 1.35, z, [11, 0.6, 1.3], [22, 0.4, 0.2], 1.7, 1.05), 1);
      arm = smin(arm, egg(x - 10, y - 0.45, z + 1.5, 12, 1, 3.2), 1.2) - scales(x * 0.72, -z * 0.95 + 40, 0.17);
      const m = shade;
      layered.id = id; shade = mark;
      if (arm < d) { d = arm; layered.id = { hue: red }; shade = m; }
      return d;
    };
    const plumage = (f) => (X, y, Z) => { const x = -X, z = -Z; f(x, y, z); return [x, y, z]; };
    const paintBody = (p) => {
      const [x, y, z] = plumage(trunk)(...p);
      if (layer === 'Scale') return blend(linear(0x4d4a4a), linear(0x232224), 0.5 + noise(x * 5, y * 5, z * 5));
      if (layer === 'Beak') return linear(0x100f11);
      return blend(tint(red, x, y, z), linear(0x4d0708), step(9, 3, y) * 0.5);
    };
    const paintHead = (p) => {
      const [x, y, z] = plumage(skull)(...p), s = abs(x);
      if (layer === 'Eye') { const a = hypot(y - 4.1, z - 2.62); return a < 0.27 ? [0.004, 0.004, 0.005] : blend(linear(0xf3dd7a), linear(0xb98a1c), step(0.3, 0.55, a)); }
      if (layer === 'Ivory') return blend(blend(linear(0xe3d3b2), linear(0xb69a72), 0.4 + noise(x * 2, y * 2, z * 2)), linear(0x0d0c0e), max(step(0.9, -0.4, y), step(2.2, 1.45, y + (z - 5) * 0.12) * 0.8));
      if (layer === 'Beak') return blend(linear(0x19171a), linear(0x0a090b), 0.5 + noise(x * 3, y * 3, z * 3));
      if (layer === 'Bare') return blend(blend(linear(0xe9d9c8), linear(0xcfa58f), 0.4 + noise(x * 2, y * 2, z * 2)), red[0], step(0.75, 1, sin(y * 7 + z * 1.6)) * step(0.4, 0.6, noise(z * 3, y * 0.6, 3) * 0.5 + 0.5) * 0.85);
      return tint(red, x, y, z, 1);
    };
    const paintWing = (f) => (p) => { const [x, y, z] = plumage(f)(...p), hue = layered.id.hue; const c = tint(hue, x, y, z, 1.1); return hue === gold ? blend(c, green, step(0.1, 0.5, noise(x * 0.4, y * 0.4, z * 0.4) + 0.35 * step(0.2, 0.7, shade)) * 0.6) : c; };
    const paintTail = (p) => { const [x, y, z] = plumage(tailField)(...p), k = layered.id.k; return blend(tint(red, x, y, z), tint(blue, x, y, z), k > 3 ? 0.95 : step(4 - k * 3, 9 - k * 3, y) * 0.8); };
    const node = (f, paint, lo, hi, h, plain) => sculpt({ sdf: flip(f), lo, hi, h, paint, kind: (p) => (f(-p[0], p[1], -p[2]), plain ? 'Feather' : layer), occlusion: 0.8 });
    return {
      file: 'parrot', dir: 'assets/actors',
      nodes: {
        Trunk: node(trunk, paintBody, [-7, -1, -8], [7, 28, 9], 0.2),
        Skull: node(skull, paintHead, [-5, -4.5, -9.4], [5, 8.6, 5.6], 0.13),
        Tail: node(tailField, paintTail, [-6, -28, 1], [6, 9, 19], 0.2, true),
        Folded: node(foldedField, paintWing(foldedField), [-7.6, -8, -6], [1, 24, 10], 0.19, true),
        Open: node(openField, paintWing(openField), [-42, -3, -5], [3, 3.4, 21], 0.24, true),
      },
    };
  },
  // Mourning angel for the fountain in Hollow Park, facing -z.
  statue() {
    const angel = (X, y, Z) => {
      const x = -X, z = -Z, s = abs(x), a = atan2(x, z);
      const pleat = sin(a * 17 + 1.6 * noise(x * 0.06, y * 0.035, z * 0.06) + y * 0.018) * 0.5 + 0.5;
      let d = bone(x, y, z, [0, 14, 0], [0, 92, 0], 30, 17.5) * 0.92;
      d -= step(118, 60, y) * 2.6 * pleat - 1.2;
      d = smin(d, egg(x, y - 116, z - 1, 19, 25, 13.5), 8);
      d = smin(d, bone(s, y, z, [6, 138, 0], [18, 134, 1], 6.5, 6), 5);
      // Sleeves fall from raised arms; the hands cover the face.
      d = smin(d, bone(s, y, z, [19, 133, 2], [21, 114, 17], 6.6, 7), 4);
      const sleeve = bone(s, y, z, [21, 114, 17], [7, 143, 20], 6.8, 4.4) + 0.5 * sin(y * 0.6 + s * 0.5);
      d = smin(d, sleeve, 3);
      d = smin(d, bone(s, y, z, [20, 112, 17], [21, 88, 14], 4.6, 1.6) + 0.5 * sin(s * 1.2 + y * 0.2), 4);
      for (let k = 0; k < 4; k++) d = smin(d, bone(s, y, z, [6.6 - k * 1.5, 143, 20 + k * 0.7], [4.9 - k * 1.45, 157 - abs(k - 1.4) * 0.9, 17 + k * 0.45], 1.35, 0.95), 0.5);
      let head = egg(x, y - 156, z - 7, 8.8, 11.6, 10.2);
      head = smin(head, bone(x, y, z, [0, 136, 1], [0, 149, 5], 5.6, 5.4), 3);
      const hood = max(egg(x, y - 157, z - 3.5, 12.8, 15.4, 13.8), -egg(x, y - 154, z - 12, 9.6, 13.4, 12.5));
      d = smin(d, head, 1.4);
      d = smin(d, hood + 0.4 * sin(s * 1.1 + y * 0.35), 2);
      // Folded wings: three overlapping tiers of vanes.
      for (let t = 0; t < 3; t++) for (let k = 0; k < 9 - t; k++) {
        const u = k / 8, top = [10 + 10 * u + t * 2, 147 - 6 * u - t * 4, -13 - 3 * t * 0.4], end = [12 + 26 * u, 34 + 62 * u + t * 27, -17 - 5 * u - (2 - t) * 1.6];
        const bx = end[0] - top[0], by = end[1] - top[1], bz = end[2] - top[2], l = hypot(bx, by, bz), q = clamp(((s - top[0]) * bx + (y - top[1]) * by + (z - top[2]) * bz) / (l * l));
        const ox = s - top[0] - bx * q, oy = y - top[1] - by * q, oz = z - top[2] - bz * q, w = 3.5 * sqrt(clamp(q * 5 + 0.2)) * sqrt(clamp((1.03 - q) * 5));
        d = min(d, max(hypot(ox, oy) - w, abs(oz + ox * 0.12) - 0.95 + 0.25 * step(0.4, 0.9, hypot(ox, oy) / (w + 0.1))) * 0.85);
      }
      d = smin(d, bone(s, y, z, [9, 137, -11], [25, 150, -15], 4.6, 3), 4);
      d = smin(d, max(hypot(x, z) - 33 - 1.5 * noise(x * 0.1, 1, z * 0.1), abs(y - 6) - 7), 3);
      // Frost damage and one missing wing tip.
      d = smax(d, -(ball(x + 38, y - 96, z + 21, 11) + 2.4 * noise(x * 0.35, y * 0.35, z * 0.35)), 0.8);
      return d + 0.5 * fbm(x * 0.16, y * 0.16, z * 0.16, 4) + 0.1 * noise(x * 1.4, y * 1.4, z * 1.4);
    };
    const paint = ([x, y, z], n) => {
      let c = blend(linear(0x9a9484), linear(0x5f5c54), 0.5 + fbm(x * 0.07, y * 0.05, z * 0.07) * 1.6);
      c = blend(c, linear(0x24241f), step(0.05, 0.4, fbm(x * 0.2, y * 0.03, z * 0.2) + 0.2 * step(0.2, -0.7, n[1])) * 0.85);
      c = blend(c, linear(0x55602c), step(0.1, 0.4, fbm(x * 0.13, y * 0.13 + 9, z * 0.13) + 0.25 * n[1]) * 0.7);
      return blend(c, linear(0x2a0605), step(9, 1, abs(x)) * step(-14, -20, z) * step(150, 90, y) * step(0.0, 0.3, splash(x * 2, y * 0.4, z, 0.3)) * 0.8);
    };
    return { file: 'statue', dir: 'assets/environments', nodes: { Statue: sculpt({ sdf: angel, lo: [-46, -2, -36], hi: [46, 176, 40], h: 0.95, paint, kind: () => 'Stone', occlusion: 0.8 }) } };
  },
};

export { min, max, abs, sqrt, hypot, sin, cos, atan2, floor, PI, clamp, mix, step, hash, noise, fbm, smin, smax, ball, egg, bone, slab, linear, blend, polygonize, corpse, gore, splash, head, paintHead, kindHead, home };
// Write one GLB. `nodes` maps a node name to its material groups.
export async function save({ file, nodes, dir = 'assets/opening' }) {
  await MeshoptEncoder.ready;
  const doc = new Document(), buffer = doc.createBuffer(), root = doc.createNode(file), materials = new Map();
  doc.createScene().addChild(root);
  let triangles = 0;
  for (const [node, groups] of Object.entries(nodes)) {
    const n = doc.createNode(node);
    root.addChild(n);
    for (const [kind, g] of groups) {
      if (!materials.has(kind)) materials.set(kind, doc.createMaterial(kind));
      const accessor = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
      const prim = doc.createPrimitive().setMaterial(materials.get(kind)).setIndices(accessor('SCALAR', new Uint32Array(g.index)))
        .setAttribute('POSITION', accessor('VEC3', new Float32Array(g.P))).setAttribute('NORMAL', accessor('VEC3', new Float32Array(g.N))).setAttribute('COLOR_0', accessor(g.J ? 'VEC4' : 'VEC3', new Float32Array(g.C)));
      if (g.J) prim.setAttribute('JOINTS_0', accessor('VEC4', new Uint8Array(g.J))).setAttribute('WEIGHTS_0', accessor('VEC4', new Float32Array(g.W)));
      n.addChild(doc.createNode(node + '_' + kind).setMesh(doc.createMesh(node + kind).addPrimitive(prim)));
      triangles += g.index.length / 3;
    }
  }
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const out = path.join(home, dir, file + '.glb');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(out, doc);
  console.log(file.padEnd(14), Math.round(triangles), 'triangles', (fs.statSync(out).size / 1024) | 0, 'KB');
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const wanted = process.argv.slice(2);
  for (const name of wanted.length ? wanted : Object.keys(jobs)) await save(jobs[name]());
}
