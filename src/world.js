import { trees } from './Trees.js';
import { streetLights } from './StreetLights.js';
import { surfaces } from './Surfaces.js';
import { architecture } from './Architecture.js';
import { buildMotel } from './Motel.js';
import * as T from 'three';

export const garage = { x: 32, z: 60, front: 19, halfWidth: 9 };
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
    steel = finish(0x41434a, { metalness: 0.48 }),
    dark = finish(0x171b23);
  const ivory = finish(0xd8d4c4),
    yellow = finish(0xffb31d),
    ice = lit(0.93, 1.03, 1.24);
  const red = lit(2.4, 0.04, 0.019),
    green = lit(0.05, 1.55, 0.62);
  function box(mat, x, y, z, w, h, d, angle = 0, geo = cube) {
    if (!batches.has(mat)) batches.set(mat, { geo, items: [] });
    batches.get(mat).items.push([x, y, z, w, h, d, angle]);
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
  const aggregate = maps.stone.normalMap.clone();
  aggregate.repeat.setScalar(142);
  aggregate.needsUpdate = true;
  const asphalt = standard(0x47474a, {
    roughness: 0.71,
    metalness: 0.026,
    normalMap: aggregate,
    normalScale: new T.Vector2(0.38, 0.38),
  });
  const road = new T.Mesh(new T.PlaneGeometry(610, 610), asphalt);
  road.rotation.x = -Math.PI / 2;
  road.receiveShadow = true;
  road.layers.set(1);
  scene.add(road);

  const corners = [];
  const ribs = finish(0x434550, { metalness: 0.62 });
  const buildings = architecture(scene, box, block, corners, maps, rand);
  const { tower } = buildings;
  for (let x = -300; x <= 300; x += 120)
    for (let z = -300; z <= 300; z += 120) {
      box(concrete, x, 0.024, z, 98.4, 0.2, 98.4);
      boxes.push({ x0: x - 49.1, x1: x + 49.1, z0: z - 49.1, z1: z + 49.1, curb: true });
      for (let i of [-1, 1]) {
        box(ivory, x + i * 49, 0.12, z, 0.35, 0.13, 98);
        box(ivory, x, 0.12, z + i * 49, 98, 0.13, 0.35);
      }
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          let h = i === 0 && j === 0 ? 70 + rand() * 110 : 9 + rand() ** 2 * 67;
          if (Math.abs(x) === 60 && i === -Math.sign(x) && z === 60)
            h = (x < 0 ? [15, 32, 9] : [22, 10, 24])[j + 1];
          if (Math.abs(x) === 60 && i === -Math.sign(x) && z === -60)
            h = (x < 0 ? [55, 36, 19] : [43, 29, 17])[j + 1];
          if (x === 60 && z === 60 && i === -1 && j === 0) continue;
          if (x === -60 && z === 60 && i === 1 && j === 1) continue;
          tower(x + i * 28, z + j * 28, 23 + rand() * 4, 23 + rand() * 4, h, true);
        }
    }
  for (let i = -10; i <= 10; i++)
    for (let j of [-1, 1]) {
      tower(i * 39, 395 * j, 34, 35, 42 + rand() * 160);
      tower(395 * j, i * 39, 35, 34, 42 + rand() * 160);
    }
  const architectureLOD = buildings.finish();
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
          part(yellow, s * 0.13, 0.014, mid, 0.104, 0.015, 90);
          part(ivory, s * 10, 0.014, mid, 0.16, 0.015, 96);
          for (let k = -5; k <= 5; k++) part(ivory, s * 5, 0.014, mid + k * 8, 0.16, 0.015, 3.6);
          for (let k = -6; k <= 6; k++) part(ivory, k * 1.55, 0.012, mid + s * 47, 0.74, 0.012, 2.9);
          part(ivory, s * 5, 0.014, mid + s * 44, 10, 0.016, 0.4);
          for (let k = -1; k <= 1; k++) {
            const z = mid + 32 * k;
            if (!axis && r === 0 && (mid === -60 || (mid === 60 && s === 1 && k === 0))) continue;
            if (!axis && r === 0 && s === -1 && z === 92) continue;
            const lx = axis ? z : s * 11.6 + r,
              lz = axis ? s * 11.6 + r : z;
            boxes.push({ x0: lx - 0.18, x1: lx + 0.18, z0: lz - 0.18, z1: lz + 0.18, h: 9, prop: true });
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
            part(halo, s * 8.4, 8.6, z, 4, 4, 1, plane);
          }
          // Keep curbs mountable. The underpass has its own solid walls.
          part(steel, s * 11.35, 3.15, mid + s * 48, 0.16, 6.3, 0.16);
          part(steel, s * 8.4, 6.2, mid + s * 48, 6, 0.14, 0.14);
          part(dark, s * 5.5, 5.5, mid + s * 48, 0.53, 1.42, 0.46);
          part(axis ? red : green, s * 5.5, axis ? 5.93 : 5.07, mid + s * 48, 0.32, 0.32, 0.49);
        }
    }
  const wind = trees(scene, boxes, rand, maps);
  // Vertical, two-sided lightboxes on storefronts.
  function lightbox(x, z, title, hue) {
    const mat = new T.MeshBasicMaterial({
      map: canvasMap(128, 768, (c) => {
        c.fillStyle = '#0f182a';
        c.fillRect(0, 0, 128, 768);
        c.strokeStyle = hue;
        c.lineWidth = 7;
        c.strokeRect(5, 5, 118, 758);
        c.fillStyle = hue;
        c.font = 'bold 82px Arial';
        c.textAlign = 'center';
        const step = 640 / title.length;
        for (let i = 0; i < title.length; i++) c.fillText(title[i], 64, 95 + step * (i + 0.5));
      }),
      color: new T.Color(0.87, 0.87, 0.87),
    });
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
  lightbox(16.3, 48, 'GARAGE', '#c4ff39');
  // Open west face, with solid side and back walls and a clear apron.
  const lime = lit(0.61, 0.97, 0.16),
    bay = standard(0x30394a, { roughness: 0.28, metalness: 0.35 });
  function wall(x, z, w, d) {
    box(steel, x, 3.5, z, w, 7, d);
    block(x, z, w, d);
    boxes.at(-1).h = 7;
  }
  wall(44, 60, 1, 25);
  for (const s of [-1, 1]) {
    wall(31.25, 60 + s * 12, 24.5, 1);
    wall(19.5, 60 + s * 10.5, 1, 3);
    box(lime, 18.94, 3.13, 60 + s * 9.1, 0.15, 6, 0.2);
    box(ice, 31, 5.96, 60 + s * 5, 21, 0.1, 0.28);
    box(lime, 31, 1.4, 60 + s * 11.43, 23, 0.2, 0.06);
    box(yellow, 28, 0.156, 60 + s * 3.2, 29, 0.025, 0.13);
    for (let j = 0; j < 6; j++) {
      box(ribs, 21 + j * 4, 3, 60 + s * 11.32, 0.45, 6, 0.3);
      box(ice, 21 + j * 4, 3.6, 60 + s * 11.13, 0.11, 3.9, 0.08);
    }
  }
  box(bay, 31, 0.128, 60, 24, 0.035, 23);
  box(steel, 31.5, 6.65, 60, 25, 0.9, 25);
  box(dark, 19, 6.47, 60, 0.6, 2.3, 25);
  box(lime, 18.66, 5.34, 60, 0.1, 0.12, 18.3);
  for (let j = 0; j < 9; j++) box(ice, 21 + j * 2.5, 6, 60, 0.15, 0.14, 16);
  for (let j = 0; j < 3; j++)
    for (const s of [-1, 1]) box(lime, 14 + j * 2, 0.16, 60 + s * 0.61, 0.24, 0.025, 1.55, -s * 0.61);
  const logo = new T.MeshBasicMaterial({
    color: new T.Color(0.97, 1, 0.85),
    map: canvasMap(1024, 128, (c) => {
      c.fillStyle = '#090e13';
      c.fillRect(0, 0, 1024, 128);
      c.fillStyle = '#c4ff39';
      c.font = 'italic 900 92px Arial';
      c.textAlign = 'center';
      c.fillText('///  CITY GARAGE', 512, 98);
    }),
  });
  const board = new T.Mesh(new T.PlaneGeometry(14, 1.75), logo);
  board.position.set(18.67, 6.57, 60);
  board.rotation.y = -Math.PI / 2;
  scene.add(board);
  const workLight = new T.PointLight(0xdeeeff, 95, 16, 1.65);
  workLight.position.set(29, 4.7, 60);
  lights.fixture(workLight);
  for (const side of [-1, 1]) {
    const fill = new T.PointLight(0xd9edff, 73, 13, 2);
    fill.position.set(32, 4.45, 60 + side * 5);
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
  // Disabled emergency vehicles sit along the kerb, outside the through lanes.
  const beacon = new T.PointLight(0xff1909, 9, 14);
  beacon.position.set(-8.9, 2.12, 64);
  scene.add(beacon);
  for (const [x, z] of [
    [-8.9, 64],
    [8.9, -13],
    [111, 160],
    [-129, -183],
    [-9, -115],
  ]) {
    box(steel, x, 0.58, z, 1.94, 0.68, 4.53);
    box(dark, x, 1.1, z, 1.77, 0.64, 2.64);
    box(concrete, x, 1.44, z, 1.75, 0.099, 2.58);
    box(red, x, 1.56, z, 1.21, 0.132, 0.29);
    for (let i of [-1, 1])
      for (let j of [-1, 1]) {
        box(dark, x + i * 0.91, 0.31, z + j * 1.44, 0.28, 0.62, 0.69);
        box(j === 1 ? red : ivory, x + i * 0.65, 0.69, z + j * 2.27, 0.45, 0.143, 0.056);
      }
    boxes.push({ x0: x - 1.07, x1: x + 1.07, z0: z - 2.35, z1: z + 2.35, h: 1.6 });
  }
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
    items.forEach(([x, y, z, w, h, d, a], i) => {
      obj.position.set(x, y, z);
      obj.scale.set(w, h, d);
      obj.rotation.y = a;
      obj.updateMatrix();
      mesh.setMatrixAt(i, obj.matrix);
    });
    mesh.castShadow = mat === steel;
    mesh.receiveShadow = mat === concrete;
    scene.add(mesh);
  }
  return {
    wind,
    maps,
    architectureLOD,
    motelLights,
    boxes,
    corners,
    road,
    noise,
    halo,
    beacon,
    lights,
    green,
  };
}
