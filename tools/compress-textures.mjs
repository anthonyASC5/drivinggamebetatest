// Turns source images into the KTX2 sets under assets/textures.
//
//   node tools/compress-textures.mjs scans  <folder of Poly Haven downloads>
//   node tools/compress-textures.mjs baked  <folder written by bake-textures.mjs>
//   node tools/compress-textures.mjs road
//
// Needs `ktx2-encoder` (npm) and ffmpeg. Scans are packed as colour, normal and
// occlusion/roughness/height; every file carries its full mip chain.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker, isMainThread, workerData } from 'node:worker_threads';
import os from 'node:os';

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '../assets/textures');
const probe = (f) => execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f]).toString().trim().split(',').map(Number);
function pixels(f) {
  const [width, height] = probe(f);
  return { width, height, data: new Uint8Array(execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 2 ** 30 })) };
}
async function encode(name, image, { srgb = false, normal = false, fine = false, flip = false }) {
  // KTX_MODULES names a folder with its own node_modules, to keep this project free of one.
  const { encodeToKTX2 } = await import(process.env.KTX_MODULES ? pathToFileURL(path.join(process.env.KTX_MODULES, 'node_modules/ktx2-encoder/dist/node/index.js')).href : 'ktx2-encoder');
  const file = await encodeToKTX2(new Uint8Array(1), {
    imageDecoder: async () => image, isUASTC: fine, isKTX2File: true, isYFlip: flip, generateMipmap: true, isPerceptual: srgb, isSetKTX2SRGBTransferFunc: srgb, isNormalMap: normal && !fine,
    needSupercompression: fine, enableRDO: fine, rdoQualityLevel: 1.5, uastcLDRQualityLevel: 1, qualityLevel: normal ? 235 : 190, compressionLevel: 1,
  });
  fs.writeFileSync(path.join(out, name + '.ktx2'), file);
  console.log(name, image.width, (file.length / 1e6).toFixed(2) + ' MB');
}
// Which scans go where, and which maps deserve the finer format.
export const scans = {
  asphalt_02: ['asphalt', true], concrete_pavement: ['paving', false], concrete_wall_006: ['concrete', false], concrete_moss: ['mossy', false], damaged_concrete_floor: ['slab', false], metal_plate: ['tread', false], rust_coarse_01: ['rust', false],
};
async function scan(folder, asset) {
  const [key, fine] = scans[asset], at = (m) => pixels(path.join(folder, `${asset}-${m}.jpg`));
  await encode(key + '-c', at('Diffuse'), { srgb: true, flip: true });
  let normal = at('nor_gl');
  if (normal.width > 2048) normal = halve(normal);
  await encode(key + '-n', normal, { normal: true, fine, flip: true });
  let arm = at('arm'), high = at('Displacement');
  if (arm.width > 2048) [arm, high] = [halve(arm), halve(high)];
  for (let i = 0; i < arm.data.length; i += 4) arm.data[i + 2] = high.data[i];
  await encode(key + '-o', arm, { flip: true });
}
function halve({ width, height, data }) {
  const w = width / 2, h = height / 2, d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 4; k++) {
    const a = (y * 2 * width + x * 2) * 4 + k, b = a + width * 4;
    d[(y * w + x) * 4 + k] = (data[a] + data[a + 4] + data[b] + data[b + 4] + 2) >> 2;
  }
  return { width: w, height: h, data: d };
}
// Wear for a stretch of carriageway 30 m wide and 60 m long, x across, y along.
// r: lie of the land, where water collects. g: pothole depth. b: cracks and tar
// joints. a: rubber laid down by tyres.
async function road() {
  const n = 2048, W = 30, L = 60, { sin, cos, hypot, exp, max, min, floor, abs, atan2, PI } = Math;
  let seed = 7;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const lattice = Float32Array.from({ length: 65536 }, rand), smooth = (t) => t * t * (3 - 2 * t);
  const noise = (x, y, px, py, s) => {
    const i = floor(x), j = floor(y), u = smooth(x - i), v = smooth(y - j), q = (a, b) => lattice[(((a % px) + px) % px) + (((b % py) + py) % py) * 256 + s * 977 & 65535];
    return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v;
  };
  const fbm = (x, y, cx, cy, oct, s) => { let r = 0, a = 0.5, t = 0; for (let o = 0; o < oct; o++, a *= 0.5, cx *= 2, cy *= 2) (r += a * noise(x * cx, y * cy, cx, cy, s + o)), (t += a); return r / t; };
  const land = new Float32Array(n * n), hole = new Float32Array(n * n), crack = new Float32Array(n * n), tyre = new Float32Array(n * n);
  const dab = (map, x, y, r, f) => {
    const rx = r / W * n, ry = r / L * n, cx = x / W * n, cy = y / L * n;
    for (let j = floor(cy - ry); j <= cy + ry; j++) for (let i = floor(cx - rx); i <= cx + rx; i++) {
      const d = hypot((i - cx) / rx, (j - cy) / ry);
      if (d < 1) { const k = ((i % n) + n) % n + (((j % n) + n) % n) * n; map[k] = max(map[k], f(d, atan2(j - cy, i - cx), k)); }
    }
  };
  const holes = Array.from({ length: 15 }, () => [4.6 + rand() * 20.8, rand() * L, 0.22 + rand() ** 2 * 0.62, rand() * 9]);
  for (const [x, y, r, s] of holes) dab(hole, x, y, r * 1.5, (d, a) => { const edge = 0.62 + 0.1 * sin(a * 3 + s) + 0.07 * sin(a * 7 + s * 3) + 0.04 * sin(a * 13 + s); return smooth(min(1, max(0, (edge - d) / 0.16))) * (0.7 + 0.3 * smooth(max(0, 1 - d / edge))); });
  // Fissures wander along the road and fork; alligator cracking rings each hole.
  const walk = (x, y, a, steps, w, wander) => {
    for (let k = 0; k < steps; k++) {
      a += (rand() - 0.5) * wander;
      x += cos(a) * 0.02; y += sin(a) * 0.02;
      dab(crack, x, y, w, (d) => (1 - d) * (0.65 + 0.35 * rand()));
      if (rand() < 0.004) walk(x, y, a + (rand() < 0.5 ? 1 : -1) * (0.5 + rand()), steps * 0.35, w * 0.8, wander);
    }
  };
  for (let i = 0; i < 16; i++) walk(rand() * W, rand() * L, PI / 2 * (i % 4 ? 1 : 0) + (rand() - 0.5), 260 + rand() * 700, 0.034, 0.5);
  for (const [x, y, r] of holes) for (let i = 0; i < 7; i++) { const a = rand() * 6.28; walk(x + cos(a) * r, y + sin(a) * r, a + (rand() - 0.5) * 2, 20 + rand() * 55, 0.028, 0.9); }
  // Skids: paired bands that swerve and fade.
  for (let i = 0; i < 9; i++) {
    let x = 6 + rand() * 18, y = rand() * L, a = PI / 2 + (rand() - 0.5) * 0.12, bend = (rand() - 0.5) * 0.006, len = 250 + rand() * 500;
    for (let k = 0; k < len; k++) {
      a += bend * smooth(k / len); x += cos(a) * 0.022; y += sin(a) * 0.022;
      const s = sin(PI * min(1, k / len * 1.15 + 0.02)) * (0.6 + 0.4 * rand());
      for (const e of [-0.78, 0.78]) dab(tyre, x + e * sin(a), y - e * cos(a), 0.11, (d) => (d < 0.8 ? 1 : 0.4) * s * 0.9);
    }
  }
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = x + y * n, u = x / n, v = y / n, m = u * W - W / 2;
    // Wheel paths have sunk a little, and the crown sheds water to the gutters.
    const ruts = [2.6, 7.4].reduce((s, c) => s + [-0.86, 0.86].reduce((q, e) => q + exp(-(((abs(m) - c - e) / 0.34) ** 2)), 0), 0), gutter = smooth(min(1, max(0, (abs(m) - 8.8) / 2)));
    const lie = 0.62 * fbm(u, v, 5, 10, 5, 1) + 0.38 * fbm(u, v, 17, 34, 3, 9) - 0.045 * ruts - 0.1 * gutter;
    land[i] = lie;
    const j = i * 4, w = fbm(u, v, 40, 80, 3, 20);
    data[j] = 255 * min(1, max(0, (lie - 0.2) / 0.6));
    data[j + 1] = 255 * min(1, hole[i] * (0.86 + 0.28 * w));
    data[j + 2] = 255 * crack[i];
    data[j + 3] = 255 * min(1, max(tyre[i], ruts * 0.3 * (0.5 + w)) );
  }
  await encode('wear', { width: n, height: n, data }, { fine: true });
}
async function run([kind, folder, item]) {
  if (kind === 'road') return road();
  if (kind === 'scans') return scan(folder, item);
  const slot = item.match(/-(.)\.webp$/)?.[1] ?? item.match(/-(.)\.png$/)[1];
  await encode(item.replace(/\.\w+$/, ''), pixels(path.join(folder, item)), { srgb: slot === 'c' || slot === 'e', normal: slot === 'n' });
}
if (!isMainThread) await run(workerData);
else {
  const [kind, folder, only] = process.argv.slice(2);
  const jobs = kind === 'road' ? [[kind]] : kind === 'scans' ? Object.keys(scans).map((a) => [kind, folder, a]) : fs.readdirSync(folder).filter((f) => /\.(webp|png)$/.test(f)).map((f) => [kind, folder, f]);
  const todo = jobs.filter((j) => !only || j[2] === only);
  await Promise.all(Array.from({ length: Math.min(todo.length, Math.max(1, os.cpus().length - 4)) }, async () => {
    while (todo.length) {
      const job = todo.shift();
      await new Promise((ok, no) => new Worker(fileURLToPath(import.meta.url), { workerData: job }).on('exit', ok).on('error', no));
    }
  }));
}
