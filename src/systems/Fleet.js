import { breathe } from './Pace.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasMap } from '../world.js';
import { flatten, loadModel } from './Models.js';
import { coach } from './Coachwork.js';
import { brought, manifest } from './Imports.js';
import { carPaint, lampLayout, weld } from '../Surfaces.js';

// Collision half-width and half-length, height, and the driver's eye point.
import vehicles from './vehicles.json' with { type: 'json' };
export const catalog = vehicles;
const templates = new Map();
export async function loadFleet() {
  const files = [...new Set(Object.values(catalog).filter((c) => !c.coach).map((c) => c.file).filter(Boolean))];
  await Promise.all(
    files.map(async (file) => {
      const model = await loadModel('assets/cars/' + file + '.glb');
      if (model) templates.set(file, model);
    }),
  );
  const { cars = {}, burnt = [] } = await manifest();
  for (const [name, spec] of Object.entries(catalog)) {
    if (!spec.coach) continue;
    spec.file = name;
    const model = cars[name] && (await brought(cars[name], new T.Box3(new T.Vector3(-spec.w, 0, -spec.l), new T.Vector3(spec.w, spec.h, spec.l))));
    if (model) templates.set(name, adopt(model, name));
    else coaches.add(name);
  }
  for (const entry of burnt) {
    const model = await brought(entry, new T.Box3(new T.Vector3(-0.92, 0, -2.2), new T.Vector3(0.92, 1.4, 2.2)));
    if (model) husks.push(model);
  }
}
// Lofted on first sight, so a car nobody looks at costs nothing at start-up.
const coaches = new Set(), husks = [];
// Give an imported car the wheel nodes that the rest of the game steers and spins.
function adopt(model, name) {
  const root = new T.Group(), body = new T.Group(), at = new T.Vector3(), hubs = new Map();
  body.name = 'Body';
  root.add(body);
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    if (!o.isMesh) return;
    const mesh = new T.Mesh(o.geometry.clone().applyMatrix4(o.matrixWorld), [].concat(o.material)[0].clone());
    mesh.material.name = 'Import ' + name + ' ' + mesh.material.name;
    let part = o, wheel = false;
    for (; part && part !== model; part = part.parent) wheel ||= /wheel|tire|tyre|\brim/i.test(part.name);
    mesh.geometry.computeBoundingBox();
    mesh.geometry.boundingBox.getCenter(at);
    // Four wheels in one mesh cannot turn separately; leave them on the body.
    if (!wheel || Math.abs(at.x) < 0.3) return void body.add(mesh);
    const id = 'Wheel_' + (at.z < 0 ? 'F' : 'R') + (at.x < 0 ? 'L' : 'R');
    if (!hubs.has(id)) {
      const hub = new T.Group();
      hub.name = id;
      hub.position.copy(at);
      hubs.set(id, hub);
      root.add(hub);
    }
    const hub = hubs.get(id);
    mesh.geometry.translate(-hub.position.x, -hub.position.y, -hub.position.z);
    hub.add(mesh);
  });
  const scene = new T.Group();
  scene.add(root);
  return scene;
}
// A burnt-out shell for the back of the lot: an imported one, or ours.
export function husk(i) {
  if (husks.length) return husks[i % husks.length].clone(true);
  const { root } = wreckModel(['Pixie', 'Piebald', 'Mule', 'Brawler'][i % 4], { burnt: true, front: i % 2 === 0, rear: i % 3 !== 0, seed: i + 5 });
  // The fire was long ago and total: soot over bare, rusting metal.
  const charred = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const char = (m) => {
      if (!charred.has(m)) {
        const c = m.clone(), rubber = /tyre|tire|rubber/i.test(m.name);
        c.color?.setHex(rubber ? 0x0b0a09 : [0x2b1a12, 0x1d1713, 0x35200f, 0x231c18][(charred.size + i) % 4]);
        if ('roughness' in c) c.roughness = 0.95;
        if ('metalness' in c) c.metalness = 0.2;
        if ('clearcoat' in c) c.clearcoat = 0;
        if (c.emissive) c.emissive.setHex(0);
        charred.set(m, c);
      }
      return charred.get(m);
    };
    o.material = Array.isArray(o.material) ? o.material.map(char) : char(o.material);
  });
  return root;
}

const shared = new Map();
const lampColors = { Head: [2.6, 2.8, 3.1], Tail: [1.5, 0.02, 0.015], Blue: [0.1, 0.5, 5], Red: [5, 0.08, 0.05], Amber: [4, 1.5, 0.08] };
function material(name, source) {
  if (!shared.has(name))
    shared.set(
      name,
      lampColors[name]
        ? new T.MeshBasicMaterial({ name, color: new T.Color(...lampColors[name]), side: T.DoubleSide })
        : Object.assign(source.clone(), name === 'Glass' ? { depthWrite: false } : null),
    );
  return shared.get(name);
}
// Rotating beacons share materials, so one update flashes every parked unit.
export function flashBeacons(t) {
  const on = (phase) => 0.12 + 1.3 * Math.pow(Math.max(0, Math.sin(t * 9 + phase)), 6);
  for (const [name, phase] of [['Blue', 0], ['Red', 2.4]])
    shared.get(name)?.color.setRGB(...lampColors[name]).multiplyScalar(on(phase));
}

function patientModule(root) {
  const paint = new T.MeshStandardMaterial({ name: 'Module', color: 0xe9ebe6, roughness: 0.38, side: T.DoubleSide }),
    groups = new Map();
  const box = (m, x, y, z, w, h, d) => {
    if (!groups.has(m)) groups.set(m, []);
    groups.get(m).push(new T.BoxGeometry(w, h, d).translate(x, y, z));
  };
  const dark = material('Trim'),
    chrome = material('Chrome');
  box(paint, 0, 1.79, 1.36, 2.2, 1.66, 2.5);
  box(paint, 0, 2.52, 0.02, 1.9, 0.2, 0.35);
  box(chrome, 0, 0.6, 2.7, 2.1, 0.12, 0.24);
  box(dark, 0, 1.68, 2.615, 0.018, 1.4, 0.01);
  for (const s of [-1, 1]) {
    box(dark, s * 0.46, 2.08, 2.615, 0.56, 0.46, 0.012);
    box(chrome, s * 0.1, 1.55, 2.63, 0.035, 0.3, 0.03);
    box(dark, s * 1.104, 2.12, 1.86, 0.012, 0.42, 0.72);
    box(dark, s * 1.103, 1.72, 0.94, 0.008, 1.36, 0.014);
    box(material('Tail'), s * 0.96, 1.2, 2.62, 0.17, 0.3, 0.03);
    for (const z of [0.13, 2.6]) box(material('Red'), s * 0.86, 2.5, z, 0.3, 0.13, 0.06);
    for (const z of [0.5, 1.4, 2.3]) box(material('Red'), s * 1.11, 2.5, z, 0.03, 0.1, 0.22);
  }
  for (const s of [-1, 1]) box(material(s < 0 ? 'Red' : 'Blue'), s * 0.42, 2.04, -0.3, 0.7, 0.14, 0.3);
  box(dark, 0, 1.95, -0.3, 1.64, 0.05, 0.36);
  for (const [m, parts] of groups) root.add(new T.Mesh(mergeGeometries(parts), m));
}

// Vinyl graphics follow the body panels: outward-facing triangles are copied a
// few millimetres off the paint and textured in side projection.
const art = new Map();
function graphics(name, spec) {
  if (!art.has(name)) {
    const width = 2048,
      height = Math.round((2048 * spec.h) / (spec.l * 2));
    const map = canvasMap(width, height, (c) => {
      const Y = (m) => height * (1 - m / spec.h),
        X = (m) => (m / (spec.l * 2)) * width,
        px = height / spec.h;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      if (name === 'Police') {
        c.fillStyle = '#0b2f86';
        c.fillRect(0, Y(0.83), width, 0.26 * px);
        c.fillStyle = '#e7c21c';
        c.fillRect(0, Y(0.86), width, 0.03 * px);
        c.fillStyle = '#fff';
        c.font = `900 ${0.24 * px}px Arial`;
        c.fillText('POLICE', X(2.32), Y(0.695));
        c.fillStyle = '#0b2f86';
        c.font = `bold ${0.13 * px}px Arial`;
        c.fillText('911', X(3.72), Y(0.94));
      } else if (name === 'Taxi') {
        const s = 0.085;
        for (let i = 0; i < (spec.l * 2) / s; i++)
          for (let j = 0; j < 2; j++) {
            c.fillStyle = (i + j) % 2 ? '#101010' : '#f4f1e4';
            c.fillRect(X(i * s), Y(0.82 - j * s), X(s) + 1, s * px + 1);
          }
        c.fillStyle = '#111';
        c.font = `900 ${0.2 * px}px Arial`;
        c.fillText('TAXI', X(1.98), Y(0.52));
      } else {
        c.fillStyle = '#c92a20';
        c.fillRect(0, Y(1.42), width, 0.2 * px);
        c.fillStyle = '#d6e52a';
        c.fillRect(0, Y(1.2), width, 0.05 * px);
        c.fillStyle = '#c92a20';
        c.font = `900 ${0.25 * px}px Arial`;
        c.fillText('AMBULANCE', X(3.86), Y(1.66));
        c.fillStyle = '#1552a8';
        for (const a of [0, 1, 2]) {
          c.save();
          c.translate(X(3.34), Y(2.13));
          c.rotate((a * Math.PI) / 3);
          c.fillRect(-0.06 * px, -0.23 * px, 0.12 * px, 0.46 * px);
          c.restore();
        }
      }
    });
    art.set(
      name,
      new T.MeshStandardMaterial({ name: 'Livery', map, transparent: true, roughness: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    );
  }
  return art.get(name);
}
function livery(root, name, spec) {
  const p = [],
    n = [],
    uv = [],
    a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3(),
    face = new T.Vector3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || !/^(Paint|Module)$/.test(o.material.name)) return;
    const g = flatten(o, root),
      P = g.attributes.position,
      N = g.attributes.normal;
    for (let i = 0; i < g.index.count; i += 3) {
      const ids = [0, 1, 2].map((k) => g.index.getX(i + k));
      a.fromBufferAttribute(P, ids[0]);
      b.fromBufferAttribute(P, ids[1]);
      c.fromBufferAttribute(P, ids[2]);
      face.crossVectors(b.sub(a), c.sub(a)).normalize();
      const side = Math.sign(a.x);
      if (Math.abs(face.x) < 0.55 || Math.abs(a.x) < spec.w * 0.62) continue;
      const order = face.x * side < 0 ? [ids[0], ids[2], ids[1]] : ids;
      for (const k of order) {
        const z = P.getZ(k);
        p.push(P.getX(k) + side * 0.005, P.getY(k), z);
        n.push(side * Math.abs(N.getX(k)), N.getY(k), N.getZ(k));
        uv.push((side < 0 ? z + spec.l : spec.l - z) / (spec.l * 2), P.getY(k) / spec.h);
      }
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  const mesh = new T.Mesh(g, graphics(name, spec));
  mesh.name = 'Livery';
  mesh.renderOrder = 1;
  root.add(mesh);
}

// Finished prototypes hold the livery and module. Every spawned car clones one.
const prototypes = new Map();
export function prototype(name) {
  if (prototypes.has(name)) return prototypes.get(name);
  const spec = catalog[name];
  if (coaches.has(name) && !templates.has(name)) templates.set(name, coach(name, spec));
  const template = spec && templates.get(spec.file);
  if (!template) return null;
  const root = new T.Group();
  root.add(...template.clone(true).children[0].children);
  root.traverse((o) => {
    if (!o.isMesh) return;
    const kind = o.material.name;
    if (kind === 'Paint') weld(o.geometry);
    if (kind === 'Head' || kind === 'Tail') lampLayout(o.geometry);
    if (kind !== 'Paint' && kind !== 'Rim') o.material = material(kind, o.material);
  });
  if (name === 'Ambulance') patientModule(root);
  if (['Police', 'Taxi', 'Ambulance'].includes(name)) livery(root, name, spec);
  root.updateMatrixWorld(true);
  prototypes.set(name, root);
  return root;
}

// Finish every body ahead of time, a car per breath.
export async function pressBodies() {
  for (const name of Object.keys(catalog)) {
    prototype(name);
    await breathe();
  }
}
export function streetCar(name, color, lamps) {
  const source = prototype(name);
  if (!source) return blockCar(name, color);
  const root = source.clone(true),
    paint = carPaint(new T.MeshPhysicalMaterial({ name: 'Paint', color, side: T.DoubleSide }));
  root.name = name;
  let rim;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const kind = o.material.name;
    if (kind === 'Paint') o.material = paint;
    if (kind === 'Rim') o.material = rim ??= o.material.clone();
    if (kind === 'Glass') o.renderOrder = 2;
    if (lamps?.[kind]) o.material = lamps[kind];
    // Only the player's bodywork is mirrored in the road.
    if (!lamps || !/Paint|Rubber|Tail|Module|Import|Stripe/.test(kind)) o.layers.set(1);
    o.castShadow = !!lamps && /Paint|Module|Rubber|Import/.test(kind);
  });
  const wheels = [];
  for (const wheel of root.children.filter((o) => /^Wheel_/.test(o.name))) {
    const hub = new T.Group();
    hub.position.copy(wheel.position);
    root.add(hub);
    hub.add(wheel);
    wheel.position.set(0, 0, 0);
    wheels.push({ wheel, hub, front: /_F/.test(wheel.name), side: Math.sign(hub.position.x) });
  }
  Object.assign(root.userData, { paint, rim, wheels, detailed: true });
  return root;
}

// A single vertex-coloured mesh per wreck keeps a street full of them cheap.
const tints = {
  Trim: 0x0c0d0f, Chrome: 0x7e8388, Interior: 0x151413, Rubber: 0x0a0a0b, Rim: 0x8a8d93, White: 0xc9c8c2,
  Brass: 0x9a6a24, Module: 0xd9dbd6, Head: 0x8f979d, Tail: 0x5e0c0b, Amber: 0xa85a0c,
};
export function wreckModel(name, { color, burnt = false, front = true, rear = true, seed = 1 } = {}) {
  const source = prototype(name),
    spec = catalog[name];
  if (!source) {
    const fallback = blockCar(name, color);
    return { root: fallback };
  }
  const parts = [],
    glass = [],
    beacons = new Map(),
    tint = new T.Color(),
    paint = new T.Color(color ?? spec.color);
  const noise = (x, y, z) => {
    const v = Math.sin(x * 12.99 + y * 78.23 + z * 37.72 + seed * 9.1) * 43758.5453;
    return v - Math.floor(v);
  };
  const wave = (x, y, z) => Math.sin(x * 5.3 + seed) * Math.cos(y * 7.1 + seed * 2) + 0.6 * Math.sin(z * 9 + x * 8 + seed);
  source.updateMatrixWorld(true);
  source.traverse((o) => {
    if (!o.isMesh || o.name === 'Livery') return;
    let panel = o;
    while (panel.parent && panel.parent !== source) panel = panel.parent;
    if ((!front && panel.name === 'FrontBumper') || (!rear && panel.name === 'RearBumper')) return;
    const kind = o.material.name;
    if (kind === 'Glass' && burnt) return;
    const g = flatten(o, source);
    g.deleteAttribute('uv');
    const { position: P } = g.attributes;
    const crash = (z) => {
      // The struck ends fold inward and buckle.
      const f = front ? 0 : T.MathUtils.smoothstep(-z, spec.l - 1.05, spec.l),
        r = rear ? 0 : T.MathUtils.smoothstep(z, spec.l - 0.9, spec.l);
      return [f, r];
    };
    if (!/^Wheel/.test(panel.name))
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i),
          y = P.getY(i),
          z = P.getZ(i),
          [f, r] = crash(z),
          w = wave(x, y, z),
          m = f + r;
        if (!m) continue;
        P.setXYZ(i, x + w * 0.06 * m, y + w * 0.075 * m + (y > 0.6 ? 0.05 * m : 0), z + f * (0.26 + 0.12 * w) - r * (0.22 + 0.1 * w));
      }
    if (!front || !rear) g.computeVertexNormals();
    if (kind === 'Glass') return glass.push(g);
    if (/^(Blue|Red)$/.test(kind) && !burnt) {
      if (!beacons.has(kind)) beacons.set(kind, []);
      beacons.get(kind).push(g);
      return;
    }
    const colors = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
      const y = P.getY(i),
        grain = noise(P.getX(i), y, P.getZ(i));
      tint.copy(kind === 'Paint' ? paint : tint.setHex(tints[kind] ?? 0x333333));
      if (burnt) {
        const rust = T.MathUtils.smoothstep(wave(P.getX(i) * 0.6, y, P.getZ(i) * 0.5), 0.1, 1.1);
        tint.multiplyScalar(0.09).offsetHSL(0, 0, 0.004 + grain * 0.012);
        tint.lerp(new T.Color(0x5a2a12), rust * (kind === 'Paint' || kind === 'Module' ? 0.6 : 0.2));
      } else tint.multiplyScalar(0.72 + 0.2 * grain - 0.3 * Math.max(0, 0.45 - y));
      tint.toArray(colors, i * 3);
    }
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    parts.push(g);
  });
  const root = new T.Group(),
    key = burnt ? 'burnt' : 'wreck';
  if (!shared.has(key))
    shared.set(key, new T.MeshStandardMaterial({ vertexColors: true, roughness: burnt ? 0.93 : 0.46, metalness: burnt ? 0.25 : 0.3, side: T.DoubleSide }));
  const add = (geometries, m) => {
    if (!geometries.length) return;
    const mesh = new T.Mesh(mergeGeometries(geometries), m);
    mesh.layers.set(1);
    root.add(mesh);
    return mesh;
  };
  add(parts, shared.get(key)).castShadow = true;
  add(glass, material('Glass'));
  for (const [kind, list] of beacons) add(list, material(kind));
  if (!burnt) {
    const decal = source.getObjectByName('Livery');
    if (decal && front && rear) {
      const copy = decal.clone();
      copy.layers.set(1);
      root.add(copy);
    }
  }
  return { root };
}
// A torn-off bumper, reused as roadside debris.
export function loosePanel(name, part, color) {
  const node = prototype(name)?.getObjectByName(part);
  if (!node) return null;
  const root = new T.Group(),
    copy = node.clone(true),
    paint = new T.MeshStandardMaterial({ color: color ?? catalog[name].color, roughness: 0.5, metalness: 0.3, side: T.DoubleSide });
  copy.traverse((o) => {
    if (!o.isMesh) return;
    if (o.material.name === 'Paint') o.material = paint;
    o.layers.set(1);
  });
  const c = new T.Box3().setFromObject(copy).getCenter(new T.Vector3());
  copy.position.sub(c);
  root.add(copy);
  return root;
}

// Box-built stand-in used only when a GLB cannot be loaded.
const chassis = new T.BoxGeometry(),
  wheel = new T.CylinderGeometry(0.34, 0.34, 0.22, 12).rotateZ(Math.PI / 2);
const materials = new Map();
function blockCar(name, color) {
  const root = new T.Group();
  root.name = name;
  function part(tint, x, y, z, w, h, d, geometry = chassis) {
    if (!materials.has(tint))
      materials.set(tint, new T.MeshStandardMaterial({ color: tint, roughness: 0.44, side: T.DoubleSide }));
    const m = new T.Mesh(geometry, materials.get(tint));
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    m.layers.set(1);
    root.add(m);
    return m;
  }
  part(color, 0, 0.57, 0, 1.87, 0.53, 4.28);
  part(0x45494b, 0, 0.39, 2.15, 1.83, 0.22, 0.16).name = 'RearBumper';
  for (const side of [-1, 1]) {
    part(color, side * 0.84, 1.1, 0.85, 0.12, 0.65, 0.17);
    part(color, side * 0.82, 1.11, -0.73, 0.09, 0.65, 0.12).rotation.x = -0.31;
    part(0xdce0bd, side * 0.61, 0.67, -2.15, 0.47, 0.13, 0.035);
    part(0xa92026, side * 0.6, 0.69, 2.15, 0.49, 0.12, 0.035);
    for (const z of [-1.38, 1.38]) part(0x191b1d, side * 0.94, 0.36, z, 1, 1, 1, wheel);
  }
  part(color, 0, 1.46, 0.08, 1.74, 0.13, 1.84);
  const glass = part(0x91b4bc, -0.87, 1.13, 0.02, 0.018, 0.46, 1.42);
  glass.material = new T.MeshStandardMaterial({ color: 0x91b4bc, transparent: true, opacity: 0.16 });
  glass.name = 'DriverGlass';
  return root;
}
