import * as T from 'three';
import { meshes } from './systems/Props.js';
import { facingBrick, tiled } from './Textures.js';

// A terrace of apartment houses assembled from scanned three-metre bays. Each
// module spans x -3..0 and faces +z; everything is instanced across the terrace.
const PI = Math.PI, BAY = 3, PLINTH = 0.75, BASE = 0.12;
export function brownstones(scene, boxes) {
  const root = new T.Group();
  root.name = 'Brownstones';
  scene.add(root);
  const runs = new Map(), lamps = [], m = new T.Matrix4(), local = new T.Matrix4(), v = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3();
  let seed = 7717;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const lay = (name, place, x, y, sx, tint) => {
    if (!runs.has(name)) runs.set(name, []);
    runs.get(name).push([local.compose(v.set(x, y, 0), q.identity(), s.set(sx, 1, 1)).premultiply(place).clone(), tint]);
  };
  // One elevation, from its left end as seen from the street.
  function elevation(x, z, turn, width, floors, tint, door) {
    const n = Math.round(width / BAY), sx = width / n / BAY, place = new T.Matrix4().makeRotationY(turn).setPosition(x, BASE, z), top = PLINTH + floors * 3;
    for (let i = 0; i < n; i++) {
      const at = (i + 1) * BAY * sx, entry = i === door;
      if (!entry) lay('plinth', place, at, 0, sx, null);
      for (let f = 0; f < floors; f++) {
        const kind = f === 0 ? (entry ? 'stoop' : i % 3 === 2 ? 'sash' : 'wide') : f === floors - 1 ? 'attic' : (i + (floors & 1)) % 4 === 1 ? 'wide' : f % 2 ? 'pair' : i % 2 ? 'sash' : 'pair';
        lay(kind, place, at, PLINTH + f * 3, sx, tint);
        if (entry && !f) continue;
        // Blinds, darkness, and the odd light nobody turned off.
        const lit = rnd();
        lamps.push([local.compose(v.set(at - 1.5 * sx, PLINTH + f * 3 + 1.35, -0.25), q.identity(), s.set(2.7, 2.1, 1)).premultiply(place).clone(), lit > 0.8 ? [1.05, 0.62, 0.27] : lit > 0.74 ? [0.35, 0.5, 0.75] : [0.012, 0.014, 0.018]]);
      }
      lay('cornice', place, at, PLINTH + 2.9, sx, tint);
    }
    const long = (width + 0.66) / (n * BAY);
    for (let i = 0; i < n; i++) lay('crown', place, (i + 1) * BAY * long - 0.33, top - 0.3, long, null);
  }
  const brick = new T.MeshStandardMaterial({ ...tiled(facingBrick(), 0.45, 0.45), color: 0x9a7f70 }), roof = new T.MeshStandardMaterial({ color: 0x24262a, roughness: 0.95 }), step = new T.MeshStandardMaterial({ color: 0x6d665f, roughness: 0.92 });
  function body(x0, x1, z0, z1, h) {
    const g = new T.BoxGeometry(x1 - x0, h, z1 - z0), { position, normal, uv } = g.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, Math.abs(normal.getX(i)) > 0.5 ? position.getZ(i) : position.getX(i), position.getY(i));
    const o = new T.Mesh(g, [brick, brick, roof, roof, brick, brick]);
    o.position.set((x0 + x1) / 2, BASE + h / 2, (z0 + z1) / 2);
    o.castShadow = o.receiveShadow = true;
    root.add(o);
  }
  return {
    // The street front looks west; `ends` names the party walls left exposed.
    house({ x0, x1, z0, z1 }, { floors, tint, ends = '' }) {
      const h = PLINTH + floors * 3, wide = z1 - z0, colour = new T.Color(tint), n = Math.round(wide / BAY), door = Math.floor(n / 2), inset = 0.28;
      elevation(x0, z0, -PI / 2, wide, floors, colour, door);
      if (ends.includes('n')) elevation(x1, z0, PI, x1 - x0, floors, colour, -1);
      if (ends.includes('s')) elevation(x0, z1, 0, x1 - x0, floors, colour, -1);
      body(x0 + inset, x1, z0 + (ends.includes('n') ? inset : 0), z1 - (ends.includes('s') ? inset : 0), h - 0.02);
      boxes.push({ x0, x1, z0, z1, h });
      // Front steps up to the double doors.
      const mid = z0 + ((door + 0.5) * wide) / n;
      for (let i = 0; i < 4; i++) {
        const rise = PLINTH * (1 - i / 4), o = new T.Mesh(new T.BoxGeometry(0.34, rise, 2.5), step);
        o.position.set(x0 - 0.17 - i * 0.32, BASE + rise / 2, mid);
        o.receiveShadow = o.castShadow = true;
        root.add(o);
      }
      boxes.push({ x0: x0 - 1.35, x1: x0, z0: mid - 1.25, z1: mid + 1.25, h: PLINTH, prop: true });
    },
    finish() {
      const instanced = (geometry, material, list, name) => {
        const o = new T.InstancedMesh(geometry, material, list.length);
        o.name = name;
        list.forEach(([matrix, tint], i) => {
          o.setMatrixAt(i, matrix);
          if (tint) o.setColorAt(i, tint);
        });
        o.layers.set(1);
        o.receiveShadow = true;
        root.add(o);
      };
      for (const [name, list] of runs)
        for (const part of meshes(name)) {
          const painted = /plaster|trim_01/.test(part.material.name) && list[0][1];
          instanced(part.geometry, part.material, list.map(([matrix, tint]) => [m.multiplyMatrices(matrix, part.matrix).clone(), painted ? tint : null]), name);
        }
      instanced(new T.PlaneGeometry(), new T.MeshBasicMaterial(), lamps.map(([matrix, c]) => [matrix, new T.Color(...c)]), 'windows');
      return root;
    },
  };
}
// Shutters, cooling units and tags along the alley walls, clear of anything you can use.
export function dressAlleys(scene, alleys, half, keep) {
  const root = new T.Group();
  root.name = 'Alley fittings';
  let seed = 3391;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const { x, z } of alleys) {
    const placed = new Map(), at = new T.Matrix4(), turn = new T.Matrix4();
    const put = (name, side, y, along) => {
      if (!placed.has(name)) placed.set(name, []);
      placed.get(name).push(at.makeTranslation(x + side * (half - (/ircon/.test(name) ? 0.19 : 0.14)), y, along).multiply(turn.makeRotationY((-side * PI) / 2)).clone());
    };
    for (const side of [-1, 1])
      for (let u = -40 + rnd() * 6; u < 40; u += 7 + rnd() * 7) {
        const kind = rnd();
        put(kind > 0.5 ? 'rustyAircon' : 'aircon', side, 3.1 + rnd() * 1.4, z + u + 1.6);
        if (keep.some((k) => Math.abs(k.x - x - side * half) < 4 && Math.abs(k.z - z - u) < 3.4)) continue;
        put(kind < 0.34 ? 'shutter' : kind < 0.7 ? 'taggedShutter' : 'taggedWindow', side, kind < 0.7 ? 0.14 : 0.75, z + u);
      }
    for (const [name, list] of placed)
      for (const part of meshes(name)) {
        const o = new T.InstancedMesh(part.geometry, part.material, list.length);
        o.name = name;
        list.forEach((matrix, i) => o.setMatrixAt(i, at.multiplyMatrices(matrix, part.matrix)));
        o.layers.set(1);
        root.add(o);
      }
  }
  scene.add(root);
  return root;
}
