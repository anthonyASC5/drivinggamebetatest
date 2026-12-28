import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// High-poly weapons and attachments built from bevelled profiles and lathed
// tubes. Metres; the hand closes round the origin and -z points down range.
const { PI, sin, cos } = Math;
export const palette = {
  steel: { color: 0x4a4f57, metalness: 0.85, roughness: 0.32 },
  bright: { color: 0xb9c0c7, metalness: 0.95, roughness: 0.18 },
  edge: { color: 0xe9eef2, metalness: 1, roughness: 0.08 },
  poly: { color: 0x23262a, metalness: 0.1, roughness: 0.62 },
  rubber: { color: 0x141517, metalness: 0, roughness: 0.85 },
  wood: { color: 0x8a5228, metalness: 0, roughness: 0.42 },
  ash: { color: 0xb98a52, metalness: 0, roughness: 0.38 },
  red: { color: 0x8e1d17, metalness: 0.35, roughness: 0.38 },
  brass: { color: 0xc79a4a, metalness: 0.9, roughness: 0.25 },
  green: { color: 0x4a5236, metalness: 0.15, roughness: 0.6 },
  tape: { color: 0x6b675d, metalness: 0, roughness: 0.92 },
  glass: { color: 0x26405e, metalness: 0.2, roughness: 0.05 },
  glow: { color: 0xff3a22, metalness: 0, roughness: 1 },
  star: { color: 0xa777ff, metalness: 0, roughness: 0.1, emissive: 0x7a2cff, emissiveIntensity: 2.4 },
  shell: { color: 0xd9dde4, metalness: 0.1, roughness: 0.28 },
};
const flat = (g) => {
  const q = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(q.attributes)) if (!/^(position|normal|uv)$/.test(k)) q.deleteAttribute(k);
  return q;
};
export function bench() {
  const parts = new Map(), out = {
    add(m, g, x = 0, y = 0, z = 0) {
      if (!parts.has(m)) parts.set(m, []);
      parts.get(m).push(flat(g).translate(x, y, z));
      return out;
    },
    // A side profile in (z, y), extruded across x with softened edges.
    cut(m, points, width, bevel = 0.0025, x = 0) {
      const shape = Array.isArray(points) ? new T.Shape(points.map(([z, y]) => new T.Vector2(-z, y))) : points;
      const g = new T.ExtrudeGeometry(shape, { depth: Math.max(0.0005, width - bevel * 2), bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 14 });
      g.translate(0, 0, -(width - bevel * 2) / 2).rotateY(PI / 2);
      return out.add(m, g, x);
    },
    box(m, w, h, d, x, y, z, r = 0.003, tilt = 0) {
      const a = w / 2 - r, b = h / 2 - r, s = new T.Shape();
      s.absarc(a, b, r, 0, PI / 2);
      s.absarc(-a, b, r, PI / 2, PI);
      s.absarc(-a, -b, r, PI, PI * 1.5);
      s.absarc(a, -b, r, PI * 1.5, PI * 2);
      const g = new T.ExtrudeGeometry(s, { depth: d - r * 1.2, bevelEnabled: true, bevelSize: -r * 0.0, bevelThickness: r * 0.6, bevelSegments: 2, curveSegments: 5 });
      return out.add(m, g.translate(0, 0, -(d - r * 1.2) / 2).rotateX(tilt), x, y, z);
    },
    // Lathe along z: [radius, z] pairs from back to front.
    turn(m, pairs, x = 0, y = 0, z = 0, seg = 40) {
      return out.add(m, new T.LatheGeometry(pairs.map(([r, q]) => new T.Vector2(r, q)), seg).rotateX(PI / 2), x, y, z);
    },
    tube(m, points, r, seg = 60, sides = 14) {
      return out.add(m, new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))), seg, r, sides));
    },
    done(group = new T.Group()) {
      for (const [m, list] of parts) {
        const mesh = new T.Mesh(mergeGeometries(list), Object.assign(new T.MeshStandardMaterial(palette[m]), { name: m, side: T.DoubleSide }));
        mesh.userData.slot = m;
        group.add(mesh);
      }
      return group;
    },
  };
  return out;
}
export const screw = (b, x, y, z, r = 0.003) => b.add('bright', new T.CylinderGeometry(r, r, 0.002, 18).rotateZ(PI / 2), x, y, z);
export const rail = (b, y, z0, z1, m = 'steel') => {
  b.box(m, 0.02, 0.006, z1 - z0, 0, y, (z0 + z1) / 2, 0.0015);
  for (let z = z0 + 0.006; z < z1 - 0.004; z += 0.0105) b.box(m, 0.0212, 0.0044, 0.0052, 0, y + 0.0048, z, 0.0009);
};

export const models = {
  Bat() {
    const b = bench(), H = [[0, 0.2], [0.021, 0.2], [0.0225, 0.192], [0.0185, 0.184], [0.0142, 0.172], [0.0138, 0.05], [0.0152, -0.08], [0.0205, -0.24], [0.0275, -0.38], [0.0318, -0.5], [0.0322, -0.6], [0.0295, -0.628], [0.02, -0.64], [0, -0.643]];
    b.turn('ash', H, 0, 0, 0, 56);
    // Friction tape spirals up the handle, and somebody drove nails through the barrel.
    for (let i = 0; i < 26; i++) b.add('tape', new T.TorusGeometry(0.0149, 0.0022, 8, 40).rotateX(0.12), 0, 0, 0.165 - i * 0.0088);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, z = -0.44 - i * 0.02, s = new T.CylinderGeometry(0.0016, 0.0016, 0.098, 10).rotateZ(a);
      b.add('steel', s, 0, 0, z);
      for (const e of [-1, 1]) b.add('bright', e < 0 ? new T.CylinderGeometry(0.0046, 0.0046, 0.0016, 14).translate(0, -0.049, 0).rotateZ(a) : new T.ConeGeometry(0.0016, 0.009, 10).translate(0, 0.053, 0).rotateZ(a), 0, 0, z);
    }
    for (let i = 0; i < 5; i++) b.add('steel', new T.TorusGeometry(0.0325, 0.0011, 6, 46).rotateX(0.25 - i * 0.12), 0, 0, -0.53 - i * 0.011);
    return b.done();
  },
  Crowbar() {
    const b = bench(), hex = 6;
    b.tube('red', [[0, 0, 0.2], [0, 0, 0.1], [0, 0, -0.1], [0, 0, -0.3], [0, 0, -0.43], [0, 0.006, -0.482], [0, 0.034, -0.516], [0, 0.07, -0.514], [0, 0.094, -0.486]], 0.0108, 160, hex);
    b.tube('red', [[0, 0, 0.19], [0, 0, 0.26], [0, 0.01, 0.31], [0, 0.026, 0.345]], 0.0108, 50, hex);
    // Two forged claws with a nail slot, and a flat chisel at the heel.
    for (const s of [-1, 1]) b.add('bright', new T.ExtrudeGeometry(new T.Shape([[0, -0.006], [0.02, -0.0065], [0.046, -0.0035], [0.058, -0.0004], [0.046, 0.0014], [0.02, 0.0036], [0, 0.006]].map((p) => new T.Vector2(...p))), { depth: 0.0066, bevelEnabled: true, bevelSize: 0.001, bevelThickness: 0.0012, bevelSegments: 3 }).rotateY(PI / 2 - s * 0.05).rotateX(-2.3).rotateZ(PI), s * 0.0055 + 0.0036, 0.09, -0.487);
    b.cut('bright', [[0.335, 0.012], [0.372, 0.034], [0.398, 0.053], [0.4, 0.0555], [0.37, 0.046], [0.333, 0.031]], 0.027, 0.0012);
    for (let i = 0; i < 16; i++) b.add('rubber', new T.TorusGeometry(0.0122, 0.0026, 8, 30), 0, 0, 0.17 - i * 0.0125);
    return b.done();
  },
  Knife() {
    const b = bench();
    // Clip-point blade: a flat spine, a hollow-ground bevel and a polished edge.
    const blade = (o) => new T.Shape([[0, -0.0135 + o], [0.105, -0.0135 + o], [0.142, -0.008 + o * 0.8], [0.168, 0.0052], [0.176, 0.0128], [0.15, 0.0126], [0.12, 0.0158], [0, 0.0158]].map((p) => new T.Vector2(...p)));
    b.add('bright', new T.ExtrudeGeometry(blade(0.0052), { depth: 0.0026, bevelEnabled: true, bevelSize: 0.0009, bevelThickness: 0.0008, bevelSegments: 2 }).translate(0, 0, -0.0013).rotateY(PI / 2), 0, 0, -0.058);
    b.add('edge', new T.ExtrudeGeometry(blade(0), { depth: 0.0006, bevelEnabled: true, bevelSize: 0.0002, bevelThickness: 0.0006, bevelSegments: 1 }).translate(0, 0, -0.0003).rotateY(PI / 2), 0, 0, -0.058);
    b.cut('steel', [[-0.062, -0.026], [-0.05, -0.026], [-0.05, 0.023], [-0.062, 0.023]], 0.022, 0.003);
    b.add('rubber', new T.CapsuleGeometry(0.0145, 0.082, 8, 26).rotateX(PI / 2).scale(0.86, 1.14, 1), 0, -0.001, 0.004);
    for (let i = 0; i < 7; i++) b.add('poly', new T.TorusGeometry(0.0144, 0.0019, 8, 30).scale(0.87, 1.15, 1), 0, -0.001, -0.038 + i * 0.0135);
    b.turn('steel', [[0, 0.076], [0.01, 0.075], [0.0135, 0.068], [0.0135, 0.058], [0.011, 0.055]], 0, 0, 0);
    for (let i = 0; i < 7; i++) b.box('steel', 0.0042, 0.003, 0.0028, 0, 0.0166, -0.07 - i * 0.0058, 0.0006, 0.4);
    return b.done();
  },
  Karambit() {
    const b = bench(), s = new T.Shape(), e = new T.Shape();
    // A talon blade, sharp on the inside of the curve, with a finger ring.
    s.moveTo(0, 0.013);
    s.bezierCurveTo(0.045, 0.021, 0.092, 0.008, 0.112, -0.048);
    s.bezierCurveTo(0.091, -0.02, 0.055, -0.0085, 0, -0.0085);
    e.moveTo(0, 0.0125);
    e.bezierCurveTo(0.044, 0.02, 0.09, 0.0075, 0.1135, -0.0515);
    e.bezierCurveTo(0.09, -0.0245, 0.054, -0.0135, 0, -0.0135);
    b.add('bright', new T.ExtrudeGeometry(s, { depth: 0.0028, bevelEnabled: true, bevelSize: 0.0007, bevelThickness: 0.0008, bevelSegments: 2, curveSegments: 36 }).translate(0, 0, -0.0014).rotateY(PI / 2), 0, 0, -0.05);
    b.add('edge', new T.ExtrudeGeometry(e, { depth: 0.0007, bevelEnabled: true, bevelSize: 0.0002, bevelThickness: 0.0005, bevelSegments: 1, curveSegments: 36 }).translate(0, 0, -0.00035).rotateY(PI / 2), 0, 0, -0.05);
    const grip = new T.Shape();
    grip.moveTo(-0.055, 0.014);
    grip.bezierCurveTo(-0.02, 0.022, 0.024, 0.02, 0.054, 0.008);
    grip.lineTo(0.05, -0.012);
    grip.bezierCurveTo(0.036, -0.006, 0.03, -0.014, 0.018, -0.01);
    grip.bezierCurveTo(0.006, -0.004, -0.004, -0.015, -0.018, -0.011);
    grip.bezierCurveTo(-0.03, -0.007, -0.042, -0.015, -0.055, -0.012);
    for (const side of [-1, 1]) b.add('wood', new T.ExtrudeGeometry(grip, { depth: 0.006, bevelEnabled: true, bevelSize: 0.0016, bevelThickness: 0.0024, bevelSegments: 4, curveSegments: 24 }).rotateY(-PI / 2), side * 0.0052 + 0.003, 0, 0);
    b.add('steel', new T.ExtrudeGeometry(grip, { depth: 0.004, bevelEnabled: true, bevelSize: 0.0022, bevelThickness: 0.0006, bevelSegments: 2, curveSegments: 24 }).rotateY(-PI / 2), 0.002, 0, 0);
    b.add('steel', new T.TorusGeometry(0.0165, 0.0036, 16, 52).rotateY(PI / 2), 0, -0.006, 0.071);
    for (const z of [-0.036, 0, 0.034]) for (const q of [-1, 1]) b.add('brass', new T.CylinderGeometry(0.0034, 0.0034, 0.0022, 20).rotateZ(PI / 2), q * 0.0108, 0.004, z);
    return b.done();
  },
  Katana() {
    const b = bench(), pts = 40, curve = (t) => 0.034 * t * t;
    // Slight curvature, a hardened edge and a wrapped grip with diamonds.
    for (const [m, w, lo, hi] of [['bright', 0.0056, -0.006, 0.0145], ['edge', 0.0016, -0.0145, -0.004]]) {
      const a = [], c = [];
      for (let i = 0; i <= pts; i++) {
        const t = i / pts, tip = t > 0.95 ? ((t - 0.95) / 0.05) * 0.022 : 0;
        a.push(new T.Vector2(0.03 + t * 0.74, curve(t) + Math.min(hi, lo + 0.0005 + 0.03) * 1 - (m === 'edge' ? 0 : 0)));
        c.push(new T.Vector2(0.03 + t * 0.74, curve(t) + Math.min(lo + tip, hi)));
      }
      b.add(m, new T.ExtrudeGeometry(new T.Shape([...a, ...c.reverse()]), { depth: w * 0.5, bevelEnabled: true, bevelSize: 0.0002, bevelThickness: w * 0.24, bevelSegments: 2 }).translate(0, 0, -w * 0.25).rotateY(PI / 2), 0, 0, 0);
    }
    b.turn('brass', [[0, -0.034], [0.036, -0.034], [0.038, -0.031], [0.038, -0.028], [0.036, -0.026], [0, -0.026]], 0, 0.002, 0, 56);
    for (let i = 0; i < 12; i++) b.add('steel', new T.TorusGeometry(0.0375, 0.0016, 8, 12).rotateZ((i * PI) / 6), 0, 0.002, -0.03);
    b.add('rubber', new T.CapsuleGeometry(0.0125, 0.21, 8, 28).rotateX(PI / 2).scale(0.82, 1.16, 1), 0, 0.001, 0.09);
    for (let i = 0; i < 15; i++) for (const s of [-1, 1]) b.add('poly', new T.TorusGeometry(0.0132, 0.0021, 6, 30).scale(0.84, 1.18, 1).rotateX(s * 0.42), 0, 0.001, -0.012 + i * 0.0146);
    b.turn('brass', [[0, 0.218], [0.0118, 0.216], [0.0138, 0.206], [0.0132, 0.196]], 0, 0.001, 0);
    return b.done();
  },
  'Grenade Launcher'() {
    const b = bench();
    b.cut('green', [[-0.02, 0.028], [0.11, 0.028], [0.12, 0.05], [0.12, 0.118], [0.09, 0.132], [-0.05, 0.132], [-0.06, 0.118], [-0.06, 0.05]], 0.052, 0.005);
    b.turn('steel', [[0.02, -0.29], [0.0205, -0.05], [0.027, -0.05], [0.027, -0.19], [0.0305, -0.2], [0.0305, -0.29], [0.02, -0.29]].map(([r, z]) => [r, z]), 0, 0.1, -0.13, 48);
    for (let i = 0; i < 9; i++) b.add('steel', new T.TorusGeometry(0.0278, 0.0018, 8, 44), 0, 0.1, -0.2 - i * 0.011);
    rail(b, 0.143, -0.17, 0.08);
    // Flip-up ladder sight.
    b.box('steel', 0.004, 0.03, 0.006, 0.009, 0.162, -0.16, 0.001);
    b.box('steel', 0.004, 0.03, 0.006, -0.009, 0.162, -0.16, 0.001);
    b.box('brass', 0.0024, 0.012, 0.0024, 0, 0.155, -0.16, 0.0006);
    b.box('steel', 0.024, 0.012, 0.008, 0, 0.152, 0.06, 0.002);
    // Grip, guard, foregrip and a tubular stock.
    b.cut('rubber', [[-0.012, 0.03], [0.03, 0.03], [0.05, -0.075], [0.044, -0.085], [0.012, -0.085], [0.004, -0.075]], 0.03, 0.006);
    b.tube('steel', [[0, 0.03, -0.055], [0, 0.0, -0.052], [0, -0.012, -0.028], [0, -0.002, 0.004]], 0.0034, 30, 10);
    b.box('bright', 0.006, 0.026, 0.006, 0, 0.012, -0.022, 0.002, 0.3);
    b.cut('rubber', [[-0.25, 0.066], [-0.205, 0.066], [-0.2, -0.018], [-0.212, -0.03], [-0.24, -0.03], [-0.252, -0.018]], 0.03, 0.007);
    b.tube('steel', [[0, 0.09, 0.11], [0, 0.09, 0.2], [0, 0.085, 0.3]], 0.0105, 20, 20);
    b.cut('rubber', [[0.285, 0.115], [0.312, 0.12], [0.318, -0.01], [0.29, -0.012]], 0.036, 0.006);
    for (const [y, z] of [[0.05, 0.09], [0.115, 0.09], [0.115, -0.03]]) for (const s of [-1, 1]) screw(b, s * 0.0272, y, z, 0.0042);
    const gun = b.done(), drum = bench();
    // Six fluted chambers; the drum turns a sixth with every shot.
    drum.turn('steel', [[0.012, 0.05], [0.052, 0.05], [0.0555, 0.045], [0.0555, -0.045], [0.052, -0.05], [0.012, -0.05]], 0, 0, 0, 60);
    for (let i = 0; i < 6; i++) {
      const a = (i * PI) / 3;
      drum.add('poly', new T.CylinderGeometry(0.0062, 0.0062, 0.092, 20).rotateX(PI / 2), 0.0555 * sin(a + PI / 6), 0.0555 * cos(a + PI / 6), 0);
      drum.add('brass', new T.CylinderGeometry(0.0195, 0.0195, 0.004, 32).rotateX(PI / 2), 0.0335 * sin(a), 0.0335 * cos(a), 0.051);
      drum.add('red', new T.SphereGeometry(0.018, 28, 18).scale(1, 1, 0.8), 0.0335 * sin(a), 0.0335 * cos(a), -0.046);
    }
    const mag = drum.done();
    mag.name = 'mag';
    mag.position.set(0, 0.0665, -0.118);
    gun.add(mag);
    Object.assign(gun.userData, { sight: 0.156, muzzle: -0.42 });
    return gun;
  },
  'Gravity-9'() {
    const b = bench();
    // A white ceramic body wrapped round a star, with two prongs that never touch.
    b.cut('shell', [[-0.14, 0.05], [-0.1, 0.034], [0.09, 0.034], [0.15, 0.06], [0.2, 0.075], [0.2, 0.12], [0.12, 0.15], [-0.07, 0.15], [-0.14, 0.125]], 0.062, 0.012);
    b.cut('poly', [[-0.12, 0.062], [0.16, 0.074], [0.16, 0.108], [-0.12, 0.112]], 0.074, 0.006);
    for (const s of [-1, 1]) {
      b.tube('shell', [[s * 0.026, 0.09, -0.12], [s * 0.056, 0.094, -0.19], [s * 0.062, 0.094, -0.29], [s * 0.034, 0.09, -0.385]], 0.0125, 70, 20);
      b.tube('star', [[s * 0.02, 0.09, -0.14], [s * 0.043, 0.094, -0.2], [s * 0.048, 0.094, -0.29], [s * 0.025, 0.09, -0.37]], 0.0036, 60, 12);
      for (let i = 0; i < 5; i++) b.add('steel', new T.TorusGeometry(0.0142, 0.0024, 10, 32), s * (0.05 + 0.011 * sin(i * 0.8)), 0.093, -0.19 - i * 0.03);
      for (let i = 0; i < 4; i++) b.box('star', 0.003, 0.006, 0.026, s * 0.0375, 0.091, -0.075 + i * 0.05, 0.001);
      for (const [y, z] of [[0.05, 0.08], [0.134, 0.07], [0.134, -0.06]]) screw(b, s * 0.0322, y, z, 0.0042);
    }
    // The core: a caged point of light behind the prongs, and coils feeding it.
    b.add('star', new T.SphereGeometry(0.024, 40, 28), 0, 0.093, -0.2);
    for (const [rx, ry] of [[0, 0], [PI / 2, 0], [0, PI / 2]]) b.add('bright', new T.TorusGeometry(0.031, 0.0022, 10, 56).rotateX(rx).rotateY(ry), 0, 0.093, -0.2);
    for (let i = 0; i < 7; i++) b.add('brass', new T.TorusGeometry(0.027, 0.004, 12, 48), 0, 0.093, -0.143 + i * 0.0085);
    b.turn('steel', [[0.012, 0.205], [0.03, 0.2], [0.033, 0.19], [0.033, 0.12], [0.028, 0.115]], 0, 0.1, 0, 48);
    b.tube('rubber', [[0.028, 0.06, 0.1], [0.05, 0.03, 0.06], [0.048, 0.04, -0.03], [0.03, 0.06, -0.11]], 0.0055, 50, 12);
    // Grip, guard, fore-end and a floating sight.
    b.cut('rubber', [[-0.012, 0.04], [0.034, 0.04], [0.056, -0.075], [0.05, -0.086], [0.016, -0.086], [0.006, -0.076]], 0.032, 0.007);
    b.tube('steel', [[0, 0.036, -0.06], [0, 0.002, -0.056], [0, -0.012, -0.03], [0, -0.002, 0.004]], 0.0036, 30, 10);
    b.box('star', 0.007, 0.026, 0.006, 0, 0.014, -0.022, 0.002, 0.3);
    b.cut('rubber', [[-0.2, 0.05], [-0.13, 0.05], [-0.125, 0.02], [-0.14, 0.008], [-0.19, 0.008], [-0.204, 0.022]], 0.036, 0.008);
    for (const s of [-1, 1]) b.box('steel', 0.004, 0.026, 0.01, s * 0.012, 0.163, 0.05, 0.001);
    b.box('star', 0.0026, 0.012, 0.0026, 0, 0.162, -0.06, 0.0006);
    const gun = b.done(), cell = bench();
    // The cell that slides in from below.
    cell.turn('steel', [[0, 0.036], [0.017, 0.036], [0.019, 0.032], [0.019, 0.022], [0.0155, 0.02], [0.0155, -0.02], [0.019, -0.022], [0.019, -0.032], [0.017, -0.036], [0, -0.036]], 0, 0, 0, 40);
    cell.turn('star', [[0.0162, 0.019], [0.0168, 0], [0.0162, -0.019]], 0, 0, 0, 40);
    const mag = cell.done();
    mag.name = 'mag';
    mag.position.set(0, 0.024, -0.085);
    gun.add(mag);
    return gun;
  },
  P90() {
    const b = bench(), body = new T.Shape();
    // The bullpup shell in one sweep, with the thumbhole cut right through.
    [[-0.19, 0.035], [-0.2, 0.075], [-0.17, 0.105], [0.27, 0.11], [0.285, 0.09], [0.285, -0.035], [0.265, -0.05], [0.13, -0.05], [0.1, -0.075], [0.052, -0.078], [0.03, -0.04], [0.012, -0.015], [-0.02, -0.012], [-0.05, -0.05], [-0.085, -0.052], [-0.1, -0.02], [-0.13, 0.012]].forEach(([z, y], i) => body[i ? 'lineTo' : 'moveTo'](-z, y));
    const hole = new T.Path();
    [[0.055, 0.028], [0.12, 0.028], [0.13, 0.008], [0.105, -0.03], [0.07, -0.036], [0.05, -0.01]].forEach(([z, y], i) => hole[i ? 'lineTo' : 'moveTo'](-z, y));
    body.holes.push(hole);
    b.cut('poly', body, 0.05, 0.007);
    b.box('steel', 0.03, 0.036, 0.4, 0, 0.115, 0.02, 0.005);
    rail(b, 0.147, -0.12, 0.05);
    b.turn('steel', [[0.0046, -0.075], [0.011, -0.075], [0.0115, -0.06], [0.0088, -0.055], [0.0088, 0], [0.004, 0]], 0, 0.07, -0.2);
    for (let i = 0; i < 3; i++) b.add('steel', new T.TorusGeometry(0.0112, 0.0016, 8, 26), 0, 0.07, -0.243 - i * 0.009);
    b.box('bright', 0.006, 0.022, 0.006, 0, -0.012, -0.048 + 0.03, 0.002, 0.2);
    b.box('rubber', 0.052, 0.13, 0.012, 0, 0.025, 0.291, 0.005);
    b.box('steel', 0.058, 0.01, 0.02, 0, 0.088, -0.12, 0.003);
    for (const [y, z] of [[0.02, 0.21], [0.07, 0.24], [0.075, -0.14]]) for (const s of [-1, 1]) screw(b, s * 0.0262, y, z, 0.0036);
    const gun = b.done(), m = bench(), ring = bench();
    ring.turn('steel', [[0.0125, 0.03], [0.0155, 0.03], [0.0155, -0.03], [0.0125, -0.03], [0.0125, 0.03]], 0, 0.172, -0.03, 40);
    const irons = ring.done();
    irons.name = 'irons';
    gun.add(irons);
    m.box('glass', 0.034, 0.022, 0.29, 0, 0, 0, 0.006);
    for (let i = 0; i < 24; i++) m.add('brass', new T.CapsuleGeometry(0.0036, 0.018, 4, 10).rotateZ(PI / 2), 0, 0.001, -0.125 + i * 0.0105);
    m.box('poly', 0.04, 0.026, 0.04, 0, 0, 0.135, 0.006);
    const mag = m.done();
    mag.name = 'mag';
    mag.position.set(0, 0.142 - 0.007, 0.085);
    gun.add(mag);
    Object.assign(gun.userData, { sight: 0.172, muzzle: -0.275 });
    return gun;
  },
  Sniper() {
    const b = bench(), stock = new T.Shape();
    [[-0.34, 0.052], [-0.345, 0.075], [-0.02, 0.082], [0.06, 0.08], [0.09, 0.062], [0.14, 0.085], [0.36, 0.082], [0.372, 0.075], [0.372, -0.052], [0.36, -0.06], [0.25, -0.035], [0.1, 0.004], [0.075, -0.055], [0.064, -0.083], [0.028, -0.086], [0.012, -0.07], [0.0, -0.01], [-0.025, 0.012], [-0.09, 0.018], [-0.3, 0.035]].forEach(([z, y], i) => stock[i ? 'lineTo' : 'moveTo'](-z, y));
    b.cut('green', stock, 0.044, 0.008);
    b.box('rubber', 0.046, 0.142, 0.016, 0, 0.012, 0.378, 0.006);
    b.box('rubber', 0.036, 0.026, 0.13, 0, 0.096, 0.24, 0.01);
    b.turn('steel', [[0.012, 0.06], [0.0165, 0.055], [0.0165, -0.16], [0.0125, -0.17], [0.0105, -0.55], [0.0098, -0.55], [0.0148, -0.555], [0.0148, -0.62], [0.0055, -0.62]], 0, 0.094, -0.06, 48);
    for (let i = 0; i < 4; i++) b.box('poly', 0.031, 0.006, 0.006, 0, 0.094, -0.625 - i * 0.012, 0.001);
    for (let i = 0; i < 6; i++) b.add('steel', new T.CylinderGeometry(0.0014, 0.0014, 0.3, 8).rotateX(PI / 2), 0.0118 * sin((i * PI) / 3), 0.094 + 0.0118 * cos((i * PI) / 3), -0.4);
    // Telescope: objective bell, turrets and an eyepiece you can look through.
    b.turn('poly', [[0.0195, 0.13], [0.0225, 0.13], [0.0235, 0.095], [0.0165, 0.075], [0.0165, -0.075], [0.0255, -0.115], [0.0265, -0.17], [0.0235, -0.17], [0.0145, -0.075], [0.0145, 0.075], [0.0195, 0.095], [0.0195, 0.13]], 0, 0.163, -0.02, 56);
    for (const [r, x_, y] of [[0, 0, 0.022], [-PI / 2, 0.022, 0]]) b.add('steel', new T.CylinderGeometry(0.0098, 0.0104, 0.018, 28).translate(0, 0, 0).rotateZ(r), x_, 0.163 + y, -0.02);
    for (const z of [-0.075, 0.035]) { b.box('steel', 0.022, 0.034, 0.018, 0, 0.13, z, 0.003); b.add('steel', new T.TorusGeometry(0.0178, 0.0028, 10, 40), 0, 0.163, z); }
    b.tube('steel', [[0.012, 0.09, 0.045], [0.035, 0.08, 0.052], [0.052, 0.058, 0.058]], 0.0048, 20, 14);
    b.add('rubber', new T.SphereGeometry(0.0105, 24, 16), 0.055, 0.053, 0.059);
    for (const s of [-1, 1]) b.tube('steel', [[s * 0.012, 0.045, -0.315], [s * 0.03, 0.03, -0.24], [s * 0.032, 0.03, -0.12]], 0.0045, 16, 12);
    b.tube('steel', [[0, 0.012, -0.06], [0, -0.012, -0.055], [0, -0.018, -0.03], [0, -0.008, 0.0]], 0.0032, 26, 10);
    b.box('bright', 0.005, 0.024, 0.005, 0, 0.002, -0.026, 0.0018, 0.25);
    const gun = b.done(), m = bench();
    m.box('steel', 0.028, 0.075, 0.075, 0, 0, 0, 0.004);
    m.box('rubber', 0.032, 0.012, 0.08, 0, -0.038, 0, 0.004);
    const mag = m.done();
    mag.name = 'mag';
    mag.position.set(0, 0, -0.105);
    gun.add(mag);
    Object.assign(gun.userData, { sight: 0.163, muzzle: -0.71 });
    return gun;
  },
};
const cache = new Map();
export const forged = (name) => name in models;
// A fresh group each time, sharing geometry and materials with its siblings.
models.Belt = () => {
  // A box of linked rounds slung under the heavy gun.
  const b = bench();
  b.box('green', 0.074, 0.11, 0.15, 0, 0, 0, 0.005);
  b.box('steel', 0.08, 0.01, 0.156, 0, 0.056, 0, 0.003);
  for (const z of [-0.05, 0.05]) b.box('steel', 0.08, 0.096, 0.006, 0, 0, z, 0.002);
  for (let i = 0; i < 9; i++) b.add('brass', new T.CapsuleGeometry(0.0055, 0.05, 4, 12).rotateX(PI / 2), 0.03 - i * 0.004, 0.066 + i * 0.0085, 0);
  return b.done();
};
models.Loader = () => {
  const b = bench();
  b.turn('poly', [[0, 0.016], [0.014, 0.016], [0.017, 0.012], [0.017, 0], [0, 0]], 0, 0, 0, 40);
  for (let i = 0; i < 6; i++) b.add('brass', new T.CapsuleGeometry(0.0048, 0.02, 4, 14).rotateX(PI / 2), 0.0105 * sin((i * PI) / 3), 0.0105 * cos((i * PI) / 3), -0.012);
  return b.done();
};
export function forge(name) {
  if (!cache.has(name)) cache.set(name, models[name]());
  const source = cache.get(name), copy = source.clone(true);
  copy.userData = { ...source.userData };
  return copy;
}

// --- Attachments ------------------------------------------------------------------
const reticle = (paint) => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.translate(64, 64);
  g.strokeStyle = g.fillStyle = '#ff3b26';
  g.lineWidth = 3;
  paint(g);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return new T.MeshBasicMaterial({ map: t, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
};
let marks;
function sightGlass(k) {
  marks ??= [
    reticle((g) => { g.beginPath(); g.arc(0, 0, 7, 0, 7); g.fill(); }),
    reticle((g) => { g.beginPath(); g.arc(0, 0, 40, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, 4, 0, 7); g.fill(); for (const a of [0, 1, 2, 3]) { g.rotate(PI / 2); g.fillRect(34, -1.5, 14, 3); } }),
    reticle((g) => { for (let a = 0; a < 4; a++) { g.rotate(PI / 2); g.fillRect(10, -1, 46, 2); } g.fillRect(-1.5, -1.5, 3, 3); for (let i = 1; i < 4; i++) g.fillRect(-7 + i, i * 13, 14 - 2 * i, 1.6); }),
  ];
  return new T.Mesh(new T.PlaneGeometry(k === 1 ? 0.026 : 0.024, k === 1 ? 0.026 : 0.024), marks[k]);
}
// Local origin is the mount point. `size` is the bore radius for the muzzle.
export function fitting(kind, index, size = 0.01) {
  const id = kind + index + size;
  if (!cache.has(id)) {
    const b = bench();
    if (kind === 'optic') {
      if (index === 1) {
        b.box('poly', 0.022, 0.012, 0.05, 0, 0.007, 0, 0.003);
        b.turn('poly', [[0.0135, 0.022], [0.0165, 0.022], [0.0165, -0.028], [0.0135, -0.028], [0.0135, 0.022]], 0, 0.029, 0, 48);
        b.add('steel', new T.CylinderGeometry(0.006, 0.006, 0.008, 22).rotateZ(PI / 2), 0.0195, 0.029, 0.002);
      } else if (index === 2) {
        b.box('poly', 0.03, 0.014, 0.074, 0, 0.008, 0, 0.003);
        for (const s of [-1, 1]) b.box('poly', 0.0034, 0.036, 0.034, s * 0.0165, 0.032, -0.012, 0.0012);
        b.box('poly', 0.0364, 0.0036, 0.036, 0, 0.0505, -0.012, 0.0012);
        b.box('steel', 0.032, 0.02, 0.026, 0, 0.018, 0.022, 0.004);
      } else {
        b.box('steel', 0.024, 0.014, 0.05, 0, 0.007, 0, 0.003);
        b.turn('poly', [[0.0135, 0.062], [0.0172, 0.062], [0.0176, 0.04], [0.014, 0.03], [0.014, -0.03], [0.0195, -0.055], [0.0195, -0.082], [0.0165, -0.082], [0.0125, -0.03], [0.0125, 0.03], [0.0135, 0.062]], 0, 0.032, 0, 52);
        for (const [x_, y] of [[0, 0.05], [0.018, 0.032]]) b.add('steel', new T.CylinderGeometry(0.0062, 0.0066, 0.011, 24).rotateZ(x_ ? PI / 2 : 0), x_, y, 0);
      }
    } else if (kind === 'muzzle') {
      const r = size * 1.0;
      if (index === 1) {
        b.turn('steel', [[r * 0.55, 0.004], [r * 1.15, 0.002], [r * 1.18, -0.012], [r * 0.95, -0.016], [r * 1.02, -0.02]], 0, 0, 0, 36);
        for (let i = 0; i < 5; i++) b.add('steel', new T.BoxGeometry(r * 0.44, r * 0.32, 0.036), r * 0.86 * sin(i * 1.2566), r * 0.86 * cos(i * 1.2566), -0.034);
      } else if (index === 2) {
        b.turn('steel', [[r * 0.55, 0.004], [r * 1.35, 0], [r * 1.35, -0.056], [r * 1.2, -0.06], [r * 0.55, -0.06]], 0, 0, 0, 8);
        for (let i = 0; i < 3; i++) for (const s of [-1, 1]) b.box('rubber', 0.002, r * 1.1, 0.0075, s * r * 1.26, 0, -0.016 - i * 0.0145, 0.0008);
      } else {
        b.turn('poly', [[r * 0.5, 0.004], [r * 1.5, 0.002], [r * 1.72, -0.004], [r * 1.72, -0.156], [r * 1.55, -0.162], [r * 0.6, -0.162], [r * 0.6, -0.15]], 0, 0, 0, 52);
        for (let i = 0; i < 5; i++) b.add('steel', new T.TorusGeometry(r * 1.72, 0.0009, 6, 52), 0, 0, -0.022 - i * 0.027);
      }
    } else if (kind === 'grip') {
      if (index === 1) {
        b.box('poly', 0.024, 0.01, 0.034, 0, -0.005, 0, 0.003);
        b.add('rubber', new T.CapsuleGeometry(0.0128, 0.066, 8, 28), 0, -0.052, 0);
        for (let i = 0; i < 6; i++) b.add('poly', new T.TorusGeometry(0.0132, 0.0016, 8, 30).rotateX(PI / 2), 0, -0.026 - i * 0.0105, 0);
      } else if (index === 2) b.cut('poly', [[-0.055, -0.002], [0.055, -0.002], [0.05, -0.014], [0.012, -0.022], [-0.03, -0.046], [-0.05, -0.046], [-0.058, -0.03]], 0.024, 0.005);
      else {
        b.box('poly', 0.026, 0.026, 0.066, 0, -0.015, 0, 0.004);
        b.turn('steel', [[0.003, -0.004], [0.0062, -0.004], [0.0062, 0.006]], 0, -0.015, -0.033, 26);
        b.add('glow', new T.SphereGeometry(0.0028, 14, 10), 0, -0.015, -0.036);
      }
    } else if (kind === 'stock') {
      if (index === 1) {
        for (const y of [0.02, -0.022]) b.tube('steel', [[0, y * 0.4, 0], [0, y, 0.05], [0, y * 1.3, 0.17]], 0.0052, 26, 14);
        b.cut('rubber', [[0.165, 0.042], [0.182, 0.045], [0.188, -0.05], [0.17, -0.052]], 0.03, 0.005);
      } else {
        b.cut('poly', [[0, 0.018], [0.06, 0.03], [0.18, 0.034], [0.185, -0.062], [0.12, -0.05], [0.03, -0.022], [0, -0.02]], 0.034, 0.007);
        b.box('rubber', 0.026, 0.02, 0.1, 0, 0.04, 0.11, 0.008);
        b.box('rubber', 0.036, 0.1, 0.012, 0, -0.014, 0.19, 0.005);
      }
    }
    const g = b.done();
    if (kind === 'optic') {
      const m = sightGlass(index - 1);
      m.position.set(0, [0, 0.029, 0.032, 0.032][index], index === 3 ? 0.03 : -0.01);
      m.name = 'reticle';
      g.add(m);
    }
    cache.set(id, g);
  }
  return cache.get(id).clone(true);
}
