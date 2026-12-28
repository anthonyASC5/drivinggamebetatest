import { lightingFixtures, streetLights } from './graphics.js';
import { buildExchange } from './systems/Exchange.js';
import { buildPark, park as parkSite } from './Park.js';
import { fabrics } from './effects/Cloth.js';
import { trees } from './Trees.js';
import { surfaces } from './Surfaces.js';
import { architecture } from './Architecture.js';
import { buildMotel } from './Motel.js';
import { brownstones } from './Brownstones.js';
import * as T from 'three';
import { rollShutter } from './systems/Shutter.js';

export const garage = { x: 32, z: -180, front: 19, halfWidth: 9 };
// Selected blocks have one straight brick lane. The rest are continuous frontage.
export const alleys = [
  { x: 46, z: 60 },
  { x: -46, z: 60 },
  { x: 166, z: 60 },
  { x: -166, z: 60 },
  { x: -74, z: -180 },
  { x: 74, z: 180 },
  { x: -166, z: -180 },
];
export const alleyHalf = 4.5;
export const hotel = { x: 212, z: -60 };
// The car lot takes the eastern frontage of the block north of the hotel.
export const lot = { x: 207.6, z: -180, w: 26, d: 78 };
export const roads = [-240, -120, 0, 120, 240];
export function canvasMap(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'));
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
export function buildWorld(scene) {
  let seed = 412;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const boxes = [],
    batches = new Map(),
    cube = new T.BoxGeometry();
  const standard = (color, opts = {}) => new T.MeshStandardMaterial({ color, ...opts });
  const lit = (r, g, b) => new T.MeshBasicMaterial({ color: new T.Color(r, g, b) });
  const lights = streetLights(scene, lit);
  const maps = surfaces(),
    finish = maps.finish;
  const concrete = finish(0x87837b),
    walk = finish(0xa8a399, { pavement: true }),
    steel = finish(0x41434a, { metalness: 0.48 }),
    dark = finish(0x171b23);
  const ivory = finish(0xd8d4c4),
    yellow = finish(0xffb31d),
    ice = lit(0.93, 1.03, 1.24);
  const red = lit(2.4, 0.04, 0.019),
    green = lit(0.05, 1.55, 0.62);
  let pole;
  const falling = new Set();
  function beginPole(lx,lz,h) {
    const collider = { x0: lx - 0.18, x1: lx + 0.18, z0: lz - 0.18, z1: lz + 0.18, h, prop: true };
    boxes.push(collider);
    pole = { pivot: new T.Vector3(lx, 0, lz), parts: [], angle: 0 };
    const fixture = pole;
    collider.topple = (dx, dz) => {
      collider.disabled = true;
      fixture.axis = new T.Vector3(dz, 0, -dx).normalize();
      falling.add(fixture);
      if (fixture.bulb) fixture.bulb.off = true;
    };
  }
  function box(mat, x, y, z, w, h, d, angle = 0, geo = cube) {
    if (!batches.has(mat)) batches.set(mat, { geo, items: [] });
    batches.get(mat).items.push([x, y, z, w, h, d, angle, pole]);
  }
  function block(x, z, w, d) {
    boxes.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
  }
  // Pack tangent perturbation and wetness into a tileable road texture.
  const n = 1024,
    data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (x + y * n) * 4,
        u = (x * 2 * Math.PI) / n,
        v = (y * 2 * Math.PI) / n;
      data[i] = rand() * 255;
      data[i + 1] = rand() * 255;
      data[i + 2] =
        128 +
        35 * Math.sin(u * 2 + Math.sin(v * 3)) +
        28 * Math.sin(v * 4 + Math.sin(u * 6)) +
        18 * Math.sin(u * 9 + v * 8) +
        30 * (rand() - 0.5);
      data[i + 3] = 255;
    }
  // Thin branching fissures in the fourth channel, continuous at tile edges.
  for (let j = 0; j < 61; j++) {
    let x = rand() * n,
      y = rand() * n,
      a = rand() * Math.PI * 2;
    const count = 45 + rand() * 250;
    for (let k = 0; k < count; k++) {
      a += (rand() - 0.5) * 0.61;
      x += Math.cos(a);
      y += Math.sin(a);
      const index = (Math.floor(x + n) % n) + (Math.floor(y + n) % n) * n;
      data[index * 4 + 3] = 18;
      data[((index + 1) % (n * n)) * 4 + 3] = 88;
    }
  }
  const noise = new T.DataTexture(data, n, n);
  noise.wrapS = noise.wrapT = T.RepeatWrapping;
  noise.generateMipmaps = true;
  noise.anisotropy = 8;
  noise.magFilter = T.LinearFilter;
  noise.minFilter = T.LinearMipmapLinearFilter;
  noise.needsUpdate = true;
  // Everything about the carriageway, markings included, is in effects/Road.js.
  const asphalt = standard(0xffffff, { roughness: 0.85 });
  const road = new T.Mesh(new T.PlaneGeometry(610, 610), asphalt);
  road.rotation.x = -Math.PI / 2;
  road.receiveShadow = true;
  road.layers.set(1);
  scene.add(road);

  const brokenPoles = [];
  // Lower the harbor surface beneath the seawalls so the city reads as an island.
  box(standard(0x102b32, { roughness: 0.24, metalness: 0.42 }), 0, -1.8, 0, 1200, 0.12, 1200);
  // Running-bond pavers, tiled every 3.85 m by the shared finish shader.
  const brick = finish(0xffffff, {
    map: canvasMap(1024, 1024, (c) => {
      c.fillStyle = '#4a4440';
      c.fillRect(0, 0, 1024, 1024);
      for (let row = 0; row < 32; row++)
        for (let k = -1; k < 16; k++) {
          // Wrap the split brick so both tile edges share its color.
          const n = Math.sin(((k + 16) % 16) * 91.7 + row * 47.3) * 9301,
            t = n - Math.floor(n);
          c.fillStyle = `hsl(${9 + t * 9} ${32 + t * 12}% ${43 + ((t * 7) % 1) * 15}%)`;
          c.fillRect(k * 64 + (row % 2) * 32 + 2, row * 32 + 2, 60, 28);
        }
    }),
  });
  const corners = [];
  const ribs = finish(0x434550, { metalness: 0.62 });
  const buildings = architecture(scene, box, block, corners, maps, rand);
  const { tower } = buildings;
  const terrace = brownstones(scene, boxes);
  let exchange;
  const fabric = fabrics(scene);
  // Lots taken over by the park and the Exchange still consume their share of
  // the random stream, so the rest of the city keeps its layout.
  const vacant = architecture(scene, () => {}, () => {}, [], maps, rand).tower;
  for (let x = -300; x <= 300; x += 120)
    for (let z = -300; z <= 300; z += 120) {
      box(walk, x, 0.024, z, 98.4, 0.2, 98.4);
      boxes.push({ x0: x - 49.1, x1: x + 49.1, z0: z - 49.1, z1: z + 49.1, curb: true });
      for (let i of [-1, 1]) {
        box(ivory, x + i * 49, 0.12, z, 0.35, 0.13, 98);
        box(ivory, x, 0.12, z + i * 49, 98, 0.13, 0.35);
      }
      const alley = alleys.find((a) => Math.abs(a.x - x) < 60 && a.z === z);
      if (alley) box(brick, alley.x, 0.087, z, alleyHalf * 2 + 0.6, 0.11, 97.6);
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          let h = i === 0 && j === 0 ? 70 + rand() * 110 : 9 + rand() ** 2 * 67;
          if (Math.abs(x) === 60 && i === -Math.sign(x) && z === 60)
            h = (x < 0 ? [15, 32, 9] : [22, 10, 24])[j + 1];
          if (Math.abs(x) === 60 && i === -Math.sign(x) && z === -60)
            h = (x < 0 ? [55, 36, 19] : [43, 29, 17])[j + 1];
          if (x === 60 && z === -180 && i === -1 && j === 0) continue;
          if (x === -60 && z === 60 && i === 1 && j === 1) continue;
          // The enterable hotel replaces this block's frontage on the eastern avenue.
          const byHotel = x === 180 && z === hotel.z && i === 1;
          if (byHotel && !j) continue;
          // Neighbors meet at shared walls, except where a lane separates two columns.
          const edge = (side) => {
            const at = x + side * 14;
            return alley?.x === at ? at + (i * 28 + x > at ? 1 : -1) * (alleyHalf + 0.3) : at;
          };
          const outerX = 39.5 + rand() * 2,
            outerZ = 39.5 + rand() * 2;
          const x0 = i < 0 ? x - outerX : edge(i > 0 ? 1 : -1),
            x1 = i > 0 ? x + outerX : edge(i < 0 ? -1 : 1);
          const party = byHotel ? 16.5 : 14;
          const z0 = j < 0 ? z - outerZ : z + (j > 0 ? party : -party),
            z1 = j > 0 ? z + outerZ : z + (j < 0 ? -party : party);
          if (x === -60 && z === 60 && i === -1 && j === 1) {
            exchange = buildExchange(scene, lights, fabric, { x0, x1, z0, z1 });
            boxes.push({ x0, x1, z0, z1, h: exchange.top.y });
          }
          // A terrace of brownstones faces the hotel across the avenue.
          const row = x === 300 && z === hotel.z && i === -1;
          if (row) terrace.house({ x0, x1, z0, z1 }, [{ floors: 5, tint: 0xa58f80, ends: 'n' }, { floors: 4, tint: 0xe8dccb }, { floors: 5, tint: 0xb57d66, ends: 's' }][j + 1]);
          const taken = row || (x === 180 && z === lot.z && i === 1) || (x === parkSite.x && z === parkSite.z) || (x === -60 && z === 60 && i === -1 && j === 1);
          (taken ? vacant : tower)((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, h, true);
        }
    }
  for (let i = -10; i <= 10; i++)
    for (let j of [-1, 1]) {
      tower(i * 39, 395 * j, 34, 35, 42 + rand() * 160);
      tower(395 * j, i * 39, 35, 34, 42 + rand() * 160);
    }
  const architectureLOD = buildings.finish();
  terrace.finish();
  const halo = new T.MeshBasicMaterial({
    map: canvasMap(128, 128, (c) => {
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      ['#fff7dfee', '#ffbb5599', '#ff982930', '#fc761300'].forEach((v, i) =>
        g.addColorStop([0, 0.06, 0.25, 1][i], v),
      );
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 128);
    }),
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const plane = new T.PlaneGeometry();
  for (let axis of [0, 1])
    for (let r of roads) {
      function part(m, x, y, z, w, h, d, g = cube) {
        box(m, axis ? z : x + r, y, axis ? x + r : z, w, h, d, axis ? Math.PI / 2 : 0, g);
      }
      for (let s of [-1, 1]) {
        part(steel, 0, 0.45, s * 299, 22, 0.9, 0.65);
        for (let j = -5; j <= 5; j++) part(j % 2 ? yellow : dark, j * 2, 0.6, s * 299, 2, 0.5, 0.7);
        if (axis) block(s * 299, r, 0.7, 22);
        else block(r, s * 299, 22, 0.7);
      }
      for (let mid = -300; mid <= 300; mid += 120)
        for (let s of [-1, 1]) {
          for (let k = -1; k <= 1; k++) {
            const z = mid + 32 * k;
            if (!axis && r === 0 && (mid === -60 || (mid === 60 && s === 1 && k === 0))) continue;
            if (!axis && r === 0 && s === -1 && z === 92) continue;
            const lx = axis ? z : s * 11.6 + r,
              lz = axis ? s * 11.6 + r : z;
            // Keep the park gates clear.
            if (!k && Math.max(Math.abs(lx - parkSite.x), Math.abs(lz - parkSite.z)) < 52) continue;
            // Nothing stands in the car lot's gate or the supermarket's doorway.
            if (!axis && r === 240 && s === -1 && (z === lot.z || z === 60)) continue;
            beginPole(lx,lz,9);
            if (!axis && r === 120 && k === 0 && s === 1 && Math.abs(mid) < 190) {
              part(steel, s * 11.6, 1.62, z, 0.18, 3.24, 0.18);
              part(steel, s * 11.1, 2.24, z, 1.55, 0.14, 0.18);
              pole = null;
              brokenPoles.push({ x: lx - 0.45, z: lz });
              continue;
            }
            part(steel, s * 11.6, 4.45, z, 0.18, 8.9, 0.18);
            part(dark, s * 11.6, 0.75, z, 0.4, 1.5, 0.4);
            part(steel, s * 10.05, 8.85, z, 3.3, 0.13, 0.15);
            part(dark, s * 8.4, 8.85, z, 1.45, 0.22, 0.62);
            part(
              lights.register(axis ? z : r + s * 8.4, 8.69, axis ? r + s * 8.4 : z),
              s * 8.4,
              8.71,
              z,
              1.32,
              0.09,
              0.56,
            );
            pole.bulb = lights.last;
            part(halo, s * 8.4, 8.6, z, 4, 4, 1, plane);
            pole = null;
          }
          // Keep curbs mountable. The underpass has its own solid walls.
          const signalZ = mid + s * 48, signalX = r + s * 11.35;
          beginPole(axis ? signalZ : signalX, axis ? signalX : signalZ, 6.3);
          part(steel, s * 11.35, 3.15, mid + s * 48, 0.16, 6.3, 0.16);
          part(steel, s * 8.4, 6.2, mid + s * 48, 6, 0.14, 0.14);
          part(dark, s * 5.5, 5.5, mid + s * 48, 0.53, 1.42, 0.46);
          part(axis ? red : green, s * 5.5, axis ? 5.93 : 5.07, mid + s * 48, 0.32, 0.32, 0.49);
          pole = null;
        }
    }
  const wind = trees(scene, boxes, rand, maps);
  const park = buildPark(scene, boxes, lights, noise, wind);
  // Vertical, two-sided lightboxes on storefronts.
  function lightbox(x, z, title, hue) {
    const face = canvasMap(128, 768, (c) => {
        c.fillStyle = '#0b0c0f';
        c.fillRect(0, 0, 128, 768);
        c.strokeStyle = hue;
        c.lineWidth = 7;
        c.strokeRect(5, 5, 118, 758);
        c.fillStyle = hue;
        c.font = 'bold 82px Arial';
        c.textAlign = 'center';
        const step = 640 / title.length;
        for (let i = 0; i < title.length; i++) c.fillText(title[i], 64, 95 + step * (i + 0.5));
      });
    const mat = new T.MeshStandardMaterial({ map: face, emissiveMap: face, emissive: 0xffffff, emissiveIntensity: 1.7, roughness: 0.3 });
    box(steel, x, 11.9, z, 1.82, 10, 0.42);
    box(mat, x, 11.9, z, 1.68, 9.86, 0.45);
  }
  lightbox(-15.7, 76, 'MOTEL', '#ff7047');
  const motelLights = buildMotel(scene, box, boxes, {
    concrete,
    steel,
    dark,
    ivory,
    lit,
    finish,
    fixture: lights.fixture,
  });
  lightbox(16.3, -192, 'GARAGE', '#f3f6ff');
  // Open west face, with solid side and back walls and a clear apron.
  const lime = lit(0.86, 0.92, 1.05),
    bay = standard(0x30394a, { roughness: 0.28, metalness: 0.35 });
  function wall(x, z, w, d) {
    box(steel, x, 3.5, z, w, 7, d);
    block(x, z, w, d);
    boxes.at(-1).h = 7;
  }
  wall(44, -180, 1, 25);
  for (const s of [-1, 1]) {
    wall(31.25, -180 + s * 12, 24.5, 1);
    wall(19.5, -180 + s * 10.5, 1, 3);
    box(lime, 18.94, 3.13, -180 + s * 9.1, 0.15, 6, 0.2);
    box(ice, 31, 5.96, -180 + s * 5, 21, 0.1, 0.28);
    box(lime, 31, 1.4, -180 + s * 11.43, 23, 0.2, 0.06);
    box(yellow, 28, 0.156, -180 + s * 3.2, 29, 0.025, 0.13);
    for (let j = 0; j < 6; j++) {
      box(ribs, 21 + j * 4, 3, -180 + s * 11.32, 0.45, 6, 0.3);
      box(ice, 21 + j * 4, 3.6, -180 + s * 11.13, 0.11, 3.9, 0.08);
    }
  }
  box(bay, 31, 0.128, -180, 24, 0.035, 23);
  box(steel, 31.5, 6.65, -180, 25, 0.9, 25);
  box(dark, 19, 6.47, -180, 0.6, 2.3, 25);
  box(lime, 18.66, 5.34, -180, 0.1, 0.12, 18.3);
  for (let j = 0; j < 9; j++) box(ice, 21 + j * 2.5, 6, -180, 0.15, 0.14, 16);
  for (let j = 0; j < 3; j++)
    for (const s of [-1, 1]) box(lime, 14 + j * 2, 0.16, -180 + s * 0.61, 0.24, 0.025, 1.55, -s * 0.61);
  const shutter = rollShutter(scene);
  const logo = new T.MeshBasicMaterial({
    color: new T.Color(1, 1, 1.05),
    map: canvasMap(1024, 128, (c) => {
      c.fillStyle = '#090e13';
      c.fillRect(0, 0, 1024, 128);
      c.fillStyle = '#f4f6fa';
      c.font = '200 84px "Helvetica Neue", "Segoe UI", sans-serif';
      c.letterSpacing = '26px';
      c.textAlign = 'center';
      c.fillText('CITY GARAGE', 512, 98);
    }),
  });
  const board = new T.Mesh(new T.PlaneGeometry(14, 1.75), logo);
  board.position.set(18.67, 6.57, -180);
  board.rotation.y = -Math.PI / 2;
  scene.add(board);
  const workLight = lightingFixtures.workLamp();
  workLight.position.set(29, 4.7, -180);
  lights.fixture(workLight);
  for (const side of [-1, 1]) {
    const fill = lightingFixtures.garageFill();
    fill.position.set(32, 4.45, -180 + side * 5);
    lights.fixture(fill);
  }
  // Visible perimeter behind the end-of-road striped barriers.
  for (const s of [-1, 1]) {
    box(concrete, 299 * s, 0.67, 0, 0.4, 1.34, 598);
    box(concrete, 0, 0.67, 299 * s, 598, 1.34, 0.4);
  }
  // Covered block underpass on the central avenue
  for (let s of [-1, 1]) {
    box(concrete, 11.3 * s, 3, -60, 1, 6, 75);
    block(11.3 * s, -60, 1, 75);
    box(ice, 10.7 * s, 1, -60, 0.07, 0.12, 74);
    for (let z = -96; z < -23; z += 4) box(dark, 10.66 * s, 3, z, 0.24, 6, 0.28);
  }
  box(steel, 0, 6.55, -60, 25, 1.5, 75);
  for (let z = -96; z < -23; z += 6) box(lights.register(0, 5.68, z), 0, 5.72, z, 16, 0.09, 0.22);
  // Overhead directional signs
  function sign(x, z, name, exit, num) {
    const m = new T.MeshBasicMaterial({
      map: canvasMap(1024, 256, (c) => {
        c.fillStyle = '#006356';
        c.fillRect(0, 0, 1024, 256);
        c.strokeStyle = '#dbfff7';
        c.lineWidth = 6;
        c.strokeRect(10, 10, 1004, 236);
        c.fillStyle = 'white';
        c.textAlign = 'center';
        c.font = 'bold 88px Arial';
        c.fillText(name, 512, 104);
        c.font = '56px Arial';
        c.fillText(exit, 512, 193);
        c.fillStyle = '#214fa5';
        c.fillRect(58, 66, 110, 112);
        c.fillStyle = '#e9443b';
        c.fillRect(58, 66, 110, 26);
        c.fillStyle = 'white';
        c.font = 'bold 59px Arial';
        c.fillText(num, 113, 158);
        c.font = 'bold 128px Arial';
        c.fillText('↑', 907, 162);
      }),
    });
    box(steel, x + 11.4, 4.6, z, 0.3, 9.2, 0.3);
    box(steel, x + 6, 8, z, 11, 0.46, 0.55);
    m.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        'diffuseColor *= texture2D(map,vMapUv,-.65);',
      );
    };
    box(m, x + 5.15, 7.9, z, 10, 2.5, 0.65);
    for (let i = 0; i < 3; i++) box(ice, x + 2 + i * 3, 9.2, z + 0.4, 1, 0.08, 0.28);
  }
  // Emergency vehicles left along the kerb, outside the through lanes.
  const beacon = lightingFixtures.beacon();
  beacon.position.set(-8.9, 2.12, 64);
  scene.add(beacon);
  const wreckSpots = [
    [-8.9, 64],
    [8.6, -13],
    [111.4, 160],
    [-128.6, -183],
    [-8.6, -115],
  ];
  for (let i = 0; i < 550; i++)
    box(
      i % 3 ? concrete : ivory,
      (rand() - 0.5) * 20,
      0.03,
      rand() * 580 - 290,
      0.07 + rand() * 0.24,
      0.022,
      0.13,
      rand() * 6,
    );
  sign(0, 51, 'Downtown', 'Harbor Tunnel', '07');
  sign(120, -75, 'Westport', 'City Center', '12');
  for (const [mat, { items, geo }] of batches) {
    const mesh = new T.InstancedMesh(geo, mat, items.length),
      obj = new T.Object3D();
    items.forEach(([x, y, z, w, h, d, a, fixture], i) => {
      obj.position.set(x, y, z);
      obj.scale.set(w, h, d);
      obj.rotation.y = a;
      obj.updateMatrix();
      mesh.setMatrixAt(i, obj.matrix);
      if (fixture) fixture.parts.push({ mesh, i, rest: obj.matrix.clone() });
    });
    mesh.castShadow = mat === steel;
    mesh.receiveShadow = mat === concrete;
    scene.add(mesh);
  }
  return {
    stepPoles(dt) {
      for (const f of falling) {
        f.angle = Math.min(Math.PI / 2, f.angle + dt * (1.4 + 4 * f.angle));
        const rotation = new T.Matrix4().makeRotationAxis(f.axis, f.angle);
        const offset = f.pivot.clone().sub(f.pivot.clone().applyMatrix4(rotation));
        rotation.setPosition(offset);
        for (const part of f.parts) {
          part.mesh.setMatrixAt(part.i, new T.Matrix4().multiplyMatrices(rotation, part.rest));
          part.mesh.instanceMatrix.needsUpdate = true;
        }
        if (f.angle === Math.PI / 2) falling.delete(f);
      }
    },
    wind,
    park,
    fabric,
    maps,
    architectureLOD,
    exchange,
    motelLights,
    shutter,
    boxes,
    brokenPoles,
    wreckSpots,
    hotel,
    corners,
    road,
    noise,
    halo,
    beacon,
    lights,
    green,
  };
}
