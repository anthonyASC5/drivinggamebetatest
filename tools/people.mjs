// Sculpts every rigged character: seven infected and seven survivors.
// Each figure is one signed distance field in the shared bind pose, exported
// at three resolutions with its skin weights and surface finish baked in.
//   node tools/people.mjs [slow medium fast police green scary woman
//                          player dealer kate shifu alex marksman gina nurse sterling mia]
import { min, max, abs, hypot, sin, cos, atan2, floor, PI, clamp, mix, step, hash, noise, fbm, smin, smax, ball, egg, bone, slab, linear, blend, polygonize, corpse, gore, splash, head, paintHead, kindHead, save } from './sculpt.mjs';

const exp = Math.exp, col = linear;
const BONES = ['Hips', 'Chest', 'Head', 'ArmL', 'ForeL', 'HandL', 'ArmR', 'ForeR', 'HandR', 'LegL', 'ShinL', 'LegR', 'ShinR'];
// The vertex alpha carries the roughness. One full unit marks a glowing part.
const FINISH = { Skin: 0.5, Cloth: 0.92, Leather: 0.46, Metal: 0.27, Hair: 0.6, Eye: 0.05, Glow: 1, Wet: 0.17, Rubber: 0.8, Tooth: 0.34, Nail: 0.4 };
const HEAD = 0.96, SEAT = [0, 163.4, 2.4];

// --- Living faces -------------------------------------------------------------
// Head space: +z is the face, +y is up and the origin sits between the ears.
let kind = 'Skin', tag = '', limb = '';
function visage(x, y, z, f) {
  const s = abs(x), fem = f.fem ? 1 : 0, age = f.age ?? 0.2, jaw = f.jaw ?? 1;
  kind = 'Skin'; tag = 'face';
  let d = egg(x, y - 3.6, z + 1.6, 7.3, 8.6, 9.2);
  d = smin(d, egg(x, y + 3 - 0.3 * fem, z - 2.5, 5.6 - 0.3 * fem, 7.9 - 1.3 * fem, 5.9), 3.2);
  d = smin(d, bone(s, y, z, [0.6, 2.5, 7.7], [4.7, 2.7, 5.6], 0.95 - 0.35 * fem, 0.75 - 0.2 * fem), 1.5);
  d = smin(d, egg(s - 4.2, y + 1.7, z - 5.3, 2.0, 1.3, 2.0), 2.4);
  const gonion = [4.5 * jaw - 0.9 * fem, -7.9 + 1.0 * fem, 1.6];
  d = smin(d, bone(s, y, z, [5.7 - 0.3 * fem, -3.4, -0.4], gonion, 1.4 - 0.2 * fem), 2.2);
  d = smin(d, bone(s, y, z, gonion, [1.3 - 0.4 * fem, -10 + 0.7 * fem, 6.2], 1.3 - 0.15 * fem), 2.0);
  // Fuller cheeks carry a woman's face down to a small chin.
  if (fem) d = smin(d, egg(s - 3.5, y + 3.6, z - 4.4, 2.3, 2.9, 2.7), 2.6);
  d = smin(d, egg(x, y + 9.7 - 0.7 * fem, z - 6.8, 2.0 * jaw - 0.6 * fem, 1.4 - 0.2 * fem, 1.5), 1.5);
  d = smax(d, -egg(s - 7.7 - 0.5 * fem, y - 2.6, z - 4.2, 1.3, 2.6, 2.6), 2);
  // Sockets, eyelids and the eyes themselves.
  d = smax(d, -egg(s - 3.05, y - 0.7, z - 9, 1.95, 1.15, 1.9), 1.0);
  const slit = f.squint ?? 0.62;
  const lid = smax(ball(s - 3.05, y - 0.55, z - 6.35, 1.5), -egg(s - 3.05, y - 0.5 - 0.1 * (s - 3), z - 7.9, 1.28, slit, 1.4), 0.12);
  d = smin(d, lid, 0.42);
  d += 0.09 * exp(-(((y - 1.45 + 0.16 * (s - 3) ** 2) * 6) ** 2)) * step(1.9, 1.2, abs(s - 3.05)) * step(5, 6.4, z);
  // Nose.
  const nw = f.nose ?? 1;
  d = smin(d, bone(x, y, z, [0, 2.0, 7.9], [0, -1.7, 9.7], 0.55 * nw, 0.74 * nw), 1.2);
  d = smin(d, egg(x, y + 2.1, z - 9.75, 0.98 * nw, 0.84, 0.92), 0.8);
  d = smin(d, egg(s - 1.22 * nw, y + 2.45, z - 8.8, 0.72 * nw, 0.7, 0.95), 0.45);
  d = smax(d, -egg(s - 0.62 * nw, y + 3.05, z - 9.2, 0.42 * nw, 0.42, 0.7), 0.22);
  // Lips meet along a soft, slightly curved line.
  const full = f.lips ?? 1, line = y + 5.55 - 0.055 * s * s + 0.12 * exp(-((s * 1.6) ** 2));
  d = smin(d, egg(x, y + 5.6, z - 6.9, 3.1, 2.1, 2.4), 1.8);
  d = smin(d, egg(s - 0.75 + 0.15 * fem, y + 5.05 - 0.05 * s, z - 8.75, 1.65 - 0.25 * fem, 0.46 * full, 0.8), 0.45);
  d = smin(d, egg(x, y + 6.12 - 0.05 * s * s, z - 8.65, 1.75 - 0.15 * fem, 0.6 * full, 0.86), 0.45);
  if (z > 6) d += 0.3 * exp(-((line * 6.2) ** 2)) * step(2.7, 2.1, s);
  d += 0.09 * exp(-((x * 2.6) ** 2)) * step(-3, -3.4, y) * step(-4.7, -4.3, y) * step(7, 8, z);
  // Ears with a folded rim.
  let ear = smax(egg(s - 7.35, y - 0.1, z + 0.7, 0.8, 2.9, 1.75), -egg(s - 8.0, y - 0.45, z + 0.45, 0.52, 1.95, 1.05), 0.3);
  ear = smin(ear, egg(s - 7.5, y + 0.2, z - 0.5, 0.5, 0.7, 0.45), 0.3);
  d = smin(d, ear, 0.6);
  // Neck, throat and the two long muscles.
  const nk = 1 - 0.14 * fem;
  d = smin(d, bone(x, y, z, [0, -5, -2.4], [0, -21, -4], 5.1 * nk, 5.6 * nk), 2.6);
  d = smin(d, bone(s, y, z, [5.4, -5, -2], [1.2, -20, 2], 0.9, 1.1), 1.6);
  if (!fem) d = smin(d, egg(x, y + 13.6, z - 2.1, 0.9, 1.4, 1), 1.2);
  // Age lines.
  d += age * (0.16 * exp(-(((s - 2.1 - (-2.5 - y) * 0.5) * 2.4) ** 2)) * step(-1.9, -3, y) * step(-7.2, -5.4, y) * step(4, 6, z) + 0.07 * sin(y * 4.6 + 0.6 * sin(x)) * step(4, 5.4, y) * step(8.6, 7, y) * step(4, 7, z) + 0.06 * sin((y - 0.4 * s) * 7) * step(4.6, 5.4, s) * step(2.6, 0, abs(y - 0.5)));
  d += 0.03 * fbm(x * 1.4, y * 1.4, z * 1.4, 3);
  const eye = ball(s - 3.05, y - 0.55, z - 6.42, 1.3);
  if (eye < d) { d = eye; kind = 'Eye'; tag = 'eye'; }
  return d;
}
function paintFace(x, y, z, f, base) {
  const s = abs(x);
  if (kind === 'Eye') {
    const a = z > 6.4 ? hypot(s - 3.02, y - 0.56) / 1.3 : 2;
    let c = blend(col(0xd8d2c6), col(0xb57a6a), step(0.55, 1, a) * 0.5);
    c = blend(c, blend(f.iris ?? col(0x4a3018), [0.01, 0.01, 0.01], step(0.3, 0.44, a) * 0.6), step(0.47, 0.42, a));
    return blend(c, [0.004, 0.004, 0.005], step(0.22, 0.17, a));
  }
  let c = base;
  const blush = exp(-(((s - 4.2) / 2.2) ** 2) - (((y + 2) / 2) ** 2)) + 0.8 * exp(-((x / 1.1) ** 2) - (((y + 2.2) / 1.1) ** 2)) + (s > 6.8 ? 0.5 : 0);
  c = blend(c, [base[0] * 1.06, base[1] * 0.62, base[2] * 0.55], blush * 0.32);
  c = blend(c, base.map((v) => v * 0.52), step(1.25, 0.6, hypot((s - 3.05) / 2.1, (y - 0.5) / 1.4)) * step(5, 6.4, z) * (0.35 + 0.4 * (f.tired ?? 0.2)));
  // Lash line, brows and lips.
  const open = hypot((s - 3.05) / 1.42, (y - 0.5 - 0.1 * (s - 3)) / ((f.squint ?? 0.62) + 0.15));
  if (z > 6.3) c = blend(c, [0.012, 0.009, 0.008], step(1.22, 1.02, open) * step(0.2, 0.5, y) * 0.9);
  const brow = abs(y - 2.55 - (f.fem ? 0.36 : 0.22) * (s - 1.2) + (f.fem ? 0.1 : 0.09) * (s - 1.2) ** 2) - (f.fem ? 0.24 : 0.42) * step(6, 1.4, s);
  if (z > 4) c = blend(c, f.hair ?? col(0x1c130d), step(0.14, -0.12, brow + 0.12 * noise(x * 6, y * 3, z)) * step(0.6, 1, s) * step(5.9, 5.2, s) * 0.9);
  const lip = hypot(x / (f.fem ? 2.05 : 2.35), (y + 5.62 - 0.05 * s * s) / (1.05 * (f.lips ?? 1)));
  if (z > 7) c = blend(c, f.lipstick ?? [base[0] * 0.72, base[1] * 0.4, base[2] * 0.4], step(1.06, 0.86, lip) * 0.85);
  if (f.stubble) c = blend(c, f.hair ?? col(0x1c130d), f.stubble * step(-3.4, -5.4, y + 0.35 * max(0, s - 3)) * step(-15, -11, y) * step(-1, 2, z + (y + 8) * -0.1) * (0.55 + 0.45 * noise(x * 7, y * 7, z * 7)) * (1 - step(1.1, 0.9, lip)));
  return c.map((v) => v * (1 + 0.05 * noise(x * 4, y * 4, z * 4) + 0.05 * noise(x * 1.1, y * 1.1, z * 1.1)));
}

// --- Hair ----------------------------------------------------------------------
// Strands start on the scalp, clear the ears and then hang. Every strand keeps
// a bounding box so distant ones cost nothing.
function locks({ n, seed = 1, len, r = 0.6, tip = 0.35, part: split = 0.95, back = 0, wave = 0.6, low = 0.15, fringe = 0, tail = 0 }) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const q = (k) => hash(i, k, seed), e = low + (1.5 - low) * (((i + 0.5) / n) ** 0.72);
    let a = i * 2.39996 + q(1) * 0.4;
    a = atan2(sin(a), cos(a));
    const front = abs(a) < 1.0;
    if (front && e < 0.72) continue;
    const root = [7.0 * cos(e) * sin(a), 3.8 + 8.3 * sin(e), -1.6 + 8.9 * cos(e) * cos(a)];
    if (root[2] > 5.4 && root[1] < 8.6) continue;
    const over = fringe && front && q(6) < fringe, g = over ? a : (a < 0 ? -1 : 1) * max(abs(a), split + 0.25 * q(2)), l = len * (0.75 + 0.4 * q(3));
    const pts = [root];
    if (tail) {
      pts.push([root[0] * 0.8, root[1] * 0.75 + 1.4, -9.6 + root[2] * 0.12], [(q(4) - 0.5) * 1.6, 4.2 + (q(5) - 0.5), -12]);
      pts.push([(q(4) - 0.5) * 4, 1 - l * 0.4, -14.5 - q(2) * 1.6], [(q(4) - 0.5) * 4.6, 3 - l, -12.5 - q(5) * 2]);
    } else {
      const R = 8.4 + q(4) * 1.5, side = [R * sin(g) * 0.94, 2.5 - q(5) * 2, -1.8 + R * 1.06 * cos(g)];
      pts.push([(root[0] + side[0]) * 0.56, max(root[1] * 0.92, (root[1] + side[1]) * 0.62), (root[2] + side[2]) * 0.56], side);
      const w = (k) => (hash(i, k, seed + 9) - 0.5) * wave * 2;
      pts.push([side[0] * 0.99 + w(1), side[1] - l * 0.5, side[2] * 0.98 + w(2) - back * 0.5], [side[0] * 0.95 + w(3), side[1] - l, side[2] * 0.95 + w(4) - back]);
    }
    const lo = [0, 1, 2].map((k) => min(...pts.map((p) => p[k])) - r), hi = [0, 1, 2].map((k) => max(...pts.map((p) => p[k])) + r);
    list.push({ pts, lo, hi, r: r * (0.8 + 0.4 * q(7)), id: q(8) });
  }
  return (x, y, z, d, k = 0.35, twist = 0) => {
    let best = d, id = -1;
    for (const l of list) {
      const far = hypot(max(l.lo[0] - x, 0, x - l.hi[0]), max(l.lo[1] - y, 0, y - l.hi[1]), max(l.lo[2] - z, 0, z - l.hi[2]));
      if (far > best + k) continue;
      let q = 1e3;
      const m = l.pts.length - 1;
      for (let i = 0; i < m; i++) q = min(q, bone(x, y, z, l.pts[i], l.pts[i + 1], l.r * mix(1, tip, i / m), l.r * mix(1, tip, (i + 1) / m)));
      if (twist) q += twist * sin(y * 5 + l.id * 40 + 2 * atan2(x - l.pts[2][0], z - l.pts[2][2]));
      if (q < best) id = l.id;
      best = k ? smin(best, q, k) : min(best, q);
    }
    return [best, id];
  };
}
// Close-cropped or tousled hair: the cranium pushed outwards above a hairline.
const crop = (t, rough, low = 4.9) => (x, y, z) => {
  const s = abs(x), line = y + (4.2 - z) * 0.5 - 0.2 * max(0, s - 4) - (z > 3 ? low - 0.25 * s : 1.5) + 0.35 * noise(x * 1.6, 3, z * 1.6);
  const shell = egg(x, y - 3.6, z + 1.6, 7.35 + t, 8.65 + t, 9.25 + t) + rough * (0.5 * noise(x * 0.9, y * 0.7, z * 0.9) + 0.35 * sin(atan2(x, z + 1.6) * 34 + y * 1.3 + 3 * noise(x * 0.5, y * 0.5, z * 0.5)));
  return smax(shell, -line, 0.8);
};

// --- Figure --------------------------------------------------------------------
function chainsOf(curl, claws) {
  return [0, 1, 2, 3].map((i) => {
    const pts = [[-2.55 + i * 1.72, 9.1 - [0.5, 0, 0.35, 1.3][i], -0.1]];
    let a = 0;
    [[3.6, 2.4, 2], [4, 2.7, 2.1], [3.7, 2.5, 2.1], [2.9, 1.9, 1.8]][i].forEach((l, k) => {
      a += (curl * [0.5, 1, 0.7][k] * (0.85 + 0.12 * i) * PI) / 180;
      const q = pts.at(-1);
      pts.push([q[0] + (i - 1.5) * 0.08 * l, q[1] + l * cos(a), q[2] - l * sin(a)]);
    });
    const [u, v] = pts.slice(-2), l = hypot(v[0] - u[0], v[1] - u[1], v[2] - u[2]);
    return { pts, r: [0.82, 0.86, 0.82, 0.72][i], nail: v.map((q, k) => q + ((q - u[k]) / l) * claws) };
  });
}
function figure(o) {
  const { w = 1, belly = 0, bust = 0, arm: aw = 1, leg: lw = 1, neck = 1 } = o.build || {}, dead = !!o.dead, claws = o.claws || 0;
  const turn = ((o.turn ?? (dead ? 14 : 72)) * PI) / 180, tc = cos(turn), ts = -sin(turn), fingers = chainsOf(o.curl ?? (dead ? 24 : 17), claws);
  const top = o.top || {}, inner = o.inner, legs = o.legs || {}, shoe = o.shoe || {};
  const f = o.face || {}, hair = o.hair, base = o.skin;
  // Women carry a slightly larger head on a shorter neck.
  const FACE = f.fem ? 1 : HEAD, AT = f.fem ? [0, 161.6, 2.2] : SEAT;
  let mode = 'all', fat = 0;
  const torso = (x, y, z) => {
    const s = abs(x);
    if (y < 72) return 6 + 0.5 * (72 - y);
    let d = egg(x, y - 95, z + 0.4, 15 * w, 11.5, 10.4 * w);
    d = smin(d, egg(x, y - 108, z - 0.4 - belly * 0.5, 12.2 * w + belly * 0.7, 14 + belly * 0.3, 8.6 * w + belly), 6);
    d = smin(d, egg(x, y - 125, z, 14.9 * w, 19, 10.2 * w), 7);
    d = smin(d, egg(s - 7.6, y - 131.5, z - 5.2 * w, 7.6 * w, 6.2, 4.7 * w), 3);
    if (bust) d = smin(d, egg(s - 6.7, y - 126.5, z - 7.2, 5, 5.4, 3.6 + bust), 2.6);
    d = smin(d, bone(s, y, z, [4, 144.5, -2], [16.6, 138.8, -1], 4.4, 4.9 * w), 5);
    d = smin(d, egg(s - 7.6, y - 89, z + 5.2, 7.4, 8, 6.4 + (bust ? 0.8 : 0)), 4);
    d = smin(d, bone(x, y, z, [0, 140, -2.6], [0, 153, -0.6], 5.8 * neck, 5 * neck), 4);
    return d;
  };
  const arm = (s, y, z) => {
    let d = bone(s, y, z, [18.9, 137, -0.7], [21.5, 107, -0.6], 4.7 * aw, 3.6 * aw);
    d = smin(d, egg(s - 19, y - 134, z + 0.5, 5 * aw, 7, 5.4 * aw), 3);
    d = smin(d, egg(s - 20.6, y - 121, z - 1.3, 4.2 * aw, 8, 4.4 * aw), 2.5);
    d = smin(d, bone(s, y, z, [21.5, 107, -0.6], [21.9, 81, 0.6], 3.9 * aw, 2.35), 1.8);
    return smin(d, egg(s - 22, y - 99.5, z + 0.1, 4.3 * aw, 8.8, 4.2 * aw), 2.4);
  };
  const hand = (s, y, z) => {
    const p = s - 21.9, q = z - 0.6, u = p * tc + q * ts, k = -p * ts + q * tc, v = 80.8 - y;
    kind = 'Skin';
    let d = smin(egg(u - 0.1, v - 5.1, k, 3.75, 5.4, 1.5), bone(u, v, k, [0, -4, 0], [0, 2.4, 0], 2.35, 2.2), 1.6);
    d = smin(d, bone(u, v, k, [-2, 2.6, -0.3], [-4.2, 5.4, -0.9], 1.35, 1.05), 1.2);
    d = smin(d, bone(u, v, k, [-4.2, 5.4, -0.9], [-5, 8.4, -1.7], 0.98, 0.72), 0.5);
    let nail = 1e3;
    for (const c of fingers) {
      let g = 1e3;
      for (let i = 0; i < 3; i++) g = smin(g, bone(u, v, k, c.pts[i], c.pts[i + 1], c.r * (1 - i * 0.08), c.r * (0.92 - i * 0.09)), 0.25);
      d = smin(d, g, 0.55);
      if (claws) nail = min(nail, bone(u, v, k, c.pts[3], c.nail, 0.55, 0.12));
      d -= 0.1 * exp(-(hypot(u - c.pts[0][0], v - c.pts[0][1], k - 0.9) ** 2));
    }
    if (claws) nail = min(nail, bone(u, v, k, [-5, 8.4, -1.7], [-5.5, 8.4 + claws, -2.6], 0.6, 0.12));
    if (o.gloves) { d -= 0.28; kind = 'Leather'; tag = 'glove'; }
    if (nail < d) { d = nail; kind = 'Nail'; }
    return d;
  };
  const leg = (s, y, z) => {
    let d = bone(s, y, z, [9.2, 92, -0.6], [10.4, 49, 0.8], 8.2 * lw, 5.2 * lw);
    d = smin(d, bone(s, y, z, [10.4, 49, 0.5], [10.7, 8, -1.8], 4.9 * lw, 3.2), 2);
    d = smin(d, egg(s - 10.8, y - 35, z + 3, 4.6 * lw, 11, 4.4 * lw), 2.6);
    return smin(d, egg(s - 10.4, y - 49.5, z - 3.4, 3.8, 4.6, 3), 2);
  };
  const foot = (s, y, z) => {
    let d = smin(egg(s - 10.7, y - 4, z + 4.6, 3.5, 4.2, 4), bone(s, y, z, [10.7, 6.2, -1], [11.7, 2.7, 10.6], 3.4, 2.7), 2.4);
    if (shoe.bare) for (let k = 0; k < 5; k++) d = smin(d, bone(s, y, z, [9.2 + k * 1.15, 2, 11.6 - k * 0.55], [9 + k * 1.35, 1.35, 15.2 - k * 1.1], 1.2 - k * 0.1, 0.85 - k * 0.07), 0.5);
    return smax(d, 0.15 - y, 0.6);
  };
  // Cloth gathers in sharp valleys between soft swells.
  const crease = (x, y, z, m) => { const a = noise(x * 0.15 + y * 0.06, y * 0.17 - x * 0.05, z * 0.15), b = noise(x * 0.3 - y * 0.1, y * 0.27, z * 0.3 + 5); return m * (0.62 * (1 - abs(a)) ** 5 + 0.34 * (1 - abs(b)) ** 6 + 0.5 * fbm(x * 0.12, y * 0.1, z * 0.12, 3) - 0.18); };
  const tearing = (x, y, z, g) => (g.torn ? g.torn * step(g.holes ?? 0.14, (g.holes ?? 0.14) + 0.2, fbm(x * 0.11 + (g.salt || 0), y * 0.085, z * 0.11, 4)) * 4 : 0);
  // One garment is the body pushed outwards, cut by hem, cuffs and neckline.
  const garment = (x, y, z, g, tt, aa, core) => {
    const s = abs(x), hem = g.hem + (g.ragged || 0) * 2.4 * noise(x * 0.45, z * 0.45, 3), cuff = g.sleeve + (g.ragged || 0) * 2 * noise(z * 0.6, s * 0.6, 7);
    const fold = crease(x, y, z, 1), t = g.t ?? 0.7;
    let a = tt - t + fold * (0.35 + 0.9 * exp(-(((y - 101) / 9) ** 2)));
    if (g.loose) a = smin(a, bone(x, y * 0.98, z * 1.28, [0, 132, -0.5], [0, g.hem - 6, 0.5], 14.4 * w, 14.6 * w + g.loose) * 0.85 + fold * 0.8, 4);
    if (g.pleat) a -= g.pleat * step(104, 74, y) * (0.5 + 0.5 * sin(atan2(x, z) * 13 + 1.5 * noise(y * 0.05, x * 0.05, 2)));
    a = max(a, hem - y);
    // The neckline drops at the front.
    const throat = y - (g.neck ?? 147) + (z > 0 ? 0.16 * z + (g.vee || 0) * max(0, 7 - s) * step(0, 4, z) : 0) - 0.12 * s;
    a = smax(a, throat, 0.5);
    let b = max(aa - t * 0.92 + fold * (0.3 + 0.75 * exp(-(((y - 107) / 8) ** 2))) * (g.slim || 1) - (g.wide || 0) * step(104, g.sleeve, y), cuff - y);
    if (g.bare) b = max(b, s - g.bare);
    let d = y > 124 ? smin(a, b, mix(0.4, 4, step(124, 134, y))) : min(a, b);
    limb = b < a ? 'arm' : 'body';
    if (g.open) d = smax(d, -max(s - g.open * (0.55 + 0.45 * step(146, 92, y)) - 0.05 * abs(y - 120), -z), 0.35);
    d += tearing(x, y, z, g);
    if (g.torn) d = max(d, core - 1e3);
    return d;
  };
  const field = (X, y, Z) => {
    const x = -X, z = -Z, s = abs(x);
    let d = 1e3, k = 'Skin', t = 'skin', l = 'body';
    const put = (q, kk, tt, ll = 'body') => { if (q < d) { d = q; k = kk; t = tt; l = ll; } };
    if (mode === 'hand') {
      d = min(hand(s, y, z), 1e3);
      const kk = kind;
      d = smin(d, max(arm(s, y, z), y - 90), 0.6);
      k = kk; t = kk === 'Leather' ? 'glove' : 'hand'; l = 'arm';
      if (o.extra) o.extra(x, y, z, put, d, 'arm');
      kind = k; tag = t; limb = l;
      return d;
    }
    const high = y > 76 || (top.hem || 99) < 76, low = y < 108;
    let tt = 1e3, aa = 1e3, core = 1e3;
    if (high) {
      tt = torso(x, y, z);
      aa = arm(s, y, z);
      if (o.flesh) tt += o.flesh(x, y, z);
      if (o.sinew) aa += o.sinew(s, y, z);
      core = y > 124 ? smin(tt, aa, mix(0.4, 4.2, step(124, 134, y))) : min(tt, aa);
      if (dead) core += 0.16 * fbm(x * 0.6, y * 0.6, z * 0.6, 3);
      if (y > 80 || (mode !== 'body' && y > 76)) put(aa, 'Skin', 'arm', 'arm');
      if (y > 76)
      put(tt, 'Skin', 'skin');
      // The wrist stub belongs to the arm, or it is skinned to the hips.
      if (y > 80 || (mode !== 'body' && y > 76)) { if (core < d) { d = core; if (s > 16 && y < 124 && aa < tt) l = 'arm'; } }
      else if (y > 76) d = min(d, tt);
      if (inner) put(garment(x, y, z, inner, tt, aa, core), 'Cloth', 'inner', limb);
      if (top.hem) put(garment(x, y, z, top, tt, aa, core), top.kind || 'Cloth', 'top', limb);
      // Part the hanging arms from the ribs.
      if (y < 126 && y > 76) d = max(d, 0.42 * step(126, 120, y) - abs(tt - aa) * 0.5);
    }
    if (y < 84 && mode !== 'body') { const q = hand(s, y, z), kk = kind; put(q - fat, kk, kk === 'Leather' ? 'glove' : 'hand', 'arm'); }
    if (low) {
      const g = leg(s, y, z), hip = y > 78 ? tt : 1e3, flesh = smin(g, hip, 5);
      if (y < 98) put(g, 'Skin', 'leg');
      if (legs.waist) {
        const fold = crease(x, y, z, 1), cuff = legs.cuff + (legs.ragged || 0) * 3 * noise(x * 0.4, z * 0.4, 5);
        let q = flesh - (legs.t ?? 0.8) - (legs.wide || 0) * step(60, 20, y) + fold * (0.35 + 0.8 * exp(-(((y - 49) / 9) ** 2)) + 0.9 * step(24, 12, y));
        q = max(q, y - legs.waist, cuff - y);
        if (y < 82) q = max(q, 0.35 * step(82, 76, y) - s);
        q += tearing(x, y, z, legs);
        // Side seams and cargo pockets.
        q += 0.18 * exp(-(((z + 0.6) * 1.6) ** 2)) * step(12, 14, s);
        if (legs.cargo) q = min(q, slab(s - 18.2 * lw, y - 63, z - 0.5, 1.7, 7.4, 5, 0.8), slab(s - 18.7 * lw, y - 69, z - 0.5, 1.8, 2, 5.4, 0.6));
        put(q, legs.kind || 'Cloth', 'legs');
      }
      if (legs.belt) {
        const band = max(abs(flesh - 1.05) - 0.55, abs(y - legs.waist + 1.6) - 1.7);
        put(band, 'Leather', 'belt');
        put(slab(x, y - legs.waist + 1.6, z - 11.6 * w - belly * 1.05, 2.3, 1.7, 0.9, 0.4), 'Metal', 'buckle');
      }
      if (y < 26) {
        const g = foot(s, y, z);
        if (shoe.bare) put(g, 'Skin', 'foot');
        else {
          const h = shoe.high ?? 9, up = max(smin(g, max(leg(s, y, z), y - 24), 2.5) - 0.85 + 0.12 * fbm(x * 0.4, y * 0.4, z * 0.4), y - h, 0.1 - y);
          put(up, shoe.kind || 'Leather', 'shoe');
          put(max(egg(s - 11.1, y - 1.2, z - 3.2, 5.4, 14, 13.8) , y - (shoe.sole ?? 2.1), 0.05 - y), 'Rubber', 'sole');
          for (let i = 0; i < 4; i++) if (z > 1) put(bone(s, y, z, [9.2, 8.6 - i * 1.15, 2.6 + i * 1.9], [12.4, 8.6 - i * 1.15, 2.7 + i * 1.9], 0.34), 'Cloth', 'lace');
        }
      }
    }
    if (o.extra) o.extra(x, y, z, put, d, 'body', { tt, aa });
    // Head.
    if (y > 136) {
      const a = (x - AT[0]) / FACE, b = (y - AT[1]) / FACE, c = (z - AT[2]) / FACE;
      let q, kk, tg;
      if (dead) { const m = o.warp ? o.warp(a, b, c) : [a, b, c]; q = o.skull ? o.skull(...m) : head(...m); if (!o.skull) { kind = kindHead(m); tag = 'head'; } if (kind === 'Eye') kind = 'Glow'; }
      else q = visage(a, b, c, f);
      kk = kind; tg = tag;
      q *= FACE;
      if (!dead) q += 2.4 * step(-12.5, -19, b);
      if (b < -19) q = max(q, -19 - b);
      const seam = q;
      if (q < d) put(q, kk, tg, 'head');
      if (y < 152 && seam < 2 && kk === 'Skin') d = min(d, smin(max(tt, -1), seam, 2.4));
      if (hair) {
        const before = d, m = hair(a, b, c, d / FACE);
        if (m[0] * FACE < before - 1e-4) { d = m[0] * FACE; k = m[2] || 'Hair'; t = m[1]; l = 'head'; }
      }
    }
    kind = k; tag = t; limb = l;
    // The coarse neck tucks under the finer head sculpt.
    return d - fat + (mode === 'body' ? 0.3 * step(145.5, 147.5, y) : 0);
  };
  const colour = (p, n) => {
    field(...p);
    const x = -p[0], y = p[1], z = -p[2], K = kind, G = tag, a = (x - AT[0]) / FACE, b = (y - AT[1]) / FACE, c = (z - AT[2]) / FACE;
    const own = o.paint?.(K, G, x, y, z, n);
    let q;
    if (own) q = own;
    else if (G === 'face' || G === 'eye') q = paintFace(a, b, c, f, base);
    else if (G === 'head') q = o.tone(paintHead(o.warp ? o.warp(a, b, c) : [a, b, c]), x, y, z, K);
    else if (K === 'Nail') q = col(0x2c2318);
    else if (K === 'Skin') {
      q = dead ? o.tone(corpse([x, y, z]), x, y, z, K) : base.map((v) => v * (1 + 0.07 * noise(x * 0.7, y * 0.7, z * 0.7) + 0.05 * noise(x * 4, y * 4, z * 4)));
      if (!dead && G === 'hand') q = blend(q, [base[0], base[1] * 0.72, base[2] * 0.68], step(74, 68, y) * 0.35);
    } else q = cloth(o.colors?.[G] || [0x2a2c30, 0x1b1c20], x, y, z);
    if (dead && !/Glow|Eye|Tooth/.test(K)) {
      const bib = 0.42 * step(11, 2, s0(x)) * step(-1, 5, z) * step(100, 140, y), hands = 0.5 * step(86, 74, y) * step(16, 19, s0(x)), wet = step(0.06, 0.34, splash(x, y, z, 0.17) + (bib + hands) * (o.bloody ?? 1) - 0.1);
      q = blend(q, blend(gore[0], gore[1], 0.5 + noise(x * 0.8, y * 0.8, z * 0.8)), wet * 0.86 * (limb === 'head' && K !== 'Hair' ? 0.18 : 1));
      if (K !== 'Skin') q = blend(q, col(0x2b2219), step(0.08, 0.4, fbm(x * 0.16, y * 0.12 + 9, z * 0.16)) * 0.65 + step(26, 4, y) * 0.5);
    }
    return q;
  };
  const s0 = abs;
  const cloth = ([c0, c1, pattern], x, y, z) => {
    let q = blend(col(c0), col(c1), 0.5 + 1.3 * fbm(x * 0.12, y * 0.12, z * 0.12));
    if (pattern === 'plaid') { const u = atan2(x, z) * 13, a = step(0.55, 0.75, abs(sin(u * 0.33 + 0.4))), b = step(0.55, 0.75, abs(sin(y * 0.36))); q = q.map((v, i) => v * (1 - 0.42 * a) * (1 - 0.42 * b) + (a * b * 0.02)); q = blend(q, [0.32, 0.3, 0.26], step(0.985, 0.999, abs(sin(y * 0.18 + 0.3))) * 0.5); }
    if (pattern === 'stripe') q = blend(q, col(0x47566f), step(0.86, 0.96, abs(sin(atan2(x, z) * 17))) * 0.6);
    if (pattern === 'denim') q = blend(q, q.map((v) => v * 2 + 0.03), step(0.1, 0.5, fbm(x * 0.09, y * 0.06, z * 0.09) + 0.3 * exp(-(((y - 52) / 9) ** 2)) * step(0, 4, z)) * 0.6);
    if (pattern === 'flower') q = blend(q, col(0xb9a88a), step(0.42, 0.6, noise(x * 0.45, y * 0.45, z * 0.45)) * 0.7);
    return q.map((v) => v * (1 + 0.1 * noise(x * 3.2, y * 3.2, z * 3.2)));
  };
  // Skin weights follow the limb each surface point belongs to.
  const weights = ([X, y, Z]) => {
    const x = -X, s = abs(x), side = x > 0 ? 'L' : 'R', out = {}, add = (b, v) => { if (v > 0.002) out[b] = (out[b] || 0) + v; };
    let left = 1;
    if (limb === 'head') {
      const h = kind === 'Hair' || kind === 'Glow' ? 1 : step(145.5, 152.5, y + 0.2 * -Z);
      add('Head', h); add('Chest', 1 - h);
      return out;
    }
    // Beside the hips, whichever limb is physically nearer owns the point.
    if (y > 76 && y < 114) limb = arm(s, max(y, 81), Z * -1) < min(torso(x, y, -Z), leg(s, y, -Z)) ? 'arm' : 'body';
    let reach = limb === 'arm' ? step(13, 20, s + max(0, 130 - y) * 0.8) : step(14.5, 21.5, s) * step(124, 134, y);
    if (o.cape && limb !== 'arm') reach *= 0.3;
    if (reach) {
      const fore = step(112, 102, y), palm = step(84, 77.5, y);
      add('Arm' + side, reach * (1 - fore)); add('Fore' + side, reach * fore * (1 - palm)); add('Hand' + side, reach * fore * palm);
      left -= reach;
    }
    const nod = step(148, 154, y) * step(9, 6, s) * left;
    add('Head', nod); left -= nod;
    const chest = step(98, 116, y), thigh = step(97, 83, y), shin = step(54, 44, y) * (tag === 'top' ? 0.35 : 1);
    add('Chest', left * chest);
    add('Hips', left * (1 - chest) * (1 - thigh));
    const spread = tag === 'top' ? 10 : 3.5, l = step(-spread, spread, x) * step(70, 84, y) + (tag === 'top' ? step(-spread, spread, x) : x > 0 ? 1 : 0) * (1 - step(70, 84, y));
    for (const [k, v] of [['L', l], ['R', 1 - l]]) { add('Leg' + k, left * (1 - chest) * thigh * (1 - shin) * v); add('Shin' + k, left * (1 - chest) * thigh * shin * v); }
    return out;
  };
  const mesh = (part, lo, hi, h, out, thicken = 0) => {
    mode = part; fat = thicken;
    const { P, index } = polygonize(field, lo, hi, h), from = out.P.length / 3, e = h * 0.6;
    for (let i = 0; i < P.length; i += 3) {
      const p = [P[i], P[i + 1], P[i + 2]], [x, y, z] = p;
      const n = [field(x + e, y, z) - field(x - e, y, z), field(x, y + e, z) - field(x, y - e, z), field(x, y, z + e) - field(x, y, z - e)], m = hypot(...n) || 1;
      for (let k = 0; k < 3; k++) n[k] /= m;
      let ao = 1;
      for (const [d, g] of [[0.35, 0.7], [1, 0.36], [2.4, 0.16]]) ao -= clamp(d - field(x + n[0] * d, y + n[1] * d, z + n[2] * d), 0, d) * g * (y > 150 && !dead ? 0.5 : 0.8);
      const c = colour(p, n), shade = kind === 'Glow' ? 1 : mix(0.2, 1, clamp(ao)), bones = Object.entries(weights(p)).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = bones.reduce((a, b) => a + b[1], 0) || 1;
      out.P.push(x / 100, y / 100, z / 100);
      out.N.push(...n);
      out.C.push(...c.map((v) => clamp(v * shade)), FINISH[kind] ?? 0.8);
      for (let k = 0; k < 4; k++) { out.J.push(bones[k] ? BONES.indexOf(bones[k][0]) : 0); out.W.push(bones[k] ? bones[k][1] / sum : 0); }
    }
    // Where a sleeve touches the hip the surface fuses. Cut those bridges, or
    // they stretch into webs as soon as the arm swings.
    const held = (i) => { let v = 0; for (let k = 0; k < 4; k++) if (/Arm|Fore|Hand/.test(BONES[out.J[(from + i) * 4 + k]])) v += out.W[(from + i) * 4 + k]; return v; };
    for (let i = 0; i < index.length; i += 3) {
      const tri = [index[i], index[i + 1], index[i + 2]];
      if (max(...tri.map((k) => P[k * 3 + 1])) < 118) { const v = tri.map(held); if (max(...v) - min(...v) > 0.5) continue; }
      for (const k of tri) out.index.push(from + k);
    }
    return out;
  };
  const fresh = () => ({ P: [], N: [], C: [], J: [], W: [], index: [] }), R = 34 + belly, B = 24 + belly;
  const full = fresh(), q = o.fine ?? 1;
  mesh('body', [-R, -1.4, -B], [R, 148.5, B], 0.84 * q, full);
  mesh('all', [-20, 147, -24], [20, 188, 26], 0.36 * q, full);
  for (const side of [-1, 1]) mesh('hand', side < 0 ? [-31, 48, -12] : [13, 48, -12], side < 0 ? [-13, 83.5, 12] : [31, 83.5, 12], 0.4 * q, full);
  const mid = mesh('all', [-R, -2.4, -B], [R, 188, B], 1.6, fresh(), 0.1), far = mesh('all', [-R, -4, -B], [R, 190, B], 3.1, fresh(), 0.45);
  return { file: o.name, dir: 'assets/actors', nodes: { Full: [['Body', full]], Mid: [['Body', mid]], Far: [['Body', far]] } };
}

// --- Wardrobe --------------------------------------------------------------------
const plain = (c) => c;
const jeans = { waist: 101, cuff: 5.5, belt: true, wide: 0.7 }, sneaker = { high: 9.5, kind: 'Cloth', sole: 2.6 }, boot = { high: 21, sole: 2.8 };
const wounds = (list) => (x, y, z) => {
  let q = 0;
  for (const [a, b, c, r] of list) q += 1.5 * step(1, 0.35, hypot(x - a, y - b, z - c) / (r * (1 + 0.35 * noise(x * 0.7, y * 0.7, z * 0.7))));
  return q;
};
const goreTone = (list, tint = plain) => (c, x, y, z, K) => {
  let q = tint(c, x, y, z, K);
  for (const [a, b, d, r] of list) q = blend(q, blend(gore[0], gore[2], 0.5 + noise(x, y, z)), step(1.25, 0.7, hypot(x - a, y - b, z - d) / r));
  return q;
};
// Buttons and a tie follow the shirt front, whatever is worn over it.
const front = (tt, t) => abs(tt - t);
const jobs = {
  slow() {
    const cuts = [[-9, 118, 9, 5], [21, 97, 2, 4], [8, 100, 10, 4]], thin = crop(0.25, 0.4);
    return {
      name: 'slow', dead: true, build: { w: 1.04, belly: 1.6 }, flesh: wounds(cuts), tone: goreTone(cuts),
      top: { hem: 92, sleeve: 84, t: 0.75, loose: 1.6, ragged: 1, torn: 0.8, neck: 148 }, legs: { waist: 101, cuff: 6, belt: true, wide: 1, ragged: 0.4 }, shoe: { high: 8 },
      colors: { top: [0xa8a698, 0x6d6a5e, 'stripe'], legs: [0x2b2d33, 0x1a1b20], belt: [0x20150e, 0x120c08], buckle: [0x9a8a5a, 0x5e5236], shoe: [0x17120f, 0x0b0908], sole: [0x0c0b0b, 0x070606], lace: [0x100e0d, 0x0a0908], tie: [0x5a1a1e, 0x2c0c10], button: [0xc9c4b2, 0x8a8674] },
      hair: (x, y, z, d) => { const q = max(thin(x, y, z), y - 9.4 + 0.6 * noise(x, y, z)); return q < d && !(y > 6 && z > -2) ? [q, 'hair'] : [d]; },
      paint: (K, G) => (G === 'hair' ? col(0x3a332b) : null),
      extra(x, y, z, put, d, part, c) {
        if (part !== 'body' || z < 0 || y < 88 || y > 150) return;
        put(max(c.tt - 2 - 0.4 * sin(y * 0.3),  abs(x - 1.2 - 1.4 * sin(y * 0.09)) - mix(3.6, 1.9, clamp((y - 100) / 38)), y - 141, 98 - y + abs(x - 1)), 'Cloth', 'tie');
        put(egg(x - 1.4, y - 142.4, z - 8.2, 1.9, 2.1, 1.4), 'Cloth', 'tie');
      },
    };
  },
  medium() {
    const cuts = [[10, 126, 8, 5], [-20, 122, 3, 4]], mop = crop(1.1, 1.3);
    return {
      name: 'medium', dead: true, build: { w: 1.0, arm: 1.05 }, flesh: wounds(cuts), warp: (x, y, z) => [-x * 0.98, y, z], tone: goreTone(cuts, (c) => c.map((v, i) => v * [1.02, 0.9, 0.82][i])),
      inner: { hem: 95, sleeve: 120, t: 0.5, ragged: 0.8, torn: 0.6, salt: 4, neck: 146 }, top: { hem: 88, sleeve: 90, t: 1.25, open: 5.4, loose: 1, ragged: 1.2, torn: 0.7, salt: 11, neck: 149 }, legs: { ...jeans, torn: 0.8, salt: 2, ragged: 0.6 }, shoe: sneaker,
      colors: { inner: [0x8d8a80, 0x57544c], top: [0x7d2a22, 0x3f1512, 'plaid'], legs: [0x2c3d57, 0x182336, 'denim'], belt: [0x3a2516, 0x1b110a], buckle: [0x8d8678, 0x4a463c], shoe: [0x5e5a52, 0x33302c], sole: [0xa9a393, 0x6a6558], lace: [0xb5b0a2, 0x77726a] },
      hair: (x, y, z, d) => { const q = mop(x, y, z); return q < d ? [q, 'hair'] : [d]; },
      paint: (K, G, x, y, z) => (G === 'hair' ? blend(col(0x3b2616), col(0x150d08), 0.5 + noise(x * 1.4, y * 0.5, z * 1.4)) : null),
    };
  },
  fast() {
    const cuts = [[-6, 112, 9, 4.5], [20, 128, 4, 4], [-22, 98, 1, 3.4], [9, 70, 6, 4]], strips = locks({ n: 46, seed: 5, len: 5, r: 0.5, low: 0.7, wave: 0.7 });
    return {
      name: 'fast', dead: true, build: { w: 0.86, arm: 0.84, leg: 0.88, neck: 0.9 }, claws: 1.1, curl: 34, flesh: (x, y, z) => wounds(cuts)(x, y, z) + 0.5 * sin(y * 1.0 + abs(x) * 0.25) * step(110, 118, y) * step(136, 130, y) * step(3, 6, z) * 0.5,
      sinew: (s, y, z) => 0.35 * sin(atan2(s - 21.5, z) * 5 + y * 0.12) * step(134, 126, y), warp: (x, y, z) => [x * 1.09, y * 0.98 - 0.12, z], tone: goreTone(cuts, (c) => blend(c, col(0xb0977f), 0.25)),
      top: { hem: 93, sleeve: 134, bare: 15.5, t: 0.5, ragged: 1.4, torn: 1, salt: 6, neck: 143, vee: 0.3 }, legs: { waist: 100, cuff: 40, t: 0.9, wide: 0, ragged: 1.6, torn: 0.5, salt: 8 }, shoe: { ...sneaker, high: 8.5 },
      colors: { top: [0xb2552a, 0x6e2c14], legs: [0x23252c, 0x131419], shoe: [0xb4b4b0, 0x6b6a66], sole: [0xc34a20, 0x742a12], lace: [0xd8d4c8, 0x8d897e] },
      hair: (x, y, z, d) => strips(x, y, z, d, 0.3), paint: (K, G) => (typeof G === 'number' ? blend(col(0x2b1c12), col(0x0e0906), G) : null),
      extra(x, y, z, put, d, part, c) { if (part === 'body' && y > 96 && y < 142 && z > 0) put(max(c.tt - 1.3, abs(y - 124) - 6.4, abs(abs(x) - 3) - 1.1), 'Cloth', 'number'); },
    };
  },
  police() {
    const cuts = [[-20, 100, 2, 3.6]], cropped = crop(0.35, 0.3);
    return {
      name: 'police', dead: true, build: { w: 1.1, arm: 1.14, leg: 1.06, belly: 1 }, tone: goreTone(cuts, (c) => blend(c, col(0x8b93a0), 0.22)), bloody: 0.7,
      top: { hem: 97, sleeve: 116, t: 0.7, neck: 148.5, ragged: 0.2 }, legs: { waist: 101, cuff: 7, belt: true, wide: 1, cargo: true }, shoe: boot,
      colors: { top: [0x1a2338, 0x0e1424], legs: [0x161a26, 0x0c0e16], belt: [0x0f0f10, 0x070708], buckle: [0xb9b2a0, 0x6a655a], shoe: [0x0d0d0e, 0x060606], sole: [0x0a0a0a, 0x050505], lace: [0x0b0b0b, 0x060606], vest: [0x14161b, 0x0a0b0e], pouch: [0x1d2026, 0x101216], strap: [0x202329, 0x121418], cap: [0x121a2c, 0x0a0f1b], badge: [0xd8b45c, 0x8d6c26], radio: [0x101113, 0x08090a], patch: [0xa88c3c, 0x26304c] },
      hair: (x, y, z, d) => {
        // Peaked service cap.
        const q = cropped(x, y, z); let best = d, g = 'hair', kk = 'Hair';
        if (q < best) best = q;
        const crown = smax(egg(x, y - 9.4 - 0.14 * z, z + 0.8, 11.6, 3.4, 12), 7.2 + 0.1 * z - y, 0.6), band = max(abs(hypot(x / 8.1, (z + 1.2) / 9.9) * 9 - 9) - 0.5, abs(y - 7 - 0.12 * z) - 1.7), peak = max(egg(x, y - 5.9 - 0.26 * (z - 8) * -1, z - 8.2, 7.4, 3, 6), -egg(x, y - 5.1 + 0.26 * (z - 8), z - 7.6, 8, 3.1, 6.4), 7 - z);
        for (const [v, m, n] of [[crown, 'cap', 'Cloth'], [band, 'band', 'Leather'], [peak, 'band', 'Leather'], [egg(x, y - 9.6, z - 10.6, 1.7, 2.1, 0.7), 'badge', 'Metal']]) if (v < best) { best = v; g = m; kk = n; }
        return best < d ? [best, g, kk] : [d];
      },
      paint: (K, G) => (G === 'hair' ? col(0x1a130e) : G === 'band' ? col(0x08080a) : null),
      extra(x, y, z, put, d, part, c) {
        if (part !== 'body') return;
        const s = abs(x);
        if (y > 92 && y < 150) {
          // Plate carrier: two slabs over the torso joined by side straps.
          const shell = c.tt - 2.6 + 0.12 * noise(x * 0.5, y * 0.5, z * 0.5), arms = smax(s - 14.2 + 0.09 * abs(y - 118) * step(118, 140, y) * 3.2, -40, 0.1);
          let v = smax(max(abs(c.tt - 1.7) - 1.25, 101.5 - y, y - 139 + 0.3 * s, arms), -(hypot(s, y - 146) - 8), 0.7);
          v = min(v, max(abs(c.tt - 1.9) - 0.7, abs(y - 107) - 3.4), max(abs(c.tt - 1.6) - 0.8, abs(s - 10.6) - 2.3, 134 - y));
          v += 0.12 * step(0.86, 0.97, abs(sin(y * 0.78))) * step(105, 107, y) * step(127, 125, y);
          put(v, 'Cloth', 'vest');
          for (const px of [-7.6, 0, 7.6]) if (z > 0) { put(max(abs(c.tt - 3.7) - 1.5, slab(x - px, y - 110.5, 0, 3.1, 5.2, 9, 0.7)), 'Cloth', 'pouch'); put(max(abs(c.tt - 5.1) - 0.5, slab(x - px, y - 113.6, 0, 3.3, 2, 9, 0.5)), 'Cloth', 'strap'); }
          put(slab(x + 11, y - 136, z - 9.4, 2, 4, 1.5, 0.5), 'Rubber', 'radio');
          put(bone(x, y, z, [-12, 140, 9.4], [-12.2, 150, 8.2], 0.35), 'Rubber', 'radio');
          if (z > 0) put(max(abs(c.tt - 3.1) - 0.5, hypot((x - 8) * 1, (y - 131) * 0.82) - 2.6 - 0.35 * cos(atan2(x - 8, y - 131) * 6)), 'Metal', 'badge');
          put(shell + 1e3, 'Cloth', 'vest');
        }
        if (y > 88 && y < 104) {
          for (const a of [-2.35, -1.6, 1.15, 1.75, 2.5]) put(slab(x - 16.6 * sin(a), y - 97.2, z - 11.8 * cos(a), 2.4, 3.6, 2.2, 0.7), 'Leather', 'pouch');
          put(bone(x, y, z, [-17.6, 101, 0.5], [-18.6, 88, 1.5], 2.7, 2.1), 'Leather', 'pouch');
        }
        if (y > 122 && y < 131) put(max(abs(c.aa - 1.1) - 0.2, hypot(y - 126.6, z) - 3.1, 19 - s), 'Cloth', 'patch');
      },
    };
  },
  green() {
    const boils = [[10, 112, 13, 4], [-6, 104, 17, 3.2], [2, 118, 15, 2.6], [-12, 122, 11, 3.6], [15, 128, 7, 3], [-18, 138, 3, 3.8], [21, 126, 3, 3], [-22, 104, 3, 2.6], [5, 136, 10, 2.4], [-8, 132, -9, 4], [9, 120, -11, 4.4], [22, 95, 2, 2.2]], cuts = [[3, 106, 18, 4]];
    const grow = (x, y, z) => { let q = 0; for (const [a, b, c, r] of boils) q = max(q, 1.7 * step(1, 0.2, hypot(x - a, y - b, z - c) / r) * (r / 3)); return q; };
    return {
      name: 'green', dead: true, build: { w: 1.16, belly: 7, arm: 1.2, leg: 1.12, neck: 1.2 }, claws: 1.4, flesh: (x, y, z) => -grow(x, y, z) + 0.5 * fbm(x * 0.3, y * 0.3, z * 0.3) + wounds(cuts)(x, y, z), sinew: (s, y, z) => 0.5 * fbm(s * 0.35, y * 0.35, z * 0.35),
      warp: (x, y, z) => [x * 0.9, y * 0.97, z * 0.95],
      tone: goreTone(cuts, (c, x, y, z, K) => { if (K === 'Glow') return col(0xd8ff5a); if (K === 'Wet') return blend(c, col(0x4a6a1a), 0.4); let q = blend(c.map((v, i) => v * [0.42, 0.72, 0.26][i]), col(0x3d5520), 0.45); const b = grow(x, y, z); return blend(q, col(0x9aa83c), step(0.6, 1.5, b)); }),
      legs: { waist: 97, cuff: 12, wide: 1.4, ragged: 2, torn: 1, salt: 3 }, shoe: { ...boot, high: 18 }, colors: { legs: [0x3a4a3e, 0x1c261f], strap: [0x3a4a3e, 0x1c261f], shoe: [0x2c241a, 0x130f0a], sole: [0x0c0b0a, 0x060505], lace: [0x18140f, 0x0c0a07], buckle: [0x8d8060, 0x4c452f] },
      hair: (x, y, z, d) => {
        // Growths across one side of the skull.
        let q = d; for (const [a, b, c, r] of [[5.4, 7.6, 1, 2.4], [6.8, 3.6, -2.6, 2], [2.6, 10.6, -2, 2.1], [-4.6, 9.6, -4, 1.8], [-6.6, -3.4, 3, 1.6]]) q = smin(q, ball(x - a, y - b, z - c, r) + 0.15 * noise(x, y, z), 0.8);
        return q < d - 0.01 ? [q, 'boil', 'Wet'] : [d];
      },
      paint: (K, G, x, y, z) => (G === 'boil' ? blend(col(0x9db03a), col(0x4d6420), 0.5 + noise(x, y, z)) : null),
      extra(x, y, z, put, d, part, c) { if (part === 'body' && y > 94 && y < 146) { put(max(c.tt - 1.3, abs(x - 8 - (y - 120) * 0.02) - 2.2), 'Cloth', 'strap'); if (z > 0) put(slab(x - 8, y - 101, z - 17.4, 2, 1.8, 2.6, 0.5), 'Metal', 'buckle'); } },
    };
  },
  scary() {
    // A starved thing with a jaw that unhinges to the collarbone.
    const cuts = [[0, 112, 8, 4.6], [-6, 96, 9, 3]];
    const skull = (x, y, z) => {
      const s = abs(x); kind = 'Skin'; tag = 'head';
      let d = egg(x, y - 4.2, z + 2, 6.9, 9.4, 9.4);
      d = smin(d, egg(x, y + 3, z - 2, 4.7, 8.4, 5.4), 3);
      d = smin(d, bone(s, y, z, [0.8, 2.9, 7.4], [4.6, 3.4, 5.2], 0.9, 0.7), 1.2);
      d = smin(d, egg(s - 4.4, y + 0.9, z - 4.6, 1.5, 0.8, 2.1), 1.6);
      d = smin(d, bone(s, y, z, [5, -3, 0], [3.4, -13.6, 5.4], 1.15, 0.9), 1.6);
      d = smin(d, egg(x, y + 14.6, z - 6.6, 2.8, 1.3, 1.6), 1.6);
      d = smin(d, bone(x, y, z, [0, -6, -3], [0, -22, -4], 4, 4.6), 2.4);
      for (let k = 0; k < 3; k++) d = smin(d, bone(s, y, z, [4.6 - k * 1.3, -6, -3 + k * 1.6], [2.4 - k * 0.7, -21, -1 + k * 1.2], 0.6, 0.7), 0.8);
      d = smax(d, -egg(s - 5.4, y + 6, z - 3.6, 1.5, 4.6, 2.8), 1.6);
      d = smax(d, -egg(s - 0.62, y + 1.6, z - 8.6, 0.5, 1.3, 1.6), 0.4);
      d = smax(d, -egg(s - 2.9, y - 1, z - 8.4, 2.1, 1.75, 2.7), 0.7);
      const maw = egg(x, y + 8.2, z - 8, 3.3 + 0.12 * noise(x, y * 2, 1), 5.7, 4.8);
      d = smin(d, max(abs(maw) - 0.32, abs(d) - 0.5), 0.3);
      d = smax(d, -maw, 0.35);
      d += 0.12 * fbm(x * 0.9, y * 0.9, z * 0.9) + 0.09 * sin(y * 3 + s) * step(4, 6, y) * step(2, 5, z) + 0.1 * (1 - abs(sin(atan2(x, y + 8) * 9))) * step(1.6, 0.2, abs(maw));
      for (let i = 0; i < 13; i++) for (const up of [1, -1]) {
        const a = ((i - 6) / 6) * 1.2, tx = 2.9 * sin(a), tz = 4.4 + 3.4 * cos(a), l = 1.5 + 1.5 * hash(i, up + 3, 8), yy = up > 0 ? -3.2 : -13;
        const q = bone(x, y, z, [tx, yy, tz], [tx * 0.92, yy - up * l, tz + 0.4], 0.36, 0.06);
        if (q < d) { d = q; kind = 'Tooth'; }
      }
      const deep = egg(x, y + 8.4, z - 3.6, 2.9, 5, 3);
      if (deep + 0.9 < d) { d = deep + 0.9; kind = 'Wet'; }
      const eye = ball(s - 2.9, y - 0.9, z - 6.3, 0.62);
      if (eye < d) { d = eye; kind = 'Glow'; }
      return d;
    };
    return {
      name: 'scary', dead: true, build: { w: 0.8, arm: 0.72, leg: 0.74, neck: 0.78 }, claws: 5, curl: 30, skull, bloody: 0.8,
      flesh: (x, y, z) => { const s = abs(x); return wounds(cuts)(x, y, z) + 0.75 * sin(y * 0.98 + s * 0.3) * step(108, 116, y) * step(138, 132, y) * step(2, 5, s) - 1.3 * exp(-((x * 0.4) ** 2)) * (0.5 + 0.5 * sin(y * 1.1)) * step(-2, -6, z) + 2.2 * exp(-(((y - 104) / 7) ** 2)) * step(0, 4, z); },
      sinew: (s, y, z) => 0.45 * sin(atan2(s - 21.5, z) * 6 + y * 0.1) - 0.8 * exp(-(((y - 107) / 3) ** 2)),
      tone: (c, x, y, z, K) => {
        if (K === 'Glow') return col(0xff3a1c); if (K === 'Tooth') return blend(col(0xb9ab86), col(0x4a3a20), 0.5 + noise(x, y, z)); if (K === 'Wet') return col(0x240406);
        let q = blend(corpse([x, y, z]).map((v, i) => v * [1.05, 1.02, 1.1][i]), col(0xb9b4b0), 0.35); q = blend(q, col(0x1a1216), 0.75 * step(0.02, 0, abs(fbm(x * 0.13, y * 0.09, z * 0.13, 3))));
        const e = hypot((abs(x) - 2.7) / 2.6, (y - 164.6) / 2.5); if (y > 150 && z > 5) q = blend(q, [0.008, 0.004, 0.006], step(1.15, 0.6, e)); q = blend(q, gore[0], step(8, 5, hypot(x * 1.5, (y - 156) * 0.9)) * step(6, 9, z) * 0.85);
        return blend(q, gore[1], step(80, 66, y) * step(16, 19, abs(x)) * 0.8);
      },
      paint: (K, G, x, y, z) => null, legs: { waist: 97, cuff: 52, t: 0.6, ragged: 3, torn: 1.4, salt: 5 }, shoe: { bare: true }, colors: { legs: [0x2a2622, 0x12100e] },
    };
  },
  woman() {
    const cuts = [[-7, 121, 8, 4], [20, 112, 1, 3.6], [-10, 64, 5, 4.4]], mane = locks({ n: 170, seed: 3, len: 23, r: 0.72, wave: 1.8, fringe: 0.3, back: 2 }), crown = crop(1.3, 0.8);
    return {
      name: 'woman', dead: true, build: { w: 0.88, bust: 1.4, arm: 0.8, leg: 0.9, neck: 0.86 }, claws: 1.5, flesh: wounds(cuts), warp: (x, y, z) => [x * 1.08, y * 1.03 + 0.1, z * 1.02], tone: goreTone(cuts, (c) => blend(c, col(0xb3aaa6), 0.3)),
      top: { hem: 50, sleeve: 126, t: 0.6, loose: 4.5, pleat: 1.6, ragged: 3, torn: 0.7, salt: 1, neck: 142, vee: 0.35 }, shoe: { bare: true }, colors: { top: [0x7f8a86, 0x454e4d, 'flower'] },
      hair: (x, y, z, d) => { const c = crown(x, y, z), q = mane(x, y, z, min(d, c), 0.3); return q[1] === -1 ? (c < d ? [q[0], 0.4] : [d]) : q; }, paint: (K, G) => (typeof G === 'number' ? blend(col(0x2a1b16), col(0x0b0706), G) : null),
    };
  },

  // --- Survivors --------------------------------------------------------------------
  player() {
    const cut = crop(0.9, 0.9), hue = col(0x241811);
    return {
      name: 'player', skin: col(0xb98566), face: { hair: hue, stubble: 0.55, tired: 0.6, iris: col(0x3d4a38) }, build: { w: 1.02, arm: 1.04 },
      inner: { hem: 96, sleeve: 126, t: 0.5, neck: 146 }, top: { hem: 90, sleeve: 82, t: 1.4, open: 3.6, neck: 149, kind: 'Leather' }, legs: jeans, shoe: { ...boot, high: 17 },
      colors: { inner: [0x6d6f73, 0x46484c], top: [0x3c2c20, 0x1d1510], legs: [0x2a3445, 0x171d29, 'denim'], belt: [0x1f150d, 0x100a06], buckle: [0xa39c8c, 0x5c574c], shoe: [0x2e2016, 0x150e09], sole: [0x0d0c0b, 0x070606], lace: [0x181410, 0x0b0907], collar: [0x34261b, 0x18110c], zip: [0xb5b0a4, 0x6c685e] },
      hair: (x, y, z, d) => { const q = cut(x, y, z); return q < d ? [q, 'hair'] : [d]; }, paint: (K, G, x, y, z) => (G === 'hair' ? blend(hue, hue.map((v) => v * 0.35), 0.5 + noise(x * 1.3, y * 0.6, z * 1.3)) : null), extra: jacket,
    };
  },
  dealer() {
    const cut = crop(0.6, 0.6), grey = col(0x8d877c), beard = beardOf(5.4, 1.5);
    return {
      name: 'dealer', skin: col(0xb07c5e), face: { hair: col(0x6d675d), age: 1, stubble: 0.8, tired: 0.7, squint: 0.52, nose: 1.15, jaw: 1.08, iris: col(0x5a6a72) }, build: { w: 1.16, belly: 4, arm: 1.2, leg: 1.05, neck: 1.12 },
      top: { hem: 96, sleeve: 104, t: 0.8, neck: 148.5 }, legs: jeans, shoe: boot, colors: { top: [0x54606a, 0x343c45, 'plaid'], legs: [0x2b2721, 0x171411], belt: [0x24170d, 0x100a06], buckle: [0xb08d4a, 0x5f4a22], shoe: [0x35261a, 0x1a120b], sole: [0x0d0c0b, 0x070606], lace: [0x181410, 0x0b0907], apron: [0x4a3018, 0x22160b], strap: [0x2f1e10, 0x170f08], brass: [0xc99a4a, 0x7c5a22], glass: [0x20262a, 0x101417], tool: [0x9aa0a4, 0x5d6266] },
      hair: (x, y, z, d) => { let q = max(cut(x, y, z), 8.8 - y - 60 * step(-1, -2, z) - 60 * step(4.5, 6, abs(x))); const b = beard(x, y, z); if (b < q) q = b; const g = spectacles(x, y, z); if (g < min(q, d)) return [g, 'brass', 'Metal']; return q < d ? [q, 'hair'] : [d]; },
      paint: (K, G, x, y, z) => (G === 'hair' ? blend(grey, col(0x4a463f), 0.5 + noise(x * 1.6, y * 0.6, z * 1.6)) : null),
      extra(x, y, z, put, d, part, c) {
        if (part !== 'body') return;
        const s = abs(x);
        // Leather work apron with stitched pocket, straps and tools.
        if (z > -3 && y > 52 && y < 142) {
          const skirt = smin(y > 78 ? c.tt - 1.9 : 9, max(hypot(x / 17.6, z / 14.4) * 15 - 15, y - 100), 3), w = y > 120 ? 7.4 + (142 - y) * 0.12 : 15.5;
          put(max(skirt - 0.7, s - w, y - 138, 56 - y + 0.4 * noise(x * 0.3, 2, 2), -1 - z), 'Leather', 'apron');
          if (y > 100 && y < 122) { put(max(c.tt - 3.5, slab(x, y - 110, 0, 8.4, 6, 40, 0.8), 2 - z), 'Leather', 'apron'); for (const u of [-5, -2, 3]) put(bone(x, y, z, [u, 108, 19], [u + 0.6, 121, 17.4], 0.55, 0.42), 'Metal', 'tool'); }
          for (const [u, v] of [[-8, 116], [8, 116], [-8, 104.4], [8, 104.4]]) put(ball(x - u, y - v, z - 16.4 - (v < 110 ? 1.6 : 0), 0.55), 'Metal', 'brass');
        }
        if (y > 134) put(max(c.tt - 2.1, abs(s - 6.4) - 1.3, 136 - y), 'Leather', 'strap');
      },
    };
  },
  kate() {
    const mane = locks({ n: 190, seed: 8, len: 19, r: 0.75, wave: 1.1, back: 1.4, tip: 0.4 }), dark = col(0x3a140b), light = col(0x7a3016);
    return {
      name: 'kate', skin: col(0xd3a083), face: { fem: true, hair: col(0x3b180d), lips: 1.12, nose: 0.82, age: 0, tired: 0.1, squint: 0.7, iris: col(0x3f6a4c), lipstick: col(0x9a3a36) }, build: { w: 0.86, bust: 1.8, arm: 0.76, leg: 0.92, neck: 0.84 },
      inner: { hem: 97, sleeve: 130, t: 0.4, neck: 141, vee: 0.4 }, top: { hem: 95, sleeve: 82, t: 1.05, open: 4.6, neck: 149, kind: 'Leather' }, legs: { ...jeans, wide: 0, t: 1 }, shoe: { ...boot, high: 23 },
      colors: { inner: [0xc9c3b8, 0x8f8a80], top: [0x6e1518, 0x35090b], legs: [0x1d2432, 0x10141d, 'denim'], belt: [0x18110c, 0x0b0705], buckle: [0xb9b2a0, 0x6b665b], shoe: [0x17110d, 0x090605], sole: [0x0b0a0a, 0x050505], lace: [0x0d0a08, 0x060504], collar: [0x5c1114, 0x2c0708], zip: [0x6e1518, 0x35090b], chain: [0xe0c27a, 0x9a7a34] },
      hair: (x, y, z, d) => mane(x, y, z, d, 0.45), paint: (K, G, x, y, z) => (typeof G === 'number' ? blend(light, dark, 0.3 + 0.7 * G + 0.3 * noise(x * 3, y * 0.4, z * 3)) : null), extra: jacket,
    };
  },
  shifu() {
    const beard = beardOf(19, 1.2), white = col(0xd8d4c8);
    return {
      name: 'shifu', skin: col(0xb8855a), face: { hair: col(0xbdb8ac), age: 1.4, squint: 0.4, nose: 1.02, iris: col(0x2c1c10), tired: 0.4 }, build: { w: 0.98, arm: 0.94, neck: 0.92 }, turn: 90,
      inner: { hem: 60, sleeve: 90, t: 0.5, neck: 147 }, top: { hem: 7, sleeve: 84, t: 1.5, loose: 6, pleat: 2.2, wide: 3.4, neck: 147, vee: 0.9 }, shoe: { high: 7, sole: 2.2, kind: 'Cloth' },
      colors: { inner: [0xb9a37c, 0x8a7650], top: [0x9a4a12, 0x5c2708], sash: [0x3c1410, 0x1d0907], bead: [0x4a2412, 0x24110a], shoe: [0x2b2620, 0x15120e], sole: [0x8a7a5c, 0x54492f], lace: [0x2b2620, 0x15120e], trim: [0xd8b45c, 0x8a6a28] },
      hair: (x, y, z, d) => { let q = beard(x, y, z); for (const m of [-1, 1]) q = min(q, bone(x, y, z, [m * 2.6, 3.1, 7.8], [m * 6.2, 1.2, 6.2], 0.5, 0.2), bone(x, y, z, [m * 0.6, -4, 9.3], [m * 3.4, -9.6, 7.6], 0.55, 0.2)); return q < d ? [q, 'hair'] : [d]; },
      paint: (K, G, x, y, z) => (G === 'hair' ? blend(white, col(0x8d897e), 0.4 + 0.6 * noise(x * 2.4, y * 0.35, z * 2.4)) : null),
      extra(x, y, z, put, d, part, c) {
        if (part !== 'body' || y < 60 || y > 150) return;
        const s = abs(x);
        if (y < 110 && y > 96) put(max(abs(c.tt - 3.1 + 0.3 * sin(y * 2.4)) - 0.8, abs(y - 102.5) - 4.4), 'Cloth', 'sash');
        put(bone(x, y, z, [5, 100, 13.4], [6.4, 74, 14.6], 2.2, 2.8) + 0.4 * sin(x * 3), 'Cloth', 'sash');
        // Prayer beads in a long loop.
        if (z > -8) { const a = atan2(x, 141 - y), r = 1.15, best = [0, 1].map((e) => { const i = floor((a / PI) * 21 + e), t = (i / 21) * PI, bx = 9.4 * sin(t), by = 141 - 15 + 15 * Math.cos(t) - 14 * (1 - Math.cos(t)) * 0.32; return hypot(x - bx, y - by, z - (abs(t) > 2 ? 11.6 : 5 + 4 * abs(t))) - r; }); put(min(...best), 'Metal', 'bead'); }
        void s;
      },
    };
  },
  alex() {
    const dread = locks({ n: 104, seed: 21, len: 17, r: 0.82, tip: 0.8, wave: 1.5, low: 0.1, back: 1, part: 1.1 }), hue = col(0x17100b), tips = col(0x4a2c14);
    return {
      name: 'alex', skin: col(0x5b3827), face: { hair: col(0x0d0806), stubble: 0.8, lips: 1.5, nose: 1.3, jaw: 1.04, tired: 0.5, squint: 0.56, iris: col(0x20120a) }, build: { w: 1.03, arm: 1.04 },
      inner: { hem: 93, sleeve: 120, t: 0.6, neck: 146, loose: 0.8 }, top: { hem: 91, sleeve: 83, t: 1.6, open: 5, loose: 1.2, neck: 149 }, legs: { ...jeans, wide: 1.1 }, shoe: { ...sneaker, high: 13 },
      colors: { inner: [0xc4bfb2, 0x8b867a], top: [0x24352f, 0x121c19], legs: [0x202228, 0x101116, 'denim'], belt: [0x18110c, 0x0b0705], buckle: [0xb9b2a0, 0x6b665b], shoe: [0xb8b2a4, 0x6f6a5f], sole: [0xd2ccbe, 0x8c877a], lace: [0xcfc9bb, 0x8f8a7d], collar: [0x24352f, 0x121c19], zip: [0x24352f, 0x121c19], gauze: [0xb9ae98, 0x857b68], chain: [0xd8b45c, 0x8a6a28] },
      hair: (x, y, z, d) => dread(x, y, z, d, 0, 0.09),
      paint(K, G, x, y, z) {
        if (typeof G === 'number') return blend(blend(hue, tips, step(150, 138, y) * 0.8), hue.map((v) => v * 0.4), 0.5 + 0.5 * sin(y * 4.6 + G * 40));
        // The wound that will not let him leave.
        const hit = step(9, 3, hypot(x - 11, y - 108, z - 8) + 3 * noise(x * 0.4, y * 0.4, z * 0.4)); if (hit > 0.02 && K !== 'Skin') return blend(cloth3(G), blend(gore[0], gore[1], 0.5 + noise(x, y, z)), hit); return null;
      },
      extra(x, y, z, put, d, part, c) { jacket(x, y, z, put, d, part, c); if (part === 'body' && y > 102 && y < 114) put(max(abs(c.tt - 1.0 + 0.16 * sin(y * 2.6 + x * 0.5)) - 0.4, abs(y - 108) - 4.6 - 0.6 * noise(x * 0.4, 1, z * 0.4)), 'Cloth', 'gauze'); if (part === 'arm' && y > 84 && y < 95) put(1e3, 'Cloth', 'gauze'); },
    };
  },
  marksman() {
    const cut = crop(0.4, 0.4);
    return {
      name: 'marksman', skin: col(0x8d5f42), face: { hair: col(0x120c08), stubble: 0.9, age: 0.7, squint: 0.44, nose: 1.1, iris: col(0x2c1c10), tired: 0.6 }, build: { w: 1.05, arm: 1.06 }, gloves: true,
      inner: { hem: 95, sleeve: 88, t: 0.7, neck: 148 }, top: { hem: 44, sleeve: 83, t: 1.7, open: 4, loose: 2.4, pleat: 0.5, neck: 149, ragged: 0.6 }, legs: { ...jeans, cargo: true }, shoe: boot,
      colors: { inner: [0x2a2d2b, 0x181a19], top: [0x4a4a3a, 0x282820], legs: [0x32352c, 0x1a1c17], belt: [0x18130c, 0x0b0805], buckle: [0x7a766c, 0x45423b], shoe: [0x1c1611, 0x0d0a07], sole: [0x0b0a0a, 0x050505], lace: [0x100d0a, 0x080605], glove: [0x1a1714, 0x0c0b09], scarf: [0x6a2f22, 0x371710], wool: [0x2f3338, 0x1a1d20], pouch: [0x3a3828, 0x1e1d14], strap: [0x2a2418, 0x15120b], collar: [0x45453a, 0x24241d], zip: [0x5d5a50, 0x33312b] },
      hair: (x, y, z, d) => { const cap = smax(egg(x, y - 4.4, z + 1.5, 8.2, 9, 9.9) + 0.09 * sin(atan2(x, z + 1.5) * 46), 4.6 + 0.12 * (z + 4) - y, 0.6), roll = max(abs(egg(x, y - 4.2, z + 1.5, 8.7, 9.6, 10.4)) - 0.5, abs(y - 5.7 - 0.12 * z) - 1.7) + 0.08 * sin(atan2(x, z + 1.5) * 46), q = min(cap, roll), h = cut(x, y, z); return q < min(d, h) ? [q, 'wool', 'Cloth'] : h < d ? [h, 'hair'] : [d]; },
      paint: (K, G) => (G === 'hair' ? col(0x120c08) : null),
      extra(x, y, z, put, d, part, c) {
        if (part !== 'body') return;
        jacket(x, y, z, put, d, part, c);
        if (y > 138 && y < 156) { const r = hypot(x, z + 0.8), q = hypot(r - 7.6 - 0.8 * sin(atan2(x, z) * 2 + 1), (y - 148 - 0.9 * sin(atan2(x, z) * 3)) * 0.75) - 2.4; put(q + 0.35 * sin(y * 2.4 + x * 0.6), 'Cloth', 'scarf'); }
        if (y > 100 && y < 150) { const u = (x * 0.72 + (y - 122) * 0.69); put(max(c.tt - 3.1, abs(u) - 1.9), 'Leather', 'strap'); for (let i = -2; i < 3; i++) if (z > 0) put(slab(x + i * 3.4, y - 122 + i * 3.5, z - 13.2, 1.4, 2.4, 1.5, 0.5), 'Cloth', 'pouch'); }
      },
    };
  },
  gina() {
    const mane = locks({ n: 230, seed: 14, len: 17, r: 0.56, wave: 1.3, back: 1.2, tip: 0.35, part: 0.8 }), under = crop(0.5, 0.25, 6.5), hue = col(0x6e4322), dark = col(0x2c190c);
    return {
      name: 'gina', fine: 0.88, skin: col(0xd9a688), face: { fem: true, hair: col(0x5a3a1c), lips: 1.05, nose: 0.76, age: 0, tired: 0.18, squint: 0.8, iris: col(0x3a5a78), lipstick: col(0xa8584e) }, build: { w: 0.84, bust: 1.3, arm: 0.74, leg: 0.88, neck: 0.86 },
      inner: { hem: 96, sleeve: 126, t: 0.45, neck: 144 }, top: { hem: 90, sleeve: 83, t: 1.3, open: 3.2, loose: 1.4, neck: 149 }, legs: { ...jeans, wide: 0.2, t: 1, torn: 0.25, holes: 0.34, salt: 9 }, shoe: sneaker,
      colors: { inner: [0xd2ccc0, 0x9a958a], top: [0xc98a1e, 0x7d5410], legs: [0x35496a, 0x1d2a40, 'denim'], belt: [0x2a1a10, 0x130c07], buckle: [0xb9b2a0, 0x6b665b], shoe: [0xb23a34, 0x5e1c19], sole: [0xd8d2c4, 0x8f8a7d], lace: [0xe0dacc, 0x98938a], collar: [0xb87c18, 0x70490c], zip: [0xc98a1e, 0x7d5410], hood: [0xb87c18, 0x70490c], band: [0x2a2c33, 0x15161a] },
      hair: (x, y, z, d) => { const cap = under(x, y, z), q = mane(x, y, z, min(d, cap), 0.3); return q[1] >= 0 ? q : cap < d ? [q[0], 0.5] : [d]; },
      paint: (K, G, x, y, z) => (typeof G === 'number' ? blend(hue, dark, 0.15 + 0.75 * G + 0.3 * noise(x * 3, y * 0.4, z * 3)) : null),
      extra(x, y, z, put, d, part, c) { jacket(x, y, z, put, d, part, c); if (part === 'body' && y > 134 && y < 156) { const q = egg(x, y - 145, z + 8.4, 10.6, 6.4, 5.4) + 0.5 * sin(x * 0.5 + y * 0.4); put(max(q, -egg(x, y - 149, z + 6.6, 7.4, 5.6, 4)), 'Cloth', 'hood'); } },
    };
  },
  // The nurse in the ambulance: scrubs, a stethoscope and hair tied back.
  nurse() {
    const cut = crop(0.75, 0.5), hue = col(0x1c120c), knot = (x, y, z) => egg(x, y - 5.4, z + 9.6, 3.5, 3.4, 3.1) + 0.2 * sin(atan2(x, y - 5.4) * 9 + z);
    return {
      name: 'nurse', fine: 0.9, skin: col(0x9a6446), face: { fem: true, hair: col(0x170e09), lips: 1.2, nose: 0.92, age: 0.1, tired: 0.5, squint: 0.72, iris: col(0x2c1a10), lipstick: col(0x8a4038) }, build: { w: 0.88, bust: 1.4, arm: 0.78, leg: 0.92, neck: 0.86 },
      inner: { hem: 97, sleeve: 92, t: 0.4, neck: 146 }, top: { hem: 86, sleeve: 124, t: 1.1, loose: 1.6, neck: 146, vee: 0.6 }, legs: { waist: 99, cuff: 9, t: 1.2, wide: 1.4 }, shoe: sneaker,
      colors: { inner: [0xd8d4cb, 0x9d998f], top: [0x2f7f86, 0x184a50], legs: [0x2f7f86, 0x184a50], belt: [0x24646a, 0x143f44], buckle: [0x24646a, 0x143f44], shoe: [0xe2ded4, 0x94908a], sole: [0xd2ccbe, 0x8c877a], lace: [0xe0dacc, 0x98938a], tube: [0x1b1d21, 0x0c0d0f], bell: [0xc4c8cc, 0x7d8286], badge: [0xe6e2d6, 0xa8a498] },
      hair: (x, y, z, d) => { const q = min(cut(x, y, z), knot(x, y, z)); return q < d ? [q, 'hair'] : [d]; }, paint: (K, G, x, y, z) => (G === 'hair' ? blend(hue, hue.map((v) => v * 0.35), 0.5 + noise(x * 1.5, y * 0.6, z * 1.5)) : null),
      extra(x, y, z, put, d, part, c) {
        if (part !== 'body' || y < 108 || y > 154) return;
        const s = abs(x);
        put(min(bone(s, y, z, [6.6, 149, -2], [6.2, 140, 9.4], 0.55, 0.55), bone(s, y, z, [6.2, 140, 9.4], [1.2, 124, 13.6], 0.55, 0.55), bone(x, y, z, [0, 124, 13.6], [2.2, 115, 14.4], 0.55, 0.55)), 'Leather', 'tube');
        put(ball(x - 2.4, y - 113.6, z - 14.4, 1.7), 'Metal', 'bell');
        if (z > 0) put(max(c.tt - 2.1, slab(x + 7.4, y - 127, 0, 2.6, 1.7, 40, 0.3)), 'Cloth', 'badge');
      },
    };
  },
  // The man who planned for it: a dark suit, a waistcoat and silver hair.
  sterling() {
    const cut = crop(1.0, 0.85), hue = col(0xb9b5ac), beard = beardOf(2.2, 0.5);
    return {
      name: 'sterling', skin: col(0xc99a7c), face: { hair: col(0x9a958a), age: 1.05, tired: 0.25, squint: 0.55, nose: 1.1, jaw: 1.06, iris: col(0x4d6c80) }, build: { w: 1.0, belly: 1.4, arm: 0.98 },
      inner: { hem: 94, sleeve: 80, t: 0.5, neck: 148 }, top: { hem: 80, sleeve: 83, t: 1.4, open: 3.4, loose: 0.8, neck: 148 }, legs: { waist: 99, cuff: 6, t: 1.1, wide: 0.6 }, shoe: { high: 9, sole: 2 },
      colors: { inner: [0xe8e4da, 0xaaa59a], top: [0x1c2130, 0x0d1019], legs: [0x1c2130, 0x0d1019], belt: [0x18110c, 0x0b0705], buckle: [0xd8b45c, 0x8a6a28], shoe: [0x1a100a, 0x0a0604], sole: [0x0b0a0a, 0x050505], lace: [0x0d0a08, 0x060504], tie: [0x7a1720, 0x3c0a0f], lapel: [0x232a3c, 0x10141f], kerchief: [0xe9dcb4, 0xa8996e], glass: [0xd8b45c, 0x8a6a28] },
      hair: (x, y, z, d) => { const q = min(cut(x, y, z), beard(x, y, z)), g = spectacles(x, y, z); if (g < min(q, d)) return [g, 'glass', 'Metal']; return q < d ? [q, 'hair'] : [d]; },
      paint: (K, G, x, y, z) => (G === 'hair' ? blend(hue, col(0x6d6a63), 0.4 + 0.6 * noise(x * 1.8, y * 0.5, z * 1.8)) : null),
      extra(x, y, z, put, d, part, c) {
        if (part !== 'body' || y < 92 || y > 152) return;
        const s = abs(x);
        if (z > 0) {
          put(max(c.tt - 1.5, s - (1.1 + 0.035 * (142 - y)), y - 146, 104 - y), 'Cloth', 'tie');
          const edge = 3.2 + max(0, y - 112) * 0.09;
          if (y > 112) put(max(c.tt - 2.5, abs(s - edge - 1.7) - 1.9 * step(110, 134, y), y - 146), 'Cloth', 'lapel');
          put(max(c.tt - 2.6, slab(x + 9.2, y - 128, 0, 2.2, 0.9, 40, 0.3)), 'Cloth', 'kerchief');
        }
      },
    };
  },
  // The girl in the alley, waiting for the medical supplies.
  mia() {
    const mane = locks({ n: 180, seed: 31, len: 11, r: 0.62, wave: 1.7, back: 1.3, tip: 0.4 }), under = crop(0.6, 0.3, 6.5), hue = col(0x15100d);
    return {
      name: 'mia', fine: 0.88, skin: col(0xc48f6c), face: { fem: true, hair: col(0x120c09), lips: 1.05, nose: 0.8, age: 0, tired: 0.7, squint: 0.7, iris: col(0x33241a), lipstick: col(0x94544a) }, build: { w: 0.85, bust: 1.2, arm: 0.75, leg: 0.88, neck: 0.85 },
      inner: { hem: 97, sleeve: 118, t: 0.45, neck: 146 }, top: { hem: 88, sleeve: 82, t: 1.5, open: 3, loose: 2, neck: 149 }, legs: { ...jeans, wide: 0, t: 1, torn: 0.4, holes: 0.3, salt: 3 }, shoe: { ...boot, high: 19 },
      colors: { inner: [0x34373d, 0x1c1e22], top: [0x51608a, 0x2b3450], legs: [0x1c1d22, 0x0e0f12, 'denim'], belt: [0x18110c, 0x0b0705], buckle: [0xb9b2a0, 0x6b665b], shoe: [0x3a2618, 0x1c120b], sole: [0x0b0a0a, 0x050505], lace: [0x9a8f7c, 0x5d5648], collar: [0x47557c, 0x252d46], zip: [0xb5b0a4, 0x6c685e], gauze: [0xc9bfa8, 0x8b816c] },
      hair: (x, y, z, d) => { const cap = under(x, y, z), q = mane(x, y, z, min(d, cap), 0.3); return q[1] >= 0 ? q : cap < d ? [q[0], 0.5] : [d]; },
      paint: (K, G, x, y, z) => (typeof G === 'number' ? blend(hue, hue.map((v) => v * 2.4), 0.2 + 0.5 * noise(x * 3, y * 0.4, z * 3)) : null), extra: jacket,
    };
  },
};
const cloth3 = () => col(0x3a3a36);
// Shared jacket trim: a turned collar, front zip tapes and slanted pockets.
function jacket(x, y, z, put, d, part, c) {
  if (part !== 'body') return;
  const s = abs(x);
  if (y > 138 && y < 156) {
    const r = hypot(x * 0.96, z + 1.6), lean = 7.2 + (y - 146) * 0.16;
    put(max(abs(r - lean - 0.3 * noise(x * 0.2, y * 0.2, z * 0.2)) - 0.72, abs(y - 147.6 + 0.12 * s + 0.24 * z) - 3.1, z > 2 ? 3.4 - s : -9), 'Cloth', 'collar');
  }
  if (z > 0 && y > 92 && y < 142) {
    const u = 3.1 + 0.05 * abs(y - 120);
    put(max(c.tt - 2.15, abs(s - u - 1.4) - 0.8, y - 141, 92 - y), 'Metal', 'zip');
    if (y < 113) put(max(c.tt - 2.2, bone(s, y, 0, [9, 100, 0], [12.6, 109, 0], 0.85)), 'Metal', 'zip');
  }
}
function beardOf(len, t) {
  return (x, y, z) => {
    const s = abs(x), shell = egg(x, y + 4.4, z - 2.6, 5.9 + t * 0.55, 7.2 + t, 6.1 + t);
    let q = smax(shell, y + 3.6 + 0.35 * max(0, 5 - s) - 0.3 * max(0, s - 4.4) * 6, 0.6);
    q = smin(q, bone(x, y, z, [0, -9, 6.6], [0, -9 - len, 7.6 + len * 0.1], 3.4, 0.6), 2.4);
    q = smax(q, -egg(x, y + 5.65, z - 9.6, 2.3, 0.95, 2.4), 0.35);
    q = smin(q, bone(s, y, z, [0.4, -4, 9.2], [3.4, -6, 7.6], 0.62, 0.45), 0.5);
    return q + 0.16 * sin(atan2(x, z - 1) * 30 + y * 0.9 + 3 * noise(x * 0.6, y * 0.5, z * 0.6)) + 0.12 * noise(x * 2, y * 0.8, z * 2);
  };
}
const spectacles = (x, y, z) => {
  const s = abs(x), rim = hypot(hypot(s - 3.05, (y - 0.5) * 1.12) - 1.95, z - 9.1 + 0.06 * s * s) - 0.17;
  return min(rim, bone(s, y, z, [0, 0.9, 9.5], [1.2, 0.9, 9.2], 0.17), bone(s, y, z, [5, 0.9, 7.6], [7.7, 0.9, -1], 0.17));
};

const wanted = process.argv.slice(2);
for (const name of wanted.length ? wanted : Object.keys(jobs)) await save(figure(jobs[name]()));
