import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Build details in the GLB bind pose, sharing the original skin and draw call.
export function infectedModels(mesh, variant) {
  const female = variant === 3;
  const parts = [mesh.geometry],
    { skinIndex, skinWeight } = mesh.geometry.attributes;
  // Replace the original raised rectangular stains with skin-space streaks.
  const base = mesh.geometry,
    retained = [];
  const { color, position: pos } = base.attributes;
  for (let i = 0; i < base.index.count; i += 3) {
    const j = base.index.getX(i);
    if (
      pos.getY(j) < 1.52 &&
      color.getX(j) > 0.035 &&
      color.getX(j) > color.getY(j) * 2.2 &&
      color.getY(j) < 0.059 &&
      color.getZ(j) < 0.043 &&
      Math.abs(color.getX(j) - 0.147) > 0.002
    )
      continue;
    retained.push(j, base.index.getX(i + 1), base.index.getX(i + 2));
  }
  base.setIndex(retained);
  const seed = (() => {
    let n = 107 * variant;
    return () => (n = (Math.imul(1664525, n) + 1013904223) >>> 0) / 4294967296;
  })();
  function detail(bone, color, x, y, z, w, h, d, tilt = 0, lean = 0) {
    const g = new T.SphereGeometry(1, 9, 6).scale(w, h, d).rotateZ(tilt).rotateX(lean).translate(x, y, z);
    bind(g, bone, color);
  }
  function bind(g, bone, color) {
    const count = g.attributes.position.count;
    const joints = new T.BufferAttribute(new skinIndex.array.constructor(count * 4), 4, skinIndex.normalized);
    const weights = new T.BufferAttribute(
      new skinWeight.array.constructor(count * 4),
      4,
      skinWeight.normalized,
    );
    const colors = new T.Float32BufferAttribute(new Float32Array(count * 3), 3);
    const index = mesh.skeleton.bones.findIndex((b) => b.name === bone);
    const c = new T.Color(color);
    for (let j = 0; j < count; j++) {
      joints.setX(j, index);
      weights.setX(j, 1);
      colors.setXYZ(j, c.r, c.g, c.b);
    }
    g.setAttribute('color', colors);
    g.setAttribute('skinIndex', joints);
    g.setAttribute('skinWeight', weights);
    parts.push(g);
  }
  const skin = female ? 0xaaa497 : 0x95937a;
  detail('Head', skin, 0, 1.563, -0.055, 0.071, 0.054, 0.057);
  detail('Head', 0x350912, 0, 1.561, -0.111, 0.05, female ? 0.042 : 0.024, 0.011);
  for (const side of [-1, 1]) {
    detail('Head', skin, side * 0.053, 1.606, -0.082, 0.035, 0.023, 0.026, side * 0.3);
    detail('Head', 0x2d191f, side * 0.044, 1.64, -0.107, 0.034, 0.022, 0.011, side * 0.22);
    detail('Head', 0xffeb9a, side * 0.044, 1.64, -0.118, 0.012, 0.009, 0.006);
    detail('Head', skin, side * 0.045, 1.663, -0.102, 0.046, 0.013, 0.015, side * 0.22);
    detail('Head', 0x680b11, side * 0.042, 1.545, -0.098, 0.009, 0.036, 0.009, -side * 0.29, 0.4);
    const hand = side < 0 ? 'HandL' : 'HandR';
    for (let i = 0; i < 4; i++) {
      detail(
        hand,
        skin,
        side * (0.194 + i * 0.016),
        0.655,
        -0.015,
        0.009,
        0.05 + seed() * 0.015,
        0.011,
        side * (i - 1.5) * 0.11,
        0.17,
      );
    }
    detail(hand, skin, side * 0.185, 0.69, -0.036, 0.013, 0.04, 0.015, -side * 0.32, 0.63);
    for (let j = 0; j < 5; j++) {
      detail(
        'Head',
        0xd6c9a7,
        side * (j + 0.5) * 0.008,
        1.548 + seed() * 0.006,
        -0.123,
        0.0037,
        0.007,
        0.003,
      );
    }
  }
  if (female) {
    // Uneven locks frame the face and hang past the shoulders.
    detail('Head', 0x231922, 0, 1.703, 0.017, 0.114, 0.103, 0.131);
    for (let i = 0; i < 27; i++) {
      const a = (i / 26 - 0.5) * 4.96,
        length = 0.14 + seed() * 0.135;
      detail(
        'Head',
        i % 3 ? 0x251d22 : 0x402d30,
        Math.sin(a) * 0.107,
        1.742 - length,
        Math.cos(a) * 0.121,
        0.018 + seed() * 0.016,
        length,
        0.032,
        Math.sin(a) * 0.09,
        seed() * 0.16,
      );
    }
    const hem = new T.CylinderGeometry(0.16, 0.255, 0.34, 48, 4, true);
    const vertices = hem.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i),
        z = vertices.getZ(i),
        y = vertices.getY(i),
        a = Math.atan2(x, z);
      const fold = 1 + 0.054 * Math.sin(12 * a);
      vertices.setXYZ(
        i,
        x * fold,
        0.922 + y + (y < -0.16 ? 0.041 * Math.sin(a * 9) + 0.028 * Math.cos(a * 14) : 0),
        z * fold * 0.78,
      );
    }
    hem.computeVertexNormals();
    bind(hem, 'Hips', 0x35493f);
  }
  const full = mergeGeometries(parts);
  // Cluster small features in bind space for the crowd mesh. Never merge
  // vertices across bone boundaries, which would tear the moving joints.
  const coarse = full.clone(),
    cells = new Map(),
    indices = [],
    seen = new Set();
  const { position, skinIndex: joints } = coarse.attributes;
  const remap = [];
  for (let i = 0; i < position.count; i++) {
    const cell = [
      joints.getX(i),
      Math.round(position.getX(i) * 22),
      Math.round(position.getY(i) * 22),
      Math.round(position.getZ(i) * 22),
    ].join(',');
    if (!cells.has(cell)) cells.set(cell, i);
    remap.push(cells.get(cell));
  }
  for (let i = 0; i < full.index.count; i += 3) {
    const a = remap[full.index.getX(i)],
      b = remap[full.index.getX(i + 1)],
      c = remap[full.index.getX(i + 2)];
    if (a === b || b === c || a === c) continue;
    const key = [a, b, c].sort((u, v) => u - v).join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    indices.push(a, b, c);
  }
  coarse.setIndex(indices);
  coarse.computeVertexNormals();
  return { full, coarse };
}
