import * as T from 'three';
import { persist } from './systems/Pace.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';

// Procedural PBR sets. A shader-like callback describes one texel as colour,
// height, roughness, occlusion and glow. Normals are derived from the height.
const cache = new Map();
const { floor, sin, cos, abs, min, max, hypot } = Math;
const mix = (a, b, t) => a + (b - a) * t;
export const step = (a, b, x) => {
  const t = min(1, max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const hash = (x, y, s = 0) => {
  const v = sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return v - floor(v);
};
// Value noise that wraps every `period` cells, so every set tiles.
const lattices = new Map();
export function noise(x, y, period, s = 0) {
  const key = period * 64 + s;
  let grid = lattices.get(key);
  if (!grid) lattices.set(key, (grid = Float32Array.from({ length: period * period }, (_, k) => hash(k % period, floor(k / period), s))));
  const i = floor(x), j = floor(y);
  let u = x - i, v = y - j;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  const i0 = ((i % period) + period) % period, i1 = (i0 + 1) % period, j0 = (((j % period) + period) % period) * period, j1 = (j0 + period) % (period * period);
  const a = grid[i0 + j0], b = grid[i0 + j1];
  return mix(a + (grid[i1 + j0] - a) * u, b + (grid[i1 + j1] - b) * u, v);
}
export const fbm = (u, v, cells, octaves = 4, s = 0) => {
  let sum = 0, a = 0.5;
  for (let i = 0; i < octaves; i++, a *= 0.5, cells *= 2) sum += a * noise(u * cells, v * cells, cells, s + i);
  return sum;
};
// Finished sets ship as KTX2 (see tools/bake-textures.mjs and
// tools/compress-textures.mjs), which stay compressed on the GPU at a fifth of
// the memory. A missing set is generated on demand.
const baked = new Map(),
  SLOTS = { map: 'c', normalMap: 'n', roughnessMap: 'o', emissiveMap: 'e' },
  srgb = (slot) => slot === 'map' || slot === 'emissiveMap';
export async function loadTextures(gl) {
  const loader = new KTX2Loader().setTranscoderPath('assets/basis/');
  // The loader only asks a renderer which formats it can take.
  loader.detectSupport({ extensions: { has: (n) => !!gl.getExtension(n), get: (n) => gl.getExtension(n) } });
  try {
    const index = await persist(async () => (await fetch('assets/textures/index.json')).json());
    await Promise.all(
      Object.entries(index).flatMap(([key, slots]) => {
        const images = {};
        baked.set(key, images);
        return slots.map(async (slot) => {
          const t = (images[slot] = await persist(() => loader.loadAsync(`assets/textures/${key}${SLOTS[slot] ? '-' + SLOTS[slot] : ''}.ktx2`)));
          t.wrapS = t.wrapT = T.RepeatWrapping;
          t.colorSpace = srgb(slot) ? T.SRGBColorSpace : T.NoColorSpace;
        });
      }),
    );
  } catch (e) {
    console.warn('Compressed textures unavailable', e);
    baked.clear();
  }
  loader.dispose();
}
function tile(t, srgb) {
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.flipY = false;
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
export const keyOf = (set) => [...cache].find(([, s]) => s === set)?.[0];
export function pbr(key, n, bump, texel) {
  if (cache.has(key)) return cache.get(key);
  const ready = baked.get(key);
  if (ready) {
    const set = { ...ready };
    set.metalnessMap = set.aoMap = set.roughnessMap;
    cache.set(key, set);
    return set;
  }
  return synthesize(key, n, bump, texel);
}
// The baking tool doubles the larger sets.
export const bake = { scale: 1 };
export function synthesize(key, n, bump, texel) {
  if (n === 1024) {
    n *= bake.scale;
    bump *= bake.scale;
  }
  const colour = new Uint8Array(n * n * 4), normal = new Uint8Array(n * n * 4), packed = new Uint8Array(n * n * 4), glow = new Uint8Array(n * n * 4), height = new Float32Array(n * n);
  let lit = false;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = x + y * n, j = i * 4, o = texel(x / n, y / n);
      for (let k = 0; k < 3; k++) colour[j + k] = min(255, max(0, o.c[k]));
      colour[j + 3] = 255;
      height[i] = o.h;
      packed[j] = 255 * min(1, max(0, o.ao ?? 1));
      packed[j + 1] = 255 * min(1, max(0, o.r));
      packed[j + 2] = 255 * (o.m ?? 0);
      packed[j + 3] = 255;
      if (o.e) {
        lit = true;
        for (let k = 0; k < 3; k++) glow[j + k] = min(255, max(0, o.e[k]));
      }
      glow[j + 3] = 255;
    }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const j = (x + y * n) * 4;
      const dx = height[((x + n - 1) % n) + y * n] - height[((x + 1) % n) + y * n], dy = height[x + ((y + n - 1) % n) * n] - height[x + ((y + 1) % n) * n];
      const l = hypot(dx * bump, dy * bump, 1);
      normal[j] = 127.5 + (127.5 * dx * bump) / l;
      normal[j + 1] = 127.5 + (127.5 * dy * bump) / l;
      normal[j + 2] = 127.5 + 127.5 / l;
      normal[j + 3] = 255;
    }
  const make = (data, srgb) => tile(new T.DataTexture(data, n, n), srgb);
  const orm = make(packed), set = { map: make(colour, true), normalMap: make(normal), roughnessMap: orm, metalnessMap: orm, aoMap: orm };
  if (lit) set.emissiveMap = make(glow, true);
  cache.set(key, set);
  return set;
}
// Photographed surfaces (CC0, Poly Haven). Their packed map carries height
// where metalness would sit, since none of them is a bare metal.
export function scanned(key) {
  if (cache.has(key)) return cache.get(key);
  const { map, normalMap, roughnessMap } = baked.get(key) ?? {};
  const set = map ? { map, normalMap, roughnessMap, aoMap: roughnessMap } : {};
  cache.set(key, set);
  return set;
}
export const wear = () => baked.get('wear')?.mask;
const tone = (a, b, t) => a.map((v, i) => mix(v, b[i], t));

// Herringbone park bricks, sunken and heaved, with moss in the joints.
export const herringbone = () =>
  pbr('herringbone', 1024, 5, (u, v) => {
    const cells = 16, x = u * cells, y = v * cells, i = floor(x), j = floor(y), d = (((i - j) % 4) + 4) % 4;
    // Each brick spans two cells, laid in alternating directions.
    let a, b, id;
    if (d < 2) { a = (x - i + d) / 2; b = y - j; id = [(i - d + cells) % cells, j]; }
    else { a = (y - j + (d === 3 ? 0 : 1)) / 2; b = x - i; id = [i, (j - (d === 3 ? 0 : 1) + cells) % cells + 50]; }
    const wobble = fbm(u, v, 24, 3, 5) * 0.09 - 0.045, ex = min(a, 1 - a) * 2 + wobble, ey = min(b, 1 - b) + wobble, edge = min(ex, ey);
    const brick = step(0.045, 0.13, edge), r = hash(id[0], id[1]), grit = hash(floor(u * 1024), floor(v * 1024), 2), large = fbm(u, v, 5, 5, 11);
    const moss = step(0.42, 0.62, large + (1 - brick) * 0.2), chip = step(0.72, 0.8, fbm(u, v, 40, 3, 21));
    let c = tone([118, 58, 44], [74, 44, 40], r);
    c = tone(c, [58, 52, 50], r > 0.86 ? 0.7 : 0.12);
    c = tone([34, 31, 28], c, brick).map((q) => q * (0.76 + 0.4 * grit * 0.6 + 0.3 * fbm(u, v, 32, 3, 3)));
    c = tone(c, tone([38, 50, 22], [70, 78, 34], grit), moss * (0.85 - brick * 0.55));
    return { c, h: brick * (0.42 + 0.2 * (r - 0.5)) + 0.13 * fbm(u, v, 48, 3, 7) + 0.03 * grit - chip * 0.12 + moss * 0.08, r: mix(0.93, 0.6 + 0.2 * r, brick) + moss * 0.15, ao: mix(0.45, 1, brick) };
  });
// Running-bond facing brick with soot streaks and repaired mortar.
export const facingBrick = () =>
  pbr('facing', 1024, 4.5, (u, v) => {
    const rows = 24, y = v * rows, j = floor(y), x = u * 8 + (j % 2) * 0.5, i = floor(x), a = x - i, b = y - j;
    const w = fbm(u, v, 40, 3, 4) * 0.07 - 0.035, edge = min(min(a, 1 - a) * 3, min(b, 1 - b)) + w, brick = step(0.05, 0.16, edge);
    const r = hash(((i % 8) + 8) % 8, j, 3), soot = step(0.42, 0.75, fbm(u, v, 4, 5, 8)), grit = hash(floor(u * 1024), floor(v * 1024), 6);
    let c = tone([126, 61, 45], [86, 44, 38], r);
    if (r > 0.9) c = [62, 46, 44];
    if (r < 0.05) c = [134, 78, 56];
    c = tone([112, 104, 94], c, brick).map((q) => q * (0.78 + 0.22 * grit + 0.22 * fbm(u, v, 28, 3, 9)) * (1 - soot * 0.42));
    return { c, h: brick * (0.5 + 0.12 * r) + 0.1 * fbm(u, v, 60, 3, 1) + grit * 0.04, r: mix(0.96, 0.78, brick) + soot * 0.08, ao: mix(0.55, 1, brick) };
  });
// Fissured oak bark. The grain runs along v.
export const bark = () =>
  pbr('bark', 512, 7, (u, v) => {
    const warp = fbm(u, v, 4, 3, 2) * 0.22, ridge = abs(sin((u + warp) * Math.PI * 9 + 2.4 * fbm(u, v, 8, 3, 3))), plate = step(0.1, 0.6, ridge) * (0.72 + 0.28 * step(0.25, 0.5, noise(u * 12, v * 24, 12, 4)));
    const grit = noise(u * 128, v * 128, 128, 6), lichen = step(0.56, 0.7, fbm(u, v, 5, 4, 9));
    let c = tone([22, 18, 15], [86, 73, 60], plate * (0.55 + 0.45 * grit));
    c = tone(c, [92, 104, 74], lichen * 0.55 * plate);
    return { c, h: plate + grit * 0.16, r: 0.93 - 0.08 * plate, ao: 0.35 + 0.65 * plate };
  });
// Weathered limestone with lichen blooms and water stains.
export const limestone = () =>
  pbr('limestone', 1024, 3, (u, v) => {
    const big = fbm(u, v, 4, 5, 3), grit = hash(floor(u * 1024), floor(v * 1024), 1), pit = step(0.86, 0.93, noise(u * 90, v * 90, 90, 8)), stain = step(0.45, 0.72, fbm(u, v * 0.999, 9, 4, 12)), lichen = step(0.6, 0.7, fbm(u, v, 12, 4, 15));
    let c = tone([148, 142, 128], [104, 100, 92], big * 1.2).map((q) => q * (0.88 + 0.18 * grit));
    c = tone(c, [46, 45, 40], stain * 0.62);
    c = tone(c, [112, 118, 70], lichen * 0.5);
    return { c: c.map((q) => q * (1 - pit * 0.4)), h: 0.5 * fbm(u, v, 24, 4, 6) + 0.12 * grit - pit * 0.3, r: 0.84 + 0.12 * big, ao: 1 - pit * 0.5 };
  });
// Leaf mould and churned soil for the planting beds.
export const soil = () =>
  pbr('soil', 512, 6, (u, v) => {
    const a = fbm(u, v, 10, 5, 2), g = hash(floor(u * 512), floor(v * 512), 3), leaf = step(0.76, 0.8, noise(u * 40, v * 40, 40, 5));
    return { c: tone(tone([28, 21, 15], [58, 46, 32], a), [96, 58, 26], leaf * 0.7).map((q) => q * (0.7 + 0.5 * g)), h: a + g * 0.1 + leaf * 0.2, r: 0.97, ao: 0.5 + a * 0.6 };
  });
// Lit rooms seen through dirty glass. Colour, roughness and glow all come
// from the same set, so the emissive map follows the curtains and lamps.
export const litWindow = (seed) =>
  pbr('window' + seed, 256, 1.2, (u, v) => {
    const drape = min(u, 1 - u) < 0.2 + 0.08 * hash(seed, 1) ? 0.45 + 0.35 * abs(sin(u * 74)) : 0, blind = hash(seed, 4) > 0.5 && v > 0.45 ? 0.5 + 0.4 * (((v * 26) % 1) > 0.4) : 1;
    const lampX = 0.35 + 0.35 * hash(seed, 2), lamp = Math.exp(-((u - lampX) ** 2 * 14 + (v - 0.5) ** 2 * 7)), table = v < 0.2 && abs(u - 0.5) < 0.3 ? 0.15 : 1, figure = hash(seed, 7) > 0.62 && (hypot((u - 0.6) * 0.55, v - 0.61) < 0.052 || (v < 0.56 && abs(u - 0.6) < 0.235 * Math.sqrt(min(1, (0.56 - v) * 9)))) ? 0.05 : 1;
    const dirt = fbm(u, v, 8, 4, seed), k = (0.16 + 0.95 * lamp) * table * figure * blind * (0.62 + 0.5 * dirt), warm = hash(seed, 3) > 0.25 ? [255, 168, 82] : [150, 190, 235];
    return { c: [30, 34, 38].map((q) => q * (0.6 + dirt)), h: dirt * 0.2, r: 0.12 + 0.5 * dirt * dirt, m: 0.2, e: warm.map((q) => q * k * (drape ? drape : 1)) };
  });
export const tiled = (set, x, y) => {
  const out = {};
  for (const [k, t] of Object.entries(set)) {
    out[k] = t.clone();
    out[k].repeat.set(x, y);
    out[k].needsUpdate = true;
  }
  return out;
};

// --- Hotel and gunshop interiors ------------------------------------------------
const cell = (x, n) => ((floor(x) % n) + n) % n;
// Damask: mirrored blooms in satin on a matt ground.
export const damask = () =>
  pbr('damask', 1024, 1.6, (u, v) => {
    const x = u * 4, y = v * 4 + (cell(u * 4, 2) ? 0.5 : 0), a = abs(x - floor(x) - 0.5) * 2, b = (y - floor(y) - 0.5) * 2, r = hypot(a, b), t = Math.atan2(b, a);
    const petal = 0.5 + 0.22 * cos(t * 6) + 0.1 * cos(t * 14 + r * 9), bloom = step(0.05, 0, abs(r - petal * 0.8) - 0.035) + step(0.03, 0, r - petal * 0.42) - 0.8 * step(0.03, 0, r - petal * 0.27), vine = step(0.045, 0.015, abs(a - 0.86 - 0.1 * sin(b * 7))), leaf = step(0.03, 0, hypot((a - 0.72) * 1.6, abs(b) - 0.62) - 0.12);
    const k = min(1, max(0, bloom + vine + leaf)), weave = 0.5 + 0.5 * sin(v * 1024 * 1.57), dirt = fbm(u, v, 5, 5, 4);
    return { c: tone([92, 74, 56], [138, 113, 80], k).map((q) => q * (0.8 + 0.3 * dirt + 0.05 * weave)), h: k * 0.6 + weave * 0.05, r: 0.86 - 0.34 * k, ao: 1 };
  });
// Corridor runner: medallions, a key border and a deep cut pile.
export const runner = () =>
  pbr('runner', 1024, 2.6, (u, v) => {
    const x = u * 2, y = v * 2, a = abs(x - floor(x) - 0.5) * 2, b = abs(y - floor(y) - 0.5) * 2, d = a + b, ring = (q, w) => step(w, w * 0.4, abs(d - q)), t = Math.atan2(b, a), star = step(0.03, 0, hypot(a, b) - 0.3 - 0.13 * cos(t * 8)), small = step(0.02, 0, hypot(1 - a, 1 - b) - 0.17 - 0.05 * cos(Math.atan2(1 - b, 1 - a) * 8));
    const pile = hash(floor(u * 512), floor(v * 512), 3), wear = fbm(u, v, 6, 5, 9);
    let c = tone([70, 14, 20], [96, 24, 26], wear);
    c = tone(c, [168, 122, 58], max(ring(0.98, 0.05), ring(0.66, 0.03)));
    c = tone(c, [24, 36, 52], ring(0.82, 0.11));
    c = tone(c, [176, 132, 70], star * (0.75 + 0.25 * cos(t * 16)));
    c = tone(c, [160, 116, 60], small);
    return { c: c.map((q) => q * (0.62 + 0.5 * pile) * (0.82 + 0.3 * wear)), h: pile * 0.7 + star * 0.15, r: 0.96, ao: 0.7 + 0.3 * pile };
  });
export const carpet = () =>
  pbr('carpet', 512, 3, (u, v) => {
    const pile = hash(floor(u * 256), floor(v * 256), 5), big = fbm(u, v, 6, 5, 2);
    return { c: tone([74, 70, 66], [112, 104, 92], pile * 0.6 + big * 0.5).map((q) => q * (0.7 + 0.35 * pile)), h: pile, r: 0.97, ao: 0.65 + 0.35 * pile };
  });
// Polished marble slabs with a dark inlay at every fourth joint.
export const marble = () =>
  pbr('marble', 1024, 1.2, (u, v) => {
    const x = u * 4, y = v * 4, i = floor(x), j = floor(y), a = min(x - i, 1 - x + i), b = min(y - j, 1 - y + j), s = hash(i, j, 7), dark = hypot(min(a, 0.5), 0) >= 0 && a + b < 0.24;
    const w = fbm(u + s * 0.37, v + s * 0.61, 4, 6, 3), vein = 1 - step(0, 0.035, abs(noise(u * 6 + w * 3, v * 6 + w * 2, 6, 12) - 0.5)), fine = 1 - step(0, 0.03, abs(noise(u * 14 + w * 5, v * 14, 14, 15) - 0.5));
    let c = tone([206, 198, 184], [168, 158, 146], w * 1.1).map((q) => q * (0.94 + 0.08 * s));
    c = tone(c, [96, 88, 84], vein * 0.6 + fine * 0.3);
    if (dark) c = tone([28, 30, 33], [70, 66, 62], vein * 0.8 + fine * 0.4);
    const joint = step(0.004, 0.011, min(a, b)) * (dark || abs(a + b - 0.24) > 0.008 ? 1 : 0.4);
    return { c: tone([70, 66, 60], c, joint), h: joint * 0.5, r: mix(0.7, 0.13 + 0.14 * w, joint), ao: mix(0.6, 1, joint) };
  });
export const bathTile = () =>
  pbr('bathtile', 512, 2.4, (u, v) => {
    const x = u * 8, y = v * 16, j = floor(y), q = x + (j % 2) * 0.5, i = floor(q), a = min(q - i, 1 - q + i) * 2, b = min(y - j, 1 - y + j), s = hash(cell(q, 8), j, 2), face = step(0.03, 0.1, min(a, b)), dirt = fbm(u, v, 5, 5, 6);
    return { c: tone([92, 88, 80], tone([214, 216, 208], [196, 204, 198], s), face).map((k) => k * (0.86 + 0.2 * dirt)), h: face + 0.05 * s, r: mix(0.9, 0.11 + 0.1 * dirt, face), ao: mix(0.5, 1, face) };
  });
// Book-matched walnut with an open grain and a satin lacquer.
export const veneer = () =>
  pbr('veneer', 1024, 1.6, (u, v) => {
    const w = fbm(u, v, 3, 4, 3), ringed = 0.5 + 0.5 * sin((u * 9 + w * 2.6 + 0.25 * sin(v * 6.283)) * 6.283), fibre = noise(u * 180, v * 9, 180, 4), pore = step(0.8, 0.9, noise(u * 240, v * 15, 240, 8));
    return { c: tone([82, 48, 27], [44, 24, 14], ringed * 0.65 + fibre * 0.35).map((q) => q * (0.85 + 0.25 * w) * (1 - pore * 0.35)), h: 0.4 * fibre - pore * 0.4, r: 0.36 + 0.16 * fibre + pore * 0.2, ao: 1 };
  });
export const planks = () =>
  pbr('planks', 1024, 4, (u, v) => {
    const x = u * 6, i = floor(x), a = min(x - i, 1 - x + i), y = v * 2 + hash(i, 1) * 2, j = floor(y), end = min(y - j, 1 - y + j), s = hash(i, cell(y, 2), 4), gap = step(0.012, 0.03, min(a, end * 5)), grain = noise(u * 160, v * 8 + s * 4, 160, 5), w = fbm(u, v, 6, 4, 3 + 0), scuff = step(0.55, 0.75, fbm(u, v, 12, 4, 11));
    return { c: tone([14, 10, 8], tone([104, 72, 46], [64, 42, 27], s * 0.6 + grain * 0.5), gap).map((q) => q * (0.72 + 0.35 * w) * (1 + scuff * 0.25)), h: gap * (0.6 + 0.12 * s) + grain * 0.12, r: 0.62 + 0.25 * scuff, ao: mix(0.35, 1, gap) };
  });
export const plaster = () =>
  pbr('plaster', 512, 1.5, (u, v) => {
    const a = fbm(u, v, 6, 5, 3), damp_ = step(0.6, 0.78, fbm(u, v, 4, 5, 9));
    return { c: tone([172, 164, 148], [146, 136, 118], a).map((q) => q * (1 - damp_ * 0.22)), h: fbm(u, v, 40, 3, 6) * 0.5, r: 0.94, ao: 1 };
  });
export const linen = () =>
  pbr('linen', 512, 2.4, (u, v) => {
    const a = sin(u * 128 * 6.283), b = sin(v * 128 * 6.283), over = (floor(u * 256) + floor(v * 256)) % 2, k = over ? a : b, f = fbm(u, v, 8, 4, 2);
    return { c: tone([196, 190, 178], [168, 160, 146], f).map((q) => q * (0.9 + 0.08 * k)), h: 0.5 + 0.35 * k, r: 0.93, ao: 0.85 + 0.15 * k };
  });
// Deep-buttoned hide for the club chairs and the headboards.
export const tufted = () =>
  pbr('tufted', 512, 7, (u, v) => {
    const x = u * 4, y = v * 4, a = x + y, b = x - y, p = abs(a - floor(a) - 0.5) * 2, q = abs(b - floor(b) - 0.5) * 2, puff = Math.sqrt(max(0, 1 - max(p, q) ** 3)), button = step(0.16, 0.1, hypot(1 - p, 1 - q)), grain = noise(u * 96, v * 96, 96, 4);
    return { c: tone([46, 22, 18], [84, 38, 28], puff * 0.8 + grain * 0.2).map((k) => k * (1 - button * 0.35)), h: puff * 0.9 + button * 0.4 + grain * 0.04, r: 0.4 + 0.2 * grain, ao: 0.35 + 0.65 * puff };
  });
export const pegboard = () =>
  pbr('pegboard', 512, 5, (u, v) => {
    const x = u * 16, y = v * 16, d = hypot(x - floor(x) - 0.5, y - floor(y) - 0.5), hole = step(0.15, 0.11, d), f = fbm(u, v, 24, 4, 3), stain = fbm(u, v, 4, 5, 8);
    return { c: tone([96, 76, 52], [70, 53, 36], f).map((q) => q * (0.75 + 0.4 * stain) * (1 - hole * 0.92)), h: 1 - hole + f * 0.05, r: 0.88, ao: 1 - hole * 0.7 };
  });
