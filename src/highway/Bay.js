import * as T from 'three';
import { streetLights } from '../graphics.js';
import { rollShutter } from '../systems/Shutter.js';
import { batch } from '../systems/Suite.js';
import { surface } from './Shaders.js';

// The workshop under the expressway. It stands exactly where the city's garage
// does in its own space, so the same screen, camera and shutter work in both.
export function bay(noise, wind) {
  const scene = new T.Scene(), root = new T.Group(), k = batch(3);
  scene.background = new T.Color(0x05070a);
  scene.add(root);
  const lit = (r, g, b) => new T.MeshBasicMaterial({ color: new T.Color(r, g, b) }), lights = streetLights(scene, lit);
  const painted = (color, roughness = 0.5) => surface(color, { key: null, kind: 'painted', roughness });
  const wall = surface(0x8d8b86, { scale: 0.34 }), floor = surface(0x5d6066, { key: 'slab', scale: 0.3, relief: 0.35, kind: 'polish', roughness: 0.34, roughnessMap: null }), dark = painted(0x1b1e22), red = painted(0x8a1d1a, 0.34), steel = surface(0x8e959b, { key: null, kind: 'metal', roughness: 0.36, metalness: 0.92 }), rubber = surface(0x101012, { key: null, kind: 'rubber' }), white = lit(3.6, 3.9, 4.3), amber = lit(4, 1.7, 0.2), line = painted(0xc9a227, 0.7), wood = surface(0x8d6a45, { key: 'planks', scale: 0.8, kind: 'wood' });
  // Tiled by the metre.
  for (const m of [wall, floor, dark, red, steel, rubber, line, wood]) m.userData.scale = 1;
  const X = 31.5, Z = -180;
  k.box(floor, X, 0.07, Z, 25, 0.14, 24, 0);
  k.box(wall, 44.2, 3.2, Z, 0.6, 6.4, 25, 0);
  for (const s of [-1, 1]) {
    k.box(wall, X, 3.2, Z + s * 12.2, 25.4, 6.4, 0.6, 0);
    k.box(wall, 19.4, 3.2, Z + s * 10.8, 0.9, 6.4, 3, 0);
    // Pilasters with a light in every bay between them.
    for (let i = 0; i < 6; i++) k.box(wall, 21.4 + i * 4.3, 3.1, Z + s * 11.75, 0.7, 6.2, 0.45, 0.04);
    for (let i = 0; i < 5; i++) k.box(white, 23.55 + i * 4.3, 4.9, Z + s * 11.86, 2.6, 0.07, 0.06, 0);
    k.box(line, X - 1, 0.146, Z + s * 3.1, 17, 0.012, 0.1, 0);
    k.pipe(steel, [[20, 5.7, Z + s * 11.4], [30, 5.75, Z + s * 11.4], [43.6, 5.7, Z + s * 11.4]], 0.08, 14, 30);
    k.pipe(red, [[20, 5.4, Z + s * 11.5], [30, 5.42, Z + s * 11.5], [43.6, 5.4, Z + s * 11.5]], 0.045, 12, 30);
  }
  k.box(wall, 19.4, 6.2, Z, 0.9, 1.1, 24, 0);
  k.box(dark, X, 6.5, Z, 26, 0.3, 25, 0);
  for (let i = 0; i < 7; i++) {
    k.box(steel, 21 + i * 3.6, 6.16, Z, 0.2, 0.42, 24, 0.02);
    for (const s of [-1, 1]) k.box(white, 22.8 + i * 3.6, 6.02, Z + s * 3.6, 0.16, 0.05, 5.2, 0);
  }
  // Tool chests, bench, tyre racks, jacks and drums along the back and sides.
  for (let i = 0; i < 5; i++) {
    const z = Z - 8.6 + i * 1.7;
    k.box(red, 43.4, 0.74, z, 0.8, 1.05, 1.55, 0.03);
    for (let d = 0; d < 5; d++) {
      k.box(dark, 42.99, 0.4 + d * 0.19, z, 0.02, 0.012, 1.46, 0);
      k.rod(steel, 42.96, 0.48 + d * 0.19, z, 0.011, 0.9, 'z', 10);
    }
  }
  k.box(wood, 43.2, 1.32, Z - 5.2, 1.1, 0.08, 8.8, 0.02);
  k.box(dark, 43.84, 2.5, Z - 5.2, 0.05, 1.7, 8.4, 0.01);
  for (let i = 0; i < 26; i++) k.rod(steel, 43.76, 2 + (i % 3) * 0.42, Z - 9 + i * 0.3, 0.014 + (i % 4) * 0.006, 0.22 + (i % 5) * 0.06, 'y', 10);
  const tyre = (x, y, z, axis) => {
    const g = new T.LatheGeometry([[0.2, -0.12], [0.3, -0.13], [0.345, -0.09], [0.35, 0], [0.345, 0.09], [0.3, 0.13], [0.2, 0.12]].map((p) => new T.Vector2(...p)), 36);
    if (axis === 'z') g.rotateX(Math.PI / 2);
    g.translate(x, y, z);
    k.add(rubber, g);
  };
  for (let r = 0; r < 3; r++) {
    for (const y of [0, 0.5]) k.rod(steel, 43.3 + y, 0.62 + r * 0.95, Z + 6.3, 0.03, 6.4, 'z', 12);
    for (let i = 0; i < 18; i++) tyre(43.55, 1.0 + r * 0.95, Z + 3.4 + i * 0.34, 'z');
  }
  for (const z of [3, 9.6]) for (const x of [43.3, 43.8]) k.rod(steel, x, 1.7, Z + z, 0.04, 3.3, 'y', 12);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4 - (i % 2); j++) tyre(24 + i * 0.9, 0.27 + j * 0.26, Z + 10.6, 'y');
  for (let i = 0; i < 3; i++) {
    k.rod(i % 2 ? red : painted(0x24476b, 0.4), 36 + i * 0.7, 0.6, Z + 10.8, 0.29, 0.9, 'y', 26);
    k.rod(steel, 36 + i * 0.7, 1.05, Z + 10.8, 0.3, 0.03, 'y', 26);
  }
  // A two-post lift folded back, and a neon-free sign that is simply cut steel.
  for (const s of [-1, 1]) {
    k.box(red, 38.6, 2, Z + s * 9.6, 0.34, 3.8, 0.4, 0.03);
    k.box(steel, 38.6, 0.2, Z + s * 9.6, 0.9, 0.12, 0.8, 0.02);
  }
  // Outside: the access road, a retaining wall and the lights of the ramp.
  k.box(surface(0x3b3c3f, { key: 'asphalt', scale: 0.3 }), -6, 0.02, Z, 50, 0.06, 26, 0);
  for (const s of [-1, 1]) {
    k.box(wall, -6, 3, Z + s * 13, 50, 6.4, 0.6, 0);
    for (let i = 0; i < 9; i++) k.box(white, 15 - i * 5.4, 4.6, Z + s * 12.6, 1.5, 0.1, 0.08, 0);
  }
  k.box(wall, -31, 3, Z, 0.6, 6.4, 27, 0);
  k.box(dark, -6, 6.4, Z, 50, 0.4, 27, 0);
  k.box(amber, 18.86, 5.75, Z + 9.6, 0.05, 0.12, 0.12, 0);
  const made = k.end();
  made.traverse((o) => o.isMesh && ((o.receiveShadow = true), o.layers.set(1)));
  root.add(made);
  const lamp = (x, y, z, color, power, range) => {
    const l = new T.PointLight(color, power, range, 1.7);
    l.position.set(x, y, z);
    l.userData.indoor = true;
    lights.fixture(l);
  };
  lamp(27, 5.2, Z - 5, 0xe6efff, 88, 17);
  lamp(27, 5.2, Z + 5, 0xe6efff, 88, 17);
  lamp(37, 5.2, Z - 5, 0xffead0, 80, 16);
  lamp(37, 5.2, Z + 5, 0xffead0, 80, 16);
  lamp(11, 4.6, Z, 0xdfe9ff, 60, 20);
  lamp(-6, 4.6, Z, 0xdfe9ff, 60, 22);
  const shutter = rollShutter(scene);
  Object.assign(scene.userData, { daylight: 0, indoors: true, tone: [0xdfe8f5, 0x5a5650, 0.62], flash: { intensity: 0, position: new T.Vector3() }, target: new T.Vector3(32, 1, -180) });
  return {
    scene, shutter,
    world: { lights, beacon: { position: new T.Vector3(0, -99, 0), intensity: 0 }, halo: { opacity: 0 }, noise, road: { material: {}, visible: true }, wind, architectureLOD() {}, reflect() {}, fx: null },
    dispose() {
      scene.traverse((o) => {
        if (o.isLight) o.dispose?.();
        else if (o.isMesh) {
          o.geometry.dispose();
          for (const m of [o.material].flat()) m.dispose();
          if (o.isInstancedMesh) o.dispose();
        }
      });
    },
  };
}
