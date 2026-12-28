// Converts the source models in "online models/" into game-ready GLBs.
//   npm i --no-save three@0.174.0 @gltf-transform/core@4 @gltf-transform/functions@4 \
//     @gltf-transform/extensions@4 meshoptimizer
//   node tools/convert-models.mjs [name ...]
// Output is in metres, Y up, facing -Z, centred in X/Z with tyres on Y=0.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { parse3ds } from './tds.mjs';

const home = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(home, 'online models');
// Named surface classes. The game looks these up to repaint, light and swap parts.
const surfaces = {
  Paint: [[0.6, 0.6, 0.6], 0.3, 0.4],
  Trim: [[0.02, 0.022, 0.025], 0.6, 0.1],
  Chrome: [[0.6, 0.62, 0.65], 0.2, 0.9],
  Interior: [[0.045, 0.043, 0.042], 0.85, 0],
  Rubber: [[0.018, 0.018, 0.02], 0.95, 0],
  Rim: [[0.55, 0.56, 0.6], 0.28, 0.75],
  Glass: [[0.05, 0.065, 0.075], 0.08, 0.3, 0.55],
  Head: [[0.9, 0.93, 1], 0.2, 0],
  Tail: [[0.5, 0.01, 0.01], 0.3, 0],
  Blue: [[0.02, 0.09, 0.9], 0.3, 0],
  Red: [[0.8, 0.02, 0.02], 0.3, 0],
  Amber: [[0.9, 0.35, 0.02], 0.3, 0],
  White: [[0.75, 0.75, 0.72], 0.5, 0],
  Wood: [[0.27, 0.095, 0.035], 0.5, 0],
  Steel: [[0.075, 0.08, 0.09], 0.4, 0.7],
  Olive: [[0.1, 0.12, 0.065], 0.6, 0.2],
  Brass: [[0.55, 0.36, 0.1], 0.3, 0.8],
  Stucco: [[0.42, 0.36, 0.3], 0.95, 0],
  Concrete: [[0.36, 0.35, 0.33], 0.95, 0],
  Ceramic: [[0.55, 0.53, 0.5], 0.8, 0],
};

const wheelSet = (list) => (x, y, z) =>
  list.find(([, cx, cy, cz, r, w]) => Math.abs(x - cx) < w && Math.hypot(y - cy, z - cz) < r)?.[0];
const axles = (track, y, front, rear, r, w = 0.24) =>
  [
    ['FL', -1, front],
    ['FR', 1, front],
    ['RL', -1, rear],
    ['RR', 1, rear],
  ].map(([id, side, z]) => ['Wheel_' + id, side * track, y, z, r, w]);

// Shared rules for the two Octavias, whose panels are separate objects.
function octavia(police) {
  return {
    out: police ? 'cars/police' : 'cars/taxi',
    file: police ? 'cab/CZ-POLICIE.3ds' : 'cab/Car skoda-octavia-police N311013.3DS',
    forward: [0, -1, 0],
    length: 4.57,
    wheels: axles(0.768, 0.325, -1.342, 1.19, 0.345),
    budget: 16000,
    classify({ mat, obj, c }) {
      if (/^PNEU/.test(mat)) return 'Rubber';
      if (/^ALU/.test(mat)) return 'Rim';
      if (/^flash|^giro/.test(obj)) {
        if (!/lass|íåïð/.test(mat)) return 'Chrome';
        return police ? 'Blue' : 'Amber';
      }
      if (/^coque/.test(obj)) return police ? 'Blue' : 'Amber';
      if (/^GlassRed/.test(mat)) return 'Tail';
      if (/^GlassClear$/.test(mat)) return 'Tail';
      if (/^GlassOPT|^alu OPT/.test(mat)) return c[2] < -1.7 ? 'Head' : 'Chrome';
      if (/^VITRES/.test(obj)) return 'Glass';
      if (/^INTER/.test(obj)) return 'Interior';
      if (/^Chrome|^VERLOG/.test(mat)) return 'Chrome';
      if (/^IMAT$/.test(mat)) return 'White';
      if (/^(TINT|CTD|CTG|capot|coffre|Ceram)/.test(mat)) return 'Paint';
      return 'Trim';
    },
    part({ obj, c }) {
      if (/^parechoc/.test(obj) && Math.abs(c[2]) > 1.55) return c[2] < 0 ? 'FrontBumper' : 'RearBumper';
      if (/^(IMAT AV|IMATAR)/.test(obj)) return c[2] < 0 ? 'FrontBumper' : 'Body';
      if (/^CAPOT/.test(obj)) return 'Hood';
      if (/^MIROR/.test(obj) && Math.abs(c[0]) > 0.5) return 'Mirrors';
      if (/^(base|centre|coque|flash|giro|Arc)/.test(obj)) return 'Lightbar';
      if (/^VITRES/.test(obj) && c[0] < -0.5 && c[2] < 0.2 && c[2] > -0.65) return 'DriverGlass';
    },
  };
}

const models = {
  s3: {
    out: 'cars/audi-s3',
    file: 'audi starter car/Audi_S3.3DS',
    forward: [0, 1, 0],
    wheels: axles(0.77, 0.334, -1.25, 1.36, 0.345),
    budget: 42000,
    // This wheel was exported at the origin instead of on its axle.
    shift: { S3_FLWHEEL: [-0.768, 1.241, 0] },
    classify({ mat, c }) {
      if (/^PAINT$/.test(mat)) return 'Paint';
      if (/WINDOWS|GLASS_BLACK/.test(mat)) return 'Glass';
      if (/TIRES/.test(mat)) return 'Rubber';
      if (/^RIM/.test(mat)) return 'Rim';
      if (/^Glass$/.test(mat)) return 'Head';
      if (/^s3main/.test(mat))
        return c[2] > 1.4 && Math.abs(c[0]) > 0.42 && c[1] > 0.6 ? 'Tail' : 'Trim';
      if (/PLATE|bdge/.test(mat)) return 'White';
      if (/^CHROME/.test(mat)) return 'Chrome';
      if (/^INTERIOR|BLACK1/.test(mat)) return 'Interior';
      return 'Trim';
    },
    cuts: [[2, -1.72], [2, 1.72], [1, 0.6], [2, -1.93], [2, -0.86], [0, -0.6], [0, 0.6]],
    part({ mat, c, up }) {
      if (mat === 'PAINT' && up > 0.7 && c[2] > -1.93 && c[2] < -0.86 && Math.abs(c[0]) < 0.6 && c[1] > 0.7) return 'Hood';
      if (/WINDOWS|GLASS_BLACK/.test(mat) && c[0] < -0.52 && c[2] > -0.75 && c[2] < 0.5) return 'DriverGlass';
      if (/INTER|BLACK1/.test(mat)) return;
      if (Math.abs(c[0]) > 0.865 && c[1] > 0.86 && c[1] < 1.15 && c[2] < -0.2 && c[2] > -0.8) return 'Mirrors';
      if (c[2] < -1.72 && c[1] < 0.6) return 'FrontBumper';
      if (c[2] > 1.72 && c[1] < 0.6) return 'RearBumper';
    },
  },
  r8: {
    out: 'cars/audi-r8',
    file: 'audir8/Audi R8 2008 Car N191223.3ds',
    forward: [0, -1, 0],
    length: 4.43,
    wheels: axles(0.78, 0.32, -1.21, 1.43, 0.345),
    budget: 70000,
    classify({ mat, c }) {
      if (/Carpaint/.test(mat)) return 'Paint';
      if (/Lamp/.test(mat)) return c[2] > 0 ? 'Tail' : 'Head';
      if (/Tire/.test(mat)) return 'Rubber';
      if (/^Metal/.test(mat)) return 'Rim';
      if (/Glass/.test(mat)) return 'Glass';
      if (/Number/.test(mat)) return 'White';
      if (/Chrome|Mirror/.test(mat)) return 'Chrome';
      if (/Plastic/.test(mat)) return c[1] > 0.45 && Math.abs(c[2]) < 1.2 ? 'Interior' : 'Trim';
      return 'Trim';
    },
    cuts: [[2, -1.78], [2, 1.86], [1, 0.58], [2, -1.86], [2, -0.98], [0, -0.52], [0, 0.52]],
    part({ mat, obj, c, up }) {
      if (/Carpaint/.test(mat) && up > 0.7 && c[2] > -1.86 && c[2] < -0.98 && Math.abs(c[0]) < 0.52 && c[1] > 0.58)
        return 'Hood';
      if (/Glass/.test(mat) && c[0] < -0.55 && c[2] > -0.7 && c[2] < 0.35) return 'DriverGlass';
      if (Math.abs(c[0]) > 0.93 && c[1] > 0.78 && c[2] < 0 && c[2] > -0.8) return 'Mirrors';
      if (/seat|steer|Panel|Screen|Metal|Tire/.test(obj + mat)) return;
      if (c[2] < -1.78 && c[1] < 0.58) return 'FrontBumper';
      if (c[2] > 1.86 && c[1] < 0.58) return 'RearBumper';
    },
  },
  countach: {
    out: 'cars/countach',
    file: 'nice lambo 2/Car 21.3ds',
    forward: [1, 0, 0],
    length: 4.14,
    wheels: axles(0.82, 0.309, -1.08, 1.297, 0.325, 0.3),
    budget: 16000,
    classify({ n, c, size }) {
      const [x, y, z] = c;
      if (Math.abs(x) > 0.6 && y < 0.65 && (Math.abs(z + 1.08) < 0.33 || Math.abs(z - 1.297) < 0.33)) {
        if (n === 252) return 'Rubber';
        if (n === 693 || n === 135 || n === 18) return 'Rim';
      }
      if (n === 125 || (n <= 10 && n >= 6 && y > 0.7 && z < 0.7 && Math.abs(z) < 0.95)) return 'Glass';
      if (n === 10 && z > 1.98) return 'Tail';
      if (n === 10 && z < -1.6) return 'Head';
      if (n === 228 || n === 84 || n === 24 || n === 44 || n === 2) return 'Trim';
      if (n === 154 || n === 96 || n === 48) return 'Chrome';
      if (n > 5000 || n === 104 || n === 52 || (n === 12 && z > 1.4)) return 'Paint';
      return 'Interior';
    },
    cuts: [[2, -1.76], [2, 1.93], [1, 0.46], [1, 0.5], [2, -1.7], [2, -1.05], [0, -0.55], [0, 0.55]],
    part({ n, c, up }) {
      if (n > 5000 && up > 0.8 && c[2] > -1.7 && c[2] < -1.05 && Math.abs(c[0]) < 0.55 && c[1] > 0.45) return 'Hood';
      if ((n === 104 || n === 52 || n === 12) && c[2] > 1.3) return 'Spoiler';
      if (n === 10 && c[0] < -0.5 && c[1] > 0.7 && c[2] < 0.7) return 'DriverGlass';
      if (n === 9 && c[0] < -0.5 && c[2] < 0.7) return 'DriverGlass';
      if (c[2] < -1.76 && c[1] < 0.46 && n > 200) return 'FrontBumper';
      if (n > 5000 && c[2] > 1.93 && c[1] < 0.5) return 'RearBumper';
    },
  },
  tahoe: {
    out: 'cars/tahoe',
    file: 'undercovercopcartoloot/Car_tahoe.3DS',
    forward: [0, -1, 0],
    length: 5.13,
    wheels: axles(0.94, 0.43, -1.637, 1.42, 0.45, 0.3),
    budget: 26000,
    classify({ mat, obj, c, n }) {
      if (/_5$/.test(obj)) return 'Rubber';
      if (/_6$/.test(obj)) return 'Rim';
      if (/^07/.test(mat)) return 'Glass';
      if (/^02/.test(mat)) return c[2] > 0 ? 'Tail' : 'Head';
      if (/Call_[34]$/.test(obj)) return 'Interior';
      if (/Call(45|1[0-6])$/.test(obj)) return n < 200 && n !== 110 && n !== 102 ? 'Trim' : 'Paint';
      return 'Trim';
    },
    part({ mat, obj, c }) {
      if (/^07/.test(mat) && c[0] < -0.7 && c[2] < 0.1) return 'DriverGlass';
      if (/Call11$/.test(obj)) return 'FrontBumper';
      if (/Call12$/.test(obj)) return 'RearBumper';
      if (/Call10$/.test(obj)) return 'Hood';
      if (Math.abs(c[0]) > 0.96 && c[1] > 1.24 && c[1] < 1.5 && c[2] < -0.5) return 'Mirrors';
    },
  },
  police: octavia(true),
  taxi: octavia(false),
  firetruck: {
    out: 'cars/firetruck',
    file: 'firetruck/Silver Eagle.3DS',
    forward: [1, 0, 0],
    length: 9.6,
    wheels: [
      ['Wheel_FL', -1.03, 0.451, -2.81, 0.47, 0.32],
      ['Wheel_FR', 1.03, 0.451, -2.81, 0.47, 0.32],
      ['Wheel_RL', -0.95, 0.451, 1.26, 0.47, 0.5],
      ['Wheel_RR', 0.95, 0.451, 1.26, 0.47, 0.5],
      ['Wheel_RL2', -0.95, 0.451, 2.29, 0.47, 0.5],
      ['Wheel_RR2', 0.95, 0.451, 2.29, 0.47, 0.5],
    ],
    budget: 46000,
    classify({ mat, c }) {
      if (/^Paving/.test(mat)) return c[1] < 0.92 ? 'Rubber' : 'Trim';
      if (/^Surface-Paint/.test(mat)) return 'Paint';
      if (/White|Plaster/.test(mat)) return 'White';
      if (/^Glass$/.test(mat)) return 'Glass';
      if (/Glass-Lamp/.test(mat)) return c[2] < -4 ? 'Head' : c[1] > 2.2 ? 'Red' : c[2] > 4 ? 'Tail' : 'Amber';
      if (/Brass|Copper/.test(mat)) return 'Brass';
      if (/^C09/.test(mat)) return 'Chrome';
      if (/Roof|MATERIAL97/.test(mat)) return 'Trim';
      if (/Carpet/.test(mat)) return 'Interior';
      return 'Chrome';
    },
    part({ c }) {
      if (c[2] < -4.25 && c[1] < 0.95) return 'FrontBumper';
      if (c[0] < -1.2 && c[1] > 1.5 && c[2] < -3 && c[1] < 2.2) return 'DriverGlass';
    },
  },
  ak47: {
    out: 'weapons/ak47',
    file: 'ak47/Gun AK-47 N120411.3DS',
    forward: [0, 1, 0],
    up: [1, 0, 0],
    scale: 0.02245,
    origin: [9.9, 18.7, 0.82],
    budget: 13000,
    classify: ({ mat }) => (/orange/.test(mat) ? 'Wood' : /^04/.test(mat) ? 'Chrome' : 'Steel'),
  },
  m4: {
    out: 'weapons/m4',
    file: 'assualtrifle/Gun M4 N221112.3DS',
    forward: [0.762, 0.647, 0],
    up: [-0.647, 0.762, 0],
    scale: 0.0195,
    origin: [-2.6, -4.6, 1.67],
    budget: 20000,
    classify: ({ obj }) => (obj === 'sub02' ? 'Trim' : 'Steel'),
  },
  lmg: {
    out: 'weapons/lmg',
    file: 'lmg/Gun N270211.3DS',
    forward: [0, -1, 0],
    scale: 0.0034,
    origin: [-32.2, 92, 56],
    budget: 18000,
    // Leave the tripod and floor crate behind. Keep the first rounds of the belt.
    keep: ({ obj, raw }) => /HP_50Cal(Bo|Ba|2[89]|3\d)/.test(obj) || (/HP_50Cal(Pa|P[0-4])/.test(obj) && raw[2] > 58),
    classify: ({ obj, mat }) => (/Cal(Pa|P\d)/.test(obj) ? 'Brass' : /Black/.test(mat) ? 'Steel' : 'Trim'),
  },
  revolver: {
    out: 'weapons/revolver',
    file: 'desert eagle/Gan Taurus Raging Bull N231019.3ds',
    texture: 'desert eagle/GFX.jpg',
    forward: [0, -1, 0],
    scale: 0.00145,
    origin: [0, 70, -8],
    classify: () => 'Skin',
  },
  hotel: {
    out: 'buildings/hotel',
    file: 'hotel/Building italian social housing 70s N030822/Building italian social housing 70s N030822.3ds',
    forward: [0, -1, 0],
    scale: 0.001,
    // Door handles are half of the source mesh and cannot be seen at street scale.
    keep: ({ obj, raw }) =>
      !/^maniglia/.test(obj) &&
      // Open the lobby doorway on the street side, below the transom.
      !(raw[1] > 7150 && raw[0] > 700 && raw[0] < 2950 && raw[2] > -17550 && raw[2] < -15000),
    classify: ({ mat }) =>
      ({ Glass_lamp: 'Head', Steel: 'Chrome', Chrome: 'Chrome', Glass_mat: 'Glass', Glass: 'Glass' })[mat] ?? mat,
  },
};

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function weld(p, count, grid) {
  const seen = new Map(),
    ids = new Uint32Array(count);
  for (let i = 0; i < count; i++) {
    const k = `${Math.round(p[i * 3] / grid)},${Math.round(p[i * 3 + 1] / grid)},${Math.round(p[i * 3 + 2] / grid)}`;
    if (!seen.has(k)) seen.set(k, i);
    ids[i] = seen.get(k);
  }
  return ids;
}
// Triangles grouped by shared vertices, so loose parts can be named separately.
function components(o, ids) {
  const parent = Uint32Array.from(ids, (_, i) => i);
  const find = (i) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  for (let i = 0; i < o.faces.length; i += 3) {
    const a = find(ids[o.faces[i]]);
    parent[find(ids[o.faces[i + 1]])] = a;
    parent[find(ids[o.faces[i + 2]])] = a;
  }
  return Array.from({ length: o.faces.length / 3 }, (_, i) => find(ids[o.faces[i * 3]]));
}

// Cut one triangle by an axis-aligned plane.
function slice(t, axis, at) {
  const side = t.map((v) => v[axis] - at);
  if (side.every((d) => d >= -1e-5) || side.every((d) => d <= 1e-5)) return [t];
  const parts = [[], []];
  for (let i = 0; i < 3; i++) {
    const a = t[i],
      b = t[(i + 1) % 3],
      da = side[i],
      db = side[(i + 1) % 3];
    if (da >= 0) parts[0].push(a);
    if (da <= 0) parts[1].push(a);
    if (da * db < 0) {
      // Interpolate from the same end for both neighbours to keep edges watertight.
      const [p, q, dp, dq] = da > 0 ? [a, b, da, db] : [b, a, db, da];
      const m = p.map((v, k) => v + ((q[k] - v) * dp) / (dp - dq));
      parts[0].push(m);
      parts[1].push(m);
    }
  }
  return parts.flatMap((v) => v.slice(2).map((_, i) => [v[0], v[i + 1], v[i + 2]]));
}

function gather(def) {
  const { objs } = parse3ds(path.join(source, def.file));
  const f = def.forward,
    u = def.up ?? [0, 0, 1],
    r = cross(f, u);
  const turn = (p) => [dot(p, r), dot(p, u), -dot(p, f)];
  const lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  for (const o of objs) {
    const shift = def.shift?.[o.name];
    if (shift) o.pos = o.pos.map((v, i) => v + shift[i % 3]);
    o.turned = new Float32Array(o.pos.length);
    for (let i = 0; i < o.pos.length; i += 3) o.turned.set(turn(o.pos.subarray(i, i + 3)), i);
    for (const i of o.faces)
      for (let a = 0; a < 3; a++) {
        const v = o.turned[i * 3 + a];
        lo[a] = Math.min(lo[a], v);
        hi[a] = Math.max(hi[a], v);
      }
  }
  const scale = def.scale ?? (def.length ? def.length / (hi[2] - lo[2]) : 1);
  const origin = def.origin ? turn(def.origin) : [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2];
  const groups = new Map();
  for (const o of objs) {
    const count = o.pos.length / 3;
    const p = o.turned.map((v, i) => (v - origin[i % 3]) * scale);
    const comp = components(o, weld(p, count, 2e-4));
    const info = new Map();
    comp.forEach((id, i) => {
      if (!info.has(id)) info.set(id, { n: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] });
      const c = info.get(id);
      c.n++;
      for (let k = 0; k < 3; k++)
        for (let a = 0; a < 3; a++) {
          const v = p[o.faces[i * 3 + k] * 3 + a];
          c.lo[a] = Math.min(c.lo[a], v);
          c.hi[a] = Math.max(c.hi[a], v);
        }
    });
    const wheelAt = def.wheels && wheelSet(def.wheels);
    comp.forEach((id, i) => {
      const { n, lo, hi } = info.get(id),
        tri = [0, 1, 2].map((k) => o.faces[i * 3 + k]);
      const mid = (src) => [0, 1, 2].map((a) => (src[tri[0] * 3 + a] + src[tri[1] * 3 + a] + src[tri[2] * 3 + a]) / 3);
      const base = { mat: o.fm[i], obj: o.name, n, size: hi.map((v, a) => v - lo[a]) };
      if (def.keep && !def.keep({ ...base, raw: mid(o.pos) })) return;
      const centre = lo.map((v, a) => (v + hi[a]) / 2),
        c = mid(p);
      const e1 = [0, 1, 2].map((a) => p[tri[1] * 3 + a] - p[tri[0] * 3 + a]),
        e2 = [0, 1, 2].map((a) => p[tri[2] * 3 + a] - p[tri[0] * 3 + a]),
        face = cross(e1, e2);
      const up = Math.abs(face[1]) / (Math.hypot(...face) || 1);
      const surface = def.classify({ ...base, c: def.file.includes('Car 21') || /tahoe|Tahoe/.test(def.file) ? centre : c });
      let node = 'Body';
      // A component belongs to a wheel only when its whole extent fits inside it.
      const w = wheelAt?.(...centre),
        spec = w && def.wheels.find(([k]) => k === w);
      if (spec && Math.max(...[1, 2].map((a) => base.size[a])) < spec[4] * 2.1 && base.size[0] < 0.75) node = w;
      else if (def.cuts) {
        // Slice along panel lines so removable parts end on clean edges.
        let pieces = [tri.map((v) => [p[v * 3], p[v * 3 + 1], p[v * 3 + 2]])];
        for (const [axis, at] of def.cuts) pieces = pieces.flatMap((t) => slice(t, axis, at));
        for (const t of pieces) {
          const middle = [0, 1, 2].map((a) => (t[0][a] + t[1][a] + t[2][a]) / 3);
          const id = (def.part({ ...base, c: middle, up }) ?? 'Body') + '|' + surface;
          if (!groups.has(id)) groups.set(id, { p: [], uv: [] });
          groups.get(id).p.push(...t.flat());
        }
        return;
      } else if (def.part) node = def.part({ ...base, c, up }) ?? 'Body';
      const key = node + '|' + surface;
      if (!groups.has(key)) groups.set(key, { p: [], uv: [] });
      const g = groups.get(key);
      for (const v of tri) {
        g.p.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]);
        if (def.texture) g.uv.push(o.uv[v * 2], 1 - o.uv[v * 2 + 1]);
      }
    });
  }
  return groups;
}

// Average face normals only across edges flatter than the crease angle.
function shade(p, crease = 0.76) {
  const count = p.length / 3,
    ids = weld(p, count, 1e-4),
    faces = new Float32Array(p.length / 3),
    at = new Map(),
    out = new Float32Array(p.length);
  for (let i = 0; i < count; i += 3) {
    const v = (k) => p.subarray((i + k) * 3, (i + k) * 3 + 3);
    const [a, b, c] = [v(0), v(1), v(2)];
    const n = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
    faces.set(n, i);
    for (let k = 0; k < 3; k++) {
      if (!at.has(ids[i + k])) at.set(ids[i + k], []);
      at.get(ids[i + k]).push(i);
    }
  }
  for (let i = 0; i < count; i++) {
    const f = i - (i % 3),
      own = faces.subarray(f, f + 3),
      len = Math.hypot(...own) || 1,
      sum = [0, 0, 0];
    for (const j of at.get(ids[i])) {
      const n = faces.subarray(j, j + 3),
        l = Math.hypot(...n) || 1;
      if (dot(own, n) / (len * l) > crease) for (let a = 0; a < 3; a++) sum[a] += n[a];
    }
    const l = Math.hypot(...sum) || 1;
    out.set(
      sum.map((v) => v / l),
      i * 3,
    );
  }
  return out;
}

function reduce(p, ratio, locked) {
  const count = p.length / 3;
  if (ratio >= 1 || count < 600) return Float32Array.from(p);
  const soup = Float32Array.from(p),
    first = weld(soup, count, 2e-4),
    slots = new Map(),
    points = [];
  const index = Uint32Array.from(first, (v) => {
    if (!slots.has(v)) {
      slots.set(v, slots.size);
      points.push(soup[v * 3], soup[v * 3 + 1], soup[v * 3 + 2]);
    }
    return slots.get(v);
  });
  const flat = new Float32Array(points);
  const target = Math.max(300, Math.floor((count * ratio) / 3) * 3);
  const [next] = MeshoptSimplifier.simplify(index, flat, 3, target, 0.012, locked ? ['ErrorAbsolute', 'LockBorder'] : ['ErrorAbsolute']);
  const out = new Float32Array(next.length * 3);
  next.forEach((v, i) => out.set(flat.subarray(v * 3, v * 3 + 3), i * 3));
  return out;
}

async function convert(name) {
  const def = models[name],
    groups = gather(def);
  let total = 0,
    kept = 0;
  for (const { p } of groups.values()) total += p.length / 9;
  const ratio = (def.budget ?? Infinity) / total;
  const doc = new Document(),
    buffer = doc.createBuffer(),
    scene = doc.createScene(),
    root = doc.createNode(name);
  scene.addChild(root);
  const nodes = new Map(),
    materials = new Map();
  for (const [key, { p, uv }] of [...groups].sort()) {
    const [node, surface] = key.split('|');
    if (!nodes.has(node)) {
      const n = doc.createNode(node),
        spec = def.wheels?.find(([k]) => k === node);
      if (spec) n.setTranslation([spec[1], spec[2], spec[3]]);
      root.addChild(n);
      nodes.set(node, { n, pivot: n.getTranslation() });
    }
    if (!materials.has(surface)) {
      const m = doc.createMaterial(surface).setDoubleSided(true);
      if (def.texture) {
        const image = doc
          .createTexture('skin')
          .setImage(fs.readFileSync(path.join(source, def.texture)))
          .setMimeType('image/jpeg');
        m.setBaseColorTexture(image).setRoughnessFactor(0.4).setMetallicFactor(0.4);
      } else {
        const [color, roughness, metalness, alpha = 1] = surfaces[surface];
        m.setBaseColorFactor([...color, alpha]).setRoughnessFactor(roughness).setMetallicFactor(metalness);
        if (alpha < 1) m.setAlphaMode('BLEND');
      }
      materials.set(surface, m);
    }
    const flat = def.texture ? Float32Array.from(p) : reduce(p, ratio, def.cuts && surface === 'Paint');
    if (!flat.length) continue;
    kept += flat.length / 9;
    const normals = shade(flat),
      { n, pivot } = nodes.get(node);
    for (let i = 0; i < flat.length; i++) flat[i] -= pivot[i % 3];
    // Index identical corners before writing.
    const seen = new Map(),
      index = [],
      P = [],
      N = [],
      U = [];
    for (let i = 0; i < flat.length / 3; i++) {
      const q = [...flat.subarray(i * 3, i * 3 + 3)],
        m = [...normals.subarray(i * 3, i * 3 + 3)],
        t = def.texture ? uv.slice(i * 2, i * 2 + 2) : [];
      const k = [...q.map((v) => Math.round(v * 2e4)), ...m.map((v) => Math.round(v * 60)), ...t].join();
      if (!seen.has(k)) {
        seen.set(k, P.length / 3);
        P.push(...q);
        N.push(...m);
        U.push(...t);
      }
      index.push(seen.get(k));
    }
    const accessor = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
    const prim = doc
      .createPrimitive()
      .setMaterial(materials.get(surface))
      .setIndices(accessor('SCALAR', new Uint32Array(index)))
      .setAttribute('POSITION', accessor('VEC3', new Float32Array(P)))
      .setAttribute('NORMAL', accessor('VEC3', new Float32Array(N)));
    if (def.texture) prim.setAttribute('TEXCOORD_0', accessor('VEC2', new Float32Array(U)));
    const mesh = doc.createNode(key.replace('|', '_')).setMesh(doc.createMesh(key).addPrimitive(prim));
    n.addChild(mesh);
  }
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  const out = path.join(home, 'assets', def.out + '.glb');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await io.write(out, doc);
  console.log(name.padEnd(10), Math.round(total), '->', Math.round(kept), 'triangles', (fs.statSync(out).size / 1024) | 0, 'KB', [...nodes.keys()].join(' '));
}

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const wanted = process.argv.slice(2);
for (const name of wanted.length ? wanted : Object.keys(models)) await convert(name);
