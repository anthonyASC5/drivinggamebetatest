import * as T from 'three';
import { flatten, loadModel } from '../systems/Models.js';
import { fitting, forge, forged } from './Forge.js';
import './Stock.js';
import { brought, manifest } from '../systems/Imports.js';
import { blank, melee } from './Catalog.js';

// Where everything bolts on, measured in each model's own space as [y, z].
// `cut` picks the triangles of the magazine and `butt` those of the stock.
const specs = {
  'AK-47': { file: 'ak47', sight: 0.128, muzzle: [0.0975, -0.62], bore: 0.0085, optic: [0.121, -0.02], grip: [0.068, -0.3], stock: [0.082, 0.05], cut: (y, z) => y < 0.047 && z < -0.092 && z > -0.225, butt: (y, z) => z > 0.045, support: [0, 0.05, -0.3], rack: [0.03, 0.105, -0.13] },
  M4: { file: 'm4', sight: 0.137, muzzle: [0.069, -0.49], bore: 0.0085, optic: [0.129, -0.03], grip: [0.03, -0.24], stock: [0.1, 0.085], cut: (y, z) => y < 0.028 && z < -0.036 && z > -0.125, butt: (y, z) => z > 0.09, support: [0, 0.038, -0.22], rack: [0, 0.112, 0.05] },
  LMG: { file: 'lmg', sight: 0.13, muzzle: [0.069, -0.88], bore: 0.012, optic: [0.118, -0.06], grip: [0.03, -0.36], stock: [0.07, 0.14], mag: ['Belt', -0.045, -0.035, -0.22], support: [0, 0.02, -0.34], rack: [0.045, 0.07, -0.08] },
  'Desert Eagle': { file: 'revolver', sight: 0.078, muzzle: [0.055, -0.26], bore: 0.0095, optic: [0.0745, -0.1], cut: (y, z) => y < 0.071 && y > 0.024 && z < -0.028 && z > -0.081, support: [-0.012, -0.03, 0.012], rack: [0, 0.06, -0.06], pivot: [-0.004, 0.026] },
  P90: { sight: 0.172, muzzle: [0.07, -0.265], bore: 0.0085, optic: [0.152, -0.03], grip: [-0.05, -0.07], support: [0, -0.02, -0.07], rack: [-0.03, 0.09, -0.12] },
  Sniper: { sight: 0.163, muzzle: [0.094, -0.67], bore: 0.0105, support: [0, 0.03, -0.27], rack: [0.055, 0.053, 0.055] },
  'Grenade Launcher': { sight: 0.156, muzzle: [0.1, -0.42], optic: [0.15, -0.05], support: [0, 0.02, -0.225], rack: [0, 0.09, 0.05], pivot: [-0.03, 0.03] },
  Magnum: { sight: 0.104, muzzle: [0.071, -0.246], bore: 0.0095, optic: [0.09, -0.09], support: [-0.012, -0.03, 0.012], rack: [0.02, 0.09, 0.03], pivot: [-0.018, 0.04] },
  'MAC-10': { sight: 0.136, muzzle: [0.088, -0.24], bore: 0.0098, optic: [0.114, 0], support: [0, 0.005, -0.145], rack: [0, 0.125, -0.05] },
  'AKS-74U': { sight: 0.142, muzzle: [0.076, -0.476], bore: 0.0085, optic: [0.114, -0.04], grip: [0.05, -0.25], stock: [0.07, 0.07], support: [0, 0.045, -0.26], rack: [0.035, 0.09, -0.06] },
  Carbine: { sight: 0.143, muzzle: [0.092, -0.525], bore: 0.0085, optic: [0.128, -0.03], grip: [0.064, -0.25], stock: [0.08, 0.08], support: [0, 0.06, -0.26], rack: [0.035, 0.104, -0.1] },
  'AS VAL': { sight: 0.138, muzzle: [0.084, -0.57], bore: 0.0095, optic: [0.123, -0.03], grip: [0.052, -0.235], stock: [0.08, 0.07], support: [0, 0.05, -0.235], rack: [0.035, 0.092, -0.08] },
  'Pump Shotgun': { sight: 0.118, muzzle: [0.099, -0.66], bore: 0.0118, optic: [0.112, -0.05], stock: [0.07, 0.08], support: [0, 0.044, -0.35], rack: [0, 0.05, -0.3] },
  'Hunting Rifle': { sight: 0.156, muzzle: [0.094, -0.62], bore: 0.0088, stock: [0.065, 0.1], support: [0, 0.035, -0.27], rack: [0.05, 0.056, 0.06] },
  Grenade: { sight: 0.1, muzzle: [0.03, -0.1] },
  'Gravity-9': { sight: 0.168, muzzle: [0.09, -0.4], support: [0, 0.022, -0.17], rack: [0, 0.12, 0.02] },
};
const sources = new Map();
export async function loadArsenal() {
  await Promise.all(
    Object.entries(specs).map(async ([name, spec]) => {
      if (!spec.file) return;
      const model = await loadModel('assets/weapons/' + spec.file + '.glb');
      if (model) sources.set(name, split(model, spec));
    }),
  );
  const { guns = {} } = await manifest();
  for (const [name, entry] of Object.entries(guns)) {
    if (!forged(name)) continue;
    const model = await brought(entry, new T.Box3().setFromObject(forge(name)));
    // Whatever lies behind the hand is a stock, and never near the camera.
    if (model) sources.set(name, split(model, { butt: melee(name) ? null : (y, z) => z > 0.08 }));
  }
}
// Separate the magazine and stock from an imported model once, up front.
function split(model, { cut, butt }) {
  const pieces = [];
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    if (!o.isMesh) return;
    const g = flatten(o, model), { position } = g.attributes, groups = { body: [], mag: [], butt: [] };
    for (let i = 0; i < g.index.count; i += 3) {
      const ids = [0, 1, 2].map((k) => g.index.getX(i + k)), y = Math.max(...ids.map((k) => position.getY(k))), z = ids.reduce((a, k) => a + position.getZ(k) / 3, 0);
      groups[cut?.(y, z) ? 'mag' : butt?.(y, z) ? 'butt' : 'body'].push(...ids);
    }
    for (const [part, index] of Object.entries(groups)) if (index.length) pieces.push({ part, geometry: g.clone().setIndex(index), material: o.material, slot: o.material.name });
  });
  return pieces;
}
export const hasGun = (name) => sources.has(name) || forged(name);
const painted = /Steel|Trim|Skin|Chrome|steel|poly|green/;
const materials = new Map();
// `shade` turns a colour into a material for the first-person rig; without it
// the parts keep their physical materials.
function material(source, slot, finish, shade) {
  const tint = finish && painted.test(slot) ? finish : '', key = source.uuid + tint + !!shade;
  if (!materials.has(key)) {
    let m;
    if (shade) {
      const c = source.map ? new T.Color(1, 1, 1) : source.color.clone().lerp(new T.Color(1, 1, 1), 0.06).multiplyScalar(source.metalness > 0.8 ? 1.5 : 2);
      if (tint) c.set(tint).multiplyScalar(1.35);
      m = shade(c);
      if (source.map) m.map = source.map;
    } else {
      m = source.clone();
      if (tint) {
        m.color.set(tint);
        if (tint === '#d3a13a') Object.assign(m, { metalness: 1, roughness: 0.2 });
      }
    }
    m.side = T.DoubleSide;
    materials.set(key, m);
  }
  return materials.get(key);
}
// Build one weapon with its fitted parts. The magazine keeps its own group so
// that reloading and inspecting can take it out.
export function assemble(name, build = blank(), shade = null) {
  const spec = specs[name] || {}, group = new T.Group(), body = new T.Group(), mag = new T.Group();
  mag.name = 'mag';
  group.add(body, mag);
  const place = (geometry, source, slot, parent) => {
    const mesh = new T.Mesh(geometry, material(source, slot, build.finish, shade));
    if (!shade) mesh.castShadow = true;
    mesh.layers.set(1);
    parent.add(mesh);
    return mesh;
  };
  const bolt = (part, parent, x, y, z) => {
    part.traverse((o) => {
      if (o.isMesh) {
        o.layers.set(1);
        if (o.name !== 'reticle') o.material = material(o.material, o.userData.slot || '', o.userData.slot === 'rubber' ? null : build.finish, shade);
      }
    });
    part.position.set(x, y, z);
    parent.add(part);
    return part;
  };
  if (sources.has(name))
    for (const { part, geometry, material: m, slot } of sources.get(name)) {
      // The first-person copy loses whatever would sit behind the camera.
      if (part === 'butt' && (shade || build.stock)) continue;
      place(geometry, m, slot, part === 'mag' ? mag : body);
    }
  else if (forged(name)) {
    const model = forge(name), inner = model.getObjectByName('mag');
    Object.assign(group.userData, model.userData);
    if (inner) {
      mag.position.copy(inner.position);
      inner.position.set(0, 0, 0);
      bolt(inner, mag, 0, 0, 0);
    }
    bolt(model, body, 0, 0, 0);
    const butt = model.getObjectByName('butt');
    if (butt) butt.visible = !shade && !build.stock;
  }
  if (spec.mag) {
    const [part, x, y, z] = spec.mag;
    mag.position.set(x, y, z);
    bolt(forge(part), mag, 0, 0, 0);
  }
  // A longer magazine is the same one drawn out along its length.
  if (build.magazine === 2) {
    if (name === 'P90') mag.scale.set(1.12, 1.5, 1);
    else if (spec.pivot) mag.scale.set(1, 1, 1.12);
    else {
      mag.scale.y = 1.32;
      if (!spec.mag && sources.has(name)) mag.position.y = 0.012;
    }
  }
  let sight = spec.sight ?? 0.1, muzzle = spec.muzzle?.[1] ?? -0.3;
  if (spec.optic && build.optic) {
    bolt(fitting('optic', build.optic), body, 0, ...spec.optic);
    sight = spec.optic[0] + [0, 0.029, 0.032, 0.032][build.optic];
    const irons = body.getObjectByName('irons');
    if (irons) irons.visible = false;
  }
  if (spec.muzzle && build.muzzle && spec.bore) {
    bolt(fitting('muzzle', build.muzzle, spec.bore), body, 0, ...spec.muzzle);
    muzzle -= [0, 0.05, 0.06, 0.16][build.muzzle];
  }
  if (spec.grip && build.grip) bolt(fitting('grip', build.grip), body, 0, ...spec.grip);
  if (spec.stock && build.stock && !shade) bolt(fitting('stock', build.stock), body, 0, ...spec.stock);
  Object.assign(group.userData, { spec, name, pump: body.getObjectByName('pump'), sight, muzzle, bore: spec.muzzle?.[0] ?? 0, mag, rest: mag.position.clone(), support: spec.support, rack: spec.rack, pivot: spec.pivot });
  return group;
}
export const worldGun = (name, build) => assemble(name, build);
// Points the workbench hangs its dots on.
export function mounts(name) {
  const s = specs[name] || {}, at = (p, dy = 0) => p && new T.Vector3(0, p[0] + dy, p[1]);
  return {
    optic: at(s.optic, 0.02), muzzle: at(s.muzzle), grip: at(s.grip, -0.01), stock: at(s.stock)?.add(new T.Vector3(0, 0, 0.08)),
    magazine: { 'AK-47': new T.Vector3(0, -0.04, -0.17), M4: new T.Vector3(0, -0.03, -0.085), LMG: new T.Vector3(-0.05, -0.04, -0.22), 'Desert Eagle': new T.Vector3(0, 0.05, -0.055), P90: new T.Vector3(0, 0.14, 0.08), Sniper: new T.Vector3(0, -0.01, -0.105) }[name] ?? (forged(name) && forge(name).getObjectByName('mag')?.position.clone()),
  };
}
